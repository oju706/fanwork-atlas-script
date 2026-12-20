import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const require = createRequire(import.meta.url);
const { createSTAdapter } = require('../src/platform/st-adapter.js');
const { assembleAtlasSource, assembleNativeStyles, assembleWorkerSource } = require('../src/assembler.js');
const file = (name) => new URL('../' + name, import.meta.url);
const read = (name) => readFileSync(file(name), 'utf8');
const pkg = JSON.parse(read('package.json'));
const manifest = JSON.parse(read('manifest.json'));
const jsrBase = 'dist/同人图鉴_v' + pkg.version + '_绿灯动态联动';
const native = (ctx, extra = {}) => createSTAdapter({
  target: 'native', root: { SillyTavern: { getContext: () => ctx } }, ...extra,
});

test('原生世界书双向映射保留出口、未知字段、禁用状态和书级元数据，立即保存再刷新', async () => {
  const data = {
    source: { custom: true },
    entries: {
      0: { uid: 0, comment: '状态', disable: true, position: 0, constant: false, selective: true },
      12: {
        uid: 12, comment: '角色', content: '正文', disable: false, position: 7, outletName: 'fanwork_atlas',
        order: 211, depth: 0, role: 2, key: ['甲'], keysecondary: ['乙'], selectiveLogic: 3,
        constant: true, selective: false, probability: 0, extensions: { user: '保留' }, extra: ['ab'],
      },
    },
  };
  const original = structuredClone(data);
  const calls = [];
  const ctx = {
    loadWorldInfo: async (name) => { assert.equal(name, '书'); return data; },
    async saveWorldInfo(...args) {
      assert.equal(this, ctx);
      await Promise.resolve();
      calls.push(['save', ...args]);
    },
    reloadWorldInfoEditor: (...args) => calls.push(['reload', ...args]),
  };
  const st = native(ctx);
  const entries = await st.getWorldbook('书');
  assert.deepEqual(entries.map((e) => [e.uid, e.enabled]), [[0, false], [12, true]]);
  const item = entries[1];
  assert.deepEqual(item.position, { type: 'outlet', order: 211, depth: 0, role: 'assistant' });
  assert.equal(item.outletName, 'fanwork_atlas');
  assert.equal(item.name, '角色');
  assert.equal(item.probability, 0);
  assert.equal(item.constant, true);
  assert.equal(item.selective, false);
  assert.deepEqual(item.keys, ['甲']);
  assert.deepEqual(item.secondaryKeys, ['乙']);
  assert.deepEqual(item.strategy.keys_secondary, { keys: ['乙'], logic: 'and_all' });
  assert.deepEqual(item._raw, original.entries[12]);
  entries[0].enabled = true;
  item.enabled = false;
  item.content = '替换';
  item.position.order = 0;
  item.strategy.keys.push('丙');
  item.secondaryKeys = ['丁'];
  await st.replaceWorldbook('书', entries);
  const expected = structuredClone(original);
  expected.entries[0].disable = false;
  Object.assign(expected.entries[12], { disable: true, content: '替换', order: 0, key: ['甲', '丙'], keysecondary: ['丁'] });
  assert.deepEqual(calls, [['save', '书', expected, true], ['reload', '书', false]]);
  await st.replaceWorldbook('书', entries, { render: 'none' });
  assert.deepEqual(calls.slice(2), [['save', '书', expected, true]], 'render:none 静默写入不得触发世界书编辑器 DOM 重绘');
  assert.deepEqual(data, original, '原始缓存不应被就地修改');
  await assert.rejects(st.replaceWorldbook('书', [item, item]), /UID/);
  await assert.rejects(st.replaceWorldbook('书', new Map()), /数组/);
  assert.equal(calls.length, 3);
});

