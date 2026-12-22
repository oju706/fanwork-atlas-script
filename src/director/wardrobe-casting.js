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

    const optionKeys = ['wardrobeAutoAudition', 'wardrobeLockBaseWhenNoDna', 'wardrobeProtectCanonOutfit', 'wardrobeMinPosts'];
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
        if (safeKey(name) && role && typeof role === 'object') roles[name] = createRole(role);
      }
      return {
        chatKey, updatedAt: raw.updatedAt || Date.now(), manualAuditionArmed: raw.manualAuditionArmed === true,
        activeCandidateMap: { ...raw.activeCandidateMap }, mutedGreenlightNames: { ...raw.mutedGreenlightNames }, roles,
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

    function loadChatStore(chatKey = currentKey()) {
      return serial(() => load(chatKey));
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

    // 位定义与 core/taxonomy.js 共用，低两位分别为女、男。
    const HAIR_MASK = HAIR_BITS.reduce((mask, [bit]) => mask | bit, 0);
    const EYE_MASK = EYE_BITS.reduce((mask, [bit]) => mask | bit, 0);
    const HAIR_KEYS = ['black', 'brown', 'blonde', 'white', 'blue', 'pink', 'red', 'purple', 'green', 'orange', 'multicolored'];
    const HAIR_CN = ['黑', '棕褐栗茶', '金黄', '白银灰', '蓝青', '粉', '红赤', '紫', '绿', '橙', '彩'];
    const EYE_KEYS = ['blue', 'brown', 'red', 'green', 'purple', 'gold', 'black', 'pink', 'grey', 'orange', 'heterochromia'];
    const EYE_CN = ['蓝青', '棕褐茶', '红赤绯血', '绿翠碧', '紫堇', '金黄琥', '黑墨', '粉桃玫', '灰银', '橙橘', '异双'];
    const workAt = i => recordWorkTag[i] || records[i]?.[7] || '';
    const postsAt = i => (recordPosts && i < recordPosts.length) ? recordPosts[i] : 0;
    function traitAt(i) {
      const rec = records[i];
      if (!rec) return 0;
      return (recordTraits && i < recordTraits.length && recordTraits[i]) ? recordTraits[i] : (typeof rec[9] === 'number' ? rec[9] : 0);
    }

    function genderMaskOf(value) {
      if (typeof value === 'number') return value & 3;
      const word = String(value || '').trim().split(/[/,，\s]/)[0];
      if (/^(?:女(?:性|角|生)?|f|female|girl|woman)$/i.test(word)) return 1;
      if (/^(?:男(?:性|角|生)?|m|male|boy|man)$/i.test(word)) return 2;
      return 0;
    }

    function hairMaskOf(value) {
      const text = String(value || '').trim().toLowerCase();
      if (!text) return 0;
      let bits = extractCharTraits(text) & HAIR_MASK;
      for (const part of text.split(/[,，、/|+]/)) {
        const color = part.trim();
        if (/^[a-z-]+$/.test(color)) bits |= extractCharTraits(color + ' hair') & HAIR_MASK;
        const cn = color.match(/^(?:浅|深|淡)?([黑棕褐栗茶金黄白银灰蓝青粉红赤紫绿橙彩])(?:色)?(?:长|短)?发?$/);
        if (cn) bits |= HAIR_BITS[HAIR_CN.findIndex(chars => chars.includes(cn[1]))][0];
      }
      return bits;
    }

    function extractChineseEye(text) {
      const s = String(text || '');
      const hetero = s.match(/(?:异色瞳|双色瞳|异瞳|阴阳眼)/);
      if (hetero) return hetero[0];
      return s.match(/(?:浅|深|淡|亮|暗|冰|血|鲜|翠|碧|琥珀)?[蓝青棕褐茶红赤绯血绿翠碧紫堇金黄琥黑墨粉桃玫灰银橙橘](?:色|珀)?(?:竖|圆|猫|狐|双)?(?:瞳|眸|眼)/)?.[0] || '';
    }

    function eyeMaskOf(value) {
      const text = String(value || '').trim().toLowerCase();
      if (!text) return 0;
      let bits = extractCharTraits(text) & EYE_MASK;
      for (const part of text.split(/[,，、/|+]/)) {
        const color = part.trim();
        if (!color) continue;
        if (/^(?:heterochromia|异色瞳|双色瞳|异瞳|阴阳眼|异色|双色)$/i.test(color)) {
          bits |= EYE_BITS[10][0];
          continue;
        }
        if (/^[a-z-]+$/.test(color)) bits |= extractCharTraits(color + ' eyes') & EYE_MASK;
        const cn = color.match(/^(?:浅|深|淡|亮|暗|冰|血|鲜)?([蓝青棕褐茶红赤绯血绿翠碧紫堇金黄琥黑墨粉桃玫灰银橙橘])(?:色|珀)?(?:竖|圆|猫|狐|双)?(?:瞳|眸|眼|眼睛)?$/);
        if (cn) {
          const idx = EYE_CN.findIndex(chars => chars.includes(cn[1]));
          if (idx >= 0) bits |= EYE_BITS[idx][0];
        }
      }
      return bits;
    }

    function dnaAliases(rec) {
      if (!rec || typeof rec !== 'object') return [];
      const raw = rec['别称'] || rec.aliases || rec.alias || '';
      const list = Array.isArray(raw) ? raw : String(raw).split(/[、,，/；;\n]+/);
      return unique(list.map(s => String(s || '').trim()).filter(s => s.length >= 2 && safeKey(s)));
    }

    function dnaHasFanworkIp(rec) {
      if (!rec || typeof rec !== 'object') return false;
      const ip = String(rec.ip ?? rec.IP ?? rec['作品'] ?? rec['出处'] ?? '').trim();
      return Boolean(ip && !/^(?:无|没有|原创|未知|none|null|oc|n\/a|-|—|暂无)$/i.test(ip));
    }

    function dnaTraits(rec) {
      if (!rec) return 0;
      const core = rec['核心DNA'] || rec.core_dna || '';
      const head = rec['头部DNA'] || '';
      const upper = rec['上半身DNA'] || '';
      const lower = rec['下半身DNA'] || '';
      const look = rec['外貌特征'] || rec['体型/外貌'] || '';
      const hair = rec.hairColor || rec.hair || rec.hairHint || rec['发色'] || core['发色'] ||
        String(core).match(/发色\s*\{([^}]*)\}/)?.[1] ||
        String(head + ' ' + look).match(/[黑棕褐栗茶金黄白银灰蓝青粉红赤紫绿橙彩]色?(?:长|短)?发/)?.[0] || '';
      const eye = rec.eyeColor || rec.eyes || rec.eyeHint || rec['瞳色'] || rec['眼色'] || core['瞳色'] ||
        String(core).match(/(?:瞳色|眼色)\s*\{([^}]*)\}/)?.[1] ||
        extractChineseEye(head + ' ' + look);
      const appearance = [rec['外貌串'], rec.appearance, head, upper, lower, look].filter(Boolean).join(', ');
      const gender = genderMaskOf(rec['性别/年龄'] || rec['性别'] || rec.gender || rec.genderHint ||
        appearance.match(/\b(girl|boy|female|male)\b/i)?.[1]);
      const trait = extractCharTraits(String(core) + ', ' + appearance);
      return gender | (hairMaskOf(hair) || (trait & HAIR_MASK)) | (eyeMaskOf(eye) || (trait & EYE_MASK));
    }

    function getRoleTraitHints(role = null, dna = null) {
      const trait = dnaTraits(dna);
      return {
        genderMask: genderMaskOf(role?.genderHint) || (trait & 3),
        hairMask: hairMaskOf(role?.hairHint) || (trait & HAIR_MASK),
        eyeMask: eyeMaskOf(role?.eyeHint) || (trait & EYE_MASK),
      };
    }

    function readChatu8DnaRecords(stCtx = stAdapter.getContext()) {
      try {
        const conf = stCtx?.extensionSettings?.['st-chatu8-dna'] ||
          stCtx?.extension_settings?.['st-chatu8-dna'] ||
          topWin?.extension_settings?.['st-chatu8-dna'] ||
          (typeof findChatu8DnaConfig === 'function' ? findChatu8DnaConfig(stCtx)?.conf : null);
        const bags = conf?.records;
        if (!bags || typeof bags !== 'object') return null;
        const key = computeChatu8DnaCardKey(stCtx, conf);
        const baseKey = key.includes('::') ? key.slice(0, key.indexOf('::')) : key;
        const chatKey = Chatu8SnsStore.getCurrentChatKey(stCtx);
        const bag = bags[key] || (!['global', 'card'].includes(conf.followMode) && bags[chatKey]);
        const out = {};
        function append(entries, onlyGlobal) {
          for (const [k, rec] of Object.entries(entries || {})) {
            if (!rec || typeof rec !== 'object' || (onlyGlobal && !rec._global)) continue;
            const name = String(rec['姓名'] || rec.name || k).trim();
            if (safeKey(name)) out[name] = rec;
          }
        }
        const globalOff = conf.followMode !== 'global' && Boolean(conf.globalOffCards && conf.globalOffCards[baseKey]);
        if (!globalOff) append(bags.__shared__?.entries, true);
        if (bag) append(bag.entries || bag, false);
        else if (Array.isArray(bags) || !Object.values(bags).some(v => v?.entries) &&
                 Object.values(bags).some(v => v && ['姓名', '性别/年龄', '性别', 'gender', '发色', 'hairColor', '核心DNA', '头部DNA', '服装DNA', '上半身服装'].some(k => own(v, k)))) {
          append(bags, false);
        }
        return out;
      } catch { return null; }
    }

    const GARMENT_SLOTS = ['上身内层', '上身外层', '下身主层', '连体'];
    function computeCoarseGarmentHash(rec) {
      if (!rec) return '';
      const source = rec['服装DNA'] || rec.clothing_dna || rec.clothing || rec.outfit || rec.garments || rec;
      const parts = [];
      const clean = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
      const add = (key, item) => {
        if (!/^(上身内层|上身外层|下身主层|连体)\d*$/.test(key)) return;
        if (Array.isArray(item)) return item.forEach(sub => add(key, sub));
        const field = name => typeof item === 'string'
          ? item.match(new RegExp('(?:^|[|;；])\\s*' + name + '\\s*[:：]\\s*([^|;；}]*)', 'i'))?.[1]
          : item?.[name];
        const style = clean(field('style')), color = clean(field('color'));
        if (style || color || clean(item) === 'none') parts.push([key, style, color]);
      };
      if (typeof source === 'string') {
        for (const match of source.matchAll(/(上身内层|上身外层|下身主层|连体)(\d*)\s*\{([^}]*)\}/g)) add(match[1] + match[2], match[3]);
      } else if (Array.isArray(source)) {
        for (const item of source) add(item?.slot || item?.name, item);
      } else {
        for (const [key, item] of Object.entries(source)) if (GARMENT_SLOTS.some(k => key.startsWith(k))) add(key, item);
      }
      if (!parts.length && typeof rec === 'object') {
        for (const k of ['上半身服装', '下半身服装', '当前衣着/装扮']) {
          const val = clean(rec[k]);
          if (val) parts.push([k, val, '']);
        }
      }
      return parts.length ? fnv1a32(JSON.stringify(parts.sort())).toString(16).padStart(8, '0') : '';
    }

    function hitName(hit, store, dna) {
      const display = cleanDisplayCharName(hit.name || records[hit.idx]?.[0]);
      const keys = Array.isArray(hit.matchedKeys) ? hit.matchedKeys : [];
      const names = unique([hit.roleName, display, hit.name, ...keys]).filter(safeKey);
      return names.find(n => own(store.roles, n) || own(dna, n) || own(store.mutedGreenlightNames, n)) ||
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
      const info = hitHistory.get(store.chatKey) || { wild: new Set() };
      let changed = false;
      for (const hit of rawHits) {
        const name = hitName(hit, store, dna);
        const role = store.roles[name];
        const protectedHit = isPinned(hit) || role?.identityMode === 'fanwork' || role?.castStatus === 'canon' ||
          (dnaHasFanworkIp(dna?.[name]) && role?.identityMode !== 'oc');
        if (safeKey(name) && !protectedHit) {
          info.wild.delete(name);
          info.wild.add(name);
          if (info.wild.size > WILD_NAME_LIMIT) info.wild.delete(info.wild.values().next().value);
          const a = dnaTraits(dna?.[name]);
          const b = traitAt(idToIdx.get(hit.cid) ?? hit.idx);
          const conflict = ((a & 3) && (b & 3) && !(a & b & 3)) ||
            ((a & HAIR_MASK) && (b & HAIR_MASK) && !(a & b & HAIR_MASK));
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

    // 每个匹配档位只保留 limit 个索引。热度降级只在内存中进行，绝不为补足人数放松脸和原作排除。
    function pickIndices(store, options = {}, replacement = false) {
      const { seedKey = '', rerollNonce = 0, genderMask = 0, hairMask = 0, eyeMask = 0,
        greenlightHits = recentHits(store.chatKey), minPosts = cfg.wardrobeMinPosts } = options;
      const limit = replacement ? 1 : clampInt(options.limit, 8, 12, 10);
      const { usedCids, activeCanonWorkTags } = buildCastingExclusionSets(store, greenlightHits);
      const avoid = new Set(recentCastLru);
      const seed = fnv1a32(store.chatKey + '::' + seedKey + '::' + rerollNonce);
      function draw(threshold) {
        let state = seed;
        const random = () => {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
          return state / 4294967296;
        };
        const pools = Array.from({ length: 16 }, () => ({ seen: 0, picks: [] }));
        for (let i = 0; i < records.length; i++) {
          if (threshold && postsAt(i) < threshold) continue;
          const cid = recordIds[i];
          if (!cid || usedCids.has(cid) || activeCanonWorkTags.has(workAt(i)) || idToIdx.get(cid) !== i) continue;
          if (costumeVariant(records[i][0], records[i][6] || cid)) continue;
          const trait = traitAt(i);
          const g = !genderMask || (trait & 3) === genderMask || genderMask === 3 && (trait & 3);
          const h = !hairMask || (trait & hairMask & HAIR_MASK);
          const e = !eyeMask || (trait & eyeMask & EYE_MASK);
          if (replacement && (!g || !h)) continue;
          const rank = (avoid.has(cid) ? 0 : 8) + (g ? 4 : 0) + (h ? 2 : 0) + (e ? 1 : 0);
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
        return { eligible: pools[15].seen, picks };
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

    async function sample(store, options) {
      const version = indexVersion;
      const pickedIndices = pickIndices(store, options);
      if (!pickedIndices.length) return [];
      const content = await fetchCharContentsByIndices(pickedIndices);
      if (isDestroyed || indexVersion !== version) return [];
      const result = [];
      for (const i of pickedIndices) {
        const skin = describeSkin(i, content.get(i), options.keepSkinTraits);
        if (!skin.ctag || !skin.wtag || costumeVariant('', skin.ctag)) continue;
        const code = 'C' + String(result.length + 1).padStart(2, '0');
        result.push({ ...skin, code, line: formatCandidateLine(code, skin) });
      }
      return result;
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
        const genderMask = genderMaskOf(gender);
        const q = String(query).trim().toLowerCase();
        const size = clampInt(pageSize, 1, 200, 30), offset = (clampInt(page, 1, Number.MAX_SAFE_INTEGER, 1) - 1) * size;
        const items = [];
        let total = 0;
        for (let i = 0; i < records.length; i++) {
          const rec = records[i], wtag = workAt(i), trait = traitAt(i), posts = postsAt(i);
          if ((workTag && workTag !== wtag) || posts < minPosts || (genderMask && !(trait & genderMask)) ||
              (hairMask && !(trait & hairMask & HAIR_MASK)) || (eyeMask && !(trait & eyeMask & EYE_MASK))) continue;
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


    function evict(store, canonCid, hits) {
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
          const [next] = pickIndices(store, {
            greenlightHits: reserved, seedKey: name, rerollNonce: ++role.rerollNonce,
            genderMask: (trait & 3) || genderMaskOf(role.genderHint),
            hairMask: (trait & HAIR_MASK) || hairMaskOf(role.hairHint),
            eyeMask: (trait & EYE_MASK) || eyeMaskOf(role.eyeHint),
          }, true);
          role.castingPrimaryCid = recordIds[next] || '';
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
      const present = new Set(), pending = new Set(), confirmed = new Set();
      for (const hit of greenlightHits) {
        const name = hitName(hit, store, dnaRecords);
        if (isPinned(hit) || roles[name]?.identityMode === 'fanwork' || roles[name]?.castStatus === 'canon') confirmed.add(name);
        else if (store.manualAuditionArmed && !own(roles, name) && text.includes(name) && safeKey(name)) {
          present.add(name);
          pending.add(name);
        }
      }
      const dnaMatchesText = (name, rec) => text.includes(name) || dnaAliases(rec).some(a => text.includes(a));
      for (const name of Object.keys(roles)) {
        if (dnaMatchesText(name, dnaRecords?.[name])) present.add(name);
      }
      const discover = (name, rec) => {
        if (!safeKey(name)) return;
        const isDnaCanon = dnaHasFanworkIp(rec);
        if (cfg.wardrobeAutoAudition === false && !own(roles, name) && !confirmed.has(name) && !own(dnaRecords, name)) return;
        present.add(name);
        if (!own(roles, name) && !confirmed.has(name) && !isDnaCanon && cfg.wardrobeAutoAudition !== false) pending.add(name);
      };
      for (const [name, rec] of Object.entries(dnaRecords || {})) {
        if (dnaMatchesText(name, rec)) discover(name, rec);
      }
      // 不猜测叙述中的连续汉字，只接受带括号边界和说话符号的对话头。
      const headers = /\{([^{}\r\n]{2,16})\}\s*(?:[（(][^()（）\r\n]{0,80}[）)]\s*)?「|【([^【】\r\n]{2,16})】\s*[：:]/gu;
      for (const match of text.matchAll(headers)) {
        const name = (match[1] || match[2]).trim();
        if (!/^[\p{L}][\p{L}\p{N}·・-]{1,7}$/u.test(name)) continue;
        if (/^(?:系统|状态|任务|提示|旁白|场景|时间|地点|天气|日期|环境|剧情|设定|属性|事件|通知|对话|选项|作者|好感|物品|背包|总结|记忆|角色名|玩家|用户|助手|世界书|角色信息|主线|支线|警告|system|user|assistant|AI)/i.test(name)) continue;
        discover(name);
      }
      for (const [name, role] of Object.entries(roles)) {
        if (role.castStatus === 'pending' && role.identityMode !== 'fanwork' && !confirmed.has(name)) pending.add(name);
      }
      return { presentNames: [...present], pendingNames: [...pending], manualAuditionArmed: store.manualAuditionArmed === true };
    }

    function describeTrait(trait) {
      const label = (trait & 3) === 1 ? '女' : (trait & 3) === 2 ? '男' : '';
      const hair = HAIR_BITS.flatMap(([bit], i) => trait & bit ? [HAIR_KEYS[i] + ' hair'] : []);
      const eyes = EYE_BITS.flatMap(([bit], i) => trait & bit ? [i === 10 ? EYE_KEYS[i] : EYE_KEYS[i] + ' eyes'] : []);
      return [label, ...hair, ...eyes].filter(Boolean).join(', ');
    }

    function auditionHints(store, names, dna, text) {
      let genderMask = 0, hairMask = 0, eyeMask = 0;
      const nonces = [];
      for (const name of names) {
        const role = store.roles[name];
        const trait = dnaTraits(dna?.[name]);
        const start = text.indexOf(name);
        const local = start < 0 ? '' : text.slice(Math.max(0, start - 20), start + name.length + 36);
        const chineseHair = local.match(/[黑棕褐栗茶金黄白银灰蓝青粉红赤紫绿橙彩]色?(?:长|短)?发/)?.[0];
        const chineseEye = extractChineseEye(local);
        const g = local.match(/(女|男)(?:性|生|孩|人|子|士|角)/)?.[1];
        genderMask |= genderMaskOf(role?.genderHint) || (trait & 3) || genderMaskOf(g);
        hairMask |= hairMaskOf(role?.hairHint) || (trait & HAIR_MASK) || hairMaskOf(chineseHair);
        eyeMask |= eyeMaskOf(role?.eyeHint) || (trait & EYE_MASK) || eyeMaskOf(chineseEye);
        nonces.push(role?.rerollNonce || 0);
      }
      return { genderMask, hairMask, eyeMask, seedKey: names.join('|') || 'manual', rerollNonce: nonces.join(',') || 0 };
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
          if (evict(store, hit.cid, greenlightHits).length) dirty = true;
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
          const canon = role.castStatus === 'canon' || role.identityMode === 'fanwork' || dnaHasFanworkIp(dna) || (hit && isPinned(hit));
          const cid = (canon && role.boundCanonCid) || hit?.cid;
          const idx = idToIdx.get(cid) ?? hit?.idx;
          const parts = [];
          if (canon && cid) {
            const tags = identityTags(idx, contents.get(idx) ?? records[idx]?.[3]);
            parts.push('[🌟真同人本尊] 1.0::' + (tags.ctag ? tags.ctag + ', ' + tags.wtag : cid) + '::（保留原生特征，禁套皮或剥离）');
          } else if (role.castStatus === 'bound') {
            const skin = skinDirective(role, contents);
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

        const newMap = {};
        if (pendingNames.length || manualAuditionArmed) {
          const options = auditionHints(store, pendingNames, dnaRecords, recentText(scanText, recentFloors));
          const samples = await sample(store, { ...options, greenlightHits,
            keepSkinTraits: pendingNames.length === 1 && store.roles[pendingNames[0]]?.keepSkinTraits });
          if (samples.length) {
            lines.push('【🎬新角色纯骨相试镜池】仅未登记原创角色选 1 位，回传 @cast|角色名|C编号，不合适填 none。');
            for (const s of samples) { newMap[s.code] = s.cid; lines.push(s.line); }
          }
        }
        if (isDestroyed || indexVersion !== version) throw new Error('选角期间图鉴索引已更新');
        if (JSON.stringify(store.activeCandidateMap) !== JSON.stringify(newMap)) {
          store.activeCandidateMap = newMap;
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

    function parseAndApplyWardrobeSave(rawText, chatKey = currentKey(), requestCandidates = null) {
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
      const dna = readChatu8DnaRecords();
      return serial(async () => {
        const store = await load(chatKey);
        const hits = recentHits(chatKey);
        const events = [];
        for (const { kind, name, value } of lines) {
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
            if (role.identityMode === 'fanwork' || role.castStatus === 'canon') continue;
            const native = /^none$/i.test(value);
            const cid = native ? '' : resolveCastCid(value, requestCandidates || store.activeCandidateMap);
            if (!native && !cid) continue;
            const status = native ? 'native_bo' : 'bound';
            const already = role.castStatus === status && role.castingPrimaryCid === cid;
            if (cid && !already) {
              const { usedCids, activeCanonWorkTags } = buildCastingExclusionSets(store, hits);
              if (usedCids.has(cid) || activeCanonWorkTags.has(workAt(idToIdx.get(cid)))) continue;
            }
            const mute = hitHistory.get(chatKey)?.wild.has(name) && !store.mutedGreenlightNames[name];
            if (already && !mute && !store.manualAuditionArmed) continue;
            role.castStatus = status;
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
        role.identityMode = role.identityMode === 'fanwork' ? 'oc' : role.identityMode;
        role.boundCanonCid = '';
        if (primaryCid !== undefined) role.castingPrimaryCid = primaryCid || '';
        if (secondaryCid !== undefined) role.castingSecondaryCid = (secondaryCid && secondaryCid !== role.castingPrimaryCid) ? secondaryCid : '';
        if (typeof keepSkinTraits === 'boolean') role.keepSkinTraits = keepSkinTraits;
        role.castStatus = role.castingPrimaryCid ? 'bound' : 'pending';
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
        const out = [];
        for (const [name, role] of Object.entries(store.roles || {})) {
          if (role.castStatus !== 'canon' || !role.boundCanonCid) continue;
          const idx = idToIdx.get(role.boundCanonCid);
          if (idx === undefined || !records[idx]) continue;
          const rec = records[idx];
          const dna = dnaRecords?.[name];
          const mentioned = !text || text.includes(name) || dnaAliases(dna).some(a => text.includes(a));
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
      captureCandidateMap, setRoleCanonicalCid, bindRoleSkin, resolveBoundCanonHits, eyeMaskOf, getRoleTraitHints,
      buildCastingExclusionSets, evictCollidingOcSkinsWhenCanonArrives, filterGreenlightHits,
      sampleCastingCandidates, queryCastingCatalog, readChatu8DnaRecords, computeCoarseGarmentHash,
      detectPresentAndNewRoles, buildWardrobeRelayPayloadAsync, parseAndApplyWardrobeSave,
    };
  })();
