  // ==================== 三页真掀页手札 (<folio_note>) 渲染引擎与极简图文绑定相册 (integrations/chatu8-folio.js) ====================
  const Chatu8FolioRuntime = (() => {
    const FOLIO_HOST_CSS = __INJECTED_FOLIO_HOST_CSS__;
    const FOLIO_CARD_CSS = __INJECTED_FOLIO_CARD_CSS__;
    const FOLIO_ALBUM_CSS = __INJECTED_FOLIO_ALBUM_CSS__;
    const HOST_STYLE_ID = 'fg_folio_host_style_v1';
    const ALBUM_STYLE_ID = 'fg_folio_album_style_v1';
    const ALBUM_MASK_ID = 'fg_bound_album_mask';
    const DECO_SKINS = new Set(['sakura', 'lavender', 'velvet']);
    const SKIN_META = [
      { id: 'note', label: '棉麻手账', kicker: 'SECRET FOLIO', stampL: '', stampR: '' },
      { id: 'wax', label: '西幻火漆', kicker: 'ARCANE FOLIO', stampL: '', stampR: '' },
      { id: 'talisman', label: '古风线装', kicker: '', stampL: '', stampR: '' },
      { id: 'classified', label: '悬疑卷宗', kicker: 'FIELD DOSSIER', stampL: '', stampR: '' },
      { id: 'sakura', label: '🍓辣妹粉', kicker: '♥ PURIKURA DECODEN ♥', stampL: '<i>♥ 200% CUTE!</i>', stampR: 'DECO' },
      { id: 'lavender', label: '💿电光紫', kicker: '✦ CYBER CHROME CCD ✦', stampL: '<span>● REC · FLASH</span>', stampR: 'CCD' },
      { id: 'velvet', label: '🥀福利丝绒', kicker: '❦ PRIVATE VELVET ❦', stampL: '<i>❦ Private Edition</i>', stampR: 'NOIR' },
    ];
    const SKIN_MAP = new Map(SKIN_META.map(s => [s.id, s]));

    const styledHostDocs = new Set();
    const boundFolios = new WeakMap(); // container -> { cardId, boundSrc, hostEl, imgEl, mesId }

    function escHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function formatFolioInlineMarkup(rawText) {
      let safe = escHtml(rawText);
      safe = safe.replace(/\*\*(.+?)\*\*/g, '<span class="zhj-folio-hl">$1</span>');
      safe = safe.replace(/~~(.+?)~~/g, '<span class="zhj-ink-redact" role="button" tabindex="0" title="点击揭开隐藏文字"><b>$1</b></span>');
      return safe;
    }

    function ensureHostStyle(doc, includeCardFallback = false) {
      if (!doc || !doc.head) return;
      if (styledHostDocs.has(doc) && doc.getElementById?.(HOST_STYLE_ID)) return;
      let st = doc.getElementById?.(HOST_STYLE_ID);
      if (!st) {
        st = doc.createElement('style');
        st.id = HOST_STYLE_ID;
        st.textContent = includeCardFallback ? (FOLIO_HOST_CSS + '\n' + FOLIO_CARD_CSS) : FOLIO_HOST_CSS;
        doc.head.appendChild(st);
      }
      styledHostDocs.add(doc);
    }

    function ensureAlbumStyle(doc) {
      if (!doc || !doc.head || doc.getElementById?.(ALBUM_STYLE_ID)) return;
      const st = doc.createElement('style');
      st.id = ALBUM_STYLE_ID;
      st.textContent = FOLIO_ALBUM_CSS;
      doc.head.appendChild(st);
    }

    function buildFolioCardElement(doc, imgSrc, sizeStr, folioData, opts = {}) {
      const host = doc.createElement('div');
      host.className = 'fg-folio-host';
      host.classList?.add('fg-folio-host');
      if (opts.cardId) host.dataset.cardId = opts.cardId;

      const stopEv = (e) => { e.stopPropagation(); };
      for (const ev of ['click', 'dblclick', 'mousedown', 'touchstart', 'contextmenu']) {
        host.addEventListener(ev, stopEv, ev === 'touchstart' ? { passive: true } : false);
      }

      let root = host;
      if (typeof host.attachShadow === 'function') {
        root = host.attachShadow({ mode: 'open' });
        const st = doc.createElement('style');
        st.textContent = FOLIO_CARD_CSS;
        root.appendChild(st);
      } else {
        ensureHostStyle(doc, true);
      }

      let curSkin = SKIN_MAP.has(opts.skinOverride) ? opts.skinOverride : (SKIN_MAP.has(folioData.skin) ? folioData.skin : 'note');
      let curTime = opts.timeOverride != null && opts.timeOverride !== '' ? String(opts.timeOverride) : String(folioData.time || '');
      let isLandscape = opts.orient ? (opts.orient === 'landscape') : (Chatu8SnsProtocol.parseOrientFromSize(sizeStr) === 'landscape');
      let page = 1;
      let savedRecId = '';

      const wrap = doc.createElement('div');
      wrap.className = 'zhj-folio-wrap';

      function syncWrapClasses() {
        const isDeco = DECO_SKINS.has(curSkin);
        wrap.className = `zhj-folio-wrap skin-${curSkin}${isDeco ? ' is-deco' : ''}${isLandscape ? ' is-landscape' : ''}`;
      }

      function renderInner() {
        const meta = SKIN_MAP.get(curSkin) || SKIN_META[0];
        const isDeco = DECO_SKINS.has(curSkin);
        syncWrapClasses();
        const timeText = curTime.trim();
        const codeHtml = folioData.code ? `<span class="cov-code">${escHtml(folioData.code)}</span>` : '<span></span>';
        const timeHtml = `<span class="cov-time" data-editable-time="1" title="点击修改情境时间"${timeText ? '' : ' hidden'}>${escHtml(timeText)}</span>`;
        const stampBadge = folioData.stamp ? `<span class="cov-emblem">${escHtml(folioData.stamp)}</span>` : '';

        const coverHtml = isDeco
          ? `<div class="print">
              <div class="view cover">
                <div class="cov-top">${codeHtml}${timeHtml}</div>
                <div class="cov-mid">
                  <div class="cov-kicker">${meta.kicker}</div>
                  <h3 class="cov-title">${escHtml(folioData.title)}</h3>
                  ${folioData.author ? `<div class="cov-author">${escHtml(folioData.author)}</div>` : ''}
                </div>
                <div class="cov-hint">轻点右侧掀开 ▸</div>
              </div>
              <div class="deco-stamp">${meta.stampL}<span>${escHtml(timeText || meta.stampR)}</span></div>
            </div>`
          : `<div class="cov-classic">
              <div class="cov-frame"></div>
              <div class="cov-top">${codeHtml}${timeHtml}</div>
              <div class="cov-mid">
                ${meta.kicker ? `<div class="cov-kicker">${meta.kicker}</div>` : ''}
                <h3 class="cov-title">${escHtml(folioData.title)}</h3>
                <div class="cov-rule"></div>
                ${folioData.author ? `<div class="cov-author">${escHtml(folioData.author)}</div>` : ''}
              </div>
              <div class="cov-foot"><span class="cov-hint">轻点右侧掀开 ▸</span>${stampBadge}</div>
            </div>`;

        const artHtml = isDeco
          ? `<div class="print">
              <div class="view" style="overflow:hidden;"><img class="art-img-full" src="${escHtml(imgSrc)}" alt="${escHtml(folioData.title)}"/></div>
              <div class="deco-stamp">${meta.stampL}<span>◂ 封面 / 手记 ▸</span></div>
            </div>`
          : `<img class="art-img-full" src="${escHtml(imgSrc)}" alt="${escHtml(folioData.title)}"/><span class="art-pill">◂ 封面 · 手记 ▸</span>`;

        const upperHtml = (folioData.upperParas || []).map(p => `<p>${formatFolioInlineMarkup(p)}</p>`).join('');
        const lowerHtml = (folioData.lowerParas || []).map(p => `<p>${formatFolioInlineMarkup(p)}</p>`).join('');
        const essayHtml = `
          <div class="essay-head"><span>${escHtml(folioData.code || 'FOLIO')}</span><span class="cov-time" data-editable-time="1" title="点击修改情境时间"${timeText ? '' : ' hidden'}>${escHtml(timeText)} ✎</span></div>
          ${upperHtml ? `<div class="essay-leaf essay-upper"><div class="essay-sub">${escHtml(folioData.upperSub)}</div>${upperHtml}</div>` : ''}
          ${lowerHtml ? `<div class="essay-leaf essay-lower"><div class="essay-sub">${escHtml(folioData.lowerSub)}</div>${lowerHtml}</div>` : ''}
          ${(folioData.ps || folioData.stamp) ? `<div class="essay-foot"><div class="essay-ps">${escHtml(folioData.ps)}</div>${folioData.stamp ? `<div class="essay-stamp">${escHtml(folioData.stamp)}</div>` : ''}</div>` : ''}`;

        const pageLabels = ['1/3 封面', '2/3 原画', '3/3 手记'];
        wrap.innerHTML = `
          <div class="zhj-folio-cradle">
            <div class="zhj-folio-stage">
              <img class="zhj-folio-sizer" src="${escHtml(imgSrc)}" alt="" aria-hidden="true"/>
              <div class="zhj-folio-sheet zhj-sheet-cover${page >= 2 ? ' is-turned' : ''}">${coverHtml}</div>
              <div class="zhj-folio-sheet zhj-sheet-art${page >= 3 ? ' is-turned' : ''}">${artHtml}</div>
              <div class="zhj-folio-sheet zhj-sheet-essay">${essayHtml}</div>
            </div>
          </div>
          <div class="fg-folio-bar">
            <div class="fg-folio-dots">
              ${[1, 2, 3].map(n => `<button type="button" class="fg-folio-dot${page === n ? ' on' : ''}" data-folio-page="${n}" aria-label="第${n}页"></button>`).join('')}
              <span class="fg-folio-pg-lbl">${pageLabels[page - 1]}</span>
            </div>
            <div class="fg-folio-acts">
              ${opts.onOpenOriginal ? '<button type="button" class="fg-folio-btn" data-folio-act="orig" title="调用原图预览">🔍原图</button>' : ''}
              <button type="button" class="fg-folio-btn" data-folio-act="skin">🎨换肤</button>
              ${!opts.inAlbum ? `<button type="button" class="fg-folio-btn${savedRecId ? ' is-saved' : ''}" data-folio-act="save">${savedRecId ? '★已藏' : '⭐收藏'}</button><button type="button" class="fg-folio-btn" data-folio-act="album">📖相册</button>` : ''}
            </div>
            <div class="fg-skin-pop" hidden>
              ${SKIN_META.map(s => `<button type="button" class="fg-skin-chip${curSkin === s.id ? ' on' : ''}" data-folio-skin="${s.id}">${s.label}</button>`).join('')}
            </div>
          </div>`;

        bindEvents();
      }

      function setPage(next) {
        page = next < 1 ? 1 : (next > 3 ? 1 : next);
        const cov = wrap.querySelector('.zhj-sheet-cover');
        const art = wrap.querySelector('.zhj-sheet-art');
        if (cov) cov.classList.toggle('is-turned', page >= 2);
        if (art) art.classList.toggle('is-turned', page >= 3);
        const dots = wrap.querySelectorAll('.fg-folio-dot');
        dots.forEach((d, idx) => d.classList.toggle('on', idx + 1 === page));
        const lbl = wrap.querySelector('.fg-folio-pg-lbl');
        if (lbl) lbl.textContent = ['1/3 封面', '2/3 原画', '3/3 手记'][page - 1];
      }

      function bindEvents() {
        const sizer = wrap.querySelector('.zhj-folio-sizer');
        if (sizer) {
          const syncOrientFromSizer = () => {
            if (!sizer.naturalWidth || !sizer.naturalHeight) return;
            const nextLand = sizer.naturalWidth > sizer.naturalHeight;
            if (nextLand !== isLandscape) {
              isLandscape = nextLand;
              syncWrapClasses();
              if (typeof opts.onOrientDetected === 'function') opts.onOrientDetected(nextLand ? 'landscape' : 'portrait');
            }
          };
          if (sizer.complete && sizer.naturalWidth) syncOrientFromSizer();
          else sizer.addEventListener('load', syncOrientFromSizer, { once: true });
        }
        const stage = wrap.querySelector('.zhj-folio-stage');
        if (stage) {
          let downX = 0, downY = 0, downValid = false;
          stage.addEventListener('pointerdown', (e) => {
            if (e.target?.closest?.('.zhj-ink-redact, [data-editable-time]')) { downValid = false; return; }
            downValid = true;
            downX = e.clientX || 0;
            downY = e.clientY || 0;
          });
          stage.addEventListener('pointerup', (e) => {
            if (!downValid) return;
            downValid = false;
            if (e.target?.closest?.('.zhj-ink-redact, [data-editable-time]')) return;
            const dx = (e.clientX || 0) - downX;
            const dy = (e.clientY || 0) - downY;
            if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.35) {
              setPage(dx < 0 ? (page < 3 ? page + 1 : 1) : Math.max(1, page - 1));
              return;
            }
            if (Math.abs(dx) < 14 && Math.abs(dy) < 14) {
              const rect = stage.getBoundingClientRect?.();
              const relX = rect && rect.width ? ((e.clientX || 0) - rect.left) / rect.width : 0.6;
              if (relX < 0.30) setPage(Math.max(1, page - 1));
              else setPage(page < 3 ? page + 1 : 1);
            }
          });
        }

        wrap.querySelectorAll('.zhj-ink-redact').forEach((el) => {
          const toggle = (e) => {
            e.stopPropagation();
            el.classList.toggle('revealed');
          };
          el.addEventListener('click', toggle);
          el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(e); } });
        });

        wrap.querySelectorAll('[data-editable-time]').forEach((el) => {
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof topWin?.prompt !== 'function') return;
            const edited = topWin.prompt('修改情境时间（留空或填 - 将隐藏右上角时间）：', curTime);
            if (edited === null) return;
            const clean = edited.trim() === '-' ? '' : edited.trim().slice(0, 60);
            curTime = clean;
            if (typeof opts.onTimeChange === 'function') opts.onTimeChange(clean);
            renderInner();
          });
        });

        wrap.querySelectorAll('[data-folio-page]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            setPage(Number(btn.dataset.folioPage) || 1);
          });
        });

        const skinPop = wrap.querySelector('.fg-skin-pop');
        wrap.querySelector('[data-folio-act="skin"]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          if (skinPop) skinPop.hidden = !skinPop.hidden;
        });
        wrap.querySelectorAll('[data-folio-skin]').forEach((chip) => {
          chip.addEventListener('click', (e) => {
            e.stopPropagation();
            const next = chip.dataset.folioSkin;
            if (!SKIN_MAP.has(next)) return;
            curSkin = next;
            if (typeof opts.onSkinChange === 'function') opts.onSkinChange(next);
            renderInner();
          });
        });

        wrap.querySelector('[data-folio-act="orig"]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof opts.onOpenOriginal === 'function') opts.onOpenOriginal();
        });

        wrap.querySelector('[data-folio-act="album"]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          openBoundAlbumModal();
        });

        const saveBtn = wrap.querySelector('[data-folio-act="save"]');
        if (saveBtn && typeof Chatu8BoundVault !== 'undefined') {
          saveBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (savedRecId) {
              await Chatu8BoundVault.removeCard(savedRecId);
              savedRecId = '';
              saveBtn.classList.remove('is-saved');
              saveBtn.textContent = '⭐收藏';
              if (typeof showToast === 'function') showToast('已从图文相册移除');
            } else {
              const ctx = stAdapter.getContext();
              const rawXml = Chatu8SnsProtocol.serializeFolioNoteToXml(folioData, { skinOverride: curSkin, timeOverride: curTime });
              const saved = await Chatu8BoundVault.saveCard({
                characterId: ctx?.characterId ?? '',
                carrierType: 'folio',
                imgUrl: imgSrc,
                size: sizeStr || '832x1216',
                title: folioData.title || '秘藏手札',
                rawFrontendXml: rawXml,
                skinOverride: curSkin,
                timeOverride: curTime || null,
              });
              if (saved) {
                savedRecId = saved.id;
                saveBtn.classList.add('is-saved');
                saveBtn.textContent = '★已藏';
                if (typeof showToast === 'function') showToast('⭐ 已收藏至图文绑定相册');
              }
            }
          });
        }
      }

      renderInner();
      root.appendChild(wrap);

      if (!opts.inAlbum && typeof Chatu8BoundVault !== 'undefined' && imgSrc) {
        Chatu8BoundVault.findByUrl(imgSrc, 'folio').then((hit) => {
          if (!hit || !host.isConnected) return;
          savedRecId = hit.id;
          const btn = wrap.querySelector('[data-folio-act="save"]');
          if (btn) { btn.classList.add('is-saved'); btn.textContent = '★已藏'; }
        }).catch(() => {});
      }

      return host;
    }

    function mountFolioOnContainer(img, container, card, ctx, mesId) {
      if (!img || !container || !card || !card.folio) return false;
      const doc = container.ownerDocument || topDoc;
      ensureHostStyle(doc);

      const imgSrc = img.currentSrc || img.src || '';
      const existing = boundFolios.get(container);
      if (existing && existing.cardId === card.id && existing.hostEl?.isConnected && existing.hostEl.parentNode === container) {
        if (existing.boundSrc === imgSrc && existing.imgEl === img) return true;
      }

      const stale = container.querySelectorAll?.('.fg-folio-host, .fg-sns-thread') || [];
      for (const n of stale) n.remove();

      const orient = (img.naturalWidth && img.naturalHeight)
        ? (img.naturalWidth > img.naturalHeight ? 'landscape' : 'portrait')
        : Chatu8SnsProtocol.parseOrientFromSize(card.size);
      container.classList.add('fg-folio-bound');
      container.setAttribute('data-orient', orient);

      const collapseWrap = container.closest?.('.st-chatu8-collapse-wrapper');
      if (collapseWrap) collapseWrap.classList.add('fg-sns-collapse');

      const hostEl = buildFolioCardElement(doc, imgSrc, card.size, card.folio, {
        cardId: card.id,
        orient,
        skinOverride: card.skinOverride || '',
        timeOverride: card.timeOverride || '',
        onOrientDetected(nextOrient) {
          container.setAttribute('data-orient', nextOrient);
        },
        onSkinChange(nextSkin) {
          card.skinOverride = nextSkin;
          if (ctx && mesId >= 0) Chatu8SnsStore.updateMessageCardFolioMeta(ctx, mesId, card.id, { skinOverride: nextSkin });
        },
        onTimeChange(nextTime) {
          card.timeOverride = nextTime;
          if (ctx && mesId >= 0) Chatu8SnsStore.updateMessageCardFolioMeta(ctx, mesId, card.id, { timeOverride: nextTime });
        },
        onOpenOriginal() {
          try { img.click(); } catch {}
        },
      });
      container.appendChild(hostEl);
      boundFolios.set(container, { cardId: card.id, boundSrc: imgSrc, hostEl, imgEl: img, mesId });
      return true;
    }

    function unmountAllFolios(docs) {
      for (const doc of new Set([...(docs || []), ...styledHostDocs])) {
        try {
          for (const h of (doc.querySelectorAll?.('.fg-folio-host') || [])) h.remove();
          for (const c of (doc.querySelectorAll?.('.fg-folio-bound') || [])) {
            c.classList.remove('fg-folio-bound');
            c.removeAttribute('data-orient');
          }
          doc.getElementById?.(HOST_STYLE_ID)?.remove?.();
        } catch {}
      }
      styledHostDocs.clear();
    }

    // ==================== 极简图文绑定相册弹窗 ====================
    function closeBoundAlbumModal() {
      OverlayStack.remove('bound-album');
      const m = topDoc?.getElementById?.(ALBUM_MASK_ID);
      if (m) m.remove();
    }

    async function openBoundAlbumModal() {
      if (!topDoc) return;
      ensureAlbumStyle(topDoc);
      closeBoundAlbumModal();

      const ctx = stAdapter.getContext();
      const curCharId = String(ctx?.characterId ?? '');
      let scope = curCharId ? 'char' : 'all';
      let filterType = 'all'; // 'all' | 'folio' | 'sns'
      let readNative = Chatu8BoundVault.getReadNativeAlbum();
      let viewing = null;

      const mask = topDoc.createElement('div');
      mask.id = ALBUM_MASK_ID;
      mask.setAttribute('data-tt-mobile-surface', 'fullscreen-window');
      mask.addEventListener('click', (e) => { if (e.target === mask) closeBoundAlbumModal(); });

      const dialog = topDoc.createElement('div');
      dialog.className = 'fg-album-dialog';
      mask.appendChild(dialog);
      (typeof getOverlayMountRoot === 'function' ? getOverlayMountRoot() : (topDoc.documentElement || topDoc.body)).appendChild(mask);
      OverlayStack.push('bound-album', closeBoundAlbumModal, () => Boolean(topDoc.getElementById(ALBUM_MASK_ID)));

      async function renderAlbum() {
        const saved = await Chatu8BoundVault.listCards({ characterId: scope === 'char' ? curCharId : '' });
        let items = saved.slice();
        if (filterType !== 'all') items = items.filter(x => x.carrierType === filterType);
        if (readNative && filterType === 'all') {
          const urls = new Set(saved.map(x => x.imgUrl));
          items = items.concat(Chatu8BoundVault.collectNativeChatu8AlbumItems(urls));
        }

        dialog.innerHTML = `
          <div class="fg-album-hd">
            <strong>📖 图文绑定相册（${saved.length} 条收藏）</strong>
            <button type="button" class="fg-album-btn" id="fg_album_close">关闭 ×</button>
          </div>
          <div class="fg-album-bar">
            <div class="fg-album-pills">
              ${curCharId ? `<button type="button" class="fg-album-btn${scope === 'char' ? ' on' : ''}" data-al-scope="char">当前角色</button>` : ''}
              <button type="button" class="fg-album-btn${scope === 'all' ? ' on' : ''}" data-al-scope="all">全部收藏</button>
              <button type="button" class="fg-album-btn${filterType === 'all' ? ' on' : ''}" data-al-type="all">全部</button>
              <button type="button" class="fg-album-btn${filterType === 'folio' ? ' on' : ''}" data-al-type="folio">📔 手札</button>
              <button type="button" class="fg-album-btn${filterType === 'sns' ? ' on' : ''}" data-al-type="sns">🐦 推文</button>
            </div>
            <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;color:#cbd4e4;">
              <input type="checkbox" id="fg_album_native_chk" ${readNative ? 'checked' : ''}/> 同时读取智绘姬原生纯图相册
            </label>
          </div>
          <div class="fg-album-body" id="fg_album_body"></div>`;

        dialog.querySelector('#fg_album_close')?.addEventListener('click', closeBoundAlbumModal);
        dialog.querySelectorAll('[data-al-scope]').forEach(b => b.addEventListener('click', () => { scope = b.dataset.alScope; viewing = null; renderAlbum(); }));
        dialog.querySelectorAll('[data-al-type]').forEach(b => b.addEventListener('click', () => { filterType = b.dataset.alType; viewing = null; renderAlbum(); }));
        dialog.querySelector('#fg_album_native_chk')?.addEventListener('change', (ev) => {
          readNative = ev.target.checked;
          Chatu8BoundVault.setReadNativeAlbum(readNative);
          viewing = null;
          renderAlbum();
        });

        const body = dialog.querySelector('#fg_album_body');
        if (viewing) {
          const stage = topDoc.createElement('div');
          stage.className = 'fg-album-stage';
          const topBar = topDoc.createElement('div');
          topBar.className = 'fg-album-stage-bar';
          topBar.innerHTML = `<button type="button" class="fg-album-btn" id="fg_al_back">← 返回相册</button>
            ${!viewing.isNative ? '<button type="button" class="fg-album-btn" id="fg_al_del" style="border-color:#ef4444;color:#fca5a5;">删除收藏</button>' : '<span style="font-size:12px;color:#9fa9bc;">原生相册纯图</span>'}`;
          stage.appendChild(topBar);

          const wrap = topDoc.createElement('div');
          const viewIsLand = Chatu8SnsProtocol.parseOrientFromSize(viewing.size) === 'landscape';
          wrap.style.cssText = `width:100%;max-width:${viewIsLand ? 560 : 430}px;`;
          if (viewing.carrierType === 'folio') {
            const parsed = Chatu8SnsProtocol.parseFolioNoteFromXml(viewing.rawFrontendXml);
            if (parsed) {
              wrap.appendChild(buildFolioCardElement(topDoc, viewing.imgUrl, viewing.size, parsed, {
                inAlbum: true,
                orient: viewIsLand ? 'landscape' : 'portrait',
                skinOverride: viewing.skinOverride || parsed.skin,
                timeOverride: viewing.timeOverride ?? parsed.time,
                onOrientDetected: (nextO) => { wrap.style.maxWidth = nextO === 'landscape' ? '560px' : '430px'; },
                onSkinChange: (nextSkin) => {
                  viewing.skinOverride = nextSkin;
                  Chatu8BoundVault.saveCard(viewing);
                },
                onTimeChange: (nextTime) => {
                  viewing.timeOverride = nextTime;
                  Chatu8BoundVault.saveCard(viewing);
                },
              }));
            }
          } else if (viewing.carrierType === 'sns' && typeof Chatu8SnsRuntime !== 'undefined' && typeof Chatu8SnsRuntime.buildSnsPreviewCard === 'function') {
            const parsed = Chatu8SnsProtocol.parseSnsRepliesFromXml(viewing.rawFrontendXml);
            wrap.appendChild(Chatu8SnsRuntime.buildSnsPreviewCard(topDoc, viewing.imgUrl, parsed));
          } else {
            const img = topDoc.createElement('img');
            img.src = viewing.imgUrl;
            img.style.cssText = 'width:100%;border-radius:10px;display:block;';
            wrap.appendChild(img);
          }
          stage.appendChild(wrap);
          body.appendChild(stage);
          topBar.querySelector('#fg_al_back')?.addEventListener('click', () => { viewing = null; renderAlbum(); });
          topBar.querySelector('#fg_al_del')?.addEventListener('click', async () => {
            await Chatu8BoundVault.removeCard(viewing.id);
            viewing = null;
            renderAlbum();
          });
          return;
        }

        if (!items.length) {
          body.innerHTML = `<div class="fg-album-empty">暂无收藏卡片。<br>在聊天区的手札或推文卡底部点击 <b>⭐收藏</b>，即可将图片与专属手记/推文评论一起永久留存。</div>`;
          return;
        }

        const grid = topDoc.createElement('div');
        grid.className = 'fg-album-grid';
        for (const rec of items) {
          const card = topDoc.createElement('div');
          card.className = 'fg-album-card';
          const badge = rec.carrierType === 'folio' ? '📔 手札' : (rec.carrierType === 'sns' ? '🐦 推文' : '🖼 原生纯图');
          card.innerHTML = `<img class="fg-album-thumb" src="${escHtml(rec.imgUrl)}" loading="lazy" decoding="async" alt="${escHtml(rec.title)}"/>
            <div class="fg-album-meta"><div class="fg-album-title">${escHtml(rec.title)}</div><div class="fg-album-sub"><span>${badge}</span></div></div>`;
          card.addEventListener('click', () => { viewing = rec; renderAlbum(); });
          grid.appendChild(card);
        }
        body.appendChild(grid);
      }

      await renderAlbum();
    }

    return {
      SKIN_META,
      formatFolioInlineMarkup,
      buildFolioCardElement,
      mountFolioOnContainer,
      unmountAllFolios,
      openBoundAlbumModal,
      closeBoundAlbumModal,
    };
  })();
