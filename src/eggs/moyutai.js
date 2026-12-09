  // ==================== 🐟 摸鱼台最终双端 UI：1:1 NAI V5 排版逻辑 + 粉色美化 + 4合1百宝箱 + V5 自由拖放定位 (eggs/moyutai.js) ====================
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
    tagBankCategory: -1,
    tagBankTarget: 'pos',
    dictionaryStarted: false,
    dictionaryBusy: false,
    dictionaryMessage: '',
    tagBankQuery: '',
    eggCatalog: [],
    eggCatalogLoaded: false,
    syncingAll: false,
    syncProgressText: '',
    pendingCancelRestore: null,
    lightboxOpen: false,
    lightboxZoom: 1,
    previewProfileKey: '',
    expandedCharIdx: -1, // 手风琴式角色精修卡：一次只展开 1 个，18 人也不乱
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

  // ==================== 角色删除/清空后重挂积木显式绑定（避免串槽/悄悄注入全局，保留可重绑素材） ====================
  // 内部 detached 值 -2：目标角色已移除，素材保留待用户在积木下拉里重绑；-1 仍表示全局画面
  function moyutaiRebindBlocksAfterCharRemoval(removedIdx) {
    for (const blk of moyutaiState.blocks) {
      if (Number.isInteger(blk.targetCharIdx) && blk.targetCharIdx >= 0) {
        if (removedIdx === null) {
          blk.targetCharIdx = -2;
        } else if (blk.targetCharIdx === removedIdx) {
          blk.targetCharIdx = -2;
        } else if (blk.targetCharIdx > removedIdx) {
          blk.targetCharIdx -= 1;
        }
      }
      if (Array.isArray(blk.charGroups)) {
        if (removedIdx === null) {
          blk.charGroups = null;
          blk.origCharGroups = null;
        } else if (removedIdx >= 0 && removedIdx < blk.charGroups.length) {
          blk.charGroups = blk.charGroups.filter((_, gi) => gi !== removedIdx);
          if (Array.isArray(blk.origCharGroups)) blk.origCharGroups = blk.origCharGroups.filter((_, gi) => gi !== removedIdx);
        }
      }
    }
  }

  // ==================== 彩色双语词典胶囊渲染（严格仅 UI 展示，绝不发送中文） ====================
  function moyutaiRenderBilingualPills(rawText, opts) {
    const o = opts || {};
    const text = String(rawText || '').trim();
    if (!text) return `<span style="color:var(--nai-muted);font-size:11px;">${moyutaiEscapeHtml(o.emptyText || '（空）')}</span>`;
    const tokens = typeof tagZhSplitTokens === 'function'
      ? tagZhSplitTokens(text)
      : text.split(',').map((t) => ({ inner: t.trim(), weight: 1 })).filter((t) => t.inner);
    const maxShow = o.maxShow || 50;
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
        : `<span class="fg-pill-en" style="color:var(--nai-text);font-size:11px;">${moyutaiEscapeHtml(en)}</span>`;
      return `<span class="fg-pill${extraClass}${o.clickable ? ' clickable' : ''}" title="${moyutaiEscapeHtml(zh ? `${zh} (${en})` : en)}">${wBadge}${labelHtml}${delBtn}</span>`;
    }).join('');
    const moreHtml = tokens.length > maxShow ? `<span class="fg-pill${extraClass}">+${tokens.length - maxShow} 条</span>` : '';
    return `<div class="fg-pills-wrap">${html}${moreHtml}</div>`;
  }

  // ==================== 云端彩蛋与词典目录加载 ====================
  async function moyutaiLoadEggCatalog(force) {
    if (moyutaiRuntime.eggCatalogLoaded && !force) return moyutaiRuntime.eggCatalog;
    const list = [];
    try {
      const manifests = await eggIdbGetAllManifests();
      for (const mf of manifests.values()) {
        for (let i = 0; i < (mf.shards || []).length; i++) {
          const rows = await eggIdbGetShard(mf.packId, i);
          for (const row of rows) {
            if (eggIsValidEntryRow(row)) list.push(eggRowToObj(mf, row));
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
    const legacyParts = String(eggObj.prompt || '').split(/\s*\|\|\s*/);
    const mainText = String(eggObj.tags || legacyParts[0] || '').trim();
    const slots = Array.isArray(eggObj.charSlots) ? eggObj.charSlots : legacyParts.slice(1);
    const charGroups = slots.length ? slots.map((text) => String(text || '').trim()) : null;
    if (!mainText && !charGroups?.some(Boolean)) return null;
    const kind = String(eggObj.packId || '').replace(/^codex_/, '') === 'composition_style' ? 'comp' : 'scene';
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
        negative: String(eggObj.negative || '').trim(),
      },
    };
  }

  function moyutaiReceiveEggEntry(eggObj) {
    const spec = moyutaiParseEggToBlockSpec(eggObj);
    if (!spec) return;
    moyutaiState.blocks.push(moyutaiCreateBlock(spec));
    moyutaiState.studioPage = 'pos';
    moyutaiState.editorMode = 'blocks';
    moyutaiState.pickerTab = '';
    moyutaiSaveState();
    try {
      const tabBtn = topDoc.querySelector(`#${MODAL_ID} .fg-tab[data-tab="moyutai"]`);
      if (tabBtn) tabBtn.click();
      else renderMoyutaiTab();
    } catch {
      renderMoyutaiTab();
    }
    if (typeof showToast === 'function') showToast(`✨ 已挂入彩蛋积木：${spec.title}`);
  }

  function moyutaiLoadDictionaries(forceRefresh) {
    return Promise.all([tagZhEnsureLoaded(forceRefresh), tagBankEnsureLoaded(forceRefresh)]);
  }

  function moyutaiDictionarySummary() {
    const dict = tagZhGetStatus();
    const bank = tagBankGetStatus();
    const dictionary = dict.ready ? dict.count.toLocaleString() + ' 条中英释义' : '中英词典待同步';
    const categories = bank.ready ? bank.count.toLocaleString() + ' 条分类标签' : '分类标签库待同步';
    return dictionary + ' · ' + categories;
  }

  function moyutaiDictionaryErrors() {
    const dictError = tagZhGetStatus().error;
    const bankError = tagBankGetStatus().error;
    return [dictError && '中英词典：' + dictError, bankError && '分类标签库：' + bankError].filter(Boolean).join('；');
  }

  function moyutaiRefreshDictionaryUi() {
    const pane = topDoc.getElementById('fg_pane_moyutai');
    if (!pane) return;
    const busy = moyutaiRuntime.dictionaryBusy || moyutaiRuntime.syncingAll;
    const button = pane.querySelector('#fg_m_dictionary');
    if (button) button.title = moyutaiDictionarySummary();
    const status = pane.querySelector('#fg_m_dict_status');
    if (status) status.textContent = moyutaiRuntime.dictionaryMessage || moyutaiDictionarySummary();
    const error = pane.querySelector('#fg_m_dict_error');
    if (error) error.textContent = busy ? '' : moyutaiDictionaryErrors();
    const cats = pane.querySelector('#fg_m_tb_cats');
    if (cats) cats.innerHTML = moyutaiRenderDictionaryCategories();
    const results = pane.querySelector('#fg_m_tb_list');
    if (results) results.innerHTML = moyutaiRenderDictionaryResults();
    for (const el of pane.querySelectorAll('#fg_m_sync_dict_only, #fg_m_import_dict_btn, #fg_m_sync_all')) {
      el.disabled = busy;
    }
    moyutaiRefreshInputPreviews();
  }

  async function moyutaiSyncDictionaryOnly() {
    if (moyutaiRuntime.dictionaryBusy || moyutaiRuntime.syncingAll) return;
    moyutaiRuntime.dictionaryBusy = true;
    moyutaiRuntime.dictionaryMessage = '正在从云端同步词典和分类标签库…';
    moyutaiRefreshDictionaryUi();
    try {
      await moyutaiLoadDictionaries(true);
    } finally {
      moyutaiRuntime.dictionaryBusy = false;
      moyutaiRuntime.dictionaryMessage = '';
      moyutaiRefreshDictionaryUi();
    }
  }

  async function moyutaiImportDictionaryFiles(files) {
    if (!files.length || moyutaiRuntime.dictionaryBusy || moyutaiRuntime.syncingAll) return;
    moyutaiRuntime.dictionaryBusy = true;
    moyutaiRuntime.dictionaryMessage = '正在导入词库…';
    moyutaiRefreshDictionaryUi();
    const messages = [];
    let failed = false;
    try {
      for (const file of files) {
        try {
          const result = await tagZhImportFile(file);
          messages.push('已导入' + result.label + ' ' + result.count.toLocaleString() + ' 条'
            + (result.saved ? '' : '（仅当前页面可用，浏览器未保存）'));
        } catch (err) {
          failed = true;
          messages.push(file.name + ' 导入失败：' + (err.message || err));
        }
      }
    } finally {
      moyutaiRuntime.dictionaryBusy = false;
      moyutaiRuntime.dictionaryMessage = messages.join('；');
      moyutaiRefreshDictionaryUi();
      if (messages.length) showToast(moyutaiRuntime.dictionaryMessage, failed);
    }
  }

  async function moyutaiSyncAllCloudPacksAndDict() {
    if (moyutaiRuntime.syncingAll || moyutaiRuntime.dictionaryBusy) return;
    moyutaiRuntime.syncingAll = true;
    moyutaiRuntime.syncProgressText = '正在同步词典和分类标签库…';
    moyutaiRuntime.dictionaryMessage = '';
    renderMoyutaiTab();
    try {
      await moyutaiLoadDictionaries(true);
      const packs = await eggFetchCloudIndex();
      if (!packs.length) throw new Error('云端索引没有可用彩蛋包');
      const local = await eggIdbGetAllManifests();
      const failed = [];
      for (const pack of packs) {
        if (pack.version && local.get(pack.packId)?.version === pack.version) continue;
        moyutaiRuntime.syncProgressText = '同步彩蛋 · ' + pack.name;
        const progress = topDoc.getElementById('fg_m_sync_progress');
        if (progress) progress.textContent = moyutaiRuntime.syncProgressText;
        try {
          await eggImportFromCloudUrl(pack.manifestUrl);
        } catch (err) {
          failed.push(pack.name + '：' + (err.message || err));
        }
      }
      await moyutaiLoadEggCatalog(true);
      const warnings = [moyutaiDictionaryErrors(), ...failed].filter(Boolean);
      showToast(warnings.length ? warnings.join('；') : '词典已就绪 · 彩蛋 ' + moyutaiRuntime.eggCatalog.length.toLocaleString() + ' 条', warnings.length > 0);
    } catch (err) {
      showToast('同步失败：' + (err.message || err), true);
    } finally {
      moyutaiRuntime.syncingAll = false;
      moyutaiRuntime.syncProgressText = '';
      renderMoyutaiTab();
    }
  }

  // ==================== 角色补水 & 动态上限添加（V5 = 18 人 / V4.5 = 6 人） ====================
  async function moyutaiHydrateCharContent(charObj) {
    if (!charObj || charObj._rawContent) return charObj;
    try {
      if (Number.isInteger(charObj.idx) && charObj.idx >= 0) {
        const raw = (await fetchCharContentsByIndices([charObj.idx])).get(charObj.idx);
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
    const checkSlot = () => {
      const limit = moyutaiGetMaxChars(moyutaiState, moyutaiInspectChatu8());
      if (moyutaiState.chars.length >= limit) {
        showToast('当前模型最多支持 ' + limit + ' 个分角色槽位', true);
        return false;
      }
      if (moyutaiState.chars.some((c) => c.idx === idx)) {
        showToast('该角色已在槽位中');
        return false;
      }
      return true;
    };
    const rec = records[idx];
    if (!rec || !checkSlot()) return;
    const raw = (await fetchCharContentsByIndices([idx])).get(idx) || '';
    if (!checkSlot()) return;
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
    moyutaiState.activeScope = moyutaiState.chars.length - 1;
    moyutaiState.activeDragChar = moyutaiState.activeScope;
    moyutaiSaveState();
    renderMoyutaiTab();
    showToast('已添加角色 · ' + rec[0]);
  }

  async function moyutaiLoadOutfitTags(idx, outfit) {
    const content = (await fetchOutfitContentsByIndices([idx])).get(idx) || '';
    return eggExtractCleanAtlasOutfitTags(content, outfit) || moyutaiParseOutfitPrompt(outfit);
  }

  // 一键随机摸鱼：随机选 1 位角色（优先绿灯）+ 1 张彩蛋 + 1 套服装
  async function moyutaiLuckyRoll() {
    const activeIds = typeof currentActive !== 'undefined' && currentActive instanceof Set ? Array.from(currentActive) : [];
    const recs = Array.isArray(records) ? records : [];
    if (moyutaiState.chars.length === 0) {
      const pickIdx = activeIds.length
        ? activeIds[Math.floor(Math.random() * activeIds.length)]
        : (recs.length ? Math.floor(Math.random() * recs.length) : -1);
      if (pickIdx >= 0) await moyutaiAddCharacterByIdx(pickIdx);
    }
    const eggPool = moyutaiFilterEggs();
    if (eggPool.length) {
      const pickedEgg = eggPool[Math.floor(Math.random() * eggPool.length)];
      const spec = moyutaiParseEggToBlockSpec(pickedEgg);
      if (spec) {
        moyutaiState.blocks = moyutaiState.blocks.filter((b) => b.kind !== 'scene');
        moyutaiState.blocks.unshift(moyutaiCreateBlock(spec));
      }
    }
    const outfitList = Array.isArray(outfits) ? outfits : [];
    if (outfitList.length) {
      const idx = Math.floor(Math.random() * outfitList.length);
      const o = outfitList[idx];
      const tags = await moyutaiLoadOutfitTags(idx, o);
      if (tags) {
        moyutaiState.blocks = moyutaiState.blocks.filter((b) => b.kind !== 'outfit');
        moyutaiState.blocks.push(moyutaiCreateBlock({
          kind: 'outfit',
          title: o[0] || '随机服装',
          tagsText: tags,
          origTagsText: tags,
          targetCharIdx: moyutaiState.chars.length > 0 ? 0 : -1,
          sourceMeta: { source: o[1] || '服装库' },
        }));
      }
    }
    moyutaiState.pickerTab = '';
    moyutaiSaveState();
    renderMoyutaiTab();
    if (typeof showToast === 'function') showToast('🎲 已随机为你拼好一套「角色 + 彩蛋 + 服装」，直接点生成即可！');
  }

  // ==================== 直连智绘姬生图（0 LLM + 不覆写分辨率 + 跨引擎 100% 原子恢复） ====================
  async function moyutaiTriggerGenerate() {
    if (moyutaiRuntime.generating) return;
    moyutaiRuntime.generating = true;
    moyutaiRuntime.genError = '';
    let finished = false;
    let timer;
    let eventSource;
    let onResponse;
    let transaction;
    const cleanup = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (onResponse) {
        try { eventSource.removeListener('generate-image-response', onResponse); } catch {}
      }
      topWin.removeEventListener('beforeunload', cleanup);
      transaction?.restore();
      moyutaiRuntime.pendingCancelRestore = null;
      moyutaiRuntime.generating = false;
      moyutaiRuntime.genStageText = '';
    };
    const fail = (message) => {
      if (finished) return;
      cleanup();
      moyutaiRuntime.genError = message;
      renderMoyutaiTab();
    };
    moyutaiRuntime.pendingCancelRestore = cleanup;
    try {
      const chatu8 = moyutaiInspectChatu8();
      eventSource = chatu8.ctx?.eventSource;
      if (!chatu8.available || typeof eventSource?.on !== 'function' || typeof eventSource.emit !== 'function') {
        fail('未检测到智绘姬生图服务。请先启用智绘姬，再点生成。');
        return;
      }
      const effBackend = moyutaiGetEffectiveBackend(moyutaiState, chatu8);
      const backend = chatu8.backends?.[effBackend];
      if (backend && !backend.ready) {
        fail('请先在智绘姬填写 ' + backend.label + ' 的连接信息。');
        return;
      }
      for (const char of moyutaiState.chars.filter((c) => c.enabled !== false)) {
        await moyutaiHydrateCharContent(char);
        if (finished) return;
      }
      const inspector = moyutaiBuildInspectorPayload(moyutaiState, chatu8);
      const { maxChars, sendCharCount, overLimit } = inspector.charLimit;
      if (overLimit) {
        fail('当前模型支持 ' + maxChars + ' 个分角色槽，现有 ' + sendCharCount + ' 个。请关闭多出的角色，或切回 NAI V5 再生成。');
        return;
      }
      if (!inspector.rawBlocksPrompt && !inspector.segments.styleFront && !inspector.segments.styleEnd) {
        fail('请在「正面」添加画面提示词，或从「素材」选一张彩蛋再生成。');
        return;
      }

      const reqId = 'fg_moyutai_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      moyutaiRuntime.genStageText = '正在通过智绘姬 ' + (backend?.label || effBackend) + ' 生图…';
      moyutaiState.pickerTab = '';
      if (topWin.innerWidth < 900) moyutaiState.studioPage = 'canvas';
      moyutaiSaveState();
      renderMoyutaiTab();
      const stateSnapshot = JSON.parse(JSON.stringify(moyutaiStripRawForStorage(moyutaiState)));
      transaction = moyutaiApplyChatu8SandboxOverrides(chatu8.conf, stateSnapshot.sandbox, effBackend);
      onResponse = (resp) => {
        if (finished || !resp || String(resp.id) !== reqId) return;
        if (!resp.success || !resp.imageData) {
          fail('生图失败 · ' + (resp.error || '智绘姬未返回图片'));
          return;
        }
        cleanup();
        const entry = {
          id: reqId,
          imageData: resp.imageData,
          prompt: inspector.rawBlocksPrompt,
          fullFinalPrompt: inspector.fullFinalPrompt,
          fullFinalNegative: inspector.fullFinalNegative,
          negative: inspector.rawUserNegative,
          backend: effBackend,
          styleName: inspector.style.presetName || '默认',
          aspectLabel: '智绘姬画风尺寸',
          seedHint: (effBackend === 'novelai' ? stateSnapshot.sandbox.naiSeed : stateSnapshot.sandbox.comfySeed) || '-1',
          ts: Date.now(),
          stateSnapshot,
        };
        moyutaiRuntime.history.unshift(entry);
        if (moyutaiRuntime.history.length > 20) moyutaiRuntime.history.length = 20;
        moyutaiRuntime.activeHistoryId = entry.id;
        showToast('摸鱼台出图完成，点击图片可放大');
        renderMoyutaiTab();
      };
      eventSource.on('generate-image-response', onResponse);
      topWin.addEventListener('beforeunload', cleanup);
      timer = setTimeout(() => fail('等待出图超过 180 秒，已恢复智绘姬原配置。'), 180000);
      const payload = { id: reqId, prompt: inspector.rawBlocksPrompt };
      if (inspector.rawUserNegative) payload.negative_prompt = inspector.rawUserNegative;
      await eventSource.emit('generate-image-request', payload);
    } catch (err) {
      fail('发送生图请求失败 · ' + (err.message || err));
    }
  }

  function cleanupMoyutai() {
    if (typeof moyutaiRuntime.pendingCancelRestore === 'function') {
      try { moyutaiRuntime.pendingCancelRestore(); } catch {}
    }
    const lb = topDoc.getElementById('fg_moyutai_lightbox');
    if (lb) lb.remove();
  }

  // ==================== 全屏无边框缩放灯箱 ====================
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
    if (!moyutaiRuntime.lightboxOpen) { if (lb) lb.remove(); return; }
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
        <span style="color:#fff;font-size:12px;">${curIdx + 1} / ${hist.length} · ${moyutaiEscapeHtml(active.backend)}</span>
        <button class="fg-nb" type="button" id="fg_lb_next" ${curIdx <= 0 ? 'disabled' : ''}>下一张 ▶</button>
        <button class="fg-nb" type="button" id="fg_lb_zout">－</button>
        <button class="fg-nb" type="button" id="fg_lb_zreset">${zoomPct}%</button>
        <button class="fg-nb" type="button" id="fg_lb_zin">＋</button>
        <button class="fg-nb" type="button" id="fg_lb_cover">🎨 设为画风封面</button>
        <a class="fg-nb gold" href="${active.imageData}" download="moyutai_${active.ts}.png" style="text-decoration:none;">💾 下载原图</a>
        <button class="fg-nb danger" type="button" id="fg_lb_close">✕ 关闭</button>
      </div>
    `;
    lb.querySelector('#fg_lb_stage')?.addEventListener('click', (e) => { if (e.target && e.target.id === 'fg_lb_stage') moyutaiCloseLightbox(); });
    lb.querySelector('#fg_lb_stage')?.addEventListener('wheel', (e) => {
      e.preventDefault();
      moyutaiRuntime.lightboxZoom = Math.min(4, Math.max(0.4, Math.round((moyutaiRuntime.lightboxZoom + (e.deltaY < 0 ? 0.2 : -0.2)) * 10) / 10));
      moyutaiRenderLightbox();
    }, { passive: false });
    lb.querySelector('#fg_lb_close')?.addEventListener('click', moyutaiCloseLightbox);
    lb.querySelector('#fg_lb_zin')?.addEventListener('click', () => { moyutaiRuntime.lightboxZoom = Math.min(4, Math.round((moyutaiRuntime.lightboxZoom + 0.25) * 100) / 100); moyutaiRenderLightbox(); });
    lb.querySelector('#fg_lb_zout')?.addEventListener('click', () => { moyutaiRuntime.lightboxZoom = Math.max(0.4, Math.round((moyutaiRuntime.lightboxZoom - 0.25) * 100) / 100); moyutaiRenderLightbox(); });
    lb.querySelector('#fg_lb_zreset')?.addEventListener('click', () => { moyutaiRuntime.lightboxZoom = 1; moyutaiRenderLightbox(); });
    lb.querySelector('#fg_lb_prev')?.addEventListener('click', () => { if (curIdx < hist.length - 1) { moyutaiRuntime.activeHistoryId = hist[curIdx + 1].id; moyutaiRuntime.lightboxZoom = 1; moyutaiRenderLightbox(); renderMoyutaiTab(); } });
    lb.querySelector('#fg_lb_next')?.addEventListener('click', () => { if (curIdx > 0) { moyutaiRuntime.activeHistoryId = hist[curIdx - 1].id; moyutaiRuntime.lightboxZoom = 1; moyutaiRenderLightbox(); renderMoyutaiTab(); } });
    lb.querySelector('#fg_lb_cover')?.addEventListener('click', async () => {
      const thumb = await moyutaiCompressImageToThumb(active.imageData, 260);
      if (thumb) {
        moyutaiSaveStyleCover(active.styleName || '默认', thumb);
        if (typeof showToast === 'function') showToast(`🎨 已设为「${active.styleName || '默认'}」本机封面`);
        renderMoyutaiTab();
      }
    });
  }

  // ==================== 中英文词典自动补全 ====================
  function moyutaiBindAutocomplete(inputEl, menuEl) {
    if (!inputEl || !menuEl) return;
    let timer;
    const hide = () => {
      clearTimeout(timer);
      menuEl.classList.remove('open');
      menuEl.innerHTML = '';
    };
    const getSegment = () => {
      const value = inputEl.value;
      const cursor = inputEl.selectionStart ?? value.length;
      const before = value.slice(0, cursor);
      const from = Math.max(before.lastIndexOf(','), before.lastIndexOf('，'), before.lastIndexOf('\n')) + 1;
      const next = value.slice(cursor).search(/[,，\n]/);
      return { value, from, to: next < 0 ? value.length : cursor + next };
    };
    const update = () => {
      const { value, from, to } = getSegment();
      const hits = moyutaiSearchAutocomplete(value.slice(from, to).trim(), 14);
      if (!hits.length) { hide(); return; }
      menuEl.innerHTML = hits.map((h) =>
        '<button type="button" class="fg-ac-item" data-ac-tag="' + moyutaiEscapeHtml(h.en) + '">' +
        '<span class="fg-ac-zh">' + moyutaiEscapeHtml(h.zh || h.en) + '</span> ' +
        '<span class="fg-ac-en">' + moyutaiEscapeHtml(h.en) + '</span></button>'
      ).join('');
      menuEl.classList.add('open');
    };
    const select = (button) => {
      const { value, from, to } = getSegment();
      const space = from && value[from - 1] !== '\n' ? ' ' : '';
      const comma = to === value.length ? ', ' : '';
      inputEl.focus({ preventScroll: true });
      inputEl.setRangeText(space + button.dataset.acTag + comma, from, to, 'end');
      inputEl.dispatchEvent(new topWin.Event('input', { bubbles: true }));
      hide();
    };
    menuEl.addEventListener('pointerdown', (event) => {
      if (event.target.closest('[data-ac-tag]')) event.preventDefault();
    });
    menuEl.addEventListener('click', (event) => {
      const button = event.target.closest('[data-ac-tag]');
      if (button) select(button);
    });
    menuEl.addEventListener('focusout', (event) => {
      if (!menuEl.contains(event.relatedTarget) && event.relatedTarget !== inputEl) hide();
    });
    inputEl.addEventListener('input', (event) => {
      clearTimeout(timer);
      if (!event.isComposing) timer = setTimeout(update, 90);
    });
    inputEl.addEventListener('compositionend', () => {
      clearTimeout(timer);
      timer = setTimeout(update, 90);
    });
    inputEl.addEventListener('blur', (event) => {
      if (!menuEl.contains(event.relatedTarget)) hide();
    });
    inputEl.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      const first = menuEl.querySelector('[data-ac-tag]');
      if (event.key === 'Escape') hide();
      if (!first || !['ArrowDown', 'Enter'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'Enter') select(first);
      else first.focus();
    });
  }

  // ==================== 5 大专属分页渲染（正面 / 负面 / 角色 / 素材 / 配置） ====================
  function moyutaiRenderBlocksSection(list, titleText, addBtnId, addBtnLabel) {
    if (!list.length) {
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:6px;border-top:1px dashed var(--nai-border);">
          <span style="font-size:11px;color:var(--nai-muted);">${titleText}（暂无）</span>
          <button type="button" class="fg-nb xs" id="${addBtnId}">${addBtnLabel}</button>
        </div>
      `;
    }
    return `
      <div style="padding-top:6px;border-top:1px dashed var(--nai-border);display:flex;flex-direction:column;gap:6px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          <span style="font-size:11px;color:var(--nai-muted);font-weight:700;">${titleText}（${list.length} 块 · 点块改词或拆入大框）</span>
          <button type="button" class="fg-nb xs" id="${addBtnId}">${addBtnLabel}</button>
        </div>
        <div class="fg-blk-list">
          ${list.map((blk) => {
            const bi = moyutaiState.blocks.findIndex((x) => x.id === blk.id);
            const kMeta = MOYUTAI_BLOCK_KINDS[blk.kind] || MOYUTAI_BLOCK_KINDS.custom;
            const wDisp = `${Math.round(blk.weight * 100) / 100}x`;
            const charTargetOpts = [
              `<option value="-1" ${blk.targetCharIdx === -1 ? 'selected' : ''}>全局画面</option>`,
              ...(blk.targetCharIdx === -2 ? [`<option value="-2" selected>已移除角色（请重绑）</option>`] : []),
              ...moyutaiState.chars.map((c, ci) => `<option value="${ci}" ${blk.targetCharIdx === ci ? 'selected' : ''}>→ 角色${ci + 1} ${moyutaiEscapeHtml(c.name)}</option>`),
            ].join('');
            return `
              <div class="fg-blk${blk.enabled === false ? ' disabled' : ''}" style="--blk-accent:${kMeta.color};">
                <div class="fg-blk-hd">
                  <div class="fg-blk-title-wrap">
                    <button type="button" class="fg-nb xs ${blk.enabled !== false ? 'active' : ''}" data-blk-toggle="${blk.id}" title="开关此积木">${blk.enabled !== false ? '👁️' : '🚫'}</button>
                    <span class="fg-blk-title" data-blk-edit="${blk.id}" style="cursor:pointer;" title="点击展开修改原提示词">${kMeta.icon} ${moyutaiEscapeHtml(blk.title)}</span>
                    ${Math.abs(blk.weight - 1) > 0.01 ? `<span class="fg-blk-mod-tag">${wDisp}</span>` : ''}
                    ${blk.isModified ? '<span class="fg-blk-mod-tag">已魔改</span>' : ''}
                  </div>
                  <div class="fg-blk-ops">
                    <button type="button" class="fg-nb xs" data-blk-unpack="${blk.id}" title="把这块积木的原英文拆入上方大框自由混改">⬆拆入框</button>
                    <button type="button" class="fg-nb xs ${blk.editingText ? 'active' : ''}" data-blk-edit="${blk.id}">${blk.editingText ? '收起' : '✏️改词'}</button>
                    <button type="button" class="fg-nb xs danger" data-blk-del="${blk.id}">×</button>
                  </div>
                </div>
                ${blk.editingText ? `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap;padding:4px 6px;background:var(--nai-surface);border-radius:6px;border:1px solid var(--nai-border);">
                    <div style="display:flex;align-items:center;gap:3px;">
                      <span style="font-size:10.5px;color:var(--nai-muted);">权重</span>
                      <button type="button" class="fg-nb xs" data-blk-wdown="${blk.id}">−</button>
                      <span class="fg-blk-w-pill">${wDisp}</span>
                      <button type="button" class="fg-nb xs" data-blk-wup="${blk.id}">＋</button>
                    </div>
                    ${blk.kind !== 'negative' && moyutaiState.chars.length > 0 ? `<select class="fg-nai-sel" style="width:auto;padding:2px 6px;font-size:11px;" data-blk-target="${blk.id}">${charTargetOpts}</select>` : ''}
                    <div style="display:flex;gap:3px;">
                      ${blk.isModified ? `<button type="button" class="fg-nb xs" data-blk-reset="${blk.id}">↺原版</button>` : ''}
                      <button type="button" class="fg-nb xs" data-blk-save="${blk.id}">⭐存我的</button>
                      <button type="button" class="fg-nb xs" data-blk-up="${blk.id}" ${bi <= 0 ? 'disabled' : ''}>↑</button>
                      <button type="button" class="fg-nb xs" data-blk-dn="${blk.id}" ${bi === moyutaiState.blocks.length - 1 ? 'disabled' : ''}>↓</button>
                    </div>
                  </div>
                  <div class="fg-ac-wrap">
                    <textarea class="fg-nai-ta" rows="3" data-blk-ta="${blk.id}">${moyutaiEscapeHtml(blk.tagsText)}</textarea>
                    <div class="fg-ac-menu" data-blk-ac="${blk.id}"></div>
                  </div>
                  <div data-live-pills="blk" data-blk-id="${blk.id}">${moyutaiRenderBilingualPills(blk.tagsText, { variant: blk.kind === 'negative' ? 'neg' : '', maxShow: 24 })}</div>
                ` : moyutaiRenderBilingualPills(blk.tagsText, { variant: blk.kind === 'negative' ? 'neg' : '', removableAttr: `data-blk-deltok="${blk.id}" data-tok-idx`, maxShow: 18 })}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function moyutaiGetPositiveText() {
    return moyutaiState.editorMode === 'raw' ? moyutaiState.manualPromptOverride : moyutaiState.customExtraPrompt;
  }

  function moyutaiSetPositiveText(value) {
    if (moyutaiState.editorMode === 'raw') moyutaiState.manualPromptOverride = value;
    else moyutaiState.customExtraPrompt = value;
  }

  function moyutaiRenderMainControls(chatu8, inspector) {
    const style = inspector.style;
    const sb = moyutaiState.sandbox;
    const activePage = moyutaiState.studioPage === 'canvas' ? 'pos' : (moyutaiState.studioPage || 'pos');

    // ========== 页 1：✨ 正面专属页 ==========
    if (activePage === 'pos') {
      const yNames = chatu8.yusheNames || [];
      const curSelVal = sb.mode === 'custom'
        ? '__custom__'
        : sb.mode === 'preset' && sb.presetId
          ? `preset:${sb.presetId}`
          : '__follow__';
      const curFrontVal = sb.mode === 'custom' ? sb.fixedPrompt : style.fixedPrompt;
      const curEndVal = sb.mode === 'custom' ? sb.fixedPromptEnd : style.fixedPromptEnd;
      const curNegVal = sb.mode === 'custom' ? sb.negativePrompt : style.negativePrompt;
      const posBlocks = moyutaiState.blocks.filter((b) => b.kind !== 'negative');

      const styleThreeBoxesHtml = moyutaiState.styleBoxOpen ? `
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px;padding-top:6px;border-top:1px dashed var(--nai-border);">
          <div class="fg-cfg-field">
            <label>前置画风串（Fixed Prompt · 可整串粘贴）</label>
            <textarea class="fg-nai-ta" rows="3" id="fg_m_l_style_front" placeholder="像智绘姬一样整串粘贴前置画风...">${moyutaiEscapeHtml(curFrontVal)}</textarea>
            ${moyutaiState.styleShowZh && curFrontVal ? moyutaiRenderBilingualPills(curFrontVal, { variant: 'style', maxShow: 24 }) : ''}
          </div>
          <div class="fg-cfg-field">
            <label>后置画质串（Fixed Prompt End）</label>
            <textarea class="fg-nai-ta" rows="2" id="fg_m_l_style_end">${moyutaiEscapeHtml(curEndVal)}</textarea>
          </div>
          <div class="fg-cfg-field">
            <label>画风默认负面（Negative Prompt）</label>
            <textarea class="fg-nai-ta" rows="2" id="fg_m_l_style_neg">${moyutaiEscapeHtml(curNegVal)}</textarea>
            ${moyutaiState.styleShowZh && curNegVal ? moyutaiRenderBilingualPills(curNegVal, { variant: 'neg', maxShow: 20 }) : ''}
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap;">
            <div style="display:flex;gap:4px;flex-wrap:wrap;">
              <button type="button" class="fg-nb xs gold" id="fg_m_l_style_apply">✓ 应用沙盒画风</button>
              <button type="button" class="fg-nb xs" id="fg_m_l_style_save">⭐ 存本机画风</button>
              ${sb.mode !== 'follow' ? `<button type="button" class="fg-nb xs" id="fg_m_l_style_follow">↺ 跟随智绘姬</button>` : ''}
            </div>
            <label style="display:inline-flex;align-items:center;gap:4px;font-size:10.5px;color:var(--nai-muted);cursor:pointer;">
              <input type="checkbox" id="fg_m_style_show_zh" ${moyutaiState.styleShowZh ? 'checked' : ''} /> 词典对照
            </label>
          </div>
        </div>
      ` : '';

      return `
        <div class="fg-nai-sec">
          <div class="fg-nai-sec-hd">
            <span class="fg-nai-sec-title">🎨 画风预设（沿用智绘姬分辨率）</span>
            <div style="display:flex;gap:4px;">
              <button type="button" class="fg-nb xs ${moyutaiState.styleBoxOpen ? 'active' : ''}" id="fg_m_toggle_style_box">${moyutaiState.styleBoxOpen ? '▲ 收起三框' : '▼ 三框编辑'}</button>
              <button type="button" class="fg-nb xs" data-goto-asset="styles">封面库</button>
            </div>
          </div>
          <select class="fg-nai-sel" id="fg_m_style_preset_sel" style="padding:5px 8px;font-size:12px;">
            <option value="__follow__" ${curSelVal === '__follow__' ? 'selected' : ''}>跟随智绘姬当前 (${moyutaiEscapeHtml(chatu8.activeYusheId || '默认')})</option>
            ${yNames.map((n) => `<option value="preset:${moyutaiEscapeHtml(n)}" ${curSelVal === `preset:${n}` ? 'selected' : ''}>借用智绘姬：${moyutaiEscapeHtml(n)}</option>`).join('')}
            <option value="__custom__" ${curSelVal === '__custom__' ? 'selected' : ''}>✏️ 摸鱼台沙盒自定义三框（0 污染）</option>
          </select>
          ${styleThreeBoxesHtml}
        </div>

        <div class="fg-nai-sec" style="flex:1 1 auto;">
          <div class="fg-nai-sec-hd">
            <span class="fg-nai-sec-title">✨ 正面提示词（全局画面 Base Prompt）</span>
            <div style="display:flex;gap:4px;">
              <button type="button" class="fg-nb xs gold" id="fg_m_lucky_roll">🎲 随机摸鱼</button>
              <button type="button" class="fg-nb xs" data-open-dictionary="pos">📖 正面查词</button>
              <button type="button" class="fg-nb xs" data-studio-page="assets">📦 加素材</button>
            </div>
          </div>
          <div class="fg-ac-wrap">
            <textarea class="fg-nai-ta fg-prompt-hero" id="fg_m_pos_ta" rows="6" style="min-height:142px;" placeholder="直接打英文，或输入中文（如 微笑 / 教室 / 白丝 / 夕阳）自动弹出英文补全；不想手写也可以点右上角「🎲 随机摸鱼」或切到「📦 素材 / 👥 角色」页一键点选...">${moyutaiEscapeHtml(moyutaiGetPositiveText())}</textarea>
            <div class="fg-ac-menu" id="fg_m_pos_ac"></div>
          </div>
          ${moyutaiState.editorMode === 'raw' ? `<button type="button" class="fg-nb xs" id="fg_m_exit_legacy_prompt">旧版整稿覆盖已开启 · 切回积木拼接</button>` : ''}
          <div data-live-pills="pos">${moyutaiRenderBilingualPills(moyutaiGetPositiveText(), { maxShow: 36 })}</div>
          <div style="display:flex;flex-direction:column;gap:4px;">
            <span style="font-size:10.5px;color:var(--nai-muted);font-weight:700;">氛围快捷标签（点击开关）：</span>
            <div class="fg-pills-wrap">
              ${MOYUTAI_QUICK_MOODS.map((m) => `
                <button type="button" class="fg-nb xs ${moyutaiState.selectedMoods.includes(m.id) ? 'active' : ''}" data-mood-id="${m.id}">${moyutaiEscapeHtml(m.zh)}</button>
              `).join('')}
            </div>
          </div>
          ${moyutaiRenderBlocksSection(posBlocks, '🧱 已挂载正面积木', 'fg_m_add_blk', '＋空白积木')}
        </div>
      `;
    }

    // ========== 页 2：🚫 负面专属页 ==========
    if (activePage === 'neg') {
      const negBlocks = moyutaiState.blocks.filter((b) => b.kind === 'negative');
      return `
        <div class="fg-nai-sec">
          <div class="fg-nai-sec-hd">
            <span class="fg-nai-sec-title">🛡️ 已自动继承的画风 / 引擎默认负面</span>
            <button type="button" class="fg-nb xs" data-studio-page="config">⚙️ 调 UCP</button>
          </div>
          <div style="font-size:11px;color:var(--nai-muted);">
            当前画风：<b>${moyutaiEscapeHtml(style.presetName || '默认')}</b>
            ${style.autoNegativeText ? ` · 官网/引擎预设：<b>${moyutaiEscapeHtml(style.autoNegativeText)}</b>` : ''}
          </div>
          ${style.negativePrompt
            ? moyutaiRenderBilingualPills(style.negativePrompt, { variant: 'neg', maxShow: 32 })
            : `<div style="font-size:11px;color:var(--nai-muted);">（当前画风未设置默认负面串）</div>`}
        </div>

        <div class="fg-nai-sec" style="flex:1 1 auto;">
          <div class="fg-nai-sec-hd">
            <span class="fg-nai-sec-title">🚫 额外全局负面（Undesired Content）</span>
            <div style="display:flex;gap:5px;">
              <button type="button" class="fg-nb xs" data-open-dictionary="neg">📖 负面查词</button>
              <button type="button" class="fg-nb xs danger" id="fg_m_clear_neg">清空</button>
            </div>
          </div>
          <div class="fg-ac-wrap">
            <textarea class="fg-nai-ta fg-prompt-hero" id="fg_m_neg_ta" rows="6" style="min-height:150px;border-color:rgba(225,29,72,.35);" placeholder="输入不想出现在画面中的内容（如 nsfw, glasses, multiple girls, bad hands... 也支持直接打中文自动弹出英文补全）">${moyutaiEscapeHtml(moyutaiState.customNegative)}</textarea>
            <div class="fg-ac-menu" id="fg_m_neg_ac"></div>
          </div>
          <div data-live-pills="neg">${moyutaiState.customNegative ? moyutaiRenderBilingualPills(moyutaiState.customNegative, { variant: 'neg', maxShow: 36 }) : ''}</div>
          ${moyutaiRenderBlocksSection(negBlocks, '🚫 已挂载负面积木', 'fg_m_add_neg_blk', '＋添加负面块')}
        </div>
      `;
    }

    // ========== 页 3：👥 角色专属页（独立一整页！） ==========
    if (activePage === 'chars') {
      const maxChars = moyutaiGetMaxChars(moyutaiState, chatu8);
      const effBackend = moyutaiGetEffectiveBackend(moyutaiState, chatu8);
      const activeCharCount = moyutaiState.chars.filter((c) => c.enabled !== false).length;
      const charLimit = inspector && inspector.charLimit ? inspector.charLimit : null;
      const overLimit = Boolean(charLimit && charLimit.overLimit);
      const limitLabel = effBackend === 'novelai'
        ? `${moyutaiState.chars.length} / ${maxChars}（${maxChars >= 18 ? 'NAI V5' : 'NAI V4.5'}）`
        : `${moyutaiState.chars.length} 位（${effBackend}）`;

      if (moyutaiState.chars.length > 0 && (!Number.isInteger(moyutaiState.activeScope) || !moyutaiState.chars[moyutaiState.activeScope])) {
        moyutaiState.activeScope = 0;
      }
      const curCharIdx = Number.isInteger(moyutaiState.activeScope) && moyutaiState.chars[moyutaiState.activeScope] ? moyutaiState.activeScope : -1;
      const curChar = curCharIdx >= 0 ? moyutaiState.chars[curCharIdx] : null;
      const getCharDisplayPrompt = (c) => {
        if (!c) return '';
        if (c.rawOverride && c.rawOverride.trim()) return c.rawOverride;
        return [c.ctag, c.appearance, c.body, (c.stripDefaultOutfit === false ? c.defaultOutfit : '')].filter(Boolean).join(', ');
      };
      const curCharPosVal = getCharDisplayPrompt(curChar);
      const curCharNegVal = String((curChar && curChar.uc) || '');
      const compactPins = moyutaiState.chars.length > 6;

      return `
        <div class="fg-nai-sec">
          <div class="fg-nai-sec-hd">
            <span class="fg-nai-sec-title">👥 多人分角色工作台 · ${moyutaiEscapeHtml(limitLabel)}</span>
            <div style="display:flex;gap:4px;flex-wrap:wrap;">
              <button type="button" class="fg-nb xs gold" id="fg_m_add_blank_f">＋♀女</button>
              <button type="button" class="fg-nb xs" id="fg_m_add_blank_m">＋♂男</button>
              <button type="button" class="fg-nb xs ${moyutaiRuntime.charBankOpen ? 'active' : ''}" id="fg_m_toggle_char_bank">🔍 19万同人库</button>
              ${moyutaiState.chars.length ? `<button type="button" class="fg-nb xs danger" id="fg_m_clear_chars">清空</button>` : ''}
            </div>
          </div>
          ${overLimit ? `
            <div style="margin-top:6px;padding:7px 9px;border-radius:7px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.45);color:#f59e0b;font-size:11.5px;font-weight:600;">
              ⚠️ 当前有效模型最多支持 ${maxChars} 个分角色槽，你启用了 ${charLimit.sendCharCount} 位需要发送的角色。请关闭至少 ${charLimit.sendCharCount - maxChars} 位（角色与编辑内容都会保留），或切回 NAI V5 再生成。
            </div>
          ` : ''}
          ${moyutaiRuntime.charBankOpen ? `
            <div style="padding-top:6px;border-top:1px dashed var(--nai-border);display:flex;flex-direction:column;gap:6px;">
              ${moyutaiRenderPickerChars(chatu8)}
            </div>
          ` : ''}
        </div>

        ${moyutaiState.chars.length === 0 ? `
          <div class="fg-nai-sec" style="align-items:center;text-align:center;padding:24px 14px;gap:10px;">
            <div style="font-size:26px;">👥</div>
            <div style="font-size:13px;font-weight:800;color:var(--nai-pin-tx);">还没有添加角色</div>
            <div style="font-size:11.5px;color:var(--nai-muted);line-height:1.6;">
              可点上方「<b>＋♀女 / ＋♂男</b>」自由写角色提示词，或点「<b>🔍 19万同人库</b>」从绿灯角色/全库一键挑人！<br/>
              当前模型最多支持 <b>${maxChars}</b> 位独立角色分框与自由站位。
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
              <button type="button" class="fg-nb sm gold" id="fg_m_empty_open_bank">🔍 打开 19 万同人角色库</button>
              <button type="button" class="fg-nb sm" id="fg_m_empty_add_f">＋ 空白女性角色</button>
            </div>
          </div>
        ` : `
          <div class="fg-nai-sec">
            <!-- 水平角色标签页 -->
            <div class="fg-role-tabs">
              ${moyutaiState.chars.map((c, ci) => `
                <button type="button" class="fg-rtab${curCharIdx === ci ? ' active' : ''}${c.enabled === false ? ' off' : ''}" data-scope-tab="${ci}">
                  <span class="fg-rtab-dot" style="background:${MOYUTAI_CHAR_COLORS[ci % MOYUTAI_CHAR_COLORS.length]};"></span>
                  <span>${ci + 1}. ${moyutaiEscapeHtml(c.name)}</span>
                </button>
              `).join('')}
            </div>

            ${curChar ? `
              <div class="fg-nai-sec-hd">
                <span class="fg-nai-sec-title" style="color:${MOYUTAI_CHAR_COLORS[curCharIdx % MOYUTAI_CHAR_COLORS.length]};">👤 角色 ${curCharIdx + 1}：${moyutaiEscapeHtml(curChar.name)}</span>
                <div style="display:flex;gap:4px;flex-wrap:wrap;">
                  <button type="button" class="fg-nb xs ${curChar.enabled !== false ? 'active' : ''}" id="fg_m_cur_char_on">${curChar.enabled !== false ? '👁️出场' : '🚫关闭'}</button>
                  <button type="button" class="fg-nb xs ${curChar.stripDefaultOutfit !== false ? 'active' : ''}" id="fg_m_cur_char_strip">${curChar.stripDefaultOutfit !== false ? '已脱原服' : '留原服'}</button>
                  <button type="button" class="fg-nb xs ${Array.isArray(curChar.center) && !moyutaiState.globalAiPosition ? 'active' : ''}" id="fg_m_cur_char_pos">${Array.isArray(curChar.center) ? `📍${curChar.center[0].toFixed(2)},${curChar.center[1].toFixed(2)}` : 'AI站位'}</button>
                  ${curChar.rawOverride ? `<button type="button" class="fg-nb xs" id="fg_m_cur_char_reset">↺原版</button>` : ''}
                  <button type="button" class="fg-nb xs danger" id="fg_m_cur_char_del">删</button>
                </div>
              </div>

              <div style="display:flex;flex-direction:column;gap:5px;">
                <label style="font-size:11px;font-weight:700;color:var(--nai-pin-tx);">角色 ${curCharIdx + 1} 正面提示词（框内直写 · 打中文可补全英文）</label>
                <div class="fg-ac-wrap">
                  <textarea class="fg-nai-ta fg-prompt-hero" id="fg_m_char_pos_ta" rows="5" style="min-height:118px;" placeholder="写这位角色的外貌、动作、表情、服装等...">${moyutaiEscapeHtml(curCharPosVal)}</textarea>
                  <div class="fg-ac-menu" id="fg_m_char_pos_ac"></div>
                </div>
                <div data-live-pills="charPos">${curCharPosVal ? moyutaiRenderBilingualPills(curCharPosVal, { maxShow: 30 }) : ''}</div>
              </div>

              <div style="display:flex;flex-direction:column;gap:5px;padding-top:6px;border-top:1px dashed var(--nai-border);">
                <label style="font-size:11px;font-weight:700;color:#e11d48;">角色 ${curCharIdx + 1} 独立负面 UC（仅屏蔽该角色不需要的元素）</label>
                <div class="fg-ac-wrap">
                  <textarea class="fg-nai-ta" id="fg_m_char_neg_ta" rows="3" style="border-color:rgba(225,29,72,.3);" placeholder="例如 glasses, hat, twin tails...">${moyutaiEscapeHtml(curCharNegVal)}</textarea>
                  <div class="fg-ac-menu" id="fg_m_char_neg_ac"></div>
                </div>
                <div data-live-pills="charNeg">${curCharNegVal ? moyutaiRenderBilingualPills(curCharNegVal, { variant: 'neg', maxShow: 20 }) : ''}</div>
              </div>
            ` : ''}
          </div>

          <div class="fg-nai-sec">
            <div class="fg-nai-sec-hd">
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button type="button" class="fg-nb xs ${moyutaiState.showCharOverview ? 'active' : ''}" id="fg_m_toggle_overview">📋 全部角色一览 (${activeCharCount}/${moyutaiState.chars.length})</button>
                <button type="button" class="fg-nb xs ${moyutaiState.v5CanvasOpen ? 'active' : ''}" id="fg_m_toggle_v5_canvas">📍 V5 自由站位画布</button>
              </div>
              <label style="display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--nai-muted);cursor:pointer;">
                <input type="checkbox" id="fg_m_global_ai_pos" ${moyutaiState.globalAiPosition ? 'checked' : ''} /> 全局AI选位
              </label>
            </div>
            ${moyutaiState.showCharOverview ? `
              <div style="display:flex;flex-direction:column;gap:5px;">
                ${moyutaiState.chars.map((c, ci) => {
                  const clr = MOYUTAI_CHAR_COLORS[ci % MOYUTAI_CHAR_COLORS.length];
                  const pText = getCharDisplayPrompt(c);
                  const posTxt = moyutaiState.globalAiPosition ? '全局AI选位' : (Array.isArray(c.center) ? `📍[${c.center[0].toFixed(2)},${c.center[1].toFixed(2)}]` : 'AI自动');
                  return `
                    <div class="fg-char-overview-row${curCharIdx === ci ? ' active' : ''}${c.enabled === false ? ' off' : ''}" style="--char-clr:${clr};" data-scope-tab="${ci}">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                        <b style="font-size:11.5px;color:${clr};">${ci + 1}. ${moyutaiEscapeHtml(c.name)} <span style="font-weight:400;color:var(--nai-muted);font-size:10.5px;">(${posTxt})</span></b>
                        <span style="font-size:10.5px;color:${c.enabled !== false ? 'var(--nai-green-tx)' : 'var(--nai-muted)'};">${c.enabled !== false ? '● 出场' : '○ 关闭'}</span>
                      </div>
                      <div style="font-size:11px;font-family:ui-monospace,monospace;color:var(--nai-text);word-break:break-word;">正：${moyutaiEscapeHtml(pText || '（空）')}</div>
                      ${c.uc ? `<div style="font-size:10.5px;font-family:ui-monospace,monospace;color:#e11d48;word-break:break-word;">负：${moyutaiEscapeHtml(c.uc)}</div>` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}
            ${moyutaiState.v5CanvasOpen ? `
              <div style="display:flex;flex-direction:column;gap:5px;padding-top:6px;border-top:1px dashed var(--nai-border);">
                <div style="font-size:10.5px;color:var(--nai-muted);">
                  ✨ <b>NAI V5 自由坐标画布</b>：拖放彩色圆点到任意位置（${moyutaiState.globalAiPosition ? '⚠️ 已开全局AI选位，关闭后自定义坐标生效' : '✓ 连续坐标已启用'}）
                </div>
                <div class="fg-v5-canvas" id="fg_m_v5_canvas">
                  ${moyutaiState.chars.map((c, ci) => {
                    if (c.enabled === false || !Array.isArray(c.center)) return '';
                    const clr = MOYUTAI_CHAR_COLORS[ci % MOYUTAI_CHAR_COLORS.length];
                    const isSel = moyutaiState.activeDragChar === ci || curCharIdx === ci;
                    return `
                      <div class="fg-v5-pin${isSel ? ' active' : ''}" data-v5-pin="${ci}" style="left:${(c.center[0] * 100).toFixed(1)}%;top:${(c.center[1] * 100).toFixed(1)}%;background:${clr};" title="角色 ${ci + 1}: ${moyutaiEscapeHtml(c.name)} [${c.center[0].toFixed(2)}, ${c.center[1].toFixed(2)}]">
                        <span>${ci + 1}</span>${compactPins ? '' : `<span>${moyutaiEscapeHtml(c.name.slice(0, 6))}</span>`}
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        `}
      `;
    }

    // ========== 页 4：📦 素材专属页（彩蛋 / 服装 / 中文加词 / 画风封面 / 我的积木） ==========
    if (activePage === 'assets') {
      const sub = moyutaiState.assetSubTab || 'eggs';
      const subTabs = [
        ['eggs', `✨ 彩蛋(${moyutaiRuntime.eggCatalog.length})`],
        ['outfits', '👗 服装库'],
        ['tags', '📖 词典'],
        ['styles', '🎨 画风封面'],
        ['myblocks', '⭐ 我的积木'],
      ];
      let subBody = '';
      if (sub === 'eggs') subBody = moyutaiRenderPickerEggs();
      else if (sub === 'outfits') subBody = moyutaiRenderPickerOutfits();
      else if (sub === 'tags') subBody = moyutaiRenderPickerTagBank();
      else if (sub === 'styles') subBody = moyutaiRenderPickerStyles(chatu8, inspector);
      else if (sub === 'myblocks') subBody = moyutaiRenderPickerMyBlocks();

      return `
        <div class="fg-nai-sec" style="padding:7px 8px;">
          <div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
            <div style="display:flex;gap:4px;flex-wrap:wrap;">
              ${subTabs.map(([k, lbl]) => `<button type="button" class="fg-nb sm ${sub === k ? 'active' : ''}" data-asset-sub="${k}">${lbl}</button>`).join('')}
            </div>
          </div>
        </div>
        <div class="fg-nai-sec" style="flex:1 1 auto;">
          ${subBody}
        </div>
      `;
    }

    // ========== 页 5：⚙️ 智绘姬全配置与沙盒页 ==========
    return moyutaiRenderPickerConfig(chatu8);
  }

  // ==================== 画布与透视镜区（电脑右栏 65%+ / 手机最下方大图区） ====================
  function moyutaiRenderCanvasColumn(chatu8, inspector) {
    const hist = moyutaiRuntime.history;
    const active = hist.find((h) => h.id === moyutaiRuntime.activeHistoryId) || hist[0] || null;
    const effBackend = inspector.effBackend || 'novelai';
    const bLabel = (chatu8.backends && chatu8.backends[effBackend] && chatu8.backends[effBackend].label) || effBackend;

    const stageInner = active
      ? `
        <div class="fg-stage-float-bar">
          <button type="button" class="fg-nb xs" id="fg_m_zoom_open">🔍 全屏放大</button>
          <button type="button" class="fg-nb xs" id="fg_m_set_style_cover">🎨 设画风封面</button>
          <button type="button" class="fg-nb xs ${moyutaiState.blurResult ? 'active' : ''}" id="fg_m_blur_toggle">${moyutaiState.blurResult ? '👁️ 取消模糊' : '🙈 模糊'}</button>
          <a class="fg-nb xs" href="${active.imageData}" download="moyutai_${active.ts}.png" style="text-decoration:none;">💾 保存</a>
        </div>
        <div class="fg-stage-img-box">
          <img id="fg_m_stage_img" class="fg-stage-img${moyutaiState.blurResult ? ' blurred' : ''}" src="${active.imageData}" alt="生成结果" title="点击全屏放大查看" />
        </div>
      `
      : `
        <div class="fg-stage-empty">
          <div style="font-size:32px;margin-bottom:8px;color:var(--nai-gold);">✦</div>
          <div style="font-size:14px;font-weight:800;color:var(--nai-pin-tx);margin-bottom:6px;">超大生图画布 · 沿用智绘姬分辨率</div>
          <div style="font-size:12px;line-height:1.6;">
            点「👥 同人角色 / ✨ 彩蛋 / 👗 服装 / 📚 中文加词」或直接写正负面 → 点 <b>Generate</b> 即在这里出大图！
          </div>
        </div>
      `;

    const loadingOverlay = moyutaiRuntime.generating
      ? `<div class="fg-stage-loading">
          <div class="fg-spinner"></div>
          <div>${moyutaiEscapeHtml(moyutaiRuntime.genStageText || '正在生成图片...')}</div>
          <button type="button" class="fg-nb sm danger" id="fg_m_cancel_gen">停止等待并恢复配置</button>
        </div>`
      : '';

    const filmHtml = hist.length
      ? `<div class="fg-filmstrip">
          ${hist.map((h) => `
            <button type="button" class="fg-film-item${active && h.id === active.id ? ' active' : ''}" data-hist-id="${h.id}" title="${moyutaiEscapeHtml(`${h.backend} · ${h.styleName}`)}">
              <img src="${h.imageData}" alt="历史" />
            </button>
          `).join('')}
        </div>`
      : '';

    const inspHtml = moyutaiRenderInspectorBody(inspector);
    const withStyle = moyutaiState.inspectorWithStyle !== false;
    const isZh = moyutaiState.inspectorLang !== 'en';
    return `
      <div class="fg-stage-wrap">
        ${stageInner}
        ${loadingOverlay}
      </div>
      ${filmHtml}
      <div class="fg-inspector">
        <div class="fg-inspector-hd">
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
            <button type="button" class="fg-nb xs" id="fg_m_insp_toggle">${moyutaiState.inspectorOpen ? '▼' : '▶'} 👁️ 实发透视镜</button>
            <button type="button" class="fg-nb xs ${withStyle ? 'active' : ''}" id="fg_m_insp_with_style">含画风后</button>
            <button type="button" class="fg-nb xs ${!withStyle ? 'active' : ''}" id="fg_m_insp_raw_only">仅正文积木</button>
            <button type="button" class="fg-nb xs ${isZh ? 'active' : ''}" id="fg_m_insp_zh">中文对照</button>
            <button type="button" class="fg-nb xs ${!isZh ? 'active' : ''}" id="fg_m_insp_en">实发英文</button>
          </div>
          <div style="display:flex;align-items:center;gap:5px;">
            <select class="fg-nai-sel" id="fg_m_syntax_mode" style="width:auto;padding:2px 6px;font-size:10.5px;">
              <option value="auto" ${moyutaiState.useNaiDivideRoles === 'auto' ? 'selected' : ''}>格式: 自动 (${moyutaiEscapeHtml(bLabel)})</option>
              <option value="on" ${moyutaiState.useNaiDivideRoles === 'on' ? 'selected' : ''}>NAI 分角色</option>
              <option value="off" ${moyutaiState.useNaiDivideRoles === 'off' ? 'selected' : ''}>扁平拼接</option>
              <option value="comfy_sd" ${moyutaiState.useNaiDivideRoles === 'comfy_sd' ? 'selected' : ''}>ComfyUI / SD</option>
            </select>
            <button type="button" class="fg-nb xs" id="fg_m_copy_en">📋 复制英文</button>
          </div>
        </div>
        <div class="fg-inspector-body${moyutaiState.inspectorOpen ? '' : ' collapsed'}" id="fg_m_insp_body">
          ${inspHtml}
        </div>
      </div>
    `;
  }

  function moyutaiRenderInspectorBody(inspector) {
    const withStyle = moyutaiState.inspectorWithStyle !== false;
    const isZh = moyutaiState.inspectorLang !== 'en';
    const seg = inspector.segments;
    if (!isZh) {
      const posTxt = withStyle ? inspector.fullFinalPrompt : inspector.rawBlocksPrompt;
      const negTxt = withStyle ? inspector.fullFinalNegative : inspector.rawUserNegative;
      return `
        <div class="fg-insp-seg main">
          <div class="fg-insp-seg-lbl"><span>${withStyle ? '📤 最终完整正面（含画风串）' : '🧱 仅正文与积木（加画风前）'}</span><span>${inspector.mode}</span></div>
          <div class="fg-insp-raw">${moyutaiEscapeHtml(posTxt || '（空）')}</div>
        </div>
        <div class="fg-insp-seg neg">
          <div class="fg-insp-seg-lbl"><span>${withStyle ? '🚫 最终完整负面（含画风默认负面/UCP）' : '🚫 仅追加负面'}</span></div>
          <div class="fg-insp-raw">${moyutaiEscapeHtml(negTxt || '（空）')}</div>
        </div>
      `;
    }
    const segsHtml = [];
    if (withStyle && seg.styleFront) {
      segsHtml.push(`<div class="fg-insp-seg front"><div class="fg-insp-seg-lbl"><span>🟢 画风前置（${moyutaiEscapeHtml(inspector.style.sourceLabel)}）</span></div>${moyutaiRenderBilingualPills(seg.styleFront, { variant: 'style', maxShow: 30 })}</div>`);
    }
    segsHtml.push(`<div class="fg-insp-seg main"><div class="fg-insp-seg-lbl"><span>🔵 主体正文 & 启用的积木</span></div>${moyutaiRenderBilingualPills(seg.sceneMain, { maxShow: 36 })}</div>`);
    if (Array.isArray(seg.charLines) && seg.charLines.length) {
      for (const cl of seg.charLines) {
        segsHtml.push(`
          <div class="fg-insp-seg char">
            <div class="fg-insp-seg-lbl"><span>🟣 角色 ${cl.idx}：${moyutaiEscapeHtml(cl.name)} ${cl.center ? `· 坐标 [${Number(cl.center[0]).toFixed(2)}, ${Number(cl.center[1]).toFixed(2)}]` : '· AI自动'}</span></div>
            ${moyutaiRenderBilingualPills(cl.body, { maxShow: 24 })}
            ${cl.uc ? `<div style="margin-top:2px;"><span style="font-size:10px;color:#e11d48;font-weight:700;">角色UC：</span>${moyutaiRenderBilingualPills(cl.uc, { variant: 'neg', maxShow: 12 })}</div>` : ''}
          </div>
        `);
      }
    }
    if (withStyle && (seg.styleEnd || seg.autoQualityNote)) {
      segsHtml.push(`
        <div class="fg-insp-seg end">
          <div class="fg-insp-seg-lbl"><span>🩵 画风后置 & 附加质量词</span></div>
          ${seg.styleEnd ? moyutaiRenderBilingualPills(seg.styleEnd, { variant: 'end', maxShow: 24 }) : ''}
          ${seg.autoQualityNote ? `<div style="font-size:10.5px;color:var(--nai-muted);">＋ ${moyutaiEscapeHtml(seg.autoQualityNote)}</div>` : ''}
        </div>
      `);
    }
    const negCombined = withStyle ? inspector.fullFinalNegative : inspector.rawUserNegative;
    segsHtml.push(`
      <div class="fg-insp-seg neg">
        <div class="fg-insp-seg-lbl"><span>🔴 ${withStyle ? '完整负面（含画风默认负面 + UCP + 追加负面）' : '仅追加负面'}</span></div>
        ${moyutaiRenderBilingualPills(negCombined, { variant: 'neg', maxShow: 30 })}
        ${withStyle && seg.autoNegativeText && inspector.mode !== 'comfy_sd' ? `<div style="font-size:10.5px;color:var(--nai-muted);">＋ ${moyutaiEscapeHtml(seg.autoNegativeText)}</div>` : ''}
      </div>
    `);
    return segsHtml.join('');
  }

  // ==================== 按需滑出抽屉（电脑右侧滑出 / 手机底部弹出） ====================
  function moyutaiRenderPickerDrawer(chatu8, inspector) {
    const pt = moyutaiState.pickerTab;
    if (!pt) return '';
    let bodyHtml = '';
    if (pt === 'chars') bodyHtml = moyutaiRenderPickerChars(chatu8);
    else if (pt === 'eggs') bodyHtml = moyutaiRenderPickerEggs();
    else if (pt === 'outfits') bodyHtml = moyutaiRenderPickerOutfits();
    else if (pt === 'tags') bodyHtml = moyutaiRenderPickerTagBank();
    else if (pt === 'styles') bodyHtml = moyutaiRenderPickerStyles(chatu8, inspector);
    else if (pt === 'myblocks') bodyHtml = moyutaiRenderPickerMyBlocks();
    else if (pt === 'config') bodyHtml = moyutaiRenderPickerConfig(chatu8);
    else if (pt === 'inspector') bodyHtml = moyutaiRenderInspectorBody(inspector);

    const navTabs = [
      ['chars', '👥同人'],
      ['eggs', '✨彩蛋'],
      ['outfits', '👗服装'],
      ['tags', '📚加词'],
      ['styles', '🎨画风'],
      ['myblocks', '⭐我的'],
      ['config', '⚙️配置'],
    ];

    return `
      <div class="fg-picker-mask" id="fg_m_picker_mask">
        <div class="fg-picker-drawer" id="fg_m_picker_drawer">
          <div class="fg-picker-hd">
            <div class="fg-picker-tabs">
              ${navTabs.map(([k, lbl]) => `<button type="button" class="fg-nb xs ${pt === k ? 'active' : ''}" data-open-pick="${k}">${lbl}</button>`).join('')}
            </div>
            <button type="button" class="fg-nb xs" id="fg_m_picker_close">✕ 完成</button>
          </div>
          <div class="fg-picker-body" id="fg_m_picker_body">${bodyHtml}</div>
        </div>
      </div>
    `;
  }

  function moyutaiRenderPickerChars(chatu8) {
    const maxChars = moyutaiGetMaxChars(moyutaiState, chatu8);
    const activeIds = typeof currentActive !== 'undefined' && currentActive instanceof Set ? Array.from(currentActive).slice(0, 16) : [];
    const recs = Array.isArray(records) ? records : [];
    return `
      <div style="font-size:11px;color:var(--nai-muted);">已选 <b>${moyutaiState.chars.length} / ${maxChars}</b> 位角色（添加后自动脱原服方便换装，随时可切回保留原服）</div>
      ${activeIds.length ? `
        <div class="fg-nai-sec">
          <div style="font-size:11.5px;font-weight:800;color:var(--nai-green-tx);">● 当前酒馆绿灯角色（点一下直接加）：</div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${activeIds.map((idx) => {
              const r = recs[idx];
              if (!r) return '';
              const picked = moyutaiState.chars.some((c) => c.idx === idx);
              return `<button type="button" class="fg-nb sm ${picked ? 'active' : ''}" data-add-char-idx="${idx}">${picked ? '✓ ' : '＋ '}${moyutaiEscapeHtml(r[0])}</button>`;
            }).join('')}
          </div>
        </div>
      ` : ''}
      <input type="text" class="fg-nai-inp" id="fg_m_char_search" value="${moyutaiEscapeHtml(moyutaiRuntime.charSearchQuery)}" placeholder="搜索 190,095 全库角色（输入中文名或作品名）..." />
      <div id="fg_m_char_search_res" style="display:flex;flex-wrap:wrap;gap:5px;"></div>
    `;
  }

  function moyutaiFilterEggs() {
    const q = moyutaiRuntime.eggSearchQuery.trim().toLowerCase();
    const sf = moyutaiState.sceneSourceFilter || 'korean';
    const nf = moyutaiState.sceneNsfwMode || 'all';
    return moyutaiRuntime.eggCatalog.filter((e) => {
      const packId = String(e.packId || '').replace(/^codex_/, '');
      if (sf === 'korean' && packId !== 'korean_packs_pure') return false;
      if (sf === 'suozhang' && !['suozhang', 'suozhang_n5', 'egg_merged_v4iaw1'].includes(packId)) return false;
      if (sf === 'mengshen' && packId !== 'mengshen_r18') return false;
      if (sf === 'comp' && packId !== 'composition_style') return false;
      const nsfw = e.nsfw === true || /r18|18禁/i.test(packId + ' ' + e.pathName);
      if (nf === 'safe' && nsfw) return false;
      if (nf === 'nsfw' && !nsfw) return false;
      if (q) {
        const hay = `${e.title || ''} ${e.pathName || ''} ${e.prompt || ''} ${e.authors || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function moyutaiRenderEggsListHtml() {
    if (!moyutaiRuntime.eggCatalog.length) {
      return `<div style="text-align:center;padding:20px 8px;color:var(--nai-muted);">
        还没有同步云端彩蛋包。<br/>
        <button type="button" class="fg-nb gold" style="margin-top:10px;" id="fg_m_sync_empty">☁️ 一键同步 25,355 彩蛋 + 8.7万词典</button>
      </div>`;
    }
    const items = moyutaiFilterEggs().slice(0, 48);
    if (!items.length) return `<div style="text-align:center;padding:16px;color:var(--nai-muted);">当前筛选无匹配彩蛋</div>`;
    return `
      <div class="fg-egg-wall">
        ${items.map((e, i) => `
          <button type="button" class="fg-egg-tile" data-pick-egg-id="${moyutaiEscapeHtml(e.id)}" data-pick-egg-pack="${moyutaiEscapeHtml(e.packId)}">
            ${e.thumbUrl ? `<img class="fg-egg-tile-img" loading="lazy" src="${moyutaiEscapeHtml(e.thumbUrl)}" alt="${moyutaiEscapeHtml(e.title)}" />` : `<div class="fg-egg-tile-noimg">${moyutaiEscapeHtml(e.title || '无图')}</div>`}
            <div class="fg-egg-tile-meta">
              <div class="fg-egg-tile-t">${moyutaiEscapeHtml(e.title || `彩蛋 #${i + 1}`)}</div>
              <div class="fg-egg-tile-s">${moyutaiEscapeHtml(e.packName || e.packId)}${e.authors ? ` · ${moyutaiEscapeHtml(e.authors)}` : ''}</div>
            </div>
          </button>
        `).join('')}
      </div>
      <div style="font-size:10px;color:var(--nai-muted);text-align:center;padding-top:4px;">致谢：法典图鉴 (Enter) · 戒红所 · 梦神 · 拉风de茶 · 无间的种 · 凉夏之夜</div>
    `;
  }

  function moyutaiRenderPickerEggs() {
    const sf = moyutaiState.sceneSourceFilter || 'korean';
    const nf = moyutaiState.sceneNsfwMode || 'all';
    return `
      <div style="display:flex;gap:4px;flex-wrap:wrap;">
        ${[['korean','韩国图包'],['suozhang','所长N5'],['mengshen','梦神R18'],['comp','构图光影'],['all','全部']].map(([k,l]) => `<button type="button" class="fg-nb xs ${sf===k?'active':''}" data-egg-src="${k}">${l}</button>`).join('')}
      </div>
      <div style="display:flex;gap:5px;">
        <input type="text" class="fg-nai-inp" id="fg_m_egg_q" value="${moyutaiEscapeHtml(moyutaiRuntime.eggSearchQuery)}" placeholder="搜彩蛋标题 / 动作..." />
        <select class="fg-nai-sel" id="fg_m_egg_nsfw" style="width:74px;flex-shrink:0;">
          <option value="all" ${nf==='all'?'selected':''}>全部</option>
          <option value="safe" ${nf==='safe'?'selected':''}>常规</option>
          <option value="nsfw" ${nf==='nsfw'?'selected':''}>R18</option>
        </select>
      </div>
      <div id="fg_m_egg_list_box">${moyutaiRenderEggsListHtml()}</div>
    `;
  }

  function moyutaiRenderPickerOutfits() {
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
      <div style="display:flex;gap:4px;flex-wrap:wrap;">
        ${['女仆','泳装','旗袍','水手服','婚纱','礼服'].map((kw) => `<button type="button" class="fg-nb xs" data-outfit-quick="${kw}">${kw}</button>`).join('')}
      </div>
      <input type="text" class="fg-nai-inp" id="fg_m_outfit_q" value="${moyutaiEscapeHtml(moyutaiRuntime.outfitSearchQuery)}" placeholder="搜 78,975 套服装（名字/作品/英文词）..." />
      <div id="fg_m_outfit_list" style="display:flex;flex-direction:column;gap:6px;">
        ${hits.length === 0
          ? `<div style="text-align:center;color:var(--nai-muted);padding:16px;">${list.length ? '无匹配服装' : '请先在状态页同步服装档案库'}</div>`
          : hits.map((h) => `
            <div class="fg-nai-sec" style="padding:7px 8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span style="font-weight:700;font-size:12px;">👗 ${moyutaiEscapeHtml(h.name)} <span style="font-size:10.5px;color:var(--nai-muted);font-weight:400;">${moyutaiEscapeHtml(h.work)}</span></span>
                <button type="button" class="fg-nb xs gold" data-pick-outfit="${h.idx}">＋穿上</button>
              </div>
              ${moyutaiRenderBilingualPills(h.tags, { maxShow: 10 })}
            </div>
          `).join('')}
      </div>
    `;
  }

  function moyutaiRenderDictionaryCategories() {
    const bank = tagBankGetStatus();
    if (!bank.ready) return '';
    const choices = ['全部', ...bank.categories];
    return choices.map((cat, index) =>
      '<button type="button" class="fg-nb xs ' + (moyutaiRuntime.tagBankCategory === index - 1 && !moyutaiRuntime.tagBankQuery.trim() ? 'active' : '') +
      '" data-tb-cat="' + (index - 1) + '">' + moyutaiEscapeHtml(cat) + '</button>'
    ).join('');
  }

  function moyutaiRenderDictionaryResults() {
    const query = moyutaiRuntime.tagBankQuery.trim();
    const results = query
      ? moyutaiSearchAutocomplete(query, 64)
      : tagBankSearch('', moyutaiRuntime.tagBankCategory, 64).map(([en, zh]) => ({ en, zh }));
    if (!results.length) {
      const ready = tagZhGetStatus().ready || tagBankGetStatus().ready;
      const message = ready ? (query ? '没有匹配的词条' : '输入中文或英文查词') : '同步或导入后即可查词';
      return '<span style="color:var(--nai-muted);font-size:12px;">' + message + '</span>';
    }
    return results.map(({ en, zh }) =>
      '<button type="button" class="fg-pill clickable" data-tb-add="' + moyutaiEscapeHtml(en) + '">' +
      '<span class="fg-pill-zh">' + moyutaiEscapeHtml(zh || en) + '</span>' +
      (zh ? '<span class="fg-pill-en">' + moyutaiEscapeHtml(en) + '</span>' : '') + '</button>'
    ).join('');
  }

  function moyutaiRenderPickerTagBank() {
    const busy = moyutaiRuntime.dictionaryBusy || moyutaiRuntime.syncingAll;
    return `
      <div class="fg-nai-sec-hd" style="flex-wrap:wrap;">
        <span class="fg-nai-sec-title">📖 中英词典与分类标签</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="fg-nb sm gold" id="fg_m_sync_dict_only" ${busy ? 'disabled' : ''}>☁️ 云端同步</button>
          <button type="button" class="fg-nb sm" id="fg_m_import_dict_btn" ${busy ? 'disabled' : ''}>从文件导入</button>
          <input type="file" id="fg_m_import_dict" accept=".json,.gz,application/json,application/gzip" hidden multiple />
        </div>
      </div>
      <div style="font-size:11px;color:var(--nai-muted);" id="fg_m_dict_status" role="status">
        ${moyutaiEscapeHtml(moyutaiRuntime.dictionaryMessage || moyutaiDictionarySummary())}
      </div>
      <div id="fg_m_dict_error" style="font-size:11px;color:var(--nai-pin-tx);" role="status">${moyutaiEscapeHtml(busy ? '' : moyutaiDictionaryErrors())}</div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
        <input type="search" class="fg-nai-inp" id="fg_m_tb_q" value="${moyutaiEscapeHtml(moyutaiRuntime.tagBankQuery)}" placeholder="搜中文或英文标签" aria-label="搜索词典" style="flex:1;min-width:140px;" />
        <select class="fg-nai-sel" id="fg_m_tb_target" aria-label="将英文标签加入哪个框" style="width:auto;">
          <option value="pos" ${moyutaiRuntime.tagBankTarget === 'pos' ? 'selected' : ''}>加到正面</option>
          <option value="neg" ${moyutaiRuntime.tagBankTarget === 'neg' ? 'selected' : ''}>加到负面</option>
        </select>
      </div>
      <div id="fg_m_tb_cats" style="display:flex;gap:4px;flex-wrap:wrap;">${moyutaiRenderDictionaryCategories()}</div>
      <div id="fg_m_tb_list" class="fg-pills-wrap">${moyutaiRenderDictionaryResults()}</div>
    `;
  }

  function moyutaiRenderPickerStyles(chatu8, inspector) {
    const sb = moyutaiState.sandbox;
    const covers = moyutaiLoadStyleCovers();
    const yNames = chatu8.yusheNames || [];
    const activeName = inspector.style.presetName || '';
    return `
      <div style="font-size:11px;color:var(--nai-muted);">仅读取本机智绘姬已有的画风预设与本机封面，绝不内置或上传外部画风串。</div>
      ${yNames.length === 0 ? `<div style="text-align:center;padding:16px;color:var(--nai-muted);">暂未读取到智绘姬的画风预设</div>` : `
        <div class="fg-style-grid">
          ${yNames.map((name) => {
            const y = chatu8.yusheMap[name] || {};
            const cover = covers[name] || '';
            const isActive = (sb.mode === 'preset' && sb.presetId === name) || (sb.mode === 'follow' && activeName === name);
            return `
              <div class="fg-style-card${isActive ? ' active' : ''}">
                <div class="fg-style-cover">${cover ? `<img src="${cover}" alt="${moyutaiEscapeHtml(name)}" />` : `<div class="fg-style-cover-ph">🎨 ${moyutaiEscapeHtml(name)}<br/><span style="font-size:10px;opacity:.7;">出图后可设本机封面</span></div>`}</div>
                <div class="fg-style-card-body">
                  <div style="font-weight:700;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${moyutaiEscapeHtml(name)}</div>
                  <div style="font-size:10px;color:var(--nai-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${moyutaiEscapeHtml(y.fixedPrompt || '（无前置词）')}</div>
                  <div style="display:flex;gap:3px;flex-wrap:wrap;">
                    <button type="button" class="fg-nb xs ${isActive ? 'gold' : ''}" data-style-use="${moyutaiEscapeHtml(name)}">${isActive ? '使用中' : '选用'}</button>
                    <button type="button" class="fg-nb xs" data-style-fork="${moyutaiEscapeHtml(name)}">✏️三框改</button>
                    ${cover ? `<button type="button" class="fg-nb xs danger" data-style-delcover="${moyutaiEscapeHtml(name)}">✕</button>` : ''}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;
  }

  function moyutaiRenderPickerMyBlocks() {
    const list = moyutaiLoadMyBlocks();
    if (!list.length) return `<div style="text-align:center;padding:24px 10px;color:var(--nai-muted);">还没有收藏过自定义魔改积木或本机画风。<br/>在任意积木点「✏️改词 → ⭐存我的」即可存到这里！</div>`;
    return list.map((item) => `
      <div class="fg-nai-sec" style="padding:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span style="font-weight:700;font-size:12px;">${item.kind === 'style' ? '🎨' : '⭐'} ${moyutaiEscapeHtml(item.title)}</span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="fg-nb xs gold" data-myblk-use="${item.id}">${item.kind === 'style' ? '套用画风' : '＋加入'}</button>
            <button type="button" class="fg-nb xs danger" data-myblk-del="${item.id}">删</button>
          </div>
        </div>
        ${moyutaiRenderBilingualPills(item.tagsText, { variant: item.kind === 'style' ? 'style' : '', maxShow: 14 })}
      </div>
    `).join('');
  }

  function moyutaiRenderPickerConfig(chatu8) {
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
      return `<button type="button" class="fg-nb xs ${viewBackend===bid?'active':''}" data-cfg-view-backend="${bid}">${effBackend===bid?'● ':''}${b?b.label:bid}${b&&b.active?'(酒馆)':b&&b.ready?'(已配)':'(未配)'}</button>`;
    }).join('');

    const profileBrowserHtml = profileNames.length === 0
      ? `<div style="font-size:11px;color:var(--nai-muted);">该引擎在智绘姬暂未保存额外档位，直接显示当前活动参数。</div>`
      : `<div style="display:flex;flex-direction:column;gap:5px;">
          ${profileNames.map((pname) => {
            const pObj = profiles[pname] || {};
            const pKey = `${viewBackend}:${pname}`;
            const isPreview = moyutaiRuntime.previewProfileKey === pKey;
            const summary = viewBackend === 'novelai'
              ? `${pObj.novelaimode || 'NAI'} · ${pObj.novelai_steps || '?'}步 · CFG ${pObj.nai3Scale || '?'}`
              : viewBackend === 'comfyui'
                ? `${pObj.workerid || '工作流'} · ${pObj.comfyui_steps || '?'}步 · CFG ${pObj.cfg_comfyui || '?'}`
                : `${pObj.runninghub_model || 'RH'} · ${pObj.runninghub_steps || '?'}步`;
            return `
              <div style="padding:6px 8px;background:var(--nai-card);border:1px solid var(--nai-border);border-radius:7px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <span style="font-weight:700;font-size:11.5px;">📂 ${moyutaiEscapeHtml(pname)} ${bData.activeProfileId===pname?'<span style="color:var(--nai-green-tx);font-size:10px;">(当前)</span>':''}</span>
                  <div style="display:flex;gap:3px;">
                    <button type="button" class="fg-nb xs" data-cfg-preview-prof="${moyutaiEscapeHtml(pKey)}">${isPreview?'收起':'详情'}</button>
                    <button type="button" class="fg-nb xs gold" data-cfg-import-prof="${moyutaiEscapeHtml(viewBackend)}" data-prof-name="${moyutaiEscapeHtml(pname)}">📥拉入</button>
                  </div>
                </div>
                <div style="font-size:10.5px;color:var(--nai-muted);margin-top:2px;">${moyutaiEscapeHtml(summary)}</div>
                ${isPreview ? `<pre style="margin:5px 0 0;padding:6px;background:var(--nai-input);border:1px solid var(--nai-border);border-radius:6px;font-size:10px;color:var(--nai-text);max-height:130px;overflow:auto;white-space:pre-wrap;">${moyutaiEscapeHtml(JSON.stringify(Object.fromEntries(Object.entries(pObj).filter(([k]) => !/api|key|token|auth|worker$/i.test(k))), null, 2))}</pre>` : ''}
              </div>
            `;
          }).join('')}
        </div>`;

    let engineFieldsHtml = '';
    if (viewBackend === 'novelai') {
      engineFieldsHtml = `
        <div class="fg-cfg-grid">
          <div class="fg-cfg-field full">
            <label>NAI 模型（原：${moyutaiEscapeHtml(cur.naiModel || '未知')} · 自动切 18/6 角色上限）</label>
            <select class="fg-nai-sel" data-sb-field="naiModel">
              <option value="" ${!sb.naiModel?'selected':''}>跟随智绘姬 (${moyutaiEscapeHtml(cur.naiModel||'默认')})</option>
              ${MOYUTAI_NAI_MODELS.map((m) => `<option value="${m}" ${sb.naiModel===m?'selected':''}>${m}</option>`).join('')}
            </select>
          </div>
          <div class="fg-cfg-field"><label>步数 Steps（原:${moyutaiEscapeHtml(cur.naiSteps||'28')}）</label><input type="number" class="fg-nai-inp" data-sb-field="naiSteps" value="${moyutaiEscapeHtml(sb.naiSteps)}" placeholder="跟随" /></div>
          <div class="fg-cfg-field"><label>CFG Scale（原:${moyutaiEscapeHtml(cur.naiScale||'5')}）</label><input type="number" step="0.1" class="fg-nai-inp" data-sb-field="naiScale" value="${moyutaiEscapeHtml(sb.naiScale)}" placeholder="跟随" /></div>
          <div class="fg-cfg-field"><label>CFG Rescale</label><input type="number" step="0.05" class="fg-nai-inp" data-sb-field="naiCfgRescale" value="${moyutaiEscapeHtml(sb.naiCfgRescale)}" placeholder="跟随 (${moyutaiEscapeHtml(cur.naiCfgRescale||'0')})" /></div>
          <div class="fg-cfg-field"><label>V5 Effort（原:${moyutaiEscapeHtml(cur.naiV5Effort||'默认')}）</label>
            <select class="fg-nai-sel" data-sb-field="naiV5Effort">
              <option value="" ${!sb.naiV5Effort?'selected':''}>跟随</option>
              ${['low','medium','high','max'].map((ef) => `<option value="${ef}" ${sb.naiV5Effort===ef?'selected':''}>${ef}</option>`).join('')}
            </select>
          </div>
          <div class="fg-cfg-field"><label>采样器</label>
            <select class="fg-nai-sel" data-sb-field="naiSampler">
              <option value="" ${!sb.naiSampler?'selected':''}>跟随</option>
              ${MOYUTAI_NAI_SAMPLERS.map((s) => `<option value="${s}" ${sb.naiSampler===s?'selected':''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="fg-cfg-field"><label>种子 Seed</label><input type="text" class="fg-nai-inp" data-sb-field="naiSeed" value="${moyutaiEscapeHtml(sb.naiSeed)}" placeholder="跟随 (-1随机)" /></div>
          <div class="fg-cfg-field full"><label>官网负面预设 UCP</label>
            <select class="fg-nai-sel" data-sb-field="naiUcp">
              <option value="" ${sb.naiUcp===''?'selected':''}>跟随智绘姬</option>
              ${Object.entries(MOYUTAI_NAI_UCP_LABELS).map(([k,v]) => `<option value="${k}" ${sb.naiUcp===k?'selected':''}>${k}: ${v}</option>`).join('')}
            </select>
          </div>
          ${[
            ['naiAqt','自动质量词 AQT',cur.naiAqt,'on','off'],
            ['naiAiUseCoords','AI自动站位(关=用V5自由坐标)',cur.naiAiUseCoords,'true','false'],
            ['naiVariety','Variety+ 多样性',cur.naiVariety,'true','false'],
            ['naiDecrisp','Decrisp 抑过曝',cur.naiDecrisp,'true','false'],
            ['naiPreciseCharRef','V5 精准角色参考',cur.naiPreciseCharRef,'true','false'],
            ['naiVibeTransfer','Vibe 风格迁移',cur.naiVibeTransfer,'true','false'],
          ].map(([fk,lbl,ov,onV,offV]) => `
            <div class="fg-cfg-field">
              <label>${lbl}（原:${ov==='on'||ov==='true'?'开':'关'}）</label>
              <select class="fg-nai-sel" data-sb-field="${fk}">
                <option value="follow" ${sb[fk]==='follow'?'selected':''}>跟随</option>
                <option value="${onV}" ${sb[fk]===onV?'selected':''}>强制开</option>
                <option value="${offV}" ${sb[fk]===offV?'selected':''}>强制关</option>
              </select>
            </div>
          `).join('')}
        </div>
      `;
    } else if (viewBackend === 'comfyui') {
      const workers = (bData && bData.workers) || [];
      engineFieldsHtml = `
        <div class="fg-cfg-grid">
          <div class="fg-cfg-field full"><label>ComfyUI 工作流（原:${moyutaiEscapeHtml(cur.comfyWorkerId||'默认')}）</label>
            <select class="fg-nai-sel" data-sb-field="comfyWorkerId">
              <option value="" ${!sb.comfyWorkerId?'selected':''}>跟随</option>
              ${workers.map((w) => `<option value="${moyutaiEscapeHtml(w)}" ${sb.comfyWorkerId===w?'selected':''}>${moyutaiEscapeHtml(w)}</option>`).join('')}
            </select>
          </div>
          <div class="fg-cfg-field full"><label>底模 MODEL_NAME</label><input type="text" class="fg-nai-inp" data-sb-field="comfyModel" value="${moyutaiEscapeHtml(sb.comfyModel)}" placeholder="留空跟随 (${moyutaiEscapeHtml(cur.comfyModel||'空')})" /></div>
          <div class="fg-cfg-field"><label>步数</label><input type="number" class="fg-nai-inp" data-sb-field="comfySteps" value="${moyutaiEscapeHtml(sb.comfySteps)}" placeholder="跟随 (${moyutaiEscapeHtml(cur.comfySteps||'20')})" /></div>
          <div class="fg-cfg-field"><label>CFG</label><input type="number" step="0.1" class="fg-nai-inp" data-sb-field="comfyCfg" value="${moyutaiEscapeHtml(sb.comfyCfg)}" placeholder="跟随 (${moyutaiEscapeHtml(cur.comfyCfg||'7')})" /></div>
          <div class="fg-cfg-field"><label>采样器</label><input type="text" class="fg-nai-inp" data-sb-field="comfySampler" value="${moyutaiEscapeHtml(sb.comfySampler)}" placeholder="跟随" /></div>
          <div class="fg-cfg-field"><label>调度器</label><input type="text" class="fg-nai-inp" data-sb-field="comfyScheduler" value="${moyutaiEscapeHtml(sb.comfyScheduler)}" placeholder="跟随" /></div>
          <div class="fg-cfg-field full"><label>ComfyUI 附加正面 AQT</label><input type="text" class="fg-nai-inp" data-sb-nullable="comfyAqt" value="${sb.comfyAqt===null?'':moyutaiEscapeHtml(sb.comfyAqt)}" placeholder="跟随 (${moyutaiEscapeHtml(cur.comfyAqt||'空')})" /></div>
          <div class="fg-cfg-field full"><label>ComfyUI 附加负面 UCP</label><input type="text" class="fg-nai-inp" data-sb-nullable="comfyUcp" value="${sb.comfyUcp===null?'':moyutaiEscapeHtml(sb.comfyUcp)}" placeholder="跟随 (${moyutaiEscapeHtml(cur.comfyUcp||'空')})" /></div>
        </div>
      `;
    } else if (viewBackend === 'runninghub') {
      engineFieldsHtml = `
        <div class="fg-cfg-grid">
          <div class="fg-cfg-field full"><label>模型</label><input type="text" class="fg-nai-inp" data-sb-field="rhModel" value="${moyutaiEscapeHtml(sb.rhModel)}" placeholder="跟随" /></div>
          <div class="fg-cfg-field"><label>步数</label><input type="number" class="fg-nai-inp" data-sb-field="rhSteps" value="${moyutaiEscapeHtml(sb.rhSteps)}" placeholder="跟随" /></div>
          <div class="fg-cfg-field"><label>CFG</label><input type="number" step="0.1" class="fg-nai-inp" data-sb-field="rhCfg" value="${moyutaiEscapeHtml(sb.rhCfg)}" placeholder="跟随" /></div>
        </div>
      `;
    } else {
      engineFieldsHtml = `<div style="font-size:11.5px;color:var(--nai-muted);">SD WebUI：${moyutaiEscapeHtml(cur.sdUrl || '未配置')}（自动复用连接，自动转 SD 括号权重）</div>`;
    }

    return `
      <div class="fg-nai-sec">
        <div class="fg-nai-sec-hd"><span class="fg-nai-sec-title">🔀 生图引擎（跨引擎 0 污染）</span></div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">${engineTabs}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          <span style="font-size:11px;color:var(--nai-muted);">当前出图：<b style="color:var(--nai-pin-tx);">${sb.targetBackend==='follow'?`跟随智绘姬 (${moyutaiEscapeHtml(chatu8.activeMode||'未连')})`:`锁定 ${moyutaiEscapeHtml(sb.targetBackend)}`}</b></span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="fg-nb xs ${sb.targetBackend===viewBackend?'gold':''}" id="fg_m_lock_backend">用它出图</button>
            ${sb.targetBackend!=='follow'?`<button type="button" class="fg-nb xs" id="fg_m_unlock_backend">恢复跟随</button>`:''}
          </div>
        </div>
      </div>
      <div class="fg-nai-sec">
        <div class="fg-nai-sec-hd"><span class="fg-nai-sec-title">📂 智绘姬里已存的全部档位</span></div>
        ${profileBrowserHtml}
      </div>
      <div class="fg-nai-sec">
        <div class="fg-nai-sec-hd">
          <span class="fg-nai-sec-title">🎛️ ${moyutaiEscapeHtml(bData?.label||viewBackend)} 自由沙盒参数</span>
          <button type="button" class="fg-nb xs danger" id="fg_m_sb_reset_all">恢复跟随</button>
        </div>
        <div style="font-size:10.5px;color:var(--nai-green-tx);">出完图 100% 原子还原，绝不修改智绘姬设置、绝不碰 API Key！</div>
        ${engineFieldsHtml}
        <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:var(--nai-muted);cursor:pointer;">
          <input type="checkbox" id="fg_m_sb_notrig" ${sb.disablePromptTriggers?'checked':''} /> 临时屏蔽智绘姬自动触发词
        </label>
      </div>
      <div class="fg-nai-sec">
        <div class="fg-nai-sec-hd">
          <span class="fg-nai-sec-title">💾 我的摸鱼台独立方案 (${localProfiles.length})</span>
          <button type="button" class="fg-nb xs gold" id="fg_m_save_local_prof">＋存当前参数</button>
        </div>
        ${localProfiles.map((lp) => `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 7px;background:var(--nai-card);border:1px solid var(--nai-border);border-radius:6px;">
            <span style="font-size:11.5px;font-weight:700;">⚡ ${moyutaiEscapeHtml(lp.name)}</span>
            <div style="display:flex;gap:4px;">
              <button type="button" class="fg-nb xs gold" data-load-local-prof="${moyutaiEscapeHtml(lp.name)}">加载</button>
              <button type="button" class="fg-nb xs danger" data-del-local-prof="${moyutaiEscapeHtml(lp.name)}">删</button>
            </div>
          </div>
        `).join('') || `<div style="font-size:11px;color:var(--nai-muted);">可把调好的参数存为独立方案随时切换。</div>`}
      </div>
    `;
  }

  // ==================== 输入框局部刷新（不整页重绘：保住焦点/自动补全/键盘触屏，首击不丢失） ====================
  function moyutaiGetCharDisplayPrompt(c) {
    if (!c) return '';
    if (c.rawOverride && c.rawOverride.trim()) return c.rawOverride.trim();
    return [c.ctag, c.appearance, c.body, (c.stripDefaultOutfit === false ? c.defaultOutfit : '')].filter(Boolean).join(', ');
  }

  function moyutaiRefreshLivePills() {
    const pane = topDoc.getElementById('fg_pane_moyutai');
    if (!pane) return;
    pane.querySelectorAll('[data-live-pills="pos"]').forEach((el) => {
      el.innerHTML = moyutaiRenderBilingualPills(moyutaiGetPositiveText(), { maxShow: 36 });
    });
    pane.querySelectorAll('[data-live-pills="neg"]').forEach((el) => {
      el.innerHTML = moyutaiState.customNegative ? moyutaiRenderBilingualPills(moyutaiState.customNegative, { variant: 'neg', maxShow: 36 }) : '';
    });
    const curCharIdx = Number.isInteger(moyutaiState.activeScope) && moyutaiState.chars[moyutaiState.activeScope] ? moyutaiState.activeScope : -1;
    const curChar = curCharIdx >= 0 ? moyutaiState.chars[curCharIdx] : null;
    pane.querySelectorAll('[data-live-pills="charPos"]').forEach((el) => {
      const val = moyutaiGetCharDisplayPrompt(curChar);
      el.innerHTML = val ? moyutaiRenderBilingualPills(val, { maxShow: 30 }) : '';
    });
    pane.querySelectorAll('[data-live-pills="charNeg"]').forEach((el) => {
      const val = String((curChar && curChar.uc) || '').trim();
      el.innerHTML = val ? moyutaiRenderBilingualPills(val, { variant: 'neg', maxShow: 20 }) : '';
    });
    pane.querySelectorAll('[data-live-pills="blk"]').forEach((el) => {
      const b = moyutaiState.blocks.find((x) => x.id === el.dataset.blkId);
      el.innerHTML = b ? moyutaiRenderBilingualPills(b.tagsText, { variant: b.kind === 'negative' ? 'neg' : '', maxShow: 24 }) : '';
    });
  }

  function moyutaiRefreshInspectorPreview() {
    const body = topDoc.getElementById('fg_m_insp_body');
    if (!body || moyutaiState.inspectorOpen !== true) return;
    try {
      const chatu8 = moyutaiInspectChatu8();
      const inspector = moyutaiBuildInspectorPayload(moyutaiState, chatu8);
      body.innerHTML = moyutaiRenderInspectorBody(inspector);
    } catch {}
  }

  function moyutaiRefreshInputPreviews() {
    moyutaiRefreshLivePills();
    moyutaiRefreshInspectorPreview();
  }

  // ==================== 主入口渲染 ====================
  function renderMoyutaiTab() {
    ensureMoyutaiStyles();
    const pane = topDoc.getElementById('fg_pane_moyutai');
    if (!pane) return;

    if (!moyutaiRuntime.eggCatalogLoaded) {
      moyutaiLoadEggCatalog(false).then(() => { if (pane.classList.contains('active') && pane.querySelector('#fg_m_egg_list_box')) renderMoyutaiTab(); });
    }
    if (!moyutaiRuntime.dictionaryStarted) {
      moyutaiRuntime.dictionaryStarted = true;
      moyutaiLoadDictionaries(false).then(moyutaiRefreshDictionaryUi);
    }

    const chatu8 = moyutaiInspectChatu8();
    const inspector = moyutaiBuildInspectorPayload(moyutaiState, chatu8);
    const effBackend = inspector.effBackend || 'novelai';
    const isCross = Boolean(chatu8.available && chatu8.activeMode && effBackend !== chatu8.activeMode);


    const connBadge = !chatu8.available
      ? `<span class="fg-nai-badge err">● 未检测到智绘姬</span>`
      : isCross
        ? `<span class="fg-nai-badge cross">🔀 跨引擎：${moyutaiEscapeHtml(effBackend)}（原 ${moyutaiEscapeHtml(chatu8.activeMode)}）</span>`
        : `<span class="fg-nai-badge ok">● 智绘姬：${moyutaiEscapeHtml(effBackend)}</span>`;

    const curPage = moyutaiState.studioPage || 'pos';
    const hasNeg = Boolean(moyutaiState.customNegative.trim() || moyutaiState.blocks.some((b) => b.kind === 'negative' && b.enabled !== false));
    const navItems = [
      ['pos', '✨ 正面'],
      ['neg', `🚫 负面${hasNeg ? '●' : ''}`],
      ['chars', `👥 角色${moyutaiState.chars.length ? `(${moyutaiState.chars.length})` : ''}`],
      ['assets', '📦 素材'],
      ['config', '⚙️ 配置'],
    ];

    pane.innerHTML = `
      <div class="fg-nai" data-studio-page="${moyutaiEscapeHtml(curPage)}">
        <div class="fg-nai-topbar">
          <div class="fg-nai-topbar-l">
            ${connBadge}
            ${moyutaiRuntime.syncingAll ? `<span class="fg-nai-badge warn" id="fg_m_sync_progress">⏳ ${moyutaiEscapeHtml(moyutaiRuntime.syncProgressText)}</span>` : ''}
          </div>
          <div class="fg-nai-topbar-r">
            <button type="button" class="fg-nb xs gold" id="fg_m_dictionary" data-open-dictionary="current" title="${moyutaiEscapeHtml(moyutaiDictionarySummary())}">📖 词典</button>
            <button type="button" class="fg-nb xs" id="fg_m_sync_all" ${moyutaiRuntime.syncingAll || moyutaiRuntime.dictionaryBusy ? 'disabled' : ''}>☁️ 同步彩蛋和词典</button>
          </div>
        </div>

        <!-- ★ 摸鱼台内部 5 大清爽专属分页（正面 / 负面 / 角色 / 素材 / 配置），手机看图时也常驻一键切回 -->
        <div class="fg-studio-nav">
          ${navItems.map(([k, lbl]) => `
            <button type="button" class="fg-snav-btn${curPage === k ? ' active' : ''}" data-studio-page="${k}">${lbl}</button>
          `).join('')}
        </div>

        ${moyutaiRuntime.genError ? `<div role="alert" style="flex-shrink:0;padding:6px 10px;background:rgba(225,29,72,.12);color:var(--nai-text);font-size:12px;">${moyutaiEscapeHtml(moyutaiRuntime.genError)}</div>` : ''}
        <div class="fg-nai-shell" id="fg_m_shell">
          <div class="fg-nai-col-left" id="fg_m_col_left">
            <div class="fg-left-scroll">
              ${moyutaiRenderMainControls(chatu8, inspector)}
            </div>
            <div class="fg-left-gen-dock">
              <button type="button" class="fg-nai-gen-btn" id="fg_m_gen_btn" style="width:100%;" ${moyutaiRuntime.generating ? 'disabled' : ''}>
                ${moyutaiRuntime.generating ? '⏳ 正在生成...' : '✦ Generate 生成图片'}
              </button>
            </div>
          </div>

          <div class="fg-nai-col-center" id="fg_m_col_center">
            ${moyutaiRenderCanvasColumn(chatu8, inspector)}
          </div>

          ${moyutaiRenderPickerDrawer(chatu8, inspector)}
        </div>

        <!-- 📱 手机吸底固定条：看实发 / 切全屏画布看图 / 大拇指生成 -->
        <div class="fg-mobile-dock">
          <button type="button" class="fg-nb sm" data-open-pick="inspector">👁️ 实发</button>
          <button type="button" class="fg-nb sm ${curPage === 'canvas' ? 'active' : ''}" id="fg_m_mob_jump_canvas">${curPage === 'canvas' ? '✏️ 返回编辑' : `🖼️ 画布${moyutaiRuntime.history.length ? `(${moyutaiRuntime.history.length})` : ''}`}</button>
          <button type="button" class="fg-nai-gen-btn" id="fg_m_mob_gen" style="flex:1;padding:9px 14px;" ${moyutaiRuntime.generating ? 'disabled' : ''}>
            ${moyutaiRuntime.generating ? '⏳ 生成中...' : '✦ Generate 生成'}
          </button>
        </div>
      </div>
    `;

    moyutaiBindEvents(pane, chatu8, inspector);
  }

  // ==================== 事件绑定（含 V5 自由拖拽定位画布） ====================
  function moyutaiBindEvents(pane, chatu8, inspector) {
    pane.querySelector('#fg_m_sync_all')?.addEventListener('click', moyutaiSyncAllCloudPacksAndDict);
    pane.querySelector('#fg_m_sync_empty')?.addEventListener('click', moyutaiSyncAllCloudPacksAndDict);
    pane.querySelector('#fg_m_sync_dict_only')?.addEventListener('click', moyutaiSyncDictionaryOnly);
    const dictFileInput = pane.querySelector('#fg_m_import_dict');
    pane.querySelector('#fg_m_import_dict_btn')?.addEventListener('click', () => dictFileInput?.click());
    dictFileInput?.addEventListener('change', () => {
      const files = Array.from(dictFileInput.files || []);
      dictFileInput.value = '';
      void moyutaiImportDictionaryFiles(files);
    });
    pane.querySelectorAll('[data-open-dictionary]').forEach((button) => {
      button.addEventListener('click', () => {
        const target = button.dataset.openDictionary;
        if (target === 'neg' || (target === 'current' && moyutaiState.studioPage === 'neg')) {
          moyutaiRuntime.tagBankTarget = 'neg';
        } else if (target === 'pos' || moyutaiState.studioPage !== 'assets') {
          moyutaiRuntime.tagBankTarget = 'pos';
        }
        moyutaiState.studioPage = 'assets';
        moyutaiState.assetSubTab = 'tags';
        moyutaiState.pickerTab = '';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_lucky_roll')?.addEventListener('click', moyutaiLuckyRoll);
    pane.querySelector('#fg_m_gen_btn')?.addEventListener('click', moyutaiTriggerGenerate);
    pane.querySelector('#fg_m_mob_gen')?.addEventListener('click', moyutaiTriggerGenerate);
    pane.querySelector('#fg_m_mob_jump_canvas')?.addEventListener('click', () => {
      moyutaiState.studioPage = moyutaiState.studioPage === 'canvas' ? 'pos' : 'canvas';
      moyutaiSaveState();
      renderMoyutaiTab();
    });

    // 5 大专属分页切换 & 素材子页切换
    pane.querySelectorAll('button[data-studio-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.studioPage || 'pos';
        moyutaiState.studioPage = next;
        moyutaiState.pickerTab = '';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-asset-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiState.assetSubTab = btn.dataset.assetSub || 'eggs';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-goto-asset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiState.studioPage = 'assets';
        moyutaiState.assetSubTab = btn.dataset.gotoAsset || 'eggs';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });

    // 统一抽屉开关（实发透视镜用轻弹层，其余自动跳转专属分页）
    pane.querySelectorAll('[data-open-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.openPick || '';
        if (next === 'inspector') {
          moyutaiState.pickerTab = moyutaiState.pickerTab === 'inspector' ? '' : 'inspector';
        } else if (next === 'config') {
          moyutaiState.studioPage = 'config';
          moyutaiState.pickerTab = '';
        } else if (next === 'chars') {
          moyutaiState.studioPage = 'chars';
          moyutaiRuntime.charBankOpen = true;
          moyutaiState.pickerTab = '';
        } else if (['eggs', 'outfits', 'tags', 'styles', 'myblocks'].includes(next)) {
          moyutaiState.studioPage = 'assets';
          moyutaiState.assetSubTab = next;
          moyutaiState.pickerTab = '';
        } else {
          moyutaiState.pickerTab = '';
        }
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_picker_close')?.addEventListener('click', () => {
      moyutaiState.pickerTab = '';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_picker_mask')?.addEventListener('click', (e) => {
      if (e.target && e.target.id === 'fg_m_picker_mask') {
        moyutaiState.pickerTab = '';
        moyutaiSaveState();
        renderMoyutaiTab();
      }
    });

    // 智绘姬同款画风下拉与三框
    pane.querySelector('#fg_m_toggle_style_box')?.addEventListener('click', () => {
      moyutaiState.styleBoxOpen = !moyutaiState.styleBoxOpen;
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_style_preset_sel')?.addEventListener('change', (e) => {
      const v = String(e.target.value || '__follow__');
      if (v === '__follow__') moyutaiState.sandbox.mode = 'follow';
      else if (v === '__custom__') {
        if (moyutaiState.sandbox.mode !== 'custom') {
          moyutaiState.sandbox.fixedPrompt = inspector.style.fixedPrompt;
          moyutaiState.sandbox.fixedPromptEnd = inspector.style.fixedPromptEnd;
          moyutaiState.sandbox.negativePrompt = inspector.style.negativePrompt;
          moyutaiState.sandbox.presetId = inspector.style.presetName;
        }
        moyutaiState.sandbox.mode = 'custom';
        moyutaiState.styleBoxOpen = true;
      } else if (v.startsWith('preset:')) {
        moyutaiState.sandbox.mode = 'preset';
        moyutaiState.sandbox.presetId = v.slice(7);
      }
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_l_style_apply')?.addEventListener('click', () => {
      const lf = pane.querySelector('#fg_m_l_style_front');
      const le = pane.querySelector('#fg_m_l_style_end');
      const ln = pane.querySelector('#fg_m_l_style_neg');
      if (lf) moyutaiState.sandbox.fixedPrompt = lf.value;
      if (le) moyutaiState.sandbox.fixedPromptEnd = le.value;
      if (ln) moyutaiState.sandbox.negativePrompt = ln.value;
      moyutaiState.sandbox.mode = 'custom';
      moyutaiSaveState();
      renderMoyutaiTab();
      if (typeof showToast === 'function') showToast('✓ 已启用沙盒画风三框（不影响智绘姬）');
    });
    pane.querySelector('#fg_m_l_style_follow')?.addEventListener('click', () => {
      moyutaiState.sandbox.mode = 'follow';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_l_style_save')?.addEventListener('click', () => {
      const lf = pane.querySelector('#fg_m_l_style_front');
      const le = pane.querySelector('#fg_m_l_style_end');
      const ln = pane.querySelector('#fg_m_l_style_neg');
      const name = topWin.prompt('另存到本机画风库，请命名：', inspector.style.presetName ? `${inspector.style.presetName}-魔改` : '我的本机画风');
      if (!name) return;
      moyutaiAddMyBlock({
        kind: 'style', title: name,
        tagsText: lf ? lf.value : inspector.style.fixedPrompt,
        fixedPromptEnd: le ? le.value : inspector.style.fixedPromptEnd,
        negativePrompt: ln ? ln.value : inspector.style.negativePrompt,
      });
      if (typeof showToast === 'function') showToast(`⭐ 已存入本机画风库：${name}`);
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_style_show_zh')?.addEventListener('change', (e) => {
      moyutaiState.styleShowZh = Boolean(e.target.checked);
      moyutaiSaveState();
      renderMoyutaiTab();
    });

    // 水平角色标签页切换 + 快捷加空白女/男角色 + 当前角色控制
    pane.querySelectorAll('[data-scope-tab]').forEach((el) => {
      el.addEventListener('click', () => {
        const s = el.dataset.scopeTab;
        moyutaiState.activeScope = s === 'global' ? 'global' : Number(s);
        if (s !== 'global') moyutaiState.activeDragChar = Number(s);
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    const addBlankChar = (gender) => {
      const maxC = moyutaiGetMaxChars(moyutaiState, chatu8);
      if (moyutaiState.chars.length >= maxC) {
        if (typeof showToast === 'function') showToast(`当前模型最多支持 ${maxC} 个角色`, true);
        return;
      }
      const n = moyutaiState.chars.length + 1;
      moyutaiState.chars.push({
        idx: -1, name: gender === 'male' ? `角色${n}(男)` : `角色${n}(女)`, work: '自定义角色',
        gender, ctag: '', appearance: '', body: '', defaultOutfit: '',
        stripDefaultOutfit: true, enabled: true, center: null, uc: '',
        rawOverride: gender === 'male' ? 'boy, ' : 'girl, ', customTags: [],
      });
      moyutaiState.activeScope = moyutaiState.chars.length - 1;
      moyutaiSaveState();
      renderMoyutaiTab();
    };
    pane.querySelector('#fg_m_add_blank_f')?.addEventListener('click', () => addBlankChar('female'));
    pane.querySelector('#fg_m_add_blank_m')?.addEventListener('click', () => addBlankChar('male'));
    pane.querySelector('#fg_m_empty_add_f')?.addEventListener('click', () => addBlankChar('female'));
    pane.querySelector('#fg_m_toggle_char_bank')?.addEventListener('click', () => {
      moyutaiRuntime.charBankOpen = !moyutaiRuntime.charBankOpen;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_empty_open_bank')?.addEventListener('click', () => {
      moyutaiRuntime.charBankOpen = true;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_clear_neg')?.addEventListener('click', () => {
      moyutaiState.customNegative = '';
      moyutaiSaveState(); renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_add_neg_blk')?.addEventListener('click', () => {
      moyutaiState.blocks.push(moyutaiCreateBlock({ kind: 'negative', title: '自定义负面积木', tagsText: '', editingText: true }));
      moyutaiSaveState(); renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_toggle_overview')?.addEventListener('click', () => {
      moyutaiState.showCharOverview = !moyutaiState.showCharOverview;
      moyutaiSaveState(); renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_global_ai_pos')?.addEventListener('change', (e) => {
      moyutaiState.globalAiPosition = Boolean(e.target.checked);
      moyutaiSaveState(); renderMoyutaiTab();
    });

    const curCIdx = Number.isInteger(moyutaiState.activeScope) && moyutaiState.chars[moyutaiState.activeScope] ? moyutaiState.activeScope : -1;
    const curC = curCIdx >= 0 ? moyutaiState.chars[curCIdx] : null;
    pane.querySelector('#fg_m_cur_char_on')?.addEventListener('click', () => { if (curC) { curC.enabled = curC.enabled === false; moyutaiSaveState(); renderMoyutaiTab(); } });
    pane.querySelector('#fg_m_cur_char_strip')?.addEventListener('click', () => { if (curC) { curC.stripDefaultOutfit = !(curC.stripDefaultOutfit !== false); moyutaiSaveState(); renderMoyutaiTab(); } });
    pane.querySelector('#fg_m_cur_char_reset')?.addEventListener('click', () => { if (curC) { curC.rawOverride = ''; moyutaiSaveState(); renderMoyutaiTab(); } });
    pane.querySelector('#fg_m_cur_char_del')?.addEventListener('click', () => {
      if (curCIdx >= 0) {
        moyutaiRebindBlocksAfterCharRemoval(curCIdx);
        moyutaiState.chars.splice(curCIdx, 1);
        moyutaiState.activeScope = moyutaiState.chars.length > 0 ? Math.max(0, curCIdx - 1) : 'global';
        moyutaiSaveState(); renderMoyutaiTab();
      }
    });
    pane.querySelector('#fg_m_cur_char_pos')?.addEventListener('click', () => {
      if (!curC) return;
      if (Array.isArray(curC.center)) curC.center = null;
      else {
        const ci = curCIdx;
        const x = Math.min(0.85, Math.max(0.15, (ci + 1) / (moyutaiState.chars.length + 1)));
        curC.center = [Math.round(x * 100) / 100, 0.5];
        moyutaiState.globalAiPosition = false;
        moyutaiState.v5CanvasOpen = true;
      }
      moyutaiSaveState(); renderMoyutaiTab();
    });

    const bindPrompt = (id, menuId, onInput) => {
      const input = pane.querySelector(id);
      if (!input) return;
      input.addEventListener('input', () => {
        onInput(input.value);
        moyutaiSaveState();
        moyutaiRefreshInputPreviews();
      });
      moyutaiBindAutocomplete(input, pane.querySelector(menuId));
    };
    bindPrompt('#fg_m_pos_ta', '#fg_m_pos_ac', moyutaiSetPositiveText);
    bindPrompt('#fg_m_neg_ta', '#fg_m_neg_ac', (value) => { moyutaiState.customNegative = value; });
    if (curC) {
      bindPrompt('#fg_m_char_pos_ta', '#fg_m_char_pos_ac', (value) => { curC.rawOverride = value; });
      bindPrompt('#fg_m_char_neg_ta', '#fg_m_char_neg_ac', (value) => { curC.uc = value; });
    }
    pane.querySelector('#fg_m_exit_legacy_prompt')?.addEventListener('click', () => {
      moyutaiState.editorMode = 'blocks';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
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

    // 积木操作（含一键拆入正面大框！）
    const findBlk = (id) => moyutaiState.blocks.find((b) => b.id === id);
    pane.querySelector('#fg_m_add_blk')?.addEventListener('click', () => {
      moyutaiState.blocks.push(moyutaiCreateBlock({ kind: 'custom', title: '自定义积木', tagsText: '', editingText: true }));
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelectorAll('[data-blk-unpack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (moyutaiUnpackBlockIntoPrompt(moyutaiState, btn.dataset.blkUnpack)) {
          moyutaiSaveState();
          renderMoyutaiTab();
          if (typeof showToast === 'function') showToast('⬆ 已把该积木原词拆入上方输入框自由混改');
        }
      });
    });
    pane.querySelectorAll('[data-blk-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => { const b = findBlk(btn.dataset.blkToggle); if (b) { b.enabled = b.enabled === false; moyutaiSaveState(); renderMoyutaiTab(); } });
    });
    pane.querySelectorAll('[data-blk-edit]').forEach((btn) => {
      btn.addEventListener('click', () => { const b = findBlk(btn.dataset.blkEdit); if (b) { b.editingText = !b.editingText; moyutaiSaveState(); renderMoyutaiTab(); } });
    });
    pane.querySelectorAll('[data-blk-wup]').forEach((btn) => {
      btn.addEventListener('click', () => { const b = findBlk(btn.dataset.blkWup); if (b) { b.weight = Math.min(2, Math.round((b.weight + 0.1) * 10) / 10); moyutaiSaveState(); renderMoyutaiTab(); } });
    });
    pane.querySelectorAll('[data-blk-wdown]').forEach((btn) => {
      btn.addEventListener('click', () => { const b = findBlk(btn.dataset.blkWdown); if (b) { b.weight = Math.max(0.4, Math.round((b.weight - 0.1) * 10) / 10); moyutaiSaveState(); renderMoyutaiTab(); } });
    });
    pane.querySelectorAll('[data-blk-reset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(btn.dataset.blkReset);
        if (!b) return;
        b.tagsText = b.origTagsText;
        if (Array.isArray(b.origCharGroups)) b.charGroups = [...b.origCharGroups];
        b.isModified = false; b.weight = 1;
        moyutaiSaveState(); renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-blk-save]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(btn.dataset.blkSave);
        if (!b) return;
        const name = topWin.prompt('另存到「⭐ 我的魔改积木库」，请命名：', b.title);
        if (!name) return;
        moyutaiAddMyBlock({ kind: b.kind, title: name, tagsText: b.tagsText, weight: b.weight, charGroups: b.charGroups });
        if (typeof showToast === 'function') showToast(`⭐ 已保存到我的积木库：${name}`);
      });
    });
    pane.querySelectorAll('[data-blk-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = moyutaiState.blocks.findIndex((b) => b.id === btn.dataset.blkUp);
        if (idx > 0) { const [it] = moyutaiState.blocks.splice(idx, 1); moyutaiState.blocks.splice(idx - 1, 0, it); moyutaiSaveState(); renderMoyutaiTab(); }
      });
    });
    pane.querySelectorAll('[data-blk-dn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = moyutaiState.blocks.findIndex((b) => b.id === btn.dataset.blkDn);
        if (idx >= 0 && idx < moyutaiState.blocks.length - 1) { const [it] = moyutaiState.blocks.splice(idx, 1); moyutaiState.blocks.splice(idx + 1, 0, it); moyutaiSaveState(); renderMoyutaiTab(); }
      });
    });
    pane.querySelectorAll('[data-blk-del]').forEach((btn) => {
      btn.addEventListener('click', () => { moyutaiState.blocks = moyutaiState.blocks.filter((b) => b.id !== btn.dataset.blkDel); moyutaiSaveState(); renderMoyutaiTab(); });
    });
    pane.querySelectorAll('[data-blk-target]').forEach((sel) => {
      sel.addEventListener('change', () => { const b = findBlk(sel.dataset.blkTarget); if (b) { b.targetCharIdx = Number(sel.value); moyutaiSaveState(); renderMoyutaiTab(); } });
    });
    pane.querySelectorAll('[data-blk-ta]').forEach((ta) => {
      const id = ta.dataset.blkTa;
      ta.addEventListener('input', () => {
        const block = findBlk(id);
        if (!block) return;
        block.tagsText = ta.value;
        block.isModified = block.tagsText.trim() !== block.origTagsText.trim();
        moyutaiSaveState();
        moyutaiRefreshInputPreviews();
      });
      moyutaiBindAutocomplete(ta, pane.querySelector('[data-blk-ac="' + id + '"]'));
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
        moyutaiSaveState(); renderMoyutaiTab();
      });
    });

    // ★ 分角色手风琴 & V5 自由拖拽定位画布事件
    pane.querySelector('#fg_m_toggle_v5_canvas')?.addEventListener('click', () => {
      moyutaiState.v5CanvasOpen = !moyutaiState.v5CanvasOpen;
      // 首次打开时，如果所有角色都是 AI 自动，给第 1 位自动放个默认坐标点方便直接拖
      if (moyutaiState.v5CanvasOpen && moyutaiState.chars.length > 0 && !moyutaiState.chars.some((c) => Array.isArray(c.center))) {
        moyutaiState.chars.forEach((c, i) => {
          const x = Math.min(0.85, Math.max(0.15, (i + 1) / (moyutaiState.chars.length + 1)));
          c.center = [Math.round(x * 100) / 100, 0.5];
        });
      }
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_clear_chars')?.addEventListener('click', () => {
      moyutaiRebindBlocksAfterCharRemoval(null);
      moyutaiState.chars = []; moyutaiRuntime.expandedCharIdx = -1; moyutaiSaveState(); renderMoyutaiTab();
    });
    pane.querySelectorAll('[data-char-exp]').forEach((el) => {
      el.addEventListener('click', () => {
        const ci = Number(el.dataset.charExp);
        moyutaiRuntime.expandedCharIdx = moyutaiRuntime.expandedCharIdx === ci ? -1 : ci;
        moyutaiState.activeDragChar = ci;
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-char-pos-tog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ci = Number(btn.dataset.charPosTog);
        const c = moyutaiState.chars[ci];
        if (!c) return;
        if (Array.isArray(c.center)) c.center = null;
        else {
          const x = Math.min(0.85, Math.max(0.15, (ci + 1) / (moyutaiState.chars.length + 1)));
          c.center = [Math.round(x * 100) / 100, 0.5];
          moyutaiState.v5CanvasOpen = true;
          moyutaiState.activeDragChar = ci;
        }
        moyutaiSaveState(); renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-char-strip]').forEach((btn) => {
      btn.addEventListener('click', () => { const c = moyutaiState.chars[Number(btn.dataset.charStrip)]; if (c) { c.stripDefaultOutfit = !(c.stripDefaultOutfit !== false); moyutaiSaveState(); renderMoyutaiTab(); } });
    });
    pane.querySelectorAll('[data-char-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delIdx = Number(btn.dataset.charDel);
        moyutaiRebindBlocksAfterCharRemoval(delIdx);
        moyutaiState.chars.splice(delIdx, 1);
        moyutaiRuntime.expandedCharIdx = -1;
        moyutaiSaveState(); renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-char-override]').forEach((inp) => {
      inp.addEventListener('input', () => { const c = moyutaiState.chars[Number(inp.dataset.charOverride)]; if (c) { c.rawOverride = inp.value; moyutaiSaveState(); } });
      inp.addEventListener('blur', () => moyutaiRefreshInputPreviews());
    });
    pane.querySelectorAll('[data-char-uc]').forEach((inp) => {
      inp.addEventListener('input', () => { const c = moyutaiState.chars[Number(inp.dataset.charUc)]; if (c) { c.uc = inp.value; moyutaiSaveState(); } });
      inp.addEventListener('blur', () => moyutaiRefreshInputPreviews());
    });

    // V5 自由拖拽画布交互（鼠标+触屏 Pointer Events）
    const v5Canvas = pane.querySelector('#fg_m_v5_canvas');
    if (v5Canvas) {
      let draggingIdx = -1;
      const applyPos = (clientX, clientY, idx) => {
        const rect = v5Canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = Math.round(Math.min(0.98, Math.max(0.02, (clientX - rect.left) / rect.width)) * 100) / 100;
        const y = Math.round(Math.min(0.98, Math.max(0.02, (clientY - rect.top) / rect.height)) * 100) / 100;
        const c = moyutaiState.chars[idx];
        if (!c) return;
        c.center = [x, y];
        const pin = v5Canvas.querySelector(`[data-v5-pin="${idx}"]`);
        if (pin) {
          pin.style.left = `${(x * 100).toFixed(1)}%`;
          pin.style.top = `${(y * 100).toFixed(1)}%`;
        }
      };
      v5Canvas.querySelectorAll('[data-v5-pin]').forEach((pin) => {
        pin.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          draggingIdx = Number(pin.dataset.v5Pin);
          moyutaiState.activeDragChar = draggingIdx;
          try { v5Canvas.setPointerCapture(e.pointerId); } catch {}
        });
      });
      v5Canvas.addEventListener('pointerdown', (e) => {
        if (e.target === v5Canvas) {
          const idx = Math.min(moyutaiState.chars.length - 1, Math.max(0, moyutaiState.activeDragChar || 0));
          draggingIdx = idx;
          try { v5Canvas.setPointerCapture(e.pointerId); } catch {}
          applyPos(e.clientX, e.clientY, idx);
        }
      });
      v5Canvas.addEventListener('pointermove', (e) => {
        if (draggingIdx >= 0) applyPos(e.clientX, e.clientY, draggingIdx);
      });
      const endDrag = () => {
        if (draggingIdx >= 0) {
          draggingIdx = -1;
          moyutaiSaveState();
          renderMoyutaiTab();
        }
      };
      v5Canvas.addEventListener('pointerup', endDrag);
      v5Canvas.addEventListener('pointercancel', endDrag);
    }

    // 画布 / 灯箱 / 透视镜事件
    pane.querySelector('#fg_m_stage_img')?.addEventListener('click', moyutaiOpenLightbox);
    pane.querySelector('#fg_m_zoom_open')?.addEventListener('click', moyutaiOpenLightbox);
    pane.querySelector('#fg_m_blur_toggle')?.addEventListener('click', () => { moyutaiState.blurResult = !moyutaiState.blurResult; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_set_style_cover')?.addEventListener('click', async () => {
      const active = moyutaiRuntime.history.find((h) => h.id === moyutaiRuntime.activeHistoryId) || moyutaiRuntime.history[0];
      if (!active) return;
      const thumb = await moyutaiCompressImageToThumb(active.imageData, 260);
      if (thumb) {
        moyutaiSaveStyleCover(active.styleName || inspector.style.presetName || '默认', thumb);
        if (typeof showToast === 'function') showToast(`🎨 已设为「${active.styleName || '默认'}」本机封面`);
        renderMoyutaiTab();
      }
    });
    pane.querySelector('#fg_m_cancel_gen')?.addEventListener('click', () => {
      if (typeof moyutaiRuntime.pendingCancelRestore === 'function') moyutaiRuntime.pendingCancelRestore();
      moyutaiRuntime.genError = '已手动取消等待并恢复智绘姬原配置。';
      renderMoyutaiTab();
    });
    pane.querySelectorAll('[data-hist-id]').forEach((btn) => {
      btn.addEventListener('click', () => { moyutaiRuntime.activeHistoryId = btn.dataset.histId; renderMoyutaiTab(); });
    });
    pane.querySelector('#fg_m_insp_toggle')?.addEventListener('click', () => { moyutaiState.inspectorOpen = !moyutaiState.inspectorOpen; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_insp_with_style')?.addEventListener('click', () => { moyutaiState.inspectorWithStyle = true; moyutaiState.inspectorOpen = true; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_insp_raw_only')?.addEventListener('click', () => { moyutaiState.inspectorWithStyle = false; moyutaiState.inspectorOpen = true; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_insp_zh')?.addEventListener('click', () => { moyutaiState.inspectorLang = 'zh'; moyutaiState.inspectorOpen = true; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_insp_en')?.addEventListener('click', () => { moyutaiState.inspectorLang = 'en'; moyutaiState.inspectorOpen = true; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_syntax_mode')?.addEventListener('change', (e) => { moyutaiState.useNaiDivideRoles = e.target.value; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_copy_en')?.addEventListener('click', async () => {
      const latest = moyutaiBuildInspectorPayload(moyutaiState, moyutaiInspectChatu8());
      const txt = moyutaiState.inspectorWithStyle !== false ? latest.fullFinalPrompt : latest.rawBlocksPrompt;
      try { await topWin.navigator.clipboard.writeText(txt || ''); if (typeof showToast === 'function') showToast('📋 已复制纯英文提示词'); } catch {}
    });

    // 抽屉内：搜同人角色
    pane.querySelectorAll('[data-add-char-idx]').forEach((btn) => {
      btn.addEventListener('click', () => moyutaiAddCharacterByIdx(Number(btn.dataset.addCharIdx)));
    });
    const charSearchInp = pane.querySelector('#fg_m_char_search');
    const charSearchRes = pane.querySelector('#fg_m_char_search_res');
    const updateCharSearchDom = () => {
      if (!charSearchRes) return;
      const q = moyutaiRuntime.charSearchQuery.trim().toLowerCase();
      if (!q) { charSearchRes.innerHTML = ''; return; }
      const recs = Array.isArray(records) ? records : [];
      const hits = [];
      for (let i = 0; i < recs.length && hits.length < 24; i++) {
        const r = recs[i];
        if (!r) continue;
        const nm = String(r[0] || '');
        const wk = (r[2] && r[2][0]) || '';
        if (nm.toLowerCase().includes(q) || wk.toLowerCase().includes(q)) hits.push({ idx: i, nm, wk });
      }
      charSearchRes.innerHTML = hits.map((h) => `<button type="button" class="fg-nb sm" data-srch-char="${h.idx}">＋ ${moyutaiEscapeHtml(h.nm)} <span style="opacity:.65;">(${moyutaiEscapeHtml(h.wk)})</span></button>`).join('');
      charSearchRes.querySelectorAll('[data-srch-char]').forEach((b) => {
        b.addEventListener('click', () => { moyutaiAddCharacterByIdx(Number(b.dataset.srchChar)); });
      });
    };
    if (charSearchInp) {
      charSearchInp.addEventListener('input', () => { moyutaiRuntime.charSearchQuery = charSearchInp.value; updateCharSearchDom(); });
      if (moyutaiRuntime.charSearchQuery) updateCharSearchDom();
    }

    // 抽屉内：彩蛋图墙
    pane.querySelectorAll('[data-egg-src]').forEach((btn) => {
      btn.addEventListener('click', () => { moyutaiState.sceneSourceFilter = btn.dataset.eggSrc; moyutaiSaveState(); renderMoyutaiTab(); });
    });
    pane.querySelector('#fg_m_egg_nsfw')?.addEventListener('change', (e) => { moyutaiState.sceneNsfwMode = e.target.value; moyutaiSaveState(); renderMoyutaiTab(); });
    const bindEggTiles = (scope) => {
      scope.querySelectorAll('[data-pick-egg-id]').forEach((tile) => {
        tile.addEventListener('click', () => {
          const found = moyutaiRuntime.eggCatalog.find((e) => String(e.id) === tile.dataset.pickEggId && e.packId === tile.dataset.pickEggPack);
          const spec = moyutaiParseEggToBlockSpec(found);
          if (!spec) return;
          moyutaiState.blocks.push(moyutaiCreateBlock(spec));
          moyutaiSaveState(); renderMoyutaiTab();
          if (typeof showToast === 'function') showToast(`✨ 已挂入彩蛋：${spec.title}`);
        });
      });
    };
    const eggListBox = pane.querySelector('#fg_m_egg_list_box');
    if (eggListBox) bindEggTiles(eggListBox);
    const eggQ = pane.querySelector('#fg_m_egg_q');
    if (eggQ && eggListBox) {
      eggQ.addEventListener('input', () => {
        moyutaiRuntime.eggSearchQuery = eggQ.value;
        eggListBox.innerHTML = moyutaiRenderEggsListHtml();
        bindEggTiles(eggListBox);
      });
    }

    // 抽屉内：服装库
    pane.querySelectorAll('[data-outfit-quick]').forEach((btn) => {
      btn.addEventListener('click', () => { moyutaiRuntime.outfitSearchQuery = btn.dataset.outfitQuick; renderMoyutaiTab(); });
    });
    const bindOutfitBtns = (scope) => {
      scope.querySelectorAll('[data-pick-outfit]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const idx = Number(btn.dataset.pickOutfit);
          const o = outfits[idx];
          if (!o) return;
          btn.disabled = true;
          const tags = await moyutaiLoadOutfitTags(idx, o);
          if (!tags) {
            btn.disabled = false;
            showToast('这套服装没有可用的英文标签', true);
            return;
          }
          moyutaiState.blocks.push(moyutaiCreateBlock({
            kind: 'outfit', title: o[0] || '服装', tagsText: tags, origTagsText: tags,
            targetCharIdx: moyutaiState.chars.length > 0 ? 0 : -1, sourceMeta: { source: o[1] || '服装库' },
          }));
          moyutaiSaveState(); renderMoyutaiTab();
          if (typeof showToast === 'function') showToast(`👗 已穿上服装：${o[0]}`);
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
          const tags = moyutaiParseOutfitPrompt(o);
          if (!q || String(o[0] || '').toLowerCase().includes(q) || String(o[1] || '').toLowerCase().includes(q) || tags.toLowerCase().includes(q)) {
            hits.push({ idx: i, name: String(o[0] || ''), work: String(o[1] || ''), tags });
          }
        }
        outfitList.innerHTML = hits.map((h) => `
          <div class="fg-nai-sec" style="padding:7px 8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <span style="font-weight:700;font-size:12px;">👗 ${moyutaiEscapeHtml(h.name)} <span style="font-size:10.5px;color:var(--nai-muted);font-weight:400;">${moyutaiEscapeHtml(h.work)}</span></span>
              <button type="button" class="fg-nb xs gold" data-pick-outfit="${h.idx}">＋穿上</button>
            </div>
            ${moyutaiRenderBilingualPills(h.tags, { maxShow: 10 })}
          </div>
        `).join('') || `<div style="text-align:center;color:var(--nai-muted);padding:16px;">无匹配服装</div>`;
        bindOutfitBtns(outfitList);
      });
    }

    // 词典分类、搜索与加词使用事件委托，刷新结果时保留搜索焦点。
    const tbCats = pane.querySelector('#fg_m_tb_cats');
    const tbList = pane.querySelector('#fg_m_tb_list');
    const tbQ = pane.querySelector('#fg_m_tb_q');
    const refreshTagResults = () => {
      if (tbCats) tbCats.innerHTML = moyutaiRenderDictionaryCategories();
      if (tbList) tbList.innerHTML = moyutaiRenderDictionaryResults();
    };
    tbCats?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-tb-cat]');
      if (!button) return;
      moyutaiRuntime.tagBankCategory = Number(button.dataset.tbCat);
      moyutaiRuntime.tagBankQuery = '';
      if (tbQ) tbQ.value = '';
      refreshTagResults();
    });
    tbQ?.addEventListener('input', () => {
      moyutaiRuntime.tagBankQuery = tbQ.value;
      refreshTagResults();
    });
    pane.querySelector('#fg_m_tb_target')?.addEventListener('change', (event) => {
      moyutaiRuntime.tagBankTarget = event.target.value === 'neg' ? 'neg' : 'pos';
    });
    tbList?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-tb-add]');
      if (!button) return;
      const tag = button.dataset.tbAdd;
      const negative = moyutaiRuntime.tagBankTarget === 'neg';
      const current = (negative ? moyutaiState.customNegative : moyutaiGetPositiveText()).trim().replace(/[,，]+\s*$/, '').trim();
      if (!current.split(/[,，]/).some((prev) => tagZhNormKey(prev) === tagZhNormKey(tag))) {
        const combined = [current, tag].filter(Boolean).join(', ');
        if (negative) moyutaiState.customNegative = combined;
        else moyutaiSetPositiveText(combined);
        moyutaiSaveState();
        moyutaiRefreshInspectorPreview();
      }
      showToast('已加入' + (negative ? '负面' : '正面') + '提示词 · ' + tag);
    });

    // 抽屉内：画风封面卡 / 我的积木 / 全配置中心
    pane.querySelectorAll('[data-style-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiState.sandbox.mode = 'preset'; moyutaiState.sandbox.presetId = btn.dataset.styleUse;
        moyutaiState.pickerTab = ''; moyutaiSaveState(); renderMoyutaiTab();
        if (typeof showToast === 'function') showToast(`🎨 已借用画风「${btn.dataset.styleUse}」`);
      });
    });
    pane.querySelectorAll('[data-style-fork]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const y = chatu8.yusheMap && chatu8.yusheMap[btn.dataset.styleFork];
        if (!y) return;
        moyutaiState.sandbox.mode = 'custom'; moyutaiState.sandbox.presetId = btn.dataset.styleFork;
        moyutaiState.sandbox.fixedPrompt = y.fixedPrompt; moyutaiState.sandbox.fixedPromptEnd = y.fixedPrompt_end; moyutaiState.sandbox.negativePrompt = y.negativePrompt;
        moyutaiState.styleBoxOpen = true; moyutaiState.pickerTab = ''; moyutaiSaveState(); renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-style-delcover]').forEach((btn) => {
      btn.addEventListener('click', () => { moyutaiDeleteStyleCover(btn.dataset.styleDelcover); renderMoyutaiTab(); });
    });
    pane.querySelectorAll('[data-myblk-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = moyutaiLoadMyBlocks().find((x) => x.id === btn.dataset.myblkUse);
        if (!item) return;
        if (item.kind === 'style') {
          moyutaiState.sandbox.mode = 'custom'; moyutaiState.sandbox.presetId = item.title;
          moyutaiState.sandbox.fixedPrompt = item.tagsText || ''; moyutaiState.sandbox.fixedPromptEnd = item.fixedPromptEnd || ''; moyutaiState.sandbox.negativePrompt = item.negativePrompt || '';
        } else {
          moyutaiState.blocks.push(moyutaiCreateBlock({ kind: item.kind || 'custom', title: item.title, tagsText: item.tagsText, origTagsText: item.tagsText, weight: item.weight || 1, charGroups: item.charGroups || null, origCharGroups: item.charGroups ? [...item.charGroups] : null }));
        }
        moyutaiState.pickerTab = ''; moyutaiSaveState(); renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-myblk-del]').forEach((btn) => {
      btn.addEventListener('click', () => { moyutaiDeleteMyBlock(btn.dataset.myblkDel); renderMoyutaiTab(); });
    });

    pane.querySelectorAll('[data-cfg-view-backend]').forEach((btn) => {
      btn.addEventListener('click', () => { moyutaiState.configSubBackend = btn.dataset.cfgViewBackend; moyutaiSaveState(); renderMoyutaiTab(); });
    });
    pane.querySelector('#fg_m_lock_backend')?.addEventListener('click', () => {
      moyutaiState.sandbox.targetBackend = moyutaiState.configSubBackend || moyutaiGetEffectiveBackend(moyutaiState, chatu8);
      moyutaiSaveState(); renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_unlock_backend')?.addEventListener('click', () => { moyutaiState.sandbox.targetBackend = 'follow'; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelectorAll('[data-cfg-preview-prof]').forEach((btn) => {
      btn.addEventListener('click', () => { const k = btn.dataset.cfgPreviewProf; moyutaiRuntime.previewProfileKey = moyutaiRuntime.previewProfileKey === k ? '' : k; renderMoyutaiTab(); });
    });
    pane.querySelectorAll('[data-cfg-import-prof]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bid = btn.dataset.cfgImportProf; const pname = btn.dataset.profName;
        const pObj = chatu8.backends && chatu8.backends[bid] && chatu8.backends[bid].profiles && chatu8.backends[bid].profiles[pname];
        if (!pObj) return;
        moyutaiState.sandbox = moyutaiImportChatu8ProfileIntoSandbox(moyutaiState.sandbox, bid, pname, pObj);
        moyutaiSaveState(); renderMoyutaiTab();
        if (typeof showToast === 'function') showToast(`📥 已拉入智绘姬档位「${pname}」`);
      });
    });
    pane.querySelectorAll('[data-sb-field]').forEach((el) => {
      const ev = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(ev, () => { moyutaiState.sandbox[el.dataset.sbField] = el.value; moyutaiSaveState(); if (el.tagName === 'SELECT') renderMoyutaiTab(); });
      if (el.tagName !== 'SELECT') el.addEventListener('blur', () => moyutaiRefreshInputPreviews());
    });
    pane.querySelectorAll('[data-sb-nullable]').forEach((el) => {
      el.addEventListener('input', () => { moyutaiState.sandbox[el.dataset.sbNullable] = el.value; moyutaiSaveState(); });
      el.addEventListener('blur', () => moyutaiRefreshInputPreviews());
    });
    pane.querySelector('#fg_m_sb_notrig')?.addEventListener('change', (e) => { moyutaiState.sandbox.disablePromptTriggers = Boolean(e.target.checked); moyutaiSaveState(); });
    pane.querySelector('#fg_m_sb_reset_all')?.addEventListener('click', () => {
      const { mode, presetId, fixedPrompt, fixedPromptEnd, negativePrompt } = moyutaiState.sandbox;
      moyutaiState.sandbox = { ...moyutaiDefaultSandbox(), mode, presetId, fixedPrompt, fixedPromptEnd, negativePrompt };
      moyutaiSaveState(); renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_save_local_prof')?.addEventListener('click', () => {
      const name = topWin.prompt('存为摸鱼台独立方案，请命名：', `摸鱼方案_${new Date().toLocaleTimeString().slice(0, 5)}`);
      if (!name) return;
      moyutaiSaveLocalProfile(name, moyutaiState.sandbox); renderMoyutaiTab();
    });
    pane.querySelectorAll('[data-load-local-prof]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = moyutaiLoadLocalProfiles().find((x) => x.name === btn.dataset.loadLocalProf);
        if (found) { moyutaiState.sandbox = { ...moyutaiDefaultSandbox(), ...found.sandbox }; moyutaiSaveState(); renderMoyutaiTab(); }
      });
    });
    pane.querySelectorAll('[data-del-local-prof]').forEach((btn) => {
      btn.addEventListener('click', () => { moyutaiDeleteLocalProfile(btn.dataset.delLocalProf); renderMoyutaiTab(); });
    });
  }
