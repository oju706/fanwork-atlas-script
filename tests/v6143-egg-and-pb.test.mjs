import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { fixture, pack } from './helpers/v690-wardrobe.mjs';
import { mounted } from './helpers/v690-director.mjs';

const require = createRequire(import.meta.url);
const { readPolaroidBackStyle, slimJsSafe } = require('../src/assembler.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeTestEggPack() {
  const manifest = {
    packId: 'test_pack_v6143',
    packName: '测试彩蛋包',
    paths: ['OC杂项/约会', '各种涩涩/决战', '各式服装/女仆装', '人外种族/反差萌'],
    shards: [{ shardIdx: 0, count: 6 }],
    countsByPath: { 'OC杂项/约会': 2, '各种涩涩/决战': 2, '各式服装/女仆装': 1, '人外种族/反差萌': 1 },
  };
  // row: [id, title, pathIdx, tags, authors, previewUrl, negative, targetCharCount]
  const rows = [
    ['egg_A', '樱花树下便当', 0, 'picnic under cherry blossoms, bento box', 'tester', '', '', 1],
    ['egg_B', '雨夜撑伞漫步', 0, 'sharing umbrella in rainy night', 'tester', '', '', 1],
    ['egg_C', '祭坛决战时刻', 1, 'dramatic boss fight at icy altar', 'tester', '', '', 1],
    ['egg_D', '天台剑影交锋', 1, 'rooftop duel, sparks flying', 'tester', '', '', 1],
    ['mod_outfit_1', '经典黑白女仆', 2, 'maid dress, white apron, frills', 'tester', '', '', 1],
    ['mod_persona_1', '傲娇脸红', 3, 'tsundere blushing expression', 'tester', '', '', 1],
  ];
  return { manifest, shards: { 0: rows } };
}

test('v6143-BUG01 · 2~5 张彩蛋模式下，手选指定/复用历史/屏蔽均不丢失手选槽并自动补齐', async t => {
  const { atlas } = fixture(t, { config: { autoSelectBook: false, enableSnsReplies: false } });
  const { manifest, shards } = makeTestEggPack();
  atlas.setEggMemoryPack(manifest, shards);
  const eCfg = atlas.getEggCfg();
  eCfg.enabled = true;
  eCfg.followPresetEggCount = false;
  eCfg.bundleCount = 3;
  eCfg.contentChance = 100;
  eCfg.outfitChance = 0;
  eCfg.personaChance = 0;
  eCfg.blockedEntryIds = [];
  eCfg.themeWeights = {};

  // 1. 手选词条 egg_A 固定在第 1 槽并锁定 -> 补齐至 3 槽，ensureActiveEggForSync 绝不顶掉 egg_A
  const pickedA = { id: 'egg_A', title: '樱花树下便当', pathName: '日常/约会', tags: 'picnic', authors: 'tester' };
  atlas.setEggLocked(true);
  await atlas.eggPadBundleToCount([pickedA], 3, '指定彩蛋补槽');
  assert.equal(atlas.eggGetActiveBundle().length, 3, '手选指定后应补齐至 3 条');
  assert.equal(atlas.eggGetActiveBundle()[0].id, 'egg_A', '第 1 槽必须是手选词条 egg_A');

  await atlas.ensureActiveEggForSync(false);
  const afterSync = atlas.eggGetActiveBundle();
  assert.equal(afterSync.length, 3);
  assert.equal(afterSync[0].id, 'egg_A', 'ensureActiveEggForSync(false) 严禁覆盖已锁定的手选第 1 槽');
  assert.equal(new Set(afterSync.map(x => x.id)).size, 3, '补齐的 3 槽不应重复');

  // 2. 屏蔽第 2 槽词条 B -> 第 1 槽 A 保留，第 2 槽被剔除并补齐为 3 条且不含 B
  const bannedId = afterSync[1].id;
  eCfg.blockedEntryIds = [bannedId];
  const kept = afterSync.filter(x => x.id !== bannedId);
  await atlas.eggPadBundleToCount(kept, 3, '屏蔽后补抽');
  const afterBan = atlas.eggGetActiveBundle();
  assert.equal(afterBan.length, 3);
  assert.equal(afterBan[0].id, 'egg_A', '屏蔽第 2 槽不得丢失第 1 槽 A');
  assert.ok(!afterBan.some(x => x.id === bannedId), '被屏蔽词条必须从当前 bundle 彻底移除');

  // 3. 记录发送历史时保存完整 bundleSnapshot
  atlas.eggRecordSendHistory(afterBan[0], 'payload_bundle_3', '测试写入', afterBan);
  const hist = atlas.getEggSendHistory();
  assert.equal(hist[0].bundleSnapshot.length, 3, '发送历史应完整保存多槽 bundleSnapshot');
});

