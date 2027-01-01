import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function loadAtlasFresh(modRel = 'src/fanwork-atlas.js') {
  const full = path.join(ROOT, modRel);
  delete require.cache[full];
  return require(full);
}

test('overlay_lifo_escape_isolation: 多层浮层叠加按 Escape 严格 LIFO 逐层仅关闭最顶层 + PersistStore 防抖刷盘与 DelegatedRouter 路由验证', async () => {
  const env = setupTestDom();
  const atlas = loadAtlasFresh();
  await atlas.init();

  atlas.toggleModal();
  const backdrop = env.doc.getElementById('st_fanwork_greenlight_v1_backdrop');
  assert.equal(backdrop.classList.contains('open'), true);
  assert.deepEqual(atlas.OverlayStack.list(), ['atlas-modal']);

  const st = atlas.moyutaiGetState();
  const rt = atlas.moyutaiGetRuntime();
  const blk = atlas.moyutaiCreateBlock({ kind: 'scene', title: '星空积木', tagsText: 'starry sky' });
  st.blocks = [blk];
  st.pickerOpen = true;
  st.pickerTab = 'eggs';
  rt.editingBlockId = blk.id;
  rt.aspectSheetOpen = true;

  env.doc.querySelector('.fg-tab[data-tab="moyutai"]').click();
  let topConfirmOpen = true;
  atlas.OverlayStack.push('custom-top-confirm', () => { topConfirmOpen = false; }, () => topConfirmOpen);

  assert.deepEqual(
    atlas.OverlayStack.list(),
    ['atlas-modal', 'moyutai-picker', 'moyutai-block-sheet', 'moyutai-submodal', 'custom-top-confirm'],
  );

  // Escape #1: 仅关最顶层 custom-top-confirm
  env.pressEscape();
  assert.equal(topConfirmOpen, false);
  assert.equal(rt.aspectSheetOpen, true);
  assert.equal(rt.editingBlockId, blk.id);
  assert.equal(st.pickerOpen, true);
  assert.equal(backdrop.classList.contains('open'), true);

  // Escape #2: 仅关 moyutai-submodal
  env.pressEscape();
  assert.equal(rt.aspectSheetOpen, false);
  assert.equal(rt.editingBlockId, blk.id);
  assert.equal(st.pickerOpen, true);
  assert.equal(backdrop.classList.contains('open'), true);

  // Escape #3: 仅关 moyutai-block-sheet
  env.pressEscape();
  assert.equal(rt.editingBlockId, '');
  assert.equal(st.pickerOpen, true);
  assert.equal(backdrop.classList.contains('open'), true);

  // Escape #4: 仅关 moyutai-picker
  env.pressEscape();
  assert.equal(st.pickerOpen, false);
  assert.equal(backdrop.classList.contains('open'), true);

  // Escape #5: 关闭底层主面板 atlas-modal
  env.pressEscape();
  assert.equal(backdrop.classList.contains('open'), false);
  assert.deepEqual(atlas.OverlayStack.list(), []);

  // DelegatedRouter & PersistStore 销毁前刷盘验证
  const rootBox = env.makeEl('div'), childBtn = env.makeEl('button'), innerSpan = env.makeEl('span');
  childBtn.setAttribute('data-test-act', 'ping');
  childBtn.appendChild(innerSpan);
  rootBox.appendChild(childBtn);
  let routedVal = '';
  const sub = atlas.DelegatedRouter.bind(rootBox, 'click', [['[data-test-act]', (m) => { routedVal = m.dataset.testAct; }]]);
  rootBox.dispatchEvent({ type: 'click', target: innerSpan });
  assert.equal(routedVal, 'ping');
  sub.stop();

  atlas.PersistStore.scheduleJson('fg_v610_debounce_test', () => ({ saved: 42 }), 5000);
  assert.equal(env.localMap.get('fg_v610_debounce_test'), undefined);
  atlas.cleanupUI();
  assert.deepEqual(JSON.parse(env.localMap.get('fg_v610_debounce_test')), { saved: 42 });
});

