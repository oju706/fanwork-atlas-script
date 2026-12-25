import { createRequire } from 'node:module';
import { setupTestDom } from './atlas-dom.mjs';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
export const configKey = 'st_fanwork_greenlight_cfg_v1';

// 脱敏配置，故意将配置中心放在中间，避免把数组第一项误当成写入目标。
export function fixture(core, gen = 21) {
  const mix = core.defaultMixPref(gen);
  const vars = {
    引擎:'单格', 创作模式:'单格_纯插图', 生图数量:5, 气泡开关:'关', 彩蛋开关:'关', 高潮页数量:2,
    ...core.buildMixVariablesAndPreview(5,mix,gen).vars,
    ...core.buildPolaroidFlavorVars('轻小表情'),
    ...(gen >= 15 ? { 彩蛋数量:3, ...core.buildSingleProtocolVars(mix,'关','单格_纯插图','双格手札',gen) } : {}),
    ...(gen >= 17 ? core.buildEggFrontendVars('纯画作','关') : {}),
    ...(gen >= 19 ? core.buildWardrobeGlobalVars('原装','仅女角') : {}),
    ...(gen >= 27 ? { 载体独立控字专规: core.CARRIER_TEXT_DEFAULT } : {}),
  };
  const content = '//* pri双核全体验'+gen+'\n'+Object.entries(vars).map(([k,v])=>'{@setvar::'+k+'::'+v+'@}').join('\n');
  const entries = [{id:'note',content:'作者文本',enabled:true},{id:'center',enabled:true,role:'system',triggerMode:'always',content}];
  const modes = core.MODES.filter(m=>gen >= 15 || !m.key.endsWith('_手札')).flatMap(m=>
    m.engine === '多格' || m.key === '单格_ADV' ? ['mode_'+m.key] : ['smode_bub_'+m.key+'_开','smode_bub_'+m.key+'_关']);
  const egg = ['s_egg_on','s_egg_off','m_egg_on','m_egg_off'];
  const rules = { '06':egg,'43':egg,'42':['egg_on','egg_off'],'14':modes,'17':modes,'16':['eng_单格','m_carrier','mode_多格_纯漫画'] };
  for (const g of '05 06 08 09 10 12 13 14 15 16 17 19 22 30 41 42 43'.split(' ')) {
    for (const rule of rules[g] || ['eng_单格','eng_多格']) {
      const item = {id:'zhjgate__'+rule+'__'+g,content:'rule',triggerMode:'always',enabled:false};
      item.enabled = core.evalGateMeta(core.parseGateMeta(item),false,{
        engine:'单格', mode:'单格_纯插图', bubble:'关', egg:'关', polaroidStyle:'轻小表情',
      });
      entries.push(item);
    }
  }
  return {entries};
}

export function env(t,gen = 21,initial = {}) {
  const dom = setupTestDom();
  dom.localMap.set(configKey,JSON.stringify({showToast:false,autoCheckScript:false,...initial}));
  delete globalThis.__FANWORK_ATLAS_LOCK__;
  delete require.cache[require.resolve('../../src/fanwork-atlas.js')];
  const handlers = new Map();
  let saves = 0;
  const settings = {current_llm_request_type_profile:'test',llm_request_type_configs:{image_gen:{context_profile:'当前'}},
    test_context_profiles:{}};
  const ctx = {characterId:0,chatId:'chat',chat:[],characters:['A','B','C'].map(x=>({avatar:x+'.png',name:'同名'})),
    extensionSettings:{'st-chatu8':settings},saveSettingsDebounced(){saves++;},
    eventTypes:{CHAT_CHANGED:'chat_changed'},eventSource:{
      on(k,fn){if (!handlers.has(k)) handlers.set(k,new Set()); handlers.get(k).add(fn);},
      off(k,fn){handlers.get(k)?.delete(fn);},emit(k){handlers.get(k)?.forEach(fn=>fn());},
    }};
  globalThis.SillyTavern = {getContext:()=>ctx};
  const atlas = require('../../src/fanwork-atlas.js');
  const {DirectorDualCore:D,DirectorBridge:B,DirectorProfiles:P,DirectorFeatures:F,DirectorControls:C} = atlas;
  const preset = settings.test_context_profiles.当前 = fixture(D,gen);
  t.after(()=>{atlas.cleanupUI(); delete globalThis.SillyTavern; delete globalThis.confirm;});
  const cfg = () => JSON.parse(dom.localMap.get(configKey));
  return {...dom,ctx,settings,atlas,D,B,P,F,C,preset,cfg,saves:()=>saves,change:()=>ctx.eventSource.emit('chat_changed')};
}

export async function mounted(t,gen,initial) {
  const h = env(t,gen,initial);
  await h.atlas.init();
  h.atlas.toggleModal();
  const byId = id=>h.doc.getElementById(id);
  const modal = byId('st_fanwork_greenlight_v1_modal'), pane = byId('fg_pane_director'), quick = byId('fg_status_director_quick');
  const tab = name=>modal.querySelector('.fg-tab[data-tab="'+name+'"]').click();
  const find = (kind,val,root = pane)=>root.querySelectorAll('[data-dir-action]').find(b=>
    b.dataset.dirAction === kind && (val === undefined || b.dataset.dirValue === val));
  function click(kind,value,root) {
    const b = typeof kind === 'string'?find(kind,value,root):kind;
    assert.ok(b && !b.disabled,'按钮可点击 '+kind+' '+value);
    modal.dispatchEvent({type:'click',target:b,stopPropagation(){},preventDefault(){}});
    return b;
  }
  const label = (k,root = pane)=>root.querySelectorAll('[data-dir-text]').find(b=>b.dataset.dirText === k)?.textContent;
  tab('director');
  return {...h,modal,pane,quick,byId,tab,find,click,label};
}
