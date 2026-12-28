import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { fixture, pack } from './helpers/v690-wardrobe.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { readPolaroidBackStyle, slimJsSafe } = require('../src/assembler.js');

test('v6144-BUG01 · 借脸四糸乃：beforeSend 与 UI 发送预览均严格使用纯净身份串，零发瞳/发型/保留原创三重复', async t => {
  const { atlas, W, ctx, key } = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  const p = pack(4);
  p.records[1][0] = '冰芽川四糸乃';
  p.records[1][3] = '角色的tag是himekawa_yoshino，作品名是date_a_live。\n角色的外貌tag是blue_eyes, blue_hair, long_hair, flat_chest。\n原作的服装tag是green_coat。\n角色性别：女。';
  p.records[1][6] = 'himekawa_yoshino';
  p.records[1][7] = 'date_a_live';
  p.records[1][8] = 'cid_yoshino';
  atlas.buildIndex(p);
  ctx.chat = [{ mes: '开场白', is_user: false }, { mes: '{小桃}轻轻歪头看向窗外。', is_user: false }];

  let beforeSendFn = null;
  const dnaRole = {
    baseName: '小桃', formName: '', fullKey: '小桃', isCurrent: true, isSealed: false,
    fields: {
      '姓名': '小桃', '性别/年龄': '女', '同人标签': '无',
      '头部DNA': '发色{pink hair}; 主发型{short hair, double bun, blunt bangs, sidelocks, double buns on top, smooth hair}; 瞳色{amber eyes}',
      '上半身服装': 'white hoodie', '下半身服装': 'pleated skirt',
    },
    parts: {
      head: {
        hairColor: 'pink hair',
        hairStyle: 'short hair, double bun, blunt bangs, sidelocks, double buns on top, smooth hair',
        eyes: 'amber eyes',
      },
      outfit: { upper: 'white hoodie', lower: 'pleated skirt' },
    },
  };
  globalThis.Chatu8DNA = {
    apiVersion: 2, enabled: true, sendEnabled: true,
    getStatus: () => ({ apiVersion: 2, enabled: true, sendEnabled: true }),
    listRoles: () => [dnaRole],
    getRole: n => (n === '小桃' ? dnaRole : null),
    registerBeforeSend(_id, fn) { beforeSendFn = fn; }, unregisterBeforeSend() {},
    registerOnChange() {}, unregisterOnChange() {},
  };
  t.after(() => { delete globalThis.Chatu8DNA; });
  atlas.WardrobeDnaBridge.ensureHookRegistered?.(globalThis.Chatu8DNA);

  const st = await W.loadChatStore(key);
  st.roles['小桃'] = W.createRole({
    castingPrimaryCid: 'cid_yoshino', skinSource: 'manual', castStatus: 'bound', identityMode: 'oc',
    keepOcHairStyle: true, keepOcHairColor: false, keepOcEyes: false,
    skinMetaSnap: {
      cid: 'cid_yoshino', ctag: 'himekawa_yoshino', wtag: 'date_a_live',
      tags: ['blue_eyes', 'blue_hair', 'long_hair', 'flat_chest'], trait: 0,
    },
  });
  await W.saveChatStore(st);
  await W.buildWardrobeRelayPayloadAsync({ scanText: '{小桃}轻轻歪头看向窗外。', targetFloorId: 1 });

  // 1. beforeSend：同人标签严格纯净，头部 DNA 精准承接发色/瞳色/原创发型
  const sendEntry = structuredClone(dnaRole);
  sendEntry.patch = {};
  beforeSendFn?.({ floorId: 1, entries: [sendEntry] });
  assert.equal(sendEntry.patch.fanwork, '[🎭皮套已锁定] himekawa_yoshino, date_a_live, alternate costume');
  assert.doesNotMatch(sendEntry.patch.fanwork, /blue eyes|blue hair|double bun|blunt bangs|short hair|保留原创/i);
  assert.equal(sendEntry.patch.head?.face, '');
  assert.equal(sendEntry.patch.head?.hairColor, 'blue hair');
  assert.equal(sendEntry.patch.head?.eyes, 'blue eyes');
  assert.equal(sendEntry.patch.head?.hairStyle, 'short hair, double bun, blunt bangs, sidelocks, double buns on top, smooth hair');

  // 2. UI 预览 buildEffectiveSendPreview 与 beforeSend 严格一致
  const skinObj = {
    cid: 'cid_yoshino', ctag: 'himekawa_yoshino', wtag: 'date_a_live',
    tags: ['blue_eyes', 'blue_hair', 'long_hair', 'flat_chest'], trait: 0,
  };
  const hints = W.getRoleTraitHints(st.roles['小桃'], dnaRole.fields);
  const fullPlan = atlas.CastingMatch.buildFacePlan(st.roles['小桃'], hints, skinObj);
  const preview = atlas.WardrobeDnaBridge.buildEffectiveSendPreview({
    roleName: '小桃', role: st.roles['小桃'], dnaApiRole: dnaRole, dnaRec: dnaRole.fields,
    plan: fullPlan, choice: { hangerKey: 'base', isCanon: false }, actorLabel: '冰芽川四糸乃', hints, skin: skinObj,
  });
  const fanRow = preview.rows.find(r => r.label.includes('身份/同人标签'));
  assert.equal(fanRow?.after, sendEntry.patch.fanwork, 'UI 预览同人标签必须与 beforeSend 实际 patch.fanwork 完全一致');
});