test('scan_core_single_source_parity: src/core/scan-core.js 零 DOM 纯函数同源注入主线程与 Worker 且复杂用例 100% 等价', () => {
  const scanCoreSrc = fs.readFileSync(path.join(ROOT, 'src', 'core', 'scan-core.js'), 'utf8');
  const scannerSrc = fs.readFileSync(path.join(ROOT, 'src', 'core', 'scanner.js'), 'utf8');
  const workerTplSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker', 'scan-worker.js'), 'utf8');

  assert.ok(!/\b(?:topDoc|topWin|document|window)\b/.test(scanCoreSrc), 'scan-core.js 必须零 DOM 依赖');
  assert.ok(scannerSrc.includes('scanCoreEvaluateCandidate') && scannerSrc.includes('scanCoreFinalizeHits'));
  assert.ok(workerTplSrc.includes('/* __INJECTED_SCAN_CORE_SRC__ */') && workerTplSrc.includes('scanCoreEvaluateCandidate'));

  setupTestDom();
  const atlas = loadAtlasFresh();
  assert.ok(atlas.INJECTED_SCAN_WORKER_SRC.includes('function scanCoreEvaluateCandidate'));
  assert.ok(atlas.INJECTED_SCAN_WORKER_SRC.includes('function scanCoreFinalizeHits'));

  const outbox = [];
  const workerSandbox = {
    self: { onmessage: null, postMessage: (m) => outbox.push(m) },
    performance, TextDecoder, Uint8Array, Uint32Array, Int32Array, Map, Set, RegExp, Array, String, Number, Boolean, Math, JSON,
  };
  vm.runInNewContext(atlas.INJECTED_SCAN_WORKER_SRC, workerSandbox, { filename: 'scan-worker.assembled.js' });
  const sendW = (data) => { outbox.length = 0; workerSandbox.self.onmessage({ data }); return JSON.parse(JSON.stringify(outbox)); };

  const pack = {
    version: 'v610-parity',
    volumes: ['FGO', '原神', '明日方舟'],
    workMeta: {
      fate_grand_order: ['game', '二游', 2015, '命运-冠位指定'],
      genshin_impact: ['game', '二游', 2020, '原神'],
      arknights: ['game', '二游', 2019, '明日方舟'],
    },
    scopeAliases: {
      fate_grand_order: { '玛修': ['学妹'], 'constructor': 'bad_non_array' },
      genshin_impact: { '神里绫华': ['白鹭公主'] },
    },
    records: [
      ['玛修', ['玛修'], ['命运-冠位指定'], '角色的tag是mash_kyrielight，作品名是fate_grand_order。', 0, 0, 'mash_kyrielight', 'fate_grand_order'],
      ['玛修·2025', ['玛修', '玛修·2025'], ['命运-冠位指定', '2025迎春'], '角色的tag是mash_2025，作品名是fate_grand_order。', 0, 0, 'mash_2025', 'fate_grand_order'],
      ['神里绫华', ['神里绫华', '绫华'], ['原神'], '角色的tag是kamisato_ayaka，作品名是genshin_impact。', 0, 1, 'kamisato_ayaka', 'genshin_impact'],
      ['神里绫华（花时来信）', ['神里绫华'], ['原神', '花时来信'], '角色的tag是ayaka_spring，作品名是genshin_impact。', 0, 1, 'ayaka_spring', 'genshin_impact'],
      ['Amiya', ['Amiya'], ['明日方舟'], '角色的tag是amiya，作品名是arknights。', 2, 2, 'amiya', 'arknights'],
      ['constructor', ['constructor'], ['命运-冠位指定'], '角色的tag是ctor_test，作品名是fate_grand_order。', 0, 0, 'ctor_test', 'fate_grand_order'],
    ],
    outfits: [],
  };

  atlas.buildIndex(pack);
  const recs = atlas.getRecords();
  sendW({
    type: 'init',
    recs: recs.map((r) => [r[0], r[1], r[2], r[4] || 0, r[5] || 0]),
    wtags: recs.map((r) => r[7]),
    cids: recs.map((r) => atlas.computeCanonicalId(r)),
    volNames: pack.volumes,
    uniqueBase: [],
  });

  sendW({
    type: 'diyPatch',
    id: 1,
    baseCount: recs.length,
    upserts: [],
    tailCustom: [{ rec: ['星野梦', ['星野梦'], ['自建企划'], 0, 0], wtag: 'diy_custom', cid: 'diy_0::星野梦', trait: 1 }],
  });
  atlas.buildIndex({
    ...pack,
    records: [...pack.records, ['星野梦', ['星野梦'], ['自建企划'], '角色的tag是hoshino_yume，作品名是diy_custom。', 0, 0, 'diy_0', 'diy_custom', 'diy_0::星野梦', 1]],
  });

  const cases = [
    { text: '学妹和玛修在迦勒底喝茶，白鹭公主路过，Amiya也在明日方舟基地，但AmiyaX不该整词命中。', scopeWorks: ['fate_grand_order', 'genshin_impact'], scopeMode: 'home_plus_all' },
    { text: '神里绫华换上了花时来信礼服，星野梦在自建企划里登场。', scopeWorks: [], scopeMode: 'only' },
    { text: '玛修在命运-冠位指定主线登场（不应误触玛修·2025年份皮肤），constructor单词出现。', scopeWorks: ['fate_grand_order'], scopeMode: 'only' },
  ];

  for (const tc of cases) {
    atlas.setScopeWorks(tc.scopeWorks);
    atlas.setScopeMode(tc.scopeMode);
    atlas.setScopeSingleTrigger(true);
    const mainHits = atlas.scanTextForMatches(tc.text);
    const extraEntries = tc.scopeWorks.length ? Array.from(atlas.getScopeExtraMap(tc.scopeWorks).entries()) : [];
    const scopeCns = tc.scopeWorks.map((w) => (w === 'fate_grand_order' ? '命运-冠位指定' : '原神'));
    const workerHits = sendW({
      type: 'scan', id: 9, text: tc.text, scopeWorks: tc.scopeWorks, scopeWorkCns: scopeCns,
      scopeExtraEntries: extraEntries, scopeMode: tc.scopeMode, scopeSingleTrigger: true, blockedIds: [], smartSkinFilter: true,
    })[0].hits;
    assert.deepEqual(workerHits, mainHits);
  }
});

