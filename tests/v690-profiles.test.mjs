import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { env,fixture,mounted,configKey } from './helpers/v690-director.mjs';

const undo = (b,v=b.capture())=>b.commit(v,{kind:'ctrl-undo'});
const prefix = '同人图鉴生图方案v1::';
const encode = obj => prefix + Buffer.from(JSON.stringify(obj),'utf8').toString('base64');
const decode = s=> JSON.parse(Buffer.from(s.slice(prefix.length),'base64').toString('utf8'));
function gates(entries) {
  const on = entries.filter(e=>e.enabled && e.id.startsWith('zhjgate__'));
  assert.equal(on.length,17);
  assert.equal(new Set(on.map(e=>e.id.split('__')[2])).size,17);
}

test('planBatch 只预演配置中心，按最终配额与协议一次应用，17 组唯一，同值零保存',t=>{
  const {D,B,preset,saves,cfg} = env(t);
  const old = structuredClone(preset);
  const p = {engine:'多格',mode:'多格_轮换',count:3,climax:12,bubble:'开',egg:'开',eggMode:'番外推文',eggCount:5,
    mix:{...D.defaultMixPref(21),sCarriers:['folio','polaroid'],mCarriers:['m_folio'],mRatio:'3:4'},
    polaroidStyle:'浓Emo贴纸',folioLayout:'整页笔记',wardrobeMode:'直球走光',wardrobeGender:'男女全员'};
  const plan = D.planBatch(D.inspect(preset.entries),p);
  assert.deepEqual(preset,old);
  assert.equal(plan.changes.filter(c=>c.key==='content').length,1);
  assert.equal(plan.changes.find(c=>c.key==='content').item,preset.entries[1]);
  const r = B.applyCombo(B.capture(),p,'组合');
  assert.ok(r.ok,r.message);
  assert.equal(saves(),1);
  assert.equal(r.view.climax,2);
  assert.equal(r.view.repairs,0);
  assert.equal(r.view.wardrobeMode,'直球走光');
  gates(preset.entries);
  const slots = D.inspect(preset.entries).slots;
  const quotas = D.buildMixVariablesAndPreview(3,r.view.mix,21);
  for (const [k,v] of Object.entries(quotas.vars)) assert.equal(slots.get(k).value,v);
  assert.match(slots.get('彩蛋形式与前端互动专规').value,/sns_replies/);
  assert.match(slots.get('单格手札前端附加协议').value,/folio_note/);
  assert.deepEqual(cfg().directorMix.mix,r.view.mix);
  assert.deepEqual(D.planBatch(D.inspect(preset.entries),p).changes,[]);
  assert.equal(B.applyCombo(r.view,p,'同值').ok,true);
  assert.equal(saves(),1);
  assert.equal(undo(B).ok,true);
  assert.deepEqual(preset,old);
  assert.equal(cfg().directorMix,null);
  assert.equal(saves(),2);
  for (const patch of [{mode:'多格_纯漫画',engine:'单格'},{eggCount:0},{count:1.5},{wardrobeMode:'未知'},{mix:{sBase:false,sCarriers:['tweet','folio'],sRatio:'4:3'}}])
    assert.throws(()=>D.planBatch(D.inspect(preset.entries),patch));
});

test('预演保护缺失槽位和作者配方，自定义一组不能阻止只修复另一组',t=>{
  const {D,B,preset,saves} = env(t);
  const center = preset.entries[1];
  center.content = center.content.replace(/\{@setvar::彩蛋数量::3@\}/,'');
  assert.equal(B.capture().eggCount,null);
  assert.equal(B.applyCombo(B.capture(),{eggCount:1},'数量').ok,false);
  center.content = center.content.replace(D.inspect(preset.entries).slots.get('多格轮换配比说明').value,'作者自定义');
  assert.equal(B.applyCombo(B.capture(),{count:3},'数量').ok,false);
  assert.equal(saves(),0);
  assert.equal(B.commit(B.capture(),{kind:'mix',scope:'s',value:'plain'}).ok,true);
  assert.match(center.content,/作者自定义/);
  assert.doesNotMatch(center.content,/setvar::彩蛋数量/);
  assert.equal(B.commit(B.capture(),{kind:'mix',scope:'m',value:'reset'}).ok,true);
  assert.deepEqual(B.capture().custom,[]);
});

