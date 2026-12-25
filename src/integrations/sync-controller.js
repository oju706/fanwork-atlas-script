  // ==================== 主同步编排 runSync 与酒馆事件监听 (integrations/sync-controller.js) ====================
  // -------------------- 主同步流程 --------------------
  let previousWindow;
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
        const FLOOR_SEP = '\n\x1e\n';
        const fmtFloor = (id, role, txt) => {
          const tag = role === 'assistant' ? 'AI输出' : (role === 'user' ? '玩家输入' : '系统');
          const floorHint = id === 0 ? '第0楼·开场白' : `第${id}楼`;
          return `[${floorHint} · ${tag}]\n${txt}`;
        };
        let rxRaw = payload.rawText;
        let rxLabeled = payload.labeledText || payload.rawText;
        let rxUsed = false;
        if (Array.isArray(payload.floors) && payload.floors.length > 0) {
          const joinedInput = payload.floors.map((f) => String(f.text || '')).join(FLOOR_SEP);
          const rxRes = await cleanViaChatu8Regex(joinedInput);
          rxUsed = Boolean(rxRes.used);
          if (rxUsed) {
            const parts = String(rxRes.text || '').split('\x1e');
            if (parts.length === payload.floors.length) {
              const cleanedFloors = parts.map((p, idx) => {
                let s = p;
                if (idx > 0 && s.startsWith('\n')) s = s.slice(1);
                if (idx < parts.length - 1 && s.endsWith('\n')) s = s.slice(0, -1);
                return s;
              });
              rxRaw = cleanedFloors.join('\n\n');
              recentFloors = recentFloors.map(f => {
                const at = payload.floors.findIndex(row => row.id === f.id);
                return at < 0 ? f : { ...f, text: cleanedFloors[at] };
              });
              rxLabeled = payload.floors.map((f, idx) => fmtFloor(f.id, f.role, cleanedFloors[idx])).join('\n\n');
            } else {
              rxRaw = String(rxRes.text || '').replace(/\x1e/g, '\n');
              rxLabeled = `[${formatFloorLabel(floorIds)}]\n${rxRaw}`;
            }
          }
        } else {
          const hasDistinctLabeled = Boolean(payload.labeledText && payload.labeledText !== payload.rawText);
          const combinedIn = hasDistinctLabeled ? `${payload.rawText}${FLOOR_SEP}${payload.labeledText}` : payload.rawText;
          const rxRes = await cleanViaChatu8Regex(combinedIn);
          rxUsed = Boolean(rxRes.used);
          if (rxUsed) {
            if (hasDistinctLabeled) {
              const parts = String(rxRes.text || '').split('\x1e');
              rxRaw = (parts[0] || '').replace(/\n$/, '');
              rxLabeled = parts.length > 1 ? parts.slice(1).join('\n').replace(/^\n/, '') : rxRaw;
            } else {
              rxRaw = rxRes.text;
              rxLabeled = rxRes.text;
            }
          }
        }
        scanTarget = cfg.cleanText ? cleanTavernText(rxRaw) : rxRaw;
        const fullLabeled = cfg.cleanText ? cleanTavernText(rxLabeled) : rxLabeled;
        var regexModeTag = rxUsed ? (cfg.cleanText ? '智绘姬正则 + 本地清洗' : '纯智绘姬正则') : (cfg.cleanText ? '本地清洗' : '原文未洗');
        cleanLen = scanTarget.length;
        preview = fullLabeled;

        const version = indexVersion;
        const storyMode = await WardrobeCasting.loadChatStore(chatKey).then(store => store.storyMode, () => 'fanwork');
        let autoHits = await scanWindow(scanTarget,{ chatKey,ctx,force,storyMode,floors:payload.floors,totalFloors:payload.totalFloors });
        if (isDestroyed || myChatEpoch !== chatSessionEpoch || version !== indexVersion) return;
        lastBlockedFloorHits = storyMode === 'original' ? [] : scanBlockedHitsInText(scanTarget);
        const dnaRecords = WardrobeCasting.readChatu8DnaRecords(ctx);
        // 先过滤再计入 maxEntries。衣柜存储故障时照常写入原有绿灯。
        let boundCanonHits = [];
        try {
          const filtered = await WardrobeCasting.filterGreenlightHits(chatKey, autoHits, dnaRecords, recentFloors);
          if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
          autoHits = filtered.hits;
          lastMutedGreenlightHits = filtered.mutedHits;
          boundCanonHits = await WardrobeCasting.resolveBoundCanonHits(chatKey, scanTarget, dnaRecords);
          if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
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
        if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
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
          const oHits = scanTextForOutfits(scanTarget);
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
        ? `E:${(typeof eggActiveCurrent !== 'undefined' && eggActiveCurrent && eggActiveCurrent.id) ? eggActiveCurrent.id : 'PENDING'}`
        : 'E:OFF';
      const bbModeNow = (typeof getEffectiveBaiBaiRelayMode === 'function') ? getEffectiveBaiBaiRelayMode() : 'off';
      const sigBb = `BB:${bbModeNow}:${(bbModeNow !== 'off' && cfg.baibaiConstantEntries !== false) ? 1 : 0}`;
      const wardrobeSig = wardrobePayload.sig;
      const sig = `${sigChars}||${sigOutfits}||${sigEgg}||EN:${cfg.enabled ? 1 : 0}||${sigBb}||W:${wardrobeSig}`;
      if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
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

      if (!force && !chatu8SelectionStale && !baibaiBindingStale && sig === lastSyncSig) {
        lastDiag = {
          ...lastDiag,
          trigger: reason,
          time: nowStr,
          costMs: Date.now() - t0,
          msgCount,
          floorIds,
          skippedGreeting,
          regexMode: typeof regexModeTag === 'string' ? regexModeTag : '',
          rawLen,
          cleanLen,
          preview,
          wardrobeError,
          skippedNoChange: true,
        };
        updatePanelUI();
        return;
      }

      const contentMap = await fetchCharContentsByIndices(merged.map((m) => m.idx));
      if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
      const outfitContentMap = mergedOutfits.length > 0 ? await fetchOutfitContentsByIndices(mergedOutfits.map((x) => x.idx)) : null;
          if (typeof ensureActiveEggForSync === 'function') await ensureActiveEggForSync(false);
          if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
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
      if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
      await writeRelayWorldbook(entries);
      if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
      try {
        if (sentEggSnap && sentEggPayload && typeof eggRecordSendHistory === 'function') {
          eggRecordSendHistory(sentEggSnap, sentEggPayload, reason);
        }
      } catch {}
      let realEntries = entries;
      try {
        const fetched = await stAdapter.getWorldbook(RELAY_BOOK_NAME);
        if (Array.isArray(fetched) && fetched.length > 0) realEntries = fetched;
      } catch {}
      if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
      const chatu8Msg = syncChatu8Whitelist(realEntries);
      const costMs = Date.now() - t0;

      lastSyncSig = sig;
      lastSyncedEnabled = Boolean(cfg.enabled);
      lastDiag = {
        trigger: reason,
        time: nowStr,
        costMs,
        msgCount,
        floorIds,
        skippedGreeting,
        regexMode: typeof regexModeTag === 'string' ? regexModeTag : '',
        rawLen,
        cleanLen,
        preview,
        wardrobeError,
        worldbookStatus: `已写入 ${RELAY_BOOK_NAME}（${merged.length} 条绿灯）`,
        chatu8Status: chatu8Msg,
        skippedNoChange: false,
      };
      updatePanelUI();

      const floorLabel = formatFloorLabel(floorIds);
      const isQuietAuto = !force && (reason === '启动自动扫描' || reason === '切换聊天');
      if (merged.length > 0) {
        if (!isQuietAuto) {
          const names = merged.slice(0, 4).map((m) => m.name).join('、') + (merged.length > 4 ? ` 等${merged.length}人` : '');
          showToast(`🟢 ${floorLabel}命中（${costMs}ms）：${names}`);
        }
      } else if (force) {
        if (skippedGreeting && msgCount === 0) {
          showToast(`⚪ 已跳过第 0 楼开场白，等待 AI 新回复`);
        } else {
          showToast(`⚪ 已扫${floorLabel}（${costMs}ms），未命中角色`);
        }
      }
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      lastDiag = { ...lastDiag, trigger: reason, time: new Date().toLocaleTimeString(), costMs: Date.now() - t0, worldbookStatus: `写入异常：${msg}` };
      updatePanelUI();
      showToast(`🔴 同步异常：${msg}`, true);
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
      listen(events.MESSAGE_RECEIVED, (id) => {
        if (shouldFastSyncForBaiBai()) {
          if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null; scheduledForce = false; }
          runSync(false, '收到AI回复');
        } else {
          scheduleSync(200, '收到AI回复');
        }
        if (typeof Chatu8SnsRuntime !== 'undefined') Chatu8SnsRuntime._onMessageRendered(id);
      });
      listen(events.MESSAGE_SENT, () => {
        if (cfg.scanRole === 'all') scheduleSync(200, '发送消息');
        if (typeof onEggGenerationTriggered === 'function') onEggGenerationTriggered('发送消息');
      });
      listen(events.MESSAGE_EDITED, (id) => {
        scheduleSync(250, '编辑消息');
        if (typeof Chatu8SnsRuntime !== 'undefined') Chatu8SnsRuntime._onMessageRendered(id);
      });
      listen(events.MESSAGE_SWIPED, (id) => {
        if (shouldFastSyncForBaiBai()) {
          if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null; scheduledForce = false; }
          runSync(false, '切换回复');
        } else {
          scheduleSync(250, '切换回复');
        }
        if (typeof onEggGenerationTriggered === 'function') onEggGenerationTriggered('切换回复');
        if (typeof Chatu8SnsRuntime !== 'undefined') Chatu8SnsRuntime._onMessageRendered(id);
      });
      listen(events.GENERATION_STARTED, () => { if (typeof onEggGenerationTriggered === 'function') onEggGenerationTriggered('开始生成'); });
      listen(events.MESSAGE_DELETED, () => {
        scheduleSync(250, '删除消息');
        if (typeof Chatu8SnsRuntime !== 'undefined') Chatu8SnsRuntime._onMessageDeleted();
      });
      listen(events.CHAT_CHANGED, () => {
        chatSessionEpoch++;
        DirectorProfiles.onChatChanged();
        lastSyncSig = '';
        lastMutedGreenlightHits = [];
        WardrobeCasting.onChatChanged().catch(() => {});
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

