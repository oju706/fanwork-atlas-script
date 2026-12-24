import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const require = createRequire(import.meta.url);
const CONFIG = 'st_fanwork_greenlight_cfg_v1';

function fresh() {
  delete globalThis.__FANWORK_ATLAS_LOCK__;
  delete require.cache[require.resolve('../src/fanwork-atlas.js')];
  return require('../src/fanwork-atlas.js');
}

function makeFixture(t, cfgOverride = {}) {
  const env = setupTestDom();
  env.localMap.set(CONFIG, JSON.stringify({ showToast: false, enableSnsReplies: true, ...cfgOverride }));
  const listeners = new Map();
  const ctx = {
    chatId: 'phase1-chat',
    characterId: 0,
    characters: [{ avatar: 'alice.png', name: '爱丽丝' }],
    chat: [
      { mes: '开场白。', extra: {} },
      { mes: '窗外下起小雨。', extra: {} },
    ],
    extensionSettings: {},
    saveSettingsDebounced() {},
    saveChat() {},
    eventSource: {
      on(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      off(ev, fn) {
        const list = listeners.get(ev);
        if (!list) return;
        const i = list.indexOf(fn);
        if (i >= 0) list.splice(i, 1);
      },
      emit(ev, ...args) {
        for (const fn of [...(listeners.get(ev) || [])]) fn(...args);
      },
    },
    eventTypes: {
      MESSAGE_RECEIVED: 'message_received',
      GENERATION_ENDED: 'generation_ended',
      MESSAGE_SENT: 'message_sent',
      MESSAGE_EDITED: 'message_edited',
      MESSAGE_SWIPED: 'message_swiped',
      CHAT_CHANGED: 'chat_changed',
    },
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.createOrReplaceWorldbook = async () => {};
  globalThis.getWorldbook = async () => [];
  const atlas = fresh();
  t.after(() => {
    atlas.cleanupUI();
    delete globalThis.SillyTavern;
    delete globalThis.createOrReplaceWorldbook;
    delete globalThis.getWorldbook;
  });
  return { atlas, ctx, env, listeners };
}

function makeDualCorePreset(core, gen = 21) {
  const mix = core.defaultMixPref(gen);
  const vars = {
    引擎: '单格',
    创作模式: '单格_轮换',
    生图数量: 5,
    高潮页数量: 2,
    气泡开关: '开',
    彩蛋开关: '开',
    彩蛋数量: 1,
    ...core.buildEggFrontendVars('纯画作', '开'),
    ...core.buildPolaroidFlavorVars('轻小表情'),
    ...core.buildSingleProtocolVars(mix, '开', '单格_轮换', '双格手札', gen),
    ...core.buildMixVariablesAndPreview(5, mix, gen).vars,
    ...core.buildWardrobeGlobalVars('原装', '仅女角'),
  };
  const content = `//* pri双核全体验${gen}\n` +
    Object.entries(vars).map(([k, v]) => `{@setvar::${k}::${v}@}`).join('\n');
  const entries = [{ id: 'entry_ide_config_center', enabled: true, role: 'system', triggerMode: 'always', content }];
  const modes = core.MODES.flatMap(m => m.engine === '多格' || m.key === '单格_ADV'
    ? ['mode_' + m.key] : ['smode_bub_' + m.key + '_开', 'smode_bub_' + m.key + '_关']);
  const egg = ['s_egg_on', 's_egg_off', 'm_egg_on', 'm_egg_off'];
  const groups = {
    '06': egg, '43': egg, '42': ['egg_on', 'egg_off'],
    '14': modes, '17': modes, '16': ['eng_单格', 'm_carrier', 'mode_多格_纯漫画'],
  };
  for (const g of '05 06 08 09 10 12 13 14 15 16 17 19 22 30 41 42 43'.split(' ')) {
    for (const rule of groups[g] || ['eng_单格', 'eng_多格']) {
      const item = { id: `zhjgate__${rule}__${g}`, enabled: false, content: 'rule', triggerMode: 'always' };
      item.enabled = core.evalGateMeta(core.parseGateMeta(item), false, {
        engine: '单格', mode: '单格_轮换', bubble: '开', egg: '开', polaroidStyle: '轻小表情',
      });
      entries.push(item);
    }
  }
  return { entries };
}

test('v6.9 Phase1: pri双核21四档服装演出、档1/档2共用erotic槽、泳装全员生效且单人可独立豁免', async t => {
  const { atlas, ctx } = makeFixture(t);
  const core = atlas.DirectorDualCore;
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey(ctx);

  // 1) 四档模式往返 + 双核21真实文件零修复校验
  const preset = makeDualCorePreset(core, 21);
  ctx.extensionSettings['st-chatu8'] = {
    current_llm_request_type_profile: '日常',
    llm_request_type_configs: { image_gen: { context_profile: '双核21' } },
    test_context_profiles: { 双核21: preset },
  };
  const bridge = atlas.DirectorBridge;
  assert.equal(bridge.capture().gen, 21);
  assert.ok(bridge.commit(bridge.capture(), { kind: 'wardrobeMode', value: '直球走光' }).ok);
  const inspected = core.inspect(preset.entries);
  assert.equal(inspected.state.wardrobeMode, '直球走光');
  assert.equal(inspected.state.repairs, 0);
  const directRule = inspected.slots.get('服装演出全局专规').value;
  assert.match(directRule, /no bra, no panties/);
  assert.match(directRule, /wardrobe malfunction, accidental slip/);
  assert.match(directRule, /@save\|角色名\|erotic\|/);

  const real21Paths = [
    'E:/Antigravity/downloads/pri双核全体验21.json',
    'C:/Users/18825/.gemini/antigravity/brain/b021d0e7-5504-48a1-999b-fb2b8180a6bb/.user_uploaded/media_1797984968369_72539fd9.json',
  ];
  const existing21 = real21Paths.find(p => fs.existsSync(p));
  if (existing21) {
    const raw21 = JSON.parse(fs.readFileSync(existing21, 'utf8').replace(/^\uFEFF/, ''))['pri双核全体验21'];
    const d21 = core.inspect(raw21.entries);
    assert.equal(d21.error, undefined);
    assert.equal(d21.state.gen, 21);
    assert.equal(d21.state.repairs, 0);
    assert.deepEqual(d21.state.custom, []);
  }

  // 2) 泳装全员生效（不受原作服装保护限制），但单人设为 original 时仍可独立豁免；色气/直球走光继续受原作保护且共用 erotic 槽
  atlas.buildIndex({
    volumes: ['原神'], version: 'p1-swim', outfits: [],
    records: [
      ['芙宁娜', ['芙宁娜'], ['原神'], '角色的tag是furina_(genshin_impact)，作品名是genshin_impact。\n角色的外貌tag是white_hair, blue_eyes。\n角色性别：女。', 0, 0, 'furina_(genshin_impact)', 'genshin_impact', 'cid_furina'],
    ],
  });
  const store = W.createChatStore(key);
  store.roles.芙宁娜 = W.createRole({
    identityMode: 'fanwork', castStatus: 'canon', boundCanonCid: 'cid_furina', genderHint: 'f',
  });
  store.roles.林秋 = W.createRole({
    identityMode: 'oc', castStatus: 'native_bo', genderHint: 'f', eroticPrompt: 'no bra, no panties, thin open cardigan',
  });
  await W.saveChatStore(store);

  const canonHit = [{ idx: 0, name: '芙宁娜', cid: 'cid_furina', wtag: 'genshin_impact', matchedKeys: ['芙宁娜'], roleName: '芙宁娜' }];
  // 全局色气暴改：真同人受保护，原创走档1并命中已存 erotic 槽
  const pErotic = await W.buildWardrobeRelayPayloadAsync({
    chatKey: key, scanText: '芙宁娜和林秋站在门边。', greenlightHits: canonHit,
    globalWardrobeMode: '色气暴改', globalWardrobeGender: '仅女角',
  });
  assert.match(pErotic.entryText, /芙宁娜：[^\n]*🛡️锁原装/);
  assert.doesNotMatch(pErotic.entryText, /芙宁娜：[^\n]*@need_wardrobe_save=erotic/);
  assert.match(pErotic.entryText, /林秋：[^\n]*\[🔥档1·真空擦边走光\][^\n]*\[👗衣柜已锁定\(erotic\)\] no bra, no panties, thin open cardigan/);

  // 切到直球走光：林秋复用同一个 erotic 槽无需重画，且标记为档2
  const pDirect = await W.buildWardrobeRelayPayloadAsync({
    chatKey: key, scanText: '芙宁娜和林秋站在门边。', greenlightHits: canonHit,
    globalWardrobeMode: '直球走光', globalWardrobeGender: '仅女角',
  });
  assert.match(pDirect.entryText, /芙宁娜：[^\n]*🛡️锁原装/);
  assert.match(pDirect.entryText, /林秋：[^\n]*\[💋档2·真空直球走光\][^\n]*\[👗衣柜已锁定\(erotic\)\] no bra, no panties, thin open cardigan/);

  // 全局泳装：不管是否为同人本尊，全部生效！
  const pSwim = await W.buildWardrobeRelayPayloadAsync({
    chatKey: key, scanText: '芙宁娜和林秋站在门边。', greenlightHits: canonHit,
    globalWardrobeMode: '泳装', globalWardrobeGender: '仅女角',
  });
  assert.match(pSwim.entryText, /芙宁娜：[^\n]*👙待定妆泳装[^\n]*@need_wardrobe_save=(?:theme:)?swimsuit/);
  assert.doesNotMatch(pSwim.entryText, /芙宁娜：[^\n]*🛡️锁原装/);
  assert.match(pSwim.entryText, /林秋：[^\n]*👙待定妆泳装[^\n]*@need_wardrobe_save=(?:theme:)?swimsuit/);

  // 单人独立设置：给芙宁娜单独设为 original（按剧情正常穿），则芙宁娜在全局泳装下豁免，林秋仍穿泳装
  const s2 = await W.loadChatStore(key);
  s2.roles.芙宁娜.outfitOverride = 'original';
  await W.saveChatStore(s2);
  const pSwimSingleOverride = await W.buildWardrobeRelayPayloadAsync({
    chatKey: key, scanText: '芙宁娜和林秋站在门边。', greenlightHits: canonHit,
    globalWardrobeMode: '泳装', globalWardrobeGender: '仅女角',
  });
  assert.match(pSwimSingleOverride.entryText, /芙宁娜：[^\n]*🛡️锁原装/);
  assert.doesNotMatch(pSwimSingleOverride.entryText, /芙宁娜：[^\n]*@need_wardrobe_save=(?:theme:)?swimsuit/);
  assert.match(pSwimSingleOverride.entryText, /林秋：[^\n]*👙待定妆泳装/);
});

test('v6.9 Phase1: 协议防掉卡（括号size、多容器hidden彩蛋、方括号标题、闭合彩蛋豁免、6/8列推文与5列安全兼容）', t => {
  const { atlas } = makeFixture(t);
  const proto = atlas.Chatu8SnsProtocol;
  const core = atlas.DirectorDualCore;

  // 1) buildSingleProtocolVars 必须豁免最末位彩蛋
  const pv = core.buildSingleProtocolVars({ sBase: true, sCarriers: ['polaroid'], mBase: true, mCarriers: [] }, '开', '单格_纯插图', '双格手札', 21);
  assert.match(pv['单格轮换前端附加协议'], /最末位彩蛋 <image> 除外/);
  assert.match(pv['多格轮换前端附加协议'], /最末位彩蛋 <image> 除外/);

  // 2) 番外推文输出标准 6 列 @poster + 8 列 @reply，且解析器准确还原中文正文与 5 列旧简写
  const eggVars = core.buildEggFrontendVars('番外推文', '开');
  assert.match(eggVars['彩蛋形式与前端互动专规'], /6 列发帖 \+ 8 列回复/);
  const parsedStd = proto.parseSnsRepliesFromXml(`<sns_replies>
@poster|林秋|@qiu|-|雨停以后|🔁 2 · ♡ 18
@reply|白芷|@zhi|-|刚刚|@qiu|伞还在我这里。|♡ 5
</sns_replies>`);
  assert.equal(parsedStd.poster.time, '雨停以后');
  assert.equal(parsedStd.replies[0].text, '伞还在我这里。');
  assert.equal(parsedStd.replies[0].likesNum, 5);

  const parsedLegacy5 = proto.parseSnsRepliesFromXml(`<sns_replies>
@poster|林秋|@qiu|刚刚|18|2
@reply|白芷|@zhi|这条吐槽不该变成纯数字|♡ 42
</sns_replies>`);
  assert.equal(parsedLegacy5.replies[0].text, '这条吐槽不该变成纯数字');
  assert.equal(parsedLegacy5.replies[0].likesNum, 42);

  // 3) <size> 带（推荐横图）后缀 + 外部 <hidden> 彩蛋 + [🎲彩蛋: ...] 方括号标题
  const rawXml = `<images>
<image>
<regex>正片第一段旁白文字</regex>
<title_styled>日常第一幕</title_styled>
<size>832x1216</size>
<prompts><scene_composition>school hallway, sunset glow, detailed background</scene_composition></prompts>
<folio_note>
@cover|note|NO.01|黄昏|走廊余晖|林秋
@upper|现场|光线落在地砖上。
@lower|私语|其实一直在等她。
@seal|-|私藏
</folio_note>
</image>
</images>
<hidden>
<image>
<regex>末尾彩蛋专属旁白段</regex>
<title_styled>[🎲彩蛋: 深夜特典]</title_styled>
<size>1216x832（推荐横图）</size>
<prompts><scene_composition>quiet moonlit balcony, warm lantern light, detailed night sky</scene_composition></prompts>
<folio_note>
@cover|velvet|BONUS.01|深夜|月下特典|白芷
@p1|她靠在栏杆边，晚风吹乱了长发。
@p2|这一幕原本不该被写进正篇。
@sign|-|白芷|特典
</folio_note>
</image>
</hidden>`;
  const blocks = proto.extractChatu8ImageBlocks(rawXml);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].isBonusEgg, false);
  assert.equal(blocks[1].isBonusEgg, true);
  assert.equal(blocks[1].size, '1216x832');

  // 智绘姬按钮 dataset.link 不含中文括号，四重哈希必须精确命中
  const btnLink = 'Scene Composition:quiet moonlit balcony, warm lantern light, detailed night sky,1216x832;';
  const btnDigests = proto.digestChatu8ButtonLink(btnLink);
  assert.equal(btnDigests.normDigest, blocks[1].normDigest);
  assert.equal(btnDigests.sceneDigest, blocks[1].sceneDigest);
});