test('cjs_export_api_surface_compat: 模块化入口与瘦身单文件 dist 产物的 CJS 导出符号表 100% 完整无缺失', () => {
  setupTestDom();
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'script-meta.json'), 'utf8'));
  const srcAtlas = loadAtlasFresh('src/fanwork-atlas.js');
  const distAtlas = loadAtlasFresh(`dist/同人图鉴_v${meta.version}_绿灯动态联动.js`);

  const requiredSymbols = [
    'RELAY_BOOK_NAME', 'cleanTavernText', 'cleanDisplayCharName', 'buildCloudCandidateUrls',
    'compareAtlasVersion', 'fetchFreshCloudManifest', 'detectChatu8ForceValue', 'applySelectionContainer',
    'resolveRelativeUrl', 'buildIndex', 'buildIndexAsync', 'normalizeImportedRecords', 'computeCanonicalId',
    'healthAuditRecords', 'deduplicateCurrentRecords', 'mergePackRecords', 'getPinnedIds', 'setPinnedIds',
    'getBlockedIds', 'setBlockedIds', 'getIdToIdx', 'scanTextForMatches', 'scanTextForOutfits',
    'getRecentChatPayload', 'formatFloorLabel', 'describeCharTriggerInfo', 'scanBlockedHitsInText',
    'getWorkCatalog', 'getFilteredSortedWorks', 'setScopeWorks', 'setScopeMode', 'setScopeSingleTrigger',
    'getScopeExtraMap', 'RE_SKIN_PAREN_GLOBAL', 'init', 'toggleModal', 'cleanupUI', 'matchSingleKey',
    'findChatu8Config', 'findChatu8DnaConfig', 'syncChatu8Whitelist', 'importMergePack', 'downloadCloudPack',
    'extractCharTraits', 'tagZhLookup', 'tagZhSplitTokens', 'tagZhSearchFast', 'tagZhGetStatus',
    'moyutaiAssemblePrompt', 'moyutaiConvertPromptForComfyOrSd', 'moyutaiApplyChatu8SandboxOverrides',
    'moyutaiPackTextToBlock', 'moyutaiSaveAbSlot', 'moyutaiApplyAbSlot', 'moyutaiClearAbSlot',
    'chatu8ParseHybridPrompt', 'chatu8DeleteSpanFromPrompt', 'INJECTED_SCAN_WORKER_SRC',
    'applyDiyIncrementalUpdate', 'postWorkerDiyPatch', 'savePackToDB', 'loadPackFromDB',
    'hydrateFullRecordsForExport', 'purgeStaleDOM', 'AtlasBus', 'atlasPublicApi',
    'OverlayStack', 'PersistStore', 'DelegatedRouter', 'saveCfgDebounced', 'moyutaiSaveStateDebounced',
    'SCAN_CORE_RE_SKIN', 'scanCoreEvaluateCandidate', 'scanCoreFinalizeHits',
  ];

  for (const sym of requiredSymbols) {
    assert.notEqual(srcAtlas[sym], undefined, `src 导出不得缺失符号: ${sym}`);
    assert.equal(typeof distAtlas[sym], typeof srcAtlas[sym], `dist 与 src 导出符号类型必须一致: ${sym}`);
  }
  assert.deepEqual(Object.keys(distAtlas).sort(), Object.keys(srcAtlas).sort());
});

