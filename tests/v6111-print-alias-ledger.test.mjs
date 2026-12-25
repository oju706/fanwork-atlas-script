import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mounted } from './helpers/v690-director.mjs';

test('v6111-1. #19 跨楼层补喂原衣底档参考与衣身印花涂鸦 1.1:: 焊死顺移', async t => {
  const { atlas } = await mounted(t, 24);
  const W = atlas.WardrobeCasting, D = atlas.DirectorDualCore, T = atlas.WardrobeThemes;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();

  // 第 1 楼：正常穿锁入带白色粉笔眼睛图案的原衣 base
  const save1 = '<wardrobe_save>\n@save|苏清寒|base|black oversized shirt with 1.1::white chalk-drawn eye graphic print:: on front; pleated dark skirt, black stockings; 1.1::white chalk-drawn eye graphic print:: on shirt front, silver hairpin\n</wardrobe_save>';
  const res1 = await W.parseAndApplyWardrobeSave(save1, key, null, null, null, { floorId: 1 });
  assert.equal(res1.applied, true);

  // 第 3 楼：正文不提衣服细节，切到 🎀 内衣走光 / 🔥 真空擦边 / 🐰 兔女郎，验证待定妆自动附带【📌原衣底档参考】
  for (const [mode, globalHanger] of [['内衣走光', 'lingerie_peek'], ['色气暴改', 'erotic'], ['', 'theme:bunny']]) {
    const st = await W.loadChatStore(key);
    st.globalHangerMode = globalHanger;
    await W.saveChatStore(st);
    const relay = await W.buildWardrobeRelayPayloadAsync({
      chatKey: key,
      scanText: '苏清寒轻轻推开木门，微微抬头望向窗外。',
      recentFloors: [{ id: 3, mes: '苏清寒轻轻推开木门，微微抬头望向窗外。' }],
      globalWardrobeMode: mode,
      globalWardrobeGender: '男女全员',
      targetFloorId: 3,
    });
    assert.ok(relay.entryText.includes('【📌原衣底档参考'), `${globalHanger} 应附带原衣底档参考`);
    assert.ok(relay.entryText.includes('white chalk-drawn eye graphic print'), `${globalHanger} 底档应保留白色粉笔眼睛印花`);
  }

  // 全局专规与主题配方均包含 1.1:: 印花保活顺移与禁洗纯色素布条款
  for (const m of ['内衣走光', '色气暴改', '直球走光', '泳装']) {
    const vars = D.buildWardrobeGlobalVars(m, '仅女角', 7);
    assert.ok(vars['服装演出全局专规'].includes('1.1::'), `${m} 全局专规应要求 1.1:: 焊死印花`);
    assert.ok(vars['服装演出全局专规'].includes('严禁洗成纯色素布'), `${m} 全局专规应禁止洗成纯色素布`);
  }
  const recipe = T.selectThemeRecipeByGender('theme:bunny', 1);
  assert.ok(recipe.includes('1.1::') && recipe.includes('禁洗成纯色素布'), '主题配方应包含印花顺移保活条款');
});

