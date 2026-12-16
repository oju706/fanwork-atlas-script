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

function createTrackedEventTarget(name) {
  const entries = [];
  const capOf = (o) => (typeof o === 'boolean' ? o : Boolean(o && o.capture));
  return {
    addEventListener(type, fn, opts) {
      if (typeof fn !== 'function') return;
      const cap = capOf(opts);
      const sig = opts && typeof opts === 'object' ? opts.signal : null;
      if (sig && sig.aborted) return;
      if (entries.some((e) => e.type === type && e.fn === fn && e.cap === cap)) return;
      const rec = { type, fn, cap, once: Boolean(opts && typeof opts === 'object' && opts.once) };
      entries.push(rec);
      if (sig && typeof sig.addEventListener === 'function') {
        sig.addEventListener('abort', () => {
          const i = entries.indexOf(rec);
          if (i >= 0) entries.splice(i, 1);
        }, { once: true });
      }
    },
    removeEventListener(type, fn, opts) {
      const cap = capOf(opts);
      const i = entries.findIndex((e) => e.type === type && e.fn === fn && e.cap === cap);
      if (i >= 0) entries.splice(i, 1);
    },
    dispatchEvent(ev) {
      for (const e of entries.filter((x) => x.type === (ev && ev.type))) {
        if (e.once) { const i = entries.indexOf(e); if (i >= 0) entries.splice(i, 1); }
        e.fn(ev);
      }
      return true;
    },
    count: () => entries.length,
    snapshot: () => entries.map((e) => `${name}:${e.type}:${e.cap ? 'cap' : 'bub'}`),
  };
}

function createMultiDbIndexedDB() {
  const dbs = new Map();
  const ensureDb = (n, v) => {
    if (!dbs.has(n)) dbs.set(n, { name: n, version: v || 1, stores: new Map() });
    return dbs.get(n);
  };
  return {
    getRawStore: (dbName, sName) => dbs.get(dbName)?.stores.get(sName) || null,
    seedRawValue(dbName, ver, storeDefs, sName, key, rawVal) {
      const d = ensureDb(dbName, ver);
      for (const [sn, op] of storeDefs) {
        if (!d.stores.has(sn)) d.stores.set(sn, { keyPath: op?.keyPath || null, map: new Map() });
      }
      d.stores.get(sName).map.set(key, rawVal);
    },
    open(name, version = 1) {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        const existed = dbs.has(name);
        const prevVer = existed ? dbs.get(name).version : 0;
        const meta = ensureDb(name, version);
        const needUp = !existed || version > prevVer;
        meta.version = Math.max(prevVer, version);
        req.result = {
          objectStoreNames: { contains: (s) => meta.stores.has(s) },
          createObjectStore(s, opts = {}) {
            if (!meta.stores.has(s)) meta.stores.set(s, { keyPath: opts?.keyPath || null, map: new Map() });
            return {};
          },
          close() {},
          transaction(storeNames) {
            const list = Array.isArray(storeNames) ? storeNames : [storeNames];
            const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
            let pending = 0, done = false;
            const check = () => {
              if (!done && pending === 0) { done = true; queueMicrotask(() => tx.oncomplete?.()); }
            };
            queueMicrotask(check);
            const op = (fn) => {
              pending++;
              const r = { result: undefined, error: null, onsuccess: null, onerror: null };
              queueMicrotask(() => {
                try { r.result = fn(); r.onsuccess?.({ target: r }); }
                catch (e) { r.error = tx.error = e; r.onerror?.({ target: r }); tx.onerror?.({ target: tx }); }
                finally { pending--; check(); }
              });
              return r;
            };
            return {
              get oncomplete() { return tx.oncomplete; }, set oncomplete(v) { tx.oncomplete = v; },
              get onerror() { return tx.onerror; }, set onerror(v) { tx.onerror = v; },
              get onabort() { return tx.onabort; }, set onabort(v) { tx.onabort = v; },
              objectStore(sName) {
                if (!list.includes(sName) || !meta.stores.has(sName)) throw new Error(`Missing store ${sName}`);
                const st = meta.stores.get(sName);
                return {
                  get: (k) => op(() => st.map.get(k)),
                  getAll: () => op(() => Array.from(st.map.values())),
                  getAllKeys: () => op(() => Array.from(st.map.keys())),
                  put: (val, k) => op(() => { const rk = st.keyPath ? val[st.keyPath] : k; st.map.set(rk, val); return rk; }),
                  delete: (k) => op(() => { st.map.delete(k); }),
                  clear: () => op(() => { st.map.clear(); }),
                };
              },
            };
          },
        };
        if (needUp) req.onupgradeneeded?.({ target: req });
        req.onsuccess?.({ target: req });
      });
      return req;
    },
  };
}

