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

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon']);

function matchSingleToken(el, tok) {
  if (!el || el.nodeType !== 1 || !tok) return false;
  const s = tok.trim();
  if (!s) return false;
  if (s.startsWith('#') && !s.includes('.') && !s.includes('[')) return el.id === s.slice(1);
  for (const m of s.matchAll(/\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g)) {
    const actual = el.getAttribute(m[1]);
    if (actual === null || (m[2] !== undefined && actual !== m[2])) return false;
  }
  const stripped = s.replace(/\[[^\]]+\]/g, '');
  if (!stripped) return true;
  const idm = stripped.match(/#([a-zA-Z0-9_-]+)/);
  if (idm && el.id !== idm[1]) return false;
  for (const cm of stripped.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
    if (!el.classList.contains(cm[1])) return false;
  }
  const tag = stripped.split(/[#.\[]/)[0].trim();
  return !tag || tag === '*' || el.tagName === tag.toUpperCase();
}

function matchSelector(el, selGroup) {
  for (const raw of String(selGroup || '').split(',')) {
    const s = raw.trim();
    if (!s) continue;
    if (s.startsWith('body > ')) {
      if (el.parentNode && el.parentNode.tagName === 'BODY' && matchSingleToken(el, s.slice(7))) return true;
      continue;
    }
    if (s.includes(' ')) {
      const segs = s.split(/\s+/).filter(Boolean);
      if (!matchSingleToken(el, segs[segs.length - 1])) continue;
      let cur = el.parentNode;
      let si = segs.length - 2;
      while (cur && si >= 0) {
        if (matchSingleToken(cur, segs[si])) si--;
        cur = cur.parentNode;
      }
      if (si < 0) return true;
      continue;
    }
    if (matchSingleToken(el, s)) return true;
  }
  return false;
}

function createDomNode(tag = 'div', ownerDoc = null) {
  const attrs = new Map();
  const classes = new Set();
  const listeners = new Map();
  const children = [];
  let rawHtml = '';
  const node = {
    nodeType: 1,
    tagName: String(tag || 'div').toUpperCase(),
    id: '',
    value: '',
    checked: false,
    disabled: false,
    textContent: '',
    selectionStart: 0,
    selectionEnd: 0,
    scrollTop: 0,
    scrollHeight: 200,
    clientHeight: 100,
    parentNode: null,
    isConnected: true,
    dataset: {},
    style: { display: '', top: '', left: '', width: '', height: '', transform: '', setProperty() {} },
    children,
    _listeners: listeners,
    get firstChild() { return children[0] || null; },
    get className() { return Array.from(classes).join(' '); },
    set className(v) {
      classes.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
    },
    get innerHTML() { return rawHtml; },
    set innerHTML(val) {
      rawHtml = String(val || '');
      children.length = 0;
      if (!rawHtml.trim()) return;
      const stack = [node];
      const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g;
      let m;
      while ((m = tagRe.exec(rawHtml)) !== null) {
        const isClose = m[1] === '/';
        const t = m[2].toLowerCase();
        const attrStr = m[3] || '';
        if (isClose) { if (stack.length > 1) stack.pop(); continue; }
        const el = createDomNode(t, ownerDoc);
        for (const am of attrStr.matchAll(/([a-zA-Z0-9_:-]+)(?:="([^"]*)")?/g)) {
          if (am[1] === '/') continue;
          const v = am[2] !== undefined ? am[2] : '';
          el.setAttribute(am[1], v);
          if (am[1] === 'value') el.value = v;
          if (am[1] === 'checked') el.checked = true;
          if (am[1] === 'disabled') el.disabled = true;
        }
        stack[stack.length - 1].appendChild(el);
        if (!VOID_TAGS.has(t) && !/\/\s*$/.test(attrStr)) stack.push(el);
      }
    },
    classList: {
      add: (...cs) => cs.forEach((c) => c && classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      toggle: (c, force) => {
        const next = force === undefined ? !classes.has(c) : Boolean(force);
        if (next) classes.add(c); else classes.delete(c);
        return next;
      },
      contains: (c) => classes.has(c),
    },
    contains(other) {
      for (let c = other; c; c = c.parentNode) if (c === node) return true;
      return false;
    },
    setAttribute(k, v) {
      const sv = String(v);
      attrs.set(k, sv);
      if (k === 'id') node.id = sv;
      if (k === 'class') node.className = sv;
      if (k.startsWith('data-')) node.dataset[k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase())] = sv;
    },
    getAttribute(k) { return k === 'id' ? (node.id || null) : (attrs.has(k) ? attrs.get(k) : null); },
    removeAttribute(k) { attrs.delete(k); },
    appendChild(child) {
      if (!child) return child;
      if (child.parentNode && child.parentNode.removeChild) child.parentNode.removeChild(child);
      child.parentNode = node;
      child.isConnected = node.isConnected;
      children.push(child);
      return child;
    },
    insertBefore(child, refNode) {
      const idx = refNode ? children.indexOf(refNode) : -1;
      if (idx < 0) return node.appendChild(child);
      child.parentNode = node;
      child.isConnected = node.isConnected;
      children.splice(idx, 0, child);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) { children.splice(idx, 1); child.parentNode = null; }
      return child;
    },
    remove() {
      if (node.parentNode && node.parentNode.removeChild) node.parentNode.removeChild(node);
      node.isConnected = false;
    },
    focus() { if (ownerDoc) ownerDoc.activeElement = node; },
    blur() { if (ownerDoc && ownerDoc.activeElement === node) ownerDoc.activeElement = null; },
    setSelectionRange(s, e) { node.selectionStart = s; node.selectionEnd = e; },
    setRangeText(rep, start, end) {
      const cur = String(node.value || '');
      node.value = cur.slice(0, start) + rep + cur.slice(end);
      node.selectionStart = node.selectionEnd = start + rep.length;
    },
    getBoundingClientRect: () => ({ top: 40, left: 20, right: 370, bottom: 520, width: 350, height: 480 }),
    addEventListener(type, fn, opts) {
      if (!listeners.has(type)) listeners.set(type, []);
      const list = listeners.get(type);
      const entry = { fn, signal: opts && opts.signal ? opts.signal : null };
      if (entry.signal) {
        if (entry.signal.aborted) return;
        entry.signal.addEventListener('abort', () => { const i = list.indexOf(entry); if (i >= 0) list.splice(i, 1); });
      }
      list.push(entry);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      const idx = list ? list.findIndex((e) => e.fn === fn) : -1;
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(ev) {
      if (!ev.target) ev.target = node;
      let stopped = false;
      const origStop = ev.stopPropagation;
      ev.stopPropagation = () => { stopped = true; if (typeof origStop === 'function') origStop.call(ev); };
      for (let cur = node; cur; cur = cur.parentNode) {
        for (const item of ((cur._listeners && cur._listeners.get(ev.type)) || []).slice()) {
          if (!item.signal || !item.signal.aborted) item.fn.call(cur, ev);
        }
        if (!ev.bubbles || stopped) break;
      }
      return !ev.defaultPrevented;
    },
    matches: (sel) => matchSelector(node, sel),
    closest(sel) {
      for (let cur = node; cur && cur.nodeType === 1; cur = cur.parentNode) if (matchSelector(cur, sel)) return cur;
      return null;
    },
    querySelector: (sel) => node.querySelectorAll(sel)[0] || null,
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => { for (const ch of n.children || []) { if (matchSelector(ch, sel)) out.push(ch); walk(ch); } };
      walk(node);
      return out;
    },
  };
  return node;
}

function createTestEnvironment(opts = {}) {
  const localMap = opts.localMap || new Map();
  const sessionMap = opts.sessionMap || new Map();
  const makeStorage = (map) => ({
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  });
  const doc = {
    activeElement: null,
    documentElement: null,
    head: null,
    body: null,
    createElement: (t) => createDomNode(t, doc),
    getElementById: (id) => doc.documentElement.querySelector(`#${id}`) || null,
    querySelector: (sel) => doc.documentElement.querySelector(sel) || null,
    querySelectorAll: (sel) => doc.documentElement.querySelectorAll(sel),
    addEventListener: (type, fn, o) => doc.body.addEventListener(type, fn, o),
    removeEventListener: (type, fn) => doc.body.removeEventListener(type, fn),
  };
  doc.documentElement = createDomNode('html', doc);
  doc.head = createDomNode('head', doc);
  doc.body = createDomNode('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  class FakeEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.bubbles = Boolean(init.bubbles);
      this.isComposing = Boolean(init.isComposing);
      this.key = init.key || '';
      this.defaultPrevented = false;
      this.target = null;
    }
    preventDefault() { this.defaultPrevented = true; }
    stopPropagation() {}
  }

  const winListeners = new Map();
  globalThis.addEventListener = (type, fn, o) => {
    if (!winListeners.has(type)) winListeners.set(type, []);
    winListeners.get(type).push({ fn, signal: o && o.signal ? o.signal : null });
  };
  globalThis.removeEventListener = (type, fn) => {
    const list = winListeners.get(type);
    const i = list ? list.findIndex((e) => e.fn === fn) : -1;
    if (i >= 0) list.splice(i, 1);
  };
  globalThis.window = globalThis;
  globalThis.innerWidth = opts.innerWidth || 1280;
  globalThis.innerHeight = opts.innerHeight || 820;
  globalThis.Event = FakeEvent;
  globalThis.localStorage = makeStorage(localMap);
  globalThis.sessionStorage = makeStorage(sessionMap);
  globalThis.document = doc;
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  if (opts.stContext) globalThis.SillyTavern = { getContext: () => opts.stContext };
  else delete globalThis.SillyTavern;
  globalThis.fetch = opts.fetch || (async () => ({ ok: false, status: 404 }));
  globalThis.createOrReplaceWorldbook = opts.createOrReplaceWorldbook || (async () => {});
  globalThis.getWorldbook = opts.getWorldbook || (async () => []);

  const modPath = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[modPath];
  return { atlas: require(modPath), doc, localMap, sessionMap, FakeEvent };
}

