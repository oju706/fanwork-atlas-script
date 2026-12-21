import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const file = (name) => new URL('../' + name, import.meta.url);
const read = (name) => readFileSync(file(name), 'utf8');
const pkg = JSON.parse(read('package.json'));
const manifest = JSON.parse(read('manifest.json'));
const ctrlKey = '__ST_FANWORK_GREENLIGHT_CTRL__';
const lockKey = '__FANWORK_ATLAS_LOCK__';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

function loadNativeExtensionHelpers({ fetchImpl } = {}) {
  const src = read('src/entry/native-extension.js');
  const ctx = vm.createContext({
    SCRIPT_ID: 'st_fanwork_greenlight_v1',
    SCRIPT_VERSION: pkg.version,
    __INJECTED_EXTENSION_URL__: 'http://127.0.0.1:8000/scripts/extensions/third-party/fanwork-atlas-script/dist/st-extension.js',
    topWin: {},
    topDoc: { getElementById: () => null },
    cfg: { floatMode: 'edge' },
    isDestroyed: false,
    RELEASE_HANDOFF: 'st_fanwork_greenlight_v1_reload',
    newerScriptVersion: (a, b) => {
      const pa = String(a).split('.').map(Number);
      const pb = String(b).split('.').map(Number);
      for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i];
      return false;
    },
    fetch: fetchImpl || globalThis.fetch,
    AbortController,
    setTimeout,
    clearTimeout,
  });
  vm.runInContext(src, ctx);
  return ctx;
}

function makeNativeBrowser(t, { fetchImpl, confirmImpl = () => true } = {}) {
  const { doc, makeEl, localMap } = setupTestDom();
  const ready = [];
  const reloads = [];
  const sessionMap = new Map();
  for (const id of ['extensionsMenu', 'extensions_settings2']) {
    const node = makeEl();
    node.id = id;
    doc.body.appendChild(node);
  }
  const parser = {
    registrations: 0, commands: {},
    addCommandObject(command) { this.registrations++; this.commands[command.name] = command; },
  };
  const subscriptions = new Map();
  const ctx = {
    event_types: { APP_READY: 'ready', MESSAGE_RECEIVED: 'receive', CHAT_CHANGED: 'chat' },
    eventSource: {
      on(name, callback) { subscriptions.set(name, callback); },
      off(name, callback) { if (subscriptions.get(name) === callback) subscriptions.delete(name); },
      emit(name, ...args) { return subscriptions.get(name)?.(...args); },
    },
    getRequestHeaders: () => ({ 'X-CSRF-Token': 'test-csrf-token' }),
    SlashCommandParser: parser,
    SlashCommand: { fromProps: (props) => props },
  };
  const origFetch = globalThis.fetch;
  const origConfirm = globalThis.confirm;
  const origLocation = globalThis.location;
  const origSessionStorage = globalThis.sessionStorage;
  globalThis.fetch = fetchImpl;
  globalThis.confirm = confirmImpl;
  globalThis.location = { reload: () => reloads.push(Date.now()) };
  globalThis.sessionStorage = {
    getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null),
    setItem: (k, v) => sessionMap.set(k, String(v)),
    removeItem: (k) => sessionMap.delete(k),
  };
  Object.assign(globalThis, {
    SillyTavern: { getContext: () => ctx },
    $: (cb) => ready.push(cb),
    toastr: { warning() {}, info() {}, success() {}, error() {} },
  });
  t.after(() => {
    globalThis[ctrlKey]?.destroy();
    for (const key of [ctrlKey, lockKey, 'SillyTavern', 'toastr', '$', 'TavernHelper']) delete globalThis[key];
    globalThis.fetch = origFetch;
    globalThis.confirm = origConfirm;
    globalThis.location = origLocation;
    globalThis.sessionStorage = origSessionStorage;
  });
  return { doc, localMap, sessionMap, ctx, ready, reloads };
}

