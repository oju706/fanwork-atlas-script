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

  // 2. Non-NAI backend (e.g. ComfyUI) -> flat single-line format
  const flatRes = api.moyutaiAssemblePrompt(state, { available: true, mode: 'comfyui', isNaiV4Plus: false });
  assert.equal(flatRes.mode, 'flat');
  assert.doesNotMatch(flatRes.prompt, /Scene Composition:/);
  assert.match(flatRes.prompt, /2girls/);
  assert.match(flatRes.prompt, /1\.2::city::/);
  assert.doesNotMatch(flatRes.prompt, /[\u4e00-\u9fff]/);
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
