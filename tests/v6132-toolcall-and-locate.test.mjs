import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, pack, saveXml } from './helpers/v690-wardrobe.mjs';
import { env, mounted } from './helpers/v690-director.mjs';

const prompt = text => '<待编译源文本>' + text + '</待编译源文本>';
const paragraphs = ['斯杜尔·灰砧推开了白石小院厚重的木门。', '诺伊尔·瓦伦站在屋檐下，手里举着一盏油灯。'];
const source = paragraphs.join('\n\n');
const status = '<details><summary>状态栏</summary>时间：六月七日｜地点：白石小院</details>';
const first = '斯杜尔·灰砧', second = '诺伊尔·瓦伦';
const save = saveXml([
  '@look|斯杜尔·灰砧|black hair; short hair; green eyes; angular jaw; scar; tall man; long legs',
  '@look|诺伊尔·瓦伦|silver hair; long hair; blue eyes; soft jaw; freckles; tall woman; long legs',
  '@save|诺伊尔·瓦伦|base|teal coat; gray trousers; silver buttons|base,青+灰',
  '@prop|诺伊尔·瓦伦|brass lantern',
  '@scene|white stone courtyard',
].join('\n'));
const cards = '<images><image><prompts><scene_composition>stone yard at sunrise</scene_composition></prompts></image></images>' +
  '<sns_replies>\n@poster|诺伊尔|noir\n@reply|斯杜尔|smith|天快亮了\n</sns_replies>';
const tool = buffer_content => ({ function: { arguments: JSON.stringify({ buffer_content }) } });
const reply = (id, buffer, content = '<think>先核对人物。</think>') => ({
  id, success: true, data: { choices: [{ message: { content, tool_calls: [tool(buffer)] } }] },
});

function wardrobe(t) {
  const h = fixture(t, { config: { enabled: true, useChatu8Regex: true, autoSelectBook: false, scanDepth: 2 } });
  h.ctx.chat = [{ mes: '开场白' }, { is_user: true, mes: source }, { mes: status + '\n' + source }];
  const records = new Map(), writes = [], scene = { env: '', isLocked: false };
  const api = globalThis.Chatu8DNA = {
    apiVersion: 2, enabled: true, sendEnabled: true,
    getStatus: () => ({ enabled: true, sendEnabled: true }),
    registerBeforeSend() {}, unregisterBeforeSend() {},
    listRoles: () => [...records.values()],
    getRole: base => records.get(base) || null,
    patchRoleParts(base, patch, opts) {
      writes.push({ base, patch, opts });
      if (!records.has(base) && !opts.createIfAbsent) return { ok: false };
      records.set(base, { baseName: base, formName: '', isCurrent: true, fields: {}, parts: patch });
      return { ok: true };
    },
    getScene: () => ({ ...scene }),
    patchScene(patch) { Object.assign(scene, patch); return { ok: true }; },
  };
  t.after(() => { delete globalThis.Chatu8DNA; });
  return { ...h, api, bus: h.atlas.Chatu8SnsRuntime, records, dnaWrites: writes, scene };
}

async function assertArchived(h, id, buffer = save) {
  const response = reply(id, buffer, '<think>' + saveXml('@scene|fake') + '</think>');
  const result = await h.bus._onLlmResponse(response);
  assert.equal(result?.applied, true);
  assert.deepEqual(result.events.map(e => e.kind).sort(), ['look', 'look', 'prop', 'save', 'scene']);
  const store = await h.W.loadChatStore(h.key);
  assert.equal(store.roles[first].lookParts.hairColor, 'black hair');
  assert.equal(store.roles[second].lookParts.eyes, 'blue eyes');
  assert.equal(store.roles[second].hangers.base.upper, 'teal coat');
  assert.equal(store.roles[second].hangers.base.details, 'silver buttons');
  assert.equal(store.roles[second].lastPropPrompt, 'brass lantern');
  assert.equal(store.latestScenePrompt, 'white stone courtyard');
  assert.equal(store.floorSnapshots[2].roles[second].outfits.base.lower, 'gray trousers');
  assert.equal(h.scene.env, store.latestScenePrompt);
  assert.equal(h.scene.floorId, 2);
  assert.deepEqual(h.dnaWrites.map(w => [w.base, w.opts.createIfAbsent]), [[first, true], [second, true]]);
  assert.equal(h.records.get(first).parts.head.hairColor, 'black hair');
  assert.equal(h.records.get(second).parts.outfit.upper, 'teal coat');
  assert.equal(h.records.get(second).parts.roleProps, 'brass lantern');
  await h.bus._onLlmResponse(response);
  assert.equal(h.dnaWrites.length, 2, '重复回包不得二次建档');
}

