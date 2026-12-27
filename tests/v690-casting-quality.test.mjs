import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture,pack,body,memoryDb,DB,hit,saveXml } from './helpers/v690-wardrobe.mjs';

const purple = 1 << 9, blueEye = 1 << 14, redEye = 1 << 16;
const target = { genderMask:1,hairMask:purple,primaryHairBit:purple,eyeMask:blueEye };
const row = (index,tags,gender = '女',tag = `model_${index}`,work = `work_${index}`,name = `候选${index}`) =>
  [name,[name],[],`角色的tag是${tag}，作品名是${work}。角色的外貌tag是${tags}。角色性别：${gender}。`,0,0,tag,work,tag+'::'+work];
const data = records => ({ version:'v690-fixture',volumes:['样例'],outfits:[],records });
const selectIds = pool => [pool.exact,pool.near].map(list => list.map(item => item.cid));

test('正文分人分字段：跨句、同段、单字性别、否定和引语五组回归', context => {
  const { W,atlas,key } = fixture(context);
  const store = W.createChatStore(key);
  const detect = (text,dna = {}) => W.detectPresentAndNewRoles(store,text,[],[],dna).traits;
  const violet = detect('小堇是个梳着双丸子头的紫发少女。她收起伞，走到窗前。随后 {小堇}「你好。」').get('小堇');
  assert.equal(violet.genderMask,1);
  assert.equal(violet.primaryHairBit,purple);
  assert.ok(violet.hairStyle & atlas.CastingMatch.STYLE.double);
  const group = detect('短发的白芷走来。林秋留着一头黑色的及腰长发。',{ 白芷:{},林秋:{} });
  assert.equal(group.get('白芷').hairLength,'short');
  assert.equal(group.get('白芷').hairMask,0);
  assert.equal(group.get('林秋').hairLength,'long');
  assert.equal(group.get('林秋').hairMask,4);
  const summer = detect('{小夏}（女，绿发黑瞳）「见到你真高兴。」').get('小夏');
  assert.deepEqual([summer.genderMask,summer.hairMask,summer.eyeMask],[1,1<<10,1<<20]);
  const silver = detect('小禾并不是红发而是银发。',{ 小禾:{} }).get('小禾');
  assert.equal(silver.hairMask,32);
  assert.equal(silver.hairTone,'silver');
  const quote = detect('甲说「乙的白发真醒目」。',{ 甲:{},乙:{} });
  assert.equal(quote.get('甲').hairMask,0);
  assert.equal(quote.get('乙').hairMask,32);
});

test('中点全名、别称冲突、当前形态、开场卡名与立绘参考只作提示', context => {
  const { W,ctx,key } = fixture(context);
  const full = '贝莉卡·科尔萨·韦尔';
  const info = W.dnaForm(full+'[当前]');
  assert.deepEqual([info.name,info.base,info.form],[full,full,'']);
  assert.equal(W.dnaNameIndex({ [full]:{} }).get('贝莉卡'),full);
  assert.equal(W.dnaNameIndex({ [full]:{},'贝莉卡·雷':{} }).get('贝莉卡'),'');
  assert.equal(W.dnaNameIndex({ '苏离·山海':{ 姓名:'苏离·山海[当前]' },'苏离·花朝':{ 姓名:'苏离·花朝[非当前]' } }).get('苏离'),'苏离·山海');
  ctx.characters[1].name = '小堇';
  ctx.characters[1].description = '黑发蓝瞳的少女。立绘参考：夜雨';
  ctx.chat = [{ mes:'【旁白】：风起。' }];
  const opening = () => W.detectPresentAndNewRoles(W.createChatStore(key),'',[]);
  assert.deepEqual(opening().presentNames,['小堇']);
  assert.equal(opening().card.reference,'夜雨');
  assert.equal(opening().confirmed.size,0);
  const merged = W.auditionHints('小堇',{ genderHint:'男' },{ 性别:'女',发色:'紫' },'小堇留短发，红瞳。');
  assert.deepEqual([merged.genderMask,merged.hairMask,merged.eyeMask,merged.hairLength],[2,purple,blueEye,'short']);
  assert.deepEqual(['genderMask','hairMask','eyeMask','hairLength'].map(key => merged.sources[key]),['手填','当前档案','角色卡','正文']);
  ctx.groupId = 4;
  assert.deepEqual(opening().presentNames,[]);
});