function createHarnessEnvironment(customIdb = null) {
  const localMap = new Map(), sessionMap = new Map(), allById = new Map();
  const winTarget = createTrackedEventTarget('topWin');
  const docTarget = createTrackedEventTarget('topDoc');
  const vvTarget = createTrackedEventTarget('visualViewport');
  const idb = customIdb || createMultiDbIndexedDB();
  const reg = (n) => { if (n?.id) allById.set(String(n.id), n); n?.children?.forEach(reg); };
  const unreg = (n) => { if (n?.id && allById.get(String(n.id)) === n) allById.delete(String(n.id)); n?.children?.forEach(unreg); };

  function makeElement(tagName = 'div') {
    const attrs = new Map(), classes = new Set(), styleMap = new Map();
    const et = createTrackedEventTarget(`el:${tagName}`);
    const el = {
      nodeType: 1, tagName: String(tagName || 'div').toUpperCase(), _id: '', className: '', textContent: '',
      value: '', checked: false, disabled: false, hidden: false, open: false, scrollTop: 0, dataset: {},
      parentNode: null, children: [],
      get id() { return this._id; },
      set id(v) {
        if (this._id && allById.get(this._id) === this) allById.delete(this._id);
        this._id = String(v || '');
        if (this._id && this.isConnected) allById.set(this._id, this);
      },
      get isConnected() {
        for (let c = this; c; c = c.parentNode) if (c === doc.documentElement) return true;
        return false;
      },
      get firstChild() { return this.children[0] || null; },
      get lastElementChild() { return this.children[this.children.length - 1] || null; },
      style: {
        setProperty(k, v) { styleMap.set(k, String(v)); this[k] = String(v); },
        getPropertyValue: (k) => styleMap.get(k) || '',
      },
      classList: {
        add: (...ns) => ns.forEach((n) => n && classes.add(n)),
        remove: (...ns) => ns.forEach((n) => classes.delete(n)),
        toggle(n, f) { const on = f === undefined ? !classes.has(n) : Boolean(f); on ? classes.add(n) : classes.delete(n); return on; },
        contains: (n) => classes.has(n),
      },
      setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') this.id = v; },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      removeAttribute: (k) => { attrs.delete(k); },
      appendChild(ch) {
        if (!ch) return ch;
        ch.parentNode?.removeChild(ch);
        ch.parentNode = this;
        this.children.push(ch);
        if (this.isConnected) reg(ch);
        return ch;
      },
      append(...ns) { ns.forEach((n) => typeof n === 'object' && n && this.appendChild(n)); },
      replaceChildren(...ns) { this.children.slice().forEach((c) => this.removeChild(c)); this.append(...ns); },
      removeChild(ch) {
        const i = this.children.indexOf(ch);
        if (i >= 0) { this.children.splice(i, 1); unreg(ch); ch.parentNode = null; }
        return ch;
      },
      remove() { this.parentNode?.removeChild(this); },
      after(n) { if (this.parentNode && n) this.parentNode.appendChild(n); },
      contains(o) { for (let c = o; c; c = c.parentNode) if (c === this) return true; return false; },
      closest: () => null, cloneNode: () => makeElement(tagName), focus() { doc.activeElement = this; },
      select() {}, showModal() { this.open = true; attrs.set('open', ''); },
      close() { this.open = false; attrs.delete('open'); }, scrollIntoView() {},
      click() { this.dispatchEvent({ type: 'click', target: this, preventDefault() {}, stopPropagation() {} }); },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 360, bottom: 640, width: 360, height: 640 }),
      addEventListener: et.addEventListener, removeEventListener: et.removeEventListener, dispatchEvent: et.dispatchEvent,
    };
    let rawHtml = '';
    Object.defineProperty(el, 'innerHTML', {
      get: () => rawHtml,
      set(html) {
        el.children.slice().forEach((c) => el.removeChild(c));
        rawHtml = String(html || '');
        let m;
        const idRe = /<([a-zA-Z0-9]+)\b([^>]*?\bid="([^"]+)"[^>]*)>/g;
        while ((m = idRe.exec(rawHtml)) !== null) {
          const ch = makeElement(m[1]);
          ch.id = m[3];
          const dt = m[2].match(/\bdata-tab="([^"]+)"/); if (dt) { ch.dataset.tab = dt[1]; ch.setAttribute('data-tab', dt[1]); }
          const dp = m[2].match(/\bdata-pane="([^"]+)"/); if (dp) { ch.dataset.pane = dp[1]; ch.setAttribute('data-pane', dp[1]); }
          const cls = m[2].match(/\bclass="([^"]+)"/);
          if (cls) { ch.className = cls[1]; cls[1].split(/\s+/).filter(Boolean).forEach((c) => ch.classList.add(c)); }
          el.appendChild(ch);
        }
        const btnRe = /<button\b([^>]*)>/g;
        while ((m = btnRe.exec(rawHtml)) !== null) {
          if (/\bid="/.test(m[1])) continue;
          const b = makeElement('button');
          const cls = m[1].match(/\bclass="([^"]+)"/);
          if (cls) { b.className = cls[1]; cls[1].split(/\s+/).filter(Boolean).forEach((c) => b.classList.add(c)); }
          const dt = m[1].match(/\bdata-tab="([^"]+)"/); if (dt) { b.dataset.tab = dt[1]; b.setAttribute('data-tab', dt[1]); }
          const sw = m[1].match(/\bdata-swatch="([^"]+)"/); if (sw) { b.dataset.swatch = sw[1]; b.setAttribute('data-swatch', sw[1]); }
          el.appendChild(b);
        }
        for (const cn of ['fg-tabs', 'fg-body', 'fg-menu-grid', 'fg-cast-foot', 'fg-kpi-label', 'fg-cast-empty']) {
          if (rawHtml.includes(cn) && !el.children.some((c) => c.classList.contains(cn))) {
            const box = makeElement('div'); box.classList.add(cn); el.appendChild(box);
          }
        }
      },
    });
    const matchSel = (n, s) => {
      if (!s) return false;
      if (s.startsWith('#') && !/[\s.\[:]/.test(s)) return n.id === s.slice(1);
      if (s.startsWith('.') && !/[\s#\[:]/.test(s)) return n.classList.contains(s.slice(1));
      if (s === 'button') return n.tagName === 'BUTTON';
      if (s === 'svg') return n.tagName === 'SVG';
      const tm = s.match(/^\.fg-tab\[data-tab="([^"]+)"\]$/);
      if (tm) return n.classList.contains('fg-tab') && n.dataset.tab === tm[1];
      if (s === '[data-swatch]') return Boolean(n.dataset?.swatch);
      return false;
    };
    const walk = (rn, sel, all = false, acc = []) => {
      const parts = sel.split(',').map((x) => x.trim()).filter(Boolean);
      for (const c of rn.children) {
        if (parts.some((p) => matchSel(c, p))) { acc.push(c); if (!all) return acc; }
        walk(c, sel, all, acc);
        if (!all && acc.length) return acc;
      }
      return acc;
    };
    el.querySelector = (sel) => (sel.startsWith('#') && !/[\s.\[:]/.test(sel))
      ? ((allById.get(sel.slice(1)) && el.contains(allById.get(sel.slice(1)))) ? allById.get(sel.slice(1)) : null)
      : (walk(el, sel, false)[0] || null);
    el.querySelectorAll = (sel) => walk(el, sel, true);
    return el;
  }

  const doc = {
    activeElement: null, head: null, body: null, documentElement: null,
    createElement: (t) => makeElement(t),
    getElementById: (id) => allById.get(String(id)) || null,
    querySelector: (s) => (s.startsWith('#') && !/[\s.\[:]/.test(s)) ? (allById.get(s.slice(1)) || null) : doc.documentElement.querySelector(s),
    querySelectorAll: (s) => doc.documentElement.querySelectorAll(s),
    addEventListener: docTarget.addEventListener, removeEventListener: docTarget.removeEventListener, dispatchEvent: docTarget.dispatchEvent,
  };
  doc.documentElement = makeElement('html'); doc.head = makeElement('head'); doc.body = makeElement('body');
  doc.documentElement.append(doc.head, doc.body);
  const extMenu = makeElement('div'); extMenu.id = 'extensionsMenu';
  const chatRoot = makeElement('div'); chatRoot.id = 'chat';
  doc.body.append(extMenu, chatRoot);

  globalThis.window = globalThis; globalThis.parent = globalThis; globalThis.document = doc; globalThis.indexedDB = idb;
  globalThis.visualViewport = { width: 1280, height: 820, offsetTop: 0, addEventListener: vvTarget.addEventListener, removeEventListener: vvTarget.removeEventListener, dispatchEvent: vvTarget.dispatchEvent };
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  globalThis.Event = class { constructor(type, init = {}) { this.type = type; this.bubbles = Boolean(init.bubbles); } };
  globalThis.innerWidth = 1280; globalThis.innerHeight = 820;
  globalThis.addEventListener = winTarget.addEventListener; globalThis.removeEventListener = winTarget.removeEventListener; globalThis.dispatchEvent = winTarget.dispatchEvent;
  globalThis.localStorage = { getItem: (k) => (localMap.has(k) ? localMap.get(k) : null), setItem: (k, v) => localMap.set(k, String(v)), removeItem: (k) => localMap.delete(k) };
  globalThis.sessionStorage = { getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null), setItem: (k, v) => sessionMap.set(k, String(v)), removeItem: (k) => sessionMap.delete(k) };
  globalThis.createOrReplaceWorldbook = async () => {}; globalThis.getWorldbook = async () => [];
  delete globalThis.__ST_FANWORK_GREENLIGHT_CTRL__; delete globalThis.__fgBaiBaiReadyBound;
  return {
    idb, doc,
    totalActiveListeners: () => winTarget.count() + docTarget.count() + vvTarget.count(),
    listenerSnapshot: () => [...winTarget.snapshot(), ...docTarget.snapshot(), ...vvTarget.snapshot()],
  };
}

function loadFreshAtlasModule() {
  const modPath = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[modPath];
  return require(modPath);
}

function createStandaloneScanWorker() {
  const workerPath = path.join(ROOT, 'src', 'worker', 'scan-worker.js');
  const { assembleWorkerSource } = require(path.join(ROOT, 'src', 'assembler.js'));
  const outbox = [];
  const sandbox = {
    self: { onmessage: null, postMessage: (msg) => outbox.push(msg) },
    performance, TextDecoder, Uint8Array, Uint32Array, Int32Array, Map, Set, RegExp, Array, String, Number, Boolean, Math, JSON,
  };
  vm.runInNewContext(assembleWorkerSource(), sandbox, { filename: workerPath });
  return { send: (data) => { outbox.length = 0; sandbox.self.onmessage({ data }); return JSON.parse(JSON.stringify(outbox)); } };
}

test('hot_reload_zero_listener_and_dom_leak: 连续 3 次实例初始化与 destroy() 零监听泄漏、零孤儿 DOM/样式残留、柏宝绘就绪事件热重载可达', async () => {
  const env = createHarnessEnvironment();
  const baselineListeners = env.totalActiveListeners();
  assert.equal(baselineListeners, 0);

  const orphanIds = [
    'st_fanwork_greenlight_v1_float',
    'st_fanwork_greenlight_v1_toast',
    'st_fanwork_greenlight_v1_backdrop',
    'st_fanwork_greenlight_v1_style',
    'st_fanwork_greenlight_v1_ext_menu',
    'fg_moyutai_lightbox',
    'fg_danbooru_confirm_mask',
    'fg-moyutai-styles-v590',
    'fg-chatu8-bilingual-style-v570',
    'fg_egg_extra_css',
    'fg_chatu8_bi_host',
  ];

  for (let round = 1; round <= 3; round++) {
    // 预先开启彩蛋观察以一并覆盖 egg-engine capture click 监听绑定与回收
    globalThis.localStorage.setItem('st_fanwork_egg_cfg_v3', JSON.stringify({ enabled: true }));
    const atlas = loadFreshAtlasModule();
    await atlas.init();

    // 确认无永久锁 __fgBaiBaiReadyBound，且每次热重载新实例均能响应 st-baibai-image:ready
    assert.equal(globalThis.__fgBaiBaiReadyBound, undefined, `第 ${round} 轮不得残留 __fgBaiBaiReadyBound 永久锁`);
    assert.ok(env.totalActiveListeners() > 0, `第 ${round} 轮启动后应挂载全局监听`);
    globalThis.dispatchEvent({ type: 'st-baibai-image:ready' });

    // 模拟运行期动态注入摸鱼台样式、双语对照样式、彩蛋附加样式及顶层浮层节点
    for (const dynStyleId of ['fg-moyutai-styles-v590', 'fg-chatu8-bilingual-style-v570', 'fg_egg_extra_css']) {
      if (!env.doc.getElementById(dynStyleId)) {
        const st = env.doc.createElement('style');
        st.id = dynStyleId;
        env.doc.head.appendChild(st);
      }
    }
    for (const dynOverlayId of ['fg_moyutai_lightbox', 'fg_danbooru_confirm_mask', 'fg_chatu8_bi_host']) {
      if (!env.doc.getElementById(dynOverlayId)) {
        const ov = env.doc.createElement('div');
        ov.id = dynOverlayId;
        env.doc.body.appendChild(ov);
      }
    }

    const ctrl = globalThis.__ST_FANWORK_GREENLIGHT_CTRL__;
    assert.ok(ctrl && typeof ctrl.destroy === 'function', `第 ${round} 轮必须注册控制器 destroy()`);
    ctrl.destroy();

    assert.equal(
      env.totalActiveListeners() - baselineListeners,
      0,
      `第 ${round} 轮 destroy() 后监听净增量必须为 0，实际残留: ${env.listenerSnapshot().join(', ')}`
    );
    for (const id of orphanIds) {
      assert.equal(env.doc.getElementById(id), null, `第 ${round} 轮 destroy() 后不得残留孤儿节点 #${id}`);
    }
  }
});

test('idb_native_legacy_compat_and_traits_preserved: IDB 原生结构化写入 + 老用户旧版 JSON 字符串缓存 100% 透明兼容 + 第 10 列 traits 全链路保真', async () => {
  const idb = createMultiDbIndexedDB();
  createHarnessEnvironment(idb);
  const atlas = loadFreshAtlasModule();

  const ayakaContent = '角色性别：女性。外貌特征：white hair, blue eyes, ponytail。神里绫华，角色的tag是kamisato_ayaka，作品名是genshin_impact。';
  const zhongliContent = '角色性别：男性。外貌特征：black hair, yellow eyes。钟离，角色的tag是zhongli_(genshin_impact)，作品名是genshin_impact。';
  const expectedAyakaTraits = atlas.extractCharTraits(ayakaContent);
  const expectedZhongliTraits = atlas.extractCharTraits(zhongliContent);
  assert.ok(expectedAyakaTraits > 0 && expectedZhongliTraits > 0);

  // 1. 验证新版 savePackToDB 与 saveBackupToDB 以原生结构化对象写入（彻底告别大 JSON 字符串），且保留第 10 列 traits
  const packV6 = {
    version: '2026.12.15-v6.0.0',
    volumes: ['原神'],
    workMeta: { genshin_impact: ['game', '二游', 2020, '原神'] },
    records: [
      ['神里绫华', ['神里绫华', '绫华'], ['原神'], ayakaContent, 0, 0, 'kamisato_ayaka', 'genshin_impact', '', expectedAyakaTraits],
      ['钟离', ['钟离', '摩拉克斯'], ['原神'], zhongliContent, 0, 0, 'zhongli_(genshin_impact)', 'genshin_impact', '', expectedZhongliTraits],
    ],
    outfits: [
      ['花时来信', ['花时来信'], ['原神'], '服装的tag是springbloom_missive，服装细节tag是frilled_dress, bonnet。', 0, 'genshin_impact', '洋装', '原神'],
    ],
  };

  await atlas.savePackToDB(packV6);
  await atlas.saveBackupToDB(packV6);

  const packsStore = idb.getRawStore('ST_Fanwork_Greenlight_DB', 'packs').map;
  const chunksStore = idb.getRawStore('ST_Fanwork_Greenlight_DB', 'content_chunks').map;
  const rawHotStored = packsStore.get('hot_pack');
  const rawChunk0Stored = chunksStore.get('chunk_0');
  const rawBackupStored = packsStore.get('backup_pack');

  assert.equal(typeof rawHotStored, 'object', 'hot_pack 必须存储为原生结构化对象而非 JSON 字符串');
  assert.ok(Array.isArray(rawChunk0Stored), 'chunk_0 必须存储为原生字符串数组而非 JSON 字符串');
  assert.equal(typeof rawBackupStored, 'object', 'backup_pack 必须存储为原生结构化对象');
  assert.equal(rawHotStored.records[0][9], expectedAyakaTraits, 'hot_pack 第 10 列 traits 必须写入');
  assert.equal(rawHotStored.records[1][9], expectedZhongliTraits);

  const loadedNative = await atlas.loadPackFromDB();
  await atlas.buildIndexAsync(loadedNative);
  assert.equal(atlas.getRecordTraits()[0], expectedAyakaTraits);
  assert.equal(atlas.getRecordTraits()[1], expectedZhongliTraits);

  // hydrateFullRecordsForExport / mergePackRecords / deduplicateCurrentRecords 全链路第 10 列 traits 保真
  const hydratedExport = await atlas.hydrateFullRecordsForExport(true, true);
  assert.equal(hydratedExport[0][9], expectedAyakaTraits, '导出回填不得截断丢失第 10 列 traits');
  assert.equal(hydratedExport[1][9], expectedZhongliTraits);

  const incomingContent = '角色性别：女性。外貌特征：purple hair, purple eyes。雷电将军，角色的tag是raiden_shogun，作品名是genshin_impact。';
  const expectedRaidenTraits = atlas.extractCharTraits(incomingContent);
  const mergedRes = atlas.mergePackRecords(
    {
      volumes: ['原神'],
      records: [['雷电将军', ['雷电将军', '影'], ['原神'], incomingContent, 0, 0]],
      outfits: [],
    },
    false,
    hydratedExport
  );
  assert.equal(mergedRes.added, 1);
  assert.equal(mergedRes.mergedPack.records[0][9], expectedAyakaTraits, 'mergePackRecords 底库记录必须保真第 10 列 traits');
  assert.equal(mergedRes.mergedPack.records[2][9], expectedRaidenTraits, 'mergePackRecords 新增记录必须计算并保留第 10 列 traits');

  const dupList = [
    ...mergedRes.mergedPack.records,
    ['神里绫华', ['白鹭公主'], ['原神', '社奉行'], ayakaContent, 0, 0, 'kamisato_ayaka', 'genshin_impact', '', expectedAyakaTraits],
  ];
  const dedupRes = atlas.deduplicateCurrentRecords(dupList, []);
  assert.equal(dedupRes.removed, 1);
  assert.equal(dedupRes.cleanPack.records[0][9], expectedAyakaTraits, 'deduplicateCurrentRecords 去重合并后必须保留第 10 列 traits');

  // 2. 验证老用户旧版 JSON 字符串缓存（不清空旧缓存直接透明读取）
  const legacyIdb = createMultiDbIndexedDB();
  const legacyHotJson = JSON.stringify({
    version: '2026.11.01-legacy',
    hotSplit: true,
    outfitHotSplit: true,
    volumes: ['原神'],
    records: [
      ['神里绫华', ['神里绫华'], ['原神'], '', 0, 0, 'kamisato_ayaka', 'genshin_impact', '', 0],
    ],
    outfits: [],
  });
  const legacyChunkJson = JSON.stringify([ayakaContent]);
  legacyIdb.seedRawValue(
    'ST_Fanwork_Greenlight_DB',
    2,
    [['packs', {}], ['content_chunks', {}]],
    'packs',
    'hot_pack',
    legacyHotJson
  );
  legacyIdb.seedRawValue(
    'ST_Fanwork_Greenlight_DB',
    2,
    [['packs', {}], ['content_chunks', {}]],
    'content_chunks',
    'chunk_0',
    legacyChunkJson
  );

  createHarnessEnvironment(legacyIdb);
  const atlasLegacy = loadFreshAtlasModule();
  const legacyLoaded = await atlasLegacy.loadPackFromDB();
  assert.equal(legacyLoaded.version, '2026.11.01-legacy', '必须 100% 透明兼容读取旧版 JSON 字符串 hot_pack');
  atlasLegacy.buildIndex(legacyLoaded);
  await atlasLegacy.hydrateTraitsFromChunksIfNeeded();
  assert.equal(atlasLegacy.getRecordTraits()[0], expectedAyakaTraits, '旧版缺失 traits 的 JSON 分片必须能无缝回填 traits');
  const legacyHydrated = await atlasLegacy.hydrateFullRecordsForExport(true, true);
  assert.equal(legacyHydrated[0][3], ayakaContent);
  assert.equal(legacyHydrated[0][9], expectedAyakaTraits);
});

test('worker_diy_patch_incremental_sync: 真实 scan-worker.js 增量 diyPatch（增/改/覆盖/恢复/删）与全量重建扫描及检索 100% 严格等价', () => {
  createHarnessEnvironment();
  const atlas = loadFreshAtlasModule();
  const workerInc = createStandaloneScanWorker();

  const baseRecords = [
    ['神里绫华', ['神里绫华', '绫华'], ['原神'], '角色性别：女性。white hair, blue eyes。角色的tag是kamisato_ayaka，作品名是genshin_impact。', 0, 0, 'kamisato_ayaka', 'genshin_impact'],
    ['神里绫华（花时来信）', ['神里绫华'], ['原神'], '角色性别：女性。white hair, blue eyes。角色的tag是kamisato_ayaka_(springbloom_missive)，作品名是genshin_impact。', 0, 0, 'kamisato_ayaka_(springbloom_missive)', 'genshin_impact'],
    ['阿米娅', ['阿米娅', 'Amiya'], ['明日方舟'], '角色性别：女性。brown hair, blue eyes。角色的tag是amiya_(arknights)，作品名是arknights。', 2, 1, 'amiya_(arknights)', 'arknights'],
    ['钟离', ['钟离'], ['原神'], '角色性别：男性。black hair, yellow eyes。角色的tag是zhongli_(genshin_impact)，作品名是genshin_impact。', 0, 0, 'zhongli_(genshin_impact)', 'genshin_impact'],
    ['星', ['星'], ['崩坏星穹铁道'], '角色性别：女性。grey hair, yellow eyes。角色的tag是stelle_(honkai:_star_rail)，作品名是honkai:_star_rail。', 0, 2, 'stelle_(honkai:_star_rail)', 'honkai:_star_rail'],
  ];

  const baseFullRecs = baseRecords.map((r) => [
    r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], `${r[6]}::${r[0]}`, atlas.extractCharTraits(r[3]),
  ]);

  const toWorkerCompact = (list) => ({
    recs: list.map((r) => [r[0], r[1], r[2], r[4] || 0, r[5] || 0]),
    wtags: list.map((r) => r[7]),
    cids: list.map((r) => r[8]),
    volNames: ['原神', '明日方舟', '崩坏星穹铁道'],
    traits: Int32Array.from(list.map((r) => r[9] || 0)),
  });

  const initSnap = toWorkerCompact(baseFullRecs);
  const readyMsg = workerInc.send({
    type: 'init',
    recs: initSnap.recs,
    wtags: initSnap.wtags,
    cids: initSnap.cids,
    volNames: initSnap.volNames,
    uniqueBase: [],
  });
  assert.equal(readyMsg[0].type, 'ready');
  workerInc.send({ type: 'syncTraits', traitsBuf: initSnap.traits.slice().buffer });

  const assertParityWithFreshWorker = (expectedFullList, stepLabel) => {
    const workerFresh = createStandaloneScanWorker();
    const snap = toWorkerCompact(expectedFullList);
    workerFresh.send({
      type: 'init',
      recs: snap.recs,
      wtags: snap.wtags,
      cids: snap.cids,
      volNames: snap.volNames,
      uniqueBase: [],
    });
    workerFresh.send({ type: 'syncTraits', traitsBuf: snap.traits.slice().buffer });

    const scanPrompts = [
      '神里绫华今天在木漏茶室喝茶，Amiya 与自建角色白星黎也在场，还有星在旁边看书。',
      '原神的钟离和摩拉帝君正在散步，神里绫华换上了花时来信洋装，崩坏星穹铁道的星路过。',
      '只有神里绫华一个人出现（测试唯一 3 汉字全名免作品名直通 vs 同名冲突退让）。',
    ];
    for (const text of scanPrompts) {
      for (const scopeCfg of [
        { scopeWorks: [], scopeMode: 'only' },
        { scopeWorks: ['genshin_impact'], scopeMode: 'only' },
        { scopeWorks: ['genshin_impact'], scopeMode: 'home_plus_all' },
      ]) {
        const incHits = workerInc.send({
          type: 'scan',
          id: 1,
          text,
          scopeWorks: scopeCfg.scopeWorks,
          scopeWorkCns: scopeCfg.scopeWorks.length ? ['原神'] : [],
          scopeExtraEntries: [],
          scopeMode: scopeCfg.scopeMode,
          scopeSingleTrigger: true,
          blockedIds: [],
          smartSkinFilter: true,
        })[0].hits;
        const freshHits = workerFresh.send({
          type: 'scan',
          id: 1,
          text,
          scopeWorks: scopeCfg.scopeWorks,
          scopeWorkCns: scopeCfg.scopeWorks.length ? ['原神'] : [],
          scopeExtraEntries: [],
          scopeMode: scopeCfg.scopeMode,
          scopeSingleTrigger: true,
          blockedIds: [],
          smartSkinFilter: true,
        })[0].hits;
        assert.deepEqual(incHits, freshHits, `[${stepLabel}] scan 结果必须与全量重建 100% 一致: ${text}`);
      }
    }

    const searchCases = [
      { q: '神里', limit: 20, gNeed: 0, hNeed: 0, eNeed: 0 },
      { q: '神里', limit: 20, gNeed: 1, hNeed: 1 << 5, eNeed: 0 },
      { q: '白星', limit: 20, gNeed: 1, hNeed: 0, eNeed: 0 },
      { q: '摩拉帝君', limit: 20, gNeed: 2, hNeed: 0, eNeed: 0 },
      { q: '星', limit: 2, gNeed: 0, hNeed: 0, eNeed: 0 },
    ];
    for (const sc of searchCases) {
      const incSearch = workerInc.send({ type: 'search', id: 2, ...sc })[0].indices;
      const freshSearch = workerFresh.send({ type: 'search', id: 2, ...sc })[0].indices;
      assert.deepEqual(incSearch, freshSearch, `[${stepLabel}] search(${sc.q}) 结果必须与全量重建 100% 一致`);
    }
  };

  // Step 1: DIY 新增 2 个自建角色（其中第 2 个故意包含「神里绫华」触发词以验证唯一全名直通自动退让）
  const oc1Txt = '角色性别：女性。pink hair, green eyes。白星黎，角色的tag是baixingli_oc，作品名是diy_custom。';
  const oc1Traits = atlas.extractCharTraits(oc1Txt);
  const oc2Txt = '角色性别：女性。black hair, red eyes。镜像绫华，角色的tag是mirror_ayaka，作品名是diy_custom。';
  const oc2Traits = atlas.extractCharTraits(oc2Txt);
  const oc1Full = ['白星黎', ['白星黎', '星黎'], [], oc1Txt, 0, 0, 'diy_1', 'diy_custom', 'diy_1::白星黎', oc1Traits];
  const oc2Full = ['镜像绫华', ['神里绫华', '镜像绫华'], ['镜像世界'], oc2Txt, 0, 0, 'diy_2', 'diy_custom', 'diy_2::镜像绫华', oc2Traits];

  const patchAddRes = workerInc.send({
    type: 'diyPatch',
    id: 10,
    baseCount: baseFullRecs.length,
    upserts: [],
    tailCustom: [
      { rec: [oc1Full[0], oc1Full[1], oc1Full[2], 0, 0], wtag: 'diy_custom', cid: oc1Full[8], trait: oc1Traits },
      { rec: [oc2Full[0], oc2Full[1], oc2Full[2], 0, 0], wtag: 'diy_custom', cid: oc2Full[8], trait: oc2Traits },
    ],
  });
  assert.equal(patchAddRes[0].type, 'diyPatchRes');
  assert.equal(patchAddRes[0].count, 7);
  assertParityWithFreshWorker([...baseFullRecs, oc1Full, oc2Full], 'DIY 新增自建角色');

  // Step 2: DIY 编辑自建角色 + 覆盖底库角色（钟离增加「摩拉帝君」别名）
  const oc1Edited = ['白星黎·改', ['白星黎', '白星黎改'], [], oc1Txt, 0, 0, 'diy_1', 'diy_custom', 'diy_1::白星黎', oc1Traits];
  const zhongliOv = [
    '钟离',
    ['钟离', '摩拉帝君'],
    [],
    baseFullRecs[3][3],
    0,
    0,
    baseFullRecs[3][6],
    baseFullRecs[3][7],
    baseFullRecs[3][8],
    baseFullRecs[3][9],
  ];
  workerInc.send({
    type: 'diyPatch',
    id: 11,
    baseCount: baseFullRecs.length,
    upserts: [
      { idx: 3, rec: [zhongliOv[0], zhongliOv[1], zhongliOv[2], 0, 0], wtag: zhongliOv[7], cid: zhongliOv[8], trait: zhongliOv[9] },
    ],
    tailCustom: [
      { rec: [oc1Edited[0], oc1Edited[1], oc1Edited[2], 0, 0], wtag: 'diy_custom', cid: oc1Edited[8], trait: oc1Traits },
      { rec: [oc2Full[0], oc2Full[1], oc2Full[2], 0, 0], wtag: 'diy_custom', cid: oc2Full[8], trait: oc2Traits },
    ],
  });
  const listStep2 = baseFullRecs.slice();
  listStep2[3] = zhongliOv;
  assertParityWithFreshWorker([...listStep2, oc1Edited, oc2Full], 'DIY 编辑自建 + 覆盖底库');

  // Step 3: DIY 恢复钟离原版 + 删除冲突自建角色 oc2（验证神里绫华唯一全名直通自动恢复）
  const origZhongli = baseFullRecs[3];
  workerInc.send({
    type: 'diyPatch',
    id: 12,
    baseCount: baseFullRecs.length,
    upserts: [
      { idx: 3, rec: [origZhongli[0], origZhongli[1], origZhongli[2], 0, 0], wtag: origZhongli[7], cid: origZhongli[8], trait: origZhongli[9] },
    ],
    tailCustom: [
      { rec: [oc1Edited[0], oc1Edited[1], oc1Edited[2], 0, 0], wtag: 'diy_custom', cid: oc1Edited[8], trait: oc1Traits },
    ],
  });
  assertParityWithFreshWorker([...baseFullRecs, oc1Edited], 'DIY 恢复底库原版 + 删除自建角色');
});

test('five_redlines_immutable_gate: 5 项历史红线防护源码级与运行时行为双重锁死验证', () => {
  const scopeSrc = fs.readFileSync(path.join(ROOT, 'src', 'core', 'scope-aliases.js'), 'utf8');
  const cloudSrc = fs.readFileSync(path.join(ROOT, 'src', 'storage', 'cloud-sync.js'), 'utf8');

  // 源码级存在性门禁
  assert.ok(scopeSrc.includes('const RE_SKIN_PAREN_GLOBAL ='), '红线 1: 必须保留顶层 RE_SKIN_PAREN_GLOBAL');
  assert.ok(scopeSrc.includes('Object.prototype.hasOwnProperty.call(wtMap, baseName)'), '红线 2: 必须保留原型链 hasOwnProperty 防护');
  assert.ok(scopeSrc.includes('Array.isArray(rawCloud)'), '红线 3: 必须保留 Array.isArray(rawCloud) 校验');
  assert.ok(scopeSrc.includes('curatedClaimed.has(cl)'), '红线 4: 必须保留 curatedClaimed 跨来源退让');
  assert.ok(cloudSrc.includes('hasLocalScopeAliasesField'), '红线 5: 必须保留 hasLocalScopeAliasesField 旧缓存自愈');

  // 运行时实证门禁
  createHarnessEnvironment();
  const atlas = loadFreshAtlasModule();
  assert.ok(atlas.RE_SKIN_PAREN_GLOBAL instanceof RegExp && !atlas.RE_SKIN_PAREN_GLOBAL.global && atlas.RE_SKIN_PAREN_GLOBAL.test('泳装'));

  atlas.buildIndex({
    version: 'redline-gate',
    volumes: ['测试作品'],
    scopeAliases: {
      test_work: {
        // 故意传入非数组脏字段测试红线 3 + curatedClaimed 跨来源退让测试红线 4
        '坏数据角色': 'not_an_array_payload',
        '王小明': ['阿明'],
      },
    },
    records: [
      // 角色名为 Object.prototype 属性名 constructor，测试红线 2 不误命中原型函数
      ['constructor', ['constructor'], ['测试作品'], '角色的tag是ctor_char，作品名是test_work。', 0, 0, 'ctor_char', 'test_work'],
      ['王小明', ['王小明'], ['测试作品'], '角色的tag是xiaoming_a，作品名是test_work。', 0, 0, 'xiaoming_a', 'test_work'],
      // 自动派生后缀也会产生「阿明」，但因已被王小明的精选别名认领，红线 4 必须退让不误撞
      ['李阿明', ['李阿明'], ['测试作品'], '角色的tag是aming_b，作品名是test_work。', 0, 0, 'aming_b', 'test_work'],
    ],
    outfits: [],
  });

  atlas.setScopeWorks(['test_work']);
  atlas.setScopeSingleTrigger(true);
  const extraMap = atlas.getScopeExtraMap(['test_work']);
  assert.equal(extraMap.get(0), undefined, '红线 2: constructor 角色名不得从 Object.prototype 读取伪别名');
  assert.deepEqual(extraMap.get(1), ['阿明'], '精选简称正常生效');
  const autoAliasesForLi = extraMap.get(2) || [];
  assert.ok(!autoAliasesForLi.includes('阿明'), '红线 4: 已被精选库认领的简称「阿明」不得再被其他角色自动派生抢占');
});

test('cold_start_timeslice_columnar_dict_and_egg_headers: 时间切片异步构建、12.3万词典列式 2-gram 检索与彩蛋轻量目录头按需补水验证', async () => {
  const idb = createMultiDbIndexedDB();
  createHarnessEnvironment(idb);
  const atlas = loadFreshAtlasModule();

  // 1. 验证 >= 4000 条记录时 buildIndexAsync 自动分帧时间切片，且命中结果与同步 buildIndex 一致
  const bigRecs = [];
  for (let i = 0; i < 4200; i++) {
    bigRecs.push([
      `测试角色${i}`,
      [`测试角色${i}`, `alias_${i}`],
      ['大型测试卷'],
      `角色性别：女性。blue hair, red eyes。角色的tag是char_${i}，作品名是mega_work。`,
      0,
      0,
      `char_${i}`,
      'mega_work',
    ]);
  }
  const ok = await atlas.buildIndexAsync({ version: 'timeslice-v6', volumes: ['大型测试卷'], records: bigRecs, outfits: [] }, false, 1);
  assert.equal(ok, true);
  assert.equal(atlas.getRecords().length, 4200);
  const hits = atlas.scanTextForMatches('大型测试卷的测试角色4199登场了');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].name, '测试角色4199');

  // 2. 验证列式词典（colV1: 1，无慢字典大对象）+ 2-gram 中英双向毫秒级检索
  atlas.tagZhSetMemoryBundle({
    dict: {
      d: { 'princess_carry': '公主抱', 'starry_sky': '星空', 'pleated_skirt': '百褶裙' },
      a: { 'cyber_visor': '赛博面罩' },
    },
  });
  assert.equal(atlas.tagZhGetStatus().count, 4);
  assert.equal(atlas.tagZhGetStatus().dictCount, 3);
  assert.equal(atlas.tagZhGetStatus().aiCount, 1);
  assert.equal(atlas.tagZhLookup('princess carry').zh, '公主抱');
  assert.equal(atlas.tagZhLookup('cyber_visor').isAi, true);

  const zhFast = atlas.tagZhSearchFast('公主', 10);
  assert.equal(zhFast.length, 1);
  assert.equal(zhFast[0].en, 'princess_carry');
  const enFast = atlas.moyutaiSearchAutocomplete('pleated', 10);
  assert.ok(enFast.some((x) => x.en === 'pleated_skirt' && x.zh === '百褶裙'));

  // 3. 验证彩蛋目录常驻轻量头（不驻留 tags/charSlots/negative/zhMap/note），点击/抽卡按需从分片无损补水
  const manifest = {
    schema: 'egg-sharded-v2',
    packId: 'codex_test_pack',
    name: '测试法典包',
    version: '2026-12-15',
    count: 1,
    paths: ['双人互动 / 浪漫'],
    shards: [{ index: 0, count: 1 }],
  };
  const fullShardRows = [[
    'egg_001',
    '星空公主抱',
    0,
    0,
    2,
    0,
    'starry sky, moonlight, princess carry',
    ['1girl, blushing', '1boy, gentle smile'],
    'lowres, bad hands',
    'portrait',
    '',
    { 'princess carry': '公主抱专译' },
    '推荐双人竖图构图',
  ]];
  await atlas.eggIdbSavePack(manifest, [fullShardRows]);

  const catalog = await atlas.moyutaiLoadEggCatalog(true);
  assert.equal(catalog.length, 1);
  assert.equal(catalog[0]._headerOnly, true, '常驻 eggCatalog 必须为轻量目录头');
  assert.equal(catalog[0].tags, undefined, '轻量目录头不得常驻完整 tags 大字符串');
  assert.equal(catalog[0].charSlots, undefined, '轻量目录头不得常驻 charSlots 数组');
  assert.equal(catalog[0].zhMap, undefined, '轻量目录头不得常驻 zhMap 对象');
  assert.equal(catalog[0].hasZhMap, true);
  assert.equal(catalog[0].hasNote, true);

  const deepHits = await atlas.moyutaiSearchEggsDeepAsync('princess carry');
  assert.ok(deepHits && deepHits.has('codex_test_pack::egg_001'), '按需深层分片搜索必须能命中正文标签');

  const hydratedEgg = await atlas.moyutaiResolveEggEntry(catalog[0]);
  assert.equal(hydratedEgg._headerOnly, undefined);
  assert.equal(hydratedEgg.tags, 'starry sky, moonlight, princess carry');
  assert.deepEqual(hydratedEgg.charSlots, ['1girl, blushing', '1boy, gentle smile']);
  assert.equal(hydratedEgg.negative, 'lowres, bad hands');
  assert.deepEqual(hydratedEgg.zhMap, { 'princess carry': '公主抱专译' });
  assert.equal(hydratedEgg.note, '推荐双人竖图构图');
});
