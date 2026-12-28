import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, pack, saveXml } from './helpers/v690-wardrobe.mjs';
import { env, mounted } from './helpers/v690-director.mjs';

const request = 'ch-llm-image-gen-request', response = 'ch-llm-image-gen-response';
const xml = text => '<待编译源文本>' + text + '</待编译源文本>';
const answer = (id, lines) => ({ id, success: true, data: { reply: saveXml(lines) } });
const look = 'pink hair; high ponytail; blue eyes; none; none; woman, tall; long legs';
function stage(t, config = {}) {
  const h = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false, ...config } });
  const { ctx, key, W, atlas } = h;
  ctx.chat = [{ mes: '开场' }, { mes: '莉普走进教室。', swipe_id: 0 }];
  const sent = [];
  ctx.eventSource.emit = (event, data) => { sent.push([event, data]); return data; };
  const advance = (text, user = true) => {
    if (user) ctx.chat.push({ mes: '继续', is_user: true });
    ctx.chat.push({ mes: text || '莉普的剧情' + ctx.chat.length, swipe_id: 0 });
    return ctx.chat.length - 1;
  };
  const save = (floorId, text, record = null) => W.parseAndApplyWardrobeSave(saveXml(text), key, null, null, record, { floorId });
  const load = () => W.loadChatStore(key);
  const plan = floorId => W.resolveFloorContinuityPlan(key, floorId);
  const modify = async fn => { const s = await load(); fn(s); return W.saveChatStore(s); };
  const gate = () => atlas.installChatu8PreGenGate();
  return { ...h, sent, advance, save, load, plan, modify, gate };
}

// v4.3.1 的 listRoles 包含全部形态。请求钩子是同步接口，不向 ctx 传递请求 id。
function dna431(t, h) {
  const hooks = new Map(), listeners = new Map(), records = new Map();
  const writes = [], switches = [], sceneWrites = [], reads = [];
  const scene = { env: '', bgProps: 'player vase', isLocked: false, updatedFloorId: null };
  const key = (b, f) => f ? b + '·' + f : b;
  function add(formName, isCurrent, isSealed = false, extra = {}, baseName = '莉普') {
    const fields = { '同人标签': 'old ip', '上半身服装': formName + ' jacket', '下半身服装': 'jeans',
      '头部DNA': '发色{black hair};瞳色{blue eyes}', '上半身DNA': 'woman', '衣服小细节': 'silver pin', ...extra };
    records.set(key(baseName, formName), { baseName, formName, isCurrent, isSealed, fields, isLocked: false });
  }
  add('日常', true);
  add('蓝发披肩', false, false, { '头部DNA': '发色{blue hair};瞳色{blue eyes}' });
  add('禁止形态', false, true);
  const current = b => [...records.values()].find(r => r.baseName === b && r.isCurrent);
  function read(r) {
    if (!r) return null;
    const f = { ...r.fields };
    const status = r.isSealed ? '永久封印' : r.isCurrent ? '当前' : '非当前';
    const fullKey = key(r.baseName, r.formName) + (r.formName ? '[' + status + ']' : '');
    const slots = Object.fromEntries([...f.头部DNA.matchAll(/([^;{}]+)\{([^}]+)\}/g)].map(m => [m[1], m[2]]));
    return { ...r, fullKey, fields: f, rawFields: { ...f }, headSlots: slots,
      parts: { head: { hairColor: slots.发色, eyes: slots.瞳色, slots }, fanwork: f.同人标签,
        outfit: { upper: f.上半身服装, lower: f.下半身服装 }, outfitDetails: f.衣服小细节, roleProps: f.角色道具 } };
  }
  const activate = (base, form) => {
    const target = records.get(key(base, form));
    if (!target || target.isSealed || current(base)?.isLocked) return { ok: false, reason: 'locked' };
    for (const r of records.values()) if (r.baseName === base) r.isCurrent = r === target;
    return { ok: true };
  };
  const api = {
    apiVersion: 2, enabled: true, sendEnabled: true,
    getStatus() { return { apiVersion: 2, enabled: api.enabled, sendEnabled: api.sendEnabled, followMode: 'chat' }; },
    listRoles() { return [...records.values()].map(r => { const { fields, ...row } = read(r); return row; }); },
    getRole(base, form = '') {
      reads.push([base, form]);
      return read(form ? records.get(key(base, form)) : records.get(base) || current(base) ||
        [...records.values()].find(r => read(r).fullKey === base));
    },
    listForms(base) { return [...records.values()].filter(r => r.baseName === base).map(read); },
    patchRoleParts(base, patch, opts = {}) {
      writes.push({ base, patch: structuredClone(patch), opts: { ...opts } });
      const form = opts.formName || '';
      const id = key(base, form);
      if (current(base)?.isLocked && opts.makeCurrent) return { ok: false, reason: 'locked' };
      if (!records.has(id) && opts.createIfAbsent) add(form, !current(base), false, {}, base);
      const r = records.get(id);
      if (!r || r.isLocked || r.isSealed) return { ok: false, reason: 'locked' };
      for (const [k, v] of Object.entries({ 上半身服装: patch.outfit?.upper, 下半身服装: patch.outfit?.lower,
        衣服小细节: patch.outfitDetails, 角色道具: patch.roleProps, 同人标签: patch.fanwork, 别称: patch.alias,
        上半身DNA: patch.body?.upper })) if (v !== undefined) r.fields[k] = v;
      if (patch.head) r.fields.头部DNA = '发色{' + patch.head.hairColor + '};瞳色{' + patch.head.eyes + '}';
      if (opts.makeCurrent) activate(base, form);
      for (const fn of listeners.values()) fn({ type: 'patch', fullKey: read(r).fullKey });
      return { ok: true, fullKey: read(r).fullKey };
    },
    setCurrentForm(base, form) { switches.push([base, form]); return activate(base, form); },
    registerBeforeSend(id, fn) { hooks.set(id, fn); }, unregisterBeforeSend(id) { hooks.delete(id); },
    registerOnChange(id, fn) { listeners.set(id, fn); }, unregisterOnChange(id) { listeners.delete(id); },
    isAliasBanned: word => word === '禁用别名',
    getScene: () => ({ ...scene }),
    patchScene(patch) {
      sceneWrites.push({ ...patch });
      if (scene.isLocked) return { ok: false, reason: 'locked' };
      scene.env = patch.env;
      scene.updatedFloorId = patch.floorId;
      if (patch.bgProps !== undefined) scene.bgProps = patch.bgProps;
      return { ok: true, ...scene };
    },
  };
  function send(floorId, bodyText = '', forms = [current('莉普').formName]) {
    const ctx = { kind: 'image_gen', floorId, bodyText, scene: api.getScene(), entries: [] };
    ctx.includeForm = (base, form) => {
      const role = api.getRole(base, form);
      if (!role) return null;
      const old = ctx.entries.find(e => e.fullKey === role.fullKey);
      if (old) return old;
      const e = { ...role, patch: {} };
      ctx.entries.push(e);
      return e;
    };
    for (const form of forms) ctx.includeForm('莉普', form);
    for (const fn of hooks.values()) fn(ctx);
    return ctx;
  }
  globalThis.Chatu8DNA = api;
  t.after(() => { delete globalThis.Chatu8DNA; });
  h.atlas.WardrobeDnaBridge.getDnaApi();
  return { api, records, scene, writes, switches, sceneWrites, hooks, listeners, send, add, reads };
}

