import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, pack, saveXml } from './helpers/v690-wardrobe.mjs';
import { mounted } from './helpers/v690-director.mjs';

const xml = text => '<待编译源文本>' + text + '</待编译源文本>';

function installRealDna431(t, h, initialEntries = []) {
  const hooks = new Map(), listeners = new Map(), records = new Map();
  const writes = [], switches = [], sceneWrites = [];
  const scene = { env: '', bgProps: '', isLocked: false, updatedFloorId: null };
  const key = (b, f) => (f ? `${b}·${f}` : b);

  function rawStoreBag() {
    h.ctx.extensionSettings['st-chatu8-dna'] ||= { enabled: true, sendEnabled: true, followMode: 'chat', records: {} };
    const bagKey = h.atlas.Chatu8SnsStore.getCurrentChatKey(h.ctx);
    h.ctx.extensionSettings['st-chatu8-dna'].records[bagKey] ||= { entries: {} };
    return h.ctx.extensionSettings['st-chatu8-dna'].records[bagKey].entries;
  }

  function syncBag() {
    const entries = rawStoreBag();
    for (const k of Object.keys(entries)) delete entries[k];
    for (const r of records.values()) {
      const status = r.isSealed ? '永久封印' : r.isCurrent ? '当前' : '非当前';
      const fullKey = key(r.baseName, r.formName) + (r.formName ? `[${status}]` : '');
      entries[fullKey] = { ...r.fields, '姓名': fullKey, _updated: r._updated };
    }
  }

  function add(baseName, formName = '', { isCurrent = true, isSealed = false, fields = {}, _updated = Date.now() } = {}) {
    const f = {
      '同人标签': '无',
      '头部DNA': '发色{pink hair};瞳色{blue eyes}',
      '上半身DNA': '1girl, slender',
      '上半身服装': 'white blouse',
      '下半身服装': 'navy skirt',
      '衣服小细节': 'silver brooch',
      ...fields,
    };
    records.set(key(baseName, formName), { baseName, formName, isCurrent, isSealed, isLocked: false, fields: f, _updated });
    syncBag();
  }

  for (const item of initialEntries) add(item.baseName, item.formName || '', item);

  const currentOf = b => [...records.values()].find(r => r.baseName === b && r.isCurrent);
  function read(r) {
    if (!r) return null;
    const f = { ...r.fields };
    const status = r.isSealed ? '永久封印' : r.isCurrent ? '当前' : '非当前';
    const fullKey = key(r.baseName, r.formName) + (r.formName ? `[${status}]` : '');
    const slots = Object.fromEntries([...String(f['头部DNA'] || '').matchAll(/([^;{}]+)\{([^}]+)\}/g)].map(m => [m[1], m[2]]));
    return {
      baseName: r.baseName, formName: r.formName, fullKey, isCurrent: r.isCurrent, isSealed: r.isSealed, isLocked: r.isLocked,
      fields: f, rawFields: { ...f }, headSlots: slots,
      parts: {
        head: { hairColor: slots['发色'] || '', eyes: slots['瞳色'] || '', slots },
        fanwork: f['同人标签'] || '',
        outfit: { upper: f['上半身服装'] || '', lower: f['下半身服装'] || '' },
        outfitDetails: f['衣服小细节'] || '',
        roleProps: f['角色道具'] || '',
      },
    };
  }

  function activate(base, form) {
    const target = records.get(key(base, form));
    if (!target || target.isSealed) return { ok: false };
    for (const r of records.values()) if (r.baseName === base) r.isCurrent = r === target;
    syncBag();
    return { ok: true };
  }

  function emitChange(reason, baseName, fullKey) {
    const ev = Object.freeze({ reason, baseName, fullKey });
    for (const fn of listeners.values()) fn(ev);
  }

  const api = {
    apiVersion: 2, enabled: true, sendEnabled: true,
    getStatus: () => ({ apiVersion: 2, enabled: true, sendEnabled: true, followMode: 'chat' }),
    listRoles: () => [...records.values()].map(r => { const { fields, ...row } = read(r); return row; }),
    listForms: base => [...records.values()].filter(r => r.baseName === base).map(read),
    getRole(base, form = '') {
      return read(form ? records.get(key(base, form)) : records.get(base) || currentOf(base) ||
        [...records.values()].find(r => read(r).fullKey === base));
    },
    patchRoleParts(base, patch, opts = {}) {
      writes.push({ base, patch: structuredClone(patch), opts: { ...opts } });
      const form = opts.formName || '';
      const id = key(base, form);
      if (!records.has(id) && opts.createIfAbsent) {
        if (form && records.has(base) && !records.has(key(base, '原形'))) {
          const prev = records.get(base);
          records.delete(base);
          records.set(key(base, '原形'), { ...prev, formName: '原形', isCurrent: !opts.makeCurrent });
        }
        add(base, form, { isCurrent: Boolean(opts.makeCurrent || !currentOf(base)), fields: {} });
      }
      const r = records.get(id);
      if (!r || r.isSealed || r.isLocked) return { ok: false };
      const map = {
        上半身服装: patch.outfit?.upper,
        下半身服装: patch.outfit?.lower,
        衣服小细节: patch.outfitDetails,
        角色道具: patch.roleProps,
        同人标签: patch.fanwork,
        别称: patch.alias,
        上半身DNA: patch.body?.upper,
        下半身DNA: patch.body?.lower,
      };
      for (const [k, v] of Object.entries(map)) if (v !== undefined) r.fields[k] = v;
      if (patch.head) {
        r.fields['头部DNA'] = `发色{${patch.head.hairColor || ''}};主发型{${patch.head.slots?.['主发型'] || ''}};瞳色{${patch.head.eyes || ''}}`;
      }
      r._updated = Date.now();
      if (opts.makeCurrent && form) activate(base, form);
      else syncBag();
      emitChange('patch', base, read(r).fullKey);
      return { ok: true, fullKey: read(r).fullKey };
    },
    setCurrentForm(base, form) { switches.push([base, form]); return activate(base, form); },
    registerBeforeSend(id, fn) { hooks.set(id, fn); },
    unregisterBeforeSend(id) { hooks.delete(id); },
    registerOnChange(id, fn) { listeners.set(id, fn); },
    unregisterOnChange(id) { listeners.delete(id); },
    getScene: () => ({ ...scene }),
    patchScene(p) {
      sceneWrites.push({ ...p });
      if (scene.isLocked) return { ok: false };
      scene.env = p.env;
      scene.updatedFloorId = p.floorId;
      return { ok: true, ...scene };
    },
  };

  function send(floorId, entriesSpec = []) {
    const ctx = { kind: 'image_gen', floorId, bodyText: '', scene: api.getScene(), entries: [] };
    ctx.includeForm = (base, form) => {
      const role = api.getRole(base, form);
      if (!role) return null;
      const e = { ...role, patch: {} };
      ctx.entries.push(e);
      return e;
    };
    for (const [base, form] of entriesSpec) ctx.includeForm(base, form);
    for (const fn of hooks.values()) fn(ctx);
    return ctx;
  }

  globalThis.Chatu8DNA = api;
  t.after(() => { delete globalThis.Chatu8DNA; });
  h.atlas.WardrobeDnaBridge.getDnaApi();
  return { api, records, writes, switches, sceneWrites, add, emitChange, send, syncBag, read };
}

