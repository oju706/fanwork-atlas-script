import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mounted,env } from './helpers/v690-director.mjs';

test('从纯插图、无文字、彩蛋关出发，同时发现两组全部模式和四组入口',async t=>{
  const {pane,quick,F,find,click,label,saves,atlas,B,byId} = await mounted(t);
  assert.equal(F.modeCount,14);
  assert.deepEqual(['单格','多格'].map(k=>F.modes(k).length),[9,5]);
  const modes = pane.querySelectorAll('[data-dir-mode]');
  assert.equal(modes.length,14);
  for (const m of F.modes()) {
    assert.equal(find('mode',m.key).disabled,false);
    assert.ok(pane.innerHTML.includes('aria-label="'+m.engine+' '+m.label+'"'));
    assert.ok(atlas.DirectorHelp.HELP_INDEX_MAP.has('mode_'+m.key));
  }
  assert.ok(!pane.innerHTML.includes('data-dir-show="多格"'));
  assert.ok(quick.innerHTML.includes('全部 14 种画面'));
  assert.ok(atlas.DirectorHelp.HELP_CATALOG[0].effect.includes('14 种'));
  for (const f of F.catalog) {
    assert.ok(pane.innerHTML.includes(f.label));
    assert.ok(find('feature',f.id));
  }
  assert.match(label('next'),/纯插图 5 张.*文字关.*无彩蛋/);
  assert.match(label('state_eggMode'),/已关.*3 张/);
  click('mode','单格_纯插图');
  assert.equal(saves(),0);
  click('close-help','',byId('fg_director_help'));
  click('mode','多格_纯漫画');
  assert.equal(B.capture().engine,'多格');
  assert.equal(saves(),1);
  assert.match(label('next',quick),/纯漫画 5 页/);
  assert.equal(label('next'),label('next',quick));
  assert.equal(find('mode','多格_纯漫画').getAttribute('aria-pressed'),'true');
  assert.match(label('undo'),/纯漫画/);
});

test('未启用的手札先只读，单存版式不改模式、文字、名单，组合切换一次写入且可撤回',async t=>{
  const {click,byId,label,preset,B,saves,find,doc} = await mounted(t);
  const before = structuredClone(preset), mix = B.capture().mix;
  click('feature','folioLayout');
  assert.equal(byId('fg_detail_folioLayout').hidden,false);
  click('folioLayout','整页笔记');
  assert.match(label('draftLayout'),/仅查看.*整页笔记/);
  click('close-feature','folioLayout');
  assert.deepEqual(preset,before);
  assert.equal(saves(),0);
  click('feature','folioLayout');
  click('folioLayout','整页笔记');
  click('save-layout');
  const v = B.capture();
  assert.equal(v.folioLayout,'整页笔记');
  assert.equal(v.bubble,'关');
  assert.equal(v.mode,'单格_纯插图');
  assert.deepEqual(v.mix,mix);
  assert.equal(saves(),1);
  const remembered = structuredClone(preset);
  click('folioLayout','交替混排');
  click('combo','folio');
  assert.equal(saves(),2);
  assert.equal(B.capture().mode,'单格_手札');
  assert.equal(B.capture().bubble,'开');
  assert.match(label('next'),/交替混排/);
  assert.equal(B.capture().canUndo,true);
  click('ctrl-undo');
  assert.equal(saves(),3);
  assert.deepEqual(preset,remembered);
  assert.equal(doc.activeElement,find('feature','folioLayout'));
});

test('纯净无字只暂停单格拍立得效果，开关保留，双页同步',async t=>{
  const {click,B,label,quick,F} = await mounted(t);
  click('bubble');
  click('feature','polaroidStyle');
  click('polaroid','纯净无字');
  click('combo','polaroid');
  assert.equal(B.capture().bubble,'开');
  assert.match(label('next',quick),/本张无字.*全局文字仍开/);
  click('mode','多格_拍立得');
  assert.equal(F.resolveFeatureState(B.capture()).polaroidStyle.active,true);
  assert.doesNotMatch(label('next'),/本张无字/);
  assert.match(label('next'),/文字开/);
});

