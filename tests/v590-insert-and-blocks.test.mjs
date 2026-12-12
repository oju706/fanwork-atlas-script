import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function loadAtlasFresh() {
  const storage = new Map();
  globalThis.window = globalThis;
  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); },
    removeItem: (k) => { storage.delete(k); },
  };
  globalThis.document = {
    getElementById: () => null,
    head: { appendChild: () => {} },
    body: { appendChild: () => {} },
    documentElement: { appendChild: () => {} },
    createElement: () => ({
      style: {},
      setAttribute: () => {},
      addEventListener: () => {},
      querySelector: () => null,
      querySelectorAll: () => [],
      classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
    }),
    addEventListener: () => {},
    querySelector: () => null,
  };
  const abs = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[abs];
  return require(abs);
}

test('v5.9.0 promptEditInsertAtSpan & Validate: 零长度精准前/后插、拒中文/未闭合/快照漂移/保护区', () => {
  const atlas = loadAtlasFresh();

  // 1. 校验非法插入拦截
  assert.equal(atlas.promptEditValidateSafeToken('蓝天').ok, false);
  assert.equal(atlas.promptEditValidateSafeToken('{unclosed').ok, false);
  assert.equal(atlas.promptEditValidateSafeToken('$broken_var').ok, false);
  assert.equal(atlas.promptEditValidateSafeToken('Character 1 Prompt: hack').ok, false);
  assert.equal(atlas.promptEditValidateSafeToken('Text: hello').ok, false);
  assert.equal(atlas.promptEditValidateSafeToken('soft lighting').ok, true);
  assert.equal(atlas.promptEditValidateSafeToken('1.2::sunset::').ok, true);

  // 2. 零长度词后插入（重复词按精确坐标定位第二个 clouds）
  const src = 'blue sky, clouds, sunlight, clouds';
  const secondIdx = src.lastIndexOf('clouds');
  const rAfter = atlas.promptEditInsertAtSpan(src, {
    rawStart: secondIdx,
    rawEnd: secondIdx + 6,
    expectedRaw: 'clouds',
    side: 'after',
  }, 'rainbow');
  assert.equal(rAfter.ok, true);
  assert.equal(rAfter.nextText, 'blue sky, clouds, sunlight, clouds, rainbow');
  assert.equal(rAfter.nextText.slice(rAfter.insertedStart, rAfter.insertedEnd), 'rainbow');

  // 3. 零长度词前插入
  const sunIdx = src.indexOf('sunlight');
  const rBefore = atlas.promptEditInsertAtSpan(src, {
    rawStart: sunIdx,
    rawEnd: sunIdx + 8,
    expectedRaw: 'sunlight',
    side: 'before',
  }, 'warm glow');
  assert.equal(rBefore.ok, true);
  assert.equal(rBefore.nextText, 'blue sky, clouds, warm glow, sunlight, clouds');

  // 4. 中间等长替换导致 expectedRaw 不匹配 → 拒绝写入
  const mutated = 'blue sky, storms, sunlight, clouds';
  const rStale = atlas.promptEditInsertAtSpan(mutated, {
    rawStart: 10,
    rawEnd: 16,
    expectedRaw: 'clouds',
    side: 'after',
  }, 'rainbow');
  assert.equal(rStale.ok, false);
  assert.equal(rStale.nextText, mutated);

  // 5. 拒绝插入受保护区间内部
  const rProt = atlas.promptEditInsertAtSpan('abc $my_var$ def', {
    rawStart: 4,
    rawEnd: 12,
    expectedRaw: '$my_var$',
    type: 'var',
    side: 'after',
  }, 'smile');
  assert.equal(rProt.ok, false);
});

test('v5.9.0 promptEditInsertAtSectionEdge: 段尾自动落在 | centers: 与 Text: 台词之前', () => {
  const atlas = loadAtlasFresh();

  // 场景 A：带 | centers: 坐标
  const pCenters = 'Character 1 Prompt: blue hair, smile | centers: [0.50, 0.50];';
  const astA = atlas.chatu8ParseHybridPrompt(pCenters);
  const secA = astA.sections[0];
  const resA = atlas.promptEditInsertAtSectionEdge(pCenters, secA, 'hat', 'end', secA.protectedRanges);
  assert.equal(resA.ok, true);
  assert.equal(resA.nextText, 'Character 1 Prompt: blue hair, smile, hat | centers: [0.50, 0.50];');

  // 场景 B：带 Text: 台词
  const pDialogue = 'Scene Composition: 2girls, comic, speech bubbleText: 你好呀！';
  const astB = atlas.chatu8ParseHybridPrompt(pDialogue);
  const secB = astB.sections[0];
  const resB = atlas.promptEditInsertAtSectionEdge(pDialogue, secB, 'sparkles', 'end', secB.protectedRanges);
  assert.equal(resB.ok, true);
  assert.ok(resB.nextText.indexOf('sparkles') < resB.nextText.indexOf('Text:'), '段尾插词必须落在 Text: 台词之前');

  // 场景 C：段首插入
  const resStart = atlas.promptEditInsertAtSectionEdge(pCenters, secA, '1girl', 'start', secA.protectedRanges);
  assert.equal(resStart.ok, true);
  assert.equal(resStart.nextText, 'Character 1 Prompt: 1girl, blue hair, smile | centers: [0.50, 0.50];');
});

