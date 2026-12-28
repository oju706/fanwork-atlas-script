import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

function loadAtlasFresh() {
  const full = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[full];
  return require(full);
}

function patchQuerySelectors(root) {
  const matchS = (el, s) => {
    if (!el || el.nodeType !== 1) return false;
    const clean = s.replace(/:not\([^)]+\)/g, '').trim();
    const tagM = clean.match(/^[a-zA-Z0-9_-]+/);
    if (tagM && el.tagName !== tagM[0].toUpperCase()) return false;
    for (const m of clean.matchAll(/\.([a-zA-Z0-9_-]+)/g)) if (!el.classList?.contains(m[1])) return false;
    for (const m of clean.matchAll(/\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g)) {
      const v = el.getAttribute?.(m[1]);
      if (v == null || (m[2] !== undefined && v !== m[2])) return false;
    }
    return true;
  };
  const matchChain = (el, ch) => {
    const ts = ch.trim().split(/\s+/);
    if (!matchS(el, ts.at(-1))) return false;
    let c = el;
    for (let i = ts.length - 2; i >= 0; i--) {
      if (ts[i] === '>') {
        i--;
        if (!c.parentNode || !matchS(c.parentNode, ts[i])) return false;
        c = c.parentNode;
        continue;
      }
      let p = c.parentNode, ok = false;
      while (p) { if (matchS(p, ts[i])) { c = p; ok = true; break; } p = p.parentNode; }
      if (!ok) return false;
    }
    return true;
  };
  const walk = (n, sel, acc = []) => {
    const alts = sel.split(',').map(x => x.trim()).filter(Boolean);
    for (const c of (n.children || [])) {
      if (alts.some(a => matchChain(c, a))) acc.push(c);
      walk(c, sel, acc);
    }
    return acc;
  };
  const patchEl = (el) => {
    el.querySelectorAll = s => walk(el, s, []);
    el.querySelector = s => walk(el, s, [])[0] || null;
    el.matches = s => s.split(',').some(a => matchChain(el, a));
    el.closest = s => { for (let c = el; c; c = c.parentNode) if (s.split(',').some(a => matchChain(c, a))) return c; return null; };
    for (const c of (el.children || [])) patchEl(c);
    return el;
  };
  return { patchEl, walk };
}

