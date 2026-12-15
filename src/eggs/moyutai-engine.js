  // ==================== 🐟 摸鱼台核心引擎：W.O.F 积木模型 + 智绘姬全配置跨引擎沙盒 + 实发透视镜 (eggs/moyutai-engine.js) ====================
  // 积木交互灵感参考开源项目 W.O.F NAI Studio / Aaalice_NAI_Launcher (MIT License)，本模块为 SillyTavern 浏览器环境纯原生重写。
  const MOYUTAI_CFG_KEY = 'st_fanwork_moyutai_state_v2';
  const MOYUTAI_LEGACY_CFG_KEY = 'st_fanwork_moyutai_state_v1';
  const MOYUTAI_MY_BLOCKS_KEY = 'st_fanwork_moyutai_my_blocks_v1';
  const MOYUTAI_STYLE_COVERS_KEY = 'st_fanwork_moyutai_style_covers_v1';
  const MOYUTAI_PROFILES_KEY = 'st_fanwork_moyutai_profiles_v1';

  const MOYUTAI_QUICK_MOODS = [
    { id: 'upper_body', zh: '半身像', en: 'upper body' },
    { id: 'full_body', zh: '全身像', en: 'full body' },
    { id: 'cowboy_shot', zh: '七分身', en: 'cowboy shot' },
    { id: 'looking_at_viewer', zh: '直视镜头', en: 'looking at viewer' },
    { id: 'dynamic_angle', zh: '动感视角', en: 'dynamic angle' },
    { id: 'from_above', zh: '俯视镜头', en: 'from above' },
    { id: 'from_below', zh: '仰视镜头', en: 'from below' },
    { id: 'volumetric_lighting', zh: '体积光', en: 'volumetric lighting' },
    { id: 'cinematic_lighting', zh: '电影光影', en: 'cinematic lighting' },
    { id: 'moonlight', zh: '夜色月光', en: 'night, moonlight' },
    { id: 'depth_of_field', zh: '景深虚化', en: 'depth of field' },
    { id: 'blush', zh: '微醺脸红', en: 'blush' },
  ];

  // 分辨率默认跟随智绘姬设定（不强制覆盖），仅在需要时临时切换并在出图后 100% 原子恢复
  const MOYUTAI_ASPECTS = [
    { id: 'follow', label: '跟随智绘姬', shortLabel: '跟随', desc: '沿用智绘姬当前尺寸', w: null, h: null },
    { id: 'portrait', label: '竖图 832×1216', shortLabel: '832×1216', desc: '经典立绘 2:3', w: 832, h: 1216 },
    { id: 'landscape', label: '横图 1216×832', shortLabel: '1216×832', desc: '宽屏场景 3:2', w: 1216, h: 832 },
    { id: 'square', label: '方图 1024×1024', shortLabel: '1024²', desc: '头像/正方 1:1', w: 1024, h: 1024 },
    { id: 'tall', label: '壁纸 768×1344', shortLabel: '768×1344', desc: '手机竖屏 9:16', w: 768, h: 1344 },
    { id: 'portrait_lg', label: '大竖 1024×1536', shortLabel: '1024×1536', desc: '高清立绘 2:3', w: 1024, h: 1536 },
    { id: 'landscape_lg', label: '大横 1536×1024', shortLabel: '1536×1024', desc: '高清壁纸 3:2', w: 1536, h: 1024 },
  ];

  function moyutaiGetActiveAspect(state) {
    const st = state || moyutaiState || {};
    if (st.aspectId === 'custom') {
      const cw = Math.max(256, Math.min(2048, Math.round((Number(st.customW) || 832) / 64) * 64));
      const ch = Math.max(256, Math.min(2048, Math.round((Number(st.customH) || 1216) / 64) * 64));
      return { id: 'custom', label: `自定义 ${cw}×${ch}`, shortLabel: `${cw}×${ch}`, desc: '自定义 64 倍数尺寸', w: cw, h: ch };
    }
    return MOYUTAI_ASPECTS.find((a) => a.id === st.aspectId) || MOYUTAI_ASPECTS[0];
  }

  const MOYUTAI_BLOCK_KINDS = {
    scene: { label: '彩蛋场景', icon: '✨', color: '#818cf8' },
    outfit: { label: '服装穿搭', icon: '👗', color: '#f472b6' },
    action: { label: '动作词组', icon: '🎬', color: '#38bdf8' },
    comp: { label: '构图光影', icon: '🎞️', color: '#fbbf24' },
    custom: { label: '自定义块', icon: '🧱', color: '#a78bfa' },
    negative: { label: '负面屏蔽', icon: '🚫', color: '#fb7185' },
  };

  const MOYUTAI_CHAR_COLORS = [
    '#ff2e88', '#8b5cf6', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444',
    '#ec4899', '#6366f1', '#14b8a6', '#84cc16', '#f97316', '#e11d48',
    '#d946ef', '#3b82f6', '#06b6d4', '#22c55e', '#eab308', '#fb7185',
  ];

  // NAI V5 支持最多 18 个分角色槽位，V4 / V4.5 支持最多 6 个
  function moyutaiGetMaxChars(state, chatu8Info) {
    const modelStr = String(
      (state && state.sandbox && state.sandbox.naiModel)
      || (chatu8Info && chatu8Info.backends && chatu8Info.backends.novelai && chatu8Info.backends.novelai.current && chatu8Info.backends.novelai.current.naiModel)
      || (chatu8Info && chatu8Info.naiModel)
      || 'nai-diffusion-5-full'
    ).toLowerCase();
    if (/nai-diffusion-5|v5/i.test(modelStr) || !modelStr) return 18;
    return 6;
  }

  const MOYUTAI_NAI_MODELS = [
    'nai-diffusion-5-full',
    'nai-diffusion-4-5-full',
    'nai-diffusion-4-5-curated',
    'nai-diffusion-4-full',
    'nai-diffusion-4-curated-preview',
    'nai-diffusion-3',
  ];

  const MOYUTAI_NAI_SAMPLERS = [
    'k_euler_ancestral',
    'k_euler',
    'k_dpmpp_2s_ancestral',
    'k_dpmpp_2m_sde',
    'k_dpmpp_2m',
    'k_dpmpp_sde',
    'ddim_v3',
  ];

  const MOYUTAI_NAI_SCHEDULES = ['karras', 'native', 'exponential', 'polyexponential'];

  const MOYUTAI_NAI_UCP_LABELS = {
    '0': 'Heavy（重度质量+解剖负面）',
    '1': 'Light（轻量负面）',
    '2': 'Human Focus（人物优化负面）',
    '3': 'None（关闭官网预设负面）',
    '4': 'Furry Focus（兽人优化负面）',
  };

  let moyutaiBlockSeq = 1;
  function moyutaiGenBlockId(prefix) {
    return `${prefix || 'blk'}_${Date.now().toString(36)}_${(moyutaiBlockSeq++).toString(36)}`;
  }

  function moyutaiCreateBlock(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const tagsText = String(o.tagsText || '').trim();
    const origTagsText = typeof o.origTagsText === 'string' ? o.origTagsText : tagsText;
    const wNum = Number(o.weight);
    const weight = Number.isFinite(wNum) && wNum > 0 ? Math.round(wNum * 100) / 100 : 1;
    return {
      id: String(o.id || moyutaiGenBlockId(o.kind || 'blk')),
      kind: MOYUTAI_BLOCK_KINDS[o.kind] ? o.kind : 'custom',
      title: String(o.title || MOYUTAI_BLOCK_KINDS[o.kind]?.label || '自定义积木').slice(0, 60),
      enabled: o.enabled !== false,
      weight,
      tagsText,
      origTagsText,
      isModified: Boolean(o.isModified) || (tagsText !== origTagsText),
      editingText: Boolean(o.editingText),
      targetCharIdx: Number.isInteger(o.targetCharIdx) ? o.targetCharIdx : -1, // -1 = 全局画面, 0..2 = 指定角色
      sourceMeta: o.sourceMeta && typeof o.sourceMeta === 'object' ? { ...o.sourceMeta } : null,
      charGroups: Array.isArray(o.charGroups) ? o.charGroups.map((g) => String(g || '').trim()) : null,
      origCharGroups: Array.isArray(o.origCharGroups) ? o.origCharGroups.map((g) => String(g || '').trim()) : null,
      charGroupTargets: Array.isArray(o.charGroupTargets) ? o.charGroupTargets.map((n) => Number.isInteger(Number(n)) ? Number(n) : -1) : null,
    };
  }

  function moyutaiDefaultSandbox() {
    return {
      targetBackend: 'follow', // 'follow' | 'novelai' | 'comfyui' | 'sd' | 'runninghub'
      sourceProfile: '', // 智绘姬配置档名（仅记录展示来源）
      mode: 'follow', // 'follow' | 'preset' | 'custom'
      presetId: '', // 选中的智绘姬 yushe 画风预设名
      fixedPrompt: '',
      fixedPromptEnd: '',
      negativePrompt: '',
      // NovelAI 全套可覆盖参数（空串 / 'follow' = 跟随智绘姬当前值）
      naiModel: '',
      naiSteps: '',
      naiScale: '',
      naiCfgRescale: '',
      naiSampler: '',
      naiSchedule: '',
      naiSeed: '',
      naiUcp: '',
      naiAqt: 'follow', // 'follow' | 'on' | 'off'
      naiAiUseCoords: 'follow', // 'follow' | 'false' | 'true'
      naiVariety: 'follow', // 'follow' | 'true' | 'false'
      naiDecrisp: 'follow', // 'follow' | 'true' | 'false'
      naiSm: 'follow',
      naiDyn: 'follow',
      naiV5Effort: '',
      naiFurry: 'follow',
      naiVibeTransfer: 'follow',
      naiCharRef: 'follow',
      naiPreciseCharRef: 'follow',
      // ComfyUI 全套可覆盖参数
      comfySteps: '',
      comfyCfg: '',
      comfySampler: '',
      comfyScheduler: '',
      comfySeed: '',
      comfyModel: '',
      comfyVae: '',
      comfyClip: '',
      comfyWorkerId: '',
      comfyAqt: null, // null = 跟随智绘姬，string（含空串）= 显式覆盖
      comfyUcp: null,
      // RunningHub / SD 可覆盖参数
      rhSteps: '',
      rhCfg: '',
      rhSampler: '',
      rhScheduler: '',
      rhSeed: '',
      rhModel: '',
      rhAqt: null,
      rhUcp: null,
      // 全局干扰开关覆盖
      disablePromptTriggers: false,
    };
  }

  function moyutaiDefaultState() {
    return {
      // 核心模式：'blocks' (W.O.F 积木模式) | 'raw' (NAI 官网纯文本模式)
      editorMode: 'blocks',
      // W.O.F 风格积木数组
      blocks: [],
      // 分角色槽位（NAI V5 最多 18 个，V4/V4.5 最多 6 个）
      chars: [], // [{ idx, name, work, gender, ctag, appearance, body, defaultOutfit, stripDefaultOutfit, enabled, center:[x,y]|null, uc, customTags:[], rawOverride:'' }]
      // 全局 AI 自动安排位置（true = 全部交给 AI，false = 启用各角色 V5 自由坐标）
      globalAiPosition: false,
      // 摸鱼台内部独立分页（彻底解决拥挤）：'pos' | 'neg' | 'chars' | 'assets' | 'config' | 'canvas'
      studioPage: 'pos',
      assetSubTab: 'eggs', // 'eggs' | 'outfits' | 'tags' | 'styles' | 'myblocks'
      activeScope: 'global', // 'global' | 0..17
      showCharOverview: false,
      promptTab: 'pos', // 'pos' | 'neg'
      detachUc: false,
      v5CanvasOpen: false,
      activeDragChar: 0,
      // 保留旧字段兼容历史快照/单测
      sceneCard: null,
      outfitSlot: null,
      customTags: [],
      selectedMoods: [],
      compCard: null,
      // 纯文本/额外补充（正面主框 & 负面主框）
      customExtraPrompt: '',
      customNegative: '',
      manualPromptOverride: '',
      // 生成与视图设置
      useNaiDivideRoles: 'auto', // 'auto' | 'on' | 'off' | 'comfy_sd'
      aspectId: 'follow',
      customW: 832,
      customH: 1216,
      blurResult: false,
      sceneSourceFilter: 'korean',
      sceneNsfwMode: 'all',
      // 透视镜视图开关（默认收起成一行，把最大面积留给中央大画布）
      inspectorWithStyle: true, // true = 加画风串后完整实发, false = 加画风串前(仅我的积木)
      inspectorLang: 'zh', // 'zh' = 中文词典胶囊对照, 'en' = 原始英文实发稿
      inspectorOpen: false,
      // 画风区（智绘姬同款三框整串模式，不走积木块）
      styleBoxOpen: false,
      styleShowZh: false,
      blurEggs: true,
      // 统一按需滑出抽屉：'' | 'chars' | 'eggs' | 'outfits' | 'tags' | 'styles' | 'myblocks' | 'config' | 'inspector'
      pickerTab: '',
      configSubBackend: '', // 配置中心当前查看的子引擎标签（空=跟随当前）
      // 智绘姬全配置沙盒
      sandbox: moyutaiDefaultSandbox(),
      showSandbox: false,
    };
  }

  function moyutaiNormalizeState(rawObj) {
    const d = moyutaiDefaultState();
    if (!rawObj || typeof rawObj !== 'object') return d;
    const m = { ...d, ...rawObj };
    if (!['blocks', 'raw'].includes(m.editorMode)) m.editorMode = 'blocks';
    if (!Array.isArray(m.chars)) m.chars = [];
    m.chars = m.chars.filter((c) => c && typeof c === 'object').slice(0, 18).map((c) => ({
      ...c,
      enabled: c.enabled !== false,
      stripDefaultOutfit: c.stripDefaultOutfit !== false,
      center: (Array.isArray(c.center) && c.center.length === 2 && Number.isFinite(Number(c.center[0])) && Number.isFinite(Number(c.center[1])))
        ? [Math.min(1, Math.max(0, Number(c.center[0]))), Math.min(1, Math.max(0, Number(c.center[1])))]
        : null,
      uc: typeof c.uc === 'string' ? c.uc : '',
      rawOverride: typeof c.rawOverride === 'string' ? c.rawOverride : '',
      customTags: Array.isArray(c.customTags) ? c.customTags.filter((t) => t && t.inner) : [],
    }));
    m.globalAiPosition = Boolean(m.globalAiPosition);
    m.showCharOverview = m.migratedV520Clean ? Boolean(m.showCharOverview) : false;
    if (!m.migratedV520Clean) { m.v5CanvasOpen = false; m.migratedV520Clean = true; }
    if (!['pos', 'neg', 'chars', 'assets', 'config', 'canvas'].includes(m.studioPage)) m.studioPage = 'pos';
    if (!['eggs', 'outfits', 'tags', 'styles', 'myblocks'].includes(m.assetSubTab)) m.assetSubTab = 'eggs';
    if (m.activeScope !== 'global' && (!Number.isInteger(m.activeScope) || m.activeScope < 0 || m.activeScope >= m.chars.length)) {
      m.activeScope = 'global';
    }
    if (!['pos', 'neg'].includes(m.promptTab)) m.promptTab = 'pos';
    m.detachUc = Boolean(m.detachUc);
    m.v5CanvasOpen = Boolean(m.v5CanvasOpen);
    if (!['', 'chars', 'charstudio', 'eggs', 'outfits', 'tags', 'styles', 'myblocks', 'config', 'inspector'].includes(m.pickerTab)) {
      m.pickerTab = '';
    }
    if (typeof m.customExtraPrompt !== 'string') m.customExtraPrompt = '';
    if (typeof m.customNegative !== 'string') m.customNegative = '';
    if (typeof m.manualPromptOverride !== 'string') m.manualPromptOverride = '';
    if (!Array.isArray(m.selectedMoods)) m.selectedMoods = [];
    if (!Array.isArray(m.customTags)) m.customTags = [];
    if (!Array.isArray(m.blocks)) m.blocks = [];
    m.blocks = m.blocks.filter((b) => b && typeof b === 'object').map((b) => {
      const block = moyutaiCreateBlock(b);
      if (block.targetCharIdx >= m.chars.length) block.targetCharIdx = -2;
      return block;
    });

    // 平滑迁移旧版 v1 数据：若 blocks 为空但有旧 sceneCard / outfitSlot / compCard，自动转成积木块
    if (m.blocks.length === 0) {
      if (m.sceneCard && typeof m.sceneCard === 'object') {
        const mainStr = (Array.isArray(m.sceneCard.mainTokens) ? m.sceneCard.mainTokens : [])
          .filter((t) => t && t.enabled !== false && t.inner)
          .map((t) => moyutaiFormatTokenEn(t))
          .join(', ');
        const cGroups = (Array.isArray(m.sceneCard.charTokenGroups) ? m.sceneCard.charTokenGroups : [])
          .map((g) => (Array.isArray(g) ? g.filter((t) => t && t.enabled !== false && t.inner).map((t) => moyutaiFormatTokenEn(t)).join(', ') : ''));
        if (mainStr || cGroups.some(Boolean)) {
          m.blocks.push(moyutaiCreateBlock({
            kind: 'scene',
            title: m.sceneCard.title || '彩蛋场景',
            tagsText: mainStr,
            origTagsText: mainStr,
            charGroups: cGroups.length ? cGroups : null,
            origCharGroups: cGroups.length ? [...cGroups] : null,
            sourceMeta: {
              packId: m.sceneCard.packId || '',
              packName: m.sceneCard.packName || '',
              authors: m.sceneCard.authors || '',
              thumbUrl: m.sceneCard.thumbUrl || '',
              aspect: m.sceneCard.aspect || '',
            },
          }));
        }
      }
      if (m.outfitSlot && m.outfitSlot.tags) {
        m.blocks.push(moyutaiCreateBlock({
          kind: 'outfit',
          title: m.outfitSlot.name || '服装积木',
          tagsText: m.outfitSlot.tags,
          origTagsText: m.outfitSlot.tags,
          targetCharIdx: 0,
          sourceMeta: { source: m.outfitSlot.source || '服装档案库' },
        }));
      }
      if (m.compCard && m.compCard.tags) {
        m.blocks.push(moyutaiCreateBlock({
          kind: 'comp',
          title: m.compCard.title || '构图光影',
          tagsText: m.compCard.tags,
          origTagsText: m.compCard.tags,
          sourceMeta: { authors: m.compCard.authors || '' },
        }));
      }
    }

    m.sandbox = { ...moyutaiDefaultSandbox(), ...(m.sandbox && typeof m.sandbox === 'object' ? m.sandbox : {}) };
    if (!['follow', 'preset', 'custom'].includes(m.sandbox.mode)) m.sandbox.mode = 'follow';
    if (!['follow', 'novelai', 'comfyui', 'sd', 'runninghub'].includes(m.sandbox.targetBackend)) {
      m.sandbox.targetBackend = 'follow';
    }
    if (m.sceneCard && typeof m.sceneCard === 'object') {
      if (!Array.isArray(m.sceneCard.mainTokens)) m.sceneCard.mainTokens = [];
      if (!Array.isArray(m.sceneCard.charTokenGroups)) m.sceneCard.charTokenGroups = [];
      m.sceneCard.charTokenGroups = m.sceneCard.charTokenGroups.filter((g) => Array.isArray(g));
    } else {
      m.sceneCard = null;
    }
    return m;
  }

  // 把某块积木的英文提示词一键展开拆入正面/负面主框，并移除该积木防止重复
  function moyutaiUnpackBlockIntoPrompt(state, blockId) {
    if (!state || !Array.isArray(state.blocks)) return false;
    const idx = state.blocks.findIndex((b) => b && b.id === blockId);
    if (idx < 0) return false;
    const blk = state.blocks[idx];
    const weighted = moyutaiWrapBlockWeight(blk.tagsText || '', blk.weight, false);
    const dedupeJoin = (a, b) => {
      const parts = [a, b].filter(Boolean).join(', ').split(',').map((s) => s.trim()).filter(Boolean);
      const seen = new Set();
      const out = [];
      for (const p of parts) {
        const k = p.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(p);
      }
      return out.join(', ');
    };
    if (blk.kind === 'negative') {
      state.customNegative = dedupeJoin(String(state.customNegative || '').trim(), weighted);
    } else {
      const targetCi = Number.isInteger(blk.targetCharIdx) ? blk.targetCharIdx : -1;
      if (weighted) {
        if (targetCi >= 0 && Array.isArray(state.chars) && state.chars[targetCi]) {
          const tc = state.chars[targetCi];
          const curTc = (tc.rawOverride && tc.rawOverride.trim())
            ? tc.rawOverride.trim()
            : [tc.ctag, tc.appearance, tc.body, (tc.stripDefaultOutfit === false ? tc.defaultOutfit : '')].filter(Boolean).join(', ');
          tc.rawOverride = moyutaiDedupeCharPromptLine(dedupeJoin(curTc, weighted));
        } else {
          state.customExtraPrompt = dedupeJoin(String(state.customExtraPrompt || '').trim(), weighted);
        }
      }
      if (Array.isArray(blk.charGroups) && blk.charGroups.some((g) => g && g.trim())) {
        if (!Array.isArray(state.chars)) state.chars = [];
        blk.charGroups.forEach((g, gi) => {
          const gClean = String(g || '').trim();
          if (!gClean) return;
          const tIdx = (Array.isArray(blk.charGroupTargets) && Number.isInteger(blk.charGroupTargets[gi])) ? blk.charGroupTargets[gi] : gi;
          if (tIdx === -2) return;
          if (tIdx === -1) {
            state.customExtraPrompt = dedupeJoin(String(state.customExtraPrompt || '').trim(), moyutaiWrapBlockWeight(gClean, blk.weight, false));
            return;
          }
          while (state.chars.length <= tIdx) {
            const n = state.chars.length + 1;
            const isMale = /\b(?:boy|male|1boy|man|shota)\b/i.test(gClean) && !/\b(?:girl|female|woman)\b/i.test(gClean);
            const gender = isMale ? 'male' : 'female';
            state.chars.push({
              idx: -1, name: isMale ? `角色${n}(男)` : `角色${n}(女)`, work: '自定义角色',
              gender, ctag: '', appearance: '', body: '', defaultOutfit: '',
              stripDefaultOutfit: true, enabled: true, center: null, uc: '',
              rawOverride: isMale ? 'boy' : 'girl', customTags: [],
            });
          }
          const c = state.chars[tIdx];
          const curC = (c.rawOverride && c.rawOverride.trim())
            ? c.rawOverride.trim()
            : [c.ctag, c.appearance, c.body, (c.stripDefaultOutfit === false ? c.defaultOutfit : '')].filter(Boolean).join(', ');
          c.rawOverride = moyutaiDedupeCharPromptLine(dedupeJoin(curC, moyutaiWrapBlockWeight(gClean, blk.weight, false)));
        });
      }
    }
    state.blocks.splice(idx, 1);
    return true;
  }

  // ==================== v5.9.0 积木同作用域真实排位、克隆、批量开关与选区收块 ====================
  function moyutaiIsBlockInScope(blk, scope, curCharIdx = -1) {
    if (!blk || blk.kind === 'negative') return false;
    if (scope === 'char') {
      return Number.isInteger(curCharIdx) && curCharIdx >= 0 && blk.targetCharIdx === curCharIdx;
    }
    const t = Number.isInteger(blk.targetCharIdx) ? blk.targetCharIdx : -1;
    const hasCg = Array.isArray(blk.charGroups) && blk.charGroups.some((g) => String(g || '').trim());
    return t === -1 || hasCg;
  }

  function moyutaiGetScopeBlockIndices(blocks, scope = 'pos', curCharIdx = -1) {
    if (!Array.isArray(blocks)) return [];
    const out = [];
    for (let i = 0; i < blocks.length; i++) {
      if (moyutaiIsBlockInScope(blocks[i], scope, curCharIdx)) out.push(i);
    }
    return out;
  }

  function moyutaiMoveBlockInScope(blocks, blockId, mode, scope = 'auto', curCharIdx = -1, targetBlockId = '') {
    if (!Array.isArray(blocks) || !blockId) return false;
    const srcIdx = blocks.findIndex((b) => b && b.id === blockId);
    if (srcIdx < 0) return false;
    const srcBlk = blocks[srcIdx];
    let effScope = scope;
    let effChar = curCharIdx;
    if (effScope === 'auto') {
      if (Number.isInteger(srcBlk.targetCharIdx) && srcBlk.targetCharIdx >= 0) {
        effScope = 'char';
        effChar = srcBlk.targetCharIdx;
      } else {
        effScope = 'pos';
        effChar = -1;
      }
    }
    const slotIndices = moyutaiGetScopeBlockIndices(blocks, effScope, effChar);
    const pos = slotIndices.indexOf(srcIdx);
    if (pos < 0 || slotIndices.length < 2) return false;

    const orderedItems = slotIndices.map((idx) => blocks[idx]);
    let nextPos = pos;
    if (mode === 'up') nextPos = Math.max(0, pos - 1);
    else if (mode === 'down') nextPos = Math.min(orderedItems.length - 1, pos + 1);
    else if (mode === 'top') nextPos = 0;
    else if (mode === 'bottom') nextPos = orderedItems.length - 1;
    else if (mode === 'before' || mode === 'after') {
      const tPos = orderedItems.findIndex((b) => b && b.id === targetBlockId);
      if (tPos < 0 || tPos === pos) return false;
      const [moved] = orderedItems.splice(pos, 1);
      const insertAt = orderedItems.findIndex((b) => b && b.id === targetBlockId);
      orderedItems.splice(mode === 'after' ? insertAt + 1 : insertAt, 0, moved);
      for (let i = 0; i < slotIndices.length; i++) {
        blocks[slotIndices[i]] = orderedItems[i];
      }
      return true;
    }
    if (nextPos === pos) return false;
    const [moved] = orderedItems.splice(pos, 1);
    orderedItems.splice(nextPos, 0, moved);
    // 仅在当前作用域原本占用的全局槽位中回填，绝对不打乱其他作用域积木的相对顺序
    for (let i = 0; i < slotIndices.length; i++) {
      blocks[slotIndices[i]] = orderedItems[i];
    }
    return true;
  }

  function moyutaiCloneBlock(blocks, blockId, targetCharIdx = null) {
    if (!Array.isArray(blocks) || !blockId) return null;
    const idx = blocks.findIndex((b) => b && b.id === blockId);
    if (idx < 0) return null;
    const src = blocks[idx];
    const cloned = moyutaiCreateBlock({
      ...src,
      id: `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: `${String(src.title || '积木').replace(/\s*副本\d*$/, '')} 副本`.slice(0, 60),
      targetCharIdx: Number.isInteger(targetCharIdx) ? targetCharIdx : src.targetCharIdx,
      charGroups: Array.isArray(src.charGroups) ? [...src.charGroups] : null,
      origCharGroups: Array.isArray(src.origCharGroups) ? [...src.origCharGroups] : null,
      charGroupTargets: Array.isArray(src.charGroupTargets) ? [...src.charGroupTargets] : null,
      sourceMeta: src.sourceMeta ? { ...src.sourceMeta } : {},
      editingText: false,
    });
    blocks.splice(idx + 1, 0, cloned);
    return cloned;
  }

  function moyutaiToggleScopeBlocks(blocks, scope = 'pos', curCharIdx = -1) {
    const indices = moyutaiGetScopeBlockIndices(blocks, scope, curCharIdx);
    if (!indices.length) return { changed: false, enabled: true };
    const anyEnabled = indices.some((i) => blocks[i] && blocks[i].enabled !== false);
    const nextEnabled = !anyEnabled;
    for (const i of indices) {
      if (blocks[i]) blocks[i].enabled = nextEnabled;
    }
    return { changed: true, enabled: nextEnabled };
  }

  function moyutaiPackTextToBlock(state, { scope = 'pos', curCharIdx = -1, selStart = null, selEnd = null, title = '' } = {}) {
    if (!state || !Array.isArray(state.blocks)) return { ok: false, block: null };
    const isChar = scope === 'char' && Number.isInteger(curCharIdx) && curCharIdx >= 0 && Array.isArray(state.chars) && state.chars[curCharIdx];
    const srcText = isChar
      ? String(state.chars[curCharIdx].rawOverride || '')
      : String(state.editorMode === 'raw' ? (state.manualPromptOverride || '') : (state.customExtraPrompt || ''));
    const ext = promptEditExtractSelection(srcText, selStart, selEnd);
    if (!ext.ok || !ext.extracted) return { ok: false, block: null };

    if (isChar) {
      state.chars[curCharIdx].rawOverride = ext.nextSource;
    } else if (state.editorMode === 'raw') {
      state.manualPromptOverride = ext.nextSource;
    } else {
      state.customExtraPrompt = ext.nextSource;
    }
    const autoTitle = String(title || '').trim()
      || (isChar ? `角色${curCharIdx + 1}片段` : '正文片段');
    const nb = moyutaiCreateBlock({
      kind: 'custom',
      title: autoTitle.slice(0, 60),
      tagsText: ext.extracted,
      origTagsText: ext.extracted,
      targetCharIdx: isChar ? curCharIdx : -1,
    });
    state.blocks.push(nb);
    return { ok: true, block: nb, nextSource: ext.nextSource };
  }

  // 删除角色 K 的纯函数闭环：不销毁其积木，自动转入待归属(-2)并前移后续角色索引，彻底防止串台与丢数据
  function moyutaiRemoveCharAt(state, idx) {
    if (!state || !Array.isArray(state.chars) || !Number.isInteger(idx) || idx < 0 || idx >= state.chars.length) {
      return { orphanCount: 0, unboundSlotCount: 0, removedChar: null };
    }
    const [removedChar] = state.chars.splice(idx, 1);
    let orphanCount = 0;
    let unboundSlotCount = 0;
    if (Array.isArray(state.blocks)) {
      for (const blk of state.blocks) {
        if (!blk || typeof blk !== 'object') continue;
        if (Number.isInteger(blk.targetCharIdx) && blk.targetCharIdx >= 0) {
          if (blk.targetCharIdx === idx) {
            blk.targetCharIdx = -2;
            orphanCount += 1;
          } else if (blk.targetCharIdx > idx) {
            blk.targetCharIdx -= 1;
          }
        }
        if (Array.isArray(blk.charGroups) && blk.charGroups.length > 0) {
          if (!Array.isArray(blk.charGroupTargets)) {
            blk.charGroupTargets = blk.charGroups.map((_, gi) => gi);
          }
          for (let gi = 0; gi < blk.charGroupTargets.length; gi++) {
            const t = blk.charGroupTargets[gi];
            if (Number.isInteger(t) && t >= 0) {
              if (t === idx) {
                blk.charGroupTargets[gi] = -2;
                unboundSlotCount += 1;
              } else if (t > idx) {
                blk.charGroupTargets[gi] = t - 1;
              }
            }
          }
        }
      }
    }
    if (state.chars.length === 0) {
      state.activeScope = 'global';
      state.activeDragChar = 0;
    } else {
      if (Number.isInteger(state.activeScope)) {
        if (state.activeScope >= state.chars.length) state.activeScope = state.chars.length - 1;
        else if (state.activeScope > idx) state.activeScope -= 1;
      }
      if (Number.isInteger(state.activeDragChar)) {
        if (state.activeDragChar >= state.chars.length) state.activeDragChar = state.chars.length - 1;
        else if (state.activeDragChar > idx) state.activeDragChar -= 1;
      }
    }
    return { orphanCount, unboundSlotCount, removedChar };
  }

  // 正面清空二选一纯函数：'pos_only' 仅清正面文本 | 'all' 一键清场（保留负面词、画风预设/魔改与生图参数）
  function moyutaiClearScene(state, mode = 'pos_only') {
    if (!state || typeof state !== 'object') return false;
    state.customExtraPrompt = '';
    if (state.editorMode === 'raw' || mode === 'all') {
      state.manualPromptOverride = '';
    }
    if (mode === 'all') {
      state.blocks = Array.isArray(state.blocks) ? state.blocks.filter((b) => b && b.kind === 'negative') : [];
      state.chars = [];
      state.selectedMoods = [];
      state.customTags = [];
      state.sceneCard = null;
      state.outfitSlot = null;
      state.compCard = null;
      state.activeScope = 'global';
      state.activeDragChar = 0;
    }
    return true;
  }

  function moyutaiLoadInitialState() {
    try {
      const rawV2 = topWin.localStorage.getItem(MOYUTAI_CFG_KEY);
      if (rawV2) return moyutaiNormalizeState(JSON.parse(rawV2));
      const rawV1 = topWin.localStorage.getItem(MOYUTAI_LEGACY_CFG_KEY);
      if (rawV1) return moyutaiNormalizeState(JSON.parse(rawV1));
    } catch {}
    return moyutaiDefaultState();
  }

  function moyutaiStripRawForStorage(st) {
    return {
      ...st,
      chars: (Array.isArray(st.chars) ? st.chars : []).map((c) => {
        const copy = { ...c };
        delete copy._rawContent;
        return copy;
      }),
    };
  }

  // ==================== 我的魔改积木库 / 本地画风封面 / 本地参数方案（全存本地，绝不外传） ====================
  function moyutaiLoadMyBlocks() {
    try {
      const raw = topWin.localStorage.getItem(MOYUTAI_MY_BLOCKS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return [];
      return arr.filter((x) => x && typeof x === 'object' && x.tagsText != null);
    } catch {
      return [];
    }
  }

  function moyutaiSaveMyBlocks(list) {
    try {
      topWin.localStorage.setItem(MOYUTAI_MY_BLOCKS_KEY, JSON.stringify((list || []).slice(0, 120)));
    } catch {}
  }

  function moyutaiAddMyBlock(item) {
    const list = moyutaiLoadMyBlocks();
    const entry = {
      id: moyutaiGenBlockId('my'),
      kind: item.kind || 'custom',
      title: String(item.title || '我的魔改积木').trim().slice(0, 60),
      tagsText: String(item.tagsText || '').trim(),
      fixedPromptEnd: String(item.fixedPromptEnd || '').trim(),
      negativePrompt: String(item.negativePrompt || '').trim(),
      weight: Number(item.weight) || 1,
      charGroups: Array.isArray(item.charGroups) ? item.charGroups : null,
      savedAt: Date.now(),
    };
    list.unshift(entry);
    moyutaiSaveMyBlocks(list);
    return entry;
  }

  function moyutaiDeleteMyBlock(id) {
    const list = moyutaiLoadMyBlocks().filter((x) => x.id !== id);
    moyutaiSaveMyBlocks(list);
    return list;
  }

  function moyutaiLoadStyleCovers() {
    try {
      const raw = topWin.localStorage.getItem(MOYUTAI_STYLE_COVERS_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
    } catch {
      return {};
    }
  }

  function moyutaiSaveStyleCover(presetName, dataUrl) {
    if (!presetName || !dataUrl) return;
    try {
      const map = moyutaiLoadStyleCovers();
      map[String(presetName)] = String(dataUrl);
      // 最多保留 24 张本地封面缩略图，防 localStorage 配额溢出
      const keys = Object.keys(map);
      if (keys.length > 24) {
        for (const k of keys.slice(0, keys.length - 24)) delete map[k];
      }
      topWin.localStorage.setItem(MOYUTAI_STYLE_COVERS_KEY, JSON.stringify(map));
    } catch {}
  }

  function moyutaiDeleteStyleCover(presetName) {
    try {
      const map = moyutaiLoadStyleCovers();
      delete map[String(presetName)];
      topWin.localStorage.setItem(MOYUTAI_STYLE_COVERS_KEY, JSON.stringify(map));
    } catch {}
  }

  function moyutaiCompressImageToThumb(dataUrl, maxSide = 260) {
    return new Promise((resolve) => {
      try {
        const img = new topWin.Image();
        img.onload = () => {
          try {
            const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
            const w = Math.max(32, Math.round((img.width || maxSide) * scale));
            const h = Math.max(32, Math.round((img.height || maxSide) * scale));
            const cv = topDoc.createElement('canvas');
            cv.width = w;
            cv.height = h;
            const ctx = cv.getContext('2d');
            if (!ctx) { resolve(''); return; }
            ctx.drawImage(img, 0, 0, w, h);
            let out = '';
            try { out = cv.toDataURL('image/webp', 0.72); } catch {}
            if (!out || out.length < 40) out = cv.toDataURL('image/jpeg', 0.72);
            resolve(out);
          } catch {
            resolve('');
          }
        };
        img.onerror = () => resolve('');
        img.src = dataUrl;
      } catch {
        resolve('');
      }
    });
  }

  function moyutaiLoadLocalProfiles() {
    try {
      const raw = topWin.localStorage.getItem(MOYUTAI_PROFILES_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((x) => x && x.name && x.sandbox) : [];
    } catch {
      return [];
    }
  }

  function moyutaiSaveLocalProfile(name, sandbox) {
    const cleanName = String(name || '').trim().slice(0, 40);
    if (!cleanName) return [];
    const list = moyutaiLoadLocalProfiles().filter((x) => x.name !== cleanName);
    list.unshift({ name: cleanName, sandbox: JSON.parse(JSON.stringify(sandbox)), savedAt: Date.now() });
    try {
      topWin.localStorage.setItem(MOYUTAI_PROFILES_KEY, JSON.stringify(list.slice(0, 40)));
    } catch {}
    return list;
  }

  function moyutaiDeleteLocalProfile(name) {
    const list = moyutaiLoadLocalProfiles().filter((x) => x.name !== name);
    try {
      topWin.localStorage.setItem(MOYUTAI_PROFILES_KEY, JSON.stringify(list));
    } catch {}
    return list;
  }

  // ==================== 角色 / 服装文本解析（保持向后兼容） ====================
  function moyutaiParseCharPrompt(rawContent, rec, stripDefaultOutfit) {
    const text = String(rawContent || '').trim();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let ctag = '';
    let appearance = '';
    let body = '';
    let defaultOutfit = '';
    let gender = 'unknown';

    for (const line of lines) {
      let m = line.match(/角色的tag是\s*([^，。]+)/i);
      if (m && !ctag) ctag = m[1].trim();
      m = line.match(/角色的外貌tag是\s*([^。]+)/i);
      if (m) appearance = m[1].trim();
      m = line.match(/角色的身材tag是\s*([^。]+)/i);
      if (m) body = m[1].trim();
      m = line.match(/原作的服装tag是\s*([^。]+)/i);
      if (m) defaultOutfit = m[1].trim();
      if (/角色性别[:：]\s*女/.test(line)) gender = 'female';
      else if (/角色性别[:：]\s*男/.test(line)) gender = 'male';
      else if (/角色性别[:：]\s*(其他|未知|扶她|双性)/.test(line)) gender = 'other';
    }

    if (!ctag && !appearance) {
      const cleaned = text.replace(/[\u4e00-\u9fff]+[：:]/g, '').replace(/[。；]/g, ', ').trim();
      appearance = cleaned;
    }

    const parts = [];
    if (ctag) parts.push(ctag);
    if (appearance) parts.push(appearance);
    if (body) parts.push(body);
    if (!stripDefaultOutfit && defaultOutfit) parts.push(defaultOutfit);
    return {
      name: rec ? rec[0] : '',
      work: rec && rec[2] ? (rec[2][0] || '') : '',
      ctag,
      appearance,
      body,
      defaultOutfit,
      gender,
      prompt: parts.join(', ').replace(/,\s*,+/g, ', ').replace(/^,\s*|,\s*$/g, ''),
    };
  }

  function moyutaiParseOutfitPrompt(outfitRec) {
    if (!outfitRec) return '';
    if (typeof outfitRec === 'string') return outfitRec.trim();
    const raw = outfitRec[3] || outfitRec.tags || outfitRec.p || '';
    const source = String(raw).trim()
      ? String(raw).trim()
      : [outfitRec[8], outfitRec[9]].filter((x) => typeof x === 'string' && x.trim()).join(', ');
    const seen = new Set();
    const deduped = [];
    for (const part of source.split(/[,，\n]+/)) {
      const clean = part.trim();
      if (!clean) continue;
      const key = typeof tagZhNormKey === 'function' ? tagZhNormKey(clean) : clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(clean);
    }
    return deduped.join(', ');
  }

  // ==================== 标签格式化与 ComfyUI/SD 语法转换 ====================
  function moyutaiFormatTokenEn(tok) {
    if (!tok) return '';
    const inner = String(tok.inner || '').trim();
    if (!inner) return '';
    const w = Number(tok.weight);
    if (Number.isFinite(w) && Math.abs(w - 1) > 0.01) {
      const ws = String(Math.round(w * 100) / 100);
      return `${ws}::${inner}::`;
    }
    return inner;
  }

  function moyutaiWrapBlockWeight(text, weight, isComfyOrSd) {
    const clean = String(text || '').trim();
    if (!clean) return '';
    const w = Number(weight);
    if (!Number.isFinite(w) || Math.abs(w - 1) <= 0.01) return clean;
    const ws = String(Math.round(w * 100) / 100);
    if (isComfyOrSd) {
      return clean
        .split(/\s*,\s*/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (/^<lora:[^>]+>$/i.test(t) ? t : `(${t}:${ws})`))
        .join(', ');
    }
    return `${ws}::${clean}::`;
  }

  function moyutaiConvertPromptForComfyOrSd(rawPrompt) {
    let s = String(rawPrompt || '').trim();
    if (!s) return '';
    const loraKeep = [];
    s = s.replace(/<lora:[^>]+>/gi, (m) => {
      const key = `__FGLORA_${loraKeep.length}__`;
      loraKeep.push(m);
      return key;
    });
    const tokens = typeof tagZhSplitTokens === 'function'
      ? tagZhSplitTokens(s)
      : s.split(',').map((t) => ({ inner: t.trim(), weight: 1 }));
    const out = [];
    for (const tok of tokens) {
      let inner = String(tok.inner || '').trim();
      if (!inner) continue;
      inner = inner.replace(/^(target|source|mutual)#/i, '').trim();
      if (!inner) continue;
      if (/^__FGLORA_\d+__$/.test(inner)) {
        out.push(inner);
        continue;
      }
      inner = inner.replace(/(?<!\\)([()])/g, '\\$1');
      const w = Number(tok.weight);
      if (Number.isFinite(w) && Math.abs(w - 1) > 0.01) {
        const ws = String(Math.round(w * 100) / 100);
        out.push(`(${inner}:${ws})`);
      } else {
        out.push(inner);
      }
    }
    let res = out.join(', ');
    loraKeep.forEach((m, i) => {
      res = res.replace(`__FGLORA_${i}__`, m);
    });
    return res;
  }

  // ==================== 中英词典双向补全搜索（8,420 高频词库 + 87,346 全量词典） ====================
  function moyutaiSearchAutocomplete(query, limit = 18) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    const results = [];
    const seen = new Set();
    const isChinese = /[\u4e00-\u9fff]/.test(q);

    const normalizedQuery = tagZhNormKey(q);
    const addMatch = (en, zh, cat, bonus, srcCode = '') => {
      const key = tagZhNormKey(en);
      if (seen.has(key)) return;
      const value = isChinese ? zh.toLowerCase() : key;
      const score = value === normalizedQuery ? 100 : value.startsWith(normalizedQuery) ? 79 : value.includes(normalizedQuery) ? 50 : 0;
      if (!score) return;
      seen.add(key);
      results.push({ en, zh, cat, srcCode, score: score + bonus });
    };
    if (tagBankData) {
      for (const it of tagBankData.tags) {
        const en = it[0];
        const zh = it[1];
        const catIndex = it[2];
        const sc = it.length >= 6 && (it[5] === 'c' || it[5] === 'd') ? it[5] : '';
        addMatch(en, zh, tagBankData.categories[catIndex] || '', 16, sc);
      }
    }
    if (tagZhDict && results.length < limit * 2) {
      for (const [en, zh] of Object.entries(tagZhDict.d)) addMatch(en, String(zh || ''), '词典', 8, '');
      for (const [en, zh] of Object.entries(tagZhDict.a)) addMatch(en, String(zh || ''), '词典', 0, '');
    }

    results.sort((a, b) => b.score - a.score || a.en.length - b.en.length);
    return results.slice(0, limit);
  }

  // ==================== 智绘姬全配置深度探测（支持读取全部未激活后端、全部配置档位、全部画风预设） ====================
  function moyutaiDetectChatu8Raw() {
    try {
      let ctx = null;
      if (typeof getSTContext === 'function') ctx = getSTContext();
      if (!ctx && topWin && topWin.SillyTavern && typeof topWin.SillyTavern.getContext === 'function') {
        ctx = topWin.SillyTavern.getContext();
      }
      if (!ctx && typeof window !== 'undefined' && window.SillyTavern && typeof window.SillyTavern.getContext === 'function') {
        ctx = window.SillyTavern.getContext();
      }
      const ext = ctx && ctx.extensionSettings;
      if (!ext || typeof ext !== 'object') {
        return { available: false, conf: null, ctx: ctx || null };
      }
      let conf = null;
      for (const k of ['st-chatu8', 'chatu8', 'st_chatu8']) {
        if (ext[k] && typeof ext[k] === 'object') {
          conf = ext[k];
          break;
        }
      }
      if (!conf && typeof findChatu8Config === 'function') {
        const hit = findChatu8Config(ctx);
        if (hit && hit.conf) conf = hit.conf;
      }
      if (!conf) {
        for (const [k, v] of Object.entries(ext)) {
          if (/chatu8/i.test(k) && v && typeof v === 'object' && ('mode' in v || 'yushe' in v || 'worldBookConfig' in v)) {
            conf = v;
            break;
          }
        }
      }
      if (!conf) return { available: false, conf: null, ctx };
      return { available: true, conf, ctx };
    } catch {
      return { available: false, conf: null, ctx: null };
    }
  }

  function moyutaiInspectChatu8(injectedConf) {
    const raw = injectedConf ? { available: true, conf: injectedConf, ctx: null } : moyutaiDetectChatu8Raw();
    if (!raw.available || !raw.conf) {
      return {
        available: false,
        enabled: false,
        mode: '',
        activeMode: '',
        naiModel: '',
        isNaiV4Plus: false,
        isComfyOrSd: false,
        activeYusheId: '',
        yusheNames: [],
        yusheMap: {},
        comfyWorkers: [],
        backends: {},
        hiddenFlags: {},
        conf: null,
        ctx: null,
      };
    }
    const conf = raw.conf;
    const activeMode = String(conf.mode || '').toLowerCase();
    const yusheRaw = conf.yushe && typeof conf.yushe === 'object' ? conf.yushe : {};
    const yusheMap = {};
    for (const [k, v] of Object.entries(yusheRaw)) {
      if (k === '__fg_moyutai_tmp__') continue;
      if (!v || typeof v !== 'object') continue;
      yusheMap[k] = {
        fixedPrompt: String(v.fixedPrompt || v.fixedPrompt_front || v.positivePrompt || ''),
        fixedPrompt_end: String(v.fixedPrompt_end || v.fixedPromptEnd || ''),
        negativePrompt: String(v.negativePrompt || v.uc || ''),
      };
    }
    const yusheNames = Object.keys(yusheMap);

    const getYusheIdFor = (m) => {
      if (m === 'novelai') return String(conf.yusheid_novelai || '默认');
      if (m === 'comfyui') return String(conf.yusheid_comfyui || '默认');
      if (m === 'sd') return String(conf.yusheid_sd || '默认');
      if (m === 'runninghub') return String(conf.yusheid_runninghub || '默认');
      return String(conf.yusheid_novelai || conf.yusheid_comfyui || '默认');
    };

    const comfyWorkers = conf.workers && typeof conf.workers === 'object'
      ? Object.keys(conf.workers)
      : [];

    const readProfiles = (key) => {
      const p = conf[key];
      if (!p || typeof p !== 'object') return {};
      const out = {};
      for (const [pk, pv] of Object.entries(p)) {
        if (pv && typeof pv === 'object') out[pk] = { ...pv };
      }
      return out;
    };

    const naiModel = String(conf.novelaimode || '');
    const isNaiV4Plus = activeMode === 'novelai' && (/nai-diffusion-[45]/i.test(naiModel) || !naiModel);

    const backends = {
      novelai: {
        id: 'novelai',
        label: 'NovelAI',
        active: activeMode === 'novelai',
        ready: Boolean(String(conf.novelaiApi || '').trim() || String(conf.cloudQueueUrl || '').trim()),
        activeProfileId: String(conf.novelai_profile_id || '默认'),
        profiles: readProfiles('novelai_profiles'),
        yusheId: getYusheIdFor('novelai'),
        current: {
          naiModel: String(conf.novelaimode || 'nai-diffusion-5-full'),
          naiSteps: String(conf.novelai_steps ?? '28'),
          naiScale: String(conf.nai3Scale ?? '5'),
          naiCfgRescale: String(conf.cfg_rescale ?? '0'),
          naiSampler: String(conf.novelai_sampler || 'k_euler_ancestral'),
          naiSchedule: String(conf.novelai_v5_schedule || conf.Schedule || 'karras'),
          naiSeed: String(conf.novelai_seed ?? '-1'),
          naiUcp: String(conf.UCP_novelai ?? '0'),
          naiAqt: conf.AQT_novelai === true || conf.AQT_novelai === 'true' ? 'on' : 'off',
          naiAiUseCoords: conf.AI_use_coords === true || conf.AI_use_coords === 'true' ? 'true' : 'false',
          naiVariety: conf.nai3Variety === true || conf.nai3Variety === 'true' ? 'true' : 'false',
          naiDecrisp: conf.nai3Deceisp === true || conf.nai3Deceisp === 'true' ? 'true' : 'false',
          naiSm: conf.sm === true || conf.sm === 'true' ? 'true' : 'false',
          naiDyn: conf.dyn === true || conf.dyn === 'true' ? 'true' : 'false',
          naiV5Effort: String(conf.novelai_v5_effort ?? ''),
          naiFurry: conf.addFurryDataset === true || conf.addFurryDataset === 'true' ? 'true' : 'false',
          naiVibeTransfer: conf.nai3VibeTransfer === true || conf.nai3VibeTransfer === 'true' ? 'true' : 'false',
          naiCharRef: conf.nai3CharRef === true || conf.nai3CharRef === 'true' ? 'true' : 'false',
          naiPreciseCharRef: conf.nai5PreciseCharRef === true || conf.nai5PreciseCharRef === 'true' ? 'true' : 'false',
        },
      },
      comfyui: {
        id: 'comfyui',
        label: 'ComfyUI',
        active: activeMode === 'comfyui',
        ready: Boolean(String(conf.comfyuiUrl || '').trim()),
        activeProfileId: String(conf.comfyui_profile_id || '默认'),
        profiles: readProfiles('comfyui_profiles'),
        yusheId: getYusheIdFor('comfyui'),
        workers: comfyWorkers,
        current: {
          comfyUrl: String(conf.comfyuiUrl || ''),
          comfyModel: String(conf.MODEL_NAME || ''),
          comfyVae: String(conf.comfyui_vae || ''),
          comfyClip: String(conf.comfyuiCLIPName || ''),
          comfyWorkerId: String(conf.workerid || ''),
          comfySteps: String(conf.comfyui_steps ?? '20'),
          comfyCfg: String(conf.cfg_comfyui ?? '7'),
          comfySampler: String(conf.comfyuisamplerName || 'euler'),
          comfyScheduler: String(conf.comfyui_scheduler || 'normal'),
          comfySeed: String(conf.comfyui_seed ?? '-1'),
          comfyAqt: String(conf.AQT_comfyui || ''),
          comfyUcp: String(conf.UCP_comfyui || ''),
        },
      },
      sd: {
        id: 'sd',
        label: 'SD WebUI',
        active: activeMode === 'sd',
        ready: Boolean(String(conf.sdUrl || '').trim()),
        activeProfileId: '默认',
        profiles: {},
        yusheId: getYusheIdFor('sd'),
        current: {
          sdUrl: String(conf.sdUrl || ''),
        },
      },
      runninghub: {
        id: 'runninghub',
        label: 'RunningHub',
        active: activeMode === 'runninghub',
        ready: Boolean(String(conf.runninghub_apiKey || '').trim()),
        activeProfileId: String(conf.runninghub_profile_id || '默认'),
        profiles: readProfiles('runninghub_profiles'),
        yusheId: getYusheIdFor('runninghub'),
        current: {
          rhModel: String(conf.runninghub_model || ''),
          rhSteps: String(conf.runninghub_steps ?? '20'),
          rhCfg: String(conf.runninghub_cfg ?? '7'),
          rhSampler: String(conf.runninghub_sampler_name || 'euler'),
          rhScheduler: String(conf.runninghub_scheduler || 'normal'),
          rhSeed: String(conf.runninghub_seed ?? '-1'),
          rhAqt: String(conf.AQT_runninghub || ''),
          rhUcp: String(conf.UCP_runninghub || ''),
        },
      },
    };

    return {
      available: true,
      enabled: conf.scriptEnabled === true || conf.scriptEnabled === 'true',
      mode: activeMode,
      activeMode,
      naiModel,
      isNaiV4Plus,
      isComfyOrSd: activeMode === 'comfyui' || activeMode === 'sd' || activeMode === 'runninghub',
      activeYusheId: getYusheIdFor(activeMode),
      yusheNames,
      yusheMap,
      comfyWorkers,
      backends,
      hiddenFlags: {
        randomYushe: conf.randomYushe === true || conf.randomYushe === 'true',
        promptTriggersEnabled: conf.promptTriggersEnabled === true || conf.promptTriggersEnabled === 'true',
        aiAutonomousResolution: conf.aiAutonomousResolution === true || conf.aiAutonomousResolution === 'true',
        naiAqt: backends.novelai.current.naiAqt === 'on',
        naiUcp: backends.novelai.current.naiUcp,
        naiAiUseCoords: backends.novelai.current.naiAiUseCoords === 'true',
        comfyAqt: backends.comfyui.current.comfyAqt,
        comfyUcp: backends.comfyui.current.comfyUcp,
      },
      conf,
      ctx: raw.ctx,
    };
  }

  function moyutaiGetEffectiveBackend(state, chatu8Info) {
    const sb = state && state.sandbox ? state.sandbox : {};
    if (sb.targetBackend && sb.targetBackend !== 'follow') return sb.targetBackend;
    return (chatu8Info && chatu8Info.mode) || 'novelai';
  }

  // 把智绘姬某个已保存的 profile 档位快速导入到摸鱼台沙盒字段（绝不修改智绘姬原对象）
  function moyutaiImportChatu8ProfileIntoSandbox(sandbox, backendId, profileName, profileObj) {
    const sb = { ...moyutaiDefaultSandbox(), ...(sandbox || {}) };
    const p = profileObj && typeof profileObj === 'object' ? profileObj : {};
    sb.targetBackend = backendId || sb.targetBackend;
    sb.sourceProfile = `${backendId}:${profileName}`;
    if (backendId === 'novelai') {
      if (p.novelaimode != null) sb.naiModel = String(p.novelaimode);
      if (p.novelai_steps != null) sb.naiSteps = String(p.novelai_steps);
      if (p.nai3Scale != null) sb.naiScale = String(p.nai3Scale);
      if (p.cfg_rescale != null) sb.naiCfgRescale = String(p.cfg_rescale);
      if (p.novelai_sampler != null) sb.naiSampler = String(p.novelai_sampler);
      if (p.novelai_v5_schedule || p.Schedule) sb.naiSchedule = String(p.novelai_v5_schedule || p.Schedule);
      if (p.novelai_seed != null) sb.naiSeed = String(p.novelai_seed);
      if (p.UCP_novelai != null) sb.naiUcp = String(p.UCP_novelai);
      if (p.AQT_novelai != null) sb.naiAqt = (p.AQT_novelai === true || p.AQT_novelai === 'true') ? 'on' : 'off';
      if (p.AI_use_coords != null) sb.naiAiUseCoords = (p.AI_use_coords === true || p.AI_use_coords === 'true') ? 'true' : 'false';
      if (p.nai3Variety != null) sb.naiVariety = (p.nai3Variety === true || p.nai3Variety === 'true') ? 'true' : 'false';
      if (p.nai3Deceisp != null) sb.naiDecrisp = (p.nai3Deceisp === true || p.nai3Deceisp === 'true') ? 'true' : 'false';
      if (p.sm != null) sb.naiSm = (p.sm === true || p.sm === 'true') ? 'true' : 'false';
      if (p.dyn != null) sb.naiDyn = (p.dyn === true || p.dyn === 'true') ? 'true' : 'false';
      if (p.novelai_v5_effort != null) sb.naiV5Effort = String(p.novelai_v5_effort);
      if (p.addFurryDataset != null) sb.naiFurry = (p.addFurryDataset === true || p.addFurryDataset === 'true') ? 'true' : 'false';
      if (p.nai3VibeTransfer != null) sb.naiVibeTransfer = (p.nai3VibeTransfer === true || p.nai3VibeTransfer === 'true') ? 'true' : 'false';
      if (p.nai3CharRef != null) sb.naiCharRef = (p.nai3CharRef === true || p.nai3CharRef === 'true') ? 'true' : 'false';
      if (p.nai5PreciseCharRef != null) sb.naiPreciseCharRef = (p.nai5PreciseCharRef === true || p.nai5PreciseCharRef === 'true') ? 'true' : 'false';
    } else if (backendId === 'comfyui') {
      if (p.MODEL_NAME != null) sb.comfyModel = String(p.MODEL_NAME);
      if (p.comfyui_vae != null) sb.comfyVae = String(p.comfyui_vae);
      if (p.comfyuiCLIPName != null) sb.comfyClip = String(p.comfyuiCLIPName);
      if (p.workerid != null) sb.comfyWorkerId = String(p.workerid);
      if (p.comfyui_steps != null) sb.comfySteps = String(p.comfyui_steps);
      if (p.cfg_comfyui != null) sb.comfyCfg = String(p.cfg_comfyui);
      if (p.comfyuisamplerName != null) sb.comfySampler = String(p.comfyuisamplerName);
      if (p.comfyui_scheduler != null) sb.comfyScheduler = String(p.comfyui_scheduler);
      if (p.comfyui_seed != null) sb.comfySeed = String(p.comfyui_seed);
      if (p.AQT_comfyui != null) sb.comfyAqt = String(p.AQT_comfyui);
      if (p.UCP_comfyui != null) sb.comfyUcp = String(p.UCP_comfyui);
    } else if (backendId === 'runninghub') {
      if (p.runninghub_model != null) sb.rhModel = String(p.runninghub_model);
      if (p.runninghub_steps != null) sb.rhSteps = String(p.runninghub_steps);
      if (p.runninghub_cfg != null) sb.rhCfg = String(p.runninghub_cfg);
      if (p.runninghub_sampler_name != null) sb.rhSampler = String(p.runninghub_sampler_name);
      if (p.runninghub_scheduler != null) sb.rhScheduler = String(p.runninghub_scheduler);
      if (p.runninghub_seed != null) sb.rhSeed = String(p.runninghub_seed);
      if (p.AQT_runninghub != null) sb.rhAqt = String(p.AQT_runninghub);
      if (p.UCP_runninghub != null) sb.rhUcp = String(p.UCP_runninghub);
    }
    return sb;
  }

  // ==================== 跨引擎零污染沙盒（100% 原子恢复，绝不触碰 API Key，绝不污染原预设） ====================
  function moyutaiApplyChatu8SandboxOverrides(conf, sandbox, modeOverride, extraOpts) {
    if (!conf || typeof conf !== 'object' || !sandbox || typeof sandbox !== 'object') {
      return { applied: false, crossEngineSwitched: false, restore: () => {} };
    }
    const origMode = String(conf.mode || '').toLowerCase();
    const targetMode = String(
      modeOverride
      || (sandbox.targetBackend && sandbox.targetBackend !== 'follow' ? sandbox.targetBackend : '')
      || origMode
      || 'novelai'
    ).toLowerCase();

    const yusheIdKey = targetMode === 'novelai' ? 'yusheid_novelai'
      : targetMode === 'comfyui' ? 'yusheid_comfyui'
      : targetMode === 'sd' ? 'yusheid_sd'
      : targetMode === 'runninghub' ? 'yusheid_runninghub'
      : 'yusheid_novelai';

    const savedFields = new Map();
    const setField = (k, val) => {
      if (!savedFields.has(k)) {
        savedFields.set(k, { existed: Object.prototype.hasOwnProperty.call(conf, k), value: conf[k] });
      }
      conf[k] = val;
    };
    const setBoolLike = (k, flagStr) => {
      if (flagStr !== 'true' && flagStr !== 'false' && flagStr !== 'on' && flagStr !== 'off') return;
      const truthy = flagStr === 'true' || flagStr === 'on';
      const origIsBool = typeof conf[k] === 'boolean';
      setField(k, origIsBool ? truthy : (truthy ? 'true' : 'false'));
    };

    // 1. 跨引擎临时借用：当目标引擎与智绘姬当前活跃 mode 不同时，借用智绘姬内部 DOM 切换器挂载目标监听器
    let crossEngineSwitched = false;
    const switchModeDom = (extraOpts && typeof extraOpts.switchModeDom === 'function')
      ? extraOpts.switchModeDom
      : (newMode) => {
        try {
          const sel = topDoc.querySelector('#st-chatu8-settings #mode, #ch-settings-modal #mode');
          if (!sel) return false;
          sel.value = newMode;
          sel.dispatchEvent(new topWin.Event('change', { bubbles: true }));
          return true;
        } catch {
          return false;
        }
      };

    if (origMode && targetMode && targetMode !== origMode) {
      setField('mode', targetMode);
      crossEngineSwitched = Boolean(switchModeDom(targetMode));
    }

    // 2. 画风预设隔离（绝不改动原预设内容；custom 模式只写隔离临时键 __fg_moyutai_tmp__）
    let tmpYusheCreated = false;
    let savedTmpYushe = null;
    const TMP_KEY = '__fg_moyutai_tmp__';

    if (sandbox.mode === 'preset' && sandbox.presetId) {
      if (conf.yushe && Object.prototype.hasOwnProperty.call(conf.yushe, sandbox.presetId)) {
        setField(yusheIdKey, sandbox.presetId);
        if (Object.prototype.hasOwnProperty.call(conf, 'randomYushe')) {
          setField('randomYushe', typeof conf.randomYushe === 'boolean' ? false : 'false');
        }
      }
    } else if (sandbox.mode === 'custom') {
      if (!conf.yushe || typeof conf.yushe !== 'object') {
        setField('yushe', {});
      }
      if (Object.prototype.hasOwnProperty.call(conf.yushe, TMP_KEY)) {
        savedTmpYushe = conf.yushe[TMP_KEY];
      }
      conf.yushe[TMP_KEY] = {
        fixedPrompt: String(sandbox.fixedPrompt || ''),
        fixedPrompt_end: String(sandbox.fixedPromptEnd || ''),
        negativePrompt: String(sandbox.negativePrompt || ''),
      };
      tmpYusheCreated = true;
      setField(yusheIdKey, TMP_KEY);
      if (Object.prototype.hasOwnProperty.call(conf, 'randomYushe')) {
        setField('randomYushe', typeof conf.randomYushe === 'boolean' ? false : 'false');
      }
    }

    // 3. 临时屏蔽可能干扰出图的触发词
    if (sandbox.disablePromptTriggers && Object.prototype.hasOwnProperty.call(conf, 'promptTriggersEnabled')) {
      setBoolLike('promptTriggersEnabled', 'false');
    }

    // 4. 分引擎全参数覆写（绝不触碰 novelaiApi / comfyuiUrl / sdUrl / runninghub_apiKey）
    if (targetMode === 'novelai') {
      if (sandbox.naiModel) setField('novelaimode', String(sandbox.naiModel));
      if (sandbox.naiSteps !== '' && sandbox.naiSteps != null) setField('novelai_steps', String(sandbox.naiSteps));
      if (sandbox.naiScale !== '' && sandbox.naiScale != null) setField('nai3Scale', String(sandbox.naiScale));
      if (sandbox.naiCfgRescale !== '' && sandbox.naiCfgRescale != null) setField('cfg_rescale', String(sandbox.naiCfgRescale));
      if (sandbox.naiSampler) setField('novelai_sampler', String(sandbox.naiSampler));
      if (sandbox.naiSchedule) {
        setField('Schedule', String(sandbox.naiSchedule));
        setField('novelai_v5_schedule', String(sandbox.naiSchedule));
      }
      if (sandbox.naiSeed !== '' && sandbox.naiSeed != null) setField('novelai_seed', String(sandbox.naiSeed));
      if (sandbox.naiUcp !== '' && sandbox.naiUcp != null) setField('UCP_novelai', String(sandbox.naiUcp));
      if (sandbox.naiV5Effort !== '' && sandbox.naiV5Effort != null) setField('novelai_v5_effort', String(sandbox.naiV5Effort));
      setBoolLike('AQT_novelai', sandbox.naiAqt);
      setBoolLike('AI_use_coords', sandbox.naiAiUseCoords);
      setBoolLike('nai3Variety', sandbox.naiVariety);
      setBoolLike('nai3Deceisp', sandbox.naiDecrisp);
      setBoolLike('sm', sandbox.naiSm);
      setBoolLike('dyn', sandbox.naiDyn);
      setBoolLike('addFurryDataset', sandbox.naiFurry);
      setBoolLike('nai3VibeTransfer', sandbox.naiVibeTransfer);
      setBoolLike('nai3CharRef', sandbox.naiCharRef);
      setBoolLike('nai5PreciseCharRef', sandbox.naiPreciseCharRef);
    } else if (targetMode === 'comfyui') {
      if (sandbox.comfySteps !== '' && sandbox.comfySteps != null) setField('comfyui_steps', String(sandbox.comfySteps));
      if (sandbox.comfyCfg !== '' && sandbox.comfyCfg != null) setField('cfg_comfyui', String(sandbox.comfyCfg));
      if (sandbox.comfySampler) setField('comfyuisamplerName', String(sandbox.comfySampler));
      if (sandbox.comfyScheduler) setField('comfyui_scheduler', String(sandbox.comfyScheduler));
      if (sandbox.comfySeed !== '' && sandbox.comfySeed != null) setField('comfyui_seed', String(sandbox.comfySeed));
      if (sandbox.comfyModel) setField('MODEL_NAME', String(sandbox.comfyModel));
      if (sandbox.comfyVae) setField('comfyui_vae', String(sandbox.comfyVae));
      if (sandbox.comfyClip) setField('comfyuiCLIPName', String(sandbox.comfyClip));
      if (sandbox.comfyWorkerId && conf.workers && Object.prototype.hasOwnProperty.call(conf.workers, sandbox.comfyWorkerId)) {
        setField('workerid', String(sandbox.comfyWorkerId));
        setField('worker', conf.workers[sandbox.comfyWorkerId]);
      }
      if (sandbox.comfyAqt !== null && sandbox.comfyAqt !== undefined) {
        setField('AQT_comfyui', String(sandbox.comfyAqt));
      }
      if (sandbox.comfyUcp !== null && sandbox.comfyUcp !== undefined) {
        setField('UCP_comfyui', String(sandbox.comfyUcp));
      }
    } else if (targetMode === 'runninghub') {
      if (sandbox.rhSteps !== '' && sandbox.rhSteps != null) setField('runninghub_steps', String(sandbox.rhSteps));
      if (sandbox.rhCfg !== '' && sandbox.rhCfg != null) setField('runninghub_cfg', String(sandbox.rhCfg));
      if (sandbox.rhSampler) setField('runninghub_sampler_name', String(sandbox.rhSampler));
      if (sandbox.rhScheduler) setField('runninghub_scheduler', String(sandbox.rhScheduler));
      if (sandbox.rhSeed !== '' && sandbox.rhSeed != null) setField('runninghub_seed', String(sandbox.rhSeed));
      if (sandbox.rhModel) setField('runninghub_model', String(sandbox.rhModel));
      if (sandbox.rhAqt !== null && sandbox.rhAqt !== undefined) setField('AQT_runninghub', String(sandbox.rhAqt));
      if (sandbox.rhUcp !== null && sandbox.rhUcp !== undefined) setField('UCP_runninghub', String(sandbox.rhUcp));
    }


    // 5. 临时画幅分辨率覆写（仅用户主动选择了具体尺寸时生效，出图后 100% 原子恢复）
    const aspectSpec = extraOpts && extraOpts.aspect ? extraOpts.aspect : null;
    if (aspectSpec && Number(aspectSpec.w) > 0 && Number(aspectSpec.h) > 0) {
      const wStr = String(aspectSpec.w);
      const hStr = String(aspectSpec.h);
      const setDim = (wk, hk) => {
        if (Object.prototype.hasOwnProperty.call(conf, wk)) setField(wk, typeof conf[wk] === 'number' ? Number(aspectSpec.w) : wStr);
        if (Object.prototype.hasOwnProperty.call(conf, hk)) setField(hk, typeof conf[hk] === 'number' ? Number(aspectSpec.h) : hStr);
      };
      setDim('width', 'height');
      setDim('novelai_width', 'novelai_height');
      setDim('nai3Width', 'nai3Height');
      setDim('comfyui_width', 'comfyui_height');
      setDim('sd_cwidth', 'sd_cheight');
      setDim('sd_width', 'sd_height');
      setDim('runninghub_width', 'runninghub_height');
      if (Object.prototype.hasOwnProperty.call(conf, 'aiAutonomousResolution')) {
        setBoolLike('aiAutonomousResolution', 'false');
      }
    }

    const applied = savedFields.size > 0 || tmpYusheCreated;
    if (applied) {
      if (typeof moyutaiRuntime !== 'undefined' && moyutaiRuntime) {
        moyutaiRuntime.sandboxBorrowed = true;
      }
      try {
        const ss = typeof getSafeSessionStorage === 'function' ? getSafeSessionStorage() : null;
        if (ss) {
          const snapFields = [];
          for (const [fk, fSnap] of savedFields.entries()) {
            snapFields.push([fk, { existed: Boolean(fSnap.existed), value: fSnap.value }]);
          }
          ss.setItem(MOYUTAI_CRASH_GUARD_KEY, JSON.stringify({
            ts: Date.now(),
            origMode,
            crossEngineSwitched,
            fields: snapFields,
            tmpKey: TMP_KEY,
            tmpYusheCreated,
            hadTmpYushe: savedTmpYushe !== null,
            savedTmpYushe,
          }));
        }
      } catch {}
    }

    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      try {
        if (tmpYusheCreated && conf.yushe && typeof conf.yushe === 'object') {
          if (savedTmpYushe !== null) conf.yushe[TMP_KEY] = savedTmpYushe;
          else delete conf.yushe[TMP_KEY];
        }
        for (const [k, snap] of savedFields.entries()) {
          if (snap.existed) conf[k] = snap.value;
          else delete conf[k];
        }
        if (crossEngineSwitched && origMode) {
          switchModeDom(origMode);
          conf.mode = origMode;
        }
      } catch {}
      try {
        const ss = typeof getSafeSessionStorage === 'function' ? getSafeSessionStorage() : null;
        if (ss) ss.removeItem(MOYUTAI_CRASH_GUARD_KEY);
      } catch {}
      if (typeof moyutaiRuntime !== 'undefined' && moyutaiRuntime) {
        moyutaiRuntime.sandboxBorrowed = false;
        if (moyutaiRuntime.deferredSaveSettings) {
          moyutaiRuntime.deferredSaveSettings = false;
          try {
            const stCtx = typeof getSTContext === 'function' ? getSTContext() : null;
            if (stCtx && typeof stCtx.saveSettingsDebounced === 'function') stCtx.saveSettingsDebounced();
            else if (typeof builtin !== 'undefined' && typeof builtin.saveSettings === 'function') builtin.saveSettings();
          } catch {}
        }
      }
    };

    return { applied, targetMode, crossEngineSwitched, restore };
  }

  function moyutaiRecoverCrashGuard(ctxOverride) {
    const ss = typeof getSafeSessionStorage === 'function' ? getSafeSessionStorage() : null;
    if (!ss) return { recovered: false };
    let raw = null;
    try { raw = ss.getItem(MOYUTAI_CRASH_GUARD_KEY); } catch {}
    if (!raw) return { recovered: false };
    try {
      const guard = JSON.parse(raw);
      const ctx = ctxOverride || (typeof getSTContext === 'function' ? getSTContext() : null);
      const found = typeof findChatu8Config === 'function' ? findChatu8Config(ctx) : null;
      const ext = ctx && ctx.extensionSettings ? ctx.extensionSettings : null;
      const conf = (found && found.conf)
        || (ext && (ext['st-chatu8'] || ext['chatu8'] || ext['st_chatu8']))
        || null;
      if (!conf || typeof conf !== 'object') return { recovered: false };
      const tmpKey = (guard && guard.tmpKey) || '__fg_moyutai_tmp__';
      if (conf.yushe && typeof conf.yushe === 'object') {
        if (guard && guard.hadTmpYushe) conf.yushe[tmpKey] = guard.savedTmpYushe;
        else delete conf.yushe[tmpKey];
      }
      if (guard && Array.isArray(guard.fields)) {
        for (const pair of guard.fields) {
          if (!Array.isArray(pair) || typeof pair[0] !== 'string') continue;
          const [k, snap] = pair;
          if (snap && snap.existed) conf[k] = snap.value;
          else delete conf[k];
        }
      }
      if (guard && guard.crossEngineSwitched && guard.origMode) {
        conf.mode = guard.origMode;
      }
      try { ss.removeItem(MOYUTAI_CRASH_GUARD_KEY); } catch {}
      if (typeof moyutaiRuntime !== 'undefined' && moyutaiRuntime) {
        moyutaiRuntime.sandboxBorrowed = false;
        moyutaiRuntime.deferredSaveSettings = false;
      }
      try {
        if (ctx && typeof ctx.saveSettingsDebounced === 'function') ctx.saveSettingsDebounced();
        else if (typeof builtin !== 'undefined' && typeof builtin.saveSettings === 'function') builtin.saveSettings();
      } catch {}
      return { recovered: true };
    } catch {
      try { ss.removeItem(MOYUTAI_CRASH_GUARD_KEY); } catch {}
      return { recovered: false };
    }
  }

  // ==================== 获取当前生效的画风串（前置 / 后置 / 默认负面 + AQT/UCP 说明） ====================
  function moyutaiResolveEffectiveStyle(state, chatu8Info) {
    const sb = state && state.sandbox ? state.sandbox : {};
    const effBackend = moyutaiGetEffectiveBackend(state, chatu8Info);
    const yMap = (chatu8Info && chatu8Info.yusheMap) || {};
    const backendObj = chatu8Info && chatu8Info.backends ? chatu8Info.backends[effBackend] : null;
    const defaultYusheId = (backendObj && backendObj.yusheId) || (chatu8Info && chatu8Info.activeYusheId) || '默认';

    let sourceLabel = '未连接智绘姬';
    let presetName = '';
    let fixedPrompt = '';
    let fixedPromptEnd = '';
    let negativePrompt = '';

    if (sb.mode === 'custom') {
      sourceLabel = '摸鱼台沙盒自定义画风（不影响智绘姬）';
      presetName = sb.presetId ? `${sb.presetId} · 已魔改` : '自定义画风';
      fixedPrompt = String(sb.fixedPrompt || '').trim();
      fixedPromptEnd = String(sb.fixedPromptEnd || '').trim();
      negativePrompt = String(sb.negativePrompt || '').trim();
    } else if (sb.mode === 'preset' && sb.presetId && yMap[sb.presetId]) {
      sourceLabel = `借用智绘姬画风「${sb.presetId}」`;
      presetName = sb.presetId;
      fixedPrompt = yMap[sb.presetId].fixedPrompt;
      fixedPromptEnd = yMap[sb.presetId].fixedPrompt_end;
      negativePrompt = yMap[sb.presetId].negativePrompt;
    } else if (chatu8Info && chatu8Info.available) {
      const rawConf = chatu8Info.conf || {};
      const y = yMap[defaultYusheId] || yMap[chatu8Info.activeYusheId] || null;
      sourceLabel = `跟随智绘姬「${defaultYusheId}」`;
      presetName = defaultYusheId;
      fixedPrompt = (y && y.fixedPrompt) || String(rawConf.fixedPrompt || rawConf.fixedPrompt_front || '');
      fixedPromptEnd = (y && y.fixedPrompt_end) || String(rawConf.fixedPrompt_end || rawConf.fixedPromptEnd || '');
      negativePrompt = (y && y.negativePrompt) || String(rawConf.negativePrompt || '');
    }

    // 计算生效的 AQT / UCP 附加词说明
    let autoQualityNote = '';
    let autoNegativeText = '';
    if (effBackend === 'novelai') {
      const aqtOn = sb.naiAqt === 'on'
        ? true
        : sb.naiAqt === 'off'
          ? false
          : Boolean(backendObj && backendObj.current && backendObj.current.naiAqt === 'on');
      if (aqtOn) autoQualityNote = 'NAI 官网自动质量词 (AQT: 已开启)';
      const ucpVal = sb.naiUcp !== '' && sb.naiUcp != null
        ? String(sb.naiUcp)
        : (backendObj && backendObj.current ? String(backendObj.current.naiUcp ?? '0') : '0');
      if (ucpVal !== '3') {
        autoNegativeText = `NAI 预设负面 UCP=${MOYUTAI_NAI_UCP_LABELS[ucpVal] || ucpVal}`;
      }
    } else if (effBackend === 'comfyui') {
      const aqt = sb.comfyAqt !== null && sb.comfyAqt !== undefined
        ? String(sb.comfyAqt).trim()
        : String((backendObj && backendObj.current && backendObj.current.comfyAqt) || '').trim();
      const ucp = sb.comfyUcp !== null && sb.comfyUcp !== undefined
        ? String(sb.comfyUcp).trim()
        : String((backendObj && backendObj.current && backendObj.current.comfyUcp) || '').trim();
      if (aqt) autoQualityNote = aqt;
      if (ucp) autoNegativeText = ucp;
    } else if (effBackend === 'runninghub') {
      const aqt = sb.rhAqt !== null && sb.rhAqt !== undefined
        ? String(sb.rhAqt).trim()
        : String((backendObj && backendObj.current && backendObj.current.rhAqt) || '').trim();
      const ucp = sb.rhUcp !== null && sb.rhUcp !== undefined
        ? String(sb.rhUcp).trim()
        : String((backendObj && backendObj.current && backendObj.current.rhUcp) || '').trim();
      if (aqt) autoQualityNote = aqt;
      if (ucp) autoNegativeText = ucp;
    }

    return {
      effBackend,
      sourceLabel,
      presetName,
      fixedPrompt,
      fixedPromptEnd,
      negativePrompt,
      autoQualityNote,
      autoNegativeText,
    };
  }

  // ==================== 核心组装器（完全兼容旧版单测 + 扩展支持 W.O.F 积木块 & 发包透视镜） ====================
  function moyutaiAssemblePrompt(state, chatu8Info) {
    const st = state || {};
    const maxChars = moyutaiGetMaxChars(st, chatu8Info);
    const effBackend = moyutaiGetEffectiveBackend(st, chatu8Info);
    const isNaiBackend = effBackend === 'novelai';
    const isComfyOrSd = effBackend === 'comfyui' || effBackend === 'sd' || effBackend === 'runninghub'
      || Boolean(chatu8Info && chatu8Info.isComfyOrSd && !(st.sandbox && st.sandbox.targetBackend === 'novelai'));
    const naiModelStr = (st.sandbox && st.sandbox.naiModel)
      || (chatu8Info && chatu8Info.backends && chatu8Info.backends.novelai && chatu8Info.backends.novelai.current.naiModel)
      || (chatu8Info && chatu8Info.naiModel)
      || 'nai-diffusion-5-full';
    const isNaiV4Plus = isNaiBackend && (
      (chatu8Info && typeof chatu8Info.isNaiV4Plus === 'boolean' && !(st.sandbox && st.sandbox.targetBackend === 'novelai') && !(st.sandbox && st.sandbox.naiModel))
        ? chatu8Info.isNaiV4Plus
        : (/nai-diffusion-[45]/i.test(naiModelStr) || !naiModelStr)
    );

    const blocks = Array.isArray(st.blocks) ? st.blocks : [];
    const negParts = [];
    for (const blk of blocks) {
      if (!blk || blk.enabled === false) continue;
      const negative = blk.kind === 'negative' ? blk.tagsText : blk.sourceMeta?.negative;
      if (negative) negParts.push(moyutaiWrapBlockWeight(negative, blk.weight, false));
    }
    const userNegative = String(st.customNegative || '').trim().replace(/[,，]+\s*$/, '').trim();
    if (userNegative) negParts.push(userNegative);
    const rawUserNegative = negParts.join(', ');
    const negOut = isComfyOrSd ? moyutaiConvertPromptForComfyOrSd(rawUserNegative) : rawUserNegative;

    // 手动纯文本覆盖模式
    if (st.editorMode === 'raw' && st.manualPromptOverride && String(st.manualPromptOverride).trim()) {
      const rawTxt = String(st.manualPromptOverride).trim();
      const outTxt = isComfyOrSd ? moyutaiConvertPromptForComfyOrSd(rawTxt) : rawTxt;
      return {
        prompt: outTxt,
        negative: negOut,
        mode: isComfyOrSd ? 'comfy_sd' : 'manual',
        sceneMain: outTxt,
        charLines: [],
        charLimit: { maxChars, sendCharCount: 0, overLimit: false },
        effBackend,
      };
    }
    if (st.manualPromptOverride && String(st.manualPromptOverride).trim() && st.editorMode !== 'blocks') {
      const rawTxt = String(st.manualPromptOverride).trim();
      const outTxt = isComfyOrSd ? moyutaiConvertPromptForComfyOrSd(rawTxt) : rawTxt;
      return { prompt: outTxt, negative: negOut, mode: isComfyOrSd ? 'comfy_sd' : 'manual', sceneMain: outTxt, charLines: [], charLimit: { maxChars, sendCharCount: 0, overLimit: false }, effBackend };
    }

    const allChars = Array.isArray(st.chars) ? st.chars : [];
    const chars = allChars.filter((c) => c && c.enabled !== false);
    // 原始槽位 -> 启用后压缩下标映射：素材按原始槽位分配，关闭槽专属内容跳过，启用角色仍连续编号 1..n
    const enabledIndexBySlot = new Map();
    const charSlots = [];
    allChars.forEach((c, slot) => {
      if (c && c.enabled !== false) {
        enabledIndexBySlot.set(slot, enabledIndexBySlot.size);
        charSlots.push(slot);
      }
    });
    const scene = st.sceneCard;
    const useComfySyntax = st.useNaiDivideRoles === 'comfy_sd'
      || (st.useNaiDivideRoles === 'auto' && isComfyOrSd);
    const wantDivide = !useComfySyntax && (
      st.useNaiDivideRoles === 'on'
      || (st.useNaiDivideRoles === 'auto' && isNaiV4Plus)
    );

    // 1. 统计性别计数标签
    let fCnt = 0; let mCnt = 0; let oCnt = 0;
    for (const c of chars) {
      if (c.gender === 'female') fCnt++;
      else if (c.gender === 'male') mCnt++;
      else oCnt++;
    }
    const countTags = [];
    if (fCnt === 1) countTags.push('1girl');
    else if (fCnt > 1) countTags.push(`${fCnt}girls`);
    if (mCnt === 1) countTags.push('1boy');
    else if (mCnt > 1) countTags.push(`${mCnt}boys`);
    if (oCnt === 1 && fCnt === 0 && mCnt === 0) countTags.push('1other');
    if (chars.length === 1) countTags.push('solo');

    // 2. 全局场景主干（先聚合启用的 W.O.F 积木块，同时无缝兼容旧版 sceneCard/compCard/customTags）
    const mainParts = [];
    if (countTags.length) mainParts.push(countTags.join(', '));

    // 收集挂载到指定角色的积木块与场景分角色组
    const charExtraFromBlocks = chars.map(() => []);
    const orphanCharTags = [];

    if (blocks.length > 0) {
      for (const blk of blocks) {
        if (!blk || blk.enabled === false || blk.kind === 'negative') continue;
        const txt = String(blk.tagsText || '').trim();
        if (txt) {
          const weighted = moyutaiWrapBlockWeight(txt, blk.weight, false);
          const targetSlot = Number.isInteger(blk.targetCharIdx) ? blk.targetCharIdx : -1;
          if (targetSlot === -1) {
            mainParts.push(weighted); // -1 = 全局画面
          } else if (targetSlot >= 0 && targetSlot < allChars.length) {
            const mapped = enabledIndexBySlot.get(targetSlot);
            if (mapped !== undefined) charExtraFromBlocks[mapped].push(weighted);
            // 该槽已关闭：跳过，既不套给他人也不注入全局，重新开启后自动恢复
          }
          // 其余情况（detached -2 / 超出角色总数的旧数字索引）：
          // 保留可重绑素材，但既不悄悄套给别人、也不注入全局，等待用户重绑
        }
        if (Array.isArray(blk.charGroups)) {
          blk.charGroups.forEach((grpTxt, gi) => {
            const gClean = String(grpTxt || '').trim();
            if (!gClean) return;
            const weighted = moyutaiWrapBlockWeight(gClean, blk.weight, false);
            const targetCi = (Array.isArray(blk.charGroupTargets) && Number.isInteger(blk.charGroupTargets[gi])) ? blk.charGroupTargets[gi] : gi;
            if (targetCi === -2) return; // 用户手动关闭此分槽
            if (targetCi === -1) {
              mainParts.push(weighted);
              return;
            }
            if (targetCi >= 0 && targetCi < allChars.length) {
              const mapped = enabledIndexBySlot.get(targetCi);
              if (mapped !== undefined) charExtraFromBlocks[mapped].push(weighted);
            } else {
              orphanCharTags.push(weighted);
            }
          });
        }
      }
    } else if (scene && Array.isArray(scene.mainTokens)) {
      const enabledMain = scene.mainTokens.filter((t) => t.enabled !== false).map(moyutaiFormatTokenEn).filter(Boolean);
      if (enabledMain.length) mainParts.push(enabledMain.join(', '));
    }

    if (st.selectedMoods && st.selectedMoods.length) {
      const moodMap = new Map(MOYUTAI_QUICK_MOODS.map((m) => [m.id, m.en]));
      for (const id of st.selectedMoods) {
        if (moodMap.has(id)) mainParts.push(moodMap.get(id));
      }
    }
    if (blocks.length === 0 && st.compCard && st.compCard.tags) mainParts.push(st.compCard.tags);
    if (Array.isArray(st.customTags) && st.customTags.length) {
      const ct = st.customTags.filter((t) => t && t.enabled !== false && t.inner).map(moyutaiFormatTokenEn).filter(Boolean);
      if (ct.length) mainParts.push(ct.join(', '));
    }
    if (st.customExtraPrompt && st.customExtraPrompt.trim()) mainParts.push(st.customExtraPrompt.trim());

    // 3. 每个角色的完整词条
    const charLines = [];
    const charDetails = [];
    const legacyCharGroups = (blocks.length === 0 && scene && Array.isArray(scene.charTokenGroups))
      ? scene.charTokenGroups
      : [];

    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      const parts = [];
      if (c.rawOverride && c.rawOverride.trim()) {
        parts.push(c.rawOverride.trim());
      } else {
        if (c.gender === 'female') parts.push('girl');
        else if (c.gender === 'male') parts.push('boy');
        const parsed = c._rawContent
          ? moyutaiParseCharPrompt(c._rawContent, [c.name, [], [c.work]], c.stripDefaultOutfit !== false)
          : { prompt: [c.ctag, c.appearance, c.body, (c.stripDefaultOutfit === false ? c.defaultOutfit : '')].filter(Boolean).join(', ') };
        if (parsed.prompt) parts.push(parsed.prompt);
      }

      // 旧版 outfitSlot 兼容（仅当 blocks 为空时）
      if (blocks.length === 0 && charSlots[i] === 0 && st.outfitSlot && st.outfitSlot.tags) {
        parts.push(st.outfitSlot.tags);
      }

      // 挂到该角色的积木块 + 场景分组
      if (charExtraFromBlocks[i] && charExtraFromBlocks[i].length) {
        parts.push(charExtraFromBlocks[i].join(', '));
      }

      if (Array.isArray(c.customTags) && c.customTags.length) {
        const cct = c.customTags.filter((t) => t && t.enabled !== false && t.inner).map(moyutaiFormatTokenEn).filter(Boolean);
        if (cct.length) parts.push(cct.join(', '));
      }

      if (legacyCharGroups[charSlots[i]] && legacyCharGroups[charSlots[i]].length) {
        const gTokens = legacyCharGroups[charSlots[i]].filter((t) => t.enabled !== false).map(moyutaiFormatTokenEn).filter(Boolean);
        if (gTokens.length) parts.push(gTokens.join(', '));
      }

      const lineBody = moyutaiDedupeCharPromptLine(parts.join(', '));
      const center = (!st.globalAiPosition && Array.isArray(c.center) && c.center.length === 2) ? c.center : null;
      const uc = String(c.uc || '').trim();
      if (lineBody) {
        const sendIndex = charLines.length + 1;
        const detail = { idx: sendIndex, name: c.name || `角色${i + 1}`, body: lineBody, center, uc };
        charLines.push(detail);
        charDetails.push(detail);
      }
    }

    // 防止孤立角色槽位：真正多余的角色分组（组数多于角色槽总数）合并回主场景兜底；
    // 已关闭角色专属分组按槽跳过（不注入全局），重新开启后恢复
    if (legacyCharGroups.length > allChars.length) {
      for (let i = allChars.length; i < legacyCharGroups.length; i++) {
        const gTokens = (legacyCharGroups[i] || []).filter((t) => t.enabled !== false).map(moyutaiFormatTokenEn).filter(Boolean);
        if (gTokens.length) orphanCharTags.push(gTokens.join(', '));
      }
    }
    if (orphanCharTags.length) mainParts.push(orphanCharTags.join(', '));

    const sceneMain = mainParts.join(', ').replace(/,\s*,+/g, ', ').replace(/^,\s*|,\s*$/g, '');
    const sendCharCount = charLines.length;
    const charLimit = { maxChars, sendCharCount, overLimit: isNaiBackend && wantDivide && sendCharCount > maxChars };

    if (wantDivide && charLines.length >= 1) {
      const outLines = [];
      outLines.push(`Scene Composition: ${sceneMain || 'solo'};`);
      for (const cl of charLines) {
        const coordSuffix = cl.center ? ` | centers: [${Number(cl.center[0]).toFixed(2)}, ${Number(cl.center[1]).toFixed(2)}]` : '';
        outLines.push(`Character ${cl.idx} Prompt: ${cl.body}${coordSuffix};`);
        if (cl.uc) outLines.push(`Character ${cl.idx} UC: ${cl.uc};`);
      }
      return {
        prompt: outLines.join('\n'),
        negative: negOut,
        mode: 'nai_divide',
        sceneMain,
        charLines: charDetails,
        charLimit,
        effBackend,
      };
    }

    // 扁平拼接模式 / ComfyUI·SD 模式
    const flatParts = [];
    if (sceneMain) flatParts.push(sceneMain);
    for (const cl of charLines) {
      if (cl.body) flatParts.push(cl.body);
    }
    let flatPrompt = flatParts.join(', ').replace(/,\s*,+/g, ', ').replace(/^,\s*|,\s*$/g, '');
    if (useComfySyntax) {
      flatPrompt = moyutaiConvertPromptForComfyOrSd(flatPrompt);
    }
    return {
      prompt: flatPrompt,
      negative: negOut,
      mode: useComfySyntax ? 'comfy_sd' : 'flat',
      sceneMain: useComfySyntax ? moyutaiConvertPromptForComfyOrSd(sceneMain) : sceneMain,
      charLines: charDetails,
      charLimit,
      effBackend,
    };
  }

  // ==================== 实时发包透视镜（同时算出：加画风串前 vs 加画风串后 + 完整来源分段） ====================
  function moyutaiBuildInspectorPayload(state, chatu8Info) {
    const assembled = moyutaiAssemblePrompt(state, chatu8Info);
    const style = moyutaiResolveEffectiveStyle(state, chatu8Info);
    const isComfyOrSd = assembled.mode === 'comfy_sd';

    const styleFront = style.fixedPrompt;
    const styleEnd = style.fixedPromptEnd;
    const styleNeg = style.negativePrompt;

    // 拼接“加画风串后”的实际发送全景预览（与智绘姬真实拼接逻辑一致：fixedPrompt + prompt + fixedPrompt_end）
    let fullFinalPrompt = '';
    if (assembled.mode === 'nai_divide') {
      const mergedScene = [styleFront, assembled.sceneMain, styleEnd].filter(Boolean).join(', ');
      const lines = [`Scene Composition: ${mergedScene || 'solo'};`];
      for (const cl of assembled.charLines) {
        const coordSuffix = cl.center ? ` | centers: [${Number(cl.center[0]).toFixed(2)}, ${Number(cl.center[1]).toFixed(2)}]` : '';
        lines.push(`Character ${cl.idx} Prompt: ${cl.body}${coordSuffix};`);
        if (cl.uc) lines.push(`Character ${cl.idx} UC: ${cl.uc};`);
      }
      fullFinalPrompt = lines.join('\n');
    } else {
      fullFinalPrompt = [styleFront, assembled.prompt, styleEnd].filter(Boolean).join(', ');
    }

    const negParts = [];
    if (styleNeg) negParts.push(styleNeg);
    if (isComfyOrSd && style.autoNegativeText) negParts.push(style.autoNegativeText);
    if (assembled.negative) negParts.push(assembled.negative);
    const fullFinalNegative = negParts.join(', ');

    return {
      ...assembled,
      style,
      rawBlocksPrompt: assembled.prompt,
      fullFinalPrompt,
      rawUserNegative: assembled.negative,
      fullFinalNegative,
      segments: {
        styleFront,
        sceneMain: assembled.sceneMain,
        charLines: assembled.charLines,
        styleEnd,
        autoQualityNote: style.autoQualityNote,
        styleNeg,
        autoNegativeText: style.autoNegativeText,
        userNegative: assembled.negative,
      },
    };
  }

  function moyutaiInsertTokenIntoBlock(blk, rawTok, opts = {}) {
    if (!blk || typeof blk !== 'object') {
      return { ok: false, reason: '未找到目标积木' };
    }
    const pos = opts.pos === 'start' ? 'start' : 'end';
    const rawCg = opts.cgIdx !== undefined ? opts.cgIdx : null;
    const cgIdx = Number.isInteger(rawCg) && rawCg >= 0 ? rawCg : null;
    const isSlot = cgIdx !== null && Array.isArray(blk.charGroups) && cgIdx < blk.charGroups.length;
    const cur = isSlot ? String(blk.charGroups[cgIdx] || '') : String(blk.tagsText || '');
    const res = promptEditInsertAtSectionEdge(
      cur,
      { bodyStart: 0, bodyEnd: cur.length, safeEnd: cur.length },
      rawTok,
      pos,
    );
    if (!res || !res.ok) return res || { ok: false, reason: '插入失败' };
    if (isSlot) {
      blk.charGroups[cgIdx] = res.nextText;
    } else {
      blk.tagsText = res.nextText;
    }
    const masterChanged = String(blk.tagsText || '') !== String(blk.origTagsText || '');
    const cgChanged = Array.isArray(blk.charGroups)
      ? (Array.isArray(blk.origCharGroups)
        ? blk.charGroups.some((g, idx) => String(g || '') !== String(blk.origCharGroups[idx] || ''))
        : isSlot)
      : false;
    blk.isModified = Boolean(masterChanged || cgChanged);
    return { ...res, isSlot, cgIdx: isSlot ? cgIdx : -1 };
  }
