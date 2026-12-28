  // ==================== 智绘姬 <sns_replies> 协议解析与标签投影 (integrations/chatu8-sns-protocol.js) ====================
  const Chatu8SnsProtocol = (() => {
    const MAX_REPLIES = 30;
    const MAX_TEXT_LEN = 400;
    const MAX_FIELD_LEN = 120;
    const MAX_CARD_BYTES = 16 * 1024;
    const MAX_BACK_BYTES = 8 * 1024;
    const POLAROID_BACK_MODES = ['story', 'duet', 'ng', 'tcg', 'market', 'scratch'];
    const POLAROID_BACK_MODE_SET = new Set(POLAROID_BACK_MODES);
    const FOLIO_SKINS = ['note', 'wax', 'talisman', 'classified', 'sakura', 'lavender', 'velvet'];
    const FOLIO_SKIN_SET = new Set(FOLIO_SKINS);
    const FOLIO_SKIN_ALIASES = {
      pink: 'sakura', gyaru: 'sakura', gal: 'sakura', purikura: 'sakura',
      purple: 'lavender', neon: 'lavender', cyber: 'lavender', y2k: 'lavender',
      rose: 'velvet', nsfw: 'velvet', boudoir: 'velvet', lace: 'velvet', secret: 'velvet',
    };
    const FOLIO_NSFW_RE = /(?:^|[\s,;>])(?:nsfw|explicit|rating:\s*explicit)(?:[\s,;<]|$)/i;
    const LOOSE_FW_MAP = { '；': ';', '：': ':', '，': ',', '（': '(', '）': ')', '！': '!', '？': '?', '《': '<', '》': '>' };
    const HAS_INTERACTIVE_CARD_RE = /<(?:sns_replies|folio_note|polaroid_back|double_back)\b[^>]*>|^\s*(?:[-*•·]|\d+[.)、])?\s*`?@(?:cover|upper|lower|p[1-4]|sign|seal|poster|reply|mode|line1|line2|foot|stamp|note)\s*[|｜:：]/im;
    const XML_TAG_LINE_RE = /^<\/?(?:image|prompts|scene_composition|character_\d+|prompt|centers|uc|size|regex|title_styled|sns_replies|folio_note|polaroid_back|double_back|wardrobe_save|Tag_think|think|thinking|reasoning|director_thinking)\b[^>]*>$/i;

    const cleanDirectiveLine = r => String(r || '').trim().replace(/^(?:[-*•·]|\d+[.)、])\s*/, '').trim().replace(/^`+|`+$/g, '').trim();
    const unescapeBodyNewlines = r => { const s = String(r || ''); return s && /\\n\s*(?:[-*•·]|\d+[.)、])?\s*`?@/i.test(s) ? s.replace(/\\r\\n|\\n/g, '\n') : s; };
    function fnv1aHex(str) {
      const s = String(str || ''); let h1 = 0x811c9dc5, h2 = h1 ^ 0x9e3779b9;
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
        h2 = Math.imul(h2 ^ ((c + i) & 0xffff), 0x01000193) >>> 0;
      }
      return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
    }
    const trimCap = (str, max) => { const s = String(str ?? '').trim(); return s.length > max ? s.slice(0, max) : s; };
    const normalizeHandle = h => { const s = trimCap(h, MAX_FIELD_LEN); return !s || s === '无' || s === '-' || s === 'none' ? '' : (s.startsWith('@') ? s : '@' + s); };
    const extractLikeInt = s => { const m = String(s || '').match(/(\d+)/); return m ? Math.min(9999999, parseInt(m[1], 10)) : 16; };
    const stripCommentsAndThinking = raw => String(raw || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<(director_thinking|thinking|think|reasoning|thought|Tag_think)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    function normalizeChatu8PromptTag(tag) {
      let s = String(tag || ''); const hm = s.match(/###([\s\S]*?)###/); if (hm) s = hm[1];
      return s.trim().replace(/[\r\n]+/g, '').replace(/[《》，；：]/g, c => LOOSE_FW_MAP[c] || c);
    }
    const compactPromptForDigest = t => String(t || '').toLowerCase().replace(/\s+/g, '').replace(/[,;]+$/g, '');
    const loosePromptForDigest = t => String(t || '').replace(/\|centers:[^;]*/gi, '')
      .replace(/[；：，（）！？《》]/g, c => LOOSE_FW_MAP[c] || c)
      .replace(/,?\s*(\d{3,4})\s*[xX×]\s*(\d{3,4})(?:\s*\([^)]*\))?(?=\s*(?:;|$))/g, ',$1x$2')
      .toLowerCase().replace(/\s+/g, '').replace(/,{2,}/g, ',').replace(/,;/g, ';').replace(/[,;]+$/g, '');
    const TEXT_END_LA = '(?=\\s*(?:,\\s*\\d{3,4}\\s*[xX×]\\s*\\d{3,4}(?:\\s*[（(][^）)]*[）)])?\\s*(?:;|$)|\\|centers:|;\\s*character\\s+\\d+\\s+(?:prompt|uc)\\s*:|;\\s*$|$))';
    const TEXT_TAIL_RE = new RegExp(`(?:,\\s*)?(?:(?:chinese|english)\\s+text\\s*,?\\s*|speech\\s+bubble\\s*,?\\s*)*(?:\\btext\\s*[.,]?\\s*)?\\btext\\s*[:：][\\s\\S]*?${TEXT_END_LA}`, 'gi');
    const stripDynamicTextAndMacros = t => String(t || '').replace(TEXT_TAIL_RE, '')
      .replace(/\{\{[\s\S]*?\}\}|\$\{[\s\S]*?\}\$|<(?:user|char)>/gi, '').replace(/[^\x20-\x7e]+/g, '');
    const skeletonPromptForDigest = t => loosePromptForDigest(stripDynamicTextAndMacros(t));
    function extractSceneCoreDigest(t) {
      const m = String(t || '').match(/scene\s*composition\s*:([\s\S]*?)(?=;\s*character\s+\d+\s+(?:prompt|uc)\s*:|;\s*$|$)/i); if (!m) return '';
      const core = stripDynamicTextAndMacros(m[1]).replace(/,?\s*\d{3,4}\s*[xX×]\s*\d{3,4}(?:\s*[（(][^）)]*[）)])?\s*$/i, '')
        .replace(/[；：，（）！？《》]/g, c => LOOSE_FW_MAP[c] || c).toLowerCase().replace(/\s+/g, '').replace(/,{2,}/g, ',').replace(/^,+|,+$/g, '');
      return core.length >= 10 ? fnv1aHex(core) : '';
    }
    const parseOrientFromSize = s => { const m = String(s || '').match(/(\d+)\s*[xX×]\s*(\d+)/); return m && +m[1] > +m[2] ? 'landscape' : 'portrait'; };
    const splitSizeParts = r => String(r || '').trim().replace(/，/g, ',').split(',').map(x => x.trim()).filter(Boolean);
    const extractLastSizeSegment = r => {
      const s = String(r || '').trim().replace(/，/g, ''); if (!s) return '';
      const all = [...s.matchAll(/(\d{3,4})\s*[xX×]\s*(\d{3,4})/g)];
      return all.length ? `${all.at(-1)[1]}x${all.at(-1)[2]}` : (splitSizeParts(r).at(-1) || '');
    };
    function buildCanonicalTagFromPrompts(promptsRaw, sizeSeg) {
      const sceneM = promptsRaw.match(/<scene_composition>([\s\S]*?)<\/scene_composition>/i);
      const cms = [...promptsRaw.matchAll(/<character_(\d+)>([\s\S]*?)<\/character_\1>/gi)], segs = [];
      const addSize = v => sizeSeg ? `${v}${v && !v.endsWith(',') ? ',' : ''}${sizeSeg}` : v;
      if (sceneM || cms.length) {
        const sc = addSize(sceneM ? sceneM[1].trim() : '');
        if (sc) segs.push(`Scene Composition:${sc};`);
        for (const [, i, b] of cms) {
          const g = k => (b.match(new RegExp(`<${k}>([\\s\\S]*?)<\\/${k}>`, 'i'))?.[1] || '').trim();
          const p = g('prompt'), c = g('centers'), u = g('uc');
          if (p) segs.push(`Character ${i} Prompt:${p}|centers:${c};`);
          if (u) segs.push(`Character ${i} UC:${u};`);
        }
      } else { const pl = addSize(promptsRaw); if (pl) segs.push(pl); }
      return normalizeChatu8PromptTag(segs.join('\n'));
    }
    function projectChatu8ImageBlock(xml) {
      const x = String(xml || ''), sizeRaw = (x.match(/<size>([\s\S]*?)<\/size>/i)?.[1] || '').trim();
      const sizeLast = extractLastSizeSegment(sizeRaw), rawLast = splitSizeParts(sizeRaw).at(-1) || '';
      const orient = parseOrientFromSize(sizeLast || rawLast || sizeRaw);
      const pRaw = (x.match(/<prompts>([\s\S]*?)(?:<\/prompts>|<(?:folio_note|sns_replies|polaroid_back|double_back)\b|$)/i)?.[1] || '').trim();
      if (!pRaw) return { canonicalTag:'', tagDigest:'', normDigest:'', rawTagDigest:'', rawNormDigest:'', looseDigest:'', skeletonDigest:'', sceneDigest:'', size: sizeLast || sizeRaw, orient };
      const ct = buildCanonicalTagFromPrompts(pRaw, sizeLast), rt = rawLast && rawLast !== sizeLast ? buildCanonicalTagFromPrompts(pRaw, rawLast) : ct, sk = ct ? skeletonPromptForDigest(ct) : '';
      return { canonicalTag: ct, tagDigest: ct ? fnv1aHex(ct) : '', normDigest: ct ? fnv1aHex(compactPromptForDigest(ct)) : '',
        rawTagDigest: rt ? fnv1aHex(rt) : '', rawNormDigest: rt ? fnv1aHex(compactPromptForDigest(rt)) : '',
        looseDigest: ct ? fnv1aHex(loosePromptForDigest(ct)) : '', skeletonDigest: sk.length >= 10 ? fnv1aHex(sk) : '', sceneDigest: ct ? extractSceneCoreDigest(ct) : '', size: sizeLast || sizeRaw, orient };
    }
    const TOOL_K = '(?:buffer_content|content|reply|text|output|result|xml|payload|message)';
    const TOOL_RE_1 = new RegExp(`"${TOOL_K}"\\s*:\\s*"([\\s\\S]*?)"\\s*(?=,\\s*"[\\w-]+"\\s*:|\\}\\s*$)`);
    const TOOL_RE_2 = new RegExp(`"${TOOL_K}"\\s*:\\s*"([\\s\\S]*)"\\s*\\}?\\s*$`);
    const unescJson = s => String(s || '').replace(/\\r\\n|\\n|\\r/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    function extractFallbackToolArgString(raw) {
      const s = String(raw || ''), m = s.match(TOOL_RE_1) || s.match(TOOL_RE_2) || s.match(/:\s*"([\s\S]{16,})"/);
      return m?.[1] ? unescJson(m[1]) : (/\\r\\n|\\n|\\t|\\"/.test(s) ? unescJson(s) : s);
    }
    function extractScopedCardBody(raw, tagName, bareRe, afterPrompts) {
      const clean = stripCommentsAndThinking(raw), tagRe = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)(?:<\\/${tagName}>|(?=<(?:polaroid_back|double_back|sns_replies|folio_note)\\b|<\\/image\\b)|$)`, 'i'), scopes = [];
      if (afterPrompts) {
        const pe = clean.search(/<\/prompts>/i);
        if (pe !== -1) scopes.push(clean.slice(pe + 10));
        let tail = -1;
        for (const tm of clean.matchAll(/<\/(?:character_\d+|scene_composition)>/gi)) tail = tm.index + tm[0].length;
        scopes.push(tail >= 0 ? clean.slice(tail) : clean);
      } else scopes.push(clean);
      for (const sc of scopes) { const m = sc.match(tagRe); if (m) return { matchedTag: m[0], bodyRaw: m[1] }; }
      for (const sc of scopes) if (bareRe.test(sc)) { const i = sc.search(bareRe); return { matchedTag: '', bodyRaw: i >= 0 ? sc.slice(i) : sc }; }
      return { matchedTag: '', bodyRaw: '' };
    }

    function parseSnsRepliesFromXml(rawInput, { requireAfterPrompts = false } = {}) {
      if (typeof rawInput !== 'string' || !rawInput) return null;
      const bareRe = /^\s*(?:[-*•·]|\d+[.)、])?\s*`?@(?:poster|reply)\s*[|｜:：]/im;
      const { bodyRaw } = extractScopedCardBody(rawInput, 'sns_replies', bareRe, requireAfterPrompts);
      const body = unescapeBodyNewlines(bodyRaw);
      if (!body.trim()) return null;

      const lines = body
        .replace(/<!--[\s\S]*?-->/g, '')
        .split(/\r?\n/);

      let poster = null;
      const replies = [];
      let approxBytes = 0;
      let activeReply = null;
      let pendingReply = null;

      for (const rawLine of lines) {
        const line = cleanDirectiveLine(rawLine);
        if (!line) continue;
        if (XML_TAG_LINE_RE.test(line)) { activeReply = null; pendingReply = null; continue; }
        const dm = line.match(/^(@(?:poster|reply))\s*([|｜:：])([\s\S]*)$/i);
        if (dm) {
          activeReply = null;
          pendingReply = null;
          const kind = dm[1].toLowerCase();
          const rest = dm[3];
          const parts = [kind, ...rest.split(/[|｜]/).map(s => s.trim())];
          const isVer = v => /^(?:-|无|none|v|认证|✓|✔)$/i.test(v), isTrueVer = v => /^(?:v|认证|✓|✔)$/i.test(v);
          const isLikes = v => /^(?:[♡♥❤❤️👍]|赞|likes?)\s*\d[\d.,]*[万kKmM]?$|^\d[\d.,]*[万kKmM]?(?:\s*(?:赞|likes?))?$/i.test(v);
          const isStats = v => /^(?:[🔁♡♥❤❤️👍👁️]|\d[\d.,]*[万kKmM]?\s*(?:查看|阅读|转发|赞|likes?|views?))/i.test(v);
          const isHdl = v => /^(?:-|无|none|@[^\s|｜]{1,48}|[a-zA-Z0-9_.-]{1,36})$/.test(v);
          const isTime = v => /^(?:-|刚刚|刚才|方才|此刻|昨[天夜晩]|前天|今[天日夜晩早晨]|半小时前|\d+\s*(?:秒|分钟?|小时|天|周|星期|个?月|年|s|sec|m|min|h|hr|d)前?|\d{1,2}:\d{2})$/i.test(v);
          if (kind === '@poster' && parts.length >= 2) {
            const c = parts.slice(1), name = trimCap(c[0], MAX_FIELD_LEN) || '匿名用户';
            let L = 1, handle = '', verified = false, time = '刚刚';
            if (L < c.length && isHdl(c[L]) && !isStats(c[L])) handle = normalizeHandle(c[L++]);
            if (name === '发帖角色显示名' && (!handle || handle === '@趣味账号ID')) continue;
            if (L < c.length && isVer(c[L])) verified = isTrueVer(c[L++]);
            if (L < c.length && !isStats(c[L])) { const t = trimCap(c[L++], 40); time = (t && t !== '-') ? t : '刚刚'; }
            const stats = trimCap(c.slice(L).filter(x => x && x !== '-').join(' · '), MAX_FIELD_LEN) || '🔁 12 · ♡ 64';
            poster = { name, handle, verified, time, stats };
            approxBytes += 120;
          } else if (kind === '@reply' && parts.length >= 3) {
            if (replies.length >= MAX_REPLIES) break;
            const c = parts.slice(1), name = trimCap(c[0], MAX_FIELD_LEN) || '吃瓜路人';
            let L = 1, R = c.length - 1, rawLikes = '♡ 18', handle = '', verified = false, time = '1分钟前', hasT = false, replyTo = poster?.handle || '';
            if (R > L && isLikes(c[R])) rawLikes = c[R--];
            if (L < R && isHdl(c[L])) handle = normalizeHandle(c[L++]);
            else if (L === R && /^@[^\s|｜]{1,48}$/.test(c[L])) handle = normalizeHandle(c[L++]);
            if (name === '评论角色名1' && (!handle || handle === '@评论者ID_1' || handle === '@评论ID_1')) continue;
            if (L < R && isVer(c[L])) verified = isTrueVer(c[L++]);
            if (L + 1 <= R && /^(?:-|无|none|@[^\s|｜]{1,48})$/.test(c[L + 1]) && (L + 1 < R || !c[R])) {
              const t = trimCap(c[L], 40); time = (t && t !== '-') ? t : '1分钟前'; hasT = true; replyTo = normalizeHandle(c[L + 1]); L += 2;
            } else if (L < R) {
              if (/^@[^\s|｜]{1,48}$/.test(c[L])) replyTo = normalizeHandle(c[L++]);
              else if (isTime(c[L])) { const t = trimCap(c[L++], 40); time = (t && t !== '-') ? t : '1分钟前'; hasT = true; }
            }
            if (!hasT && c.length <= 4) time = '刚刚';
            const text = trimCap(L <= R ? c.slice(L, R + 1).join(' | ') : '', MAX_TEXT_LEN);
            const item = { name, handle, verified, time, replyTo, text, likesNum: extractLikeInt(rawLikes) };
            if (!text) { pendingReply = item; continue; }
            if (isLikes(text)) continue;
            approxBytes += 80 + text.length * 3;
            if (approxBytes > MAX_CARD_BYTES) break;
            replies.push(item); activeReply = item;
          }
        } else if (!line.startsWith('@')) {
          if (pendingReply) {
            pendingReply.text = trimCap(line, MAX_TEXT_LEN);
            approxBytes += 80 + pendingReply.text.length * 3;
            if (approxBytes <= MAX_CARD_BYTES && replies.length < MAX_REPLIES) {
              replies.push(pendingReply);
              activeReply = pendingReply;
            }
            pendingReply = null;
          } else if (activeReply) {
            const nextTxt = trimCap(activeReply.text + '\n' + line, MAX_TEXT_LEN);
            approxBytes += Math.max(0, nextTxt.length - activeReply.text.length) * 3;
            if (approxBytes <= MAX_CARD_BYTES) activeReply.text = nextTxt;
          }
        }
      }

      if (!poster && replies.length === 0) return null;
      return { poster, replies };
    }

    function resolveFolioSkin(rawSkin, rawPromptsXml = '', autoVelvet = true) {
      const k = String(rawSkin || '').trim().toLowerCase();
      let skin = FOLIO_SKIN_SET.has(k) ? k : (FOLIO_SKIN_ALIASES[k] || 'note');
      if (skin === 'note' && autoVelvet && typeof rawPromptsXml === 'string' && FOLIO_NSFW_RE.test(rawPromptsXml)) {
        skin = 'velvet';
      }
      return skin;
    }

    function parseFolioNoteFromXml(rawInput, { requireAfterPrompts = false, rawPromptsXml = '', autoVelvet = true } = {}) {
      if (typeof rawInput !== 'string' || !rawInput) return null;
      const bareRe = /^\s*(?:[-*•·]|\d+[.)、])?\s*`?@(?:cover|upper|lower|p[1-4]|sign|seal)\s*[|｜:：]/im;
      const { matchedTag, bodyRaw } = extractScopedCardBody(rawInput, 'folio_note', bareRe, requireAfterPrompts);
      const body = unescapeBodyNewlines(bodyRaw);
      if (!body.trim()) return null;

      const data = {
        rawBlock: matchedTag || `<folio_note>\n${body.trim()}\n</folio_note>`,
        layout: 'split',
        skin: resolveFolioSkin('note', rawPromptsXml, autoVelvet),
        code: 'FOLIO // 01',
        time: '',
        title: '秘藏观察手札',
        author: '',
        upperSub: '上半页 · 现场纪事',
        upperParas: [],
        lowerSub: '下半页 · 夹页私语',
        lowerParas: [],
        letterParas: [],
        signName: '',
        ps: '',
        stamp: '私藏',
      };

      const cleanDash = (v, max = MAX_FIELD_LEN) => { const s = trimCap(v, max); return s === '-' ? '' : s; };
      const pushPara = (arr, txt, max) => {
        if (txt && txt !== '-' && arr.length < 6) { arr.push(txt); return { arr, index: arr.length - 1, max }; }
        return !txt && arr.length < 6 ? { arr, index: -1, max } : null;
      };
      let activePara = null;
      for (const rawLine of body.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
        const line = cleanDirectiveLine(rawLine);
        if (!line) continue;
        if (XML_TAG_LINE_RE.test(line)) { activePara = null; continue; }
        const dm = line.match(/^(@(?:cover|upper|lower|p[1-4]|sign|seal))\s*([|｜:：])([\s\S]*)$/i);
        if (dm) {
          activePara = null;
          const kind = dm[1].toLowerCase(), parts = (/[：:]/.test(dm[2]) && /^@p[1-4]$/.test(kind)) ? [kind, dm[3]] : [kind, ...dm[3].split(/[|｜]/)];
          if (kind === '@cover') {
            data.skin = resolveFolioSkin(parts[1] || 'note', rawPromptsXml, autoVelvet);
            data.code = cleanDash(parts[2] || '', 40); data.time = cleanDash(parts[3] || '', 60);
            const t = cleanDash(parts[4] || '', 120); if (t) data.title = t;
            data.author = cleanDash(parts.slice(5).join(' | '), 100);
          } else if (/^@p[1-4]$/.test(kind)) {
            const p = pushPara(data.letterParas, trimCap(parts.slice(1).join('|').trim(), 900), 900);
            if (p) { data.layout = 'letter'; activePara = p; }
          } else if (kind === '@sign') {
            data.ps = cleanDash(parts[1] || '', 160); data.signName = cleanDash(parts[2] || '', 100); data.stamp = cleanDash(parts[3] || '', 40);
          } else if (kind === '@upper' || kind === '@lower') {
            const up = kind === '@upper', sub = cleanDash(parts[1] || '', 80);
            if (sub) data[up ? 'upperSub' : 'lowerSub'] = sub;
            activePara = pushPara(data[up ? 'upperParas' : 'lowerParas'], trimCap(parts.slice(2).join(' | '), 600), 600);
          } else if (kind === '@seal') {
            data.ps = cleanDash(parts[1] || '', 160); data.stamp = cleanDash(parts[2] || '', 40);
          }
        } else if (!line.startsWith('@') && activePara) {
          if (activePara.index < 0) {
            if (line !== '-' && activePara.arr.length < 6) { activePara.arr.push(trimCap(line, activePara.max)); activePara.index = activePara.arr.length - 1; }
          } else activePara.arr[activePara.index] = trimCap(activePara.arr[activePara.index] + '\n' + line, activePara.max);
        }
      }
      const hasSplit = data.upperParas.length > 0 || data.lowerParas.length > 0;
      const hasLetter = data.letterParas.length > 0;
      if (!hasSplit && !hasLetter) return null;
      if (hasLetter) data.layout = 'letter';
      if (!data.signName) data.signName = data.author;
      return data;
    }

    function serializeFolioNoteToXml(folio, { skinOverride = null, timeOverride = null } = {}) {
      if (!folio) return '';
      const skin = skinOverride || folio.skin || 'note';
      const time = timeOverride != null ? timeOverride : (folio.time || '');
      const cover = `@cover|${skin}|${folio.code || '-'}|${time || '-'}|${folio.title || '秘藏观察手札'}|${folio.author || '-'}`;
      const isLetter = folio.layout === 'letter' && Array.isArray(folio.letterParas) && folio.letterParas.length > 0;
      const lines = isLetter
        ? [
            cover,
            ...folio.letterParas.map((p, i) => `@p${Math.min(4, i + 1)}|${p}`),
            `@sign|${folio.ps || '-'}|${folio.signName || folio.author || '-'}|${folio.stamp || '-'}`,
          ]
        : [
            cover,
            ...(folio.upperParas || []).map(p => `@upper|${folio.upperSub || '-'}|${p}`),
            ...(folio.lowerParas || []).map(p => `@lower|${folio.lowerSub || '-'}|${p}`),
            `@seal|${folio.ps || '-'}|${folio.stamp || '-'}`,
          ];
      return `<folio_note>\n${lines.join('\n')}\n</folio_note>`;
    }

    function serializeSnsRepliesToXml(sns) {
      if (!sns) return '';
      const lines = [];
      if (sns.poster) {
        const p = sns.poster;
        lines.push(`@poster|${p.name}|${p.handle || '-'}|${p.verified ? 'v' : '-'}|${p.time || '刚刚'}|${p.stats || ''}`);
      }
      for (const r of (sns.replies || [])) {
        lines.push(`@reply|${r.name}|${r.handle || '-'}|${r.verified ? 'v' : '-'}|${r.time || ''}|${r.replyTo || '-'}|${r.text}|♡ ${r.likesNum}`);
      }
      return `<sns_replies>\n${lines.join('\n')}\n</sns_replies>`;
    }

    function snsSignature(sns) {
      if (!sns) return '';
      const p = sns.poster ? `${sns.poster.name}|${sns.poster.handle}|${sns.poster.stats}` : '';
      const r = (sns.replies || []).map(x => `${x.name}|${x.handle}|${x.text}`).join('\n');
      return fnv1aHex(p + '\n' + r);
    }

    function folioSignature(folio) {
      if (!folio) return '';
      return fnv1aHex([
        folio.layout || 'split',
        folio.skin,
        folio.code,
        folio.title,
        ...(folio.upperParas || []),
        ...(folio.lowerParas || []),
        ...(folio.letterParas || []),
        folio.signName || '',
      ].join('\n'));
    }

    function parsePolaroidBackFromXml(rawInput, { requireAfterPrompts = true, rawPromptsXml = '' } = {}) {
      if (typeof rawInput !== 'string' || !rawInput) return null;
      const bareRe = /^\s*(?:[-*•·]|\d+[.)、])?\s*`?@(?:mode|line1|line2|foot|stamp|note)\s*[|｜:：]/im;
      const { bodyRaw } = extractScopedCardBody(rawInput, 'polaroid_back', bareRe, requireAfterPrompts);
      const body = unescapeBodyNewlines(bodyRaw);
      if (!body.trim()) return null;

      const isPolaroid = /\bpolaroid\b|拍立得/i.test(String(rawPromptsXml || ''));
      const data = { mode: 'story', skin: isPolaroid ? 'instax' : 'warm', tier: 'UR', badge: '', author: '', line1: '', line2: '', foot: '' };
      let approxBytes = 0, activeKey = '';
      for (const rawLine of body.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
        const line = cleanDirectiveLine(rawLine);
        if (!line) continue;
        if (XML_TAG_LINE_RE.test(line)) { activeKey = ''; continue; }
        const dm = line.match(/^(@(?:mode|line1|line2|foot|stamp|note|sign))\s*([|｜:：])([\s\S]*)$/i);
        if (dm) {
          activeKey = '';
          const kind = dm[1].toLowerCase();
          const parts = dm[3].split(/[|｜]/).map(s => s.trim());
          if (kind === '@mode') {
            const rawMode = String(parts[0] || '').toLowerCase().replace(/[^a-z]/g, '');
            data.mode = POLAROID_BACK_MODE_SET.has(rawMode) ? rawMode : 'story';
            data.badge = trimCap(parts[1] || '', MAX_FIELD_LEN);
            data.author = trimCap(parts.slice(2).join(' · '), MAX_FIELD_LEN);
            if (data.mode === 'tcg') data.tier = /\bSSR\b/i.test(data.badge) ? 'SSR' : 'UR';
            approxBytes += 120;
          } else if (kind === '@stamp') {
            data.badge = trimCap(parts[0] || '', MAX_FIELD_LEN);
            data.author = trimCap(parts.slice(1).join(' · '), MAX_FIELD_LEN);
            approxBytes += 100;
          } else if (kind === '@line1' || kind === '@note') {
            const v = trimCap(parts.join(' | '), MAX_TEXT_LEN);
            if (v && v !== '-') { data.line1 = v; activeKey = 'line1'; approxBytes += v.length * 3; }
          } else if (kind === '@line2') {
            const v = trimCap(parts.join(' | '), MAX_TEXT_LEN);
            if (v && v !== '-') { data.line2 = v; activeKey = 'line2'; approxBytes += v.length * 3; }
          } else if (kind === '@foot' || kind === '@sign') {
            const v = trimCap(parts.join(' | '), MAX_FIELD_LEN);
            if (v && v !== '-') { data.foot = v; approxBytes += v.length * 3; }
          }
          if (approxBytes > MAX_BACK_BYTES) break;
        } else if (!line.startsWith('@') && activeKey) {
          const next = trimCap(data[activeKey] + '\n' + line, MAX_TEXT_LEN);
          approxBytes += Math.max(0, next.length - data[activeKey].length) * 3;
          if (approxBytes <= MAX_BACK_BYTES) data[activeKey] = next;
        }
      }
      if (!data.line1 && !data.line2) return null;
      return data;
    }

    function serializePolaroidBackToXml(pb) {
      if (!pb) return '';
      const lines = [
        `@mode|${pb.mode || 'story'}|${pb.badge || '-'}|${pb.author || '-'}`,
        ...(pb.line1 ? [`@line1|${pb.line1}`] : []),
        ...(pb.line2 ? [`@line2|${pb.line2}`] : []),
        ...(pb.foot ? [`@foot|${pb.foot}`] : []),
      ];
      return `<polaroid_back>\n${lines.join('\n')}\n</polaroid_back>`;
    }

    function polaroidBackSignature(pb) {
      if (!pb) return '';
      return fnv1aHex([pb.mode, pb.badge, pb.author, pb.line1, pb.line2, pb.foot].join('\n'));
    }

    function isBonusEggTitle(titleStyled) {
      return /(?:^[\[【（(]*\s*(?:[🎲🎁]\s*)?(?:番外(?:[·\s]*(?:彩蛋|特典|推文|手札|笔记))?|彩蛋)|[🎲🎁]\s*(?:番外|彩蛋|特典)|番外(?:彩蛋|特典|推文))/i.test(String(titleStyled || '').trim());
    }

    function extractChatu8ImageBlocks(rawLlmText) {
      if (typeof rawLlmText !== 'string' || !HAS_INTERACTIVE_CARD_RE.test(rawLlmText)) return [];
      const cleaned = stripCommentsAndThinking(rawLlmText);
      const targetText = cleaned;
      const autoVelvet = typeof cfg === 'undefined' ? true : (cfg.folioAutoVelvet !== false);
      const blocks = [];
      // 兼容模型偶尔把 <polaroid_back>、<sns_replies> 或 <folio_note> 紧跟写在 </image> 之后（允许 <polaroid_back> + <sns_replies> 同图双挂）
      const imgRe = /<image\b[^>]*>((?:(?!<image\b)[\s\S])*?)(?:<\/image>|(?=<image\b))((?:\s*(?:<\/images>\s*)?(?:<(?:polaroid_back|double_back|sns_replies|folio_note)\b[^>]*>(?:(?!<image\b)[\s\S])*?(?:<\/(?:polaroid_back|double_back|sns_replies|folio_note)>|(?=<(?:image|polaroid_back|double_back|sns_replies|folio_note)\b)|$)|(?:[ \t]*(?:[-*•·]|\d+[.)、])?\s*`?@(?:poster|reply)\s*[|｜:：][^\r\n]*(?:\r?\n|$))+)){0,2})/gi;
      let m;
      let sourceIndex = 0;
      while ((m = imgRe.exec(targetText)) !== null) {
        const inner = m[1];
        const trailing = m[2] || '';
        const combined = trailing ? (inner + '\n' + trailing) : inner;
        const anchorText = trimCap(inner.match(/<regex>([\s\S]*?)<\/regex>/i)?.[1] || '', 300);
        const title = trimCap(inner.match(/<title_styled>([\s\S]*?)<\/title_styled>/i)?.[1] || '', 160);
        const isBonusEgg = isBonusEggTitle(title);
        const proj = projectChatu8ImageBlock(inner);
        const folio = parseFolioNoteFromXml(combined, { requireAfterPrompts: true, rawPromptsXml: inner, autoVelvet });
        const doubleBack = !folio && /<double_back\b/i.test(combined) ? Chatu8DoubleImageRuntime.parseXml(combined, proj.size) : null;
        const polaroidBack = folio || doubleBack ? null : parsePolaroidBackFromXml(combined, { requireAfterPrompts: true, rawPromptsXml: inner });
        const sns = folio ? null : parseSnsRepliesFromXml(combined, { requireAfterPrompts: true });
        const sigParts = [];
        if (folio) sigParts.push('f:' + folioSignature(folio));
        else {
          if (doubleBack) sigParts.push(doubleBack.backRevision);
          if (polaroidBack) sigParts.push('b:' + polaroidBackSignature(polaroidBack));
          if (sns) sigParts.push('s:' + snsSignature(sns));
        }
        blocks.push({
          sourceIndex,
          anchorText,
          anchorDigest: anchorText ? fnv1aHex(anchorText.slice(-40)) : '',
          title,
          isBonusEgg,
          size: proj.size,
          orient: proj.orient,
          canonicalTag: proj.canonicalTag,
          tagDigest: proj.tagDigest,
          normDigest: proj.normDigest,
          rawTagDigest: proj.rawTagDigest,
          rawNormDigest: proj.rawNormDigest,
          looseDigest: proj.looseDigest,
          skeletonDigest: proj.skeletonDigest,
          sceneDigest: proj.sceneDigest,
          folio,
          polaroidBack, doubleBack,
          sns,
          snsSig: sigParts.join('+'),
          ambiguous: false,
        });
        sourceIndex++;
      }

      const byDigest = new Map();
      for (const b of blocks) {
        const k = b.looseDigest || b.normDigest;
        if (!k) continue;
        if (!byDigest.has(k)) byDigest.set(k, []);
        byDigest.get(k).push(b);
      }
      for (const group of byDigest.values()) {
        if (group.length <= 1) continue;
        const sigs = new Set(group.map(b => b.snsSig));
        if (sigs.size > 1) {
          for (const b of group) b.ambiguous = true;
        }
      }
      return blocks;
    }

    function digestChatu8ButtonLink(linkStr) {
      const canonical = normalizeChatu8PromptTag(linkStr);
      if (!canonical) return { canonical: '', tagDigest: '', normDigest: '', looseDigest: '', skeletonDigest: '', sceneDigest: '' };
      const sk = skeletonPromptForDigest(canonical);
      return { canonical, tagDigest: fnv1aHex(canonical), normDigest: fnv1aHex(compactPromptForDigest(canonical)),
        looseDigest: fnv1aHex(loosePromptForDigest(canonical)), skeletonDigest: sk.length >= 10 ? fnv1aHex(sk) : '', sceneDigest: extractSceneCoreDigest(canonical) };
    }

    return {
      FOLIO_SKINS,
      POLAROID_BACK_MODES,
      HAS_INTERACTIVE_CARD_RE,
      stripCommentsAndThinking,
      extractFallbackToolArgString,
      fnv1aHex,
      normalizeChatu8PromptTag,
      compactPromptForDigest,
      loosePromptForDigest,
      stripDynamicTextAndMacros,
      skeletonPromptForDigest,
      parseOrientFromSize,
      projectChatu8ImageBlock,
      parseSnsRepliesFromXml,
      resolveFolioSkin,
      parseFolioNoteFromXml,
      parsePolaroidBackFromXml,
      serializeFolioNoteToXml,
      serializeSnsRepliesToXml,
      serializePolaroidBackToXml,
      extractChatu8ImageBlocks,
      digestChatu8ButtonLink,
      snsSignature,
      folioSignature,
      polaroidBackSignature,
      isBonusEggTitle,
    };
  })();
