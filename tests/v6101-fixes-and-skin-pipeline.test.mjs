import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fixture, pack, body, hit, saveXml } from './helpers/v690-wardrobe.mjs';
import { mounted } from './helpers/v690-director.mjs';

const PRESET22_PATH = 'E:\\Antigravity\\downloads\\pri双核全体验22.json';
const loadPreset22 = () => fs.existsSync(PRESET22_PATH)
  ? JSON.parse(fs.readFileSync(PRESET22_PATH, 'utf8'))['pri双核全体验22']
  : null;

function installMockDna(t, ctx, initial = {}) {
  const entries = structuredClone(initial);
  ctx.extensionSettings['st-chatu8-dna'] = {
    enabled: true, sendEnabled: true, followMode: 'chat',
    records: { 'actor.png::A': { entries } },
  };
  const hooks = new Map();
  const getRole = (name) => {
    const clean = String(name || '').replace(/\[(当前|非当前|永久封印)\]$/g, '').trim();
    for (const [k, v] of Object.entries(entries)) {
      const base = k.replace(/\[(当前|非当前|永久封印)\]$/g, '').split('·')[0].trim();
      if (k === name || base === clean) {
        const rawHead = String(v['头部DNA'] || '');
        const slots = {};
        for (const [, sk, sv] of rawHead.matchAll(/([^;；{}\n]+)\{([^{}]*)\}/g)) slots[sk.trim()] = sv.trim();
        return {
          baseName: base, formName: k.includes('·') ? k.split('·')[1].replace(/\[.*\]$/, '') : '', fullKey: k,
          fields: v,
          parts: {
            head: { hairColor: slots['发色'] || '', hairStyle: slots['主发型'] || '', eyes: slots['瞳色'] || '', slots },
            outfit: { upper: v['上半身服装'] || '', lower: v['下半身服装'] || '' },
            roleProps: v['角色道具'] || '',
          },
        };
      }
    }
    return null;
  };
  const api = {
    apiVersion: 1,
    listRoles: () => Object.keys(entries).map(k => getRole(k)).filter(Boolean),
    getRole,
    registerBeforeSend: (id, fn) => { hooks.set(id, fn); },
    unregisterBeforeSend: (id) => { hooks.delete(id); },
    patchRoleParts: (name, patch) => {
      const cur = entries[name] || (entries[name] = { '姓名': name });
      if (patch.outfit?.upper !== undefined) cur['上半身服装'] = patch.outfit.upper;
      if (patch.outfit?.lower !== undefined) cur['下半身服装'] = patch.outfit.lower;
      if (patch.outfitDetails !== undefined) cur['衣服小细节'] = patch.outfitDetails;
      return { ok: true };
    },
    patchScene: () => ({ ok: true }),
    runBeforeSend(sendEntries, floorId = 1) {
      const ctxObj = { floorId, scene: { env: '', bgProps: '', isLocked: false }, entries: sendEntries };
      for (const fn of hooks.values()) fn(ctxObj);
      return ctxObj;
    },
    entries,
    hooks,
  };
  globalThis.Chatu8DNA = api;
  t.after(() => { delete globalThis.Chatu8DNA; });
  return api;
}

