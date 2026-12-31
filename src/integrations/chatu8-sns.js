  // ==================== 智绘姬 <sns_replies> 无侵入无缝推文卡片引擎 (integrations/chatu8-sns.js) ====================
  const Chatu8SnsRuntime = (() => {
    const Store = Chatu8SnsStore, Protocol = Chatu8SnsProtocol, Double = Chatu8DoubleImageRuntime;
    const SNS_HOST_CSS = __INJECTED_SNS_HOST_CSS__;
    const SNS_THREAD_CSS = __INJECTED_SNS_THREAD_CSS__;
    const STYLE_ID = 'fg_sns_card_style_v1';
    const FOLD_THRESHOLD = 3;
    const BATCH_TTL_MS = 10 * 60 * 1000;
    const MAX_BATCHES = 32;
    const BLUE_V_PATH = 'M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z';

    let active = false;
    let snsEpoch = 0;
    let snsAbort = null;
    let unsubs = [];
    let retryTimers = [];
    let hydrateTimers = [];
    const imgRespTimers = new Set();
    let spanReplaceObserver = null;
    const watchedSpans = new Set();
    let rafHandle = 0;
    let pendingImgQueue = new Set();
    let sampleCanvas = null;
    let hasWork = false;
    let activeChatKey = '';
    const attachedDocs = new Set();
    const styledDocs = new Set();
    const reqMetaMap = new Map();       // llmRequestId -> { chatKey, epoch, ts }
    const pendingBatches = new Map();   // batchId -> { chatKey, epoch, createdAt, blocks }
    const boundContainers = new WeakMap(); // container -> { cardId, boundSrc, threadEl, imgEl, mesId }
    const stats = { domScans: 0, mounts: 0, themeSamples: 0, ignoredAmbiguous: 0 };

    const isEnabled = () => Boolean(cfg && cfg.enableSnsReplies !== false);
    const hasCardPayload = x => Boolean(x && (x.folio || x.sns || x.polaroidBack || x.doubleBack));
    const pruneMap = (m, pred) => {
      for (const [k, v] of m) if (pred(v)) m.delete(k);
      while (m.size > MAX_BATCHES) m.delete(m.keys().next().value);
    };
    function pruneStaleBatches() {
      const now = Date.now();
      pruneMap(pendingBatches, b => now - b.createdAt > BATCH_TTL_MS || b.blocks.every(x => !hasCardPayload(x) || x.bound));
      pruneMap(reqMetaMap, m => now - m.ts > BATCH_TTL_MS);
    }
    function refreshHasWorkFlag(ctx = stAdapter.getContext()) {
      if (pendingBatches.size > 0) return (hasWork = true);
      const chat = ctx?.chat;
      if (Array.isArray(chat)) {
        for (let i = chat.length - 1; i >= 0; i--) {
          const m = chat[i];
          if (m?.extra?.fg_sns_replies?.cards?.length || (Array.isArray(m?.swipe_info) && m.swipe_info.some(s => s?.extra?.fg_sns_replies?.cards?.length))) return (hasWork = true);
        }
      }
      return (hasWork = false);
    }
    function ensureHostStyle(doc, withThread = false) {
      if (!doc?.head || (styledDocs.has(doc) && doc.getElementById?.(STYLE_ID))) return;
      if (!doc.getElementById?.(STYLE_ID)) {
        const st = Object.assign(doc.createElement('style'), { id: STYLE_ID, textContent: withThread ? (SNS_HOST_CSS + '\n' + SNS_THREAD_CSS) : SNS_HOST_CSS });
        doc.head.appendChild(st);
      }
      styledDocs.add(doc);
    }
    function detectBottomEdgeTheme(img, fallback = 'light') {
      try {
        const w = img?.naturalWidth || 0, h = img?.naturalHeight || 0;
        if (!w || !h) return fallback || 'light';
        const doc = img.ownerDocument || topDoc;
        if (!sampleCanvas || sampleCanvas.ownerDocument !== doc) sampleCanvas = Object.assign(doc.createElement('canvas'), { width: 3, height: 1 });
        const c2 = sampleCanvas.getContext?.('2d', { willReadFrequently: true });
        if (!c2) return fallback || 'light';
        const y = Math.max(0, h - 3);
        [0.15, 0.5, 0.85].forEach((r, i) => c2.drawImage(img, Math.floor(w * r), y, 1, 1, i, 0, 1, 1));
        const d = c2.getImageData(0, 0, 3, 1).data;
        const lums = [0, 4, 8].map(o => 0.2126 * d[o] + 0.7152 * d[o + 1] + 0.0722 * d[o + 2]).sort((a, b) => a - b);
        stats.themeSamples++;
        return lums[1] < 145 ? 'dark' : 'light';
      } catch { sampleCanvas = null; return fallback || 'light'; }
    }
    function createBlueVIcon(doc) {
      if (typeof doc.createElementNS !== 'function') return elText(doc, 'span', 'sns-v', '✓');
      const ns = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(ns, 'svg'), p = doc.createElementNS(ns, 'path');
      svg.setAttribute('class', 'sns-v'); svg.setAttribute('viewBox', '0 0 22 22'); svg.setAttribute('aria-hidden', 'true');
      p.setAttribute('d', BLUE_V_PATH); svg.appendChild(p); return svg;
    }

    function elText(doc, tag, cls, txt) {
      const n = doc.createElement(tag);
      if (cls) {
        n.className = cls;
        for (const c of cls.split(/\s+/)) if (c) n.classList?.add(c);
      }
      if (txt !== undefined && txt !== null) n.textContent = String(txt);
      return n;
    }

    function buildThreadElement(doc, card, { imgSrc = '', getImgSrc = null, getImgEl = null, inAlbum = false, double = null } = {}) {
      const host = elText(doc, 'div', 'fg-sns-thread');
      host.dataset.cardId = card.id;

      // 隔离评论区交互，防止冒泡到智绘姬图片双击重绘/预览/右键
      const stopEv = (e) => { e.stopPropagation(); };
      for (const ev of ['click', 'dblclick', 'mousedown', 'touchstart', 'contextmenu']) {
        host.addEventListener(ev, stopEv, ev === 'touchstart' ? { passive: true } : false);
      }

      let root = host;
      const canShadow = typeof host.attachShadow === 'function';
      if (canShadow) {
        root = host.attachShadow({ mode: 'open' });
        const st = doc.createElement('style');
        st.textContent = SNS_THREAD_CSS;
        root.appendChild(st);
      } else {
        ensureHostStyle(doc, true);
      }

      const sns = card.sns;
      const pref = Store.getPrefSync(card.id);
      const likedSet = new Set(pref.liked || []);

      const resolveImgSrc = () => String((typeof getImgSrc === 'function' ? getImgSrc() : '') || imgSrc || '').trim();
      let rebindDouble = null;
      const mountTools = (right, titleFallback) => {
        if (inAlbum || typeof Chatu8BoundVault === 'undefined') return;
        let savedId = '', saving = false, dbLink = null;
        const saveBtn = elText(doc, 'button', 'sns-toolbtn', '☆ 收藏');
        saveBtn.type = 'button';
        saveBtn.title = '收藏图文到绑定相册';
        const setSavedUi = (id) => {
          savedId = id || '';
          saveBtn.classList.toggle('is-saved', Boolean(savedId));
          saveBtn.textContent = savedId ? '⭐ 已藏' : '☆ 收藏';
        };
        rebindDouble = d => { dbLink = d?.bindSave?.(saveBtn) || null; };
        rebindDouble(double);
        saveBtn.addEventListener('click', async (e) => {
          e.stopPropagation(); if (saving) return; saving = true;
          try {
            if (dbLink) { await dbLink.tog(e); return; }
            if (savedId) { await Chatu8BoundVault.removeCard(savedId); setSavedUi(''); showToast('已从图文相册移除'); }
            else if (card.doubleBack) { const r = await (Chatu8BoundVault.toggleCollectDouble || Chatu8BoundVault.collectDouble)(card, getImgEl(), saveBtn, Boolean(savedId)); if (r !== null) setSavedUi(r ? (r.id || '1') : ''); }
            else {
              const liveUrl = resolveImgSrc();
              if (!liveUrl) { showToast('图片尚未加载完成，请稍候再点收藏', true); return; }
              const imgNode = typeof getImgEl === 'function' ? getImgEl() : null;
              const persistUrl = Chatu8BoundVault.snapshotBlobImg ? Chatu8BoundVault.snapshotBlobImg(imgNode, liveUrl) : liveUrl;
              const saved = await Chatu8BoundVault.saveCard({
                cardId: card.id || '', characterId: stAdapter.getContext()?.characterId ?? '', carrierType: 'sns',
                imgUrl: persistUrl, size: card.size || '832x1216', title: titleFallback || '推文收藏',
                rawFrontendXml: Protocol.serializeSnsRepliesToXml(sns), isBonusEgg: Boolean(card.isBonusEgg),
              });
              if (saved) { setSavedUi(saved.id); showToast('⭐ 已收藏推文图文至相册'); }
              else showToast('收藏失败：未获取到有效图片地址', true);
            }
          } catch (err) { showToast('收藏失败：' + (err?.message || err), true); }
          finally { saving = false; }
        });
        const initUrl = resolveImgSrc();
        if (card.doubleBack) host.addEventListener('pointerenter', () => { dbLink?.hyd?.(); }, { once: true });
        else if (initUrl || card.id) {
          Chatu8BoundVault.findByUrl(initUrl, 'sns', card.id || '').then(hit => { if (hit && host.isConnected) setSavedUi(hit.id); }).catch(() => {});
        }
        right.appendChild(saveBtn);
        if (typeof Chatu8FolioRuntime !== 'undefined') {
          const albBtn = Object.assign(elText(doc, 'button', 'sns-toolbtn', '📖 相册'), { type: 'button', title: '打开图文绑定相册' });
          albBtn.addEventListener('click', (e) => { e.stopPropagation(); Chatu8FolioRuntime.openBoundAlbumModal(); });
          right.appendChild(albBtn);
        }
      };
      const appendWho = (box, u) => box.append(
        elText(doc, 'span', 'sns-name', u.name), ...(u.verified ? [createBlueVIcon(doc)] : []),
        ...(u.handle ? [elText(doc, 'span', 'sns-handle', u.handle)] : []),
        elText(doc, 'span', 'sns-dot', '·'), elText(doc, 'span', 'sns-time', u.time),
      );

      if (sns.poster || (!inAlbum && (card.isBonusEgg || sns.replies?.length))) {
        const p = sns.poster, metaBar = elText(doc, 'div', 'sns-meta'), left = elText(doc, 'span', 'sns-poster'), right = elText(doc, 'span', 'sns-poster');
        if (card.isBonusEgg) left.appendChild(elText(doc, 'span', 'sns-bonus-pill', '🎲 番外特典'));
        if (p) { appendWho(left, p); right.appendChild(elText(doc, 'span', '', p.stats)); }
        mountTools(right, p?.name || (card.isBonusEgg ? '番外推文' : '推文收藏'));
        metaBar.append(left, right); root.appendChild(metaBar);
      }

      const replies = sns.replies || [];
      if (replies.length > 0) {
        const list = elText(doc, 'div', 'sns-list'), expanded = Boolean(pref.expanded), likeButtons = [];
        const unfold = () => { for (const f of (list.querySelectorAll?.('.is-folded') || [])) f.classList.remove('is-folded'); root.querySelector?.('.sns-more')?.remove?.(); };

        replies.forEach((r, idx) => {
          const item = elText(doc, 'div', 'sns-item' + (!expanded && idx >= FOLD_THRESHOLD ? ' is-folded' : '')), head = elText(doc, 'div', 'sns-head');
          appendWho(head, r); item.appendChild(head);
          if (r.replyTo) { const rt = elText(doc, 'div', 'sns-replyto', '回复 '); rt.appendChild(elText(doc, 'span', '', r.replyTo)); item.appendChild(rt); }
          item.appendChild(elText(doc, 'div', 'sns-body', r.text));
          const acts = elText(doc, 'div', 'sns-acts'), isLiked = likedSet.has(idx);
          const likeBtn = Object.assign(doc.createElement('button'), { type: 'button', className: 'sns-likebtn' + (isLiked ? ' liked' : '') });
          likeBtn.dataset.replyIdx = String(idx); likeBtn.dataset.baseLikes = String(r.likesNum);
          const ic = elText(doc, 'span', 'lk-ic', isLiked ? '♥' : '♡'), num = elText(doc, 'span', 'lk-num', String(isLiked ? r.likesNum + 1 : r.likesNum));
          likeBtn.append(ic, num);
          likeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const on = !likeBtn.classList.contains('liked');
            likeBtn.classList.toggle('liked', on); ic.textContent = on ? '♥' : '♡'; num.textContent = String(on ? r.likesNum + 1 : r.likesNum);
            if (on) likedSet.add(idx); else likedSet.delete(idx);
            Store.savePref(card.id, { ...Store.getPrefSync(card.id), liked: [...likedSet] });
          });
          likeButtons.push({ idx, likeBtn, ic, num, base: r.likesNum });
          acts.append(elText(doc, 'span', '', '💬'), elText(doc, 'span', '', '🔁'), likeBtn);
          item.appendChild(acts); list.appendChild(item);
        });
        root.appendChild(list);

        if (!expanded && replies.length > FOLD_THRESHOLD) {
          const moreBtn = Object.assign(elText(doc, 'button', 'sns-more', `展开另外 ${replies.length - FOLD_THRESHOLD} 条角色回复`), { type: 'button' });
          moreBtn.addEventListener('click', (e) => { e.stopPropagation(); unfold(); Store.savePref(card.id, { ...Store.getPrefSync(card.id), expanded: true }); });
          root.appendChild(moreBtn);
        }

        const hydrate = () => Store.loadPref(card.id).then((loaded) => {
          if (!host.isConnected || !loaded) return;
          if (Array.isArray(loaded.liked) && loaded.liked.length) {
            for (const lb of likeButtons) if (loaded.liked.includes(lb.idx) && !lb.likeBtn.classList.contains('liked')) {
              likedSet.add(lb.idx); lb.likeBtn.classList.add('liked'); lb.ic.textContent = '♥'; lb.num.textContent = String(lb.base + 1);
            }
          }
          if (loaded.expanded) unfold();
        }).catch(() => {});
        if (card.doubleBack) host.addEventListener('pointerenter',hydrate,{once:true});
        else hydrate();
      }

      host._rebindDouble = d => rebindDouble?.(d);
      return host;
    }

    function applyVisualCalibration(img, container, card, ctx, mesId) {
      if (!img || !container) return;
      const w = img.naturalWidth || 0;
      const h = img.naturalHeight || 0;
      if (w && h) {
        container.setAttribute('data-orient', w > h ? 'landscape' : 'portrait');
        const theme = detectBottomEdgeTheme(img, card.theme || 'light');
        container.classList.toggle('theme-dark', theme === 'dark');
        container.classList.toggle('theme-light', theme !== 'dark');
        if (card.theme !== theme) {
          card.theme = theme;
          if (ctx && mesId >= 0) Store.updateMessageCardTheme(ctx, mesId, card.id, theme);
        }
      }
    }

    function buildSnsPreviewCard(doc, imgUrl, snsData, opts = {}) {
      const box = doc.createElement('div');
      box.className = 'st-chatu8-image-container fg-sns-bound st-chatu8-sns-card theme-dark';
      box.style.cssText = 'width:100%;max-width:430px;margin:0 auto;border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,.15);background:#15181e;';
      const img = doc.createElement('img');
      img.src = imgUrl;
      img.style.cssText = 'width:100%;display:block;';
      box.appendChild(img);
      if (snsData) {
        box.appendChild(buildThreadElement(doc, { id: 'al_' + Protocol.fnv1aHex(imgUrl), sns: snsData, isBonusEgg: Boolean(opts.isBonusEgg) }, { imgSrc: imgUrl, inAlbum: true }));
      }
      return box;
    }

    function unmountCardFromContainer(container) {
      if (!container) return;
      if (container.classList?.contains?.('fg-polaroid-back-bound') && typeof Chatu8PolaroidBackRuntime !== 'undefined') {
        Chatu8PolaroidBackRuntime.unmountPolaroidBackFromContainer?.(container);
      }
      if (container.classList?.contains?.('fg-sns-bound')) {
        boundContainers.get(container)?.disconnectSrc?.();
        boundContainers.delete(container);
        for (const t of Array.from(container.children || []).filter(el => el.classList?.contains?.('fg-sns-thread'))) t.remove();
        container.classList.remove('fg-sns-bound', 'st-chatu8-sns-card', 'theme-light', 'theme-dark');
        container.removeAttribute('data-orient');
      }
      if (container.classList?.contains?.('fg-folio-bound')) {
        for (const h of Array.from(container.children || []).filter(el => el.classList?.contains?.('fg-folio-host'))) h.remove();
        container.classList.remove('fg-folio-bound');
        container.removeAttribute('data-orient');
      }
      container.removeAttribute?.('data-fg-card-id');
    }

    function reclaimCardFromOtherContainers(cardId, selfC, mesEl) {
      if (!cardId) return;
      for (const el of queryFloorAll(mesEl, '.st-chatu8-image-container', selfC?.ownerDocument)) {
        if (el !== selfC && el.getAttribute?.('data-fg-card-id') === cardId) unmountCardFromContainer(el);
      }
    }

    function mountCardOnContainer(img, container, card, ctx, mesId) {
      if (!img || !container || !card) return false;
      const mountFolio = card.folio && typeof Chatu8FolioRuntime !== 'undefined';
      if (mountFolio) {
        const ok = Chatu8FolioRuntime.mountFolioOnContainer(img, container, card, ctx, mesId);
        if (ok) { container.setAttribute('data-fg-card-id', card.id); watchBoundSpan(container.closest?.('.st-chatu8-image-span')); stats.mounts++; }
        return ok;
      }
      let mountedBack = false;
      if ((card.polaroidBack || card.doubleBack) && typeof Chatu8PolaroidBackRuntime !== 'undefined') {
        mountedBack = Chatu8PolaroidBackRuntime.mountPolaroidBackOnContainer(img, container, card, ctx, mesId);
        if (mountedBack) {
          watchBoundSpan(container.closest?.('.st-chatu8-image-span'));
          if (!card.sns) stats.mounts++;
        }
      }
      if (!card.sns) return mountedBack;
      const doc = container.ownerDocument || topDoc; ensureHostStyle(doc);
      const imgSrc = img.currentSrc || img.src || '', existing = boundContainers.get(container);
      const curDouble = mountedBack ? Chatu8PolaroidBackRuntime.getStage(container)?.double : null;
      if (existing && existing.cardId === card.id && existing.threadEl?.isConnected && existing.threadEl.parentNode === container) {
        if (mountedBack) {
          if (existing.threadEl.nextSibling) container.appendChild(existing.threadEl);
          existing.threadEl._rebindDouble?.(curDouble);
        }
        if (existing.boundSrc !== imgSrc || existing.imgEl !== img) { existing.boundSrc = imgSrc; existing.imgEl = img; applyVisualCalibration(img, container, card, ctx, mesId); }
        return true;
      }
      for (const st of (container.querySelectorAll?.('.fg-sns-thread, .fg-folio-host') || [])) st.remove();
      const initOrient = (img.naturalWidth && img.naturalHeight) ? (img.naturalWidth > img.naturalHeight ? 'landscape' : 'portrait') : Protocol.parseOrientFromSize(card.size);
      const initTheme = card.theme === 'dark' ? 'dark' : 'light';
      container.classList.add('fg-sns-bound', 'st-chatu8-sns-card'); container.setAttribute('data-fg-card-id', card.id);
      container.classList.toggle('theme-dark', initTheme === 'dark'); container.classList.toggle('theme-light', initTheme !== 'dark');
      container.setAttribute('data-orient', initOrient);
      container.closest?.('.st-chatu8-collapse-wrapper')?.classList?.add('fg-sns-collapse');

      const threadEl = buildThreadElement(doc, card, {
        imgSrc,
        double: curDouble,
        getImgEl: () => container.querySelector?.('.fg-face-front > img, :scope > img') || img,
        getImgSrc() {
          const live = container.querySelector?.('.fg-face-front > img, :scope > img') || img;
          return String(live?.currentSrc || live?.src || '').trim();
        },
      });
      container.appendChild(threadEl);
      if (existing?.disconnectSrc) {
        try { existing.disconnectSrc(); } catch {}
      }
      const snsRec = { cardId: card.id, boundSrc: imgSrc, threadEl, imgEl: img, mesId, disconnectSrc: null };
      const syncSnsImg = () => {
        if (!threadEl.isConnected) { snsRec.disconnectSrc?.(); return; }
        const nextSrc = img.currentSrc || img.src || '';
        if (nextSrc && nextSrc !== snsRec.boundSrc) {
          snsRec.boundSrc = nextSrc;
          if (img.complete && img.naturalWidth > 0) applyVisualCalibration(img, container, card, ctx, mesId);
        }
      };
      let snsSrcObs = null;
      if (typeof topWin?.MutationObserver === 'function') {
        try {
          snsSrcObs = new topWin.MutationObserver(syncSnsImg);
          snsSrcObs.observe(img, { attributes: true, attributeFilter: ['src'] });
        } catch {}
      }
      const onSnsImgLoad = () => {
        if (!threadEl.isConnected) { snsRec.disconnectSrc?.(); return; }
        snsRec.boundSrc = img.currentSrc || img.src || snsRec.boundSrc;
        applyVisualCalibration(img, container, card, ctx, mesId);
      };
      img.addEventListener('load', onSnsImgLoad);
      snsRec.disconnectSrc = () => {
        try { snsSrcObs?.disconnect(); } catch {}
        try { img.removeEventListener('load', onSnsImgLoad); } catch {}
        snsRec.disconnectSrc = null;
      };
      boundContainers.set(container, snsRec);
      watchBoundSpan(container.closest?.('.st-chatu8-image-span'));
      stats.mounts++;

      if (img.complete && img.naturalWidth > 0) {
        applyVisualCalibration(img, container, card, ctx, mesId);
      }
      return true;
    }

    const IMG_SEL = '.st-chatu8-image-container img:not(.fg-folio-art):not(.fg-sns-avatar):not(.fg-pb-back-art)';
    const claimedBtnBySpan = new WeakMap();

    function watchBoundSpan(span) {
      if (!span || watchedSpans.has(span) || typeof topWin?.MutationObserver !== 'function') return;
      try {
        if (!spanReplaceObserver) {
          spanReplaceObserver = new topWin.MutationObserver((muts) => {
            if (!active || !isEnabled()) return;
            for (const m of muts) {
              for (const el of m.removedNodes || []) Double.releaseDetached(el);
              const targetSpan = m.target;
              if (!targetSpan || !targetSpan.isConnected) continue;
              const newImg = targetSpan.querySelector?.(IMG_SEL);
              if (newImg) scheduleImgMount(newImg);
            }
          });
        }
        // 仅浅层监听已绑定推文卡的单个 span（绝不碰 #chat，绝不设 subtree: true）
        spanReplaceObserver.observe(span, { childList: true });
        watchedSpans.add(span);
      } catch {}
    }

    function clearWatchedSpans() {
      if (spanReplaceObserver) {
        try { spanReplaceObserver.disconnect(); } catch {}
      }
      watchedSpans.clear();
    }

    const BTN_SEL = 'button.image-tag-button, .image-tag-button, .st-chatu8-image-button';
    const btnDigestCache = new WeakMap();
    const plainSkipCache = new WeakMap();
    const settledFloorCache = new WeakMap();
    function getButtonDigests(btn) {
      const link = btn?.dataset?.link || '';
      if (!link) return null;
      const hit = btnDigestCache.get(btn);
      if (hit && hit.link === link) return hit.digests;
      const digests = Protocol.digestChatu8ButtonLink(link);
      btnDigestCache.set(btn, { link, digests });
      return digests;
    }
    const cardsSigOf = cards => Array.isArray(cards) && cards.length ? cards.length + ':' + cards.map(c => c.id + (c.doubleBack?.backRevision || '')).join(',') : '0';
    const hasPendingBatchForFloor = (chatKey, mesId) => {
      for (const b of pendingBatches.values()) {
        if (b.epoch !== snsEpoch || (b.chatKey && chatKey && b.chatKey !== chatKey)) continue;
        if (b.targetFloorId == null || mesId < 0 || b.targetFloorId === mesId) return true;
      }
      return false;
    };
    const isEl = n => Boolean(n && (n.nodeType === 1 || (n.nodeType == null && typeof n.tagName === 'string')));
    const isImgTagButton = el => isEl(el) && (typeof el.matches === 'function' ? el.matches(BTN_SEL) : Boolean(el.classList?.contains?.('image-tag-button') || el.classList?.contains?.('st-chatu8-image-button')));
    const parseMesId = m => { const r = m?.getAttribute?.('mesid'); return r != null && r !== '' && Number.isInteger(Number(r)) ? Number(r) : -1; };

    function resolveFloorContext(node) {
      if (!node) return { mesEl: null, scopeEl: null, mesId: -1 };
      const dm = node.closest?.('.mes') || null;
      if (dm) return { mesEl: dm, scopeEl: dm, mesId: parseMesId(dm) };
      const od = node.ownerDocument;
      if (od && od !== topDoc && topDoc?.querySelectorAll) {
        for (const fr of (topDoc.querySelectorAll('.mes iframe, iframe') || [])) {
          try { if (fr.contentDocument === od) { const hm = fr.closest?.('.mes') || null; return { mesEl: hm, scopeEl: od.body || od.documentElement || od, mesId: parseMesId(hm) }; } } catch {}
        }
      }
      return { mesEl: null, scopeEl: od?.body || od?.documentElement || od || null, mesId: -1 };
    }

    function queryFloorAll(mesEl, sel, fbScope = null) {
      const out = [], seen = new Set(), add = r => { for (const x of (r?.querySelectorAll?.(sel) || [])) if (!seen.has(x)) { seen.add(x); out.push(x); } };
      if (mesEl) { add(mesEl); for (const fr of (mesEl.querySelectorAll?.('iframe') || [])) { try { if (fr.contentDocument) add(fr.contentDocument); } catch {} } }
      if (fbScope && fbScope !== mesEl) add(fbScope);
      return out;
    }

    function isButtonClaimedByOther(btn, selfSpan, mesEl, scopeEl = null) {
      if (!btn || (!mesEl && !scopeEl)) return false;
      const selfReq = selfSpan?.dataset?.requestId || '';
      for (const s of queryFloorAll(mesEl, '.st-chatu8-image-span', scopeEl)) {
        if (s === selfSpan) continue;
        if (claimedBtnBySpan.get(s) === btn) return true;
        if (s.dataset?.requestId && btn.dataset?.requestId && s.dataset.requestId === btn.dataset.requestId && selfReq !== btn.dataset.requestId) return true;
      }
      return false;
    }

    const stepSib = (n, dir) => {
      if (!n) return null;
      const prop = dir < 0 ? 'previousSibling' : 'nextSibling';
      if (prop in n) return n[prop];
      const list = n.parentNode?.childNodes || n.parentNode?.children;
      if (!list) return null;
      const i = Array.prototype.indexOf.call(list, n) + dir;
      return i >= 0 && i < list.length ? list[i] : null;
    };
    const prevSiblingNode = n => stepSib(n, -1);
    const nextSiblingNode = n => stepSib(n, 1);

    function isTitlePrefixNode(n) {
      if (!isEl(n)) return false;
      const t = String(n.tagName || '').toUpperCase();
      if (t === 'IMAGE' || (t === 'FONT' && String(n.getAttribute?.('color') || '').toLowerCase() === 'steelblue')) return true;
      return (t === 'P' || t === 'SPAN') && !n.querySelector?.(BTN_SEL) && !n.querySelector?.('.st-chatu8-image-span') && Boolean(n.querySelector?.('image, font[color="steelblue"], Tag_think, tag_think'));
    }

    function detectBtnBonusEggDomHint(btn) {
      const scanFrom = (start) => {
        for (let cur = start, i = 0; cur && i < 4; i++, cur = prevSiblingNode(cur)) {
          if (cur.nodeType === 8) continue;
          if (cur.nodeType === 3) { if (cur.textContent?.trim()) return null; continue; }
          if (!isEl(cur) || isImgTagButton(cur) || cur.classList?.contains?.('st-chatu8-image-span') || cur.classList?.contains?.('st-chatu8-collapse-wrapper') || !isTitlePrefixNode(cur)) return null;
          const f = String(cur.tagName || '').toUpperCase() === 'FONT' ? cur : (cur.querySelector?.('font[color="steelblue"], font') || cur);
          const txt = String(f?.textContent || '').trim().replace(/^\[|\]$/g, '').trim();
          return txt ? Protocol.isBonusEggTitle(txt) : null;
        }
        return undefined;
      };
      const direct = scanFrom(prevSiblingNode(btn));
      if (direct !== undefined) return direct;
      const p = btn?.parentNode;
      if (p && /^(?:P|DIV|SPAN)$/i.test(String(p.tagName || ''))) {
        const across = scanFrom(prevSiblingNode(p));
        if (across !== undefined) return across;
      }
      return null;
    }

    function extractButtonAndMes(img, container) {
      const span = container.closest?.('.st-chatu8-image-span') || img.closest?.('.st-chatu8-image-span') || null;
      const cw = (span || container).closest?.('.st-chatu8-collapse-wrapper') || null;
      const anchor = (cw && (!span || !span.contains?.(cw))) ? cw : (span || container);
      const { mesEl, scopeEl, mesId } = resolveFloorContext(anchor);
      const qRoot = scopeEl || mesEl || container.ownerDocument || topDoc, reqId = span?.dataset?.requestId || '', track = span || anchor;
      let btn = null;

      if (reqId) {
        const esc = typeof topWin?.CSS?.escape === 'function' ? topWin.CSS.escape(reqId) : reqId.replace(/"/g, '\\"');
        const hits = Array.from(qRoot?.querySelectorAll?.(`button.image-tag-button[data-request-id="${esc}"], .st-chatu8-image-button[data-request-id="${esc}"]`) || []).filter(isImgTagButton);
        if (hits.length === 1) btn = hits[0];
        else if (hits.length > 1) {
          const pv = prevSiblingNode(anchor);
          btn = (pv && hits.includes(pv) && !isButtonClaimedByOther(pv, track, mesEl, scopeEl)) ? pv : (hits.find(h => !isButtonClaimedByOther(h, track, mesEl, scopeEl)) || null);
        }
      }

      if (!btn && anchor) {
        const cluster = [], passRe = /^(?:SPAN|EM|STRONG|I|B|SMALL|FONT|IMAGE)$/i;
        const isSlot = n => isEl(n) && Boolean(n.classList?.contains?.('st-chatu8-image-span') || n.classList?.contains?.('st-chatu8-collapse-wrapper'));
        let spansBefore = 0, sawBtn = false, brCnt = 0;
        for (let cur = prevSiblingNode(anchor), s = 0; cur && s < 32; s++, cur = prevSiblingNode(cur)) {
          if (cur.nodeType === 8) continue;
          if (cur.nodeType === 3) { if (cur.textContent?.trim()) break; continue; }
          if (!isEl(cur)) break;
          if (isImgTagButton(cur)) { sawBtn = true; cluster.unshift(cur); continue; }
          if (isSlot(cur)) { if (sawBtn) break; spansBefore++; continue; }
          if (isTitlePrefixNode(cur)) continue;
          const tag = String(cur.tagName || '').toUpperCase();
          if (tag === 'BR') { if (sawBtn || ++brCnt > 2) break; continue; }
          if (!sawBtn && !cluster.length && (tag === 'P' || tag === 'DIV')) {
            const kids = cur.childNodes || cur.children;
            for (let sub = ('lastChild' in cur) ? cur.lastChild : kids?.[kids.length - 1]; sub; sub = prevSiblingNode(sub)) {
              if (sub.nodeType === 8 || (sub.nodeType === 3 && !sub.textContent?.trim()) || isTitlePrefixNode(sub) || (isEl(sub) && (String(sub.tagName || '').toUpperCase() === 'BR' || (sub.classList?.contains?.('st-chatu8-image-span') && !sub.querySelector?.(IMG_SEL))))) continue;
              if (isImgTagButton(sub)) { cluster.unshift(sub); continue; }
              break;
            }
            break;
          }
          if (!sawBtn && passRe.test(tag) && !cur.textContent?.trim()) continue;
          break;
        }
        const picked = spansBefore < cluster.length ? cluster[spansBefore] : null;
        if (picked && (!reqId || !picked.dataset?.requestId || picked.dataset.requestId === reqId) && !isButtonClaimedByOther(picked, track, mesEl, scopeEl)) btn = picked;
      }

      if (!btn && track && (mesEl || scopeEl)) {
        const allBtns = queryFloorAll(mesEl, BTN_SEL, scopeEl), allSpans = queryFloorAll(mesEl, '.st-chatu8-image-span', scopeEl), si = span ? allSpans.indexOf(span) : -1;
        if (allBtns.length && allBtns.length === allSpans.length && si >= 0 && !isButtonClaimedByOther(allBtns[si], track, mesEl, scopeEl) && (!reqId || !allBtns[si].dataset?.requestId || allBtns[si].dataset.requestId === reqId)) btn = allBtns[si];
      }
      if (btn && track) claimedBtnBySpan.set(track, btn);
      return { span: track, btn, mesEl, scopeEl, mesId, rawLink: btn?.dataset?.link || '', domEggHint: detectBtnBonusEggDomHint(btn) };
    }

    function isTerminalClusterSlot(container, mesEl, scopeEl = null) {
      const allC = queryFloorAll(mesEl, '.st-chatu8-image-container', scopeEl);
      if (!allC.length) return false;
      const allB = queryFloorAll(mesEl, BTN_SEL, scopeEl);
      if (allC[allC.length - 1] === container) return !(allB.length && typeof container.compareDocumentPosition === 'function' && (container.compareDocumentPosition(allB[allB.length - 1]) & 4));
      const sp = container.closest?.('.st-chatu8-image-span') || container, cw = sp.closest?.('.st-chatu8-collapse-wrapper'), anc = (cw && !sp.contains?.(cw)) ? cw : sp;
      for (let cur = nextSiblingNode(anc); cur; cur = nextSiblingNode(cur)) {
        if (cur.nodeType === 8) continue;
        if (cur.nodeType === 3) { if (cur.textContent?.trim()) return false; continue; }
        if (!isEl(cur) || isTitlePrefixNode(cur) || isImgTagButton(cur) || cur.classList?.contains?.('st-chatu8-image-span') || cur.classList?.contains?.('st-chatu8-collapse-wrapper') || String(cur.tagName || '').toUpperCase() === 'BR') continue;
        if (cur.textContent?.trim()) return false;
      }
      return !nextSiblingNode(anc?.parentNode) || anc?.parentNode === (scopeEl || mesEl);
    }

    function findSingleUnmountedBonusEgg(container, mesEl, msg, chatKey, mesId = -1, scopeEl = null, domEggHint = null) {
      if ((!mesEl && !scopeEl) || !container || domEggHint === false || (domEggHint !== true && !isTerminalClusterSlot(container, mesEl, scopeEl))) return null;
      const mountedIds = new Set(queryFloorAll(mesEl, '.st-chatu8-image-container', scopeEl).map(el => el.getAttribute?.('data-fg-card-id')).filter(Boolean));
      const pEggs = (msg ? Store.readMessageCards(msg) : []).filter(c => c.isBonusEgg && !mountedIds.has(c.id));
      if (pEggs.length === 1) return { card: pEggs[0], block: null };
      const uEggs = [];
      for (const batch of pendingBatches.values()) {
        if (batch.epoch !== snsEpoch || (batch.chatKey && chatKey && batch.chatKey !== chatKey) || (batch.targetFloorId != null && mesId >= 0 && batch.targetFloorId !== mesId)) continue;
        for (const b of batch.blocks) if (!b.bound && b.isBonusEgg && hasCardPayload(b) && !b.ambiguous) uEggs.push(b);
      }
      return uEggs.length === 1 ? { card: null, block: uEggs[0] } : null;
    }

    const exactDigestHit = (x, d) => Boolean(d && x && (
      (d.tagDigest && (x.tagDigest === d.tagDigest || x.rawTagDigest === d.tagDigest)) ||
      (d.normDigest && (x.normDigest === d.normDigest || x.rawNormDigest === d.normDigest)) ||
      (d.looseDigest && (x.looseDigest === d.looseDigest || x.boundLinkDigest === d.looseDigest))
    ));
    const skeletonDigestHit = (x, d) => Boolean(d?.skeletonDigest && x?.skeletonDigest && !x.ambiguous && x.skeletonDigest === d.skeletonDigest);
    const eggCompat = (x, h) => h == null ? true : Boolean(x?.isBonusEgg) === h;

    const hasSharedSceneBtn = (sd, selfBtn, allBtns, allDigests) => Boolean(sd && Array.isArray(allBtns) && allBtns.some((b, i) => b && b !== selfBtn && (allDigests ? allDigests[i] : getButtonDigests(b))?.sceneDigest === sd));
    function isReservedForAnotherBtn(item, selfBtn, allBtns, allDigests = null, selfD = null) {
      if (!item) return false;
      if (item.boundLinkDigest && selfD?.looseDigest && item.boundLinkDigest !== selfD.looseDigest) return true;
      if (!Array.isArray(allBtns) || allBtns.length <= 1) return false;
      for (let i = 0; i < allBtns.length; i++) {
        const b = allBtns[i];
        if (!b || b === selfBtn) continue;
        const d2 = allDigests ? allDigests[i] : getButtonDigests(b);
        if (d2 && (exactDigestHit(item, d2) || skeletonDigestHit(item, d2) || (d2.sceneDigest && item.sceneDigest === d2.sceneDigest && selfD?.sceneDigest !== item.sceneDigest))) return true;
      }
      return false;
    }

    function btnMatchesAnchorText(btn, mesEl, anchor, totalBtns = 0) {
      const s = String(anchor || '').trim();
      if (s.length < 4) return false;
      const tail = s.slice(-24), head = s.slice(0, 24), hit = t => Boolean(t && (t.includes(s) || t.includes(tail) || (head.length >= 8 && t.includes(head))));
      let cur = prevSiblingNode(btn), acc = '', gotProse = false;
      for (let i = 0; cur && i < 16 && acc.length < 500; i++, cur = prevSiblingNode(cur)) {
        if (cur.nodeType === 8 || isTitlePrefixNode(cur)) continue;
        const isSlot = isEl(cur) && (isImgTagButton(cur) || cur.classList?.contains?.('st-chatu8-image-span') || cur.classList?.contains?.('st-chatu8-collapse-wrapper'));
        if (isSlot || (isEl(cur) && String(cur.tagName || '').toUpperCase() === 'BR')) { if (gotProse) break; continue; }
        const txt = cur.textContent || '';
        if (txt.trim()) gotProse = true;
        acc = txt + acc;
      }
      if (hit(acc)) return true;
      const p = btn?.parentNode;
      if (!gotProse && p && p !== mesEl && /^(?:P|DIV|SPAN)$/i.test(String(p.tagName || ''))) {
        for (let pv = prevSiblingNode(p), j = 0; pv && j < 4; j++, pv = prevSiblingNode(pv)) {
          if (pv.nodeType === 8 || (pv.nodeType === 3 && !pv.textContent?.trim())) continue;
          if (isEl(pv)) {
            if (isTitlePrefixNode(pv) || String(pv.tagName || '').toUpperCase() === 'BR') continue;
            if (pv.querySelector?.(BTN_SEL) || pv.querySelector?.('.st-chatu8-image-span')) {
              const pure = Array.from(pv.childNodes || []).filter(n => n.nodeType === 3 || (isEl(n) && !isImgTagButton(n) && !isTitlePrefixNode(n) && !n.classList?.contains?.('st-chatu8-image-span'))).map(n => n.textContent || '').join('');
              if (pure.trim()) return hit(pure);
              continue;
            }
          }
          const pt = pv.textContent || '';
          if (pt.trim()) return hit(pt);
        }
      }
      return totalBtns <= 1 && (hit(p?.textContent) || hit(mesEl?.textContent));
    }

    function isCardMountedOnOtherContainer(cardId, selfC, mesEl, scopeEl = null) {
      if (!cardId || (!mesEl && !scopeEl)) return false;
      return queryFloorAll(mesEl, '.st-chatu8-image-container', scopeEl || selfC?.ownerDocument).some(el => el !== selfC && el.isConnected !== false && el.getAttribute?.('data-fg-card-id') === cardId);
    }

    function matchCardInList(cards, d, fb = null) {
      if (!Array.isArray(cards) || !cards.length) return null;
      const exact = cards.find(c => exactDigestHit(c, d));
      if (exact) return { card: exact, isExact: true };
      const skHits = d?.skeletonDigest ? cards.filter(c => skeletonDigestHit(c, d)) : [];
      if (skHits.length === 1) return { card: skHits[0], isExact: true };
      const { container: selfC = null, mesEl = null, scopeEl = null, btnIndex = -1, totalBtns = 0, btn = null, domEggHint = null, allBtns = null, allBtnDigests = null, allowFuzzy = true } = fb || {};
      const free = cards.filter(c => !isCardMountedOnOtherContainer(c.id, selfC, mesEl, scopeEl));
      if (d?.sceneDigest && !hasSharedSceneBtn(d.sceneDigest, btn, allBtns, allBtnDigests)) {
        const h = free.filter(c => c.sceneDigest === d.sceneDigest && eggCompat(c, domEggHint) && !isReservedForAnotherBtn(c, btn, allBtns, allBtnDigests, d));
        if (h.length === 1) return { card: h[0], isExact: false };
      }
      if (!allowFuzzy || !fb) return null;
      const pool = free.filter(c => hasCardPayload(c) && eggCompat(c, domEggHint) && !isReservedForAnotherBtn(c, btn, allBtns, allBtnDigests, d));
      if (!pool.length) return null;
      if (btn || mesEl || scopeEl) {
        const h = pool.filter(c => c.anchorText && btnMatchesAnchorText(btn, scopeEl || mesEl, c.anchorText, totalBtns));
        if (h.length === 1) return { card: h[0], isExact: false };
        const ord = h.length > 1 && btnIndex >= 0 && h.find(c => c.sourceIndex === btnIndex);
        if (ord) return { card: ord, isExact: false };
      }
      if (btnIndex >= 0 && totalBtns > 0) {
        const h = pool.filter(c => c.sourceIndex === btnIndex && (!c.totalBlocks || c.totalBlocks === totalBtns));
        if (h.length === 1) return { card: h[0], isExact: false };
      }
      return null;
    }

    function matchPendingBlock(d, chatKey, epoch, fb = null) {
      const hasD = Boolean(d && (d.normDigest || d.looseDigest || d.tagDigest || d.skeletonDigest));
      const mesId = Number.isInteger(fb?.mesId) && fb.mesId >= 0 ? fb.mesId : -1, domEggHint = fb?.domEggHint ?? null, allowFuzzy = fb?.allowFuzzy !== false;
      const ex = [], sk = [], sc = [], batches = [];
      for (const batch of pendingBatches.values()) {
        if (batch.epoch !== epoch || (batch.chatKey && chatKey && batch.chatKey !== chatKey) || (batch.targetFloorId != null && mesId >= 0 && batch.targetFloorId !== mesId)) continue;
        batches.push(batch);
        if (!hasD) continue;
        for (const b of batch.blocks) {
          if (b.bound) continue;
          if (exactDigestHit(b, d)) ex.push({ batch, block: b });
          else if (skeletonDigestHit(b, d)) sk.push({ batch, block: b });
          else if (d.sceneDigest && b.sceneDigest === d.sceneDigest && eggCompat(b, domEggHint) && !hasSharedSceneBtn(d.sceneDigest, fb?.btn, fb?.allBtns, fb?.allBtnDigests) && !isReservedForAnotherBtn(b, fb?.btn, fb?.allBtns, fb?.allBtnDigests, d)) sc.push({ batch, block: b });
        }
      }
      const cands = ex.length ? ex : (sk.length ? sk : sc);
      if (cands.length) {
        if (cands.some(c => c.block.ambiguous) || new Set(cands.map(c => c.block.snsSig)).size > 1) return { block: null, ambiguous: true, matchedPlain: false };
        const chosen = cands.find(c => hasCardPayload(c.block));
        return chosen ? { block: chosen.block, batch: chosen.batch, ambiguous: false, matchedPlain: false } : { block: null, batch: null, ambiguous: false, matchedPlain: true };
      }
      if (allowFuzzy && fb && batches.length) {
        const { btnIndex = -1, totalBtns = 0, btn = null, mesEl = null, scopeEl = null, allBtns = null, allBtnDigests = null } = fb;
        for (let i = batches.length - 1; i >= 0; i--) {
          const batch = batches[i];
          const pool = batch.blocks.filter(b => !b.bound && !b.ambiguous && hasCardPayload(b) && eggCompat(b, domEggHint) && !isReservedForAnotherBtn(b, btn, allBtns, allBtnDigests, d));
          if (!pool.length) continue;
          if (btn || mesEl || scopeEl) {
            const hits = pool.filter(b => b.anchorText && btnMatchesAnchorText(btn, scopeEl || mesEl, b.anchorText, totalBtns));
            if (hits.length === 1) return { block: hits[0], batch, ambiguous: false, matchedPlain: false };
            const ord = hits.length > 1 && btnIndex >= 0 && hits.find(b => b.sourceIndex === btnIndex);
            if (ord) return { block: ord, batch, ambiguous: false, matchedPlain: false };
          }
          if (fb.unsettledCnt === 1 && pool.length === 1 && totalBtns > 0 && batch.blocks.length === totalBtns) return { block: pool[0], batch, ambiguous: false, matchedPlain: false };
          if (btnIndex >= 0 && totalBtns > 0 && batch.blocks.length === totalBtns && pool.includes(batch.blocks[btnIndex])) {
            return { block: batch.blocks[btnIndex], batch, ambiguous: false, matchedPlain: false };
          }
        }
      }
      return { block: null, ambiguous: false, matchedPlain: false };
    }

    const createCardFromBlock = (b, bd = null, totalBlocks = 0) => ({
      id: (b.folio ? 'f_' : (b.polaroidBack && !b.sns ? 'b_' : 'c_')) + (b.looseDigest || b.skeletonDigest || b.normDigest || b.tagDigest || String(b.sourceIndex ?? '0')).slice(0, 12),
      tagDigest: b.tagDigest, normDigest: b.normDigest, rawTagDigest: b.rawTagDigest || '', rawNormDigest: b.rawNormDigest || '',
      looseDigest: b.looseDigest || '', skeletonDigest: b.skeletonDigest || bd?.skeletonDigest || '',
      boundLinkDigest: bd?.looseDigest || bd?.normDigest || '', sceneDigest: b.sceneDigest || '',
      anchorDigest: b.anchorDigest, anchorText: b.anchorText || '', sourceIndex: Number.isInteger(b.sourceIndex) ? b.sourceIndex : -1,
      totalBlocks: Number.isInteger(totalBlocks) && totalBlocks > 0 ? totalBlocks : 0,
      size: b.size, isBonusEgg: Boolean(b.isBonusEgg), theme: '', skinOverride: '', timeOverride: '',
      folio: b.folio || null, doubleBack:b.doubleBack, polaroidBack: b.folio ? null : (b.polaroidBack || null), sns: b.folio ? null : (b.sns || null),
    });

    function prebindButtonsInDoc(rootEl, mesId, ctx, chatKey) {
      const msg = rootEl && ctx?.chat?.[mesId];
      if (!msg) return 0;
      const btns = Array.from(rootEl.querySelectorAll?.(BTN_SEL) || []), totalBtns = btns.length;
      if (!totalBtns) return 0;
      const allBtnDigests = btns.map(getButtonDigests);
      const entries = btns.map((btn, btnIndex) => ({ btn, btnIndex, digests: allBtnDigests[btnIndex], domEggHint: detectBtnBonusEggDomHint(btn), settled: false }));
      let boundNow = 0;
      const tryBind = (e, allowFuzzy) => {
        const d = e.digests;
        if (!d || (!d.looseDigest && !d.normDigest && !d.skeletonDigest)) { e.settled = true; return; }
        const fb = { btn: e.btn, btnIndex: e.btnIndex, totalBtns, unsettledCnt: allowFuzzy ? entries.reduce((n, x) => n + (!x.settled ? 1 : 0), 0) : 0, mesEl: rootEl, scopeEl: rootEl, mesId, domEggHint: e.domEggHint, allBtns: btns, allBtnDigests, allowFuzzy };
        if (allowFuzzy && matchCardInList(Store.readMessageCards(msg), d, fb)) { e.settled = true; return; }
        const m = matchPendingBlock(d, chatKey, snsEpoch, fb);
        if (m.ambiguous) { stats.ignoredAmbiguous++; e.settled = true; return; }
        if (m.matchedPlain) { e.settled = true; return; }
        if (m.block && hasCardPayload(m.block)) {
          const card = createCardFromBlock(m.block, d, m.batch?.blocks?.length || 0);
          m.block.bound = true;
          Store.writeMessageCard(ctx, mesId, card, { chatKey, persist: true });
          boundNow++; e.settled = true;
        }
      };
      for (const e of entries) tryBind(e, false);
      const hasLeft = Array.from(pendingBatches.values()).some(b => b.epoch === snsEpoch && (!b.chatKey || !chatKey || b.chatKey === chatKey) && (b.targetFloorId == null || mesId < 0 || b.targetFloorId === mesId) && b.blocks.some(x => !x.bound && !x.ambiguous && hasCardPayload(x)));
      if (hasLeft) for (const e of entries) if (!e.settled) tryBind(e, true);
      return boundNow;
    }

    function prebindButtonsInElement(mesEl, mesId, ctx, chatKey) {
      if (!mesEl || mesId < 0 || pendingBatches.size === 0) return 0;
      let boundNow = prebindButtonsInDoc(mesEl, mesId, ctx, chatKey);
      for (const fr of (mesEl.querySelectorAll?.('iframe') || [])) { try { if (fr.contentDocument) boundNow += prebindButtonsInDoc(fr.contentDocument, mesId, ctx, chatKey); } catch {} }
      if (boundNow > 0) pruneStaleBatches();
      return boundNow;
    }

    function resolveAndMountImg(img, floorHint = null) {
      if (!active || !isEnabled() || !img || !img.isConnected || img.classList.contains('fg-pb-back-art')) return false;
      const container = img.closest?.('.st-chatu8-image-container');
      if (!container) return false;
      const face = Chatu8PolaroidBackRuntime.getStage(container)?.double;
      if (face && !face.live()) unmountCardFromContainer(container);
      if (container.classList.contains('fg-folio-bound') && typeof Chatu8FolioRuntime !== 'undefined' && Chatu8FolioRuntime.isContainerBoundWith?.(container, img)) return true;
      if (container.classList.contains('fg-polaroid-back-bound') && !container.classList.contains('fg-sns-bound') && typeof Chatu8PolaroidBackRuntime !== 'undefined' && Chatu8PolaroidBackRuntime.isContainerBoundWith?.(container, img)) return true;
      const existingSns = boundContainers.get(container), curSrc = img.currentSrc || img.src || '';
      if (existingSns && existingSns.imgEl === img && existingSns.boundSrc === curSrc && existingSns.threadEl?.isConnected && existingSns.threadEl.parentNode === container) return true;
      const ctx = floorHint?.ctx || stAdapter.getContext(), chatKey = floorHint?.chatKey || Store.getCurrentChatKey(ctx);
      const { btn, mesEl, scopeEl, mesId, rawLink, domEggHint } = extractButtonAndMes(img, container);
      const msg = (ctx?.chat && mesId >= 0) ? ctx.chat[mesId] : null;
      const persisted = (floorHint && floorHint.mesId === mesId) ? floorHint.persisted : (msg ? Store.readMessageCards(msg) : []);
      const cardSig = (floorHint && floorHint.mesId === mesId) ? floorHint.cardSig : cardsSigOf(persisted);
      const pendingFloor = hasPendingBatchForFloor(chatKey, mesId);
      const swipeId = Store.getSwipeId(msg);
      if (!pendingFloor && rawLink) {
        const skip = plainSkipCache.get(container);
        if (skip && skip.img === img && skip.src === curSrc && skip.rawLink === rawLink && skip.epoch === snsEpoch && skip.swipeId === swipeId && skip.cardSig === cardSig) return false;
      }
      const sameFloorHint = Boolean(floorHint && ((mesEl && floorHint.mesEl === mesEl) || (!mesEl && scopeEl && floorHint.scopeEl === scopeEl)));
      const allBtns = sameFloorHint ? floorHint.allBtns : queryFloorAll(mesEl, BTN_SEL, scopeEl);
      const allContainers = sameFloorHint ? floorHint.allContainers : queryFloorAll(mesEl, '.st-chatu8-image-container', scopeEl);
      const btnIndex = btn ? allBtns.indexOf(btn) : ((!allBtns.length || allContainers.length === allBtns.length) ? allContainers.indexOf(container) : -1);
      const totalBtns = allBtns.length || allContainers.length;
      const allBtnDigests = sameFloorHint ? floorHint.allBtnDigests : (allBtns.length > 1 ? allBtns.map(getButtonDigests) : null);
      const fallbackCtx = { btn, btnIndex, totalBtns, mesEl, scopeEl, container, mesId, domEggHint, allBtns, allBtnDigests, allowFuzzy: true };
      if (!rawLink) {
        const pHit = msg && matchCardInList(persisted, null, fallbackCtx);
        if (pHit?.card && !isCardMountedOnOtherContainer(pHit.card.id, container, mesEl, scopeEl)) return mountCardOnContainer(img, container, pHit.card, ctx, mesId);
        const byOrder = matchPendingBlock(null, chatKey, snsEpoch, fallbackCtx);
        if (byOrder.block && hasCardPayload(byOrder.block)) {
          const card = createCardFromBlock(byOrder.block, null, byOrder.batch?.blocks?.length || 0);
          byOrder.block.bound = true;
          if (msg && mesId >= 0) Store.writeMessageCard(ctx, mesId, card, { chatKey, persist: true });
          pruneStaleBatches();
          return mountCardOnContainer(img, container, card, ctx, mesId);
        }
        const fb = findSingleUnmountedBonusEgg(container, mesEl, msg, chatKey, mesId, scopeEl, domEggHint);
        if (fb?.card) return mountCardOnContainer(img, container, fb.card, ctx, mesId);
        if (fb?.block) {
          const card = createCardFromBlock(fb.block);
          fb.block.bound = true;
          if (msg && mesId >= 0) Store.writeMessageCard(ctx, mesId, card, { chatKey, persist: true });
          pruneStaleBatches();
          return mountCardOnContainer(img, container, card, ctx, mesId);
        }
        return false;
      }
      const digests = (btn && allBtnDigests && btnIndex >= 0 && allBtnDigests[btnIndex]) || getButtonDigests(btn) || Protocol.digestChatu8ButtonLink(rawLink);
      if (!digests.normDigest && !digests.looseDigest && !digests.skeletonDigest) return false;
      if (mesEl && mesId >= 0 && pendingFloor) prebindButtonsInElement(mesEl, mesId, ctx, chatKey);
      const livePersisted = (msg && pendingFloor) ? Store.readMessageCards(msg) : persisted;
      if (msg) {
        const foundHit = matchCardInList(livePersisted, digests, fallbackCtx);
        if (foundHit?.card) {
          plainSkipCache.delete(container);
          if (foundHit.isExact) reclaimCardFromOtherContainers(foundHit.card.id, container, mesEl);
          else if (isCardMountedOnOtherContainer(foundHit.card.id, container, mesEl, scopeEl)) return false;
          return mountCardOnContainer(img, container, foundHit.card, ctx, mesId);
        }
      }
      const matched = pendingFloor ? matchPendingBlock(digests, chatKey, snsEpoch, fallbackCtx) : { block: null, ambiguous: false, matchedPlain: false };
      if (matched.ambiguous) { stats.ignoredAmbiguous++; return false; }
      if (matched.matchedPlain) {
        if (!pendingFloor) plainSkipCache.set(container, { img, src: curSrc, rawLink, epoch: snsEpoch, swipeId, cardSig });
        return false;
      }
      if (matched.block && hasCardPayload(matched.block)) {
        plainSkipCache.delete(container);
        const card = createCardFromBlock(matched.block, digests, matched.batch?.blocks?.length || 0);
        matched.block.bound = true;
        if (msg && mesId >= 0) Store.writeMessageCard(ctx, mesId, card, { chatKey, persist: true });
        pruneStaleBatches();
        reclaimCardFromOtherContainers(card.id, container, mesEl);
        return mountCardOnContainer(img, container, card, ctx, mesId);
      }
      const heal = (c2, card) => { if (c2?.chat?.[mesId]) Store.writeMessageCard(c2, mesId, card, { chatKey, persist: false }); return mountCardOnContainer(img, container, card, c2, mesId); };
      const memHit = Store.getMemCard(chatKey, swipeId, digests);
      if (memHit && !isCardMountedOnOtherContainer(memHit.id, container, mesEl, scopeEl)) { plainSkipCache.delete(container); return heal(ctx, memHit); }
      const liveSig = pendingFloor ? cardsSigOf(livePersisted) : cardSig;
      if (!pendingFloor) plainSkipCache.set(container, { img, src: curSrc, rawLink, epoch: snsEpoch, swipeId, cardSig: liveSig });
      if (livePersisted.length > 0 && allContainers.reduce((n, c) => n + (c.getAttribute?.('data-fg-card-id') ? 1 : 0), 0) >= livePersisted.length) return false;
      const captureEpoch = snsEpoch;
      Store.getIdbCard(chatKey, swipeId, digests).then(idbCard => {
        if (!idbCard || !active || !isEnabled() || captureEpoch !== snsEpoch || !img.isConnected || isCardMountedOnOtherContainer(idbCard.id, container, mesEl, scopeEl)) return;
        plainSkipCache.delete(container); heal(stAdapter.getContext(), idbCard);
      }).catch(() => {});
      return false;
    }

    function flushPendingImgQueue() {
      rafHandle = 0;
      if (!active || !isEnabled()) { pendingImgQueue.clear(); return; }
      const batch = [...pendingImgQueue];
      pendingImgQueue.clear();
      for (const img of batch) {
        if (img && img.isConnected) resolveAndMountImg(img);
      }
    }

    function scheduleImgMount(img) {
      if (!img) return;
      pendingImgQueue.add(img);
      if (rafHandle) return;
      const raf = topWin?.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
      rafHandle = raf(flushPendingImgQueue);
    }

    function scanFloorElement(mesEl, ctx = null, chatKey = '', mesId = -1, persisted = null) {
      if (!mesEl || !active || !isEnabled()) return;
      stats.domScans++;
      const effCtx = ctx || stAdapter.getContext();
      const effKey = chatKey || Store.getCurrentChatKey(effCtx);
      const effId = mesId >= 0 ? mesId : parseMesId(mesEl);
      const effCards = persisted || (effCtx?.chat?.[effId] ? Store.readMessageCards(effCtx.chat[effId]) : []);
      const allBtns = queryFloorAll(mesEl, BTN_SEL);
      const allContainers = queryFloorAll(mesEl, '.st-chatu8-image-container');
      const allBtnDigests = allBtns.length > 1 ? allBtns.map(getButtonDigests) : null;
      const hint = { ctx: effCtx, chatKey: effKey, mesEl, mesId: effId, persisted: effCards, cardSig: cardsSigOf(effCards), allBtns, allContainers, allBtnDigests };
      for (const img of (mesEl.querySelectorAll?.(IMG_SEL) || [])) resolveAndMountImg(img, hint);
      for (const fr of (mesEl.querySelectorAll?.('iframe') || [])) {
        try {
          const idoc = fr.contentDocument;
          if (!idoc) continue;
          ensureDocListeners(idoc);
          for (const fImg of (idoc.querySelectorAll?.(IMG_SEL) || [])) resolveAndMountImg(fImg, hint);
        } catch {}
      }
    }

    function sweepKnownSnsFloors() {
      if (!active || !isEnabled()) return { pendingFloors: 0 };
      const ctx = stAdapter.getContext(), chat = ctx?.chat;
      if (!Array.isArray(chat) || !topDoc?.querySelector) return { pendingFloors: 0 };
      const chatKey = Store.getCurrentChatKey(ctx), targetMesIds = new Set();
      const persistedByFloor = new Map();
      for (let i = 0; i < chat.length; i++) {
        const cards = Store.readMessageCards(chat[i]);
        if (cards.length > 0) { targetMesIds.add(i); persistedByFloor.set(i, cards); }
      }
      const chatRoot = topDoc.getElementById?.('chat') || topDoc;
      const mesById = new Map();
      const rawMes = chatRoot.children?.length ? Array.from(chatRoot.children).filter(el => el?.classList?.contains?.('mes')) : [];
      for (const el of (rawMes.length ? rawMes : Array.from(chatRoot.querySelectorAll?.('.mes') || []))) {
        const id = parseMesId(el);
        if (id >= 0) mesById.set(id, el);
      }
      if (pendingBatches.size > 0) {
        let hasWildcardBatch = false;
        const batchFloorIds = new Set();
        for (const b of pendingBatches.values()) {
          if (b.epoch !== snsEpoch || (b.chatKey && chatKey && b.chatKey !== chatKey)) continue;
          if (b.targetFloorId != null && b.targetFloorId >= 0) batchFloorIds.add(b.targetFloorId);
          else hasWildcardBatch = true;
        }
        if (hasWildcardBatch) {
          for (const id of Array.from(mesById.keys()).slice(-4)) batchFloorIds.add(id);
        }
        for (const id of batchFloorIds) {
          const el = mesById.get(id) || topDoc.querySelector(`.mes[mesid="${id}"]`);
          if (el) { if (prebindButtonsInElement(el, id, ctx, chatKey)) persistedByFloor.delete(id); targetMesIds.add(id); }
        }
      }
      if (!targetMesIds.size) return { pendingFloors: 0 };
      let unmountedExpected = 0;
      const countBound = cs => {
        let n = 0;
        for (const c of cs) if (c.classList?.contains?.('fg-folio-bound') || c.classList?.contains?.('fg-sns-bound') || c.classList?.contains?.('fg-polaroid-back-bound')) n++;
        return n;
      };
      for (const mesId of targetMesIds) {
        const mesEl = mesById.get(mesId) || topDoc.querySelector(`.mes[mesid="${mesId}"]`);
        if (!mesEl) continue;
        const pendingFloor = hasPendingBatchForFloor(chatKey, mesId);
        if (pendingFloor) prebindButtonsInElement(mesEl, mesId, ctx, chatKey);
        const cards = pendingFloor ? Store.readMessageCards(chat[mesId]) : (persistedByFloor.get(mesId) || Store.readMessageCards(chat[mesId]));
        const expected = cards.length, cardSig = cardsSigOf(cards) + '/' + Store.getSwipeId(chat[mesId]) + Store.boxOf(chat[mesId])?.uid;
        const preContainers = queryFloorAll(mesEl, '.st-chatu8-image-container');
        const preMounted = countBound(preContainers);
        if (!pendingFloor && expected > 0 && preMounted >= expected) {
          const settled = settledFloorCache.get(mesEl);
          if (settled && settled.epoch === snsEpoch && settled.cardSig === cardSig && settled.containerCnt === preContainers.length && settled.mounted === preMounted) continue;
        }
        scanFloorElement(mesEl, ctx, chatKey, mesId, cards);
        const postContainers = queryFloorAll(mesEl, '.st-chatu8-image-container');
        const mounted = countBound(postContainers);
        if (!pendingFloor && expected > 0 && mounted >= expected) {
          settledFloorCache.set(mesEl, { epoch: snsEpoch, cardSig, containerCnt: postContainers.length, mounted });
        } else settledFloorCache.delete(mesEl);
        if (expected > mounted) unmountedExpected += (expected - mounted);
      }
      return { pendingFloors: unmountedExpected };
    }

    function scheduleBoundedBatchChecks() {
      clearRetryTimers();
      for (const ms of [0, 80, 300, 1000, 2500, 6000, 12000]) retryTimers.push(setTimeout(() => {
        if (!active || !isEnabled() || !pendingBatches.size) return clearRetryTimers();
        sweepKnownSnsFloors(); pruneStaleBatches();
        if (!pendingBatches.size) clearRetryTimers();
      }, ms));
    }

    function scheduleHydrationSweep() {
      clearHydrateTimers();
      if (!active || !isEnabled() || !hasWork) return;
      for (const ms of [50, 250, 700, 1500, 3000]) hydrateTimers.push(setTimeout(() => {
        if (!active || !isEnabled() || !hasWork || (!sweepKnownSnsFloors().pendingFloors && !pendingBatches.size)) clearHydrateTimers();
      }, ms));
    }

    const clearTimerList = list => { for (const t of list) clearTimeout(t); if (Array.isArray(list)) list.length = 0; else list.clear(); };
    const clearRetryTimers = () => clearTimerList(retryTimers);
    const clearHydrateTimers = () => clearTimerList(hydrateTimers);
    const clearImgRespTimers = () => clearTimerList(imgRespTimers);

    function probeIdbWorkIfIdle() {
      if (hasWork || !active || !isEnabled() || !activeChatKey) return;
      const cap = snsEpoch;
      Store.hasIdbCardsForChat(activeChatKey).then(found => {
        if (found && active && isEnabled() && cap === snsEpoch) { hasWork = true; scheduleHydrationSweep(); }
      }).catch(() => {});
    }

    const ALLOWED_TOOL_ARG_KEYS = ['buffer_content', 'content', 'reply', 'text', 'output', 'result', 'xml', 'payload', 'message'];
    function extractToolCallText(toolCalls) {
      if (!Array.isArray(toolCalls) || !toolCalls.length) return '';
      const chunks = [];
      for (const tc of toolCalls) {
        const raw = tc?.function?.arguments, t = typeof raw === 'string' ? raw.trim() : '';
        if (!t) continue;
        if (t.startsWith('{')) {
          try {
            const p = JSON.parse(t);
            if (p && typeof p === 'object' && !Array.isArray(p)) {
              const found = ALLOWED_TOOL_ARG_KEYS.filter(k => typeof p[k] === 'string' && p[k].trim()).map(k => p[k]);
              if (found.length) { chunks.push(found.join('\n\n')); continue; }
            }
          } catch { chunks.push(Protocol.extractFallbackToolArgString(t)); continue; }
        }
        chunks.push(raw);
      }
      return chunks.join('\n\n');
    }

    // 有些渠道把思考段放在 content、正片和回传放在 buffer_content；也有渠道两边重复发。
    function messageText(msg, full = false) {
      const content = typeof msg.content === 'string' ? msg.content.trim() : '';
      const toolText = extractToolCallText(msg.tool_calls).trim();
      if (!toolText || (full ? content : Protocol.stripCommentsAndThinking(content)).includes(toolText)) return content;
      if (toolText.includes(content)) return toolText;
      return content + '\n\n' + toolText;
    }

    function extractWardrobeSaveAnswer(payload) {
      if (!payload || typeof payload !== 'object') return '';
      const d = payload.data !== undefined ? payload.data : payload;
      if (typeof d === 'string') return d;
      const pick = o => { for (const k of ['reply', 'content', 'text', 'result']) if (typeof o?.[k] === 'string' && o[k].trim()) return o[k]; return ''; };
      const msg = d?.choices?.[0]?.message;
      return (msg && messageText(msg)) || pick(d) || pick(payload);
    }

    function onLlmRequest(payload, { refresh = false } = {}) {
      if (isDestroyed || !payload || typeof payload !== 'object') return;
      const reqId = String(payload.id ?? payload.requestId ?? '');
      if (!reqId) return;
      if (refresh && !reqMetaMap.has(reqId)) return null;
      pruneStaleBatches();
      const chatKey = Store.getCurrentChatKey();
      const record = WardrobeCasting.captureCandidateSnapshot(chatKey, payload, refresh ? reqMetaMap.get(reqId) : null);
      record.backSwipe = Store.getSwipeId(stAdapter.getContext()?.chat?.[record.targetFloorId]);
      for (const old of reqMetaMap.values()) {
        if (old.requestId === reqId) {
          if (refresh) continue;
          record.invalid = old.invalid = true;
        } else if (old.chatKey === chatKey && record.targetFloorId != null && old.targetFloorId === record.targetFloorId) old.invalid = true;
      }
      reqMetaMap.set(reqId, Object.assign(record, { epoch: snsEpoch, ts: Date.now() }));
      return record;
    }

    const rotatedReqIds = new Set();
    function scheduleAutoEggRotate(reqId = '', eventName = '') {
      if (eventName === 'ch-llm-execute-response' || typeof DirectorBridge === 'undefined' || typeof DirectorBridge.rotateEggFrontendIfAuto !== 'function') return;
      if (reqId) {
        if (rotatedReqIds.has(reqId)) return;
        rotatedReqIds.add(reqId);
        if (rotatedReqIds.size > 64) rotatedReqIds.delete(rotatedReqIds.values().next().value);
      }
      setTimeout(() => {
        if (isDestroyed) return;
        try { DirectorBridge.rotateEggFrontendIfAuto(); } catch {}
      }, 0);
    }

    function onLlmResponse(payload, eventName = '') {
      if (isDestroyed || !payload || typeof payload !== 'object') return;
      if (payload.success === false || payload.testMode) return;
      // 一次解包供衣柜、推文和手札共用。reasoning_content 仅在全文查看器中显示。
      const answer = extractWardrobeSaveAnswer(payload);
      if (!answer) return;

      const reqId = String(payload.id ?? payload.requestId ?? ('b_' + Date.now() + '_' + Math.random()));
      pruneStaleBatches();
      const reqMeta = reqMetaMap.get(reqId);
      const chatKey = Store.getCurrentChatKey();
      if (reqMeta && (reqMeta.chatKey !== chatKey || reqMeta.chatEpoch !== chatSessionEpoch)) return;
      // 衣柜跟随生图回传，独立于推文/手札的启停和 DOM 生命周期，且同一请求仅消费一次。
      let wardrobeSave = null;
      if (reqMeta && !reqMeta.consumed && /<wardrobe_save>/i.test(answer) &&
          (payload.floorId == null || +payload.floorId === reqMeta.targetFloorId)) {
        reqMeta.consumed = true;
        wardrobeSave = WardrobeCasting.parseAndApplyWardrobeSave(answer, chatKey, null, null, reqMeta, payload).catch(() => null);
      }
      const hasImageXml = /<image\b/i.test(answer);
      if (!active || !isEnabled() || (reqMeta && reqMeta.epoch !== snsEpoch)) {
        if (hasImageXml) scheduleAutoEggRotate(reqId, eventName);
        return wardrobeSave;
      }
      const blocks = Protocol.extractChatu8ImageBlocks(answer);
      if (hasImageXml && eventName !== 'ch-llm-execute-response') {
        if (!Double.accept(reqMeta,payload,blocks,queryFloorAll,unmountCardFromContainer)) return wardrobeSave;
        Double.report(blocks);
      }
      if (!blocks.some(b => hasCardPayload(b) && !b.ambiguous)) {
        if (blocks.some(b => b.ambiguous)) stats.ignoredAmbiguous++;
        if (hasImageXml) scheduleAutoEggRotate(reqId, eventName);
        return wardrobeSave;
      }

      pendingBatches.set(reqId, {
        chatKey,
        epoch: snsEpoch,
        targetFloorId: Number.isInteger(reqMeta?.targetFloorId) ? reqMeta.targetFloorId : null,
        createdAt: Date.now(),
        blocks,
      });
      pruneStaleBatches();
      hasWork = true;
      scheduleBoundedBatchChecks();
      scheduleAutoEggRotate(reqId, eventName);
      return wardrobeSave;
    }

    function onDocImageLoad(ev) {
      if (!active || !hasWork || !isEnabled()) return;
      const img = ev?.target;
      if (!img || img.tagName !== 'IMG' || img.classList.contains('fg-pb-back-art')) return;
      if (!img.closest?.('.st-chatu8-image-container')) return;
      scheduleImgMount(img);
    }

    function onDocCollapseClick(ev) {
      if (!active || !hasWork || !isEnabled()) return;
      const header = ev?.target?.closest?.('.st-chatu8-collapse-header');
      if (!header) return;
      const wrapper = header.closest?.('.st-chatu8-collapse-wrapper');
      if (!wrapper) return;
      const sweepWrapper = () => {
        if (!active || !isEnabled() || !wrapper.isConnected) return;
        const { mesEl, mesId } = resolveFloorContext(wrapper);
        if (mesEl && mesId >= 0 && pendingBatches.size > 0) {
          const ctx = stAdapter.getContext();
          prebindButtonsInElement(mesEl, mesId, ctx, Store.getCurrentChatKey(ctx));
        }
        const imgs = wrapper.querySelectorAll?.(IMG_SEL) || [];
        for (const img of imgs) resolveAndMountImg(img);
      };
      const raf = topWin?.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
      raf(sweepWrapper);
      setTimeout(sweepWrapper, 120);
    }

    function ensureDocListeners(doc) {
      if (!doc || attachedDocs.has(doc) || !snsAbort) return;
      try {
        doc.addEventListener('load', onDocImageLoad, { capture: true, signal: snsAbort.signal });
        doc.addEventListener('click', onDocCollapseClick, { capture: true, signal: snsAbort.signal });
        attachedDocs.add(doc);
      } catch {}
    }

    function onChatChanged() {
      Double.cancelAll(); Double.report([]);
      snsEpoch++;
      clearRetryTimers();
      clearHydrateTimers();
      clearImgRespTimers();
      clearWatchedSpans();
      pendingBatches.clear();
      // 故意保留 reqMetaMap（由 TTL/上限清理），以便识别切聊天后才迟到的旧 llmRequestId 响应并丢弃！
      pendingImgQueue.clear();
      activeChatKey = Store.getCurrentChatKey();
      if (!active || !isEnabled()) return;
      refreshHasWorkFlag();
      if (hasWork) scheduleHydrationSweep();
      else probeIdbWorkIfIdle();
    }

    function onMessageRendered(mesId) {
      if (!active || !isEnabled()) return;
      refreshHasWorkFlag();
      if (!hasWork) return;
      if (Number.isInteger(Number(mesId))) {
        const mesEl = topDoc?.querySelector?.(`.mes[mesid="${Number(mesId)}"]`);
        if (mesEl) {
          const ctx = stAdapter.getContext();
          const msg = ctx?.chat?.[Number(mesId)];
          if (pendingBatches.size > 0 || Store.readMessageCards(msg).length > 0) {
            if (pendingBatches.size > 0) prebindButtonsInElement(mesEl, Number(mesId), ctx, Store.getCurrentChatKey(ctx));
            scanFloorElement(mesEl);
            scheduleHydrationSweep();
          }
        }
      } else {
        sweepKnownSnsFloors();
        scheduleHydrationSweep();
      }
    }

    function onGenerateImageResponse(payload) {
      if (!active || !isEnabled() || !hasWork) return;
      if (payload?.success === false || /^fg_db_/.test(payload?.id || payload?.requestId)) return;
      const reqId = payload?.id ? String(payload.id) : '';
      const capturedEpoch = snsEpoch;
      let done = false;
      for (const delay of [30, 180, 500, 1200]) {
        const t = setTimeout(() => {
          imgRespTimers.delete(t);
          if (done || !active || !isEnabled() || capturedEpoch !== snsEpoch) return;
          if (reqId && topDoc?.querySelectorAll) {
            const esc = typeof topWin?.CSS?.escape === 'function' ? topWin.CSS.escape(reqId) : reqId.replace(/"/g, '\\"');
            const imgs = topDoc.querySelectorAll(`span[data-request-id="${esc}"] ${IMG_SEL}`);
            if (imgs.length > 0) {
              for (const img of imgs) resolveAndMountImg(img);
              done = true;
              return;
            }
          }
          sweepKnownSnsFloors();
        }, delay);
        imgRespTimers.add(t);
      }
    }

    function unmountAllCards() {
      const docs = [...attachedDocs, ...styledDocs];
      if (typeof Chatu8FolioRuntime !== 'undefined') Chatu8FolioRuntime.unmountAllFolios(docs);
      if (typeof Chatu8PolaroidBackRuntime !== 'undefined') Chatu8PolaroidBackRuntime.unmountAllPolaroidBacks?.(docs);
      for (const doc of docs) {
        try {
          for (const t of (doc.querySelectorAll?.('.fg-sns-thread') || [])) t.remove();
          for (const c of (doc.querySelectorAll?.('.fg-sns-bound') || [])) {
            boundContainers.get(c)?.disconnectSrc?.();
            c.classList.remove('fg-sns-bound', 'st-chatu8-sns-card', 'theme-light', 'theme-dark');
            c.removeAttribute('data-orient'); c.removeAttribute('data-fg-card-id');
          }
          for (const w of (doc.querySelectorAll?.('.fg-sns-collapse') || [])) w.classList.remove('fg-sns-collapse');
          doc.getElementById?.(STYLE_ID)?.remove?.();
        } catch {}
      }
      styledDocs.clear();
    }
    function start() {
      if (active || isDestroyed || !isEnabled()) return;
      active = true; snsEpoch++; snsAbort = new AbortController();
      activeChatKey = Store.getCurrentChatKey();
      ensureDocListeners(topDoc);
      if (typeof installChatu8PreGenGate === 'function') installChatu8PreGenGate();
      refreshHasWorkFlag();
      if (hasWork) { sweepKnownSnsFloors(); scheduleHydrationSweep(); } else probeIdbWorkIfIdle();
    }
    function stop({ restoreDom = true } = {}) {
      Double.close();
      active = false; clearRetryTimers(); clearHydrateTimers(); clearImgRespTimers(); clearWatchedSpans();
      if (rafHandle) { try { (topWin?.cancelAnimationFrame || clearTimeout)(rafHandle); } catch {} rafHandle = 0; }
      pendingImgQueue.clear(); pendingBatches.clear();
      if (isDestroyed) reqMetaMap.clear();
      for (const u of unsubs) { try { u(); } catch {} }
      unsubs = [];
      try { snsAbort?.abort(); } catch {} snsAbort = null;
      if (restoreDom) unmountAllCards();
      attachedDocs.clear(); sampleCanvas = null; hasWork = false;
    }

    function setEnabled(enabled) {
      cfg.enableSnsReplies = Boolean(enabled);
      saveCfg();
      if (cfg.enableSnsReplies) {
        start();
        showToast('🐦 已开启推文评论区无缝拼接');
      } else {
        stop({ restoreDom: true });
        showToast('已关闭推文评论区无缝拼接（已还原原图显示，历史数据未删除）');
      }
    }

    function clearCacheWithToast() {
      return Store.clearSnsLocalCache()
        .then(() => showToast('🧹 已清空本机推文评论缓存'))
        .catch(() => showToast('清空推文缓存失败，请重试'));
    }

    return {
      start,
      stop,
      setEnabled,
      clearCacheWithToast,
      isActive: () => active,
      hasWork: () => hasWork,
      getStats: () => ({ ...stats, pendingBatches: pendingBatches.size, activeChatKey }),
      resetStats: () => { stats.domScans = 0; stats.mounts = 0; stats.themeSamples = 0; stats.ignoredAmbiguous = 0; },
      detectBottomEdgeTheme,
      buildSnsPreviewCard,
      messageText,
      resolveAndMountImg,
      sweepKnownSnsFloors,
      _onLlmRequest: onLlmRequest,
      _onLlmResponse: onLlmResponse,
      _onGenerateImageResponse: onGenerateImageResponse,
      _onChatChanged: onChatChanged,
      _onMessageRendered: onMessageRendered,
      _onMessageDeleted: () => refreshHasWorkFlag(),
    };
  })();