test('v5.9.0 积木同作用域真实排位 + 一键克隆 + 批量开关 + 选区收块闭环', () => {
  const atlas = loadAtlasFresh();

  // 1. 复现跨角色数组 [背景A(主), 角色1服(c0), 角色2服(c1), 光影B(主)]：主画面将 光影B 上移一次必须直接越过 背景A！
  const blocks = [
    atlas.moyutaiCreateBlock({ id: 'bg_a', title: '背景A', tagsText: 'blue sky', targetCharIdx: -1 }),
    atlas.moyutaiCreateBlock({ id: 'c0_o', title: '角色1服', tagsText: 'school uniform', targetCharIdx: 0 }),
    atlas.moyutaiCreateBlock({ id: 'c1_o', title: '角色2服', tagsText: 'bikini', targetCharIdx: 1 }),
    atlas.moyutaiCreateBlock({ id: 'lt_b', title: '光影B', tagsText: 'soft light', targetCharIdx: -1 }),
  ];

  const moved = atlas.moyutaiMoveBlockInScope(blocks, 'lt_b', 'up', 'pos');
  assert.equal(moved, true);
  assert.deepEqual(blocks.map((b) => b.id), ['lt_b', 'c0_o', 'c1_o', 'bg_a'],
    '主画面上移光影B必须真实排到背景A之前，且角色1/角色2原槽位完全不动');

  // 2. 克隆积木并自动插在原块紧后方
  const cloned = atlas.moyutaiCloneBlock(blocks, 'c0_o', 1);
  assert.ok(cloned && cloned.id !== 'c0_o');
  assert.equal(cloned.targetCharIdx, 1);
  assert.equal(blocks[2].id, cloned.id);

  // 3. 批量全关 / 全开当前作用域
  const t1 = atlas.moyutaiToggleScopeBlocks(blocks, 'pos');
  assert.equal(t1.changed, true);
  assert.equal(t1.enabled, false);
  assert.equal(blocks.find((b) => b.id === 'lt_b').enabled, false);
  assert.equal(blocks.find((b) => b.id === 'c0_o').enabled, true, '角色积木不应被主画面批量开关影响');

  // 4. 选区收进积木（双向闭环）
  const st = {
    editorMode: 'blocks',
    customExtraPrompt: '1girl, sunset, beach, wind',
    manualPromptOverride: '',
    chars: [],
    blocks: [],
  };
  const sIdx = st.customExtraPrompt.indexOf('sunset, beach');
  const packed = atlas.moyutaiPackTextToBlock(st, {
    scope: 'pos',
    selStart: sIdx,
    selEnd: sIdx + 'sunset, beach'.length,
  });
  assert.equal(packed.ok, true);
  assert.equal(packed.block.tagsText, 'sunset, beach');
  assert.equal(st.customExtraPrompt, '1girl, wind');
});

test('v5.9.0 默认开启防误触二次确认 + 双语完整快照比对静态门禁', () => {
  const cfgSrc = fs.readFileSync(path.join(ROOT, 'src', 'core', 'config.js'), 'utf8');
  assert.ok(cfgSrc.includes('moyutaiConfirmBeforeGen: true'), '防误触二次轻触确认必须默认开启');

  const biSrc = fs.readFileSync(path.join(ROOT, 'src', 'integrations', 'chatu8-bilingual.js'), 'utf8');
  assert.ok(!biSrc.includes('raw.slice(0, 64)'), '必须移除容易导致等长替换漂移的 64 字符首尾摘要');
  assert.ok(biSrc.includes('setRangeText') && biSrc.includes('undoStack'), '双语插词必须使用 setRangeText 零长度插入并具备撤销栈');
});