test('v6.9 Phase1: 同段紧邻两图、跨节点<br>、嵌套img、折叠区与单彩蛋兜底 100% 挂载成功', async t => {
  const { atlas, ctx } = makeFixture(t);
  const sns = atlas.Chatu8SnsRuntime;
  atlas.installChatu8PreGenGate();
  sns.start();

  const rawXml = `<images>
<image>
<regex>正片末段旁白</regex>
<title_styled>正片收尾</title_styled>
<size>832x1216</size>
<prompts><scene_composition>cafe window table, warm afternoon tea, detailed interior</scene_composition></prompts>
<folio_note>
@cover|note|NO.02|午后|窗边茶席|林秋
@upper|经过|两杯红茶冒着热气。
@lower|心声|差点没忍住笑出来。
@seal|-|留档
</folio_note>
</image>
<image>
<regex>彩蛋末段旁白</regex>
<title_styled>【🎲番外彩蛋】</title_styled>
<size>1216x832（推荐横图）</size>
<prompts><scene_composition>starry rooftop terrace, gentle night breeze, glowing city</scene_composition></prompts>
<folio_note>
@cover|lavender|EX.01|夜色|天台星光|白芷
@p1|夜风把两人的影子拉得很长。
@sign|-|白芷|特典
</folio_note>
</image>
</images>`;

  ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'req_adj' });
  ctx.eventSource.emit('ch-llm-image-gen-response', { id: 'req_adj', success: true, data: { reply: rawXml } });

  const chatEl = document.createElement('div');
  chatEl.id = 'chat';
  const mesEl = document.createElement('div');
  mesEl.classList.add('mes');
  mesEl.setAttribute('mesid', '1');
  const mesText = document.createElement('div');
  mesText.classList.add('mes_text');

  // 构造最恶劣的同段紧邻 DOM：<button_1><button_2><br><span_1 (nested div > img)><span_2 (collapse wrapper, 无 button 直连)>
  const btn1 = document.createElement('button');
  btn1.classList.add('image-tag-button');
  btn1.dataset.link = 'Scene Composition:cafe window table, warm afternoon tea, detailed interior,832x1216;';
  const btn2 = document.createElement('button');
  btn2.classList.add('image-tag-button');
  btn2.dataset.link = 'Scene Composition:starry rooftop terrace, gentle night breeze, glowing city,1216x832;';

  const span1 = document.createElement('span');
  span1.classList.add('st-chatu8-image-span');
  const c1 = document.createElement('div');
  c1.classList.add('st-chatu8-image-container');
  const innerWrap1 = document.createElement('div');
  const img1 = document.createElement('img');
  img1.src = 'data:image/png;base64,iVBORw0KGgo=';
  innerWrap1.appendChild(img1);
  c1.appendChild(innerWrap1);
  span1.appendChild(c1);

  const collapse = document.createElement('div');
  collapse.classList.add('st-chatu8-collapse-wrapper');
  const span2 = document.createElement('span');
  span2.classList.add('st-chatu8-image-span');
  const c2 = document.createElement('div');
  c2.classList.add('st-chatu8-image-container');
  const img2 = document.createElement('img');
  img2.src = 'data:image/png;base64,iVBORw0KGgo=';
  c2.appendChild(img2);
  span2.appendChild(c2);
  collapse.appendChild(span2);

  mesText.appendChild(btn1);
  mesText.appendChild(btn2);
  mesText.appendChild(document.createElement('br'));
  mesText.appendChild(span1);
  mesText.appendChild(collapse);
  mesEl.appendChild(mesText);
  chatEl.appendChild(mesEl);
  document.body.appendChild(chatEl);

  const patchSelector = (root) => {
    const matchSimple = (el, sel) => {
      if (!el || el.nodeType !== 1) return false;
      const parts = sel.split(/(?=[.#\[])|:not\(([^)]+)\)/).filter(Boolean);
      const notMatches = [...sel.matchAll(/:not\(([^)]+)\)/g)].map(m => m[1]);
      for (const n of notMatches) {
        if (n.startsWith('.') && el.classList?.contains(n.slice(1))) return false;
      }
      const clean = sel.replace(/:not\([^)]+\)/g, '');
      const tagM = clean.match(/^[a-zA-Z0-9]+/);
      if (tagM && el.tagName !== tagM[0].toUpperCase()) return false;
      for (const cm of clean.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
        if (!el.classList?.contains(cm[1])) return false;
      }
      for (const am of clean.matchAll(/\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g)) {
        const val = el.getAttribute?.(am[1]);
        if (val === null || val === undefined) return false;
        if (am[2] !== undefined && val !== am[2]) return false;
      }
      return Boolean(parts.length || clean);
    };
    const matchChain = (el, chain) => {
      const tokens = chain.trim().split(/\s+/);
      let cur = el;
      if (!matchSimple(cur, tokens[tokens.length - 1])) return false;
      for (let i = tokens.length - 2; i >= 0; i--) {
        let p = cur.parentNode;
        let ok = false;
        while (p) {
          if (matchSimple(p, tokens[i])) { cur = p; ok = true; break; }
          p = p.parentNode;
        }
        if (!ok) return false;
      }
      return true;
    };
    const walk = (node, sel, acc = []) => {
      const alts = sel.split(',').map(s => s.trim()).filter(Boolean);
      for (const ch of (node.children || [])) {
        if (alts.some(a => matchChain(ch, a))) acc.push(ch);
        walk(ch, sel, acc);
      }
      return acc;
    };
    const attach = (el) => {
      el.querySelectorAll = (s) => walk(el, s, []);
      el.querySelector = (s) => walk(el, s, [])[0] || null;
      el.matches = (s) => s.split(',').some(a => matchChain(el, a.trim()));
      el.closest = (s) => { for (let n = el; n; n = n.parentNode) if (n.matches?.(s)) return n; return null; };
      for (const ch of (el.children || [])) attach(ch);
    };
    attach(root);
    document.querySelectorAll = (s) => walk(document.documentElement, s, []);
    document.querySelector = (s) => walk(document.documentElement, s, [])[0] || null;
  };
  patchSelector(document.documentElement);

  sns.sweepKnownSnsFloors();

  assert.equal(c1.classList.contains('fg-folio-bound'), true, '第 1 张跨 <br> 和嵌套 div 的正片手札必须成功挂载');
  assert.equal(c2.classList.contains('fg-folio-bound'), true, '第 2 张在折叠区且与按钮分离的彩蛋手札必须成功挂载');
  assert.notEqual(c1.getAttribute('data-fg-card-id'), c2.getAttribute('data-fg-card-id'));
});

