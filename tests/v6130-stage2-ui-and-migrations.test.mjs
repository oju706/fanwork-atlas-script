import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function loadAtlasFresh() {
  const full = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[full];
  return require(full);
}

function makePack() {
  const rec = (name, ctag, wtag, tags, posts = 400) => [
    name, [name], ['测试作品'], [ctag, wtag, ...tags].join(', '), '', posts, ctag, wtag, `${ctag}::${name}`, 0,
  ];
  return {
    version: 'v6130-stage2-test',
    workMeta: {
      test_work: ['game', '热门二游', 2, '测试作品', 'Test Work', '测试'],
    },
    records: [
      rec('白银少女', 'silver_girl', 'test_work', ['1girl', 'silver_hair', 'blue_eyes', 'long_hair', 'school_uniform'], 520),
      rec('绯红少女', 'crimson_girl', 'test_work', ['1girl', 'red_hair', 'green_eyes', 'short_hair', 'ribbon'], 460),
    ],
  };
}

function createDnaV2Mock(initialRoles = [], initialScene = { env: '', isLocked: false, updatedFloorId: -1 }) {
  const hooks = new Map();
  const roles = initialRoles.map(r => ({
    baseName: r.baseName,
    formName: r.formName || '',
    fullKey: r.formName ? `${r.baseName}·${r.formName}` : r.baseName,
    isCurrent: r.isCurrent !== false,
    isSealed: Boolean(r.isSealed),
    isLocked: Boolean(r.isLocked),
    fields: { ...(r.fields || {}) },
    parts: { head: {}, body: {}, outfit: {}, ...(r.parts || {}) },
  }));
  const scene = { ...initialScene };
  const patchCalls = [];
  const switchCalls = [];

  const api = {
    apiVersion: 2,
    sendEnabled: true,
    getStatus: () => ({ apiVersion: 2, enabled: true, sendEnabled: api.sendEnabled !== false }),
    isAliasBanned: () => false,
    registerBeforeSend: (id, fn) => hooks.set(id, fn),
    unregisterBeforeSend: id => hooks.delete(id),
    registerOnChange: () => {},
    unregisterOnChange: () => {},
    // 对齐真实 Chatu8DNA v4.3.1：listRoles() 返回轻量摘要行，不含 fields；完整字段须经 getRole 读取
    listRoles: () => roles.map(r => { const { fields, ...summary } = r; return { ...summary }; }),
    listForms: base => roles.filter(r => r.baseName === base).map(r => ({ ...r, fields: { ...r.fields } })),
    getRole: (base, form) => {
      if (form !== undefined) return roles.find(r => r.baseName === base && r.formName === form) || null;
      return roles.find(r => r.baseName === base && r.isCurrent && !r.isSealed) || roles.find(r => r.baseName === base) || null;
    },
    setCurrentForm: (base, form) => {
      const hit = roles.find(r => r.baseName === base && r.formName === (form || ''));
      if (!hit || hit.isSealed) return { ok: false };
      for (const r of roles) if (r.baseName === base) r.isCurrent = r === hit;
      switchCalls.push({ base, form: form || '' });
      return { ok: true };
    },
    patchRoleParts: (base, patch, opts = {}) => {
      patchCalls.push({ base, patch, opts });
      const form = opts.formName || '';
      let hit = roles.find(r => r.baseName === base && r.formName === form);
      if (!hit && !form) hit = roles.find(r => r.baseName === base && r.isCurrent) || roles.find(r => r.baseName === base);
      if (!hit) return { ok: false, reason: 'not_found' };
      if (patch.fanwork !== undefined) hit.fields['同人标签'] = patch.fanwork;
      if (patch.outfitDetails !== undefined) hit.fields['衣服小细节'] = patch.outfitDetails;
      if (patch.roleProps !== undefined) hit.fields['角色道具'] = patch.roleProps;
      return { ok: true };
    },
    getScene: () => ({ ...scene }),
    patchScene: p => {
      if (scene.isLocked) return { ok: false, reason: 'locked' };
      if (p.env !== undefined) scene.env = p.env;
      if (p.floorId !== undefined) scene.updatedFloorId = p.floorId;
      return { ok: true };
    },
    _runBeforeSend: ctx => {
      for (const fn of hooks.values()) fn(ctx);
      return ctx;
    },
    _patchCalls: patchCalls,
    _switchCalls: switchCalls,
    _roles: roles,
    _scene: scene,
  };
  return api;
}