test('08 混合 ToolCall 回包同时保留全文、推文评论、衣柜存档并新建两份 DNA 档案', async t => {
  const h = wardrobe(t);
  const buffer = cards + save + '<folio_pages>手札原文</folio_pages>';
  const response = reply('mixed', buffer);
  const text = h.atlas.extractChatu8FullReplyText(response);
  assert.equal(text, '<think>先核对人物。</think>\n\n' + buffer);
  const blocks = h.atlas.Chatu8SnsProtocol.extractChatu8ImageBlocks(text);
  assert.equal(blocks[0].sns.replies[0].text, '天快亮了');
  h.bus.start();
  h.bus._onLlmRequest({ id: 'mixed', floorId: 2, prompt: prompt(source) });
  await assertArchived(h, 'mixed', buffer);
  assert.equal(h.bus.getStats().pendingBatches, 1);
});

test('08 重叠内容双向去重，不相交的多条工具结果完整合并，独立思考字段只供查看', t => {
  const { atlas } = wardrobe(t);
  const full = atlas.extractChatu8FullReplyText;
  for (const [content, buffer] of [[save, cards + save], [cards + save, save], [cards + save, cards + save]]) {
    assert.equal(full(reply('same', buffer, content)), cards + save);
  }
  const msg = { content: '正文', reasoning_content: '推理', tool_calls: [tool(cards), tool(save)] };
  assert.equal(full({ choices: [{ message: msg }] }), ['推理', '正文', cards, save].join('\n\n'));
  assert.equal(full({ success: false, choices: [{ message: msg }] }), '');
  assert.equal(full({ choices: [{ message: { content: '  保持全文原貌\n' } }] }), '  保持全文原貌\n');
});

test('08 思考段内恰好复述了工具结果时，真实回传仍须写入一次', async t => {
  const h = wardrobe(t);
  h.bus._onLlmRequest({ id: 'echo', floorId: 2 });
  const res = await h.bus._onLlmResponse(reply('echo', save, '<think>' + save + '</think>'));
  assert.equal(res.events.filter(e => e.kind === 'look').length, 2);
  assert.equal(h.dnaWrites.length, 2);
});

test('09 第三级复用宿主正则缓存，禁止同步重跑正则，原文改变后旧缓存失效', async t => {
  const h = wardrobe(t), handlers = new Map();
  h.atlas.buildIndex(pack(3));
  h.ctx.extensionSettings['st-chatu8'] = {};
  let calls = 0;
  h.ctx.eventSource = {
    on(k, fn) { handlers.set(k, fn); }, off(k) { handlers.delete(k); },
    emit(k, p) {
      if (k !== 'regex-st-chatu8-test-message') return;
      calls++;
      handlers.get('regex-st-chatu8-result-message')({ id: p.id, message: p.message.replace(status + '\n', '') });
    },
  };
  await h.atlas.runSync(true, '填充智绘姬正则缓存');
  assert.equal(calls, 1);
  const req = { id: 'cached', prompt: prompt(source) };
  const record = h.bus._onLlmRequest(req);
  assert.equal(record.confidence, 'regex_cache');
  assert.equal(record.targetFloorId, 2);
  assert.equal(record.writePolicy, 'latest');
  assert.equal(calls, 1);
  await assertArchived(h, req.id);
  h.ctx.chat[2].mes = '新正文';
  assert.equal(h.W.captureCandidateSnapshot(h.key, req).writePolicy, 'restricted');
});

test('09 第四级无楼号、无缓存，正则裁掉开头状态栏及段间折叠块后仍全量落库', async t => {
  const h = wardrobe(t);
  h.ctx.chat[2].mes = status + '\n' + paragraphs.join('\n<details>折叠记录</details>\n');
  const req = { id: 'subset', prompt: prompt(source) };
  const record = h.bus._onLlmRequest(req);
  assert.equal(record.confidence, 'regex_subset');
  assert.equal(record.targetFloorId, 2);
  assert.equal(record.writePolicy, 'latest');
  assert.equal(h.W.requestPayload(req, record).floorId, 2);
  await assertArchived(h, req.id);
});

