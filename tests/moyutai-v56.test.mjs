import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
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

test('v5.6 moyutaiRemoveCharAt：删角色 0 积木转待归属(-2)、后续索引前移、隐式分槽实体化不串台', () => {
  const api = loadAtlas();
  const blkOutfit0 = api.moyutaiCreateBlock({
    id: 'blk_o0',
    kind: 'outfit',
    title: '角色1女仆装',
    tagsText: 'maid dress, apron',
    targetCharIdx: 0,
  });
  const blkCustom1 = api.moyutaiCreateBlock({
    id: 'blk_c1',
    kind: 'custom',
    title: '角色2武器',
    tagsText: 'holding sword',
    targetCharIdx: 1,
  });
  const blkCombo = api.moyutaiCreateBlock({
    id: 'blk_egg',
    kind: 'scene',
    title: '双人贴贴',
    tagsText: 'indoors, warm light',
    targetCharIdx: -1,
    charGroups: ['winking, peace sign', 'blushing, shy'],
    charGroupTargets: null, // 隐式 [0, 1]
  });

  const state = {
    editorMode: 'blocks',
    activeScope: 1,
    activeDragChar: 1,
    chars: [
      { name: '角色A', gender: 'female', enabled: true, rawOverride: 'girl, char_a', uc: '' },
      { name: '角色B', gender: 'female', enabled: true, rawOverride: 'girl, char_b', uc: '' },
    ],
    blocks: [blkOutfit0, blkCustom1, blkCombo],
    customExtraPrompt: '',
    customNegative: '',
    useNaiDivideRoles: 'on',
    sandbox: { targetBackend: 'novelai', naiModel: 'nai-diffusion-5-full' },
  };

  const res = api.moyutaiRemoveCharAt(state, 0);
  assert.equal(res.orphanCount, 1);
  assert.equal(res.unboundSlotCount, 1);
  assert.equal(state.chars.length, 1);
  assert.equal(state.chars[0].name, '角色B');
  assert.equal(state.activeScope, 0);

  // 角色 A 的女仆装保留数据并转为待归属 -2
  assert.equal(blkOutfit0.targetCharIdx, -2);
  // 角色 B 的武器前移到 0
  assert.equal(blkCustom1.targetCharIdx, 0);
  // 多角色彩蛋分槽实体化为 [-2, 0]：槽0解绑，槽1跟着角色B移动到 0
  assert.deepEqual(blkCombo.charGroupTargets, [-2, 0]);

  // 实发组装验证：角色B 只拿到自己的武器与槽1，绝不串进被删角色A的女仆装或槽0
  const assembled = api.moyutaiAssemblePrompt(state, { available: true, mode: 'novelai', isNaiV4Plus: true });
  assert.equal(assembled.charLines.length, 1);
  assert.ok(assembled.charLines[0].body.includes('holding sword'));
  assert.ok(assembled.charLines[0].body.includes('blushing, shy'));
  assert.ok(!assembled.charLines[0].body.includes('maid dress'));
  assert.ok(!assembled.charLines[0].body.includes('peace sign'));
  assert.ok(!assembled.sceneMain.includes('maid dress'));
  assert.ok(!assembled.sceneMain.includes('peace sign'));
});

test('v5.6 moyutaiUnpackBlockIntoPrompt：角色专属积木拆入对应角色框，全局积木拆入正面框', () => {
  const api = loadAtlas();
  const blkChar = api.moyutaiCreateBlock({
    id: 'blk_dress',
    kind: 'outfit',
    title: '礼服',
    tagsText: 'evening gown, gloves',
    targetCharIdx: 0,
  });
  const blkGlobal = api.moyutaiCreateBlock({
    id: 'blk_bg',
    kind: 'comp',
    title: '夕阳',
    tagsText: 'sunset, lens flare',
    targetCharIdx: -1,
  });
  const state = {
    customExtraPrompt: 'masterpiece',
    customNegative: '',
    chars: [{ name: '芙宁娜', gender: 'female', enabled: true, rawOverride: 'furina', uc: '' }],
    blocks: [blkChar, blkGlobal],
  };

  assert.equal(api.moyutaiUnpackBlockIntoPrompt(state, 'blk_dress'), true);
  assert.ok(state.chars[0].rawOverride.includes('evening gown'));
  assert.ok(!state.customExtraPrompt.includes('evening gown'));

  assert.equal(api.moyutaiUnpackBlockIntoPrompt(state, 'blk_bg'), true);
  assert.ok(state.customExtraPrompt.includes('sunset'));
  assert.equal(state.blocks.length, 0);
});

