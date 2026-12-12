import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

// 提供最小浏览器环境桩，确保模块在 Node 下可纯净加载与测试
function setupDomStubs(idbImpl = null) {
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
  if (idbImpl) globalThis.indexedDB = idbImpl;
  globalThis.createOrReplaceWorldbook = async () => {};
  globalThis.getWorldbook = async () => [];
}

// 轻量内存 IndexedDB 模拟器（覆盖 openDB / transaction / get / put / delete / clear / getAllKeys）
function createMemoryIndexedDB() {
  const dbs = new Map();
  function fireAsync(fn) {
    queueMicrotask(fn);
  }
  return {
    _dbs: dbs,
    open(name) {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
      fireAsync(() => {
        let stores = dbs.get(name);
        const isNew = !stores;
        if (!stores) {
          stores = new Map();
          dbs.set(name, stores);
        }
        const db = {
          objectStoreNames: { contains: (s) => stores.has(s) },
          createObjectStore(s) {
            if (!stores.has(s)) stores.set(s, new Map());
          },
          close() {},
          transaction(names) {
            const tx = { oncomplete: null, onerror: null, error: null };
            let pending = 0;
            let scheduledComplete = false;
            const maybeComplete = () => {
              if (pending === 0 && !scheduledComplete) {
                scheduledComplete = true;
                fireAsync(() => { if (tx.oncomplete) tx.oncomplete(); });
              }
            };
            const wrapOp = (exec) => {
              pending++;
              const opReq = { result: undefined, error: null, onsuccess: null, onerror: null };
              fireAsync(() => {
                try {
                  opReq.result = exec();
                  if (opReq.onsuccess) opReq.onsuccess({ target: opReq });
                } catch (e) {
                  opReq.error = e;
                  tx.error = e;
                  if (opReq.onerror) opReq.onerror({ target: opReq });
                  if (tx.onerror) tx.onerror({ target: tx });
                } finally {
                  pending--;
                  maybeComplete();
                }
              });
              return opReq;
            };
            tx.objectStore = (storeName) => {
              const map = stores.get(storeName);
              return {
                get: (k) => wrapOp(() => (map.has(k) ? map.get(k) : undefined)),
                put: (v, k) => wrapOp(() => { map.set(k, v); return k; }),
                delete: (k) => wrapOp(() => { map.delete(k); }),
                clear: () => wrapOp(() => { map.clear(); }),
                getAllKeys: () => wrapOp(() => Array.from(map.keys())),
                count: (k) => wrapOp(() => (k === undefined ? map.size : (map.has(k) ? 1 : 0))),
              };
            };
            fireAsync(maybeComplete);
            return tx;
          },
        };
        req.result = db;
        if (isNew && req.onupgradeneeded) req.onupgradeneeded({ target: req });
        if (req.onsuccess) req.onsuccess({ target: req });
      });
      return req;
    },
  };
}

function loadFreshAtlas(idbImpl = null) {
  setupDomStubs(idbImpl);
  const modPath = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[modPath];
  return require(modPath);
}

// 纯 JS 解析 ZIP 条目（支持 Store 与 Deflate）
function readZipEntry(zipPath, targetName) {
  const buf = fs.readFileSync(zipPath);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  assert.ok(eocd >= 0, 'ZIP EOCD 未找到');
  const cdCount = buf.readUInt16LE(eocd + 10);
  let ptr = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < cdCount; i++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) break;
    const compMethod = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commLen = buf.readUInt16LE(ptr + 32);
    const lfhOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.toString('utf8', ptr + 46, ptr + 46 + nameLen);
    ptr += 46 + nameLen + extraLen + commLen;
    if (name === targetName) {
      const lNameLen = buf.readUInt16LE(lfhOffset + 26);
      const lExtraLen = buf.readUInt16LE(lfhOffset + 28);
      const dataStart = lfhOffset + 30 + lNameLen + lExtraLen;
      const slice = buf.subarray(dataStart, dataStart + compSize);
      if (compMethod === 0) return Buffer.from(slice);
      if (compMethod === 8) return zlib.inflateRawSync(slice);
      throw new Error(`不支持的压缩方式: ${compMethod}`);
    }
  }
  return null;
}

