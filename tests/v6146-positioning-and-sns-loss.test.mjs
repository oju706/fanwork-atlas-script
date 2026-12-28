import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/v690-wardrobe.mjs';

function createRealChatu8DomHarness(env) {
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

function simulateStChatu8FloorInsertion({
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

test('v6146-1 · 推文解析器全列数容错契约（3/4/5/6/7/8/9列 + 省略占位符- + 正文含竖线 + 尾随裸推文零丢失）', async t => {
  const { atlas } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const P = atlas.Chatu8SnsProtocol;

  const mixedXml = `<sns_replies>
@poster|贝莉卡|@verika|3分钟前|🔁 19 · ♡ 128
@reply|莉普|@lip_fed|1分钟前|笑死，6列省掉两个横杠也绝不能被当成点赞删掉！|♡ 42
@reply|三号机|@unit03|1分钟前|@verika|7列省掉认证横杠也必须完整保留正文|♡ 31
@reply|水手甲|@sailor|v|刚刚|@lip_fed|7列漏写末尾点赞列也能正常出评论
@reply|吃瓜路人乙|4列带赞无账号评论正文|♡ 12
@reply|极简路人丙|3列极简评论正文
@reply|损友丁|@friend_d|-|2分钟前|@verika|前半句吐槽 | 后半句带竖线|♡ 99
</sns_replies>`;

  const parsed = P.parseSnsRepliesFromXml(mixedXml);
  assert.ok(parsed && parsed.poster);
  assert.equal(parsed.poster.time, '3分钟前');
  assert.equal(parsed.replies.length, 6);
  assert.equal(parsed.replies[0].text, '笑死，6列省掉两个横杠也绝不能被当成点赞删掉！');
  assert.equal(parsed.replies[0].likesNum, 42);
  assert.equal(parsed.replies[1].text, '7列省掉认证横杠也必须完整保留正文');
  assert.equal(parsed.replies[1].replyTo, '@verika');
  assert.equal(parsed.replies[2].text, '7列漏写末尾点赞列也能正常出评论');
  assert.equal(parsed.replies[3].text, '4列带赞无账号评论正文');
  assert.equal(parsed.replies[4].text, '3列极简评论正文');
  assert.equal(parsed.replies[5].text, '前半句吐槽 | 后半句带竖线');

  const bareAfterClose = `<images>
<image>
<regex>甲板夜风</regex>
<size>832x1216</size>
<prompts><scene_composition>night deck, moonlight, ocean</scene_composition><character_1><prompt>1girl</prompt></character_1></prompts>
</image>
@poster|夜航日志|@night_deck|v|刚刚|♡ 66
@reply|副官|@adjutant|1分钟前|裸写在闭合标签外也能救回来！|♡ 15
</images>`;
  const blocks = P.extractChatu8ImageBlocks(bareAfterClose);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].sns?.replies?.[0]?.text, '裸写在闭合标签外也能救回来！');

  // 红队加固验证：前半段含 chinese text 的两张不同场景推文绝不误吞中间场景词、绝不撞 skeletonDigest
  const linkA = 'image###Scene Composition:1girl, solo focus, chibi inset, social media post, chinese text, outdoor cafe, sunset glow, text. Text: 笨蛋{{user}}！,832x1216;###';
  const linkB = 'image###Scene Composition:1girl, solo focus, chibi inset, social media post, chinese text, rainy night alley, neon sign, text. Text: 别跑{{user}}！,832x1216;###';
  const dA = P.digestChatu8ButtonLink(linkA);
  const dB = P.digestChatu8ButtonLink(linkB);
  assert.ok(dA.skeletonDigest && dB.skeletonDigest);
  assert.notEqual(dA.skeletonDigest, dB.skeletonDigest, '前半段含 chinese text 的不同场景推文绝不能因正则贪婪吞词导致 skeletonDigest 撞车');
  assert.notEqual(dA.sceneDigest, dB.sceneDigest, '不同场景推文的 sceneDigest 必须严格区分');
});

test('v6146-2 · 实机智绘姬同段头插 DOM 倒置 + <scene_composition> 内 Text 宏展开/词表替换：推文不丢评、彩蛋不串正片', async t => {
  const { atlas, ctx, env } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const sns = atlas.Chatu8SnsRuntime;
  atlas.installChatu8PreGenGate();
  sns.start();
  t.after(() => sns.stop());

  const paragraphs = [
    '第一段：海港酒馆灯火通明，众人围坐在橡木桌旁。',
    '末段：贝莉卡气鼓鼓地拍下被偷吃的草莓蛋糕发上动态。角落里一张无框剪影一闪而过。深夜露台还藏着一段番外彩蛋密语。',
  ];
  ctx.chat = [
    { mes: '开场', is_user: false, extra: {} },
    { mes: paragraphs.join('\n\n'), is_user: false, extra: {} },
  ];

  const rawXml = `<images>
<image>
<regex>海港酒馆灯火通明</regex>
<title_styled>酒馆开场</title_styled>
<size>1216x832</size>
<prompts><scene_composition>harbor tavern interior, warm lantern light, wooden tables</scene_composition><character_1><prompt>2girls, sitting</prompt><centers>0.5,0.5</centers></character_1></prompts>
</image>
<image>
<regex>贝莉卡气鼓鼓地拍下被偷吃的草莓蛋糕</regex>
<title_styled>蛋糕悬案动态</title_styled>
<size>832x1216</size>
<prompts>
<scene_composition>1girl, solo focus, chibi inset, fake phone screenshot, social media post, like and retweet, cafe table, half-eaten cake, chinese text, text. Text: 笨蛋{{user}}居然偷吃我的草莓蛋糕！</scene_composition>
<character_1><prompt>girl, chibi, circular profile picture icon, head only</prompt><centers>0.130,0.085</centers></character_1>
<character_2><prompt>girl, red twintails, pouting, pointing at plate</prompt><centers>0.500,0.575</centers></character_2>
</prompts>
<sns_replies>
@poster|贝莉卡|@verika_corsa|v|刚刚|🔁 34 · ♡ 210
@reply|莉普|@lip_fed|1分钟前|明明是你自己梦游吃掉了一半吧！|♡ 88
</sns_replies>
</image>
<image>
<regex>角落里一张无框剪影一闪而过</regex>
<title_styled>暗巷剪影</title_styled>
<size>1216x832</size>
<prompts><scene_composition>dark alley silhouette, heavy rain, dramatic shadow, single borderless full-page panel</scene_composition><character_1><prompt>1boy, dark cloak, speech bubble, chinese text, text. Text: {{char}}别追过来</prompt><centers>0.5,0.5</centers></character_1></prompts>
</image>
<image>
<regex>深夜露台还藏着一段番外彩蛋密语</regex>
<title_styled>【🎲番外彩蛋】露台夜话</title_styled>
<size>832x1216</size>
<prompts><scene_composition>polaroid photo, instant film, white border, moonlit balcony, two wine glasses, chinese text, text. Text: 只给{{user}}看的深夜特典</scene_composition><character_1><prompt>1girl, nightgown, blushing</prompt><centers>0.5,0.55</centers></character_1></prompts>
<polaroid_back>
@mode|story|🎲 深夜特典|贝莉卡
@line1|杯底还留着 **树莓甜酒的余温**
@line2|~~其实草莓蛋糕是特意留给你的~~
@foot|零点露台
</polaroid_back>
</image>
</images>`;

  ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'req_inv', floorId: 1 });
  ctx.eventSource.emit('ch-llm-image-gen-response', { id: 'req_inv', success: true, data: { reply: rawXml } });

  const { patchDoc } = createRealChatu8DomHarness(env);
  const dom = patchDoc(env.doc, env.doc.documentElement);
  const chatEl = dom.makeEl('div');
  chatEl.id = 'chat';
  const mesEl = dom.makeEl('div');
  mesEl.classList.add('mes');
  mesEl.setAttribute('mesid', '1');
  const mesText = dom.makeEl('div');
  mesText.classList.add('mes_text');
  env.doc.body.appendChild(chatEl);
  chatEl.appendChild(mesEl);
  mesEl.appendChild(mesText);

  const slots = simulateStChatu8FloorInsertion({
    dom,
    mesText,
    paragraphs,
    xmlItems: [
      { regex: '海港酒馆灯火通明', title: '酒馆开场', rawLink: 'image###Scene Composition:harbor tavern interior, warm lantern light, wooden tables,1216x832;Character 1 Prompt:2girls, sitting|centers:0.5,0.5;###' },
      { regex: '贝莉卡气鼓鼓地拍下被偷吃的草莓蛋糕', title: '蛋糕悬案动态', rawLink: 'image###Scene Composition:1girl, solo focus, chibi inset, fake phone screenshot, social media post, like and retweet, cafe table, half-eaten cake, chinese text, text. Text: 笨蛋{{user}}居然偷吃我的草莓蛋糕！,832x1216;Character 1 Prompt:girl, chibi, circular profile picture icon, head only|centers:0.130,0.085;Character 2 Prompt:girl, red twintails, pouting, pointing at plate|centers:0.500,0.575;###' },
      { regex: '角落里一张无框剪影一闪而过', title: '暗巷剪影', rawLink: 'image###Scene Composition:dark alley silhouette, heavy rain, dramatic shadow, single borderless full-page panel,1216x832;Character 1 Prompt:1boy, dark cloak, speech bubble, chinese text, text. Text: {{char}}别追过来|centers:0.5,0.5;###' },
      { regex: '深夜露台还藏着一段番外彩蛋密语', title: '【🎲番外彩蛋】露台夜话', rawLink: 'image###Scene Composition:polaroid photo, instant film, white border, moonlit balcony, two wine glasses, chinese text, text. Text: 只给{{user}}看的深夜特典,832x1216;Character 1 Prompt:1girl, nightgown, blushing|centers:0.5,0.55;###' },
    ],
  });

  const domBtns = mesEl.querySelectorAll('button.image-tag-button');
  assert.equal(domBtns[1], slots[3].btn);
  assert.equal(domBtns[2], slots[2].btn);
  assert.equal(domBtns[3], slots[1].btn);

  sns.sweepKnownSnsFloors();
  const rPlain = slots[2].renderImage();
  sns.sweepKnownSnsFloors();
  assert.equal(rPlain.container.classList.contains('fg-sns-bound'), false);
  assert.equal(rPlain.container.classList.contains('fg-polaroid-back-bound'), false);

  const rTweet = slots[1].renderImage();
  sns.sweepKnownSnsFloors();
  assert.equal(rTweet.container.classList.contains('fg-sns-bound'), true);
  const threadEl = rTweet.container.querySelector('.fg-sns-thread');
  const collectDeepText = (n) => !n ? '' : ((n.childNodes?.length ? n.childNodes : (n.children || [])).length ? (n.childNodes?.length ? n.childNodes : n.children).map(collectDeepText).join('') : (n.textContent || ''));
  assert.match(collectDeepText(threadEl.shadowRoot || threadEl), /明明是你自己梦游吃掉了一半吧/);

  const rEgg = slots[3].renderImage();
  sns.sweepKnownSnsFloors();
  assert.equal(rEgg.container.classList.contains('fg-polaroid-back-bound'), true);
  assert.equal(rEgg.container.classList.contains('fg-sns-bound'), false);
});