test('09 同包 @look 在 @cast 之前仍可选角，拒绝重复指令或请求后手动修改的角色', async t => {
  const { W, key, atlas, bus } = wardrobe(t);
  atlas.buildIndex(pack(8));
  W.updateConfig({ wardrobeAutoAudition: true });
  const s = await W.loadChatStore(key);
  s.roles[second] = W.createRole();
  s.activeCandidateMap.C01 = 'cid_3';
  s.activeCandidateRules[second] = 'C01';
  await W.saveChatStore(s);
  bus._onLlmRequest({ id: 'cast', prompt: prompt(source) });
  const result = await bus._onLlmResponse(reply('cast', saveXml([
    '@look|诺伊尔·瓦伦|purple hair; long hair; blue eyes; none; none; woman; long legs',
    '@prop|诺伊尔·瓦伦|brass lantern',
    '@cast|诺伊尔·瓦伦|C01',
    '@cast|诺伊尔·瓦伦|none',
  ].join('\n'))));
  assert.deepEqual(result.events.map(e => e.kind), ['look', 'prop', 'cast']);
  const live = await W.loadChatStore(key);
  assert.equal(live.roles[second].castingPrimaryCid, 'cid_3');
  bus._onLlmRequest({ id: 'stale-cast', prompt: prompt(source) });
  live.roles[second].aliasText = '玩家手动编辑';
  await W.saveChatStore(live);
  const stale = await bus._onLlmResponse(reply('stale-cast', saveXml('@cast|诺伊尔·瓦伦|none')));
  assert.equal(stale.applied, false);
  assert.equal((await W.loadChatStore(key)).roles[second].castingPrimaryCid, 'cid_3');
});

test('09 短片段、乱序、跨楼拼接、重复楼层和过期凭证禁写，操作目标可消歧，重采样保留凭证', async t => {
  const { W, key, ctx, bus } = wardrobe(t);
  const snap = text => W.captureCandidateSnapshot(key, { id: 'edge', prompt: prompt(text) });
  assert.equal(snap(source.slice(0, 15)).writePolicy, 'restricted');
  assert.equal(snap(source.slice(0, 16)).confidence, 'regex_subset');
  assert.equal(snap([...paragraphs].reverse().join('\n')).writePolicy, 'restricted');
  assert.equal(snap(paragraphs[0] + '\n' + paragraphs[0]).writePolicy, 'restricted');
  ctx.chat[0].mes = paragraphs[0];
  ctx.chat[2].mes = status + paragraphs[1];
  assert.equal(snap(source).writePolicy, 'restricted');
  ctx.chat[0].mes = status + source;
  assert.equal(snap(source).writePolicy, 'snapshot');
  ctx.chat[2].mes = '其他状态栏' + source;
  assert.equal(snap(source).writePolicy, 'restricted');
  assert.equal(W.verifyOperationTarget(2), true);
  const req = { id: 'verified', prompt: prompt(source) };
  assert.equal(bus._onLlmRequest(req).confidence, 'operation');
  assert.equal(bus._onLlmRequest(req, { refresh: true }).writePolicy, 'latest');
  assert.equal(snap(source).writePolicy, 'restricted');
  W.verifyOperationTarget(2);
  ctx.chat[2].swipe_id = 1;
  assert.equal(snap(source).writePolicy, 'restricted');
  assert.equal((await bus._onLlmResponse(reply(req.id, save))).applied, false);
  assert.deepEqual((await W.loadChatStore(key)).roles, {});
});

