  // -------------------- NovelAI V4.5/V5 Text: 换行与后缀无侵入修复 (director/nai-text.js) --------------------
  const NAI_TEXT_RE = /(?:^|[^A-Za-z0-9_])(Text:|teXt:)/g;
  const NAI_HAS_T = /Text:|teXt:/;
  const NAI_AQTS = (() => {
    const v = 'very aesthetic', b = 'best quality', n = 'no text', a = 'absurdres';
    return [`${v}, masterpiece, ${n}, -0.8::feet::, rating:general`, `rating:general, ${b}, ${v}, ${a}`, `${b}, amazing quality, ${v}, ${a}`, `${n}, ${b}, ${v}, ${a}`, `${v}, amazing quality, ${n}`, `${v}, masterpiece, ${n}`];
  })();
  const naiSnaps = new Map();
  let restoreNaiTextFetch = null;
  const isStr = (v) => typeof v === 'string';
  const unNl = (t) => String(t ?? '').replace(/\r\n?|\\r\\n|\\n|\\r/g, '\n');
  const joinNl = (t) => String(t || '').split('\n').map((l) => l.trim()).filter(Boolean).join('\n\n');
  const stripCn = (t) => t.replace(/（[^（）]*）/g, '');
  const normP = (c) => ({ '；': ';', '：': ':', '！': '!', '？': '?' }[c] || c);
  const naiFp = (t) => stripCn(unNl(t)).replace(/[；：！？]/g, normP).replace(/[\s,，]+/g, '');

  function splitNovelAITextBlock(raw) {
    const s = unNl(raw);
    const hits = [];
    NAI_TEXT_RE.lastIndex = 0;
    for (let m; (m = NAI_TEXT_RE.exec(s)) !== null;) {
      const idx = m.index + m[0].length - m[1].length;
      hits.push({ idx, marker: m[1] });
    }
    if (!hits.length) return { hasText: false, before: s, marker: '', after: '' };
    let pick = hits.length - 1;
    while (pick > 0) {
      const cur = hits[pick], prev = hits[pick - 1];
      const beforePrev = s.slice(0, prev.idx);
      const prevAtBoundary = !beforePrev.trim() || /(?:[\r\n]|[.!?。！？])\s*$/.test(beforePrev);
      const curAtLineStart = /[\r\n][ \t]*$/.test(s.slice(0, cur.idx));
      const mid = s.slice(prev.idx + prev.marker.length, cur.idx).trim();
      const midIsSingleDialogue = Boolean(mid) && !/[\r\n]/.test(mid) && !/[A-Za-z0-9_)\]]\s*[.,;]\s*$/.test(mid);
      if (prevAtBoundary && curAtLineStart && midIsSingleDialogue) pick--;
      else break;
    }
    const chosen = hits[pick];
    const rawAfter = s.slice(chosen.idx + chosen.marker.length).replace(/(^|\n)[ \t]*(?:Text:|teXt:)[ \t]*/g, '$1');
    return { hasText: true, before: s.slice(0, chosen.idx), marker: chosen.marker, after: rawAfter };
  }

  function fmtNai(before, mk, after) {
    const b = String(before || '').replace(/[\r\n]+/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();
    if (!mk) return b;
    const a = joinNl(after);
    return [b, mk, a].filter(Boolean).join(' ');
  }

  function normalizeNovelAIPrompt(raw) {
    const p = splitNovelAITextBlock(raw);
    return fmtNai(p.before, p.hasText ? p.marker : '', p.after);
  }

  function matchNaiFp(after, fp) {
    if (!fp) return null;
    let fi = 0, i = 0;
    for (; i < after.length && fi < fp.length; i++) {
      const c = after[i];
      if (/[\s,，]/.test(c)) continue;
      if (c === '（') { const e = after.indexOf('）', i + 1); if (e > i) { i = e; continue; } }
      if (normP(c) !== fp[fi]) return null;
      fi++;
    }
    if (fi !== fp.length) return null;
    while (after[i] === '（') { const e = after.indexOf('）', i + 1); if (e < 0) break; i = e + 1; }
    const r = after.slice(i);
    return !r || /^[\s,，;；\n]/.test(r) ? r.replace(/^[\s,，]+/, '').trim() : null;
  }

  function recSnap(seg) {
    const p = isStr(seg) && NAI_HAS_T.test(seg) ? splitNovelAITextBlock(seg) : null;
    if (!p?.hasText) return;
    const rawAfter = joinNl(p.after.replace(/,?\s*\d{2,4}x\d{2,4}\s*$/i, ''));
    const fp = naiFp(rawAfter);
    if (!fp) return;
    naiSnaps.delete(fp);
    naiSnaps.set(fp, { fp, rawAfter, at: Date.now() });
    if (naiSnaps.size > 40) naiSnaps.delete(naiSnaps.keys().next().value);
  }

  function extSegs(raw) {
    if (!isStr(raw) || !NAI_HAS_T.test(raw)) return;
    const s = unNl(raw);
    for (const res of [
      [/<(?:scene_composition|back_scene)>([\s\S]*?)<\/(?:scene_composition|back_scene)>/gi, /<(?:back_)?prompt>([\s\S]*?)<\/(?:back_)?prompt>/gi],
      [/Scene Composition:([\s\S]*?);/gi, /Character\s+\d+\s+Prompt:([\s\S]*?)(?:\s*\|\s*centers\s*:[^;]+?)?\s*;/gi],
      [/image###([\s\S]*?)###/gi],
    ]) {
      let hit = false;
      for (const re of res) for (const m of s.matchAll(re)) if (NAI_HAS_T.test(m[1])) { recSnap(m[1]); hit = true; }
      if (hit) return;
    }
    recSnap(s);
  }

  function captureChatu8RawTextSnapshots(req) {
    try {
      const ch = isStr(req?.change) ? req.change : '';
      if (ch && NAI_HAS_T.test(ch) && /[\r\n]|\\n/.test(ch)) { extSegs(ch); return; }
      const rp = splitNovelAITextBlock(ch || (isStr(req?.prompt) ? req.prompt : ''));
      const rfp = rp.hasText ? naiFp(rp.after.replace(/\|centers\s*:[^;]+|,?\s*\d{2,4}x\d{2,4}\s*;?\s*$/gi, '').replace(/;\s*$/, '')) : '';
      const chat = stAdapter.getContext()?.chat || [];
      const cands = [];
      for (let i = Math.max(0, chat.length - 6); i < chat.length; i++) {
        const m = chat[i];
        if (isStr(m?.mes) && NAI_HAS_T.test(m.mes)) {
          let h = false;
          for (const b of m.mes.matchAll(/<image>([\s\S]*?)<\/image>|image###([\s\S]*?)###/gi)) if (NAI_HAS_T.test(b[0])) { cands.push(b[0]); h = true; }
          if (!h) cands.push(m.mes);
        }
        if (m?.extra?.images) for (const a of Object.values(m.extra.images)) if (Array.isArray(a)) a.forEach((it) => isStr(it?.tag) && NAI_HAS_T.test(it.tag) && cands.push(it.tag));
      }
      const hit = rfp ? cands.filter((c) => naiFp(c).includes(rfp)) : [];
      (hit.length ? hit : cands).forEach(extSegs);
      if (isStr(req?.prompt) && /[\r\n]|\\n/.test(req.prompt)) extSegs(req.prompt);
    } catch {}
  }

  function getNaiSufs(ctx) {
    const set = new Set(NAI_AQTS);
    try {
      const c = findChatu8Config(ctx)?.conf;
      if (c?.yushe) for (const p of Object.values(c.yushe)) if (isStr(p?.fixedPrompt_end)) { const e = stripCn(p.fixedPrompt_end).trim(); if (e) set.add(e); }
      const rep = c?.prompt_replace?.[c?.prompt_replace_id]?.text;
      if (isStr(rep)) for (const l of rep.split(/\r?\n/)) {
        const m = l.match(/=\s*(?:后置前|后置后|最后置)\s*\|\s*(.+)$/);
        if (m) { const v = stripCn(m[1].replace(/@if\s*\([^)]*\)\s*$/i, '')).trim(); if (v) set.add(v); }
      }
    } catch {}
    return [...set].sort((a, b) => b.length - a.length);
  }

  function peelSufs(text, sufs, exact) {
    if (!text || !sufs?.length) return null;
    let cur = text.trim();
    const out = [];
    for (let k = 0; k < 6 && cur; k++) {
      let hit = false;
      for (const s of sufs) {
        const m = cur.match(new RegExp(`${exact ? '(?:^|,\\s*)' : ',\\s*'}${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'));
        if (m) { out.unshift(cur.slice(m.index).replace(/^,\s*/, '').trim()); cur = cur.slice(0, m.index).replace(/,\s*$/, '').trim(); hit = true; break; }
      }
      if (!hit) break;
    }
    return out.length && (!exact || !cur) ? { rest: cur, reloc: out.join(', ') } : null;
  }

  function repairNovelAICaption(cap, snaps, sufs) {
    if (!isStr(cap) || !cap) return cap;
    const p = NAI_HAS_T.test(cap) ? splitNovelAITextBlock(cap) : null;
    if (!p?.hasText) return /[\r\n]/.test(cap) ? fmtNai(cap, '', '') : cap;
    let { before, after } = p, reloc = '';
    for (const sn of snaps || []) {
      const tail = matchNaiFp(after, sn.fp);
      if (tail === null) continue;
      if (!tail) { after = sn.rawAfter; break; }
      const ok = peelSufs(tail, sufs, true);
      if (ok) { after = sn.rawAfter; reloc = ok.reloc; break; }
    }
    if (!reloc) { const r = peelSufs(after, sufs, false); if (r) { after = r.rest; reloc = r.reloc; } }
    if (reloc) {
      const b = before.trim();
      before = !b ? reloc : (/[.!?。！？]$/.test(b) ? `${b} ${reloc}` : `${b.replace(/,\s*$/, '')}, ${reloc}`);
    }
    return fmtNai(before, p.marker, after);
  }

  function repairNovelAIFetchBody(raw, isProxy) {
    if (!isStr(raw) || raw[0] !== '{') return null;
    let b;
    try { b = JSON.parse(raw); } catch { return null; }
    if (!b || typeof b !== 'object' || (!isProxy && !/nai-diffusion|novelai/i.test(String(b.model || '')) && !b.parameters?.v4_prompt)) return null;
    const now = Date.now();
    for (const [k, v] of naiSnaps) if (now - v.at > 3e5) naiSnaps.delete(k);
    const snaps = [...naiSnaps.values()].sort((a, z) => (z.fp.length - a.fp.length) || (z.at - a.at));
    const sufs = getNaiSufs(stAdapter.getContext());
    let chg = false;
    const fix = (v) => { if (!isStr(v) || !v) return v; const n = repairNovelAICaption(v, snaps, sufs); if (n !== v) chg = true; return n; };
    if (isProxy) { if (isStr(b.prompt)) b.prompt = b.prompt.split(' | ').map(fix).join(' | '); }
    else {
      if (isStr(b.input)) b.input = fix(b.input);
      const cap = b.parameters?.v4_prompt?.caption;
      if (cap) { if (isStr(cap.base_caption)) cap.base_caption = fix(cap.base_caption); cap.char_captions?.forEach((c) => { if (isStr(c?.char_caption)) c.char_caption = fix(c.char_caption); }); }
      b.parameters?.characterPrompts?.forEach((c) => { if (isStr(c?.prompt)) c.prompt = fix(c.prompt); });
    }
    return chg ? JSON.stringify(b) : null;
  }

  function installNaiTextFetchFixer() {
    if (restoreNaiTextFetch) return;
    try {
      const orig = topWin.fetch;
      if (typeof orig !== 'function' || orig.__fgNaiTextWrapped) return;
      const wrapped = function (inp, init) {
        if (cfg.fixNaiTextNewlines !== false && !isDestroyed && isStr(init?.body)) {
          const u = isStr(inp) ? inp : (inp?.url || '');
          if (String(init.method || inp?.method || 'GET').toUpperCase() === 'POST' && /(?:\/ai\/generate-image|\/api\/novelai\/generate-image)(?:[?#]|$)/i.test(u)) {
            const rep = repairNovelAIFetchBody(init.body, /\/api\/novelai\/generate-image/i.test(u));
            if (rep) return orig.call(this, inp, { ...init, body: rep });
          }
        }
        return orig.apply(this, arguments);
      };
      wrapped.__fgNaiTextWrapped = true;
      topWin.fetch = wrapped;
      restoreNaiTextFetch = () => { try { if (topWin.fetch === wrapped) topWin.fetch = orig; } catch {} naiSnaps.clear(); restoreNaiTextFetch = null; };
    } catch {}
  }
