import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixture, pack, saveXml } from './helpers/v690-wardrobe.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('v6141-BUG01 · 纯 <polaroid_back> 异步 DOM 挂载不被 pruneStaleBatches 0ms 秒删且落盘挂载均正常', async t => {
  const { atlas, ctx, env } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const Sns = atlas.Chatu8SnsRuntime;
  const Store = atlas.Chatu8SnsStore;
  ctx.chat = [
    { mes: '开场白', is_user: false, extra: {} },
    { mes: '拍立得留影剧情正文', is_user: false, extra: {} },
  ];
  Sns.start();

  const rawLink = '<image><size>832x1216</size><prompts><scene_composition>polaroid photo, rainy belltower night</scene_composition><character_1>1girl</character_1></prompts></image>';
  const replyXml = [
    '<images>',
    '<image><size>832x1216</size><prompts><scene_composition>polaroid photo, rainy belltower night</scene_composition><character_1>1girl</character_1></prompts>',
    '<polaroid_back>',
    '@mode|story|表盖里的旧秘密|莉娅',
    '@line1|拍照前十分钟她偷偷把怀表盖擦了两遍，**生怕反光把划痕照进去**。',
    '@line2|结果按下快门那一刻还是抖了——~~其实背面还藏着你去年给的票根~~。',
    '@foot|雨夜钟楼 · 仅此一张',
    '</polaroid_back>',
    '</image>',
    '</images>',
  ].join('\n');

  Sns._onLlmRequest({ id: 'req_pb_only', type: 'image_gen', floorId: 1 });
  Sns._onLlmResponse({ id: 'req_pb_only', data: replyXml });
  assert.equal(Sns.getStats().pendingBatches, 1, '纯 <polaroid_back> 入队后绝不能被 pruneStaleBatches 0ms 同步秒删');

  // 模拟智绘姬 35ms 后异步挂载图片按钮与容器
  await new Promise(r => setTimeout(r, 35));
  const chatRoot = env.makeEl('div');
  chatRoot.id = 'chat';
  const mesEl = env.makeEl('div');
  mesEl.classList.add('mes');
  mesEl.setAttribute('mesid', '1');
  const btn = env.makeEl('button');
  btn.classList.add('image-tag-button');
  btn.dataset.link = rawLink;
  btn.dataset.requestId = 'req_pb_only';
  const span = env.makeEl('span');
  span.classList.add('st-chatu8-image-span');
  span.dataset.requestId = 'req_pb_only';
  const container = env.makeEl('div');
  container.classList.add('st-chatu8-image-container');
  const img = env.makeEl('img');
  img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  img.complete = true;
  img.naturalWidth = 832;
  img.naturalHeight = 1216;
  container.appendChild(img);
  span.appendChild(container);
  mesEl.appendChild(btn);
  mesEl.appendChild(span);
  chatRoot.appendChild(mesEl);
  env.doc.body.appendChild(chatRoot);

  assert.equal(Sns.resolveAndMountImg(img), true, '纯 <polaroid_back> 异步挂载 resolveAndMountImg 必须返回 true');
  const sweepRes = Sns.sweepKnownSnsFloors();
  assert.equal(Store.readMessageCards(ctx.chat[1]).length, 1, '纯 <polaroid_back> 应正常落盘 1 张卡');
  assert.ok(container.querySelector('.fg-pb-stage'), '应成功挂载 .fg-pb-stage 翻面舞台');
  assert.ok(container.classList.contains('fg-polaroid-back-bound'), '容器应标记 fg-polaroid-back-bound');
  assert.equal(sweepRes.pendingFloors, 0, 'sweepKnownSnsFloors 计数应纳入 fg-polaroid-back-bound');
  assert.equal(container.querySelector('.fg-flip-inner').style.transform, 'none', '静止态必须 0 常驻 3D 合成层');
});

