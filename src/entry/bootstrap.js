  // ==================== 实例生命周期、Node 测试导出与浏览器启动入口 (entry/bootstrap.js) ====================
  const atlasController = { version: SCRIPT_VERSION, instanceId: INSTANCE_ID, destroy: cleanupUI };
  let started = false;
  function cleanupUI() {
    if (isDestroyed) return;
    started = false;
    try { if (typeof PersistStore !== 'undefined') { PersistStore.flushAll(); PersistStore.cancelAll(); } } catch {}
    try { if (typeof OverlayStack !== 'undefined') OverlayStack.clear(); } catch {}
    isDestroyed = true;
    cleanedFloorCache.clear();
    previousWindow = blockedScanCache = outfitScanCache = null;
    cleanupDirector();
    DirectorProfiles.cleanup();
    try { lifecycleAbort.abort(); } catch {}
    cancelScriptCheck();
    try { removeAtlasWindowListeners(); } catch {}
    try { if (typeof stopEggImageObserver === 'function') stopEggImageObserver(); } catch {}
    try { if (typeof stopChatu8BilingualObserver === 'function') stopChatu8BilingualObserver(); } catch {}
    try { if (typeof Chatu8SnsRuntime !== 'undefined') Chatu8SnsRuntime.stop({ restoreDom: true }); } catch {}
    try { if (typeof Chatu8SnsStore !== 'undefined') Chatu8SnsStore.closeSnsDb(); } catch {}
    try { WardrobeUI.cleanup(); } catch {}
    try { WardrobeCasting.closeDb(); } catch {}
    try { if (typeof Chatu8FolioRuntime !== 'undefined') Chatu8FolioRuntime.closeBoundAlbumModal(); } catch {}
    try { if (typeof Chatu8BoundVault !== 'undefined') Chatu8BoundVault.closeDb(); } catch {}
    try { if (typeof cleanupMoyutai === 'function') cleanupMoyutai(); } catch {}
    try { if (typeof closeEggDB === 'function') closeEggDB(); } catch {}
    try { if (typeof closeSharedDB === 'function') closeSharedDB(); } catch {}
    if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
    terminateScanWorker();
    if (perfStats.fpsRafId) { cancelAnimationFrame(perfStats.fpsRafId); perfStats.fpsRafId = 0; perfStats.fpsActive = false; }
    if (debounceTimer) clearTimeout(debounceTimer);
    if (toastTimer) clearTimeout(toastTimer);
    if (workSearchTimer) clearTimeout(workSearchTimer);
    if (charSearchTimer) clearTimeout(charSearchTimer);
    if (blkSearchTimer) clearTimeout(blkSearchTimer);
    if (outfitSearchTimer) clearTimeout(outfitSearchTimer);
    stAdapter.destroy();
    try { if (isNativeBuild) unmountNativeExtension(); } catch {}
    try { if (restoreChatu8Emit) restoreChatu8Emit(); } catch {}
    try { if (restoreNaiTextFetch) restoreNaiTextFetch(); } catch {}
    try { if (perfLongTaskObs) { perfLongTaskObs.disconnect(); perfLongTaskObs = null; } } catch {}
    try { if (typeof AtlasBus !== "undefined" && AtlasBus.clear) AtlasBus.clear(); } catch {}
    try { if (typeof atlasPublicApi !== "undefined" && topWin.FanworkAtlasAPI === atlasPublicApi) delete topWin.FanworkAtlasAPI; } catch {}
    try {
      if (topWin[CTRL_KEY] === atlasController) {
        delete topWin[CTRL_KEY];
        purgeStaleDOM();
      }
    } finally {
      if (topWin.__FANWORK_ATLAS_LOCK__ === atlasLock) delete topWin.__FANWORK_ATLAS_LOCK__;
    }
  }


  async function init() {
    if (started) return;
    // 已排队的 ready 回调不能在原生接管或 pagehide 后重新抢锁。
    if (isAtlasCommonJS && !claimAtlasLock()) return;
    if (topWin.__FANWORK_ATLAS_LOCK__ !== atlasLock) return;
    started = true;
    resetLifecycleAbortIfNeeded();
    topWin[CTRL_KEY] = atlasController;
    try { if (typeof moyutaiRecoverCrashGuard === 'function') moyutaiRecoverCrashGuard(); } catch {}
    mountUI();
    bindEvents();
    DirectorProfiles.onChatChanged(true);
    if (isNativeBuild) mountNativeExtension();
    if (typeof scheduleBootReleaseCheck === 'function') scheduleBootReleaseCheck();
    if (eggCfg.enabled) startEggImageObserver();
    try { if (typeof startChatu8BilingualObserver === 'function') startChatu8BilingualObserver(); } catch {}
    try { if (typeof WardrobeDnaBridge !== 'undefined') WardrobeDnaBridge.getDnaApi(); } catch {}
    try { if (typeof Chatu8SnsRuntime !== 'undefined' && cfg.enableSnsReplies !== false) Chatu8SnsRuntime.start(); } catch {}
    try {
      const __idbT0 = performance.now();
      const [saved, bakExists] = await Promise.all([loadPackFromDB(), hasBackupInDB().catch(() => false)]);
      perfStats.idbLoadMs = Number((performance.now() - __idbT0).toFixed(1));
      if (isDestroyed) return;
      hasBackup = Boolean(bakExists);
      const hasDiyCustomOnBoot = Array.isArray(cfg.diyCustomChars) && cfg.diyCustomChars.length > 0;
      if (saved && Array.isArray(saved.records) && saved.records.length > 0) {
        const ok = await buildIndexAsync(saved);
        if (!ok || isDestroyed) return;
        updatePanelUI();
        scheduleSync(800, '启动自动扫描');
      } else if (hasDiyCustomOnBoot) {
        buildIndex({ version: 'diy-only', count: 0, volumes: [], records: [], workMeta: {}, outfits: [] });
        updatePanelUI();
        scheduleSync(800, '启动自动扫描');
      }
    } catch (err) {
      lastDiag.worldbookStatus = `IndexedDB 提示：${err && err.message ? err.message : String(err)}`;
      updatePanelUI();
    }
  }

  if (isAtlasCommonJS) {
    module.exports = {
      stAdapter,
      DirectorDualCore, DirectorControls, DirectorFeatures, DirectorProfiles, DirectorBridge, DirectorHelp, renderDirectorTab, directorEggLinkHtml,
      Chatu8SnsProtocol, Chatu8SnsStore, Chatu8SnsRuntime, Chatu8FolioRuntime, Chatu8BoundVault,
      CastingMatch, WardrobeThemes, WardrobeSnapshots, WardrobeDnaBridge, WardrobeCasting, WardrobeUI, resolveEffectiveFontScale,
      getLastMutedGreenlightHits: () => lastMutedGreenlightHits,
      getLastDiag: () => lastDiag,
      setRecordPosts: posts => { recordPosts = Uint32Array.from(posts); },
      eggResolveDesiredCount, buildEggWorldbookBundleContent, eggSyncWithPresetCount,
      eggPadBundleToCount, ensureActiveEggForSync, scheduleEggRefreshOnConfigChange, flushEggConfigRefresh, hasPendingEggConfigRefresh,
      eggGetActiveBundle, eggRollBatch, eggRecordSendHistory, renderEggTab,
      getEggLocked: () => eggLocked,
      setEggLocked: v => { eggLocked = Boolean(v); },
      setEggActiveBundle: list => { eggActiveBundle = Array.isArray(list) ? list.slice() : []; eggActiveCurrent = eggActiveBundle[0] || null; },
      getEggSendHistory: () => eggSendHistory,
      setEggMemoryPack: (manifest, shards = {}) => {
        if (!eggManifestsCache) eggManifestsCache = new Map();
        if (manifest) eggManifestsCache.set(manifest.packId, manifest);
        for (const [k, v] of Object.entries(shards || {})) eggShardLRU.set(`${manifest.packId}::${k}`, v);
      },
      RELAY_BOOK_NAME,
      RELAY_OUTLET_NAME,
      cleanTavernText,
      cleanDisplayCharName,
      buildCloudCandidateUrls,
      compareAtlasVersion,
      fetchFreshCloudManifest,
      detectChatu8ForceValue,
      applySelectionContainer,
      resolveRelativeUrl,
      buildIndex,
      normalizeImportedRecords,
      computeCanonicalId,
      healthAuditRecords,
      deduplicateCurrentRecords,
      mergePackRecords,
      getPinnedIds: () => cfg.pinnedIds,
      setPinnedIds: (ids) => { cfg.pinnedIds = ids; },
      getBlockedIds: () => cfg.blockedIds,
      setBlockedIds: (ids) => { cfg.blockedIds = ids; },
      getIdToIdx: () => idToIdx,
      scanTextForMatches,
      getRecentChatPayload,
      formatFloorLabel,
      describeCharTriggerInfo,
      scanBlockedHitsInText,
      setSkipGreeting: (v) => { cfg.skipGreeting = Boolean(v); },
      getWorkCatalog: () => workCatalog,
      getFilteredSortedWorks,
      setCatFilter: (c, s = 'all', sort = 'year_desc') => { selectedCat = c; selectedSub = s; workSortMode = sort; },
      setScopeWorks: (arr) => { cfg.scopeWorks = arr; },
      setScopeMode: (m) => { cfg.scopeMode = m === 'home_plus_all' ? 'home_plus_all' : 'only'; },
      setScopeSingleTrigger: (v) => { cfg.scopeSingleTrigger = v !== false; },
      getScopeExtraMap,
      getPackMeta: () => packMeta,
      getCurrentPackSnapshot,
      RE_SKIN_PAREN_GLOBAL,
      init,
      toggleModal,
      cleanupUI,
      matchSingleKey,
      findChatu8Config,
      findChatu8DnaConfig,
      computeChatu8DnaCardKey,
      syncChatu8Whitelist,
      importMergePack,
      downloadCloudPack,
      getOutfitsCount: () => outfits.length,
      getRecords: () => records,
      extractCharTraits,
      inferWorkRegion,
      getWorkEra,
      setRegionEraFilter: (reg = 'all', era = 'all') => { selectedRegion = reg; selectedEra = era; },
      renderBaiBaiPanel,
      isBaiBaiInstalled,
      getEffectiveBaiBaiRelayMode,
      setBaiBaiRelayMode: (mode = 'off') => { cfg.baibaiRelayMode = ['off', 'outlet', 'inject'].includes(mode) ? mode : 'off'; },
      inspectRelayWorldbookActivation,
      ensureRelayWorldbookGlobalActive,
      unbindRelayWorldbookGlobal,
      inspectBaiBaiExcludes,
      buildRelayWorldbookEntries,
      tagZhLookup,
      tagZhSplitTokens,
      tagZhRenderPillsHtml,
      tagBankHasSrcCode,
      tagBankGetStatus,
      tagBankParseData,
      tagZhSetMemoryBundle: ({ dict = null, bank = null } = {}) => {
        if (dict) tagZhDict = tagZhParseDictionary(dict);
        if (bank) {
          tagBankData = tagBankParseData(bank);
          tagBankRebuildLookupMap(tagBankData);
        }
      },
      tagZhBuildSyncFingerprint,
      tagZhNormalizeRemoteMeta,
      tagZhEvaluateDictStatus,
      tagZhSyncCloudBundle,
      moyutaiHasBlockingOverlay,
      moyutaiHasAnyPromptContent,
      moyutaiCanGenerate,
      moyutaiArmGenerateGuard,
      eggResolveUnifiedTheme,
      eggGetPackWeight,
      eggGetCategoryWeight,
      eggGetEffectiveWeight,
      eggComputePoolDistribution,
      eggPickWeightedItem,
      eggResetRecommendedWeights,
      buildEggWorldbookContent,
      buildEggWorldbookBundleContent,
      getEggCfg: () => eggCfg,
      moyutaiParseCharPrompt,
      moyutaiParseOutfitPrompt,
      moyutaiCreateBlock,
      moyutaiGetMaxChars,
      moyutaiUnpackBlockIntoPrompt,
      moyutaiGetScopeBlockIndices,
      moyutaiMoveBlockInScope,
      moyutaiCloneBlock,
      moyutaiToggleScopeBlocks,
      moyutaiPackTextToBlock,
      promptEditValidateSafeToken,
      promptEditInsertAtSpan,
      promptEditInsertAtSectionEdge,
      promptEditExtractSelection,
      moyutaiRemoveCharAt,
      moyutaiClearScene,
      moyutaiInspectChatu8,
      moyutaiImportChatu8ProfileIntoSandbox,
      moyutaiAssemblePrompt,
      moyutaiBuildInspectorPayload,
      moyutaiConvertPromptForComfyOrSd,
      moyutaiApplyChatu8SandboxOverrides,
      moyutaiSearchAutocomplete,
      chatu8ParseHybridPrompt,
      chatu8ExtractProseKeywords,
      chatu8DeleteSpanFromPrompt,
      startChatu8BilingualObserver,
      stopChatu8BilingualObserver,
      INJECTED_SCAN_WORKER_SRC,
      scanTextForOutfits,
      getOutfit2Gram: () => outfit2Gram,
      cleanViaChatu8Regex,
      runSync, scanWindow,
      scheduleSync,
      installChatu8PreGenGate,
      splitNovelAITextBlock,
      normalizeNovelAIPrompt,
      captureChatu8RawTextSnapshots,
      repairNovelAICaption,
      repairNovelAIFetchBody,
      installNaiTextFetchFixer,
      setEnabled: (v) => { cfg.enabled = Boolean(v); },
      setOutfitAutoTrigger: (v) => { cfg.outfitAutoTrigger = Boolean(v); },
      getLastMatched: () => lastMatched,
      getLastMatchedOutfits: () => lastMatchedOutfits,
      moyutaiSearchAtlasCharsFast,
      moyutaiEnsureAtlasSearchIndex,
      moyutaiNormalizeState,
      moyutaiNormalizeInlineAnchor,
      moyutaiGetSafeInlineBoundaries,
      moyutaiSnapAnchorOffsetToSafeBoundary,
      moyutaiBuildInlineAnchor,
      moyutaiResolveInlineAnchor,
      moyutaiSyncInlineAnchorsToText,
      moyutaiSetBlockInlineAnchor,
      moyutaiStepBlockInlineAnchor,
      moyutaiBuildInlineFlowSegments,
      moyutaiCompileScopedInlinePrompt,
      moyutaiSaveAbSlot,
      moyutaiApplyAbSlot,
      moyutaiClearAbSlot,
      moyutaiSetPositiveText,
      moyutaiSetCharPositiveText,
      renderMoyutaiTab,
      chatu8UnwrapWeightGroupSpan,
      chatu8SyncWriteTextarea,
      moyutaiInsertTokenIntoBlock,
      moyutaiRecoverCrashGuard,
      moyutaiTriggerGenerate,
      moyutaiGetRuntime: () => moyutaiRuntime,
      moyutaiGetState: () => moyutaiState,
      AtlasBus,
      AtlasCardActions,
      AtlasTabs,
      CONFIG_SCHEMA,
      atlasPublicApi,
      savePackToDB,
      loadPackFromDB,
      saveBackupToDB,
      loadBackupFromDB,
      saveCharShardToDB,
      commitShardedMetaToDB,
      hydrateFullRecordsForExport,
      hydrateTraitsFromChunksIfNeeded,
      buildIndexAsync,
      applyDiyIncrementalUpdate,
      postWorkerDiyPatch,
      buildCurrentDiyPatchPayload,
      tagZhSearchFast,
      tagZhGetStatus,
      moyutaiLoadEggCatalog,
      moyutaiResolveEggEntry,
      moyutaiRefreshEggManifestCount,
      moyutaiSearchEggsDeepAsync,
      eggIdbSavePack,
      eggIdbClearAll,
      purgeStaleDOM,
      getRecordTraits: () => recordTraits,
      getLifecycleSignal: () => lifecycleAbort.signal,
      OverlayStack,
      PersistStore,
      DelegatedRouter,
      saveCfgDebounced,
      moyutaiSaveStateDebounced,
      SCAN_CORE_RE_SKIN,
      scanCoreEvaluateCandidate,
      scanCoreFinalizeHits,
      extractChatu8FullReplyText,
      getChatu8LastFullReply: () => chatu8LastFullReply,
      setChatu8FullReplyViewerEnabled,
      mountChatu8FullReplyBar,
      openChatu8FullReplyModal,
      closeChatu8FullReplyModal,
      Chatu8PolaroidBackRuntime, Chatu8DoubleImageRuntime, GuidePackLoader, isChatu8TriggerButton, onEggChatu8ImageGenRequest,
    };
  } else {
    topWin[CTRL_KEY] = atlasController;
    try { topWin.FanworkAtlasAPI = atlasPublicApi; } catch {}
    try { window.addEventListener('pagehide', cleanupUI, getLifecycleOpts()); } catch {}
    const start = () => init().catch((err) => {
      cleanupUI();
      if (isNativeBuild && typeof mountNativeEmergencyRecovery === 'function') {
        try { mountNativeEmergencyRecovery(err); } catch {}
      }
      console.error('同人图鉴初始化失败', err);
    });
    if (typeof $ === 'function') $(start);
    else if (topDoc.readyState === 'loading') topDoc.addEventListener('DOMContentLoaded', start, { once: true, ...getLifecycleOpts() });
    else void start();
  }