test('查找日常别名并定位、聚焦，清空恢复位置，功能清单可扩展',async t=>{
  const {click,byId,F,pane,doc,modal,saves,find,B} = await mounted(t);
  const scroller = modal.querySelector('.fg-body');
  scroller.scrollTop = 137;
  click('find');
  for (const [q,id] of [['日记','folioLayout'],['漫画大图','climax'],['换脸','crew'],['锁原装','wardrobeMode'],['撤销','undo']]) {
    assert.ok(F.search(q).some(f=>f.id===id));
  }
  const input = byId('fg_dir_query');
  input.value = '日记';
  input.dispatchEvent({type:'input',isComposing:true});
  assert.equal(byId('fg_dir_hits').innerHTML,'');
  input.dispatchEvent({type:'compositionend'});
  click('jump','folioLayout',byId('fg_dir_hits'));
  assert.equal(doc.activeElement,find('feature','folioLayout'));
  assert.equal(byId('fg_detail_folioLayout').hidden,false);
  scroller.scrollTop = 900;
  click('clear-find');
  assert.equal(scroller.scrollTop,137);
  click('compact');
  assert.equal(pane.classList.contains('fg-dir-compact'),true);
  assert.equal(saves(),0);
  F.catalog.push({id:'preview',label:'封面标题',aliases:'海报',group:'画面细节',shortHelp:'选择文字位置'});
  assert.equal(F.search('海报')[0].id,'preview');
  assert.equal(F.resolveFeatureState(B.capture()).preview.supported,false);
});

test('声明式新增功能在初次挂载显示，未支持项和只读预设仍能查看说明',async t=>{
  const {atlas,doc,F,D,settings,B,saves} = env(t,15);
  F.catalog.push({id:'poster',label:'模拟标题位置',group:'画面细节',shortHelp:'选择海报标题位置'});
  D.MODES.push({key:'单格_海报',engine:'单格',label:'海报',short:'单格·海报',desc:'模拟海报'});
  await atlas.init();
  atlas.toggleModal();
  const pane = doc.getElementById('fg_pane_director');
  assert.match(pane.innerHTML,/模拟标题位置.*选择海报标题位置/s);
  assert.equal(F.resolveFeatureState(B.capture()).folioLayout.supported,false);
  settings.llm_request_type_configs.other = {context_profile:'当前'};
  atlas.renderDirectorTab();
  const v = B.capture(), st = F.resolveFeatureState(v);
  assert.equal(st.polaroidStyle.supported,true);
  assert.equal(st.polaroidStyle.writable,false);
  assert.match(st.polaroidStyle.reason,/共用/);
  assert.equal(B.applyCombo(v,{mode:'单格_手札'},'手札').ok,false);
  assert.match(doc.getElementById('fg_status_director_quick').innerHTML,/全部 15 种画面/);
  assert.equal(F.modeCount,15);
  assert.equal(saves(),0);
});

test('状态页固定两个常用位置，展开可替换，连点五次后立即保存取最终数字',async t=>{
  const {click,quick,byId,find,B,P,saves,tab,cfg,label} = await mounted(t);
  tab('status');
  click('all-modes','',quick);
  assert.equal(byId('fg_dir_all').hidden,false);
  click('favorite','单格_手札',quick);
  click('pin-mode','单格_手札',quick);
  assert.deepEqual(cfg().directorUiPrefs.quickModes,['单格_手札','多格_纯漫画']);
  assert.equal(saves(),0);
  click(quick.querySelectorAll('[data-dir-quick]')[0]);
  assert.equal(B.capture().mode,'单格_手札');
  click('numbers','',quick);
  click('count','3',quick);
  assert.equal(B.capture().count,3);
  const plus = find('step','1',quick);
  for (let i=0;i<5;i++) click(plus);
  assert.match(label('next'),/8 张/);
  const p = P.saveCurrent('快速保存');
  assert.equal(p.payload.count,8);
  assert.equal(saves(),3);
  assert.equal(B.applyProfile(p).ok,true);
  assert.equal(saves(),3);
});

test('方案弹层可保存、改名、导出、导入和取消，Esc 每次只退出一层',async t=>{
  const {byId,click,P,pressEscape,atlas,saves} = await mounted(t);
  const dialog = byId('fg_director_help');
  click('profiles','save');
  byId('fg_dir_name').value = '自建搭配';
  click('profile-write','',dialog);
  const p = P.list().at(-1);
  assert.equal(p.name,'自建搭配');
  click('profiles','manage');
  click('profile-rename',p.id,dialog);
  byId('fg_dir_name').value = '改名';
  click('profile-write',p.id,dialog);
  assert.equal(P.get(p.id).name,'改名');
  click('profiles','share');
  click('profile-export',p.id,dialog);
  const code = byId('fg_dir_code').value;
  pressEscape();
  assert.equal(atlas.OverlayStack.peek().id,'atlas-modal');
  click('profiles','share');
  byId('fg_dir_code').value = code;
  click('profile-inspect','',dialog);
  click('profile-import','',dialog);
  assert.equal(P.list().length,5);
  assert.notEqual(P.list().at(-1).id,p.id);
  assert.equal(saves(),0);
});