test('v5.9.1 BUG-1.2: VM 真实执行 INJECTED_SCAN_WORKER_SRC 与主线程 scanTextForMatches 对拍（含年份中点皮肤、括号皮肤、限定简称与原型链防护）', () => {
  const { atlas } = createTestEnvironment();
  assert.equal(typeof atlas.INJECTED_SCAN_WORKER_SRC, 'string');
  assert.ok(atlas.INJECTED_SCAN_WORKER_SRC.includes('\\d{4})$/i.test(midDotTailS)'), '注入的 Worker 源码必须保留 \\d{4} 反斜杠');

  const pack = {
    version: 'parity-v591',
    volumes: ['FGO', '原神', '原型测试'],
    workMeta: {
      fate_grand_order: ['game', '二次元手游', 2015, '命运-冠位指定'],
      genshin_impact: ['game', '二次元手游', 2020, '原神'],
      constructor: ['other', '测试', 2024, '构造器作品'],
    },
    scopeAliases: {
      fate_grand_order: { '玛修': ['学妹'] },
      constructor: { '原型角色': ['原宝'] },
    },
    records: [
      ['玛修', ['玛修'], ['命运-冠位指定'], '角色的tag是mash_kyrielight，作品名是fate_grand_order。', 0, 0, 'mash_kyrielight', 'fate_grand_order'],
      ['玛修·2025', ['玛修', '玛修·2025'], ['命运-冠位指定', '2025新年'], '角色的tag是mash_2025，作品名是fate_grand_order。', 0, 0, 'mash_2025', 'fate_grand_order'],
      ['芙宁娜', ['芙宁娜'], ['原神'], '角色的tag是furina_(genshin_impact)，作品名是genshin_impact。', 0, 1, 'furina_(genshin_impact)', 'genshin_impact'],
      ['芙宁娜（礼服）', ['芙宁娜'], ['原神', '礼服'], '角色的tag是furina_dress，作品名是genshin_impact。', 0, 1, 'furina_dress', 'genshin_impact'],
      ['原型角色', ['原型角色'], ['构造器作品'], '角色的tag是proto_char，作品名是constructor。', 0, 2, 'proto_char', 'constructor'],
    ],
    outfits: [],
  };
  atlas.buildIndex(pack);
  const scopeWorks = ['fate_grand_order', 'genshin_impact', 'constructor'];
  atlas.setScopeWorks(scopeWorks);
  atlas.setScopeMode('only');
  atlas.setScopeSingleTrigger(true);

  const outbox = [];
  const workerSandbox = {
    self: { onmessage: null, postMessage: (m) => outbox.push(m) },
    performance, TextDecoder, Uint8Array, Uint32Array, Int32Array, Map, Set, RegExp, Array, String, Number, Boolean, Math, JSON,
  };
  vm.runInNewContext(atlas.INJECTED_SCAN_WORKER_SRC, workerSandbox, { filename: 'injected-scan-worker.js' });

  const recs = atlas.getRecords();
  const initBytes = new TextEncoder().encode(JSON.stringify({
    recs: recs.map((r) => [r[0], r[1], r[2], r[4] || 0, r[5] || 0]),
    wtags: recs.map((r) => r[7]),
    cids: recs.map((r) => atlas.computeCanonicalId(r)),
    volNames: pack.volumes,
    uniqueBase: [],
  }));
  workerSandbox.self.onmessage({ data: { type: 'initBuf', buf: initBytes.buffer } });
  assert.equal(outbox[0]?.type, 'ready');

  const scopeExtraEntries = Array.from(atlas.getScopeExtraMap(scopeWorks).entries());
  const scopeWorkCns = ['命运-冠位指定', '原神', '构造器作品'];
  const cases = [
    '迦勒底走廊里，玛修端着热茶走了过来。',
    '在2025新年庆典上，玛修换上了新装。',
    '学妹和原宝正看着身穿礼服的芙宁娜。',
  ];
  for (const text of cases) {
    const mainHits = atlas.scanTextForMatches(text);
    outbox.length = 0;
    workerSandbox.self.onmessage({
      data: { type: 'scan', id: 1, text, scopeWorks, scopeWorkCns, scopeMode: 'only', scopeSingleTrigger: true, scopeExtraEntries, blockedIds: [], smartSkinFilter: true },
    });
    assert.deepEqual(
      JSON.parse(JSON.stringify((outbox[0]?.hits || []).map((h) => ({ idx: h.idx, name: h.name, keys: h.matchedKeys })))),
      mainHits.map((h) => ({ idx: h.idx, name: h.name, keys: h.matchedKeys })),
      `Worker 与主线程在文本「${text}」上的命中必须 100% 一致`,
    );
  }
  assert.deepEqual(atlas.scanTextForMatches(cases[0]).map((h) => h.name), ['玛修']);
});

