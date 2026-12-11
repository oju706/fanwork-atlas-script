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

test('v5.7 三级混合解析：结构分段 + 句号无空格粘连剥离 + 跨逗号自然语言缝合 + speech bubbleText 台词保护', () => {
  const api = loadAtlas();
  // 注入模拟同人图鉴角色库，验证 21 万角色联动识别
  api.buildIndex({
    version: 'test-v57',
    count: 1,
    volumes: [],
    workMeta: { genshin_impact: ['原神', '游戏', '二次元手游', 2020, 'cn', ''] },
    records: [
      ['芙宁娜', ['芙宁娜'], ['原神'], '芙宁娜，角色的tag是furina_(genshin_impact)，角色的外貌tag是blue_hair。', 0, 0, 'furina_(genshin_impact)', 'genshin_impact'],
    ],
    outfits: [],
  });

  const sample = [
    'Scene Composition: 2girls, manga. Read left to right, then top to bottom.The page is divided into three panels: a wide top panel and a large bottom panel, with a small floating inset panel with drop shadow overlapping the bottom left corner.Dimly lit luxurious bedroom with a four-poster bed covered in deep crimson velvet sheets under warm crystal wall lamps.comic, manga page, border, colored speech bubble, speech bubbleText: 这里的甜点真好吃！比焦糖布丁还要甜呢，别盯着看呀..., 832x1216',
    'Character 1 Prompt: furina (genshin impact), 1.2::blue hair::, twin braids, bed, holding a tiny silver fork in her right hand | centers: [0.3, 0.5];',
    'Character 1 UC: bad hands, extra fingers;',
  ].join('\n');

  const ast = api.chatu8ParseHybridPrompt(sample);
  assert.equal(ast.sections.length, 3);
  assert.equal(ast.sections[0].id, 'scene');
  assert.equal(ast.sections[0].resolution, '832x1216');
  assert.equal(ast.sections[1].id, 'char_1');
  assert.equal(ast.sections[1].centers, '0.3, 0.5');
  assert.equal(ast.sections[2].id, 'uc_1');

  // 验证主画面段：manga 与 comic 被准确剥回 tag，中间 3 句英文自然语言完整保留不碎裂，台词完整保护
  const s0Nodes = ast.sections[0].nodes;
  const s0Tags = s0Nodes.filter((n) => n.type === 'tag').map((n) => n.inner);
  const s0Prose = s0Nodes.filter((n) => n.type === 'prose').map((n) => n.raw);
  const s0Dialogues = s0Nodes.filter((n) => n.type === 'dialogue');

  assert.ok(s0Tags.includes('2girls'));
  assert.ok(s0Tags.includes('manga'));
  assert.ok(s0Tags.includes('comic'));
  assert.ok(s0Tags.includes('manga page'));
  assert.ok(s0Tags.includes('speech bubble'));
  assert.equal(s0Prose.length, 3);
  assert.match(s0Prose[0], /^Read left to right, then top to bottom\.$/);
  assert.match(s0Prose[1], /^The page is divided into three panels:.*bottom left corner\.$/);
  assert.match(s0Prose[2], /^Dimly lit luxurious bedroom.*wall lamps\.$/);
  assert.equal(s0Dialogues.length, 1);
  assert.ok(s0Dialogues[0].content.includes('比焦糖布丁还要甜呢，别盯着看呀'));

  // 验证角色 1 段：同人角色库命中芙宁娜 + 权重 1.2 + 长句识别
  const c1Nodes = ast.sections[1].nodes;
  const furinaNode = c1Nodes.find((n) => n.type === 'tag' && n.inner.includes('furina'));
  assert.ok(furinaNode, '应解析出 furina 标签');
  assert.equal(furinaNode.isAtlas, true);
  assert.ok(furinaNode.zh.includes('芙宁娜'));
  const weightedHair = c1Nodes.find((n) => n.type === 'tag' && n.inner === 'blue hair');
  assert.ok(weightedHair);
  assert.equal(weightedHair.weight, 1.2);
  const c1Prose = c1Nodes.find((n) => n.type === 'prose');
  assert.ok(c1Prose && c1Prose.raw.includes('holding a tiny silver fork'));
});

test('v5.7 chatu8DeleteSpanFromPrompt：按精确字符区间反删标签 bed，绝不误伤长句 bedroom / four-poster bed', () => {
  const api = loadAtlas();
  const sample = 'Scene Composition: bedroom, Dimly lit bedroom with a four-poster bed., bed, comic\nCharacter 1 Prompt: girl, bed | centers: [0.5, 0.5];';
  const ast = api.chatu8ParseHybridPrompt(sample);

  const sceneBed = ast.sections[0].nodes.find((n) => n.type === 'tag' && n.raw === 'bed');
  assert.ok(sceneBed, '应找到独立的 bed 标签');
  const res1 = api.chatu8DeleteSpanFromPrompt(sample, sceneBed.rawStart, sceneBed.rawEnd, 'bed');
  assert.equal(res1.ok, true);
  assert.ok(res1.text.includes('Dimly lit bedroom with a four-poster bed.'), '绝不能误伤自然语言长句中的 bedroom 和 four-poster bed');
  assert.ok(res1.text.includes('comic'));
  assert.ok(!res1.text.includes('., bed, comic'));

  // 测试删除紧贴 | centers: 前的尾部标签（向左吸收逗号且不吞 | centers）
  const ast2 = api.chatu8ParseHybridPrompt(res1.text);
  const charBed = ast2.sections[1].nodes.find((n) => n.type === 'tag' && n.raw === 'bed');
  assert.ok(charBed);
  const res2 = api.chatu8DeleteSpanFromPrompt(res1.text, charBed.rawStart, charBed.rawEnd, 'bed');
  assert.equal(res2.ok, true);
  assert.ok(res2.text.includes('Character 1 Prompt: girl | centers: [0.5, 0.5];'));

  // 校验过期偏移防护
  const stale = api.chatu8DeleteSpanFromPrompt(res2.text, charBed.rawStart, charBed.rawEnd, 'wrong_tag');
  assert.equal(stale.ok, false);
});

test('v5.7 性能与 UI 零破坏静态门禁：body 浅层监听(subtree:false)、超 120 词折叠、AbortController 清理与 TT 挂载', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../src/integrations/chatu8-bilingual.js'), 'utf8');
  assert.ok(src.includes('fg-chatu8-bilingual-style-v570'), '应含版本号样式表 ID');
  assert.ok(src.includes('{ childList: true, subtree: false }'), '必须严守仅监听 body 直接子节点，禁止 subtree: true');
  assert.ok(src.includes('CHATU8_BI_FOLD_LIMIT = 120'), '必须保留超 120 词自动折叠防卡顿门禁');
  assert.ok(src.includes('new AbortController()'), '必须使用 AbortController 保证 0 内存泄漏');
  assert.ok(src.includes('data-tt-mobile-surface'), '手机底部抽屉应适配 TT 酒馆 fullscreen-window');
  assert.ok(src.includes('fa_chatu8_bi_auto_open_v1'), '应提供记住自动展开偏好键（默认关闭）');
});