test('三个只读模板，当前方案按语义匹配，手改后显示已调整，回撤恢复方案名',t=>{
  const {P,B,D,saves} = env(t);
  assert.deepEqual(P.builtins.map(p=>p.id),['builtin_daily','builtin_manga','builtin_spicy']);
  const before = B.capture().mix;
  for (const [i,p] of P.builtins.entries()) {
    assert.throws(()=>P.update(p.id));
    assert.throws(()=>P.rename(p.id,'不可改'));
    assert.throws(()=>{p.payload.count=20;});
    const result = B.applyProfile(p);
    assert.ok(result.ok,result.message);
    const v = result.view;
    assert.equal(saves(),i+1);
    assert.equal(v.egg,'关');
    assert.equal(v.bubble,i===2?'关':'开');
    assert.equal(v.wardrobeMode,i===2?'色气暴改':'原装');
    assert.equal(v.wardrobeGender,'仅女角');
    assert.equal(v.count,i===2?5:7);
    assert.deepEqual(v.mix.mCarriers,before.mCarriers);
    if (i===0) {
      assert.deepEqual(v.mix.sCarriers,['polaroid','folio']);
      assert.deepEqual(D.buildMixVariablesAndPreview(7,v.mix,21).s,{plainCount:4,carrierCount:3});
    }
    if (i===1) assert.equal(v.climax,1);
    assert.equal(P.current().name,p.name);
    assert.equal(B.applyProfile(p).changed,false);
  }
  B.commit(B.capture(),{kind:'count',value:6});
  assert.match(P.current().name,/福利换装 · 已调整/);
  assert.equal(undo(B).ok,true);
  assert.equal(P.current().name,'福利换装');
});

test('自建完整往返、重名显式覆盖、更新、另存、绑定和删除清理推荐引用',t=>{
  const {P,B,cfg} = env(t);
  const p = P.saveCurrent('旅行日记');
  assert.equal(p.payload.eggCount,3);
  assert.equal(p.payload.egg,'关');
  assert.ok(p.payload.mix.mCarriers.length);
  for (const name of ['','  ','旅行日记','日常图文混排','字'.repeat(21),'\u200b']) assert.throws(()=>P.saveCurrent(name));
  B.applyProfile(P.get('builtin_manga'));
  assert.equal(P.update(p.id).payload.mode,'多格_纯漫画');
  assert.equal(P.saveCurrent('旅行日记',{overwriteId:p.id}).id,p.id);
  const copy = P.copy(p.id,'副本');
  P.rename(copy.id,'旅途');
  assert.notEqual(copy.id,p.id);
  assert.equal(P.get(copy.id).name,'旅途');
  P.bind(p.id);
  P.bind(p.id,'group:77');
  P.recommend(p.id);
  assert.equal(cfg().directorDefaultProfileId,p.id);
  assert.deepEqual(P.affected(p.id),['card:A.png','group:77']);
  P.remove(p.id);
  assert.deepEqual(cfg().directorCardProfileMap,{});
  assert.equal(cfg().directorDefaultProfileId,'');
  assert.equal(P.get(p.id),undefined);
  assert.throws(()=>P.bind('builtin_spicy'));
});