test('v6147-1 · 长对话 40 楼多图扫楼：WeakMap 缓存与已完结楼层 O(1) 跳过（零重复摘要、零无效 IDB 事务），新增图片/卡片即刻失效重扫', async t => {
  const env = setupTestDom();
  const { patchEl, walk } = patchQuerySelectors(env.doc.documentElement);
  const chat = [];
  for (let i = 0; i < 40; i++) {
    chat.push({
      mes: '楼层 ' + i, is_user: false,
      extra: {
        fg_sns_replies: {
          v: 1, uid: 'm_' + i, sw: 0,
          cards: [
            { id: 'b_' + i + '_0', td: 'td_' + i + '_0', nd: 'nd_' + i + '_0', ld: 'ld_' + i + '_0', pb: ['story', 'warm', 'UR', '徽章', '作者', '正文一', '正文二', '落款'] },
            { id: 'c_' + i + '_1', td: 'td_' + i + '_1', nd: 'nd_' + i + '_1', ld: 'ld_' + i + '_1', p: ['发帖', '@p', 1, '刚刚', '♡ 10'], r: [['评', '@r', 0, '1分', '@p', '评论', 5]] },
          ],
        },
      },
    });
  }
  const origST = globalThis.SillyTavern;
  globalThis.SillyTavern = { getContext: () => ({ chatId: 'perf40_test', characterId: 0, characters: [{ avatar: 'a.png' }], chat, extensionSettings: {}, eventSource: { emit() {} } }) };
  t.after(() => { globalThis.SillyTavern = origST; });

  const atlas = loadAtlasFresh();
  const sns = atlas.Chatu8SnsRuntime;
  const P = atlas.Chatu8SnsProtocol;
  const S = atlas.Chatu8SnsStore;

  let digestCalls = 0, idbCalls = 0;
  const origD = P.digestChatu8ButtonLink;
  const origI = S.getIdbCard;
  P.digestChatu8ButtonLink = (...a) => { digestCalls++; return origD(...a); };
  S.getIdbCard = (...a) => { idbCalls++; return origI(...a); };
  t.after(() => {
    sns.stop();
    P.digestChatu8ButtonLink = origD;
    S.getIdbCard = origI;
  });

  const chatEl = env.makeEl('div');
  chatEl.id = 'chat';
  env.doc.body.appendChild(chatEl);
  const longLink = 'image###Scene Composition:1girl, solo focus, outdoor cafe, sunset glow, ' + 'tag, '.repeat(40) + 'chinese text, text. Text: 笨蛋,832x1216;###';
  const mesNodes = [];
  for (let f = 0; f < 40; f++) {
    const mes = env.makeEl('div'); mes.classList.add('mes'); mes.setAttribute('mesid', String(f));
    const mt = env.makeEl('div'); mt.classList.add('mes_text');
    for (let j = 0; j < 7; j++) {
      const b = env.makeEl('button'); b.classList.add('image-tag-button'); b.dataset.link = longLink + f + '_' + j;
      const sp = env.makeEl('span'); sp.classList.add('st-chatu8-image-span');
      const c = env.makeEl('div'); c.classList.add('st-chatu8-image-container');
      if (j < 2) {
        c.classList.add(j === 0 ? 'fg-polaroid-back-bound' : 'fg-sns-bound');
        c.setAttribute('data-fg-card-id', (j === 0 ? 'b_' : 'c_') + f + '_' + j);
      }
      const img = env.makeEl('img');
      img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#' + f + '_' + j;
      c.appendChild(img); sp.appendChild(c); mt.appendChild(b); mt.appendChild(sp);
    }
    mes.appendChild(mt); chatEl.appendChild(mes);
    mesNodes.push(mes);
  }
  patchEl(env.doc.documentElement);
  env.doc.querySelectorAll = s => walk(env.doc.documentElement, s, []);
  env.doc.querySelector = s => walk(env.doc.documentElement, s, [])[0] || null;

  digestCalls = 0; idbCalls = 0;
  const scansBeforeStart = sns.getStats().domScans;
  sns.start();
  assert.equal(digestCalls, 280, '冷启动首扫每枚按钮最多计算 1 次摘要（40×7=280，杜绝优化前 1960 次 O(N²) 重复摘要）');
  assert.equal(idbCalls, 0, '启动首扫已全量挂载楼层不应再对普通配图发起无效 IDB 查询');
  assert.equal(sns.getStats().domScans - scansBeforeStart, 40, '启动首次扫楼应记录 40 层已完结快照');

  // 后续扫楼：所有 40 层均为已完结状态，O(1) 跳过，domScans / digestCalls / idbCalls 增量应严格为 0
  const scansBefore2 = sns.getStats().domScans;
  const digestsBefore2 = digestCalls;
  sns.sweepKnownSnsFloors();
  assert.equal(sns.getStats().domScans - scansBefore2, 0, '二次扫楼对已完结楼层必须 O(1) 跳过，domScans 增量为 0');
  assert.equal(digestCalls - digestsBefore2, 0, '二次扫楼零重复摘要计算');
  assert.equal(idbCalls, 0);

  // 在第 10 楼新增 1 张待挂载卡片 + 新图片容器，settledFloorCache 必须自动失效并仅重扫该楼层
  const newLink = 'image###Scene Composition:1girl, seaside breeze, starry night,832x1216;###';
  const dig = origD(newLink);
  chat[10].extra.fg_sns_replies.cards.push({
    id: 'b_10_new', td: dig.textDigest, nd: dig.normDigest, ld: dig.looseDigest,
    pb: ['story', 'warm', 'UR', '新增徽章', '作者', '新增正文', '补充', '落款'],
  });
  const mt10 = mesNodes[10].querySelector('.mes_text');
  const bNew = env.makeEl('button'); bNew.classList.add('image-tag-button'); bNew.dataset.link = newLink;
  const spNew = env.makeEl('span'); spNew.classList.add('st-chatu8-image-span');
  const cNew = env.makeEl('div'); cNew.classList.add('st-chatu8-image-container');
  const imgNew = env.makeEl('img'); imgNew.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#10_new';
  cNew.appendChild(imgNew); spNew.appendChild(cNew); mt10.appendChild(bNew); mt10.appendChild(spNew);
  patchEl(bNew); patchEl(spNew);

  const scansBefore3 = sns.getStats().domScans;
  const digestsBefore3 = digestCalls;
  sns.sweepKnownSnsFloors();
  assert.equal(sns.getStats().domScans - scansBefore3, 1, '仅有变更的第 10 楼应被重扫，其余 39 楼保持 O(1) 跳过');
  assert.equal(digestCalls - digestsBefore3, 1, '第 10 楼原有 7 枚按钮命中 WeakMap 缓存，仅新按钮触发 1 次摘要计算');
  assert.equal(cNew.classList.contains('fg-polaroid-back-bound'), true, '第 10 楼新增图片应成功挂载新卡背');
  assert.equal(cNew.getAttribute('data-fg-card-id'), 'b_10_new');
});

