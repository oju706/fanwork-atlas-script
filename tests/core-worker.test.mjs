import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function setupDomStubs() {
  const storage = new Map();
  globalThis.window = globalThis;
  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); },
    removeItem: (k) => { storage.delete(k); },
  };
  globalThis.document = {
    getElementById: () => null,
    head: { appendChild: () => {} },
    body: { appendChild: () => {} },
    documentElement: { appendChild: () => {} },
    createElement: () => ({
      style: {},
      setAttribute: () => {},
      addEventListener: () => {},
      querySelector: () => null,
      querySelectorAll: () => [],
      appendChild: () => {},
      classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
    }),
    addEventListener: () => {},
  };
  globalThis.createOrReplaceWorldbook = async () => {};
  globalThis.getWorldbook = async () => [];
}

function loadFreshAtlas() {
  setupDomStubs();
  const modPath = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[modPath];
  return require(modPath);
}

// 在隔离沙箱中直接加载独立文件 src/worker/scan-worker.js，用于真测 Worker 线程逻辑
function createStandaloneScanWorkerHarness() {
  const workerPath = path.join(ROOT, 'src', 'worker', 'scan-worker.js');
  const { assembleWorkerSource } = require(path.join(ROOT, 'src', 'assembler.js'));
  const code = assembleWorkerSource();
  const outbox = [];
  const sandbox = {
    self: {
      onmessage: null,
      postMessage(msg) {
        outbox.push(msg);
      },
    },
    performance,
    TextDecoder,
    Uint8Array,
    Uint32Array,
    Int32Array,
    Map,
    Set,
    RegExp,
    Array,
    String,
    Number,
    Boolean,
    Math,
    JSON,
  };
  vm.runInNewContext(code, sandbox, { filename: workerPath });
  assert.equal(typeof sandbox.self.onmessage, 'function', 'Worker 必须挂载 self.onmessage');
  return {
    send(data) {
      outbox.length = 0;
      sandbox.self.onmessage({ data });
      return outbox.slice();
    },
  };
}

test('core/text-cleaner: cleanTavernText 多格式思维链/状态栏剥离与 cleanDisplayCharName 显示名净化', () => {
  const atlas = loadFreshAtlas();
  const dirty = [
    '前半截残余思考</think>',
    '<thinking>内部推理：不要命中神里绫人</thinking>',
    '[思考]另一段中文思考块[/思考]',
    '<UpdateVariable>hp=100</UpdateVariable>',
    '<images>bad_tag</images>',
    '```json\n{"hidden":"secret"}\n```',
    '正文里 **阿米娅** 微笑着看向 &quot;博士&quot;！\u200B',
  ].join('\n');

  const cleaned = atlas.cleanTavernText(dirty);
  assert.ok(!cleaned.includes('神里绫人'));
  assert.ok(!cleaned.includes('内部推理'));
  assert.ok(!cleaned.includes('UpdateVariable'));
  assert.ok(!cleaned.includes('secret'));
  assert.ok(cleaned.includes('阿米娅 微笑着看向 "博士"！'));

  assert.equal(atlas.cleanDisplayCharName('阿米娅 (amiya (arknights))'), '阿米娅');
  assert.equal(atlas.cleanDisplayCharName('礼奈（蔚蓝档案）'), '礼奈（蔚蓝档案）');
});