test('v6141-BUG02 · 怪物抓人防误吃台词引号/主谓残句，且人形领主回传 1girl 后解除怪物死锁', async t => {
  const { atlas, W, ctx, key } = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  atlas.buildIndex(pack(6));

  const storyText = [
    '{艾莉希雅}：「小心那头深渊魔龙」',
    '众人看见深渊魔龙咆哮着冲上云霄。',
    '【深渊领主·莉莉丝】冷冷注视着众人。',
  ].join('\n');
  ctx.chat = [{ mes: storyText, is_user: false }];

  const st0 = await W.loadChatStore(key);
  const det = W.detectPresentAndNewRoles(st0, storyText, [{ id: 0, mes: storyText }], [], {});
  assert.ok(!det.presentNames.includes('小心那头深渊魔龙'), '严禁把台词引号内的句子建成角色');
  assert.ok(!det.presentNames.includes('众人看见深渊魔'), '严禁把主谓残句截断建成假角色');
  assert.ok(det.presentNames.includes('深渊魔龙'), '应精准提取非杂兵强敌 深渊魔龙');
  assert.ok(det.presentNames.includes('深渊领主·莉莉丝'), '应提取定名框角色 深渊领主·莉莉丝');

  // 首次建档先按无外貌预标，随后 @look 回传 1girl 证明是人形女领主
  await W.buildWardrobeRelayPayloadAsync({ scanText: storyText, targetFloorId: 0 });
  await W.parseAndApplyWardrobeSave(saveXml([
    '@look|深渊领主·莉莉丝|black hair; long hair, wavy hair; crimson eyes; sharp gaze; dark mark; 1girl, curvy, tall woman; slender legs',
    '@save|深渊领主·莉莉丝|base|black gothic coat; long black skirt; silver brooch|base,黑+银',
  ].join('\n')), key, null, null, null, { floorId: 0 });

  const st1 = await W.loadChatStore(key);
  const lilith = st1.roles['深渊领主·莉莉丝'];
  assert.equal(lilith.isNonHumanMonster, false, '人形女领主回传 1girl 后必须解除 isNonHumanMonster 死锁');

  st1.globalHangerMode = 'theme:bunny';
  st1.globalWardrobeGender = '仅女角';
  await W.saveChatStore(st1);
  const choice = W.outfitChoice(lilith, false, null, 'theme:bunny', '仅女角', 0);
  assert.equal(choice.hangerKey, 'theme:bunny', '解锁后在仅女角+兔女郎下应正常命中 theme:bunny');
  const relay2 = await W.buildWardrobeRelayPayloadAsync({ scanText: '【深渊领主·莉莉丝】抬手一挥。', targetFloorId: 0 });
  assert.match(relay2.entryText, /深渊领主·莉莉丝[^\n]*(?:兔女郎|bunny|待定妆)/);
});