test('v6147-2 · 卡背静态布局隔离与按需过渡：contain:layout style + 无常驻 clip-path 过渡 + 零 calc(100% - 0px)', t => {
  const pbCss = fs.readFileSync(path.join(ROOT, 'src', 'integrations', 'chatu8-polaroid-back.css'), 'utf8');
  assert.match(pbCss, /\.fg-pb-stage\s*\{[^}]*contain:\s*layout style;/, '.fg-pb-stage 必须启用 contain: layout style 隔离滚动重排');
  assert.match(pbCss, /\.fg-pb-stage\.peel-anim:not\(\.moving\):not\(\.is-held\)\s+\.fg-flip-inner\s*\{\s*transition:\s*clip-path/, 'clip-path 过渡必须仅在悬停 .peel-anim 时短暂生效');
  assert.doesNotMatch(pbCss, /\.fg-pb-stage:not\(\.moving\):not\(\.is-held\)\s+\.fg-flip-inner\s*\{[^}]*transition:\s*clip-path/, '禁止静止态 .fg-flip-inner 常驻 clip-path 过渡');

  const env = setupTestDom();
  const atlas = loadAtlasFresh();
  const PB = atlas.Chatu8PolaroidBackRuntime;
  const container = env.makeEl('div');
  container.classList.add('st-chatu8-image-container');
  const img = env.makeEl('img');
  img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  container.appendChild(img);
  env.doc.body.appendChild(container);
  t.after(() => PB.unmountPolaroidBackFromContainer(container));

  assert.equal(PB.mountPolaroidBackOnContainer(img, container, {
    id: 'pb_v6147_perf',
    polaroidBack: { mode: 'story', skin: 'warm', badge: '测试', line1: '一', line2: '二', foot: '三' },
  }), true);

  const stage = container.querySelector('.fg-pb-stage');
  const inner = container.querySelector('.fg-flip-inner');
  assert.match(inner.style.clipPath, /^polygon\(/);
  assert.doesNotMatch(inner.style.clipPath, /calc\(100%\s*-\s*0px\)/, '静止态 clip-path 不得包含冗余的 calc(100% - 0px)');
  assert.equal(stage.classList.contains('peel-anim'), false, '静止挂载后默认不挂 .peel-anim');

  const tlBtn = container.querySelectorAll('.fg-corner-hit').find(b => b.getAttribute('data-corner') === 'tl');
  tlBtn.dispatchEvent({ type: 'pointerenter', target: tlBtn });
  assert.equal(stage.classList.contains('peel-anim'), true, '悬停角标时短暂开启 .peel-anim');
  assert.match(inner.style.clipPath, /^polygon\(40\.0px 0,100% 0,100% 0,100% 100%,100% 100%,0 100%,0 100%,0 40\.0px\)$/);
});
