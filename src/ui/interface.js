  // 通用 UI。沿用原生按钮与回调，手机和桌面共享一个页签状态、同一份输入。
  const ATLAS_LINE_ART = {
    back: 'M15 5l-7 7 7 7',
    arrow: 'M9 5l7 7-7 7',
    moon: 'M20 14a9 9 0 0 1-10-11 9.3 9.3 0 1 0 10 11Z',
    sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
    scan: 'M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3m0 8v3q0 2-2 2h-3M8 21H5q-2 0-2-2v-3M2 12h20',
    wand: 'm3 18 12-12 3 3L6 21ZM11 10l3 3M6 3v5M3.5 5.5h5M18 14v6m-3-3h6M20 2v3m-1.5-1.5h3',
    undo: 'm8 4-5 5 5 5M3 9h12a5.5 5.5 0 1 1 0 11h-3',
    shirt:'M8 3 2 6l2 5 3-1v11h10V10l3 1 2-5-6-3a4 4 0 0 1-8 0Z',
    search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5.5 5.5',
    pulse:'M2 12h4l3-9 5 18 3-9h5',
    pin:'m15 3 6 6-3 1-5 5v4L5 11h4l5-5ZM9 15l-6 6',
    stop:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM6 6l12 12',
    more:'M4 11h1v1H4ZM11.5 11h1v1h-1ZM19 11h1v1h-1Z',
    check:'M4 12l5 5L20 6',
    book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
    link:'M9 15l6-6m-5-2 3-3a5 5 0 1 1 7 7l-3 3m-3 3-3 3a5 5 0 1 1-7-7l3-3',
    refresh:'M21 5v6h-6M3 19v-6h6M4 8a9 9 0 0 1 16 1M4 15a9 9 0 0 0 16 1',
  };
  function atlasIcon(name) {
    return `<svg class="fg-ui-ico fg-i-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${ATLAS_LINE_ART[name]}"/></svg>`;
  }

  function bindBottomSheetSwipeDismiss(panelEl, onDismiss, scrollSel = '') {
    if (!panelEl || typeof onDismiss !== 'function') return;
    let startY = 0;
    let startX = 0;
    let startAt = 0;
    let tracking = false;
    let dragging = false;
    const canDragFrom = (target) => {
      if ((topWin.innerWidth || 900) > 899) return false;
      if (target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]')) return false;
      if (scrollSel) {
        const sc = panelEl.querySelector(scrollSel);
        if (sc && sc.contains(target) && sc.scrollTop > 2) return false;
      } else if (panelEl.scrollTop > 2) {
        return false;
      }
      return true;
    };
    panelEl.addEventListener('touchstart', (e) => {
      const t = e.touches && e.touches[0];
      if (!t || !canDragFrom(e.target)) { tracking = false; return; }
      startY = t.clientY;
      startX = t.clientX;
      startAt = Date.now();
      tracking = true;
      dragging = false;
    }, { passive: true });
    panelEl.addEventListener('touchmove', (e) => {
      if (!tracking) return;
      const t = e.touches && e.touches[0];
      if (!t) return;
      const dy = t.clientY - startY;
      const dx = t.clientX - startX;
      if (!dragging) {
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) { tracking = false; return; }
        if (dy > 10) {
          dragging = true;
          panelEl.style.transition = 'none';
        }
      }
      if (dragging && dy > 0) {
        panelEl.style.transform = `translateY(${Math.round(dy)}px)`;
      }
    }, { passive: true });
    const endTouch = (e) => {
      if (!tracking) return;
      tracking = false;
      if (!dragging) return;
      dragging = false;
      const t = (e.changedTouches && e.changedTouches[0]) || null;
      const dy = t ? (t.clientY - startY) : 0;
      const elapsed = Math.max(1, Date.now() - startAt);
      const velocity = dy / elapsed;
      panelEl.style.transition = '';
      panelEl.style.transform = '';
      if (dy >= 72 || (dy >= 38 && velocity > 0.45)) {
        onDismiss();
      }
    };
    panelEl.addEventListener('touchend', endTouch, { passive: true });
    panelEl.addEventListener('touchcancel', () => {
      tracking = false;
      dragging = false;
      panelEl.style.transition = '';
      panelEl.style.transform = '';
    }, { passive: true });
  }

  function setupAtlasNavigation(modal) {
    const tabs = modal.querySelector('.fg-tabs');
    const body = modal.querySelector('.fg-body');
    const all = Array.from(tabs.querySelectorAll('.fg-tab'));
    const isExtra = key => ['eggs', 'settings', 'guide', 'baibai'].includes(key);
    const go = key => all.find(el => el.dataset.tab === key)?.click();
    let studioReturn = 'status';
    const offsets = new Map();
    modal.querySelector('#fg_mobile_search').addEventListener('click', () => modal.querySelector('#fg_cmd_jump').click());
    DelegatedRouter.bind(modal, 'click', [['[data-swatch]', (option) => {
      const select = modal.querySelector('#fg_skin_sel');
      select.value = option.dataset.swatch;
      select.dispatchEvent(new topWin.Event('change'));
    }]]);
    const more = topDoc.createElement('button');
    more.type = 'button';
    more.id = 'fg_nav_more';
    more.setAttribute('aria-haspopup', 'dialog');
    more.setAttribute('aria-controls', 'fg_nav_sheet');
    more.innerHTML = atlasIcon('more') + '<span>更多</span>';
    tabs.appendChild(more);
    const sheet = topDoc.createElement('dialog');
    sheet.id = 'fg_nav_sheet';
    sheet.setAttribute('aria-label', '更多功能');
    sheet.innerHTML = '<div class="fg-row"><strong>更多功能</strong><button type="button" class="fg-ui-button">关闭</button></div><div class="fg-menu-grid"></div>';
    modal.appendChild(sheet);
    const dismiss = () => {
      OverlayStack.remove('nav-sheet');
      if (sheet.open && typeof sheet.close === 'function') sheet.close();
      else sheet.removeAttribute('open');
      more.setAttribute('aria-expanded', 'false');
    };
    sheet.addEventListener('close', () => { OverlayStack.remove('nav-sheet'); more.setAttribute('aria-expanded', 'false'); });
    sheet.querySelector('button').addEventListener('click', dismiss);
    bindBottomSheetSwipeDismiss(sheet, dismiss);
    modal.addEventListener('focusin', () => { setTimeout(syncViewportBox, 40); });
    modal.addEventListener('focusout', () => { setTimeout(syncViewportBox, 80); });
    sheet.addEventListener('click', e => {
      if (e.target !== sheet) return;
      const r = sheet.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dismiss();
    });
    more.addEventListener('click', () => {
      const grid = sheet.querySelector('.fg-menu-grid');
      grid.replaceChildren();
      const choices = all.filter(el => isExtra(el.dataset.tab) && el.style.display !== 'none');
      for (const target of choices) {
        const button = topDoc.createElement('button');
        button.type = 'button';
        button.className = 'fg-ui-button';
        button.dataset.section = target.dataset.tab;
        button.classList.toggle('fg-has-update', target.classList.contains('fg-has-update'));
        const image = target.querySelector('svg')?.cloneNode(true);
        if (image) button.appendChild(image);
        button.append(target.textContent.trim());
        if (target.classList.contains('active')) button.setAttribute('aria-current', 'page');
        button.addEventListener('click', () => { dismiss(); target.click(); });
        grid.appendChild(button);
      }
      if (typeof sheet.showModal === 'function') sheet.showModal();
      else sheet.setAttribute('open', '');
      more.setAttribute('aria-expanded', 'true');
      OverlayStack.push('nav-sheet', dismiss, () => Boolean(sheet.open || (typeof sheet.getAttribute === 'function' && sheet.getAttribute('open') !== null)));
    });
    modal.querySelector('#fg_studio_back').addEventListener('click', () => go(studioReturn));
    modal.querySelector('#fg_daynight').addEventListener('click', () => {
      cfg.theme = cfg.theme === 'dark' ? 'light' : 'dark';
      saveCfg();
      updatePanelUI(true);
    });
    function switchPage(prev, next) {
      if (prev !== next) {
        if (next === 'moyutai') studioReturn = prev;
        offsets.set(prev, body.scrollTop);
        // 切页和渲染均在当前事件内完成，避免下一次点击时才还原滚动位置。
        Promise.resolve().then(() => {
          if (activeTab === next) body.scrollTop = offsets.get(next) || 0;
        });
      }
      more.classList.toggle('active', isExtra(next));
      for (const el of all) {
        if (el.dataset.tab === next) el.setAttribute('aria-current', 'page');
        else el.removeAttribute('aria-current');
      }
    }
    switchPage(activeTab, activeTab);
    return { switchPage };
  }

  function updateAtlasAppearance(modal) {
    const skin = getSkinObj(cfg.skin);
    modal.setAttribute('data-skin', skin.id);
    modal.classList.toggle('dark', cfg.theme === 'dark');
    const night = modal.querySelector('#fg_daynight');
    night.title = cfg.theme === 'dark' ? '切到浅色' : '切到深色';
    night.setAttribute('aria-label', night.title);
    for (const option of modal.querySelectorAll('[data-swatch]')) option.setAttribute('aria-pressed',String(option.dataset.swatch === skin.id));
    const power = modal.querySelector('#fg_power_quick');
    power.textContent = cfg.enabled ? '运行中' : '已暂停';
    power.classList.toggle('paused', !cfg.enabled);
    power.setAttribute('aria-pressed', String(cfg.enabled));
    power.setAttribute('aria-label',cfg.enabled?'运行中，暂停扫描':'已暂停，恢复扫描');
  }

  function renderAtlasDiagnostics(modal) {
    const setLine = (id, icon, label, msg) => {
      const el = modal.querySelector(id);
      const value = topDoc.createElement('span');
      value.textContent = msg || '尚未同步';
      el.innerHTML = atlasIcon(icon) + `<b>${label}</b>`;
      el.appendChild(value);
    };
    setLine('#fg_diag_wb', 'book', '世界书', lastDiag.worldbookStatus);
    setLine('#fg_diag_chatu8', 'link', '智绘姬', lastDiag.chatu8Status);
    modal.querySelector('#fg_diag_time').textContent = lastDiag.time ? `${lastDiag.time} · ${lastDiag.costMs} ms` : '';
    const meta = modal.querySelector('#fg_diag_meta');
    meta.textContent = lastDiag.time
      ? [lastDiag.trigger, formatFloorLabel(lastDiag.floorIds), `${lastDiag.msgCount} 条`, lastDiag.rawLen===lastDiag.cleanLen?`${lastDiag.cleanLen} 字`:`${lastDiag.rawLen} → ${lastDiag.cleanLen} 字`,
        lastDiag.skippedGreeting && !lastDiag.msgCount && '跳过开场白', lastDiag.skippedNoChange && '无变化'].filter(Boolean).join(' · ')
      : '尚未扫描';
    const preview = modal.querySelector('#fg_diag_preview');
    // 保留原文，不把聊天内容作为 HTML 解析。
    preview.textContent = lastDiag.preview?.replace(/^\[第\d+楼[^\]]*\]\s*/,'') || (cfg.enabled ? '收到回复或点击「扫描」后，在这里查看清洗后的正文。' : '已暂停自动扫描。');
  }

  function renderAtlasCastButton(button, item, selected) {
    const name = cleanDisplayCharName(item.name);
    const tag = recordWorkTag[item.idx] || item.wtag;
    const work = workByTag.get(tag)?.cnLabel || item.volName || tag || '';
    const detail = work;
    const badge = item.pinned ? atlasIcon('pin') + '手动' : '<i></i>自动';
    button.innerHTML = `<span class="fg-cast-identity"><strong>${escapeHtml(name)}</strong><small>${escapeHtml(detail)}</small></span>
      <span class="fg-cast-origin">${badge}</span>${activeBatchMode ? '<span class="fg-cast-check">' + (selected ? atlasIcon('check') : '') + '</span>' : atlasIcon('arrow')}`;
    if (activeBatchMode) button.setAttribute('aria-pressed', String(!!selected));
    else button.setAttribute('aria-controls', 'fg_active_detail');
  }