test('v6111-2. #20 回传防歪归并、@alias 与自动别称同步 DNA + 触发状态灯与一键改名迁移', async t => {
  const { atlas, doc } = await mounted(t, 24);
  const W = atlas.WardrobeCasting, B = atlas.WardrobeDnaBridge;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();

  // Mock window.Chatu8DNA v4.2.10 接口
  const dnaStore = new Map();
  globalThis.window.Chatu8DNA = {
    apiVersion: 1,
    isSendEnabled: () => true,
    registerBeforeSend: () => {},
    unregisterBeforeSend: () => {},
    listRoles: () => [...dnaStore.values()],
    getRole: name => dnaStore.get(name) || null,
    patchRoleParts: (baseName, patch, opts = {}) => {
      const cur = dnaStore.get(baseName) || (opts.createIfAbsent ? { baseName, formName: '', fields: { 姓名: baseName }, parts: { head: {}, body: {}, outfit: {} } } : null);
      if (!cur) return { ok: false };
      if (patch.alias !== undefined) cur.fields['别称'] = patch.alias;
      if (patch.outfit?.upper !== undefined) cur.fields['上半身服装'] = patch.outfit.upper;
      if (patch.outfit?.lower !== undefined) cur.fields['下半身服装'] = patch.outfit.lower;
      dnaStore.set(baseName, cur);
      return { ok: true };
    },
  };

  t.after(() => { delete globalThis.window.Chatu8DNA; });

  // 先下发苏清寒，模拟 AI 违规回传【苏清寒（师尊）】→ 必须归并回苏清寒，绝不新建幽灵角色
  const st0 = await W.loadChatStore(key);
  st0.activeRequestedNames = ['苏清寒'];
  st0.roles['苏清寒'] = W.createRole();
  await W.saveChatStore(st0);
  const snap = W.captureCandidateSnapshot(key, 5);
  assert.deepEqual(snap.requestedNames, ['苏清寒']);

  await W.parseAndApplyWardrobeSave(
    '<wardrobe_save>\n@save|【苏清寒（师尊）】|base|white hanfu robe; pleated skirt; jade hairpin\n</wardrobe_save>',
    key, null, null, snap, { floorId: 5 }
  );
  const st1 = await W.loadChatStore(key);
  assert.ok(st1.roles['苏清寒']?.hangers?.base?.upper.includes('white hanfu robe'), '应归并回苏清寒');
  assert.equal(st1.roles['苏清寒（师尊）'], undefined, '不得新建带括号幽灵角色');
  assert.equal(st1.roles['【苏清寒（师尊）】'], undefined, '不得新建带书名号幽灵角色');

  // 中圆点译名 + @alias 自动建档并同步写入 DNA 别称栏
  await W.parseAndApplyWardrobeSave([
    '<wardrobe_save>',
    '@look|阿尔托莉雅·潘德拉贡|blonde hair; bun with ahoge; green eyes; none; none; 1girl, slender; fair legs',
    '@save|阿尔托莉雅·潘德拉贡|base|blue dress with armor; boots; blue ribbon',
    '@look|林晚|black hair; ponytail; brown eyes; none; none; 1girl, petite; slender legs',
    '@alias|林晚|小晚、少女、老板',
    '@save|林晚|base|cream sweater; denim skirt; scarf',
    '</wardrobe_save>',
  ].join('\n'), key, null, null, null, { floorId: 6 });

  assert.equal(dnaStore.get('阿尔托莉雅·潘德拉贡')?.fields?.['别称'], '阿尔托莉雅', '中圆点译名应自动拆首节填入 DNA 别称');
  assert.equal(dnaStore.get('林晚')?.fields?.['别称'], '小晚', '@alias 应写入小晚并过滤泛称少女/老板');

  // 下一楼正文只写「小晚」也能 100% 触发林晚
  const st2 = await W.loadChatStore(key);
  const det = W.detectPresentAndNewRoles(st2, '小晚推门进来坐到窗边。', [{ id: 7, mes: '小晚推门进来坐到窗边。' }], [], null);
  assert.ok(det.presentNames.includes('林晚'), '仅出现别称「小晚」应触发林晚');

  // 一键改名迁移：把录歪角色的所有衣架完整迁到新名
  const st3 = await W.loadChatStore(key);
  st3.roles['苏清寒主任'] = W.createRole({ hangers: { base: { upper: 'white shirt', lower: 'black skirt', details: 'pin' } }, aliasText: '清寒' });
  await W.saveChatStore(st3);
  const ren = await W.renameRole('苏清寒主任', '苏清寒', key);
  assert.equal(ren.ok, true);
  assert.equal(ren.store.roles['苏清寒主任'], undefined);
  assert.ok(ren.store.roles['苏清寒'].aliasText.includes('清寒'), '合并改名后别称应保留');

  // UI 触发状态灯 + 一键把「清寒」加为触发别称
  const st4 = await W.loadChatStore(key);
  st4.roles['白明月'] = W.createRole();
  await W.saveChatStore(st4);
  await atlas.WardrobeUI.openCrewDrawer({ chatKey: key, scanText: '走廊里空无一人。', recentFloors: [{ id: 8, mes: '走廊里空无一人。' }] });
  const crewDlg = doc.getElementById('fg_wardrobe_crew_dlg');
  assert.ok(crewDlg.innerHTML.includes('本楼未提及该名字') || crewDlg.innerHTML.includes('未出场与历史档案'), '衣柜应正常渲染');
  assert.equal(B.deriveSafeAliases('阿尔托莉雅·潘德拉贡'), '阿尔托莉雅');
});

