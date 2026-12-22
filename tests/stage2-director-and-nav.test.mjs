import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const require = createRequire(import.meta.url);
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const samples = process.env.FANWORK_DIRECTOR_SAMPLES || 'E:/同人图鉴';
function sample(name) {
  const path = samples + '/' + name + '.json';
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) : null;
}
const name = 'pri双核全体验8';
const real = sample(name)?.[name];
const kunlun = sample('请在请求类型档案导入（kunlunide）');
const dacheng = sample('st_chatu8_test_context_大乘初期—正文文生图');
const modes = ['单格_轮换','单格_纯插图','单格_ADV','单格_拍立得','单格_明信片','单格_剧场版','单格_杂志',
  '多格_轮换','多格_纯漫画','多格_拍立得','多格_明信片'];
const groups = '05 06 08 09 10 12 13 14 15 16 17 19 22 30 41 42 43'.split(' ');
const key = 'st_fanwork_greenlight_cfg_v1';
const modalId = 'st_fanwork_greenlight_v1_modal';
const readVar = (entry, k) => entry.content.split('{@setvar::' + k + '::')[1]?.split('@}')[0].trim();

// 独立按槽位列出应启用的 ID，不调用被测脚本的规则解析器。
function expectedIds(mode, bubble, egg) {
  const [engine] = mode.split('_');
  const single = engine === '单格';
  const carrier = !single || mode === '单格_ADV' ? 'mode_' + mode : 'smode_bub_' + mode + '_' + bubble;
  const flag = egg === '开' ? 'on' : 'off';
  return groups.map(group => {
    let rule = 'eng_' + engine;
    if (group === '14' || group === '17') rule = carrier;
    if (group === '16' && !single) rule = mode === '多格_纯漫画' ? 'mode_多格_纯漫画' : 'm_carrier';
    if (group === '06' || group === '43') rule = (single ? 's' : 'm') + '_egg_' + flag;
    if (group === '42') rule = 'egg_' + flag;
    return `zhjgate__${rule}__${group}`;
  }).sort();
}

// 在没有本机大文件的 CI 也跑相同矩阵，仅合成协议结构，不提交用户的预设正文。
function synthetic(core) {
  const ids = new Set();
  for (const mode of modes) for (const b of ['开','关']) for (const e of ['开','关']) {
    for (const id of expectedIds(mode, b, e)) ids.add(id);
  }
  const on = expectedIds(modes[0], '开', '开');
  const vars = { 引擎: '单格', 创作模式: modes[0], 气泡开关: '开', 彩蛋开关: '开', 生图数量: 7, 高潮页数量: 2,
    ...core.buildMixVariablesAndPreview(7, core.defaultMixPref()).vars, keep: '保留' };
  const content = Object.entries(vars).map(([k,v]) => `{@setvar::${k}::${v}@}`).join('\r\n');
  return { entries: [
    { id: 'entry_ide_config_center', enabled: true, role: 'system', triggerMode: 'always', content },
    ...[...ids].map(id => ({ id, enabled: on.includes(id), triggerMode: 'always', content: '原样保留' })),
    ...Array.from({ length: 33 }, (_, i) => ({ id: 'other' + i, content: '用户的词条', enabled: i < 28 })),
  ] };
}