test('01–07 楼层缓存应对稀疏数据、切聊天和编辑，公开的衣柜与时间线结果隔离内部缓存', async t => {
  const { W, ctx, atlas, key } = wardrobe(t);
  const S = atlas.WardrobeSnapshots;
  ctx.chat[0] = 'malformed';
  const tl = S.timeline(ctx);
  assert.equal(tl.size, 1);
  assert.equal(S.timeline({}).size, 0);
  assert.notEqual(S.timeline(ctx), tl);
  ctx.chat[2].is_hidden = true;
  assert.equal(S.timeline(ctx).size, 0);
  ctx.chat[2].is_hidden = false;
  const s = await W.loadChatStore(key);
  s.roles[first] = W.createRole({ skinMetaSnap: { cid: 'one', ctag: 'hero', tags: ['original'] } });
  s.updateLog = [{ id: 'a', diffs: [{ field: '上装', before: 'a' }] }];
  await W.saveChatStore(s);
  for (const copy of [await W.reconcileTimeline(key), await W.reconcileTimeline(key, 'edit'), await W.loadChatStore(key)]) {
    copy.roles[first].skinMetaSnap.tags[0] = 'modified';
    copy.roles[first].rev = 42;
    copy.updateLog[0].diffs[0].before = 'b';
  }
  const saved = await W.loadChatStore(key);
  assert.equal(saved.roles[first].skinMetaSnap.tags[0], 'original');
  assert.notEqual(saved.roles[first].rev, 42);
  assert.equal(saved.updateLog[0].diffs[0].before, 'a');
});

test('03 DNA 监听注册失败时不缓存角色详情，注册成功后变更立即失效，销毁时解除监听', t => {
  const { atlas, api } = wardrobe(t), D = atlas.WardrobeDnaBridge;
  let calls = 0, listener = null;
  api.getRole = () => ({ version: ++calls });
  api.registerOnChange = () => { throw new Error('旧接口'); };
  assert.equal(D.getDnaRole(first).version, 1);
  assert.equal(D.getDnaRole(first).version, 2);
  D.unregisterHook();
  api.registerOnChange = (id, fn) => { listener = fn; };
  api.unregisterOnChange = () => { listener = null; };
  assert.equal(D.getDnaRole(first).version, 3);
  assert.equal(D.getDnaRole(first).version, 3);
  listener();
  assert.equal(D.getDnaRole(first).version, 4);
  atlas.cleanupUI();
  assert.equal(listener, null);
});

test('05 导演台快挑与衣柜搜索在输入法组词时取消旧计时器，局部更新保留输入框，关闭后不再渲染', async t => {
  const { atlas, ctx, click, pane, byId } = await mounted(t, 29);
  const W = atlas.WardrobeCasting, UI = atlas.WardrobeUI;
  ctx.chat = [{ mes: '开场白' }, { mes: '剧组准备出发' }];
  const store = await W.loadChatStore();
  for (let i = 0; i < 8; i++) store.roles['成员' + i] = W.createRole({ lastSeenFloor: 1 });
  await W.saveChatStore(store);
  click('refresh');
  const wait = () => new Promise(r => setTimeout(r, 165));
  const input = (host, target, value, isComposing = false) => {
    target.value = value;
    host.dispatchEvent({ type: 'input', target, isComposing });
  };
  const q = byId('fg_dir_qc_filter'), rows = byId('fg_dir_quickcast_body');
  const initial = rows.innerHTML;
  input(pane, q, '成员7');
  input(pane, q, 'cheng', true);
  await wait();
  assert.equal(rows.innerHTML, initial);
  q.value = '成员7';
  pane.dispatchEvent({ type: 'compositionend', target: q });
  await wait();
  assert.equal(byId('fg_dir_qc_filter'), q);
  assert.match(rows.innerHTML, /成员7/);
  assert.doesNotMatch(rows.innerHTML, /成员1/);
  await UI.openCrewDrawer();
  const crew = byId('fg_wardrobe_crew_dlg'), search = byId('fg_wd_search'), list = byId('fg_wd_crew_list');
  input(crew, search, '成员6');
  input(crew, search, 'cheng', true);
  await wait();
  assert.equal(list.innerHTML, '');
  search.value = '成员6';
  crew.dispatchEvent({ type: 'compositionend', target: search });
  await wait();
  assert.equal(byId('fg_wd_search'), search);
  assert.match(list.innerHTML, /成员6/);
  assert.doesNotMatch(list.innerHTML, /成员1/);
  const last = list.innerHTML;
  input(crew, search, '成员5');
  UI.closeCrewDrawer();
  await wait();
  assert.equal(list.innerHTML, last);
});

