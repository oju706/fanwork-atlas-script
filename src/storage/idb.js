  // ==================== IndexedDB 冷热分片存储与回滚事务 (storage/idb.js) ====================
  async function savePostsStatsToDB(payloadObj) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction([DB_STORE], 'readwrite');
        tx.objectStore(DB_STORE).put(payloadObj, DB_POSTS_KEY);
        tx.oncomplete = () => { try { db.close(); } catch {} resolve(); };
        tx.onerror = () => { try { db.close(); } catch {} reject(tx.error); };
      });
    } catch {}
  }

  async function loadPostsStatsFromDB() {
    try {
      const db = await openDB();
      const res = await new Promise((resolve) => {
        const tx = db.transaction([DB_STORE], 'readonly');
        const req = tx.objectStore(DB_STORE).get(DB_POSTS_KEY);
        req.onsuccess = () => { try { db.close(); } catch {} resolve(req.result || null); };
        req.onerror = () => { try { db.close(); } catch {} resolve(null); };
      });
      if (res && Array.isArray(res.posts)) {
        recordPosts = Uint32Array.from(res.posts);
        postsStatsMeta = {
          updatedAt: String(res.updatedAt || ''),
          sha256: String(res.sha256 || ''),
          updateCadenceDays: Number(res.updateCadenceDays) || 14,
          matchedCount: Number(res.matchedCount) || 0,
        };
      }
    } catch {}
  }

  // -------------------- IndexedDB 存储 --------------------
  function getIDB() {
    return topWin.indexedDB || window.indexedDB;
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      const idb = getIDB();
      if (!idb) return reject(new Error('当前环境不支持 IndexedDB'));
      const req = idb.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
        if (!db.objectStoreNames.contains(DB_CHUNK_STORE)) {
          db.createObjectStore(DB_CHUNK_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('打开 IndexedDB 失败'));
    });
  }

  function cachePutContent(idx, text) {
    if (contentCache.size >= 300) {
      const firstKey = contentCache.keys().next().value;
      if (firstKey !== undefined) contentCache.delete(firstKey);
    }
    contentCache.set(idx, text);
  }


  function shardGenFromSha(sha) {
    return String(sha || '').trim().toLowerCase().slice(0, 12);
  }
  function resolveCharChunkRef(idx) {
    if (isShardedStoreMode && shardedMetaRef && Array.isArray(shardedMetaRef.charShards)) {
      const shards = shardedMetaRef.charShards;
      for (let i = 0; i < shards.length; i++) {
        const s = shards[i];
        if (idx >= s.start && idx < s.start + s.count) {
          const localChunk = Math.floor((idx - s.start) / CHUNK_SIZE);
          const gen = s.gen || shardGenFromSha(s.sha256);
          return { key: `chunk_${gen}_${localChunk}`, base: s.start + localChunk * CHUNK_SIZE };
        }
      }
    }
    const cid = Math.floor(idx / CHUNK_SIZE);
    return { key: `chunk_${cid}`, base: cid * CHUNK_SIZE };
  }
  function resolveOutfitChunkRef(idx) {
    if (isShardedStoreMode && shardedMetaRef && Array.isArray(shardedMetaRef.outfitShards)) {
      const shards = shardedMetaRef.outfitShards;
      for (let i = 0; i < shards.length; i++) {
        const s = shards[i];
        if (idx >= s.start && idx < s.start + s.count) {
          const localChunk = Math.floor((idx - s.start) / CHUNK_SIZE);
          const gen = s.gen || shardGenFromSha(s.sha256);
          return { key: `outfit_chunk_${gen}_${localChunk}`, base: s.start + localChunk * CHUNK_SIZE };
        }
      }
    }
    const cid = Math.floor(idx / CHUNK_SIZE);
    return { key: `outfit_chunk_${cid}`, base: cid * CHUNK_SIZE };
  }
  function listStoreKeys(store, cb) {
    if (typeof store.getAllKeys === 'function') {
      const req = store.getAllKeys();
      req.onsuccess = () => cb(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => cb([]);
      return;
    }
    const keys = [];
    const curReq = typeof store.openKeyCursor === 'function' ? store.openKeyCursor() : (typeof store.openCursor === 'function' ? store.openCursor() : null);
    if (!curReq) { cb([]); return; }
    curReq.onsuccess = (e) => {
      const cur = e.target.result;
      if (cur) { keys.push(cur.key); cur.continue(); }
      else cb(keys);
    };
    curReq.onerror = () => cb(keys);
  }
  async function auditLocalShardedKeysInDB(meta) {
    const missingCharIds = new Set();
    const missingOutfitIds = new Set();
    if (!meta || !meta.sharded) return { allIntact: false, missingCharIds, missingOutfitIds };
    try {
      const db = await openDB();
      if (!db.objectStoreNames.contains(DB_STORE) || !db.objectStoreNames.contains(DB_CHUNK_STORE)) {
        try { db.close(); } catch {}
        for (const s of (meta.charShards || [])) missingCharIds.add(s.id);
        for (const s of (meta.outfitShards || [])) missingOutfitIds.add(s.id);
        return { allIntact: false, missingCharIds, missingOutfitIds };
      }
      return await new Promise((resolve) => {
        const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readonly');
        const pStore = tx.objectStore(DB_STORE);
        const cStore = tx.objectStore(DB_CHUNK_STORE);
        let pSet = null;
        let cSet = null;
        const finish = () => {
          if (!pSet || !cSet) return;
          try { db.close(); } catch {}
          for (const s of (meta.charShards || [])) {
            const gen = s.gen || shardGenFromSha(s.sha256);
            const hotKey = gen ? `hot_shard_${s.id}_${gen}` : `hot_shard_${s.id}`;
            if (!pSet.has(hotKey)) { missingCharIds.add(s.id); continue; }
            const cnt = Math.ceil((s.count || 0) / CHUNK_SIZE);
            for (let k = 0; k < cnt; k++) {
              if (!cSet.has(`chunk_${gen}_${k}`)) { missingCharIds.add(s.id); break; }
            }
          }
          for (const s of (meta.outfitShards || [])) {
            const gen = s.gen || shardGenFromSha(s.sha256);
            const hotKey = gen ? `hot_outfit_shard_${s.id}_${gen}` : `hot_outfit_shard_${s.id}`;
            if (!pSet.has(hotKey)) { missingOutfitIds.add(s.id); continue; }
            const cnt = Math.ceil((s.count || 0) / CHUNK_SIZE);
            for (let k = 0; k < cnt; k++) {
              if (!cSet.has(`outfit_chunk_${gen}_${k}`)) { missingOutfitIds.add(s.id); break; }
            }
          }
          resolve({ allIntact: missingCharIds.size === 0 && missingOutfitIds.size === 0, missingCharIds, missingOutfitIds });
        };
        listStoreKeys(pStore, (keys) => { pSet = new Set(keys.map(String)); finish(); });
        listStoreKeys(cStore, (keys) => { cSet = new Set(keys.map(String)); finish(); });
        tx.onerror = () => {
          try { db.close(); } catch {}
          for (const s of (meta.charShards || [])) missingCharIds.add(s.id);
          for (const s of (meta.outfitShards || [])) missingOutfitIds.add(s.id);
          resolve({ allIntact: false, missingCharIds, missingOutfitIds });
        };
      });
    } catch {
      for (const s of (meta.charShards || [])) missingCharIds.add(s.id);
      for (const s of (meta.outfitShards || [])) missingOutfitIds.add(s.id);
      return { allIntact: false, missingCharIds, missingOutfitIds };
    }
  }

  function collectLiveShardKeys(meta) {
    const pKeys = new Set();
    const cKeys = new Set();
    if (!meta || !meta.sharded) return { pKeys, cKeys };
    for (const s of (meta.charShards || [])) {
      const gen = s.gen || shardGenFromSha(s.sha256);
      pKeys.add(`hot_shard_${s.id}_${gen}`);
      const cnt = Math.ceil((s.count || 0) / CHUNK_SIZE);
      for (let k = 0; k < cnt; k++) cKeys.add(`chunk_${gen}_${k}`);
    }
    for (const s of (meta.outfitShards || [])) {
      const gen = s.gen || shardGenFromSha(s.sha256);
      pKeys.add(`hot_outfit_shard_${s.id}_${gen}`);
      const cnt = Math.ceil((s.count || 0) / CHUNK_SIZE);
      for (let k = 0; k < cnt; k++) cKeys.add(`outfit_chunk_${gen}_${k}`);
    }
    return { pKeys, cKeys };
  }

  async function fetchCharContentsByIndices(idxs) {
    const result = new Map();
    if (!Array.isArray(idxs) || idxs.length === 0) return result;
    const missingByChunk = new Map();
    for (let i = 0; i < idxs.length; i++) {
      const idx = idxs[i];
      if (idx < 0 || idx >= records.length) continue;
      const recCid = recordIds[idx];
      const diyOv = recCid && cfg.diyOverrides && cfg.diyOverrides[recCid];
      if (diyOv && typeof diyOv.content === 'string' && diyOv.content.trim()) {
        cachePutContent(idx, diyOv.content);
        result.set(idx, diyOv.content);
        continue;
      }
      if (contentCache.has(idx)) {
        result.set(idx, contentCache.get(idx));
        continue;
      }
      const inMem = records[idx] && records[idx][3];
      if (typeof inMem === 'string' && inMem.length > 0) {
        cachePutContent(idx, inMem);
        result.set(idx, inMem);
        continue;
      }
      const ref = resolveCharChunkRef(idx);
      let entry = missingByChunk.get(ref.key);
      if (!entry) { entry = { base: ref.base, list: [] }; missingByChunk.set(ref.key, entry); }
      entry.list.push(idx);
    }
    if (missingByChunk.size === 0) return result;
    const version = indexVersion, revision = diyRevision;
    await Promise.all([...missingByChunk].map(async ([key, { base, list }]) => {
      const chunk = await readCharChunk(key);
      if (!chunk || version !== indexVersion || revision !== diyRevision || isDestroyed) return;
      for (const idx of list) {
        const text = String(chunk[idx - base] || '');
        if (text) cachePutContent(idx, text);
        result.set(idx, text);
      }
    }));
    return result;
  }

  const pendingCharChunks = new Map();
  function readCharChunk(key) {
    const token = `${indexVersion}:${dbWriteEpoch}:${key}`;
    if (!pendingCharChunks.has(token)) {
      const request = openDB().then(async db => {
        try {
          if (!db.objectStoreNames.contains(DB_CHUNK_STORE)) return null;
          const raw = await new Promise((resolve, reject) => {
            const query = db.transaction(DB_CHUNK_STORE, 'readonly').objectStore(DB_CHUNK_STORE).get(key);
            query.onsuccess = () => resolve(query.result);
            query.onerror = () => reject(query.error);
          });
          const chunk = typeof raw === 'string' ? JSON.parse(raw) : raw;
          return Array.isArray(chunk) ? chunk : null;
        } finally { db.close(); }
      }).catch(() => null).finally(() => pendingCharChunks.delete(token));
      pendingCharChunks.set(token, request);
    }
    return pendingCharChunks.get(token);
  }
  function preserveFullCharRecord(r, txt) {
    const content = String(txt ?? (r && r[3]) ?? '');
    const ctag = (r && typeof r[6] === 'string' && r[6]) ? r[6] : extractCtag(content);
    const wtag = (r && typeof r[7] === 'string' && r[7]) ? r[7] : (RE_WORK.test(content) ? extractWorkTag(content, '') : '');
    const cid = (r && typeof r[8] === 'string' && r[8]) ? r[8] : '';
    const traits = (r && typeof r[9] === 'number' && r[9] > 0) ? r[9] : (content ? extractCharTraits(content) : 0);
    return [r[0], r[1], r[2], content, r[4] || 0, r[5] || 0, ctag, wtag, cid, traits];
  }

  function clonePackForNativeStore(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    return {
      ...obj,
      records: Array.isArray(obj.records) ? obj.records.map((r) => (Array.isArray(r) ? r.slice() : r)) : [],
      outfits: Array.isArray(obj.outfits) ? obj.outfits.map((o) => (Array.isArray(o) ? o.slice() : o)) : [],
    };
  }

  async function yieldIdbPrepSliceIfNeeded(clock, budgetMs = 10) {
    if (performance.now() - clock.t >= budgetMs) {
      await new Promise((r) => setTimeout(r, 0));
      clock.t = performance.now();
    }
  }

  async function hydrateFullRecordsForExport(strict = true, excludeDiy = true) {
    // 当 excludeDiy=true（用于备份、增量合并、云端补丁、一键去重）时，仅读取纯净底库（不含 DIY 覆盖与自建角色），防止 DIY 被永久写进底库或重复叠加
    const srcList = (excludeDiy && lastLoadedPackRef && Array.isArray(lastLoadedPackRef.records))
      ? lastLoadedPackRef.records
      : records;
    const n = srcList.length;
    const out = new Array(n);
    const needChunks = new Map();
    for (let i = 0; i < n; i++) {
      const r = srcList[i];
      if (typeof r[3] === 'string' && r[3].length > 0) {
        out[i] = preserveFullCharRecord(r, r[3]);
      } else if (!excludeDiy && contentCache.has(i) && contentCache.get(i)) {
        out[i] = preserveFullCharRecord(r, contentCache.get(i));
      } else {
        const ref = resolveCharChunkRef(i);
        let entry = needChunks.get(ref.key);
        if (!entry) { entry = { base: ref.base, end: i + 1 }; needChunks.set(ref.key, entry); }
        else if (i + 1 > entry.end) entry.end = i + 1;
      }
    }
    if (needChunks.size > 0) {
      const db = await openDB();
      if (!db.objectStoreNames.contains(DB_CHUNK_STORE)) {
        db.close();
        if (strict && isHotSplitMode) throw new Error('本地正文分片表缺失，已中止以防写入空正文');
      } else {
        await new Promise((resolve, reject) => {
          let failed = false;
          const fail = (err) => {
            if (failed) return;
            failed = true;
            try { db.close(); } catch {}
            reject(err instanceof Error ? err : new Error(String(err || '读取正文分片失败')));
          };
          const tx = db.transaction(DB_CHUNK_STORE, 'readonly');
          const store = tx.objectStore(DB_CHUNK_STORE);
          let left = needChunks.size;
          const doneOne = () => { if (!failed && --left <= 0) { db.close(); resolve(); } };
          tx.onerror = () => { if (strict) fail(tx.error || new Error('正文分片事务失败')); else doneOne(); };
          for (const [ckey, entry] of needChunks.entries()) {
            const { base, end } = entry;
            const req = store.get(ckey);
            req.onsuccess = () => {
              if (failed) return;
              try {
                const raw = req.result;
                if (raw === undefined || raw === null) {
                  if (strict && isHotSplitMode) return fail(new Error(`缺失本地正文分片 ${ckey}`));
                }
                const arr = typeof raw === 'string' ? JSON.parse(raw) : (Array.isArray(raw) ? raw : null);
                const limit = Math.min(n, end);
                const expectedLen = limit - base;
                if (!Array.isArray(arr) || (strict && isHotSplitMode && arr.length < expectedLen)) {
                  if (strict && isHotSplitMode) return fail(new Error(`正文分片 ${ckey} 损坏或截短 (${Array.isArray(arr) ? arr.length : 0}/${expectedLen})`));
                } else {
                  for (let i = base; i < limit; i++) {
                    const cell = arr[i - base];
                    if (strict && isHotSplitMode && (typeof cell !== 'string' || !cell.trim())) {
                      return fail(new Error(`正文分片 ${ckey} 第 ${i - base} 条正文为空或损坏`));
                    }
                    if (!out[i]) {
                      const r = srcList[i];
                      out[i] = preserveFullCharRecord(r, String(cell || ''));
                    }
                  }
                }
              } catch (err) {
                if (strict) return fail(err);
              }
              doneOne();
            };
            req.onerror = () => {
              if (strict) fail(req.error || new Error(`读取正文分片 ${ckey} 失败`));
              else doneOne();
            };
          }
        });
      }
    }
    for (let i = 0; i < n; i++) {
      if (!out[i]) {
        const r = srcList[i];
        out[i] = preserveFullCharRecord(r, String(r[3] || ''));
      }
    }
    return out;
  }

  function cachePutOutfitContent(idx, text) {
    if (outfitContentCache.has(idx)) outfitContentCache.delete(idx);
    outfitContentCache.set(idx, text);
    if (outfitContentCache.size > 64) {
      const oldest = outfitContentCache.keys().next().value;
      if (oldest !== undefined) outfitContentCache.delete(oldest);
    }
  }
  async function fetchOutfitContentsByIndices(indices) {
    const result = new Map();
    if (!Array.isArray(indices) || indices.length === 0) return result;
    const needByChunk = new Map();
    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k];
      const o = outfits[idx];
      if (!o) continue;
      if (typeof o[3] === 'string' && o[3].length > 0) {
        result.set(idx, o[3]);
      } else if (outfitContentCache.has(idx)) {
        const hit = outfitContentCache.get(idx);
        outfitContentCache.delete(idx);
        outfitContentCache.set(idx, hit);
        result.set(idx, hit);
      } else {
        const ref = resolveOutfitChunkRef(idx);
        let entry = needByChunk.get(ref.key);
        if (!entry) { entry = { base: ref.base, idxList: [] }; needByChunk.set(ref.key, entry); }
        entry.idxList.push(idx);
      }
    }
    if (needByChunk.size === 0) return result;
    try {
      const db = await openDB();
      if (!db.objectStoreNames.contains(DB_CHUNK_STORE)) { db.close(); return result; }
      await new Promise((resolve) => {
        const tx = db.transaction(DB_CHUNK_STORE, 'readonly');
        const store = tx.objectStore(DB_CHUNK_STORE);
        let left = needByChunk.size;
        const doneOne = () => { if (--left <= 0) { db.close(); resolve(); } };
        for (const [ckey, entry] of needByChunk.entries()) {
          const { base, idxList } = entry;
          const req = store.get(ckey);
          req.onsuccess = () => {
            try {
              const raw = req.result;
              const arr = typeof raw === 'string' ? JSON.parse(raw) : (Array.isArray(raw) ? raw : null);
              if (arr) {
                for (let j = 0; j < idxList.length; j++) {
                  const idx = idxList[j];
                  const txt = arr[idx - base];
                  if (typeof txt === 'string' && txt) {
                    cachePutOutfitContent(idx, txt);
                    result.set(idx, txt);
                  }
                }
              }
            } catch {}
            doneOne();
          };
          req.onerror = doneOne;
        }
      });
    } catch {}
    return result;
  }
  async function hydrateAllOutfitsAsync(strict = false) {
    const n = outfits.length;
    if (n === 0) return [];
    const cloneOutfitWithContent = (o, txt) => (
      Array.isArray(o[10])
        ? [o[0], o[1], o[2], txt, o[4] || 0, o[5] || '', o[6] || '', o[7] || '', o[8] || '', o[9] || '', o[10].slice()]
        : [o[0], o[1], o[2], txt, o[4] || 0, o[5] || '', o[6] || '', o[7] || '', o[8] || '', o[9] || '']
    );
    const out = new Array(n);
    const needChunks = new Map();
    for (let i = 0; i < n; i++) {
      const o = outfits[i];
      if (typeof o[3] === 'string' && o[3].length > 0) {
        out[i] = cloneOutfitWithContent(o, o[3]);
      } else if (!strict && outfitContentCache.has(i) && outfitContentCache.get(i)) {
        out[i] = cloneOutfitWithContent(o, outfitContentCache.get(i));
      } else {
        const ref = resolveOutfitChunkRef(i);
        let entry = needChunks.get(ref.key);
        if (!entry) { entry = { base: ref.base, end: i + 1 }; needChunks.set(ref.key, entry); }
        else if (i + 1 > entry.end) entry.end = i + 1;
      }
    }
    if (needChunks.size > 0) {
      const db = await openDB();
      if (!db.objectStoreNames.contains(DB_CHUNK_STORE)) {
        db.close();
        if (strict && isOutfitHotSplitMode) throw new Error('本地服装分片表缺失');
      } else {
        await new Promise((resolve, reject) => {
          let failed = false;
          const fail = (err) => { if (failed) return; failed = true; try { db.close(); } catch {} reject(err); };
          const tx = db.transaction(DB_CHUNK_STORE, 'readonly');
          const store = tx.objectStore(DB_CHUNK_STORE);
          let left = needChunks.size;
          const doneOne = () => { if (!failed && --left <= 0) { db.close(); resolve(); } };
          tx.onerror = () => { if (strict) fail(tx.error || new Error('服装分片事务失败')); else doneOne(); };
          for (const [ckey, entry] of needChunks.entries()) {
            const { base, end } = entry;
            const req = store.get(ckey);
            req.onsuccess = () => {
              if (failed) return;
              try {
                const raw = req.result;
                const arr = typeof raw === 'string' ? JSON.parse(raw) : (Array.isArray(raw) ? raw : null);
                const limit = Math.min(n, end);
                const expectedLen = limit - base;
                if (!Array.isArray(arr) || (strict && isOutfitHotSplitMode && arr.length < expectedLen)) {
                  if (strict && isOutfitHotSplitMode) return fail(new Error(`服装分片 ${ckey} 缺失或截短`));
                } else {
                  for (let i = base; i < limit; i++) {
                    const cell = arr[i - base];
                    if (strict && isOutfitHotSplitMode && typeof cell !== 'string') {
                      return fail(new Error(`服装分片 ${ckey} 第 ${i - base} 条数据类型损坏`));
                    }
                    if (!out[i]) {
                      const o = outfits[i];
                      out[i] = cloneOutfitWithContent(o, String(cell || ''));
                    }
                  }
                }
              } catch (err) { if (strict) return fail(err); }
              doneOne();
            };
            req.onerror = () => { if (strict) fail(req.error || new Error(`读取服装分片 ${ckey} 失败`)); else doneOne(); };
          }
        });
      }
    }
    for (let i = 0; i < n; i++) {
      if (!out[i]) {
        const o = outfits[i];
        out[i] = cloneOutfitWithContent(o, String(o[3] || ''));
      }
    }
    return out;
  }

  async function readShardedMetaFromDB(key = DB_META_KEY, strict = false) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        let settled = false;
        const finishOk = (val) => { if (!settled) { settled = true; try { db.close(); } catch {} resolve(val); } };
        const finishErr = (err) => {
          if (settled) return;
          settled = true;
          try { db.close(); } catch {}
          if (strict) reject(err instanceof Error ? err : new Error(String(err || `读取分片元数据 ${key} 失败`)));
          else resolve(null);
        };
        const tx = db.transaction(DB_STORE, 'readonly');
        const req = tx.objectStore(DB_STORE).get(key);
        req.onsuccess = () => {
          const raw = req.result;
          if (raw === undefined || raw === null) return finishOk(null);
          try {
            const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (obj && obj.sharded) return finishOk(obj);
            if (strict) return finishErr(new Error(`分片元数据 ${key} 结构无效`));
            finishOk(null);
          } catch (e) {
            finishErr(e);
          }
        };
        req.onerror = () => finishErr(req.error || new Error(`读取分片元数据 ${key} 失败`));
        tx.onerror = () => finishErr(tx.error || new Error(`分片元数据事务 ${key} 失败`));
      });
    } catch (e) {
      if (strict) throw e;
      return null;
    }
  }

  async function saveCharShardToDB(shardId, gen, rawRecs, vols) {
    if (isDestroyed) throw new Error('实例已销毁，已中止分片写入');
    const n = Array.isArray(rawRecs) ? rawRecs.length : 0;
    const hotShard = new Array(n);
    const chunks = [];
    const prepClock = { t: performance.now() };
    for (let base = 0; base < n; base += CHUNK_SIZE) {
      const end = Math.min(n, base + CHUNK_SIZE);
      const slice = new Array(end - base);
      for (let i = base; i < end; i++) {
        const r = rawRecs[i];
        const content = String((r && r[3]) || '');
        slice[i - base] = content;
        const ctag = (typeof r[6] === 'string' && r[6]) ? r[6] : extractCtag(content);
        const wtag = (typeof r[7] === 'string' && r[7]) ? r[7] : extractWorkTag(content, (vols && vols[r[5] || 0]) || '');
        const traits = (typeof r[9] === 'number' && r[9] > 0) ? r[9] : extractCharTraits(content);
        hotShard[i] = [r[0], r[1], r[2], '', r[4] || 0, r[5] || 0, ctag, wtag, r[8] || '', traits, CastingMatch.encode(content)];
        if ((i & 63) === 63) await yieldIdbPrepSliceIfNeeded(prepClock, 6);
      }
      chunks.push([`chunk_${gen}_${Math.floor(base / CHUNK_SIZE)}`, slice]);
      if (n >= 4000) {
        await yieldIdbPrepSliceIfNeeded(prepClock);
        if (isDestroyed) throw new Error('实例已销毁，已中止分片写入');
      }
    }
    const hotKey = `hot_shard_${shardId}_${gen}`;
    const hotPayload = hotShard;
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readwrite');
      const pStore = tx.objectStore(DB_STORE);
      const cStore = tx.objectStore(DB_CHUNK_STORE);
      pStore.put(hotPayload, hotKey);
      for (let c = 0; c < chunks.length; c++) cStore.put(chunks[c][1], chunks[c][0]);
      tx.oncomplete = () => { db.close(); resolve({ hotKey, chunkKeys: chunks.map((c) => c[0]) }); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error(`写入角色分片 ${shardId} 失败`)); };
    });
  }

  async function saveOutfitShardToDB(shardId, gen, rawOutfits) {
    if (isDestroyed) throw new Error('实例已销毁，已中止服装分片写入');
    const m = Array.isArray(rawOutfits) ? rawOutfits.length : 0;
    const hotOutfits = new Array(m);
    const chunks = [];
    for (let base = 0; base < m; base += CHUNK_SIZE) {
      const end = Math.min(m, base + CHUNK_SIZE);
      const oSlice = new Array(end - base);
      for (let i = base; i < end; i++) {
        const o = rawOutfits[i];
        const oc = String((o && o[3]) || '');
        oSlice[i - base] = oc;
        const om = oc.match(/服装的tag是([^，,\n。]+)/);
        const od = oc.match(/服装细节tag是([^。\n]+)/);
        const otag = (o && typeof o[8] === 'string' && o[8]) ? o[8] : (om && om[1] ? om[1].trim().toLowerCase() : '');
        const odet = (o && typeof o[9] === 'string' && o[9]) ? o[9] : (od && od[1] ? od[1].trim().toLowerCase() : '');
        hotOutfits[i] = Array.isArray(o && o[10])
          ? [o[0], o[1], o[2], '', o[4] || 0, o[5] || '', o[6] || '', o[7] || '', otag, odet, o[10]]
          : [o[0], o[1], o[2], '', o[4] || 0, o[5] || '', o[6] || '', o[7] || '', otag, odet];
      }
      chunks.push([`outfit_chunk_${gen}_${Math.floor(base / CHUNK_SIZE)}`, oSlice]);
    }
    const hotKey = `hot_outfit_shard_${shardId}_${gen}`;
    const hotPayload = hotOutfits;
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readwrite');
      const pStore = tx.objectStore(DB_STORE);
      const cStore = tx.objectStore(DB_CHUNK_STORE);
      pStore.put(hotPayload, hotKey);
      for (let c = 0; c < chunks.length; c++) cStore.put(chunks[c][1], chunks[c][0]);
      tx.oncomplete = () => { db.close(); resolve({ hotKey, chunkKeys: chunks.map((c) => c[0]) }); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error(`写入服装分片 ${shardId} 失败`)); };
    });
  }

  async function cleanupStagedKeys(stagedPackKeys, stagedChunkKeys) {
    if ((!stagedPackKeys || stagedPackKeys.length === 0) && (!stagedChunkKeys || stagedChunkKeys.length === 0)) return;
    try {
      const db = await openDB();
      await new Promise((resolve) => {
        const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readwrite');
        const pStore = tx.objectStore(DB_STORE);
        const cStore = tx.objectStore(DB_CHUNK_STORE);
        for (const k of (stagedPackKeys || [])) { try { pStore.delete(k); } catch {} }
        for (const k of (stagedChunkKeys || [])) { try { cStore.delete(k); } catch {} }
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); resolve(); };
      });
    } catch {}
  }

  async function commitShardedMetaToDB(metaObj, prevMeta, keepPrevAsBackup = false, legacyBackupSnap = null, preserveExistingBackup = false) {
    if (isDestroyed) throw new Error('实例已销毁，已中止提交元数据');
    const myWriteEpoch = ++dbWriteEpoch;
    if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
    const liveNew = collectLiveShardKeys(metaObj);
    let existingBakMeta = null;
    let skipShardGC = false;
    if (preserveExistingBackup) {
      try {
        existingBakMeta = await readShardedMetaFromDB(DB_BACKUP_META_KEY, true);
      } catch {
        existingBakMeta = null;
        skipShardGC = true;
      }
    }
    const liveBak = preserveExistingBackup
      ? ((existingBakMeta && existingBakMeta.sharded) ? collectLiveShardKeys(existingBakMeta) : { pKeys: new Set(), cKeys: new Set() })
      : ((keepPrevAsBackup && prevMeta && prevMeta.sharded) ? collectLiveShardKeys(prevMeta) : { pKeys: new Set(), cKeys: new Set() });
    const keepP = new Set([...liveNew.pKeys, ...liveBak.pKeys]);
    const keepC = new Set([...liveNew.cKeys, ...liveBak.cKeys]);
    const db = await openDB();
    if (isDestroyed || myWriteEpoch !== dbWriteEpoch) {
      try { db.close(); } catch {}
      throw new Error('数据库提交已过期或实例已销毁');
    }
    const metaPayload = JSON.stringify(metaObj);
    const bakMetaPayload = (keepPrevAsBackup && prevMeta && prevMeta.sharded) ? JSON.stringify(prevMeta) : null;
    const legacyBakPayload = (!bakMetaPayload && legacyBackupSnap && Array.isArray(legacyBackupSnap.records) && legacyBackupSnap.records.length > 0)
      ? clonePackForNativeStore(legacyBackupSnap)
      : null;
    return new Promise((resolve, reject) => {
      const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readwrite');
      const pStore = tx.objectStore(DB_STORE);
      const cStore = tx.objectStore(DB_CHUNK_STORE);
      pStore.put(metaPayload, DB_META_KEY);
      if (!preserveExistingBackup) {
        if (bakMetaPayload) {
          pStore.put(bakMetaPayload, DB_BACKUP_META_KEY);
          try { pStore.delete(DB_BACKUP_KEY); } catch {}
        } else if (legacyBakPayload) {
          pStore.put(legacyBakPayload, DB_BACKUP_KEY);
          try { pStore.delete(DB_BACKUP_META_KEY); } catch {}
        } else {
          try { pStore.delete(DB_BACKUP_META_KEY); } catch {}
        }
      }
      try { pStore.delete(DB_HOT_KEY); } catch {}
      try { pStore.delete(DB_KEY); } catch {}
      if (!skipShardGC) {
        listStoreKeys(pStore, (allPKeys) => {
          for (const k of allPKeys) {
            const ks = String(k);
            if ((ks.startsWith('hot_shard_') || ks.startsWith('hot_outfit_shard_')) && !keepP.has(ks)) {
              try { pStore.delete(k); } catch {}
            }
          }
        });
        listStoreKeys(cStore, (allCKeys) => {
          for (const k of allCKeys) {
            const ks = String(k);
            if ((ks.startsWith('chunk_') || ks.startsWith('outfit_chunk_')) && !keepC.has(ks)) {
              try { cStore.delete(k); } catch {}
            }
          }
        });
      }
      tx.oncomplete = () => {
        db.close();
        contentCache.clear(); outfitContentCache.clear();
        isHotSplitMode = true;
        isOutfitHotSplitMode = true;
        isShardedStoreMode = true;
        shardedMetaRef = metaObj;
        if (bakMetaPayload || legacyBakPayload) hasBackup = true;
        resolve();
      };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('提交分片元数据失败')); };
    });
  }

  async function rollbackShardedMetaInDB() {
    const bakMeta = await readShardedMetaFromDB(DB_BACKUP_META_KEY);
    if (!bakMeta) return null;
    const audit = await auditLocalShardedKeysInDB(bakMeta);
    if (!audit.allIntact) {
      throw new Error('旧备份分片不完整，已中止回滚以保护当前词库');
    }
    const curMeta = await readShardedMetaFromDB(DB_META_KEY);
    await commitShardedMetaToDB(bakMeta, curMeta, false);
    hasBackup = false;
    return await loadPackFromDB();
  }

  async function savePackToDB(pack) {
    if (isDestroyed) throw new Error('实例已销毁，已中止写入');
    const myWriteEpoch = ++dbWriteEpoch;
    if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
    const db = await openDB();
    if (isDestroyed || myWriteEpoch !== dbWriteEpoch) {
      try { db.close(); } catch {}
      throw new Error('数据库写入已过期或实例已销毁，已中止覆盖');
    }
    const obj = typeof pack === 'string' ? JSON.parse(pack) : pack;
    const rawRecs = Array.isArray(obj && obj.records) ? obj.records : [];
    const vols = Array.isArray(obj && obj.volumes) ? obj.volumes : [];
    const hasChunksStore = db.objectStoreNames.contains(DB_CHUNK_STORE);
    const hasContentInRecs = rawRecs.some((r) => typeof r[3] === 'string' && r[3].length > 0);

    if (!hasChunksStore || !hasContentInRecs) {
      const payload = clonePackForNativeStore(obj);
      return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        const pStore = tx.objectStore(DB_STORE);
        pStore.put(payload, obj && obj.hotSplit ? DB_HOT_KEY : DB_KEY);
        try { pStore.delete(DB_META_KEY); } catch {}
        try { pStore.delete(DB_BACKUP_META_KEY); } catch {}
        listStoreKeys(pStore, (allPKeys) => {
          for (const k of allPKeys) {
            const ks = String(k);
            if (ks.startsWith('hot_shard_') || ks.startsWith('hot_outfit_shard_')) { try { pStore.delete(k); } catch {} }
          }
        });
        tx.oncomplete = () => { db.close(); outfitContentCache.clear(); isOutfitHotSplitMode = Boolean(obj && obj.outfitHotSplit); isShardedStoreMode = false; shardedMetaRef = null; resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error || new Error('写入 IndexedDB 失败')); };
      });
    }

    // 冷热分离写入：10万条5行正文按500人/块沉底存 content_chunks；内存与 hot_pack 只留轻量索引
    const n = rawRecs.length;
    const hotRecords = new Array(n);
    const chunks = [];
    const castClock = { t:performance.now() };
    for (let base = 0; base < n; base += CHUNK_SIZE) {
      const end = Math.min(n, base + CHUNK_SIZE);
      const slice = new Array(end - base);
      for (let i = base; i < end; i++) {
        const r = rawRecs[i];
        const content = String(r[3] || '');
        slice[i - base] = content;
        const ctag = (typeof r[6] === 'string' && r[6]) ? r[6] : extractCtag(content);
        const wtag = (typeof r[7] === 'string' && r[7]) ? r[7] : extractWorkTag(content, vols[r[5] || 0] || '');
        const traits = (typeof r[9] === 'number' && r[9] > 0) ? r[9] : extractCharTraits(content);
        hotRecords[i] = [r[0], r[1], r[2], '', r[4] || 0, r[5] || 0, ctag, wtag, r[8] || '', traits, CastingMatch.encode(content)];
        if ((i & 63) === 63) await yieldIdbPrepSliceIfNeeded(castClock, 6);
      }
      chunks.push([`chunk_${Math.floor(base / CHUNK_SIZE)}`, slice]);
    }
    // v2.8.1 服装区同步冷热分离：15,464+ 套服装正文按 500 套/块沉底存 outfit_chunk_*，热库仅留索引与 o[8]/o[9]/o[10]
    const rawOutfits = Array.isArray(obj && obj.outfits) ? obj.outfits : [];
    const hasOutfitContent = rawOutfits.some((o) => Array.isArray(o) && typeof o[3] === 'string' && o[3].length > 0);
    let hotOutfits = rawOutfits;
    let outfitSplit = Boolean(obj && obj.outfitHotSplit);
    if (hasOutfitContent && rawOutfits.length > 0) {
      const m = rawOutfits.length;
      hotOutfits = new Array(m);
      for (let base = 0; base < m; base += CHUNK_SIZE) {
        const end = Math.min(m, base + CHUNK_SIZE);
        const oSlice = new Array(end - base);
        for (let i = base; i < end; i++) {
          const o = rawOutfits[i];
          const oc = String((o && o[3]) || '');
          oSlice[i - base] = oc;
          const om = oc.match(/服装的tag是([^，,\n。]+)/);
          const od = oc.match(/服装细节tag是([^。\n]+)/);
          const otag = (o && typeof o[8] === 'string' && o[8]) ? o[8] : (om && om[1] ? om[1].trim().toLowerCase() : '');
          const odet = (o && typeof o[9] === 'string' && o[9]) ? o[9] : (od && od[1] ? od[1].trim().toLowerCase() : '');
          hotOutfits[i] = Array.isArray(o && o[10]) ? [o[0], o[1], o[2], '', o[4] || 0, o[5] || '', o[6] || '', o[7] || '', otag, odet, o[10]] : [o[0], o[1], o[2], '', o[4] || 0, o[5] || '', o[6] || '', o[7] || '', otag, odet];
        }
        chunks.push([`outfit_chunk_${Math.floor(base / CHUNK_SIZE)}`, oSlice]);
      }
      outfitSplit = true;
    }
    const hotPack = { ...obj, records: hotRecords, outfits: hotOutfits, hotSplit: true, outfitHotSplit: outfitSplit };
    const hotPayload = hotPack;

    return new Promise((resolve, reject) => {
      const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readwrite');
      const pStore = tx.objectStore(DB_STORE);
      const cStore = tx.objectStore(DB_CHUNK_STORE);
      cStore.clear();
      for (let c = 0; c < chunks.length; c++) {
        cStore.put(chunks[c][1], chunks[c][0]);
      }
      pStore.put(hotPayload, DB_HOT_KEY);
      try { pStore.delete(DB_KEY); } catch {}
      try { pStore.delete(DB_META_KEY); } catch {}
      try { pStore.delete(DB_BACKUP_META_KEY); } catch {}
      listStoreKeys(pStore, (allPKeys) => {
        for (const k of allPKeys) {
          const ks = String(k);
          if (ks.startsWith('hot_shard_') || ks.startsWith('hot_outfit_shard_')) { try { pStore.delete(k); } catch {} }
        }
      });
      tx.oncomplete = () => {
        db.close();
        contentCache.clear(); outfitContentCache.clear();
        isHotSplitMode = true;
        isOutfitHotSplitMode = outfitSplit;
        isShardedStoreMode = false;
        shardedMetaRef = null;
        if (Array.isArray(obj.records)) {
          obj.records = hotRecords;
          obj.hotSplit = true;
        }
        if (outfitSplit && Array.isArray(obj.outfits)) {
          obj.outfits = hotOutfits;
          obj.outfitHotSplit = true;
        }
        resolve();
      };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('写入冷热分片 IndexedDB 失败')); };
    });
  }

  async function migrateHotPackOutfitsInPlace(parsedHot, migEpoch) {
    if (isDestroyed || migEpoch !== dbWriteEpoch) return;
    const rawOutfits = Array.isArray(parsedHot.outfits) ? parsedHot.outfits : [];
    const m = rawOutfits.length;
    if (m === 0) return;
    const hotOutfits = new Array(m);
    const oChunks = [];
    for (let base = 0; base < m; base += CHUNK_SIZE) {
      const end = Math.min(m, base + CHUNK_SIZE);
      const oSlice = new Array(end - base);
      for (let i = base; i < end; i++) {
        const o = rawOutfits[i];
        const oc = String((o && o[3]) || '');
        oSlice[i - base] = oc;
        const om = oc.match(/服装的tag是([^，,\n。]+)/);
        const od = oc.match(/服装细节tag是([^。\n]+)/);
        const otag = (o && typeof o[8] === 'string' && o[8]) ? o[8] : (om && om[1] ? om[1].trim().toLowerCase() : '');
        const odet = (o && typeof o[9] === 'string' && o[9]) ? o[9] : (od && od[1] ? od[1].trim().toLowerCase() : '');
        hotOutfits[i] = Array.isArray(o && o[10]) ? [o[0], o[1], o[2], '', o[4] || 0, o[5] || '', o[6] || '', o[7] || '', otag, odet, o[10]] : [o[0], o[1], o[2], '', o[4] || 0, o[5] || '', o[6] || '', o[7] || '', otag, odet];
      }
      oChunks.push([`outfit_chunk_${Math.floor(base / CHUNK_SIZE)}`, oSlice]);
    }
    const updatedHot = { ...parsedHot, outfits: hotOutfits, outfitHotSplit: true };
    const hotPayload = updatedHot;
    if (isDestroyed || migEpoch !== dbWriteEpoch) return;
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readwrite');
      const pStore = tx.objectStore(DB_STORE);
      const cStore = tx.objectStore(DB_CHUNK_STORE);
      for (let c = 0; c < oChunks.length; c++) cStore.put(oChunks[c][1], oChunks[c][0]);
      pStore.put(hotPayload, DB_HOT_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('后台迁移服装分片失败')); };
    });
    if (!isDestroyed && migEpoch === dbWriteEpoch && lastLoadedPackRef === parsedHot) {
      parsedHot.outfits = hotOutfits;
      parsedHot.outfitHotSplit = true;
      isOutfitHotSplitMode = true;
      outfitContentCache.clear();
      buildOutfitIndex(hotOutfits);
    }
  }

  async function loadPackFromDB() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const store = tx.objectStore(DB_STORE);
      const __ioT0 = performance.now();
      const metaReq = store.get(DB_META_KEY);
      const readLegacyHotOrMain = () => {
      const hotReq = store.get(DB_HOT_KEY);
      hotReq.onsuccess = () => {
        if (hotReq.result) {
          const __ioT1 = performance.now();
          perfStats.idbReadMs = Number((__ioT1 - __ioT0).toFixed(1));
          db.close();
          isHotSplitMode = true;
          const rawHot = hotReq.result;
          try {
            const __pT0 = performance.now();
            const parsedHot = typeof rawHot === 'string' ? JSON.parse(rawHot) : (rawHot && typeof rawHot === 'object' ? { ...rawHot } : rawHot);
            perfStats.idbParseMs = Number((performance.now() - __pT0).toFixed(1));
            isOutfitHotSplitMode = Boolean(parsedHot && parsedHot.outfitHotSplit);
            // v2.7.3 自动后台迁移旧版 hot_pack 中尚未冷热分离的服装正文（不动角色分片）
            if (
              parsedHot && !parsedHot.outfitHotSplit &&
              Array.isArray(parsedHot.outfits) && parsedHot.outfits.length > 0 &&
              parsedHot.outfits.some((o) => Array.isArray(o) && typeof o[3] === 'string' && o[3].length > 0)
            ) {
              const migEpoch = dbWriteEpoch;
              if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
              legacyMigrateTimer = setTimeout(() => {
                legacyMigrateTimer = null;
                if (isDestroyed || migEpoch !== dbWriteEpoch || lastLoadedPackRef !== parsedHot) return;
                migrateHotPackOutfitsInPlace(parsedHot, migEpoch).catch(() => {});
              }, 3500);
            }
            return resolve(parsedHot);
          } catch (e) {
            return reject(e);
          }
        }
        const legacyReq = store.get(DB_KEY);
        legacyReq.onsuccess = () => {
          db.close();
          const raw = legacyReq.result;
          if (!raw) return resolve(null);
          let parsed = raw;
          if (typeof raw === 'string') {
            try { parsed = JSON.parse(raw); } catch (e) { return reject(e); }
          } else if (raw && typeof raw === 'object') {
            parsed = { ...raw };
          }
          isHotSplitMode = false; isOutfitHotSplitMode = false;
          try {
            const migEpoch = dbWriteEpoch;
            if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
            legacyMigrateTimer = setTimeout(() => {
              legacyMigrateTimer = null;
              if (isDestroyed || migEpoch !== dbWriteEpoch) return; // 实例已销毁或已有新库写入，严禁旧库回写覆盖
              savePackToDB(parsed).then(() => {
                if (isDestroyed || lastLoadedPackRef !== parsed) return;
                if (parsed && Array.isArray(parsed.records) && parsed.records.length === baseRecordCount) {
                  for (let i = 0; i < baseRecordCount; i++) {
                    const cid = recordIds[i];
                    const ov = cid && cfg.diyOverrides && cfg.diyOverrides[cid];
                    if (ov && typeof ov.content === 'string' && ov.content.trim()) {
                      cachePutContent(i, ov.content);
                      continue;
                    }
                    if (records[i] && typeof records[i][3] === 'string' && records[i][3].length > 0) {
                      const ctag = records[i][6] || extractCtag(records[i][3]);
                      const wtag = records[i][7] || recordWorkTag[i] || '';
                      const traits = (typeof records[i][9] === 'number' && records[i][9] > 0)
                        ? records[i][9]
                        : (recordTraits[i] || extractCharTraits(records[i][3]));
                      records[i] = [records[i][0], records[i][1], records[i][2], '', records[i][4] || 0, records[i][5] || 0, ctag, wtag, records[i][8] || '', traits, CastingMatch.encode(records[i][3])];
                    }
                  }
                  isHotSplitMode = true;
                }
              }).catch(() => {});
            }, 1200);
          } catch {}
          resolve(parsed);
        };
        legacyReq.onerror = () => { db.close(); reject(legacyReq.error || new Error('读取 IndexedDB 失败')); };
      };
      hotReq.onerror = () => { db.close(); reject(hotReq.error || new Error('读取热索引失败')); };
      };
      metaReq.onerror = () => readLegacyHotOrMain();
      metaReq.onsuccess = () => {
        const rawMeta = metaReq.result;
        if (!rawMeta) return readLegacyHotOrMain();
        let meta = null;
        try { meta = typeof rawMeta === 'string' ? JSON.parse(rawMeta) : rawMeta; } catch { meta = null; }
        if (!meta || !meta.sharded || !Array.isArray(meta.charShards)) return readLegacyHotOrMain();
        const cShards = meta.charShards;
        const oShards = Array.isArray(meta.outfitShards) ? meta.outfitShards : [];
        const totalReqs = cShards.length + oShards.length;
        if (totalReqs === 0) {
          db.close();
          isHotSplitMode = true; isOutfitHotSplitMode = true; isShardedStoreMode = true; shardedMetaRef = meta;
          return resolve({ ...meta, records: [], outfits: [] });
        }
        const cResults = new Array(cShards.length);
        const oResults = new Array(oShards.length);
        const legacyShardUpgrades = [];
        let left = totalReqs;
        let parseMsAcc = 0;
        let failed = false;
        const finishCheck = () => {
          if (failed || --left > 0) return;
          const __ioT1 = performance.now();
          perfStats.idbReadMs = Number(Math.max(0, __ioT1 - __ioT0 - parseMsAcc).toFixed(1));
          perfStats.idbParseMs = Number(parseMsAcc.toFixed(1));
          db.close();
          const allRecs = [];
          for (let i = 0; i < cResults.length; i++) {
            const arr = cResults[i];
            if (!Array.isArray(arr)) return reject(new Error(`角色热分片 ${cShards[i].id} 缺失或损坏`));
            for (let k = 0; k < arr.length; k++) allRecs.push(arr[k]);
          }
          const allOutfits = [];
          for (let i = 0; i < oResults.length; i++) {
            const arr = oResults[i];
            if (!Array.isArray(arr)) return reject(new Error(`服装热分片 ${oShards[i].id} 缺失或损坏`));
            for (let k = 0; k < arr.length; k++) allOutfits.push(arr[k]);
          }
          isHotSplitMode = true;
          isOutfitHotSplitMode = true;
          isShardedStoreMode = true;
          shardedMetaRef = meta;
          loadPostsStatsFromDB().catch(() => {});
          // v6.1.1 老缓存后台逐片静默升级为原生结构化对象：免去下次启动 JSON.parse 耗时与峰值内存
          if (legacyShardUpgrades.length > 0 && !isDestroyed) {
            const snapEpoch = dbWriteEpoch;
            if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
            let upIdx = 0;
            const runNextShardUpgrade = () => {
              legacyMigrateTimer = null;
              if (isDestroyed || snapEpoch !== dbWriteEpoch || upIdx >= legacyShardUpgrades.length) return;
              const job = legacyShardUpgrades[upIdx++];
              openDB().then((mdb) => {
                if (isDestroyed || snapEpoch !== dbWriteEpoch) { try { mdb.close(); } catch {} return; }
                return new Promise((res) => {
                  try {
                    const tx = mdb.transaction(DB_STORE, 'readwrite');
                    tx.objectStore(DB_STORE).put(job.val, job.key);
                    tx.oncomplete = () => { try { mdb.close(); } catch {} res(); };
                    tx.onerror = () => { try { mdb.close(); } catch {} res(); };
                  } catch { try { mdb.close(); } catch {} res(); }
                });
              }).catch(() => {}).finally(() => {
                if (!isDestroyed && snapEpoch === dbWriteEpoch && upIdx < legacyShardUpgrades.length) {
                  legacyMigrateTimer = setTimeout(runNextShardUpgrade, 140);
                }
              });
            };
            legacyMigrateTimer = setTimeout(runNextShardUpgrade, 3500);
          }
          resolve({ ...meta, records: allRecs, outfits: allOutfits });
        };
        for (let i = 0; i < cShards.length; i++) {
          const cGen = cShards[i].gen || shardGenFromSha(cShards[i].sha256);
          const cKey = cGen ? `hot_shard_${cShards[i].id}_${cGen}` : `hot_shard_${cShards[i].id}`;
          const req = store.get(cKey);
          req.onsuccess = () => {
            if (failed) return;
            const __p0 = performance.now();
            const isLegacyStr = typeof req.result === 'string';
            try { cResults[i] = isLegacyStr ? JSON.parse(req.result) : req.result; } catch { cResults[i] = null; }
            if (isLegacyStr && Array.isArray(cResults[i])) legacyShardUpgrades.push({ key: cKey, val: cResults[i] });
            parseMsAcc += (performance.now() - __p0);
            finishCheck();
          };
          req.onerror = () => { if (!failed) { failed = true; db.close(); reject(req.error || new Error('读取角色热分片失败')); } };
        }
        for (let i = 0; i < oShards.length; i++) {
          const oGen = oShards[i].gen || shardGenFromSha(oShards[i].sha256);
          const oKey = oGen ? `hot_outfit_shard_${oShards[i].id}_${oGen}` : `hot_outfit_shard_${oShards[i].id}`;
          const req = store.get(oKey);
          req.onsuccess = () => {
            if (failed) return;
            const __p0 = performance.now();
            const isLegacyStr = typeof req.result === 'string';
            try { oResults[i] = isLegacyStr ? JSON.parse(req.result) : req.result; } catch { oResults[i] = null; }
            if (isLegacyStr && Array.isArray(oResults[i])) legacyShardUpgrades.push({ key: oKey, val: oResults[i] });
            parseMsAcc += (performance.now() - __p0);
            finishCheck();
          };
          req.onerror = () => { if (!failed) { failed = true; db.close(); reject(req.error || new Error('读取服装热分片失败')); } };
        }
      };
    });
  }

  async function saveBackupToDB(pack) {
    const obj = typeof pack === 'string' ? JSON.parse(pack) : pack;
    if (!obj || !Array.isArray(obj.records) || obj.records.length === 0) return;
    const payload = clonePackForNativeStore(obj);
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(payload, DB_BACKUP_KEY);
      tx.oncomplete = () => { db.close(); hasBackup = true; resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('写入快照失败')); };
    });
  }

  async function clearLegacyBackupInDB() {
    try {
      const db = await openDB();
      await new Promise((resolve) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        try { tx.objectStore(DB_STORE).delete(DB_BACKUP_KEY); } catch {}
        tx.oncomplete = () => { db.close(); hasBackup = false; resolve(); };
        tx.onerror = () => { db.close(); resolve(); };
      });
    } catch { hasBackup = false; }
  }

  async function loadBackupFromDB() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(DB_BACKUP_KEY);
      req.onsuccess = () => { db.close(); const r = req.result; if (!r) return resolve(null); if (typeof r === 'string') { try { return resolve(JSON.parse(r)); } catch { return resolve(null); } } resolve(r && typeof r === 'object' ? { ...r } : r); };
      req.onerror = () => { db.close(); reject(req.error || new Error('读取快照失败')); };
    });
  }

  async function hasBackupInDB() {
    try {
      const db = await openDB();
      return await new Promise((resolve) => {
        try {
          const tx = db.transaction(DB_STORE, 'readonly');
          const store = tx.objectStore(DB_STORE);
          const req1 = typeof store.count === 'function' ? store.count(DB_BACKUP_META_KEY) : store.get(DB_BACKUP_META_KEY);
          req1.onsuccess = () => {
            if (req1.result) { db.close(); return resolve(true); }
            const req2 = typeof store.count === 'function' ? store.count(DB_BACKUP_KEY) : store.get(DB_BACKUP_KEY);
            req2.onsuccess = () => { db.close(); resolve(Boolean(req2.result)); };
            req2.onerror = () => { db.close(); resolve(false); };
          };
          req1.onerror = () => { db.close(); resolve(false); };
        } catch {
          try { db.close(); } catch {}
          resolve(false);
        }
      });
    } catch {
      return false;
    }
  }

  async function clearPackFromDB() {
    dbWriteEpoch++;
    if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const hasChunks = db.objectStoreNames.contains(DB_CHUNK_STORE);
      const tx = db.transaction(hasChunks ? [DB_STORE, DB_CHUNK_STORE] : DB_STORE, 'readwrite');
      const store = tx.objectStore(DB_STORE);
      store.delete(DB_KEY);
      store.delete(DB_HOT_KEY);
      store.delete(DB_META_KEY);
      store.delete(DB_BACKUP_META_KEY);
      store.delete(DB_BACKUP_KEY);
      listStoreKeys(store, (allPKeys) => {
        for (const k of allPKeys) {
          const ks = String(k);
          if (ks.startsWith('hot_shard_') || ks.startsWith('hot_outfit_shard_')) { try { store.delete(k); } catch {} }
        }
      });
      if (hasChunks) tx.objectStore(DB_CHUNK_STORE).clear();
      tx.oncomplete = () => { db.close(); contentCache.clear(); outfitContentCache.clear(); isHotSplitMode = false; isOutfitHotSplitMode = false; isShardedStoreMode = false; shardedMetaRef = null; hasBackup = false; resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('清空 IndexedDB 失败')); };
    });
  }



  function pruneStaleUserCfgIds() {
    let pruned = 0;
    const validWtags = new Set((workCatalog || []).map((w) => w.wtag));
    if (Array.isArray(cfg.pinnedIds) && cfg.pinnedIds.length > 0) {
      const next = cfg.pinnedIds.filter((id) => idToIdx.has(id));
      pruned += cfg.pinnedIds.length - next.length;
      cfg.pinnedIds = next;
    }
    if (Array.isArray(cfg.blockedIds) && cfg.blockedIds.length > 0) {
      const next = cfg.blockedIds.filter((id) => idToIdx.has(id));
      pruned += cfg.blockedIds.length - next.length;
      cfg.blockedIds = next;
    }
    if (Array.isArray(cfg.scopeWorks) && cfg.scopeWorks.length > 0) {
      const next = cfg.scopeWorks.filter((wt) => validWtags.has(wt));
      pruned += cfg.scopeWorks.length - next.length;
      cfg.scopeWorks = next;
    }
    if (Array.isArray(cfg.pinnedOutfitIds) && cfg.pinnedOutfitIds.length > 0 && outfits.length > 0) {
      const nextO = cfg.pinnedOutfitIds.filter((id) => outfitIdToIdx.has(id));
      pruned += cfg.pinnedOutfitIds.length - nextO.length;
      cfg.pinnedOutfitIds = nextO;
    }
    if (pruned > 0) saveCfg();
    return pruned;
  }