test('双核 14–21 逐代兼容，缺主模式拒绝，确认部分应用才写一次',t=>{
  const {P,B,D,settings,saves} = env(t);
  const full = P.saveCurrent('完整');
  for (let gen=14;gen<=21;gen++) {
    const preset = settings.test_context_profiles.当前 = fixture(D,gen);
    const v = B.capture();
    assert.equal(v.gen,gen);
    const c = P.compatibility(full,v);
    assert.equal(c.level,gen<19?'部分可用':'可完整应用',gen+' '+c.message);
    const mark = saves();
    if (gen<19) {
      assert.ok(c.skipped.length);
      assert.equal(B.applyProfile(full).ok,false);
      assert.equal(saves(),mark);
    }
    const source = structuredClone(full);
    source.payload.mode='单格_手札';
    const result = B.applyProfile(source,{allowPartial:true});
    assert.equal(result.ok,gen>=15);
    assert.equal(saves(),mark+(gen>=15?1:0));
    gates(preset.entries);
    if (gen<17) assert.doesNotMatch(preset.entries[1].content,/setvar::手札内页版式/);
    if (gen<19) assert.doesNotMatch(preset.entries[1].content,/setvar::服装演出模式/);
  }
  settings.test_context_profiles.当前.entries.pop();
  assert.equal(P.compatibility(full).level,'无法应用');
});

test('撤销检查宿主字段、目标和联动字段，失败保持外部编辑，保存异常完整回滚',t=>{
  const {B,ctx,preset,saves} = env(t);
  const r = B.applyCombo(B.capture(),{count:9,egg:'开',eggAutoRotate:true},'联动');
  assert.equal(r.ok,true);
  const center = preset.entries[1];
  center.content += '\n// 外部已调';
  assert.equal(B.capture().canUndo,false);
  assert.match(undo(B,r.view).message,/设置已有新变化，无法直接撤销/);
  assert.match(center.content,/外部已调/);
  assert.equal(saves(),1);
  const before = structuredClone(preset);
  ctx.saveSettingsDebounced = ()=>{throw Error('同步异常');};
  assert.equal(B.applyCombo(B.capture(),{mode:'多格_纯漫画',bubble:'开',eggAutoRotate:false},'失败').ok,false);
  assert.deepEqual(preset,before);
  assert.equal(B.rotateEggFrontendIfAuto(),null);
  assert.deepEqual(preset,before);
  ctx.saveSettingsDebounced = ()=>{};
  assert.equal(B.rotateEggFrontendIfAuto(),'番外推文');
});

test('轮抽序号与开关一起撤销，自动轮抽状态只按策略比较',t=>{
  const {P,B,cfg} = env(t);
  const r = B.applyCombo(B.capture(),{egg:'开',eggAutoRotate:true,eggMode:'双格手札'},'轮抽');
  assert.ok(r.ok);
  assert.equal(cfg().directorEggRotIdx,2);
  assert.equal(cfg().directorEggAutoRotate,true);
  const p = P.saveCurrent('轮抽');
  assert.equal(B.rotateEggFrontendIfAuto(),'整页笔记');
  assert.equal(P.current().name,p.name);
  assert.equal(undo(B).ok,true);
  assert.equal(cfg().directorEggRotIdx,2);
  assert.equal(B.commit(B.capture(),{kind:'eggMode',value:'纯画作'}).ok,true);
  assert.equal(cfg().directorEggAutoRotate,false);
  assert.equal(undo(B).ok,true);
  assert.equal(cfg().directorEggAutoRotate,true);
});

test('分享只导出白名单，旧别名归一、名单去重按目录排序，不覆盖、不绑定',t=>{
  const {P,B,cfg,saves} = env(t);
  const p = P.saveCurrent('分享🌸');
  P.bind(p.id);
  const raw = decode(P.exportCode({...p,chat:'聊天',dna:'秘密',avatar:'卡名',wardrobe:'衣柜'}));
  assert.deepEqual(Object.keys(raw),['schemaVersion','name','adapter','sourceGen','payload']);
  assert.doesNotMatch(JSON.stringify(raw),/聊天|秘密|卡名|衣柜|director|A\.png/);
  const a = raw.payload;
  a.climaxCount=a.climax; delete a.climax;
  a.polaroidTier=a.polaroidStyle; delete a.polaroidStyle;
  a.mixPref=a.mix; delete a.mix;
  a.mixPref.sCarriers.reverse();
  a.mixPref.sCarriers.push('folio');
  const q = P.importCode(encode(raw));
  assert.notEqual(q.id,p.id);
  assert.notEqual(q.name,p.name);
  assert.deepEqual(q.payload,p.payload);
  assert.deepEqual(cfg().directorCardProfileMap,{'card:A.png':p.id});
  assert.equal(saves(),0);
  assert.equal(B.capture().count,5);
});