const ids = [
  'ate-toolcall-guide-sys', 'ate-toolcall-guide-req', 'ate-toolcall-guide-ack',
  'ate-toolcall-guide-act', 'ate-toolcall-guide-tool-desc', 'ate-toolcall-guide-field-desc',
  'ate-toolcall-guide-tool-return', 'entry_ide_forced_tool_switch',
];
const makeTools = (count = 7, forced = false) => ids.map((id, i) => ({
  id, name: i === 7 ? '#01 强制工具' : '【开关】引导 ' + i, triggerMode: 'always',
  enabled: i === 7 ? forced : i < count, content: '  原文 ' + i + '\r\n{@setvar::生图数量::9@}\n  ',
}));
const generic = () => [{ id: 'entry_ide_config_center', name: 'pri英文33', triggerMode: 'always',
  enabled: true, content: '英文原文\r\n{@setvar::生图数量::4@}\n{@setvar::彩蛋开关::关@}' }];
const undo = { kind: 'ctrl-undo' };
const main = value => ({ kind: 'toolCallGuide', value });
const force = value => ({ kind: 'forcedTool', value });
const unchangedText = entries => entries.map(({ enabled, ...rest }) => rest);

function setupPreset(h, type) {
  const entries = type === 'dual-core' ? h.preset.entries : generic();
  const tools = makeTools();
  entries.push(...tools);
  if (type === 'dual-core') {
    // 保留原有 17 组门控，补齐 113 个条目，初始 46 个启用，#01 默认关闭。
    let active = entries.filter(e => e.enabled).length;
    while (entries.length < 113) entries.push({ id: 'pad_' + entries.length, enabled: active++ < 46, content: '普通条目' });
  }
  h.preset.entries = entries;
  return { entries, tools };
}

