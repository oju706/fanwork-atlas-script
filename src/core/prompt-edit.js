  // ==================== 安全提示词零长度插词与选区收块纯函数引擎 (core/prompt-edit.js) ====================
  const PROMPT_EDIT_SECTION_HEAD_RE = /(?:^|[\n;])\s*(?:Scene\s+Composition|Character\s+\d+\s*(?:Prompt|UC)|Negative\s+Prompt|Global\s+Negative(?:\s+Prompt)?)\s*:/i;
  const PROMPT_EDIT_CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;

  function promptEditHasUnbalancedDelimiters(text) {
    const s = String(text || '');
    let brace = 0;
    let bracket = 0;
    let paren = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '\\' && i + 1 < s.length) { i++; continue; }
      if (ch === '{') brace++;
      else if (ch === '}') { brace--; if (brace < 0) return true; }
      else if (ch === '[') bracket++;
      else if (ch === ']') { bracket--; if (bracket < 0) return true; }
      else if (ch === '(') paren++;
      else if (ch === ')') { paren--; if (paren < 0) return true; }
    }
    if (brace !== 0 || bracket !== 0 || paren !== 0) return true;
    // 检查未成对的 $变量$
    const dollarMatches = s.match(/(?<!\\)\$/g);
    if (dollarMatches && dollarMatches.length % 2 !== 0) return true;
    return false;
  }

  function promptEditValidateSafeToken(rawToken) {
    const clean = String(rawToken || '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/^[,\s，;；]+|[,\s，;；]+$/g, '')
      .trim();
    if (!clean) return { ok: false, token: '', reason: '请输入要插入的英文标签' };
    if (PROMPT_EDIT_CJK_RE.test(clean)) {
      return { ok: false, token: '', reason: '请从下拉词典选择英文标签，不能直接插入中文' };
    }
    if (PROMPT_EDIT_SECTION_HEAD_RE.test(clean) || /\|\s*centers\s*:/i.test(clean) || /\bText\s*:/i.test(clean)) {
      return { ok: false, token: '', reason: '禁止插入包含段头、坐标或台词标记的内容' };
    }
    if (promptEditHasUnbalancedDelimiters(clean)) {
      return { ok: false, token: '', reason: '括号或变量符号未闭合，已拦截防损坏提示词' };
    }
    return { ok: true, token: clean, reason: '' };
  }

  function promptEditIsOffsetProtected(offset, protectedRanges) {
    if (!Array.isArray(protectedRanges) || !protectedRanges.length) return false;
    for (let i = 0; i < protectedRanges.length; i++) {
      const r = protectedRanges[i];
      if (!r) continue;
      // 严禁落入受保护区间内部（严格大于 start 且严格小于 end）
      if (offset > r.start && offset < r.end) return true;
    }
    return false;
  }

  // 在精确字符区间节点前/后执行「零长度插入」，绝不修改原文本其余任何字符
  function promptEditInsertAtSpan(source, anchor, rawToken, protectedRanges = []) {
    const text = String(source ?? '');
    const check = promptEditValidateSafeToken(rawToken);
    if (!check.ok) return { ok: false, reason: check.reason, nextText: text };
    if (!anchor || !Number.isInteger(anchor.rawStart) || !Number.isInteger(anchor.rawEnd)) {
      return { ok: false, reason: '锚点无效，请重新点击词块选择插入位置', nextText: text };
    }
    const { rawStart, rawEnd, expectedRaw, side = 'after' } = anchor;
    if (rawStart < 0 || rawEnd <= rawStart || rawEnd > text.length) {
      return { ok: false, reason: '提示词内容已变化，请重新选择插入位置', nextText: text };
    }
    if (typeof expectedRaw === 'string' && text.slice(rawStart, rawEnd) !== expectedRaw) {
      return { ok: false, reason: '原提示词已变化，为防插错位置已取消，请重新选点', nextText: text };
    }
    if (anchor.type && ['var', 'dialogue', 'meta'].includes(anchor.type)) {
      return { ok: false, reason: '变量或台词内部不可拆分插入，请改选普通词块或段首/段尾', nextText: text };
    }

    const tok = check.token;
    let offset = side === 'before' ? rawStart : rawEnd;
    if (promptEditIsOffsetProtected(offset, protectedRanges)) {
      return { ok: false, reason: '目标位置位于受保护区间内，已拒绝插入', nextText: text };
    }

    let insertion = '';
    let insertedStart = offset;
    if (side === 'before') {
      const left = text.slice(0, offset);
      const needLeadSpace = left.length > 0 && !/[\s:,(\[{]$/.test(left);
      const lead = needLeadSpace ? ' ' : '';
      insertion = `${lead}${tok}, `;
      insertedStart = offset + lead.length;
    } else {
      const right = text.slice(offset);
      const rightComma = right.match(/^[ \t]*[,，]/);
      if (rightComma) {
        // 紧跟在已有逗号之后插入，保持原逗号与后文完好
        const lead = ', ';
        insertion = `${lead}${tok}`;
        insertedStart = offset + lead.length;
      } else {
        const lead = ', ';
        const needTrailSpace = right.length > 0 && !/^[\s|,;，；.\n:\]}]/.test(right);
        const trail = needTrailSpace ? ' ' : (/^\|\s*centers\b/i.test(right) ? ' ' : '');
        insertion = `${lead}${tok}${trail}`;
        insertedStart = offset + lead.length;
      }
    }

    const nextText = text.slice(0, offset) + insertion + text.slice(offset);
    return {
      ok: true,
      offset,
      insertion,
      nextText,
      insertedStart,
      insertedEnd: insertedStart + tok.length,
      insertedRaw: tok,
      reason: '',
    };
  }

  // 在分段段首或安全段尾（自动落在 | centers: 和 Text: 台词之前）执行零长度插入
  function promptEditInsertAtSectionEdge(source, sectionBounds, rawToken, edge = 'end', protectedRanges = []) {
    const text = String(source ?? '');
    const check = promptEditValidateSafeToken(rawToken);
    if (!check.ok) return { ok: false, reason: check.reason, nextText: text };
    const bStart = Math.max(0, Math.min(text.length, Number(sectionBounds?.bodyStart) || 0));
    const bEnd = Math.max(bStart, Math.min(text.length, Number(sectionBounds?.safeEnd ?? sectionBounds?.bodyEnd ?? text.length)));
    const tok = check.token;
    const slice = text.slice(bStart, bEnd);
    const trimmedSlice = slice.trim();

    if (edge === 'start') {
      const leadWsLen = slice.length - slice.trimStart().length;
      const offset = bStart + leadWsLen;
      if (promptEditIsOffsetProtected(offset, protectedRanges)) {
        return { ok: false, reason: '段首处于受保护区间内，已拒绝插入', nextText: text };
      }
      const left = text.slice(0, offset);
      const lead = (left.length > 0 && /:$/.test(left)) ? ' ' : '';
      const right = text.slice(offset);
      const needTrailComma = Boolean(trimmedSlice) || /^(?:Text\s*:|speech\s+bubble)/i.test(right.trimStart());
      const trail = needTrailComma ? ', ' : (/^\|\s*centers\b/i.test(right) ? ' ' : '');
      const insertion = `${lead}${tok}${trail}`;
      const insertedStart = offset + lead.length;
      const nextText = text.slice(0, offset) + insertion + text.slice(offset);
      return {
        ok: true,
        offset,
        insertion,
        nextText,
        insertedStart,
        insertedEnd: insertedStart + tok.length,
        insertedRaw: tok,
        reason: '',
      };
    }

    // edge === 'end': 落在安全正文区最后一个非空白字符之后（centers / Text: 之前）
    const trailWsLen = slice.length - slice.trimEnd().length;
    const offset = bEnd - trailWsLen;
    if (promptEditIsOffsetProtected(offset, protectedRanges)) {
      return { ok: false, reason: '段尾处于受保护区间内，已拒绝插入', nextText: text };
    }
    const leftTrim = text.slice(bStart, offset).trimEnd();
    const hasLeftContent = leftTrim.length > 0;
    const endsWithSep = /[,，;；:.]\s*$/.test(leftTrim);
    const lead = !hasLeftContent
      ? ((offset > 0 && /:$/.test(text.slice(0, offset))) ? ' ' : '')
      : (endsWithSep ? ' ' : ', ');
    const right = text.slice(offset);
    const needTrailComma = right.length > 0 && /^(?:Text\s*:|speech\s+bubble)/i.test(right.trimStart());
    const needTrailSpace = !needTrailComma && right.length > 0 && !/^[\s,;，；.\n]/.test(right);
    const trail = needTrailComma ? ', ' : (needTrailSpace ? ' ' : '');
    const insertion = `${lead}${tok}${trail}`;
    const insertedStart = offset + lead.length;
    const nextText = text.slice(0, offset) + insertion + text.slice(offset);
    return {
      ok: true,
      offset,
      insertion,
      nextText,
      insertedStart,
      insertedEnd: insertedStart + tok.length,
      insertedRaw: tok,
      reason: '',
    };
  }

  // 安全剥离选区文本用于「收进积木」，自动整理切口处多余逗号并返回原位 anchorOffset
  function promptEditExtractSelection(source, selStart, selEnd) {
    const text = String(source ?? '');
    if (!text.trim()) return { ok: false, extracted: '', nextSource: text, anchorOffset: 0, atHead: true, atTail: true };
    const hasRange = Number.isInteger(selStart) && Number.isInteger(selEnd) && selStart >= 0 && selEnd > selStart && selEnd <= text.length;
    if (!hasRange) {
      const whole = text.trim();
      return whole
        ? { ok: true, extracted: whole, nextSource: '', anchorOffset: 0, cutStart: 0, cutEnd: text.length, atHead: true, atTail: true }
        : { ok: false, extracted: '', nextSource: text, anchorOffset: 0, atHead: true, atTail: true };
    }
    let innerS = selStart;
    let innerE = selEnd;
    while (innerS < innerE && /[\s,，]/.test(text[innerS])) innerS++;
    while (innerE > innerS && /[\s,，]/.test(text[innerE - 1])) innerE--;
    const extracted = text.slice(innerS, innerE).trim();
    if (!extracted) return { ok: false, extracted: '', nextSource: text, anchorOffset: 0, atHead: false, atTail: false };

    let cutS = innerS;
    let cutE = innerE;
    const right = text.slice(cutE);
    const left = text.slice(0, cutS);
    const rc = right.match(/^[ \t]*[,，][ \t]*/);
    if (rc) cutE += rc[0].length;
    else {
      const lc = left.match(/[ \t]*[,，][ \t]*$/);
      if (lc) cutS -= lc[0].length;
    }
    const joined = text.slice(0, cutS) + text.slice(cutE);
    const leadMatch = joined.match(/^(?:[ \t]*[,，][ \t]*|\s)+/);
    const leadStrip = leadMatch ? leadMatch[0].length : 0;
    const nextSource = joined
      .slice(leadStrip)
      .replace(/(?:[ \t]*[,，][ \t]*|\s)+$/g, '');
    const anchorOffset = Math.max(0, Math.min(nextSource.length, cutS - leadStrip));
    return {
      ok: true,
      extracted,
      nextSource,
      anchorOffset,
      cutStart: cutS,
      cutEnd: cutE,
      atHead: anchorOffset === 0,
      atTail: anchorOffset >= nextSource.length,
    };
  }