test('1. 顶层 RE_SKIN_PAREN_GLOBAL 存在且 buildIndex 正确透传 scopeAliases', () => {
  const atlas = loadFreshAtlas();
  assert.ok(atlas.RE_SKIN_PAREN_GLOBAL instanceof RegExp);
  assert.ok(atlas.RE_SKIN_PAREN_GLOBAL.test('泳装'));

  atlas.buildIndex({
    version: '2026.12.08-v5.35.0',
    volumes: ['原神'],
    workMeta: { genshin_impact: ['game', '二游', 2020, '原神'] },
    scopeAliases: {
      genshin_impact: {
        '神里绫华': ['绫华', '白鹭公主'],
      },
    },
    scopeAliasesMeta: { version: '2026.12.08-v5.35.0', works: 1, chars: 1, aliases: 2 },
    records: [
      ['神里绫华', ['神里绫华'], ['原神', '白发'], '神里绫华，角色的tag是kamisato_ayaka，作品名是genshin_impact。', 0, 0, 'kamisato_ayaka', 'genshin_impact'],
    ],
    outfits: [],
  });

  const pm = atlas.getPackMeta();
  assert.deepEqual(pm.scopeAliases.genshin_impact['神里绫华'], ['绫华', '白鹭公主']);
  assert.equal(pm.scopeAliasesMeta.aliases, 2);

  atlas.setScopeWorks(['genshin_impact']);
  atlas.setScopeMode('only');
  atlas.setScopeSingleTrigger(true);
  const hits = atlas.scanTextForMatches('今天在稻妻见到了白鹭公主');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].name, '神里绫华');
  assert.equal(hits[0].viaScopeAlias, true);
  assert.ok(hits[0].matchedKeys.includes('白鹭公主'));
});

test('2. 边界漏洞防护：原型链属性名、畸形类型、单字过滤、跨来源退让', () => {
  const atlas = loadFreshAtlas();
  atlas.buildIndex({
    version: 'test-edge',
    volumes: ['测试作品'],
    workMeta: { test_work: ['acg', '测试', 2025, '测试作品'] },
    scopeAliases: {
      test_work: {
        'toString': ['合法别名'],
        'constructor': '畸形字符串不能拆成单字',
        '爱丽丝·测试': ['单', 123, null, '  有效简称  '],
        '角色乙': ['爱丽丝'], // 精编认领了「爱丽丝」，角色「爱丽丝·测试」的自动派生必须退让！
      },
    },
    records: [
      ['toString', ['toString'], ['测试作品'], 'toString，角色的tag是ts，作品名是test_work。', 0, 0, 'ts', 'test_work'],
      ['constructor', ['constructor'], ['测试作品'], 'constructor，角色的tag是cs，作品名是test_work。', 0, 0, 'cs', 'test_work'],
      ['爱丽丝·测试', ['爱丽丝·测试'], ['测试作品'], '爱丽丝·测试，角色的tag是alice_t，作品名是test_work。', 0, 0, 'alice_t', 'test_work'],
      ['角色乙', ['角色乙'], ['测试作品'], '角色乙，角色的tag是char_b，作品名是test_work。', 0, 0, 'char_b', 'test_work'],
      ['valueOf', ['valueOf'], ['测试作品'], 'valueOf，角色的tag是vo，作品名是test_work。', 0, 0, 'vo', 'test_work'],
    ],
    outfits: [],
  });

  atlas.setScopeWorks(['test_work']);
  const extra = atlas.getScopeExtraMap(['test_work']);

  // 原型链名 valueOf 未在 scopeAliases 定义，不应报错或读取 Object.prototype.valueOf
  assert.equal(extra.get(4), undefined);
  // 畸形字符串不应被当作可迭代拆成单字
  assert.equal(extra.get(1), undefined);
  // 单字/数字/null 必须被过滤，仅保留合法 length>=2 字符串
  assert.deepEqual(extra.get(2), ['有效简称']);
  // 跨来源退让：「爱丽丝」归精编的「角色乙」，不归自动派生的「爱丽丝·测试」
  assert.deepEqual(extra.get(3), ['爱丽丝']);
});