test('无档案关自动仍出场；旧开关先确认；无主色、性别混合均不抽', async context => {
  const { W,atlas,key,env } = fixture(context,{ config:{ wardrobeAutoAudition:true } });
  atlas.buildIndex(pack());
  const scanText = '【系统】：夜晚。{小堇}（轻声）：“走吧。”{阿春}（女，紫发）「好」【天气】：晴';
  assert.equal(W.getConfig().wardrobeAutoAuditionPending,true);
  const payload = await W.buildWardrobeRelayPayloadAsync({ scanText });
  assert.deepEqual(payload.presentNames,['小堇','阿春']);
  assert.deepEqual(payload.eligibleNames,[]);
  assert.doesNotMatch(payload.entryText,/#C\d/);
  assert.equal((await W.loadChatStore(key)).roles.小堇.castReason,'defer_traits');
  await atlas.init(); atlas.toggleModal(); await atlas.WardrobeUI.openCrewDrawer();
  const dialog = env.doc.getElementById('fg_wardrobe_crew_dlg');
  assert.match(dialog.innerHTML,/原来开着自动配脸.*继续开启.*保持关闭/);
  assert.doesNotMatch(dialog.innerHTML,/下轮试镜|副脸|皮套/);
  W.updateConfig({ wardrobeAutoAudition:true });
  assert.equal(W.getConfig().wardrobeAutoAuditionPending,false);
  assert.deepEqual((await W.buildWardrobeRelayPayloadAsync({ scanText })).eligibleNames,['阿春']);
  const hints = W.auditionHints('阿春',null,null,'阿春是白发带蓝色挑染的少女。');
  assert.deepEqual([hints.primaryHairBit,hints.accentHairMask],[32,64]);
  assert.equal(atlas.CastingMatch.canMatch(W.auditionHints('阿春',null,null,'阿春是渐变双色发少女。')),false);
  assert.equal(atlas.CastingMatch.canMatch({ genderMask:3,primaryHairBit:4 }),false);
});

test('多标签独立热位、非人形证据与皮肤折叠；原作目录保留所有记录', async context => {
  const { W,atlas } = fixture(context), engine = atlas.CastingMatch;
  const records = [row(0,'purple_hair, blue_eyes, medium_hair, braid, ponytail, glasses, cat_ears, robot, wings'),
    row(1,'purple_hair, blue_eyes, furry','女','rouge_the_bat'),row(2,'purple_hair, blue_eyes','女','belfast_(azur_lane)','azur_lane','贝尔法斯特'),
    row(3,'purple_hair, blue_eyes','女','belfast_(iridescent_rosa)_(azur_lane)','azur_lane','彩云之玫瑰'),
    row(4,'purple_hair, blue_eyes, mecha'),row(5,'purple_hair, blue_eyes'),row(6,'purple_hair, blue_eyes, double_bun, curly_hair'),
    ...['anthro','feral','non-humanoid','no_humans','pokemon_(creature)','quadruped','animal_focus','mascot'].map((tag,index) => row(index+7,'purple_hair, blue_eyes, '+tag))];
  atlas.buildIndex({ ...data(records), variantNotes:{ model_5:'明确非人形本体' },workMeta:{ work_4:['anime','动画',1990,'旧作'] } });
  assert.ok(engine.castingHair instanceof Uint16Array && engine.castingFlags instanceof Uint8Array);
  assert.equal(engine.castingHair[0],2 | engine.STYLE.pony | engine.STYLE.braid);
  assert.ok(engine.castingHair[6] & engine.STYLE.double);
  assert.ok(engine.castingHair[6] & engine.STYLE.curl);
  assert.ok(engine.castingFlags[0] & engine.FLAGS.glasses);
  assert.ok(engine.castingFlags[3] & engine.FLAGS.costume);
  assert.equal(engine.person(records[2][8]),engine.person(records[3][8]));
  assert.equal((await W.queryCastingCatalog()).total,records.length);
  const exact = (await engine.recommend({ ...target,limit:30 })).exact;
  assert.deepEqual(exact.map(item => item.idx).sort(),[0,2,4,6]);
  assert.equal(atlas.getRecordTraits()[0] & 3,1);
});

test('单色有序分组与全表等价：多色、挑染、缺失、性别不明、热度变更和不同锁定项', async context => {
  const { atlas } = fixture(context), engine = atlas.CastingMatch;
  const colors = ['purple_hair','black_hair','purple_hair, blue_streaks, streaked_hair','silver_hair','white_hair','purple_hair, pink_hair',''];
  const records = Array.from({ length:144 },(_,index) => row(index,`${colors[index%7]}, ${index%3 ? 'red_eyes, long_hair' : 'blue_eyes, short_hair'}, ${index%11 ? 'ponytail' : 'twintails'}`,index%5 ? '女':'男'));
  records[1][9] = 3 | purple | blueEye;
  atlas.buildIndex(data(records));
  for (const posts of [[],records.map((_,index) => index*3)]) {
    atlas.setRecordPosts(posts);
    for (const fields of [target,{ ...target,accentHairMask:64 },{ ...target,hairLength:'long',locked:['eyeMask'] },{ genderMask:1,hairMask:32,hairTone:'silver' },{ genderMask:2,hairMask:4 },{}]) {
      const options = { ...fields,limit:15,approximate:true };
      const fast = await engine.recommend(options), slow = await engine.recommend({ ...options,fullScan:true });
      assert.deepEqual(selectIds(fast),selectIds(slow));
      assert.ok(fast.exact.concat(fast.near).every(item => item.idx !== 1));
      const indices = [...engine.indices(options)];
      assert.deepEqual(indices,[...new Set(indices)].sort((left,right) => left-right));
    }
  }
  assert.ok([...engine.indices(target)].length < records.length);
});

test('精确池 1–3 人不丢，灰银区分，近似改瞳需确认，异色瞳不套普通修正', async context => {
  const { atlas } = fixture(context), engine = atlas.CastingMatch;
  for (const count of [1,2,3]) {
    const rows = Array.from({ length:count },(_,index) => row(index,'purple_hair, blue_eyes'));
    rows.push(row(10,'purple_hair, red_eyes'),row(11,'purple_hair, heterochromia'),row(12,'grey_hair, blue_eyes'));
    atlas.buildIndex(data(rows)); atlas.setRecordPosts([...rows.map(() => 0)].map((_,index) => index === count ? 9999 : 0));
    const pool = await engine.recommend({ ...target,approximate:true });
    assert.equal(pool.exact.length,count);
    assert.ok(pool.exact.every(item => item.tier === 'B'));
    assert.equal(pool.near.length,1);
    const near = pool.near[0];
    assert.equal(near.eyeMask,redEye);
    assert.doesNotMatch(near.plan.positive,/blue eyes/);
    const confirmed = engine.buildFacePlan({},target,near,{ confirmed:true });
    assert.doesNotMatch(confirmed.positive,/blue eyes/);
    assert.doesNotMatch(confirmed.negative,/red eyes/);
    const keepEyes = engine.buildFacePlan({ keepOcEyes:true },target,near,{ confirmed:true });
    assert.match(keepEyes.positive,/1\.2::blue eyes::/);
    assert.doesNotMatch(keepEyes.negative,/red eyes/);
    const hetero = engine.buildFacePlan({ keepOcEyes:true },{ ...target,eyeMask:1<<24 },near,{ confirmed:true });
    assert.doesNotMatch(hetero.positive,/1\.2::/);
    const tone = await engine.recommend({ genderMask:1,hairMask:32,hairTone:'silver',approximate:true });
    assert.equal(tone.exact.length,0);
    assert.ok(tone.near[0].plan.differences.some(reason => reason.includes('同色组')));
  }
});

test('二分图能移动旧选择；同场先预留手选，前八位都被占仍找到第九人', async context => {
  const { W,atlas,key } = fixture(context), engine = atlas.CastingMatch;
  assert.equal(engine.assign({ 甲:['a','b'],乙:['a','c'],丙:['a','c'] }).size,3);
  assert.equal(engine.assign({ 甲:['a','b'],乙:['a'] }).get('乙'),'a');
  assert.equal(engine.assign({ 甲:[{ cid:'x',requiresConfirmation:true }] }).size,0);
  atlas.buildIndex(pack(9)); W.updateConfig({ wardrobeAutoAudition:true });
  const store = W.createChatStore(key);
  for (let index = 0; index < 8; index++) store.roles['同伴'+index] = W.createRole({ skinSource:'manual',castStatus:'bound',castingPrimaryCid:'cid_'+index });
  await W.saveChatStore(store);
  const scanText = Object.keys(store.roles).join('、')+'。{新人}(紫发少女)「早」';
  const payload = await W.buildWardrobeRelayPayloadAsync({ scanText });
  assert.equal(payload.presentNames.length,9);
  assert.equal((await W.loadChatStore()).roles.新人.castingPrimaryCid,'cid_8');
  assert.match(payload.entryText,/actor_8,/);
});

test('差分保护猫耳眼镜，压冲突发型和发长；换衣身份、预览与中继相同', async context => {
  const { W,atlas } = fixture(context), engine = atlas.CastingMatch;
  const record = row(0,'purple_hair, blue_eyes, cat_ears, glasses, twintails, long_hair, hat');
  atlas.buildIndex(data([record]));
  const skin = (await W.readSkins([0])).get(0);
  const hints = { ...target,hairLength:'short',hairStyle:engine.STYLE.double|engine.STYLE.bun,ears:true,glasses:true,headwear:false };
  const plan = W.buildFacePlan({ identityMode:'cos_oc' },hints,skin);
  assert.match(plan.positive,/^model_0, work_0, alternate costume/);
  assert.match(plan.positive,/cat ears.*glasses.*double bun.*short hair/);
  assert.doesNotMatch(plan.positive,/human ears|no eyewear/);
  assert.match(plan.negative,/hat/);
  assert.doesNotMatch(plan.negative,/twintails|long hair/);
  assert.doesNotMatch(plan.negative,/cat ears|glasses/);
  const unknown = W.buildFacePlan({},target,skin);
  assert.doesNotMatch(unknown.negative,/cat ears|glasses/);
  const canon = W.buildFacePlan({identityMode:'fanwork'},hints,skin);
  assert.equal(canon.positive,'model_0, work_0');
  assert.equal(canon.negative,'');
  await W.bindRoleSkin('苏离',{ primaryCid:record[8],identityMode:'cos_oc' });
  const relay = await W.buildWardrobeRelayPayloadAsync({ scanText:'苏离走来',globalWardrobeMode:'直球走光',globalWardrobeGender:'男女全员' });
  assert.ok(relay.entryText.includes(W.buildFacePlan({ identityMode:'cos_oc' },{},skin).positive));
  assert.match(relay.entryText,/档2.*@need_wardrobe_save=erotic/);
});

test('旧副脸落盘前按版本备份，副脸不提正；三套衣服兼容固定，迟到回包逐槽防覆盖', async context => {
  const database = memoryDb(), { W,key,atlas } = fixture(context,{ idb:database });
  atlas.buildIndex(pack());
  const legacy = { castStatus:'bound',castingPrimaryCid:'cid_0',castingSecondaryCid:'cid_1',basePrompt:'coat',eroticPrompt:'dress',swimsuitPrompt:'suit',hardLockOutfit:true };
  await W.saveChatStore({ chatKey:key,roles:{ 苏离:legacy,小希:{ castingSecondaryCid:'cid_2' } } });
  const saved = database.tables.get(DB);
  assert.equal(saved.get('meta').get('backup:v6.8:'+key).roles.苏离.castingSecondaryCid,'cid_1');
  const store = await W.loadChatStore();
  assert.equal(store.roles.小希.needsReselect,true);
  assert.equal(store.roles.小希.castingPrimaryCid,'');
  assert.equal(store.roles.苏离.castingPrimaryCid,'cid_0');
  assert.ok(!Object.hasOwn(store.roles.苏离,'castingSecondaryCid'));
  assert.deepEqual(store.roles.苏离.lockedSlots,{ base:true,erotic:true,swimsuit:true });
  store.roles.苏离.lockedSlots.erotic = false;
  await W.saveChatStore(store);
  const frozen = W.captureCandidateSnapshot(key);
  const reply = saveXml('@save|苏离|base|other\n@save|苏离|erotic|new dress\n@save|苏离|swimsuit|other');
  assert.deepEqual((await W.parseAndApplyWardrobeSave(reply,key,null,null,frozen)).events.map(event => event.slot),['erotic']);
  assert.equal((await W.parseAndApplyWardrobeSave(saveXml('@save|苏离|erotic|stale'),key,null,null,frozen)).applied,false);
  const role = (await W.loadChatStore()).roles.苏离;
  assert.deepEqual([role.basePrompt,role.eroticPrompt,role.swimsuitPrompt],['coat','new dress','suit']);
});

test('全局泳装遵守生效性别并忽略原作保护，个人正常穿最高；两档走光共享同一套', async context => {
  const { W,atlas,key } = fixture(context);
  atlas.buildIndex(pack());
  const store = W.createChatStore(key);
  store.roles.本尊 = W.createRole({ castStatus:'canon',boundCanonCid:'cid_0',genderHint:'男' });
  store.roles.同伴 = W.createRole({ genderHint:'男',identityMode:'oc',eroticPrompt:'custom' });
  const sync = (globalWardrobeMode, globalWardrobeGender = '男女全员') => W.buildWardrobeRelayPayloadAsync({ scanText:'本尊和同伴走来。',globalWardrobeMode,globalWardrobeGender });
  await W.saveChatStore(store);
  assert.equal((await sync('泳装', '仅女角')).entryText.match(/@need_wardrobe_save=(?:theme:)?swimsuit/g), null);
  assert.equal((await sync('泳装', '男女全员')).entryText.match(/@need_wardrobe_save=(?:theme:)?swimsuit/g).length,2);
  store.roles.本尊.outfitOverride = 'original'; store.roles.同伴.outfitOverride = 'direct_peek';
  await W.saveChatStore(store);
  const exception = (await sync('泳装', '男女全员')).entryText;
  assert.doesNotMatch(exception,/swimsuit/);
  assert.match(exception,/档2.*custom/);
  store.roles.同伴.outfitOverride = 'erotic'; await W.saveChatStore(store);
  assert.match((await sync('原装', '男女全员')).entryText,/档1.*custom/);
});

test('同名只按角色、作品、编号拦截，恢复只对相同证据有效', async context => {
  const { W,atlas,key } = fixture(context);
  const dataset = pack(4); dataset.records[3][3] = body(3,'女','blue'); atlas.buildIndex(dataset);
  const hits = [hit(),hit(3,'小希')], dna = { 小希:{ 性别:'女',发色:'蓝' } };
  assert.deepEqual((await W.filterGreenlightHits(key,hits,dna)).hits.map(item => item.cid),['cid_3']);
  const store = await W.loadChatStore(), [block] = Object.keys(store.blockedMatches);
  store.restoredMatches[block] = store.blockedMatches[block]; delete store.blockedMatches[block]; await W.saveChatStore(store);
  assert.equal((await W.filterGreenlightHits(key,hits,dna)).hits.length,2);
  assert.equal((await W.filterGreenlightHits(key,hits,{ 小希:{ 性别:'男' } })).hits.length,0);
  assert.equal((await W.filterGreenlightHits(key,[{ ...hit(),pinned:true }],dna)).hits.length,1);
});