test('v6141-BUG03 · DNA 手动建档/手改后翻回历史旧楼重画，不被旧 floorSnapshots 快照复活覆盖', async t => {
  const { atlas, W, ctx, key } = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  atlas.buildIndex(pack(4));
  ctx.chat = [
    { mes: '第0楼', is_user: false },
    { mes: '第1楼', is_user: true },
    { mes: '第2楼 {莉普} 出场穿旧校服', is_user: false },
    { mes: '第3楼', is_user: true },
    { mes: '第4楼 {莉普} 在场', is_user: false },
  ];

  // 第 2 楼分别写入无 source 旧快照与 dna_synced 快照，随后在 DNA 手改新衣
  const st = await W.loadChatStore(key);
  st.roles['莉普'] = W.createRole({
    genderHint: 'female',
    hangers: {
      base: { upper: 'old school blouse', lower: 'old pleated skirt', details: 'old bow', source: 'dna_synced' },
      'theme:swimsuit': { upper: 'blue bikini top', lower: 'blue bikini bottom', details: 'hat' },
    },
    storyDnaHash: 'old_hash',
    intentRev: 0,
  });
  st.floorSnapshots['2'] = {
    floorId: 2,
    frame: { id: 2 },
    activeDnaForms: {},
    roles: {
      '莉普': {
        formName: '',
        activeHangerKey: 'base',
        intentRev: 0,
        outfits: {
          base: { upper: 'old school blouse', lower: 'old pleated skirt', details: 'old bow' }, // 无 source 旧快照
          'theme:swimsuit': { upper: 'blue bikini top', lower: 'blue bikini bottom', details: 'hat' },
        },
      },
    },
  };
  await W.saveChatStore(st);

  let beforeSendFn = null;
  const dnaRoleObj = {
    baseName: '莉普', formName: '', fullKey: '莉普', isSealed: false,
    fields: {
      '姓名': '莉普', '性别/年龄': '女', '上半身服装': 'crimson velvet dress',
      '下半身服装': 'crimson layered skirt', '衣服小细节': 'gold embroidery', _updated: Date.now() + 1000,
    },
    parts: { outfit: { upper: 'crimson velvet dress', lower: 'crimson layered skirt' } },
  };
  globalThis.Chatu8DNA = {
    apiVersion: 2, enabled: true, sendEnabled: true,
    getStatus: () => ({ apiVersion: 2, enabled: true, sendEnabled: true }),
    listRoles: () => [dnaRoleObj],
    getRole: (n) => (n === '莉普' ? dnaRoleObj : null),
    registerBeforeSend(_id, fn) { beforeSendFn = fn; }, unregisterBeforeSend() {},
    registerOnChange() {}, unregisterOnChange() {},
  };
  t.after(() => { delete globalThis.Chatu8DNA; });
  atlas.WardrobeDnaBridge.ensureHookRegistered?.();

  await W.onExternalDnaChanged({ reason: 'edit', baseName: '莉普', fullKey: '莉普' });
  const stAfter = await W.loadChatStore(key);
  assert.ok((stAfter.roles['莉普'].intentRev || 0) >= 1, '清理旧 base 时必须自增 intentRev');
  assert.equal(stAfter.floorSnapshots['2']?.roles?.['莉普']?.outfits?.base, undefined, '历史旧楼的旧 outfits.base 快照必须清净');
  assert.ok(stAfter.floorSnapshots['2']?.roles?.['莉普']?.outfits?.['theme:swimsuit'], '非 base 主题衣架快照必须保留');

  // 即使残留一份无 source 旧快照，C.decide 也必须拦截不覆盖新 DNA
  stAfter.floorSnapshots['2'].roles['莉普'].outfits.base = { upper: 'legacy zombie shirt', lower: 'legacy skirt', details: '' };
  stAfter.floorSnapshots['2'].roles['莉普'].intentRev = stAfter.roles['莉普'].intentRev;
  await W.saveChatStore(stAfter);
  const plan2 = W.resolveFloorContinuityPlan(key, 2);
  assert.equal(plan2.roles['莉普'].lockedHanger, null, '无 source 旧快照与新 DNA 不一致时必须拦截');
  const sendCtx = { floorId: 2, roles: [{ ...dnaRoleObj, patch: {} }] };
  beforeSendFn?.(sendCtx);
  assert.equal(sendCtx.roles[0].patch.outfit, undefined, '翻回第 2 楼重画不得用旧快照 patch.outfit 覆写新 DNA');
});