test('3. only vs home_plus_all 与严格 AND 开关 + C 档皮肤隔离 + 抽屉展示', () => {
  const atlas = loadFreshAtlas();
  atlas.buildIndex({
    version: 'test-modes',
    volumes: ['主场作', '客场作'],
    workMeta: {
      home_work: ['game', '二游', 2024, '主场作'],
      away_work: ['game', '二游', 2024, '客场作'],
    },
    scopeAliases: {
      home_work: { '主角甲': ['甲酱'] },
      away_work: { '客串乙': ['乙酱'] },
    },
    records: [
      ['主角甲', ['阿甲'], ['主场作'], '主角甲，角色的tag是h1，作品名是home_work。', 0, 0, 'h1', 'home_work'],
      ['主角甲（泳装）', ['阿甲'], ['主场作', '泳装'], '主角甲（泳装），角色的tag是h1_swim，作品名是home_work。', 0, 0, 'h1_swim', 'home_work'],
      ['客串乙', ['阿乙'], ['客场作'], '客串乙，角色的tag是a1，作品名是away_work。', 0, 1, 'a1', 'away_work'],
    ],
    outfits: [],
  });

  // only 模式：主场简称直触，客场屏蔽，C 档皮肤不享单触发/限定简称
  atlas.setScopeWorks(['home_work']);
  atlas.setScopeMode('only');
  atlas.setScopeSingleTrigger(true);
  const onlyHits = atlas.scanTextForMatches('甲酱遇见了客场作的阿乙与乙酱');
  assert.deepEqual(onlyHits.map((h) => h.name), ['主角甲']);
  assert.deepEqual(atlas.describeCharTriggerInfo(0).scopeExtraKeys, ['甲酱']);
  assert.deepEqual(atlas.describeCharTriggerInfo(1).scopeExtraKeys, []);

  // home_plus_all 模式：主场享限定简称；客场仅按严格 AND 触发且绝不享限定简称
  atlas.setScopeMode('home_plus_all');
  const homeAliasOnlyAway = atlas.scanTextForMatches('甲酱提到了乙酱');
  assert.deepEqual(homeAliasOnlyAway.map((h) => h.name), ['主角甲']);
  const homePlusStrictAway = atlas.scanTextForMatches('甲酱提到了客场作的阿乙');
  assert.deepEqual(homePlusStrictAway.map((h) => h.name), ['主角甲', '客串乙']);

  // 关闭单名直触（🔒 严格AND）：主场也恢复严格 AND 且不享限定简称
  atlas.setScopeSingleTrigger(false);
  assert.equal(atlas.scanTextForMatches('甲酱和阿甲').length, 0);
  assert.equal(atlas.describeCharTriggerInfo(0).scopeExtraKeys.length, 0);

  // 退出作用域后抽屉自动隐藏 scopeExtraKeys
  atlas.setScopeSingleTrigger(true);
  atlas.setScopeWorks([]);
  assert.equal(atlas.describeCharTriggerInfo(0).scopeExtraKeys.length, 0);
});

test('4. 合并/去重/快照全程保留 scopeAliases 与 scopeAliasesMeta', () => {
  const atlas = loadFreshAtlas();
  atlas.buildIndex({
    version: 'v1',
    volumes: ['作A'],
    scopeAliases: { w1: { '角色一': ['小一'] } },
    scopeAliasesMeta: { version: 'v1', works: 1, chars: 1, aliases: 1 },
    records: [['角色一', ['角色一'], ['作A'], '角色一，角色的tag是c1，作品名是w1。', 0, 0, 'c1', 'w1']],
    outfits: [],
  });

  const snap = atlas.getCurrentPackSnapshot();
  assert.deepEqual(snap.scopeAliases.w1['角色一'], ['小一']);

  const dedup = atlas.deduplicateCurrentRecords();
  assert.deepEqual(dedup.cleanPack.scopeAliases.w1['角色一'], ['小一']);

  const inc = atlas.normalizeImportedRecords({
    volumes: ['作B'],
    scopeAliases: { w2: { '角色二': ['小二'] } },
    scopeAliasesMeta: { version: 'v2', works: 2, chars: 2, aliases: 2 },
    records: [['角色二', ['角色二'], ['作B'], '角色二，角色的tag是c2，作品名是w2。', 0, 0]],
  });
  const merged = atlas.mergePackRecords(inc, false);
  assert.deepEqual(merged.mergedPack.scopeAliases.w1['角色一'], ['小一']);
  assert.deepEqual(merged.mergedPack.scopeAliases.w2['角色二'], ['小二']);
  assert.equal(merged.mergedPack.scopeAliasesMeta.version, 'v2');
});