test('v6143-BUG02 · 改主题权重/概率防抖重抽，且 50ms 内自动生图先冲刷最新彩蛋', async t => {
  const { atlas, ctx } = fixture(t, { config: { autoSelectBook: true, enableSnsReplies: false } });
  const { manifest, shards } = makeTestEggPack();
  atlas.setEggMemoryPack(manifest, shards);
  const eCfg = atlas.getEggCfg();
  eCfg.enabled = true;
  eCfg.followPresetEggCount = false;
  eCfg.bundleCount = 1;
  eCfg.contentChance = 100;
  eCfg.outfitChance = 100;
  eCfg.personaChance = 0;
  eCfg.useCodexOutfits = true;
  eCfg.useAtlasOutfits = false;
  eCfg.outfitCodexPct = 100;
  eCfg.blockedEntryIds = [];
  eCfg.themeWeights = {};
  atlas.setEggLocked(false);

  // 初始上膛一条带服装魔改的「OC杂项/约会」彩蛋
  const dailyTheme = atlas.eggResolveUnifiedTheme('test_pack_v6143', 'OC杂项/约会');
  const battleTheme = atlas.eggResolveUnifiedTheme('test_pack_v6143', '各种涩涩/决战');
  assert.notEqual(dailyTheme, battleTheme, '测试夹具两个路径应属于不同主题');
  atlas.setEggActiveBundle([{
    id: 'egg_A', title: '樱花树下便当', pathName: 'OC杂项/约会', tags: 'picnic', authors: 'tester',
    outfitMods: [{ id: 'mod_outfit_1', title: '经典黑白女仆', tags: 'maid dress' }],
  }]);

  // 关掉「日常/约会」主题权重（0）且关掉服装魔改概率（0%），触发防抖刷新
  eCfg.themeWeights[dailyTheme] = 0;
  eCfg.themeWeights[battleTheme] = 1;
  eCfg.outfitChance = 0;
  atlas.scheduleEggRefreshOnConfigChange('关闭日常主题与服装魔改', 500);
  assert.equal(atlas.hasPendingEggConfigRefresh(), true, '配置变更后应存在待冲刷脏标');

  // 50ms 内模拟自动生图事件 ch-llm-image-gen-request（即使主角色库 records.length === 0 也必须冲刷）
  ctx.chat = [{ mes: '开场白', is_user: false }, { mes: '新回复剧情', is_user: false }];
  let emitted = false;
  ctx.eventSource = {
    emit(ev, p) {
      if (ev === 'ch-llm-image-gen-request') emitted = true;
      return p;
    },
  };
  atlas.installChatu8PreGenGate();
  await ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'req_auto_egg', prompt: [{ role: 'user', content: '<待编译源文本>新回复剧情</待编译源文本>' }] });
  assert.equal(emitted, true);
  assert.equal(atlas.hasPendingEggConfigRefresh(), false, '生图前门禁必须先冲刷完待重抽彩蛋');
  const fresh = atlas.eggGetActiveBundle();
  assert.ok(fresh.length >= 1, '冲刷后应有新上膛彩蛋');
  assert.notEqual(atlas.eggResolveUnifiedTheme('test_pack_v6143', fresh[0].pathName), dailyTheme, '新上膛彩蛋绝不能属于已关闭主题');
  assert.equal((fresh[0].outfitMods || []).length, 0, '服装魔改设为 0% 后新彩蛋不应带旧服装魔改');
});