test('v5.9.1 BUG-1.1: 摸鱼台沙盒生图绕过 PreGenGate 不触发脏落盘 + 借用期延后 saveSettings + 崩溃 sessionStorage 开机自愈', async () => {
  const sessionMap = new Map();
  let saveCallsWhileDirty = 0;
  let totalSaveCalls = 0;
  const listeners = new Map();
  const chatu8Conf = {
    mode: 'novelai',
    yusheid_novelai: '默认清透',
    yushe: { '默认清透': { fixedPrompt: 'masterpiece', fixedPrompt_end: '', negativePrompt: 'lowres' } },
    promptTriggersEnabled: true,
    novelai_steps: '28',
    nai3Width: 832,
    nai3Height: 1216,
    novelaiApi: 'pst-secret-key',
    worldBookConfig: { worldEntryStateVersion: 3, savedSelections: {}, worldBookSelections: {}, savedEntrySelections: {}, worldEntrySelections: {} },
  };

  let receivedGenPayload = null;
  let atlasRef = null;
  const stCtx = {
    chat: [{ is_user: false, mes: '芙宁娜站在海边。' }],
    extensionSettings: { 'st-chatu8': chatu8Conf },
    eventSource: {
      on(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(fn); },
      removeListener(ev, fn) { const arr = listeners.get(ev) || []; const i = arr.indexOf(fn); if (i >= 0) arr.splice(i, 1); },
      async emit(ev, payload) {
        if (ev === 'generate-image-request') {
          receivedGenPayload = payload;
          atlasRef.syncChatu8Whitelist([]);
          for (const fn of (listeners.get('generate-image-response') || []).slice()) {
            fn({ id: payload.id, success: true, imageData: 'data:image/png;base64,iVBORw0KGgo=' });
          }
        }
      },
    },
    saveSettingsDebounced() {
      totalSaveCalls++;
      if (
        chatu8Conf.yusheid_novelai === '__fg_moyutai_tmp__' ||
        Object.prototype.hasOwnProperty.call(chatu8Conf.yushe, '__fg_moyutai_tmp__') ||
        chatu8Conf.promptTriggersEnabled === false ||
        chatu8Conf.novelai_steps === '36'
      ) {
        saveCallsWhileDirty++;
      }
    },
  };

  const { atlas } = createTestEnvironment({ stContext: stCtx, sessionMap });
  atlasRef = atlas;
  await atlas.init();
  atlas.buildIndex({
    version: 'sb-v591',
    volumes: ['原神'],
    records: [['芙宁娜', ['芙宁娜'], ['原神'], '角色的tag是furina，作品名是genshin_impact。', 0, 0, 'furina', 'genshin_impact']],
    outfits: [],
  });

  assert.equal(Boolean(stCtx.eventSource.emit.__fgPreGenWrapped), true, 'init 后应挂载 installChatu8PreGenGate');
  atlas.scheduleSync(5000, '模拟聊天区待同步防抖');

  const mState = atlas.moyutaiGetState();
  mState.customExtraPrompt = '1girl, ocean, sunset';
  mState.sandbox.mode = 'custom';
  mState.sandbox.fixedPrompt = 'custom_sandbox_style';
  mState.sandbox.disablePromptTriggers = true;
  mState.sandbox.naiSteps = '36';

  await atlas.moyutaiTriggerGenerate();
  atlas.cleanupUI();

  assert.ok(receivedGenPayload);
  assert.equal(receivedGenPayload.__fgMoyutaiSandboxReq, true);
  assert.equal(Object.keys(receivedGenPayload).includes('__fgMoyutaiSandboxReq'), false, '标记必须为非枚举属性');
  assert.equal(saveCallsWhileDirty, 0, '沙盒借用期间严禁把临时覆写参数落盘');
  assert.ok(totalSaveCalls >= 1, '沙盒还原后应自动补执行被延后的 saveSettingsDebounced');
  assert.equal(chatu8Conf.yusheid_novelai, '默认清透');
  assert.equal(chatu8Conf.yushe.__fg_moyutai_tmp__, undefined);
  assert.equal(chatu8Conf.promptTriggersEnabled, true);
  assert.equal(chatu8Conf.novelai_steps, '28');
  assert.equal(sessionMap.has('fg_moyutai_crash_guard_v1'), false);

  // 模拟生图中途崩溃未执行 restore()，重启实例验证开机自愈
  atlas.moyutaiApplyChatu8SandboxOverrides(chatu8Conf, {
    mode: 'custom', fixedPrompt: 'crashed_tmp_style', fixedPromptEnd: '', negativePrompt: '', disablePromptTriggers: true, naiSteps: '40',
  }, 'comfyui');
  assert.equal(chatu8Conf.mode, 'comfyui');
  assert.ok(chatu8Conf.yushe.__fg_moyutai_tmp__);
  assert.equal(sessionMap.has('fg_moyutai_crash_guard_v1'), true);

  const reboot = createTestEnvironment({ stContext: stCtx, sessionMap });
  await reboot.atlas.init();
  reboot.atlas.cleanupUI();
  assert.equal(chatu8Conf.mode, 'novelai');
  assert.equal(chatu8Conf.yushe.__fg_moyutai_tmp__, undefined);
  assert.equal(chatu8Conf.promptTriggersEnabled, true);
  assert.equal(chatu8Conf.novelai_steps, '28');
  assert.equal(sessionMap.has('fg_moyutai_crash_guard_v1'), false);
});

