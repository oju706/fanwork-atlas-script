  // ==================== 共享中英词典：仅前端界面展示中文释义，绝不发送给生图/绿灯 (eggs/tag-zh-dict.js) ====================
  const TAG_ZH_DB_NAME = 'ST_Fanwork_TagZh_DB_v1';
  const TAG_ZH_DB_VER = 1;
  const TAG_ZH_STORE = 'kv';
  const TAG_ZH_DICT_KEY = 'tag_zh_dict_v1';
  const DEFAULT_TAG_ZH_URL = 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/dict/tag_zh_dict.json.gz';

  let tagZhDict = null; // { d: {...}, a: {...}, updatedAt: number }
  let tagZhLoadingPromise = null;
  let tagZhLastError = '';
  const tagZhListeners = new Set();

  function tagZhOnReady(cb) {
    if (typeof cb !== 'function') return () => {};
    tagZhListeners.add(cb);
    return () => { tagZhListeners.delete(cb); };
  }
  function tagZhNotifyReady() {
    for (const cb of Array.from(tagZhListeners)) {
      try { cb(tagZhDict); } catch {}
    }
  }

  function tagZhOpenDb() {
    return new Promise((resolve, reject) => {
      try {
        const req = topWin.indexedDB.open(TAG_ZH_DB_NAME, TAG_ZH_DB_VER);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(TAG_ZH_STORE)) db.createObjectStore(TAG_ZH_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('TagZh IDB open failed'));
      } catch (e) { reject(e); }
    });
  }

  async function tagZhIdbGet() {
    try {
      const db = await tagZhOpenDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(TAG_ZH_STORE, 'readonly');
        const req = tx.objectStore(TAG_ZH_STORE).get(TAG_ZH_DICT_KEY);
        req.onsuccess = () => { try { db.close(); } catch {} resolve(req.result || null); };
        req.onerror = () => { try { db.close(); } catch {} resolve(null); };
      });
    } catch { return null; }
  }

  async function tagZhIdbPut(payload) {
    try {
      const db = await tagZhOpenDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(TAG_ZH_STORE, 'readwrite');
        tx.objectStore(TAG_ZH_STORE).put(payload, TAG_ZH_DICT_KEY);
        tx.oncomplete = () => { try { db.close(); } catch {} resolve(); };
        tx.onerror = () => { try { db.close(); } catch {} reject(tx.error); };
      });
    } catch {}
  }

  function tagZhNormKey(raw) {
    return String(raw || '')
      .toLowerCase()
      .replace(/\\/g, '')
      .replace(/_/g, ' ')
      .replace(/\s*\(\s*/g, ' (')
      .replace(/\s*\)\s*/g, ') ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function tagZhStripWrapper(rawAtom) {
    let s = String(rawAtom || '').trim();
    let weight = 1;
    const wm = s.match(/^(-?\d+(?:\.\d+)?)::(.*?)(?:::)?$/);
    if (wm) {
      const w = parseFloat(wm[1]);
      if (Number.isFinite(w)) weight = w;
      s = wm[2].trim();
    }
    while ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
      s = s.slice(1, -1).trim();
    }
    return { inner: s, weight };
  }

  function tagZhEnsureLoaded(forceRefresh = false) {
    if (tagZhDict && !forceRefresh) return Promise.resolve(tagZhDict);
    if (tagZhLoadingPromise && !forceRefresh) return tagZhLoadingPromise;
    tagZhLastError = '';
    tagZhLoadingPromise = (async () => {
      try {
        if (!forceRefresh) {
          const cached = await tagZhIdbGet();
          if (cached && cached.d && typeof cached.d === 'object') {
            tagZhDict = cached;
            tagZhNotifyReady();
            return tagZhDict;
          }
        }
        const dictUrl = (eggCfg && typeof eggCfg.cloudIndexUrl === 'string' && /\/index\.json/i.test(eggCfg.cloudIndexUrl))
          ? eggCfg.cloudIndexUrl.replace(/\/index\.json(?:\?.*)?$/i, '/dict/tag_zh_dict.json.gz')
          : DEFAULT_TAG_ZH_URL;
        const { res } = await eggFetchWithFallback(dictUrl);
        const ab = await res.arrayBuffer();
        const bytes = await eggDecompressStream(new Uint8Array(ab), 'gzip');
        const parsed = JSON.parse(new TextDecoder('utf-8').decode(bytes));
        if (!parsed || typeof parsed !== 'object' || !parsed.d) {
          throw new Error('词典格式异常');
        }
        tagZhDict = {
          d: parsed.d || {},
          a: parsed.a || {},
          updatedAt: Date.now(),
        };
        await tagZhIdbPut(tagZhDict);
        tagZhNotifyReady();
        return tagZhDict;
      } catch (e) {
        tagZhLastError = e && e.message ? e.message : String(e);
        return tagZhDict;
      } finally {
        tagZhLoadingPromise = null;
      }
    })();
    return tagZhLoadingPromise;
  }

  function tagZhGetStatus() {
    if (tagZhDict) {
      const dLen = Object.keys(tagZhDict.d || {}).length;
      const aLen = Object.keys(tagZhDict.a || {}).length;
      return { ready: true, loading: Boolean(tagZhLoadingPromise), count: dLen + aLen, dictCount: dLen, aiCount: aLen, error: tagZhLastError };
    }
    return { ready: false, loading: Boolean(tagZhLoadingPromise), count: 0, dictCount: 0, aiCount: 0, error: tagZhLastError };
  }

  // 解析单个英文原子词条对应的中文释义（仅用于前端 UI 展示，绝不用于发送提示词）
  function tagZhLookup(rawAtom) {
    const raw = String(rawAtom || '').trim();
    const { inner, weight } = tagZhStripWrapper(raw);
    let prefixLabel = '';
    let lookupText = inner;
    const pm = inner.match(/^(target|source|mutual)#(.+)$/i);
    if (pm) {
      const p = pm[1].toLowerCase();
      prefixLabel = p === 'target' ? '被作用·' : (p === 'source' ? '主动·' : '双人互动·');
      lookupText = pm[2].trim();
    }
    const norm = tagZhNormKey(lookupText);
    let zh = '';
    let isAi = false;
    if (tagZhDict && norm) {
      if (Object.prototype.hasOwnProperty.call(tagZhDict.d, norm)) {
        zh = tagZhDict.d[norm];
      } else if (Object.prototype.hasOwnProperty.call(tagZhDict.a, norm)) {
        zh = tagZhDict.a[norm];
        isAi = true;
      }
    }
    return {
      raw,
      inner,
      norm,
      weight,
      zh: zh ? (prefixLabel + zh) : '',
      isAi,
    };
  }

  // 按 NAI 权重块 / 花括号安全切分英文提示词为原子词条（便于摸鱼台胶囊增删调权与中文释义渲染）
  function tagZhSplitTokens(promptStr) {
    const s = String(promptStr || '').replace(/\r\n/g, '\n').replace(/\n/g, ',');
    const out = [];
    let i = 0;
    const len = s.length;
    function collect(stopMode, inheritedWeight, depth) {
      let buf = '';
      const pushAtom = () => {
        const t = buf.trim();
        buf = '';
        if (!t) return;
        const raw = (inheritedWeight && Math.abs(inheritedWeight - 1) > 0.01)
          ? `${inheritedWeight}::${t}::`
          : t;
        out.push({ raw, inner: t, weight: inheritedWeight || 1 });
      };
      if (depth > 32) {
        const rest = s.slice(i).trim();
        i = len;
        if (rest) out.push({ raw: rest, inner: rest, weight: inheritedWeight || 1 });
        return;
      }
      while (i < len) {
        if (stopMode === 'weight' && s[i] === ':' && s[i + 1] === ':') { pushAtom(); i += 2; return; }
        if (stopMode === 'brace' && s[i] === '}') { pushAtom(); i++; return; }
        if (stopMode === 'bracket' && s[i] === ']') { pushAtom(); i++; return; }
        if (buf.trim() === '') {
          const wm = s.slice(i).match(/^(-?\d+(?:\.\d+)?)::/);
          if (wm) {
            i += wm[0].length;
            const w = parseFloat(wm[1]);
            collect('weight', Number.isFinite(w) ? w : 1, depth + 1);
            continue;
          }
        }
        if (s[i] === '{') { if (buf.trim()) pushAtom(); i++; collect('brace', inheritedWeight || 1, depth + 1); continue; }
        if (s[i] === '[') { if (buf.trim()) pushAtom(); i++; collect('bracket', inheritedWeight || 1, depth + 1); continue; }
        if (s[i] === ':' && s[i + 1] === ':') { pushAtom(); i += 2; continue; }
        if (s[i] === '}' || s[i] === ']') { pushAtom(); i++; continue; }
        if (s[i] === ',' || s[i] === '，') { pushAtom(); i++; continue; }
        buf += s[i];
        i++;
      }
      pushAtom();
    }
    collect('root', 1, 0);
    return out;
  }

  function tagZhRenderPillsHtml(promptStr, maxItems = 48) {
    const toks = tagZhSplitTokens(promptStr);
    if (!toks.length) return '';
    const slice = toks.slice(0, maxItems);
    const pills = slice.map((tk) => {
      const info = tagZhLookup(tk.raw);
      const wBadge = (Math.abs(info.weight - 1) > 0.01) ? `<span style="opacity:.75;font-size:9.5px;margin-left:2px;">×${info.weight}</span>` : '';
      if (info.zh) {
        const dashStyle = info.isAi ? 'border-bottom:1px dashed rgba(100,116,139,.6);' : '';
        return `<span class="fg-egg-tag" title="${escapeHtml(tk.raw)}${info.isAi ? '（AI补全释义，仅供参考，绝不发送）' : '（词典释义，绝不发送）'}"><span style="${dashStyle}">${escapeHtml(info.zh)}</span>${wBadge} <span style="opacity:.55;font-size:9.5px;">${escapeHtml(info.inner)}</span></span>`;
      }
      return `<span class="fg-egg-tag" title="原英文标签">${escapeHtml(tk.raw)}</span>`;
    }).join('');
    const more = toks.length > maxItems ? `<span class="fg-egg-tag" style="opacity:.65;">+${toks.length - maxItems} 词...</span>` : '';
    return pills + more;
  }

  // ---- 8,420 条分类去重高频 Danbooru 通用积木词库（ffdkj MIT，仅 142KB gzip） ----
  const TAG_BANK_KEY = 'danbooru_tags_curated_v1';
  const DEFAULT_TAG_BANK_URL = 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/dict/danbooru_tags_curated.json.gz';
  let tagBankData = null; // { categories: string[], tags: Array<[en, zh, catIdx, postCount]> }
  let tagBankLoadingPromise = null;
  let tagBankLastError = '';
  const tagBankListeners = new Set();

  function tagBankOnReady(cb) {
    if (typeof cb !== 'function') return () => {};
    tagBankListeners.add(cb);
    return () => { tagBankListeners.delete(cb); };
  }

  async function tagBankIdbGet() {
    try {
      const db = await tagZhOpenDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(TAG_ZH_STORE, 'readonly');
        const req = tx.objectStore(TAG_ZH_STORE).get(TAG_BANK_KEY);
        req.onsuccess = () => { try { db.close(); } catch {} resolve(req.result || null); };
        req.onerror = () => { try { db.close(); } catch {} resolve(null); };
      });
    } catch { return null; }
  }

  async function tagBankIdbPut(payload) {
    try {
      const db = await tagZhOpenDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(TAG_ZH_STORE, 'readwrite');
        tx.objectStore(TAG_ZH_STORE).put(payload, TAG_BANK_KEY);
        tx.oncomplete = () => { try { db.close(); } catch {} resolve(); };
        tx.onerror = () => { try { db.close(); } catch {} reject(tx.error); };
      });
    } catch {}
  }

  function tagBankEnsureLoaded(forceRefresh = false) {
    if (tagBankData && !forceRefresh) return Promise.resolve(tagBankData);
    if (tagBankLoadingPromise && !forceRefresh) return tagBankLoadingPromise;
    tagBankLastError = '';
    tagBankLoadingPromise = (async () => {
      try {
        if (!forceRefresh) {
          const cached = await tagBankIdbGet();
          if (cached && Array.isArray(cached.tags) && cached.tags.length) {
            tagBankData = cached;
            for (const cb of Array.from(tagBankListeners)) { try { cb(tagBankData); } catch {} }
            return tagBankData;
          }
        }
        const bankUrl = (eggCfg && typeof eggCfg.cloudIndexUrl === 'string' && /\/index\.json/i.test(eggCfg.cloudIndexUrl))
          ? eggCfg.cloudIndexUrl.replace(/\/index\.json(?:\?.*)?$/i, '/dict/danbooru_tags_curated.json.gz')
          : DEFAULT_TAG_BANK_URL;
        const { res } = await eggFetchWithFallback(bankUrl);
        const ab = await res.arrayBuffer();
        const bytes = await eggDecompressStream(new Uint8Array(ab), 'gzip');
        const parsed = JSON.parse(new TextDecoder('utf-8').decode(bytes));
        if (!parsed || !Array.isArray(parsed.tags)) throw new Error('分类标签库格式异常');
        tagBankData = parsed;
        await tagBankIdbPut(tagBankData);
        for (const cb of Array.from(tagBankListeners)) { try { cb(tagBankData); } catch {} }
        return tagBankData;
      } catch (e) {
        tagBankLastError = e && e.message ? e.message : String(e);
        return tagBankData;
      } finally {
        tagBankLoadingPromise = null;
      }
    })();
    return tagBankLoadingPromise;
  }

  function tagBankGetStatus() {
    return {
      ready: Boolean(tagBankData && Array.isArray(tagBankData.tags)),
      loading: Boolean(tagBankLoadingPromise),
      count: tagBankData && Array.isArray(tagBankData.tags) ? tagBankData.tags.length : 0,
      categories: tagBankData && Array.isArray(tagBankData.categories) ? tagBankData.categories : ['动作/姿势', '表情/眼神', '服装/穿搭', '场景/背景', '镜头/光影', '色色/互动', '道具/饰品', '氛围/特效'],
      error: tagBankLastError,
    };
  }

  function tagBankSearch(query, catIdx = -1, limit = 30) {
    if (!tagBankData || !Array.isArray(tagBankData.tags)) return [];
    const q = String(query || '').trim().toLowerCase();
    const out = [];
    const tags = tagBankData.tags;
    for (let i = 0; i < tags.length && out.length < limit; i++) {
      const it = tags[i]; // [en, zh, catIdx, postCount]
      if (catIdx >= 0 && it[2] !== catIdx) continue;
      if (q && !String(it[1]).toLowerCase().includes(q) && !String(it[0]).toLowerCase().includes(q)) continue;
      out.push(it);
    }
    return out;
  }