test('v6111-3. #21 零 Toast 静默变动账本、DNA _hist 差异对账与一键撤回衣服修改', async t => {
  const { atlas, doc } = await mounted(t, 24);
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();

  let toastCount = 0;
  const prevToastr = globalThis.window.toastr;
  globalThis.window.toastr = {
    info: () => { toastCount++; },
    success: () => { toastCount++; },
    warning: () => { toastCount++; },
    error: () => { toastCount++; },
  };
  t.after(() => { globalThis.window.toastr = prevToastr; });

  // 第 10 楼存首套衣服，第 11 楼改衣服，断言全程 0 Toast
  await W.parseAndApplyWardrobeSave('<wardrobe_save>\n@save|林晚|base|white shirt; blue skirt; ribbon\n</wardrobe_save>', key, null, null, null, { floorId: 10 });
  await W.parseAndApplyWardrobeSave('<wardrobe_save>\n@save|林晚|base|red hoodie; black jeans; silver chain\n</wardrobe_save>', key, null, null, null, { floorId: 11 });
  assert.equal(toastCount, 0, '后台 <wardrobe_save> 落盘严禁弹 Toast 气泡');

  const st1 = await W.loadChatStore(key);
  const outfitLog = st1.updateLog.find(x => x.category === 'outfit' && x.roleName === '林晚' && x.floor === 11);
  assert.ok(outfitLog, '应记录第 11 楼衣服变动');
  assert.ok(outfitLog.diffs.some(d => d.field === '上装' && d.before === 'white shirt' && d.after === 'red hoodie'), '应记录前后差异');

  // DNA 档案库自身 _hist 差异对账
  const dnaRecs = {
    '苏清寒': {
      姓名: '苏清寒',
      _updated: Date.now() + 1000,
      _floor: 12,
      上半身服装: 'silk coat',
      头部DNA: 'long ponytail',
      _hist: [{ 上半身服装: 'cotton shirt', 头部DNA: 'short bob' }],
    },
  };
  const synced = await W.syncDnaLedger(key, dnaRecs);
  const dnaLog = synced.updateLog.find(x => x.source === 'dna' && x.roleName === '苏清寒');
  assert.ok(dnaLog, '应自动识别 DNA _hist 字段变动');
  assert.ok(dnaLog.summary.includes('上半身服装') && dnaLog.summary.includes('头部DNA'));
  assert.equal(toastCount, 0, 'DNA 变动对账也不得弹 Toast 气泡');

  // 打开衣柜核验顶部固定变动账本入口
  await atlas.WardrobeUI.openCrewDrawer({ chatKey: key, scanText: '林晚微笑着坐下。', recentFloors: [{ id: 12, mes: '林晚微笑着坐下。' }] });
  const crewDlg = doc.getElementById('fg_wardrobe_crew_dlg');
  assert.ok(crewDlg.innerHTML.includes('档案与衣柜变动记录'), '衣柜顶部应显示变动记录栏');
  assert.ok(crewDlg.innerHTML.includes('未读'), '未展开前应显示静态未读角标');
  assert.equal(toastCount, 0, '打开衣柜对账全程零 Toast 弹窗');

  // 一键撤回第 11 楼衣服修改 → 还原为第 10 楼 white shirt
  const undone = await W.undoLedgerOutfit(outfitLog.id, key);
  assert.equal(undone.ok, true);
  assert.equal(undone.store.roles['林晚'].hangers.base.upper, 'white shirt');
  assert.equal(undone.store.updateLog.find(x => x.id === outfitLog.id).undone, true);
});

