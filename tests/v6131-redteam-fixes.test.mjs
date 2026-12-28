import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, pack, saveXml } from './helpers/v690-wardrobe.mjs';
import { env as directorEnv } from './helpers/v690-director.mjs';

const REQ_EV = 'ch-llm-image-gen-request';
const RES_EV = 'ch-llm-image-gen-response';
const xml = text => '<待编译源文本>' + text + '</待编译源文本>';

function makeDna431(t, h) {
  const hooks = new Map(), listeners = new Map(), records = new Map();
  const writes = [], sceneWrites = [];
  const scene = { env: '', bgProps: 'player vase', isLocked: false, updatedFloorId: null };
  const key = (b, f) => f ? b + '·' + f : b;
  function add(formName, isCurrent, isSealed = false, extra = {}, baseName = '莉普') {
    const fields = {
      '同人标签': '',
      '上半身服装': formName + ' jacket',
      '下半身服装': 'jeans',
      '头部DNA': '发色{black hair};瞳色{blue eyes}',
      '上半身DNA': 'woman',
      '下半身DNA': 'long legs',
      '上半身外貌串': 'shared upper appearance string',
      '下半身外貌串': 'shared lower appearance string',
      '上半身服装串': 'shared upper outfit string',
      '下半身服装串': 'shared lower outfit string',
      '衣服小细节': 'silver pin',
      ...extra,
    };
    records.set(key(baseName, formName), { baseName, formName, isCurrent, isSealed, fields, isLocked: false });
  }
  const current = b => [...records.values()].find(r => r.baseName === b && r.isCurrent);
  function read(r) {
    if (!r) return null;
    const f = { ...r.fields };
    const status = r.isSealed ? '永久封印' : r.isCurrent ? '当前' : '非当前';
    const fullKey = key(r.baseName, r.formName) + (r.formName ? '[' + status + ']' : '');
    const slots = Object.fromEntries([...String(f.头部DNA || '').matchAll(/([^;{}]+)\{([^}]+)\}/g)].map(m => [m[1], m[2]]));
    return {
      ...r, fullKey, fields: f, rawFields: { ...f }, headSlots: slots,
      parts: {
        head: { hairColor: slots.发色, eyes: slots.瞳色, slots },
        fanwork: f.同人标签,
        outfit: { upper: f.上半身服装, lower: f.下半身服装 },
        outfitDetails: f.衣服小细节,
        roleProps: f.角色道具,
      },
    };
  }
  const api = {
    apiVersion: 2, enabled: true, sendEnabled: true,
    getStatus() { return { apiVersion: 2, enabled: api.enabled, sendEnabled: api.sendEnabled, followMode: 'chat' }; },
    listRoles() { return [...records.values()].map(r => { const { fields, ...row } = read(r); return row; }); },
    getRole(base, form = '') {
      return read(form ? records.get(key(base, form)) : records.get(base) || current(base) ||
        [...records.values()].find(r => read(r).fullKey === base));
    },
    listForms(base) { return [...records.values()].filter(r => r.baseName === base).map(read); },
    patchRoleParts(base, patch, opts = {}) {
      writes.push({ base, patch: structuredClone(patch), opts: { ...opts } });
      const form = opts.formName || '';
      const id = key(base, form);
      if (!records.has(id) && opts.createIfAbsent) add(form, !current(base), false, {}, base);
      const r = records.get(id);
      if (!r || r.isLocked || r.isSealed) return { ok: false, reason: 'locked' };
      for (const [k, v] of Object.entries({
        上半身服装: patch.outfit?.upper, 下半身服装: patch.outfit?.lower,
        衣服小细节: patch.outfitDetails, 角色道具: patch.roleProps, 同人标签: patch.fanwork,
      })) if (v !== undefined) r.fields[k] = v;
      return { ok: true, fullKey: read(r).fullKey };
    },
    setCurrentForm(base, form) {
      const target = records.get(key(base, form));
      if (!target || target.isSealed) return { ok: false, reason: 'locked' };
      for (const r of records.values()) if (r.baseName === base) r.isCurrent = r === target;
      return { ok: true };
    },
    registerBeforeSend(id, fn) { hooks.set(id, fn); },
    unregisterBeforeSend(id) { hooks.delete(id); },
    registerOnChange(id, fn) { listeners.set(id, fn); },
    unregisterOnChange(id) { listeners.delete(id); },
    getScene: () => ({ ...scene }),
    patchScene(patch) {
      sceneWrites.push({ ...patch });
      if (patch.isLocked !== undefined) {
        scene.isLocked = Boolean(patch.isLocked);
        if (patch.env === undefined) return { ok: true, ...scene };
      }
      if (scene.isLocked) return { ok: false, reason: 'locked' };
      if (patch.env !== undefined) scene.env = patch.env;
      if (patch.floorId !== undefined) scene.updatedFloorId = patch.floorId;
      return { ok: true, ...scene };
    },
  };
  function send(floorId, bodyText = '', forms = null, baseName = '莉普') {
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
    const list = forms || (current(baseName) ? [current(baseName).formName] : []);
    for (const f of list) ctx.includeForm(baseName, f);
    for (const fn of hooks.values()) fn(ctx);
    return ctx;
  }
  globalThis.Chatu8DNA = api;
  t.after(() => { delete globalThis.Chatu8DNA; });
  h.atlas.WardrobeDnaBridge.getDnaApi();
  return { api, records, scene, writes, sceneWrites, add, send };
}