test('用例 A · 后台生图并发推进新楼与预建空壳角色，旧请求回包仍正常建档并推进至 DNA 与主库', async t => {
  const h = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  const { ctx, key, W } = h;
  ctx.chat = [
    { mes: '开场', is_user: false },
    { mes: '继续', is_user: true },
    { mes: '第2楼：新登场的诺伊尔·瓦伦与变身后的莉普·樱桃粉双辫站在高塔下。', is_user: false, swipe_id: 0 },
  ];
  const d = installRealDna431(t, h, [
    { baseName: '莉普', formName: '原形', isCurrent: true, fields: { '上半身服装': 'orig jacket', '下半身服装': 'orig skirt' } },
  ]);

  const st0 = await W.loadChatStore(key);
  st0.roles['莉普·原形'] = W.createRole({ hangers: { base: { upper: 'orig jacket', lower: 'orig skirt', details: '' } } });
  await W.saveChatStore(st0);

  // 第 2 楼发起生图快照（此时诺伊尔·瓦伦与莉普·樱桃粉双辫尚不在 store.roles）
  const req = W.captureCandidateSnapshot(key, { id: 'req_f2', prompt: xml(ctx.chat[2].mes), floorId: 2 });
  assert.equal(req.targetFloorId, 2);

  // 后台生图返回前，玩家继续推进到第 3、4 楼，并触发 reconcileTimeline + buildWardrobeRelayPayloadAsync 预建空壳角色
  ctx.chat.push({ mes: '继续往下聊', is_user: true });
  ctx.chat.push({ mes: '第4楼：诺伊尔·瓦伦和莉普·樱桃粉双辫继续前行，还没生图。', is_user: false, swipe_id: 0 });
  await W.reconcileTimeline(key, 'received');
  await W.buildWardrobeRelayPayloadAsync({ scanText: '{诺伊尔·瓦伦}(黑发少年)「走吧」', targetFloorId: 4 });
  assert.ok((await W.loadChatStore(key)).roles['诺伊尔·瓦伦'], '第4楼后台同步应已预建空壳角色');
  assert.equal(W.requestValid(req, key), true, '下游追加新楼后第2楼请求仍须有效');

  // 第 2 楼生图回包到达
  const reply = saveXml([
    '@scene|moonlit stone watchtower',
    '@look|诺伊尔·瓦伦|black hair; short messy hair; amber eyes; sharp jaw; none; 1boy, tall slender; long legs',
    '@save|诺伊尔·瓦伦|base|dark trench coat; black trousers; silver watch',
    '@look|莉普·樱桃粉双辫|cherry pink hair; twin braids; blue eyes; none; none; 1girl, slender; long legs',
    '@save|莉普·樱桃粉双辫|base|pink cardigan; pleated skirt; ribbon',
  ].join('\n'));
  const res = await W.parseAndApplyWardrobeSave(reply, key, null, null, req, { floorId: 2 });
  assert.equal(res.applied, true);

  const stAfter = await W.loadChatStore(key);
  assert.equal(stAfter.roles['诺伊尔·瓦伦']?.lookParts?.hairColor, 'black hair');
  assert.equal(stAfter.roles['诺伊尔·瓦伦']?.hangers?.base?.upper, 'dark trench coat');
  assert.equal(stAfter.roles['莉普·樱桃粉双辫']?.lookParts?.hairColor, 'cherry pink hair');
  assert.equal(stAfter.roles['莉普·樱桃粉双辫']?.hangers?.base?.upper, 'pink cardigan');
  assert.equal(stAfter.roles['莉普·原形']?.hangers?.base?.upper, 'orig jacket', '原形旧衣不应丢失');
  assert.equal(stAfter.latestScenePrompt, 'moonlit stone watchtower');
  assert.equal(d.api.getRole('诺伊尔·瓦伦')?.fields?.['上半身服装'], 'dark trench coat');
  assert.equal(d.api.getRole('莉普', '樱桃粉双辫')?.isCurrent, true, '新形态应自动切为[当前]');

  // 第 4 楼与后续第 5 楼连续性计划完整继承
  const plan4 = W.resolveFloorContinuityPlan(key, 4);
  assert.equal(plan4.roles['诺伊尔·瓦伦']?.lockedHanger?.upper, 'dark trench coat');
  assert.equal(plan4.roles['莉普·樱桃粉双辫']?.lockedHanger?.upper, 'pink cardigan');
  assert.equal(plan4.scenePrompt, 'moonlit stone watchtower');
});