for (const type of ['dual-core', 'generic']) {
  test('10 ' + type + ' 识别 7+1、强制工具独立切换、联动关闭和一步撤销，原文与顺序不变', t => {
    const h = env(t, 29), { B, C, D, F, saves } = h;
    const { entries, tools } = setupPreset(h, type);
    const original = structuredClone(entries), v = B.capture();
    assert.equal(v.adapter, type);
    assert.equal(v.writable, true);
    assert.equal(v.toolCallGuide, 'on');
    assert.equal(v.forcedTool, false);
    for (const term of ['工具', '提速', 'toolcall', '强制工具']) {
      assert.ok(F.search(term).some(x => x.id === 'toolCallGuide'));
      assert.ok(F.search(term, v).some(x => x.workspace === 'tools'));
    }
    const bundle = C.detectToolCallBundle(entries);
    const plan = C.planToolCallBundle(bundle, main(false));
    assert.equal(plan.changes.length, 7);
    assert.ok(plan.changes.every(c => c.key === 'enabled' && c.value === false));
    assert.deepEqual(entries, original, '预演没有副作用');
    const off = B.commit(v, main(false));
    assert.equal(off.ok, true);
    assert.equal(off.view.activeEntries, v.activeEntries - 7);
    assert.equal(off.view.toolCallGuide, 'off');
    if (type === 'dual-core') {
      const check = D.inspect(entries);
      assert.equal(v.totalEntries, 113);
      assert.equal(v.activeEntries, 46);
      assert.equal(check.state.activeEntries, 39);
      assert.equal(new Set(check.gates.map(g => g.group)).size, 17);
      assert.equal(check.state.repairs, 0);
    }
    assert.equal(B.commit(off.view, force(true)).ok, false);
    assert.equal(saves(), 1);
    assert.equal(B.commit(off.view, undo).ok, true);
    assert.deepEqual(entries, original);
    for (const value of [true, false, true]) {
      const changed = B.commit(B.capture(), force(value));
      assert.equal(changed.ok, true);
      assert.equal(changed.view.forcedTool, value);
      assert.equal(changed.view.toolGuideCount, 7);
    }
    const withForced = structuredClone(entries), count = saves();
    const allOff = B.commit(B.capture(), main(false));
    assert.equal(saves(), count + 1);
    assert.ok(tools.every(e => e.enabled === false));
    assert.deepEqual(unchangedText(entries), unchangedText(original));
    assert.equal(allOff.view.canUndo, true);
    assert.equal(B.commit(allOff.view, undo).ok, true);
    assert.equal(saves(), count + 2);
    assert.deepEqual(entries, withForced);
  });

  test('10 ' + type + ' 半开 5/7 两种归位、保存分享与复用、旧方案及缺失能力兼容', t => {
    const h = env(t, 29), { B, P, saves } = h;
    const { entries, tools } = setupPreset(h, type);
    tools[1].enabled = tools[4].enabled = false;
    tools[7].enabled = true;
    const original = structuredClone(entries);
    const v = B.capture();
    assert.equal(v.toolCallGuide, 'partial');
    assert.equal(v.toolGuideCount, 5);
    assert.equal(B.commit(v, force(false)).ok, false);
    const allOn = B.commit(v, main(true));
    assert.equal(allOn.ok, true);
    assert.ok(tools.every(e => e.enabled));
    const onProfile = P.saveCurrent('兼容');
    const code = P.exportCode(onProfile);
    const imported = P.importCode(code);
    assert.equal(imported.payload.toolCallGuide, true);
    assert.equal(imported.payload.forcedTool, true);
    assert.ok(!JSON.stringify(imported).includes('原文'));
    assert.equal(B.commit(allOn.view, undo).ok, true);
    assert.deepEqual(entries, original);
    const off = B.commit(B.capture(), main(false));
    assert.equal(off.ok, true);
    assert.ok(tools.every(e => !e.enabled));
    const offProfile = P.saveCurrent('提速');
    assert.equal(P.decode(P.exportCode(offProfile)).payload.toolCallGuide, false);
    assert.equal(offProfile.payload.forcedTool, false);
    assert.ok(P.diff(imported, off.view).some(s => s.includes('ToolCall')));
    assert.equal(P.compatibility(imported, off.view).level, '可完整应用');
    const n = saves();
    const applied = B.applyProfile(imported);
    assert.equal(applied.ok, true, applied.message);
    assert.equal(saves(), n + 1);
    assert.ok(tools.every(e => e.enabled));
    assert.deepEqual(unchangedText(entries), unchangedText(original));
    assert.equal(B.commit(applied.view, undo).ok, true);
    assert.ok(tools.every(e => !e.enabled));
    const old = structuredClone(imported);
    delete old.payload.toolCallGuide;
    delete old.payload.forcedTool;
    assert.equal(B.applyProfile(old).ok, true);
    assert.ok(tools.every(e => !e.enabled));
    for (const bad of [{ toolCallGuide: 'false' }, { forcedTool: 1 }, { toolCallGuide: false, forcedTool: true }]) {
      assert.throws(() => P.validate({ ...imported, payload: { ...imported.payload, ...bad } }));
    }
    entries.splice(entries.indexOf(tools[7]), 1);
    const noChild = P.compatibility(imported);
    assert.equal(noChild.level, '部分可用');
    assert.equal(noChild.skipped.length, 1);
    assert.equal(B.applyProfile(imported).ok, false);
    assert.equal(B.applyProfile(imported, { allowPartial: true }).ok, true);
    assert.ok(tools.slice(0, 7).every(e => e.enabled));
    h.preset.entries = entries.filter(e => !ids.includes(e.id));
    const ordinary = B.capture();
    assert.equal(ordinary.toolCallGuide, undefined);
    assert.equal(P.compatibility(onProfile, ordinary).skipped.length, 2);
    assert.equal(B.commit(ordinary, main(true)).ok, false);
    assert.equal(h.F.search('toolcall', ordinary).length, 0);
  });

  test('10 ' + type + ' 拒绝快照漂移、只读、外部换序、强撤销，保存异常时整组回滚', t => {
    const h = env(t, 29), { B, saves } = h;
    const { entries, tools } = setupPreset(h, type);
    let v = B.capture();
    tools[7].enabled = true;
    assert.equal(B.commit(v, main(false)).ok, false);
    v = B.capture();
    tools[3].content += '用户编辑';
    assert.equal(B.commit(v, main(false)).ok, false);
    v = B.capture();
    const i = entries.indexOf(tools[0]);
    [entries[i], entries[i + 1]] = [entries[i + 1], entries[i]];
    assert.equal(B.commit(v, main(false)).ok, false);
    for (const e of [tools[0], tools[7]]) {
      Object.defineProperty(e, 'enabled', { writable: false });
      assert.equal(B.capture().writable, false);
      Object.defineProperty(e, 'enabled', { writable: true });
    }
    const saveHost = h.ctx.saveSettingsDebounced;
    h.ctx.saveSettingsDebounced = () => { throw new Error('宿主保存失败'); };
    assert.equal(B.commit(B.capture(), main(false)).ok, false);
    assert.ok(tools.every(e => e.enabled));
    assert.equal(saves(), 0);
    h.ctx.saveSettingsDebounced = saveHost;
    const done = B.commit(B.capture(), main(false));
    assert.equal(done.ok, true);
    tools[7].enabled = true;
    assert.equal(B.capture().canUndo, false);
    assert.equal(B.commit(done.view, undo).ok, false);
    assert.ok(tools.slice(0, 7).every(e => !e.enabled));
  });
}

