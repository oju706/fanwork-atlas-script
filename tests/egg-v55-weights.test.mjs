import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

function loadAtlas(storageInit = {}) {
  const modPath = path.resolve(__dirname, '../src/fanwork-atlas.js');
  delete require.cache[modPath];
  const store = { ...storageInit };
  globalThis.window = {
    location: { href: 'http://127.0.0.1:8000/' },
    localStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; },
    },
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

test('v5.5 跨包统一主题归类、默认三档权重与 r18g 严格独立开关', () => {
  const api = loadAtlas();
  const cfg = api.getEggCfg();

  // 1. 统一主题归类
  assert.equal(api.eggResolveUnifiedTheme('egg_merged_v4iaw1', 'OC杂项 / 角色1'), 'theme_creative_oc');
  assert.equal(api.eggResolveUnifiedTheme('egg_merged_v4iaw1', '群友处收录 / 脑洞'), 'theme_creative_oc');
  assert.equal(api.eggResolveUnifiedTheme('egg_merged_v4iaw1', '杂项涩涩 / 触手'), 'theme_nsfw_misc');
  assert.equal(api.eggResolveUnifiedTheme('codex_mengshen_r18', '体位 / 后入'), 'theme_nsfw_core');
  assert.equal(api.eggResolveUnifiedTheme('codex_composition_style', '凉夏构图'), 'theme_scene_comp');
  assert.equal(api.eggResolveUnifiedTheme('codex_korean_packs_pure', '筛选整理1'), 'theme_korean_pure');
  assert.equal(api.eggResolveUnifiedTheme('egg_merged_v4iaw1', 'r18g/重口 / 测试'), 'theme_ref_extreme');
  assert.equal(api.eggResolveUnifiedTheme('egg_merged_v4iaw1', '画风搜集 / 某画师'), 'theme_ref_extreme');

  // 2. 默认三档权重（绝不重复折算）
  assert.equal(api.eggGetEffectiveWeight('egg_merged_v4iaw1', 'OC杂项 / 角色1'), 1);
  assert.equal(api.eggGetEffectiveWeight('egg_merged_v4iaw1', '杂项涩涩 / 触手'), 1);
  assert.equal(api.eggGetEffectiveWeight('codex_composition_style', '凉夏构图'), 1);
  assert.equal(api.eggGetEffectiveWeight('egg_merged_v4iaw1', '各式场景 / 日常'), 0.25);
  assert.equal(api.eggGetEffectiveWeight('codex_korean_packs_pure', '筛选整理1'), 0.25);
  assert.equal(api.eggGetEffectiveWeight('egg_merged_v4iaw1', 'r18g/重口 / 测试'), 0);
  assert.equal(api.eggGetEffectiveWeight('egg_merged_v4iaw1', '画风搜集 / 某画师'), 0);
  assert.equal(api.eggGetEffectiveWeight('egg_merged_v4iaw1', '编纂者杂项 / 备注'), 0);

  // 3. 单独打开 r18g/重口，绝不连带打开画风搜集/各种风格/编纂者杂项
  cfg.r18gWeight = 1;
  assert.equal(api.eggGetEffectiveWeight('egg_merged_v4iaw1', 'r18g/重口 / 测试'), 1);
  assert.equal(api.eggGetEffectiveWeight('egg_merged_v4iaw1', '画风搜集 / 某画师'), 0);
  assert.equal(api.eggGetEffectiveWeight('egg_merged_v4iaw1', '各种风格 / 水彩'), 0);
  assert.equal(api.eggGetEffectiveWeight('egg_merged_v4iaw1', '编纂者杂项 / 备注'), 0);

  // 4. 韩网一键切换 正常 1.0x / 不参与 0x 立即准确生效
  cfg.themeWeights.theme_korean_pure = 1;
  assert.equal(api.eggGetEffectiveWeight('codex_korean_packs_pure', '筛选整理1'), 1);
  cfg.themeWeights.theme_korean_pure = 0;
  assert.equal(api.eggGetEffectiveWeight('codex_korean_packs_pure', '筛选整理1'), 0);

  // 5. 恢复推荐默认
  api.eggResetRecommendedWeights();
  assert.equal(api.eggGetEffectiveWeight('egg_merged_v4iaw1', 'r18g/重口 / 测试'), 0);
  assert.equal(api.eggGetEffectiveWeight('codex_korean_packs_pure', '筛选整理1'), 0.25);
});

test('v5.5 加权抽卡 eggPickWeightedItem 严格排除 0 权重项 + tagZhRenderPillsHtml 高亮法典专译', () => {
  const api = loadAtlas();
  const pool = [
    { id: 'off1', w: 0 },
    { id: 'off2', w: 0 },
    { id: 'on1', w: 1 },
  ];
  for (let i = 0; i < 30; i++) {
    const picked = api.eggPickWeightedItem(pool, (x) => x.w);
    assert.equal(picked.id, 'on1');
  }
  assert.equal(api.eggPickWeightedItem([{ id: 'only_off', w: 0 }], (x) => x.w), null);

  const html = api.tagZhRenderPillsHtml('rainy neon street, glowing eyes', 10, { 'rainy neon street': '雨夜霓虹街景' });
  assert.match(html, /专译/);
  assert.match(html, /雨夜霓虹街景/);
});