test('v6130_item10: 纯原创卡拦截自动配脸、保留手选借脸、一键全员回原创与双向清空 DNA 同人标签', async () => {
  const chat = [
    { is_user: false, mes: '开场白' },
    { is_user: true, mes: '继续' },
    { is_user: false, mes: '【莉普】银发蓝瞳的少女微微点头。旁边的【红叶】是红发绿瞳少女。' },
  ];
  const env = setupTestDom();
  globalThis.SillyTavern = {
    getContext: () => ({
      chatId: 'chat_orig_test',
      characterId: 0,
      characters: [{ name: '莉普' }],
      chat,
    }),
  };
  const dna = createDnaV2Mock([
    { baseName: '莉普', fields: { '姓名': '莉普', '性别/年龄': '女/少女', '发色': 'silver hair', '瞳色': 'blue eyes', '同人标签': 'old_anime_girl, old_work' } },
    { baseName: '红叶', fields: { '姓名': '红叶', '性别/年龄': '女/少女', '发色': 'red hair', '瞳色': 'green eyes', '同人标签': 'crimson_girl, test_work' } },
  ]);
  globalThis.Chatu8DNA = dna;

  const atlas = loadAtlasFresh();
  await atlas.init();
  const pack = makePack();
  atlas.buildIndex(pack);
  const W = atlas.WardrobeCasting;
  W.updateConfig({ wardrobeAutoAudition: true });

  const key = atlas.Chatu8SnsStore.getCurrentChatKey();
  const cids = pack.records.map(r => r[8]);
  const st = await W.loadChatStore(key);
  st.storyMode = 'original';
  st.migrationRev = 613;
  st.dnaMigrationRev = 613;
  // 莉普为历史 auto 借脸（纯原创模式必须暂停），红叶为玩家手选 manual 借脸（纯原创模式必须保留）
  st.roles['莉普'] = W.createRole({
    identityMode: 'oc', castStatus: 'bound', castingPrimaryCid: cids[0], skinSource: 'auto',
    hangers: { base: { upper: 'white shirt', lower: 'navy skirt', details: 'ribbon' } },
  });
  st.roles['红叶'] = W.createRole({
    identityMode: 'oc', castStatus: 'bound', castingPrimaryCid: cids[1], skinSource: 'manual',
    hangers: { base: { upper: 'red jacket', lower: 'black pants', details: '' } },
  });
  await W.saveChatStore(st);

  // 1. 纯原创模式下 detectPresentAndNewRoles 不再把角色放进自动试镜池
  const det = W.detectPresentAndNewRoles(await W.loadChatStore(key), chat[2].mes, [{ id: 2, mes: chat[2].mes }], [], {});
  assert.deepEqual(det.eligibleNames, [], '纯原创卡下 eligibleNames 必须为空');

  // 2. resolveFloorContinuityPlan：auto 借脸被暂停并触发 explicitOriginal；manual 借脸保持生效
  const plan = W.resolveFloorContinuityPlan(key, 2);
  assert.equal(plan.roles['莉普'].hasLockedSkin, false, '纯原创卡必须暂停 auto 借脸');
  assert.equal(plan.roles['莉普'].explicitOriginal, true, '纯原创卡下暂停 auto 后应走原创压空分支');
  assert.equal(plan.roles['红叶'].hasLockedSkin, true, '纯原创卡下玩家手选借脸应保留');

  // 3. beforeSend 钩子：莉普强制清空同人标签并 omitFields
  const ctx = {
    floorId: 2,
    bodyText: chat[2].mes,
    entries: [
      { baseName: '莉普', formName: '', fields: { ...dna.getRole('莉普').fields }, patch: {} },
      { baseName: '红叶', formName: '', fields: { ...dna.getRole('红叶').fields }, patch: {} },
    ],
  };
  dna._runBeforeSend(ctx);
  assert.equal(ctx.entries[0].patch.fanwork, '', 'beforeSend 须压空原创角色 fanwork');
  assert.ok(ctx.entries[0].patch.omitFields.includes('同人标签'), 'beforeSend 须省略同人标签');
  assert.ok(ctx.entries[1].patch.fanwork.includes('crimson_girl'), '手选借脸角色仍正常发皮套');

  // 4. buildWardrobeRelayPayloadAsync 不给纯原创卡发出试镜池，也不给 auto 角色输出皮套锁定；DNA 开启发送时手选借脸由 beforeSend 单源发送（世界书去重），关闭 DNA 发送时世界书自动兜底恢复
  const relay = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: chat[2].mes, recentFloors: [{ id: 2, mes: chat[2].mes }] });
  assert.ok(!relay.entryText.includes('试镜池'), '纯原创卡严禁输出自动试镜池');
  assert.ok(!relay.entryText.includes('silver_girl'), '纯原创卡下 auto 借脸不得注入中继令');
  assert.ok(!relay.entryText.includes('crimson_girl'), 'v6.14.3 FEAT 07：DNA 发送开启时手选借脸由 beforeSend 单源直发，世界书不重复');
  dna.sendEnabled = false;
  const relayNoDna = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: chat[2].mes, recentFloors: [{ id: 2, mes: chat[2].mes }] });
  assert.ok(relayNoDna.entryText.includes('crimson_girl'), '关闭 DNA 发送后纯原创卡下手选借脸由世界书兜底照常生效');
  dna.sendEnabled = true;

  // 5. 一键全员回原创长相：清空所有角色借脸 & 双向清空 DNA 同人标签，但完整保留衣架
  const res = await W.resetAllRolesToOriginal(key);
  assert.equal(res.ok, true);
  assert.equal(res.count, 2);
  const after = await W.loadChatStore(key);
  assert.equal(after.roles['莉普'].castingPrimaryCid, '');
  assert.equal(after.roles['莉普'].castStatus, 'native_bo');
  assert.equal(after.roles['红叶'].castingPrimaryCid, '');
  assert.equal(after.roles['红叶'].savedBorrowCid, cids[1], '须暂存原手选 cid 方便反悔');
  assert.equal(after.roles['红叶'].hangers.base.upper, 'red jacket', '清空长相不得误删衣服衣架');
  assert.equal(dna.getRole('莉普').fields['同人标签'], '', 'DNA 库莉普同人标签须同步清空');
  assert.equal(dna.getRole('红叶').fields['同人标签'], '', 'DNA 库红叶同人标签须同步清空');

  delete globalThis.Chatu8DNA;
});

