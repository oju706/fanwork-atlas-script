  // ==================== 主同步编排 runSync 与酒馆事件监听 (integrations/sync-controller.js) ====================
  // -------------------- 主同步流程 --------------------
  const cleanedFloorCache = new Map();
  // 仅遍历最近 24 条，不触发宿主正则，也不为查找重算整段聊天的哈希。
  function* cachedRegexFloors(chat) {
    if (!cfg.useChatu8Regex) return;
    for (const { used, epoch, id, raw, rawRx } of cleanedFloorCache.values()) {
      if (used && epoch === chatSessionEpoch && chat?.[id]?.mes === raw) yield [id, rawRx];
    }
  }
  let previousWindow, blockedScanCache = null, outfitScanCache = null;
  function fastTextHash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36) + ':' + str.length;
  }
  async function cleanSingleFloorCached(floor) {
    const raw = String(floor?.text || '');
    const epoch = chatSessionEpoch, id = floor?.id ?? -1;
    const key = `${epoch}:${cfg.useChatu8Regex ? 1 : 0}:${cfg.cleanText ? 1 : 0}:${id}:${fastTextHash(raw)}`;
    const cached = cleanedFloorCache.get(key);
    if (cached?.raw === raw) return cached;
    const rxRes = await cleanViaChatu8Regex(raw);
    const base = rxRes.used ? String(rxRes.text || '') : raw;
    const val = { epoch, id, raw, text: cfg.cleanText ? cleanTavernText(base) : base, rawRx: base, used: Boolean(rxRes.used) };
    if (isDestroyed || epoch !== chatSessionEpoch) return val;
    if (cleanedFloorCache.size >= 24) cleanedFloorCache.delete(cleanedFloorCache.keys().next().value);
    cleanedFloorCache.set(key, val);
    return val;
  }
  async function scanWindow(text, { chatKey, floors = [], storyMode, force, ctx, totalFloors } = {}) {
    const key = JSON.stringify([chatKey,chatSessionEpoch,indexVersion,diyRevision,storyMode,totalFloors,
      floors.map(row => [row.id,row.role,row.swipe_id ?? ctx?.chat?.[row.id]?.swipe_id,row.branch_id ?? ctx?.chat?.[row.id]?.extra?.branch]),
      cfg.scanDepth,cfg.scanRole,cfg.skipGreeting,cfg.cleanText,cfg.scopeWorks,cfg.scopeMode,cfg.scopeSingleTrigger,cfg.smartSkinFilter,cfg.blockedIds]);
    if (!force && previousWindow?.key === key && previousWindow.text === text) {
      perfStats.windowHits = (perfStats.windowHits || 0) + 1;
      return previousWindow.hits;
    }
    let hits;
    if (storyMode === 'original') {
      const custom = [...trackedOverriddenBaseIdxs];
      for (let idx = baseRecordCount; idx < records.length; idx++) custom.push(idx);
      hits = custom.length ? scanTextForMatches(text,custom) : [];
    } else hits = await scanTextForMatchesAsync(text);
    previousWindow = { key,text,hits };
    return hits;
  }
  async function runSync(force = false, reason = '手动扫描') {
    if (syncing) {
      pendingResync = true;
      pendingReason = reason;
      if (force) pendingForce = true;
      return;
    }
    const needPauseCleanup = !cfg.enabled && lastSyncedEnabled;
    if (!cfg.enabled && !force && !needPauseCleanup) return;

    if (force) resetChatu8RegexCircuit();
    syncing = true;
    const myChatEpoch = chatSessionEpoch;
    const stale = () => isDestroyed || myChatEpoch !== chatSessionEpoch;
    const t0 = Date.now();
    try {
      const merged = [];
      const seenIdx = new Set();

      for (const pid of cfg.pinnedIds) {
        const pIdx = idToIdx.get(pid);
        if (pIdx !== undefined && pIdx >= 0 && pIdx < records.length && !seenIdx.has(pIdx)) {
          const rec = records[pIdx];
          seenIdx.add(pIdx);
          merged.push({
            idx: pIdx,
            cid: pid,
            name: rec[0],
            matchedKeys: rec[1] || [rec[0]],
            wtag: recordWorkTag[pIdx] || '',
            volName: (packMeta && packMeta.volumes[rec[5] || 0]) || '',
            pinned: true,
          });
        }
      }

      let msgCount = 0;
      let floorIds = [];
      let skippedGreeting = false;
      let rawLen = 0;
      let cleanLen = 0;
      let scanTarget = '';
      let preview = '';
      lastBlockedFloorHits = [];
      lastMutedGreenlightHits = [];
      let wardrobePayload = { entryText: '', sig: '' };
      let wardrobeError = '';

      if (cfg.enabled) {
        const ctx = stAdapter.getContext();
        const chatKey = Chatu8SnsStore.getCurrentChatKey(ctx);
        const payload = await getRecentChatPayload(cfg.scanDepth, cfg.scanRole, cfg.skipGreeting !== false, true);
        let recentFloors = payload.wardrobeFloors || payload.floors || [];
        msgCount = payload.msgCount;
        floorIds = Array.isArray(payload.floorIds) ? payload.floorIds : [];
        skippedGreeting = Boolean(payload.skippedGreeting);
        rawLen = payload.rawText.length;
        const fmtFloor = (id, role, txt) => {
          const tag = role === 'assistant' ? 'AI输出' : (role === 'user' ? '玩家输入' : '系统');
          const floorHint = id === 0 ? '第0楼·开场白' : `第${id}楼`;
          return `[${floorHint} · ${tag}]\n${txt}`;
        };
        let rxUsed = false;
        let fullLabeled = '';
        if (Array.isArray(payload.floors) && payload.floors.length > 0) {
          const cleanedList = [];
          for (const f of payload.floors) {
            const c = await cleanSingleFloorCached(f);
            if (c.used) rxUsed = true;
            cleanedList.push(c);
          }
          scanTarget = cleanedList.map(c => c.text).join('\n\n');
          fullLabeled = payload.floors.map((f, i) => fmtFloor(f.id, f.role, cleanedList[i].text)).join('\n\n');
          if (rxUsed) {
            recentFloors = recentFloors.map(f => {
              const at = payload.floors.findIndex(row => row.id === f.id);
              return at < 0 ? f : { ...f, text: cleanedList[at].rawRx };
            });
          }
        } else {
          const c = await cleanSingleFloorCached({ id: -1, text: payload.rawText });
          rxUsed = c.used;
          scanTarget = c.text;
          fullLabeled = c.text;
        }
        var regexModeTag = rxUsed ? (cfg.cleanText ? '智绘姬正则 + 本地清洗' : '纯智绘姬正则') : (cfg.cleanText ? '本地清洗' : '原文未洗');
        cleanLen = scanTarget.length;
        preview = fullLabeled;

        const version = indexVersion;
        const storyMode = await WardrobeCasting.getChatStoryMode(chatKey);
        let autoHits = await scanWindow(scanTarget,{ chatKey,ctx,force,storyMode,floors:payload.floors,totalFloors:payload.totalFloors });
        if (stale() || version !== indexVersion) return;
        if (storyMode === 'original') {
          lastBlockedFloorHits = [];
        } else {
          const blkKey = `${indexVersion}:${(cfg.blockedIds || []).join(',')}:${fastTextHash(scanTarget)}`;
          if (!force && blockedScanCache?.key === blkKey) lastBlockedFloorHits = blockedScanCache.hits;
          else {
            lastBlockedFloorHits = scanBlockedHitsInText(scanTarget);
            blockedScanCache = { key: blkKey, hits: lastBlockedFloorHits };
          }
        }
        const dnaRecords = WardrobeCasting.readChatu8DnaRecords(ctx);
        // 先过滤再计入 maxEntries。衣柜存储故障时照常写入原有绿灯。
        let boundCanonHits = [];
        try {
          const filtered = await WardrobeCasting.filterGreenlightHits(chatKey, autoHits, dnaRecords, recentFloors);
          if (stale()) return;
          autoHits = filtered.hits;
          lastMutedGreenlightHits = filtered.mutedHits;
          boundCanonHits = await WardrobeCasting.resolveBoundCanonHits(chatKey, scanTarget, dnaRecords);
          if (stale()) return;
        } catch (err) { wardrobeError = String(err?.message || err); }
        let autoCount = 0;
        for (const h of boundCanonHits) {
          if (seenIdx.has(h.idx)) continue;
          if (autoCount >= cfg.maxEntries) break;
          seenIdx.add(h.idx);
          merged.push(h);
          autoCount++;
        }
        for (const h of autoHits) {
          if (seenIdx.has(h.idx)) continue;
          if (autoCount >= cfg.maxEntries) break;
          seenIdx.add(h.idx);
          merged.push(h);
          autoCount++;
        }
        try {
          const { wardrobeMode, wardrobeGender } = DirectorBridge.getWardrobeSettings();
          wardrobePayload = await WardrobeCasting.buildWardrobeRelayPayloadAsync({
            chatKey, scanText: scanTarget, recentFloors, dnaRecords, greenlightHits: [...merged, ...lastMutedGreenlightHits],
            fallbackWardrobeMode: wardrobeMode, fallbackWardrobeGender: wardrobeGender,
          });
        } catch (err) { wardrobeError = String(err?.message || err); }
        if (stale()) return;
      }

      const mergedOutfits = [];
      const seenOIdx = new Set();
      if (cfg.enableOutfits && outfits.length > 0) {
        for (const oid of (cfg.pinnedOutfitIds || [])) {
          const oIdx = outfitIdToIdx.get(oid);
          if (oIdx !== undefined && oIdx >= 0 && oIdx < outfits.length && !seenOIdx.has(oIdx)) {
            const o = outfits[oIdx];
            seenOIdx.add(oIdx);
            mergedOutfits.push({
              idx: oIdx,
              oid,
              name: o[0],
              matchedKeys: o[1] || [o[0]],
              wtag: o[5] || '',
              cat: o[6] || '专属服饰',
              workCn: o[7] || o[5] || '',
              pinned: true,
            });
          }
        }
        if (cfg.enabled && cfg.outfitAutoTrigger && scanTarget) {
          const oKey = `${outfitIndexVersion}:${fastTextHash(scanTarget)}`;
          const oHits = (!force && outfitScanCache?.key === oKey) ? outfitScanCache.hits : (outfitScanCache = { key: oKey, hits: scanTextForOutfits(scanTarget) }).hits;
          let oAuto = 0;
          for (const oh of oHits) {
            if (seenOIdx.has(oh.idx)) continue;
            if (oAuto >= (cfg.maxOutfits || 6)) break;
            seenOIdx.add(oh.idx);
            mergedOutfits.push(oh);
            oAuto++;
          }
        }
      }

      const sigChars = merged.map((m) => `${m.idx}:${m.pinned ? 'P' : 'A'}:${m.matchedKeys.join(',')}`).join('|');
      const sigOutfits = mergedOutfits.map((m) => `O${m.idx}:${m.pinned ? 'P' : 'A'}`).join('|');
      const sigEgg = (typeof eggCfg !== 'undefined' && eggCfg.enabled)
        ? (() => {
            const b = typeof eggGetActiveBundle === 'function' ? eggGetActiveBundle() : (eggActiveCurrent ? [eggActiveCurrent] : []);
            const want = typeof eggResolveDesiredCount === 'function' ? eggResolveDesiredCount() : 1;
            const bSig = b.map((x) => {
              if (!x) return '';
              const oIds = (x.outfitMods || (x.outfitMod ? [x.outfitMod] : [])).map((m) => m.id).join('+');
              const pIds = (x.personaMods || (x.personaMod ? [x.personaMod] : [])).map((m) => m.id).join('+');
              const rc = (eggCfg.entryCarrierMap && eggCfg.entryCarrierMap[x.id]) || '';
              return `${x.id}:${x.skipContent ? 1 : 0}:${oIds}:${pIds}:${rc}`;
            }).join(',');
            return `E:${want}:${bSig || 'PENDING'}:G${(eggCfg.guidePrompt || '').length}`;
          })()
        : 'E:OFF';
      const bbModeNow = (typeof getEffectiveBaiBaiRelayMode === 'function') ? getEffectiveBaiBaiRelayMode() : 'off';
      const sigBb = `BB:${bbModeNow}:${(bbModeNow !== 'off' && cfg.baibaiConstantEntries !== false) ? 1 : 0}`;
      const wardrobeSig = wardrobePayload.sig;
      const sig = `${sigChars}||${sigOutfits}||${sigEgg}||EN:${cfg.enabled ? 1 : 0}||${sigBb}||W:${wardrobeSig}`;
      if (stale()) return;
      lastMatched = merged;
      lastMatchedOutfits = mergedOutfits;
      const nowStr = new Date().toLocaleTimeString();

      let chatu8SelectionStale = false;
      let baibaiBindingStale = false;
      try {
        const stCtx = stAdapter.getContext();
        const chFound = findChatu8Config(stCtx);
        if (chFound && chFound.conf && chFound.conf.worldBookConfig) {
          const wbc = chFound.conf.worldBookConfig;
          const wbSel = wbc.worldBookSelections;
          const entSel = wbc.worldEntrySelections && wbc.worldEntrySelections[RELAY_BOOK_NAME];
          const hasBook = Array.isArray(wbSel) ? wbSel.includes(RELAY_BOOK_NAME) : Boolean(wbSel && wbSel[RELAY_BOOK_NAME]);
          const hasExpectedActive = (merged.length > 0 && cfg.sendChars !== false) || mergedOutfits.length > 0 || Boolean(wardrobePayload.entryText) || Boolean(typeof eggCfg !== 'undefined' && eggCfg.enabled);
          const expectedForceVal = detectChatu8ForceValue(wbc, chFound.conf);
          const hasLegacyForceInV3 = expectedForceVal === 'always' && entSel && typeof entSel === 'object' && Object.values(entSel).includes('force');
          if ((cfg.autoSelectBook && !hasBook) || !entSel || typeof entSel !== 'object' || (hasExpectedActive && Object.keys(entSel).length === 0) || hasLegacyForceInV3) chatu8SelectionStale = true;
        }
        if (bbModeNow !== 'off' && cfg.enabled && cfg.autoSelectBook && typeof inspectRelayWorldbookActivation === 'function') {
          const bbAct = inspectRelayWorldbookActivation(stCtx);
          if (!bbAct.active && bbAct.canBindGlobal) baibaiBindingStale = true;
        }
      } catch {}

      const diag = { trigger: reason, time: nowStr, msgCount, floorIds, skippedGreeting,
        regexMode: regexModeTag || '', rawLen, cleanLen, preview, wardrobeError };
      if (!force && !chatu8SelectionStale && !baibaiBindingStale && sig === lastSyncSig) {
        lastDiag = { ...lastDiag, ...diag, costMs: Date.now() - t0, skippedNoChange: true };
        updatePanelUI();
        return;
      }

      const contentMap = await fetchCharContentsByIndices(merged.map((m) => m.idx));
      if (stale()) return;
      const outfitContentMap = mergedOutfits.length > 0 ? await fetchOutfitContentsByIndices(mergedOutfits.map((x) => x.idx)) : null;
          if (typeof ensureActiveEggForSync === 'function') await ensureActiveEggForSync(false);
          if (stale()) return;
          const activeEggBundle = (typeof eggCfg !== 'undefined' && eggCfg.enabled && typeof eggGetActiveBundle === 'function')
            ? eggGetActiveBundle().map(x => (typeof eggCloneSnapshot === 'function' ? eggCloneSnapshot(x) : x)).filter(Boolean)
            : [];
          const sentEggSnap = activeEggBundle[0] || null;
          const sentEggArg = activeEggBundle.length > 1 ? activeEggBundle : sentEggSnap;
          const entries = buildRelayWorldbookEntries(merged, mergedOutfits, contentMap, outfitContentMap, sentEggArg, wardrobePayload.entryText);
          const sentEggEntry = sentEggSnap && Array.isArray(entries)
            ? entries.find((e) => e && e.strategy && Array.isArray(e.strategy.keys) && e.strategy.keys.includes('__同人图鉴_生图彩蛋__'))
            : null;
          const sentEggPayload = sentEggEntry && sentEggEntry.content
            ? sentEggEntry.content
            : (activeEggBundle.length ? (typeof buildEggWorldbookBundleContent === 'function' ? buildEggWorldbookBundleContent(activeEggBundle) : buildEggWorldbookContent(sentEggSnap)) : '');
      if (stale()) return;
      await writeRelayWorldbook(entries);
      if (stale()) return;
      try {
        if (sentEggSnap && sentEggPayload && typeof eggRecordSendHistory === 'function') {
          eggRecordSendHistory(sentEggSnap, sentEggPayload, reason, activeEggBundle);
        }
      } catch {}
      const chatu8Msg = syncChatu8Whitelist(entries);
      const costMs = Date.now() - t0;

      lastSyncSig = sig;
      lastSyncedEnabled = Boolean(cfg.enabled);
      lastDiag = {
        ...diag, costMs,
        worldbookStatus: `已写入 ${RELAY_BOOK_NAME}（${merged.length} 条绿灯）`,
        chatu8Status: chatu8Msg,
        skippedNoChange: false,
      };
      updatePanelUI();
      if (force) {
        showToast(`🔄 已扫描同步：命中 ${merged.length} 名角色${mergedOutfits.length ? ` · ${mergedOutfits.length} 套服装` : ''}`);
      }

    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      lastDiag = { ...lastDiag, trigger: reason, time: new Date().toLocaleTimeString(), costMs: Date.now() - t0, worldbookStatus: `写入异常：${msg}` };
      updatePanelUI();
    } finally {
      syncing = false;
      if (pendingResync) {
        const nextReason = pendingReason;
        const nextForce = pendingForce;
        pendingResync = false;
        pendingForce = false;
        scheduleSync(150, nextReason, nextForce);
      }
    }
  }

  function scheduleSync(delay = 250, reason = '自动触发', force = false) {
    if (force) scheduledForce = true;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      if (isDestroyed) { scheduledForce = false; return; }
      const nextForce = scheduledForce;
      scheduledForce = false;
      runSync(nextForce, reason);
    }, delay);
  }

  function bindEvents() {
    installChatu8PreGenGate();
    installNaiTextFetchFixer();
    const listen = (ev, fn) => {
      if (!ev) return;
      try { stAdapter.eventOn(ev, fn); } catch {}
    };
    const events = stAdapter.events;
    if (events) {
      const shouldFastSyncForBaiBai = () => {
        if (typeof isBaiBaiInstalled !== 'function' || !isBaiBaiInstalled()) return false;
        if (typeof getEffectiveBaiBaiRelayMode === 'function' && getEffectiveBaiBaiRelayMode() !== 'off') return true;
        try {
          return typeof inspectRelayWorldbookActivation === 'function' && inspectRelayWorldbookActivation(stAdapter.getContext()).active;
        } catch {
          return false;
        }
      };
      const reconcile = reason => WardrobeCasting.reconcileTimeline(undefined, reason, true).catch(() => {});
      listen(events.MESSAGE_RECEIVED, (id) => {
        reconcile('received');
        const bbOn = shouldFastSyncForBaiBai();
        if (bbOn && typeof eggCfg !== 'undefined' && eggCfg.enabled && eggCfg.autoRotateOnImage && !eggLocked && typeof eggRollBatch === 'function') {
          Promise.resolve(eggRollBatch(eggResolveDesiredCount(), '拜拜轮换')).catch(() => {}).finally(() => {
            if (!isDestroyed) scheduleSync(60, '收到AI回复');
          });
        } else {
          scheduleSync(bbOn ? 60 : 200, '收到AI回复');
        }
        if (typeof Chatu8SnsRuntime !== 'undefined') Chatu8SnsRuntime._onMessageRendered(id);
      });
      listen(events.MESSAGE_SENT, () => {
        if (cfg.scanRole === 'all') scheduleSync(200, '发送消息');
      });
      listen(events.MESSAGE_EDITED, (id) => {
        reconcile('edit');
        scheduleSync(250, '编辑消息');
        if (typeof Chatu8SnsRuntime !== 'undefined') Chatu8SnsRuntime._onMessageRendered(id);
      });
      listen(events.MESSAGE_SWIPED, (id) => {
        reconcile('swipe');
        scheduleSync(shouldFastSyncForBaiBai() ? 60 : 250, '切换回复');
        if (typeof Chatu8SnsRuntime !== 'undefined') Chatu8SnsRuntime._onMessageRendered(id);
      });
      listen(events.MESSAGE_SWIPE_DELETED, () => {
        reconcile('swipeDeleted');
        scheduleSync(250, '删除回复分支');
      });
      listen(events.MESSAGE_DELETED, () => {
        reconcile('delete');
        scheduleSync(250, '删除消息');
        if (typeof Chatu8SnsRuntime !== 'undefined') Chatu8SnsRuntime._onMessageDeleted();
      });
      listen(events.CHAT_CHANGED, () => {
        chatSessionEpoch++;
        cleanedFloorCache.clear();
        previousWindow = null;
        blockedScanCache = null;
        outfitScanCache = null;
        DirectorProfiles.onChatChanged();
        lastSyncSig = '';
        lastMutedGreenlightHits = [];
        WardrobeCasting.onChatChanged(undefined, true).catch(() => {});
        try {
          if (typeof WardrobeUI !== 'undefined') {
            WardrobeUI.closeCrewDrawer();
            const bd = topDoc.getElementById(BACKDROP_ID);
            if (bd && bd.classList.contains('open')) WardrobeUI.syncStatusEntry();
          }
        } catch {}
        activeBatchMode = false;
        blockedBatchMode = false;
        activeSelIds.clear();
        blockedSelIds.clear();
        scheduleSync(400, '切换聊天');
        if (typeof Chatu8SnsRuntime !== 'undefined') Chatu8SnsRuntime._onChatChanged();
      });
    }
    if (isNativeBuild) listen(events.APP_READY, mountNativeExtension);
    else listen(stAdapter.getButtonEvent(BUTTON_NAME), toggleModal);
  }

