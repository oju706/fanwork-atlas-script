  // ==================== 共享中英词典：仅前端界面展示中文释义，绝不发送给生图/绿灯 (eggs/tag-zh-dict.js) ====================
  const TAG_ZH_DB_NAME = 'ST_Fanwork_TagZh_DB_v1';
  const TAG_ZH_DB_VER = 1;
  const TAG_ZH_STORE = 'kv';
  const TAG_ZH_DICT_KEY = 'tag_zh_dict_v1';
  const TAG_ZH_SYNC_META_KEY = 'tag_zh_sync_meta_v1';
  const DEFAULT_TAG_ZH_URL = 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/dict/tag_zh_dict.json.gz';
  const DEFAULT_TAG_ZH_META_URL = 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/dict/tag_zh_meta.json';

  let tagZhDict = null; // { d: {...}, a: {...}, updatedAt: number }
  let tagZhSyncMeta = null; // { schema: 1, source: 'cloud'|'manual', sourceKey, publishedAt, codexRelease, dict, bank, fingerprint, syncedAt }
  let tagZhLastRemoteCheck = null; // { status, label, badgeCls, note, checkedAt }
  let tagZhLoadingPromise = null;
  let tagZhLastError = '';
  const tagZhListeners = new Set();

  function tagZhGetCloudBaseKey() {
    const raw = (typeof eggCfg !== 'undefined' && eggCfg && typeof eggCfg.cloudIndexUrl === 'string' && eggCfg.cloudIndexUrl.trim())
      ? eggCfg.cloudIndexUrl.trim()
      : 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/index.json';
    return raw.replace(/\?.*$/, '').replace(/\/index\.json$/i, '').replace(/\/+$/, '').toLowerCase();
  }

  function tagZhResolveCloudUrl(relPath, fallbackUrl) {
    if (typeof eggCfg !== 'undefined' && eggCfg && typeof eggCfg.cloudIndexUrl === 'string' && /\/index\.json/i.test(eggCfg.cloudIndexUrl)) {
      return eggCfg.cloudIndexUrl.replace(/\/index\.json(?:\?.*)?$/i, `/${relPath.replace(/^\/+/, '')}`);
    }
    return fallbackUrl;
  }

  function tagZhBuildSyncFingerprint(meta) {
    if (!meta || typeof meta !== 'object') return '';
    const updatedAt = String(meta.updatedAt || meta.publishedAt || '').trim();
    const codexRelease = String(meta.codexRelease || '').trim();
    const dictCount = Number(meta.totalTranslated ?? meta.dict?.count) || 0;
    const dictBytes = Number(meta.gzipBytes ?? meta.dict?.gzipBytes) || 0;
    const bankObj = meta.curatedTagBank || meta.bank || {};
    const bankSchema = Number(bankObj.schema) || 0;
    const bankCount = Number(bankObj.count) || 0;
    const bankBytes = Number(bankObj.gzipBytes) || 0;
    if (!updatedAt && !codexRelease && !dictCount && !bankCount) return '';
    return [updatedAt, codexRelease, dictCount, dictBytes, bankSchema, bankCount, bankBytes].join('|');
  }

  function tagZhNormalizeRemoteMeta(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('远端词典元数据格式异常');
    }
    const bankObj = (raw.curatedTagBank && typeof raw.curatedTagBank === 'object') ? raw.curatedTagBank : {};
    const normalized = {
      schema: Number(raw.schema) || 1,
      updatedAt: String(raw.updatedAt || '').trim(),
      codexRelease: String(raw.codexRelease || '').trim(),
      totalTranslated: Number(raw.totalTranslated) || 0,
      gzipBytes: Number(raw.gzipBytes) || 0,
      curatedTagBank: {
        schema: Number(bankObj.schema) || 0,
        count: Number(bankObj.count) || 0,
        gzipBytes: Number(bankObj.gzipBytes) || 0,
      },
    };
    normalized.fingerprint = tagZhBuildSyncFingerprint(normalized);
    if (!normalized.fingerprint) throw new Error('远端词典元数据缺少版本字段');
    return normalized;
  }

  async function tagZhFetchRemoteMeta() {
    const metaUrl = tagZhResolveCloudUrl('dict/tag_zh_meta.json', DEFAULT_TAG_ZH_META_URL);
    const { res } = await eggFetchWithFallback(metaUrl);
    const parsed = JSON.parse(new TextDecoder('utf-8').decode(new Uint8Array(await res.arrayBuffer())));
    return tagZhNormalizeRemoteMeta(parsed);
  }

  function tagZhGetDictCounts(dictObj) {
    if (!dictObj || typeof dictObj !== 'object') return { hasDict: false, dCount: 0, aCount: 0, total: 0 };
    if (dictObj.colV1 === 1 && Array.isArray(dictObj.enCols) && Array.isArray(dictObj.zhCols)) {
      const total = dictObj.enCols.length;
      const dCount = Math.min(total, Math.max(0, Number(dictObj.dCount) || 0));
      const aCount = Math.max(0, total - dCount);
      return { hasDict: dCount > 0 || total > 0, dCount, aCount, total };
    }
    if (dictObj.d && typeof dictObj.d === 'object' && !Array.isArray(dictObj.d)) {
      const dCount = Object.keys(dictObj.d).length;
      const aCount = (dictObj.a && typeof dictObj.a === 'object' && !Array.isArray(dictObj.a)) ? Object.keys(dictObj.a).length : 0;
      return { hasDict: dCount > 0, dCount, aCount, total: dCount + aCount };
    }
    return { hasDict: false, dCount: 0, aCount: 0, total: 0 };
  }

  function tagZhEvaluateDictStatus({
    localDict = null,
    localBank = null,
    syncMeta = null,
    remoteMeta = null,
    remoteError = '',
    sourceKey = '',
  } = {}) {
    const dictCounts = tagZhGetDictCounts(localDict);
    const hasDict = dictCounts.hasDict;
    const hasBank = Boolean(localBank && Array.isArray(localBank.tags) && localBank.tags.length > 0);
    if (!hasDict && !hasBank) {
      return { status: 'unloaded', label: '未下载', badgeCls: 'warn', note: '词典未下载' };
    }
    if (!hasDict || !hasBank) {
      return { status: 'partial', label: '部分可用', badgeCls: 'warn', note: '词典未完整下载' };
    }
    if (!tagBankHasSrcCode(localBank)) {
      return { status: 'upgradeable', label: '可升级', badgeCls: 'up', note: '词典可升级至新版（含法典/D站标记）' };
    }
    if (syncMeta && syncMeta.source === 'manual') {
      return { status: 'manual', label: '本地导入', badgeCls: 'ok', note: '词典为本地导入，保留当前版本' };
    }
    if (remoteError || !remoteMeta || !remoteMeta.fingerprint) {
      return { status: 'local_only', label: '本地可用', badgeCls: 'ok', note: remoteError ? '词典远端检查失败（本地可用）' : '词典本地可用' };
    }

    const curSource = String(sourceKey || tagZhGetCloudBaseKey()).toLowerCase();
    const trustedCloud = Boolean(
      syncMeta
      && syncMeta.source === 'cloud'
      && syncMeta.fingerprint
      && (!syncMeta.sourceKey || String(syncMeta.sourceKey).toLowerCase() === curSource),
    );

    if (!trustedCloud) {
      const localDictCount = dictCounts.total;
      const localBankCount = localBank.tags.length;
      const localBankSchema = Number(localBank.schema) || 0;
      const remoteBank = remoteMeta.curatedTagBank || {};
      const clearlyOlder = (remoteBank.schema > 0 && localBankSchema > 0 && remoteBank.schema > localBankSchema)
        || (remoteMeta.totalTranslated > 0 && localDictCount !== remoteMeta.totalTranslated)
        || (remoteBank.count > 0 && localBankCount !== remoteBank.count);
      if (clearlyOlder) {
        return { status: 'outdated', label: '有更新', badgeCls: 'up', note: `词典有新版 (${remoteMeta.updatedAt || '最新'})` };
      }
      return { status: 'unverified_local', label: '本地可用', badgeCls: 'ok', note: '本地词典可用，同步一次后即可准确检测新版' };
    }

    const isoRe = /^\d{4}-\d{2}-\d{2}$/;
    if (isoRe.test(remoteMeta.updatedAt) && isoRe.test(String(syncMeta.publishedAt || '')) && remoteMeta.updatedAt < syncMeta.publishedAt) {
      return { status: 'local_newer', label: '本地较新', badgeCls: 'ok', note: `本机词典 (${syncMeta.publishedAt}) 新于当前镜像` };
    }
    if (syncMeta.fingerprint === remoteMeta.fingerprint) {
      return { status: 'latest', label: '已最新', badgeCls: 'ok', note: '' };
    }
    return { status: 'outdated', label: '有更新', badgeCls: 'up', note: `词典有新版 (${remoteMeta.updatedAt || '最新'})` };
  }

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

  async function tagZhIdbGet(key) {
    try {
      const db = await tagZhOpenDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(TAG_ZH_STORE, 'readonly');
        const req = tx.objectStore(TAG_ZH_STORE).get(key);
        req.onsuccess = () => { try { db.close(); } catch {} resolve(req.result || null); };
        req.onerror = () => { try { db.close(); } catch {} resolve(null); };
      });
    } catch { return null; }
  }

  async function tagZhIdbPutMany(entries) {
    let db;
    try {
      db = await tagZhOpenDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(TAG_ZH_STORE, 'readwrite');
        const store = tx.objectStore(TAG_ZH_STORE);
        for (const [k, v] of entries) {
          store.put(v, k);
        }
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error || new Error('TagZh IDB tx aborted'));
        tx.onerror = () => reject(tx.error || new Error('TagZh IDB tx error'));
      });
      return true;
    } catch {
      return false;
    } finally {
      if (db) db.close();
    }
  }

  async function tagZhIdbPut(key, payload) {
    return tagZhIdbPutMany([[key, payload]]);
  }

  async function tagZhReadJson(buffer) {
    const bytes = new Uint8Array(buffer);
    const plain = bytes[0] === 0x1f && bytes[1] === 0x8b
      ? await eggDecompressStream(bytes, 'gzip')
      : bytes;
    return JSON.parse(new TextDecoder('utf-8').decode(plain));
  }

  function tagZhSerializeDictForIdb(dict) {
    if (!dict || typeof dict !== 'object') return dict;
    if (dict.colV1 === 1 && Array.isArray(dict.enCols) && Array.isArray(dict.zhCols)) {
      return {
        colV1: 1,
        enCols: dict.enCols,
        zhCols: dict.zhCols,
        dCount: dict.dCount,
        aCount: dict.aCount,
        updatedAt: dict.updatedAt || Date.now(),
      };
    }
    return dict;
  }

  function tagZhCreateColumnarDict(enCols, zhCols, dCount, aCount, updatedAt) {
    const count = enCols.length;
    const lookupIdx = new Map();
    for (let i = 0; i < count; i++) {
      const nk = tagZhNormKey(enCols[i]);
      if (nk && !lookupIdx.has(nk)) lookupIdx.set(nk, i);
    }
    return {
      colV1: 1,
      enCols,
      zhCols,
      dCount,
      aCount,
      count,
      updatedAt: updatedAt || Date.now(),
      lookupIdx,
      _gramIdx: null,
    };
  }

  function tagZhParseDictionary(parsed) {
    if (
      parsed &&
      parsed.colV1 === 1 &&
      Array.isArray(parsed.enCols) &&
      Array.isArray(parsed.zhCols) &&
      parsed.enCols.length === parsed.zhCols.length
    ) {
      if (parsed.lookupIdx instanceof Map) return parsed;
      const total = parsed.enCols.length;
      const dCnt = Math.min(total, Math.max(0, Number(parsed.dCount) || 0));
      return tagZhCreateColumnarDict(parsed.enCols, parsed.zhCols, dCnt, Math.max(0, total - dCnt), parsed.updatedAt);
    }
    const isMap = (value) => value && typeof value === 'object' && !Array.isArray(value);
    if (!isMap(parsed?.d) || (parsed.a != null && !isMap(parsed.a))) {
      throw new Error('中英词典格式异常');
    }
    const dKeys = Object.keys(parsed.d);
    const aObj = parsed.a || {};
    const aKeys = Object.keys(aObj);
    const dCount = dKeys.length;
    const aCount = aKeys.length;
    const total = dCount + aCount;
    const enCols = new Array(total);
    const zhCols = new Array(total);
    for (let i = 0; i < dCount; i++) {
      const k = dKeys[i];
      enCols[i] = k;
      zhCols[i] = String(parsed.d[k] || '');
    }
    for (let j = 0; j < aCount; j++) {
      const k = aKeys[j];
      enCols[dCount + j] = k;
      zhCols[dCount + j] = String(aObj[k] || '');
    }
    return tagZhCreateColumnarDict(enCols, zhCols, dCount, aCount, parsed.updatedAt);
  }

  function tagZhEnsure2GramIndex(dict) {
    if (!dict || dict.colV1 !== 1) return null;
    if (dict._gramIdx) return dict._gramIdx;
    const n = dict.enCols.length;
    const normEnCols = new Array(n);
    const zhLowCols = new Array(n);
    const enBg = new Map();
    const enCh1 = new Map();
    const zhBg = new Map();
    const zhCh1 = new Map();
    const pushUniqueLast = (map, key, idx) => {
      let arr = map.get(key);
      if (!arr) { arr = []; map.set(key, arr); }
      if (arr.length === 0 || arr[arr.length - 1] !== idx) arr.push(idx);
    };
    for (let i = 0; i < n; i++) {
      const nk = tagZhNormKey(dict.enCols[i]);
      const zl = String(dict.zhCols[i] || '').toLowerCase();
      normEnCols[i] = nk;
      zhLowCols[i] = zl;
      if (nk.length >= 1) pushUniqueLast(enCh1, nk[0], i);
      if (nk.length >= 2) {
        for (let p = 0; p < nk.length - 1; p++) {
          pushUniqueLast(enBg, nk.slice(p, p + 2), i);
        }
      }
      if (zl.length >= 1) {
        for (let c = 0; c < zl.length; c++) {
          const code = zl.charCodeAt(c);
          if (code >= 0x4e00 && code <= 0x9fff) pushUniqueLast(zhCh1, zl[c], i);
        }
      }
      if (zl.length >= 2) {
        for (let p = 0; p < zl.length - 1; p++) {
          pushUniqueLast(zhBg, zl.slice(p, p + 2), i);
        }
      }
    }
    dict._gramIdx = { normEnCols, zhLowCols, enBg, enCh1, zhBg, zhCh1 };
    return dict._gramIdx;
  }

  function tagZhSearchFast(rawQuery, limit = 36) {
    if (!tagZhDict || tagZhDict.colV1 !== 1) return [];
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return [];
    const isChinese = /[\u4e00-\u9fff]/.test(q);
    const normalizedQuery = tagZhNormKey(q);
    if (!normalizedQuery) return [];
    const gIdx = tagZhEnsure2GramIndex(tagZhDict);
    if (!gIdx) return [];
    const { normEnCols, zhLowCols, enBg, enCh1, zhBg, zhCh1 } = gIdx;
    const dCount = tagZhDict.dCount;
    let candidates = null;

    if (isChinese) {
      if (normalizedQuery.length >= 2) {
        let rarest = null;
        for (let p = 0; p < normalizedQuery.length - 1; p++) {
          const bucket = zhBg.get(normalizedQuery.slice(p, p + 2));
          if (!bucket) return [];
          if (!rarest || bucket.length < rarest.length) rarest = bucket;
        }
        candidates = rarest;
      } else {
        candidates = zhCh1.get(normalizedQuery) || [];
      }
    } else if (normalizedQuery.length >= 2) {
      let rarest = null;
      for (let p = 0; p < normalizedQuery.length - 1; p++) {
        const bucket = enBg.get(normalizedQuery.slice(p, p + 2));
        if (!bucket) return [];
        if (!rarest || bucket.length < rarest.length) rarest = bucket;
      }
      candidates = rarest;
    } else {
      candidates = enCh1.get(normalizedQuery) || [];
    }

    const out = [];
    const maxCollect = Math.max(limit * 4, 96);
    for (let k = 0; k < candidates.length; k++) {
      const i = candidates[k];
      const key = normEnCols[i];
      if (!key) continue;
      const value = isChinese ? zhLowCols[i] : key;
      const baseScore = value === normalizedQuery ? 100 : value.startsWith(normalizedQuery) ? 79 : value.includes(normalizedQuery) ? 50 : 0;
      if (!baseScore) continue;
      const isAi = i >= dCount;
      const bonus = isAi ? 0 : 8;
      out.push({
        en: tagZhDict.enCols[i],
        zh: tagZhDict.zhCols[i],
        norm: key,
        isAi,
        bonus,
        score: baseScore + bonus,
      });
      if (out.length >= maxCollect && baseScore < 79) break;
    }
    return out;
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

  function tagZhHasMatchingOuterPair(str, openCh, closeCh) {
    if (!str || str.length < 2 || str[0] !== openCh || str[str.length - 1] !== closeCh) return false;
    let depth = 0;
    for (let i = 0; i < str.length - 1; i++) {
      if (str[i] === '\\' && i + 1 < str.length) { i++; continue; }
      if (str[i] === openCh) depth++;
      else if (str[i] === closeCh) {
        depth--;
        if (depth <= 0) return false;
      }
    }
    return depth === 1;
  }

  function tagZhStripWrapper(rawAtom) {
    let s = String(rawAtom || '').trim();
    let weight = 1;
    let changed = true;
    while (changed && s) {
      changed = false;
      while (tagZhHasMatchingOuterPair(s, '{', '}') || tagZhHasMatchingOuterPair(s, '[', ']')) {
        s = s.slice(1, -1).trim();
        changed = true;
      }
      const wm = s.match(/^(-?\d+(?:\.\d+)?)::([\s\S]*?)(::)?$/);
      if (wm && (!wm[3] || !wm[2].includes('::'))) {
        const w = parseFloat(wm[1]);
        if (Number.isFinite(w)) weight = w;
        s = wm[2].trim();
        changed = true;
      }
    }
    return { inner: s, weight };
  }

  function tagZhEnsureLoaded(forceRefresh = false) {
    if (tagZhDict && !forceRefresh) return Promise.resolve(tagZhDict);
    if (tagZhLoadingPromise) return tagZhLoadingPromise;
    tagZhLastError = '';
    tagZhLoadingPromise = (async () => {
      try {
        if (!forceRefresh) {
          const cached = await tagZhIdbGet(TAG_ZH_DICT_KEY);
          if (
            (cached?.colV1 === 1 && Array.isArray(cached.enCols) && Array.isArray(cached.zhCols)) ||
            (cached?.d && typeof cached.d === 'object' && !Array.isArray(cached.d))
          ) {
            tagZhDict = tagZhParseDictionary(cached);
            tagZhNotifyReady();
            return tagZhDict;
          }
        }
        const dictUrl = (eggCfg && typeof eggCfg.cloudIndexUrl === 'string' && /\/index\.json/i.test(eggCfg.cloudIndexUrl))
          ? eggCfg.cloudIndexUrl.replace(/\/index\.json(?:\?.*)?$/i, '/dict/tag_zh_dict.json.gz')
          : DEFAULT_TAG_ZH_URL;
        const { res } = await eggFetchWithFallback(dictUrl);
        tagZhDict = tagZhParseDictionary(await tagZhReadJson(await res.arrayBuffer()));
        await tagZhIdbPut(TAG_ZH_DICT_KEY, tagZhSerializeDictForIdb(tagZhDict));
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
      const c = tagZhGetDictCounts(tagZhDict);
      return { ready: true, loading: Boolean(tagZhLoadingPromise), count: c.total, dictCount: c.dCount, aiCount: c.aCount, error: tagZhLastError };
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
      if (tagZhDict.lookupIdx instanceof Map) {
        const hitIdx = tagZhDict.lookupIdx.get(norm);
        if (hitIdx !== undefined) {
          zh = String(tagZhDict.zhCols[hitIdx] || '');
          isAi = hitIdx >= tagZhDict.dCount;
        }
      } else if (tagZhDict.d && Object.prototype.hasOwnProperty.call(tagZhDict.d, norm)) {
        zh = tagZhDict.d[norm];
      } else if (tagZhDict.a && Object.prototype.hasOwnProperty.call(tagZhDict.a, norm)) {
        zh = tagZhDict.a[norm];
        isAi = true;
      }
    }
    if (!zh && tagBankLookupMap && norm && tagBankLookupMap.has(norm)) {
      zh = tagBankLookupMap.get(norm);
    }
    if (!zh && norm && typeof moyutaiLookupAtlasTagZh === 'function') {
      zh = moyutaiLookupAtlasTagZh(norm);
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

  function tagZhRenderPillsHtml(promptStr, maxItems = 48, entryZhMap = null) {
    const toks = tagZhSplitTokens(promptStr);
    if (!toks.length) return '';
    const slice = toks.slice(0, maxItems);
    const hasMap = entryZhMap && typeof entryZhMap === 'object' && !Array.isArray(entryZhMap);
    const pills = slice.map((tk) => {
      const info = tagZhLookup(tk.raw);
      const normK = tagZhNormKey(info.inner || tk.raw);
      const codexZh = hasMap && normK && Object.prototype.hasOwnProperty.call(entryZhMap, normK)
        ? String(entryZhMap[normK] || '').trim()
        : '';
      const finalZh = codexZh || info.zh;
      const wBadge = (Math.abs(info.weight - 1) > 0.01) ? `<span style="opacity:.75;font-size:9.5px;margin-left:2px;">×${info.weight}</span>` : '';
      if (finalZh) {
        const isCodex = Boolean(codexZh);
        const dashStyle = (!isCodex && info.isAi) ? 'border-bottom:1px dashed rgba(100,116,139,.6);' : '';
        const codexTag = isCodex ? `<span style="font-size:9px;padding:0 3px;border-radius:4px;background:var(--fg-brand,#ff2e88);color:var(--fg-brand-tx,#fff);margin-right:3px;font-weight:700;">专译</span>` : '';
        const srcHint = isCodex ? '（法典专属中文释义，绝不发送）' : (info.isAi ? '（AI补全释义，仅供参考，绝不发送）' : '（词典释义，绝不发送）');
        return `<span class="fg-egg-tag" ${isCodex ? 'style="border-color:var(--fg-brand,#ff2e88) !important;"' : ''} title="${escapeHtml(tk.raw)}${srcHint}">${codexTag}<span style="${dashStyle}">${escapeHtml(finalZh)}</span>${wBadge} <span style="opacity:.55;font-size:9.5px;">${escapeHtml(info.inner)}</span></span>`;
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
  let tagBankLookupMap = null;
  let tagBankLoadingPromise = null;

  function tagBankRebuildLookupMap(bank) {
    if (!bank || !Array.isArray(bank.tags)) {
      tagBankLookupMap = null;
      return;
    }
    const map = new Map();
    for (let i = 0; i < bank.tags.length; i++) {
      const it = bank.tags[i];
      if (!Array.isArray(it) || !it[0] || !it[1]) continue;
      const k = tagZhNormKey(it[0]);
      if (k && !map.has(k)) map.set(k, String(it[1]).trim());
    }
    tagBankLookupMap = map;
  }
  let tagBankLastError = '';
  const tagBankListeners = new Set();

  function tagBankOnReady(cb) {
    if (typeof cb !== 'function') return () => {};
    tagBankListeners.add(cb);
    return () => { tagBankListeners.delete(cb); };
  }

  function tagBankNotifyReady() {
    for (const cb of Array.from(tagBankListeners)) {
      try { cb(tagBankData); } catch {}
    }
  }

  function tagBankParseData(parsed) {
    if (!Array.isArray(parsed?.categories) || !parsed.categories.every((cat) => typeof cat === 'string')
      || !Array.isArray(parsed.tags) || !parsed.tags.length
      || !parsed.tags.every((tag) => Array.isArray(tag) && typeof tag[0] === 'string' && tag[0].trim()
        && typeof tag[1] === 'string' && Number.isInteger(tag[2]) && tag[2] >= 0 && tag[2] < parsed.categories.length)) {
      throw new Error('分类标签库格式异常');
    }
    return parsed;
  }

  async function tagZhImportFile(file) {
    let parsed;
    try {
      parsed = await tagZhReadJson(await file.arrayBuffer());
    } catch {
      throw new Error('无法读取词库文件，请选择 JSON 或 JSON.GZ 文件');
    }
    if (Object.prototype.hasOwnProperty.call(parsed || {}, 'd') || (parsed && parsed.colV1 === 1 && Array.isArray(parsed.enCols))) {
      const dict = tagZhParseDictionary(parsed);
      await tagZhLoadingPromise;
      const manualMeta = { schema: 1, source: 'manual', syncedAt: Date.now() };
      const saved = await tagZhIdbPutMany([[TAG_ZH_DICT_KEY, tagZhSerializeDictForIdb(dict)], [TAG_ZH_SYNC_META_KEY, manualMeta]]);
      tagZhDict = dict;
      tagZhSyncMeta = manualMeta;
      tagZhLastRemoteCheck = { status: 'manual', label: '本地导入', badgeCls: 'ok', note: '词典为本地导入，保留当前版本', checkedAt: Date.now() };
      tagZhLastError = '';
      tagZhNotifyReady();
      return { label: '中英词典', count: tagZhGetStatus().count, saved };
    }
    if (Array.isArray(parsed?.tags)) {
      const bank = tagBankParseData(parsed);
      await tagBankLoadingPromise;
      const manualMeta = { schema: 1, source: 'manual', syncedAt: Date.now() };
      const saved = await tagZhIdbPutMany([[TAG_BANK_KEY, bank], [TAG_ZH_SYNC_META_KEY, manualMeta]]);
      tagBankData = bank;
      tagZhSyncMeta = manualMeta;
      tagZhLastRemoteCheck = { status: 'manual', label: '本地导入', badgeCls: 'ok', note: '词典为本地导入，保留当前版本', checkedAt: Date.now() };
      tagBankRebuildLookupMap(tagBankData);
      tagBankLastError = '';
      tagBankNotifyReady();
      return { label: '分类标签库', count: tagBankGetStatus().count, saved };
    }
    throw new Error('请选择同人图鉴中英词典或分类标签库文件');
  }

  function tagBankHasSrcCode(bank) {
    if (!bank || !Array.isArray(bank.tags) || !bank.tags.length) return false;
    const lim = Math.min(bank.tags.length, 64);
    for (let i = 0; i < lim; i++) {
      const it = bank.tags[i];
      if (Array.isArray(it) && it.length >= 6 && (it[5] === 'c' || it[5] === 'd')) return true;
    }
    return false;
  }

  function tagBankEnsureLoaded(forceRefresh = false) {
    if (tagBankData && !forceRefresh && Number(tagBankData.schema) >= 2 && Array.isArray(tagBankData.subCategories) && tagBankHasSrcCode(tagBankData)) {
      return Promise.resolve(tagBankData);
    }
    if (tagBankLoadingPromise) return tagBankLoadingPromise;
    tagBankLastError = '';
    tagBankLoadingPromise = (async () => {
      try {
        if (!forceRefresh) {
          const cached = await tagZhIdbGet(TAG_BANK_KEY);
          if (cached && Array.isArray(cached.categories) && Array.isArray(cached.tags) && cached.tags.length) {
            tagBankData = cached;
            tagBankRebuildLookupMap(tagBankData);
            tagBankNotifyReady();
            // 若已是最新 16大类×64子类且带 c/d 来源列直接返回；旧版缓存自动继续从云端静默升级
            if (Number(cached.schema) >= 2 && Array.isArray(cached.subCategories) && tagBankHasSrcCode(cached)) {
              return tagBankData;
            }
          }
        }
        const bankUrl = (eggCfg && typeof eggCfg.cloudIndexUrl === 'string' && /\/index\.json/i.test(eggCfg.cloudIndexUrl))
          ? eggCfg.cloudIndexUrl.replace(/\/index\.json(?:\?.*)?$/i, '/dict/danbooru_tags_curated.json.gz')
          : DEFAULT_TAG_BANK_URL;
        const { res } = await eggFetchWithFallback(bankUrl);
        tagBankData = tagBankParseData(await tagZhReadJson(await res.arrayBuffer()));
        tagBankRebuildLookupMap(tagBankData);
        await tagZhIdbPut(TAG_BANK_KEY, tagBankData);
        tagBankNotifyReady();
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
      schema: Number(tagBankData && tagBankData.schema) || 0,
      hasSrcCode: tagBankHasSrcCode(tagBankData),
      categories: tagBankData && Array.isArray(tagBankData.categories) ? tagBankData.categories : ['动作/姿势', '表情/眼神', '服装/穿搭', '场景/背景', '镜头/光影', '色色/互动', '道具/饰品', '氛围/特效'],
      error: tagBankLastError,
    };
  }

  async function tagZhSyncCloudBundle({ fetchRemoteMeta = tagZhFetchRemoteMeta, putMany = tagZhIdbPutMany } = {}) {
    tagZhLastError = '';
    tagBankLastError = '';
    const sourceKey = tagZhGetCloudBaseKey();
    let remoteMeta = null;
    try {
      remoteMeta = await fetchRemoteMeta();
    } catch {
      remoteMeta = null;
    }

    const dictUrl = tagZhResolveCloudUrl('dict/tag_zh_dict.json.gz', DEFAULT_TAG_ZH_URL);
    const bankUrl = tagZhResolveCloudUrl('dict/danbooru_tags_curated.json.gz', DEFAULT_TAG_BANK_URL);

    let nextDict;
    let nextBank;
    let dictGzipBytes = 0;
    let bankGzipBytes = 0;
    try {
      const [dictRes, bankRes] = await Promise.all([
        eggFetchWithFallback(dictUrl),
        eggFetchWithFallback(bankUrl),
      ]);
      const [dictBuf, bankBuf] = await Promise.all([
        dictRes.res.arrayBuffer(),
        bankRes.res.arrayBuffer(),
      ]);
      dictGzipBytes = dictBuf.byteLength;
      bankGzipBytes = bankBuf.byteLength;
      const [dictJson, bankJson] = await Promise.all([
        tagZhReadJson(dictBuf),
        tagZhReadJson(bankBuf),
      ]);
      nextDict = tagZhParseDictionary(dictJson);
      nextBank = tagBankParseData(bankJson);
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      tagZhLastError = msg;
      tagBankLastError = msg;
      throw new Error(`词典同步失败：${msg}`);
    }

    const dictCount = tagZhGetDictCounts(nextDict).total;
    const bankCount = nextBank.tags.length;
    const bankSchema = Number(nextBank.schema) || 0;
    let nextSyncMeta = null;
    if (remoteMeta && remoteMeta.fingerprint) {
      nextSyncMeta = {
        schema: 1,
        source: 'cloud',
        sourceKey,
        publishedAt: remoteMeta.updatedAt || '',
        codexRelease: remoteMeta.codexRelease || '',
        dict: { count: dictCount, gzipBytes: remoteMeta.gzipBytes || dictGzipBytes },
        bank: { schema: bankSchema, count: bankCount, gzipBytes: (remoteMeta.curatedTagBank && remoteMeta.curatedTagBank.gzipBytes) || bankGzipBytes },
        fingerprint: remoteMeta.fingerprint,
        syncedAt: Date.now(),
      };
    }

    const writes = [
      [TAG_ZH_DICT_KEY, tagZhSerializeDictForIdb(nextDict)],
      [TAG_BANK_KEY, nextBank],
    ];
    if (nextSyncMeta) writes.push([TAG_ZH_SYNC_META_KEY, nextSyncMeta]);

    const saved = await putMany(writes);
    if (!saved) {
      const errMsg = '浏览器本地存储写入失败，已保留原词典缓存';
      tagZhLastError = errMsg;
      tagBankLastError = errMsg;
      throw new Error(errMsg);
    }

    tagZhDict = nextDict;
    tagBankData = nextBank;
    if (nextSyncMeta) tagZhSyncMeta = nextSyncMeta;
    tagBankRebuildLookupMap(tagBankData);
    tagZhLastRemoteCheck = tagZhEvaluateDictStatus({
      localDict: tagZhDict,
      localBank: tagBankData,
      syncMeta: tagZhSyncMeta,
      remoteMeta,
      remoteError: remoteMeta ? '' : '元数据暂不可用',
      sourceKey,
    });
    tagZhLastRemoteCheck.checkedAt = Date.now();
    tagZhNotifyReady();
    tagBankNotifyReady();
    return {
      dictCount,
      bankCount,
      syncMeta: nextSyncMeta,
      checkResult: tagZhLastRemoteCheck,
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