test('新建空书只落盘和刷新列表，写入柏宝绘中转条目时出口为原生位置 7', async () => {
  const calls = [];
  const ctx = {
    saveWorldInfo: async (...args) => calls.push(['save', ...args]),
    updateWorldInfoList: async () => calls.push(['list']),
    reloadWorldInfoEditor: (...args) => calls.push(['reload', ...args]),
    extensionSettings: { baibai_exclude_settings: { excludedWorldNames: ['不变'] } },
  };
  const st = native(ctx);
  await st.createWorldbook('新书');
  assert.deepEqual(calls, [['save', '新书', { entries: {} }, true], ['list']]);
  const entry = {
    uid: 3, name: '条目', enabled: true, content: '内容',
    strategy: { type: 'constant', keys: ['主键'], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
    position: { type: 'outlet', role: 'system', order: 104, depth: 4 },
    outletName: 'fanwork_atlas', recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
  };
  await st.createOrReplaceWorldbook('中转', [entry]);
  const [, name, book, immediate] = calls[2];
  assert.deepEqual([name, immediate], ['中转', true]);
  assert.deepEqual(calls.slice(3), [['reload', '中转', false], ['list']]);
  const raw = book.entries[3];
  assert.deepEqual([raw.position, raw.outletName, raw.role, raw.order, raw.depth], [7, 'fanwork_atlas', 0, 104, 4]);
  assert.deepEqual([raw.constant, raw.disable, raw.excludeRecursion, raw.preventRecursion], [true, false, true, true]);
  assert.deepEqual(raw.key, ['主键']);
  assert.deepEqual(ctx.extensionSettings.baibai_exclude_settings.excludedWorldNames, ['不变']);
  ctx.saveWorldInfo = async () => { throw new Error('保存失败'); };
  await assert.rejects(st.replaceWorldbook('中转', [entry]), /保存失败/);
  assert.equal(calls.length, 5, '落盘失败时不刷新编辑器');
});

test('按 avatar 精确匹配单聊与群聊主书和附加书，聊天级世界书去重并兼容两种字段', () => {
  const ctx = {
    characterId: 0,
    characters: [
      { name: '同名', avatar: 'a.png', data: { extensions: { world: '甲主' } } },
      { name: '同名', avatar: 'b.png', data: { extensions: { world: '乙主' } } },
      { avatar: 'other.png', data: { extensions: { world: '外部书' } } },
    ],
    groups: [{ id: '1', members: ['other.png'] }, { id: '0', members: ['b.png', '已删除.png', { avatar: 'a.png' }, 'b.png'] }],
    extensionSettings: { world_info: { charLore: [
      { name: '同名', extraBooks: ['不能按显示名匹配'] },
      { name: 'a', extraBooks: ['完整文件名优先'] },
      { name: 'a.png', extraBooks: ['甲附', '共享', '甲主', ''] },
      { name: 'b.png', extraBooks: ['共享', '乙附'] },
    ] } },
  };
  const st = native(ctx);
  assert.deepEqual(st.getCharWorldbookNames(), { primary: '甲主', additional: ['甲附', '共享'] });
  ctx.chatMetadata = { world: '本聊' };
  assert.deepEqual(st.getCharWorldbookNames(), { primary: '甲主', additional: ['甲附', '共享', '本聊'] });
  ctx.groupId = 0;
  ctx.characterId = undefined;
  assert.deepEqual(st.getCharWorldbookNames(), { primary: '乙主', additional: ['共享', '乙附', '甲主', '甲附', '本聊'] });
  ctx.chatMetadata = {};
  ctx.chat_metadata = { world: '共享' };
  assert.deepEqual(st.getCharWorldbookNames(), { primary: '乙主', additional: ['共享', '乙附', '甲主', '甲附'] });
  ctx.groupId = '不存在';
  assert.deepEqual(st.getCharWorldbookNames(), { primary: null, additional: ['共享'] });
  ctx.characterId = 1;
  ctx.extensionSettings.world_info.charLore = { 'b.png': { extraBooks: ['附录'] } };
  assert.deepEqual(st.getCharWorldbookNames(), { primary: '乙主', additional: ['附录', '共享'] });
  ctx.extensionSettings.world_info.charLore = [{ name: 'b', extraBooks: ['文件名不匹配'] }];
  assert.deepEqual(st.getCharWorldbookNames(), { primary: '乙主', additional: ['共享'] });
});

test('原生优先上下文，缺失方法才动态加载，模块只加载一次并兼容 reloadEditor 别名', async () => {
  const urls = [];
  const calls = [];
  const ctx = { loadWorldInfo: async () => ({ entries: { 8: { disable: false } } }) };
  const mod = {
    selected_world_info: ['初选'],
    loadWorldInfo: () => assert.fail('不得覆盖上下文已有方法'),
    saveWorldInfo: (...args) => calls.push(['save', ...args]),
    reloadEditor: (...args) => calls.push(['reload', ...args]),
  };
  const root = { window: { parent: { SillyTavern: { getContext: () => ctx } } }, TavernHelper: { getWorldbook: () => assert.fail() } };
  const st = createSTAdapter({
    root, target: 'native', worldInfoUrl: () => 'https://example.test/relative/world-info.js',
    importModule: async (url) => {
      urls.push(url);
      if (url.startsWith('https:')) throw new Error('相对路径不可用');
      return mod;
    },
  });
  assert.equal(st.getContext(), ctx);
  assert.equal((await st.getWorldbook('书'))[0].uid, 8);
  assert.deepEqual(urls, []);
  await Promise.all([st.ensureWorldInfoModule(), st.replaceWorldbook('书', [])]);
  assert.deepEqual(urls, ['https://example.test/relative/world-info.js', '/scripts/world-info.js']);
  assert.deepEqual(calls, [['save', '书', { entries: {} }, true], ['reload', '书', false]]);
  assert.deepEqual(st.getGlobalWorldbookNames(), ['初选']);
  mod.selected_world_info = ['改选'];
  assert.deepEqual(st.getGlobalWorldbookNames(), ['改选']);
});

test('全局选择数组返回副本，DOM 回退按显示书名读写并保留其他书', async () => {
  const options = [{ value: '0', textContent: '原书', selected: true }, { value: '1', textContent: '中转', selected: false }];
  const changes = [];
  const select = { options, dispatchEvent: (event) => changes.push(event.type) };
  const root = {
    Event, selected_world_info: ['已有'],
    document: {
      getElementById: (id) => id === 'world_info' ? select : null,
      querySelectorAll: (selector) => {
        assert.equal(selector, '#world_info option:checked');
        return options.filter((o) => o.selected);
      },
    },
  };
  const st = createSTAdapter({ root, target: 'native' });
  st.getGlobalWorldbookNames().push('不能写回');
  assert.deepEqual(root.selected_world_info, ['已有']);
  delete root.selected_world_info;
  assert.deepEqual(st.getGlobalWorldbookNames(), ['原书']);
  assert.equal(st.canRebindGlobalWorldbooks(), true);
  await st.rebindGlobalWorldbooks(['原书', '中转']);
  assert.deepEqual(st.getGlobalWorldbookNames(), ['原书', '中转']);
  await assert.rejects(st.rebindGlobalWorldbooks(['未知']), /尚未就绪/);
  assert.deepEqual(changes, ['change']);
  assert.deepEqual(st.getGlobalWorldbookNames(), ['原书', '中转']);
});

test('原生楼层保留原始序号、角色与可见状态，支持最近 N 条及助手范围查询', () => {
  const ctx = { chat: [
    { mes: '开场' }, { mes: '玩家', is_user: true }, { mes: '隐藏', is_system: true }, { mes: '回复', name: '作者' },
  ] };
  const st = native(ctx);
  assert.equal(st.getLastMessageId(), 3);
  assert.deepEqual(st.getChatMessages(2).map((m) => [m.message_id, m.role, m.message]), [[2, 'system', '隐藏'], [3, 'assistant', '回复']]);
  assert.deepEqual(st.getChatMessages('1-3', { hide_state: 'unhidden' }).map((m) => m.role), ['user', 'assistant']);
  assert.deepEqual(st.getChatMessages('1-3', { role: 'assistant' }).map((m) => m.message_id), [3]);
  assert.deepEqual(st.getChatMessages(0), []);
});

test('eventTypes / event_types 均可订阅，单次 stop 与批量 destroy 不会重复移除', () => {
  for (const [typesKey, remove] of [['eventTypes', 'removeListener'], ['event_types', 'off']]) {
    const handlers = new Map();
    const removed = [];
    const ctx = {
      [typesKey]: { CHAT_CHANGED: 'chat' },
      eventSource: {
        on: (name, fn) => handlers.set(name, fn),
        [remove](name, fn) { assert.equal(handlers.get(name), fn); handlers.delete(name); removed.push(name); },
      },
    };
    const st = native(ctx);
    const handle = st.eventOn(st.events.CHAT_CHANGED, () => {});
    st.eventOn('自定义', () => {});
    assert.equal(handlers.size, 2);
    handle.stop();
    handle.stop();
    st.destroy();
    st.destroy();
    assert.deepEqual(removed, ['chat', '自定义']);
    assert.equal(handlers.size, 0);
  }
});

test('JSR 优先复用全局函数与 TavernHelper，逐个回退缺失的方法并保留助手参数', async () => {
  const calls = [];
  const ctx = { chat: [{ mes: '原生' }], loadWorldInfo: () => ({ entries: { 7: { disable: true } } }) };
  const root = {
    SillyTavern: { getContext: () => ctx },
    getChatMessages: (...args) => { calls.push(args); return ['助手']; },
    TavernHelper: {
      getGlobalWorldbookNames: () => ['助手全局'],
      getCharWorldbookNames: (who) => ({ primary: who, additional: [] }),
      getWorldbook: () => ['助手书'],
      getButtonEvent: (button) => button + '事件',
      getLastMessageId: () => 10,
      createWorldbook: (...args) => calls.push(args),
      replaceWorldbook: (...args) => calls.push(args),
      createOrReplaceWorldbook: (...args) => calls.push(args),
      tavern_events: { MESSAGE_RECEIVED: '回复' },
      eventOn(name) { assert.equal(this, root.TavernHelper); return { stop: () => calls.push(['stop', name]) }; },
    },
  };
  const st = createSTAdapter({ root, target: 'jsr' });
  assert.deepEqual(st.getGlobalWorldbookNames(), ['助手全局']);
  assert.equal(st.getCharWorldbookNames().primary, 'current');
  assert.equal(st.getButtonEvent('图鉴'), '图鉴事件');
  assert.equal(st.getLastMessageId(), 10);
  assert.deepEqual(st.getChatMessages('1-3', { role: 'all' }), ['助手']);
  assert.deepEqual(await st.getWorldbook('书'), ['助手书']);
  await st.createWorldbook('新书');
  await st.replaceWorldbook('替换', [], { render: 'none' });
  await st.createOrReplaceWorldbook('中转', [], { render: 'none' });
  st.eventOn(st.events.MESSAGE_RECEIVED, () => {});
  st.destroy();
  assert.deepEqual(calls, [['1-3', { role: 'all' }], ['新书', []], ['替换', [], { render: 'none' }], ['中转', [], { render: 'none' }], ['stop', '回复']]);
  delete root.TavernHelper.getWorldbook;
  assert.equal((await st.getWorldbook('书'))[0].enabled, false);
  delete root.getChatMessages;
  assert.equal(st.getChatMessages(1)[0].message, '原生');
});

const ctrlKey = '__ST_FANWORK_GREENLIGHT_CTRL__';
const lockKey = '__FANWORK_ATLAS_LOCK__';
const warning = '检测到已安装同人图鉴原生扩展，酒馆助手旧脚本已自动停用避免冲突';

function browser(t) {
  const { doc, makeEl, localMap } = setupTestDom();
  const ready = [], opened = [], warnings = [], subscriptions = new Map();
  for (const id of ['extensionsMenu', 'extensions_settings2']) {
    const node = makeEl();
    node.id = id;
    doc.body.appendChild(node);
  }
  const parser = {
    registrations: 0, commands: {},
    addCommandObject(command) { this.registrations++; this.commands[command.name] = command; },
  };
  const ctx = {
    event_types: { APP_READY: 'ready', MESSAGE_RECEIVED: 'receive', CHAT_CHANGED: 'chat' },
    eventSource: {
      on(name, callback) { assert.ok(!subscriptions.has(name)); subscriptions.set(name, callback); },
      off(name, callback) { assert.equal(subscriptions.get(name), callback); subscriptions.delete(name); },
      emit(name, ...args) { return subscriptions.get(name)?.(...args); },
    },
    SlashCommandParser: parser, SlashCommand: { fromProps: (props) => props },
  };
  const open = globalThis.indexedDB.open;
  globalThis.indexedDB.open = (...args) => { opened.push(args); return open(...args); };
  Object.assign(globalThis, {
    SillyTavern: { getContext: () => ctx }, $: (cb) => ready.push(cb),
    toastr: { warning: (str) => warnings.push(str) },
  });
  t.after(() => {
    globalThis[ctrlKey]?.destroy();
    for (const key of [ctrlKey, lockKey, 'SillyTavern', 'toastr', '$', 'TavernHelper']) delete globalThis[key];
  });
  return { doc, localMap, ctx, ready, opened, warnings, subscriptions, parser };
}

test('实际原生入口、双装退让、三种打开方式、重复挂载、设置联动与完整卸载', async (t) => {
  const { doc, localMap, ctx, ready, opened, warnings, subscriptions, parser } = browser(t);
  const cfgKey = 'st_fanwork_greenlight_cfg_v1';
  localMap.set(cfgKey, JSON.stringify({ floatMode: 'pill' }));
  globalThis.TavernHelper = { eventOn() { assert.fail('原生入口不得使用 JSR 监听'); } };
  await import(file(manifest.js + '?native-first'));
  const lock = globalThis[lockKey];
  assert.deepEqual(lock, { mode: 'native', version: pkg.version, ts: lock.ts });
  assert.ok(Number.isFinite(lock.ts));
  assert.equal(ready.length, 1);
  await ready.shift()();
  const ctrl = globalThis[ctrlKey];
  assert.ok(ctrl);
  const api = globalThis.FanworkAtlasAPI;
  assert.equal(api.version, pkg.version);
  assert.ok(opened.some(([name, version]) => name === 'ST_Fanwork_Greenlight_DB' && version === 2));
  const openedBefore = opened.length;
  const domCount = doc.documentElement.children.length;
  const blockedFrame = {
    top: globalThis,
    get parent() { throw new Error('应首先检查 top'); },
    get document() { throw new Error('不应读取脚本文档'); },
    addEventListener() { assert.fail('被拦截脚本不能绑定事件'); },
  };
  vm.runInNewContext(read(jsrBase + '.js'), { window: blockedFrame });
  assert.deepEqual(warnings, [warning]);
  assert.equal(opened.length, openedBefore);
  assert.equal(doc.documentElement.children.length, domCount);
  assert.equal(ready.length, 0);
  assert.equal(globalThis[lockKey], lock);
  assert.equal(globalThis[ctrlKey], ctrl);
  assert.equal(globalThis.FanworkAtlasAPI, api);
  assert.equal(subscriptions.size, 3);
  ctx.eventSource.emit('ready');
  ctx.eventSource.emit('ready');
  const menu = doc.getElementById('extensionsMenu');
  const settings = doc.getElementById('extensions_settings2');
  assert.equal(menu.children.length, 1);
  assert.equal(menu.children[0].textContent, '🎨 同人图鉴');
  assert.equal(settings.children.length, 1);
  assert.ok(settings.children[0].innerHTML.includes('v' + pkg.version));
  assert.equal(parser.registrations, 1);
  assert.ok(doc.getElementById('fg_release_card'));
  assert.ok(doc.getElementById('st_fanwork_greenlight_v1_modal').innerHTML.includes('扩展更新'));
  assert.ok(doc.getElementById('fg_release_reload'));
  const backdrop = doc.getElementById('st_fanwork_greenlight_v1_backdrop');
  menu.children[0].click();
  assert.ok(backdrop.classList.contains('open'));
  assert.equal(await parser.commands.atlas.callback(), '');
  assert.equal(backdrop.classList.contains('open'), false);
  doc.getElementById('fg_native_open').click();
  assert.ok(backdrop.classList.contains('open'));
  const toggle = doc.getElementById('fg_native_float');
  assert.equal(toggle.checked, true);
  for (const [checked, mode] of [[false, 'hidden'], [true, 'pill']]) {
    toggle.checked = checked;
    toggle.dispatchEvent({ type: 'change', target: toggle });
    assert.equal(JSON.parse(localMap.get(cfgKey)).floatMode, mode);
    assert.equal(doc.getElementById('fg_float_mode').value, mode);
  }
  const mode = doc.getElementById('fg_float_mode');
  mode.value = 'hidden';
  mode.dispatchEvent({ type: 'change', target: mode });
  assert.equal(toggle.checked, false);
  ctrl.destroy();
  assert.equal(subscriptions.size, 0);
  assert.equal(parser.commands.atlas, undefined);
  assert.equal(settings.children.length, 0);
  assert.equal(menu.children.length, 0);
  assert.equal(globalThis[lockKey], undefined);
  assert.equal(globalThis.FanworkAtlasAPI, undefined);
});

test('JSR 先启动时原生能接管，排队中的旧回调和旧实例卸载不能覆盖新锁', async (t) => {
  const { ready, opened, doc } = browser(t);
  vm.runInThisContext(read(jsrBase + '.js'), { filename: 'atlas-jsr.js' });
  assert.equal(globalThis[lockKey].mode, 'jsr');
  const old = globalThis[ctrlKey];
  const pending = ready.shift();
  await import(file(manifest.js + '?jsr-first'));
  assert.notEqual(globalThis[ctrlKey], old);
  const nativeLock = globalThis[lockKey];
  await pending();
  old.destroy();
  assert.equal(nativeLock.mode, 'native');
  assert.equal(globalThis[lockKey], nativeLock);
  assert.equal(opened.length, 0);
  assert.equal(doc.getElementById('st_fanwork_greenlight_v1_backdrop'), null);
  await ready.shift()();
  assert.ok(opened.length);
  const replacement = { ...nativeLock };
  globalThis[lockKey] = replacement;
  globalThis[ctrlKey].destroy();
  assert.equal(globalThis[lockKey], replacement, '同版本、同时间戳的其他实例仍持有锁');
});

test('原生可清理未实现新锁的旧控制器，JSR 跨域回退本窗且能降级 console.warn', async (t) => {
  browser(t);
  let destroyed = 0;
  globalThis[ctrlKey] = { destroy: () => { destroyed++; } };
  await import(file(manifest.js + '?legacy-controller'));
  assert.equal(destroyed, 1);
  const warnings = [];
  const frame = { get top() { throw new Error('跨域'); }, [lockKey]: { mode: 'native' } };
  vm.runInNewContext(read(jsrBase + '.js'), { window: frame, console: { warn: (msg) => warnings.push(msg) } });
  assert.deepEqual(warnings, [warning]);
});

test('原生产物从原有 IndexedDB 读取角色，收到回复后保存出口并同步智绘姬白名单', async (t) => {
  const { ctx, ready, localMap } = browser(t);
  const relay = '【同人图鉴_动态绿灯】';
  const record = ['星河向导', ['星河向导'], [], '角色绘图设定', 0, 0, 'atlas_test', 'test_work'];
  const pack = { version: 'test', volumes: ['测试作品'], records: [record], outfits: [] };
  const request = (result) => {
    const req = { result };
    queueMicrotask(() => req.onsuccess?.({ target: req }));
    return req;
  };
  const fallback = globalThis.indexedDB.open;
  globalThis.indexedDB.open = (name, version) => {
    if (name !== 'ST_Fanwork_Greenlight_DB' || version !== 2) return fallback(name, version);
    const store = { get: (key) => request(key === 'main_pack' ? JSON.stringify(pack) : undefined) };
    return request({ close() {}, transaction: () => ({ objectStore: () => store }) });
  };
  globalThis.STBaiBaiImage = { apiVersion: 1, getCharacters: () => ({ characters: [] }) };
  t.after(() => { delete globalThis.STBaiBaiImage; });
  const exclude = { excludedWorldNames: ['另一本书'], excludedChars: ['其他角色'] };
  const worldBookConfig = { worldEntryStateVersion: 3, worldBookSelections: {}, worldEntrySelections: {} };
  const calls = [];
  let written;
  Object.assign(ctx, {
    chat: [{ mes: '开场' }, { mes: '继续', is_user: true }, { mes: '星河向导走进大厅。' }],
    extensionSettings: { 'st-chatu8': { worldBookConfig }, baibai_exclude_settings: structuredClone(exclude) },
    selected_world_info: [relay],
    getWorldInfoNames: async () => [relay],
    updateWorldInfoList: () => calls.push('list'),
    saveWorldInfo: async (name, data, flag) => { calls.push(['save', name, flag]); written = data; },
    reloadWorldInfoEditor: (name, flag) => calls.push(['reload', name, flag]),
    loadWorldInfo: async (name) => { calls.push(['load', name]); return written; },
    saveSettingsDebounced: () => calls.push('settings'),
  });
  localMap.set('st_fanwork_greenlight_cfg_v1', JSON.stringify({ baibaiRelayMode: 'outlet', useChatu8Regex: false }));
  await import(file(manifest.js + '?native-sync'));
  await ready.shift()();
  assert.equal(globalThis.FanworkAtlasAPI.getStats().chars, 1);
  ctx.eventSource.emit('receive');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, [['save', relay, true], ['load', relay], 'settings']);
  assert.equal(written.entries[0].disable, true);
  const entry = written.entries[1];
  assert.deepEqual([entry.comment, entry.content, entry.disable, entry.constant, entry.position, entry.outletName],
    ['星河向导', '角色绘图设定', false, true, 7, 'fanwork_atlas']);
  assert.deepEqual(worldBookConfig.worldEntrySelections[relay], { 0: false, 1: 'always' });
  assert.deepEqual(ctx.extensionSettings.baibai_exclude_settings, exclude);
});