test('畸形、污染键、未知字段、宏、不可见字符、范围与组合全部拒绝',t=>{
  const {P} = env(t);
  const raw = decode(P.exportCode(P.saveCurrent('测试')));
  const codes = ['???',prefix+'a'.repeat(33000),prefix+'!!!!',prefix+'/w==',encode({}),encode({...raw,schemaVersion:2}),
    encode({...raw,sourceGen:1000}),encode({...raw,adapter:'malicious'}),encode({...raw,id:'p_foo'}),encode({...raw,bindings:{}})];
  for (const s of ['{@','@}','{{','}}','\u0000','\n','\u202e']) codes.push(encode({...raw,name:'X'+s}));
  for (const key of ['__proto__','constructor','prototype','dna','wardrobe','chatId','directorUiPrefs']) {
    codes.push(encode({...raw,payload:{...raw.payload,[key]:{polluted:true}}}));
  }
  for (const patch of [{count:'3'},{count:31},{count:-1},{egg:'auto'},{engine:'多格'},{eggCount:6},{climax:16},
    {wardrobeMode:'未知'},{wardrobeGender:'女'},{mix:{sBase:true,sCarriers:['tweet','folio'],sRatio:'4:3'}},
    {mix:{mBase:false,mCarriers:[],mRatio:'3:4'}},{mix:{mBase:true,mCarriers:['bad'],mRatio:'0:0'}}])
    codes.push(encode({...raw,payload:{...raw.payload,...patch}}));
  for (const code of codes) assert.throws(()=>P.importCode(code),code.slice(0,30));
  assert.equal(P.list().length,4);
  assert.equal({}.polluted,undefined);
});

for (const adapter of ['generic','schema-v1']) test(adapter+' 稳定定位，同一条目从后往前合并，控件重排仍安全',t=>{
  const {P,B,settings,saves,F} = env(t);
  const entry = {id:'cfg',name:'配置中心',enabled:true,content:'{@setvar::生图数量::3-4@}\n{@setvar::彩蛋开关::开@}\n{@setvar::彩蛋数量::3@}'};
  const defs = [
    {id:'quantity',type:'count',entryId:'cfg',variable:'生图数量'},
    {type:'toggle',entryId:'cfg',variable:'彩蛋开关',on:'开',off:'关'},
    {type:'count',entryId:'cfg',variable:'彩蛋数量'},
  ];
  const schema = {id:'zhj_director_schema',enabled:false,content:JSON.stringify({version:1,controls:defs})};
  const extra = {id:'detail',name:'【开关】增强细节',enabled:true,content:'效果'};
  const entries = adapter === 'generic'?[entry,extra]:[schema,entry];
  settings.test_context_profiles.当前 = {entries};
  const v = B.capture();
  assert.equal(v.adapter,adapter);
  assert.ok(F.list(v).some(f=>f.controlId === v.controls[0].id));
  const p = P.saveCurrent('外部配置');
  assert.doesNotMatch(JSON.stringify(p),/schema_\d+|gen_switch_|setvar/);
  assert.deepEqual(P.decode(P.exportCode(p)).payload,p.payload);
  const orig = entry.content;
  entry.content = orig.replace('3-4','10').replace('开@','关@').replace('3@','1@');
  const altered = entry.content;
  entries.reverse();
  schema.content = JSON.stringify({version:1,controls:defs.reverse()});
  const r = B.applyProfile(p);
  assert.ok(r.ok,r.message);
  assert.equal(entry.content,orig);
  assert.equal(saves(),1);
  assert.equal(B.applyProfile(p).changed,false);
  assert.equal(saves(),1);
  assert.ok(undo(B).ok);
  assert.equal(entry.content,altered);
  if (adapter === 'generic') {
    entries.push({...extra,id:'second'});
    assert.equal(P.compatibility(p).level,'部分可用');
    const c = B.capture().controls.find(c=>c.variable === '生图数量');
    assert.equal(B.commit(B.capture(),{kind:'ctrl-restore-original',id:c.id}).ok,true);
    assert.match(entry.content,/生图数量::10/);
  } else {
    entry.content=entry.content.replace('生图数量','新张数');
    defs.find(c=>c.id==='quantity').variable='新张数';
    schema.content=JSON.stringify({version:1,controls:defs});
    assert.equal(P.compatibility(p).level,'部分可用');
    assert.equal(B.applyProfile(p).ok,false);
    assert.equal(B.applyProfile(p,{allowPartial:true}).ok,true);
    assert.match(entry.content,/新张数::10@/);
  }
});

