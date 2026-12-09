  // ==================== 🐟 摸鱼台 UI：仿 NAI 官网全屏画室 + W.O.F 积木交互 + 手机独立 App 布局 (eggs/moyutai.js) ====================
  let moyutaiState = moyutaiLoadInitialState();
  let moyutaiRuntime = {
    generating: false,
    genStageText: '',
    genError: '',
    history: [], // [{ id, imageData, prompt, fullFinalPrompt, fullFinalNegative, negative, backend, styleName, aspectLabel, seedHint, ts, stateSnapshot }]
    activeHistoryId: null,
    charSearchQuery: '',
    eggSearchQuery: '',
    outfitSearchQuery: '',
    tagBankCategory: '',
    tagBankQuery: '',
    eggCatalog: [],
    eggCatalogLoaded: false,
    syncingAll: false,
    syncProgressText: '',
    pendingCancelRestore: null,
    lightboxOpen: false,
    lightboxZoom: 1,
    previewProfileKey: '', // 配置中心当前展开预览的智绘姬档位 key
  };

  function moyutaiSaveState() {
    try {
      topWin.localStorage.setItem(MOYUTAI_CFG_KEY, JSON.stringify(moyutaiStripRawForStorage(moyutaiState)));
    } catch {}
  }

  function moyutaiEscapeHtml(s) {
    return typeof escapeHtml === 'function'
      ? escapeHtml(String(s ?? ''))
      : String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ==================== 彩色双语词典胶囊渲染（严格仅用于前端展示，绝不发送中文） ====================
  function moyutaiRenderBilingualPills(rawText, opts) {
    const o = opts || {};
    const text = String(rawText || '').trim();
    if (!text) return `<span style="color:var(--nai-muted);font-size:11px;">${moyutaiEscapeHtml(o.emptyText || '（空）')}</span>`;
    const tokens = typeof tagZhSplitTokens === 'function'
      ? tagZhSplitTokens(text)
      : text.split(',').map((t) => ({ inner: t.trim(), weight: 1 })).filter((t) => t.inner);
    const maxShow = o.maxShow || 60;
    const shown = tokens.slice(0, maxShow);
    const extraClass = o.variant === 'neg' ? ' neg' : o.variant === 'style' ? ' style' : o.variant === 'end' ? ' end' : '';
    const html = shown.map((tok, idx) => {
      const en = String(tok.inner || '').trim();
      const zh = typeof tagZhLookup === 'function' ? tagZhLookup(en) : '';
      const w = Number(tok.weight);
      const wBadge = (Number.isFinite(w) && Math.abs(w - 1) > 0.01)
        ? `<span class="fg-pill-w">${Math.round(w * 100) / 100}x</span>`
        : '';
      const delBtn = o.removableAttr
        ? `<span class="fg-pill-x" ${o.removableAttr}="${idx}" title="移除此词">×</span>`
        : '';
      const labelHtml = zh
        ? `<span class="fg-pill-zh">${moyutaiEscapeHtml(zh)}</span><span class="fg-pill-en">${moyutaiEscapeHtml(en)}</span>`
        : `<span class="fg-pill-en" style="color:#e2e8f0;font-size:11px;">${moyutaiEscapeHtml(en)}</span>`;
      return `<span class="fg-pill${extraClass}${o.clickable ? ' clickable' : ''}" title="${moyutaiEscapeHtml(zh ? `${zh} (${en})` : en)}">${wBadge}${labelHtml}${delBtn}</span>`;
    }).join('');
    const moreHtml = tokens.length > maxShow
      ? `<span class="fg-pill${extraClass}">+${tokens.length - maxShow} 条</span>`
      : '';
    return `<div class="fg-pills-wrap">${html}${moreHtml}</div>`;
  }

  // ==================== 云端彩蛋与词典目录加载 ====================
  async function moyutaiLoadEggCatalog(force) {
    if (moyutaiRuntime.eggCatalogLoaded && !force) return moyutaiRuntime.eggCatalog;
    const list = [];
    try {
      if (typeof eggListManifests === 'function' && typeof eggLoadPackRows === 'function') {
        const manifests = await eggListManifests();
        for (const mf of manifests) {
          if (!mf || !mf.packId) continue;
          const rows = await eggLoadPackRows(mf.packId);
          if (!Array.isArray(rows)) continue;
          for (const row of rows) {
            const obj = typeof eggRowToObj === 'function' ? eggRowToObj(mf, row) : null;
            if (obj) list.push(obj);
          }
        }
      }
    } catch {}
    moyutaiRuntime.eggCatalog = list;
    moyutaiRuntime.eggCatalogLoaded = true;
    return list;
  }

  function moyutaiParseEggToBlockSpec(eggObj) {
    if (!eggObj) return null;
    const promptText = String(eggObj.prompt || '').trim();
    const parts = promptText.split(/\s*\|\|\s*/).map((p) => p.trim()).filter(Boolean);
    const mainText = parts[0] || '';
    const charGroups = parts.length > 1 ? parts.slice(1) : null;
    const kind = eggObj.packId === 'composition_style' ? 'comp' : 'scene';
    return {
      kind,
      title: eggObj.title || eggObj.pathName || '彩蛋积木',
      tagsText: mainText,
      origTagsText: mainText,
      charGroups,
      origCharGroups: charGroups ? [...charGroups] : null,
      sourceMeta: {
        id: eggObj.id || '',
        packId: eggObj.packId || '',
        packName: eggObj.packName || eggObj.packId || '',
        authors: eggObj.authors || '',
        thumbUrl: eggObj.thumbUrl || '',
        aspect: eggObj.aspect || '',
      },
    };
  }

  function moyutaiReceiveEggEntry(eggObj) {
    const spec = moyutaiParseEggToBlockSpec(eggObj);
    if (!spec) return;
    // 默认把同一次彩蛋卡片作为新积木块加入（保留用户已有积木；如果是同源同ID则高亮提示）
    moyutaiState.blocks.push(moyutaiCreateBlock(spec));
    moyutaiState.editorMode = 'blocks';
    moyutaiState.mobileTab = 'blocks';
    if (eggObj.aspect && moyutaiState.aspectId === 'auto') {
      // 保留随卡比例记忆在 sourceMeta
    }
    moyutaiSaveState();
    try {
      const tabBtn = topDoc.querySelector(`#${MODAL_ID} .fg-tab[data-tab="moyutai"]`);
      if (tabBtn) tabBtn.click();
      else renderMoyutaiTab();
    } catch {
      renderMoyutaiTab();
    }
    if (typeof showToast === 'function') showToast(`✨ 已作为积木块加入摸鱼台：${spec.title}`);
  }

  async function moyutaiSyncAllCloudPacksAndDict() {
    if (moyutaiRuntime.syncingAll) return;
    moyutaiRuntime.syncingAll = true;
    moyutaiRuntime.syncProgressText = '准备同步 8.7 万中英词典与全部云端彩蛋包...';
    renderMoyutaiTab();
    try {
      if (typeof tagZhSyncFromCloud === 'function') {
        moyutaiRuntime.syncProgressText = '正在同步 8.7 万词典 + 8,420 高频中文标签库...';
        renderMoyutaiTab();
        await tagZhSyncFromCloud(true);
      }
      if (typeof eggSyncCloudCatalog === 'function') {
        const res = await eggSyncCloudCatalog(null, (msg) => {
          moyutaiRuntime.syncProgressText = msg || '同步彩蛋包中...';
          renderMoyutaiTab();
        });
        moyutaiRuntime.eggCatalogLoaded = false;
        await moyutaiLoadEggCatalog(true);
        if (typeof showToast === 'function') {
          showToast(`✅ 同步完成：词典 ${tagZhState?.loaded ? '已就绪' : '跳过'} · 彩蛋 ${res?.totalItems || moyutaiRuntime.eggCatalog.length} 条`);
        }
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast(`同步失败：${err?.message || err}`, true);
    } finally {
      moyutaiRuntime.syncingAll = false;
      moyutaiRuntime.syncProgressText = '';
      renderMoyutaiTab();
    }
  }

  // ==================== 角色原始条目异步补水（恢复从 localStorage 读取时剥离的 _rawContent） ====================
  async function moyutaiHydrateCharContent(charObj) {
    if (!charObj || charObj._rawContent) return charObj;
    try {
      if (typeof loadEntryContent === 'function' && Number.isInteger(charObj.idx)) {
        const raw = await loadEntryContent(charObj.idx);
        if (raw) {
          charObj._rawContent = raw;
          const parsed = moyutaiParseCharPrompt(raw, [charObj.name, [], [charObj.work]], charObj.stripDefaultOutfit !== false);
          if (!charObj.ctag) charObj.ctag = parsed.ctag;
          if (!charObj.appearance) charObj.appearance = parsed.appearance;
          if (!charObj.body) charObj.body = parsed.body;
          if (!charObj.defaultOutfit) charObj.defaultOutfit = parsed.defaultOutfit;
          if (!charObj.gender || charObj.gender === 'unknown') charObj.gender = parsed.gender;
        }
      }
    } catch {}
    return charObj;
  }

  async function moyutaiAddCharacterByIdx(idx) {
    if (moyutaiState.chars.length >= 3) {
      if (typeof showToast === 'function') showToast('最多支持 3 个分角色槽位（与 NAI 官网一致）', true);
      return;
    }
    if (moyutaiState.chars.some((c) => c.idx === idx)) {
      if (typeof showToast === 'function') showToast('该角色已在槽位中');
      return;
    }
    const recs = Array.isArray(records) ? records : [];
    const rec = recs[idx];
    if (!rec) return;
    let raw = '';
    try {
      if (typeof loadEntryContent === 'function') raw = await loadEntryContent(idx);
    } catch {}
    const parsed = moyutaiParseCharPrompt(raw, rec, true);
    moyutaiState.chars.push({
      idx,
      name: rec[0] || `角色#${idx}`,
      work: (rec[2] && rec[2][0]) || '',
      gender: parsed.gender || 'female',
      ctag: parsed.ctag || '',
      appearance: parsed.appearance || '',
      body: parsed.body || '',
      defaultOutfit: parsed.defaultOutfit || '',
      stripDefaultOutfit: true,
      center: null,
      uc: '',
      rawOverride: '',
      customTags: [],
      _rawContent: raw,
    });
    moyutaiSaveState();
    renderMoyutaiTab();
    if (typeof showToast === 'function') showToast(`👤 已添加角色：${rec[0]}`);
  }

  // ==================== 触发直连智绘姬生图（0 LLM + 跨引擎零污染沙盒 + 自动恢复） ====================
  async function moyutaiTriggerGenerate() {
    if (moyutaiRuntime.generating) return;
    const chatu8 = moyutaiInspectChatu8();
    if (!chatu8.available || !chatu8.ctx || !chatu8.ctx.eventSource) {
      moyutaiRuntime.genError = '未检测到已启用的智绘姬（st-chatu8）扩展，请确认智绘姬已安装并启用。';
      renderMoyutaiTab();
      return;
    }

    // 异步补水所有角色内容
    for (const c of moyutaiState.chars) {
      await moyutaiHydrateCharContent(c);
    }

    const effBackend = moyutaiGetEffectiveBackend(moyutaiState, chatu8);
    const bInfo = chatu8.backends && chatu8.backends[effBackend];
    if (bInfo && !bInfo.ready) {
      moyutaiRuntime.genError = `智绘姬里的 ${bInfo.label} 尚未填写 API Key 或服务地址，请先在智绘姬配置好连接信息（摸鱼台会自动复用）。`;
      renderMoyutaiTab();
      return;
    }

    const inspector = moyutaiBuildInspectorPayload(moyutaiState, chatu8);
    if (!inspector.rawBlocksPrompt && !inspector.segments.styleFront) {
      moyutaiRuntime.genError = '请先拼入至少一块积木、选一个角色，或输入提示词。';
      renderMoyutaiTab();
      return;
    }

    // 解析目标尺寸
    const aspectObj = MOYUTAI_ASPECTS.find((a) => a.id === moyutaiState.aspectId) || MOYUTAI_ASPECTS[1];
    let width = aspectObj.w;
    let height = aspectObj.h;
    if (!width || !height) {
      const sceneBlk = moyutaiState.blocks.find((b) => b.enabled !== false && b.sourceMeta && b.sourceMeta.aspect);
      const asp = sceneBlk ? String(sceneBlk.sourceMeta.aspect).toLowerCase() : '';
      if (asp === 'landscape') { width = 1216; height = 832; }
      else if (asp === 'square') { width = 1024; height = 1024; }
      else { width = 832; height = 1216; }
    }

    moyutaiRuntime.generating = true;
    moyutaiRuntime.genError = '';
    const isCross = Boolean(chatu8.activeMode && effBackend && chatu8.activeMode !== effBackend);
    moyutaiRuntime.genStageText = isCross
      ? `正在跨引擎沙盒借用 ${bInfo?.label || effBackend} 生图（酒馆原引擎 ${chatu8.activeMode} 零影响）...`
      : `正在通过智绘姬 (${bInfo?.label || effBackend}) 生图...`;
    // 手机端点击生成自动跳到「🖼️ 画布」全屏看进度和出图
    if (topWin.innerWidth < 900) {
      moyutaiState.mobileTab = 'canvas';
    }
    renderMoyutaiTab();

    const eventSource = chatu8.ctx.eventSource;
    const reqId = `fg_moyutai_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    // 1. 套用零污染跨引擎沙盒
    const tx = moyutaiApplyChatu8SandboxOverrides(chatu8.conf, moyutaiState.sandbox, effBackend);
    let finished = false;
    let timer = null;

    const cleanup = () => {
      if (finished) return;
      finished = true;
      if (timer) { clearTimeout(timer); timer = null; }
      try { eventSource.removeListener('generate-image-response', onResp); } catch {}
      try { topWin.removeEventListener('beforeunload', onUnload); } catch {}
      tx.restore();
      moyutaiRuntime.pendingCancelRestore = null;
      moyutaiRuntime.generating = false;
      moyutaiRuntime.genStageText = '';
    };

    const onUnload = () => { try { tx.restore(); } catch {} };
    moyutaiRuntime.pendingCancelRestore = cleanup;
    topWin.addEventListener('beforeunload', onUnload);

    const onResp = (resp) => {
      if (!resp || String(resp.id) !== reqId) return;
      cleanup();
      if (resp.success && resp.imageData) {
        const entry = {
          id: reqId,
          imageData: resp.imageData,
          prompt: inspector.rawBlocksPrompt,
          fullFinalPrompt: inspector.fullFinalPrompt,
          fullFinalNegative: inspector.fullFinalNegative,
          negative: inspector.rawUserNegative,
          backend: effBackend,
          styleName: inspector.style.presetName || '默认',
          aspectLabel: `${width}×${height}`,
          seedHint: effBackend === 'novelai'
            ? (moyutaiState.sandbox.naiSeed || '-1')
            : effBackend === 'comfyui'
              ? (moyutaiState.sandbox.comfySeed || '-1')
              : '-1',
          ts: Date.now(),
          stateSnapshot: JSON.parse(JSON.stringify(moyutaiStripRawForStorage(moyutaiState))),
        };
        moyutaiRuntime.history.unshift(entry);
        if (moyutaiRuntime.history.length > 20) moyutaiRuntime.history.length = 20;
        moyutaiRuntime.activeHistoryId = entry.id;
        moyutaiRuntime.genError = '';
        if (typeof showToast === 'function') showToast('✦ 摸鱼台出图完成！点击图片可全屏放大');
      } else {
        moyutaiRuntime.genError = `生图失败：${resp.error || '智绘姬未返回图片数据，请检查 API 额度或网络。'}`;
      }
      renderMoyutaiTab();
    };

    eventSource.on('generate-image-response', onResp);
    timer = setTimeout(() => {
      if (!finished) {
        cleanup();
        moyutaiRuntime.genError = '生图等待超时（180秒），已自动 100% 恢复智绘姬原配置。';
        renderMoyutaiTab();
      }
    }, 180000);

    try {
      const payload = {
        id: reqId,
        prompt: inspector.rawBlocksPrompt,
        width,
        height,
      };
      if (inspector.rawUserNegative) {
        payload.negative_prompt = inspector.rawUserNegative;
      }
      eventSource.emit('generate-image-request', payload);
    } catch (err) {
      cleanup();
      moyutaiRuntime.genError = `发送生图请求异常：${err?.message || err}`;
      renderMoyutaiTab();
    }
  }

  function cleanupMoyutai() {
    if (typeof moyutaiRuntime.pendingCancelRestore === 'function') {
      try { moyutaiRuntime.pendingCancelRestore(); } catch {}
    }
    const lb = topDoc.getElementById('fg_moyutai_lightbox');
    if (lb) lb.remove();
  }

  // ==================== 全屏无边框缩放灯箱 (Lightbox) ====================
  function moyutaiOpenLightbox() {
    const active = moyutaiRuntime.history.find((h) => h.id === moyutaiRuntime.activeHistoryId) || moyutaiRuntime.history[0];
    if (!active) return;
    moyutaiRuntime.lightboxOpen = true;
    moyutaiRuntime.lightboxZoom = 1;
    moyutaiRenderLightbox();
  }

  function moyutaiCloseLightbox() {
    moyutaiRuntime.lightboxOpen = false;
    const lb = topDoc.getElementById('fg_moyutai_lightbox');
    if (lb) lb.remove();
  }

  function moyutaiRenderLightbox() {
    let lb = topDoc.getElementById('fg_moyutai_lightbox');
    if (!moyutaiRuntime.lightboxOpen) {
      if (lb) lb.remove();
      return;
    }
    const hist = moyutaiRuntime.history;
    const curIdx = Math.max(0, hist.findIndex((h) => h.id === moyutaiRuntime.activeHistoryId));
    const active = hist[curIdx];
    if (!active) { moyutaiCloseLightbox(); return; }

    if (!lb) {
      lb = topDoc.createElement('div');
      lb.id = 'fg_moyutai_lightbox';
      lb.className = 'fg-lightbox';
      topDoc.body.appendChild(lb);
    }
    const zoomPct = Math.round(moyutaiRuntime.lightboxZoom * 100);
    lb.innerHTML = `
      <div class="fg-lightbox-stage" id="fg_lb_stage">
        <img class="fg-lightbox-img" id="fg_lb_img" src="${active.imageData}" style="transform:scale(${moyutaiRuntime.lightboxZoom});" alt="预览大图" />
      </div>
      <div class="fg-lightbox-bar">
        <button class="fg-nb" type="button" id="fg_lb_prev" ${curIdx >= hist.length - 1 ? 'disabled' : ''}>◀ 上一张</button>
        <span style="color:#c7d2fe;font-size:12px;">${curIdx + 1} / ${hist.length} · ${moyutaiEscapeHtml(active.aspectLabel)} · ${moyutaiEscapeHtml(active.backend)}</span>
        <button class="fg-nb" type="button" id="fg_lb_next" ${curIdx <= 0 ? 'disabled' : ''}>下一张 ▶</button>
        <button class="fg-nb" type="button" id="fg_lb_zout">－</button>
        <button class="fg-nb" type="button" id="fg_lb_zreset">${zoomPct}%</button>
        <button class="fg-nb" type="button" id="fg_lb_zin">＋</button>
        <button class="fg-nb" type="button" id="fg_lb_cover">🎨 设为画风「${moyutaiEscapeHtml(active.styleName)}」封面</button>
        <a class="fg-nb gold" href="${active.imageData}" download="moyutai_${active.ts}.png" style="text-decoration:none;">💾 下载原图</a>
        <button class="fg-nb danger" type="button" id="fg_lb_close">✕ 关闭</button>
      </div>
    `;

    lb.querySelector('#fg_lb_stage')?.addEventListener('click', (e) => {
      if (e.target && e.target.id === 'fg_lb_stage') moyutaiCloseLightbox();
    });
    lb.querySelector('#fg_lb_stage')?.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.2 : -0.2;
      moyutaiRuntime.lightboxZoom = Math.min(4, Math.max(0.4, Math.round((moyutaiRuntime.lightboxZoom + delta) * 10) / 10));
      moyutaiRenderLightbox();
    }, { passive: false });
    lb.querySelector('#fg_lb_close')?.addEventListener('click', moyutaiCloseLightbox);
    lb.querySelector('#fg_lb_zin')?.addEventListener('click', () => {
      moyutaiRuntime.lightboxZoom = Math.min(4, Math.round((moyutaiRuntime.lightboxZoom + 0.25) * 100) / 100);
      moyutaiRenderLightbox();
    });
    lb.querySelector('#fg_lb_zout')?.addEventListener('click', () => {
      moyutaiRuntime.lightboxZoom = Math.max(0.4, Math.round((moyutaiRuntime.lightboxZoom - 0.25) * 100) / 100);
      moyutaiRenderLightbox();
    });
    lb.querySelector('#fg_lb_zreset')?.addEventListener('click', () => {
      moyutaiRuntime.lightboxZoom = 1;
      moyutaiRenderLightbox();
    });
    lb.querySelector('#fg_lb_prev')?.addEventListener('click', () => {
      if (curIdx < hist.length - 1) {
        moyutaiRuntime.activeHistoryId = hist[curIdx + 1].id;
        moyutaiRuntime.lightboxZoom = 1;
        moyutaiRenderLightbox();
        renderMoyutaiTab();
      }
    });
    lb.querySelector('#fg_lb_next')?.addEventListener('click', () => {
      if (curIdx > 0) {
        moyutaiRuntime.activeHistoryId = hist[curIdx - 1].id;
        moyutaiRuntime.lightboxZoom = 1;
        moyutaiRenderLightbox();
        renderMoyutaiTab();
      }
    });
    lb.querySelector('#fg_lb_cover')?.addEventListener('click', async () => {
      const thumb = await moyutaiCompressImageToThumb(active.imageData, 260);
      if (thumb) {
        moyutaiSaveStyleCover(active.styleName || '默认', thumb);
        if (typeof showToast === 'function') showToast(`🎨 已设为「${active.styleName || '默认'}」本地封面图`);
        renderMoyutaiTab();
      }
    });
  }

  // ==================== 中英文实时自动补全绑定器 ====================
  function moyutaiBindAutocomplete(inputEl, menuEl, onSelectTag) {
    if (!inputEl || !menuEl) return;
    let timer = null;
    const hide = () => { menuEl.classList.remove('open'); menuEl.innerHTML = ''; };
    const update = () => {
      const val = String(inputEl.value || '');
      const lastSeg = val.split(',').pop().trim();
      if (!lastSeg || lastSeg.length < 1) { hide(); return; }
      const hits = moyutaiSearchAutocomplete(lastSeg, 14);
      if (!hits.length) { hide(); return; }
      menuEl.innerHTML = hits.map((h, i) => `
        <button type="button" class="fg-ac-item" data-ac-idx="${i}">
          <span><span class="fg-ac-zh">${moyutaiEscapeHtml(h.zh || h.en)}</span> <span class="fg-ac-en">${moyutaiEscapeHtml(h.en)}</span></span>
          <span class="fg-ac-cat">${moyutaiEscapeHtml(h.cat || '')}</span>
        </button>
      `).join('');
      menuEl.classList.add('open');
      menuEl.querySelectorAll('.fg-ac-item').forEach((btn) => {
        btn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const h = hits[Number(btn.dataset.acIdx)];
          if (!h) return;
          hide();
          onSelectTag(h.en);
        });
      });
    };
    inputEl.addEventListener('input', () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(update, 90);
    });
    inputEl.addEventListener('blur', () => { setTimeout(hide, 150); });
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') hide();
    });
  }

  // ==================== 子视图渲染：左栏（W.O.F 积木 + NAI 原味分角色 + 全局负面） ====================
  function moyutaiRenderLeftColumn(chatu8, inspector) {
    const style = inspector.style;
    const isRawMode = moyutaiState.editorMode === 'raw';

    // 1. 当前生效画风条（常驻可见，点一下就能魔改或切换）
    const styleFrontHtml = style.fixedPrompt
      ? moyutaiRenderBilingualPills(style.fixedPrompt, { variant: 'style', maxShow: 18 })
      : `<span style="color:var(--nai-muted);font-size:11px;">（当前画风无前置词）</span>`;
    const styleEndHtml = style.fixedPromptEnd
      ? moyutaiRenderBilingualPills(style.fixedPromptEnd, { variant: 'end', maxShow: 12 })
      : '';

    const styleBarHtml = `
      <div class="fg-nai-sec">
        <div class="fg-nai-sec-hd">
          <span class="fg-nai-sec-title">🎨 当前画风：${moyutaiEscapeHtml(style.presetName || '未配置')}</span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="fg-nb xs" id="fg_m_edit_style_quick">✏️ 魔改画风</button>
            <button type="button" class="fg-nb xs" id="fg_m_pick_style_quick">换画风</button>
          </div>
        </div>
        <div style="font-size:10.5px;color:#86efac;">${moyutaiEscapeHtml(style.sourceLabel)}${style.autoQualityNote ? ` · ${moyutaiEscapeHtml(style.autoQualityNote)}` : ''}</div>
        ${styleFrontHtml}
        ${styleEndHtml ? `<div style="margin-top:2px;"><span style="font-size:10px;color:#7dd3fc;">后置：</span>${styleEndHtml}</div>` : ''}
      </div>
    `;

    // 2. 积木模式 vs NAI 原味纯文本模式
    let promptWorkHtml = '';
    if (isRawMode) {
      const curRaw = moyutaiState.manualPromptOverride || inspector.rawBlocksPrompt;
      promptWorkHtml = `
        <div class="fg-nai-sec">
          <div class="fg-nai-sec-hd">
            <span class="fg-nai-sec-title">📝 NAI 原味纯文本（Base Prompt）</span>
            <div style="display:flex;gap:4px;">
              <button type="button" class="fg-nb xs" id="fg_m_sync_blocks_to_raw">↻ 从积木同步</button>
              <button type="button" class="fg-nb xs active" id="fg_m_mode_blocks">🧱 切回积木</button>
            </div>
          </div>
          <div class="fg-ac-wrap">
            <textarea class="fg-nai-ta" id="fg_m_raw_ta" rows="5" placeholder="直接输入英文提示词，或打中文关键词触发词典联想补全...">${moyutaiEscapeHtml(curRaw)}</textarea>
            <div class="fg-ac-menu" id="fg_m_raw_ac"></div>
          </div>
          <div style="font-size:10.5px;color:var(--nai-muted);">实时词典中文对照（仅显示，绝不发送中文）：</div>
          ${moyutaiRenderBilingualPills(curRaw, { maxShow: 40 })}
        </div>
      `;
    } else {
      const blocksHtml = moyutaiState.blocks.length === 0
        ? `<div style="text-align:center;padding:14px 8px;color:var(--nai-muted);border:1px dashed var(--nai-border);border-radius:6px;">
            还没有积木块～去右侧点一张 <b>✨ 彩蛋</b> / <b>📚 中文词库</b> / <b>👗 服装</b>，或点上方 <b>+ 新建块</b>！
          </div>`
        : moyutaiState.blocks.map((blk, bi) => {
          const kMeta = MOYUTAI_BLOCK_KINDS[blk.kind] || MOYUTAI_BLOCK_KINDS.custom;
          const charTargetOpts = [
            `<option value="-1" ${blk.targetCharIdx === -1 ? 'selected' : ''}>全局画面</option>`,
            ...moyutaiState.chars.map((c, ci) => `<option value="${ci}" ${blk.targetCharIdx === ci ? 'selected' : ''}>→ 角色${ci + 1} ${moyutaiEscapeHtml(c.name)}</option>`),
          ].join('');
          const wDisp = `${Math.round(blk.weight * 100) / 100}x`;
          const authorNote = blk.sourceMeta && blk.sourceMeta.authors
            ? `<div style="font-size:10px;color:var(--nai-muted);">来源：${moyutaiEscapeHtml(blk.sourceMeta.packName || '')} · 作者 ${moyutaiEscapeHtml(blk.sourceMeta.authors)}</div>`
            : '';

          let bodyHtml = '';
          if (blk.editingText) {
            const charGrpsEdit = Array.isArray(blk.charGroups) && blk.charGroups.length
              ? blk.charGroups.map((g, gi) => `
                <div style="margin-top:4px;">
                  <div style="font-size:10px;color:#c084fc;margin-bottom:2px;">分角色动作槽 #${gi + 1}（文本魔改）：</div>
                  <textarea class="fg-nai-ta" rows="2" data-blk-cg-edit="${blk.id}" data-cg-idx="${gi}">${moyutaiEscapeHtml(g)}</textarea>
                </div>
              `).join('')
              : '';
            bodyHtml = `
              <div class="fg-ac-wrap">
                <textarea class="fg-nai-ta" rows="3" data-blk-ta="${blk.id}" placeholder="自由修改英文词条，或输入中文关键词联想补全...">${moyutaiEscapeHtml(blk.tagsText)}</textarea>
                <div class="fg-ac-menu" data-blk-ac="${blk.id}"></div>
              </div>
              ${charGrpsEdit}
              <div style="font-size:10px;color:var(--nai-muted);">实时中文对照（仅改当前副本，原库永久保持原样）：</div>
              ${moyutaiRenderBilingualPills(blk.tagsText, { variant: blk.kind === 'negative' ? 'neg' : '', maxShow: 30 })}
            `;
          } else {
            const cgPreview = Array.isArray(blk.charGroups) && blk.charGroups.some(Boolean)
              ? blk.charGroups.map((g, gi) => g ? `<div style="margin-top:3px;"><span style="font-size:10px;color:#c084fc;">角色${gi + 1}动作：</span>${moyutaiRenderBilingualPills(g, { maxShow: 16 })}</div>` : '').join('')
              : '';
            bodyHtml = `
              ${moyutaiRenderBilingualPills(blk.tagsText, { variant: blk.kind === 'negative' ? 'neg' : '', removableAttr: `data-blk-deltok="${blk.id}" data-tok-idx`, maxShow: 28 })}
              ${cgPreview}
            `;
          }

          return `
            <div class="fg-blk${blk.enabled === false ? ' disabled' : ''}${blk.isModified ? ' modified' : ''}" style="--blk-accent:${kMeta.color};">
              <div class="fg-blk-hd">
                <div class="fg-blk-title-wrap">
                  <button type="button" class="fg-nb xs ${blk.enabled !== false ? 'active' : ''}" data-blk-toggle="${blk.id}" title="启用或暂时关闭此积木">${blk.enabled !== false ? '👁️' : '🚫'}</button>
                  <span class="fg-blk-title" title="${moyutaiEscapeHtml(blk.title)}">${kMeta.icon} ${moyutaiEscapeHtml(blk.title)}</span>
                  ${blk.isModified ? '<span class="fg-blk-mod-tag">已魔改</span>' : ''}
                </div>
                <div class="fg-blk-ops">
                  <button type="button" class="fg-nb xs" data-blk-wdown="${blk.id}" title="降低整块权重">−</button>
                  <span class="fg-blk-w-pill">${wDisp}</span>
                  <button type="button" class="fg-nb xs" data-blk-wup="${blk.id}" title="提高整块权重">＋</button>
                  <button type="button" class="fg-nb xs ${blk.editingText ? 'active' : ''}" data-blk-edit="${blk.id}" title="拆成纯文本自由魔改">✏️${blk.editingText ? '收起' : '魔改'}</button>
                  ${blk.isModified ? `<button type="button" class="fg-nb xs" data-blk-reset="${blk.id}" title="恢复为原始未魔改版本">↺原版</button>` : ''}
                  <button type="button" class="fg-nb xs" data-blk-save="${blk.id}" title="另存到我的魔改积木库">⭐</button>
                  <button type="button" class="fg-nb xs" data-blk-up="${blk.id}" ${bi === 0 ? 'disabled' : ''}>↑</button>
                  <button type="button" class="fg-nb xs" data-blk-dn="${blk.id}" ${bi === moyutaiState.blocks.length - 1 ? 'disabled' : ''}>↓</button>
                  <button type="button" class="fg-nb xs danger" data-blk-del="${blk.id}">×</button>
                </div>
              </div>
              ${blk.kind !== 'negative' && moyutaiState.chars.length > 0 ? `
                <div style="display:flex;align-items:center;gap:6px;">
                  <span style="font-size:10.5px;color:var(--nai-muted);">作用于：</span>
                  <select class="fg-nai-sel" style="width:auto;padding:2px 6px;font-size:11px;" data-blk-target="${blk.id}">${charTargetOpts}</select>
                </div>
              ` : ''}
              ${bodyHtml}
              ${authorNote}
            </div>
          `;
        }).join('');

      promptWorkHtml = `
        <div class="fg-nai-sec">
          <div class="fg-nai-sec-hd">
            <span class="fg-nai-sec-title">🧱 W.O.F 积木工作区 (${moyutaiState.blocks.filter((b) => b.enabled !== false).length}/${moyutaiState.blocks.length})</span>
            <div style="display:flex;gap:4px;flex-wrap:wrap;">
              <button type="button" class="fg-nb xs" id="fg_m_add_blk">＋积木</button>
              <button type="button" class="fg-nb xs" id="fg_m_add_neg_blk">＋负面块</button>
              <button type="button" class="fg-nb xs" id="fg_m_rand_egg">🎲抽彩蛋</button>
              <button type="button" class="fg-nb xs" id="fg_m_mode_raw" title="切到 NAI 官网原味纯文本编辑">📝纯文本</button>
            </div>
          </div>
          <div class="fg-blk-list">${blocksHtml}</div>
          <div style="margin-top:4px;display:flex;flex-direction:column;gap:5px;">
            <div class="fg-ac-wrap">
              <input type="text" class="fg-nai-inp" id="fg_m_extra_inp" value="${moyutaiEscapeHtml(moyutaiState.customExtraPrompt)}" placeholder="快速补充全局词（打中文如 微笑/白丝 或英文自动联想补全）..." />
              <div class="fg-ac-menu" id="fg_m_extra_ac"></div>
            </div>
            <div class="fg-pills-wrap">
              ${MOYUTAI_QUICK_MOODS.map((m) => `
                <button type="button" class="fg-nb xs ${moyutaiState.selectedMoods.includes(m.id) ? 'active' : ''}" data-mood-id="${m.id}">${moyutaiEscapeHtml(m.zh)}</button>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    }

    // 3. NAI 原味分角色区（1~3 角色 + 5×5 九宫格站位 + 独立 UC + 单次魔改）
    const activeCharIds = typeof currentActive !== 'undefined' && currentActive instanceof Set
      ? Array.from(currentActive).slice(0, 8)
      : [];
    const quickActiveCharsHtml = activeCharIds.length
      ? `<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
          <span style="font-size:10.5px;color:#86efac;">绿灯直选：</span>
          ${activeCharIds.map((idx) => {
            const rec = Array.isArray(records) ? records[idx] : null;
            if (!rec) return '';
            const picked = moyutaiState.chars.some((c) => c.idx === idx);
            return `<button type="button" class="fg-nb xs ${picked ? 'active' : ''}" data-add-char-idx="${idx}">${moyutaiEscapeHtml(rec[0])}</button>`;
          }).join('')}
        </div>`
      : '';

    const charsHtml = moyutaiState.chars.map((c, ci) => {
      const basePrompt = c.rawOverride && c.rawOverride.trim()
        ? c.rawOverride
        : [c.ctag, c.appearance, c.body, (c.stripDefaultOutfit === false ? c.defaultOutfit : '')].filter(Boolean).join(', ');
      const gridHtml = MOYUTAI_GRID_ROWS.map((ry) => MOYUTAI_GRID_COLS.map((cx) => {
        const isOn = Array.isArray(c.center) && Math.abs(c.center[0] - cx) < 0.02 && Math.abs(c.center[1] - ry) < 0.02;
        return `<button type="button" class="fg-grid-cell${isOn ? ' active' : ''}" data-char-grid="${ci}" data-gx="${cx}" data-gy="${ry}" title="坐标 [${cx}, ${ry}]"></button>`;
      }).join('')).join('');

      return `
        <div class="fg-char-card">
          <div class="fg-char-hd">
            <span style="font-weight:700;color:#e9d5ff;">👤 角色 ${ci + 1}：${moyutaiEscapeHtml(c.name)} <span style="font-size:10.5px;color:var(--nai-muted);font-weight:400;">(${moyutaiEscapeHtml(c.work || '')})</span></span>
            <div style="display:flex;gap:3px;">
              <button type="button" class="fg-nb xs ${c.stripDefaultOutfit !== false ? 'active' : ''}" data-char-strip="${ci}" title="换装时建议开启，自动脱掉原作默认衣服">${c.stripDefaultOutfit !== false ? '已脱原服' : '保留原服'}</button>
              <button type="button" class="fg-nb xs danger" data-char-del="${ci}">×</button>
            </div>
          </div>
          <div style="display:flex;gap:8px;align-items:flex-start;">
            <div>
              <div style="font-size:10px;color:var(--nai-muted);margin-bottom:2px;">画布站位 ${c.center ? `[${c.center[0]},${c.center[1]}]` : 'AI自动'}</div>
              <div class="fg-grid-5x5">${gridHtml}</div>
              ${c.center ? `<button type="button" class="fg-nb xs" style="margin-top:3px;width:100%;" data-char-grid-clear="${ci}">恢复AI自动</button>` : ''}
            </div>
            <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;">
              ${moyutaiRenderBilingualPills(basePrompt, { maxShow: 18 })}
              <input type="text" class="fg-nai-inp" style="font-size:11px;padding:4px 6px;" data-char-override="${ci}" value="${moyutaiEscapeHtml(c.rawOverride || '')}" placeholder="魔改该角色词（留空则自动用原版，不污染角色库）" />
              <input type="text" class="fg-nai-inp" style="font-size:11px;padding:4px 6px;border-color:rgba(251,113,133,.35);" data-char-uc="${ci}" value="${moyutaiEscapeHtml(c.uc || '')}" placeholder="角色 ${ci + 1} 独立负面 UC（例如 glasses, hat）" />
            </div>
          </div>
        </div>
      `;
    }).join('');

    const charSecHtml = `
      <div class="fg-nai-sec">
        <div class="fg-nai-sec-hd">
          <span class="fg-nai-sec-title">👥 分角色（Characters ${moyutaiState.chars.length}/3）</span>
          ${moyutaiState.chars.length ? `<button type="button" class="fg-nb xs danger" id="fg_m_clear_chars">清空</button>` : ''}
        </div>
        ${quickActiveCharsHtml}
        <div style="position:relative;">
          <input type="text" class="fg-nai-inp" id="fg_m_char_search" value="${moyutaiEscapeHtml(moyutaiRuntime.charSearchQuery)}" placeholder="搜 19 万全库角色加入（中文名/作品名）..." />
          <div id="fg_m_char_search_res" style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;"></div>
        </div>
        ${charsHtml}
      </div>
    `;

    // 4. 全局负面区（Undesired Content，常驻可见 + 词典中文对照）
    const styleNegHtml = style.negativePrompt
      ? `<div><div style="font-size:10.5px;color:#fda4af;margin-bottom:3px;">来自画风默认负面（${moyutaiEscapeHtml(style.presetName || '默认')}）：</div>${moyutaiRenderBilingualPills(style.negativePrompt, { variant: 'neg', maxShow: 24 })}</div>`
      : '';
    const ucpNoteHtml = style.autoNegativeText
      ? `<div style="font-size:10.5px;color:#fde68a;">⚙️ 引擎附加负面：${moyutaiEscapeHtml(style.autoNegativeText)}</div>`
      : '';

    const negSecHtml = `
      <div class="fg-nai-sec" style="border-color:rgba(251,113,133,.32);">
        <div class="fg-nai-sec-hd">
          <span class="fg-nai-sec-title" style="color:#fda4af;">🚫 负面提示词（Undesired Content）</span>
        </div>
        ${styleNegHtml}
        ${ucpNoteHtml}
        <div class="fg-ac-wrap">
          <textarea class="fg-nai-ta" id="fg_m_neg_ta" rows="2" placeholder="额外追加负面词（可打中文如 多余手指/水印 自动补全英文）...">${moyutaiEscapeHtml(moyutaiState.customNegative)}</textarea>
          <div class="fg-ac-menu" id="fg_m_neg_ac"></div>
        </div>
        ${moyutaiState.customNegative ? moyutaiRenderBilingualPills(moyutaiState.customNegative, { variant: 'neg', maxShow: 24 }) : ''}
      </div>
    `;

    return styleBarHtml + promptWorkHtml + charSecHtml + negSecHtml;
  }

  // ==================== 子视图渲染：中栏（超大画布 + 历史胶片条 + 发包透视镜 + NAI 生成栏） ====================
  function moyutaiRenderCenterColumn(chatu8, inspector) {
    const hist = moyutaiRuntime.history;
    const active = hist.find((h) => h.id === moyutaiRuntime.activeHistoryId) || hist[0] || null;
    const effBackend = inspector.effBackend || 'novelai';
    const bLabel = (chatu8.backends && chatu8.backends[effBackend] && chatu8.backends[effBackend].label) || effBackend;

    const stageInner = active
      ? `
        <div class="fg-stage-float-bar">
          <button type="button" class="fg-nb xs" id="fg_m_zoom_open" title="全屏无边框缩放看细节">🔍 全屏放大</button>
          <button type="button" class="fg-nb xs" id="fg_m_set_style_cover" title="设为当前画风的本地预览封面（仅存本地）">🎨 设画风封面</button>
          <button type="button" class="fg-nb xs ${moyutaiState.blurResult ? 'active' : ''}" id="fg_m_blur_toggle">${moyutaiState.blurResult ? '👁️ 取消模糊' : '🙈 摸鱼模糊'}</button>
          <a class="fg-nb xs" href="${active.imageData}" download="moyutai_${active.ts}.png" style="text-decoration:none;">💾 保存</a>
        </div>
        <div class="fg-stage-img-box">
          <img id="fg_m_stage_img" class="fg-stage-img${moyutaiState.blurResult ? ' blurred' : ''}" src="${active.imageData}" alt="生成结果" title="点击全屏放大查看" />
        </div>
      `
      : `
        <div class="fg-stage-empty">
          <div style="font-size:28px;margin-bottom:8px;">✦</div>
          <div style="font-size:14px;font-weight:700;color:#f5f3c2;margin-bottom:6px;">摸鱼台 · 仿 NovelAI 沉浸画室</div>
          <div style="font-size:12px;line-height:1.6;">
            无需调用 LLM、不会写英文也能玩：<br/>
            左侧拼积木 / 右侧挑彩蛋与中文词库 → 点击下方暖金 <b>Generate</b> 直接在这里看大图！
          </div>
          ${moyutaiRuntime.genError ? `<div style="margin-top:10px;padding:7px 9px;border-radius:5px;background:rgba(251,113,133,.15);border:1px solid rgba(251,113,133,.4);color:#fecdd3;font-size:11.5px;">${moyutaiEscapeHtml(moyutaiRuntime.genError)}</div>` : ''}
        </div>
      `;

    const loadingOverlay = moyutaiRuntime.generating
      ? `<div class="fg-stage-loading">
          <div class="fg-spinner"></div>
          <div>${moyutaiEscapeHtml(moyutaiRuntime.genStageText || '正在生成图片...')}</div>
          <button type="button" class="fg-nb sm danger" id="fg_m_cancel_gen">停止等待并立即恢复配置</button>
        </div>`
      : '';

    const filmHtml = hist.length
      ? `<div class="fg-filmstrip">
          ${hist.map((h) => `
            <button type="button" class="fg-film-item${active && h.id === active.id ? ' active' : ''}" data-hist-id="${h.id}" title="${moyutaiEscapeHtml(`${h.aspectLabel} · ${h.backend} · ${h.styleName}`)}">
              <img src="${h.imageData}" alt="历史" />
            </button>
          `).join('')}
        </div>`
      : '';

    // 实时发包透视镜（同时支持：含画风完整实发 ↔ 仅看我的积木，以及 中文词典对照 ↔ 原始英文实发）
    const withStyle = moyutaiState.inspectorWithStyle !== false;
    const isZh = moyutaiState.inspectorLang !== 'en';
    const seg = inspector.segments;

    let inspBodyHtml = '';
    if (!isZh) {
      const posTxt = withStyle ? inspector.fullFinalPrompt : inspector.rawBlocksPrompt;
      const negTxt = withStyle ? inspector.fullFinalNegative : inspector.rawUserNegative;
      inspBodyHtml = `
        <div class="fg-insp-seg main">
          <div class="fg-insp-seg-lbl">
            <span>${withStyle ? '📤 最终完整正面（含画风串，实际发给引擎）' : '🧱 仅我的积木正面（加画风串前）'}</span>
            <span>格式：${inspector.mode === 'nai_divide' ? 'NAI V4/V5 原生分角色' : inspector.mode === 'comfy_sd' ? 'ComfyUI/SD 语法已转换' : '扁平拼接'}</span>
          </div>
          <div class="fg-insp-raw">${moyutaiEscapeHtml(posTxt || '（空）')}</div>
        </div>
        <div class="fg-insp-seg neg">
          <div class="fg-insp-seg-lbl">
            <span>${withStyle ? '🚫 最终完整负面（含画风默认负面/UCP）' : '🚫 仅我追加的负面'}</span>
          </div>
          <div class="fg-insp-raw">${moyutaiEscapeHtml(negTxt || '（空）')}</div>
        </div>
      `;
    } else {
      const segsHtml = [];
      if (withStyle && seg.styleFront) {
        segsHtml.push(`
          <div class="fg-insp-seg front">
            <div class="fg-insp-seg-lbl"><span>🟢 画风前置（${moyutaiEscapeHtml(inspector.style.sourceLabel)}）</span></div>
            ${moyutaiRenderBilingualPills(seg.styleFront, { variant: 'style', maxShow: 30 })}
          </div>
        `);
      }
      segsHtml.push(`
        <div class="fg-insp-seg main">
          <div class="fg-insp-seg-lbl"><span>🔵 主体积木正文</span><span>${inspector.mode === 'comfy_sd' ? 'ComfyUI/SD 语法' : 'NAI 语法'}</span></div>
          ${moyutaiRenderBilingualPills(seg.sceneMain, { maxShow: 36 })}
        </div>
      `);
      if (Array.isArray(seg.charLines) && seg.charLines.length) {
        for (const cl of seg.charLines) {
          segsHtml.push(`
            <div class="fg-insp-seg char">
              <div class="fg-insp-seg-lbl">
                <span>🟣 角色 ${cl.idx}：${moyutaiEscapeHtml(cl.name)} ${cl.center ? `· 坐标 [${cl.center[0]}, ${cl.center[1]}]` : '· AI站位'}</span>
              </div>
              ${moyutaiRenderBilingualPills(cl.body, { maxShow: 24 })}
              ${cl.uc ? `<div style="margin-top:2px;"><span style="font-size:10px;color:#fda4af;">角色UC：</span>${moyutaiRenderBilingualPills(cl.uc, { variant: 'neg', maxShow: 12 })}</div>` : ''}
            </div>
          `);
        }
      }
      if (withStyle && (seg.styleEnd || seg.autoQualityNote)) {
        segsHtml.push(`
          <div class="fg-insp-seg end">
            <div class="fg-insp-seg-lbl"><span>🩵 画风后置 & 引擎附加质量词</span></div>
            ${seg.styleEnd ? moyutaiRenderBilingualPills(seg.styleEnd, { variant: 'end', maxShow: 24 }) : ''}
            ${seg.autoQualityNote ? `<div style="font-size:10.5px;color:#7dd3fc;">＋ ${moyutaiEscapeHtml(seg.autoQualityNote)}</div>` : ''}
          </div>
        `);
      }
      const negCombined = withStyle ? inspector.fullFinalNegative : inspector.rawUserNegative;
      segsHtml.push(`
        <div class="fg-insp-seg neg">
          <div class="fg-insp-seg-lbl"><span>🔴 ${withStyle ? '完整负面（含画风默认负面 + UCP + 你的负面）' : '仅我的负面块/追加负面'}</span></div>
          ${moyutaiRenderBilingualPills(negCombined, { variant: 'neg', maxShow: 30 })}
          ${withStyle && seg.autoNegativeText && inspector.mode !== 'comfy_sd' ? `<div style="font-size:10.5px;color:#fde68a;">＋ ${moyutaiEscapeHtml(seg.autoNegativeText)}</div>` : ''}
        </div>
      `);
      inspBodyHtml = segsHtml.join('');
    }

    const errBanner = active && moyutaiRuntime.genError
      ? `<div style="padding:5px 12px;background:rgba(251,113,133,.16);color:#fecdd3;font-size:11.5px;border-top:1px solid rgba(251,113,133,.35);">${moyutaiEscapeHtml(moyutaiRuntime.genError)}</div>`
      : '';

    return `
      <div class="fg-stage-wrap">
        ${stageInner}
        ${loadingOverlay}
      </div>
      ${errBanner}
      ${filmHtml}
      <div class="fg-inspector">
        <div class="fg-inspector-hd">
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
            <button type="button" class="fg-nb xs" id="fg_m_insp_toggle">${moyutaiState.inspectorOpen ? '▼' : '▶'} 👁️ 实发透视镜</button>
            <button type="button" class="fg-nb xs ${withStyle ? 'active' : ''}" id="fg_m_insp_with_style">含画风后</button>
            <button type="button" class="fg-nb xs ${!withStyle ? 'active' : ''}" id="fg_m_insp_raw_only">仅我的积木</button>
            <button type="button" class="fg-nb xs ${isZh ? 'active' : ''}" id="fg_m_insp_zh">中文对照</button>
            <button type="button" class="fg-nb xs ${!isZh ? 'active' : ''}" id="fg_m_insp_en">实发英文</button>
          </div>
          <button type="button" class="fg-nb xs" id="fg_m_copy_en">📋 复制实发英文</button>
        </div>
        <div class="fg-inspector-body${moyutaiState.inspectorOpen ? '' : ' collapsed'}">
          ${inspBodyHtml}
        </div>
      </div>
      <div class="fg-gen-dock">
        <div class="fg-aspect-group">
          ${MOYUTAI_ASPECTS.map((a) => `
            <button type="button" class="fg-nb sm ${moyutaiState.aspectId === a.id ? 'active' : ''}" data-aspect-id="${a.id}" title="${moyutaiEscapeHtml(a.desc)}">${moyutaiEscapeHtml(a.label)}</button>
          `).join('')}
          <select class="fg-nai-sel" id="fg_m_syntax_mode" style="width:auto;padding:4px 6px;font-size:11px;" title="提示词输出格式">
            <option value="auto" ${moyutaiState.useNaiDivideRoles === 'auto' ? 'selected' : ''}>格式: 自动 (${moyutaiEscapeHtml(bLabel)})</option>
            <option value="on" ${moyutaiState.useNaiDivideRoles === 'on' ? 'selected' : ''}>NAI 分角色</option>
            <option value="off" ${moyutaiState.useNaiDivideRoles === 'off' ? 'selected' : ''}>扁平拼接</option>
            <option value="comfy_sd" ${moyutaiState.useNaiDivideRoles === 'comfy_sd' ? 'selected' : ''}>ComfyUI / SD</option>
          </select>
        </div>
        <button type="button" class="fg-nai-gen-btn" id="fg_m_gen_btn" ${moyutaiRuntime.generating ? 'disabled' : ''}>
          ${moyutaiRuntime.generating ? '⏳ 生成中...' : '✦ Generate 生成图片'}
        </button>
      </div>
    `;
  }

  // ==================== 子视图渲染：右栏 6 合 1 抽屉（彩蛋墙 / 词库 / 服装 / 可视化画风 / 我的积木 / 全配置中心） ====================
  function moyutaiRenderRightColumn(chatu8, inspector) {
    const rt = moyutaiState.rightTab || 'eggs';
    const tabsHtml = `
      <div class="fg-right-tabs">
        <button type="button" class="fg-right-tab ${rt === 'eggs' ? 'active' : ''}" data-rtab="eggs">✨彩蛋</button>
        <button type="button" class="fg-right-tab ${rt === 'tags' ? 'active' : ''}" data-rtab="tags">📚词库</button>
        <button type="button" class="fg-right-tab ${rt === 'outfits' ? 'active' : ''}" data-rtab="outfits">👗服装</button>
        <button type="button" class="fg-right-tab ${rt === 'styles' ? 'active' : ''}" data-rtab="styles">🎨画风</button>
        <button type="button" class="fg-right-tab ${rt === 'myblocks' ? 'active' : ''}" data-rtab="myblocks">⭐我的</button>
        <button type="button" class="fg-right-tab ${rt === 'config' ? 'active' : ''}" data-rtab="config">⚙️配置</button>
      </div>
    `;

    let bodyHtml = '';
    if (rt === 'eggs') {
      bodyHtml = moyutaiRenderRightEggs();
    } else if (rt === 'tags') {
      bodyHtml = moyutaiRenderRightTagBank();
    } else if (rt === 'outfits') {
      bodyHtml = moyutaiRenderRightOutfits();
    } else if (rt === 'styles') {
      bodyHtml = moyutaiRenderRightStyles(chatu8, inspector);
    } else if (rt === 'myblocks') {
      bodyHtml = moyutaiRenderRightMyBlocks();
    } else if (rt === 'config') {
      bodyHtml = moyutaiRenderRightConfig(chatu8);
    }

    return `${tabsHtml}<div class="fg-right-body" id="fg_m_right_body">${bodyHtml}</div>`;
  }

  function moyutaiFilterEggs() {
    const q = moyutaiRuntime.eggSearchQuery.trim().toLowerCase();
    const sf = moyutaiState.sceneSourceFilter || 'korean';
    const nf = moyutaiState.sceneNsfwMode || 'all';
    return moyutaiRuntime.eggCatalog.filter((e) => {
      if (sf === 'korean' && e.packId !== 'korean_packs_pure') return false;
      if (sf === 'suozhang' && e.packId !== 'suozhang' && e.packId !== 'suozhang_n5') return false;
      if (sf === 'mengshen' && e.packId !== 'mengshen_r18') return false;
      if (sf === 'comp' && e.packId !== 'composition_style') return false;
      if (nf === 'safe' && e.nsfw) return false;
      if (nf === 'nsfw' && !e.nsfw) return false;
      if (q) {
        const hay = `${e.title || ''} ${e.pathName || ''} ${e.prompt || ''} ${e.authors || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function moyutaiRenderRightEggsListHtml() {
    if (!moyutaiRuntime.eggCatalog.length) {
      return `<div style="text-align:center;padding:18px 8px;color:var(--nai-muted);">
        本地还没有同步彩蛋包。<br/>
        <button type="button" class="fg-nb gold" style="margin-top:10px;" id="fg_m_sync_empty">☁️ 一键同步 25,355 彩蛋 + 8.7 万词典</button>
      </div>`;
    }
    const items = moyutaiFilterEggs().slice(0, 48);
    if (!items.length) {
      return `<div style="text-align:center;padding:16px;color:var(--nai-muted);">当前筛选无匹配彩蛋，换个关键词或来源试试～</div>`;
    }
    return `
      <div class="fg-egg-wall">
        ${items.map((e, i) => `
          <button type="button" class="fg-egg-tile" data-pick-egg-id="${moyutaiEscapeHtml(e.id)}" data-pick-egg-pack="${moyutaiEscapeHtml(e.packId)}" title="点击作为新积木块加入（绝不改动原彩蛋）">
            ${e.thumbUrl
              ? `<img class="fg-egg-tile-img" loading="lazy" src="${moyutaiEscapeHtml(e.thumbUrl)}" alt="${moyutaiEscapeHtml(e.title)}" />`
              : `<div class="fg-egg-tile-noimg">${moyutaiEscapeHtml(e.title || '无预览图')}</div>`}
            <div class="fg-egg-tile-meta">
              <div class="fg-egg-tile-t">${moyutaiEscapeHtml(e.title || `彩蛋 #${i + 1}`)}</div>
              <div class="fg-egg-tile-s">${moyutaiEscapeHtml(e.packName || e.packId)}${e.authors ? ` · ${moyutaiEscapeHtml(e.authors)}` : ''}</div>
            </div>
          </button>
        `).join('')}
      </div>
      <div style="font-size:10px;color:var(--nai-muted);text-align:center;padding-top:4px;">
        致谢：法典图鉴 (Enter) · 戒红所 · 梦神 · 拉风de茶 · 无间的种 · 凉夏之夜
      </div>
    `;
  }

  function moyutaiRenderRightEggs() {
    const sf = moyutaiState.sceneSourceFilter || 'korean';
    const nf = moyutaiState.sceneNsfwMode || 'all';
    return `
      <div style="display:flex;gap:4px;flex-wrap:wrap;">
        ${[
          ['korean', '韩国图包'],
          ['suozhang', '所长N5'],
          ['mengshen', '梦神R18'],
          ['comp', '构图光影'],
          ['all', '全部'],
        ].map(([k, lbl]) => `<button type="button" class="fg-nb xs ${sf === k ? 'active' : ''}" data-egg-src="${k}">${lbl}</button>`).join('')}
      </div>
      <div style="display:flex;gap:5px;">
        <input type="text" class="fg-nai-inp" id="fg_m_egg_q" value="${moyutaiEscapeHtml(moyutaiRuntime.eggSearchQuery)}" placeholder="搜彩蛋标题/动作/标签..." />
        <select class="fg-nai-sel" id="fg_m_egg_nsfw" style="width:76px;flex-shrink:0;">
          <option value="all" ${nf === 'all' ? 'selected' : ''}>全部</option>
          <option value="safe" ${nf === 'safe' ? 'selected' : ''}>常规</option>
          <option value="nsfw" ${nf === 'nsfw' ? 'selected' : ''}>R18</option>
        </select>
      </div>
      <div id="fg_m_egg_list_box">${moyutaiRenderRightEggsListHtml()}</div>
    `;
  }

  function moyutaiRenderRightTagBank() {
    const bank = typeof tagZhState !== 'undefined' && tagZhState && tagZhState.bank;
    if (!bank || !bank.categories) {
      return `<div style="text-align:center;padding:18px 8px;color:var(--nai-muted);">
        8,420 精选中文标签库尚未拉取。<br/>
        <button type="button" class="fg-nb gold" style="margin-top:10px;" id="fg_m_sync_dict_only">☁️ 同步 8.7 万词典 + 中文标签库</button>
      </div>`;
    }
    const cats = Object.keys(bank.categories);
    if (!moyutaiRuntime.tagBankCategory || !bank.categories[moyutaiRuntime.tagBankCategory]) {
      moyutaiRuntime.tagBankCategory = cats[0] || '';
    }
    const q = moyutaiRuntime.tagBankQuery.trim().toLowerCase();
    const list = bank.categories[moyutaiRuntime.tagBankCategory] || [];
    const filtered = (q
      ? Object.values(bank.categories).flat().filter((it) => String(it[0]).toLowerCase().includes(q) || String(it[1] || '').toLowerCase().includes(q))
      : list
    ).slice(0, 80);

    return `
      <input type="text" class="fg-nai-inp" id="fg_m_tb_q" value="${moyutaiEscapeHtml(moyutaiRuntime.tagBankQuery)}" placeholder="全局搜 8,420 中文/英文动作、表情、姿势、场景..." />
      <div style="display:flex;gap:4px;flex-wrap:wrap;">
        ${cats.map((c) => `<button type="button" class="fg-nb xs ${moyutaiRuntime.tagBankCategory === c && !q ? 'active' : ''}" data-tb-cat="${moyutaiEscapeHtml(c)}">${moyutaiEscapeHtml(c)}</button>`).join('')}
      </div>
      <div style="font-size:10.5px;color:var(--nai-muted);">点击任意中文标签，立即拼入「动作词组」积木（仅发英文）：</div>
      <div id="fg_m_tb_list" class="fg-pills-wrap">
        ${filtered.map((it) => `
          <button type="button" class="fg-pill clickable" data-tb-add="${moyutaiEscapeHtml(it[0])}" data-tb-zh="${moyutaiEscapeHtml(it[1] || '')}">
            <span class="fg-pill-zh">${moyutaiEscapeHtml(it[1] || it[0])}</span>
            <span class="fg-pill-en">${moyutaiEscapeHtml(it[0])}</span>
          </button>
        `).join('')}
      </div>
    `;
  }

  function moyutaiRenderRightOutfits() {
    const list = Array.isArray(outfits) ? outfits : [];
    const q = moyutaiRuntime.outfitSearchQuery.trim().toLowerCase();
    const hits = [];
    for (let i = 0; i < list.length && hits.length < 40; i++) {
      const o = list[i];
      if (!o) continue;
      const name = String(o[0] || '');
      const work = String(o[1] || '');
      const tags = moyutaiParseOutfitPrompt(o);
      if (!q || name.toLowerCase().includes(q) || work.toLowerCase().includes(q) || tags.toLowerCase().includes(q)) {
        hits.push({ idx: i, name, work, tags });
      }
    }
    return `
      <input type="text" class="fg-nai-inp" id="fg_m_outfit_q" value="${moyutaiEscapeHtml(moyutaiRuntime.outfitSearchQuery)}" placeholder="搜 78,975 套服装库（名字/作品/英文词）..." />
      <div id="fg_m_outfit_list" style="display:flex;flex-direction:column;gap:6px;">
        ${hits.length === 0
          ? `<div style="text-align:center;color:var(--nai-muted);padding:16px;">${list.length ? '没有搜到匹配的服装' : '请先在状态页同步服装档案库'}</div>`
          : hits.map((h) => `
            <div class="fg-nai-sec" style="padding:7px 8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span style="font-weight:700;font-size:12px;">👗 ${moyutaiEscapeHtml(h.name)} <span style="font-size:10.5px;color:var(--nai-muted);font-weight:400;">${moyutaiEscapeHtml(h.work)}</span></span>
                <button type="button" class="fg-nb xs gold" data-pick-outfit="${h.idx}">＋拼入积木</button>
              </div>
              ${moyutaiRenderBilingualPills(h.tags, { maxShow: 10 })}
            </div>
          `).join('')}
      </div>
    `;
  }

  // 可视化画风卡（仅读取用户自己智绘姬 yushe + 本地封面图 + 沙盒魔改，绝不内置外部画师串）
  function moyutaiRenderRightStyles(chatu8, inspector) {
    const sb = moyutaiState.sandbox;
    const covers = moyutaiLoadStyleCovers();
    const yNames = chatu8.yusheNames || [];
    const activeName = inspector.style.presetName || '';

    const cardsHtml = yNames.length === 0
      ? `<div style="text-align:center;padding:16px;color:var(--nai-muted);">暂未读取到智绘姬的画风预设（yushe），请在智绘姬内先保存你自己的画风预设。</div>`
      : `<div class="fg-style-grid">
          ${yNames.map((name) => {
            const y = chatu8.yusheMap[name] || {};
            const cover = covers[name] || '';
            const isActive = (sb.mode === 'preset' && sb.presetId === name) || (sb.mode === 'follow' && activeName === name);
            return `
              <div class="fg-style-card${isActive ? ' active' : ''}">
                <div class="fg-style-cover">
                  ${cover
                    ? `<img src="${cover}" alt="${moyutaiEscapeHtml(name)}" />`
                    : `<div class="fg-style-cover-ph">🎨 ${moyutaiEscapeHtml(name)}<br/><span style="font-size:10px;opacity:.7;">出图后可一键设本地封面</span></div>`}
                </div>
                <div class="fg-style-card-body">
                  <div style="font-weight:700;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${moyutaiEscapeHtml(name)}</div>
                  <div style="font-size:10px;color:var(--nai-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${moyutaiEscapeHtml(y.fixedPrompt || '（无前置词）')}</div>
                  <div style="display:flex;gap:3px;flex-wrap:wrap;">
                    <button type="button" class="fg-nb xs ${isActive ? 'gold' : ''}" data-style-use="${moyutaiEscapeHtml(name)}">${isActive ? '使用中' : '选用'}</button>
                    <button type="button" class="fg-nb xs" data-style-fork="${moyutaiEscapeHtml(name)}" title="拉入摸鱼台沙盒自由魔改，绝不修改智绘姬原预设">✏️魔改</button>
                    ${cover ? `<button type="button" class="fg-nb xs danger" data-style-delcover="${moyutaiEscapeHtml(name)}" title="清除本地封面">✕</button>` : ''}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>`;

    const customEditorHtml = `
      <div class="fg-nai-sec" style="border-color:rgba(245,243,194,.35);">
        <div class="fg-nai-sec-hd">
          <span class="fg-nai-sec-title">✏️ 沙盒画风魔改（仅摸鱼台生效，0 污染智绘姬）</span>
          <button type="button" class="fg-nb xs" id="fg_m_style_follow">恢复跟随智绘姬</button>
        </div>
        <div class="fg-cfg-field">
          <label>前置画风词（Fixed Prompt）</label>
          <textarea class="fg-nai-ta" rows="2" id="fg_m_sb_front" placeholder="在此自由魔改你自己的画风前置词...">${moyutaiEscapeHtml(sb.fixedPrompt)}</textarea>
          ${sb.fixedPrompt ? moyutaiRenderBilingualPills(sb.fixedPrompt, { variant: 'style', maxShow: 16 }) : ''}
        </div>
        <div class="fg-cfg-field">
          <label>后置画质词（Fixed Prompt End）</label>
          <textarea class="fg-nai-ta" rows="2" id="fg_m_sb_end" placeholder="后置质量词...">${moyutaiEscapeHtml(sb.fixedPromptEnd)}</textarea>
        </div>
        <div class="fg-cfg-field">
          <label>默认负面词（Negative Prompt）</label>
          <textarea class="fg-nai-ta" rows="2" id="fg_m_sb_neg" placeholder="该画风默认负面词...">${moyutaiEscapeHtml(sb.negativePrompt)}</textarea>
          ${sb.negativePrompt ? moyutaiRenderBilingualPills(sb.negativePrompt, { variant: 'neg', maxShow: 16 }) : ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="fg-nb sm gold" id="fg_m_sb_apply_custom">✓ 启用这套魔改画风</button>
          <button type="button" class="fg-nb sm" id="fg_m_sb_save_mystyle">⭐ 另存为我的本地画风</button>
        </div>
      </div>
    `;

    return `
      <div style="font-size:11px;color:var(--nai-muted);">仅读取你本地智绘姬已有的画风预设与本地封面图，绝不内置或上传任何画风串。</div>
      ${cardsHtml}
      ${customEditorHtml}
    `;
  }

  function moyutaiRenderRightMyBlocks() {
    const list = moyutaiLoadMyBlocks();
    if (!list.length) {
      return `<div style="text-align:center;padding:24px 10px;color:var(--nai-muted);">
        你还没有保存过自定义魔改积木。<br/><br/>
        在左侧任意积木块点 <b>✏️ 魔改</b> 改好后，点 <b>⭐</b> 即可存到这里随时复用（原版彩蛋永远不受影响）！
      </div>`;
    }
    return `
      <div style="font-size:11px;color:var(--nai-muted);">我的本地魔改积木 & 画风库（共 ${list.length} 条，仅存在本机浏览器）：</div>
      ${list.map((item) => {
        const isStyle = item.kind === 'style';
        return `
          <div class="fg-nai-sec" style="padding:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <span style="font-weight:700;font-size:12px;">${isStyle ? '🎨' : '⭐'} ${moyutaiEscapeHtml(item.title)}</span>
              <div style="display:flex;gap:4px;">
                <button type="button" class="fg-nb xs gold" data-myblk-use="${item.id}">${isStyle ? '套用画风' : '＋加入积木'}</button>
                <button type="button" class="fg-nb xs danger" data-myblk-del="${item.id}">删</button>
              </div>
            </div>
            ${moyutaiRenderBilingualPills(item.tagsText, { variant: isStyle ? 'style' : '', maxShow: 14 })}
          </div>
        `;
      }).join('')}
    `;
  }

  // 全配置自由中心：读取智绘姬全部引擎、全部未激活档位、全部工作流与隐藏开关
  function moyutaiRenderRightConfig(chatu8) {
    const sb = moyutaiState.sandbox;
    const effBackend = moyutaiGetEffectiveBackend(moyutaiState, chatu8);
    const viewBackend = moyutaiState.configSubBackend || effBackend || 'novelai';
    const bData = chatu8.backends && chatu8.backends[viewBackend];
    const cur = (bData && bData.current) || {};
    const profiles = (bData && bData.profiles) || {};
    const profileNames = Object.keys(profiles);
    const localProfiles = moyutaiLoadLocalProfiles();

    const engineTabs = ['novelai', 'comfyui', 'sd', 'runninghub'].map((bid) => {
      const b = chatu8.backends && chatu8.backends[bid];
      const lbl = b ? b.label : bid;
      const isActive = b && b.active;
      const isReady = b && b.ready;
      const isTarget = effBackend === bid;
      return `
        <button type="button" class="fg-nb xs ${viewBackend === bid ? 'active' : ''}" data-cfg-view-backend="${bid}">
          ${isTarget ? '● ' : ''}${lbl}${isActive ? '(酒馆)' : isReady ? '(已配)' : '(未配)'}
        </button>
      `;
    }).join('');

    // 智绘姬里该引擎已保存的全部配置档位（哪怕当前没在用，也能展开看完整参数并一键导入沙盒）
    const profileBrowserHtml = profileNames.length === 0
      ? `<div style="font-size:11px;color:var(--nai-muted);">智绘姬该引擎暂未检测到额外保存的配置档位，当前直接显示其活动参数。</div>`
      : `
        <div style="display:flex;flex-direction:column;gap:5px;">
          ${profileNames.map((pname) => {
            const pObj = profiles[pname] || {};
            const pKey = `${viewBackend}:${pname}`;
            const isPreview = moyutaiRuntime.previewProfileKey === pKey;
            const summary = viewBackend === 'novelai'
              ? `${pObj.novelaimode || 'NAI'} · ${pObj.novelai_steps || '?'}步 · CFG ${pObj.nai3Scale || '?'} · ${pObj.novelai_sampler || ''}`
              : viewBackend === 'comfyui'
                ? `${pObj.workerid || '工作流'} · ${pObj.comfyui_steps || '?'}步 · CFG ${pObj.cfg_comfyui || '?'} · ${pObj.MODEL_NAME || ''}`
                : `${pObj.runninghub_model || 'RH'} · ${pObj.runninghub_steps || '?'}步`;
            return `
              <div style="padding:6px 8px;background:#12152c;border:1px solid var(--nai-border);border-radius:5px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <span style="font-weight:700;font-size:11.5px;">📂 ${moyutaiEscapeHtml(pname)} ${bData.activeProfileId === pname ? '<span style="color:#86efac;font-size:10px;">(当前档)</span>' : ''}</span>
                  <div style="display:flex;gap:3px;">
                    <button type="button" class="fg-nb xs" data-cfg-preview-prof="${moyutaiEscapeHtml(pKey)}">${isPreview ? '收起' : '查看详情'}</button>
                    <button type="button" class="fg-nb xs gold" data-cfg-import-prof="${moyutaiEscapeHtml(viewBackend)}" data-prof-name="${moyutaiEscapeHtml(pname)}">📥拉入沙盒</button>
                  </div>
                </div>
                <div style="font-size:10.5px;color:var(--nai-muted);margin-top:2px;">${moyutaiEscapeHtml(summary)}</div>
                ${isPreview ? `<pre style="margin:5px 0 0;padding:6px;background:#0a0c18;border-radius:4px;font-size:10px;color:#cbd5e1;max-height:140px;overflow:auto;white-space:pre-wrap;">${moyutaiEscapeHtml(JSON.stringify(Object.fromEntries(Object.entries(pObj).filter(([k]) => !/api|key|token|auth|worker$/i.test(k))), null, 2))}</pre>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `;

    // 引擎专属详细沙盒表单（空值=跟随智绘姬，填值=仅摸鱼台临时覆写，0污染）
    let engineFieldsHtml = '';
    if (viewBackend === 'novelai') {
      engineFieldsHtml = `
        <div class="fg-cfg-grid">
          <div class="fg-cfg-field full">
            <label>NAI 模型（智绘姬当前：${moyutaiEscapeHtml(cur.naiModel || '未知')}）</label>
            <select class="fg-nai-sel" data-sb-field="naiModel">
              <option value="" ${!sb.naiModel ? 'selected' : ''}>跟随智绘姬 (${moyutaiEscapeHtml(cur.naiModel || '默认')})</option>
              ${MOYUTAI_NAI_MODELS.map((m) => `<option value="${m}" ${sb.naiModel === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
          </div>
          <div class="fg-cfg-field">
            <label>步数 Steps（原: ${moyutaiEscapeHtml(cur.naiSteps || '28')}）</label>
            <input type="number" class="fg-nai-inp" data-sb-field="naiSteps" value="${moyutaiEscapeHtml(sb.naiSteps)}" placeholder="跟随 (${moyutaiEscapeHtml(cur.naiSteps || '28')})" />
          </div>
          <div class="fg-cfg-field">
            <label>CFG Scale（原: ${moyutaiEscapeHtml(cur.naiScale || '5')}）</label>
            <input type="number" step="0.1" class="fg-nai-inp" data-sb-field="naiScale" value="${moyutaiEscapeHtml(sb.naiScale)}" placeholder="跟随 (${moyutaiEscapeHtml(cur.naiScale || '5')})" />
          </div>
          <div class="fg-cfg-field">
            <label>CFG Rescale（原: ${moyutaiEscapeHtml(cur.naiCfgRescale || '0')}）</label>
            <input type="number" step="0.05" class="fg-nai-inp" data-sb-field="naiCfgRescale" value="${moyutaiEscapeHtml(sb.naiCfgRescale)}" placeholder="跟随 (${moyutaiEscapeHtml(cur.naiCfgRescale || '0')})" />
          </div>
          <div class="fg-cfg-field">
            <label>种子 Seed（-1随机）</label>
            <input type="text" class="fg-nai-inp" data-sb-field="naiSeed" value="${moyutaiEscapeHtml(sb.naiSeed)}" placeholder="跟随 (${moyutaiEscapeHtml(cur.naiSeed || '-1')})" />
          </div>
          <div class="fg-cfg-field">
            <label>采样器 Sampler</label>
            <select class="fg-nai-sel" data-sb-field="naiSampler">
              <option value="" ${!sb.naiSampler ? 'selected' : ''}>跟随 (${moyutaiEscapeHtml(cur.naiSampler || '默认')})</option>
              ${MOYUTAI_NAI_SAMPLERS.map((s) => `<option value="${s}" ${sb.naiSampler === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="fg-cfg-field">
            <label>调度 Schedule</label>
            <select class="fg-nai-sel" data-sb-field="naiSchedule">
              <option value="" ${!sb.naiSchedule ? 'selected' : ''}>跟随 (${moyutaiEscapeHtml(cur.naiSchedule || 'karras')})</option>
              ${MOYUTAI_NAI_SCHEDULES.map((s) => `<option value="${s}" ${sb.naiSchedule === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="fg-cfg-field full">
            <label>官网负面预设 UCP（原: ${moyutaiEscapeHtml(MOYUTAI_NAI_UCP_LABELS[cur.naiUcp] || cur.naiUcp || '0')}）</label>
            <select class="fg-nai-sel" data-sb-field="naiUcp">
              <option value="" ${sb.naiUcp === '' ? 'selected' : ''}>跟随智绘姬</option>
              ${Object.entries(MOYUTAI_NAI_UCP_LABELS).map(([k, v]) => `<option value="${k}" ${sb.naiUcp === k ? 'selected' : ''}>${k}: ${v}</option>`).join('')}
            </select>
          </div>
          ${[
            ['naiAqt', '自动质量词 AQT', cur.naiAqt, 'on', 'off'],
            ['naiAiUseCoords', 'AI自动站位(关=用九宫格)', cur.naiAiUseCoords, 'true', 'false'],
            ['naiVariety', 'Variety+ 多样性', cur.naiVariety, 'true', 'false'],
            ['naiDecrisp', 'Decrisp 抑过曝', cur.naiDecrisp, 'true', 'false'],
            ['naiSm', 'SMEA', cur.naiSm, 'true', 'false'],
            ['naiDyn', 'SMEA DYN', cur.naiDyn, 'true', 'false'],
            ['naiVibeTransfer', 'Vibe 风格迁移', cur.naiVibeTransfer, 'true', 'false'],
            ['naiCharRef', '角色参考图 CharRef', cur.naiCharRef, 'true', 'false'],
          ].map(([fk, lbl, origVal, onV, offV]) => `
            <div class="fg-cfg-field">
              <label>${lbl}（原:${origVal === 'on' || origVal === 'true' ? '开' : '关'}）</label>
              <select class="fg-nai-sel" data-sb-field="${fk}">
                <option value="follow" ${sb[fk] === 'follow' ? 'selected' : ''}>跟随</option>
                <option value="${onV}" ${sb[fk] === onV ? 'selected' : ''}>强制开启</option>
                <option value="${offV}" ${sb[fk] === offV ? 'selected' : ''}>强制关闭</option>
              </select>
            </div>
          `).join('')}
        </div>
      `;
    } else if (viewBackend === 'comfyui') {
      const workers = (bData && bData.workers) || [];
      engineFieldsHtml = `
        <div class="fg-cfg-grid">
          <div class="fg-cfg-field full">
            <label>ComfyUI 工作流（原: ${moyutaiEscapeHtml(cur.comfyWorkerId || '未选')}）</label>
            <select class="fg-nai-sel" data-sb-field="comfyWorkerId">
              <option value="" ${!sb.comfyWorkerId ? 'selected' : ''}>跟随智绘姬 (${moyutaiEscapeHtml(cur.comfyWorkerId || '默认')})</option>
              ${workers.map((w) => `<option value="${moyutaiEscapeHtml(w)}" ${sb.comfyWorkerId === w ? 'selected' : ''}>${moyutaiEscapeHtml(w)}</option>`).join('')}
            </select>
          </div>
          <div class="fg-cfg-field full">
            <label>底模 MODEL_NAME（原: ${moyutaiEscapeHtml(cur.comfyModel || '空')}）</label>
            <input type="text" class="fg-nai-inp" data-sb-field="comfyModel" value="${moyutaiEscapeHtml(sb.comfyModel)}" placeholder="留空跟随智绘姬" />
          </div>
          <div class="fg-cfg-field">
            <label>步数 Steps（原: ${moyutaiEscapeHtml(cur.comfySteps || '20')}）</label>
            <input type="number" class="fg-nai-inp" data-sb-field="comfySteps" value="${moyutaiEscapeHtml(sb.comfySteps)}" placeholder="跟随" />
          </div>
          <div class="fg-cfg-field">
            <label>CFG（原: ${moyutaiEscapeHtml(cur.comfyCfg || '7')}）</label>
            <input type="number" step="0.1" class="fg-nai-inp" data-sb-field="comfyCfg" value="${moyutaiEscapeHtml(sb.comfyCfg)}" placeholder="跟随" />
          </div>
          <div class="fg-cfg-field">
            <label>采样器（原: ${moyutaiEscapeHtml(cur.comfySampler || 'euler')}）</label>
            <input type="text" class="fg-nai-inp" data-sb-field="comfySampler" value="${moyutaiEscapeHtml(sb.comfySampler)}" placeholder="跟随" />
          </div>
          <div class="fg-cfg-field">
            <label>调度器（原: ${moyutaiEscapeHtml(cur.comfyScheduler || 'normal')}）</label>
            <input type="text" class="fg-nai-inp" data-sb-field="comfyScheduler" value="${moyutaiEscapeHtml(sb.comfyScheduler)}" placeholder="跟随" />
          </div>
          <div class="fg-cfg-field">
            <label>VAE（原: ${moyutaiEscapeHtml(cur.comfyVae || '默认')}）</label>
            <input type="text" class="fg-nai-inp" data-sb-field="comfyVae" value="${moyutaiEscapeHtml(sb.comfyVae)}" placeholder="跟随" />
          </div>
          <div class="fg-cfg-field">
            <label>种子 Seed（-1随机）</label>
            <input type="text" class="fg-nai-inp" data-sb-field="comfySeed" value="${moyutaiEscapeHtml(sb.comfySeed)}" placeholder="跟随" />
          </div>
          <div class="fg-cfg-field full">
            <label>ComfyUI 附加正面 AQT（原: ${moyutaiEscapeHtml(cur.comfyAqt || '空')}）</label>
            <input type="text" class="fg-nai-inp" data-sb-nullable="comfyAqt" value="${sb.comfyAqt === null ? '' : moyutaiEscapeHtml(sb.comfyAqt)}" placeholder="${sb.comfyAqt === null ? '当前跟随智绘姬；输入内容即覆盖，点右侧可清空' : '已显式覆盖'}" />
          </div>
          <div class="fg-cfg-field full">
            <label>ComfyUI 附加负面 UCP（原: ${moyutaiEscapeHtml(cur.comfyUcp || '空')}）</label>
            <input type="text" class="fg-nai-inp" data-sb-nullable="comfyUcp" value="${sb.comfyUcp === null ? '' : moyutaiEscapeHtml(sb.comfyUcp)}" placeholder="${sb.comfyUcp === null ? '当前跟随智绘姬；输入内容即覆盖' : '已显式覆盖'}" />
          </div>
        </div>
      `;
    } else if (viewBackend === 'runninghub') {
      engineFieldsHtml = `
        <div class="fg-cfg-grid">
          <div class="fg-cfg-field full">
            <label>模型（原: ${moyutaiEscapeHtml(cur.rhModel || '空')}）</label>
            <input type="text" class="fg-nai-inp" data-sb-field="rhModel" value="${moyutaiEscapeHtml(sb.rhModel)}" placeholder="跟随" />
          </div>
          <div class="fg-cfg-field">
            <label>步数（原: ${moyutaiEscapeHtml(cur.rhSteps || '20')}）</label>
            <input type="number" class="fg-nai-inp" data-sb-field="rhSteps" value="${moyutaiEscapeHtml(sb.rhSteps)}" placeholder="跟随" />
          </div>
          <div class="fg-cfg-field">
            <label>CFG（原: ${moyutaiEscapeHtml(cur.rhCfg || '7')}）</label>
            <input type="number" step="0.1" class="fg-nai-inp" data-sb-field="rhCfg" value="${moyutaiEscapeHtml(sb.rhCfg)}" placeholder="跟随" />
          </div>
          <div class="fg-cfg-field">
            <label>采样器（原: ${moyutaiEscapeHtml(cur.rhSampler || 'euler')}）</label>
            <input type="text" class="fg-nai-inp" data-sb-field="rhSampler" value="${moyutaiEscapeHtml(sb.rhSampler)}" placeholder="跟随" />
          </div>
          <div class="fg-cfg-field">
            <label>调度器（原: ${moyutaiEscapeHtml(cur.rhScheduler || 'normal')}）</label>
            <input type="text" class="fg-nai-inp" data-sb-field="rhScheduler" value="${moyutaiEscapeHtml(sb.rhScheduler)}" placeholder="跟随" />
          </div>
        </div>
      `;
    } else {
      engineFieldsHtml = `<div style="font-size:11.5px;color:var(--nai-muted);">SD WebUI 地址：${moyutaiEscapeHtml(cur.sdUrl || '未配置')}（自动复用智绘姬连接与认证，摸鱼台发图时自动转为 SD 权重语法）。</div>`;
    }

    return `
      <div class="fg-nai-sec">
        <div class="fg-nai-sec-hd">
          <span class="fg-nai-sec-title">🔀 生图引擎自由选择（跨引擎 0 污染）</span>
        </div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">${engineTabs}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:2px;">
          <span style="font-size:11px;color:var(--nai-muted);">
            摸鱼台实际出图引擎：
            <b style="color:#f5f3c2;">${sb.targetBackend === 'follow' ? `跟随智绘姬 (${moyutaiEscapeHtml(chatu8.activeMode || '未连')})` : `锁定 ${moyutaiEscapeHtml(sb.targetBackend)}`}</b>
          </span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="fg-nb xs ${sb.targetBackend === viewBackend ? 'gold' : ''}" id="fg_m_lock_backend">用 ${moyutaiEscapeHtml(bData?.label || viewBackend)} 出图</button>
            ${sb.targetBackend !== 'follow' ? `<button type="button" class="fg-nb xs" id="fg_m_unlock_backend">恢复跟随</button>` : ''}
          </div>
        </div>
      </div>

      <div class="fg-nai-sec">
        <div class="fg-nai-sec-hd">
          <span class="fg-nai-sec-title">📂 智绘姬里已存的全部档位（随时查看/拉入）</span>
        </div>
        ${profileBrowserHtml}
      </div>

      <div class="fg-nai-sec">
        <div class="fg-nai-sec-hd">
          <span class="fg-nai-sec-title">🎛️ ${moyutaiEscapeHtml(bData?.label || viewBackend)} 自由沙盒参数</span>
          <button type="button" class="fg-nb xs danger" id="fg_m_sb_reset_all">全部恢复跟随</button>
        </div>
        <div style="font-size:10.5px;color:#86efac;">仅在摸鱼台本次生图生效，出完图 100% 原子还原，绝不修改智绘姬设置、绝不碰 API Key！</div>
        ${engineFieldsHtml}
        <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:#fde68a;margin-top:4px;cursor:pointer;">
          <input type="checkbox" id="fg_m_sb_notrig" ${sb.disablePromptTriggers ? 'checked' : ''} />
          临时屏蔽智绘姬自动触发词（Prompt Triggers）防意外插词
        </label>
      </div>

      <div class="fg-nai-sec">
        <div class="fg-nai-sec-hd">
          <span class="fg-nai-sec-title">💾 我的摸鱼台独立方案 (${localProfiles.length})</span>
          <button type="button" class="fg-nb xs gold" id="fg_m_save_local_prof">＋存当前参数</button>
        </div>
        ${localProfiles.length === 0
          ? `<div style="font-size:11px;color:var(--nai-muted);">可以把调好的摸鱼台参数另存为独立方案，随时一键切换。</div>`
          : localProfiles.map((lp) => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 6px;background:#12152c;border-radius:4px;">
              <span style="font-size:11.5px;font-weight:700;">⚡ ${moyutaiEscapeHtml(lp.name)}</span>
              <div style="display:flex;gap:4px;">
                <button type="button" class="fg-nb xs gold" data-load-local-prof="${moyutaiEscapeHtml(lp.name)}">加载</button>
                <button type="button" class="fg-nb xs danger" data-del-local-prof="${moyutaiEscapeHtml(lp.name)}">删</button>
              </div>
            </div>
          `).join('')}
      </div>
    `;
  }

  // ==================== 主入口渲染与事件绑定 ====================
  function renderMoyutaiTab() {
    ensureMoyutaiStyles();
    const pane = topDoc.getElementById('fg_pane_moyutai');
    if (!pane) return;

    // 首次进入自动异步加载本地已同步的彩蛋目录 & 词典
    if (!moyutaiRuntime.eggCatalogLoaded) {
      moyutaiLoadEggCatalog(false).then(() => {
        if (pane.classList.contains('active')) renderMoyutaiTab();
      });
    }
    if (typeof tagZhEnsureLoaded === 'function' && typeof tagZhState !== 'undefined' && !tagZhState.loaded && !tagZhState.loading) {
      tagZhEnsureLoaded().then(() => {
        if (pane.classList.contains('active')) renderMoyutaiTab();
      });
    }

    const chatu8 = moyutaiInspectChatu8();
    const inspector = moyutaiBuildInspectorPayload(moyutaiState, chatu8);
    const effBackend = inspector.effBackend || 'novelai';
    const isCross = Boolean(chatu8.available && chatu8.activeMode && effBackend !== chatu8.activeMode);
    const dictCount = (typeof tagZhState !== 'undefined' && tagZhState.loaded)
      ? (Object.keys(tagZhState.dict || {}).length + Object.keys(tagZhState.ai || {}).length)
      : 0;
    const enabledBlkCount = moyutaiState.blocks.filter((b) => b.enabled !== false).length;

    const connBadge = !chatu8.available
      ? `<span class="fg-nai-badge err">● 未检测到智绘姬</span>`
      : isCross
        ? `<span class="fg-nai-badge cross">🔀 跨引擎沙盒：${moyutaiEscapeHtml(effBackend)}（原 ${moyutaiEscapeHtml(chatu8.activeMode)} 不变）</span>`
        : `<span class="fg-nai-badge ok">● 直连智绘姬：${moyutaiEscapeHtml(effBackend)}</span>`;

    const pureViewActive = moyutaiState.leftCollapsed && moyutaiState.rightCollapsed;

    pane.innerHTML = `
      <div class="fg-nai" data-mobile-tab="${moyutaiEscapeHtml(moyutaiState.mobileTab)}">
        <div class="fg-nai-topbar">
          <div class="fg-nai-topbar-l">
            ${connBadge}
            <span class="fg-nai-badge" style="cursor:pointer;" id="fg_m_top_style">🎨 ${moyutaiEscapeHtml(inspector.style.presetName || '默认画风')}</span>
            <span class="fg-nai-badge">${dictCount ? `📖 词典 ${(dictCount / 1000).toFixed(1)}k` : '📖 词典未同步'}</span>
            ${moyutaiRuntime.syncingAll ? `<span class="fg-nai-badge warn">⏳ ${moyutaiEscapeHtml(moyutaiRuntime.syncProgressText)}</span>` : ''}
          </div>
          <div class="fg-nai-topbar-r">
            <button type="button" class="fg-nb xs" id="fg_m_sync_all" ${moyutaiRuntime.syncingAll ? 'disabled' : ''}>☁️ 同步彩蛋与词典</button>
            <button type="button" class="fg-nb xs fg-desktop-only ${moyutaiState.leftCollapsed ? 'active' : ''}" id="fg_m_tog_left">${moyutaiState.leftCollapsed ? '◧ 展开左栏' : '◧ 收起左栏'}</button>
            <button type="button" class="fg-nb xs fg-desktop-only ${moyutaiState.rightCollapsed ? 'active' : ''}" id="fg_m_tog_right">${moyutaiState.rightCollapsed ? '◨ 展开右栏' : '◨ 收起右栏'}</button>
            <button type="button" class="fg-nb xs fg-desktop-only ${pureViewActive ? 'gold' : ''}" id="fg_m_pure_view">${pureViewActive ? '↩ 恢复三栏' : '🖼️ 纯享大图'}</button>
          </div>
        </div>

        <div class="fg-nai-shell">
          <div class="fg-nai-col-left${moyutaiState.leftCollapsed ? ' collapsed' : ''}" id="fg_m_col_left">
            ${moyutaiRenderLeftColumn(chatu8, inspector)}
          </div>
          <div class="fg-nai-col-center" id="fg_m_col_center">
            ${moyutaiRenderCenterColumn(chatu8, inspector)}
          </div>
          <div class="fg-nai-col-right${moyutaiState.rightCollapsed ? ' collapsed' : ''}" id="fg_m_col_right">
            ${moyutaiRenderRightColumn(chatu8, inspector)}
          </div>
        </div>

        <!-- 📱 手机端专属底部独立 App 导航 + 吸底暖金快捷生成 -->
        <div class="fg-mobile-nav">
          <button type="button" class="fg-mob-tab ${moyutaiState.mobileTab === 'canvas' ? 'active' : ''}" data-mob-tab="canvas"><span>🖼️</span><span>画布</span></button>
          <button type="button" class="fg-mob-tab ${moyutaiState.mobileTab === 'blocks' ? 'active' : ''}" data-mob-tab="blocks"><span>🧱</span><span>积木(${enabledBlkCount})</span></button>
          <button type="button" class="fg-mob-tab ${moyutaiState.mobileTab === 'eggs' ? 'active' : ''}" data-mob-tab="eggs"><span>✨</span><span>素材</span></button>
          <button type="button" class="fg-mob-tab ${moyutaiState.mobileTab === 'config' ? 'active' : ''}" data-mob-tab="config"><span>⚙️</span><span>配置</span></button>
          <button type="button" class="fg-mob-tab ${moyutaiState.mobileTab === 'inspector' ? 'active' : ''}" data-mob-tab="inspector"><span>👁️</span><span>透视</span></button>
          <button type="button" class="fg-mob-gen" id="fg_m_mob_gen" ${moyutaiRuntime.generating ? 'disabled' : ''}>${moyutaiRuntime.generating ? '⏳' : '✦ 生成'}</button>
        </div>
      </div>
    `;

    moyutaiBindEvents(pane, chatu8, inspector);
  }

  function moyutaiBindEvents(pane, chatu8, inspector) {
    // 顶栏按钮
    pane.querySelector('#fg_m_sync_all')?.addEventListener('click', moyutaiSyncAllCloudPacksAndDict);
    pane.querySelector('#fg_m_sync_empty')?.addEventListener('click', moyutaiSyncAllCloudPacksAndDict);
    pane.querySelector('#fg_m_sync_dict_only')?.addEventListener('click', moyutaiSyncAllCloudPacksAndDict);
    pane.querySelector('#fg_m_top_style')?.addEventListener('click', () => {
      moyutaiState.rightCollapsed = false;
      moyutaiState.rightTab = 'styles';
      moyutaiState.mobileTab = 'config';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_tog_left')?.addEventListener('click', () => {
      moyutaiState.leftCollapsed = !moyutaiState.leftCollapsed;
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_tog_right')?.addEventListener('click', () => {
      moyutaiState.rightCollapsed = !moyutaiState.rightCollapsed;
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_pure_view')?.addEventListener('click', () => {
      const both = moyutaiState.leftCollapsed && moyutaiState.rightCollapsed;
      moyutaiState.leftCollapsed = !both;
      moyutaiState.rightCollapsed = !both;
      moyutaiSaveState();
      renderMoyutaiTab();
    });

    // 手机底栏导航
    pane.querySelectorAll('[data-mob-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mt = btn.dataset.mobTab;
        moyutaiState.mobileTab = mt;
        if (mt === 'eggs' && (moyutaiState.rightTab === 'config' || moyutaiState.rightTab === 'styles')) {
          moyutaiState.rightTab = 'eggs';
        } else if (mt === 'config') {
          moyutaiState.rightTab = 'config';
        }
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_mob_gen')?.addEventListener('click', moyutaiTriggerGenerate);

    // 左栏：快捷画风入口
    pane.querySelector('#fg_m_pick_style_quick')?.addEventListener('click', () => {
      moyutaiState.rightCollapsed = false;
      moyutaiState.rightTab = 'styles';
      moyutaiState.mobileTab = 'config';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_edit_style_quick')?.addEventListener('click', () => {
      const s = inspector.style;
      if (moyutaiState.sandbox.mode !== 'custom') {
        moyutaiState.sandbox.fixedPrompt = s.fixedPrompt;
        moyutaiState.sandbox.fixedPromptEnd = s.fixedPromptEnd;
        moyutaiState.sandbox.negativePrompt = s.negativePrompt;
        moyutaiState.sandbox.presetId = s.presetName;
        moyutaiState.sandbox.mode = 'custom';
      }
      moyutaiState.rightCollapsed = false;
      moyutaiState.rightTab = 'styles';
      moyutaiState.mobileTab = 'config';
      moyutaiSaveState();
      renderMoyutaiTab();
    });

    // 模式切换：积木 ↔ NAI 纯文本
    pane.querySelector('#fg_m_mode_raw')?.addEventListener('click', () => {
      moyutaiState.manualPromptOverride = inspector.rawBlocksPrompt;
      moyutaiState.editorMode = 'raw';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_mode_blocks')?.addEventListener('click', () => {
      moyutaiState.editorMode = 'blocks';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_sync_blocks_to_raw')?.addEventListener('click', () => {
      const tmp = { ...moyutaiState, editorMode: 'blocks', manualPromptOverride: '' };
      moyutaiState.manualPromptOverride = moyutaiAssemblePrompt(tmp, chatu8).prompt;
      moyutaiSaveState();
      renderMoyutaiTab();
    });

    const rawTa = pane.querySelector('#fg_m_raw_ta');
    if (rawTa) {
      rawTa.addEventListener('input', () => {
        moyutaiState.manualPromptOverride = rawTa.value;
        moyutaiSaveState();
      });
      rawTa.addEventListener('blur', () => renderMoyutaiTab());
      moyutaiBindAutocomplete(rawTa, pane.querySelector('#fg_m_raw_ac'), (tagEn) => {
        const parts = rawTa.value.split(',');
        parts[parts.length - 1] = ` ${tagEn}`;
        moyutaiState.manualPromptOverride = parts.join(',').replace(/^,\s*/, '') + ', ';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    }

    // W.O.F 积木操作
    pane.querySelector('#fg_m_add_blk')?.addEventListener('click', () => {
      moyutaiState.blocks.push(moyutaiCreateBlock({ kind: 'custom', title: '自定义积木', tagsText: '', editingText: true }));
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_add_neg_blk')?.addEventListener('click', () => {
      moyutaiState.blocks.push(moyutaiCreateBlock({ kind: 'negative', title: '自定义负面块', tagsText: '', editingText: true }));
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_rand_egg')?.addEventListener('click', () => {
      const pool = moyutaiFilterEggs();
      if (!pool.length) {
        if (typeof showToast === 'function') showToast('请先同步云端彩蛋包～', true);
        return;
      }
      const picked = pool[Math.floor(Math.random() * pool.length)];
      const spec = moyutaiParseEggToBlockSpec(picked);
      if (spec) {
        moyutaiState.blocks.push(moyutaiCreateBlock(spec));
        moyutaiSaveState();
        renderMoyutaiTab();
        if (typeof showToast === 'function') showToast(`🎲 已抽入彩蛋积木：${spec.title}`);
      }
    });

    const findBlk = (id) => moyutaiState.blocks.find((b) => b.id === id);
    pane.querySelectorAll('[data-blk-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(btn.dataset.blkToggle);
        if (!b) return;
        b.enabled = b.enabled === false;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-blk-wup]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(btn.dataset.blkWup);
        if (!b) return;
        b.weight = Math.min(2.0, Math.round((b.weight + 0.1) * 10) / 10);
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-blk-wdown]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(btn.dataset.blkWdown);
        if (!b) return;
        b.weight = Math.max(0.4, Math.round((b.weight - 0.1) * 10) / 10);
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-blk-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(btn.dataset.blkEdit);
        if (!b) return;
        b.editingText = !b.editingText;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-blk-reset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(btn.dataset.blkReset);
        if (!b) return;
        b.tagsText = b.origTagsText;
        if (Array.isArray(b.origCharGroups)) b.charGroups = [...b.origCharGroups];
        b.isModified = false;
        b.weight = 1;
        moyutaiSaveState();
        renderMoyutaiTab();
        if (typeof showToast === 'function') showToast('↺ 已恢复为原版内容');
      });
    });
    pane.querySelectorAll('[data-blk-save]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(btn.dataset.blkSave);
        if (!b) return;
        const name = topWin.prompt('另存到「⭐ 我的魔改积木库」，请命名：', b.isModified ? `${b.title} (魔改)` : b.title);
        if (!name) return;
        moyutaiAddMyBlock({
          kind: b.kind,
          title: name,
          tagsText: b.tagsText,
          weight: b.weight,
          charGroups: b.charGroups,
        });
        if (typeof showToast === 'function') showToast(`⭐ 已保存到「我的积木库」：${name}`);
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-blk-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = moyutaiState.blocks.findIndex((b) => b.id === btn.dataset.blkUp);
        if (idx > 0) {
          const [it] = moyutaiState.blocks.splice(idx, 1);
          moyutaiState.blocks.splice(idx - 1, 0, it);
          moyutaiSaveState();
          renderMoyutaiTab();
        }
      });
    });
    pane.querySelectorAll('[data-blk-dn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = moyutaiState.blocks.findIndex((b) => b.id === btn.dataset.blkDn);
        if (idx >= 0 && idx < moyutaiState.blocks.length - 1) {
          const [it] = moyutaiState.blocks.splice(idx, 1);
          moyutaiState.blocks.splice(idx + 1, 0, it);
          moyutaiSaveState();
          renderMoyutaiTab();
        }
      });
    });
    pane.querySelectorAll('[data-blk-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiState.blocks = moyutaiState.blocks.filter((b) => b.id !== btn.dataset.blkDel);
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-blk-target]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const b = findBlk(sel.dataset.blkTarget);
        if (!b) return;
        b.targetCharIdx = Number(sel.value);
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-blk-ta]').forEach((ta) => {
      const id = ta.dataset.blkTa;
      const ac = pane.querySelector(`[data-blk-ac="${id}"]`);
      ta.addEventListener('input', () => {
        const b = findBlk(id);
        if (!b) return;
        b.tagsText = ta.value;
        b.isModified = b.tagsText.trim() !== b.origTagsText.trim();
        moyutaiSaveState();
      });
      ta.addEventListener('blur', () => renderMoyutaiTab());
      moyutaiBindAutocomplete(ta, ac, (tagEn) => {
        const b = findBlk(id);
        if (!b) return;
        const parts = ta.value.split(',');
        parts[parts.length - 1] = ` ${tagEn}`;
        b.tagsText = parts.join(',').replace(/^,\s*/, '') + ', ';
        b.isModified = b.tagsText.trim() !== b.origTagsText.trim();
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-blk-cg-edit]').forEach((ta) => {
      ta.addEventListener('input', () => {
        const b = findBlk(ta.dataset.blkCgEdit);
        const gi = Number(ta.dataset.cgIdx);
        if (!b || !Array.isArray(b.charGroups)) return;
        b.charGroups[gi] = ta.value;
        b.isModified = true;
        moyutaiSaveState();
      });
      ta.addEventListener('blur', () => renderMoyutaiTab());
    });
    pane.querySelectorAll('[data-blk-deltok]').forEach((x) => {
      x.addEventListener('click', (e) => {
        e.stopPropagation();
        const b = findBlk(x.dataset.blkDeltok);
        const ti = Number(x.dataset.tokIdx);
        if (!b) return;
        const toks = typeof tagZhSplitTokens === 'function' ? tagZhSplitTokens(b.tagsText) : b.tagsText.split(',').map((s) => ({ inner: s.trim(), weight: 1 }));
        toks.splice(ti, 1);
        b.tagsText = toks.map(moyutaiFormatTokenEn).filter(Boolean).join(', ');
        b.isModified = b.tagsText.trim() !== b.origTagsText.trim();
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });

    // 全局快速补全输入 & 心情按钮
    const extraInp = pane.querySelector('#fg_m_extra_inp');
    if (extraInp) {
      extraInp.addEventListener('input', () => {
        moyutaiState.customExtraPrompt = extraInp.value;
        moyutaiSaveState();
      });
      extraInp.addEventListener('blur', () => renderMoyutaiTab());
      moyutaiBindAutocomplete(extraInp, pane.querySelector('#fg_m_extra_ac'), (tagEn) => {
        const parts = extraInp.value.split(',');
        parts[parts.length - 1] = ` ${tagEn}`;
        moyutaiState.customExtraPrompt = parts.join(',').replace(/^,\s*/, '') + ', ';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    }
    pane.querySelectorAll('[data-mood-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.moodId;
        const idx = moyutaiState.selectedMoods.indexOf(id);
        if (idx >= 0) moyutaiState.selectedMoods.splice(idx, 1);
        else moyutaiState.selectedMoods.push(id);
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });

    // 角色管理（含局部搜索防中文输入法打断）
    pane.querySelectorAll('[data-add-char-idx]').forEach((btn) => {
      btn.addEventListener('click', () => moyutaiAddCharacterByIdx(Number(btn.dataset.addCharIdx)));
    });
    pane.querySelector('#fg_m_clear_chars')?.addEventListener('click', () => {
      moyutaiState.chars = [];
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    const charSearchInp = pane.querySelector('#fg_m_char_search');
    const charSearchRes = pane.querySelector('#fg_m_char_search_res');
    const updateCharSearchDom = () => {
      if (!charSearchRes) return;
      const q = moyutaiRuntime.charSearchQuery.trim().toLowerCase();
      if (!q) { charSearchRes.innerHTML = ''; return; }
      const recs = Array.isArray(records) ? records : [];
      const hits = [];
      for (let i = 0; i < recs.length && hits.length < 12; i++) {
        const r = recs[i];
        if (!r) continue;
        const nm = String(r[0] || '');
        const wk = (r[2] && r[2][0]) || '';
        if (nm.toLowerCase().includes(q) || wk.toLowerCase().includes(q)) {
          hits.push({ idx: i, nm, wk });
        }
      }
      charSearchRes.innerHTML = hits.map((h) => `
        <button type="button" class="fg-nb xs" data-srch-char="${h.idx}">＋ ${moyutaiEscapeHtml(h.nm)} <span style="opacity:.65;">(${moyutaiEscapeHtml(h.wk)})</span></button>
      `).join('');
      charSearchRes.querySelectorAll('[data-srch-char]').forEach((b) => {
        b.addEventListener('click', () => {
          moyutaiRuntime.charSearchQuery = '';
          moyutaiAddCharacterByIdx(Number(b.dataset.srchChar));
        });
      });
    };
    if (charSearchInp) {
      charSearchInp.addEventListener('input', () => {
        moyutaiRuntime.charSearchQuery = charSearchInp.value;
        updateCharSearchDom();
      });
      if (moyutaiRuntime.charSearchQuery) updateCharSearchDom();
    }

    pane.querySelectorAll('[data-char-strip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = moyutaiState.chars[Number(btn.dataset.charStrip)];
        if (!c) return;
        c.stripDefaultOutfit = !(c.stripDefaultOutfit !== false);
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-char-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiState.chars.splice(Number(btn.dataset.charDel), 1);
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-char-grid]').forEach((cell) => {
      cell.addEventListener('click', () => {
        const c = moyutaiState.chars[Number(cell.dataset.charGrid)];
        if (!c) return;
        c.center = [Number(cell.dataset.gx), Number(cell.dataset.gy)];
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-char-grid-clear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = moyutaiState.chars[Number(btn.dataset.charGridClear)];
        if (!c) return;
        c.center = null;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-char-override]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const c = moyutaiState.chars[Number(inp.dataset.charOverride)];
        if (c) { c.rawOverride = inp.value; moyutaiSaveState(); }
      });
      inp.addEventListener('blur', () => renderMoyutaiTab());
    });
    pane.querySelectorAll('[data-char-uc]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const c = moyutaiState.chars[Number(inp.dataset.charUc)];
        if (c) { c.uc = inp.value; moyutaiSaveState(); }
      });
      inp.addEventListener('blur', () => renderMoyutaiTab());
    });

    // 全局负面
    const negTa = pane.querySelector('#fg_m_neg_ta');
    if (negTa) {
      negTa.addEventListener('input', () => {
        moyutaiState.customNegative = negTa.value;
        moyutaiSaveState();
      });
      negTa.addEventListener('blur', () => renderMoyutaiTab());
      moyutaiBindAutocomplete(negTa, pane.querySelector('#fg_m_neg_ac'), (tagEn) => {
        const parts = negTa.value.split(',');
        parts[parts.length - 1] = ` ${tagEn}`;
        moyutaiState.customNegative = parts.join(',').replace(/^,\s*/, '') + ', ';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    }

    // 中栏：画布 / 灯箱 / 历史 / 透视镜 / 生成
    pane.querySelector('#fg_m_stage_img')?.addEventListener('click', moyutaiOpenLightbox);
    pane.querySelector('#fg_m_zoom_open')?.addEventListener('click', moyutaiOpenLightbox);
    pane.querySelector('#fg_m_blur_toggle')?.addEventListener('click', () => {
      moyutaiState.blurResult = !moyutaiState.blurResult;
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_set_style_cover')?.addEventListener('click', async () => {
      const active = moyutaiRuntime.history.find((h) => h.id === moyutaiRuntime.activeHistoryId) || moyutaiRuntime.history[0];
      if (!active) return;
      const thumb = await moyutaiCompressImageToThumb(active.imageData, 260);
      if (thumb) {
        moyutaiSaveStyleCover(active.styleName || inspector.style.presetName || '默认', thumb);
        if (typeof showToast === 'function') showToast(`🎨 已将该图设为画风「${active.styleName || '默认'}」的本地封面`);
        renderMoyutaiTab();
      }
    });
    pane.querySelector('#fg_m_cancel_gen')?.addEventListener('click', () => {
      if (typeof moyutaiRuntime.pendingCancelRestore === 'function') moyutaiRuntime.pendingCancelRestore();
      moyutaiRuntime.genError = '已手动取消等待并恢复智绘姬原配置。';
      renderMoyutaiTab();
    });
    pane.querySelectorAll('[data-hist-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiRuntime.activeHistoryId = btn.dataset.histId;
        renderMoyutaiTab();
      });
    });

    // 透视镜控制
    pane.querySelector('#fg_m_insp_toggle')?.addEventListener('click', () => {
      moyutaiState.inspectorOpen = !moyutaiState.inspectorOpen;
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_insp_with_style')?.addEventListener('click', () => {
      moyutaiState.inspectorWithStyle = true;
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_insp_raw_only')?.addEventListener('click', () => {
      moyutaiState.inspectorWithStyle = false;
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_insp_zh')?.addEventListener('click', () => {
      moyutaiState.inspectorLang = 'zh';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_insp_en')?.addEventListener('click', () => {
      moyutaiState.inspectorLang = 'en';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_copy_en')?.addEventListener('click', async () => {
      const txt = moyutaiState.inspectorWithStyle !== false ? inspector.fullFinalPrompt : inspector.rawBlocksPrompt;
      try {
        await topWin.navigator.clipboard.writeText(txt || '');
        if (typeof showToast === 'function') showToast('📋 已复制纯英文提示词（绝不含中文）');
      } catch {
        if (typeof showToast === 'function') showToast('复制失败，请切到「实发英文」手动选择复制', true);
      }
    });

    // 尺寸 / 语法 / 生成
    pane.querySelectorAll('[data-aspect-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiState.aspectId = btn.dataset.aspectId;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_syntax_mode')?.addEventListener('change', (e) => {
      moyutaiState.useNaiDivideRoles = e.target.value;
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_gen_btn')?.addEventListener('click', moyutaiTriggerGenerate);

    // 右栏 6 Tab 切换
    pane.querySelectorAll('[data-rtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiState.rightTab = btn.dataset.rtab;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });

    // 右栏 - 彩蛋图墙
    pane.querySelectorAll('[data-egg-src]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiState.sceneSourceFilter = btn.dataset.eggSrc;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_egg_nsfw')?.addEventListener('change', (e) => {
      moyutaiState.sceneNsfwMode = e.target.value;
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    const bindEggTileClicks = (scope) => {
      scope.querySelectorAll('[data-pick-egg-id]').forEach((tile) => {
        tile.addEventListener('click', () => {
          const eid = tile.dataset.pickEggId;
          const pid = tile.dataset.pickEggPack;
          const found = moyutaiRuntime.eggCatalog.find((e) => e.id === eid && e.packId === pid);
          if (!found) return;
          const spec = moyutaiParseEggToBlockSpec(found);
          if (spec) {
            moyutaiState.blocks.push(moyutaiCreateBlock(spec));
            moyutaiState.editorMode = 'blocks';
            moyutaiSaveState();
            renderMoyutaiTab();
            if (typeof showToast === 'function') showToast(`✨ 已加入积木：${spec.title}`);
          }
        });
      });
    };
    const eggListBox = pane.querySelector('#fg_m_egg_list_box');
    if (eggListBox) bindEggTileClicks(eggListBox);
    const eggQInp = pane.querySelector('#fg_m_egg_q');
    if (eggQInp && eggListBox) {
      eggQInp.addEventListener('input', () => {
        moyutaiRuntime.eggSearchQuery = eggQInp.value;
        eggListBox.innerHTML = moyutaiRenderRightEggsListHtml();
        bindEggTileClicks(eggListBox);
      });
    }

    // 右栏 - 词库
    pane.querySelectorAll('[data-tb-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiRuntime.tagBankCategory = btn.dataset.tbCat;
        moyutaiRuntime.tagBankQuery = '';
        renderMoyutaiTab();
      });
    });
    const bindTbClicks = (scope) => {
      scope.querySelectorAll('[data-tb-add]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tagEn = btn.dataset.tbAdd;
          const tagZh = btn.dataset.tbZh || tagEn;
          let actBlk = moyutaiState.blocks.find((b) => b.kind === 'action' && b.enabled !== false);
          if (!actBlk) {
            actBlk = moyutaiCreateBlock({ kind: 'action', title: '中文词库积木', tagsText: tagEn, origTagsText: tagEn });
            moyutaiState.blocks.push(actBlk);
          } else {
            const cur = actBlk.tagsText.trim();
            if (!cur.toLowerCase().split(',').map((s) => s.trim()).includes(tagEn.toLowerCase())) {
              actBlk.tagsText = cur ? `${cur}, ${tagEn}` : tagEn;
            }
          }
          moyutaiState.editorMode = 'blocks';
          moyutaiSaveState();
          renderMoyutaiTab();
          if (typeof showToast === 'function') showToast(`📚 已加入：${tagZh} (${tagEn})`);
        });
      });
    };
    const tbList = pane.querySelector('#fg_m_tb_list');
    if (tbList) bindTbClicks(tbList);
    const tbQ = pane.querySelector('#fg_m_tb_q');
    if (tbQ && tbList) {
      tbQ.addEventListener('input', () => {
        moyutaiRuntime.tagBankQuery = tbQ.value;
        const bank = typeof tagZhState !== 'undefined' && tagZhState && tagZhState.bank;
        if (!bank || !bank.categories) return;
        const q = tbQ.value.trim().toLowerCase();
        const filtered = (q
          ? Object.values(bank.categories).flat().filter((it) => String(it[0]).toLowerCase().includes(q) || String(it[1] || '').toLowerCase().includes(q))
          : (bank.categories[moyutaiRuntime.tagBankCategory] || [])
        ).slice(0, 80);
        tbList.innerHTML = filtered.map((it) => `
          <button type="button" class="fg-pill clickable" data-tb-add="${moyutaiEscapeHtml(it[0])}" data-tb-zh="${moyutaiEscapeHtml(it[1] || '')}">
            <span class="fg-pill-zh">${moyutaiEscapeHtml(it[1] || it[0])}</span>
            <span class="fg-pill-en">${moyutaiEscapeHtml(it[0])}</span>
          </button>
        `).join('');
        bindTbClicks(tbList);
      });
    }

    // 右栏 - 服装库
    const bindOutfitBtns = (scope) => {
      scope.querySelectorAll('[data-pick-outfit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.pickOutfit);
          const o = Array.isArray(outfits) ? outfits[idx] : null;
          if (!o) return;
          const tags = moyutaiParseOutfitPrompt(o);
          moyutaiState.blocks.push(moyutaiCreateBlock({
            kind: 'outfit',
            title: o[0] || '服装积木',
            tagsText: tags,
            origTagsText: tags,
            targetCharIdx: moyutaiState.chars.length > 0 ? 0 : -1,
            sourceMeta: { source: o[1] || '服装库' },
          }));
          moyutaiState.editorMode = 'blocks';
          moyutaiSaveState();
          renderMoyutaiTab();
          if (typeof showToast === 'function') showToast(`👗 已加入服装积木：${o[0]}`);
        });
      });
    };
    const outfitList = pane.querySelector('#fg_m_outfit_list');
    if (outfitList) bindOutfitBtns(outfitList);
    const outfitQ = pane.querySelector('#fg_m_outfit_q');
    if (outfitQ && outfitList) {
      outfitQ.addEventListener('input', () => {
        moyutaiRuntime.outfitSearchQuery = outfitQ.value;
        const list = Array.isArray(outfits) ? outfits : [];
        const q = outfitQ.value.trim().toLowerCase();
        const hits = [];
        for (let i = 0; i < list.length && hits.length < 40; i++) {
          const o = list[i];
          if (!o) continue;
          const name = String(o[0] || '');
          const work = String(o[1] || '');
          const tags = moyutaiParseOutfitPrompt(o);
          if (!q || name.toLowerCase().includes(q) || work.toLowerCase().includes(q) || tags.toLowerCase().includes(q)) {
            hits.push({ idx: i, name, work, tags });
          }
        }
        outfitList.innerHTML = hits.length === 0
          ? `<div style="text-align:center;color:var(--nai-muted);padding:16px;">没有搜到匹配的服装</div>`
          : hits.map((h) => `
            <div class="fg-nai-sec" style="padding:7px 8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span style="font-weight:700;font-size:12px;">👗 ${moyutaiEscapeHtml(h.name)} <span style="font-size:10.5px;color:var(--nai-muted);font-weight:400;">${moyutaiEscapeHtml(h.work)}</span></span>
                <button type="button" class="fg-nb xs gold" data-pick-outfit="${h.idx}">＋拼入积木</button>
              </div>
              ${moyutaiRenderBilingualPills(h.tags, { maxShow: 10 })}
            </div>
          `).join('');
        bindOutfitBtns(outfitList);
      });
    }

    // 右栏 - 画风卡（仅本地智绘姬预设 + 本地封面 + 沙盒魔改）
    pane.querySelectorAll('[data-style-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.styleUse;
        moyutaiState.sandbox.mode = 'preset';
        moyutaiState.sandbox.presetId = name;
        moyutaiSaveState();
        renderMoyutaiTab();
        if (typeof showToast === 'function') showToast(`🎨 已临时借用画风「${name}」（不影响智绘姬）`);
      });
    });
    pane.querySelectorAll('[data-style-fork]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.styleFork;
        const y = chatu8.yusheMap && chatu8.yusheMap[name];
        if (!y) return;
        moyutaiState.sandbox.mode = 'custom';
        moyutaiState.sandbox.presetId = name;
        moyutaiState.sandbox.fixedPrompt = y.fixedPrompt;
        moyutaiState.sandbox.fixedPromptEnd = y.fixedPrompt_end;
        moyutaiState.sandbox.negativePrompt = y.negativePrompt;
        moyutaiSaveState();
        renderMoyutaiTab();
        if (typeof showToast === 'function') showToast(`✏️ 已将「${name}」拉入沙盒，可放心魔改`);
      });
    });
    pane.querySelectorAll('[data-style-delcover]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiDeleteStyleCover(btn.dataset.styleDelcover);
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_style_follow')?.addEventListener('click', () => {
      moyutaiState.sandbox.mode = 'follow';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    const sbFront = pane.querySelector('#fg_m_sb_front');
    const sbEnd = pane.querySelector('#fg_m_sb_end');
    const sbNeg = pane.querySelector('#fg_m_sb_neg');
    pane.querySelector('#fg_m_sb_apply_custom')?.addEventListener('click', () => {
      if (sbFront) moyutaiState.sandbox.fixedPrompt = sbFront.value;
      if (sbEnd) moyutaiState.sandbox.fixedPromptEnd = sbEnd.value;
      if (sbNeg) moyutaiState.sandbox.negativePrompt = sbNeg.value;
      moyutaiState.sandbox.mode = 'custom';
      moyutaiSaveState();
      renderMoyutaiTab();
      if (typeof showToast === 'function') showToast('✓ 已启用沙盒自定义画风（0 污染智绘姬）');
    });
    pane.querySelector('#fg_m_sb_save_mystyle')?.addEventListener('click', () => {
      const f = sbFront ? sbFront.value : moyutaiState.sandbox.fixedPrompt;
      const e = sbEnd ? sbEnd.value : moyutaiState.sandbox.fixedPromptEnd;
      const n = sbNeg ? sbNeg.value : moyutaiState.sandbox.negativePrompt;
      const name = topWin.prompt('另存到本机「⭐ 我的画风库」，请命名：', moyutaiState.sandbox.presetId ? `${moyutaiState.sandbox.presetId}-魔改` : '我的魔改画风');
      if (!name) return;
      moyutaiAddMyBlock({ kind: 'style', title: name, tagsText: f, fixedPromptEnd: e, negativePrompt: n });
      if (typeof showToast === 'function') showToast(`⭐ 已存入本机画风库：${name}`);
      renderMoyutaiTab();
    });

    // 右栏 - 我的魔改积木库
    pane.querySelectorAll('[data-myblk-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = moyutaiLoadMyBlocks().find((x) => x.id === btn.dataset.myblkUse);
        if (!item) return;
        if (item.kind === 'style') {
          moyutaiState.sandbox.mode = 'custom';
          moyutaiState.sandbox.presetId = item.title;
          moyutaiState.sandbox.fixedPrompt = item.tagsText || '';
          moyutaiState.sandbox.fixedPromptEnd = item.fixedPromptEnd || '';
          moyutaiState.sandbox.negativePrompt = item.negativePrompt || '';
          moyutaiSaveState();
          renderMoyutaiTab();
          if (typeof showToast === 'function') showToast(`🎨 已套用本地画风：${item.title}`);
        } else {
          moyutaiState.blocks.push(moyutaiCreateBlock({
            kind: item.kind || 'custom',
            title: item.title,
            tagsText: item.tagsText,
            origTagsText: item.tagsText,
            weight: item.weight || 1,
            charGroups: item.charGroups || null,
            origCharGroups: item.charGroups ? [...item.charGroups] : null,
          }));
          moyutaiState.editorMode = 'blocks';
          moyutaiSaveState();
          renderMoyutaiTab();
          if (typeof showToast === 'function') showToast(`⭐ 已加入积木：${item.title}`);
        }
      });
    });
    pane.querySelectorAll('[data-myblk-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiDeleteMyBlock(btn.dataset.myblkDel);
        renderMoyutaiTab();
      });
    });

    // 右栏 - 全配置自由中心
    pane.querySelectorAll('[data-cfg-view-backend]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiState.configSubBackend = btn.dataset.cfgViewBackend;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_lock_backend')?.addEventListener('click', () => {
      const vb = moyutaiState.configSubBackend || moyutaiGetEffectiveBackend(moyutaiState, chatu8);
      moyutaiState.sandbox.targetBackend = vb;
      moyutaiSaveState();
      renderMoyutaiTab();
      if (typeof showToast === 'function') showToast(`🔀 摸鱼台出图引擎已切换为 ${vb}（不影响酒馆正文）`);
    });
    pane.querySelector('#fg_m_unlock_backend')?.addEventListener('click', () => {
      moyutaiState.sandbox.targetBackend = 'follow';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelectorAll('[data-cfg-preview-prof]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.cfgPreviewProf;
        moyutaiRuntime.previewProfileKey = moyutaiRuntime.previewProfileKey === k ? '' : k;
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-cfg-import-prof]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bid = btn.dataset.cfgImportProf;
        const pname = btn.dataset.profName;
        const pObj = chatu8.backends && chatu8.backends[bid] && chatu8.backends[bid].profiles && chatu8.backends[bid].profiles[pname];
        if (!pObj) return;
        moyutaiState.sandbox = moyutaiImportChatu8ProfileIntoSandbox(moyutaiState.sandbox, bid, pname, pObj);
        moyutaiSaveState();
        renderMoyutaiTab();
        if (typeof showToast === 'function') showToast(`📥 已把智绘姬「${pname}」档位拉入摸鱼台沙盒，现可自由修改`);
      });
    });
    pane.querySelectorAll('[data-sb-field]').forEach((el) => {
      const ev = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(ev, () => {
        moyutaiState.sandbox[el.dataset.sbField] = el.value;
        moyutaiSaveState();
        if (el.tagName === 'SELECT') renderMoyutaiTab();
      });
      if (el.tagName !== 'SELECT') el.addEventListener('blur', () => renderMoyutaiTab());
    });
    pane.querySelectorAll('[data-sb-nullable]').forEach((el) => {
      el.addEventListener('input', () => {
        moyutaiState.sandbox[el.dataset.sbNullable] = el.value;
        moyutaiSaveState();
      });
      el.addEventListener('blur', () => renderMoyutaiTab());
    });
    pane.querySelector('#fg_m_sb_notrig')?.addEventListener('change', (e) => {
      moyutaiState.sandbox.disablePromptTriggers = Boolean(e.target.checked);
      moyutaiSaveState();
    });
    pane.querySelector('#fg_m_sb_reset_all')?.addEventListener('click', () => {
      const keepStyleMode = moyutaiState.sandbox.mode;
      const keepPresetId = moyutaiState.sandbox.presetId;
      const keepF = moyutaiState.sandbox.fixedPrompt;
      const keepE = moyutaiState.sandbox.fixedPromptEnd;
      const keepN = moyutaiState.sandbox.negativePrompt;
      moyutaiState.sandbox = moyutaiDefaultSandbox();
      moyutaiState.sandbox.mode = keepStyleMode;
      moyutaiState.sandbox.presetId = keepPresetId;
      moyutaiState.sandbox.fixedPrompt = keepF;
      moyutaiState.sandbox.fixedPromptEnd = keepE;
      moyutaiState.sandbox.negativePrompt = keepN;
      moyutaiSaveState();
      renderMoyutaiTab();
      if (typeof showToast === 'function') showToast('↺ 参数已全部恢复跟随智绘姬');
    });
    pane.querySelector('#fg_m_save_local_prof')?.addEventListener('click', () => {
      const name = topWin.prompt('把当前摸鱼台沙盒参数存为独立方案，请命名：', `摸鱼方案_${new Date().toLocaleTimeString().slice(0, 5)}`);
      if (!name) return;
      moyutaiSaveLocalProfile(name, moyutaiState.sandbox);
      renderMoyutaiTab();
      if (typeof showToast === 'function') showToast(`💾 已保存本地独立方案：${name}`);
    });
    pane.querySelectorAll('[data-load-local-prof]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = moyutaiLoadLocalProfiles().find((x) => x.name === btn.dataset.loadLocalProf);
        if (!found) return;
        moyutaiState.sandbox = { ...moyutaiDefaultSandbox(), ...found.sandbox };
        moyutaiSaveState();
        renderMoyutaiTab();
        if (typeof showToast === 'function') showToast(`⚡ 已加载本地方案：${found.name}`);
      });
    });
    pane.querySelectorAll('[data-del-local-prof]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiDeleteLocalProfile(btn.dataset.delLocalProf);
        renderMoyutaiTab();
      });
    });
  }
