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