function host(t, preferences = {}) {
  const env = setupTestDom();
  env.localMap.set(key, JSON.stringify({ autoCheckScript: false, ...preferences }));
  env.localMap.set('st_fanwork_greenlight_v1_release_v1', JSON.stringify({ latest: { version: '99.0.0' }, at: Date.now() }));
  delete globalThis.__FANWORK_ATLAS_LOCK__;
  delete globalThis.STBaiBaiImage;
  delete require.cache[require.resolve('../src/fanwork-atlas.js')];
  const atlas = require('../src/fanwork-atlas.js');
  const core = atlas.DirectorDualCore;
  const preset = real ? structuredClone(real) : synthetic(core);
  const other = structuredClone(preset);
  const settings = {
    current_llm_request_type_profile: '日常',
    current_test_context_profile: '勿改',
    llm_request_type_profiles: { 日常: { image_gen: { context_profile: '勿改' } } },
    llm_request_type_configs: { image_gen: { context_profile: name }, translation: { context_profile: '勿改' } },
    test_context_profiles: { [name]: preset, 勿改: other },
  };
  let saves = 0;
  const ctx = {
    extensionSettings: { 'st-chatu8': settings },
    saveSettingsDebounced() { assert.equal(this, ctx); saves++; },
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const { capture, commit } = atlas.DirectorBridge;
  const apply = (kind, value, scope) => {
    const result = commit(capture(), { kind, value, scope });
    assert.equal(result.ok, true, result.message);
    return result.view;
  };
  t.after(() => {
    atlas.cleanupUI();
    delete globalThis.SillyTavern;
    delete globalThis.STBaiBaiImage;
  });
  return { ...env, atlas, core, preset, other, settings, ctx, capture, commit, apply, saves: () => saves };
}

test('导航顺序、帮助与设置热区、安全区、滑杆、搜索上移和双端装配', () => {
  const mount = read('src/ui/modal-mount.js');
  const nav = read('src/ui/interface.js');
  const css = read('src/ui/interface.css') + read('src/ui/appearance.css');
  const tabs = mount.slice(mount.indexOf('<div class="fg-tabs"'), mount.indexOf('<div class="fg-body"'));
  const sequence = [...tabs.matchAll(/data-tab="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(sequence, ['status','works','outfits','director','eggs','moyutai','baibai','settings','guide']);
  assert.deepEqual(sequence.slice(0, 6), ['status','works','outfits','director','eggs','moyutai']);
  assert.match(tabs, /data-tab="director".*atlasIcon\('sliders'\).*<span>预设/);
  assert.match(css, /grid-auto-flow:\s*column;grid-auto-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(css, /\.fg-tabs :is\(\[data-tab="settings"\],\[data-tab="guide"\]\)/);
  assert.doesNotMatch(read('src/eggs/moyutai.css'), /fg-mode-moyutai \.fg-tabs|repeat\(7,\s*minmax\(0, 1fr\)\) !important/);
  assert.doesNotMatch(mount + nav + css + read('src/ui/updates.js') + read('src/ui/float-ball.js'), /fg_nav_more|fg_nav_sheet|nav-sheet|fg-menu-grid/);
  const top = mount.slice(mount.indexOf('<div class="fg-hd-top"'), mount.indexOf('<div class="fg-tabs"'));
  assert.match(top, /fg_mobile_help[\s\S]*?同人图鉴.*\?<\/span>[\s\S]*fg_cmd_jump[\s\S]*fg_mobile_search[\s\S]*fg_mobile_settings[\s\S]*fg_power_quick[\s\S]*fg_quick_scan[\s\S]*fg_close_btn/);
  assert.doesNotMatch(tabs, /fg_cmd_jump/);
  assert.match(mount, /e.ctrlKey \|\| e.metaKey/);
  assert.match(css, /max-width:1100px\) and \(min-width:900px\)[\s\S]*?#fg_cmd_jump \.fg-kbd \{display:none/);
  assert.match(css, /\.fg-brand-wrap \{[^}]*min-height:44px/);
  assert.match(css, /#fg_mobile_settings,#fg_power_quick,#fg_close_btn\) \{[^}]*width:44px;height:44px/);
  assert.match(css, /\.fg-mode-moyutai \.fg-hd \.fg-tabs[^\n]*display:none!important/);
  assert.match(css, /\.fg-kb-open \.fg-hd \.fg-tabs/);
  for (const width of [360,390,430]) for (const n of [6,7]) assert.ok((width - 12 - (n - 1) * 2) / n >= 44);
  assert.match(mount, /fg-kpi-grid[\s\S]*fg_status_director_quick[\s\S]*fg-status-workbench/);
  assert.match(mount, /data-pane="settings"[\s\S]*fg_theme_sel[\s\S]*fg_settings_guide[\s\S]*fg_remember_tab[\s\S]*fg_release_card/);
  assert.equal(mount.match(/id="fg_theme_sel"/g).length, 1);
  assert.doesNotMatch(read('src/director/director.css'), /backdrop-filter|#[a-f0-9]{3,8}\b|rgba?\(/i);
  assert.doesNotMatch(['bridge','dual-core','help-data','panel'].map(f => read('src/director/' + f + '.js')).join('\n'), /localStorage|__ZHJ_DIRECTOR|findDualCoreContainersInNode/);
  const jsr = JSON.parse(read('update/atlas.json')).content;
  for (const bundle of [jsr, read('dist/st-extension.js')]) {
    for (const module of ['DirectorBridge','DirectorDualCore','DirectorHelp','mountDirector']) assert.ok(bundle.includes(module));
    assert.doesNotMatch(bundle, /fg_nav_sheet|fg_nav_more/);
  }
  assert.match(read('dist/st-extension.css'), /#st_fanwork_greenlight_v1_modal \.fg-director/);
  assert.match(jsr, /\.fg-dir-grid/);
});

test('运行配置优先、唯一编辑目标、没有智绘姬和两类第三方预设只读', t => {
  const h = host(t);
  const { settings, ctx, capture, commit, preset, other } = h;
  const untouched = JSON.stringify(other);
  Object.defineProperty(ctx.extensionSettings, '不应遍历', { enumerable: true, get() { throw Error('全局扫描'); } });
  Object.defineProperty(settings.test_context_profiles, 'pri双核全体验99', { enumerable: true, get() { throw Error('跨预设'); } });
  const start = capture();
  assert.equal(start.profileName, '日常');
  assert.equal(start.presetName, name);
  assert.equal(start.temporary, true);
  assert.equal(start.writable, true);
  assert.equal(h.saves(), 0);
  const result = commit(start, { kind: 'egg' });
  assert.equal(result.message, '已应用 · 下次生图生效');
  assert.equal(h.saves(), 1);
  assert.equal(readVar(preset.entries[0], '彩蛋开关'), '关');
  assert.equal(JSON.stringify(other), untouched);
  assert.equal(settings.current_test_context_profile, '勿改');
  assert.equal(settings.llm_request_type_profiles.日常.image_gen.context_profile, '勿改');
  const emptyPreset = { entries: [{ id: 'plain_note', name: '普通说明', enabled: true, triggerMode: 'always', content: '无变量规则' }] };
  const emptyRaw = JSON.stringify(emptyPreset);
  settings.test_context_profiles['空白第三方'] = emptyPreset;
  settings.llm_request_type_configs.image_gen.context_profile = '空白第三方';
  const emptyView = capture();
  assert.equal(emptyView.presetName, '空白第三方');
  assert.match(emptyView.reason, /没有可识别的快捷配置/);
  assert.equal(commit(emptyView, { kind: 'count', value: 3 }).ok, false);
  assert.equal(JSON.stringify(emptyPreset), emptyRaw);
  delete settings.llm_request_type_configs.image_gen;
  assert.equal(capture().writable, false);
  delete ctx.extensionSettings['st-chatu8'];
  assert.match(capture().reason, /未检测到智绘姬/);
  assert.equal(h.saves(), 1);
});

test('任一冲突都会在点击时重新检测，隐藏或其他预设的编辑器不误锁', t => {
  const { doc, makeEl, atlas, settings, capture, commit, ctx, preset, saves } = host(t);
  const raw = JSON.stringify(preset);
  const current = settings.llm_request_type_configs;
  const editor = makeEl('select');
  editor.id = 'ch-test_context_select'; editor.value = name; editor.hidden = true;
  doc.body.append(editor);
  const conflict = (on, off, reason) => {
    const old = capture();
    assert.equal(old.writable, true);
    on();
    assert.equal(capture().writable, false);
    const result = commit(old, { kind: 'bubble' });
    assert.equal(result.ok, false);
    assert.match(result.message, reason);
    off();
    assert.equal(saves(), 0);
    assert.equal(JSON.stringify(preset), raw);
  };
  for (const type of ['char_design','translation']) {
    conflict(() => current[type] = { context_profile: name }, () => delete current[type], /共用/);
  }
  const runtime = atlas.moyutaiGetRuntime();
  conflict(() => runtime.sandboxBorrowed = true, () => runtime.sandboxBorrowed = false, /摸鱼台/);
  conflict(() => editor.hidden = false, () => editor.value = '勿改', /编辑/);
  assert.equal(capture().writable, true);
  editor.hidden = true;
  editor.value = name;
  for (const id of ['ch-preset-entries-container','ch-entry-edit-modal']) {
    const el = makeEl(); el.id = id;
    conflict(() => doc.body.append(el), () => el.remove(), /编辑/);
  }
  const save = ctx.saveSettingsDebounced;
  conflict(() => delete ctx.saveSettingsDebounced, () => ctx.saveSettingsDebounced = save, /保存接口/);
  ctx.saveSettingsDebounced = () => { throw Error('拒绝保存'); };
  assert.match(commit(capture(), { kind: 'mode', value: '多格_明信片' }).message, /未能应用/);
  assert.equal(JSON.stringify(preset), raw);
  ctx.saveSettingsDebounced = save;
  const before = capture();
  Object.freeze(preset.entries.find(e => e.id.startsWith('zhjgate__')));
  assert.equal(capture().writable, false);
  assert.match(commit(before, { kind: 'egg' }).message, /只读字段/);
  assert.equal(JSON.stringify(preset), raw);
  assert.equal(saves(), 0);
});

test('写入前核对档案、运行预设、条目 ID、原文、引用和门控原值，缺失或重复目标整组拒写', t => {
  const h = host(t);
  const { settings, preset, capture, commit } = h;
  const check = (obj, prop, value) => {
    const before = capture();
    const old = obj[prop];
    obj[prop] = value;
    const raw = JSON.stringify(settings);
    const result = commit(before, { kind: 'egg' });
    assert.equal(result.ok, false);
    assert.equal(result.message, '智绘姬配置已变化，已刷新当前预设');
    assert.equal(JSON.stringify(settings), raw);
    obj[prop] = old;
  };
  const entries = preset.entries, center = entries[0], gate = entries.find(e => e.id.startsWith('zhjgate__'));
  check(settings, 'current_llm_request_type_profile', '另一档案');
  check(settings.llm_request_type_configs.image_gen, 'context_profile', '勿改');
  check(center, 'id', '手改ID');
  check(center, 'content', center.content.replace('生图数量::7', '生图数量::9'));
  check(gate, 'enabled', !gate.enabled);
  check(gate, 'id', gate.id + 'x');
  check(preset, 'entries', structuredClone(entries));
  check(entries, 0, { ...center });
  check(center, 'enabled', false);
  check(center, 'content', center.content + '\n{@setvar::生图数量::7@}');
  check(preset, 'entries', entries.filter(e => e !== gate));
  check(preset, 'entries', [...entries, { ...gate }]);
  check(preset, 'entries', [...entries, { ...center, id: 'copy' }]);
  assert.equal(h.saves(), 0);
});

test(`${real ? '本机真实 pri双核全体验8' : '双核协议离线夹具'} · 11 × 2 × 2 全部 44 种组合各命中指定 17 个 ID，逐字节保留其它内容`, t => {
  const { preset, other, core, apply, capture } = host(t);
  assert.deepEqual(core.MODES.filter(m => !['单格_推文', '单格_手札', '多格_手札'].includes(m.key)).map(m => m.key), modes);
  const original = structuredClone(preset);
  const untouched = JSON.stringify(other);
  assert.equal(original.entries.length, 103);
  assert.equal(original.entries.filter(e => e.id.startsWith('zhjgate__')).length, 69);
  let n = 0;
  for (const mode of modes) for (const bubble of ['开','关']) for (const egg of ['开','关']) {
    let view = apply('mode', mode);
    if (view.bubble !== bubble) view = apply('bubble');
    if (view.egg !== egg) view = apply('egg');
    const allowed = expectedIds(mode, bubble, egg);
    const gates = preset.entries.filter(e => e.id.startsWith('zhjgate__') && e.enabled);
    assert.deepEqual(gates.map(e => e.id).sort(), allowed);
    assert.equal(new Set(gates.map(e => e.id.split('__')[2])).size, 17);
    assert.equal(capture().activeEntries, 46);
    const expected = structuredClone(original);
    for (const e of expected.entries) {
      if (e.id.startsWith('zhjgate__')) e.enabled = allowed.includes(e.id);
    }
    for (const [k,v] of Object.entries({ 引擎: mode.split('_')[0], 创作模式: mode, 气泡开关: bubble, 彩蛋开关: egg })) {
      const e = expected.entries[0];
      e.content = e.content.replace(`{@setvar::${k}::${readVar(e, k)}@}`, `{@setvar::${k}::${v}@}`);
    }
    assert.ok(Buffer.from(JSON.stringify(expected)).equals(Buffer.from(JSON.stringify(preset))), [mode, bubble, egg].join(' / '));
    n++;
  }
  assert.equal(n, 44);
  assert.equal(JSON.stringify(other), untouched);
});

test('旧代协议与 9 代结构回归、杂志拦截、门控自愈只在用户操作时触发', t => {
  const { preset, capture, commit, apply, saves } = host(t);
  const raw = structuredClone(preset.entries);
  for (const gen of [4, 5, 9]) {
    preset.entries = structuredClone(raw).filter(e => gen !== 4 || !e.id.startsWith('zhjgate__smode_bub_单格_杂志_'));
    const center = preset.entries[0];
    if (gen < 8) center.content = center.content.replace(/\{@setvar::[单多]格(?:轮换配比说明|允许载体白名单|禁用载体黑名单)::.*?@\}/g,'');
    else center.content = '//* pri双核全体验9\n' + center.content;
    const gates = preset.entries.filter(e => e.id.startsWith('zhjgate__'));
    gates.forEach(e => e.enabled = true);
    const before = saves();
    const first = capture();
    assert.equal(first.gen, gen);
    assert.equal(capture().repairs, gates.length - 17);
    assert.equal(saves(), before);
    if (gen === 4) {
      assert.match(commit(first, { kind: 'mode', value: '单格_杂志' }).message, /不含杂志/);
      assert.equal(saves(), before);
    }
    assert.equal(apply('repair').repairs, 0);
    assert.equal(gates.filter(e => e.enabled).length, 17);
    assert.equal(saves(), before + 1);
    for (const m of modes.filter(m => gen !== 4 || m !== '单格_杂志')) {
      let view = apply('mode', m);
      for (const bubble of ['开','关']) for (const egg of ['开','关']) {
        if (view.bubble !== bubble) view = apply('bubble');
        if (view.egg !== egg) view = apply('egg');
        assert.deepEqual(gates.filter(e => e.enabled).map(e => e.id).sort(), expectedIds(m, bubble, egg));
      }
    }
  }
});

test('轮换池、配额、白名单、黑名单与独立记忆，拒绝空池并保护作者自定义内容', t => {
  const { core, preset, apply, commit, capture, atlas, localMap } = host(t);
  const entry = preset.entries[0];
  const initialM = readVar(entry, '多格轮换配比说明');
  assert.equal(core.getSingleCatalog(8).length, 6);
  assert.equal(core.getSingleCatalog(14).length, 7);
  assert.equal(core.SINGLE_MIX_CATALOG.length, 8);
  assert.equal(core.getMangaCatalog(14).length, 3);
  assert.equal(core.MANGA_MIX_CATALOG.length, 4);
  apply('mix','plain','s');
  assert.match(readVar(entry, '单格轮换配比说明'), /100% 全部输出/);
  assert.match(commit(capture(), { kind: 'mix', value: 'base', scope: 's' }).message, /至少/);
  apply('mix','postcard','s');
  assert.match(readVar(entry,'单格允许载体白名单'), /明信片/);
  assert.doesNotMatch(readVar(entry,'单格允许载体白名单'), /拍立得/);
  assert.match(readVar(entry,'单格禁用载体黑名单'), /拍立得.*ornate border/);
  for (const [ratio, s, c] of [['5:2',5,2],['4:3',4,3],['3:4',3,4]]) {
    const v = apply('mix',ratio,'s');
    const info = core.buildMixVariablesAndPreview(7, v.mix);
    assert.ok(info.sPreview.includes(`${s} 张无框原画 + ${c} 张`));
    assert.equal(readVar(entry, '单格轮换配比说明'), info.vars['单格轮换配比说明']);
  }
  assert.equal(readVar(entry,'多格轮换配比说明'), initialM);
  apply('mix','carriers','s');
  assert.match(readVar(entry,'单格轮换配比说明'), /0 张无框原画/);
  assert.equal(commit(capture(), { kind: 'mix', scope: 's', value: 'postcard' }).ok, false);
  apply('mode','多格_轮换');
  apply('mix','plain','m');
  apply('mix','m_movie','m');
  apply('mix','5:2','m');
  const v = apply('count',10);
  assert.match(readVar(entry,'多格轮换配比说明'), /7 页.*3 页/);
  assert.match(readVar(entry,'多格允许载体白名单'), /黑遮幅/);
  assert.match(readVar(entry,'多格禁用载体黑名单'), /明信片/);
  assert.match(readVar(entry,'单格轮换配比说明'), /10 张/);
  assert.deepEqual(v.mix.sCarriers, ['postcard']);
  assert.equal(v.mix.sRatio, '3:4');
  atlas.PersistStore.flushAll();
  assert.deepEqual(JSON.parse(localMap.get(key)).directorMix.mix, v.mix);
  assert.equal(apply('mix','reset','m').mix.mRatio, '4:3');
  const custom = '作者自己设定的配比，请保留';
  entry.content = entry.content.replace(readVar(entry,'多格轮换配比说明'), custom);
  assert.deepEqual(capture().custom, ['m']);
  assert.equal(commit(capture(),{ kind:'count', value:3 }).ok, false);
  apply('egg');
  assert.equal(readVar(entry,'多格轮换配比说明'), custom);
});

test('1–30 张步进与直接输入、切多格和下调数量时同步限制高潮页，保留原始空白', t => {
  const { apply, capture, preset, commit } = host(t);
  const entry = preset.entries[0];
  entry.content = entry.content.replace('生图数量::7@}', '生图数量::  7 \t@}').replace(/\r?\n/g, '\r\n');
  assert.equal(apply('count', 31).count, 30);
  assert.match(entry.content, /生图数量::  30 \t@\}\r\n/);
  apply('mode','多格_纯漫画');
  assert.equal(apply('climax', 30).climax, 15);
  assert.equal(apply('count', 7).climax, 4);
  assert.equal(apply('climax', -1).climax, 0);
  apply('climax', 4);
  apply('mode','单格_ADV');
  assert.equal(apply('count', 0).count, 1);
  assert.equal(apply('mode','多格_轮换').climax, 1);
  assert.equal(commit(capture(), { kind:'count', value:'1@}{@setvar::引擎::错' }).ok, false);
});

async function mounted(t, preferences) {
  const h = host(t, preferences);
  await h.atlas.init();
  h.atlas.toggleModal();
  const byId = id => h.doc.getElementById(id);
  const modal = byId(modalId), quick = byId('fg_status_director_quick'), pane = byId('fg_pane_director');
  const tab = k => modal.querySelector(`.fg-tab[data-tab="${k}"]`);
  const action = (root, kind, value) => root.querySelectorAll('[data-dir-action]').find(b =>
    b.dataset.dirAction === kind && (value === undefined || b.dataset.dirValue === value));
  const label = (root, k) => root.querySelectorAll('[data-dir-text]').find(b => b.dataset.dirText === k);
  const click = b => {
    assert.ok(b && !b.disabled, '操作按钮存在且可点击');
    modal.dispatchEvent({ type: 'click', target: b, stopPropagation() {}, preventDefault() {} });
  };
  return { ...h, modal, quick, pane, byId, tab, action, click, label };
}

test('冷启动恢复预设页和折叠偏好，重开只读取最新配置，不自动修复门控', async t => {
  const h = await mounted(t, { rememberLastTab: true, lastActiveTab: 'director', directorQuickCollapsed: true });
  const { atlas, tab, preset, byId, label, pane, saves, action, click } = h;
  assert.equal(tab('director').getAttribute('aria-current'), 'page');
  assert.equal(byId('fg_dir_quick_bar').hidden, true);
  atlas.toggleModal();
  const gate = preset.entries.find(e => e.id.startsWith('zhjgate__') && !e.enabled);
  gate.enabled = true;
  const before = JSON.stringify(preset);
  atlas.toggleModal();
  click(action(pane, 'refresh'));
  assert.equal(tab('director').getAttribute('aria-current'), 'page');
  assert.match(label(pane, 'status').textContent, /1 条门控/);
  assert.equal(JSON.stringify(preset), before);
  assert.equal(saves(), 0);
  click(action(pane, 'repair'));
  assert.equal(gate.enabled, false);
  assert.equal(saves(), 1);
});

test('手机入口、桌面更新红点、设置明暗切换、可选页签记忆与柏宝绘离线回退', async t => {
  const { atlas, tab, byId, modal, localMap, saves } = await mounted(t);
  assert.equal(tab('baibai').style.display, 'none');
  let probes = 0;
  globalThis.STBaiBaiImage = { apiVersion: 1, getCharacters() { probes++; return { characters: [] }; } };
  atlas.renderBaiBaiPanel(modal);
  assert.equal(tab('baibai').style.display, '');
  assert.equal(probes, 0);
  delete globalThis.STBaiBaiImage;
  for (const mode of ['inject','outlet']) {
    atlas.setBaiBaiRelayMode(mode);
    atlas.renderBaiBaiPanel(modal);
    assert.equal(tab('baibai').style.display, '');
    tab('baibai').click();
    assert.equal(byId('fg_baibai_relay_mode').value, mode);
    assert.match(byId('fg_baibai_backend_badge').textContent, /未检测到/);
  }
  atlas.setBaiBaiRelayMode('off');
  atlas.renderBaiBaiPanel(modal);
  assert.equal(tab('baibai').style.display, 'none');
  assert.equal(tab('status').getAttribute('aria-current'), 'page');
  for (const b of [tab('settings'), byId('fg_mobile_settings')]) assert.ok(b.classList.contains('fg-has-update'));
  byId('fg_release_skip').click();
  for (const b of [tab('settings'), byId('fg_mobile_settings')]) assert.equal(b.classList.contains('fg-has-update'), false);
  byId('fg_mobile_help').click();
  assert.equal(tab('guide').getAttribute('aria-current'), 'page');
  byId('fg_guide_back').click();
  assert.equal(tab('status').getAttribute('aria-current'), 'page');
  tab('director').click();
  atlas.toggleModal(); atlas.toggleModal();
  assert.equal(tab('status').getAttribute('aria-current'), 'page');
  byId('fg_mobile_settings').click();
  assert.equal(tab('settings').getAttribute('aria-current'), 'page');
  byId('fg_settings_guide').click(); byId('fg_guide_back').click();
  assert.equal(tab('settings').getAttribute('aria-current'), 'page');
  modal.querySelectorAll('[data-theme-option]').find(el => el.dataset.themeOption === 'dark').click();
  assert.equal(byId('fg_theme_sel').value, 'dark');
  const remember = byId('fg_remember_tab');
  remember.checked = true;
  remember.dispatchEvent({ type: 'change', target: remember });
  tab('director').click();
  atlas.PersistStore.flushAll();
  assert.equal(JSON.parse(localMap.get(key)).lastActiveTab, 'director');
  atlas.toggleModal(); atlas.toggleModal();
  assert.equal(tab('director').getAttribute('aria-current'), 'page');
  assert.equal(saves(), 0);
});

test('预设页与首页快捷卡同步增量更新、预设彩蛋独立、收起记忆及只读零占地', async t => {
  const h = await mounted(t);
  const { atlas, quick, pane, label, click, action, localMap, capture, tab, saves, settings, byId } = h;
  assert.equal(quick.hidden, false);
  assert.equal(label(quick, 'preset').textContent, name);
  assert.equal(label(quick, 'count').textContent, '7');
  const input = pane.querySelectorAll('[data-dir-input]').find(b => b.dataset.dirInput === 'count');
  const egg = action(quick, 'egg');
  const original = atlas.getEggCfg().enabled;
  click(action(quick, 'collapse'));
  assert.equal(JSON.parse(localMap.get(key)).directorQuickCollapsed, true);
  assert.equal(byId('fg_dir_quick_bar').hidden, true);
  click(action(quick, 'collapse'));
  click(action(quick, 'director'));
  click(action(pane, 'refresh'));
  assert.equal(saves(), 0);
  tab('status').click();
  click(action(quick, 'step', '1'));
  assert.equal(input.value, '8');
  assert.equal(label(quick, 'count').textContent, '8');
  click(action(quick, 'engine', '多格'));
  assert.equal(action(pane, 'mode', '多格_轮换').getAttribute('aria-pressed'), 'true');
  click(egg);
  assert.equal(capture().egg, '关');
  assert.equal(label(pane, 'egg').textContent, '已关闭');
  assert.match(atlas.directorEggLinkHtml(), /当前预设彩蛋 · 已关闭.*前往调整/);
  assert.equal(atlas.getEggCfg().enabled, original);
  atlas.getEggCfg().enabled = !original;
  tab('director').click();
  assert.equal(capture().egg, '关');
  assert.ok(label(pane, 'atlasEgg').textContent.endsWith(!original ? '已开启' : '未开启'));
  click(action(pane, 'bubble'));
  assert.equal(action(quick, 'bubble').getAttribute('aria-pressed'), 'false');
  input.value = '3'; input.focus();
  pane.dispatchEvent({ type: 'change', target: input });
  assert.equal(h.doc.activeElement, input);
  assert.equal(label(quick, 'count').textContent, '3');
  assert.equal(action(quick, 'egg'), egg);
  assert.equal(byId('fg_director_feedback').textContent, '已应用 · 下次生图生效');
  const n = saves();
  click(action(pane, 'eggs'));
  await new Promise(resolve => setImmediate(resolve));
  const eggs = byId('fg_pane_eggs');
  assert.equal(tab('eggs').getAttribute('aria-current'), 'page');
  assert.match(eggs.innerHTML, /当前预设彩蛋 · 已关闭/);
  click(action(eggs, 'director'));
  assert.equal(tab('director').getAttribute('aria-current'), 'page');
  assert.equal(saves(), n);
  settings.llm_request_type_configs.char_design = { context_profile: name };
  tab('status').click();
  assert.ok(quick.hidden);
  assert.match(label(pane, 'status').textContent, /共用/);
  settings.llm_request_type_configs.image_gen.context_profile = 'missing';
  tab('director').click();
  assert.ok(quick.hidden);
  assert.equal(atlas.directorEggLinkHtml(), '');
  assert.equal(saves(), n);
});

test('30 项帮助与实时诊断、目录上下项循环、Esc 和遮罩只关顶层，漂移后首页刷新', async t => {
  const { atlas, pane, tab, byId, action, click, capture, saves, quick, pressEscape, settings, label } = await mounted(t);
  const { HELP_CATALOG, buildLiveHelpHint } = atlas.DirectorHelp;
  assert.equal(new Set(HELP_CATALOG.map(h => h.key)).size, 30);
  for (const h of HELP_CATALOG) {
    assert.ok(h.effect.length > 10 && h.mech.length && h.tip.length > 10);
    assert.ok(action(pane, 'help', h.key), h.key);
  }
  assert.match(buildLiveHelpHint('overview', capture()), /103.*46/);
  assert.match(buildLiveHelpHint('ctrl_climax', capture()), /上限为 4/);
  assert.match(buildLiveHelpHint('mix_pool', capture()), /4 张无框原画/);
  tab('director').click();
  click(action(pane,'help','directory'));
  const dialog = byId('fg_director_help');
  assert.ok(dialog.open);
  assert.equal(dialog.querySelectorAll('[data-dir-action]').filter(b => b.dataset.dirAction === 'help').length, 30);
  click(action(dialog,'help','overview'));
  assert.match(dialog.innerHTML, /1 \/ 30/);
  click(action(dialog,'help','ctrl_wardrobe_gender'));
  assert.match(dialog.innerHTML, /30 \/ 30/);
  pressEscape();
  assert.equal(dialog.open, false);
  assert.equal(atlas.OverlayStack.peek()?.id, 'atlas-modal');
  click(action(pane,'help','mode_单格_ADV'));
  click(dialog);
  assert.equal(dialog.open, false);
  assert.equal(saves(), 0);
  tab('status').click();
  settings.llm_request_type_configs.image_gen.context_profile = '勿改';
  click(action(quick, 'egg'));
  assert.equal(saves(), 0);
  assert.equal(label(quick,'preset').textContent, '勿改');
  assert.match(byId('fg_director_quick_feedback').textContent, /智绘姬配置已变化/);
});