test('v5.6 moyutaiClearScene：仅清正面文本 vs 一键清场（严保负面词、画风与生图参数）', () => {
  const api = loadAtlas();
  const negBlk = api.moyutaiCreateBlock({ id: 'b_neg', kind: 'negative', title: '去多指', tagsText: 'extra fingers' });
  const posBlk = api.moyutaiCreateBlock({ id: 'b_pos', kind: 'scene', title: '海滩', tagsText: 'beach' });
  const state = {
    editorMode: 'blocks',
    customExtraPrompt: '1girl, smile',
    manualPromptOverride: '',
    customNegative: 'bad hands, text',
    blocks: [posBlk, negBlk],
    chars: [{ name: '测试角色', enabled: true, rawOverride: 'girl' }],
    selectedMoods: ['moonlight'],
    activeScope: 0,
    aspectId: 'landscape',
    sandbox: { mode: 'custom', presetId: '魔改5', fixedPrompt: 'artist:foo', negativePrompt: 'lowres' },
  };

  api.moyutaiClearScene(state, 'pos_only');
  assert.equal(state.customExtraPrompt, '');
  assert.equal(state.blocks.length, 2);
  assert.equal(state.chars.length, 1);
  assert.equal(state.selectedMoods.length, 1);

  state.customExtraPrompt = 'again';
  api.moyutaiClearScene(state, 'all');
  assert.equal(state.customExtraPrompt, '');
  assert.equal(state.chars.length, 0);
  assert.equal(state.selectedMoods.length, 0);
  assert.equal(state.activeScope, 'global');
  // 仅保留负面积木，正面非负面积木清空
  assert.equal(state.blocks.length, 1);
  assert.equal(state.blocks[0].id, 'b_neg');
  // 负面词、画风魔改与画幅参数 100% 保留
  assert.equal(state.customNegative, 'bad hands, text');
  assert.equal(state.sandbox.fixedPrompt, 'artist:foo');
  assert.equal(state.aspectId, 'landscape');
});

test('v5.6 tagBankHasSrcCode：准确区分 6 列 c/d 新库与旧版 5 列缓存', () => {
  const api = loadAtlas();
  assert.equal(api.tagBankHasSrcCode({
    schema: 2,
    tags: [
      ['sitting', '坐姿', 0, 1000, 0, 'c'],
      ['standing', '站立', 0, 900, 0, 'd'],
    ],
  }), true);
  assert.equal(api.tagBankHasSrcCode({
    schema: 2,
    tags: [
      ['sitting', '坐姿', 0, 1000, 0],
      ['standing', '站立', 0, 900, 0],
    ],
  }), false);
  assert.equal(api.tagBankHasSrcCode(null), false);
});

test('v5.6 UI 静态门禁：积木 2.0 去表面×、统一云端中心与词典来源筛选结构完好', () => {
  const moyutaiSrc = ['moyutai.js', 'moyutai-catalog.js', 'moyutai-lightbox.js']
    .map((f) => fs.readFileSync(path.resolve(__dirname, '../src/eggs', f), 'utf8')).join('\n');
  const styleSrc = fs.readFileSync(path.resolve(__dirname, '../src/eggs/moyutai.css'), 'utf8');
  const modalSrc = ['modal-mount.js', 'diy-editor.js']
    .map((f) => fs.readFileSync(path.resolve(__dirname, '../src/ui', f), 'utf8')).join('\n');

  assert.ok(styleSrc.includes('fg-moyutai-styles-v560'), '应升级至 v560 样式表 ID');
  assert.ok(moyutaiSrc.includes('fg-blk-pill-v2') && moyutaiSrc.includes('fg_m_blk_sheet_mask'), '应含积木 2.0 胶囊与弹出精修层');
  assert.ok(moyutaiSrc.includes('fg_m_clear_confirm_bar') && moyutaiSrc.includes('fg_m_clear_all_scene'), '应含正面清空二选一防误触条');
  assert.ok(moyutaiSrc.includes('data-char-add-outfit') && moyutaiSrc.includes('data-char-add-custom'), '角色页应含直加换装与自定义积木入口');
  assert.ok(moyutaiSrc.includes('fg_m_tb_src_bar') && moyutaiSrc.includes('fg-dict-src-badge'), '词典应含法典/D站来源筛选与微徽标');
  assert.ok(modalSrc.includes('fg_cloud_center_card') && modalSrc.includes('fg_crc_sync_btn'), '设置页应含统一云端资源中心');
});
