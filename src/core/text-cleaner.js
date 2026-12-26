  // ==================== 酒馆多格式文本清洗与显示名处理 (core/text-cleaner.js) ====================
  // -------------------- 酒馆多格式文本清洗 --------------------
  function cleanTavernText(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let s = raw.replace(/<wardrobe_save>[\s\S]*?<\/wardrobe_save>/gi, ' ');
    s = s.replace(/<(think|thinking|thought|reasoning|cot|scratchpad|antThinking|reflection|inner_thought|thinking_process)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    s = s.replace(/\[(思考|thinking|thought|cot)\][\s\S]*?\[\/\1\]/gi, ' ');
    // 若存在未配对开标签但有闭合 </think> 或 </thinking> 且位于文本前半段，剔除其前部思考残余
    const loneEnd = s.search(/<\/(think|thinking|thought|reasoning|antThinking)\s*>/i);
    if (loneEnd > 0 && loneEnd < s.length * 0.65) {
      const mClose = s.slice(loneEnd).match(/^<\/(think|thinking|thought|reasoning|antThinking)\s*>/i);
      if (mClose) s = s.slice(loneEnd + mClose[0].length);
    }
    s = s.replace(/<\/?(think|thinking|thought|reasoning|cot|scratchpad|antThinking|reflection|inner_thought|thinking_process)\b[^>]*>/gi, ' ');
    s = s.replace(/<(script|style|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    s = s.replace(/<!--[\s\S]*?-->/g, ' ');
    s = s.replace(/<(images|image|UpdateVariable|variable_update|memory|status_block)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    s = s.replace(/```[\s\S]*?```/g, ' ');
    s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
    s = s.replace(/<\/?[a-zA-Z][^>]*>/g, '');
    s = s
      .replace(/&nbsp;/gi, ' ')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&amp;/gi, '&');
    s = s.replace(/[\u200B-\u200D\uFEFF]/g, '');
    s = s.replace(/(\*\*|__|~~|`)/g, '');
    s = s.replace(/\*([^\n*]{1,24})\*/g, '$1');
    s = s.replace(/[ \t\r]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    return s;
  }

  function cleanDisplayCharName(name) {
    return String(name || '').replace(/\s*\([a-z0-9_:\-/!&.]+(?:\s*\([^)]*\))?\)\s*$/i, '').trim() || String(name || '');
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