test('10 精确 ID 和 always 校验，单独的 7 条、纯工具预设与 Schema 控件隔离', t => {
  const h = env(t), { B, C, P, preset } = h;
  const tools = makeTools();
  for (const entries of [[], tools.slice(1), [...tools, tools[0]], [...tools, tools[7]],
    [{ ...tools[0], triggerMode: 'keyword' }, ...tools.slice(1)],
    [{ ...tools[0], enabled: 'true' }, ...tools.slice(1)]]) {
    assert.equal(C.detectToolCallBundle(entries), null);
    preset.entries = generic().concat(entries);
    assert.equal(B.capture().toolCallGuide, undefined);
  }
  preset.entries = tools.slice(0, 7);
  const v = B.capture();
  assert.equal(v.adapter, 'generic');
  assert.deepEqual(v.controls, []);
  assert.equal(v.forcedTool, undefined);
  const profile = P.saveCurrent('纯工具');
  assert.equal(B.commit(v, main(false)).ok, true);
  assert.equal(B.applyProfile(profile).ok, true);
  assert.ok(tools.slice(0, 7).every(e => e.enabled));
  preset.entries = makeTools(0, true);
  assert.equal(B.commit(B.capture(), main(false)).view.forcedTool, false);
  assert.ok(preset.entries.every(e => !e.enabled));
  const schema = { id: 'zhj_director_schema', enabled: false, content: JSON.stringify({
    version: 1, controls: [{ type: 'entry', entryId: tools[0].id }, { type: 'entry', entryId: 'safe' }],
  }) };
  preset.entries = [schema, { id: 'safe', enabled: true, content: '普通选项' }, ...tools];
  const sc = B.capture();
  assert.equal(sc.adapter, 'schema-v1');
  assert.equal(sc.controls.length, 1);
  assert.equal(sc.controls[0].entryId, 'safe');
  assert.equal(B.commit(sc, main(false)).ok, true);
  assert.ok(tools.every(e => !e.enabled));
});

test('10 导演台实点双核卡片、通用快捷栏、搜索跳转、半开告警、从属禁用与普通预设隐藏', async t => {
  const h = await mounted(t, 29), { byId, click, find, B, preset, quick } = h;
  const card = byId('fg_card_tools_toolcall'), row = byId('fg_dir_toolcall');
  assert.equal(card.hidden, true);
  for (const type of ['dual-core', 'generic']) {
    const { tools } = setupPreset(h, type);
    tools[0].enabled = tools[5].enabled = false;
    click('refresh');
    assert.equal(card.hidden, false);
    assert.match(row.innerHTML, /⚠️ 半开异常 \(5\/7\)/);
    assert.match(row.innerHTML, /一键全开修复/);
    assert.match(row.innerHTML, /一键全关提速/);
    assert.equal(find('forcedTool', undefined, row).disabled, true);
    const q = byId('fg_dir_query');
    q.value = '提速';
    q.dispatchEvent({ type: 'input' });
    click('jump', 'toolCallGuide');
    assert.equal(byId('fg_ws_tools').hidden, false);
    click('toolCallGuide', 'on', row);
    assert.equal(find('forcedTool', undefined, row).disabled, false);
    click('forcedTool', 'on', row);
    assert.equal(B.capture().forcedTool, true);
    const src = type === 'dual-core' ? row : quick;
    click('toolCallGuide', 'off', src);
    assert.equal(find('forcedTool', undefined, row).disabled, true);
    assert.equal(B.capture().forcedTool, false);
    assert.equal(B.capture().toolCallGuide, 'off');
    click('ctrl-undo');
    assert.equal(B.capture().forcedTool, true);
    assert.equal(B.capture().toolCallGuide, 'on');
  }
  preset.entries = generic();
  click('refresh');
  assert.equal(card.hidden, true);
  assert.equal(row.innerHTML, '');
  assert.equal(find('toolCallGuide', undefined, quick), undefined);
});

