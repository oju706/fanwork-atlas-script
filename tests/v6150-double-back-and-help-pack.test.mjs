import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fixture } from './helpers/v690-wardrobe.mjs';
import { mounted } from './helpers/v690-director.mjs';
import { createRealChatu8DomHarness, simulateStChatu8FloorInsertion } from './helpers/chatu8-dom.mjs';

const read = name => fs.readFileSync(new URL(name,import.meta.url),'utf8');
const preset = () => JSON.parse(read('./fixtures/dual32.json'));
const pack = () => JSON.parse(read('../docs/help-pack.json'));
const tick = () => new Promise(resolve => setImmediate(resolve));
const art = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
const disk = 'user/images/fanwork_double_back/db_a.png';
const sns = '<sns_replies>\n@poster|阿叶|@ye|v|刚刚|♡ 20\n@reply|小蓝|看见港口了|♡ 8\n</sns_replies>';
const text = '<polaroid_back>\n@line1|手写字\n</polaroid_back>';
const back = (prompt = 'green coat', scene = 'back view') =>
  '<double_back><back_scene>'+scene+'</back_scene><back_char_1><back_prompt>'+prompt+'</back_prompt><back_centers>{0.500,0.540}</back_centers><back_uc>blur; watermark</back_uc></back_char_1></double_back>';
const image = (i, tail = back(), anchor = '') => '<image><regex>'+anchor+'</regex><size>832x1216</size><prompts><scene_composition>old harbor, scene number '+i+'</scene_composition></prompts>'+tail+'</image>';
const cardOf = (a,i,tail) => ({...a.Chatu8SnsProtocol.extractChatu8ImageBlocks(image(i,tail))[0],id:'d_'+i});
const mock = (t,k,v) => {
  const desc = Object.getOwnPropertyDescriptor(globalThis,k);
  Object.defineProperty(globalThis,k,{value:v,writable:true,configurable:true});
  t.after(() => desc ? Object.defineProperty(globalThis,k,desc) : delete globalThis[k]);
};
function fileReader(t) {
  mock(t,'FileReader',class {
    async readAsDataURL(b) {
      this.result = 'data:'+b.type+';base64,'+Buffer.from(await b.arrayBuffer()).toString('base64');
      this.onload();
    }
  });
}

// 只实现测试使用的 IDB 请求/事务顺序。计数落在数据库边界，能抓到新模块绕过旧 SNS 监控的读盘。
function idb() {
  const tables = new Map(), logs = [], dbs = new Map();
  const events = (op,name) => logs.filter(x => x[0] === op && (!name || x[1] === name)).length;
  const request = result => {
    const r = { result };
    queueMicrotask(() => r.onsuccess?.());
    return r;
  };
  function store(name) {
    if (!tables.has(name)) tables.set(name,new Map());
    const table = tables.get(name);
    return {
      createIndex() {},
      put(v,key) { table.set(key ?? v.key ?? v.id,structuredClone(v)); },
      get(k) { logs.push(['get',name,k]); return request(table.get(k)); },
      delete(k) { table.delete(k); },
      getAll() { logs.push(['all',name]); return request([...table.values()]); },
      index(field) {
        return {getAll(k) {
          logs.push(['index',name,field]);
          const rows = [...table.values()];
          return request(k == null ? rows.sort((a,b) => a[field]-b[field]) : rows.filter(x => x[field] === k));
        }};
      },
    };
  }
  return {tables,logs,events,dbs,open(name,v) {
    logs.push(['open',name,v]);
    const r = {};
    queueMicrotask(() => {
      const fresh = !dbs.has(name);
      const db = r.result = {objectStoreNames:{contains:k=>tables.has(k)},createObjectStore:store,
        close(){ logs.push(['close',name]); },
        transaction(names,mode) {
          logs.push(['tx',name,names,mode]);
          const tx = { objectStore:store };
          queueMicrotask(() => queueMicrotask(() => tx.oncomplete?.()));
          return tx;
        }};
      dbs.set(name,db);
      r.transaction = {objectStore:store};
      if (fresh) r.onupgradeneeded?.();
      r.onsuccess?.();
    });
    return r;
  }};
}
function setup(t, options={}) {
  const h = fixture(t, {config:{enableSnsReplies:true,autoSelectBook:false},...options});
  const {ctx,atlas,env} = h, bus = new Map(), sent = [];
  ctx.eventSource = {
    on(k,f){ if (!bus.has(k)) bus.set(k,new Set()); bus.get(k).add(f); },
    off(k,f){ bus.get(k)?.delete(f); },
    emit(k,p) {
      if (k === 'generate-image-request') sent.push(p);
      return Promise.all([...(bus.get(k)||[])].map(f=>f(p)));
    },
  };
  ctx.getRequestHeaders = () => ({'Content-Type':'application/json','X-CSRF-Token':'test'});
  const S = atlas.Chatu8SnsStore, P = atlas.Chatu8SnsProtocol, D = atlas.Chatu8DoubleImageRuntime;
  const PB = atlas.Chatu8PolaroidBackRuntime, R = atlas.Chatu8SnsRuntime;
  function mount(i, card = cardOf(atlas,i), floor=1) {
    if (card) S.writeMessageCard(ctx,floor,card,{persist:false});
    else card = S.readMessageCards(ctx.chat[floor]).find(c=>c.id==='d_'+i);
    const c = env.makeEl('div'), img = env.makeEl('img');
    c.classList.add('st-chatu8-image-container');
    c.insertBefore = ch => c.appendChild(ch);
    img.src = 'https://example.test/'+i+'.png';
    c.appendChild(img);
    env.doc.body.appendChild(c);
    assert.ok(PB.mountPolaroidBackOnContainer(img,c,card,ctx,floor));
    const api = PB.getStage(c);
    return {api,c,img,card,key:api.double.key,art:c.querySelector('.fg-pb-back-art'),gen:c.querySelector('.fg-db-gen-btn'),info:c.querySelector('.fg-db-info')};
  }
  const reply = (req,src=art) => ctx.eventSource.emit('generate-image-response',{id:req.id,success:!!src,imageData:src});
  return {...h,S,P,D,PB,R,bus,sent,mount,reply};
}

test('v6150 · 仅解析本图 prompts 之后的背面，正文分号不截断，坏尺寸/空角色/编号与坐标拒绝', t => {
  const {P,D} = setup(t);
  const xml = image(1,back('red; hat','night; rain'));
  const d = P.extractChatu8ImageBlocks(xml)[0].doubleBack;
  assert.equal(d.size,'832x1216');
  assert.equal(d.backRequestPrompt,'Scene Composition: night, rain;\nCharacter 1 Prompt: red, hat | centers: {0.500,0.540};\nCharacter 1 UC: blur, watermark;');
  for (const bad of [back(''),back('   '),back('x',''),back().replace('0.540','1.1'),back().replace('0.500','NaN'),
    back().replace('</double_back>',back().slice(back().indexOf('<back_char_1>'))),back('界'.repeat(6000))]) {
    assert.equal(D.parseXml(image(0,bad),'832x1216'),null);
  }
  assert.equal(D.parseXml(back(),'832x1216'),null);
  assert.equal(D.parseXml(xml,'0x0'),null);
  assert.equal(D.parseXml(xml,'8192x8192'),null);
  assert.equal(D.parseXml(image(1,'')+xml,'832x1216'),null);
  assert.equal(P.extractChatu8ImageBlocks(image(0,'').replace('</prompts>',back()+'</prompts>'))[0].doubleBack,null);
  assert.notEqual(D.parseXml(image(1,back('AB C')),'832x1216').backRevision,D.parseXml(image(1,back('A BC')),'832x1216').backRevision);
  const blocks = P.extractChatu8ImageBlocks(image(1,back()+text+sns)+image(2,back()+'<folio_note>\n@cover|note|01|今天|手札|叶\n@upper|抬头|入夜\n@lower|纪事|码头\n</folio_note>')+image(3,'')+back()+sns);
  assert.equal(blocks[0].polaroidBack,null);
  assert.ok(blocks[1].folio && !blocks[1].doubleBack);
  for (const i of [0,2]) {
    assert.ok(blocks[i].doubleBack);
    assert.equal(blocks[i].sns.poster.name,'阿叶');
    assert.equal(blocks[i].sns.replies.length,1);
    assert.equal(blocks[i].sns.replies[0].text,'看见港口了');
    assert.doesNotMatch(blocks[i].canonicalTag,/green coat/);
  }
  assert.ok(P.extractChatu8ImageBlocks(image(2,back('a'))+image(2,back('b'))).every(x=>x.ambiguous));
});

test('v6150 · 38 卡持久化、分支与背面版本隔离，原画复挂继承硬盘路径', t => {
  const {atlas,ctx,S,mount} = setup(t), msg = ctx.chat[1];
  msg.swipe_info = [{},{}];
  for(let i=0;i<38;i++) S.writeMessageCard(ctx,1,cardOf(atlas,i,i===8?back()+sns:back()));
  let cards = S.readMessageCards(msg);
  assert.equal(cards.length,38);
  assert.ok(cards.every(c=>c.skeletonDigest && c.doubleBack));
  assert.equal(cards[8].sns.poster.name,'阿叶');
  assert.equal(cards[8].sns.replies.length,1);
  const a = mount(0,null);
  a.card.doubleBack.imgPath = disk+'?v=1';
  S.writeMessageCard(ctx,1,a.card);
  assert.equal(mount(0,null).card.doubleBack.imgPath,disk+'?v=1');
  assert.equal(mount(0,null).key,a.key);
  msg.swipe_id = 1;
  assert.equal(S.readMessageCards(msg).length,0);
  const b = mount(0);
  assert.notEqual(b.key,a.key);
  assert.ok(!a.api.double.live());
  msg.swipe_id = 0;
  assert.equal(S.readMessageCards(msg)[0].doubleBack.imgPath,disk+'?v=1');
  const d = mount(0,cardOf(atlas,0,back('changed')));
  assert.notEqual(a.key,d.key);
  assert.equal(d.card.doubleBack.imgPath,'');
  assert.equal(S.readMessageCards(msg).length,38);
  assert.doesNotMatch(JSON.stringify(msg.extra),/base64|blob:|backRequestPrompt/);
});

test('v6150 · 200 卡冷挂载与复挂零 IDB 零图片请求，翻面才合并读库，坏路径回退与跨标签关闭', async t => {
  const db = idb(), {atlas,D,ctx,mount,PB} = setup(t,{idb:db});
  const cards = [];
  for (let i=0;i<200;i++) {
    ctx.chat[i+2] = {mes:'楼层'+i};
    const card = cardOf(atlas,i);
    if (i===1) card.doubleBack.imgPath = disk;
    cards.push(mount(i,card,i+2));
  }
  for (const {c,img,card,art} of cards) {
    assert.ok(PB.mountPolaroidBackOnContainer(img,c,card,ctx,2+Number(card.id.slice(2))));
    assert.ok(!art.src);
  }
  assert.equal(db.logs.length,0);
  const a = cards[0];
  await Promise.all([a.api.reveal(),a.api.reveal(),D.getBackImage(a.key)]);
  assert.equal(db.events('open'),1);
  assert.equal(db.events('tx'),1);
  assert.equal(db.events('get','back_images'),1);
  await a.api.reveal();
  assert.equal(db.events('get','back_images'),1);
  const b = cards[1];
  await b.api.reveal();
  assert.equal(b.art.src,disk);
  assert.equal(db.events('tx'),1);
  b.art.onerror();
  await tick();
  assert.equal(db.events('get','back_images'),2);
  assert.equal(b.gen.textContent,'生成背面画面');
  assert.ok(!b.gen.disabled);
  db.dbs.get('ST_Fanwork_DoubleBack_DB').onversionchange();
  assert.equal(db.events('close'),1);
  await D.getBackImage('no');
  assert.equal(db.events('open'),2);
});

test('v6150 · 原 PNG 不转码，blob 原样上传，重画同名覆盖、刷新短路径并持久化', async t => {
  const {S,ctx,mount,reply,sent,D,atlas} = setup(t,{idb:idb()});
  fileReader(t);
  const uploads = [];
  mock(t,'fetch',async (url,opts)=>{
    if (url === 'blob:original') return {blob:async()=>new Blob([Uint8Array.of(1,2,3)],{type:'image/jpeg'})};
    uploads.push({url,...opts,body:JSON.parse(opts.body)});
    return {ok:true,json:async()=>({path:disk})};
  });
  const a = mount(1);
  await a.api.reveal();
  a.gen.click();
  assert.equal(sent.length,1);
  await reply(sent[0]);
  assert.equal(uploads.length,1);
  const first = uploads[0];
  assert.equal(first.url,'/api/images/upload');
  assert.equal(first.method,'POST');
  assert.deepEqual(first.headers,ctx.getRequestHeaders());
  assert.deepEqual(first.body,{image:art.split(',')[1],format:'png',ch_name:'fanwork_double_back',filename:first.body.filename});
  assert.match(first.body.filename,/^db_[a-z0-9]+$/);
  const url1 = a.art.src;
  assert.ok(url1.startsWith(disk+'?v='));
  assert.equal(a.gen.textContent,'重画背面');
  assert.equal(S.readMessageCards(ctx.chat[1])[0].doubleBack.imgPath,url1);
  await new Promise(resolve => setTimeout(resolve,3));
  a.gen.click();
  await reply(sent[1]);
  assert.equal(uploads[1].body.filename,first.body.filename);
  assert.notEqual(a.art.src,url1);
  assert.equal(S.readMessageCards(ctx.chat[1])[0].doubleBack.imgPath,a.art.src);
  assert.doesNotMatch(JSON.stringify(ctx.chat),/base64|iVBOR/);
  await D.upload('blob:original',a.key,ctx);
  assert.equal(uploads[2].body.image,'AQID');
  assert.equal(uploads[2].body.format,'jpeg');
  const other = mount(1,cardOf(atlas,1,back('other')));
  assert.notEqual(other.key,a.key);
});
function canvas(h, wrong=false) {
  const doc = h.env.doc, create = doc.createElement;
  const formats = [];
  doc.createElement = tag => {
    const el = create(tag);
    if (tag==='img') Object.assign(el,{naturalWidth:2048,naturalHeight:1024,decode:async()=>{}});
    if (tag==='canvas') Object.assign(el,{getContext:()=>({drawImage(){}}),toBlob(cb,type) {
      formats.push(type);
      queueMicrotask(()=>cb(new Blob(['original'],{type:wrong && type==='image/webp'?'image/png':type})));
    }});
    return el;
  };
  return formats;
}
test('v6150 · 上传失败才异步压 WebP，校验 MIME 后降级 JPEG，图片库异常退回内存',async t=>{
  const db = idb(), h=setup(t,{idb:db});
  const {mount,sent,reply,D}=h;
  mock(t,'fetch',async()=>({ok:false,status:403}));
  const formats=canvas(h);
  const c=mount(1);
  await c.api.reveal();
  c.gen.click();
  await reply(sent[0]);
  assert.deepEqual(formats,['image/webp']);
  assert.equal(db.tables.get('back_images').get(c.key).type,'image/webp');
  assert.match(c.art.src,/^blob:/);
  assert.equal(c.card.doubleBack.imgPath,'');
  const jpeg=canvas(h,true);
  assert.equal((await D.compress(art)).type,'image/jpeg');
  assert.deepEqual(jpeg,['image/webp','image/jpeg']);
  db.dbs.get('ST_Fanwork_DoubleBack_DB').transaction=()=>{throw Error('private');};
  const b=new Blob(['cached'],{type:'image/webp'});
  await D.putBackImage('memory',b);
  assert.equal(await D.getBackImage('memory'),b);
  h.PB.unmountPolaroidBackFromContainer(c.c);
  assert.equal(c.art.onerror,null);
});
test('v6150 · 120 张与 28 MiB 双上限按最后读取淘汰，整库扫描只读轻量元数据',async t=>{
  const db=idb(), {D}=setup(t,{idb:db}), small=new Blob(['test'],{type:'image/webp'});
  for(let i=0;i<120;i++) await D.putBackImage('k'+i,small);
  const table=db.tables.get('back_images');
  const old=db.tables.get('back_meta').get('k0').lastAccess;
  await D.getBackImage('k0');
  assert.ok(db.tables.get('back_meta').get('k0').lastAccess>old);
  await D.putBackImage('k120',small);
  assert.equal(table.size,120);
  assert.ok(table.has('k0') && !table.has('k1'));
  const big=new Blob([new Uint8Array(15*1024*1024)],{type:'image/jpeg'});
  await D.putBackImage('a',big);
  await D.putBackImage('b',big);
  assert.deepEqual([...table.keys()],['b']);
  assert.equal(db.events('all','back_images'),0);
  assert.equal(db.events('index','back_images'),0);
  await assert.rejects(D.putBackImage('giant',new Blob([big,big])),/过大/);
  assert.equal(table.size,1);
});

