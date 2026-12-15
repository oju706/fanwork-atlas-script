import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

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
    scrollHeight: 240,
    clientHeight: 120,
    parentNode: null,
    isConnected: true,
    dataset: {},
    style: { display: '', top: '', left: '', width: '', height: '', transform: '', setProperty() {} },
    children,
    _listeners: listeners,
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
    getBoundingClientRect: () => ({ top: 40, left: 40, right: 640, bottom: 540, width: 600, height: 500 }),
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

function setupBilingualTestEnv(innerWidth = 1280) {
  const store = new Map();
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

  globalThis.window = globalThis;
  globalThis.innerWidth = innerWidth;
  globalThis.innerHeight = 820;
  globalThis.Event = FakeEvent;
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  globalThis.sessionStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  globalThis.document = doc;
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  globalThis.fetch = async () => ({ ok: false, status: 404 });

  const modPath = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[modPath];
  const atlas = require(modPath);
  atlas.tagZhSetMemoryBundle({
    dict: {
      d: {
        '1girl': '1个女孩',
        'blue hair': '蓝发',
        'long hair': '长发',
        'twin braids': '双麻花辫',
        'white dress': '白连衣裙',
        'blue ribbon': '蓝丝带',
        smile: '微笑',
        blush: '脸红',
        'starry sky': '星空',
        moonlight: '月光',
        petals: '花瓣',
      },
      a: {},
    },
    bank: {
      schema: 2,
      categories: ['外貌', '服装', '环境'],
      subCategories: [['发型'], ['连衣裙'], ['夜空']],
      tags: [
        ['1girl', '1个女孩', 0, 1000, 0, 'c'],
        ['blue hair', '蓝发', 0, 960, 0, 'c'],
        ['long hair', '长发', 0, 950, 0, 'c'],
        ['twin braids', '双麻花辫', 0, 940, 0, 'c'],
        ['white dress', '白连衣裙', 1, 930, 0, 'c'],
        ['blue ribbon', '蓝丝带', 1, 920, 0, 'c'],
        ['smile', '微笑', 0, 910, 0, 'c'],
        ['blush', '脸红', 0, 905, 0, 'c'],
        ['starry sky', '星空', 2, 890, 0, 'c'],
        ['moonlight', '月光', 2, 880, 0, 'c'],
        ['petals', '花瓣', 2, 870, 0, 'c'],
      ],
    },
  });
  return { atlas, doc, FakeEvent };
}

test('multi_tag_weight_group_split_and_partial_delete: 多词共享权重组拆解为独立已译子胶囊 + 单删中间词保留闭合 + 删空末词连壳整块拔除', () => {
  const { atlas } = setupBilingualTestEnv();

  const prompt = '1girl, {{1.2::blue hair, long hair, twin braids::}}, 1.35::white dress, blue ribbon::, smile';
  const ast = atlas.chatu8ParseHybridPrompt(prompt);
  assert.equal(ast.sections.length, 1);
  const tagNodes = ast.sections[0].nodes.filter((n) => n.type === 'tag');
  assert.deepEqual(
    tagNodes.map((n) => ({ inner: n.inner, weight: n.weight, zh: n.zh })),
    [
      { inner: '1girl', weight: 1, zh: '1个女孩' },
      { inner: 'blue hair', weight: 1.2, zh: '蓝发' },
      { inner: 'long hair', weight: 1.2, zh: '长发' },
      { inner: 'twin braids', weight: 1.2, zh: '双麻花辫' },
      { inner: 'white dress', weight: 1.35, zh: '白连衣裙' },
      { inner: 'blue ribbon', weight: 1.35, zh: '蓝丝带' },
      { inner: 'smile', weight: 1, zh: '微笑' },
    ],
  );

  // 1) 单删中间词 long hair：精准保留 {{1.2::blue hair, twin braids::}} 闭合与干净逗号
  const midNode = tagNodes.find((n) => n.inner === 'long hair');
  assert.equal(midNode.inWeightGroup, true);
  const delMid = atlas.chatu8DeleteSpanFromPrompt(prompt, midNode.rawStart, midNode.rawEnd, midNode.raw);
  assert.equal(delMid.ok, true);
  assert.equal(delMid.text, '1girl, {{1.2::blue hair, twin braids::}}, 1.35::white dress, blue ribbon::, smile');

  // 2) 再删首词 blue hair：保留 {{1.2::twin braids::}}（双冒号绝不被误洗为单冒号）
  const ast2 = atlas.chatu8ParseHybridPrompt(delMid.text);
  const firstNode = ast2.sections[0].nodes.find((n) => n.type === 'tag' && n.inner === 'blue hair');
  const delFirst = atlas.chatu8DeleteSpanFromPrompt(delMid.text, firstNode.rawStart, firstNode.rawEnd, firstNode.raw);
  assert.equal(delFirst.ok, true);
  assert.equal(delFirst.text, '1girl, {{1.2::twin braids::}}, 1.35::white dress, blue ribbon::, smile');

  // 3) 删掉组内最后一个词 twin braids（同时验证直接传内层子区间 & 重新解析后的完整壳区间两种路径均连壳整块拔除！）
  const innerBraidsStart = delFirst.text.indexOf('twin braids');
  const delLastByInner = atlas.chatu8DeleteSpanFromPrompt(
    delFirst.text,
    innerBraidsStart,
    innerBraidsStart + 'twin braids'.length,
    'twin braids',
  );
  assert.equal(delLastByInner.ok, true);
  assert.equal(delLastByInner.text, '1girl, 1.35::white dress, blue ribbon::, smile');

  const ast3 = atlas.chatu8ParseHybridPrompt(delFirst.text);
  const soleNode = ast3.sections[0].nodes.find((n) => n.type === 'tag' && n.inner === 'twin braids');
  assert.equal(soleNode.weight, 1.2);
  const delLastByNode = atlas.chatu8DeleteSpanFromPrompt(delFirst.text, soleNode.rawStart, soleNode.rawEnd, soleNode.raw);
  assert.equal(delLastByNode.ok, true);
  assert.equal(delLastByNode.text, '1girl, 1.35::white dress, blue ribbon::, smile');

  // 4) 对无花括号的 1.35::white dress, blue ribbon:: 连续删空两个子词，同样整块移除 1.35::::
  const ast4 = atlas.chatu8ParseHybridPrompt(delLastByNode.text);
  const wdNode = ast4.sections[0].nodes.find((n) => n.inner === 'white dress');
  const afterWd = atlas.chatu8DeleteSpanFromPrompt(delLastByNode.text, wdNode.rawStart, wdNode.rawEnd, wdNode.raw);
  assert.equal(afterWd.text, '1girl, 1.35::blue ribbon::, smile');
  const brStart = afterWd.text.indexOf('blue ribbon');
  const afterBr = atlas.chatu8DeleteSpanFromPrompt(afterWd.text, brStart, brStart + 'blue ribbon'.length, 'blue ribbon');
  assert.equal(afterBr.text, '1girl, smile');
});

