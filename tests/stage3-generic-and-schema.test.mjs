import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const require = createRequire(import.meta.url);
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const samples = process.env.FANWORK_DIRECTOR_SAMPLES || 'E:/同人图鉴';
function loadSample(name) {
  const full = samples + '/' + name + '.json';
  return existsSync(full) ? JSON.parse(readFileSync(full, 'utf8').replace(/^\uFEFF/, '')) : null;
}

const realKunlun = loadSample('请在请求类型档案导入（kunlunide）');
const realDacheng = loadSample('st_chatu8_test_context_大乘初期—正文文生图');
const CFG_KEY = 'st_fanwork_greenlight_cfg_v1';
const MODAL_ID = 'st_fanwork_greenlight_v1_modal';

function makeSyntheticKunlun() {
  const entries = [
    {
      id: 'entry_ide_config_center',
      name: '⚙️【配置中心】输出结构与管道定义',
      enabled: true,
      triggerMode: 'always',
      content: '//* 【1. 产物数量】 *//\n{@setvar::生图数量::3-4@}\n{@setvar::think_tag::Tag_think@}\n{@setvar::payload_tag::images@}\n{@setvar::hidden_tag::hidden@}\n{@setvar::ide_workspace::D:/WS@}\n{@setvar::ide_compiler_cmd::run@}',
    },
    { id: 'entry_ide_forced_tool_switch', name: '⚙️【ToolCall强制开关】（强制锁定主工具，默认关闭）', enabled: false, triggerMode: 'always', content: 'mode="FORCED"' },
    { id: 'insert_rule', name: '插入机制', enabled: true, triggerMode: 'always', content: '数量：{@getvar::生图数量@}张' },
    ...Array.from({ length: 12 }, (_, i) => ({ id: 'trig_' + i, name: '【开关】词库' + i, enabled: true, triggerMode: 'trigger', content: 'tag_' + i })),
  ];
  return {
    kunlun_IDE_comfyui生图变量: { entries: structuredClone(entries) },
    kunlun_IDE_comfyui_anima生图变量: { entries: structuredClone(entries) },
    kunlun_IDE_nai生图变量: { entries: structuredClone(entries) },
  };
}

function makeSyntheticDacheng() {
  return {
    entries: [
      {
        id: 'entry_1768417331525_1',
        name: '生图数量在这改',
        enabled: true,
        triggerMode: 'always',
        content: '//* 【1. 产物数量】 *//\n{@setvar::生图数量::按正文长度估算基准数量，再根据独立视觉瞬间的丰富程度动态调整@}\n{@setvar::think_tag::Tag_think@}\n{@setvar::payload_tag::images@}\n{@setvar::terminal_commands::ls@}',
      },
      { id: 'entry_male', name: '男性向预设', enabled: true, triggerMode: 'always', content: 'male' },
      { id: 'entry_female', name: '女性向预设', enabled: false, triggerMode: 'always', content: 'female' },
      { id: 'entry_insert', name: '插入机制', enabled: true, triggerMode: 'always', content: '{@if {@getvar::彩蛋开关@} == 开@}彩蛋1{@/if@}{@if {@getvar::彩蛋开关@} == 关@}0{@/if@}' },
      { id: 'entry_multi', name: '## 条目七A：【开关】三人及以上多人大图尺寸（N≥3）', enabled: false, triggerMode: 'always', content: 'large' },
      { id: 'entry_egg', name: '彩蛋系统', enabled: true, triggerMode: 'always', content: '⚠️ {@getvar::彩蛋开关@} {@if {@getvar::彩蛋开关@} == 开@}go{@/if@}' },
    ],
  };
}