// 1. 全局 19 款皮肤打通测试 (#1)
test('v6101-1. 全局 19 款皮肤打通：点选 theme:bunny 后 runSync 绝不被预设默认「原装」覆盖，男女各发专属配方', async t => {
  const { atlas, W, ctx, key, writes } = fixture(t);
  atlas.buildIndex(pack(6));
  const preset = loadPreset22();
  if (preset) {
    ctx.extensionSettings['st-chatu8'] = {
      current_llm_request_type_profile: '默认',
      llm_request_type_configs: { image_gen: { context_profile: 'pri双核全体验22' } },
      test_context_profiles: { 'pri双核全体验22': preset },
      current_test_context_profile: 'pri双核全体验22',
    };
  }
  ctx.chat = [
    { name: '女主', is_user: false, mes: '{林月}(紫发少女)「走吧」{陆沉}(黑发男子)「好」' },
  ];
  const st = await W.loadChatStore(key);
  st.globalHangerMode = 'theme:bunny';
  st.globalWardrobeGender = '男女全员';
  st.roles.林月 = W.createRole({ genderHint: '女' });
  st.roles.陆沉 = W.createRole({ genderHint: '男' });
  await W.saveChatStore(st);

  await atlas.runSync(true);
  const relay = writes.at(-1)?.find(e => /剧组造型与衣柜锁定令/.test(e.content || ''))?.content || '';
  assert.match(relay, /林月：[^\n]*@need_wardrobe_save=theme:bunny/, '女角应下发 theme:bunny 制衣待办');
  assert.match(relay, /林月：[^\n]*兔女郎/, '女角应收到女款兔女郎配方');
  assert.match(relay, /陆沉：[^\n]*@need_wardrobe_save=theme:bunny/, '男角应下发 theme:bunny 制衣待办');
  assert.match(relay, /陆沉：[^\n]*绅士兔耳发箍/, '男角应收到男款兔侍应马甲配方');
  assert.doesNotMatch(relay.match(/陆沉：[^\n]*/)?.[0] || '', /丝袜|连体礼服/, '男角物理零女裙丝袜词');

  // 切为「仅女角」时男角陆沉应保持原装，绝不下发 theme:bunny
  st.globalWardrobeGender = '仅女角';
  await W.saveChatStore(st);
  await atlas.runSync(true);
  const femaleOnlyRelay = writes.at(-1)?.find(e => /剧组造型与衣柜锁定令/.test(e.content || ''))?.content || '';
  assert.match(femaleOnlyRelay, /林月：[^\n]*@need_wardrobe_save=theme:bunny/);
  assert.doesNotMatch(femaleOnlyRelay.match(/陆沉：[^\n]*/)?.[0] || '', /theme:bunny|兔侍应/);
});

// 2. 预设页与衣柜抽屉双向同步测试 (#2)
test('v6101-2. 预设页与衣柜抽屉双向同步：衣柜选兔女郎预设页高亮显示，预设页切「正常穿」清空 store.globalHangerMode 且 DNA 不再注入兔女郎', async t => {
  const m = await mounted(t, 22);
  const { atlas, ctx, pane } = m;
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();
  const dnaApi = installMockDna(t, ctx, {
    林月: { '姓名': '林月', '性别/年龄': '女/18', '头部DNA': '发色{pink hair}', '上半身服装': 'white shirt', '下半身服装': 'blue skirt' },
  });

  // 衣柜选全局 theme:bunny 并挂入已收集的兔女郎衣架
  const st = await W.loadChatStore(key);
  st.globalHangerMode = 'theme:bunny';
  st.roles.林月 = W.createRole({
    genderHint: '女',
    hangers: { 'theme:bunny': { upper: 'velvet bunny corset', lower: 'fishnets', details: 'bunny ears', dirty: false } },
  });
  await W.saveChatStore(st);

  // 预设页刷新后状态摘要应如实显示「🐰 兔女郎/兔侍应」，绝非「按剧情正常穿」
  m.click('refresh');
  const stateTxt = m.label('state_wardrobeMode') || '';
  assert.match(stateTxt, /兔女郎/, '预设页状态摘要应显示当前激活的兔女郎皮肤');
  assert.ok(m.byId('fg_dir_global_hanger_row2')?.innerHTML.includes('兔女郎'));

  // 预设页点击「👗 按剧情正常穿」
  m.click('wardrobeMode', '原装');
  await new Promise(r => setTimeout(r, 40));

  const after = await W.loadChatStore(key);
  assert.equal(after.globalHangerMode, '', '预设页切回原装后须清空 store.globalHangerMode');
  const sendCtx = dnaApi.runBeforeSend([structuredClone(dnaApi.getRole('林月'))], 2);
  assert.equal(sendCtx.entries[0].patch?.outfit?.upper, undefined, '切回正常穿后 Chatu8DNA 不再注入旧兔女郎衣服');
});