test('实际 JSR 入口保留脚本按钮、悬浮球和更新面板，原生接管后清理已挂载的 JSR 监听', async (t) => {
  const { doc, ready, subscriptions, parser } = browser(t);
  const listeners = new Map();
  globalThis.TavernHelper = {
    tavern_events: { CHAT_CHANGED: '切换聊天' },
    eventOn(name, callback) { listeners.set(name, callback); return { stop: () => listeners.delete(name) }; },
    getButtonEvent: (name) => 'button-' + name,
  };
  vm.runInThisContext(read(jsrBase + '.js'), { filename: 'atlas-jsr.js' });
  await ready.shift()();
  const old = globalThis[ctrlKey];
  assert.ok(doc.getElementById('st_fanwork_greenlight_v1_float'));
  assert.ok(doc.getElementById('fg_release_card'));
  assert.equal(doc.getElementById('fg_native_float'), null);
  assert.equal(parser.registrations, 0);
  assert.equal(subscriptions.size, 0);
  assert.deepEqual([...listeners.keys()], ['切换聊天', 'button-图鉴绿灯']);
  await import(file(manifest.js + '?jsr-running'));
  assert.equal(listeners.size, 0);
  await ready.shift()();
  old.destroy();
  assert.equal(globalThis[lockKey].mode, 'native');
  assert.equal(doc.getElementById('extensionsMenu').children.length, 1);
  assert.ok(doc.getElementById('fg_native_float'));
  assert.equal(subscriptions.size, 3);
});