test('5. sharded-v1 云端下载全链路 + v4.3.4 旧缓存无 scopeAliases 自动仅补拉 meta.json.gz 自愈', async () => {
  const memIdb = createMemoryIndexedDB();
  const atlas = loadFreshAtlas(memIdb);

  const metaObj = {
    volumes: ['测试作'],
    workMeta: { w_cloud: ['game', '二游', 2025, '测试作'] },
    workTaxonomy: {},
    variantNotes: {},
    outfitTaxonomy: null,
    scopeAliases: { w_cloud: { '测试女主': ['女主酱'] } },
    scopeAliasesMeta: { version: '2026.12.08-v5.35.0', works: 1, chars: 1, aliases: 1 },
  };
  const charShardObj = {
    records: [
      ['测试女主', ['测试女主'], ['测试作'], '测试女主，角色的tag是heroine，作品名是w_cloud。', 0, 0],
    ],
  };

  const metaBytes = zlib.gzipSync(Buffer.from(JSON.stringify(metaObj), 'utf8'));
  const charBytes = zlib.gzipSync(Buffer.from(JSON.stringify(charShardObj), 'utf8'));
  const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

  const manifestObj = {
    format: 'sharded-v1',
    version: '2026.12.08-v5.35.0',
    updatedAt: '2026-12-08',
    count: 1,
    outfitsCount: 0,
    meta: { file: 'shards/meta.json.gz', bytes: metaBytes.length, sha256: sha(metaBytes) },
    charShards: [{ id: 'chars_00', file: 'shards/chars_00.json.gz', start: 0, count: 1, bytes: charBytes.length, sha256: sha(charBytes) }],
    outfitShards: [],
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifestObj), 'utf8');

  const fetchLog = [];
  globalThis.fetch = async (url) => {
    const clean = String(url).split('?')[0];
    fetchLog.push(clean);
    let body = null;
    if (clean.endsWith('/manifest.json')) body = manifestBytes;
    else if (clean.endsWith('/shards/meta.json.gz')) body = metaBytes;
    else if (clean.endsWith('/shards/chars_00.json.gz')) body = charBytes;
    if (!body) return { ok: false, status: 404 };
    return {
      ok: true,
      status: 200,
      headers: { get: () => String(body.length) },
      arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength),
    };
  };

  // (A) 首次下载：应完整落库 scopeAliases 并在扫描中生效
  const res1 = await atlas.downloadCloudPack('https://example.test/atlas/manifest.json', () => {});
  assert.equal(res1.__diffStats.downloaded, 2);
  assert.deepEqual(atlas.getPackMeta().scopeAliases.w_cloud['测试女主'], ['女主酱']);

  atlas.setScopeWorks(['w_cloud']);
  atlas.setScopeMode('only');
  atlas.setScopeSingleTrigger(true);
  const hits1 = atlas.scanTextForMatches('今天遇见了女主酱');
  assert.equal(hits1.length, 1);
  assert.equal(hits1[0].viaScopeAlias, true);

  // (B) 再次检查更新：0 分片下载直接秒跳
  const res2 = await atlas.downloadCloudPack('https://example.test/atlas/manifest.json', () => {});
  assert.equal(res2.__diffStats.downloaded, 0);

  // (C) 模拟 v4.3.4 遗留的 IndexedDB meta_pack（metaSha256 相同但缺少 scopeAliases 字段）
  const packsStore = memIdb._dbs.get('ST_Fanwork_Greenlight_DB').get('packs');
  const legacyMeta = JSON.parse(packsStore.get('meta_pack'));
  delete legacyMeta.scopeAliases;
  delete legacyMeta.scopeAliasesMeta;
  packsStore.set('meta_pack', JSON.stringify(legacyMeta));

  fetchLog.length = 0;
  const res3 = await atlas.downloadCloudPack('https://example.test/atlas/manifest.json', () => {});
  // 必须仅补拉 1 片（meta.json.gz），跳过角色分片！
  assert.equal(res3.__diffStats.downloaded, 1);
  assert.equal(res3.__diffStats.skipped, 1);
  assert.ok(fetchLog.some((u) => u.endsWith('/shards/meta.json.gz')));
  assert.ok(!fetchLog.some((u) => u.endsWith('/shards/chars_00.json.gz')));
  assert.deepEqual(atlas.getPackMeta().scopeAliases.w_cloud['测试女主'], ['女主酱']);
});