test('v6.13.3 智绘姬敏感词 Emoji 替换正则（岁→🎄、少女→♀🧒🏻）及增宽后仍可定位最新楼并全量入库，且防乱序/重复楼误写', async t => {
  const h = wardrobe(t);
  const rawBody = [
    '斯杜尔一听这话，浓密的霜白粗眉立刻拧成了一团，三股缀着青铜环的长胡子在湿热的午后风里狠狠一抖。',
    '那只匣子看起来只有半臂来长，通体由一种历经数千年海风与炉火炙烤仍未黯淡的暗银星铁铸成，边角圆润却透着几分古老岁月的沉重。',
    '这位四十六岁的日冕院资深学者推了推鼻梁上的细框琉璃眼镜，神情里透出一种跨越悠长岁月之后的深沉感叹。',
    '脸上虽还留着少女特有的明朗朝气，莉普站在石桌一侧，琥珀金色的杏眼直勾勾地盯着暗银星图匣。',
  ].join('\n\n');
  const rawMes = `<recorder_output><recorder_body><tp>复兴纪元488年</tp><gametxt><!-- ja: テスト -->${rawBody}</gametxt></recorder_body><recorder_after_format><UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable></recorder_after_format></recorder_output><StatusPlaceHolderImpl/>`;
  const emojiSrc = rawBody.replace(/岁/g, '🎄').replace(/少女/g, '♀🧒🏻');
  h.ctx.chat = [{ mes: '开场白' }, { is_user: true, mes: '继续' }, { mes: rawMes }];

  const req = { id: 'emoji-rx', prompt: prompt(emojiSrc) };
  const record = h.bus._onLlmRequest(req);
  assert.equal(record.targetFloorId, 2);
  assert.equal(record.confidence, 'regex_subset');
  assert.equal(record.writePolicy, 'latest');
  await assertArchived(h, req.id);

  // Emoji 替换导致 <待编译源文本> 比原楼无状态栏正文略长时（少女 2 字 → ♀🧒🏻 5 码元）仍能精准命中
  const shortRaw = '今天清晨在望海白石小院茶庭醒来的少女，笑着向身旁的伙伴打招呼，海风吹起星花藤架上的白色花瓣，阳光明媚温暖，少女的笑容非常灿烂。';
  const shortEmoji = shortRaw.replace(/少女/g, '♀🧒🏻');
  assert.ok(shortEmoji.length > shortRaw.length);
  h.ctx.chat[2].mes = shortRaw;
  const snapLonger = h.W.captureCandidateSnapshot(h.key, { id: 'emoji-longer', prompt: prompt(shortEmoji) });
  assert.equal(snapLonger.targetFloorId, 2);
  assert.equal(snapLonger.writePolicy, 'latest');

  // 乱序长文与双楼重复含 Emoji 替换依然保持严格禁写
  const reversed = emojiSrc.split('\n\n').reverse().join('\n\n');
  h.ctx.chat[2].mes = rawMes;
  assert.equal(h.W.captureCandidateSnapshot(h.key, { id: 'emoji-rev', prompt: prompt(reversed) }).writePolicy, 'restricted');
  h.ctx.chat[0].mes = rawMes;
  assert.equal(h.W.captureCandidateSnapshot(h.key, { id: 'emoji-dup', prompt: prompt(emojiSrc) }).writePolicy, 'restricted');
});

test('v6.13.3 导演台原生放行 pri双核全体验30 自动切方案与校验', t => {
  const h = env(t, 30);
  const v30 = h.B.capture();
  assert.equal(v30.adapter, 'dual-core');
  assert.equal(v30.gen, 30);
  const daily = h.P.list().find(p => p.id === 'builtin_daily');
  const res = h.B.applyProfile(daily, { auto: true, view: v30 });
  assert.equal(res.ok, true);
});