test('v6111-4. 真实 pri双核全体验24.json 预设完整校验（gen=24）', async t => {
  const realPath = 'C:/Users/18825/.gemini/antigravity/brain/b021d0e7-5504-48a1-999b-fb2b8180a6bb/.user_uploaded/media_1798174739015_6f107136.json';
  if (!fs.existsSync(realPath)) return t.skip('未找到本地 pri双核全体验24.json 附件');
  const raw = JSON.parse(fs.readFileSync(realPath, 'utf8'));
  const container = raw['pri双核全体验24'] || raw;
  const entries = container.entries || Object.values(raw).find(v => v?.entries?.length > 50)?.entries;
  assert.ok(Array.isArray(entries) && entries.length === 113, 'pri双核全体验24 应含 113 条目');
  const { atlas } = await mounted(t, 24);
  const D = atlas.DirectorDualCore, P = atlas.DirectorProfiles;
  const res = D.inspect(entries, null);
  assert.equal(res.error, undefined, 'inspect pri双核全体验24 不得报错: ' + res.error);
  assert.equal(res.state.gen, 24, '应精准识别 gen = 24');
  assert.equal(res.state.activeEntries, 46);
  assert.equal(res.state.repairs, 0);
  const prof = P.validate({ schemaVersion: 1, name: '双核24测试', adapter: 'dual-core', sourceGen: 24, payload: { mode: '单格_轮换', count: 7, wardrobeMode: '内衣走光' } });
  assert.equal(prof.sourceGen, 24);
});

test('v6113-5. 瞳色/发色/发型留原创 4 级兜底读取（parts为空时走头部DNA槽与衣柜手选）与防重复权重包裹', async t => {
  const { atlas } = await mounted(t, 24);
  const W = atlas.WardrobeCasting, S = atlas.WardrobeSnapshots, CM = atlas.CastingMatch;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();

  // 1) buildStandaloneLookPrompt 防重复包裹 1.2::1.2::
  const lpOut = S.buildStandaloneLookPrompt({
    keepOcEyes: true, keepOcHairColor: true, keepOcHairStyle: false,
    lookParts: { hairColor: '1.2::silver hair::', hairStyle: 'long hair', eyes: 'golden eyes', faceMarks: 'mole under eye', upperBody: '1girl', lowerBody: 'long legs' },
  }, true);
  assert.ok(lpOut.includes('1.2::silver hair::') && !lpOut.includes('1.2::1.2::'), '已带权重的发色不得重复包裹');
  assert.ok(lpOut.includes('1.2::golden eyes::'));

  // 2) DNA 正门桥：当 parts.head.eyes 为空，分别通过头部DNA槽与衣柜手选 eyeHint 兜底替换瞳色
  let hookedFn = null;
  globalThis.window.Chatu8DNA = {
    apiVersion: 1,
    isSendEnabled: () => true,
    registerBeforeSend: (_, fn) => { hookedFn = fn; },
    unregisterBeforeSend: () => {},
    listRoles: () => [],
    getRole: () => null,
    patchRoleParts: () => ({ ok: true }),
  };
  t.after(() => { delete globalThis.window.Chatu8DNA; });
  atlas.WardrobeDnaBridge.getDnaApi();
  assert.equal(typeof hookedFn, 'function');

  atlas.buildIndex({
    version: '2026.12.25-test',
    workMeta: { work_0: { cnLabel: '测试作', sub: '动画' } },
    records: [['参考角', 'ref_char', 'work_0', '角色的tag是ref_char，作品名是work_0。外貌tag是1girl, black_hair, red_eyes, long_hair。', '', '', 'ref_char', 'work_0', 'cid_ref', '', '', 900]],
  });
  const st = await W.loadChatStore(key);
  st.roles['角色A'] = W.createRole({ eyeHint: 1 << 19, hairHint: 1 << 5 });
  st.roles['角色B'] = W.createRole({});
  await W.saveChatStore(st);
  await W.bindRoleSkin('角色A', { primaryCid: 'cid_ref', identityMode: 'oc', keepOcEyes: true, keepOcHairColor: true }, key);
  await W.bindRoleSkin('角色B', { primaryCid: 'cid_ref', identityMode: 'oc', keepOcEyes: true }, key);

  const entryA = { baseName: '角色A', fullKey: '角色A', formName: '', parts: { head: {} }, fields: { '头部DNA': '' }, patch: {} };
  const entryB = { baseName: '角色B', fullKey: '角色B', formName: '', parts: { head: {} }, fields: { '头部DNA': '瞳色{emerald green eyes}; 发色{pink hair}' }, patch: {} };
  hookedFn({ floorId: 1, entries: [entryA, entryB] });

  assert.equal(entryA.patch.head.eyes, '1.2::gold eyes::', 'parts.head.eyes 为空时应兜底读取衣柜手选 eyeHint');
  assert.equal(entryA.patch.head.hairColor, '1.2::silver hair::', 'parts.head.hairColor 为空时应兜底读取衣柜手选 hairHint');
  assert.equal(entryB.patch.head.eyes, '1.2::emerald green eyes::', 'parts.head.eyes 为空时应兜底解析头部DNA里的瞳色槽');

  // 3) buildFacePlan 开启 keepOcHairColor 补正面发色且绝不进 uc
  const plan = CM.buildFacePlan({ keepOcHairColor: true, keepOcEyes: true }, { primaryHairBit: 1 << 5, eyeMask: 1 << 19 }, { cid: 'cid_ref', ctag: 'ref_char', wtag: 'work_0', primaryHairBit: 1 << 2, eyeMask: 1 << 16, tags: ['black hair', 'red eyes'] });
  assert.ok(plan.positive.includes('1.2::silver hair::') && plan.positive.includes('1.2::gold eyes::'));
  assert.doesNotMatch(plan.negative, /eyes|hair/);
});

