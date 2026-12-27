import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fixture } from './helpers/v690-wardrobe.mjs';

const P31_PATH = 'E:/Antigravity/downloads/pri双核全体验31.json';
const HAS_P31 = fs.existsSync(P31_PATH);

test('v6140-4 · pri双核全体验31.json 56 组合门控守恒(46/39)、宏纯净度、五档拍立得与画外挂件联动校验', { skip: !HAS_P31 }, t => {
  const { atlas } = fixture(t);
  const D = atlas.DirectorDualCore;
  const C = atlas.DirectorControls;
  const raw = JSON.parse(fs.readFileSync(P31_PATH, 'utf8'));
  const entries = raw['pri双核全体验31']?.entries;
  assert.ok(Array.isArray(entries), 'pri双核全体验31.json 必须包含 entries 数组');
  assert.equal(entries.length, 113, '总条目数必须严格守恒为 113');

  const rawText = JSON.stringify(entries);
  assert.ok(!/\{@if@\}|\{\{#if/i.test(rawText), '严禁出现条件宏');

  const baseInspected = D.inspect(entries);
  assert.ok(!baseInspected.error, baseInspected.error || '');
  assert.equal(baseInspected.state.gen, 31);
  assert.equal(baseInspected.state.repairs, 0);
  assert.equal(baseInspected.state.wardrobeMode, '原装');
  assert.equal(baseInspected.state.activeEntries, 46);
  assert.ok(baseInspected.slots.has(D.UNIVERSAL_ATTACH_FIELD), '#00 必须包含 通用画外互动挂件协议 槽位');

  // 遍历 14 模式 × 2 气泡 × 2 彩蛋 = 56 种组合，全部恒定激活 46 条、repairs === 0
  let combos = 0;
  for (const m of D.MODES) {
    for (const bubble of ['开', '关']) {
      for (const egg of ['开', '关']) {
        const clone = structuredClone(entries);
        const target = D.inspect(clone);
        const planned = D.planBatch(target, { mode: m.key, bubble, egg }, {
          v23: { polaroidBackScope: 'selected', polaroidBackFlavor: 'random', snsAttachmentScope: 'selected' },
          forceUniversal: true,
        });
        for (const ch of planned.changes) ch.item[ch.key] = ch.value;
        const after = D.inspect(clone);
        assert.ok(!after.error, `组合 ${m.key}/${bubble}/${egg} 失败: ${after.error}`);
        assert.equal(after.state.repairs, 0);
        assert.equal(after.state.activeEntries, 46, `组合 ${m.key}/${bubble}/${egg} 激活条数应恒为 46`);
        combos++;
      }
    }
  }
  assert.equal(combos, 56);

  // 关闭 7 条 ToolCall 引导壳后恒定激活 39 条
  const tcClone = structuredClone(entries);
  const tcTarget = D.inspect(tcClone);
  const tcPlan = C.planToolCallBundle(tcTarget, { toolCallGuide: false });
  for (const ch of tcPlan.changes) ch.item[ch.key] = ch.value;
  const tcAfter = D.inspect(tcClone);
  assert.equal(tcAfter.state.repairs, 0);
  assert.equal(tcAfter.state.activeEntries, 39, '关闭 7 条 ToolCall 壳后应恒定激活 39 条');

  // 写入拍立得「正剧锋芒」+「随剧情自动切」+ 画外挂件协议全部通过 inspect
  const polClone = structuredClone(entries);
  for (const tier of ['随剧情自动切', '正剧锋芒', '纯净无字']) {
    const t0 = D.inspect(polClone);
    const p0 = D.planBatch(t0, { polaroidStyle: tier }, {
      v23: { polaroidBackScope: 'all', polaroidBackFlavor: 'random', snsAttachmentScope: 'all' },
      forceUniversal: true,
    });
    for (const ch of p0.changes) ch.item[ch.key] = ch.value;
    const t1 = D.inspect(polClone);
    assert.equal(t1.state.polaroidStyle, tier);
    assert.equal(t1.state.repairs, 0);
    assert.match(t1.slots.get(D.UNIVERSAL_ATTACH_FIELD).value, /<polaroid_back>/);
  }
});
