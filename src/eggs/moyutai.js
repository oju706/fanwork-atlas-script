  // ==================== 🐟 摸鱼台：零门槛积木生图工作台 + NAI分角色/画布定位 + 直连智绘姬免LLM出图 (eggs/moyutai.js) ====================
  const MOYUTAI_CFG_KEY = 'st_fanwork_moyutai_state_v1';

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

  const MOYUTAI_ASPECTS = [
    { id: 'auto', label: '随卡自动', w: null, h: null },
    { id: 'portrait', label: '竖图 832×1216', w: 832, h: 1216 },
    { id: 'landscape', label: '横图 1216×832', w: 1216, h: 832 },
    { id: 'square', label: '方图 1024×1024', w: 1024, h: 1024 },
  ];

  const MOYUTAI_WEIGHT_STEPS = [1, 1.2, 1.4, 0.8];
  const MOYUTAI_GRID_COLS = [0.1, 0.3, 0.5, 0.7, 0.9];
  const MOYUTAI_GRID_ROWS = [0.1, 0.3, 0.5, 0.7, 0.9];

  function moyutaiDefaultState() {
    return {
      chars: [], // [{ idx, name, work, gender, ctag, appearance, body, defaultOutfit, stripDefaultOutfit: true, center: null | [x,y], uc: '', customTags: [{inner,weight,enabled}] }]
      sceneCard: null, // { id, packId, packName, title, authors, pathName, thumbUrl, aspect, mode, mainTokens:[...], charTokenGroups:[[...]] }
      sceneSourceFilter: 'korean', // 'all' | 'korean' | 'suozhang' | 'mengshen'
      sceneNsfwMode: 'all', // 'all' | 'safe' | 'nsfw'
      outfitSlot: null, // { name, tags, source }
      customTags: [], // [{ inner, weight, enabled }] picked from ffdkj Danbooru tag bank (global)
      selectedMoods: [], // ids from MOYUTAI_QUICK_MOODS
      compCard: null, // { title, tags, authors } from composition_style
      customExtraPrompt: '',
      customNegative: '',
      manualPromptOverride: '',
      useNaiDivideRoles: 'auto', // 'auto' | 'on' | 'off' | 'comfy_sd'
      aspectId: 'auto',
      showAdvanced: false,
      blurResult: false,
      sandbox: {
        mode: 'follow', // 'follow' | 'preset' | 'custom'
        presetId: '', // selected existing preset name from chatu8.yushe
        fixedPrompt: '',
        fixedPromptEnd: '',
        negativePrompt: '',
        // NAI overrides (empty string = follow chatu8)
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
        // ComfyUI overrides (empty string = follow chatu8; comfyAqt/comfyUcp use null = follow)
        comfySteps: '',
        comfyCfg: '',
        comfySampler: '',
        comfyScheduler: '',
        comfySeed: '',
        comfyModel: '',
        comfyWorkerId: '',
        comfyAqt: null,
        comfyUcp: null,
      },
      showSandbox: false,
    };
  }

  function moyutaiNormalizeState(rawObj) {
    const d = moyutaiDefaultState();
    if (!rawObj || typeof rawObj !== 'object') return d;
    const m = { ...d, ...rawObj };
    if (!Array.isArray(m.chars)) m.chars = [];
    m.chars = m.chars.filter((c) => c && typeof c === 'object').slice(0, 3).map((c) => ({
      ...c,
      stripDefaultOutfit: c.stripDefaultOutfit !== false,
      center: (Array.isArray(c.center) && c.center.length === 2 && Number.isFinite(Number(c.center[0])) && Number.isFinite(Number(c.center[1])))
        ? [Number(c.center[0]), Number(c.center[1])]
        : null,
      uc: typeof c.uc === 'string' ? c.uc : '',
      customTags: Array.isArray(c.customTags) ? c.customTags.filter((t) => t && t.inner) : [],
    }));
    if (!Array.isArray(m.selectedMoods)) m.selectedMoods = [];
    if (!Array.isArray(m.customTags)) m.customTags = [];
    m.sandbox = { ...d.sandbox, ...(m.sandbox && typeof m.sandbox === 'object' ? m.sandbox : {}) };
    if (!['follow', 'preset', 'custom'].includes(m.sandbox.mode)) m.sandbox.mode = 'follow';
    if (m.sceneCard && typeof m.sceneCard === 'object') {
      if (!Array.isArray(m.sceneCard.mainTokens)) m.sceneCard.mainTokens = [];
      if (!Array.isArray(m.sceneCard.charTokenGroups)) m.sceneCard.charTokenGroups = [];
      m.sceneCard.charTokenGroups = m.sceneCard.charTokenGroups.filter((g) => Array.isArray(g));
    } else {
      m.sceneCard = null;
    }
    return m;
  }

  let moyutaiState = (() => {
    try {
      const raw = topWin.localStorage.getItem(MOYUTAI_CFG_KEY);
      if (raw) return moyutaiNormalizeState(JSON.parse(raw));
    } catch {}
    return moyutaiDefaultState();
  })();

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

  function moyutaiSaveState() {
    try {
      topWin.localStorage.setItem(MOYUTAI_CFG_KEY, JSON.stringify(moyutaiStripRawForStorage(moyutaiState)));
    } catch {}
  }

  // Runtime-only state (not persisted)
  let moyutaiGenerating = false;
  let moyutaiGenStatus = '';
  let moyutaiActiveReqId = '';
  let moyutaiActiveCleanup = null;
  let moyutaiCurrentImage = null;
  let moyutaiHistory = [];
  let moyutaiLightboxOpen = false;
  let moyutaiCharQuery = '';
  let moyutaiOutfitQuery = '';
  let moyutaiTagBankQuery = '';
  let moyutaiTagBankCat = 0; // default: 动作/姿势
  let moyutaiTagBankTarget = 'global'; // 'global' | 'char_0' | 'char_1' | 'char_2'
  let moyutaiOpenGridCharIdx = -1;
  let moyutaiPickerOpen = false;
  let moyutaiPickerQuery = '';
  let moyutaiPickerPage = 1;
  let moyutaiPickerItems = [];
  let moyutaiSyncingCloud = false;
  let moyutaiStatusBanner = '';
  let moyutaiUnsubTagZh = null;
  let moyutaiUnsubTagBank = null;
  let moyutaiCharSearchTimer = null;
  let moyutaiOutfitSearchTimer = null;
  let moyutaiTagBankSearchTimer = null;
  let moyutaiPickerSearchTimer = null;
  let moyutaiHydratedChars = false;

  function cleanupMoyutai() {
    try { if (typeof moyutaiUnsubTagZh === 'function') { moyutaiUnsubTagZh(); moyutaiUnsubTagZh = null; } } catch {}
    try { if (typeof moyutaiUnsubTagBank === 'function') { moyutaiUnsubTagBank(); moyutaiUnsubTagBank = null; } } catch {}
    try { if (typeof moyutaiActiveCleanup === 'function') { moyutaiActiveCleanup(); moyutaiActiveCleanup = null; } } catch {}
    clearTimeout(moyutaiCharSearchTimer);
    clearTimeout(moyutaiOutfitSearchTimer);
    clearTimeout(moyutaiTagBankSearchTimer);
    clearTimeout(moyutaiPickerSearchTimer);
  }

  async function moyutaiHydrateCharContents(charsArr) {
    const list = Array.isArray(charsArr) ? charsArr : [];
    const needIdxs = list
      .filter((c) => c && typeof c.idx === 'number' && c.idx >= 0 && !c._rawContent)
      .map((c) => c.idx);
    if (!needIdxs.length || typeof fetchCharContentsByIndices !== 'function') return false;
    try {
      const cmap = await fetchCharContentsByIndices(needIdxs);
      let changed = false;
      for (const c of list) {
        if (c && typeof c.idx === 'number' && !c._rawContent && cmap.has(c.idx)) {
          c._rawContent = cmap.get(c.idx);
          changed = true;
        }
      }
      return changed;
    } catch { return false; }
  }

  async function moyutaiCopyTextSafe(text) {
    const str = String(text || '');
    try {
      if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(str);
        return true;
      }
    } catch {}
    try {
      const ta = topDoc.createElement('textarea');
      ta.value = str;
      ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
      topDoc.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = topDoc.execCommand && topDoc.execCommand('copy');
      ta.remove();
      return Boolean(ok);
    } catch { return false; }
  }

  // ---- Pure Helpers (exported for unit tests) ----
  function moyutaiParseCharPrompt(content, rec, stripDefaultOutfit = true) {
    const text = String(content || '').trim();
    const recArr = Array.isArray(rec) ? rec : [];
    const flags = Number(recArr[4]) || 0;
    const gBits = flags & 3;
    let gender = gBits === 2 ? 'male' : (gBits === 3 ? 'other' : 'female');
    const gm = text.match(/角色性别[:：]\s*(男|女|其他|非人)/);
    if (gm) {
      if (gm[1] === '男') gender = 'male';
      else if (gm[1] === '女') gender = 'female';
      else gender = 'other';
    }

    const cleanField = (m) => (m && m[1] ? m[1].replace(/[。；;]+$/g, '').trim() : '');
    let ctag = cleanField(text.match(/角色的?tag是([^，,\n。]+)/));
    if (!ctag && typeof recArr[6] === 'string' && recArr[6].trim()) ctag = recArr[6].trim();
    const appearance = cleanField(text.match(/角色的外貌tag是([^\n。]+)/));
    const body = cleanField(text.match(/角色的身材tag是([^\n。]+)/));
    const defaultOutfit = cleanField(text.match(/原作的服装tag是([^\n。]+)/));

    const parts = [];
    if (ctag) parts.push(ctag);
    if (appearance) parts.push(appearance);
    if (body) parts.push(body);
    if (!stripDefaultOutfit && defaultOutfit) parts.push(defaultOutfit);

    if (!parts.length && text) {
      const asciiTags = text.replace(/[\u4e00-\u9fff：:。！？（）()]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (asciiTags) parts.push(asciiTags);
    }

    return {
      gender,
      ctag,
      appearance,
      body,
      defaultOutfit,
      prompt: parts.filter(Boolean).join(', '),
    };
  }

  function moyutaiParseOutfitPrompt(content) {
    const text = String(content || '').trim();
    if (!text) return '';
    const m = text.match(/(?:服装|服饰|穿搭)(?:的)?tag(?:是|为)[:：]?\s*([^\n。]+)/i);
    if (m && m[1]) return m[1].replace(/[。；;]+$/g, '').trim();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const l of lines) {
      if (/[a-z]{3,}/i.test(l) && !/^(?:名称|作品|分类|来源)[:：]/.test(l)) {
        return l.replace(/^[^a-zA-Z0-9{[\-]*[:：]\s*/, '').replace(/[。；;]+$/g, '').trim();
      }
    }
    return '';
  }

  function moyutaiBuildCountTags(chars) {
    if (!Array.isArray(chars) || !chars.length) return [];
    let girls = 0, boys = 0, others = 0;
    for (const c of chars) {
      if (c.gender === 'male') boys++;
      else if (c.gender === 'other') others++;
      else girls++;
    }
    const tags = [];
    if (girls === 1) tags.push('1girl');
    else if (girls > 1) tags.push(`${girls}girls`);
    if (boys === 1) tags.push('1boy');
    else if (boys > 1) tags.push(`${boys}boys`);
    if (others === 1) tags.push('1other');
    else if (others > 1) tags.push(`${others}others`);
    if (chars.length === 1) tags.push('solo');
    return tags;
  }

  function moyutaiSerializeTokenList(tokList) {
    if (!Array.isArray(tokList)) return '';
    const out = [];
    for (const t of tokList) {
      if (!t || t.enabled === false) continue;
      const inner = String(t.inner || t.raw || '').trim();
      if (!inner) continue;
      const w = Number(t.weight);
      if (Number.isFinite(w) && Math.abs(w - 1) > 0.01) {
        out.push(`${w}::${inner}::`);
      } else {
        out.push(inner);
      }
    }
    return out.join(', ');
  }

  function moyutaiDetectChatu8Backend() {
    try {
      const ctx = getSTContext();
      const found = findChatu8Config(ctx);
      if (!found || !found.conf) return { available: false, mode: '', isNaiV4Plus: false, isComfyOrSd: false, model: '', aiUseCoords: true, conf: null };
      const conf = found.conf;
      const mode = String(conf.mode || '').toLowerCase();
      const naiModel = String(conf.novelaimode || '').toLowerCase();
      const isNaiV4Plus = mode === 'novelai' && (naiModel.includes('nai-diffusion-4') || naiModel.includes('nai-diffusion-5'));
      const isComfyOrSd = mode === 'comfyui' || mode === 'sd';
      const aiUseCoords = conf.AI_use_coords === true || conf.AI_use_coords === 'true';
      return { available: true, mode: mode || 'unknown', isNaiV4Plus, isComfyOrSd, model: mode === 'comfyui' ? String(conf.MODEL_NAME || '') : naiModel, aiUseCoords, conf };
    } catch {
      return { available: false, mode: '', isNaiV4Plus: false, isComfyOrSd: false, model: '', aiUseCoords: true, conf: null };
    }
  }

  // 只读读取智绘姬的画风预设列表与当前生图参数（绝不触碰 API Key，绝不改动原配置）
  function moyutaiReadChatu8Snapshot() {
    const b = moyutaiDetectChatu8Backend();
    if (!b.available || !b.conf) return null;
    const c = b.conf;
    const yushe = (c.yushe && typeof c.yushe === 'object') ? c.yushe : {};
    const presetNames = Object.keys(yushe).filter((k) => k && k !== '__fg_moyutai_tmp__');
    const activePresetKey = b.mode === 'comfyui' ? 'yusheid_comfyui'
      : (b.mode === 'sd' ? 'yusheid_sd' : (b.mode === 'runninghub' ? 'yusheid_runninghub' : 'yusheid_novelai'));
    const activePresetId = String(c[activePresetKey] || presetNames[0] || '默认');
    const activePreset = (yushe[activePresetId] && typeof yushe[activePresetId] === 'object') ? yushe[activePresetId] : {};
    return {
      mode: b.mode,
      activePresetKey,
      activePresetId,
      presetNames,
      fixedPrompt: String(activePreset.fixedPrompt || ''),
      fixedPromptEnd: String(activePreset.fixedPrompt_end || ''),
      negativePrompt: String(activePreset.negativePrompt || ''),
      naiModel: String(c.novelaimode || ''),
      naiSteps: String(c.novelai_steps ?? ''),
      naiScale: String(c.nai3Scale ?? ''),
      naiCfgRescale: String(c.cfg_rescale ?? ''),
      naiSampler: String(c.novelai_sampler || ''),
      naiSchedule: String(String(c.novelaimode || '').includes('nai-diffusion-5') ? (c.novelai_v5_schedule || '') : (c.Schedule || '')),
      naiSeed: String(c.novelai_seed ?? ''),
      naiUcp: String(c.UCP_novelai || ''),
      naiAqt: String(c.AQT_novelai || '').trim() ? 'on' : 'off',
      naiAiUseCoords: b.aiUseCoords ? 'true' : 'false',
      comfySteps: String(c.comfyui_steps ?? ''),
      comfyCfg: String(c.cfg_comfyui ?? ''),
      comfySampler: String(c.comfyuisamplerName || ''),
      comfyScheduler: String(c.comfyui_scheduler || ''),
      comfySeed: String(c.comfyui_seed ?? ''),
      comfyModel: String(c.MODEL_NAME || ''),
      comfyWorkerId: String(c.workerid ?? ''),
      comfyAqt: String(c.AQT_comfyui || ''),
      comfyUcp: String(c.UCP_comfyui || ''),
    };
  }

  // 摸鱼台无污染内存事务覆写：仅在单次摸鱼台生图期间生效，绝不调用 saveSettingsDebounced，任何结束出口 100% 还原
  function moyutaiApplyChatu8SandboxOverrides(conf, sandbox, modeStr) {
    if (!conf || typeof conf !== 'object' || !sandbox || sandbox.mode === 'follow') {
      return { applied: false, restore: () => {} };
    }
    const mode = String(modeStr || conf.mode || '').toLowerCase();
    const backups = [];
    const setTemp = (key, val) => {
      backups.push({ key, existed: Object.prototype.hasOwnProperty.call(conf, key), value: conf[key] });
      conf[key] = val;
    };
    let createdTmpYushe = false;
    let prevTmpYushe = undefined;
    let hadTmpYushe = false;

    const yusheKey = mode === 'comfyui' ? 'yusheid_comfyui'
      : (mode === 'sd' ? 'yusheid_sd' : (mode === 'runninghub' ? 'yusheid_runninghub' : 'yusheid_novelai'));

    if (sandbox.mode === 'preset' && sandbox.presetId && conf.yushe && Object.prototype.hasOwnProperty.call(conf.yushe, sandbox.presetId)) {
      setTemp(yusheKey, sandbox.presetId);
      setTemp('randomYushe', false);
    } else if (sandbox.mode === 'custom') {
      if (!conf.yushe || typeof conf.yushe !== 'object') setTemp('yushe', {});
      hadTmpYushe = Object.prototype.hasOwnProperty.call(conf.yushe, '__fg_moyutai_tmp__');
      prevTmpYushe = conf.yushe['__fg_moyutai_tmp__'];
      conf.yushe['__fg_moyutai_tmp__'] = {
        fixedPrompt: String(sandbox.fixedPrompt || ''),
        fixedPrompt_end: String(sandbox.fixedPromptEnd || ''),
        negativePrompt: String(sandbox.negativePrompt || ''),
      };
      createdTmpYushe = true;
      setTemp(yusheKey, '__fg_moyutai_tmp__');
      setTemp('randomYushe', false);

      // NAI 参数覆写（空值表示沿用智绘姬原值）
      if (mode === 'novelai' || !mode) {
        if (sandbox.naiModel) setTemp('novelaimode', sandbox.naiModel);
        if (sandbox.naiSteps !== '') setTemp('novelai_steps', sandbox.naiSteps);
        if (sandbox.naiScale !== '') setTemp('nai3Scale', sandbox.naiScale);
        if (sandbox.naiCfgRescale !== '') setTemp('cfg_rescale', sandbox.naiCfgRescale);
        if (sandbox.naiSampler) setTemp('novelai_sampler', sandbox.naiSampler);
        if (sandbox.naiSchedule) {
          const effModel = String(sandbox.naiModel || conf.novelaimode || '');
          if (effModel.includes('nai-diffusion-5')) setTemp('novelai_v5_schedule', sandbox.naiSchedule);
          else setTemp('Schedule', sandbox.naiSchedule);
        }
        if (sandbox.naiSeed !== '') setTemp('novelai_seed', sandbox.naiSeed);
        if (sandbox.naiUcp) setTemp('UCP_novelai', sandbox.naiUcp);
        if (sandbox.naiAqt === 'off') setTemp('AQT_novelai', '');
        else if (sandbox.naiAqt === 'on' && !conf.AQT_novelai) setTemp('AQT_novelai', 'best quality, amazing quality, very aesthetic, absurdres');
        if (sandbox.naiAiUseCoords === 'false') setTemp('AI_use_coords', false);
        else if (sandbox.naiAiUseCoords === 'true') setTemp('AI_use_coords', true);
      }
      // ComfyUI 参数覆写（空值表示沿用智绘姬原值；comfyAqt/comfyUcp 非 null 即覆盖，支持置空清空）
      if (mode === 'comfyui') {
        if (sandbox.comfySteps !== '') setTemp('comfyui_steps', sandbox.comfySteps);
        if (sandbox.comfyCfg !== '') setTemp('cfg_comfyui', sandbox.comfyCfg);
        if (sandbox.comfySampler) setTemp('comfyuisamplerName', sandbox.comfySampler);
        if (sandbox.comfyScheduler) setTemp('comfyui_scheduler', sandbox.comfyScheduler);
        if (sandbox.comfySeed !== '') setTemp('comfyui_seed', sandbox.comfySeed);
        if (sandbox.comfyModel) setTemp('MODEL_NAME', sandbox.comfyModel);
        if (sandbox.comfyWorkerId !== '') setTemp('workerid', sandbox.comfyWorkerId);
        if (typeof sandbox.comfyAqt === 'string') setTemp('AQT_comfyui', sandbox.comfyAqt);
        if (typeof sandbox.comfyUcp === 'string') setTemp('UCP_comfyui', sandbox.comfyUcp);
      }
    }

    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      for (let i = backups.length - 1; i >= 0; i--) {
        const b = backups[i];
        try {
          if (b.existed) conf[b.key] = b.value;
          else delete conf[b.key];
        } catch {}
      }
      if (createdTmpYushe && conf.yushe && typeof conf.yushe === 'object') {
        try {
          if (hadTmpYushe) conf.yushe['__fg_moyutai_tmp__'] = prevTmpYushe;
          else delete conf.yushe['__fg_moyutai_tmp__'];
        } catch {}
      }
    };
    return { applied: backups.length > 0 || createdTmpYushe, restore };
  }

  // 把 NAI 权重语法（1.2::a, b:: / {a} / [a]）及互动前缀（target#/source#/mutual#）转换为 ComfyUI / SD 原生语法
  function moyutaiConvertPromptForComfyOrSd(promptStr) {
    const s = String(promptStr || '').trim();
    if (!s) return '';
    // 保留 <lora:...> / <wlr:...> 原样不受括号处理干扰
    const tokens = tagZhSplitTokens(s);
    const out = [];
    for (const tk of tokens) {
      let inner = String(tk.inner || '').trim();
      if (!inner) continue;
      // 剥离 NAI v4.5/v5 专属互动前缀 target# / source# / mutual#
      inner = inner.replace(/^(?:target|source|mutual)#/i, '').trim();
      if (!inner) continue;
      // <lora:...> 原样透传
      if (/^<(?:lora|wlr|lyco):[^>]+>$/i.test(inner)) {
        out.push(inner);
        continue;
      }
      // 转义 ComfyUI/SD 里的字面括号（但避免重复转义）
      const escaped = inner.replace(/(?<!\\)\(/g, '\\(').replace(/(?<!\\)\)/g, '\\)');
      const w = Number(tk.weight);
      if (Number.isFinite(w) && Math.abs(w - 1) > 0.01) {
        const clamped = Math.max(0.2, Math.min(2.0, w));
        out.push(`(${escaped}:${Number(clamped.toFixed(2))})`);
      } else {
        out.push(escaped);
      }
    }
    return out.join(', ');
  }

  function moyutaiCharPromptText(c) {
    if (!c) return '';
    if (c._rawContent) {
      const p = moyutaiParseCharPrompt(
        c._rawContent,
        [c.name, [], [], '', c.gender === 'male' ? 2 : (c.gender === 'other' ? 3 : 1), 0, c.ctag || ''],
        c.stripDefaultOutfit !== false
      );
      if (p.prompt) return p.prompt;
    }
    // Reconstruct cleanly from persisted atomic fields when _rawContent wasn't loaded yet
    const parts = [];
    if (c.ctag) parts.push(c.ctag);
    if (c.appearance) parts.push(c.appearance);
    if (c.body) parts.push(c.body);
    if (c.stripDefaultOutfit === false && c.defaultOutfit) parts.push(c.defaultOutfit);
    if (parts.length) return parts.join(', ');
    return String(c.prompt || '').trim();
  }

  // Strictly PURE ENGLISH prompt assembly (zero Chinese gloss leakage!)
  function moyutaiAssemblePrompt(stateObj = moyutaiState, backendInfo = null) {
    const st = moyutaiNormalizeState(stateObj || moyutaiDefaultState());
    // Preserve runtime _rawContent if passed in stateObj
    if (stateObj && Array.isArray(stateObj.chars)) {
      stateObj.chars.forEach((orig, idx) => {
        if (orig && orig._rawContent && st.chars[idx]) st.chars[idx]._rawContent = orig._rawContent;
      });
    }
    const backend = backendInfo || moyutaiDetectChatu8Backend();
    const chars = st.chars;
    const sc = st.sceneCard;
    const countTags = moyutaiBuildCountTags(chars);
    const mainSceneStr = sc ? moyutaiSerializeTokenList(sc.mainTokens) : '';
    const customGlobalStr = moyutaiSerializeTokenList(st.customTags);
    const moodStr = st.selectedMoods
      .map((id) => { const m = MOYUTAI_QUICK_MOODS.find((x) => x.id === id); return m ? m.en : ''; })
      .filter(Boolean).join(', ');
    const compStr = st.compCard && st.compCard.tags ? String(st.compCard.tags).trim() : '';
    const outfitStr = st.outfitSlot && st.outfitSlot.tags ? String(st.outfitSlot.tags).trim() : '';
    const extraStr = String(st.customExtraPrompt || '').trim();

    const charGroups = (sc && Array.isArray(sc.charTokenGroups)) ? sc.charTokenGroups.filter((g) => Array.isArray(g)) : [];
    const hasCoords = chars.some((c) => Array.isArray(c.center) && c.center.length === 2);
    const hasCharUc = chars.some((c) => c.uc && c.uc.trim());
    const hasMultiRole = chars.length >= 2
      || (chars.length >= 1 && charGroups.length >= 2)
      || hasCoords
      || hasCharUc
      || charGroups.some((g) => Array.isArray(g) && g.some((t) => t && t.enabled !== false && /^(?:target|source|mutual)#/i.test(t.inner || '')));

    const useDivide = st.useNaiDivideRoles === 'on'
      || (st.useNaiDivideRoles === 'auto' && backend.isNaiV4Plus && (hasCoords || hasCharUc || (chars.length >= 1 && (charGroups.length >= 1 || chars.length >= 2))));

    if (useDivide && (chars.length > 0 || charGroups.length > 0)) {
      const sceneParts = [...countTags, mainSceneStr, customGlobalStr, compStr, moodStr, extraStr].filter(Boolean);
      // DS P1-9 fix: never invent orphan Character N slots beyond user's selected chars (merge excess scene charGroups into Scene Composition)
      const slotCount = chars.length > 0 ? chars.length : charGroups.length;
      if (chars.length > 0 && charGroups.length > chars.length) {
        for (let ex = chars.length; ex < charGroups.length; ex++) {
          const exStr = moyutaiSerializeTokenList(charGroups[ex]);
          if (exStr) sceneParts.push(exStr);
        }
      }
      const lines = [`Scene Composition: ${sceneParts.join(', ') || 'detailed background'};`];
      for (let i = 0; i < slotCount; i++) {
        const c = chars[i] || null;
        const g = charGroups[i] || null;
        const cParts = [];
        if (c) {
          cParts.push(c.gender === 'male' ? 'boy' : (c.gender === 'other' ? 'other' : 'girl'));
          const cpTxt = moyutaiCharPromptText(c);
          if (cpTxt) cParts.push(cpTxt);
          const cCustom = moyutaiSerializeTokenList(c.customTags);
          if (cCustom) cParts.push(cCustom);
        }
        if (i === 0 && outfitStr) cParts.push(outfitStr);
        if (g) {
          const gStr = moyutaiSerializeTokenList(g);
          if (gStr) cParts.push(gStr);
        }
        const merged = cParts.filter(Boolean).join(', ');
        if (merged) {
          const centerSuffix = (c && Array.isArray(c.center) && c.center.length === 2)
            ? ` | centers: [${Number(c.center[0]).toFixed(2)}, ${Number(c.center[1]).toFixed(2)}]`
            : '';
          lines.push(`Character ${i + 1} Prompt: ${merged}${centerSuffix};`);
        }
        if (c && c.uc && c.uc.trim()) {
          lines.push(`Character ${i + 1} UC: ${c.uc.trim()};`);
        }
      }
      return { prompt: lines.join('\n'), mode: 'nai_divide', hasMultiRole };
    }

    // Universal flat single-line mode
    const flatParts = [...countTags];
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      const cpTxt = moyutaiCharPromptText(c);
      if (cpTxt) flatParts.push(cpTxt);
      const cCustom = moyutaiSerializeTokenList(c.customTags);
      if (cCustom) flatParts.push(cCustom);
    }
    if (outfitStr) flatParts.push(outfitStr);
    if (mainSceneStr) flatParts.push(mainSceneStr);
    for (const g of charGroups) {
      const gStr = moyutaiSerializeTokenList(g);
      if (gStr) flatParts.push(gStr);
    }
    if (customGlobalStr) flatParts.push(customGlobalStr);
    if (compStr) flatParts.push(compStr);
    if (moodStr) flatParts.push(moodStr);
    if (extraStr) flatParts.push(extraStr);
    const rawFlat = flatParts.filter(Boolean).join(', ');
    const useComfySyntax = st.useNaiDivideRoles === 'comfy_sd'
      || (st.useNaiDivideRoles === 'auto' && Boolean(backend.isComfyOrSd));
    if (useComfySyntax) {
      return { prompt: moyutaiConvertPromptForComfyOrSd(rawFlat), mode: 'comfy_sd', hasMultiRole };
    }
    return { prompt: rawFlat, mode: 'flat', hasMultiRole };
  }

  function moyutaiGetEffectivePrompt() {
    const manual = String(moyutaiState.manualPromptOverride || '').trim();
    if (manual) return { prompt: manual, isManual: true, mode: /scene\s+composition\s*:/i.test(manual) ? 'nai_divide' : 'flat' };
    const auto = moyutaiAssemblePrompt(moyutaiState);
    return { ...auto, isManual: false };
  }

  function moyutaiResolveDimensions() {
    const aid = moyutaiState.aspectId || 'auto';
    if (aid !== 'auto') {
      const found = MOYUTAI_ASPECTS.find((a) => a.id === aid);
      if (found) return { width: found.w, height: found.h };
    }
    const asp = moyutaiState.sceneCard && moyutaiState.sceneCard.aspect;
    if (asp === 'landscape') return { width: 1216, height: 832 };
    if (asp === 'square') return { width: 1024, height: 1024 };
    if (asp === 'portrait') return { width: 832, height: 1216 };
    return { width: null, height: null };
  }

  // ---- Card & Pack Helpers ----
  function moyutaiEggObjToSceneCard(eggObj) {
    if (!eggObj) return null;
    const toToks = (str) => tagZhSplitTokens(str || '').map((tk) => ({
      raw: tk.raw,
      inner: tk.inner,
      weight: tk.weight || 1,
      enabled: true,
    }));
    const charGroups = (Array.isArray(eggObj.charSlots) ? eggObj.charSlots : [])
      .map((cs) => toToks(cs))
      .filter((g) => g.length > 0);
    return {
      id: String(eggObj.id || ''),
      packId: String(eggObj.packId || ''),
      packName: String(eggObj.packName || ''),
      title: String(eggObj.title || '未命名情景卡'),
      authors: String(eggObj.authors || '原作者'),
      pathName: String(eggObj.pathName || ''),
      thumbUrl: String(eggObj.thumbUrl || ''),
      aspect: String(eggObj.aspect || ''),
      mode: String(eggObj.mode || 'any'),
      mainTokens: toToks(eggObj.tags || ''),
      charTokenGroups: charGroups,
    };
  }

  function moyutaiReceiveEggEntry(eggObj) {
    if (!eggObj) return;
    moyutaiState.sceneCard = moyutaiEggObjToSceneCard(eggObj);
    moyutaiState.manualPromptOverride = '';
    moyutaiSaveState();
    const modal = topDoc.getElementById(MODAL_ID);
    const tabBtn = modal && modal.querySelector('.fg-tab[data-tab="moyutai"]');
    if (tabBtn) tabBtn.click();
    else renderMoyutaiTab();
  }

  function moyutaiMatchesFilter(mf, row) {
    const pName = (mf.paths && mf.paths[row[2]]) || '';
    if (eggIsRefOnlyPath(pName) || Number(row[3]) === 3) return false;
    if (/r18g|重口/i.test(pName)) return false;

    const sf = moyutaiState.sceneSourceFilter || 'korean';
    const pid = String(mf.packId || '').toLowerCase();
    if (sf === 'korean' && !pid.includes('korean')) return false;
    if (sf === 'suozhang' && !pid.includes('suozhang') && !pid.includes('merged')) return false;
    if (sf === 'mengshen' && !pid.includes('mengshen')) return false;

    const nm = moyutaiState.sceneNsfwMode || 'all';
    const isNsfw = /nsfw|r18|涩涩|色色|性交|扶他|futa|口交|侵犯|骑乘|后入|手交|颜射/i.test(pName + ' ' + String(row[1] || ''));
    if (nm === 'safe' && isNsfw) return false;
    if (nm === 'nsfw' && !isNsfw) return false;
    return true;
  }

  async function moyutaiRollSceneCard() {
    const manifests = await eggIdbGetAllManifests();
    const allMfs = Array.from(manifests.values());
    if (!allMfs.length) return null;

    let candidates = allMfs.filter((mf) => {
      const pid = String(mf.packId || '').toLowerCase();
      const sf = moyutaiState.sceneSourceFilter || 'korean';
      if (sf === 'korean') return pid.includes('korean');
      if (sf === 'suozhang') return pid.includes('suozhang') || pid.includes('merged');
      if (sf === 'mengshen') return pid.includes('mengshen');
      return !pid.includes('composition');
    });
    if (!candidates.length) candidates = allMfs.filter((mf) => !String(mf.packId || '').includes('composition'));
    if (!candidates.length) candidates = allMfs;

    for (let attempt = 0; attempt < 24; attempt++) {
      const mf = candidates[Math.floor(Math.random() * candidates.length)];
      const shards = mf.shards || [];
      if (!shards.length) continue;
      const sIdx = Math.floor(Math.random() * shards.length);
      const rows = await eggIdbGetShard(mf.packId, sIdx);
      if (!Array.isArray(rows) || !rows.length) continue;
      const matched = rows.filter((r) => moyutaiMatchesFilter(mf, r));
      if (!matched.length) continue;
      const targetCnt = moyutaiState.chars.length;
      let pool = matched;
      if (targetCnt === 1) {
        const solo = matched.filter((r) => r[4] === 0 || r[4] === 1);
        if (solo.length) pool = solo;
      } else if (targetCnt >= 2) {
        const duo = matched.filter((r) => r[4] === 2 || r[4] === 3 || (Array.isArray(r[7]) && r[7].length >= 2));
        if (duo.length) pool = duo;
      }
      const picked = pool[Math.floor(Math.random() * pool.length)];
      if (picked) return moyutaiEggObjToSceneCard(eggRowToObj(mf, picked));
    }
    return null;
  }

  async function moyutaiRollCompCard() {
    const manifests = await eggIdbGetAllManifests();
    const compMf = Array.from(manifests.values()).find((m) => String(m.packId || '').includes('composition'));
    if (!compMf || !(compMf.shards || []).length) return null;
    const rows = await eggIdbGetShard(compMf.packId, 0);
    if (!Array.isArray(rows) || !rows.length) return null;
    const r = rows[Math.floor(Math.random() * rows.length)];
    const obj = eggRowToObj(compMf, r);
    return { title: obj.title, tags: obj.tags, authors: obj.authors };
  }

  async function moyutaiAddCharByIndex(idx) {
    if (!Array.isArray(records) || idx < 0 || idx >= records.length) return false;
    if (moyutaiState.chars.some((c) => c.idx === idx)) return true;
    if (moyutaiState.chars.length >= 3) moyutaiState.chars = moyutaiState.chars.slice(0, 2);
    const rec = records[idx];
    const cmap = await fetchCharContentsByIndices([idx]);
    const rawContent = cmap.get(idx) || rec[3] || '';
    const parsed = moyutaiParseCharPrompt(rawContent, rec, true);
    const workName = (Array.isArray(rec[2]) && rec[2][0]) ? String(rec[2][0]) : '';
    moyutaiState.chars.push({
      idx,
      name: String(rec[0] || `角色#${idx}`),
      work: workName,
      gender: parsed.gender,
      ctag: parsed.ctag,
      appearance: parsed.appearance,
      body: parsed.body,
      defaultOutfit: parsed.defaultOutfit,
      stripDefaultOutfit: true,
      center: null,
      uc: '',
      customTags: [],
      _rawContent: rawContent,
      prompt: parsed.prompt,
    });
    moyutaiState.manualPromptOverride = '';
    moyutaiSaveState();
    return true;
  }

  async function moyutaiImportFromGreenlight() {
    const idxs = [];
    if (Array.isArray(lastMatched)) {
      for (const m of lastMatched) {
        const idx = typeof m === 'number' ? m : (m && typeof m.idx === 'number' ? m.idx : -1);
        if (idx >= 0 && !idxs.includes(idx)) idxs.push(idx);
        if (idxs.length >= 3) break;
      }
    }
    if (!idxs.length && cfg && Array.isArray(cfg.manualPins)) {
      for (const cid of cfg.manualPins) {
        const idx = recordIdToIdx && recordIdToIdx.get(cid);
        if (typeof idx === 'number' && idx >= 0 && !idxs.includes(idx)) idxs.push(idx);
        if (idxs.length >= 3) break;
      }
    }
    if (!idxs.length) return 0;
    moyutaiState.chars = [];
    for (const idx of idxs) await moyutaiAddCharByIndex(idx);
    return idxs.length;
  }

  async function moyutaiRollRandomChar() {
    if (!Array.isArray(records) || !records.length) return false;
    let pickedIdx = -1;
    if (typeof recordPosts !== 'undefined' && recordPosts && recordPosts.length === records.length) {
      for (let t = 0; t < 40; t++) {
        const cand = Math.floor(Math.random() * records.length);
        if ((recordPosts[cand] || 0) >= 500) { pickedIdx = cand; break; }
      }
    }
    if (pickedIdx < 0) pickedIdx = Math.floor(Math.random() * records.length);
    moyutaiState.chars = [];
    return moyutaiAddCharByIndex(pickedIdx);
  }

  async function moyutaiRollRandomOutfit() {
    if (Array.isArray(outfits) && outfits.length > 0) {
      const idx = Math.floor(Math.random() * outfits.length);
      const o = outfits[idx];
      const omap = await fetchOutfitContentsByIndices([idx]);
      const tags = moyutaiParseOutfitPrompt(omap.get(idx) || o[3] || '');
      if (tags) {
        moyutaiState.outfitSlot = { name: String(o[0] || '随机服饰'), tags, source: '同人服装库' };
        moyutaiState.manualPromptOverride = '';
        moyutaiSaveState();
        return true;
      }
    }
    return false;
  }

  async function moyutaiSyncAllCloudPacksAndDict() {
    if (moyutaiSyncingCloud) return;
    moyutaiSyncingCloud = true;
    moyutaiStatusBanner = '⏳ 正在连接云端总索引（GitHub Raw / jsDelivr 自动回退）...';
    renderMoyutaiTab();
    try {
      const idxUrl = eggCfg.cloudIndexUrl || 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/index.json';
      const { res, finalUrl } = await eggFetchWithFallback(idxUrl);
      const idxData = await res.json();
      const baseRoot = finalUrl.replace(/\/index\.json(?:\?.*)?$/i, '/');
      const remotePacks = Array.isArray(idxData && idxData.packs) ? idxData.packs : [];
      const localMfs = await eggIdbGetAllManifests();
      let pulled = 0;
      for (let i = 0; i < remotePacks.length; i++) {
        const rp = remotePacks[i];
        if (!rp || !rp.manifestPath) continue;
        const exist = localMfs.get(rp.packId);
        if (exist && exist.version === rp.version && exist.count === rp.count) continue;
        moyutaiStatusBanner = `⏳ 正在同步词库 (${i + 1}/${remotePacks.length})：${rp.name}...`;
        renderMoyutaiTab();
        const mUrl = /^https?:\/\//i.test(rp.manifestPath) ? rp.manifestPath : (baseRoot + rp.manifestPath.replace(/^\/+/, ''));
        await eggImportFromCloudUrl(mUrl);
        pulled++;
      }
      moyutaiStatusBanner = '⏳ 正在同步中文展示词典与 8,420 条分类积木标签库...';
      renderMoyutaiTab();
      await Promise.all([tagZhEnsureLoaded(true), tagBankEnsureLoaded(true)]);
      const zst = tagZhGetStatus();
      const bst = tagBankGetStatus();
      moyutaiStatusBanner = `✅ 同步完成！新增/更新 ${pulled} 个词库包，中文词典 ${zst.count.toLocaleString()} 词，分类积木库 ${bst.count.toLocaleString()} 词`;
      try { if (topWin.toastr) topWin.toastr.success(moyutaiStatusBanner); } catch {}
    } catch (e) {
      moyutaiStatusBanner = `❌ 同步失败：${e && e.message ? e.message : e}`;
      try { if (topWin.toastr) topWin.toastr.error(moyutaiStatusBanner); } catch {}
    } finally {
      moyutaiSyncingCloud = false;
      renderMoyutaiTab();
    }
  }

  // ---- Direct Zero-LLM Generation via st-chatu8 Event Bus ----
  function moyutaiGenerateViaChatu8() {
    if (moyutaiGenerating) return;
    const eff = moyutaiGetEffectivePrompt();
    const promptStr = String(eff.prompt || '').trim();
    if (!promptStr) {
      try { if (topWin.toastr) topWin.toastr.warning('请先拼一块角色或场景积木（或点「🎲 全套盲盒」）再生成！'); } catch {}
      return;
    }
    const ctx = getSTContext();
    const es = ctx && ctx.eventSource;
    if (!es || typeof es.emit !== 'function' || typeof es.on !== 'function') {
      moyutaiGenStatus = '❌ 未检测到 SillyTavern 事件总线，请点击下方「📋 复制纯英文提示词」手动生图。';
      renderMoyutaiTab();
      return;
    }
    const backend = moyutaiDetectChatu8Backend();
    if (!backend.available) {
      moyutaiGenStatus = '⚠️ 未检测到已启用的智绘姬（st-chatu8）扩展；你可以先复制纯英文提示词使用。';
      renderMoyutaiTab();
      return;
    }

    const reqId = 'fg-moyutai-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const { width, height } = moyutaiResolveDimensions();
    const neg = String(moyutaiState.customNegative || '').trim();
    const sb = moyutaiState.sandbox || { mode: 'follow' };
    const sbBadge = sb.mode === 'custom' ? ' · 摸鱼台独立画风/参数' : (sb.mode === 'preset' && sb.presetId ? ` · 借用预设「${sb.presetId}」` : '');

    moyutaiGenerating = true;
    moyutaiActiveReqId = reqId;
    moyutaiGenStatus = `🎨 已直连智绘姬（${backend.mode}${eff.mode === 'nai_divide' ? ' · NAI分角色' : (eff.mode === 'comfy_sd' ? ' · ComfyUI/SD语法' : '')}${sbBadge} · 零 LLM 消耗），正在绘图中...`;
    renderMoyutaiTab();

    let finished = false;
    let timer = null;
    let payloadRef = null;
    let sandboxTx = { applied: false, restore: () => {} };
    const onBeforeUnloadRestore = () => { try { sandboxTx.restore(); } catch {} };
    const cleanup = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      try { topWin.removeEventListener('beforeunload', onBeforeUnloadRestore); } catch {}
      try { sandboxTx.restore(); } catch {}
      try { if (typeof es.removeListener === 'function') es.removeListener('generate-image-response', onResp); } catch {}
      try { if (payloadRef && typeof preGenPassedPayloads !== 'undefined' && preGenPassedPayloads && typeof preGenPassedPayloads.delete === 'function') preGenPassedPayloads.delete(payloadRef); } catch {}
      moyutaiGenerating = false;
      moyutaiActiveReqId = '';
      if (moyutaiActiveCleanup === cleanup) moyutaiActiveCleanup = null;
    };
    moyutaiActiveCleanup = cleanup;

    const onResp = (resp) => {
      if (!resp || resp.id !== reqId || finished) return;
      finished = true;
      cleanup();
      if (resp.success && resp.imageData) {
        const label = [
          moyutaiState.chars.map((c) => c.name).join(' × ') || '自由创作',
          moyutaiState.sceneCard ? moyutaiState.sceneCard.title : '',
        ].filter(Boolean).join(' · ');
        const item = {
          imageData: resp.imageData,
          prompt: promptStr,
          negative: neg,
          width,
          height,
          ts: Date.now(),
          label,
          snapshot: JSON.parse(JSON.stringify(moyutaiStripRawForStorage(moyutaiState))),
        };
        moyutaiCurrentImage = item;
        moyutaiHistory.unshift(item);
        if (moyutaiHistory.length > 12) moyutaiHistory = moyutaiHistory.slice(0, 12);
        moyutaiGenStatus = `✅ 出图完成！（${new Date().toLocaleTimeString()} · 未消耗 LLM Token）`;
        try { if (topWin.toastr) topWin.toastr.success('摸鱼台出图完成！'); } catch {}
      } else {
        moyutaiGenStatus = `❌ 智绘姬返回生图失败：${resp.error || '请检查智绘姬画图 API 与固定预设配置'}`;
        try { if (topWin.toastr) topWin.toastr.error(moyutaiGenStatus); } catch {}
      }
      renderMoyutaiTab();
    };

    timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      cleanup();
      moyutaiGenStatus = '⏱️ 等待智绘姬响应超时（120秒），请检查智绘姬是否已开启生图模式或 API 网络状态。';
      renderMoyutaiTab();
    }, 120000);

    try {
      es.on('generate-image-response', onResp);
      sandboxTx = moyutaiApplyChatu8SandboxOverrides(backend.conf, sb, backend.mode);
      if (sandboxTx.applied) {
        try { topWin.addEventListener('beforeunload', onBeforeUnloadRestore); } catch {}
      }
      const payload = { id: reqId, prompt: promptStr };
      if (width && height) { payload.width = width; payload.height = height; }
      if (neg) payload.negative_prompt = neg;
      payloadRef = payload;
      if (typeof preGenPassedPayloads !== 'undefined' && preGenPassedPayloads && typeof preGenPassedPayloads.add === 'function') {
        preGenPassedPayloads.add(payload);
      }
      es.emit('generate-image-request', payload);
    } catch (err) {
      finished = true;
      cleanup();
      moyutaiGenStatus = `❌ 发送直连生图指令异常：${err && err.message ? err.message : err}`;
      renderMoyutaiTab();
    }
  }

  // ---- CSS & Partial DOM Render Helpers (zero IME interruption!) ----
  function ensureMoyutaiCss() {
    let st = topDoc.getElementById('fg_moyutai_css');
    if (st && st.dataset.ver === SCRIPT_VERSION) return;
    if (!st) { st = topDoc.createElement('style'); st.id = 'fg_moyutai_css'; topDoc.head.appendChild(st); }
    st.dataset.ver = SCRIPT_VERSION;
    st.textContent = `
      #${MODAL_ID} #fg_pane_moyutai{padding:12px 10px 36px !important;box-sizing:border-box !important;width:100% !important;}
      #${MODAL_ID} #fg_pane_moyutai.active{display:block !important;}
      #${MODAL_ID} #fg_pane_moyutai *{box-sizing:border-box;min-width:0;}
      #${MODAL_ID} .fg-my-layout{display:grid;grid-template-columns:1fr;gap:12px;width:100%;align-items:start;}
      @media (min-width: 820px){
        #${MODAL_ID} #fg_pane_moyutai{padding:14px 16px 36px !important;}
        #${MODAL_ID} .fg-my-layout{grid-template-columns:minmax(0,1.24fr) minmax(300px,0.86fr);gap:14px;}
        #${MODAL_ID} .fg-my-stage-col{position:sticky;top:8px;}
      }
      #${MODAL_ID} .fg-my-banner{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;border-radius:12px;margin-bottom:10px;background:linear-gradient(120deg,rgba(236,72,153,.10),rgba(99,102,241,.08));border:1px solid var(--fg-border,#f1d5e1);font-size:11.5px;line-height:1.5;}
      #${MODAL_ID} .fg-my-block{border:1px solid var(--fg-border,#e5d5df);border-radius:13px;padding:10px 11px;margin-bottom:10px;background:var(--fg-card,#fff);}
      #${MODAL_ID} .fg-my-bhead{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;margin-bottom:7px;}
      #${MODAL_ID} .fg-my-btitle{font-size:13px;font-weight:700;display:inline-flex;align-items:center;gap:5px;}
      #${MODAL_ID} .fg-my-pill-wrap{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;}
      #${MODAL_ID} .fg-my-tok{display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:8px;font-size:11px;line-height:1.25;border:1px solid rgba(236,72,153,.28);background:rgba(236,72,153,.07);color:var(--fg-text,#1e293b);max-width:100%;}
      #${MODAL_ID} .fg-my-tok.is-off{opacity:.42;text-decoration:line-through;border-style:dashed;background:transparent;}
      #${MODAL_ID} .fg-my-tok .en{opacity:.58;font-size:9.5px;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
      #${MODAL_ID} .fg-my-tok .wbtn,#${MODAL_ID} .fg-my-tok .xbtn{border:none;background:rgba(15,23,42,.08);color:inherit;border-radius:5px;padding:1px 4px;font-size:10px;cursor:pointer;line-height:1.2;}
      #${MODAL_ID} .fg-my-tok .wbtn.is-hi{background:#ec4899;color:#fff;}
      #${MODAL_ID} .fg-my-mood{display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:999px;font-size:11.5px;border:1px solid var(--fg-border,#e2d4dc);background:var(--fg-card-soft,#fdf2f8);color:var(--fg-text,#334155);cursor:pointer;}
      #${MODAL_ID} .fg-my-mood.active{background:linear-gradient(135deg,#ec4899,#f43f5e);color:#fff;border-color:transparent;}
      #${MODAL_ID} .fg-my-char-card{display:flex;flex-direction:column;gap:6px;padding:8px 9px;border-radius:10px;border:1px solid var(--fg-border,#f1d5e1);background:var(--fg-card-soft,#fff9fb);margin-top:6px;font-size:12px;}
      #${MODAL_ID} .fg-my-grid5{display:grid;grid-template-columns:repeat(5,26px);gap:3px;padding:5px;border-radius:8px;background:rgba(15,23,42,.06);border:1px solid var(--fg-border,#e2e8f0);width:fit-content;}
      #${MODAL_ID} .fg-my-gcell{width:26px;height:22px;border-radius:4px;border:1px solid rgba(148,163,184,.35);background:#fff;cursor:pointer;font-size:9px;display:flex;align-items:center;justify-content:center;color:#64748b;}
      #${MODAL_ID} .fg-my-gcell.active{background:#ec4899;color:#fff;border-color:#ec4899;font-weight:700;}
      #${MODAL_ID} .fg-my-search-list{display:flex;flex-direction:column;gap:4px;margin-top:6px;max-height:168px;overflow-y:auto;padding:4px;border-radius:9px;border:1px solid var(--fg-border,#e2e8f0);background:var(--fg-card,#fff);}
      #${MODAL_ID} .fg-my-search-row{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 7px;border-radius:7px;font-size:11.5px;cursor:pointer;}
      #${MODAL_ID} .fg-my-search-row:hover{background:rgba(236,72,153,.08);}
      #${MODAL_ID} .fg-my-tb-grid{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;max-height:170px;overflow-y:auto;padding:5px;border-radius:9px;border:1px solid var(--fg-border,#e2e8f0);background:var(--fg-card-soft,#fff9fb);}
      #${MODAL_ID} .fg-my-tb-btn{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:8px;font-size:11px;border:1px solid var(--fg-border,#e2d4dc);background:#fff;color:#1e293b;cursor:pointer;}
      #${MODAL_ID} .fg-my-tb-btn:hover{border-color:#ec4899;background:#fdf2f8;}
      #${MODAL_ID} .fg-my-stage{border:1px solid var(--fg-border,#f1d5e1);border-radius:14px;padding:11px;background:var(--fg-card,#fff);display:flex;flex-direction:column;gap:9px;}
      #${MODAL_ID} .fg-my-frame{position:relative;width:100%;min-height:280px;max-height:540px;border-radius:12px;background:radial-gradient(circle at 50% 35%,rgba(236,72,153,.10),rgba(15,23,42,.92));border:1px solid rgba(148,163,184,.22);display:flex;align-items:center;justify-content:center;overflow:hidden;}
      #${MODAL_ID} .fg-my-frame img{max-width:100%;max-height:520px;width:auto;height:auto;object-fit:contain;display:block;cursor:zoom-in;transition:filter .2s;}
      #${MODAL_ID} .fg-my-frame.is-blurred img{filter:blur(24px) brightness(.72);}
      #${MODAL_ID} .fg-my-hist{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:4px;}
      #${MODAL_ID} .fg-my-hitem{position:relative;aspect-ratio:3/4;border-radius:8px;overflow:hidden;border:2px solid transparent;cursor:pointer;background:#0f172a;}
      #${MODAL_ID} .fg-my-hitem.active{border-color:#ec4899;}
      #${MODAL_ID} .fg-my-hitem img{width:100%;height:100%;object-fit:cover;display:block;}
      #${MODAL_ID} .fg-my-gen-btn{width:100%;padding:10px 14px;border-radius:11px;border:none;font-size:13.5px;font-weight:700;cursor:pointer;color:#fff;background:linear-gradient(135deg,#ec4899,#f43f5e);box-shadow:0 6px 18px rgba(236,72,153,.28);}
      #${MODAL_ID} .fg-my-gen-btn:disabled{opacity:.6;cursor:wait;}
      #${MODAL_ID} .fg-my-picker-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px;}
      @media (min-width:680px){#${MODAL_ID} .fg-my-picker-grid{grid-template-columns:repeat(3,minmax(0,1fr));}}
    `;
  }

  function moyutaiRenderTokenPills(tokens, groupKey) {
    if (!Array.isArray(tokens) || !tokens.length) return '<span class="fg-muted" style="font-size:11px;">暂无词条</span>';
    return `<div class="fg-my-pill-wrap">${tokens.map((t, idx) => {
      const info = tagZhLookup(t.raw || t.inner);
      const wLabel = Math.abs((Number(t.weight) || 1) - 1) > 0.01 ? `×${t.weight}` : '权';
      const wHi = Math.abs((Number(t.weight) || 1) - 1) > 0.01 ? 'is-hi' : '';
      const zhHtml = info.zh
        ? `<span style="${info.isAi ? 'border-bottom:1px dashed rgba(100,116,139,.6);' : ''}">${escapeHtml(info.zh)}</span><span class="en">${escapeHtml(t.inner)}</span>`
        : `<span>${escapeHtml(t.inner)}</span>`;
      return `<span class="fg-my-tok ${t.enabled === false ? 'is-off' : ''}" title="${escapeHtml(t.inner)}（中文仅供阅读，生图只发英文）">
        ${zhHtml}
        <button type="button" class="wbtn ${wHi} fg-my-tok-w" data-gk="${escapeHtml(groupKey)}" data-ti="${idx}" title="点击循环切换权重 1.0→1.2→1.4→0.8">${wLabel}</button>
        <button type="button" class="xbtn fg-my-tok-x" data-gk="${escapeHtml(groupKey)}" data-ti="${idx}" title="点击开关/移除此词条">${t.enabled === false ? '＋' : '×'}</button>
      </span>`;
    }).join('')}</div>`;
  }

  function moyutaiRenderCharHitsHtml() {
    const cq = moyutaiCharQuery.trim().toLowerCase();
    if (!cq || !Array.isArray(records) || !records.length) return '';
    const hits = [];
    for (let i = 0; i < records.length && hits.length < 12; i++) {
      const r = records[i];
      const name = String(r[0] || '');
      const keys = Array.isArray(r[1]) ? r[1].join(' ') : '';
      const sec = Array.isArray(r[2]) ? r[2].join(' ') : '';
      if (name.toLowerCase().includes(cq) || keys.toLowerCase().includes(cq) || sec.toLowerCase().includes(cq)) {
        hits.push({ idx: i, name, work: (Array.isArray(r[2]) && r[2][0]) ? r[2][0] : '' });
      }
    }
    if (!hits.length) return '<div class="fg-muted" style="font-size:11px;margin-top:4px;">未搜到匹配角色</div>';
    return `<div class="fg-my-search-list">${hits.map((h) => `
      <div class="fg-my-search-row fg-my-add-char" data-cidx="${h.idx}">
        <span><b>${escapeHtml(h.name)}</b> <span class="fg-muted">${escapeHtml(h.work)}</span></span>
        <span class="fg-btn sm sec" style="padding:2px 7px;font-size:10.5px;">＋ 选用</span>
      </div>`).join('')}</div>`;
  }

  function moyutaiRenderOutfitHitsHtml() {
    const oq = moyutaiOutfitQuery.trim().toLowerCase();
    if (!oq || !Array.isArray(outfits) || !outfits.length) return '';
    const hits = [];
    for (let i = 0; i < outfits.length && hits.length < 10; i++) {
      const o = outfits[i];
      if (matchOutfitDirect(o, oq)) hits.push({ idx: i, name: String(o[0] || ''), work: String(o[7] || o[6] || '') });
    }
    if (!hits.length) return '<div class="fg-muted" style="font-size:11px;margin-top:4px;">未搜到匹配服装</div>';
    return `<div class="fg-my-search-list">${hits.map((h) => `
      <div class="fg-my-search-row fg-my-add-outfit" data-oidx="${h.idx}">
        <span><b>${escapeHtml(h.name)}</b> <span class="fg-muted">${escapeHtml(h.work)}</span></span>
        <span class="fg-btn sm sec" style="padding:2px 7px;font-size:10.5px;">＋ 穿上</span>
      </div>`).join('')}</div>`;
  }

  function moyutaiRenderTagBankHitsHtml() {
    const bst = tagBankGetStatus();
    if (!bst.ready) {
      return `<div class="fg-muted" style="font-size:11px;margin-top:5px;">${bst.loading ? '⏳ 正在加载 8,420 条中文分类标签库（142KB）...' : '尚未加载分类标签库，点「☁️ 同步词库」或等待自动拉取'}</div>`;
    }
    const items = tagBankSearch(moyutaiTagBankQuery, moyutaiTagBankQuery.trim() ? -1 : moyutaiTagBankCat, 32);
    if (!items.length) return '<div class="fg-muted" style="font-size:11px;margin-top:5px;">没有匹配的标签，换个中文关键词试试</div>';
    return `<div class="fg-my-tb-grid">${items.map((it) => `
      <button type="button" class="fg-my-tb-btn fg-my-tb-pick" data-en="${escapeHtml(it[0])}" title="${escapeHtml(it[0])} · 热度 ${it[3]}">
        <span>＋ ${escapeHtml(it[1])}</span>
        <span style="opacity:.52;font-size:9.5px;">${escapeHtml(it[0])}</span>
      </button>`).join('')}</div>`;
  }

  function moyutaiFormatCenterLabel(center) {
    if (!Array.isArray(center) || center.length !== 2) return '自动';
    const x = Number(center[0]);
    const y = Number(center[1]);
    const h = x < 0.35 ? '左' : (x > 0.65 ? '右' : '中');
    const v = y < 0.35 ? '上' : (y > 0.65 ? '下' : '中');
    return `${h}${v}(${x.toFixed(1)},${y.toFixed(1)})`;
  }

  async function moyutaiLoadPickerItems() {
    const manifests = await eggIdbGetAllManifests();
    const q = moyutaiPickerQuery.trim().toLowerCase();
    const out = [];
    for (const mf of manifests.values()) {
      const pid = String(mf.packId || '').toLowerCase();
      if (pid.includes('composition')) continue;
      for (let s = 0; s < (mf.shards || []).length && out.length < 180; s++) {
        const rows = await eggIdbGetShard(mf.packId, s);
        for (let i = 0; i < rows.length && out.length < 180; i++) {
          const r = rows[i];
          if (!moyutaiMatchesFilter(mf, r)) continue;
          if (q && !(String(r[1] || '').toLowerCase().includes(q) || String(r[6] || '').toLowerCase().includes(q) || String((mf.paths && mf.paths[r[2]]) || '').toLowerCase().includes(q))) {
            continue;
          }
          out.push({ mf, row: r });
        }
      }
    }
    moyutaiPickerItems = out;
  }

  function moyutaiSyncPromptBoxInPlace(pane) {
    const ta = pane && pane.querySelector('#fg_my_final_prompt');
    if (ta && !moyutaiState.manualPromptOverride) {
      ta.value = moyutaiGetEffectivePrompt().prompt;
    }
  }

  async function renderMoyutaiTab() {
    const pane = topDoc.getElementById('fg_pane_moyutai');
    if (!pane) return;
    clearTimeout(moyutaiCharSearchTimer);
    clearTimeout(moyutaiOutfitSearchTimer);
    clearTimeout(moyutaiTagBankSearchTimer);
    clearTimeout(moyutaiPickerSearchTimer);
    ensureMoyutaiCss();

    // Hydrate persisted characters' _rawContent lazily on first open
    if (!moyutaiHydratedChars && moyutaiState.chars.length) {
      moyutaiHydratedChars = true;
      moyutaiHydrateCharContents(moyutaiState.chars).then((changed) => {
        if (changed && activeTab === 'moyutai') renderMoyutaiTab();
      });
    }

    // Auto-load display-only Chinese dict & curated 8,420 Danbooru tag bank
    if (!moyutaiUnsubTagZh) {
      moyutaiUnsubTagZh = tagZhOnReady(() => {
        if (activeTab === 'moyutai') renderMoyutaiTab();
        else if (activeTab === 'eggs' && eggExpandedCardId) renderEggTab();
      });
    }
    if (!moyutaiUnsubTagBank) {
      moyutaiUnsubTagBank = tagBankOnReady(() => {
        if (activeTab === 'moyutai') {
          const el = topDoc.querySelector(`#${MODAL_ID} #fg_my_tb_hits`);
          if (el) { el.innerHTML = moyutaiRenderTagBankHitsHtml(); bindTagBankPickBtns(topDoc.getElementById('fg_pane_moyutai')); }
        }
      });
    }
    const zhStatus = tagZhGetStatus();
    if (!zhStatus.ready && !zhStatus.loading && !zhStatus.error) tagZhEnsureLoaded(false);
    const bankStatus = tagBankGetStatus();
    if (!bankStatus.ready && !bankStatus.loading && !bankStatus.error) tagBankEnsureLoaded(false);

    const manifests = await eggIdbGetAllManifests().catch(() => new Map());
    const packCount = manifests.size;
    const totalEggEntries = Array.from(manifests.values()).reduce((acc, m) => acc + (Number(m.count) || 0), 0);
    const totalCharsCount = Array.isArray(records) ? records.length : 0;
    const totalOutfitsCount = Array.isArray(outfits) ? outfits.length : 0;
    const backend = moyutaiDetectChatu8Backend();
    const chatu8Snap = moyutaiReadChatu8Snapshot();
    const sb = moyutaiState.sandbox || moyutaiDefaultState().sandbox;
    const eff = moyutaiGetEffectivePrompt();
    const sc = moyutaiState.sceneCard;
    const hasManualCenter = moyutaiState.chars.some((c) => Array.isArray(c.center) && c.center.length === 2);

    const pickerPageSize = 12;
    const pickerTotalP = Math.max(1, Math.ceil(moyutaiPickerItems.length / pickerPageSize));
    if (moyutaiPickerPage > pickerTotalP) moyutaiPickerPage = pickerTotalP;

    pane.innerHTML = `
      <div class="fg-my-banner">
        <div style="flex:1;min-width:220px;">
          <div style="font-weight:700;font-size:12.5px;">🐟 摸鱼台 · 积木生图工作台（零 LLM · 不会写词也能出好图）</div>
          <div class="fg-muted" style="font-size:11px;margin-top:2px;">
            词库来源：<a href="https://novelai.quicktagcloud.com/" target="_blank" rel="noopener noreferrer" style="color:#ec4899;font-weight:600;">法典图鉴（Enter）</a> ·
            <a href="https://github.com/ffdkj/ffdkj-Danbooru_Tag-Chinese-English-Translation-Table" target="_blank" rel="noopener noreferrer" style="color:#ec4899;font-weight:600;">ffdkj 对照表（MIT）</a> ｜
            感谢 <b>戒红所</b>、<b>梦神</b>、<b>拉风de茶</b>、<b>无间的种</b>、<b>凉夏之夜</b> 等原作者；中文仅作界面阅读，<b>生图绝不发送中文</b>。
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="fg-btn sm sec" id="fg_my_sync_cloud" ${moyutaiSyncingCloud ? 'disabled' : ''}>☁️ ${packCount ? `同步词库(${packCount}包)` : '一键拉取词库'}</button>
          <button type="button" class="fg-btn sm green" id="fg_my_gacha_all">🎲 全套盲盒抽一套</button>
        </div>
      </div>
      ${moyutaiStatusBanner ? `<div class="fg-my-block" style="padding:7px 10px;font-size:11.5px;background:rgba(236,72,153,.06);">${escapeHtml(moyutaiStatusBanner)}</div>` : ''}

      <div class="fg-my-layout">
        <!-- LEFT: LEGO BLOCKS -->
        <div class="fg-my-blocks-col">
          <!-- BLOCK 1: CHARACTERS + NAI CANVAS POSITIONING + PER-CHAR UC -->
          <div class="fg-my-block">
            <div class="fg-my-bhead">
              <span class="fg-my-btitle">🧱 1. 主角积木 <span class="fg-muted" style="font-weight:400;font-size:11px;">(${moyutaiState.chars.length}/3 人 · 支持 NAI 画布站位与独立负面 · 联动 ${totalCharsCount.toLocaleString()} 角色)</span></span>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button type="button" class="fg-btn sm sec" id="fg_my_char_from_gl" title="直接拉取当前酒馆绿灯里的命中角色">⚡ 引入绿灯角色</button>
                <button type="button" class="fg-btn sm sec" id="fg_my_char_rand">🎲 随机主角</button>
              </div>
            </div>
            <input id="fg_my_char_search" class="fg-input" type="text" value="${escapeHtml(moyutaiCharQuery)}" placeholder="搜索 19 万同人角色名/别名/作品（如：企业、芙宁娜、爱音）..." />
            <div id="fg_my_char_hits">${moyutaiRenderCharHitsHtml()}</div>
            ${moyutaiState.chars.length ? moyutaiState.chars.map((c, ci) => `
              <div class="fg-my-char-card">
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;">
                  <div>
                    <b>角色 ${ci + 1}：${escapeHtml(c.name)}</b>
                    <span class="fg-muted" style="font-size:11px;"> ${escapeHtml(c.work || '')} · ${c.gender === 'male' ? '♂男' : (c.gender === 'other' ? '◈其他' : '♀女')}</span>
                  </div>
                  <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">
                    <label style="display:inline-flex;align-items:center;gap:4px;font-size:11px;cursor:pointer;" title="开启后自动剥掉第4行原作默认服装，穿图包/自选衣服绝不撞衫">
                      <input type="checkbox" class="fg-my-strip-outfit" data-ci="${ci}" ${c.stripDefaultOutfit !== false ? 'checked' : ''} />
                      <span>脱默认服</span>
                    </label>
                    <button type="button" class="fg-btn sm sec fg-my-pos-toggle" data-ci="${ci}" style="padding:2px 7px;font-size:10.5px;" title="设置此角色在 NAI 画布上的站位坐标">📍 ${escapeHtml(moyutaiFormatCenterLabel(c.center))}</button>
                    <button type="button" class="fg-btn sm sec fg-my-rm-char" data-ci="${ci}" style="padding:2px 7px;font-size:10.5px;">移除</button>
                  </div>
                </div>
                ${moyutaiOpenGridCharIdx === ci ? `
                  <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding-top:4px;border-top:1px dashed var(--fg-border,#e2e8f0);">
                    <div class="fg-my-grid5">
                      ${MOYUTAI_GRID_ROWS.map((ry) => MOYUTAI_GRID_COLS.map((cx) => {
                        const isAct = Array.isArray(c.center) && Math.abs(c.center[0] - cx) < 0.05 && Math.abs(c.center[1] - ry) < 0.05;
                        return `<button type="button" class="fg-my-gcell ${isAct ? 'active' : ''} fg-my-set-pos" data-ci="${ci}" data-x="${cx}" data-y="${ry}" title="坐标 [${cx}, ${ry}]">${isAct ? (ci + 1) : '·'}</button>`;
                      }).join('')).join('')}
                    </div>
                    <div style="display:flex;flex-direction:column;gap:4px;font-size:11px;">
                      <div style="display:flex;gap:4px;flex-wrap:wrap;">
                        <button type="button" class="fg-btn sm sec fg-my-set-pos" data-ci="${ci}" data-x="" data-y="">自动构图</button>
                        <button type="button" class="fg-btn sm sec fg-my-set-pos" data-ci="${ci}" data-x="0.3" data-y="0.5">站左边</button>
                        <button type="button" class="fg-btn sm sec fg-my-set-pos" data-ci="${ci}" data-x="0.5" data-y="0.5">站中间</button>
                        <button type="button" class="fg-btn sm sec fg-my-set-pos" data-ci="${ci}" data-x="0.7" data-y="0.5">站右边</button>
                      </div>
                      <span class="fg-muted" style="font-size:10.5px;">${backend.aiUseCoords ? '💡 若需手动站位生效，请在智绘姬关闭「AI自动选位」' : '✅ 智绘姬已允许手动坐标，NAI v4.5/v5 直接生效'}</span>
                    </div>
                  </div>` : ''}
                ${(c.customTags && c.customTags.length) ? `<div>${moyutaiRenderTokenPills(c.customTags, `char_custom_${ci}`)}</div>` : ''}
                <input type="text" class="fg-input fg-my-char-uc" data-ci="${ci}" value="${escapeHtml(c.uc || '')}" placeholder="角色 ${ci + 1} 专属负面词（可选，如 glasses, hat，仅 NAI 分角色生效）..." style="font-size:11px;padding:4px 8px;" />
              </div>`).join('') : `<div class="fg-muted" style="font-size:11.5px;margin-top:6px;">尚未选择主角（可点「引入绿灯角色」「随机主角」或直接留空按场景自由生成）</div>`}
            ${hasManualCenter && backend.aiUseCoords ? `<div class="fg-muted" style="font-size:10.5px;margin-top:5px;color:#b45309;">⚠️ 检测到你设置了手动画布站位，但智绘姬当前开启了「AI自动坐标」，建议在智绘姬设置里关闭它以启用手动坐标。</div>` : ''}
          </div>

          <!-- BLOCK 2: SCENE / KOREAN PACK / EGG CARD -->
          <div class="fg-my-block">
            <div class="fg-my-bhead">
              <span class="fg-my-btitle">🧱 2. 情景 / 动作 / 韩网图包 <span class="fg-muted" style="font-weight:400;font-size:11px;">(已装 ${totalEggEntries.toLocaleString()} 条)</span></span>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button type="button" class="fg-btn sm green" id="fg_my_scene_roll">🎲 抽一张</button>
                <button type="button" class="fg-btn sm sec" id="fg_my_scene_pick">🖼️ 挑卡片</button>
                ${sc ? `<button type="button" class="fg-btn sm sec" id="fg_my_scene_clear">清空</button>` : ''}
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
              <select id="fg_my_src_filter" class="fg-select" style="flex:1;min-width:120px;font-size:11.5px;">
                <option value="korean" ${moyutaiState.sceneSourceFilter === 'korean' ? 'selected' : ''}>来源：韩网纯内容清洗版（推荐）</option>
                <option value="all" ${moyutaiState.sceneSourceFilter === 'all' ? 'selected' : ''}>来源：全部已装彩蛋库</option>
                <option value="suozhang" ${moyutaiState.sceneSourceFilter === 'suozhang' ? 'selected' : ''}>来源：所长法典（N5/N4.5）</option>
                <option value="mengshen" ${moyutaiState.sceneSourceFilter === 'mengshen' ? 'selected' : ''}>来源：梦神 · 涩涩法典</option>
              </select>
              <select id="fg_my_nsfw_filter" class="fg-select" style="width:118px;font-size:11.5px;">
                <option value="all" ${moyutaiState.sceneNsfwMode === 'all' ? 'selected' : ''}>尺度：全部</option>
                <option value="safe" ${moyutaiState.sceneNsfwMode === 'safe' ? 'selected' : ''}>尺度：仅常规</option>
                <option value="nsfw" ${moyutaiState.sceneNsfwMode === 'nsfw' ? 'selected' : ''}>尺度：仅 NSFW</option>
              </select>
            </div>
            ${sc ? `
              <div style="padding:8px 9px;border-radius:10px;border:1px solid var(--fg-border,#f1d5e1);background:var(--fg-card-soft,#fff9fb);">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;flex-wrap:wrap;">
                  <div>
                    <div style="font-size:12.5px;font-weight:700;">${escapeHtml(sc.title)}</div>
                    <div class="fg-muted" style="font-size:10.5px;">整理/原作者：<b>${escapeHtml(sc.authors)}</b> ｜ ${escapeHtml(sc.pathName)}</div>
                  </div>
                  <span class="fg-muted" style="font-size:10.5px;">${zhStatus.ready ? '🈶 已载入中文词义（仅阅读）' : (zhStatus.loading ? '⏳ 词典加载中...' : '英文模式')}</span>
                </div>
                <div style="font-size:11px;font-weight:600;margin-top:6px;opacity:.85;">主场景 / 氛围词（点 <b>权</b> 调权重，点 <b>×</b> 删词）：</div>
                ${moyutaiRenderTokenPills(sc.mainTokens, 'main')}
                ${(sc.charTokenGroups || []).map((grp, gi) => `
                  <div style="font-size:11px;font-weight:600;margin-top:7px;opacity:.85;">角色槽 ${gi + 1} 动作 / 表情 / 穿搭：</div>
                  ${moyutaiRenderTokenPills(grp, `char_${gi}`)}
                `).join('')}
              </div>
            ` : `<div class="fg-muted" style="font-size:11.5px;">${packCount ? '点「🎲 抽一张」或「🖼️ 挑卡片」放入一块情景积木（所有画师与原角色外貌均已洗净）' : '尚未同步云端彩蛋库，请先点右上角「☁️ 一键拉取词库」'}</div>`}
          </div>

          <!-- BLOCK 3: CHINESE DANBOORU TAG BANK (ffdkj 8,420 categorized tags) -->
          <div class="fg-my-block">
            <div class="fg-my-bhead">
              <span class="fg-my-btitle">🧱 3. 中文找动作 / 表情 / 穿搭积木 <span class="fg-muted" style="font-weight:400;font-size:11px;">(${bankStatus.ready ? `${bankStatus.count.toLocaleString()} 条高频 Danbooru 标签` : '自动加载中'})</span></span>
              <select id="fg_my_tb_target" class="fg-select" style="font-size:11px;padding:2px 6px;">
                <option value="global" ${moyutaiTagBankTarget === 'global' ? 'selected' : ''}>添加到：全局画面</option>
                ${moyutaiState.chars.map((c, ci) => `<option value="char_${ci}" ${moyutaiTagBankTarget === `char_${ci}` ? 'selected' : ''}>添加到：角色 ${ci + 1}（${escapeHtml(c.name)}）</option>`).join('')}
              </select>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;">
              ${bankStatus.categories.map((lbl, cid) => `
                <button type="button" class="fg-my-mood ${moyutaiTagBankCat === cid && !moyutaiTagBankQuery.trim() ? 'active' : ''} fg-my-tb-cat" data-cid="${cid}" style="padding:3px 8px;font-size:11px;">${escapeHtml(lbl)}</button>
              `).join('')}
            </div>
            <input id="fg_my_tb_search" class="fg-input" type="text" value="${escapeHtml(moyutaiTagBankQuery)}" placeholder="输入中文或英文搜全部动作/表情/穿搭（如：公主抱、湿身、比心、黑丝、教室）..." />
            <div id="fg_my_tb_hits">${moyutaiRenderTagBankHitsHtml()}</div>
            ${(moyutaiState.customTags && moyutaiState.customTags.length) ? `
              <div style="font-size:11px;font-weight:600;margin-top:7px;">已选全局自定义积木：</div>
              ${moyutaiRenderTokenPills(moyutaiState.customTags, 'global_custom')}
            ` : ''}
          </div>

          <!-- BLOCK 4: OUTFIT + CAMERA/LIGHTING -->
          <div class="fg-my-block">
            <div class="fg-my-bhead">
              <span class="fg-my-btitle">🧱 4. 换装档案 & 镜头光影 <span class="fg-muted" style="font-weight:400;font-size:11px;">(联动 ${totalOutfitsCount.toLocaleString()} 服装库)</span></span>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button type="button" class="fg-btn sm sec" id="fg_my_outfit_rand">🎲 随机换装</button>
                <button type="button" class="fg-btn sm sec" id="fg_my_comp_roll">🎞️ 抽构图</button>
                ${moyutaiState.outfitSlot ? `<button type="button" class="fg-btn sm sec" id="fg_my_outfit_clear">脱下</button>` : ''}
                ${moyutaiState.compCard ? `<button type="button" class="fg-btn sm sec" id="fg_my_comp_clear">清构图</button>` : ''}
              </div>
            </div>
            <input id="fg_my_outfit_search" class="fg-input" type="text" value="${escapeHtml(moyutaiOutfitQuery)}" placeholder="搜索 7.8 万服装档案库（如：女仆、兔女郎、泳装、旗袍、JK）..." />
            <div id="fg_my_outfit_hits">${moyutaiRenderOutfitHitsHtml()}</div>
            ${moyutaiState.outfitSlot ? `
              <div class="fg-my-char-card">
                <div><b>👗 ${escapeHtml(moyutaiState.outfitSlot.name)}</b> <span class="fg-muted" style="font-size:10.5px;">(${escapeHtml(moyutaiState.outfitSlot.source)})</span></div>
                <div style="font-size:11px;opacity:.85;word-break:break-word;">${tagZhRenderPillsHtml(moyutaiState.outfitSlot.tags, 16) || escapeHtml(moyutaiState.outfitSlot.tags)}</div>
              </div>` : ''}
            <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:7px;">
              ${MOYUTAI_QUICK_MOODS.map((m) => `
                <button type="button" class="fg-my-mood ${(moyutaiState.selectedMoods || []).includes(m.id) ? 'active' : ''}" data-mid="${m.id}" title="${escapeHtml(m.en)}">${escapeHtml(m.zh)}</button>
              `).join('')}
            </div>
            ${moyutaiState.compCard ? `
              <div class="fg-my-char-card" style="margin-top:7px;">
                <span>🎞️ 构图串：<b>${escapeHtml(moyutaiState.compCard.title)}</b> <span class="fg-muted">（作者：${escapeHtml(moyutaiState.compCard.authors)}）</span></span>
              </div>` : ''}
          </div>

          <!-- BLOCK 5: ADVANCED MANUAL EDITOR -->
          <details class="fg-my-block" id="fg_my_adv_box" ${moyutaiState.showAdvanced ? 'open' : ''}>
            <summary style="cursor:pointer;font-size:12.5px;font-weight:700;">✍️ 5. 进阶精修（自由手写正面 / 全局负面 / NAI 分角色格式）</summary>
            <div style="display:flex;flex-direction:column;gap:7px;margin-top:8px;">
              <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                <label style="font-size:11.5px;display:inline-flex;align-items:center;gap:4px;">
                  <span>拼装格式：</span>
                  <select id="fg_my_div_mode" class="fg-select" style="font-size:11.5px;padding:3px 7px;">
                    <option value="auto" ${moyutaiState.useNaiDivideRoles === 'auto' ? 'selected' : ''}>自动（NAI分角色 / ComfyUI·SD自动转括号权重）</option>
                    <option value="on" ${moyutaiState.useNaiDivideRoles === 'on' ? 'selected' : ''}>强制 NAI 分角色（Scene Composition）</option>
                    <option value="comfy_sd" ${moyutaiState.useNaiDivideRoles === 'comfy_sd' ? 'selected' : ''}>ComfyUI / SD 语法（自动转 (tag:1.2) 去前缀）</option>
                    <option value="off" ${moyutaiState.useNaiDivideRoles === 'off' ? 'selected' : ''}>通用 NAI 单串</option>
                  </select>
                </label>
                ${eff.isManual ? `<button type="button" class="fg-btn sm sec" id="fg_my_reset_manual">↻ 按积木重拼</button>` : ''}
              </div>
              <label style="font-size:11.5px;display:flex;flex-direction:column;gap:3px;">
                <span>自由补充词（可选，会自动追加到全局末尾）：</span>
                <input id="fg_my_extra_input" class="fg-input" type="text" value="${escapeHtml(moyutaiState.customExtraPrompt || '')}" placeholder="例如：sakura petals, sunset, holding hands..." />
              </label>
              <label style="font-size:11.5px;display:flex;flex-direction:column;gap:3px;">
                <span>最终发送的纯英文提示词（可直接手写修改，绝不含中文翻译）：</span>
                <textarea id="fg_my_final_prompt" class="fg-textarea" rows="5" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;">${escapeHtml(eff.prompt)}</textarea>
              </label>
              <label style="font-size:11.5px;display:flex;flex-direction:column;gap:3px;">
                <span>全局额外负面提示词（可选，叠加在智绘姬默认负面预设之上）：</span>
                <input id="fg_my_neg_input" class="fg-input" type="text" value="${escapeHtml(moyutaiState.customNegative || '')}" placeholder="例如：glasses, hat, monochrome, chibi..." />
              </label>
            </div>
          </details>

          <!-- BLOCK 6: CHATU8 STYLE & PARAMETER SANDBOX (ZERO POLLUTION, NO API KEY RE-ENTRY) -->
          <details class="fg-my-block" id="fg_my_sandbox_box" ${moyutaiState.showSandbox ? 'open' : ''}>
            <summary style="cursor:pointer;font-size:12.5px;font-weight:700;">🎛️ 6. 智绘姬画风 & 参数沙盒 <span class="fg-muted" style="font-weight:400;font-size:11px;">(${sb.mode === 'follow' ? '跟随智绘姬' : (sb.mode === 'preset' ? `借用预设：${escapeHtml(sb.presetId || '未选')}` : '摸鱼台独立自定义')} · 免填API Key · 不改原配置)</span></summary>
            <div style="display:flex;flex-direction:column;gap:7px;margin-top:8px;font-size:11.5px;">
              <div class="fg-muted" style="font-size:11px;line-height:1.5;">
                ${chatu8Snap ? `✅ 已连接智绘姬（当前模式：<b>${escapeHtml(chatu8Snap.mode)}</b> ｜ 原画风预设：<b>${escapeHtml(chatu8Snap.activePresetId)}</b> ｜ 共 ${chatu8Snap.presetNames.length} 套预设）。API Key 直接沿用智绘姬无需重填；此处修改仅在摸鱼台单次出图期间临时生效，出图结束瞬间还原，<b>绝不写入智绘姬保存文件</b>。` : '⚠️ 未检测到智绘姬配置；接入智绘姬后可一键读取并自由覆写画风与参数。'}
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                <select id="fg_my_sb_mode" class="fg-select" style="flex:1;min-width:160px;font-size:11.5px;">
                  <option value="follow" ${sb.mode === 'follow' ? 'selected' : ''}>模式：完全跟随智绘姬当前配置</option>
                  <option value="preset" ${sb.mode === 'preset' ? 'selected' : ''}>模式：临时借用智绘姬里其它画风预设</option>
                  <option value="custom" ${sb.mode === 'custom' ? 'selected' : ''}>模式：摸鱼台独立自定义画风与参数</option>
                </select>
                <button type="button" class="fg-btn sm green" id="fg_my_sb_pull" ${chatu8Snap ? '' : 'disabled'} title="只读拷贝智绘姬当前的画风串与生图参数到摸鱼台，不会修改智绘姬原配置">📥 读取智绘姬当前配置</button>
                ${sb.mode !== 'follow' ? `<button type="button" class="fg-btn sm sec" id="fg_my_sb_reset">↩ 恢复跟随</button>` : ''}
              </div>
              ${sb.mode === 'preset' ? `
                <label style="display:flex;flex-direction:column;gap:3px;">
                  <span>选择智绘姬里已保存的画风预设（不影响智绘姬原选中项）：</span>
                  <select id="fg_my_sb_preset_sel" class="fg-select" style="font-size:11.5px;">
                    ${chatu8Snap && chatu8Snap.presetNames.length ? chatu8Snap.presetNames.map((pn) => `<option value="${escapeHtml(pn)}" ${sb.presetId === pn ? 'selected' : ''}>${escapeHtml(pn)}${pn === chatu8Snap.activePresetId ? '（当前）' : ''}</option>`).join('') : '<option value="">未读取到预设</option>'}
                  </select>
                </label>
              ` : ''}
              ${sb.mode === 'custom' ? `
                <div style="display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:9px;border:1px solid var(--fg-border,#f1d5e1);background:var(--fg-card-soft,#fff9fb);">
                  <label style="display:flex;flex-direction:column;gap:2px;">
                    <span>摸鱼台独立前置画风串（fixedPrompt，支持画师串 / &lt;lora:...&gt;）：</span>
                    <textarea id="fg_my_sb_fp" class="fg-textarea" rows="2" style="font-family:monospace;font-size:11px;">${escapeHtml(sb.fixedPrompt || '')}</textarea>
                  </label>
                  <label style="display:flex;flex-direction:column;gap:2px;">
                    <span>摸鱼台独立后置画风/质量串（fixedPrompt_end）：</span>
                    <input id="fg_my_sb_fpe" class="fg-input" type="text" value="${escapeHtml(sb.fixedPromptEnd || '')}" style="font-family:monospace;font-size:11px;" />
                  </label>
                  <label style="display:flex;flex-direction:column;gap:2px;">
                    <span>摸鱼台独立预设负面词（negativePrompt）：</span>
                    <textarea id="fg_my_sb_np" class="fg-textarea" rows="2" style="font-family:monospace;font-size:11px;">${escapeHtml(sb.negativePrompt || '')}</textarea>
                  </label>
                  ${backend.mode === 'comfyui' ? `
                    <div style="font-weight:700;font-size:11.5px;margin-top:2px;">🧩 ComfyUI 独立参数覆写（留空 = 沿用智绘姬原值）</div>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;">
                      <label><span>步数 steps</span><input id="fg_my_sb_csteps" class="fg-input" type="text" value="${escapeHtml(sb.comfySteps || '')}" placeholder="如 28" /></label>
                      <label><span>CFG</span><input id="fg_my_sb_ccfg" class="fg-input" type="text" value="${escapeHtml(sb.comfyCfg || '')}" placeholder="如 5.5" /></label>
                      <label><span>采样器 sampler</span><input id="fg_my_sb_csampler" class="fg-input" type="text" value="${escapeHtml(sb.comfySampler || '')}" placeholder="如 euler_ancestral" /></label>
                      <label><span>调度器 scheduler</span><input id="fg_my_sb_csched" class="fg-input" type="text" value="${escapeHtml(sb.comfyScheduler || '')}" placeholder="如 karras" /></label>
                      <label><span>种子 seed（0=随机）</span><input id="fg_my_sb_cseed" class="fg-input" type="text" value="${escapeHtml(sb.comfySeed || '')}" placeholder="0 或固定种子" /></label>
                      <label><span>工作流 ID</span><input id="fg_my_sb_cwid" class="fg-input" type="text" value="${escapeHtml(sb.comfyWorkerId || '')}" placeholder="留空沿用" /></label>
                    </div>
                    <label><span>底模 MODEL_NAME（留空沿用）</span><input id="fg_my_sb_cmodel" class="fg-input" type="text" value="${escapeHtml(sb.comfyModel || '')}" /></label>
                    <label style="display:flex;flex-direction:column;gap:2px;">
                      <span>ComfyUI 正面质量预设（AQT_comfyui，可自由修改或清空）：</span>
                      <textarea id="fg_my_sb_caqt" class="fg-textarea" rows="2" style="font-family:monospace;font-size:11px;" placeholder="点上方「📥 读取智绘姬当前配置」自动带入...">${escapeHtml(sb.comfyAqt ?? '')}</textarea>
                    </label>
                    <label style="display:flex;flex-direction:column;gap:2px;">
                      <span>ComfyUI 负面质量预设（UCP_comfyui，可自由修改或清空）：</span>
                      <textarea id="fg_my_sb_cucp" class="fg-textarea" rows="2" style="font-family:monospace;font-size:11px;" placeholder="点上方「📥 读取智绘姬当前配置」自动带入...">${escapeHtml(sb.comfyUcp ?? '')}</textarea>
                    </label>
                  ` : `
                    <div style="font-weight:700;font-size:11.5px;margin-top:2px;">✨ NovelAI 独立参数覆写（留空 = 沿用智绘姬原值）</div>
                    <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;">
                      <label><span>模型</span>
                        <select id="fg_my_sb_nmodel" class="fg-select" style="width:100%;font-size:11px;">
                          <option value="" ${!sb.naiModel ? 'selected' : ''}>沿用智绘姬</option>
                          <option value="nai-diffusion-5-full" ${sb.naiModel === 'nai-diffusion-5-full' ? 'selected' : ''}>NAI V5 Full</option>
                          <option value="nai-diffusion-5-curated" ${sb.naiModel === 'nai-diffusion-5-curated' ? 'selected' : ''}>NAI V5 Curated</option>
                          <option value="nai-diffusion-4-5-full" ${sb.naiModel === 'nai-diffusion-4-5-full' ? 'selected' : ''}>NAI V4.5 Full</option>
                          <option value="nai-diffusion-4-5-curated" ${sb.naiModel === 'nai-diffusion-4-5-curated' ? 'selected' : ''}>NAI V4.5 Curated</option>
                          <option value="nai-diffusion-4-full" ${sb.naiModel === 'nai-diffusion-4-full' ? 'selected' : ''}>NAI V4 Full</option>
                        </select>
                      </label>
                      <label><span>步数 steps</span><input id="fg_my_sb_nsteps" class="fg-input" type="text" value="${escapeHtml(sb.naiSteps || '')}" placeholder="如 28" /></label>
                      <label><span>CFG (scale)</span><input id="fg_my_sb_nscale" class="fg-input" type="text" value="${escapeHtml(sb.naiScale || '')}" placeholder="如 5" /></label>
                      <label><span>CFG Rescale</span><input id="fg_my_sb_nrescale" class="fg-input" type="text" value="${escapeHtml(sb.naiCfgRescale || '')}" placeholder="如 0" /></label>
                      <label><span>采样器 sampler</span><input id="fg_my_sb_nsampler" class="fg-input" type="text" value="${escapeHtml(sb.naiSampler || '')}" placeholder="如 k_euler_ancestral" /></label>
                      <label><span>噪点表 schedule</span><input id="fg_my_sb_nsched" class="fg-input" type="text" value="${escapeHtml(sb.naiSchedule || '')}" placeholder="如 karras / none" /></label>
                      <label><span>种子 seed（0=随机）</span><input id="fg_my_sb_nseed" class="fg-input" type="text" value="${escapeHtml(sb.naiSeed || '')}" placeholder="0 或固定种子" /></label>
                      <label><span>AI 自动选位</span>
                        <select id="fg_my_sb_ncoords" class="fg-select" style="width:100%;font-size:11px;">
                          <option value="follow" ${sb.naiAiUseCoords === 'follow' ? 'selected' : ''}>沿用智绘姬</option>
                          <option value="false" ${sb.naiAiUseCoords === 'false' ? 'selected' : ''}>关闭（启用摸鱼台5×5坐标）</option>
                          <option value="true" ${sb.naiAiUseCoords === 'true' ? 'selected' : ''}>开启（AI自动选位）</option>
                        </select>
                      </label>
                      <label><span>NAI 负面预设 UCP</span>
                        <select id="fg_my_sb_nucp" class="fg-select" style="width:100%;font-size:11px;">
                          <option value="" ${!sb.naiUcp ? 'selected' : ''}>沿用智绘姬</option>
                          <option value="Heavy" ${sb.naiUcp === 'Heavy' ? 'selected' : ''}>Heavy</option>
                          <option value="Light" ${sb.naiUcp === 'Light' ? 'selected' : ''}>Light</option>
                          <option value="Human Focus" ${sb.naiUcp === 'Human Focus' ? 'selected' : ''}>Human Focus</option>
                          <option value="Furry Focus" ${sb.naiUcp === 'Furry Focus' ? 'selected' : ''}>Furry Focus</option>
                          <option value="None" ${sb.naiUcp === 'None' ? 'selected' : ''}>None（关闭）</option>
                        </select>
                      </label>
                      <label><span>NAI 自动质量词 AQT</span>
                        <select id="fg_my_sb_naqt" class="fg-select" style="width:100%;font-size:11px;">
                          <option value="follow" ${sb.naiAqt === 'follow' ? 'selected' : ''}>沿用智绘姬</option>
                          <option value="on" ${sb.naiAqt === 'on' ? 'selected' : ''}>开启</option>
                          <option value="off" ${sb.naiAqt === 'off' ? 'selected' : ''}>关闭</option>
                        </select>
                      </label>
                    </div>
                  `}
                </div>
              ` : ''}
            </div>
          </details>
        </div>

        <!-- RIGHT: LIVE GENERATION STAGE -->
        <div class="fg-my-stage-col">
          <div class="fg-my-stage">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
              <strong style="font-size:13px;">🖼️ 摸鱼出图区</strong>
              <div style="display:flex;gap:5px;align-items:center;">
                <select id="fg_my_aspect_sel" class="fg-select" style="font-size:11px;padding:3px 7px;">
                  ${MOYUTAI_ASPECTS.map((a) => `<option value="${a.id}" ${moyutaiState.aspectId === a.id ? 'selected' : ''}>${a.label}</option>`).join('')}
                </select>
                <button type="button" class="fg-btn sm sec" id="fg_my_blur_toggle" title="一键防社死模糊当前成图">${moyutaiState.blurResult ? '👁️ 取消打码' : '🙈 打码'}</button>
              </div>
            </div>

            <div class="fg-my-frame ${moyutaiState.blurResult ? 'is-blurred' : ''}" id="fg_my_frame">
              ${moyutaiCurrentImage && moyutaiCurrentImage.imageData ? `
                <img id="fg_my_result_img" src="${escapeHtml(moyutaiCurrentImage.imageData)}" alt="摸鱼台成图" />
              ` : `
                <div style="text-align:center;padding:24px 16px;color:#cbd5e1;font-size:12px;line-height:1.7;">
                  <div style="font-size:28px;margin-bottom:6px;">🎨</div>
                  <div>左侧像拼积木一样挑好角色、站位与动作</div>
                  <div>点下方按钮直连 <b>智绘姬</b> 出图，<b>零 LLM 消耗</b></div>
                  <div style="opacity:.72;font-size:11px;margin-top:4px;">当前检测：${backend.available ? `✅ 智绘姬已就绪（${escapeHtml(backend.mode)}${backend.model ? ' · ' + escapeHtml(backend.model) : ''}）` : '⚠️ 未检测到智绘姬扩展（仍可拼词复制）'}</div>
                </div>
              `}
            </div>

            <button type="button" class="fg-my-gen-btn" id="fg_my_gen_btn" ${moyutaiGenerating ? 'disabled' : ''}>
              ${moyutaiGenerating ? '⏳ 智绘姬绘图中（不消耗 LLM）...' : (moyutaiCurrentImage ? '✨ 再来一张（直连智绘姬）' : '🎨 直连智绘姬生成（免 LLM）')}
            </button>

            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="fg-btn sm sec" id="fg_my_copy_prompt" style="flex:1;">📋 复制纯英文提示词</button>
              ${moyutaiCurrentImage && moyutaiCurrentImage.imageData ? `<button type="button" class="fg-btn sm sec" id="fg_my_dl_img" style="flex:1;">💾 下载原图 PNG</button>` : ''}
            </div>

            ${moyutaiGenStatus ? `<div style="font-size:11.5px;line-height:1.45;color:var(--fg-text);opacity:.88;">${escapeHtml(moyutaiGenStatus)}</div>` : ''}

            ${moyutaiHistory.length ? `
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:600;margin-bottom:4px;">
                  <span>🕒 本次摸鱼画廊（${moyutaiHistory.length}/12 · 点击回看并恢复积木）</span>
                  <button type="button" class="fg-btn sm sec" id="fg_my_hist_clear" style="padding:1px 6px;font-size:10px;">清空</button>
                </div>
                <div class="fg-my-hist">
                  ${moyutaiHistory.map((h, hi) => `
                    <div class="fg-my-hitem ${moyutaiCurrentImage === h ? 'active' : ''}" data-hi="${hi}" title="${escapeHtml(h.label || '')}">
                      <img src="${escapeHtml(h.imageData)}" alt="历史图${hi + 1}" style="${moyutaiState.blurResult ? 'filter:blur(12px);' : ''}" />
                    </div>`).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      </div>

      ${moyutaiPickerOpen ? (() => {
        const slice = moyutaiPickerItems.slice((moyutaiPickerPage - 1) * pickerPageSize, moyutaiPickerPage * pickerPageSize);
        return `
          <div class="fg-egg-detail-mask" id="fg_my_picker_mask">
            <div class="fg-egg-detail-sheet" style="max-width:660px;max-height:84vh;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <strong style="font-size:13.5px;">🖼️ 挑选情景 / 韩网图包卡片（共命中 ${moyutaiPickerItems.length} 张 · 默认防社死模糊）</strong>
                <button type="button" class="fg-btn sm sec" id="fg_my_picker_close">✕ 关闭</button>
              </div>
              <div style="display:flex;gap:6px;">
                <input id="fg_my_picker_q" class="fg-input" type="text" value="${escapeHtml(moyutaiPickerQuery)}" placeholder="搜索标题、分类或关键词（如：公主抱、和室、比心、骑乘、睡衣）..." />
                <button type="button" class="fg-btn sm" id="fg_my_picker_go">搜</button>
              </div>
              <div class="fg-my-picker-grid">
                ${slice.map((it, si) => {
                  const obj = eggRowToObj(it.mf, it.row);
                  const globalIdx = (moyutaiPickerPage - 1) * pickerPageSize + si;
                  return `
                    <div style="border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;background:#fff;display:flex;flex-direction:column;">
                      ${obj.thumbUrl ? `
                        <div class="fg-my-pk-img" style="position:relative;aspect-ratio:3/4;background:#0f172a;overflow:hidden;cursor:pointer;">
                          <img src="${escapeHtml(obj.thumbUrl)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;filter:blur(18px) brightness(.75);transition:filter .2s;" />
                          <span style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:rgba(15,23,42,.8);color:#fff;font-size:10.5px;padding:3px 8px;border-radius:999px;">点击看图</span>
                        </div>` : ''}
                      <div style="padding:6px 7px;display:flex;flex-direction:column;gap:4px;">
                        <div style="font-size:11.5px;font-weight:700;color:#0f172a;line-height:1.3;">${escapeHtml(obj.title)}</div>
                        <div style="font-size:10px;color:#64748b;">作者：${escapeHtml(obj.authors)}</div>
                        <button type="button" class="fg-btn sm green fg-my-pk-choose" data-gi="${globalIdx}" style="width:100%;padding:4px 6px;font-size:11px;">＋ 装入积木</button>
                      </div>
                    </div>`;
                }).join('')}
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px;font-size:11.5px;">
                <button type="button" class="fg-btn sm sec" id="fg_my_pk_prev" ${moyutaiPickerPage <= 1 ? 'disabled' : ''}>‹ 上页</button>
                <span>第 ${moyutaiPickerPage} / ${pickerTotalP} 页</span>
                <button type="button" class="fg-btn sm sec" id="fg_my_pk_next" ${moyutaiPickerPage >= pickerTotalP ? 'disabled' : ''}>下页 ›</button>
              </div>
            </div>
          </div>`;
      })() : ''}

      ${moyutaiLightboxOpen && moyutaiCurrentImage && moyutaiCurrentImage.imageData ? `
        <div class="fg-egg-detail-mask" id="fg_my_lb_mask" style="align-items:center;">
          <div style="position:relative;max-width:94vw;max-height:92vh;display:flex;flex-direction:column;align-items:center;gap:8px;">
            <img src="${escapeHtml(moyutaiCurrentImage.imageData)}" style="max-width:92vw;max-height:84vh;border-radius:12px;box-shadow:0 20px 50px rgba(0,0,0,.6);" />
            <button type="button" class="fg-btn sm sec" id="fg_my_lb_close">✕ 关闭大图</button>
          </div>
        </div>
      ` : ''}
    `;

    // ---- Reusable partial binders (prevent full re-render IME breakage!) ----
    function bindCharHitRows(rootEl) {
      if (!rootEl) return;
      rootEl.querySelectorAll('.fg-my-add-char').forEach((el) => {
        el.addEventListener('click', async () => {
          await moyutaiAddCharByIndex(Number(el.dataset.cidx));
          moyutaiCharQuery = '';
          renderMoyutaiTab();
        });
      });
    }
    function bindOutfitHitRows(rootEl) {
      if (!rootEl) return;
      rootEl.querySelectorAll('.fg-my-add-outfit').forEach((el) => {
        el.addEventListener('click', async () => {
          const idx = Number(el.dataset.oidx);
          const o = outfits[idx];
          if (!o) return;
          const omap = await fetchOutfitContentsByIndices([idx]);
          const tags = moyutaiParseOutfitPrompt(omap.get(idx) || o[3] || '');
          if (tags) {
            moyutaiState.outfitSlot = { name: String(o[0] || ''), tags, source: '同人服装库' };
            moyutaiState.manualPromptOverride = '';
            moyutaiOutfitQuery = '';
            moyutaiSaveState();
            renderMoyutaiTab();
          }
        });
      });
    }
    function bindTagBankPickBtns(rootEl) {
      if (!rootEl) return;
      rootEl.querySelectorAll('.fg-my-tb-pick').forEach((btn) => {
        btn.addEventListener('click', () => {
          const en = String(btn.dataset.en || '').trim();
          if (!en) return;
          let targetArr = moyutaiState.customTags;
          if (moyutaiTagBankTarget && moyutaiTagBankTarget.startsWith('char_')) {
            const ci = Number(moyutaiTagBankTarget.slice(5));
            if (moyutaiState.chars[ci]) {
              if (!Array.isArray(moyutaiState.chars[ci].customTags)) moyutaiState.chars[ci].customTags = [];
              targetArr = moyutaiState.chars[ci].customTags;
            }
          }
          if (!targetArr.some((t) => String(t.inner || '').toLowerCase() === en.toLowerCase())) {
            targetArr.push({ inner: en, weight: 1, enabled: true });
            moyutaiState.manualPromptOverride = '';
            moyutaiSaveState();
            renderMoyutaiTab();
          }
        });
      });
    }

    bindCharHitRows(pane);
    bindOutfitHitRows(pane);
    bindTagBankPickBtns(pane);

    // ---- Top & Block 1 Events ----
    pane.querySelector('#fg_my_sync_cloud')?.addEventListener('click', moyutaiSyncAllCloudPacksAndDict);
    pane.querySelector('#fg_my_gacha_all')?.addEventListener('click', async () => {
      if (!moyutaiState.chars.length) {
        const gl = await moyutaiImportFromGreenlight();
        if (!gl) await moyutaiRollRandomChar();
      }
      const card = await moyutaiRollSceneCard();
      if (card) moyutaiState.sceneCard = card;
      moyutaiState.manualPromptOverride = '';
      moyutaiSaveState();
      renderMoyutaiTab();
    });

    const charSearchEl = pane.querySelector('#fg_my_char_search');
    if (charSearchEl) {
      charSearchEl.addEventListener('input', () => {
        clearTimeout(moyutaiCharSearchTimer);
        moyutaiCharSearchTimer = setTimeout(() => {
          moyutaiCharQuery = charSearchEl.value;
          const box = pane.querySelector('#fg_my_char_hits');
          if (box) { box.innerHTML = moyutaiRenderCharHitsHtml(); bindCharHitRows(box); }
        }, 160);
      });
    }
    pane.querySelector('#fg_my_char_from_gl')?.addEventListener('click', async () => {
      const n = await moyutaiImportFromGreenlight();
      if (!n) { try { if (topWin.toastr) topWin.toastr.info('当前酒馆暂无绿灯命中角色，可点「🎲 随机主角」或搜索添加'); } catch {} }
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_my_char_rand')?.addEventListener('click', async () => {
      await moyutaiRollRandomChar();
      renderMoyutaiTab();
    });
    pane.querySelectorAll('.fg-my-strip-outfit').forEach((chk) => {
      chk.addEventListener('change', () => {
        const ci = Number(chk.dataset.ci);
        if (moyutaiState.chars[ci]) {
          moyutaiState.chars[ci].stripDefaultOutfit = chk.checked;
          moyutaiState.manualPromptOverride = '';
          moyutaiSaveState();
          renderMoyutaiTab();
        }
      });
    });
    pane.querySelectorAll('.fg-my-pos-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ci = Number(btn.dataset.ci);
        moyutaiOpenGridCharIdx = moyutaiOpenGridCharIdx === ci ? -1 : ci;
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('.fg-my-set-pos').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ci = Number(btn.dataset.ci);
        if (!moyutaiState.chars[ci]) return;
        const xStr = btn.dataset.x;
        const yStr = btn.dataset.y;
        moyutaiState.chars[ci].center = (xStr !== '' && yStr !== '') ? [Number(xStr), Number(yStr)] : null;
        moyutaiState.manualPromptOverride = '';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelectorAll('.fg-my-char-uc').forEach((inp) => {
      inp.addEventListener('input', () => {
        const ci = Number(inp.dataset.ci);
        if (!moyutaiState.chars[ci]) return;
        moyutaiState.chars[ci].uc = inp.value;
        moyutaiState.manualPromptOverride = '';
        moyutaiSaveState();
        moyutaiSyncPromptBoxInPlace(pane);
      });
    });
    pane.querySelectorAll('.fg-my-rm-char').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ci = Number(btn.dataset.ci);
        moyutaiState.chars.splice(ci, 1);
        if (moyutaiOpenGridCharIdx === ci) moyutaiOpenGridCharIdx = -1;
        moyutaiState.manualPromptOverride = '';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });

    // ---- Block 2: Scene & Token Pill Edits ----
    pane.querySelector('#fg_my_src_filter')?.addEventListener('change', (ev) => {
      moyutaiState.sceneSourceFilter = ev.target.value; moyutaiSaveState(); renderMoyutaiTab();
    });
    pane.querySelector('#fg_my_nsfw_filter')?.addEventListener('change', (ev) => {
      moyutaiState.sceneNsfwMode = ev.target.value; moyutaiSaveState(); renderMoyutaiTab();
    });
    pane.querySelector('#fg_my_scene_roll')?.addEventListener('click', async () => {
      const card = await moyutaiRollSceneCard();
      if (!card) { try { if (topWin.toastr) topWin.toastr.warning('当前筛选下未找到卡片，请先点「☁️ 一键拉取词库」或切换来源'); } catch {} return; }
      moyutaiState.sceneCard = card;
      moyutaiState.manualPromptOverride = '';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_my_scene_clear')?.addEventListener('click', () => {
      moyutaiState.sceneCard = null;
      moyutaiState.manualPromptOverride = '';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_my_scene_pick')?.addEventListener('click', async () => {
      moyutaiPickerOpen = true;
      moyutaiPickerPage = 1;
      await moyutaiLoadPickerItems();
      renderMoyutaiTab();
    });

    const getTokListByKey = (gk) => {
      if (gk === 'global_custom') return moyutaiState.customTags;
      if (gk && gk.startsWith('char_custom_')) {
        const ci = Number(gk.slice(12));
        return moyutaiState.chars[ci] ? moyutaiState.chars[ci].customTags : null;
      }
      if (!moyutaiState.sceneCard) return null;
      if (gk === 'main') return moyutaiState.sceneCard.mainTokens;
      if (gk && gk.startsWith('char_')) return (moyutaiState.sceneCard.charTokenGroups || [])[Number(gk.slice(5))] || null;
      return null;
    };
    pane.querySelectorAll('.fg-my-tok-x').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gk = btn.dataset.gk;
        const list = getTokListByKey(gk);
        const ti = Number(btn.dataset.ti);
        if (list && list[ti]) {
          if (gk === 'global_custom' || (gk && gk.startsWith('char_custom_'))) {
            list.splice(ti, 1);
          } else {
            list[ti].enabled = list[ti].enabled === false;
          }
          moyutaiState.manualPromptOverride = '';
          moyutaiSaveState();
          renderMoyutaiTab();
        }
      });
    });
    pane.querySelectorAll('.fg-my-tok-w').forEach((btn) => {
      btn.addEventListener('click', () => {
        const list = getTokListByKey(btn.dataset.gk);
        const ti = Number(btn.dataset.ti);
        if (list && list[ti]) {
          const curW = Number(list[ti].weight) || 1;
          const curIdx = MOYUTAI_WEIGHT_STEPS.findIndex((w) => Math.abs(w - curW) < 0.05);
          list[ti].weight = MOYUTAI_WEIGHT_STEPS[(curIdx + 1) % MOYUTAI_WEIGHT_STEPS.length];
          moyutaiState.manualPromptOverride = '';
          moyutaiSaveState();
          renderMoyutaiTab();
        }
      });
    });

    // ---- Block 3: Chinese Danbooru Tag Bank (partial update, zero IME interruption!) ----
    pane.querySelector('#fg_my_tb_target')?.addEventListener('change', (ev) => {
      moyutaiTagBankTarget = ev.target.value;
    });
    pane.querySelectorAll('.fg-my-tb-cat').forEach((btn) => {
      btn.addEventListener('click', () => {
        moyutaiTagBankCat = Number(btn.dataset.cid);
        moyutaiTagBankQuery = '';
        const inp = pane.querySelector('#fg_my_tb_search');
        if (inp) inp.value = '';
        pane.querySelectorAll('.fg-my-tb-cat').forEach((b) => b.classList.toggle('active', Number(b.dataset.cid) === moyutaiTagBankCat));
        const box = pane.querySelector('#fg_my_tb_hits');
        if (box) { box.innerHTML = moyutaiRenderTagBankHitsHtml(); bindTagBankPickBtns(box); }
      });
    });
    const tbSearchEl = pane.querySelector('#fg_my_tb_search');
    if (tbSearchEl) {
      tbSearchEl.addEventListener('input', () => {
        clearTimeout(moyutaiTagBankSearchTimer);
        moyutaiTagBankSearchTimer = setTimeout(() => {
          moyutaiTagBankQuery = tbSearchEl.value;
          const box = pane.querySelector('#fg_my_tb_hits');
          if (box) { box.innerHTML = moyutaiRenderTagBankHitsHtml(); bindTagBankPickBtns(box); }
        }, 150);
      });
    }

    // ---- Block 4: Outfit & Moods ----
    const outfitSearchEl = pane.querySelector('#fg_my_outfit_search');
    if (outfitSearchEl) {
      outfitSearchEl.addEventListener('input', () => {
        clearTimeout(moyutaiOutfitSearchTimer);
        moyutaiOutfitSearchTimer = setTimeout(() => {
          moyutaiOutfitQuery = outfitSearchEl.value;
          const box = pane.querySelector('#fg_my_outfit_hits');
          if (box) { box.innerHTML = moyutaiRenderOutfitHitsHtml(); bindOutfitHitRows(box); }
        }, 160);
      });
    }
    pane.querySelector('#fg_my_outfit_rand')?.addEventListener('click', async () => { await moyutaiRollRandomOutfit(); renderMoyutaiTab(); });
    pane.querySelector('#fg_my_outfit_clear')?.addEventListener('click', () => { moyutaiState.outfitSlot = null; moyutaiState.manualPromptOverride = ''; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelectorAll('.fg-my-mood').forEach((btn) => {
      if (btn.classList.contains('fg-my-tb-cat')) return;
      btn.addEventListener('click', () => {
        const mid = btn.dataset.mid;
        const arr = Array.isArray(moyutaiState.selectedMoods) ? moyutaiState.selectedMoods.slice() : [];
        const i = arr.indexOf(mid);
        if (i >= 0) arr.splice(i, 1); else arr.push(mid);
        moyutaiState.selectedMoods = arr;
        moyutaiState.manualPromptOverride = '';
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
    pane.querySelector('#fg_my_comp_roll')?.addEventListener('click', async () => {
      const c = await moyutaiRollCompCard();
      if (!c) { try { if (topWin.toastr) topWin.toastr.info('尚未安装「凉夏之夜 · 构图风格」包，请先点「☁️ 同步词库」'); } catch {} return; }
      moyutaiState.compCard = c;
      moyutaiState.manualPromptOverride = '';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_my_comp_clear')?.addEventListener('click', () => { moyutaiState.compCard = null; moyutaiState.manualPromptOverride = ''; moyutaiSaveState(); renderMoyutaiTab(); });

    // ---- Block 5: Advanced ----
    pane.querySelector('#fg_my_adv_box')?.addEventListener('toggle', (ev) => { moyutaiState.showAdvanced = Boolean(ev.target.open); moyutaiSaveState(); });
    pane.querySelector('#fg_my_div_mode')?.addEventListener('change', (ev) => { moyutaiState.useNaiDivideRoles = ev.target.value; moyutaiState.manualPromptOverride = ''; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_my_reset_manual')?.addEventListener('click', () => { moyutaiState.manualPromptOverride = ''; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_my_extra_input')?.addEventListener('input', (ev) => {
      moyutaiState.customExtraPrompt = ev.target.value;
      moyutaiState.manualPromptOverride = '';
      moyutaiSaveState();
      moyutaiSyncPromptBoxInPlace(pane);
    });
    pane.querySelector('#fg_my_final_prompt')?.addEventListener('input', (ev) => {
      moyutaiState.manualPromptOverride = ev.target.value;
      moyutaiSaveState();
    });
    pane.querySelector('#fg_my_neg_input')?.addEventListener('input', (ev) => {
      moyutaiState.customNegative = ev.target.value;
      moyutaiSaveState();
    });

    // ---- Block 6: Chatu8 Style & Parameter Sandbox Events ----
    pane.querySelector('#fg_my_sandbox_box')?.addEventListener('toggle', (ev) => {
      moyutaiState.showSandbox = Boolean(ev.target.open); moyutaiSaveState();
    });
    pane.querySelector('#fg_my_sb_mode')?.addEventListener('change', (ev) => {
      moyutaiState.sandbox.mode = ev.target.value;
      if (moyutaiState.sandbox.mode === 'preset' && !moyutaiState.sandbox.presetId && chatu8Snap && chatu8Snap.presetNames.length) {
        moyutaiState.sandbox.presetId = chatu8Snap.activePresetId || chatu8Snap.presetNames[0];
      }
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_my_sb_pull')?.addEventListener('click', () => {
      const snap = moyutaiReadChatu8Snapshot();
      if (!snap) { try { if (topWin.toastr) topWin.toastr.warning('未检测到智绘姬配置'); } catch {} return; }
      moyutaiState.sandbox = {
        ...moyutaiState.sandbox,
        mode: 'custom',
        presetId: snap.activePresetId,
        fixedPrompt: snap.fixedPrompt,
        fixedPromptEnd: snap.fixedPromptEnd,
        negativePrompt: snap.negativePrompt,
        naiModel: snap.naiModel,
        naiSteps: snap.naiSteps,
        naiScale: snap.naiScale,
        naiCfgRescale: snap.naiCfgRescale,
        naiSampler: snap.naiSampler,
        naiSchedule: snap.naiSchedule,
        naiSeed: snap.naiSeed,
        naiUcp: snap.naiUcp,
        naiAqt: snap.naiAqt,
        naiAiUseCoords: snap.naiAiUseCoords,
        comfySteps: snap.comfySteps,
        comfyCfg: snap.comfyCfg,
        comfySampler: snap.comfySampler,
        comfyScheduler: snap.comfyScheduler,
        comfySeed: snap.comfySeed,
        comfyModel: snap.comfyModel,
        comfyWorkerId: snap.comfyWorkerId,
        comfyAqt: snap.comfyAqt,
        comfyUcp: snap.comfyUcp,
      };
      moyutaiState.showSandbox = true;
      moyutaiSaveState();
      try { if (topWin.toastr) topWin.toastr.success(`已只读拷贝智绘姬「${snap.activePresetId}」画风与参数到摸鱼台（不影响智绘姬原设置）`); } catch {}
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_my_sb_reset')?.addEventListener('click', () => {
      moyutaiState.sandbox.mode = 'follow';
      moyutaiSaveState();
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_my_sb_preset_sel')?.addEventListener('change', (ev) => {
      moyutaiState.sandbox.presetId = ev.target.value; moyutaiSaveState(); renderMoyutaiTab();
    });
    const bindSbField = (sel, key, evtName = 'input') => {
      pane.querySelector(sel)?.addEventListener(evtName, (ev) => {
        moyutaiState.sandbox[key] = ev.target.value;
        moyutaiSaveState();
      });
    };
    bindSbField('#fg_my_sb_fp', 'fixedPrompt');
    bindSbField('#fg_my_sb_fpe', 'fixedPromptEnd');
    bindSbField('#fg_my_sb_np', 'negativePrompt');
    bindSbField('#fg_my_sb_nmodel', 'naiModel', 'change');
    bindSbField('#fg_my_sb_nsteps', 'naiSteps');
    bindSbField('#fg_my_sb_nscale', 'naiScale');
    bindSbField('#fg_my_sb_nrescale', 'naiCfgRescale');
    bindSbField('#fg_my_sb_nsampler', 'naiSampler');
    bindSbField('#fg_my_sb_nsched', 'naiSchedule');
    bindSbField('#fg_my_sb_nseed', 'naiSeed');
    bindSbField('#fg_my_sb_ncoords', 'naiAiUseCoords', 'change');
    bindSbField('#fg_my_sb_nucp', 'naiUcp', 'change');
    bindSbField('#fg_my_sb_naqt', 'naiAqt', 'change');
    bindSbField('#fg_my_sb_csteps', 'comfySteps');
    bindSbField('#fg_my_sb_ccfg', 'comfyCfg');
    bindSbField('#fg_my_sb_csampler', 'comfySampler');
    bindSbField('#fg_my_sb_csched', 'comfyScheduler');
    bindSbField('#fg_my_sb_cseed', 'comfySeed');
    bindSbField('#fg_my_sb_cwid', 'comfyWorkerId');
    bindSbField('#fg_my_sb_cmodel', 'comfyModel');
    bindSbField('#fg_my_sb_caqt', 'comfyAqt');
    bindSbField('#fg_my_sb_cucp', 'comfyUcp');

    // ---- Right Stage ----
    pane.querySelector('#fg_my_aspect_sel')?.addEventListener('change', (ev) => { moyutaiState.aspectId = ev.target.value; moyutaiSaveState(); });
    pane.querySelector('#fg_my_blur_toggle')?.addEventListener('click', () => { moyutaiState.blurResult = !moyutaiState.blurResult; moyutaiSaveState(); renderMoyutaiTab(); });
    pane.querySelector('#fg_my_gen_btn')?.addEventListener('click', moyutaiGenerateViaChatu8);
    pane.querySelector('#fg_my_copy_prompt')?.addEventListener('click', async () => {
      const txt = moyutaiGetEffectivePrompt().prompt;
      const ok = await moyutaiCopyTextSafe(txt);
      try {
        if (topWin.toastr) {
          if (ok) topWin.toastr.success('已复制最终纯英文提示词（不含任何中文释义）');
          else topWin.toastr.warning('自动复制受限，请展开「5. 进阶精修」手动全选复制');
        }
      } catch {}
    });
    pane.querySelector('#fg_my_dl_img')?.addEventListener('click', () => {
      if (!moyutaiCurrentImage || !moyutaiCurrentImage.imageData) return;
      const a = topDoc.createElement('a');
      a.href = moyutaiCurrentImage.imageData;
      a.download = `moyutai_${Date.now()}.png`;
      a.click();
    });
    pane.querySelector('#fg_my_result_img')?.addEventListener('click', () => {
      if (moyutaiState.blurResult) { moyutaiState.blurResult = false; moyutaiSaveState(); renderMoyutaiTab(); return; }
      moyutaiLightboxOpen = true;
      renderMoyutaiTab();
    });
    pane.querySelector('#fg_my_lb_close')?.addEventListener('click', () => { moyutaiLightboxOpen = false; renderMoyutaiTab(); });
    pane.querySelector('#fg_my_lb_mask')?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'fg_my_lb_mask') { moyutaiLightboxOpen = false; renderMoyutaiTab(); } });
    pane.querySelector('#fg_my_hist_clear')?.addEventListener('click', () => { moyutaiHistory = []; renderMoyutaiTab(); });
    pane.querySelectorAll('.fg-my-hitem').forEach((el) => {
      el.addEventListener('click', async () => {
        const h = moyutaiHistory[Number(el.dataset.hi)];
        if (!h) return;
        moyutaiCurrentImage = h;
        if (h.snapshot) {
          moyutaiState = moyutaiNormalizeState(JSON.parse(JSON.stringify(h.snapshot)));
          await moyutaiHydrateCharContents(moyutaiState.chars);
          moyutaiSaveState();
        }
        renderMoyutaiTab();
      });
    });

    // ---- Picker Modal ----
    pane.querySelector('#fg_my_picker_close')?.addEventListener('click', () => { moyutaiPickerOpen = false; renderMoyutaiTab(); });
    pane.querySelector('#fg_my_picker_mask')?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'fg_my_picker_mask') { moyutaiPickerOpen = false; renderMoyutaiTab(); } });
    const pkQ = pane.querySelector('#fg_my_picker_q');
    const runPickerSearch = async () => {
      moyutaiPickerQuery = pkQ ? pkQ.value : '';
      moyutaiPickerPage = 1;
      await moyutaiLoadPickerItems();
      renderMoyutaiTab();
    };
    pane.querySelector('#fg_my_picker_go')?.addEventListener('click', runPickerSearch);
    pkQ?.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); runPickerSearch(); } });
    pane.querySelector('#fg_my_pk_prev')?.addEventListener('click', () => { if (moyutaiPickerPage > 1) { moyutaiPickerPage--; renderMoyutaiTab(); } });
    pane.querySelector('#fg_my_pk_next')?.addEventListener('click', () => { if (moyutaiPickerPage < pickerTotalP) { moyutaiPickerPage++; renderMoyutaiTab(); } });
    pane.querySelectorAll('.fg-my-pk-img').forEach((wrap) => {
      wrap.addEventListener('click', () => {
        const im = wrap.querySelector('img');
        const sp = wrap.querySelector('span');
        if (!im) return;
        const isBlurred = im.style.filter.includes('blur');
        im.style.filter = isBlurred ? 'none' : 'blur(18px) brightness(.75)';
        if (sp) sp.style.display = isBlurred ? 'none' : 'block';
      });
    });
    pane.querySelectorAll('.fg-my-pk-choose').forEach((btn) => {
      btn.addEventListener('click', () => {
        const it = moyutaiPickerItems[Number(btn.dataset.gi)];
        if (!it) return;
        moyutaiState.sceneCard = moyutaiEggObjToSceneCard(eggRowToObj(it.mf, it.row));
        moyutaiState.manualPromptOverride = '';
        moyutaiPickerOpen = false;
        moyutaiSaveState();
        renderMoyutaiTab();
      });
    });
  }
