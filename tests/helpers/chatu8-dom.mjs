export function createRealChatu8DomHarness(env) {
  const matchSimple = (el, sel) => {
    if (!el || el.nodeType !== 1) return false;
    const clean = sel.replace(/:scope/g, '').replace(/:not\([^)]+\)/g, '').trim();
    for (const m of sel.matchAll(/:not\(([^)]+)\)/g)) {
      if (m[1].startsWith('.') && el.classList?.contains(m[1].slice(1))) return false;
    }
    const tagM = clean.match(/^[a-zA-Z0-9_-]+/);
    if (tagM && String(el.tagName || '').toUpperCase() !== tagM[0].toUpperCase()) return false;
    for (const cm of clean.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      if (!el.classList?.contains(cm[1])) return false;
    }
    for (const am of clean.matchAll(/\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g)) {
      const attrName = am[1];
      let val = el.getAttribute?.(attrName);
      if ((val === null || val === undefined) && attrName.startsWith('data-') && el.dataset) {
        const camel = attrName.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        if (el.dataset[camel] !== undefined) val = String(el.dataset[camel]);
      }
      if (val === null || val === undefined) return false;
      if (am[2] !== undefined && String(val) !== am[2]) return false;
    }
    return Boolean(clean);
  };
  const matchChain = (el, chain) => {
    const tokens = chain.replace(/>/g, ' ').trim().split(/\s+/).filter(t => t && t !== ':scope');
    if (!tokens.length) return false;
    let cur = el;
    if (!matchSimple(cur, tokens[tokens.length - 1])) return false;
    for (let i = tokens.length - 2; i >= 0; i--) {
      let p = cur.parentNode, ok = false;
      while (p) { if (matchSimple(p, tokens[i])) { cur = p; ok = true; break; } p = p.parentNode; }
      if (!ok) return false;
    }
    return true;
  };
  const walkSel = (node, sel, acc = []) => {
    const alts = sel.split(',').map(s => s.trim()).filter(Boolean);
    for (const ch of (node.children || [])) {
      if (alts.some(a => matchChain(ch, a))) acc.push(ch);
      walkSel(ch, sel, acc);
    }
    return acc;
  };

  const patchDoc = (doc, rootEl) => {
    const bindSelectors = (el) => {
      el.matches = (s) => s.split(',').map(x => x.trim()).filter(Boolean).some(a => matchChain(el, a));
      el.querySelectorAll = (s) => walkSel(el, s, []);
      el.querySelector = (s) => walkSel(el, s, [])[0] || null;
      el.closest = (s) => {
        const alts = s.split(',').map(x => x.trim()).filter(Boolean);
        for (let c = el; c && c.nodeType === 1; c = c.parentNode) if (alts.some(a => matchChain(c, a))) return c;
        return null;
      };
    };
    bindSelectors(rootEl);
    doc.querySelectorAll = (s) => walkSel(rootEl, s, []);
    doc.querySelector = (s) => walkSel(rootEl, s, [])[0] || null;

    const attach = (el) => {
      if (!el || el.__fgV6146Patched) return el;
      el.__fgV6146Patched = true;
      const initRawTxt = (!el.children?.length && typeof el.textContent === 'string') ? el.textContent : '';
      el._rawText = initRawTxt;
      bindSelectors(el);
      el.ownerDocument = doc;
      Object.defineProperty(el, 'isConnected', {
        configurable: true,
        get() { for (let c = el; c; c = c.parentNode) if (c === rootEl) return true; return false; },
      });
      el.childNodes = el.childNodes || [];
      el.children = el.children || [];
      const sync = () => {
        for (let i = 0; i < el.childNodes.length; i++) {
          el.childNodes[i].previousSibling = i > 0 ? el.childNodes[i - 1] : null;
          el.childNodes[i].nextSibling = i < el.childNodes.length - 1 ? el.childNodes[i + 1] : null;
        }
        try { el.lastChild = el.childNodes.length ? el.childNodes[el.childNodes.length - 1] : null; } catch {}
      };
      Object.defineProperty(el, 'textContent', {
        configurable: true,
        get() {
          if (!el.childNodes.length) return el._rawText || '';
          return el.childNodes.map(n => n.textContent || '').join('');
        },
        set(v) {
          el.childNodes.length = 0;
          el.children.length = 0;
          el._rawText = String(v ?? '');
          sync();
        },
      });
      const detach = (ch) => {
        const p = ch.parentNode;
        if (!p) return;
        if (Array.isArray(p.childNodes)) {
          const idx = p.childNodes.indexOf(ch);
          if (idx >= 0) p.childNodes.splice(idx, 1);
        }
        if (ch.nodeType === 1 && Array.isArray(p.children)) {
          const eIdx = p.children.indexOf(ch);
          if (eIdx >= 0) p.children.splice(eIdx, 1);
        }
        ch.parentNode = null;
      };
      el.appendChild = (ch) => {
        if (!ch) return ch;
        if (ch.nodeType === 1) attach(ch);
        detach(ch);
        ch.parentNode = el;
        ch.ownerDocument = doc;
        el.childNodes.push(ch);
        if (ch.nodeType === 1) el.children.push(ch);
        el._rawText = '';
        sync();
        return ch;
      };
      el.insertBefore = (ch, ref) => {
        if (!ref) return el.appendChild(ch);
        if (ch.nodeType === 1) attach(ch);
        detach(ch);
        const ci = el.childNodes.indexOf(ref);
        if (ci >= 0) el.childNodes.splice(ci, 0, ch);
        else el.childNodes.push(ch);
        if (ch.nodeType === 1) {
          let nextEl = null;
          for (let k = (ci >= 0 ? ci + 1 : 0); k < el.childNodes.length; k++) {
            if (el.childNodes[k].nodeType === 1 && el.childNodes[k] !== ch) { nextEl = el.childNodes[k]; break; }
          }
          const ei = nextEl ? el.children.indexOf(nextEl) : -1;
          if (ei >= 0) el.children.splice(ei, 0, ch);
          else el.children.push(ch);
        }
        ch.parentNode = el;
        ch.ownerDocument = doc;
        sync();
        return ch;
      };
      el.removeChild = (ch) => { detach(ch); sync(); return ch; };
      el.remove = () => { if (el.parentNode?.removeChild) el.parentNode.removeChild(el); };
      el.compareDocumentPosition = (other) => {
        const order = [];
        const walk = (n) => {
          if (!n) return;
          order.push(n);
          for (const c of (n.childNodes?.length ? n.childNodes : (n.children || []))) walk(c);
        };
        walk(rootEl);
        const ia = order.indexOf(el), ib = order.indexOf(other);
        if (ia < 0 || ib < 0 || ia === ib) return 0;
        return ib > ia ? 4 : 2;
      };
      for (const c of [...el.children]) {
        attach(c);
        if (!el.childNodes.includes(c)) el.childNodes.push(c);
      }
      sync();
      return el;
    };

    const makeText = (t) => ({ nodeType: 3, textContent: String(t || ''), parentNode: null, previousSibling: null, nextSibling: null, ownerDocument: doc });
    const makeEl = (tag) => attach(env.makeEl(tag));
    return { attach, makeText, makeEl };
  };

  return { patchDoc };
}