test('用例 B · 翻回旧楼补画新角色/新形态：后续未画则设为[当前]，后续已画新形态与新衣则补建[非当前]绝不倒退覆写', async t => {
  const h = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  const { ctx, key, W } = h;
  ctx.chat = [
    { mes: '开场', is_user: false },
    { mes: 'u1', is_user: true },
    { mes: '第2楼：莉普·樱桃粉双辫首次现身。', is_user: false, swipe_id: 0 },
    { mes: 'u2', is_user: true },
    { mes: '第4楼：继续前进。', is_user: false, swipe_id: 0 },
  ];
  const d = installRealDna431(t, h, [
    { baseName: '莉普', formName: '原形', isCurrent: true },
  ]);

  // 场景 B1：第 4 楼尚未生图，翻回第 2 楼补画新角色 + 新形态
  const r1 = await W.parseAndApplyWardrobeSave(saveXml([
    '@look|艾伦|silver hair; short hair; green eyes; none; none; 1boy, lean; tall',
    '@save|艾伦|base|linen shirt; leather pants; belt',
    '@look|莉普·樱桃粉双辫|cherry pink hair; twin braids; blue eyes; none; none; 1girl, slender; slim',
    '@save|莉普·樱桃粉双辫|base|cherry jacket; white skirt; clip',
  ].join('\n')), key, null, null, null, { floorId: 2 });
  assert.equal(r1.applied, true);
  assert.equal(d.api.getRole('艾伦')?.fields?.['上半身服装'], 'linen shirt');
  assert.equal(d.api.getRole('莉普', '樱桃粉双辫')?.isCurrent, true);
  assert.equal((await W.loadChatStore(key)).roles['莉普·樱桃粉双辫']?.hangers?.base?.upper, 'cherry jacket');

  // 场景 B2：第 4 楼已生图存过「莉普·乌黑长发」+ 新冬装 + 新场景，再回头补画第 2 楼「莉普·亚麻短发」+ 旧夏装 + 旧场景
  await W.parseAndApplyWardrobeSave(saveXml([
    '@scene|snowy harbor pier',
    '@look|莉普·乌黑长发|jet black hair; long straight hair; blue eyes; none; none; 1girl, slender; slim',
    '@save|莉普·乌黑长发|base|heavy winter coat; wool pants; scarf',
  ].join('\n')), key, null, null, null, { floorId: 4 });
  assert.equal(d.api.getRole('莉普', '乌黑长发')?.isCurrent, true);

  await W.parseAndApplyWardrobeSave(saveXml([
    '@scene|old summer meadow',
    '@look|莉普·亚麻短发|flaxen hair; short bob; blue eyes; none; none; 1girl, slender; slim',
    '@save|莉普·亚麻短发|base|summer blouse; shorts; straw hat',
    '@save|莉普·乌黑长发|base|old summer dress; sandals; bow',
  ].join('\n')), key, null, null, null, { floorId: 2 });

  const flax = d.api.getRole('莉普', '亚麻短发');
  const dark = d.api.getRole('莉普', '乌黑长发');
  assert.ok(flax, '历史形态应补建入 Chatu8DNA');
  assert.equal(flax.isCurrent, false, '历史形态绝不能抢夺第4楼形态的[当前]标');
  assert.equal(dark.isCurrent, true, '第4楼形态应保持[当前]');
  const st = await W.loadChatStore(key);
  assert.equal(st.roles['莉普·乌黑长发']?.hangers?.base?.upper, 'heavy winter coat', '绝不倒退覆盖第4楼冬装');
  assert.equal(st.latestScenePrompt, 'snowy harbor pier', '绝不倒退覆盖第4楼场景');
});