function makeMockJsonResponse(status, body) {
  const text = body == null ? '' : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() { return text; },
    async json() { return body; },
  };
}

const flushAsync = () => new Promise((resolve) => setTimeout(resolve, 20));

test('原生扩展目录提取、discover 精确判域零 404 盲猜、旧版回退与回退分支选择', async () => {
  const calls = [];
  let discoverResp = null;
  const atlas = loadNativeExtensionHelpers({
    fetchImpl: async (url, init) => {
      if (url === '/api/extensions/discover') {
        calls.push({ url, method: init.method });
        return discoverResp || makeMockJsonResponse(404, {});
      }
      const body = JSON.parse(init.body);
      calls.push({ url, body });
      if (!body.global) return makeMockJsonResponse(404, { error: 'Not found' });
      return makeMockJsonResponse(200, {
        currentBranchName: 'main',
        currentCommitHash: 'abcdef1234567890',
        isUpToDate: true,
        remoteUrl: 'https://github.com/oju706/fanwork-atlas-script',
      });
    },
  });
  assert.equal(
    atlas.parseNativeExtensionFolder('http://127.0.0.1:8000/scripts/extensions/third-party/fanwork-atlas-script/dist/st-extension.js'),
    'fanwork-atlas-script',
  );
  assert.equal(
    atlas.parseNativeExtensionFolder('https://st.local/scripts/extensions/third-party/custom_atlas_dir/dist/st-extension.js?v=1'),
    'custom_atlas_dir',
  );
  assert.equal(
    atlas.parseNativeExtensionFolder('file:///E:/Antigravity/projects/my-atlas/dist/st-extension.js?test'),
    'my-atlas',
  );
  assert.equal(atlas.parseNativeExtensionFolder(''), 'fanwork-atlas-script');

  // 选分支策略：main 优先 prev-stable，缺省选最高旧版 backup/v*，已在回退分支时切回 origin/main
  assert.deepEqual(
    JSON.parse(JSON.stringify(atlas.pickNativeRollbackTarget([
      { name: 'main' }, { name: 'origin/main' }, { name: 'origin/prev-stable' }, { name: 'origin/backup/v6.1.5' },
    ], 'main'))),
    { branch: 'origin/prev-stable', displayName: 'prev-stable', toMain: false },
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(atlas.pickNativeRollbackTarget([
      { name: 'origin/main' }, { name: 'origin/backup/v6.1.5' }, { name: 'origin/backup/v6.3.0' },
    ], 'main'))),
    { branch: 'origin/backup/v6.3.0', displayName: 'backup/v6.3.0', toMain: false },
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(atlas.pickNativeRollbackTarget([
      { name: 'prev-stable' }, { name: 'origin/main' }, { name: 'origin/prev-stable' },
    ], 'prev-stable'))),
    { branch: 'origin/main', displayName: 'main', toMain: true },
  );

  // 1) discover 返回 global 时直接只发 1 次 global:true，绝不盲猜 global:false 触发后端 404 报错弹窗
  discoverResp = makeMockJsonResponse(200, [{ type: 'global', name: 'third-party/my-atlas' }]);
  const repoGlobal = await atlas.detectNativeExtensionRepo('http://127.0.0.1:8000/scripts/extensions/third-party/my-atlas/dist/st-extension.js');
  assert.deepEqual(calls.map((c) => [c.url, c.body?.global ?? null]), [
    ['/api/extensions/discover', null],
    ['/api/extensions/version', true],
  ]);
  assert.equal(repoGlobal.ok, true);
  assert.equal(repoGlobal.global, true);
  assert.equal(repoGlobal.isGitRepo, true);

  // 2) discover 列表非空但不含本扩展时，0 次调用 /api/extensions/version（杜绝 TT 报错弹窗）
  calls.length = 0;
  discoverResp = makeMockJsonResponse(200, [{ type: 'local', name: 'third-party/other-ext' }]);
  const repoMissing = await atlas.detectNativeExtensionRepo('http://127.0.0.1:8000/scripts/extensions/third-party/my-atlas/dist/st-extension.js');
  assert.deepEqual(calls.map((c) => c.url), ['/api/extensions/discover']);
  assert.equal(repoMissing.ok, false);

  // 3) 兼容旧环境 discover 不可用时，回退 global:false -> 404 -> global:true
  calls.length = 0;
  discoverResp = makeMockJsonResponse(404, {});
  const repo = await atlas.detectNativeExtensionRepo('http://127.0.0.1:8000/scripts/extensions/third-party/my-atlas/dist/st-extension.js');
  const verCalls = calls.filter((c) => c.url === '/api/extensions/version');
  assert.equal(verCalls.length, 2);
  assert.equal(verCalls[0].body.global, false);
  assert.equal(verCalls[1].body.global, true);
  assert.equal(repo.ok, true);
  assert.equal(repo.global, true);
  assert.equal(repo.extensionName, 'my-atlas');
  assert.equal(repo.isGitRepo, true);
});

