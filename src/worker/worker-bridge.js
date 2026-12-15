  // ==================== Web Worker 生命周期与主线程通信桥接 (worker/worker-bridge.js) ====================
  // -------------------- 独立 Web Worker 后台扫描引擎（线程 + V8堆内存硬隔离，不支持时自动降级主线程） --------------------
  function terminateScanWorker() {
    if (scanWorkerInitTimer) { clearTimeout(scanWorkerInitTimer); scanWorkerInitTimer = null; }
    if (scanWorker) {
      try { scanWorker.terminate(); } catch {}
      scanWorker = null;
    }
    scanWorkerReady = false;
    workerTraitsSyncedVer = -1;
    for (const [, p] of scanWorkerPending.entries()) {
      try { p.resolve({ __stale: true }); } catch {}
    }
    scanWorkerPending.clear();
  }

  const INJECTED_SCAN_WORKER_SRC = __INJECTED_SCAN_WORKER_SRC__;

  function initScanWorker() {
    terminateScanWorker();
    if (records.length < 2000) return;
    const Wk = topWin.Worker || (typeof Worker === 'function' ? Worker : null);
    const Bl = topWin.Blob || (typeof Blob === 'function' ? Blob : null);
    const Ur = topWin.URL || (typeof URL !== 'undefined' ? URL : null);
    if (!Wk || !Bl || !Ur || typeof Ur.createObjectURL !== 'function') return;
    try {
      const workerSrc = INJECTED_SCAN_WORKER_SRC;
      const blob = new Bl([workerSrc], { type: 'application/javascript' });
      const blobUrl = Ur.createObjectURL(blob);
      const w = new Wk(blobUrl);
      setTimeout(() => { try { Ur.revokeObjectURL(blobUrl); } catch {} }, 5000);
      const sendWorkerPayload = (rawOnly) => {
        const compactRecs = new Array(records.length);
        for (let i = 0; i < records.length; i++) {
          const r = records[i];
          compactRecs[i] = [r[0], r[1], r[2], r[4] || 0, r[5] || 0];
        }
        const payload = {
          recs: compactRecs,
          wtags: recordWorkTag,
          cids: recordIds,
          volNames: (packMeta && packMeta.volumes) || [],
          uniqueBase: Array.from(uniqueBaseFullNames),
        };
        if (!rawOnly && typeof TextEncoder === 'function') {
          try {
            const bytes = new TextEncoder().encode(JSON.stringify(payload));
            w.postMessage({ type: 'initBuf', buf: bytes.buffer }, [bytes.buffer]);
            return;
          } catch {}
        }
        w.postMessage({ type: 'init', ...payload });
      };
      w.onmessage = (ev) => {
        const d = ev.data || {};
        if (d.type === 'ready') {
          scanWorkerReady = true;
          perfStats.workerMode = d.mode || '标准克隆';
          perfStats.workerInitMs = d.ms || 0;
          // Worker 独立索引就绪后立即释放主线程重复的 5万+ 桶 bigramMap，手机端立省 40-60MB 堆内存
          if (bigramMap && bigramMap.size > 0) {
            bigramMap.clear();
            shortList = [];
            mainBigramReleased = true;
          }
        } else if (d.type === 'needPayload') {
          if (scanWorker === w && !isDestroyed) sendWorkerPayload(Boolean(d.rawOnly));
        } else if (d.type === 'scanRes') {
          const p = scanWorkerPending.get(d.id);
          if (p) {
            scanWorkerPending.delete(d.id);
            perfStats.lastScanCandidates = d.candidates || 0;
            perfStats.lastScanMs = d.ms || 0;
            p.resolve(d.hits || []);
          }
        } else if (d.type === 'searchRes') {
          const p = scanWorkerPending.get(d.id);
          if (p) {
            scanWorkerPending.delete(d.id);
            p.resolve(Array.isArray(d.indices) ? d.indices : []);
          }
        } else if (d.type === 'diyPatchRes') {
          const p = scanWorkerPending.get(d.id);
          if (p) {
            scanWorkerPending.delete(d.id);
            p.resolve(d);
          }
        }
      };
      w.onerror = (ev) => { try { console.warn('[FanworkAtlas] ScanWorker error, falling back to main thread:', ev && ev.message || ev); } catch {} terminateScanWorker(); };
      scanWorker = w;
      const hasDiyOnMain = (records.length !== baseRecordCount) || Boolean(cfg.diyOverrides && Object.keys(cfg.diyOverrides).length > 0);
      if (isHotSplitMode && baseRecordCount > 0) {
        const baseWtags = hasDiyOnMain ? recordWorkTag.slice(0, baseRecordCount) : recordWorkTag;
        const baseCids = hasDiyOnMain ? recordIds.slice(0, baseRecordCount) : recordIds;
        w.postMessage({
          type: 'initIdb',
          dbName: DB_NAME,
          dbVer: DB_VERSION,
          storeName: DB_STORE,
          hotKey: DB_HOT_KEY,
          sharded: isShardedStoreMode,
          metaKey: DB_META_KEY,
          charShardKeys: (shardedMetaRef && Array.isArray(shardedMetaRef.charShards)) ? shardedMetaRef.charShards.map((s) => `hot_shard_${s.id}_${s.gen || shardGenFromSha(s.sha256)}`) : [],
          volNames: (packMeta && packMeta.volumes) || [],
          expectedLen: baseRecordCount,
          expectedVer: String((packMeta && packMeta.version) || ''),
          wtagsText: baseWtags.join('\n'),
          cidsText: baseCids.join('\n'),
          uniqueBaseText: hasDiyOnMain ? '' : Array.from(uniqueBaseFullNames).join('\n'),
          initDiyPatch: hasDiyOnMain ? buildCurrentDiyPatchPayload() : null,
        });
      } else {
        sendWorkerPayload(false);
      }
    } catch {
      terminateScanWorker();
    }
  }

  async function searchCharsInWorkerAsync(q, limit = 360, gNeed = 0, hNeed = 0, eNeed = 0) {
    if (!q || !scanWorker || !scanWorkerReady) return null;
    const reqVer = indexVersion;
    const needTraits = Boolean(gNeed || hNeed || eNeed);
    const traitsVerTag = `${indexVersion}:${traitsHydrated ? 1 : 0}`;
    if (needTraits) {
      if (!recordTraits || recordTraits.length !== records.length) return null;
      if (workerTraitsSyncedVer !== traitsVerTag) {
        try {
          const copy = recordTraits.slice();
          scanWorker.postMessage({ type: 'syncTraits', traitsBuf: copy.buffer }, [copy.buffer]);
          workerTraitsSyncedVer = traitsVerTag;
        } catch {
          return null;
        }
      }
    }
    const res = await new Promise((resolve) => {
      const id = ++scanWorkerReqId;
      const timer = setTimeout(() => {
        if (scanWorkerPending.has(id)) {
          scanWorkerPending.delete(id);
          resolve(null);
        }
      }, 1200);
      scanWorkerPending.set(id, {
        resolve: (payload) => {
          clearTimeout(timer);
          resolve(payload);
        },
      });
      try {
        scanWorker.postMessage({ type: 'search', id, q, limit, gNeed, hNeed, eNeed });
      } catch {
        clearTimeout(timer);
        scanWorkerPending.delete(id);
        resolve(null);
      }
    });
    if (!Array.isArray(res) || reqVer !== indexVersion) return null;
    return res;
  }

  async function scanTextForMatchesAsync(text) {
    if (!text || records.length === 0) return [];
    if (scanWorker && scanWorkerReady) {
      const reqVer = indexVersion;
      const res = await new Promise((resolve) => {
        const id = ++scanWorkerReqId;
        const timer = setTimeout(() => {
          if (scanWorkerPending.has(id)) {
            scanWorkerPending.delete(id);
            resolve({ __stale: true });
          }
        }, 1500);
        scanWorkerPending.set(id, {
          resolve: (payload) => {
            clearTimeout(timer);
            resolve(payload);
          },
        });
        try {
          scanWorker.postMessage({
            type: 'scan',
            id,
            text,
            scopeWorks: cfg.scopeWorks,
            scopeWorkCns: (cfg.scopeWorks || []).map((w) => ((workByTag.get(w) || {}).cnLabel || '').replace(/（.*?）/g, '').trim()).filter(Boolean),
            scopeExtraEntries: (cfg.scopeWorks && cfg.scopeWorks.length > 0 && cfg.scopeSingleTrigger !== false) ? Array.from(getScopeExtraMap(cfg.scopeWorks).entries()) : [],
            scopeMode: cfg.scopeMode === 'home_plus_all' ? 'home_plus_all' : 'only',
            scopeSingleTrigger: cfg.scopeSingleTrigger !== false,
            blockedIds: cfg.blockedIds,
            smartSkinFilter: cfg.smartSkinFilter,
          });
        } catch {
          clearTimeout(timer);
          scanWorkerPending.delete(id);
          resolve({ __stale: true });
        }
      });
      // 若期间索引已切换或 Worker 被终止，在微任务后用全新主线程索引重扫，绝不返回旧索引的错位命中
      if (!Array.isArray(res) || reqVer !== indexVersion) {
        return scanTextForMatches(text);
      }
      return res;
    }
    return scanTextForMatches(text);
  }



  function buildCurrentDiyPatchPayload() {
    const upserts = [];
    for (const idx of trackedOverriddenBaseIdxs) {
      if (idx >= 0 && idx < baseRecordCount && records[idx]) {
        const r = records[idx];
        upserts.push({
          idx,
          rec: [r[0], r[1], r[2], r[4] || 0, r[5] || 0],
          wtag: recordWorkTag[idx] || '',
          cid: recordIds[idx] || '',
          trait: (recordTraits && idx < recordTraits.length) ? recordTraits[idx] : 0,
        });
      }
    }
    const tailCustom = [];
    for (let i = baseRecordCount; i < records.length; i++) {
      const r = records[i];
      if (!r) continue;
      tailCustom.push({
        rec: [r[0], r[1], r[2], r[4] || 0, r[5] || 0],
        wtag: recordWorkTag[i] || '',
        cid: recordIds[i] || '',
        trait: (recordTraits && i < recordTraits.length) ? recordTraits[i] : 0,
      });
    }
    return { baseCount: baseRecordCount, upserts, tailCustom };
  }

  function postWorkerDiyPatch(patch) {
    if (!scanWorker || !scanWorkerReady) return false;
    try {
      const payload = patch || buildCurrentDiyPatchPayload();
      scanWorker.postMessage({
        type: 'diyPatch',
        baseCount: payload.baseCount,
        upserts: payload.upserts || [],
        tailCustom: payload.tailCustom || [],
      });
      workerTraitsSyncedVer = `${indexVersion}:${traitsHydrated ? 1 : 0}`;
      return true;
    } catch {
      return false;
    }
  }
