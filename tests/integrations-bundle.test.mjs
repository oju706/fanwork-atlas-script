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

function createMiniDomElement(tag = 'div') {
  const attrs = new Map();
  const children = [];
  const classes = new Set();
  return {
    tagName: tag.toUpperCase(),
    id: '',
    className: '',
    textContent: '',
    innerHTML: '',
    value: '',
    checked: false,
    disabled: false,
    style: {
      display: '',
      setProperty: () => {},
    },
    children,
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    addEventListener: () => {},
    appendChild(child) { children.push(child); return child; },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) children.splice(idx, 1);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, force) => {
        const next = force === undefined ? !classes.has(c) : Boolean(force);
        if (next) classes.add(c); else classes.delete(c);
        return next;
      },
      contains: (c) => classes.has(c),
    },
  };
}

function setupTestEnv(stContext = null) {
  const storage = new Map();
  globalThis.window = globalThis;
  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); },
    removeItem: (k) => { storage.delete(k); },
  };
  globalThis.document = {
    getElementById: () => null,
    head: createMiniDomElement('head'),
    body: createMiniDomElement('body'),
    documentElement: createMiniDomElement('html'),
    createElement: (tag) => createMiniDomElement(tag),
    addEventListener: () => {},
    querySelector: () => null,
  };
  if (stContext) {
    globalThis.SillyTavern = { getContext: () => stContext };
  } else {
    delete globalThis.SillyTavern;
  }
  delete globalThis.STBaiBaiImage;
  globalThis.createOrReplaceWorldbook = async () => {};
  globalThis.getWorldbook = async () => [];
}

function loadModuleFresh(absPath, stContext = null) {
  setupTestEnv(stContext);
  delete require.cache[absPath];
  return require(absPath);
}

test('integrations/chatu8: 智绘姬白名单双表同步 + st-chatu8-dna 主世界书保护与防误报', () => {
  const stCtx = {
    characterId: 0,
    chatId: 'chat-2026',
    characters: [
      {
        name: '罗德岛助理',
        avatar: 'assistant.png',
        data: { extensions: { world: '明日方舟主世界书' } },
      },
    ],
    extensionSettings: {
      'st-chatu8': {
        worldBookConfig: {
          savedSelections: [],
          worldBookSelections: {},
          savedEntrySelections: {},
          worldEntrySelections: {},
        },
        knowledgeBaseConfig: {
          enabled: true,
          savedSelections: {},
          worldBookSelections: {},
          savedEntrySelections: {},
          worldEntrySelections: {},
        },
      },
      'st-chatu8-dna': {
        followMode: 'chat',
        sendSource: 'dna',
        sendSel: {},
      },
    },
    saveSettingsDebounced: () => {},
  };

  const atlas = loadModuleFresh(path.join(ROOT, 'src', 'fanwork-atlas.js'), stCtx);
  const relayName = atlas.RELAY_BOOK_NAME;

  const entries = [
    { uid: 0, name: '【状态】动态绿灯中转', enabled: false, strategy: { type: 'selective', keys: [] } },
    { uid: 1, name: '[手动] 阿米娅', enabled: true, strategy: { type: 'constant', keys: ['阿米娅'] } },
    { uid: 2, name: '凯尔希', enabled: true, strategy: { type: 'selective', keys: ['凯尔希'] } },
  ];

  const statusMsg = atlas.syncChatu8Whitelist(entries);
  assert.ok(statusMsg.includes('[st-chatu8]'));
  assert.ok(statusMsg.includes('[st-chatu8-dna]'));

  // 1. 智绘姬双表写入校验（手动/常驻为 'force'，普通绿灯为 true，状态头 0 为 false）
  const wbc = stCtx.extensionSettings['st-chatu8'].worldBookConfig;
  assert.ok(wbc.savedSelections.includes(relayName));
  assert.equal(wbc.worldBookSelections[relayName], true);
  assert.deepEqual(wbc.savedEntrySelections[relayName], { '0': false, '1': 'force', '2': true });
  assert.deepEqual(wbc.worldEntrySelections[relayName], { '0': false, '1': 'force', '2': true });

  // 2. DNA 发送列表必须自动保留角色卡主世界书「明日方舟主世界书」，防止覆盖丢失
  const cardKey = atlas.computeChatu8DnaCardKey(stCtx, stCtx.extensionSettings['st-chatu8-dna']);
  assert.equal(cardKey, 'assistant.png::chat-2026');
  const dnaSel = stCtx.extensionSettings['st-chatu8-dna'].sendSel[cardKey];
  assert.deepEqual(dnaSel.books, ['明日方舟主世界书', relayName]);
  assert.deepEqual(dnaSel.entries, [`${relayName}::1`, `${relayName}::2`]);

  // 3. 若 DNA 无兼容 sendSel 结构，绝不凭空伪造，且明确提示未自动写入
  delete stCtx.extensionSettings['st-chatu8-dna'].sendSel;
  const msgUnsupported = atlas.syncChatu8Whitelist(entries);
  assert.ok(msgUnsupported.includes('未发现兼容的 sendSel'));
  assert.equal(stCtx.extensionSettings['st-chatu8-dna'].sendSel, undefined);
});

