import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const require = createRequire(import.meta.url);
const V17_PRESET_PATH = 'E:/Antigravity/downloads/pri双核全体验17.json';

function loadAtlas() {
  delete globalThis.__FANWORK_ATLAS_LOCK__;
  delete require.cache[require.resolve('../src/fanwork-atlas.js')];
  return require('../src/fanwork-atlas.js');
}

function makeSyntheticV17(core) {
  const modes = core.MODES.map(m => m.key);
  const groups = '05 06 08 09 10 12 13 14 15 16 17 19 22 30 41 42 43'.split(' ');
  const ids = new Set();
  for (const mode of modes) {
    const [engine] = mode.split('_');
    const single = engine === '单格';
    for (const b of ['开', '关']) {
      for (const e of ['开', '关']) {
        const carrier = !single || mode === '单格_ADV' ? 'mode_' + mode : 'smode_bub_' + mode + '_' + b;
        const flag = e === '开' ? 'on' : 'off';
        for (const group of groups) {
          let rule = 'eng_' + engine;
          if (group === '14' || group === '17') rule = carrier;
          if (group === '16' && !single) rule = mode === '多格_纯漫画' ? 'mode_多格_纯漫画' : 'm_carrier';
          if (group === '06' || group === '43') rule = (single ? 's' : 'm') + '_egg_' + flag;
          if (group === '42') rule = 'egg_' + flag;
          ids.add(`zhjgate__${rule}__${group}`);
        }
      }
    }
  }
  const initMix = core.defaultMixPref(17);
  const vars = {
    引擎: '单格',
    创作模式: '单格_轮换',
    生图数量: 7,
    高潮页数量: 2,
    气泡开关: '开',
    彩蛋开关: '开',
    彩蛋数量: 1,
    ...core.buildEggFrontendVars('纯画作', '开'),
    ...core.buildPolaroidFlavorVars('轻小表情'),
    ...core.buildSingleProtocolVars(initMix, '开', '单格_轮换', '双格手札', 17),
    ...core.buildMixVariablesAndPreview(7, initMix, 17).vars,
  };
  const content = Object.entries(vars).map(([k, v]) => `{@setvar::${k}::${v}@}`).join('\n');
  const initState = { engine: '单格', mode: '单格_轮换', bubble: '开', egg: '开', polaroidStyle: '轻小表情' };
  const gateEntries = [...ids].map(id => {
    const item = { id, enabled: false, triggerMode: 'always', content: 'rule' };
    item.enabled = core.evalGateMeta(core.parseGateMeta(item), false, initState);
    return item;
  });
  return {
    entries: [
      { id: 'entry_ide_config_center', enabled: true, role: 'system', triggerMode: 'always', content },
      ...gateEntries,
    ],
  };
}

