import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/ui/updates.js', import.meta.url), 'utf8');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const scriptId = 'st_fanwork_greenlight_v1';
const code = version => "const SCRIPT_ID = '" + scriptId + "'; const SCRIPT_VERSION = '" + version + "';";
const installed = '5.8.9';
const version = '5.8.10';
const file = {
  type: 'script', id: 'st-fanwork-greenlight-chatu8-v1', info: 'new', content: code(version),
};
const bytes = Buffer.from(JSON.stringify(file));
const release = {
  tag_name: 'v' + version, draft: false, prerelease: false,
  assets: [{ name: 'fanwork-atlas-v' + version + '.json', state: 'uploaded', size: bytes.length, digest: 'sha256:' + digest(bytes) }],
};

function runtime() {
  const current = { ...file, id: 'host-assigned', name: '我的图鉴', enabled: true, info: 'old',
    content: code(installed), button: { enabled: false }, data: { custom: 123 } };
  const trees = { global: [
    { type: 'folder', enabled: true, scripts: [current, { ...current, id: 'other' }] },
  ], preset: [], character: [] };
  const window = {
    getScriptId: () => current.id,
    getScriptTrees: ({ type }) => structuredClone(trees[type]),
    updateScriptTreesWith: (fn, { type }) => {
      trees[type] = fn(structuredClone(trees[type]));
      return structuredClone(trees[type]);
    },
  };
  const context = vm.createContext({
    SCRIPT_ID: scriptId, SCRIPT_VERSION: installed, window, topWin: window,
    topDoc: { getElementById: () => null }, isDestroyed: false, syncing: false,
    sha256HexBytes: digest, TextDecoder, TextEncoder, AbortController, clearTimeout, setTimeout,
  });
  vm.runInContext(source, context);
  context.getOfficialRelease = async () => context.parseScriptRelease(release);
  context.requestReleaseFile = async () => bytes;
  const backups = [];
  context.scriptBackup = async (_, backup) => {
    backups.push(backup);
    return backup;
  };
  return { api: context, current, trees, backups, offer: context.parseScriptRelease(release) };
}

test('版本按数字比较，只接受正式版及其指定的带 SHA-256 附件', () => {
  const { api, offer } = runtime();
  assert.equal(offer.version, version);
  assert.equal(api.newerScriptVersion('5.8.10', '5.8.9'), true);
  for (const old of ['5.8.8', '5.8.9', '5.8.11-rc', '6.2', '05.9.9', '5.10.1/path']) {
    assert.equal(api.newerScriptVersion(old, installed), false);
  }
  for (const patch of [{ draft: true }, { prerelease: true }, { assets: [] },
    { tag_name: 'v5.8.10-beta' }, { assets: [{ ...release.assets[0], digest: undefined }] },
    { assets: [{ ...release.assets[0], name: 'other.json' }] }]) {
    assert.throws(() => api.parseScriptRelease({ ...release, ...patch }));
  }
});

test('禁止安装被替换的版本、错误项目、错误脚本与被截断的内容', async () => {
  const { api, offer } = runtime();
  await assert.rejects(api.verifyScriptPackage(Buffer.alloc(bytes.length), offer), /校验失败/);
  for (const patch of [{ type: 'folder' }, { id: 'other' }, { content: code('5.8.8') },
    { content: code(version).replace(scriptId, 'other') }, { content: code(version) + '</script>' }]) {
    const bad = Buffer.from(JSON.stringify({ ...file, ...patch }));
    await assert.rejects(api.verifyScriptPackage(bad, { ...offer, sha: digest(bad), size: bad.length }), /身份或版本/);
  }
  await assert.rejects(api.downloadScriptRelease({ ...offer, sha: '0'.repeat(64) }), /重新检查/);
  await assert.rejects(api.downloadScriptRelease({ ...offer, version: '5.8.11' }), /重新检查/);
});

test('不支持的环境、世界书脚本和同 ID 冲突均停止写入', async () => {
  for (const prepare of [
    ({ api }) => { delete api.window.updateScriptTreesWith; },
    ({ api }) => { api.window.getScriptWorldbookName = () => 'book'; },
    ({ trees, current }) => trees.character.push({ ...current }),
    ({ current }) => { current.content = 'other'; },
    ({ api }) => { api.syncing = true; },
  ]) {
    const env = runtime();
    prepare(env);
    const before = structuredClone(env.trees);
    await assert.rejects(env.api.installAtlasRelease(env.offer));
    assert.deepEqual(env.trees, before);
    assert.equal(env.backups.length, 0);
  }
});

test('备份失败、安装期间脚本被编辑或下载失败时保留现场', async () => {
  for (const mode of ['backup', 'changed', 'offline']) {
    const { api, trees, offer, current } = runtime();
    const expected = structuredClone(trees);
    if (mode === 'backup') api.scriptBackup = async () => null;
    if (mode === 'changed') {
      api.scriptBackup = async (_, backup) => { current.content = 'user edit'; return backup; };
      expected.global[0].scripts[0].content = 'user edit';
    }
    if (mode === 'offline') api.requestReleaseFile = async () => { throw Error('offline'); };
    await assert.rejects(api.installAtlasRelease(offer));
    assert.deepEqual(trees, expected);
  }
});

test('只替换指定脚本，保留宿主 ID、名称、数据、按钮与同级脚本，回退绑定实际内容', async () => {
  const { api, trees, offer, backups } = runtime();
  const original = structuredClone(trees);
  const expected = structuredClone(trees);
  Object.assign(expected.global[0].scripts[0], { content: file.content, info: file.info });
  await api.installAtlasRelease(offer);
  assert.deepEqual(trees, expected);
  assert.equal(backups.length, 1);
  api.SCRIPT_VERSION = version;
  const target = api.currentAtlasScript();
  const backup = backups[0];
  assert.equal(await api.validScriptBackup(target, backup), true);
  assert.equal(await api.validScriptBackup(target, { ...backup, content: backup.content + ' ' }), false);
  assert.equal(await api.validScriptBackup(target, { ...backup, after: '0'.repeat(64) }), false);
  api.replaceAtlasScript(target, backup, installed, true);
  assert.deepEqual(trees, original);
});

test('更新包与本次构建的酒馆助手导入 JSON 字节一致', () => {
  const meta = JSON.parse(readFileSync(new URL('../src/script-meta.json', import.meta.url)));
  const path = '../dist/同人图鉴_v' + meta.version + '_绿灯动态联动_酒馆助手一键导入.json';
  const built = readFileSync(new URL(path, import.meta.url));
  const update = readFileSync(new URL('../update/atlas.json', import.meta.url));
  assert.equal(digest(update), digest(built), '请运行 npm run release:prepare 刷新更新包');
});
