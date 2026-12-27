  // ==================== 全载体斜对角整卡翻面盲盒背签 (<polaroid_back>) 渲染与物理引擎 (integrations/chatu8-polaroid-back.js) ====================
  const Chatu8PolaroidBackRuntime = (() => {
    const PB_CSS = __INJECTED_POLAROID_BACK_CSS__;
    const STYLE_ID = 'fg_polaroid_back_style_v1';
    const styledDocs = new Set();
    const boundStages = new WeakMap(); // container -> { cardId, imgEl, stageEl, api }

    const MODE_META = Object.freeze({
      story: { serial: 'BACK-NOTE · STORY', defaultBadge: '📌 镜头外微缩故事', hint: '点黑条透光看真心话' },
      duet: { serial: 'DUET · TWO-INK BANTER', defaultBadge: '💬 双人抢笔互怼', hint: '双色笔迹 · 点黑条显字' },
      ng: { serial: 'NG CUT · BEHIND THE SCENES', defaultBadge: '🎬 片场喊咔花絮', hint: '幕后破功实录' },
      tcg: { serial: 'COLLECTOR FOIL · APPRAISAL', defaultBadge: '✨ SSR·闪卡鉴定', hint: '点角标切换 UR/SSR' },
      market: { serial: 'FLEAMARKET · URGENT SALE', defaultBadge: '🏷️ 异界闲鱼急出', hint: '黑市二手鉴定贴' },
      scratch: { serial: 'LUCKY TICKET · SCRATCH', defaultBadge: '🪙 命运刮刮乐暗签', hint: '点击或轻划刮开银粉' },
    });

    const CORNER_SVG = '<path d="M4 22V6.8C4 5.2 5.2 4 6.8 4H22" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>' +
      '<path d="M8.5 16.5V9.5C8.5 8.9 8.9 8.5 9.5 8.5H16.5" fill="none" stroke="currentColor" stroke-width=".75" stroke-opacity=".68" stroke-linecap="round"/>' +
      '<path d="M10.5 7.2L11.4 9.6L13.8 10.5L11.4 11.4L10.5 13.8L9.6 11.4L7.2 10.5L9.6 9.6Z" fill="currentColor" fill-opacity=".82"/>';

    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const smoothstep = (e0, e1, x) => {
      const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
      return t * t * (3 - 2 * t);
    };

    function ensureStyle(doc) {
      if (!doc || styledDocs.has(doc)) return;
      try {
        if (doc.getElementById?.(STYLE_ID)) { styledDocs.add(doc); return; }
        const st = doc.createElement('style');
        st.id = STYLE_ID;
        st.textContent = PB_CSS;
        (doc.head || doc.documentElement || doc.body)?.appendChild(st);
        styledDocs.add(doc);
      } catch {}
    }

    function formatRichBackText(raw, isScratchLine = false) {
      const safe = escapeHtml(String(raw || ''));
      if (isScratchLine && !safe.includes('~~')) {
        return `<button type="button" class="fg-scratch-strip" aria-pressed="false">` +
          `<span class="fg-scratch-foil">🪙 点击或轻划刮开银粉涂层</span>` +
          `<span class="fg-scratch-secret">${safe.replace(/\*\*([^*]+)\*\*/g, '<mark class="fg-back-hl">$1</mark>')}</span>` +
          `</button>`;
      }
      return safe
        .replace(/~~([^~]+)~~/g, (_, inner) => isScratchLine
          ? `<button type="button" class="fg-scratch-strip" aria-pressed="false"><span class="fg-scratch-foil">🪙 点击或轻划刮开银粉涂层</span><span class="fg-scratch-secret">${inner}</span></button>`
          : `<button type="button" class="redacted-ink" aria-pressed="false" title="点击透光显字"><span class="ink-mask"></span><span class="ink-secret">${inner}</span></button>`)
        .replace(/\*\*([^*]+)\*\*/g, '<mark class="fg-back-hl">$1</mark>');
    }

    function buildBackHtml(pb) {
      const mode = MODE_META[pb.mode] ? pb.mode : 'story';
      const meta = MODE_META[mode];
      const tier = mode === 'tcg' ? (pb.tier === 'SSR' ? 'SSR' : 'UR') : '';
      const badge = pb.badge || meta.defaultBadge;
      const author = pb.author ? `<div class="fg-pb-author">${escapeHtml(pb.author)}</div>` : '';
      const header = mode === 'ng' ? '<div class="fg-pb-clapper" aria-hidden="true"></div>' : '';
      const badgeRow = mode === 'tcg'
        ? `<div class="fg-pb-tcg-head"><span class="fg-pb-badge">${escapeHtml(badge)}</span><button type="button" class="fg-pb-tcg-rank" title="点击切换 UR / SSR 闪框">${tier} · FOIL</button></div>`
        : `<div class="fg-pb-badge">${escapeHtml(badge)}</div>`;
      const l1 = pb.line1 ? `<p class="fg-pb-line fg-pb-line-1">${formatRichBackText(pb.line1, false)}</p>` : '';
      const l2 = pb.line2 ? `<div class="fg-pb-line fg-pb-line-2">${formatRichBackText(pb.line2, mode === 'scratch')}</div>` : '';
      const foot = pb.foot ? `<div class="fg-pb-foot-note">${escapeHtml(pb.foot)}</div>` : '';
      return `<div class="fg-pb-paper"><div class="fg-pb-scroll">` +
        header +
        `<div class="fg-pb-serial"><span>${meta.serial}</span><span>NO.BACK</span></div>` +
        badgeRow + author +
        `<div class="fg-pb-body">${l1}${l2}</div>` +
        foot +
        `</div></div>` +
        `<div class="fg-pb-footer"><button type="button" class="fg-pb-return-btn">↘ 翻回正面</button><span class="fg-pb-hint">${meta.hint}</span></div>`;
    }

    function createFlipController(stage, els) {
      const { inner, front, back, shade, sheen, shadow, peelSvg, curlGeom, btnFront, btnBack, tip } = els;
      let progress = 0, hoverBoost = 0, targetHover = 0, rafId = 0, hoverRaf = 0;
      let dragging = false, animating = false, cachedRect = null, pendingP = null, dragRaf = 0;
      const raf = topWin?.requestAnimationFrame || (fn => setTimeout(() => fn(Date.now()), 16));
      const caf = topWin?.cancelAnimationFrame || clearTimeout;

      function applyCurlGeometry(sizePx, atBack) {
        const s = clamp(sizePx, 0, 128);
        if (s < 1.5) {
          peelSvg.style.display = 'none';
          front.style.clipPath = 'none';
          back.style.clipPath = 'none';
          return;
        }
        peelSvg.style.display = 'block';
        peelSvg.classList.toggle('at-back', atBack);
        const scale = (s / 100).toFixed(3);
        curlGeom.setAttribute('transform', `scale(${scale})`);
        const clip = s.toFixed(1) + 'px';
        if (!atBack) {
          front.style.clipPath = `polygon(0 0, 100% 0, 100% calc(100% - ${clip}), calc(100% - ${clip}) 100%, 0 100%)`;
          back.style.clipPath = 'none';
        } else {
          back.style.clipPath = `polygon(${clip} 0, 100% 0, 100% 100%, 0 100%, 0 ${clip})`;
          front.style.clipPath = 'none';
        }
      }

      function paint(p) {
        const W = cachedRect?.width || stage.clientWidth || 380;
        const H = cachedRect?.height || stage.clientHeight || 540;
        const moving = animating || dragging || (p > 0.001 && p < 0.999);
        stage.classList.toggle('moving', moving);

        if (p <= 0.001 || p >= 0.999) {
          const onBack = p >= 0.5;
          // 静止态：彻底归零 transform、流光与阴影，保证 0 常驻 3D 合成层
          inner.style.transform = 'none';
          inner.style.boxShadow = '';
          shade.style.opacity = '0';
          sheen.style.opacity = '0';
          shadow.style.opacity = '0';
          front.style.visibility = onBack ? 'hidden' : 'visible';
          front.style.pointerEvents = onBack ? 'none' : 'auto';
          back.style.visibility = onBack ? 'visible' : 'hidden';
          back.setAttribute('aria-hidden', String(!onBack));
          btnFront.style.display = onBack ? 'none' : 'block';
          btnBack.style.display = onBack ? 'block' : 'none';
          if (tip) tip.hidden = onBack;
          applyCurlGeometry((onBack ? 28 : 28) + 12 * hoverBoost, onBack);
          return;
        }

        // 三段无缝衔接：起手曲面卷角(0..0.22) -> 整卡沿 BL-TR 斜对角轴 3D 腾空 180° 翻转(0.12..0.92) -> 背面落定(0.86..1)
        const u = clamp((p - 0.12) / 0.80, 0, 1);
        const flightT = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        const theta = 180 * flightT;
        const showBack = theta >= 90;
        const diagAngle = showBack ? -(180 - theta) : theta;
        const spinArc = Math.sin(Math.PI * flightT);
        const liftArc = Math.sin(Math.PI * p);

        const tx = (-14 * spinArc).toFixed(2);
        const ty = (-14 * spinArc).toFixed(2);
        const sc = (1 + 0.045 * spinArc).toFixed(4);
        inner.style.transform = `perspective(1480px) translate3d(${tx}px, ${ty}px, 0px) scale(${sc}) rotate3d(${W.toFixed(1)}, ${(-H).toFixed(1)}, 0, ${diagAngle.toFixed(2)}deg)`;

        const edgeGlow = Math.pow(spinArc, 5);
        if (edgeGlow > 0.04) {
          const d = showBack ? '-2px -2px' : '2px 2px';
          inner.style.boxShadow = `${d} 0 #f6f1e6${Math.round(edgeGlow * 220).toString(16).padStart(2, '0')}, 0 16px 32px #00000048`;
        } else {
          inner.style.boxShadow = '';
        }

        shade.style.opacity = (0.28 * spinArc).toFixed(3);
        sheen.style.opacity = (0.76 * spinArc).toFixed(3);
        const sp = (-10 + 120 * flightT).toFixed(1);
        sheen.style.backgroundPosition = `${sp}% ${sp}%`;
        shadow.style.opacity = (0.82 * liftArc).toFixed(3);
        shadow.style.transform = `translate3d(${(12 * liftArc).toFixed(1)}px, ${(24 * liftArc).toFixed(1)}px, 0) scale(${(0.96 - 0.07 * spinArc).toFixed(3)})`;

        if (!showBack) {
          front.style.visibility = 'visible';
          front.style.pointerEvents = 'none';
          const pullGrow = smoothstep(0, 0.16, p);
          const airRelease = 1 - smoothstep(0.18, 0.40, p);
          const earPx = (28 + 68 * pullGrow) * airRelease;
          back.style.visibility = earPx > 1.5 ? 'visible' : 'hidden';
          applyCurlGeometry(earPx, false);
        } else {
          front.style.visibility = 'hidden';
          front.style.pointerEvents = 'none';
          back.style.visibility = 'visible';
          const tlEar = 28 * smoothstep(0.84, 1.0, p);
          applyCurlGeometry(tlEar, true);
        }
      }

      function animateTo(targetP) {
        if (rafId) { caf(rafId); rafId = 0; }
        const startP = progress, delta = targetP - startP;
        if (Math.abs(delta) < 0.002) {
          progress = targetP;
          animating = false;
          cachedRect = null;
          paint(progress);
          return;
        }
        cachedRect = stage.getBoundingClientRect?.() || cachedRect;
        const dur = Math.max(260, Math.round(620 * Math.abs(delta)));
        const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
        animating = true;
        function step(now) {
          const u = clamp(((now || Date.now()) - t0) / dur, 0, 1);
          const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
          progress = startP + delta * eased;
          paint(progress);
          if (u < 1) {
            rafId = raf(step);
          } else {
            rafId = 0;
            progress = targetP;
            animating = false;
            cachedRect = null;
            paint(progress);
          }
        }
        rafId = raf(step);
      }

      function setHover(v) {
        targetHover = v ? 1 : 0;
        if (hoverRaf || animating || dragging) return;
        function tick() {
          hoverBoost += (targetHover - hoverBoost) * 0.25;
          if (Math.abs(targetHover - hoverBoost) < 0.02) {
            hoverBoost = targetHover;
            hoverRaf = 0;
          } else {
            hoverRaf = raf(tick);
          }
          if (!animating && !dragging) paint(progress);
        }
        hoverRaf = raf(tick);
      }

      function bindCorner(btn, fromBack) {
        let activeId = null, sx = 0, sy = 0, moved = false;
        btn.addEventListener('pointerenter', () => setHover(true));
        btn.addEventListener('pointerleave', () => setHover(false));
        btn.addEventListener('pointerdown', e => {
          e.preventDefault();
          e.stopPropagation();
          if (rafId) { caf(rafId); rafId = 0; }
          activeId = e.pointerId;
          sx = e.clientX; sy = e.clientY; moved = false;
          dragging = true;
          cachedRect = stage.getBoundingClientRect?.() || { left: 0, top: 0, width: 380, height: 540 };
          try { btn.setPointerCapture?.(activeId); } catch {}
        });
        btn.addEventListener('pointermove', e => {
          if (activeId === null || e.pointerId !== activeId) return;
          if (Math.hypot(e.clientX - sx, e.clientY - sy) > 6) moved = true;
          if (!moved || !cachedRect) return;
          const W = cachedRect.width || 380, H = cachedRect.height || 540;
          const lx = clamp(e.clientX - cachedRect.left, 0, W);
          const ly = clamp(e.clientY - cachedRect.top, 0, H);
          pendingP = clamp(1 - (lx + ly) / Math.max(1, W + H), 0.01, 0.99);
          if (!dragRaf) {
            dragRaf = raf(() => {
              dragRaf = 0;
              if (pendingP != null && dragging) { progress = pendingP; paint(progress); }
            });
          }
        });
        const finish = e => {
          if (activeId === null || e.pointerId !== activeId) return;
          try { btn.releasePointerCapture?.(activeId); } catch {}
          activeId = null;
          dragging = false;
          if (!moved) animateTo(fromBack ? 0 : 1);
          else animateTo(progress >= (fromBack ? 0.72 : 0.28) ? 1 : 0);
        };
        btn.addEventListener('pointerup', finish);
        btn.addEventListener('pointercancel', finish);
        btn.addEventListener('click', e => {
          e.stopPropagation();
          if (!dragging && !animating && activeId === null && !moved) {
            // 键盘 Enter / 无 pointer 事件环境下兜底触发翻面
            animateTo(fromBack ? 0 : 1);
          }
        });
      }

      bindCorner(btnFront, false);
      bindCorner(btnBack, true);
      paint(0);
      return {
        flipTo: v => animateTo(v ? 1 : 0),
        isFlipped: () => progress >= 0.5,
        getProgress: () => progress,
        destroy() { if (rafId) caf(rafId); if (hoverRaf) caf(hoverRaf); if (dragRaf) caf(dragRaf); },
      };
    }

    function isContainerBoundWith(container, img, cardId = '') {
      const rec = boundStages.get(container);
      if (!rec || !rec.stageEl?.isConnected) return false;
      if (cardId && rec.cardId !== cardId) return false;
      return !img || rec.imgEl === img;
    }

    function mountPolaroidBackOnContainer(img, container, card) {
      if (!img || !container || !card?.polaroidBack) return false;
      const pb = card.polaroidBack;
      const doc = container.ownerDocument || topDoc;
      ensureStyle(doc);

      const existing = boundStages.get(container);
      if (existing && existing.cardId === card.id && existing.imgEl === img && existing.stageEl?.isConnected) {
        return true;
      }
      if (existing?.stageEl?.isConnected) {
        try { existing.api?.destroy?.(); } catch {}
        try {
          if (img.parentNode !== container) container.insertBefore(img, existing.stageEl);
          existing.stageEl.remove();
        } catch {}
      }

      const mk = (tag, cls) => { const el = doc.createElement(tag); if (cls) for (const c of cls.split(' ')) if (c) el.classList.add(c); return el; };
      const stage = mk('div', 'fg-pb-stage');
      stage.setAttribute('data-fg-pb-mode', pb.mode || 'story');

      const shadow = mk('div', 'fg-pb-ground-shadow');
      shadow.setAttribute('aria-hidden', 'true');

      const inner = mk('div', 'fg-flip-inner');

      const front = mk('div', 'fg-face-front');

      const v23 = typeof DirectorDualCore !== 'undefined' ? DirectorDualCore.normalizeV23Pref(cfg?.directorV23) : null;
      const showOrn = v23 ? v23.polaroidFrontOrnament !== false : true;
      const ornament = mk('div', 'fg-front-ornament');
      ornament.setAttribute('data-tone', pb.skin === 'instax' ? 'polaroid' : 'pure');
      ornament.setAttribute('aria-hidden', 'true');
      ornament.hidden = !showOrn;
      ornament.innerHTML = ['tl', 'tr', 'bl'].map(c => `<svg class="fg-orn-corner ${c}" viewBox="0 0 28 28">${CORNER_SVG}</svg>`).join('');

      const back = mk('div', `fg-face-back ${pb.skin === 'instax' ? 'skin-instax' : 'skin-warm'}`);
      back.setAttribute('data-mode', pb.mode || 'story');
      if (pb.mode === 'tcg') back.setAttribute('data-tier', pb.tier === 'SSR' ? 'SSR' : 'UR');
      back.setAttribute('aria-hidden', 'true');
      back.innerHTML = buildBackHtml(pb);

      const shade = mk('div', 'fg-card-shade');
      shade.setAttribute('aria-hidden', 'true');

      const sheen = mk('div', 'fg-card-sheen');
      sheen.setAttribute('aria-hidden', 'true');

      const uid = 'fgpb_' + Chatu8SnsProtocol.fnv1aHex(card.id || String(Date.now())).slice(0, 8);
      const peelSvg = doc.createElementNS ? doc.createElementNS('http://www.w3.org/2000/svg', 'svg') : doc.createElement('svg');
      peelSvg.setAttribute('class', 'fg-peel-svg');
      peelSvg.setAttribute('viewBox', '0 0 136 136');
      peelSvg.setAttribute('aria-hidden', 'true');
      peelSvg.innerHTML = `<defs>` +
        `<linearGradient id="${uid}_p" gradientUnits="userSpaceOnUse" x1="41" y1="42" x2="82" y2="85">` +
        `<stop stop-color="#7d756b"/><stop offset=".19" stop-color="#efe9dc"/><stop offset=".34" stop-color="#fffffb"/>` +
        `<stop offset=".7" stop-color="#dbd7ce"/><stop offset="1" stop-color="#e7e1d2"/></linearGradient>` +
        `<radialGradient id="${uid}_s"><stop stop-color="#140f0b" stop-opacity=".55"/><stop offset=".6" stop-color="#21190f" stop-opacity=".22"/><stop offset="1" stop-color="#291c0f" stop-opacity="0"/></radialGradient>` +
        `</defs><g data-fg-curl-g="1">` +
        `<ellipse cx="65" cy="66" rx="63" ry="47" fill="url(#${uid}_s)" transform="rotate(-45 65 66)"/>` +
        `<path d="M0 100C9 68 68 9 100 0C87 14 79 52 86 80Q88 88 80 86C48 79 15 86 0 100Z" fill="url(#${uid}_p)"/>` +
        `<path class="fg-curl-mark" d="M62 53L64.2 59.8L71 62L64.2 64.2L62 71L59.8 64.2L53 62L59.8 59.8Z"/>` +
        `<path d="M0 100C9 68 68 9 100 0" fill="none" stroke="#fff8e7" stroke-opacity=".66" stroke-width=".8"/>` +
        `</g>`;
      const curlGeom = peelSvg.querySelector('[data-fg-curl-g]') || peelSvg;

      const btnFront = mk('button', 'fg-corner-peel');
      btnFront.type = 'button';
      btnFront.title = '点击或向左上拖拽翻看背签';
      btnFront.setAttribute('aria-label', '翻看卡背盲盒');

      const btnBack = mk('button', 'fg-corner-return-tl');
      btnBack.type = 'button';
      btnBack.title = '点击或向右下拖拽翻回正面';
      btnBack.setAttribute('aria-label', '翻回图片正面');

      const tip = mk('span', 'fg-peel-tip');
      tip.textContent = '右下角翻看背签 ↖';

      const anchorNext = img.nextSibling;
      front.appendChild(img);
      front.appendChild(ornament);
      inner.appendChild(front);
      inner.appendChild(back);
      inner.appendChild(shade);
      inner.appendChild(sheen);
      inner.appendChild(peelSvg);
      stage.appendChild(shadow);
      stage.appendChild(inner);
      stage.appendChild(tip);
      stage.appendChild(btnFront);
      stage.appendChild(btnBack);

      if (anchorNext && anchorNext.parentNode === container) container.insertBefore(stage, anchorNext);
      else if (container.firstChild) container.insertBefore(stage, container.firstChild);
      else container.appendChild(stage);

      container.classList.add('fg-polaroid-back-bound');
      container.setAttribute('data-fg-card-id', card.id);

      const api = createFlipController(stage, { inner, front, back, shade, sheen, shadow, peelSvg, curlGeom, btnFront, btnBack, tip });

      back.addEventListener('click', e => {
        e.stopPropagation();
        const t = e.target;
        const retBtn = t?.closest?.('.fg-pb-return-btn');
        if (retBtn) { api.flipTo(false); return; }
        const rankBtn = t?.closest?.('.fg-pb-tcg-rank');
        if (rankBtn) {
          const next = back.getAttribute('data-tier') === 'UR' ? 'SSR' : 'UR';
          back.setAttribute('data-tier', next);
          rankBtn.textContent = `${next} · FOIL`;
          return;
        }
        const secret = t?.closest?.('.redacted-ink, .fg-scratch-strip');
        if (secret) {
          const on = secret.classList.toggle('is-revealed');
          secret.setAttribute('aria-pressed', String(on));
        }
      });

      boundStages.set(container, { cardId: card.id, imgEl: img, stageEl: stage, api });
      return true;
    }

    function syncOrnamentVisibility(show) {
      try {
        const docs = [topDoc];
        if (typeof document !== 'undefined' && document !== topDoc) docs.push(document);
        for (const d of docs) {
          if (!d?.querySelectorAll) continue;
          for (const el of d.querySelectorAll('.fg-front-ornament')) el.hidden = !show;
        }
      } catch {}
    }

    return {
      MODE_META,
      mountPolaroidBackOnContainer,
      isContainerBoundWith,
      syncOrnamentVisibility,
      buildBackHtml,
      formatRichBackText,
    };
  })();
