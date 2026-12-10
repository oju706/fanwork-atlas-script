  // ==================== 独立彩蛋引擎：树形目录与双列防社死图片墙 UI (eggs/egg-ui.js) ====================
  // ---------- 官网同款树形目录 + 2列防社死图片墙 UI (Step 2) ----------
  function cleanupEggTabDom() {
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
    const cssVer = `${SCRIPT_VERSION}-v540`;
    if (st && st.dataset.ver === cssVer) return;
    if (!st) { st = topDoc.createElement('style'); st.id = 'fg_egg_extra_css'; topDoc.head.appendChild(st); }
    st.dataset.ver = cssVer;
    st.textContent = `
      #${MODAL_ID} #fg_pane_eggs{padding:12px 10px 36px !important;box-sizing:border-box !important;overflow:visible !important;flex:0 0 auto !important;width:100% !important;min-height:120px !important;color:var(--fg-text,#18101c);}
      #${MODAL_ID} #fg_pane_eggs.active{display:block !important;}
      #${MODAL_ID} #fg_pane_eggs *{box-sizing:border-box;min-width:0;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-card{display:block;flex:0 0 auto;border:1px solid var(--fg-border,#f0dce8);border-radius:14px;padding:11px;margin-bottom:10px;background:var(--fg-card,#fcf5f8);color:var(--fg-text,#18101c);width:100%;max-width:100%;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0;width:100%;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-pills{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0;width:100%;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-pill{display:inline-flex !important;align-items:center !important;gap:5px !important;padding:5px 10px !important;margin:0 !important;border-radius:999px !important;border:1px solid var(--fg-border,#f0dce8) !important;background:var(--fg-card-soft,#fdf7fa) !important;color:var(--fg-text,#18101c) !important;font-size:12px !important;line-height:1.2 !important;cursor:pointer;width:auto !important;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-strip{display:flex;gap:6px;overflow-x:auto;padding:4px 0 6px;width:100%;-webkit-overflow-scrolling:touch;scrollbar-width:none;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-strip::-webkit-scrollbar{display:none;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip{flex:0 0 auto;display:inline-flex;align-items:center;gap:4px;padding:5px 11px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid var(--fg-border,#f0dce8);background:var(--fg-card,#fcf5f8);color:var(--fg-text,#18101c);cursor:pointer;white-space:nowrap;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip .cnt{font-size:11px;opacity:.72;font-weight:500;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip.active{background:var(--fg-brand,#ff2e88);color:var(--fg-brand-tx,#ffffff);border-color:transparent;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip.active .cnt{opacity:.92;color:var(--fg-brand-tx,#ffffff);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip.is-blocked{opacity:.58;text-decoration:line-through;background:var(--fg-card-soft,#fdf7fa);border-style:dashed;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip.active.is-blocked{background:var(--fg-muted,#7a5c72);color:#ffffff;border-color:var(--fg-muted,#7a5c72);opacity:.92;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subbar{display:flex;flex-wrap:wrap;gap:5px;padding:6px 8px;margin:4px 0 6px;border-radius:10px;background:var(--fg-card-soft,#fdf7fa);border:1px solid var(--fg-border,#f0dce8);width:100%;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subchip{display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:8px;font-size:11.5px;font-weight:600;border:1px solid var(--fg-border,#f0dce8);background:var(--fg-input,#ffffff);color:var(--fg-text,#18101c);cursor:pointer;line-height:1.25;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subchip .cnt{font-size:10.5px;opacity:.68;font-weight:500;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subchip.active{background:var(--fg-pin-bg,#fff0f7);border-color:var(--fg-brand,#ff2e88);color:var(--fg-pin-tx,#be185d);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subchip.is-blocked{opacity:.55;text-decoration:line-through;border-style:dashed;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-curbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:6px 9px;margin:4px 0 8px;border-radius:10px;background:var(--fg-card,#fcf5f8);border:1px solid var(--fg-border,#f0dce8);color:var(--fg-text,#18101c);font-size:11.5px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-author-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:7px 10px;border-radius:10px;background:var(--fg-pin-bg,#fff0f7);border:1px solid var(--fg-pin-bd,#fbcfe8);color:var(--fg-text,#18101c);font-size:12px;margin:6px 0 8px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree{max-height:210px;overflow-y:auto;border:1px solid var(--fg-border,#f0dce8);border-radius:10px;padding:6px 8px;background:var(--fg-card-soft,#fdf7fa);margin:6px 0;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree-row{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 6px;border-radius:8px;font-size:12px;cursor:pointer;color:var(--fg-text,#18101c);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree-row:hover{background:var(--fg-pin-bg,#fff0f7);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree-row.active{background:var(--fg-pin-bg,#fff0f7);font-weight:700;color:var(--fg-pin-tx,#be185d);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree-row.is-blocked{opacity:.55;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree-row.is-blocked .fg-egg-tree-label{text-decoration:line-through;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree-cnt{font-size:11px;opacity:.72;white-space:nowrap;padding:1px 6px;border-radius:999px;background:var(--fg-card,#fcf5f8);border:1px solid var(--fg-border,#f0dce8);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-input{display:block !important;width:100% !important;max-width:100% !important;min-width:0 !important;padding:8px 10px !important;border-radius:10px !important;border:1px solid var(--fg-border,#f0dce8) !important;font-size:12px !important;background:var(--fg-input,#ffffff) !important;color:var(--fg-text,#18101c) !important;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-badge-live{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:600;background:var(--fg-green-bg,#ecfdf5);border:1px solid var(--fg-green-bd,#a7f3d0);color:var(--fg-green-tx,#047857);white-space:nowrap;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-badge-off{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:600;background:var(--fg-card-soft,#fdf7fa);border:1px solid var(--fg-border,#f0dce8);color:var(--fg-muted,#7a5c72);white-space:nowrap;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-payload-box{margin-top:8px;padding:8px 10px;border-radius:10px;background:var(--fg-input,#ffffff);color:var(--fg-text,#18101c);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.5;white-space:pre-wrap;word-break:break-word;max-height:200px;overflow-y:auto;border:1px solid var(--fg-border,#f0dce8);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-hist-wrap{margin-top:8px;padding:9px 10px;border-radius:10px;background:var(--fg-card,#fcf5f8);border:1px solid var(--fg-border,#f0dce8);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-hist-list{display:flex;flex-direction:column;gap:6px;margin-top:6px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-hist-item{padding:7px 9px;border-radius:9px;background:var(--fg-card-soft,#fdf7fa);border:1px solid var(--fg-border,#f0dce8);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-hist-top{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-hist-idx{display:inline-flex;align-items:center;justify-content:center;min-width:22px;padding:1px 6px;border-radius:999px;background:var(--fg-pin-bg,#fff0f7);color:var(--fg-pin-tx,#be185d);border:1px solid var(--fg-pin-bd,#fbcfe8);font-size:10.5px;font-weight:700;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-hist-reason{display:inline-block;padding:1px 6px;border-radius:6px;background:rgba(14,165,233,.12);border:1px solid rgba(14,165,233,.32);color:#0284c7;font-size:10.5px;font-weight:600;}
      #${MODAL_ID}.dark #fg_pane_eggs .fg-egg-hist-reason{color:#7dd3fc;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subtle-btn{display:inline-flex !important;align-items:center !important;justify-content:center !important;gap:3px !important;padding:4px 8px !important;border-radius:8px !important;border:1px solid var(--fg-border,#f0dce8) !important;background:var(--fg-input,#ffffff) !important;color:var(--fg-text,#18101c) !important;font-size:11px !important;font-weight:600 !important;line-height:1.2 !important;cursor:pointer !important;box-shadow:none !important;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subtle-btn.is-picked{background:var(--fg-pin-bg,#fff0f7) !important;border-color:var(--fg-brand,#ff2e88) !important;color:var(--fg-pin-tx,#be185d) !important;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subtle-btn.is-danger{color:#dc2626 !important;border-color:rgba(220,38,38,.36) !important;background:rgba(220,38,38,.08) !important;}
      #${MODAL_ID}.dark #fg_pane_eggs .fg-egg-subtle-btn.is-danger{color:#fda4af !important;border-color:rgba(253,164,175,.36) !important;background:rgba(225,29,72,.14) !important;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;width:100%;align-items:start;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vcard{display:flex;flex-direction:column;border:1px solid var(--fg-border,#f0dce8);border-radius:12px;background:var(--fg-card,#fcf5f8);overflow:hidden;width:100%;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vcard.is-active-pick{border-color:var(--fg-brand,#ff2e88);box-shadow:0 0 0 2px var(--fg-pin-bg,#fff0f7);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vmedia{position:relative;width:100%;aspect-ratio:3/4;background:var(--fg-card-soft,#fdf7fa);overflow:hidden;display:flex;align-items:center;justify-content:center;cursor:pointer;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vmedia img{width:100%;height:100%;object-fit:cover;display:block;transition:filter .2s,transform .2s;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vmedia.is-blurred img{filter:blur(22px) brightness(.72);transform:scale(1.08);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-blur-btn{position:absolute;z-index:5;padding:5px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.42);background:rgba(15,23,42,.82);color:#fff;font-size:11px;line-height:1.2;cursor:pointer;backdrop-filter:blur(6px);white-space:nowrap;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vmedia:not(.is-blurred) .fg-egg-blur-btn{right:6px;top:6px;padding:3px 7px;font-size:10px;opacity:.85;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vbadge{position:absolute;left:6px;top:6px;z-index:4;padding:2px 6px;border-radius:6px;background:rgba(15,23,42,.72);color:#fff;font-size:10px;backdrop-filter:blur(4px);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vbody{padding:7px 8px 8px;display:flex;flex-direction:column;gap:4px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vtitle{font-size:12px;font-weight:700;line-height:1.3;color:var(--fg-text,#18101c);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:31px;cursor:pointer;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vmeta{font-size:10px;color:var(--fg-muted,#7a5c72);line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vactions{display:flex;gap:4px;padding-top:4px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vactions .fg-egg-subtle-btn{flex:1;padding:4px 5px !important;font-size:10px !important;}
      #${MODAL_ID} .fg-egg-detail-mask{position:fixed;inset:0;z-index:2147483640;background:rgba(15,18,28,.56);display:flex;align-items:flex-end;justify-content:center;padding:0;backdrop-filter:blur(3px);}
      #${MODAL_ID} .fg-egg-detail-sheet{width:100%;max-width:100%;max-height:84vh;overflow-y:auto;background:var(--fg-card,#fcf5f8);color:var(--fg-text,#18101c);border-top:1.5px solid var(--fg-brand,#ff2e88);border-radius:16px 16px 0 0;padding:14px;box-shadow:0 20px 45px rgba(0,0,0,.32);display:flex;flex-direction:column;gap:8px;}
      #${MODAL_ID} .fg-egg-detail-pre{padding:9px 10px;border-radius:10px;background:var(--fg-card-soft,#fdf7fa);border:1px solid var(--fg-border,#f0dce8);color:var(--fg-text,#18101c);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word;user-select:text;}
      #${MODAL_ID} .fg-egg-note{padding:7px 10px;border-radius:9px;background:var(--fg-pin-bg,#fff0f7);border:1px solid var(--fg-pin-bd,#fbcfe8);color:var(--fg-text,#18101c);font-size:11.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word;}
      @media (max-width: 380px) {
        #${MODAL_ID} #fg_pane_eggs{padding:10px 8px 32px !important;}
        #${MODAL_ID} #fg_pane_eggs .fg-egg-grid-2{gap:6px;}
        #${MODAL_ID} #fg_pane_eggs .fg-egg-vbody{padding:6px;}
        #${MODAL_ID} #fg_pane_eggs .fg-egg-vactions .fg-egg-subtle-btn{padding:3px 4px !important;font-size:10px !important;}
      }
      @media (min-width: 900px) {
        #${MODAL_ID} #fg_pane_eggs{padding:16px 18px 36px !important;}
        #${MODAL_ID} #fg_pane_eggs .fg-egg-grid-2{grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:12px;}
        #${MODAL_ID} .fg-egg-detail-mask{align-items:center;padding:24px;}
        #${MODAL_ID} .fg-egg-detail-sheet{width:min(640px,94%);max-width:640px;max-height:84vh;border:1px solid var(--fg-border,#f0dce8);border-radius:16px;padding:18px;}
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-text-grid{display:grid;grid-template-columns:1fr;gap:8px;width:100%;align-items:start;}
      @media (min-width: 900px){#${MODAL_ID} #fg_pane_eggs .fg-egg-text-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;}}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-item-card{border:1px solid var(--fg-border,#f0dce8);border-radius:12px;padding:10px 11px;background:var(--fg-card,#fcf5f8);color:var(--fg-text,#18101c);width:100%;display:flex;flex-direction:column;gap:4px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-item-card.is-active-pick{border-color:var(--fg-brand,#ff2e88);box-shadow:0 0 0 2px var(--fg-pin-bg,#fff0f7);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px;width:100%;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tag{display:inline-block !important;font-size:10px !important;line-height:1.25 !important;padding:2px 6px !important;margin:0 !important;border-radius:6px !important;border:1px solid var(--fg-pin-bd,#fbcfe8) !important;background:var(--fg-pin-bg,#fff0f7) !important;color:var(--fg-text,#18101c) !important;max-width:100% !important;overflow-wrap:anywhere !important;word-break:break-word !important;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-pager{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:10px;padding-top:8px;border-top:1px dashed var(--fg-border,#f0dce8);font-size:11px;color:var(--fg-muted,#7a5c72);}
    `;
  }

  async function renderEggTab() {
    const pane = topDoc.getElementById('fg_pane_eggs');
    if (!pane) return;
    const mySeq = ++eggRenderSeq;
    ensureEggUiCss();
    if (!pane.innerHTML.trim()) {
      pane.innerHTML = `<div class="fg-egg-card" style="text-align:center;padding:24px 12px;font-size:12.5px;color:var(--fg-muted,#7a5c72);">⏳ 正在读取独立彩蛋库...</div>`;
    }
    try {

    let packList = [], idbWarn = '';
    try {
      const manifests = await eggIdbGetAllManifests();
      packList = Array.from(manifests.values());
    } catch (e) {
      idbWarn = `独立彩蛋库暂不可用：${e && e.message ? e.message : e}`;
    }

    if (packList.length && !packList.some((m) => m.packId === eggViewPackId)) {
      eggViewPackId = packList[0].packId;
      eggViewL1 = '__ALL__';
      eggViewL2 = '__ALL__';
      eggViewPath = '__ALL__';
      eggViewPage = 1;
    }
    let activeMf = packList.find((m) => m.packId === eggViewPackId) || null;
    if (activeMf) {
      try { activeMf = await eggEnsurePackIndexed(activeMf); } catch {}
    }

    const blockedPaths = new Set(activeMf ? (eggCfg.packBlockedPaths[activeMf.packId] || []) : []);
    const blockedEntries = new Set(eggCfg.blockedEntryIds || []);

    // Step 1+2: 0ms 直接从 manifest.pathCounts / l1Counts 构建目录树，并跳过无关分片
    const l1Map = new Map(); // l1 -> { paths: [{ path, idx, count }], count }
    const l2Map = new Map(); // l2 -> { name, count, paths: [{ path, idx, count, l3 }] }
    let filteredRows = [];
    if (activeMf) {
      const allPaths = activeMf.paths || [];
      const pCounts = Array.isArray(activeMf.pathCounts) ? activeMf.pathCounts : [];
      for (let idx = 0; idx < allPaths.length; idx++) {
        const p = allPaths[idx] || '未分组';
        const l1 = p.split(' / ')[0] || '未分组';
        const c = Number(pCounts[idx]) || 0;
        if (!l1Map.has(l1)) l1Map.set(l1, { paths: [], count: 0 });
        l1Map.get(l1).paths.push({ path: p, idx, count: c });
        l1Map.get(l1).count += c;
      }

      // 构建 L1 -> L2 -> L3 三级结构，支持点击任意一级直接浏览其下全部词条
      // populate l2Map
      if (eggViewL1 !== '__ALL__' && l1Map.has(eggViewL1)) {
        for (const it of l1Map.get(eggViewL1).paths) {
          const segs = it.path.split(' / ').slice(1);
          const l2 = segs[0] || eggViewL1;
          const l3 = segs.slice(1).join(' / ');
          if (!l2Map.has(l2)) l2Map.set(l2, { name: l2, count: 0, paths: [] });
          const g = l2Map.get(l2);
          g.count += it.count;
          g.paths.push({ ...it, l3 });
        }
      }
      if (eggViewL2 !== '__ALL__' && !l2Map.has(eggViewL2)) { eggViewL2 = '__ALL__'; eggViewPath = '__ALL__'; }

      // 计算命中的 pIdx 集合，仅读取命中的分片
      let targetPIdxSet = null;
      if (eggViewPath !== '__ALL__') {
        const idx = allPaths.indexOf(eggViewPath);
        targetPIdxSet = new Set(idx >= 0 ? [idx] : []);
      } else if (eggViewL2 !== '__ALL__' && l2Map.has(eggViewL2)) {
        targetPIdxSet = new Set(l2Map.get(eggViewL2).paths.map((x) => x.idx));
      } else if (eggViewL1 !== '__ALL__' && l1Map.has(eggViewL1)) {
        targetPIdxSet = new Set(l1Map.get(eggViewL1).paths.map((x) => x.idx));
      }

      const q = eggViewSearch.trim().toLowerCase();
      const shardMetas = activeMf.shards || [];
      const canFastPage = !q && blockedEntries.size === 0;
      let fastTotal = 0;
      if (canFastPage) {
        if (eggViewPath !== '__ALL__') {
          const pi = allPaths.indexOf(eggViewPath);
          fastTotal = pi >= 0 ? (Number(pCounts[pi]) || 0) : 0;
        } else if (eggViewL2 !== '__ALL__' && l2Map.has(eggViewL2)) {
          fastTotal = l2Map.get(eggViewL2).count;
        } else if (eggViewL1 !== '__ALL__' && l1Map.has(eggViewL1)) {
          fastTotal = l1Map.get(eggViewL1).count;
        } else {
          fastTotal = Number(activeMf.count) || 0;
        }
      }

      if (canFastPage && fastTotal > 0) {
        const tp = Math.max(1, Math.ceil(fastTotal / EGG_PAGE_SIZE));
        if (eggViewPage > tp) eggViewPage = tp;
        if (eggViewPage < 1) eggViewPage = 1;
        const needStart = (eggViewPage - 1) * EGG_PAGE_SIZE;
        const needEnd = needStart + EGG_PAGE_SIZE;
        let seenMatched = 0;
        for (let s = 0; s < shardMetas.length && filteredRows.length < EGG_PAGE_SIZE; s++) {
          const sm = shardMetas[s];
          if (!targetPIdxSet && seenMatched + (Number(sm.count) || 0) <= needStart) {
            seenMatched += (Number(sm.count) || 0);
            continue; // 0 I/O 直接跳过前面整片
          }
          if (targetPIdxSet && Array.isArray(sm.pathIndices)) {
            let hit = false;
            for (const pi of sm.pathIndices) { if (targetPIdxSet.has(pi)) { hit = true; break; } }
            if (!hit) continue;
          }
          let rows = []; try { rows = await eggIdbGetShard(activeMf.packId, s); } catch { eggDbPromise = null; try { rows = await eggIdbGetShard(activeMf.packId, s); } catch { rows = []; } }
          for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            if (targetPIdxSet && !targetPIdxSet.has(r[2])) continue;
            if (seenMatched >= needStart && seenMatched < needEnd) filteredRows.push(r);
            seenMatched++;
            if (seenMatched >= needEnd) break;
          }
        }
        filteredRows.__fastTotal = fastTotal;
      } else {
        for (let s = 0; s < shardMetas.length; s++) {
          const sm = shardMetas[s];
          if (targetPIdxSet && Array.isArray(sm.pathIndices)) {
            let hit = false;
            for (const pi of sm.pathIndices) { if (targetPIdxSet.has(pi)) { hit = true; break; } }
            if (!hit) continue;
          }
          let rows = []; try { rows = await eggIdbGetShard(activeMf.packId, s); } catch { eggDbPromise = null; try { rows = await eggIdbGetShard(activeMf.packId, s); } catch { rows = []; } }
          for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            if (blockedEntries.has(r[0])) continue;
            if (targetPIdxSet && !targetPIdxSet.has(r[2])) continue;
            if (q && !(String(r[1] || '').toLowerCase().includes(q) || String(r[6] || '').toLowerCase().includes(q))) continue;
            filteredRows.push(r);
          }
        }
      }
    }

    const totalMatchedCount = typeof filteredRows.__fastTotal === 'number' ? filteredRows.__fastTotal : filteredRows.length;
    const totalPages = Math.max(1, Math.ceil(totalMatchedCount / EGG_PAGE_SIZE));
    if (eggViewPage > totalPages) eggViewPage = totalPages;
    if (eggViewPage < 1) eggViewPage = 1;
    const pageRows = typeof filteredRows.__fastTotal === 'number'
      ? filteredRows
      : filteredRows.slice((eggViewPage - 1) * EGG_PAGE_SIZE, eggViewPage * EGG_PAGE_SIZE);

    const cur = eggActiveCurrent;
    const packAuthors = activeMf && activeMf.credits && Array.isArray(activeMf.credits.authors)
      ? activeMf.credits.authors.join(' / ') : '原作者';
    const currentViewAuthor = activeMf
      ? (eggViewPath !== '__ALL__' ? eggInferEntryAuthor(activeMf, eggViewPath)
        : (eggViewL1 !== '__ALL__' ? eggInferEntryAuthor(activeMf, eggViewL1) : packAuthors))
      : '原作者';
    const activeSourceUrl = activeMf && activeMf.credits && activeMf.credits.sourceUrl ? activeMf.credits.sourceUrl : '';
    const useVisualWall = Boolean(eggCfg.showPreviews && activeMf && (activeMf.hasPreviews || pageRows.some((r) => Boolean(eggRowToObj(activeMf, r).thumbUrl))));
    if (mySeq !== eggRenderSeq) return;
    const topStatusText = eggLastStatusMsg || idbWarn || '';

    pane.innerHTML = `
      <input type="file" id="fg_egg_file_input" multiple style="position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;"/>
      <div class="fg-egg-card">
        <div class="fg-egg-head">
          <strong style="font-size:14px;">生图随机彩蛋（智绘姬绿灯融合）</strong>
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
            <label for="fg_egg_file_input" class="fg-egg-subtle-btn" id="fg_egg_import_top" style="margin:0 !important;">导入</label>
            ${packList.length ? `<button type="button" class="fg-egg-subtle-btn is-danger" id="fg_egg_clear_top">清空(${packList.length})</button>` : ''}
            <span class="${eggCfg.enabled ? 'fg-egg-badge-live' : 'fg-egg-badge-off'}">${eggCfg.enabled ? '● 已接入绿灯' : '○ 未开启'}</span>
          </div>
        </div>
        <div id="fg_egg_top_status" style="${topStatusText ? '' : 'display:none;'}margin:4px 0 8px;padding:7px 10px;border-radius:10px;font-size:12px;line-height:1.4;background:var(--fg-card-soft);border:1px solid var(--fg-border);color:var(--fg-text);word-break:break-word;">${escapeHtml(topStatusText)}</div>
        ${eggCloudUpdateInfo ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 8px;padding:7px 10px;border-radius:10px;background:var(--fg-green-bg,#ecfdf5);border:1px solid var(--fg-green-bd,#a7f3d0);font-size:12px;color:var(--fg-green-tx,#047857);">
            <span>${eggCloudUpdateInfo.isNewPack ? '检测到云端常规彩蛋库' : '发现云端新版'}：<b>${escapeHtml(eggCloudUpdateInfo.version)}</b>（${eggCloudUpdateInfo.count} 条）</span>
            <button type="button" class="fg-egg-subtle-btn is-picked" id="fg_egg_cloud_quick_pull" style="flex:0 0 auto;">一键同步</button>
          </div>` : ''}
        <details class="fg-egg-ctrl-fold" ${((typeof topWin !== 'undefined' && topWin && topWin.innerWidth) || (typeof window !== 'undefined' && window.innerWidth) || 0) >= 900 ? 'open' : ''}>
          <summary class="fg-egg-ctrl-sum">
            <span>开关与概率（主题 ${typeof eggCfg.contentChance === 'number' ? eggCfg.contentChance : 100}% · 服装 ${Number(eggCfg.outfitChance) || 0}% · 人设 ${Number(eggCfg.personaChance) || 0}%）</span>
            <span class="fg-egg-fold-hint">设置 ▾</span>
          </summary>
        <div class="fg-egg-pills">
          <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_enabled" ${eggCfg.enabled ? 'checked' : ''}/> <b>开启彩蛋注入</b></label>
          <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_auto_rot" ${eggCfg.autoRotateOnImage ? 'checked' : ''}/> 每次生图换新</label>
          <label class="fg-egg-pill" title="抽到2人/3人主题时自动配齐2套/3套不同服装与人设魔改（上限3套）"><input type="checkbox" id="fg_egg_match_cnt" ${eggCfg.matchCharCountMods !== false ? 'checked' : ''}/> 按角色数配服装/人设</label>
          <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_show_img" ${eggCfg.showPreviews ? 'checked' : ''}/> 显示预览图</label>
          ${eggCfg.showPreviews ? `<label class="fg-egg-pill"><input type="checkbox" id="fg_egg_blur" ${eggCfg.blurByDefault ? 'checked' : ''}/> 默认打码</label>` : ''}
          <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_only_new" ${eggCfg.onlyNew ? 'checked' : ''}/> 仅抽新增</label>
        </div>
        <div class="fg-egg-sliders">
          <label style="display:flex;align-items:center;gap:6px;">
            <span style="white-space:nowrap;">主题内容 <b id="fg_egg_content_pct">${typeof eggCfg.contentChance === 'number' ? eggCfg.contentChance : 100}%</b></span>
            <input type="range" id="fg_egg_content_slider" min="0" max="100" step="5" value="${typeof eggCfg.contentChance === 'number' ? eggCfg.contentChance : 100}" style="flex:1;accent-color:#0ea5e9;"/>
          </label>
          <label style="display:flex;align-items:center;gap:6px;">
            <span style="white-space:nowrap;">服装魔改 <b id="fg_egg_outfit_pct">${Number(eggCfg.outfitChance) || 0}%</b></span>
            <input type="range" id="fg_egg_outfit_slider" min="0" max="100" step="5" value="${Number(eggCfg.outfitChance) || 0}" style="flex:1;accent-color:#ec4899;"/>
          </label>
          <label style="display:flex;align-items:center;gap:6px;">
            <span style="white-space:nowrap;">人设魔改 <b id="fg_egg_persona_pct">${Number(eggCfg.personaChance) || 0}%</b></span>
            <input type="range" id="fg_egg_persona_slider" min="0" max="100" step="5" value="${Number(eggCfg.personaChance) || 0}" style="flex:1;accent-color:#8b5cf6;"/>
          </label>
          <div style="grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-top:5px;border-top:1px dashed var(--fg-border,#f0dce8);">
            <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="fg_egg_use_codex_outfit" ${eggCfg.useCodexOutfits !== false ? 'checked' : ''}/> 法典服装</label>
            <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="fg_egg_use_atlas_outfit" ${eggCfg.useAtlasOutfits !== false ? 'checked' : ''}/> 主图鉴服装(${typeof outfits !== 'undefined' && Array.isArray(outfits) ? outfits.length : 0})</label>
            ${eggCfg.useCodexOutfits !== false && eggCfg.useAtlasOutfits !== false ? `
              <label style="display:flex;align-items:center;gap:6px;flex:1;min-width:170px;">
                <span style="white-space:nowrap;">配比：<b id="fg_egg_ratio_lbl">法典${typeof eggCfg.outfitCodexPct === 'number' ? eggCfg.outfitCodexPct : 85}% / 图鉴${100 - (typeof eggCfg.outfitCodexPct === 'number' ? eggCfg.outfitCodexPct : 85)}%</b></span>
                <input type="range" id="fg_egg_ratio_slider" min="0" max="100" step="5" value="${typeof eggCfg.outfitCodexPct === 'number' ? eggCfg.outfitCodexPct : 85}" style="flex:1;accent-color:#f59e0b;"/>
              </label>` : ''}
          </div>
        </div>
        </details>
        <div style="margin-top:8px;padding:9px 11px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);">
          <div class="fg-egg-head" style="margin-bottom:4px;">
            <span style="font-size:12.5px;font-weight:700;color:var(--fg-text);">下次生图待命：${cur ? escapeHtml(cur.title) : '（未抽取）'}</span>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button type="button" class="fg-egg-subtle-btn" id="fg_egg_roll_now">换一条</button>
              <button type="button" class="fg-egg-subtle-btn" id="fg_egg_lock_btn">${eggLocked ? '已锁定' : '锁定'}</button>
              ${cur ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_payload_toggle">${eggShowPayloadPreview ? '收起原文' : '看发送内容'}</button>` : ''}
              <button type="button" class="fg-egg-subtle-btn ${eggShowHistoryPanel ? 'is-picked' : ''}" id="fg_egg_history_toggle">发送历史 (${eggSendHistory.length}/${EGG_HISTORY_MAX})</button>
            </div>
          </div>
          ${cur ? `<div style="font-size:11px;color:var(--fg-muted,#7a5c72);">原作者：<b>${escapeHtml(cur.authors)}</b> ｜ 分类：${escapeHtml(cur.pathName)}</div>` : ''}
          ${cur && Number(cur.targetCharCount) >= 2 ? `<div style="font-size:11px;color:var(--fg-pin-tx,#be185d);margin-top:2px;">识别为 <b>${Number(cur.targetCharCount)} 角色</b> 内容 → 已按角色数自动配齐多套不同服装/人设</div>` : ''}
          ${(() => {
            if (!cur) return '';
            const ol = Array.isArray(cur.outfitMods) && cur.outfitMods.length ? cur.outfitMods : (cur.outfitMod ? [cur.outfitMod] : []);
            return ol.map((om, idx) => `<div style="font-size:11px;color:var(--fg-pin-tx,#be185d);margin-top:2px;">${ol.length > 1 ? `角色${idx + 1}服装` : '叠加服装'}：<b>${escapeHtml(om.title)}</b>（${escapeHtml(om.authors || '同人图鉴')}）</div>`).join('');
          })()}
          ${(() => {
            if (!cur) return '';
            const pl = Array.isArray(cur.personaMods) && cur.personaMods.length ? cur.personaMods : (cur.personaMod ? [cur.personaMod] : []);
            return pl.map((pm, idx) => `<div style="font-size:11px;color:var(--fg-pop,#e11d74);margin-top:2px;">${pl.length > 1 ? `角色${idx + 1}人设` : '叠加人设'}：<b>${escapeHtml(pm.title)}</b>（${escapeHtml(pm.authors || '同人图鉴')}）</div>`).join('');
          })()}
          ${cur ? `<div style="font-size:10.5px;color:var(--fg-muted,#7a5c72);margin-top:3px;">洗牌袋余量：内容 ${eggBagStats.content} · 服装 ${eggBagStats.outfit} · 人设 ${eggBagStats.persona}${cur.rotateSource ? ` ｜ 最近触发：${escapeHtml(cur.rotateSource)}` : ''}</div>` : ''}
          ${cur && eggShowPayloadPreview ? `
            <div style="font-size:10.5px;color:var(--fg-muted,#7a5c72);margin-top:6px;">${eggCfg.enabled ? '✅ 以下为当前已写入【同人图鉴_动态绿灯】、实际发给生图 AI 的完整原文：' : '⚠️ 当前总开关未开启；开启后将把以下完整原文写入【同人图鉴_动态绿灯】：'}</div>
            <div class="fg-egg-payload-box">${escapeHtml(buildEggWorldbookContent(cur))}</div>
          ` : ''}
          ${eggShowHistoryPanel ? `
            <div class="fg-egg-hist-wrap" id="fg_egg_history_panel">
              <div class="fg-egg-head" style="margin-bottom:2px;">
                <span style="font-size:12px;font-weight:700;color:var(--fg-text,#18101c);">最近发送历史（最多保留 ${EGG_HISTORY_MAX} 次 · 按时间倒序）</span>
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
                            <span style="font-size:11px;color:var(--fg-muted,#7a5c72);font-family:ui-monospace,Consolas,monospace;">${escapeHtml(eggFormatHistoryTime(h.ts))}</span>
                            <span class="fg-egg-hist-reason">${escapeHtml(h.reason || '自动同步')}</span>
                          </div>
                          <div style="display:flex;gap:4px;flex-wrap:wrap;">
                            <button type="button" class="fg-egg-subtle-btn fg-egg-hist-exp" data-hidx="${idx}">${isExp ? '收起原文' : '原文'}</button>
                            <button type="button" class="fg-egg-subtle-btn fg-egg-hist-copy" data-hidx="${idx}">复制</button>
                            ${h.snapshot ? `<button type="button" class="fg-egg-subtle-btn fg-egg-hist-reuse" data-hidx="${idx}">复用</button>` : ''}
                          </div>
                        </div>
                        <div style="font-size:12px;font-weight:700;color:var(--fg-text,#18101c);margin-top:4px;word-break:break-word;">${escapeHtml(h.title || '未命名彩蛋')}</div>
                        ${h.outfitTitle ? `<div style="font-size:11px;color:var(--fg-pin-tx,#be185d);margin-top:2px;">服装：${escapeHtml(h.outfitTitle)}</div>` : ''}
                        ${h.personaTitle ? `<div style="font-size:11px;color:var(--fg-pop,#e11d74);margin-top:2px;">人设：${escapeHtml(h.personaTitle)}</div>` : ''}
                        ${isExp ? `<div class="fg-egg-payload-box">${escapeHtml(h.payload || '')}</div>` : ''}
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : `<div style="font-size:11.5px;color:var(--fg-muted,#7a5c72);padding:8px 2px;">暂无彩蛋发送记录（开启彩蛋注入并触发绿灯同步/生图后，会自动记录最近 ${EGG_HISTORY_MAX} 次实际发送内容）。</div>`}
            </div>
          ` : ''}
        </div>
      </div>

      ${activeMf ? `
      <div class="fg-workbench fg-eggs-wb">
        <div id="fg_eggs_sheet_backdrop" class="fg-sheet-backdrop"></div>
        <aside id="fg_eggs_sidebar" class="fg-wb-side">
          <div class="fg-sheet-hd">
            <strong>彩蛋包与分类目录</strong>
            <button id="fg_eggs_sheet_close" class="fg-btn sm green" type="button">完成</button>
          </div>
          <div class="fg-side-sec-lbl">当前彩蛋包</div>
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;">
            <select id="fg_egg_pack_sel" class="fg-egg-input" style="flex:1 !important;min-width:0;padding:5px 8px !important;font-weight:600;">
              ${packList.map((m) => `<option value="${escapeHtml(m.packId)}" ${m.packId === activeMf.packId ? 'selected' : ''}>${escapeHtml(m.name)} (${m.count})</option>`).join('')}
            </select>
            <button type="button" class="fg-egg-subtle-btn" id="fg_egg_del_cur_pack" style="color:#dc2626 !important;border-color:rgba(220,38,38,.3) !important;white-space:nowrap;">删此包</button>
          </div>
          <div class="fg-egg-author-bar" style="margin-bottom:10px;">
            <span>作者：<b>${escapeHtml(currentViewAuthor)}</b>${activeMf.hasPreviews ? ` · ${activeMf.previewCount}/${activeMf.count} 配图` : ' · 纯文本'}</span>
            ${activeSourceUrl ? `<a href="${escapeHtml(activeSourceUrl)}" target="_blank" rel="noopener" style="color:var(--fg-brand);text-decoration:none;font-weight:600;">原址 ↗</a>` : ''}
          </div>
          <div class="fg-side-sec-lbl">一级分类</div>
          <div class="fg-egg-cat-strip">
            <button type="button" class="fg-egg-cat-chip ${eggViewL1 === '__ALL__' ? 'active' : ''}" data-l1="__ALL__"><span class="fg-ec-lbl">全部分类</span><span class="cnt">${activeMf.count}</span></button>
            ${Array.from(l1Map.entries()).map(([l1, info]) => {
              const allBlk = info.paths.every((x) => blockedPaths.has(x.path));
              return `<button type="button" class="fg-egg-cat-chip ${eggViewL1 === l1 ? 'active' : ''} ${allBlk ? 'is-blocked' : ''}" data-l1="${escapeHtml(l1)}"><span class="fg-ec-lbl">${escapeHtml(l1)}</span><span class="cnt">${info.count}</span></button>`;
            }).join('')}
          </div>
          ${eggViewL1 !== '__ALL__' && l2Map.size > 0 ? `
            <div class="fg-side-sec-lbl" style="margin-top:8px;">二级分类</div>
            <div class="fg-egg-subbar">
              <button type="button" class="fg-egg-subchip ${eggViewL2 === '__ALL__' ? 'active' : ''}" data-l2="__ALL__">全部二级 <span class="cnt">${l1Map.get(eggViewL1).count}</span></button>
              ${Array.from(l2Map.values()).map((g) => {
                const allBlk = g.paths.every((x) => blockedPaths.has(x.path));
                return `<button type="button" class="fg-egg-subchip ${eggViewL2 === g.name ? 'active' : ''} ${allBlk ? 'is-blocked' : ''}" data-l2="${escapeHtml(g.name)}">${escapeHtml(g.name)} <span class="cnt">${g.count}</span></button>`;
              }).join('')}
            </div>
          ` : ''}
          ${eggViewL2 !== '__ALL__' && l2Map.has(eggViewL2) && l2Map.get(eggViewL2).paths.some((x) => x.l3) ? `
            <div class="fg-side-sec-lbl" style="margin-top:8px;">三级细类</div>
            <div class="fg-egg-subbar">
              <button type="button" class="fg-egg-subchip ${eggViewPath === '__ALL__' ? 'active' : ''}" data-l3="__ALL__">全部小类 <span class="cnt">${l2Map.get(eggViewL2).count}</span></button>
              ${l2Map.get(eggViewL2).paths.map((it) => {
                const isBlk = blockedPaths.has(it.path);
                const lbl = it.l3 || eggViewL2;
                return `<button type="button" class="fg-egg-subchip ${eggViewPath === it.path ? 'active' : ''} ${isBlk ? 'is-blocked' : ''}" data-l3="${escapeHtml(it.path)}">${escapeHtml(lbl)} <span class="cnt">${it.count}</span></button>`;
              }).join('')}
            </div>
          ` : ''}
        </aside>
        <div class="fg-wb-main">
        ${(() => {
          // 当前浏览范围对应的路径集合，支持一键屏蔽/恢复当前大类、中类或小类！
          let curScopePaths = [];
          let curScopeLabel = '全部';
          if (eggViewPath !== '__ALL__') {
            curScopePaths = [eggViewPath];
            curScopeLabel = eggViewPath;
          } else if (eggViewL2 !== '__ALL__' && l2Map.has(eggViewL2)) {
            curScopePaths = l2Map.get(eggViewL2).paths.map((x) => x.path);
            curScopeLabel = `${eggViewL1} / ${eggViewL2}`;
          } else if (eggViewL1 !== '__ALL__' && l1Map.has(eggViewL1)) {
            curScopePaths = l1Map.get(eggViewL1).paths.map((x) => x.path);
            curScopeLabel = eggViewL1;
          }
          const allCurRefOnly = curScopePaths.length > 0 && curScopePaths.every((p) => eggIsRefOnlyPath(p));
          const toggleablePaths = curScopePaths.filter((p) => !eggIsRefOnlyPath(p));
          const isCurBlocked = toggleablePaths.length > 0 && toggleablePaths.every((p) => blockedPaths.has(p));
          return `
            <div class="fg-egg-curbar">
              <span>当前：<b>${escapeHtml(curScopeLabel)}</b>（${totalMatchedCount} 条）· ${escapeHtml(currentViewAuthor)}</span>
              ${allCurRefOnly
                ? `<span class="fg-egg-subtle-btn" style="cursor:default !important;opacity:.85;background:#f1f5f9 !important;color:#475569 !important;">仅浏览参考（不可发给AI）</span>`
                : (toggleablePaths.length ? `<button type="button" class="fg-egg-subtle-btn ${isCurBlocked ? '' : 'is-picked'}" id="fg_egg_scope_block_btn" data-paths="${encodeURIComponent(JSON.stringify(toggleablePaths))}">${isCurBlocked ? '恢复本分类抽取' : '屏蔽本分类不抽'}</button>` : '')}
            </div>`;
        })()}

        <div class="fg-toolbar fg-wb-searchbar" style="margin:4px 0 6px !important;">
          <input id="fg_egg_search" type="text" class="fg-egg-input fg-input" style="flex:1 !important;" value="${escapeHtml(eggViewSearch)}" placeholder="搜当前分类标题或英文 tag..."/>
          <button type="button" id="fg_egg_cat_sheet_btn" class="fg-btn sm sec fg-sheet-trigger">${escapeHtml(eggViewL1 === '__ALL__' ? '全部分类' : eggViewL1)} ▾</button>
        </div>



        <div id="fg_egg_cards_container" class="${useVisualWall ? 'fg-egg-grid-2' : 'fg-egg-text-grid'}">
          ${pageRows.length ? pageRows.map((r) => {
            const obj = eggRowToObj(activeMf, r);
            const isPicked = cur && String(cur.id) === String(obj.id);
            const isExpanded = String(eggExpandedCardId) === String(obj.id);
            const toks = eggSplitTokens(obj.tags).slice(0, 10);
            if (useVisualWall) {
              return `
                <div class="fg-egg-vcard ${isPicked ? 'is-active-pick' : ''}">
                  <div class="fg-egg-vmedia ${eggCfg.blurByDefault ? 'is-blurred' : ''}">
                    ${obj.thumbUrl
                      ? `<img src="${escapeHtml(obj.thumbUrl)}" alt="${escapeHtml(obj.title)}" loading="lazy" decoding="async"/>`
                      : `<div style="color:#94a3b8;font-size:11px;padding:8px;text-align:center;">暂无配图</div>`}
                    <span class="fg-egg-vbadge">${escapeHtml(obj.slotLabel)}</span>
                    ${obj.thumbUrl ? `<button type="button" class="fg-egg-blur-btn">${eggCfg.blurByDefault ? '🔒 点击看图' : '🙈 打码'}</button>` : ''}
                  </div>
                  <div class="fg-egg-vbody">
                    <div class="fg-egg-vtitle fg-egg-detail-btn" data-eid="${escapeHtml(obj.id)}" title="${escapeHtml(obj.title)}">${escapeHtml(obj.title)}</div>
                    <div class="fg-egg-vmeta">✍️ ${escapeHtml(obj.authors)}</div>
                    <div class="fg-egg-vmeta">${escapeHtml(obj.pathName)}</div>
                    <div class="fg-egg-vactions">
                      ${eggIsRefOnlyPath(obj.pathName)
                        ? `<span class="fg-egg-subtle-btn" style="cursor:default !important;opacity:.75;">🔒 仅参考</span>`
                        : `<button type="button" class="fg-egg-subtle-btn ${isPicked ? 'is-picked' : ''} fg-egg-pick-btn" data-eid="${escapeHtml(obj.id)}">${isPicked ? '✅ 已选' : '选用'}</button>`}
                      <button type="button" class="fg-egg-subtle-btn fg-egg-detail-btn" data-eid="${escapeHtml(obj.id)}">详情</button>
                      <button type="button" class="fg-egg-subtle-btn fg-egg-ban-btn" data-eid="${escapeHtml(obj.id)}" style="flex:0 0 auto;padding:4px 7px !important;" title="屏蔽">🚫</button>
                    </div>
                  </div>
                </div>`;
            }
            const snippet = String(obj.tags || '').slice(0, 110) + (String(obj.tags || '').length > 110 ? '…' : '');
            return `
              <div class="fg-egg-item-card ${isPicked ? 'is-active-pick' : ''}">
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:6px;">
                  <strong class="fg-egg-detail-btn" data-eid="${escapeHtml(obj.id)}" style="font-size:13.5px;color:var(--fg-text);cursor:pointer;line-height:1.35;">${escapeHtml(obj.title)}</strong>
                  <span class="fg-egg-slot-tag">${escapeHtml(obj.slotLabel)}</span>
                </div>
                <div style="font-size:11px;color:var(--fg-muted);line-height:1.35;">${escapeHtml(obj.authors)} · ${escapeHtml(obj.pathName)}</div>
                <div class="fg-egg-snip">${escapeHtml(snippet)}</div>
                <div class="fg-egg-card-acts">
                  <div style="display:flex;gap:6px;align-items:center;">
                    ${eggIsRefOnlyPath(obj.pathName)
                      ? `<span class="fg-egg-subtle-btn" style="cursor:default !important;opacity:.75;">仅参考</span>`
                      : `<button type="button" class="fg-egg-subtle-btn ${isPicked ? 'is-picked' : ''} fg-egg-pick-btn" data-eid="${escapeHtml(obj.id)}">${isPicked ? '已选' : '选用'}</button>`}
                    <button type="button" class="fg-egg-subtle-btn fg-egg-detail-btn" data-eid="${escapeHtml(obj.id)}">详情 / 预览</button>
                  </div>
                  <button type="button" class="fg-egg-subtle-btn fg-egg-ban-btn" data-eid="${escapeHtml(obj.id)}" title="屏蔽此条">屏蔽</button>
                </div>
              </div>`;
          }).join('') : '<div style="grid-column:1/-1;text-align:center;font-size:12px;opacity:.7;padding:18px 0;">当前分类或搜索条件下暂无条目</div>'}
        </div>

        <div class="fg-egg-pager">
          <button type="button" class="fg-btn" id="fg_egg_prev_page" ${eggViewPage <= 1 ? 'disabled' : ''} style="padding:4px 10px;font-size:12px;">上一页</button>
          <span>第 ${eggViewPage} / ${totalPages} 页 · ${escapeHtml(currentViewAuthor)}</span>
          <button type="button" class="fg-btn" id="fg_egg_next_page" ${eggViewPage >= totalPages ? 'disabled' : ''} style="padding:4px 10px;font-size:12px;">下一页</button>
        </div>
        </div>
      </div>` : ''}

      ${(() => {
        const allBlockedPaths = [];
        for (const mf of packList) {
          const bps = eggCfg.packBlockedPaths[mf.packId] || [];
          for (const bp of bps) {
            if (!eggIsRefOnlyPath(bp)) allBlockedPaths.push({ packId: mf.packId, packName: mf.name, path: bp });
          }
        }
        const bIds = Array.isArray(eggCfg.blockedEntryIds) ? eggCfg.blockedEntryIds : [];
        const bMeta = eggCfg.blockedEntryMeta || {};
        return `
        <details class="fg-egg-card">
          <summary style="cursor:pointer;font-weight:700;font-size:13px;">屏蔽管理与引导语（已屏蔽 ${allBlockedPaths.length} 个分类 · ${bIds.length} 条彩蛋）</summary>
          <div style="margin-top:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
              <span style="font-size:11.5px;font-weight:700;color:var(--fg-text,#18101c);">已屏蔽的单条彩蛋（${bIds.length} 条）</span>
              ${bIds.length ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_unban_all_entries">全部恢复单条</button>` : ''}
            </div>
            ${bIds.length ? `<div style="max-height:140px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;margin-bottom:8px;">${bIds.map((eid) => {
              const info = bMeta[eid] || { title: eid, path: '' };
              return `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 8px;border-radius:8px;background:var(--fg-card-soft);border:1px solid var(--fg-border);font-size:11px;">
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><b>${escapeHtml(info.title || eid)}</b>${info.path ? ` <span style="opacity:.68;">(${escapeHtml(info.path)})</span>` : ''}</span>
                <button type="button" class="fg-egg-subtle-btn fg-egg-unban-entry" data-eid="${escapeHtml(eid)}" style="flex:0 0 auto;">恢复</button>
              </div>`;
            }).join('')}</div>` : '<div style="font-size:11px;opacity:.68;margin-bottom:8px;">暂无单独屏蔽的彩蛋（点击卡片或详情里的 🚫 即可屏蔽）。</div>'}

            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
              <span style="font-size:11.5px;font-weight:700;color:var(--fg-text,#18101c);">已屏蔽/仅浏览不发的分类（${allBlockedPaths.length} 个）</span>
              ${allBlockedPaths.length ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_unban_all_paths">全部恢复分类</button>` : ''}
            </div>
            ${allBlockedPaths.length ? `<div style="max-height:140px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;margin-bottom:10px;">${allBlockedPaths.map((bp) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 8px;border-radius:8px;background:var(--fg-card-soft);border:1px solid var(--fg-border);font-size:11px;">
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(bp.path)}</span>
                <button type="button" class="fg-egg-subtle-btn fg-egg-unban-path" data-pid="${escapeHtml(bp.packId)}" data-path="${escapeHtml(bp.path)}" style="flex:0 0 auto;">恢复抽取</button>
              </div>`).join('')}</div>` : '<div style="font-size:11px;opacity:.68;margin-bottom:10px;">当前所有分类均参与随机抽取。</div>'}

            <div style="font-size:11.5px;font-weight:700;color:var(--fg-text,#18101c);margin-bottom:4px;">✏️ 写入绿灯的「使用说明」引导语（可自定义）</div>
            <textarea id="fg_egg_guide_input" class="fg-egg-input" rows="3" style="resize:vertical;line-height:1.45;">${escapeHtml(eggCfg.guidePrompt || DEFAULT_EGG_GUIDE)}</textarea>
            <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:6px;">
              <button type="button" class="fg-egg-subtle-btn" id="fg_egg_guide_reset">恢复默认</button>
              <button type="button" class="fg-egg-subtle-btn is-picked" id="fg_egg_guide_save">💾 保存并刷新绿灯</button>
            </div>
          </div>
        </details>`;
      })()}

      <details class="fg-egg-card" ${!activeMf ? 'open' : ''}>
        <summary style="cursor:pointer;font-weight:700;font-size:13px;">彩蛋独立导入与管理（${packList.length} 个包 · 与主图鉴彻底隔离）</summary>
        <div class="fg-egg-row" style="margin-top:8px;">
          <label for="fg_egg_file_input" class="fg-btn" id="fg_egg_import_btn" style="flex:1;text-align:center;cursor:pointer;">本地导入 .docx / .json / .zip</label>
        </div>
        <div class="fg-egg-row">
          <input id="fg_egg_cloud_url" type="text" class="fg-egg-input" value="${escapeHtml(eggCfg.cloudManifestUrl || '')}" placeholder="独立云端清单 URL (https://.../egg_manifest.json)"/>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;width:100%;">
            <button type="button" class="fg-btn green" id="fg_egg_sync_all_btn" style="grid-column:1/-1;width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="一次性拉取云端仓库全部彩蛋包（含所长N5/梦神/韩网纯内容/构图风格）及 12.3 万中文词典与 16 大类词库">⚡ 一键全拉所有彩蛋包 + 12.3万词典</button>
            <button type="button" class="fg-btn sec" id="fg_egg_cloud_pull" style="min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">更新上方单包</button>
            <button type="button" class="fg-btn sec" id="fg_egg_cloud_index_btn" style="min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">查云端总目录</button>
          </div>
          ${Array.isArray(eggCloudIndexPacks) && eggCloudIndexPacks.length ? (() => {
            const localById = new Map();
            const localByName = new Map();
            for (const mf of packList) {
              if (mf && mf.packId) localById.set(String(mf.packId).toLowerCase(), mf);
              if (mf && mf.name) localByName.set(String(mf.name).trim(), mf);
            }
            const findLocalMatch = (ip) => {
              const pid = String(ip.packId || ip.id || '').toLowerCase();
              if (pid && localById.has(pid)) return localById.get(pid);
              const urlMatch = String(ip.manifestUrl || '').match(/packs\/([^/]+)\//i);
              if (urlMatch && localById.has(urlMatch[1].toLowerCase())) return localById.get(urlMatch[1].toLowerCase());
              const nm = String(ip.name || '').trim();
              if (nm && localByName.has(nm)) return localByName.get(nm);
              for (const mf of packList) {
                if (mf && mf.name && nm && (mf.name.includes(nm.slice(0, 8)) || nm.includes(mf.name.slice(0, 8)))) return mf;
              }
              return null;
            };
            let pulledCnt = 0;
            const rowsHtml = eggCloudIndexPacks.map((ip) => {
              const matched = findLocalMatch(ip);
              if (matched) pulledCnt++;
              return `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 0;border-top:1px dashed var(--fg-border,#e2e8f0);">
                  <div style="min-width:0;flex:1;display:flex;flex-direction:column;gap:2px;">
                    <div style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--fg-text);">${escapeHtml(ip.name)}</div>
                    <div style="font-size:10.5px;color:var(--fg-muted);display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                      ${matched
                        ? `<span style="padding:1px 6px;border-radius:999px;background:var(--fg-green-bg,#ecfdf5);border:1px solid var(--fg-green-bd,#a7f3d0);color:var(--fg-green-tx,#047857);font-weight:700;">✓ 已拉取 (${matched.count || ip.count || 0}条)</span>`
                        : `<span style="padding:1px 6px;border-radius:999px;background:var(--fg-pin-bg,#fff0f7);border:1px solid var(--fg-pin-bd,#fbcfe8);color:var(--fg-pin-tx,#be185d);font-weight:700;">○ 未拉取${ip.count ? ` (${ip.count}条)` : ''}</span>`}
                      ${ip.version ? `<span>${escapeHtml(ip.version)}</span>` : ''}
                    </div>
                  </div>
                  <button type="button" class="fg-egg-subtle-btn ${matched ? '' : 'is-picked'} fg-egg-idx-pull" data-murl="${escapeHtml(ip.manifestUrl)}" style="flex:0 0 auto;white-space:nowrap;">${matched ? '↻ 重拉' : '⬇ 拉取'}</button>
                </div>`;
            }).join('');
            const missingCnt = eggCloudIndexPacks.length - pulledCnt;
            return `
              <div style="width:100%;display:flex;flex-direction:column;gap:3px;margin-top:4px;padding:8px 10px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);font-size:11.5px;">
                <div style="font-weight:700;color:var(--fg-text);display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                  <span>📚 云端可用彩蛋包（已拉 ${pulledCnt} / ${eggCloudIndexPacks.length}）</span>
                  <span style="font-size:10.5px;color:${missingCnt > 0 ? 'var(--fg-pin-tx,#be185d)' : 'var(--fg-green-tx,#047857)'};">${missingCnt > 0 ? `还缺 ${missingCnt} 个未拉` : '✓ 全部已同步'}</span>
                </div>
                ${rowsHtml}
              </div>`;
          })() : ''}
        </div>
        <div class="fg-egg-row" style="justify-content:space-between;gap:8px;">
          <button type="button" class="fg-btn sec" id="fg_egg_purify_all" style="flex:1;padding:6px 10px;font-size:12px;">词库体检净化已导包</button>
          <button type="button" class="fg-btn sec" id="fg_egg_clear_all" style="padding:6px 12px;font-size:12px;color:#dc2626 !important;border-color:rgba(220,38,38,.4) !important;">🗑️ 清空彩蛋库</button>
        </div>
        <div id="fg_egg_status" style="font-size:12px;opacity:.85;margin-top:4px;">${idbWarn ? escapeHtml(idbWarn) : ''}</div>
        ${packList.length ? `<div style="margin-top:8px;">${packList.map((mf) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 0;border-top:1px dashed var(--fg-border,#f1d5e1);font-size:12px;">
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
              <input type="checkbox" class="fg-egg-pack-toggle" data-pid="${escapeHtml(mf.packId)}" ${eggCfg.packEnabled[mf.packId] !== false ? 'checked' : ''}/>
              <span>${escapeHtml(mf.name)} (${mf.count}条)</span>
            </label>
            <button type="button" class="fg-btn fg-egg-del-pack" data-pid="${escapeHtml(mf.packId)}" style="padding:2px 8px;font-size:11px;">删</button>
          </div>`).join('')}</div>` : ''}
      </details>
      ${(() => {
        if (!eggExpandedCardId || !activeMf) return '';
        const foundRow = pageRows.find((r) => String(r[0]) === String(eggExpandedCardId));
        if (!foundRow) return '';
        const dObj = eggRowToObj(activeMf, foundRow);
        if (typeof tagZhGetStatus === 'function' && !tagZhGetStatus().ready && !tagZhGetStatus().loading) {
          tagZhEnsureLoaded(false).then(() => {
            if (activeTab === 'eggs' && String(eggExpandedCardId) === String(dObj.id)) renderEggTab();
          });
        }
        const zhMainPills = (typeof tagZhRenderPillsHtml === 'function') ? tagZhRenderPillsHtml(dObj.tags || '', 48) : '';
        const zhCharPills = (typeof tagZhRenderPillsHtml === 'function' && Array.isArray(dObj.charSlots))
          ? dObj.charSlots.map((c, i) => `<div style="margin-top:4px;"><span style="font-size:10.5px;font-weight:700;color:var(--fg-muted,#7a5c72);">char${i + 1}：</span><div class="fg-egg-tags">${tagZhRenderPillsHtml(c, 36)}</div></div>`).join('')
          : '';
        return `
          <div class="fg-egg-detail-mask" id="fg_egg_detail_mask">
            <div class="fg-egg-detail-sheet" id="fg_egg_detail_sheet">
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
                <div>
                  <div style="font-size:14px;font-weight:700;color:var(--fg-text,#18101c);">${escapeHtml(dObj.title)}</div>
                  <div style="font-size:11px;color:var(--fg-muted,#7a5c72);margin-top:2px;">原作者：<b>${escapeHtml(dObj.authors)}</b> ｜ ${escapeHtml(dObj.pathName)} ｜ 来源：<a href="https://novelai.quicktagcloud.com/" target="_blank" rel="noopener noreferrer" style="color:var(--fg-brand,#ff2e88);">法典图鉴</a></div>
                </div>
                <div style="display:flex;gap:5px;flex-shrink:0;">
                  ${dObj.thumbUrl ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_detail_zoom" data-zoom-url="${escapeHtml(dObj.thumbUrl)}" data-zoom-title="${escapeHtml(dObj.title)}">🔍 看大图</button>` : ''}
                  <button type="button" class="fg-egg-subtle-btn" id="fg_egg_detail_close">✕ 关闭</button>
                </div>
              </div>
              ${dObj.note ? `<div class="fg-egg-note">📝 <b>法典备注 / 参数</b>：${escapeHtml(dObj.note)}</div>` : ''}
              ${(zhMainPills || zhCharPills) ? `
                <div style="font-size:11.5px;font-weight:700;color:var(--fg-text,#18101c);">🈶 中文释义参考（仅界面阅读，绝不发送给生图或绿灯）</div>
                <div class="fg-egg-tags" style="margin-top:0;">${zhMainPills}</div>
                ${zhCharPills}
              ` : ''}
              <div style="font-size:11.5px;font-weight:700;color:var(--fg-text,#18101c);">📝 原始英文提示词（实际可用）</div>
              <div class="fg-egg-detail-pre">${escapeHtml(dObj.tags)}${dObj.charSlots && dObj.charSlots.length ? '\n' + dObj.charSlots.map((c, i) => `char${i+1}: ${c}`).join('\n') : ''}${dObj.negative ? '\nUC: ' + dObj.negative : ''}</div>
              <div style="font-size:11.5px;font-weight:700;color:var(--fg-text,#18101c);">📤 选中后实际注入【同人图鉴_动态绿灯】的完整发送内容</div>
              <div class="fg-egg-payload-box" style="margin-top:0;">${escapeHtml(buildEggWorldbookContent(dObj))}</div>
              <div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap;margin-top:2px;">
                <button type="button" class="fg-egg-subtle-btn is-danger fg-egg-ban-btn" data-eid="${escapeHtml(dObj.id)}">🚫 屏蔽此条</button>
                <button type="button" class="fg-egg-subtle-btn" id="fg_egg_detail_copy">📋 复制英文</button>
                <button type="button" class="fg-egg-subtle-btn is-picked" id="fg_egg_detail_to_moyutai">🐟 送去摸鱼台</button>
                ${eggIsRefOnlyPath(dObj.pathName)
                  ? `<span class="fg-egg-subtle-btn" style="cursor:default !important;opacity:.78;">🔒 仅参考（不发给AI）</span>`
                  : `<button type="button" class="fg-egg-subtle-btn is-picked fg-egg-pick-btn" data-eid="${escapeHtml(dObj.id)}">📌 设为下次生图彩蛋</button>`}
              </div>
            </div>
          </div>`;
      })()}
    `;

    // ---- Bind Events ----
    pane.querySelector('#fg_egg_enabled')?.addEventListener('change', async (ev) => {
      eggCfg.enabled = ev.target.checked; saveEggCfg();
      if (eggCfg.enabled) { startEggImageObserver(); if (!eggActiveCurrent) eggActiveCurrent = await eggRollOne(); }
      else stopEggImageObserver();
      try { await runSync(true, eggCfg.enabled ? '开启彩蛋注入' : '关闭彩蛋注入'); } catch {}
      renderEggTab();
    });
    pane.querySelector('#fg_egg_auto_rot')?.addEventListener('change', (ev) => { eggCfg.autoRotateOnImage = ev.target.checked; saveEggCfg(); });
    pane.querySelector('#fg_egg_match_cnt')?.addEventListener('change', (ev) => { eggCfg.matchCharCountMods = ev.target.checked; saveEggCfg(); renderEggTab(); });
    pane.querySelector('#fg_egg_show_img')?.addEventListener('change', (ev) => { eggCfg.showPreviews = ev.target.checked; saveEggCfg(); renderEggTab(); });
    pane.querySelector('#fg_egg_blur')?.addEventListener('change', (ev) => { eggCfg.blurByDefault = ev.target.checked; saveEggCfg(); renderEggTab(); });
    pane.querySelector('#fg_egg_only_new')?.addEventListener('change', (ev) => { eggCfg.onlyNew = ev.target.checked; eggClearAllBags(); saveEggCfg(); });
    pane.querySelector('#fg_egg_content_slider')?.addEventListener('input', (ev) => {
      eggCfg.contentChance = Number(ev.target.value) || 0;
      const lbl = pane.querySelector('#fg_egg_content_pct');
      if (lbl) lbl.textContent = `${eggCfg.contentChance}%`;
      saveEggCfg();
    });
    pane.querySelector('#fg_egg_use_codex_outfit')?.addEventListener('change', (ev) => {
      eggCfg.useCodexOutfits = ev.target.checked; saveEggCfg(); renderEggTab();
    });
    pane.querySelector('#fg_egg_use_atlas_outfit')?.addEventListener('change', (ev) => {
      eggCfg.useAtlasOutfits = ev.target.checked; saveEggCfg(); renderEggTab();
    });
    pane.querySelector('#fg_egg_ratio_slider')?.addEventListener('input', (ev) => {
      eggCfg.outfitCodexPct = Number(ev.target.value) || 0;
      const lbl = pane.querySelector('#fg_egg_ratio_lbl');
      if (lbl) lbl.textContent = `法典${eggCfg.outfitCodexPct}% / 图鉴${100 - eggCfg.outfitCodexPct}%`;
      saveEggCfg();
    });
    pane.querySelector('#fg_egg_outfit_slider')?.addEventListener('input', (ev) => {
      eggCfg.outfitChance = Number(ev.target.value) || 0;
      const lbl = pane.querySelector('#fg_egg_outfit_pct');
      if (lbl) lbl.textContent = `${eggCfg.outfitChance}%`;
      saveEggCfg();
    });
    pane.querySelector('#fg_egg_persona_slider')?.addEventListener('input', (ev) => {
      eggCfg.personaChance = Number(ev.target.value) || 0;
      const lbl = pane.querySelector('#fg_egg_persona_pct');
      if (lbl) lbl.textContent = `${eggCfg.personaChance}%`;
      saveEggCfg();
    });

    pane.querySelector('#fg_egg_roll_now')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      if (btn && btn.disabled) return;
      if (btn) btn.disabled = true;
      try {
        eggActiveCurrent = await eggRollOne('手动换一条');
        eggActiveBundle = eggActiveCurrent ? [eggActiveCurrent] : [];
        if (!eggActiveCurrent && typeof showToast === 'function') showToast('暂无可抽取的彩蛋（请检查是否全部被屏蔽或未导入）', true);
        if (eggCfg.enabled && eggActiveCurrent) { try { await runSync(true, '手动换一条彩蛋'); } catch {} }
      } catch (err) {
        if (typeof showToast === 'function') showToast(`换一条失败：${err && err.message ? err.message : err}`, true);
      } finally {
        if (btn) btn.disabled = false;
      }
      renderEggTab();
    });
    pane.querySelector('#fg_egg_lock_btn')?.addEventListener('click', () => { eggLocked = !eggLocked; renderEggTab(); });
    pane.querySelector('#fg_egg_payload_toggle')?.addEventListener('click', () => { eggShowPayloadPreview = !eggShowPayloadPreview; renderEggTab(); });
    pane.querySelector('#fg_egg_history_toggle')?.addEventListener('click', () => { eggShowHistoryPanel = !eggShowHistoryPanel; renderEggTab(); });
    pane.querySelector('#fg_egg_history_clear')?.addEventListener('click', () => {
      eggClearSendHistory();
      try { if (topWin.toastr) topWin.toastr.info('已清空彩蛋发送历史'); } catch {}
      renderEggTab();
    });
    pane.querySelectorAll('.fg-egg-hist-exp').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.hidx);
        eggHistoryExpandedIdx = (eggHistoryExpandedIdx === idx) ? -1 : idx;
        renderEggTab();
      });
    });
    pane.querySelectorAll('.fg-egg-hist-copy').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.hidx);
        const h = eggSendHistory[idx];
        if (!h || !h.payload) return;
        try {
          await navigator.clipboard.writeText(h.payload);
          if (topWin.toastr) topWin.toastr.success(`已复制第 #${idx + 1} 条彩蛋发送原文`);
        } catch {}
      });
    });
    pane.querySelectorAll('.fg-egg-hist-reuse').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.hidx);
        const h = eggSendHistory[idx];
        if (!h || !h.snapshot) return;
        eggActiveCurrent = { ...h.snapshot, rotateSource: `复用历史 #${idx + 1}` };
        eggActiveBundle = [eggActiveCurrent];
        if (eggCfg.enabled) { try { await runSync(true, `复用历史彩蛋`); } catch {} }
        try { if (topWin.toastr) topWin.toastr.success(`已重新装载彩蛋：${eggActiveCurrent.title}`); } catch {}
        renderEggTab();
      });
    });
    pane.querySelector('#fg_egg_detail_zoom')?.addEventListener('click', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const btn = ev.currentTarget;
      const zUrl = btn?.getAttribute('data-zoom-url') || '';
      const zTitle = btn?.getAttribute('data-zoom-title') || '彩蛋例图';
      if (zUrl && typeof moyutaiOpenLightbox === 'function') moyutaiOpenLightbox(zUrl, zTitle);
    });
    pane.querySelector('#fg_egg_detail_close')?.addEventListener('click', () => { eggExpandedCardId = ''; renderEggTab(); });
    pane.querySelector('#fg_egg_detail_mask')?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'fg_egg_detail_mask') { eggExpandedCardId = ''; renderEggTab(); } });
    pane.querySelector('#fg_egg_detail_copy')?.addEventListener('click', async () => {
      const foundRow = pageRows.find((r) => String(r[0]) === String(eggExpandedCardId));
      if (!foundRow || !activeMf) return;
      const dObj = eggRowToObj(activeMf, foundRow);
      try { await navigator.clipboard.writeText(dObj.tags || ''); if (topWin.toastr) topWin.toastr.success('已复制词条原文'); } catch {}
    });
    pane.querySelector('#fg_egg_detail_to_moyutai')?.addEventListener('click', () => {
      const foundRow = pageRows.find((r) => String(r[0]) === String(eggExpandedCardId));
      if (!foundRow || !activeMf || typeof moyutaiReceiveEggEntry !== 'function') return;
      eggExpandedCardId = '';
      moyutaiReceiveEggEntry(eggRowToObj(activeMf, foundRow));
    });
    pane.querySelector('#fg_egg_sync_all_btn')?.addEventListener('click', async () => {
      if (typeof moyutaiSyncAllCloudPacksAndDict === 'function') {
        await moyutaiSyncAllCloudPacksAndDict();
        renderEggTab();
      }
    });

    const setEggsSheet = (open) => {
      const sb = pane.querySelector('#fg_eggs_sidebar');
      const bd = pane.querySelector('#fg_eggs_sheet_backdrop');
      if (sb) sb.classList.toggle('sheet-open', Boolean(open));
      if (bd) bd.classList.toggle('sheet-open', Boolean(open));
    };
    pane.querySelector('#fg_egg_cat_sheet_btn')?.addEventListener('click', () => {
      const sb = pane.querySelector('#fg_eggs_sidebar');
      setEggsSheet(!(sb && sb.classList.contains('sheet-open')));
    });
    pane.querySelector('#fg_eggs_sheet_close')?.addEventListener('click', () => setEggsSheet(false));
    pane.querySelector('#fg_eggs_sheet_backdrop')?.addEventListener('click', () => setEggsSheet(false));

    pane.querySelector('#fg_egg_pack_sel')?.addEventListener('change', (ev) => {
      eggViewPackId = ev.target.value; eggViewL1 = '__ALL__'; eggViewL2 = '__ALL__'; eggViewPath = '__ALL__'; eggViewSearch = ''; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab();
    });
    pane.querySelector('#fg_egg_tree_toggle')?.addEventListener('click', () => { eggViewTreeOpen = !eggViewTreeOpen; renderEggTab(); });
    pane.querySelectorAll('.fg-egg-cat-chip').forEach((btn) => {
      btn.addEventListener('click', () => { eggViewL1 = btn.dataset.l1; eggViewL2 = '__ALL__'; eggViewPath = '__ALL__'; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab(); });
    });
    pane.querySelectorAll('[data-l2]').forEach((btn) => {
      btn.addEventListener('click', () => { eggViewL2 = btn.dataset.l2; eggViewPath = '__ALL__'; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab(); });
    });
    pane.querySelectorAll('[data-l3]').forEach((btn) => {
      btn.addEventListener('click', () => { eggViewPath = btn.dataset.l3; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab(); });
    });
    const scopeBtn = pane.querySelector('#fg_egg_scope_block_btn');
    if (scopeBtn) {
      scopeBtn.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        if (!activeMf) return;
        let ps = [];
        try { ps = JSON.parse(decodeURIComponent(scopeBtn.getAttribute('data-paths') || '%5B%5D')); } catch {}
        if (!ps.length) return;
        const set = new Set(eggCfg.packBlockedPaths[activeMf.packId] || []);
        const allBlk = ps.every((p) => set.has(p));
        for (const p of ps) { if (allBlk) set.delete(p); else set.add(p); }
        eggCfg.packBlockedPaths[activeMf.packId] = Array.from(set);
        eggClearAllBags(); saveEggCfg(); renderEggTab();
      });
    }
    pane.querySelectorAll('[data-browse-path]').forEach((el) => {
      el.addEventListener('click', () => { eggViewPath = el.dataset.browsePath; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab(); });
    });
    pane.querySelector('#fg_egg_l1_toggle')?.addEventListener('click', () => {
      if (!activeMf || !l1Map.has(eggViewL1)) return;
      const set = new Set(eggCfg.packBlockedPaths[activeMf.packId] || []);
      const ps = l1Map.get(eggViewL1).paths.map((x) => x.path);
      const allOn = ps.every((p) => !set.has(p));
      for (const p of ps) { if (allOn) set.add(p); else set.delete(p); }
      eggCfg.packBlockedPaths[activeMf.packId] = Array.from(set);
      eggClearAllBags(); saveEggCfg(); renderEggTab();
    });
    pane.querySelectorAll('.fg-egg-l2-toggle').forEach((el) => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const k = el.dataset.gkey;
        if (eggOpenL2Groups.has(k)) eggOpenL2Groups.delete(k); else eggOpenL2Groups.add(k);
        renderEggTab();
      });
    });
    pane.querySelectorAll('.fg-egg-l2-chk').forEach((chk) => {
      chk.addEventListener('change', () => {
        const pid = chk.dataset.pid;
        let ps = [];
        try { ps = JSON.parse(chk.dataset.paths || '[]'); } catch {}
        const set = new Set(eggCfg.packBlockedPaths[pid] || []);
        for (const pName of ps) { if (chk.checked) set.delete(pName); else set.add(pName); }
        eggCfg.packBlockedPaths[pid] = Array.from(set);
        eggClearAllBags(); saveEggCfg(); renderEggTab();
      });
    });
    pane.querySelectorAll('.fg-egg-path-chk').forEach((chk) => {
      chk.addEventListener('change', () => {
        const pid = chk.dataset.pid, pName = chk.dataset.path;
        const set = new Set(eggCfg.packBlockedPaths[pid] || []);
        if (chk.checked) set.delete(pName); else set.add(pName);
        eggCfg.packBlockedPaths[pid] = Array.from(set);
        eggClearAllBags(); saveEggCfg(); renderEggTab();
      });
    });

    const searchEl = pane.querySelector('#fg_egg_search');
    if (searchEl) {
      let stTimer = null;
      searchEl.addEventListener('input', () => {
        clearTimeout(stTimer);
        stTimer = setTimeout(() => { eggViewSearch = searchEl.value; eggViewPage = 1; renderEggTab(); }, 220);
      });
    }
    pane.querySelector('#fg_egg_prev_page')?.addEventListener('click', () => { if (eggViewPage > 1) { eggViewPage--; eggExpandedCardId = ''; renderEggTab(); } });
    pane.querySelector('#fg_egg_next_page')?.addEventListener('click', () => { if (eggViewPage < totalPages) { eggViewPage++; eggExpandedCardId = ''; renderEggTab(); } });

    // 单图独立点击：已打码点任意位置先解锁；已解锁时点右上角按钮重打码，点图片本体直开顶层无遮挡高清大图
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
        if (img && img.src && typeof moyutaiOpenLightbox === 'function') {
          moyutaiOpenLightbox(img.src, img.alt || '彩蛋例图');
        }
      });
    });

    // 展开/收起单张卡片词条抽屉
    pane.querySelectorAll('.fg-egg-detail-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const eid = btn.dataset.eid;
        eggExpandedCardId = (String(eggExpandedCardId) === String(eid)) ? '' : eid;
        renderEggTab();
      });
    });

    // 卡片「选用」与「屏蔽」
    pane.querySelectorAll('.fg-egg-pick-btn').forEach((btn) => {
      btn.addEventListener('click', async (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const eid = btn.dataset.eid;
        const found = pageRows.find((r) => String(r[0]) === String(eid));
        if (!found || !activeMf) return;
        if (eggIsRefOnlyPath((activeMf.paths || [])[found[2]] || '')) return;
        eggActiveCurrent = eggRowToObj(activeMf, found);
        eggActiveBundle = eggActiveCurrent ? [eggActiveCurrent] : [];
        eggLocked = true;
        if (eggCfg.enabled) { try { await runSync(true, '指定彩蛋'); } catch {} }
        renderEggTab();
      });
    });
    pane.querySelectorAll('.fg-egg-ban-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const eid = btn.dataset.eid;
        const set = new Set(eggCfg.blockedEntryIds || []);
        set.add(eid);
        eggCfg.blockedEntryIds = Array.from(set);
        const found = pageRows.find((r) => String(r[0]) === String(eid));
        if (found && activeMf) {
          if (!eggCfg.blockedEntryMeta || typeof eggCfg.blockedEntryMeta !== 'object') eggCfg.blockedEntryMeta = {};
          eggCfg.blockedEntryMeta[eid] = { title: String(found[1] || eid), path: (activeMf.paths && activeMf.paths[found[2]]) || '' };
        }
        if (String(eggExpandedCardId) === String(eid)) eggExpandedCardId = '';
        eggClearAllBags(); saveEggCfg();
        if (eggActiveCurrent && String(eggActiveCurrent.id) === String(eid)) {
          eggActiveCurrent = await eggRollOne('屏蔽后补抽');
          if (eggCfg.enabled) { try { await runSync(true, '屏蔽后补抽彩蛋'); } catch {} }
        }
        renderEggTab();
      });
    });
    pane.querySelectorAll('.fg-egg-unban-entry').forEach((btn) => {
      btn.addEventListener('click', () => {
        const eid = btn.dataset.eid;
        eggCfg.blockedEntryIds = (eggCfg.blockedEntryIds || []).filter((x) => String(x) !== String(eid));
        if (eggCfg.blockedEntryMeta) delete eggCfg.blockedEntryMeta[eid];
        eggClearAllBags(); saveEggCfg(); renderEggTab();
      });
    });
    pane.querySelector('#fg_egg_unban_all_entries')?.addEventListener('click', () => {
      eggCfg.blockedEntryIds = [];
      eggCfg.blockedEntryMeta = {};
      eggClearAllBags(); saveEggCfg(); renderEggTab();
    });
    pane.querySelectorAll('.fg-egg-unban-path').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.pid, pName = btn.dataset.path;
        eggCfg.packBlockedPaths[pid] = (eggCfg.packBlockedPaths[pid] || []).filter((x) => x !== pName);
        eggClearAllBags(); saveEggCfg(); renderEggTab();
      });
    });
    pane.querySelector('#fg_egg_unban_all_paths')?.addEventListener('click', () => {
      for (const pid of Object.keys(eggCfg.packBlockedPaths || {})) {
        eggCfg.packBlockedPaths[pid] = (eggCfg.packBlockedPaths[pid] || []).filter((p) => eggIsRefOnlyPath(p));
      }
      eggClearAllBags(); saveEggCfg(); renderEggTab();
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

    // 导入、云端拉取、体检净化、删包、清库
    const fInput = pane.querySelector('#fg_egg_file_input');
    const stEl = pane.querySelector('#fg_egg_status');
    const topStEl = pane.querySelector('#fg_egg_top_status');
    const setEggStatus = (msg) => {
      eggLastStatusMsg = String(msg || '');
      if (stEl) stEl.textContent = eggLastStatusMsg;
      if (topStEl) {
        topStEl.textContent = eggLastStatusMsg;
        topStEl.style.display = eggLastStatusMsg ? 'block' : 'none';
      }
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
      } finally {
        try { fInput.value = ''; } catch {}
      }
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
        eggCloudUpdateInfo = null;
        eggCfg.lastCloudCheckAt = Date.now();
        saveEggCfg();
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
      } catch (err) {
        setEggStatus(`❌ 读取云端目录失败：${err && err.message ? err.message : err}`);
      }
    });
    pane.querySelectorAll('.fg-egg-idx-pull').forEach((btn) => {
      btn.addEventListener('click', () => runCloudSync(btn.getAttribute('data-murl') || ''));
    });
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
      try { if (topWin.toastr && typeof topWin.toastr.success === 'function') topWin.toastr.success('已彻底清空全部彩蛋包与旧缓存'); } catch {}
      await renderEggTab();
      const stAfter = topDoc.getElementById('fg_egg_status');
      if (stAfter) stAfter.textContent = '✅ 已彻底清空全部彩蛋库与历史残留，可重新导入干净分片包。';
    };
    pane.querySelector('#fg_egg_clear_all')?.addEventListener('click', handleClearAllEggs);
    pane.querySelector('#fg_egg_clear_top')?.addEventListener('click', handleClearAllEggs);
    pane.querySelector('#fg_egg_del_cur_pack')?.addEventListener('click', async () => {
      if (!activeMf) return;
      await eggIdbDeletePack(activeMf.packId);
      try { await runSync(true, '删除当前彩蛋包'); } catch {}
      await renderEggTab();
    });
    pane.querySelectorAll('.fg-egg-pack-toggle').forEach((chk) => {
      chk.addEventListener('change', () => { eggCfg.packEnabled[chk.dataset.pid] = chk.checked; eggClearAllBags(); saveEggCfg(); });
    });
    pane.querySelectorAll('.fg-egg-del-pack').forEach((btn) => {
      btn.addEventListener('click', async () => { await eggIdbDeletePack(btn.dataset.pid); renderEggTab(); });
    });
    } catch (fatalErr) {
      const msg = fatalErr && fatalErr.message ? fatalErr.message : String(fatalErr);
      pane.innerHTML = `
        <div class="fg-egg-card" style="border-color:rgba(220,38,38,.4);background:rgba(220,38,38,.08);">
          <div style="font-size:13px;font-weight:700;color:#dc2626;margin-bottom:6px;">⚠️ 彩蛋页渲染遇到异常（已拦截防白屏）</div>
          <div style="font-size:11.5px;color:var(--fg-text,#18101c);word-break:break-all;margin-bottom:10px;">${escapeHtml(msg)}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="fg-egg-subtle-btn" id="fg_egg_fatal_retry">🔄 重试加载</button>
            <button type="button" class="fg-egg-subtle-btn is-danger" id="fg_egg_fatal_reset">🗑️ 重置彩蛋库并恢复</button>
          </div>
        </div>`;
      pane.querySelector('#fg_egg_fatal_retry')?.addEventListener('click', () => { eggDbPromise = null; eggManifestsCache = null; renderEggTab(); });
      pane.querySelector('#fg_egg_fatal_reset')?.addEventListener('click', async () => { await eggIdbClearAll(); renderEggTab(); });
    }
  }