test('integrations/chatu8: 兼容智绘姬 v3.2.5+ 常开协议 (always) 与旧版 <= v3.2.4 (force)', () => {
  // 场景 A：st-chatu8 v3.2.5+（worldEntryStateVersion = 3），且 knowledgeBaseConfig 尚未写入版本号时应联动识别为 'always'
  const stCtxV325 = {
    extensionSettings: {
      'st-chatu8': {
        worldBookConfig: {
          worldEntryStateVersion: 3,
          savedSelections: {},
          worldBookSelections: {},
          savedEntrySelections: {},
          worldEntrySelections: {},
        },
        knowledgeBaseConfig: {
          enabled: true,
          savedSelections: {},
          worldBookSelections: {},
          savedEntrySelections: {},
          worldEntrySelections: {},
        },
      },
    },
    saveSettingsDebounced: () => {},
  };

  const atlas = loadModuleFresh(path.join(ROOT, 'src', 'fanwork-atlas.js'), stCtxV325);
  const relayName = atlas.RELAY_BOOK_NAME;
  const entries = [
    { uid: 0, name: '【状态】动态绿灯中转', enabled: false, strategy: { type: 'selective', keys: [] } },
    { uid: 1, name: '[手动] 阿米娅', enabled: true, strategy: { type: 'constant', keys: ['阿米娅'] } },
    { uid: 2, name: '[服饰·手动] 泳装', enabled: true, strategy: { type: 'constant', keys: ['泳装'] } },
    { uid: 3, name: '艾莉亚', enabled: true, strategy: { type: 'selective', keys: ['艾莉亚'] } },
    { uid: 4, name: '[彩蛋] 色情内衣弯腰脱', enabled: true, strategy: { type: 'constant', keys: ['__同人图鉴_生图彩蛋__'] } },
  ];

  atlas.syncChatu8Whitelist(entries);
  const wbc = stCtxV325.extensionSettings['st-chatu8'].worldBookConfig;
  const kbc = stCtxV325.extensionSettings['st-chatu8'].knowledgeBaseConfig;
  const expectedMap = { '0': false, '1': 'always', '2': 'always', '3': true, '4': 'always' };
  assert.deepEqual(wbc.savedEntrySelections[relayName], expectedMap);
  assert.deepEqual(wbc.worldEntrySelections[relayName], expectedMap);
  assert.deepEqual(kbc.savedEntrySelections[relayName], expectedMap);
  assert.deepEqual(kbc.worldEntrySelections[relayName], expectedMap);

  // 场景 B：已存在其他世界书使用 'always' / 'always_bypass' 值，即使缺少 worldEntryStateVersion 也自动识别为 'always'
  const partialContainer = {
    worldEntrySelections: { '其他世界书': { '10': 'always_bypass' } },
  };
  assert.equal(atlas.detectChatu8ForceValue(partialContainer), 'always');

  // 场景 C：旧版 st-chatu8 <= v3.2.4（无 worldEntryStateVersion 且无新状态值）保持 'force'
  const legacyContainer = {
    worldEntrySelections: { '其他世界书': { '10': 'force' } },
  };
  assert.equal(atlas.detectChatu8ForceValue(legacyContainer), 'force');
});