test('v6130_item11: migrationRev=613 与 dnaMigrationRev=613 五项老存档静默无感升级（0 Toast + 护手选与锁衣架）', async () => {
  const env = setupTestDom();
  globalThis.SillyTavern = {
    getContext: () => ({
      chatId: 'chat_mig613_test',
      characterId: 0,
      characters: [{ name: '莉普' }],
      chat: [{ is_user: false, mes: '【莉普】测试正文' }],
    }),
  };
  let toastCount = 0;
  globalThis.toastr = { info: () => toastCount++, success: () => toastCount++, warning: () => toastCount++, error: () => toastCount++ };
  const dna = createDnaV2Mock([
    { baseName: '莉普', formName: '原形', isCurrent: false, fields: { '姓名': '莉普·原形[非当前]', '同人标签': 'stale_tag, work', '衣服小细节': 'ribbon choker |A, 粉+白' } },
    { baseName: '莉普', formName: '黑化', isCurrent: true, fields: { '姓名': '莉普·黑化[当前]', '同人标签': '无', '衣服小细节': 'dark chain' } },
    { baseName: '原生女', formName: '', isCurrent: true, fields: { '姓名': '原生女', '同人标签': 'leftover_canon, work', '衣服小细节': 'hairpin |base, 蓝+白' } },
  ]);
  globalThis.Chatu8DNA = dna;

  // 在加载前写入纯棉内衣风味配置以触发迁移 ④
  env.localMap.set('st_fanwork_greenlight_cfg_v1', JSON.stringify({ directorV23: { lingerieFlavor: 'cotton', lingerieCustomText: '' } }));
  const atlas = loadAtlasFresh();
  await atlas.init();
  const pack = makePack();
  atlas.buildIndex(pack);
  const W = atlas.WardrobeCasting;

  const key = atlas.Chatu8SnsStore.getCurrentChatKey();
  const cids = pack.records.map(r => r[8]);
  // 模拟老版本 v6.12.0 持久化存档（migrationRev=0, dnaMigrationRev=0）
  const legacyStore = {
    version: 692,
    chatKey: key,
    updatedAt: Date.now() - 1000,
    storyMode: 'original',
    migrationRev: 0,
    dnaMigrationRev: 0,
    roles: {
      '莉普': {
        identityMode: 'oc', castStatus: 'bound', castingPrimaryCid: cids[0], skinSource: 'auto',
        hangers: {
          base: { upper: 'white blouse', lower: 'pleated skirt', details: 'bow tie |base, 白+蓝' },
          lingerie_peek: { upper: 'short blouse', lower: 'short skirt', details: 'delicate lace bra and panties |A, 粉+白' },
        },
        lockedSlots: { base: true },
        diyPrimaryColor: 'pink',
      },
      '手选女': {
        identityMode: 'oc', castStatus: 'bound', castingPrimaryCid: cids[1], skinSource: 'manual',
        hangers: {
          lingerie_peek: { upper: 'locked top', lower: 'locked skirt', details: 'lace bra |B, 红+黑' },
        },
        lockedSlots: { lingerie_peek: true },
      },
      '原生女': {
        identityMode: 'oc', castStatus: 'native_bo', castingPrimaryCid: '', canonTag: 'leftover_canon, work',
        hangers: {},
      },
    },
    floorSnapshots: {
      1: {
        floorId: 1,
        roles: {
          '莉普': {
            activeHangerKey: 'lingerie_peek',
            outfits: {
              lingerie_peek: { upper: 'short blouse', lower: 'short skirt', details: 'lace bra |C, 紫+白' },
            },
          },
        },
      },
    },
  };
  // 写入 localStorage 模拟老版冷启动存档
  env.localMap.set('ST_Fanwork_Wardrobe_DB:meta:lru', JSON.stringify({ chatLru: [key], recentCastLru: [] }));
  env.localMap.set('ST_Fanwork_Wardrobe_DB:chats:' + key, JSON.stringify(legacyStore));

  const migrated = await W.loadChatStore(key, { refresh: true });
  assert.equal(migrated.migrationRev, 613);
  assert.ok(migrated.dnaMigrationRev >= 613);
  assert.equal(toastCount, 0, '静默升级迁移全程必须 0 Toast');

  // 迁移 ①：纯原创下 auto 借脸已退回，manual 借脸原样保留
  assert.equal(migrated.roles['莉普'].castingPrimaryCid, '');
  assert.equal(migrated.roles['莉普'].savedBorrowCid, cids[0]);
  assert.equal(migrated.roles['手选女'].castingPrimaryCid, cids[1], '手选借脸绝不可被迁移清除');

  // 迁移 ②：原生女 DNA 残留同人标签已洗空
  assert.equal(migrated.roles['原生女'].canonTag, '');
  assert.equal(dna.getRole('原生女').fields['同人标签'], '', 'DNA 残留同人标签应静默洗空');

  // 迁移 ③：衣架、锁定衣架、楼层快照与 DNA 衣服小细节坏尾巴全部切净，且回填 subType / 配色
  assert.equal(migrated.roles['莉普'].hangers.base.details, 'bow tie');
  assert.equal(migrated.roles['莉普'].hangers.lingerie_peek.details, 'delicate lace bra and panties');
  assert.equal(migrated.roles['莉普'].hangers.lingerie_peek.subType, 'A');
  assert.equal(migrated.roles['莉普'].hangers.lingerie_peek.primaryColor, '粉');
  assert.equal(migrated.roles['手选女'].hangers.lingerie_peek.details, 'lace bra', '锁定衣架也应切净语法坏尾巴');
  assert.equal(migrated.floorSnapshots['1'].roles['莉普'].outfits.lingerie_peek.details, 'lace bra');
  assert.equal(dna.getRole('莉普', '原形').fields['衣服小细节'], 'ribbon choker');
  assert.equal(dna.getRole('原生女').fields['衣服小细节'], 'hairpin');

  // 迁移 ④：纯棉风味下，未锁蕾丝衣架标脏，锁定蕾丝衣架不标脏
  assert.equal(migrated.roles['莉普'].hangers.lingerie_peek.dirty, true, '未锁旧蕾丝衣架在纯棉风味下须静默标脏');
  assert.equal(migrated.roles['手选女'].hangers.lingerie_peek.dirty, false, '玩家已锁定的蕾丝衣架不得被标脏');

  // 迁移 ⑤：纯本名老衣柜无损继承到 莉普·原形
  assert.ok(migrated.roles['莉普·原形'], 'DNA 分裂原形后应自动无损继承纯本名老衣柜');
  assert.equal(migrated.roles['莉普·原形'].hangers.base.upper, 'white blouse');
  assert.equal(migrated.roles['莉普·原形'].lockedSlots.base, true);
  assert.equal(migrated.roles['莉普·原形'].diyPrimaryColor, 'pink');

  delete globalThis.Chatu8DNA;
});

