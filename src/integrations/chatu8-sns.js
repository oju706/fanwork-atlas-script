  // ==================== 智绘姬 <sns_replies> 无侵入无缝推文卡片引擎 (integrations/chatu8-sns.js) ====================
  const Chatu8SnsRuntime = (() => {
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

    function isEnabled() {
      return Boolean(cfg && cfg.enableSnsReplies !== false);
    }

    function pruneStaleBatches() {
      const now = Date.now();
      for (const [k, b] of pendingBatches) {
        if (now - b.createdAt > BATCH_TTL_MS || b.blocks.every(x => (!x.sns && !x.folio) || x.bound)) {
          pendingBatches.delete(k);
        }
      }
      while (pendingBatches.size > MAX_BATCHES) {
        const first = pendingBatches.keys().next().value;
        pendingBatches.delete(first);
      }
      for (const [k, m] of reqMetaMap) {
        if (now - m.ts > BATCH_TTL_MS) reqMetaMap.delete(k);
      }
      while (reqMetaMap.size > MAX_BATCHES) {
        const first = reqMetaMap.keys().next().value;
        reqMetaMap.delete(first);
      }
    }

    function refreshHasWorkFlag(ctx = stAdapter.getContext()) {
      if (pendingBatches.size > 0) { hasWork = true; return true; }
      const chat = ctx?.chat;
      if (Array.isArray(chat)) {
        for (let i = chat.length - 1; i >= 0; i--) {
          const m = chat[i];
          if (m?.extra?.fg_sns_replies?.cards?.length) { hasWork = true; return true; }
          if (Array.isArray(m?.swipe_info) && m.swipe_info.some(s => s?.extra?.fg_sns_replies?.cards?.length)) {
            hasWork = true;
            return true;
          }
        }
      }
      hasWork = false;
      return false;
    }

    function ensureHostStyle(doc, includeThreadFallback = false) {
      if (!doc || !doc.head) return;
      if (styledDocs.has(doc) && doc.getElementById?.(STYLE_ID)) return;
      let st = doc.getElementById?.(STYLE_ID);
      if (!st) {
        st = doc.createElement('style');
        st.id = STYLE_ID;
        st.textContent = includeThreadFallback ? (SNS_HOST_CSS + '\n' + SNS_THREAD_CSS) : SNS_HOST_CSS;
        doc.head.appendChild(st);
      }
      styledDocs.add(doc);
    }

    function detectBottomEdgeTheme(imgEl, fallbackTheme = 'light') {
      try {
        const w = imgEl?.naturalWidth || 0;
        const h = imgEl?.naturalHeight || 0;
        if (!w || !h) return fallbackTheme || 'light';
        const doc = imgEl.ownerDocument || topDoc;
        if (!sampleCanvas || sampleCanvas.ownerDocument !== doc) {
          sampleCanvas = doc.createElement('canvas');
          sampleCanvas.width = 3;
          sampleCanvas.height = 1;
        }
        const ctx2d = sampleCanvas.getContext?.('2d', { willReadFrequently: true });
        if (!ctx2d) return fallbackTheme || 'light';
        const y = Math.max(0, h - 3);
        ctx2d.drawImage(imgEl, Math.floor(w * 0.15), y, 1, 1, 0, 0, 1, 1);
        ctx2d.drawImage(imgEl, Math.floor(w * 0.50), y, 1, 1, 1, 0, 1, 1);
        ctx2d.drawImage(imgEl, Math.floor(w * 0.85), y, 1, 1, 2, 0, 1, 1);
        const d = ctx2d.getImageData(0, 0, 3, 1).data;
        const lums = [
          0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2],
          0.2126 * d[4] + 0.7152 * d[5] + 0.0722 * d[6],
          0.2126 * d[8] + 0.7152 * d[9] + 0.0722 * d[10],
        ].sort((a, b) => a - b);
        stats.themeSamples++;
        return lums[1] < 145 ? 'dark' : 'light';
      } catch {
        sampleCanvas = null;
        return fallbackTheme || 'light';
      }
    }

    function createBlueVIcon(doc) {
      const ns = 'http://www.w3.org/2000/svg';
      if (typeof doc.createElementNS === 'function') {
        const svg = doc.createElementNS(ns, 'svg');
        svg.setAttribute('class', 'sns-v');
        svg.setAttribute('viewBox', '0 0 22 22');
        svg.setAttribute('aria-hidden', 'true');
        const path = doc.createElementNS(ns, 'path');
        path.setAttribute('d', BLUE_V_PATH);
        svg.appendChild(path);
        return svg;
      }
      const span = doc.createElement('span');
      span.className = 'sns-v';
      span.textContent = '✓';
      return span;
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

    function buildThreadElement(doc, card, { imgSrc = '', inAlbum = false } = {}) {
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
      const pref = Chatu8SnsStore.getPrefSync(card.id);
      const likedSet = new Set(pref.liked || []);

      if (sns.poster) {
        const p = sns.poster;
        const metaBar = elText(doc, 'div', 'sns-meta');
        const left = elText(doc, 'span', 'sns-poster');
        if (card.isBonusEgg) left.appendChild(elText(doc, 'span', 'sns-bonus-pill', '🎲 番外特典'));
        left.appendChild(elText(doc, 'span', 'sns-name', p.name));
        if (p.verified) left.appendChild(createBlueVIcon(doc));
        if (p.handle) left.appendChild(elText(doc, 'span', 'sns-handle', p.handle));
        left.appendChild(elText(doc, 'span', 'sns-dot', '·'));
        left.appendChild(elText(doc, 'span', 'sns-time', p.time));
        metaBar.appendChild(left);
        const right = elText(doc, 'span', 'sns-poster');
        right.appendChild(elText(doc, 'span', '', p.stats));
        if (!inAlbum && imgSrc && typeof Chatu8BoundVault !== 'undefined') {
          let savedId = '';
          const saveBtn = elText(doc, 'button', 'sns-toolbtn', '⭐');
          saveBtn.type = 'button';
          saveBtn.title = '收藏图文到绑定相册';
          saveBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (savedId) {
              await Chatu8BoundVault.removeCard(savedId);
              savedId = '';
              saveBtn.textContent = '⭐';
              if (typeof showToast === 'function') showToast('已从图文相册移除');
            } else {
              const ctx = stAdapter.getContext();
              const saved = await Chatu8BoundVault.saveCard({
                characterId: ctx?.characterId ?? '',
                carrierType: 'sns',
                imgUrl: imgSrc,
                size: card.size || '832x1216',
                title: p.name || '推文收藏',
                rawFrontendXml: Chatu8SnsProtocol.serializeSnsRepliesToXml(sns),
              });
              if (saved) {
                savedId = saved.id;
                saveBtn.textContent = '★';
                if (typeof showToast === 'function') showToast('⭐ 已收藏推文图文至相册');
              }
            }
          });
          Chatu8BoundVault.findByUrl(imgSrc, 'sns').then(hit => {
            if (hit && host.isConnected) { savedId = hit.id; saveBtn.textContent = '★'; }
          }).catch(() => {});
          right.appendChild(saveBtn);
          if (typeof Chatu8FolioRuntime !== 'undefined') {
            const albBtn = elText(doc, 'button', 'sns-toolbtn', '📖');
            albBtn.type = 'button';
            albBtn.title = '打开图文绑定相册';
            albBtn.addEventListener('click', (e) => { e.stopPropagation(); Chatu8FolioRuntime.openBoundAlbumModal(); });
            right.appendChild(albBtn);
          }
        }
        metaBar.appendChild(right);
        root.appendChild(metaBar);
      }

      const replies = sns.replies || [];
      if (replies.length > 0) {
        const list = elText(doc, 'div', 'sns-list');
        const expanded = Boolean(pref.expanded);
        const likeButtons = [];

        replies.forEach((r, idx) => {
          const item = elText(doc, 'div', 'sns-item' + (!expanded && idx >= FOLD_THRESHOLD ? ' is-folded' : ''));
          const head = elText(doc, 'div', 'sns-head');
          head.appendChild(elText(doc, 'span', 'sns-name', r.name));
          if (r.verified) head.appendChild(createBlueVIcon(doc));
          if (r.handle) head.appendChild(elText(doc, 'span', 'sns-handle', r.handle));
          head.appendChild(elText(doc, 'span', 'sns-dot', '·'));
          head.appendChild(elText(doc, 'span', 'sns-time', r.time));
          item.appendChild(head);

          if (r.replyTo) {
            const rt = elText(doc, 'div', 'sns-replyto', '回复 ');
            rt.appendChild(elText(doc, 'span', '', r.replyTo));
            item.appendChild(rt);
          }

          item.appendChild(elText(doc, 'div', 'sns-body', r.text));

          const acts = elText(doc, 'div', 'sns-acts');
          acts.appendChild(elText(doc, 'span', '', '💬'));
          acts.appendChild(elText(doc, 'span', '', '🔁'));

          const isLiked = likedSet.has(idx);
          const likeBtn = doc.createElement('button');
          likeBtn.type = 'button';
          likeBtn.className = 'sns-likebtn' + (isLiked ? ' liked' : '');
          likeBtn.dataset.replyIdx = String(idx);
          likeBtn.dataset.baseLikes = String(r.likesNum);
          const ic = elText(doc, 'span', 'lk-ic', isLiked ? '♥' : '♡');
          const num = elText(doc, 'span', 'lk-num', String(isLiked ? r.likesNum + 1 : r.likesNum));
          likeBtn.appendChild(ic);
          likeBtn.appendChild(num);
          likeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const nowLiked = !likeBtn.classList.contains('liked');
            likeBtn.classList.toggle('liked', nowLiked);
            ic.textContent = nowLiked ? '♥' : '♡';
            num.textContent = String(nowLiked ? r.likesNum + 1 : r.likesNum);
            if (nowLiked) likedSet.add(idx); else likedSet.delete(idx);
            const cur = Chatu8SnsStore.getPrefSync(card.id);
            Chatu8SnsStore.savePref(card.id, { ...cur, liked: [...likedSet] });
          });
          likeButtons.push({ idx, likeBtn, ic, num, base: r.likesNum });
          acts.appendChild(likeBtn);
          item.appendChild(acts);
          list.appendChild(item);
        });

        root.appendChild(list);

        if (!expanded && replies.length > FOLD_THRESHOLD) {
          const hiddenCnt = replies.length - FOLD_THRESHOLD;
          const moreBtn = elText(doc, 'button', 'sns-more', `展开另外 ${hiddenCnt} 条角色回复`);
          moreBtn.type = 'button';
          moreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const folded = list.querySelectorAll?.('.is-folded') || [];
            for (const f of folded) f.classList.remove('is-folded');
            moreBtn.remove();
            const cur = Chatu8SnsStore.getPrefSync(card.id);
            Chatu8SnsStore.savePref(card.id, { ...cur, expanded: true });
          });
          root.appendChild(moreBtn);
        }

        // 异步从 IDB 水合点赞/展开状态（首次读盘不阻塞首帧渲染）
        Chatu8SnsStore.loadPref(card.id).then((loaded) => {
          if (!host.isConnected || !loaded) return;
          if (Array.isArray(loaded.liked) && loaded.liked.length) {
            for (const lb of likeButtons) {
              if (loaded.liked.includes(lb.idx) && !lb.likeBtn.classList.contains('liked')) {
                likedSet.add(lb.idx);
                lb.likeBtn.classList.add('liked');
                lb.ic.textContent = '♥';
                lb.num.textContent = String(lb.base + 1);
              }
            }
          }
          if (loaded.expanded) {
            const folded = list.querySelectorAll?.('.is-folded') || [];
            for (const f of folded) f.classList.remove('is-folded');
            root.querySelector?.('.sns-more')?.remove?.();
          }
        }).catch(() => {});
      }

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
          if (ctx && mesId >= 0) Chatu8SnsStore.updateMessageCardTheme(ctx, mesId, card.id, theme);
        }
      }
    }

    function buildSnsPreviewCard(doc, imgUrl, snsData) {
      const box = doc.createElement('div');
      box.className = 'st-chatu8-image-container fg-sns-bound st-chatu8-sns-card theme-dark';
      box.style.cssText = 'width:100%;max-width:430px;margin:0 auto;border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,.15);background:#15181e;';
      const img = doc.createElement('img');
      img.src = imgUrl;
      img.style.cssText = 'width:100%;display:block;';
      box.appendChild(img);
      if (snsData) {
        box.appendChild(buildThreadElement(doc, { id: 'al_' + Chatu8SnsProtocol.fnv1aHex(imgUrl), sns: snsData }, { imgSrc: imgUrl, inAlbum: true }));
      }
      return box;
    }

    function mountCardOnContainer(img, container, card, ctx, mesId) {
      if (!img || !container || !card) return false;
      if (card.folio && typeof Chatu8FolioRuntime !== 'undefined') {
        const ok = Chatu8FolioRuntime.mountFolioOnContainer(img, container, card, ctx, mesId);
        if (ok) {
          watchBoundSpan(container.closest?.('.st-chatu8-image-span'));
          stats.mounts++;
        }
        return ok;
      }
      if (!card.sns) return false;
      const doc = container.ownerDocument || topDoc;
      ensureHostStyle(doc);

      const imgSrc = img.currentSrc || img.src || '';
      const existing = boundContainers.get(container);
      if (existing && existing.cardId === card.id && existing.threadEl?.isConnected && existing.threadEl.parentNode === container) {
        if (existing.boundSrc !== imgSrc || existing.imgEl !== img) {
          existing.boundSrc = imgSrc;
          existing.imgEl = img;
          applyVisualCalibration(img, container, card, ctx, mesId);
        }
        return true;
      }

      // 清理容器内旧的评论/手札节点（不碰 img 节点本身！）
      const staleThreads = container.querySelectorAll?.('.fg-sns-thread, .fg-folio-host') || [];
      for (const st of staleThreads) st.remove();

      const initOrient = (img.naturalWidth && img.naturalHeight)
        ? (img.naturalWidth > img.naturalHeight ? 'landscape' : 'portrait')
        : Chatu8SnsProtocol.parseOrientFromSize(card.size);
      const initTheme = card.theme === 'dark' ? 'dark' : 'light';

      container.classList.add('fg-sns-bound', 'st-chatu8-sns-card');
      container.classList.toggle('theme-dark', initTheme === 'dark');
      container.classList.toggle('theme-light', initTheme !== 'dark');
      container.setAttribute('data-orient', initOrient);

      const collapseWrap = container.closest?.('.st-chatu8-collapse-wrapper');
      if (collapseWrap) collapseWrap.classList.add('fg-sns-collapse');

      const threadEl = buildThreadElement(doc, card, { imgSrc });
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

    function watchBoundSpan(span) {
      if (!span || watchedSpans.has(span) || typeof topWin?.MutationObserver !== 'function') return;
      try {
        if (!spanReplaceObserver) {
          spanReplaceObserver = new topWin.MutationObserver((muts) => {
            if (!active || !isEnabled()) return;
            for (const m of muts) {
              const targetSpan = m.target;
              if (!targetSpan || !targetSpan.isConnected) continue;
              const newImg = targetSpan.querySelector?.('.st-chatu8-image-container > img');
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

    function extractButtonAndMes(img, container) {
      const span = container.closest?.('.st-chatu8-image-span') || img.closest?.('.st-chatu8-image-span') || null;
      let btn = span?.previousElementSibling || null;
      if (!btn && span?.parentNode?.children) {
        const idx = span.parentNode.children.indexOf(span);
        if (idx > 0) btn = span.parentNode.children[idx - 1];
      }
      if (btn && !(btn.matches ? btn.matches('button.image-tag-button') : (btn.tagName === 'BUTTON' && btn.classList?.contains('image-tag-button')))) {
        btn = null;
      }
      if (btn && span?.dataset?.requestId && btn.dataset?.requestId && btn.dataset.requestId !== span.dataset.requestId) {
        btn = null;
      }
      const mesEl = (span || container).closest?.('.mes') || null;
      const rawMesId = mesEl?.getAttribute?.('mesid');
      const mesId = rawMesId != null && rawMesId !== '' && Number.isInteger(Number(rawMesId)) ? Number(rawMesId) : -1;
      const rawLink = btn?.dataset?.link || '';
      return { span, btn, mesEl, mesId, rawLink };
    }

    function matchCardInList(cards, digests) {
      if (!Array.isArray(cards) || !cards.length) return null;
      const exact = cards.find(c =>
        (digests.tagDigest && c.tagDigest === digests.tagDigest) ||
        (digests.normDigest && c.normDigest === digests.normDigest) ||
        (digests.looseDigest && c.looseDigest === digests.looseDigest)
      );
      if (exact) return exact;
      if (digests.sceneDigest) {
        const sceneHits = cards.filter(c => c.sceneDigest && c.sceneDigest === digests.sceneDigest);
        if (sceneHits.length === 1) return sceneHits[0];
      }
      return null;
    }

    function matchPendingBlock(digests, chatKey, epoch) {
      if (!digests.normDigest && !digests.looseDigest && !digests.tagDigest) return { block: null, ambiguous: false };
      const exactCandidates = [];
      const sceneCandidates = [];
      for (const batch of pendingBatches.values()) {
        if (batch.epoch !== epoch) continue;
        if (batch.chatKey && chatKey && batch.chatKey !== chatKey) continue;
        for (const b of batch.blocks) {
          if (b.bound) continue;
          const exactHit = (digests.tagDigest && b.tagDigest === digests.tagDigest) ||
                           (digests.normDigest && b.normDigest === digests.normDigest) ||
                           (digests.looseDigest && b.looseDigest === digests.looseDigest);
          if (exactHit) exactCandidates.push({ batch, block: b });
          else if (digests.sceneDigest && b.sceneDigest && b.sceneDigest === digests.sceneDigest) {
            sceneCandidates.push({ batch, block: b });
          }
        }
      }
      const candidates = exactCandidates.length ? exactCandidates : sceneCandidates;
      if (!candidates.length) return { block: null, ambiguous: false };
      if (candidates.some(c => c.block.ambiguous)) return { block: null, ambiguous: true };
      const sigs = new Set(candidates.map(c => c.block.snsSig));
      if (sigs.size > 1) return { block: null, ambiguous: true };
      const chosen = candidates.find(c => c.block.folio || c.block.sns);
      return { block: chosen ? chosen.block : null, batch: chosen ? chosen.batch : null, ambiguous: false };
    }

    function createCardFromBlock(b) {
      return {
        id: (b.folio ? 'f_' : 'c_') + (b.looseDigest || b.normDigest || b.tagDigest).slice(0, 12),
        tagDigest: b.tagDigest,
        normDigest: b.normDigest,
        looseDigest: b.looseDigest || '',
        sceneDigest: b.sceneDigest || '',
        anchorDigest: b.anchorDigest,
        size: b.size,
        isBonusEgg: Boolean(b.isBonusEgg),
        theme: '',
        skinOverride: '',
        timeOverride: '',
        folio: b.folio || null,
        sns: b.folio ? null : (b.sns || null),
      };
    }

    function prebindButtonsInDoc(rootEl, mesId, ctx, chatKey) {
      if (!rootEl) return 0;
      const msg = ctx?.chat?.[mesId];
      if (!msg) return 0;
      const btns = rootEl.querySelectorAll?.('.image-tag-button') || [];
      let boundNow = 0;
      for (const btn of btns) {
        const rawLink = btn?.dataset?.link || '';
        if (!rawLink) continue;
        const digests = Chatu8SnsProtocol.digestChatu8ButtonLink(rawLink);
        if (!digests.looseDigest && !digests.normDigest) continue;
        const persisted = Chatu8SnsStore.readMessageCards(msg);
        if (matchCardInList(persisted, digests)) continue;
        const matched = matchPendingBlock(digests, chatKey, snsEpoch);
        if (matched.ambiguous) { stats.ignoredAmbiguous++; continue; }
        if (matched.block && (matched.block.folio || matched.block.sns)) {
          const card = createCardFromBlock(matched.block);
          matched.block.bound = true;
          Chatu8SnsStore.writeMessageCard(ctx, mesId, card, { chatKey, persist: true });
          boundNow++;
        }
      }
      return boundNow;
    }

    // 按钮落地即提前将待绑定批次持久化进 extra + IDB（不等漫长生图完成，防止刷屏/切聊天/手动稍后点击丢评）
    function prebindButtonsInElement(mesEl, mesId, ctx, chatKey) {
      if (!mesEl || mesId < 0 || pendingBatches.size === 0) return 0;
      let boundNow = prebindButtonsInDoc(mesEl, mesId, ctx, chatKey);
      const iframes = mesEl.querySelectorAll?.('iframe') || [];
      for (const fr of iframes) {
        try {
          if (fr.contentDocument) boundNow += prebindButtonsInDoc(fr.contentDocument, mesId, ctx, chatKey);
        } catch {}
      }
      if (boundNow > 0) pruneStaleBatches();
      return boundNow;
    }

    function resolveAndMountImg(img) {
      if (!active || !isEnabled() || !img || !img.isConnected) return false;
      const container = img.closest?.('.st-chatu8-image-container');
      if (!container) return false;
      // O(1) 快速通道：已完整绑定且未换图的容器直接跳过，避免多图水合期重复哈希计算
      if (container.classList.contains('fg-folio-bound') && typeof Chatu8FolioRuntime !== 'undefined' && Chatu8FolioRuntime.isContainerBoundWith?.(container, img)) {
        return true;
      }
      const existingSns = boundContainers.get(container);
      const curSrc = img.currentSrc || img.src || '';
      if (existingSns && existingSns.imgEl === img && existingSns.boundSrc === curSrc && existingSns.threadEl?.isConnected && existingSns.threadEl.parentNode === container) {
        return true;
      }
      const ctx = stAdapter.getContext();
      const chatKey = Chatu8SnsStore.getCurrentChatKey(ctx);
      const { mesId, rawLink } = extractButtonAndMes(img, container);
      if (!rawLink) return false;

      const digests = Chatu8SnsProtocol.digestChatu8ButtonLink(rawLink);
      if (!digests.normDigest && !digests.looseDigest) return false;
      const msg = (ctx?.chat && mesId >= 0) ? ctx.chat[mesId] : null;
      const swipeId = Chatu8SnsStore.getSwipeId(msg);

      // 优先级 S：当前消息 + 当前 swipe 已持久化的 extra.fg_sns_replies
      if (msg) {
        const persisted = Chatu8SnsStore.readMessageCards(msg);
        const found = matchCardInList(persisted, digests);
        if (found) {
          return mountCardOnContainer(img, container, found, ctx, mesId);
        }
      }

      // 优先级 A：当前会话待绑定批次精确唯一匹配
      const matched = matchPendingBlock(digests, chatKey, snsEpoch);
      if (matched.ambiguous) {
        stats.ignoredAmbiguous++;
        return false;
      }
      if (matched.block && (matched.block.folio || matched.block.sns)) {
        const card = createCardFromBlock(matched.block);
        matched.block.bound = true;
        if (msg && mesId >= 0) {
          Chatu8SnsStore.writeMessageCard(ctx, mesId, card, { chatKey, persist: true });
        }
        pruneStaleBatches();
        return mountCardOnContainer(img, container, card, ctx, mesId);
      }

      // 优先级 B：本机内存/IDB 兜底（防止其他插件清掉 extra 时丢失）
      const memHit = Chatu8SnsStore.getMemCard(chatKey, swipeId, digests);
      if (memHit) {
        return mountCardOnContainer(img, container, memHit, ctx, mesId);
      }
      const captureEpoch = snsEpoch;
      Chatu8SnsStore.getIdbCard(chatKey, swipeId, digests).then((idbCard) => {
        if (!idbCard || !active || !isEnabled() || captureEpoch !== snsEpoch || !img.isConnected) return;
        mountCardOnContainer(img, container, idbCard, stAdapter.getContext(), mesId);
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

    function scanFloorElement(mesEl) {
      if (!mesEl || !active || !isEnabled()) return;
      stats.domScans++;
      const imgs = mesEl.querySelectorAll?.('.st-chatu8-image-container > img') || [];
      for (const img of imgs) {
        if (img.complete && img.naturalWidth > 0) resolveAndMountImg(img);
        else resolveAndMountImg(img); // 允许尚未解码完成时先挂骨架并在 load 时校准吸色
      }
      // 同源 iframe 补偿（仅在有 SNS 任务的楼层检查）
      const iframes = mesEl.querySelectorAll?.('iframe') || [];
      for (const fr of iframes) {
        try {
          const idoc = fr.contentDocument;
          if (!idoc) continue;
          ensureDocListeners(idoc);
          const fImgs = idoc.querySelectorAll?.('.st-chatu8-image-container > img') || [];
          for (const fImg of fImgs) resolveAndMountImg(fImg);
        } catch {}
      }
    }

    function sweepKnownSnsFloors() {
      if (!active || !isEnabled()) return { pendingFloors: 0 };
      const ctx = stAdapter.getContext();
      const chat = ctx?.chat;
      if (!Array.isArray(chat) || !topDoc?.querySelector) return { pendingFloors: 0 };
      const chatKey = Chatu8SnsStore.getCurrentChatKey(ctx);

      const targetMesIds = new Set();
      for (let i = 0; i < chat.length; i++) {
        if (Chatu8SnsStore.readMessageCards(chat[i]).length > 0) targetMesIds.add(i);
      }

      // 若存在待绑定批次，检查所有当前可见 .mes 里的按钮提前落盘（兼容较早楼层补图）
      if (pendingBatches.size > 0) {
        const chatRoot = topDoc.getElementById?.('chat') || topDoc;
        const visibleMes = chatRoot.querySelectorAll?.('.mes') || [];
        for (const el of visibleMes) {
          const id = Number(el?.getAttribute?.('mesid'));
          if (Number.isInteger(id) && id >= 0) {
            prebindButtonsInElement(el, id, ctx, chatKey);
            targetMesIds.add(id);
          }
        }
      }

      if (!targetMesIds.size) return { pendingFloors: 0 };
      let unmountedExpected = 0;
      for (const mesId of targetMesIds) {
        const mesEl = topDoc.querySelector(`.mes[mesid="${mesId}"]`);
        if (!mesEl) continue;
        if (pendingBatches.size > 0) prebindButtonsInElement(mesEl, mesId, ctx, chatKey);
        scanFloorElement(mesEl);
        const expected = Chatu8SnsStore.readMessageCards(chat[mesId]).length;
        const mounted = (mesEl.querySelectorAll?.('.fg-sns-thread') || []).length + (mesEl.querySelectorAll?.('.fg-folio-host') || []).length;
        if (expected > mounted) unmountedExpected += (expected - mounted);
      }
      return { pendingFloors: unmountedExpected };
    }

    function scheduleBoundedBatchChecks() {
      clearRetryTimers();
      for (const delay of [0, 80, 300, 1000, 2500]) {
        const t = setTimeout(() => {
          if (!active || !isEnabled() || pendingBatches.size === 0) {
            clearRetryTimers();
            return;
          }
          sweepKnownSnsFloors();
          pruneStaleBatches();
          if (pendingBatches.size === 0) clearRetryTimers();
        }, delay);
        retryTimers.push(t);
      }
    }

    // 刷新/切聊天后，仅对含已存推文记录但智绘姬仍在异步读 IDB 的楼层做有限次水合补扫（全部挂齐立刻停表）
    function scheduleHydrationSweep() {
      clearHydrateTimers();
      if (!active || !isEnabled() || !hasWork) return;
      for (const delay of [50, 250, 700, 1500, 3000]) {
        const t = setTimeout(() => {
          if (!active || !isEnabled() || !hasWork) { clearHydrateTimers(); return; }
          const res = sweepKnownSnsFloors();
          if (res.pendingFloors === 0 && pendingBatches.size === 0) clearHydrateTimers();
        }, delay);
        hydrateTimers.push(t);
      }
    }

    function clearRetryTimers() {
      for (const t of retryTimers) clearTimeout(t);
      retryTimers = [];
    }

    function clearHydrateTimers() {
      for (const t of hydrateTimers) clearTimeout(t);
      hydrateTimers = [];
    }

    function clearImgRespTimers() {
      for (const t of imgRespTimers) clearTimeout(t);
      imgRespTimers.clear();
    }

    function probeIdbWorkIfIdle() {
      if (hasWork || !active || !isEnabled() || !activeChatKey) return;
      const capEpoch = snsEpoch;
      Chatu8SnsStore.hasIdbCardsForChat(activeChatKey).then((found) => {
        if (!found || !active || !isEnabled() || capEpoch !== snsEpoch) return;
        hasWork = true;
        scheduleHydrationSweep();
      }).catch(() => {});
    }

    function onLlmRequest(payload) {
      if (isDestroyed || !payload || typeof payload !== 'object') return;
      const reqId = payload.id || payload.requestId;
      if (!reqId) return;
      pruneStaleBatches();
      const chatKey = Chatu8SnsStore.getCurrentChatKey();
      reqMetaMap.set(String(reqId), {
        chatKey,
        chatEpoch: chatSessionEpoch,
        candidates: WardrobeCasting.captureCandidateMap(chatKey),
        candidateRules: WardrobeCasting.captureCandidateRules(chatKey),
        epoch: snsEpoch,
        ts: Date.now(),
      });
    }

    function onLlmResponse(payload) {
      if (isDestroyed || !payload || typeof payload !== 'object') return;
      if (payload.success === false || payload.testMode) return;
      const raw = typeof extractChatu8FullReplyText === 'function'
        ? extractChatu8FullReplyText(payload)
        : String(payload.result || payload.data?.reply || '');
      if (!raw) return;

      const reqId = String(payload.id || payload.requestId || ('b_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)));
      const reqMeta = reqMetaMap.get(reqId);
      const chatKey = Chatu8SnsStore.getCurrentChatKey();
      if (reqMeta && (reqMeta.chatKey !== chatKey || reqMeta.chatEpoch !== chatSessionEpoch)) return;
      // 衣柜跟随生图回传，独立于推文/手札的启停和 DOM 生命周期。
      const answer = payload.data?.choices?.[0]?.message?.content ?? raw;
      const wardrobeSave = /<wardrobe_save>/i.test(answer)
        ? WardrobeCasting.parseAndApplyWardrobeSave(answer, chatKey, reqMeta?.candidates, reqMeta?.candidateRules).catch(() => null) : null;
      if (!active || !isEnabled() || (reqMeta && reqMeta.epoch !== snsEpoch) || !/<(?:sns_replies|folio_note)>/i.test(raw)) return wardrobeSave;

      const blocks = Chatu8SnsProtocol.extractChatu8ImageBlocks(raw);
      if (!blocks.some(b => (b.folio || b.sns) && !b.ambiguous)) {
        if (blocks.some(b => b.ambiguous)) stats.ignoredAmbiguous++;
        return;
      }

      pendingBatches.set(reqId, {
        chatKey,
        epoch: snsEpoch,
        createdAt: Date.now(),
        blocks,
      });
      pruneStaleBatches();
      hasWork = true;
      scheduleBoundedBatchChecks();
      return wardrobeSave;
    }

    function onDocImageLoad(ev) {
      if (!active || !hasWork || !isEnabled()) return;
      const img = ev?.target;
      if (!img || img.tagName !== 'IMG') return;
      if (!img.closest?.('.st-chatu8-image-container')) return;
      scheduleImgMount(img);
    }

    function onDocCollapseClick(ev) {
      if (!active || !hasWork || !isEnabled()) return;
      const header = ev?.target?.closest?.('.st-chatu8-collapse-header');
      if (!header) return;
      const wrapper = header.closest?.('.st-chatu8-collapse-wrapper');
      if (!wrapper) return;
      const raf = topWin?.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
      raf(() => {
        if (!active || !isEnabled() || !wrapper.isConnected) return;
        if (wrapper.dataset?.collapsed === 'false') {
          const imgs = wrapper.querySelectorAll?.('.st-chatu8-image-container > img') || [];
          for (const img of imgs) resolveAndMountImg(img);
        }
      });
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
      snsEpoch++;
      clearRetryTimers();
      clearHydrateTimers();
      clearImgRespTimers();
      clearWatchedSpans();
      pendingBatches.clear();
      // 故意保留 reqMetaMap（由 TTL/上限清理），以便识别切聊天后才迟到的旧 llmRequestId 响应并丢弃！
      pendingImgQueue.clear();
      activeChatKey = Chatu8SnsStore.getCurrentChatKey();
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
          if (pendingBatches.size > 0 || Chatu8SnsStore.readMessageCards(msg).length > 0) {
            if (pendingBatches.size > 0) prebindButtonsInElement(mesEl, Number(mesId), ctx, Chatu8SnsStore.getCurrentChatKey(ctx));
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
      if (payload && payload.success === false) return;
      const reqId = payload?.id ? String(payload.id) : '';
      const capturedEpoch = snsEpoch;
      let done = false;
      for (const delay of [30, 180, 500, 1200]) {
        const t = setTimeout(() => {
          imgRespTimers.delete(t);
          if (done || !active || !isEnabled() || capturedEpoch !== snsEpoch) return;
          if (reqId && topDoc?.querySelectorAll) {
            const esc = typeof topWin?.CSS?.escape === 'function' ? topWin.CSS.escape(reqId) : reqId.replace(/"/g, '\\"');
            const imgs = topDoc.querySelectorAll(`span[data-request-id="${esc}"] .st-chatu8-image-container > img`);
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
      for (const doc of docs) {
        try {
          const threads = doc.querySelectorAll?.('.fg-sns-thread') || [];
          for (const t of threads) t.remove();
          const cards = doc.querySelectorAll?.('.fg-sns-bound') || [];
          for (const c of cards) {
            const rec = boundContainers.get(c);
            if (rec?.disconnectSrc) rec.disconnectSrc();
            c.classList.remove('fg-sns-bound', 'st-chatu8-sns-card', 'theme-light', 'theme-dark');
            c.removeAttribute('data-orient');
          }
          const wraps = doc.querySelectorAll?.('.fg-sns-collapse') || [];
          for (const w of wraps) w.classList.remove('fg-sns-collapse');
          doc.getElementById?.(STYLE_ID)?.remove?.();
        } catch {}
      }
      styledDocs.clear();
    }

    function start() {
      if (active || isDestroyed || !isEnabled()) return;
      active = true;
      snsEpoch++;
      snsAbort = new AbortController();
      activeChatKey = Chatu8SnsStore.getCurrentChatKey();
      ensureDocListeners(topDoc);
      if (typeof installChatu8PreGenGate === 'function') installChatu8PreGenGate();
      refreshHasWorkFlag();
      if (hasWork) {
        sweepKnownSnsFloors();
        scheduleHydrationSweep();
      } else {
        probeIdbWorkIfIdle();
      }
    }

    function stop({ restoreDom = true } = {}) {
      active = false;
      clearRetryTimers();
      clearHydrateTimers();
      clearImgRespTimers();
      clearWatchedSpans();
      if (rafHandle) {
        try { (topWin?.cancelAnimationFrame || clearTimeout)(rafHandle); } catch {}
        rafHandle = 0;
      }
      pendingImgQueue.clear();
      pendingBatches.clear();
      if (isDestroyed) reqMetaMap.clear();
      for (const u of unsubs) { try { u(); } catch {} }
      unsubs = [];
      if (snsAbort) { try { snsAbort.abort(); } catch {} snsAbort = null; }
      if (restoreDom) unmountAllCards();
      attachedDocs.clear();
      sampleCanvas = null;
      hasWork = false;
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
      return Chatu8SnsStore.clearSnsLocalCache()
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