test('global_negative_and_text_centers_boundary: Global Negative 独立分段 + Text 台词与 | centers 坐标零互吞且段尾插词精准前置', () => {
  const { atlas } = setupBilingualTestEnv();

  const hybrid = [
    'Scene Composition: 1girl, starry sky, Text: 抬头看这片星空！, 832x1216;',
    'Character 1 Prompt: blue hair, smile, speech bubbleText: 今晚月色真美 | centers: [0.42, 0.58];',
    'Character 1 UC: extra fingers;',
    'Global Negative: lowres, bad hands, blurry;',
  ].join('\n');

  const ast = atlas.chatu8ParseHybridPrompt(hybrid);
  assert.equal(ast.sections.length, 4);
  assert.deepEqual(
    ast.sections.map((s) => ({ id: s.id, kind: s.kind })),
    [
      { id: 'scene', kind: 'scene' },
      { id: 'char_1', kind: 'char' },
      { id: 'uc_1', kind: 'uc' },
      { id: 'global_neg', kind: 'uc' },
    ],
  );

  // 验证 Character 1 段：Text 台词与 | centers 坐标各自完整且绝不互吞
  const charSec = ast.sections[1];
  assert.equal(charSec.centers, '0.42, 0.58');
  const dlgNode = charSec.nodes.find((n) => n.type === 'dialogue');
  assert.ok(dlgNode);
  assert.equal(dlgNode.content, '今晚月色真美');
  assert.ok(!dlgNode.content.includes('centers'));

  // 段尾插词精确落在 Text: 与 | centers: 之前
  const insCharEnd = atlas.promptEditInsertAtSectionEdge(hybrid, charSec, 'blush', 'end', charSec.protectedRanges);
  assert.equal(insCharEnd.ok, true);
  const charLine = insCharEnd.nextText.split('\n')[1];
  assert.equal(charLine, 'Character 1 Prompt: blue hair, smile, speech bubble, blush, Text: 今晚月色真美 | centers: [0.42, 0.58];');

  // 验证 Global Negative 独立分段词条解析与段尾插词
  const gNegSec = ast.sections[3];
  assert.deepEqual(
    gNegSec.nodes.filter((n) => n.type === 'tag').map((n) => n.inner),
    ['lowres', 'bad hands', 'blurry'],
  );
  const insGNeg = atlas.promptEditInsertAtSectionEdge(hybrid, gNegSec, 'watermark', 'end', gNegSec.protectedRanges);
  assert.equal(insGNeg.ok, true);
  assert.ok(insGNeg.nextText.endsWith('Global Negative: lowres, bad hands, blurry, watermark;'));
});

