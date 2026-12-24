  // ==================== 🏷️ 智绘姬「编辑图片标签」零破坏高颜值双语对比模块 (integrations/chatu8-bilingual.js) ====================
  // 严格零侵入原则：
  // 1. 仅监听 document.body 直接子节点的 .st-chatu8-edit-backdrop 挂载，绝不扫描聊天记录 DOM。
  // 2. 绝不向 #st-chatu8-edit-input 写入任何中文注释，保持发往生图后端 100% 纯英文。
  // 3. PC 宽屏（≥980px）右侧并排实时停靠，手机端（<980px）独立 86dvh 底部抽屉，0 改动智绘姬锁高与镜像高亮层。
  const CHATU8_BI_STYLE_ID = 'fg-chatu8-bilingual-style-v570';
  const CHATU8_BI_AUTO_KEY = 'fa_chatu8_bi_auto_open_v1';
  const CHATU8_BI_FOLD_LIMIT = 120;
  const CHATU8_BI_FOLD_INITIAL = 60;

  const CHATU8_BI_STOPWORDS = new Set([
    'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'of', 'in', 'on', 'at', 'to', 'for', 'with', 'by', 'from', 'into', 'onto',
    'over', 'under', 'through', 'between', 'among', 'and', 'or', 'but', 'nor',
    'yet', 'so', 'as', 'than', 'that', 'this', 'these', 'those', 'it', 'its',
    'her', 'his', 'their', 'our', 'your', 'my', 'she', 'he', 'they', 'them',
    'we', 'you', 'i', 'then', 'when', 'where', 'while', 'which', 'who', 'whom',
    'whose', 'what', 'there', 'here', 'very', 'more', 'most', 'some', 'any',
    'all', 'each', 'every', 'both', 'few', 'many', 'much', 'such', 'own',
    'same', 'other', 'another', 'just', 'only', 'also', 'too', 'can', 'could',
    'will', 'would', 'shall', 'should', 'may', 'might', 'must', 'do', 'does',
    'did', 'have', 'has', 'had', 'not', 'no', 'up', 'down', 'out', 'off', 'about',
  ]);

  const CHATU8_BI_ABBREV_RE = /\b(?:mr|mrs|ms|dr|st|vs|etc|eg|ie|e\.g|i\.e|no|vol|ch|fig)$/i;
  const CHATU8_BI_EXT_RE = /^(?:com|net|org|png|jpg|jpeg|webp|gif|mp4|json|txt)\b/i;
  const CHATU8_BI_PROSE_PHRASE_RE = /\b(?:divided into|covered in|overlapping|with a|with an|in her|in his|on her|on his|then top|left to right|top to bottom|next to a|next to the|surrounded by|filled with|wearing a|holding a)\b/i;
  const CHATU8_BI_FUNC_WORD_RE = /\b(?:the|a|an|her|his|their|its|is|are|was|were|with|into|under|over|covered|divided|overlapping|between|through)\b/gi;
  const CHATU8_BI_TAG_PREFIX_RE = /^(?:rating|artist|year|source|target|mutual|style|character|copyright|general|meta|lora|embedding)\s*:/i;

  let chatu8BiCodexSetCache = null;
  let chatu8BiCodexBankRef = null;

  function chatu8BiGetCodexSet() {
    const bank = typeof tagBankData !== 'undefined' ? tagBankData : null;
    if (!bank || !Array.isArray(bank.tags)) return null;
    if (chatu8BiCodexBankRef === bank && chatu8BiCodexSetCache) return chatu8BiCodexSetCache;
    const set = new Set();
    for (let i = 0; i < bank.tags.length; i++) {
      const it = bank.tags[i];
      if (Array.isArray(it) && it.length >= 6 && it[5] === 'c' && it[0]) {
        const k = typeof tagZhNormKey === 'function' ? tagZhNormKey(it[0]) : String(it[0]).toLowerCase().trim();
        if (k) set.add(k);
      }
    }
    chatu8BiCodexBankRef = bank;
    chatu8BiCodexSetCache = set;
    return set;
  }

  function chatu8BiLookup(rawAtom) {
    const info = typeof tagZhLookup === 'function'
      ? tagZhLookup(rawAtom)
      : { raw: String(rawAtom || '').trim(), inner: String(rawAtom || '').trim(), norm: String(rawAtom || '').toLowerCase().trim(), weight: 1, zh: '', isAi: false };
    const codexSet = chatu8BiGetCodexSet();
    const isCodex = Boolean(codexSet && info.norm && codexSet.has(info.norm));
    const isAtlas = Boolean(info.zh && (info.zh.startsWith('👤 ') || info.zh.startsWith('📚 ')));
    return {
      ...info,
      isCodex,
      isAtlas,
    };
  }

  function chatu8BiTrySingular(phrase) {
    const s = String(phrase || '').trim();
    if (s.length <= 3) return '';
    if (/ies$/i.test(s) && s.length > 4) return s.slice(0, -3) + 'y';
    if (/(?:ch|sh|x|z)es$/i.test(s)) return s.slice(0, -2);
    if (/s$/i.test(s) && !/(?:ss|us|is|os)$/i.test(s)) return s.slice(0, -1);
    return '';
  }

  // L1 离线 0ms 自然语言句内核心视觉词提取（3-gram -> 2-gram -> 1-gram 最长优先滑窗）
  function chatu8ExtractProseKeywords(proseText, maxItems = 10) {
    const s = String(proseText || '').trim();
    if (!s) return [];
    const words = s.match(/[a-zA-Z0-9][a-zA-Z0-9'_-]*/g) || [];
    if (!words.length) return [];
    const usedWordIdx = new Set();
    const seenZh = new Set();
    const seenEn = new Set();
    const hits = [];

    const tryMatch = (phrase) => {
      let hit = chatu8BiLookup(phrase);
      if (hit && hit.zh) return hit;
      const sing = chatu8BiTrySingular(phrase);
      if (sing) {
        hit = chatu8BiLookup(sing);
        if (hit && hit.zh) return hit;
      }
      return null;
    };

    for (let n = 3; n >= 1; n--) {
      for (let i = 0; i <= words.length - n && hits.length < maxItems; i++) {
        let overlap = false;
        for (let k = i; k < i + n; k++) {
          if (usedWordIdx.has(k)) { overlap = true; break; }
        }
        if (overlap) continue;
        const slice = words.slice(i, i + n);
        const firstLow = slice[0].toLowerCase();
        const lastLow = slice[slice.length - 1].toLowerCase();
        if (n === 1) {
          if (firstLow.length <= 2 || CHATU8_BI_STOPWORDS.has(firstLow) || /^\d+$/.test(firstLow)) continue;
        } else {
          if (CHATU8_BI_STOPWORDS.has(firstLow) || CHATU8_BI_STOPWORDS.has(lastLow)) continue;
        }
        const phrase = slice.join(' ');
        const matched = tryMatch(phrase);
        if (!matched || !matched.zh) continue;
        const enKey = matched.norm || phrase.toLowerCase();
        if (seenEn.has(enKey) || seenZh.has(matched.zh)) continue;
        seenEn.add(enKey);
        seenZh.add(matched.zh);
        for (let k = i; k < i + n; k++) usedWordIdx.add(k);
        hits.push({
          en: phrase,
          zh: matched.zh,
          isAtlas: matched.isAtlas,
          isCodex: matched.isCodex,
        });
      }
    }
    return hits;
  }

  function chatu8BiIsSentenceDot(str, i) {
    if (str[i] !== '.') return false;
    // 跳过省略号 ...
    if (str[i - 1] === '.' || str[i + 1] === '.') return false;
    // 跳过小数点如 1.2 / 0.5
    if (/\d/.test(str[i - 1] || '') && /\d/.test(str[i + 1] || '')) return false;
    // 前一个字符必须是字母、数字或右括号/引号
    if (!/[a-zA-Z0-9)"']/.test(str[i - 1] || '')) return false;
    // 跳过常见缩写 Mr. / vs. / e.g.
    const leftPrefix = str.slice(Math.max(0, i - 6), i);
    if (CHATU8_BI_ABBREV_RE.test(leftPrefix)) return false;
    const after = str.slice(i + 1);
    if (CHATU8_BI_EXT_RE.test(after)) return false;
    // 允许「. 字母」（带空格）或「.字母」（AI 常漏空格如 wall lamps.comic / bottom.The）
    return /^(?:\s+[A-Za-z]|[A-Za-z])/.test(after);
  }

  function chatu8BiClassifyPiece(rawPiece) {
    const trimmed = String(rawPiece || '').trim();
    if (!trimmed) return { kind: 'empty', lookup: null, endsSentence: false };
    const endsSentence = /[.!?]$/.test(trimmed) && !/\.{2,}$/.test(trimmed);
    const strippedEnd = endsSentence ? trimmed.slice(0, -1).trim() : trimmed;
    const hasWeightWrapper = /^-?\d+(?:\.\d+)?::[\s\S]+::$|^\{[\s\S]+\}$|^\[[\s\S]+\]$/.test(trimmed);
    const words = strippedEnd.split(/\s+/).filter(Boolean);
    const wordCount = words.length;

    // 短路 A：NAI 权重语法或整词精确命中词典/同人角色库 → 必为 Tag
    if (hasWeightWrapper) {
      return { kind: 'tag', lookup: chatu8BiLookup(trimmed), endsSentence: false };
    }
    if (wordCount <= 5) {
      const exactHit = chatu8BiLookup(strippedEnd);
      if (exactHit && exactHit.zh) {
        return { kind: 'tag', lookup: exactHit, endsSentence };
      }
    }

    // 短路 B：句末标点（且未整词命中词典）或含叙事冒号 → 自然语言长句
    const hasNarrativeColon = /:/.test(strippedEnd)
      && !CHATU8_BI_TAG_PREFIX_RE.test(strippedEnd)
      && !/::/.test(strippedEnd)
      && wordCount >= 4;
    if ((endsSentence && wordCount >= 2) || hasNarrativeColon) {
      return { kind: 'prose', lookup: null, endsSentence };
    }

    // 特征打分器（总分 >= 2 判为自然语言）
    let score = 0;
    if (wordCount >= 6) score += 2;
    const funcMatches = strippedEnd.match(CHATU8_BI_FUNC_WORD_RE);
    if (funcMatches && funcMatches.length >= 2) score += 1;
    if (CHATU8_BI_PROSE_PHRASE_RE.test(strippedEnd)) score += 2;
    if (wordCount >= 3 && /^[A-Z][a-z]/.test(strippedEnd)) score += 1;

    if (score >= 2) {
      return { kind: 'prose', lookup: null, endsSentence };
    }
    return { kind: 'tag', lookup: chatu8BiLookup(strippedEnd), endsSentence };
  }

  // 解包多词/单词共享权重壳（如 {{1.2::tagA, tagB, tagC::}} / 1.2::tagA, tagB:: / {{tagA, tagB}}），保留原文绝对字符区间
  function chatu8UnwrapWeightGroupSpan(text, start, end) {
    const src = String(text || '');
    let s = Math.max(0, Number(start) || 0);
    let e = Math.min(src.length, Number(end) || 0);
    while (s < e && /\s/.test(src[s])) s++;
    while (e > s && /\s/.test(src[e - 1])) e--;
    if (e <= s) return null;
    const groupStart = s;
    const groupEnd = e;

    const hasOuterPair = (a, b, openCh, closeCh) => {
      if (b - a < 2 || src[a] !== openCh || src[b - 1] !== closeCh) return false;
      let depth = 0;
      for (let k = a; k < b - 1; k++) {
        if (src[k] === '\\' && k + 1 < b) { k++; continue; }
        if (src[k] === openCh) depth++;
        else if (src[k] === closeCh) {
          depth--;
          if (depth <= 0) return false;
        }
      }
      return depth === 1;
    };

    const hasTopLevelDoubleColon = (a, b) => {
      let br = 0, bk = 0, pr = 0;
      for (let k = a; k < b - 1; k++) {
        const c = src[k];
        if (c === '\\' && k + 1 < b) { k++; continue; }
        if (c === '{') br++;
        else if (c === '}' && br > 0) br--;
        else if (c === '[') bk++;
        else if (c === ']' && bk > 0) bk--;
        else if (c === '(') pr++;
        else if (c === ')' && pr > 0) pr--;
        else if (br === 0 && bk === 0 && pr === 0 && c === ':' && src[k + 1] === ':') return true;
      }
      return false;
    };

    let braceLayers = 0;
    let bracketLayers = 0;
    let explicitWeight = null;
    let changed = true;
    while (changed && s < e) {
      changed = false;
      while (s < e) {
        if (hasOuterPair(s, e, '{', '}')) {
          braceLayers++;
          s++; e--;
          while (s < e && /\s/.test(src[s])) s++;
          while (e > s && /\s/.test(src[e - 1])) e--;
          changed = true;
        } else if (hasOuterPair(s, e, '[', ']')) {
          bracketLayers++;
          s++; e--;
          while (s < e && /\s/.test(src[s])) s++;
          while (e > s && /\s/.test(src[e - 1])) e--;
          changed = true;
        } else {
          break;
        }
      }
      const slice = src.slice(s, e);
      const wm = slice.match(/^(-?\d+(?:\.\d+)?)::/);
      if (wm && slice.endsWith('::') && slice.length >= wm[0].length + 2) {
        const innerA = s + wm[0].length;
        const innerB = e - 2;
        if (innerB >= innerA && !hasTopLevelDoubleColon(innerA, innerB)) {
          const wNum = parseFloat(wm[1]);
          if (Number.isFinite(wNum)) {
            explicitWeight = wNum;
            s = innerA;
            e = innerB;
            while (s < e && /\s/.test(src[s])) s++;
            while (e > s && /\s/.test(src[e - 1])) e--;
            changed = true;
          }
        }
      }
    }

    if (explicitWeight === null && braceLayers === 0 && bracketLayers === 0) {
      return null;
    }

    const bodyStart = s;
    const bodyEnd = e;
    const groupWeight = explicitWeight !== null
      ? Math.round(explicitWeight * 100) / 100
      : Math.round(Math.pow(1.05, braceLayers) * Math.pow(1 / 1.05, bracketLayers) * 100) / 100;

    // 在权重组内部按顶层逗号拆分为独立子标签区间
    const items = [];
    let tokS = bodyStart;
    let br = 0, bk = 0, pr = 0, inInnerW = false;
    const pushItem = (endPos) => {
      let ia = tokS;
      let ib = endPos;
      while (ia < ib && /\s/.test(src[ia])) ia++;
      while (ib > ia && /\s/.test(src[ib - 1])) ib--;
      if (ib > ia) {
        items.push({ start: ia, end: ib, raw: src.slice(ia, ib) });
      }
      tokS = endPos + 1;
    };
    for (let k = bodyStart; k < bodyEnd; k++) {
      const ch = src[k];
      if (ch === '\\' && k + 1 < bodyEnd) { k++; continue; }
      if (ch === '$') {
        const cd = src.indexOf('$', k + 1);
        if (cd > k && cd < bodyEnd) { k = cd; continue; }
      }
      if (!inInnerW && br === 0 && bk === 0 && pr === 0) {
        let iProbe = tokS;
        while (iProbe < k && /\s/.test(src[iProbe])) iProbe++;
        if (k === iProbe) {
          const iwm = src.slice(k, bodyEnd).match(/^-?\d+(?:\.\d+)?::/);
          if (iwm) { inInnerW = true; k += iwm[0].length - 1; continue; }
        }
      }
      if (inInnerW && ch === ':' && src[k + 1] === ':') { inInnerW = false; k++; continue; }
      if (ch === '{') { br++; continue; }
      if (ch === '}' && br > 0) { br--; continue; }
      if (ch === '[') { bk++; continue; }
      if (ch === ']' && bk > 0) { bk--; continue; }
      if (ch === '(') { pr++; continue; }
      if (ch === ')' && pr > 0) { pr--; continue; }
      if (!inInnerW && br === 0 && bk === 0 && pr === 0 && (ch === ',' || ch === '，' || ch === '\n')) {
        pushItem(k);
      }
    }
    pushItem(bodyEnd);

    return {
      groupStart,
      groupEnd,
      bodyStart,
      bodyEnd,
      groupWeight,
      explicitWeight,
      braceLayers,
      bracketLayers,
      items,
    };
  }

  // 双向镜像同步写入原生 textarea（兼容 setRangeText、原生 value descriptor 与智绘姬镜像高亮滚动层）
  function chatu8SyncWriteTextarea(inputEl, nextValue, editRange = null) {
    if (!inputEl) return '';
    const prevScroll = Number(inputEl.scrollTop) || 0;
    const strVal = String(nextValue ?? '');
    let usedRange = false;
    if (
      editRange
      && Number.isInteger(editRange.start)
      && Number.isInteger(editRange.end)
      && typeof editRange.text === 'string'
      && typeof inputEl.setRangeText === 'function'
    ) {
      try {
        inputEl.setRangeText(editRange.text, editRange.start, editRange.end, 'end');
        if (String(inputEl.value || '') === strVal) {
          usedRange = true;
        }
      } catch {}
    }
    if (!usedRange) {
      try {
        const proto = (topWin && topWin.HTMLTextAreaElement && topWin.HTMLTextAreaElement.prototype)
          || (typeof HTMLTextAreaElement !== 'undefined' && HTMLTextAreaElement.prototype)
          || null;
        const desc = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
        if (desc && typeof desc.set === 'function') {
          desc.set.call(inputEl, strVal);
        } else {
          inputEl.value = strVal;
        }
      } catch {
        inputEl.value = strVal;
      }
    }
    if (editRange && Number.isInteger(editRange.caret)) {
      try { inputEl.setSelectionRange(editRange.caret, editRange.caret); } catch {}
    }
    try {
      if (typeof prevScroll === 'number') inputEl.scrollTop = prevScroll;
    } catch {}
    try {
      const EvCtor = (topWin && topWin.Event) || (typeof Event === 'function' ? Event : null);
      if (EvCtor && typeof inputEl.dispatchEvent === 'function') {
        inputEl.dispatchEvent(new EvCtor('input', { bubbles: true }));
        inputEl.dispatchEvent(new EvCtor('scroll', { bubbles: false }));
      }
    } catch {}
    return String(inputEl.value || '');
  }

  // 三级混合解析管线：结构分段 + 受保护区间锁定（Text: 台词 / $变量$ / centers / 分辨率）+ Tag/自然语言判别与跨逗号长句缝合
  function chatu8ParseHybridPrompt(rawText) {
    const text = String(rawText || '');
    if (!text.trim()) {
      return { sections: [], stats: { totalTags: 0, translatedTags: 0, atlasTags: 0, proseCount: 0, dialogueCount: 0 } };
    }

    // 1. 识别 NAI V5 / 智绘姬结构段头（含 Global Negative: 独立分段）
    const headerRe = /(?:^|[\r\n;]\s*)(Scene\s+Composition|Character\s+(\d+)\s+Prompt|Character\s+(\d+)\s+UC|Negative\s+Prompt|Global\s+Negative(?:\s+Prompt)?)\s*:/gi;
    const headers = [];
    let hm;
    while ((hm = headerRe.exec(text)) !== null) {
      const fullMatch = hm[0];
      const leadLen = fullMatch.length - fullMatch.replace(/^[\r\n;\s]+/, '').length;
      const hStart = hm.index + leadLen;
      const hEnd = hm.index + fullMatch.length;
      const rawTitle = hm[1].trim();
      let kind = 'scene';
      let id = 'scene';
      let label = '🖼️ 主画面';
      let charNum = 0;
      if (/^Character\s+(\d+)\s+Prompt$/i.test(rawTitle)) {
        charNum = Number(hm[2] || 1);
        kind = 'char';
        id = `char_${charNum}`;
        label = `👤 角色 ${charNum}`;
      } else if (/^Character\s+(\d+)\s+UC$/i.test(rawTitle)) {
        charNum = Number(hm[3] || 1);
        kind = 'uc';
        id = `uc_${charNum}`;
        label = `🚫 角色 ${charNum} 负面`;
      } else if (/^Global\s+Negative(?:\s+Prompt)?$/i.test(rawTitle)) {
        kind = 'uc';
        id = 'global_neg';
        label = '🚫 全局负面';
      } else if (/^Negative\s+Prompt$/i.test(rawTitle)) {
        kind = 'uc';
        id = 'neg';
        label = '🚫 负面提示词';
      }
      headers.push({ id, kind, charNum, label, headerStart: hStart, headerEnd: hEnd });
    }

    const rawSections = [];
    if (!headers.length) {
      rawSections.push({
        id: 'scene',
        kind: 'scene',
        charNum: 0,
        label: '🖼️ 主画面',
        headerStart: 0,
        headerEnd: 0,
        bodyStart: 0,
        bodyEnd: text.length,
      });
    } else {
      if (headers[0].headerStart > 0 && text.slice(0, headers[0].headerStart).trim()) {
        rawSections.push({
          id: 'prefix',
          kind: 'scene',
          charNum: 0,
          label: '🖼️ 前置画面',
          headerStart: 0,
          headerEnd: 0,
          bodyStart: 0,
          bodyEnd: headers[0].headerStart,
        });
      }
      for (let i = 0; i < headers.length; i++) {
        const cur = headers[i];
        const nextStart = i + 1 < headers.length ? headers[i + 1].headerStart : text.length;
        rawSections.push({
          ...cur,
          bodyStart: cur.headerEnd,
          bodyEnd: nextStart,
        });
      }
    }

    const stats = { totalTags: 0, translatedTags: 0, atlasTags: 0, proseCount: 0, dialogueCount: 0 };
    const sections = [];

    for (const sec of rawSections) {
      let effStart = sec.bodyStart;
      let effEnd = sec.bodyEnd;
      while (effStart < effEnd && /\s/.test(text[effStart])) effStart++;
      while (effEnd > effStart && /[\s;]/.test(text[effEnd - 1])) effEnd--;

      let centers = '';
      let resolution = '';
      const tailSlice = text.slice(effStart, effEnd);
      const cm = tailSlice.match(/\|\s*centers\s*:\s*\[([^\]]*)\](?:\s*[,;]?\s*(\d{3,4}\s*[x×]\s*\d{3,4}))?\s*$/i);
      if (cm) {
        centers = cm[1].trim();
        if (cm[2]) resolution = cm[2].trim();
        effEnd = effStart + cm.index;
        while (effEnd > effStart && /\s/.test(text[effEnd - 1])) effEnd--;
        // 仅在非 Text: 台词末尾剥离多余尾部逗号/分号，避免吞掉台词标点
        const preBeforeCenters = text.slice(effStart, effEnd);
        if (!/\bText\s*:[\s\S]*$/i.test(preBeforeCenters)) {
          while (effEnd > effStart && /[\s,;]/.test(text[effEnd - 1])) effEnd--;
        }
      }

      // 在当前段内做线性保护扫描：先切出 $var$、Text:... 台词块，再对普通片段做逗号/句号安全拆分
      const rawAtoms = []; // { type: 'var'|'dialogue'|'raw', start, end, sepAfter }

      const pushRawSubchunks = (segStart, segEnd) => {
        let i = segStart;
        let tokStart = segStart;
        let braceDepth = 0;
        let bracketDepth = 0;
        let inWeightBlock = false;

        const flushSpan = (endIdx, sepChar) => {
          let a = tokStart;
          let b = endIdx;
          while (a < b && /\s/.test(text[a])) a++;
          while (b > a && /\s/.test(text[b - 1])) b--;
          if (b > a) {
            // 进一步按合法句号边界切分（处理 manga. Read... 与 wall lamps.comic；绝不在权重块/花括号内切分）
            let pStart = a;
            let sBr = 0, sBk = 0, sInW = false;
            for (let k = a; k < b; k++) {
              const kc = text[k];
              if (!sInW && sBr === 0 && sBk === 0 && k === pStart && /^-?\d+(?:\.\d+)?::/.test(text.slice(k, b))) {
                sInW = true;
              } else if (sInW && kc === ':' && text[k + 1] === ':') {
                sInW = false; k++; continue;
              } else if (kc === '{') { sBr++; continue; }
              else if (kc === '}' && sBr > 0) { sBr--; continue; }
              else if (kc === '[') { sBk++; continue; }
              else if (kc === ']' && sBk > 0) { sBk--; continue; }
              if (!sInW && sBr === 0 && sBk === 0 && chatu8BiIsSentenceDot(text, k)) {
                const subA = pStart;
                let subB = k + 1;
                while (subB > subA && /\s/.test(text[subB - 1])) subB--;
                if (subB > subA) {
                  rawAtoms.push({ type: 'raw', start: subA, end: subB, sepAfter: '.' });
                }
                pStart = k + 1;
                while (pStart < b && /\s/.test(text[pStart])) pStart++;
              }
            }
            if (pStart < b) {
              rawAtoms.push({ type: 'raw', start: pStart, end: b, sepAfter: sepChar });
            }
          }
          tokStart = endIdx + (sepChar ? 1 : 0);
        };

        while (i < segEnd) {
          const ch = text[i];
          if (!inWeightBlock && braceDepth === 0 && bracketDepth === 0) {
            let leadProbe = tokStart;
            while (leadProbe < i && /\s/.test(text[leadProbe])) leadProbe++;
            if (i === leadProbe) {
              const wm = text.slice(i, segEnd).match(/^-?\d+(?:\.\d+)?::/);
              if (wm) {
                inWeightBlock = true;
                i += wm[0].length;
                continue;
              }
            }
          }
          if (inWeightBlock && ch === ':' && text[i + 1] === ':') {
            inWeightBlock = false;
            i += 2;
            continue;
          }
          if (ch === '{') { braceDepth++; i++; continue; }
          if (ch === '}' && braceDepth > 0) { braceDepth--; i++; continue; }
          if (ch === '[') { bracketDepth++; i++; continue; }
          if (ch === ']' && bracketDepth > 0) { bracketDepth--; i++; continue; }
          if (!inWeightBlock && braceDepth === 0 && bracketDepth === 0 && (ch === ',' || ch === '，' || ch === '\n')) {
            flushSpan(i, ch);
            i++;
            continue;
          }
          i++;
        }
        flushSpan(segEnd, '');
      };

      let cursor = effStart;
      let plainStart = effStart;
      while (cursor < effEnd) {
        // 1) 智绘姬 $var$ 保护
        if (text[cursor] === '$') {
          const closeDollar = text.indexOf('$', cursor + 1);
          if (closeDollar > cursor && closeDollar < effEnd && !text.slice(cursor, closeDollar).includes('\n')) {
            if (cursor > plainStart) pushRawSubchunks(plainStart, cursor);
            rawAtoms.push({ type: 'var', start: cursor, end: closeDollar + 1, sepAfter: '' });
            cursor = closeDollar + 1;
            while (cursor < effEnd && /[\s,，]/.test(text[cursor])) cursor++;
            plainStart = cursor;
            continue;
          }
        }
        // 2) Text: 台词保护（兼容 speech bubbleText: ... 粘连）
        if (
          text[cursor] === 'T'
          && text.slice(cursor, cursor + 5) === 'Text:'
          && (cursor === effStart || /[\s,;a-zA-Z]/.test(text[cursor - 1] || ''))
        ) {
          if (cursor > plainStart) pushRawSubchunks(plainStart, cursor);
          const rest = text.slice(cursor, effEnd);
          // 扫描到 | centers: 坐标、分辨率标记或换行段头或末尾，绝不吞掉坐标
          const stopMatch = rest.match(/(?:\|\s*centers\s*:\s*\[[^\]]*\]|,\s*\d{3,4}\s*[x×]\s*\d{3,4}\b|\r?\n\s*(?:Character\s+\d+|Scene\s+Composition|Negative\s+Prompt|Global\s+Negative))/i);
          let dEnd = stopMatch ? cursor + stopMatch.index : effEnd;
          while (dEnd > cursor && /[\s,;]/.test(text[dEnd - 1])) dEnd--;
          rawAtoms.push({ type: 'dialogue', start: cursor, end: dEnd, sepAfter: '' });
          cursor = dEnd;
          while (cursor < effEnd && /[\s,，]/.test(text[cursor])) cursor++;
          plainStart = cursor;
          continue;
        }
        cursor++;
      }
      if (effEnd > plainStart) pushRawSubchunks(plainStart, effEnd);

      // 二级判别 + 跨逗号自然语言长句缝合
      const nodes = [];
      for (let idx = 0; idx < rawAtoms.length; idx++) {
        const atom = rawAtoms[idx];
        const rawStr = text.slice(atom.start, atom.end);
        if (!rawStr.trim()) continue;

        if (atom.type === 'var') {
          nodes.push({ type: 'var', raw: rawStr, rawStart: atom.start, rawEnd: atom.end });
          continue;
        }
        if (atom.type === 'dialogue') {
          const content = rawStr.replace(/^Text\s*:\s*/i, '').trim();
          nodes.push({ type: 'dialogue', raw: rawStr, content, rawStart: atom.start, rawEnd: atom.end });
          stats.dialogueCount++;
          continue;
        }

        // 分辨率标记（如 832x1216）
        if (/^\d{3,4}\s*[x×]\s*\d{3,4}$/i.test(rawStr.trim())) {
          if (!resolution) resolution = rawStr.trim();
          nodes.push({ type: 'meta', raw: rawStr.trim(), rawStart: atom.start, rawEnd: atom.end });
          continue;
        }

        // BI-6.1: 多词共享权重组拆解（{{1.2::tagA, tagB, tagC::}} / 1.2::tagA, tagB:: / {{tagA, tagB}}）
        const wg = chatu8UnwrapWeightGroupSpan(text, atom.start, atom.end);
        if (wg && wg.items.length >= 2) {
          for (const child of wg.items) {
            const lk = chatu8BiLookup(child.raw);
            let childW = wg.groupWeight;
            if (Math.abs((Number(lk.weight) || 1) - 1) > 0.01) {
              childW = Number(lk.weight);
            } else {
              const subWg = chatu8UnwrapWeightGroupSpan(text, child.start, child.end);
              if (subWg) {
                childW = subWg.explicitWeight !== null
                  ? subWg.groupWeight
                  : Math.round(wg.groupWeight * subWg.groupWeight * 100) / 100;
              }
            }
            nodes.push({
              type: 'tag',
              raw: child.raw,
              rawStart: child.start,
              rawEnd: child.end,
              inner: lk.inner || child.raw,
              weight: childW,
              zh: lk.zh || '',
              isAi: Boolean(lk.isAi),
              isCodex: Boolean(lk.isCodex),
              isAtlas: Boolean(lk.isAtlas),
              inWeightGroup: true,
              groupWeight: wg.groupWeight,
              groupStart: wg.groupStart,
              groupEnd: wg.groupEnd,
            });
            stats.totalTags++;
            if (lk.zh) stats.translatedTags++;
            if (lk.isAtlas) stats.atlasTags++;
          }
          continue;
        }

        const cls = chatu8BiClassifyPiece(rawStr);
        if (cls.kind === 'empty') continue;

        // 跨逗号长句缝合：当前为未以句末标点结尾的自然语言，且后面紧邻的也是自然语言/英文从句
        if (cls.kind === 'prose') {
          let mergedEnd = atom.end;
          let endsSent = cls.endsSentence;
          while (!endsSent && idx + 1 < rawAtoms.length && rawAtoms[idx + 1].type === 'raw') {
            const nextAtom = rawAtoms[idx + 1];
            const between = text.slice(mergedEnd, nextAtom.start);
            if (!/^[\s,，]+$/.test(between)) break;
            const nextRaw = text.slice(nextAtom.start, nextAtom.end);
            const nextCls = chatu8BiClassifyPiece(nextRaw);
            const startsConnector = /^(?:then|with|and|or|but|while|where|when|which|that|overlapping|covered|wearing|holding|showing|casting|illuminated|surrounded)\b/i.test(nextRaw.trim());
            const nextIsUnmatchedShort = nextCls.kind === 'tag' && !(nextCls.lookup && nextCls.lookup.zh) && nextRaw.trim().split(/\s+/).length >= 3;
            if (nextCls.kind === 'prose' || startsConnector || nextIsUnmatchedShort) {
              mergedEnd = nextAtom.end;
              endsSent = nextCls.endsSentence;
              idx++;
            } else {
              break;
            }
          }
          const finalProse = text.slice(atom.start, mergedEnd).trim();
          const keywords = chatu8ExtractProseKeywords(finalProse, 10);
          nodes.push({
            type: 'prose',
            raw: finalProse,
            rawStart: atom.start,
            rawEnd: mergedEnd,
            keywords,
          });
          stats.proseCount++;
          continue;
        }

        // 常规 Tag 节点（如结尾沾着句号 manga.，剥离句号给展示，同时保留精确 span）
        const cleanRaw = cls.endsSentence ? rawStr.slice(0, -1).trim() : rawStr;
        const cleanEnd = cls.endsSentence ? atom.end - 1 : atom.end;
        const lk = cls.lookup || chatu8BiLookup(cleanRaw);
        const effTagWeight = Math.abs((Number(lk.weight) || 1) - 1) > 0.01
          ? Number(lk.weight)
          : (wg ? wg.groupWeight : 1);
        nodes.push({
          type: 'tag',
          raw: cleanRaw,
          rawStart: atom.start,
          rawEnd: cleanEnd,
          inner: lk.inner || cleanRaw,
          weight: effTagWeight,
          zh: lk.zh || '',
          isAi: Boolean(lk.isAi),
          isCodex: Boolean(lk.isCodex),
          isAtlas: Boolean(lk.isAtlas),
        });
        stats.totalTags++;
        if (lk.zh) stats.translatedTags++;
        if (lk.isAtlas) stats.atlasTags++;
      }

      const firstDialogue = nodes.find((n) => n.type === 'dialogue');
      let safeEnd = effEnd;
      if (firstDialogue && Number.isInteger(firstDialogue.rawStart) && firstDialogue.rawStart >= effStart) {
        safeEnd = firstDialogue.rawStart;
        while (safeEnd > effStart && /[\s,，]/.test(text[safeEnd - 1])) safeEnd--;
      }
      const protectedRanges = nodes
        .filter((n) => n.type === 'var' || n.type === 'dialogue' || n.type === 'prose')
        .map((n) => ({ type: n.type, start: n.rawStart, end: n.rawEnd }));

      sections.push({
        id: sec.id,
        kind: sec.kind,
        charNum: sec.charNum,
        label: sec.label,
        bodyStart: effStart,
        bodyEnd: effEnd,
        safeEnd,
        protectedRanges,
        centers,
        resolution,
        nodes,
        tagCount: nodes.filter((n) => n.type === 'tag').length,
      });
    }

    return { sections, stats };
  }

  // 精准字符区间反删：支持多词权重组局部单删（保留外壳闭合）及组内末词删空时整块连壳拔除
  function chatu8DeleteSpanFromPrompt(rawText, rawStart, rawEnd, expectedRaw) {
    const text = String(rawText || '');
    if (!Number.isInteger(rawStart) || !Number.isInteger(rawEnd) || rawStart < 0 || rawEnd <= rawStart || rawEnd > text.length) {
      return { ok: false, text };
    }
    if (typeof expectedRaw === 'string' && text.slice(rawStart, rawEnd) !== expectedRaw) {
      return { ok: false, text };
    }
    let cutStart = rawStart;
    let cutEnd = rawEnd;

    // BI-6.1: 若待删区间已是外层权重壳（w::...:: / {...} / [...]）内唯一剩余词，自动向外扩张将空权重壳整块移除
    let wsL = cutStart;
    let wsR = cutEnd;
    let expandedShell = false;
    while (true) {
      let sL = wsL;
      let sR = wsR;
      while (sL > 0 && /[ \t]/.test(text[sL - 1])) sL--;
      while (sR < text.length && /[ \t]/.test(text[sR])) sR++;
      const leftHead = text.slice(0, sL);
      const rightTail = text.slice(sR);
      const wmLeft = leftHead.match(/(-?\d+(?:\.\d+)?)::$/);
      if (wmLeft && rightTail.startsWith('::')) {
        wsL = sL - wmLeft[0].length;
        wsR = sR + 2;
        expandedShell = true;
        continue;
      }
      if (sL > 0 && sR < text.length && ((text[sL - 1] === '{' && text[sR] === '}') || (text[sL - 1] === '[' && text[sR] === ']'))) {
        wsL = sL - 1;
        wsR = sR + 1;
        expandedShell = true;
        continue;
      }
      break;
    }
    if (expandedShell) {
      cutStart = wsL;
      cutEnd = wsR;
    }

    const right = text.slice(cutEnd);
    const left = text.slice(0, cutStart);

    // 优先吞掉右侧紧邻的逗号与空白（如 "2girls, manga" 或 "{{1.2::tagA, tagB, tagC::}}" 删 tagB → "{{1.2::tagA, tagC::}}"）
    const rightComma = right.match(/^[ \t]*[,，][ \t]*/);
    if (rightComma) {
      cutEnd += rightComma[0].length;
    } else if (/^[ \t]*\.[ \t]*/.test(right) && !/^[ \t]*\.\./.test(right)) {
      const rightDot = right.match(/^[ \t]*\.[ \t]*/);
      if (rightDot) cutEnd += rightDot[0].length;
    } else {
      // 右侧是段尾 / :: / }} / 坐标 / 分号：向左吸收紧邻的逗号与空白（绝不吞冒号段头或 ::）
      const leftComma = left.match(/[ \t]*[,，][ \t]*$/);
      if (leftComma) {
        cutStart -= leftComma[0].length;
      }
    }

    const before = text.slice(0, cutStart);
    const after = text.slice(cutEnd);
    let next = before + after;
    // 温和清理单冒号段头后多余逗号（使用负向环视严禁破坏 1.2::...:: 双冒号权重块）
    next = next.replace(/(?<!:)\:\s*[,，]\s*(?!:)/g, ': ');
    return { ok: true, text: next };
  }

  // ==================== 零破坏双端自适应 UI 与生命周期管理 ====================
  let chatu8BiObserver = null;
  const chatu8BiSessions = new WeakMap();

  function chatu8BiLoadAutoOpen() {
    try {
      return topWin.localStorage.getItem(CHATU8_BI_AUTO_KEY) === '1';
    } catch {
      return false;
    }
  }
  function chatu8BiSaveAutoOpen(val) {
    try {
      topWin.localStorage.setItem(CHATU8_BI_AUTO_KEY, val ? '1' : '0');
    } catch {}
  }

  function ensureChatu8BilingualStyles() {
    if (topDoc.getElementById(CHATU8_BI_STYLE_ID)) return;
    const st = topDoc.createElement('style');
    st.id = CHATU8_BI_STYLE_ID;
    st.textContent = `
      /* 仅给智绘姬原弹窗顶栏增 1 颗极轻巧胶囊，绝不破坏高度/滚动/按钮 */
      .fg-c8bi-trigger {
        display: inline-flex !important;
        align-items: center !important;
        gap: 4px !important;
        height: 28px !important;
        padding: 0 10px !important;
        border-radius: 999px !important;
        border: 1px solid rgba(244, 114, 182, 0.55) !important;
        background: rgba(244, 114, 182, 0.14) !important;
        color: var(--st-chatu8-text-primary, #f4f4f5) !important;
        font-size: 12px !important;
        font-weight: 700 !important;
        line-height: 1 !important;
        cursor: pointer !important;
        white-space: nowrap !important;
        flex-shrink: 0 !important;
        transition: background .15s, border-color .15s, transform .1s !important;
      }
      .fg-c8bi-trigger:hover {
        background: rgba(244, 114, 182, 0.24) !important;
        border-color: #f472b6 !important;
      }
      .fg-c8bi-trigger.is-open {
        background: linear-gradient(135deg, #ec4899, #f472b6) !important;
        border-color: transparent !important;
        color: #ffffff !important;
      }
      .fg-c8bi-trigger .fg-c8bi-t-short { display: none; }
      @media (max-width: 440px) {
        .fg-c8bi-trigger { padding: 0 8px !important; font-size: 11.5px !important; }
        .fg-c8bi-trigger .fg-c8bi-t-full { display: none; }
        .fg-c8bi-trigger .fg-c8bi-t-short { display: inline; }
      }

      /* PC 宽屏并排时仅平移原弹窗，0 改动其宽高和内部布局 */
      .st-chatu8-edit-dialog.fg-c8bi-pc-shift {
        transform: translateX(-212px) !important;
        transition: transform .18s ease !important;
      }

      /* 双语对比独立面板（继承智绘姬双主题变量 + 樱粉柔和点缀） */
      .fg-c8bi-mobile-mask {
        position: fixed;
        inset: 0;
        z-index: 2147483640;
        background: rgba(15, 18, 28, 0.48);
        backdrop-filter: blur(3px);
        display: flex;
        align-items: flex-end;
        justify-content: center;
      }
      #fg_chatu8_bi_host,
      .fg-c8bi-panel {
        --bi-bg: var(--st-chatu8-bg-primary, var(--fg-card, #1e1e26));
        --bi-soft: var(--st-chatu8-bg-secondary, var(--fg-card-soft, #272733));
        --bi-input: var(--st-chatu8-input-bg, var(--fg-input, #2e2e3d));
        --bi-border: var(--st-chatu8-border-color, var(--fg-border, rgba(255,255,255,.12)));
        --bi-text: var(--st-chatu8-text-primary, var(--fg-text, #f4f4f5));
        --bi-muted: var(--st-chatu8-text-secondary, var(--fg-muted, #71717a));
        --bi-pink: #f472b6;
        --bi-pink-strong: #db2777;
        --bi-pink-soft: rgba(244, 114, 182, 0.13);
        --bi-pink-bd: rgba(244, 114, 182, 0.48);
        --bi-bd: var(--bi-border);
        --bi-card: var(--bi-input);
        --bi-accent-bg: var(--bi-pink-soft);
        --bi-accent-tx: var(--bi-pink-strong);
      }
      #fg_chatu8_bi_host.is-dark,
      .fg-c8bi-panel.is-dark {
        --bi-bd: var(--bi-border);
        --bi-card: var(--bi-input);
        --bi-accent-bg: rgba(244, 114, 182, 0.18);
        --bi-accent-tx: #f9a8d4;
      }
      .fg-c8bi-panel {
        display: flex;
        flex-direction: column;
        background: var(--bi-bg);
        color: var(--bi-text);
        border: 1px solid var(--bi-border);
        box-shadow: 0 18px 48px rgba(0, 0, 0, 0.42);
        font-family: var(--st-chatu8-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif);
        font-size: 12.5px;
        text-shadow: none;
        letter-spacing: normal;
        word-spacing: normal;
        box-sizing: border-box;
        overflow: hidden;
      }
      .fg-c8bi-panel * { box-sizing: border-box; }
      .fg-c8bi-panel.is-pc-dock {
        position: fixed;
        z-index: 2147483640;
        width: 412px;
        border-radius: 14px;
      }
      .fg-c8bi-panel.is-mobile-sheet {
        width: 100%;
        max-width: 640px;
        height: 86dvh;
        max-height: 86dvh;
        border-radius: 18px 18px 0 0;
        border-left: none;
        border-right: none;
        border-bottom: none;
        border-top: 2px solid var(--bi-pink);
        padding-bottom: env(safe-area-inset-bottom, 0px);
      }
      .fg-c8bi-handle {
        width: 36px;
        height: 4px;
        border-radius: 999px;
        background: var(--bi-border);
        margin: 8px auto 2px;
        flex-shrink: 0;
      }
      .fg-c8bi-panel.is-pc-dock .fg-c8bi-handle { display: none; }

      .fg-c8bi-hd {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 10px 12px 8px;
        border-bottom: 1px solid var(--bi-border);
        flex-shrink: 0;
      }
      .fg-c8bi-hd-title {
        font-size: 13.5px;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
      }
      .fg-c8bi-seg {
        display: inline-flex;
        padding: 2px;
        border-radius: 999px;
        background: var(--bi-soft);
        border: 1px solid var(--bi-border);
        gap: 2px;
      }
      .fg-c8bi-seg-btn {
        border: none;
        background: transparent;
        color: var(--bi-muted);
        font-size: 11px;
        font-weight: 700;
        padding: 4px 9px;
        border-radius: 999px;
        cursor: pointer;
        white-space: nowrap;
      }
      .fg-c8bi-seg-btn.active {
        background: linear-gradient(135deg, #ec4899, #f472b6);
        color: #ffffff;
      }
      .fg-c8bi-close {
        width: 26px;
        height: 26px;
        border-radius: 999px;
        border: 1px solid var(--bi-border);
        background: var(--bi-soft);
        color: var(--bi-text);
        font-size: 13px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      /* 单行横滑分段导航条 */
      .fg-c8bi-nav {
        display: flex;
        flex-wrap: nowrap;
        overflow-x: auto;
        scrollbar-width: none;
        gap: 5px;
        padding: 6px 12px;
        border-bottom: 1px solid var(--bi-border);
        background: var(--bi-soft);
        flex-shrink: 0;
        -webkit-overflow-scrolling: touch;
      }
      .fg-c8bi-nav::-webkit-scrollbar { display: none; }
      .fg-c8bi-nav-pill {
        flex: 0 0 auto;
        padding: 3px 9px;
        border-radius: 999px;
        border: 1px solid var(--bi-border);
        background: var(--bi-bg);
        color: var(--bi-text);
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .fg-c8bi-nav-pill:hover {
        border-color: var(--bi-pink-bd);
        background: var(--bi-pink-soft);
      }

      .fg-c8bi-body {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      .fg-c8bi-sec {
        border: 1px solid var(--bi-border);
        border-radius: 12px;
        background: var(--bi-soft);
        padding: 9px 10px;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .fg-c8bi-sec-hd {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: wrap;
        font-size: 12px;
        font-weight: 800;
      }
      .fg-c8bi-sec-meta {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 10.5px;
        font-weight: 600;
        color: var(--bi-muted);
      }
      .fg-c8bi-meta-chip {
        padding: 1px 6px;
        border-radius: 999px;
        background: var(--bi-bg);
        border: 1px solid var(--bi-border);
        color: var(--bi-muted);
        font-size: 10px;
      }

      /* 视图 1：双层圆润双语胶囊 */
      .fg-c8bi-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .fg-c8bi-pill {
        position: relative;
        display: inline-flex;
        flex-direction: column;
        gap: 1px;
        padding: 4px 8px;
        border-radius: 9px;
        border: 1px solid var(--bi-border);
        background: var(--bi-bg);
        color: var(--bi-text);
        cursor: pointer;
        max-width: 100%;
        text-align: left;
        transition: border-color .14s, background .14s, transform .08s;
      }
      .fg-c8bi-pill:hover {
        border-color: var(--bi-pink-bd);
        background: var(--bi-pink-soft);
      }
      .fg-c8bi-pill:active { transform: scale(0.98); }
      .fg-c8bi-pill.is-atlas {
        border-color: var(--bi-pink-bd);
        background: var(--bi-pink-soft);
      }
      .fg-c8bi-pill.is-miss {
        border-style: dashed;
        opacity: 0.85;
      }
      .fg-c8bi-pill-zh {
        font-size: 12px;
        font-weight: 700;
        line-height: 1.25;
        color: var(--bi-text);
        user-select: none;
        -webkit-user-select: none;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        word-break: break-word;
      }
      .fg-c8bi-pill-en {
        font-size: 10.5px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        color: var(--bi-muted);
        line-height: 1.2;
        word-break: break-word;
      }
      .fg-c8bi-w {
        font-size: 9.5px;
        font-weight: 800;
        padding: 0 4px;
        border-radius: 5px;
        background: rgba(245, 158, 11, 0.18);
        color: #f59e0b;
      }
      .fg-c8bi-w.is-down {
        background: rgba(56, 189, 248, 0.18);
        color: #38bdf8;
      }
      .fg-c8bi-codex-dot {
        display: inline-block;
        width: 5px;
        height: 5px;
        border-radius: 99px;
        background: var(--bi-pink);
        flex-shrink: 0;
      }

      /* 自然语言长句对照卡 + L1 离线核心词微注释 */
      .fg-c8bi-prose {
        border-radius: 10px;
        border: 1px solid var(--bi-border);
        border-left: 3px solid var(--bi-pink);
        background: var(--bi-bg);
        padding: 8px 10px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .fg-c8bi-prose-hd {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        font-size: 10.5px;
        font-weight: 700;
        color: var(--bi-muted);
        user-select: none;
      }
      .fg-c8bi-prose-en {
        font-size: 12px;
        line-height: 1.5;
        color: var(--bi-text);
        word-break: break-word;
        cursor: pointer;
      }
      .fg-c8bi-prose-kw {
        padding-top: 5px;
        border-top: 1px dashed var(--bi-border);
        display: flex;
        flex-wrap: wrap;
        gap: 4px 6px;
        font-size: 11px;
        line-height: 1.4;
        color: var(--bi-muted);
        user-select: none;
      }
      .fg-c8bi-kw-chip {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 1px 6px;
        border-radius: 6px;
        background: var(--bi-pink-soft);
        color: var(--bi-text);
        font-size: 10.5px;
      }
      .fg-c8bi-kw-chip em {
        font-style: normal;
        font-size: 10px;
        opacity: 0.72;
      }

      /* 受保护台词卡 */
      .fg-c8bi-dialogue {
        border-radius: 10px;
        border: 1px dashed var(--bi-pink-bd);
        background: var(--bi-pink-soft);
        padding: 7px 9px;
        font-size: 12px;
        line-height: 1.45;
        word-break: break-word;
      }

      /* 视图 2：精修删词列表 */
      .fg-c8bi-filter-bar {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 8px 12px 6px;
        border-bottom: 1px solid var(--bi-border);
        flex-shrink: 0;
      }
      .fg-c8bi-filter-inp {
        width: 100%;
        padding: 6px 10px;
        border-radius: 9px;
        border: 1px solid var(--bi-border);
        background: var(--bi-input);
        color: var(--bi-text);
        font-size: 12px;
        outline: none;
      }
      .fg-c8bi-filter-inp:focus { border-color: var(--bi-pink); }
      .fg-c8bi-filter-chips {
        display: flex;
        gap: 5px;
        flex-wrap: wrap;
      }
      .fg-c8bi-fchip {
        padding: 3px 9px;
        border-radius: 999px;
        border: 1px solid var(--bi-border);
        background: var(--bi-soft);
        color: var(--bi-muted);
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }
      .fg-c8bi-fchip.active {
        background: var(--bi-pink-soft);
        border-color: var(--bi-pink);
        color: var(--bi-text);
      }
      .fg-c8bi-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 6px 8px;
        border-radius: 9px;
        background: var(--bi-bg);
        border: 1px solid var(--bi-border);
      }
      .fg-c8bi-row-main {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
      .fg-c8bi-row-ops {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .fg-c8bi-op-btn {
        padding: 3px 7px;
        border-radius: 7px;
        border: 1px solid var(--bi-border);
        background: var(--bi-soft);
        color: var(--bi-text);
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }
      .fg-c8bi-op-btn.del {
        color: #e11d48;
        border-color: rgba(225, 29, 72, 0.38);
      }
      .fg-c8bi-op-btn.del:hover {
        background: rgba(225, 29, 72, 0.14);
      }
      .fg-c8bi-fold-btn {
        width: 100%;
        padding: 6px 10px;
        border-radius: 8px;
        border: 1px dashed var(--bi-pink-bd);
        background: var(--bi-pink-soft);
        color: var(--bi-pink-strong);
        font-size: 11.5px;
        font-weight: 700;
        cursor: pointer;
      }

      /* 底栏 */
      .fg-c8bi-ft {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 12px;
        border-top: 1px solid var(--bi-border);
        background: var(--bi-soft);
        font-size: 11px;
        color: var(--bi-muted);
        flex-shrink: 0;
        flex-wrap: wrap;
      }
      .fg-c8bi-ft label {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        cursor: pointer;
        color: var(--bi-text);
        font-weight: 600;
      }
      .fg-c8bi-ft input[type="checkbox"] {
        accent-color: #ec4899;
        width: 14px;
        height: 14px;
        margin: 0;
      }
      /* v5.9.0 零长度任意位置插词与撤销工具栏 */
      .fg-c8bi-ins-toggle {
        padding: 4px 9px;
        border-radius: 999px;
        border: 1px solid rgba(244, 114, 182, 0.45);
        background: rgba(244, 114, 182, 0.1);
        color: var(--bi-accent-tx);
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .fg-c8bi-ins-toggle.active {
        background: linear-gradient(135deg, #f472b6, #ec4899);
        color: #fff;
        border-color: transparent;
      }
      .fg-c8bi-undo-btn {
        padding: 4px 8px;
        border-radius: 999px;
        border: 1px solid var(--bi-bd);
        background: var(--bi-card);
        color: var(--bi-text);
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .fg-c8bi-pill.is-anchor {
        border-color: #ec4899 !important;
        box-shadow: 0 0 0 2px rgba(236, 72, 153, 0.28) !important;
        background: var(--bi-accent-bg) !important;
      }
      .fg-c8bi-ins-bar {
        padding: 8px 12px;
        border-bottom: 1px solid var(--bi-bd);
        background: var(--bi-soft);
        display: flex;
        flex-direction: column;
        gap: 6px;
        flex-shrink: 0;
      }
      .fg-c8bi-ins-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: wrap;
        font-size: 11px;
        color: var(--bi-text);
      }
      .fg-c8bi-ins-sides {
        display: inline-flex;
        gap: 4px;
        flex-wrap: wrap;
      }
      .fg-c8bi-ins-side {
        padding: 3px 8px;
        border-radius: 999px;
        border: 1px solid var(--bi-bd);
        background: var(--bi-card);
        color: var(--bi-muted);
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }
      .fg-c8bi-ins-side.active {
        background: var(--bi-accent-bg);
        border-color: rgba(236, 72, 153, 0.55);
        color: var(--bi-accent-tx);
      }
      .fg-c8bi-ins-inp-row {
        display: flex;
        gap: 6px;
        align-items: center;
      }
      .fg-c8bi-ins-inp {
        flex: 1;
        min-width: 0;
        padding: 6px 9px;
        border-radius: 9px;
        border: 1px solid var(--bi-bd);
        background: var(--bi-card);
        color: var(--bi-text);
        font-size: 12.5px;
        outline: none;
      }
      .fg-c8bi-ins-inp:focus { border-color: #ec4899; }
      .fg-c8bi-ins-res {
        display: flex;
        flex-direction: column;
        gap: 4px;
        max-height: 152px;
        overflow-y: auto;
      }
      .fg-c8bi-ins-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 5px 8px;
        border-radius: 8px;
        border: 1px solid var(--bi-bd);
        background: var(--bi-card);
        color: var(--bi-text);
        font-size: 11.5px;
        cursor: pointer;
        text-align: left;
      }
      .fg-c8bi-ins-item:hover {
        border-color: rgba(236, 72, 153, 0.55);
        background: var(--bi-accent-bg);
      }
    `;
    topDoc.head.appendChild(st);
  }

  function chatu8BiSearchInsertCandidates(query, limit = 10) {
    const q = String(query || '').trim();
    if (!q) return [];
    const seen = new Set();
    const out = [];
    const pushItem = (en, zh, badge = '') => {
      const cleanEn = String(en || '').trim();
      if (!cleanEn) return;
      const k = cleanEn.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ en: cleanEn, zh: String(zh || '').trim(), badge });
    };
    if (typeof moyutaiSearchAtlasCharsFast === 'function') {
      const chars = moyutaiSearchAtlasCharsFast(q, 3) || [];
      for (const c of chars) {
        if (c && c.ctag) pushItem(c.ctag, `${c.name || ''}${c.wk ? ` · ${c.wk}` : ''}`, '角色');
      }
    }
    if (typeof moyutaiSearchAutocomplete === 'function') {
      const hits = moyutaiSearchAutocomplete(q, limit) || [];
      for (const h of hits) {
        if (h && h.en) pushItem(h.en, h.zh || '', '词典');
      }
    }
    if (out.length < limit && typeof tagBankSearch === 'function') {
      const bHits = tagBankSearch(q, -1, limit - out.length) || [];
      for (const it of bHits) {
        if (Array.isArray(it) && it[0]) pushItem(it[0], it[1] || '', '精选');
      }
    }
    return out.slice(0, limit);
  }

  function attachChatu8BilingualSession(backdrop) {
    if (!backdrop || chatu8BiSessions.has(backdrop)) return;
    const dialog = backdrop.querySelector('.st-chatu8-edit-dialog');
    const header = backdrop.querySelector('.st-chatu8-dialog-header');
    let input = backdrop.querySelector('#st-chatu8-edit-input, textarea.st-chatu8-edit-input');
    if (!dialog || !header || !input) return;

    ensureChatu8BilingualStyles();

    const ac = new AbortController();
    const signal = ac.signal;
    const session = {
      isOpen: false,
      viewMode: 'read', // 'read' | 'list'
      listFilter: 'all', // 'all' | 'miss' | 'weighted' | 'atlas'
      listQuery: '',
      expandedSections: new Set(),
      lastRawText: null,
      lastAst: null,
      insertMode: false,
      insertQuery: '',
      insertSide: 'after', // 'before' | 'after' | 'sec_start' | 'sec_end'
      insertAnchor: null, // { secId, secLabel, rawStart, rawEnd, expectedRaw, labelZh }
      undoStack: [], // [{ before, after, label }] max 20
      loadingDict: false,
      debounceTimer: null,
      hostEl: null,
      triggerBtn: null,
      destroy: null,
    };

    const isVideoMode = () => {
      const vTab = header.querySelector('.video-tab');
      if (vTab && vTab.classList.contains('active')) return true;
      const ttl = header.querySelector('.st-chatu8-edit-title');
      return Boolean(ttl && /视频/.test(ttl.textContent || ''));
    };

    const triggerBtn = topDoc.createElement('button');
    triggerBtn.type = 'button';
    triggerBtn.className = 'fg-c8bi-trigger';
    triggerBtn.title = '同人图鉴离线词典双语对照（绝不修改原英文提示词）';
    triggerBtn.innerHTML = '<span class="fg-c8bi-t-full">🏷️ 双语对照</span><span class="fg-c8bi-t-short">🏷️ 双语</span>';
    const modeSwitch = header.querySelector('.st-chatu8-mode-switch');
    if (modeSwitch && modeSwitch.parentNode === header) {
      header.insertBefore(triggerBtn, modeSwitch.nextSibling);
    } else {
      header.appendChild(triggerBtn);
    }
    session.triggerBtn = triggerBtn;

    const getMountTarget = () => (typeof getMountRoot === 'function' ? getMountRoot() : topDoc.body);

    const removePanelDom = () => {
      if (session.hostEl) {
        try { session.hostEl.remove(); } catch {}
        session.hostEl = null;
      }
      dialog.classList.remove('fg-c8bi-pc-shift');
      triggerBtn.classList.remove('is-open');
    };

    const positionPcDock = (panelEl) => {
      if (!panelEl) return;
      const vw = topWin.innerWidth || window.innerWidth || 0;
      const wasShifted = dialog.classList.contains('fg-c8bi-pc-shift');
      const rect = dialog.getBoundingClientRect();
      const canSideDock = vw >= 980 && (rect.width + 430 <= vw - 24);
      if (canSideDock) {
        // 数学预计算平移后的右边界，彻底避开 180ms transition 未结束导致的坐标偏差
        const finalRight = rect.right - (wasShifted ? 0 : 212);
        if (!wasShifted) dialog.classList.add('fg-c8bi-pc-shift');
        const left = Math.min(vw - 424, Math.max(12, finalRight + 12));
        panelEl.style.transform = '';
        panelEl.style.width = '412px';
        panelEl.style.top = `${Math.max(12, rect.top)}px`;
        panelEl.style.left = `${left}px`;
        panelEl.style.height = `${Math.max(260, rect.height)}px`;
      } else {
        dialog.classList.remove('fg-c8bi-pc-shift');
        panelEl.style.top = '50%';
        panelEl.style.left = '50%';
        panelEl.style.transform = 'translate(-50%, -50%)';
        panelEl.style.height = 'min(82vh, 680px)';
        panelEl.style.width = 'min(92vw, 520px)';
      }
    };

    const locateSpanInTextarea = (start, end) => {
      try {
        input.focus();
        input.setSelectionRange(start, end);
        // 近似滚动到选中位置
        const ratio = input.value.length > 0 ? start / input.value.length : 0;
        input.scrollTop = Math.max(0, Math.round(input.scrollHeight * ratio - input.clientHeight * 0.35));
        if (typeof showToast === 'function') showToast('📍 已在原提示词框定位并选中该词条');
      } catch {}
    };

    const renderPanelContent = (forceReparse = false) => {
      if (!session.isOpen || !session.hostEl) return;
      const panel = session.hostEl.classList.contains('fg-c8bi-panel')
        ? session.hostEl
        : session.hostEl.querySelector('.fg-c8bi-panel');
      if (!panel) return;

      const raw = String(input.value || '');
      if (forceReparse || !session.lastAst || session.lastRawText !== raw) {
        session.lastRawText = raw;
        session.lastAst = chatu8ParseHybridPrompt(raw);
      }
      const ast = session.lastAst;
      // 校验当前插入锚点是否仍与最新原文同步；若原框发生前置编辑导致偏移平移，尝试在同分段内唯一重定位
      if (session.insertAnchor && session.insertAnchor.rawStart !== undefined && session.insertAnchor.rawEnd !== undefined) {
        const a = session.insertAnchor;
        if (raw.slice(a.rawStart, a.rawEnd) !== a.expectedRaw) {
          const sameSec = ast.sections.find((s) => s.id === a.secId);
          const candidates = sameSec
            ? sameSec.nodes.filter((n) => n.type === 'tag' && n.raw === a.expectedRaw)
            : [];
          if (candidates.length === 1) {
            session.insertAnchor = {
              ...a,
              rawStart: candidates[0].rawStart,
              rawEnd: candidates[0].rawEnd,
            };
          } else {
            session.insertAnchor = null;
          }
        }
      }
      const activeSec = (session.insertAnchor && ast.sections.find((s) => s.id === session.insertAnchor.secId)) || ast.sections[0] || null;
      const autoOn = chatu8BiLoadAutoOpen();
      const esc = (s) => (typeof escapeHtml === 'function' ? escapeHtml(String(s ?? '')) : String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));
      const dStat = typeof tagZhGetStatus === 'function' ? tagZhGetStatus() : { ready: false, count: 0 };
      const bStat = typeof tagBankGetStatus === 'function' ? tagBankGetStatus() : { ready: false, count: 0 };

      const navHtml = ast.sections.map((sec) => {
        const cnt = sec.nodes.length;
        return `<button type="button" class="fg-c8bi-nav-pill" data-bi-jump="${esc(sec.id)}">${esc(sec.label)}${cnt ? ` (${cnt})` : ''}</button>`;
      }).join('');

      let bodyHtml = '';
      if (session.loadingDict) {
        bodyHtml = `<div style="text-align:center;padding:30px 12px;color:var(--bi-muted);">⏳ 正在唤醒本地 12.3 万中英词典与分类库...</div>`;
      } else if (!ast.sections.length) {
        bodyHtml = `<div style="text-align:center;padding:30px 12px;color:var(--bi-muted);">当前提示词输入框为空</div>`;
      } else if (session.viewMode === 'read') {
        bodyHtml = ast.sections.map((sec) => {
          const isExpanded = session.expandedSections.has(sec.id);
          let tagSeen = 0;
          let hiddenTagCount = 0;
          const needFold = !isExpanded && sec.tagCount > CHATU8_BI_FOLD_LIMIT;
          const chunks = [];
          let pillBuf = [];
          const flushPills = () => {
            if (!pillBuf.length) return;
            chunks.push(`<div class="fg-c8bi-pills">${pillBuf.join('')}</div>`);
            pillBuf = [];
          };

          for (let ni = 0; ni < sec.nodes.length; ni++) {
            const node = sec.nodes[ni];
            if (node.type === 'tag') {
              tagSeen++;
              if (needFold && tagSeen > CHATU8_BI_FOLD_INITIAL) {
                hiddenTagCount++;
                continue;
              }
              const wVal = Number(node.weight) || 1;
              const wHtml = Math.abs(wVal - 1) > 0.01
                ? `<span class="fg-c8bi-w${wVal < 1 ? ' is-down' : ''}">${Math.round(wVal * 100) / 100}x</span>`
                : '';
              const codexDot = node.isCodex ? '<span class="fg-c8bi-codex-dot" title="法典精译"></span>' : '';
              const isAnchor = Boolean(
                session.insertMode
                && session.insertAnchor
                && session.insertAnchor.rawStart === node.rawStart
                && session.insertAnchor.rawEnd === node.rawEnd,
              );
              const cls = `${node.isAtlas ? ' is-atlas' : ''}${!node.zh ? ' is-miss' : ''}${isAnchor ? ' is-anchor' : ''}`;
              pillBuf.push(`
                <button type="button" class="fg-c8bi-pill${cls}" data-bi-sec-id="${esc(sec.id)}" data-bi-raw="${esc(node.raw)}" data-bi-zh="${esc(node.zh || node.inner)}" data-bi-loc-s="${node.rawStart}" data-bi-loc-e="${node.rawEnd}" title="${session.insertMode ? `点击选为插词锚点：${esc(node.raw)}` : `点击在原提示词框中定位：${esc(node.raw)}`}">
                  <span class="fg-c8bi-pill-zh">${esc(node.zh || node.inner)}${wHtml}${codexDot}</span>
                  ${node.zh ? `<span class="fg-c8bi-pill-en">${esc(node.inner)}</span>` : ''}
                </button>
              `);
            } else if (node.type === 'prose') {
              flushPills();
              const kwHtml = node.keywords && node.keywords.length
                ? `<div class="fg-c8bi-prose-kw"><span>🔍</span>${node.keywords.map((kw) => `<span class="fg-c8bi-kw-chip">${esc(kw.zh)} <em>${esc(kw.en)}</em></span>`).join('')}</div>`
                : `<div class="fg-c8bi-prose-kw"><span>💡 英文自然语言描述（需要整句翻译可点智绘姬蓝色「翻译」）</span></div>`;
              chunks.push(`
                <div class="fg-c8bi-prose">
                  <div class="fg-c8bi-prose-hd"><span>📖 自然语言长句（原句保护不断裂）</span><span>点英文定位</span></div>
                  <div class="fg-c8bi-prose-en" data-bi-loc-s="${node.rawStart}" data-bi-loc-e="${node.rawEnd}">${esc(node.raw)}</div>
                  ${kwHtml}
                </div>
              `);
            } else if (node.type === 'dialogue') {
              flushPills();
              chunks.push(`
                <div class="fg-c8bi-dialogue" data-bi-loc-s="${node.rawStart}" data-bi-loc-e="${node.rawEnd}">
                  <b style="user-select:none;">💬 台词：</b>${esc(node.content || node.raw)}
                </div>
              `);
            } else if (node.type === 'var') {
              pillBuf.push(`<span class="fg-c8bi-pill" title="智绘姬变量"><span class="fg-c8bi-pill-zh">⚡ 变量</span><span class="fg-c8bi-pill-en">${esc(node.raw)}</span></span>`);
            }
          }
          flushPills();

          const foldBtn = hiddenTagCount > 0
            ? `<button type="button" class="fg-c8bi-fold-btn" data-bi-expand="${esc(sec.id)}">展开其余 ${hiddenTagCount} 个词条 ▾</button>`
            : '';

          return `
            <div class="fg-c8bi-sec" data-bi-sec="${esc(sec.id)}">
              <div class="fg-c8bi-sec-hd">
                <span>${esc(sec.label)}</span>
                <span class="fg-c8bi-sec-meta">
                  ${sec.resolution ? `<span class="fg-c8bi-meta-chip">📐 ${esc(sec.resolution)}</span>` : ''}
                  ${sec.centers ? `<span class="fg-c8bi-meta-chip">📍 ${esc(sec.centers)}</span>` : ''}
                  <span>${sec.tagCount} 词</span>
                </span>
              </div>
              ${chunks.join('') || '<div style="font-size:11px;color:var(--bi-muted);">（空）</div>'}
              ${foldBtn}
            </div>
          `;
        }).join('');
      } else {
        // 视图 2：紧凑对照精修删词列表
        const q = session.listQuery.trim().toLowerCase();
        const flt = session.listFilter;
        const rows = [];
        for (const sec of ast.sections) {
          for (const node of sec.nodes) {
            if (node.type !== 'tag') continue;
            if (flt === 'miss' && node.zh) continue;
            if (flt === 'weighted' && Math.abs((Number(node.weight) || 1) - 1) <= 0.01) continue;
            if (flt === 'atlas' && !node.isAtlas) continue;
            if (q && !node.inner.toLowerCase().includes(q) && !node.zh.toLowerCase().includes(q)) continue;
            rows.push({ sec, node });
          }
        }
        const shownRows = rows.slice(0, 150);
        bodyHtml = shownRows.length
          ? shownRows.map(({ sec, node }) => `
              <div class="fg-c8bi-row">
                <div class="fg-c8bi-row-main">
                  <span class="fg-c8bi-pill-zh">${esc(node.zh || '（未命中词典）')}${Math.abs((Number(node.weight) || 1) - 1) > 0.01 ? `<span class="fg-c8bi-w">${Math.round(node.weight * 100) / 100}x</span>` : ''}</span>
                  <span class="fg-c8bi-pill-en">${esc(node.inner)} · <span style="opacity:.7;">${esc(sec.label)}</span></span>
                </div>
                <div class="fg-c8bi-row-ops">
                  <button type="button" class="fg-c8bi-op-btn" data-bi-pick-anchor="1" data-bi-sec-id="${esc(sec.id)}" data-bi-raw="${esc(node.raw)}" data-bi-zh="${esc(node.zh || node.inner)}" data-bi-loc-s="${node.rawStart}" data-bi-loc-e="${node.rawEnd}" title="在此词前/后插入新词">＋</button>
                  <button type="button" class="fg-c8bi-op-btn" data-bi-loc-s="${node.rawStart}" data-bi-loc-e="${node.rawEnd}" title="在原框定位选中">📍</button>
                  <button type="button" class="fg-c8bi-op-btn del" data-bi-del-s="${node.rawStart}" data-bi-del-e="${node.rawEnd}" data-bi-del-raw="${esc(node.raw)}" title="精准从原提示词移除此词">×</button>
                </div>
              </div>
            `).join('') + (rows.length > 150 ? `<div style="text-align:center;font-size:11px;color:var(--bi-muted);padding:4px;">已显示前 150 条（共 ${rows.length} 条，请输入关键词精准筛选）</div>` : '')
          : `<div style="text-align:center;padding:24px 8px;color:var(--bi-muted);">当前筛选条件下没有匹配标签</div>`;
      }

      const filterBarHtml = session.viewMode === 'list' ? `
        <div class="fg-c8bi-filter-bar">
          <input type="search" class="fg-c8bi-filter-inp" id="fg_c8bi_q" value="${esc(session.listQuery)}" placeholder="筛选英文或中文标签，点 × 精准反删原框词条..." />
          <div class="fg-c8bi-filter-chips">
            ${[['all', `全部(${ast.stats.totalTags})`], ['miss', `未译(${ast.stats.totalTags - ast.stats.translatedTags})`], ['weighted', '加权词'], ['atlas', `角色/作品(${ast.stats.atlasTags})`]].map(([k, l]) => `<button type="button" class="fg-c8bi-fchip${session.listFilter === k ? ' active' : ''}" data-bi-flt="${k}">${l}</button>`).join('')}
          </div>
        </div>
      ` : '';

      const renderInsResInnerHtml = (qRaw) => {
        const trimmed = String(qRaw || '').trim();
        if (!trimmed) {
          return `<div style="font-size:11px;color:var(--bi-muted);">💡 先点下方任意词块选锚点，再搜中文选英文词（零长度插入，绝不碰其他原文）</div>`;
        }
        const cands = chatu8BiSearchInsertCandidates(trimmed, 10);
        return cands.length
          ? `<div class="fg-c8bi-ins-res">${cands.map((c) => `<button type="button" class="fg-c8bi-ins-item" data-bi-ins-tag="${esc(c.en)}"><span><b>${esc(c.zh || c.en)}</b> <span style="opacity:.7;">${esc(c.en)}</span></span><span style="color:var(--bi-accent-tx);font-weight:800;">＋ ${esc(c.badge)}</span></button>`).join('')}</div>`
          : `<div style="font-size:11px;color:var(--bi-muted);">未命中离线词典；若为纯英文标签可直接点右侧「插入」或按 Enter</div>`;
      };
      const curSide = session.insertSide || 'after';
      const anchorDesc = (() => {
        if (!activeSec) return '整段末尾';
        if (curSide === 'sec_start') return `${activeSec.label} · 段首`;
        if (curSide === 'sec_end' || !session.insertAnchor) return `${activeSec.label} · 段尾（自动避开坐标与台词）`;
        const shortWord = String(session.insertAnchor.labelZh || session.insertAnchor.expectedRaw || '').slice(0, 14);
        return `${activeSec.label} · 「${shortWord}」${curSide === 'before' ? '之前' : '之后'}`;
      })();
      const insertBarHtml = session.insertMode ? `
        <div class="fg-c8bi-ins-bar">
          <div class="fg-c8bi-ins-head">
            <span>📌 插入到 <b>${esc(anchorDesc)}</b></span>
            <div class="fg-c8bi-ins-sides">
              ${[['before', '词前'], ['after', '词后'], ['sec_start', '段首'], ['sec_end', '段尾']].map(([k, l]) => `<button type="button" class="fg-c8bi-ins-side${curSide === k ? ' active' : ''}" data-bi-ins-side="${k}">${l}</button>`).join('')}
            </div>
          </div>
          <div class="fg-c8bi-ins-inp-row">
            <input type="search" class="fg-c8bi-ins-inp" id="fg_c8bi_ins_q" value="${esc(session.insertQuery)}" placeholder="搜中文/英文标签（点下方词块可换插入位置）..." />
            <button type="button" class="fg-c8bi-ins-toggle active" data-bi-ins-commit="1" title="直接插入当前输入的英文词">插入</button>
          </div>
          <div id="fg_c8bi_ins_res_host">${renderInsResInnerHtml(session.insertQuery)}</div>
        </div>
      ` : '';

      const statSummary = `${ast.stats.translatedTags}/${ast.stats.totalTags} 词已译${ast.stats.proseCount ? ` · ${ast.stats.proseCount} 长句` : ''}${dStat.ready || bStat.ready ? '' : ' · 词典未下载'}`;

      panel.innerHTML = `
        <div class="fg-c8bi-handle"></div>
        <div class="fg-c8bi-hd">
          <span class="fg-c8bi-hd-title">🏷️ 双语对照</span>
          <div class="fg-c8bi-seg">
            <button type="button" class="fg-c8bi-seg-btn${session.viewMode === 'read' ? ' active' : ''}" data-bi-mode="read">阅读</button>
            <button type="button" class="fg-c8bi-seg-btn${session.viewMode === 'list' ? ' active' : ''}" data-bi-mode="list">列表</button>
          </div>
          <button type="button" class="fg-c8bi-ins-toggle${session.insertMode ? ' active' : ''}" data-bi-toggle-ins="1" title="在任意词前/后或段首/段尾安全插入英文标签">＋插词</button>
          ${session.undoStack.length ? `<button type="button" class="fg-c8bi-undo-btn" data-bi-undo="1" title="撤销最近一次插词或删词（共 ${session.undoStack.length} 步）">↶ 撤销</button>` : ''}
          <button type="button" class="fg-c8bi-close" data-bi-close="1" title="关闭双语对照">✕</button>
        </div>
        ${session.viewMode === 'read' && navHtml ? `<div class="fg-c8bi-nav">${navHtml}</div>` : ''}
        ${insertBarHtml}
        ${filterBarHtml}
        <div class="fg-c8bi-body" id="fg_c8bi_body">${bodyHtml}</div>
        <div class="fg-c8bi-ft">
          <label><input type="checkbox" class="fg-c8bi-auto-chk" ${autoOn ? 'checked' : ''} /> 下次打开自动展开</label>
          <span>${esc(statSummary)}</span>
        </div>
      `;

      // 局部刷新候选区/列表，保留输入框 DOM 实例与中文输入法组词态（isComposing）
      if (session.insertMode) {
        const insInp = panel.querySelector('#fg_c8bi_ins_q');
        const insHost = panel.querySelector('#fg_c8bi_ins_res_host');
        if (insInp) {
          let insComposing = false;
          const updateInsRes = () => {
            session.insertQuery = insInp.value;
            if (insHost) insHost.innerHTML = renderInsResInnerHtml(session.insertQuery);
          };
          insInp.addEventListener('compositionstart', () => { insComposing = true; });
          insInp.addEventListener('compositionend', () => { insComposing = false; updateInsRes(); });
          insInp.addEventListener('input', (ev) => {
            session.insertQuery = insInp.value;
            if ((ev && ev.isComposing) || insComposing) return;
            updateInsRes();
          });
          insInp.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' && !ev.isComposing && !insComposing) {
              ev.preventDefault();
              const firstItem = panel.querySelector('[data-bi-ins-tag]');
              const tok = firstItem ? firstItem.dataset.biInsTag : insInp.value;
              if (typeof session.performSafeInsert === 'function') session.performSafeInsert(tok);
            }
          });
        }
      }
      if (session.viewMode === 'list') {
        const qInp = panel.querySelector('#fg_c8bi_q');
        if (qInp) {
          let qComposing = false;
          const updateListFilter = () => {
            session.listQuery = qInp.value;
            renderPanelContent(false);
            const nextInp = panel.querySelector('#fg_c8bi_q');
            if (nextInp) {
              nextInp.focus();
              try { nextInp.setSelectionRange(nextInp.value.length, nextInp.value.length); } catch {}
            }
          };
          qInp.addEventListener('compositionstart', () => { qComposing = true; });
          qInp.addEventListener('compositionend', () => { qComposing = false; updateListFilter(); });
          qInp.addEventListener('input', (ev) => {
            session.listQuery = qInp.value;
            if ((ev && ev.isComposing) || qComposing) return;
            updateListFilter();
          });
        }
      }
    };

    const openPanel = async () => {
      if (isVideoMode()) return;
      if (session.isOpen) return;
      const liveInp = backdrop.querySelector('#st-chatu8-edit-input, textarea.st-chatu8-edit-input');
      if (liveInp && liveInp !== input) {
        input = liveInp;
        session.undoStack = [];
      }
      session.isOpen = true;
      if (typeof OverlayStack !== 'undefined') {
        OverlayStack.bindGlobalKeydown();
        OverlayStack.push('chatu8-bilingual', closePanel, () => Boolean(session.isOpen));
      }
      triggerBtn.classList.add('is-open');
      removePanelDom();
      triggerBtn.classList.add('is-open');

      const vw = topWin.innerWidth || window.innerWidth || 0;
      const isPc = vw >= 980;
      const isDark = Boolean(typeof cfg !== 'undefined' && cfg && cfg.theme === 'dark');
      const panel = topDoc.createElement('div');
      panel.id = 'fg_chatu8_bi_host';
      panel.className = `fg-c8bi-panel ${isPc ? 'is-pc-dock' : 'is-mobile-sheet'}${isDark ? ' is-dark' : ''}`;
      panel.addEventListener('click', (e) => e.stopPropagation());

      let host;
      if (isPc) {
        host = panel;
        getMountTarget().appendChild(host);
        positionPcDock(panel);
      } else {
        const mask = topDoc.createElement('div');
        mask.className = 'fg-c8bi-mobile-mask';
        mask.setAttribute('data-tt-mobile-surface', 'fullscreen-window');
        mask.addEventListener('click', (e) => {
          e.stopPropagation();
          if (e.target === mask) closePanel();
        });
        mask.appendChild(panel);
        host = mask;
        getMountTarget().appendChild(host);
      }
      session.hostEl = host;

      const pushUndo = (before, after, label, meta = {}) => {
        if (before === after) return;
        session.undoStack.push({
          before,
          after,
          label,
          prevAnchor: meta.prevAnchor ? { ...meta.prevAnchor } : null,
          prevSide: meta.prevSide || 'after',
        });
        if (session.undoStack.length > 20) session.undoStack.shift();
      };

      const performSafeInsert = (rawToken, opts = {}) => {
        const current = String(input.value || '');
        const ast = chatu8ParseHybridPrompt(current);
        const sec = (session.insertAnchor && ast.sections.find((s) => s.id === session.insertAnchor.secId)) || ast.sections[0] || null;
        const side = session.insertSide || 'after';
        const prevAnchor = session.insertAnchor ? { ...session.insertAnchor } : null;
        const prevSide = side;
        let res;
        if ((side === 'before' || side === 'after') && session.insertAnchor) {
          res = promptEditInsertAtSpan(
            current,
            { ...session.insertAnchor, side },
            rawToken,
            sec ? sec.protectedRanges : [],
          );
        } else {
          const bounds = sec
            ? { bodyStart: sec.bodyStart, bodyEnd: sec.bodyEnd, safeEnd: sec.safeEnd }
            : { bodyStart: 0, bodyEnd: current.length, safeEnd: current.length };
          res = promptEditInsertAtSectionEdge(
            current,
            bounds,
            rawToken,
            side === 'sec_start' ? 'start' : 'end',
            sec ? sec.protectedRanges : [],
          );
        }
        if (!res || !res.ok) {
          if (typeof showToast === 'function') showToast((res && res.reason) || '无法在当前位置插入', true);
          renderPanelContent(true);
          return;
        }
        clearTimeout(session.debounceTimer);
        const afterVal = chatu8SyncWriteTextarea(input, res.nextText, {
          start: res.offset,
          end: res.offset,
          text: res.insertion,
          caret: res.insertedEnd,
        });
        pushUndo(current, afterVal, `插入 ${res.insertedRaw}`, { prevAnchor, prevSide });
        // BI-6.3: 无论首步为 before / after / sec_start / sec_end，锚点统一前移至刚插入词块之后，实现连续正序连插
        const nextLk = chatu8BiLookup(res.insertedRaw);
        session.insertAnchor = {
          secId: sec ? sec.id : 'scene',
          rawStart: res.insertedStart,
          rawEnd: res.insertedEnd,
          expectedRaw: res.insertedRaw,
          labelZh: (nextLk && nextLk.zh) || res.insertedRaw,
        };
        session.insertSide = 'after';
        if (!opts.keepQuery) {
          session.insertQuery = '';
        }
        session.lastRawText = afterVal;
        session.lastAst = null;
        renderPanelContent(true);
        const nextInp = panel.querySelector('#fg_c8bi_ins_q');
        if (nextInp) nextInp.focus();
        if (typeof showToast === 'function') showToast(`✅ 已插入 · ${res.insertedRaw}`);
      };
      session.performSafeInsert = performSafeInsert;

      // 事件委托：单监听器统一处理面板内所有交互
      panel.addEventListener('click', (e) => {
        const target = e.target;
        if (!target || !target.closest) return;
        if (target.closest('[data-bi-close]')) {
          closePanel();
          return;
        }
        if (target.closest('[data-bi-toggle-ins]')) {
          session.insertMode = !session.insertMode;
          if (session.insertMode && session.viewMode !== 'read') session.viewMode = 'read';
          renderPanelContent(false);
          if (session.insertMode) {
            const insInp = panel.querySelector('#fg_c8bi_ins_q');
            if (insInp) insInp.focus();
          }
          return;
        }
        if (target.closest('[data-bi-undo]')) {
          const last = session.undoStack[session.undoStack.length - 1];
          if (!last) return;
          if (String(input.value || '') !== last.after) {
            if (typeof showToast === 'function') showToast('原提示词已被手动修改，为避免覆盖已停止撤销', true);
            return;
          }
          session.undoStack.pop();
          clearTimeout(session.debounceTimer);
          const restoredVal = chatu8SyncWriteTextarea(input, last.before);
          session.insertAnchor = last.prevAnchor ? { ...last.prevAnchor } : null;
          session.insertSide = last.prevSide || 'after';
          session.lastRawText = restoredVal;
          session.lastAst = null;
          renderPanelContent(true);
          if (typeof showToast === 'function') showToast(`↶ 已撤销：${last.label}`);
          return;
        }
        const sideBtn = target.closest('[data-bi-ins-side]');
        if (sideBtn) {
          session.insertSide = sideBtn.dataset.biInsSide || 'after';
          renderPanelContent(false);
          return;
        }
        const insTagBtn = target.closest('[data-bi-ins-tag]');
        if (insTagBtn) {
          performSafeInsert(insTagBtn.dataset.biInsTag || '', { keepQuery: true });
          return;
        }
        if (target.closest('[data-bi-ins-commit]')) {
          performSafeInsert(session.insertQuery, { keepQuery: false });
          return;
        }
        const pickAnchorBtn = target.closest('[data-bi-pick-anchor]');
        if (pickAnchorBtn) {
          session.insertMode = true;
          session.viewMode = 'read';
          session.insertSide = 'after';
          session.insertAnchor = {
            secId: pickAnchorBtn.dataset.biSecId || 'main',
            rawStart: Number(pickAnchorBtn.dataset.biLocS),
            rawEnd: Number(pickAnchorBtn.dataset.biLocE),
            expectedRaw: pickAnchorBtn.dataset.biRaw || '',
            labelZh: pickAnchorBtn.dataset.biZh || '',
          };
          renderPanelContent(false);
          const insInp = panel.querySelector('#fg_c8bi_ins_q');
          if (insInp) insInp.focus();
          return;
        }
        const modeBtn = target.closest('[data-bi-mode]');
        if (modeBtn) {
          session.viewMode = modeBtn.dataset.biMode === 'list' ? 'list' : 'read';
          renderPanelContent(false);
          return;
        }
        const jumpBtn = target.closest('[data-bi-jump]');
        if (jumpBtn) {
          const secEl = panel.querySelector(`[data-bi-sec="${jumpBtn.dataset.biJump}"]`);
          if (secEl) {
            try { secEl.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch {}
          }
          return;
        }
        const expBtn = target.closest('[data-bi-expand]');
        if (expBtn) {
          session.expandedSections.add(expBtn.dataset.biExpand);
          renderPanelContent(false);
          return;
        }
        const fltBtn = target.closest('[data-bi-flt]');
        if (fltBtn) {
          session.listFilter = fltBtn.dataset.biFlt || 'all';
          renderPanelContent(false);
          return;
        }
        const delBtn = target.closest('[data-bi-del-s]');
        if (delBtn) {
          const beforeVal = String(input.value || '');
          const s = Number(delBtn.dataset.biDelS);
          const en = Number(delBtn.dataset.biDelE);
          const rawExpect = delBtn.dataset.biDelRaw || '';
          const prevAnchor = session.insertAnchor ? { ...session.insertAnchor } : null;
          const prevSide = session.insertSide || 'after';
          const res = chatu8DeleteSpanFromPrompt(beforeVal, s, en, rawExpect);
          if (res.ok) {
            clearTimeout(session.debounceTimer);
            const afterDel = chatu8SyncWriteTextarea(input, res.text);
            pushUndo(beforeVal, afterDel, `移除 ${rawExpect}`, { prevAnchor, prevSide });
            session.insertAnchor = null;
            session.lastRawText = afterDel;
            session.lastAst = null;
            renderPanelContent(true);
            if (typeof showToast === 'function') showToast(`已精准移除 · ${rawExpect}`);
          } else {
            renderPanelContent(true);
          }
          return;
        }
        const locEl = target.closest('[data-bi-loc-s]');
        if (locEl) {
          const s = Number(locEl.dataset.biLocS);
          const en = Number(locEl.dataset.biLocE);
          if (session.insertMode && locEl.dataset.biRaw) {
            session.insertAnchor = {
              secId: locEl.dataset.biSecId || 'main',
              rawStart: s,
              rawEnd: en,
              expectedRaw: locEl.dataset.biRaw || '',
              labelZh: locEl.dataset.biZh || '',
            };
            if (session.insertSide === 'sec_start' || session.insertSide === 'sec_end') {
              session.insertSide = 'after';
            }
            renderPanelContent(false);
            const insInp = panel.querySelector('#fg_c8bi_ins_q');
            if (insInp) insInp.focus();
            return;
          }
          if (!isPc) closePanel();
          locateSpanInTextarea(s, en);
        }
      });

      panel.addEventListener('change', (e) => {
        const chk = e.target && e.target.closest ? e.target.closest('.fg-c8bi-auto-chk') : null;
        if (chk) {
          chatu8BiSaveAutoOpen(Boolean(chk.checked));
          if (typeof showToast === 'function') {
            showToast(chk.checked ? '✅ 已开启：下次打开智绘姬图片标签时自动展开双语对照' : '已切换为手动点击「🏷️ 双语」展开');
          }
        }
      });

      // 按需懒加载离线词典（平时 0 内存占用）
      const needZh = typeof tagZhGetStatus === 'function' && !tagZhGetStatus().ready;
      const needBank = typeof tagBankGetStatus === 'function' && !tagBankGetStatus().ready;
      if (needZh || needBank) {
        session.loadingDict = true;
        renderPanelContent(false);
        try {
          await Promise.all([
            needZh && typeof tagZhEnsureLoaded === 'function' ? tagZhEnsureLoaded(false) : Promise.resolve(),
            needBank && typeof tagBankEnsureLoaded === 'function' ? tagBankEnsureLoaded(false) : Promise.resolve(),
          ]);
        } catch {}
        session.loadingDict = false;
        if (!session.isOpen) return;
      }
      renderPanelContent(true);
    };

    const closePanel = () => {
      if (typeof OverlayStack !== 'undefined') OverlayStack.remove('chatu8-bilingual');
      if (!session.isOpen) return;
      session.isOpen = false;
      session.insertMode = false;
      session.insertQuery = '';
      session.insertAnchor = null;
      // 仅收起双语抽屉，保留同一弹窗会话内的 20 步撤销栈（供手机端定位查看原文后重开继续撤销）
      removePanelDom();
    };

    triggerBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (session.isOpen) closePanel();
      else void openPanel();
    }, { signal });

    // 监听输入防抖（250ms + IME 组词保护），绝不在敲键盘或拼音组词时逐帧卡顿
    const scheduleHostInputRefresh = () => {
      if (!session.isOpen || isVideoMode()) return;
      clearTimeout(session.debounceTimer);
      session.debounceTimer = setTimeout(() => {
        if (session.isOpen && !isVideoMode()) renderPanelContent(false);
      }, 250);
    };
    input.addEventListener('input', (ev) => {
      if (ev && ev.isComposing) return;
      scheduleHostInputRefresh();
    }, { signal });
    input.addEventListener('change', scheduleHostInputRefresh, { signal });
    input.addEventListener('compositionend', scheduleHostInputRefresh, { signal });

    // 监听图片/视频标签切换：切视频立即休眠，切回图片恢复按钮
    const syncVideoSleep = () => {
      if (isVideoMode()) {
        triggerBtn.style.display = 'none';
        closePanel();
      } else {
        triggerBtn.style.display = '';
      }
    };
    if (modeSwitch) {
      modeSwitch.addEventListener('click', () => { setTimeout(syncVideoSleep, 10); }, { signal });
    }
    syncVideoSleep();

    // Esc 由 OverlayStack LIFO 统一接管：优先关闭最顶层双语层，绝不误关下层智绘姬弹窗

    topWin.addEventListener('resize', () => {
      if (!session.isOpen || !session.hostEl) return;
      if (session.hostEl.classList.contains('is-pc-dock')) {
        positionPcDock(session.hostEl);
      }
    }, { signal });

    session.destroy = () => {
      clearTimeout(session.debounceTimer);
      ac.abort();
      closePanel();
      session.undoStack = [];
      try { triggerBtn.remove(); } catch {}
      session.lastAst = null;
      chatu8BiSessions.delete(backdrop);
    };

    chatu8BiSessions.set(backdrop, session);

    // 若用户显式开启了「记住自动展开」且当前为图片标签页，自动展开双语对照
    if (chatu8BiLoadAutoOpen() && !isVideoMode()) {
      setTimeout(() => { if (backdrop.isConnected && !isVideoMode()) void openPanel(); }, 30);
    }
  }

  // ==================== 智绘姬 LLM 回复完整全文查看器（零侵入只读监听） ====================
  let chatu8LastFullReply = null;
  let chatu8FullReplyUnsubs = [];
  let chatu8SettingsModalBoundEl = null;

  function extractChatu8FullReplyText(payload) {
    if (!payload) return '';
    if (typeof payload === 'string') return payload;
    if (payload.success === false) return '';
    const d = payload.data !== undefined ? payload.data : payload;
    if (typeof d === 'string') return d;
    if (d && typeof d === 'object') {
      if (typeof d.reply === 'string' && d.reply) return d.reply;
      if (typeof d.content === 'string' && d.content) return d.content;
      if (typeof d.text === 'string' && d.text) return d.text;
      if (typeof d.result === 'string' && d.result) return d.result;
      const msg = d.choices && d.choices[0] && d.choices[0].message;
      if (msg && typeof msg === 'object') {
        const reasoning = typeof msg.reasoning_content === 'string' ? msg.reasoning_content : '';
        let content = typeof msg.content === 'string' ? msg.content : '';
        if (!content && Array.isArray(msg.tool_calls) && msg.tool_calls.length) {
          const allowKeys = ['buffer_content', 'content', 'reply', 'text', 'output', 'result', 'xml', 'payload', 'message'];
          content = msg.tool_calls
            .map((tc) => {
              const rawArgs = tc && tc.function && typeof tc.function.arguments === 'string' ? tc.function.arguments : '';
              const trimmed = rawArgs.trim();
              if (trimmed.startsWith('{')) {
                try {
                  const parsed = JSON.parse(trimmed);
                  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    const vals = allowKeys.map(k => (typeof parsed[k] === 'string' && parsed[k].trim() ? parsed[k] : '')).filter(Boolean);
                    if (vals.length) return vals.join('\n\n');
                  }
                } catch {
                  return typeof Chatu8SnsProtocol !== 'undefined' && Chatu8SnsProtocol.extractFallbackToolArgString
                    ? Chatu8SnsProtocol.extractFallbackToolArgString(trimmed)
                    : rawArgs;
                }
              }
              return rawArgs;
            })
            .filter(Boolean)
            .join('\n\n');
        }
        if (reasoning && content) return `${reasoning}\n\n${content}`;
        return reasoning || content || '';
      }
    }
    if (typeof payload.reply === 'string' && payload.reply) return payload.reply;
    if (typeof payload.text === 'string' && payload.text) return payload.text;
    return '';
  }

  function formatChatu8ReplyTime(ts) {
    const d = new Date(ts || Date.now());
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function closeChatu8FullReplyModal() {
    if (typeof OverlayStack !== 'undefined') OverlayStack.remove('chatu8-full-reply');
    try { topDoc.getElementById('fg_c8_full_reply_modal')?.remove(); } catch {}
  }

  async function copyChatu8FullReplyText(text) {
    const str = String(text || '');
    if (!str) { showToast('当前还没有可复制的回复内容'); return false; }
    try {
      if (topWin.navigator && topWin.navigator.clipboard && typeof topWin.navigator.clipboard.writeText === 'function') {
        await topWin.navigator.clipboard.writeText(str);
        showToast(`📋 已复制完整回复（${str.length.toLocaleString()} 字）`);
        return true;
      }
    } catch {}
    try {
      const ta = topDoc.createElement('textarea');
      ta.value = str;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      topDoc.body.appendChild(ta);
      ta.select();
      const ok = topDoc.execCommand && topDoc.execCommand('copy');
      ta.remove();
      if (ok) {
        showToast(`📋 已复制完整回复（${str.length.toLocaleString()} 字）`);
        return true;
      }
    } catch {}
    showToast('当前环境禁止自动复制，请点「看全文」长按全选复制', true);
    return false;
  }

  function downloadChatu8FullReplyTxt(text, sourceLabel) {
    const str = String(text || '');
    if (!str) { showToast('当前还没有可导出的回复内容'); return false; }
    try {
      const d = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
      const blob = new (topWin.Blob || Blob)([str], { type: 'text/plain;charset=utf-8' });
      const urlApi = topWin.URL || URL;
      const url = urlApi.createObjectURL(blob);
      const a = topDoc.createElement('a');
      a.href = url;
      a.download = `chatu8_reply_${stamp}.txt`;
      a.style.display = 'none';
      topDoc.body.appendChild(a);
      a.click();
      setTimeout(() => {
        try { a.remove(); } catch {}
        try { urlApi.revokeObjectURL(url); } catch {}
      }, 250);
      showToast(`💾 已导出完整回复（${str.length.toLocaleString()} 字 · ${sourceLabel || 'LLM'}）`);
      return true;
    } catch {
      showToast('导出 TXT 失败，请改用「看全文」复制', true);
      return false;
    }
  }

  function getEffectiveChatu8FullReply() {
    if (chatu8LastFullReply && chatu8LastFullReply.text) return chatu8LastFullReply;
    const ta = topDoc && topDoc.getElementById ? topDoc.getElementById('ch-llm_test_result') : null;
    const fallback = ta && typeof ta.value === 'string' ? ta.value : '';
    if (!fallback) return null;
    return { text: fallback, source: '当前文本框', time: Date.now(), chars: fallback.length, fromTextarea: true };
  }

  function openChatu8FullReplyModal() {
    const rec = getEffectiveChatu8FullReply();
    if (!rec || !rec.text) {
      showToast('暂未捕获到智绘姬完整回复，请先发起一次测试或生图请求');
      return;
    }
    closeChatu8FullReplyModal();
    const isDark = Boolean(
      (cfg && cfg.theme === 'dark') ||
      topDoc.body.classList.contains('dark') ||
      topDoc.documentElement.getAttribute('data-theme') === 'dark'
    );
    const bg = isDark ? '#181820' : '#ffffff';
    const card = isDark ? '#22222d' : '#f8f9fc';
    const bd = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.14)';
    const tx = isDark ? '#f1f5f9' : '#1e293b';
    const muted = isDark ? '#94a3b8' : '#64748b';
    const wrap = topDoc.createElement('div');
    wrap.id = 'fg_c8_full_reply_modal';
    wrap.style.cssText = `position:fixed;inset:0;z-index:2147483605;background:rgba(15,23,42,0.58);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:max(12px,var(--fg-safe-top,0px)) 12px max(12px,var(--fg-safe-bottom,0px));box-sizing:border-box;`;
    const btnCss = `padding:5px 10px;border-radius:8px;border:1px solid ${bd};background:${card};color:${tx};font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;`;
    wrap.innerHTML = `
      <div style="width:min(880px,100%);height:min(86vh,780px);background:${bg};color:${tx};border:1px solid ${bd};border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 18px 48px rgba(0,0,0,0.35);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;border-bottom:1px solid ${bd};background:${card};">
          <div style="min-width:0;">
            <div style="font-size:14px;font-weight:800;">📄 智绘姬完整 AI 回复（未截断）</div>
            <div style="font-size:11px;color:${muted};margin-top:2px;">共 ${rec.chars.toLocaleString()} 字符 · 来源：${escapeHtml(rec.source)}${rec.fromTextarea ? '（仅当前框内文本，建议重新发送一次测试以捕获全文）' : ` · ${formatChatu8ReplyTime(rec.time)}`}</div>
          </div>
          <button type="button" id="fg_c8_fr_close" style="${btnCss}">✕ 关闭</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 12px;border-bottom:1px solid ${bd};">
          <button type="button" id="fg_c8_fr_top" style="${btnCss}">⬆️ 跳到开头</button>
          <button type="button" id="fg_c8_fr_bot" style="${btnCss}">⬇️ 跳到末尾</button>
          <input type="search" id="fg_c8_fr_find" placeholder="搜关键词定位..." style="flex:1 1 130px;min-width:110px;padding:5px 9px;border-radius:8px;border:1px solid ${bd};background:${card};color:${tx};font-size:13px;" />
          <button type="button" id="fg_c8_fr_next" style="${btnCss}">🔍 下一个</button>
          <button type="button" id="fg_c8_fr_copy" style="${btnCss};border-color:rgba(244,114,182,0.55);color:#db2777;">📋 复制全文</button>
          <button type="button" id="fg_c8_fr_txt" style="${btnCss}">💾 存 TXT</button>
        </div>
        <textarea id="fg_c8_fr_ta" readonly style="flex:1 1 auto;width:100%;box-sizing:border-box;border:0;outline:none;resize:none;padding:12px 14px;background:${bg};color:${tx};font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13px;line-height:1.55;white-space:pre-wrap;word-break:break-word;"></textarea>
      </div>
    `;
    topDoc.body.appendChild(wrap);
    const ta = wrap.querySelector('#fg_c8_fr_ta');
    if (ta) {
      ta.value = rec.text;
      ta.scrollTop = 0;
    }
    let findCursor = 0;
    const findInp = wrap.querySelector('#fg_c8_fr_find');
    const doFindNext = () => {
      if (!ta || !findInp) return;
      const q = String(findInp.value || '').trim().toLowerCase();
      if (!q) return;
      const low = rec.text.toLowerCase();
      let pos = low.indexOf(q, findCursor);
      if (pos < 0 && findCursor > 0) pos = low.indexOf(q, 0);
      if (pos < 0) { showToast(`未找到「${findInp.value.trim()}」`); return; }
      findCursor = pos + q.length;
      ta.focus();
      try { ta.setSelectionRange(pos, pos + q.length); } catch {}
      const ratio = rec.text.length > 0 ? pos / rec.text.length : 0;
      ta.scrollTop = Math.max(0, Math.floor(ta.scrollHeight * ratio - ta.clientHeight * 0.3));
    };
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeChatu8FullReplyModal(); });
    wrap.querySelector('#fg_c8_fr_close')?.addEventListener('click', closeChatu8FullReplyModal);
    wrap.querySelector('#fg_c8_fr_top')?.addEventListener('click', () => { if (ta) ta.scrollTop = 0; });
    wrap.querySelector('#fg_c8_fr_bot')?.addEventListener('click', () => { if (ta) ta.scrollTop = ta.scrollHeight; });
    wrap.querySelector('#fg_c8_fr_next')?.addEventListener('click', doFindNext);
    findInp?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); doFindNext(); } });
    wrap.querySelector('#fg_c8_fr_copy')?.addEventListener('click', () => { void copyChatu8FullReplyText(rec.text); });
    wrap.querySelector('#fg_c8_fr_txt')?.addEventListener('click', () => { downloadChatu8FullReplyTxt(rec.text, rec.source); });
    if (typeof OverlayStack !== 'undefined') {
      OverlayStack.push('chatu8-full-reply', closeChatu8FullReplyModal, () => Boolean(topDoc.getElementById('fg_c8_full_reply_modal')));
    }
  }

  function updateChatu8FullReplyBarUi(bar) {
    if (!bar) return;
    const metaEl = bar.querySelector('#fg_c8_fr_meta');
    if (!metaEl) return;
    if (chatu8LastFullReply && chatu8LastFullReply.text) {
      const overTip = chatu8LastFullReply.chars > 30000 ? ' · 已绕过3万字截断' : '';
      metaEl.textContent = `完整回复 ${chatu8LastFullReply.chars.toLocaleString()} 字（${chatu8LastFullReply.source}${overTip}）`;
    } else {
      metaEl.textContent = '完整回复查看（不改智绘姬）';
    }
  }

  function mountChatu8FullReplyBar() {
    if (!cfg || cfg.chatu8FullReplyViewer !== true) return null;
    if (!topDoc || !topDoc.getElementById) return null;
    const ta = topDoc.getElementById('ch-llm_test_result');
    if (!ta || !ta.parentNode) return null;
    let bar = topDoc.getElementById('fg_c8_full_reply_bar');
    if (!bar) {
      bar = topDoc.createElement('div');
      bar.id = 'fg_c8_full_reply_bar';
      bar.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;margin:4px 0 6px;padding:4px 8px;border-radius:8px;border:1px solid rgba(244,114,182,0.32);background:rgba(244,114,182,0.08);font-size:12px;';
      const miniBtn = 'padding:3px 8px;border-radius:7px;border:1px solid rgba(244,114,182,0.45);background:rgba(255,255,255,0.85);color:#be185d;font-size:11px;font-weight:700;cursor:pointer;line-height:1.3;';
      bar.innerHTML = `
        <span id="fg_c8_fr_meta" style="font-size:11px;opacity:0.86;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>
        <span style="display:inline-flex;align-items:center;gap:5px;flex-shrink:0;">
          <button type="button" data-fg-fr-act="view" style="${miniBtn}">📄 看全文</button>
          <button type="button" data-fg-fr-act="copy" style="${miniBtn}">📋 复制</button>
          <button type="button" data-fg-fr-act="txt" style="${miniBtn}">💾 TXT</button>
        </span>
      `;
      bar.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('button[data-fg-fr-act]') : null;
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        const act = btn.getAttribute('data-fg-fr-act');
        if (act === 'view') {
          openChatu8FullReplyModal();
        } else if (act === 'copy') {
          const rec = getEffectiveChatu8FullReply();
          void copyChatu8FullReplyText(rec ? rec.text : '');
        } else if (act === 'txt') {
          const rec = getEffectiveChatu8FullReply();
          downloadChatu8FullReplyTxt(rec ? rec.text : '', rec ? rec.source : 'LLM');
        }
      });
      ta.parentNode.insertBefore(bar, ta);
    }
    updateChatu8FullReplyBarUi(bar);
    return bar;
  }

  function bindChatu8SettingsModalClick(modalEl) {
    if (!cfg || cfg.chatu8FullReplyViewer !== true) return;
    if (!modalEl || chatu8SettingsModalBoundEl === modalEl) return;
    chatu8SettingsModalBoundEl = modalEl;
    try {
      modalEl.addEventListener('click', () => {
        setTimeout(() => { if (!isDestroyed) mountChatu8FullReplyBar(); }, 60);
      }, getLifecycleOpts());
    } catch {}
    mountChatu8FullReplyBar();
  }

  function startChatu8FullReplyCapture() {
    if (!cfg || cfg.chatu8FullReplyViewer !== true) return;
    if (chatu8FullReplyUnsubs.length) return;
    try {
      const channels = [
        ['ch-llm-test-result', '测试请求'],
        ['ch-llm-image-gen-response', '正文生图'],
        ['ch-llm-execute-response', 'LLM执行'],
        ['ch-llm-char-design-response', '角色/服装设计'],
      ];
      const source = stAdapter.getContext()?.eventSource;
      for (const [evName, label] of channels) {
        const subscription = stAdapter.eventOn(evName, (payload) => {
          if (isDestroyed || cfg.chatu8FullReplyViewer !== true) return;
          const full = extractChatu8FullReplyText(payload);
          if (!full) return;
          chatu8LastFullReply = { text: full, source: label, time: Date.now(), chars: full.length };
          mountChatu8FullReplyBar();
        }, source?.on ? source : undefined);
        if (subscription) chatu8FullReplyUnsubs.push(subscription.stop);
      }
    } catch {}
    const existingModal = topDoc && topDoc.getElementById ? topDoc.getElementById('ch-settings-modal') : null;
    if (existingModal) bindChatu8SettingsModalClick(existingModal);
    mountChatu8FullReplyBar();
  }

  function setChatu8FullReplyViewerEnabled(enabled) {
    cfg.chatu8FullReplyViewer = Boolean(enabled);
    saveCfg();
    if (cfg.chatu8FullReplyViewer) {
      startChatu8FullReplyCapture();
      showToast('📄 已开启智绘姬 AI 回复看全文（重新发送测试即可捕获未截断全文）');
    } else {
      stopChatu8FullReplyCapture();
      showToast('已关闭智绘姬 AI 回复看全文');
    }
  }

  function stopChatu8FullReplyCapture() {
    for (const unsub of chatu8FullReplyUnsubs) {
      try { unsub(); } catch {}
    }
    chatu8FullReplyUnsubs = [];
    chatu8SettingsModalBoundEl = null;
    chatu8LastFullReply = null;
    closeChatu8FullReplyModal();
    try { topDoc.getElementById('fg_c8_full_reply_bar')?.remove(); } catch {}
  }

  function startChatu8BilingualObserver() {
    startChatu8FullReplyCapture();
    if (chatu8BiObserver || !topDoc || !topDoc.body || typeof topWin.MutationObserver !== 'function') return;
    const scanNode = (node) => {
      if (!node || node.nodeType !== 1) return;
      if (node.classList && node.classList.contains('st-chatu8-edit-backdrop')) {
        attachChatu8BilingualSession(node);
      } else if (node.id === 'ch-settings-modal') {
        bindChatu8SettingsModalClick(node);
      }
    };
    const cleanupNode = (node) => {
      if (!node || node.nodeType !== 1) return;
      if (node.classList && node.classList.contains('st-chatu8-edit-backdrop')) {
        const s = chatu8BiSessions.get(node);
        if (s && typeof s.destroy === 'function') s.destroy();
      }
    };
    // 先检查已打开的弹窗
    topDoc.querySelectorAll('body > .st-chatu8-edit-backdrop').forEach(scanNode);
    // 仅观察 body 直接子节点（绝不设 subtree: true，常态 CPU 趋近 0）
    chatu8BiObserver = new topWin.MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.addedNodes && m.addedNodes.length) {
          for (const n of m.addedNodes) scanNode(n);
        }
        if (m.removedNodes && m.removedNodes.length) {
          for (const n of m.removedNodes) cleanupNode(n);
        }
      }
    });
    chatu8BiObserver.observe(topDoc.body, { childList: true, subtree: false });
  }

  function stopChatu8BilingualObserver() {
    stopChatu8FullReplyCapture();
    if (chatu8BiObserver) {
      try { chatu8BiObserver.disconnect(); } catch {}
      chatu8BiObserver = null;
    }
    try {
      for (const s of Array.from(chatu8BiSessions.values())) {
        try { if (s && typeof s.destroy === 'function') s.destroy(); } catch {}
      }
      chatu8BiSessions.clear();
    } catch {}
    try {
      topDoc.querySelectorAll('.st-chatu8-edit-backdrop').forEach((bd) => {
        const s = chatu8BiSessions.get(bd);
        if (s && typeof s.destroy === 'function') s.destroy();
      });
    } catch {}
  }
