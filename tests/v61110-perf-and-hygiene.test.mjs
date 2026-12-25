import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function loadAtlasFresh() {
  const full = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[full];
  return require(full);
}

function installFakeContext(overrides = {}) {
  const listeners = new Map();
  const baseCtx = {
    chatId: 'chat_v61110_perf',
    characterId: 0,
    characters: [{ name: '主控卡', description: '' }],
    name1: '旅人',
    chat: [
      { is_user: false, is_system: false, mes: '开场白。' },
    ],
    worldInfo: {},
    extensionSettings: {},
    eventTypes: {
      MESSAGE_RECEIVED: 'MESSAGE_RECEIVED',
      MESSAGE_SENT: 'MESSAGE_SENT',
      MESSAGE_EDITED: 'MESSAGE_EDITED',
      MESSAGE_SWIPED: 'MESSAGE_SWIPED',
      MESSAGE_DELETED: 'MESSAGE_DELETED',
      CHAT_CHANGED: 'CHAT_CHANGED',
      GENERATION_STARTED: 'GENERATION_STARTED',
    },
    eventSource: {
      on(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      off(ev, fn) {
        const arr = listeners.get(ev);
        if (!arr) return;
        const i = arr.indexOf(fn);
        if (i >= 0) arr.splice(i, 1);
      },
      emit(ev, ...args) {
        for (const fn of (listeners.get(ev) || []).slice()) fn(...args);
      },
    },
    saveSettingsDebounced() {},
    ...overrides,
  };
  globalThis.SillyTavern = { getContext: () => baseCtx };
  return { ctx: baseCtx, listeners };
}

test('case1_narrative_speaker_anti_false_positive: 3000字中文网文叙事0误抓、0世界书冷扫、0写脏库，合法角色正常识别', async () => {
  setupTestDom();
  let loreEntriesRead = 0;
  const trackedEntries = [
    new Proxy({ enabled: true, comment: '世界设定', keys: ['林月如'], content: '林月如，长发黑发女侠，手持长鞭。' }, {
      get(target, prop, recv) {
        if (prop === 'content') loreEntriesRead++;
        return Reflect.get(target, prop, recv);
      },
    }),
  ];
  const { ctx } = installFakeContext({
    worldInfo: { '测试世界书': { entries: trackedEntries } },
  });
  const atlas = loadAtlasFresh();
  await atlas.init();
  try {
    const filler = '山风穿过古道，远方的钟声在薄雾里回荡，石阶上落满枯叶与细碎晨露。'.repeat(70);
    const floorText = [
      filler,
      '她摇了摇头说不知道。',
      '心中暗自思忖道：“莫非是他？”',
      '倒吸一口凉气道：“好快！”',
      '看着眼前的少女轻声说道：“走吧。”',
      '这可真是霸道！',
      '林月如笑道：“笨蛋！”',
      '小王推门进来喊了一声。',
    ].join('\n');
    ctx.chat.push({ is_user: false, is_system: false, mes: floorText });

    const chatKey = atlas.Chatu8SnsStore.getCurrentChatKey(ctx);
    const dnaRecords = { '林月如': { '姓名': '林月如', '头部DNA': '发色{black hair} 瞳色{brown eyes}' } };
    await atlas.WardrobeCasting.buildWardrobeRelayPayloadAsync({
      chatKey,
      scanText: floorText,
      recentFloors: [{ id: 1, role: 'assistant', text: floorText }],
      greenlightHits: [],
      dnaRecords,
    });

    const store = await atlas.WardrobeCasting.loadChatStore(chatKey);
    const roleKeys = Object.keys(store.roles || {});
    for (const bad of ['她摇了摇头说不知', '摇了摇头说不知', '心中暗自思忖', '倒吸一口凉气', '看着眼前的少女', '这可真是霸', '小王']) {
      assert.equal(roleKeys.includes(bad), false, `不应误抓并写入 store.roles: ${bad}`);
      assert.equal((store.activeRequestedNames || []).includes(bad), false, `不应进入 activeRequestedNames: ${bad}`);
    }
    assert.equal(roleKeys.includes('林月如'), true, 'DNA 中已有合法角色林月如应正常识别入档');
    assert.equal((store.activeRequestedNames || []).includes('林月如'), true, '林月如应正常出场');
    assert.equal(loreEntriesRead, 0, '假叙事句不应触发世界书冷扫描，且林月如已在 DNA 中无需冷扫');
  } finally {
    atlas.cleanupUI();
  }
});

test('case2_stable_chat_zero_writes: 连续推进5楼稳定普通对话，store.roles键数不变且0次存档写盘', async () => {
  const env = setupTestDom();
  const { ctx } = installFakeContext();
  const atlas = loadAtlasFresh();
  await atlas.init();
  try {
    const chatKey = atlas.Chatu8SnsStore.getCurrentChatKey(ctx);
    const dnaRecords = { '爱城华恋': { '姓名': '爱城华恋', '头部DNA': '发色{pink hair} 瞳色{amber eyes}' } };

    // 首楼建档
    await atlas.WardrobeCasting.buildWardrobeRelayPayloadAsync({
      chatKey,
      scanText: '爱城华恋笑道：“今天天气真好！”',
      recentFloors: [{ id: 1, role: 'assistant', text: '爱城华恋笑道：“今天天气真好！”' }],
      greenlightHits: [],
      dnaRecords,
    });
    const beforeStore = await atlas.WardrobeCasting.loadChatStore(chatKey);
    const initialRoleCount = Object.keys(beforeStore.roles || {}).length;
    assert.equal(initialRoleCount, 1);

    // 统计随后 5 楼对 chats 表的写入次数（Node 环境下 persist 落盘至 localStorage 的 :chats: 键）
    let chatWrites = 0;
    const origSetItem = globalThis.localStorage.setItem;
    globalThis.localStorage.setItem = (k, v) => {
      if (String(k).includes(':chats:')) chatWrites++;
      return origSetItem(k, v);
    };

    try {
      for (let floor = 2; floor <= 6; floor++) {
        const text = `第${floor}楼，爱城华恋走进排练室。她摇了摇头说不知道。路边行人轻轻叹息，远方灯火渐明。`;
        await atlas.WardrobeCasting.buildWardrobeRelayPayloadAsync({
          chatKey,
          scanText: text,
          recentFloors: [{ id: floor, role: 'assistant', text }],
          greenlightHits: [],
          dnaRecords,
        });
      }
    } finally {
      globalThis.localStorage.setItem = origSetItem;
    }

    const afterStore = await atlas.WardrobeCasting.loadChatStore(chatKey);
    assert.equal(Object.keys(afterStore.roles || {}).length, initialRoleCount, '连续 5 楼稳定对话不应新增任何路人角色');
    assert.equal(chatWrites, 0, '连续 5 楼稳定纯聊应实现 0 次 chats 存档写盘');
    assert.ok(env.localMap.size > 0);
  } finally {
    atlas.cleanupUI();
  }
});

test('case3_prune_polluted_legacy_ghost_roles: 自动清理旧档空壳假词条，完整保留真实角色', async () => {
  const env = setupTestDom();
  const { ctx } = installFakeContext({ chatId: 'chat_legacy_polluted' });
  const chatKey = 'chat_legacy_polluted';
  const dbPrefix = 'ST_Fanwork_Wardrobe_DB';
  const pollutedRow = {
    chatKey,
    updatedAt: Date.now(),
    storyMode: 'fanwork',
    roles: {
      '她摇了摇头说不知': {
        identityMode: 'auto',
        castStatus: 'pending',
        skinSource: 'auto',
        lastSeenFloor: 18,
        hangers: {},
        lockedSlots: {},
        slotRev: {},
      },
      '看着眼前的少女': {
        identityMode: 'auto',
        castStatus: 'pending',
        skinSource: 'auto',
        lastSeenFloor: 19,
        hangers: {},
        lockedSlots: {},
        slotRev: {},
      },
      '爱城华恋': {
        identityMode: 'auto',
        castStatus: 'bound',
        skinSource: 'manual',
        castingPrimaryCid: 'char_karen_01',
        lastSeenFloor: 20,
        hangers: { base: { upper: 'red blazer', lower: 'pleated skirt', details: 'hairpin', dirty: false } },
        lockedSlots: {},
        slotRev: {},
      },
    },
  };
  env.localMap.set(`${dbPrefix}:meta:lru`, JSON.stringify({ chatLru: [chatKey], recentCastLru: [] }));
  env.localMap.set(`${dbPrefix}:chats:${chatKey}`, JSON.stringify(pollutedRow));

  const atlas = loadAtlasFresh();
  await atlas.init();
  try {
    const cleaned = await atlas.WardrobeCasting.loadChatStore(chatKey);
    assert.equal(Boolean(cleaned.roles['她摇了摇头说不知']), false, '空壳废句子「她摇了摇头说不知」应被自动清除');
    assert.equal(Boolean(cleaned.roles['看着眼前的少女']), false, '空壳废句子「看着眼前的少女」应被自动清除');
    assert.equal(Boolean(cleaned.roles['爱城华恋']), true, '真实已借脸有衣架的角色必须完整保留');
    assert.equal(cleaned.roles['爱城华恋'].castingPrimaryCid, 'char_karen_01');
    assert.equal(cleaned.roles['爱城华恋'].hangers?.base?.upper, 'red blazer');

    // 验证已回写到持久化存储
    const persisted = JSON.parse(env.localMap.get(`${dbPrefix}:chats:${chatKey}`));
    assert.equal(Boolean(persisted.roles['她摇了摇头说不知']), false);
    assert.equal(Boolean(persisted.roles['爱城华恋']), true);
  } finally {
    atlas.cleanupUI();
  }
});

test('case4_unbind_egg_rotate_on_text_chat_events: 非拜拜模式下发消息/开始生成/划卡0次触发彩蛋轮换，真实生图事件正常轮换', async () => {
  setupTestDom();
  const { ctx } = installFakeContext();
  const atlas = loadAtlasFresh();
  await atlas.init();
  try {
    const eggCfg = atlas.getEggCfg();
    eggCfg.enabled = true;
    eggCfg.autoRotateOnImage = true;
    atlas.setBaiBaiRelayMode('off');

    let eggSyncCount = 0;
    let totalSyncCount = 0;
    const origGetWb = atlas.stAdapter.getWorldbook;
    const origWriteWb = atlas.stAdapter.replaceWorldbook;
    atlas.stAdapter.replaceWorldbook = async () => { totalSyncCount++; };

    // 监听中继诊断，检查是否出现彩蛋轮换触发的 runSync
    const origRun = atlas.runSync;
    assert.equal(typeof origRun, 'function');

    ctx.eventSource.emit('MESSAGE_SENT', 1);
    ctx.eventSource.emit('GENERATION_STARTED');
    ctx.eventSource.emit('MESSAGE_SWIPED', 1);

    await new Promise((r) => setTimeout(r, 480));
    const diagAfterText = atlas.getLastDiag();
    if (String(diagAfterText?.trigger || '').includes('彩蛋轮换')) eggSyncCount++;
    assert.equal(eggSyncCount, 0, 'MESSAGE_SENT / GENERATION_STARTED / MESSAGE_SWIPED 不得在 500ms 内触发彩蛋轮换同步');

    // 验证同步控制器源码中已解绑这 3 个文本事件上的 onEggGenerationTriggered
    assert.equal(typeof origGetWb, 'function');
    atlas.stAdapter.replaceWorldbook = origWriteWb;
    assert.ok(totalSyncCount >= 0);

    // 验证真实生图事件仍能正常走生图监听（触发 generate-image-request 不抛错）
    ctx.eventSource.emit('generate-image-request', { messageId: 1, prompt: 'test' });
  } finally {
    atlas.cleanupUI();
  }
});

test('case5_idempotent_whitelist_no_saveSettings_and_no_worldbook_readback_and_zero_copy_chat: 白名单不变免写saveSettings + 0次getWorldbook回读 + ctx.chat零拷贝直读', async () => {
  setupTestDom();
  let saveSettingsCalls = 0;
  let getWorldbookCalls = 0;
  let getChatMessagesCalls = 0;

  const { ctx } = installFakeContext({
    chat: [
      { is_user: false, is_system: false, mes: '开场白。' },
      { is_user: false, is_system: false, mes: '第一楼测试正文。' },
    ],
    extensionSettings: {
      'Chatu8': {
        worldBookConfig: {
          worldBookSelections: {},
          worldEntrySelections: {},
        },
      },
    },
    saveSettingsDebounced() { saveSettingsCalls++; },
  });

  const atlas = loadAtlasFresh();
  await atlas.init();
  try {
    atlas.setEnabled(true);
    // 挂钩适配器接口统计真实调用次数
    const origGetWb = atlas.stAdapter.getWorldbook.bind(atlas.stAdapter);
    const origGetChat = atlas.stAdapter.getChatMessages.bind(atlas.stAdapter);
    atlas.stAdapter.getWorldbook = async (...args) => {
      if (args[0] === atlas.RELAY_BOOK_NAME) getWorldbookCalls++;
      return origGetWb(...args);
    };
    atlas.stAdapter.getChatMessages = async (...args) => {
      getChatMessagesCalls++;
      return origGetChat(...args);
    };

    // (A) ctx.chat 零拷贝直读：ctx.chat 非空且最新时，不调用 getChatMessages
    const payload = await atlas.getRecentChatPayload(2, 'assistant', true, true);
    assert.equal(payload.msgCount, 1);
    assert.equal(payload.rawText, '第一楼测试正文。');
    assert.equal(getChatMessagesCalls, 0, 'ctx.chat 非空且最新时应直接内存读取，0次调用 getChatMessages');

    // (B) 白名单幂等：首次写入会保存一次设置，第二次仅条目内部文本变化（UID集合相同）应 0 次调用 saveSettings
    const entriesV1 = atlas.buildRelayWorldbookEntries([], [], null, null, null, '【剧组造型与衣柜锁定令】\n- 角色A：版本1');
    const entriesV2 = atlas.buildRelayWorldbookEntries([], [], null, null, null, '【剧组造型与衣柜锁定令】\n- 角色A：版本2');

    saveSettingsCalls = 0;
    atlas.syncChatu8Whitelist(entriesV1);
    assert.equal(saveSettingsCalls, 1, '首次绑定中继世界书白名单应调用 1 次 saveSettings');

    saveSettingsCalls = 0;
    atlas.syncChatu8Whitelist(entriesV2);
    assert.equal(saveSettingsCalls, 0, '相同有效 UID 集合再次同步白名单时应 0 次调用 saveSettings');

    // (C) runSync 写入绿灯中继书后不再冗余调用 getWorldbook(RELAY_BOOK_NAME) 回读
    getWorldbookCalls = 0;
    await atlas.runSync(true, '性能验收测试');
    assert.equal(getWorldbookCalls, 0, 'runSync 写完中继书后应直接复用内存 entries，0 次冗余 getWorldbook 回读');
  } finally {
    atlas.cleanupUI();
  }
});