// 3. 预设页二排皮肤抽屉与全局一键重做测试 (#3 & #4)
test('v6101-3. 预设页二排皮肤抽屉、随机盲盒、自定义主题与全局一键重做闭环', async t => {
  const m = await mounted(t, 22);
  const { atlas } = m;
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();

  const st = await W.loadChatStore(key);
  st.roles.林月 = W.createRole({ genderHint: '女', hangers: { 'theme:custom:温泉浴巾': { upper: 'towel', lower: 'bare legs', details: 'steam', dirty: false } } });
  await W.saveChatStore(st);
  m.click('refresh');

  // 在预设页展开 20 款皮肤面板
  m.click('dir-wd-toggle-themes');
  const row2Html = m.byId('fg_dir_global_hanger_row2')?.innerHTML || '';
  assert.equal((row2Html.match(/class="fg-wd-theme-grp"/g) || []).length, 5);
  assert.equal((row2Html.match(/data-dir-action="dir-wd-theme"/g) || []).length, 20);

  // 输入自定义主题「温泉浴巾」并点「定做此主题」
  const inp = m.byId('fg_dir_custom_theme_inp');
  inp.value = '温泉浴巾';
  m.click('dir-wd-custom');
  await new Promise(r => setTimeout(r, 40));
  assert.equal((await W.loadChatStore(key)).globalHangerMode, 'theme:custom:温泉浴巾');

  // 点全局「🔄 重做当前衣架」
  m.click('dir-wd-redraw');
  await new Promise(r => setTimeout(r, 40));
  assert.equal((await W.loadChatStore(key)).roles.林月.hangers['theme:custom:温泉浴巾'].dirty, true, '全局重做应把出场适用角色当前衣架标为 dirty');

  // 点「🎲 随机抽皮肤」
  m.click('dir-wd-random');
  await new Promise(r => setTimeout(r, 40));
  assert.match((await W.loadChatStore(key)).globalHangerMode, /^theme:/);
});

// 4 & 5. DNA 激活态 🛡️锁原装免改 + 单人走光持续生效 (#5)
test('v6101-4 & 5. DNA 激活态保留 🛡️锁原装保护与单人走光后续楼层持续档位标记', async t => {
  const { atlas, W, ctx, key } = fixture(t);
  const p = pack(6);
  atlas.buildIndex(p);
  installMockDna(t, ctx, {
    本尊甲: { '姓名': '本尊甲', '性别/年龄': '女/18', '同人标签': 'actor_0, work_0', '头部DNA': '发色{purple hair}', '上半身服装': 'white dress', '下半身服装': 'heels' },
    林月: { '姓名': '林月', '性别/年龄': '女/18', '同人标签': '无', '头部DNA': '发色{pink hair}', '上半身服装': 'white shirt', '下半身服装': 'navy skirt' },
  });
  W.updateConfig({ wardrobeProtectCanonOutfit: true });

  // #4 全局色气暴改下 DNA 同人本尊必须输出 🛡️锁原装
  const st = await W.loadChatStore(key);
  st.roles.本尊甲 = W.createRole({ identityMode: 'fanwork', castStatus: 'canon', boundCanonCid: p.records[0][8] });
  st.roles.林月 = W.createRole({ genderHint: '女', outfitOverride: 'direct_peek' });
  await W.saveChatStore(st);

  const p1 = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{本尊甲}「你好」', globalWardrobeMode: '色气暴改', globalWardrobeGender: '仅女角' });
  assert.match(p1.entryText, /本尊甲：[^\n]*🛡️锁原装/, 'DNA 激活态下受保护本尊必须继续输出 🛡️锁原装');

  // #5 全局原装 + 林月单人开 direct_peek：第 1 轮回传锁定衣架后，第 2 轮依然持续输出 [💋档2·真空直球走光]
  await W.parseAndApplyWardrobeSave(saveXml('@save|林月|erotic|open cropped shirt; micro skirt; garter'), key);
  const p2 = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{林月}「下一幕」', globalWardrobeMode: '原装', globalWardrobeGender: '仅女角' });
  assert.match(p2.entryText, /林月：[^\n]*\[💋档2·真空直球走光\]/, 'DNA 激活态下锁好衣架后的第 2 轮仍须持续输出走光档位标记');
});

// 6. 新女角首秀走光防污染 base (#6)
test('v6101-6. 新女角首秀走光防污染 base：默认仅女角+内衣走光下仅回传 @save(lingerie_peek) 准确入 lingerie_peek 且绝不污染 base/DNA', async t => {
  const { atlas, W, ctx, key } = fixture(t);
  atlas.buildIndex(pack(4));
  const dnaApi = installMockDna(t, ctx, {});
  const st = await W.loadChatStore(key);
  st.globalHangerMode = 'lingerie_peek';
  st.globalWardrobeGender = '仅女角';
  await W.saveChatStore(st);

  // 未入库新女角林晚仅回传 lingerie_peek（甚至在 @look 之前且 upperBody 无 1girl 字样）
  await W.parseAndApplyWardrobeSave(saveXml([
    '@save|林晚|lingerie_peek|cropped top; micro skirt; lace straps',
    '@look|林晚|black hair; long hair; dark eyes; none; none; slender curvy, fair skin; long legs',
  ].join('\n')), key, null, null, null, { id: 'req_debut', data: {} });

  const after = await W.loadChatStore(key);
  assert.equal(after.roles.林晚.hangers.lingerie_peek?.upper, 'cropped top', '应准确存入 lingerie_peek 衣架');
  assert.equal(after.roles.林晚.hangers.base, undefined, '绝不可把 lingerie_peek 改名覆写进 base');
  assert.notEqual(dnaApi.entries.林晚?.['上半身服装'], 'cropped top', '绝不可污染 DNA 日常服装槽');
});