test('v6143-BUG03/04/05 · 导演台开启彩蛋兑现记忆载体、双开关预警与推文专场翻背面首次同步', async t => {
  // 加载真实 pri双核全体验31.json 验证 BUG 03 & BUG 05（支持环境变量与缺失自动跳过）
  const candidatePaths = [
    process.env.FG_PRESET31_PATH,
    path.resolve(ROOT, 'tests/fixtures/pri双核全体验31.json'),
    path.resolve(ROOT, '../pri双核全体验31.json'),
    'E:/Antigravity/downloads/pri双核全体验31.json',
  ].filter(Boolean);
  const p31Path = candidatePaths.find(p => fs.existsSync(p));
  if (!p31Path) {
    t.skip('未检测到本地 pri双核全体验31.json 预设文件（可通过 FG_PRESET31_PATH 指定），跳过真预设联调断言');
    return;
  }
  const raw31 = JSON.parse(fs.readFileSync(p31Path, 'utf8'));
  const preset31 = Object.values(raw31)[0];

  const { atlas, B, D, click, pane, settings } = await mounted(t, 27);
  // 替换为真实 31 版预设（出厂 彩蛋开关=关, 彩蛋互动形态=纯画作）
  settings.test_context_profiles['pri双核全体验31'] = structuredClone(preset31);
  settings.llm_request_type_configs.image_gen.context_profile = 'pri双核全体验31';

  // BUG 03a：本机 directorV23 记忆了 unified + 番外推文，此时预设彩蛋开关为关
  let v0 = B.capture();
  assert.equal(v0.gen, 31);
  if (v0.egg === '开') v0 = B.commit(v0, { kind: 'egg' }).view;
  assert.equal(v0.egg, '关');

  // 先在关闭状态下记忆载体为 番外推文（通过 v23）
  const rMem = B.commit(v0, { kind: 'v23', patch: { eggAssignMode: 'unified', eggUnifiedCarrier: '番外推文' }, forceEgg: false });
  assert.equal(rMem.ok, true);
  // 模拟导入出厂 31 预设（彩蛋仍为关、#00 仍是纯画作）后再点开启彩蛋
  const entries = settings.test_context_profiles['pri双核全体验31'].entries;
  entries[0].content = entries[0].content.replace(/\{@setvar::彩蛋互动形态::[^@]+@\}/, '{@setvar::彩蛋互动形态::纯画作@}');
  const vBeforeOn = B.capture();
  assert.equal(vBeforeOn.eggMode, '纯画作');
  const rOn = B.commit(vBeforeOn, { kind: 'egg', value: '开' });
  assert.equal(rOn.ok, true);
  assert.equal(rOn.view.egg, '开');
  assert.equal(rOn.view.eggMode, '番外推文', '开启彩蛋时必须将 directorV23 记忆载体落盘进 #00');
  assert.match(entries[0].content, /<sns_replies>/, '#00 彩蛋专规必须同步写入番外推文协议');

  // 随后切换全局文字开关两次，验证不会把 番外推文 打回 纯画作
  const rBub1 = B.commit(rOn.view, { kind: 'bubble' });
  const rBub2 = B.commit(rBub1.view, { kind: 'bubble' });
  assert.equal(rBub2.view.eggMode, '番外推文', '切换全局文字后不得覆盖已开启的记忆载体');

  // BUG 03b：pool_shuffle 同轮混抽开启彩蛋
  const rOff = B.commit(rBub2.view, { kind: 'egg' });
  const rPool = B.commit(rOff.view, { kind: 'v23', patch: { eggAssignMode: 'pool_shuffle', eggPoolCarriers: ['拍立得', '番外推文', '整页笔记'] } });
  const rCount2 = B.commit(rPool.view, { kind: 'eggCount', value: 2 });
  const rOn2 = B.commit(rCount2.view, { kind: 'egg' });
  assert.equal(rOn2.ok, true);
  assert.equal(rOn2.view.eggMode, '逐张独立载体', '同轮混抽模式下开启彩蛋应落盘逐张独立载体');

  // BUG 04：彩蛋库开 + 预设彩蛋关 -> 彩蛋页显示预警徽标与一键开启入口
  const rOff2 = B.commit(rOn2.view, { kind: 'egg' });
  assert.equal(rOff2.view.egg, '关');
  atlas.getEggCfg().enabled = true;
  const linkHtml = atlas.directorEggLinkHtml();
  assert.match(linkHtml, /egg-enable-preset/, '预设彩蛋关且图鉴彩蛋开时应提供一键开启预设彩蛋按钮');

  // BUG 05：单格_推文 专场下 buildSingleProtocolVars 不再漏写 通用画外互动挂件协议，且 refreshUniversalAttach 可自动刷入 #00
  const protoTweet = D.buildSingleProtocolVars(null, '开', '单格_推文', '双格手札', 31, null, { polaroidBackScope: 'all', polaroidBackFlavor: 'random', snsAttachmentScope: 'tweet' });
  assert.ok(protoTweet[D.UNIVERSAL_ATTACH_FIELD]?.includes('<polaroid_back>'), '单格_推文专场下 buildSingleProtocolVars 必须输出通用画外互动挂件协议');

  const rTweet = B.commit(rOff2.view, { kind: 'mode', value: '单格_推文' });
  const rScopeAll = B.commit(rTweet.view, { kind: 'v23', patch: { polaroidBackScope: 'all' } });
  assert.equal(rScopeAll.ok, true);
  // 模拟刚导入出厂态推文专场（#00 占位注释），验证 capture() 的 refreshUniversalAttach 自动补写成功
  entries[0].content = entries[0].content.replace(
    /\{@setvar::通用画外互动挂件协议::[\s\S]*?@\}/,
    `{@setvar::通用画外互动挂件协议::${D.UNIVERSAL_ATTACH_DEFAULT}@}`
  );
  B.capture();
  assert.match(entries[0].content, /<polaroid_back>/, '单格_推文专场首次 capture() 必须自动将翻背面协议同步入 #00');
});