test('v6141-BUG04 · 仅女角主题皮肤不误伤未知性别男配，且识别「中年男性 / 男·25岁 / 美少女」', async t => {
  const { atlas, W, ctx, key } = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  atlas.buildIndex(pack(4));

  // 验证扩展后的 genderMaskOf（通过 resolveRoleGenderBit / outfitChoice 行为验证）
  const st = await W.loadChatStore(key);
  st.globalHangerMode = 'theme:bunny';
  st.globalWardrobeGender = '仅女角';
  st.roles['格鲁姆'] = W.createRole({ lastSeenFloor: 1 }); // 无任何性别线索的新男配
  st.roles['铁匠大叔'] = W.createRole({ genderHint: '中年男性', lastSeenFloor: 1 });
  st.roles['青年骑士'] = W.createRole({ genderHint: '男·25岁', lastSeenFloor: 1 });
  st.roles['美少女'] = W.createRole({ genderHint: '美少女·17岁', lastSeenFloor: 1 });
  await W.saveChatStore(st);

  assert.equal(W.outfitChoice(st.roles['格鲁姆'], false, null, 'theme:bunny', '仅女角', 0).hangerKey, 'base', '仅女角下未知性别男配绝不能被套兔女郎');
  assert.equal(W.outfitChoice(st.roles['铁匠大叔'], false, null, 'theme:bunny', '仅女角', 0).genderBit, 2, '中年男性应识别为男(2)');
  assert.equal(W.outfitChoice(st.roles['青年骑士'], false, null, 'theme:bunny', '仅女角', 0).genderBit, 2, '男·25岁应识别为男(2)');
  assert.equal(W.outfitChoice(st.roles['美少女'], false, null, 'theme:bunny', '仅女角', 0).hangerKey, 'theme:bunny', '美少女·17岁应识别为女(1)并正常命中');

  // 切男女全员后未知性别才放行
  assert.equal(W.outfitChoice(st.roles['格鲁姆'], false, null, 'theme:bunny', '男女全员', 0).hangerKey, 'theme:bunny', '切男女全员后才对未知性别放行');

  // 验证 @save 写入门禁：仅女角下未知性别男配不得写入 theme:bunny
  ctx.chat = [{ mes: '{格鲁姆}：「这把剑明天来取。」', is_user: false }];
  await W.parseAndApplyWardrobeSave(saveXml('@save|格鲁姆|theme:bunny|black bunny suit; fishnet tights; bunny ears'), key, null, null, null, { floorId: 0, enforceActiveBaseMode: true });
  const stAfter = await W.loadChatStore(key);
  assert.equal(stAfter.roles['格鲁姆'].hangers?.['theme:bunny'], undefined, '仅女角下 enforceActiveBaseMode 必须拦截未知性别写入 theme:bunny');
});

