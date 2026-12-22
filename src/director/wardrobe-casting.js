  // ==================== 按聊天隔离的剧组选角与衣柜 (director/wardrobe-casting.js) ====================
  const WardrobeCasting = (() => {
    const DB_NAME = 'ST_Fanwork_Wardrobe_DB';
    const CHAT_LIMIT = 60;
    const RECENT_LIMIT = 36;
    const WILD_NAME_LIMIT = 128;
    const cache = new Map();
    const hitHistory = new Map();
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

    const optionKeys = ['wardrobeAutoAudition', 'wardrobeLockBaseWhenNoDna', 'wardrobeProtectCanonOutfit', 'wardrobeStrictHairEye', 'wardrobeMinPosts'];
    function getConfig() {
      return Object.fromEntries(optionKeys.map(k => [k, cfg[k]]));
    }

    function updateConfig(patch = {}) {
      const next = getConfig();
      for (const k of optionKeys) {
        if (!own(patch, k)) continue;
        if (k === 'wardrobeMinPosts' ? ![0, 50, 100, 300].includes(patch[k]) : typeof patch[k] !== 'boolean') {
          throw new Error('无效的衣柜设置 ' + k);
        }
        next[k] = patch[k];
      }
      Object.assign(cfg, next);
      saveCfgDebounced();
      if (!isDestroyed) scheduleSync(80, '衣柜造型同步', false);
      return next;
    }

    function createRole(patch = {}) {
      return {
        identityMode: 'auto', castStatus: 'pending', boundCanonCid: '', castingPrimaryCid: '', castingSecondaryCid: '',
        rerollNonce: 0, keepSkinTraits: false, outfitOverride: 'follow', hardLockOutfit: false,
        basePrompt: '', eroticPrompt: '', eroticBaseHash: '', eroticDirty: false, swimsuitPrompt: '', swimsuitDirty: false,
        lastSeenFloor: 0, genderHint: '', hairHint: '', eyeHint: '', ...patch,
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
        chatKey, updatedAt: raw.updatedAt || Date.now(), manualAuditionArmed: raw.manualAuditionArmed === true,
        activeCandidateMap: { ...raw.activeCandidateMap }, activeCandidateRules: { ...raw.activeCandidateRules },
        mutedGreenlightNames: { ...raw.mutedGreenlightNames }, roles,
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

    async function load(chatKey) {
      await ensureReady();
      let store = cache.get(chatKey);
      if (!store && chatLru.includes(chatKey)) {
        const row = await readRow('chats', chatKey) || {};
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
      store.updatedAt = Date.now();
      const key = store.chatKey;
      cache.set(key, store);
      chatLru = [key, ...chatLru.filter(k => k !== key)];
      const evicted = chatLru.splice(CHAT_LIMIT);
      for (const old of evicted) { cache.delete(old); hitHistory.delete(old); }
      await persist(store, evicted);
    }

    function loadChatStore(chatKey = currentKey(), { refresh = false } = {}) {
      return serial(async () => {
        if (refresh) {
          await ensureReady();
          const row = await readRow('chats', chatKey);
          // 跨窗口保存过的版本可以替换旧快照。存储不可用时不要丢弃内存里的衣柜。
          if (row?.chatKey === chatKey && row.updatedAt >= (cache.get(chatKey)?.updatedAt || 0)) {
            cache.set(chatKey, createChatStore(chatKey, row));
          }
        }
        return load(chatKey);
      });
    }

    function saveChatStore(store) {
      const snapshot = createChatStore(store.chatKey, store);
      return serial(async () => {
        await load(snapshot.chatKey);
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
      HAIR_MASK, EYE_MASK, genderMaskOf, eyeMaskOf, hairLengthOf, resolveRoleHairLength, dnaHasFanworkIp, dnaTraits, getRoleTraitHints,
      dnaForm, dnaNameIndex, readDnaLibrary, readChatu8DnaRecords, mentionedDnaNames, computeCoarseGarmentHash, auditionHints,
    } = createChatu8DnaReader({ own, safeKey, unique, fnv1a32 });
    const HAIR_KEYS = ['black', 'brown', 'blonde', 'white', 'blue', 'pink', 'red', 'purple', 'green', 'orange', 'multicolored'];
    const EYE_KEYS = ['blue', 'brown', 'red', 'green', 'purple', 'gold', 'black', 'pink', 'grey', 'orange', 'heterochromia'];
    const workAt = i => recordWorkTag[i] || records[i]?.[7] || '';
    const postsAt = i => (recordPosts && i < recordPosts.length) ? recordPosts[i] : 0;
    function traitAt(i) {
      const rec = records[i];
      if (!rec) return 0;
      return (recordTraits && i < recordTraits.length && recordTraits[i]) ? recordTraits[i] : (typeof rec[9] === 'number' ? rec[9] : 0);
    }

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

    function isMuted(store, hit) {
      const name = hitName(hit, store);
      const role = store.roles?.[name];
      if (isPinned(hit)) return false;
      // 同人本尊在当前聊天手动指定了准确形态/标签时，仅本聊天静默抓错的同名异形态。
      if (role?.castStatus === 'canon' && role.boundCanonCid) {
        return Boolean(hit.cid && hit.cid !== role.boundCanonCid);
      }
      if (role?.identityMode === 'fanwork' || role?.castStatus === 'canon') return false;
      return role?.identityMode === 'oc' || store.mutedGreenlightNames?.[name] === true;
    }

    function rememberHits(key, info) {
      hitHistory.delete(key);
      hitHistory.set(key, info);
      if (hitHistory.size > CHAT_LIMIT) hitHistory.delete(hitHistory.keys().next().value);
    }

    function classifyHits(store, rawHits, dna) {
      const hits = [], mutedHits = [];
      const dnaNames = dnaNameIndex(dna);
      const info = hitHistory.get(store.chatKey) || { wild: new Set() };
      let changed = false;
      for (const hit of rawHits) {
        const name = hitName(hit, store, dnaNames);
        const role = store.roles[name];
        const protectedHit = isPinned(hit) || role?.identityMode === 'fanwork' || role?.castStatus === 'canon' ||
          (dnaHasFanworkIp(dna?.[name]) && role?.identityMode !== 'oc');
        if (safeKey(name) && !protectedHit) {
          info.wild.delete(name);
          info.wild.add(name);
          if (info.wild.size > WILD_NAME_LIMIT) info.wild.delete(info.wild.values().next().value);
          const hints = getRoleTraitHints(role, dna?.[name]);
          const a = hints.genderMask | hints.hairMask | hints.eyeMask;
          const b = traitAt(idToIdx.get(hit.cid) ?? hit.idx);
          const conflict = ((a & 3) && (b & 3) && !(a & b & 3)) ||
            ((a & HAIR_MASK) && (b & HAIR_MASK) && !(a & b & HAIR_MASK)) ||
            ((a & EYE_MASK) && (b & EYE_MASK) && !(a & b & EYE_MASK));
          if ((conflict || role?.identityMode === 'oc') && store.mutedGreenlightNames[name] !== true) {
            store.mutedGreenlightNames[name] = true;
            changed = true;
          }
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

    function filterGreenlightHits(chatKey, rawHits, dna = readChatu8DnaRecords()) {
      return serial(async () => {
        const store = await load(chatKey);
        const { hits, mutedHits, changed } = classifyHits(store, rawHits, dna);
        if (changed) await save(store);
        return { hits, mutedHits };
      });
    }

    function buildCastingExclusionSets(store, currentGreenlightHits = []) {
      const usedCids = new Set(), activeCanonWorkTags = new Set();
      for (const role of Object.values(store.roles || {})) {
        for (const cid of [role.boundCanonCid, role.castingPrimaryCid, role.castingSecondaryCid]) {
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

    // 变体本身的身份标签可能指定服装（例如 _(swimsuit_ruler)）。仅自动选角排除，目录和绿灯仍保留官皮。
    function costumeVariant(name, tag) {
      const qualifier = /[（(]([^）)]+)[）)]/.exec(name);
      if (qualifier && RE_SKIN_PAREN_GLOBAL.test(qualifier[1])) return true;
      return /(?:^|[_ (])(?:swimsuit|bikini|kimono|yukata|leotard|cardigan|armou?r|dress|uniform|costume|outfit|attire|lingerie|pajamas|cheongsam)(?=$|[_ )])/i.test(tag);
    }

    function matchesTraits(trait, { genderMask, hairMask, eyeMask, strict = cfg.wardrobeStrictHairEye !== false }) {
      const wantG = genderMask & 3;
      const wantH = hairMask & HAIR_MASK;
      const wantE = eyeMask & EYE_MASK;
      if (wantG && (trait & 3) !== wantG && !(wantG === 3 && (trait & 3) !== 0)) return false;
      if (wantH) {
        const actualH = trait & HAIR_MASK;
        if (strict ? actualH !== wantH : (actualH & wantH) === 0) return false;
      }
      if (wantE) {
        const actualE = trait & EYE_MASK;
        if (strict ? actualE !== wantE : false) return false;
      }
      return true;
    }

    function skinMismatch(role, hints) {
      return role.castStatus === 'bound' && [role.castingPrimaryCid, role.castingSecondaryCid].some(cid =>
        cid && idToIdx.has(cid) && !matchesTraits(traitAt(idToIdx.get(cid)), hints));
    }

    // 性别、发色、瞳色按严格模式硬过滤，再按头发长度（尽量匹配）、瞳色与近期使用情况优先排序。热度降级也不能降低外貌要求。
    function pickIndices(store, options = {}, limit = clampInt(options.limit, 8, 12, 10)) {
      const { seedKey = '', rerollNonce = 0, eyeMask = 0, hairLength = '',
        greenlightHits = recentHits(store.chatKey), minPosts = cfg.wardrobeMinPosts } = options;
      const { usedCids, activeCanonWorkTags } = buildCastingExclusionSets(store, greenlightHits);
      const avoid = new Set([...recentCastLru, ...(options.previousCids || [])]);
      const seed = fnv1a32(store.chatKey + '::' + seedKey + '::' + rerollNonce);
      function draw(threshold) {
        let state = seed;
        const random = () => {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
          return state / 4294967296;
        };
        const pools = Array.from({ length: 8 }, () => ({ seen: 0, picks: [] }));
        for (let i = 0; i < records.length; i++) {
          if (threshold && postsAt(i) < threshold) continue;
          const trait = traitAt(i);
          if (!matchesTraits(trait, options)) continue;
          const cid = recordIds[i];
          if (!cid || usedCids.has(cid) || options.excluded?.has(cid) || activeCanonWorkTags.has(workAt(i)) || idToIdx.get(cid) !== i) continue;
          if (costumeVariant(records[i][0], records[i][6] || cid)) continue;
          const e = !eyeMask || (trait & eyeMask & EYE_MASK);
          const hotText = records[i][3] || contentCache.get(i) || '';
          const lenMatch = !hairLength || !hotText || hairLengthOf(hotText) === hairLength;
          const rank = (e ? 4 : 0) + (lenMatch ? 2 : 0) + (avoid.has(cid) ? 0 : 1);
          const pool = pools[rank];
          pool.seen++;
          if (pool.picks.length < limit) pool.picks.push(i);
          else {
            const j = Math.floor(random() * pool.seen);
            if (j < limit) pool.picks[j] = i;
          }
        }
        const picks = [];
        for (let rank = pools.length - 1; rank >= 0 && picks.length < limit; rank--) {
          const part = pools[rank].picks;
          for (let k = part.length - 1; k > 0; k--) {
            const j = Math.floor(random() * (k + 1));
            [part[k], part[j]] = [part[j], part[k]];
          }
          picks.push(...part.slice(0, limit - picks.length));
        }
        return { eligible: pools[7].seen + pools[5].seen, picks };
      }
      const threshold = recordPosts?.length && minPosts > 0 ? minPosts : 0;
      const pool = draw(threshold);
      return threshold && pool.eligible < 8 ? draw(0).picks : pool.picks;
    }

    const FACE_TAGS = new Set([
      'very short hair', 'short hair', 'medium hair', 'long hair', 'very long hair', 'absurdly long hair',
      'straight hair', 'wavy hair', 'curly hair', 'messy hair', 'spiky hair', 'fluffy hair', 'braided hair', 'bob cut',
      'hime cut', 'pixie cut', 'buzz cut', 'bald', 'ahoge', 'sidelocks', 'ponytail', 'high ponytail', 'low ponytail',
      'side ponytail', 'twintails', 'low twintails', 'twin braids', 'braid', 'single braid', 'side braid', 'hair bun',
      'double bun', 'bangs', 'blunt bangs', 'parted bangs', 'curtain bangs', 'swept bangs', 'asymmetrical bangs',
      'hair over one eye', 'hair over eyes', 'forehead', 'widow\'s peak', 'streaked hair', 'two tone hair', 'gradient hair',
      'heterochromia', 'sharp eyes', 'narrow eyes', 'wide eyes', 'tareme', 'tsurime', 'jitome', 'half closed eyes',
      'slit pupils', 'vertical pupils', 'horizontal pupils', 'star pupils', 'heart shaped pupils', 'no pupils',
      'long eyelashes', 'thick eyebrows', 'thin eyebrows', 'round face', 'oval face', 'freckles', 'mole', 'mole under eye',
      'mole under left eye', 'mole under right eye', 'mole under mouth', 'fang', 'fangs', 'sharp teeth', 'skin fang',
      'pale skin', 'fair skin', 'light skin', 'dark skin', 'dark skinned female', 'dark skinned male', 'tan', 'tan skin',
      'petite', 'slim', 'slender', 'curvy', 'plump', 'tall', 'short', 'muscular', 'athletic', 'toned', 'mature',
      'adult', 'mature female', 'mature male', 'elderly', 'old man', 'old woman', 'broad shoulders', 'flat chest',
      'small breasts', 'medium breasts', 'large breasts', 'huge breasts',
    ]);
    const COLOR_TAG = /^(?:(?:dark|light|pale|bright|deep|silver|platinum|pastel|very light) )?(?:black|brown|chestnut|auburn|blond|blonde|yellow|gold|golden|white|silver|grey|gray|blue|aqua|cyan|teal|pink|magenta|red|crimson|scarlet|purple|violet|lavender|green|emerald|orange|ginger|amber|multicolored|rainbow|split color|two tone)(?: (?:short|long|straight|wavy|curly|braided))? (?:hair|eyes)$/;
    const EXTRA_TAG = /^(?:(?:animal|cat|fox|wolf|dog|horse|rabbit|bunny|bear|lion|tiger|elf|pointy|dragon|demon|devil|angel|bat|bird|feathered|fairy|butterfly|sheep|goat|cow|black|white) )?(?:ears|horns?|wings|tails?|halo)$/;

    function identityTags(i, text) {
      const rec = records[i];
      if (!text && i !== undefined) text = contentCache.get(i);
      const ctag = rec?.[6] || extractCtag(text) || extractDanbooruCharTag(rec?.[0], rec?.[1], text);
      const wtag = workAt(i);
      const safe = s => String(s || '').replace(/[\r\n|<>]/g, '').trim();
      return { ctag: safe(ctag), wtag: safe(wtag) };
    }

    function describeSkin(i, text, keepSkinTraits = false) {
      const { ctag, wtag } = identityTags(i, text);
      const normalized = String(text || '').toLowerCase().replace(/_/g, ' ');
      const stripPos = ['alternate costume'], stripUc = [];
      if (!keepSkinTraits) {
        if (/\bhalo\b/.test(normalized)) { stripPos.push('no halo'); stripUc.push('halo'); }
        if (/\b(?:headwear|hat|cap|beret|helmet|crown|headdress|veil|tiara|bonnet|hair ornament|headband)\b/.test(normalized)) {
          stripPos.push('no headwear'); stripUc.push('headwear');
        }
        if (/\b(?:eyewear|glasses|sunglasses|goggles|monocle|eyepatch)\b/.test(normalized)) {
          stripPos.push('no eyewear'); stripUc.push('eyewear');
        }
        if (/\bwings\b/.test(normalized)) { stripPos.push('no wings'); stripUc.push('wings'); }
        if (/\b(?:animal|cat|fox|dog|wolf|rabbit|bunny|horse|bear|lion|tiger|cow|sheep|goat) ears\b/.test(normalized)) {
          stripPos.push('human ears'); stripUc.push('animal ears');
        }
        if (/\bhorns?\b/.test(normalized)) stripUc.push('horns');
        if (/\btails?\b/.test(normalized)) stripUc.push('tail');
        if (/\bmaid\b/.test(normalized)) stripUc.push('maid', 'maid headdress');
      }
      // 只接受整个标签，不截取衣服、动作或自由描述中的局部匹配。
      const face = [], extras = [];
      for (const part of normalized.split(/[,，。;；\n]/)) {
        const tag = part.replace(/^.*?(?:tag是|tag为|[：:])\s*/i, '').trim().replace(/\s+/g, ' ');
        if (FACE_TAGS.has(tag) || COLOR_TAG.test(tag)) face.push(tag);
        else if (keepSkinTraits && EXTRA_TAG.test(tag)) extras.push(tag);
      }
      const trait = traitAt(i) || extractCharTraits(text);
      const gender = (trait & 3) === 1 ? '女' : (trait & 3) === 2 ? '男' : '未知';
      const description = unique([gender, ...extras, ...face]).slice(0, keepSkinTraits ? 8 : 6).join(', ');
      return { idx: i, cid: recordIds[i], ctag, wtag, trait, posts: postsAt(i), gender, stripPos, stripUc, description };
    }

    function formatCandidateLine(code, skin) {
      return '#' + code + ' | 0.8::' + skin.ctag + ', ' + skin.wtag + '::, ' + skin.stripPos.join(', ') +
        ' | uc:' + (skin.stripUc.join(', ') || '-') + ' | ' + skin.description;
    }

    async function sample(store, options, limit) {
      const version = indexVersion;
      const targetLimit = limit !== undefined ? limit : clampInt(options.limit, 8, 12, 10);
      const wantLen = options.hairLength || '';
      // 有头发长度偏好且处于冷热分片库时，小幅过采样（最多 24 条）拉取正文后把同发长候选稳定排在最前面，既尽量匹配又不丢候选。
      const fetchLimit = wantLen ? Math.min(24, Math.max(targetLimit * 3, 18)) : limit;
      const pickedIndices = pickIndices(store, options, fetchLimit);
      if (!pickedIndices.length) return [];
      const content = await fetchCharContentsByIndices(pickedIndices);
      if (isDestroyed || indexVersion !== version) return [];
      const raw = [];
      for (const i of pickedIndices) {
        const text = content.get(i);
        const skin = describeSkin(i, text, options.keepSkinTraits);
        if (!skin.ctag || !skin.wtag || costumeVariant('', skin.ctag)) continue;
        // 旧热索引可能与最新正文不一致，明确冲突时丢弃，不额外拉取整库。
        const actual = extractCharTraits(text);
        const verified = (actual & 3 || skin.trait & 3) | (actual & HAIR_MASK || skin.trait & HAIR_MASK) | (actual & EYE_MASK || skin.trait & EYE_MASK);
        if (!matchesTraits(verified, options)) continue;
        const len = hairLengthOf(text);
        const lenScore = wantLen ? (len === wantLen ? 2 : (!len ? 1 : 0)) : 0;
        raw.push({ skin: { ...skin, hairLength: len }, lenScore });
      }
      if (wantLen && raw.length > 1) {
        raw.sort((a, b) => b.lenScore - a.lenScore);
      }
      return raw.slice(0, targetLimit).map(({ skin }, idx) => {
        const code = 'C' + String(idx + 1).padStart(2, '0');
        return { ...skin, code, line: formatCandidateLine(code, skin) };
      });
    }

    function sampleCastingCandidates(options = {}) {
      return serial(async () => {
        await ensureReady();
        return sample(options.chatStore || await load(options.chatKey ?? currentKey()), options);
      });
    }

    function queryCastingCatalog({ chatKey = currentKey(), query = '', gender, hairMask, eyeMask,
      minPosts = 0, workTag, page = 1, pageSize = 30 } = {}) {
      return serial(async () => {
        const store = await load(chatKey);
        const bound = new Map(), canon = new Set(cfg.pinnedIds);
        for (const [name, role] of Object.entries(store.roles)) {
          if (role.castStatus === 'canon') canon.add(role.boundCanonCid);
          for (const cid of [role.castingPrimaryCid, role.castingSecondaryCid]) if (cid) bound.set(cid, name);
        }
        for (const hit of recentHits(chatKey)) if (!isMuted(store, hit)) canon.add(hit.cid);
        const hints = { genderMask: genderMaskOf(gender), hairMask, strict: false };
        const q = String(query).trim().toLowerCase();
        const size = clampInt(pageSize, 1, 200, 30), offset = (clampInt(page, 1, Number.MAX_SAFE_INTEGER, 1) - 1) * size;
        const items = [];
        let total = 0;
        for (let i = 0; i < records.length; i++) {
          const rec = records[i], wtag = workAt(i), trait = traitAt(i), posts = postsAt(i);
          if ((workTag && workTag !== wtag) || posts < minPosts || !matchesTraits(trait, hints) ||
              (eyeMask && !(trait & eyeMask & EYE_MASK))) continue;
          const cid = recordIds[i];
          if (q && !String(rec[0]).toLowerCase().includes(q) && !cid.toLowerCase().includes(q) &&
              !String(rec[6] || '').toLowerCase().includes(q) && !wtag.toLowerCase().includes(q) &&
              !rec[1]?.some(k => String(k).toLowerCase().includes(q))) continue;
          if (total++ < offset || items.length >= size) continue;
          items.push({ idx: i, cid, name: rec[0], ...identityTags(i, rec[3]), trait, posts,
            canonInUse: canon.has(cid), alreadyBoundBy: bound.get(cid) || '' });
        }
        return { total, items };
      });
    }


    function evict(store, canonCid, hits, dna = store.chatKey === currentKey() ? readChatu8DnaRecords() : null) {
      if (!canonCid) return [];
      const canonIdx = idToIdx.get(canonCid);
      const trait = traitAt(canonIdx);
      const reserved = [...hits, { cid: canonCid, wtag: workAt(canonIdx), pinned: true }];
      const evicted = [];
      for (const [name, role] of Object.entries(store.roles)) {
        if (role.castStatus === 'canon') continue;
        if (role.castingPrimaryCid !== canonCid && role.castingSecondaryCid !== canonCid) continue;
        if (role.castingSecondaryCid === canonCid) role.castingSecondaryCid = '';
        if (!role.castingPrimaryCid || role.castingPrimaryCid === canonCid) {
          role.castingPrimaryCid = '';
          const hints = getRoleTraitHints(role, dna?.[name]);
          const [next] = pickIndices(store, {
            greenlightHits: reserved, seedKey: name, rerollNonce: ++role.rerollNonce,
            genderMask: hints.genderMask || (trait & 3),
            hairMask: hints.hairMask || (trait & HAIR_MASK),
            eyeMask: hints.eyeMask || (trait & EYE_MASK),
            hairLength: resolveRoleHairLength(role, dna?.[name], ''),
          }, 1);
          role.castingPrimaryCid = recordIds[next] || '';
          role.skinSource = 'auto';
          role.castStatus = role.castingPrimaryCid ? 'bound' : 'pending';
          if (role.castingPrimaryCid) rememberCast(role.castingPrimaryCid);
        }
        evicted.push(name);
      }
      return evicted;
    }

    function evictCollidingOcSkinsWhenCanonArrives(chatKey, canonCid) {
      return serial(async () => {
        const store = await load(chatKey);
        const evicted = evict(store, canonCid, recentHits(chatKey));
        if (evicted.length) await save(store);
        return evicted;
      });
    }

    function recentText(scanText, floors) {
      const last = Array.isArray(floors) ? floors.slice(-2) : [];
      const lines = last.map(f => typeof f === 'string' ? f : f?.text ?? f?.mes ?? f?.message);
      const raw = lines.some(s => typeof s === 'string') ? lines.join('\n') : String(scanText || '');
      return cleanTavernText(raw.replace(/<wardrobe_save>[\s\S]*?<\/wardrobe_save>/gi, ' '));
    }

    function detectPresentAndNewRoles(store, scanText, recentFloors, greenlightHits = [], dnaRecords = null) {
      const text = recentText(scanText, recentFloors);
      const roles = store.roles || {};
      const names = dnaNameIndex(dnaRecords);
      const mentioned = mentionedDnaNames(text, dnaRecords, names);
      const present = new Set(), pending = new Set(), confirmed = new Set();
      for (const [name, rec] of Object.entries(dnaRecords || {})) {
        if (dnaHasFanworkIp(rec) && roles[name]?.identityMode !== 'oc') confirmed.add(name);
      }
      for (const hit of greenlightHits) {
        const name = hitName(hit, store, names);
        if (isPinned(hit) || roles[name]?.identityMode === 'fanwork' || roles[name]?.castStatus === 'canon') confirmed.add(name);
        else if (store.manualAuditionArmed && !confirmed.has(name) && !own(roles, name) && text.includes(name) && safeKey(name)) {
          present.add(name);
          pending.add(name);
        }
      }
      for (const name of Object.keys(roles)) {
        if (mentioned.has(name) || (!names.has(name) && text.includes(name))) present.add(name);
      }
      const discover = name => {
        if (!safeKey(name) || dnaForm(dnaRecords?.[name]?.['姓名']).status === '永久封印') return;
        if (cfg.wardrobeAutoAudition === false && !own(roles, name) && !confirmed.has(name) && !own(dnaRecords, name)) return;
        present.add(name);
        if (!own(roles, name) && !confirmed.has(name) && cfg.wardrobeAutoAudition !== false) pending.add(name);
      };
      for (const name of mentioned) discover(name);
      // 不猜测叙述中的连续汉字，只接受带括号边界和说话符号的对话头。
      const headers = /\{([^{}\r\n]{2,16})\}\s*(?:[（(][^()（）\r\n]{0,80}[）)]\s*)?「|【([^【】\r\n]{2,16})】\s*[：:]/gu;
      for (const match of text.matchAll(headers)) {
        const name = (match[1] || match[2]).trim();
        if (!/^[\p{L}][\p{L}\p{N}·・-]{1,7}$/u.test(name)) continue;
        if (/^(?:系统|状态|任务|提示|旁白|场景|时间|地点|天气|日期|环境|剧情|设定|属性|事件|通知|对话|选项|作者|好感|物品|背包|总结|记忆|角色名|玩家|用户|助手|世界书|角色信息|主线|支线|警告|system|user|assistant|AI)/i.test(name)) continue;
        discover(names.get(name) ?? name);
      }
      for (const [name, role] of Object.entries(roles)) {
        if (role.identityMode === 'fanwork' || confirmed.has(name)) continue;
        if (role.castStatus === 'pending' || (role.skinSource === 'auto' && present.has(name) &&
            skinMismatch(role, getRoleTraitHints(role, dnaRecords?.[name])))) pending.add(name);
      }
      return { presentNames: [...present], pendingNames: [...pending], manualAuditionArmed: store.manualAuditionArmed === true };
    }

    function describeTrait(trait) {
      const label = (trait & 3) === 1 ? '女' : (trait & 3) === 2 ? '男' : '';
      const hair = HAIR_BITS.flatMap(([bit], i) => trait & bit ? [HAIR_KEYS[i] + ' hair'] : []);
      const eyes = EYE_BITS.flatMap(([bit], i) => trait & bit ? [i === 10 ? EYE_KEYS[i] : EYE_KEYS[i] + ' eyes'] : []);
      return [label, ...hair, ...eyes].filter(Boolean).join(', ');
    }

    async function auditionGroups(store, pending, dna, text, hits, lines) {
      const groups = new Map(), candidates = {}, rules = {}, excluded = new Set();
      for (const name of pending) {
        const role = store.roles[name];
        const hints = auditionHints(name, role, dna?.[name], text);
        const hairLength = resolveRoleHairLength(role, dna?.[name], text);
        const keepSkinTraits = Boolean(role?.keepSkinTraits);
        const key = [hints.genderMask, hints.hairMask, hints.eyeMask, hairLength, keepSkinTraits].join('/');
        if (!groups.has(key)) groups.set(key, { hints: { ...hints, hairLength }, keepSkinTraits, names: [] });
        groups.get(key).names.push(name);
        rules[name] = '';
      }
      if (!pending.length) groups.set('manual', { names: [], hints: {} });
      // 只有相同条件共用一池。保持全轮最多 10 条正文及唯一 C 编号，先为限制较多的角色留位。
      const specificity = g => Number(!!g.hints.genderMask) + Number(!!g.hints.hairMask) + Number(!!g.hints.eyeMask);
      const ordered = [...groups.values()].sort((a, b) => specificity(b) - specificity(a));
      let remaining = 10;
      lines.push('【🎬新角色纯骨相试镜池】每位未登记原创仅从自己的候选中选 1 位，回传 @cast|角色名|C编号，不合适填 none。');
      for (const [i, group] of ordered.entries()) {
        const { names, hints, keepSkinTraits } = group;
        const label = names.join('、') || '手动试镜';
        const limit = Math.ceil(remaining / (ordered.length - i));
        const samples = limit ? await sample(store, {
          ...hints, keepSkinTraits, greenlightHits: hits, excluded, seedKey: names.join('|') || 'manual',
          rerollNonce: names.map(n => store.roles[n]?.rerollNonce || 0).join(',') || 0,
        }, limit) : [];
        const codes = [];
        lines.push('仅供「' + label + '」' + (samples.length ? '选择' : '暂无符合条件的候选，保留原貌，勿借用其他组编号'));
        for (const s of samples) {
          const code = 'C' + String(11 - remaining--).padStart(2, '0');
          candidates[code] = s.cid;
          excluded.add(s.cid);
          codes.push(code);
          lines.push(formatCandidateLine(code, s));
        }
        for (const name of names) rules[name] = codes.join(' ');
      }
      return { candidates, rules };
    }

    function outfitDirective(role, isCanon, dna, mode, gender, trait) {
      const override = role.outfitOverride || 'follow';
      const genderBit = genderMaskOf(role.genderHint) || (dnaTraits(dna) & 3) || (trait & 3);
      const applies = gender === '男女全员' || genderBit === (gender === '仅男角' ? 2 : 1);
      const protect = override === 'original' || (override === 'follow' && isCanon && cfg.wardrobeProtectCanonOutfit);
      const globalSlot = mode === '泳装' ? 'swimsuit' : mode === '色气暴改' ? 'erotic' : 'base';
      const slot = protect ? 'base' : override !== 'follow' ? override : applies ? globalSlot : 'base';
      const prompt = role[slot + 'Prompt'];
      const flags = [protect ? '🛡️锁原装' : '', role.hardLockOutfit ? '🔒焊死定妆' : ''].filter(Boolean);
      if (prompt && (role.hardLockOutfit || !role[slot + 'Dirty'])) {
        flags.push('[👗衣柜已锁定(' + slot + ')] ' + prompt);
      } else if (slot !== 'base' || (!isCanon && !dna && cfg.wardrobeLockBaseWhenNoDna)) {
        const label = slot === 'erotic' ? '🔥待定妆暴改' : slot === 'swimsuit' ? '👙待定妆泳装' : '📌待锁首套原装';
        flags.push('[' + label + '] @need_wardrobe_save=' + slot);
      }
      return flags.join(' ');
    }

    function skinDirective(role, contents) {
      const skins = unique([role.castingPrimaryCid, role.castingSecondaryCid]).map(cid => idToIdx.get(cid))
        .filter(i => i !== undefined).map(i => describeSkin(i, contents.get(i), role.keepSkinTraits)).filter(s => s.ctag);
      if (!skins.length) return '';
      const weight = skins.length > 1 ? '0.45::' : '0.8::';
      const positive = skins.map(s => weight + s.ctag + ', ' + s.wtag + '::');
      const strip = unique(skins.flatMap(s => s.stripPos)), uc = unique(skins.flatMap(s => s.stripUc));
      return '[🎭皮套已锁定] ' + [...positive, ...strip].join(', ') +
        (role.keepSkinTraits ? '（保留皮套特征）' : '') + (uc.length ? ' | uc:' + uc.join(', ') : '');
    }

    function buildWardrobeRelayPayloadAsync({ chatKey = currentKey(), scanText = '', recentFloors = [], greenlightHits = [],
      globalWardrobeMode = '原装', globalWardrobeGender = '仅女角', dnaRecords = readChatu8DnaRecords() } = {}) {
      return serial(async () => {
        const store = await load(chatKey);
        const version = indexVersion;
        const { hits, mutedHits, changed } = classifyHits(store, greenlightHits, dnaRecords);
        let dirty = changed;
        const hitByName = new Map();
        for (const hit of hits) {
          if (!hitByName.has(hit.roleName)) hitByName.set(hit.roleName, hit);
          if (evict(store, hit.cid, greenlightHits, dnaRecords).length) dirty = true;
        }
        const { pendingNames, presentNames, manualAuditionArmed } =
          detectPresentAndNewRoles(store, scanText, recentFloors, hits, dnaRecords);
        const present = unique([...presentNames, ...pendingNames]);
        const floor = recentFloors?.at(-1);
        const floorId = Number(floor?.id ?? floor?.message_id ?? floor);
        const skinIndices = new Set();
        for (const name of present) {
          const role = store.roles[name];
          if (!role) continue;
          if (Number.isInteger(floorId) && floorId >= 0 && floorId !== role.lastSeenFloor && presentNames.includes(name)) {
            role.lastSeenFloor = floorId;
            dirty = true;
          }
          if (role.eroticPrompt && !role.hardLockOutfit && !role.eroticDirty) {
            const hash = computeCoarseGarmentHash(dnaRecords?.[name]);
            if (hash && hash !== role.eroticBaseHash) { role.eroticDirty = true; dirty = true; }
          }
          if (role.castStatus === 'bound') {
            for (const cid of [role.castingPrimaryCid, role.castingSecondaryCid]) {
              if (cid && idToIdx.has(cid)) skinIndices.add(idToIdx.get(cid));
            }
          } else if (role.castStatus === 'canon' && role.boundCanonCid && idToIdx.has(role.boundCanonCid)) {
            skinIndices.add(idToIdx.get(role.boundCanonCid));
          }
        }
        const contents = skinIndices.size ? await fetchCharContentsByIndices([...skinIndices]) : new Map();
        const lines = [];
        for (const name of present) {
          const role = store.roles[name] || createRole();
          const hit = hitByName.get(name);
          const dna = dnaRecords?.[name];
          const canon = role.castStatus === 'canon' || role.identityMode === 'fanwork' ||
            (role.identityMode !== 'oc' && dnaHasFanworkIp(dna)) || (hit && isPinned(hit));
          const cid = (canon && role.boundCanonCid) || hit?.cid;
          const idx = idToIdx.get(cid) ?? hit?.idx;
          const parts = [];
          if (canon && cid) {
            const tags = identityTags(idx, contents.get(idx) ?? records[idx]?.[3]);
            parts.push('[🌟真同人本尊] 1.0::' + (tags.ctag ? tags.ctag + ', ' + tags.wtag : cid) + '::（保留原生特征，禁套皮或剥离）');
          } else if (!canon && role.castStatus === 'bound' && !pendingNames.includes(name)) {
            const mismatch = role.skinSource !== 'manual' && skinMismatch(role, getRoleTraitHints(role, dna));
            const skin = mismatch ? '旧皮套与当前档案不符，暂时保留原貌' : skinDirective(role, contents);
            if (skin) parts.push(skin);
          } else if (hit && pendingNames.includes(name)) {
            const tags = identityTags(idx, records[idx]?.[3]);
            parts.push('[🔍同名同人待验身] ' + [tags.ctag, tags.wtag, describeTrait(traitAt(idx))].filter(Boolean).join(', ') +
              '（本尊回传 @canon|' + name + '|' + cid + '，重名原创回传 @cast）');
          }
          const actor = role.castingPrimaryCid && idToIdx.get(role.castingPrimaryCid);
          const outfit = outfitDirective(role, canon, dna, globalWardrobeMode, globalWardrobeGender, traitAt(idx ?? actor));
          if (outfit) parts.push(outfit);
          if (pendingNames.includes(name) && !hit) parts.unshift('未登记新角色');
          if (parts.length) lines.push('- ' + name + '：' + parts.join('｜'));
        }

        const { candidates: newMap, rules } = pendingNames.length || manualAuditionArmed
          ? await auditionGroups(store, pendingNames, dnaRecords, recentText(scanText, recentFloors), greenlightHits, lines)
          : { candidates: {}, rules: {} };
        if (isDestroyed || indexVersion !== version) throw new Error('选角期间图鉴索引已更新');
        if (JSON.stringify(store.activeCandidateMap) !== JSON.stringify(newMap) ||
            JSON.stringify(store.activeCandidateRules) !== JSON.stringify(rules)) {
          store.activeCandidateMap = newMap;
          store.activeCandidateRules = rules;
          dirty = true;
        }
        if (dirty) await save(store);
        const entryText = lines.length ? '【剧组造型与衣柜锁定令（优先级高于末尾原始DNA）】\n' + lines.join('\n') : '';
        const mutedNames = unique(mutedHits.map(h => h.roleName));
        const sig = entryText ? fnv1a32(entryText + JSON.stringify(newMap)).toString(16) : '';
        return { entryText, sig, mutedNames, pendingNames, presentNames };
      });
    }

    function resolveCastCid(value, candidateMap) {
      const match = value.match(/^#?C(\d{1,2})$/i);
      if (match) return candidateMap['C' + match[1].padStart(2, '0')] || '';
      const pair = value.split(/[,，]/);
      if (pair.length !== 2) return '';
      const normalize = tag => String(tag || '').trim().toLowerCase().replace(/[ _]+/g, '_');
      const [ctag, wtag] = pair.map(normalize);
      if (!ctag || !wtag) return '';
      // 通常是模型照抄了某一行标签。先在当轮候选中反查，兼容只在冷正文里含有 ctag 的旧包。
      for (const cid of Object.values(candidateMap)) {
        const i = idToIdx.get(cid);
        if (i === undefined || normalize(workAt(i)) !== wtag) continue;
        if (normalize(identityTags(i, records[i][3]).ctag) === ctag) return cid;
      }
      for (let i = 0; i < records.length; i++) {
        if (normalize(workAt(i)) !== wtag) continue;
        if (normalize(identityTags(i, records[i][3]).ctag) === ctag) return recordIds[i];
      }
      return '';
    }

    function parseAndApplyWardrobeSave(rawText, chatKey = currentKey(), requestCandidates = null, requestRules = null) {
      const lines = [];
      const answer = String(rawText || '').replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
      for (const block of answer.matchAll(/<wardrobe_save>([\s\S]*?)<\/wardrobe_save>/gi)) {
        for (const raw of block[1].split(/\r?\n/)) {
          const match = raw.trim().match(/^@(canon|cast|save)\s*\|([^|]+)\|(.+)$/i);
          if (!match) continue;
          const name = match[2].trim();
          if (safeKey(name)) lines.push({ kind: match[1].toLowerCase(), name, value: match[3].trim() });
        }
      }
      if (!lines.length) return Promise.resolve({ applied: false, events: [] });
      const dna = chatKey === currentKey() ? readChatu8DnaRecords() : null;
      const names = dnaNameIndex(dna);
      return serial(async () => {
        const store = await load(chatKey);
        const hits = recentHits(chatKey);
        const candidates = requestCandidates || store.activeCandidateMap;
        const rules = requestRules || store.activeCandidateRules;
        const grouped = Object.keys(rules).length > 0;
        const events = [];
        for (const { kind, name: rawName, value } of lines) {
          const key = dnaForm(rawName).name;
          const name = own(rules, key) ? key : names.get(key) ?? key;
          if (!safeKey(name)) continue;
          const role = store.roles[name] || createRole();
          if (kind === 'canon') {
            if (!value || /[|<>]/.test(value) || role.identityMode === 'oc') continue;
            const same = role.castStatus === 'canon' && role.boundCanonCid === value && !store.mutedGreenlightNames[name];
            role.castStatus = 'canon';
            role.boundCanonCid = value;
            role.castingPrimaryCid = role.castingSecondaryCid = '';
            delete store.mutedGreenlightNames[name];
            store.roles[name] = role;
            const evicted = evict(store, value, hits);
            if (!same || evicted.length) events.push({ kind, name, cid: value, evicted });
          } else if (kind === 'cast') {
            if (role.skinSource === 'manual' && role.castStatus === 'bound') continue;
            if (role.identityMode === 'fanwork' || role.castStatus === 'canon' ||
                (role.identityMode !== 'oc' && dnaHasFanworkIp(dna?.[name]))) continue;
            const native = /^none$/i.test(value);
            const cid = native ? '' : resolveCastCid(value, candidates);
            if (!native && !cid) continue;
            if (cid) {
              if (grouped && (!own(rules, name) || !rules[name].split(' ').some(code => candidates[code] === cid))) continue;
              const idx = idToIdx.get(cid);
              // 重载后角色索引可能还没恢复，只允许本轮按角色保存过的编号。
              if (idx === undefined ? records.length || !grouped : !matchesTraits(traitAt(idx), getRoleTraitHints(role, dna?.[name]))) continue;
            }
            const status = native ? 'native_bo' : 'bound';
            const already = role.castStatus === status && role.castingPrimaryCid === cid;
            if (cid && !already) {
              const { usedCids, activeCanonWorkTags } = buildCastingExclusionSets(store, hits);
              if (usedCids.has(cid) || activeCanonWorkTags.has(workAt(idToIdx.get(cid)))) continue;
            }
            const mute = hitHistory.get(chatKey)?.wild.has(name) && !store.mutedGreenlightNames[name];
            if (already && !mute && !store.manualAuditionArmed) continue;
            role.castStatus = status;
            role.skinSource = 'auto';
            role.boundCanonCid = role.castingSecondaryCid = '';
            role.castingPrimaryCid = cid;
            if (cid) rememberCast(cid);
            if (mute) store.mutedGreenlightNames[name] = true;
            store.manualAuditionArmed = false;
            store.roles[name] = role;
            events.push({ kind, name, cid, status });
          } else {
            const m = value.match(/^(base|erotic|swimsuit)\s*\|(.+)$/i);
            if (!m || !m[2].trim()) continue;
            const slot = m[1].toLowerCase(), prompt = m[2].trim();
            const hash = computeCoarseGarmentHash(dna?.[name]);
            const same = role[slot + 'Prompt'] === prompt && !role[slot + 'Dirty'] && (!hash || hash === role.eroticBaseHash);
            if (same) continue;
            role[slot + 'Prompt'] = prompt;
            if (slot !== 'base') role[slot + 'Dirty'] = false;
            if (hash) role.eroticBaseHash = hash;
            store.roles[name] = role;
            events.push({ kind, name, slot });
          }
        }
        if (events.length) {
          await save(store);
          if (!isDestroyed) scheduleSync(80, '衣柜造型同步', false);
        }
        return { applied: events.length > 0, events };
      });
    }

    function setRoleCanonicalCid(roleName, cid, chatKey = currentKey()) {
      if (!safeKey(roleName) || !cid || !idToIdx.has(cid)) return Promise.resolve({ ok: false });
      return serial(async () => {
        const store = await load(chatKey);
        const role = store.roles[roleName] || createRole();
        role.identityMode = 'fanwork';
        role.castStatus = 'canon';
        role.boundCanonCid = cid;
        role.castingPrimaryCid = '';
        role.castingSecondaryCid = '';
        delete store.mutedGreenlightNames[roleName];
        store.roles[roleName] = role;
        const evicted = evict(store, cid, recentHits(chatKey));
        await save(store);
        if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '指定同人本尊标签', false);
        return { ok: true, evicted, store: createChatStore(chatKey, store) };
      });
    }

    function bindRoleSkin(roleName, { primaryCid, secondaryCid, keepSkinTraits } = {}, chatKey = currentKey()) {
      if (!safeKey(roleName)) return Promise.resolve({ ok: false });
      return serial(async () => {
        const store = await load(chatKey);
        const role = store.roles[roleName] || createRole();
        if (role.identityMode === 'fanwork' || (chatKey === currentKey() && dnaHasFanworkIp(readChatu8DnaRecords()?.[roleName]))) role.identityMode = 'oc';
        role.boundCanonCid = '';
        if (primaryCid !== undefined) role.castingPrimaryCid = primaryCid || '';
        if (secondaryCid !== undefined) role.castingSecondaryCid = (secondaryCid && secondaryCid !== role.castingPrimaryCid) ? secondaryCid : '';
        if (typeof keepSkinTraits === 'boolean') role.keepSkinTraits = keepSkinTraits;
        role.castStatus = role.castingPrimaryCid ? 'bound' : 'pending';
        role.skinSource = 'manual';
        if (role.castingPrimaryCid) rememberCast(role.castingPrimaryCid);
        if (role.castingSecondaryCid) rememberCast(role.castingSecondaryCid);
        store.manualAuditionArmed = false;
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
      getConfig, updateConfig, createRole, createChatStore, loadChatStore, saveChatStore, onChatChanged, closeDb, getRecentCastLru,
      captureCandidateMap, captureCandidateRules, setRoleCanonicalCid, bindRoleSkin, resolveBoundCanonHits, eyeMaskOf, hairLengthOf, resolveRoleHairLength, getRoleTraitHints,
      readDnaLibrary, dnaForm, dnaHasFanworkIp, auditionHints, matchesTraits, skinMismatch, recentText,
      buildCastingExclusionSets, evictCollidingOcSkinsWhenCanonArrives, filterGreenlightHits,
      sampleCastingCandidates, queryCastingCatalog, readChatu8DnaRecords, computeCoarseGarmentHash,
      detectPresentAndNewRoles, buildWardrobeRelayPayloadAsync, parseAndApplyWardrobeSave,
    };
  })();