test('v6.9 Phase1: ToolCall 空 content 回传 <wardrobe_save>、防推理污染、去重与彩蛋轮抽仅在生图返回后推进', async t => {
  const { atlas, ctx } = makeFixture(t, { enableSnsReplies: false, directorEggAutoRotate: true });
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey(ctx);
  const core = atlas.DirectorDualCore;

  // 配置双核21 + 开启彩蛋自动轮抽
  const preset = makeDualCorePreset(core, 21);
  ctx.extensionSettings['st-chatu8'] = {
    current_llm_request_type_profile: '日常',
    llm_request_type_configs: { image_gen: { context_profile: '双核21' } },
    test_context_profiles: { 双核21: preset },
  };
  const beforeEggMode = atlas.DirectorBridge.capture().eggMode;

  atlas.installChatu8PreGenGate();
  // 正文 GENERATION_ENDED 绝不能空转切走彩蛋形态
  ctx.eventSource.emit('generation_ended');
  await new Promise(r => setTimeout(r, 30));
  assert.equal(atlas.DirectorBridge.capture().eggMode, beforeEggMode);

  // 真实生图 LLM ToolCall 返回（content 为空串 ""，真实 payload 在 tool_calls JSON buffer_content 里，reasoning 含假示例）
  const tcPayload = {
    id: 'tc_req_1',
    success: true,
    data: {
      choices: [{
        message: {
          reasoning_content: '<wardrobe_save>\n@save|误抓角色|base|fake coat\n</wardrobe_save>',
          content: '',
          tool_calls: [{
            function: {
              name: 'emit_visual_buffer',
              arguments: JSON.stringify({
                buffer_content: '<images><image><prompts><scene_composition>room</scene_composition></prompts></image></images>\n<wardrobe_save>\n@cast|云雀|none\n@save|云雀|base|cream sweater, plaid skirt\n</wardrobe_save>',
              }),
            },
          }],
        },
      }],
    },
  };
  ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'tc_req_1' });
  ctx.eventSource.emit('ch-llm-image-gen-response', tcPayload);
  // 重复投递同一 reqId 不应报错或重复消费
  ctx.eventSource.emit('ch-llm-image-gen-response', tcPayload);
  await new Promise(r => setTimeout(r, 40));

  const saved = await W.loadChatStore(key);
  assert.equal(saved.roles.误抓角色, undefined, '绝不能把 reasoning_content 里的示例当成真回传');
  assert.equal(saved.roles.云雀?.basePrompt, 'cream sweater, plaid skirt', 'ToolCall 空 content 时必须从 buffer_content 捕获 <wardrobe_save>');
  assert.notEqual(atlas.DirectorBridge.capture().eggMode, beforeEggMode, '真实生图响应返回后应推进彩蛋自动轮抽');
});
