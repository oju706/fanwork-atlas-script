// 复用图鉴浏览器测试环境，包含 DOM、事件清理、存储及 IndexedDB 不可用的回退场景。
export function setupTestDom() {
  const localMap = new Map(), sessionMap = new Map(), byId = new Map();
  const makeET = () => {
    const list = [];
    return {
      addEventListener(type, fn, opts) {
        if (typeof fn !== 'function') return;
        const sig = opts && typeof opts === 'object' ? opts.signal : null;
        if (sig?.aborted) return;
        const rec = { type, fn, cap: typeof opts === 'boolean' ? opts : Boolean(opts?.capture) };
        list.push(rec);
        sig?.addEventListener?.('abort', () => { const i = list.indexOf(rec); if (i >= 0) list.splice(i, 1); }, { once: true });
      },
      removeEventListener(type, fn, opts) {
        const cap = typeof opts === 'boolean' ? opts : Boolean(opts?.capture);
        const i = list.findIndex((x) => x.type === type && x.fn === fn && x.cap === cap);
        if (i >= 0) list.splice(i, 1);
      },
      dispatchEvent(ev) {
        if (!ev.target) ev.target = this;
        for (const it of list.slice()) { if (it.type === ev.type) { it.fn(ev); if (ev._stopImm) break; } }
        return true;
      },
    };
  };
  const winET = makeET(), docET = makeET();
  const reg = (n) => { if (n?.id) byId.set(String(n.id), n); n?.children?.forEach(reg); };
  const unreg = (n) => { if (n?.id && byId.get(String(n.id)) === n) byId.delete(String(n.id)); n?.children?.forEach(unreg); };
  const makeEl = (tag = 'div') => {
    const cls = new Set(), attrs = new Map(), et = makeET();
    let htmlStr = '';
    const el = {
      nodeType: 1, tagName: String(tag).toUpperCase(), _id: '', className: '', textContent: '',
      value: '', checked: false, disabled: false, hidden: false, open: false, scrollTop: 0, dataset: {},
      parentNode: null, children: [],
      get id() { return this._id; },
      set id(v) { if (this._id && byId.get(this._id) === this) byId.delete(this._id); this._id = String(v || ''); if (this._id && this.isConnected) byId.set(this._id, this); },
      get isConnected() { for (let c = this; c; c = c.parentNode) if (c === doc.documentElement) return true; return false; },
      get firstChild() { return this.children[0] || null; },
      style: { display: '', setProperty(k, v) { this[k] = String(v); }, getPropertyValue: () => '' },
      classList: {
        add: (...ns) => ns.forEach((n) => n && cls.add(n)), remove: (...ns) => ns.forEach((n) => cls.delete(n)),
        toggle(n, f) { const on = f === undefined ? !cls.has(n) : Boolean(f); on ? cls.add(n) : cls.delete(n); return on; },
        contains: (n) => cls.has(n),
      },
      setAttribute(k, v) {
        attrs.set(k, String(v)); if (k === 'id') this.id = v;
        if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null), removeAttribute: (k) => attrs.delete(k),
      appendChild(ch) { if (!ch) return ch; ch.parentNode?.removeChild(ch); ch.parentNode = this; this.children.push(ch); if (this.isConnected) reg(ch); return ch; },
      append(...ns) { ns.forEach((n) => typeof n === 'object' && n && this.appendChild(n)); },
      replaceChildren(...ns) { this.children.slice().forEach((c) => this.removeChild(c)); this.append(...ns); },
      removeChild(ch) { const i = this.children.indexOf(ch); if (i >= 0) { this.children.splice(i, 1); unreg(ch); ch.parentNode = null; } return ch; },
      remove() { this.parentNode?.removeChild(this); }, after(n) { if (this.parentNode && n) this.parentNode.appendChild(n); },
      contains(o) { for (let c = o; c; c = c.parentNode) if (c === this) return true; return false; },
      cloneNode: () => makeEl(tag), focus() { doc.activeElement = this; }, select() {}, scrollIntoView() {},
      showModal() { this.open = true; attrs.set('open', ''); }, close() { this.open = false; attrs.delete('open'); },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 360, bottom: 640, width: 360, height: 640 }),
      click() { this.dispatchEvent({ type: 'click', target: this, preventDefault() {}, stopPropagation() {} }); },
      addEventListener: et.addEventListener, removeEventListener: et.removeEventListener, dispatchEvent: et.dispatchEvent,
      get innerHTML() { return htmlStr; },
      set innerHTML(h) {
        this.children.slice().forEach((c) => this.removeChild(c)); htmlStr = String(h || '');
        let m; const re = /<([a-zA-Z0-9]+)\b([^>]*)>/g;
        while ((m = re.exec(htmlStr)) !== null) {
          const idM = m[2].match(/\bid="([^"]+)"/);
          if (!idM && m[1].toLowerCase() !== 'button' && !m[2].includes('data-dir-')) continue;
          const ch = makeEl(m[1]); if (idM) ch.id = idM[1];
          for (const [, name, value] of m[2].matchAll(/\b(data-[\w-]+)="([^"]*)"/g)) ch.setAttribute(name, value);
          if (/\shidden\b/.test(m[2])) ch.hidden = true;
          if (/\sdisabled(?:\s|=|$)/.test(m[2])) ch.disabled = true;
          const cm = m[2].match(/\bclass="([^"]+)"/); if (cm) { ch.className = cm[1]; cm[1].split(/\s+/).filter(Boolean).forEach((c) => ch.classList.add(c)); }
          this.appendChild(ch);
        }
        for (const cn of ['fg-tabs', 'fg-body', 'fg-cast-foot', 'fg-kpi-label', 'fg-cast-empty']) {
          if (htmlStr.includes(cn) && !this.children.some((c) => c.classList.contains(cn))) { const b = makeEl('div'); b.classList.add(cn); this.appendChild(b); }
        }
      },
    };
    const matchS = (n, s) => (s[0] === '#' && !/[\s.\[:]/.test(s)) ? n.id === s.slice(1)
      : (s[0] === '.' && !/[\s#\[:]/.test(s)) ? n.classList.contains(s.slice(1))
      : /^\[data-[\w-]+\]$/.test(s) ? n.getAttribute(s.slice(1, -1)) !== null
      : s === 'button' ? n.tagName === 'BUTTON'
      : /^\.fg-tab\[data-tab="([^"]+)"\]$/.test(s) ? (n.classList.contains('fg-tab') && n.dataset.tab === s.match(/"([^"]+)"/)[1]) : false;
    const walk = (rn, sel, all = false, acc = []) => {
      const ps = sel.split(',').map((x) => x.trim()).filter(Boolean);
      for (const c of rn.children) { if (ps.some((p) => matchS(c, p))) { acc.push(c); if (!all) return acc; } walk(c, sel, all, acc); if (!all && acc.length) return acc; }
      return acc;
    };
    el.querySelector = (s) => (s[0] === '#' && !/[\s.\[:]/.test(s)) ? ((byId.get(s.slice(1)) && el.contains(byId.get(s.slice(1)))) ? byId.get(s.slice(1)) : null) : (walk(el, s, false)[0] || null);
    el.querySelectorAll = (s) => walk(el, s, true);
    el.closest = (s) => {
      for (let n = el; n; n = n.parentNode) if (matchS(n, s)) return n;
      return null;
    };
    return el;
  };
  const doc = {
    activeElement: null, head: null, body: null, documentElement: null, createElement: (t) => makeEl(t),
    getElementById: (id) => byId.get(String(id)) || null,
    querySelector: (s) => (s[0] === '#' && !/[\s.\[:]/.test(s)) ? (byId.get(s.slice(1)) || null) : doc.documentElement.querySelector(s),
    querySelectorAll: (s) => doc.documentElement.querySelectorAll(s),
    addEventListener: docET.addEventListener, removeEventListener: docET.removeEventListener, dispatchEvent: docET.dispatchEvent,
  };
  doc.documentElement = makeEl('html'); doc.head = makeEl('head'); doc.body = makeEl('body'); doc.documentElement.append(doc.head, doc.body);
  Object.assign(globalThis, {
    window: globalThis, parent: globalThis, document: doc, innerWidth: 1280, innerHeight: 820,
    indexedDB: { open() { const r = {}; queueMicrotask(() => r.onerror?.()); return r; } },
    visualViewport: { width: 1280, height: 820, offsetTop: 0, addEventListener() {}, removeEventListener() {} },
    MutationObserver: class { observe() {} disconnect() {} }, Event: class { constructor(t) { this.type = t; } },
    addEventListener: winET.addEventListener, removeEventListener: winET.removeEventListener, dispatchEvent: winET.dispatchEvent,
    localStorage: { getItem: (k) => (localMap.has(k) ? localMap.get(k) : null), setItem: (k, v) => localMap.set(k, String(v)), removeItem: (k) => localMap.delete(k) },
    sessionStorage: { getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null), setItem: (k, v) => sessionMap.set(k, String(v)), removeItem: (k) => sessionMap.delete(k) },
  });
  delete globalThis.__ST_FANWORK_GREENLIGHT_CTRL__;
  return {
    doc, localMap, makeEl,
    pressEscape: () => globalThis.dispatchEvent({ type: 'keydown', key: 'Escape', _stopImm: false, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() { this._stopImm = true; } }),
  };
}