test('v6150 · 串行队列、捕获阶段隔离、四轮扫楼旁路、重复响应与切聊天/卸载清理',async t=>{
  const {atlas,env,ctx,mount,sent,reply,bus,R,PB}=setup(t);
  const {patchDoc}=createRealChatu8DomHarness(env);
  const dom=patchDoc(env.doc,env.doc.documentElement);
  const create=env.doc.createElement;
  env.doc.createElement=tag=>dom.attach(create(tag));
  let scans=0;
  const original=R._onGenerateImageResponse;
  R._onGenerateImageResponse=p=>{scans++;original(p);};
  atlas.installChatu8PreGenGate();
  const a=mount(1),b=mount(2),c=mount(3);
  await Promise.all([a.api.reveal(),b.api.reveal(),c.api.reveal()]);
  const trigger=env.doc.createElement('button');
  trigger.textContent='重画';
  a.c.appendChild(trigger);
  assert.equal(atlas.isChatu8TriggerButton(trigger),true);
  assert.equal(atlas.isChatu8TriggerButton(a.gen),false);
  const rt=atlas.moyutaiGetRuntime();
  rt.sandboxBorrowed=true;
  a.gen.click(); b.gen.click(); a.gen.click();
  assert.equal(sent.length,0);
  rt.sandboxBorrowed=false;
  c.gen.click();
  assert.equal(sent.length,1);
  assert.ok(sent[0].__fgBackImageReq && /^fg_db_/.test(sent[0].id));
  assert.equal(sent[0].width,832);
  assert.equal(sent[0].height,1216);
  assert.match(b.gen.textContent,/排队/);
  await Promise.all([reply(sent[0],null),reply(sent[0],null)]);
  assert.equal(sent.length,2);
  assert.equal(scans,0);
  assert.equal(bus.get('generate-image-response').size,1);
  assert.match(a.info.textContent,/失败/);
  PB.unmountPolaroidBackFromContainer(b.c);
  await tick();
  assert.equal(sent.length,3);
  R._onChatChanged();
  await reply(sent[2],null);
  assert.equal(bus.get('generate-image-response').size,0);
  assert.equal(scans,0);
  await ctx.eventSource.emit('generate-image-response',{id:'front'});
  assert.equal(scans,1);
  assert.equal(c.gen.disabled,false);
  const fail=mount(9);
  await fail.api.reveal();
  ctx.eventSource.emit=()=>Promise.reject(Error('emit failed'));
  fail.gen.click();
  await tick();
  assert.equal(fail.gen.disabled,false);
  assert.match(fail.info.textContent,/emit failed/);
  assert.equal(bus.get('generate-image-response').size,0);
  ctx.eventSource.on=undefined;
  fail.gen.click();
  assert.match(fail.info.textContent,/未连接/);
});
test('v6150 · 超时释放订阅，晚到的响应不得回写其他分支',async t=>{
  const {mount,sent,reply,ctx,bus}=setup(t);
  let timeout;
  const timer=globalThis.setTimeout;
  mock(t,'setTimeout',(fn,ms,...args)=>ms===180000?(timeout=fn,0):timer(fn,ms,...args));
  const c=mount(0);
  await c.api.reveal();
  c.gen.click();
  assert.equal(typeof timeout,'function');
  timeout();
  assert.match(c.info.textContent,/180/);
  assert.equal(bus.get('generate-image-response').size,0);
  c.gen.click();
  ctx.chat[1].swipe_id=3;
  await reply(sent[1]);
  assert.equal(c.card.doubleBack.imgPath,'');
  assert.equal(bus.get('generate-image-response').size,0);
});
test('v6150 · 原生展开保留未激活宏，预设缺失、重名、畸形、错误位置在 emit 之前阻止',async t=>{
  const {atlas,ctx,mount,sent,reply,D}=setup(t);
  const conf=ctx.extensionSettings['st-chatu8']={worldBookConfig:{},characterPresets:{c:{nameEN:'Ana Maria|Amber'}},outfitPresets:{o:{nameCN:'大衣|风衣'}}};
  const ch='$'+'{"name":"ANA-Maria","angle":"from behind"}$', coat='$'+'{"name":"风衣","upperBody":"visible"}$';
  const c=mount(1,cardOf(atlas,1,back(ch+', '+coat)));
  await c.api.reveal();
  c.gen.click();
  assert.equal(sent.length,1);
  assert.ok(sent[0].prompt.includes(ch+', '+coat));
  await reply(sent[0],null);
  conf.outfitPresets.x={nameCN:'风衣'};
  c.gen.click();
  assert.match(c.info.textContent,/重名/);
  conf.outfitPresets={};
  c.gen.click();
  assert.match(c.info.textContent,/找不到服装预设/);
  conf.characterPresets={};
  c.gen.click();
  assert.match(c.info.textContent,/找不到角色预设/);
  assert.equal(sent.length,1);
  for (const s of ['${bad}$','${"name": ""}$','${"angle":"side"}$','${"name":"a"}','${}$'])
    assert.throws(()=>D.preflight('Character 1 Prompt: '+s,ctx),/格式/);
  assert.throws(()=>D.preflight('Scene Composition: '+ch,ctx),/格式/);
  assert.throws(()=>D.preflight('Character 1 UC: '+ch,ctx),/格式/);
});

test('v6150 · 同段头插三图倒序，双面与 SNS 共存，原画重画、复扫及背图 load 隔离',async t=>{
  const db=idb(), {R,P,S,env,PB,ctx,atlas}=setup(t,{idb:db});
  const {patchDoc}=createRealChatu8DomHarness(env);
  const dom=patchDoc(env.doc,env.doc.documentElement);
  const mes=dom.makeEl('div'),mesText=dom.makeEl('div');
  mes.classList.add('mes'); mes.setAttribute('mesid','1');
  mesText.classList.add('mes_text'); mes.appendChild(mesText); env.doc.body.appendChild(mes);
  const anchors=['海港灯火通明','旅人来到码头','看见篝火燃起'];
  const xml=anchors.map((s,i)=>image(i,back('coat '+i)+(i===1?sns:''),s)).join('');
  ctx.chat[1].mes=anchors.join('。');
  const blocks=P.extractChatu8ImageBlocks(xml);
  const slots=simulateStChatu8FloorInsertion({dom,mesText,paragraphs:[ctx.chat[1].mes],xmlItems:blocks.map((b,i)=>({regex:anchors[i],rawLink:'image###'+b.canonicalTag+'###'}))});
  assert.deepEqual(mes.querySelectorAll('button.image-tag-button').map(b=>b.dataset.link),slots.map(s=>s.btn.dataset.link).reverse());
  R.start();
  await ctx.eventSource.emit('ch-llm-image-gen-request',{id:'triple',floorId:1});
  await ctx.eventSource.emit('ch-llm-image-gen-response',{id:'triple',success:true,data:{reply:xml}});
  R.sweepKnownSnsFloors();
  const rendered=slots.map(s=>s.renderImage());
  R.sweepKnownSnsFloors();
  assert.equal(S.readMessageCards(ctx.chat[1]).length,3);
  for (const [i,r] of rendered.entries()) {
    assert.equal(r.container.classList.contains('fg-sns-bound'),i===1);
    assert.equal(PB.getStage(r.container).rev,blocks[i].doubleBack.backRevision);
  }
  const r=rendered[0], before=PB.getStage(r.container);
  r.img.src='redrawn.png';
  assert.ok(R.resolveAndMountImg(r.img));
  assert.equal(PB.getStage(r.container).double.key,before.double.key);
  const count=R.getStats().domScans;
  R.sweepKnownSnsFloors();
  assert.equal(R.getStats().domScans,count);
  const backImg=r.container.querySelector('.fg-pb-back-art');
  assert.equal(R.resolveAndMountImg(backImg),false);
  env.doc.dispatchEvent({type:'load',target:backImg});
  assert.equal(db.events('open','ST_Fanwork_DoubleBack_DB'),0);
  assert.equal(atlas.Chatu8SnsRuntime.getStats().mounts,3);
});

const apply = plan => { for(const c of plan.changes) c.item[c.key]=c.value; };
const doublePref = {backCardMode:'double',doubleBackMaxCount:2,eggDoubleBack:true,eggDoubleFlavor:'tarot'};
const eggKey = '彩蛋形式与前端互动专规';
const mixKey = '单格轮换前端附加协议';
const univ = '通用画外互动挂件协议';

test('v6150 · 真实 32 门控夹具，14 模式 × 气泡 × 彩蛋 × ToolCall 共 112 组，正片仅一条生效协议',t=>{
  const {atlas}=setup(t), D=atlas.DirectorDualCore;
  const original=preset();
  assert.equal(original.length,113);
  assert.equal(D.inspect(original).state.repairs,0);
  for(const x of original.slice(47,50)) {
    assert.doesNotMatch(x.content,/getvar::/);
    assert.match(x.content,/double_back/);
  }
  let combos=0;
  for(const m of D.MODES) for(const bubble of ['关','开']) for(const egg of ['关','开']) for(const toolCallGuide of [true,false]){
    const entries=structuredClone(original);
    const t0=D.inspect(entries);
    apply(D.planBatch(t0,{mode:m.key,egg,bubble,toolCallGuide},{v23:D.normalizeV23Pref(doublePref),forceUniversal:true,forceEgg:true}));
    const next=D.inspect(entries), slot=k=>next.slots.get(k).value;
    assert.equal(next.state.gen,32);
    assert.equal(next.state.repairs,0);
    assert.equal(next.state.activeEntries,toolCallGuide?46:39);
    assert.equal(slot('生图数量'),'7');
    const effective=entries.filter(x=>x.enabled).map(x=>x.content.replace(/\{@getvar::([^@]+)@\}/g,(_,k)=>next.slots.get(k)?.value || '')).slice(1).join('\n');
    const ok=m.engine==='单格' && m.key!=='单格_手札';
    assert.equal((effective.match(/【正片双面】/g)||[]).length,ok?1:0,m.key+'/'+bubble);
    assert.equal(slot(univ).includes('<double_back>'),ok);
    assert.equal(slot(eggKey).includes('<double_back>'),egg==='开');
    if (m.engine==='多格') assert.doesNotMatch(slot('多格轮换前端附加协议'),/double_back/);
    combos++;
  }
  assert.equal(combos,112);
});

test('v6150 · #00 不暗改，关总字单载体开时两个通道都写，混排配额随模式、张数更新，旧偏好迁移',t=>{
  const {atlas}=setup(t), D=atlas.DirectorDualCore, entries=preset();
  const pref=D.normalizeV23Pref({...doublePref,doubleBackMaxCount:30,carrierTextMap:{polaroid:'on'},snsAttachmentScope:'all'});
  assert.equal(D.normalizeV23Pref({polaroidBackScope:'off'}).backCardMode,'off');
  assert.equal(D.normalizeV23Pref({polaroidBackScope:'all'}).backCardMode,'text');
  assert.equal(D.capabilities(31).doubleBack,false);
  assert.doesNotMatch(D.buildUniversalAttachmentProtocol(pref,'开','单格_纯插图',31),/double_back/);
  assert.doesNotMatch(D.buildEggFrontendVars('纯画作','开',1,'轻小表情',pref,0,{},31)[eggKey],/double_back/);
  const step=(payload,opts={})=>{
    apply(D.planBatch(D.inspect(entries),payload,{v23:pref,...opts}));
    return D.inspect(entries);
  };
  const initial=step({bubble:'关',carrierTextMap:{polaroid:'on'}},{forceUniversal:true});
  assert.equal(initial.state.count,7);
  assert.equal(entries[50].enabled,true);
  assert.equal(entries[51].enabled,false);
  for (const k of [univ,mixKey]) {
    assert.match(initial.slots.get(k).value,/最多 7 张/);
    assert.match(initial.slots.get(k).value,/<double_back>/);
    assert.doesNotMatch(initial.slots.get(k).value,/<polaroid_back>|<sns_replies>/);
  }
  const smaller=step({count:3});
  assert.equal(smaller.state.count,3);
  for (const k of [univ,mixKey]) assert.match(smaller.slots.get(k).value,/最多 3 张/);
  const no=step({mode:'多格_纯漫画'});
  assert.doesNotMatch(no.slots.get(univ).value,/double_back/);
  const lim=(base,ids)=>D.computeCleanSingleSlotBounds(7,'单格_轮换',{...D.defaultMixPref(32),sBase:base,sCarriers:ids});
  assert.deepEqual(lim(false,['folio']),{minClean:0,maxClean:0});
  assert.deepEqual(lim(true,['folio']),{minClean:4,maxClean:4});
  assert.deepEqual(lim(true,['folio','postcard']),{minClean:5,maxClean:6});
  assert.deepEqual(D.computeCleanSingleSlotBounds(4,'单格_轮换',{...D.defaultMixPref(32),sBase:false,sCarriers:['polaroid','adv','magazine','folio']}),{minClean:3,maxClean:3});
  assert.deepEqual(D.computeCleanSingleSlotBounds(4,'单格_轮换',{...D.defaultMixPref(32),sBase:true,sCarriers:['polaroid','funframe']}),{minClean:4,maxClean:4});
  assert.deepEqual(lim(false,['movie','postcard','funframe','adv','magazine','tweet']),{minClean:7,maxClean:7});
  assert.deepEqual(lim(true,[]),{minClean:7,maxClean:7});
});

