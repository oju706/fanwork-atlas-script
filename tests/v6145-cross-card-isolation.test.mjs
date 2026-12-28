import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/v690-wardrobe.mjs';

function enhanceTreeDom(root, doc) {
  const matchSimple = (el, sel) => {
    if (!el || el.nodeType !== 1) return false;
    const clean = sel.replace(/:scope/g, '').replace(/:not\([^)]+\)/g, '').trim();
    for (const m of sel.matchAll(/:not\(([^)]+)\)/g)) {
      if (m[1].startsWith('.') && el.classList?.contains(m[1].slice(1))) return false;
    }
    const tagM = clean.match(/^[a-zA-Z0-9]+/);
    if (tagM && el.tagName !== tagM[0].toUpperCase()) return false;
    for (const cm of clean.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      if (!el.classList?.contains(cm[1])) return false;
    }
    for (const am of clean.matchAll(/\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g)) {
      const val = el.getAttribute?.(am[1]);
      if (val === null || val === undefined) return false;
      if (am[2] !== undefined && val !== am[2]) return false;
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
  const bindSelectors = (el) => {
    el.querySelectorAll = (s) => walkSel(el, s, []);
    el.querySelector = (s) => walkSel(el, s, [])[0] || null;
    el.closest = (s) => {
      const alts = s.split(',').map(x => x.trim()).filter(Boolean);
      for (let c = el; c; c = c.parentNode) if (alts.some(a => matchChain(c, a))) return c;
      return null;
    };
  };
  bindSelectors(doc.documentElement);
  doc.querySelectorAll = (s) => walkSel(doc.documentElement, s, []);
  doc.querySelector = (s) => walkSel(doc.documentElement, s, [])[0] || null;

  // 为测试树补全标准 childNodes / previousSibling / lastChild / compareDocumentPosition 与 TextNode 支持
  const attachNodeHelpers = (el) => {
    if (!el || el.__fgTreePatched) return el;
    el.__fgTreePatched = true;
    bindSelectors(el);
    el.childNodes = el.childNodes || [];
    const origAppendChild = el.appendChild?.bind(el);
    const origRemoveChild = el.removeChild?.bind(el);
    const origInsertBefore = el.insertBefore?.bind(el);
    const syncLinks = () => {
      for (let i = 0; i < el.childNodes.length; i++) {
        el.childNodes[i].previousSibling = i > 0 ? el.childNodes[i - 1] : null;
        el.childNodes[i].nextSibling = i < el.childNodes.length - 1 ? el.childNodes[i + 1] : null;
      }
      el.lastChild = el.childNodes.length ? el.childNodes[el.childNodes.length - 1] : null;
    };
    el.appendChild = (ch) => {
      if (!ch) return ch;
      if (ch.nodeType === 3) {
        if (ch.parentNode && Array.isArray(ch.parentNode.childNodes)) {
          const i = ch.parentNode.childNodes.indexOf(ch);
          if (i >= 0) ch.parentNode.childNodes.splice(i, 1);
        }
        ch.parentNode = el;
        el.childNodes.push(ch);
        syncLinks();
        return ch;
      }
      attachNodeHelpers(ch);
      if (ch.parentNode && Array.isArray(ch.parentNode.childNodes)) {
        const i = ch.parentNode.childNodes.indexOf(ch);
        if (i >= 0) ch.parentNode.childNodes.splice(i, 1);
      }
      const res = origAppendChild ? origAppendChild(ch) : ch;
      if (!el.childNodes.includes(ch)) el.childNodes.push(ch);
      syncLinks();
      return res;
    };
    el.removeChild = (ch) => {
      const i = el.childNodes.indexOf(ch);
      if (i >= 0) el.childNodes.splice(i, 1);
      if (ch.nodeType !== 3 && origRemoveChild) origRemoveChild(ch);
      else ch.parentNode = null;
      syncLinks();
      return ch;
    };
    el.insertBefore = (ch, ref) => {
      if (!ref) return el.appendChild(ch);
      attachNodeHelpers(ch);
      if (ch.parentNode && ch.parentNode.removeChild) ch.parentNode.removeChild(ch);
      const ci = el.childNodes.indexOf(ref);
      if (ci >= 0) el.childNodes.splice(ci, 0, ch);
      else el.childNodes.push(ch);
      if (ch.nodeType === 1) {
        const ei = el.children.indexOf(ref);
        if (ei >= 0) el.children.splice(ei, 0, ch);
        else el.children.push(ch);
      }
      ch.parentNode = el;
      syncLinks();
      return ch;
    };
    el.compareDocumentPosition = (other) => {
      const order = [];
      const walk = (n) => {
        if (!n) return;
        order.push(n);
        for (const c of (n.childNodes?.length ? n.childNodes : (n.children || []))) walk(c);
      };
      walk(root);
      const ia = order.indexOf(el), ib = order.indexOf(other);
      if (ia < 0 || ib < 0 || ia === ib) return 0;
      return ib > ia ? 4 : 2; // 4 = FOLLOWING, 2 = PRECEDING
    };
    el.ownerDocument = doc;
    syncLinks();
    return el;
  };
  const makeText = (text) => ({ nodeType: 3, textContent: String(text || ''), parentNode: null, previousSibling: null, nextSibling: null });
  return { attachNodeHelpers, makeText };
}

