import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function loadAtlasFresh() {
  const full = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[full];
  return require(full);
}

const REAL_PRI14_CANDIDATES = [
  'C:/Users/18825/.gemini/antigravity/brain/b021d0e7-5504-48a1-999b-fb2b8180a6bb/.user_uploaded/media_1797830422399_e9fc74f1.json',
  'E:/同人图鉴/pri双核全体验14.json',
];

function buildOfflinePri14Entries(atlas) {
  const dc = atlas.DirectorDualCore;
  const pol = dc.buildPolaroidFlavorVars('轻小表情');
  const centerContent = [
    '//* pri双核全体验14 测试夹具',
    '{@setvar::引擎::单格@}',
    '{@setvar::创作模式::单格_轮换@}',
    '{@setvar::生图数量::7@}',
    '{@setvar::高潮页数量::2@}',
    '{@setvar::气泡开关::开@}',
    '{@setvar::彩蛋开关::开@}',
    ...Object.entries(pol).map(([k, v]) => `{@setvar::${k}::${v}@}`),
    '{@setvar::单格轮换配比说明::本轮共 7 张图，严格按 4:3 黄金炫技比输出：4 张【纯净无框原画】主力底盘 + 3 张从下方【单格允许载体白名单】中轮换穿插（所选载体尽量互不重样、打散穿插不连刷！）@}',
    '{@setvar::单格允许载体白名单::①拍立得相卡(polaroid photo)、②特典纪念明信片(postcard)、③剧场版电影黑遮幅(letterboxed)、④视觉小说事件CG底部台词栏(visual novel cg, dialogue box)、⑤全题材主编风味杂志封面/宽幅画报(fake magazine cover)、⑥大头贴贴纸框(purikura)或取景框/起雾玻璃划字（仅限从这 6 种经典装帧载体中选取！）@}',
    '{@setvar::单格禁用载体黑名单::⑦动态推文社交帖卡片(social media post / social network)，以及烫金闪卡框(ornate border)（推文帖不进常规原画轮换与≥3载体混拼，当前本轮 100% 严禁出现！）@}',
    '{@setvar::多格轮换配比说明::以基准 7 页计，严格按 4:3 黄金炫技比输出：4 页【常规黑白沟槽漫画切法】主力底盘 + 3 页从下方【多格允许载体白名单】中轮换穿插（若长文阶梯扩页则同比例分配，载体页打散不连刷！）@}',
    '{@setvar::多格允许载体白名单::①整页多格拍立得连拍拼贴页(或单幅拍立得高潮页)、②整页多格明信片旅途集锦页(或单幅明信片高潮页)、③电影上下黑遮幅(letterboxed)宽银幕高潮页（仅限从这 3 种载体页中选取！）@}',
    '{@setvar::多格禁用载体黑名单::无未勾选多格载体（永久禁用烫金闪卡框 ornate border 与杂志刊头）@}',
  ].join('\n');

  const entries = [{ id: 'entry_ide_config_center', role: 'system', enabled: true, triggerMode: 'always', content: centerContent }];
  // 离线夹具与下方 144 种 v14 组合保持一致，手札门控从后续版本才出现。
  const modes = dc.MODES.filter(m => !['单格_手札', '多格_手札'].includes(m.key)).flatMap(m =>
    m.engine === '多格' || m.key === '单格_ADV'
      ? ['mode_' + m.key]
      : ['smode_bub_' + m.key + '_开', 'smode_bub_' + m.key + '_关']
  );
  const pair = ['eng_单格', 'eng_多格'];
  const egg = ['s_egg_on', 's_egg_off', 'm_egg_on', 'm_egg_off'];
  const expected = {
    '06': egg, '43': egg, '42': ['egg_on', 'egg_off'],
    '14': modes, '17': modes, '16': ['eng_单格', 'm_carrier', 'mode_多格_纯漫画'],
  };
  const initState = { gen: 14, engine: '单格', mode: '单格_轮换', bubble: '开', egg: '开', polaroidStyle: '轻小表情' };
  for (const g of '05 06 08 09 10 12 13 14 15 16 17 19 22 30 41 42 43'.split(' ')) {
    for (const r of (expected[g] || pair)) {
      const id = `zhjgate__${r}__${g}`;
      const meta = dc.parseGateMeta({ id });
      entries.push({ id, enabled: dc.evalGateMeta(meta, false, initState), triggerMode: 'always', content: id });
    }
  }
  return entries;
}