test('v5.9.1 BUG-1.3 & PERF-2.2: 3,000 套服装 outfit2Gram 与全表遍历 100% 等价 + 楼层头绝不误触 + 正则单次合并洗词与互斥/焦点避让', async () => {
  let regexCallCount = 0;
  let concurrentActive = 0;
  let maxConcurrent = 0;
  const stCtx = {
    chat: [
      { is_user: false, mes: '开场致辞' },
      { is_user: true, mes: '你好' },
      { is_user: false, mes: '<think>推理过程</think>少女换上了洁白的白衬衫与百褶裙。' },
    ],
    extensionSettings: {
      'st-chatu8': {
        log: false,
        worldBookConfig: { worldEntryStateVersion: 3, savedSelections: {}, worldBookSelections: {}, savedEntrySelections: {}, worldEntrySelections: {} },
      },
    },
    eventSource: {
      _handlers: new Map(),
      on(ev, fn) { if (!this._handlers.has(ev)) this._handlers.set(ev, []); this._handlers.get(ev).push(fn); },
      removeListener(ev, fn) { const list = this._handlers.get(ev) || []; const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); },
      emit(ev, data) {
        if (ev === 'regex-st-chatu8-test-message') {
          regexCallCount++;
          concurrentActive++;
          if (concurrentActive > maxConcurrent) maxConcurrent = concurrentActive;
          setTimeout(() => {
            concurrentActive--;
            const cleaned = String(data.message || '').replace(/<think>[\s\S]*?<\/think>/g, '');
            for (const fn of (this._handlers.get('regex-st-chatu8-result-message') || []).slice()) fn({ id: data.id, message: cleaned });
          }, 15);
        }
      },
    },
    saveSettingsDebounced() {},
  };

  const { atlas, doc } = createTestEnvironment({ stContext: stCtx });
  const origInput = doc.createElement('textarea');
  origInput.id = 'ch-regex-test-original-text';
  origInput.value = 'user_typing_regex_sample';
  const resInput = doc.createElement('textarea');
  resInput.id = 'ch-regex-test-result-text';
  resInput.value = 'user_regex_result';
  doc.body.appendChild(origInput);
  doc.body.appendChild(resInput);

  const outfits = [
    ['陷阱开场服', ['开场白'], [], '服装的tag是trap_opening', 0, 'trap_work', '特殊', '陷阱作品'],
    ['陷阱玩家服', ['玩家输入', 'AI输出'], [], '服装的tag是trap_role', 0, 'trap_work', '特殊', '陷阱作品'],
    ['单字铠', ['铠'], ['重装'], '服装的tag是single_armor', 0, 'w_armor', '铠甲', '重装作品'],
    ['经典白衬衫', ['白衬衫', '百褶裙'], [], '服装的tag是white_shirt', 0, 'generic', '日常', '通用'],
    ['整词 maid', ['maid'], [], '服装的tag是maid_en', 2, 'generic', '女仆', '通用'],
    ['区分大小写 JK', ['JK'], [], '服装的tag是jk_cs', 1, 'generic', '校服', '通用'],
  ];
  const fatPrefixes = ['泳装', '女仆', '礼服', '校服', '旗袍', '婚纱'];
  for (let i = 0; i < 3000; i++) {
    const pf = fatPrefixes[i % fatPrefixes.length];
    const c1 = String.fromCharCode(97 + (i % 26));
    const c2 = String.fromCharCode(97 + (Math.floor(i / 26) % 26));
    outfits.push([
      `${pf}测试款_${i}`,
      [`${pf}编号${i}`, `${c1}${c2}_outfit_${i}`],
      i % 5 === 0 ? [`sec_${i}`] : [],
      `服装的tag是outfit_tag_${i}`,
      0,
      `work_${i % 20}`,
      pf,
      `作品_${i % 20}`,
    ]);
  }

  atlas.buildIndex({
    version: 'outfit-2gram-v591',
    volumes: ['通用'],
    records: [['测试角色', ['测试角色'], ['通用'], '角色的tag是test_char，作品名是generic。', 0, 0, 'test_char', 'generic']],
    outfits,
  });
  assert.ok(atlas.getOutfit2Gram().size > 100, '应成功构建 outfit2Gram 倒排索引');

  const referenceLinearOutfitScan = (text) => {
    const tl = text.toLowerCase();
    const out = [];
    for (let i = 0; i < outfits.length; i++) {
      const o = outfits[i];
      const flags = o[4] || 0;
      const mk = (o[1] || []).filter((k) => k && atlas.matchSingleKey(k, text, tl, Boolean(flags & 1), Boolean(flags & 2)));
      if (!mk.length) continue;
      if ((o[2] || []).length > 0 && !(o[2] || []).some((s) => s && atlas.matchSingleKey(s, text, tl, false, false))) continue;
      out.push({ idx: i, name: o[0], matchedKeys: mk });
    }
    return out;
  };

  for (const txt of [
    '少女穿着白衬衫和泳装编号2999走在海滩上，远处有mermaid雕塑与jk制服海报。',
    '重装骑士披着铠，旁边是 a real maid wearing JK uniform and 女仆编号1500 with sec_1500!',
    '完全无关的普通对话内容，没有任何服装命中。',
    '旗袍编号2998 与 泳装编号0 同时出场（泳装编号0 需 sec_0 才能命中）。',
    '泳装编号0 搭配 sec_0 辅助词满足条件！',
  ]) {
    assert.deepEqual(
      atlas.scanTextForOutfits(txt).map((h) => ({ idx: h.idx, name: h.name, matchedKeys: h.matchedKeys })),
      referenceLinearOutfitScan(txt),
    );
  }

  atlas.setOutfitAutoTrigger(true);
  regexCallCount = 0;
  await atlas.runSync(true, '测试服装不扫楼层头');
  assert.equal(regexCallCount, 1, '单次 runSync 仅调用 1 次 cleanViaChatu8Regex');
  assert.deepEqual(atlas.getLastMatchedOutfits().map((o) => o.name), ['经典白衬衫']);

  const [r1, r2] = await Promise.all([
    atlas.cleanViaChatu8Regex('<think>A</think>正文1'),
    atlas.cleanViaChatu8Regex('<think>B</think>正文2'),
  ]);
  assert.equal(maxConcurrent, 1, '并发调用必须通过单飞互斥串行执行');
  assert.equal(r1.text, '正文1');
  assert.equal(r2.text, '正文2');
  assert.equal(origInput.value, 'user_typing_regex_sample');

  origInput.focus();
  const prevCount = regexCallCount;
  const rFocus = await atlas.cleanViaChatu8Regex('<think>思考</think>焦点避让正文');
  assert.equal(regexCallCount, prevCount, '用户在正则框打字时必须避让');
  assert.equal(rFocus.skippedFocus, true);
  assert.equal(rFocus.text, '焦点避让正文');
  assert.equal(origInput.value, 'user_typing_regex_sample');
  origInput.blur();
});