test('01/02/05/09 · 隐藏预设静默同步、只修 #00、可撤销，28 版保留独立控字与纯白框有字', t => {
  const { D, B, P, settings, preset, saves, doc, makeEl } = env(t, 28);
  const sel = makeEl('select');
  sel.id = 'ch-test_context_select';
  sel.value = '当前';
  sel.hidden = true;
  doc.body.appendChild(sel);
  settings.current_test_context_profile = '独立编辑档';
  let changes = 0;
  sel.addEventListener('change', () => { changes++; });
  const set = patch => { const result = B.applyCombo(B.capture(), patch, '测试'); assert.ok(result.ok, result.message); };
  set({ wardrobeMode: '内衣走光', polaroidStyle: '纯净无字', mode: '单格_拍立得', carrierTextMap: { polaroid: 'on' } });
  assert.equal(changes, 1);
  assert.equal(B.capture().canUndo, true);
  assert.equal(B.capture().gen, 28);
  assert.equal(B.capture().polaroidCustom, false);
  assert.equal(D.effectiveBubble(B.capture()), '开');
  const center = preset.entries.find(e => e.id === 'center');
  assert.ok(center.content.includes(D.buildPolaroidFlavorVars('正剧锋芒').拍立得轮换文字指令));
  assert.equal(P.optionsOf({ ...B.capture(), carrierTextMap: { polaroid: 'off' } }).carrierTextMap.polaroid, 'on');
  assert.ok(B.commit(B.capture(), { kind: 'eggMode', value: '拍立得' }).ok);
  assert.equal(P.saveCurrent('保存控字').payload.carrierTextMap.polaroid, 'on');
  assert.equal(B.capture().canUndo, true);
  const count = saves();
  center.content = center.content.replace(D.LINGERIE_RULE_ANCHOR, 'rating:questionable');
  sel.hidden = false;
  assert.equal(B.capture().writable, false);
  assert.equal(saves(), count);
  sel.hidden = true;
  B.getWardrobeSettings();
  assert.equal(saves(), count + 1);
  assert.ok(center.content.includes(D.LINGERIE_RULE_ANCHOR));
  assert.doesNotMatch(center.content.match(/服装演出全局专规::(.*?)@}/s)[1], /rating:questionable/);
  assert.equal(B.capture().canUndo, true);
  assert.ok(B.commit(B.capture(), { kind: 'ctrl-undo' }).ok);
  assert.equal(settings.current_test_context_profile, '独立编辑档');
  sel.value = '别的预设';
  const before = changes;
  set({ count: 3 });
  assert.equal(changes, before);
});