test('v6143-FEAT07 · DNA 优先覆写同人标签完整皮套句，世界书去重且未出场与旧形态零发送', async t => {
  const { atlas, W, ctx, key } = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  const p = pack(6);
  p.records[1][3] = '角色的tag是actor_1，作品名是work_0。\n角色的外貌tag是purple_hair, long_hair, blue_eyes, cat_ears。\n原作的服装tag是kimono。\n角色性别：女。';
  atlas.buildIndex(p);
  ctx.chat = [{ mes: '开场白', is_user: false }, { mes: '{零三}站在窗边微风拂过。', is_user: false }];

  let beforeSendFn = null;
  const dnaMap = {
    '零三': {
      baseName: '零三', formName: '', fullKey: '零三', isCurrent: true, isSealed: false,
      fields: { '姓名': '零三', '性别/年龄': '女', '头部DNA': '发色{silver hair}; 主发型{long wavy hair}; 瞳色{green eyes}', '上半身服装': 'white shirt', '下半身服装': 'navy skirt' },
      parts: { head: { hairColor: 'silver hair', hairStyle: 'long wavy hair', eyes: 'green eyes' }, outfit: { upper: 'white shirt', lower: 'navy skirt' } },
    },
    '阿蕾拉': {
      baseName: '阿蕾拉', formName: '', fullKey: '阿蕾拉', isCurrent: true, isSealed: false,
      fields: { '姓名': '阿蕾拉', '性别/年龄': '女', '头部DNA': '发色{blonde hair}' },
      parts: { head: { hairColor: 'blonde hair' }, outfit: {} },
    },
    '莉普·樱桃粉双辫': {
      baseName: '莉普', formName: '樱桃粉双辫', fullKey: '莉普·樱桃粉双辫[当前]', isCurrent: true, isSealed: false,
      fields: { '姓名': '莉普·樱桃粉双辫[当前]', '性别/年龄': '女' },
      parts: { head: {}, outfit: {} },
    },
  };
  let sendEnabled = true;
  globalThis.Chatu8DNA = {
    apiVersion: 2, enabled: true, get sendEnabled() { return sendEnabled; },
    getStatus: () => ({ apiVersion: 2, enabled: true, sendEnabled }),
    listRoles: () => Object.values(dnaMap),
    getRole: (n, f) => dnaMap[f ? `${n}·${f}` : n] || dnaMap[n] || Object.values(dnaMap).find(x => x.baseName === n && (!f || x.formName === f)) || null,
    registerBeforeSend(_id, fn) { beforeSendFn = fn; }, unregisterBeforeSend() {},
    registerOnChange() {}, unregisterOnChange() {},
  };
  t.after(() => { delete globalThis.Chatu8DNA; });
  atlas.WardrobeDnaBridge.ensureHookRegistered?.(globalThis.Chatu8DNA);

  const st = await W.loadChatStore(key);
  st.globalHangerMode = 'lingerie_peek';
  st.globalWardrobeGender = '仅女角';
  st.activeDnaForms = { '莉普': '樱桃粉双辫' };
  st.roles['零三'] = W.createRole({
    castingPrimaryCid: 'cid_1', skinSource: 'manual', castStatus: 'bound', identityMode: 'oc',
    keepOcHairStyle: true, keepOcHairColor: false, keepOcEyes: false,
    hangers: { lingerie_peek: { upper: 'loose white blouse', lower: 'short navy skirt', details: 'lace trim' } },
  });
  st.roles['阿蕾拉'] = W.createRole({ castingPrimaryCid: 'cid_1', skinSource: 'manual', castStatus: 'bound', identityMode: 'oc' });
  st.roles['莉普·浅杏金短发'] = W.createRole({ castingPrimaryCid: 'cid_1', skinSource: 'manual', castStatus: 'bound', identityMode: 'oc' });
  await W.saveChatStore(st);

  // 1. DNA 开启发送：零三在 beforeSend 覆写完整 [🎭皮套已锁定] ...，世界书去重且未出场 阿蕾拉 与旧形态 莉普·浅杏金短发 0 发送
  const relayDna = await W.buildWardrobeRelayPayloadAsync({ scanText: '{零三}站在窗边微风拂过。', targetFloorId: 1 });
  assert.doesNotMatch(relayDna.entryText, /\[🎭皮套已锁定\]/, 'DNA 开启发送时世界书不得重复输出 [🎭皮套已锁定]');
  assert.doesNotMatch(relayDna.entryText, /阿蕾拉/, '已入 DNA 的未出场手动绑脸角色不得出现在世界书备查栏');
  assert.doesNotMatch(relayDna.entryText, /浅杏金短发/, '非当前淘汰旧形态绝不能出现在世界书备查栏');
  assert.match(relayDna.entryText, /零三[^\n]*\[🎀内衣走光\]/, '世界书仅保留极简演出短旗标');

  const sendCtx = { floorId: 1, entries: [{ ...dnaMap['零三'], patch: {} }] };
  beforeSendFn?.(sendCtx);
  assert.match(sendCtx.entries[0].patch.fanwork, /^\[🎭皮套已锁定\] actor_1, work_0, alternate costume/, 'beforeSend 必须将 DNA 同人标签覆写为纯净 [🎭皮套已锁定] 身份指令句');
  assert.doesNotMatch(sendCtx.entries[0].patch.fanwork, /保留原创:|long wavy hair|purple hair|blue eyes/i, 'v6.14.4 BUG01：DNA 同人标签严禁重复塞入已由 patch.head 接管的发色/瞳色/发型或保留原创');
  assert.equal(sendCtx.entries[0].patch.head?.hairStyle, 'long wavy hair', '原创发型应精准由 patch.head 承载');

  // 2. 关闭 DNA 发送：世界书自动恢复全量兜底（包含 零三 与未出场 阿蕾拉），但依然剔除非当前旧形态 莉普·浅杏金短发
  sendEnabled = false;
  const relayNoDna = await W.buildWardrobeRelayPayloadAsync({ scanText: '{零三}站在窗边微风拂过。', targetFloorId: 1 });
  assert.match(relayNoDna.entryText, /零三[^\n]*\[🎭皮套已锁定\]/, 'DNA 关闭时世界书必须恢复完整皮套兜底');
  assert.match(relayNoDna.entryText, /阿蕾拉[^\n]*\[🎭皮套已锁定\]/, 'DNA 关闭时未出场手动绑脸角色恢复世界书备查兜底');
  assert.doesNotMatch(relayNoDna.entryText, /浅杏金短发/, '即便关闭 DNA，非当前旧形态也不得陪跑');
});