test('v5.9.1 PERF-2.3: 摸鱼台角色检索突破 45,000 与同首字 400 硬截断（60,005 角色全量秒搜 + DIY 热更新即时生效）', () => {
  const { atlas } = createTestEnvironment();
  const records = [];
  for (let i = 0; i < 60004; i++) {
    const prefix = i < 600 ? '阿斯路人' : '角色';
    records.push([`${prefix}_${i}`, [`${prefix}_${i}`], ['大型测试作品'], `角色的tag是char_tag_${i}，作品名是mega_work。`, 0, 0, `char_tag_${i}`, 'mega_work']);
  }
  records.push([
    '阿斯特莉亚_终极尾项',
    ['阿斯特莉亚_终极尾项', '星辉尾姬'],
    ['大型测试作品'],
    '角色的tag是astrea_tail_60004_(mega_work)，作品名是mega_work。',
    0, 0, 'astrea_tail_60004_(mega_work)', 'mega_work',
  ]);
  atlas.buildIndex({ version: 'mega-60k-v591', volumes: ['大型测试作品'], records, outfits: [] });

  assert.ok(atlas.moyutaiSearchAtlasCharsFast('阿斯特莉亚', 10).some((h) => h.idx === 60004));
  assert.ok(atlas.moyutaiSearchAtlasCharsFast('终极尾项', 10).some((h) => h.idx === 60004));
  assert.ok(atlas.moyutaiSearchAtlasCharsFast('tail_60004', 10).some((h) => h.idx === 60004));

  atlas.buildIndex({
    version: 'mega-60k-v591-diy',
    volumes: ['大型测试作品'],
    records: records.map((r, i) => (i === 60004 ? ['阿斯特莉亚_同长热改', ['专属热改别名XYZ'], r[2], r[3], 0, 0, r[6], r[7]] : r)),
    outfits: [],
  });
  const hitDiy = atlas.moyutaiSearchAtlasCharsFast('专属热改别名XYZ', 5);
  assert.equal(hitDiy.length, 1);
  assert.equal(hitDiy[0].idx, 60004);
});

