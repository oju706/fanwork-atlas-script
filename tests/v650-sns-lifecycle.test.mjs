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

function makeMockEventSource() {
  const listeners = new Map();
  return {
    listeners,
    on(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
    },
    removeListener(ev, fn) {
      listeners.get(ev)?.delete(fn);
    },
    emit(ev, payload) {
      for (const fn of [...(listeners.get(ev) || [])]) fn(payload);
    },
  };
}

function makeChatu8ImageDom(env, { mesId, link, change = '', requestId = 'req1', collapsed = false }) {
  const chat = env.doc.getElementById('chat') || (() => {
    const c = env.makeEl('div');
    c.id = 'chat';
    env.doc.body.appendChild(c);
    return c;
  })();
  const mes = env.makeEl('div');
  mes.classList.add('mes');
  mes.setAttribute('mesid', String(mesId));
  const btn = env.makeEl('button');
  btn.classList.add('image-tag-button');
  btn.dataset.link = link;
  if (change) btn.dataset.change = change;
  btn.dataset.requestId = requestId;
  const span = env.makeEl('span');
  span.classList.add('st-chatu8-image-span');
  span.dataset.requestId = requestId;
  const container = env.makeEl('div');
  container.classList.add('st-chatu8-image-container');
  const img = env.makeEl('img');
  img.src = 'data:image/png;base64,AAA';
  img.complete = true;
  img.naturalWidth = 832;
  img.naturalHeight = 1216;
  container.appendChild(img);

  if (collapsed) {
    const wrap = env.makeEl('div');
    wrap.classList.add('st-chatu8-collapse-wrapper');
    wrap.dataset.collapsed = 'false';
    const content = env.makeEl('div');
    content.classList.add('st-chatu8-collapse-content');
    content.appendChild(container);
    wrap.appendChild(content);
    span.appendChild(wrap);
  } else {
    span.appendChild(container);
  }

  mes.appendChild(btn);
  mes.appendChild(span);
  chat.appendChild(mes);
  return { mes, btn, span, container, img };
}

