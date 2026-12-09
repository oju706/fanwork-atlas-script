import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

function loadAtlas() {
  const modPath = path.resolve(__dirname, '../src/fanwork-atlas.js');
  delete require.cache[modPath];
  globalThis.window = {
    location: { href: 'http://127.0.0.1:8000/' },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    document: {
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ style: {}, setAttribute: () => {}, appendChild: () => {}, addEventListener: () => {}, querySelector: () => null, querySelectorAll: () => [] }),
      head: { appendChild: () => {} },
      body: { appendChild: () => {} },
      addEventListener: () => {},
    },
  };
  globalThis.document = globalThis.window.document;
  return require(modPath);
}

test('moyutaiParseCharPrompt strips default outfit when stripDefaultOutfit=true and keeps it when false', () => {
  const api = loadAtlas();
  const sample5Line = [
    '企业，角色的tag是enterprise_(azur_lane)，作品名是azur_lane。',
    '角色的外貌tag是very_long_hair, white_hair, grey_hair, blue_eyes。',
    '角色的身材tag是large_breasts。',
    '原作的服装tag是white_peaked_cap, sleeveless_shirt, black_skirt, long_coat。',
    '角色性别：女。',
  ].join('\n');

  const stripped = api.moyutaiParseCharPrompt(sample5Line, ['企业', [], ['碧蓝航线'], '', 1], true);
  assert.equal(stripped.gender, 'female');
  assert.equal(stripped.ctag, 'enterprise_(azur_lane)');
  assert.match(stripped.prompt, /enterprise_\(azur_lane\)/);
  assert.match(stripped.prompt, /white_hair/);
  assert.match(stripped.prompt, /large_breasts/);
  assert.doesNotMatch(stripped.prompt, /white_peaked_cap|long_coat/, '默认服必须被精准剥离');

  const kept = api.moyutaiParseCharPrompt(sample5Line, ['企业', [], ['碧蓝航线'], '', 1], false);
  assert.match(kept.prompt, /white_peaked_cap/);
  assert.match(kept.prompt, /long_coat/);
});

test('tagZhSplitTokens preserves NAI weight blocks and splits inner commas cleanly', () => {
  const api = loadAtlas();
  const toks = api.tagZhSplitTokens('1.5::upper body, volumetric lighting::, {smile}, target#princess carry');
  assert.equal(toks.length, 4);
  assert.equal(toks[0].inner, 'upper body');
  assert.equal(toks[0].weight, 1.5);
  assert.equal(toks[1].inner, 'volumetric lighting');
  assert.equal(toks[1].weight, 1.5);
  assert.equal(toks[2].inner, 'smile');
  assert.equal(toks[3].inner, 'target#princess carry');
});

