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
    const boundFolios = new WeakMap(); // container -> { cardId, boundSrc, hostEl, imgEl, mesId, syncSrc, disconnectSrc }
    let edgeCanvas = null;

    function parseAspectRatioFromSize(sizeStr) {
      const m = String(sizeStr || '').match(/(\d+)\s*[xX×]\s*(\d+)/);
      if (m) {
        const w = parseInt(m[1], 10);
        const h = parseInt(m[2], 10);
        if (w > 0 && h > 0) return { w, h };
      }
      return { w: 832, h: 1216 };
    }

    // 错峰单张异步采样队列，避免多图同时解码时扎堆触发 GPU->CPU getImageData 停顿
    const sampleQueue = [];
    let sampleTimer = null;
    function scheduleArtEdgeSample(imgEl, onReady) {
      if (!imgEl || typeof onReady !== 'function') return;
      sampleQueue.push({ imgEl, onReady });
      if (sampleTimer) return;
      const runNext = () => {
        sampleTimer = null;
        while (sampleQueue.length) {
          const task = sampleQueue.shift();
          if (!task.imgEl?.isConnected) continue;
          const pal = sampleArtEdgePalette(task.imgEl);
          if (pal) task.onReady(pal);
          break;
        }
        if (sampleQueue.length) {
          sampleTimer = setTimeout(runNext, 90);
        }
      };
      sampleTimer = setTimeout(runNext, 40);
    }

    function sampleArtEdgePalette(imgEl) {
      try {
        const w = imgEl?.naturalWidth || 0;
        const h = imgEl?.naturalHeight || 0;
        if (!w || !h) return null;
        const doc = imgEl.ownerDocument || topDoc;
        if (!edgeCanvas || edgeCanvas.ownerDocument !== doc) {
          edgeCanvas = doc.createElement('canvas');
          edgeCanvas.width = 4;
          edgeCanvas.height = 2;
        }
        const c2 = edgeCanvas.getContext?.('2d', { willReadFrequently: true });
        if (!c2) return null;
        const padX = Math.max(1, Math.min(8, Math.floor(w * 0.02)));
        const padY = Math.max(1, Math.min(8, Math.floor(h * 0.02)));
        // 第一行：上/左/右/左上中四点估算整体边缘主色；第二行：底边三点+右下点估算底部签条底色
        const pts = [
          [Math.floor(w * 0.5), padY, 0, 0],
          [padX, Math.floor(h * 0.5), 1, 0],
          [Math.max(0, w - 1 - padX), Math.floor(h * 0.5), 2, 0],
          [Math.floor(w * 0.25), padY, 3, 0],
          [Math.floor(w * 0.2), Math.max(0, h - 1 - padY), 0, 1],
          [Math.floor(w * 0.5), Math.max(0, h - 1 - padY), 1, 1],
          [Math.floor(w * 0.8), Math.max(0, h - 1 - padY), 2, 1],
          [Math.max(0, w - 1 - padX), Math.max(0, h - 1 - padY), 3, 1],
        ];
        for (const [sx, sy, dx, dy] of pts) c2.drawImage(imgEl, sx, sy, 1, 1, dx, dy, 1, 1);
        const d = c2.getImageData(0, 0, 4, 2).data;
        const avg = (from, to) => {
          let r = 0, g = 0, b = 0, n = 0;
          for (let i = from; i < to; i++) {
            const o = i * 4;
            if (d[o + 3] < 16) continue;
            r += d[o]; g += d[o + 1]; b += d[o + 2]; n++;
          }
          if (!n) return null;
          r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          return { r, g, b, lum };
        };
        const edge = avg(0, 8);
        const foot = avg(4, 8) || edge;
        if (!edge || !foot) return null;
        return { edge, foot, isLightEdge: edge.lum >= 158, isLightFoot: foot.lum >= 152 };
      } catch {
        edgeCanvas = null;
        return null;
      }
    }

    function applyAdaptiveArtColors(artSheet, pal) {
      if (!artSheet || !pal) return;
      const { edge, foot, isLightEdge, isLightFoot } = pal;
      const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
      const eR = edge.r, eG = edge.g, eB = edge.b;
      const fR = foot.r, fG = foot.g, fB = foot.b;
      artSheet.classList.toggle('art-tone-light', isLightEdge);
      artSheet.classList.toggle('art-foot-light', isLightFoot);
      artSheet.style.setProperty('--art-bg', `rgb(${eR},${eG},${eB})`);
      artSheet.style.setProperty('--mt-edge-tint', `rgba(${eR},${eG},${eB},${isLightEdge ? 0.55 : 0.48})`);
      artSheet.style.setProperty(
        '--mt-auto-line',
        isLightEdge
          ? `rgba(${clamp(eR * 0.52)},${clamp(eG * 0.48)},${clamp(eB * 0.44)},0.34)`
          : `rgba(${clamp(eR + 95)},${clamp(eG + 95)},${clamp(eB + 95)},0.36)`,
      );
      artSheet.style.setProperty(
        '--mt-auto-corner',
        isLightEdge
          ? `rgba(${clamp(eR * 0.42)},${clamp(eG * 0.36)},${clamp(eB * 0.32)},0.74)`
          : `rgba(${clamp(eR + 130)},${clamp(eG + 125)},${clamp(eB + 115)},0.82)`,
      );
      artSheet.style.setProperty(
        '--mt-auto-foot',
        isLightFoot
          ? `rgba(${fR},${fG},${fB},0.84)`
          : `rgba(${clamp(fR * 0.45)},${clamp(fG * 0.45)},${clamp(fB * 0.48)},0.82)`,
      );
      artSheet.style.setProperty(
        '--mt-auto-foot-mid',
        isLightFoot
          ? `rgba(${fR},${fG},${fB},0.34)`
          : `rgba(${clamp(fR * 0.45)},${clamp(fG * 0.45)},${clamp(fB * 0.48)},0.24)`,
      );
      artSheet.style.setProperty(
        '--mt-auto-foot-fg',
        isLightFoot
          ? `rgb(${clamp(fR * 0.24)},${clamp(fG * 0.2)},${clamp(fB * 0.18)})`
          : 'rgba(255,250,246,0.95)',
      );
    }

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

      let curImgSrc = imgSrc;
      let curSkin = SKIN_MAP.has(opts.skinOverride) ? opts.skinOverride : (SKIN_MAP.has(folioData.skin) ? folioData.skin : 'note');
      let curTime = opts.timeOverride != null && opts.timeOverride !== '' ? String(opts.timeOverride) : String(folioData.time || '');
      const initDim = parseAspectRatioFromSize(sizeStr);
      let aspectW = initDim.w;
      let aspectH = initDim.h;
      let isLandscape = opts.orient ? (opts.orient === 'landscape') : (aspectW > aspectH);
      let page = 1;
      let savedRecId = '';
      let sampledArtPalette = null;
      let flipTimer = null;
      let lastOrigClickAt = 0;

      function triggerOpenOriginal() {
        if (typeof opts.onOpenOriginal !== 'function') return;
        const now = Date.now();
        // 防 380ms 内连点触发智绘姬 300ms 双击重绘
        if (now - lastOrigClickAt < 380) return;
        lastOrigClickAt = now;
        opts.onOpenOriginal();
      }

      const wrap = doc.createElement('div');
      wrap.className = 'zhj-folio-wrap';

      function syncWrapClasses() {
        const isDeco = DECO_SKINS.has(curSkin);
        wrap.className = `zhj-folio-wrap skin-${curSkin}${isDeco ? ' is-deco' : ''}${isLandscape ? ' is-landscape' : ''}`;
      }

      function renderInner() {
        const meta = SKIN_MAP.get(curSkin) || SKIN_META[0];
        const isDeco = DECO_SKINS.has(curSkin);
        const isLetter = folioData.layout === 'letter' && Array.isArray(folioData.letterParas) && folioData.letterParas.length > 0;
        const isBonus = Boolean(opts.isBonusEgg);
        syncWrapClasses();
        const timeText = curTime.trim();
        const bonusHtml = isBonus ? '<span class="cov-bonus-pill">🎲 番外特典</span>' : '';
        const codeHtml = `<span class="cov-top-l">${folioData.code ? `<span class="cov-code">${escHtml(folioData.code)}</span>` : ''}${bonusHtml}</span>`;
        const timeHtml = `<span class="cov-time" data-editable-time="1" title="点击修改情境时间"${timeText ? '' : ' hidden'}>${escHtml(timeText)}</span>`;
        const stampBadge = folioData.stamp ? `<span class="cov-emblem">${escHtml(folioData.stamp)}</span>` : '';
        const coverHintText = isLetter ? '整页连贯信笺 · 点右侧拆阅 ➔' : '轻点右侧掀开 ▸';
        const p3Short = isLetter ? '信笺' : '手记';

        const coverHtml = isDeco
          ? `<div class="print">
              <div class="view cover">
                <div class="cov-top">${codeHtml}${timeHtml}</div>
                <div class="cov-mid">
                  <div class="cov-kicker">${meta.kicker}</div>
                  <h3 class="cov-title">${escHtml(folioData.title)}</h3>
                  ${folioData.author ? `<div class="cov-author">${escHtml(folioData.author)}</div>` : ''}
                </div>
                <div class="cov-hint">${coverHintText}</div>
              </div>
              <div class="deco-stamp">${meta.stampL}<span>${escHtml(folioData.stamp || meta.stampR)}</span></div>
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
              <div class="cov-foot"><span class="cov-hint">${coverHintText}</span>${stampBadge}</div>
            </div>`;

        const artHtml = `<img class="art-img-full" src="${escHtml(curImgSrc)}" alt="${escHtml(folioData.title)}"/><div class="art-mount" aria-hidden="true"></div>`;

        let essayHtml = '';
        if (isLetter) {
          const letterBodyHtml = folioData.letterParas.map(p => `<p>${formatFolioInlineMarkup(p)}</p>`).join('');
          const signName = folioData.signName || folioData.author || '';
          const hasFoot = Boolean(folioData.ps || signName || folioData.stamp);
          essayHtml = `
            <div class="letter-top">
              <div class="letter-head"><span>${escHtml(folioData.code || 'LETTER')}</span><span class="cov-time" data-editable-time="1" title="点击修改情境时间"${timeText ? '' : ' hidden'}>${escHtml(timeText)} ✎</span></div>
              <h4 class="letter-title">${escHtml(folioData.title)}</h4>
              <div class="letter-body">${letterBodyHtml}</div>
            </div>
            ${hasFoot ? `<div class="letter-foot"><div class="letter-ps">${escHtml(folioData.ps)}</div><div class="letter-sign-box">${signName ? `<span class="letter-sign">${escHtml(signName)}</span>` : ''}${folioData.stamp ? `<span class="essay-stamp letter-stamp">${escHtml(folioData.stamp)}</span>` : ''}</div></div>` : ''}`;
        } else {
          const upperHtml = (folioData.upperParas || []).map(p => `<p>${formatFolioInlineMarkup(p)}</p>`).join('');
          const lowerHtml = (folioData.lowerParas || []).map(p => `<p>${formatFolioInlineMarkup(p)}</p>`).join('');
          essayHtml = `
            <div class="essay-head"><span>${escHtml(folioData.code || 'FOLIO')}</span><span class="cov-time" data-editable-time="1" title="点击修改情境时间"${timeText ? '' : ' hidden'}>${escHtml(timeText)} ✎</span></div>
            ${upperHtml ? `<div class="essay-leaf essay-upper"><div class="essay-sub">${escHtml(folioData.upperSub)}</div>${upperHtml}</div>` : ''}
            ${lowerHtml ? `<div class="essay-leaf essay-lower"><div class="essay-sub">${escHtml(folioData.lowerSub)}</div>${lowerHtml}</div>` : ''}
            ${(folioData.ps || folioData.stamp) ? `<div class="essay-foot"><div class="essay-ps">${escHtml(folioData.ps)}</div>${folioData.stamp ? `<div class="essay-stamp">${escHtml(folioData.stamp)}</div>` : ''}</div>` : ''}`;
        }

        const pageLabels = ['1/3 封面', '2/3 原画', `3/3 ${p3Short}`];
        wrap.innerHTML = `
          <div class="zhj-folio-cradle">
            <div class="zhj-folio-stage" data-page="${page}" style="aspect-ratio:${aspectW}/${aspectH};">
              <div class="zhj-folio-sheet zhj-sheet-cover${page >= 2 ? ' is-turned' : ''}${page !== 1 ? ' is-idle-hidden' : ''}">${coverHtml}</div>
              <div class="zhj-folio-sheet zhj-sheet-art${page >= 3 ? ' is-turned' : ''}${page !== 2 ? ' is-idle-hidden' : ''}">${artHtml}</div>
              <div class="zhj-folio-sheet zhj-sheet-essay${isLetter ? ' is-letter' : ''}${page !== 3 ? ' is-idle-hidden' : ''}">${essayHtml}</div>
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

      function ensureArtSampled(immediate = false) {
        if (sampledArtPalette) return;
        const artImg = wrap.querySelector('.art-img-full');
        const artSheet = wrap.querySelector('.zhj-sheet-art');
        if (!artImg || !artImg.naturalWidth || !artSheet) return;
        if (immediate) {
          sampledArtPalette = sampleArtEdgePalette(artImg);
          if (sampledArtPalette) applyAdaptiveArtColors(artSheet, sampledArtPalette);
        } else {
          scheduleArtEdgeSample(artImg, (pal) => {
            if (!sampledArtPalette) sampledArtPalette = pal;
            const curArt = wrap.querySelector('.zhj-sheet-art');
            if (curArt) applyAdaptiveArtColors(curArt, sampledArtPalette);
          });
        }
      }

      function setPage(next) {
        const target = next < 1 ? 1 : (next > 3 ? 1 : next);
        if (target === page) return;
        page = target;
        if (page === 2) ensureArtSampled(true);
        const stage = wrap.querySelector('.zhj-folio-stage');
        const cov = wrap.querySelector('.zhj-sheet-cover');
        const art = wrap.querySelector('.zhj-sheet-art');
        const essay = wrap.querySelector('.zhj-sheet-essay');
        if (stage) {
          stage.classList.add('is-flipping');
          stage.setAttribute('data-page', String(page));
        }
        if (cov) { cov.classList.remove('is-idle-hidden'); cov.classList.toggle('is-turned', page >= 2); }
        if (art) { art.classList.remove('is-idle-hidden'); art.classList.toggle('is-turned', page >= 3); }
        if (essay) essay.classList.remove('is-idle-hidden');
        clearTimeout(flipTimer);
        flipTimer = setTimeout(() => {
          flipTimer = null;
          if (!host.isConnected) return;
          stage?.classList.remove('is-flipping');
          if (cov) cov.classList.toggle('is-idle-hidden', page !== 1);
          if (art) art.classList.toggle('is-idle-hidden', page !== 2);
          if (essay) essay.classList.toggle('is-idle-hidden', page !== 3);
        }, 460);
        const dots = wrap.querySelectorAll('.fg-folio-dot');
        dots.forEach((d, idx) => d.classList.toggle('on', idx + 1 === page));
        const lbl = wrap.querySelector('.fg-folio-pg-lbl');
        const p3Short = (folioData.layout === 'letter' && Array.isArray(folioData.letterParas) && folioData.letterParas.length > 0) ? '信笺' : '手记';
        if (lbl) lbl.textContent = ['1/3 封面', '2/3 原画', `3/3 ${p3Short}`][page - 1];
      }

      function bindEvents() {
        const artImg = wrap.querySelector('.art-img-full');
        const artSheet = wrap.querySelector('.zhj-sheet-art');
        const stage = wrap.querySelector('.zhj-folio-stage');
        if (sampledArtPalette && artSheet) applyAdaptiveArtColors(artSheet, sampledArtPalette);
        if (artImg) {
          const syncOrientFromArt = () => {
            if (!artImg.naturalWidth || !artImg.naturalHeight) return;
            if (aspectW !== artImg.naturalWidth || aspectH !== artImg.naturalHeight) {
              aspectW = artImg.naturalWidth;
              aspectH = artImg.naturalHeight;
              if (stage) stage.style.aspectRatio = `${aspectW}/${aspectH}`;
            }
            const nextLand = artImg.naturalWidth > artImg.naturalHeight;
            if (nextLand !== isLandscape) {
              isLandscape = nextLand;
              syncWrapClasses();
              if (typeof opts.onOrientDetected === 'function') opts.onOrientDetected(nextLand ? 'landscape' : 'portrait');
            }
            // 错峰单张异步采样，不阻塞多图并发加载首帧
            if (!sampledArtPalette) ensureArtSampled(page === 2);
          };
          if (artImg.complete && artImg.naturalWidth) syncOrientFromArt();
          else artImg.addEventListener('load', syncOrientFromArt, { once: true });
        }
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
              if (page === 3 && String(topWin?.getSelection?.()?.toString?.() || '').trim()) return;
              const rect = stage.getBoundingClientRect?.();
              const relX = rect && rect.width ? ((e.clientX || 0) - rect.left) / rect.width : 0.6;
              if (page === 2 && typeof opts.onOpenOriginal === 'function' && relX >= 0.24 && relX <= 0.76) {
                triggerOpenOriginal();
                return;
              }
              if (relX < 0.28) setPage(Math.max(1, page - 1));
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
          triggerOpenOriginal();
        });

        wrap.querySelector('[data-folio-act="album"]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          openBoundAlbumModal();
        });

        const saveBtn = wrap.querySelector('[data-folio-act="save"]');
        if (saveBtn && typeof Chatu8BoundVault !== 'undefined') {
          let saving = false;
          saveBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (saving) return;
            saving = true;
            try {
              if (savedRecId) {
                await Chatu8BoundVault.removeCard(savedRecId);
                savedRecId = '';
                saveBtn.classList.remove('is-saved');
                saveBtn.textContent = '⭐收藏';
                if (typeof showToast === 'function') showToast('已从图文相册移除');
              } else {
                const liveImgSrc = (typeof opts.getImgSrc === 'function' ? opts.getImgSrc() : '') || curImgSrc;
                if (!liveImgSrc) {
                  if (typeof showToast === 'function') showToast('图片尚未加载完成，请稍候再点收藏', true);
                  return;
                }
                curImgSrc = liveImgSrc;
                const imgNode = (typeof opts.getImgEl === 'function' ? opts.getImgEl() : null) || wrap.querySelector('.art-img-full');
                const persistUrl = Chatu8BoundVault.snapshotBlobImg ? Chatu8BoundVault.snapshotBlobImg(imgNode, liveImgSrc) : liveImgSrc;
                const ctx = stAdapter.getContext();
                const rawXml = Chatu8SnsProtocol.serializeFolioNoteToXml(folioData, { skinOverride: curSkin, timeOverride: curTime });
                const saved = await Chatu8BoundVault.saveCard({
                  cardId: opts.cardId || '',
                  characterId: ctx?.characterId ?? '',
                  carrierType: 'folio',
                  imgUrl: persistUrl,
                  size: `${aspectW}x${aspectH}` || sizeStr || '832x1216',
                  title: folioData.title || '秘藏手札',
                  rawFrontendXml: rawXml,
                  skinOverride: curSkin,
                  timeOverride: curTime || null,
                  isBonusEgg: Boolean(opts.isBonusEgg),
                });
                if (saved) {
                  savedRecId = saved.id;
                  saveBtn.classList.add('is-saved');
                  saveBtn.textContent = '★已藏';
                  if (typeof showToast === 'function') showToast('⭐ 已收藏至图文绑定相册');
                } else if (typeof showToast === 'function') {
                  showToast('收藏失败：未获取到有效图片地址', true);
                }
              }
            } catch (err) {
              if (typeof showToast === 'function') showToast('收藏失败：' + (err?.message || err), true);
            } finally {
              saving = false;
            }
          });
        }
      }

      host._syncArtSrc = (nextSrc) => {
        if (!nextSrc || nextSrc === curImgSrc) return;
        curImgSrc = nextSrc;
        sampledArtPalette = null;
        const artImg = wrap.querySelector('.art-img-full');
        const artSheet = wrap.querySelector('.zhj-sheet-art');
        const stage = wrap.querySelector('.zhj-folio-stage');
        if (!artImg) return;
        const onUpdated = () => {
          if (!artImg.naturalWidth || !artImg.naturalHeight) return;
          aspectW = artImg.naturalWidth;
          aspectH = artImg.naturalHeight;
          if (stage) stage.style.aspectRatio = `${aspectW}/${aspectH}`;
          const nextLand = aspectW > aspectH;
          if (nextLand !== isLandscape) {
            isLandscape = nextLand;
            syncWrapClasses();
            if (typeof opts.onOrientDetected === 'function') opts.onOrientDetected(nextLand ? 'landscape' : 'portrait');
          }
          if (artSheet) {
            artSheet.classList.remove('art-tone-light', 'art-foot-light');
            ensureArtSampled(page === 2);
          }
        };
        artImg.addEventListener('load', onUpdated, { once: true });
        artImg.src = nextSrc;
        if (artImg.complete && artImg.naturalWidth) onUpdated();
      };

      renderInner();
      root.appendChild(wrap);

      if (!opts.inAlbum && typeof Chatu8BoundVault !== 'undefined' && (curImgSrc || opts.cardId)) {
        Chatu8BoundVault.findByUrl(curImgSrc, 'folio', opts.cardId || '').then((hit) => {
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
        if (existing.imgEl === img) {
          if (existing.boundSrc !== imgSrc && imgSrc) {
            existing.boundSrc = imgSrc;
            existing.hostEl._syncArtSrc?.(imgSrc);
          }
          return true;
        }
      }
      if (existing?.disconnectSrc) {
        try { existing.disconnectSrc(); } catch {}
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
        isBonusEgg: Boolean(card.isBonusEgg),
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
        getImgEl() {
          return container.querySelector?.(':scope > img') || img;
        },
        getImgSrc() {
          const live = container.querySelector?.(':scope > img') || img;
          return String(live?.currentSrc || live?.src || '').trim();
        },
      });
      container.appendChild(hostEl);

      // 单节点监听智绘姬原图 src 切换（用户在预览灯箱里切回上一张/下一张历史图时毫秒级同步手札第2页）
      const rec = { cardId: card.id, boundSrc: imgSrc, hostEl, imgEl: img, mesId, disconnectSrc: null };
      const syncFromHostImg = () => {
        if (!hostEl.isConnected) { rec.disconnectSrc?.(); return; }
        const nextSrc = img.currentSrc || img.src || '';
        if (nextSrc && nextSrc !== rec.boundSrc) {
          rec.boundSrc = nextSrc;
          hostEl._syncArtSrc?.(nextSrc);
        }
      };
      let srcObs = null;
      if (typeof topWin?.MutationObserver === 'function') {
        try {
          srcObs = new topWin.MutationObserver(syncFromHostImg);
          srcObs.observe(img, { attributes: true, attributeFilter: ['src'] });
        } catch {}
      }
      img.addEventListener('load', syncFromHostImg);
      rec.disconnectSrc = () => {
        try { srcObs?.disconnect(); } catch {}
        try { img.removeEventListener('load', syncFromHostImg); } catch {}
        rec.disconnectSrc = null;
      };
      boundFolios.set(container, rec);
      return true;
    }

    function unmountAllFolios(docs) {
      for (const doc of new Set([...(docs || []), ...styledHostDocs])) {
        try {
          for (const c of (doc.querySelectorAll?.('.fg-folio-bound') || [])) {
            const rec = boundFolios.get(c);
            if (rec?.disconnectSrc) rec.disconnectSrc();
            c.classList.remove('fg-folio-bound');
            c.removeAttribute('data-orient');
          }
          for (const h of (doc.querySelectorAll?.('.fg-folio-host') || [])) h.remove();
          doc.getElementById?.(HOST_STYLE_ID)?.remove?.();
        } catch {}
      }
      styledHostDocs.clear();
      sampleQueue.length = 0;
      if (sampleTimer) { clearTimeout(sampleTimer); sampleTimer = null; }
    }

    // ==================== 极简图文绑定相册弹窗 ====================
    let albumVpHandler = null;
    function unbindAlbumViewport() {
      if (!albumVpHandler) return;
      try {
        topWin?.removeEventListener?.('resize', albumVpHandler);
        topWin?.removeEventListener?.('orientationchange', albumVpHandler);
        topWin?.visualViewport?.removeEventListener?.('resize', albumVpHandler);
        topWin?.visualViewport?.removeEventListener?.('scroll', albumVpHandler);
      } catch {}
      albumVpHandler = null;
    }

    function syncAlbumViewportBox() {
      const m = topDoc?.getElementById?.(ALBUM_MASK_ID);
      if (!m) { unbindAlbumViewport(); return; }
      const vv = topWin?.visualViewport;
      const vh = Math.max(260, Math.floor((vv && vv.height) ? vv.height : (topWin?.innerHeight || 700)));
      const offsetTop = (vv && typeof vv.offsetTop === 'number') ? Math.max(0, Math.floor(vv.offsetTop)) : 0;
      m.style?.setProperty?.('top', `${offsetTop}px`, 'important');
      m.style?.setProperty?.('height', `${vh}px`, 'important');
    }

    function closeBoundAlbumModal() {
      unbindAlbumViewport();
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
      let filterType = 'all'; // 'all' | 'folio' | 'sns' | 'double'
      let readNative = Chatu8BoundVault.getReadNativeAlbum();
      let viewing = null;
      let renderSeq = 0;

      const mask = topDoc.createElement('div');
      mask.id = ALBUM_MASK_ID;
      mask.setAttribute('data-tt-mobile-surface', 'backdrop');
      mask.addEventListener('click', (e) => { if (e.target === mask) closeBoundAlbumModal(); });

      const dialog = topDoc.createElement('div');
      dialog.className = 'fg-album-dialog';
      dialog.setAttribute('data-tt-mobile-surface', 'fullscreen-window');
      dialog.addEventListener('touchmove', (e) => { e.stopPropagation(); }, { passive: true });
      dialog.addEventListener('wheel', (e) => { e.stopPropagation(); }, { passive: true });
      mask.appendChild(dialog);
      ((typeof getMountRoot === 'function' ? getMountRoot() : null) || topDoc.documentElement || topDoc.body).appendChild(mask);
      syncAlbumViewportBox();
      albumVpHandler = () => syncAlbumViewportBox();
      try {
        topWin?.addEventListener?.('resize', albumVpHandler);
        topWin?.addEventListener?.('orientationchange', albumVpHandler);
        topWin?.visualViewport?.addEventListener?.('resize', albumVpHandler);
        topWin?.visualViewport?.addEventListener?.('scroll', albumVpHandler);
      } catch {}
      OverlayStack.push('bound-album', closeBoundAlbumModal, () => Boolean(topDoc.getElementById(ALBUM_MASK_ID)));

      async function renderAlbum() {
        const seq = ++renderSeq;
        const saved = await Chatu8BoundVault.listCards({ characterId: scope === 'char' ? curCharId : '' });
        if (seq !== renderSeq || !topDoc.getElementById(ALBUM_MASK_ID)) return;
        let items = saved.slice();
        if (filterType === 'double') items = items.filter(x => Boolean(x.backImgUrl || x.isDoubleBack));
        else if (filterType !== 'all') items = items.filter(x => x.carrierType === filterType);
        if (readNative && filterType === 'all') {
          const urls = new Set(saved.map(x => x.imgUrl));
          items = items.concat(Chatu8BoundVault.collectNativeChatu8AlbumItems(urls));
        }
        let otherCount = 0;
        if (!items.length && scope === 'char' && curCharId) {
          const allSaved = await Chatu8BoundVault.listCards({ characterId: '' });
          if (seq !== renderSeq || !topDoc.getElementById(ALBUM_MASK_ID)) return;
          otherCount = allSaved.length;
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
              <button type="button" class="fg-album-btn${filterType === 'double' ? ' on' : ''}" data-al-type="double">🔄 双面</button>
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
          const appendFallbackImg = () => {
            const img = topDoc.createElement('img');
            img.src = viewing.imgUrl;
            img.style.cssText = 'width:100%;border-radius:10px;display:block;';
            wrap.appendChild(img);
          };
          if (viewing.carrierType === 'folio') {
            const parsed = Chatu8SnsProtocol.parseFolioNoteFromXml(viewing.rawFrontendXml);
            if (parsed) {
              wrap.appendChild(buildFolioCardElement(topDoc, viewing.imgUrl, viewing.size, parsed, {
                inAlbum: true,
                isBonusEgg: Boolean(viewing.isBonusEgg),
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
            } else {
              appendFallbackImg();
            }
          } else if (viewing.carrierType === 'sns' && typeof Chatu8SnsRuntime !== 'undefined' && typeof Chatu8SnsRuntime.buildSnsPreviewCard === 'function') {
            const parsed = Chatu8SnsProtocol.parseSnsRepliesFromXml(viewing.rawFrontendXml);
            wrap.appendChild(Chatu8SnsRuntime.buildSnsPreviewCard(topDoc, viewing.imgUrl, parsed, { isBonusEgg: Boolean(viewing.isBonusEgg) }));
          } else {
            appendFallbackImg();
          }
          stage.appendChild(wrap);
          if (viewing.backImgUrl) {
            const flip = topDoc.createElement('button'), back = topDoc.createElement('img');
            flip.type = 'button';
            flip.className = 'fg-album-btn';
            flip.textContent = '🔄 查看背面插画';
            back.hidden = true;
            back.style.cssText = 'width:100%;max-height:min(72vh,72dvh);object-fit:contain;border-radius:10px;';
            flip.addEventListener('click',() => {
              wrap.hidden = !wrap.hidden;
              back.hidden = !wrap.hidden;
              if (wrap.hidden && !back.src) back.src = viewing.backImgUrl;
              flip.textContent = wrap.hidden ? '↩ 查看正面原画' : '🔄 查看背面插画';
            });
            topBar.appendChild(flip);
            stage.appendChild(back);
          } else if (viewing.isDoubleBack) {
            const tip = topDoc.createElement('span');
            tip.style.cssText = 'font-size:12px;color:#9fa9bc;';
            tip.textContent = '🔄 背面尚未生成（回原楼层翻面生成后自动同步）';
            topBar.appendChild(tip);
          }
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
          body.innerHTML = otherCount > 0
            ? `<div class="fg-album-empty">当前角色暂无收藏卡片（全部收藏中共 ${otherCount} 条）。<div style="margin-top:10px;"><button type="button" class="fg-album-btn on" id="fg_al_show_all">查看全部收藏</button></div></div>`
            : `<div class="fg-album-empty">暂无收藏卡片。<br>在手札、推文或双面图上点击收藏。</div>`;
          body.querySelector('#fg_al_show_all')?.addEventListener('click', () => { scope = 'all'; filterType = 'all'; renderAlbum(); });
          return;
        }

        const grid = topDoc.createElement('div');
        grid.className = 'fg-album-grid';
        for (const rec of items) {
          const card = topDoc.createElement('div');
          card.className = 'fg-album-card';
          const badge = `${rec.isBonusEgg ? '🎲 ' : ''}${rec.carrierType === 'folio' ? '📔 手札' : (rec.carrierType === 'sns' ? '🐦 推文' : '🖼 纯图')}`;
          card.innerHTML = `<img class="fg-album-thumb" src="${escHtml(rec.imgUrl)}" loading="lazy" decoding="async" alt="${escHtml(rec.title)}"/>
            <div class="fg-album-meta"><div class="fg-album-title">${escHtml(rec.title)}</div><div class="fg-album-sub"><span>${badge}</span></div></div>`;
          if (rec.backImgUrl || rec.isDoubleBack) card.innerHTML += `<b class="fg-album-dual">${rec.backImgUrl ? '🔄 双面' : '🔄 待画背'}</b>`;
          card.addEventListener('click', () => { viewing = rec; renderAlbum(); });
          grid.appendChild(card);
        }
        body.appendChild(grid);
      }

      await renderAlbum();
    }

      function isContainerBoundWith(container, img) {
        const ex = boundFolios.get(container);
        if (!ex || !ex.hostEl?.isConnected || ex.hostEl.parentNode !== container) return false;
        const imgSrc = img?.currentSrc || img?.src || '';
        return ex.imgEl === img && ex.boundSrc === imgSrc;
      }

      return {
        SKIN_META,
        sampleArtEdgePalette,
        isContainerBoundWith,
        formatFolioInlineMarkup,
      buildFolioCardElement,
      mountFolioOnContainer,
      unmountAllFolios,
      openBoundAlbumModal,
      closeBoundAlbumModal,
    };
  })();