function loadPri14Entries(atlas) {
  for (const p of REAL_PRI14_CANDIDATES) {
    if (fs.existsSync(p)) {
      const json = JSON.parse(fs.readFileSync(p, 'utf8'));
      const box = json['pri双核全体验14'] || json;
      if (Array.isArray(box.entries)) return { entries: structuredClone(box.entries), isReal: true };
    }
  }
  return { entries: buildOfflinePri14Entries(atlas), isReal: false };
}

test('v650_director14_full_144_combos_and_polaroid_effbub: 双核14全144组合严格命中17组互斥、纯净无字静默气泡不改全局开关', () => {
  setupTestDom();
  const atlas = loadAtlasFresh();
  const dc = atlas.DirectorDualCore;
  const { entries, isReal } = loadPri14Entries(atlas);

  const inspected = dc.inspect(entries, null);
  assert.equal(inspected.error, undefined);
  assert.equal(inspected.state.gen, 14);
  assert.deepEqual(inspected.state.custom, []);
  assert.equal(inspected.state.repairs, 0);
  assert.equal(inspected.state.polaroidStyle, '轻小表情');
  assert.equal(inspected.state.polaroidCustom, false);
  assert.equal(inspected.gates.length, 73);
  if (isReal) assert.equal(inspected.state.activeEntries, 46);

  const v14Modes = dc.MODES.filter(m => !['单格_手札', '多格_手札'].includes(m.key));
  let comboCount = 0;
  for (const m of v14Modes) {
    for (const bubble of ['开', '关']) {
      for (const egg of ['开', '关']) {
        for (const polaroidStyle of ['轻小表情', '浓Emo贴纸', '纯净无字']) {
          const st = { gen: 14, engine: m.engine, mode: m.key, bubble, egg, polaroidStyle };
          dc.syncContainerGatesFromEntry0(inspected.gates, st);
          const enabledGates = inspected.gates.filter(g => dc.evalGateMeta(g.meta, g.enabled, st));
          assert.equal(enabledGates.length, 17, `组合 ${m.key}/${bubble}/${egg}/${polaroidStyle} 必须严格启用 17 条门控`);
          assert.equal(new Set(enabledGates.map(g => g.group)).size, 17);

          // 核验纯净无字在单格_拍立得时覆盖有效气泡为关，其余模式不受影响
          if (m.key === '单格_拍立得' && bubble === '开' && polaroidStyle === '纯净无字') {
            assert.ok(enabledGates.some(g => g.id === 'zhjgate__smode_bub_单格_拍立得_关__14'));
            assert.ok(enabledGates.some(g => g.id === 'zhjgate__smode_bub_单格_拍立得_关__17'));
          }
          if (m.key === '单格_推文' && bubble === '开' && polaroidStyle === '纯净无字') {
            assert.ok(enabledGates.some(g => g.id === 'zhjgate__smode_bub_单格_推文_开__14'));
            assert.ok(enabledGates.some(g => g.id === 'zhjgate__smode_bub_单格_推文_开__17'));
          }
          comboCount++;
        }
      }
    }
  }
  assert.equal(comboCount, 144);
});