test('v6150 · 多格彩蛋独立启用双面，统一/轮换/混抽/逐张指定仅干净槽位附加',t=>{
  const {atlas}=setup(t), D=atlas.DirectorDualCore;
  const list=['纯画作','番外推文','电影黑边','分格小漫','拍立得'];
  for(const mode of ['unified','rotate','pool_shuffle','per_egg']) {
    const v23=D.normalizeV23Pref({...doublePref,eggAssignMode:mode,eggUnifiedCarrier:'明信片',eggPoolCarriers:list,eggPerSlotCarriers:list});
    const entries=preset();
    apply(D.planBatch(D.inspect(entries),{mode:'多格_轮换',eggCount:5,bubble:'关'},{v23,forceEgg:true,forceUniversal:true,rotIdx:2}));
    const target=D.inspect(entries),rule=target.slots.get(eggKey).value;
    assert.doesNotMatch(target.slots.get(univ).value,/double_back/);
    assert.equal((rule.match(/<double_back>/g)||[]).length,['rotate','unified'].includes(mode)?1:4);
    for (const line of rule.split('\n').filter(s=>s.includes('<double_back>'))) {
      assert.match(line,/tarot/);
      assert.doesNotMatch(line,/直接闭合|无附加前端块/);
    }
    assert.equal(target.state.count,7);
  }
  for (const {key} of D.EGG_CARRIER_CATALOG) {
    const pref={...doublePref,eggUnifiedCarrier:key};
    const rule=D.buildEggFrontendVars(key,'开',3,'轻小表情',pref)[eggKey];
    assert.equal(rule.includes('<double_back>'),!['分格小漫','双格手札','整页笔记'].includes(key),key);
  }
});

test('v6150 · 导演台修复过期协议，实时预算与显式设为 4 张进入标准撤销记录',async t=>{
  const h=await mounted(t,32,{directorV23:doublePref});
  h.preset.entries=preset();
  h.preset.entries[0].content=h.preset.entries[0].content.replace(h.D.UNIVERSAL_ATTACH_DEFAULT,'旧版挂件协议');
  h.tab('director');
  const view=h.B.capture(), state=()=>h.D.inspect(h.preset.entries);
  assert.equal(view.count,7);
  assert.match(state().slots.get(univ).value,/double_back/);
  assert.ok(h.byId('fg_card_visual_attach'));
  assert.match(h.label('dbHint'),/正片 7 张（挑 2 张配背面）｜彩蛋 1 张（彩蛋背面 1 张）.*首轮画正面 8 张、预写背面 3 张（共 11 份提示词）.*消耗生图额度/);
  h.click('v23-doubleBackMaxCount','1');
  assert.equal(state().state.count,7);
  assert.match(h.label('dbHint'),/预写背面 2 张/);
  assert.ok(!h.find('count','4').hidden);
  h.click('count','4');
  assert.equal(state().state.count,4);
  assert.ok(h.find('count','4').hidden);
  h.click('ctrl-undo');
  assert.equal(state().state.count,7);
  h.click('v23-backCardMode','off');
  assert.doesNotMatch(state().slots.get(univ).value,/double_back|polaroid_back/);
  assert.match(state().slots.get(eggKey).value,/double_back/);
});