test('v5.9.1 BUG-1.4 & PERF-2.5: 双语面板 CSS 变量 100% 闭合定义 + 手机收起保留撤销栈 + 中文输入法 isComposing 不毁输入框', async () => {
  const biSrc = fs.readFileSync(path.join(ROOT, 'src', 'integrations', 'chatu8-bilingual.js'), 'utf8');
  const usedVars = new Set(Array.from(biSrc.matchAll(/var\((--bi-[a-zA-Z0-9_-]+)/g), (m) => m[1]));
  const definedVars = new Set(Array.from(biSrc.matchAll(/(--bi-[a-zA-Z0-9_-]+)\s*:/g), (m) => m[1]));
  for (const v of ['--bi-bd', '--bi-card', '--bi-accent-bg', '--bi-accent-tx']) assert.ok(definedVars.has(v));
  for (const uv of usedVars) assert.ok(definedVars.has(uv), `未定义 CSS 变量: ${uv}`);
  assert.ok(biSrc.includes('#fg_chatu8_bi_host.is-dark'));

  const { atlas, doc, FakeEvent } = createTestEnvironment({ innerWidth: 390, innerHeight: 780 });
  atlas.tagBankParseData({
    schema: 2,
    categories: ['自然'],
    tags: [['1girl', '1个女孩', 0, 1000, 0, 'c'], ['blue sky', '蓝天', 0, 900, 0, 'c'], ['clouds', '云朵', 0, 850, 0, 'c'], ['smile', '微笑', 0, 800, 0, 'c']],
  });

  const backdrop = doc.createElement('div');
  backdrop.className = 'st-chatu8-edit-backdrop';
  const dialog = doc.createElement('div');
  dialog.className = 'st-chatu8-edit-dialog';
  const header = doc.createElement('div');
  header.className = 'st-chatu8-dialog-header';
  const textarea = doc.createElement('textarea');
  textarea.id = 'st-chatu8-edit-input';
  textarea.className = 'st-chatu8-edit-input';
  textarea.value = '1girl, blue sky, smile';
  dialog.appendChild(header);
  dialog.appendChild(textarea);
  backdrop.appendChild(dialog);
  doc.body.appendChild(backdrop);

  atlas.startChatu8BilingualObserver();
  const triggerBtn = header.querySelector('.fg-c8bi-trigger');
  assert.ok(triggerBtn);

  triggerBtn.dispatchEvent(new FakeEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 15));
  let panel = doc.querySelector('.fg-c8bi-panel');
  assert.ok(panel);

  panel.querySelector('[data-bi-toggle-ins]').dispatchEvent(new FakeEvent('click', { bubbles: true }));
  const insInpBefore = panel.querySelector('#fg_c8bi_ins_q');
  assert.ok(insInpBefore);
  insInpBefore.dispatchEvent(new FakeEvent('compositionstart'));
  insInpBefore.value = 'yun';
  insInpBefore.dispatchEvent(new FakeEvent('input', { isComposing: true }));
  assert.equal(panel.querySelector('#fg_c8bi_ins_q'), insInpBefore, 'IME 组词期间不得销毁输入框');
  insInpBefore.value = 'clouds';
  insInpBefore.dispatchEvent(new FakeEvent('compositionend'));
  assert.equal(panel.querySelector('#fg_c8bi_ins_q'), insInpBefore);

  panel.querySelector('[data-bi-ins-commit]').dispatchEvent(new FakeEvent('click', { bubbles: true }));
  assert.equal(textarea.value, '1girl, blue sky, smile, clouds');

  // 手机端退出插词模式并点击胶囊定位（触发 closePanel 收起面板）
  panel.querySelector('[data-bi-toggle-ins]').dispatchEvent(new FakeEvent('click', { bubbles: true }));
  panel.querySelector('[data-bi-loc-s]').dispatchEvent(new FakeEvent('click', { bubbles: true }));
  assert.equal(doc.querySelector('.fg-c8bi-panel'), null);

  // 重开面板验证撤销栈保留并可无损回退
  triggerBtn.dispatchEvent(new FakeEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 15));
  panel = doc.querySelector('.fg-c8bi-panel');
  const undoBtn = panel.querySelector('[data-bi-undo]');
  assert.ok(undoBtn, '手机端收起抽屉后重开必须保留撤销栈');
  undoBtn.dispatchEvent(new FakeEvent('click', { bubbles: true }));
  assert.equal(textarea.value, '1girl, blue sky, smile');
});