test('v6141-BUG05/06/07 · 跨角色旧楼补画放行、西幻简称转圆点全名迁移与去重、构建脚本 Node 18 兼容', async t => {
  const { atlas, W, ctx, key } = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  atlas.buildIndex(pack(6));
  ctx.chat = [
    { mes: '第0楼', is_user: false },
    { mes: '第1楼', is_user: true },
    { mes: '第2楼 {艾莉希雅} 穿浴衣', is_user: false },
    { mes: '第3楼', is_user: true },
    { mes: '第4楼 {鲍勃} 单独出场', is_user: false },
  ];

  // BUG 05：第 4 楼只画过鲍勃，翻回第 2 楼补画艾莉希雅新衣不得被鲍勃快照误拦
  const st = await W.loadChatStore(key);
  st.roles['艾莉希雅'] = W.createRole({
    genderHint: 'female',
    hangers: { base: { upper: 'white blouse', lower: 'blue skirt', details: '' } },
    autoFloors: { base: 0 },
  });
  st.roles['鲍勃'] = W.createRole({ genderHint: 'male' });
  st.floorSnapshots['4'] = {
    floorId: 4,
    frame: { id: 4 },
    activeDnaForms: {},
    roles: { '鲍勃': { formName: '', activeHangerKey: 'base', intentRev: 0, outfits: { base: { upper: 'armor', lower: 'greaves', details: '' } } } },
  };
  await W.saveChatStore(st);

  await W.parseAndApplyWardrobeSave(saveXml('@save|艾莉希雅|base|floral summer yukata; obi sash; wooden geta'), key, null, null, null, { floorId: 2 });
  const st2 = await W.loadChatStore(key);
  assert.equal(st2.roles['艾莉希雅'].hangers.base.upper, 'floral summer yukata', '后续楼只有无关角色鲍勃时，第 2 楼艾莉希雅换装必须正常落主库');

  // BUG 06：简称先出场手绑脸 -> DNA 手动生成西幻圆点全名 -> 快挑栏无双卡、手动脸保留、旧错 base 清空
  st2.roles['安娜斯塔西娅'] = W.createRole({
    castingPrimaryCid: 'cid_1',
    skinSource: 'manual',
    castStatus: 'bound',
    identityMode: 'oc',
    lastSeenFloor: 2,
    hangers: {
      base: { upper: 'wrong guessed shirt', lower: 'wrong skirt', details: '', source: 'local_no_dna' },
      'theme:swimsuit': { upper: 'white frill bikini', lower: 'sarong', details: '' },
    },
  });
  await W.saveChatStore(st2);

  const westernFull = {
    baseName: '安娜斯塔西娅',
    formName: '佛罗伦丝·索伦蒂斯',
    fullKey: '安娜斯塔西娅·佛罗伦丝·索伦蒂斯[当前]',
    isCurrent: true,
    isSealed: false,
    fields: {
      '姓名': '安娜斯塔西娅·佛罗伦丝·索伦蒂斯[当前]',
      '性别/年龄': '女',
      '上半身服装': 'ivory noble gown',
      '下半身服装': 'lace petticoat',
      '衣服小细节': 'sapphire brooch',
    },
    parts: { outfit: { upper: 'ivory noble gown', lower: 'lace petticoat' } },
  };
  globalThis.Chatu8DNA = {
    apiVersion: 2, enabled: true, sendEnabled: true,
    getStatus: () => ({ apiVersion: 2, enabled: true, sendEnabled: true }),
    listRoles: () => [westernFull],
    getRole: (n, form) => (n === '安娜斯塔西娅' || n === '安娜斯塔西娅·佛罗伦丝·索伦蒂斯' || form === '佛罗伦丝·索伦蒂斯' ? westernFull : null),
    registerBeforeSend() {}, unregisterBeforeSend() {}, registerOnChange() {}, unregisterOnChange() {},
  };
  t.after(() => { delete globalThis.Chatu8DNA; });

  await W.onExternalDnaChanged({ reason: 'record', baseName: '安娜斯塔西娅', fullKey: westernFull.fullKey });
  const st3 = await W.loadChatStore(key);
  const migrated = st3.roles['安娜斯塔西娅·佛罗伦丝·索伦蒂斯'];
  assert.ok(migrated, '唯一非封印西幻圆点全名应继承简称角色的资产');
  assert.equal(migrated.castingPrimaryCid, 'cid_1', '手动借脸必须完整迁移');
  assert.equal(migrated.skinSource, 'manual', '手动借脸来源必须保留');
  assert.equal(migrated.hangers?.base, undefined, '旧错未锁 base 必须剔除，不污染权威 DNA');
  assert.equal(migrated.hangers?.['theme:swimsuit']?.upper, 'white frill bikini', '非 base 改造衣架必须保留');
  const quickNames = W.chatSummary().quickRoles.map(r => r.name);
  assert.ok(!quickNames.includes('安娜斯塔西娅'), '快挑栏不得残留退役纯简称幽灵卡');
  assert.ok(quickNames.includes('安娜斯塔西娅·佛罗伦丝·索伦蒂斯'), '快挑栏应展示西幻圆点全名卡');

  // BUG 07：scripts/build.mjs 第 100 行使用 --input-type=module
  const buildSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'build.mjs'), 'utf8');
  assert.ok(!/execFileSync\(process\.execPath,\s*\['--check',\s*nativeJsPath\]/.test(buildSrc), 'build.mjs 不应直接用 --check 检查 ESM 扩展文件');
});