test('v650_director14_polaroid_switch_and_tweet_dual_mix_lock: 拍立得三档原子写入、不改全局气泡及推文双拼限流全边界', () => {
  setupTestDom();
  const atlas = loadAtlasFresh();
  const dc = atlas.DirectorDualCore;
  const { entries } = loadPri14Entries(atlas);

  const commit = (action) => {
    const t = dc.inspect(entries, null);
    assert.equal(t.error, undefined);
    const plan = dc.plan(t, action);
    for (const c of plan.changes) c.item[c.key] = c.value;
    return dc.inspect(entries, plan.mix);
  };

  // 1. 切到单格_拍立得 + 纯净无字：全局气泡开关仍保持开，但门控为关；切到单格_推文自动恢复开
  let res = commit({ kind: 'mode', value: '单格_拍立得' });
  assert.equal(res.state.bubble, '开');
  res = commit({ kind: 'polaroid', value: '纯净无字' });
  assert.equal(res.state.polaroidStyle, '纯净无字');
  assert.equal(res.state.bubble, '开');
  assert.equal(entries.find(e => e.id === 'zhjgate__smode_bub_单格_拍立得_关__14').enabled, true);
  assert.equal(entries.find(e => e.id === 'zhjgate__smode_bub_单格_拍立得_开__14').enabled, false);

  res = commit({ kind: 'mode', value: '单格_推文' });
  assert.equal(res.state.bubble, '开');
  assert.equal(entries.find(e => e.id === 'zhjgate__smode_bub_单格_推文_开__14').enabled, true);

  // 2. 切回单格_轮换，测试「原画+推文」自由混排（v6.9.2 §25 解封）
  res = commit({ kind: 'mode', value: '单格_轮换' });
  assert.equal(res.state.mix.sBase, true);
  assert.equal(res.state.mix.sCarriers.includes('tweet'), false);

  // 点击 tweet_dual -> 一键设为「普通插画 + 动态推文帖」混排
  res = commit({ kind: 'mix', scope: 's', value: 'tweet_dual' });
  assert.equal(res.state.mix.sBase, true);
  assert.deepEqual(res.state.mix.sCarriers, ['tweet']);
  assert.deepEqual(res.state.custom, []);

  // 混排态点击经典载体 -> 自由追加而不是替换
  res = commit({ kind: 'mix', scope: 's', value: 'magazine' });
  assert.equal(res.state.mix.sBase, true);
  assert.deepEqual(res.state.mix.sCarriers.slice().sort(), ['magazine', 'tweet']);

  // 混排态独立取消某个经典载体 -> 正常移除，保留原画+推文
  res = commit({ kind: 'mix', scope: 's', value: 'magazine' });
  assert.equal(res.state.mix.sBase, true);
  assert.deepEqual(res.state.mix.sCarriers, ['tweet']);

  // 混排态关闭原画再重新打开原画 -> 始终保留 tweet
  res = commit({ kind: 'mix', scope: 's', value: 'base' });
  assert.equal(res.state.mix.sBase, false);
  assert.deepEqual(res.state.mix.sCarriers, ['tweet']);
  // 唯一剩余项不允许被清空
  assert.throws(() => dc.plan(res, { kind: 'mix', scope: 's', value: 'tweet' }), /至少需保留 1 种画面类型/);
  res = commit({ kind: 'mix', scope: 's', value: 'base' });
  assert.equal(res.state.mix.sBase, true);
  assert.deepEqual(res.state.mix.sCarriers, ['tweet']);

  // 修改数量后重新读取，依然识别标准配方
  res = commit({ kind: 'count', value: 10 });
  assert.equal(res.state.count, 10);
  assert.deepEqual(res.state.custom, []);
});

test('v650_director14_broken_preset_refuses_downgrade: 缺失新版门控或拍立得字段的损坏14预设严格拒写不降级', () => {
  setupTestDom();
  const atlas = loadAtlasFresh();
  const dc = atlas.DirectorDualCore;
  const { entries } = loadPri14Entries(atlas);

  // 删除一条推文门控 -> 拒写
  const missingGate = structuredClone(entries).filter(e => e.id !== 'zhjgate__smode_bub_单格_推文_开__14');
  assert.ok(dc.inspect(missingGate, null).error);

  // 删除一个拍立得风味变量 -> 拒写
  const missingPol = structuredClone(entries);
  missingPol[0].content = missingPol[0].content.replace(/\{@setvar::拍立得负面追加Tag::.*?@\}/, '');
  assert.ok(dc.inspect(missingPol, null).error);

  // 通过 Bridge 走定位时，仅含 14 配置中心但无门控的损坏预设也禁止误落入 generic 适配器
  const noGatesButV14Center = [structuredClone(entries[0])];
  globalThis.SillyTavern = {
    getContext: () => ({
      extensionSettings: {
        'st-chatu8': {
          current_llm_request_type_profile: 'default',
          llm_request_type_configs: { image_gen: { context_profile: 'broken14' } },
          test_context_profiles: { broken14: { entries: noGatesButV14Center } },
        },
      },
      saveSettingsDebounced: () => {},
    }),
  };
  const view = atlas.DirectorBridge.capture();
  assert.equal(view.connected, false);
  assert.equal(view.writable, false);
});