test('不迁移自然语言策略和缺定义开关，保留原策略并显示跳过原因',t=>{
  const {P,B,settings} = env(t);
  settings.test_context_profiles.当前={entries:[
    {id:'cfg',enabled:true,content:'{@setvar::生图数量::随剧情决定@}\n{@setvar::彩蛋开关::开@}'},
  ]};
  const p = P.saveCurrent('安全部分');
  assert.equal(p.payload.controls.length,1);
  assert.doesNotMatch(JSON.stringify(p),/随剧情决定/);
  const bad = decode(P.exportCode(p));
  bad.payload.controls[0].value='{@setvar::x::1@}';
  assert.throws(()=>P.importCode(encode(bad)));
  assert.equal(B.capture().controls[0].value,'随剧情决定');
});

test('卡 A→C→未绑定 B 一次恢复原文和本地字段，A→B→A、手动调整与外部修改受保护',t=>{
  const {P,B,ctx,preset,saves,cfg} = env(t);
  const base = structuredClone(preset);
  const go = i=>{ctx.characterId=i;return P.switchCard();};
  P.bind('builtin_daily','card:A.png');
  P.bind('builtin_manga','card:C.png');
  go(0);
  assert.equal(B.capture().mode,'单格_轮换');
  assert.equal(saves(),1);
  go(2);
  assert.equal(B.capture().mode,'多格_纯漫画');
  assert.equal(saves(),2);
  go(1);
  assert.deepEqual(preset,base);
  assert.equal(cfg().directorMix,null);
  assert.equal(saves(),3);
  go(0);go(1);go(0);
  assert.equal(saves(),6);
  B.commit(B.capture(),{kind:'count',value:9});
  ctx.chatId='分支';
  go(0);
  assert.equal(B.capture().count,9);
  assert.match(go(1),/沿用/);
  assert.equal(B.capture().count,9);
  go(0);
  preset.entries[1].content+='\n// 外部编辑';
  const altered = structuredClone(preset);
  assert.match(go(1),/外部/);
  assert.deepEqual(preset,altered);
  ctx.groupId=0;
  assert.equal(P.cardKey(),'group:0');
  delete ctx.groupId;
  ctx.characters.push({...ctx.characters[1]});
  assert.equal(P.cardKey(),'');
  assert.throws(()=>P.bind('builtin_daily'));
});

test('CHAT_CHANGED 合并、旧卡数字不串入新卡，同卡分支不重复，手动优先',async t=>{
  const {P,ctx,change,click,find,saves,B} = await mounted(t);
  const wait = ()=>new Promise(r=>setTimeout(r,240));
  P.bind('builtin_daily','card:A.png');
  P.bind('builtin_manga','card:C.png');
  click(find('step','1'));
  ctx.characterId=0;change();
  ctx.characterId=1;change();
  ctx.characterId=2;change();
  await wait();
  assert.equal(saves(),1);
  assert.equal(B.capture().mode,'多格_纯漫画');
  ctx.chatId='分支';
  change();
  await wait();
  assert.equal(saves(),1);
  ctx.characterId=0;
  change();
  B.commit(B.capture(),{kind:'count',value:12});
  await wait();
  assert.equal(B.capture().count,12);
  assert.equal(saves(),2);
});