test('v650_sns_lifecycle_independent_zero_overhead_and_swipe: 看全文关闭时独立工作、非推文零开销、Swipe隔离与编辑保留原绑定', async () => {
  const es = makeMockEventSource();
  let saveChatCount = 0;
  const chat = [
    {
      name: 'Char',
      mes: '正文段落',
      swipe_id: 0,
      extra: {},
      swipe_info: [{ extra: {} }, { extra: {} }],
    },
  ];
  const env = setupTestDom();
  let activeChatId = 'chat-A';
  globalThis.SillyTavern = {
    getContext: () => ({
      chat,
      characterId: 1,
      chatId: activeChatId,
      eventSource: es,
      eventTypes: {
        CHAT_CHANGED: 'chat_id_changed',
        CHARACTER_MESSAGE_RENDERED: 'character_message_rendered',
        MESSAGE_SWIPED: 'message_swiped',
      },
      saveChat: async () => { saveChatCount++; },
    }),
  };

  const atlas = loadAtlasFresh();
  atlas.Chatu8SnsRuntime.start();
  atlas.Chatu8SnsRuntime.resetStats();

  // 1. 普通非推文响应 -> 零扫描、零挂载、零保存
  es.emit('ch-llm-image-gen-response', {
    id: 'llm_plain',
    success: true,
    result: '<images><image><size>832x1216</size><prompts><scene_composition>plain_art</scene_composition></prompts></image></images>',
  });
  assert.equal(atlas.Chatu8SnsRuntime.hasWork(), false);
  assert.equal(atlas.Chatu8SnsRuntime.getStats().mounts, 0);
  assert.equal(saveChatCount, 0);

  // 2. 失败/测试模式响应 -> 忽略
  es.emit('ch-llm-image-gen-response', {
    id: 'llm_test',
    success: true,
    testMode: true,
    result: '<images><image><prompts><scene_composition>t</scene_composition></prompts><sns_replies>@poster|A|@a|无|刚刚|♡ 1</sns_replies></image></images>',
  });
  assert.equal(atlas.Chatu8SnsRuntime.hasWork(), false);

  // 3. 推文响应到达 + DOM 中出现带 dataset.change 修改的图片 -> 仍按 dataset.link 精确挂载并写入 extra & swipe_info[0]
  const rawXml = `<images><image>
    <size>832x1216</size>
    <prompts><scene_composition>cafe_tweet</scene_composition></prompts>
    <sns_replies>
      @poster|咖啡店主|@cafe_owner|V|2分钟前|500 查看
      @reply|路人A|@p_a|无|1分钟前|@cafe_owner|看起来好好喝|♡ 20
      @reply|路人B|@p_b|无|1分钟前|@cafe_owner|求地址|♡ 15
      @reply|路人C|@p_c|无|刚刚|@cafe_owner|我也想去|♡ 9
      @reply|路人D|@p_d|无|刚刚|@cafe_owner|第四条默认折叠|♡ 5
    </sns_replies>
  </image></images>`;
  es.emit('ch-llm-image-gen-request', { id: 'llm_1' });
  es.emit('ch-llm-image-gen-response', { id: 'llm_1', success: true, result: rawXml });
  assert.equal(atlas.Chatu8SnsRuntime.hasWork(), true);

  const link = 'image###Scene Composition:cafe_tweet, 832x1216;###';
  const { container, img } = makeChatu8ImageDom(env, {
    mesId: 0,
    link,
    change: 'image###Scene Composition:user_edited_prompt, 832x1216;###',
    collapsed: true,
  });
  const ok = atlas.Chatu8SnsRuntime.resolveAndMountImg(img);
  assert.equal(ok, true);
  assert.equal(container.classList.contains('st-chatu8-sns-card'), true);
  assert.equal(container.classList.contains('fg-sns-bound'), true);
  assert.equal(container.getAttribute('data-orient'), 'portrait');
  assert.equal(container.closest('.st-chatu8-collapse-wrapper').classList.contains('fg-sns-collapse'), true);
  assert.equal(img.parentNode, container, '必须保留原始 img 在 container 直属位置，绝不重建或搬离');
  assert.ok(chat[0].extra.fg_sns_replies?.cards?.length === 1);
  assert.equal(chat[0].extra.fg_sns_replies.swipeId, 0);
  assert.ok(chat[0].swipe_info[0].extra.fg_sns_replies?.cards?.length === 1);
  assert.equal(chat[0].swipe_info[1].extra.fg_sns_replies, undefined, '不同 Swipe 必须隔离');

  // v6.5.2 回归 1：切到 Swipe 1 时 readMessageCards 绝不能回退读出 Swipe 0 的评论！
  chat[0].swipe_id = 1;
  assert.deepEqual(atlas.Chatu8SnsStore.readMessageCards(chat[0]), [], 'Swipe 1 不得串读 Swipe 0 评论');
  chat[0].swipe_id = 0;
  assert.equal(atlas.Chatu8SnsStore.readMessageCards(chat[0]).length, 1);

  // v6.5.2 回归 2：验证防抖后 stAdapter.saveChat 真正落盘被调用（修复 snsEpoch !== chatSessionEpoch 静默拦截 Bug）
  await new Promise(r => setTimeout(r, 1050));
  assert.equal(saveChatCount, 1, '绑定推文评论后防抖期满必须真正调用一次 saveChat 落盘');

  // 4. 重复调用不重复挂载，点赞与展开正常工作
  const thread = container.querySelector('.fg-sns-thread');
  assert.ok(thread);
  atlas.Chatu8SnsRuntime.resolveAndMountImg(img);
  assert.equal(container.querySelectorAll('.fg-sns-thread').length, 1);

  // 5. 关闭开关：卸载评论 DOM 与样式、还原图片，但保留 extra 数据
  atlas.Chatu8SnsRuntime.setEnabled(false);
  assert.equal(container.querySelector('.fg-sns-thread'), null);
  assert.equal(container.classList.contains('st-chatu8-sns-card'), false);
  assert.equal(img.parentNode, container);
  assert.equal(chat[0].extra.fg_sns_replies.cards.length, 1);

  // 6. 切聊天后旧请求的延迟响应必须被丢弃
  atlas.Chatu8SnsRuntime.setEnabled(true);
  es.emit('ch-llm-image-gen-request', { id: 'llm_old_chat' });
  activeChatId = 'chat-B';
  atlas.Chatu8SnsRuntime._onChatChanged();
  es.emit('ch-llm-image-gen-response', { id: 'llm_old_chat', success: true, result: rawXml });
  assert.equal(atlas.Chatu8SnsRuntime.getStats().pendingBatches, 0, '切聊天后旧批次必须丢弃');

  // 7. v6.5.1 回归：ch-llm-execute-response + 按钮先落地（尚无 <img>）即提前持久化，后续出图直接从 extra 恢复
  const chatEl = env.doc.getElementById('chat');
  const mes1 = env.makeEl('div');
  mes1.classList.add('mes');
  mes1.setAttribute('mesid', '1');
  chat.push({ name: 'Char', mes: '第二楼', swipe_id: 0, extra: {}, swipe_info: [{ extra: {} }] });
  const btn1 = env.makeEl('button');
  btn1.classList.add('image-tag-button');
  btn1.dataset.link = 'image###Scene Composition:late_img_tweet,832x1216;Character 1 Prompt:1girl|centers:;###';
  btn1.dataset.requestId = 'req_late';
  const span1 = env.makeEl('span');
  span1.classList.add('st-chatu8-image-span');
  span1.dataset.requestId = 'req_late';
  mes1.appendChild(btn1);
  mes1.appendChild(span1);
  chatEl.appendChild(mes1);

  const lateXml = `<images><image><size>832x1216</size><prompts><scene_composition>late_img_tweet,</scene_composition><character_1><prompt>1girl</prompt></character_1></prompts><sns_replies>@poster|晚图|@late|V|刚刚|♡ 7</sns_replies></image></images>`;
  es.emit('ch-llm-execute-request', { id: 'exec_1' });
  es.emit('ch-llm-execute-response', { id: 'exec_1', success: true, result: lateXml });
  atlas.Chatu8SnsRuntime.sweepKnownSnsFloors();
  assert.equal(chat[1].extra.fg_sns_replies?.cards?.length, 1, '按钮落地但图片尚未生成时必须提前持久化评论');
  assert.equal(atlas.Chatu8SnsRuntime.getStats().pendingBatches, 0, '提前绑定后应立即释放待绑定批次');

  // 模拟 30 秒后图片才画出来
  const c1 = env.makeEl('div'); c1.classList.add('st-chatu8-image-container');
  const i1 = env.makeEl('img'); i1.src = 'data:image/png;base64,BBB'; i1.complete = true; i1.naturalWidth = 832; i1.naturalHeight = 1216;
  c1.appendChild(i1); span1.appendChild(c1);
  assert.equal(atlas.Chatu8SnsRuntime.resolveAndMountImg(i1), true);
  assert.ok(c1.querySelector('.fg-sns-thread'));

  atlas.Chatu8SnsRuntime.stop({ restoreDom: true });
  atlas.Chatu8SnsStore.closeSnsDb();
});

test('v650_egg_no_deep_chat_mo_and_no_sns_cross_trigger: 彩蛋已移除#chat深层MO且挂SNS卡不触发彩蛋轮换', async () => {
  const es = makeMockEventSource();
  let moObservedTargets = [];
  const env = setupTestDom();
  const OrigMO = globalThis.MutationObserver;
  globalThis.MutationObserver = class SpyMO {
    constructor(cb) { this.cb = cb; }
    observe(target, opts) { moObservedTargets.push({ target, opts }); }
    disconnect() {}
  };
  globalThis.SillyTavern = {
    getContext: () => ({ chat: [], eventSource: es, eventTypes: {} }),
  };

  try {
    const atlas = loadAtlasFresh();
    await atlas.init();
    const chatEl = env.doc.getElementById('chat');
    const badChatDeepMo = moObservedTargets.filter(x =>
      (x.target === chatEl || x.target?.id === 'chat') && x.opts?.subtree === true
    );
    assert.equal(badChatDeepMo.length, 0, '禁止在 #chat 挂载任何 subtree: true MutationObserver');
    atlas.cleanupUI();
  } finally {
    globalThis.MutationObserver = OrigMO;
  }
});