test('core/taxonomy: 外貌特征位掩码提取、地区与年代推断、作品筛选排序', () => {
  const atlas = loadFreshAtlas();

  const femaleSilverBlue = atlas.extractCharTraits('角色性别：女性。外貌特征：silver-white hair, light blue eyes, long hair。');
  assert.equal(femaleSilverBlue & 3, 1); // 女性 = 1
  assert.ok((femaleSilverBlue & (1 << 5)) !== 0); // white/silver hair
  assert.ok((femaleSilverBlue & (1 << 14)) !== 0); // blue eyes

  // 防跨词误标：red_ribbon_in_black_hair 只应命中 black hair，不应命中 red hair
  const ribbonMask = atlas.extractCharTraits('角色性别：男。red_ribbon_in_black_hair, heterochromia');
  assert.equal(ribbonMask & 3, 2); // 男性 = 2
  assert.ok((ribbonMask & (1 << 2)) !== 0); // black hair
  assert.equal(ribbonMask & (1 << 8), 0); // 非 red hair
  assert.ok((ribbonMask & (1 << 24)) !== 0); // 异色瞳

  assert.equal(atlas.inferWorkRegion('genshin_impact', '二游', ''), 'cn');
  assert.equal(atlas.inferWorkRegion('blue_archive', '二游', ''), 'kr');
  assert.equal(atlas.inferWorkRegion('overwatch', '射击', ''), 'west');
  assert.equal(atlas.inferWorkRegion('touhou', '同人', ''), 'jp');
  assert.equal(atlas.getWorkEra(2024), '2020s');
  assert.equal(atlas.getWorkEra(1997), '1990s');
  assert.equal(atlas.getWorkEra(0), 'unknown');

  atlas.buildIndex({
    version: 'tax-test',
    volumes: ['原神', '蔚蓝档案', '东方Project'],
    workMeta: {
      genshin_impact: ['game', '二游', 2020, '原神'],
      blue_archive: ['game', '二游', 2021, '蔚蓝档案'],
      touhou: ['acg', '弹幕', 1996, '东方Project'],
    },
    records: [
      ['甘雨', ['甘雨'], ['原神'], '甘雨，角色的tag是ganyu，作品名是genshin_impact。', 0, 0, 'ganyu', 'genshin_impact'],
      ['白子', ['砂狼白子'], ['蔚蓝档案'], '白子，角色的tag是shiroko，作品名是blue_archive。', 0, 1, 'shiroko', 'blue_archive'],
      ['博丽灵梦', ['博丽灵梦'], ['东方'], '灵梦，角色的tag是hakurei_reimu，作品名是touhou。', 0, 2, 'hakurei_reimu', 'touhou'],
    ],
    outfits: [],
  });

  atlas.setCatFilter('game', 'all', 'year_desc');
  atlas.setRegionEraFilter('kr', '2020s');
  const krGames = atlas.getFilteredSortedWorks('');
  assert.equal(krGames.length, 1);
  assert.equal(krGames[0].wtag, 'blue_archive');
});

test('core/pack-merge & scanner: 标准世界书导入归一化、智能皮肤过滤与英文整词边界', () => {
  const atlas = loadFreshAtlas();

  // 1. 标准酒馆世界书 entries 格式归一化
  const wbParsed = {
    entries: {
      0: {
        comment: '【状态】动态绿灯中转',
        key: ['__同人图鉴_状态说明_勿启__'],
        content: '已禁用状态头应被跳过',
        disable: true,
      },
      1: {
        comment: '阿米娅',
        key: ['阿米娅', 'Amiya'],
        keysecondary: ['明日方舟'],
        content: '阿米娅，角色的tag是amiya_(arknights)，作品名是arknights。',
        caseSensitive: false,
        matchWholeWords: true,
      },
      2: {
        comment: '阿米娅（报童）',
        key: ['阿米娅'],
        keysecondary: ['明日方舟'],
        content: '阿米娅报童皮肤，角色的tag是amiya_(newsgirl)_(arknights)，作品名是arknights。',
        caseSensitive: false,
        matchWholeWords: true,
      },
      3: {
        comment: '安娜',
        key: ['Ana'],
        keysecondary: [],
        content: '安娜，角色的tag是ana_(overwatch)，作品名是overwatch。',
        caseSensitive: false,
        matchWholeWords: true,
      },
    },
  };

  const norm = atlas.normalizeImportedRecords(wbParsed, '测试世界书');
  assert.equal(norm.records.length, 3);
  atlas.buildIndex(norm);

  // 2. 英文整词匹配：banana 不得误触 Ana，独立单词 Ana 正常命中
  assert.equal(atlas.scanTextForMatches('She ate a banana today.').length, 0);
  const anaHits = atlas.scanTextForMatches('Ana deployed nano boost.');
  assert.deepEqual(anaHits.map((h) => h.name), ['安娜']);

  // 3. 智能防重复皮肤过滤：只提本体时自动压制冗余皮肤；显式提到「报童」时放行皮肤并置顶
  const baseOnlyHits = atlas.scanTextForMatches('明日方舟的阿米娅正在批阅文件');
  assert.deepEqual(baseOnlyHits.map((h) => h.name), ['阿米娅']);

  const explicitSkinHits = atlas.scanTextForMatches('明日方舟的阿米娅换上了报童装扮');
  assert.deepEqual(explicitSkinHits.map((h) => h.name), ['阿米娅（报童）', '阿米娅']);
});