test('v5.9.1 5.1-3: 摸鱼台积木分槽精修模式（editingBlockCgIdx >= 0）安全插词精准写入 charGroups[gi] 不污染主块', () => {
  const { atlas } = createTestEnvironment();
  const blk = atlas.moyutaiCreateBlock({
    kind: 'scene',
    title: '双人互动测试块',
    tagsText: '2girls, classroom',
    origTagsText: '2girls, classroom',
    charGroups: ['girl, standing', 'girl, sitting'],
    origCharGroups: ['girl, standing', 'girl, sitting'],
  });
  const r1 = atlas.moyutaiInsertTokenIntoBlock(blk, 'smiling', { cgIdx: 1, pos: 'end' });
  assert.equal(r1.ok, true);
  assert.equal(r1.isSlot, true);
  assert.equal(blk.charGroups[1], 'girl, sitting, smiling');
  assert.equal(blk.charGroups[0], 'girl, standing');
  assert.equal(blk.tagsText, '2girls, classroom');

  const r0 = atlas.moyutaiInsertTokenIntoBlock(blk, 'ponytail', { cgIdx: 0, pos: 'start' });
  assert.equal(r0.ok, true);
  assert.equal(blk.charGroups[0], 'ponytail, girl, standing');

  const rm = atlas.moyutaiInsertTokenIntoBlock(blk, 'sunlight', { cgIdx: null, pos: 'end' });
  assert.equal(rm.ok, true);
  assert.equal(rm.isSlot, false);
  assert.equal(blk.tagsText, '2girls, classroom, sunlight');
});

