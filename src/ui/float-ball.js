  // ==================== 魔棒菜单、三态悬浮球拖拽与弹窗视口管理 (ui/float-ball.js) ====================
  function mountExtensionsMenuItem() {
    const menu = topDoc.getElementById('extensionsMenu');
    if (!menu || topDoc.getElementById(MENU_ITEM_ID)) return;
    const item = topDoc.createElement('div');
    item.id = MENU_ITEM_ID;
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.style.cursor = 'pointer';
    if (isNativeBuild) item.textContent = '🎨 同人图鉴';
    else item.innerHTML = `<i class="fa-solid fa-book-open" style="color:#16a34a;"></i><span>同人图鉴 · 绿灯联动</span>`;
    item.addEventListener('click', () => toggleModal(), getLifecycleOpts());
    menu.appendChild(item);
  }

  function setupFloatDrag(btn) {
    let startY = 0;
    let startPct = cfg.floatTopPct;
    let dragging = false;
    let moved = false;
    let activePointerId = null;
    let suppressClickUntil = 0;
    btn.style.touchAction = 'none';

    const onStart = (clientY) => {
      startY = clientY;
      startPct = cfg.floatTopPct;
      dragging = true;
      moved = false;
    };
    const onMove = (clientY) => {
      if (!dragging) return;
      const dy = clientY - startY;
      if (Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      const vh = Math.max(240, topWin.innerHeight || 700);
      cfg.floatTopPct = clampInt(startPct + (dy / vh) * 100, 12, 88, 74);
      btn.style.top = `${cfg.floatTopPct}%`;
    };
    const onEnd = () => {
      if (!dragging) return;
      dragging = false;
      if (moved) {
        suppressClickUntil = Date.now() + 260;
        saveCfg();
      }
    };

    if (typeof topWin.PointerEvent === 'function' || typeof PointerEvent === 'function') {
      btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        activePointerId = e.pointerId;
        try { if (typeof btn.setPointerCapture === 'function') btn.setPointerCapture(e.pointerId); } catch {}
        onStart(e.clientY);
      });
      btn.addEventListener('pointermove', (e) => {
        if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
        onMove(e.clientY);
      });
      const finishPointer = (e) => {
        if (activePointerId !== null && e.pointerId !== activePointerId) return;
        try { if (typeof btn.releasePointerCapture === 'function') btn.releasePointerCapture(e.pointerId); } catch {}
        activePointerId = null;
        onEnd();
      };
      btn.addEventListener('pointerup', finishPointer);
      btn.addEventListener('pointercancel', finishPointer);
    } else {
      btn.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches[0]) onStart(e.touches[0].clientY);
      }, { passive: true });
      btn.addEventListener('touchmove', (e) => {
        if (e.touches && e.touches[0]) onMove(e.touches[0].clientY);
      }, { passive: true });
      btn.addEventListener('touchend', onEnd);
      btn.addEventListener('touchcancel', onEnd);
    }

    btn.addEventListener('click', (e) => {
      if (moved || Date.now() < suppressClickUntil) {
        e.preventDefault();
        moved = false;
        return;
      }
      toggleModal();
    });
  }

  function purgeStaleDOM() {
    for (const id of [
      FLOAT_ID,
      TOAST_ID,
      BACKDROP_ID,
      STYLE_ID,
      MENU_ITEM_ID,
      'fg_moyutai_lightbox',
      'fg_danbooru_confirm_mask',
      'fg-moyutai-styles-v590',
      'fg-chatu8-bilingual-style-v570',
      'fg_c8_full_reply_bar',
      'fg_c8_full_reply_modal',
      'fg_egg_extra_css',
      'fg_chatu8_bi_host',
      'fg_bound_album_mask',
      'fg_folio_host_style_v1',
      'fg_folio_album_style_v1',
    ]) {
      const el = topDoc.getElementById(id);
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }
  }

  function getMountRoot() {
    return topDoc.documentElement || topDoc.body;
  }

  function syncViewportBox() {
    const bd = topDoc.getElementById(BACKDROP_ID);
    const md = topDoc.getElementById(MODAL_ID);
    if (!bd || !md) return;
    const vv = topWin.visualViewport;
    const vh = Math.max(320, Math.floor((vv && vv.height) ? vv.height : (topWin.innerHeight || 700)));
    const vw = Math.floor((vv && vv.width) ? vv.width : (topWin.innerWidth || 900));
    const offsetTop = (vv && typeof vv.offsetTop === 'number') ? Math.max(0, Math.floor(vv.offsetTop)) : 0;
    bd.style.setProperty('top', `${offsetTop}px`, 'important');
    bd.style.setProperty('height', `${vh}px`, 'important');
    md.style.setProperty('--fg-vh', `${vh}px`);
    if (typeof applyModalFontScale === 'function') applyModalFontScale(md);
    md.style.maxHeight = vw <= 899 ? '' : `${Math.max(280, vh - 44)}px`;
    const fullH = topWin.innerHeight || vh;
    const actEl = topDoc.activeElement;
    const isTextFocus = Boolean(
      actEl &&
      typeof md.contains === 'function' &&
      md.contains(actEl) &&
      (actEl.tagName === 'TEXTAREA' || (actEl.tagName === 'INPUT' && !/^(?:checkbox|radio|button|submit|file|range|color)$/i.test(actEl.type || 'text')))
    );
    const kbOpen = vw <= 899 && isTextFocus && ((fullH - vh >= 100) || vh <= 480);
    md.classList.toggle('fg-kb-open', kbOpen);
  }

  let vpResizeHandler = null;

  function toggleModal() {
    const bd = topDoc.getElementById(BACKDROP_ID);
    if (!bd) return;
    if (bd.classList.contains('open')) closeModal();
    else {
      if (typeof CastingMatch !== 'undefined' && CastingMatch.pauseHydration) CastingMatch.pauseHydration(1200);
      if (typeof DirectorProfiles !== 'undefined' && DirectorProfiles.flushPresetDirty) DirectorProfiles.flushPresetDirty();
      syncViewportBox();
      updatePanelUI(true);
      const modal = topDoc.getElementById(MODAL_ID);
      const target = cfg.rememberLastTab ? cfg.lastActiveTab : 'status';
      const tab = Array.from(modal.querySelectorAll('.fg-tab')).find(el => el.dataset.tab === target && el.style.display !== 'none');
      if (activeTab !== (tab?.dataset.tab || 'status')) {
        (tab || modal.querySelector('.fg-tab[data-tab="status"]'))?.click();
      } else if (activeTab === 'director' || activeTab === 'status') renderDirectorTab();
      else if (activeTab === 'works') { renderWorkChips(); renderCharList(); }
      else if (activeTab === 'eggs') { renderEggTab(); }
      else if (activeTab === 'moyutai') { moyutaiArmGenerateGuard(600); }
      bd.classList.add('open');
      OverlayStack.push('atlas-modal', closeModal, () => Boolean(topDoc.getElementById(BACKDROP_ID)?.classList.contains('open')));
      const fb = topDoc.getElementById(FLOAT_ID);
      if (fb) fb.classList.add('fg-hidden-by-modal');
      checkScriptRelease();
      setTimeout(syncViewportBox, 60);
    }
  }

  function closeModal() {
    OverlayStack.remove('atlas-modal');
    if (typeof flushDirectorPending === 'function') flushDirectorPending();
    closeDirectorHelp();
    if (searchHaystackBuilt) { searchHaystack = []; searchHaystackBuilt = false; }
    outfitHaystack = [];
    charFoldCacheKey = ''; charFoldCacheGroups = null;
    if (taxonomyCompileCache.size > 2) taxonomyCompileCache.clear();
    if (contentCache.size > 300) {
      let dropN = contentCache.size - 300;
      for (const k of contentCache.keys()) { contentCache.delete(k); if (--dropN <= 0) break; }
    }
    if (typeof outfitContentCache !== 'undefined' && outfitContentCache && outfitContentCache.size > 300) {
      let dropN = outfitContentCache.size - 300;
      for (const k of outfitContentCache.keys()) { outfitContentCache.delete(k); if (--dropN <= 0) break; }
    }
    const bd = topDoc.getElementById(BACKDROP_ID);
    if (bd) bd.classList.remove('open');
    const fb = topDoc.getElementById(FLOAT_ID);
    if (fb) fb.classList.remove('fg-hidden-by-modal');
    // 面板关闭后主动回收长列表 DOM 节点，防止应用久开后内存与排版节点累积
    const modal = topDoc.getElementById(MODAL_ID);
    if (typeof clearEggShardCache === 'function') clearEggShardCache();
    if (modal) {
      modal.classList.remove('fg-kb-open');
      const cList = modal.querySelector('#fg_char_list');
      if (cList) cList.innerHTML = '';
      const wChips = modal.querySelector('#fg_work_chips');
      if (wChips) wChips.innerHTML = '';
    }
  }

