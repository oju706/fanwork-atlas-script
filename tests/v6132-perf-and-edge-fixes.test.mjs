import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { fixture, pack, saveXml } from './helpers/v690-wardrobe.mjs';

function makeHeavyEnv(t, { floors = 400, dnaForms = 60, rolesCount = 25 } = {}) {
  const h = fixture(t, {
    config: { enableSnsReplies: false, autoSelectBook: true, showToast: false },
  });
  const { ctx, key, W, atlas } = h;
  atlas.buildIndex(pack(12));

  // 构造 400 楼真实重度对话（含思考链、状态栏 HTML、智绘姬 <images> 约 8 KB/楼）
  const statusHtml = '<div class="status-bar">' + '状态栏属性数据'.repeat(160) + '</div>';
  const imgXml = '<Tag_think>' + '思考过程推导'.repeat(120) + '</Tag_think><images><image><prompt>' + '1girl, detailed background, '.repeat(80) + '</prompt></image></images>';
  ctx.chat = [{ mes: '开场白', is_user: false }];
  for (let i = 1; i < floors; i++) {
    const isUser = i % 2 === 1;
    ctx.chat.push({
      mes: isUser
        ? `用户第${i}轮对话内容`
        : `${statusHtml}\n第${i}楼剧情正文：角色0·原形与角色1·战斗形态展开交流，阳光洒在窗台。\n${imgXml}`,
      is_user: isUser,
      swipe_id: 0,
      name: isUser ? 'User' : 'Narrator',
      send_date: 1700000000 + i,
    });
  }

  // 构造 60 条多形态 DNA 档案，记录 listRoles 与 getRole 真实调用次数
  const counters = { listRoles: 0, getRole: 0 };
  const hooks = new Map(), listeners = new Map(), records = new Map();
  const scene = { env: '', bgProps: '', isLocked: false, updatedFloorId: null };
  for (let i = 0; i < dnaForms; i++) {
    const base = `角色${Math.floor(i / 2)}`;
    const form = i % 2 === 0 ? '原形' : '战斗';
    const isCurrent = i % 2 === 0;
    const fields = {
      '同人标签': '',
      '头部DNA': '发色{black hair};瞳色{blue eyes}',
      '上半身DNA': 'woman, slender',
      '下半身DNA': 'long legs',
      '上半身服装': `${base} ${form} top`,
      '下半身服装': 'skirt',
      '衣服小细节': 'ribbon',
    };
    records.set(`${base}·${form}`, { baseName: base, formName: form, isCurrent, isSealed: false, fields, isLocked: false });
  }
  const read = r => r ? {
    ...r,
    fullKey: `${r.baseName}·${r.formName}[${r.isCurrent ? '当前' : '非当前'}]`,
    fields: { ...r.fields },
    rawFields: { ...r.fields },
    parts: {
      head: { hairColor: 'black hair', eyes: 'blue eyes', slots: { 发色: 'black hair', 瞳色: 'blue eyes' } },
      fanwork: r.fields['同人标签'],
      outfit: { upper: r.fields['上半身服装'], lower: r.fields['下半身服装'] },
      outfitDetails: r.fields['衣服小细节'],
      roleProps: r.fields['角色道具'] || '',
    },
  } : null;

  const api = {
    apiVersion: 2, enabled: true, sendEnabled: true,
    getStatus: () => ({ apiVersion: 2, enabled: true, sendEnabled: true, followMode: 'chat' }),
    listRoles() {
      counters.listRoles++;
      return [...records.values()].map(r => { const { fields, ...row } = read(r); return row; });
    },
    getRole(base, form = '') {
      counters.getRole++;
      const hit = form
        ? records.get(`${base}·${form}`)
        : [...records.values()].find(r => r.baseName === base && r.isCurrent) || records.get(`${base}·原形`);
      return read(hit);
    },
    listForms(base) {
      return [...records.values()].filter(r => r.baseName === base).map(read);
    },
    patchRoleParts(base, patch, opts = {}) {
      const r = records.get(`${base}·${opts.formName || '原形'}`);
      if (!r) return { ok: false };
      for (const fn of listeners.values()) fn({ type: 'patch', fullKey: read(r).fullKey });
      return { ok: true, fullKey: read(r).fullKey };
    },
    setCurrentForm(base, form) {
      const target = records.get(`${base}·${form}`);
      if (!target) return { ok: false };
      for (const r of records.values()) if (r.baseName === base) r.isCurrent = r === target;
      return { ok: true };
    },
    registerBeforeSend(id, fn) { hooks.set(id, fn); },
    unregisterBeforeSend(id) { hooks.delete(id); },
    registerOnChange(id, fn) { listeners.set(id, fn); },
    unregisterOnChange(id) { listeners.delete(id); },
    getScene: () => ({ ...scene }),
    patchScene(patch) {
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
  globalThis.Chatu8DNA = api;
  t.after(() => { delete globalThis.Chatu8DNA; });
  atlas.WardrobeDnaBridge.getDnaApi();

  return { ...h, api, counters, scene, hooks, records, rolesCount };
}

test('Perf-1: 400楼+60形态+25角色基准下 chatSummary() < 2ms 且 DNA listRoles/getRole 为 0 次；二次 timeline() < 2ms 且无常驻 body', async t => {
  const h = makeHeavyEnv(t, { floors: 400, dnaForms: 60, rolesCount: 25 });
  const { W, key, ctx, counters, atlas } = h;
  const S = atlas.WardrobeSnapshots;

  // 写入 25 个衣柜角色与背景快照
  const st = await W.loadChatStore(key);
  for (let i = 0; i < 25; i++) {
    st.roles[`角色${i}·原形`] = W.createRole({
      identityMode: 'oc',
      lastSeenFloor: 398,
      hangers: { base: { upper: `shirt_${i}`, lower: `skirt_${i}`, details: 'pin' } },
      basePrompt: `shirt_${i}; skirt_${i}; pin`,
    });
  }
  st.latestScenePrompt = 'sunlit balcony, sea breeze';
  st.latestSceneFloorId = 398;
  st.sceneState = { isLocked: false, confirmedFloorId: 398, owner: 'fanwork-atlas', lastMirroredValue: 'sunlit balcony, sea breeze' };
  await W.saveChatStore(st);

  // 预热一次 timeline 缓存
  const tl1 = S.timeline(ctx);
  assert.ok(tl1.size >= 195);
  for (const frame of tl1.values()) {
    assert.equal(Object.hasOwn(frame, 'body'), false, 'frame 对象不应常驻整楼 body 字符串');
    assert.ok(typeof frame.bodyLen === 'number' && frame.bodyLen > 0);
    assert.ok(typeof frame.bodyHash === 'string' && frame.bodyHash.length === 8);
  }

  // 验证移除 frame.body 后 locate() 依然能通过 bodyLen + bodyHash + 惰性回读精确定位楼层
  const targetMes = ctx.chat[398].mes;
  const located = W.captureCandidateSnapshot(key, { id: 'loc_398', prompt: `<待编译源文本>${targetMes}</待编译源文本>` });
  assert.equal(located.targetFloorId, 398);
  assert.equal(located.confidence, 'unique');

  // 1) 未修改聊天历史时，连续二次调用 timeline() 必须 < 2 ms
  const tTl0 = performance.now();
  const tl2 = S.timeline(ctx);
  const tlMs = performance.now() - tTl0;
  assert.strictEqual(tl2, tl1, '未修改聊天历史时二次 timeline() 应直接命中整表缓存');
  assert.ok(tlMs < 2, `二次 timeline() 耗时应 < 2ms，实测 ${tlMs.toFixed(3)}ms`);

  // 2) chatSummary() 必须 < 2 ms，且 DNA listRoles 与 getRole 调用均为 0 次
  counters.listRoles = 0;
  counters.getRole = 0;
  const tSum0 = performance.now();
  const summary = W.chatSummary();
  const sumMs = performance.now() - tSum0;
  t.diagnostic(`Perf-1: timeline2=${tlMs.toFixed(3)}ms · chatSummary=${sumMs.toFixed(3)}ms · listRoles=${counters.listRoles} · getRole=${counters.getRole}`);
  assert.equal(summary.scenePrompt, 'sunlit balcony, sea breeze');
  assert.equal(counters.listRoles, 0, 'chatSummary() 严禁调用 Chatu8DNA.listRoles');
  assert.equal(counters.getRole, 0, 'chatSummary() 严禁调用 Chatu8DNA.getRole');
  assert.ok(sumMs < 2, `chatSummary() 耗时应 < 2ms，实测 ${sumMs.toFixed(3)}ms`);
});

test('Perf-2: 单次 runSync(false) 全流程内 Chatu8DNA.listRoles 调用 <= 2 次', async t => {
  const h = makeHeavyEnv(t, { floors: 400, dnaForms: 60, rolesCount: 25 });
  const { W, key, counters, atlas } = h;
  const st = await W.loadChatStore(key);
  for (let i = 0; i < 25; i++) {
    st.roles[`角色${i}·原形`] = W.createRole({
      identityMode: 'oc',
      lastSeenFloor: 398,
      hangers: { base: { upper: `shirt_${i}`, lower: `skirt_${i}`, details: 'pin' } },
      basePrompt: `shirt_${i}; skirt_${i}; pin`,
    });
  }
  await W.saveChatStore(st);
  // 先清空短期缓存，模拟新触发的一轮完整 runSync(false)
  atlas.WardrobeDnaBridge.invalidateCache(false);
  counters.listRoles = 0;

  const tSync0 = performance.now();
  await atlas.runSync(false, '性能基准后台同步');
  const syncMs = performance.now() - tSync0;
  t.diagnostic(`Perf-2: runSync(false)=${syncMs.toFixed(2)}ms · listRoles=${counters.listRoles} · getRole=${counters.getRole}`);
  assert.ok(counters.listRoles <= 2, `单轮 runSync(false) 内 Chatu8DNA.listRoles 应 <= 2 次，实测 ${counters.listRoles} 次`);
});

test('Edge-1: 无参调用 captureCandidateSnapshot() 不抛 TypeError', async t => {
  const h = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  h.ctx.chat = [{ mes: '开场' }, { mes: '正文内容', swipe_id: 0 }];
  assert.doesNotThrow(() => {
    const snap = h.W.captureCandidateSnapshot();
    assert.equal(snap.chatKey, h.key);
  });
});

test('Edge-2: 老档(dnaMigrationRev<613)仍可认领更新/清空旧 DNA 背景；全新 613 空档保留玩家先手填的未锁 DNA 背景', async t => {
  const h = makeHeavyEnv(t, { floors: 6, dnaForms: 2, rolesCount: 1 });
  const { W, key, ctx, scene, hooks, api } = h;

  // Part A: 全新 613 空档
  const freshStore = W.createChatStore(key);
  assert.equal(freshStore.migrationRev, 613);
  assert.equal(freshStore.dnaMigrationRev, 613);

  // 玩家在产生任何 @scene 前，先在 DNA 手填了未加锁背景
  scene.env = 'player manual darkroom studio';
  scene.isLocked = false;
  await W.saveChatStore(freshStore);
  await W.loadChatStore(key);
  assert.equal(scene.env, 'player manual darkroom studio', '全新 613 空档 load() 不得静默清空玩家先手填的未锁 DNA 背景');

  // DNA beforeSend 也不得把玩家手填的未锁背景覆盖为空
  const sendCtx = { kind: 'image_gen', floorId: 4, bodyText: '', scene: api.getScene(), entries: [] };
  for (const fn of hooks.values()) fn(sendCtx);
  assert.equal(sendCtx.scene.env, 'player manual darkroom studio', '全新 613 空档 beforeSend 必须保留玩家手填的未锁 DNA 背景');

  // reconcileTimeline 也不得清空
  await W.reconcileTimeline(key, 'change');
  assert.equal(scene.env, 'player manual darkroom studio');

  // Part B: 模拟 v6.12.0 老存档（dnaMigrationRev = 0, owner = ''，带有旧角色）升级认领
  const legacyStore = W.createChatStore(key, {
    roles: { '角色0': W.createRole({ basePrompt: 'old shirt' }) },
    latestScenePrompt: '',
    latestSceneFloorId: -1,
    dnaMigrationRev: 0,
    migrationRev: 0,
    sceneState: { isLocked: false, confirmedFloorId: null, owner: '', lastMirroredValue: '' },
  });
  assert.equal(legacyStore.dnaMigrationRev, 0);
  scene.env = 'legacy v6120 high altitude cloud sea';
  const migrated = W.runDnaMigration613(legacyStore, api);
  assert.equal(migrated, true);
  assert.equal(legacyStore.dnaMigrationRev, 613);
  assert.equal(scene.env, '', 'v6.12.0 老档（dnaMigrationRev < 613）应由一次性迁移认领并按当前有效背景清零旧残留');
  assert.equal(legacyStore.sceneState.owner, 'fanwork-atlas');

  // 后续 @scene 新背景也能正常写入与清空
  await W.saveChatStore(legacyStore);
  await W.parseAndApplyWardrobeSave(saveXml('@scene|cozy tea house'), key, null, null, null, { floorId: 4 });
  assert.equal(scene.env, 'cozy tea house');
  await W.parseAndApplyWardrobeSave(saveXml('@scene|none'), key, null, null, null, { floorId: 4 });
  assert.equal(scene.env, '');
});
