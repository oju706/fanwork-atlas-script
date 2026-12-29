  // ==================== 独立彩蛋引擎：树形目录与双列防社死图片墙 UI (eggs/egg-ui.js) ====================
  // ---------- 官网同款树形目录 + 2列防社死图片墙 UI (Step 2) ----------
  let eggDiyOpen = false, eggGuideInlineOpen = false, eggDiyEditId = '';
  function openEggDiyPanel() { eggDiyOpen = true; }

  function cleanupEggTabDom() {
    OverlayStack.remove('egg-detail-modal');
    OverlayStack.remove('egg-weight-modal');
    try {
      const pane = topDoc.getElementById('fg_pane_eggs');
      if (pane && pane.childNodes.length) {
        pane.querySelectorAll('img').forEach((im) => { try { im.removeAttribute('src'); } catch {} });
        pane.innerHTML = '';
      }
    } catch {}
  }

  function ensureEggUiCss() {
    let st = topDoc.getElementById('fg_egg_extra_css');
    const cssVer = `${SCRIPT_VERSION}-v550`;
    if (st && st.dataset.ver === cssVer) return;
    if (!st) { st = topDoc.createElement('style'); st.id = 'fg_egg_extra_css'; topDoc.head.appendChild(st); }
    st.dataset.ver = cssVer;
    const P = `#${MODAL_ID} #fg_pane_eggs`, M = `#${MODAL_ID}`;
    st.textContent = [
      `${P}{padding:12px 10px 36px!important;box-sizing:border-box!important;overflow:visible!important;flex:0 0 auto!important;width:100%!important;min-height:120px!important;color:var(--fg-text)}`,
      `${P}.active{display:block!important}${P} *{box-sizing:border-box;min-width:0}`,
      `${P} .fg-egg-card{display:block;flex:0 0 auto;border:1px solid var(--fg-border);border-radius:14px;padding:11px;margin-bottom:10px;background:var(--fg-card);color:var(--fg-text);width:100%;max-width:100%}`,
      `${P} .fg-egg-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px}`,
      `${P} .fg-egg-row,${P} .fg-egg-pills{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0;width:100%}${P} .fg-egg-row{align-items:center}`,
      `${P} .fg-egg-pill{display:inline-flex!important;align-items:center!important;gap:5px!important;padding:5px 10px!important;margin:0!important;border-radius:999px!important;border:1px solid var(--fg-border)!important;background:var(--fg-card-soft)!important;color:var(--fg-text)!important;font-size:12px!important;line-height:1.2!important;cursor:pointer;width:auto!important}`,
      `${P} .fg-egg-prob-grid{display:grid;grid-template-columns:1fr;gap:8px;margin-top:8px;width:100%}`,
      `${P} .fg-egg-prob-box{padding:8px 9px;border-radius:11px;background:var(--fg-card-soft);border:1px solid var(--fg-border);display:flex;flex-direction:column;gap:6px}`,
      `${P} .fg-egg-prob-hd{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px}`,
      `${P} .fg-egg-seg4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;width:100%}`,
      `${P} .fg-egg-seg-btn{padding:5px 3px!important;border-radius:8px!important;border:1px solid var(--fg-border)!important;background:var(--fg-input)!important;color:var(--fg-text)!important;font-size:11px!important;font-weight:600!important;line-height:1.2!important;cursor:pointer!important;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
      `${P} .fg-egg-seg-btn.active{background:var(--fg-brand)!important;color:var(--fg-brand-tx)!important;border-color:transparent!important}`,
      `${P} .fg-egg-finetune{display:flex;align-items:center;gap:6px;padding-top:4px;border-top:1px dashed var(--fg-border)}${P} .fg-egg-finetune input[type="range"]{flex:1;accent-color:var(--fg-brand);min-width:0}`,
      `${P} .fg-egg-dist-card{margin-top:8px;padding:8px 10px;border-radius:11px;background:var(--fg-card-soft);border:1px solid var(--fg-border);display:flex;flex-direction:column;gap:6px}`,
      `${P} .fg-egg-dist-bar{display:flex;width:100%;height:8px;border-radius:999px;overflow:hidden;background:var(--fg-border);gap:1px}${P} .fg-egg-dist-seg{height:100%;background:var(--fg-brand);min-width:2px}`,
      `${P} .fg-egg-dist-chips{display:flex;flex-wrap:wrap;gap:4px 8px;font-size:10.5px;color:var(--fg-muted)}`,
      `${P} .fg-egg-cat-strip,${P} .fg-egg-src-strip{display:flex;flex-wrap:nowrap;gap:6px;overflow-x:auto;padding:4px 0 6px;width:100%;-webkit-overflow-scrolling:touch;scrollbar-width:none}`,
      `${P} .fg-egg-cat-strip::-webkit-scrollbar,${P} .fg-egg-src-strip::-webkit-scrollbar,${P} .fg-egg-subbar::-webkit-scrollbar{display:none}`,
      `${P} .fg-egg-cat-chip{flex:0 0 auto;display:inline-flex;align-items:center;gap:4px;padding:5px 10px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid var(--fg-border);background:var(--fg-card);color:var(--fg-text);cursor:pointer;white-space:nowrap}`,
      `${P} .fg-egg-cat-chip .cnt{font-size:10.5px;opacity:.72;font-weight:500}${P} .fg-egg-cat-chip.active{background:var(--fg-brand);color:var(--fg-brand-tx);border-color:transparent}`,
      `${P} .fg-egg-cat-chip.active .cnt{opacity:.92;color:var(--fg-brand-tx)}${P} .fg-egg-cat-chip.is-low{border-style:dashed}${P} .fg-egg-cat-chip.is-off{opacity:.62;border-style:dotted}`,
      `${P} .fg-egg-subbar{display:flex;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;gap:5px;padding:6px 8px;margin:4px 0 6px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);width:100%}`,
      `${P} .fg-egg-subchip{flex:0 0 auto;display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:8px;font-size:11.5px;font-weight:600;border:1px solid var(--fg-border);background:var(--fg-input);color:var(--fg-text);cursor:pointer;line-height:1.25;white-space:nowrap}`,
      `${P} .fg-egg-subchip .cnt{font-size:10.5px;opacity:.68;font-weight:500}${P} .fg-egg-subchip.active{background:var(--fg-pin-bg);border-color:var(--fg-brand);color:var(--fg-pin-tx)}`,
      `${P} .fg-egg-curbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:6px 9px;margin:4px 0 8px;border-radius:10px;background:var(--fg-card);border:1px solid var(--fg-border);color:var(--fg-text);font-size:11.5px}`,
      `${P} .fg-egg-author-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:7px 10px;border-radius:10px;background:var(--fg-pin-bg);border:1px solid var(--fg-pin-bd);color:var(--fg-text);font-size:11.5px;margin:4px 0 8px}`,
      `${P} .fg-egg-input{display:block!important;width:100%!important;max-width:100%!important;min-width:0!important;padding:8px 10px!important;border-radius:10px!important;border:1px solid var(--fg-border)!important;font-size:12px!important;background:var(--fg-input)!important;color:var(--fg-text)!important}`,
      `${P} .fg-egg-badge-live,${P} .fg-egg-badge-off{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:600;white-space:nowrap}`,
      `${P} .fg-egg-badge-live{background:var(--fg-green-bg);border:1px solid var(--fg-green-bd);color:var(--fg-green-tx)}${P} .fg-egg-badge-off{background:var(--fg-card-soft);border:1px solid var(--fg-border);color:var(--fg-muted)}`,
      `${P} .fg-egg-payload-box{margin-top:8px;padding:8px 10px;border-radius:10px;background:var(--fg-input);color:var(--fg-text);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.5;white-space:pre-wrap;word-break:break-word;max-height:200px;overflow-y:auto;border:1px solid var(--fg-border)}`,
      `${P} .fg-egg-hist-wrap{margin-top:8px;padding:9px 10px;border-radius:10px;background:var(--fg-card);border:1px solid var(--fg-border)}`,
      `${P} .fg-egg-hist-list{display:flex;flex-direction:column;gap:6px;margin-top:6px}${P} .fg-egg-hist-item{padding:7px 9px;border-radius:9px;background:var(--fg-card-soft);border:1px solid var(--fg-border)}`,
      `${P} .fg-egg-hist-top{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}`,
      `${P} .fg-egg-hist-idx{display:inline-flex;align-items:center;justify-content:center;min-width:22px;padding:1px 6px;border-radius:999px;background:var(--fg-pin-bg);color:var(--fg-pin-tx);border:1px solid var(--fg-pin-bd);font-size:10.5px;font-weight:700}`,
      `${P} .fg-egg-hist-reason{display:inline-block;padding:1px 6px;border-radius:6px;background:var(--fg-pin-bg);border:1px solid var(--fg-pin-bd);color:var(--fg-pin-tx);font-size:10.5px;font-weight:600}`,
      `${P} .fg-egg-subtle-btn{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:3px!important;padding:4px 8px!important;border-radius:8px!important;border:1px solid var(--fg-border)!important;background:var(--fg-input)!important;color:var(--fg-text)!important;font-size:11px!important;font-weight:600!important;line-height:1.2!important;cursor:pointer!important;box-shadow:none!important;white-space:nowrap}`,
      `${P} .fg-egg-subtle-btn.is-picked{background:var(--fg-pin-bg)!important;border-color:var(--fg-brand)!important;color:var(--fg-pin-tx)!important}`,
      `${P} .fg-egg-subtle-btn.is-danger{color:var(--fg-danger-tx,#be123c)!important;border-color:var(--fg-pin-bd)!important;background:var(--fg-pin-bg)!important}`,
      `${P} .fg-egg-w3{display:inline-flex;align-items:center;border:1px solid var(--fg-border);border-radius:8px;overflow:hidden;background:var(--fg-input);flex-shrink:0}`,
      `${P} .fg-egg-w3-btn{padding:3px 7px!important;border:none!important;border-right:1px solid var(--fg-border)!important;background:transparent!important;color:var(--fg-muted)!important;font-size:10.5px!important;font-weight:700!important;cursor:pointer!important;line-height:1.3!important;white-space:nowrap}`,
      `${P} .fg-egg-w3-btn:last-child{border-right:none!important}${P} .fg-egg-w3-btn.active{background:var(--fg-brand)!important;color:var(--fg-brand-tx)!important}`,
      `${P} .fg-egg-w3-btn.active.is-low{background:var(--fg-pin-bg)!important;color:var(--fg-pin-tx)!important}${P} .fg-egg-w3-btn.active.is-off{background:var(--fg-muted)!important;color:var(--fg-brand-tx)!important}`,
      `${P} .fg-egg-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;width:100%;align-items:start}`,
      `${P} .fg-egg-vcard{display:flex;flex-direction:column;border:1px solid var(--fg-border);border-radius:12px;background:var(--fg-card);overflow:hidden;width:100%}`,
      `${P} .fg-egg-vcard.is-active-pick,${P} .fg-egg-item-card.is-active-pick{border-color:var(--fg-brand);box-shadow:0 0 0 2px var(--fg-pin-bg)}`,
      `${P} .fg-egg-vmedia{position:relative;width:100%;aspect-ratio:3/4;background:var(--fg-card-soft);overflow:hidden;display:flex;align-items:center;justify-content:center;cursor:pointer}`,
      `${P} .fg-egg-vmedia img{width:100%;height:100%;object-fit:cover;display:block;transition:filter .2s,transform .2s}${P} .fg-egg-vmedia.is-blurred img{filter:blur(22px) brightness(.72);transform:scale(1.08)}`,
      `${P} .fg-egg-blur-btn{position:absolute;z-index:5;padding:5px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.42);background:rgba(15,23,42,.82);color:#fff;font-size:11px;line-height:1.2;cursor:pointer;backdrop-filter:blur(6px);white-space:nowrap}`,
      `${P} .fg-egg-vmedia:not(.is-blurred) .fg-egg-blur-btn{right:6px;top:6px;padding:3px 7px;font-size:10px;opacity:.85}`,
      `${P} .fg-egg-vbadge{position:absolute;left:6px;top:6px;z-index:4;padding:2px 6px;border-radius:6px;background:rgba(15,23,42,.72);color:#fff;font-size:10px;backdrop-filter:blur(4px)}`,
      `${P} .fg-egg-wtag{position:absolute;left:6px;bottom:6px;z-index:4;padding:2px 6px;border-radius:6px;background:var(--fg-pin-bg);border:1px solid var(--fg-pin-bd);color:var(--fg-pin-tx);font-size:9.5px;font-weight:700}`,
      `${P} .fg-egg-vbody{padding:7px 8px 8px;display:flex;flex-direction:column;gap:4px}`,
      `${P} .fg-egg-vtitle{font-size:12px;font-weight:700;line-height:1.3;color:var(--fg-text);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:31px;cursor:pointer}`,
      `${P} .fg-egg-vmeta{font-size:10px;color:var(--fg-muted);line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
      `${P} .fg-egg-vactions{display:flex;gap:4px;padding-top:4px}${P} .fg-egg-vactions .fg-egg-subtle-btn{flex:1;padding:4px 5px!important;font-size:10px!important}`,
      `${M} .fg-egg-detail-mask{position:fixed;inset:0;z-index:2147483640;background:rgba(15,18,28,.56);display:flex;align-items:flex-end;justify-content:center;padding:0;backdrop-filter:blur(3px)}`,
      `${M} .fg-egg-detail-sheet{width:100%;max-width:100%;max-height:min(84vh,calc(var(--fg-vh,100dvh) - max(24px,var(--fg-safe-top,0px))));overflow-y:auto;background:var(--fg-card);color:var(--fg-text);border-top:1.5px solid var(--fg-brand);border-radius:16px 16px 0 0;padding:14px max(14px,var(--fg-safe-right,0px)) max(18px,var(--fg-safe-bottom,0px)) max(14px,var(--fg-safe-left,0px));box-shadow:0 20px 45px rgba(0,0,0,.32);display:flex;flex-direction:column;gap:8px;box-sizing:border-box}`,
      `${M} .fg-egg-detail-pre{padding:9px 10px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);color:var(--fg-text);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word;user-select:text}`,
      `${M} .fg-egg-note{padding:7px 10px;border-radius:9px;background:var(--fg-pin-bg);border:1px solid var(--fg-pin-bd);color:var(--fg-text);font-size:11.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word}`,
      `${M} .fg-egg-wrow{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);flex-wrap:wrap}`,
      `${M} .fg-egg-wsub-list{display:flex;flex-direction:column;gap:5px;padding:6px 0 2px 10px;border-left:2px solid var(--fg-pin-bd);margin-left:6px}`,
      `@media(max-width:380px){${P}{padding:10px 8px 32px!important}${P} .fg-egg-grid-2{gap:6px}${P} .fg-egg-vbody{padding:6px}${P} .fg-egg-vactions .fg-egg-subtle-btn{padding:3px 4px!important;font-size:10px!important}}`,
      `@media(min-width:900px){${P}{padding:16px 18px 36px!important}${P} .fg-egg-prob-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}${P} .fg-egg-grid-2{grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:12px}${M} .fg-egg-detail-mask{align-items:center;padding:24px}${M} .fg-egg-detail-sheet{width:min(680px,94%);max-width:680px;max-height:84vh;border:1px solid var(--fg-border);border-radius:16px;padding:18px}}`,
      `${P} .fg-egg-text-grid{display:grid;grid-template-columns:1fr;gap:8px;width:100%;align-items:start}@media(min-width:900px){${P} .fg-egg-text-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}}`,
      `${P} .fg-egg-item-card{border:1px solid var(--fg-border);border-radius:12px;padding:10px 11px;background:var(--fg-card);color:var(--fg-text);width:100%;display:flex;flex-direction:column;gap:4px}`,
      `${P} .fg-egg-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px;width:100%}${P} .fg-egg-tag{display:inline-block!important;font-size:10px!important;line-height:1.25!important;padding:2px 6px!important;margin:0!important;border-radius:6px!important;border:1px solid var(--fg-pin-bd)!important;background:var(--fg-pin-bg)!important;color:var(--fg-text)!important;max-width:100%!important;overflow-wrap:anywhere!important;word-break:break-word!important}`,
      `${P} .fg-egg-pager{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:10px;padding-top:8px;border-top:1px dashed var(--fg-border);font-size:11px;color:var(--fg-muted)}`,
    ].join('');
  }

  function eggRenderWeight3Btns(curW, dataAttrs, disableNonZero) {
    const w = eggNormalizeWeight(curW, 0);
    return `
      <div class="fg-egg-w3">
        <button type="button" class="fg-egg-w3-btn ${w === 1 ? 'active' : ''}" ${dataAttrs} data-wval="1" ${disableNonZero ? 'disabled title="画风/质量词仅作参考"' : ''}>● 正常</button>
        <button type="button" class="fg-egg-w3-btn is-low ${w === 0.25 ? 'active' : ''}" ${dataAttrs} data-wval="0.25" ${disableNonZero ? 'disabled title="画风/质量词仅作参考"' : ''}>◐ 低</button>
        <button type="button" class="fg-egg-w3-btn is-off ${w === 0 ? 'active' : ''}" ${dataAttrs} data-wval="0">○ 关</button>
      </div>`;
  }

  async function renderEggTab() {
    const pane = topDoc.getElementById('fg_pane_eggs');
    if (!pane) return;
    const mySeq = ++eggRenderSeq;
    ensureEggUiCss();
    if (!pane.innerHTML.trim()) {
      pane.innerHTML = `<div class="fg-egg-card" style="text-align:center;padding:24px 12px;font-size:12.5px;color:var(--fg-muted);">⏳ 正在读取独立彩蛋库...</div>`;
    }
    try {
      let packList = [], idbWarn = '';
      try {
        const manifests = await eggIdbGetAllManifests();
        packList = Array.from(manifests.values());
      } catch (e) {
        idbWarn = `独立彩蛋库暂不可用：${e && e.message ? e.message : e}`;
      }
      for (let i = 0; i < packList.length; i++) {
        try { packList[i] = await eggEnsurePackIndexed(packList[i]); } catch {}
      }
      const packById = new Map(packList.map((m) => [m.packId, m]));
      const blockedEntries = new Set((eggCfg.blockedEntryIds || []).map(String));
      const dist = eggComputePoolDistribution(packList);

      // 跨包统计：统一主题计数、来源计数、当前主题下的二级子芯片计数
      const themeCountMap = new Map();
      const sourceCountMap = new Map();
      const subCountMap = new Map();
      const themeSubGroups = new Map(); // themeId -> Map<subLabel, [{ packId, path, count }]>
      for (const mf of packList) {
        const paths = mf.paths || [];
        const pCounts = Array.isArray(mf.pathCounts) ? mf.pathCounts : [];
        for (let i = 0; i < paths.length; i++) {
          const p = paths[i] || '未分组';
          const cnt = Number(pCounts[i]) || 0;
          if (cnt <= 0) continue;
          const tid = eggResolveUnifiedTheme(mf.packId, p);
          const sk = eggResolveSourceKey(mf.packId, p);
          const sub = eggResolveSubLabel(mf.packId, p, tid);
          sourceCountMap.set(sk, (sourceCountMap.get(sk) || 0) + cnt);
          if (eggViewSource === '__ALL__' || eggViewSource === sk) {
            themeCountMap.set(tid, (themeCountMap.get(tid) || 0) + cnt);
            if (eggViewTheme === tid) {
              subCountMap.set(sub, (subCountMap.get(sub) || 0) + cnt);
            }
          }
          if (!themeSubGroups.has(tid)) themeSubGroups.set(tid, new Map());
          const smap = themeSubGroups.get(tid);
          if (!smap.has(sub)) smap.set(sub, []);
          smap.get(sub).push({ packId: mf.packId, path: p, count: cnt });
        }
      }
      if (eggViewSub !== '__ALL__' && !subCountMap.has(eggViewSub)) eggViewSub = '__ALL__';

      // 跨包高效分页查询（仅读命中的分片）
      const q = eggViewSearch.trim().toLowerCase();
      const matchedPackPlans = []; // { mf, targetPIdxSet, estTotal }
      let fastEstTotal = 0;
      for (const mf of packList) {
        const paths = mf.paths || [];
        const pCounts = Array.isArray(mf.pathCounts) ? mf.pathCounts : [];
        const hitIdx = new Set();
        let packHitCnt = 0;
        for (let i = 0; i < paths.length; i++) {
          const p = paths[i] || '未分组';
          const tid = eggResolveUnifiedTheme(mf.packId, p);
          const sk = eggResolveSourceKey(mf.packId, p);
          if (eggViewTheme !== '__ALL__' && tid !== eggViewTheme) continue;
          if (eggViewSource !== '__ALL__' && sk !== eggViewSource) continue;
          if (eggViewSub !== '__ALL__' && eggResolveSubLabel(mf.packId, p, tid) !== eggViewSub) continue;
          hitIdx.add(i);
          packHitCnt += Number(pCounts[i]) || 0;
        }
        if (hitIdx.size > 0) {
          matchedPackPlans.push({ mf, targetPIdxSet: hitIdx, estTotal: packHitCnt });
          fastEstTotal += packHitCnt;
        }
      }

      const canFastPage = !q && !eggViewOnlyZh && blockedEntries.size === 0 && fastEstTotal > 0;
      const pageItems = []; // { mf, row }
      let totalMatchedCount = 0;
      if (canFastPage) {
        totalMatchedCount = fastEstTotal;
        const tp = Math.max(1, Math.ceil(totalMatchedCount / EGG_PAGE_SIZE));
        if (eggViewPage > tp) eggViewPage = tp;
        if (eggViewPage < 1) eggViewPage = 1;
        const needStart = (eggViewPage - 1) * EGG_PAGE_SIZE;
        const needEnd = needStart + EGG_PAGE_SIZE;
        let seen = 0;
        for (const plan of matchedPackPlans) {
          if (pageItems.length >= EGG_PAGE_SIZE) break;
          if (seen + plan.estTotal <= needStart) { seen += plan.estTotal; continue; }
          const shardMetas = plan.mf.shards || [];
          const allPathsHit = plan.targetPIdxSet.size === (plan.mf.paths || []).length;
          for (let s = 0; s < shardMetas.length && pageItems.length < EGG_PAGE_SIZE; s++) {
            const sm = shardMetas[s];
            if (allPathsHit && seen + (Number(sm.count) || 0) <= needStart) {
              seen += Number(sm.count) || 0;
              continue;
            }
            if (!allPathsHit && Array.isArray(sm.pathIndices)) {
              let hit = false;
              for (const pi of sm.pathIndices) { if (plan.targetPIdxSet.has(pi)) { hit = true; break; } }
              if (!hit) continue;
            }
            let rows = [];
            try { rows = await eggIdbGetShard(plan.mf.packId, s); } catch { rows = []; }
            for (let i = 0; i < rows.length; i++) {
              const r = rows[i];
              if (!plan.targetPIdxSet.has(r[2])) continue;
              if (seen >= needStart && seen < needEnd) pageItems.push({ mf: plan.mf, row: r });
              seen++;
              if (seen >= needEnd) break;
            }
          }
        }
      } else {
        const allMatched = [];
        for (const plan of matchedPackPlans) {
          const shardMetas = plan.mf.shards || [];
          for (let s = 0; s < shardMetas.length; s++) {
            const sm = shardMetas[s];
            if (Array.isArray(sm.pathIndices)) {
              let hit = false;
              for (const pi of sm.pathIndices) { if (plan.targetPIdxSet.has(pi)) { hit = true; break; } }
              if (!hit) continue;
            }
            let rows = [];
            try { rows = await eggIdbGetShard(plan.mf.packId, s); } catch { rows = []; }
            for (let i = 0; i < rows.length; i++) {
              const r = rows[i];
              if (blockedEntries.has(String(r[0]))) continue;
              if (!plan.targetPIdxSet.has(r[2])) continue;
              if (eggViewOnlyZh) {
                const hasZhMap = r[11] && typeof r[11] === 'object' && Object.keys(r[11]).length > 0;
                const hasNote = typeof r[12] === 'string' && r[12].trim().length > 0;
                if (!hasZhMap && !hasNote) continue;
              }
              if (q && !(String(r[1] || '').toLowerCase().includes(q) || String(r[6] || '').toLowerCase().includes(q))) continue;
              allMatched.push({ mf: plan.mf, row: r });
            }
          }
        }
        totalMatchedCount = allMatched.length;
        const tp = Math.max(1, Math.ceil(totalMatchedCount / EGG_PAGE_SIZE));
        if (eggViewPage > tp) eggViewPage = tp;
        if (eggViewPage < 1) eggViewPage = 1;
        const stIdx = (eggViewPage - 1) * EGG_PAGE_SIZE;
        pageItems.push(...allMatched.slice(stIdx, stIdx + EGG_PAGE_SIZE));
      }

      const totalPages = Math.max(1, Math.ceil(totalMatchedCount / EGG_PAGE_SIZE));
      const cur = eggActiveCurrent;
      const useVisualWall = Boolean(eggCfg.showPreviews && pageItems.some((it) => Boolean(eggRowToObj(it.mf, it.row).thumbUrl)));
      if (mySeq !== eggRenderSeq) return;
      const topStatusText = eggLastStatusMsg || idbWarn || '';

      // 汇总当前视图涉及的原作者与原址链接（100% 保留署名）
      const viewAuthorsSet = new Set();
      const viewSources = [];
      const seenUrl = new Set();
      for (const plan of matchedPackPlans) {
        const au = (plan.mf.credits && Array.isArray(plan.mf.credits.authors)) ? plan.mf.credits.authors : [];
        au.forEach((a) => viewAuthorsSet.add(a));
        const su = plan.mf.credits && plan.mf.credits.sourceUrl ? plan.mf.credits.sourceUrl : '';
        if (su && !seenUrl.has(su)) {
          seenUrl.add(su);
          viewSources.push({ name: au[0] || plan.mf.name.slice(0, 8), url: su });
        }
      }
      const viewAuthorsText = viewAuthorsSet.size ? Array.from(viewAuthorsSet).join(' · ') : '原作者';

      const cChance = Math.max(0, Math.min(100, typeof eggCfg.contentChance === 'number' ? eggCfg.contentChance : 100));
      const oChance = Math.max(0, Math.min(100, Number(eggCfg.outfitChance) || 0));
      const pChance = Math.max(0, Math.min(100, Number(eggCfg.personaChance) || 0));
      const codexPct = Math.max(0, Math.min(100, typeof eggCfg.outfitCodexPct === 'number' ? eggCfg.outfitCodexPct : 85));
      const renderProbChannel = (key, title, val) => {
        const presets = [[0, '关 0%'], [30, '偶尔 30%'], [60, '经常 60%'], [100, '必出 100%']];
        const isOpen = eggFineTuneChannel === key;
        return `
          <div class="fg-egg-prob-box">
            <div class="fg-egg-prob-hd">
              <span><b>${title}</b> <span style="color:var(--fg-pin-tx);font-weight:700;" id="fg_egg_pct_${key}">${val}%</span></span>
              <button type="button" class="fg-egg-subtle-btn ${isOpen ? 'is-picked' : ''}" data-finetune-ch="${key}" style="padding:2px 6px !important;font-size:10px !important;">${isOpen ? '收起' : '自定义% ▾'}</button>
            </div>
            <div class="fg-egg-seg4">
              ${presets.map(([pv, pl]) => `<button type="button" class="fg-egg-seg-btn ${val === pv ? 'active' : ''}" data-prob-ch="${key}" data-prob-val="${pv}">${pl}</button>`).join('')}
            </div>
            ${isOpen ? `
              <div class="fg-egg-finetune">
                <button type="button" class="fg-egg-subtle-btn" data-prob-step="${key}" data-delta="-5">-5%</button>
                <input type="range" min="0" max="100" step="5" value="${val}" data-prob-range="${key}"/>
                <button type="button" class="fg-egg-subtle-btn" data-prob-step="${key}" data-delta="5">+5%</button>
              </div>
            ` : ''}
          </div>`;
      };

      const activeThemesDist = dist.byTheme.filter((x) => x.effMass > 0).sort((a, b) => b.pct - a.pct);
      const curThemeObj = EGG_THEME_BY_ID.get(eggViewTheme);
      const allSourceTotal = Array.from(sourceCountMap.values()).reduce((a, b) => a + b, 0);

      const dView = (typeof DirectorBridge !== 'undefined' && typeof DirectorBridge.capture === 'function')
        ? DirectorBridge.capture({ skipEditorCheck: true }) : null;
      const presetEggOff = Boolean(dView?.connected && ((dView.adapter === 'dual-core' && dView.egg === '关') || (dView.adapter !== 'dual-core' && dView.eggState === '关')));
      const eggBadgeClass = !eggCfg.enabled ? 'fg-egg-badge-off' : (presetEggOff ? 'fg-egg-badge-warn' : 'fg-egg-badge-live');
      const eggBadgeText = !eggCfg.enabled ? '○ 未开启' : (presetEggOff ? '⚠️ 绿灯已备妥 · 预设彩蛋未开' : '● 已接入绿灯');
      const diyRows = typeof eggGetDiyRows === 'function' ? eggGetDiyRows() : [];
      const diyEditRow = eggDiyEditId ? diyRows.find((r) => String(r[0]) === String(eggDiyEditId)) : null;
      const diyCats = typeof DirectorDualCore !== 'undefined' ? DirectorDualCore.EGG_CARRIER_CATALOG : [];

      pane.innerHTML = `
        <input type="file" id="fg_egg_file_input" multiple style="position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;"/>
        ${directorEggLinkHtml()}
        <div class="fg-egg-card">
          <div class="fg-egg-head">
            <strong style="font-size:14px;">生图随机彩蛋（智绘姬绿灯融合）</strong>
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
              <button type="button" class="fg-egg-subtle-btn ${eggDiyOpen ? 'is-picked' : ''}" id="fg_egg_diy_top">✏️ 自定义${diyRows.length ? `(${diyRows.length})` : ''}</button>
              <label for="fg_egg_file_input" class="fg-egg-subtle-btn" id="fg_egg_import_top" style="margin:0 !important;">导入</label>
              ${packList.length ? `<button type="button" class="fg-egg-subtle-btn is-danger" id="fg_egg_clear_top">清空(${packList.length})</button>` : ''}
              <span class="${eggBadgeClass}" style="${eggCfg.enabled && presetEggOff ? 'background:#fef3c7;color:#92400e;border:1px solid #f59e0b;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;' : ''}">${eggBadgeText}</span>
            </div>
          </div>
          <div id="fg_egg_top_status" style="${topStatusText ? '' : 'display:none;'}margin:4px 0 8px;padding:7px 10px;border-radius:10px;font-size:12px;line-height:1.4;background:var(--fg-card-soft);border:1px solid var(--fg-border);color:var(--fg-text);word-break:break-word;">${escapeHtml(topStatusText)}</div>
          ${packList.length === 0 ? `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 8px;padding:8px 10px;border-radius:10px;background:var(--fg-pin-bg);border:1px dashed var(--fg-brand);font-size:12px;color:var(--fg-pin-tx);">
              <span>✨ 彩蛋库尚未同步，前往设置页「☁️ 云端资源中心」一键拉取全部彩蛋包与词典</span>
              <button type="button" class="fg-egg-subtle-btn is-picked" data-goto-cloud-center="1" style="flex:0 0 auto;">去同步 →</button>
            </div>
          ` : `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 8px;padding:6px 10px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);font-size:11.5px;color:var(--fg-muted);">
              <span>☁️ 彩蛋库已就绪（${packList.length} 包 · ${dist.totalRaw.toLocaleString()} 条）${eggCloudUpdateInfo ? ` · <b style="color:var(--fg-brand);">发现新版</b>` : ''}</span>
              <button type="button" class="fg-egg-subtle-btn ${eggCloudUpdateInfo ? 'is-picked' : ''}" data-goto-cloud-center="1" style="flex:0 0 auto;">云端中心 →</button>
            </div>
          `}

          <div class="fg-egg-pills">
            <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_enabled" ${eggCfg.enabled ? 'checked' : ''}/> <b>开启彩蛋注入</b></label>
            <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_auto_rot" ${eggCfg.autoRotateOnImage ? 'checked' : ''}/> 每次生图换新</label>
            <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_match_cnt" ${eggCfg.matchCharCountMods !== false ? 'checked' : ''}/> 按角色数配装</label>
            <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_show_img" ${eggCfg.showPreviews ? 'checked' : ''}/> 预览图</label>
            ${eggCfg.showPreviews ? `<label class="fg-egg-pill"><input type="checkbox" id="fg_egg_blur" ${eggCfg.blurByDefault ? 'checked' : ''}/> 默认打码</label>` : ''}
            <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_only_new" ${eggCfg.onlyNew ? 'checked' : ''}/> 仅抽新增</label>
          </div>
          ${(() => {
            const pCnt = (typeof DirectorBridge !== 'undefined' && typeof DirectorBridge.getPresetEggCount === 'function') ? DirectorBridge.getPresetEggCount() : null;
            const effCnt = typeof eggResolveDesiredCount === 'function' ? eggResolveDesiredCount() : (Number(eggCfg.bundleCount) || 1);
            const followOn = eggCfg.followPresetEggCount !== false;
            return `<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;margin-top:6px;padding:6px 9px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);font-size:11.5px;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <b>每轮注入条数</b>
                <span style="display:inline-flex;gap:3px;">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="fg-egg-subtle-btn${effCnt === n ? ' is-picked' : ''}" data-egg-bundle-cnt="${n}" style="min-width:26px;padding:2px 6px;">${n}</button>`).join('')}</span>
                ${pCnt !== null && followOn ? `<span style="color:var(--fg-pin-tx);font-weight:600;">已跟随当前预设变量（${pCnt} 条）</span>` : ''}
              </div>
              <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;color:var(--fg-muted);"><input type="checkbox" id="fg_egg_follow_preset" ${followOn ? 'checked' : ''}/> 跟随预设彩蛋数量变量</label>
            </div>`;
          })()}

          <div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
              <span style="font-size:12px;font-weight:700;color:var(--fg-text);">✏️ 自定义彩蛋 & 引导语${diyRows.length ? ` <span style="color:var(--fg-pin-tx);">(${diyRows.length}条已存)</span>` : ''}</span>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button type="button" class="fg-egg-subtle-btn ${eggDiyOpen ? 'is-picked' : ''}" id="fg_egg_diy_toggle">${eggDiyOpen ? '收起自建 ▴' : '＋手写/自建 ▾'}</button>
                <button type="button" class="fg-egg-subtle-btn ${eggGuideInlineOpen ? 'is-picked' : ''}" id="fg_egg_guide_inline_toggle">${eggGuideInlineOpen ? '收起引导语 ▴' : '改引导语 ▾'}</button>
              </div>
            </div>
            ${eggDiyOpen ? `
              <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <input type="text" id="fg_egg_diy_title" class="fg-egg-input" maxlength="40" style="flex:1 1 140px !important;" value="${escapeHtml(diyEditRow ? diyEditRow[1] : '')}" placeholder="标题（如：温泉夜话、双人放学雨伞）"/>
                  <select id="fg_egg_diy_carrier" class="fg-egg-input" style="flex:1 1 130px !important;">
                    <option value="">推荐载体：跟随全局</option>
                    ${diyCats.map(c => `<option value="${escapeHtml(c.key)}"${(diyEditRow && eggCfg.entryCarrierMap?.[String(diyEditRow[0])] === c.key) ? ' selected' : ''}>${c.icon} ${escapeHtml(c.label)}</option>`).join('')}
                  </select>
                </div>
                <textarea id="fg_egg_diy_tags" class="fg-egg-input" rows="3" maxlength="500" style="resize:vertical;line-height:1.45;" placeholder="支持纯中文剧情/服装要求、中英混写或英文 NAI Tag（原样直传绿灯，不会被过滤）">${escapeHtml(diyEditRow ? diyEditRow[6] : '')}</textarea>
                <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
                  ${diyEditRow ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_diy_cancel_edit">取消编辑</button>` : ''}
                  <button type="button" class="fg-egg-subtle-btn" id="fg_egg_diy_lock_once">📌 仅锁定下轮</button>
                  <button type="button" class="fg-egg-subtle-btn is-picked" id="fg_egg_diy_save_use">💾 ${diyEditRow ? '保存修改并选用' : '存入自定义包并选用'}</button>
                </div>
                ${diyRows.length ? `
                  <div style="display:flex;flex-direction:column;gap:4px;padding-top:6px;border-top:1px dashed var(--fg-border);">
                    ${diyRows.map((r) => {
                      const rid = String(r[0]), cKey = eggCfg.entryCarrierMap?.[rid] || '';
                      const cMeta = cKey ? diyCats.find(x => x.key === cKey) : null;
                      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 7px;border-radius:8px;background:var(--fg-card);border:1px solid var(--fg-border);font-size:11.5px;">
                        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><b>${escapeHtml(r[1])}</b>${cMeta ? ` <span style="color:var(--fg-pin-tx);">[${cMeta.icon}${escapeHtml(cMeta.label)}]</span>` : ''} <span style="color:var(--fg-muted);">${escapeHtml(String(r[6] || '').slice(0, 28))}</span></span>
                        <span style="display:inline-flex;gap:4px;flex-shrink:0;">
                          <button type="button" class="fg-egg-subtle-btn fg-egg-diy-use" data-diy-id="${escapeHtml(rid)}">选用</button>
                          <button type="button" class="fg-egg-subtle-btn fg-egg-diy-edit" data-diy-id="${escapeHtml(rid)}">编辑</button>
                          <button type="button" class="fg-egg-subtle-btn is-danger fg-egg-diy-del" data-diy-id="${escapeHtml(rid)}">删</button>
                        </span>
                      </div>`;
                    }).join('')}
                  </div>
                ` : ''}
              </div>
            ` : ''}
            ${eggGuideInlineOpen ? `
              <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px dashed var(--fg-border);">
                <div style="font-size:11.5px;color:var(--fg-muted);">写入【同人图鉴_动态绿灯】的「使用说明」引导语（与权重弹窗双向同步）：</div>
                <textarea id="fg_egg_guide_inline_input" class="fg-egg-input" rows="3" style="resize:vertical;line-height:1.45;">${escapeHtml(eggCfg.guidePrompt || DEFAULT_EGG_GUIDE)}</textarea>
                <div style="display:flex;gap:5px;justify-content:flex-end;">
                  <button type="button" class="fg-egg-subtle-btn" id="fg_egg_guide_inline_reset">恢复默认</button>
                  <button type="button" class="fg-egg-subtle-btn is-picked" id="fg_egg_guide_inline_save">💾 保存并刷新绿灯</button>
                </div>
              </div>
            ` : ''}
          </div>

          <div class="fg-egg-prob-grid">
            ${renderProbChannel('content', '主题内容', cChance)}
            ${renderProbChannel('outfit', '服装魔改', oChance)}
            ${renderProbChannel('persona', '人设魔改', pChance)}
          </div>

          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;margin-top:8px;padding:6px 9px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);font-size:11.5px;">
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
              <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="fg_egg_use_codex_outfit" ${eggCfg.useCodexOutfits !== false ? 'checked' : ''}/> 法典服装</label>
              <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="fg_egg_use_atlas_outfit" ${eggCfg.useAtlasOutfits !== false ? 'checked' : ''}/> 主图鉴服装(${typeof outfits !== 'undefined' && Array.isArray(outfits) ? outfits.length : 0})</label>
            </div>
            ${eggCfg.useCodexOutfits !== false && eggCfg.useAtlasOutfits !== false ? `
              <button type="button" class="fg-egg-subtle-btn ${eggFineTuneChannel === 'ratio' ? 'is-picked' : ''}" data-finetune-ch="ratio">配比：法典${codexPct}%/图鉴${100 - codexPct}% ▾</button>
            ` : ''}
            ${eggFineTuneChannel === 'ratio' && eggCfg.useCodexOutfits !== false && eggCfg.useAtlasOutfits !== false ? `
              <div class="fg-egg-finetune" style="width:100%;">
                <span style="font-size:11px;color:var(--fg-muted);">法典</span>
                <input type="range" id="fg_egg_ratio_slider" min="0" max="100" step="5" value="${codexPct}"/>
                <span style="font-size:11px;color:var(--fg-muted);">图鉴</span>
              </div>
            ` : ''}
          </div>

          ${packList.length ? `
          <div class="fg-egg-dist-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
              <span style="font-size:11.5px;font-weight:700;color:var(--fg-text);">📊 本轮抽卡池真实占比（共 ${dist.totalRaw.toLocaleString()} 条 · 不参与 ${dist.offCount.toLocaleString()} 条）</span>
              <button type="button" class="fg-egg-subtle-btn is-picked" id="fg_egg_open_weight_modal">⚙ 权重与分类管理</button>
            </div>
            <div class="fg-egg-dist-bar">
              ${activeThemesDist.map((t) => `<div class="fg-egg-dist-seg" style="width:${Math.max(1.2, t.pct).toFixed(1)}%;opacity:${t.barOpacity};" title="${escapeHtml(t.label)}：${t.pct.toFixed(1)}%"></div>`).join('')}
            </div>
            <div class="fg-egg-dist-chips">
              ${activeThemesDist.slice(0, 6).map((t) => `<span><b>${escapeHtml(t.short)}</b> ${t.pct.toFixed(1)}%</span>`).join('')}
              <span>${eggNormalizeWeight(eggCfg.r18gWeight, 0) > 0 ? `<b>r18g</b> ${eggNormalizeWeight(eggCfg.r18gWeight, 0) === 1 ? '正常' : '低权'}` : 'r18g/画风：不参与'}</span>
            </div>
          </div>` : ''}

          <div style="margin-top:8px;padding:9px 11px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);">
            <div class="fg-egg-head" style="margin-bottom:4px;">
              <span style="font-size:12.5px;font-weight:700;color:var(--fg-text);">下次生图待命：${cur ? escapeHtml(cur.title) : '（未抽取）'}</span>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button type="button" class="fg-egg-subtle-btn" id="fg_egg_roll_now">换一条</button>
                <button type="button" class="fg-egg-subtle-btn" id="fg_egg_lock_btn">${eggLocked ? '已锁定' : '锁定'}</button>
                ${cur ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_payload_toggle">${eggShowPayloadPreview ? '收起原文' : '看发送内容'}</button>` : ''}
                <button type="button" class="fg-egg-subtle-btn ${eggShowHistoryPanel ? 'is-picked' : ''}" id="fg_egg_history_toggle">历史 (${eggSendHistory.length}/${EGG_HISTORY_MAX})</button>
              </div>
            </div>
            ${cur ? `<div style="font-size:11px;color:var(--fg-muted);">原作者：<b>${escapeHtml(cur.authors)}</b> ｜ 分类：${escapeHtml(cur.pathName)}</div>` : ''}
            ${cur && Number(cur.targetCharCount) >= 2 ? `<div style="font-size:11px;color:var(--fg-pin-tx);margin-top:2px;">识别为 <b>${Number(cur.targetCharCount)} 角色</b> 内容 → 已按角色数自动配齐多套不同服装/人设</div>` : ''}
            ${(() => {
              if (!cur) return '';
              const ol = Array.isArray(cur.outfitMods) && cur.outfitMods.length ? cur.outfitMods : (cur.outfitMod ? [cur.outfitMod] : []);
              return ol.map((om, idx) => `<div style="font-size:11px;color:var(--fg-pin-tx);margin-top:2px;">${ol.length > 1 ? `角色${idx + 1}服装` : '叠加服装'}：<b>${escapeHtml(om.title)}</b>（${escapeHtml(om.authors || '同人图鉴')}）</div>`).join('');
            })()}
            ${(() => {
              if (!cur) return '';
              const pl = Array.isArray(cur.personaMods) && cur.personaMods.length ? cur.personaMods : (cur.personaMod ? [cur.personaMod] : []);
              return pl.map((pm, idx) => `<div style="font-size:11px;color:var(--fg-pop);margin-top:2px;">${pl.length > 1 ? `角色${idx + 1}人设` : '叠加人设'}：<b>${escapeHtml(pm.title)}</b>（${escapeHtml(pm.authors || '同人图鉴')}）</div>`).join('');
            })()}
            ${cur ? `<div style="font-size:10.5px;color:var(--fg-muted);margin-top:3px;">洗牌袋余量：内容 ${eggBagStats.content} · 服装 ${eggBagStats.outfit} · 人设 ${eggBagStats.persona}${cur.rotateSource ? ` ｜ 最近触发：${escapeHtml(cur.rotateSource)}` : ''}</div>` : ''}
            ${eggLocked && eggLockedConfigHint ? `<div style="font-size:11px;color:#b45309;margin-top:3px;">🔒 已锁定当前彩蛋，解锁或点「换一条」后按新设置重抽</div>` : ''}
            ${cur && eggShowPayloadPreview ? `
              <div style="font-size:10.5px;color:var(--fg-muted);margin-top:6px;">${eggCfg.enabled ? `✅ 以下为当前已写入【同人图鉴_动态绿灯】的完整原文（共 ${eggGetActiveBundle().length} 条）：` : '⚠️ 当前总开关未开启；开启后将把以下完整原文写入【同人图鉴_动态绿灯】：'}</div>
              <div class="fg-egg-payload-box">${escapeHtml(typeof buildEggWorldbookBundleContent === 'function' ? buildEggWorldbookBundleContent(eggGetActiveBundle()) : buildEggWorldbookContent(cur))}</div>
            ` : ''}
            ${eggShowHistoryPanel ? `
              <div class="fg-egg-hist-wrap" id="fg_egg_history_panel">
                <div class="fg-egg-head" style="margin-bottom:2px;">
                  <span style="font-size:12px;font-weight:700;color:var(--fg-text);">最近发送历史（最多保留 ${EGG_HISTORY_MAX} 次 · 按时间倒序）</span>
                  ${eggSendHistory.length ? `<button type="button" class="fg-egg-subtle-btn is-danger" id="fg_egg_history_clear">清空历史</button>` : ''}
                </div>
                ${eggSendHistory.length ? `
                  <div class="fg-egg-hist-list">
                    ${eggSendHistory.map((h, idx) => {
                      const isExp = eggHistoryExpandedIdx === idx;
                      return `
                        <div class="fg-egg-hist-item" data-hidx="${idx}">
                          <div class="fg-egg-hist-top">
                            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                              <span class="fg-egg-hist-idx">#${idx + 1}</span>
                              <span style="font-size:11px;color:var(--fg-muted);font-family:ui-monospace,Consolas,monospace;">${escapeHtml(eggFormatHistoryTime(h.ts))}</span>
                              <span class="fg-egg-hist-reason">${escapeHtml(h.reason || '自动同步')}</span>
                            </div>
                            <div style="display:flex;gap:4px;flex-wrap:wrap;">
                              <button type="button" class="fg-egg-subtle-btn fg-egg-hist-exp" data-hidx="${idx}">${isExp ? '收起原文' : '原文'}</button>
                              <button type="button" class="fg-egg-subtle-btn fg-egg-hist-copy" data-hidx="${idx}">复制</button>
                              ${h.snapshot ? `<button type="button" class="fg-egg-subtle-btn fg-egg-hist-reuse" data-hidx="${idx}">复用</button>` : ''}
                            </div>
                          </div>
                          <div style="font-size:12px;font-weight:700;color:var(--fg-text);margin-top:4px;word-break:break-word;">${escapeHtml(h.title || '未命名彩蛋')}</div>
                          ${h.outfitTitle ? `<div style="font-size:11px;color:var(--fg-pin-tx);margin-top:2px;">服装：${escapeHtml(h.outfitTitle)}</div>` : ''}
                          ${h.personaTitle ? `<div style="font-size:11px;color:var(--fg-pop);margin-top:2px;">人设：${escapeHtml(h.personaTitle)}</div>` : ''}
                          ${isExp ? `<div class="fg-egg-payload-box">${escapeHtml(h.payload || '')}</div>` : ''}
                        </div>`;
                    }).join('')}
                  </div>
                ` : `<div style="font-size:11.5px;color:var(--fg-muted);padding:8px 2px;">暂无彩蛋发送记录。</div>`}
              </div>
            ` : ''}
          </div>
        </div>

        ${packList.length ? `
        <div class="fg-egg-card">
          <div class="fg-egg-cat-strip">
            <button type="button" class="fg-egg-cat-chip ${eggViewTheme === '__ALL__' ? 'active' : ''}" data-utheme="__ALL__">全部主题 <span class="cnt">${dist.totalRaw}</span></button>
            ${EGG_UNIFIED_THEMES.map((t) => {
              const cnt = themeCountMap.get(t.id) || 0;
              if (!cnt) return '';
              const dRec = dist.byTheme.find((x) => x.id === t.id);
              const eff = dRec ? dRec.effMass : 0;
              const statusDot = eff <= 0 ? '○' : (eff < cnt * 0.6 ? '◐' : '●');
              const cls = eff <= 0 ? 'is-off' : (eff < cnt * 0.6 ? 'is-low' : '');
              return `<button type="button" class="fg-egg-cat-chip ${eggViewTheme === t.id ? 'active' : ''} ${cls}" data-utheme="${t.id}">${statusDot} ${escapeHtml(t.label)} <span class="cnt">${cnt}</span></button>`;
            }).join('')}
          </div>

          <div class="fg-egg-src-strip" style="padding-top:0;">
            ${EGG_SOURCE_LIST.map((s) => {
              const cnt = s.id === '__ALL__' ? allSourceTotal : (sourceCountMap.get(s.id) || 0);
              if (s.id !== '__ALL__' && !cnt) return '';
              return `<button type="button" class="fg-egg-subchip ${eggViewSource === s.id ? 'active' : ''}" data-usrc="${s.id}">${escapeHtml(s.label)} <span class="cnt">${cnt}</span></button>`;
            }).join('')}
          </div>

          ${eggViewTheme !== '__ALL__' && subCountMap.size > 1 ? `
            <div class="fg-egg-subbar">
              <button type="button" class="fg-egg-subchip ${eggViewSub === '__ALL__' ? 'active' : ''}" data-usub="__ALL__">全部细分 <span class="cnt">${themeCountMap.get(eggViewTheme) || 0}</span></button>
              ${Array.from(subCountMap.entries()).map(([sub, cnt]) => `
                <button type="button" class="fg-egg-subchip ${eggViewSub === sub ? 'active' : ''}" data-usub="${escapeHtml(sub)}">${escapeHtml(sub)} <span class="cnt">${cnt}</span></button>
              `).join('')}
            </div>
          ` : ''}

          <div class="fg-egg-author-bar">
            <span>当前：<b>${escapeHtml(curThemeObj ? curThemeObj.label : '全包统一视图')}</b>（${totalMatchedCount} 条）· 原作者：<b>${escapeHtml(viewAuthorsText)}</b></span>
            <span style="display:inline-flex;gap:8px;flex-wrap:wrap;">
              ${viewSources.slice(0, 3).map((vs) => `<a href="${escapeHtml(vs.url)}" target="_blank" rel="noopener noreferrer" style="color:var(--fg-brand);text-decoration:none;font-weight:700;">${escapeHtml(vs.name)}原址 ↗</a>`).join('')}
            </span>
          </div>

          <div class="fg-toolbar fg-wb-searchbar" style="margin:4px 0 8px !important;display:flex;gap:6px;flex-wrap:nowrap;">
            <input id="fg_egg_search" type="text" class="fg-egg-input fg-input" style="flex:1 !important;" value="${escapeHtml(eggViewSearch)}" placeholder="跨全包搜索标题或英文 tag..."/>
            <button type="button" class="fg-egg-subtle-btn ${eggViewOnlyZh ? 'is-picked' : ''}" id="fg_egg_only_zh_btn" title="仅筛选自带法典专属中文翻译或作者说明的词条">🏷️专译</button>
            <button type="button" class="fg-egg-subtle-btn is-picked" id="fg_egg_open_weight_modal_bar">⚙ 权重</button>
          </div>

          <div id="fg_egg_cards_container" class="${useVisualWall ? 'fg-egg-grid-2' : 'fg-egg-text-grid'}">
            ${pageItems.length ? pageItems.map((it) => {
              const obj = eggRowToObj(it.mf, it.row);
              const isPicked = cur && String(cur.id) === String(obj.id);
              const effW = eggGetEffectiveWeight(obj.packId, obj.pathName, obj.id);
              const wBadge = effW === 0 ? '○ 不参与随机' : (effW < 1 ? '◐ 低概率' : '');
              const hasCodexZh = Boolean(obj.zhMap && Object.keys(obj.zhMap).length > 0);
              const hasCodexNote = Boolean(obj.note && obj.note.trim());
              const zhBadge = hasCodexZh && hasCodexNote ? '📖 专译·注' : (hasCodexZh ? '🏷️ 专译' : (hasCodexNote ? '📝 有注' : ''));
              const isStyleOnly = eggIsStyleRefPath(obj.pathName);
              if (useVisualWall) {
                return `
                  <div class="fg-egg-vcard ${isPicked ? 'is-active-pick' : ''}">
                    <div class="fg-egg-vmedia ${eggCfg.blurByDefault ? 'is-blurred' : ''}">
                      ${obj.thumbUrl
                        ? `<img src="${escapeHtml(obj.thumbUrl)}" alt="${escapeHtml(obj.title)}" loading="lazy" decoding="async"/>`
                        : `<div style="color:var(--fg-muted);font-size:11px;padding:8px;text-align:center;">暂无配图</div>`}
                      <span class="fg-egg-vbadge">${escapeHtml(obj.slotLabel)}</span>
                      ${wBadge ? `<span class="fg-egg-wtag">${wBadge}</span>` : ''}
                      ${zhBadge ? `<span class="fg-egg-wtag" style="left:auto;right:6px;background:var(--fg-brand);color:var(--fg-brand-tx);border-color:transparent;">${zhBadge}</span>` : ''}
                      ${obj.thumbUrl ? `<button type="button" class="fg-egg-blur-btn">${eggCfg.blurByDefault ? '🔒 点击看图' : '🙈 打码'}</button>` : ''}
                    </div>
                    <div class="fg-egg-vbody">
                      <div class="fg-egg-vtitle fg-egg-detail-btn" data-eid="${escapeHtml(obj.id)}" data-pid="${escapeHtml(obj.packId)}" title="${escapeHtml(obj.title)}">${escapeHtml(obj.title)}</div>
                      <div class="fg-egg-vmeta">✍️ ${escapeHtml(obj.authors)}</div>
                      <div class="fg-egg-vmeta">${escapeHtml(obj.pathName)}</div>
                      <div class="fg-egg-vactions">
                        ${isStyleOnly
                          ? `<span class="fg-egg-subtle-btn" style="cursor:default !important;opacity:.75;">🔒 画风参考</span>`
                          : `<button type="button" class="fg-egg-subtle-btn ${isPicked ? 'is-picked' : ''} fg-egg-pick-btn" data-eid="${escapeHtml(obj.id)}" data-pid="${escapeHtml(obj.packId)}">${isPicked ? '✅ 已选' : '选用'}</button>`}
                        <button type="button" class="fg-egg-subtle-btn fg-egg-detail-btn" data-eid="${escapeHtml(obj.id)}" data-pid="${escapeHtml(obj.packId)}">详情</button>
                        <button type="button" class="fg-egg-subtle-btn fg-egg-ban-btn" data-eid="${escapeHtml(obj.id)}" data-pid="${escapeHtml(obj.packId)}" style="flex:0 0 auto;padding:4px 7px !important;" title="屏蔽">🚫</button>
                      </div>
                    </div>
                  </div>`;
              }
              const snippet = String(obj.tags || '').slice(0, 110) + (String(obj.tags || '').length > 110 ? '…' : '');
              return `
                <div class="fg-egg-item-card ${isPicked ? 'is-active-pick' : ''}">
                  <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:6px;">
                    <strong class="fg-egg-detail-btn" data-eid="${escapeHtml(obj.id)}" data-pid="${escapeHtml(obj.packId)}" style="font-size:13px;color:var(--fg-text);cursor:pointer;line-height:1.35;">${escapeHtml(obj.title)}</strong>
                    <div style="display:flex;gap:4px;flex-shrink:0;">
                      ${zhBadge ? `<span class="fg-egg-subtle-btn is-picked" style="cursor:default !important;font-size:10px !important;">${zhBadge}</span>` : ''}
                      <span class="fg-egg-subtle-btn" style="cursor:default !important;font-size:10px !important;">${wBadge || escapeHtml(obj.slotLabel)}</span>
                    </div>
                  </div>
                  <div style="font-size:11px;color:var(--fg-muted);line-height:1.35;">✍️ ${escapeHtml(obj.authors)} · ${escapeHtml(obj.pathName)}</div>
                  <div class="fg-egg-snip" style="font-size:11px;color:var(--fg-muted);word-break:break-word;">${escapeHtml(snippet)}</div>
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:4px;">
                    <div style="display:flex;gap:6px;align-items:center;">
                      ${isStyleOnly
                        ? `<span class="fg-egg-subtle-btn" style="cursor:default !important;opacity:.75;">画风参考</span>`
                        : `<button type="button" class="fg-egg-subtle-btn ${isPicked ? 'is-picked' : ''} fg-egg-pick-btn" data-eid="${escapeHtml(obj.id)}" data-pid="${escapeHtml(obj.packId)}">${isPicked ? '✅ 已选' : '选用'}</button>`}
                      <button type="button" class="fg-egg-subtle-btn fg-egg-detail-btn" data-eid="${escapeHtml(obj.id)}" data-pid="${escapeHtml(obj.packId)}">详情 / 预览</button>
                    </div>
                    <button type="button" class="fg-egg-subtle-btn fg-egg-ban-btn" data-eid="${escapeHtml(obj.id)}" data-pid="${escapeHtml(obj.packId)}" title="屏蔽此条">屏蔽</button>
                  </div>
                </div>`;
            }).join('') : '<div style="grid-column:1/-1;text-align:center;font-size:12px;color:var(--fg-muted);padding:18px 0;">当前筛选条件下暂无条目</div>'}
          </div>

          <div class="fg-egg-pager">
            <button type="button" class="fg-btn" id="fg_egg_prev_page" ${eggViewPage <= 1 ? 'disabled' : ''} style="padding:4px 10px;font-size:12px;">上一页</button>
            <span>第 ${eggViewPage} / ${totalPages} 页 · 共 ${totalMatchedCount} 条</span>
            <button type="button" class="fg-btn" id="fg_egg_next_page" ${eggViewPage >= totalPages ? 'disabled' : ''} style="padding:4px 10px;font-size:12px;">下一页</button>
          </div>
        </div>` : ''}

        <details class="fg-egg-card">
          <summary style="cursor:pointer;font-weight:700;font-size:12.5px;">⚙️ 彩蛋高级管理与本地导入（${packList.length} 个包 · 本地 .docx/.json/.zip · 单包拉取）</summary>
          <div class="fg-egg-row" style="margin-top:8px;">
            <label for="fg_egg_file_input" class="fg-btn" id="fg_egg_import_btn" style="flex:1;text-align:center;cursor:pointer;">本地导入 .docx / .json / .zip</label>
          </div>
          <div class="fg-egg-row">
            <input id="fg_egg_cloud_url" type="text" class="fg-egg-input" value="${escapeHtml(eggCfg.cloudManifestUrl || '')}" placeholder="独立云端清单 URL (https://.../egg_manifest.json)"/>
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;width:100%;">
              <button type="button" class="fg-btn green" id="fg_egg_sync_all_btn" style="grid-column:1/-1;width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">⚡ 一键全拉所有彩蛋包 + 词典</button>
              <button type="button" class="fg-btn sec" id="fg_egg_cloud_pull" style="min-width:0;">更新上方单包</button>
              <button type="button" class="fg-btn sec" id="fg_egg_cloud_index_btn" style="min-width:0;">查云端总目录</button>
            </div>
            ${Array.isArray(eggCloudIndexPacks) && eggCloudIndexPacks.length ? (() => {
              const localById = new Map(packList.map((mf) => [String(mf.packId || '').toLowerCase(), mf]));
              let pulledCnt = 0;
              const rowsHtml = eggCloudIndexPacks.map((ip) => {
                const matched = localById.get(String(ip.packId || ip.id || '').toLowerCase()) || null;
                if (matched) pulledCnt++;
                return `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 0;border-top:1px dashed var(--fg-border);">
                    <div style="min-width:0;flex:1;">
                      <div style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--fg-text);">${escapeHtml(ip.name)}</div>
                      <div style="font-size:10.5px;color:var(--fg-muted);">${matched ? `✓ 已拉取 (${matched.count}条)` : `○ 未拉取 (${ip.count}条)`} ${ip.version ? `· ${escapeHtml(ip.version)}` : ''}</div>
                    </div>
                    <button type="button" class="fg-egg-subtle-btn ${matched ? '' : 'is-picked'} fg-egg-idx-pull" data-murl="${escapeHtml(ip.manifestUrl)}">${matched ? '↻ 重拉' : '⬇ 拉取'}</button>
                  </div>`;
              }).join('');
              return `<div style="width:100%;margin-top:4px;padding:8px 10px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);font-size:11.5px;">
                <div style="font-weight:700;margin-bottom:4px;">📚 云端可用彩蛋包（已拉 ${pulledCnt} / ${eggCloudIndexPacks.length}）</div>${rowsHtml}
              </div>`;
            })() : ''}
          </div>
          <div class="fg-egg-row" style="justify-content:space-between;gap:8px;">
            <button type="button" class="fg-btn sec" id="fg_egg_purify_all" style="flex:1;padding:6px 10px;font-size:12px;">词库体检净化已导包</button>
            <button type="button" class="fg-btn sec" id="fg_egg_clear_all" style="padding:6px 12px;font-size:12px;">🗑️ 清空彩蛋库</button>
          </div>
          <div id="fg_egg_status" style="font-size:12px;color:var(--fg-muted);margin-top:4px;">${idbWarn ? escapeHtml(idbWarn) : ''}</div>
        </details>

        ${eggWeightModalOpen ? (() => {
          const bIds = Array.isArray(eggCfg.blockedEntryIds) ? eggCfg.blockedEntryIds : [];
          const bMeta = eggCfg.blockedEntryMeta || {};
          const r18gW = eggNormalizeWeight(eggCfg.r18gWeight, 0);
          return `
            <div class="fg-egg-detail-mask" id="fg_egg_wmodal_mask">
              <div class="fg-egg-detail-sheet" id="fg_egg_wmodal_sheet">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <strong style="font-size:14px;">⚙ 权重与分类管理（● 1.0x / ◐ 0.25x / ○ 0x）</strong>
                  <div style="display:flex;gap:5px;">
                    <button type="button" class="fg-egg-subtle-btn" id="fg_egg_w_reset">↺ 恢复推荐默认</button>
                    <button type="button" class="fg-egg-subtle-btn is-picked" id="fg_egg_wmodal_close">完成</button>
                  </div>
                </div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                  <button type="button" class="fg-egg-subtle-btn ${eggWeightModalTab === 'themes' ? 'is-picked' : ''}" data-wtab="themes">主题与子分类</button>
                  <button type="button" class="fg-egg-subtle-btn ${eggWeightModalTab === 'packs' ? 'is-picked' : ''}" data-wtab="packs">按彩蛋包 (${packList.length})</button>
                  <button type="button" class="fg-egg-subtle-btn ${eggWeightModalTab === 'entries' ? 'is-picked' : ''}" data-wtab="entries">单条屏蔽 (${bIds.length})</button>
                  <button type="button" class="fg-egg-subtle-btn ${eggWeightModalTab === 'guide' ? 'is-picked' : ''}" data-wtab="guide">绿灯引导语</button>
                </div>

                ${eggWeightModalTab === 'themes' ? `
                  <div style="font-size:11px;color:var(--fg-muted);">「○ 关」仅退出自动随机与盲盒，不删数据、彩蛋墙与摸鱼台手选仍可用；点主题名可展开细调子分类。</div>
                  <div style="display:flex;flex-direction:column;gap:6px;">
                    ${dist.byTheme.map((t) => {
                      const isExp = eggExpandedWeightTheme === t.id;
                      const subMap = themeSubGroups.get(t.id) || new Map();
                      const isRefGrp = t.id === 'theme_ref_extreme';
                      const curThemeW = eggCfg.themeWeights && Object.prototype.hasOwnProperty.call(eggCfg.themeWeights, t.id)
                        ? eggNormalizeWeight(eggCfg.themeWeights[t.id], t.defaultWeight)
                        : t.defaultWeight;
                      return `
                        <div>
                          <div class="fg-egg-wrow">
                            <button type="button" class="fg-egg-subtle-btn" data-wexpand="${t.id}" style="border:none !important;background:transparent !important;padding:0 !important;font-size:12px !important;">
                              ${isExp ? '▾' : '▸'} <b>${escapeHtml(t.label)}</b> <span style="color:var(--fg-muted);font-weight:500;">(${t.rawCount}条 · 占比 ${t.pct.toFixed(1)}%)</span>
                            </button>
                            ${isRefGrp
                              ? `<span style="font-size:10.5px;color:var(--fg-pin-tx);font-weight:700;">展开单独开关 r18g ▾</span>`
                              : eggRenderWeight3Btns(curThemeW, `data-set-theme="${t.id}"`, false)}
                          </div>
                          ${isExp ? `
                            <div class="fg-egg-wsub-list">
                              ${isRefGrp ? `
                                <div class="fg-egg-wrow">
                                  <div style="font-size:11.5px;"><b>🩸 r18g / 重口</b> <span style="color:var(--fg-muted);">(${t.r18gCount}条 · 独立开关，绝不连带开启画风/杂项)</span></div>
                                  ${eggRenderWeight3Btns(r18gW, `data-set-r18g="1"`, false)}
                                </div>
                                <div class="fg-egg-wrow">
                                  <div style="font-size:11.5px;color:var(--fg-muted);">🎨 画风搜集 / 各种风格 / 编纂者杂项 / 质量词 (${t.styleRefCount}条 · 仅浏览参考)</div>
                                  ${eggRenderWeight3Btns(0, `data-set-noop="1"`, true)}
                                </div>
                              ` : Array.from(subMap.entries()).map(([subLbl, list]) => {
                                const subCnt = list.reduce((a, b) => a + b.count, 0);
                                const sample = list[0];
                                const subW = sample ? eggGetCategoryWeight(sample.packId, sample.path) : curThemeW;
                                return `
                                  <div class="fg-egg-wrow">
                                    <div style="font-size:11.5px;">${escapeHtml(subLbl)} <span style="color:var(--fg-muted);">(${subCnt}条)</span></div>
                                    ${eggRenderWeight3Btns(subW, `data-set-sub-theme="${t.id}" data-set-sub-lbl="${escapeHtml(subLbl)}"`, false)}
                                  </div>`;
                              }).join('')}
                            </div>
                          ` : ''}
                        </div>`;
                    }).join('')}
                  </div>
                ` : ''}

                ${eggWeightModalTab === 'packs' ? `
                  <div style="display:flex;flex-direction:column;gap:6px;">
                    ${packList.map((mf) => {
                      const pw = eggGetPackWeight(mf.packId);
                      const au = (mf.credits && Array.isArray(mf.credits.authors)) ? mf.credits.authors.join(' / ') : '原作者';
                      const su = mf.credits && mf.credits.sourceUrl ? mf.credits.sourceUrl : '';
                      return `
                        <div class="fg-egg-wrow">
                          <div style="min-width:0;flex:1;">
                            <div style="font-size:12px;font-weight:700;color:var(--fg-text);word-break:break-word;">${escapeHtml(mf.name)}</div>
                            <div style="font-size:10.5px;color:var(--fg-muted);">✍️ ${escapeHtml(au)} · ${mf.count} 条 ${su ? `· <a href="${escapeHtml(su)}" target="_blank" rel="noopener noreferrer" style="color:var(--fg-brand);">原址 ↗</a>` : ''}</div>
                          </div>
                          <div style="display:flex;align-items:center;gap:5px;">
                            ${eggRenderWeight3Btns(pw, `data-set-pack="${escapeHtml(mf.packId)}"`, false)}
                            <button type="button" class="fg-egg-subtle-btn is-danger fg-egg-del-pack" data-pid="${escapeHtml(mf.packId)}">删</button>
                          </div>
                        </div>`;
                    }).join('')}
                  </div>
                ` : ''}

                ${eggWeightModalTab === 'entries' ? `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <span style="font-size:12px;font-weight:700;">已屏蔽的单条彩蛋（${bIds.length} 条）</span>
                    ${bIds.length ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_unban_all_entries">全部恢复</button>` : ''}
                  </div>
                  ${bIds.length ? `<div style="display:flex;flex-direction:column;gap:5px;">${bIds.map((eid) => {
                    const info = bMeta[eid] || { title: eid, path: '' };
                    return `<div class="fg-egg-wrow">
                      <span style="font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><b>${escapeHtml(info.title || eid)}</b> <span style="color:var(--fg-muted);">${escapeHtml(info.path || '')}</span></span>
                      <button type="button" class="fg-egg-subtle-btn fg-egg-unban-entry" data-eid="${escapeHtml(eid)}">恢复</button>
                    </div>`;
                  }).join('')}</div>` : `<div style="font-size:11.5px;color:var(--fg-muted);">暂无单独屏蔽的彩蛋。</div>`}
                ` : ''}

                ${eggWeightModalTab === 'guide' ? `
                  <div style="font-size:12px;font-weight:700;">✏️ 写入绿灯的「使用说明」引导语</div>
                  <textarea id="fg_egg_guide_input" class="fg-egg-input" rows="4" style="resize:vertical;line-height:1.5;">${escapeHtml(eggCfg.guidePrompt || DEFAULT_EGG_GUIDE)}</textarea>
                  <div style="display:flex;gap:6px;justify-content:flex-end;">
                    <button type="button" class="fg-egg-subtle-btn" id="fg_egg_guide_reset">恢复默认</button>
                    <button type="button" class="fg-egg-subtle-btn is-picked" id="fg_egg_guide_save">💾 保存并刷新绿灯</button>
                  </div>
                ` : ''}
              </div>
            </div>`;
        })() : ''}

        ${(() => {
          if (!eggExpandedCardId) return '';
          const foundIt = pageItems.find((it) => String(it.row[0]) === String(eggExpandedCardId) && (!eggExpandedCardPackId || it.mf.packId === eggExpandedCardPackId));
          if (!foundIt) return '';
          const dObj = eggRowToObj(foundIt.mf, foundIt.row);
          const isStyleOnly = eggIsStyleRefPath(dObj.pathName);
          if (typeof tagZhGetStatus === 'function' && !tagZhGetStatus().ready && !tagZhGetStatus().loading) {
            tagZhEnsureLoaded(false).then(() => {
              if (activeTab === 'eggs' && String(eggExpandedCardId) === String(dObj.id)) renderEggTab();
            });
          }
          const zhMainPills = (typeof tagZhRenderPillsHtml === 'function') ? tagZhRenderPillsHtml(dObj.tags || '', 48, dObj.zhMap) : '';
          const zhCharPills = (typeof tagZhRenderPillsHtml === 'function' && Array.isArray(dObj.charSlots))
            ? dObj.charSlots.map((c, i) => `<div style="margin-top:4px;"><span style="font-size:10.5px;font-weight:700;color:var(--fg-muted);">char${i + 1}：</span><div class="fg-egg-tags">${tagZhRenderPillsHtml(c, 36, dObj.zhMap)}</div></div>`).join('')
            : '';
          return `
            <div class="fg-egg-detail-mask" id="fg_egg_detail_mask">
              <div class="fg-egg-detail-sheet" id="fg_egg_detail_sheet">
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
                  <div>
                    <div style="font-size:14px;font-weight:700;color:var(--fg-text);">${escapeHtml(dObj.title)}</div>
                    <div style="font-size:11px;color:var(--fg-muted);margin-top:2px;">原作者：<b>${escapeHtml(dObj.authors)}</b> ｜ ${escapeHtml(dObj.pathName)} ｜ <a href="${escapeHtml(dObj.sourceUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--fg-brand);font-weight:700;">原址 ↗</a></div>
                  </div>
                  <div style="display:flex;gap:5px;flex-shrink:0;">
                    ${dObj.thumbUrl ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_detail_zoom" data-zoom-url="${escapeHtml(dObj.thumbUrl)}" data-zoom-title="${escapeHtml(dObj.title)}">🔍 看大图</button>` : ''}
                    <button type="button" class="fg-egg-subtle-btn" id="fg_egg_detail_close">✕ 关闭</button>
                  </div>
                </div>
                ${dObj.note ? `<div class="fg-egg-note">📝 <b>法典备注 / 参数</b>：${escapeHtml(dObj.note)}</div>` : ''}
                ${(zhMainPills || zhCharPills) ? `
                  <div style="font-size:11.5px;font-weight:700;color:var(--fg-text);">🈶 中文释义参考（仅界面阅读，绝不发送给生图或绿灯）</div>
                  <div class="fg-egg-tags" style="margin-top:0;">${zhMainPills}</div>
                  ${zhCharPills}
                ` : ''}
                <div style="font-size:11.5px;font-weight:700;color:var(--fg-text);">📝 原始英文提示词（实际可用）</div>
                <div class="fg-egg-detail-pre">${escapeHtml(dObj.tags)}${dObj.charSlots && dObj.charSlots.length ? '\n' + dObj.charSlots.map((c, i) => `char${i + 1}: ${c}`).join('\n') : ''}${dObj.negative ? '\nUC: ' + dObj.negative : ''}</div>
                ${(() => {
                  const curC = eggCfg.entryCarrierMap?.[String(dObj.id)] || '';
                  const cats = typeof DirectorDualCore !== 'undefined' ? DirectorDualCore.EGG_CARRIER_CATALOG : [];
                  return `<div class="fg-egg-wrow"><label for="fg_egg_entry_carrier" style="font-size:11.5px;font-weight:700;">🎨 此彩蛋推荐载体</label><select id="fg_egg_entry_carrier" class="fg-input" data-eid="${escapeHtml(dObj.id)}" style="flex:1;min-width:150px;max-width:220px;font-size:11.5px;padding:3px 7px;"><option value="">跟随全局彩蛋载体设置</option>${cats.map(c => `<option value="${escapeHtml(c.key)}"${curC === c.key ? ' selected' : ''}>${c.icon} ${escapeHtml(c.label)}</option>`).join('')}</select></div>`;
                })()}
                <div style="font-size:11.5px;font-weight:700;color:var(--fg-text);">📤 选中后实际注入【同人图鉴_动态绿灯】的完整发送内容</div>
                <div class="fg-egg-payload-box" style="margin-top:0;">${escapeHtml(buildEggWorldbookContent(dObj))}</div>
                <div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap;margin-top:2px;">
                  <button type="button" class="fg-egg-subtle-btn is-danger fg-egg-ban-btn" data-eid="${escapeHtml(dObj.id)}" data-pid="${escapeHtml(dObj.packId)}">🚫 屏蔽此条</button>
                  <button type="button" class="fg-egg-subtle-btn" id="fg_egg_detail_copy">📋 复制英文</button>
                  <button type="button" class="fg-egg-subtle-btn is-picked" id="fg_egg_detail_to_moyutai">🐟 送去摸鱼台</button>
                  ${isStyleOnly
                    ? `<span class="fg-egg-subtle-btn" style="cursor:default !important;opacity:.78;">🔒 画风参考（不发给AI）</span>`
                    : `<button type="button" class="fg-egg-subtle-btn is-picked fg-egg-pick-btn" data-eid="${escapeHtml(dObj.id)}" data-pid="${escapeHtml(dObj.packId)}">📌 设为下次生图彩蛋</button>`}
                </div>
              </div>
            </div>`;
        })()}
      `;

      if (eggWeightModalOpen) {
        OverlayStack.push('egg-weight-modal', () => { eggWeightModalOpen = false; renderEggTab(); }, () => activeTab === 'eggs' && Boolean(eggWeightModalOpen));
      } else OverlayStack.remove('egg-weight-modal');
      if (eggExpandedCardId !== null) {
        OverlayStack.push('egg-detail-modal', () => { eggExpandedCardId = null; renderEggTab(); }, () => activeTab === 'eggs' && eggExpandedCardId !== null);
      } else OverlayStack.remove('egg-detail-modal');

      // ---- Bind Events ----
      const setProbValue = (ch, val, triggerRefresh = true) => {
        const n = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
        if (ch === 'content') eggCfg.contentChance = n;
        else if (ch === 'outfit') eggCfg.outfitChance = n;
        else if (ch === 'persona') eggCfg.personaChance = n;
        saveEggCfg();
        if (triggerRefresh) scheduleEggRefreshOnConfigChange('调整彩蛋概率');
      };
      pane.querySelector('#fg_egg_enabled')?.addEventListener('change', async (ev) => {
        eggCfg.enabled = ev.target.checked; saveEggCfg();
        if (eggCfg.enabled) { startEggImageObserver(); if (!eggActiveCurrent) await eggRollBatch(eggResolveDesiredCount(), '开启彩蛋注入'); }
        else stopEggImageObserver();
        try { await runSync(true, eggCfg.enabled ? '开启彩蛋注入' : '关闭彩蛋注入'); } catch {}
        renderEggTab();
      });
      pane.querySelector('#fg_egg_auto_rot')?.addEventListener('change', (ev) => { eggCfg.autoRotateOnImage = ev.target.checked; saveEggCfg(); });
      pane.querySelector('#fg_egg_match_cnt')?.addEventListener('change', (ev) => { eggCfg.matchCharCountMods = ev.target.checked; saveEggCfg(); scheduleEggRefreshOnConfigChange('调整角色数配装'); renderEggTab(); });
      pane.querySelector('#fg_egg_show_img')?.addEventListener('change', (ev) => { eggCfg.showPreviews = ev.target.checked; saveEggCfg(); renderEggTab(); });
      pane.querySelector('#fg_egg_blur')?.addEventListener('change', (ev) => { eggCfg.blurByDefault = ev.target.checked; saveEggCfg(); renderEggTab(); });
      pane.querySelector('#fg_egg_only_new')?.addEventListener('change', (ev) => { eggCfg.onlyNew = ev.target.checked; eggClearAllBags(); saveEggCfg(); scheduleEggRefreshOnConfigChange('切换不重复抽取'); });
      pane.querySelector('#fg_egg_follow_preset')?.addEventListener('change', async (ev) => {
        eggCfg.followPresetEggCount = ev.target.checked; saveEggCfg();
        if (eggCfg.enabled && !eggLocked) {
          await eggRollBatch(eggResolveDesiredCount(), '切换预设跟随');
          try { await runSync(true, '彩蛋条数联动'); } catch {}
        }
        renderEggTab();
      });
      pane.querySelectorAll('[data-egg-bundle-cnt]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const n = Math.max(1, Math.min(5, Number(btn.dataset.eggBundleCnt) || 1));
          eggCfg.bundleCount = n;
          eggCfg.followPresetEggCount = false;
          saveEggCfg();
          if (eggCfg.enabled && !eggLocked) {
            await eggRollBatch(n, `手动设为${n}条`);
            try { await runSync(true, `彩蛋条数=${n}`); } catch {}
          }
          renderEggTab();
        });
      });
      pane.querySelector('#fg_egg_use_codex_outfit')?.addEventListener('change', (ev) => { eggCfg.useCodexOutfits = ev.target.checked; saveEggCfg(); scheduleEggRefreshOnConfigChange('切换法典服装池'); renderEggTab(); });
      pane.querySelector('#fg_egg_use_atlas_outfit')?.addEventListener('change', (ev) => { eggCfg.useAtlasOutfits = ev.target.checked; saveEggCfg(); scheduleEggRefreshOnConfigChange('切换主图鉴服装池'); renderEggTab(); });
      pane.querySelector('#fg_egg_ratio_slider')?.addEventListener('input', (ev) => { eggCfg.outfitCodexPct = Number(ev.target.value) || 0; saveEggCfg(); scheduleEggRefreshOnConfigChange('调整服装池配比', 260); renderEggTab(); });

      pane.querySelectorAll('[data-finetune-ch]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ch = btn.dataset.finetuneCh || '';
          eggFineTuneChannel = eggFineTuneChannel === ch ? '' : ch;
          renderEggTab();
        });
      });
      pane.querySelectorAll('[data-prob-ch]').forEach((btn) => {
        btn.addEventListener('click', () => { setProbValue(btn.dataset.probCh, btn.dataset.probVal, true); renderEggTab(); });
      });
      pane.querySelectorAll('[data-prob-step]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ch = btn.dataset.probStep;
          const curVal = ch === 'content' ? eggCfg.contentChance : (ch === 'outfit' ? eggCfg.outfitChance : eggCfg.personaChance);
          setProbValue(ch, (Number(curVal) || 0) + Number(btn.dataset.delta || 0), true);
          renderEggTab();
        });
      });
      pane.querySelectorAll('[data-prob-range]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const ch = inp.dataset.probRange;
          setProbValue(ch, inp.value, false);
          const lbl = pane.querySelector(`#fg_egg_pct_${ch}`);
          if (lbl) lbl.textContent = `${inp.value}%`;
        });
        inp.addEventListener('change', () => { scheduleEggRefreshOnConfigChange('滑块调整概率', 120); renderEggTab(); });
      });

      // 权重与分类管理弹窗事件
      pane.querySelectorAll('[data-goto-cloud-center]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (typeof switchToSettingsCloudCenter === 'function') switchToSettingsCloudCenter();
          else topDoc.querySelector(`#${MODAL_ID} .fg-tab[data-tab="settings"]`)?.click();
        });
      });
      const openWModal = () => { eggWeightModalOpen = true; renderEggTab(); };
      pane.querySelector('#fg_egg_only_zh_btn')?.addEventListener('click', () => {
        eggViewOnlyZh = !eggViewOnlyZh;
        eggViewPage = 1;
        eggExpandedCardId = '';
        renderEggTab();
      });
      pane.querySelector('#fg_egg_open_weight_modal')?.addEventListener('click', openWModal);
      pane.querySelector('#fg_egg_open_weight_modal_bar')?.addEventListener('click', openWModal);
      pane.querySelector('#fg_egg_wmodal_close')?.addEventListener('click', () => { eggWeightModalOpen = false; renderEggTab(); });
      pane.querySelector('#fg_egg_wmodal_mask')?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'fg_egg_wmodal_mask') { eggWeightModalOpen = false; renderEggTab(); } });
      pane.querySelector('#fg_egg_w_reset')?.addEventListener('click', () => {
        eggResetRecommendedWeights();
        scheduleEggRefreshOnConfigChange('恢复默认权重');
        try { if (topWin.toastr) topWin.toastr.success('已恢复 v5.5 推荐权重默认档位'); } catch {}
        renderEggTab();
      });
      pane.querySelectorAll('[data-wtab]').forEach((btn) => {
        btn.addEventListener('click', () => { eggWeightModalTab = btn.dataset.wtab || 'themes'; renderEggTab(); });
      });
      pane.querySelectorAll('[data-wexpand]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tid = btn.dataset.wexpand;
          eggExpandedWeightTheme = eggExpandedWeightTheme === tid ? '' : tid;
          renderEggTab();
        });
      });
      pane.querySelectorAll('[data-set-theme]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tid = btn.dataset.setTheme;
          const w = eggNormalizeWeight(btn.dataset.wval, 1);
          if (!eggCfg.themeWeights || typeof eggCfg.themeWeights !== 'object') eggCfg.themeWeights = {};
          eggCfg.themeWeights[tid] = w;
          // 清除该主题下旧的显式路径覆盖，保证整类切换立即一致生效（不触碰画风/r18g）
          const smap = themeSubGroups.get(tid);
          if (smap && eggCfg.pathWeights) {
            for (const list of smap.values()) {
              for (const item of list) {
                if (eggCfg.pathWeights[item.packId] && Object.prototype.hasOwnProperty.call(eggCfg.pathWeights[item.packId], item.path)) {
                  delete eggCfg.pathWeights[item.packId][item.path];
                }
              }
            }
          }
          eggClearAllBags(); saveEggCfg(); scheduleEggRefreshOnConfigChange('调整主题权重'); renderEggTab();
        });
      });
      // r18g/重口独立档位：严格只改 r18gWeight 与 r18g 路径，绝不触碰画风/各种风格/编纂者杂项
      pane.querySelectorAll('[data-set-r18g]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const w = eggNormalizeWeight(btn.dataset.wval, 0);
          eggCfg.r18gWeight = w;
          for (const pid of Object.keys(eggCfg.pathWeights || {})) {
            for (const p of Object.keys(eggCfg.pathWeights[pid] || {})) {
              if (eggIsR18gPath(p)) delete eggCfg.pathWeights[pid][p];
            }
          }
          eggClearAllBags(); saveEggCfg(); scheduleEggRefreshOnConfigChange('调整重口权重'); renderEggTab();
        });
      });
      pane.querySelectorAll('[data-set-sub-theme]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tid = btn.dataset.setSubTheme;
          const subLbl = btn.dataset.setSubLbl;
          const w = eggNormalizeWeight(btn.dataset.wval, 1);
          const list = (themeSubGroups.get(tid) && themeSubGroups.get(tid).get(subLbl)) || [];
          if (!eggCfg.pathWeights || typeof eggCfg.pathWeights !== 'object') eggCfg.pathWeights = {};
          for (const item of list) {
            if (eggIsStyleRefPath(item.path)) continue;
            if (!eggCfg.pathWeights[item.packId]) eggCfg.pathWeights[item.packId] = {};
            eggCfg.pathWeights[item.packId][item.path] = w;
          }
          eggClearAllBags(); saveEggCfg(); scheduleEggRefreshOnConfigChange('调整细分主题权重'); renderEggTab();
        });
      });
      pane.querySelectorAll('[data-set-pack]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pid = btn.dataset.setPack;
          const w = eggNormalizeWeight(btn.dataset.wval, 1);
          if (!eggCfg.packWeights || typeof eggCfg.packWeights !== 'object') eggCfg.packWeights = {};
          eggCfg.packWeights[pid] = w;
          eggCfg.packEnabled[pid] = w > 0;
          eggClearAllBags(); saveEggCfg(); scheduleEggRefreshOnConfigChange('调整彩蛋包权重'); renderEggTab();
        });
      });

      // 主题 / 来源 / 细分芯片事件
      pane.querySelectorAll('[data-utheme]').forEach((btn) => {
        btn.addEventListener('click', () => { eggViewTheme = btn.dataset.utheme || '__ALL__'; eggViewSub = '__ALL__'; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab(); });
      });
      pane.querySelectorAll('[data-usrc]').forEach((btn) => {
        btn.addEventListener('click', () => { eggViewSource = btn.dataset.usrc || '__ALL__'; eggViewSub = '__ALL__'; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab(); });
      });
      pane.querySelectorAll('[data-usub]').forEach((btn) => {
        btn.addEventListener('click', () => { eggViewSub = btn.dataset.usub || '__ALL__'; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab(); });
      });

      pane.querySelector('#fg_egg_roll_now')?.addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        if (btn && btn.disabled) return;
        if (btn) btn.disabled = true;
        try {
          eggLockedConfigHint = false;
          const batch = await eggRollBatch(eggResolveDesiredCount(), '手动换一条');
          if (!batch.length && typeof showToast === 'function') showToast('暂无可抽取的彩蛋（请检查权重是否全部设为不参与）', true);
          if (eggCfg.enabled && batch.length) { try { await runSync(true, '手动换一条彩蛋'); } catch {} }
        } catch (err) {
          if (typeof showToast === 'function') showToast(`换一条失败：${err && err.message ? err.message : err}`, true);
        } finally {
          if (btn) btn.disabled = false;
        }
        renderEggTab();
      });
      pane.querySelector('#fg_egg_lock_btn')?.addEventListener('click', () => {
        eggLocked = !eggLocked;
        if (!eggLocked && eggLockedConfigHint) {
          eggLockedConfigHint = false;
          scheduleEggRefreshOnConfigChange('解锁后按新设置重抽', 80);
        }
        renderEggTab();
      });
      pane.querySelector('#fg_egg_payload_toggle')?.addEventListener('click', () => { eggShowPayloadPreview = !eggShowPayloadPreview; renderEggTab(); });
      pane.querySelector('#fg_egg_history_toggle')?.addEventListener('click', () => { eggShowHistoryPanel = !eggShowHistoryPanel; renderEggTab(); });
      pane.querySelector('#fg_egg_history_clear')?.addEventListener('click', () => {
        eggClearSendHistory();
        try { if (topWin.toastr) topWin.toastr.info('已清空彩蛋发送历史'); } catch {}
        renderEggTab();
      });
      pane.querySelectorAll('.fg-egg-hist-exp').forEach((btn) => {
        btn.addEventListener('click', () => { const idx = Number(btn.dataset.hidx); eggHistoryExpandedIdx = (eggHistoryExpandedIdx === idx) ? -1 : idx; renderEggTab(); });
      });
      pane.querySelectorAll('.fg-egg-hist-copy').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const idx = Number(btn.dataset.hidx);
          const h = eggSendHistory[idx];
          if (!h || !h.payload) return;
          try { await navigator.clipboard.writeText(h.payload); if (topWin.toastr) topWin.toastr.success(`已复制第 #${idx + 1} 条彩蛋发送原文`); } catch {}
        });
      });
      pane.querySelectorAll('.fg-egg-hist-reuse').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const idx = Number(btn.dataset.hidx);
          const h = eggSendHistory[idx];
          if (!h || (!h.snapshot && !Array.isArray(h.bundleSnapshot))) return;
          const seed = Array.isArray(h.bundleSnapshot) && h.bundleSnapshot.length
            ? h.bundleSnapshot.map((x) => ({ ...x, rotateSource: `复用历史 #${idx + 1}` }))
            : [{ ...h.snapshot, rotateSource: `复用历史 #${idx + 1}` }];
          eggLocked = true;
          eggLockedConfigHint = false;
          await eggPadBundleToCount(seed, eggResolveDesiredCount(), `复用历史 #${idx + 1}补槽`);
          if (eggCfg.enabled) { try { await runSync(true, '复用历史彩蛋'); } catch {} }
          try { if (topWin.toastr) topWin.toastr.success(`已重新装载并锁定彩蛋：${eggActiveCurrent?.title || ''}`); } catch {}
          renderEggTab();
        });
      });

      const findPageEntry = (eid, pid) => pageItems.find((it) => String(it.row[0]) === String(eid) && (!pid || it.mf.packId === pid));
      pane.querySelector('#fg_egg_detail_zoom')?.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const zUrl = ev.currentTarget?.getAttribute('data-zoom-url') || '';
        const zTitle = ev.currentTarget?.getAttribute('data-zoom-title') || '彩蛋例图';
        if (zUrl && typeof moyutaiOpenLightbox === 'function') moyutaiOpenLightbox(zUrl, zTitle);
      });
      pane.querySelector('#fg_egg_detail_close')?.addEventListener('click', () => { eggExpandedCardId = ''; eggExpandedCardPackId = ''; renderEggTab(); });
      pane.querySelector('#fg_egg_detail_mask')?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'fg_egg_detail_mask') { eggExpandedCardId = ''; eggExpandedCardPackId = ''; renderEggTab(); } });
      pane.querySelector('#fg_egg_detail_copy')?.addEventListener('click', async () => {
        const found = findPageEntry(eggExpandedCardId, eggExpandedCardPackId);
        if (!found) return;
        const dObj = eggRowToObj(found.mf, found.row);
        try { await navigator.clipboard.writeText(dObj.tags || ''); if (topWin.toastr) topWin.toastr.success('已复制词条原文'); } catch {}
      });
      pane.querySelector('#fg_egg_detail_to_moyutai')?.addEventListener('click', () => {
        const found = findPageEntry(eggExpandedCardId, eggExpandedCardPackId);
        if (!found || typeof moyutaiReceiveEggEntry !== 'function') return;
        eggExpandedCardId = ''; eggExpandedCardPackId = '';
        moyutaiReceiveEggEntry(eggRowToObj(found.mf, found.row));
      });
      pane.querySelector('#fg_egg_sync_all_btn')?.addEventListener('click', async () => {
        if (typeof moyutaiSyncAllCloudPacksAndDict === 'function') { await moyutaiSyncAllCloudPacksAndDict(); renderEggTab(); }
      });

      const searchEl = pane.querySelector('#fg_egg_search');
      if (searchEl) {
        let stTimer = null;
        let eggSearchComposing = false;
        const scheduleEggSearch = () => {
          clearTimeout(stTimer);
          stTimer = setTimeout(async () => {
            eggViewSearch = searchEl.value;
            eggViewPage = 1;
            const wasActive = topDoc && topDoc.activeElement === searchEl;
            const caret = searchEl.selectionStart ?? eggViewSearch.length;
            await renderEggTab();
            if (wasActive) {
              const nextEl = pane.querySelector('#fg_egg_search');
              if (nextEl) {
                nextEl.focus();
                try { nextEl.setSelectionRange(caret, caret); } catch {}
              }
            }
          }, 220);
        };
        searchEl.addEventListener('compositionstart', () => { eggSearchComposing = true; });
        searchEl.addEventListener('compositionend', () => { eggSearchComposing = false; scheduleEggSearch(); });
        searchEl.addEventListener('input', (ev) => {
          if ((ev && ev.isComposing) || eggSearchComposing) return;
          scheduleEggSearch();
        });
      }
      pane.querySelector('#fg_egg_prev_page')?.addEventListener('click', () => { if (eggViewPage > 1) { eggViewPage--; eggExpandedCardId = ''; renderEggTab(); } });
      pane.querySelector('#fg_egg_next_page')?.addEventListener('click', () => { if (eggViewPage < totalPages) { eggViewPage++; eggExpandedCardId = ''; renderEggTab(); } });

      pane.querySelectorAll('.fg-egg-vmedia').forEach((wrap) => {
        const btn = wrap.querySelector('.fg-egg-blur-btn');
        const img = wrap.querySelector('img');
        wrap.addEventListener('click', (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          const clickedBlurBtn = Boolean(btn && (ev.target === btn || btn.contains(ev.target)));
          if (wrap.classList.contains('is-blurred') || clickedBlurBtn) {
            const isB = wrap.classList.toggle('is-blurred');
            if (btn) btn.textContent = isB ? '🔒 点击看图' : '🙈 打码';
            return;
          }
          if (img && img.src && typeof moyutaiOpenLightbox === 'function') moyutaiOpenLightbox(img.src, img.alt || '彩蛋例图');
        });
      });

      pane.querySelector('#fg_egg_entry_carrier')?.addEventListener('change', async (ev) => {
        const eid = String(ev.target.dataset.eid || ''), val = ev.target.value;
        if (!eggCfg.entryCarrierMap || typeof eggCfg.entryCarrierMap !== 'object') eggCfg.entryCarrierMap = {};
        if (val) eggCfg.entryCarrierMap[eid] = val; else delete eggCfg.entryCarrierMap[eid];
        saveEggCfg();
        if (eggCfg.enabled && eggGetActiveBundle().some(x => String(x?.id) === eid)) { try { await runSync(true, '彩蛋推荐载体'); } catch {} }
        renderEggTab();
      });
      pane.querySelectorAll('.fg-egg-detail-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const eid = btn.dataset.eid;
          const pid = btn.dataset.pid || '';
          if (String(eggExpandedCardId) === String(eid) && eggExpandedCardPackId === pid) { eggExpandedCardId = ''; eggExpandedCardPackId = ''; }
          else { eggExpandedCardId = eid; eggExpandedCardPackId = pid; }
          renderEggTab();
        });
      });

      pane.querySelectorAll('.fg-egg-pick-btn').forEach((btn) => {
        btn.addEventListener('click', async (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          const found = findPageEntry(btn.dataset.eid, btn.dataset.pid);
          if (!found) return;
          if (eggIsStyleRefPath((found.mf.paths || [])[found.row[2]] || '')) return;
          const picked = eggRowToObj(found.mf, found.row);
          if (!picked) return;
          eggLocked = true;
          eggLockedConfigHint = false;
          await eggPadBundleToCount([picked], eggResolveDesiredCount(), '指定彩蛋补槽');
          if (eggCfg.enabled) { try { await runSync(true, '指定彩蛋'); } catch {} }
          renderEggTab();
        });
      });
      pane.querySelectorAll('.fg-egg-ban-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const eid = String(btn.dataset.eid || '');
          const pid = btn.dataset.pid || '';
          const set = new Set((eggCfg.blockedEntryIds || []).map(String));
          set.add(eid);
          eggCfg.blockedEntryIds = Array.from(set);
          const found = findPageEntry(eid, pid);
          if (found) {
            if (!eggCfg.blockedEntryMeta || typeof eggCfg.blockedEntryMeta !== 'object') eggCfg.blockedEntryMeta = {};
            eggCfg.blockedEntryMeta[eid] = { title: String(found.row[1] || eid), path: (found.mf.paths && found.mf.paths[found.row[2]]) || '' };
          }
          if (String(eggExpandedCardId) === eid) { eggExpandedCardId = ''; eggExpandedCardPackId = ''; }
          eggClearAllBags(); saveEggCfg();
          const curBundle = eggGetActiveBundle();
          if (curBundle.some((x) => String(x?.id) === eid)) {
            const kept = curBundle.filter((x) => String(x?.id) !== eid);
            await eggPadBundleToCount(kept, eggResolveDesiredCount(), '屏蔽后补抽');
            if (eggCfg.enabled) { try { await runSync(true, '屏蔽后补抽彩蛋'); } catch {} }
          }
          renderEggTab();
        });
      });
      pane.querySelectorAll('.fg-egg-unban-entry').forEach((btn) => {
        btn.addEventListener('click', () => {
          const eid = String(btn.dataset.eid || '');
          eggCfg.blockedEntryIds = (eggCfg.blockedEntryIds || []).filter((x) => String(x) !== eid);
          if (eggCfg.blockedEntryMeta) delete eggCfg.blockedEntryMeta[eid];
          eggClearAllBags(); saveEggCfg(); renderEggTab();
        });
      });
      pane.querySelector('#fg_egg_unban_all_entries')?.addEventListener('click', () => {
        eggCfg.blockedEntryIds = []; eggCfg.blockedEntryMeta = {}; eggClearAllBags(); saveEggCfg(); renderEggTab();
      });
      pane.querySelector('#fg_egg_guide_reset')?.addEventListener('click', async () => {
        eggCfg.guidePrompt = DEFAULT_EGG_GUIDE; saveEggCfg();
        if (eggCfg.enabled) { try { await runSync(true, '恢复默认引导语'); } catch {} }
        renderEggTab();
      });
      pane.querySelector('#fg_egg_guide_save')?.addEventListener('click', async () => {
        const val = (pane.querySelector('#fg_egg_guide_input')?.value || '').trim();
        eggCfg.guidePrompt = val || DEFAULT_EGG_GUIDE; saveEggCfg();
        if (eggCfg.enabled) { try { await runSync(true, '更新彩蛋引导语'); } catch {} }
        try { if (topWin.toastr) topWin.toastr.success('已保存彩蛋引导语'); } catch {}
        renderEggTab();
      });
      // 首屏 DIY 自定义彩蛋 & 内联引导语事件
      const toggleDiy = () => { eggDiyOpen = !eggDiyOpen; if (!eggDiyOpen) eggDiyEditId = ''; renderEggTab(); };
      pane.querySelector('#fg_egg_diy_top')?.addEventListener('click', toggleDiy);
      pane.querySelector('#fg_egg_diy_toggle')?.addEventListener('click', toggleDiy);
      pane.querySelector('#fg_egg_diy_cancel_edit')?.addEventListener('click', () => { eggDiyEditId = ''; renderEggTab(); });
      pane.querySelector('#fg_egg_guide_inline_toggle')?.addEventListener('click', () => { eggGuideInlineOpen = !eggGuideInlineOpen; renderEggTab(); });
      pane.querySelector('#fg_egg_guide_inline_reset')?.addEventListener('click', async () => {
        eggCfg.guidePrompt = DEFAULT_EGG_GUIDE; saveEggCfg();
        if (eggCfg.enabled) { try { await runSync(true, '恢复默认引导语'); } catch {} }
        renderEggTab();
      });
      pane.querySelector('#fg_egg_guide_inline_save')?.addEventListener('click', async () => {
        const val = (pane.querySelector('#fg_egg_guide_inline_input')?.value || '').trim();
        eggCfg.guidePrompt = val || DEFAULT_EGG_GUIDE; saveEggCfg();
        if (eggCfg.enabled) { try { await runSync(true, '更新彩蛋引导语'); } catch {} }
        try { if (topWin.toastr) topWin.toastr.success('已保存彩蛋引导语并刷新绿灯'); } catch {}
        renderEggTab();
      });
      const activateDiyEntry = async (entry, reason) => {
        if (!entry) return;
        eggLocked = true;
        eggLockedConfigHint = false;
        await eggPadBundleToCount([entry], eggResolveDesiredCount(), reason);
        if (eggCfg.enabled) { try { await runSync(true, reason); } catch {} }
      };
      pane.querySelector('#fg_egg_diy_lock_once')?.addEventListener('click', async () => {
        const title = pane.querySelector('#fg_egg_diy_title')?.value || '';
        const tags = pane.querySelector('#fg_egg_diy_tags')?.value || '';
        const carrier = pane.querySelector('#fg_egg_diy_carrier')?.value || '';
        const entry = eggBuildAdhocCustomEntry({ title, tags, carrier });
        if (!entry) { try { if (topWin.toastr) topWin.toastr.warning('请先填写自定义彩蛋内容或英文 Tag'); } catch {} return; }
        await activateDiyEntry(entry, '锁定手写自定义彩蛋');
        try { if (topWin.toastr) topWin.toastr.success(`已锁定下轮彩蛋：${entry.title}`); } catch {}
        renderEggTab();
      });
      pane.querySelector('#fg_egg_diy_save_use')?.addEventListener('click', async () => {
        const title = pane.querySelector('#fg_egg_diy_title')?.value || '';
        const tags = pane.querySelector('#fg_egg_diy_tags')?.value || '';
        const carrier = pane.querySelector('#fg_egg_diy_carrier')?.value || '';
        try {
          const entry = await eggUpsertDiyEntry({ id: eggDiyEditId || undefined, title, tags, carrier });
          eggDiyEditId = '';
          await activateDiyEntry(entry, '存入并选用自定义彩蛋');
          try { if (topWin.toastr) topWin.toastr.success(`已存入自定义包并锁定：${entry.title}`); } catch {}
          renderEggTab();
        } catch (err) {
          try { if (topWin.toastr) topWin.toastr.warning(err?.message || String(err)); } catch {}
        }
      });
      pane.querySelectorAll('.fg-egg-diy-use').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const rid = btn.dataset.diyId || '';
          const row = diyRows.find((r) => String(r[0]) === rid);
          if (!row) return;
          const entry = { ...eggRowToObj(eggDiyManifest(diyRows), row), isDiyCustom: true, customCarrier: eggCfg.entryCarrierMap?.[rid] || '' };
          await activateDiyEntry(entry, '选用自定义彩蛋');
          renderEggTab();
        });
      });
      pane.querySelectorAll('.fg-egg-diy-edit').forEach((btn) => {
        btn.addEventListener('click', () => { eggDiyEditId = btn.dataset.diyId || ''; eggDiyOpen = true; renderEggTab(); });
      });
      pane.querySelectorAll('.fg-egg-diy-del').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const rid = btn.dataset.diyId || '';
          if (eggDiyEditId === rid) eggDiyEditId = '';
          await eggDeleteDiyEntry(rid);
          if (eggCfg.enabled) { try { await runSync(true, '删除自定义彩蛋'); } catch {} }
          renderEggTab();
        });
      });

      // 导入、云端拉取、体检净化、删包、清库
      const fInput = pane.querySelector('#fg_egg_file_input');
      const stEl = pane.querySelector('#fg_egg_status');
      const topStEl = pane.querySelector('#fg_egg_top_status');
      const setEggStatus = (msg) => {
        eggLastStatusMsg = String(msg || '');
        if (stEl) stEl.textContent = eggLastStatusMsg;
        if (topStEl) { topStEl.textContent = eggLastStatusMsg; topStEl.style.display = eggLastStatusMsg ? 'block' : 'none'; }
      };
      fInput?.addEventListener('change', async () => {
        const files = Array.from(fInput.files || []);
        if (!files.length) return;
        try {
          for (const f of files) {
            setEggStatus(`⏳ 正在解析并分片：${f.name}...`);
            try {
              const mf = await eggImportFile(f);
              const okMsg = `✅ 已导入 ${mf.name}（${mf.count} 条 / ${(mf.shards || []).length} 片）`;
              setEggStatus(okMsg);
              try { if (topWin.toastr) topWin.toastr.success(okMsg); } catch {}
            } catch (err) {
              const errMsg = `❌ 导入失败（${f.name}）：${err && err.message ? err.message : err}`;
              setEggStatus(errMsg);
              try { if (topWin.toastr) topWin.toastr.error(errMsg); } catch {}
            }
          }
          try { if (!eggActiveCurrent) eggActiveCurrent = await eggRollOne(); } catch {}
        } finally { try { fInput.value = ''; } catch {} }
        renderEggTab();
      });
      pane.querySelector('#fg_egg_cloud_url')?.addEventListener('change', (ev) => { eggCfg.cloudManifestUrl = ev.target.value.trim(); saveEggCfg(); });
      const runCloudSync = async (u) => {
        const targetUrl = String(u || eggCfg.cloudManifestUrl || '').trim();
        if (!targetUrl) return setEggStatus('❌ 请先填写云端清单 URL');
        eggCfg.cloudManifestUrl = targetUrl; saveEggCfg();
        setEggStatus('⏳ 正在连接云端彩蛋仓库...');
        try {
          const mf = await eggImportFromCloudUrl(targetUrl, (msg) => setEggStatus(msg));
          eggCloudUpdateInfo = null; eggCfg.lastCloudCheckAt = Date.now(); saveEggCfg();
          setEggStatus(`✅ 云端同步完成：${mf.name}（${mf.count} 条）`);
          if (!eggActiveCurrent) eggActiveCurrent = await eggRollOne();
          renderEggTab();
        } catch (err) { setEggStatus(`❌ 云端同步失败：${err && err.message ? err.message : err}`); }
      };
      pane.querySelector('#fg_egg_cloud_pull')?.addEventListener('click', () => runCloudSync(pane.querySelector('#fg_egg_cloud_url')?.value));
      pane.querySelector('#fg_egg_cloud_quick_pull')?.addEventListener('click', () => runCloudSync(eggCloudUpdateInfo && eggCloudUpdateInfo.url));
      pane.querySelector('#fg_egg_cloud_index_btn')?.addEventListener('click', async () => {
        setEggStatus('⏳ 正在读取云端总包目录 index.json...');
        try {
          const list = await eggFetchCloudIndex();
          setEggStatus(list.length ? `✅ 已获取云端目录（共 ${list.length} 个彩蛋包）` : '⚠️ 云端总目录为空');
          renderEggTab();
        } catch (err) { setEggStatus(`❌ 读取云端目录失败：${err && err.message ? err.message : err}`); }
      });
      pane.querySelectorAll('.fg-egg-idx-pull').forEach((btn) => { btn.addEventListener('click', () => runCloudSync(btn.getAttribute('data-murl') || '')); });
      if (eggCfg.cloudManifestUrl) { setTimeout(() => { eggCheckCloudUpdate(false); }, 150); }
      pane.querySelector('#fg_egg_purify_all')?.addEventListener('click', async () => {
        if (stEl) stEl.textContent = '正在体检净化...';
        try {
          const res = await eggPurifyAllStoredPacks();
          if (stEl) stEl.textContent = `✅ 体检完成（${res.totalPacks} 包）：清理修复 ${res.totalFixed} 处，移除 ${res.totalDropped} 坏条`;
          renderEggTab();
        } catch (err) { if (stEl) stEl.textContent = `❌ 体检失败：${err.message || err}`; }
      });
      const handleClearAllEggs = async () => {
        if (stEl) stEl.textContent = '正在彻底清空彩蛋库与历史缓存...';
        await eggIdbClearAll();
        try { await runSync(true, '彻底清空彩蛋库'); } catch {}
        try { if (topWin.toastr) topWin.toastr.success('已彻底清空全部彩蛋包与旧缓存'); } catch {}
        await renderEggTab();
      };
      pane.querySelector('#fg_egg_clear_all')?.addEventListener('click', handleClearAllEggs);
      pane.querySelector('#fg_egg_clear_top')?.addEventListener('click', handleClearAllEggs);
      pane.querySelectorAll('.fg-egg-del-pack').forEach((btn) => {
        btn.addEventListener('click', async () => { await eggIdbDeletePack(btn.dataset.pid); renderEggTab(); });
      });
    } catch (fatalErr) {
      const msg = fatalErr && fatalErr.message ? fatalErr.message : String(fatalErr);
      pane.innerHTML = `
        <div class="fg-egg-card" style="border-color:var(--fg-brand);background:var(--fg-pin-bg);">
          <div style="font-size:13px;font-weight:700;color:var(--fg-pin-tx);margin-bottom:6px;">⚠️ 彩蛋页渲染遇到异常（已拦截防白屏）</div>
          <div style="font-size:11.5px;color:var(--fg-text);word-break:break-all;margin-bottom:10px;">${escapeHtml(msg)}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="fg-egg-subtle-btn" id="fg_egg_fatal_retry">🔄 重试加载</button>
            <button type="button" class="fg-egg-subtle-btn is-danger" id="fg_egg_fatal_reset">🗑️ 重置彩蛋库并恢复</button>
          </div>
        </div>`;
      pane.querySelector('#fg_egg_fatal_retry')?.addEventListener('click', () => { eggDbPromise = null; eggManifestsCache = null; renderEggTab(); });
      pane.querySelector('#fg_egg_fatal_reset')?.addEventListener('click', async () => { await eggIdbClearAll(); renderEggTab(); });
    }
  }