test('撤销套用恢复先前自建方案名，只允许撤销一步',t=>{
  const {P,B,preset,saves} = env(t);
  const a = P.saveCurrent('清晨');
  const before = structuredClone(preset);
  assert.ok(B.applyProfile(P.get('builtin_daily')).ok);
  assert.equal(P.current().id,'builtin_daily');
  assert.ok(undo(B).ok);
  assert.deepEqual(preset,before);
  assert.deepEqual(P.current(),{id:a.id,name:'清晨',adjusted:false});
  assert.equal(B.capture().canUndo,false);
  assert.equal(undo(B).ok,false);
  assert.equal(saves(),2);
});

test('绑定卡内自动轮抽仍可在离开时恢复进入前的彩蛋与轮抽序号',t=>{
  const {P,B,preset,cfg,ctx} = env(t);
  ctx.characterId=1;
  const before = structuredClone(preset);
  assert.ok(B.applyCombo(B.capture(),{egg:'开',eggAutoRotate:true,eggMode:'双格手札'},'轮抽').ok);
  const p = P.saveCurrent('自动轮抽');
  assert.ok(undo(B).ok);
  const base = cfg();
  P.bind(p.id,'card:A.png');
  ctx.characterId=0;
  P.switchCard();
  assert.equal(B.rotateEggFrontendIfAuto(),'整页笔记');
  ctx.characterId=1;
  assert.match(P.switchCard(),/恢复原配置/);
  assert.deepEqual(preset,before);
  for (const k of ['directorEggAutoRotate','directorEggRotIdx','directorMix']) assert.deepEqual(cfg()[k],base[k]);
});

test('切卡等待期间外部修改，不自动覆盖新值',async t=>{
  const {P,ctx,change,preset,saves} = await mounted(t);
  P.bind('builtin_manga','card:C.png');
  ctx.characterId=2;
  change();
  preset.entries[1].content += '\n// 外部编辑';
  const before = structuredClone(preset);
  await new Promise(r=>setTimeout(r,240));
  assert.equal(saves(),0);
  assert.match(P.notice,/自动应用已暂停/);
  assert.deepEqual(preset,before);
});

test('轮换四档数量和三种比例，预览、最终配额、单类和最后一项保护一致',t=>{
  const {D,B,preset} = env(t);
  for (const count of [1,3,7,30]) for (const ratio of ['5:2','4:3','3:4']) {
    const mix = {...D.defaultMixPref(21),sRatio:ratio,mRatio:ratio};
    const q = D.buildMixVariablesAndPreview(count,mix,21);
    const r = B.applyCombo(B.capture(),{count,mix},'轮换');
    assert.ok(r.ok,r.message);
    const slots = D.inspect(preset.entries).slots;
    for (const [k,v] of Object.entries(q.vars)) assert.equal(slots.get(k).value,v);
    for (const s of ['s','m']) {
      assert.equal(q[s].carrierCount+q[s].plainCount,count);
      if (count===1) assert.equal(q[s].carrierCount,1);
      if (count===7) assert.equal(q[s].carrierCount,Number(ratio.at(-1)));
      D.changeMix(mix,s,'plain',21);
      assert.equal(D.buildMixVariablesAndPreview(count,mix,21)[s].plainCount,count);
      assert.throws(()=>D.changeMix({...mix},s,'base',21));
      D.changeMix(mix,s,'carriers',21);
      assert.equal(D.buildMixVariablesAndPreview(count,mix,21)[s].carrierCount,count);
    }
  }
});