test('用例 C · 二游皮肤/泳装露出性别栏，仅女角/仅男角/男女全员与随机抽皮肤精准过滤并自动清理越界随机覆盖', async t => {
  const m = await mounted(t, 28);
  const { atlas, ctx, pane } = m;
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();
  atlas.buildIndex(pack(6));

  ctx.chat = [{ mes: '{林月}(紫发少女)「走吧」{陆沉}(黑发男子)「好」{苏晴}(金发少女)「等等我」', is_user: false }];
  const st = await W.loadChatStore(key);
  st.globalHangerMode = 'theme:jk_gyaru';
  st.globalWardrobeGender = '仅女角';
  st.roles.林月 = W.createRole({ genderHint: '女', castStatus: 'canon', boundCanonCid: 'cid_0' });
  st.roles.苏晴 = W.createRole({ genderHint: '女', identityMode: 'oc' });
  st.roles.陆沉 = W.createRole({ genderHint: '男', identityMode: 'oc' });
  await W.saveChatStore(st);

  // 1. 预设页二游皮肤与泳装下 #fg_sub_wd_gender 正常可见
  m.click('refresh');
  const genderBox = pane.querySelector('#fg_sub_wd_gender');
  assert.ok(genderBox && !genderBox.hidden, '选中二游皮肤时性别选择栏必须可见');

  // 2. 仅女角下：女角（含原作女主林月）套皮肤，男角陆沉保持日常原装
  const relayFemale = await W.buildWardrobeRelayPayloadAsync({ scanText: ctx.chat[0].mes, targetFloorId: 0 });
  assert.match(relayFemale.entryText, /林月：[^\n]*@need_wardrobe_save=theme:jk_gyaru/);
  assert.match(relayFemale.entryText, /苏晴：[^\n]*@need_wardrobe_save=theme:jk_gyaru/);
  assert.doesNotMatch(relayFemale.entryText.match(/陆沉：[^\n]*/)?.[0] || '', /theme:jk_gyaru|学长DK/);

  // 3. 仅女角下随机抽皮肤绝不给男角写 outfitOverride
  const st1 = await W.loadChatStore(key);
  const randFemale = W.applyGlobalRandomThemes(st1, ['林月', '苏晴', '陆沉'], '仅女角');
  assert.equal(randFemale.multi, true);
  assert.ok(st1.roles.林月.outfitOverride.startsWith('theme:'));
  assert.ok(st1.roles.苏晴.outfitOverride.startsWith('theme:'));
  assert.equal(st1.roles.陆沉.outfitOverride, 'follow', '仅女角随机抽皮肤绝不能改男角');

  // 4. 男女全员抽完随机皮肤后切回仅女角，自动清理男角身上的 overrideViaGlobalRandom
  const randAll = W.applyGlobalRandomThemes(st1, ['林月', '苏晴', '陆沉'], '男女全员');
  assert.equal(randAll.multi, true);
  assert.ok(st1.roles.陆沉.outfitOverride.startsWith('theme:') && st1.roles.陆沉.overrideViaGlobalRandom);
  await W.saveChatStore(st1);

  await W.syncChatGlobalFromPreset({ wardrobeGender: '仅女角' }, key);
  const stAfter = await W.loadChatStore(key);
  assert.equal(stAfter.roles.陆沉.outfitOverride, 'follow', '切回仅女角应自动清掉男角随机覆写');
  assert.ok(!stAfter.roles.陆沉.overrideViaGlobalRandom);
  assert.ok(stAfter.roles.林月.outfitOverride.startsWith('theme:'), '女角随机覆写应保留');

  // 5. 泳装下性别选择栏同样可见且双核泳装专规遵守 genderKey
  const ruleFemale = atlas.DirectorDualCore.buildWardrobeGlobalVars('泳装', '仅女角', 7).服装演出全局专规;
  assert.match(ruleFemale, /适用范围为仅女角/);
  assert.doesNotMatch(ruleFemale, /忽略改造档/);
});