test('03 · 三种外衣只追加一种内层，切风味和应用自定义款只重做未锁衣架', async t => {
  const { atlas, D, click, byId } = await mounted(t, 28);
  const W = atlas.WardrobeCasting, store = await W.loadChatStore();
  for (const n of ['小夏', '秋月']) store.roles[n] = W.createRole({ hangers: { lingerie_peek: { upper: 'blouse' } } });
  store.roles.秋月.lockedSlots.lingerie_peek = true;
  await W.saveChatStore(store);
  for (const subType of ['A','B','C']) {
    const line = atlas.WardrobeThemes.buildHangerTodoLine('小夏', 'lingerie_peek', 1, '',
      { subType, lingerieFlavor: 'strappy', lingerieCustomText: '薄荷色运动款' });
    assert.match(line, /平地自然站直平视完全得体零走光/);
    assert.match(line, /70cm→50cm/);
    assert.match(line, /薄荷色运动款/);
    assert.doesNotMatch(line, /细肩带|纯棉|lace bra/);
  }
  const rule = D.buildWardrobeGlobalVars('内衣走光','仅女角',5, { lingerieFlavor: 'cotton' }).服装演出全局专规;
  assert.match(rule, /严禁在常规平视图退回穿 base 原装/);
  assert.match(rule, /sfw, rating:sensitive.*general.*Level 3\/4.*questionable/);
  click('v23-lingerie-flavor', 'cotton');
  let saved = await W.loadChatStore();
  assert.equal(saved.roles.小夏.hangers.lingerie_peek.dirty, true);
  assert.equal(saved.roles.秋月.hangers.lingerie_peek.dirty, false);
  const rev = saved.roles.小夏.intentRev;
  byId('fg_dir_lingerie_custom').value = '薄荷色运动款';
  click('v23-lingerie-apply');
  saved = await W.loadChatStore();
  assert.ok(saved.roles.小夏.intentRev > rev);
  assert.equal(saved.roles.秋月.intentRev, 0);
});

test('04/07 · 稀疏绿灯和空服装数组不跳号，已有原装仍补外貌，兼容空格、英文色和破损尾列', async t => {
  const h = stage(t);
  h.atlas.buildIndex(pack());
  const book = h.atlas.buildRelayWorldbookEntries([{ idx: 9000 }, { idx: 0, name: '小希', matchedKeys: ['小希'] }], null, null, null, null, '衣柜');
  assert.deepEqual(book.map(e => e.uid), [0,1,2]);
  assert.match(book.at(-1).content, /FG_WARDROBE_BEGIN[\s\S]*衣柜[\s\S]*FG_WARDROBE_END/);
  await h.save(1, '@save|莉普|base|coat; jeans; pin|B, light blue + dark green\n@save|莉普|erotic|coat; pants; cord|A,invalid;tail');
  const r = (await h.load()).roles.莉普;
  assert.deepEqual([r.hangers.base.primaryColor, r.hangers.base.secondaryColor, r.hangers.base.details], ['light blue', 'dark green', 'pin']);
  assert.equal(r.hangers.erotic.details, 'cord');
  const relay = await h.W.buildWardrobeRelayPayloadAsync({ scanText: '莉普走进教室。' });
  assert.match(relay.entryText, /@need_look_save=1/);
  assert.doesNotMatch(relay.entryText, /@need_wardrobe_save=base/);
});

test('06 · 同一皮套按七项特征分开，切聊不继承前一档的排除词', async t => {
  const h = stage(t);
  h.atlas.buildIndex(pack());
  await h.modify(s => {
    for (const name of ['莉普','小夏']) s.roles[name] = h.W.createRole({
      castingPrimaryCid: 'cid_1', skinSource: 'manual', identityMode: 'oc', castStatus: 'bound',
      traitHints: { glasses: name === '小夏', ears: false }, removeUnknown: true,
    });
  });
  await h.W.buildWardrobeRelayPayloadAsync({ scanText: '莉普和小夏' });
  const roles = h.plan(1).roles;
  assert.match(roles.莉普.skinFanworkPrompt, /no eyewear/);
  assert.doesNotMatch(roles.小夏.skinFanworkPrompt, /no eyewear/);
  h.ctx.chatId = 'other';
  assert.deepEqual((await h.W.onChatChanged()).roles, {});
});