test('只按明确选择保存本机偏好，支持更新、回撤和重载，分享与导入永不携带偏好',t=>{
  const {P,B,atlas,saves,cfg} = env(t);
  const include = ['wardrobeAutoAudition','wardrobeMinPosts','wardrobeProtectCanonOutfit','materials'];
  const plain = P.saveCurrent('仅画面');
  const a = P.saveCurrent('画面和衣柜',{include});
  assert.equal(plain.localPrefs,undefined);
  assert.deepEqual(a.localPrefs,P.localValues());
  assert.deepEqual(cfg().directorSavedProfiles.at(-1).localPrefs,a.localPrefs);
  assert.throws(()=>P.saveCurrent('未知',{include:['chatId']}));
  const raw = decode(P.exportCode(a));
  assert.deepEqual(raw.payload,plain.payload);
  assert.equal(raw.localPrefs,undefined);
  assert.throws(()=>P.decode(encode({...raw,localPrefs:{materials:true}})));
  assert.throws(()=>P.decode(encode({...raw,payload:{...raw.payload,localPrefs:a.localPrefs}})));
  assert.equal(P.importCode(P.exportCode(a)).localPrefs,undefined);
  atlas.WardrobeCasting.updateConfig({wardrobeAutoAudition:true,wardrobeMinPosts:300,wardrobeProtectCanonOutfit:false});
  assert.ok(B.commit(B.capture(),{kind:'materials'}).ok);
  const changed = P.localValues();
  assert.equal(changed.materials,true);
  assert.equal(P.current().adjusted,true);
  assert.deepEqual(P.diff(a,B.capture()).sort(),Object.values(P.localLabels).sort());
  const r = B.applyProfile(a);
  assert.ok(r.ok,r.message);
  assert.deepEqual(P.localValues(),a.localPrefs);
  assert.equal(P.current().adjusted,false);
  assert.ok(undo(B).ok);
  assert.deepEqual(P.localValues(),changed);
  assert.equal(saves(),0);
  assert.deepEqual(P.update(a.id).localPrefs,changed);
  const restored = cfg();
  assert.equal(P.saveCurrent(a.name,{overwriteId:a.id}).localPrefs,undefined);
  assert.deepEqual(env(t,21,restored).P.get(a.id).localPrefs,changed);
});

test('存储失败仍保留内存可分享，配置读回不冒充成功',t=>{
  const {P,localMap} = env(t);
  globalThis.localStorage.setItem = ()=>{const err = Error('blocked');err.name='SecurityError';throw err;};
  const p = P.saveCurrent('临时');
  assert.equal(P.saved,false);
  assert.equal(P.decode(P.exportCode(p)).name,'临时');
  assert.ok(!localMap.get(configKey).includes('临时'));
});

for (const gen of [14,15,17,18,19,20,21]) {
  const file=(gen===21?'E:/Antigravity/downloads/':'E:/同人图鉴/')+'pri双核全体验'+gen+'.json';
  test('真实双核 '+gen+'：套用、重复零写、撤销、升级提醒',{skip:!fs.existsSync(file)},t=>{
    const {settings,B,P,saves} = env(t);
    P.recommend('builtin_manga');
    const preset = settings.test_context_profiles.当前=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))['pri双核全体验'+gen];
    const before = structuredClone(preset);
    const v = B.capture();
    assert.equal(v.gen,gen);
    assert.equal(v.factory,true);
    const hint = P.upgrade(v);
    assert.equal(hint.factory,true);
    P.dismiss(hint.fingerprint);
    assert.equal(P.upgrade(B.capture()),null);
    const p = P.get('builtin_manga');
    const r = B.applyProfile(p,{allowPartial:true});
    assert.ok(r.ok,r.message);
    gates(preset.entries);
    assert.equal(B.applyProfile(p,{allowPartial:true}).changed,false);
    assert.equal(saves(),1);
    assert.equal(undo(B).ok,true);
    assert.deepEqual(preset,before);
    assert.equal(saves(),2);
  });
}
