import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, pack, saveXml } from './helpers/v690-wardrobe.mjs';

test('v6140-3 · 非杂兵怪物无台词保底抓人建档、杂兵拦截、7槽物种归类与双豁免（不误伤猫耳亚人）', async t => {
  const { atlas, W, ctx, key } = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  atlas.buildIndex(pack(6));
  const B = atlas.WardrobeDnaBridge;

  // 1. 文本含不说话的非杂兵强敌 + 量产杂兵
  const battleText = [
    '风雪骤紧，【霜骸巨龙·奥古斯】破冰盘踞在祭坛上空，覆盖冰晶龙鳞与巨大骨翼，发出震耳欲聋的咆哮。',
    '旁边「深渊守门巨像」亮起发光核心，独眼白狼王低吼扑击而来。',
    '远处涌出一群哥布林A、哥布林B、骷髅兵群、史莱姆群和守卫甲。',
  ].join('\n');
  ctx.chat = [{ mes: battleText, is_user: false }];

  // 验证非人解剖证据词门禁放行
  assert.equal(B.APPEARANCE_EVIDENCE_RE.test('覆盖冰晶龙鳞与巨大骨翼，竖瞳锁定猎物'), true);
  assert.equal(B.APPEARANCE_EVIDENCE_RE.test('carapace, exoskeleton, compound eyes, fangs'), true);

  // 验证杂兵正则拦截
  assert.equal(W.FODDER_MOB_NAME_RE.test('哥布林A'), true);
  assert.equal(W.FODDER_MOB_NAME_RE.test('骷髅兵群'), true);
  assert.equal(W.FODDER_MOB_NAME_RE.test('史莱姆群'), true);
  assert.equal(W.FODDER_MOB_NAME_RE.test('霜骸巨龙·奥古斯'), false);

  const st0 = await W.loadChatStore(key);
  const det = W.detectPresentAndNewRoles(st0, battleText, [{ id: 0, mes: battleText }], [], {});
  assert.ok(det.presentNames.includes('霜骸巨龙·奥古斯'), '带定名框巨龙应抓出');
  assert.ok(det.presentNames.includes('深渊守门巨像'), '带定名框巨像应抓出');
  assert.ok(det.presentNames.includes('独眼白狼王'), '唯一称号+威压动词应抓出');
  assert.ok(!det.presentNames.includes('哥布林A'), '量产杂兵必须拦截');
  assert.ok(!det.presentNames.includes('骷髅兵群'), '复数杂兵必须拦截');
  assert.ok(!det.presentNames.includes('史莱姆群'), '史莱姆群必须拦截');
  assert.ok(!det.eligibleNames.includes('霜骸巨龙·奥古斯'), '非人怪物跳过人类动漫自动配脸试镜');

  // 2. 中转世界书对不说话的非杂兵强敌正常下发 @need_look_save=1，且全局泳装/兔女郎/走光下天然双豁免
  st0.globalHangerMode = 'theme:swimsuit';
  st0.globalWardrobeGender = '男女全员';
  await W.saveChatStore(st0);
  const relay = await W.buildWardrobeRelayPayloadAsync({ scanText: battleText, targetFloorId: 0 });
  assert.match(relay.entryText, /霜骸巨龙·奥古斯[^\n]*@need_look_save=1/);
  assert.match(relay.entryText, /独眼白狼王[^\n]*@need_look_save=1/);
  assert.doesNotMatch(relay.entryText, /哥布林A|骷髅兵群|史莱姆群/);
  assert.doesNotMatch(relay.entryText.match(/霜骸巨龙·奥古斯[^\n]*/)?.[0] || '', /swimsuit|泳装/);

  // 3. Mode O 7 槽非人 @look 自动建档至 Chatu8DNA：物种与性别精准归类
  const written = [];
  globalThis.Chatu8DNA = {
    apiVersion: 2, enabled: true, sendEnabled: true,
    getStatus: () => ({ apiVersion: 2, enabled: true, sendEnabled: true }),
    listRoles: () => [],
    getRole: () => null,
    registerBeforeSend() {}, unregisterBeforeSend() {}, registerOnChange() {}, unregisterOnChange() {},
    patchRoleParts(base, patch) { written.push({ base, patch }); return { ok: true }; },
  };
  t.after(() => { delete globalThis.Chatu8DNA; });

  await W.parseAndApplyWardrobeSave(saveXml([
    '@look|霜骸巨龙·奥古斯|frost white scales, ice armor; jagged bone horns, frost crest; glowing blue slit pupils; skeletal maw, sharp fangs; glowing frost runes; 1other, no humans, giant skeletal ice dragon, massive bone wings, sharp claws; long frost tail, clawed hind legs',
    '@save|霜骸巨龙·奥古斯|base|none; none; none|base,冰白+幽蓝',
  ].join('\n')), key, null, null, null, { floorId: 0 });

  const dragonWrite = written.find(x => x.base.includes('霜骸巨龙'));
  assert.ok(dragonWrite, '巨龙应自动写入 Chatu8DNA');
  assert.equal(dragonWrite.patch.species, '龙族');
  assert.equal(dragonWrite.patch.genderAge, '无性别/异种');

  // 4. 验证其他非人物种归类 & 猫耳娘亚人不被误判为非人怪物
  assert.equal(B.inferSpeciesFromLook({ upperBody: '1other, no humans, giant white wolf, fur, fangs' }), '魔兽/异兽');
  assert.equal(B.inferSpeciesFromLook({ upperBody: '1other, no humans, mecha golem, armor plating, glowing core' }), '机械生命/机甲');
  assert.equal(B.inferSpeciesFromLook({ upperBody: '1other, no humans, giant spider, carapace, compound eyes' }), '虫族/甲壳种');
  assert.equal(B.inferSpeciesFromLook({ upperBody: '1other, no humans, skeletal undead lich, ribcage' }), '亡灵/骨骸');
  assert.equal(B.inferSpeciesFromLook({ upperBody: '1other, no humans, translucent slime, gelatinous' }), '元素/粘液生命');

  const catgirlLook = { hairColor: 'black hair', hairStyle: 'long hair, cat ears', eyes: 'amber eyes', upperBody: '1girl, slender, cat tail' };
  assert.equal(B.isNonHumanMonsterLook(catgirlLook), false, '猫耳娘(1girl)绝不能被误判为纯非人怪物');
  assert.equal(B.inferSpeciesFromLook(catgirlLook), '猫兽人');

  // 5. 全局皮肤/走光与随机抽皮肤下：巨龙豁免，猫耳娘正常生效
  const st1 = await W.loadChatStore(key);
  st1.roles['猫耳娘'] = W.createRole({ genderHint: '女', lookParts: catgirlLook });
  const dragonChoice = W.outfitChoice(st1.roles['霜骸巨龙·奥古斯'], false, null, 'theme:bunny', '男女全员', 0);
  const catgirlChoice = W.outfitChoice(st1.roles['猫耳娘'], false, null, 'theme:bunny', '仅女角', 1);
  assert.equal(dragonChoice.hangerKey, 'base', '非人怪物天然豁免二游皮肤');
  assert.equal(catgirlChoice.hangerKey, 'theme:bunny', '猫耳娘正常享受二游皮肤');
  W.applyGlobalRandomThemes(st1, ['霜骸巨龙·奥古斯', '猫耳娘'], '男女全员');
  assert.equal(st1.roles['霜骸巨龙·奥古斯'].outfitOverride, 'follow', '随机抽皮肤绝不覆盖非人怪物');
});