test('v5.9.1 BUG-1.9: 图鉴暂停（enabled = false）时同步释放 st-chatu8 自动接管条目与 fg-auto，严格保留 always 与手动固定', async () => {
  const worldBookConfig = {
    worldEntryStateVersion: 3,
    savedSelections: {},
    worldBookSelections: {},
    savedEntrySelections: {},
    worldEntrySelections: {},
    worldbookEntryStates: { '外部世界书::99': 'always' },
  };
  const chatu8Conf = {
    worldbookEntryStates: { user_keep_always: 'always', stale_auto_item: 'fg-auto' },
    worldBookConfig,
  };
  let latestRelayEntries = [];
  const stCtx = {
    chat: [{ is_user: false, mes: '开场' }, { is_user: false, mes: '芙宁娜与那维莱特一起出现在歌剧院。' }],
    extensionSettings: { 'st-chatu8': chatu8Conf },
    saveSettingsDebounced() {},
  };
  const { atlas } = createTestEnvironment({
    stContext: stCtx,
    createOrReplaceWorldbook: async (_n, entries) => { latestRelayEntries = entries; },
    getWorldbook: async () => latestRelayEntries,
  });
  atlas.buildIndex({
    version: 'pause-v591',
    volumes: ['原神'],
    records: [
      ['芙宁娜', ['芙宁娜'], ['原神'], '角色的tag是furina，作品名是genshin_impact。', 0, 0, 'furina', 'genshin_impact'],
      ['那维莱特', ['那维莱特'], ['原神'], '角色的tag是neuvillette，作品名是genshin_impact。', 0, 0, 'neuvillette', 'genshin_impact'],
    ],
    outfits: [],
  });

  const relayName = atlas.RELAY_BOOK_NAME;
  atlas.setPinnedIds([atlas.computeCanonicalId(atlas.getRecords()[0])]);
  await atlas.runSync(true, '运行态扫描');
  assert.deepEqual(worldBookConfig.worldEntrySelections[relayName], { '0': false, '1': 'always', '2': true });

  worldBookConfig.worldbookEntryStates[`${relayName}::2`] = 'fg-auto';
  atlas.setEnabled(false);
  await atlas.runSync(false, '暂停自动扫描');

  assert.deepEqual(atlas.getLastMatched().map((m) => m.name), ['芙宁娜']);
  assert.deepEqual(worldBookConfig.worldEntrySelections[relayName], { '0': false, '1': 'always' });
  assert.equal(worldBookConfig.worldbookEntryStates[`${relayName}::2`], undefined);
  assert.equal(chatu8Conf.worldbookEntryStates.stale_auto_item, undefined);
  assert.equal(worldBookConfig.worldbookEntryStates['外部世界书::99'], 'always');
  assert.equal(chatu8Conf.worldbookEntryStates.user_keep_always, 'always');
});

test('v5.9.2 五项红线防护守恒与四方版本号一致性门禁', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'script-meta.json'), 'utf8'));
  const cfgSrc = fs.readFileSync(path.join(ROOT, 'src', 'core', 'config.js'), 'utf8');
  const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.equal(meta.version, pkg.version);
  assert.ok(cfgSrc.includes(`const SCRIPT_VERSION = '${pkg.version}';`));
  assert.ok(changelog.startsWith(`# v${pkg.version} `));

  const scopeSrc = fs.readFileSync(path.join(ROOT, 'src', 'core', 'scope-aliases.js'), 'utf8');
  const cloudSrc = fs.readFileSync(path.join(ROOT, 'src', 'storage', 'cloud-sync.js'), 'utf8');
  assert.match(scopeSrc, /const\s+RE_SKIN_PAREN_GLOBAL\s*=/);
  assert.match(scopeSrc, /Object\.prototype\.hasOwnProperty\.call\(wtMap,\s*baseName\)/);
  assert.match(scopeSrc, /Array\.isArray\(rawCloud\)/);
  assert.match(scopeSrc, /curatedClaimed\.has\(cl\)/);
  assert.match(cloudSrc, /hasLocalScopeAliasesField/);
});