test('v6114-6. 单格彩蛋载体遇多格漫画素材自动让路铁律（绿灯自动标分格小漫 + 专规让路）', async t => {
  const { atlas } = await mounted(t, 24);
  const D = atlas.DirectorDualCore;
  // 1) 未手动绑定载体的 4koma 漫画彩蛋，绿灯自动标为 🗯️ 分格小漫让路
  const comicEggOut = atlas.buildEggWorldbookContent({
    id: 'egg_4koma_01', title: '日常四格小剧场', tags: '4koma, comic, funny reaction', slot: 0,
  });
  assert.match(comicEggOut, /【推荐专属载体：🗯️ 分格小漫/);
  assert.match(comicEggOut, /UC 禁排斥 comic/);
  // 普通单幅彩蛋不误标
  const normalEggOut = atlas.buildEggWorldbookContent({
    id: 'egg_single_01', title: '午后红茶', tags: 'teacup, afternoon sunlight, smile', slot: 0,
  });
  assert.doesNotMatch(normalEggOut, /推荐专属载体/);
  // 2) 单格载体（如拍立得 / 番外推文）专规均包含【彩蛋主体让路铁律】
  for (const mode of ['拍立得', '番外推文', '双格手札']) {
    const vars = D.buildEggFrontendVars(mode, '开', 1);
    assert.match(vars['彩蛋形式与前端互动专规'], /【彩蛋主体让路铁律】/);
  }
});

