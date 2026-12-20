import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function loadAtlasFresh() {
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
      classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
    }),
    addEventListener: () => {},
    querySelector: () => null,
  };
  const abs = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[abs];
  return require(abs);
}

test('v5.8.1 tagZhEvaluateDictStatus: 覆盖未下载/部分/旧结构/老缓存/已最新/有更新/本地导入/本地较新/断网降级', () => {
  const atlas = loadAtlasFresh();
  const sampleDict = { d: { '1girl': '1个女孩' }, a: { 'smile': '微笑' }, updatedAt: Date.now() };
  const sampleBankV2 = {
    schema: 2,
    categories: ['人物'],
    tags: [['1girl', '1个女孩', 0, 1000, 0, 'c']],
  };
  const sampleBankV1 = {
    schema: 1,
    categories: ['人物'],
    tags: [['1girl', '1个女孩', 0, 1000]],
  };
  const remoteMeta = atlas.tagZhNormalizeRemoteMeta({
    schema: 1,
    updatedAt: '2026-12-10',
    codexRelease: 'r2-abc123',
    totalTranslated: 2,
    gzipBytes: 2283963,
    curatedTagBank: { schema: 2, count: 1, gzipBytes: 194065 },
  });
  const sourceKey = 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main';

  // 1. 未下载 & 部分可用 & 旧结构
  assert.equal(atlas.tagZhEvaluateDictStatus({}).label, '未下载');
  assert.equal(atlas.tagZhEvaluateDictStatus({ localDict: sampleDict }).label, '部分可用');
  assert.equal(atlas.tagZhEvaluateDictStatus({ localDict: sampleDict, localBank: sampleBankV1, remoteMeta }).label, '可升级');

  // 2. 老缓存无凭证但数量一致 → 本地可用（提示首次同步后即可准确检测）
  const legacyRes = atlas.tagZhEvaluateDictStatus({
    localDict: sampleDict,
    localBank: sampleBankV2,
    syncMeta: null,
    remoteMeta,
    sourceKey,
  });
  assert.equal(legacyRes.status, 'unverified_local');
  assert.equal(legacyRes.label, '本地可用');
  assert.ok(legacyRes.note.includes('同步一次'));

  // 3. 老缓存无凭证但远端数量更新 → 有更新
  const remoteBigger = atlas.tagZhNormalizeRemoteMeta({
    schema: 1,
    updatedAt: '2026-12-12',
    codexRelease: 'r3-new',
    totalTranslated: 5,
    gzipBytes: 2300000,
    curatedTagBank: { schema: 2, count: 1, gzipBytes: 194065 },
  });
  assert.equal(atlas.tagZhEvaluateDictStatus({
    localDict: sampleDict,
    localBank: sampleBankV2,
    syncMeta: null,
    remoteMeta: remoteBigger,
    sourceKey,
  }).label, '有更新');

  // 4. 有可信云端同步凭证且指纹一致 → 已最新
  const trustedMeta = {
    schema: 1,
    source: 'cloud',
    sourceKey,
    publishedAt: '2026-12-10',
    codexRelease: 'r2-abc123',
    fingerprint: remoteMeta.fingerprint,
  };
  const latestRes = atlas.tagZhEvaluateDictStatus({
    localDict: sampleDict,
    localBank: sampleBankV2,
    syncMeta: trustedMeta,
    remoteMeta,
    sourceKey,
  });
  assert.equal(latestRes.status, 'latest');
  assert.equal(latestRes.label, '已最新');
  assert.equal(latestRes.note, '');

  // 5. 同日同数量但压缩字节/法典版本变化 → 有更新
  const sameCountUpdated = atlas.tagZhNormalizeRemoteMeta({
    schema: 1,
    updatedAt: '2026-12-10',
    codexRelease: 'r2-changed',
    totalTranslated: 2,
    gzipBytes: 2283999,
    curatedTagBank: { schema: 2, count: 1, gzipBytes: 194065 },
  });
  assert.equal(atlas.tagZhEvaluateDictStatus({
    localDict: sampleDict,
    localBank: sampleBankV2,
    syncMeta: trustedMeta,
    remoteMeta: sameCountUpdated,
    sourceKey,
  }).label, '有更新');

  // 6. 镜像落后（远端日期早于本地可信发布日）→ 本地较新
  const staleMirror = atlas.tagZhNormalizeRemoteMeta({
    schema: 1,
    updatedAt: '2026-12-09',
    codexRelease: 'r1-old',
    totalTranslated: 2,
    gzipBytes: 2283000,
    curatedTagBank: { schema: 2, count: 1, gzipBytes: 194000 },
  });
  assert.equal(atlas.tagZhEvaluateDictStatus({
    localDict: sampleDict,
    localBank: sampleBankV2,
    syncMeta: trustedMeta,
    remoteMeta: staleMirror,
    sourceKey,
  }).label, '本地较新');

  // 7. 手动导入 → 本地导入；远端检查失败 → 本地可用
  assert.equal(atlas.tagZhEvaluateDictStatus({
    localDict: sampleDict,
    localBank: sampleBankV2,
    syncMeta: { schema: 1, source: 'manual' },
    remoteMeta,
    sourceKey,
  }).label, '本地导入');
  assert.equal(atlas.tagZhEvaluateDictStatus({
    localDict: sampleDict,
    localBank: sampleBankV2,
    syncMeta: trustedMeta,
    remoteMeta: null,
    remoteError: 'network timeout',
    sourceKey,
  }).label, '本地可用');
});