test('v6146-3 · Iframe 渲染楼层预绑后出图不丢卡 (mesId 反查宿主 .mes) + 跨 <p> 段落锚点匹配', async t => {
  const { atlas, ctx, env } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const sns = atlas.Chatu8SnsRuntime;
  atlas.installChatu8PreGenGate();
  sns.start();
  t.after(() => sns.stop());

  ctx.chat = [
    { mes: '开场', is_user: false, extra: {} },
    { mes: 'Iframe 楼层推文测试', is_user: false, extra: {} },
  ];

  const iframeXml = `<images>
<image>
<regex>星港列车驶过跨海大桥</regex>
<title_styled>跨海夜车</title_styled>
<size>832x1216</size>
<prompts><scene_composition>starport train crossing sea bridge, neon reflection, night sky</scene_composition><character_1><prompt>1girl, window seat</prompt></character_1></prompts>
<sns_replies>
@poster|星港旅人|@star_train|v|刚刚|🔁 9 · ♡ 77
@reply|列车长|@conductor|1分钟前|下一站终点站，别坐过头啦！|♡ 21
</sns_replies>
</image>
</images>`;

  ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'req_iframe', floorId: 1 });
  ctx.eventSource.emit('ch-llm-image-gen-response', { id: 'req_iframe', success: true, data: { reply: iframeXml } });

  const { patchDoc } = createRealChatu8DomHarness(env);
  const outerDom = patchDoc(env.doc, env.doc.documentElement);
  const chatEl = outerDom.makeEl('div');
  chatEl.id = 'chat';
  const mesEl = outerDom.makeEl('div');
  mesEl.classList.add('mes');
  mesEl.setAttribute('mesid', '1');
  const iframeEl = outerDom.makeEl('iframe');
  env.doc.body.appendChild(chatEl);
  chatEl.appendChild(mesEl);
  mesEl.appendChild(iframeEl);

  const idocRoot = env.makeEl('html');
  const idocHead = env.makeEl('head');
  const idocBody = env.makeEl('body');
  idocRoot.appendChild(idocHead);
  idocRoot.appendChild(idocBody);
  const idoc = {
    documentElement: idocRoot,
    head: idocHead,
    body: idocBody,
    createElement: (tag) => { const el = env.makeEl(tag); el.ownerDocument = idoc; return el; },
    createElementNS: (_ns, tag) => { const el = env.makeEl(tag); el.ownerDocument = idoc; return el; },
    getElementById: (id) => idoc.querySelector(`#${id}`),
    addEventListener: () => {},
  };
  const innerDom = patchDoc(idoc, idocRoot);
  iframeEl.contentDocument = idoc;

  const pProse = innerDom.makeEl('p');
  pProse.appendChild(innerDom.makeText('星港列车驶过跨海大桥，窗外霓虹倒映在海面上。'));
  const pSlot = innerDom.makeEl('p');
  const btn = innerDom.makeEl('button');
  btn.classList.add('image-tag-button');
  const link = 'image###Scene Composition:starport train crossing sea bridge, neon reflection, night sky,832x1216;Character 1 Prompt:1girl, window seat|centers:;###';
  btn.dataset.link = link;
  btn.setAttribute('data-link', link);
  const span = innerDom.makeEl('span');
  span.classList.add('st-chatu8-image-span');
  pSlot.appendChild(btn);
  pSlot.appendChild(span);
  idocBody.appendChild(pProse);
  idocBody.appendChild(pSlot);

  sns.sweepKnownSnsFloors();
  assert.equal(atlas.Chatu8SnsStore.readMessageCards(ctx.chat[1]).length, 1);

  const container = innerDom.makeEl('div');
  container.classList.add('st-chatu8-image-container');
  const img = innerDom.makeEl('img');
  img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#iframe';
  container.appendChild(img);
  span.appendChild(container);

  const res = sns.sweepKnownSnsFloors();
  assert.equal(container.classList.contains('fg-sns-bound'), true);
  assert.equal(res.pendingFloors, 0);
});