test('v6115-7. 发型跟同人不强塞原发型/不排long hair + 档案库最终发送预览（替换前→最终发送）', async t => {
  const { atlas } = await mounted(t, 24);
  const CM = atlas.CastingMatch, B = atlas.WardrobeDnaBridge;
  const srcSkin = { cid: 'cid_yoshino', ctag: 'himekawa_yoshino', wtag: 'date_a_live', primaryHairBit: 1 << 6, eyeMask: 1 << 14, hairLength: 'long', tags: ['blue hair', 'blue eyes', 'long hair'] };
  const targetHints = { genderMask: 1, primaryHairBit: 1 << 6, eyeMask: 1 << 19, hairLength: 'short', hairStyle: CM.STYLE.double | CM.STYLE.bangs };

  // 1) 发型：显式选跟同人（keepOcHairStyle=false）→ 不强塞 short hair / double bun，且不排 long hair
  const pFollow = CM.buildFacePlan({ identityMode: 'oc', keepOcHairStyle: false, keepOcEyes: false }, targetHints, srcSkin);
  assert.doesNotMatch(pFollow.positive, /short hair|double bun|blunt bangs/);
  assert.doesNotMatch(pFollow.negative, /long hair/);

  // 2) 发型：默认留原创（keepOcHairStyle 默认 true）→ 保留原发型且永不排 long hair
  const pKeep = CM.buildFacePlan({ identityMode: 'oc', keepOcEyes: true }, targetHints, srcSkin);
  assert.match(pKeep.positive, /short hair/);
  assert.match(pKeep.positive, /1\.2::gold eyes::/);
  assert.doesNotMatch(pKeep.negative, /long hair/);

  // 3) buildEffectiveSendPreview 展示原档案（替换前）与最终发给 AI（替换后），零「已清空」黑话
  const prev = B.buildEffectiveSendPreview({
    roleName: '白璃',
    role: { castingPrimaryCid: 'cid_yoshino', keepOcEyes: false, keepOcHairStyle: false, keepOcHairColor: false, hangers: { base: { upper: 'white shirt', lower: 'blue skirt', details: 'ribbon' }, erotic: { upper: 'open shirt', lower: 'micro skirt', details: 'choker' } } },
    dnaRec: { '同人标签': '无', '头部DNA': '发色{silver hair}; 主发型{short hair, double bun}; 瞳色{golden eyes}; 脸型{oval face}', '上半身DNA': '1girl, slender', '上半身服装': 'white shirt', '下半身服装': 'blue skirt' },
    plan: pFollow,
    choice: { hangerKey: 'erotic' },
    actorLabel: '四糸乃',
    hints: targetHints,
    skin: srcSkin,
  });
  const eyeRow = prev.rows.find(r => r.label.includes('眼睛'));
  const hairRow = prev.rows.find(r => r.label.includes('发型'));
  const colorRow = prev.rows.find(r => r.label.includes('发色'));
  const clothRow = prev.rows.find(r => r.label.includes('服装'));
  assert.equal(eyeRow.before, 'golden eyes');
  assert.match(eyeRow.after, /blue eyes（使用「四糸乃」原本的蓝瞳替换）/);
  assert.match(hairRow.after, /使用「四糸乃」原本的发型（长发/);
  assert.match(colorRow.after, /blue hair（使用「四糸乃」原本的蓝发替换）/);
  assert.doesNotMatch(prev.copyText, /已清空|剥离/);
  assert.match(clothRow.before, /white shirt/);
  assert.match(clothRow.after, /open shirt/);
});

test('v6118-8. 上次生图与历史触发过的角色自动置顶排序（快挑与衣柜同步）', async t => {
  const { atlas } = await mounted(t, 24);
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();
  const st = await W.loadChatStore(key);
  st.roles['甲路人'] = W.createRole({ lastSeenFloor: 0, lastGenAt: 0 });
  st.roles['乙旧角'] = W.createRole({ lastSeenFloor: 3, lastGenAt: 100 });
  st.roles['丙刚画'] = W.createRole({ lastSeenFloor: 9, lastGenAt: 9000 });
  st.lastGenNames = ['丙刚画'];
  await W.saveChatStore(st);
  const sum = W.chatSummary();
  const order = sum.quickRoles.map(r => r.name);
  assert.equal(order[0], '丙刚画', '上次生图触发过的角色应排第一位');
  assert.ok(order.indexOf('乙旧角') > 0, '历史上触发过的角色应排在其次');
});