test('标准 manifest、双端装配与语法、内联 Worker、IndexedDB 和原地更新字节一致', () => {
  assert.deepEqual(manifest, {
    display_name: '同人图鉴 (Fanwork Atlas)', loading_order: 100, requires: [], optional: [],
    js: 'dist/st-extension.js', css: 'dist/st-extension.css', author: 'oju706', version: pkg.version,
    homePage: 'https://github.com/oju706/fanwork-atlas-script', auto_update: true,
  });
  assert.equal(JSON.parse(read('src/script-meta.json')).version, pkg.version);
  const jsr = read(jsrBase + '.js');
  const esm = read(manifest.js);
  for (const [target, path, code] of [['native', manifest.js, esm], ['jsr', jsrBase + '.js', jsr]]) {
    execFileSync(process.execPath, ['--check', fileURLToPath(file(path))]);
    assert.ok(code === assembleAtlasSource(undefined, { target }), target + ' 与源代码装配结果不同');
    assert.ok(code.includes("const __FANWORK_ATLAS_BUILD_TARGET__ = '" + target + "';"));
    assert.ok(code.includes("const SCRIPT_VERSION = '" + pkg.version + "';"));
    assert.ok(code.includes("const DB_NAME = 'ST_Fanwork_Greenlight_DB';"));
    assert.ok(code.includes('const DB_VERSION = 2;'));
    assert.ok(code.includes(JSON.stringify(assembleWorkerSource())));
    assert.ok(code.includes('createObjectURL('));
    assert.ok(!code.includes('/scripts/extensions/third-party/'));
  }
  assert.ok(esm.includes("new URL('../../../world-info.js',import.meta.url).href"));
  assert.ok(!jsr.includes('import.meta'));
  assert.ok(!/<\/script[\s/>]/i.test(jsr));
  assert.ok(esm.includes('/api/extensions/'));
  assert.ok(esm.includes('mountNativeEmergencyRecovery'));
  assert.equal(read(manifest.css), assembleNativeStyles());
  assert.match(read(manifest.css), /#st_fanwork_greenlight_v1_settings/);
  const json = read(jsrBase + '_酒馆助手一键导入.json');
  assert.ok(JSON.parse(json).content === jsr);
  assert.ok(read('update/atlas.json') === json);
});