test('同模式回溯校服，切模式、同楼手改、手锁、重做和配色意图优先', async t => {
  const h = stage(t);
  await h.save(1, '@save|莉普|base|school shirt; skirt; pin');
  const latest = h.advance();
  await h.save(latest, '@save|莉普|base|coat; jeans;\n@save|莉普|swimsuit|blue swimsuit; sandals; hat');
  assert.equal(h.plan(1).roles.莉普.lockedHanger.upper, 'school shirt');
  assert.equal(h.plan(latest).roles.莉普.intentRev, 0);
  await h.modify(s => { s.globalHangerMode = 'theme:swimsuit'; s.roles.莉普.genderHint = 'female'; });
  const swim = h.plan(1).roles.莉普;
  assert.deepEqual([swim.hangerKey, swim.effectiveMode, swim.lockedHanger.upper], ['theme:swimsuit','theme:swimsuit','blue swimsuit']);
  await h.save(1, '@save|莉普|swimsuit|old swimsuit; flip flops; beach bag');
  await h.modify(s => { s.globalHangerMode = 'original'; });
  assert.equal(h.plan(1).roles.莉普.lockedHanger.upper, 'coat');
  await h.modify(s => {
    const role = s.roles.莉普;
    role.hangers.base.upper = 'player jacket';
    role.lockedSlots.base = true;
  });
  assert.equal(h.plan(latest).roles.莉普.lockedHanger.upper, 'player jacket');
  await h.save(latest, '@save|莉普|base|overwritten');
  assert.equal((await h.load()).roles.莉普.hangers.base.upper, 'player jacket');
  await h.modify(s => { s.roles.莉普.outfitOverride = 'theme:swimsuit'; });
  const rev = h.plan(1).roles.莉普.intentRev;
  await h.W.setRolePaletteOrSubType('莉普', { hangerKey: 'theme:swimsuit', subType: 'C' });
  assert.ok(h.plan(1).roles.莉普.intentRev > rev);
  assert.equal(h.plan(1).roles.莉普.outfitAction, 'clear');
  const relay = await h.W.buildWardrobeRelayPayloadAsync({ targetFloorId: 1, scanText: '莉普' });
  assert.doesNotMatch(relay.entryText, /old swimsuit|blue swimsuit/);
  assert.match(relay.entryText, /待定妆泳装/);
});

test('历史双存与颜色列无行序依赖，旧单槽快照兼容，切回日常不退回旧改造', async t => {
  const h = stage(t);
  await h.modify(s => {
    s.roles.莉普 = h.W.createRole({ genderHint: '女', outfitOverride: 'lingerie_peek', basePrompt: 'clean coat' });
    s.floorSnapshots[1] = { roles: { 莉普: { hangerKey: 'lingerie_peek', outfit: { upper: 'legacy' } } } };
  });
  h.advance();
  assert.equal(h.plan(1).roles.莉普.lockedHanger.upper, 'legacy');
  const rows = ['@save|莉普|lingerie_peek|new outer; skirt; ribbon|B,白+蓝','@save|莉普|base|school shirt; skirt; bow|base, pale blue + deep red'];
  await h.save(1, rows.join('\n'));
  const first = (await h.load()).floorSnapshots[1].roles.莉普;
  await h.save(1, rows.reverse().join('\n'));
  const second = (await h.load()).floorSnapshots[1].roles.莉普;
  assert.deepEqual(first, second);
  assert.equal(first.activeHangerKey, 'lingerie_peek');
  assert.equal(first.outfits.lingerie_peek.details, 'ribbon');
  assert.equal(first.outfits.lingerie_peek.secondaryColor, '蓝');
  assert.equal(first.outfits.base.primaryColor, 'pale blue');
  await h.modify(s => { s.roles.莉普.outfitOverride = 'original'; });
  assert.equal(h.plan(1).roles.莉普.lockedHanger.upper, 'clean coat');
  assert.equal(h.plan(1).roles.莉普.hangerKey, 'base');
});

test('真实 { prompt, id } 唯一匹配旧楼，事件副本只替换衣柜，DNA 使用同一计划，历史回包不改主档或世界书', async t => {
  const h = stage(t), d = dna431(t, h);
  await h.save(1, '@scene|old classroom\n@save|莉普·日常|base|school uniform; skirt; bow');
  const f = h.advance('莉普去了车站。');
  await h.save(f, '@scene|station\n@save|莉普·日常|base|winter coat; pants; belt');
  const book = h.atlas.buildRelayWorldbookEntries([], [], null, null, null, 'winter coat');
  const payload = { id: 'old', prompt: [{ role:'system', content:'前缀' + book.at(-1).content + '后缀' },
    { role:'user', content:[{ type:'text', text:xml('莉普走进教室。') }, { type:'image_url', image_url: { url:'x' } }] }] };
  const before = structuredClone(payload);
  let hook;
  h.ctx.eventSource.emit = (event, p) => {
    if (event === request) {
      hook = d.send(p.floorId);
      return p;
    }
  };
  h.gate();
  const emitted = await h.ctx.eventSource.emit(request, payload);
  assert.deepEqual(payload, before);
  assert.equal(emitted.floorId, 1);
  assert.match(emitted.prompt[0].content, /^前缀.*FG_WARDROBE_BEGIN[\s\S]*莉普·日常[\s\S]*FG_WARDROBE_END.*后缀$/);
  assert.doesNotMatch(emitted.prompt[0].content, /winter coat|school uniform/);
  assert.equal(hook.scene.env, 'old classroom');
  assert.equal(hook.entries[0].patch.outfit.upper, 'school uniform');
  assert.equal(book.at(-1).content.includes('winter coat'), true);
  const count = d.writes.length;
  h.ctx.eventSource.emit(response, answer('old', '@save|莉普·日常|base|historical top; skirt; pin'));
  const saved = await h.load();
  assert.equal(saved.floorSnapshots[1].roles['莉普·日常'].outfits.base.upper, 'historical top');
  assert.equal(saved.roles['莉普·日常'].hangers.base.upper, 'winter coat');
  assert.equal(d.writes.length, count);
  assert.equal(h.writes.length, 0);
  assert.equal(d.switches.length, 0);
});

