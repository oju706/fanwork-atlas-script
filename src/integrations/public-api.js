  // ==================== 可扩展插槽与外部互通 FanworkAtlasAPI (integrations/public-api.js) ====================

  // -------------------- v2.7.0 可扩展插槽（事件总线 / 卡片动作 / 声明式配置 / 页签注册 / 外部互通 API） --------------------
  const AtlasBus = (() => {
    const map = new Map();
    return {
      on(ev, fn) { if (!map.has(ev)) map.set(ev, new Set()); map.get(ev).add(fn); return () => map.get(ev)?.delete(fn); },
      off(ev, fn) { map.get(ev)?.delete(fn); },
      clear() { map.clear(); },
      emit(ev, payload) { const s = map.get(ev); if (!s) return; for (const fn of s) { try { fn(payload); } catch {} } },
    };
  })();
  const AtlasCardActions = {
    _reg: { char: [], outfit: [] },
    register(scope, def) {
      if (!this._reg[scope] || !def || !def.id) return;
      this._reg[scope] = this._reg[scope].filter((x) => x.id !== def.id);
      this._reg[scope].push(def);
    },
    list(scope) { return (this._reg[scope] || []).slice(); },
  };
  const AtlasTabs = {
    _reg: [],
    register(def) {
      if (!def || !def.id) return;
      this._reg = this._reg.filter((x) => x.id !== def.id);
      this._reg.push(def);
    },
    list() { return this._reg.slice(); },
  };
  AtlasTabs.register({ id: 'director', label: '预设', title: '正文生图预设' });
  const CONFIG_SCHEMA = [
    { key: 'enabled', type: 'boolean', default: true, label: '启用自动绿灯扫描' },
    { key: 'enableOutfits', type: 'boolean', default: true, label: '启用独立服装区' },
    { key: 'outfitAutoTrigger', type: 'boolean', default: false, label: '服装正文自动触发' },
    { key: 'smartSkinFilter', type: 'boolean', default: true, label: '智能防重复皮肤过滤' },
    { key: 'skipGreeting', type: 'boolean', default: true, label: '跳过第 0 楼开场白' },
  ];
  const atlasPublicApi = {
    version: SCRIPT_VERSION,
    wardrobe: WardrobeCasting,
    openWardrobeCrew: () => WardrobeUI.openCrewDrawer(),
    getLastMutedGreenlightHits: () => lastMutedGreenlightHits.map(h => ({ ...h, matchedKeys: [...(h.matchedKeys || [])] })),
    getWardrobeSettings: DirectorBridge.getWardrobeSettings,
    getStats: () => ({
      version: SCRIPT_VERSION,
      packVersion: (packMeta && packMeta.version) || '',
      chars: records.length,
      works: workByTag.size,
      outfits: outfits.length,
      taxonomyWorks: Object.keys(packWorkTaxonomy || {}).length,
      scopeAliasesWorks: (packMeta && packMeta.scopeAliases) ? Object.keys(packMeta.scopeAliases).length : 0,
      scopeAliasesMeta: (packMeta && packMeta.scopeAliasesMeta) || null,
      charHotSplit: isHotSplitMode,
      outfitHotSplit: isOutfitHotSplitMode,
      sharded: isShardedStoreMode,
    }),
    searchChars: (query, limit = 30) => {
      const q = String(query || '').trim().toLowerCase();
      if (!q || records.length === 0) return [];
      const out = [];
      for (let i = 0; i < records.length && out.length < limit; i++) {
        const r = records[i];
        if ((r[0] && r[0].toLowerCase().includes(q)) || (Array.isArray(r[1]) && r[1].some((k) => String(k).toLowerCase().includes(q)))) {
          out.push({ idx: i, cid: recordIds[i], name: r[0], wtag: recordWorkTag[i] || '', keys: r[1] || [] });
        }
      }
      return out;
    },
    getRandomChar: (wtag = '') => {
      const pool = wtag && workByTag.has(wtag) ? workByTag.get(wtag).indices : null;
      const n = pool ? pool.length : records.length;
      if (n === 0) return null;
      const idx = pool ? pool[Math.floor(Math.random() * n)] : Math.floor(Math.random() * n);
      const r = records[idx];
      return r ? { idx, cid: recordIds[idx], name: r[0], wtag: recordWorkTag[idx] || '', keys: r[1] || [] } : null;
    },
    getCharDetail: async (cidOrIdx) => {
      const ver = indexVersion;
      const idx = typeof cidOrIdx === 'number' ? cidOrIdx : idToIdx.get(String(cidOrIdx));
      if (idx === undefined || idx < 0 || idx >= records.length) return null;
      const r = records[idx];
      const snap = { idx, cid: recordIds[idx], name: r[0], wtag: recordWorkTag[idx] || '', keys: Array.isArray(r[1]) ? r[1].slice() : [], sec: Array.isArray(r[2]) ? r[2].slice() : [] };
      const cmap = await fetchCharContentsByIndices([idx]);
      if (indexVersion !== ver || isDestroyed) return null;
      return { ...snap, content: cmap.get(idx) || r[3] || '' };
    },
    getOutfitDetail: async (oidOrIdx) => {
      const ver = indexVersion;
      const idx = typeof oidOrIdx === 'number' ? oidOrIdx : outfitIdToIdx.get(String(oidOrIdx));
      if (idx === undefined || idx < 0 || idx >= outfits.length) return null;
      const o = outfits[idx];
      const snap = { idx, oid: outfitIds[idx], name: o[0], wtag: o[5] || '', cat: o[6] || '', workCn: o[7] || '', otag: o[8] || '', odet: o[9] || '', taxSubs: Array.isArray(o[10]) ? o[10].slice() : [] };
      const omap = await fetchOutfitContentsByIndices([idx]);
      if (indexVersion !== ver || isDestroyed) return null;
      return { ...snap, content: omap.get(idx) || o[3] || '' };
    },
    bus: AtlasBus,
    cardActions: AtlasCardActions,
    tabs: AtlasTabs,
    configSchema: CONFIG_SCHEMA,
  };
  atlasPublicApi.egg = {
    apiVersion: 1,
    getCfg: () => ({ ...eggCfg, slotQuotas: { ...(eggCfg.slotQuotas || { content: 1, outfit: 1, persona: 1 }) } }),
    rollOne: eggRollOne,
    rollBatch: eggRollBatch,
    getActiveBundle: eggGetActiveBundle,
    buildPayload: (target) => {
      const list = Array.isArray(target) ? target : (target ? [target] : eggGetActiveBundle());
      if (!list.length) return '';
      if (list.length === 1) return buildEggWorldbookContent(list[0]);
      return list.map((it, idx) => `--- 彩蛋 #${idx + 1} ---\n${buildEggWorldbookContent(it)}`).join('\n\n');
    },
    onRotate: eggOnRotate,
    importFile: eggImportFile,
    importFromCloudUrl: eggImportFromCloudUrl,
    getHistory: () => eggSendHistory.slice(),
    clearHistory: () => { eggClearSendHistory(); },
  };