test('v6146-4 · dual-core 全载体评论楼完整 <sns_replies> 模板、手札专场豁免与单格轮换零指令冲突契约', async t => {
  const { atlas } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const D = atlas.DirectorDualCore;

  const univ = D.buildUniversalAttachmentProtocol({ polaroidBackScope: 'polaroid', polaroidBackFlavor: 'random', snsAttachmentScope: 'selected' }, '开', '单格_轮换', 31);
  assert.match(univ, /<sns_replies>[\s\S]*@poster\|[\s\S]*@reply\|[\s\S]*<\/sns_replies>/);

  const vars = D.buildSingleProtocolVars(
    { sBase: true, sCarriers: ['polaroid', 'tweet'], mBase: true, mCarriers: [] },
    '开', '单格_轮换', '双格手札', 31, null,
    { polaroidBackScope: 'selected', polaroidBackFlavor: 'random', snsAttachmentScope: 'all' }
  );
  assert.doesNotMatch(vars['单格轮换前端附加协议'], /严禁输出 <sns_replies>/);

  const tweetOnlyUniv = D.buildUniversalAttachmentProtocol({ polaroidBackScope: 'polaroid', polaroidBackFlavor: 'random', snsAttachmentScope: 'tweet' }, '开', '单格_推文', 31);
  assert.doesNotMatch(tweetOnlyUniv, /<polaroid_back>/);

  // 红队加固验证：真实手札专场 mode 名为 '单格_手札' / '多格_手札'，必须豁免全载体挂件
  assert.equal(D.buildUniversalAttachmentProtocol({ polaroidBackScope: 'all', snsAttachmentScope: 'all' }, '开', '单格_手札', 31), D.UNIVERSAL_ATTACH_DEFAULT);
  assert.equal(D.buildUniversalAttachmentProtocol({ polaroidBackScope: 'all', snsAttachmentScope: 'all' }, '开', '多格_手札', 31), D.UNIVERSAL_ATTACH_DEFAULT);
});