test('v5.8.1 moyutaiCanGenerate: 切页保护/陈旧触摸手势/遮罩阻塞/空提示词四重拦截与放行', () => {
  const atlas = loadAtlasFresh();

  // 1. 切页 600ms 保护期内拦截
  const rCooldown = atlas.moyutaiCanGenerate({
    inMoyutai: true,
    modalVisible: true,
    hasBlockingOverlay: false,
    generating: false,
    now: 1000,
    guardUntil: 1500,
    hasPromptContent: true,
  });
  assert.equal(rCooldown.ok, false);
  assert.equal(rCooldown.reason, 'guard_cooldown');

  // 2. 保护期内按下、保护期结束后抬起的触摸手势拦截
  const rStaleTouch = atlas.moyutaiCanGenerate({
    inMoyutai: true,
    modalVisible: true,
    hasBlockingOverlay: false,
    generating: false,
    now: 1600,
    guardUntil: 1500,
    pointerType: 'touch',
    pointerDownAt: 1400,
    hasPromptContent: true,
  });
  assert.equal(rStaleTouch.ok, false);
  assert.equal(rStaleTouch.reason, 'stale_touch_gesture');

  // 3. 保护期结束后在按钮上发起的新触摸手势放行
  const rFreshTouch = atlas.moyutaiCanGenerate({
    inMoyutai: true,
    modalVisible: true,
    hasBlockingOverlay: false,
    generating: false,
    now: 1700,
    guardUntil: 1500,
    pointerType: 'touch',
    pointerDownAt: 1550,
    hasPromptContent: true,
  });
  assert.equal(rFreshTouch.ok, true);

  // 4. 抽屉/精修遮罩打开时拦截
  const rOverlay = atlas.moyutaiCanGenerate({
    inMoyutai: true,
    modalVisible: true,
    hasBlockingOverlay: true,
    generating: false,
    now: 2000,
    guardUntil: 0,
    hasPromptContent: true,
  });
  assert.equal(rOverlay.ok, false);
  assert.equal(rOverlay.reason, 'overlay_open');

  // 5. 空提示词拦截并给明确提示
  const rEmpty = atlas.moyutaiCanGenerate({
    inMoyutai: true,
    modalVisible: true,
    hasBlockingOverlay: false,
    generating: false,
    now: 2000,
    guardUntil: 0,
    hasPromptContent: false,
  });
  assert.equal(rEmpty.ok, false);
  assert.equal(rEmpty.reason, 'empty_prompt');
  assert.ok(rEmpty.message.includes('提示词'));
});

test('v5.8.1 结构与样式静态门禁: 浮层宿主位于 .fg-mobile-dock 之后同级 + 安全区变量与顶栏标题保护完好', () => {
  const moyutaiSrc = ['moyutai.js', 'moyutai-catalog.js', 'moyutai-lightbox.js'].map((f) => fs.readFileSync(path.join(ROOT, 'src', 'eggs', f), 'utf8')).join('\n');
  const shellIdx = moyutaiSrc.indexOf('class="fg-nai-shell');
  const dockIdx = moyutaiSrc.indexOf('class="fg-mobile-dock');
  const hostIdx = moyutaiSrc.indexOf('class="fg-moyu-overlay-host');
  assert.ok(shellIdx > 0 && dockIdx > shellIdx && hostIdx > dockIdx,
    'fg-moyu-overlay-host 必须位于 fg-mobile-dock 之后且同级挂载在 .fg-nai 下，确保遮罩彻底盖住底栏');

  const interfaceCss = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'interface.css'), 'utf8');
  assert.ok(interfaceCss.includes('--fg-safe-top') && interfaceCss.includes('--fg-safe-bottom'),
    'interface.css 必须统一定义 --fg-safe-top 与 --fg-safe-bottom');

  const appearanceCss = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'appearance.css'), 'utf8');
  assert.match(appearanceCss, /@media\(max-width:899px\)[\s\S]*?#fg_power_quick\s*\{font-size:0;/,
    '手机顶栏仅显示状态点，保住「同人图鉴」四字完整不截断');
  assert.match(appearanceCss, /@media\(max-width:389px\)\s*\{\s*#__MODAL_ID__ \.fg-sign\s*\{display:none/);
});

test('v5.8.2 compareAtlasVersion: 准确识别主图鉴新版/同版，绝不将落后 CDN 缓存旧版误报为有更新', () => {
  const atlas = loadAtlasFresh();
  assert.equal(atlas.compareAtlasVersion('2026.12.12-v5.40.0', '2026.12.10-v5.37.0'), 1);
  assert.equal(atlas.compareAtlasVersion('2026.12.12-v5.40.0', '2026.12.12-v5.40.0'), 0);
  // 典型场景：本机已是 v5.40.0，但 jsDelivr 缓存仍停留在 v5.37.0 -> 必须返回 -1（绝不误报有更新！）
  assert.equal(atlas.compareAtlasVersion('2026.12.10-v5.37.0', '2026.12.12-v5.40.0'), -1);
  assert.equal(atlas.compareAtlasVersion('2026.12.12-v5.40.0', ''), 1);

  const modalSrc = ['modal-mount.js', 'diy-editor.js'].map((f) => fs.readFileSync(path.join(ROOT, 'src', 'ui', f), 'utf8')).join('\n');
  assert.ok(modalSrc.includes('fetchFreshCloudManifest') && modalSrc.includes('compareAtlasVersion'),
    '主图鉴资源检查必须优先走新鲜源并通过 compareAtlasVersion 做有序比较');
});