test('用例 D · 多形态角色别称与西幻简称按 base 归口指向[当前]形态，退役纯本名幽灵废卡从快挑与衣柜隐藏', async t => {
  const h = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  const { ctx, key, W } = h;

  const dnaRecords = {
    '诺伊尔·瓦伦·原形': { '姓名': '诺伊尔·瓦伦·原形[非当前]', '别称': '小诺', '形态': '原形' },
    '诺伊尔·瓦伦·礼装': { '姓名': '诺伊尔·瓦伦·礼装[当前]', '别称': '小诺', '形态': '礼装' },
    '莉普·原形': { '姓名': '莉普·原形[非当前]', '别称': '小莉普', '形态': '原形' },
    '莉普·樱桃粉双辫': { '姓名': '莉普·樱桃粉双辫[当前]', '别称': '小莉普', '形态': '樱桃粉双辫' },
  };
  const idx = W.dnaNameIndex(dnaRecords);
  assert.equal(idx.get('小诺'), '诺伊尔·瓦伦·礼装', '同角色双形态共享别称绝不可自撞清空');
  assert.equal(idx.get('诺伊尔'), '诺伊尔·瓦伦·礼装', '西幻名首段简称应指向[当前]形态');
  assert.equal(idx.get('小莉普'), '莉普·樱桃粉双辫', '莉普双形态共享别称应指向[当前]形态');

  // 正文仅写简称/别称时能 100% 识别在场并映射到 [当前] 形态
  const st = await W.loadChatStore(key);
  st.activeDnaForms = { 莉普: '樱桃粉双辫' };
  st.roles['莉普'] = W.createRole({ lastGenAt: 100, outfitOverride: 'theme:maid' });
  st.roles['莉普·原形'] = W.createRole({ aliasText: '小莉普', lastGenAt: 110 });
  st.roles['莉普·樱桃粉双辫'] = W.createRole({ lastGenAt: 120 });
  await W.saveChatStore(st);

  const det = W.detectPresentAndNewRoles(st, '诺伊尔拉住了小莉普的手。', [], [], dnaRecords);
  assert.ok(det.presentNames.includes('诺伊尔·瓦伦·礼装'));
  assert.ok(det.presentNames.includes('莉普·樱桃粉双辫'));

  // 退役纯本名幽灵废卡「莉普」不再出现在 chatSummary.quickRoles 和 isRetiredPureBaseKey 过滤后的列表
  assert.equal(W.isRetiredPureBaseKey('莉普', st.roles, st.activeDnaForms, dnaRecords), true);
  assert.equal(W.isRetiredPureBaseKey('莉普·原形', st.roles, st.activeDnaForms, dnaRecords), false);
  const sum = W.chatSummary();
  assert.ok(!sum.quickRoles.some(r => r.name === '莉普'), '快挑栏不应再显示退役纯本名旧壳');
  assert.ok(sum.quickRoles.some(r => r.name === '莉普·樱桃粉双辫'));
  assert.equal(sum.totalOverrides, 0, '退役旧壳上的覆盖不应计入 totalOverrides');
});