test('v670_letter_protocol_storage_and_mixed_routing: 整页信笺解析/序列化/持久化 + 同轮手札与彩蛋推文混合独立路由 + 番外特典徽章', () => {
  const env = setupTestDom();
  const atlas = loadAtlas();
  const P = atlas.Chatu8SnsProtocol;
  const S = atlas.Chatu8SnsStore;
  const F = atlas.Chatu8FolioRuntime;

  const mixedXml = `<images>
    <image>
      <title_styled>深夜后台 · 静谧一刻</title_styled>
      <size>832x1216</size>
      <prompts>
        <scene_composition>1girl, dark room, candlelight, scrapbook</scene_composition>
        <character_1><prompt>white hair, resting</prompt><centers>{0.5,0.5}</centers><uc>lowres</uc></character_1>
      </prompts>
      <folio_note>
@cover|velvet|LETTER.07|烛火微暗的零点过后|写给那道特意没落锁的休息室门|白发少女的深夜信笺
@p1|当主线剧幕的最后一盏追光灯暗下去，后台长廊终于安静得只剩下远处隐约的雨声。**偏偏就在我松开领口第一枚暗扣的当口，门锁轻轻响了一声**。
@p2|抬头撞见他端着温热甜酒站在玄关阴影里，竖线|也能原样保留。
@p3|壁炉边的烛芯轻轻爆了一朵小灯花。~~今晚这道门本来就是特意留给你的~~。
@p4|-
@sign|P.S. 柠檬糖夹在背面了|-|孤本秘藏
      </folio_note>
    </image>
    <image>
      <title_styled>🎲彩蛋: 平行世界片场花絮</title_styled>
      <size>1216x832</size>
      <prompts>
        <scene_composition>2girls, backstage laugh, social media post</scene_composition>
        <character_1><prompt>chibi inset</prompt><centers>{0.1,0.1}</centers><uc>torso</uc></character_1>
      </prompts>
      <sns_replies>
@poster|贝莉卡|@belika_live|v|刚刚|🔁 88 · ♡ 520
@reply|三号机|@unit03|-|1分钟前|@belika_live|镜头差点被你笑歪了！|♡ 66
      </sns_replies>
    </image>
    <image>
      <title_styled>🎲彩蛋2: 深夜未寄信笺</title_styled>
      <size>832x1216</size>
      <prompts>
        <scene_composition>1girl, letter, nsfw, intimate room</scene_composition>
      </prompts>
      <folio_note>
@cover|note|LETTER.EX|-|藏在枕下的番外便签|银发少女
@p1|写完正片还是忍不住多记一笔。
@p2|希望下一次见面不用再隔着门缝。
@seal|次日晨起折好|孤本特典
      </folio_note>
    </image>
  </images>`;

  const blocks = P.extractChatu8ImageBlocks(mixedXml);
  assert.equal(blocks.length, 3);

  // 第 1 块：正片整页信笺
  assert.equal(blocks[0].isBonusEgg, false);
  assert.equal(blocks[0].sns, null);
  assert.ok(blocks[0].folio);
  assert.equal(blocks[0].folio.layout, 'letter');
  assert.equal(blocks[0].folio.skin, 'velvet');
  assert.deepEqual(blocks[0].folio.letterParas.length, 3, '@p4|- 应自动跳过');
  assert.ok(blocks[0].folio.letterParas[1].includes('竖线|也能原样保留'));
  assert.equal(blocks[0].folio.signName, '白发少女的深夜信笺', 'signName 为 - 时应回退 author');
  assert.equal(blocks[0].folio.ps, 'P.S. 柠檬糖夹在背面了');
  assert.equal(blocks[0].folio.stamp, '孤本秘藏');

  // 序列化往返保持 letter 版式
  const reXml = P.serializeFolioNoteToXml(blocks[0].folio);
  assert.match(reXml, /@p1\|/);
  assert.match(reXml, /@sign\|/);
  const reparsed = P.parseFolioNoteFromXml(reXml);
  assert.equal(reparsed.layout, 'letter');
  assert.deepEqual(reparsed.letterParas, blocks[0].folio.letterParas);
  assert.equal(reparsed.signName, blocks[0].folio.signName);

  // Store 压缩编码/解码往返（同时验证向后兼容旧版 11 项数组）
  const encoded = S.encodeCardForExtra({
    id: 'f_letter_1',
    tagDigest: blocks[0].tagDigest,
    normDigest: blocks[0].normDigest,
    looseDigest: blocks[0].looseDigest,
    size: blocks[0].size,
    isBonusEgg: false,
    folio: blocks[0].folio,
  });
  const decoded = S.decodeCardFromExtra(encoded);
  assert.equal(decoded.folio.layout, 'letter');
  assert.deepEqual(decoded.folio.letterParas, blocks[0].folio.letterParas);
  assert.equal(decoded.folio.signName, blocks[0].folio.signName);

  const legacyDecoded = S.decodeCardFromExtra({
    k: 'f', id: 'f_old', td: 'aaa', nd: 'bbb',
    fo: ['note', 'NO.1', '午后', '旧手札', '作者', '上', ['第一段'], '下', ['第二段'], 'PS', '印'],
  });
  assert.equal(legacyDecoded.folio.layout, 'split');
  assert.deepEqual(legacyDecoded.folio.upperParas, ['第一段']);

  // 第 2 块：彩蛋番外推文（同轮跨协议混搭）
  assert.equal(blocks[1].isBonusEgg, true);
  assert.equal(blocks[1].folio, null);
  assert.ok(blocks[1].sns && blocks[1].sns.replies.length === 1);

  // 第 3 块：彩蛋信笺（NSFW 自动升 velvet + 兼容 @seal + 番外特典徽章）
  assert.equal(blocks[2].isBonusEgg, true);
  assert.ok(blocks[2].folio);
  assert.equal(blocks[2].folio.layout, 'letter');
  assert.equal(blocks[2].folio.skin, 'velvet');
  assert.equal(blocks[2].folio.stamp, '孤本特典');
  assert.equal(blocks[2].folio.signName, '银发少女');

  // 渲染整页信笺 DOM + 番外特典徽章
  const hostEl = F.buildFolioCardElement(env.doc, 'data:image/png;base64,AA==', '832x1216', blocks[2].folio, { isBonusEgg: true });
  const wrap = hostEl.children?.find(c => String(c.className || '').includes('zhj-folio-wrap'));
  assert.ok(wrap);
  assert.match(wrap.innerHTML, /🎲 番外特典/);
  assert.match(wrap.innerHTML, /整页连贯信笺 · 点右侧拆阅/);
  assert.match(wrap.innerHTML, /zhj-sheet-essay is-letter/);
  assert.match(wrap.innerHTML, /letter-sign">银发少女/);
  assert.match(wrap.innerHTML, /art-mount/);
  assert.doesNotMatch(wrap.innerHTML, /class="art-foot"/, 'v6.7.5 第2页原画底部不再叠加遮挡画面的文字签条');
});

test('v675_dual_core_18_and_pure_art_egg: 兼容 pri双核全体验18 识别(gen=18)与彩蛋手札/笔记去画内相框与短题', () => {
  const atlas = loadAtlas();
  const core = atlas.DirectorDualCore;

  // 1. detectContainerGen 动态识别 18+ 及无数字回退 17
  const v18Entry = `//* pri双核全体验18 *//\n{@setvar::手札内页版式::双格手札@}\n{@setvar::彩蛋互动形态::纯画作@}`;
  assert.equal(core.detectContainerGen([], v18Entry), 18);
  assert.equal(core.capabilities(18).v17, true);
  assert.equal(core.capabilities(18).folioLayout, true);
  assert.equal(core.capabilities(18).eggInteract, true);
  assert.equal(core.detectContainerGen([], '{@setvar::手札内页版式::双格手札@}'), 17);

  // 2. 校验彩蛋双格手札/整页笔记采用 pureArtBase（去画内 scrapbook 框与短题），番外推文原样保留
  const eggDual = core.buildEggFrontendVars('双格手札', '开')['彩蛋形式与前端互动专规'];
  assert.match(eggDual, /不套画内 `scrapbook` 手账\/丝绒相框/);
  assert.match(eggDual, /严禁在画内签写手札短题或彩蛋标题/);
  assert.doesNotMatch(eggDual, /画内底边仅签/);

  const eggLetter = core.buildEggFrontendVars('整页笔记', '开')['彩蛋形式与前端互动专规'];
  assert.match(eggLetter, /不套画内 `scrapbook` 手账\/丝绒相框/);
  assert.match(eggLetter, /@p1\|60~120字第一段/);
  assert.doesNotMatch(eggLetter, /画内底边仅签/);

  const eggPure = core.buildEggFrontendVars('纯画作', '开')['彩蛋形式与前端互动专规'];
  assert.match(eggPure, /否则不在画内写彩蛋标题 `Text:`/);

  const eggSns = core.buildEggFrontendVars('番外推文', '开')['彩蛋形式与前端互动专规'];
  assert.match(eggSns, /<sns_replies>/);
  assert.match(eggSns, /chibi inset/);
});

test('v670_dual_core_17_real_preset_and_auto_rotate: 双核17 完整识别、手札3档版式、彩蛋5档互动及自动轮抽', async (t) => {
  const env = setupTestDom();
  const atlas = loadAtlas();
  const core = atlas.DirectorDualCore;

  const preset = fs.existsSync(V17_PRESET_PATH)
    ? JSON.parse(fs.readFileSync(V17_PRESET_PATH, 'utf8'))['pri双核全体验17']
    : makeSyntheticV17(core);

  const settings = {
    current_llm_request_type_profile: '日常',
    llm_request_type_profiles: { 日常: { image_gen: { context_profile: 'pri双核全体验17' } } },
    llm_request_type_configs: { image_gen: { context_profile: 'pri双核全体验17' } },
    test_context_profiles: { 'pri双核全体验17': structuredClone(preset) },
  };
  let saved = 0;
  const ctx = {
    extensionSettings: { 'st-chatu8': settings },
    saveSettingsDebounced() { saved++; },
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  t.after(() => {
    atlas.cleanupUI();
    delete globalThis.SillyTavern;
  });

  const v0 = atlas.DirectorBridge.capture();
  assert.equal(v0.connected, true);
  assert.equal(v0.writable, true);
  assert.equal(v0.adapter, 'dual-core');
  assert.equal(v0.gen, 17);
  assert.equal(v0.repairs, 0);
  assert.deepEqual(v0.custom, [], '原装 pri双核全体验17.json 不应触发 custom 警告');
  assert.equal(v0.folioLayout, '双格手札');
  assert.equal(v0.eggMode, '纯画作');

  // 1. 切换手札版式 -> 整页笔记
  const r1 = atlas.DirectorBridge.commit(v0, { kind: 'folioLayout', value: '整页笔记' });
  assert.equal(r1.ok, true, r1.message);
  assert.equal(r1.view.folioLayout, '整页笔记');
  const e0AfterLetter = settings.test_context_profiles['pri双核全体验17'].entries[0].content;
  assert.ok(e0AfterLetter.includes('{@setvar::手札内页版式::整页笔记@}'));
  assert.ok(e0AfterLetter.includes('@p1|60~120字第一段'));
  assert.ok(e0AfterLetter.includes('@sign|页尾简短P.S.'));

  // 2. 切换彩蛋互动 -> 番外推文，再切气泡关确认彩蛋专规联动切换无字兜底
  const r2 = atlas.DirectorBridge.commit(r1.view, { kind: 'eggMode', value: '番外推文' });
  assert.equal(r2.ok, true, r2.message);
  assert.equal(r2.view.eggMode, '番外推文');
  assert.ok(settings.test_context_profiles['pri双核全体验17'].entries[0].content.includes('<sns_replies>'));

  const r3 = atlas.DirectorBridge.commit(r2.view, { kind: 'bubble' });
  assert.equal(r3.ok, true, r3.message);
  assert.equal(r3.view.bubble, '关');
  assert.ok(settings.test_context_profiles['pri双核全体验17'].entries[0].content.includes('当前全局文字为【关】：保留纯净无字社交动态卡片界面构图'));

  // 恢复气泡开并测试 UI 点击「每轮自动换」+ 每轮自动换签
  atlas.DirectorBridge.commit(r3.view, { kind: 'bubble' });
  await atlas.init();
  atlas.renderDirectorTab();
  const modal = env.doc.getElementById('st_fanwork_greenlight_v1_modal');
  const pane = env.doc.getElementById('fg_pane_director');
  const rotBtn = pane.querySelectorAll('[data-dir-action]').find(b => b.dataset.dirAction === 'v23-egg-assign' && b.dataset.dirValue === 'rotate');
  assert.ok(rotBtn, '应渲染彩蛋每轮自动换按钮');
  // 直接走传统 3 项自动轮抽协议验证每轮循环
  atlas.DirectorBridge.commit(atlas.DirectorBridge.capture(), { kind: 'eggMode', value: '自动轮抽' });
  assert.equal(atlas.DirectorBridge.capture().eggMode, '整页笔记');

  const next1 = atlas.DirectorBridge.rotateEggFrontendIfAuto();
  assert.equal(next1, '番外推文');
  assert.equal(atlas.DirectorBridge.capture().eggMode, '番外推文');

  const next2 = atlas.DirectorBridge.rotateEggFrontendIfAuto();
  assert.equal(next2, '双格手札');
  assert.equal(atlas.DirectorBridge.capture().eggMode, '双格手札');

  const next3 = atlas.DirectorBridge.rotateEggFrontendIfAuto();
  assert.equal(next3, '整页笔记');
  assert.ok(saved >= 6);
});