test('moyutaiAssemblePrompt outputs strictly English prompt in both NAI divide-roles and flat modes', () => {
  const api = loadAtlas();
  const state = {
    chars: [
      {
        idx: 0, name: '企业', work: '碧蓝航线', gender: 'female', ctag: 'enterprise_(azur_lane)',
        stripDefaultOutfit: true,
        _rawContent: '企业，角色的tag是enterprise_(azur_lane)，作品名是azur_lane。\n角色的外貌tag是white_hair, blue_eyes。\n角色的身材tag是large_breasts。\n原作的服装tag是long_coat。\n角色性别：女。',
      },
      {
        idx: 1, name: '贝尔法斯特', work: '碧蓝航线', gender: 'female', ctag: 'belfast_(azur_lane)',
        stripDefaultOutfit: true,
        _rawContent: '贝尔法斯特，角色的tag是belfast_(azur_lane)，作品名是azur_lane。\n角色的外貌tag是long_hair, white_hair, blue_eyes。\n角色的身材tag是large_breasts。\n原作的服装tag是maid_headdress。\n角色性别：女。',
      },
    ],
    sceneCard: {
      mainTokens: [
        { inner: 'night', weight: 1, enabled: true },
        { inner: 'city', weight: 1.2, enabled: true },
        { inner: 'removed_tag', weight: 1, enabled: false },
      ],
      charTokenGroups: [
        [{ inner: 'smile', weight: 1, enabled: true }, { inner: 'target#princess carry', weight: 1, enabled: true }],
        [{ inner: 'flying', weight: 1, enabled: true }, { inner: 'source#princess carry', weight: 1, enabled: true }],
      ],
    },
    outfitSlot: { name: '蕾丝连衣裙', tags: 'white dress, lace trim' },
    selectedMoods: ['volumetric_lighting'],
    compCard: null,
    customExtraPrompt: 'starry sky',
    useNaiDivideRoles: 'auto',
  };

  // 1. NAI v5 backend -> native chatu8 divide-roles format
  const naiRes = api.moyutaiAssemblePrompt(state, { available: true, mode: 'novelai', isNaiV4Plus: true });
  assert.equal(naiRes.mode, 'nai_divide');
  assert.match(naiRes.prompt, /^Scene Composition: 2girls, night, 1\.2::city::, volumetric lighting, starry sky;/);
  assert.match(naiRes.prompt, /Character 1 Prompt: girl, enterprise_\(azur_lane\), white_hair, blue_eyes, large_breasts, white dress, lace trim, smile, target#princess carry;/);
  assert.match(naiRes.prompt, /Character 2 Prompt: girl, belfast_\(azur_lane\), long_hair, white_hair, blue_eyes, large_breasts, flying, source#princess carry;/);
  assert.doesNotMatch(naiRes.prompt, /removed_tag|long_coat|maid_headdress/, '禁用词条和默认服绝不出现');
  assert.doesNotMatch(naiRes.prompt, /[\u4e00-\u9fff]/, '发送给生图的最终提示词绝不能混入中文');

  // 2. ComfyUI backend -> auto comfy_sd syntax (converts NAI weights to (tag:1.2) and strips target#/source#)
  const comfyRes = api.moyutaiAssemblePrompt(state, { available: true, mode: 'comfyui', isNaiV4Plus: false, isComfyOrSd: true });
  assert.equal(comfyRes.mode, 'comfy_sd');
  assert.doesNotMatch(comfyRes.prompt, /Scene Composition:/);
  assert.match(comfyRes.prompt, /\(city:1\.2\)/);
  assert.doesNotMatch(comfyRes.prompt, /target#|source#/);
  assert.match(comfyRes.prompt, /princess carry/);
  assert.doesNotMatch(comfyRes.prompt, /[\u4e00-\u9fff]/);
});

test('moyutaiConvertPromptForComfyOrSd converts NAI weights, strips interaction prefixes, escapes parens, and keeps LoRA', () => {
  const api = loadAtlas();
  const out = api.moyutaiConvertPromptForComfyOrSd(
    'enterprise_(azur_lane), 1.25::upper body, volumetric lighting::, target#princess carry, <lora:my_style:0.8>'
  );
  assert.match(out, /enterprise_\\\(azur_lane\\\)/);
  assert.match(out, /\(upper body:1\.25\)/);
  assert.match(out, /\(volumetric lighting:1\.25\)/);
  assert.match(out, /princess carry/);
  assert.doesNotMatch(out, /target#/);
  assert.match(out, /<lora:my_style:0\.8>/);
});

test('moyutaiApplyChatu8SandboxOverrides isolates style/params and restores original Chatu8 config 100% identically', () => {
  const api = loadAtlas();
  const origConf = {
    mode: 'novelai',
    novelaiApi: 'SECRET_KEY_UNTOUCHED',
    yusheid_novelai: '我的主画风',
    yusheid_comfyui: '默认',
    randomYushe: true,
    novelaimode: 'nai-diffusion-5-full',
    novelai_steps: '28',
    nai3Scale: '5',
    AI_use_coords: true,
    comfyui_steps: '24',
    cfg_comfyui: '6',
    AQT_comfyui: 'best quality',
    UCP_comfyui: 'lowres, bad anatomy',
    yushe: {
      '我的主画风': { fixedPrompt: 'orig_front', fixedPrompt_end: 'orig_end', negativePrompt: 'orig_neg' },
      '画风B': { fixedPrompt: 'b_front', fixedPrompt_end: 'b_end', negativePrompt: 'b_neg' },
    },
  };
  const snapBefore = JSON.parse(JSON.stringify(origConf));

  // Case 1: NAI custom sandbox override
  const tx1 = api.moyutaiApplyChatu8SandboxOverrides(origConf, {
    mode: 'custom',
    fixedPrompt: 'moyutai_front',
    fixedPromptEnd: 'moyutai_end',
    negativePrompt: 'moyutai_neg',
    naiModel: 'nai-diffusion-4-5-full',
    naiSteps: '20',
    naiScale: '6.5',
    naiAiUseCoords: 'false',
  }, 'novelai');

  assert.equal(tx1.applied, true);
  assert.equal(origConf.novelaiApi, 'SECRET_KEY_UNTOUCHED', '绝不触碰 API Key');
  assert.equal(origConf.yusheid_novelai, '__fg_moyutai_tmp__');
  assert.equal(origConf.randomYushe, false);
  assert.equal(origConf.yushe['__fg_moyutai_tmp__'].fixedPrompt, 'moyutai_front');
  assert.equal(origConf.yushe['我的主画风'].fixedPrompt, 'orig_front', '原预设内容纹丝不动');
  assert.equal(origConf.novelai_steps, '20');
  assert.equal(origConf.AI_use_coords, false);

  tx1.restore();
  tx1.restore(); // idempotent
  assert.deepEqual(origConf, snapBefore, '还原后必须与原智绘姬配置 100% 字节级一致');
  assert.equal('__fg_moyutai_tmp__' in origConf.yushe, false);

  // Case 2: ComfyUI borrow existing preset + custom steps + AQT_comfyui / UCP_comfyui
  const tx2 = api.moyutaiApplyChatu8SandboxOverrides(origConf, {
    mode: 'custom',
    fixedPrompt: '<lora:test:0.7>',
    comfySteps: '32',
    comfyCfg: '4.5',
    comfyAqt: 'masterpiece, ultra-detailed',
    comfyUcp: 'worst quality, watermark',
  }, 'comfyui');
  assert.equal(origConf.yusheid_comfyui, '__fg_moyutai_tmp__');
  assert.equal(origConf.comfyui_steps, '32');
  assert.equal(origConf.cfg_comfyui, '4.5');
  assert.equal(origConf.AQT_comfyui, 'masterpiece, ultra-detailed');
  assert.equal(origConf.UCP_comfyui, 'worst quality, watermark');
  tx2.restore();
  assert.deepEqual(origConf, snapBefore);
});

test('moyutaiAssemblePrompt emits NAI centers, per-character UC, and prevents orphan Character slots (DS P1-9)', () => {
  const api = loadAtlas();
  const state = {
    chars: [
      {
        idx: 0, name: '企业', work: '碧蓝航线', gender: 'female', ctag: 'enterprise_(azur_lane)',
        appearance: 'white_hair, blue_eyes', body: 'large_breasts', defaultOutfit: 'long_coat',
        stripDefaultOutfit: true,
        center: [0.3, 0.5],
        uc: 'glasses, hat',
        customTags: [{ inner: 'heart hands', weight: 1.2, enabled: true }],
      },
    ],
    sceneCard: {
      mainTokens: [{ inner: 'sunset', weight: 1, enabled: true }],
      charTokenGroups: [
        [{ inner: 'smile', weight: 1, enabled: true }],
        [{ inner: 'extra_bg_action', weight: 1, enabled: true }],
      ],
    },
    customTags: [{ inner: 'sakura petals', weight: 1, enabled: true }],
    selectedMoods: [],
    useNaiDivideRoles: 'auto',
  };

  const res = api.moyutaiAssemblePrompt(state, { available: true, mode: 'novelai', isNaiV4Plus: true });
  assert.equal(res.mode, 'nai_divide');
  assert.match(res.prompt, /Scene Composition: 1girl, solo, sunset, sakura petals, extra_bg_action;/);
  assert.match(res.prompt, /Character 1 Prompt: girl, enterprise_\(azur_lane\), white_hair, blue_eyes, large_breasts, 1\.2::heart hands::, smile \| centers: \[0\.30, 0\.50\];/);
  assert.match(res.prompt, /Character 1 UC: glasses, hat;/);
  assert.doesNotMatch(res.prompt, /Character 2 Prompt:/, '绝不伪造无外貌的孤立角色2槽位');
  assert.doesNotMatch(res.prompt, /[\u4e00-\u9fff]/);
});

test('W.O.F blocks support toggle, block weight, non-destructive text fork, and pre/post-style live inspector', () => {
  const api = loadAtlas();
  const bScene = api.moyutaiCreateBlock({
    kind: 'scene',
    title: '星夜海滩',
    tagsText: 'starry sky, beach',
    weight: 1.2,
    enabled: true,
  });
  // 模拟单次文本魔改：仅修改 tagsText，origTagsText 保持原版干净
  bScene.tagsText = 'starry sky, glowing waves';
  bScene.isModified = true;
  assert.equal(bScene.origTagsText, 'starry sky, beach', '原版文本必须保留以供一键恢复');

  const bDisabled = api.moyutaiCreateBlock({
    kind: 'action',
    title: '已关闭动作',
    tagsText: 'should_not_emit',
    enabled: false,
  });
  const bOutfit = api.moyutaiCreateBlock({
    kind: 'outfit',
    title: '白裙',
    tagsText: 'white sundress, straw hat',
    targetCharIdx: 0,
    enabled: true,
  });
  const bNeg = api.moyutaiCreateBlock({
    kind: 'negative',
    title: '额外屏蔽',
    tagsText: 'text, watermark',
    enabled: true,
  });

  const mockChatu8 = api.moyutaiInspectChatu8({
    mode: 'novelai',
    novelaiApi: 'KEY_OK',
    novelaimode: 'nai-diffusion-5-full',
    yusheid_novelai: '厚涂画风',
    AQT_novelai: true,
    UCP_novelai: '0',
    yushe: {
      '厚涂画风': {
        fixedPrompt: 'masterpiece, painterly',
        fixedPrompt_end: 'detailed lighting',
        negativePrompt: 'lowres, bad hands',
      },
    },
  });

  const state = {
    editorMode: 'blocks',
    blocks: [bScene, bDisabled, bOutfit, bNeg],
    chars: [{
      idx: 0, name: '企业', work: '碧蓝航线', gender: 'female',
      ctag: 'enterprise_(azur_lane)', appearance: 'white_hair', body: '', defaultOutfit: 'long_coat',
      stripDefaultOutfit: true, center: [0.5, 0.5], uc: 'glasses', customTags: [],
    }],
    selectedMoods: [],
    customExtraPrompt: '',
    customNegative: 'blurry',
    useNaiDivideRoles: 'auto',
    sandbox: { targetBackend: 'follow', mode: 'follow' },
  };

  const insp = api.moyutaiBuildInspectorPayload(state, mockChatu8);
  // 加画风串前：不含画风前后置，但含启用的积木、权重、挂到角色1的服装，绝不含已禁用积木
  assert.match(insp.rawBlocksPrompt, /1\.2::starry sky, glowing waves::/);
  assert.match(insp.rawBlocksPrompt, /Character 1 Prompt:.*white sundress, straw hat/);
  assert.doesNotMatch(insp.rawBlocksPrompt, /should_not_emit/);
  assert.doesNotMatch(insp.rawBlocksPrompt, /masterpiece, painterly/);
  // 加画风串后：完整拼接前置与后置画风，且完整负面包含画风默认负面+负面积木+追加负面
  assert.match(insp.fullFinalPrompt, /masterpiece, painterly/);
  assert.match(insp.fullFinalPrompt, /detailed lighting/);
  assert.match(insp.fullFinalNegative, /lowres, bad hands/);
  assert.match(insp.fullFinalNegative, /text, watermark/);
  assert.match(insp.fullFinalNegative, /blurry/);
  assert.doesNotMatch(insp.fullFinalPrompt, /[\u4e00-\u9fff]/, '实发正面绝不含中文');
  assert.doesNotMatch(insp.fullFinalNegative, /[\u4e00-\u9fff]/, '实发负面绝不含中文');
});

test('moyutaiInspectChatu8 reads inactive backend profiles and cross-engine sandbox restores 100% atomically', () => {
  const api = loadAtlas();
  const origConf = {
    mode: 'comfyui',
    comfyuiUrl: 'http://127.0.0.1:8188',
    novelaiApi: 'MY_SECRET_NAI_KEY',
    novelai_profile_id: '默认',
    novelai_profiles: {
      '默认': { novelaimode: 'nai-diffusion-4-5-full', novelai_steps: '28', nai3Scale: '5' },
      'V5极速档': { novelaimode: 'nai-diffusion-5-full', novelai_steps: '20', nai3Scale: '6', nai3Variety: true, UCP_novelai: '2' },
    },
    novelaimode: 'nai-diffusion-4-5-full',
    novelai_steps: '28',
    nai3Scale: '5',
    nai3Variety: false,
    UCP_novelai: '0',
    yusheid_novelai: '默认',
    yusheid_comfyui: '默认',
    yushe: { '默认': { fixedPrompt: 'base_f', fixedPrompt_end: '', negativePrompt: 'base_n' } },
  };
  const snapBefore = JSON.parse(JSON.stringify(origConf));

  const info = api.moyutaiInspectChatu8(origConf);
  assert.equal(info.activeMode, 'comfyui');
  assert.equal(info.backends.novelai.active, false);
  assert.equal(info.backends.novelai.ready, true, '即使当前活跃是 ComfyUI，也能识别 NAI 已填 Key');
  assert.ok('V5极速档' in info.backends.novelai.profiles, '必须能读取未激活引擎里保存的其他配置档');

  // 把未激活引擎里的「V5极速档」导入摸鱼台沙盒并自由微调步数
  const sb = api.moyutaiImportChatu8ProfileIntoSandbox({}, 'novelai', 'V5极速档', info.backends.novelai.profiles['V5极速档']);
  sb.naiSteps = '18';

  const domSwitchLog = [];
  const tx = api.moyutaiApplyChatu8SandboxOverrides(origConf, sb, 'novelai', {
    switchModeDom: (m) => { domSwitchLog.push(m); return true; },
  });
  assert.equal(tx.crossEngineSwitched, true);
  assert.deepEqual(domSwitchLog, ['novelai']);
  assert.equal(origConf.mode, 'novelai');
  assert.equal(origConf.novelai_steps, '18');
  assert.equal(origConf.nai3Variety, true);
  assert.equal(origConf.novelaiApi, 'MY_SECRET_NAI_KEY', '绝不触碰 API Key');

  tx.restore();
  assert.deepEqual(domSwitchLog, ['novelai', 'comfyui'], '还原时必须把智绘姬模式切回原引擎');
  assert.deepEqual(origConf, snapBefore, '跨引擎沙盒还原后必须与原配置 100% 一致');
});

test('moyutaiInspectChatu8 auto-detects st-chatu8 from SillyTavern.getContext() without injectedConf (v4.5.1 regression)', () => {
  const api = loadAtlas();
  globalThis.window.SillyTavern = {
    getContext: () => ({
      extensionSettings: {
        'st-chatu8': {
          scriptEnabled: true,
          mode: 'novelai',
          novelaiApi: 'AUTO_DETECT_KEY',
          yusheid_novelai: '樱花粉画风',
          yushe: { '樱花粉画风': { fixedPrompt: 'pastel pink', fixedPrompt_end: '', negativePrompt: 'lowres' } },
        },
      },
      eventSource: { on() {}, removeListener() {}, emit() {} },
    }),
  };
  const detected = api.moyutaiInspectChatu8();
  assert.equal(detected.available, true, '必须能不靠注入自动检测到 SillyTavern 里的 st-chatu8');
  assert.equal(detected.mode, 'novelai');
  assert.equal(detected.activeYusheId, '樱花粉画风');
  assert.equal(detected.backends.novelai.ready, true);
});

test('moyutaiGetMaxChars adapts dynamically (V5=18, V4.5=6) and moyutaiUnpackBlockIntoPrompt flattens block cleanly', () => {
  const api = loadAtlas();
  assert.equal(api.moyutaiGetMaxChars({ sandbox: { naiModel: 'nai-diffusion-5-full' } }, {}), 18);
  assert.equal(api.moyutaiGetMaxChars({ sandbox: { naiModel: 'nai-diffusion-4-5-full' } }, {}), 6);
  assert.equal(api.moyutaiGetMaxChars({ sandbox: { naiModel: '' } }, { naiModel: 'nai-diffusion-4-full' }), 6);

  const b = api.moyutaiCreateBlock({ kind: 'scene', title: '海边', tagsText: 'beach, sunset', weight: 1.2 });
  const st = { blocks: [b], customExtraPrompt: '1girl, smile', customNegative: '' };
  assert.equal(api.moyutaiUnpackBlockIntoPrompt(st, b.id), true);
  assert.equal(st.blocks.length, 0, '拆入后应移除原积木防止重复');
  assert.equal(st.customExtraPrompt, '1girl, smile, 1.2::beach, sunset::');
});

test('per-character enabled switch and globalAiPosition work cleanly in NAI divide mode (v4.5.2)', () => {
  const api = loadAtlas();
  const state = {
    editorMode: 'blocks',
    globalAiPosition: true,
    blocks: [],
    chars: [
      { idx: 0, name: '企业', gender: 'female', ctag: 'enterprise', appearance: 'white_hair', body: '', defaultOutfit: '', stripDefaultOutfit: true, enabled: true, center: [0.25, 0.5], uc: 'hat', customTags: [] },
      { idx: 1, name: '已关闭角色', gender: 'female', ctag: 'hidden_char', appearance: 'red_hair', body: '', defaultOutfit: '', stripDefaultOutfit: true, enabled: false, center: [0.75, 0.5], uc: '', customTags: [] },
    ],
    selectedMoods: [],
    customExtraPrompt: 'sunset',
    customNegative: '',
    useNaiDivideRoles: 'auto',
    sandbox: { targetBackend: 'follow', mode: 'follow' },
  };
  const res = api.moyutaiAssemblePrompt(state, { available: true, mode: 'novelai', isNaiV4Plus: true });
  assert.match(res.prompt, /Character 1 Prompt:.*enterprise/);
  assert.doesNotMatch(res.prompt, /hidden_char/, '已关闭的角色绝不能发送到提示词');
  assert.doesNotMatch(res.prompt, /centers:/, '开启全局 AI 选位时绝不输出自定义坐标');
});

test('关闭角色时保留原始素材归属，启用角色连续编号', () => {
  const api = loadAtlas();
  const chars = [
    { gender: 'female', ctag: 'alpha', enabled: false },
    { gender: 'female', ctag: 'beta', center: [0.2, 0.8], uc: 'helmet' },
    { gender: 'male', ctag: 'gamma', enabled: false },
    { gender: 'male', ctag: 'delta' },
  ];
  const state = {
    chars, useNaiDivideRoles: 'auto',
    customExtraPrompt: 'courtyard', customNegative: 'blurry',
    blocks: [
      { kind: 'scene', tagsText: 'sunset', charGroups: ['reading', 'smiling', 'sleeping', 'waving', 'sparks'] },
      { kind: 'outfit', targetCharIdx: 0, tagsText: 'red coat' },
      { kind: 'outfit', targetCharIdx: 1, tagsText: 'blue scarf' },
      { kind: 'outfit', targetCharIdx: -2, tagsText: 'detached boots' },
    ],
  };
  const backend = { mode: 'novelai', isNaiV4Plus: true };
  const assembled = api.moyutaiAssemblePrompt(state, backend);
  assert.match(assembled.sceneMain, /courtyard, sparks/);
  assert.match(assembled.prompt, /Character 1 Prompt: girl, beta, smiling, blue scarf \| centers: \[0\.20, 0\.80\];/);
  assert.match(assembled.prompt, /Character 1 UC: helmet;/);
  assert.match(assembled.prompt, /Character 2 Prompt: boy, delta, waving;/);
  assert.doesNotMatch(assembled.prompt, /alpha|gamma|reading|sleeping|red coat|detached boots/);
  assert.equal(assembled.negative, 'blurry');
  chars[0].enabled = true;
  assert.match(api.moyutaiAssemblePrompt(state, backend).prompt, /Character 1 Prompt: girl, alpha, reading, red coat;/);
});

test('分角色发送上限取决于有效模型和实际出场角色', () => {
  const api = loadAtlas();
  const st = {
    chars: Array.from({ length: 7 }, (_, i) => ({ ctag: 'actor_' + i, gender: 'female' })),
    sandbox: { naiModel: 'nai-diffusion-4-5-full' },
    useNaiDivideRoles: 'auto',
  };
  const backend = { mode: 'novelai', isNaiV4Plus: true };
  const limits = () => api.moyutaiAssemblePrompt(st, backend).charLimit;
  assert.deepEqual(limits(), { maxChars: 6, sendCharCount: 7, overLimit: true });
  st.chars[0].enabled = false;
  assert.deepEqual(limits(), { maxChars: 6, sendCharCount: 6, overLimit: false });
  st.chars[0].enabled = true;
  st.useNaiDivideRoles = 'off';
  assert.equal(limits().overLimit, false);
  st.useNaiDivideRoles = 'auto';
  st.sandbox.naiModel = 'nai-diffusion-5-full';
  assert.deepEqual(limits(), { maxChars: 18, sendCharCount: 7, overLimit: false });
});