test('bundle_slimming_and_five_redlines_gate: 纯 CSS 迁移、构建产物较 v6.0.0 显著瘦身及五项红线源码与运行期守恒', context => {
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'script-meta.json'), 'utf8'));
  assert.match(meta.version, /^6\.\d+\.\d+$/);
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'eggs', 'moyutai-style.js')), false);
  for (const rel of [
    'src/core/scan-core.js', 'src/core/infra.js', 'src/eggs/moyutai.css',
    'src/eggs/moyutai-catalog.js', 'src/eggs/moyutai-lightbox.js', 'src/ui/diy-editor.js',
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `架构拆分文件必须存在: ${rel}`);
  }

  const V600_BASELINE_BYTES = 1626305;
  const distJsPath = path.join(ROOT, 'dist', `同人图鉴_v${meta.version}_绿灯动态联动.js`);
  const distContent = fs.readFileSync(distJsPath, 'utf8');
  // 对 v6.3 导演台、v6.5 推文评论、v6.6 手札相册与更新提醒分模块独立核算。按实际内联字节扣除，仍严格限制原图鉴核心净瘦身。
  const { slimJsSafe, minifyCssSafe, readSnsStyles, readFolioStyles, readPolaroidBackStyle, readDoubleImageStyle, MODULE_MANIFEST } = require('../src/assembler.js');
  const source = rel => fs.readFileSync(path.join(ROOT, 'src', rel), 'utf8').replace(/\r\n/g, '\n');
  const dnaChunk = slimJsSafe(source('integrations/chatu8-dna.js'), { compact: true });
  assert.ok(dnaChunk.length && distContent.includes(dnaChunk), '只能扣除实际内联的 DNA 档案读取模块');
  const dnaBytes = Buffer.byteLength(dnaChunk, 'utf8');
  assert.ok(dnaBytes <= 23 * 1024, 'DNA 分人分字段取证及档案解析预算 23 KiB，实际 ' + dnaBytes);

  const wardrobeFiles = [
    'director/casting-match.js',
    'director/wardrobe-themes.js',
    'director/wardrobe-snapshots.js',
    'director/wardrobe-continuity.js',
    'director/wardrobe-dna-bridge.js',
    'director/wardrobe-casting.js',
    'director/wardrobe-ui.js',
  ];
  const wardrobeChunks = wardrobeFiles.map(rel => slimJsSafe(source(rel), { compact: true }));
  for (const chunk of wardrobeChunks) assert.ok(chunk.length && distContent.includes(chunk), '只能扣除实际内联的选角与衣柜模块');
  const wardrobeBytes = Buffer.byteLength(wardrobeChunks.join(''), 'utf8');
  const director = MODULE_MANIFEST.filter(rel => rel.startsWith('director/') && !wardrobeFiles.includes(rel)).map(rel => slimJsSafe(source(rel), { compact: true }));
  director.push(JSON.stringify(minifyCssSafe(source('director/director.css'))).slice(1, -1));
  for (const chunk of director) assert.ok(chunk.length && distContent.includes(chunk), '只能扣除实际内联的导演台代码');
  const directorBytes = Buffer.byteLength(director.join(''), 'utf8');

  const snsFiles = ['integrations/chatu8-sns-protocol.js', 'storage/sns-store.js', 'integrations/chatu8-sns.js'];
  const snsStyles = readSnsStyles(path.join(ROOT, 'src'), { minify: true });
  const snsChunks = snsFiles.map(rel => {
    const raw = source(rel)
      .replace('__INJECTED_SNS_HOST_CSS__', () => JSON.stringify(snsStyles.hostCss))
      .replace('__INJECTED_SNS_THREAD_CSS__', () => JSON.stringify(snsStyles.threadCss));
    return slimJsSafe(raw, { compact: true });
  });
  for (const chunk of snsChunks) assert.ok(chunk.length && distContent.includes(chunk), '只能扣除实际内联的 SNS 模块代码');
  const snsBytes = Buffer.byteLength(snsChunks.join(''), 'utf8');

  const folioFiles = ['storage/bound-vault.js', 'integrations/chatu8-folio.js'];
  const folioStyles = readFolioStyles(path.join(ROOT, 'src'), { minify: true });
  const folioChunks = folioFiles.map(rel => {
    const raw = source(rel)
      .replace('__INJECTED_FOLIO_HOST_CSS__', () => JSON.stringify(folioStyles.hostCss))
      .replace('__INJECTED_FOLIO_CARD_CSS__', () => JSON.stringify(folioStyles.cardCss))
      .replace('__INJECTED_FOLIO_ALBUM_CSS__', () => JSON.stringify(folioStyles.albumCss));
    return slimJsSafe(raw, { compact: true });
  });
  for (const chunk of folioChunks) assert.ok(chunk.length && distContent.includes(chunk), '只能扣除实际内联的手札与相册模块代码');
  const folioBytes = Buffer.byteLength(folioChunks.join(''), 'utf8');

  const pbCss = readPolaroidBackStyle(path.join(ROOT, 'src'), { minify: true });
  const pbChunk = slimJsSafe(source('integrations/chatu8-polaroid-back.js').replace('__INJECTED_POLAROID_BACK_CSS__', () => JSON.stringify(pbCss)), { compact: true });
  assert.ok(pbChunk.length && distContent.includes(pbChunk), '只能扣除实际内联的斜翻卡背盲盒模块代码');
  const polaroidBackBytes = Buffer.byteLength(pbChunk, 'utf8');

  const dbCss = readDoubleImageStyle(path.join(ROOT, 'src'), { minify: true });
  const dbChunk = slimJsSafe(source('integrations/chatu8-double-image.js').replace('__INJECTED_DOUBLE_IMAGE_CSS__', () => JSON.stringify(dbCss)), { compact: true });
  assert.ok(dbCss && dbChunk.includes(JSON.stringify(dbCss)) && distContent.includes(dbChunk), '双面图仅扣除实际装配代码及内联样式');
  const doubleImageBytes = Buffer.byteLength(dbChunk);
  assert.ok(doubleImageBytes <= 21 * 1024, '双面图（含正反面0遮挡图下底栏与单行样式）预算 21 KiB，实际 ' + doubleImageBytes);

  const updatesChunk = slimJsSafe(source('ui/updates.js'), { compact: true });
  assert.ok(updatesChunk.length && distContent.includes(updatesChunk), '只能扣除实际内联的更新提醒模块代码');
  const updatesBytes = Buffer.byteLength(updatesChunk, 'utf8');

  const distBytes = Buffer.byteLength(distContent, 'utf8');
  const savedBytes = V600_BASELINE_BYTES - (distBytes - dnaBytes - directorBytes - wardrobeBytes - snsBytes - folioBytes - polaroidBackBytes - doubleImageBytes - updatesBytes);
  context.diagnostic(Object.entries({ savedBytes,wardrobeBytes,dnaBytes,directorBytes,snsBytes,folioBytes,polaroidBackBytes,doubleImageBytes,updatesBytes,distBytes }).map(([name,bytes]) => `${name}=${(bytes/1024).toFixed(2)} KiB (${bytes} B)`).join(' · '));
  assert.ok(wardrobeBytes <= 417 * 1024, '独立选角与多衣架引擎+DNA桥+快照+双Tab抽屉UI（含非杂兵怪物建档双豁免、6134 迁移、6143 DNA去重/旧档自愈与 DNA v4.4.1 武器装备回档闭环）预算 417 KiB，实际 ' + wardrobeBytes);
  assert.ok(directorBytes <= 448 * 1024, '导演台（含双核 19–37、拍立得五档、全载体双挂件协议、四工作区、10 载体彩蛋、1~N 自由步进、5档彩蛋双面、320本子题库+洗牌袋+限定池+同轮不撞大类+逐张独立兜底折叠、自由配张数、ToolCall 7+1 和样式）预算 448 KiB，实际 ' + directorBytes);
  assert.ok(snsBytes <= 107 * 1024, 'SNS+手札+卡背协议与存储模块（含同图双挂、推文双面双收藏双向同步、两阶段预绑、骨架指纹、全列数推文容错、Iframe反查与已完结楼层O(1)缓存跳过）预算 107 KiB，实际 ' + snsBytes);
  assert.ok(folioBytes <= 76 * 1024, '三页手札 7 皮肤自动吸色融合/整页信笺/历史切图同步 + 极简图文绑定相册（含手机端视口安全区锁死与双面筛选）预算 76 KB，实际 ' + folioBytes);
  assert.ok(polaroidBackBytes <= 28 * 1024, '全载体曲面斜翻盲盒卡背引擎（6款盲盒+正面轻角饰）预算 28 KB，实际 ' + polaroidBackBytes);
  assert.ok(updatesBytes <= 16 * 1024, '更新检查与主动提醒模块预算 16 KB，实际 ' + updatesBytes);
  assert.ok(savedBytes >= 164 * 1024, `原图鉴应较 v6.0.0 至少瘦身 164 KB，实际 ${(savedBytes / 1024).toFixed(1)} KB`);

  assert.match(distContent, /const\s+RE_SKIN_PAREN_GLOBAL\s*=/);
  assert.match(distContent, /Object\.prototype\.hasOwnProperty\.call\(wtMap,\s*baseName\)/);
  assert.match(distContent, /Array\.isArray\(rawCloud\)/);
  assert.match(distContent, /curatedClaimed\.has\(cl\)/);
  assert.match(distContent, /hasLocalScopeAliasesField/);
});