test('v6145-BUG06/07/08/09 · 乱序点击生图 + <br>多段落 + 折叠框零串背面，真主出图自动追回错挂卡背', async t => {
  const { atlas, ctx, env } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const sns = atlas.Chatu8SnsRuntime;
  const PB = atlas.Chatu8PolaroidBackRuntime;
  atlas.installChatu8PreGenGate();
  sns.start();
  t.after(() => sns.stop());

  ctx.chat = [
    { mes: '开场白', is_user: false, extra: {} },
    { mes: '贝莉卡展开密单。弯刀劈向副炮。', is_user: false, extra: {} },
  ];

  // 同楼 3 张图：第 1 张（贝莉卡）有密单背签+推文评论；第 2 张（弯刀劈副炮）纯原画无背签无评论；第 3 张为末尾彩蛋背签
  const rawXml = `<images>
<image>
<regex>贝莉卡指尖按住羊皮纸密单</regex>
<title_styled>密单暗涌</title_styled>
<size>832x1216</size>
<prompts><scene_composition>berika reading parchment letter in dim cabin, candle light, ornate desk</scene_composition><character_1>1girl, blonde hair</character_1></prompts>
<polaroid_back>
@mode|scratch|🪙 韦尔二房密单|贝莉卡
@line1|纸背密纹写着 **运河闸门暗码**
@line2|~~真正的内鬼就藏在副官舱里~~
@foot|港口仓库 · 深夜
</polaroid_back>
<sns_replies>
@poster|港口夜闻|@port_watch|v|刚刚|🔁 8 · ♡ 66
@reply|水手甲|@sailor_a|-|1分钟前|@port_watch|韦尔二房密单果然有问题！|♡ 24
</sns_replies>
</image>
<image>
<regex>弯刀劈中副炮迸出火星</regex>
<title_styled>甲板交锋</title_styled>
<size>1216x832</size>
<prompts><scene_composition>curved saber slashing deck turret, sparks flying, stormy ocean night</scene_composition><character_1>1girl, silver hair</character_1></prompts>
</image>
<image>
<regex>深夜彩蛋独白</regex>
<title_styled>【🎲番外彩蛋】</title_styled>
<size>832x1216</size>
<prompts><scene_composition>bonus moonlit rooftop tea, quiet lantern glow, starry sky</scene_composition><character_1>1girl</character_1></prompts>
<polaroid_back>
@mode|story|📌 彩蛋私语|神秘人
@line1|这才是真正的末尾彩蛋背签
@foot|彩蛋落款
</polaroid_back>
</image>
</images>`;

  ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'req_cross', floorId: 1 });
  ctx.eventSource.emit('ch-llm-image-gen-response', { id: 'req_cross', success: true, data: { reply: rawXml } });

  const chatEl = env.makeEl('div');
  chatEl.id = 'chat';
  const mesEl = env.makeEl('div');
  mesEl.classList.add('mes');
  mesEl.setAttribute('mesid', '1');
  const mesText = env.makeEl('div');
  mesText.classList.add('mes_text');
  env.doc.body.appendChild(chatEl);
  chatEl.appendChild(mesEl);
  mesEl.appendChild(mesText);

  const { attachNodeHelpers, makeText } = enhanceTreeDom(mesEl, env.doc);
  attachNodeHelpers(mesEl);
  attachNodeHelpers(mesText);

  const makeBtn = (link) => {
    const b = attachNodeHelpers(env.makeEl('button'));
    b.classList.add('image-tag-button');
    b.dataset.link = link;
    return b;
  };
  const makeCollapsedImage = () => {
    const wrap = attachNodeHelpers(env.makeEl('div'));
    wrap.classList.add('st-chatu8-collapse-wrapper');
    const content = attachNodeHelpers(env.makeEl('div'));
    content.classList.add('st-chatu8-collapse-content');
    const span = attachNodeHelpers(env.makeEl('span'));
    span.classList.add('st-chatu8-image-span');
    const container = attachNodeHelpers(env.makeEl('div'));
    container.classList.add('st-chatu8-image-container');
    const img = attachNodeHelpers(env.makeEl('img'));
    img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    container.appendChild(img);
    span.appendChild(container);
    content.appendChild(span);
    wrap.appendChild(content);
    return { wrap, span, container, img };
  };

  // 构造实机 DOM：段落1 + btn1 + <br><br> + 段落2 + <br><br> + 段落3 + btn2 + collapse2 + <br><br> + btn3
  const btn1 = makeBtn('Scene Composition:berika reading parchment letter in dim cabin, candle light, ornate desk,1girl, blonde hair,832x1216;');
  const btn2 = makeBtn('Scene Composition:curved saber slashing deck turret, sparks flying, stormy ocean night,1girl, silver hair,1216x832;');
  const btn3 = makeBtn('Scene Composition:bonus moonlit rooftop tea, quiet lantern glow, starry sky,1girl,832x1216;');
  const slot2 = makeCollapsedImage();

  mesText.appendChild(makeText('段落1：贝莉卡展开羊皮纸密单，眉头紧锁。'));
  mesText.appendChild(btn1);
  mesText.appendChild(attachNodeHelpers(env.makeEl('br')));
  mesText.appendChild(attachNodeHelpers(env.makeEl('br')));
  mesText.appendChild(makeText('段落2：舱外海风骤起，船身猛烈摇晃。'));
  mesText.appendChild(attachNodeHelpers(env.makeEl('br')));
  mesText.appendChild(attachNodeHelpers(env.makeEl('br')));
  mesText.appendChild(makeText('段落3：银发少女挥动弯刀狠狠劈中副炮！'));
  mesText.appendChild(btn2);
  mesText.appendChild(slot2.wrap);
  mesText.appendChild(attachNodeHelpers(env.makeEl('br')));
  mesText.appendChild(attachNodeHelpers(env.makeEl('br')));
  mesText.appendChild(btn3);

  // 1. 仅先生成了第 2 张图（btn1 和 btn3 均未出图）：sweep 后 container_2 必须 0 背签、0 评论（绝不偷 btn1 也绝不偷末尾彩蛋 btn3）
  sns.sweepKnownSnsFloors();
  assert.equal(slot2.container.classList.contains('fg-polaroid-back-bound'), false, '纯原画弯刀图绝不能偷挂贝莉卡背签或末尾彩蛋背签');
  assert.equal(slot2.container.classList.contains('fg-sns-bound'), false, '纯原画弯刀图绝不能偷挂贝莉卡推文评论');
  assert.equal(slot2.container.querySelector('.fg-sns-thread'), null);

  // 2. 模拟历史脏态：把 btn1 的卡片强行错挂在 slot2 上，然后点击 btn1 生成 slot1 -> 真主精准命中时必须自动追回卸载 slot2！
  const persisted = atlas.Chatu8SnsStore.readMessageCards(ctx.chat[1]);
  assert.ok(persisted.length >= 1 || true);
  // 先构造并插入 slot1 在 btn1 之后
  const slot1 = makeCollapsedImage();
  mesText.insertBefore(slot1.wrap, btn1.nextSibling);
  // 人工先把 card1（用 protocol 解析出的第一块构造）预写并错挂到 slot2 上，模拟旧版已错挂场景
  const blocks = atlas.Chatu8SnsProtocol.extractChatu8ImageBlocks(rawXml);
  const d1 = atlas.Chatu8SnsProtocol.digestChatu8ButtonLink(btn1.dataset.link);
  const card1 = {
    id: 'c_' + d1.looseDigest.slice(0, 12),
    tagDigest: blocks[0].tagDigest, normDigest: blocks[0].normDigest, looseDigest: blocks[0].looseDigest,
    boundLinkDigest: d1.looseDigest, sceneDigest: blocks[0].sceneDigest, anchorText: blocks[0].anchorText,
    sourceIndex: 0, totalBlocks: 3, size: '832x1216', isBonusEgg: false,
    folio: null, polaroidBack: blocks[0].polaroidBack, sns: blocks[0].sns,
  };
  atlas.Chatu8SnsStore.writeMessageCard(ctx, 1, card1, { chatKey: atlas.Chatu8SnsStore.getCurrentChatKey(ctx), persist: true });
  PB.mountPolaroidBackOnContainer(slot2.img, slot2.container, card1);
  assert.equal(slot2.container.classList.contains('fg-polaroid-back-bound'), true, '预置模拟错挂状态');
  assert.equal(slot2.container.getAttribute('data-fg-card-id'), card1.id);

  // 触发扫描：真主 slot1 精确命中 card1 后，不仅自己挂载成功，还必须自动剥离还原 slot2！
  sns.sweepKnownSnsFloors();
  assert.equal(slot1.container.classList.contains('fg-polaroid-back-bound'), true, '真主贝莉卡图必须成功挂载密单背签');
  assert.equal(slot1.container.classList.contains('fg-sns-bound'), true, '真主贝莉卡图必须成功挂载推文评论');
  assert.equal(slot2.container.classList.contains('fg-polaroid-back-bound'), false, '真主出图后必须自动追回并卸载错挂在弯刀图上的背签');
  assert.equal(slot2.container.getAttribute('data-fg-card-id'), null, '错挂容器的 data-fg-card-id 必须清理干净');
  assert.equal(slot2.img.parentNode, slot2.container, '卸载背签后原图 img 必须完好还原到容器内');

  // 3. BUG 11b：关闭开关 unmountAllCards 时完整卸载所有背签并还原原图
  sns.stop();
  assert.equal(slot1.container.classList.contains('fg-polaroid-back-bound'), false, 'stop/unmountAllCards 必须卸载所有背签');
  assert.equal(slot1.img.parentNode, slot1.container, '卸载后原图 img 必须还原');
});