test('v6130_ui_scene_prop_forms_and_css: 背景卡、临时道具、多形态胶囊、大白话文案、一键回原创与 CSS 零 rgba 红线', async () => {
  const env = setupTestDom();
  globalThis.SillyTavern = {
    getContext: () => ({
      chatId: 'chat_ui613_test',
      characterId: 0,
      characters: [{ name: '莉普' }],
      chat: [
        { is_user: false, mes: '开场白' },
        { is_user: false, mes: '【莉普】银发蓝瞳的少女撑起雨伞站在夕阳天台。' },
      ],
    }),
  };
  globalThis.confirm = () => true;
  const dna = createDnaV2Mock([
    { baseName: '莉普', formName: '原形', isCurrent: true, fields: { '姓名': '莉普·原形[当前]', '性别/年龄': '女/少女', '发色': 'silver hair', '瞳色': 'blue eyes' } },
    { baseName: '莉普', formName: '觉醒', isCurrent: false, fields: { '姓名': '莉普·觉醒[非当前]', '性别/年龄': '女/少女', '发色': 'golden hair', '瞳色': 'gold eyes' } },
    { baseName: '莉普', formName: '封印', isCurrent: false, isSealed: true, fields: { '姓名': '莉普·封印[永久封印]', '性别/年龄': '女/少女' } },
  ]);
  globalThis.Chatu8DNA = dna;

  const atlas = loadAtlasFresh();
  await atlas.init();
  const pack = makePack();
  atlas.buildIndex(pack);
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();
  const cids = pack.records.map(r => r[8]);

  const st = await W.loadChatStore(key);
  st.migrationRev = 613;
  st.dnaMigrationRev = 613;
  st.latestScenePrompt = 'sunset rooftop, warm sky';
  st.latestSceneFloorId = 1;
  st.sceneState.confirmedFloorId = 1;
  st.floorSnapshots['1'] = { floorId: 1, confirmedFloorId: 1, scene: 'sunset rooftop, warm sky', roles: {} };
  st.roles['莉普'] = W.createRole({
    identityMode: 'oc', castStatus: 'bound', castingPrimaryCid: cids[0], skinSource: 'manual',
    lastPropPrompt: 'holding silver umbrella', lastPropFloorId: 1,
  });
  await W.saveChatStore(st);

  await atlas.WardrobeUI.openCrewDrawer();
  const crewDlg = env.doc.getElementById('fg_wardrobe_crew_dlg');
  const html = crewDlg.innerHTML;

  // 1. 背景卡、大白话三档、来源徽章、临时道具、多形态胶囊与一键回原创按钮
  assert.ok(html.includes('fg_wd_scene_card') && html.includes('sunset rooftop, warm sky'), '应渲染本场背景控制卡');
  assert.ok(html.includes('🧬 原创长相（不套脸）') && html.includes('🎭 借动漫脸（只借五官）') && html.includes('🌟 动漫原角色（她本人）'), '应使用新版大白话三档文案');
  assert.ok(html.includes('✋手选') && html.includes('× 退回原创'), '借脸角色应显示来源徽章与退回原创按钮');
  assert.ok(html.includes('holding silver umbrella') && html.includes('临时道具'), '角色卡应展示临时道具行');
  assert.ok(html.includes('🧬 形态 (3)') && html.includes('原形 [当前]') && html.includes('觉醒') && html.includes('🔒封印'), 'DNA ≥2 形态应渲染多形态胶囊');
  assert.ok(html.includes('🧹 一键全员回原创长相'), '有借脸角色时顶部应显示一键全员回原创长相按钮');

  // 2. 切换形态 + 同发开关 + 锁定/清空背景 + 清空道具 + 展开规则验证通道 ①/③ 开关
  const clickAct = (act, val, role) => {
    const btn = crewDlg.querySelectorAll('[data-wd-act]').find(b =>
      b.dataset.wdAct === act && (val === undefined || b.dataset.wdVal === val) && (role === undefined || b.dataset.wdRole === role));
    assert.ok(btn, `应存在按钮 ${act} val=${val}`);
    crewDlg.dispatchEvent({ type: 'click', target: btn, stopPropagation() {}, preventDefault() {} });
  };

  clickAct('toggle-co-send-form', '觉醒', '莉普');
  await new Promise(r => setTimeout(r, 30));
  assert.equal(atlas.WardrobeDnaBridge.isFormQueued('莉普', '觉醒'), true, '点 📌同发 应加入下轮强行同发队列');

  clickAct('switch-dna-form', '觉醒', '莉普');
  await new Promise(r => setTimeout(r, 40));
  assert.equal(dna.getRole('莉普').formName, '觉醒', '单击形态胶囊应 0 Token 切换当前形态');

  clickAct('toggle-scene-lock', '1');
  await new Promise(r => setTimeout(r, 40));
  assert.equal((await W.loadChatStore(key)).sceneState.isLocked, true, '点 🔒 锁定 应锁定本场背景');

  clickAct('clear-scene');
  await new Promise(r => setTimeout(r, 40));
  assert.equal((await W.loadChatStore(key)).latestScenePrompt, '', '点 🧹 清空 应清空本场背景');
  assert.equal(dna.getScene().env, '', '点 🧹 清空 应同步清空 DNA 背景');

  // 2b. 从历史背景恢复 + DNA 场景锁定时清空不覆盖 DNA
  clickAct('toggle-scene-history');
  await new Promise(r => setTimeout(r, 30));
  assert.ok(crewDlg.innerHTML.includes('恢复此背景'), '展开历史背景应显示恢复按钮');
  clickAct('restore-scene', 'sunset rooftop, warm sky');
  await new Promise(r => setTimeout(r, 40));
  assert.equal((await W.loadChatStore(key)).latestScenePrompt, 'sunset rooftop, warm sky', '点历史恢复应还原背景');
  dna._scene.isLocked = true;
  dna._scene.env = 'dna locked castle';
  const clearLockedRes = await W.updateChatScene({ clear: true }, key);
  assert.equal(clearLockedRes.dnaLocked, true, 'DNA 场景锁定时须如实回报 dnaLocked');
  assert.equal(dna.getScene().env, 'dna locked castle', '清空图鉴背景不得破坏 DNA 锁定场景');

  // 2c. 角色卡直接点 × 退回原创（native）须同步清空 DNA 同人标签
  dna.getRole('莉普').fields['同人标签'] = 'silver_girl, test_work';
  clickAct('identity-plain', 'native', '莉普');
  await new Promise(r => setTimeout(r, 40));
  assert.equal(dna.getRole('莉普').fields['同人标签'], '', '单卡点击退回原创必须双向清空 DNA 同人标签');
  assert.equal((await W.loadChatStore(key)).roles['莉普'].castingPrimaryCid, '');
  // 恢复借脸以验证顶部一键全员回原创
  clickAct('identity-plain', 'borrow', '莉普');
  await new Promise(r => setTimeout(r, 40));
  assert.equal((await W.loadChatStore(key)).roles['莉普'].castingPrimaryCid, cids[0]);
  dna.getRole('莉普', '觉醒').fields['同人标签'] = 'stale_form_tag, work';

  clickAct('clear-prop', undefined, '莉普');
  await new Promise(r => setTimeout(r, 40));
  assert.equal((await W.loadChatStore(key)).roles['莉普'].lastPropPrompt, '', '点 × 清空 应清空临时道具');

  clickAct('toggle-rules');
  await new Promise(r => setTimeout(r, 40));
  assert.ok(crewDlg.innerHTML.includes('wardrobeFormKeywords') && crewDlg.innerHTML.includes('wardrobeIncludeAlternates'), '规则区应含通道①/③多形态开关');

  clickAct('reset-all-original');
  await new Promise(r => setTimeout(r, 40));
  assert.equal((await W.loadChatStore(key)).roles['莉普'].castingPrimaryCid, '', '点击一键全员回原创应清空借脸');
  assert.equal(dna.getRole('莉普', '觉醒').fields['同人标签'], '', '一键全员回原创应覆盖清空多形态 DNA 残留同人标签');

  // 2d. chatSummary 摘要应提供背景与道具计数供导演台摘要条渲染
  await W.updateChatScene({ prompt: 'starry night bridge' }, key);
  await W.updateRoleProp('莉普', 'glowing lantern', key);
  const sum = W.chatSummary();
  assert.equal(sum.scenePrompt, 'starry night bridge');
  assert.equal(sum.activeProps.length, 1);
  assert.equal(sum.activeProps[0].prop, 'glowing lantern');

  // 2e. 通道 ③（常驻备选形态）开启后，无 @save 时按最后一张主图特征差异自动静默同步 setCurrentForm
  W.updateConfig({ wardrobeIncludeAlternates: true });
  dna.setCurrentForm('莉普', '原形');
  await W.parseAndApplyWardrobeSave('<image><character_1>莉普, golden hair, gold eyes, standing on roof</character_1></image>', key, null, null, null, { floorId: 1 });
  assert.equal(dna.getRole('莉普').formName, '觉醒', '通道③开启时应按最后一张主图差异特征静默同步当前形态');
  W.updateConfig({ wardrobeIncludeAlternates: false });

  // 3. CSS 红线校验：0 rgba 与 0 font-weight: 650
  const css = fs.readFileSync(path.join(ROOT, 'src', 'director', 'director.css'), 'utf8');
  assert.ok(!/rgba\s*\(/i.test(css), 'director.css 严禁包含 rgba(...)');
  assert.ok(!/font-weight\s*:\s*650\b/i.test(css), 'director.css 严禁包含 font-weight: 650');

  delete globalThis.Chatu8DNA;
});