test('v6143-BUG08/09 · 状语「轻声」防误抓与旧档自愈清理 + 原衣底档参考去重不混发瞳串', async t => {
  const { atlas, W, ctx, key } = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  atlas.buildIndex(pack(4));
  const text = '艾莉亚在意识空间内轻声提醒，轻声道：「小心脚下的陷阱！」';
  ctx.chat = [{ mes: text, is_user: false }];

  // BUG 08：先写入历史污染假角色「轻声」（带 hangers 与 floorSnapshots），验证打开扫描自动清净且不再误抓
  const st0 = await W.loadChatStore(key);
  st0.roles['轻声'] = W.createRole({ hangers: { base: { upper: 'bogus', lower: 'bogus', details: '' } } });
  st0.floorSnapshots['0'] = { floorId: 0, roles: { '轻声': { activeHangerKey: 'base', outfits: {} } } };
  await W.saveChatStore(st0);

  const det = W.detectPresentAndNewRoles(st0, text, [{ id: 0, mes: text }], [], {});
  assert.ok(!det.presentNames.includes('轻声'), '状语「轻声」绝不能被裸说话人正则误抓成角色');
  assert.equal(st0.roles['轻声'], undefined, '旧档中污染假角色「轻声」必须自动清净');
  assert.equal(st0.floorSnapshots['0'].roles['轻声'], undefined, '旧快照中的同名污染键必须同步清理');

  // BUG 09：同时含 上半身服装 与 上半身服装串（带中文提示头和发瞳词）时，原衣底档参考只取原始槽、不双倍复读
  const dnaRec = {
    '姓名': '欧赫蕾娅·潮铃', '性别/年龄': '女',
    '上半身服装': 'tailored dark purple kimono jacket',
    '下半身服装': 'ankle-length black trousers',
    '衣服小细节': 'silver hairpin',
    '上半身服装串': '这是生图的上半身服装提示词：rose pink hair, hazel eyes, tailored dark purple kimono jacket',
    '下半身服装串': '这是生图的下半身服装提示词：ankle-length black trousers',
  };
  st0.globalHangerMode = 'theme:jk';
  st0.globalWardrobeGender = '仅女角';
  st0.roles['欧赫蕾娅·潮铃'] = W.createRole({ genderHint: '女' });
  await W.saveChatStore(st0);
  globalThis.Chatu8DNA = {
    apiVersion: 2, enabled: true, sendEnabled: true,
    getStatus: () => ({ apiVersion: 2, enabled: true, sendEnabled: true }),
    listRoles: () => [{ baseName: '欧赫蕾娅', formName: '潮铃', fullKey: '欧赫蕾娅·潮铃[当前]', isCurrent: true, isSealed: false, fields: dnaRec, parts: { outfit: {} } }],
    getRole: () => ({ baseName: '欧赫蕾娅', formName: '潮铃', fullKey: '欧赫蕾娅·潮铃[当前]', isCurrent: true, isSealed: false, fields: dnaRec, parts: { outfit: {} } }),
    registerBeforeSend() {}, unregisterBeforeSend() {}, registerOnChange() {}, unregisterOnChange() {},
  };
  t.after(() => { delete globalThis.Chatu8DNA; });

  const relay = await W.buildWardrobeRelayPayloadAsync({ scanText: '{欧赫蕾娅·潮铃}走入教室。', targetFloorId: 0 });
  assert.match(relay.entryText, /tailored dark purple kimono jacket/, '应包含原始服装槽');
  assert.doesNotMatch(relay.entryText, /这是生图的上半身服装提示词/, '严禁把带中文包装头的派生串混入原衣底档参考');
  assert.doesNotMatch(relay.entryText, /rose pink hair, hazel eyes/, '严禁把派生串中的发色瞳色词混入原衣底档参考');
});