export function simulateStChatu8FloorInsertion({
  dom,
  mesText,
  paragraphs,
  xmlItems,
  macroMap = { '{{user}}': '舰长亚历克斯', '{{char}}': '贝莉卡' },
  wordMap = { '草莓蛋糕': '限定莓果塔' },
  withTitlePrefix = true,
  seenRegexDedup = true,
}) {
  const seenRegex = new Set();
  const pNodes = paragraphs.map((pText, idx) => {
    const tNode = dom.makeText(pText);
    mesText.appendChild(tNode);
    if (idx < paragraphs.length - 1) {
      mesText.appendChild(dom.makeEl('br'));
      mesText.appendChild(dom.makeEl('br'));
    }
    return { text: pText, tNode, firstTailInserted: null };
  });

  const expandMacrosAndWords = (str) => {
    let s = String(str || '');
    for (const [k, v] of Object.entries(wordMap)) s = s.split(k).join(v);
    for (const [k, v] of Object.entries(macroMap)) s = s.split(k).join(v);
    return s;
  };

  const createdSlots = [];
  for (let i = 0; i < xmlItems.length; i++) {
    const item = xmlItems[i];
    if (seenRegexDedup && item.regex) {
      if (seenRegex.has(item.regex)) continue;
      seenRegex.add(item.regex);
    }
    let pIdx = pNodes.findIndex(p => item.regex && p.text.includes(item.regex.slice(0, 6)));
    if (pIdx < 0) pIdx = pNodes.length - 1;
    const pRec = pNodes[pIdx];
    const insertBeforeRef = pRec.firstTailInserted || pRec.tNode.nextSibling;

    let headOfThisItem = null;
    if (withTitlePrefix && item.title) {
      const pWrap = dom.makeEl('p');
      const imgTag = dom.makeEl('image');
      const font = dom.makeEl('font');
      font.setAttribute('color', 'steelblue');
      font.textContent = `[${item.title}]`;
      imgTag.appendChild(font);
      pWrap.appendChild(imgTag);
      mesText.insertBefore(pWrap, insertBeforeRef);
      headOfThisItem = pWrap;
    }

    const btn = dom.makeEl('button');
    btn.classList.add('image-tag-button', 'st-chatu8-image-button');
    btn.textContent = '生成图片';
    const expandedLink = expandMacrosAndWords(item.rawLink);
    btn.dataset.link = expandedLink;
    btn.setAttribute('data-link', expandedLink);
    if (item.requestId) {
      btn.dataset.requestId = item.requestId;
      btn.setAttribute('data-request-id', item.requestId);
    }
    mesText.insertBefore(btn, insertBeforeRef);
    if (!headOfThisItem) headOfThisItem = btn;

    const span = dom.makeEl('span');
    span.classList.add('st-chatu8-image-span');
    if (item.requestId) {
      span.dataset.requestId = item.requestId;
      span.setAttribute('data-request-id', item.requestId);
    }
    mesText.insertBefore(span, insertBeforeRef);
    pRec.firstTailInserted = headOfThisItem;

    createdSlots.push({
      xmlIndex: i,
      btn,
      span,
      renderImage() {
        const wrap = dom.makeEl('div');
        wrap.classList.add('st-chatu8-collapse-wrapper');
        const content = dom.makeEl('div');
        content.classList.add('st-chatu8-collapse-content');
        const container = dom.makeEl('div');
        container.classList.add('st-chatu8-image-container');
        const img = dom.makeEl('img');
        img.src = `data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#${i}`;
        container.appendChild(img);
        content.appendChild(container);
        wrap.appendChild(content);
        span.appendChild(wrap);
        return { container, img };
      },
    });
  }
  return createdSlots;
}