test('v6150 · 外挂说明 33 合 31，mech 拆行、衣柜合并、恶意正文与标题均转义，支持搜索',async t=>{
  const data=pack();
  const h=await mounted(t,32);
  const L=h.atlas.GuidePackLoader, catalog=h.atlas.DirectorHelp.HELP_CATALOG;
  const keys=catalog.map(h=>h.key);
  assert.equal(Object.keys(data.directorHelp).length,33);
  const evil='<img src=x onerror=alert(1)>';
  Object.assign(data.directorHelp.overview,{mech:'第一行\n第二行',title:evil,icon:evil,cat:evil,short:evil});
  data.guideModules[0].items[0].body=evil;
  data.directorHelp.unknown={key:'other'};
  mock(t,'fetch',async()=>({ok:true,json:async()=>data}));
  await tick();
  await L.load();
  assert.deepEqual(catalog.map(h=>h.key),keys);
  assert.equal(keys.length,31);
  assert.ok(catalog.every(h=>Array.isArray(h.mech)&&h.mech.length));
  assert.deepEqual(catalog[0].mech,['第一行','第二行']);
  assert.notEqual(catalog[0].cat,evil);
  assert.notEqual(catalog[0].short,evil);
  const extra=catalog.find(h=>h.key==='ctrl_wardrobe_mode').mech;
  assert.ok(extra.includes(data.directorHelp.ctrl_lingerie.title) && extra.includes(data.directorHelp.ctrl_peek_quota.title));
  h.click('help','overview');
  const dialog=h.byId('fg_director_help');
  assert.ok(!dialog.innerHTML.includes(evil));
  assert.match(dialog.innerHTML,/&lt;img/);
  const results=h.byId('fg_guide_results'),field=h.byId('fg_guide_search');
  assert.ok(!results.innerHTML.includes(evil));
  assert.match(results.innerHTML,/&lt;img/);
  field.value='塔罗'; field.dispatchEvent({type:'input'});
  assert.match(results.innerHTML,/双面/);
  assert.doesNotMatch(results.innerHTML,/新手必看/);
  assert.equal(L.applyToCatalog({...data,version:'past'}),false);
  assert.equal(L.applyToCatalog({...data,schema:'bad'}),false);
});
test('v6150 · 本地直读优先，IDB 版本校验，离线异常保留同步说明目录',async t=>{
  const db=idb(), {atlas}=setup(t,{idb:db}), L=atlas.GuidePackLoader;
  let requests=0;
  mock(t,'fetch',async url=>{requests++;assert.match(String(url),/docs\/help-pack.json/);return {ok:true,json:async()=>pack()};});
  assert.equal((await L.load()).version,'6.15.12-p37');
  await tick();
  const row=db.tables.get('meta_cache').get('guide');
  assert.equal(row.scriptVer,'6.15.12');
  assert.equal(row.packVer,row.pack.version);
  assert.equal(db.events('get','meta_cache'),0);
  await L.load();
  assert.equal(requests,1);
});
for (const stale of ['','scriptVer','packVer']) test('v6150 · 说明包断网回退，缓存校验 '+(stale||'有效命中'),async t=>{
  const db=idb(),{atlas}=setup(t,{idb:db});
  const p=pack(), row={scriptVer:'6.15.12',packVer:p.version,checkedAt:Date.now(),pack:p};
  if(stale) row[stale]='old';
  db.tables.set('meta_cache',new Map([['guide',row]]));
  let remoteTried=0;
  mock(t,'location',{origin:'http://127.0.0.1:8000'});
  mock(t,'fetch',async url=>{ if (/https?:\/\//.test(String(url))) remoteTried++; throw Error('offline'); });
  const result=await atlas.GuidePackLoader.load();
  await tick();
  // 跨补丁小版本（scriptVer 变化）允许离线优雅复用有效 p32 缓存并触发后台热更；packVer 不匹配才拒用
  assert.equal(!!result, stale !== 'packVer');
  if (stale === 'scriptVer') assert.ok(remoteTried >= 1);
  assert.equal(db.events('get','meta_cache'),1);
  assert.equal(atlas.DirectorHelp.HELP_CATALOG.length,31);
});
test('v6150 · 藏品相册保存未生成、硬盘和 LRU 独立快照，详情双向切换',async t=>{
  const db=idb(), {atlas,mount,env,D}=setup(t,{idb:db});
  fileReader(t);
  const V=atlas.Chatu8BoundVault;
  const a=mount(1), b=mount(2,cardOf(atlas,2,back()+sns)), c=mount(3);
  b.card.doubleBack.imgPath=disk+'?v=9';
  await D.putBackImage(c.key,new Blob(['independent'],{type:'image/webp'}));
  for(const x of [a,b,c]) await V.collectDouble(x.card,x.img,env.makeEl('button'));
  const rows=await V.listCards();
  assert.equal(rows.length,3);
  const get=i=>rows.find(r=>r.cardId==='d_'+i);
  assert.equal(get(1).backImgUrl,'');
  assert.equal(get(2).backImgUrl,disk+'?v=9');
  assert.match(get(2).rawFrontendXml,/阿叶/);
  assert.match(get(3).backImgUrl,/^data:image\/webp;base64,/);
  db.tables.get('back_images').clear();
  assert.ok((await V.listCards()).find(r=>r.cardId==='d_3').backImgUrl);
  await atlas.Chatu8FolioRuntime.openBoundAlbumModal();
  const body=env.doc.getElementById('fg_album_body');
  const cards=body.firstChild.children;
  const item=cards.find(x=>x.innerHTML.includes('https://example.test/3.png'));
  assert.match(item.innerHTML,/🔄 双面/);
  item.click();
  await tick();
  const stage=env.doc.getElementById('fg_album_body').firstChild;
  const flip=stage.querySelectorAll('button').find(x=>x.textContent==='🔄 查看背面插画');
  assert.ok(flip);
  flip.click();
  assert.equal(flip.textContent,'↩ 查看正面原画');
  assert.equal(stage.children[2].src,get(3).backImgUrl);
  assert.ok(stage.children[1].hidden);
  flip.click();
  assert.ok(!stage.children[1].hidden && stage.children[2].hidden);
});

test('v6150 · 新模块与翻面样式禁止高开销样式和聊天输入框耦合',()=>{
  for (const file of ['chatu8-double-image','chatu8-polaroid-back']) for (const ext of ['js','css'])
    assert.doesNotMatch(read('../src/integrations/'+file+'.'+ext),/backdrop-filter|font-weight:\s*650|preserve-3d|rgba\s*\(|send_textarea/i);
});

test('v6150 · 红队回归：iframe topWin.fetch 上传、普通 $ 放行、换行压平、CDN 镜像回退、先藏后画补录背面与预算兜底',async t=>{
  const db = idb(), {atlas,ctx,mount,reply,sent,D,P} = setup(t,{idb:db});
  fileReader(t);
  // 1) 换行压平 + 普通美元符号不误杀
  const nlXml = image(1, back('price tag $5,\nstanding', 'neon $100 sign,\nnight'));
  const parsed = P.extractChatu8ImageBlocks(nlXml)[0].doubleBack;
  assert.equal(parsed.backRequestPrompt.split('\n').length, 3);
  assert.doesNotThrow(() => D.preflight(parsed.backRequestPrompt, ctx));
  // 2) image/jpg 归一 jpeg + 自动补 Content-Type + 源码确认 topWin.fetch 优先
  const uploads = [];
  mock(t, 'fetch', async (url, opts) => {
    uploads.push({ url, headers: opts.headers, body: JSON.parse(opts.body) });
    return { ok: true, json: async () => ({ path: disk }) };
  });
  ctx.getRequestHeaders = () => ({ 'X-CSRF-Token': 'csrf-only' });
  const upPath = await D.upload('data:image/jpg;base64,AQID', 'k_jpg', ctx);
  assert.ok(upPath.startsWith(disk + '?v='));
  assert.equal(uploads[0].body.format, 'jpeg');
  assert.equal(uploads[0].headers['Content-Type'], 'application/json');
  assert.equal(uploads[0].headers['X-CSRF-Token'], 'csrf-only');
  assert.match(read('../src/integrations/chatu8-double-image.js'), /typeof topWin\?\.fetch === 'function'/);
  assert.match(read('../src/integrations/chatu8-double-image.css'), /\.fg-db-dock-back/);
  assert.doesNotMatch(read('../src/integrations/chatu8-double-image.css'), /\.fg-db-tag/);
  // 3) 先收藏（未画背面），底栏收藏按钮文案同步，随后生成背面自动补写相册 backImgUrl
  const c = mount(5);
  assert.equal(c.c.querySelector('.fg-db-tag'), null);
  const star = c.c.querySelector('.fg-db-star-btn');
  star.click();
  await tick(); await tick(); await tick();
  assert.equal(star.textContent, '⭐ 已藏');
  let savedRow = (await atlas.Chatu8BoundVault.listCards()).find(r => r.cardId === 'd_5');
  assert.equal(savedRow.backImgUrl, '');
  assert.equal(savedRow.isDoubleBack, true);
  await c.api.reveal();
  c.gen.click();
  await reply(sent[0]);
  await tick(); await tick(); await tick();
  savedRow = (await atlas.Chatu8BoundVault.listCards()).find(r => r.cardId === 'd_5');
  assert.ok(savedRow.backImgUrl.startsWith(disk + '?v='));
  // 二次点击取消收藏
  star.click();
  await tick(); await tick(); await tick();
  assert.equal(star.textContent, '☆ 收藏');
  assert.equal((await atlas.Chatu8BoundVault.listCards()).find(r => r.cardId === 'd_5'), undefined);
  // 4) 外置说明包云端走 jsDelivr 镜像回退
  const tried = [];
  mock(t, 'location', { origin: 'http://127.0.0.1:8000' });
  mock(t, 'fetch', async url => {
    tried.push(String(url));
    if (String(url).includes('fastly.jsdelivr.net')) return { ok: true, json: async () => pack() };
    throw new Error('blocked');
  });
  const got = await atlas.GuidePackLoader.refreshSilently();
  assert.equal(got?.version, '6.15.12-p37');
  assert.ok(tried.some(u => u.includes('cdn.jsdelivr.net')) && tried.some(u => u.includes('fastly.jsdelivr.net')));
  // 5) doubleHint 统一彩蛋模式遇旧非具体 eggMode 回退取 eggUnifiedCarrier
  const hint = atlas.DirectorDualCore.doubleHint(
    { count: 7, mode: '单格_纯插图', engine: '单格', gen: 32, egg: '开', eggCount: 2, eggMode: '自动轮抽', mix: atlas.DirectorDualCore.defaultMixPref(32) },
    atlas.DirectorDualCore.normalizeV23Pref({ backCardMode: 'off', eggDoubleBack: true, eggAssignMode: 'unified', eggUnifiedCarrier: '拍立得' }),
    0,
  );
  assert.match(hint, /彩蛋背面 2 张/);
});

test('v6151 · 未启用服装宏自动展开、parseXml 容错、多用户图床与带参 DataURL、说明包热更与只读拍照',async t=>{
  const db = idb(), {atlas,ctx,mount,sent,D,P} = setup(t,{idb:db});
  // 1) 未启用但全库含实际标签的服装宏自动展开，不再裸发 JSON
  ctx.extensionSettings['st-chatu8'] = {
    worldBookConfig: {},
    characterPresets: {},
    outfitPresets: { wind: { nameCN: '风衣', upperBody: 'trench coat, belt', lowerBody: 'boots' } },
  };
  const coatMacro = '$' + '{"name":"风衣","upperBody":"visible","lowerBody":"hidden"}' + '$';
  const mCard = mount(1, cardOf(atlas, 1, back('standing, ' + coatMacro)));
  assert.equal(mCard.api.stage.dataset.fgPbMode, 'double');
  assert.ok(!mCard.c.querySelector('.fg-face-back').classList.contains('skin-warm'));
  await mCard.api.reveal();
  mCard.gen.click();
  assert.equal(sent.length, 1);
  assert.match(sent[0].prompt, /trench coat, belt/);
  assert.doesNotMatch(sent[0].prompt, /\$\{"name":"风衣"/);
  // 2) parseXml 容错：无花括号坐标、0 角色纯风景/塔罗、漏 </prompts>、中文与大写尺寸，同时拒绝脏块与 0x0
  const noBrace = image(2, '<double_back><back_scene>moonlit cliff</back_scene><back_char_1><back_prompt>cloak</back_prompt><back_centers>0.5, 0.52</back_centers></back_char_1></double_back>');
  assert.match(P.extractChatu8ImageBlocks(noBrace)[0].doubleBack.backRequestPrompt, /centers: \{0\.5,0\.52\};/);
  const zeroChar = image(3, '<double_back><back_scene>tarot sun arcana, golden emblem</back_scene></double_back>');
  assert.equal(P.extractChatu8ImageBlocks(zeroChar)[0].doubleBack.backRequestPrompt, 'Scene Composition: tarot sun arcana, golden emblem;');
  const missingClosePrompts = '<image><size>竖图</size><prompts><scene_composition>harbor</scene_composition><double_back><back_scene>quiet dock</back_scene></double_back></image>';
  const parsedMissing = D.parseXml(missingClosePrompts, '竖图');
  assert.equal(parsedMissing?.size, '832x1216');
  assert.equal(D.parseXml(zeroChar, '832X1216')?.size, '832x1216');
  assert.equal(D.parseXml(zeroChar, '0x0'), null);
  assert.equal(P.extractChatu8ImageBlocks(image(0,'').replace('</prompts>', back() + '</prompts>'))[0].doubleBack, null);
  // 3) 多用户图床路径与带参 MIME DataURL
  mock(t, 'fetch', async () => ({ ok: true, json: async () => ({ path: '/alice/images/fanwork_double_back/db_1.png' }) }));
  const alicePath = await D.upload('data:image/png;charset=utf-8;base64,AQID', 'k_alice', ctx);
  assert.match(alicePath, /^\/alice\/images\/fanwork_double_back\/db_1\.png\?v=/);
  // 4) 外置说明包热更后缀版本校验通过
  assert.equal(atlas.GuidePackLoader.applyToCatalog({ ...pack(), version: '6.15.1-p32-rev2' }), true);
  // 5) capture({ readonly: true }) 不触发隐式改写与保存
  const h = await mounted(t, 32, { directorV23: doublePref });
  h.preset.entries = preset();
  h.preset.entries[0].content = h.preset.entries[0].content.replace(h.D.UNIVERSAL_ATTACH_DEFAULT, '旧版挂件协议');
  const before = h.preset.entries[0].content;
  h.B.capture({ readonly: true });
  assert.equal(h.preset.entries[0].content, before);
});

test('v6152 · 五类防丢背面、里暗骚定级锚点、彩蛋三选一互斥与分支收藏隔离回归',async t=>{
  // 1) 彩蛋双面三选一互斥开关与二次点击熄灭 + secret_spicy 定级锚点
  const h = await mounted(t, 32, { directorV23: { ...doublePref, doubleBackFlavor: 'secret_spicy', eggDoubleBack: false, eggDoubleFlavor: 'tarot' } });
  h.preset.entries = preset();
  h.tab('director');
  assert.equal(h.find('v23-egg-db', 'off').getAttribute('aria-pressed'), 'true');
  assert.equal(h.find('v23-egg-db', 'tarot').getAttribute('aria-pressed'), 'false');
  h.click('v23-egg-db', 'tarot');
  assert.equal(h.find('v23-egg-db', 'tarot').getAttribute('aria-pressed'), 'true');
  assert.equal(h.find('v23-egg-db', 'off').getAttribute('aria-pressed'), 'false');
  assert.match(h.D.inspect(h.preset.entries).slots.get(eggKey).value, /<double_back>.*tarot/);
  // 再次点击已高亮的 tarot 立即关闭并熄灭粉框
  h.click('v23-egg-db', 'tarot');
  assert.equal(h.find('v23-egg-db', 'off').getAttribute('aria-pressed'), 'true');
  assert.equal(h.find('v23-egg-db', 'tarot').getAttribute('aria-pressed'), 'false');
  assert.doesNotMatch(h.D.inspect(h.preset.entries).slots.get(eggKey).value, /<double_back>/);
  // 点击 mix3 一步开启并切到智能三混
  h.click('v23-egg-db', 'mix3');
  assert.equal(h.find('v23-egg-db', 'mix3').getAttribute('aria-pressed'), 'true');
  assert.match(h.D.inspect(h.preset.entries).slots.get(eggKey).value, /secret_spicy 背面保底 nsfw, rating:questionable/);
  // 正片 secret_spicy 锚点检查
  const univText = h.D.inspect(h.preset.entries).slots.get(univ).value;
  assert.match(univText, /secret_spicy 背面保底 nsfw, rating:questionable/);
  assert.match(univText, /explicit/);

  // 2) parseXml 容错：圆括号/全角逗号/.5坐标、<back_character_1>+省back_前缀、漏</double_back>、中文横图
  const db = idb(), { R, P, S, D, PB, env, ctx, atlas, mount } = setup(t, { idb: db });
  fileReader(t);
  const tolerantXml = '<image><size>横图</size><prompts><scene_composition>quiet room</scene_composition></prompts>' +
    '<double_back><back_scene>dim corridor</back_scene><back_character_1><prompt>velvet dress</prompt><centers>(.5， .54)</centers><uc>lowres</uc></back_character_1>' +
    sns + '</image>';
  const tBlock = P.extractChatu8ImageBlocks(tolerantXml)[0];
  assert.equal(tBlock.doubleBack?.size, '1216x832');
  assert.equal(tBlock.doubleBack?.backRequestPrompt, 'Scene Composition: dim corridor;\nCharacter 1 Prompt: velvet dress | centers: {0.5,0.54};\nCharacter 1 UC: lowres;');
  assert.equal(tBlock.sns?.poster?.name, '阿叶');

  // 3) 同场景普通图先点生图不偷挂相邻未出图双面卡 + 1对1残余槽兜底 + ch-llm-execute-response 单图改写不误删同楼双面卡
  const { patchDoc } = createRealChatu8DomHarness(env);
  const dom = patchDoc(env.doc, env.doc.documentElement);
  const mes = dom.makeEl('div'), mesText = dom.makeEl('div');
  mes.classList.add('mes'); mes.setAttribute('mesid', '1');
  mesText.classList.add('mes_text'); mes.appendChild(mesText); env.doc.body.appendChild(mes);
  const mkImg = (scene, ch, tail, anchor) =>
    `<image><regex>${anchor}</regex><size>832x1216</size><prompts><scene_composition>${scene}</scene_composition><character_1><prompt>${ch}</prompt><centers>{0.5,0.5}</centers></character_1></prompts>${tail}</image>`;
  const xmlFloor =
    mkImg('shared cafe interior, warm lamp', 'girl A smiling, plain shot', '', '第一段普通镜头') +
    mkImg('shared cafe interior, warm lamp', 'girl B holding tea, double shot', back('girl B secret back', 'cafe back'), '第二段双面镜头') +
    mkImg('night balcony, breeze', 'girl C macro_expanded_raw', back('girl C balcony back', 'balcony back'), '第三段漂移镜头');
  ctx.chat[1].mes = '第一段普通镜头。第二段双面镜头。第三段漂移镜头。';
  const blocks = P.extractChatu8ImageBlocks(xmlFloor);
  // 第 3 张模拟宏展开/正则替换导致 rawLink 与原标签指纹漂移，验证唯一残余 1 对 1 兜底能准确捞回
  const slots = simulateStChatu8FloorInsertion({
    dom, mesText, paragraphs: [ctx.chat[1].mes],
    xmlItems: [
      { regex: '第一段普通镜头', rawLink: 'image###' + blocks[0].canonicalTag + '###' },
      { regex: '第二段双面镜头', rawLink: 'image###' + blocks[1].canonicalTag + '###' },
      { regex: '第三段漂移镜头', rawLink: 'image###Scene Composition: totally rewritten balcony view; Character 1 Prompt: rewritten outfit text | centers: {0.5,0.5};###' },
    ],
  });
  R.start();
  await ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'req_v6152', floorId: 1 });
  await ctx.eventSource.emit('ch-llm-image-gen-response', { id: 'req_v6152', success: true, data: { reply: xmlFloor } });
  R.sweepKnownSnsFloors();
  // 先只渲染同场景普通图（第 0 槽）：绝不能偷挂第 1 槽的双面卡
  const r0 = slots[0].renderImage();
  R.sweepKnownSnsFloors();
  assert.equal(PB.getStage(r0.container), undefined);
  // 再渲染第 1、2 槽：均精准挂上各自的双面卡
  const r1 = slots[1].renderImage(), r2 = slots[2].renderImage();
  R.sweepKnownSnsFloors();
  assert.equal(PB.getStage(r1.container)?.rev, blocks[1].doubleBack.backRevision);
  assert.equal(PB.getStage(r2.container)?.rev, blocks[2].doubleBack.backRevision);
  // 触发单图局部改写 ch-llm-execute-response：绝不触发 Double.accept 清空同楼其余双面卡
  await ctx.eventSource.emit('ch-llm-execute-request', { id: 'exec_single', floorId: 1 });
  await ctx.eventSource.emit('ch-llm-execute-response', { id: 'exec_single', success: true, data: { reply: mkImg('single rewrite', 'solo', '', '局部改写') } });
  assert.equal(S.readMessageCards(ctx.chat[1]).length, 2);
  assert.ok(PB.getStage(r1.container)?.double?.live());
  assert.ok(PB.getStage(r2.container)?.double?.live());

  // 4) msg.extra 被 saveChat 竞态清空后，从 memCardMap/IDB 恢复并自愈回写 msg.extra，确保 face.live() === true
  delete ctx.chat[1].extra;
  const oldStage1 = PB.getStage(r1.container);
  assert.equal(oldStage1.double.live(), false);
  assert.ok(R.resolveAndMountImg(r1.img));
  assert.ok(S.readMessageCards(ctx.chat[1]).some(c => c.id === S.readMessageCards(ctx.chat[1])[0].id));
  assert.equal(PB.getStage(r1.container)?.double?.live(), true);

  // 5) hasDouble(key) 分支收藏隔离 + api.stage 移入水合
  const V = atlas.Chatu8BoundVault;
  const c1 = mount(9, cardOf(atlas, 9, back('ver one')));
  await V.collectDouble(c1.card, c1.img, env.makeEl('button'));
  assert.equal(await V.hasDouble(c1.key), true);
  // 同卡号但不同背面版本：hasDouble 必须返回 false，不串旧分支收藏
  const c2 = mount(9, cardOf(atlas, 9, back('ver two')));
  assert.notEqual(c2.key, c1.key);
  assert.equal(await V.hasDouble(c2.key), false);
  // 重新挂载旧分支并移入整卡 api.stage：自动水合为已藏
  const c1Re = mount(9, cardOf(atlas, 9, back('ver one')));
  const star1 = c1Re.c.querySelector('.fg-db-star-btn');
  assert.equal(star1.textContent, '☆ 收藏');
  c1Re.api.stage.dispatchEvent({ type: 'pointerenter' });
  await tick(); await tick(); await tick();
  assert.equal(star1.textContent, '⭐ 已藏');
  // 取消旧分支收藏不影响其他分支
  await V.collectDouble(c2.card, c2.img, env.makeEl('button'));
  await V.toggleCollectDouble(c1Re.card, c1Re.img, star1, true);
  assert.equal(await V.hasDouble(c1.key), false);
  assert.equal(await V.hasDouble(c2.key), true);
});

test('v6153 · 正反面零遮挡图下底栏、1~N 防爆步进与截断预警、里暗骚本子IF、彩蛋5档与DIY全链路', async t => {
  // 1) 零遮挡底栏：正面无悬浮角标，图下仅独立翻面小按钮；背面出图后图内按钮彻底清空，挪至图下单行底栏且隔离触发器
  const db = idb(), { atlas, mount, sent, reply, PB } = setup(t, { idb: db });
  const prevMM = globalThis.window.matchMedia;
  globalThis.window.matchMedia = () => ({ matches: true });
  t.after(() => { globalThis.window.matchMedia = prevMM; });
  fileReader(t);
  mock(t, 'fetch', async () => ({ ok: true, json: async () => ({ path: disk }) }));
  const card = mount(1);
  const dock = card.c.querySelector('.fg-db-dock');
  const flipFront = card.c.querySelector('.fg-db-flip-btn');
  const dockBack = card.c.querySelector('.fg-db-dock-back');
  const emptyBox = card.c.querySelector('.fg-db-empty');
  assert.ok(dock && flipFront && dockBack && emptyBox);
  assert.equal(card.c.querySelector('.fg-db-tag'), null);
  assert.equal(flipFront.hidden, false);
  assert.equal(dockBack.hidden, true);
  assert.equal(emptyBox.hidden, false);
  assert.equal(card.gen.parentNode, emptyBox);
  // 点图下「↺ 翻看背面」翻到背面
  flipFront.click();
  await tick();
  assert.equal(card.api.stage.dataset.fgPbFace, 'back');
  assert.equal(flipFront.hidden, true);
  assert.equal(dockBack.hidden, false);
  // 生成背面图后，图内 emptyBox 隐藏（0 遮挡），重画按钮挪入图下 dockBack 且不误触智绘姬触发器
  card.gen.click();
  await reply(sent[0]);
  assert.equal(emptyBox.hidden, true);
  assert.equal(card.gen.parentNode, dockBack);
  assert.equal(card.gen.textContent, '重画背面');
  assert.equal(atlas.isChatu8TriggerButton(card.gen), false);
  assert.equal(atlas.isChatu8TriggerButton(flipFront), false);
  // 卸载时同步清理底栏
  PB.unmountPolaroidBackFromContainer(card.c);
  assert.equal(card.c.querySelector('.fg-db-dock'), null);

  // 2) 安全默认 2 张 + 全部配背面存具体数防 8 张正片爆表 + 高张数截断预警 + 一键彩蛋配背面 + 5 档彩蛋双面 + 命题输入
  const h = await mounted(t, 32, { directorV23: { backCardMode: 'double', doubleBackFlavor: 'secret_spicy' } });
  h.preset.entries = preset();
  h.tab('director');
  assert.equal(h.D.defaultV23Pref().doubleBackMaxCount, 2);
  assert.match(h.D.inspect(h.preset.entries).slots.get(univ).value, /不存在的本子IF/);
  assert.match(h.D.inspect(h.preset.entries).slots.get(univ).value, /解封外衣visible锁/);
  assert.doesNotMatch(h.byId('fg_card_visual_attach').innerHTML, /干净图/);
  const readV23 = () => JSON.parse(globalThis.window.localStorage.getItem('st_fanwork_greenlight_cfg_v1') || '{}').directorV23 || {};
  // 设 4 张正片并点「全部配背面」-> 存具体数 4（不是魔法 30），随后拉高到 10 张正片时保持 4 张不暴涨成 10
  h.click('count', '4');
  h.click('v23-doubleBackMaxCount', 'all');
  assert.equal(readV23().doubleBackMaxCount, 4);
  h.click('count', '10');
  assert.equal(readV23().doubleBackMaxCount, 4);
  assert.match(h.label('dbHint'), /正片 10 张（挑 4 张配背面）/);
  assert.match(h.label('dbHint'), /⚠️ 共写提示词偏长/);
  // 主卡一键勾选「🎁 彩蛋也配背面」+ 第三工作区补齐 5 档（支持 secret_spicy）+ 本轮彩蛋命题注入
  h.click('v23-eggDoubleBack', '');
  assert.equal(readV23().eggDoubleBack, true);
  h.click('v23-egg-db', 'secret_spicy');
  assert.match(h.D.inspect(h.preset.entries).slots.get(eggKey).value, /secret_spicy.*不存在的本子IF/);
  const eggInp = h.byId('fg_dir_egg_custom');
  eggInp.value = '温泉夜话平行番外';
  h.click('v23-egg-custom-apply', '');
  assert.match(h.D.inspect(h.preset.entries).slots.get(eggKey).value, /【玩家自定义彩蛋命题（最高优先）】.*温泉夜话平行番外/);
  h.click('v23-egg-custom-clear', '');
  assert.doesNotMatch(h.D.inspect(h.preset.entries).slots.get(eggKey).value, /玩家自定义彩蛋命题/);

  // 3) 彩蛋页「前往调整 ›」直达第三工作区 + 首屏 DIY 自定义彩蛋（纯中文直传 + 双落盘持久化 + 自定义% ▾）
  h.tab('eggs');
  await tick(); await tick();
  const eggPane = h.byId('fg_pane_eggs');
  assert.match(eggPane.innerHTML, /✏️ 自定义彩蛋 &amp; 引导语|✏️ 自定义彩蛋 & 引导语/);
  assert.match(eggPane.innerHTML, /自定义% ▾/);
  assert.doesNotMatch(eggPane.innerHTML, /微调 ▾/);
  // 展开首屏 DIY 自建 -> 填入纯中文+英文与推荐载体 -> 存入自定义包并选用 -> 看发送原文验证原样直传且双落盘
  eggPane.querySelector('#fg_egg_diy_toggle').click();
  await tick(); await tick();
  eggPane.querySelector('#fg_egg_diy_title').value = '温泉夜话';
  eggPane.querySelector('#fg_egg_diy_carrier').value = '拍立得';
  eggPane.querySelector('#fg_egg_diy_tags').value = '纯中文剧情：角色在雾气缭绕的露天温泉里低声聊起往事, steam, hot spring';
  eggPane.querySelector('#fg_egg_diy_save_use').click();
  await tick(); await tick(); await tick();
  eggPane.querySelector('#fg_egg_payload_toggle').click();
  await tick(); await tick();
  assert.match(eggPane.innerHTML, /fg-egg-payload-box/);
  assert.match(eggPane.innerHTML, /【推荐专属载体：📸 拍立得】/);
  assert.match(eggPane.innerHTML, /纯中文剧情：角色在雾气缭绕的露天温泉里低声聊起往事, steam, hot spring/);
  const savedEggCfg = JSON.parse(globalThis.window.localStorage.getItem('st_fanwork_egg_cfg_v3') || '{}');
  assert.equal(savedEggCfg.diyCustomRows?.length, 1);
  // 点击彩蛋页顶部「前往调整 ›」精准直达第三工作区（🎁 末尾彩蛋）
  const goDirBtn = eggPane.querySelectorAll('button').find(b => b.dataset.dirAction === 'director');
  assert.ok(goDirBtn);
  h.click(goDirBtn);
  assert.equal(h.byId('fg_ws_egg').hidden, false);

  // 4) v6.15.4 实机防双高亮与全单格载体口径校验：上限=3 时折叠「3 张」只亮「全部配背面 (3张)」；大头贴/雾面 4/4 全双面
  h.tab('director');
  h.click('ws', 'visual');
  h.click('count', '3');
  h.click('v23-doubleBackMaxCount', 'all');
  const b3 = h.find('v23-doubleBackMaxCount', '3');
  const bAll = h.find('v23-doubleBackMaxCount', 'all');
  assert.equal(b3.hidden, true);
  assert.equal(b3.getAttribute('aria-pressed'), 'false');
  assert.equal(bAll.getAttribute('aria-pressed'), 'true');
  assert.equal(bAll.textContent, '全部配背面 (3张)');
});

test('v6155 · 推文双面卡双收藏按钮双向同步与刷新懒水合 + 去POV防鬼手与杂志禁搬no humans对齐', async t => {
  const db = idb(), { R, P, S, env, PB, ctx, atlas } = setup(t, { idb: db });
  const { patchDoc } = createRealChatu8DomHarness(env);
  const dom = patchDoc(env.doc, env.doc.documentElement);
  const mes = dom.makeEl('div'), mesText = dom.makeEl('div');
  mes.classList.add('mes'); mes.setAttribute('mesid', '1');
  mesText.classList.add('mes_text'); mes.appendChild(mesText); env.doc.body.appendChild(mes);
  const anchor = '推文双面联动测试锚点';
  const xml = image(0, back('solo back coat', 'moonlit room') + sns, anchor);
  ctx.chat[1].mes = anchor;
  const blocks = P.extractChatu8ImageBlocks(xml);
  const slots = simulateStChatu8FloorInsertion({
    dom, mesText, paragraphs: [ctx.chat[1].mes],
    xmlItems: [{ regex: anchor, rawLink: 'image###' + blocks[0].canonicalTag + '###' }],
  });
  R.start();
  await ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'sns_db_sync', floorId: 1 });
  await ctx.eventSource.emit('ch-llm-image-gen-response', { id: 'sns_db_sync', success: true, data: { reply: xml } });
  R.sweepKnownSnsFloors();
  const rendered = slots[0].renderImage();
  rendered.img.src = art;
  R.sweepKnownSnsFloors();
  const getBtns = () => ({
    dockStar: rendered.container.querySelector('.fg-db-star-btn'),
    snsSave: rendered.container.querySelector('.fg-sns-thread').querySelector('.sns-toolbtn'),
    thread: rendered.container.querySelector('.fg-sns-thread'),
  });
  let { dockStar, snsSave, thread } = getBtns();
  assert.ok(dockStar && snsSave && thread);
  // 1) 冷挂载严格 0 次 IDB 读取（不查 DoubleBack_DB，也不查 BoundVault）
  assert.equal(db.events('open', 'ST_Fanwork_DoubleBack_DB'), 0);
  assert.equal(db.events('get', 'bound_cards'), 0);
  assert.equal(dockStar.textContent, '☆ 收藏');
  assert.equal(snsSave.textContent, '☆ 收藏');

  // 2) 点背面底栏收藏 -> 推文头与背面底栏同时变 ⭐ 已藏
  dockStar.click();
  await tick(); await tick(); await tick(); await tick();
  assert.equal(dockStar.textContent, '⭐ 已藏');
  assert.equal(snsSave.textContent, '⭐ 已藏');
  assert.equal(dockStar.classList.contains('is-saved'), true);
  assert.equal(snsSave.classList.contains('is-saved'), true);
  assert.equal((await atlas.Chatu8BoundVault.listCards()).length, 1);

  // 3) 点推文头收藏按钮 -> 取消收藏而非重复入库，双按钮同步回退为 ☆ 收藏
  snsSave.click();
  await tick(); await tick(); await tick(); await tick();
  assert.equal(dockStar.textContent, '☆ 收藏');
  assert.equal(snsSave.textContent, '☆ 收藏');
  assert.equal(dockStar.classList.contains('is-saved'), false);
  assert.equal(snsSave.classList.contains('is-saved'), false);
  assert.equal((await atlas.Chatu8BoundVault.listCards()).length, 0);

  // 4) 点推文头重新收藏 -> 双按钮同步变 ⭐ 已藏，再模拟刷新页面卸载重挂
  snsSave.click();
  await tick(); await tick(); await tick(); await tick();
  assert.equal(dockStar.textContent, '⭐ 已藏');
  assert.equal(snsSave.textContent, '⭐ 已藏');
  const readsBeforeRemount = db.events('get', 'bound_cards');
  R.stop({ restoreDom: true });
  R.start();
  assert.ok(R.resolveAndMountImg(rendered.img));
  ({ dockStar, snsSave, thread } = getBtns());
  // 刷新重挂冷态仍 0 新增 IDB 读
  assert.equal(db.events('get', 'bound_cards'), readsBeforeRemount);
  // 悬停推文区懒水合 -> 双按钮同时恢复 ⭐ 已藏
  thread.dispatchEvent({ type: 'pointerenter' });
  await tick(); await tick(); await tick(); await tick();
  assert.equal(snsSave.textContent, '⭐ 已藏');
  assert.equal(dockStar.textContent, '⭐ 已藏');
  assert.equal(snsSave.classList.contains('is-saved'), true);

  // 5) 再次模拟刷新且不悬停直接点击推文头（移动端场景）-> 先等待水合再正确移除而非重复收藏
  R.stop({ restoreDom: true });
  R.start();
  assert.ok(R.resolveAndMountImg(rendered.img));
  ({ dockStar, snsSave } = getBtns());
  snsSave.click();
  await tick(); await tick(); await tick(); await tick();
  assert.equal(snsSave.textContent, '☆ 收藏');
  assert.equal(dockStar.textContent, '☆ 收藏');
  assert.equal((await atlas.Chatu8BoundVault.listCards()).length, 0);

  // 6) 协议去 POV 防鬼手 + 杂志封面禁搬 no humans 标题槽同步校验
  const D = atlas.DirectorDualCore;
  const spicyPref = D.normalizeV23Pref({ backCardMode: 'double', doubleBackFlavor: 'secret_spicy', eggDoubleBack: true, eggDoubleFlavor: 'secret_spicy' });
  const uProto = D.buildUniversalAttachmentProtocol(spicyPref, '开', '单格_轮换', 32, 4, D.defaultMixPref(32));
  assert.match(uProto, /单人solo禁写pov与pov hands防虚空鬼手/);
  assert.match(uProto, /disembodied limb/);
  assert.match(uProto, /正面为杂志时背面禁搬 no humans 标题槽/);
  assert.doesNotMatch(uProto, /pov权力倒置/);
  const eProto = D.buildEggFrontendVars('杂志封面', '开', 1, '轻小表情', spicyPref, 0, {}, 32, spicyPref)[eggKey];
  assert.match(eProto, /单人solo禁写pov与pov hands防虚空鬼手/);
  assert.match(eProto, /正面为杂志封面时背面禁搬 no humans 标题槽/);
});

test('v6156 · 双核 33 方案保存与自动切换放行 + gen>=33 NTR 双槽规则分流 + 双槽预检 + 说明包 p33 兼容', async t => {
  // 1) gen=33 识别、DirectorProfiles 保存/校验（33 通过、34 拒绝）与角色卡绑定自动套用（options.auto）放行
  const h = await mounted(t, 32, { directorV23: { ...doublePref, doubleBackFlavor: 'secret_spicy', eggDoubleBack: true, eggDoubleFlavor: 'secret_spicy' } });
  const p33 = preset();
  p33[0].content = p33[0].content.replace(/pri双核全体验32/g, 'pri双核全体验33');
  h.preset.entries = p33;
  const view33 = h.B.capture();
  assert.equal(view33.gen, 33);
  assert.equal(view33.repairs, 0);
  const P = h.atlas.DirectorProfiles;
  const saved33 = P.saveCurrent('双核33专属方案', view33);
  assert.equal(saved33.sourceGen, 33);
  assert.throws(() => P.validate({ schemaVersion: 1, name: '超界1000', adapter: 'dual-core', sourceGen: 1000, payload: { mode: '单格_轮换', count: 7 } }));
  const daily = P.list().find(p => p.id === 'builtin_daily');
  const autoRes = h.B.applyProfile(daily, { auto: true, view: view33 });
  assert.equal(autoRes.ok, true);
  assert.equal(autoRes.view.gen, 33);

  // 2) gen>=33 正片与彩蛋 spicyRule 自动分流至双槽无脸男/本子战袍/三大苦主钩子，gen=32 保持既有单人规则
  const D = h.D;
  const sp = D.normalizeV23Pref({ backCardMode: 'double', doubleBackFlavor: 'secret_spicy', eggDoubleBack: true, eggDoubleFlavor: 'secret_spicy' });
  const u33 = D.buildUniversalAttachmentProtocol(sp, '开', '单格_轮换', 33, 4, D.defaultMixPref(33));
  assert.match(u33, /无脸牛头人双槽修罗场/);
  assert.match(u33, /<back_char_2>/);
  assert.match(u33, /faceless male/);
  assert.match(u33, /接苦主电话强装镇定/);
  const e33 = D.buildEggFrontendVars('纯画作', '开', 1, '轻小表情', sp, 0, {}, 33, sp)[eggKey];
  assert.match(e33, /无脸牛头人双槽修罗场/);
  assert.match(e33, /<back_char_2>/);
  const u32 = D.buildUniversalAttachmentProtocol(sp, '开', '单格_轮换', 32, 4, D.defaultMixPref(32));
  assert.doesNotMatch(u32, /无脸牛头人双槽修罗场/);
  assert.match(u32, /单人solo禁写pov与pov hands防虚空鬼手/);

  // 3) 2-slot <back_char_1> (nsfw 素体宏) + 注释 + <back_char_2> (纯英文无脸男 Tag) 解析与预检，并拦住未注册假宏
  const db = idb(), { atlas, ctx, D: DI } = setup(t, { idb: db });
  ctx.extensionSettings['st-chatu8'] = {
    worldBookConfig: {},
    characterPresets: { serena: { nameCN: '塞蕾娜', nameEN: 'Serena', outfits: [] } },
    characterEnablePresetId: 'e1',
    characterEnablePresets: { e1: { characters: ['serena'] } },
  };
  const roleMacro = '$' + '{"name":"塞蕾娜","angle":"front","upperBody":"nsfw","lowerBody":"nsfw"}' + '$';
  const twoSlotXml = '<image><size>832x1216</size><prompts><scene_composition>1girl, solo, garden</scene_composition></prompts>' +
    '<double_back><back_scene>1girl, 1boy, nsfw, rating:explicit, dimly lit bedroom, framed couple photo on nightstand</back_scene>' +
    '<back_char_1><back_prompt>' + roleMacro + ', black glossy bunny suit, wedding ring</back_prompt><back_centers>{0.450,0.540}</back_centers><back_uc>sfw, watermark</back_uc></back_char_1>' +
    '<!-- 双槽无脸男实体锚定 -->' +
    '<back_char_2><back_prompt>boy, faceless male, shadowed face, muscular build, embracing from behind</back_prompt><back_centers>{0.620,0.480}</back_centers><back_uc>detailed face, chibi</back_uc></back_char_2>' +
    '</double_back></image>';
  const parsed = DI.parseXml(twoSlotXml, '832x1216');
  assert.ok(parsed);
  const checked = DI.preflight(parsed.backRequestPrompt, ctx);
  assert.match(checked, /Character 1 Prompt:/);
  assert.match(checked, /Character 2 Prompt: boy, faceless male/);
  assert.match(checked, /Character 2 UC: detailed face, chibi;/);
  const badMacro = '$' + '{"name":"无脸男","angle":"back","upperBody":"nsfw","lowerBody":"nsfw"}' + '$';
  assert.throws(() => DI.preflight(parsed.backRequestPrompt.replace('boy, faceless male', badMacro + ', boy'), ctx), /找不到角色预设/);

  // 4) GuidePackLoader 同时兼容 p32 ~ p999 说明包基线，并拒绝 p1000
  assert.equal(atlas.GuidePackLoader.applyToCatalog({ ...pack(), version: '6.15.9-p32', presetBaseline: 'pri双核全体验32' }), true);
  assert.equal(atlas.GuidePackLoader.applyToCatalog({ ...pack(), version: '6.15.9-p33', presetBaseline: 'pri双核全体验33' }), true);
  assert.equal(atlas.GuidePackLoader.applyToCatalog({ ...pack(), version: '6.15.9-p34', presetBaseline: 'pri双核全体验34' }), true);
  assert.equal(atlas.GuidePackLoader.applyToCatalog({ ...pack(), version: '6.15.9-p35', presetBaseline: 'pri双核全体验35' }), true);
  assert.equal(atlas.GuidePackLoader.applyToCatalog({ ...pack(), version: '6.15.10-p36', presetBaseline: 'pri双核全体验36' }), true);
  assert.equal(atlas.GuidePackLoader.applyToCatalog({ ...pack(), version: '6.99.0-p1000', presetBaseline: 'pri双核全体验1000' }), false);
});

test('v6157 · 双核 34 三维本子变量(题材×人数×战袍+自定义)、导演台面板、分享码编解码与 3girls 多槽预检', async t => {
  const makeP34 = (g = '百变混搭', c = '随题材自由', a = '随题材换装') => {
    const entries = preset();
    entries[0].content = entries[0].content
      .replace(/pri双核全体验32/g, 'pri双核全体验34')
      .replace(
        '{@setvar::通用画外互动挂件协议::',
        `{@setvar::背面本子题材::${g}@}\n{@setvar::背面本子人数::${c}@}\n{@setvar::背面本子服装::${a}@}\n{@setvar::通用画外互动挂件协议::`
      );
    return entries;
  };

  // 1) gen=34 识别、手改 #00 自定义题材回显、导演台 dbSpicy 面板联动写入协议与彩蛋专规
  const h = await mounted(t, 32, { directorV23: { ...doublePref, doubleBackFlavor: 'secret_spicy', eggDoubleBack: true, eggDoubleFlavor: 'secret_spicy' } });
  h.preset.entries = makeP34('时间停止', '双人对手', '漆皮兔女郎');
  h.tab('director');
  const view0 = h.B.capture();
  assert.equal(view0.gen, 34);
  assert.equal(view0.spicyGenre, '时间停止');
  assert.equal(view0.spicyCast, '双人对手');
  assert.equal(view0.spicyAttire, '漆皮兔女郎');
  assert.equal(h.byId('fg_dir_spicy_custom').value, '时间停止');

  // 点选内置三维按钮：百合芳华 × 多人簇拥 × 项圈吊带袜
  h.click('spicyGenre', '百合芳华');
  h.click('spicyCast', '多人簇拥');
  h.click('spicyAttire', '项圈吊带袜');
  let insp = h.D.inspect(h.preset.entries);
  assert.equal(insp.state.spicyGenre, '百合芳华');
  assert.equal(insp.state.spicyCast, '多人簇拥');
  assert.equal(insp.state.spicyAttire, '项圈吊带袜');
  assert.match(insp.slots.get(univ).value, /题材=百合芳华\(纯女yuri禁男/);
  assert.match(insp.slots.get(univ).value, /人数=多人簇拥\(强制拆3~4槽同框\)/);
  assert.match(insp.slots.get(univ).value, /战袍=项圈吊带袜/);
  assert.match(insp.slots.get(eggKey).value, /题材=百合芳华/);

  // 输入自定义题材并点「应用」
  const spInp = h.byId('fg_dir_spicy_custom');
  spInp.value = '温泉魅魔姐妹';
  h.click('spicy-custom-apply', '');
  insp = h.D.inspect(h.preset.entries);
  assert.equal(insp.state.spicyGenre, '温泉魅魔姐妹');
  assert.match(insp.slots.get(univ).value, /题材=温泉魅魔姐妹\(自定义:温泉魅魔姐妹\)/);

  // 2) DirectorProfiles sourceGen=34 保存、分享码导出/解码、自动切卡放行 + sourceGen=33 拒绝携带 34 专属字段
  const P = h.atlas.DirectorProfiles;
  const saved34 = P.saveCurrent('双核34百合群芳', h.B.capture());
  assert.equal(saved34.sourceGen, 34);
  assert.equal(saved34.payload.spicyGenre, '温泉魅魔姐妹');
  assert.equal(saved34.payload.spicyCast, '多人簇拥');
  assert.equal(saved34.payload.spicyAttire, '项圈吊带袜');
  const code = P.exportCode(saved34.id);
  const decoded = P.decode(code);
  assert.equal(decoded.sourceGen, 34);
  assert.equal(decoded.payload.spicyGenre, '温泉魅魔姐妹');
  assert.equal(decoded.payload.spicyCast, '多人簇拥');
  assert.equal(decoded.payload.spicyAttire, '项圈吊带袜');
  assert.throws(() => P.validate({ schemaVersion: 1, name: '低代越权', adapter: 'dual-core', sourceGen: 33, payload: { mode: '单格_轮换', spicyGenre: '百合芳华' } }));
  const daily = P.list().find(p => p.id === 'builtin_daily');
  const autoRes = h.B.applyProfile(daily, { auto: true, view: h.B.capture() });
  assert.equal(autoRes.ok, true);
  assert.equal(autoRes.view.gen, 34);

  // 3) 3girls 多美少女群芳三槽（2 名已登记女角 nsfw 素体宏 + 1 名表外纯 Tag 银发少女）解析与预检通过
  const db = idb(), { ctx, D: DI } = setup(t, { idb: db });
  ctx.extensionSettings['st-chatu8'] = {
    worldBookConfig: {},
    characterPresets: {
      serena: { nameCN: '塞蕾娜', nameEN: 'Serena', outfits: [] },
      elena: { nameCN: '艾莲娜', nameEN: 'Elena', outfits: [] },
    },
    characterEnablePresetId: 'e1',
    characterEnablePresets: { e1: { characters: ['serena', 'elena'] } },
  };
  const m1 = '$' + '{"name":"塞蕾娜","angle":"front","upperBody":"nsfw","lowerBody":"nsfw"}' + '$';
  const m2 = '$' + '{"name":"艾莲娜","angle":"front","upperBody":"nsfw","lowerBody":"nsfw"}' + '$';
  const threeSlotXml = '<image><size>832x1216</size><prompts><scene_composition>2girls, courtyard</scene_composition></prompts>' +
    '<double_back><back_scene>3girls, multiple girls, yuri, nsfw, rating:explicit, dimly lit bedroom</back_scene>' +
    '<back_char_1><back_prompt>' + m1 + ', black glossy bunny suit</back_prompt><back_centers>{0.250,0.560}</back_centers><back_uc>1.5::1boy, male::</back_uc></back_char_1>' +
    '<back_char_2><back_prompt>' + m2 + ', white glossy bunny suit</back_prompt><back_centers>{0.500,0.500}</back_centers><back_uc>1.5::1boy, male::</back_uc></back_char_2>' +
    '<back_char_3><back_prompt>girl, silver hair, long hair, red eyes, pink bunny suit, leaning close</back_prompt><back_centers>{0.750,0.560}</back_centers><back_uc>1.5::1boy, male::</back_uc></back_char_3>' +
    '</double_back></image>';
  const parsed3 = DI.parseXml(threeSlotXml, '832x1216');
  assert.ok(parsed3);
  const pre3 = DI.preflight(parsed3.backRequestPrompt, ctx);
  assert.match(pre3, /Character 1 Prompt:/);
  assert.match(pre3, /Character 2 Prompt:/);
  assert.match(pre3, /Character 3 Prompt: girl, silver hair/);
});

test('v6158 · 藏品相册手机端视口锁死、遮罩分级、双面筛选、跨角色空态引导与同源浮层加固', async t => {
  const folioCss = read('../src/integrations/chatu8-folio.css');
  const folioJs = read('../src/integrations/chatu8-folio.js');
  const biJs = read('../src/integrations/chatu8-bilingual.js');
  const themeJs = read('../src/ui/theme.js');

  // 1) CSS 静态门禁：全视口 !important 锁定 + 安全区 + 手机端顶对齐 + 顶栏防压缩 + 详情工具栏允许折行
  assert.match(folioCss, /#fg_bound_album_mask\s*\{[^}]*position:\s*fixed\s*!important[^}]*height:\s*100dvh\s*!important[^}]*transform:\s*none\s*!important[^}]*overflow:\s*hidden\s*!important/s);
  assert.match(folioCss, /#fg_bound_album_mask\s*\{[^}]*safe-area-inset-top[^}]*--tt-inset-top[^}]*--tt-ime-bottom/s);
  assert.match(folioCss, /\.fg-album-hd\s*\{[^}]*flex-shrink:\s*0/s);
  assert.match(folioCss, /\.fg-album-bar\s*\{[^}]*flex-shrink:\s*0/s);
  assert.match(folioCss, /\.fg-album-stage-bar\s*\{[^}]*flex-wrap:\s*wrap/s);
  assert.match(folioCss, /@media\s*\(max-width:\s*768px\)\s*\{[^}]*#fg_bound_album_mask\s*\{[^}]*align-items:\s*flex-start\s*!important/s);
  assert.doesNotMatch(folioJs + themeJs, /getOverlayMountRoot/);
  assert.match(biJs, /\.fg-c8bi-mobile-mask\s*\{[^}]*position:\s*fixed\s*!important[^}]*height:\s*100dvh\s*!important/s);
  assert.match(biJs, /mask\.setAttribute\('data-tt-mobile-surface',\s*'backdrop'\)/);
  assert.match(biJs, /panel\.setAttribute\('data-tt-mobile-surface',\s*'fullscreen-window'\)/);
  assert.match(themeJs, /mask\.setAttribute\('data-tt-mobile-surface',\s*'backdrop'\)/);

  // 2) 运行态验证：外层遮罩 backdrop / 内层 dialog fullscreen-window + visualViewport 同步 + 关闭解绑
  const db = idb(), { atlas, ctx, env } = setup(t, { idb: db });
  const vvAdded = [], vvRemoved = [];
  const winObj = globalThis.window;
  const origVv = winObj.visualViewport;
  winObj.visualViewport = {
    height: 612,
    offsetTop: 18,
    addEventListener(ev, fn) { vvAdded.push([ev, fn]); },
    removeEventListener(ev, fn) { vvRemoved.push([ev, fn]); },
  };
  t.after(() => { winObj.visualViewport = origVv; });
  const V = atlas.Chatu8BoundVault;
  await V.saveCard({ id: 'c_other_db', characterId: 'other_char', carrierType: 'image', imgUrl: 'https://example.test/db.png', title: '他角双面', isDoubleBack: true, backImgUrl: 'https://example.test/db_back.png' });
  await V.saveCard({ id: 'c_other_folio', characterId: 'other_char', carrierType: 'folio', imgUrl: 'https://example.test/f.png', title: '坏XML手札', rawFrontendXml: '<broken>' });

  ctx.characterId = 'empty_char';
  await atlas.Chatu8FolioRuntime.openBoundAlbumModal();
  const mask = env.doc.getElementById('fg_bound_album_mask');
  assert.ok(mask);
  assert.equal(mask.getAttribute('data-tt-mobile-surface'), 'backdrop');
  assert.equal(mask.firstChild.getAttribute('data-tt-mobile-surface'), 'fullscreen-window');
  assert.equal(mask.style.top, '18px');
  assert.equal(mask.style.height, '612px');
  assert.ok(vvAdded.length >= 2);

  // 当前角色无收藏但全库有 2 条 -> 展示直达「查看全部收藏」按钮
  const showAllBtn = env.doc.getElementById('fg_al_show_all');
  assert.ok(showAllBtn);
  showAllBtn.click();
  await tick(); await tick();

  // 切换到「🔄 双面」筛选，仅剩双面卡片
  const doubleBtn = mask.querySelectorAll('[data-al-type]').find(b => b.dataset.alType === 'double');
  assert.ok(doubleBtn);
  doubleBtn.click();
  await tick(); await tick();
  const filteredCards = env.doc.getElementById('fg_album_body').firstChild.children;
  assert.equal(filteredCards.length, 1);
  assert.match(filteredCards[0].innerHTML, /他角双面/);

  // 切回「全部」，点损坏 XML 手札 -> 不空白，降级渲染原图
  const allTypeBtn = mask.querySelectorAll('[data-al-type]').find(b => b.dataset.alType === 'all');
  allTypeBtn.click();
  await tick(); await tick();
  const badFolioCard = env.doc.getElementById('fg_album_body').firstChild.children.find(c => c.innerHTML.includes('坏XML手札'));
  badFolioCard.click();
  await tick(); await tick();
  const fallbackStage = env.doc.getElementById('fg_album_body').firstChild;
  assert.equal(fallbackStage.children[1].firstChild.src, 'https://example.test/f.png');

  // 关闭相册时必须解绑 visualViewport 监听并移除遮罩
  atlas.Chatu8FolioRuntime.closeBoundAlbumModal();
  assert.equal(env.doc.getElementById('fg_bound_album_mask'), null);
  assert.equal(vvRemoved.length, vvAdded.length);
});

test('v6159 · 双核 35 放行（分享码/自动套用/说明包）与服装专规防劣化对齐', async t => {
  const makeP35 = (g = '百变混搭', c = '随题材自由', a = '随题材换装') => {
    const entries = preset();
    entries[0].content = entries[0].content
      .replace(/pri双核全体验32/g, 'pri双核全体验35')
      .replace(
        '{@setvar::通用画外互动挂件协议::',
        `{@setvar::背面本子题材::${g}@}\n{@setvar::背面本子人数::${c}@}\n{@setvar::背面本子服装::${a}@}\n{@setvar::通用画外互动挂件协议::`
      );
    return entries;
  };

  const h = await mounted(t, 32, { directorV23: { ...doublePref, doubleBackFlavor: 'secret_spicy' } });
  h.preset.entries = makeP35('百合芳华', '双人对手', '漆皮兔女郎');
  h.tab('director');
  const view = h.B.capture();
  assert.equal(view.gen, 35);
  assert.equal(view.spicyGenre, '百合芳华');

  // 1) 分享码编解码放行 sourceGen = 35，拒绝 sourceGen = 36
  const P = h.atlas.DirectorProfiles;
  const saved35 = P.saveCurrent('双核35测试方案', view);
  assert.equal(saved35.sourceGen, 35);
  const code = P.exportCode(saved35.id);
  const decoded = P.decode(code);
  assert.equal(decoded.sourceGen, 35);
  assert.equal(decoded.payload.spicyGenre, '百合芳华');
  assert.throws(() => P.validate({ schemaVersion: 1, name: '超界1000', adapter: 'dual-core', sourceGen: 1000, payload: { mode: '单格_轮换', count: 7 } }));

  // 2) auto 套用放行 gen = 35
  const daily = P.list().find(p => p.id === 'builtin_daily');
  const autoRes = h.B.applyProfile(daily, { auto: true, view });
  assert.equal(autoRes.ok, true);
  assert.equal(autoRes.view.gen, 35);

  // 3) 服装全局专规与主题配方已对齐双核 35 防劣化条款（无俯身撑桌、无双重焊死 1.1::、允许看脸近景裁净下装）
  const D = h.atlas.DirectorDualCore;
  for (const mode of ['色气暴改', '直球走光', '内衣走光', '泳装']) {
    for (const quotaMode of ['all', 'default70']) {
      const rule = D.buildWardrobeGlobalVars(mode, '仅女角', 7, { peekQuotaMode: quotaMode })['服装演出全局专规'];
      assert.doesNotMatch(rule, /俯身撑桌/);
      assert.doesNotMatch(rule, /同时焊死在母件与第三段/);
      assert.match(rule, /禁母件与细节段双重刷两遍 1\.1::print::/);
      assert.match(rule, /严禁洗成纯色素布/);
      if (mode !== '泳装') {
        assert.match(rule, /禁双人同俯趴桌面/);
        assert.match(rule, /裁.*下装|裁掉画外/);
      }
    }
  }
  const recipe = h.atlas.WardrobeThemes.selectThemeRecipeByGender('theme:bunny', 1, 'A');
  assert.match(recipe, /继承原衣轻材质/);
  assert.match(recipe, /禁双重刷两遍 1\.1::print::/);
  assert.match(recipe, /禁洗成纯色素布/);
});

test('v61510 · 双核 36 多格/分格小漫双面、320 题材库与洗牌袋、逐张独立折叠、自由配张数、防双推与 DNA v4.4.0 @equip 桥', async t => {
  const makeP36 = (g = '百变混搭', c = '随题材自由', a = '随题材换装') => {
    const entries = preset();
    entries[0].content = entries[0].content
      .replace(/pri双核全体验32/g, 'pri双核全体验36')
      .replace(
        '{@setvar::通用画外互动挂件协议::',
        `{@setvar::背面本子题材::${g}@}\n{@setvar::背面本子人数::${c}@}\n{@setvar::背面本子服装::${a}@}\n{@setvar::通用画外互动挂件协议::`
      );
    return entries;
  };

  const h = await mounted(t, 32, { directorV23: { ...doublePref, doubleBackFlavor: 'secret_spicy', doubleBackMaxCount: 3 } });
  h.preset.entries = makeP36('百变混搭', '随题材自由', '随题材换装');
  h.tab('director');
  const D = h.atlas.DirectorDualCore, P = h.atlas.DirectorProfiles;
  let view = h.B.capture();
  assert.equal(view.gen, 36);

  // 1) 多格漫画与分格小漫双面解封（仅 gen >= 36）+ 多格 y>=3 提前预警
  assert.deepEqual(D.computeCleanSingleSlotBounds(4, '多格_纯漫画', view.mix, 35), { minClean: 0, maxClean: 0 });
  assert.deepEqual(D.computeCleanSingleSlotBounds(4, '多格_纯漫画', view.mix, 36), { minClean: 4, maxClean: 4 });
  assert.deepEqual(D.computeCleanSingleSlotBounds(4, '多格_拍立得', view.mix, 36), { minClean: 4, maxClean: 4 });
  assert.deepEqual(D.computeCleanSingleSlotBounds(4, '多格_明信片', view.mix, 36), { minClean: 4, maxClean: 4 });
  const mRot36 = D.computeCleanSingleSlotBounds(7, '多格_轮换', { mBase: true, mCarriers: ['m_polaroid', 'm_folio'], mRatio: '4:3' }, 36);
  assert.ok(mRot36.maxClean < 7 && mRot36.minClean >= 5);
  const mProto36 = D.buildSingleProtocolVars(view.mix, '开', '多格_轮换', '双格手札', 36, null, { ...doublePref, doubleBackMaxCount: 2 }, 7, view);
  assert.match(mProto36['多格轮换前端附加协议'], /正片双面·多格一页完结小漫/);
  assert.match(mProto36['多格轮换前端附加协议'], /<double_back>/);
  const mHintWarn = D.doubleHint({ engine: '多格', mode: '多格_纯漫画', count: 4, egg: '关', gen: 36, mix: view.mix }, { ...doublePref, doubleBackMaxCount: 3 }, 0);
  assert.match(mHintWarn, /背面 >= 3 页时易触发输出截断/);
  const eggComic35 = D.buildEggFrontendVars('分格小漫', '开', 1, '轻小表情', null, 0, null, 35, { ...doublePref, eggDoubleBack: true }, view);
  const eggComic36 = D.buildEggFrontendVars('分格小漫', '开', 1, '轻小表情', null, 0, null, 36, { ...doublePref, eggDoubleBack: true }, view);
  assert.doesNotMatch(eggComic35['彩蛋形式与前端互动专规'], /<double_back>/);
  assert.match(eggComic36['彩蛋形式与前端互动专规'], /<double_back>/);

  // 2) 16 大本子流派 × 20 = 320 题库 + 数字索引洗牌袋 20 题零重与跨袋防连重 + 同轮多槽零撞题
  assert.equal(D.DOUJIN_GENRE_LIBRARY.length, 16);
  assert.equal(D.DOUJIN_ALL_THEMES.length, 320);
  assert.equal(new Set(D.DOUJIN_ALL_THEMES.map(x => x.theme)).size, 320);
  const bags = {};
  const firstRound = [];
  let prev = '';
  for (let i = 0; i < 20; i++) {
    prev = D.drawDoujinFromBag('ntr_classic', bags, prev);
    firstRound.push(prev);
  }
  assert.equal(new Set(firstRound).size, 20);
  assert.ok(Array.isArray(bags.ntr_classic) && bags.ntr_classic.length === 0);
  const nextAfterReshuffle = D.drawDoujinFromBag('ntr_classic', bags, prev);
  assert.notEqual(nextAfterReshuffle, prev);
  assert.ok(bags.ntr_classic.every(n => Number.isInteger(n) && n >= 0 && n < 20));
  assert.deepEqual(D.sanitizeDoujinShuffleBags({ ntr_classic: [0, 19, 20, -1, 'old_str', 0] }), { ntr_classic: [0, 19] });

  const fixedTheme = D.DOUJIN_GENRE_LIBRARY[0].themes[0];
  const rolled = D.advanceDoubleBackAutoRoll({
    ...doublePref, doubleBackMaxCount: 3, doubleBackAssignMode: 'per_slot', globalAutoCat: 'wager_costume',
    doubleBackSlots: [
      { flavor: 'secret_spicy', autoCat: '', genre: fixedTheme, cast: 'follow', attire: 'follow' },
      { flavor: 'secret_spicy', autoCat: 'ntr_classic', genre: 'follow', cast: 'follow', attire: 'follow' },
      { flavor: 'secret_spicy', autoCat: 'ntr_classic', genre: 'follow', cast: 'follow', attire: 'follow' },
    ],
  }, { ...view, count: 4, mode: '单格_纯插图', gen: 36 });
  assert.ok(rolled && rolled.globalRolled && rolled.slotRolled);
  assert.notEqual(rolled.nextV23.doubleBackSlots[1].genre, fixedTheme);
  assert.notEqual(rolled.nextV23.doubleBackSlots[2].genre, fixedTheme);
  assert.notEqual(rolled.nextV23.doubleBackSlots[1].genre, rolled.nextV23.doubleBackSlots[2].genre);

  // 3) 导演台 per_slot 默认折叠一行摘要 + 点「编辑 ▾」展开
  h.B.commit(h.B.capture(), { kind: 'v23', patch: { doubleBackAssignMode: 'per_slot', doubleBackMaxCount: 2 } });
  h.tab('director');
  const getDetail = i => h.pane.querySelectorAll('[data-dir-db-slot-detail]').find(el => el.dataset.dirDbSlotDetail === String(i));
  const detail0 = getDetail(0);
  assert.ok(detail0 && detail0.hidden === true);
  h.click('dir-db-slot-toggle', '0');
  assert.equal(getDetail(0).hidden, false);

  // 4) 轮换载体自由精准配张数（sCounts/mCounts）无损往返、超额截断与分享码
  const rMix1 = h.B.commit(h.B.capture(), { kind: 'mix', scope: 's', value: 'count:polaroid:+1' });
  assert.equal(rMix1.ok, true);
  assert.equal(rMix1.view.custom.length, 0);
  assert.deepEqual(rMix1.view.mix.sCounts, { polaroid: 1 });
  const rMix2 = h.B.commit(rMix1.view, { kind: 'mix', scope: 's', value: 'count:polaroid:5' });
  const rMix3 = h.B.commit(rMix2.view, { kind: 'mix', scope: 's', value: 'count:base:4' });
  assert.equal(rMix3.ok, true);
  const allocOver = D.buildMixVariablesAndPreview(7, rMix3.view.mix, 36).s;
  assert.equal(allocOver.overflow, true);
  assert.equal(allocOver.rawLockedSum, 9);
  const saved36 = P.saveCurrent('双核36精准配额', rMix3.view);
  const dec36 = P.decode(P.exportCode(saved36.id));
  assert.deepEqual(dec36.payload.mix.sCounts, { base: 4, polaroid: 5 });
  const rMixAuto = h.B.commit(rMix3.view, { kind: 'mix', scope: 's', value: 'count:all:auto' });
  assert.equal(rMixAuto.view.mix.sCounts, undefined);
  assert.equal(rMixAuto.view.custom.length, 0);

  // 5) 三档下装裁剪与 Q 版小表情解禁 + 说明包向前兼容 p36~p999
  const wRule = D.buildWardrobeGlobalVars('内衣走光', '仅女角', 7)['服装演出全局专规'];
  assert.match(wRule, /胸肩 portrait 裁净下装，半身 upper body 留腰裙裤仅裁掉画外腿袜鞋防退远/);
  const snsProto = D.buildUniversalAttachmentProtocol({ ...doublePref, backCardMode: 'off', snsAttachmentScope: 'all' }, '开', '单格_纯插图', 36, 4, view.mix, view);
  assert.match(snsProto, /严禁拆左上 Q 版小头像槽/);
  assert.match(snsProto, /circular profile picture icon/);
  assert.match(snsProto, /chibi inset/);
  assert.equal(h.atlas.GuidePackLoader.applyToCatalog(pack()), true);
  assert.equal(h.atlas.GuidePackLoader.applyToCatalog({ ...pack(), version: '6.99.0-p999', presetBaseline: 'pri双核全体验999' }), true);
  assert.equal(h.atlas.GuidePackLoader.applyToCatalog({ ...pack(), version: '6.99.0-p1000', presetBaseline: 'pri双核全体验1000' }), false);

  // 6) scheduleAutoEggRotate 排除 ch-llm-execute-response 并按 reqId 去重
  let rotCalls = 0;
  const origRot = h.atlas.DirectorBridge.rotateEggFrontendIfAuto;
  h.atlas.DirectorBridge.rotateEggFrontendIfAuto = () => { rotCalls++; };
  t.after(() => { h.atlas.DirectorBridge.rotateEggFrontendIfAuto = origRot; });
  const imgResp = { id: 'req_dedupe_1', success: true, data: { reply: '<image><prompts><scene_composition>test</scene_composition></prompts></image>' } };
  const wait0 = () => new Promise(r => setTimeout(r, 15));
  h.atlas.Chatu8SnsRuntime._onLlmResponse(imgResp, 'ch-llm-execute-response');
  await wait0();
  assert.equal(rotCalls, 0);
  h.atlas.Chatu8SnsRuntime._onLlmResponse(imgResp, 'ch-llm-image-gen-response');
  h.atlas.Chatu8SnsRuntime._onLlmResponse(imgResp, 'ch-llm-image-gen-response');
  await wait0();
  assert.equal(rotCalls, 1);

  // 7) DNA v4.4.0 武器装备DNA (@equip) 仅切前两竖线保留内部 |、跨楼持久与 <v4.4.0 静默降级
  const WS = h.atlas.WardrobeSnapshots, WB = h.atlas.WardrobeDnaBridge, Cast = h.atlas.WardrobeCasting;
  const equipStr = '武器1{绯红长枪|crimson spear, ornate tip}；装备1{银色鸢盾|silver kite shield}';
  assert.equal(WS.cleanEquipPrompt(equipStr), equipStr);
  assert.equal(WS.cleanEquipPrompt('none'), 'none');
  h.ctx.chat = [{ mes: '塞蕾娜拔出长枪', is_user: false }];
  const eqRes = await Cast.parseAndApplyWardrobeSave(`<wardrobe_save>\n@equip|塞蕾娜|${equipStr}\n</wardrobe_save>`, 'chat', null, null, null, { floorId: 0 });
  assert.equal(eqRes.applied, true);
  assert.equal(eqRes.events[0].kind, 'equip');
  assert.equal(eqRes.events[0].equip, equipStr);
  const stAfterEq = await Cast.loadChatStore('chat');
  assert.equal(stAfterEq.roles['塞蕾娜'].weaponEquipment, equipStr);

  // 旧版 < v4.4.0 DNA 拒绝未知字段 weaponEquipment 时 safePatchRoleParts 自动剥离无感重试
  const calls = [];
  const legacyApi = {
    patchRoleParts(target, patch) {
      calls.push({ target, keys: Object.keys(patch) });
      if (Object.hasOwn(patch, 'weaponEquipment')) throw new Error('unknown field weaponEquipment');
      return { ok: true };
    },
  };
  const fallbackRes = WB.safePatchRoleParts(legacyApi, '塞蕾娜', { outfitDetails: 'red ribbon', weaponEquipment: equipStr }, {});
  assert.equal(fallbackRes.ok, true);
  assert.deepEqual(calls.map(c => c.keys), [['outfitDetails', 'weaponEquipment'], ['outfitDetails']]);
  assert.equal(WB.hasEquipField({ parts: { weaponEquipment: '' }, fields: {} }), true);
  assert.equal(WB.hasEquipField({ parts: { outfit: {} }, fields: { '衣服小细节': '' } }), false);
});

test('v61511 · @equip 删楼回档与DNA闭环、per_slot升档、彩蛋36让路、背面Text换行归一化、自由配张数上下界与台账equip', async t => {
  const makeP36 = () => {
    const entries = preset();
    entries[0].content = entries[0].content
      .replace(/pri双核全体验32/g, 'pri双核全体验36')
      .replace(
        '{@setvar::通用画外互动挂件协议::',
        '{@setvar::背面本子题材::百变混搭@}\n{@setvar::背面本子人数::随题材自由@}\n{@setvar::背面本子服装::随题材换装@}\n{@setvar::通用画外互动挂件协议::'
      );
    return entries;
  };
  const h = await mounted(t, 32, { directorV23: { ...doublePref, doubleBackFlavor: 'angle', doubleBackAssignMode: 'per_slot', doubleBackMaxCount: 2 } });
  h.preset.entries = makeP36();
  h.tab('director');
  const D = h.atlas.DirectorDualCore, B = h.B, Cast = h.atlas.WardrobeCasting, WB = h.atlas.WardrobeDnaBridge;

  // 1) @equip 删楼/回档清空幽灵武器、回退旧武器并同步 DNA，且 autoArchive=false 下不被旧 DNA 覆盖 @equip|none
  const dnaMap = new Map([['阿尔托莉雅', { baseName: '阿尔托莉雅', formName: '', parts: { weaponEquipment: '' }, fields: { '姓名': '阿尔托莉雅', '武器装备DNA': '' } }]]);
  let beforeSendHook = null;
  const mockDna = {
    apiVersion: 2,
    getStatus: () => ({ enabled: true, sendEnabled: true }),
    listRoles: () => [...dnaMap.values()],
    getRole: (base) => dnaMap.get(base) || null,
    registerBeforeSend: (_id, fn) => { beforeSendHook = fn; },
    unregisterBeforeSend: () => { beforeSendHook = null; },
    registerOnChange: () => true,
    unregisterOnChange: () => {},
    patchRoleParts(target, patch) {
      const r = dnaMap.get(target);
      if (!r) return { ok: false };
      if (Object.hasOwn(patch, 'weaponEquipment')) {
        r.parts.weaponEquipment = patch.weaponEquipment;
        r.fields['武器装备DNA'] = patch.weaponEquipment;
      }
      return { ok: true };
    },
  };
  const origDna = globalThis.Chatu8DNA;
  globalThis.Chatu8DNA = mockDna;
  t.after(() => { WB.unregisterHook(); globalThis.Chatu8DNA = origDna; });

  const ck = h.atlas.Chatu8SnsStore.getCurrentChatKey();
  h.ctx.chat = [
    { mes: '第0楼，阿尔托莉雅空手站在庭院。', is_user: false },
    { mes: '用户发言', is_user: true },
    { mes: '第2楼，阿尔托莉雅拔出誓约胜利之剑。', is_user: false },
  ];
  await Cast.parseAndApplyWardrobeSave('<wardrobe_save>\n@equip|阿尔托莉雅|武器1{name:Excalibur}\n</wardrobe_save>', ck, null, null, null, { floorId: 2 });
  assert.equal((await Cast.loadChatStore(ck)).roles['阿尔托莉雅'].weaponEquipment, '武器1{name:Excalibur}');
  assert.equal(dnaMap.get('阿尔托莉雅').fields['武器装备DNA'], '武器1{name:Excalibur}');
  // 删第2楼 -> 回到第0楼无武器，图鉴与 DNA 必须同时清空
  h.ctx.chat.pop();
  await Cast.reconcileTimeline(ck, 'delete');
  assert.equal((await Cast.loadChatStore(ck)).roles['阿尔托莉雅'].weaponEquipment, '');
  assert.equal(dnaMap.get('阿尔托莉雅').fields['武器装备DNA'], '');

  // 第0楼有旧武器 Invisible Air -> 第2楼换 Excalibur -> 删第2楼后图鉴与 DNA 同步回到 Invisible Air
  h.ctx.chat = [
    { mes: '第0楼，风王结界缠绕剑身。', is_user: false },
    { mes: '用户发言', is_user: true },
    { mes: '第2楼，解放真名 Excalibur。', is_user: false },
  ];
  await Cast.parseAndApplyWardrobeSave('<wardrobe_save>\n@equip|阿尔托莉雅|武器1{name:Invisible Air}\n</wardrobe_save>', ck, null, null, null, { floorId: 0 });
  await Cast.parseAndApplyWardrobeSave('<wardrobe_save>\n@equip|阿尔托莉雅|武器1{name:Excalibur}\n</wardrobe_save>', ck, null, null, null, { floorId: 2 });
  assert.equal(dnaMap.get('阿尔托莉雅').fields['武器装备DNA'], '武器1{name:Excalibur}');
  h.ctx.chat.pop();
  await Cast.reconcileTimeline(ck, 'delete');
  assert.equal((await Cast.loadChatStore(ck)).roles['阿尔托莉雅'].weaponEquipment, '武器1{name:Invisible Air}');
  assert.equal(dnaMap.get('阿尔托莉雅').fields['武器装备DNA'], '武器1{name:Invisible Air}');

  // autoArchive=false 时 @equip|none 清空本地后，不被旧 DNA 反向覆盖，且 beforeSend 压空残留 dnaEq
  Cast.updateConfig({ wardrobeLockBaseWhenNoDna: false });
  t.after(() => Cast.updateConfig({ wardrobeLockBaseWhenNoDna: true }));
  await Cast.parseAndApplyWardrobeSave('<wardrobe_save>\n@equip|阿尔托莉雅|none\n</wardrobe_save>', ck, null, null, null, { floorId: 0 });
  const stNoArch = await Cast.loadChatStore(ck);
  assert.equal(stNoArch.roles['阿尔托莉雅'].weaponEquipment, '');
  assert.equal(dnaMap.get('阿尔托莉雅').fields['武器装备DNA'], '武器1{name:Invisible Air}');
  Cast.reconcileStoreWithAuthoritativeDna(stNoArch, mockDna, { '阿尔托莉雅': { '武器装备DNA': '武器1{name:Invisible Air}', _updated: Date.now() + 9999 } });
  assert.equal(stNoArch.roles['阿尔托莉雅'].weaponEquipment, '');
  const sendEntry = { baseName: '阿尔托莉雅', formName: '', parts: { weaponEquipment: '武器1{name:Invisible Air}' }, fields: { '武器装备DNA': '武器1{name:Invisible Air}' }, patch: {} };
  assert.ok(typeof beforeSendHook === 'function');
  beforeSendHook({ entries: [sendEntry], floorId: 0 });
  assert.equal(sendEntry.patch.weaponEquipment, '');

  // 2) per_slot 风味自动升档：全局 doubleBackFlavor='angle' 点一键抽齐后自动升为 secret_spicy 不静默丢题材
  h.tab('director');
  h.click('v23-db-roll-all');
  const protoAfterRoll = h.preset.entries[0].content;
  assert.match(protoAfterRoll, /🎯背面#1：手法=secret_spicy｜题材=/);
  assert.doesNotMatch(protoAfterRoll, /🎯背面#1：手法=angle/);

  // 3) 双核 36 彩蛋双面让路兼容（拍立得让路分格小漫仍画 2~4 格双面小漫；gen=35 保持禁用）
  const egg36 = D.buildEggFrontendVars('拍立得', '开', 1, '轻小表情', null, 0, null, 36, { ...doublePref, eggDoubleBack: true }, B.capture())['彩蛋形式与前端互动专规'];
  const egg35 = D.buildEggFrontendVars('拍立得', '开', 1, '轻小表情', null, 0, null, 35, { ...doublePref, eggDoubleBack: true }, B.capture())['彩蛋形式与前端互动专规'];
  assert.doesNotMatch(egg36, /改用秘藏手札或分格小漫则禁用/);
  assert.match(egg36, /切为 🗯️分格小漫，背面同步画成 1 页 2~4 格独立闭环番外小漫/);
  assert.match(egg35, /改用秘藏手札或分格小漫则禁用/);

  // 4) 多格 <double_back> 对白换行保真与多行重复 Text: 归一化
  h.ctx.chat = [{
    mes: '<image><size>832x1216</size><prompts><scene_composition>front scene.\nText: 正面\n\n副标</scene_composition></prompts>' +
      '<double_back><back_scene>comic back.\nText: 愿赌服输☆\n\n呜…不许拍！</back_scene>' +
      '<back_char_1><back_prompt>1girl, solo</back_prompt><back_centers>{0.500,0.500}</back_centers></back_char_1></double_back></image>',
    is_user: false,
  }];
  h.atlas.captureChatu8RawTextSnapshots({ prompt: 'Scene Composition: comic back. Text: 愿赌服输☆呜…不许拍！, 832x1216;' });
  const repaired = h.atlas.repairNovelAIFetchBody(JSON.stringify({
    model: 'nai-diffusion-4-5-full',
    parameters: { v4_prompt: { caption: { base_caption: 'comic back. Text: 愿赌服输☆呜…不许拍！, very aesthetic, masterpiece, no text' } } },
  }), false);
  assert.ok(repaired);
  assert.match(JSON.parse(repaired).parameters.v4_prompt.caption.base_caption, /Text: 愿赌服输☆\n\n呜…不许拍！$/);
  const parsedMultiText = h.atlas.Chatu8DoubleImageRuntime.parseXml(
    '<image><size>832x1216</size><prompts><scene_composition>front</scene_composition></prompts>' +
    '<double_back><back_scene>comic page.\nText: 第一句\n\nText: 第二句</back_scene>' +
    '<back_char_1><back_prompt>1girl</back_prompt><back_centers>{0.500,0.500}</back_centers></back_char_1></double_back></image>',
    '832x1216'
  );
  assert.ok(parsedMultiText);
  assert.match(parsedMultiText.backRequestPrompt, /Text: 第一句\n\n第二句/);

  // 5) 自由配张数上下界与跨设备保 ratio
  assert.deepEqual(
    D.computeCleanSingleSlotBounds(7, '单格_轮换', { ...D.defaultMixPref(36), sBase: true, sCarriers: ['polaroid', 'folio'], sCounts: { polaroid: 5 } }, 36),
    { minClean: 5, maxClean: 7 }
  );
  let vr = B.commit(B.capture(), { kind: 'mix', scope: 's', value: '3:4' }).view;
  vr = B.commit(vr, { kind: 'mix', scope: 's', value: 'count:polaroid:1' }).view;
  const freshInspect = D.inspect(h.preset.entries, null);
  assert.equal(freshInspect.state.mix.sRatio, '3:4');
  assert.equal(freshInspect.state.custom.length, 0);

  // 6) 衣柜台账 equip 统计与 ⚔️ 图标渲染
  const eqStore = await Cast.loadChatStore(ck);
  eqStore.updateLog = [{ id: 'log_eq_1', ts: Date.now(), category: 'equip', floor: 2, roleName: '阿尔托莉雅', summary: '「阿尔托莉雅」更新了武器装备', diffs: [{ field: '武器装备', before: '', after: 'Excalibur' }] }];
  await Cast.saveChatStore(eqStore);
  await h.atlas.WardrobeUI.openCrewDrawer();
  await tick();
  const crewDlg = h.doc.getElementById('fg_wardrobe_crew_dlg');
  assert.ok(crewDlg);
  assert.match(crewDlg.innerHTML, /背景\/道具\/武器 1/);
  const toggleBtn = crewDlg.querySelectorAll('[data-wd-act]').find(b => b.dataset.wdAct === 'toggle-ledger');
  assert.ok(toggleBtn);
  crewDlg.dispatchEvent({ type: 'click', target: toggleBtn, stopPropagation() {}, preventDefault() {} });
  await tick();
  assert.match(crewDlg.innerHTML, /⚔️/);
});

test('v61512 · 统一多张不撞大类自动分签、限定自选大类池、per_slot兜底折叠与双行全文、自定义框防污染、多格统一页单位与双核37无感兼容', async t => {
  const makeP37 = () => {
    const entries = preset();
    entries[0].content = entries[0].content
      .replace(/pri双核全体验32/g, 'pri双核全体验37')
      .replace(
        '{@setvar::通用画外互动挂件协议::',
        '{@setvar::背面本子题材::百变混搭@}\n{@setvar::背面本子人数::随题材自由@}\n{@setvar::背面本子服装::随题材换装@}\n{@setvar::通用画外互动挂件协议::'
      );
    return entries;
  };
  const h = await mounted(t, 32, { directorV23: { ...doublePref, doubleBackFlavor: 'secret_spicy', doubleBackAssignMode: 'unified', doubleBackMaxCount: 3 } });
  h.preset.entries = makeP37();
  h.tab('director');
  const D = h.atlas.DirectorDualCore, B = h.B;
  let view = B.capture();
  assert.equal(view.gen, 37);
  assert.equal(view.repairs, 0);
  assert.equal(h.atlas.GuidePackLoader.applyToCatalog(pack()), true);

  // 1) unified + globalAutoCat='all' + K=3：抽 3 个不同大类题材，#00 写入 🎯背面#1~#3，且不污染 #fg_dir_spicy_custom
  const gAutoSel = h.byId('fg_dir_global_autocat');
  gAutoSel.value = 'all';
  h.pane.dispatchEvent({ type: 'change', target: gAutoSel, stopPropagation() {} });
  const v23All = D.normalizeV23Pref(h.cfg().directorV23);
  assert.equal(v23All.globalAutoCat, 'all');
  assert.equal(v23All.globalRolledGenres.length, 3);
  assert.equal(new Set(v23All.globalRolledGenres).size, 3);
  const catsAll = v23All.globalRolledGenres.map(g => D.DOUJIN_THEME_CAT_MAP.get(g));
  assert.equal(new Set(catsAll).size, 3);
  const univAll = D.inspect(h.preset.entries).slots.get(univ).value;
  assert.match(univAll, /🎯背面#1：手法=secret_spicy｜题材=/);
  assert.match(univAll, /🎯背面#2：手法=secret_spicy｜题材=/);
  assert.match(univAll, /🎯背面#3：手法=secret_spicy｜题材=/);
  assert.equal(h.byId('fg_dir_spicy_custom').value, '');
  assert.equal(h.byId('fg_dir_global_roll_preview').hidden, false);
  assert.match(h.byId('fg_dir_global_roll_preview').innerHTML, /#1.*#2.*#3/s);

  // 生图完成自动轮换后，3 张全部换新且仍保持 3 个不同大类
  const beforeRot = v23All.globalRolledGenres.slice();
  B.rotateEggFrontendIfAuto();
  const afterRot = D.normalizeV23Pref(h.cfg().directorV23).globalRolledGenres;
  assert.equal(afterRot.length, 3);
  assert.equal(new Set(afterRot.map(g => D.DOUJIN_THEME_CAT_MAP.get(g))).size, 3);
  assert.notDeepEqual(afterRot, beforeRot);

  // 2) 限定自选大类池 custom：只抽勾选大类，K=2 必跨类，K=3 仍不重题
  gAutoSel.value = 'custom';
  h.pane.dispatchEvent({ type: 'change', target: gAutoSel, stopPropagation() {} });
  assert.equal(h.byId('fg_dir_autocat_pool').hidden, false);
  const twoCats = ['wager_costume', 'pure_yuri_onsen'];
  const bags2 = {};
  const roll2 = D.rollUnifiedDoubleBackGenres({ globalAutoCat: 'custom', globalAutoCats: twoCats }, 2, bags2);
  assert.equal(roll2.length, 2);
  assert.equal(new Set(roll2.map(g => D.DOUJIN_THEME_CAT_MAP.get(g))).size, 2);
  assert.ok(roll2.every(g => twoCats.includes(D.DOUJIN_THEME_CAT_MAP.get(g))));
  const roll3 = D.rollUnifiedDoubleBackGenres({ globalAutoCat: 'custom', globalAutoCats: twoCats }, 3, bags2);
  assert.equal(roll3.length, 3);
  assert.equal(new Set(roll3).size, 3);
  assert.ok(roll3.every(g => twoCats.includes(D.DOUJIN_THEME_CAT_MAP.get(g))));

  // 3) per_slot 模式下：全局风味与本子题材默认收起为兜底折叠条，#1~#K 双行显示完整题材不截断，且支持槽位 custom 池与一键不撞大类
  h.click('v23-doubleBackAssignMode', 'per_slot');
  const getShowEl = k => h.pane.querySelectorAll('[data-dir-show]').find(el => el.dataset.dirShow === k);
  assert.equal(getShowEl('dbGlobalToggle').hidden, false);
  assert.equal(getShowEl('dbGlobalFlavor').hidden, true);
  assert.equal(getShowEl('dbSpicy').hidden, true);
  h.click('v23-db-roll-all');
  const slotsBoxHtml = h.byId('fg_dir_db_slots_body').innerHTML;
  const rolledSlots = D.normalizeV23Pref(h.cfg().directorV23).doubleBackSlots.slice(0, 3);
  assert.equal(new Set(rolledSlots.map(s => D.DOUJIN_THEME_CAT_MAP.get(s.genre))).size, 3);
  for (const s of rolledSlots) assert.ok(slotsBoxHtml.includes(s.genre));
  assert.doesNotMatch(slotsBoxHtml, /fg-dir-db-slot-sum/);
  // 点开兜底折叠条即可见全局风味与题材区
  h.click('dir-db-global-toggle');
  assert.equal(getShowEl('dbGlobalFlavor').hidden, false);
  assert.equal(getShowEl('dbSpicy').hidden, false);

  // 4) 多格模式下背面标题与快捷按钮单位统一为「页」
  B.commit(B.capture(), { kind: 'mode', value: '多格_纯漫画' });
  h.tab('director');
  const titleEl = h.pane.querySelectorAll('[data-dir-text]').find(el => el.dataset.dirText === 'dbCountTitle');
  assert.equal(titleEl.textContent, '正片给几页配背面');
  assert.equal(h.find('v23-doubleBackMaxCount', '1').textContent, '1 页');
  assert.equal(h.find('v23-doubleBackMaxCount', '2').textContent, '2 页');
  assert.match(h.find('v23-doubleBackMaxCount', 'all').textContent, /全部配背面 \(\d+页\)/);
});