test('显式楼号校验、操作目标、重复正文受限、未注册/并发过期/跨聊/伪造楼号不落盘', async t => {
  const h = stage(t), d = dna431(t, h);
  const f = h.advance('莉普走进教室。');
  const bus = h.atlas.Chatu8SnsRuntime;
  const prompt = xml('莉普走进教室。');
  const pick = (id, args = {}) => bus._onLlmRequest({ id, prompt, ...args });
  const send = (id, args = {}) => bus._onLlmResponse({ ...answer(id, '@scene|bad\n@save|莉普|base|bad'), ...args });
  assert.equal(pick('explicit', { floorId: 1 }).targetFloorId, 1);
  assert.equal(pick('ambiguous', { floorId: 2 }).writePolicy, 'restricted');
  assert.equal(h.W.verifyOperationTarget(1), true);
  assert.equal(pick('verified').confidence, 'operation');
  assert.equal(pick('duplicate').confidence, 'unknown');
  await send('duplicate');
  await send('missing');
  pick('late', { floorId: f });
  pick('fresh', { floorId: f });
  await send('late');
  await send('fresh', { floorId: 1 });
  h.ctx.chatId = 'B';
  await send('fresh');
  assert.equal(d.writes.length + d.sceneWrites.length, 0);
  assert.deepEqual((await h.load()).roles, {});
});

test('等待提交期间切换 Swipe，在第一笔外部 DNA 写入之前失效', async t => {
  const h = stage(t), d = dna431(t, h);
  const record = h.W.captureCandidateSnapshot(h.key, { id: 'race', prompt: xml(h.ctx.chat[1].mes) });
  const result = h.save(1, '@scene|attic\n@save|莉普|base|bad; bad; bad', record);
  h.ctx.chat[1].swipe_id = 2;
  assert.equal((await result).applied, false);
  assert.equal(d.sceneWrites.length + d.writes.length, 0);
  assert.deepEqual((await h.load()).floorSnapshots, {});
});

test('时间线裁剪涵盖图片后插、末尾与中间删除、重生成、Swipe 和空聊天', async t => {
  const h = stage(t);
  await h.save(1, '@scene|school\n@save|莉普|base|uniform\n@prop|莉普|notebook');
  const b = h.advance();
  await h.save(b, '@scene|park\n@save|莉普|base|coat');
  const c = h.advance();
  await h.save(c, '@scene|garage\n@save|莉普|base|jacket');
  const before = h.W.captureCandidateSnapshot(h.key, { id: 'images', floorId: c });
  h.ctx.chat[c].mes += '\n<image><prompt>blue hair</prompt></image>image###foo###';
  await h.W.reconcileTimeline(h.key, 'edit');
  assert.equal(h.W.requestValid(before), true);
  h.ctx.chat.splice(b + 1);
  let s = await h.W.reconcileTimeline();
  assert.equal(h.W.requestValid(before), false);
  assert.equal(h.plan(b).isHistoricalReroll, false);
  assert.equal(s.latestScenePrompt, 'park');
  assert.equal(s.roles.莉普.hangers.base.upper, 'coat');
  h.advance('新剧情');
  await h.save(c, '@scene|hotel');
  h.ctx.chat.splice(2, 1);
  s = await h.W.reconcileTimeline();
  assert.deepEqual(Object.keys(s.floorSnapshots), ['1']);
  assert.equal(s.latestScenePrompt, 'school');
  h.ctx.chat[1].swipe_id++;
  s = await h.W.reconcileTimeline();
  assert.deepEqual(s.floorSnapshots, {});
  assert.equal(s.latestScenePrompt, '');
  assert.equal(s.roles.莉普.lastPropPrompt, '');
  const f = h.advance('原文');
  await h.save(f, '@scene|beach');
  h.ctx.chat[f] = { mes:'同楼重生成' };
  assert.deepEqual((await h.W.reconcileTimeline()).floorSnapshots, {});
  h.ctx.chat = [{ is_user:true, mes:'只有用户' }, { is_system:true, mes:'系统' }];
  await h.W.reconcileTimeline();
  assert.equal(h.atlas.WardrobeSnapshots.detectLatestAiFloorId(), null);
  assert.equal(h.plan().targetFloorId, null);
});