test('用例 E · pendingBatches 绑定 targetFloorId，同张数旧楼绝不在 DOM 空窗期截胡新楼推文评论与手札', async t => {
  const h = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const { ctx, env, atlas } = h;
  const sns = atlas.Chatu8SnsRuntime;
  const store = atlas.Chatu8SnsStore;
  sns.start();
  t.after(() => sns.stop());

  ctx.chat = [
    { mes: '开场', is_user: false },
    { mes: 'u1', is_user: true },
    { mes: '第2楼旧剧情', is_user: false, swipe_id: 0, extra: {} },
    { mes: 'u2', is_user: true },
    { mes: '第4楼新剧情', is_user: false, swipe_id: 0, extra: {} },
  ];

  // 第 2 楼 DOM 已有 7 张纯插图按钮（无互动卡）
  const chatRoot = env.doc.getElementById('chat') || env.doc.body;
  const mes2 = env.makeEl('div');
  mes2.classList.add('mes');
  mes2.setAttribute('mesid', '2');
  for (let i = 0; i < 7; i++) {
    const b = env.makeEl('button');
    b.classList.add('image-tag-button');
    b.dataset.link = `image###Scene Composition:old_floor_img_${i},832x1216;Character 1 Prompt:1girl|centers:;###`;
    mes2.appendChild(b);
  }
  chatRoot.appendChild(mes2);

  // 第 4 楼发起 7 张图请求，最后一张带 <sns_replies>
  const reqId = 'sns_floor4_req';
  sns._onLlmRequest({ id: reqId, floorId: 4, prompt: xml('第4楼新剧情') });
  const blocks = [];
  for (let i = 0; i < 6; i++) {
    blocks.push(`<image><size>832x1216</size><prompts><scene_composition>new_floor_scene_${i}</scene_composition><character_1>1girl</character_1></prompts></image>`);
  }
  blocks.push([
    '<image><size>832x1216</size><prompts><scene_composition>new_floor_sns_final</scene_composition><character_1>1girl</character_1></prompts>',
    '<sns_replies>',
    '@poster|夜雨速报|@rain_watch|刚刚',
    '@reply|围观群众|@crowd_1|1分钟前|第4楼专属评论绝不能跑到第2楼|88',
    '</sns_replies></image>',
  ].join('\n'));
  sns._onLlmResponse({ id: reqId, floorId: 4, success: true, data: { reply: blocks.join('\n') } });

  // 在第 4 楼按钮尚未插入 DOM 前扫全页：第 2 楼 extra 必须保持 0 张卡片！
  sns.sweepKnownSnsFloors();
  assert.equal(store.readMessageCards(ctx.chat[2]).length, 0, '第2楼绝不可截胡第4楼的同张数评论卡');

  // 第 4 楼 7 个按钮插入 DOM 后再扫：准确挂载到第 4 楼
  const mes4 = env.makeEl('div');
  mes4.classList.add('mes');
  mes4.setAttribute('mesid', '4');
  for (let i = 0; i < 7; i++) {
    const b = env.makeEl('button');
    b.classList.add('image-tag-button');
    const sc = i === 6 ? 'new_floor_sns_final' : `new_floor_scene_${i}`;
    b.dataset.link = `image###Scene Composition:${sc},832x1216;Character 1 Prompt:1girl|centers:;###`;
    mes4.appendChild(b);
  }
  chatRoot.appendChild(mes4);

  sns.sweepKnownSnsFloors();
  assert.equal(store.readMessageCards(ctx.chat[2]).length, 0, '第2楼仍保持干净');
  const cards4 = store.readMessageCards(ctx.chat[4]);
  assert.equal(cards4.length, 1, '第4楼应准确落盘 1 张推文评论卡');
  assert.equal(cards4[0].sns?.poster?.name, '夜雨速报');
});