test('sequential_forward_insert_chain: 连续点选 3 个候选词锚点自动后移实现正序连插 + 原生 textarea 双向镜像同步 + 逆序 3 步 undo 无损逐帧还原', async () => {
  const { atlas, doc, FakeEvent } = setupBilingualTestEnv(1280);

  const backdrop = doc.createElement('div');
  backdrop.className = 'st-chatu8-edit-backdrop';
  const dialog = doc.createElement('div');
  dialog.className = 'st-chatu8-edit-dialog';
  const header = doc.createElement('div');
  header.className = 'st-chatu8-dialog-header';
  const textarea = doc.createElement('textarea');
  textarea.id = 'st-chatu8-edit-input';
  textarea.className = 'st-chatu8-edit-input';
  const initialPrompt = 'Character 1 Prompt: 1girl, smile | centers: [0.50, 0.50];';
  textarea.value = initialPrompt;
  dialog.appendChild(header);
  dialog.appendChild(textarea);
  backdrop.appendChild(dialog);
  doc.body.appendChild(backdrop);

  // 模拟智绘姬原生镜像高亮层监听 input 与 scroll
  let mirrorText = textarea.value;
  let mirrorInputEvents = 0;
  let mirrorScrollEvents = 0;
  textarea.addEventListener('input', () => {
    mirrorInputEvents++;
    mirrorText = textarea.value;
  });
  textarea.addEventListener('scroll', () => {
    mirrorScrollEvents++;
  });

  atlas.startChatu8BilingualObserver();
  const triggerBtn = header.querySelector('.fg-c8bi-trigger');
  assert.ok(triggerBtn);
  triggerBtn.dispatchEvent(new FakeEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 15));

  const panel = doc.querySelector('.fg-c8bi-panel');
  assert.ok(panel);

  // 开启插词模式，点选 smile 并故意设为「词前 (before)」，验证连续点选 3 个词依然正序排布在 smile 之前！
  panel.querySelector('[data-bi-toggle-ins]').dispatchEvent(new FakeEvent('click', { bubbles: true }));
  const smilePill = panel.querySelectorAll('.fg-c8bi-pill').find((el) => el.getAttribute('data-bi-raw') === 'smile');
  assert.ok(smilePill);
  smilePill.dispatchEvent(new FakeEvent('click', { bubbles: true }));
  const beforeSideBtn = panel.querySelector('[data-bi-ins-side="before"]');
  beforeSideBtn.dispatchEvent(new FakeEvent('click', { bubbles: true }));

  const snapshots = [initialPrompt];
  for (const queryZh of ['蓝发', '长发', '蓝丝带']) {
    const insInp = panel.querySelector('#fg_c8bi_ins_q');
    insInp.value = queryZh;
    insInp.dispatchEvent(new FakeEvent('input'));
    const candBtn = panel.querySelector('[data-bi-ins-tag]');
    assert.ok(candBtn, `搜索「${queryZh}」应命中离线词典候选按钮`);
    candBtn.dispatchEvent(new FakeEvent('click', { bubbles: true }));
    snapshots.push(textarea.value);
  }

  // 验证 3 步正序连插轨迹（绝不倒序变成 blue ribbon, long hair, blue hair）且镜像层 100% 同步
  assert.equal(snapshots[1], 'Character 1 Prompt: 1girl, blue hair, smile | centers: [0.50, 0.50];');
  assert.equal(snapshots[2], 'Character 1 Prompt: 1girl, blue hair, long hair, smile | centers: [0.50, 0.50];');
  assert.equal(snapshots[3], 'Character 1 Prompt: 1girl, blue hair, long hair, blue ribbon, smile | centers: [0.50, 0.50];');
  assert.equal(mirrorText, snapshots[3]);
  assert.equal(mirrorInputEvents, 3);
  assert.ok(mirrorScrollEvents >= 3);

  // 点击 3 次撤销按钮：按逆序逐帧无损回退 S3 -> S2 -> S1 -> S0，且镜像高亮层每帧实时同步
  for (let step = 2; step >= 0; step--) {
    const undoBtn = panel.querySelector('[data-bi-undo]');
    assert.ok(undoBtn, `第 ${3 - step} 次回退前撤销按钮必须存在`);
    undoBtn.dispatchEvent(new FakeEvent('click', { bubbles: true }));
    assert.equal(textarea.value, snapshots[step]);
    assert.equal(mirrorText, snapshots[step]);
  }
  assert.equal(panel.querySelector('[data-bi-undo]'), null, '3 步全部撤销完毕后撤销栈清空');
});
