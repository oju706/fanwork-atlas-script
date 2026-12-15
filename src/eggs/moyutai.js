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
    tagBankSubCat: -1,
    tagBankTarget: 'pos',
    dictionaryStarted: false,
    dictionaryBusy: false,
    dictionaryMessage: '',
    tagBankQuery: '',
    eggCatalog: [],
    eggCatalogLoaded: false,
    eggCatalogLoading: null,
    eggTotalCount: 0,
    eggCountLoaded: false,
    eggDeepMatchQuery: '',
    eggDeepMatchKeys: null,
    eggDeepSearchSeq: 0,
    syncingAll: false,
    syncProgressText: '',
    pendingCancelRestore: null,
    lightboxOpen: false,
    lightboxZoom: 1,
    lightboxCustomUrl: '',
    lightboxCustomTitle: '',
    previewProfileKey: '',
    expandedCharIdx: -1, // 手风琴式角色精修卡：一次只展开 1 个，18 人也不乱
    posPillsOpen: true,
    canvasGridOpen: false,
    eggCatL1: '',
    eggCatL2: '',
    eggPickerPage: 1,
    tagBankPage: 1,
    quickNegOpen: false,
    quickNegChipsOpen: false,
    styleNegOpen: false,
    moodsOpen: false,
    negPillsOpen: false,
    inheritedNegOpen: false,
    unblurredEggKeys: new Set(),
    activeEggRuby: null,
    luckyConfirmOpen: false,
    charRosterOpen: true,
    promptGuideOpen: false,
    dictCatsOpen: true,
    lightboxPanX: 0,
    lightboxPanY: 0,
    editingBlockId: null,
    editingBlockCgIdx: null,
    pendingOutfitTargetChar: null,
    clearConfirmOpen: false,
    dictSrcFilter: 'all',
    emptyGuideDismissed: false,
    genGuardUntil: 0,
    genGuardTimer: null,
    genLastPointerDownAt: 0,
    genLastPointerType: '',
    genConfirmUntil: 0,
    genConfirmTimer: null,
    lastHadOverlay: false,
    sortScope: '', // '' | 'pos' | 'char'
    sortSelectedId: '',
    flowScope: '', // '' | 'pos' | 'char'
    flowSelectedId: '',
    lastPosCaret: null,
    lastCharCaret: null,
    lastPosSel: null,
    lastCharSel: null,
    blockUndoStack: [], // 最近 15 步积木/正文快照，供一键撤销
    blkInsertOpen: false,
    blkInsertQuery: '',
    blkInsertPos: 'end', // 'start' | 'end'
    sandboxBorrowed: false,
    deferredSaveSettings: false,
  };

  function moyutaiPushBlockUndo(label) {
    try {
      const snap = JSON.stringify({
        blocks: moyutaiState.blocks,
        customExtraPrompt: moyutaiState.customExtraPrompt,
        manualPromptOverride: moyutaiState.manualPromptOverride,
        chars: moyutaiState.chars,
        selectedMoods: moyutaiState.selectedMoods,
        activeAbSlot: moyutaiState.activeAbSlot || '',
      });
      moyutaiRuntime.blockUndoStack.push({ snap, label: String(label || '上一步') });
      if (moyutaiRuntime.blockUndoStack.length > 15) moyutaiRuntime.blockUndoStack.shift();
    } catch {}
  }

  function moyutaiPopBlockUndo() {
    const item = moyutaiRuntime.blockUndoStack.pop();
    if (!item || !item.snap) return null;
    try {
      const parsed = JSON.parse(item.snap);
      if (Array.isArray(parsed.blocks)) moyutaiState.blocks = parsed.blocks;
      if (typeof parsed.customExtraPrompt === 'string') moyutaiState.customExtraPrompt = parsed.customExtraPrompt;
      if (typeof parsed.manualPromptOverride === 'string') moyutaiState.manualPromptOverride = parsed.manualPromptOverride;
      if (Array.isArray(parsed.chars)) moyutaiState.chars = parsed.chars;
      if (Array.isArray(parsed.selectedMoods)) moyutaiState.selectedMoods = parsed.selectedMoods;
      if (typeof parsed.activeAbSlot === 'string') moyutaiState.activeAbSlot = parsed.activeAbSlot;
      moyutaiRuntime.editingBlockId = null;
      moyutaiRuntime.editingBlockCgIdx = null;
      return item.label;
    } catch {
      return null;
    }
  }

  function moyutaiHasBlockingOverlay(state = moyutaiState, rt = moyutaiRuntime) {
    return Boolean(
      (state && state.pickerTab)
      || (rt && (
        rt.editingBlockId
        || rt.activeEggRuby
        || rt.activeTagSheet
        || rt.aspectSheetOpen
        || rt.promptGuideOpen
        || rt.lightboxOpen
      ))
    );
  }

  function moyutaiHasAnyPromptContent(state = moyutaiState) {
    if (!state || typeof state !== 'object') return false;
    if (String(state.manualPromptOverride || '').trim()) return true;
    if (String(state.customExtraPrompt || '').trim()) return true;
    if (Array.isArray(state.selectedMoods) && state.selectedMoods.length > 0) return true;
    if (Array.isArray(state.customTags) && state.customTags.some((t) => t && t.enabled !== false && String(t.inner || '').trim())) return true;
    if (Array.isArray(state.chars) && state.chars.some((c) => c && c.enabled !== false)) return true;
    if (Array.isArray(state.blocks) && state.blocks.some((b) => {
      if (!b || b.enabled === false || b.kind === 'negative') return false;
      if (String(b.tagsText || '').trim()) return true;
      return Array.isArray(b.charGroups) && b.charGroups.some((g) => String(g || '').trim());
    })) return true;
    return false;
  }

  function moyutaiCanGenerate({
    inMoyutai = true,
    modalVisible = true,
    hasBlockingOverlay = false,
    generating = false,
    now = Date.now(),
    guardUntil = 0,
    pointerType = '',
    pointerDownAt = 0,
    hasPromptContent = true,
  } = {}) {
    if (!inMoyutai || !modalVisible) return { ok: false, reason: 'not_visible', message: '' };
    if (hasBlockingOverlay) return { ok: false, reason: 'overlay_open', message: '' };
    if (generating) return { ok: false, reason: 'generating', message: '' };
    if (guardUntil > 0 && now < guardUntil) return { ok: false, reason: 'guard_cooldown', message: '' };
    if (pointerType === 'touch' && guardUntil > 0 && pointerDownAt > 0 && pointerDownAt < guardUntil) {
      return { ok: false, reason: 'stale_touch_gesture', message: '' };
    }
    if (!hasPromptContent) {
      return { ok: false, reason: 'empty_prompt', message: '请先填写正面提示词或启用角色/积木' };
    }
    return { ok: true, reason: '', message: '' };
  }

  function moyutaiSyncGenButtonsVisual() {
    const pane = topDoc.getElementById('fg_pane_moyutai');
    if (!pane) return;
    const now = Date.now();
    const guarded = now < (moyutaiRuntime.genGuardUntil || 0);
    const confirming = !moyutaiRuntime.generating && now < (moyutaiRuntime.genConfirmUntil || 0);
    const btns = pane.querySelectorAll('#fg_m_gen_btn, #fg_m_mob_gen');
    btns.forEach((btn) => {
      btn.classList.toggle('is-guarded', guarded);
      btn.classList.toggle('is-confirming', confirming);
      if (!moyutaiRuntime.generating) {
        if (confirming) {
          btn.textContent = btn.id === 'fg_m_mob_gen' ? '✦ 再点确认生成' : '✦ 再次点击确认生成';
        } else {
          btn.textContent = btn.id === 'fg_m_mob_gen' ? '✦ Generate 生成' : '✦ Generate 生成图片';
        }
      }
    });
  }

  function moyutaiResetGenConfirm() {
    if (moyutaiRuntime.genConfirmTimer) {
      clearTimeout(moyutaiRuntime.genConfirmTimer);
      moyutaiRuntime.genConfirmTimer = null;
    }
    if (moyutaiRuntime.genConfirmUntil) {
      moyutaiRuntime.genConfirmUntil = 0;
      moyutaiSyncGenButtonsVisual();
    }
  }

  function moyutaiArmGenerateGuard(ms = 600) {
    const dur = Math.max(0, Number(ms) || 0);
    if (!dur) return;
    const targetUntil = Date.now() + dur;
    if (targetUntil > (moyutaiRuntime.genGuardUntil || 0)) {
      moyutaiRuntime.genGuardUntil = targetUntil;
    }
    moyutaiResetGenConfirm();
    moyutaiSyncGenButtonsVisual();
    if (moyutaiRuntime.genGuardTimer) clearTimeout(moyutaiRuntime.genGuardTimer);
    moyutaiRuntime.genGuardTimer = setTimeout(() => {
      moyutaiRuntime.genGuardTimer = null;
      moyutaiSyncGenButtonsVisual();
    }, Math.max(16, (moyutaiRuntime.genGuardUntil || 0) - Date.now() + 20));
  }

  function moyutaiHandleGenerateClick(ev) {
    const bd = topDoc.getElementById(BACKDROP_ID);
    const pane = topDoc.getElementById('fg_pane_moyutai');
    const now = Date.now();
    const isKeyboard = Boolean(ev && ev.detail === 0);
    const check = moyutaiCanGenerate({
      inMoyutai: Boolean(typeof activeTab === 'undefined' || activeTab === 'moyutai') && Boolean(!pane || pane.classList.contains('active')),
      modalVisible: Boolean(!bd || bd.classList.contains('open')),
      hasBlockingOverlay: moyutaiHasBlockingOverlay(),
      generating: Boolean(moyutaiRuntime.generating),
      now,
      guardUntil: isKeyboard ? 0 : (moyutaiRuntime.genGuardUntil || 0),
      pointerType: isKeyboard ? '' : (moyutaiRuntime.genLastPointerType || ''),
      pointerDownAt: isKeyboard ? 0 : (moyutaiRuntime.genLastPointerDownAt || 0),
      hasPromptContent: moyutaiHasAnyPromptContent(moyutaiState),
    });
    if (!check.ok) {
      if (check.reason === 'empty_prompt' && check.message && typeof showToast === 'function') {
        showToast(check.message, true);
      }
      return;
    }
    if (cfg && cfg.moyutaiConfirmBeforeGen) {
      if (now >= (moyutaiRuntime.genConfirmUntil || 0)) {
        moyutaiRuntime.genConfirmUntil = now + 3000;
        moyutaiSyncGenButtonsVisual();
        if (moyutaiRuntime.genConfirmTimer) clearTimeout(moyutaiRuntime.genConfirmTimer);
        moyutaiRuntime.genConfirmTimer = setTimeout(() => {
          moyutaiRuntime.genConfirmTimer = null;
          moyutaiRuntime.genConfirmUntil = 0;
          moyutaiSyncGenButtonsVisual();
        }, 3020);
        return;
      }
      moyutaiResetGenConfirm();
    }
    void moyutaiTriggerGenerate();
  }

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
        if (!Array.isArray(blk.charGroupTargets)) {
          blk.charGroupTargets = blk.charGroups.map((_, gi) => gi);
        }
        if (removedIdx === null) {
          blk.charGroupTargets = blk.charGroupTargets.map(() => -2);
        } else if (removedIdx >= 0) {
          blk.charGroupTargets = blk.charGroupTargets.map((t) => {
            if (t === removedIdx) return -2;
            if (t > removedIdx) return t - 1;
            return t;
          });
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
      const lookupInfo = typeof tagZhLookup === 'function' ? tagZhLookup(en) : null;
      const zh = lookupInfo && typeof lookupInfo === 'object' ? (lookupInfo.zh || '') : String(lookupInfo || '');
      const w = Number(tok.weight);
      const wBadge = (Number.isFinite(w) && Math.abs(w - 1) > 0.01)
        ? `<span class="fg-pill-w">${Math.round(w * 100) / 100}x</span>`
        : '';
      const delBtn = o.removableAttr
        ? `<span class="fg-pill-x" ${o.removableAttr}="${idx}" title="移除此词">×</span>`
        : '';
      const labelHtml = zh
        ? `<span class="fg-pill-zh" style="user-select:none;-webkit-user-select:none;">${moyutaiEscapeHtml(zh)}</span><span class="fg-pill-en">${moyutaiEscapeHtml(en)}</span>`
        : `<span class="fg-pill-en" style="color:var(--nai-text);font-size:11px;">${moyutaiEscapeHtml(en)}</span>`;
      if (o.addable) {
        const rawTok = moyutaiFormatTokenEn(tok) || en;
        return `<button type="button" class="fg-pill${extraClass} clickable" data-single-tag="${moyutaiEscapeHtml(rawTok)}" title="点此单独加入英文词：${moyutaiEscapeHtml(rawTok)}">${wBadge}${labelHtml}<span style="font-size:10px;opacity:.6;margin-left:2px;user-select:none;">＋</span></button>`;
      }
      if (o.blkPickId) {
        const rawTok = moyutaiFormatTokenEn(tok) || en;
        return `<span class="fg-pill${extraClass}"><span class="fg-pill-pick" data-blk-picktok="${moyutaiEscapeHtml(o.blkPickId)}" data-tok-idx="${idx}" title="点此把「${moyutaiEscapeHtml(rawTok)}」单独放入正文">${wBadge}<span class="fg-pill-plus">＋</span>${labelHtml}</span>${delBtn}</span>`;
      }
      return `<span class="fg-pill${extraClass}${o.clickable ? ' clickable' : ''}" title="${moyutaiEscapeHtml(zh ? `${zh} (${en})` : en)}">${wBadge}${labelHtml}${delBtn}</span>`;
    }).join('');
    const moreHtml = tokens.length > maxShow ? `<span class="fg-pill${extraClass}">+${tokens.length - maxShow} 条</span>` : '';
    return `<div class="fg-pills-wrap">${html}${moreHtml}</div>`;
  }

  // 三级优先级短语中文对照（条目自带精翻 > 词典/导入短语表 > 留空），每条英文最多1行中文，未来上传翻译无缝升级不重复
  function moyutaiLookupPhraseZh(en, idx, eggObj) {
    const cleanEn = String(en || '').trim();
    if (!cleanEn) return '';
    const norm = typeof tagZhNormKey === 'function' ? tagZhNormKey(cleanEn) : cleanEn.toLowerCase();
    const zm = eggObj && (eggObj.zhMap || eggObj.zhTags);
    if (zm) {
      if (Array.isArray(zm) && typeof zm[idx] === 'string' && zm[idx].trim()) return zm[idx].trim();
      if (typeof zm === 'object') {
        const direct = zm[cleanEn] || zm[cleanEn.toLowerCase()] || zm[norm];
        if (typeof direct === 'string' && direct.trim()) return direct.trim();
      }
    }
    const lookupInfo = typeof tagZhLookup === 'function' ? tagZhLookup(cleanEn) : null;
    const zh = lookupInfo && typeof lookupInfo === 'object' ? (lookupInfo.zh || '') : String(lookupInfo || '');
    return zh && zh !== cleanEn ? zh : '';
  }

  function moyutaiRenderEggRubyHtml(eggObj) {
    const rawText = String((eggObj && (eggObj.tags || eggObj.prompt)) || '').trim();
    if (!rawText) return `<div style="font-size:11.5px;color:var(--nai-muted);padding:8px;text-align:center;">暂无可拆解词条</div>`;
    const tokens = typeof tagZhSplitTokens === 'function'
      ? tagZhSplitTokens(rawText)
      : rawText.split(',').map((t) => ({ inner: t.trim(), weight: 1 })).filter((t) => t.inner);
    if (!tokens.length) return '';
    return `
      <div class="fg-ruby-box">
        ${tokens.slice(0, 120).map((tok, idx) => {
          const en = String(tok.inner || '').trim();
          const fullEn = moyutaiFormatTokenEn(tok) || en;
          const zh = moyutaiLookupPhraseZh(en, idx, eggObj);
          return `
            <button type="button" class="fg-ruby-tok" data-single-tag="${moyutaiEscapeHtml(fullEn)}" title="点此单独加入英文词：${moyutaiEscapeHtml(fullEn)}">
              <span class="fg-ruby-en">${moyutaiEscapeHtml(fullEn)}</span>
              ${zh ? `<span class="fg-ruby-zh">${moyutaiEscapeHtml(zh)}</span>` : ''}
            </button>`;
        }).join('')}
      </div>`;
  }

  function moyutaiRenderEggRubyModal() {
    const e = moyutaiRuntime.activeEggRuby;
    if (!e) return '';
    const negText = String(e.negative || '').trim();
    return `
      <div class="fg-egg-ruby-mask" id="fg_m_egg_ruby_mask">
        <div class="fg-egg-ruby-sheet">
          <div class="fg-egg-ruby-hd">
            <div style="min-width:0;">
              <div style="font-size:14px;font-weight:800;color:var(--nai-text);">${moyutaiEscapeHtml(e.title || '彩蛋词条详情')}</div>
              <div style="font-size:11px;color:var(--nai-muted);margin-top:2px;">${moyutaiEscapeHtml(e.pathName || e.packName || '')}${e.authors ? ` · ${moyutaiEscapeHtml(e.authors)}` : ''}</div>
            </div>
            <div style="display:flex;gap:5px;flex-shrink:0;">
              ${e.thumbUrl ? `<button type="button" class="fg-nb xs" id="fg_m_egg_ruby_zoom">🔍 看大图</button>` : ''}
              <button type="button" class="fg-nb xs" id="fg_m_egg_ruby_close">✕ 关闭</button>
            </div>
          </div>
          <div class="fg-egg-ruby-acts">
            <button type="button" class="fg-nb xs gold" id="fg_m_egg_ruby_add">＋整组叠积木</button>
            <button type="button" class="fg-nb xs" id="fg_m_egg_ruby_replace">↻整组换场景</button>
            <button type="button" class="fg-nb xs" id="fg_m_egg_ruby_copy">📋 复制纯英文</button>
            <span style="font-size:10.5px;color:var(--nai-muted);margin-left:auto;">点任意词块单独加词</span>
          </div>
          <div class="fg-egg-ruby-body">
            ${e.note ? `<div class="fg-egg-note-box">📝 <b>法典备注 / 参数</b>：${moyutaiEscapeHtml(e.note)}</div>` : ''}
            <div style="font-size:11.5px;font-weight:700;color:var(--nai-text);">✨ 主场景提示词对照（中文仅展示，绝不误发）</div>
            ${moyutaiRenderEggRubyHtml(e)}
            ${Array.isArray(e.charSlots) && e.charSlots.some((s) => String(s || '').trim()) ? `
              <div style="font-size:11.5px;font-weight:700;color:var(--nai-accent,#ec4899);margin-top:4px;">👥 多角色分槽词（共 ${e.charSlots.filter((s) => String(s || '').trim()).length} 个角色位 · 叠积木时自动补齐角色位）</div>
              ${e.charSlots.map((slotTxt, si) => {
                const st = String(slotTxt || '').trim();
                if (!st) return '';
                return `
                  <div style="font-size:11px;font-weight:700;color:${MOYUTAI_CHAR_COLORS[si % MOYUTAI_CHAR_COLORS.length]};">● 角色 ${si + 1} 专属词</div>
                  ${moyutaiRenderEggRubyHtml({ tags: st })}
                `;
              }).join('')}
            ` : ''}
            ${negText ? `
              <div style="font-size:11.5px;font-weight:700;color:#e11d48;margin-top:4px;">🚫 自带负面词</div>
              <div style="font-size:11.5px;font-family:ui-monospace,monospace;padding:8px;border-radius:8px;background:var(--nai-card);border:1px solid var(--nai-border);color:var(--nai-muted);word-break:break-word;">${moyutaiEscapeHtml(negText)}</div>
            ` : ''}
          </div>
        </div>
      </div>`;
  }


  function moyutaiGetTagSheetTarget(targetKey) {
    const curCharIdx = Number.isInteger(moyutaiState.activeScope) && moyutaiState.chars[moyutaiState.activeScope] ? moyutaiState.activeScope : -1;
    const curChar = curCharIdx >= 0 ? moyutaiState.chars[curCharIdx] : null;
    if (targetKey === 'pos') {
      return {
        key: 'pos',
        title: '✨ 正面主提示词译文',
        variant: 'pos',
        getText: () => String(moyutaiGetPositiveText() || ''),
        setText: (v) => { moyutaiSetPositiveText(v); },
      };
    }
    if (targetKey === 'neg') {
      return {
        key: 'neg',
        title: '🚫 负面提示词译文',
        variant: 'neg',
        getText: () => String(moyutaiState.customNegative || ''),
        setText: (v) => { moyutaiState.customNegative = v; },
      };
    }
    if (targetKey === 'charPos' && curChar) {
      return {
        key: 'charPos',
        title: `👤 角色 ${curCharIdx + 1}（${curChar.name || '未命名'}）正面译文`,
        variant: 'pos',
        getText: () => String(moyutaiGetCharDisplayPrompt(curChar) || ''),
        setText: (v) => { curChar.rawOverride = v; },
      };
    }
    if (targetKey === 'charNeg' && curChar) {
      return {
        key: 'charNeg',
        title: `🚫 角色 ${curCharIdx + 1}（${curChar.name || '未命名'}）负面 UC 译文`,
        variant: 'neg',
        getText: () => String(curChar.uc || ''),
        setText: (v) => { curChar.uc = v; },
      };
    }
    return null;
  }

  function moyutaiRenderPromptGuideModal() {
    if (!moyutaiRuntime.promptGuideOpen) return '';
    return `
      <div class="fg-egg-ruby-mask" id="fg_m_prompt_guide_mask">
        <div class="fg-egg-ruby-sheet">
          <div class="fg-egg-ruby-hd">
            <div style="font-size:13.5px;font-weight:800;color:var(--nai-text);">📖 主画面与角色区写词顺序指南</div>
            <button type="button" class="fg-nb xs" id="fg_m_prompt_guide_close">✕ 关闭</button>
          </div>
          <div class="fg-egg-ruby-body" style="display:flex;flex-direction:column;gap:8px;">
            <div class="fg-guide-box">
              <div class="fg-guide-title">🔗 完整发送拼接顺序</div>
              <div class="fg-guide-flow">
                <span>顶栏🎨前置画风</span> → <b>① 主画面（正面大框 + 积木）</b> → <b>② 角色区（按槽位 1..N）</b> → <span>顶栏🎨后置画质</span>
              </div>
              <div class="fg-guide-tip">随时点底栏 <b>👁️ 实发</b> 可透视最终发给生图模型的真实英文原文。</div>
            </div>

            <div class="fg-guide-box">
              <div class="fg-guide-title">🖼️ ① 主画面写什么 & 顺序</div>
              <ol class="fg-guide-ol">
                <li><b>人数与镜头构图</b>：如 <code>1girl / 2girls, upper body, from above</code></li>
                <li><b>场景与背景</b>：如 <code>classroom, sunset</code></li>
                <li><b>全局光影氛围</b>：如 <code>cinematic lighting, soft bloom</code>（或直接点 <b>✨氛围</b>）</li>
                <li><b>多人互动与全局动作</b>：如 <code>holding hands, hugging</code>（画风与画质词已由顶栏自动包好，无需手写）</li>
              </ol>
            </div>

            <div class="fg-guide-box">
              <div class="fg-guide-title">👥 ② 角色区写什么 & 顺序</div>
              <ol class="fg-guide-ol">
                <li><b>性别 + 角色名与作品名</b>：从 19 万同人库选人会自动填好</li>
                <li><b>外貌发色瞳色</b>：如 <code>long silver hair, blue eyes</code></li>
                <li><b>服装与配饰</b>：默认已脱原服，可直接点素材挂换装</li>
                <li><b>该角色专属表情与动作</b>：如 <code>blushing, smiling, peace sign</code></li>
                <li><b>站位坐标</b>：默认 AI 自动，多人可在画布点 <b>📍站位</b> 拖点定位</li>
              </ol>
            </div>

            <div class="fg-guide-box is-pin">
              <div class="fg-guide-title">💡 新手 3 条避坑</div>
              <ul class="fg-guide-ul">
                <li>多人同框时把外貌与换装放进各自<b>角色区</b>，绝不串色串服。</li>
                <li>主画面里写的人数（如 <code>2girls</code>）要和当前启用的角色数一致。</li>
                <li>想偷懒直接点 <b>🎲 盲盒</b>，一键按 3 档权重自动配齐角色、场景与服装。</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function moyutaiRenderTagSheetModal() {
    const key = moyutaiRuntime.activeTagSheet;
    if (!key) return '';
    const info = moyutaiGetTagSheetTarget(key);
    if (!info) return '';
    const rawText = info.getText().trim();
    const tokens = rawText
      ? (typeof tagZhSplitTokens === 'function'
        ? tagZhSplitTokens(rawText)
        : rawText.split(',').map((t) => ({ inner: t.trim(), weight: 1 })).filter((t) => t.inner))
      : [];
    const isNeg = info.variant === 'neg';
    const bodyHtml = tokens.length
      ? `<div class="fg-ruby-box">
          ${tokens.slice(0, 300).map((tok, idx) => {
            const en = String(tok.inner || '').trim();
            const fullEn = moyutaiFormatTokenEn(tok) || en;
            const lookupInfo = typeof tagZhLookup === 'function' ? tagZhLookup(en) : null;
            const zh = lookupInfo && typeof lookupInfo === 'object' ? (lookupInfo.zh || '') : String(lookupInfo || '');
            const w = Number(tok.weight);
            const wBadge = (Number.isFinite(w) && Math.abs(w - 1) > 0.01)
              ? `<span class="fg-pill-w">${Math.round(w * 100) / 100}x</span>`
              : '';
            return `
              <div class="fg-sheet-tok${isNeg ? ' neg' : ''}">
                <div class="fg-sheet-tok-main">
                  <div class="fg-sheet-tok-top">${wBadge}<span class="fg-ruby-en">${moyutaiEscapeHtml(fullEn)}</span></div>
                  ${zh && zh !== en ? `<span class="fg-ruby-zh">${moyutaiEscapeHtml(zh)}</span>` : ''}
                </div>
                <button type="button" class="fg-sheet-tok-x" data-sheet-deltok="${idx}" title="移除此词：${moyutaiEscapeHtml(fullEn)}">×</button>
              </div>`;
          }).join('')}
        </div>`
      : `<div style="font-size:12px;color:var(--nai-muted);padding:18px;text-align:center;">当前输入框为空，暂无词条可翻译</div>`;

    return `
      <div class="fg-egg-ruby-mask" id="fg_m_tag_sheet_mask">
        <div class="fg-egg-ruby-sheet">
          <div class="fg-egg-ruby-hd">
            <div style="min-width:0;">
              <div style="font-size:14px;font-weight:800;color:var(--nai-text);">${moyutaiEscapeHtml(info.title)}</div>
              <div style="font-size:11px;color:var(--nai-muted);margin-top:2px;">共 ${tokens.length} 词 · 中文仅作参考绝不误发，点 × 可直接删除该词</div>
            </div>
            <button type="button" class="fg-nb xs" id="fg_m_tag_sheet_close">✕ 关闭</button>
          </div>
          <div class="fg-egg-ruby-acts">
            <button type="button" class="fg-nb xs" id="fg_m_tag_sheet_copy" ${tokens.length ? '' : 'disabled'}>📋 复制纯英文</button>
            <span style="font-size:10.5px;color:var(--nai-muted);margin-left:auto;">${rawText.length} 字符</span>
          </div>
          <div class="fg-egg-ruby-body">
            ${bodyHtml}
          </div>
        </div>
      </div>`;
  }

  function moyutaiPickSingleBlockTag(blkId, tokIdx) {
    const b = moyutaiState.blocks.find((x) => x.id === blkId);
    if (!b) return;
    const toks = typeof tagZhSplitTokens === 'function'
      ? tagZhSplitTokens(b.tagsText || '')
      : String(b.tagsText || '').split(',').map((s) => ({ inner: s.trim(), weight: 1 })).filter((t) => t.inner);
    const tok = toks[tokIdx];
    if (!tok) return;
    const fullEn = String(moyutaiFormatTokenEn(tok) || tok.inner || '').replace(/[\u4e00-\u9fff]+/g, '').trim().replace(/^[,，\s]+|[,，\s]+$/g, '');
    if (!fullEn) return;
    const normTarget = typeof tagZhNormKey === 'function' ? tagZhNormKey(fullEn) : fullEn.toLowerCase();
    const hasDup = (txt) => String(txt || '').split(/[,，\n]/).some((p) => (typeof tagZhNormKey === 'function' ? tagZhNormKey(p) : p.trim().toLowerCase()) === normTarget);
    const appendTag = (txt) => {
      const clean = String(txt || '').trim().replace(/[,，]+\s*$/, '').trim();
      return [clean, fullEn].filter(Boolean).join(', ');
    };

    if (b.targetCharIdx >= 0 && moyutaiState.chars[b.targetCharIdx]) {
      const c = moyutaiState.chars[b.targetCharIdx];
      const cur = moyutaiGetCharDisplayPrompt(c);
      if (!hasDup(cur)) {
        c.rawOverride = appendTag(cur);
        moyutaiSaveState();
        moyutaiRefreshInputPreviews();
        showToast(`已单独放入角色${b.targetCharIdx + 1} · ${fullEn}`);
      } else {
        showToast(`角色${b.targetCharIdx + 1}已有 · ${fullEn}`);
      }
      return;
    }
    if (b.kind === 'negative') {
      const cur = String(moyutaiState.customNegative || '');
      if (!hasDup(cur)) {
        moyutaiState.customNegative = appendTag(cur);
        moyutaiSaveState();
        moyutaiRefreshInputPreviews();
        showToast(`已单独放入负面 · ${fullEn}`);
      } else {
        showToast(`负面已有 · ${fullEn}`);
      }
      return;
    }
    const cur = String(moyutaiGetPositiveText() || '');
    if (!hasDup(cur)) {
      moyutaiSetPositiveText(appendTag(cur));
      const posTa = topDoc.getElementById('fg_m_pos_ta');
      if (posTa) posTa.value = moyutaiGetPositiveText();
      moyutaiSaveState();
      moyutaiRefreshInputPreviews();
      showToast(`已单独放入正文 · ${fullEn}`);
    } else {
      showToast(`正文已有 · ${fullEn}`);
    }
  }


  function moyutaiRenderAspectSheetModal() {
    if (!moyutaiRuntime.aspectSheetOpen) return '';
    const active = moyutaiGetActiveAspect(moyutaiState);
    const cw = Math.max(256, Math.min(2048, Number(moyutaiState.customW) || 832));
    const ch = Math.max(256, Math.min(2048, Number(moyutaiState.customH) || 1216));
    const makeFrameStyle = (w, h) => {
      if (!w || !h) return 'width:20px;height:20px;border-style:dashed;';
      const maxS = 24;
      const ratio = w / h;
      const fw = ratio >= 1 ? maxS : Math.max(10, Math.round(maxS * ratio));
      const fh = ratio <= 1 ? maxS : Math.max(10, Math.round(maxS / ratio));
      return `width:${fw}px;height:${fh}px;`;
    };
    return `
      <div class="fg-egg-ruby-mask" id="fg_m_asp_mask">
        <div class="fg-egg-ruby-sheet fg-asp-sheet">
          <div class="fg-egg-ruby-hd">
            <div style="min-width:0;">
              <div style="font-size:14px;font-weight:800;color:var(--nai-text);">📐 生成图片分辨率</div>
              <div style="font-size:11px;color:var(--nai-muted);margin-top:2px;">仅摸鱼台出图临时生效，出图后自动恢复智绘姬原设置</div>
            </div>
            <button type="button" class="fg-nb xs" id="fg_m_asp_close">✕ 关闭</button>
          </div>
          <div class="fg-egg-ruby-body">
            <div class="fg-asp-grid">
              ${MOYUTAI_ASPECTS.map((a) => `
                <button type="button" class="fg-asp-card${a.id === 'follow' ? ' full' : ''}${active.id === a.id ? ' active' : ''}" data-pick-aspect="${a.id}">
                  <span class="fg-asp-frame-wrap"><span class="fg-asp-frame" style="${makeFrameStyle(a.w, a.h)}"></span></span>
                  <span style="min-width:0;display:flex;flex-direction:column;gap:2px;">
                    <span style="font-size:12px;font-weight:800;color:var(--nai-text);">${moyutaiEscapeHtml(a.label)}</span>
                    <span style="font-size:10.5px;color:var(--nai-muted);">${moyutaiEscapeHtml(a.desc)}</span>
                  </span>
                </button>
              `).join('')}
            </div>
            <div class="fg-asp-custom-row">
              <span style="font-size:11px;font-weight:700;color:var(--nai-text);white-space:nowrap;">自定义</span>
              <input type="number" id="fg_m_asp_cw" min="256" max="2048" step="64" value="${cw}" aria-label="宽" />
              <button type="button" class="fg-nb xs" id="fg_m_asp_swap" title="交换宽高">⇄</button>
              <input type="number" id="fg_m_asp_ch" min="256" max="2048" step="64" value="${ch}" aria-label="高" />
              <button type="button" class="fg-nb xs ${active.id === 'custom' ? 'active' : 'gold'}" id="fg_m_asp_apply" style="margin-left:auto;">应用</button>
            </div>
            <div style="font-size:10.5px;color:var(--nai-muted);">提示：自定义宽高会自动对齐 64 的倍数（256–2048）。选「跟随智绘姬」则完全沿用智绘姬当前画幅。</div>
          </div>
        </div>
      </div>`;
  }

  function moyutaiSoftCleanBlockTags(blkId) {
    const b = moyutaiState.blocks.find((x) => x.id === blkId);
    if (!b || !b.tagsText) return;
    const toks = typeof tagZhSplitTokens === 'function'
      ? tagZhSplitTokens(b.tagsText)
      : String(b.tagsText).split(',').map((s) => ({ inner: s.trim(), weight: 1 })).filter((t) => t.inner);
    if (!toks.length) return;
    const kept = [];
    let removed = 0;
    for (const tok of toks) {
      const full = moyutaiFormatTokenEn(tok) || String(tok.inner || '').trim();
      const norm = String(tok.inner || '').toLowerCase().replace(/_/g, ' ').trim();
      const isArtistOrQual = EGG_QUAL_SET.has(norm) || /^year\s*20\d\d$/i.test(norm) || /(?:^|\b)artist\s*:/i.test(full);
      const isApp = EGG_HAIR_EYE_RE.test(norm) || EGG_HAIR_EYE_CN_RE.test(norm);
      if (isArtistOrQual || isApp) {
        removed++;
        continue;
      }
      kept.push(full);
    }
    if (removed === 0) {
      showToast('未检测到画师 / 画质 / 发色瞳色词');
      return;
    }
    if (!kept.length) {
      showToast('全部词条均属画师/外貌类，已保留原串防止洗空');
      return;
    }
    b.tagsText = kept.join(', ');
    b.isModified = b.tagsText.trim() !== String(b.origTagsText || '').trim();
    moyutaiSaveState();
    renderMoyutaiTab();
    showToast(`🧹 已剔除 ${removed} 个画师/画质/外貌词（点「↺原版」可恢复）`);
  }

  function moyutaiAppendSingleEnglishTag(rawTag) {
    const tag = String(rawTag || '').replace(/[\u4e00-\u9fff]+/g, '').trim().replace(/^[,，\s]+|[,，\s]+$/g, '');
    if (!tag) return;
    const curPage = moyutaiState.studioPage;
    if (curPage === 'neg') {
      const cur = String(moyutaiState.customNegative || '').trim().replace(/[,，]+\s*$/, '').trim();
      if (!cur.split(/[,，\n]/).some((p) => tagZhNormKey(p) === tagZhNormKey(tag))) {
        moyutaiState.customNegative = [cur, tag].filter(Boolean).join(', ');
        moyutaiSaveState();
        moyutaiRefreshInputPreviews();
      }
      showToast('已单独加入负面 · ' + tag);
      return;
    }
    const cur = String(moyutaiGetPositiveText() || '').trim().replace(/[,，]+\s*$/, '').trim();
    if (!cur.split(/[,，\n]/).some((p) => tagZhNormKey(p) === tagZhNormKey(tag))) {
      moyutaiSetPositiveText([cur, tag].filter(Boolean).join(', '));
      moyutaiSaveState();
      moyutaiRefreshInputPreviews();
    }
    showToast('已单独加入正面 · ' + tag);
  }

  // ==================== 云端彩蛋轻量目录头加载与按需分片补水 ====================
  async function moyutaiRefreshEggManifestCount(force = false) {
    if (moyutaiRuntime.eggCountLoaded && !force) return moyutaiRuntime.eggTotalCount;
    let sum = 0;
    try {
      const manifests = await eggIdbGetAllManifests();
      for (const mf of manifests.values()) {
        sum += Math.max(0, Number(mf && mf.count) || 0);
      }
    } catch {}
    moyutaiRuntime.eggTotalCount = moyutaiRuntime.eggCatalogLoaded ? moyutaiRuntime.eggCatalog.length : sum;
    moyutaiRuntime.eggCountLoaded = true;
    return moyutaiRuntime.eggTotalCount;
  }

  async function moyutaiLoadEggCatalog(force) {
    if (moyutaiRuntime.eggCatalogLoaded && !force) return moyutaiRuntime.eggCatalog;
    if (moyutaiRuntime.eggCatalogLoading && !force) return moyutaiRuntime.eggCatalogLoading;
    const job = (async () => {
      const list = [];
      let sliceT0 = performance.now();
      try {
        const manifests = await eggIdbGetAllManifests();
        for (const mf of manifests.values()) {
          for (let i = 0; i < (mf.shards || []).length; i++) {
            const rows = await eggIdbGetShard(mf.packId, i);
            for (let rIdx = 0; rIdx < rows.length; rIdx++) {
              const row = rows[rIdx];
              if (eggIsValidEntryRow(row)) {
                list.push(typeof eggRowToHeader === 'function' ? eggRowToHeader(mf, row, i, rIdx) : eggRowToObj(mf, row));
              }
            }
            if (performance.now() - sliceT0 >= 10) {
              await new Promise((r) => setTimeout(r, 0));
              if (typeof isDestroyed !== 'undefined' && isDestroyed) break;
              sliceT0 = performance.now();
            }
          }
        }
      } catch {} finally {
        if (typeof clearEggShardCache === 'function') clearEggShardCache();
      }
      moyutaiRuntime.eggCatalog = list;
      moyutaiRuntime.eggTotalCount = list.length;
      moyutaiRuntime.eggCountLoaded = true;
      moyutaiRuntime.eggCatalogLoaded = true;
      moyutaiRuntime.eggCatalogLoading = null;
      return list;
    })();
    moyutaiRuntime.eggCatalogLoading = job;
    return job;
  }

  async function moyutaiResolveEggEntry(item) {
    if (!item || !item._headerOnly) return item;
    try {
      const manifests = await eggIdbGetAllManifests();
      const mf = manifests.get(item.packId);
      if (!mf) return item;
      const rows = await eggIdbGetShard(item.packId, Number(item._shardIdx) || 0);
      let row = rows[Number(item._rowIdx) || 0];
      if (!Array.isArray(row) || String(row[0]) !== String(item.id)) {
        row = rows.find((r) => Array.isArray(r) && String(r[0]) === String(item.id));
      }
      if (row && eggIsValidEntryRow(row)) return eggRowToObj(mf, row);
    } catch {}
    return item;
  }

  async function moyutaiSearchEggsDeepAsync(rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (q.length < 2) {
      moyutaiRuntime.eggDeepMatchQuery = '';
      moyutaiRuntime.eggDeepMatchKeys = null;
      return null;
    }
    if (moyutaiRuntime.eggDeepMatchQuery === q && moyutaiRuntime.eggDeepMatchKeys) {
      return moyutaiRuntime.eggDeepMatchKeys;
    }
    const seq = ++moyutaiRuntime.eggDeepSearchSeq;
    const hitKeys = new Set();
    let sliceT0 = performance.now();
    try {
      const manifests = await eggIdbGetAllManifests();
      for (const mf of manifests.values()) {
        for (let i = 0; i < (mf.shards || []).length; i++) {
          if (seq !== moyutaiRuntime.eggDeepSearchSeq || (typeof isDestroyed !== 'undefined' && isDestroyed)) return null;
          const rows = await eggIdbGetShard(mf.packId, i);
          for (let rIdx = 0; rIdx < rows.length; rIdx++) {
            const r = rows[rIdx];
            if (!Array.isArray(r)) continue;
            const tagsStr = String(r[6] || '');
            const slotsStr = Array.isArray(r[7]) ? r[7].join(' ') : '';
            const noteStr = typeof r[12] === 'string' ? r[12] : '';
            if (
              (tagsStr && tagsStr.toLowerCase().includes(q)) ||
              (slotsStr && slotsStr.toLowerCase().includes(q)) ||
              (noteStr && noteStr.toLowerCase().includes(q))
            ) {
              hitKeys.add(`${mf.packId}::${r[0]}`);
            }
          }
          if (performance.now() - sliceT0 >= 10) {
            await new Promise((res) => setTimeout(res, 0));
            sliceT0 = performance.now();
          }
        }
      }
    } catch {} finally {
      if (typeof clearEggShardCache === 'function') clearEggShardCache();
    }
    if (seq !== moyutaiRuntime.eggDeepSearchSeq) return null;
    moyutaiRuntime.eggDeepMatchQuery = q;
    moyutaiRuntime.eggDeepMatchKeys = hitKeys;
    return hitKeys;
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



  // 单角色槽内智能去重：自动剥离重复的开头性别头词（girl/1girl/boy/1boy）及重复词条，保留首次出现顺序与权重
  function moyutaiDedupeCharPromptLine(rawStr) {
    const text = String(rawStr || '').replace(/,\s*,+/g, ', ').replace(/^,\s*|,\s*$/g, '').trim();
    if (!text) return '';
    const toks = typeof tagZhSplitTokens === 'function'
      ? tagZhSplitTokens(text)
      : text.split(',').map((s) => ({ inner: s.trim(), weight: 1 })).filter((t) => t.inner);
    const seen = new Set();
    let hasFemaleHead = false;
    let hasMaleHead = false;
    const out = [];
    for (const tok of toks) {
      const full = String(moyutaiFormatTokenEn(tok) || tok.inner || '').trim();
      if (!full) continue;
      const norm = String(tok.inner || '').toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
      if (!norm) continue;
      if (norm === 'girl' || norm === '1girl') {
        if (hasFemaleHead) continue;
        hasFemaleHead = true;
      } else if (norm === 'boy' || norm === '1boy') {
        if (hasMaleHead) continue;
        hasMaleHead = true;
      }
      const key = typeof tagZhNormKey === 'function' ? tagZhNormKey(norm) : norm;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(full);
    }
    return out.join(', ');
  }

  function moyutaiInferGroupGender(grpTxt) {
    const s = String(grpTxt || '');
    const hasMale = /\b(?:boy|male|1boy|man|shota)\b/i.test(s);
    const hasFemale = /\b(?:girl|female|1girl|woman)\b/i.test(s);
    if (hasMale && !hasFemale) return 'male';
    if (hasFemale && !hasMale) return 'female';
    return 'any';
  }

  function moyutaiAutoAssignCharGroupTargets(blk) {
    if (!blk || !Array.isArray(blk.charGroups) || !blk.charGroups.length) return;
    const used = new Set();
    const targets = [];
    blk.charGroups.forEach((grpTxt, gi) => {
      if (!String(grpTxt || '').trim()) { targets.push(-2); return; }
      const gGender = moyutaiInferGroupGender(grpTxt);
      let picked = -1;
      if (gGender !== 'any') {
        picked = moyutaiState.chars.findIndex((c, ci) => !used.has(ci) && c && c.gender === gGender);
      }
      if (picked < 0) {
        picked = moyutaiState.chars.findIndex((_, ci) => !used.has(ci));
      }
      if (picked < 0) picked = gi;
      used.add(picked);
      targets.push(picked);
    });
    blk.charGroupTargets = targets;
  }

  function moyutaiEnsureCharSlotsForGroups(charGroups) {
    if (!Array.isArray(charGroups)) return { added: 0, needN: 0, maxC: 18 };
    const needN = charGroups.filter((g) => String(g || '').trim()).length;
    if (!needN) return { added: 0, needN: 0, maxC: 18 };
    const chatu8 = moyutaiInspectChatu8();
    const maxC = moyutaiGetMaxChars(moyutaiState, chatu8);
    const targetN = Math.min(charGroups.length, maxC);
    let added = 0;
    while (moyutaiState.chars.length < targetN) {
      const ci = moyutaiState.chars.length;
      const grpTxt = String(charGroups[ci] || '');
      const isMale = /\b(?:boy|male|1boy|man|shota)\b/i.test(grpTxt) && !/\b(?:girl|female|woman)\b/i.test(grpTxt);
      const gender = isMale ? 'male' : 'female';
      const n = ci + 1;
      moyutaiState.chars.push({
        idx: -1,
        name: isMale ? `角色${n}(男)` : `角色${n}(女)`,
        work: '自动补位',
        gender,
        ctag: '',
        appearance: '',
        body: '',
        defaultOutfit: '',
        stripDefaultOutfit: true,
        enabled: true,
        center: null,
        uc: '',
        rawOverride: isMale ? 'boy' : 'girl',
        customTags: [],
      });
      added++;
    }
    return { added, needN: targetN, maxC };
  }

  function moyutaiSoftCleanBlockCharGroup(blkId, cgIdx) {
    const b = moyutaiState.blocks.find((x) => x.id === blkId);
    if (!b || !Array.isArray(b.charGroups) || typeof b.charGroups[cgIdx] !== 'string') return;
    const raw = b.charGroups[cgIdx];
    const toks = typeof tagZhSplitTokens === 'function'
      ? tagZhSplitTokens(raw)
      : raw.split(',').map((s) => ({ inner: s.trim(), weight: 1 })).filter((t) => t.inner);
    if (!toks.length) return;
    const kept = [];
    let removed = 0;
    for (const tok of toks) {
      const full = moyutaiFormatTokenEn(tok) || String(tok.inner || '').trim();
      const norm = String(tok.inner || '').toLowerCase().replace(/_/g, ' ').trim();
      const isArtistOrQual = EGG_QUAL_SET.has(norm) || /^year\s*20\d\d$/i.test(norm) || /(?:^|\b)artist\s*:/i.test(full);
      const isApp = EGG_HAIR_EYE_RE.test(norm) || EGG_HAIR_EYE_CN_RE.test(norm);
      if (isArtistOrQual || isApp) { removed++; continue; }
      kept.push(full);
    }
    if (removed === 0) { showToast(`角色槽 ${cgIdx + 1} 未检测到画师/画质/外貌词`); return; }
    if (!kept.length) { showToast('全部词条均属外貌类，已保留原串防止洗空'); return; }
    b.charGroups[cgIdx] = kept.join(', ');
    b.isModified = true;
    moyutaiSaveState();
    renderMoyutaiTab();
    showToast(`🧹 角色槽 ${cgIdx + 1} 已剔除 ${removed} 个外貌/画师词（点「↺原版」可恢复）`);
  }

  function moyutaiPickSingleBlockCharGroupTag(blkId, cgIdx, tokIdx) {
    const b = moyutaiState.blocks.find((x) => x.id === blkId);
    if (!b || !Array.isArray(b.charGroups) || typeof b.charGroups[cgIdx] !== 'string') return;
    const toks = typeof tagZhSplitTokens === 'function'
      ? tagZhSplitTokens(b.charGroups[cgIdx])
      : b.charGroups[cgIdx].split(',').map((s) => ({ inner: s.trim(), weight: 1 })).filter((t) => t.inner);
    const tok = toks[tokIdx];
    if (!tok) return;
    const fullEn = String(moyutaiFormatTokenEn(tok) || tok.inner || '').replace(/[\u4e00-\u9fff]+/g, '').trim().replace(/^[,，\s]+|[,，\s]+$/g, '');
    if (!fullEn) return;
    const normTarget = typeof tagZhNormKey === 'function' ? tagZhNormKey(fullEn) : fullEn.toLowerCase();
    const hasDup = (txt) => String(txt || '').split(/[,，\n]/).some((p) => (typeof tagZhNormKey === 'function' ? tagZhNormKey(p) : p.trim().toLowerCase()) === normTarget);
    const appendTag = (txt) => {
      const clean = String(txt || '').trim().replace(/[,，]+\s*$/, '').trim();
      return [clean, fullEn].filter(Boolean).join(', ');
    };
    const targetCi = (Array.isArray(b.charGroupTargets) && Number.isInteger(b.charGroupTargets[cgIdx])) ? b.charGroupTargets[cgIdx] : cgIdx;
    if (targetCi >= 0 && moyutaiState.chars[targetCi]) {
      const c = moyutaiState.chars[targetCi];
      const cur = moyutaiGetCharDisplayPrompt(c);
      if (!hasDup(cur)) {
        c.rawOverride = moyutaiDedupeCharPromptLine(appendTag(cur));
        moyutaiSaveState();
        moyutaiRefreshInputPreviews();
        showToast(`已单独放入角色${targetCi + 1} · ${fullEn}`);
      } else {
        showToast(`角色${targetCi + 1}已有 · ${fullEn}`);
      }
      return;
    }
    const cur = String(moyutaiGetPositiveText() || '');
    if (!hasDup(cur)) {
      moyutaiSetPositiveText(appendTag(cur));
      const posTa = topDoc.getElementById('fg_m_pos_ta');
      if (posTa) posTa.value = moyutaiGetPositiveText();
      moyutaiSaveState();
      moyutaiRefreshInputPreviews();
      showToast(`已单独放入正文 · ${fullEn}`);
    } else {
      showToast(`正文已有 · ${fullEn}`);
    }
  }

  // 轮椅级 0 经验智能分流：按彩蛋类型自动放到正确位置（构图→全局前置，服装→绑定角色并自动脱原服，场景/动作→全局+分槽）
  function moyutaiSmartInsertEgg(eggObj, mode = 'add') {
    const spec = moyutaiParseEggToBlockSpec(eggObj);
    if (!spec) return false;
    const pathStr = String((eggObj && (eggObj.pathName || eggObj.title)) || '');
    const isOutfitEgg = eggObj && (eggObj.slot === 1 || eggObj.slotIdx === 1 || eggObj.slot === 'outfit' || /服装|穿搭|衣|制服|泳装|女仆|礼服|旗袍|outfit|costume/i.test(pathStr));
    if (isOutfitEgg && spec.kind !== 'comp') {
      spec.kind = 'outfit';
      const targetIdx = Number.isInteger(moyutaiState.activeScope) && moyutaiState.chars[moyutaiState.activeScope]
        ? moyutaiState.activeScope
        : (moyutaiState.chars.length > 0 ? 0 : -1);
      spec.targetCharIdx = targetIdx;
      if (targetIdx >= 0 && moyutaiState.chars[targetIdx]) {
        moyutaiState.chars[targetIdx].stripDefaultOutfit = true;
      }
    }
    const blk = moyutaiCreateBlock(spec);
    if (mode === 'replace') {
      moyutaiState.blocks = moyutaiState.blocks.filter((b) => b.kind !== blk.kind);
      moyutaiState.blocks.unshift(blk);
    } else if (blk.kind === 'comp') {
      moyutaiState.blocks.unshift(blk);
    } else {
      moyutaiState.blocks.push(blk);
    }
    let autoFillInfo = { added: 0, needN: 0, maxC: 18 };
    if (Array.isArray(blk.charGroups) && blk.charGroups.some((g) => String(g || '').trim())) {
      autoFillInfo = moyutaiEnsureCharSlotsForGroups(blk.charGroups);
      moyutaiAutoAssignCharGroupTargets(blk);
    }
    moyutaiSaveState();
    renderMoyutaiTab();

    let routeHint = '全局画面';
    if (blk.kind === 'comp') routeHint = '全局构图/光影';
    else if (blk.kind === 'outfit') {
      const ch = blk.targetCharIdx >= 0 ? moyutaiState.chars[blk.targetCharIdx] : null;
      routeHint = ch ? `角色「${ch.name}」(已自动脱原服)` : '全局服装';
    } else if (autoFillInfo.needN > 0) {
      routeHint = autoFillInfo.added > 0
        ? `人数不足，已自动补齐 ${autoFillInfo.added} 个角色位（共 ${moyutaiState.chars.length} 位，可去「角色」页换人设）`
        : `全局场景 + 已自动分配至 ${autoFillInfo.needN} 个角色位`;
    }
    if (typeof showToast === 'function') {
      showToast(`${mode === 'replace' ? '↻ 已替换' : '🧱 已拼入'}「${spec.title}」→ ${routeHint}`);
    }
    return true;
  }

  async function moyutaiInsertCharTagsToPrompt(idx) {
    const rec = Array.isArray(records) ? records[idx] : null;
    if (!rec) return;
    const raw = (await fetchCharContentsByIndices([idx])).get(idx) || '';
    const parsed = moyutaiParseCharPrompt(raw, rec, true);
    const wtag = (Array.isArray(recordWorkTag) && recordWorkTag[idx]) ? String(recordWorkTag[idx]).replace(/_/g, ' ').trim() : '';
    const ctag = String(parsed.ctag || '').trim();
    const toAdd = [ctag, wtag].filter(Boolean);
    if (!toAdd.length) {
      showToast('该角色暂无英文角色/作品标签，已改为加入角色槽');
      await moyutaiAddCharacterByIdx(idx);
      return;
    }
    const cur = moyutaiGetPositiveText();
    const parts = cur ? cur.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const seen = new Set(parts.map((s) => s.toLowerCase()));
    for (const tag of toAdd) {
      if (!seen.has(tag.toLowerCase())) {
        seen.add(tag.toLowerCase());
        parts.push(tag);
      }
    }
    moyutaiSetPositiveText(parts.join(', '));
    moyutaiSaveState();
    renderMoyutaiTab();
    showToast(`🏷️ 已插入标签：${toAdd.join(', ')}`);
  }

  function moyutaiReceiveEggEntry(eggObj) {
    moyutaiState.studioPage = 'pos';
    moyutaiState.editorMode = 'blocks';
    moyutaiState.pickerTab = '';
    if (!moyutaiSmartInsertEgg(eggObj, 'add')) return;
    try {
      const tabBtn = topDoc.querySelector(`#${MODAL_ID} .fg-tab[data-tab="moyutai"]`);
      if (tabBtn) tabBtn.click();
    } catch {}
  }

  function moyutaiLoadDictionaries(forceRefresh) {
    if (forceRefresh && typeof tagZhSyncCloudBundle === 'function') {
      return tagZhSyncCloudBundle().catch(() => null);
    }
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

  function moyutaiGetActiveAtlasCharIndices() {
    if (typeof lastMatched === 'undefined' || !Array.isArray(lastMatched)) return [];
    const out = [];
    const seen = new Set();
    for (const m of lastMatched) {
      const idx = m && Number.isInteger(m.idx) ? m.idx : -1;
      if (idx >= 0 && !seen.has(idx) && Array.isArray(records) && records[idx]) {
        seen.add(idx);
        out.push(idx);
      }
    }
    return out;
  }

  function moyutaiGetActiveAtlasOutfitIndices() {
    if (typeof lastMatchedOutfits === 'undefined' || !Array.isArray(lastMatchedOutfits)) return [];
    const out = [];
    const seen = new Set();
    for (const m of lastMatchedOutfits) {
      const idx = m && Number.isInteger(m.idx) ? m.idx : -1;
      if (idx >= 0 && !seen.has(idx) && Array.isArray(outfits) && outfits[idx]) {
        seen.add(idx);
        out.push(idx);
      }
    }
    return out;
  }

  function moyutaiGetCharWorkLabel(idx, rec) {
    const wt = (Array.isArray(recordWorkTag) && recordWorkTag[idx]) ? recordWorkTag[idx] : '';
    const cn = (typeof workByTag !== 'undefined' && workByTag instanceof Map && wt && workByTag.get(wt))
      ? (workByTag.get(wt).cnLabel || '')
      : '';
    return cn || wt || (rec && Array.isArray(rec[2]) && rec[2][0]) || '';
  }

  function moyutaiGetOutfitWorkLabel(o) {
    if (!o) return '';
    return String(o[7] || o[5] || '').trim();
  }

  async function moyutaiSyncFromAtlas() {
    const activeCharIds = moyutaiGetActiveAtlasCharIndices();
    const activeOutfitIds = moyutaiGetActiveAtlasOutfitIndices();
    if (!activeCharIds.length && !activeOutfitIds.length) {
      showToast('同人图鉴当前没有绿灯角色或已穿戴服装', true);
      return;
    }
    const limit = moyutaiGetMaxChars(moyutaiState, moyutaiInspectChatu8());
    let addedChars = 0;
    let addedOutfits = 0;
    for (const idx of activeCharIds) {
      if (moyutaiState.chars.length >= limit) break;
      if (moyutaiState.chars.some((c) => c.idx === idx)) continue;
      const rec = records[idx];
      if (!rec) continue;
      const raw = (await fetchCharContentsByIndices([idx])).get(idx) || '';
      const parsed = moyutaiParseCharPrompt(raw, rec, true);
      moyutaiState.chars.push({
        idx,
        name: rec[0] || `角色#${idx}`,
        work: moyutaiGetCharWorkLabel(idx, rec),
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
      addedChars++;
    }
    for (const oIdx of activeOutfitIds) {
      const o = outfits[oIdx];
      if (!o) continue;
      const title = o[0] || '服装';
      if (moyutaiState.blocks.some((b) => b.kind === 'outfit' && b.title === title)) continue;
      const tags = await moyutaiLoadOutfitTags(oIdx, o);
      if (!tags) continue;
      moyutaiState.blocks.push(moyutaiCreateBlock({
        kind: 'outfit',
        title,
        tagsText: tags,
        origTagsText: tags,
        targetCharIdx: moyutaiState.chars.length > 0 ? 0 : -1,
        sourceMeta: { source: moyutaiGetOutfitWorkLabel(o) || '服装库' },
      }));
      addedOutfits++;
    }
    if (addedChars > 0) {
      moyutaiState.activeScope = moyutaiState.chars.length - 1;
      moyutaiState.activeDragChar = moyutaiState.activeScope;
    }
    moyutaiSaveState();
    renderMoyutaiTab();
    if (addedChars || addedOutfits) {
      showToast(`🔗 已从同人图鉴同步 ${addedChars} 位绿灯角色、${addedOutfits} 套服装`);
    } else {
      showToast('同人图鉴当前的绿灯角色与服装已在摸鱼台中');
    }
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
      work: moyutaiGetCharWorkLabel(idx, rec),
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

  // 一键随机摸鱼：干净替换（绝不叠加堆人）或保留角色只换场景/服装/氛围
  async function moyutaiLuckyRoll(mode = 'replace') {
    const keepChars = mode === 'keep_chars';
    moyutaiRuntime.luckyConfirmOpen = false;
    const summaryParts = [];

    if (!keepChars) {
      const prevCharIdx = moyutaiState.chars.length === 1 ? moyutaiState.chars[0].idx : -1;
      const activeIds = moyutaiGetActiveAtlasCharIndices();
      const recs = Array.isArray(records) ? records : [];
      const pool = activeIds.length ? activeIds : recs.map((_, i) => i);
      const candidates = pool.length > 1 ? pool.filter((i) => i !== prevCharIdx) : pool;
      const pickIdx = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : -1;

      moyutaiState.editorMode = 'blocks';
      moyutaiState.chars = [];
      moyutaiState.activeScope = 0;
      moyutaiState.activeDragChar = 0;
      moyutaiSetPositiveText('');

      if (pickIdx >= 0 && recs[pickIdx]) {
        const rec = recs[pickIdx];
        const raw = (await fetchCharContentsByIndices([pickIdx])).get(pickIdx) || '';
        const parsed = moyutaiParseCharPrompt(raw, rec, true);
        moyutaiState.chars = [{
          idx: pickIdx,
          name: rec[0] || `角色#${pickIdx}`,
          work: moyutaiGetCharWorkLabel(pickIdx, rec),
          gender: parsed.gender || 'female',
          ctag: parsed.ctag || '',
          appearance: parsed.appearance || '',
          body: parsed.body || '',
          defaultOutfit: parsed.defaultOutfit || '',
          stripDefaultOutfit: true,
          enabled: true,
          center: null,
          uc: '',
          rawOverride: '',
          customTags: [],
          _rawContent: raw,
        }];
        summaryParts.push(`👤${rec[0] || '随机角色'}`);
      }
    } else if (moyutaiState.chars.length) {
      summaryParts.push(`🔒保留${moyutaiState.chars.length}位角色`);
    }

    // 清理旧场景/服装积木，始终保持干净一套
    moyutaiState.blocks = moyutaiState.blocks.filter((b) => b.kind === 'negative' || (keepChars && b.kind === 'custom'));

    if (!moyutaiRuntime.eggCatalogLoaded) {
      await moyutaiLoadEggCatalog(false);
    }
    const eggPool = moyutaiFilterEggs();
    if (eggPool.length) {
      const pickedHeader = (typeof eggPickWeightedItem === 'function' && typeof eggGetEffectiveWeight === 'function')
        ? (eggPickWeightedItem(eggPool, (e) => eggGetEffectiveWeight(e.packId, e.pathName, e.id)) || eggPool[Math.floor(Math.random() * eggPool.length)])
        : eggPool[Math.floor(Math.random() * eggPool.length)];
      const pickedEgg = await moyutaiResolveEggEntry(pickedHeader);
      const spec = moyutaiParseEggToBlockSpec(pickedEgg);
      if (spec) {
        const blk = moyutaiCreateBlock(spec);
        blk.editingText = false;
        moyutaiState.blocks.unshift(blk);
        summaryParts.push(`✨${blk.title}`);
      }
    }

    const outfitList = Array.isArray(outfits) ? outfits : [];
    const activeOutfitIds = moyutaiGetActiveAtlasOutfitIndices();
    if (outfitList.length) {
      const idx = activeOutfitIds.length
        ? activeOutfitIds[Math.floor(Math.random() * activeOutfitIds.length)]
        : Math.floor(Math.random() * outfitList.length);
      const o = outfitList[idx];
      const tags = await moyutaiLoadOutfitTags(idx, o);
      if (tags) {
        const oBlk = moyutaiCreateBlock({
          kind: 'outfit',
          title: o[0] || '随机服装',
          tagsText: tags,
          origTagsText: tags,
          targetCharIdx: moyutaiState.chars.length > 0 ? 0 : -1,
          sourceMeta: { source: moyutaiGetOutfitWorkLabel(o) || '服装库' },
        });
        oBlk.editingText = false;
        moyutaiState.blocks.push(oBlk);
        summaryParts.push(`👗${oBlk.title}`);
      }
    }

    if (Array.isArray(MOYUTAI_QUICK_MOODS) && MOYUTAI_QUICK_MOODS.length) {
      const mood = MOYUTAI_QUICK_MOODS[Math.floor(Math.random() * MOYUTAI_QUICK_MOODS.length)];
      if (mood && mood.id) {
        moyutaiState.selectedMoods = [mood.id];
        summaryParts.push(`🌟${mood.zh}`);
      }
    }

    moyutaiState.pickerTab = '';
    moyutaiSaveState();
    renderMoyutaiTab();
    if (typeof showToast === 'function') {
      const hint = eggPool.length ? '' : '（点顶栏 ☁️同步 可解锁2.5万场景彩蛋）';
      showToast(`🎲 盲盒已配齐：${summaryParts.join(' · ') || '基础方案'}${hint}`);
    }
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
      const activeAspect = moyutaiGetActiveAspect(stateSnapshot);
      transaction = moyutaiApplyChatu8SandboxOverrides(chatu8.conf, stateSnapshot.sandbox, effBackend, { aspect: activeAspect });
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
          aspectLabel: activeAspect.w ? `${activeAspect.w}×${activeAspect.h}` : '智绘姬画风尺寸',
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
      topWin.addEventListener('beforeunload', cleanup, typeof getLifecycleOpts === 'function' ? getLifecycleOpts() : undefined);
      timer = setTimeout(() => fail('等待出图超过 180 秒，已恢复智绘姬原配置。'), 180000);
      const payload = { id: reqId, prompt: inspector.rawBlocksPrompt };
      Object.defineProperty(payload, '__fgMoyutaiSandboxReq', { value: true, enumerable: false, configurable: true });
      if (inspector.rawUserNegative) payload.negative_prompt = inspector.rawUserNegative;
      if (activeAspect.w && activeAspect.h) { payload.width = activeAspect.w; payload.height = activeAspect.h; }
      await eventSource.emit('generate-image-request', payload);
    } catch (err) {
      fail('发送生图请求失败 · ' + (err.message || err));
    }
  }

  function cleanupMoyutai() {
    if (moyutaiRuntime.genGuardTimer) { clearTimeout(moyutaiRuntime.genGuardTimer); moyutaiRuntime.genGuardTimer = null; }
    if (moyutaiRuntime.genConfirmTimer) { clearTimeout(moyutaiRuntime.genConfirmTimer); moyutaiRuntime.genConfirmTimer = null; }
    if (typeof moyutaiRuntime.pendingCancelRestore === 'function') {
      try { moyutaiRuntime.pendingCancelRestore(); } catch {}
    }
    if (typeof clearEggShardCache === 'function') clearEggShardCache();
    const lb = topDoc.getElementById('fg_moyutai_lightbox');
    if (lb) lb.remove();
  }

  // ==================== 全站最高层级无遮挡缩放灯箱（画布成图 / 彩蛋例图 / 封面通用） ====================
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
  function moyutaiOnLightboxKeydown(e) {
    if (e && e.key === 'Escape' && moyutaiRuntime.lightboxOpen) {
      e.preventDefault();
      e.stopPropagation();
      moyutaiCloseLightbox();
    }
  }
  function moyutaiOpenLightbox(customUrl, customTitle) {
    if (typeof ensureMoyutaiStyles === 'function') ensureMoyutaiStyles();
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
    try { topWin.removeEventListener('keydown', moyutaiOnLightboxKeydown, true); topWin.addEventListener('keydown', moyutaiOnLightboxKeydown, typeof getLifecycleOpts === 'function' ? getLifecycleOpts(true) : true); } catch {}
    moyutaiRenderLightbox();
  }

  function moyutaiCloseLightbox() {
    moyutaiRuntime.lightboxOpen = false;
    moyutaiRuntime.lightboxCustomUrl = '';
    moyutaiRuntime.lightboxCustomTitle = '';
    moyutaiRuntime.lightboxZoom = 1;
    moyutaiRuntime.lightboxPanX = 0;
    moyutaiRuntime.lightboxPanY = 0;
    try { topWin.removeEventListener('keydown', moyutaiOnLightboxKeydown, true); } catch {}
    const lb = topDoc.getElementById('fg_moyutai_lightbox');
    if (lb) lb.remove();
  }

  function moyutaiRenderLightbox() {
    let lb = topDoc.getElementById('fg_moyutai_lightbox');
    if (!moyutaiRuntime.lightboxOpen) { if (lb) lb.remove(); return; }
    if (typeof ensureMoyutaiStyles === 'function') ensureMoyutaiStyles();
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

  // ==================== 惰性全量图鉴角色 2-gram 倒排桶（零截断突破 45k 上限 + DIY 热更新同步） ====================
  let moyutaiAtlasIdxCache = null;
  function moyutaiEnsureAtlasSearchIndex() {
    const recs = Array.isArray(records) ? records : [];
    const curVer = `${typeof indexVersion === 'number' ? indexVersion : 0}:${typeof diyRevision === 'number' ? diyRevision : 0}`;
    if (
      moyutaiAtlasIdxCache &&
      moyutaiAtlasIdxCache.ver === curVer &&
      moyutaiAtlasIdxCache.recsRef === recs &&
      moyutaiAtlasIdxCache.len === recs.length
    ) {
      return moyutaiAtlasIdxCache;
    }
    const tagZhMap = new Map();
    const bucket1 = new Map();
    const prefix2 = new Map();
    const gram2 = new Map();
    const addUnique = (map, key, idx) => {
      if (!key) return;
      let arr = map.get(key);
      if (!arr) { arr = []; map.set(key, arr); }
      if (arr.length === 0 || arr[arr.length - 1] !== idx) arr.push(idx);
    };
    const indexTokenGrams = (str, idx) => {
      if (!str) return;
      const n = str.length;
      if (n >= 1) addUnique(bucket1, str[0], idx);
      if (n >= 2) {
        addUnique(prefix2, str.slice(0, 2), idx);
        for (let p = 0; p < n - 1; p++) {
          addUnique(gram2, str.slice(p, p + 2), idx);
        }
      }
    };
    const wMap = typeof workByTag !== 'undefined' && workByTag instanceof Map ? workByTag : null;
    if (wMap) {
      for (const [wt, wi] of wMap.entries()) {
        const wzh = (wi && (wi.cnLabel || wi.name || wi.zh)) ? String(wi.cnLabel || wi.name || wi.zh) : '';
        if (wt && wzh) tagZhMap.set(tagZhNormKey(wt), `📚 ${wzh}`);
      }
    }
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      if (!r || !r[0]) continue;
      const name = String(r[0] || '');
      const rawCtag = (typeof r[6] === 'string' && r[6].trim())
        ? r[6].trim()
        : (typeof r[3] === 'string' && r[3] && typeof extractCtag === 'function' ? String(extractCtag(r[3]) || '').trim() : '');
      const ctag = (rawCtag && !/[\u4e00-\u9fff]/.test(rawCtag)) ? rawCtag : '';
      const wk = typeof moyutaiGetCharWorkLabel === 'function' ? moyutaiGetCharWorkLabel(i, r) : '';
      if (ctag) {
        const normC = tagZhNormKey(ctag);
        if (normC && !tagZhMap.has(normC)) tagZhMap.set(normC, `👤 ${name}${wk ? `(${wk})` : ''}`);
      }
      const nameLow = name.toLowerCase();
      indexTokenGrams(nameLow, i);
      if (ctag) {
        const cLow = ctag.toLowerCase();
        const parenCut = cLow.indexOf('_(');
        const cBase = parenCut > 0 ? cLow.slice(0, parenCut) : cLow;
        indexTokenGrams(cBase, i);
        if (cBase.includes('_')) {
          indexTokenGrams(cBase.replace(/_/g, ' '), i);
        }
      }
      if (Array.isArray(r[1])) {
        for (let ai = 0; ai < r[1].length; ai++) {
          const ap = String(r[1][ai] || '').trim().toLowerCase();
          if (ap && ap !== nameLow) indexTokenGrams(ap, i);
        }
      }
    }
    moyutaiAtlasIdxCache = { ver: curVer, recsRef: recs, len: recs.length, tagZhMap, bucket1, prefix2, bucket2: prefix2, gram2 };
    return moyutaiAtlasIdxCache;
  }

  function moyutaiLookupAtlasTagZh(normKey) {
    if (!normKey) return '';
    const idx = moyutaiEnsureAtlasSearchIndex();
    return idx.tagZhMap.get(normKey) || '';
  }

  function moyutaiExtractRecordEnglishCtag(r) {
    if (!r) return '';
    const raw = (typeof r[6] === 'string' && r[6].trim())
      ? r[6].trim()
      : (typeof r[3] === 'string' && r[3] && typeof extractCtag === 'function' ? String(extractCtag(r[3]) || '').trim() : '');
    if (!raw || /[\u4e00-\u9fff]/.test(raw)) return '';
    return raw;
  }

  function moyutaiExtractRecordEnglishWtag(i, r) {
    const raw = (r && typeof r[7] === 'string' && r[7].trim())
      ? r[7].trim()
      : ((Array.isArray(recordWorkTag) && recordWorkTag[i]) ? String(recordWorkTag[i]).trim() : '');
    if (!raw || /[\u4e00-\u9fff]/.test(raw)) return '';
    return raw;
  }

  function moyutaiSearchAtlasCharsFast(rawQuery, limit = 6, opts = {}) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return [];
    const requireCtag = opts.requireCtag !== false;
    const isAscii = /^[a-z0-9_\s()-]+$/.test(q);
    if (isAscii && q.length < 2) return [];
    const recs = Array.isArray(records) ? records : [];
    if (!recs.length) return [];
    const cache = moyutaiEnsureAtlasSearchIndex();
    const qUnderscore = q.replace(/\s+/g, '_');
    const seen = new Set();
    const exactHits = [];
    const prefixHits = [];
    const subHits = [];

    const checkIdx = (i) => {
      if (seen.has(i)) return;
      const r = recs[i];
      if (!r) return;
      const ctag = moyutaiExtractRecordEnglishCtag(r);
      if (requireCtag && !ctag) return;
      const name = String(r[0] || '');
      const nameL = name.toLowerCase();
      const ctagL = ctag ? ctag.toLowerCase() : '';
      const ctagSpaceL = ctagL ? ctagL.replace(/_/g, ' ') : '';
      const keysArr = Array.isArray(r[1]) ? r[1] : [];
      let aliasExact = false;
      let aliasPrefix = false;
      let aliasMatch = false;
      for (let ki = 0; ki < keysArr.length; ki++) {
        const kl = String(keysArr[ki] || '').toLowerCase();
        if (!kl) continue;
        if (kl === q) { aliasExact = true; aliasPrefix = true; aliasMatch = true; break; }
        if (kl.startsWith(q)) { aliasPrefix = true; aliasMatch = true; }
        else if (kl.includes(q)) aliasMatch = true;
      }
      const isExact = nameL === q || ctagL === q || ctagL === qUnderscore || ctagSpaceL === q || aliasExact;
      const isPrefix = isExact || nameL.startsWith(q) || (ctagL && (ctagL.startsWith(q) || ctagL.startsWith(qUnderscore) || ctagSpaceL.startsWith(q))) || aliasPrefix;
      const isMatch = isPrefix || nameL.includes(q) || (ctagL && (ctagL.includes(q) || ctagL.includes(qUnderscore) || ctagSpaceL.includes(q))) || aliasMatch;
      if (!isMatch) return;
      seen.add(i);
      const wk = typeof moyutaiGetCharWorkLabel === 'function' ? moyutaiGetCharWorkLabel(i, r) : '';
      const wtag = moyutaiExtractRecordEnglishWtag(i, r);
      const item = { idx: i, name, wk, ctag, wtag };
      if (isExact) exactHits.push(item);
      else if (isPrefix) prefixHits.push(item);
      else subHits.push(item);
    };

    if (q.length >= 2) {
      // 1) 全量 2-char 前缀桶（无 400 条截断）
      const p2 = cache.prefix2.get(q.slice(0, 2));
      if (p2) {
        for (let k = 0; k < p2.length && (exactHits.length + prefixHits.length) < limit * 2; k++) {
          checkIdx(p2[k]);
        }
      }
      if (qUnderscore !== q) {
        const p2u = cache.prefix2.get(qUnderscore.slice(0, 2));
        if (p2u) {
          for (let k = 0; k < p2u.length && (exactHits.length + prefixHits.length) < limit * 2; k++) {
            checkIdx(p2u[k]);
          }
        }
      }
      // 2) 全量 2-gram 倒排桶：取查询词中最稀有的 2-gram 桶精确验证（覆盖全库 27.6 万角色任意位置子串，0 截断）
      if (exactHits.length + prefixHits.length + subHits.length < limit) {
        const pickRarestBucket = (qStr) => {
          let rarest = null;
          for (let p = 0; p < qStr.length - 1; p++) {
            const g = qStr.slice(p, p + 2);
            if (g.includes('(') || g.includes(')')) continue;
            const b = cache.gram2.get(g);
            if (!b || b.length === 0) return null;
            if (!rarest || b.length < rarest.length) rarest = b;
          }
          return rarest;
        };
        const rarest = pickRarestBucket(q) || (qUnderscore !== q ? pickRarestBucket(qUnderscore) : null);
        if (rarest) {
          for (let k = 0; k < rarest.length && (exactHits.length + prefixHits.length + subHits.length) < limit * 2; k++) {
            checkIdx(rarest[k]);
          }
        }
      }
      // 3) 作品后缀 / 中文作品名穿透兜底（如搜 genshin / 原神）
      if (exactHits.length + prefixHits.length + subHits.length < limit && typeof workCatalog !== 'undefined' && Array.isArray(workCatalog)) {
        for (let wi = 0; wi < workCatalog.length && (exactHits.length + prefixHits.length + subHits.length) < limit; wi++) {
          const w = workCatalog[wi];
          if (w && w.searchStr && (w.searchStr.includes(q) || w.searchStr.includes(qUnderscore)) && Array.isArray(w.indices)) {
            for (let j = 0; j < w.indices.length && (exactHits.length + prefixHits.length + subHits.length) < limit; j++) {
              const rIdx = w.indices[j];
              if (seen.has(rIdx)) continue;
              const r = recs[rIdx];
              if (!r) continue;
              const ctag = moyutaiExtractRecordEnglishCtag(r);
              if (requireCtag && !ctag) continue;
              seen.add(rIdx);
              subHits.push({
                idx: rIdx,
                name: String(r[0] || ''),
                wk: typeof moyutaiGetCharWorkLabel === 'function' ? moyutaiGetCharWorkLabel(rIdx, r) : '',
                ctag,
                wtag: moyutaiExtractRecordEnglishWtag(rIdx, r),
              });
            }
          }
        }
      }
    } else {
      // 单汉字前缀桶 + 无 45,000 截断的全库包含兜底
      const cand1 = cache.bucket1.get(q[0]);
      if (cand1) {
        for (let k = 0; k < cand1.length && (exactHits.length + prefixHits.length) < limit; k++) {
          checkIdx(cand1[k]);
        }
      }
      if (exactHits.length + prefixHits.length + subHits.length < limit) {
        for (let i = 0; i < recs.length && (exactHits.length + prefixHits.length + subHits.length) < limit; i++) {
          checkIdx(i);
        }
      }
    }
    return [...exactHits, ...prefixHits, ...subHits].slice(0, limit);
  }

  // ==================== 中英文词典 + 框内角色名半字联想自动补全 ====================
  function moyutaiBindAutocomplete(inputEl, menuEl, opts = {}) {
    if (!inputEl || !menuEl) return;
    const allowChars = opts.allowChars !== false && !String(inputEl.id || '').includes('neg');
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
      const seg = value.slice(from, to).trim();
      if (!seg) { hide(); return; }
      const charOnly = seg.startsWith('@') || seg.startsWith('＠');
      const cleanQ = charOnly ? seg.slice(1).trim() : seg;
      if (!cleanQ) { hide(); return; }
      const charHits = allowChars ? moyutaiSearchAtlasCharsFast(cleanQ, charOnly ? 10 : 5) : [];
      const tagHits = charOnly ? [] : moyutaiSearchAutocomplete(cleanQ, 8);
      if (!charHits.length && !tagHits.length) { hide(); return; }

      const charHtml = charHits.map((c) => {
        const onlyName = c.ctag;
        const withWork = [c.ctag, c.wtag].filter(Boolean).join(', ');
        return `
          <div class="fg-ac-char-row">
            <button type="button" class="fg-ac-char-main" data-ac-tag="${moyutaiEscapeHtml(onlyName)}" title="点主行：仅插入英文角色标签">
              <span class="fg-ac-char-title">👤 ${moyutaiEscapeHtml(c.name)}${c.wk ? ` <span style="font-weight:500;opacity:.72;">· ${moyutaiEscapeHtml(c.wk)}</span>` : ''}</span>
              <span class="fg-ac-char-sub">${moyutaiEscapeHtml(onlyName)}${c.wtag ? ` ｜ ${moyutaiEscapeHtml(c.wtag)}` : ''}</span>
            </button>
            <div class="fg-ac-char-btns">
              ${c.wtag ? `<button type="button" class="fg-nb xs" data-ac-tag="${moyutaiEscapeHtml(withWork)}" title="插入英文角色 + 作品标签">+作品</button>` : ''}
              <button type="button" class="fg-nb xs gold" data-ac-tag="${moyutaiEscapeHtml(withWork || onlyName)}" data-ac-full-idx="${c.idx}" title="拉取并插入完整英文外貌标签">+完整</button>
            </div>
          </div>`;
      }).join('');

      const tagHtml = tagHits.map((h) =>
        '<button type="button" class="fg-ac-item" data-ac-tag="' + moyutaiEscapeHtml(h.en) + '">' +
        '<span class="fg-ac-en" style="font-weight:700;color:var(--nai-text);opacity:1;">' + moyutaiEscapeHtml(h.en) + '</span> ' +
        '<span class="fg-ac-zh" style="font-weight:500;opacity:.75;">' + moyutaiEscapeHtml(h.zh || '') + '</span></button>'
      ).join('');

      menuEl.innerHTML = charHtml + tagHtml;
      menuEl.classList.add('open');
    };
    const insertTagText = (tagStr) => {
      const clean = String(tagStr || '').trim();
      if (!clean) { hide(); return; }
      const { value, from, to } = getSegment();
      const space = from && value[from - 1] !== '\n' ? ' ' : '';
      const comma = to === value.length ? ', ' : '';
      inputEl.focus({ preventScroll: true });
      inputEl.setRangeText(space + clean + comma, from, to, 'end');
      inputEl.dispatchEvent(new topWin.Event('input', { bubbles: true }));
      hide();
    };
    const select = async (button) => {
      const fullIdxRaw = button.dataset.acFullIdx;
      if (fullIdxRaw !== undefined && fullIdxRaw !== '') {
        const idx = Number(fullIdxRaw);
        const r = Array.isArray(records) ? records[idx] : null;
        if (r && typeof fetchCharContentsByIndices === 'function') {
          try {
            const raw = (await fetchCharContentsByIndices([idx])).get(idx) || '';
            const parsed = moyutaiParseCharPrompt(raw, r, true);
            const parts = [parsed.ctag || moyutaiExtractRecordEnglishCtag(r), moyutaiExtractRecordEnglishWtag(idx, r), parsed.appearance, parsed.body].filter(Boolean);
            if (parts.length) { insertTagText(parts.join(', ')); return; }
          } catch {}
        }
      }
      insertTagText(button.dataset.acTag);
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
      if (!event.isComposing) timer = setTimeout(update, 120);
    });
    inputEl.addEventListener('compositionend', () => {
      clearTimeout(timer);
      timer = setTimeout(update, 120);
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

  // ==================== 5 大专属分页渲染（积木 3.0 内联混排流 + A/B 试衣快照槽 + 弹出式精修层） ====================
  function moyutaiRenderAbSlotsBar() {
    const ab = (moyutaiState && moyutaiState.abSlots) || { A: null, B: null };
    const activeKey = (moyutaiState && moyutaiState.activeAbSlot) || '';
    const renderSlot = (key) => {
      const snap = ab[key];
      const icon = key === 'A' ? '🅰' : '🅱';
      if (!snap) {
        return `<button type="button" class="fg-nb xs" data-ab-save="${key}" title="将当前积木组合与试衣状态暂存到方案 ${key}">📥 存${key}</button>`;
      }
      const isAct = activeKey === key;
      return `
        <span class="fg-ab-pill${isAct ? ' is-active' : ''}">
          <button type="button" class="fg-ab-apply" data-ab-apply="${key}" title="一键切换到方案 ${key}（含 ${snap.blockCount} 块积木，可随时撤销）">${icon} ${moyutaiEscapeHtml(snap.label || `方案${key}`)}(${snap.enabledBlockCount}/${snap.blockCount})</button>
          <button type="button" class="fg-ab-mini" data-ab-save="${key}" title="用当前积木组合覆盖更新方案 ${key}">↻</button>
          <button type="button" class="fg-ab-mini del" data-ab-clear="${key}" title="清空方案 ${key} 快照">×</button>
        </span>
      `;
    };
    return `
      <div class="fg-ab-slot-bar" data-ab-bar="1">
        <span class="fg-ab-slot-lbl">👔 A/B 试衣槽</span>
        <div class="fg-ab-slot-group">
          ${renderSlot('A')}
          ${renderSlot('B')}
        </div>
      </div>
    `;
  }

  function moyutaiRenderInlineFlowInnerHtml(scope, curCharIdx = -1) {
    const inlineBlocks = moyutaiGetInlineScopedBlocks(moyutaiState.blocks, scope, curCharIdx)
      .filter((b) => String(b.tagsText || '').trim() || b.id === moyutaiRuntime.flowSelectedId);
    if (!inlineBlocks.length) {
      return `<div style="font-size:11px;color:var(--nai-muted);">当前无可内联正文的文本积木（仅含分角色槽的彩蛋请在角色页查看）</div>`;
    }
    let selId = moyutaiRuntime.flowSelectedId;
    if (!inlineBlocks.some((b) => b.id === selId)) {
      selId = inlineBlocks[0].id;
      moyutaiRuntime.flowSelectedId = selId;
    }
    const selBlk = inlineBlocks.find((b) => b.id === selId);
    const targetText = moyutaiGetScopeTargetPromptText(moyutaiState, scope, curCharIdx);
    const flow = moyutaiBuildInlineFlowSegments(targetText, inlineBlocks, { includeDisabled: true });
    const streamParts = [];
    const renderGapBtn = (off, lbl = '＋插此') => (selBlk
      ? `<button type="button" class="fg-flow-gap" data-flow-place-off="${off}" title="将「${moyutaiEscapeHtml(selBlk.title)}」零占位符内联到此位置">${lbl}</button>`
      : '');

    if (targetText.trim() && selBlk) {
      streamParts.push(renderGapBtn(0, '⏫首'));
    }
    for (const seg of flow.segments) {
      if (seg.kind === 'block') {
        const b = seg.block;
        const kMeta = MOYUTAI_BLOCK_KINDS[b.kind] || MOYUTAI_BLOCK_KINDS.custom;
        const isSel = b.id === selId;
        const isOff = b.enabled === false;
        const posTag = seg.anchorMode === 'head' ? '首' : (seg.anchorMode === 'inline' ? '内联' : '尾');
        streamParts.push(`
          <span class="fg-flow-blk${isOff ? ' is-off' : ''}${isSel ? ' is-sel' : ''}">
            <button type="button" class="fg-flow-step" data-flow-step-dir="left" data-flow-blk-id="${moyutaiEscapeHtml(b.id)}" title="在正文词间左移一位">◀</button>
            <button type="button" class="fg-flow-blk-main" data-flow-pick-blk="${moyutaiEscapeHtml(b.id)}" title="点击选中以点选落位，再次点击打开精修">${kMeta.icon} ${moyutaiEscapeHtml(b.title)} <small style="opacity:.75;">[${posTag}]</small></button>
            <button type="button" class="fg-flow-step" data-flow-step-dir="right" data-flow-blk-id="${moyutaiEscapeHtml(b.id)}" title="在正文词间右移一位">▶</button>
          </span>
        `);
      } else if (seg.kind === 'text') {
        const shortTxt = seg.text.length > 26 ? `${seg.text.slice(0, 24)}…` : seg.text;
        streamParts.push(`<span class="fg-flow-txt" title="${moyutaiEscapeHtml(seg.text)}">${moyutaiEscapeHtml(shortTxt)}</span>`);
        if (selBlk && seg.endOffset > 0 && seg.endOffset < flow.safeLimit) {
          streamParts.push(renderGapBtn(seg.endOffset, '＋'));
        }
      } else if (seg.kind === 'protected_tail') {
        const shortProt = seg.text.length > 28 ? `${seg.text.slice(0, 26)}…` : seg.text;
        streamParts.push(`<span class="fg-flow-txt is-prot" title="受保护尾部（台词/坐标自动保持在积木之后）">${moyutaiEscapeHtml(shortProt)}</span>`);
      }
    }
    if (targetText.trim() && selBlk) {
      streamParts.push(`<button type="button" class="fg-flow-gap" data-flow-place-mode="tail" title="将「${moyutaiEscapeHtml(selBlk.title)}」恢复为段尾跟随">📌尾</button>`);
    }

    return `
      <div class="fg-blk-flow-box">
        <div class="fg-blk-flow-hd">
          <span>🔀 <b>零占位符混排流</b>（点积木 ◀ ▶ 穿插词间，或点 <b>＋</b> 落位；原文本框 0 污染）</span>
          ${selBlk ? `<button type="button" class="fg-nb xs" data-flow-open-sheet="${moyutaiEscapeHtml(selBlk.id)}">✎ 精修「${moyutaiEscapeHtml(selBlk.title.slice(0, 8))}」</button>` : ''}
        </div>
        <div class="fg-blk-flow-stream">${streamParts.join('')}</div>
      </div>
    `;
  }

  function moyutaiRenderBlocksSection(scope, curCharIdx = -1, maxChars = 18) {
    const allPosBlocks = (moyutaiState.blocks || []).filter((b) => b && b.kind !== 'negative');
    const blurOn = moyutaiState.blurEggs !== false;
    const hasSavedAb = Boolean(moyutaiState.abSlots && (moyutaiState.abSlots.A || moyutaiState.abSlots.B));

    const renderPillV2 = (blk, opts = {}) => {
      const { isProjection = false, cgIdx = null, charDisabled = false, charOverLimit = false, inSortMode = false } = opts;
      const kMeta = MOYUTAI_BLOCK_KINDS[blk.kind] || MOYUTAI_BLOCK_KINDS.custom;
      const isEnabled = blk.enabled !== false;
      const wVal = Number(blk.weight);
      const showWeight = Number.isFinite(wVal) && Math.abs(wVal - 1) > 0.01;
      const wDisp = showWeight ? `${Math.round(wVal * 100) / 100}x` : '';
      const thumb = !isProjection && blk.sourceMeta && blk.sourceMeta.thumbUrl ? blk.sourceMeta.thumbUrl : '';
      const activeCgCount = !isProjection && Array.isArray(blk.charGroups)
        ? blk.charGroups.filter((g) => String(g || '').trim()).length
        : 0;
      const anchorNorm = !isProjection ? moyutaiNormalizeInlineAnchor(blk.inlineAnchor) : { mode: 'tail' };
      const posBadge = anchorNorm.mode === 'head' ? '⏫首' : (anchorNorm.mode === 'inline' ? '📌内联' : '');
      const label = isProjection ? `${blk.title || '彩蛋'} · 槽${cgIdx + 1}` : (blk.title || '未命名积木');
      const mutedLabel = charOverLimit ? '超限' : (charDisabled ? '未出场' : '');
      const isSortSel = inSortMode && !isProjection && moyutaiRuntime.sortSelectedId === blk.id;
      const statusCls = `${!isEnabled ? ' is-off' : ''}${charDisabled || charOverLimit ? ' is-char-off' : ''}${isProjection ? ' is-proj' : ''}${isSortSel ? ' is-sort-sel' : ''}`;
      const clickAttr = (inSortMode && !isProjection)
        ? `data-sort-pick="${moyutaiEscapeHtml(blk.id)}"`
        : `data-open-blk-sheet="${moyutaiEscapeHtml(blk.id)}"${isProjection ? ` data-open-blk-cg="${cgIdx}"` : ''}`;
      return `
        <div class="fg-blk-pill-v2${statusCls}" style="--blk-accent:${kMeta.color};" ${clickAttr} title="${inSortMode && !isProjection ? '点选此块调整顺序，或点另一块直接移到它前面' : '点击打开积木精修层'}">
          ${thumb
            ? `<img class="fg-blk-v2-thumb${blurOn ? ' is-blurred' : ''}" src="${moyutaiEscapeHtml(thumb)}" alt="" />`
            : `<span class="fg-blk-v2-ico">${isProjection ? '🔗' : (activeCgCount ? '👥' : kMeta.icon)}</span>`}
          <span class="fg-blk-v2-name">${moyutaiEscapeHtml(label)}</span>
          ${posBadge ? `<span class="fg-blk-v2-badge is-pos">${posBadge}</span>` : ''}
          ${wDisp ? `<span class="fg-blk-v2-badge">${wDisp}</span>` : ''}
          ${activeCgCount ? `<span class="fg-blk-v2-badge">${activeCgCount}槽</span>` : ''}
          ${mutedLabel ? `<span class="fg-blk-v2-muted">${mutedLabel}</span>` : ''}
          ${!isProjection && !inSortMode ? `<button type="button" class="fg-blk-v2-dot${isEnabled ? ' is-on' : ''}" data-blk-quick-toggle="${moyutaiEscapeHtml(blk.id)}" title="${isEnabled ? '点击暂关此积木（不删除）' : '点击重新启用此积木'}"></button>` : ''}
        </div>
      `;
    };

    const renderSortBar = (scopeKey, scopeBlocks, charIdxVal) => {
      if (moyutaiRuntime.sortScope !== scopeKey || scopeBlocks.length < 2) return '';
      let selId = moyutaiRuntime.sortSelectedId;
      if (!scopeBlocks.some((b) => b && b.id === selId)) {
        selId = scopeBlocks[0].id;
        moyutaiRuntime.sortSelectedId = selId;
      }
      const selBlk = scopeBlocks.find((b) => b && b.id === selId);
      const selPos = scopeBlocks.findIndex((b) => b && b.id === selId);
      return `
        <div class="fg-blk-sort-bar">
          <div class="fg-blk-sort-info">选中：<b>${moyutaiEscapeHtml(selBlk?.title || '积木')}</b>（第 ${selPos + 1}/${scopeBlocks.length} 位 · 点另一块可直接移到其前）</div>
          <div class="fg-blk-sort-btns">
            <button type="button" class="fg-nb xs" data-sort-move="top" data-sort-scope="${scopeKey}" data-sort-ci="${charIdxVal}" ${selPos <= 0 ? 'disabled' : ''}>置顶</button>
            <button type="button" class="fg-nb xs" data-sort-move="up" data-sort-scope="${scopeKey}" data-sort-ci="${charIdxVal}" ${selPos <= 0 ? 'disabled' : ''}>前移</button>
            <button type="button" class="fg-nb xs" data-sort-move="down" data-sort-scope="${scopeKey}" data-sort-ci="${charIdxVal}" ${selPos >= scopeBlocks.length - 1 ? 'disabled' : ''}>后移</button>
            <button type="button" class="fg-nb xs" data-sort-move="bottom" data-sort-scope="${scopeKey}" data-sort-ci="${charIdxVal}" ${selPos >= scopeBlocks.length - 1 ? 'disabled' : ''}>置底</button>
            <button type="button" class="fg-nb xs gold" data-sort-done="1">完成</button>
          </div>
        </div>
      `;
    };

    if (scope === 'pos') {
      const mainBlocks = allPosBlocks.filter((b) => moyutaiIsBlockInScope(b, 'pos', -1));
      const inlineCapablePos = moyutaiGetInlineScopedBlocks(allPosBlocks, 'pos', -1);
      const charBoundCount = allPosBlocks.filter((b) => Number.isInteger(b.targetCharIdx) && b.targetCharIdx >= 0).length;
      const orphanBlocks = allPosBlocks.filter((b) => b.targetCharIdx === -2);
      if (!mainBlocks.length && !charBoundCount && !orphanBlocks.length && !hasSavedAb) return '';
      const inSort = moyutaiRuntime.sortScope === 'pos' && mainBlocks.length >= 2;
      const inFlow = moyutaiRuntime.flowScope === 'pos' && inlineCapablePos.length >= 1;
      const anyMainOn = mainBlocks.some((b) => b.enabled !== false);
      return `
        <div class="fg-blk-v2-sec" data-blk-scope="pos">
          <div class="fg-blk-v2-hd">
            <span>🧱 积木 · 主画面${mainBlocks.length ? ` (${mainBlocks.length})` : ''}</span>
            <div class="fg-blk-v2-hd-acts">
              ${moyutaiRuntime.blockUndoStack.length ? `<button type="button" class="fg-nb xs" data-blk-undo="1">↶撤销</button>` : ''}
              ${inlineCapablePos.length >= 1 ? `<button type="button" class="fg-nb xs${inFlow ? ' gold' : ''}" data-flow-toggle="pos">${inFlow ? '收起混排' : '🔀 混排'}</button>` : ''}
              ${mainBlocks.length >= 2 ? `<button type="button" class="fg-nb xs" data-blk-toggle-all="pos" data-sort-ci="-1">${anyMainOn ? '全关' : '全开'}</button>` : ''}
              ${mainBlocks.length >= 2 ? `<button type="button" class="fg-nb xs${inSort ? ' gold' : ''}" data-sort-toggle="pos">${inSort ? '完成排序' : '⇅ 排序'}</button>` : '<span class="fg-blk-v2-hint">点胶囊精修 · 选文字点＋积木可原位内联</span>'}
            </div>
          </div>
          ${moyutaiRenderAbSlotsBar()}
          ${renderSortBar('pos', mainBlocks, -1)}
          ${inFlow ? `<div id="fg_m_inline_flow_host" data-flow-scope="pos" data-flow-ci="-1">${moyutaiRenderInlineFlowInnerHtml('pos', -1)}</div>` : ''}
          ${(mainBlocks.length || charBoundCount || orphanBlocks.length) ? `
            <div class="fg-blk-v2-rail">
              ${mainBlocks.map((b) => renderPillV2(b, { inSortMode: inSort })).join('')}
              ${charBoundCount > 0 ? `<button type="button" class="fg-blk-pill-v2 is-nav" data-jump-char-blocks="1" title="前往角色页查看与管理角色专属积木">👤 角色积木 ×${charBoundCount} →</button>` : ''}
              ${orphanBlocks.length > 0 ? `<button type="button" class="fg-blk-pill-v2 is-orphan" data-open-blk-sheet="${moyutaiEscapeHtml(orphanBlocks[0].id)}" title="原角色已移除，点此重新绑定给其他角色或移除">⚠️ 待归属积木 (${orphanBlocks.length})</button>` : ''}
            </div>
          ` : ''}
        </div>
      `;
    }

    // scope === 'char'
    const curChar = curCharIdx >= 0 ? moyutaiState.chars[curCharIdx] : null;
    if (!curChar) return '';
    const charDisabled = curChar.enabled === false;
    const charOverLimit = curCharIdx >= maxChars;
    const ownBlocks = allPosBlocks.filter((b) => b.targetCharIdx === curCharIdx);
    const slotProjections = [];
    for (const blk of allPosBlocks) {
      if (!Array.isArray(blk.charGroups) || !blk.charGroups.length) continue;
      blk.charGroups.forEach((cgTxt, gi) => {
        if (!String(cgTxt || '').trim()) return;
        const tCi = (Array.isArray(blk.charGroupTargets) && Number.isInteger(blk.charGroupTargets[gi])) ? blk.charGroupTargets[gi] : gi;
        if (tCi === curCharIdx) slotProjections.push({ blk, cgIdx: gi });
      });
    }
    const totalCnt = ownBlocks.length + slotProjections.length;
    const inCharSort = moyutaiRuntime.sortScope === 'char' && ownBlocks.length >= 2;
    const inCharFlow = moyutaiRuntime.flowScope === 'char' && ownBlocks.length >= 1;
    const anyCharOn = ownBlocks.some((b) => b.enabled !== false);
    return `
      <div class="fg-blk-v2-sec" data-blk-scope="char">
        <div class="fg-blk-v2-hd">
          <span>👗 角色 ${curCharIdx + 1} 专属积木${totalCnt ? ` (${totalCnt})` : ''}</span>
          <div class="fg-blk-v2-hd-acts">
            ${moyutaiRuntime.blockUndoStack.length ? `<button type="button" class="fg-nb xs" data-blk-undo="1">↶撤销</button>` : ''}
            ${ownBlocks.length >= 1 ? `<button type="button" class="fg-nb xs${inCharFlow ? ' gold' : ''}" data-flow-toggle="char">${inCharFlow ? '收起混排' : '🔀 混排'}</button>` : ''}
            ${ownBlocks.length >= 2 ? `<button type="button" class="fg-nb xs" data-blk-toggle-all="char" data-sort-ci="${curCharIdx}">${anyCharOn ? '全关' : '全开'}</button>` : ''}
            ${ownBlocks.length >= 2 ? `<button type="button" class="fg-nb xs${inCharSort ? ' gold' : ''}" data-sort-toggle="char">${inCharSort ? '完成排序' : '⇅ 排序'}</button>` : (charOverLimit
              ? `<span class="fg-blk-v2-warn">超当前模型上限(${maxChars})，暂挂不丢</span>`
              : (charDisabled ? `<span class="fg-blk-v2-hint">角色已关闭出场，积木暂不生效</span>` : `<span class="fg-blk-v2-hint">点胶囊精修或一键换装</span>`))}
          </div>
        </div>
        ${moyutaiRenderAbSlotsBar()}
        ${renderSortBar('char', ownBlocks, curCharIdx)}
        ${inCharFlow ? `<div id="fg_m_inline_flow_host" data-flow-scope="char" data-flow-ci="${curCharIdx}">${moyutaiRenderInlineFlowInnerHtml('char', curCharIdx)}</div>` : ''}
        <div class="fg-blk-v2-rail">
          ${ownBlocks.map((b) => renderPillV2(b, { charDisabled, charOverLimit, inSortMode: inCharSort })).join('')}
          ${slotProjections.map((p) => renderPillV2(p.blk, { isProjection: true, cgIdx: p.cgIdx, charDisabled, charOverLimit })).join('')}
          <button type="button" class="fg-blk-pill-v2 is-dashed" data-char-add-outfit="${curCharIdx}" title="打开服装库，点选后自动绑给当前角色">＋ 换装/词库</button>
          <button type="button" class="fg-blk-pill-v2 is-dashed" data-char-add-custom="${curCharIdx}" title="给当前角色新建自定义块（若有选中文字则自动收为积木）">＋ 自定义块</button>
        </div>
      </div>
    `;
  }

  function moyutaiRenderBlockSheet() {
    const editId = moyutaiRuntime.editingBlockId;
    if (!editId) return '';
    const blk = (moyutaiState.blocks || []).find((b) => b && b.id === editId);
    if (!blk) {
      moyutaiRuntime.editingBlockId = null;
      moyutaiRuntime.editingBlockCgIdx = null;
      return '';
    }
    const bi = moyutaiState.blocks.findIndex((b) => b && b.id === blk.id);
    const kMeta = MOYUTAI_BLOCK_KINDS[blk.kind] || MOYUTAI_BLOCK_KINDS.custom;
    const blurOn = moyutaiState.blurEggs !== false;
    const thumb = blk.sourceMeta && blk.sourceMeta.thumbUrl ? blk.sourceMeta.thumbUrl : '';
    const cgIdx = Number.isInteger(moyutaiRuntime.editingBlockCgIdx) ? moyutaiRuntime.editingBlockCgIdx : null;
    const isSlotMode = cgIdx !== null && Array.isArray(blk.charGroups) && typeof blk.charGroups[cgIdx] === 'string';
    const wVal = Number(blk.weight) || 1;
    const wDisp = `${Math.round(wVal * 100) / 100}x`;
    const blkInsCands = moyutaiRuntime.blkInsertOpen && typeof chatu8BiSearchInsertCandidates === 'function'
      ? chatu8BiSearchInsertCandidates(moyutaiRuntime.blkInsertQuery, 8)
      : [];
    const renderBlkInsCandsHtml = (cands) => (cands && cands.length
      ? `<div class="fg-blk-ins-res">${cands.map((c) => `<button type="button" class="fg-nb xs" data-blk-ins-tag="${moyutaiEscapeHtml(c.en)}" title="${moyutaiEscapeHtml(c.en)}">＋ ${moyutaiEscapeHtml(c.zh || c.en)}</button>`).join('')}</div>`
      : '');
    const renderBlkInsertBarHtml = (placeholderText) => (moyutaiRuntime.blkInsertOpen ? `
      <div class="fg-blk-ins-bar">
        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
          <input type="search" class="fg-nai-inp" id="fg_m_blk_ins_q" style="flex:1;min-width:120px;font-size:12px;padding:4px 8px;" value="${moyutaiEscapeHtml(moyutaiRuntime.blkInsertQuery)}" placeholder="${moyutaiEscapeHtml(placeholderText)}" />
          <button type="button" class="fg-nb xs${moyutaiRuntime.blkInsertPos === 'start' ? ' active' : ''}" data-blk-ins-pos="start">块首</button>
          <button type="button" class="fg-nb xs${moyutaiRuntime.blkInsertPos !== 'start' ? ' active' : ''}" data-blk-ins-pos="end">块尾</button>
          <button type="button" class="fg-nb xs gold" id="fg_m_blk_ins_commit">插入</button>
        </div>
        <div id="fg_m_blk_ins_res_host">${renderBlkInsCandsHtml(blkInsCands)}</div>
      </div>
    ` : '');

    if (isSlotMode) {
      const slotTxt = String(blk.charGroups[cgIdx] || '');
      const curTarget = (Array.isArray(blk.charGroupTargets) && Number.isInteger(blk.charGroupTargets[cgIdx])) ? blk.charGroupTargets[cgIdx] : cgIdx;
      const slotTargets = [
        ...moyutaiState.chars.map((c, ci) => ({ val: ci, lbl: `👤 角色${ci + 1}·${String(c.name || '').slice(0, 6)}` })),
        { val: -1, lbl: '🖼️ 全局主画面' },
        { val: -2, lbl: '🚫 暂不发送' },
      ];
      return `
        <div class="fg-blk-sheet-mask" id="fg_m_blk_sheet_mask">
          <div class="fg-blk-sheet" id="fg_m_blk_sheet">
            <div class="fg-blk-sheet-handle"></div>
            <div class="fg-blk-sheet-hd">
              <div class="fg-blk-sheet-hd-l">
                <span class="fg-blk-sheet-ico">🔗</span>
                <strong class="fg-blk-sheet-ttl">${moyutaiEscapeHtml(blk.title)} · 槽${cgIdx + 1}</strong>
              </div>
              <div class="fg-blk-sheet-hd-r">
                <button type="button" class="fg-nb xs" id="fg_m_sh_view_master">查看组合主块 →</button>
                <button type="button" class="fg-nb xs gold" id="fg_m_blk_sheet_close">完成</button>
              </div>
            </div>
            <div class="fg-blk-sheet-body">
              <div class="fg-blk-sheet-sec">
                <div class="fg-blk-sheet-lbl">分槽归属（点一下换绑角色）</div>
                <div class="fg-blk-sheet-pills">
                  ${slotTargets.map((opt) => `<button type="button" class="fg-sh-pill${curTarget === opt.val ? ' active' : ''}" data-sh-cg-target="${opt.val}">${moyutaiEscapeHtml(opt.lbl)}</button>`).join('')}
                </div>
              </div>
              <div class="fg-blk-sheet-sec">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                  <span class="fg-blk-sheet-lbl">该槽专属英文提示词（随组合块权重 ${wDisp}）</span>
                  <div style="display:flex;gap:4px;">
                    <button type="button" class="fg-nb xs${moyutaiRuntime.blkInsertOpen ? ' gold' : ''}" id="fg_m_blk_ins_toggle">＋安全插词</button>
                    <button type="button" class="fg-nb xs" data-blk-cg-clean="${moyutaiEscapeHtml(blk.id)}" data-cg-idx="${cgIdx}">🧹 软洗此槽</button>
                  </div>
                </div>
                ${renderBlkInsertBarHtml(`搜中文/英文标签安全插入槽${cgIdx + 1}...`)}
                <textarea class="fg-nai-ta" rows="3" data-blk-cg-ta="${moyutaiEscapeHtml(blk.id)}" data-cg-idx="${cgIdx}" placeholder="该角色的专属动作/表情词...">${moyutaiEscapeHtml(slotTxt)}</textarea>
                <div data-live-pills="blkCg" data-blk-id="${moyutaiEscapeHtml(blk.id)}" data-cg-idx="${cgIdx}">${moyutaiRenderBilingualPills(slotTxt, { blkPickId: `${blk.id}::cg::${cgIdx}`, removableAttr: `data-blk-cg-deltok="${blk.id}" data-cg-idx="${cgIdx}" data-tok-idx`, maxShow: 48 })}</div>
              </div>
            </div>
            <div class="fg-blk-sheet-ft">
              <button type="button" class="fg-nb sm danger" id="fg_m_sh_unbind_slot">🔗 解绑此分槽（保留原组合主块）</button>
            </div>
          </div>
        </div>
      `;
    }

    const curTarget = Number.isInteger(blk.targetCharIdx) ? blk.targetCharIdx : -1;
    const sheetScope = curTarget >= 0 ? 'char' : 'pos';
    const scopeIdxs = moyutaiGetScopeBlockIndices(moyutaiState.blocks, sheetScope, curTarget);
    const scopePos = scopeIdxs.indexOf(bi);
    const ownerPills = [
      { val: -1, lbl: '🖼️ 主画面' },
      ...moyutaiState.chars.map((c, ci) => ({ val: ci, lbl: `👤 角色${ci + 1}·${String(c.name || '').slice(0, 6)}` })),
    ];
    const wPresets = [0.8, 1, 1.2, 1.4];

    return `
      <div class="fg-blk-sheet-mask" id="fg_m_blk_sheet_mask">
        <div class="fg-blk-sheet" id="fg_m_blk_sheet" style="--blk-accent:${kMeta.color};">
          <div class="fg-blk-sheet-handle"></div>
          <div class="fg-blk-sheet-hd">
            <div class="fg-blk-sheet-hd-l">
              ${thumb
                ? `<img class="fg-blk-sheet-thumb${blurOn ? ' is-blurred' : ''}" id="fg_m_sh_thumb" src="${moyutaiEscapeHtml(thumb)}" alt="" title="点击放大预览例图" />`
                : `<span class="fg-blk-sheet-ico">${kMeta.icon}</span>`}
              <input type="text" class="fg-blk-sheet-title-inp" id="fg_m_sh_title" value="${moyutaiEscapeHtml(blk.title)}" placeholder="输入积木名称..." />
            </div>
            <div class="fg-blk-sheet-hd-r">
              <button type="button" class="fg-nb xs ${blk.enabled !== false ? 'active' : ''}" data-blk-toggle="${moyutaiEscapeHtml(blk.id)}">${blk.enabled !== false ? '● 启用' : '○ 已关'}</button>
              <button type="button" class="fg-nb xs gold" id="fg_m_blk_sheet_close">完成</button>
            </div>
          </div>

          <div class="fg-blk-sheet-body">
            ${curTarget === -2 ? `<div class="fg-blk-sheet-orphan-tip">⚠️ 原绑定角色已移除，请点下方任意归属重新绑定（未重绑前暂不拼入提示词）。</div>` : ''}
            <div class="fg-blk-sheet-sec">
              <div class="fg-blk-sheet-lbl">归属位置（点一下即迁移到对应页面）</div>
              <div class="fg-blk-sheet-pills">
                ${ownerPills.map((opt) => `<button type="button" class="fg-sh-pill${curTarget === opt.val ? ' active' : ''}" data-sh-set-target="${opt.val}">${moyutaiEscapeHtml(opt.lbl)}</button>`).join('')}
              </div>
            </div>

            ${blk.kind !== 'negative' && curTarget >= -1 ? (() => {
              const targetTxt = moyutaiGetScopeTargetPromptText(moyutaiState, curTarget >= 0 ? 'char' : 'pos', curTarget);
              const resolvedAnchor = moyutaiResolveInlineAnchor(targetTxt, blk.inlineAnchor);
              const anchorMode = resolvedAnchor.mode;
              const anchorHint = anchorMode === 'head'
                ? '当前：插入在正文最开头'
                : (anchorMode === 'inline'
                  ? `当前：零占位符内联于偏移 #${resolvedAnchor.offset}${blk.inlineAnchor?.leftCtx ? `（「${String(blk.inlineAnchor.leftCtx).slice(-16)}」后）` : ''}`
                  : '当前：默认段尾跟随（100% 兼容传统排位）');
              return `
                <div class="fg-blk-sheet-sec">
                  <div class="fg-blk-sheet-lbl">正文内联落位（${moyutaiEscapeHtml(anchorHint)}）</div>
                  <div class="fg-blk-sheet-pills">
                    <button type="button" class="fg-sh-pill${anchorMode === 'tail' ? ' active' : ''}" data-sh-anchor-mode="tail">📌 段尾跟随</button>
                    <button type="button" class="fg-sh-pill${anchorMode === 'head' ? ' active' : ''}" data-sh-anchor-mode="head">⏫ 正文开头</button>
                    <button type="button" class="fg-sh-pill${anchorMode === 'inline' ? ' active' : ''}" data-sh-anchor-mode="cursor">🎯 光标处内联</button>
                    <button type="button" class="fg-nb xs" data-sh-anchor-step="left" title="在正文词间向前移动一位">◀ 左移一词</button>
                    <button type="button" class="fg-nb xs" data-sh-anchor-step="right" title="在正文词间向后移动一位">右移一词 ▶</button>
                  </div>
                </div>
              `;
            })() : ''}

            <div class="fg-blk-sheet-sec">
              <div class="fg-blk-sheet-lbl">积木权重</div>
              <div class="fg-blk-sheet-wrow">
                ${wPresets.map((pw) => `<button type="button" class="fg-sh-pill${Math.abs(wVal - pw) < 0.02 ? ' active' : ''}" data-sh-wset="${pw}">${pw}x</button>`).join('')}
                <div class="fg-blk-sheet-wstep">
                  <button type="button" class="fg-nb xs" data-blk-wdown="${moyutaiEscapeHtml(blk.id)}">−</button>
                  <span class="fg-blk-w-pill">${wDisp}</span>
                  <button type="button" class="fg-nb xs" data-blk-wup="${moyutaiEscapeHtml(blk.id)}">＋</button>
                </div>
              </div>
            </div>

            <div class="fg-blk-sheet-sec">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                <div class="fg-blk-sheet-lbl">英文提示词（仅英文发往后端，支持中文/角色名补全）</div>
                <button type="button" class="fg-nb xs${moyutaiRuntime.blkInsertOpen ? ' gold' : ''}" id="fg_m_blk_ins_toggle">＋安全插词</button>
              </div>
              ${renderBlkInsertBarHtml('搜中文/英文标签安全插入此积木...')}
              <div class="fg-ac-wrap">
                <textarea class="fg-nai-ta" rows="3" data-blk-ta="${moyutaiEscapeHtml(blk.id)}" placeholder="输入英文 tag 或中文词联想...">${moyutaiEscapeHtml(blk.tagsText)}</textarea>
                <div class="fg-ac-menu" data-blk-ac="${moyutaiEscapeHtml(blk.id)}"></div>
              </div>
              <div style="font-size:10px;color:var(--nai-muted);">点词条「＋」单独摘入正文，点「×」仅从此积木移除</div>
              <div data-live-pills="blk" data-blk-id="${moyutaiEscapeHtml(blk.id)}">${moyutaiRenderBilingualPills(blk.tagsText, { blkPickId: blk.id, removableAttr: `data-blk-deltok="${blk.id}" data-tok-idx`, variant: blk.kind === 'negative' ? 'neg' : '', maxShow: 48 })}</div>
            </div>

            ${Array.isArray(blk.charGroups) && blk.charGroups.length ? `
              <div class="fg-blk-cg-wrap">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                  <span style="font-size:11px;font-weight:800;color:var(--nai-accent,#ec4899);">👥 分角色槽词（同步投影到对应角色页）</span>
                  ${moyutaiState.chars.length < blk.charGroups.length ? `<button type="button" class="fg-nb xs gold" data-blk-fillchars="${moyutaiEscapeHtml(blk.id)}">＋补齐至 ${blk.charGroups.length} 个角色位</button>` : ''}
                </div>
                ${blk.charGroups.map((cgTxt, gi) => {
                  const targetCi = (Array.isArray(blk.charGroupTargets) && Number.isInteger(blk.charGroupTargets[gi])) ? blk.charGroupTargets[gi] : gi;
                  const clr = MOYUTAI_CHAR_COLORS[(targetCi >= 0 ? targetCi : gi) % MOYUTAI_CHAR_COLORS.length];
                  const gTag = moyutaiInferGroupGender(cgTxt);
                  const gBadge = gTag === 'male' ? '♂' : (gTag === 'female' ? '♀' : '');
                  const slotTargetOpts = [
                    ...moyutaiState.chars.map((c, ci) => `<option value="${ci}" ${targetCi === ci ? 'selected' : ''}>→ 角色${ci + 1} ${moyutaiEscapeHtml(c.name || '')}${c.enabled === false ? '(关)' : ''}</option>`),
                    `<option value="-1" ${targetCi === -1 ? 'selected' : ''}>→ 全局主画面</option>`,
                    `<option value="-2" ${targetCi === -2 ? 'selected' : ''}>🚫 暂不发送</option>`,
                  ].join('');
                  return `
                    <div class="fg-blk-cg-card">
                      <div class="fg-blk-cg-hd">
                        <span style="color:${clr};white-space:nowrap;">● 槽${gi + 1}${gBadge}</span>
                        <select class="fg-nai-sel" style="flex:1;min-width:0;padding:2px 6px;font-size:11px;" data-blk-cg-target="${moyutaiEscapeHtml(blk.id)}" data-cg-idx="${gi}">${slotTargetOpts}</select>
                        <button type="button" class="fg-nb xs" data-blk-cg-clean="${moyutaiEscapeHtml(blk.id)}" data-cg-idx="${gi}" title="剔除此角色槽的画师/外貌词">🧹软洗</button>
                      </div>
                      <textarea class="fg-nai-ta" rows="2" style="min-height:46px;font-size:11.5px;" data-blk-cg-ta="${moyutaiEscapeHtml(blk.id)}" data-cg-idx="${gi}" placeholder="该角色的专属动作/表情词...">${moyutaiEscapeHtml(cgTxt || '')}</textarea>
                      <div data-live-pills="blkCg" data-blk-id="${moyutaiEscapeHtml(blk.id)}" data-cg-idx="${gi}">${moyutaiRenderBilingualPills(cgTxt || '', { blkPickId: `${blk.id}::cg::${gi}`, removableAttr: `data-blk-cg-deltok="${blk.id}" data-cg-idx="${gi}" data-tok-idx`, maxShow: 36 })}</div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}

            <div class="fg-blk-sheet-tools">
              <button type="button" class="fg-nb xs" data-blk-softclean="${moyutaiEscapeHtml(blk.id)}" title="一键剔除画师/画质/发色瞳色词">🧹 软洗</button>
              <button type="button" class="fg-nb xs" data-blk-clone="${moyutaiEscapeHtml(blk.id)}" title="复制一份积木（可再改归属跨角色复用）">📋 复制</button>
              <button type="button" class="fg-nb xs" data-blk-unpack="${moyutaiEscapeHtml(blk.id)}" title="拆入对应正文框并移除此积木">⬆ 拆入正文</button>
              <button type="button" class="fg-nb xs" data-blk-save="${moyutaiEscapeHtml(blk.id)}">⭐ 存我的</button>
              ${blk.isModified ? `<button type="button" class="fg-nb xs" data-blk-reset="${moyutaiEscapeHtml(blk.id)}">↺ 原版</button>` : ''}
              <button type="button" class="fg-nb xs" data-blk-up="${moyutaiEscapeHtml(blk.id)}" ${scopePos <= 0 ? 'disabled' : ''} title="同区前移">↑</button>
              <button type="button" class="fg-nb xs" data-blk-dn="${moyutaiEscapeHtml(blk.id)}" ${scopePos < 0 || scopePos >= scopeIdxs.length - 1 ? 'disabled' : ''} title="同区后移">↓</button>
            </div>
          </div>

          <div class="fg-blk-sheet-ft">
            <button type="button" class="fg-nb sm danger" data-blk-del="${moyutaiEscapeHtml(blk.id)}">🗑️ 移除此积木</button>
          </div>
        </div>
      </div>
    `;
  }

  function moyutaiGetPositiveText() {
    return moyutaiState.editorMode === 'raw' ? moyutaiState.manualPromptOverride : moyutaiState.customExtraPrompt;
  }

  function moyutaiSetPositiveText(value) {
    const nextVal = String(value ?? '');
    if (moyutaiState.editorMode === 'raw') {
      moyutaiState.manualPromptOverride = nextVal;
    } else {
      const prevVal = String(moyutaiState.customExtraPrompt || '');
      if (prevVal !== nextVal) {
        moyutaiSyncInlineAnchorsToText(moyutaiState, prevVal, nextVal, 'pos', -1);
      }
      moyutaiState.customExtraPrompt = nextVal;
    }
  }

  function moyutaiSetCharPositiveText(charIdx, value) {
    const c = Array.isArray(moyutaiState.chars) ? moyutaiState.chars[charIdx] : null;
    if (!c) return;
    const prevVal = (c.rawOverride && c.rawOverride.trim())
      ? String(c.rawOverride)
      : [c.ctag, c.appearance, c.body, (c.stripDefaultOutfit === false ? c.defaultOutfit : '')].filter(Boolean).join(', ');
    const nextVal = String(value ?? '');
    if (prevVal !== nextVal) {
      moyutaiSyncInlineAnchorsToText(moyutaiState, prevVal, nextVal, 'char', charIdx);
    }
    c.rawOverride = nextVal;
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

      const styleStatusBanner = sb.mode === 'custom'
        ? `<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:7px;background:var(--nai-pin-bg);border:1px solid var(--nai-pin-bd);font-size:11px;color:var(--nai-pin-tx);line-height:1.45;"><div><b>✏️ 摸鱼台临时魔改中</b>（基于「${moyutaiEscapeHtml(sb.presetId || style.presetName || '默认')}」）<br/><span style="color:var(--nai-muted);">仅摸鱼台本次生图生效，<b>绝不改动智绘姬原预设</b>；随时可点恢复。</span></div><button type="button" class="fg-nb xs active" id="fg_m_l_style_close_top" style="flex-shrink:0;">▲ 收起</button></div>`
        : `<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:7px;background:var(--nai-green-bg);border:1px solid var(--nai-green-bd);font-size:11px;color:var(--nai-green-tx);line-height:1.45;"><div><b>🟢 当前画风：${moyutaiEscapeHtml(style.presetName || '默认')}</b>（智绘姬原预设）<br/><span style="color:var(--nai-muted);">下方三框可直接临时魔改，自动隔离在摸鱼台，不会覆盖智绘姬。</span></div><button type="button" class="fg-nb xs active" id="fg_m_l_style_close_top" style="flex-shrink:0;">▲ 收起</button></div>`;
      const styleEditorHtml = moyutaiState.styleBoxOpen ? `
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:2px;">
          ${styleStatusBanner}
          <div class="fg-cfg-field">
            <label>前置画风串（Fixed Prompt）</label>
            <textarea class="fg-nai-ta" rows="3" id="fg_m_l_style_front" placeholder="直接修改或整串粘贴前置画风...">${moyutaiEscapeHtml(curFrontVal)}</textarea>
            ${moyutaiState.styleShowZh && curFrontVal ? moyutaiRenderBilingualPills(curFrontVal, { variant: 'style', maxShow: 24 }) : ''}
          </div>
          <div class="fg-cfg-field">
            <label>后置画质串（Fixed Prompt End）</label>
            <textarea class="fg-nai-ta" rows="2" id="fg_m_l_style_end" placeholder="后置画质/收尾词...">${moyutaiEscapeHtml(curEndVal)}</textarea>
          </div>
          <div class="fg-cfg-field">
            <label>默认负面串（Style Negative）</label>
            <textarea class="fg-nai-ta" rows="2" id="fg_m_l_style_neg" style="border-color:rgba(225,29,72,.3);" placeholder="画风自带默认负面词...">${moyutaiEscapeHtml(curNegVal)}</textarea>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap;">
            <div style="display:flex;gap:4px;flex-wrap:wrap;">
              <button type="button" class="fg-nb xs gold" id="fg_m_l_style_done">✅ 完成并收起</button>
              <button type="button" class="fg-nb xs" id="fg_m_l_style_save">⭐ 存本机画风</button>
              ${sb.mode !== 'follow' ? `<button type="button" class="fg-nb xs danger" id="fg_m_l_style_follow">↺ 放弃魔改恢复原预设</button>` : ''}
            </div>
            <label style="display:inline-flex;align-items:center;gap:4px;font-size:10.5px;color:var(--nai-muted);cursor:pointer;">
              <input type="checkbox" id="fg_m_style_show_zh" ${moyutaiState.styleShowZh ? 'checked' : ''} /> 词典对照
            </label>
          </div>
        </div>
      ` : ``;

      const posText = moyutaiGetPositiveText();
      const posTokCount = posText ? posText.split(',').map((s) => s.trim()).filter(Boolean).length : 0;
      const activeAtlasCount = moyutaiGetActiveAtlasCharIndices().length;

      const maxCharsPos = moyutaiGetMaxChars(moyutaiState, chatu8);
      const hasPosTextVal = Boolean(String(posText || '').trim());
      const nonNegBlkCnt = posBlocks.length;
      const charCnt = moyutaiState.chars.length;
      const posBlocksBarHtml = moyutaiRenderBlocksSection('pos', -1, maxCharsPos);
      return `
        ${moyutaiState.styleBoxOpen ? `<div class="fg-nai-sec">${styleEditorHtml}</div>` : ''}

        <!-- 主角：通栏撑满剩余全屏的正面提示词大框！（输入框顶部固定，积木胶囊紧贴下方零抖动） -->
        <div class="fg-nai-sec fg-prompt-stage">
          <div class="fg-pos-toolbar">
            <div class="fg-pos-toolbar-l">
              <button type="button" class="fg-pos-chip primary" id="fg_m_lucky_roll" title="一键随机摸鱼组合（已有内容时会弹出防误点确认）">🎲盲盒</button>
              <button type="button" class="fg-pos-chip" data-open-dictionary="pos" title="原地打开 16 大类中文词典">📖查词</button>
              <button type="button" class="fg-pos-chip ${moyutaiRuntime.moodsOpen || moyutaiState.selectedMoods.length ? 'active' : ''}" id="fg_m_toggle_moods">✨氛围${moyutaiState.selectedMoods.length ? `(${moyutaiState.selectedMoods.length})` : ''}</button>
              <button type="button" class="fg-pos-chip" id="fg_m_sync_atlas_pos" title="同步同人图鉴当前绿灯角色">🔗绿灯${activeAtlasCount ? `(${activeAtlasCount})` : ''}</button>
              <button type="button" class="fg-pos-chip" id="fg_m_add_blk" title="新增自定义提示词积木">＋积木</button>
            </div>
          </div>
          ${moyutaiRuntime.luckyConfirmOpen ? `
            <div class="fg-lucky-confirm" id="fg_m_lucky_confirm_bar">
              <span><b>🎲 已有内容</b>，盲盒如何处理？</span>
              <div class="fg-lucky-confirm-acts">
                <button type="button" class="fg-nb xs gold" id="fg_m_lucky_do_replace">🔄 替换整套盲盒</button>
                <button type="button" class="fg-nb xs" id="fg_m_lucky_do_keep">🔒 留角色只换场景</button>
                <button type="button" class="fg-nb xs" id="fg_m_lucky_cancel">✕ 取消</button>
              </div>
            </div>
          ` : ''}
          ${moyutaiRuntime.moodsOpen ? `
            <div class="fg-pills-wrap" style="padding:2px 0;">
              ${MOYUTAI_QUICK_MOODS.map((m) => `
                <button type="button" class="fg-nb xs ${moyutaiState.selectedMoods.includes(m.id) ? 'active' : ''}" data-mood-id="${m.id}">${moyutaiEscapeHtml(m.zh)}</button>
              `).join('')}
            </div>
          ` : ''}
          <div class="fg-ac-wrap fg-ac-stretch">
            <textarea class="fg-nai-ta fg-prompt-hero" id="fg_m_pos_ta" placeholder="输入提示词描述画面，打半个角色名（如 芙宁 / @初音）或中文词自动补全；不会写也可以点上方「🎲盲盒」或「素材」原地挑彩蛋和服装...">${moyutaiEscapeHtml(posText)}</textarea>
            <div class="fg-ac-menu" id="fg_m_pos_ac"></div>
          </div>
          ${posBlocksBarHtml}
          ${moyutaiState.editorMode === 'raw' ? `<button type="button" class="fg-nb xs" id="fg_m_exit_legacy_prompt">切回积木拼接模式</button>` : ''}
          ${moyutaiRuntime.clearConfirmOpen ? `
            <div class="fg-lucky-confirm" id="fg_m_clear_confirm_bar">
              <span><b>⚠️ 选择清空范围</b>（保留负面词与画风预设）</span>
              <div class="fg-lucky-confirm-acts">
                <button type="button" class="fg-nb xs" id="fg_m_clear_pos_only" ${hasPosTextVal ? '' : 'disabled'}>${hasPosTextVal ? '仅清正面文本' : '正文已空'}</button>
                <button type="button" class="fg-nb xs gold" id="fg_m_clear_all_scene">🧹 一键清场${(nonNegBlkCnt || charCnt) ? `(${nonNegBlkCnt}块·${charCnt}人)` : ''}</button>
                <button type="button" class="fg-nb xs" id="fg_m_clear_cancel">✕ 取消</button>
              </div>
            </div>
          ` : ''}
          <div class="fg-prompt-foot-bar">
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:nowrap;">
              <button type="button" class="fg-nb xs ${moyutaiRuntime.activeTagSheet === 'pos' ? 'active' : ''}" data-open-tag-sheet="pos">🏷️ 译文对照 (<span data-tag-cnt="pos">${posTokCount}</span>)</button>
              <button type="button" class="fg-nb xs" data-open-prompt-guide="1" title="主画面与角色区写词顺序教程">📖指南</button>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <span data-char-len="pos">${posText.length} 字符</span>
              <button type="button" class="fg-pos-clear-btn" id="fg_m_clear_pos" title="清空正面提示词或一键清场">清空</button>
            </div>
          </div>
        </div>
      `;
    }

    // ========== 页 2：🚫 负面专属页（彻底纯文本编辑 · 0 块状堆积 · 原地改 UCP 与画风默认负面） ==========
    if (activePage === 'neg') {
      const curNegVal = sb.mode === 'custom' ? sb.negativePrompt : style.negativePrompt;
      const negText = String(moyutaiState.customNegative || '');
      const negTokCount = negText ? negText.split(',').map((s) => s.trim()).filter(Boolean).length : 0;
      const quickNegs = [
        ['去崩坏手脚', 'bad hands, extra fingers, missing fingers, bad anatomy'],
        ['去文字水印', 'text, watermark, signature, username, logo'],
        ['去Q版', 'chibi, sd'],
        ['防多人', 'multiple girls, multiple boys, crowd'],
        ['去NSFW', 'nsfw, nude, nipples, explicit'],
      ];
      const activeQuickCnt = quickNegs.filter(([, kw]) => negText.toLowerCase().includes(kw.split(',')[0].trim().toLowerCase())).length;
      return `
        <div class="fg-nai-sec fg-prompt-stage">
          <div class="fg-nai-sec-hd">
            <div style="display:flex;gap:4px;align-items:center;flex-wrap:nowrap;">
              <button type="button" class="fg-nb xs" data-open-dictionary="neg">📖 查词</button>
              <button type="button" class="fg-nb xs ${moyutaiRuntime.quickNegChipsOpen || activeQuickCnt ? 'active' : ''}" id="fg_m_toggle_quick_neg_chips">⚡ 常用${activeQuickCnt ? `(${activeQuickCnt})` : ''}</button>
              <button type="button" class="fg-nb xs ${moyutaiRuntime.styleNegOpen ? 'active' : ''}" id="fg_m_toggle_style_neg">🛡️ 默认/UCP</button>
              <button type="button" class="fg-nb xs danger" id="fg_m_clear_neg">✕ 清空</button>
            </div>
            <span style="font-size:11px;color:var(--nai-muted);white-space:nowrap;">${negTokCount} 词</span>
          </div>
          ${moyutaiRuntime.quickNegChipsOpen ? `
            <div class="fg-pills-wrap" style="padding:2px 0;">
              ${quickNegs.map(([lbl, kw]) => {
                const on = negText.toLowerCase().includes(kw.split(',')[0].trim().toLowerCase());
                return `<button type="button" class="fg-nb xs ${on ? 'active' : ''}" data-quick-neg="${moyutaiEscapeHtml(kw)}">${on ? '✓ ' : '＋ '}${lbl}</button>`;
              }).join('')}
            </div>
          ` : ''}
          ${moyutaiRuntime.styleNegOpen ? `
            <div style="display:flex;flex-direction:column;gap:5px;padding:6px 0;border-bottom:1px dashed var(--nai-border);margin-bottom:2px;">
              <div style="display:flex;align-items:center;gap:4px;">
                <select class="fg-nai-sel" data-sb-field="naiUcp" style="flex:1;padding:4px 6px;font-size:11.5px;">
                  <option value="" ${sb.naiUcp === '' ? 'selected' : ''}>UCP: 跟随智绘姬 (${moyutaiEscapeHtml(style.presetName || '默认')})</option>
                  ${Object.entries(MOYUTAI_NAI_UCP_LABELS).map(([k, v]) => `<option value="${k}" ${sb.naiUcp === k ? 'selected' : ''}>UCP ${k}: ${v}</option>`).join('')}
                </select>
                ${sb.mode !== 'follow' ? `<button type="button" class="fg-nb xs" id="fg_m_l_style_follow">↺恢复</button>` : ''}
                <button type="button" class="fg-nb xs danger" id="fg_m_clear_style_neg">清空</button>
              </div>
              <textarea class="fg-nai-ta" id="fg_m_l_style_neg" rows="4" style="min-height:96px;" placeholder="画风默认负面串（仅摸鱼台沙盒生效，不污染智绘姬原预设）...">${moyutaiEscapeHtml(curNegVal)}</textarea>
            </div>
          ` : ''}
          <div class="fg-ac-wrap fg-ac-stretch">
            <textarea class="fg-nai-ta fg-prompt-hero" id="fg_m_neg_ta" style="border-color:rgba(225,29,72,.22);" placeholder="输入不想出现在画面中的英文或中文词（自动联想纯英文 Tag，如 nsfw, glasses, bad hands...）">${moyutaiEscapeHtml(negText)}</textarea>
            <div class="fg-ac-menu" id="fg_m_neg_ac"></div>
          </div>
          <div class="fg-prompt-foot-bar">
            <button type="button" class="fg-nb xs ${moyutaiRuntime.activeTagSheet === 'neg' ? 'active' : ''}" data-open-tag-sheet="neg">🏷️ 译文对照 (<span data-tag-cnt="neg">${negTokCount}</span>)</button>
            <span data-char-len="neg">${negText.length} 字符</span>
          </div>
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
        <div class="fg-compact-row">
          <span style="font-size:11.5px;font-weight:800;color:var(--nai-text);flex-shrink:0;">👥 ${moyutaiState.chars.length}/${maxChars}</span>
          <div class="fg-compact-row-scroll">
            <button type="button" class="fg-nb xs gold" id="fg_m_add_blank_f">＋♀</button>
            <button type="button" class="fg-nb xs" id="fg_m_add_blank_m">＋♂</button>
            <button type="button" class="fg-nb xs" id="fg_m_sync_atlas_hdr">🔗同步</button>
            <button type="button" class="fg-nb xs ${moyutaiState.pickerTab === 'chars' ? 'active' : ''}" id="fg_m_toggle_char_bank">🔍搜库</button>
            <button type="button" class="fg-nb xs" data-open-prompt-guide="1" title="主画面与角色区写词顺序教程">📖指南</button>
            ${moyutaiState.chars.length ? `<button type="button" class="fg-nb xs danger" id="fg_m_clear_chars">清空</button>` : ''}
          </div>
        </div>
        ${overLimit ? `
          <div class="fg-nai-sec">
            <div style="padding:7px 9px;border-radius:7px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.45);color:#f59e0b;font-size:11.5px;font-weight:600;">
              ⚠️ 当前有效模型最多支持 ${maxChars} 个分角色槽，你启用了 ${charLimit.sendCharCount} 位需要发送的角色。请关闭至少 ${charLimit.sendCharCount - maxChars} 位（角色与编辑内容都会保留），或切回 NAI V5 再生成。
            </div>
          </div>
        ` : ''}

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
            ${moyutaiState.chars.length <= 5 ? `
              <!-- ≤5人：自动换行粉色胶囊，零横滑 -->
              <div class="fg-role-tabs is-wrap">
                ${moyutaiState.chars.map((c, ci) => `
                  <button type="button" class="fg-rtab${curCharIdx === ci ? ' active' : ''}${c.enabled === false ? ' off' : ''}" data-scope-tab="${ci}">
                    <span class="fg-rtab-dot" style="background:${MOYUTAI_CHAR_COLORS[ci % MOYUTAI_CHAR_COLORS.length]};"></span>
                    <span>${ci + 1}. ${moyutaiEscapeHtml(c.name)}</span>
                  </button>
                `).join('')}
              </div>
            ` : `
              <!-- ≥6人（至多18人）：焦点切换条 + 3 列原生粉色花名册矩阵 -->
              <div class="fg-roster-focus">
                <div class="fg-roster-focus-l">
                  <button type="button" class="fg-nb xs" id="fg_m_roster_prev" title="上一位角色">◀</button>
                  <span class="fg-roster-cur-name">
                    <span class="fg-rtab-dot" style="background:${MOYUTAI_CHAR_COLORS[(curCharIdx >= 0 ? curCharIdx : 0) % MOYUTAI_CHAR_COLORS.length]};"></span>
                    <span>${curCharIdx + 1}. ${moyutaiEscapeHtml((curChar && curChar.name) || '未选')}</span>
                  </span>
                  <button type="button" class="fg-nb xs" id="fg_m_roster_next" title="下一位角色">▶</button>
                </div>
                <button type="button" class="fg-nb xs ${moyutaiRuntime.charRosterOpen ? 'active' : ''}" id="fg_m_toggle_roster">📋 ${activeCharCount}/${moyutaiState.chars.length} ${moyutaiRuntime.charRosterOpen ? '收起▴' : '展开▾'}</button>
              </div>
              ${moyutaiRuntime.charRosterOpen ? `
                <div class="fg-roster-grid">
                  ${moyutaiState.chars.map((c, ci) => {
                    const clr = MOYUTAI_CHAR_COLORS[ci % MOYUTAI_CHAR_COLORS.length];
                    const isOff = c.enabled === false;
                    return `
                      <div class="fg-roster-cell${curCharIdx === ci ? ' active' : ''}${isOff ? ' off' : ''}" style="--char-clr:${clr};" data-scope-tab="${ci}" title="${ci + 1}. ${moyutaiEscapeHtml(c.name)}（点名牌切换编辑，点右侧圆点开关出场）">
                        <span class="fg-roster-lbl">${ci + 1}. ${moyutaiEscapeHtml(c.name)}</span>
                        <button type="button" class="fg-roster-state-dot" data-roster-toggle="${ci}" title="${isOff ? '点击恢复出场' : '点击关闭出场'}">${isOff ? '○' : '●'}</button>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : ''}
            `}

            ${curChar ? `
              <div class="fg-compact-row-scroll" style="padding:2px 0;">
                <button type="button" class="fg-nb xs ${curChar.enabled !== false ? 'active' : ''}" id="fg_m_cur_char_on">${curChar.enabled !== false ? '👁️出场' : '🚫关闭'}</button>
                <button type="button" class="fg-nb xs ${curChar.stripDefaultOutfit !== false ? 'active' : ''}" id="fg_m_cur_char_strip">${curChar.stripDefaultOutfit !== false ? '已脱原服' : '留原服'}</button>
                <button type="button" class="fg-nb xs ${Array.isArray(curChar.center) && !moyutaiState.globalAiPosition ? 'active' : ''}" id="fg_m_cur_char_pos">${Array.isArray(curChar.center) ? `📍${curChar.center[0].toFixed(2)},${curChar.center[1].toFixed(2)}` : '📍AI站位'}</button>
                ${curChar.rawOverride ? `<button type="button" class="fg-nb xs" id="fg_m_cur_char_reset">↺原版</button>` : ''}
                <button type="button" class="fg-nb xs danger" id="fg_m_cur_char_del">删除</button>
              </div>

              <div style="display:flex;flex-direction:column;gap:4px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                  <label style="font-size:11px;font-weight:700;color:${MOYUTAI_CHAR_COLORS[curCharIdx % MOYUTAI_CHAR_COLORS.length]};">✨ 角色 ${curCharIdx + 1} 正面</label>
                  <button type="button" class="fg-nb xs ${moyutaiRuntime.activeTagSheet === 'charPos' ? 'active' : ''}" data-open-tag-sheet="charPos">🏷️ 译文 (<span data-tag-cnt="charPos">${curCharPosVal ? curCharPosVal.split(',').map((s) => s.trim()).filter(Boolean).length : 0}</span>)</button>
                </div>
                <div class="fg-ac-wrap">
                  <textarea class="fg-nai-ta fg-prompt-hero" id="fg_m_char_pos_ta" rows="5" placeholder="直接打半个角色名（如 芙宁）或中文外貌/动作词自动补全...">${moyutaiEscapeHtml(curCharPosVal)}</textarea>
                  <div class="fg-ac-menu" id="fg_m_char_pos_ac"></div>
                </div>
              </div>

              ${moyutaiRenderBlocksSection('char', curCharIdx, maxChars)}

              <div style="display:flex;flex-direction:column;gap:4px;padding-top:4px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                  <label style="font-size:11px;font-weight:700;color:#e11d48;">🚫 角色 ${curCharIdx + 1} 负面 UC</label>
                  <button type="button" class="fg-nb xs ${moyutaiRuntime.activeTagSheet === 'charNeg' ? 'active' : ''}" data-open-tag-sheet="charNeg">🏷️ 译文 (<span data-tag-cnt="charNeg">${curCharNegVal ? curCharNegVal.split(',').map((s) => s.trim()).filter(Boolean).length : 0}</span>)</button>
                </div>
                <div class="fg-ac-wrap">
                  <textarea class="fg-nai-ta" id="fg_m_char_neg_ta" rows="2" style="min-height:62px;border-color:rgba(225,29,72,.3);" placeholder="仅屏蔽此角色不需要的元素（如 glasses, hat...）">${moyutaiEscapeHtml(curCharNegVal)}</textarea>
                  <div class="fg-ac-menu" id="fg_m_char_neg_ac"></div>
                </div>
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
        ['eggs', `✨ 彩蛋(${moyutaiRuntime.eggCatalogLoaded ? moyutaiRuntime.eggCatalog.length : moyutaiRuntime.eggTotalCount})`],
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

  // ==================== 官网风格独立画布（NovelAI V5 Stage + 5x5 A1-E5 站位叠层 + 历史回填） ====================
  function moyutaiRenderCanvasColumn(chatu8, inspector) {
    const hist = moyutaiRuntime.history;
    const activeIdx = hist.length ? Math.max(0, hist.findIndex((h) => h.id === moyutaiRuntime.activeHistoryId)) : -1;
    const active = activeIdx >= 0 ? hist[activeIdx] : (hist[0] || null);
    const effBackend = inspector.effBackend || 'novelai';
    const bLabel = (chatu8.backends && chatu8.backends[effBackend] && chatu8.backends[effBackend].label) || effBackend;
    const pinColors = ['#ec4899', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#84cc16'];
    const gridCols = ['A', 'B', 'C', 'D', 'E'];
    const gridCells = [];
    for (let r = 1; r <= 5; r++) {
      for (let c = 0; c < 5; c++) gridCells.push(`${gridCols[c]}${r}`);
    }
    const enabledChars = moyutaiState.chars.map((c, idx) => ({ c, idx })).filter((x) => x.c && x.c.enabled !== false);
    const gridOverlayHtml = moyutaiRuntime.canvasGridOpen ? `
      <div class="fg-canvas-grid-overlay" id="fg_m_canvas_grid">
        ${gridCells.map((lbl) => `<div class="fg-canvas-grid-cell">${lbl}</div>`).join('')}
        ${enabledChars.map(({ c, idx }, ord) => {
          const cx = Array.isArray(c.center) ? Number(c.center[0]) : Math.min(0.85, Math.max(0.15, (ord + 1) / (enabledChars.length + 1)));
          const cy = Array.isArray(c.center) ? Number(c.center[1]) : 0.5;
          const col = pinColors[ord % pinColors.length];
          return `
            <div class="fg-canvas-pin" data-canvas-pin="${idx}" style="left:${(cx * 100).toFixed(1)}%;top:${(cy * 100).toFixed(1)}%;background:${col};" title="拖动调整 ${moyutaiEscapeHtml(c.name || `角色${ord + 1}`)} 站位">
              ${ord + 1}
              <span class="fg-canvas-pin-lbl">${moyutaiEscapeHtml(c.name || `角色${ord + 1}`)}</span>
            </div>`;
        }).join('')}
      </div>
    ` : '';

    const topCanvasBar = `
      <div class="fg-nai-canvas-bar">
        <div class="fg-nai-canvas-meta">
          ${hist.length > 1 ? `
            <button type="button" class="fg-nb xs" id="fg_m_hist_prev" ${activeIdx <= 0 ? 'disabled' : ''}>◀</button>
            <span style="font-weight:800;color:var(--nai-text);">${activeIdx + 1} / ${hist.length}</span>
            <button type="button" class="fg-nb xs" id="fg_m_hist_next" ${activeIdx >= hist.length - 1 ? 'disabled' : ''}>▶</button>
          ` : `<span style="font-weight:800;color:var(--nai-text);">🖼️ 官网风格画布</span>`}
          <span>${moyutaiEscapeHtml(active ? `${active.styleName || '默认'} · ${active.backend || bLabel}` : `${inspector.style.presetName || '默认'} · ${bLabel}`)}</span>
        </div>
        <div class="fg-nai-canvas-acts">
          <button type="button" class="fg-nb xs gold" id="fg_m_canvas_regen" ${moyutaiRuntime.generating ? 'disabled' : ''}>🔁重绘</button>
          <button type="button" class="fg-nb xs ${moyutaiRuntime.canvasGridOpen ? 'active' : ''}" id="fg_m_canvas_grid_toggle" title="叠加 NAI 官网 5×5 A1–E5 角色坐标网，直接在图上拖站位">📍站位</button>
          ${active && active.stateSnapshot ? `<button type="button" class="fg-nb xs" id="fg_m_hist_restore" title="一键还原这张图当时的正负面、积木和角色设置">↺还原</button>` : ''}
          ${active ? `
            <button type="button" class="fg-nb xs" id="fg_m_zoom_open">🔍放大</button>
            <button type="button" class="fg-nb xs ${moyutaiState.blurResult ? 'active' : ''}" id="fg_m_blur_toggle">${moyutaiState.blurResult ? '👁️去码' : '🙈打码'}</button>
            <button type="button" class="fg-nb xs" id="fg_m_set_style_cover">🎨封面</button>
            <a class="fg-nb xs" href="${active.imageData}" download="moyutai_${active.ts}.png" style="text-decoration:none;">💾保存</a>
            <button type="button" class="fg-nb xs danger" id="fg_m_hist_del" title="删除当前这张历史图">🗑️删图</button>
          ` : ''}
        </div>
      </div>
      ${moyutaiRuntime.canvasGridOpen ? `
        <div class="fg-canvas-grid-bar">
          <span>📍 <b>NAI 官网 5×5 坐标网</b>：${enabledChars.length ? enabledChars.map(({ c }, ord) => `${ord + 1}.${moyutaiEscapeHtml(c.name || `角色${ord + 1}`)}(${Array.isArray(c.center) ? `${Number(c.center[0]).toFixed(2)},${Number(c.center[1]).toFixed(2)}` : 'AI自动'})`).join(' · ') : '当前未选角色槽，可去「👥 角色」加人后拖站位'}</span>
          ${enabledChars.length ? `<button type="button" class="fg-nb xs" id="fg_m_canvas_grid_reset">↺ 恢复AI自动站位</button>` : ''}
        </div>
      ` : ''}
    `;

    const stageInner = active
      ? `
        <div class="fg-stage-img-box">
          <img id="fg_m_stage_img" class="fg-stage-img${moyutaiState.blurResult ? ' blurred' : ''}" src="${active.imageData}" alt="生成结果" title="点击全屏放大查看" />
          ${gridOverlayHtml}
        </div>
      `
      : `
        <div class="fg-stage-empty">
          <div style="font-size:28px;margin-bottom:6px;color:var(--nai-gold);">✦</div>
          <div style="font-size:14px;font-weight:800;color:var(--nai-text);margin-bottom:6px;">摸鱼台独立画布</div>
          <div style="font-size:12px;line-height:1.6;max-width:320px;color:var(--nai-muted);">
            写好正负面或点 <b>🎲盲盒</b> 后点击生成即在此沉浸看图；支持 <b>5×5 A1–E5 站位网</b>、<b>历史胶片切换</b> 与 <b>一键还原提示词</b>。
          </div>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:12px;flex-wrap:wrap;">
            <button type="button" class="fg-nb sm gold" id="fg_m_canvas_empty_gen" ${moyutaiRuntime.generating ? 'disabled' : ''}>✦ 立即生成</button>
            <button type="button" class="fg-nb sm" data-studio-page="pos">✏️ 回正面写词</button>
          </div>
          ${gridOverlayHtml}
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
          ${hist.map((h, hi) => `
            <button type="button" class="fg-film-item${active && h.id === active.id ? ' active' : ''}" data-hist-id="${h.id}" title="${moyutaiEscapeHtml(`#${hi + 1} · ${h.backend} · ${h.styleName}`)}">
              <img src="${h.imageData}" alt="历史" />
            </button>
          `).join('')}
          ${hist.length > 1 ? `<button type="button" class="fg-nb xs danger" id="fg_m_hist_clear" style="flex-shrink:0;align-self:center;margin-left:4px;">🧹 清空</button>` : ''}
        </div>`
      : '';

    const inspHtml = moyutaiRenderInspectorBody(inspector);
    const withStyle = moyutaiState.inspectorWithStyle !== false;
    const isZh = moyutaiState.inspectorLang !== 'en';
    return `
      ${topCanvasBar}
      <div class="fg-stage-wrap fg-nai-stage-dark${active ? ' has-image' : ''}">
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

  // ==================== 按需滑出抽屉（方案 A：统一 5 合 1 素材滑出抽屉 + 专属实发抽屉 + 角色搜库抽屉） ====================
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

    if (pt === 'inspector') {
      const withStyle = moyutaiState.inspectorWithStyle !== false;
      const isZh = moyutaiState.inspectorLang !== 'en';
      const effBackend = (inspector && inspector.effBackend) || 'novelai';
      const bLabel = (chatu8.backends && chatu8.backends[effBackend] && chatu8.backends[effBackend].label) || effBackend;
      return `
        <div class="fg-picker-mask" id="fg_m_picker_mask">
          <div class="fg-picker-drawer" id="fg_m_picker_drawer">
            <div class="fg-picker-hd">
              <span class="fg-nai-sec-title" style="white-space:nowrap;">👁️ 实发透视镜</span>
              <div style="display:flex;align-items:center;gap:4px;">
                <button type="button" class="fg-nb xs" id="fg_m_p_copy_en">📋 复制英文</button>
                <button type="button" class="fg-nb xs" id="fg_m_picker_close">✕ 完成</button>
              </div>
            </div>
            <div class="fg-picker-insp-bar">
              <div class="fg-picker-insp-group">
                <button type="button" class="fg-nb xs ${withStyle ? 'active' : ''}" id="fg_m_p_insp_with_style">含画风后</button>
                <button type="button" class="fg-nb xs ${!withStyle ? 'active' : ''}" id="fg_m_p_insp_raw_only">仅正文积木</button>
                <button type="button" class="fg-nb xs ${isZh ? 'active' : ''}" id="fg_m_p_insp_zh">中文对照</button>
                <button type="button" class="fg-nb xs ${!isZh ? 'active' : ''}" id="fg_m_p_insp_en">实发英文</button>
              </div>
              <select class="fg-nai-sel" id="fg_m_p_syntax_mode" style="width:auto;padding:2px 6px;font-size:10.5px;">
                <option value="auto" ${moyutaiState.useNaiDivideRoles === 'auto' ? 'selected' : ''}>格式: 自动 (${moyutaiEscapeHtml(bLabel)})</option>
                <option value="on" ${moyutaiState.useNaiDivideRoles === 'on' ? 'selected' : ''}>NAI 分角色</option>
                <option value="off" ${moyutaiState.useNaiDivideRoles === 'off' ? 'selected' : ''}>扁平拼接</option>
                <option value="comfy_sd" ${moyutaiState.useNaiDivideRoles === 'comfy_sd' ? 'selected' : ''}>ComfyUI / SD</option>
              </select>
            </div>
            <div class="fg-picker-body" id="fg_m_picker_body" data-picker-insp-body="1">${bodyHtml}</div>
          </div>
        </div>
      `;
    }

    if (pt === 'chars') {
      return `
        <div class="fg-picker-mask" id="fg_m_picker_mask">
          <div class="fg-picker-drawer" id="fg_m_picker_drawer">
            <div class="fg-picker-hd">
              <span class="fg-nai-sec-title">🔍 19 万同人角色库（点击即加入角色槽）</span>
              <button type="button" class="fg-nb xs" id="fg_m_picker_close">✕ 完成</button>
            </div>
            <div class="fg-picker-body" id="fg_m_picker_body">${bodyHtml}</div>
          </div>
        </div>
      `;
    }

    const navTabs = [
      ['eggs', '✨彩蛋'],
      ['outfits', '👗服装'],
      ['tags', '📖词典'],
      ['styles', '🎨画风'],
      ['myblocks', '⭐我的'],
    ];

    return `
      <div class="fg-picker-mask" id="fg_m_picker_mask">
        <div class="fg-picker-drawer" id="fg_m_picker_drawer">
          <div class="fg-picker-hd">
            <div class="fg-picker-tabs" style="overflow-x:auto;flex-wrap:nowrap;scrollbar-width:none;">
              ${navTabs.map(([k, lbl]) => `<button type="button" class="fg-nb xs ${pt === k ? 'active' : ''}" data-open-pick="${k}" style="flex-shrink:0;">${lbl}</button>`).join('')}
            </div>
            <button type="button" class="fg-nb xs" id="fg_m_picker_close" style="flex-shrink:0;">✕ 完成</button>
          </div>
          <div class="fg-picker-body" id="fg_m_picker_body">${bodyHtml}</div>
        </div>
      </div>
    `;
  }

  function moyutaiRenderPickerChars(chatu8) {
    const maxChars = moyutaiGetMaxChars(moyutaiState, chatu8);
    const totalCount = Array.isArray(records) ? records.length : 0;
    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;color:var(--nai-muted);">
        <span>🔓 全库解锁 <b>${totalCount.toLocaleString()}</b> 位角色（独立于绿灯）</span>
        <span>已选 <b>${moyutaiState.chars.length}/${maxChars}</b></span>
      </div>
      <div style="display:flex;gap:5px;align-items:center;">
        <input type="text" class="fg-nai-inp" id="fg_m_char_search" style="flex:1;" value="${moyutaiEscapeHtml(moyutaiRuntime.charSearchQuery)}" placeholder="搜角色名 / 英文Tag / 作品名（如 桃山未来 / 原神 / miku）..." />
        ${moyutaiRuntime.charSearchQuery ? `<button type="button" class="fg-nb xs" id="fg_m_char_search_clear">✕</button>` : ''}
      </div>
      <div id="fg_m_char_search_status" style="font-size:11px;color:var(--nai-muted);"></div>
      <div id="fg_m_char_search_res" style="display:flex;flex-wrap:wrap;gap:5px;max-height:240px;overflow-y:auto;"></div>
    `;
  }

  function moyutaiEggPathSegs(e) {
    const raw = String((e && e.pathName) || '').trim();
    if (!raw) return ['未分组', ''];
    const parts = raw.split(/\s*\/\s*/).filter(Boolean);
    return [parts[0] || '未分组', parts[1] || ''];
  }

  function moyutaiGetEggPackItems() {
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
      return true;
    });
  }

  function moyutaiRenderEggCategoryBars() {
    if (!moyutaiRuntime.eggCatalog.length) return '';
    const base = moyutaiGetEggPackItems();
    if (!base.length) return '';
    const l1Map = new Map();
    for (let i = 0; i < base.length; i++) {
      const [l1] = moyutaiEggPathSegs(base[i]);
      l1Map.set(l1, (l1Map.get(l1) || 0) + 1);
    }
    if (l1Map.size <= 1) {
      moyutaiRuntime.eggCatL1 = '';
      moyutaiRuntime.eggCatL2 = '';
      return '';
    }
    if (moyutaiRuntime.eggCatL1 && !l1Map.has(moyutaiRuntime.eggCatL1)) {
      moyutaiRuntime.eggCatL1 = '';
      moyutaiRuntime.eggCatL2 = '';
    }
    const curL1 = moyutaiRuntime.eggCatL1 || '';
    const l1List = Array.from(l1Map.entries());
    const l2Map = new Map();
    if (curL1) {
      for (let i = 0; i < base.length; i++) {
        const [l1, l2] = moyutaiEggPathSegs(base[i]);
        if (l1 === curL1 && l2) l2Map.set(l2, (l2Map.get(l2) || 0) + 1);
      }
    }
    if (moyutaiRuntime.eggCatL2 && !l2Map.has(moyutaiRuntime.eggCatL2)) {
      moyutaiRuntime.eggCatL2 = '';
    }
    const curL2 = moyutaiRuntime.eggCatL2 || '';
    const l1Html = `
      <div class="fg-compact-row-scroll" style="padding:1px 0;">
        <button type="button" class="fg-nb xs ${!curL1 ? 'active' : ''}" data-egg-cat-l1="">全部分类(${base.length})</button>
        ${l1List.map(([name, cnt]) => `<button type="button" class="fg-nb xs ${curL1 === name ? 'active' : ''}" data-egg-cat-l1="${moyutaiEscapeHtml(name)}">${moyutaiEscapeHtml(name)}(${cnt})</button>`).join('')}
      </div>
    `;
    const l2Html = l2Map.size >= 2 ? `
      <div class="fg-compact-row-scroll" style="padding:0 0 2px;">
        <button type="button" class="fg-nb xs ${!curL2 ? 'active' : ''}" data-egg-cat-l2="">全部子类</button>
        ${Array.from(l2Map.entries()).map(([name, cnt]) => `<button type="button" class="fg-nb xs ${curL2 === name ? 'active' : ''}" data-egg-cat-l2="${moyutaiEscapeHtml(name)}">${moyutaiEscapeHtml(name)}(${cnt})</button>`).join('')}
      </div>
    ` : '';
    return l1Html + l2Html;
  }

  function moyutaiFilterEggs() {
    const q = moyutaiRuntime.eggSearchQuery.trim().toLowerCase();
    const nf = moyutaiState.sceneNsfwMode || 'all';
    if (q) {
      const deepSet = (moyutaiRuntime.eggDeepMatchQuery === q) ? moyutaiRuntime.eggDeepMatchKeys : null;
      return moyutaiRuntime.eggCatalog.filter((e) => {
        const packId = String(e.packId || '').replace(/^codex_/, '');
        const nsfw = e.nsfw === true || /r18|18禁/i.test(packId + ' ' + e.pathName);
        if (nf === 'safe' && nsfw) return false;
        if (nf === 'nsfw' && !nsfw) return false;
        if (deepSet && deepSet.has(`${e.packId}::${e.id}`)) return true;
        const hay = `${e.title || ''} ${e.pathName || ''} ${e.snippet || e.tags || e.prompt || ''} ${e.authors || ''}`.toLowerCase();
        return hay.includes(q);
      });
    }
    const base = moyutaiGetEggPackItems();
    const curL1 = moyutaiRuntime.eggCatL1 || '';
    const curL2 = moyutaiRuntime.eggCatL2 || '';
    if (!curL1) return base;
    return base.filter((e) => {
      const [l1, l2] = moyutaiEggPathSegs(e);
      if (l1 !== curL1) return false;
      if (curL2 && l2 !== curL2) return false;
      return true;
    });
  }

  function moyutaiRenderEggsListHtml() {
    if (!moyutaiRuntime.eggCatalogLoaded && moyutaiRuntime.eggCatalogLoading) {
      return `<div style="text-align:center;padding:20px 8px;color:var(--nai-muted);">正在按需加载轻量彩蛋目录…</div>`;
    }
    if (!moyutaiRuntime.eggCatalog.length) {
      return `<div style="text-align:center;padding:20px 8px;color:var(--nai-muted);">
        还没有同步云端彩蛋包。<br/>
        <button type="button" class="fg-nb gold" style="margin-top:10px;" id="fg_m_sync_empty">☁️ 一键同步 25,355 彩蛋 + 12.3万词典</button>
      </div>`;
    }
    const allItems = moyutaiFilterEggs();
    if (!allItems.length) return `<div style="text-align:center;padding:16px;color:var(--nai-muted);">当前筛选无匹配彩蛋</div>`;
    const perPage = 24;
    const totalPages = Math.max(1, Math.ceil(allItems.length / perPage));
    const curPg = Math.min(totalPages, Math.max(1, Number(moyutaiRuntime.eggPickerPage) || 1));
    moyutaiRuntime.eggPickerPage = curPg;
    const items = allItems.slice((curPg - 1) * perPage, curPg * perPage);
    const globalBlur = moyutaiState.blurEggs !== false;
    return `
      <div class="fg-egg-wall">
        ${items.map((e, i) => {
          const cardKey = `${e.packId}::${e.id}`;
          const isBlurred = globalBlur && !moyutaiRuntime.unblurredEggKeys.has(cardKey);
          const effW = (typeof eggGetEffectiveWeight === 'function') ? eggGetEffectiveWeight(e.packId, e.pathName, e.id) : 1;
          const wBadge = effW === 0 ? '○不随' : (effW < 1 ? '◐低权' : '');
          const hasCodexZh = Boolean(e.hasZhMap || (e.zhMap && typeof e.zhMap === 'object' && Object.keys(e.zhMap).length > 0));
          const hasCodexNote = Boolean(e.hasNote || (e.note && String(e.note).trim()));
          const zhBadge = hasCodexZh && hasCodexNote ? '📖专译·注' : (hasCodexZh ? '🏷️专译' : (hasCodexNote ? '📝有注' : ''));
          return `
          <div class="fg-egg-tile-wrap">
            ${e.thumbUrl ? `
              <div class="fg-egg-tile-media">
                <img class="fg-egg-tile-img${isBlurred ? ' is-blurred' : ''}" loading="lazy" src="${moyutaiEscapeHtml(e.thumbUrl)}" alt="${moyutaiEscapeHtml(e.title)}" />
                ${isBlurred ? `<div class="fg-egg-blur-veil">🙈 已打码</div>` : ''}
                ${wBadge ? `<span class="fg-egg-wbadge">${wBadge}</span>` : ''}
                ${zhBadge ? `<span class="fg-egg-wbadge zh">${zhBadge}</span>` : ''}
                ${globalBlur ? `<button type="button" class="fg-egg-unblur-btn" data-egg-unblur="${moyutaiEscapeHtml(cardKey)}">${isBlurred ? '👁看图' : '🙈打码'}</button>` : ''}
              </div>
            ` : ((e.snippet || e.tags || e.prompt) ? `<div class="fg-egg-tile-snip">${moyutaiEscapeHtml(String(e.snippet || e.tags || e.prompt).slice(0, 90))}</div>` : '')}
            <div class="fg-egg-tile-meta" style="padding:5px 6px;">
              <div class="fg-egg-tile-t">${moyutaiEscapeHtml(e.title || `彩蛋 #${i + 1}`)}${!e.thumbUrl && wBadge ? ` <span class="fg-egg-wbadge inline">${wBadge}</span>` : ''}${!e.thumbUrl && zhBadge ? ` <span class="fg-egg-wbadge zh inline">${zhBadge}</span>` : ''}</div>
              <div class="fg-egg-tile-s">${moyutaiEscapeHtml(e.pathName || e.packName || e.packId)}</div>
            </div>
            <div class="fg-egg-tile-acts">
              <button type="button" class="fg-nb xs gold" data-pick-egg-id="${moyutaiEscapeHtml(e.id)}" data-pick-egg-pack="${moyutaiEscapeHtml(e.packId)}" data-pick-egg-mode="add">＋叠积木</button>
              <button type="button" class="fg-nb xs" data-pick-egg-id="${moyutaiEscapeHtml(e.id)}" data-pick-egg-pack="${moyutaiEscapeHtml(e.packId)}" data-pick-egg-mode="replace">↻换场景</button>
              <button type="button" class="fg-nb xs" data-egg-ruby-id="${moyutaiEscapeHtml(e.id)}" data-egg-ruby-pack="${moyutaiEscapeHtml(e.packId)}" title="全宽查看上下行中英对照并单点加词">📖词</button>
            </div>
          </div>
        `;
        }).join('')}
      </div>
      ${totalPages > 1 ? `
        <div style="display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 0 4px;">
          <button type="button" class="fg-nb xs" data-egg-page="${curPg - 1}" ${curPg <= 1 ? 'disabled' : ''}>◀ 上一页</button>
          <span style="font-size:11px;color:var(--nai-muted);">第 <b>${curPg}</b> / ${totalPages} 页 · 共 ${allItems.length} 条</span>
          <button type="button" class="fg-nb xs" data-egg-page="${curPg + 1}" ${curPg >= totalPages ? 'disabled' : ''}>下一页 ▶</button>
        </div>
      ` : ''}
      <div style="font-size:10px;color:var(--nai-muted);text-align:center;padding-top:4px;">致谢：法典图鉴 (Enter) · 戒红所 · 梦神 · 拉风de茶 · 无间的种 · 凉夏之夜</div>
    `;
  }

  function moyutaiRenderPickerEggs() {
    const sf = moyutaiState.sceneSourceFilter || 'korean';
    const nf = moyutaiState.sceneNsfwMode || 'all';
    return `
      <div style="font-size:10.5px;padding:4px 7px;border-radius:6px;background:var(--nai-pin-bg);color:var(--nai-pin-tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
        💡 自动分流：构图进全局 · 服装穿角色并脱原服 · 搜词自动跨全包
      </div>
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
      <div id="fg_m_egg_cat_box">${moyutaiRenderEggCategoryBars()}</div>
      <div id="fg_m_egg_list_box">${moyutaiRenderEggsListHtml()}</div>
    `;
  }

  function moyutaiRenderPickerOutfits() {
    const list = Array.isArray(outfits) ? outfits : [];
    const activeOutfitIds = moyutaiGetActiveAtlasOutfitIndices().slice(0, 12);
    const q = moyutaiRuntime.outfitSearchQuery.trim().toLowerCase();
    const hits = [];
    for (let i = 0; i < list.length && hits.length < 40; i++) {
      const o = list[i];
      if (!o) continue;
      const name = String(o[0] || '');
      const work = moyutaiGetOutfitWorkLabel(o);
      const keysStr = Array.isArray(o[1]) ? o[1].join(' ') : String(o[1] || '');
      const tags = moyutaiParseOutfitPrompt(o);
      if (!q || name.toLowerCase().includes(q) || work.toLowerCase().includes(q) || keysStr.toLowerCase().includes(q) || tags.toLowerCase().includes(q)) {
        hits.push({ idx: i, name, work, tags });
      }
    }
    const pendingCi = Number.isInteger(moyutaiRuntime.pendingOutfitTargetChar) && moyutaiState.chars[moyutaiRuntime.pendingOutfitTargetChar]
      ? moyutaiRuntime.pendingOutfitTargetChar
      : null;
    const pendingChar = pendingCi !== null ? moyutaiState.chars[pendingCi] : null;
    return `
      ${pendingChar ? `
        <div class="fg-lucky-confirm" style="margin-bottom:2px;">
          <span>👗 正在为 <b>角色 ${pendingCi + 1}（${moyutaiEscapeHtml(pendingChar.name)}）</b> 挑服装，点选后自动绑定</span>
          <button type="button" class="fg-nb xs" id="fg_m_cancel_pending_outfit">取消指定</button>
        </div>
      ` : ''}
      ${activeOutfitIds.length ? `
        <div class="fg-nai-sec">
          <div style="font-size:11.5px;font-weight:800;color:var(--nai-green-tx);">● 当前图鉴已穿戴服装（点一下直接穿上）：</div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${activeOutfitIds.map((idx) => {
              const o = list[idx];
              if (!o) return '';
              return `<button type="button" class="fg-nb sm gold" data-pick-outfit="${idx}">＋ 👗 ${moyutaiEscapeHtml(o[0] || '服装')}</button>`;
            }).join('')}
          </div>
        </div>
      ` : ''}
      <div style="display:flex;gap:4px;flex-wrap:wrap;">
        ${['女仆','泳装','旗袍','水手服','婚纱','礼服'].map((kw) => `<button type="button" class="fg-nb xs" data-outfit-quick="${kw}">${kw}</button>`).join('')}
      </div>
      <input type="text" class="fg-nai-inp" id="fg_m_outfit_q" value="${moyutaiEscapeHtml(moyutaiRuntime.outfitSearchQuery)}" placeholder="搜 100,000+ 套服装（名字/作品/英文词）..." />
      <div id="fg_m_outfit_list" style="display:flex;flex-direction:column;gap:6px;">
        ${hits.length === 0
          ? `<div style="text-align:center;color:var(--nai-muted);padding:16px;">${list.length ? '无匹配服装' : '请先在状态页同步服装档案库'}</div>`
          : hits.map((h) => `
            <div class="fg-nai-sec" style="padding:7px 8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span style="font-weight:700;font-size:12px;">👗 ${moyutaiEscapeHtml(h.name)} <span style="font-size:10.5px;color:var(--nai-muted);font-weight:400;">${moyutaiEscapeHtml(h.work)}</span></span>
                <button type="button" class="fg-nb xs gold" data-pick-outfit="${h.idx}">＋穿上</button>
              </div>
              ${moyutaiRenderBilingualPills(h.tags, { maxShow: 14, addable: true })}
            </div>
          `).join('')}
      </div>
    `;
  }

  function moyutaiRenderDictionaryCategories() {
    const bank = tagBankGetStatus();
    if (!bank.ready || !tagBankData || !Array.isArray(tagBankData.tags)) return '';
    const counts = new Array(bank.categories.length).fill(0);
    for (let i = 0; i < tagBankData.tags.length; i++) {
      const ci = tagBankData.tags[i][2];
      if (ci >= 0 && ci < counts.length) counts[ci]++;
    }
    const curCat = moyutaiRuntime.tagBankCategory;
    const isSearching = Boolean(moyutaiRuntime.tagBankQuery.trim());
    const choices = [['全部', tagBankData.tags.length], ...bank.categories.map((c, idx) => [c, counts[idx] || 0])];
    const curLabel = curCat >= 0 && bank.categories[curCat]
      ? `${bank.categories[curCat]} (${counts[curCat] || 0})`
      : `全部 (${tagBankData.tags.length})`;
    const isOpen = moyutaiRuntime.dictCatsOpen !== false;

    const focusBarHtml = `
      <div class="fg-dict-focus-bar">
        <span class="fg-dict-focus-lbl">📂 分类：<b>${moyutaiEscapeHtml(curLabel)}</b></span>
        <button type="button" class="fg-nb xs ${isOpen ? 'active' : ''}" data-tb-toggle-cats="1">${isOpen ? '收起分类 ▴' : `展开全部 ${bank.categories.length} 类 ▾`}</button>
      </div>`;

    const gridHtml = isOpen ? `
      <div class="fg-dict-cat-grid">
        ${choices.map(([cat, cnt], index) => {
          const isAct = curCat === index - 1 && !isSearching;
          return `<button type="button" class="fg-dict-cat-cell ${isAct ? 'active' : ''}" data-tb-cat="${index - 1}" title="${moyutaiEscapeHtml(cat)} (${cnt})"><span class="fg-dc-lbl">${moyutaiEscapeHtml(cat)}</span><span class="fg-dc-cnt">${cnt}</span></button>`;
        }).join('')}
      </div>` : '';

    let subHtml = '';
    if (curCat >= 0 && Array.isArray(tagBankData.subCategories) && Array.isArray(tagBankData.subCategories[curCat]) && !isSearching) {
      const subs = tagBankData.subCategories[curCat];
      const subCounts = new Array(subs.length).fill(0);
      for (let i = 0; i < tagBankData.tags.length; i++) {
        const it = tagBankData.tags[i];
        if (it[2] === curCat && Number.isInteger(it[4]) && it[4] >= 0 && it[4] < subCounts.length) subCounts[it[4]]++;
      }
      subHtml = `
        <div class="fg-dict-subbar">
          <button type="button" class="fg-dict-subchip ${moyutaiRuntime.tagBankSubCat < 0 ? 'active' : ''}" data-tb-sub="-1">全部子类 (${counts[curCat] || 0})</button>
          ${subs.map((sName, si) => `<button type="button" class="fg-dict-subchip ${moyutaiRuntime.tagBankSubCat === si ? 'active' : ''}" data-tb-sub="${si}">${moyutaiEscapeHtml(sName)} (${subCounts[si] || 0})</button>`).join('')}
        </div>`;
    }
    return focusBarHtml + gridHtml + subHtml;
  }

  function moyutaiRenderDictionaryResults() {
    const query = moyutaiRuntime.tagBankQuery.trim();
    const srcFilter = moyutaiRuntime.dictSrcFilter || 'all';
    const bankStat = tagBankGetStatus();
    if (srcFilter !== 'all' && bankStat.ready && !bankStat.hasSrcCode) {
      return `
        <div class="fg-dict-upgrade-tip">
          <div>当前为旧版 5 列词典缓存，更新至新版词典即可区分 <b>法典精译</b> 与 <b>D站词典</b> 并修复最新分类。</div>
          <div style="margin-top:8px;display:flex;justify-content:center;gap:6px;">
            <button type="button" class="fg-nb sm gold" data-goto-cloud-center="1">☁️ 前往云端资源中心更新</button>
          </div>
        </div>`;
    }
    const rawResults = query
      ? moyutaiSearchAutocomplete(query, 240)
      : (tagBankData && Array.isArray(tagBankData.tags)
        ? tagBankData.tags
            .filter((it) => {
              if (moyutaiRuntime.tagBankCategory >= 0 && it[2] !== moyutaiRuntime.tagBankCategory) return false;
              if (moyutaiRuntime.tagBankCategory >= 0 && moyutaiRuntime.tagBankSubCat >= 0 && it[4] !== moyutaiRuntime.tagBankSubCat) return false;
              return true;
            })
            .map((it) => ({ en: it[0], zh: it[1], srcCode: (it.length >= 6 && (it[5] === 'c' || it[5] === 'd')) ? it[5] : '' }))
        : []);
    const allResults = srcFilter === 'all'
      ? rawResults
      : rawResults.filter((it) => it.srcCode === srcFilter);
    if (!allResults.length) {
      const ready = tagZhGetStatus().ready || bankStat.ready;
      if (!ready) {
        return `
          <div class="fg-dict-upgrade-tip">
            <div>词典尚未同步，前往设置页「☁️ 云端资源中心」一键拉取后即可按 16 大类查词。</div>
            <div style="margin-top:8px;"><button type="button" class="fg-nb sm gold" data-goto-cloud-center="1">☁️ 前往云端资源中心</button></div>
          </div>`;
      }
      const message = query ? '当前来源筛选下没有匹配的词条' : (srcFilter !== 'all' ? '该分类下暂无此来源词条，可切回「全部」查看' : '输入中文或英文查词');
      return `<div style="text-align:center;padding:24px 8px;color:var(--nai-muted);font-size:12px;">${message}</div>`;
    }
    const perPage = 36;
    const totalPages = Math.max(1, Math.ceil(allResults.length / perPage));
    const curPg = Math.min(totalPages, Math.max(1, Number(moyutaiRuntime.tagBankPage) || 1));
    moyutaiRuntime.tagBankPage = curPg;
    const pageItems = allResults.slice((curPg - 1) * perPage, curPg * perPage);
    const negative = moyutaiRuntime.tagBankTarget === 'neg';
    const curStr = negative ? String(moyutaiState.customNegative || '') : String(moyutaiGetPositiveText() || '');
    const pickedSet = new Set(curStr.split(/[,，\n]/).map((s) => tagZhNormKey(s)).filter(Boolean));

    const cardsHtml = pageItems.map(({ en, zh, srcCode }) => {
      const isSel = pickedSet.has(tagZhNormKey(en));
      const srcBadge = srcCode === 'c'
        ? '<span class="fg-dict-src-badge is-c">法典</span>'
        : (srcCode === 'd' ? '<span class="fg-dict-src-badge is-d">D站</span>' : '');
      return `
        <button type="button" class="fg-dict-card ${isSel ? 'sel' : ''}" data-tb-add="${moyutaiEscapeHtml(en)}" title="${moyutaiEscapeHtml(en)}">
          <div class="fg-dict-card-top">
            <span class="fg-dict-zh">${moyutaiEscapeHtml(zh || en)}</span>
            <span class="fg-dict-top-r">${srcBadge}<span class="fg-dict-mark">${isSel ? '✓' : '＋'}</span></span>
          </div>
          <div class="fg-dict-en">${moyutaiEscapeHtml(en)}</div>
        </button>`;
    }).join('');

    const pagerHtml = totalPages > 1 ? `
      <div class="fg-dict-pager">
        <button type="button" class="fg-nb xs" data-tb-page="${curPg - 1}" ${curPg <= 1 ? 'disabled' : ''}>◀ 上一页</button>
        <span style="font-size:11px;color:var(--nai-muted);">第 <b>${curPg}</b> / ${totalPages} 页 · 共 ${allResults.length} 词</span>
        <button type="button" class="fg-nb xs" data-tb-page="${curPg + 1}" ${curPg >= totalPages ? 'disabled' : ''}>下一页 ▶</button>
      </div>` : '';

    return `<div class="fg-dict-grid">${cardsHtml}</div>${pagerHtml}`;
  }

  function moyutaiRenderPickerTagBank() {
    const busy = moyutaiRuntime.dictionaryBusy || moyutaiRuntime.syncingAll;
    const srcFilter = moyutaiRuntime.dictSrcFilter || 'all';
    const bankReady = tagBankGetStatus().ready;
    return `
      <div class="fg-nai-sec-hd" style="flex-wrap:nowrap;gap:6px;">
        <span class="fg-nai-sec-title" style="white-space:nowrap;">📖 中英词典</span>
        <div style="display:flex;gap:4px;flex-wrap:nowrap;">
          <button type="button" class="fg-nb xs ${bankReady ? '' : 'gold'}" data-goto-cloud-center="1" title="前往设置页统一云端资源中心同步更新">☁️ 云端中心</button>
          <button type="button" class="fg-nb xs" id="fg_m_import_dict_btn" ${busy ? 'disabled' : ''}>导入</button>
          <input type="file" id="fg_m_import_dict" accept=".json,.gz,application/json,application/gzip" hidden multiple />
        </div>
      </div>
      <div style="font-size:11px;color:var(--nai-muted);" id="fg_m_dict_status" role="status">
        ${moyutaiEscapeHtml(moyutaiRuntime.dictionaryMessage || moyutaiDictionarySummary())}
      </div>
      <div id="fg_m_dict_error" style="font-size:11px;color:var(--nai-pin-tx);" role="status">${moyutaiEscapeHtml(busy ? '' : moyutaiDictionaryErrors())}</div>
      <div style="display:flex;gap:6px;align-items:center;">
        <input type="search" class="fg-nai-inp" id="fg_m_tb_q" value="${moyutaiEscapeHtml(moyutaiRuntime.tagBankQuery)}" placeholder="搜中文或英文标签..." aria-label="搜索词典" style="flex:1;min-width:120px;" />
        <select class="fg-nai-sel" id="fg_m_tb_target" aria-label="将英文标签加入哪个框" style="width:auto;flex-shrink:0;">
          <option value="pos" ${moyutaiRuntime.tagBankTarget === 'pos' ? 'selected' : ''}>加到正面</option>
          <option value="neg" ${moyutaiRuntime.tagBankTarget === 'neg' ? 'selected' : ''}>加到负面</option>
        </select>
      </div>
      <div class="fg-dict-src-bar" id="fg_m_tb_src_bar">
        ${[['all', '全部来源'], ['c', '🏷️ 法典精译'], ['d', '📘 D站词典']].map(([sid, slbl]) => `<button type="button" class="fg-dict-src-pill${srcFilter === sid ? ' active' : ''}" data-tb-src="${sid}">${slbl}</button>`).join('')}
      </div>
      <div id="fg_m_tb_cats" class="fg-dict-cats-wrap">${moyutaiRenderDictionaryCategories()}</div>
      <div id="fg_m_tb_list">${moyutaiRenderDictionaryResults()}</div>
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
        <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:var(--nai-muted);cursor:pointer;">
          <input type="checkbox" id="fg_m_confirm_gen" ${cfg && cfg.moyutaiConfirmBeforeGen?'checked':''} /> 生成前二次轻触确认（默认开启，再点一次确认防误触）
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
    const countToks = (t) => (t ? String(t).split(',').map((s) => s.trim()).filter(Boolean).length : 0);
    const posTxt = String(moyutaiGetPositiveText() || '');
    const negTxt = String(moyutaiState.customNegative || '');
    const curCharIdx = Number.isInteger(moyutaiState.activeScope) && moyutaiState.chars[moyutaiState.activeScope] ? moyutaiState.activeScope : -1;
    const curChar = curCharIdx >= 0 ? moyutaiState.chars[curCharIdx] : null;
    const cPosTxt = String(moyutaiGetCharDisplayPrompt(curChar) || '');
    const cNegTxt = String((curChar && curChar.uc) || '');

    const setCnt = (k, n) => pane.querySelectorAll(`[data-tag-cnt="${k}"]`).forEach((el) => { el.textContent = String(n); });
    setCnt('pos', countToks(posTxt));
    setCnt('neg', countToks(negTxt));
    setCnt('charPos', countToks(cPosTxt));
    setCnt('charNeg', countToks(cNegTxt));
    pane.querySelectorAll('[data-char-len="pos"]').forEach((el) => { el.textContent = `${posTxt.length} 字符`; });
    pane.querySelectorAll('[data-char-len="neg"]').forEach((el) => { el.textContent = `${negTxt.length} 字符`; });

    pane.querySelectorAll('[data-live-pills="blk"]').forEach((el) => {
      const b = moyutaiState.blocks.find((x) => x.id === el.dataset.blkId);
      el.innerHTML = b
        ? moyutaiRenderBilingualPills(b.tagsText, { blkPickId: b.id, removableAttr: `data-blk-deltok="${b.id}" data-tok-idx`, variant: b.kind === 'negative' ? 'neg' : '', maxShow: 48 })
        : '';
    });
    pane.querySelectorAll('[data-live-pills="blkCg"]').forEach((el) => {
      const b = moyutaiState.blocks.find((x) => x.id === el.dataset.blkId);
      const gi = Number(el.dataset.cgIdx);
      const cgTxt = (b && Array.isArray(b.charGroups) && typeof b.charGroups[gi] === 'string') ? b.charGroups[gi] : '';
      el.innerHTML = b
        ? moyutaiRenderBilingualPills(cgTxt, { blkPickId: `${b.id}::cg::${gi}`, removableAttr: `data-blk-cg-deltok="${b.id}" data-cg-idx="${gi}" data-tok-idx`, maxShow: 36 })
        : '';
    });
  }

  function moyutaiRefreshInspectorPreview() {
    const body = topDoc.getElementById('fg_m_insp_body');
    const pickerBody = topDoc.querySelector('#fg_m_picker_body[data-picker-insp-body="1"]');
    const needDesktop = Boolean(body && moyutaiState.inspectorOpen === true);
    const needPicker = Boolean(pickerBody && moyutaiState.pickerTab === 'inspector');
    if (!needDesktop && !needPicker) return;
    try {
      const chatu8 = moyutaiInspectChatu8();
      const inspector = moyutaiBuildInspectorPayload(moyutaiState, chatu8);
      const html = moyutaiRenderInspectorBody(inspector);
      if (needDesktop) body.innerHTML = html;
      if (needPicker) pickerBody.innerHTML = html;
    } catch {}
  }

  function moyutaiRefreshInputPreviews() {
    moyutaiRefreshLivePills();
    moyutaiRefreshInspectorPreview();
    try {
      const flowHost = topDoc.getElementById('fg_m_inline_flow_host');
      if (flowHost) {
        const sc = flowHost.dataset.flowScope || 'pos';
        const ci = Number(flowHost.dataset.flowCi);
        flowHost.innerHTML = moyutaiRenderInlineFlowInnerHtml(sc, Number.isInteger(ci) ? ci : -1);
      }
    } catch {}
  }

  // ==================== 主入口渲染 ====================
  function renderMoyutaiTab() {
    ensureMoyutaiStyles();
    const pane = topDoc.getElementById('fg_pane_moyutai');
    if (!pane) return;

    const needEggCatalogNow = moyutaiState.pickerTab === 'eggs' || moyutaiState.studioPage === 'assets';
    if (!moyutaiRuntime.eggCountLoaded) {
      moyutaiRefreshEggManifestCount(false).then(() => {
        if (pane.classList.contains('active') && !moyutaiRuntime.eggCatalogLoaded) renderMoyutaiTab();
      });
    }
    if (needEggCatalogNow && !moyutaiRuntime.eggCatalogLoaded) {
      moyutaiLoadEggCatalog(false).then(() => {
        if (pane.classList.contains('active') && pane.querySelector('#fg_m_egg_list_box')) renderMoyutaiTab();
      });
    }
    if (!moyutaiRuntime.dictionaryStarted) {
      moyutaiRuntime.dictionaryStarted = true;
      moyutaiLoadDictionaries(false).then(moyutaiRefreshDictionaryUi);
    }

    const chatu8 = moyutaiInspectChatu8();
    const inspector = moyutaiBuildInspectorPayload(moyutaiState, chatu8);
    const effBackend = inspector.effBackend || 'novelai';
    const isCross = Boolean(chatu8.available && chatu8.activeMode && effBackend !== chatu8.activeMode);


    const shortBackendMap = { novelai: 'NAI', comfyui: 'Comfy', runninghub: 'RH', sd: 'SD' };
    const effBackendShort = shortBackendMap[effBackend] || effBackend;
    const connBadge = !chatu8.available
      ? `<button type="button" class="fg-nai-badge err" data-studio-page="config" style="cursor:pointer;" title="未检测到智绘姬"><span class="fg-b-full">● 未连智绘姬</span><span class="fg-b-short">● 未连</span></button>`
      : isCross
        ? `<button type="button" class="fg-nai-badge cross" data-studio-page="config" style="cursor:pointer;" title="跨引擎：${moyutaiEscapeHtml(effBackend)}（原 ${moyutaiEscapeHtml(chatu8.activeMode)}）"><span class="fg-b-full">🔀 ${moyutaiEscapeHtml(effBackend)}</span><span class="fg-b-short">🔀 ${moyutaiEscapeHtml(effBackendShort)}</span></button>`
        : `<button type="button" class="fg-nai-badge ok" data-studio-page="config" style="cursor:pointer;" title="当前引擎：${moyutaiEscapeHtml(effBackend)}"><span class="fg-b-full">● ${moyutaiEscapeHtml(effBackend)}</span><span class="fg-b-short">● ${moyutaiEscapeHtml(effBackendShort)}</span></button>`;

    try {
      if (!topWin.localStorage.getItem('fg_moyutai_ui_migrated_v540')) {
        if ((topWin.innerWidth || window.innerWidth || 0) >= 900 && moyutaiState.studioPage === 'canvas') {
          moyutaiState.studioPage = 'pos';
        }
        if (moyutaiState.studioPage === 'assets') {
          moyutaiState.studioPage = 'pos';
        }
        topWin.localStorage.setItem('fg_moyutai_ui_migrated_v540', '1');
        moyutaiSaveState();
      }
    } catch {}
    const isDesktopView = (topWin.innerWidth || window.innerWidth || 0) >= 900;
    if ((isDesktopView && moyutaiState.studioPage === 'canvas') || moyutaiState.studioPage === 'assets') {
      moyutaiState.studioPage = 'pos';
    }
    const curPage = moyutaiState.studioPage || 'pos';
    const isAssetDrawerOpen = ['eggs', 'outfits', 'tags', 'styles', 'myblocks'].includes(moyutaiState.pickerTab);
    const hasNeg = Boolean(moyutaiState.customNegative.trim() || moyutaiState.blocks.some((b) => b.kind === 'negative' && b.enabled !== false));
    const sbTop = moyutaiState.sandbox;
    const yNamesTop = chatu8.yusheNames || [];
    const curSelTop = sbTop.mode === 'custom'
      ? '__custom__'
      : sbTop.mode === 'preset' && sbTop.presetId
        ? `preset:${sbTop.presetId}`
        : '__follow__';
    const navItems = [
      ['pos', '正面'],
      ['neg', `负面${hasNeg ? '<span style="display:inline-block;width:5px;height:5px;border-radius:99px;background:#e11d48;margin-left:2px;vertical-align:middle;"></span>' : ''}`],
      ['chars', `角色${moyutaiState.chars.length ? `<span class="fg-snav-cnt">${moyutaiState.chars.length}</span>` : ''}`],
      ['canvas', `画布${moyutaiRuntime.history.length ? `<span class="fg-snav-cnt">${moyutaiRuntime.history.length}</span>` : ''}`],
      ['assets', '📦素材'],
      ['config', '配置'],
    ];

    const hasBlockingOverlay = moyutaiHasBlockingOverlay();
    if (moyutaiRuntime.lastHadOverlay && !hasBlockingOverlay) {
      moyutaiArmGenerateGuard(320);
    }
    moyutaiRuntime.lastHadOverlay = hasBlockingOverlay;
    const isGuardedNow = Date.now() < (moyutaiRuntime.genGuardUntil || 0);
    const isConfirmingNow = !moyutaiRuntime.generating && Date.now() < (moyutaiRuntime.genConfirmUntil || 0);
    const genGuardCls = `${isGuardedNow ? ' is-guarded' : ''}${isConfirmingNow ? ' is-confirming' : ''}`;
    const behindAttr = hasBlockingOverlay ? ' inert' : '';
    const behindCls = hasBlockingOverlay ? ' is-behind-overlay' : '';

    pane.innerHTML = `
      <div class="fg-nai" data-studio-page="${moyutaiEscapeHtml(curPage)}">
        <div class="fg-nai-topbar">
          <div class="fg-nai-topbar-l">
            ${connBadge}
            <div class="fg-top-style-wrap${sbTop.mode === 'custom' ? ' is-custom' : ''}" title="当前使用的智绘姬画风预设（点击可切换，点右侧✏️可在摸鱼台临时魔改，不污染智绘姬）">
              <span class="fg-top-style-lbl">🎨画风</span>
              <select class="fg-top-style-sel" id="fg_m_style_preset_sel">
                <option value="__follow__" ${curSelTop === '__follow__' ? 'selected' : ''}>${moyutaiEscapeHtml(chatu8.activeYusheId || '默认画风')}</option>
                ${yNamesTop.map((n) => `<option value="preset:${moyutaiEscapeHtml(n)}" ${curSelTop === `preset:${n}` ? 'selected' : ''}>${moyutaiEscapeHtml(n)}</option>`).join('')}
                <option value="__custom__" ${curSelTop === '__custom__' ? 'selected' : ''}>✏️ 魔改：${moyutaiEscapeHtml(sbTop.presetId || '自定义')}</option>
              </select>
              <button type="button" class="fg-top-icon-btn ${moyutaiState.styleBoxOpen || sbTop.mode === 'custom' ? 'active' : ''}" id="fg_m_toggle_style_box" style="height:22px;padding:0 5px;" title="展开/收起画风三框编辑">${moyutaiState.styleBoxOpen ? '收起▴' : (sbTop.mode === 'custom' ? '✏️已改' : '✏️')}</button>
            </div>
            ${moyutaiRuntime.syncingAll ? `<span class="fg-nai-badge warn" id="fg_m_sync_progress" style="flex-shrink:0;">⏳</span>` : ''}
          </div>
          <div class="fg-nai-topbar-r">
            <button type="button" class="fg-top-icon-btn ${moyutaiState.blurEggs !== false ? 'active' : ''}" id="fg_m_toggle_blur" title="防社死模糊打码">${moyutaiState.blurEggs !== false ? '🙈打码' : '👀原图'}</button>
          </div>
        </div>

        ${(!moyutaiRuntime.emptyGuideDismissed && (!Array.isArray(records) || records.length === 0) && moyutaiRuntime.eggCountLoaded && (moyutaiRuntime.eggCatalogLoaded ? moyutaiRuntime.eggCatalog.length : moyutaiRuntime.eggTotalCount) === 0 && !tagBankGetStatus().ready) ? `
          <div class="fg-m-onboard-bar">
            <span>✨ 首次使用？前往「☁️ 云端资源中心」一键同步图鉴、彩蛋与词典</span>
            <div style="display:flex;gap:4px;flex-shrink:0;">
              <button type="button" class="fg-nb xs gold" data-goto-cloud-center="1">去同步 →</button>
              <button type="button" class="fg-nb xs" id="fg_m_dismiss_empty_guide" title="暂不提示">×</button>
            </div>
          </div>
        ` : ''}

        <!-- ★ 现代高颜值粉色底线分页栏（点「📦素材」原地滑出 5 合 1 抽屉，零跳页！） -->
        <div class="fg-studio-nav">
          ${navItems.map(([k, lbl]) => {
            const isAct = k === 'assets' ? isAssetDrawerOpen : (!isAssetDrawerOpen && curPage === k);
            return `<button type="button" class="fg-snav-btn${isAct ? ' active' : ''}" data-studio-page="${k}">${lbl}</button>`;
          }).join('')}
        </div>

        ${moyutaiRuntime.genError ? `<div role="alert" style="flex-shrink:0;padding:6px 10px;background:rgba(225,29,72,.12);color:var(--nai-text);font-size:12px;">${moyutaiEscapeHtml(moyutaiRuntime.genError)}</div>` : ''}
        <div class="fg-nai-shell${behindCls}" id="fg_m_shell"${behindAttr}>
          <div class="fg-nai-col-left" id="fg_m_col_left">
            <div class="fg-left-scroll">
              ${moyutaiRenderMainControls(chatu8, inspector)}
            </div>
            <div class="fg-left-gen-dock">
              <button type="button" class="fg-dock-asp-btn${moyutaiGetActiveAspect(moyutaiState).id !== 'follow' ? ' is-custom' : ''}" data-open-aspect-sheet="1" title="切换本次生图分辨率">📐 ${moyutaiEscapeHtml(moyutaiGetActiveAspect(moyutaiState).shortLabel)}</button>
              <button type="button" class="fg-nai-gen-btn${genGuardCls}" id="fg_m_gen_btn" style="flex:1;" ${moyutaiRuntime.generating ? 'disabled' : ''}>
                ${moyutaiRuntime.generating ? '⏳ 正在生成...' : (isConfirmingNow ? '✦ 再次点击确认生成' : '✦ Generate 生成图片')}
              </button>
            </div>
          </div>

          <div class="fg-nai-col-center" id="fg_m_col_center">
            ${moyutaiRenderCanvasColumn(chatu8, inspector)}
          </div>
        </div>

        <!-- 📱 手机吸底固定条：极简实发 + 分辨率胶囊 + 宽大主生成键 -->
        <div class="fg-mobile-dock${behindCls}"${behindAttr}>
          <button type="button" class="fg-nb sm" data-open-pick="inspector">👁️ 实发</button>
          <button type="button" class="fg-dock-asp-btn${moyutaiGetActiveAspect(moyutaiState).id !== 'follow' ? ' is-custom' : ''}" data-open-aspect-sheet="1" title="切换本次生图分辨率">📐 ${moyutaiEscapeHtml(moyutaiGetActiveAspect(moyutaiState).shortLabel)}</button>
          <button type="button" class="fg-nai-gen-btn${genGuardCls}" id="fg_m_mob_gen" style="flex:1;padding:9px 12px;" ${moyutaiRuntime.generating ? 'disabled' : ''}>
            ${moyutaiRuntime.generating ? '⏳ 生成中...' : (isConfirmingNow ? '✦ 再点确认生成' : '✦ Generate 生成')}
          </button>
        </div>

        <!-- 🛡️ 全域浮层宿主：与 .fg-mobile-dock 同级挂于 .fg-nai 下，确保遮罩彻底盖住底栏 -->
        <div class="fg-moyu-overlay-host${hasBlockingOverlay ? ' has-overlay' : ''}" id="fg_m_overlay_host">
          ${moyutaiRenderPickerDrawer(chatu8, inspector)}
          ${moyutaiRenderBlockSheet()}
          ${moyutaiRenderEggRubyModal()}
          ${moyutaiRenderTagSheetModal()}
          ${moyutaiRenderAspectSheetModal()}
          ${moyutaiRenderPromptGuideModal()}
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
        } else {
          moyutaiRuntime.tagBankTarget = 'pos';
        }
        moyutaiState.assetSubTab = 'tags';
        moyutaiState.pickerTab = 'tags';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_lucky_roll')?.addEventListener('click', () => {
      const hasExisting = Boolean(
        String(moyutaiGetPositiveText() || '').trim()
        || moyutaiState.chars.length > 0
        || moyutaiState.blocks.some((b) => b.kind !== 'negative')
      );
      if (!hasExisting) {
        void moyutaiLuckyRoll('replace');
        return;
      }
      moyutaiRuntime.clearConfirmOpen = false;
      moyutaiRuntime.luckyConfirmOpen = !moyutaiRuntime.luckyConfirmOpen;
      renderMoyutaiTab();
    });
    pane.querySelectorAll('[data-goto-cloud-center]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (typeof switchToSettingsCloudCenter === 'function') switchToSettingsCloudCenter();
        else {
          const tabBtn = topDoc.querySelector(`#${MODAL_ID} .fg-tab[data-tab="settings"]`);
          if (tabBtn) tabBtn.click();
        }
      });
    });
    pane.querySelector('#fg_m_dismiss_empty_guide')?.addEventListener('click', () => {
      moyutaiRuntime.emptyGuideDismissed = true;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_lucky_do_replace')?.addEventListener('click', () => { void moyutaiLuckyRoll('replace'); });
    pane.querySelector('#fg_m_lucky_do_keep')?.addEventListener('click', () => { void moyutaiLuckyRoll('keep_chars'); });
    pane.querySelector('#fg_m_lucky_cancel')?.addEventListener('click', () => {
      moyutaiRuntime.luckyConfirmOpen = false;
      renderMoyutaiTab();
    });
    const bindGenBtn = (sel) => {
      const btn = pane.querySelector(sel);
      if (!btn) return;
      btn.addEventListener('pointerdown', (ev) => {
        moyutaiRuntime.genLastPointerDownAt = Date.now();
        moyutaiRuntime.genLastPointerType = (ev && ev.pointerType) || '';
      });
      btn.addEventListener('click', moyutaiHandleGenerateClick);
    };
    bindGenBtn('#fg_m_gen_btn');
    bindGenBtn('#fg_m_mob_gen');
    pane.querySelector('#fg_m_confirm_gen')?.addEventListener('change', (ev) => {
      cfg.moyutaiConfirmGenUserSet = true;
      cfg.moyutaiConfirmBeforeGen = Boolean(ev.target && ev.target.checked);
      saveCfg();
      moyutaiResetGenConfirm();
      if (typeof showToast === 'function') {
        showToast(cfg.moyutaiConfirmBeforeGen ? '已开启生成前二次轻触确认' : '已切换为单击直接生成');
      }
    });
    pane.querySelector('#fg_m_mob_jump_canvas')?.addEventListener('click', () => {
      moyutaiState.studioPage = moyutaiState.studioPage === 'canvas' ? 'pos' : 'canvas';
      moyutaiSaveState();
      renderMoyutaiTab();
    });

    // 5 大专属分页切换 & 方案 A：点「📦素材」原地滑出/收起 5 合 1 素材抽屉，彻底零跳页！
    pane.querySelectorAll('button[data-studio-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.studioPage || 'pos';
        if (next === 'assets') {
          const isOpen = ['eggs', 'outfits', 'tags', 'styles', 'myblocks'].includes(moyutaiState.pickerTab);
          moyutaiState.pickerTab = isOpen ? '' : (moyutaiState.assetSubTab || 'eggs');
          moyutaiSaveState();
          renderMoyutaiTab();
          return;
        }
        moyutaiState.studioPage = next;
        moyutaiState.pickerTab = '';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-asset-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = btn.dataset.assetSub || 'eggs';
        moyutaiState.assetSubTab = sub;
        moyutaiState.pickerTab = sub;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-goto-asset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = btn.dataset.gotoAsset || 'eggs';
        moyutaiState.assetSubTab = sub;
        moyutaiState.pickerTab = sub;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });

    // 统一抽屉开关（方案 A：5 合 1 素材 + 实发透视镜 + 角色搜库全部原地抽屉零跳页）
    pane.querySelectorAll('[data-open-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.openPick || '';
        if (next === 'inspector') {
          moyutaiState.pickerTab = moyutaiState.pickerTab === 'inspector' ? '' : 'inspector';
        } else if (next === 'config') {
          moyutaiState.studioPage = 'config';
          moyutaiState.pickerTab = '';
        } else if (next === 'chars') {
          moyutaiState.pickerTab = moyutaiState.pickerTab === 'chars' ? '' : 'chars';
        } else if (['eggs', 'outfits', 'tags', 'styles', 'myblocks'].includes(next)) {
          const inDrawer = Boolean(btn.closest('#fg_m_picker_drawer'));
          moyutaiState.assetSubTab = next;
          moyutaiState.pickerTab = (!inDrawer && moyutaiState.pickerTab === next) ? '' : next;
        } else {
          moyutaiState.pickerTab = '';
        }
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_picker_close')?.addEventListener('click', () => {
      moyutaiState.pickerTab = '';
      moyutaiRuntime.pendingOutfitTargetChar = null;
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_picker_mask')?.addEventListener('click', (e) => {
      if (e.target && e.target.id === 'fg_m_picker_mask') {
        moyutaiState.pickerTab = '';
        moyutaiRuntime.pendingOutfitTargetChar = null;
        moyutaiSaveState();
        renderMoyutaiTab();
      }
    });

    // 智绘姬同款画风下拉与三框（任意页点✏️展开时自动切回正面页展示三框，零困惑）
    pane.querySelector('#fg_m_toggle_style_box')?.addEventListener('click', () => {
      moyutaiState.styleBoxOpen = !moyutaiState.styleBoxOpen;
      if (moyutaiState.styleBoxOpen && moyutaiState.studioPage !== 'pos') {
        moyutaiState.studioPage = 'pos';
        moyutaiState.pickerTab = '';
      }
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
    // 顶栏防社死打码总开关 + 折叠开关 + 快捷负面 + 正面同步图鉴
    pane.querySelector('#fg_m_toggle_blur')?.addEventListener('click', () => {
      moyutaiState.blurEggs = moyutaiState.blurEggs === false;
      moyutaiRuntime.unblurredEggKeys.clear();
      moyutaiSaveState();
      renderMoyutaiTab();
      showToast(moyutaiState.blurEggs ? '🙈 已开启彩蛋防社死打码' : '👀 已切换为原图显示');
    });
    pane.querySelector('#fg_m_sync_atlas_pos')?.addEventListener('click', () => moyutaiSyncFromAtlas());

    // 正面页内联半字秒搜角色（支持「＋加角色槽」与「＋插角色&作品词」）
    const qCharInp = pane.querySelector('#fg_m_quick_char_inp');
    const qCharMenu = pane.querySelector('#fg_m_quick_char_menu');
    if (qCharInp && qCharMenu) {
      let qCharComposing = false;
      const renderQuickCharHits = () => {
        const q = qCharInp.value.trim().toLowerCase();
        if (!q) {
          qCharMenu.classList.remove('open');
          qCharMenu.innerHTML = '';
          return;
        }
        const fast = moyutaiSearchAtlasCharsFast(q, 15, { requireCtag: false });
        const hits = fast.map((h) => ({ idx: h.idx, nm: h.name, wk: h.wk }));
        if (!hits.length) {
          qCharMenu.innerHTML = `<div style="padding:8px;text-align:center;font-size:11px;color:var(--nai-muted);">未找到匹配角色</div>`;
          qCharMenu.classList.add('open');
          return;
        }
        qCharMenu.innerHTML = hits.map((h) => `
          <div class="fg-qchar-row">
            <div class="fg-qchar-info">
              <div class="fg-qchar-name">${moyutaiEscapeHtml(h.nm)}</div>
              ${h.wk ? `<div class="fg-qchar-work">${moyutaiEscapeHtml(h.wk)}</div>` : ''}
            </div>
            <div class="fg-qchar-btns">
              <button type="button" class="fg-nb xs gold" data-qchar-slot="${h.idx}" title="加入分角色槽位">＋角色槽</button>
              <button type="button" class="fg-nb xs" data-qchar-tag="${h.idx}" title="直接插入角色+作品英文标签到正文">＋插标签</button>
            </div>
          </div>
        `).join('');
        qCharMenu.classList.add('open');
        qCharMenu.querySelectorAll('[data-qchar-slot]').forEach((b) => {
          b.addEventListener('click', () => {
            qCharInp.value = '';
            qCharMenu.classList.remove('open');
            moyutaiAddCharacterByIdx(Number(b.dataset.qcharSlot));
          });
        });
        qCharMenu.querySelectorAll('[data-qchar-tag]').forEach((b) => {
          b.addEventListener('click', () => {
            qCharInp.value = '';
            qCharMenu.classList.remove('open');
            moyutaiInsertCharTagsToPrompt(Number(b.dataset.qcharTag));
          });
        });
      };
      qCharInp.addEventListener('compositionstart', () => { qCharComposing = true; });
      qCharInp.addEventListener('compositionend', () => { qCharComposing = false; renderQuickCharHits(); });
      qCharInp.addEventListener('input', (ev) => {
        if ((ev && ev.isComposing) || qCharComposing) return;
        renderQuickCharHits();
      });
      qCharInp.addEventListener('focus', () => { if (qCharInp.value.trim()) renderQuickCharHits(); });
    }
    pane.querySelector('#fg_m_toggle_pos_pills')?.addEventListener('click', () => {
      moyutaiRuntime.posPillsOpen = !moyutaiRuntime.posPillsOpen;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_toggle_quick_neg')?.addEventListener('click', () => {
      moyutaiRuntime.quickNegOpen = !moyutaiRuntime.quickNegOpen;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_toggle_style_neg')?.addEventListener('click', () => {
      moyutaiRuntime.styleNegOpen = !moyutaiRuntime.styleNegOpen;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_toggle_moods')?.addEventListener('click', () => {
      moyutaiRuntime.moodsOpen = !moyutaiRuntime.moodsOpen;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_toggle_quick_neg_chips')?.addEventListener('click', () => {
      moyutaiRuntime.quickNegChipsOpen = !moyutaiRuntime.quickNegChipsOpen;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_add_blk_2')?.addEventListener('click', () => {
      moyutaiState.blocks.forEach((item) => { item.editingText = false; });
      moyutaiState.blocks.push(moyutaiCreateBlock({ kind: 'custom', title: '自定义积木', tagsText: '', editingText: true }));
      moyutaiSaveState(); renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_toggle_neg_pills')?.addEventListener('click', () => {
      moyutaiRuntime.negPillsOpen = !moyutaiRuntime.negPillsOpen;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_toggle_inh_neg')?.addEventListener('click', () => {
      moyutaiRuntime.inheritedNegOpen = !moyutaiRuntime.inheritedNegOpen;
      renderMoyutaiTab();
    });
    pane.querySelectorAll('[data-quick-neg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kw = btn.dataset.quickNeg || '';
        const parts = String(moyutaiState.customNegative || '').split(',').map((s) => s.trim()).filter(Boolean);
        const kwParts = kw.split(',').map((s) => s.trim()).filter(Boolean);
        const kwSet = new Set(kwParts.map((s) => s.toLowerCase()));
        const hasFirst = kwParts[0] && parts.some((p) => p.toLowerCase() === kwParts[0].toLowerCase());
        const next = hasFirst
          ? parts.filter((p) => !kwSet.has(p.toLowerCase()))
          : [...parts, ...kwParts.filter((k) => !parts.some((p) => p.toLowerCase() === k.toLowerCase()))];
        moyutaiState.customNegative = next.join(', ');
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });

    // 画风串实时编辑（输入即自动写入沙盒并保存，不再丢失）
    const bindLiveStyleInput = (sel, field) => {
      const el = pane.querySelector(sel);
      if (!el) return;
      const syncStyleVal = (composing) => {
        if (moyutaiState.sandbox.mode !== 'custom') {
          moyutaiState.sandbox.fixedPrompt = inspector.style.fixedPrompt;
          moyutaiState.sandbox.fixedPromptEnd = inspector.style.fixedPromptEnd;
          moyutaiState.sandbox.negativePrompt = inspector.style.negativePrompt;
          moyutaiState.sandbox.presetId = inspector.style.presetName;
          moyutaiState.sandbox.mode = 'custom';
        }
        moyutaiState.sandbox[field] = el.value;
        moyutaiSaveState();
        if (!composing) moyutaiRefreshInspectorPreview();
      };
      el.addEventListener('input', (ev) => syncStyleVal(Boolean(ev && ev.isComposing)));
      el.addEventListener('compositionend', () => syncStyleVal(false));
    };
    bindLiveStyleInput('#fg_m_l_style_front', 'fixedPrompt');
    bindLiveStyleInput('#fg_m_l_style_end', 'fixedPromptEnd');
    bindLiveStyleInput('#fg_m_l_style_neg', 'negativePrompt');
    pane.querySelector('#fg_m_clear_style_neg')?.addEventListener('click', () => {
      if (moyutaiState.sandbox.mode !== 'custom') {
        moyutaiState.sandbox.fixedPrompt = inspector.style.fixedPrompt;
        moyutaiState.sandbox.fixedPromptEnd = inspector.style.fixedPromptEnd;
        moyutaiState.sandbox.presetId = inspector.style.presetName;
        moyutaiState.sandbox.mode = 'custom';
      }
      moyutaiState.sandbox.negativePrompt = '';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    const closeStyleBox = () => {
      moyutaiState.styleBoxOpen = false;
      moyutaiSaveState();
      renderMoyutaiTab();
      if (typeof showToast === 'function') {
        showToast(moyutaiState.sandbox.mode === 'custom'
          ? '✅ 已应用摸鱼台临时魔改画风（智绘姬原预设未被改动）'
          : `✅ 当前使用智绘姬画风：${inspector.style.presetName || '默认'}`);
      }
    };
    pane.querySelector('#fg_m_l_style_done')?.addEventListener('click', closeStyleBox);
    pane.querySelector('#fg_m_l_style_close_top')?.addEventListener('click', closeStyleBox);
    pane.querySelector('#fg_m_l_style_follow')?.addEventListener('click', () => {
      moyutaiState.sandbox.mode = 'follow';
      moyutaiSaveState();
      renderMoyutaiTab();
      if (typeof showToast === 'function') showToast('↺ 已恢复跟随智绘姬原预设');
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
    pane.querySelectorAll('[data-roster-toggle]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const ci = Number(btn.dataset.rosterToggle);
        const target = moyutaiState.chars[ci];
        if (!target) return;
        target.enabled = target.enabled === false;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_toggle_roster')?.addEventListener('click', () => {
      moyutaiRuntime.charRosterOpen = !moyutaiRuntime.charRosterOpen;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_roster_prev')?.addEventListener('click', () => {
      const len = moyutaiState.chars.length;
      if (!len) return;
      const cur = Number.isInteger(moyutaiState.activeScope) ? moyutaiState.activeScope : 0;
      const next = (cur - 1 + len) % len;
      moyutaiState.activeScope = next;
      moyutaiState.activeDragChar = next;
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_roster_next')?.addEventListener('click', () => {
      const len = moyutaiState.chars.length;
      if (!len) return;
      const cur = Number.isInteger(moyutaiState.activeScope) ? moyutaiState.activeScope : 0;
      const next = (cur + 1) % len;
      moyutaiState.activeScope = next;
      moyutaiState.activeDragChar = next;
      moyutaiSaveState();
      renderMoyutaiTab();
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
      moyutaiState.pickerTab = moyutaiState.pickerTab === 'chars' ? '' : 'chars';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_empty_open_bank')?.addEventListener('click', () => {
      moyutaiState.pickerTab = 'chars';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_clear_pos')?.addEventListener('click', () => {
      const hasPosText = Boolean(String(moyutaiGetPositiveText() || '').trim());
      const hasBlocks = moyutaiState.blocks.some((b) => b && b.kind !== 'negative');
      const hasChars = moyutaiState.chars.length > 0;
      const hasMoods = Array.isArray(moyutaiState.selectedMoods) && moyutaiState.selectedMoods.length > 0;
      if (!hasPosText && !hasBlocks && !hasChars && !hasMoods) {
        if (typeof showToast === 'function') showToast('当前正面画布已为空');
        return;
      }
      moyutaiRuntime.luckyConfirmOpen = false;
      moyutaiRuntime.clearConfirmOpen = !moyutaiRuntime.clearConfirmOpen;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_clear_pos_only')?.addEventListener('click', () => {
      moyutaiClearScene(moyutaiState, 'pos_only');
      moyutaiRuntime.clearConfirmOpen = false;
      moyutaiSaveState();
      renderMoyutaiTab();
      if (typeof showToast === 'function') showToast('已清空正面文本（积木与角色已保留）');
    });
    pane.querySelector('#fg_m_clear_all_scene')?.addEventListener('click', () => {
      moyutaiClearScene(moyutaiState, 'all');
      moyutaiRuntime.clearConfirmOpen = false;
      moyutaiRuntime.editingBlockId = null;
      moyutaiRuntime.editingBlockCgIdx = null;
      moyutaiSaveState();
      renderMoyutaiTab();
      if (typeof showToast === 'function') showToast('🧹 已一键清场（负面词与画风预设已保留）');
    });
    pane.querySelector('#fg_m_clear_cancel')?.addEventListener('click', () => {
      moyutaiRuntime.clearConfirmOpen = false;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_clear_neg')?.addEventListener('click', () => {
      moyutaiState.customNegative = '';
      moyutaiSaveState(); renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_clear_pos_quick_neg')?.addEventListener('click', () => {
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
        const res = moyutaiRemoveCharAt(moyutaiState, curCIdx);
        const totalOrphan = (res.orphanCount || 0) + (res.unboundSlotCount || 0);
        moyutaiSaveState(); renderMoyutaiTab();
        if (totalOrphan > 0 && typeof showToast === 'function') {
          showToast(`已移除角色，名下 ${totalOrphan} 项积木/分槽已暂存至「待归属」（不丢数据）`);
        }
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

    const trackCaretAndSel = (el, kind) => {
      if (!el) return;
      const syncSel = () => {
        const s = Number.isInteger(el.selectionStart) ? el.selectionStart : null;
        const e = Number.isInteger(el.selectionEnd) ? el.selectionEnd : null;
        if (s === null) return;
        if (kind === 'pos') {
          moyutaiRuntime.lastPosCaret = s;
          moyutaiRuntime.lastPosSel = (e !== null && e > s) ? { start: s, end: e, text: el.value } : null;
        } else {
          moyutaiRuntime.lastCharCaret = s;
          moyutaiRuntime.lastCharSel = (e !== null && e > s) ? { start: s, end: e, text: el.value, charIdx: curCIdx } : null;
        }
      };
      ['select', 'keyup', 'mouseup', 'touchend', 'click'].forEach((evName) => el.addEventListener(evName, syncSel));
    };
    const bindPrompt = (id, menuId, onInput, trackKind = '') => {
      const input = pane.querySelector(id);
      if (!input) return;
      if (trackKind) trackCaretAndSel(input, trackKind);
      input.addEventListener('input', (ev) => {
        onInput(input.value);
        if (trackKind === 'pos') moyutaiRuntime.lastPosSel = null;
        if (trackKind === 'char') moyutaiRuntime.lastCharSel = null;
        moyutaiSaveState();
        if (!(ev && ev.isComposing)) moyutaiRefreshInputPreviews();
      });
      input.addEventListener('compositionend', () => {
        onInput(input.value);
        moyutaiSaveState();
        moyutaiRefreshInputPreviews();
      });
      moyutaiBindAutocomplete(input, pane.querySelector(menuId));
    };
    bindPrompt('#fg_m_pos_ta', '#fg_m_pos_ac', moyutaiSetPositiveText, 'pos');
    bindPrompt('#fg_m_neg_ta', '#fg_m_neg_ac', (value) => { moyutaiState.customNegative = value; });
    bindPrompt('#fg_m_pos_quick_neg', '#fg_m_pos_quick_neg_ac', (value) => { moyutaiState.customNegative = value; });
    if (curC) {
      bindPrompt('#fg_m_char_pos_ta', '#fg_m_char_pos_ac', (value) => { moyutaiSetCharPositiveText(curCIdx, value); }, 'char');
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

    // 积木 2.0 胶囊交互 + 弹出精修层（含同作用域真实排位、克隆、选区收块与精修内安全插词）
    const findBlk = (id) => moyutaiState.blocks.find((b) => b.id === id);
    const keepLeftScroll = (fn) => {
      const sc = pane.querySelector('.fg-left-scroll');
      const top = sc ? sc.scrollTop : 0;
      fn();
      const nextSc = topDoc.querySelector('#fg_pane_moyutai .fg-left-scroll');
      if (nextSc) nextSc.scrollTop = top;
    };
    pane.querySelector('#fg_m_add_blk')?.addEventListener('click', () => {
      const posTa = pane.querySelector('#fg_m_pos_ta');
      const liveSel = posTa && Number.isInteger(posTa.selectionStart) && Number.isInteger(posTa.selectionEnd) && posTa.selectionEnd > posTa.selectionStart
        ? { start: posTa.selectionStart, end: posTa.selectionEnd }
        : (moyutaiRuntime.lastPosSel && moyutaiRuntime.lastPosSel.text === moyutaiGetPositiveText()
          ? { start: moyutaiRuntime.lastPosSel.start, end: moyutaiRuntime.lastPosSel.end }
          : null);
      if (liveSel) {
        moyutaiPushBlockUndo('选区原位收为积木');
        const packed = moyutaiPackTextToBlock(moyutaiState, {
          scope: 'pos',
          selStart: liveSel.start,
          selEnd: liveSel.end,
        });
        moyutaiRuntime.lastPosSel = null;
        if (packed.ok && packed.block) {
          moyutaiRuntime.editingBlockId = packed.block.id;
          moyutaiRuntime.editingBlockCgIdx = null;
          moyutaiSaveState();
          renderMoyutaiTab();
          if (typeof showToast === 'function') showToast('📦 已原位收为内联积木（输出顺序保持不变）');
          return;
        }
      }
      const nb = moyutaiCreateBlock({ kind: 'custom', title: '自定义积木', tagsText: '', targetCharIdx: -1 });
      moyutaiState.blocks.push(nb);
      moyutaiRuntime.editingBlockId = nb.id;
      moyutaiRuntime.editingBlockCgIdx = null;
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelectorAll('[data-flow-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sc = btn.dataset.flowToggle || '';
        moyutaiRuntime.flowScope = moyutaiRuntime.flowScope === sc ? '' : sc;
        keepLeftScroll(renderMoyutaiTab);
      });
    });
    const flowHostEl = pane.querySelector('#fg_m_inline_flow_host');
    if (flowHostEl) {
      flowHostEl.addEventListener('click', (ev) => {
        const t = ev.target && ev.target.closest ? ev.target : null;
        if (!t) return;
        const stepBtn = t.closest('[data-flow-step-dir]');
        if (stepBtn) {
          const bid = stepBtn.dataset.flowBlkId || '';
          const dir = stepBtn.dataset.flowStepDir || 'left';
          moyutaiPushBlockUndo('移动内联位置');
          if (moyutaiStepBlockInlineAnchor(moyutaiState, bid, dir).ok) {
            moyutaiRuntime.flowSelectedId = bid;
            moyutaiSaveState();
            keepLeftScroll(renderMoyutaiTab);
          }
          return;
        }
        const pickBlk = t.closest('[data-flow-pick-blk]');
        if (pickBlk) {
          const bid = pickBlk.dataset.flowPickBlk || '';
          if (moyutaiRuntime.flowSelectedId === bid) {
            moyutaiRuntime.editingBlockId = bid;
            moyutaiRuntime.editingBlockCgIdx = null;
            renderMoyutaiTab();
          } else {
            moyutaiRuntime.flowSelectedId = bid;
            keepLeftScroll(renderMoyutaiTab);
          }
          return;
        }
        const gapOff = t.closest('[data-flow-place-off]');
        if (gapOff && moyutaiRuntime.flowSelectedId) {
          moyutaiPushBlockUndo('设置内联落位');
          if (moyutaiSetBlockInlineAnchor(moyutaiState, moyutaiRuntime.flowSelectedId, Number(gapOff.dataset.flowPlaceOff)).ok) {
            moyutaiSaveState();
            keepLeftScroll(renderMoyutaiTab);
          }
          return;
        }
        const gapMode = t.closest('[data-flow-place-mode]');
        if (gapMode && moyutaiRuntime.flowSelectedId) {
          moyutaiPushBlockUndo('恢复段尾跟随');
          if (moyutaiSetBlockInlineAnchor(moyutaiState, moyutaiRuntime.flowSelectedId, gapMode.dataset.flowPlaceMode).ok) {
            moyutaiSaveState();
            keepLeftScroll(renderMoyutaiTab);
          }
          return;
        }
        const openSheetBtn = t.closest('[data-flow-open-sheet]');
        if (openSheetBtn) {
          moyutaiRuntime.editingBlockId = openSheetBtn.dataset.flowOpenSheet || null;
          moyutaiRuntime.editingBlockCgIdx = null;
          renderMoyutaiTab();
        }
      });
    }
    pane.querySelectorAll('[data-ab-save]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const key = btn.dataset.abSave === 'B' ? 'B' : 'A';
        const res = moyutaiSaveAbSlot(moyutaiState, key);
        if (res.ok) {
          moyutaiSaveState();
          keepLeftScroll(renderMoyutaiTab);
          if (typeof showToast === 'function') showToast(`👔 已暂存当前组合到方案 ${key}`);
        }
      });
    });
    pane.querySelectorAll('[data-ab-apply]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const key = btn.dataset.abApply === 'B' ? 'B' : 'A';
        moyutaiPushBlockUndo(`切换方案${key}`);
        const res = moyutaiApplyAbSlot(moyutaiState, key);
        if (res.ok) {
          moyutaiSaveState();
          keepLeftScroll(renderMoyutaiTab);
          if (typeof showToast === 'function') showToast(`👔 已切换到试衣方案 ${key}（可点撤销回退）`);
        } else {
          moyutaiRuntime.blockUndoStack.pop();
        }
      });
    });
    pane.querySelectorAll('[data-ab-clear]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const key = btn.dataset.abClear === 'B' ? 'B' : 'A';
        moyutaiClearAbSlot(moyutaiState, key);
        moyutaiSaveState();
        keepLeftScroll(renderMoyutaiTab);
        if (typeof showToast === 'function') showToast(`已清空试衣方案 ${key}`);
      });
    });
    pane.querySelectorAll('[data-sort-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sc = btn.dataset.sortToggle || '';
        moyutaiRuntime.sortScope = moyutaiRuntime.sortScope === sc ? '' : sc;
        moyutaiRuntime.sortSelectedId = '';
        keepLeftScroll(renderMoyutaiTab);
      });
    });
    pane.querySelectorAll('[data-sort-done]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiRuntime.sortScope = '';
        moyutaiRuntime.sortSelectedId = '';
        keepLeftScroll(renderMoyutaiTab);
      });
    });
    pane.querySelectorAll('[data-sort-pick]').forEach((el) => {
      el.addEventListener('click', () => {
        const picked = el.dataset.sortPick || '';
        if (!picked) return;
        const curSel = moyutaiRuntime.sortSelectedId;
        if (!curSel || curSel === picked) {
          moyutaiRuntime.sortSelectedId = picked;
          keepLeftScroll(renderMoyutaiTab);
          return;
        }
        moyutaiPushBlockUndo('调整积木顺序');
        const sc = moyutaiRuntime.sortScope || 'pos';
        const ci = sc === 'char' && Number.isInteger(moyutaiState.activeScope) ? moyutaiState.activeScope : -1;
        if (moyutaiMoveBlockInScope(moyutaiState.blocks, curSel, 'before', sc, ci, picked)) {
          moyutaiSaveState();
        }
        keepLeftScroll(renderMoyutaiTab);
      });
    });
    pane.querySelectorAll('[data-sort-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.sortMove || '';
        const sc = btn.dataset.sortScope || 'pos';
        const ci = Number(btn.dataset.sortCi);
        const selId = moyutaiRuntime.sortSelectedId;
        if (!selId) return;
        moyutaiPushBlockUndo('调整积木顺序');
        if (moyutaiMoveBlockInScope(moyutaiState.blocks, selId, mode, sc, Number.isInteger(ci) ? ci : -1)) {
          moyutaiSaveState();
          keepLeftScroll(renderMoyutaiTab);
        }
      });
    });
    pane.querySelectorAll('[data-blk-toggle-all]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sc = btn.dataset.blkToggleAll || 'pos';
        const ci = Number(btn.dataset.sortCi);
        moyutaiPushBlockUndo('批量开关积木');
        const res = moyutaiToggleScopeBlocks(moyutaiState.blocks, sc, Number.isInteger(ci) ? ci : -1);
        if (res.changed) {
          moyutaiSaveState();
          keepLeftScroll(renderMoyutaiTab);
        }
      });
    });
    pane.querySelectorAll('[data-blk-undo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lbl = moyutaiPopBlockUndo();
        if (lbl) {
          moyutaiSaveState();
          keepLeftScroll(renderMoyutaiTab);
          if (typeof showToast === 'function') showToast(`↶ 已撤销：${lbl}`);
        }
      });
    });
    pane.querySelectorAll('[data-open-blk-sheet]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('[data-blk-quick-toggle]')) return;
        moyutaiRuntime.editingBlockId = el.dataset.openBlkSheet || null;
        moyutaiRuntime.editingBlockCgIdx = (el.dataset.openBlkCg !== undefined && el.dataset.openBlkCg !== '') ? Number(el.dataset.openBlkCg) : null;
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-blk-quick-toggle]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const b = findBlk(btn.dataset.blkQuickToggle);
        if (b) {
          b.enabled = b.enabled === false;
          moyutaiSaveState();
          renderMoyutaiTab();
        }
      });
    });
    pane.querySelectorAll('[data-jump-char-blocks]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiState.studioPage = 'chars';
        moyutaiState.pickerTab = '';
        if (moyutaiState.chars.length > 0 && !Number.isInteger(moyutaiState.activeScope)) {
          moyutaiState.activeScope = 0;
        }
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-char-add-outfit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiRuntime.pendingOutfitTargetChar = Number(btn.dataset.charAddOutfit);
        moyutaiState.assetSubTab = 'outfits';
        moyutaiState.pickerTab = 'outfits';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-char-add-custom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ci = Number(btn.dataset.charAddCustom);
        const charTa = pane.querySelector('#fg_m_char_pos_ta');
        const liveSel = charTa && Number.isInteger(charTa.selectionStart) && Number.isInteger(charTa.selectionEnd) && charTa.selectionEnd > charTa.selectionStart
          ? { start: charTa.selectionStart, end: charTa.selectionEnd }
          : (moyutaiRuntime.lastCharSel && moyutaiRuntime.lastCharSel.charIdx === ci
            ? { start: moyutaiRuntime.lastCharSel.start, end: moyutaiRuntime.lastCharSel.end }
            : null);
        if (liveSel && Number.isInteger(ci) && ci >= 0) {
          moyutaiPushBlockUndo('角色选区原位收为积木');
          const packed = moyutaiPackTextToBlock(moyutaiState, {
            scope: 'char',
            curCharIdx: ci,
            selStart: liveSel.start,
            selEnd: liveSel.end,
          });
          moyutaiRuntime.lastCharSel = null;
          if (packed.ok && packed.block) {
            moyutaiRuntime.editingBlockId = packed.block.id;
            moyutaiRuntime.editingBlockCgIdx = null;
            moyutaiSaveState();
            renderMoyutaiTab();
            if (typeof showToast === 'function') showToast('📦 已原位收为角色内联积木（输出顺序保持不变）');
            return;
          }
        }
        const nb = moyutaiCreateBlock({
          kind: 'custom',
          title: `角色${ci + 1}自定义块`,
          tagsText: '',
          targetCharIdx: Number.isInteger(ci) && ci >= 0 ? ci : -1,
        });
        moyutaiState.blocks.push(nb);
        moyutaiRuntime.editingBlockId = nb.id;
        moyutaiRuntime.editingBlockCgIdx = null;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_blk_sheet_close')?.addEventListener('click', () => {
      moyutaiRuntime.editingBlockId = null;
      moyutaiRuntime.editingBlockCgIdx = null;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_blk_sheet_mask')?.addEventListener('click', (ev) => {
      if (ev.target && ev.target.id === 'fg_m_blk_sheet_mask') {
        moyutaiRuntime.editingBlockId = null;
        moyutaiRuntime.editingBlockCgIdx = null;
        renderMoyutaiTab();
      }
    });
    pane.querySelector('#fg_m_sh_title')?.addEventListener('input', (e) => {
      const b = findBlk(moyutaiRuntime.editingBlockId);
      if (b) {
        b.title = String(e.target.value || '').slice(0, 60) || '自定义积木';
        moyutaiSaveState();
      }
    });
    pane.querySelector('#fg_m_sh_thumb')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const b = findBlk(moyutaiRuntime.editingBlockId);
      if (b && b.sourceMeta && b.sourceMeta.thumbUrl) {
        moyutaiOpenLightbox(b.sourceMeta.thumbUrl, b.title || '积木例图');
      }
    });
    pane.querySelectorAll('[data-sh-set-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(moyutaiRuntime.editingBlockId);
        if (!b) return;
        const nextTarget = Number(btn.dataset.shSetTarget);
        if (b.targetCharIdx !== nextTarget) {
          b.targetCharIdx = nextTarget;
          b.inlineAnchor = { mode: 'tail' };
        }
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-sh-anchor-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(moyutaiRuntime.editingBlockId);
        if (!b) return;
        const mode = btn.dataset.shAnchorMode || 'tail';
        moyutaiPushBlockUndo('切换积木内联位置');
        if (mode === 'cursor') {
          const isChar = Number.isInteger(b.targetCharIdx) && b.targetCharIdx >= 0;
          const caret = isChar ? moyutaiRuntime.lastCharCaret : moyutaiRuntime.lastPosCaret;
          const txt = moyutaiGetScopeTargetPromptText(moyutaiState, isChar ? 'char' : 'pos', isChar ? b.targetCharIdx : -1);
          const off = Number.isInteger(caret) ? caret : Math.floor(txt.length / 2);
          moyutaiSetBlockInlineAnchor(moyutaiState, b.id, off);
        } else {
          moyutaiSetBlockInlineAnchor(moyutaiState, b.id, mode);
        }
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-sh-anchor-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(moyutaiRuntime.editingBlockId);
        if (!b) return;
        moyutaiPushBlockUndo('微调积木内联词位');
        moyutaiStepBlockInlineAnchor(moyutaiState, b.id, btn.dataset.shAnchorStep || 'left');
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-sh-wset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(moyutaiRuntime.editingBlockId);
        if (!b) return;
        const nw = Number(btn.dataset.shWset);
        if (Number.isFinite(nw) && nw > 0) {
          b.weight = Math.round(nw * 100) / 100;
          moyutaiSaveState();
          renderMoyutaiTab();
        }
      });
    });
    pane.querySelector('#fg_m_sh_view_master')?.addEventListener('click', () => {
      moyutaiRuntime.editingBlockCgIdx = null;
      renderMoyutaiTab();
    });
    pane.querySelectorAll('[data-sh-cg-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(moyutaiRuntime.editingBlockId);
        const gi = moyutaiRuntime.editingBlockCgIdx;
        if (!b || !Number.isInteger(gi) || !Array.isArray(b.charGroups)) return;
        if (!Array.isArray(b.charGroupTargets)) b.charGroupTargets = b.charGroups.map((_, idx) => idx);
        b.charGroupTargets[gi] = Number(btn.dataset.shCgTarget);
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_sh_unbind_slot')?.addEventListener('click', () => {
      const b = findBlk(moyutaiRuntime.editingBlockId);
      const gi = moyutaiRuntime.editingBlockCgIdx;
      if (!b || !Number.isInteger(gi) || !Array.isArray(b.charGroups)) return;
      if (!Array.isArray(b.charGroupTargets)) b.charGroupTargets = b.charGroups.map((_, idx) => idx);
      b.charGroupTargets[gi] = -2;
      moyutaiRuntime.editingBlockId = null;
      moyutaiRuntime.editingBlockCgIdx = null;
      moyutaiSaveState();
      renderMoyutaiTab();
      if (typeof showToast === 'function') showToast('🔗 已解绑此分槽（原组合主块已保留）');
    });
    pane.querySelectorAll('[data-blk-unpack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bid = btn.dataset.blkUnpack;
        const bBefore = findBlk(bid);
        const toChar = bBefore && Number.isInteger(bBefore.targetCharIdx) && bBefore.targetCharIdx >= 0;
        moyutaiPushBlockUndo('拆入正文');
        if (moyutaiUnpackBlockIntoPrompt(moyutaiState, bid)) {
          if (moyutaiRuntime.editingBlockId === bid) {
            moyutaiRuntime.editingBlockId = null;
            moyutaiRuntime.editingBlockCgIdx = null;
          }
          moyutaiSaveState();
          renderMoyutaiTab();
          if (typeof showToast === 'function') showToast(toChar ? '⬆ 已把该积木原词拆入对应角色正文（可点撤销恢复）' : '⬆ 已把该积木原词拆入正面输入框（可点撤销恢复）');
        }
      });
    });
    pane.querySelectorAll('[data-blk-clone]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bid = btn.dataset.blkClone;
        moyutaiPushBlockUndo('复制积木');
        const cloned = moyutaiCloneBlock(moyutaiState.blocks, bid);
        if (cloned) {
          moyutaiRuntime.editingBlockId = cloned.id;
          moyutaiRuntime.editingBlockCgIdx = null;
          moyutaiSaveState();
          renderMoyutaiTab();
          if (typeof showToast === 'function') showToast(`📋 已复制积木：${cloned.title}`);
        }
      });
    });
    pane.querySelector('#fg_m_blk_ins_toggle')?.addEventListener('click', () => {
      moyutaiRuntime.blkInsertOpen = !moyutaiRuntime.blkInsertOpen;
      renderMoyutaiTab();
      if (moyutaiRuntime.blkInsertOpen) topDoc.querySelector('#fg_m_blk_ins_q')?.focus();
    });
    pane.querySelectorAll('[data-blk-ins-pos]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiRuntime.blkInsertPos = btn.dataset.blkInsPos === 'start' ? 'start' : 'end';
        renderMoyutaiTab();
        topDoc.querySelector('#fg_m_blk_ins_q')?.focus();
      });
    });
    const commitBlkInsert = (rawTok) => {
      const b = findBlk(moyutaiRuntime.editingBlockId);
      if (!b) return;
      const gi = moyutaiRuntime.editingBlockCgIdx;
      const isSlotTarget = Number.isInteger(gi) && gi >= 0 && Array.isArray(b.charGroups) && gi < b.charGroups.length;
      moyutaiPushBlockUndo(isSlotTarget ? `分槽插词` : `积木插词`);
      const res = moyutaiInsertTokenIntoBlock(b, rawTok, {
        cgIdx: isSlotTarget ? gi : null,
        pos: moyutaiRuntime.blkInsertPos === 'start' ? 'start' : 'end',
      });
      if (!res.ok) {
        moyutaiRuntime.blockUndoStack.pop();
        if (typeof showToast === 'function') showToast(res.reason || '插入失败', true);
        return;
      }
      const lastUndo = moyutaiRuntime.blockUndoStack[moyutaiRuntime.blockUndoStack.length - 1];
      if (lastUndo) lastUndo.label = `${res.isSlot ? `槽${res.cgIdx + 1}` : '积木'}插词 ${res.insertedRaw}`;
      moyutaiRuntime.blkInsertQuery = '';
      moyutaiSaveState();
      renderMoyutaiTab();
      topDoc.querySelector('#fg_m_blk_ins_q')?.focus();
      if (typeof showToast === 'function') showToast(`✅ 已插入${res.isSlot ? `（槽${res.cgIdx + 1}）` : ''} · ${res.insertedRaw}`);
    };
    const blkInsInp = pane.querySelector('#fg_m_blk_ins_q');
    const blkInsResHost = pane.querySelector('#fg_m_blk_ins_res_host');
    if (blkInsInp) {
      let blkInsComposing = false;
      const refreshBlkInsCands = () => {
        moyutaiRuntime.blkInsertQuery = blkInsInp.value;
        if (!blkInsResHost) return;
        const cands = typeof chatu8BiSearchInsertCandidates === 'function'
          ? chatu8BiSearchInsertCandidates(moyutaiRuntime.blkInsertQuery, 8)
          : [];
        blkInsResHost.innerHTML = cands.length
          ? `<div class="fg-blk-ins-res">${cands.map((c) => `<button type="button" class="fg-nb xs" data-blk-ins-tag="${moyutaiEscapeHtml(c.en)}" title="${moyutaiEscapeHtml(c.en)}">＋ ${moyutaiEscapeHtml(c.zh || c.en)}</button>`).join('')}</div>`
          : '';
      };
      blkInsInp.addEventListener('compositionstart', () => { blkInsComposing = true; });
      blkInsInp.addEventListener('compositionend', () => { blkInsComposing = false; refreshBlkInsCands(); });
      blkInsInp.addEventListener('input', (ev) => {
        moyutaiRuntime.blkInsertQuery = blkInsInp.value;
        if ((ev && ev.isComposing) || blkInsComposing) return;
        refreshBlkInsCands();
      });
      blkInsInp.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && !ev.isComposing && !blkInsComposing) {
          ev.preventDefault();
          const first = pane.querySelector('[data-blk-ins-tag]');
          commitBlkInsert(first ? first.dataset.blkInsTag : blkInsInp.value);
        }
      });
    }
    pane.querySelector('#fg_m_blk_ins_commit')?.addEventListener('click', () => commitBlkInsert(moyutaiRuntime.blkInsertQuery));
    pane.querySelector('.fg-blk-ins-bar')?.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-blk-ins-tag]') : null;
      if (btn) commitBlkInsert(btn.dataset.blkInsTag || '');
    });
    pane.querySelectorAll('[data-blk-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => { const b = findBlk(btn.dataset.blkToggle); if (b) { b.enabled = b.enabled === false; moyutaiSaveState(); renderMoyutaiTab(); } });
    });
    pane.querySelectorAll('[data-blk-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(btn.dataset.blkEdit);
        if (!b) return;
        const nextOpen = !b.editingText;
        moyutaiState.blocks.forEach((item) => { item.editingText = false; });
        b.editingText = nextOpen;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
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
        moyutaiPushBlockUndo('积木前移');
        if (moyutaiMoveBlockInScope(moyutaiState.blocks, btn.dataset.blkUp, 'up', 'auto')) {
          moyutaiSaveState();
          renderMoyutaiTab();
        }
      });
    });
    pane.querySelectorAll('[data-blk-dn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiPushBlockUndo('积木后移');
        if (moyutaiMoveBlockInScope(moyutaiState.blocks, btn.dataset.blkDn, 'down', 'auto')) {
          moyutaiSaveState();
          renderMoyutaiTab();
        }
      });
    });
    pane.querySelectorAll('[data-blk-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delId = btn.dataset.blkDel;
        moyutaiPushBlockUndo('移除积木');
        moyutaiState.blocks = moyutaiState.blocks.filter((b) => b.id !== delId);
        if (moyutaiRuntime.editingBlockId === delId) {
          moyutaiRuntime.editingBlockId = null;
          moyutaiRuntime.editingBlockCgIdx = null;
        }
        moyutaiSaveState(); renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-blk-target]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const b = findBlk(sel.dataset.blkTarget);
        if (b) {
          const nt = Number(sel.value);
          if (b.targetCharIdx !== nt) { b.targetCharIdx = nt; b.inlineAnchor = { mode: 'tail' }; }
          moyutaiSaveState(); renderMoyutaiTab();
        }
      });
    });
    pane.querySelectorAll('[data-blk-ta]').forEach((ta) => {
      const id = ta.dataset.blkTa;
      const syncBlkTa = (composing) => {
        const block = findBlk(id);
        if (!block) return;
        block.tagsText = ta.value;
        block.isModified = block.tagsText.trim() !== block.origTagsText.trim();
        moyutaiSaveState();
        if (!composing) moyutaiRefreshInputPreviews();
      };
      ta.addEventListener('input', (ev) => syncBlkTa(Boolean(ev && ev.isComposing)));
      ta.addEventListener('compositionend', () => syncBlkTa(false));
      moyutaiBindAutocomplete(ta, pane.querySelector('[data-blk-ac="' + id + '"]'));
    });
    pane.querySelectorAll('[data-live-pills="blk"]').forEach((wrap) => {
      wrap.addEventListener('click', (e) => {
        const delBtn = e.target && e.target.closest ? e.target.closest('[data-blk-deltok]') : null;
        if (delBtn) {
          e.stopPropagation();
          const b = findBlk(delBtn.dataset.blkDeltok);
          const ti = Number(delBtn.dataset.tokIdx);
          if (!b) return;
          const toks = typeof tagZhSplitTokens === 'function' ? tagZhSplitTokens(b.tagsText) : b.tagsText.split(',').map((s) => ({ inner: s.trim(), weight: 1 }));
          toks.splice(ti, 1);
          b.tagsText = toks.map(moyutaiFormatTokenEn).filter(Boolean).join(', ');
          b.isModified = b.tagsText.trim() !== b.origTagsText.trim();
          moyutaiSaveState(); renderMoyutaiTab();
          return;
        }
        const pickBtn = e.target && e.target.closest ? e.target.closest('[data-blk-picktok]') : null;
        if (pickBtn) {
          e.stopPropagation();
          moyutaiPickSingleBlockTag(pickBtn.dataset.blkPicktok, Number(pickBtn.dataset.tokIdx));
        }
      });
    });
    pane.querySelectorAll('[data-blk-fillchars]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = findBlk(btn.dataset.blkFillchars);
        if (!b || !Array.isArray(b.charGroups)) return;
        const res = moyutaiEnsureCharSlotsForGroups(b.charGroups);
        moyutaiSaveState();
        renderMoyutaiTab();
        if (res.added > 0) showToast(`👥 已自动补齐 ${res.added} 个角色位（共 ${moyutaiState.chars.length} 位）`);
      });
    });
    pane.querySelectorAll('[data-blk-cg-target]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const b = findBlk(sel.dataset.blkCgTarget);
        const gi = Number(sel.dataset.cgIdx);
        if (!b || !Array.isArray(b.charGroups)) return;
        if (!Array.isArray(b.charGroupTargets)) {
          b.charGroupTargets = b.charGroups.map((_, idx) => idx);
        }
        b.charGroupTargets[gi] = Number(sel.value);
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('[data-blk-cg-clean]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiSoftCleanBlockCharGroup(btn.dataset.blkCgClean, Number(btn.dataset.cgIdx));
      });
    });
    pane.querySelectorAll('[data-blk-cg-ta]').forEach((ta) => {
      const id = ta.dataset.blkCgTa;
      const gi = Number(ta.dataset.cgIdx);
      const syncCgTa = (composing) => {
        const b = findBlk(id);
        if (!b || !Array.isArray(b.charGroups)) return;
        b.charGroups[gi] = ta.value;
        b.isModified = true;
        moyutaiSaveState();
        if (!composing) moyutaiRefreshInputPreviews();
      };
      ta.addEventListener('input', (ev) => syncCgTa(Boolean(ev && ev.isComposing)));
      ta.addEventListener('compositionend', () => syncCgTa(false));
    });
    pane.querySelectorAll('[data-live-pills="blkCg"]').forEach((wrap) => {
      wrap.addEventListener('click', (e) => {
        const delBtn = e.target && e.target.closest ? e.target.closest('[data-blk-cg-deltok]') : null;
        if (delBtn) {
          e.stopPropagation();
          const b = findBlk(delBtn.dataset.blkCgDeltok);
          const gi = Number(delBtn.dataset.cgIdx);
          const ti = Number(delBtn.dataset.tokIdx);
          if (!b || !Array.isArray(b.charGroups)) return;
          const raw = String(b.charGroups[gi] || '');
          const toks = typeof tagZhSplitTokens === 'function' ? tagZhSplitTokens(raw) : raw.split(',').map((s) => ({ inner: s.trim(), weight: 1 }));
          toks.splice(ti, 1);
          b.charGroups[gi] = toks.map(moyutaiFormatTokenEn).filter(Boolean).join(', ');
          b.isModified = true;
          moyutaiSaveState();
          renderMoyutaiTab();
          return;
        }
        const pickBtn = e.target && e.target.closest ? e.target.closest('[data-blk-picktok]') : null;
        if (pickBtn) {
          e.stopPropagation();
          const rawId = String(pickBtn.dataset.blkPicktok || '');
          const m = rawId.match(/^(.*)::cg::(\d+)$/);
          if (m) moyutaiPickSingleBlockCharGroupTag(m[1], Number(m[2]), Number(pickBtn.dataset.tokIdx));
        }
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
        const res = moyutaiRemoveCharAt(moyutaiState, delIdx);
        moyutaiRuntime.expandedCharIdx = -1;
        moyutaiSaveState(); renderMoyutaiTab();
        const totalOrphan = (res.orphanCount || 0) + (res.unboundSlotCount || 0);
        if (totalOrphan > 0 && typeof showToast === 'function') {
          showToast(`已移除角色，名下 ${totalOrphan} 项积木/分槽已暂存至「待归属」`);
        }
      });
    });
    pane.querySelectorAll('[data-char-override]').forEach((inp) => {
      inp.addEventListener('input', () => { moyutaiSetCharPositiveText(Number(inp.dataset.charOverride), inp.value); moyutaiSaveState(); });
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

    // 画布 / 灯箱 / 透视镜事件（严格阻止冒泡，防止拉起酒馆底层被弹窗遮住的幽灵大图）
    pane.querySelector('#fg_m_stage_img')?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); moyutaiOpenLightbox(); });
    pane.querySelector('#fg_m_zoom_open')?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); moyutaiOpenLightbox(); });
    pane.querySelector('#fg_m_egg_ruby_zoom')?.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const ae = moyutaiRuntime.activeEggRuby;
      if (ae && ae.thumbUrl) moyutaiOpenLightbox(ae.thumbUrl, ae.title || '彩蛋例图');
    });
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
    bindGenBtn('#fg_m_canvas_regen');
    bindGenBtn('#fg_m_canvas_empty_gen');
    pane.querySelector('#fg_m_canvas_grid_toggle')?.addEventListener('click', () => {
      moyutaiRuntime.canvasGridOpen = !moyutaiRuntime.canvasGridOpen;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_canvas_grid_reset')?.addEventListener('click', () => {
      moyutaiState.chars.forEach((c) => { if (c) c.center = null; });
      moyutaiState.globalAiPosition = true;
      moyutaiSaveState();
      if (typeof showToast === 'function') showToast('↺ 已恢复为 AI 自动站位');
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_hist_prev')?.addEventListener('click', () => {
      const h = moyutaiRuntime.history;
      const idx = h.findIndex((x) => x.id === moyutaiRuntime.activeHistoryId);
      if (idx > 0) { moyutaiRuntime.activeHistoryId = h[idx - 1].id; renderMoyutaiTab(); }
    });
    pane.querySelector('#fg_m_hist_next')?.addEventListener('click', () => {
      const h = moyutaiRuntime.history;
      const idx = h.findIndex((x) => x.id === moyutaiRuntime.activeHistoryId);
      if (idx >= 0 && idx < h.length - 1) { moyutaiRuntime.activeHistoryId = h[idx + 1].id; renderMoyutaiTab(); }
    });
    pane.querySelector('#fg_m_hist_del')?.addEventListener('click', () => {
      const h = moyutaiRuntime.history;
      const idx = h.findIndex((x) => x.id === moyutaiRuntime.activeHistoryId);
      if (idx >= 0) {
        h.splice(idx, 1);
        moyutaiRuntime.activeHistoryId = h[Math.min(idx, h.length - 1)]?.id || '';
        renderMoyutaiTab();
      }
    });
    pane.querySelector('#fg_m_hist_clear')?.addEventListener('click', () => {
      moyutaiRuntime.history = [];
      moyutaiRuntime.activeHistoryId = '';
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_hist_restore')?.addEventListener('click', () => {
      const active = moyutaiRuntime.history.find((h) => h.id === moyutaiRuntime.activeHistoryId) || moyutaiRuntime.history[0];
      if (!active || !active.stateSnapshot) return;
      try {
        const snap = JSON.parse(JSON.stringify(active.stateSnapshot));
        Object.assign(moyutaiState, snap, { studioPage: 'pos', pickerTab: '' });
        moyutaiSaveState();
        if (typeof showToast === 'function') showToast('↺ 已还原该图的正负面、积木与角色设置');
        renderMoyutaiTab();
      } catch {}
    });
    const cGrid = pane.querySelector('#fg_m_canvas_grid');
    if (cGrid) {
      let dragPinIdx = -1;
      const movePin = (e) => {
        if (dragPinIdx < 0 || !moyutaiState.chars[dragPinIdx]) return;
        const rect = cGrid.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const nx = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / rect.width));
        const ny = Math.min(0.95, Math.max(0.05, (e.clientY - rect.top) / rect.height));
        moyutaiState.chars[dragPinIdx].center = [Math.round(nx * 100) / 100, Math.round(ny * 100) / 100];
        moyutaiState.globalAiPosition = false;
        const pinEl = cGrid.querySelector(`[data-canvas-pin="${dragPinIdx}"]`);
        if (pinEl) {
          pinEl.style.left = `${(nx * 100).toFixed(1)}%`;
          pinEl.style.top = `${(ny * 100).toFixed(1)}%`;
        }
      };
      cGrid.querySelectorAll('[data-canvas-pin]').forEach((pin) => {
        pin.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          dragPinIdx = Number(pin.dataset.canvasPin);
          try { cGrid.setPointerCapture(e.pointerId); } catch {}
        });
      });
      cGrid.addEventListener('pointermove', movePin);
      const finishPinDrag = () => {
        if (dragPinIdx < 0) return;
        dragPinIdx = -1;
        moyutaiSaveState();
        renderMoyutaiTab();
      };
      cGrid.addEventListener('pointerup', finishPinDrag);
      cGrid.addEventListener('pointercancel', finishPinDrag);
    }
    const copyInspectorEn = async () => {
      const latest = moyutaiBuildInspectorPayload(moyutaiState, moyutaiInspectChatu8());
      const txt = moyutaiState.inspectorWithStyle !== false ? latest.fullFinalPrompt : latest.rawBlocksPrompt;
      try { await topWin.navigator.clipboard.writeText(txt || ''); if (typeof showToast === 'function') showToast('📋 已复制纯英文提示词'); } catch {}
    };
    pane.querySelector('#fg_m_insp_toggle')?.addEventListener('click', () => { moyutaiState.inspectorOpen = !moyutaiState.inspectorOpen; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_insp_with_style')?.addEventListener('click', () => { moyutaiState.inspectorWithStyle = true; moyutaiState.inspectorOpen = true; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_insp_raw_only')?.addEventListener('click', () => { moyutaiState.inspectorWithStyle = false; moyutaiState.inspectorOpen = true; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_insp_zh')?.addEventListener('click', () => { moyutaiState.inspectorLang = 'zh'; moyutaiState.inspectorOpen = true; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_insp_en')?.addEventListener('click', () => { moyutaiState.inspectorLang = 'en'; moyutaiState.inspectorOpen = true; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_syntax_mode')?.addEventListener('change', (e) => { moyutaiState.useNaiDivideRoles = e.target.value; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_copy_en')?.addEventListener('click', copyInspectorEn);

    // 手机底栏「👁️ 实发」抽屉内专属控件同步绑定
    pane.querySelector('#fg_m_p_insp_with_style')?.addEventListener('click', () => { moyutaiState.inspectorWithStyle = true; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_p_insp_raw_only')?.addEventListener('click', () => { moyutaiState.inspectorWithStyle = false; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_p_insp_zh')?.addEventListener('click', () => { moyutaiState.inspectorLang = 'zh'; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_p_insp_en')?.addEventListener('click', () => { moyutaiState.inspectorLang = 'en'; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_p_syntax_mode')?.addEventListener('change', (e) => { moyutaiState.useNaiDivideRoles = e.target.value; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_m_p_copy_en')?.addEventListener('click', copyInspectorEn);

    // 抽屉内：搜同人角色 & 一键同步同人图鉴
    pane.querySelector('#fg_m_sync_atlas_hdr')?.addEventListener('click', () => moyutaiSyncFromAtlas());
    pane.querySelector('#fg_m_sync_atlas_all')?.addEventListener('click', () => moyutaiSyncFromAtlas());
    pane.querySelectorAll('[data-add-char-idx]').forEach((btn) => {
      btn.addEventListener('click', () => moyutaiAddCharacterByIdx(Number(btn.dataset.addCharIdx)));
    });
    const charSearchInp = pane.querySelector('#fg_m_char_search');
    const charSearchRes = pane.querySelector('#fg_m_char_search_res');
    const charSearchStatus = pane.querySelector('#fg_m_char_search_status');
    let charSearchSeq = 0;
    let charSearchTimer = null;
    const renderCharSearchHits = (indices, qLabel) => {
      if (!charSearchRes) return;
      const recs = Array.isArray(records) ? records : [];
      const unique = [];
      const seen = new Set();
      for (let k = 0; k < indices.length && unique.length < 36; k++) {
        const idx = indices[k];
        if (seen.has(idx) || !recs[idx]) continue;
        seen.add(idx);
        unique.push(idx);
      }
      if (charSearchStatus) {
        charSearchStatus.textContent = unique.length
          ? `全库找到 ${unique.length}${indices.length > 36 ? '+' : ''} 位匹配角色（点一下直接加入槽位）`
          : `全库未找到「${qLabel}」，可尝试输入半个中文名、英文Tag或作品名`;
      }
      charSearchRes.innerHTML = unique.map((idx) => {
        const r = recs[idx];
        const nm = String(r[0] || '');
        const wk = moyutaiGetCharWorkLabel(idx, r);
        const ctag = moyutaiExtractRecordEnglishCtag(r);
        const picked = moyutaiState.chars.some((c) => c.idx === idx);
        return `<button type="button" class="fg-nb sm ${picked ? 'active' : ''}" data-srch-char="${idx}" title="${moyutaiEscapeHtml(ctag || nm)}">${picked ? '✓ ' : '＋ '}${moyutaiEscapeHtml(nm)}${wk ? ` <span style="opacity:.68;">(${moyutaiEscapeHtml(wk)})</span>` : ''}</button>`;
      }).join('');
      charSearchRes.querySelectorAll('[data-srch-char]').forEach((b) => {
        b.addEventListener('click', () => { moyutaiAddCharacterByIdx(Number(b.dataset.srchChar)); });
      });
    };
    const updateCharSearchDom = async () => {
      if (!charSearchRes) return;
      const rawQ = String(moyutaiRuntime.charSearchQuery || '').trim();
      const q = rawQ.toLowerCase();
      if (!q) {
        charSearchRes.innerHTML = '';
        if (charSearchStatus) charSearchStatus.textContent = '';
        return;
      }
      const seq = ++charSearchSeq;
      if (charSearchStatus) charSearchStatus.textContent = '⏳ 后台检索全库中...';
      const collected = [];
      const seen = new Set();
      const pushIdx = (idx) => {
        if (seen.has(idx)) return;
        seen.add(idx);
        collected.push(idx);
      };
      if (typeof searchCharsInWorkerAsync === 'function') {
        try {
          const wRes = await searchCharsInWorkerAsync(q, 36);
          if (seq !== charSearchSeq) return;
          if (Array.isArray(wRes)) {
            for (let i = 0; i < wRes.length; i++) pushIdx(wRes[i]);
          }
        } catch {}
      }
      if (seq !== charSearchSeq) return;
      if (collected.length < 36 && typeof workCatalog !== 'undefined' && Array.isArray(workCatalog)) {
        for (let wi = 0; wi < workCatalog.length && collected.length < 36; wi++) {
          const w = workCatalog[wi];
          if (w && w.searchStr && w.searchStr.includes(q) && Array.isArray(w.indices)) {
            for (let j = 0; j < w.indices.length && collected.length < 36; j++) pushIdx(w.indices[j]);
          }
        }
      }
      if (collected.length < 24) {
        const fastHits = moyutaiSearchAtlasCharsFast(q, 36);
        for (let fi = 0; fi < fastHits.length && collected.length < 36; fi++) pushIdx(fastHits[fi].idx);
      }
      if (seq !== charSearchSeq) return;
      renderCharSearchHits(collected, rawQ);
    };
    const scheduleCharSearch = (delayMs = 150) => {
      clearTimeout(charSearchTimer);
      charSearchTimer = setTimeout(() => { updateCharSearchDom(); }, delayMs);
    };
    pane.querySelector('#fg_m_char_search_clear')?.addEventListener('click', () => {
      moyutaiRuntime.charSearchQuery = '';
      renderMoyutaiTab();
    });
    if (charSearchInp) {
      let composing = false;
      charSearchInp.addEventListener('compositionstart', () => { composing = true; });
      charSearchInp.addEventListener('compositionend', () => {
        composing = false;
        moyutaiRuntime.charSearchQuery = charSearchInp.value;
        scheduleCharSearch(60);
      });
      charSearchInp.addEventListener('input', () => {
        moyutaiRuntime.charSearchQuery = charSearchInp.value;
        if (!composing) scheduleCharSearch(160);
      });
      if (moyutaiRuntime.charSearchQuery) scheduleCharSearch(20);
    }

    // 抽屉内：彩蛋图墙
    pane.querySelectorAll('[data-egg-src]').forEach((btn) => {
      btn.addEventListener('click', () => { moyutaiState.sceneSourceFilter = btn.dataset.eggSrc; moyutaiRuntime.eggCatL1 = ''; moyutaiRuntime.eggCatL2 = ''; moyutaiRuntime.eggPickerPage = 1; moyutaiSaveState(); renderMoyutaiTab(); });
    });
    pane.querySelector('#fg_m_egg_nsfw')?.addEventListener('change', (e) => { moyutaiState.sceneNsfwMode = e.target.value; moyutaiRuntime.eggCatL1 = ''; moyutaiRuntime.eggCatL2 = ''; moyutaiRuntime.eggPickerPage = 1; moyutaiSaveState(); renderMoyutaiTab(); });
    const bindEggCats = () => {
      const catBox = pane.querySelector('#fg_m_egg_cat_box');
      if (!catBox) return;
      catBox.querySelectorAll('[data-egg-cat-l1]').forEach((btn) => {
        btn.addEventListener('click', () => {
          moyutaiRuntime.eggCatL1 = btn.dataset.eggCatL1 || '';
          moyutaiRuntime.eggCatL2 = '';
          moyutaiRuntime.eggPickerPage = 1;
          catBox.innerHTML = moyutaiRenderEggCategoryBars();
          bindEggCats();
          const box = pane.querySelector('#fg_m_egg_list_box');
          if (box) { box.innerHTML = moyutaiRenderEggsListHtml(); bindEggTiles(box); }
          const bodyEl = pane.querySelector('#fg_m_picker_body');
          if (bodyEl) bodyEl.scrollTop = 0;
        });
      });
      catBox.querySelectorAll('[data-egg-cat-l2]').forEach((btn) => {
        btn.addEventListener('click', () => {
          moyutaiRuntime.eggCatL2 = btn.dataset.eggCatL2 || '';
          moyutaiRuntime.eggPickerPage = 1;
          catBox.innerHTML = moyutaiRenderEggCategoryBars();
          bindEggCats();
          const box = pane.querySelector('#fg_m_egg_list_box');
          if (box) { box.innerHTML = moyutaiRenderEggsListHtml(); bindEggTiles(box); }
          const bodyEl = pane.querySelector('#fg_m_picker_body');
          if (bodyEl) bodyEl.scrollTop = 0;
        });
      });
    };
    const bindEggTiles = (scope) => {
      scope.querySelectorAll('[data-egg-unblur]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const k = btn.dataset.eggUnblur;
          if (!k) return;
          if (moyutaiRuntime.unblurredEggKeys.has(k)) moyutaiRuntime.unblurredEggKeys.delete(k);
          else moyutaiRuntime.unblurredEggKeys.add(k);
          const box = pane.querySelector('#fg_m_egg_list_box');
          if (box) {
            box.innerHTML = moyutaiRenderEggsListHtml();
            bindEggTiles(box);
          }
        });
      });
      scope.querySelectorAll('[data-pick-egg-id]').forEach((tile) => {
        tile.addEventListener('click', async () => {
          const found = moyutaiRuntime.eggCatalog.find((e) => String(e.id) === tile.dataset.pickEggId && e.packId === tile.dataset.pickEggPack);
          if (!found) return;
          const hydrated = await moyutaiResolveEggEntry(found);
          moyutaiSmartInsertEgg(hydrated, tile.dataset.pickEggMode === 'replace' ? 'replace' : 'add');
        });
      });
      scope.querySelectorAll('[data-single-tag]').forEach((sBtn) => {
        sBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          moyutaiAppendSingleEnglishTag(sBtn.dataset.singleTag);
        });
      });
      scope.querySelectorAll('[data-egg-ruby-id]').forEach((rBtn) => {
        rBtn.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          const found = moyutaiRuntime.eggCatalog.find((e) => String(e.id) === rBtn.dataset.eggRubyId && e.packId === rBtn.dataset.eggRubyPack);
          if (!found) return;
          moyutaiRuntime.activeEggRuby = await moyutaiResolveEggEntry(found);
          renderMoyutaiTab();
        });
      });
      scope.querySelectorAll('[data-egg-page]').forEach((pgBtn) => {
        pgBtn.addEventListener('click', () => {
          const nextPg = Number(pgBtn.dataset.eggPage);
          if (!Number.isFinite(nextPg) || nextPg < 1) return;
          moyutaiRuntime.eggPickerPage = nextPg;
          const box = pane.querySelector('#fg_m_egg_list_box');
          if (box) {
            box.innerHTML = moyutaiRenderEggsListHtml();
            bindEggTiles(box);
          }
          const bodyEl = pane.querySelector('#fg_m_picker_body');
          if (bodyEl) bodyEl.scrollTop = 0;
        });
      });
    };
    pane.querySelectorAll('[data-blk-softclean]').forEach((btn) => {
      btn.addEventListener('click', () => { moyutaiSoftCleanBlockTags(btn.dataset.blkSoftclean); });
    });
    pane.querySelectorAll('[data-open-aspect-sheet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiRuntime.aspectSheetOpen = true;
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_asp_close')?.addEventListener('click', () => {
      moyutaiRuntime.aspectSheetOpen = false;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_asp_mask')?.addEventListener('click', (ev) => {
      if (ev.target && ev.target.id === 'fg_m_asp_mask') {
        moyutaiRuntime.aspectSheetOpen = false;
        renderMoyutaiTab();
      }
    });
    pane.querySelectorAll('[data-pick-aspect]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiState.aspectId = btn.dataset.pickAspect || 'follow';
        moyutaiRuntime.aspectSheetOpen = false;
        moyutaiSaveState();
        renderMoyutaiTab();
        const a = moyutaiGetActiveAspect(moyutaiState);
        showToast(`📐 画幅已切换：${a.label}`);
      });
    });
    pane.querySelector('#fg_m_asp_swap')?.addEventListener('click', () => {
      const wEl = pane.querySelector('#fg_m_asp_cw');
      const hEl = pane.querySelector('#fg_m_asp_ch');
      if (wEl && hEl) {
        const tmp = wEl.value;
        wEl.value = hEl.value;
        hEl.value = tmp;
      }
    });
    pane.querySelector('#fg_m_asp_apply')?.addEventListener('click', () => {
      const wEl = pane.querySelector('#fg_m_asp_cw');
      const hEl = pane.querySelector('#fg_m_asp_ch');
      const cw = Math.max(256, Math.min(2048, Math.round((Number(wEl && wEl.value) || 832) / 64) * 64));
      const ch = Math.max(256, Math.min(2048, Math.round((Number(hEl && hEl.value) || 1216) / 64) * 64));
      moyutaiState.aspectId = 'custom';
      moyutaiState.customW = cw;
      moyutaiState.customH = ch;
      moyutaiRuntime.aspectSheetOpen = false;
      moyutaiSaveState();
      renderMoyutaiTab();
      showToast(`📐 已应用自定义尺寸：${cw}×${ch}`);
    });
    pane.querySelectorAll('[data-open-tag-sheet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiRuntime.activeTagSheet = btn.dataset.openTagSheet || null;
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_tag_sheet_close')?.addEventListener('click', () => {
      moyutaiRuntime.activeTagSheet = null;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_tag_sheet_mask')?.addEventListener('click', (ev) => {
      if (ev.target && ev.target.id === 'fg_m_tag_sheet_mask') {
        moyutaiRuntime.activeTagSheet = null;
        renderMoyutaiTab();
      }
    });
    pane.querySelectorAll('[data-open-prompt-guide]').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiRuntime.promptGuideOpen = true;
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_m_prompt_guide_close')?.addEventListener('click', () => {
      moyutaiRuntime.promptGuideOpen = false;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_prompt_guide_mask')?.addEventListener('click', (ev) => {
      if (ev.target && ev.target.id === 'fg_m_prompt_guide_mask') {
        moyutaiRuntime.promptGuideOpen = false;
        renderMoyutaiTab();
      }
    });
    pane.querySelector('#fg_m_tag_sheet_copy')?.addEventListener('click', async () => {
      const info = moyutaiGetTagSheetTarget(moyutaiRuntime.activeTagSheet);
      const txt = info ? info.getText().trim() : '';
      if (!txt) return;
      try { await topWin.navigator.clipboard.writeText(txt); showToast('📋 已复制纯英文提示词'); } catch {}
    });
    pane.querySelectorAll('[data-sheet-deltok]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const info = moyutaiGetTagSheetTarget(moyutaiRuntime.activeTagSheet);
        if (!info) return;
        const ti = Number(btn.dataset.sheetDeltok);
        const raw = info.getText();
        const toks = typeof tagZhSplitTokens === 'function'
          ? tagZhSplitTokens(raw)
          : raw.split(',').map((s) => ({ inner: s.trim(), weight: 1 })).filter((t) => t.inner);
        if (ti < 0 || ti >= toks.length) return;
        const removed = moyutaiFormatTokenEn(toks[ti]) || toks[ti].inner || '';
        toks.splice(ti, 1);
        info.setText(toks.map(moyutaiFormatTokenEn).filter(Boolean).join(', '));
        moyutaiSaveState();
        renderMoyutaiTab();
        if (removed) showToast('已移除词条 · ' + removed);
      });
    });
    pane.querySelector('#fg_m_egg_ruby_close')?.addEventListener('click', () => {
      moyutaiRuntime.activeEggRuby = null;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_m_egg_ruby_mask')?.addEventListener('click', (ev) => {
      if (ev.target && ev.target.id === 'fg_m_egg_ruby_mask') {
        moyutaiRuntime.activeEggRuby = null;
        renderMoyutaiTab();
      }
    });
    pane.querySelector('#fg_m_egg_ruby_add')?.addEventListener('click', () => {
      if (moyutaiRuntime.activeEggRuby) moyutaiSmartInsertEgg(moyutaiRuntime.activeEggRuby, 'add');
    });
    pane.querySelector('#fg_m_egg_ruby_replace')?.addEventListener('click', () => {
      if (moyutaiRuntime.activeEggRuby) moyutaiSmartInsertEgg(moyutaiRuntime.activeEggRuby, 'replace');
    });
    pane.querySelector('#fg_m_egg_ruby_copy')?.addEventListener('click', async () => {
      const e = moyutaiRuntime.activeEggRuby;
      const txt = String((e && (e.tags || e.prompt)) || '').trim();
      if (!txt) return;
      try { await topWin.navigator.clipboard.writeText(txt); showToast('📋 已复制纯英文词条'); } catch {}
    });
    pane.querySelectorAll('[data-single-tag]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        moyutaiAppendSingleEnglishTag(btn.dataset.singleTag);
      });
    });
    const eggListBox = pane.querySelector('#fg_m_egg_list_box');
    if (eggListBox) bindEggTiles(eggListBox);
    bindEggCats();
    const eggQ = pane.querySelector('#fg_m_egg_q');
    if (eggQ && eggListBox) {
      let eggComposing = false;
      let deepTimer = null;
      const runEggSearch = () => {
        const qVal = eggQ.value;
        moyutaiRuntime.eggSearchQuery = qVal;
        moyutaiRuntime.eggPickerPage = 1;
        eggListBox.innerHTML = moyutaiRenderEggsListHtml();
        bindEggTiles(eggListBox);
        clearTimeout(deepTimer);
        if (qVal.trim().length >= 2) {
          deepTimer = setTimeout(async () => {
            const hits = await moyutaiSearchEggsDeepAsync(qVal);
            if (hits && pane.isConnected && moyutaiRuntime.eggSearchQuery === qVal) {
              const curBox = pane.querySelector('#fg_m_egg_list_box');
              if (curBox) {
                curBox.innerHTML = moyutaiRenderEggsListHtml();
                bindEggTiles(curBox);
              }
            }
          }, 120);
        }
      };
      eggQ.addEventListener('compositionstart', () => { eggComposing = true; });
      eggQ.addEventListener('compositionend', () => { eggComposing = false; runEggSearch(); });
      eggQ.addEventListener('input', (ev) => {
        moyutaiRuntime.eggSearchQuery = eggQ.value;
        if ((ev && ev.isComposing) || eggComposing) return;
        runEggSearch();
      });
    }

    // 抽屉内：服装库（支持从角色页直达并自动绑定目标角色）
    pane.querySelector('#fg_m_cancel_pending_outfit')?.addEventListener('click', () => {
      moyutaiRuntime.pendingOutfitTargetChar = null;
      renderMoyutaiTab();
    });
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
          const pendCi = Number.isInteger(moyutaiRuntime.pendingOutfitTargetChar) && moyutaiState.chars[moyutaiRuntime.pendingOutfitTargetChar]
            ? moyutaiRuntime.pendingOutfitTargetChar
            : null;
          const fallbackCi = (moyutaiState.studioPage === 'chars' && Number.isInteger(moyutaiState.activeScope) && moyutaiState.chars[moyutaiState.activeScope])
            ? moyutaiState.activeScope
            : (moyutaiState.chars.length > 0 ? 0 : -1);
          const finalTargetCi = pendCi !== null ? pendCi : fallbackCi;
          moyutaiState.blocks.push(moyutaiCreateBlock({
            kind: 'outfit', title: o[0] || '服装', tagsText: tags, origTagsText: tags,
            targetCharIdx: finalTargetCi, sourceMeta: { source: moyutaiGetOutfitWorkLabel(o) || '服装库' },
          }));
          if (pendCi !== null) {
            moyutaiRuntime.pendingOutfitTargetChar = null;
            moyutaiState.pickerTab = '';
            moyutaiState.studioPage = 'chars';
            moyutaiState.activeScope = finalTargetCi;
          }
          moyutaiSaveState(); renderMoyutaiTab();
          const tgtLabel = finalTargetCi >= 0 && moyutaiState.chars[finalTargetCi]
            ? `（已绑给角色${finalTargetCi + 1}·${moyutaiState.chars[finalTargetCi].name}）`
            : '';
          if (typeof showToast === 'function') showToast(`👗 已穿上服装：${o[0]}${tgtLabel}`);
        });
      });
    };
    bindOutfitBtns(pane);
    const outfitList = pane.querySelector('#fg_m_outfit_list');
    const outfitQ = pane.querySelector('#fg_m_outfit_q');
    if (outfitQ && outfitList) {
      let outfitComposing = false;
      const runOutfitPickerSearch = () => {
        moyutaiRuntime.outfitSearchQuery = outfitQ.value;
        const list = Array.isArray(outfits) ? outfits : [];
        const q = outfitQ.value.trim().toLowerCase();
        const hits = [];
        for (let i = 0; i < list.length && hits.length < 40; i++) {
          const o = list[i];
          if (!o) continue;
          const name = String(o[0] || '');
          const work = moyutaiGetOutfitWorkLabel(o);
          const keysStr = Array.isArray(o[1]) ? o[1].join(' ') : String(o[1] || '');
          const tags = moyutaiParseOutfitPrompt(o);
          if (!q || name.toLowerCase().includes(q) || work.toLowerCase().includes(q) || keysStr.toLowerCase().includes(q) || tags.toLowerCase().includes(q)) {
            hits.push({ idx: i, name, work, tags });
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
      };
      outfitQ.addEventListener('compositionstart', () => { outfitComposing = true; });
      outfitQ.addEventListener('compositionend', () => { outfitComposing = false; runOutfitPickerSearch(); });
      outfitQ.addEventListener('input', (ev) => {
        moyutaiRuntime.outfitSearchQuery = outfitQ.value;
        if ((ev && ev.isComposing) || outfitComposing) return;
        runOutfitPickerSearch();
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
      const toggleBtn = event.target.closest('[data-tb-toggle-cats]');
      if (toggleBtn) {
        moyutaiRuntime.dictCatsOpen = moyutaiRuntime.dictCatsOpen === false;
        refreshTagResults();
        return;
      }
      const subBtn = event.target.closest('[data-tb-sub]');
      if (subBtn) {
        moyutaiRuntime.tagBankSubCat = Number(subBtn.dataset.tbSub);
        moyutaiRuntime.tagBankPage = 1;
        refreshTagResults();
        return;
      }
      const button = event.target.closest('[data-tb-cat]');
      if (!button) return;
      const nextCat = Number(button.dataset.tbCat);
      moyutaiRuntime.tagBankCategory = nextCat;
      moyutaiRuntime.tagBankSubCat = -1;
      moyutaiRuntime.tagBankQuery = '';
      moyutaiRuntime.tagBankPage = 1;
      if (tbQ) tbQ.value = '';
      if (nextCat >= 0) moyutaiRuntime.dictCatsOpen = false;
      refreshTagResults();
    });
    if (tbQ) {
      let tbComposing = false;
      tbQ.addEventListener('compositionstart', () => { tbComposing = true; });
      tbQ.addEventListener('compositionend', () => {
        tbComposing = false;
        moyutaiRuntime.tagBankQuery = tbQ.value;
        moyutaiRuntime.tagBankPage = 1;
        refreshTagResults();
      });
      tbQ.addEventListener('input', (ev) => {
        moyutaiRuntime.tagBankQuery = tbQ.value;
        if ((ev && ev.isComposing) || tbComposing) return;
        moyutaiRuntime.tagBankPage = 1;
        refreshTagResults();
      });
    }
    pane.querySelector('#fg_m_tb_target')?.addEventListener('change', (event) => {
      moyutaiRuntime.tagBankTarget = event.target.value === 'neg' ? 'neg' : 'pos';
      refreshTagResults();
    });
    pane.querySelector('#fg_m_tb_src_bar')?.addEventListener('click', (event) => {
      const sBtn = event.target.closest('[data-tb-src]');
      if (!sBtn) return;
      moyutaiRuntime.dictSrcFilter = sBtn.dataset.tbSrc || 'all';
      moyutaiRuntime.tagBankPage = 1;
      pane.querySelectorAll('#fg_m_tb_src_bar [data-tb-src]').forEach((b) => {
        b.classList.toggle('active', b.dataset.tbSrc === moyutaiRuntime.dictSrcFilter);
      });
      refreshTagResults();
    });
    tbList?.addEventListener('click', (event) => {
      const goCloud = event.target.closest('[data-goto-cloud-center]');
      if (goCloud) {
        if (typeof switchToSettingsCloudCenter === 'function') switchToSettingsCloudCenter();
        else {
          const tabBtn = topDoc.querySelector(`#${MODAL_ID} .fg-tab[data-tab="settings"]`);
          if (tabBtn) tabBtn.click();
        }
        return;
      }
      const pgBtn = event.target.closest('[data-tb-page]');
      if (pgBtn) {
        const nextPg = Number(pgBtn.dataset.tbPage);
        if (Number.isFinite(nextPg) && nextPg >= 1) {
          moyutaiRuntime.tagBankPage = nextPg;
          refreshTagResults();
          const sc = pane.querySelector('.fg-left-scroll');
          if (sc) sc.scrollTop = 0;
        }
        return;
      }
      const button = event.target.closest('[data-tb-add]');
      if (!button) return;
      const tag = button.dataset.tbAdd;
      const negative = moyutaiRuntime.tagBankTarget === 'neg';
      const current = (negative ? moyutaiState.customNegative : moyutaiGetPositiveText()).trim().replace(/[,，]+\s*$/, '').trim();
      if (!current.split(/[,，]/).some((prev) => tagZhNormKey(prev) === tagZhNormKey(tag))) {
        const combined = [current, tag].filter(Boolean).join(', ');
        if (negative) {
          moyutaiState.customNegative = combined;
          const nTa = topDoc.getElementById('fg_m_neg_ta');
          if (nTa) nTa.value = combined;
        } else {
          moyutaiSetPositiveText(combined);
          const pTa = topDoc.getElementById('fg_m_pos_ta');
          if (pTa) pTa.value = combined;
        }
        moyutaiSaveState();
        moyutaiRefreshInputPreviews();
        moyutaiRefreshInspectorPreview();
        button.classList.add('sel');
        const mk = button.querySelector('.fg-dict-mark');
        if (mk) mk.textContent = '✓';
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