test('integrations/baibai & public-api: 柏宝绘只读入口显隐与扩展总线 API 运作正常', () => {
  const atlas = loadModuleFresh(path.join(ROOT, 'src', 'fanwork-atlas.js'));

  // 1. 未安装柏宝绘时，renderBaiBaiPanel 自动隐藏 #fg_tab_baibai
  const tabBtn = createMiniDomElement('button');
  const fakeModal = {
    querySelector(sel) {
      if (sel === '#fg_tab_baibai') return tabBtn;
      return null;
    },
  };
  atlas.renderBaiBaiPanel(fakeModal);
  assert.equal(tabBtn.style.display, 'none');

  // 2. 安装柏宝绘 API v1 时，自动显示页签入口（平时不在 baibai 页签时零调用 getCharacters）
  let getCharsCalled = 0;
  globalThis.STBaiBaiImage = {
    apiVersion: 1,
    getCharacters() {
      getCharsCalled++;
      return { characters: [] };
    },
  };
  atlas.renderBaiBaiPanel(fakeModal);
  assert.equal(tabBtn.style.display, '');
  assert.equal(getCharsCalled, 0, '非柏宝绘激活页签下必须保持零日常开销');

  // 3. 扩展总线 AtlasBus 与 atlasPublicApi 验证
  let busPayload = null;
  const off = atlas.AtlasBus.on('test:ping', (p) => { busPayload = p; });
  atlas.AtlasBus.emit('test:ping', { ok: 42 });
  assert.deepEqual(busPayload, { ok: 42 });
  off();
  atlas.AtlasBus.emit('test:ping', { ok: 99 });
  assert.deepEqual(busPayload, { ok: 42 });

  atlas.buildIndex({
    version: 'api-v1',
    volumes: ['孤独摇滚'],
    scopeAliases: { bocchi_the_rock: { '后藤一里': ['波奇酱'] } },
    records: [
      ['后藤一里', ['后藤一里', '小孤独'], ['孤独摇滚'], '后藤一里，角色的tag是gotoh_hitori，作品名是bocchi_the_rock。', 0, 0, 'gotoh_hitori', 'bocchi_the_rock'],
    ],
    outfits: [],
  });
  const stats = atlas.atlasPublicApi.getStats();
  assert.equal(stats.chars, 1);
  assert.equal(stats.works, 1);
  assert.equal(stats.scopeAliasesWorks, 1);
  assert.equal(atlas.atlasPublicApi.searchChars('小孤独').length, 1);
  assert.equal(atlas.atlasPublicApi.getRandomChar('bocchi_the_rock').name, '后藤一里');
  delete globalThis.STBaiBaiImage;
});