test('用例 F · 双圆点西幻全名首圆点对齐 + DNA 手动建档实时接管清旧 save/lastRelay + MIGRATION_REV_6134 旧档静默自愈', async t => {
  const h = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  const { ctx, key, W, atlas } = h;
  const ds = pack(4);
  ds.records[0][3] = '角色的tag是actor_0，作品名是work_0。\n角色的外貌tag是purple_hair, short_hair, blunt_bangs, blue_eyes。\n角色的身材tag是petite。\n角色性别：女。';
  atlas.buildIndex(ds);
  const fullName = '安娜斯塔西娅·佛罗伦丝·索伦蒂斯';
  ctx.chat = [
    { mes: '开场', is_user: false },
    { mes: 'u1', is_user: true },
    { mes: `第2楼：${fullName}出场。`, is_user: false, swipe_id: 0 },
    { mes: 'u2', is_user: true },
    { mes: 'u3', is_user: true },
    { mes: `第5楼：${fullName}坐在石阶上。`, is_user: false, swipe_id: 0 },
  ];

  // 阶段 1：尚无 DNA 档案，第 5 楼先通过 <wardrobe_save> 写入跑偏外貌、错误 base 衣服（含 floorSnapshots[5] 与 lastRelay 缓存）及 auto 自动借脸
  const st0 = await W.loadChatStore(key);
  st0.roles[fullName] = W.createRole({
    castStatus: 'bound',
    skinSource: 'auto',
    castingPrimaryCid: 'cid_0',
    skinMetaSnap: { cid: 'cid_0', ctag: 'actor_0', wtag: 'work_0', tags: ['1girl', 'purple hair', 'blunt bangs', 'blue eyes'], trait: 1 | W.hairMaskOf('purple hair') | W.eyeMaskOf('blue eyes') },
  });
  await W.saveChatStore(st0);
  await W.parseAndApplyWardrobeSave(saveXml([
    `@look|${fullName}|purple hair; short hair; blue eyes; none; none; 1girl, petite; short`,
    `@save|${fullName}|base|wrong tattered cloak; wrong shorts; rusty pin`,
  ].join('\n')), key, null, null, null, { floorId: 5 });

  // 预写第 5 楼中转世界书（填充 lastRelay 缓存，带旧错误外貌、皮套与 base 衣架）
  const beforeRelay = await W.buildWardrobeRelayPayloadAsync({ targetFloorId: 5, scanText: ctx.chat[5].mes });
  assert.match(beforeRelay.entryText, /wrong tattered cloak/);
  assert.match(beforeRelay.entryText, /外貌已锁定/);
  assert.match(beforeRelay.entryText, /皮套已锁定/);

  // 阶段 2：玩家去真实 st-chatu8-dna v4.3.1 按首圆点生成正确档案（baseName='安娜斯塔西娅', formName='佛罗伦丝·索伦蒂斯'），并触发 onChange('record')
  const d = installRealDna431(t, h, [
    {
      baseName: '安娜斯塔西娅',
      formName: '佛罗伦丝·索伦蒂斯',
      isCurrent: true,
      _updated: Date.now() + 5000,
      fields: {
        '同人标签': '无',
        '头部DNA': '发色{silver white hair};主发型{long wavy hair};瞳色{violet eyes}',
        '上半身DNA': '1girl, elegant tall',
        '上半身服装': 'ivory ceremonial gown',
        '下半身服装': 'layered silk skirt',
        '衣服小细节': 'golden crest',
      },
    },
  ]);

  // 验证多圆点西幻名首圆点对齐
  const hitRole = atlas.WardrobeDnaBridge.getDnaRole(fullName, d.api);
  assert.ok(hitRole, 'getDnaRole 必须命中首圆点切分的双圆点西幻 DNA 档案');
  assert.equal(hitRole.baseName, '安娜斯塔西娅');
  assert.equal(hitRole.formName, '佛罗伦丝·索伦蒂斯');
  const formSplit = W.dnaForm(fullName, new Set(['安娜斯塔西娅']));
  assert.equal(formSplit.base, '安娜斯塔西娅');
  assert.equal(formSplit.form, '佛罗伦丝·索伦蒂斯');

  // 触发外部 record 事件（注意：不传 updatedAt 到 getRole，真实 _updated 在原始记录里）
  await W.onExternalDnaChanged({ reason: 'record', baseName: '安娜斯塔西娅', fullKey: `${fullName}[当前]` });

  const stReconciled = await W.loadChatStore(key);
  const rAfter = stReconciled.roles[fullName];
  assert.equal(rAfter.lookParts, null, '旧过渡外貌缓存必须清空');
  assert.equal(rAfter.hangers.base, undefined, '未锁旧错误 base 衣架必须清空');
  assert.equal(rAfter.basePrompt, '', 'legacy basePrompt 必须同步清空');
  assert.equal(rAfter.castingPrimaryCid, '', '无 DNA 时期挂上的 auto 自动借脸必须卸载');
  assert.equal(rAfter.castStatus, 'native_bo');
  assert.equal(stReconciled.floorSnapshots['5']?.roles?.[fullName]?.outfits?.base, undefined, '第5楼旧快照错误 base 必须清除');

  // 停在第 5 楼立即重画：lastRelay 已清，中转世界书与 DNA beforeSend 均不再输出旧错档
  const afterRelay = await W.buildWardrobeRelayPayloadAsync({ targetFloorId: 5, scanText: ctx.chat[5].mes });
  assert.doesNotMatch(afterRelay.entryText, /wrong tattered cloak|外貌已锁定|皮套已锁定|衣柜已锁定\(base\)/);
  const plan5 = W.resolveFloorContinuityPlan(key, 5);
  assert.equal(plan5.roles[fullName]?.outfitAction, 'inherit');
  const sent5 = d.send(5, [['安娜斯塔西娅', '佛罗伦丝·索伦蒂斯']]);
  assert.equal(sent5.entries[0].patch?.outfit, undefined, 'DNA beforeSend 绝不可反向覆盖玩家刚手动生成的新服装');

  // 阶段 3：不触发外部事件，直接模拟旧版本(dnaMigrationRev=613)已污染存档加载跑 MIGRATION_REV_6134 静默自愈
  const stOld = await W.loadChatStore(key);
  stOld.dnaMigrationRev = 613;
  stOld.roles[fullName] = W.createRole({
    lookParts: { hairColor: 'red hair', upperBody: '1girl' },
    hangers: { base: { upper: 'stale v6133 cloak', lower: 'stale shorts', details: '', source: 'local_no_dna' } },
    castStatus: 'bound',
    skinSource: 'auto',
    castingPrimaryCid: 'cid_0',
  });
  stOld.floorSnapshots['5'] = {
    floorId: 5,
    activeDnaForms: {},
    roles: { [fullName]: { activeHangerKey: 'base', formName: '佛罗伦丝·索伦蒂斯', intentRev: 0, outfits: { base: { upper: 'stale v6133 cloak', lower: 'stale shorts', details: '' } } } },
  };
  await W.saveChatStore(stOld);

  assert.equal(W.runDnaMigration613(stOld, d.api), true);
  assert.equal(stOld.dnaMigrationRev, 6134);
  assert.equal(stOld.roles[fullName].lookParts, null);
  assert.equal(stOld.roles[fullName].hangers.base, undefined);
  assert.equal(stOld.roles[fullName].castingPrimaryCid, '');
  assert.equal(stOld.floorSnapshots['5'].roles[fullName].outfits.base, undefined);
});