test('P0-1: 防抖同步期内发起生图会先等 runSync 完成、强制重写旧 FG_WARDROBE 块，且新角色 @look/@save 100% 落库', async t => {
  const h = fixture(t, {
    config: { enableSnsReplies: false, autoSelectBook: true, wardrobeLockBaseWhenNoDna: true },
  });
  const { ctx, key, W, atlas } = h;
  atlas.buildIndex(pack(6));
  ctx.chat = [
    { mes: '开场' },
    { mes: '【人物：旧角色】穿白衬衫走进客厅。', swipe_id: 0 },
  ];
  const sent = [];
  ctx.eventSource.emit = (event, data) => { sent.push([event, data]); return data; };
  atlas.installChatu8PreGenGate();

  // 先跑完第 1 楼的同步
  await atlas.runSync(false, '初始楼层同步');
  await W.parseAndApplyWardrobeSave(
    saveXml('@save|旧角色|base|white shirt; black skirt; ribbon'),
    key, null, null, null, { floorId: 1 }
  );
  await atlas.runSync(false, '第1楼存衣后同步');

  // 新来第 3 楼：出现全新原创角色「苏晚晴」，触发 scheduleSync(200ms 防抖)
  ctx.chat.push({ mes: '继续', is_user: true });
  ctx.chat.push({ mes: '【人物：苏晚晴】身穿淡紫色针织衫推门而入，黑发红瞳。', swipe_id: 0 });
  atlas.scheduleSync(200, '收到新AI回复');

  // 在 200ms 防抖未触发前，智绘姬立刻带着第 1 楼的旧世界书 FG_WARDROBE 块发起生图请求
  const stalePrompt = [
    '<!-- FG_WARDROBE_BEGIN -->',
    '【剧组造型与衣柜锁定令（优先级高于末尾原始DNA）】',
    '- 旧角色：[👗衣柜已锁定(base)] white shirt; black skirt; ribbon',
    '<!-- FG_WARDROBE_END -->',
    xml(ctx.chat[3].mes),
  ].join('\n');

  await ctx.eventSource.emit(REQ_EV, { id: 'req_new_role_1', floorId: 3, prompt: stalePrompt });

  assert.equal(sent.length, 1);
  const forwarded = sent[0][1];
  assert.equal(forwarded.floorId, 3);
  assert.match(forwarded.prompt, /苏晚晴/, '防抖期间发出的 prompt 必须被重写为第 3 楼最新衣柜指令');
  assert.doesNotMatch(forwarded.prompt, /旧角色：\[👗衣柜已锁定/, '旧楼层旧中继令不能原样漏发');

  // 模拟大模型回传新角色「苏晚晴」的 @look 与 @save|base
  ctx.eventSource.emit(RES_EV, {
    id: 'req_new_role_1',
    success: true,
    data: {
      reply: saveXml([
        '@look|苏晚晴|black hair; long hair; red eyes; none; none; woman, slender; long legs',
        '@save|苏晚晴|base|lavender knit sweater; pleated skirt; silver bracelet',
      ].join('\n')),
    },
  });
  await new Promise(r => setTimeout(r, 40));

  const store = await W.loadChatStore(key);
  assert.ok(store.roles['苏晚晴'], '新角色苏晚晴应已落库');
  assert.equal(store.roles['苏晚晴'].lookParts?.hairColor, 'black hair', '新角色 @look 不能被 roleRevisions 误判丢弃');
  assert.equal(store.roles['苏晚晴'].hangers?.base?.upper, 'lavender knit sweater', '新角色 @save|base 必须完整落库');
});

test('P0-2: v6.12.0 老档残留 DNA 旧背景可正常更新与清空，且锁定/解锁同步到 DNA 并反映在 UI 状态', async t => {
  const h = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  const { ctx, key, W } = h;
  ctx.chat = [{ mes: '开场' }, { mes: '莉普在高空作战。', swipe_id: 0 }];
  const d = makeDna431(t, h);
  d.add('日常', true);

  // 模拟 v6.12.0 老存档：DNA 已有旧背景，但 store.sceneState.owner 为空
  d.scene.env = 'high altitude cloud sea, three thousand meters';
  d.scene.updatedFloorId = 1;
  const st = await W.loadChatStore(key);
  st.latestScenePrompt = 'high altitude cloud sea, three thousand meters';
  st.latestSceneFloorId = 1;
  st.sceneState = { isLocked: false, confirmedFloorId: 1, owner: '', lastMirroredValue: '' };
  await W.saveChatStore(st);

  // 第 3 楼转场回室内喝茶，大模型回传新 @scene
  ctx.chat.push({ mes: '回室内', is_user: true });
  ctx.chat.push({ mes: '众人回到白色石室喝茶。', swipe_id: 0 });
  await W.parseAndApplyWardrobeSave(saveXml('@scene|cozy white stone tea room'), key, null, null, null, { floorId: 3 });

  assert.equal(d.scene.env, 'cozy white stone tea room', '老档旧背景必须被新 @scene 覆盖更新');
  assert.equal(d.send(3).scene.env, 'cozy white stone tea room', 'DNA beforeSend 发出的 ctx.scene.env 必须为新背景');

  // 点 🔒 锁定 与 🔓 解锁必须同步到 DNA patchScene({ isLocked })
  await W.updateChatScene({ locked: true }, key);
  assert.equal(d.scene.isLocked, true, '锁定背景时必须同步写入 DNA isLocked=true');
  assert.equal(W.chatSummary().sceneLocked, true);

  await W.updateChatScene({ locked: false }, key);
  assert.equal(d.scene.isLocked, false, '解锁背景时必须同步写入 DNA isLocked=false');

  // 下一楼回传 @scene|none 必须能彻底清零 DNA 背景
  ctx.chat.push({ mes: '离开', is_user: true });
  ctx.chat.push({ mes: '走出茶室。', swipe_id: 0 });
  await W.parseAndApplyWardrobeSave(saveXml('@scene|none'), key, null, null, null, { floorId: 5 });
  assert.equal(d.scene.env, '', '@scene|none 必须清空老档升级后的 DNA 背景');
  assert.equal(d.send(5).scene.env, '', '清空后 DNA beforeSend ctx.scene.env 必须为空');
});

test('P1-3: 多形态角色残留纯本名旧键时 requestPayload 不重复吐矛盾衣服，且完整保留 保留原创 与 uc:', async t => {
  const h = fixture(t, {
    config: { enableSnsReplies: false, autoSelectBook: false },
  });
  const { ctx, key, W, atlas } = h;
  atlas.buildIndex(pack(6));
  ctx.chat = [
    { mes: '开场' },
    { mes: '莉普穿着旧绿裙登场。', swipe_id: 0 },
    { mes: '继续', is_user: true },
    { mes: '莉普换装后再次出场。', swipe_id: 0 },
  ];
  const d = makeDna431(t, h);
  d.add('蜜桃粉高马尾', true, false, {
    '物种': '人类',
    '头部DNA': '发色{peach pink hair};主发型{high ponytail};瞳色{green eyes}',
  });

  // 同时存在纯本名旧键「莉普」与激活子形态「莉普·蜜桃粉高马尾」
  const st = await W.loadChatStore(key);
  st.roles['莉普'] = W.createRole({
    hangers: { base: { upper: 'OLD_GREEN_DRESS', lower: 'skirt', details: '' } },
    basePrompt: 'OLD_GREEN_DRESS; skirt',
  });
  st.roles['莉普·蜜桃粉高马尾'] = W.createRole({
    identityMode: 'oc',
    castStatus: 'bound',
    castingPrimaryCid: 'cid_1',
    skinSource: 'manual',
    keepOcEyes: true,
    keepOcHairStyle: true,
    keepOcHairColor: false,
    traitHints: { ears: false, tail: false },
    skinMetaSnap: { cid: 'cid_1', ctag: 'actor_1', wtag: 'work_0', tags: ['1girl', 'blue hair', 'blue eyes', 'cat ears', 'tail'] },
    hangers: { base: { upper: 'NEW_PINK_JACKET', lower: 'shorts', details: '' } },
    basePrompt: 'NEW_PINK_JACKET; shorts',
  });
  await W.saveChatStore(st);

  // 重画历史第 1 楼触发 requestPayload 动态重拼
  const payload = {
    id: 'req_hist_multiform',
    floorId: 1,
    prompt: '<!-- FG_WARDROBE_BEGIN -->\n旧\n<!-- FG_WARDROBE_END -->\n' + xml(ctx.chat[1].mes),
  };
  const rec = W.captureCandidateSnapshot(key, payload);
  const out = W.requestPayload(payload, rec);

  // FEAT 07：DNA 开启时衣服与完整皮套句（含 保留原创 与 uc:）全部走 beforeSend 注入 DNA，世界书彻底去重不重复吐旧衣或新衣
  assert.doesNotMatch(out.prompt, /OLD_GREEN_DRESS/);
  assert.doesNotMatch(out.prompt, /\[🎭皮套已锁定\]/);
  const sent = d.send(1);
  assert.equal(sent.entries.length, 1, '同一激活形态在 DNA beforeSend 中仅发送 1 份');
  assert.equal(sent.entries[0].patch.outfit.upper, 'NEW_PINK_JACKET');
  assert.match(sent.entries[0].patch.fanwork, /^\[🎭皮套已锁定\] actor_1, work_0, alternate costume/);
  assert.doesNotMatch(sent.entries[0].patch.fanwork, /保留原创:/, 'v6.14.4 BUG01：DNA 同人标签严禁重复拼接 保留原创:');
  assert.match(sent.entries[0].patch.fanwork, /\| uc:.*(?:cat ears|animal ears|tail)/, 'beforeSend 必须保留 uc: 排异词');

  // 关闭 DNA 发送时世界书兜底完整输出（仍严格单行、绝不重复吐纯本名旧衣）
  d.api.sendEnabled = false;
  const outNoDna = W.requestPayload(payload, rec);
  const roleLines = outNoDna.prompt.split('\n').filter(l => l.startsWith('- 莉普'));
  assert.equal(roleLines.length, 1, '关闭 DNA 时同一激活形态仍只能发出 1 行指令');
  assert.match(roleLines[0], /莉普·蜜桃粉高马尾/);
  assert.match(roleLines[0], /NEW_PINK_JACKET/);
  assert.doesNotMatch(outNoDna.prompt, /OLD_GREEN_DRESS/);
  assert.match(roleLines[0], /保留原创:/);
  assert.match(roleLines[0], /\| uc:.*(?:cat ears|animal ears|tail)/);
});

test('P1-4: deduplicateForms 两形态发色/头部不同时绝不误省略 上半身外貌串 与 上半身服装串', async t => {
  const h = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  const { ctx, key, W } = h;
  ctx.chat = [{ mes: '开场' }, { mes: '莉普双形态同时现身。', swipe_id: 0 }];
  await W.saveChatStore(await W.loadChatStore(key));
  const d = makeDna431(t, h);
  d.add('日常', true, false, {
    '头部DNA': '发色{black hair};瞳色{blue eyes}',
    '上半身DNA': 'woman, slender',
    '下半身DNA': 'long legs',
    '上半身服装': 'white coat',
    '下半身服装': 'jeans',
    '上半身外貌串': 'identical raw upper appearance',
    '下半身外貌串': 'identical raw lower appearance',
    '上半身服装串': 'identical raw upper outfit',
    '下半身服装串': 'identical raw lower outfit',
  });
  d.add('蓝发披肩', false, false, {
    '头部DNA': '发色{blue hair};瞳色{blue eyes}',
    '上半身DNA': 'woman, slender',
    '下半身DNA': 'long legs',
    '上半身服装': 'white coat',
    '下半身服装': 'jeans',
    '上半身外貌串': 'identical raw upper appearance',
    '下半身外貌串': 'identical raw lower appearance',
    '上半身服装串': 'identical raw upper outfit',
    '下半身服装串': 'identical raw lower outfit',
  });

  const sent = d.send(1, '莉普日常与蓝发披肩同框', ['日常', '蓝发披肩']);
  assert.equal(sent.entries.length, 2);
  const omit = new Set(sent.entries[1].patch?.omitFields || []);
  assert.equal(omit.has('上半身外貌串'), false, '头部DNA 不同时绝不能省略 上半身外貌串');
  assert.equal(omit.has('上半身服装串'), false, '头部DNA 不同时绝不能省略 上半身服装串');
  assert.equal(omit.has('下半身外貌串'), true, '下半身DNA 确实相同时应正常省略 下半身外貌串');
  assert.equal(omit.has('下半身服装串'), true, '下半身服装 确实相同时应正常省略 下半身服装串');
});

test('P2-5: pri双核全体验29 自动切方案放行、sceneTtl 27/28=8 且 29=6、getPresetGen 缓存及手动扫描保留 Toast', async t => {
  // 5a: gen = 29 放行 applyProfile({ auto: true }) 且 getPresetGen 返回 29
  const d29 = directorEnv(t, 29, { showToast: true, autoSelectBook: false });
  assert.equal(d29.B.getPresetGen(), 29);
  const view29 = d29.B.capture();
  assert.equal(view29.gen, 29);
  const prof = d29.P.list().find(p => p.id !== 'builtin_spicy');
  const autoRes = d29.B.applyProfile(prof, { auto: true });
  assert.equal(autoRes.ok, true, 'pri双核全体验29 必须放行自动切换方案');

  // 5b: sceneTtl 对 gen=27/28 返回 8，对 gen=29 返回 6
  const ctx29 = d29.ctx;
  ctx29.chat = [{ mes: '开场' }, { mes: '第1楼', swipe_id: 0 }];
  const W29 = d29.atlas.WardrobeCasting;
  const chatKey = d29.atlas.Chatu8SnsStore.getCurrentChatKey();
  await W29.saveChatStore(await W29.loadChatStore(chatKey));
  assert.equal(W29.resolveFloorContinuityPlan(chatKey, 1).sceneTtl, 6, 'gen=29 含 @scene|keep，默认保质期应为 6 轮');

  // 切换中心条目头部到 28 代与 27 代，验证缓存失效且 sceneTtl 均为 8
  const center = d29.preset.entries.find(e => e.id === 'center');
  center.content = center.content.replace('pri双核全体验29', 'pri双核全体验28');
  assert.equal(d29.B.getPresetGen(), 28);
  assert.equal(W29.resolveFloorContinuityPlan(chatKey, 1).sceneTtl, 8, 'gen=28 不含 @scene|keep，默认保质期应为 8 轮');

  center.content = center.content.replace('pri双核全体验28', 'pri双核全体验27');
  assert.equal(d29.B.getPresetGen(), 27);
  assert.equal(W29.resolveFloorContinuityPlan(chatKey, 1).sceneTtl, 8, 'gen=27 默认保质期应为 8 轮');

  // 5c: 后台 runSync(false) 0 Toast，手动 runSync(true) 保留 Toast 反馈
  d29.atlas.buildIndex(pack(6));
  const prevWb = globalThis.createOrReplaceWorldbook;
  globalThis.createOrReplaceWorldbook = async () => {};
  const toastEl = d29.doc.createElement('div');
  toastEl.id = 'st_fanwork_greenlight_v1_toast';
  d29.doc.body.appendChild(toastEl);
  t.after(() => {
    toastEl.remove?.();
    if (prevWb === undefined) delete globalThis.createOrReplaceWorldbook;
    else globalThis.createOrReplaceWorldbook = prevWb;
  });
  await d29.atlas.runSync(false, '后台自动同步');
  assert.equal(toastEl.textContent, '', '后台自动同步必须保持 0 Toast');
  await d29.atlas.runSync(true, '手动强制扫描');
  assert.match(toastEl.textContent, /已扫描同步/, '手动点击强制重新扫描应保留 Toast 提示反馈');
});