test('chatu8_full_reply_viewer_readonly_capture: 默认关闭零监听 + 按需开启捕获 43,599 字并成功打开弹窗 + 关闭零残留', () => {
  const listeners = new Map();
  const mockEventSource = {
    on(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
    },
    removeListener(ev, fn) {
      listeners.get(ev)?.delete(fn);
    },
    emit(ev, payload) {
      for (const fn of listeners.get(ev) || []) fn(payload);
    },
  };
  const env = setupTestDom();
  globalThis.SillyTavern = { getContext: () => ({ eventSource: mockEventSource }) };
  const atlas = loadAtlasFresh();

  const longReply = `${'A'.repeat(15000)}\n\n${'B'.repeat(28597)}`;
  assert.equal(longReply.length, 43599);

  // 1. 纯提取器覆盖流式、非流式 reasoning+content、tool_calls 与失败拦截
  assert.equal(atlas.extractChatu8FullReplyText({ success: true, data: { reply: longReply, stream: true } }), longReply);
  assert.equal(
    atlas.extractChatu8FullReplyText({
      success: true,
      data: { choices: [{ message: { reasoning_content: 'THINK_HEAD', content: 'FINAL_TAGS' } }] },
    }),
    'THINK_HEAD\n\nFINAL_TAGS'
  );
  assert.equal(
    atlas.extractChatu8FullReplyText({
      success: true,
      data: { choices: [{ message: { tool_calls: [{ function: { arguments: '{"prompt":"1girl"}' } }] } }] },
    }),
    '{"prompt":"1girl"}'
  );
  assert.equal(atlas.extractChatu8FullReplyText({ success: false, error: 'boom' }), '');

  // 2. 默认关闭态：启动观测器不挂任何智绘姬事件监听，也不捕获回复
  atlas.startChatu8BilingualObserver();
  assert.equal(listeners.size, 0, '默认关闭时不应绑定任何智绘姬事件监听');
  mockEventSource.emit('ch-llm-test-result', { success: true, data: { reply: longReply, stream: true } });
  assert.equal(atlas.getChatu8LastFullReply(), null);

  // 3. 手动开启后：捕获 43,599 字并成功打开完整全文弹窗且无 ReferenceError
  atlas.setChatu8FullReplyViewerEnabled(true);
  mockEventSource.emit('ch-llm-test-result', { success: true, data: { reply: longReply, stream: true } });
  const rec = atlas.getChatu8LastFullReply();
  assert.ok(rec && rec.chars === 43599 && rec.text === longReply && rec.source === '测试请求');

  atlas.openChatu8FullReplyModal();
  const modalEl = env.doc.getElementById('fg_c8_full_reply_modal');
  assert.ok(modalEl, '点击看全文后必须成功挂载完整全文弹窗');
  assert.match(modalEl.innerHTML, /43,599/);
  assert.match(modalEl.innerHTML, /测试请求/);

  // 4. 关闭开关后彻底销毁弹窗、清空缓存并解绑全部监听
  atlas.setChatu8FullReplyViewerEnabled(false);
  assert.equal(env.doc.getElementById('fg_c8_full_reply_modal'), null);
  assert.equal(atlas.getChatu8LastFullReply(), null);
  for (const set of listeners.values()) {
    assert.equal(set.size, 0, '关闭后所有智绘姬事件监听必须彻底解绑');
  }
  atlas.stopChatu8BilingualObserver();
});