test('原画+推文自由混排零弹窗秒切，且仅与手札互斥',async t=>{
  const {click,B,saves} = await mounted(t);
  click('feature','mix');
  let confirmed = false;
  globalThis.confirm = () => { confirmed = true; return false; };
  // 点亮 tweet：零 confirm 弹窗，保留普通插画与原有经典载体，仅踢掉互斥的 folio
  click('mix','tweet');
  assert.equal(confirmed,false);
  let m = B.capture().mix;
  assert.equal(m.sBase,true);
  assert.ok(m.sCarriers.includes('tweet') && m.sCarriers.includes('polaroid') && !m.sCarriers.includes('folio'));
  // 点快捷「原画+推文」：一键 sBase=true + ['tweet']
  click('mix','tweet_dual');
  m = B.capture().mix;
  assert.equal(m.sBase,true);
  assert.deepEqual(m.sCarriers,['tweet']);
  // 追加拍立得后再点手札：保留普通插画与拍立得，仅将 tweet 互斥替换为 folio
  click('mix','polaroid');
  click('mix','folio');
  const next = B.capture().mix;
  assert.equal(next.sBase,true);
  assert.ok(next.sCarriers.includes('folio') && next.sCarriers.includes('polaroid') && !next.sCarriers.includes('tweet'));
  assert.equal(saves(),4);
});

test('预设追加、图鉴素材、互动与文字互相独立，方案保存可选偏好',async t=>{
  const {click,byId,B,P,label,saves,atlas,F,doc} = await mounted(t);
  click('feature','materials');
  click('materials');
  assert.equal(atlas.getEggCfg().enabled,true);
  assert.match(label('state_materials'),/提供素材，预设未要求追加彩蛋/);
  assert.equal(B.capture().egg,'关');
  assert.equal(saves(),0);
  click('egg');
  click('materials');
  assert.match(label('state_materials'),/会画彩蛋，未使用图鉴题材/);
  assert.equal(B.capture().eggCount,3);
  assert.equal(saves(),1);
  click('mode','单格_手札');
  click('bubble');
  const v = B.capture();
  assert.equal(F.resolveFeatureState(v,{enableSnsReplies:false}).folioLayout.active,false);
  assert.equal(F.resolveFeatureState(v,{enableSnsReplies:true}).folioLayout.active,true);
  const dialog = byId('fg_director_help');
  click('profiles','save');
  byId('fg_dir_name').value = '只带题材';
  click('profile-pref','materials',dialog);
  click('profile-write','',dialog);
  assert.deepEqual(P.list().at(-1).localPrefs,{materials:false});
  assert.match(label('interaction'),/已开/);
  click('interaction');
  assert.equal(doc.activeElement,byId('fg_enable_sns_replies'));
  assert.equal(saves(),3);
});

test('预览后目标变化先刷新差异，福利模板首次确认才生效，取消后保留提示',async t=>{
  const {click,byId,saves,preset,B,P} = await mounted(t);
  const dialog = byId('fg_director_help');
  let prompts = 0;
  globalThis.confirm = msg=>{assert.match(msg,/仅改女角.*原作服装保护/);return ++prompts > 1;};
  click('profiles','switch');
  preset.entries[1].content += '\n// 有新变化';
  const choose = ()=>click('use-profile','builtin_spicy',dialog);
  choose();
  assert.match(byId('fg_dir_profile_error').textContent,/已刷新差异/);
  assert.equal(prompts,0);
  choose();
  assert.equal(saves(),0);
  choose();
  assert.equal(saves(),1);
  assert.equal(B.capture().wardrobeMode,'色气暴改');
  assert.ok(P.prefs.seenNewFeatures.includes('builtin_spicy'));
  click('profiles','switch');
  choose();
  assert.equal(prompts,2);
  assert.equal(saves(),1);
});

test('窄屏尺寸、说明与可点区域的 CSS 约束',()=>{
  const css = fs.readFileSync(new URL('../src/director/director.css',import.meta.url),'utf8');
  assert.match(css,/@media\(min-width:900px\)/);
  assert.match(css,/@container \(max-width: 22em\)/);
  assert.match(css,/min-height:44px;min-width:44px/);
  assert.match(css,/font-size:max\(16px/);
  assert.match(css,/overflow-wrap:anywhere/);
});