test('v6143-FEAT06 · 3D背签四角全向翻面、默认关闭半程定格、开启后单卡互斥与离屏归平', async t => {
  const { atlas, env } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const PB = atlas.Chatu8PolaroidBackRuntime;
  const D = atlas.DirectorDualCore;

  // 0. 默认半程定格必须关闭，且代码红线与 28 KiB 体积上限守恒
  assert.equal(D.defaultV23Pref().polaroidBackHold, false, '拖拽半程定格默认必须关闭');
  const pbJs = fs.readFileSync(path.join(ROOT, 'src', 'integrations', 'chatu8-polaroid-back.js'), 'utf8');
  const pbCss = fs.readFileSync(path.join(ROOT, 'src', 'integrations', 'chatu8-polaroid-back.css'), 'utf8');
  const pbMinCss = readPolaroidBackStyle(path.join(ROOT, 'src'), { minify: true });
  const pbPackedBytes = Buffer.byteLength(slimJsSafe(pbJs.replace('__INJECTED_POLAROID_BACK_CSS__', () => JSON.stringify(pbMinCss)), { compact: true }), 'utf8');
  assert.ok(pbPackedBytes <= 28 * 1024, `背签打包体积不得超过 28 KiB，实际 ${pbPackedBytes}`);
  for (const forbidden of [/backdrop-filter/i, /filter\s*:\s*blur/i, /preserve-3d/i, /font-weight\s*:\s*650/i, /rgba\s*\(/i]) {
    assert.ok(!forbidden.test(pbCss), `CSS 不得包含禁止样式 ${forbidden}`);
  }
  assert.ok(!/send_textarea/i.test(pbJs), 'JS 不得耦合 #send_textarea');
  assert.match(pbCss, /#38bdf88c[\s\S]*#c084fcb0[\s\S]*#f472b684/, '全卡通用扫光应采用青紫粉 UR 虹彩光泽');

  // 提供可控 RAF 与 IntersectionObserver 驱动完整物理状态机
  let rafSeq = 0;
  let rafQueue = new Map();
  let ioCallback = null;
  const ioObserved = new Set();
  const win = globalThis.window;
  const origPE = win.PointerEvent, origRAF = win.requestAnimationFrame, origCAF = win.cancelAnimationFrame, origIO = win.IntersectionObserver;
  t.after(() => {
    win.PointerEvent = origPE;
    win.requestAnimationFrame = origRAF;
    win.cancelAnimationFrame = origCAF;
    win.IntersectionObserver = origIO;
  });
  win.PointerEvent = function PointerEvent() {};
  win.requestAnimationFrame = fn => {
    const id = ++rafSeq;
    rafQueue.set(id, fn);
    return id;
  };
  win.cancelAnimationFrame = id => { rafQueue.delete(id); };
  win.IntersectionObserver = class MockIO {
    constructor(cb) { ioCallback = cb; }
    observe(el) { ioObserved.add(el); }
    disconnect() { ioObserved.clear(); }
    takeRecords() { return []; }
  };
  const flushRaf = (steps = 4, stepMs = 400) => {
    let now = 1000;
    for (let s = 0; s < steps && rafQueue.size; s++) {
      now += stepMs;
      const batch = [...rafQueue.values()];
      rafQueue.clear();
      for (const fn of batch) fn(now);
    }
  };

  function mountCard(id, mode = 'story') {
    const container = env.makeEl('div');
    container.classList.add('st-chatu8-image-container');
    const img = env.makeEl('img');
    img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    container.appendChild(img);
    env.doc.body.appendChild(container);
    assert.equal(PB.mountPolaroidBackOnContainer(img, container, {
      id, size: '832x1216',
      polaroidBack: { mode, skin: 'warm', badge: '测试', line1: '正文一', line2: '正文二', foot: '落款' },
    }), true);
    const stage = container.querySelector('.fg-pb-stage');
    stage.getBoundingClientRect = () => ({ width: 380, height: 540, left: 0, top: 0 });
    const inner = container.querySelector('.fg-flip-inner');
    const shadow = container.querySelector('.fg-pb-ground-shadow');
    const cornerBtn = c => container.querySelectorAll('.fg-corner-hit').find(b => b.getAttribute('data-corner') === c) || null;
    return { container, stage, inner, shadow, cornerBtn };
  }

  const dispatch = (el, type, evt = {}) => {
    el.dispatchEvent({ type, target: el, preventDefault() {}, stopPropagation() {}, ...evt });
  };
  const dragCorner = (btn, dx, dy, durationMs = 600, pointerId = 1) => {
    btn.setPointerCapture = () => {};
    btn.hasPointerCapture = () => true;
    btn.releasePointerCapture = () => {};
    dispatch(btn, 'pointerdown', { button: 0, pointerId, clientX: 200, clientY: 200, timeStamp: 100 });
    dispatch(btn, 'pointermove', { pointerId, clientX: 200 + dx, clientY: 200 + dy, timeStamp: 100 + durationMs });
    flushRaf(1, 16);
    dispatch(btn, 'pointerup', { pointerId, clientX: 200 + dx, clientY: 200 + dy, timeStamp: 100 + durationMs + 120 });
  };

  // 1. 四角点击全向翻面（tl / tr / bl / br），落定后强制恢复零合成层 transform: none
  const c1 = mountCard('pb_card_1', 'duet');
  assert.equal(c1.stage.dataset.fgPbFace, 'front');
  assert.equal(c1.inner.style.transform, 'none');
  assert.equal(c1.shadow.style.transform, 'none');
  for (const [idx, c] of ['tl', 'tr', 'bl', 'br'].entries()) {
    const btn = c1.cornerBtn(c);
    assert.ok(btn, `应存在 ${c} 角标热区`);
    dispatch(btn, 'click', { detail: 0 });
    flushRaf();
    assert.equal(c1.stage.dataset.fgPbFace, idx % 2 === 0 ? 'back' : 'front', `${c} 点击应切换正反面`);
    assert.equal(c1.inner.style.transform, 'none', `${c} 翻面落定后 inner 必须释放 3D 合成层`);
    assert.equal(c1.shadow.style.transform, 'none', `${c} 翻面落定后 shadow 必须释放合成层`);
  }

  // 2. 默认关闭半程定格：拖拽右下角至 u≈0.32（dx=-147, dy=-147, (147+147)/920=0.32）松手应自动翻完归平，绝不悬停
  PB.syncHoldEnabled(false);
  dragCorner(c1.cornerBtn('br'), -147, -147, 700, 11);
  flushRaf();
  assert.equal(c1.stage.dataset.fgPbHeld, '0', '默认关闭半程定格时松手不得定格');
  assert.equal(c1.stage.dataset.fgPbFace, 'back', '默认模式下拖过 0.28 应顺滑翻到背面');
  assert.equal(c1.inner.style.transform, 'none', '落定后必须零常驻合成层');

  // 翻回正面准备测开启定格
  dispatch(c1.cornerBtn('tl'), 'click', { detail: 0 });
  flushRaf();
  assert.equal(c1.stage.dataset.fgPbFace, 'front');

  // 3. 开启半程定格：慢拖至 u≈0.32 松手定格；90°死区自动弹离；双卡互斥；离屏归平；关闭开关立即归平
  PB.syncHoldEnabled(true);
  dragCorner(c1.cornerBtn('br'), -147, -147, 900, 12);
  flushRaf();
  assert.equal(c1.stage.dataset.fgPbHeld, '1', '开启半程定格后慢拖至 u=0.32 应保持定格');
  assert.match(c1.inner.style.transform, /rotate3d/, '定格态应维持立体翻页姿态');

  // 90° 死区（u=0.50 -> dx=-230, dy=-230）应自动弹离至 108°（不卡在 90° 纸片）
  PB.syncHoldEnabled(false);
  flushRaf();
  assert.equal(c1.stage.dataset.fgPbHeld, '0', '关闭半程定格开关后应立即归平已定格卡片');
  assert.equal(c1.inner.style.transform, 'none');

  PB.syncHoldEnabled(true);
  dragCorner(c1.cornerBtn('br'), -230, -230, 900, 13);
  flushRaf();
  assert.equal(c1.stage.dataset.fgPbHeld, '1');
  assert.ok(!/90\.00deg/.test(c1.inner.style.transform), '90° 死区松手必须自动弹离至 72° 或 108°');

  // 第二张卡定格时，第一张卡必须互斥自动归平
  const c2 = mountCard('pb_card_2', 'tcg');
  dragCorner(c2.cornerBtn('tl'), 147, 147, 900, 14);
  flushRaf();
  assert.equal(c2.stage.dataset.fgPbHeld, '1', '第二张卡进入半程定格');
  assert.equal(c1.stage.dataset.fgPbHeld, '0', '全页仅允许单卡定格，前一张必须自动归平');
  assert.equal(c1.inner.style.transform, 'none');
  assert.equal(c1.shadow.style.transform, 'none');

  // 离屏（IntersectionObserver 报告 isIntersecting: false）必须立刻归平释放 GPU 合成层
  assert.ok(typeof ioCallback === 'function', '定格卡片必须挂载 IntersectionObserver 离屏监听');
  ioCallback([{ target: c2.stage, isIntersecting: false }]);
  assert.equal(c2.stage.dataset.fgPbHeld, '0', '离屏后必须立刻取消定格');
  assert.equal(c2.inner.style.transform, 'none', '离屏后 inner 必须恢复 transform: none');
  assert.equal(c2.shadow.style.transform, 'none', '离屏后 shadow 必须恢复 transform: none');
  PB.syncHoldEnabled(false);
});