test('integrations/baibai: 三档零消耗挂载(off/outlet/inject)、自动全局绑定与解绑、排除名单拦截与 0ms 抢跑门禁', async () => {
  delete globalThis.STBaiBaiImage;
  let globalBooks = ['已有主世界书'];
  globalThis.getGlobalWorldbookNames = () => globalBooks.slice();
  globalThis.rebindGlobalWorldbooks = async (next) => { globalBooks = next.slice(); };

  const stCtx = {
    characterId: 0,
    characters: [{ name: '测试角色卡', data: { extensions: { world: '' } } }],
    chatMetadata: { world_info: '' },
    extensionSettings: {
      baibai_exclude_settings: {
        excludedWorldNames: ['【同人图鉴_动态绿灯】'],
        excludedWorldInfoPatterns: ['\\[服饰\\]'],
        excludedChars: ['测试角色卡'],
      },
    },
  };

  try {
    const atlas = loadModuleFresh(path.join(ROOT, 'src', 'fanwork-atlas.js'), stCtx);
    const relayName = atlas.RELAY_BOOK_NAME;

    atlas.buildIndex({
      version: 'bb-test',
      volumes: ['蔚蓝档案'],
      records: [
        ['砂狼白子', ['砂狼白子'], ['蔚蓝档案'], '砂狼白子正文', 0, 0, 'sunaoookami_shiroko', 'blue_archive'],
      ],
      outfits: [],
    });

    // 1. 未安装柏宝绘时：默认 off，自动命中条目保持 selective 绿灯 + before_character_definition（零影响智绘姬）
    assert.equal(atlas.isBaiBaiInstalled(), false);
    assert.equal(atlas.getEffectiveBaiBaiRelayMode(), 'off');
    const entriesWithoutBb = atlas.buildRelayWorldbookEntries([{ idx: 0, name: '砂狼白子', matchedKeys: ['砂狼白子'], pinned: false }]);
    assert.equal(entriesWithoutBb[1].strategy.type, 'selective');
    assert.equal(entriesWithoutBb[1].position.type, 'before_character_definition');
    assert.equal(entriesWithoutBb[1].outletName, undefined);

    // 2. 安装柏宝绘 API v1 后：默认仍为 off（绝不偷开全局世界书烧主聊 Token！）
    globalThis.STBaiBaiImage = { apiVersion: 1, getCharacters: () => ({ characters: [] }) };
    assert.equal(atlas.isBaiBaiInstalled(), true);
    assert.equal(atlas.getEffectiveBaiBaiRelayMode(), 'off');
    const entriesBbOff = atlas.buildRelayWorldbookEntries([{ idx: 0, name: '砂狼白子', matchedKeys: ['砂狼白子'], pinned: false }]);
    assert.equal(entriesBbOff[1].strategy.type, 'selective');
    assert.equal(entriesBbOff[1].position.type, 'before_character_definition');

    // 3. 切换为 outlet（柏宝绘零消耗模式）：蓝灯常驻 + position.type='outlet' + 非空固定 outletName='fanwork_atlas'
    atlas.setBaiBaiRelayMode('outlet');
    assert.equal(atlas.getEffectiveBaiBaiRelayMode(), 'outlet');
    const entriesBbOutlet = atlas.buildRelayWorldbookEntries([{ idx: 0, name: '砂狼白子', matchedKeys: ['砂狼白子'], pinned: false }]);
    assert.equal(entriesBbOutlet[1].strategy.type, 'constant');
    assert.equal(entriesBbOutlet[1].position.type, 'outlet');
    assert.equal(entriesBbOutlet[1].outletName, atlas.RELAY_OUTLET_NAME);
    assert.equal(entriesBbOutlet[1].outletName, 'fanwork_atlas');

    // 4. 切换为 inject（传统注入模式）：蓝灯常驻 + before_character_definition（无 outletName）
    atlas.setBaiBaiRelayMode('inject');
    const entriesBbInject = atlas.buildRelayWorldbookEntries([{ idx: 0, name: '砂狼白子', matchedKeys: ['砂狼白子'], pinned: false }]);
    assert.equal(entriesBbInject[1].strategy.type, 'constant');
    assert.equal(entriesBbInject[1].position.type, 'before_character_definition');
    assert.equal(entriesBbInject[1].outletName, undefined);

    // 5. 世界书激活检测 + 幂等绑定 + 切回 off 自动解绑（保留原有全局世界书）
    const beforeAct = atlas.inspectRelayWorldbookActivation(stCtx);
    assert.equal(beforeAct.active, false);
    assert.equal(beforeAct.canBindGlobal, true);
    const bindRes1 = await atlas.ensureRelayWorldbookGlobalActive(stCtx);
    assert.equal(bindRes1.ok, true);
    assert.equal(bindRes1.changed, true);
    assert.deepEqual(globalBooks, ['已有主世界书', relayName]);
    assert.equal(atlas.inspectRelayWorldbookActivation(stCtx).scope, 'global');
    assert.equal((await atlas.ensureRelayWorldbookGlobalActive(stCtx)).changed, false);

    const unbindRes1 = await atlas.unbindRelayWorldbookGlobal();
    assert.equal(unbindRes1.ok, true);
    assert.equal(unbindRes1.changed, true);
    assert.deepEqual(globalBooks, ['已有主世界书']);
    assert.equal((await atlas.unbindRelayWorldbookGlobal()).changed, false);

    // 6. 柏宝绘共享排除名单检测（整本排除 + 条目正则命中 + 当前角色排除）
    const exRes = atlas.inspectBaiBaiExcludes(stCtx, [{ name: '[服饰] 泳装' }]);
    assert.equal(exRes.bookExcluded, true);
    assert.deepEqual(exRes.matchedPatterns, ['\\[服饰\\]']);
    assert.equal(exRes.chatExcluded, true);

    // 7. 静态门禁：收到 AI 回复时检测柏宝绘启用即 60ms 让帧快速同步 + 提供一键复制宏
    const syncSrc = fs.readFileSync(path.join(ROOT, 'src', 'integrations', 'sync-controller.js'), 'utf8');
    const modalSrc = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'modal-mount.js'), 'utf8');
    assert.ok(syncSrc.includes('shouldFastSyncForBaiBai') && syncSrc.includes("scheduleSync(60, '收到AI回复')"),
      'sync-controller.js 检测到柏宝绘挂载启用时必须在 MESSAGE_RECEIVED 上 60ms 让帧快速同步');
    assert.ok(modalSrc.includes('fg_baibai_relay_mode') && modalSrc.includes('fg_baibai_copy_macro') && modalSrc.includes('unbindRelayWorldbookGlobal'),
      'modal-mount.js 必须具备三档下拉选择、一键复制宏与关闭解绑能力');
  } finally {
    delete globalThis.STBaiBaiImage;
    delete globalThis.getGlobalWorldbookNames;
    delete globalThis.rebindGlobalWorldbooks;
  }
});