function bootEnv(t, presetsMap, activePresetName, extraConfigs = {}, preferences = {}) {
  const env = setupTestDom();
  env.localMap.set(CFG_KEY, JSON.stringify({ autoCheckScript: false, ...preferences }));
  delete globalThis.__FANWORK_ATLAS_LOCK__;
  delete require.cache[require.resolve('../src/fanwork-atlas.js')];
  const atlas = require('../src/fanwork-atlas.js');
  const settings = {
    current_llm_request_type_profile: '日常生图',
    llm_request_type_profiles: { 日常生图: { image_gen: { context_profile: activePresetName } } },
    llm_request_type_configs: { image_gen: { context_profile: activePresetName }, ...extraConfigs },
    test_context_profiles: presetsMap,
  };
  let saves = 0;
  const ctx = {
    extensionSettings: { 'st-chatu8': settings },
    saveSettingsDebounced() { assert.equal(this, ctx); saves++; },
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  t.after(() => {
    atlas.cleanupUI();
    delete globalThis.SillyTavern;
  });
  return { ...env, atlas, settings, ctx, saves: () => saves };
}

test('Stage 3 静态红线：director/controls.js 已双端装配、无非法颜色/localStorage 残留', () => {
  const css = read('src/director/director.css');
  assert.doesNotMatch(css, /backdrop-filter|#[a-f0-9]{3,8}\b|rgba?\(/i);
  assert.doesNotMatch(read('src/director/controls.js'), /localStorage|__ZHJ_DIRECTOR|eval\(|new Function/);
  const jsr = JSON.parse(read('update/atlas.json')).content;
  for (const bundle of [jsr, read('dist/st-extension.js')]) {
    assert.ok(bundle.includes('DirectorControls'), '双端产物必须包含 DirectorControls');
  }
  const docUrl = new URL('../docs/director-schema-v1.md', import.meta.url);
  if (existsSync(docUrl)) assert.ok(read('docs/director-schema-v1.md').includes('zhj_director_schema'));
});

test(`${realKunlun ? '本机真实昆仑三套预设' : '昆仑离线夹具'}：仅识别生图数量(3-4 无损)，零底层变量/词库/ToolCall 泄漏且无多余彩蛋卡`, t => {
  const kunlunPresets = realKunlun
    ? Object.fromEntries(Object.values(realKunlun.request_type_profiles).map(p => [
      p.image_gen.context_profile,
      structuredClone(realKunlun.context_presets[p.image_gen.context_profile]),
    ]))
    : makeSyntheticKunlun();
  const names = Object.keys(kunlunPresets);
  assert.equal(names.length, 3);
  const h = bootEnv(t, kunlunPresets, names[0]);
  const { capture, commit } = h.atlas.DirectorBridge;

  for (const pname of names) {
    h.settings.llm_request_type_configs.image_gen.context_profile = pname;
    const preset = kunlunPresets[pname];
    const originalSnap = structuredClone(preset);
    const v0 = capture();
    assert.equal(v0.connected, true);
    assert.equal(v0.writable, true);
    assert.equal(v0.adapter, 'generic');
    assert.equal(v0.eggState, null);
    assert.equal(h.atlas.directorEggLinkHtml(), '');
    assert.equal(v0.controls.length, 1, `${pname} 应当只暴露 1 个控件（生图数量）`);
    const cnt = v0.controls[0];
    assert.equal(cnt.kind, 'count');
    assert.equal(cnt.value, '3-4');
    assert.equal(cnt.originalValue, '3-4');
    assert.equal(cnt.hasProseRuleHint, false);

    // 修改为 2 后再恢复原值 3-4，逐字节对照非目标条目
    const r1 = commit(v0, { kind: 'ctrl-count', id: cnt.id, value: '2' });
    assert.equal(r1.ok, true);
    assert.equal(r1.view.controls[0].value, '2');
    assert.equal(r1.view.controls[0].originalValue, '3-4');
    assert.equal(r1.view.canUndo, true);
    assert.ok(preset.entries[0].content.includes('{@setvar::生图数量::2@}'));
    for (let i = 1; i < preset.entries.length; i++) {
      assert.deepEqual(preset.entries[i], originalSnap.entries[i], `${pname} 非目标条目 #${i} 必须逐字节不变`);
    }

    // 撤销恢复 3-4，整份预设逐字节还原
    const r2 = commit(r1.view, { kind: 'ctrl-undo' });
    assert.equal(r2.ok, true);
    assert.equal(r2.view.controls[0].value, '3-4');
    assert.equal(r2.view.canUndo, false);
    assert.ok(Buffer.from(JSON.stringify(preset)).equals(Buffer.from(JSON.stringify(originalSnap))));
  }
});

test(`${realDacheng ? '本机真实大乘初期' : '大乘初期离线夹具'}：自然语言数量+快照恢复、孤儿彩蛋安全补写、互斥倾向与明确开关`, t => {
  const preset = realDacheng ? structuredClone(Object.values(realDacheng)[0]) : makeSyntheticDacheng();
  const pname = realDacheng ? Object.keys(realDacheng)[0] : '大乘初期—正文文生图';
  const originalSnap = structuredClone(preset);
  const h = bootEnv(t, { [pname]: preset }, pname);
  const { capture, commit } = h.atlas.DirectorBridge;

  // 打开零写入
  const v0 = capture();
  assert.equal(h.saves(), 0);
  assert.equal(v0.adapter, 'generic');
  assert.equal(v0.eggState, 'unset');
  assert.match(h.atlas.directorEggLinkHtml(), /当前预设彩蛋 · 未配置/);
  assert.ok(Buffer.from(JSON.stringify(preset)).equals(Buffer.from(JSON.stringify(originalSnap))));

  const cCount = v0.controls.find(c => c.kind === 'count');
  const cEgg = v0.controls.find(c => c.kind === 'egg-setup');
  const cOrient = v0.controls.find(c => c.kind === 'exclusive');
  const cBig = v0.controls.find(c => c.kind === 'entry');
  assert.ok(cCount && cEgg && cOrient && cBig);
  assert.match(cCount.value, /^按正文长度估算基准数量/);
  assert.equal(cCount.hasProseRuleHint, true);
  assert.equal(cOrient.label, '画面倾向');
  assert.equal(cOrient.options.length, 2);
  assert.match(cBig.label, /三人及以上多人大图尺寸/);

  // 1. 宏注入字符严格拦截
  for (const bad of ['', '   ', '2@}{@setvar::x::1', '2\n3', '2::3', '2}}']) {
    const badRes = commit(capture(), { kind: 'ctrl-count', id: cCount.id, value: bad });
    assert.equal(badRes.ok, false);
  }
  assert.equal(h.saves(), 0);

  // 2. 改生图数量 -> 原值快照持久化 -> 一键恢复原策略
  const rCount = commit(capture(), { kind: 'ctrl-count', id: cCount.id, value: '3' });
  assert.equal(rCount.ok, true);
  assert.equal(rCount.view.controls.find(c => c.kind === 'count').value, '3');
  assert.equal(rCount.view.controls.find(c => c.kind === 'count').originalValue, cCount.value);
  const rRestore = commit(rCount.view, { kind: 'ctrl-restore-original', id: cCount.id });
  assert.equal(rRestore.ok, true);
  assert.equal(rRestore.view.controls.find(c => c.kind === 'count').value, cCount.value);

  // 3. 互斥倾向：正常切换 + 异常双开/双关时显示未明确且不自动改
  const femaleOpt = cOrient.options.find(o => o.label === '女性向');
  const rFem = commit(capture(), { kind: 'ctrl-exclusive', id: cOrient.id, value: femaleOpt.entryId });
  assert.equal(rFem.ok, true);
  assert.equal(rFem.view.controls.find(c => c.kind === 'exclusive').activeEntryId, femaleOpt.entryId);
  const maleEntry = preset.entries.find(e => e.name === '男性向预设');
  const femEntry = preset.entries.find(e => e.name === '女性向预设');
  maleEntry.enabled = true; femEntry.enabled = true;
  const vAmb = capture();
  assert.equal(vAmb.controls.find(c => c.kind === 'exclusive').activeEntryId, null);
  assert.equal(maleEntry.enabled, true);
  assert.equal(femEntry.enabled, true);

  // 4. 独立明确开关（三人及以上大图）
  const rBig = commit(capture(), { kind: 'ctrl-entry', id: cBig.id });
  assert.equal(rBig.ok, true);
  assert.equal(rBig.view.controls.find(c => c.id === cBig.id).enabled, true);

  // 5. 孤儿彩蛋安全补写一次 -> 转为普通 toggle 并正常开关，且不影响图鉴彩蛋注入开关
  const atlasEggBefore = h.atlas.getEggCfg().enabled;
  const rSetup = commit(capture(), { kind: 'ctrl-egg-setup', id: cEgg.id, value: '开' });
  assert.equal(rSetup.ok, true);
  assert.equal(rSetup.view.eggState, '开');
  assert.ok(preset.entries[0].content.includes('{@setvar::彩蛋开关::开@}'));
  const eggToggle = rSetup.view.controls.find(c => c.kind === 'toggle' && c.isEgg);
  assert.ok(eggToggle);
  const rFlip = commit(rSetup.view, { kind: 'ctrl-toggle', id: eggToggle.id });
  assert.equal(rFlip.ok, true);
  assert.equal(rFlip.view.eggState, '关');
  assert.ok(preset.entries[0].content.includes('{@setvar::彩蛋开关::关@}'));
  assert.equal(h.atlas.getEggCfg().enabled, atlasEggBefore);
});

test('通用适配边界：注释内变量忽略、多声明冲突拒写、独立彩蛋条目直控、{{setvar}} 语法保留', t => {
  const commentPreset = {
    entries: [
      {
        id: 'c0',
        name: '配置',
        enabled: true,
        triggerMode: 'always',
        content: '//* {@setvar::生图数量::99@} *//\n<!-- {@setvar::生图数量::88@} -->\n{{setvar::生图数量::2-3}}\n',
      },
      { id: 'c_egg', name: '彩蛋系统', enabled: false, triggerMode: 'always', content: '纯独立彩蛋正文，无变量引用' },
    ],
  };
  const h = bootEnv(t, { 注释与独立彩蛋: commentPreset }, '注释与独立彩蛋');
  const { capture, commit } = h.atlas.DirectorBridge;
  const v0 = capture();
  assert.equal(v0.controls.length, 2);
  const cnt = v0.controls.find(c => c.kind === 'count');
  const egg = v0.controls.find(c => c.kind === 'entry' && c.isEgg);
  assert.equal(cnt.value, '2-3');
  assert.equal(egg.enabled, false);
  const r1 = commit(v0, { kind: 'ctrl-count', id: cnt.id, value: '4' });
  assert.equal(r1.ok, true);
  assert.ok(commentPreset.entries[0].content.includes('{{setvar::生图数量::4}}'), '必须保留原 {{setvar}} 语法');
  assert.ok(commentPreset.entries[0].content.includes('//* {@setvar::生图数量::99@} *//'), '注释原样保留');
  const r2 = commit(r1.view, { kind: 'ctrl-entry', id: egg.id });
  assert.equal(r2.ok, true);
  assert.equal(commentPreset.entries[1].enabled, true);

  // 孤儿彩蛋若仅比较 true/false，不得误判为开/关补写；仅单边 == 开 则允许安全补写
  const boolEggPreset = {
    entries: [
      { id: 'b0', name: '配置', enabled: true, triggerMode: 'always', content: '{@setvar::生图数量::2@}' },
      { id: 'b1', name: '规则', enabled: true, triggerMode: 'always', content: '{@if {@getvar::气泡开关@} == 开@}x{@/if@}\n{@if {@getvar::彩蛋开关@} == true@}y{@/if@}' },
    ],
  };
  h.settings.test_context_profiles['布尔彩蛋'] = boolEggPreset;
  h.settings.llm_request_type_configs.image_gen.context_profile = '布尔彩蛋';
  assert.equal(capture().controls.some(c => c.isEgg), false, '彩蛋比较 true/false 且仅有无关气泡==开 时绝不误判补写');

  const singleBranchEgg = {
    entries: [
      { id: 's0', name: '配置', enabled: true, triggerMode: 'always', content: '{@setvar::生图数量::2@}' },
      { id: 's1', name: '规则', enabled: true, triggerMode: 'always', content: '{@if {@getvar::彩蛋开关@} == 开@}生成彩蛋{@/if@}' },
    ],
  };
  h.settings.test_context_profiles['单分支开彩蛋'] = singleBranchEgg;
  h.settings.llm_request_type_configs.image_gen.context_profile = '单分支开彩蛋';
  assert.equal(capture().controls.some(c => c.kind === 'egg-setup'), true, '仅判断 彩蛋开关==开 也应识别为安全可配置');

  // 多重声明冲突拒写
  const dupPreset = {
    entries: [{ id: 'd0', name: '重复', enabled: true, triggerMode: 'always', content: '{@setvar::生图数量::1@}\n{@setvar::生图数量::2@}' }],
  };
  h.settings.test_context_profiles['重复声明'] = dupPreset;
  h.settings.llm_request_type_configs.image_gen.context_profile = '重复声明';
  assert.equal(capture().connected, false);
});

test('Director Schema v1：4 种控件、6 控件上限、安全拦截与畸形 JSON 静默回退', t => {
  const schemaObj = {
    version: 1,
    author: '社区作者A',
    controls: [
      { type: 'count', label: '出图数', entryId: 'cfg', variable: '生图数量' },
      { type: 'toggle', label: '彩蛋开关', entryId: 'cfg', variable: '彩蛋开关', on: 'true', off: 'false' },
      { type: 'exclusive', label: '画风选择', options: [{ label: '赛璐璐', entryId: 'st_cel' }, { label: '厚涂', entryId: 'st_imp' }] },
      { type: 'entry', label: '特写增强', entryId: 'feat_close' },
      { type: 'count', label: '非法管道', entryId: 'cfg', variable: 'think_tag' },
      { type: 'entry', label: '非法词库', entryId: 'trig_bank' },
      { type: 'entry', label: '第7个超限', entryId: 'feat_extra' },
    ],
  };
  const preset = {
    entries: [
      { id: 'zhj_director_schema', name: 'zhj_director_schema', enabled: false, triggerMode: 'always', content: JSON.stringify(schemaObj) },
      { id: 'cfg', name: '配置', enabled: true, triggerMode: 'always', content: '{@setvar::生图数量::3@}\n{@setvar::彩蛋开关::true@}\n{@setvar::think_tag::T@}' },
      { id: 'st_cel', name: '赛璐璐', enabled: true, triggerMode: 'always', content: 'cel' },
      { id: 'st_imp', name: '厚涂', enabled: false, triggerMode: 'always', content: 'imp' },
      { id: 'feat_close', name: '特写增强', enabled: false, triggerMode: 'always', content: 'close' },
      { id: 'trig_bank', name: '动作词库', enabled: true, triggerMode: 'trigger', content: 'poses' },
      { id: 'feat_extra', name: '第7个超限', enabled: false, triggerMode: 'always', content: 'extra' },
    ],
  };
  const h = bootEnv(t, { Schema预设: preset }, 'Schema预设');
  const { capture, commit } = h.atlas.DirectorBridge;
  const v0 = capture();
  assert.equal(v0.adapter, 'schema-v1');
  assert.equal(v0.tierLabel, 'Schema 扩展');
  assert.equal(v0.author, '社区作者A');
  assert.equal(v0.controls.length, 4, '应排除管道变量、触发词库与超限第7项');
  assert.equal(v0.eggState, '开');
  assert.equal(preset.entries[0].enabled, false);

  // 执行 4 种控件操作
  const r1 = commit(v0, { kind: 'ctrl-count', id: v0.controls[0].id, value: '5' });
  assert.equal(r1.ok, true);
  assert.ok(preset.entries[1].content.includes('{@setvar::生图数量::5@}'));
  const r2 = commit(r1.view, { kind: 'ctrl-toggle', id: v0.controls[1].id });
  assert.equal(r2.ok, true);
  assert.ok(preset.entries[1].content.includes('{@setvar::彩蛋开关::false@}'));
  const r3 = commit(r2.view, { kind: 'ctrl-exclusive', id: v0.controls[2].id, value: 'st_imp' });
  assert.equal(r3.ok, true);
  assert.equal(preset.entries[2].enabled, false);
  assert.equal(preset.entries[3].enabled, true);
  const r4 = commit(r3.view, { kind: 'ctrl-entry', id: v0.controls[3].id });
  assert.equal(r4.ok, true);
  assert.equal(preset.entries[4].enabled, true);
  assert.equal(preset.entries[0].enabled, false, 'Schema 条目始终保持关闭');

  // 畸形 JSON 自动安全降级至 generic
  preset.entries[0].content = '{ bad json,,,';
  const vFallback = capture();
  assert.equal(vFallback.adapter, 'generic');
  assert.match(vFallback.schemaWarning, /JSON 格式有误/);
  assert.ok(vFallback.controls.some(c => c.kind === 'count'));
});

test('UI 联动：昆仑单卡居中、大乘初期自定义输入与彩蛋配置、首页快捷卡同步及共享预设锁定', async t => {
  const kunlunOne = makeSyntheticKunlun().kunlun_IDE_comfyui生图变量;
  const dcOne = makeSyntheticDacheng();
  const h = bootEnv(t, { 昆仑测试: kunlunOne, 大乘测试: dcOne }, '昆仑测试');
  await h.atlas.init();
  h.atlas.toggleModal();

  const modal = h.doc.getElementById(MODAL_ID);
  const quick = h.doc.getElementById('fg_status_director_quick');
  const pane = h.doc.getElementById('fg_pane_director');
  const genGrid = h.doc.getElementById('fg_dir_gen_grid');
  const findAct = (root, kind, val) => root.querySelectorAll('[data-dir-action]').find(b =>
    b.dataset.dirAction === kind && (val === undefined || b.dataset.dirValue === val));
  const click = el => {
    assert.ok(el && !el.disabled, '按钮应存在且可点击');
    modal.dispatchEvent({ type: 'click', target: el, stopPropagation() {}, preventDefault() {} });
  };

  // 1. 昆仑单卡：首页快捷卡可见 + 完整页单列(.single)
  assert.equal(quick.hidden, false);
  assert.equal(genGrid.classList.contains('single'), true);
  click(findAct(quick, 'ctrl-count', '2'));
  assert.ok(kunlunOne.entries[0].content.includes('{@setvar::生图数量::2@}'));

  // 2. 切到大乘测试：完整页多卡 + 自定义数量应用 + 孤儿彩蛋展开确认
  h.settings.llm_request_type_configs.image_gen.context_profile = '大乘测试';
  modal.querySelector('.fg-tab[data-tab="director"]').click();
  assert.equal(genGrid.classList.contains('single'), false);
  click(findAct(genGrid, 'ctrl-custom-open'));
  const customInp = genGrid.querySelectorAll('[data-dir-custom-input]')[0];
  assert.ok(customInp);
  customInp.value = '2-5';
  click(findAct(genGrid, 'ctrl-custom-apply'));
  assert.ok(dcOne.entries[0].content.includes('{@setvar::生图数量::2-5@}'));
  click(findAct(genGrid, 'ctrl-egg-setup-open'));
  click(findAct(genGrid, 'ctrl-egg-setup', '开'));
  assert.ok(dcOne.entries[0].content.includes('{@setvar::彩蛋开关::开@}'));

  // 3. 共享预设锁定：首页快捷卡自动隐藏零占地
  h.settings.llm_request_type_configs.char_design = { context_profile: '大乘测试' };
  modal.querySelector('.fg-tab[data-tab="status"]').click();
  assert.equal(quick.hidden, true);
});
