  // ==================== 智绘姬 <sns_replies> 协议解析与标签投影 (integrations/chatu8-sns-protocol.js) ====================
  const Chatu8SnsProtocol = (() => {
    const MAX_REPLIES = 30;
    const MAX_TEXT_LEN = 400;
    const MAX_FIELD_LEN = 120;
    const MAX_CARD_BYTES = 16 * 1024;
    const FOLIO_SKINS = ['note', 'wax', 'talisman', 'classified', 'sakura', 'lavender', 'velvet'];
    const FOLIO_SKIN_SET = new Set(FOLIO_SKINS);
    const FOLIO_SKIN_ALIASES = {
      pink: 'sakura', gyaru: 'sakura', gal: 'sakura', purikura: 'sakura',
      purple: 'lavender', neon: 'lavender', cyber: 'lavender', y2k: 'lavender',
      rose: 'velvet', nsfw: 'velvet', boudoir: 'velvet', lace: 'velvet', secret: 'velvet',
    };
    const FOLIO_NSFW_RE = /(?:^|[\s,;>])(?:nsfw|explicit|rating:\s*explicit)(?:[\s,;<]|$)/i;
    const LOOSE_FW_MAP = { '；': ';', '：': ':', '，': ',', '（': '(', '）': ')', '！': '!', '？': '?', '《': '<', '》': '>' };

    function fnv1aHex(str) {
      const s = String(str || '');
      let h1 = 0x811c9dc5;
      let h2 = 0x811c9dc5 ^ 0x9e3779b9;
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        h1 ^= c;
        h1 = Math.imul(h1, 0x01000193) >>> 0;
        h2 ^= (c + i) & 0xffff;
        h2 = Math.imul(h2, 0x01000193) >>> 0;
      }
      return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
    }

    function trimCap(str, maxLen) {
      const s = String(str ?? '').trim();
      return s.length > maxLen ? s.slice(0, maxLen) : s;
    }

    function normalizeHandle(h) {
      const s = trimCap(h, MAX_FIELD_LEN);
      if (!s || s === '无' || s === '-' || s === 'none') return '';
      return s.startsWith('@') ? s : '@' + s;
    }

    function extractLikeInt(s) {
      const m = String(s || '').match(/(\d+)/);
      return m ? Math.min(9999999, parseInt(m[1], 10)) : 16;
    }

    function stripCommentsAndThinking(raw) {
      return String(raw || '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<(director_thinking|thinking|think|reasoning|thought)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    }

    // 100% 对齐 chatu8.js L10269 normalizePromptTag() 规则
    function normalizeChatu8PromptTag(tag) {
      let s = String(tag || '');
      const hashM = s.match(/###([\s\S]*?)###/);
      if (hashM) s = hashM[1];
      return s
        .trim()
        .replace(/[\r\n]+/g, '')
        .replace(/《/g, '<')
        .replace(/》/g, '>')
        .replace(/，/g, ',')
        .replace(/；/g, ';')
        .replace(/：/g, ':');
    }

    function compactPromptForDigest(normTag) {
      return String(normTag || '')
        .toLowerCase()
        .replace(/\s+/g, '')
        .replace(/,+$/g, '')
        .replace(/;+$/g, '');
    }

    // 宽松归一化：容忍 |centers: 缺失/差异、全角标点、重复逗号与空白差异
    function loosePromptForDigest(normTag) {
      return String(normTag || '')
        .replace(/\|centers:[^;]*/gi, '')
        .replace(/[；：，（）！？《》]/g, ch => LOOSE_FW_MAP[ch] || ch)
        .toLowerCase()
        .replace(/\s+/g, '')
        .replace(/,{2,}/g, ',')
        .replace(/,;/g, ';')
        .replace(/,+$/g, '')
        .replace(/;+$/g, '');
    }

    function extractSceneCoreDigest(normTag) {
      const s = String(normTag || '');
      const m = s.match(/scene\s*composition\s*:([^;]+)/i);
      if (!m) return '';
      const core = m[1]
        .replace(/,?\s*\d{3,4}\s*[xX×]\s*\d{3,4}(?:\s*[（(][^）)]*[）)])?\s*$/i, '')
        .replace(/[；：，（）！？《》]/g, ch => LOOSE_FW_MAP[ch] || ch)
        .toLowerCase()
        .replace(/\s+/g, '')
        .replace(/,{2,}/g, ',')
        .replace(/^,+|,+$/g, '');
      return core.length >= 12 ? fnv1aHex(core) : '';
    }

    function parseOrientFromSize(sizeStr) {
      const m = String(sizeStr || '').match(/(\d+)\s*[xX×]\s*(\d+)/);
      if (!m) return 'portrait';
      return parseInt(m[1], 10) > parseInt(m[2], 10) ? 'landscape' : 'portrait';
    }

    function extractLastSizeSegment(sizeRaw) {
      const s = String(sizeRaw || '').trim().replace(/，/g, ',');
      if (!s) return '';
      const all = [...s.matchAll(/(\d{3,4})\s*[xX×]\s*(\d{3,4})/g)];
      if (all.length) {
        const last = all[all.length - 1];
        return `${last[1]}x${last[2]}`;
      }
      const parts = s.split(',').map(x => x.trim()).filter(Boolean);
      return parts.length ? parts[parts.length - 1] : '';
    }

    // 100% 对齐 chatu8.js L18380-L18439 convertNewXmlFormatToOld()
    function projectChatu8ImageBlock(imageInnerXml) {
      const xml = String(imageInnerXml || '');
      const sizeRaw = (xml.match(/<size>([\s\S]*?)<\/size>/i)?.[1] || '').trim();
      const sizeLast = extractLastSizeSegment(sizeRaw);
      const orient = parseOrientFromSize(sizeLast || sizeRaw);
      const promptsRaw = (xml.match(/<prompts>([\s\S]*?)<\/prompts>/i)?.[1] || '').trim();
      if (!promptsRaw) {
        return { canonicalTag: '', tagDigest: '', normDigest: '', looseDigest: '', sceneDigest: '', size: sizeLast || sizeRaw, orient };
      }

      const sceneM = promptsRaw.match(/<scene_composition>([\s\S]*?)<\/scene_composition>/i);
      const charRe = /<character_(\d+)>([\s\S]*?)<\/character_\1>/gi;
      const charMatches = [...promptsRaw.matchAll(charRe)];
      const segments = [];

      if (sceneM || charMatches.length > 0) {
        let scene = sceneM ? sceneM[1].trim() : '';
        if (sizeLast) {
          if (scene && !scene.endsWith(',')) scene += ',';
          scene += sizeLast;
        }
        if (scene) segments.push(`Scene Composition:${scene};`);
        for (const cm of charMatches) {
          const idx = cm[1];
          const body = cm[2];
          const p = (body.match(/<prompt>([\s\S]*?)<\/prompt>/i)?.[1] || '').trim();
          const c = (body.match(/<centers>([\s\S]*?)<\/centers>/i)?.[1] || '').trim();
          const uc = (body.match(/<uc>([\s\S]*?)<\/uc>/i)?.[1] || '').trim();
          if (p || c) {
            segments.push(`Character ${idx} Prompt:${p}|centers:${c};`);
          }
          if (uc) {
            segments.push(`Character ${idx} UC:${uc};`);
          }
        }
      } else {
        let plain = promptsRaw;
        if (sizeLast) {
          if (plain && !plain.endsWith(',')) plain += ',';
          plain += sizeLast;
        }
        if (plain) segments.push(plain);
      }

      const canonicalTag = normalizeChatu8PromptTag(segments.join('\n'));
      return {
        canonicalTag,
        tagDigest: canonicalTag ? fnv1aHex(canonicalTag) : '',
        normDigest: canonicalTag ? fnv1aHex(compactPromptForDigest(canonicalTag)) : '',
        looseDigest: canonicalTag ? fnv1aHex(loosePromptForDigest(canonicalTag)) : '',
        sceneDigest: canonicalTag ? extractSceneCoreDigest(canonicalTag) : '',
        size: sizeLast || sizeRaw,
        orient,
      };
    }

    function parseSnsRepliesFromXml(rawInput, { requireAfterPrompts = false } = {}) {
      if (typeof rawInput !== 'string' || !rawInput) return null;
      let scope = rawInput;
      if (requireAfterPrompts) {
        const promptsEnd = rawInput.search(/<\/prompts>/i);
        if (promptsEnd === -1) return null;
        scope = rawInput.slice(promptsEnd + 10);
      }
      const blockMatch = scope.match(/<sns_replies>([\s\S]*?)<\/sns_replies>/i);
      if (!blockMatch && requireAfterPrompts) return null;
      const bodyRaw = blockMatch ? blockMatch[1] : (/@(?:poster|reply)\s*[|｜]/i.test(scope) ? scope : '');
      const body = !bodyRaw.includes('\n') && /\\n\s*@/i.test(bodyRaw) ? bodyRaw.replace(/\\n/g, '\n') : bodyRaw;
      if (!body.trim()) return null;

      const lines = body
        .replace(/<!--[\s\S]*?-->/g, '')
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean);

      let poster = null;
      const replies = [];
      let approxBytes = 0;

      for (const line of lines) {
        const parts = line.split(/[|｜]/).map(s => s.trim());
        const kind = (parts[0] || '').toLowerCase();
        if (kind === '@poster' && parts.length >= 3) {
          const name = trimCap(parts[1], MAX_FIELD_LEN) || '匿名用户';
          const handle = normalizeHandle(parts[2]);
          if (name === '发帖角色显示名' && handle === '@趣味账号ID') continue;
          poster = {
            name,
            handle,
            verified: /^v$/i.test(parts[3] || '') || parts[3] === '认证',
            time: trimCap(parts[4], 40) || '刚刚',
            stats: trimCap(parts.slice(5).join(' · '), MAX_FIELD_LEN) || '🔁 12 · ♡ 64',
          };
          approxBytes += 120;
        } else if (kind === '@reply' && parts.length >= 4) {
          if (replies.length >= MAX_REPLIES) break;
          const hasFullCols = parts.length >= 7;
          const hasLikesCol = parts.length >= 8;
          const isLegacyFiveCol = parts.length === 5 &&
            /^(?:[♡♥❤❤️👍]|赞|likes?)?\s*\d[\d.,]*[万kKmM]?$/i.test(parts[4]) &&
            parts[3] && !/^(?:-|v|认证)$/i.test(parts[3]);
          const rawText = hasFullCols
            ? parts.slice(6, hasLikesCol ? parts.length - 1 : parts.length).join(' | ')
            : isLegacyFiveCol
              ? parts[3]
              : (parts[parts.length - 1] || '');
          const text = trimCap(rawText, MAX_TEXT_LEN);
          if (!text || (!hasFullCols && !isLegacyFiveCol && /^(?:[♡♥❤❤️👍]|赞|likes?)?\s*\d[\d.,]*[万kKmM]?$/i.test(text))) continue;
          const name = trimCap(parts[1], MAX_FIELD_LEN) || '吃瓜路人';
          const handle = normalizeHandle(parts[2]);
          if (name === '评论角色名1' && handle === '@评论者ID_1') continue;
          const rawLikes = hasLikesCol ? parts[parts.length - 1] : (isLegacyFiveCol ? parts[4] : '♡ 18');
          const item = {
            name,
            handle,
            verified: !isLegacyFiveCol && (/^v$/i.test(parts[3] || '') || parts[3] === '认证'),
            time: !isLegacyFiveCol ? (trimCap(parts[4], 40) || '1分钟前') : '刚刚',
            replyTo: hasFullCols ? normalizeHandle(parts[5]) : (poster?.handle || ''),
            text,
            likesNum: extractLikeInt(rawLikes),
          };
          approxBytes += 80 + text.length * 3;
          if (approxBytes > MAX_CARD_BYTES) break;
          replies.push(item);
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
      let scope = rawInput;
      if (requireAfterPrompts) {
        const promptsEnd = rawInput.search(/<\/prompts>/i);
        if (promptsEnd === -1) return null;
        scope = rawInput.slice(promptsEnd + 10);
      }
      const m = scope.match(/<folio_note>([\s\S]*?)<\/folio_note>/i);
      if (!m && requireAfterPrompts) return null;
      const bodyRaw = m ? m[1] : (/@(?:cover|upper|lower|p[1-4]|sign|seal)\s*[|｜]/i.test(scope) ? scope : '');
      const body = !bodyRaw.includes('\n') && /\\n\s*@/i.test(bodyRaw) ? bodyRaw.replace(/\\n/g, '\n') : bodyRaw;
      if (!body.trim()) return null;

      const data = {
        rawBlock: m ? m[0] : `<folio_note>\n${body.trim()}\n</folio_note>`,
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

      const lines = body
        .replace(/<!--[\s\S]*?-->/g, '')
        .split(/\r?\n/)
        .map(s => s.trim())
        .filter(Boolean);
      const cleanDash = (v, max = MAX_FIELD_LEN) => {
        const s = trimCap(v, max);
        return s === '-' ? '' : s;
      };
      for (const line of lines) {
        const parts = line.split(/[|｜]/);
        const kind = (parts[0] || '').trim().toLowerCase();
        if (kind === '@cover') {
          data.skin = resolveFolioSkin(parts[1] || 'note', rawPromptsXml, autoVelvet);
          data.code = cleanDash(parts[2] || '', 40);
          data.time = cleanDash(parts[3] || '', 60);
          const t = cleanDash(parts[4] || '', 120);
          if (t) data.title = t;
          data.author = cleanDash(parts.slice(5).join(' | '), 100);
        } else if (/^@p[1-4]$/.test(kind)) {
          const text = trimCap(parts.slice(1).join('|').trim(), 900);
          if (text && text !== '-' && data.letterParas.length < 6) {
            data.layout = 'letter';
            data.letterParas.push(text);
          }
        } else if (kind === '@sign') {
          data.ps = cleanDash(parts[1] || '', 160);
          data.signName = cleanDash(parts[2] || '', 100);
          data.stamp = cleanDash(parts[3] || '', 40);
        } else if (kind === '@upper') {
          const sub = cleanDash(parts[1] || '', 80);
          if (sub) data.upperSub = sub;
          const text = trimCap(parts.slice(2).join(' | '), 600);
          if (text && text !== '-' && data.upperParas.length < 6) data.upperParas.push(text);
        } else if (kind === '@lower') {
          const sub = cleanDash(parts[1] || '', 80);
          if (sub) data.lowerSub = sub;
          const text = trimCap(parts.slice(2).join(' | '), 600);
          if (text && text !== '-' && data.lowerParas.length < 6) data.lowerParas.push(text);
        } else if (kind === '@seal') {
          data.ps = cleanDash(parts[1] || '', 160);
          data.stamp = cleanDash(parts[2] || '', 40);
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

    function isBonusEggTitle(titleStyled) {
      return /(?:^[\[【（(]*\s*(?:[🎲🎁]\s*)?(?:番外(?:[·\s]*(?:彩蛋|特典|推文|手札|笔记))?|彩蛋)|[🎲🎁]\s*(?:番外|彩蛋|特典)|番外(?:彩蛋|特典|推文))/i.test(String(titleStyled || '').trim());
    }

    function extractChatu8ImageBlocks(rawLlmText) {
      if (typeof rawLlmText !== 'string' || !/<(?:sns_replies|folio_note)>/i.test(rawLlmText)) return [];
      const cleaned = stripCommentsAndThinking(rawLlmText);
      const targetText = cleaned;
      const autoVelvet = typeof cfg === 'undefined' ? true : (cfg.folioAutoVelvet !== false);
      const blocks = [];
      // 兼容模型偶尔把 <sns_replies> 或 <folio_note> 紧跟写在 </image> 之后的情况
      const imgRe = /<image\b[^>]*>([\s\S]*?)<\/image>(?:\s*(<(?:sns_replies|folio_note)>[\s\S]*?<\/(?:sns_replies|folio_note)>))?/gi;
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
        const sns = folio ? null : parseSnsRepliesFromXml(combined, { requireAfterPrompts: true });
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
          looseDigest: proj.looseDigest,
          sceneDigest: proj.sceneDigest,
          folio,
          sns,
          snsSig: folio ? ('f:' + folioSignature(folio)) : (sns ? ('s:' + snsSignature(sns)) : ''),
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
      if (!canonical) return { canonical: '', tagDigest: '', normDigest: '', looseDigest: '', sceneDigest: '' };
      return {
        canonical,
        tagDigest: fnv1aHex(canonical),
        normDigest: fnv1aHex(compactPromptForDigest(canonical)),
        looseDigest: fnv1aHex(loosePromptForDigest(canonical)),
        sceneDigest: extractSceneCoreDigest(canonical),
      };
    }

    return {
      FOLIO_SKINS,
      fnv1aHex,
      normalizeChatu8PromptTag,
      compactPromptForDigest,
      loosePromptForDigest,
      parseOrientFromSize,
      projectChatu8ImageBlock,
      parseSnsRepliesFromXml,
      resolveFolioSkin,
      parseFolioNoteFromXml,
      serializeFolioNoteToXml,
      serializeSnsRepliesToXml,
      extractChatu8ImageBlocks,
      digestChatu8ButtonLink,
      snsSignature,
      folioSignature,
      isBonusEggTitle,
    };
  })();