test('v6119-9. #22 借脸跟同人精准写入同人原生瞳色/发色替换原创 + 切留原创秒还原 + 旧档发型自动迁移', async t => {
  const { atlas } = await mounted(t, 24);
  const W = atlas.WardrobeCasting, S = atlas.WardrobeSnapshots, CM = atlas.CastingMatch;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();

  // 1) 同人原生精确瞳色/发色提取（含异色瞳与特殊瞳孔，排除 closed/narrow eyes 与 long hair）
  const exHetero = CM.extractActorEyeAndHairTags({
    tags: ['pink hair', 'long hair', 'closed eyes', 'narrow eyes', 'heterochromia', 'red eyes', 'blue eyes', 'star-shaped pupils'],
  });
  assert.equal(exHetero.actorEyes, 'heterochromia, red eyes, blue eyes, star-shaped pupils');
  assert.equal(exHetero.actorHairColor, 'pink hair');

  // 2) DNA 正门桥：原创角色 gold eyes 借脸绑定桃山未来(pink eyes, pink hair)，默认跟同人精准替换瞳色/发色，绝不写空
  let hookedFn = null;
  globalThis.window.Chatu8DNA = {
    apiVersion: 1,
    isSendEnabled: () => true,
    registerBeforeSend: (_, fn) => { hookedFn = fn; },
    unregisterBeforeSend: () => {},
    listRoles: () => [],
    getRole: () => null,
    patchRoleParts: () => ({ ok: true }),
  };
  t.after(() => { delete globalThis.window.Chatu8DNA; });
  atlas.WardrobeDnaBridge.getDnaApi();

  atlas.buildIndex({
    version: '2026.12.25-test',
    workMeta: { prichan: { cnLabel: '美妙频道', sub: '动画' } },
    records: [['桃山未来', 'momoyama_mirai', 'prichan', '角色的tag是momoyama_mirai，作品名是prichan。外貌tag是1girl, pink_hair, pink_eyes, long_hair。', '', '', 'momoyama_mirai', 'prichan', 'cid_mirai', '', '', 900]],
  });
  await W.bindRoleSkin('林晚', { primaryCid: 'cid_mirai', identityMode: 'oc', keepOcEyes: false, keepOcHairColor: false }, key);

  const dnaEntry = {
    baseName: '林晚', fullKey: '林晚', formName: '',
    parts: { head: { eyes: 'gold eyes', hairColor: 'black hair', hairStyle: 'double bun, short hair' } },
    fields: { '头部DNA': '发色{black hair}; 主发型{double bun, short hair}; 瞳色{gold eyes}' },
    patch: {},
  };
  hookedFn({ floorId: 1, entries: [dnaEntry] });
  assert.equal(dnaEntry.patch.head.eyes, 'pink eyes', '默认跟同人必须用桃山未来原生 pink eyes 替换原创金瞳');
  assert.equal(dnaEntry.patch.head.hairColor, 'pink hair', '默认跟同人必须用桃山未来原生 pink hair 替换原创黑发');

  // 无 DNA 模式 buildFacePlan 同样包含 pink eyes 且不含 gold eyes
  const planNoDna = CM.buildFacePlan(
    { identityMode: 'oc', keepOcEyes: false, keepOcHairColor: false },
    { genderMask: 1, eyeMask: 1 << 19, primaryHairBit: 1 << 2 },
    { cid: 'cid_mirai', ctag: 'momoyama_mirai', wtag: 'prichan', tags: ['pink hair', 'pink eyes', 'long hair'] },
  );
  assert.match(planNoDna.positive, /\bpink eyes\b/);
  assert.doesNotMatch(planNoDna.positive, /\bgold eyes\b/);

  // 3) 切回留原创秒还原 1.2::gold eyes::
  await W.bindRoleSkin('林晚', { primaryCid: 'cid_mirai', identityMode: 'oc', keepOcEyes: true }, key);
  const dnaEntry2 = { ...dnaEntry, patch: {} };
  hookedFn({ floorId: 2, entries: [dnaEntry2] });
  assert.equal(dnaEntry2.patch.head.eyes, '1.2::gold eyes::');

  // 4) 旧存档（v6.11.7 前已落盘 _v692Migrated: true, keepOcHairStyle: false, 无 keepOcTouched）自动迁移为留原创 true
  const legacyOld = S.migrateLegacyRole({ _v692Migrated: true, keepOcHairStyle: false, keepOcEyes: false, hangers: {} });
  assert.equal(legacyOld.keepOcHairStyle, true, '旧存档未手动切换过的发型应自动迁回留原创');
  assert.equal(legacyOld._v6119HairMigrated, true);
  // 玩家手动点击过跟同人（keepOcTouched: true）的老档严禁被覆盖
  const userTouched = S.migrateLegacyRole({ _v692Migrated: true, keepOcTouched: true, keepOcHairStyle: false, hangers: {} });
  assert.equal(userTouched.keepOcHairStyle, false, '玩家手动选过的跟同人不得被覆盖');
});