test('worker/scan-worker: 独立 Worker 源码可独立启动，且扫描/检索结果与主线程 100% 一致', () => {
  const atlas = loadFreshAtlas();
  const worker = createStandaloneScanWorkerHarness();

  const pack = {
    version: 'worker-parity-v1',
    volumes: ['原神', '明日方舟'],
    workMeta: {
      genshin_impact: ['game', '二游', 2020, '原神'],
      arknights: ['game', '二游', 2019, '明日方舟'],
    },
    scopeAliases: {
      genshin_impact: {
        '神里绫华': ['白鹭公主', '绫华'],
      },
      arknights: {
        '阿米娅': ['兔兔社长'],
      },
    },
    records: [
      ['神里绫华', ['神里绫华'], ['原神', '冰元素'], '角色性别：女性。white hair, blue eyes。角色的tag是kamisato_ayaka，作品名是genshin_impact。', 0, 0, 'kamisato_ayaka', 'genshin_impact'],
      ['神里绫华（花时来信）', ['神里绫华'], ['原神', '洋装'], '角色性别：女性。white hair, blue eyes。角色的tag是kamisato_ayaka_(springbloom_missive)，作品名是genshin_impact。', 0, 0, 'kamisato_ayaka_(springbloom_missive)', 'genshin_impact'],
      ['阿米娅', ['阿米娅'], ['明日方舟', '兔耳'], '角色性别：女性。brown hair, blue eyes。角色的tag是amiya_(arknights)，作品名是arknights。', 0, 1, 'amiya_(arknights)', 'arknights'],
      ['钟离', ['钟离'], ['原神', '岩元素'], '角色性别：男性。black hair, yellow eyes。角色的tag是zhongli_(genshin_impact)，作品名是genshin_impact。', 0, 0, 'zhongli_(genshin_impact)', 'genshin_impact'],
    ],
    outfits: [],
  };
  atlas.buildIndex(pack);

  const recs = atlas.getRecords().map((r) => [r[0], r[1], r[2], r[4] || 0, r[5] || 0]);
  const wtags = ['genshin_impact', 'genshin_impact', 'arknights', 'genshin_impact'];
  const cids = recs.map((_, i) => {
    for (const [cid, idx] of atlas.getIdToIdx().entries()) {
      if (idx === i) return cid;
    }
    return '';
  });

  // 1. 初始化 Worker（缓冲零拷贝模式 initBuf）
  const buf = new TextEncoder().encode(JSON.stringify({
    recs,
    wtags,
    cids,
    volNames: pack.volumes,
    uniqueBase: ['神里绫华'],
  }));
  const initMsgs = worker.send({ type: 'initBuf', buf: buf.buffer });
  assert.equal(initMsgs.length, 1);
  assert.equal(initMsgs[0].type, 'ready');
  assert.equal(initMsgs[0].mode, '缓冲零拷贝');

  // 2. 对比主线程与 Worker 在 home_plus_all 模式下的扫描一致性
  atlas.setScopeWorks(['genshin_impact']);
  atlas.setScopeMode('home_plus_all');
  atlas.setScopeSingleTrigger(true);
  const scopeExtraEntries = Array.from(atlas.getScopeExtraMap(['genshin_impact']).entries());

  const sampleText = '白鹭公主在酒馆里偶遇了来自明日方舟的阿米娅，却没见到兔兔社长的同伴';
  const mainHits = atlas.scanTextForMatches(sampleText);
  const workerScanMsgs = worker.send({
    type: 'scan',
    id: 101,
    text: sampleText,
    scopeWorks: ['genshin_impact'],
    scopeWorkCns: ['原神'],
    scopeExtraEntries,
    scopeMode: 'home_plus_all',
    scopeSingleTrigger: true,
    blockedIds: [],
    smartSkinFilter: true,
  });

  assert.equal(workerScanMsgs.length, 1);
  assert.equal(workerScanMsgs[0].type, 'scanRes');
  assert.deepEqual(
    JSON.parse(JSON.stringify(workerScanMsgs[0].hits.map((h) => ({ name: h.name, matchedKeys: h.matchedKeys, viaScopeAlias: h.viaScopeAlias })))),
    mainHits.map((h) => ({ name: h.name, matchedKeys: h.matchedKeys, viaScopeAlias: h.viaScopeAlias }))
  );

  // 3. 验证 Worker 外貌位掩码同步与检索过滤（syncTraits + search）
  const traitsArr = Int32Array.from(pack.records.map((r) => atlas.extractCharTraits(r[3])));
  worker.send({ type: 'syncTraits', traitsBuf: traitsArr.buffer });

  // 搜「神里」+ 女性(1) -> 命中 0, 1；搜「钟离」+ 女性(1) -> 0 条；搜「钟离」+ 男性(2) -> 命中 3
  const femaleAyaka = JSON.parse(JSON.stringify(worker.send({ type: 'search', id: 201, q: '神里', limit: 20, gNeed: 1, hNeed: 0, eNeed: 0 })[0]));
  assert.deepEqual(femaleAyaka.indices, [0, 1]);

  const wrongGenderZhongli = JSON.parse(JSON.stringify(worker.send({ type: 'search', id: 202, q: '钟离', limit: 20, gNeed: 1, hNeed: 0, eNeed: 0 })[0]));
  assert.deepEqual(wrongGenderZhongli.indices, []);

  const maleZhongli = JSON.parse(JSON.stringify(worker.send({ type: 'search', id: 203, q: '钟离', limit: 20, gNeed: 2, hNeed: 1 << 2, eNeed: 0 })[0]));
  assert.deepEqual(maleZhongli.indices, [3]);
});
