import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fixture,pack,body,memoryDb,saveXml } from './helpers/v690-wardrobe.mjs';

function workerScanner(atlas,dataset) {
  let result;
  const self = { postMessage:message => { result = message; } };
  vm.runInNewContext(atlas.INJECTED_SCAN_WORKER_SRC,{ self,performance,TextDecoder });
  const records = atlas.getRecords();
  self.onmessage({ data:{ type:'init',recs:records.map(record => [record[0],record[1],record[2],record[4],record[5]]),
    wtags:records.map(record => record[7]),cids:records.map(record => atlas.computeCanonicalId(record)),volNames:dataset.volumes,uniqueBase:[] } });
  return text => {
    self.onmessage({ data:{ type:'scan',id:9,text,scopeWorks:[],scopeWorkCns:[],scopeExtraEntries:[],scopeMode:'only',
      scopeSingleTrigger:true,blockedIds:[],smartSkinFilter:true } });
    assert.equal(result.type,'scanRes');
    return JSON.parse(JSON.stringify(result.hits));
  };
}

test('3 位熟人连续 10 轮零重复冷读，按最新眼镜与衣服重算，第四人单独入池', async context => {
  const idb = memoryDb(Array.from({ length:22 },(_,index) => body(index)));
  const { W,atlas,key } = fixture(context,{ idb });
  const dataset = pack(22,true);
  for (const record of dataset.records) record[9] = 1 | (1<<9) | (1<<14);
  atlas.buildIndex(dataset);
  W.updateConfig({ wardrobeAutoAudition:true });
  const store = W.createChatStore(key);
  for (const [index,name] of ['春雪','秋霜','夏雨'].entries()) store.roles[name] = W.createRole({ castStatus:'bound',castingPrimaryCid:'cid_'+index,skinSource:'manual' });
  await W.saveChatStore(store);
  const scanText = '春雪、秋霜和夏雨在门口聊天。';
  const first = await W.buildWardrobeRelayPayloadAsync({ scanText });
  assert.deepEqual(first.presentNames,['春雪','秋霜','夏雨']);
  assert.deepEqual(idb.reads,[0,1,2]);
  for (let round = 0; round < 10; round++) {
    const result = await W.buildWardrobeRelayPayloadAsync({ scanText:scanText+round,dnaRecords:{ 春雪:{ 外貌特征:round%2 ? '不戴眼镜' : '眼镜' } } });
    assert.deepEqual(result.pendingNames,[]);
    assert.equal(result.entryText.includes('no eyewear'),Boolean(round%2));
    assert.doesNotMatch(result.entryText,/#C\d|试镜池/);
  }
  await W.parseAndApplyWardrobeSave(saveXml('@save|春雪|base|new coat'));
  assert.match((await W.buildWardrobeRelayPayloadAsync({scanText})).entryText,/new coat/);
  assert.equal(idb.reads.length,3);
  const next = await W.buildWardrobeRelayPayloadAsync({scanText:scanText+'{冬梅}（女，紫发蓝瞳）「久等了」'});
  assert.deepEqual(next.pendingNames,['冬梅']);
  assert.equal(next.presentNames.length,4);
  assert.ok(idb.reads.slice(3).every(idx => idx > 2));
  assert.ok((await W.loadChatStore()).roles.冬梅.castingPrimaryCid);
});

test('缓存、强制完整扫描、真实 Worker 三方逐项一致，含长短重叠与跨楼次级词', async context => {
  const { atlas,key } = fixture(context);
  const dataset = pack(3);
  dataset.records[0].splice(0,3,'小白',['小白'],[]);
  dataset.records[1].splice(0,3,'小白川',['小白川'],[]);
  dataset.records[2].splice(0,3,'雨夜',['雨夜'],['星城']);
  atlas.buildIndex(dataset);
  const worker = workerScanner(atlas,dataset);
  for (const text of ['小白川来了。','小白川与小白走来。','星城的街道。\n\n雨夜出现了。','雨夜出现。','孤独的旅人。']) {
    const options = { chatKey:key,floors:[{ id:8,role:'assistant' },{ id:9,role:'assistant' }] };
    const original = atlas.scanTextForMatches(text);
    const full = await atlas.scanWindow(text,{ ...options,force:true });
    assert.deepEqual(full,original);
    assert.deepEqual(worker(text),original);
    assert.equal(await atlas.scanWindow(text,options),full);
    assert.notEqual(await atlas.scanWindow(text,{ ...options,force:true }),full);
  }
  assert.ok(atlas.scanTextForMatches('星城的街道。\n\n雨夜出现了。').some(item => item.name === '雨夜'));
});

test('编辑、重抽、分支、删楼、切卡、屏蔽、作用域、DIY 与换包均使窗口失效', async context => {
  const { atlas,key } = fixture(context);
  atlas.buildIndex(pack());
  const options = { chatKey:key,floors:[{ id:1,role:'assistant' }],totalFloors:2 };
  let text = '小希早安', previous = await atlas.scanWindow(text,options);
  for (const change of [() => { text = '小希晚安'; },() => { options.floors[0].swipe_id = 2; },
    () => { options.floors[0].branch_id = '分支'; },() => { options.totalFloors--; options.floors[0].id = 0; },
    () => { options.chatKey = 'B'; },() => { options.floors[0].role = 'user'; },() => atlas.setBlockedIds(['cid_0']),
    () => atlas.setBlockedIds([]),() => atlas.setScopeWorks(['work_0']),() => atlas.setScopeMode('home_plus_all'),
    () => atlas.setScopeSingleTrigger(false),() => atlas.setSkipGreeting(false),() => atlas.applyDiyIncrementalUpdate(),() => atlas.buildIndex(pack(3))]) {
    change();
    const next = await atlas.scanWindow(text,options);
    assert.notEqual(next,previous);
    assert.equal(await atlas.scanWindow(text,options),next);
    assert.deepEqual(next,atlas.scanTextForMatches(text));
    previous = next;
  }
});

test('正常扫描按配置楼深，出场独立两楼；窗口命中仍检查衣柜与世界书签名', async context => {
  const { atlas,W,ctx,writes,env } = fixture(context,{ config:{ scanDepth:1,scanRole:'assistant',skipGreeting:true } });
  atlas.buildIndex(pack());
  ctx.chat = [{ mes:'角色4开场' },{ mes:'小希在场' },{ mes:'{秋霜}「来吧」',is_user:true },{ mes:'{春雪}「好」' }];
  await atlas.init(); atlas.toggleModal();
  await atlas.runSync(true);
  assert.deepEqual(atlas.getLastMatched(),[]);
  assert.equal(W.chatSummary().present,2);
  const one = await atlas.getRecentChatPayload(1,'assistant',true,true);
  assert.deepEqual(one.floorIds,[3]);
  assert.deepEqual(one.wardrobeFloors.map(row => row.id),[2,3]);
  const oldCount = writes.length;
  await W.parseAndApplyWardrobeSave(saveXml('@save|春雪|base|blue cape'));
  await atlas.runSync(false);
  assert.ok(writes.length > oldCount && writes.at(-1).some(entry => entry.content.includes('blue cape')));
  const depth = env.doc.getElementById('fg_depth');
  depth.value = '2'; depth.dispatchEvent({type:'change',target:depth});
  for (let step=0; step<30 && !atlas.getLastMatched().length;step++) await new Promise(resolve => setTimeout(resolve,10));
  assert.deepEqual(atlas.getLastMatched().map(item => item.name),['小希']);
});

test('纯原创不查动漫同名，钉选、指定本人、手选长相、DIY、出场照常；切回即恢复', async context => {
  const { atlas,W,ctx,key,writes } = fixture(context,{ config:{ diyCustomChars:[{ name:'自设同伴',cid:'custom::one',content:body(60) }] } });
  atlas.buildIndex(pack(8)); atlas.setPinnedIds(['cid_1']);
  const store = W.createChatStore(key);
  store.storyMode = 'original';
  await W.saveChatStore(store);
  await W.setRoleCanonicalCid('夜星','cid_2');
  await W.bindRoleSkin('隼人',{primaryCid:'cid_3'});
  ctx.chat[1].mes = '小希、夜星、隼人、自设同伴走来。{春雪}「早」';
  await atlas.runSync(true);
  assert.deepEqual(atlas.getLastMatched().map(item => item.cid).sort(),['cid_1','cid_2','custom::one']);
  assert.ok(writes.at(-1).some(entry => entry.content.includes('actor_3') && entry.content.includes('春雪')));
  const next = await W.loadChatStore(); next.storyMode = 'fanwork'; await W.saveChatStore(next);
  await atlas.runSync(false);
  assert.ok(atlas.getLastMatched().some(item => item.name === '小希'));
});

test('旧分片按版本续建，不强制下载；换包后不沿用旧外貌或旧响应', async context => {
  const idb = memoryDb([body(0),body(1)]), { atlas,W,key } = fixture(context,{ idb });
  const dataset = pack(2,true);
  for (const record of dataset.records) record[9] = 1 | (1<<9) | (1<<14);
  atlas.buildIndex(dataset);
  await atlas.CastingMatch.hydrate();
  assert.equal(atlas.CastingMatch.progress.pending,0);
  const count = idb.reads.length;
  assert.equal(count,2);
  atlas.buildIndex(dataset); await atlas.CastingMatch.hydrate();
  assert.equal(idb.reads.length,count);
  await W.bindRoleSkin('春雪',{primaryCid:'cid_0'});
  const snapshot = W.captureCandidateSnapshot(key);
  const changed = pack(2); changed.version = 'new'; changed.records[0][3] = body(0,'男','black');
  atlas.buildIndex(changed);
  assert.equal((await W.readSkins([0])).get(0).genderMask,2);
  assert.equal((await W.parseAndApplyWardrobeSave(saveXml('@save|春雪|base|stale'),key,null,null,snapshot)).applied,false);
});