// 7. 预设页开关直显与文案核对 (#3, #7, #8)
test('v6101-7. 预设页开关直显、旧文案彻底清零与双核 22 内衣走光完整 4 段专规核验', async t => {
  const m = await mounted(t, 22);
  const html = m.pane.innerHTML;
  assert.ok(html.includes('新角色自动建档与记原装'), '预设页须直显「新角色自动建档与记原装」开关');
  assert.ok(html.includes('原作角色服装保护'), '预设页须直显「原作角色服装保护」开关');
  assert.ok(!html.includes('两档走光改造'), '预设页不得残留「两档走光改造」旧文案');

  const helpTexts = m.atlas.DirectorHelp.HELP_CATALOG.map(h => [h.title, h.effect, ...(h.mech || []), h.tip].join(' ')).join('\n');
  assert.ok(!helpTexts.includes('全局穿衣（四档）'), '帮助目录不得残留「全局穿衣（四档）」');
  assert.ok(!helpTexts.includes('两档走光改造'), '帮助目录不得残留「两档走光改造」');

  const rule = m.atlas.DirectorDualCore.buildWardrobeGlobalVars('内衣走光', '仅女角')['服装演出全局专规'];
  assert.match(rule, /slight high angle.*slight low angle.*wind lift/, '内衣走光专规须含摄影机自然纵深抓拍机位');
  assert.match(rule, /sfw, rating:sensitive/, 'v6.12.0 起内衣走光专规采用 sfw, rating:sensitive 防情趣爆衣');
  assert.match(rule, /camisole, undershorts, safety shorts, bike shorts/, '内衣走光专规须含防糊假抹胸安全裤 UC');
  assert.match(rule, /@save\|角色名\|base\|/, '内衣走光专规须含新衣同步双存干净 base');
});

// 8. DNA 激活态套皮双通道必达 + 老格式非花括号头部DNA清理 (#9)
test('v6101-8. DNA 激活态套皮双通道必达：世界书保留 [🎭皮套已锁定] 授权令，且老格式纯文本头部DNA清空不残留旧发瞳', async t => {
  const { atlas, W, ctx, key } = fixture(t);
  const p = pack(6);
  atlas.buildIndex(p);
  const dnaApi = installMockDna(t, ctx, {
    白璃: { '姓名': '白璃', '性别/年龄': '女/18', '同人标签': '无', '头部DNA': 'silver hair, long hair, golden eyes', '上半身服装': 'white shirt', '下半身服装': 'navy skirt' },
  });
  await W.bindRoleSkin('白璃', { primaryCid: p.records[1][8], identityMode: 'oc', keepOcHairColor: false, keepOcEyes: false }, key);

  const relay = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{白璃}「出发」' });
  assert.doesNotMatch(relay.entryText, /\[🎭皮套已锁定\]/, 'v6.14.3 FEAT 07：DNA 激活态皮套由 beforeSend 单源直发，世界书去重不重复输出');

  // 老格式非花括号头部DNA在 beforeSend 钩子中被彻底清理，并用所借同人原生发色/瞳色精准替换旧发瞳 (#22)，同时将完整 [🎭皮套已锁定] 指令句写入同人标签
  const sendEntry = structuredClone(dnaApi.getRole('白璃'));
  dnaApi.runBeforeSend([sendEntry], 2);
  assert.match(sendEntry.patch?.fanwork || '', /^\[🎭皮套已锁定\] actor_1, work_0, alternate costume/, 'beforeSend 必须向 DNA 同人标签直发完整 [🎭皮套已锁定] 授权指令句');
  assert.equal(sendEntry.fields['头部DNA'], '', '老格式非花括号头部DNA内存快照应清空避免残留旧发色瞳色');
  assert.equal(sendEntry.patch?.head?.slots?.['发色'], 'purple hair');
  assert.equal(sendEntry.patch?.head?.slots?.['瞳色'], 'blue eyes');
});

