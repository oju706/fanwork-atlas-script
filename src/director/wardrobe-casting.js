  // ==================== 按聊天隔离的剧组选角与衣柜 (director/wardrobe-casting.js) ====================
  const WardrobeCasting = (() => {
    const DB_NAME = 'ST_Fanwork_Wardrobe_DB';
    const CHAT_LIMIT = 60;
    const RECENT_LIMIT = 36;
    const WILD_NAME_LIMIT = 128;
    const cache = new Map();
    let lastPresent = null;
    const hitHistory = new Map();
    const candidateMetaCache = new Map();
    let chatLru = [];
    let recentCastLru = [];
    let db = null;
    let ready = false;
    let queue = Promise.resolve();
    const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj || {}, key);
    const safeKey = s => typeof s === 'string' && s.length > 0 && s.length <= 80 &&
      !own(Object.prototype, s) && !/[|<>\r\n\x00-\x1f]/.test(s);
    const currentKey = () => Chatu8SnsStore.getCurrentChatKey();
    const unique = list => [...new Set(list.filter(Boolean))];

    const optionKeys = ['wardrobeAutoAudition', 'wardrobeLockBaseWhenNoDna', 'wardrobeProtectCanonOutfit', 'wardrobeStrictHairEye', 'wardrobeMinPosts', 'wardrobeRange', 'wardrobeCompact', 'wardrobeShowThumbnails'];
    function getConfig() {
      return Object.fromEntries([...optionKeys,'wardrobeAutoAuditionPending'].map(key => [key, cfg[key]]));
    }

    function updateConfig(patch = {}) {
      const next = getConfig();
      for (const k of optionKeys) {
        if (!own(patch, k)) continue;
        if (k === 'wardrobeRange' ? !['balanced','popular','all'].includes(patch[k]) : k === 'wardrobeMinPosts' ? ![0, 50, 100, 300].includes(patch[k]) : typeof patch[k] !== 'boolean') {
          throw new Error('无效的衣柜设置 ' + k);
        }
        next[k] = patch[k];
      }
      if (own(patch,'wardrobeAutoAudition')) { cfg.wardrobeAutoAuditionExplicit = true; next.wardrobeAutoAuditionPending = false; }
      if (own(patch,'wardrobeMinPosts')) cfg.wardrobeMinPostsExplicit = true;
      if (own(patch,'wardrobeRange')) cfg.wardrobeMinPostsExplicit = false;
      Object.assign(cfg, next);
      saveCfgDebounced();
      if (!isDestroyed) scheduleSync(80, '衣柜造型同步', false);
      return next;
    }

    const slots = ['base','erotic','swimsuit'];
    const strList = list => Array.isArray(list) ? unique(list.map(x => String(x || '').trim()).filter(Boolean)).slice(0, 64) : [];
    function normalizeCastingFilter(raw = {}) {
      let minPosts = Math.max(0, Math.min(1000000, Math.floor(Number(raw?.minPosts) || 0)));
      let maxPosts = Math.max(0, Math.min(1000000, Math.floor(Number(raw?.maxPosts) || 0)));
      if (maxPosts > 0 && maxPosts < minPosts) [minPosts, maxPosts] = [maxPosts, minPosts];
      return {
        includeCats: strList(raw?.includeCats),
        excludeCats: strList(raw?.excludeCats),
        includeWorks: strList(raw?.includeWorks),
        excludeWorks: strList(raw?.excludeWorks),
        minPosts,
        maxPosts,
      };
    }
    function normalizeRejectedFaces(raw = {}) {
      const out = {};
      if (!raw || typeof raw !== 'object') return out;
      for (const [k, v] of Object.entries(raw)) {
        if (!safeKey(k) || !Array.isArray(v)) continue;
        const list = strList(v);
        if (list.length) out[k] = list;
      }
      return out;
    }
    function createRole(patch = {}) {
      const { castingSecondaryCid, hardLockOutfit, ...fields } = patch;
      const lockedSlots = { ...patch.lockedSlots };
      if (hardLockOutfit) for (const slot of slots) if (patch[slot+'Prompt']) lockedSlots[slot] = true;
      if (castingSecondaryCid && !patch.castingPrimaryCid && !patch.boundCanonCid) {
        fields.needsReselect = true;
        fields.castStatus = 'pending';
      }
      return {
        identityMode: 'auto', castStatus: 'pending', boundCanonCid: '', castingPrimaryCid: '',
        rerollNonce: 0, keepSkinTraits: false, outfitOverride: 'follow',
        basePrompt: '', eroticPrompt: '', eroticBaseHash: '', eroticDirty: false, swimsuitPrompt: '', swimsuitDirty: false,
        lastSeenFloor: 0, genderHint: '', hairHint: '', eyeHint: '', rev: 0, ...fields, lockedSlots,
        faceWeight: CastingMatch.clampWeight(patch.faceWeight, 0),
        cancelledUc: strList(patch.cancelledUc),
        traitHints:{ ...patch.traitHints }, slotRev:{ ...patch.slotRev },
      };
    }

    function createChatStore(chatKey, raw = {}) {
      const roles = {};
      for (const [name, role] of Object.entries(raw.roles || {})) {
        if (!safeKey(name) || !role || typeof role !== 'object') continue;
        const stableName = dnaForm(name).name;
        roles[stableName] = createRole(role);
      }
      return {
        chatKey, updatedAt: raw.updatedAt || Date.now(), storyMode: raw.storyMode === 'original' ? 'original' : 'fanwork',
        blockedMatches:{ ...raw.blockedMatches }, restoredMatches:{ ...raw.restoredMatches },
        activeCandidateMap: { ...raw.activeCandidateMap }, activeCandidateRules: { ...raw.activeCandidateRules },
        mutedGreenlightNames: { ...raw.mutedGreenlightNames },
        castingFilter: normalizeCastingFilter(raw.castingFilter),
        rejectedFaces: normalizeRejectedFaces(raw.rejectedFaces),
        roles,
      };
    }

    // 所有写操作按到达顺序完成，避免回传、切聊天和异步拉取正文互相覆盖。对外只交付快照。
    function serial(task) {
      const run = queue.then(task);
      queue = run.catch(() => {});
      return run;
    }

    function closeDb() {
      if (db) db.close();
      db = null;
      ready = false;
    }

    function openDb() {
      return new Promise(resolve => {
        const idb = topWin?.indexedDB;
        if (!idb) return resolve(null);
        const req = idb.open(DB_NAME, 1);
        let expired = false;
        const timeout = setTimeout(() => { expired = true; resolve(null); }, 1500);
        req.onupgradeneeded = () => {
          const conn = req.result;
          if (!conn.objectStoreNames.contains('chats')) conn.createObjectStore('chats', { keyPath: 'chatKey' });
          if (!conn.objectStoreNames.contains('meta')) conn.createObjectStore('meta');
        };
        req.onsuccess = () => {
          clearTimeout(timeout);
          if (expired || isDestroyed) { req.result.close(); return resolve(null); }
          req.result.onversionchange = closeDb;
          resolve(req.result);
        };
        req.onerror = () => { clearTimeout(timeout); resolve(null); };
      }).catch(() => null);
    }

    async function readRow(table, key) {
      if (db) {
        try {
          return await new Promise((resolve, reject) => {
            const req = db.transaction(table, 'readonly').objectStore(table).get(key);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
        } catch { db?.close(); db = null; }
      }
      try { return JSON.parse(topWin.localStorage.getItem(DB_NAME + ':' + table + ':' + key)); } catch { return null; }
    }

    async function ensureReady() {
      if (ready) return;
      db = await openDb();
      const meta = await readRow('meta', 'lru');
      if (Array.isArray(meta?.chatLru)) chatLru = unique(meta.chatLru).slice(0, CHAT_LIMIT);
      if (Array.isArray(meta?.recentCastLru)) recentCastLru = unique(meta.recentCastLru).slice(0, RECENT_LIMIT);
      ready = true;
    }

    async function persist(store, evicted = []) {
      const meta = { chatLru, recentCastLru };
      // 同一轮返回前重载脚本，仍须知道哪些名字曾触发野生绿灯。该记录不进入可编辑的角色对象。
      const row = store && { ...store, wildNames: [...(hitHistory.get(store.chatKey)?.wild || [])] };
      if (db) {
        try {
          await new Promise((resolve, reject) => {
            const tx = db.transaction(['chats', 'meta'], 'readwrite');
            tx.oncomplete = resolve;
            tx.onerror = tx.onabort = () => reject(tx.error);
            if (row) tx.objectStore('chats').put(row);
            for (const key of evicted) tx.objectStore('chats').delete(key);
            tx.objectStore('meta').put(meta, 'lru');
          });
          return;
        } catch { db?.close(); db = null; }
      }
      try {
        const ls = topWin.localStorage;
        for (const key of evicted) ls.removeItem(DB_NAME + ':chats:' + key);
        if (row) ls.setItem(DB_NAME + ':chats:' + row.chatKey, JSON.stringify(row));
        ls.setItem(DB_NAME + ':meta:lru', JSON.stringify(meta));
      } catch { /* 禁用存储或配额不足时仍保留有界内存副本。 */ }
    }

    async function migrate(row) {
      if (!Object.values(row.roles || {}).some(role => role?.castingSecondaryCid)) return;
      const key = 'backup:v6.8:' + row.chatKey;
      if (await readRow('meta', key)) return;
      if (db) await new Promise((resolve,reject) => {
        const tx = db.transaction(['meta'],'readwrite');
        tx.oncomplete = resolve;
        tx.onerror = tx.onabort = () => reject(new Error('无法备份旧衣柜，保留原存档'));
        tx.objectStore('meta').put(row,key);
      });
      else topWin.localStorage.setItem(DB_NAME + ':meta:' + key,JSON.stringify(row));
      if (!(await readRow('meta',key))?.roles) throw new Error('旧衣柜备份未完成，请检查可用空间');
    }

    async function load(chatKey) {
      await ensureReady();
      let store = cache.get(chatKey);
      if (!store && chatLru.includes(chatKey)) {
        const row = await readRow('chats', chatKey) || {};
        await migrate(row);
        store = createChatStore(chatKey, row);
        if (Array.isArray(row.wildNames)) {
          rememberHits(chatKey, { wild: new Set(row.wildNames.slice(-WILD_NAME_LIMIT)), hits: [], muted: [] });
        }
        cache.set(chatKey, store);
      }
      if (store && chatLru[0] !== chatKey) {
        chatLru = [chatKey, ...chatLru.filter(k => k !== chatKey)];
        await persist(null);
      }
      // 事务内修改副本。正文拉取失败或中途换库时，未保存的改动不能污染下一轮。
      return createChatStore(chatKey, store);
    }

    async function save(store) {
      store.updatedAt = Math.max(Date.now(), (cache.get(store.chatKey)?.updatedAt || 0) + 1);
      const key = store.chatKey;
      cache.set(key, store);
      chatLru = [key, ...chatLru.filter(k => k !== key)];
      const evicted = chatLru.splice(CHAT_LIMIT);
      for (const old of evicted) { cache.delete(old); hitHistory.delete(old); candidateMetaCache.delete(old); }
      await persist(store, evicted);
    }

    function loadChatStore(chatKey = currentKey(), { refresh = false } = {}) {
      return serial(async () => {
        if (refresh) {
          await ensureReady();
          const row = await readRow('chats', chatKey);
          // 跨窗口保存过的版本可以替换旧快照。存储不可用时不要丢弃内存里的衣柜。
          if (row?.chatKey === chatKey && row.updatedAt >= (cache.get(chatKey)?.updatedAt || 0)) {
            await migrate(row);
            cache.set(chatKey, createChatStore(chatKey, row));
          }
        }
        return load(chatKey);
      });
    }

    function saveChatStore(store) {
      const snapshot = createChatStore(store.chatKey, store);
      return serial(async () => {
        const previous = await load(snapshot.chatKey);
        await migrate(store);
        for (const [name,role] of Object.entries(snapshot.roles)) {
          const old = previous.roles[name];
          if (!old || JSON.stringify(role) !== JSON.stringify(old)) role.rev = Math.max(role.rev,old?.rev || 0) + 1;
          for (const slot of slots) if (old && (old[slot+'Prompt'] !== role[slot+'Prompt'] || old[slot+'Dirty'] !== role[slot+'Dirty'] || old.lockedSlots[slot] !== role.lockedSlots[slot])) role.slotRev[slot] = (old.slotRev[slot] || 0) + 1;
        }
        await save(snapshot);
        if (!isDestroyed && snapshot.chatKey === currentKey()) scheduleSync(80, '衣柜造型同步', false);
        return createChatStore(snapshot.chatKey, snapshot);
      });
    }

    function captureCandidateMap(chatKey) {
      const store = cache.get(chatKey);
      return store ? { ...store.activeCandidateMap } : null;
    }

    function captureCandidateRules(chatKey) {
      const store = cache.get(chatKey);
      return store ? { ...store.activeCandidateRules } : null;
    }

    function captureCandidateSnapshot(chatKey) {
      const store = cache.get(chatKey);
      if (!store) return null;
      const roleRevisions = {};
      for (const [name, role] of Object.entries(store.roles || {})) {
        roleRevisions[name] = {
          rev: role.rev || 0,
          slotRev: { ...role.slotRev },
          basePrompt: role.basePrompt || '',
          eroticPrompt: role.eroticPrompt || '',
          swimsuitPrompt: role.swimsuitPrompt || '',
        };
      }
      const rawMeta = candidateMetaCache.get(chatKey) || {};
      const meta = {};
      for (const [k, v] of Object.entries(rawMeta)) meta[k] = { ...v };
      return {
        chatKey,
        indexVersion, diyRevision, chatSessionEpoch,
        candidates: { ...store.activeCandidateMap },
        rules: { ...store.activeCandidateRules },
        meta,
        roleRevisions,
      };
    }

    function rememberCast(cid) {
      recentCastLru = [cid, ...recentCastLru.filter(x => x !== cid)].slice(0, RECENT_LIMIT);
    }

    function getRecentCastLru() {
      return serial(async () => { await ensureReady(); return recentCastLru.slice(); });
    }

    function fnv1a32(text) {
      let h = 0x811c9dc5;
      for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
      return h >>> 0;
    }

    const {
      HAIR_MASK, EYE_MASK, genderMaskOf, hairMaskOf, eyeMaskOf, hairLengthOf, resolveRoleHairLength, dnaHasFanworkIp, dnaTraits, getRoleTraitHints, currentCard, collectDescriptions,
      dnaForm, dnaNameIndex, readDnaLibrary, readChatu8DnaRecords, mentionedDnaNames, computeCoarseGarmentHash, auditionHints,
    } = createChatu8DnaReader({ own, safeKey, unique, fnv1a32 });
    const { workAt, postsAt, traitAt, identityTags, readSkins, buildFacePlan, person } = CastingMatch;
    function hitName(hit, store, dnaNames) {
      if (safeKey(hit.roleName)) return hit.roleName;
      const display = cleanDisplayCharName(hit.name || records[hit.idx]?.[0]);
      const keys = Array.isArray(hit.matchedKeys) ? hit.matchedKeys : [];
      const names = unique([display, hit.name, ...keys]).filter(safeKey);
      return names.map(n => dnaNames?.get(n)).find(Boolean) ||
        names.find(n => own(store.roles, n) || own(store.mutedGreenlightNames, n)) ||
        (keys.includes(display) ? display : keys.find(k => safeKey(k) && (display.startsWith(k + '（') || hit.viaScopeAlias))) || display;
    }

    function isPinned(hit) {
      return Boolean(hit.pinned || cfg.pinnedIds.includes(hit.cid));
    }

    const matchKey = (name, hit) => JSON.stringify([name, hit.wtag || workAt(hit.idx), hit.cid]);
    const customHit = hit => hit.viaWardrobeCanon || hit.idx >= baseRecordCount || trackedOverriddenBaseIdxs.has(hit.idx);
    function isMuted(store, hit) {
      const name = hitName(hit, store);
      const role = store.roles?.[name];
      if (isPinned(hit) || customHit(hit)) return false;
      // 同人本尊在当前聊天手动指定了准确形态/标签时，仅本聊天静默抓错的同名异形态。
      if (role?.castStatus === 'canon' && role.boundCanonCid) {
        return Boolean(hit.cid && hit.cid !== role.boundCanonCid);
      }
      if (role?.identityMode === 'fanwork' || role?.castStatus === 'canon') return false;
      return ['oc','cos_oc'].includes(role?.identityMode) || store.mutedGreenlightNames?.[name] === true || !!store.blockedMatches?.[matchKey(name, hit)];
    }

    function rememberHits(key, info) {
      hitHistory.delete(key);
      hitHistory.set(key, info);
      if (hitHistory.size > CHAT_LIMIT) hitHistory.delete(hitHistory.keys().next().value);
    }

    function classifyHits(store, rawHits, dna, traits) {
      const hits = [], mutedHits = [];
      const dnaNames = dnaNameIndex(dna);
      const info = hitHistory.get(store.chatKey) || { wild: new Set() };
      let changed = false;
      for (const hit of rawHits) {
        const name = hitName(hit, store, dnaNames);
        const role = store.roles[name];
        const protectedHit = isPinned(hit) || customHit(hit) || role?.identityMode === 'fanwork' || role?.castStatus === 'canon' ||
          (dnaHasFanworkIp(dna?.[name]) && !['oc','cos_oc'].includes(role?.identityMode));
        const key = matchKey(name,hit);
        let evidence = '';
        if (safeKey(name) && !protectedHit) {
          info.wild.delete(name);
          info.wild.add(name);
          if (info.wild.size > WILD_NAME_LIMIT) info.wild.delete(info.wild.values().next().value);
          const hints = traits?.get(name) || getRoleTraitHints(role, dna?.[name]);
          const a = hints.genderMask | (hints.primaryHairBit ?? CastingMatch.primary(hints.hairMask)) | hints.eyeMask;
          const b = traitAt(idToIdx.get(hit.cid) ?? hit.idx);
          const conflict = ((a & 3) && (b & 3) && !(a & b & 3)) ||
            ((a & HAIR_MASK) && (b & HAIR_MASK) && !(a & b & HAIR_MASK)) ||
            ((a & EYE_MASK) && (b & EYE_MASK) && !(a & b & EYE_MASK));
          if (conflict) evidence = a + '/' + b;
        }
        if (store.restoredMatches[key] && store.restoredMatches[key] !== evidence) { delete store.restoredMatches[key]; changed = true; }
        if (evidence && store.restoredMatches[key] !== evidence && store.blockedMatches[key] !== evidence) {
          store.blockedMatches[key] = evidence;
          changed = true;
        } else if (!evidence && store.blockedMatches[key]) {
          delete store.blockedMatches[key];
          changed = true;
        }
        const named = { ...hit, roleName: name };
        if (isMuted(store, named)) mutedHits.push(named);
        else hits.push(named);
      }
      info.hits = hits;
      info.muted = mutedHits;
      rememberHits(store.chatKey, info);
      return { hits, mutedHits, changed };
    }

    function filterGreenlightHits(chatKey, rawHits, dna = readChatu8DnaRecords(), floors) {
      return serial(async () => {
        const store = await load(chatKey);
        const traits = rawHits.length && floors?.length ? detectPresentAndNewRoles(store,'',floors,rawHits,dna).traits : null;
        const { hits, mutedHits, changed } = classifyHits(store, rawHits, dna, traits);
        if (changed) await save(store);
        return { hits, mutedHits };
      });
    }

    function buildCastingExclusionSets(store, currentGreenlightHits = []) {
      const usedCids = new Set(cfg.pinnedIds), activeCanonWorkTags = new Set();
      for (const role of Object.values(store.roles || {})) {
        for (const cid of [role.boundCanonCid, role.castingPrimaryCid]) {
          if (cid) usedCids.add(cid);
        }
        if (role.castStatus === 'canon' && role.boundCanonCid) {
          const work = workAt(idToIdx.get(role.boundCanonCid));
          if (work) activeCanonWorkTags.add(work);
        }
      }
      for (const hit of currentGreenlightHits) {
        if (hit.cid) usedCids.add(hit.cid);
        const work = hit.wtag || workAt(idToIdx.get(hit.cid) ?? hit.idx);
        if (work && !isMuted(store, hit)) activeCanonWorkTags.add(work);
      }
      return { usedCids, activeCanonWorkTags };
    }

    function recentHits(key) {
      const info = hitHistory.get(key);
      return info ? [...info.hits, ...info.muted] : [];
    }

    function matchesTraits(trait, { genderMask, hairMask, eyeMask, strict = cfg.wardrobeStrictHairEye !== false }) {
      return (!genderMask || (trait & 3) === genderMask) && (!hairMask || (strict ? (trait & HAIR_MASK) === hairMask : !!(trait & hairMask))) &&
        (!eyeMask || !strict || (trait & EYE_MASK) === eyeMask);
    }
    function skinMismatch(role, hints) {
      const idx = idToIdx.get(role.castingPrimaryCid);
      return role.castStatus === 'bound' && idx !== undefined && !matchesTraits(traitAt(idx), { ...hints, strict:true });
    }
    function recommend(store, options) {
      const excluded = buildCastingExclusionSets(store, options.greenlightHits || recentHits(store.chatKey));
      const seed = fnv1a32([store.chatKey,options.seedKey,options.rerollNonce || 0].join('/'));
      const f = options.ignoreStoreFilter ? {} : (store.castingFilter || {});
      const rejected = (options.seedKey && store.rejectedFaces?.[options.seedKey]) || [];
      const merged = {
        role:{ keepSkinTraits:options.keepSkinTraits },
        ...options,
        includeCats: options.includeCats ?? f.includeCats,
        excludeCats: options.excludeCats ?? f.excludeCats,
        includeWorks: options.includeWorks ?? f.includeWorks,
        excludeWorks: options.excludeWorks ?? f.excludeWorks,
        minPosts: options.minPosts !== undefined ? options.minPosts : (f.minPosts || undefined),
        maxPosts: options.maxPosts !== undefined ? options.maxPosts : (f.maxPosts || undefined),
        excluded: [...(options.excluded || []), ...rejected],
      };
      return CastingMatch.recommend(merged, { ...excluded, seed, recent:recentCastLru });
    }
    async function recommendFaces(options = {}) {
      return recommend(options.chatStore || await loadChatStore(options.chatKey), options);
    }
    async function sampleCastingCandidates(options = {}) {
      const limit = clampInt(options.limit,8,12,10);
      const { exact, near } = await recommendFaces({ ...options, limit });
      return exact.concat(near).slice(0,limit);
    }
    let wCacheKey = '', cachedWorkCats = null, cachedSortedWorks = null, cachedWorkIdxByTag = null, cachedWorkDict = null, cachedRecWorkIdx = null;
    function ensureWorkCaches() {
      const k = `${indexVersion}:${workCatalog.length}:${records.length}`;
      if (wCacheKey === k && cachedWorkCats) return;
      wCacheKey = k;
      const buckets = new Map(), sorted = [], wtagToIdx = new Map(), dict = [];
      const addW = (wtag, cn = '', orig = '', sub = '', s = '') => {
        let id = wtagToIdx.get(wtag);
        if (id === undefined) { id = dict.length; wtagToIdx.set(wtag, id); dict.push({ wtag, search: [s, cn, orig, wtag, sub].filter(Boolean).join('\0').toLowerCase() }); }
        return id;
      };
      const addCat = (sub, cat, cnt) => { if (!sub) return; const e = buckets.get(sub) || { name: sub, cat: cat || 'other', workCount: 0, charCount: 0 }; e.workCount++; e.charCount += cnt || 0; buckets.set(sub, e); };
      for (const w of workCatalog) {
        if (!w) continue;
        if (w.wtag) { const cn = w.cnLabel || w.origLabel || w.wtag; const id = addW(w.wtag, cn, w.origLabel, w.sub, w.searchStr); sorted.push({ wtag: w.wtag, cnLabel: cn, sub: w.sub || '', count: w.count || 0, _search: dict[id].search }); }
        addCat(w.sub, w.cat, w.count);
      }
      const needFbCats = !buckets.size;
      if (packWorkMeta) for (const [wt, wm] of Object.entries(packWorkMeta)) if (Array.isArray(wm)) { addW(wt, wm[3], '', wm[1]); if (needFbCats) addCat(wm[1], wm[0], 0); }
      const rwi = new Int32Array(records.length);
      for (let i = 0; i < records.length; i++) {
        const wt = workAt(i);
        if (!wt) { rwi[i] = -1; continue; }
        let id = wtagToIdx.get(wt);
        if (id === undefined) { const w = workByTag.get(wt); id = addW(wt, w?.cnLabel, w?.origLabel, w?.sub, w?.searchStr); }
        rwi[i] = id;
      }
      sorted.sort((a, b) => (b.count - a.count) || a.cnLabel.localeCompare(b.cnLabel, 'zh'));
      cachedSortedWorks = sorted;
      cachedWorkCats = [...buckets.values()].sort((a, b) => (b.charCount - a.charCount) || (b.workCount - a.workCount) || a.name.localeCompare(b.name, 'zh'));
      cachedWorkIdxByTag = wtagToIdx; cachedWorkDict = dict; cachedRecWorkIdx = rwi;
    }
    const listWorkCategories = () => (ensureWorkCaches(), cachedWorkCats);
    function searchWorksForCasting(q = '', limit = 24) {
      ensureWorkCaches();
      const kw = String(q || '').trim().toLowerCase(), maxN = clampInt(limit, 1, 100, 24);
      if (!kw) return cachedSortedWorks.slice(0, maxN);
      const out = [];
      for (const w of cachedSortedWorks) { if (w._search.includes(kw)) { out.push(w); if (out.length >= maxN) break; } }
      return out;
    }
    function updateCastingFilter(patch = {}, chatKey = currentKey()) {
      return serial(async () => {
        const store = await load(chatKey);
        store.castingFilter = normalizeCastingFilter({ ...store.castingFilter, ...patch });
        await save(store);
        return createChatStore(chatKey, store);
      });
    }
    async function readStoreReadOnly(chatKey) {
      const hit = cache.get(chatKey);
      if (hit) return createChatStore(chatKey, hit);
      await ensureReady();
      return createChatStore(chatKey, cache.get(chatKey) || await readRow('chats', chatKey) || {});
    }
    async function queryCastingCatalog({ chatKey = currentKey(), query = '', gender, hairMask, eyeMask,
      minPosts, maxPosts, workTag, includeCats, excludeCats, includeWorks, excludeWorks, useStoreFilter = false, page = 1, pageSize = 30, signal, cancelled } = {}) {
      const aborted = () => Boolean(isDestroyed || signal?.aborted || cancelled?.());
      if (aborted()) return { total: 0, items: [], cancelled: true };
      const store = await readStoreReadOnly(chatKey);
      if (aborted()) return { total: 0, items: [], cancelled: true };
      ensureWorkCaches();
      const f = useStoreFilter ? (store.castingFilter || {}) : {};
      const effMin = minPosts !== undefined ? Number(minPosts) || 0 : (f.minPosts || 0);
      const effMax = maxPosts !== undefined ? Number(maxPosts) || 0 : (f.maxPosts || 0);
      const wf = { includeCats: includeCats ?? f.includeCats, excludeCats: excludeCats ?? f.excludeCats, includeWorks: includeWorks ?? f.includeWorks, excludeWorks: excludeWorks ?? f.excludeWorks };
      const hasWf = Boolean(wf.includeCats?.length || wf.excludeCats?.length || wf.includeWorks?.length || wf.excludeWorks?.length);
      const bound = new Map(), canon = new Set(cfg.pinnedIds);
      for (const [name, role] of Object.entries(store.roles)) {
        if (role.castStatus === 'canon') canon.add(role.boundCanonCid);
        if (role.castingPrimaryCid) bound.set(role.castingPrimaryCid, name);
      }
      for (const hit of recentHits(chatKey)) if (!isMuted(store, hit)) canon.add(hit.cid);
      const hints = { genderMask: genderMaskOf(gender), hairMask, strict: false };
      const q = String(query).trim().toLowerCase();
      const size = clampInt(pageSize, 1, 200, 30), offset = (clampInt(page, 1, Number.MAX_SAFE_INTEGER, 1) - 1) * size;
      const matchedW = q ? new Set() : null, allowedW = hasWf ? new Set() : null;
      const targetWid = workTag ? (cachedWorkIdxByTag.has(workTag) ? cachedWorkIdxByTag.get(workTag) : -2) : -1;
      if (matchedW || allowedW) {
        for (let wid = 0; wid < cachedWorkDict.length; wid++) {
          const e = cachedWorkDict[wid];
          if (matchedW && e.search.includes(q)) matchedW.add(wid);
          if (allowedW && CastingMatch.matchesWorkFilter(e.wtag, wf)) allowedW.add(wid);
        }
      }
      const items = [];
      let total = 0, sliceStart = performance.now();
      for (let i = 0; i < records.length; i++) {
        if ((i & 4095) === 4095) {
          if (aborted()) return { total: 0, items: [], cancelled: true };
          if (performance.now() - sliceStart > 8) {
            await new Promise(r => setTimeout(r, 0));
            if (aborted()) return { total: 0, items: [], cancelled: true };
            sliceStart = performance.now();
          }
        }
        const wid = cachedRecWorkIdx[i];
        if ((targetWid !== -1 && wid !== targetWid) || (allowedW && !allowedW.has(wid))) continue;
        const posts = postsAt(i);
        if (posts < effMin || (effMax > 0 && posts > effMax)) continue;
        const trait = traitAt(i);
        if (!matchesTraits(trait, hints) || (eyeMask && !(trait & eyeMask & EYE_MASK))) continue;
        const rec = records[i], cid = recordIds[i];
        if (q && !(matchedW && matchedW.has(wid)) && !String(rec[0]).toLowerCase().includes(q) && !cid.toLowerCase().includes(q) &&
            !String(rec[6] || '').toLowerCase().includes(q) && !rec[1]?.some(k => String(k).toLowerCase().includes(q))) continue;
        if (total++ < offset || items.length >= size) continue;
        items.push({ idx: i, cid, name: rec[0], ...identityTags(i, rec[3]), trait, posts, canonInUse: canon.has(cid), alreadyBoundBy: bound.get(cid) || '' });
      }
      return aborted() ? { total: 0, items: [], cancelled: true } : { total, items };
    }


    async function evict(store, canonCid, hits, dna = store.chatKey === currentKey() ? readChatu8DnaRecords() : null) {
      const evicted = [];
      if (!canonCid) return evicted;
      const trait = traitAt(idToIdx.get(canonCid));
      const reserved = [...hits, { cid:canonCid, pinned:true }];
      for (const [name,role] of Object.entries(store.roles)) {
        if (!role.castingPrimaryCid || role.skinSource === 'manual' || person(role.castingPrimaryCid) !== person(canonCid)) continue;
        const hints = auditionHints(name,role,dna?.[name]);
        hints.genderMask ||= trait & 3;
        hints.primaryHairBit ||= CastingMatch.primary(trait);
        const choice = cfg.wardrobeAutoAudition && CastingMatch.canMatch(hints) && (await recommend(store, {
          ...hints, greenlightHits:reserved, role, seedKey:name, rerollNonce:++role.rerollNonce, limit:1, approximate:false,
        })).exact[0];
        role.castingPrimaryCid = choice?.cid || '';
        role.castStatus = choice ? 'bound' : 'pending';
        role.skinSource = 'auto';
        role.rev++;
        if (choice) rememberCast(choice.cid);
        evicted.push(name);
      }
      return evicted;
    }

    function evictCollidingOcSkinsWhenCanonArrives(chatKey, canonCid) {
      return serial(async () => {
        const store = await load(chatKey);
        const evicted = await evict(store,canonCid,recentHits(chatKey));
        if (evicted.length) await save(store);
        return evicted;
      });
    }

    function recentText(scanText, floors) {
      const last = Array.isArray(floors) ? floors.filter(floor => !floor?.is_system).slice(-2) : [];
      const lines = last.map(floor => typeof floor === 'string' ? floor : floor?.text ?? floor?.mes ?? floor?.message);
      const raw = lines.some(line => typeof line === 'string') ? lines.join('\n') : String(scanText || '');
      return cleanTavernText(raw.replace(/<wardrobe_save>[\s\S]*?<\/wardrobe_save>/gi,' '));
    }

    const validName = name => safeKey(name) && !/^(?:系统.*|任务.*|状态栏|提示|时间|日期|地点|场景|心声|旁白|天气.*|环境|描述|章节|众人|所有人|群聊|消息|内容|对话|他|她|我|你|角色|user|char|system|assistant|narrator|\d+)$/i.test(name);
    const original = role => ['oc','cos_oc'].includes(role?.identityMode);
    function detectPresentAndNewRoles(store, scanText, recentFloors, greenlightHits = [], dnaRecords = null) {
      const roles = store.roles || {}, names = dnaNameIndex(dnaRecords), confirmed = new Set(), uncertain = new Set();
      const ctx = stAdapter.getContext(), card = currentCard(ctx);
      const opening = !recentFloors?.length && !scanText || recentFloors?.length === 1 && Number(recentFloors[0]?.id) === 0;
      const text = recentText(scanText || (opening && ctx?.chat?.length === 1 ? ctx.chat[0].mes : ''),recentFloors);
      const register = name => { if (validName(name) && !names.has(name)) names.set(name,name); };
      for (const name of Object.keys(roles)) register(name);
      for (const hit of greenlightHits) {
        const name = hitName(hit,store,names);
        if (isPinned(hit) || customHit(hit) || roles[name]?.identityMode === 'fanwork') confirmed.add(name);
        else if (!original(roles[name]) && !isMuted(store,hit)) uncertain.add(name);
      }
      for (const match of text.matchAll(/\{([^{}\n]{1,32})\}\s*(?:[（(][^()（）\n]{0,88}[）)])?\s*(?=[「『“"：:])|【([^【】\n]{1,32})】\s*(?=[：:「『“"])/g)) register((match[1] || match[2]).trim());
      for (const match of text.matchAll(/(?:^|[\n。！？；，」』”])\s*([\u3400-\u9fff·]{2,9}?)(?:(?:低声|轻声|小声|大声|笑着|缓缓|忽然|轻轻|冷冷|开口|转身|轻笑着|微笑着|低头))*?(?:说(?:道)?|问(?:道)?|答道|喊道|笑道|低语|道|回答)\s*[:：]?\s*(?=[「『“"])/g)) register(match[1]);
      if (validName(card.name)) register(card.name);
      const present = mentionedDnaNames(text,dnaRecords,names);
      if (opening && validName(card.name) && names.get(card.name)) present.add(names.get(card.name));
      const descriptions = collectDescriptions(text,names), traits = new Map(), eligibleNames = [], presentNames = [...present].filter(validName);
      for (const name of presentNames) {
        const role = roles[name], dna = dnaRecords?.[name];
        const hints = auditionHints(name,role,dna,text,{ names,card,descriptions });
        if (role?.skinSource === 'auto' && role.lastConfirmedTraits && !role.ignoreHair && !role.ignoreGender) {
          for (const field of ['genderMask','primaryHairBit','hairMask','eyeMask']) if (!hints[field] && !hints.ambiguous && !(field === 'eyeMask' && role.ignoreEyes) && !(field === 'primaryHairBit' && hints.hairMask)) hints[field] = role.lastConfirmedTraits[field];
        }
        traits.set(name,hints);
        if (role?.identityMode === 'fanwork' || role?.castStatus === 'canon' || !original(role) && dnaHasFanworkIp(dna)) confirmed.add(name);
        if (confirmed.has(name)) uncertain.delete(name);
        if (cfg.wardrobeAutoAudition && CastingMatch.canMatch(hints) && !confirmed.has(name) && !uncertain.has(name) && role?.skinSource !== 'manual' &&
            !role?.needsReselect && role?.castStatus !== 'native_bo' && role?.identityMode !== 'cos_oc' &&
            (!role?.castingPrimaryCid || role.skinSource === 'auto' && skinMismatch(role,hints))) eligibleNames.push(name);
      }
      return { presentNames, eligibleNames, pendingNames:eligibleNames, traits, confirmed, uncertain, text, card, names, descriptions };
    }

    const misses = new Set();
    let postsForMisses;
    async function auditionGroups(store, names, traits, hits, lines) {
      const candidates = {}, rules = {}, meta = {}, pools = new Map(), keys = new Map();
      if (!names.length) return { candidates,rules,meta };
      if (postsForMisses !== recordPosts) { misses.clear(); postsForMisses = recordPosts; }
      const occupied = buildCastingExclusionSets(store,hits);
      const context = JSON.stringify([store.chatKey,indexVersion,diyRevision,cfg.wardrobeRange,cfg.wardrobeMinPosts,cfg.wardrobeMinPostsExplicit,
        cfg.blockedIds,store.castingFilter,[...occupied.usedCids],[...occupied.activeCanonWorkTags],CastingMatch.progress.pending]);
      for (const name of names) {
        const role = store.roles[name], hints = traits.get(name);
        const key = JSON.stringify([context,name,hints,role.rerollNonce,store.rejectedFaces?.[name] || []]);
        if (misses.has(key)) { keys.set(name,key); continue; }
        const pool = await recommend(store,{ ...hints, role, seedKey:name, rerollNonce:role.rerollNonce, greenlightHits:hits,
          limit:Math.max(10,names.length), approximate:false });
        if (pool.exact.length) pools.set(name,pool.exact);
        else if (!pool.incomplete && CastingMatch.progress.ready) keys.set(name,key);
      }
      const assigned = CastingMatch.assign(pools), used = new Set([...assigned.values()].map(item => person(item.cid)));
      for (const name of names) {
        const role = store.roles[name], item = assigned.get(name);
        if (!item) {
          role.castReason = keys.has(name) || pools.has(name) || role.castReason === 'no_match' ? 'no_match' : 'retry';
          if (keys.has(name)) {
            if (misses.size >= 96) misses.delete(misses.keys().next().value);
            misses.add(keys.get(name));
          }
          continue;
        }
        if (role.castingPrimaryCid && role.castingPrimaryCid !== item.cid) role.previousFace = role.castingPrimaryCid;
        const { genderMask,hairMask,primaryHairBit,eyeMask } = traits.get(name);
        Object.assign(role,{ castStatus:'bound', castingPrimaryCid:item.cid, skinSource:'auto', castReason:'', rev:role.rev+1,
          lastConfirmedTraits:{ genderMask,hairMask,primaryHairBit,eyeMask } });
      }
      let remaining = 10;
      if (assigned.size) lines.push('【🎬新角色纯骨相试镜池】仅可用该人物本组编号回传 @cast|角色名|C编号，不合适填 none。');
      for (const [pos,[name,item]] of [...assigned].entries()) {
        if (!remaining) break;
        const count = Math.ceil(remaining / (assigned.size - pos)), codes = [];
        lines.push('仅供「' + name + '」选择');
        for (const choice of [item,...pools.get(name)]) {
          if (codes.length && used.has(person(choice.cid))) continue;
          const code = 'C' + String(11 - remaining--).padStart(2,'0');
          codes.push(code);
          candidates[code] = choice.cid;
          meta[code] = { cid:choice.cid, ctag:choice.ctag, wtag:choice.wtag, trait:choice.trait };
          used.add(person(choice.cid));
          lines.push(choice.line.replace(/^#C\d+/, '#' + code));
          if (codes.length === count) break;
        }
        rules[name] = codes.join(' ');
      }
      return { candidates,rules,meta };
    }
    function outfitChoice(role, isCanon, dna, mode, gender, trait) {
      const override = role.outfitOverride || 'follow';
      const genderBit = genderMaskOf(role.genderHint) || (dnaTraits(dna) & 3) || (trait & 3);
      const applies = gender === '男女全员' || genderBit === (gender === '仅男角' ? 2 : 1);
      const globalIsSwim = mode === '泳装';
      const globalIsDirectPeek = mode === '直球走光';
      const globalIsErotic = mode === '色气暴改' || globalIsDirectPeek;
      // 泳装规则对全员生效（不管是否为同人本尊），仅单人显式设为 original（按剧情正常穿）时豁免；
      // 原作服装保护仅阻挡全局色气暴改/直球走光。
      const protect = override === 'original' || (override === 'follow' && isCanon && cfg.wardrobeProtectCanonOutfit && !globalIsSwim);
      const effectiveMode = protect
        ? 'original'
        : override !== 'follow'
          ? override
          : globalIsSwim || applies
            ? (globalIsSwim ? 'swimsuit' : globalIsDirectPeek ? 'direct_peek' : globalIsErotic ? 'erotic' : 'original')
            : 'original';
      const slot = effectiveMode === 'swimsuit'
        ? 'swimsuit'
        : (effectiveMode === 'erotic' || effectiveMode === 'direct_peek')
          ? 'erotic'
          : 'base';
      return { effectiveMode, slot, protect };
    }
    function outfitDirective(role, isCanon, dna, mode, gender, trait) {
      const { slot,effectiveMode,protect } = outfitChoice(role,isCanon,dna,mode,gender,trait);
      const prompt = role[slot + 'Prompt'], locked = role.lockedSlots[slot];
      const eroticTierFlag = effectiveMode === 'direct_peek'
        ? '[💋档2·真空直球走光]'
        : effectiveMode === 'erotic'
          ? '[🔥档1·真空擦边走光]'
          : '';
      const flags = [protect ? '🛡️锁原装' : '', eroticTierFlag, locked ? '🔒焊死定妆' : ''].filter(Boolean);
      if (prompt && (locked || !role[slot + 'Dirty'])) {
        flags.push('[👗衣柜已锁定(' + slot + ')] ' + prompt);
      } else if (slot !== 'base' || role.baseDirty || (!isCanon && !computeCoarseGarmentHash(dna) && cfg.wardrobeLockBaseWhenNoDna)) {
        const label = slot === 'erotic'
          ? (effectiveMode === 'direct_peek' ? '💋待定妆直球走光' : '🔥待定妆暴改')
          : slot === 'swimsuit'
            ? '👙待定妆泳装'
            : '📌待锁首套原装';
        flags.push('[' + label + '] @need_wardrobe_save=' + slot);
      }
      return flags.join(' ');
    }

    const actorCid = role => role.boundCanonCid || role.castingPrimaryCid;
    function faceFor(role, hints, skin, canon, conflict = false) {
      const suspended = !canon && role.skinSource !== 'manual' && role.castingPrimaryCid &&
        (conflict || !skin || skin.unverified || CastingMatch.grade(hints,skin,false) === null);
      return { ...buildFacePlan(canon ? { ...role,identityMode:'fanwork' } : role,hints,suspended ? {} : skin), suspended:!!suspended };
    }
    async function buildWardrobeRelayPayloadAsync({ chatKey = currentKey(), scanText = '', recentFloors = [], greenlightHits = [],
      globalWardrobeMode = '原装', globalWardrobeGender = '仅女角', dnaRecords = readChatu8DnaRecords() } = {}) {
      const version = indexVersion, epoch = chatSessionEpoch, revision = diyRevision, auto = cfg.wardrobeAutoAudition;
      const store = await loadChatStore(chatKey), before = JSON.stringify(store);
      let found = detectPresentAndNewRoles(store,scanText,recentFloors,greenlightHits,dnaRecords);
      const { hits, mutedHits, changed } = classifyHits(store,greenlightHits,dnaRecords,found.traits);
      const hitByName = new Map();
      for (const hit of hits) if (!hitByName.has(hit.roleName)) hitByName.set(hit.roleName,hit);
      if (changed || mutedHits.length) found = detectPresentAndNewRoles(store,scanText,recentFloors,hits,dnaRecords);
      const { presentNames, eligibleNames, traits, confirmed, uncertain } = found;
      const floor = recentFloors?.at(-1), floorId = Number(floor?.id ?? floor?.message_id ?? floor);
      const occupied = new Set(hits.map(hit => person(hit.cid)));
      const lookup = name => confirmed.has(name) ? store.roles[name].boundCanonCid || hitByName.get(name)?.cid : store.roles[name].castingPrimaryCid;
      for (const name of presentNames) {
        const role = store.roles[name] ||= createRole();
        if (Number.isInteger(floorId) && floorId >= 0) role.lastSeenFloor = floorId;
        if (role.eroticPrompt && !role.lockedSlots.erotic && !role.eroticDirty) {
          const hash = computeCoarseGarmentHash(dnaRecords?.[name]);
          if (hash && hash !== role.eroticBaseHash) role.eroticDirty = true;
        }
        if (!confirmed.has(name) && !actorCid(role) && !CastingMatch.canMatch(traits.get(name)) && role.castStatus !== 'native_bo') role.castReason = 'defer_traits';
      }
      const details = await readSkins(presentNames.map(name => idToIdx.get(lookup(name))));
      const pendingNames = [];
      for (const name of presentNames) {
        const role = store.roles[name], hints = traits.get(name), cid = role.castingPrimaryCid;
        if (!cid) { if (eligibleNames.includes(name)) pendingNames.push(name); continue; }
        if (confirmed.has(name) || uncertain.has(name) || role.skinSource === 'manual') continue;
        const skin = details.get(idToIdx.get(cid));
        const collision = occupied.has(person(cid));
        if (collision || faceFor(role,hints,skin,false).suspended) {
          role.castReason = !skin || skin.unverified ? 'retry' : 'conflict';
          if (auto && role.skinSource === 'auto' && skin && !skin.unverified && CastingMatch.canMatch(hints)) pendingNames.push(name);
        } else role.castReason = '';
      }
      const lines = [], auditions = [];
      const { candidates, rules, meta } = await auditionGroups(store,pendingNames,traits,greenlightHits,auditions);
      const actors = await readSkins(pendingNames.map(name => idToIdx.get(lookup(name))));
      for (const [idx,skin] of actors) details.set(idx,skin);
      for (const name of presentNames) {
        const role = store.roles[name], hints = traits.get(name), canon = confirmed.has(name), hit = hitByName.get(name);
        const cid = lookup(name), idx = idToIdx.get(cid), skin = details.get(idx), parts = [];
        const plan = faceFor(role,hints,skin,canon,uncertain.has(name) || occupied.has(person(cid)));
        if (canon && cid) parts.push('[🌟真同人本尊] ' + (plan.positive || '1.0::' + cid + '::') + '（保留原生特征，禁套皮或剥离）');
        else if (plan.suspended) parts.push('原长相与当前档案不符或暂不可用，保留原貌');
        else if (plan.positive) parts.push('[🎭皮套已锁定] ' + plan.positive + (plan.negative ? ' | uc:' + plan.negative : ''));
        if (hit && !canon && !original(role)) parts.push('[🔍同名同人待验身] ' + hit.name + '（本尊回传 @canon|' + name + '|' + hit.cid + '）');
        const outfit = outfitDirective(role,canon,dnaRecords?.[name],globalWardrobeMode,globalWardrobeGender,hints.genderMask || traitAt(idx));
        if (outfit) parts.push(outfit);
        if (parts.length) lines.push('- ' + name + '：' + parts.join('｜'));
      }
      lines.push(...auditions);
      store.activeCandidateMap = candidates;
      store.activeCandidateRules = rules;
      return serial(async () => {
        if (isDestroyed || epoch !== chatSessionEpoch || indexVersion !== version || revision !== diyRevision || auto !== cfg.wardrobeAutoAudition ||
            cache.has(chatKey) && cache.get(chatKey).updatedAt !== store.updatedAt) throw new Error('人物记录或图鉴已更新，请重新读取');
        for (const name of pendingNames) if (store.roles[name].castingPrimaryCid && !store.roles[name].castReason) rememberCast(store.roles[name].castingPrimaryCid);
        if (JSON.stringify(store) !== before) await save(store);
        candidateMetaCache.set(chatKey,meta);
        const entryText = lines.length ? '【剧组造型与衣柜锁定令（优先级高于末尾原始DNA）】\n' + lines.join('\n') : '';
        const sig = entryText ? fnv1a32(entryText + JSON.stringify(candidates)).toString(16) : '';
        if (chatKey === currentKey()) lastPresent = { chatKey, names:presentNames.slice() };
        return { entryText,sig,mutedNames:unique(mutedHits.map(hit => hit.roleName)),pendingNames,presentNames,eligibleNames };
      });
    }

    function resolveCastCid(value, candidateMap, candidateMeta = null, coldContents = null) {
      const match = value.match(/^#?C(\d{1,2})$/i);
      if (match) return candidateMap['C' + match[1].padStart(2,'0')] || '';
      const normalize = tag => String(tag || '').trim().toLowerCase().replace(/[ _]+/g,'_');
      const pair = value.split(/[,，]/).map(normalize);
      if (pair.length !== 2 || !pair.every(Boolean)) return '';
      const found = new Set();
      for (const [code,cid] of Object.entries(candidateMap)) {
        const idx = idToIdx.get(cid), frozen = candidateMeta?.[code];
        const tags = frozen?.cid === cid ? frozen : identityTags(idx,coldContents?.get(idx) ?? records[idx]?.[3]);
        if (normalize(tags.ctag) === pair[0] && normalize(tags.wtag) === pair[1]) found.add(cid);
      }
      return found.size === 1 ? [...found][0] : '';
    }
    function parseAndApplyWardrobeSave(rawText, chatKey = currentKey(), requestCandidates = null, requestRules = null, requestSnapshot = null) {
      const lines = [];
      const answer = String(rawText || '').replace(/<(think|thinking|reasoning|director_thinking)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
      for (const block of answer.matchAll(/<wardrobe_save>([\s\S]*?)<\/wardrobe_save>/gi)) {
        for (const raw of block[1].split(/\r?\n/)) {
          const match = raw.trim().match(/^@(canon|cast|save)\s*\|([^|]+)\|(.+)$/i);
          if (!match) continue;
          const name = match[2].trim();
          if (safeKey(name)) lines.push({ kind: match[1].toLowerCase(), name, value: match[3].trim() });
        }
      }
      if (!lines.length) return Promise.resolve({ applied: false, events: [] });
      const stale = () => requestSnapshot && (requestSnapshot.chatKey !== chatKey || requestSnapshot.indexVersion !== indexVersion ||
        requestSnapshot.chatSessionEpoch !== chatSessionEpoch || requestSnapshot.diyRevision !== diyRevision);
      if (stale()) return Promise.resolve({ applied:false,events:[] });
      const dna = chatKey === currentKey() ? readChatu8DnaRecords() : null;
      const names = dnaNameIndex(dna);
      return serial(async () => {
        const store = await load(chatKey);
        const hits = recentHits(chatKey);
        const candidates = requestSnapshot?.candidates || requestCandidates || store.activeCandidateMap;
        const rules = requestSnapshot?.rules || requestRules || store.activeCandidateRules;
        const candidateMeta = requestSnapshot?.meta || candidateMetaCache.get(chatKey) || null;
        const roleRevisions = requestSnapshot?.roleRevisions || null;
        const existingNames = new Set(Object.keys(store.roles));
        // 若存在裸标签 @cast 且当前候选含冷分片空正文，按需补读一次当轮候选的冷正文
        let coldContents = null;
        const needsColdPairLookup = lines.some(l => l.kind === 'cast' && !/^none$/i.test(l.value) && !/^#?C\d{1,2}$/i.test(l.value));
        if (needsColdPairLookup) {
          const coldIndices = [];
          for (const cid of Object.values(candidates || {})) {
            const idx = idToIdx.get(cid);
            if (idx !== undefined && records[idx] && !records[idx][3] && !records[idx][6]) coldIndices.push(idx);
          }
          if (coldIndices.length) {
            coldContents = await fetchCharContentsByIndices(unique(coldIndices));
          }
        }
        const metaByCid = new Map();
        if (candidateMeta) {
          for (const m of Object.values(candidateMeta)) {
            if (m && m.cid) metaByCid.set(m.cid, m);
          }
        }
        const events = [];
        for (const { kind, name: rawName, value } of lines) {
          const key = dnaForm(rawName).name;
          const name = own(rules, key) ? key : names.get(key) ?? key;
          if (!safeKey(name)) continue;
          const role = store.roles[name] || createRole();
          const saved = roleRevisions?.[name];
          if (roleRevisions && !!saved !== existingNames.has(name)) continue;
          if (kind !== 'save' && saved && saved.rev !== role.rev) continue;
          if (kind === 'canon') {
            if (!idToIdx.has(value) || original(role) || role.skinSource === 'manual' || store.storyMode === 'original' ||
                !hits.some(hit => hit.cid === value && hit.roleName === name && !isMuted(store,hit))) continue;
            const same = role.castStatus === 'canon' && role.boundCanonCid === value && !store.mutedGreenlightNames[name];
            role.castStatus = 'canon';
            role.boundCanonCid = value;
            role.castingPrimaryCid = '';
            role.rev = (role.rev || 0) + 1;
            delete store.mutedGreenlightNames[name];
            store.roles[name] = role;
            const evicted = await evict(store, value, hits);
            if (!same || evicted.length) events.push({ kind, name, cid: value, evicted });
          } else if (kind === 'cast') {
            if (!cfg.wardrobeAutoAudition || !own(rules,name) || role.skinSource === 'manual' || role.identityMode === 'cos_oc' || role.needsReselect || role.castReason === 'manual_native') continue;
            if (role.identityMode === 'fanwork' || role.castStatus === 'canon' ||
                (role.identityMode !== 'oc' && dnaHasFanworkIp(dna?.[name]))) continue;
            const native = /^none$/i.test(value);
            const cid = native ? '' : resolveCastCid(value, candidates, candidateMeta, coldContents);
            if (!native && !cid) continue;
            if (cid) {
              if (!rules[name].split(' ').some(code => candidates[code] === cid)) continue;
              const idx = idToIdx.get(cid);
              const frozenMeta = metaByCid.get(cid);
              const effectiveTrait = (idx !== undefined && traitAt(idx)) || frozenMeta?.trait || 0;
              // 重载或冷分片热索引未就绪时，允许已核验的当轮冻结候选通过，绝不跨组放行。
              if (idx === undefined) {
                if (!frozenMeta) continue;
              } else if (effectiveTrait && !matchesTraits(effectiveTrait, getRoleTraitHints(role, dna?.[name]))) {
                continue;
              }
            }
            const status = native ? 'pending' : 'bound';
            const already = role.castStatus === status && role.castingPrimaryCid === cid;
            if (cid && !already) {
              const { usedCids, activeCanonWorkTags } = buildCastingExclusionSets(store, hits);
              const targetIdx = idToIdx.get(cid);
              const wtag = targetIdx !== undefined ? workAt(targetIdx) : (metaByCid.get(cid)?.wtag || '');
              if ([...usedCids].some(other => person(other) === person(cid)) || (wtag && activeCanonWorkTags.has(wtag))) continue;
            }
            if (already && !native) continue;
            role.castStatus = status;
            role.skinSource = 'auto';
            role.boundCanonCid = '';
            role.castReason = native ? 'no_match' : '';
            role.castingPrimaryCid = cid;
            role.rev = (role.rev || 0) + 1;
            if (cid) rememberCast(cid);
            store.roles[name] = role;
            events.push({ kind, name, cid, status });
          } else {
            const m = value.match(/^(base|erotic|swimsuit)\s*\|(.+)$/i);
            if (!m || !m[2].trim()) continue;
            const slot = m[1].toLowerCase(), prompt = m[2].trim();
            // 校验发出请求后的手动修改/固定，防止迟到回包覆写玩家刚改好的衣服
            if (role.lockedSlots[slot] || saved && ((saved.slotRev?.[slot] || 0) !== (role.slotRev[slot] || 0) ||
                role[slot+'Prompt'] !== saved[slot+'Prompt'])) continue;
            const hash = computeCoarseGarmentHash(dna?.[name]);
            const same = role[slot + 'Prompt'] === prompt && !role[slot + 'Dirty'] && (!hash || hash === role.eroticBaseHash);
            if (same) continue;
            role[slot + 'Prompt'] = prompt;
            role[slot + 'Dirty'] = false;
            role.slotRev[slot] = (role.slotRev[slot] || 0) + 1;
            if (slot === 'erotic') role.eroticBaseHash = hash;
            role.rev = (role.rev || 0) + 1;
            store.roles[name] = role;
            events.push({ kind, name, slot });
          }
        }
        if (stale()) return { applied:false,events:[] };
        if (events.length) {
          await save(store);
          if (!isDestroyed) scheduleSync(80, '衣柜造型同步', false);
        }
        return { applied: events.length > 0, events };
      });
    }

    function setRoleCanonicalCid(roleName, cid, chatKey = currentKey(), expectedRev) {
      if (!safeKey(roleName) || !cid || !idToIdx.has(cid)) return Promise.resolve({ ok: false });
      return serial(async () => {
        const store = await load(chatKey);
        const role = store.roles[roleName] || createRole();
        if (expectedRev !== undefined && role.rev !== expectedRev) return { ok:false };
        role.identityMode = 'fanwork';
        role.castStatus = 'canon';
        role.boundCanonCid = cid;
        role.castingPrimaryCid = '';
        role.skinSource = 'manual';
        delete role.previousFace;
        role.needsReselect = false;
        role.rev++;
        delete store.mutedGreenlightNames[roleName];
        store.roles[roleName] = role;
        const evicted = await evict(store, cid, recentHits(chatKey));
        await save(store);
        if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '指定同人本尊标签', false);
        return { ok: true, evicted, store: createChatStore(chatKey, store) };
      });
    }

    function bindRoleSkin(roleName, { primaryCid, identityMode, keepSkinTraits, eyeCorrection, faceWeight, cancelledUc, expectedRev } = {}, chatKey = currentKey()) {
      if (!safeKey(roleName) || primaryCid && !idToIdx.has(primaryCid)) return Promise.resolve({ ok: false });
      return serial(async () => {
        const store = await load(chatKey);
        const role = store.roles[roleName] || createRole();
        if (expectedRev !== undefined && role.rev !== expectedRev) return { ok:false };
        const changedCid = primaryCid !== undefined && role.castingPrimaryCid !== (primaryCid || '');
        role.identityMode = primaryCid && identityMode === 'cos_oc' ? 'cos_oc' : 'oc';
        role.boundCanonCid = '';
        delete role.previousFace;
        if (role.castingPrimaryCid && role.castingPrimaryCid !== primaryCid) {
          role.seenFaces = unique([role.castingPrimaryCid,...(role.seenFaces || [])]).slice(0,RECENT_LIMIT);
          role.rerollNonce++;
        }
        if (primaryCid !== undefined) role.castingPrimaryCid = primaryCid || '';
        role.eyeCorrection = eyeCorrection || 0;
        if (faceWeight !== undefined) role.faceWeight = CastingMatch.clampWeight(faceWeight, 0);
        if (Array.isArray(cancelledUc)) role.cancelledUc = strList(cancelledUc);
        else if (changedCid) role.cancelledUc = [];
        role.needsReselect = false;
        role.rev++;
        if (typeof keepSkinTraits === 'boolean') role.keepSkinTraits = keepSkinTraits;
        role.castStatus = role.castingPrimaryCid ? 'bound' : 'native_bo';
        role.castReason = role.castingPrimaryCid ? '' : 'manual_native';
        role.skinSource = 'manual';
        if (role.castingPrimaryCid) rememberCast(role.castingPrimaryCid);
        store.roles[roleName] = role;
        await save(store);
        if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '绑定试镜皮套', false);
        return { ok: true, store: createChatStore(chatKey, store) };
      });
    }

    function resolveBoundCanonHits(chatKey = currentKey(), scanText = '', dnaRecords = null) {
      return serial(async () => {
        const store = await load(chatKey);
        const text = String(scanText || '');
        const mentionedNames = mentionedDnaNames(text, dnaRecords, dnaNameIndex(dnaRecords));
        const out = [];
        for (const [name, role] of Object.entries(store.roles || {})) {
          if (role.castStatus !== 'canon' || !role.boundCanonCid) continue;
          const idx = idToIdx.get(role.boundCanonCid);
          if (idx === undefined || !records[idx]) continue;
          const rec = records[idx];
          const dna = dnaRecords?.[name];
          const mentioned = !text || (dna ? mentionedNames.has(name) : text.includes(name));
          if (!mentioned) continue;
          out.push({
            idx,
            name: rec[0],
            cid: role.boundCanonCid,
            wtag: workAt(idx),
            matchedKeys: [name],
            roleName: name,
            viaWardrobeCanon: true,
          });
        }
        return out;
      });
    }

    function onChatChanged(chatKey = currentKey()) {
      return loadChatStore(chatKey);
    }

    return {
      chatSummary() {
        const key = currentKey(), roles = cache.get(key)?.roles || {};
        const names = lastPresent?.chatKey === key ? lastPresent.names : null;
        return { present:names?.length, records:Object.keys(roles).length,
          exceptions:names?.filter(n => roles[n] && roles[n].outfitOverride !== 'follow').length };
      },
      getConfig, updateConfig, createRole, createChatStore, loadChatStore, saveChatStore, onChatChanged, closeDb, getRecentCastLru,
      captureCandidateMap, captureCandidateRules, captureCandidateSnapshot, setRoleCanonicalCid, bindRoleSkin, resolveBoundCanonHits, eyeMaskOf, hairLengthOf, resolveRoleHairLength, getRoleTraitHints,
      readDnaLibrary, dnaForm, dnaHasFanworkIp, auditionHints, matchesTraits, skinMismatch, recentText,
      buildCastingExclusionSets, evictCollidingOcSkinsWhenCanonArrives, filterGreenlightHits,
      sampleCastingCandidates, queryCastingCatalog, listWorkCategories, searchWorksForCasting, updateCastingFilter,
      readChatu8DnaRecords, computeCoarseGarmentHash,
      buildFacePlan, readSkins, faceFor, actorCid, currentCard, hairMaskOf, dnaNameIndex, outfitChoice, recommendFaces, validName,
      getCurrentHits:() => hitHistory.get(currentKey())?.hits || [],
      detectPresentAndNewRoles, buildWardrobeRelayPayloadAsync, parseAndApplyWardrobeSave,
    };
  })();