test('仅剥离智绘姬正文与已划界的历史区，保留其它插件、图片、正文与 #43/#47/#48/#49 协议', async t => {
  const h = stage(t);
  h.gate();
  const block = saveXml('@scene|pool\n@save|小夏|base|coat');
  assert.equal(h.atlas.cleanTavernText('正文' + block), '正文');
  const event = 'regex-st-chatu8-result-message';
  const raw = { id:'chatDataUtils-123-0', removedRanges:[1], message:'前文' + block + '<other>ok</other>' };
  const clean = h.ctx.eventSource.emit(event, raw);
  assert.equal(clean.message, '前文<other>ok</other>');
  assert.ok(raw.message.includes(block));
  assert.equal(h.ctx.eventSource.emit(event, { ...raw, id:'third' }).message, raw.message);
  const protocol = '#43 #47 #48 #49 ' + block;
  const text = '<历史剧情正文>之前' + block + '</历史剧情正文>' + protocol;
  const payload = { id:'strip', prompt:[{ content:[{ type:'text', text }, { type:'image_url', image_url:{ url:'safe' } }] },
    { content:'<历史前文>旧文' + block + '<world_info>' + protocol + '</world_info></历史前文>' + xml(h.ctx.chat[1].mes) }] };
  const r = await h.ctx.eventSource.emit(request, payload);
  assert.equal(r.prompt[0].content[0].text, '<历史剧情正文>之前</历史剧情正文>' + protocol);
  assert.ok(r.prompt[1].content.startsWith('<历史前文>旧文<world_info>' + protocol));
  assert.deepEqual(r.prompt[0].content[1], payload.prompt[0].content[1]);
  assert.equal(payload.prompt[0].content[0].text, text);
});

test('08 · 仅记录有效当前形态，特征名双参数读取，新形态合并一次写入，回放只改请求', async t => {
  const h = stage(t), d = dna431(t, h), bridge = h.atlas.WardrobeDnaBridge;
  const known = new Set(['莉普']);
  assert.deepEqual(bridge.splitRoleForm('莉普·蜜桃粉高马尾', known), { base:'莉普', form:'蜜桃粉高马尾' });
  assert.equal(h.W.dnaForm('莉普·蜜桃粉高马尾[非当前]').form, '蜜桃粉高马尾');
  assert.equal(bridge.splitRoleForm('艾琳·怀特').form, '');
  assert.equal(bridge.getDnaRole('莉普·蓝发披肩', d.api).formName, '蓝发披肩');
  assert.deepEqual(d.reads.at(-1), ['莉普','蓝发披肩']);
  await h.save(1, '@save|莉普·日常|base|school shirt; skirt; bow\n@scene|classroom');
  const old = await h.load();
  assert.deepEqual(old.floorSnapshots[1].activeDnaForms, { 莉普:'日常' });
  const oldFields = structuredClone(d.records.get('莉普·日常').fields);
  const f = h.advance('莉普变成蜜桃粉高马尾。');
  d.writes.length = 0;
  await h.save(f, '@save|莉普·蜜桃粉高马尾|base|new jacket; jeans; pin\n@look|莉普·蜜桃粉高马尾|' + look);
  assert.equal(d.writes.length, 1);
  const [write] = d.writes;
  assert.equal(write.base, '莉普');
  assert.deepEqual(write.opts, { formName:'蜜桃粉高马尾', createIfAbsent:true, makeCurrent:true, skipLockedFields:true });
  assert.equal(write.patch.outfit.upper, 'new jacket');
  assert.equal(write.patch.head.hairColor, 'pink hair');
  const saved = await h.load();
  assert.deepEqual(saved.roles['莉普·日常'], old.roles['莉普·日常']);
  assert.deepEqual(d.records.get('莉普·日常').fields, oldFields);
  assert.equal(saved.roles['莉普·蜜桃粉高马尾'].hangers.base.upper, 'new jacket');
  assert.equal(saved.floorSnapshots[f].activeDnaForms.莉普, '蜜桃粉高马尾');
  const historical = d.send(1).entries[0];
  assert.equal(historical.overrideForm, '日常');
  assert.equal(historical.patch.outfit.upper, 'school shirt');
  assert.equal(d.api.getRole('莉普').formName, '蜜桃粉高马尾');
  assert.equal(d.switches.length, 0);
  d.records.get('莉普·日常').isSealed = true;
  assert.equal(d.send(1).entries[0].overrideForm, undefined);
  await h.save(f, '@save|莉普·蓝发披肩|base|blue robe; trousers; ring');
  assert.deepEqual(d.switches, [['莉普','蓝发披肩']]);
  assert.equal((await h.load()).floorSnapshots[f].activeDnaForms.莉普, '蓝发披肩');
});