// 9. 开局第 1 楼 + 主角 {{user}} + 跨旧楼重画套皮必达 (#10)
test('v6101-9. 开局第 1 楼不丢开场白女主、第二人称 {{user}} 与跨旧楼重画手动绑脸角色均必达', async t => {
  const { atlas, W, ctx, key } = fixture(t);
  const p = pack(6);
  atlas.buildIndex(p);
  ctx.name1 = '主角君';
  ctx.chat = [
    { name: '林月', is_user: false, mes: '{林月}（紫发少女）微笑着向你挥手。' },
    { name: '主角君', is_user: true, mes: '你好，这里是哪？' },
  ];
  await W.bindRoleSkin('林月', { primaryCid: p.records[0][8], identityMode: 'oc' }, key);
  await W.bindRoleSkin('主角君', { primaryCid: p.records[1][8], identityMode: 'oc' }, key);
  await W.bindRoleSkin('旧楼配角', { primaryCid: p.records[2][8], identityMode: 'oc' }, key);

  // skipGreeting=true 且 lastId=1 时，wardrobeFloors 仍保留第 0 楼开场白
  const recent = await atlas.getRecentChatPayload(1, 'assistant', true, true);
  assert.ok(recent.wardrobeFloors.some(f => f.id === 0 && f.text.includes('林月')), '开局第 1 楼 wardrobeFloors 绝不丢第 0 楼开场白女主');

  const relay = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: recent.rawText, recentFloors: recent.wardrobeFloors });
  assert.match(relay.entryText, /林月：[^\n]*\[🎭皮套已锁定\]/, '开局第 1 楼女主套皮必达');
  assert.match(relay.entryText, /主角君：[^\n]*\[🎭皮套已锁定\]/, '第二人称主角 {{user}} 套皮必达');
  assert.match(relay.entryText, /手动绑脸角色备查[\s\S]*旧楼配角：\[🎭皮套已锁定\]/, '未在末 2 楼提名的手动绑脸角色进入备查分组，跨旧楼重画不掉线');
});

// 10. 钉选/DIY 角色切「只借脸型」不被 confirmed 劫持 (#11)
test('v6101-10. 钉选角色切「只借脸型」优先使用新 castingPrimaryCid，非同人档案点恢复自动判断不丢脸', async t => {
  const { atlas, W, key } = fixture(t);
  const p = pack(6);
  atlas.buildIndex(p);
  await W.bindRoleSkin('阿青', { primaryCid: p.records[2][8], identityMode: 'oc' }, key);
  const pinnedHit = { ...hit(0, '阿青'), pinned: true };

  const relay = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{阿青}「我换脸了」', greenlightHits: [pinnedHit] });
  assert.match(relay.entryText, /阿青：[^\n]*\[🎭皮套已锁定\] actor_2, work_0, alternate costume/, '钉选角色显式设为 oc 后须用新选 castingPrimaryCid 而非旧钉选');
  assert.doesNotMatch(relay.entryText, /阿青：[^\n]*真同人本尊/);
});

// 11. 选脸即点生图零竞态 + 跨刷新冷分片从 skinMetaSnap 还原完整套皮词 (#12 & #13)
test('v6101-11. ch-llm-image-gen-request 生图前拦截冲刷 + 补挂 DNA 钩子 + 跨刷新冷分片从 skinMetaSnap 还原剥离词', async t => {
  const { atlas, W, ctx, key, writes } = fixture(t);
  const p = pack(6);
  p.records[1][3] = '角色的tag是actor_1，作品名是work_0。\n角色的外貌tag是purple_hair, cat_ears, glasses, blue_eyes。\n原作的服装tag是kimono。\n角色性别：女。';
  atlas.buildIndex(p);
  atlas.installChatu8PreGenGate();
  ctx.chat = [{ name: '林月', is_user: false, mes: '{林月}「马上生图」' }];

  // 模拟图鉴先启动、DNA 后加载：此时安装 Chatu8DNA 尚未挂钩
  const dnaApi = installMockDna(t, ctx, {
    林月: { '姓名': '林月', '性别/年龄': '女/18', '物种': '人类', '外貌特征': '紫发蓝瞳，不戴眼镜，无兽耳', '头部DNA': '发色{purple hair}; 瞳色{blue eyes}' },
  });
  dnaApi.hooks.clear();

  // 刚选完脸（触发 80ms 防抖同步），10ms 内立即触发 ch-llm-image-gen-request
  await W.bindRoleSkin('林月', { primaryCid: p.records[1][8], identityMode: 'oc' }, key);
  const beforeWrites = writes.length;
  await ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'fast_gen' });
  assert.ok(dnaApi.hooks.has('fanwork-atlas'), 'ch-llm-image-gen-request 须第一时间确保 Chatu8DNA 钩子已挂载');
  assert.ok(writes.length > beforeWrites, '选脸后立即生图须先冲刷完世界书再放行请求');

  // 模拟刷新网页：清空冷分片 rec[3] 并清空内存缓存，验证 beforeSend 仍通过持久化的 skinMetaSnap 完整还原剥离词
  const st = await W.loadChatStore(key);
  assert.ok(st.roles.林月.skinMetaSnap?.tags?.includes('cat ears'), 'bindRoleSkin 须持久化轻量 skinMetaSnap');
  p.records[1][3] = '';
  atlas.buildIndex(p);
  await W.saveChatStore(st); // 顺手触发 skinPlanCache.clear()
  const sendEntry = structuredClone(dnaApi.getRole('林月'));
  dnaApi.runBeforeSend([sendEntry], 2);
  assert.match(sendEntry.patch?.fanwork || '', /actor_1, work_0, alternate costume/, '冷分片为空时仍须还原套皮基础词');
  assert.match(sendEntry.patch?.fanwork || '', /no eyewear/, '冷分片为空时仍须从 skinMetaSnap 还原眼镜剥离词');
});