test('assembler & dist 产物等价验收: 模块完整性校验 + dist 单文件 JS 与一键导入 JSON 100% 一致且功能等价', () => {
  const { validateAllModules, assembleAtlasSource, MODULE_MANIFEST } = require(path.join(ROOT, 'src', 'assembler.js'));
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'script-meta.json'), 'utf8'));

  // 1. 校验全部子模块、双端交互、皮肤样式与独立 Worker
  const check = validateAllModules();
  assert.equal(check.moduleCount, MODULE_MANIFEST.length);
  assert.equal(MODULE_MANIFEST.length, 64);
  assert.ok(MODULE_MANIFEST.includes('ui/guide-loader.js'));
  assert.ok(MODULE_MANIFEST.includes('integrations/chatu8-double-image.js'));
  assert.ok(MODULE_MANIFEST.indexOf('integrations/chatu8-double-image.js') < MODULE_MANIFEST.indexOf('integrations/chatu8-sns-protocol.js'));
  assert.ok(MODULE_MANIFEST.includes('integrations/chatu8-polaroid-back.js'));
  assert.ok(MODULE_MANIFEST.includes('director/wardrobe-themes.js'));
  assert.ok(MODULE_MANIFEST.includes('director/wardrobe-snapshots.js'));
  assert.ok(MODULE_MANIFEST.includes('director/wardrobe-dna-bridge.js'));
  assert.ok(MODULE_MANIFEST.indexOf('director/wardrobe-themes.js') < MODULE_MANIFEST.indexOf('director/wardrobe-snapshots.js'));
  assert.ok(MODULE_MANIFEST.indexOf('director/wardrobe-snapshots.js') < MODULE_MANIFEST.indexOf('director/wardrobe-continuity.js'));
  assert.ok(MODULE_MANIFEST.indexOf('director/wardrobe-continuity.js') < MODULE_MANIFEST.indexOf('director/wardrobe-dna-bridge.js'));
  assert.ok(MODULE_MANIFEST.indexOf('director/wardrobe-dna-bridge.js') < MODULE_MANIFEST.indexOf('director/wardrobe-casting.js'));
  assert.ok(MODULE_MANIFEST.includes('director/casting-match.js'));
  assert.ok(MODULE_MANIFEST.indexOf('director/casting-match.js') < MODULE_MANIFEST.indexOf('director/wardrobe-casting.js'));
  assert.ok(MODULE_MANIFEST.indexOf('director/features.js') < MODULE_MANIFEST.indexOf('director/profiles.js'));
  assert.ok(MODULE_MANIFEST.indexOf('director/profiles.js') < MODULE_MANIFEST.indexOf('director/panel.js'));
  assert.ok(MODULE_MANIFEST.indexOf('integrations/chatu8-dna.js') > MODULE_MANIFEST.indexOf('storage/sns-store.js'));
  assert.ok(MODULE_MANIFEST.indexOf('integrations/chatu8-dna.js') < MODULE_MANIFEST.indexOf('director/wardrobe-casting.js'));
  assert.ok(MODULE_MANIFEST.includes('director/wardrobe-casting.js'));
  assert.ok(MODULE_MANIFEST.includes('director/wardrobe-ui.js'));
  assert.ok(MODULE_MANIFEST.indexOf('storage/sns-store.js') < MODULE_MANIFEST.indexOf('director/wardrobe-casting.js'));
  assert.ok(MODULE_MANIFEST.indexOf('director/wardrobe-casting.js') < MODULE_MANIFEST.indexOf('director/wardrobe-ui.js'));
  assert.ok(MODULE_MANIFEST.indexOf('director/wardrobe-ui.js') < MODULE_MANIFEST.indexOf('integrations/tavern-worldbook.js'));
  for (const name of ['bridge', 'controls', 'dual-core', 'features', 'profiles', 'help-data', 'nai-text', 'panel']) assert.ok(MODULE_MANIFEST.includes(`director/${name}.js`));
  assert.ok(MODULE_MANIFEST.includes('integrations/chatu8-sns-protocol.js'));
  assert.ok(MODULE_MANIFEST.includes('storage/sns-store.js'));
  assert.ok(MODULE_MANIFEST.includes('storage/bound-vault.js'));
  assert.ok(MODULE_MANIFEST.includes('integrations/chatu8-folio.js'));
  assert.ok(MODULE_MANIFEST.includes('integrations/chatu8-sns.js'));
  assert.ok(MODULE_MANIFEST.includes('platform/st-adapter.js'));
  assert.ok(MODULE_MANIFEST.includes('entry/native-extension.js'));
  assert.ok(MODULE_MANIFEST.includes('core/scan-core.js'));
  assert.ok(MODULE_MANIFEST.includes('core/infra.js'));
  assert.ok(MODULE_MANIFEST.includes('ui/diy-editor.js'));
  assert.ok(MODULE_MANIFEST.includes('eggs/moyutai-catalog.js'));
  assert.ok(MODULE_MANIFEST.includes('eggs/moyutai-lightbox.js'));
  assert.ok(MODULE_MANIFEST.includes('core/prompt-edit.js'));
  assert.ok(MODULE_MANIFEST.includes('ui/updates.js'));
  assert.ok(MODULE_MANIFEST.includes('ui/interface.js'));
  assert.ok(check.workerBytes > 10000);
  assert.ok(check.stylesBytes > 50000);

  // 2. 校验 dist 单文件 JS 与酒馆助手 JSON 内嵌 content 100% 字节级一致
  const expectedSource = assembleAtlasSource();
  assert.ok(expectedSource.includes('palette-05'));
  assert.ok(expectedSource.includes('fg_release_install'));
  assert.ok(expectedSource.includes('.fg-cast-row'));
  const distJsPath = path.join(ROOT, 'dist', `同人图鉴_v${meta.version}_绿灯动态联动.js`);
  const distJsonPath = path.join(ROOT, 'dist', `同人图鉴_v${meta.version}_绿灯动态联动_酒馆助手一键导入.json`);
  assert.ok(fs.existsSync(distJsPath), 'dist 单文件 JS 不存在');
  assert.ok(fs.existsSync(distJsonPath), 'dist 酒馆助手 JSON 不存在');

  const distJsContent = fs.readFileSync(distJsPath, 'utf8');
  const distJsonObj = JSON.parse(fs.readFileSync(distJsonPath, 'utf8'));
  assert.equal(distJsContent, expectedSource, 'dist 单文件 JS 必须与当前源码实时装配结果 100% 一致');
  assert.equal(distJsonObj.content, distJsContent, '酒馆助手一键导入 JSON 的 content 必须与单文件 JS 100% 一致');
  assert.equal(distJsonObj.id, meta.id);

  // 3. 直接加载 dist 产出的单文件 JS，与模块化入口 src/fanwork-atlas.js 进行实测对比
  const srcAtlas = loadModuleFresh(path.join(ROOT, 'src', 'fanwork-atlas.js'));
  const distAtlas = loadModuleFresh(distJsPath);

  const samplePack = {
    version: '2026.12.08-v5.35.0',
    volumes: ['蔚蓝档案'],
    workMeta: { blue_archive: ['game', '二游', 2021, '蔚蓝档案'] },
    scopeAliases: { blue_archive: { '砂狼白子': ['白子'] } },
    records: [
      ['砂狼白子', ['砂狼白子'], ['蔚蓝档案'], '砂狼白子，角色的tag是sunaoookami_shiroko，作品名是blue_archive。', 0, 0, 'sunaoookami_shiroko', 'blue_archive'],
    ],
    outfits: [],
  };

  for (const inst of [srcAtlas, distAtlas]) {
    inst.buildIndex(samplePack);
    inst.setScopeWorks(['blue_archive']);
    inst.setScopeMode('only');
    inst.setScopeSingleTrigger(true);
  }

  const srcHits = srcAtlas.scanTextForMatches('今天阿拜多斯的白子去骑车了');
  const distHits = distAtlas.scanTextForMatches('今天阿拜多斯的白子去骑车了');
  assert.equal(distHits.length, 1);
  assert.deepEqual(distHits, srcHits);
});
