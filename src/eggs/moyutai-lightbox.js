  // ==================== 摸鱼台全站最高层级无遮挡缩放灯箱 (eggs/moyutai-lightbox.js) ====================
  function moyutaiIsSafeLightboxUrl(u) {
    const s = String(u || '').trim();
    return /^(?:https?:\/\/|data:image\/|blob:)/i.test(s);
  }
  function moyutaiInferImgExt(u) {
    const s = String(u || '').toLowerCase();
    if (s.startsWith('data:image/png') || /\.png(?:[?#]|$)/.test(s)) return 'png';
    if (s.startsWith('data:image/jpeg') || /\.jpe?g(?:[?#]|$)/.test(s)) return 'jpg';
    if (s.startsWith('data:image/gif') || /\.gif(?:[?#]|$)/.test(s)) return 'gif';
    return 'webp';
  }
  function moyutaiOpenLightbox(customUrl, customTitle) {
    const isCustom = typeof customUrl === 'string' && customUrl.trim().length > 0;
    if (isCustom) {
      const cleaned = customUrl.trim();
      if (!moyutaiIsSafeLightboxUrl(cleaned)) {
        if (typeof showToast === 'function') showToast('图片地址协议不受支持', true);
        return;
      }
      moyutaiRuntime.lightboxCustomUrl = cleaned;
      moyutaiRuntime.lightboxCustomTitle = typeof customTitle === 'string' ? customTitle : '图片预览';
    } else {
      const active = moyutaiRuntime.history.find((h) => h.id === moyutaiRuntime.activeHistoryId) || moyutaiRuntime.history[0];
      if (!active) return;
      moyutaiRuntime.lightboxCustomUrl = '';
      moyutaiRuntime.lightboxCustomTitle = '';
    }
    moyutaiRuntime.lightboxOpen = true;
    moyutaiRuntime.lightboxZoom = 1;
    moyutaiRuntime.lightboxPanX = 0;
    moyutaiRuntime.lightboxPanY = 0;
    if (typeof OverlayStack !== 'undefined') OverlayStack.push('moyutai-lightbox', moyutaiCloseLightbox, () => Boolean(moyutaiRuntime.lightboxOpen));
    moyutaiRenderLightbox();
  }

  function moyutaiCloseLightbox() {
    moyutaiRuntime.lightboxOpen = false;
    moyutaiRuntime.lightboxCustomUrl = '';
    moyutaiRuntime.lightboxCustomTitle = '';
    moyutaiRuntime.lightboxZoom = 1;
    moyutaiRuntime.lightboxPanX = 0;
    moyutaiRuntime.lightboxPanY = 0;
    if (typeof OverlayStack !== 'undefined') OverlayStack.remove('moyutai-lightbox');
    const lb = topDoc.getElementById('fg_moyutai_lightbox');
    if (lb) lb.remove();
  }

  function moyutaiRenderLightbox() {
    let lb = topDoc.getElementById('fg_moyutai_lightbox');
    if (!moyutaiRuntime.lightboxOpen) { if (lb) lb.remove(); return; }
    const isCustom = Boolean(moyutaiRuntime.lightboxCustomUrl);
    const hist = moyutaiRuntime.history;
    const curIdx = isCustom ? -1 : Math.max(0, hist.findIndex((h) => h.id === moyutaiRuntime.activeHistoryId));
    const active = isCustom ? null : hist[curIdx];
    const imgSrc = isCustom ? moyutaiRuntime.lightboxCustomUrl : (active && active.imageData);
    if (!imgSrc || !moyutaiIsSafeLightboxUrl(imgSrc)) { moyutaiCloseLightbox(); return; }
    const lbMountRoot = (typeof getMountRoot === 'function' ? getMountRoot() : null) || topDoc.documentElement || topDoc.body;
    if (!lb) {
      lb = topDoc.createElement('div');
      lb.id = 'fg_moyutai_lightbox';
      lb.className = 'fg-lightbox';
      lb.setAttribute('data-tt-mobile-surface', 'fullscreen-window');
      lbMountRoot.appendChild(lb);
    } else if (lb.parentNode !== lbMountRoot || lbMountRoot.lastElementChild !== lb) {
      lb.setAttribute('data-tt-mobile-surface', 'fullscreen-window');
      lbMountRoot.appendChild(lb);
    }
    const zoomPct = Math.round((moyutaiRuntime.lightboxZoom || 1) * 100);
    const dlExt = moyutaiInferImgExt(imgSrc);
    const titleLabel = isCustom
      ? (moyutaiRuntime.lightboxCustomTitle || '图片预览')
      : `${curIdx + 1} / ${hist.length} · ${active.backend || 'novelai'}`;

    lb.innerHTML = `
      <div class="fg-lb-top">
        <div class="fg-lb-title">${moyutaiEscapeHtml(titleLabel)}</div>
        <button class="fg-lb-btn close" type="button" id="fg_lb_close">✕ 关闭</button>
      </div>
      <div class="fg-lightbox-stage" id="fg_lb_stage">
        <img class="fg-lightbox-img" id="fg_lb_img" src="${moyutaiEscapeHtml(imgSrc)}" alt="预览大图" draggable="false" />
        <div class="fg-lb-hint">双击或双指捏合缩放 · 放大后单指拖移</div>
      </div>
      <div class="fg-lb-foot">
        <div class="fg-lightbox-bar">
          ${!isCustom && hist.length > 1 ? `<button class="fg-lb-btn icon" type="button" id="fg_lb_prev" ${curIdx >= hist.length - 1 ? 'disabled' : ''} title="上一张">◀</button>` : ''}
          <button class="fg-lb-btn" type="button" id="fg_lb_zoom_toggle" title="点击切换 100% / 200%">🔍 ${zoomPct}%</button>
          ${!isCustom && hist.length > 1 ? `<button class="fg-lb-btn icon" type="button" id="fg_lb_next" ${curIdx <= 0 ? 'disabled' : ''} title="下一张">▶</button>` : ''}
          ${!isCustom ? `<button class="fg-lb-btn" type="button" id="fg_lb_cover" title="设为当前画风本机封面">🎨 封面</button>` : ''}
          <a class="fg-lb-btn primary" href="${moyutaiEscapeHtml(imgSrc)}" download="${isCustom ? `egg_preview.${dlExt}` : `moyutai_${active.ts}.${dlExt}`}" target="_blank" rel="noopener noreferrer">💾 保存</a>
        </div>
      </div>
    `;

    const stage = lb.querySelector('#fg_lb_stage');
    const imgEl = lb.querySelector('#fg_lb_img');
    const zoomBtn = lb.querySelector('#fg_lb_zoom_toggle');

    const clampPan = () => {
      const z = moyutaiRuntime.lightboxZoom || 1;
      if (z <= 1.01) {
        moyutaiRuntime.lightboxPanX = 0;
        moyutaiRuntime.lightboxPanY = 0;
        return;
      }
      const sw = stage ? stage.clientWidth : 360;
      const sh = stage ? stage.clientHeight : 600;
      const maxX = Math.max(60, (sw * (z - 1)) * 0.65);
      const maxY = Math.max(60, (sh * (z - 1)) * 0.65);
      moyutaiRuntime.lightboxPanX = Math.max(-maxX, Math.min(maxX, moyutaiRuntime.lightboxPanX || 0));
      moyutaiRuntime.lightboxPanY = Math.max(-maxY, Math.min(maxY, moyutaiRuntime.lightboxPanY || 0));
    };

    const applyTransform = (animate) => {
      clampPan();
      const z = moyutaiRuntime.lightboxZoom || 1;
      const tx = Math.round(moyutaiRuntime.lightboxPanX || 0);
      const ty = Math.round(moyutaiRuntime.lightboxPanY || 0);
      if (imgEl) {
        imgEl.style.transition = animate ? 'transform .18s ease-out' : 'none';
        imgEl.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${z})`;
      }
      if (zoomBtn) zoomBtn.textContent = `🔍 ${Math.round(z * 100)}%`;
    };
    applyTransform(false);

    const switchHistory = (delta) => {
      if (isCustom || hist.length <= 1) return;
      const nextIdx = curIdx + delta;
      if (nextIdx < 0 || nextIdx >= hist.length) return;
      moyutaiRuntime.activeHistoryId = hist[nextIdx].id;
      moyutaiRuntime.lightboxZoom = 1;
      moyutaiRuntime.lightboxPanX = 0;
      moyutaiRuntime.lightboxPanY = 0;
      moyutaiRenderLightbox();
      renderMoyutaiTab();
    };

    const toggleQuickZoom = () => {
      const curZ = moyutaiRuntime.lightboxZoom || 1;
      moyutaiRuntime.lightboxZoom = curZ > 1.25 ? 1 : 2.2;
      moyutaiRuntime.lightboxPanX = 0;
      moyutaiRuntime.lightboxPanY = 0;
      applyTransform(true);
    };

    lb.onclick = (e) => { e.stopPropagation(); };
    lb.querySelector('#fg_lb_close')?.addEventListener('click', (e) => { e.stopPropagation(); moyutaiCloseLightbox(); });
    zoomBtn?.addEventListener('click', (e) => { e.stopPropagation(); toggleQuickZoom(); });

    if (stage) {
      // 1) 桌面滚轮缩放
      stage.addEventListener('wheel', (e) => {
        e.preventDefault();
        const curZ = moyutaiRuntime.lightboxZoom || 1;
        moyutaiRuntime.lightboxZoom = Math.min(4, Math.max(0.5, Math.round((curZ + (e.deltaY < 0 ? 0.25 : -0.25)) * 100) / 100));
        if (moyutaiRuntime.lightboxZoom <= 1.01) { moyutaiRuntime.lightboxPanX = 0; moyutaiRuntime.lightboxPanY = 0; }
        applyTransform(false);
      }, { passive: false });

      // 2) 桌面双击缩放 + 拖拽平移 + 点击暗背景关闭
      let mouseDragging = false;
      let mouseMoved = false;
      let mStartX = 0;
      let mStartY = 0;
      let mBasePanX = 0;
      let mBasePanY = 0;
      stage.addEventListener('dblclick', (e) => {
        e.preventDefault(); e.stopPropagation();
        toggleQuickZoom();
      });
      stage.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        mouseMoved = false;
        if ((moyutaiRuntime.lightboxZoom || 1) > 1.02) {
          mouseDragging = true;
          mStartX = e.clientX; mStartY = e.clientY;
          mBasePanX = moyutaiRuntime.lightboxPanX || 0;
          mBasePanY = moyutaiRuntime.lightboxPanY || 0;
          stage.classList.add('is-dragging');
        }
      });
      const onMouseMove = (e) => {
        if (!mouseDragging) return;
        const dx = e.clientX - mStartX;
        const dy = e.clientY - mStartY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) mouseMoved = true;
        moyutaiRuntime.lightboxPanX = mBasePanX + dx;
        moyutaiRuntime.lightboxPanY = mBasePanY + dy;
        applyTransform(false);
      };
      const onMouseUp = () => {
        if (mouseDragging) {
          mouseDragging = false;
          stage.classList.remove('is-dragging');
        }
      };
      stage.addEventListener('mousemove', onMouseMove);
      stage.addEventListener('mouseup', onMouseUp);
      stage.addEventListener('mouseleave', onMouseUp);
      stage.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!mouseMoved && e.target === stage && (moyutaiRuntime.lightboxZoom || 1) <= 1.02) {
          moyutaiCloseLightbox();
        }
      });

      // 3) 手机原生触摸手势：双指捏合缩放 + 单指拖移 + 双击 100%/220% + 未放大时左右滑切图
      let tMode = ''; // 'pan' | 'pinch' | 'swipe'
      let tStartX = 0;
      let tStartY = 0;
      let tBasePanX = 0;
      let tBasePanY = 0;
      let tPinchDist0 = 0;
      let tPinchZoom0 = 1;
      let tMoved = false;
      let lastTapTs = 0;
      const getTouchDist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

      stage.addEventListener('touchstart', (e) => {
        if (!e.touches || !e.touches.length) return;
        if (e.touches.length >= 2) {
          e.preventDefault();
          tMode = 'pinch';
          tMoved = true;
          tPinchDist0 = Math.max(10, getTouchDist(e.touches[0], e.touches[1]));
          tPinchZoom0 = moyutaiRuntime.lightboxZoom || 1;
        } else if (e.touches.length === 1) {
          tMoved = false;
          tStartX = e.touches[0].clientX;
          tStartY = e.touches[0].clientY;
          tBasePanX = moyutaiRuntime.lightboxPanX || 0;
          tBasePanY = moyutaiRuntime.lightboxPanY || 0;
          tMode = (moyutaiRuntime.lightboxZoom || 1) > 1.02 ? 'pan' : 'swipe';
        }
      }, { passive: false });

      stage.addEventListener('touchmove', (e) => {
        if (!e.touches || !e.touches.length) return;
        if (tMode === 'pinch' && e.touches.length >= 2) {
          e.preventDefault();
          const d = getTouchDist(e.touches[0], e.touches[1]);
          const nextZ = Math.min(4, Math.max(0.5, tPinchZoom0 * (d / tPinchDist0)));
          moyutaiRuntime.lightboxZoom = Math.round(nextZ * 100) / 100;
          applyTransform(false);
        } else if (tMode === 'pan' && e.touches.length === 1) {
          e.preventDefault();
          const dx = e.touches[0].clientX - tStartX;
          const dy = e.touches[0].clientY - tStartY;
          if (Math.abs(dx) > 5 || Math.abs(dy) > 5) tMoved = true;
          moyutaiRuntime.lightboxPanX = tBasePanX + dx;
          moyutaiRuntime.lightboxPanY = tBasePanY + dy;
          applyTransform(false);
        } else if (tMode === 'swipe' && e.touches.length === 1) {
          const dx = e.touches[0].clientX - tStartX;
          const dy = e.touches[0].clientY - tStartY;
          if (Math.abs(dx) > 12 || Math.abs(dy) > 12) tMoved = true;
        }
      }, { passive: false });

      stage.addEventListener('touchend', (e) => {
        const endTouch = (e.changedTouches && e.changedTouches[0]) || null;
        if (tMode === 'swipe' && endTouch && tMoved && !isCustom && hist.length > 1) {
          const dx = endTouch.clientX - tStartX;
          const dy = endTouch.clientY - tStartY;
          if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            switchHistory(dx > 0 ? 1 : -1);
            tMode = '';
            return;
          }
        }
        if (!tMoved && e.touches.length === 0) {
          const now = Date.now();
          if (now - lastTapTs < 300) {
            e.preventDefault();
            lastTapTs = 0;
            toggleQuickZoom();
          } else {
            lastTapTs = now;
          }
        }
        if (e.touches.length === 0) tMode = '';
      }, { passive: false });
    }

    if (!isCustom) {
      lb.querySelector('#fg_lb_prev')?.addEventListener('click', (e) => { e.stopPropagation(); switchHistory(1); });
      lb.querySelector('#fg_lb_next')?.addEventListener('click', (e) => { e.stopPropagation(); switchHistory(-1); });
      lb.querySelector('#fg_lb_cover')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        const thumb = await moyutaiCompressImageToThumb(active.imageData, 260);
        if (thumb) {
          moyutaiSaveStyleCover(active.styleName || '默认', thumb);
          if (typeof showToast === 'function') showToast(`🎨 已设为「${active.styleName || '默认'}」本机封面`);
          renderMoyutaiTab();
        }
      });
    }
  }