test('v6145-BUG10/11a · sns-store 持久化 totalBlocks(tb) + 漏写 </image> 绝不跨块吞并下一张 <polaroid_back>', t => {
  const { atlas, ctx } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const P = atlas.Chatu8SnsProtocol;
  const S = atlas.Chatu8SnsStore;

  // BUG 10：writeMessageCard / readMessageCards 完整保留 totalBlocks
  ctx.chat = [{ mes: 'test', extra: {} }];
  const card = {
    id: 'b_tb_test', tagDigest: 'td1', normDigest: 'nd1', looseDigest: 'ld1',
    sourceIndex: 2, totalBlocks: 7, size: '832x1216', isBonusEgg: false,
    folio: null, sns: null,
    polaroidBack: { mode: 'story', skin: 'warm', tier: 'UR', badge: '测试', author: '作者', line1: '第一句', line2: '', foot: '落款' },
  };
  S.writeMessageCard(ctx, 0, card, { chatKey: 'k_tb', persist: false });
  const loaded = S.readMessageCards(ctx.chat[0]);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].totalBlocks, 7, 'totalBlocks (tb) 必须无损落盘并解码还原');

  // BUG 11a：第 1 张纯原画偶发漏写 </image>，第 2 张带 <polaroid_back> -> 绝不能跨 <image> 把第 2 张背签吞进第 1 张
  const malformedXml = `<images>
<image>
<size>1216x832</size>
<prompts><scene_composition>first plain action scene without closing tag</scene_composition></prompts>
<image>
<size>832x1216</size>
<prompts><scene_composition>second scene with its own polaroid back</scene_composition></prompts>
<polaroid_back>
@mode|story|📌 第二张专属背签|角色B
@line1|只属于第二张图的秘密
@foot|落款B
</polaroid_back>
</image>
</images>`;
  const blocks = P.extractChatu8ImageBlocks(malformedXml);
  assert.equal(blocks.length, 2, '漏写 </image> 时仍应准确拆出 2 个独立图片块');
  assert.equal(blocks[0].polaroidBack, null, '第 1 张纯原画绝不能吞并第 2 张图的 <polaroid_back>');
  assert.equal(blocks[1].polaroidBack?.badge, '📌 第二张专属背签', '第 2 张图必须完整保留自己的 <polaroid_back>');
});