test('v611_async_lazy_outfit2gram_and_fps_dom_cache: 大库异步启动懒建服装索引、时间切片目录等价且 FPS 监测免全页 DOM 遍历', async () => {
  setupTestDom();
  const atlas = loadAtlasFresh();

  const records = [];
  for (let i = 0; i < 4200; i++) {
    const wt = `work_${i % 60}`;
    records.push([`角色_${i}`, [`角色_${i}`, `char_${i}`], [`作品_${i % 60}`], '', 0, 0, `ctag_${i}`, wt, `ctag_${i}::角色_${i}`, 0]);
  }
  const outfits = [];
  for (let i = 0; i < 600; i++) {
    const p1 = String.fromCharCode(0x4e00 + (i % 80));
    const p2 = String.fromCharCode(0x4f00 + ((i * 3) % 80));
    outfits.push([`华丽礼服_${i}`, [`${p1}${p2}礼服_${i}`, `starry_dress_${i}`], [], '', 0, `work_${i % 20}`, '礼服', `作品_${i % 20}`, `otag_${i}`, '']);
  }

  const ok = await atlas.buildIndexAsync({
    version: 'v611-perf-test',
    volumes: ['默认卷'],
    records,
    outfits,
  });
  assert.equal(ok, true);
  assert.equal(atlas.getOutfit2Gram().size, 0, '大库异步冷启动阶段不应同步构建 outfit2Gram');
  assert.equal(atlas.getWorkCatalog().length, 60, '异步时间切片构建的作品目录数量应准确');

  // 首次触发服装扫描时按需构建 outfit2Gram 且精准命中
  const targetKey = outfits[420][1][0];
  const hits = atlas.scanTextForOutfits(`她换上了${targetKey}在舞台上亮相`);
  assert.ok(atlas.getOutfit2Gram().size > 50, '首次触发服装扫描后应自动按需构建 outfit2Gram');
  assert.deepEqual(hits.map((h) => h.name), ['华丽礼服_420']);

  // 静态验证 FPS 监测 tick 使用 updatePerfOut(false) 避免每 500ms 扫全页 DOM
  const modalSrc = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'modal-mount.js'), 'utf8');
  assert.ok(modalSrc.includes('updatePerfOut(false)'), 'FPS 500ms 刷新必须传入 refreshDom=false 避免全页 DOM 遍历');
  const idbSrc = fs.readFileSync(path.join(ROOT, 'src', 'storage', 'idb.js'), 'utf8');
  assert.ok(idbSrc.includes('legacyShardUpgrades'), '分片读取应具备旧版 JSON 字符串分片后台静默原生升级机制');
});