test('v6144-BUG02/03/05b · 背签离屏 flatten(true) 不破坏过渡动画、四角动态 clip-path 真切角且 fromCorner 正确复位', async t => {
  const { atlas, env } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const PB = atlas.Chatu8PolaroidBackRuntime;

  // BUG 03 静态检查：移除 --paper 不透明三角底色，真切角脊线改 M0 100L100 0，零禁止样式，体积 <= 28 KiB
  const pbJs = fs.readFileSync(path.join(ROOT, 'src', 'integrations', 'chatu8-polaroid-back.js'), 'utf8');
  const pbCss = fs.readFileSync(path.join(ROOT, 'src', 'integrations', 'chatu8-polaroid-back.css'), 'utf8');
  assert.doesNotMatch(pbCss, /--paper\s*:/, '不应再保留不透明 --paper 伪遮盖变量');
  assert.doesNotMatch(pbCss, /linear-gradient\(135deg,\s*var\(--paper\)/, '不应再用不透明三角渐变硬盖原图角');
  assert.match(pbCss, /M0 100L100 0/, '折页脊线应与 8 顶点真切角切线对齐');
  for (const forbidden of [/backdrop-filter/i, /filter\s*:\s*blur/i, /preserve-3d/i, /font-weight\s*:\s*650/i, /rgba\s*\(/i]) {
    assert.ok(!forbidden.test(pbCss), `CSS 严禁包含 ${forbidden}`);
  }
  const pbMinCss = readPolaroidBackStyle(path.join(ROOT, 'src'), { minify: true });
  const pbPackedBytes = Buffer.byteLength(slimJsSafe(pbJs.replace('__INJECTED_POLAROID_BACK_CSS__', () => JSON.stringify(pbMinCss)), { compact: true }), 'utf8');
  assert.ok(pbPackedBytes <= 28 * 1024, `背签打包体积不得超过 28 KiB，实际 ${pbPackedBytes}`);

  // 驱动 RAF & IO
  let rafSeq = 0, rafCount = 0;
  const rafQueue = new Map();
  let ioCallback = null;
  const win = globalThis.window;
  const origPE = win.PointerEvent, origRAF = win.requestAnimationFrame, origCAF = win.cancelAnimationFrame, origIO = win.IntersectionObserver, origMM = win.matchMedia;
  t.after(() => {
    win.PointerEvent = origPE;
    win.requestAnimationFrame = origRAF;
    win.cancelAnimationFrame = origCAF;
    win.IntersectionObserver = origIO;
    win.matchMedia = origMM;
  });
  win.PointerEvent = function PointerEvent() {};
  win.matchMedia = () => ({ matches: false });
  win.requestAnimationFrame = fn => {
    rafCount++;
    const id = ++rafSeq;
    rafQueue.set(id, fn);
    return id;
  };
  win.cancelAnimationFrame = id => { rafQueue.delete(id); };
  win.IntersectionObserver = class MockIO {
    constructor(cb) { ioCallback = cb; }
    observe() {}
    disconnect() {}
    takeRecords() { return []; }
  };
  const flushRaf = (steps = 6, stepMs = 200) => {
    let now = 2000;
    for (let s = 0; s < steps && rafQueue.size; s++) {
      now += stepMs;
      const batch = [...rafQueue.values()];
      rafQueue.clear();
      for (const fn of batch) fn(now);
    }
  };

  const container = env.makeEl('div');
  container.classList.add('st-chatu8-image-container');
  const img = env.makeEl('img');
  img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  container.appendChild(img);
  env.doc.body.appendChild(container);
  assert.equal(PB.mountPolaroidBackOnContainer(img, container, {
    id: 'pb_v6144_1', size: '832x1216',
    polaroidBack: { mode: 'story', skin: 'warm', badge: '测试', line1: '一', line2: '二', foot: '三' },
  }), true);
  const stage = container.querySelector('.fg-pb-stage');
  stage.getBoundingClientRect = () => ({ width: 380, height: 540, left: 0, top: 0 });
  const inner = container.querySelector('.fg-flip-inner');
  const cornerBtn = c => container.querySelectorAll('.fg-corner-hit').find(b => b.getAttribute('data-corner') === c);
  const dispatch = (el, type, evt = {}) => el.dispatchEvent({ type, target: el, preventDefault() {}, stopPropagation() {}, ...evt });

  // BUG 03：静止默认卷角即启用 8 顶点真切角 polygon(...)，且四角悬停各自切对应角
  assert.match(inner.style.clipPath, /^polygon\(/, '默认静止卷角应对 inner 应用 8 顶点 polygon 真切角');
  dispatch(cornerBtn('tl'), 'pointerenter');
  assert.match(inner.style.clipPath, /^polygon\(40\.0px 0,/, '悬停左上角应切左上角 40px');
  dispatch(cornerBtn('tl'), 'pointerleave');

  // BUG 02：进入定格态 -> 触发 IO 离屏 flatten(true) 瞬时归平 -> 再次点击翻面必须继续走 RAF 过渡（非 0ms 瞬移）
  PB.syncHoldEnabled(true);
  const br = cornerBtn('br');
  br.setPointerCapture = () => {};
  br.hasPointerCapture = () => true;
  br.releasePointerCapture = () => {};
  dispatch(br, 'pointerdown', { button: 0, pointerId: 21, clientX: 300, clientY: 400, timeStamp: 100 });
  dispatch(br, 'pointermove', { pointerId: 21, clientX: 150, clientY: 250, timeStamp: 900 });
  flushRaf(1, 16);
  dispatch(br, 'pointerup', { pointerId: 21, clientX: 150, clientY: 250, timeStamp: 1020 });
  flushRaf();
  assert.equal(stage.dataset.fgPbHeld, '1');

  // 离屏回调瞬时拍平
  ioCallback([{ target: stage, isIntersecting: false }]);
  assert.equal(stage.dataset.fgPbHeld, '0');
  assert.equal(inner.style.transform, 'none');

  // 离屏恢复后点击任意角翻面：必须进入 RAF 动画队列（duration >= 140ms，绝非 0ms 瞬移）
  const beforeRaf = rafCount;
  dispatch(cornerBtn('tr'), 'click', { detail: 0 });
  assert.ok(rafCount > beforeRaf && rafQueue.size > 0, 'flatten(true) 后再次翻面必须保留 RAF 过渡动画而非 0ms 瞬移');
  flushRaf();
  assert.equal(stage.dataset.fgPbFace, 'back');

  // BUG 05b：从角标按住后移入卡面触发合成 click -> 拦截后 fromCorner 复位 -> 再点卡面正常拍平定格卡
  const tl = cornerBtn('tl');
  tl.setPointerCapture = () => {};
  tl.hasPointerCapture = () => true;
  tl.releasePointerCapture = () => {};
  dispatch(stage, 'pointerdown', { target: tl });
  dispatch(tl, 'pointerdown', { button: 0, pointerId: 22, clientX: 20, clientY: 20, timeStamp: 200 });
  dispatch(tl, 'pointermove', { pointerId: 22, clientX: 170, clientY: 170, timeStamp: 950 });
  flushRaf(1, 16);
  dispatch(tl, 'pointerup', { pointerId: 22, clientX: 170, clientY: 170, timeStamp: 1080 });
  flushRaf();
  assert.equal(stage.dataset.fgPbHeld, '1');
  // 第 1 次为松手后浏览器合成 click（应被拦截且复位 fromCorner，保持定格）
  dispatch(stage, 'click', { detail: 1 });
  assert.equal(stage.dataset.fgPbHeld, '1', '角标拖拽后的合成 click 应被拦截一次');
  // 第 2 次为玩家真实点卡面（fromCorner 已复位，必须正常拍平）
  dispatch(stage, 'click', { detail: 1 });
  flushRaf();
  assert.equal(stage.dataset.fgPbHeld, '0', 'fromCorner 复位后再次点击卡面必须正常拍平');
  PB.syncHoldEnabled(false);
});

test('v6144-BUG04 · 分片冷启动缺失 skinMetaSnap 时世界书自动兜底不留真空，且 @cast 回传同步写入/清理 skinMetaSnap', async t => {
  const { atlas, W, ctx, key } = fixture(t, { config: { enableSnsReplies: false, autoSelectBook: false } });
  const p = pack(4);
  p.records[1][3] = '角色的tag是actor_1，作品名是work_0。\n角色的外貌tag是purple_hair, long_hair, blue_eyes。\n角色性别：女。';
  atlas.buildIndex(p);
  ctx.chat = [{ mes: '开场白', is_user: false }, { mes: '{霜铃}望向远方。', is_user: false }];

  const dnaRole = {
    baseName: '霜铃', formName: '', fullKey: '霜铃', isCurrent: true, isSealed: false,
    fields: { '姓名': '霜铃', '性别/年龄': '女', '头部DNA': '发色{purple hair}; 瞳色{blue eyes}' },
    parts: { head: { hairColor: 'purple hair', eyes: 'blue eyes' }, outfit: {} },
  };
  globalThis.Chatu8DNA = {
    apiVersion: 2, enabled: true, sendEnabled: true,
    getStatus: () => ({ apiVersion: 2, enabled: true, sendEnabled: true }),
    listRoles: () => [dnaRole],
    getRole: n => (n === '霜铃' ? dnaRole : null),
    registerBeforeSend() {}, unregisterBeforeSend() {},
    registerOnChange() {}, unregisterOnChange() {},
  };
  t.after(() => { delete globalThis.Chatu8DNA; });

  const st = await W.loadChatStore(key);
  st.roles['霜铃'] = W.createRole({
    castingPrimaryCid: 'cid_1', skinSource: 'manual', castStatus: 'bound', identityMode: 'oc',
  });
  delete st.roles['霜铃'].skinMetaSnap;
  await W.saveChatStore(st);

  // 1. 异步扫描读出 skin 后应自动回填缺失的 skinMetaSnap
  await W.buildWardrobeRelayPayloadAsync({ scanText: '{霜铃}望向远方。', targetFloorId: 1 });
  const afterBackfill = await W.loadChatStore(key);
  assert.equal(afterBackfill.roles['霜铃'].skinMetaSnap?.cid, 'cid_1', '异步读出 skin 后应自动持久化回填 skinMetaSnap');
  assert.ok(afterBackfill.roles['霜铃'].skinMetaSnap?.tags?.length > 0, '回填的 skinMetaSnap 必须包含 tags');

  // 2. 模拟冷启动未命中缓存且 skinFanworkPrompt 为空时，requestPayload 中世界书应兜底输出皮套而非跳过真空
  const fakePlan = {
    targetFloorId: 1, isHistoricalReroll: true, activeDnaForms: {}, scenePrompt: '',
    roles: {
      '霜铃': {
        name: '霜铃', baseName: '霜铃', formName: '', isCanon: false, hasLockedSkin: true,
        skinFanworkPrompt: '', skinNegative: '', hangerKey: 'base', slot: 'base',
        lockedHanger: null, outfitAction: 'none', propPrompt: '',
      },
    },
  };
  const payload = { prompt: [{ role: 'user', content: '<!-- FG_WARDROBE_BEGIN -->old<!-- FG_WARDROBE_END -->' }] };
  const out = W.requestPayload(payload, { chatKey: key, targetFloorId: 1, continuityPlan: fakePlan }, { forceRewrite: true });
  const promptText = (out?.prompt || payload.prompt).map(m => m.content).join('\n');
  assert.match(promptText, /\[🎭皮套已锁定\].*actor_1/, '同步 skinFanworkPrompt 为空时世界书必须自动兜底输出皮套，严禁真空');

  // 3. @cast 回传绑定应写入 skinMetaSnap，退回 none 时应清除 skinMetaSnap（使用未占用的 cid_2）
  W.updateConfig({ wardrobeAutoAudition: true });
  const st2 = await W.loadChatStore(key);
  st2.roles['新角'] = W.createRole({ castStatus: 'pending', skinSource: 'auto', identityMode: 'oc' });
  st2.activeCandidateMap = { C01: 'cid_2' };
  st2.activeCandidateRules = { '新角': 'C01' };
  await W.saveChatStore(st2);
  await W.parseAndApplyWardrobeSave('<wardrobe_save>\n@cast|新角|C01\n</wardrobe_save>', key);
  const afterCast = await W.loadChatStore(key);
  assert.equal(afterCast.roles['新角'].skinMetaSnap?.cid, 'cid_2', '@cast 绑脸后必须同步写入 skinMetaSnap');
  assert.ok(afterCast.roles['新角'].skinMetaSnap?.tags?.length > 0, '@cast 写入的 skinMetaSnap 必须带 tags');

  await W.parseAndApplyWardrobeSave('<wardrobe_save>\n@cast|新角|none\n</wardrobe_save>', key);
  const afterUnbind = await W.loadChatStore(key);
  assert.equal(afterUnbind.roles['新角'].skinMetaSnap, undefined, '@cast 退回 none 时必须清理旧 skinMetaSnap');
});