// 12. 全员恢复跟随全局 + 全局随机抽皮肤智能解绑 (#14)
test('v6101-12. 全局随机抽皮肤自动解绑（保留单人手选豁免）+ 「🔗 全员恢复跟随全局」一键归位且零损保留衣架盒', async t => {
  const { atlas, W, key } = fixture(t);
  atlas.buildIndex(pack(4));

  const st = await W.loadChatStore(key);
  st.roles.林月 = W.createRole({
    genderHint: '女', outfitOverride: 'theme:bunny', overrideViaGlobalRandom: true,
    hangers: { 'theme:bunny': { upper: 'bunny top', lower: 'bunny bottom', details: 'ears', dirty: false } },
  });
  st.roles.陆沉 = W.createRole({
    genderHint: '男', outfitOverride: 'original', overrideViaGlobalRandom: false,
    hangers: { base: { upper: 'suit', lower: 'pants', details: 'tie', dirty: false } },
  });
  st.roles.历史配角 = W.createRole({
    genderHint: '女', outfitOverride: 'theme:maid', overrideViaGlobalRandom: false,
    hangers: { 'theme:maid': { upper: 'maid top', lower: 'maid skirt', details: 'apron', dirty: false } },
  });
  await W.saveChatStore(st);
  assert.equal(W.chatSummary().totalOverrides, 3, 'chatSummary 须统计含历史角色在内的全部单独穿衣人数');

  // 切换全局为「内衣走光」：林月（全局随机写入）自动解绑回 follow，陆沉与历史配角（手选独立豁免）保留不变
  await W.syncChatGlobalFromPreset({ wardrobeMode: '内衣走光' }, key);
  let mid = await W.loadChatStore(key);
  assert.equal(mid.globalHangerMode, 'lingerie_peek');
  assert.equal(mid.roles.林月.outfitOverride, 'follow', '全局随机写入的角色切新全局模式时自动解绑回 follow');
  assert.equal(mid.roles.陆沉.outfitOverride, 'original', '单人手选豁免的角色不受全局切换覆盖');
  assert.equal(mid.roles.历史配角.outfitOverride, 'theme:maid');

  // 点击「🔗 全员恢复跟随全局」：含历史配角在内全员归位 follow，且衣架盒 100% 无损保留
  const res = await W.resetAllOverridesToFollow(key);
  assert.equal(res.count, 2);
  const fin = await W.loadChatStore(key);
  assert.equal(fin.roles.林月.outfitOverride, 'follow');
  assert.equal(fin.roles.陆沉.outfitOverride, 'follow');
  assert.equal(fin.roles.历史配角.outfitOverride, 'follow');
  assert.equal(fin.roles.林月.hangers['theme:bunny'].upper, 'bunny top', '恢复跟随全局严禁删除已收集衣架盒');
  assert.equal(fin.roles.历史配角.hangers['theme:maid'].upper, 'maid top', '历史角色衣架盒同样 100% 保留');
  assert.equal(W.chatSummary().totalOverrides, 0);
});