test('6. 真实 v5.35.0 云端更新包契约校验与 scopeAliases 实测', (t) => {
  const zipPath = process.env.FANWORK_TEST_ZIP || '';
  if (!zipPath || !fs.existsSync(zipPath)) {
    t.skip('未通过环境变量 FANWORK_TEST_ZIP 指定本地更新包，跳过真包测试');
    return;
  }

  const manifestRaw = readZipEntry(zipPath, 'manifest.json');
  assert.ok(manifestRaw, 'ZIP 缺少 manifest.json');
  const manifest = JSON.parse(manifestRaw.toString('utf8'));
  assert.equal(manifest.format, 'sharded-v1');
  assert.equal(manifest.version, '2026.12.08-v5.35.0');
  assert.equal(manifest.count, 190095);
  assert.equal(manifest.outfitsCount, 78975);

  const metaGz = readZipEntry(zipPath, 'shards/meta.json.gz');
  assert.ok(metaGz, 'ZIP 缺少 shards/meta.json.gz');
  const actualSha = crypto.createHash('sha256').update(metaGz).digest('hex');
  assert.equal(actualSha, manifest.meta.sha256);
  // 保留原始离线包指纹，同时识别数据仓库 302785e799fa47e11c053ab50205c0d7332ccb3a 的同版本发布分片。
  const publishedMeta = 'ba313c30757af1a91c6411c6837d05c99dfce98f0fbbaaa09e458eaaf12a7dd7';
  assert.ok(actualSha === publishedMeta || actualSha.startsWith('d5f137347b2b62d3'));

  const meta = JSON.parse(zlib.gunzipSync(metaGz).toString('utf8'));
  assert.equal(meta.scopeAliasesMeta.works, 73);
  assert.equal(meta.scopeAliasesMeta.chars, 2293);
  assert.equal(meta.scopeAliasesMeta.aliases, 3344);

  // 抽样真实作品与角色注入脚本，验证真实 scopeAliases 直接命中
  const sampleWtag = Object.keys(meta.scopeAliases)[0];
  const sampleChar = Object.keys(meta.scopeAliases[sampleWtag])[0];
  const sampleAlias = meta.scopeAliases[sampleWtag][sampleChar][0];
  assert.ok(sampleWtag && sampleChar && sampleAlias && sampleAlias.length >= 2);

  const atlas = loadFreshAtlas();
  atlas.buildIndex({
    version: manifest.version,
    volumes: meta.volumes || [],
    workMeta: meta.workMeta || {},
    scopeAliases: meta.scopeAliases,
    scopeAliasesMeta: meta.scopeAliasesMeta,
    records: [
      [sampleChar, [sampleChar], ['占位辅助词'], `${sampleChar}，角色的tag是sample_tag，作品名是${sampleWtag}。`, 0, 0, 'sample_tag', sampleWtag],
    ],
    outfits: [],
  });

  atlas.setScopeWorks([sampleWtag]);
  atlas.setScopeMode('only');
  atlas.setScopeSingleTrigger(true);
  const hits = atlas.scanTextForMatches(`在剧情里${sampleAlias}登场了`);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].name, sampleChar);
  assert.equal(hits[0].viaScopeAlias, true);
  assert.ok(hits[0].matchedKeys.includes(sampleAlias));
});