test('08 · 旧名变貌安全阀、封印和锁定不覆盖旧形态，禁词过滤与订阅清理', async t => {
  const h = stage(t), d = dna431(t, h), bridge = h.atlas.WardrobeDnaBridge;
  assert.ok(d.listeners.has('fanwork-atlas'));
  assert.equal(bridge.mergeAliasText('莉普','禁用别名、阿莉'), '阿莉');
  assert.equal(bridge.deriveSafeAliases('莉普','莉普/禁用别名'), '');
  await h.W.parseAndApplyWardrobeSave('<images><image><prompt>pink hair, green eyes</prompt></image>' +
    '<image type="egg"><prompt>black hair, blue eyes</prompt></image></images>' +
    saveXml('@save|莉普·日常|base|wrong coat\n@save|莉普·禁止形态|base|sealed coat'), h.key);
  assert.equal(d.writes.length, 0);
  d.records.get('莉普·日常').isLocked = true;
  await h.save(1, '@look|莉普·粉发|' + look + '\n@save|莉普·粉发|base|coat');
  assert.equal(d.api.getRole('莉普').formName, '日常');
  assert.deepEqual((await h.load()).floorSnapshots[1].activeDnaForms, { 莉普:'日常' });
  bridge.unregisterHook();
  assert.equal(d.listeners.size + d.hooks.size, 0);
});

test('08 · 同发各穿各衣，三通道激发、去重、原创标签与空细节覆写', async t => {
  const h = stage(t), d = dna431(t, h), bridge = h.atlas.WardrobeDnaBridge;
  await h.modify(s => {
    s.storyMode = 'original';
    for (const [form, upper] of [['日常','daily coat'],['蓝发披肩','blue dress']]) {
      s.roles['莉普·' + form] = h.W.createRole({ identityMode:'oc', hangers:{ base:{ upper, lower:'jeans', details:'silver pin' } } });
    }
  });
  const pair = d.send(1, '莉普变为蓝发披肩，禁止形态不出场。').entries;
  assert.equal(pair.length, 2);
  assert.deepEqual(pair.map(e => e.patch.outfit.upper), ['daily coat','blue dress']);
  assert.equal(pair[0].patch.outfitDetails, 'silver pin');
  assert.equal(pair[0].patch.fanwork, '');
  assert.ok(pair[0].patch.omitFields.includes('同人标签'));
  assert.ok(pair[1].patch.omitFields.includes('下半身服装'));
  assert.ok(pair[1].patch.omitFields.includes('上半身DNA'));
  assert.ok(!pair[1].patch.omitFields.includes('上半身服装'));
  assert.ok(pair[1].patch.headerNote);
  assert.equal(pair[1].patch.outfitDetails, '');
  bridge.setFormKeywords('莉普','蓝发披肩',['蓝月']);
  assert.equal(d.send(1,'蓝月').entries.length, 2);
  h.W.updateConfig({ wardrobeFormKeywords:false });
  assert.equal(d.send(1,'蓝月').entries.length, 1);
  bridge.queueForm('莉普','蓝发披肩');
  assert.equal(d.send(1).entries.length, 2);
  assert.equal(d.send(1).entries.length, 1);
  for (const form of ['晨装','夜装','长发','星光']) d.add(form, false);
  h.W.updateConfig({ wardrobeIncludeAlternates:true });
  assert.equal(d.send(1).entries.length, 4);
  h.W.updateConfig({ wardrobeIncludeAlternates:false });
  await h.modify(s => { s.roles['莉普·日常'].hangers.base.details = ''; });
  assert.equal(d.send(1).entries[0].patch.outfitDetails, '');
  await h.modify(s => { s.roles['莉普·日常'].outfitOverride = 'theme:swimsuit'; });
  assert.equal(d.send(1).entries[0].patch.outfit.all, '');
  await h.modify(s => { s.roles['莉普·日常'] = h.W.createRole({ identityMode: 'oc' }); });
  assert.equal(d.send(1).entries[0].patch.outfit, undefined);
});