test('原生扩展内置 24h 更新红点、一键拉取更新、一键回退 prev-stable 与切回主线 main', async (t) => {
  let currentBranch = 'main';
  const apiCalls = [];
  const fakePayload = Buffer.from(JSON.stringify({ ok: true }));
  const releaseJson = {
    tag_name: 'v9.9.9',
    draft: false,
    prerelease: false,
    body: '新版更新说明',
    assets: [{
      name: 'fanwork-atlas-v9.9.9.json',
      state: 'uploaded',
      size: fakePayload.length,
      digest: 'sha256:' + digest(fakePayload),
    }],
  };

  const fetchImpl = async (url, init = {}) => {
    if (String(url).includes('api.github.com/repos/oju706/fanwork-atlas-script/releases/latest')) {
      return makeMockJsonResponse(200, releaseJson);
    }
    if (url === '/api/extensions/discover') {
      return makeMockJsonResponse(200, [{ type: 'global', name: 'third-party/fanwork-atlas-script' }]);
    }
    const body = init.body ? JSON.parse(init.body) : {};
    apiCalls.push({ url: String(url), headers: init.headers, body });
    if (url === '/api/extensions/version') {
      if (!body.global) return makeMockJsonResponse(404, { error: 'Extension not found in local dir' });
      return makeMockJsonResponse(200, {
        currentBranchName: currentBranch,
        currentCommitHash: '1122334455667788',
        isUpToDate: false,
        remoteUrl: 'https://github.com/oju706/fanwork-atlas-script',
      });
    }
    if (url === '/api/extensions/branches') {
      return makeMockJsonResponse(200, [
        { name: 'main', current: currentBranch === 'main' },
        { name: 'origin/main', current: false },
        { name: 'origin/prev-stable', current: false },
        { name: 'origin/backup/v6.1.5', current: false },
      ]);
    }
    if (url === '/api/extensions/switch') {
      currentBranch = body.branch.replace(/^origin\//, '');
      return makeMockJsonResponse(204, null);
    }
    if (url === '/api/extensions/update') {
      return makeMockJsonResponse(200, {
        shortCommitHash: currentBranch === 'prev-stable' ? '3925de6' : '999aaaa',
        isUpToDate: false,
      });
    }
    return makeMockJsonResponse(404, {});
  };

  const { doc, ready, reloads, localMap } = makeNativeBrowser(t, { fetchImpl });
  await import(file(manifest.js + '?native-updater-flow'));
  await ready.shift()();
  await flushAsync();

  // 1) 启动时不主动调用 /api/extensions/version（避免启动期后台 git fetch 卡顿）；切到设置页才懒探测一次
  const revertBtn = doc.getElementById('fg_release_revert');
  const reloadBtn = doc.getElementById('fg_release_reload');
  assert.equal(apiCalls.filter((c) => c.url === '/api/extensions/version').length, 0);
  assert.equal(revertBtn.hidden, true);
  doc.querySelector('.fg-tab[data-tab="settings"]').click();
  await flushAsync();
  assert.equal(apiCalls.filter((c) => c.url === '/api/extensions/version').length, 1);
  doc.querySelector('.fg-tab[data-tab="settings"]').click();
  await flushAsync();
  assert.equal(apiCalls.filter((c) => c.url === '/api/extensions/version').length, 1);
  assert.equal(revertBtn.hidden, false);
  assert.equal(revertBtn.textContent, '回退上一稳定版');
  assert.equal(reloadBtn.hidden, true);

  // 2) 手动检查 GitHub 正式版 -> 点亮设置红点、手机端齿轮红点、悬浮球红点、状态页更新横幅与一次性 Toast
  doc.getElementById('fg_release_check').click();
  await flushAsync();
  assert.equal(doc.getElementById('fg_release_offer').hidden, false);
  assert.ok(doc.getElementById('fg_release_title').textContent.includes('v9.9.9'));
  assert.equal(doc.getElementById('fg_mobile_settings').classList.contains('fg-has-update'), true);
  assert.equal(doc.querySelector('.fg-tab[data-tab="settings"]').classList.contains('fg-has-update'), true);
  const floatBtn = doc.getElementById('st_fanwork_greenlight_v1_float');
  assert.equal(floatBtn.classList.contains('fg-has-update'), true);
  assert.ok(floatBtn.title.includes('v9.9.9'));
  const banner = doc.getElementById('fg_update_banner');
  assert.equal(banner.hidden, false);
  assert.ok(doc.getElementById('fg_update_banner_txt').textContent.includes('v9.9.9'));
  const toastEl = doc.getElementById('st_fanwork_greenlight_v1_toast');
  assert.ok(toastEl.textContent.includes('v9.9.9'));
  const cacheAfterCheck = JSON.parse(localMap.get('st_fanwork_greenlight_v1_release_v1'));
  assert.equal(cacheAfterCheck.notified, '9.9.9');
  // 横幅「前往更新」按钮应跳转至设置页；再次点击不会重复触发 Toast
  toastEl.textContent = '';
  doc.querySelector('.fg-tab[data-tab="status"]').click();
  doc.getElementById('fg_update_banner_go').click();
  assert.equal(doc.querySelector('.fg-tab[data-tab="settings"]').classList.contains('active'), true);
  assert.equal(toastEl.textContent, '');

  // 3) 点击「更新到此版」-> 调用 /api/extensions/update 并带 CSRF Header，展示「立即刷新页面」并清除所有更新角标与横幅
  doc.getElementById('fg_release_install').click();
  await flushAsync();
  const updateCall = apiCalls.find((c) => c.url === '/api/extensions/update');
  assert.ok(updateCall);
  assert.equal(updateCall.headers['X-CSRF-Token'], 'test-csrf-token');
  assert.equal(updateCall.body.extensionName, 'fanwork-atlas-script');
  assert.equal(doc.getElementById('fg_release_offer').hidden, true);
  assert.equal(doc.getElementById('fg_mobile_settings').classList.contains('fg-has-update'), false);
  assert.equal(floatBtn.classList.contains('fg-has-update'), false);
  assert.equal(banner.hidden, true);
  assert.equal(reloadBtn.hidden, false);
  assert.ok(doc.getElementById('fg_release_status').textContent.includes('999aaaa'));

  // 4) 点击「回退上一稳定版」-> branches -> switch(origin/prev-stable) -> update，跳过当前版本并翻转按钮为「切回主线 main」
  apiCalls.length = 0;
  revertBtn.click();
  await flushAsync();
  assert.deepEqual(
    apiCalls.slice(0, 3).map((c) => [c.url, c.body.branch || null]),
    [
      ['/api/extensions/branches', null],
      ['/api/extensions/switch', 'origin/prev-stable'],
      ['/api/extensions/update', null],
    ],
  );
  assert.equal(currentBranch, 'prev-stable');
  assert.equal(revertBtn.textContent, '切回主线 main');
  const releaseCache = JSON.parse(localMap.get('st_fanwork_greenlight_v1_release_v1'));
  assert.equal(releaseCache.skip, pkg.version);

  // 5) 再次点击「切回主线 main」-> switch(origin/main) -> update
  apiCalls.length = 0;
  revertBtn.click();
  await flushAsync();
  assert.deepEqual(
    apiCalls.slice(0, 3).map((c) => [c.url, c.body.branch || null]),
    [
      ['/api/extensions/branches', null],
      ['/api/extensions/switch', 'origin/main'],
      ['/api/extensions/update', null],
    ],
  );
  assert.equal(currentBranch, 'main');
  assert.equal(revertBtn.textContent, '回退上一稳定版');

  // 6) 点击「立即刷新页面」触发 location.reload
  reloadBtn.click();
  assert.equal(reloads.length, 1);
});

test('原生扩展启动崩溃时自动挂出应急恢复壳，即使已销毁仍可一键回退上一稳定版', async (t) => {
  const apiCalls = [];
  const fetchImpl = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : {};
    apiCalls.push({ url: String(url), body });
    if (url === '/api/extensions/version') {
      return makeMockJsonResponse(200, {
        currentBranchName: 'main',
        currentCommitHash: 'deadbeef1234',
        isUpToDate: true,
      });
    }
    if (url === '/api/extensions/branches') {
      return makeMockJsonResponse(200, [
        { name: 'main' },
        { name: 'origin/main' },
        { name: 'origin/prev-stable' },
      ]);
    }
    if (url === '/api/extensions/switch') return makeMockJsonResponse(204, null);
    if (url === '/api/extensions/update') return makeMockJsonResponse(200, { shortCommitHash: '3925de6' });
    return makeMockJsonResponse(404, {});
  };

  const { doc, ready, reloads } = makeNativeBrowser(t, { fetchImpl });
  const origError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args);
  t.after(() => { console.error = origError; });

  // 模拟 init() 期间 mountUI() 阶段发生崩溃：让第一次 appendChild 到 head 抛异常
  const origHeadAppend = doc.head.appendChild.bind(doc.head);
  let crashedOnce = false;
  doc.head.appendChild = (node) => {
    if (!crashedOnce) {
      crashedOnce = true;
      throw new Error('模拟主面板挂载崩溃');
    }
    return origHeadAppend(node);
  };

  await import(file(manifest.js + '?native-boot-crash'));
  await ready.shift()();
  await flushAsync();

  assert.ok(errors.length >= 1);
  const recovery = doc.getElementById('st_fanwork_greenlight_v1_recovery');
  assert.ok(recovery, '启动崩溃后应在 extensions_settings2 中挂出应急恢复壳');
  assert.ok(doc.getElementById('fg_recovery_err').textContent.includes('模拟主面板挂载崩溃'));
  assert.equal(doc.getElementById('fg_recovery_reload').hidden, true);

  // 点击应急壳的「一键回退上一稳定版」：即使 isDestroyed 已为 true 也能成功切换分支
  doc.getElementById('fg_recovery_rollback').click();
  await flushAsync();
  assert.deepEqual(
    apiCalls.map((c) => [c.url, c.body.branch || null]),
    [
      ['/api/extensions/discover', null],
      ['/api/extensions/version', null],
      ['/api/extensions/branches', null],
      ['/api/extensions/switch', 'origin/prev-stable'],
      ['/api/extensions/update', null],
    ],
  );
  assert.equal(doc.getElementById('fg_recovery_reload').hidden, false);
  assert.ok(doc.getElementById('fg_recovery_status').textContent.includes('prev-stable'));
  doc.getElementById('fg_recovery_reload').click();
  assert.equal(reloads.length, 1);
});
