  // ==================== 全载体斜对角整卡翻面盲盒背签 (<polaroid_back>) 渲染与物理引擎 (integrations/chatu8-polaroid-back.js) ====================
  const Chatu8PolaroidBackRuntime = (() => {
    const PB_CSS = __INJECTED_POLAROID_BACK_CSS__;
    const STYLE_ID = 'fg_polaroid_back_style_v1';
    const boundStages = new WeakMap();

    const MODE_META = Object.freeze({
      story: { serial: 'BACK-NOTE · STORY', defaultBadge: '📌 镜头外微缩故事', hint: '点黑条透光看真心话' },
      duet: { serial: 'DUET · TWO-INK BANTER', defaultBadge: '💬 双人抢笔互怼', hint: '双色笔迹 · 点黑条显字' },
      ng: { serial: 'NG CUT · BEHIND THE SCENES', defaultBadge: '🎬 片场喊咔花絮', hint: '幕后破功实录' },
      tcg: { serial: 'COLLECTOR FOIL · APPRAISAL', defaultBadge: '✨ SSR·闪卡鉴定', hint: '点角标切换 UR/SSR' },
      market: { serial: 'FLEAMARKET · URGENT SALE', defaultBadge: '🏷️ 异界闲鱼急出', hint: '黑市二手鉴定贴' },
      scratch: { serial: 'LUCKY TICKET · SCRATCH', defaultBadge: '🪙 命运刮刮乐暗签', hint: '点击或轻划刮开银粉' },
    });

    const corners = ['tl', 'tr', 'bl', 'br'];
    const prefs = () => typeof DirectorDualCore === 'undefined' ? {} : DirectorDualCore.normalizeV23Pref(cfg?.directorV23);
    const clamp = v => Math.max(0, Math.min(1, v));
    let heldStageApi, observer, holdOverride;

    function onIntersection(entries) {
      for (const e of entries) {
        if (!e.isIntersecting && heldStageApi?.stage === e.target) heldStageApi.flatten(true);
      }
    }

    function isHoldEnabled() {
      return holdOverride ?? (prefs().polaroidBackHold === true);
    }

    function syncHoldEnabled(enabled) {
      const on = enabled === true;
      // 导演台已经写回时继续跟随配置，独立调用也能立即切换。
      holdOverride = on === (prefs().polaroidBackHold === true) ? undefined : on;
      if (!on) heldStageApi?.flatten();
    }

    function ensureStyle(doc) {
      const el = doc.getElementById?.(STYLE_ID);
      if (el) { if (el.textContent !== PB_CSS) el.textContent = PB_CSS; return; }
      const st = doc.createElement('style');
      st.id = STYLE_ID;
      st.textContent = PB_CSS;
      (doc.head || doc.documentElement || doc.body)?.appendChild(st);
    }

    function formatRichBackText(raw, isScratchLine = false) {
      const safe = escapeHtml(String(raw || ''));
      const wrap = text => isScratchLine
        ? `<button type="button" class="fg-scratch-strip" aria-pressed="false"><span class="fg-scratch-foil">🪙 点击或轻划刮开银粉涂层</span><span class="fg-scratch-secret">${text}</span></button>`
        : `<button type="button" class="redacted-ink" aria-pressed="false" title="点击透光显字"><span class="ink-mask"></span><span class="ink-secret">${text}</span></button>`;
      return (isScratchLine && !safe.includes('~~') ? wrap(safe) : safe.replace(/~~([^~]+)~~/g, (_, s) => wrap(s)))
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

    function isContainerBoundWith(container, img, cardId = '') {
      const rec = boundStages.get(container);
      return !!rec?.stage.isConnected && (!cardId || rec.id === cardId) && (!img || rec.img === img);
    }

    function mountPolaroidBackOnContainer(img, container, card, ctx, floor) {
      if (!img || !container || !(card?.polaroidBack || card?.doubleBack)) return false;
      const { id, doubleBack:d } = card, pb = d || card.polaroidBack;
      const old = boundStages.get(container);
      if (old?.id === id && old.rev === d?.backRevision && isContainerBoundWith(container, img)) return true;
      old?.dispose();
      if (old?.stage.parentNode === container) {
        if (img.parentNode !== container) container.insertBefore?.(img, old.stage);
        old.stage.remove();
      }
      const doc = container.ownerDocument || topDoc;
      ensureStyle(doc);
      function make(cls, tag = 'div') {
        const el = doc.createElement(tag);
        el.classList.add(...cls.split(' '));
        return el;
      }
      const stage = make('fg-pb-stage'), inner = make('fg-flip-inner'), front = make('fg-face-front');
      const skin = pb.skin === 'instax' ? 'instax' : 'warm', back = make(d ? 'fg-face-back' : 'fg-face-back skin-' + skin);
      const orn = make('fg-front-ornament'), shd = make('fg-pb-ground-shadow'), sheen = make('fg-card-sheen');
      const edgeX = make('fg-card-edge'), edgeY = make('fg-card-edge vertical'), tip = make('fg-peel-tip', 'span');
      const folds = [], lines = [];
      const mode = d ? 'double' : (pb.mode || 'story');
      stage.setAttribute('data-fg-pb-mode', mode);
      stage.dataset.fgPbMode = mode;
      stage.dataset.fgPbHeld = '0';
      if (!d) stage.dataset.skin = skin;
      orn.hidden = prefs().polaroidFrontOrnament === false;
      orn.setAttribute('aria-hidden', 'true');
      back.setAttribute('data-mode', mode);
      if (pb.mode === 'tcg') back.setAttribute('data-tier', pb.tier === 'SSR' ? 'SSR' : 'UR');
      if (!d) back.innerHTML = buildBackHtml(pb);
      tip.textContent = '点按或拖动任意角翻面';
      const next = img.parentNode === container && img.nextSibling;
      front.append(img, orn);
      inner.append(front, back, sheen);
      stage.append(shd, edgeX, edgeY, inner, tip);
      corners.forEach((c, i) => {
        const line = make('fg-orn-corner ' + c, 'i'), fold = make('fg-peel ' + c), btn = make('fg-corner-hit ' + c, 'button');
        fold.setAttribute('aria-hidden', 'true');
        lines.push(line);
        folds.push(fold);
        orn.appendChild(line);
        inner.appendChild(fold);
        btn.type = 'button';
        btn.setAttribute('data-corner', c);
        btn.title = ['左上', '右上', '左下', '右下'][i] + '角翻面';
        btn.setAttribute('aria-label', btn.title);
        stage.appendChild(btn);
        bind(btn, i);
      });
      if (next && container.insertBefore) container.insertBefore(stage, next);
      else container.appendChild(stage);
      container.classList.add('fg-polaroid-back-bound');
      container.setAttribute('data-fg-card-id', id);

      let origin = false, corner = 3, u = 0, drag, frame, hot, reduced, grip = 28, pTmr;
      let W, H, x, y;
      const api = { id, img, stage, flatten, rev:d?.backRevision,
        reveal:() => api.double?.reveal(),
        flipToBack() { if (!u) { corner = 3; measure(); } animate(origin ? 0 : 1); },
        returnFront() { if (!u) { corner = 0; measure(); } animate(origin ? 1 : 0); },
        destroy() { if (boundStages.get(container) === api) unmountPolaroidBackFromContainer(container); },
        dispose() { api.double?.destroy(); clearTimeout(pTmr); drag?.release(); stop(); unlock(); } };
      boundStages.set(container, api);
      const raf = fn => topWin.requestAnimationFrame?.(fn) ?? setTimeout(() => fn(Date.now()), 16);
      function stop() {
        if (frame != null) {
          if (topWin.cancelAnimationFrame) topWin.cancelAnimationFrame(frame);
          else clearTimeout(frame);
          frame = null;
        }
      }
      function measure() {
        let rect;
        try { rect = stage.getBoundingClientRect?.(); } catch {}
        W = rect?.width || stage.clientWidth || 380;
        H = rect?.height || stage.clientHeight || 540;
        x = corner % 2 ? -1 : 1;
        y = corner < 2 ? 1 : -1;
        try { reduced = topWin.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches; } catch {}
      }

      function clipCorner(i, size) {
        if (!(size > 0.5)) return 'none';
        const s = `${size.toFixed(1)}px`, m = `calc(100% - ${s})`;
        const a = i ? '0' : s, b = i === 1 ? m : '100%', c = i === 1 ? s : '0';
        const d = i === 3 ? m : '100%', e = i === 2 ? s : '0', f = i === 2 ? m : '100%';
        return `polygon(${a} 0,${b} 0,100% ${c},100% ${d},${d} 100%,${e} 100%,0 ${f},0 ${a})`;
      }

      function curl(i, size) {
        if (hot !== i) {
          if (hot != null) {
            folds[hot].style.transform = 'scale(0)';
            lines[hot].classList.remove('tucked');
          }
          hot = i;
          stage.dataset.fgPbCorner = corners[i];
          lines[i].classList.add('tucked');
        }
        folds[i].style.transform = `scale(${(i % 2 ? -size : size) / 100},${(i < 2 ? size : -size) / 100})`;
        inner.style.clipPath = clipCorner(i, size);
      }

      function paint() {
        const past = u >= .5, onBack = origin !== past;
        const d = past ? 1 - u : u;
        const side = past ? -1 : 1;
        const moving = d > 0;
        const face = onBack ? 'back' : 'front';
        if (stage.dataset.fgPbFace !== face) {
          stage.dataset.fgPbFace = face;
          front.style.visibility = onBack ? 'hidden' : 'visible';
          back.style.visibility = onBack ? 'visible' : 'hidden';
          back.setAttribute('aria-hidden', String(!onBack));
          api.double?.onFaceChange?.(onBack);
        }
        stage.classList.toggle('moving', moving && heldStageApi !== api);
        tip.hidden = moving || onBack;
        // 卷起处只有相纸底色，正反面共用同一条起卷和落地曲线。
        const base = past ? 28 : grip;
        curl(past ? 3 - corner : corner, (base + (88 - base) * clamp(d / .15)) * clamp((.38 - d) / .21));
        edgeX.hidden = edgeY.hidden = !moving;
        inner.style.opacity = d >= .4999 ? '0' : '';
        if (!moving) {
          inner.style.transform = shd.style.transform = edgeX.style.transform = edgeY.style.transform = sheen.style.transform = 'none';
          sheen.style.opacity = shd.style.opacity = '0';
          return;
        }
        const lift = Math.sin(Math.PI * u), angle = side * d * 180;
        const pose = `translate(${x * 12 * lift}px,${y * 12 * lift}px) perspective(1480px) rotate3d(${-y * W},${x * H},0,${angle.toFixed(2)}deg)`;
        inner.style.transform = pose + ` translateZ(${1.5 * lift}px)`;
        const trim = 20 * (1 - lift ** 4);
        edgeX.style.transform = pose + ` translateY(${-side * y * H / 2}px) rotateX(90deg) scaleX(${1 - trim / W})`;
        edgeY.style.transform = pose + ` translateX(${-side * x * W / 2}px) rotateY(90deg) scaleY(${1 - trim / H})`;
        edgeX.style.opacity = edgeY.style.opacity = String(lift * lift);
        shd.style.opacity = String(.82 * lift);
        shd.style.transform = `translate(${12 * lift}px,${24 * lift}px) scale(${1 - .1 * lift})`;
        sheen.style.opacity = String(.86 * lift);
        sheen.style.backgroundPosition = `${u * 100}% ${u * 100}%`;
        sheen.style.transform = `scale(${-x},${-y})`;
      }

      function unlock() {
        if (heldStageApi !== api) return;
        heldStageApi = null;
        stage.classList.remove('is-held');
        stage.dataset.fgPbHeld = '0';
        observer?.disconnect?.();
        observer?.takeRecords?.();
      }

      function animate(target, snap = false) {
        stop();
        const flat = !target || target === 1;
        if (flat) unlock();
        const start = u, delta = target - start;
        const duration = snap || reduced || Math.abs(delta) < .001 ? 0 : Math.max(140, 540 * Math.abs(delta));
        let t0;
        function tick(now = Date.now()) {
          t0 ??= now;
          const t = duration ? clamp((now - t0) / duration) : 1;
          u = t < 1 ? start + delta * t * t * (3 - 2 * t) : target;
          if (t === 1 && flat) {
            if (target) origin = !origin;
            u = 0;
            grip = 28;
            corner = origin ? 0 : 3;
            if (origin) api.reveal();
          }
          paint();
          frame = t < 1 ? raf(tick) : null;
        }
        if (duration) frame = raf(tick);
        else tick();
      }

      function flatten(snap = false) {
        animate(u >= .5 ? 1 : 0, Boolean(snap));
      }

      function hold() {
        heldStageApi?.flatten();
        heldStageApi = api;
        stage.classList.add('is-held');
        stage.dataset.fgPbHeld = '1';
        try {
          if (topWin.IntersectionObserver) {
            observer ??= new topWin.IntersectionObserver(onIntersection);
            observer.observe(stage);
          }
        } catch {}
        const a = u * 180;
        animate(a >= 76 && a <= 104 ? (u < .5 ? .4 : .6) : u);
      }

      function begin(i) {
        if (drag || (frame != null && heldStageApi !== api)) return false;
        if (heldStageApi !== api) {
          heldStageApi?.flatten();
          corner = i;
        } else if (i !== corner && i !== 3 - corner) {
          flatten();
          return false;
        }
        stop();
        measure();
        return true;
      }

      // 以按下点为零点。对角续拖时保留原轴，向内拖动自然减小 u。
      function sample(e) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!Number.isFinite(dx + dy)) return;
        if (Math.hypot(dx, dy) > 6) drag.moved = true;
        if (!drag.moved) return;
        const p = clamp(drag.start + (x * dx + y * dy) / (W + H));
        const dt = e.timeStamp - drag.time;
        if (p !== u || dt > 90) {
          drag.velocity = dt > 0 ? (p - u) * 1000 / dt : 0;
          drag.time = e.timeStamp;
          u = p;
        }
      }

      function bind(btn, i) {
        const hover = active => {
          if (drag || frame != null || heldStageApi === api) return;
          stage.classList.add('peel-anim');
          clearTimeout(pTmr);
          pTmr = setTimeout(() => stage.classList.remove('peel-anim'), 220);
          grip = active ? 40 : 28;
          curl(active ? i : origin ? 0 : 3, grip);
        };
        btn.addEventListener('pointerenter', () => hover(true));
        btn.addEventListener('pointerleave', () => hover(false));
        btn.addEventListener('pointerdown', e => {
          e.preventDefault?.();
          e.stopPropagation?.();
          if (e.button > 0 || !begin(i)) return;
          drag = { btn, release, id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, velocity: 0, start: u };
          unlock();
          if (!u) {
            grip = 40;
            curl(i, grip);
          }
          try {
            if (btn.setPointerCapture) {
              btn.setPointerCapture(e.pointerId);
              if (btn.hasPointerCapture?.(e.pointerId) !== false) return;
            }
          } catch {}
          // 旧宿主不支持捕获时，移出三角形仍能在文档上收尾。
          track(doc, 'addEventListener');
        });
        const active = e => drag?.btn === btn && e.pointerId === drag.id;
        function move(e) {
          if (!active(e)) return;
          sample(e);
          if (drag.moved && frame == null) frame = raf(() => { frame = null; paint(); });
        }
        function release() {
          const d = drag;
          drag = null;
          stop();
          track(doc, 'removeEventListener');
          try { btn.releasePointerCapture?.(d.id); } catch {}
          return d;
        }
        function finish(e) {
          if (!active(e)) return;
          sample(e);
          const { moved, velocity } = release();
          if (!moved) return animate(i === corner ? 1 : 0);
          paint();
          if (isHoldEnabled()) {
            if (velocity < -1.35) return animate(0);
            if (u >= 0.08 && u <= 0.82 && velocity <= 1.35) return hold();
          }
          animate(u >= 0.28 || velocity > 1.35 ? 1 : 0);
        }
        function cancel(e) {
          if (!active(e)) return;
          const { start } = release();
          if (start && isHoldEnabled()) { u = start; hold(); }
          else animate(0);
        }
        function track(el, method) {
          el[method]('pointermove', move);
          el[method]('pointerup', finish);
          el[method]('pointercancel', cancel);
        }
        track(btn, 'addEventListener');
        btn.addEventListener('lostpointercapture', cancel);
        btn.addEventListener('click', e => {
          e.stopPropagation?.();
          if ((!e.detail || !topWin.PointerEvent) && begin(i)) animate(i === corner ? 1 : 0);
        });
      }

      const settle = () => { if (heldStageApi === api) flatten(); };
      // 捕获缺失时，按下角标、松在卡内会让浏览器向舞台补发 click。
      let fromCorner;
      stage.addEventListener('pointerdown', e => { fromCorner = !!e.target?.closest?.('.fg-corner-hit'); }, true);
      stage.addEventListener('scroll', settle, true);
      stage.addEventListener('wheel', settle, { passive: true });
      stage.addEventListener('click', e => {
        const fc = fromCorner;
        fromCorner = false;
        if (fc && e.detail) return e.stopPropagation?.();
        if (heldStageApi === api) { e.stopPropagation?.(); flatten(); }
      });
      function onBackClick(e) {
        e.stopPropagation?.();
        const btn = e.target?.closest?.('button');
        if (btn?.classList.contains('fg-pb-return-btn')) {
          api.returnFront();
          return;
        }
        settle();
        if (btn?.classList.contains('fg-pb-tcg-rank')) {
          const tier = back.getAttribute('data-tier') === 'UR' ? 'SSR' : 'UR';
          back.setAttribute('data-tier', tier);
          btn.textContent = tier + ' · FOIL';
        } else if (btn) btn.setAttribute('aria-pressed', String(btn.classList.toggle('is-revealed')));
      }
      if (d) api.double = Chatu8DoubleImageRuntime.mount(back,card,api,ctx,floor);
      else {
        back.addEventListener('click', onBackClick);
        for (const btn of back.querySelectorAll('button')) btn.addEventListener('click', onBackClick);
      }
      paint();
      return true;
    }

    function unmountPolaroidBackFromContainer(container) {
      if (!container) return false;
      const old = boundStages.get(container);
      old?.dispose();
      boundStages.delete(container);
      const st = old?.stage || container.querySelector?.('.fg-pb-stage');
      const im = old?.img || st?.querySelector?.('.fg-face-front > img') || st?.querySelector?.('img');
      if (st?.parentNode === container) {
        if (im && im.parentNode !== container) { im.style.visibility = ''; container.insertBefore?.(im, st); }
        st.remove();
      }
      const cl = container.classList;
      cl?.remove?.('fg-polaroid-back-bound');
      if (!cl?.contains?.('fg-sns-bound') && !cl?.contains?.('fg-folio-bound')) container.removeAttribute?.('data-fg-card-id');
      return true;
    }

    function unmountAllPolaroidBacks(docs) {
      for (const d of new Set([topDoc, ...(docs || [])].filter(Boolean))) {
        try {
          for (const c of (d.querySelectorAll?.('.fg-polaroid-back-bound') || [])) unmountPolaroidBackFromContainer(c);
          d.getElementById?.(STYLE_ID)?.remove?.();
          d.getElementById?.('fg_db_css')?.remove?.();
        } catch {}
      }
    }

    function syncOrnamentVisibility(show) {
      for (const d of new Set([topDoc, typeof document !== 'undefined' ? document : null].filter(Boolean))) {
        try { for (const el of (d.querySelectorAll?.('.fg-front-ornament') || [])) el.hidden = !show; } catch {}
      }
    }

    return {
      getStage:c => boundStages.get(c), MODE_META,
      mountPolaroidBackOnContainer,
      unmountPolaroidBackFromContainer,
      unmountAllPolaroidBacks,
      isContainerBoundWith,
      syncOrnamentVisibility,
      syncHoldEnabled,
      buildBackHtml,
      formatRichBackText,
    };
  })();