test('09 · 原装后写也以 DNA 最终哈希为准，旧哈希自愈且不反复标脏', async t => {
  const h = stage(t), d = dna431(t, h);
  await h.save(1, '@save|莉普·日常|erotic|variant; skirt; necktie\n@save|莉普·日常|lingerie_peek|outer; skirt; ribbon\n@save|莉普·日常|base|shirt; skirt;');
  const hash = h.W.computeCoarseGarmentHash(d.api.getRole('莉普').fields);
  const name = '莉普·日常';
  const check = async () => {
    const r = (await h.load()).roles[name];
    assert.equal(r.storyDnaHash, hash);
    for (const key of ['lingerie_peek','erotic']) {
      assert.equal(r.hangers[key].dnaHash, hash);
      assert.equal(r.hangers[key].dirty, false);
    }
  };
  await check();
  await h.modify(s => {
    const r = s.roles[name];
    r.storyDnaHash = r.hangers.erotic.dnaHash = r.hangers.lingerie_peek.dnaHash = 'legacy';
    delete r.hashAligned;
  });
  await h.W.buildWardrobeRelayPayloadAsync({ scanText: name + '走出教室' });
  await check();
});

test('场景按有效 AI 楼龄到期，keep 只续当前楼、none 阻断回溯；道具仅继承一个后续回复', async t => {
  const h = stage(t);
  const a = h.advance('进入教室');
  await h.save(a, '@scene|sunlit classroom\n@prop|莉普|notebook\n@save|莉普|base|school uniform');
  assert.equal(h.plan(1).scenePrompt, '');
  const b = h.advance('放学');
  await h.save(b, '@save|小夏|base|jacket');
  assert.equal(h.plan(b).roles.莉普.propPrompt, 'notebook');
  const c = h.advance('换座位', false);
  assert.equal(h.plan(c).roles.莉普.propPrompt, '');
  await h.save(c, '@scene|keep');
  assert.equal(h.plan(c).scenePrompt, 'sunlit classroom');
  for (let i = 1; i <= 5; i++) {
    h.advance();
    assert.equal(h.plan().scenePrompt, 'sunlit classroom');
    assert.equal(h.plan().scenePrompt, 'sunlit classroom');
  }
  await h.save(b, '@scene|keep');
  assert.equal((await h.load()).latestSceneFloorId, c);
  const end = h.advance();
  assert.equal(h.plan(end).scenePrompt, '');
  await h.save(end, '@scene|library');
  const clear = h.advance();
  await h.save(clear, '@scene|none');
  const next = h.advance();
  await h.save(next, '@save|小夏|base|other outfit');
  assert.equal(h.plan(clear).scenePrompt, '');
  assert.equal(h.plan(next).scenePrompt, '');
  assert.equal(h.plan(end).scenePrompt, 'library');
  assert.equal((await h.load()).floorSnapshots[clear].sceneCleared, true);
});

test('场景镜像只动图鉴持有的 env，尊重 DNA 手改、锁定和独立 bgProps', async t => {
  const h = stage(t), d = dna431(t, h);
  await h.save(1, '@scene|classroom');
  assert.equal(d.scene.env, 'classroom');
  assert.equal(d.scene.bgProps, 'player vase');
  assert.ok(d.sceneWrites.every(p => !Object.hasOwn(p, 'bgProps')));
  const f = h.advance();
  await h.save(f, '@scene|none');
  assert.equal(d.scene.env, '');
  await h.save(f, '@scene|market');
  d.scene.env = 'independent';
  await h.save(h.advance(), '@scene|none');
  assert.equal(d.scene.env, 'independent');
  assert.equal(d.send(1).scene.env, 'independent');
  d.scene.isLocked = true;
  await h.save(h.advance(), '@scene|forest');
  assert.equal(d.send(1).scene.env, 'independent');
  assert.equal(d.scene.bgProps, 'player vase');
});

test('到期清理只针对自己的 DNA 镜像，手动锁定的本地背景跨楼保留', async t => {
  const h = stage(t), d = dna431(t, h);
  await h.save(1, '@scene|cafe');
  for (let i = 0; i < 6; i++) h.advance();
  await h.W.reconcileTimeline();
  assert.equal(d.scene.env, '');
  assert.equal(d.scene.bgProps, 'player vase');
  await h.modify(s => { s.sceneState.isLocked = true; s.latestScenePrompt = 'manual'; });
  h.advance();
  await h.W.reconcileTimeline();
  assert.equal(h.plan().scenePrompt, 'manual');
});

test('未装 DNA 或 getStatus 禁发时，单核独立传递七部位、服装、道具和场景', async t => {
  const h = stage(t);
  await h.save(1, '@look|小夏|' + look + '\n@save|小夏|base|wool coat; pants; bow\n@prop|小夏|bag\n@scene|cafe');
  const verify = async () => {
    const { entryText } = await h.W.buildWardrobeRelayPayloadAsync({ scanText: '小夏走进咖啡厅', targetFloorId: 1 });
    for (const text of ['pink hair', 'high ponytail', 'wool coat', 'bag', 'cafe']) assert.ok(entryText.includes(text), entryText);
  };
  await verify();
  const d = dna431(t, h);
  d.add('', true, false, {}, '小夏');
  d.api.sendEnabled = false;
  assert.equal(h.atlas.WardrobeDnaBridge.isDnaSendEnabled(), false);
  await verify();
});
