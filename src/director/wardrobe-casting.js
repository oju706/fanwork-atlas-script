  // ==================== 按聊天隔离的剧组选角与衣柜 (director/wardrobe-casting.js) ====================
  const WardrobeCasting = (() => {
    const DB_NAME = 'ST_Fanwork_Wardrobe_DB';
    const CHAT_LIMIT = 60, RECENT_LIMIT = 36, WILD_NAME_LIMIT = 128;
    const cache = new Map(), hitHistory = new Map(), candidateMetaCache = new Map(), skinPlanCache = new Map();
    let lastPresent = null, chatLru = [], recentCastLru = [], db = null, ready = false, queue = Promise.resolve();
    const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj || {}, key);
    const safeKey = s => typeof s === 'string' && s.length > 0 && s.length <= 80 && !own(Object.prototype, s) && !/[|<>\r\n\x00-\x1f]/.test(s);
    const currentKey = () => Chatu8SnsStore.getCurrentChatKey();
    const unique = list => [...new Set(list.filter(Boolean))];
    const toFloor = WardrobeDnaBridge.toFloor;

    const optionKeys = ['wardrobeAutoAudition', 'wardrobeLockBaseWhenNoDna', 'wardrobeProtectCanonOutfit', 'wardrobeStrictHairEye', 'wardrobeMinPosts', 'wardrobeRange', 'wardrobeCompact', 'wardrobeShowThumbnails'];
    const getConfig = () => Object.fromEntries([...optionKeys, 'wardrobeAutoAuditionPending'].map(k => [k, cfg[k]]));

    function updateConfig(patch = {}) {
      const next = getConfig();
      for (const k of optionKeys) {
        if (!own(patch, k)) continue;
        if (k === 'wardrobeRange' ? !['balanced', 'popular', 'all'].includes(patch[k]) : k === 'wardrobeMinPosts' ? ![0, 50, 100, 300].includes(patch[k]) : typeof patch[k] !== 'boolean') {
          throw new Error('无效的衣柜设置 ' + k);
        }
        next[k] = patch[k];
      }
      if (own(patch, 'wardrobeAutoAudition')) { cfg.wardrobeAutoAuditionExplicit = true; next.wardrobeAutoAuditionPending = false; }
      if (own(patch, 'wardrobeMinPosts')) cfg.wardrobeMinPostsExplicit = true;
      if (own(patch, 'wardrobeRange')) cfg.wardrobeMinPostsExplicit = false;
      Object.assign(cfg, next);
      saveCfgDebounced();
      if (!isDestroyed) scheduleSync(80, '衣柜造型同步', false);
      return next;
    }

    const legacySlots = ['base', 'erotic', 'swimsuit'];
    const strList = l => Array.isArray(l) ? unique(l.map(x => String(x || '').trim()).filter(Boolean)).slice(0, 64) : [];
    function normalizeCastingFilter(raw = {}) {
      let minPosts = Math.max(0, Math.min(1e6, Math.floor(Number(raw?.minPosts) || 0)));
      let maxPosts = Math.max(0, Math.min(1e6, Math.floor(Number(raw?.maxPosts) || 0)));
      if (maxPosts > 0 && maxPosts < minPosts) [minPosts, maxPosts] = [maxPosts, minPosts];
      return {
        includeCats: strList(raw?.includeCats), excludeCats: strList(raw?.excludeCats),
        includeWorks: strList(raw?.includeWorks), excludeWorks: strList(raw?.excludeWorks),
        minPosts, maxPosts,
      };
    }
    function normalizeRejectedFaces(raw = {}) {
      const out = {};
      if (raw && typeof raw === 'object') for (const [k, v] of Object.entries(raw)) if (safeKey(k) && Array.isArray(v)) { const l = strList(v); if (l.length) out[k] = l; }
      return out;
    }
    function normalizeSkinMetaSnap(raw) {
      if (!raw || typeof raw !== 'object' || !raw.cid || !raw.ctag) return null;
      return {
        cid: String(raw.cid), ctag: String(raw.ctag), wtag: String(raw.wtag || ''),
        tags: Array.isArray(raw.tags) ? raw.tags.map(String).filter(Boolean).slice(0, 48) : [],
        outfitTags: Array.isArray(raw.outfitTags) ? raw.outfitTags.map(String).filter(Boolean).slice(0, 8) : [],
        trait: Number(raw.trait) || 0,
      };
    }
    function createRole(patch = {}) {
      const { castingSecondaryCid, hardLockOutfit, ...fields } = patch;
      const lockedSlots = { ...patch.lockedSlots };
      if (hardLockOutfit) {
        for (const s of legacySlots) if (patch[s + 'Prompt']) lockedSlots[s] = true;
        for (const hk of Object.keys(patch.hangers || {})) if (hk !== 'theme:swimsuit' || !lockedSlots.swimsuit) lockedSlots[hk] = true;
      }
      if (castingSecondaryCid && !patch.castingPrimaryCid && !patch.boundCanonCid) {
        fields.needsReselect = true;
        fields.castStatus = 'pending';
      }
      const snap = normalizeSkinMetaSnap(patch.skinMetaSnap);
      return WardrobeSnapshots.migrateLegacyRole({
        identityMode: 'auto', castStatus: 'pending', boundCanonCid: '', castingPrimaryCid: '',
        castingBoundForm: patch.castingBoundForm, castingBoundHeadHash: String(patch.castingBoundHeadHash || ''),
        keepOcEyes: patch.keepOcEyes === true, keepOcHairStyle: patch.keepOcHairStyle !== false, keepOcHairColor: patch.keepOcHairColor === true,
        keepOcTouched: patch.keepOcTouched === true,
        _v6119HairMigrated: patch._v6119HairMigrated === true || !patch._v692Migrated,
        rerollNonce: 0, keepSkinTraits: false, outfitOverride: 'follow',
        overrideViaGlobalRandom: patch.overrideViaGlobalRandom === true,
        inferredGenderBit: patch.inferredGenderBit === 1 || patch.inferredGenderBit === 2 ? patch.inferredGenderBit : 0,
        ...(snap ? { skinMetaSnap: snap } : {}),
        basePrompt: '', eroticPrompt: '', eroticBaseHash: '', eroticDirty: false, swimsuitPrompt: '', swimsuitDirty: false,
        aliasText: String(patch.aliasText || ''),
        lastSeenFloor: 0, lastGenAt: Number(patch.lastGenAt) || 0, genderHint: '', hairHint: '', eyeHint: '', rev: 0, ...fields, lockedSlots,
        faceWeight: CastingMatch.clampWeight(patch.faceWeight, 0),
        cancelledUc: strList(patch.cancelledUc),
        traitHints: { ...patch.traitHints }, slotRev: { ...patch.slotRev },
      });
    }

    function createChatStore(chatKey, raw = {}) {
      const roles = {};
      for (const [name, role] of Object.entries(raw.roles || {})) {
        if (safeKey(name) && role && typeof role === 'object') roles[dnaForm(name).name] = createRole(role);
      }
      return {
        version: 692, chatKey, updatedAt: raw.updatedAt || Date.now(),
        storyMode: raw.storyMode === 'original' ? 'original' : 'fanwork',
        globalHangerMode: typeof raw.globalHangerMode === 'string' && raw.globalHangerMode ? raw.globalHangerMode : '',
        globalWardrobeGender: ['仅女角', '仅男角', '男女全员'].includes(raw.globalWardrobeGender) ? raw.globalWardrobeGender : '',
        globalPrimaryColor: WardrobeThemes.sanitizeColorVal(raw.globalPrimaryColor),
        globalSecondaryColor: WardrobeThemes.sanitizeColorVal(raw.globalSecondaryColor),
        paletteSchemaRev: Number(raw.paletteSchemaRev) || (Object.keys(roles).length === 0 ? 1 : 0),
        latestScenePrompt: String(raw.latestScenePrompt || ''),
        latestSceneFloorId: Number.isInteger(raw.latestSceneFloorId) ? raw.latestSceneFloorId : -1,
        floorSnapshots: WardrobeSnapshots.normalizeFloorSnapshots(raw.floorSnapshots),
        blockedMatches: { ...raw.blockedMatches }, restoredMatches: { ...raw.restoredMatches },
        activeCandidateMap: { ...raw.activeCandidateMap }, activeCandidateRules: { ...raw.activeCandidateRules },
        activeRequestedNames: strList(raw.activeRequestedNames),
        lastGenNames: strList(raw.lastGenNames),
        updateLog: Array.isArray(raw.updateLog) ? raw.updateLog.slice(0, 40) : [],
        lastSeenDnaTs: raw.lastSeenDnaTs && typeof raw.lastSeenDnaTs === 'object' ? { ...raw.lastSeenDnaTs } : {},
        ledgerReadTs: Number(raw.ledgerReadTs) || 0,
        mutedGreenlightNames: { ...raw.mutedGreenlightNames },
        castingFilter: normalizeCastingFilter(raw.castingFilter),
        rejectedFaces: normalizeRejectedFaces(raw.rejectedFaces),
        roles,
      };
    }

    function serial(task) {
      const run = queue.then(task);
      queue = run.catch(() => {});
      return run;
    }

    function closeDb() {
      if (db) db.close();
      db = null; ready = false;
      WardrobeDnaBridge.unregisterHook();
    }

    function openDb() {
      return new Promise(resolve => {
        const idb = topWin?.indexedDB;
        if (!idb) return resolve(null);
        const req = idb.open(DB_NAME, 1);
        let expired = false;
        const t = setTimeout(() => { expired = true; resolve(null); }, 1500);
        req.onupgradeneeded = () => {
          const c = req.result;
          if (!c.objectStoreNames.contains('chats')) c.createObjectStore('chats', { keyPath: 'chatKey' });
          if (!c.objectStoreNames.contains('meta')) c.createObjectStore('meta');
        };
        req.onsuccess = () => {
          clearTimeout(t);
          if (expired || isDestroyed) { req.result.close(); return resolve(null); }
          req.result.onversionchange = closeDb;
          resolve(req.result);
        };
        req.onerror = () => { clearTimeout(t); resolve(null); };
      }).catch(() => null);
    }

    async function readRow(table, key) {
      if (db) {
        try {
          return await new Promise((res, rej) => {
            const r = db.transaction(table, 'readonly').objectStore(table).get(key);
            r.onsuccess = () => res(r.result);
            r.onerror = () => rej(r.error);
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
      const row = store && { ...store, wildNames: [...(hitHistory.get(store.chatKey)?.wild || [])] };
      if (db) {
        try {
          await new Promise((res, rej) => {
            const tx = db.transaction(['chats', 'meta'], 'readwrite');
            tx.oncomplete = res;
            tx.onerror = tx.onabort = () => rej(tx.error);
            if (row) tx.objectStore('chats').put(row);
            for (const k of evicted) tx.objectStore('chats').delete(k);
            tx.objectStore('meta').put(meta, 'lru');
          });
          return;
        } catch { db?.close(); db = null; }
      }
      try {
        const ls = topWin.localStorage;
        for (const k of evicted) ls.removeItem(DB_NAME + ':chats:' + k);
        if (row) ls.setItem(DB_NAME + ':chats:' + row.chatKey, JSON.stringify(row));
        ls.setItem(DB_NAME + ':meta:lru', JSON.stringify(meta));
      } catch {}
    }

    async function migrate(row) {
      if (!row?.chatKey || !Object.values(row.roles || {}).some(r => r && (own(r, 'castingSecondaryCid') || own(r, 'hardLockOutfit')))) return;
      const key = 'backup:v6.8:' + row.chatKey;
      if (!(await readRow('meta', key))) {
        if (db) await new Promise((res, rej) => {
          const tx = db.transaction('meta', 'readwrite');
          tx.oncomplete = res;
          tx.onerror = tx.onabort = () => rej(new Error('无法备份旧衣柜，保留原存档'));
          tx.objectStore('meta').put(row, key);
        });
        else topWin.localStorage.setItem(DB_NAME + ':meta:' + key, JSON.stringify(row));
        if (!(await readRow('meta', key))?.roles) throw new Error('旧衣柜备份未完成，请检查可用空间');
      }
    }

    async function load(chatKey) {
      await ensureReady();
      let store = cache.get(chatKey);
      if (!store && chatLru.includes(chatKey)) {
        const row = await readRow('chats', chatKey) || {};
        await migrate(row);
        store = createChatStore(chatKey, row);
        const dnaRecs = chatKey === currentKey() ? readChatu8DnaRecords() : null;
        const pruned = prunePollutedGhostRoles(store.roles, dnaRecs);
        if (Array.isArray(row.wildNames)) rememberHits(chatKey, { wild: new Set(row.wildNames.slice(-WILD_NAME_LIMIT)), hits: [], muted: [] });
        cache.set(chatKey, store);
        if (pruned > 0) await save(store);
      }
      if (store && chatLru[0] !== chatKey) {
        chatLru = [chatKey, ...chatLru.filter(k => k !== chatKey)];
        await persist(null);
      }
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
          if (row?.chatKey === chatKey && row.updatedAt >= (cache.get(chatKey)?.updatedAt || 0)) {
            await migrate(row);
            const refreshed = createChatStore(chatKey, row);
            const pruned = prunePollutedGhostRoles(refreshed.roles, chatKey === currentKey() ? readChatu8DnaRecords() : null);
            cache.set(chatKey, refreshed);
            if (pruned > 0) await save(refreshed);
          }
        }
        return load(chatKey);
      });
    }

    function syncRolePromptAndHangers(role, oldRole) {
      for (const [pf, df, hk] of [['basePrompt', 'baseDirty', 'base'], ['eroticPrompt', 'eroticDirty', 'erotic'], ['swimsuitPrompt', 'swimsuitDirty', 'theme:swimsuit']]) {
        const cv = role[pf] || '', ov = oldRole?.[pf] || '', cf = WardrobeSnapshots.formatThreePartOutfit(role.hangers?.[hk]);
        if (cv !== cf && (!oldRole || cv !== ov)) {
          if (!cv) delete role.hangers[hk];
          else role.hangers[hk] = WardrobeSnapshots.parseThreePartOutfit(cv, {
            dirty: Boolean(role[df]), dnaHash: hk === 'erotic' ? role.eroticBaseHash : role.hangers?.[hk]?.dnaHash,
          });
        } else if (oldRole && Boolean(role[df]) !== Boolean(oldRole[df]) && role.hangers?.[hk]) {
          role.hangers[hk].dirty = Boolean(role[df]);
        }
      }
      role.hangers = WardrobeSnapshots.pruneRoleHangers(role.hangers, role.outfitOverride);
      WardrobeSnapshots.syncLegacyPromptsFromHangers(role);
    }

    function saveChatStore(store) {
      const rawMap = store.roles || {};
      const snapshot = createChatStore(store.chatKey, store);
      return serial(async () => {
        const previous = await load(snapshot.chatKey);
        await migrate(store);
        for (const [name, role] of Object.entries(snapshot.roles)) {
          const old = previous.roles[name], rawIn = rawMap[name];
          if (rawIn) {
            for (const [pf, df, hk] of [['basePrompt', 'baseDirty', 'base'], ['eroticPrompt', 'eroticDirty', 'erotic'], ['swimsuitPrompt', 'swimsuitDirty', 'theme:swimsuit']]) {
              if (own(rawIn, pf) && old && rawIn[pf] !== old[pf] && WardrobeSnapshots.formatThreePartOutfit(rawIn.hangers?.[hk]) === old[pf]) role[pf] = rawIn[pf];
              if (own(rawIn, df) && old && Boolean(rawIn[df]) !== Boolean(old[df])) role[df] = Boolean(rawIn[df]);
            }
          }
          syncRolePromptAndHangers(role, old);
          if (!old || JSON.stringify(role) !== JSON.stringify(old)) role.rev = Math.max(role.rev, old?.rev || 0) + 1;
          for (const s of legacySlots) {
            if (old && (old[s + 'Prompt'] !== role[s + 'Prompt'] || old[s + 'Dirty'] !== role[s + 'Dirty'] || old.lockedSlots[s] !== role.lockedSlots[s])) {
              role.slotRev[s] = (old.slotRev[s] || 0) + 1;
            }
          }
          for (const hk of new Set([...Object.keys(old?.hangers || {}), ...Object.keys(role.hangers || {})])) {
            const a = WardrobeSnapshots.formatThreePartOutfit(old?.hangers?.[hk]), b = WardrobeSnapshots.formatThreePartOutfit(role.hangers?.[hk]);
            if (old && (a !== b || Boolean(old?.hangers?.[hk]?.dirty) !== Boolean(role.hangers?.[hk]?.dirty) || old.lockedSlots?.[hk] !== role.lockedSlots?.[hk])) {
              role.slotRev[hk] = (old.slotRev[hk] || 0) + 1;
            }
          }
        }
        snapshot.floorSnapshots = WardrobeSnapshots.normalizeFloorSnapshots(snapshot.floorSnapshots);
        skinPlanCache.clear();
        await save(snapshot);
        if (!isDestroyed && snapshot.chatKey === currentKey()) scheduleSync(80, '衣柜造型同步', false);
        return createChatStore(snapshot.chatKey, snapshot);
      });
    }

    const captureCandidateMap = k => { const s = cache.get(k); return s ? { ...s.activeCandidateMap } : null; };
    const captureCandidateRules = k => { const s = cache.get(k); return s ? { ...s.activeCandidateRules } : null; };

    function captureCandidateSnapshot(chatKey, floorOrPayload = null) {
      const validFl = toFloor(floorOrPayload && typeof floorOrPayload === 'object' ? (floorOrPayload.floorId ?? floorOrPayload.messageId ?? floorOrPayload.mesId) : floorOrPayload);
      if (validFl !== null) WardrobeDnaBridge.setActiveGenContext({ chatKey, targetFloorId: validFl });
      const store = cache.get(chatKey);
      if (!store) return null;
      const roleRevisions = {};
      for (const [name, r] of Object.entries(store.roles || {})) {
        const hangerFormats = {};
        for (const [hk, hv] of Object.entries(r.hangers || {})) hangerFormats[hk] = WardrobeSnapshots.formatThreePartOutfit(hv);
        roleRevisions[name] = {
          rev: r.rev || 0, slotRev: { ...r.slotRev },
          basePrompt: r.basePrompt || '', eroticPrompt: r.eroticPrompt || '', swimsuitPrompt: r.swimsuitPrompt || '',
          hangerFormats,
        };
      }
      const meta = {};
      for (const [k, v] of Object.entries(candidateMetaCache.get(chatKey) || {})) meta[k] = { ...v };
      const reqNames = (store.activeRequestedNames || []).slice();
      if (reqNames.length) {
        const now = Date.now();
        store.lastGenNames = reqNames;
        for (const rn of reqNames) if (store.roles?.[rn]) store.roles[rn].lastGenAt = now;
      }
      return {
        chatKey, indexVersion, diyRevision, chatSessionEpoch, targetFloorId: validFl,
        candidates: { ...store.activeCandidateMap }, rules: { ...store.activeCandidateRules },
        requestedNames: reqNames,
        meta, roleRevisions,
      };
    }

    const rememberCast = cid => { recentCastLru = [cid, ...recentCastLru.filter(x => x !== cid)].slice(0, RECENT_LIMIT); };
    const getRecentCastLru = () => serial(async () => { await ensureReady(); return recentCastLru.slice(); });
    function fnv1a32(text) {
      let h = 0x811c9dc5;
      for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
      return h >>> 0;
    }

    const {
      HAIR_MASK, EYE_MASK, genderMaskOf, hairMaskOf, eyeMaskOf, hairLengthOf, resolveRoleHairLength, dnaHasFanworkIp, dnaTraits, getRoleTraitHints, currentCard, collectDescriptions,
      dnaForm, dnaNameIndex, readDnaLibrary, readChatu8DnaRecords, mentionedDnaNames, computeCoarseGarmentHash, auditionHints, diffDnaLibraryChanges,
    } = createChatu8DnaReader({ own, safeKey, unique, fnv1a32 });
    const { workAt, postsAt, traitAt, identityTags, readSkins, buildFacePlan, person } = CastingMatch;

    const resolveRoleGenderBit = (role, dnaRec, trait = 0) => {
      const ub = String(role?.lookParts?.upperBody || '');
      const ubGender = genderMaskOf(ub.match(/\b(1?girl|1?boy|woman|man|female|male)\b/i)?.[1]) ||
        (/\b(?:breasts|curvy|cleavage|busty|petite woman)\b/i.test(ub) ? 1 : /\b(?:pectorals|muscular male|broad shoulders|manly)\b/i.test(ub) ? 2 : 0);
      return genderMaskOf(role?.genderHint) || (dnaTraits(dnaRec) & 3) || ubGender ||
        (role?.inferredGenderBit === 1 || role?.inferredGenderBit === 2 ? role.inferredGenderBit : 0) || (trait & 3) || 0;
    };

    function clearGlobalRandomOverrides(store) {
      let cleared = 0;
      for (const role of Object.values(store?.roles || {})) {
        if (role?.overrideViaGlobalRandom) {
          role.outfitOverride = 'follow';
          delete role.overrideViaGlobalRandom;
          cleared++;
        }
      }
      return cleared;
    }

    function syncChatGlobalFromPreset({ wardrobeMode, wardrobeGender } = {}, chatKey = currentKey()) {
      const mapped = wardrobeMode !== undefined
        ? ({ 原装: '', 内衣走光: 'lingerie_peek', 色气暴改: 'erotic', 直球走光: 'direct_peek', 泳装: 'theme:swimsuit' })[wardrobeMode]
        : undefined;
      const cached = cache.get(chatKey);
      if (cached) {
        if (mapped !== undefined) { cached.globalHangerMode = mapped; clearGlobalRandomOverrides(cached); }
        if (wardrobeGender && ['仅女角', '仅男角', '男女全员'].includes(wardrobeGender)) cached.globalWardrobeGender = wardrobeGender;
      }
      return serial(async () => {
        const store = await load(chatKey);
        let changed = false;
        if (wardrobeMode !== undefined) {
          if (mapped !== undefined && store.globalHangerMode !== mapped) { store.globalHangerMode = mapped; changed = true; }
          if (clearGlobalRandomOverrides(store) > 0) changed = true;
        }
        if (wardrobeGender && ['仅女角', '仅男角', '男女全员'].includes(wardrobeGender) && store.globalWardrobeGender !== wardrobeGender) {
          store.globalWardrobeGender = wardrobeGender;
          changed = true;
        }
        if (changed) await save(store);
        return createChatStore(chatKey, store);
      });
    }

    function resetAllOverridesToFollow(chatKey = currentKey()) {
      return serial(async () => {
        const store = await load(chatKey);
        let count = 0;
        for (const role of Object.values(store.roles || {})) {
          if (role && (role.outfitOverride && role.outfitOverride !== 'follow' || role.overrideViaGlobalRandom)) {
            role.outfitOverride = 'follow';
            delete role.overrideViaGlobalRandom;
            role.rev = (role.rev || 0) + 1;
            count++;
          }
        }
        if (count > 0) {
          await save(store);
          if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '全员恢复跟随全局', false);
        }
        return { ok: true, count, store: createChatStore(chatKey, store) };
      });
    }

    function redrawGlobalActiveHangers(chatKey = currentKey(), { presentNames = null, modeOverride = '', genderOverride = '' } = {}) {
      return serial(async () => {
        const store = await load(chatKey);
        const dna = chatKey === currentKey() ? readChatu8DnaRecords() : null;
        const { rawMode, gender } = resolveEffectiveGlobalMode(store, modeOverride, genderOverride);
        const names = Array.isArray(presentNames) && presentNames.length ? presentNames
          : (lastPresent?.chatKey === chatKey && lastPresent.names?.length ? lastPresent.names : Object.keys(store.roles || {}));
        let count = 0;
        for (const name of names) {
          const role = store.roles[name];
          if (!role) continue;
          const dnaRec = dna?.[name] || WardrobeDnaBridge.getDnaRole(name)?.fields || null;
          const isCanon = role.identityMode === 'fanwork' || role.castStatus === 'canon' || (!original(role) && dnaHasFanworkIp(dnaRec));
          const choice = outfitChoice(role, isCanon, dnaRec, rawMode, gender, traitAt(idToIdx.get(actorCid(role))));
          if (choice.hangerKey === 'base') continue;
          const hk = choice.hangerKey, ls = hk === 'theme:swimsuit' ? 'swimsuit' : hk;
          if (!role.hangers[hk]) role.hangers[hk] = { upper: '', lower: '', details: '', dirty: true, usedAt: Date.now() };
          else role.hangers[hk].dirty = true;
          role.lockedSlots[hk] = false;
          if (ls !== hk) role.lockedSlots[ls] = false;
          WardrobeSnapshots.syncLegacyPromptsFromHangers(role);
          role.rev = (role.rev || 0) + 1;
          count++;
        }
        if (count > 0) {
          await save(store);
          if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '全局重做当前衣架', false);
        }
        return { ok: true, count, store: createChatStore(chatKey, store) };
      });
    }

    function countLegacyUnupgradedHangers(store) {
      if (!store || (Number(store.paletteSchemaRev) || 0) >= 1) return 0;
      let n = 0;
      for (const role of Object.values(store.roles || {})) {
        if (!role?.hangers) continue;
        for (const [hk, h] of Object.entries(role.hangers)) {
          if (hk === 'base' || !h || h.dirty || h.paletteVer) continue;
          const ls = hk === 'theme:swimsuit' ? 'swimsuit' : hk;
          if (role.lockedSlots?.[hk] || role.lockedSlots?.[ls]) continue;
          if (h.upper || h.lower || h.details) n++;
        }
      }
      return n;
    }

    function confirmLegacyPaletteUpgrade(chatKey = currentKey(), applyRedraw = true) {
      return serial(async () => {
        const store = await load(chatKey);
        let count = 0;
        if (applyRedraw) {
          for (const role of Object.values(store.roles || {})) {
            if (!role?.hangers) continue;
            let touched = false;
            for (const [hk, h] of Object.entries(role.hangers)) {
              if (hk === 'base' || !h || h.paletteVer) continue;
              const ls = hk === 'theme:swimsuit' ? 'swimsuit' : hk;
              if (role.lockedSlots?.[hk] || role.lockedSlots?.[ls]) continue;
              if (h.upper || h.lower || h.details) {
                h.dirty = true;
                touched = true;
                count++;
              }
            }
            if (touched) {
              WardrobeSnapshots.syncLegacyPromptsFromHangers(role);
              role.rev = (role.rev || 0) + 1;
            }
          }
        }
        store.paletteSchemaRev = 1;
        await save(store);
        if (applyRedraw && count > 0 && !isDestroyed && chatKey === currentKey()) scheduleSync(80, '旧版衣架按新版配色重做', false);
        return { ok: true, count, store: createChatStore(chatKey, store) };
      });
    }

    function markUnlockedNonBaseDirty(role, onlyHangerKey = '') {
      if (!role?.hangers) return 0;
      let count = 0;
      for (const [hk, h] of Object.entries(role.hangers)) {
        if (hk === 'base' || !h) continue;
        if (onlyHangerKey && hk !== onlyHangerKey) continue;
        const ls = hk === 'theme:swimsuit' ? 'swimsuit' : hk;
        if (role.lockedSlots?.[hk] || role.lockedSlots?.[ls]) continue;
        if (h.upper || h.lower || h.details) {
          h.dirty = true;
          count++;
        }
      }
      if (count > 0) WardrobeSnapshots.syncLegacyPromptsFromHangers(role);
      return count;
    }

    function setGlobalPaletteColors(primary, secondary, chatKey = currentKey()) {
      return serial(async () => {
        const store = await load(chatKey);
        const np = primary !== undefined ? WardrobeThemes.sanitizeColorVal(primary) : store.globalPrimaryColor;
        const ns = secondary !== undefined ? WardrobeThemes.sanitizeColorVal(secondary) : store.globalSecondaryColor;
        const changed = np !== store.globalPrimaryColor || ns !== store.globalSecondaryColor;
        store.globalPrimaryColor = np;
        store.globalSecondaryColor = ns;
        let dirtyCount = 0;
        if (changed) {
          for (const role of Object.values(store.roles || {})) {
            if (!role || role.diyPrimaryColor || role.diySecondaryColor) continue;
            const d = markUnlockedNonBaseDirty(role);
            if (d > 0) { role.rev = (role.rev || 0) + 1; dirtyCount += d; }
          }
          await save(store);
          if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '全局改造配色更新', false);
        }
        return { ok: true, changed, dirtyCount, store: createChatStore(chatKey, store) };
      });
    }

    function setRolePaletteOrSubType(roleName, { primary, secondary, hangerKey, subType } = {}, chatKey = currentKey()) {
      if (!safeKey(roleName)) return Promise.resolve({ ok: false });
      return serial(async () => {
        const store = await load(chatKey);
        const role = store.roles[roleName] || createRole();
        let colorChanged = false, subChanged = false, hkNorm = '';
        if (primary !== undefined) {
          const np = WardrobeThemes.sanitizeColorVal(primary);
          if (np !== (role.diyPrimaryColor || '')) { role.diyPrimaryColor = np; colorChanged = true; }
        }
        if (secondary !== undefined) {
          const ns = WardrobeThemes.sanitizeColorVal(secondary);
          if (ns !== (role.diySecondaryColor || '')) { role.diySecondaryColor = ns; colorChanged = true; }
        }
        if (hangerKey && subType !== undefined) {
          hkNorm = WardrobeThemes.normalizeHangerKey(hangerKey);
          if (hkNorm && hkNorm !== 'base') {
            const st = WardrobeThemes.normalizeSubType(subType);
            role.diySubTypes ||= {};
            const prev = role.diySubTypes[hkNorm] || '';
            if (st !== prev) {
              if (st) role.diySubTypes[hkNorm] = st;
              else delete role.diySubTypes[hkNorm];
              subChanged = true;
            }
          }
        }
        let dirtyCount = 0;
        if (colorChanged) dirtyCount += markUnlockedNonBaseDirty(role);
        else if (subChanged && hkNorm) dirtyCount += markUnlockedNonBaseDirty(role, hkNorm);
        if (colorChanged || subChanged) {
          role.rev = (role.rev || 0) + 1;
          store.roles[roleName] = role;
          await save(store);
          if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '单人改造配色/版型更新', false);
        }
        return { ok: true, changed: colorChanged || subChanged, dirtyCount, store: createChatStore(chatKey, store) };
      });
    }

    function redrawAllUnlockedNonBaseHangers(chatKey = currentKey()) {
      return serial(async () => {
        const store = await load(chatKey);
        let count = 0;
        for (const role of Object.values(store.roles || {})) {
          if (!role?.hangers) continue;
          let touched = false;
          for (const [hk, h] of Object.entries(role.hangers)) {
            if (hk === 'base' || !h) continue;
            const ls = hk === 'theme:swimsuit' ? 'swimsuit' : hk;
            if (role.lockedSlots?.[hk] || role.lockedSlots?.[ls]) continue;
            if (h.upper || h.lower || h.details) {
              h.dirty = true;
              touched = true;
              count++;
            }
          }
          if (touched) {
            WardrobeSnapshots.syncLegacyPromptsFromHangers(role);
            role.rev = (role.rev || 0) + 1;
          }
        }
        if (count > 0) {
          await save(store);
          if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '重刷未锁改造衣架', false);
        }
        return { ok: true, count, store: createChatStore(chatKey, store) };
      });
    }

    function resolveEffectiveGlobalMode(store, fbMode = '', fbGender = '') {
      const p = typeof DirectorBridge !== 'undefined' ? DirectorBridge.getWardrobeSettings() : { wardrobeMode: '原装', wardrobeGender: '仅女角' };
      return {
        rawMode: store?.globalHangerMode || fbMode || p.wardrobeMode || '原装',
        gender: store?.globalWardrobeGender || fbGender || p.wardrobeGender || '仅女角',
      };
    }

    function mapModeToHangerAndEffective(rawMode) {
      const m = String(rawMode || '').trim();
      if (!m || m === '原装' || m === 'original' || m === 'base') return { effectiveMode: 'original', hangerKey: 'base' };
      if (m === '内衣走光' || m === 'lingerie_peek') return { effectiveMode: 'lingerie_peek', hangerKey: 'lingerie_peek' };
      if (m === '色气暴改' || m === 'erotic') return { effectiveMode: 'erotic', hangerKey: 'erotic' };
      if (m === '直球走光' || m === 'direct_peek') return { effectiveMode: 'direct_peek', hangerKey: 'erotic' };
      if (m === '泳装' || m === 'swimsuit' || m === 'theme:swimsuit') return { effectiveMode: 'theme:swimsuit', hangerKey: 'theme:swimsuit' };
      const hk = WardrobeThemes.normalizeHangerKey(m);
      return hk && hk.startsWith('theme:') ? { effectiveMode: hk, hangerKey: hk } : { effectiveMode: 'original', hangerKey: 'base' };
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

    const isPinned = hit => Boolean(hit.pinned || cfg.pinnedIds.includes(hit.cid));
    const matchKey = (name, hit) => JSON.stringify([name, hit.wtag || workAt(hit.idx), hit.cid]);
    const customHit = hit => hit.viaWardrobeCanon || hit.idx >= baseRecordCount || trackedOverriddenBaseIdxs.has(hit.idx);
    function isMuted(store, hit) {
      const name = hitName(hit, store), role = store.roles?.[name];
      if (isPinned(hit) || customHit(hit)) return false;
      if (role?.castStatus === 'canon' && role.boundCanonCid) return Boolean(hit.cid && hit.cid !== role.boundCanonCid);
      if (role?.identityMode === 'fanwork' || role?.castStatus === 'canon') return false;
      return ['oc', 'cos_oc'].includes(role?.identityMode) || store.mutedGreenlightNames?.[name] === true || !!store.blockedMatches?.[matchKey(name, hit)];
    }

    function rememberHits(key, info) {
      hitHistory.delete(key); hitHistory.set(key, info);
      if (hitHistory.size > CHAT_LIMIT) hitHistory.delete(hitHistory.keys().next().value);
    }

    function classifyHits(store, rawHits, dna, traits) {
      const hits = [], mutedHits = [], dnaNames = dnaNameIndex(dna);
      const info = hitHistory.get(store.chatKey) || { wild: new Set() };
      let changed = false;
      for (const hit of rawHits) {
        const name = hitName(hit, store, dnaNames), role = store.roles[name];
        const protectedHit = isPinned(hit) || customHit(hit) || role?.identityMode === 'fanwork' || role?.castStatus === 'canon' ||
          (dnaHasFanworkIp(dna?.[name]) && !['oc', 'cos_oc'].includes(role?.identityMode));
        const key = matchKey(name, hit);
        let evidence = '';
        if (safeKey(name) && !protectedHit) {
          info.wild.delete(name); info.wild.add(name);
          if (info.wild.size > WILD_NAME_LIMIT) info.wild.delete(info.wild.values().next().value);
          const hints = traits?.get(name) || getRoleTraitHints(role, dna?.[name]);
          const a = hints.genderMask | (hints.primaryHairBit ?? CastingMatch.primary(hints.hairMask)) | hints.eyeMask;
          const b = traitAt(idToIdx.get(hit.cid) ?? hit.idx);
          if (((a & 3) && (b & 3) && !(a & b & 3)) || ((a & HAIR_MASK) && (b & HAIR_MASK) && !(a & b & HAIR_MASK)) || ((a & EYE_MASK) && (b & EYE_MASK) && !(a & b & EYE_MASK))) {
            evidence = a + '/' + b;
          }
        }
        if (store.restoredMatches[key] && store.restoredMatches[key] !== evidence) { delete store.restoredMatches[key]; changed = true; }
        if (evidence && store.restoredMatches[key] !== evidence && store.blockedMatches[key] !== evidence) { store.blockedMatches[key] = evidence; changed = true; }
        else if (!evidence && store.blockedMatches[key]) { delete store.blockedMatches[key]; changed = true; }
        const named = { ...hit, roleName: name };
        (isMuted(store, named) ? mutedHits : hits).push(named);
      }
      info.hits = hits; info.muted = mutedHits;
      rememberHits(store.chatKey, info);
      return { hits, mutedHits, changed };
    }

    function filterGreenlightHits(chatKey, rawHits, dna = readChatu8DnaRecords(), floors) {
      return serial(async () => {
        const store = await load(chatKey);
        const traits = rawHits.length && floors?.length ? detectPresentAndNewRoles(store, '', floors, rawHits, dna).traits : null;
        const { hits, mutedHits, changed } = classifyHits(store, rawHits, dna, traits);
        if (changed) await save(store);
        return { hits, mutedHits };
      });
    }

    function buildCastingExclusionSets(store, currentGreenlightHits = []) {
      const usedCids = new Set(cfg.pinnedIds), activeCanonWorkTags = new Set();
      for (const role of Object.values(store.roles || {})) {
        for (const cid of [role.boundCanonCid, role.castingPrimaryCid]) if (cid) usedCids.add(cid);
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

    const recentHits = key => { const i = hitHistory.get(key); return i ? [...i.hits, ...i.muted] : []; };
    const matchesTraits = (trait, { genderMask, hairMask, eyeMask, strict = cfg.wardrobeStrictHairEye !== false }) =>
      (!genderMask || (trait & 3) === genderMask) && (!hairMask || (strict ? (trait & HAIR_MASK) === hairMask : !!(trait & hairMask))) && (!eyeMask || !strict || (trait & EYE_MASK) === eyeMask);
    const skinMismatch = (role, hints) => { const idx = idToIdx.get(role.castingPrimaryCid); return role.castStatus === 'bound' && idx !== undefined && !matchesTraits(traitAt(idx), { ...hints, strict: true }); };

    function recommend(store, options) {
      const excluded = buildCastingExclusionSets(store, options.greenlightHits || recentHits(store.chatKey));
      const seed = fnv1a32([store.chatKey, options.seedKey, options.rerollNonce || 0].join('/'));
      const f = options.ignoreStoreFilter ? {} : (store.castingFilter || {});
      const rejected = (options.seedKey && store.rejectedFaces?.[options.seedKey]) || [];
      return CastingMatch.recommend({
        role: { keepSkinTraits: options.keepSkinTraits }, ...options,
        includeCats: options.includeCats ?? f.includeCats, excludeCats: options.excludeCats ?? f.excludeCats,
        includeWorks: options.includeWorks ?? f.includeWorks, excludeWorks: options.excludeWorks ?? f.excludeWorks,
        minPosts: options.minPosts !== undefined ? options.minPosts : (f.minPosts || undefined),
        maxPosts: options.maxPosts !== undefined ? options.maxPosts : (f.maxPosts || undefined),
        excluded: [...(options.excluded || []), ...rejected],
      }, { ...excluded, seed, recent: recentCastLru });
    }
    const recommendFaces = async (options = {}) => recommend(options.chatStore || await loadChatStore(options.chatKey), options);
    async function sampleCastingCandidates(options = {}) {
      const limit = clampInt(options.limit, 8, 12, 10);
      const { exact, near } = await recommendFaces({ ...options, limit });
      return exact.concat(near).slice(0, limit);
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
        if (w.wtag) { const cn = w.cnLabel || w.origLabel || w.wtag, id = addW(w.wtag, cn, w.origLabel, w.sub, w.searchStr); sorted.push({ wtag: w.wtag, cnLabel: cn, sub: w.sub || '', count: w.count || 0, _search: dict[id].search }); }
        addCat(w.sub, w.cat, w.count);
      }
      const needFb = !buckets.size;
      if (packWorkMeta) for (const [wt, wm] of Object.entries(packWorkMeta)) if (Array.isArray(wm)) { addW(wt, wm[3], '', wm[1]); if (needFb) addCat(wm[1], wm[0], 0); }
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
      for (const w of cachedSortedWorks) if (w._search.includes(kw) && out.push(w) >= maxN) break;
      return out;
    }
    const updateCastingFilter = (patch = {}, chatKey = currentKey()) => serial(async () => {
      const store = await load(chatKey);
      store.castingFilter = normalizeCastingFilter({ ...store.castingFilter, ...patch });
      await save(store);
      return createChatStore(chatKey, store);
    });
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
      const trait = traitAt(idToIdx.get(canonCid)), reserved = [...hits, { cid: canonCid, pinned: true }];
      for (const [name, role] of Object.entries(store.roles)) {
        if (!role.castingPrimaryCid || role.skinSource === 'manual' || person(role.castingPrimaryCid) !== person(canonCid)) continue;
        const hints = auditionHints(name, role, dna?.[name]);
        hints.genderMask ||= trait & 3;
        hints.primaryHairBit ||= CastingMatch.primary(trait);
        const choice = cfg.wardrobeAutoAudition && CastingMatch.canMatch(hints) && (await recommend(store, {
          ...hints, greenlightHits: reserved, role, seedKey: name, rerollNonce: ++role.rerollNonce, limit: 1, approximate: false,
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

    const evictCollidingOcSkinsWhenCanonArrives = (chatKey, canonCid) => serial(async () => {
      const store = await load(chatKey);
      const evicted = await evict(store, canonCid, recentHits(chatKey));
      if (evicted.length) await save(store);
      return evicted;
    });

    function recentText(scanText, floors) {
      const last = Array.isArray(floors) ? floors.filter(f => !f?.is_system).slice(-2) : [];
      const lines = last.map(f => typeof f === 'string' ? f : f?.text ?? f?.mes ?? f?.message);
      const raw = lines.some(l => typeof l === 'string') ? lines.join('\n') : String(scanText || '');
      return cleanTavernText(raw.replace(/<wardrobe_save>[\s\S]*?<\/wardrobe_save>/gi, ' '));
    }

    const UNSAFE_SPEAKER_WORD_RE = /(?:不知|知道|说道|问道|笑道|答道|喊道|暗道|心道|心想|思忖|思索|寻思|摇头|点头|转身|抬头|低头|回头|侧头|皱眉|挑眉|叹气|叹息|叹了|冷笑|苦笑|轻笑|微笑|大笑|倒吸|深吸|屏住|看着|望着|盯着|瞥了|听见|听到|觉得|感到|以为|发现|明白|意识|自己|对方|两人|众人|大家|有人|没人|少女|少年|男人|女人|女子|男子|女孩|男孩|身影|声音|目光|眼神|脸色|神色|嘴角|眉宇|语气|心头|心中|心里|脑海|耳边|眼前|身后|身旁|突然|忽然|不由|不禁|似乎|仿佛|好像|果然|竟然|居然|顿时|立刻|连忙|急忙|缓缓|慢慢|轻轻|微微|默默|静静|一边|一面|如此|这样|那样|什么|怎么|为何|多少)/;
    const UNSAFE_SPEAKER_PARTICLE_RE = /[的得地着了过把被向往从在给对朝却便就才又也都还只正再更很太真并已曾将要会能可]/;
    const isPlausibleUntaggedSpeaker = raw => {
      const s = String(raw || '').trim();
      if (!validName(s)) return false;
      const len = [...s].length;
      if (s.includes('·') ? (len < 2 || len > 9) : (len < 2 || len > 5)) return false;
      return !UNSAFE_SPEAKER_WORD_RE.test(s) && !UNSAFE_SPEAKER_PARTICLE_RE.test(s);
    };
    function prunePollutedGhostRoles(roles, dnaRecords = null) {
      if (!roles || typeof roles !== 'object') return 0;
      const ctx = stAdapter.getContext(), card = currentCard(ctx);
      const uName = String(ctx?.name1 || ctx?.userName || '').trim();
      const dnaNames = dnaNameIndex(dnaRecords);
      let pruned = 0;
      for (const [name, r] of Object.entries(roles)) {
        if (!r || isPlausibleUntaggedSpeaker(name)) continue;
        if (dnaRecords?.[name] || dnaNames.has(name) || (card?.name && name === card.name) || (uName && name === uName)) continue;
        if (r.castingPrimaryCid || r.boundCanonCid || r.skinSource === 'manual' || r.identityMode !== 'auto' || r.castStatus === 'canon' || r.castStatus === 'native_bo') continue;
        if (r.lookParts || r.basePrompt || r.eroticPrompt || r.swimsuitPrompt || Object.keys(r.hangers || {}).length > 0) continue;
        if (r.aliasText || r.genderHint || r.hairHint || r.eyeHint || (r.outfitOverride && r.outfitOverride !== 'follow') || r.lastGenAt > 0) continue;
        delete roles[name];
        pruned++;
      }
      return pruned;
    }
    const validName = name => safeKey(name) && !/^(?:系统.*|任务.*|状态栏|提示|时间|日期|地点|场景|心声|旁白|天气.*|环境|描述|章节|众人|所有人|群聊|消息|内容|对话|他|她|我|你|角色|user|char|system|assistant|narrator|\d+)$/i.test(name);
    const original = role => ['oc', 'cos_oc'].includes(role?.identityMode);
    function detectPresentAndNewRoles(store, scanText, recentFloors, greenlightHits = [], dnaRecords = null) {
      const roles = store.roles || {}, names = dnaNameIndex(dnaRecords), confirmed = new Set(), uncertain = new Set(), taggedNames = new Set();
      const ctx = stAdapter.getContext(), card = currentCard(ctx);
      const opening = !recentFloors?.length && !scanText || recentFloors?.length === 1 && Number(recentFloors[0]?.id) === 0;
      const text = recentText(scanText || (opening && ctx?.chat?.length === 1 ? ctx.chat[0].mes : ''), recentFloors);
      const register = name => { if (validName(name) && !names.has(name)) names.set(name, name); };
      for (const [name, r] of Object.entries(roles)) {
        register(name);
        if (r?.aliasText) for (const a of r.aliasText.split(/[,，、;/|\s]+/)) {
          const w = a.trim();
          if (w && [...w].length >= 2 && validName(w) && !names.has(w)) names.set(w, name);
        }
      }
      for (const hit of greenlightHits) {
        const name = hitName(hit, store, names);
        if (!original(roles[name]) && (isPinned(hit) || customHit(hit) || roles[name]?.identityMode === 'fanwork')) confirmed.add(name);
        else if (!original(roles[name]) && !isMuted(store, hit)) uncertain.add(name);
      }
      for (const m of text.matchAll(/\{([^{}\n]{1,32})\}\s*(?:[（(][^()（）\n]{0,88}[）)])?\s*(?=[「『“"：:])|【([^【】\n]{1,32})】\s*(?=[：:「『“"])/g)) {
        const n = (m[1] || m[2]).trim();
        register(n);
        const mapped = names.get(n) || n;
        if (validName(mapped)) taggedNames.add(mapped);
      }
      for (const m of text.matchAll(/(?:^|[\n。！？；，」』”「『“])\s*([\u3400-\u9fff·]{2,9}?)(?:(?:低声|轻声|小声|大声|笑着|缓缓|忽然|轻轻|冷冷|开口|转身|轻笑着|微笑着|低头|推门进来|走进来|跑进来|走过来)+道|(?:低声|轻声|小声|大声|笑着|缓缓|忽然|轻轻|冷冷|开口|转身|轻笑着|微笑着|低头|推门进来|走进来|跑进来|走过来)*?(?:说道|问道|答道|喊道|喊了一声|笑道|低语|回答|说|问)|道(?=\s*[:：]\s*[「『“"]))\s*[:：]?\s*(?=[「『“"])/g)) {
        if (isPlausibleUntaggedSpeaker(m[1])) register(m[1]);
      }
      if (validName(card.name)) register(card.name);
      const wideText = scanText && String(scanText) !== text ? `${text}\n${cleanTavernText(String(scanText).replace(/<wardrobe_save>[\s\S]*?<\/wardrobe_save>/gi, ' '))}` : text;
      const present = mentionedDnaNames(text, dnaRecords, names);
      if (wideText !== text) {
        for (const n of mentionedDnaNames(wideText, dnaRecords, names)) {
          if (own(roles, n) || dnaRecords?.[n]) present.add(n);
        }
      }
      const uName = String(ctx?.name1 || ctx?.userName || '').trim();
      const mappedUser = uName ? (names.get(uName) || (own(roles, uName) ? uName : '')) : '';
      if (mappedUser && own(roles, mappedUser) && (/你/.test(text) || (Array.isArray(recentFloors) && recentFloors.some(f => f?.role === 'user')))) present.add(mappedUser);
      if (opening && validName(card.name) && names.get(card.name)) present.add(names.get(card.name));
      const descriptions = collectDescriptions(text, names), traits = new Map(), eligibleNames = [], presentNames = [...present].filter(validName);
      for (const name of presentNames) {
        const role = roles[name], dna = dnaRecords?.[name];
        const hints = auditionHints(name, role, dna, text, { names, card, descriptions });
        if (role?.lookParts) {
          hints.genderMask ||= resolveRoleGenderBit(role, dna);
          if (!hints.hairMask) { hints.hairMask = hairMaskOf(role.lookParts.hairColor); hints.primaryHairBit ||= CastingMatch.primary(hints.hairMask); }
          hints.eyeMask ||= eyeMaskOf(role.lookParts.eyes);
          hints.hairLength ||= hairLengthOf(role.lookParts.hairStyle);
        }
        if (role?.skinSource === 'auto' && role.lastConfirmedTraits && !role.ignoreHair && !role.ignoreGender) {
          for (const field of ['genderMask', 'primaryHairBit', 'hairMask', 'eyeMask']) if (!hints[field] && !hints.ambiguous && !(field === 'eyeMask' && role.ignoreEyes) && !(field === 'primaryHairBit' && hints.hairMask)) hints[field] = role.lastConfirmedTraits[field];
        }
        traits.set(name, hints);
        if (role?.identityMode === 'fanwork' || role?.castStatus === 'canon' || !original(role) && dnaHasFanworkIp(dna)) confirmed.add(name);
        if (confirmed.has(name)) uncertain.delete(name);
        if (cfg.wardrobeAutoAudition && CastingMatch.canMatch(hints) && !confirmed.has(name) && !uncertain.has(name) && role?.skinSource !== 'manual' &&
            !role?.needsReselect && role?.castStatus !== 'native_bo' && role?.identityMode !== 'cos_oc' &&
            (!role?.castingPrimaryCid || role.skinSource === 'auto' && skinMismatch(role, hints))) eligibleNames.push(name);
      }
      if (presentNames.length && store?.chatKey && store.chatKey === currentKey()) lastPresent = { chatKey: store.chatKey, names: presentNames.slice() };
      return { presentNames, eligibleNames, pendingNames: eligibleNames, traits, confirmed, uncertain, taggedNames, text, card, names, descriptions };
    }

    const misses = new Set();
    let postsForMisses;
    async function auditionGroups(store, names, traits, hits, lines) {
      const candidates = {}, rules = {}, meta = {}, pools = new Map(), keys = new Map();
      if (!names.length) return { candidates, rules, meta };
      if (postsForMisses !== recordPosts) { misses.clear(); postsForMisses = recordPosts; }
      const occupied = buildCastingExclusionSets(store, hits);
      const context = JSON.stringify([store.chatKey, indexVersion, diyRevision, cfg.wardrobeRange, cfg.wardrobeMinPosts, cfg.wardrobeMinPostsExplicit,
        cfg.blockedIds, store.castingFilter, [...occupied.usedCids], [...occupied.activeCanonWorkTags], CastingMatch.progress.pending]);
      for (const name of names) {
        const role = store.roles[name], hints = traits.get(name);
        const key = JSON.stringify([context, name, hints, role.rerollNonce, store.rejectedFaces?.[name] || []]);
        if (misses.has(key)) { keys.set(name, key); continue; }
        const pool = await recommend(store, { ...hints, role, seedKey: name, rerollNonce: role.rerollNonce, greenlightHits: hits, limit: Math.max(10, names.length), approximate: false });
        if (pool.exact.length) pools.set(name, pool.exact);
        else if (!pool.incomplete && CastingMatch.progress.ready) keys.set(name, key);
      }
      const assigned = CastingMatch.assign(pools), used = new Set([...assigned.values()].map(i => person(i.cid)));
      for (const name of names) {
        const role = store.roles[name], item = assigned.get(name);
        if (!item) {
          role.castReason = keys.has(name) || pools.has(name) || role.castReason === 'no_match' ? 'no_match' : 'retry';
          if (keys.has(name)) { if (misses.size >= 96) misses.delete(misses.keys().next().value); misses.add(keys.get(name)); }
          continue;
        }
        if (role.castingPrimaryCid && role.castingPrimaryCid !== item.cid) role.previousFace = role.castingPrimaryCid;
        const { genderMask, hairMask, primaryHairBit, eyeMask } = traits.get(name);
        Object.assign(role, { castStatus: 'bound', castingPrimaryCid: item.cid, skinSource: 'auto', castReason: '', rev: role.rev + 1,
          skinMetaSnap: normalizeSkinMetaSnap({ cid: item.cid, ctag: item.ctag, wtag: item.wtag, tags: item.tags, trait: item.trait }),
          lastConfirmedTraits: { genderMask, hairMask, primaryHairBit, eyeMask } });
        captureRoleBoundFormAndHeadHash(name, role);
      }
      let remaining = 10;
      if (assigned.size) lines.push('【🎬新角色纯骨相试镜池】仅可用该人物本组编号回传 @cast|角色名|C编号，不合适填 none。');
      for (const [pos, [name, item]] of [...assigned].entries()) {
        if (!remaining) break;
        const count = Math.ceil(remaining / (assigned.size - pos)), codes = [];
        lines.push('仅供「' + name + '」选择');
        for (const choice of [item, ...pools.get(name)]) {
          if (codes.length && used.has(person(choice.cid))) continue;
          const code = 'C' + String(11 - remaining--).padStart(2, '0');
          codes.push(code);
          candidates[code] = choice.cid;
          meta[code] = { cid: choice.cid, ctag: choice.ctag, wtag: choice.wtag, trait: choice.trait };
          used.add(person(choice.cid));
          lines.push(choice.line.replace(/^#C\d+/, '#' + code));
          if (codes.length === count) break;
        }
        rules[name] = codes.join(' ');
      }
      return { candidates, rules, meta };
    }

    function captureRoleBoundFormAndHeadHash(roleName, role, dnaRec = null) {
      const apiRole = WardrobeDnaBridge.getDnaRole(roleName);
      if (apiRole) {
        role.castingBoundForm = apiRole.formName || '';
        role.castingBoundHeadHash = WardrobeDnaBridge.computeHeadAppearanceHash(apiRole);
      } else if (dnaRec) {
        role.castingBoundForm = dnaForm(dnaRec['姓名'] || roleName).form || '';
        role.castingBoundHeadHash = WardrobeDnaBridge.computeHeadAppearanceHash(dnaRec);
      }
    }

    function outfitChoice(role, isCanon, dna, mode, gender, trait) {
      const override = role?.outfitOverride || 'follow';
      const genderBit = resolveRoleGenderBit(role, dna, trait);
      const applies = gender === '男女全员' || genderBit === (gender === '仅男角' ? 2 : 1);
      const gm = mapModeToHangerAndEffective(mode), globalIsTheme = WardrobeThemes.isThemeHanger(gm.hangerKey);
      const om = override !== 'follow' ? mapModeToHangerAndEffective(override) : null;
      const protect = override === 'original' || override === 'base' || (override === 'follow' && isCanon && cfg.wardrobeProtectCanonOutfit && !globalIsTheme);
      const effectiveMode = protect ? 'original' : om ? om.effectiveMode : (globalIsTheme || applies) ? gm.effectiveMode : 'original';
      const hangerKey = effectiveMode === 'original' ? 'base'
        : effectiveMode === 'lingerie_peek' ? 'lingerie_peek'
        : (effectiveMode === 'erotic' || effectiveMode === 'direct_peek') ? 'erotic'
        : WardrobeThemes.normalizeHangerKey(effectiveMode) || 'base';
      return { effectiveMode, hangerKey, slot: hangerKey === 'theme:swimsuit' ? 'swimsuit' : hangerKey, protect, genderBit };
    }

    function getRoleHangerPromptAndState(role, hk, slot) {
      const h = role?.hangers?.[hk];
      const prompt = WardrobeSnapshots.formatThreePartOutfit(h) || (slot && role?.[slot + 'Prompt']) || '';
      const dirty = Boolean(h ? h.dirty : (slot && role?.[slot + 'Dirty']));
      const locked = Boolean(role?.lockedSlots?.[hk] || (slot && role?.lockedSlots?.[slot]));
      return { hanger: h || (prompt ? WardrobeSnapshots.parseThreePartOutfit(prompt, { dirty }) : null), prompt, dirty, locked };
    }

    const computeRoleStoryGarmentHash = (role, dnaRec) => computeCoarseGarmentHash(dnaRec) || WardrobeSnapshots.computeLocalBaseHash(role?.hangers?.base);

    function refreshStoryLinkedDirtyIfNeeded(role, dnaRec) {
      const curHash = computeRoleStoryGarmentHash(role, dnaRec);
      if (!curHash) return false;
      let touched = false;
      for (const hk of ['lingerie_peek', 'erotic']) {
        const h = role.hangers?.[hk];
        if (h && (h.upper || h.lower || h.details) && !role.lockedSlots?.[hk] && !h.dirty) {
          const boundHash = h.dnaHash || (hk === 'erotic' ? role.eroticBaseHash : '') || role.storyDnaHash;
          if (boundHash && boundHash !== curHash) {
            h.dirty = true;
            if (hk === 'erotic') role.eroticDirty = true;
            touched = true;
          }
        }
      }
      if (role.storyDnaHash !== curHash) { role.storyDnaHash = curHash; touched = true; }
      return touched;
    }

    const actorCid = role => role.boundCanonCid || role.castingPrimaryCid;
    function faceFor(role, hints, skin, canon, conflict = false) {
      const suspended = !canon && role.skinSource !== 'manual' && role.castingPrimaryCid &&
        (conflict || !skin || skin.unverified || CastingMatch.grade(hints, skin, false) === null);
      return { ...buildFacePlan(canon ? { ...role, identityMode: 'fanwork' } : role, hints, suspended ? {} : skin), suspended: !!suspended };
    }

    function resolveSyncSkinPositive(role, isCanon, dnaRec = null, roleName = '') {
      const cid = isCanon ? role.boundCanonCid : role.castingPrimaryCid;
      if (!cid) return '';
      const ck = `${role.identityMode}:${role.faceWeight || 0}:${cid}:${(role.cancelledUc || []).join(',')}`;
      if (skinPlanCache.has(ck)) return skinPlanCache.get(ck);
      const snap = role.skinMetaSnap?.cid === cid ? role.skinMetaSnap : null;
      const idx = idToIdx.get(cid), rec = idx !== undefined ? records[idx] : null;
      const tags = snap?.ctag ? { ctag: snap.ctag, wtag: snap.wtag } : (idx !== undefined ? identityTags(idx, rec?.[3] || '') : { ctag: '', wtag: '' });
      if (!tags.ctag) return isCanon ? String(cid) : '';
      const skinObj = snap?.tags?.length ? snap : { cid, ctag: tags.ctag, wtag: tags.wtag, tags: rec?.[3] || '' };
      return buildFacePlan(isCanon ? { ...role, identityMode: 'fanwork' } : role, auditionHints(roleName, role, dnaRec), skinObj, { forDnaFanwork: true }).positive || '';
    }

    function resolveFloorContinuityPlan(chatKey = currentKey(), rawTargetFloorId = null, modeOverride = '', genderOverride = '') {
      const store = cache.get(chatKey);
      if (!store) return null;
      const ctx = stAdapter.getContext();
      const latestAiFloorId = Math.max(
        WardrobeSnapshots.detectLatestAiFloorId(ctx),
        Number.isInteger(store.latestSceneFloorId) ? store.latestSceneFloorId : 0,
        ...Object.keys(store.floorSnapshots || {}).map(Number).filter(Number.isFinite)
      );
      const parsedTarget = toFloor(rawTargetFloorId);
      const hasTarget = parsedTarget !== null;
      const targetFloorId = hasTarget ? parsedTarget : latestAiFloorId;
      const isHistoricalReroll = hasTarget && targetFloorId < latestAiFloorId;
      const snapMatch = WardrobeSnapshots.findNearestSnapshotAtOrBefore(store.floorSnapshots, targetFloorId);
      const isSameLatestReroll = hasTarget && !isHistoricalReroll && Boolean(snapMatch?.exact);
      const modeState = isHistoricalReroll ? 'historical_reroll' : (isSameLatestReroll ? 'same_floor_reroll' : 'advance_latest');

      const dnaApi = WardrobeDnaBridge.getDnaApi(), dnaRecords = readChatu8DnaRecords(ctx);
      const { rawMode, gender } = resolveEffectiveGlobalMode(store, modeOverride, genderOverride);
      const effMode = modeOverride || rawMode, effGender = genderOverride || gender;
      const scenePrompt = (isHistoricalReroll || isSameLatestReroll) && snapMatch?.snapshot?.scene
        ? snapMatch.snapshot.scene : (store.latestScenePrompt || '');

      const rolesPlan = {};
      for (const [name, role] of Object.entries(store.roles || {})) {
        const base = dnaForm(name).base;
        const dnaRec = dnaRecords?.[name] || dnaRecords?.[base] || WardrobeDnaBridge.getDnaRole(name, dnaApi)?.fields || null;
        const isCanon = role.identityMode === 'fanwork' || role.castStatus === 'canon' || (!original(role) && dnaHasFanworkIp(dnaRec));
        const choice = outfitChoice(role, isCanon, dnaRec, effMode, effGender, traitAt(idToIdx.get(actorCid(role))));
        const snapRoles = snapMatch?.snapshot?.roles || {};
        const snapRole = snapRoles[name] || snapRoles[base] || Object.entries(snapRoles).find(([sk]) => dnaForm(sk).base === base)?.[1];
        let activeHangerKey = choice.hangerKey, lockedHanger = null, propPrompt = '', clearProp = false;

        if (isHistoricalReroll) {
          if (snapRole) {
            activeHangerKey = snapRole.hangerKey || activeHangerKey;
            lockedHanger = snapRole.outfit || role.hangers?.[activeHangerKey] || null;
            propPrompt = snapRole.propPrompt && snapRole.propPrompt !== 'none' ? snapRole.propPrompt : '';
            clearProp = !propPrompt;
          } else {
            const st = getRoleHangerPromptAndState(role, activeHangerKey, choice.slot);
            lockedHanger = st.hanger && !st.dirty ? st.hanger : null;
          }
        } else if (isSameLatestReroll) {
          if (snapRole && snapRole.hangerKey === choice.hangerKey && snapRole.outfit && !role.hangers?.[choice.hangerKey]?.dirty) {
            lockedHanger = snapRole.outfit;
          } else {
            const st = getRoleHangerPromptAndState(role, choice.hangerKey, choice.slot);
            lockedHanger = st.hanger && (st.locked || !st.dirty) ? st.hanger : null;
          }
          propPrompt = snapRole?.propPrompt && snapRole.propPrompt !== 'none'
            ? snapRole.propPrompt : WardrobeSnapshots.resolveCarryOverProp(role, targetFloorId, store.latestSceneFloorId);
          clearProp = !propPrompt;
        } else {
          const st = getRoleHangerPromptAndState(role, choice.hangerKey, choice.slot);
          lockedHanger = st.hanger && (st.locked || !st.dirty) ? st.hanger : null;
          propPrompt = WardrobeSnapshots.resolveCarryOverProp(role, targetFloorId, store.latestSceneFloorId);
          clearProp = !propPrompt && Boolean(WardrobeDnaBridge.getDnaRole(name, dnaApi)?.parts?.roleProps || role.lastPropPrompt);
        }

        const hasLockedSkin = Boolean(!isCanon && role.castingPrimaryCid && role.castStatus === 'bound');
        const roleHints = getRoleTraitHints(role, dnaRec);
        const fallbackHairColor = role.lookParts?.hairColor || CastingMatch.maskToHairTag(roleHints.hairMask, CastingMatch.toneOf(role.hairHint));
        const fallbackHairStyle = role.lookParts?.hairStyle || CastingMatch.maskToStyleTag(role.hairLengthHint || '', role.hairStyleHint && role.hairStyleHint !== 'ignore' ? Number(role.hairStyleHint) : 0);
        const fallbackEyes = role.lookParts?.eyes || CastingMatch.maskToEyeTag(roleHints.eyeMask);
        const skinIdx = hasLockedSkin ? idToIdx.get(role.castingPrimaryCid) : undefined;
        const skinSnap = hasLockedSkin
          ? ((role.skinMetaSnap?.cid === role.castingPrimaryCid ? role.skinMetaSnap : null) || CastingMatch.getCachedSkin?.(role.castingPrimaryCid) || (skinIdx !== undefined && records[skinIdx]?.[3] ? { tags: records[skinIdx][3], trait: traitAt(skinIdx) } : null))
          : null;
        const { actorEyes, actorHairColor } = hasLockedSkin ? CastingMatch.extractActorEyeAndHairTags(skinSnap, skinIdx !== undefined ? traitAt(skinIdx) : 0) : { actorEyes: '', actorHairColor: '' };
        rolesPlan[name] = {
          hangerKey: activeHangerKey, effectiveMode: choice.effectiveMode, protect: choice.protect, genderBit: choice.genderBit,
          isCanon, canonFanworkPrompt: isCanon && (role.boundCanonCid || role.canonTag) ? (role.canonTag || resolveSyncSkinPositive(role, true, dnaRec, name)) : '',
          hasLockedSkin, skinFanworkPrompt: hasLockedSkin ? resolveSyncSkinPositive(role, false, dnaRec, name) : '',
          castingBoundForm: role.castingBoundForm, castingBoundHeadHash: role.castingBoundHeadHash,
          keepOcEyes: Boolean(role.keepOcEyes), keepOcHairStyle: role.keepOcHairStyle !== false, keepOcHairColor: Boolean(role.keepOcHairColor),
          fallbackEyes, fallbackHairColor, fallbackHairStyle, actorEyes, actorHairColor,
          lockedHanger: lockedHanger && (lockedHanger.upper || lockedHanger.lower || lockedHanger.details)
            ? { upper: lockedHanger.upper || '', lower: lockedHanger.lower || '', details: lockedHanger.details || '' } : null,
          propPrompt, clearProp,
        };
        if (base && base !== name && (!rolesPlan[base] || (isHistoricalReroll && snapRoles[name]))) rolesPlan[base] = rolesPlan[name];
      }
      return {
        chatKey, targetFloorId, latestAiFloorId, modeState, isHistoricalReroll, isSameLatestReroll,
        scenePrompt, activeDnaForms: snapMatch?.snapshot?.activeDnaForms || {}, roles: rolesPlan,
      };
    }
    WardrobeDnaBridge.setContinuityPlanResolver(resolveFloorContinuityPlan);

    function isRoleFormAppearanceChanged(roleName, role, dnaRec = null) {
      if (!role?.castingPrimaryCid || role.castingBoundForm === undefined || !role.castingBoundHeadHash) return false;
      const apiRole = WardrobeDnaBridge.getDnaRole(roleName);
      const curForm = apiRole ? (apiRole.formName || '') : (dnaRec ? dnaForm(dnaRec['姓名'] || roleName).form : '');
      if (curForm === role.castingBoundForm) return false;
      const curHash = WardrobeDnaBridge.computeHeadAppearanceHash(apiRole || dnaRec);
      return Boolean(curHash && curHash !== role.castingBoundHeadHash);
    }

    function buildPrototypeColorReference(role, dnaRec = null, skin = null, hints = null, grounding = null) {
      const baseLocal = WardrobeSnapshots.formatThreePartOutfit(role?.hangers?.base);
      const dnaClothKeys = ['上半身服装', '下半身服装', '衣服小细节', '当前衣着/装扮', '服装DNA', '上半身服装串', '下半身服装串'];
      const baseDna = !baseLocal && dnaRec
        ? [...new Set(dnaClothKeys.map(k => String(dnaRec[k] || '').trim()).filter(v => v && !/^(?:none|无|-)$/i.test(v)))].join('; ')
        : '';
      const baseStr = baseLocal || baseDna;
      const outfitTags = Array.isArray(skin?.outfitTags) && skin.outfitTags.length
        ? skin.outfitTags.filter(Boolean).slice(0, 6)
        : (Array.isArray(role?.skinMetaSnap?.outfitTags) ? role.skinMetaSnap.outfitTags.filter(Boolean).slice(0, 6) : []);
      const hairEyeParts = [
        role?.lookParts?.hairColor || CastingMatch.maskToHairTag(hints?.primaryHairBit || hints?.hairMask || hairMaskOf(role?.hairHint), hints?.hairTone),
        role?.lookParts?.eyes || CastingMatch.maskToEyeTag(hints?.eyeMask || eyeMaskOf(role?.eyeHint)),
      ].filter(Boolean);
      const hairEye = hairEyeParts.join(', ');
      if (baseStr) {
        const extra = outfitTags.length ? `；原作常服参考(${outfitTags.join(', ')})` : '';
        return `【📌原衣底档参考(须100%继承其主副色、面料及衣身标志印花/涂鸦图案/格纹刺绣与头颈配饰${extra})：${baseStr}】`;
      }
      if (outfitTags.length) {
        return `【🎨原型衣服与外貌配色参考：原作常服(${outfitTags.join(', ')})${hairEye ? `；发瞳(${hairEye})` : ''}——请据此自主提炼最贴合该角色印象的主色+副色，严禁被场景环境光带偏成无关冷灰银蓝】`;
      }
      const ex = grounding?.excerpt ? `；原设(${grounding.excerpt.slice(0, 80)})` : '';
      if (hairEye || ex) {
        return `【🎨原型气质配色参考：${hairEye ? `发瞳(${hairEye})` : '原创角色'}${ex}——请据此自主提炼最衬本角色的主色+副色，避免与同框他人雷同】`;
      }
      return '';
    }

    function buildStandaloneOutfitRelayDirective(roleName, role, choice, planRole, dnaActiveForRole, planNegative = '', grounding = null, hasExistingBase = false, allowLegacyBaseTodo = false, dnaRec = null, styleCtx = null) {
      const { hangerKey, slot, effectiveMode, protect, genderBit } = choice;
      const st = getRoleHangerPromptAndState(role, hangerKey, slot);
      const lockedHanger = planRole?.lockedHanger || (st.hanger && (st.locked || !st.dirty) ? st.hanger : null);
      const formattedLocked = WardrobeSnapshots.formatThreePartOutfit(lockedHanger);
      const tierFlag = effectiveMode === 'direct_peek' ? '[💋档2·真空直球走光]'
        : effectiveMode === 'erotic' ? '[🔥档1·真空擦边走光]'
        : effectiveMode === 'lingerie_peek' ? '[🎀内衣走光]' : '';
      const autoArchiveOn = cfg.wardrobeLockBaseWhenNoDna !== false;
      const needDesign = hangerKey !== 'base' && (!formattedLocked || st.dirty);
      const refNote = needDesign ? buildPrototypeColorReference(role, dnaRec, styleCtx?.skin, styleCtx?.hints, grounding) : '';
      const todoOpts = needDesign ? {
        subType: styleCtx?.subType || '',
        colorDirective: WardrobeThemes.buildColorDirective({
          primary: styleCtx?.primaryColor || '',
          secondary: styleCtx?.secondaryColor || '',
          refNote,
          avoidColors: styleCtx?.avoidColors || [],
          prevColorLabel: styleCtx?.prevColorLabel || '',
          dupSubType: Boolean(styleCtx?.dupSubType),
          isPeek: hangerKey === 'lingerie_peek' || hangerKey === 'erotic',
        }),
      } : null;

      if (dnaActiveForRole) {
        const dnaFlags = [protect ? '🛡️锁原装' : '', tierFlag].filter(Boolean);
        if (needDesign) {
          dnaFlags.push(WardrobeThemes.buildHangerTodoLine(roleName, hangerKey, genderBit, planNegative, todoOpts));
          return dnaFlags.join(' ');
        }
        if (planNegative) dnaFlags.push('uc:' + planNegative);
        return dnaFlags.join(' ');
      }

      const flags = [protect ? '🛡️锁原装' : '', tierFlag, st.locked ? '🔒焊死定妆' : ''].filter(Boolean);
      const needNewLook = Boolean(autoArchiveOn && !choice.isCanon && !hasExistingBase && !role.lookParts && grounding?.grounded);
      if (needNewLook) {
        const ex = grounding.excerpt ? ` 【📖原设摘录：${grounding.excerpt}】` : '';
        flags.push(`[📌待锁首套原装] 【🧬待建外貌档】${roleName} @need_look_save=1 @need_wardrobe_save=base${ex}`);
      }

      if (formattedLocked && (st.locked || !st.dirty)) {
        const slotLbl = hangerKey === 'theme:swimsuit' && !lockedHanger?.lower && !lockedHanger?.details ? 'swimsuit' : hangerKey;
        flags.push(`[👗衣柜已锁定(${slotLbl})] ${formattedLocked}`);
      } else if (hangerKey !== 'base') {
        if (hangerKey === 'theme:swimsuit') flags.push(`[👙待定妆泳装] ${WardrobeThemes.buildHangerTodoLine(roleName, hangerKey, genderBit, '', todoOpts)}`);
        else if (hangerKey === 'erotic') flags.push(`[${effectiveMode === 'direct_peek' ? '💋待定妆直球走光' : '🔥待定妆暴改'}] ${WardrobeThemes.buildHangerTodoLine(roleName, 'erotic', genderBit, '', todoOpts)}`);
        else flags.push(WardrobeThemes.buildHangerTodoLine(roleName, hangerKey, genderBit, '', todoOpts));
      } else if (!needNewLook && (st.dirty || (!choice.isCanon && !hasExistingBase && autoArchiveOn && (grounding?.grounded || allowLegacyBaseTodo)))) {
        flags.push(`[📌待锁首套原装] @need_wardrobe_save=base（回传：@save|${roleName}|base|上装; 下装; 细节|base,主色+副色）`);
      }
      return flags.join(' ');
    }

    function buildKeepOcSummary(role, dnaApiRole, dnaRec = null, hints = null) {
      const h = dnaApiRole?.parts?.head || {}, lp = role?.lookParts || {}, kept = [];
      const rawHead = String(dnaApiRole?.fields?.['头部DNA'] || dnaRec?.['头部DNA'] || '');
      const fromHead = keys => {
        for (const k of keys) {
          const v = WardrobeDnaBridge.cleanSlotVal(rawHead.match(new RegExp(k + '\\s*\\{([^{}]*)\\}'))?.[1] || dnaRec?.[k]);
          if (v && !/^(?:none|无|-)$/i.test(v)) return v;
        }
        return '';
      };
      const wrap = s => { const c = WardrobeDnaBridge.cleanSlotVal(s); return !c ? '' : /^\d+(?:\.\d+)?::/.test(c) ? c : `1.2::${c}::`; };
      const hc = h.hairColor || fromHead(['发色']) || lp.hairColor || CastingMatch.maskToHairTag(hints?.primaryHairBit || hints?.hairMask || hairMaskOf(role?.hairHint), hints?.hairTone);
      const hs = h.hairStyle || fromHead(['主发型', '当前发型', '发型']) || lp.hairStyle || CastingMatch.maskToStyleTag(hints?.hairLength || role?.hairLengthHint, hints?.hairStyle || (role?.hairStyleHint !== 'ignore' ? Number(role?.hairStyleHint) : 0));
      const ey = h.eyes || fromHead(['瞳色', '眼睛']) || lp.eyes || CastingMatch.maskToEyeTag(hints?.eyeMask || eyeMaskOf(role?.eyeHint));
      if (role?.keepOcHairColor && hc) kept.push(wrap(hc));
      if (role?.keepOcHairStyle !== false && hs) kept.push(WardrobeDnaBridge.cleanSlotVal(hs));
      if (role?.keepOcEyes && ey) kept.push(wrap(ey));
      return kept.filter(Boolean).join(', ');
    }

    async function buildWardrobeRelayPayloadAsync({ chatKey = currentKey(), scanText = '', recentFloors = [], greenlightHits = [],
      globalWardrobeMode = '', globalWardrobeGender = '', fallbackWardrobeMode = '', fallbackWardrobeGender = '',
      targetFloorId: explicitFloorId = null, dnaRecords = readChatu8DnaRecords() } = {}) {
      const version = indexVersion, epoch = chatSessionEpoch, revision = diyRevision, auto = cfg.wardrobeAutoAudition;
      const store = await loadChatStore(chatKey);
      let storeDirty = false;
      const effGlobal = resolveEffectiveGlobalMode(store, globalWardrobeMode || fallbackWardrobeMode, globalWardrobeGender || fallbackWardrobeGender);
      const effMode = globalWardrobeMode || effGlobal.rawMode, effGender = globalWardrobeGender || effGlobal.gender;

      let found = detectPresentAndNewRoles(store, scanText, recentFloors, greenlightHits, dnaRecords);
      const { hits, mutedHits, changed } = classifyHits(store, greenlightHits, dnaRecords, found.traits);
      if (changed) storeDirty = true;
      const hitByName = new Map();
      for (const hit of hits) if (!hitByName.has(hit.roleName)) hitByName.set(hit.roleName, hit);
      if (changed || mutedHits.length) found = detectPresentAndNewRoles(store, scanText, recentFloors, hits, dnaRecords);
      const { presentNames, eligibleNames, traits, confirmed, uncertain, taggedNames, descriptions, text: cleanedFloorText, card } = found;

      const floor = recentFloors?.at(-1), inferredFloor = toFloor(floor?.id ?? floor?.message_id ?? (typeof floor === 'number' ? floor : null));
      const parsedExplicit = toFloor(explicitFloorId);
      const floorForSeen = parsedExplicit ?? inferredFloor;
      const stCtx = stAdapter.getContext();
      const dnaApi = WardrobeDnaBridge.getDnaApi(), dnaSendOn = Boolean(dnaApi && WardrobeDnaBridge.isDnaSendEnabled(stCtx));
      const hasStoryLore = Boolean(dnaApi || (dnaRecords && Object.keys(dnaRecords).length) || card?.description || stCtx?.worldInfo || stCtx?.world_info_data || stCtx?.lorebooks);
      const uName = String(stCtx?.name1 || stCtx?.userName || '').trim();
      const mappedUser = uName ? (found.names?.get(uName) || (own(store.roles, uName) ? uName : '')) : '';
      WardrobeDnaBridge.setActiveGenContext({ chatKey, targetFloorId: parsedExplicit });

      const occupied = new Set(hits.map(hit => person(hit.cid)));
      const lookup = name => confirmed.has(name) ? store.roles[name]?.boundCanonCid || hitByName.get(name)?.cid : store.roles[name]?.castingPrimaryCid;
      const groundingMap = new Map();
      let coldLoreLookups = 0;
      for (const name of presentNames) {
        const existing = store.roles[name];
        const inDna = Boolean(dnaRecords?.[name] || WardrobeDnaBridge.getDnaRole(name, dnaApi));
        const hasHit = confirmed.has(name) || uncertain.has(name) || hitByName.has(name);
        const isCardOrUser = Boolean((card?.name && name === card.name) || (mappedUser && name === mappedUser));
        const hints = traits.get(name);
        let grounding = { grounded: true, excerpt: '', via: 'existing' };
        if (!inDna && !existing?.lookParts && !existing?.hangers?.base && !hasHit) {
          const cached = WardrobeDnaBridge.hasCachedLoreExcerpt?.(name, stCtx, chatKey);
          const skipLore = !isCardOrUser && !cached && coldLoreLookups >= 4;
          if (!cached && !skipLore) coldLoreLookups++;
          grounding = WardrobeDnaBridge.inspectNewRoleGrounding(name, { descriptions, hints, floorText: cleanedFloorText, stCtx, chatKey, skipLore });
        }
        groundingMap.set(name, grounding);
        if (!existing && !inDna && !hasHit && !isCardOrUser && !taggedNames.has(name) && !grounding.grounded) continue;
        let role = existing;
        if (!role) { role = store.roles[name] = createRole(); storeDirty = true; }
        if ((hints?.genderMask === 1 || hints?.genderMask === 2) && role.inferredGenderBit !== hints.genderMask) {
          role.inferredGenderBit = hints.genderMask;
          storeDirty = true;
        }
        if (floorForSeen !== null && floorForSeen > (role.lastSeenFloor || 0)) role.lastSeenFloor = floorForSeen;
        if (refreshStoryLinkedDirtyIfNeeded(role, dnaRecords?.[name] || WardrobeDnaBridge.getDnaRole(name, dnaApi)?.fields)) storeDirty = true;
        if (!confirmed.has(name) && !actorCid(role) && !CastingMatch.canMatch(hints) && role.castStatus !== 'native_bo' && role.castReason !== 'defer_traits') {
          role.castReason = 'defer_traits';
          storeDirty = true;
        }
      }

      const activeNames = presentNames.filter(n => own(store.roles, n));
      const details = await readSkins(activeNames.map(name => idToIdx.get(lookup(name))));
      const pendingNames = [];
      for (const name of activeNames) {
        const role = store.roles[name], hints = traits.get(name), cid = role.castingPrimaryCid;
        if (!cid) { if (eligibleNames.includes(name)) pendingNames.push(name); continue; }
        if (confirmed.has(name) || uncertain.has(name) || role.skinSource === 'manual') continue;
        const skin = details.get(idToIdx.get(cid));
        if (occupied.has(person(cid)) || faceFor(role, hints, skin, false).suspended) {
          const nextReason = !skin || skin.unverified ? 'retry' : 'conflict';
          if (role.castReason !== nextReason) { role.castReason = nextReason; storeDirty = true; }
          if (auto && role.skinSource === 'auto' && skin && !skin.unverified && CastingMatch.canMatch(hints)) pendingNames.push(name);
        } else if (role.castReason) { role.castReason = ''; storeDirty = true; }
      }

      const lines = [], auditions = [];
      const { candidates, rules, meta } = await auditionGroups(store, pendingNames, traits, greenlightHits, auditions);
      const actors = await readSkins(pendingNames.map(name => idToIdx.get(lookup(name))));
      for (const [idx, skin] of actors) details.set(idx, skin);

      for (const name of activeNames) {
        const role = store.roles[name], hints = traits.get(name), canon = confirmed.has(name);
        const cid = lookup(name), idx = idToIdx.get(cid), skin = details.get(idx);
        if (cid && skin) {
          const plan = faceFor(role, hints, skin, canon, uncertain.has(name) || occupied.has(person(cid)));
          if (!plan.suspended && plan.positive) {
            const dnaPos = buildFacePlan(canon ? { ...role, identityMode: 'fanwork' } : role, hints, skin, { forDnaFanwork: true }).positive;
            if (dnaPos) skinPlanCache.set(`${role.identityMode}:${role.faceWeight || 0}:${cid}:${(role.cancelledUc || []).join(',')}`, dnaPos);
          }
        }
      }
      const prevCached = cache.get(chatKey);
      cache.set(chatKey, store);
      const continuityPlan = resolveFloorContinuityPlan(chatKey, parsedExplicit, effMode, effGender);
      if (prevCached) cache.set(chatKey, prevCached); else cache.delete(chatKey);

      const occupiedSubByHanger = new Map();
      const bumpSubCount = (hk, sub) => {
        if (!hk || !sub) return;
        let m = occupiedSubByHanger.get(hk);
        if (!m) { m = new Map(); occupiedSubByHanger.set(hk, m); }
        m.set(sub, (m.get(sub) || 0) + 1);
      };
      const sceneUsedColors = new Set();
      const precomputedChoice = new Map();
      for (const name of activeNames) {
        const role = store.roles[name], hints = traits.get(name), canon = confirmed.has(name);
        const cid = lookup(name), idx = idToIdx.get(cid);
        const base = dnaForm(name).base;
        const dnaApiRole = WardrobeDnaBridge.getDnaRole(name, dnaApi);
        const dnaRec = dnaRecords?.[name] || dnaRecords?.[base] || dnaApiRole?.fields || null;
        const choice = { ...outfitChoice(role, canon, dnaRec, effMode, effGender, hints.genderMask || traitAt(idx)), isCanon: canon };
        precomputedChoice.set(name, { choice, dnaApiRole, dnaRec, cid, idx });
        const st = getRoleHangerPromptAndState(role, choice.hangerKey, choice.slot);
        const planRole = continuityPlan?.roles?.[name];
        const lockedH = planRole?.lockedHanger || (st.hanger && (st.locked || !st.dirty) ? st.hanger : null);
        if (lockedH && WardrobeSnapshots.formatThreePartOutfit(lockedH)) {
          const curH = role.hangers?.[choice.hangerKey];
          if (curH?.subType) bumpSubCount(choice.hangerKey, curH.subType);
          const pc = curH?.primaryColor || WardrobeThemes.colorZh(role.diyPrimaryColor);
          if (pc) sceneUsedColors.add(pc);
        }
      }

      for (const name of activeNames) {
        const role = store.roles[name], hints = traits.get(name), canon = confirmed.has(name), hit = hitByName.get(name);
        const { choice, dnaApiRole, dnaRec, cid, idx } = precomputedChoice.get(name);
        const skin = details.get(idx) || (role.skinMetaSnap?.cid === cid ? role.skinMetaSnap : undefined), parts = [];
        const dnaRoleActive = Boolean(dnaSendOn && dnaApiRole);
        const formMorphed = isRoleFormAppearanceChanged(name, role, dnaRec);
        const plan = faceFor(role, hints, skin, canon, uncertain.has(name) || occupied.has(person(cid)));
        const planRole = continuityPlan?.roles?.[name];
        const hasExistingBase = Boolean(computeCoarseGarmentHash(dnaRec) || WardrobeSnapshots.computeLocalBaseHash(role.hangers?.base));
        const allowLegacyBaseTodo = Boolean(!hasStoryLore && taggedNames.has(name));

        let styleCtx = null;
        if (choice.hangerKey !== 'base') {
          const stInfo = getRoleHangerPromptAndState(role, choice.hangerKey, choice.slot);
          const lockedH = planRole?.lockedHanger || (stInfo.hanger && (stInfo.locked || !stInfo.dirty) ? stInfo.hanger : null);
          if (!WardrobeSnapshots.formatThreePartOutfit(lockedH) || stInfo.dirty) {
            if (!occupiedSubByHanger.has(choice.hangerKey)) occupiedSubByHanger.set(choice.hangerKey, new Map());
            const subCounts = occupiedSubByHanger.get(choice.hangerKey);
            const manualSub = WardrobeThemes.normalizeSubType(role.diySubTypes?.[choice.hangerKey]);
            let assignedSub = '', dupCount = 0;
            if (manualSub) {
              assignedSub = manualSub;
              dupCount = Number(subCounts.get(manualSub)) || 0;
            } else {
              const picked = WardrobeThemes.pickBalancedSubType(name, subCounts);
              assignedSub = picked.subType;
              dupCount = picked.dupCount;
            }
            if (assignedSub) bumpSubCount(choice.hangerKey, assignedSub);
            const effPrimary = role.diyPrimaryColor || store.globalPrimaryColor || '';
            const effSecondary = role.diySecondaryColor || store.globalSecondaryColor || '';
            const avoidColors = [...sceneUsedColors];
            const ownColorZh = WardrobeThemes.colorZh(effPrimary);
            if (ownColorZh) sceneUsedColors.add(ownColorZh);
            let prevColorLabel = '';
            const oldH = stInfo.hanger;
            if (oldH && stInfo.dirty && (oldH.upper || oldH.lower || oldH.details)) {
              const oldCol = [oldH.primaryColor, oldH.secondaryColor].filter(Boolean).join('+');
              const oldTag = [oldH.subType ? `${oldH.subType}款` : '', oldCol].filter(Boolean).join('·');
              prevColorLabel = oldTag || '旧版缓存';
            }
            styleCtx = { subType: assignedSub, dupSubType: dupCount >= 1, primaryColor: effPrimary, secondaryColor: effSecondary, avoidColors, prevColorLabel, skin, hints };
          }
        }

        let emittedIdentityUc = false;
        if (canon && cid) {
          parts.push('[🌟真同人本尊] ' + (plan.positive || String(cid)) + '（保留原生特征，禁套皮或剥离）');
        } else if (formMorphed) {
          parts.push('⚡当前形态外貌已变，已自动暂停旧皮套');
        } else if (!dnaRoleActive && plan.suspended) {
          parts.push('原长相与当前档案不符或暂不可用，保留原貌');
        } else if (!plan.suspended && plan.positive) {
          const keepOc = dnaRoleActive ? buildKeepOcSummary(role, dnaApiRole, dnaRec, hints) : '';
          parts.push('[🎭皮套已锁定] ' + plan.positive + (keepOc ? ' | 保留原创: ' + keepOc : '') + (plan.negative ? ' | uc:' + plan.negative : ''));
          emittedIdentityUc = Boolean(plan.negative);
        }
        if (!dnaRoleActive) {
          const lookPrompt = WardrobeSnapshots.buildStandaloneLookPrompt(role, Boolean(!canon && !formMorphed && !plan.suspended && plan.positive));
          if (lookPrompt) parts.push(`【🧬外貌已锁定】${lookPrompt}`);
        }
        if (hit && !canon && !original(role)) parts.push('[🔍同名同人待验身] ' + hit.name + '（本尊回传 @canon|' + name + '|' + hit.cid + '）');
        const outfit = buildStandaloneOutfitRelayDirective(name, role, choice, planRole, dnaRoleActive, dnaRoleActive && !canon && !formMorphed && !emittedIdentityUc ? plan.negative : '', groundingMap.get(name), hasExistingBase, allowLegacyBaseTodo, dnaRec, styleCtx);
        if (outfit) parts.push(outfit);
        if (!dnaRoleActive && planRole?.propPrompt && planRole.propPrompt !== 'none') parts.push(`【🎒道具场记】${planRole.propPrompt}`);
        if (parts.length) lines.push('- ' + name + '：' + parts.join('｜'));
      }
      if (!dnaSendOn && continuityPlan?.scenePrompt) lines.push(`【🏞️场景场记】${continuityPlan.scenePrompt}`);
      const activeSet = new Set(activeNames);
      const manualOffstage = Object.entries(store.roles || {}).filter(([n, r]) => !activeSet.has(n) && r?.skinSource === 'manual' && actorCid(r));
      if (manualOffstage.length) {
        const offDetails = await readSkins(manualOffstage.map(([, r]) => idToIdx.get(actorCid(r))));
        const offLines = [];
        for (const [n, role] of manualOffstage) {
          const canon = role.identityMode === 'fanwork' || role.castStatus === 'canon';
          const cid = actorCid(role), idx = idToIdx.get(cid);
          const skin = offDetails.get(idx) || (role.skinMetaSnap?.cid === cid ? role.skinMetaSnap : undefined);
          const dnaApiRole = WardrobeDnaBridge.getDnaRole(n, dnaApi);
          const dnaRec = dnaRecords?.[n] || dnaApiRole?.fields || null;
          if (!canon && isRoleFormAppearanceChanged(n, role, dnaRec)) continue;
          const plan = faceFor(role, getRoleTraitHints(role, dnaRec), skin, canon, false);
          if (canon && cid) offLines.push(`- ${n}：[🌟真同人本尊] ${plan.positive || String(cid)}（保留原生特征，禁套皮或剥离）`);
          else if (!plan.suspended && plan.positive) {
            const keepOc = buildKeepOcSummary(role, dnaApiRole, dnaRec, getRoleTraitHints(role, dnaRec));
            offLines.push(`- ${n}：[🎭皮套已锁定] ${plan.positive}${keepOc ? ' | 保留原创: ' + keepOc : ''}${plan.negative ? ' | uc:' + plan.negative : ''}`);
          }
        }
        if (offLines.length) {
          lines.push('【📌本聊天手动绑脸角色备查（仅当本楼 <待编译源文本> 实际出场时套用，未出场严禁强行画入）】', ...offLines);
        }
      }
      lines.push(...auditions);
      if (pendingNames.length || Object.keys(candidates).length !== Object.keys(store.activeCandidateMap || {}).length || Object.keys(rules).length !== Object.keys(store.activeCandidateRules || {}).length) {
        storeDirty = true;
      }
      store.activeCandidateMap = candidates;
      store.activeCandidateRules = rules;
      store.activeRequestedNames = activeNames.slice();
      return serial(async () => {
        if (isDestroyed || epoch !== chatSessionEpoch || indexVersion !== version || revision !== diyRevision || auto !== cfg.wardrobeAutoAudition ||
            cache.has(chatKey) && cache.get(chatKey).updatedAt !== store.updatedAt) throw new Error('人物记录或图鉴已更新，请重新读取');
        for (const name of pendingNames) if (store.roles[name]?.castingPrimaryCid && !store.roles[name].castReason) rememberCast(store.roles[name].castingPrimaryCid);
        if (storeDirty) await save(store);
        else if (cache.has(chatKey)) cache.set(chatKey, store);
        candidateMetaCache.set(chatKey, meta);
        const entryText = lines.length ? '【剧组造型与衣柜锁定令（优先级高于末尾原始DNA）】\n' + lines.join('\n') : '';
        const sig = entryText ? fnv1a32(entryText + JSON.stringify(candidates)).toString(16) : '';
        if (chatKey === currentKey()) lastPresent = { chatKey, names: presentNames.slice() };
        return { entryText, sig, mutedNames: unique(mutedHits.map(hit => hit.roleName)), pendingNames, presentNames, eligibleNames };
      });
    }

    function resolveCastCid(value, candidateMap, candidateMeta = null, coldContents = null) {
      const match = value.match(/^#?C(\d{1,2})$/i);
      if (match) return candidateMap['C' + match[1].padStart(2, '0')] || '';
      const norm = tag => String(tag || '').trim().toLowerCase().replace(/[ _]+/g, '_');
      const pair = value.split(/[,，]/).map(norm);
      if (pair.length !== 2 || !pair.every(Boolean)) return '';
      const found = new Set();
      for (const [code, cid] of Object.entries(candidateMap)) {
        const idx = idToIdx.get(cid), frozen = candidateMeta?.[code];
        const tags = frozen?.cid === cid ? frozen : identityTags(idx, coldContents?.get(idx) ?? records[idx]?.[3]);
        if (norm(tags.ctag) === pair[0] && norm(tags.wtag) === pair[1]) found.add(cid);
      }
      return found.size === 1 ? [...found][0] : '';
    }

    function canonicalizeReturnedRoleName(rawName, { requestedNames = [], rules = {}, store = null, dnaNames = null, stCtx = null } = {}) {
      let s = String(rawName || '').trim().replace(/^@+/, '').replace(/^[【《「『"'\[]+|[】》」』"'\]]+$/g, '').trim();
      let extraAlias = '';
      if (/^(?:\{\{user\}\}|user|玩家)$/i.test(s)) {
        const u = String(stCtx?.name1 || stCtx?.userName || '').trim();
        if (u) s = u;
      }
      if (s.includes('/')) {
        const segs = s.split('/').map(x => x.trim()).filter(Boolean);
        s = segs[0] || s;
        extraAlias = segs.slice(1).join('、');
      }
      const f = dnaForm(s);
      let core = f.name, base = f.base;
      const pm = core.match(/^(.+?)\s*[（(【\[]([^）)】\]]+)[）)】\]]$/);
      if (pm && !f.form) {
        core = pm[1].trim();
        extraAlias = [extraAlias, pm[2].trim()].filter(Boolean).join('、');
        base = dnaForm(core).base;
      }
      const req = Array.isArray(requestedNames) ? requestedNames.filter(Boolean) : [];
      const exact = c => !c ? '' : own(rules, c) ? c : own(store?.roles, c) ? c : req.includes(c) ? c : (dnaNames?.get(c) || '');
      const hit = exact(f.name) || exact(core) || exact(base);
      if (hit) return { name: hit, extraAlias };
      if ([...core].length >= 2 && req.length) {
        const matches = req.filter(r => [...r].length >= 2 && (r.includes(core) || core.includes(r)));
        if (matches.length === 1) return { name: matches[0], extraAlias };
      }
      return { name: core || f.name, extraAlias };
    }

    function pushLedger(store, entry) {
      if (!store) return;
      const list = Array.isArray(store.updateLog) ? store.updateLog : [];
      const ts = entry.ts || Date.now();
      const id = entry.id || `w:${ts}:${list.length}:${Math.random().toString(36).slice(2, 6)}`;
      if (list.some(x => x.id === id)) return;
      store.updateLog = [{ ...entry, id, ts, source: entry.source || 'wardrobe' }, ...list].slice(0, 40);
    }

    function diffThreePart(prevH, nextH) {
      const pairs = [['上装', prevH?.upper || '', nextH?.upper || ''], ['下装', prevH?.lower || '', nextH?.lower || ''], ['小细节', prevH?.details || '', nextH?.details || '']];
      return pairs.filter(([, b, a]) => b !== a).map(([field, before, after]) => ({ field, before, after }));
    }

    function parseAndApplyWardrobeSave(rawText, chatKey = currentKey(), requestCandidates = null, requestRules = null, requestSnapshot = null, options = {}) {
      const lines = [];
      const answer = String(rawText || '').replace(/<(think|thinking|reasoning|director_thinking)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
      for (const block of answer.matchAll(/<wardrobe_save>([\s\S]*?)<\/wardrobe_save>/gi)) {
        for (const raw of block[1].split(/\r?\n/)) {
          const trimmed = raw.trim().replace(/^[-*•]\s*/, '');
          if (!trimmed) continue;
          const sm = trimmed.match(/^@scene\s*\|(.+)$/i);
          if (sm) { lines.push({ kind: 'scene', name: '', value: sm[1].trim() }); continue; }
          const m = trimmed.match(/^@(canon|cast|look|save|prop|alias)\s*\|([^|]+)\|(.+)$/i);
          if (m && safeKey(m[2].trim())) lines.push({ kind: m[1].toLowerCase(), name: m[2].trim(), value: m[3].trim() });
        }
      }
      if (!lines.length) return Promise.resolve({ applied: false, events: [] });
      const stale = () => requestSnapshot && (requestSnapshot.chatKey !== chatKey || requestSnapshot.indexVersion !== indexVersion ||
        requestSnapshot.chatSessionEpoch !== chatSessionEpoch || requestSnapshot.diyRevision !== diyRevision);
      if (stale()) return Promise.resolve({ applied: false, events: [] });
      const dna = chatKey === currentKey() ? readChatu8DnaRecords() : null;
      const names = dnaNameIndex(dna);
      const dnaApi = chatKey === currentKey() ? WardrobeDnaBridge.getDnaApi() : null;

      return serial(async () => {
        const store = await load(chatKey);
        const hits = recentHits(chatKey);
        const candidates = requestSnapshot?.candidates || requestCandidates || store.activeCandidateMap;
        const rules = requestSnapshot?.rules || requestRules || store.activeCandidateRules;
        const requestedNames = requestSnapshot?.requestedNames || store.activeRequestedNames || [];
        const candidateMeta = requestSnapshot?.meta || candidateMetaCache.get(chatKey) || null;
        const roleRevisions = requestSnapshot?.roleRevisions || null;
        const existingNames = new Set(Object.keys(store.roles));

        const ctx = stAdapter.getContext();
        const resolveName = raw => canonicalizeReturnedRoleName(raw, { requestedNames, rules, store, dnaNames: names, stCtx: ctx });
        const latestAiFloorId = Math.max(
          WardrobeSnapshots.detectLatestAiFloorId(ctx),
          Number.isInteger(store.latestSceneFloorId) ? store.latestSceneFloorId : 0,
          ...Object.keys(store.floorSnapshots || {}).map(Number).filter(Number.isFinite)
        );
        const explicitFl = toFloor(options?.floorId ?? options?.messageId ?? options?.mesId ?? requestSnapshot?.targetFloorId);
        const hasExplicitFloor = explicitFl !== null;
        const targetFloorId = hasExplicitFloor ? explicitFl : latestAiFloorId;
        const isHistoricalReroll = hasExplicitFloor && targetFloorId < latestAiFloorId;
        const autoArchiveOn = cfg.wardrobeLockBaseWhenNoDna !== false;

        let coldContents = null;
        if (lines.some(l => l.kind === 'cast' && !/^none$/i.test(l.value) && !/^#?C\d{1,2}$/i.test(l.value))) {
          const coldIdx = [];
          for (const cid of Object.values(candidates || {})) {
            const idx = idToIdx.get(cid);
            if (idx !== undefined && records[idx] && !records[idx][3] && !records[idx][6]) coldIdx.push(idx);
          }
          if (coldIdx.length) coldContents = await fetchCharContentsByIndices(unique(coldIdx));
        }
        const metaByCid = new Map();
        if (candidateMeta) for (const m of Object.values(candidateMeta)) if (m?.cid) metaByCid.set(m.cid, m);

        const saveKindsByRole = new Map(), propReportedRoles = new Set(), batchLookGender = new Map();
        for (const item of lines) {
          if (!item.name) continue;
          const rn = resolveName(item.name).name;
          if (item.kind === 'save') {
            const hk = WardrobeThemes.normalizeHangerKey(item.value.split('|')[0]);
            if (hk) { if (!saveKindsByRole.has(rn)) saveKindsByRole.set(rn, new Set()); saveKindsByRole.get(rn).add(hk); }
          } else if (item.kind === 'prop') propReportedRoles.add(rn);
          else if (item.kind === 'look') {
            const lp = WardrobeSnapshots.parseSevenPartLook(item.value, targetFloorId, 'auto_grounded');
            const gb = lp ? resolveRoleGenderBit({ lookParts: lp }, null, 0) : 0;
            if (gb) batchLookGender.set(rn, gb);
          }
        }

        const { rawMode: effGlobalMode, gender: effGlobalGender } = resolveEffectiveGlobalMode(store);
        const events = [], needDnaUpsert = new Set(), baseOnlyRoles = new Set(), aliasSyncRoles = new Set(), genTouchedRoles = new Set();
        const snapEntry = store.floorSnapshots[String(targetFloorId)] || { ts: Date.now(), scene: store.latestScenePrompt || '', activeDnaForms: {}, roles: {} };
        let snapTouched = false;

        if (!isHistoricalReroll && dnaApi?.listRoles) {
          try { for (const r of (dnaApi.listRoles() || [])) if (r?.baseName) snapEntry.activeDnaForms[r.baseName] = r.formName || ''; } catch {}
        }

        for (const { kind, name: rawName, value } of lines) {
          if (kind === 'scene') {
            const cs = WardrobeSnapshots.cleanScenePrompt(value);
            if (!cs) continue;
            snapEntry.scene = cs; snapTouched = true;
            if (!isHistoricalReroll) {
              store.latestScenePrompt = cs;
              store.latestSceneFloorId = targetFloorId;
              if (dnaApi && autoArchiveOn) WardrobeDnaBridge.syncSceneToDna(cs, targetFloorId, dnaApi);
            }
            events.push({ kind: 'scene', scene: cs, floorId: targetFloorId, historical: isHistoricalReroll });
            continue;
          }

          const { name, extraAlias } = resolveName(rawName);
          if (!safeKey(name)) continue;
          genTouchedRoles.add(name);

          if (isHistoricalReroll) {
            if (kind === 'save') {
              const m = value.match(/^([^|]+)\|(.+)$/), hk = m ? WardrobeThemes.normalizeHangerKey(m[1]) : '';
              const p = hk && m?.[2]?.trim() ? WardrobeSnapshots.parseThreePartOutfit(m[2].trim()) : null;
              if (!p) continue;
              snapEntry.roles[name] = { ...(snapEntry.roles[name] || { propPrompt: 'none' }), hangerKey: hk, outfit: { upper: p.upper, lower: p.lower, details: p.details } };
              snapTouched = true;
              events.push({ kind: 'save', name, slot: hk === 'theme:swimsuit' ? 'swimsuit' : hk, hangerKey: hk, historical: true });
            } else if (kind === 'prop') {
              const cp = WardrobeSnapshots.cleanPropPrompt(value);
              snapEntry.roles[name] = { ...(snapEntry.roles[name] || { hangerKey: 'base' }), propPrompt: cp };
              snapTouched = true;
              events.push({ kind: 'prop', name, prop: cp, historical: true });
            }
            continue;
          }

          const role = store.roles[name] || createRole();
          if (extraAlias) {
            const mergedExtra = WardrobeDnaBridge.deriveSafeAliases(name, rawName, WardrobeDnaBridge.mergeAliasText(name, role.aliasText, extraAlias));
            if (mergedExtra && mergedExtra !== (role.aliasText || '')) {
              role.aliasText = mergedExtra;
              aliasSyncRoles.add(name);
            }
          }
          const saved = roleRevisions?.[name];
          if (roleRevisions && !!saved !== existingNames.has(name)) continue;
          if ((kind === 'canon' || kind === 'cast') && saved && saved.rev !== role.rev) continue;

          if (kind === 'canon') {
            if (!idToIdx.has(value) || original(role) || role.skinSource === 'manual' || store.storyMode === 'original' ||
                !hits.some(hit => hit.cid === value && hit.roleName === name && !isMuted(store, hit))) continue;
            const same = role.castStatus === 'canon' && role.boundCanonCid === value && !store.mutedGreenlightNames[name];
            const idx = idToIdx.get(value), idTags = idx !== undefined ? identityTags(idx, records[idx]?.[3] || '') : { ctag: '', wtag: '' };
            const bareCanonTag = [idTags.ctag, idTags.wtag].filter(Boolean).join(', ') || String(value);
            Object.assign(role, { identityMode: 'fanwork', castStatus: 'canon', boundCanonCid: value, canonTag: bareCanonTag, castingPrimaryCid: '', rev: (role.rev || 0) + 1 });
            delete store.mutedGreenlightNames[name];
            store.roles[name] = role;
            if (dnaApi && autoArchiveOn) WardrobeDnaBridge.syncCanonFanworkToDna(name, bareCanonTag, dnaApi);
            const evicted = await evict(store, value, hits);
            if (!same || evicted.length) events.push({ kind, name, cid: value, evicted });
          } else if (kind === 'cast') {
            if (!cfg.wardrobeAutoAudition || !own(rules, name) || role.skinSource === 'manual' || role.identityMode === 'cos_oc' || role.needsReselect || role.castReason === 'manual_native') continue;
            if (role.identityMode === 'fanwork' || role.castStatus === 'canon' || (role.identityMode !== 'oc' && dnaHasFanworkIp(dna?.[name]))) continue;
            const native = /^none$/i.test(value);
            const cid = native ? '' : resolveCastCid(value, candidates, candidateMeta, coldContents);
            if (!native && !cid) continue;
            if (cid) {
              if (!rules[name].split(' ').some(c => candidates[c] === cid)) continue;
              const idx = idToIdx.get(cid), fm = metaByCid.get(cid);
              const effTrait = (idx !== undefined && traitAt(idx)) || fm?.trait || 0;
              if (idx === undefined) { if (!fm) continue; }
              else if (effTrait && !matchesTraits(effTrait, getRoleTraitHints(role, dna?.[name]))) continue;
            }
            const status = native ? 'pending' : 'bound';
            const already = role.castStatus === status && role.castingPrimaryCid === cid;
            if (cid && !already) {
              const { usedCids, activeCanonWorkTags } = buildCastingExclusionSets(store, hits);
              const ti = idToIdx.get(cid), wtag = ti !== undefined ? workAt(ti) : (metaByCid.get(cid)?.wtag || '');
              if ([...usedCids].some(o => person(o) === person(cid)) || (wtag && activeCanonWorkTags.has(wtag))) continue;
            }
            if (already && !native) continue;
            Object.assign(role, { castStatus: status, skinSource: 'auto', boundCanonCid: '', castReason: native ? 'no_match' : '', castingPrimaryCid: cid, rev: (role.rev || 0) + 1 });
            if (cid) { captureRoleBoundFormAndHeadHash(name, role, dna?.[name]); rememberCast(cid); }
            store.roles[name] = role;
            events.push({ kind, name, cid, status });
          } else if (kind === 'alias') {
            const prevAlias = role.aliasText || '';
            const nextAlias = WardrobeDnaBridge.deriveSafeAliases(name, rawName, WardrobeDnaBridge.mergeAliasText(name, prevAlias, value));
            if (!nextAlias || nextAlias === prevAlias) continue;
            role.aliasText = nextAlias;
            role.rev = (role.rev || 0) + 1;
            store.roles[name] = role;
            aliasSyncRoles.add(name);
            pushLedger(store, {
              category: 'dna', floor: targetFloorId, roleName: name,
              summary: `「${name}」新增触发别称：${nextAlias}`,
              diffs: [{ field: '别称', before: prevAlias, after: nextAlias }],
            });
            events.push({ kind: 'alias', name, alias: nextAlias });
          } else if (kind === 'look') {
            if (!autoArchiveOn || WardrobeDnaBridge.getDnaRole(name, dnaApi)) continue;
            const parsedLook = WardrobeSnapshots.parseSevenPartLook(value, targetFloorId, 'auto_grounded');
            if (!parsedLook) continue;
            role.lookParts = parsedLook;
            const autoAlias = WardrobeDnaBridge.deriveSafeAliases(name, rawName, role.aliasText);
            if (autoAlias) role.aliasText = autoAlias;
            role.rev = (role.rev || 0) + 1;
            store.roles[name] = role;
            needDnaUpsert.add(name);
            pushLedger(store, {
              category: 'new_role', floor: targetFloorId, roleName: name,
              summary: `新收录角色「${name}」（已建 7 部位外貌档${dnaApi ? '并同步至 DNA 档案库' : ''}${autoAlias ? ' · 别称：' + autoAlias : ''}）`,
              diffs: [],
            });
            events.push({ kind: 'look', name, lookParts: parsedLook });
          } else if (kind === 'save') {
            const firstPipe = value.indexOf('|');
            if (firstPipe < 1) continue;
            const rawSlotSeg = value.slice(0, firstPipe).trim();
            let rawOutfitText = value.slice(firstPipe + 1).trim();
            if (!rawOutfitText) continue;
            const hashSub = rawSlotSeg.match(/#([ABC])$/i)?.[1]?.toUpperCase() || '';
            let hk = WardrobeThemes.normalizeHangerKey(rawSlotSeg);
            if (!hk) continue;
            let tagMeta = { subType: '', primaryColor: '', secondaryColor: '' };
            const lastPipe = rawOutfitText.lastIndexOf('|');
            if (lastPipe > 0) {
              const tailCandidate = rawOutfitText.slice(lastPipe + 1).trim();
              if (WardrobeThemes.isSaveTagSegment(tailCandidate)) {
                tagMeta = WardrobeThemes.parseSaveTagSegment(tailCandidate);
                rawOutfitText = rawOutfitText.slice(0, lastPipe).trim();
              }
            }
            if (!rawOutfitText) continue;
            const finalSubType = tagMeta.subType || hashSub;
            const dnaRec = dna?.[name] || WardrobeDnaBridge.getDnaRole(name, dnaApi)?.fields || null;
            const isCanon = role.identityMode === 'fanwork' || role.castStatus === 'canon' || (!original(role) && dnaHasFanworkIp(dnaRec));
            const activeChoice = outfitChoice(role, isCanon, dnaRec, effGlobalMode, effGlobalGender, batchLookGender.get(name) || traitAt(idToIdx.get(actorCid(role))));
            const enforceBase = options?.enforceActiveBaseMode ?? Boolean(options && typeof options === 'object' && ('id' in options || 'data' in options));
            const globalHanger = mapModeToHangerAndEffective(effGlobalMode).hangerKey;
            const allowUnknownGenderGlobal = Boolean(hk === globalHanger && activeChoice.genderBit === 0 && !activeChoice.protect && (role.outfitOverride || 'follow') === 'follow');
            if (activeChoice.hangerKey === 'base' && hk !== 'base' && enforceBase && !allowUnknownGenderGlobal) continue;
            if (hk === 'base' && !autoArchiveOn) continue;

            const legacySlot = hk === 'theme:swimsuit' ? 'swimsuit' : hk;
            if (role.lockedSlots?.[hk] || role.lockedSlots?.[legacySlot]) continue;
            if (saved) {
              const prevRev = saved.slotRev?.[hk] ?? saved.slotRev?.[legacySlot] ?? 0;
              const curRev = role.slotRev?.[hk] ?? role.slotRev?.[legacySlot] ?? 0;
              const prevFmt = saved.hangerFormats?.[hk] ?? saved[legacySlot + 'Prompt'] ?? '';
              const curFmt = WardrobeSnapshots.formatThreePartOutfit(role.hangers?.[hk]) || role[legacySlot + 'Prompt'] || '';
              if (prevRev !== curRev || prevFmt !== curFmt) continue;
            }

            const prevBaseHash = computeRoleStoryGarmentHash(role, dnaRec);
            const parsedHanger = WardrobeSnapshots.parseThreePartOutfit(rawOutfitText, {
              dirty: false, paletteVer: 1,
              ...(finalSubType ? { subType: finalSubType } : {}),
              ...(tagMeta.primaryColor ? { primaryColor: tagMeta.primaryColor } : {}),
              ...(tagMeta.secondaryColor ? { secondaryColor: tagMeta.secondaryColor } : {}),
            });
            if (!parsedHanger) continue;
            const newFmt = WardrobeSnapshots.formatThreePartOutfit(parsedHanger);
            const oldHanger = role.hangers?.[hk], oldFmt = WardrobeSnapshots.formatThreePartOutfit(oldHanger);

            if (hk === 'base') {
              const newBaseHash = computeCoarseGarmentHash(dnaRec) || WardrobeSnapshots.computeLocalBaseHash(parsedHanger);
              if (oldFmt === newFmt && !oldHanger?.dirty && (!newBaseHash || newBaseHash === role.storyDnaHash)) continue;
              parsedHanger.dnaHash = newBaseHash;
              role.hangers.base = parsedHanger;
              role.storyDnaHash = newBaseHash;
              if (prevBaseHash && newBaseHash && prevBaseHash !== newBaseHash) {
                const sameTurn = saveKindsByRole.get(name) || new Set();
                for (const lk of ['lingerie_peek', 'erotic']) {
                  if (!sameTurn.has(lk) && role.hangers?.[lk] && !role.lockedSlots?.[lk]) role.hangers[lk].dirty = true;
                }
              }
              if (!needDnaUpsert.has(name)) baseOnlyRoles.add(name);
            } else if (WardrobeThemes.isStoryLinkedHanger(hk)) {
              const curHash = computeRoleStoryGarmentHash(role, dnaRec);
              if (oldFmt === newFmt && !oldHanger?.dirty && (!curHash || curHash === oldHanger?.dnaHash)) continue;
              if (curHash) parsedHanger.dnaHash = curHash;
              role.hangers[hk] = parsedHanger;
            } else {
              if (oldFmt === newFmt && !oldHanger?.dirty) continue;
              role.hangers[hk] = parsedHanger;
            }

            role.hangers = WardrobeSnapshots.pruneRoleHangers(role.hangers, activeChoice.hangerKey);
            WardrobeSnapshots.syncLegacyPromptsFromHangers(role);
            role.slotRev[hk] = (role.slotRev[hk] || 0) + 1;
            if (legacySlot !== hk) role.slotRev[legacySlot] = (role.slotRev[legacySlot] || 0) + 1;
            role.rev = (role.rev || 0) + 1;
            store.roles[name] = role;

            if (hasExplicitFloor || Object.keys(store.floorSnapshots).length > 0 || lines.some(l => l.kind === 'scene' || l.kind === 'prop')) {
              const snapCur = snapEntry.roles[name];
              if (!snapCur || hk === activeChoice.hangerKey || !snapCur.outfit) {
                snapEntry.roles[name] = {
                  hangerKey: hk,
                  outfit: { upper: parsedHanger.upper, lower: parsedHanger.lower, details: parsedHanger.details },
                  propPrompt: snapCur?.propPrompt || (role.lastPropFloorId === targetFloorId ? role.lastPropPrompt : 'none') || 'none',
                };
                snapTouched = true;
              }
            }
            const prevSnapHanger = oldHanger ? { upper: oldHanger.upper || '', lower: oldHanger.lower || '', details: oldHanger.details || '' } : null;
            const outfitDiffs = diffThreePart(prevSnapHanger, parsedHanger);
            if (outfitDiffs.length) {
              const hkLabel = hk === 'base' ? '日常原装' : WardrobeThemes.getHangerLabel(hk);
              pushLedger(store, {
                category: 'outfit', floor: targetFloorId, roleName: name, hangerKey: hk,
                summary: `「${name}」${prevSnapHanger ? '更新了' : '新定做了'}【${hkLabel}】${hk === 'base' && dnaApi ? '（已同步至 DNA 服装栏）' : ''}`,
                diffs: outfitDiffs,
                undo: { roleName: name, hangerKey: hk, prevHanger: prevSnapHanger, syncedDna: Boolean(hk === 'base' && dnaApi) },
              });
            }
            events.push({ kind: 'save', name, slot: legacySlot, hangerKey: hk });
          } else if (kind === 'prop') {
            const cp = WardrobeSnapshots.cleanPropPrompt(value);
            role.lastPropPrompt = cp === 'none' ? '' : cp;
            role.lastPropFloorId = cp === 'none' ? -1 : targetFloorId;
            role.rev = (role.rev || 0) + 1;
            store.roles[name] = role;
            const prevSnap = snapEntry.roles[name] || {
              hangerKey: outfitChoice(role, role.castStatus === 'canon', dna?.[name], effGlobalMode, effGlobalGender, 0).hangerKey,
            };
            if (!prevSnap.outfit && role.hangers?.[prevSnap.hangerKey]) {
              const oh = role.hangers[prevSnap.hangerKey];
              prevSnap.outfit = { upper: oh.upper, lower: oh.lower, details: oh.details };
            }
            snapEntry.roles[name] = { ...prevSnap, propPrompt: cp };
            snapTouched = true;
            if (dnaApi && autoArchiveOn) WardrobeDnaBridge.syncRolePropToDna(name, cp, dnaApi);
            events.push({ kind: 'prop', name, prop: cp });
          }
        }

        if (!isHistoricalReroll) {
          if (dnaApi && autoArchiveOn) {
            for (const rn of needDnaUpsert) {
              const r = store.roles[rn];
              if (r?.lookParts) WardrobeDnaBridge.autoUpsertRoleToDna(rn, r, dnaApi);
            }
            for (const rn of baseOnlyRoles) {
              const r = store.roles[rn];
              if (r?.hangers?.base) {
                if (WardrobeDnaBridge.getDnaRole(rn, dnaApi)) WardrobeDnaBridge.syncExistingRoleBaseToDna(rn, r.hangers.base, dnaApi);
                else if (r.lookParts) WardrobeDnaBridge.autoUpsertRoleToDna(rn, r, dnaApi);
              }
            }
            for (const rn of aliasSyncRoles) {
              if (!needDnaUpsert.has(rn) && store.roles[rn]?.aliasText) WardrobeDnaBridge.syncRoleAliasesToDna(rn, store.roles[rn].aliasText, dnaApi);
            }
          }
          if (hasExplicitFloor) {
            for (const [rn, r] of Object.entries(store.roles)) {
              if (r.lastPropPrompt && r.lastPropFloorId >= 0 && r.lastPropFloorId < targetFloorId && !propReportedRoles.has(rn)) {
                r.lastPropPrompt = '';
                r.lastPropFloorId = -1;
                if (dnaApi && autoArchiveOn && WardrobeDnaBridge.getDnaRole(rn, dnaApi)) WardrobeDnaBridge.syncRolePropToDna(rn, 'none', dnaApi);
              }
            }
          }
        }

        if (snapTouched) {
          snapEntry.ts = Date.now();
          store.floorSnapshots[String(targetFloorId)] = snapEntry;
          store.floorSnapshots = WardrobeSnapshots.normalizeFloorSnapshots(store.floorSnapshots);
        }

        if (!isHistoricalReroll && genTouchedRoles.size) {
          const now = Date.now();
          store.lastGenNames = unique([...genTouchedRoles, ...(requestedNames || [])]).slice(0, 32);
          for (const rn of genTouchedRoles) if (store.roles?.[rn]) {
            store.roles[rn].lastGenAt = now;
            if (targetFloorId > 0) store.roles[rn].lastSeenFloor = Math.max(store.roles[rn].lastSeenFloor || 0, targetFloorId);
          }
        }
        if (stale()) return { applied: false, events: [] };
        if (events.length || snapTouched) {
          await save(store);
          if (!isDestroyed) scheduleSync(80, '衣柜造型同步', false);
        }
        return { applied: events.length > 0, events };
      });
    }

    function importLocalRolesToDna(chatKey = currentKey()) {
      return serial(async () => {
        const dnaApi = WardrobeDnaBridge.getDnaApi();
        if (!dnaApi?.patchRoleParts) return { ok: false, imported: 0, reason: 'no_dna_api' };
        const store = await load(chatKey), prevFlag = cfg.wardrobeLockBaseWhenNoDna;
        let imported = 0;
        try {
          cfg.wardrobeLockBaseWhenNoDna = true;
          for (const [name, role] of Object.entries(store.roles || {})) {
            if (role?.lookParts && !WardrobeDnaBridge.getDnaRole(name, dnaApi) && WardrobeDnaBridge.autoUpsertRoleToDna(name, role, dnaApi)?.ok) imported++;
          }
        } finally { cfg.wardrobeLockBaseWhenNoDna = prevFlag; }
        return { ok: true, imported };
      });
    }

    function setRoleCanonicalCid(roleName, cid, chatKey = currentKey(), expectedRev) {
      if (!safeKey(roleName) || !cid || !idToIdx.has(cid)) return Promise.resolve({ ok: false });
      return serial(async () => {
        const store = await load(chatKey), role = store.roles[roleName] || createRole();
        if (expectedRev !== undefined && role.rev !== expectedRev) return { ok: false };
        const idx = idToIdx.get(cid), idTags = idx !== undefined ? identityTags(idx, records[idx]?.[3] || '') : { ctag: '', wtag: '' };
        Object.assign(role, {
          identityMode: 'fanwork', castStatus: 'canon', boundCanonCid: cid,
          canonTag: [idTags.ctag, idTags.wtag].filter(Boolean).join(', ') || String(cid),
          castingPrimaryCid: '', skinSource: 'manual', needsReselect: false, rev: role.rev + 1,
        });
        delete role.previousFace;
        delete store.mutedGreenlightNames[roleName];
        store.roles[roleName] = role;
        if (chatKey === currentKey() && cfg.wardrobeLockBaseWhenNoDna !== false) {
          const dnaApi = WardrobeDnaBridge.getDnaApi();
          if (dnaApi) WardrobeDnaBridge.syncCanonFanworkToDna(roleName, role.canonTag, dnaApi);
        }
        const evicted = await evict(store, cid, recentHits(chatKey));
        await save(store);
        if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '指定同人本尊标签', false);
        return { ok: true, evicted, store: createChatStore(chatKey, store) };
      });
    }

    function bindRoleSkin(roleName, { primaryCid, identityMode, keepSkinTraits, keepOcEyes, keepOcHairStyle, keepOcHairColor, eyeCorrection, faceWeight, cancelledUc, expectedRev } = {}, chatKey = currentKey()) {
      if (!safeKey(roleName) || primaryCid && !idToIdx.has(primaryCid)) return Promise.resolve({ ok: false });
      return serial(async () => {
        const store = await load(chatKey), role = store.roles[roleName] || createRole();
        if (expectedRev !== undefined && role.rev !== expectedRev) return { ok: false };
        const changedCid = primaryCid !== undefined && role.castingPrimaryCid !== (primaryCid || '');
        role.identityMode = primaryCid && identityMode === 'cos_oc' ? 'cos_oc' : 'oc';
        role.boundCanonCid = '';
        delete role.previousFace;
        if (role.castingPrimaryCid && role.castingPrimaryCid !== primaryCid) {
          role.seenFaces = unique([role.castingPrimaryCid, ...(role.seenFaces || [])]).slice(0, RECENT_LIMIT);
          role.rerollNonce++;
        }
        if (primaryCid !== undefined) role.castingPrimaryCid = primaryCid || '';
        role.eyeCorrection = eyeCorrection || 0;
        if (faceWeight !== undefined) role.faceWeight = CastingMatch.clampWeight(faceWeight, 0);
        if (Array.isArray(cancelledUc)) role.cancelledUc = strList(cancelledUc);
        else if (changedCid) role.cancelledUc = [];
        if (typeof keepOcEyes === 'boolean') { role.keepOcEyes = keepOcEyes; role.keepOcTouched = true; }
        if (typeof keepOcHairStyle === 'boolean') { role.keepOcHairStyle = keepOcHairStyle; role.keepOcTouched = true; role._v6119HairMigrated = true; }
        if (typeof keepOcHairColor === 'boolean') { role.keepOcHairColor = keepOcHairColor; role.keepOcTouched = true; }
        if (typeof keepSkinTraits === 'boolean') role.keepSkinTraits = keepSkinTraits;
        Object.assign(role, {
          needsReselect: false, rev: role.rev + 1, skinSource: 'manual',
          castStatus: role.castingPrimaryCid ? 'bound' : 'native_bo',
          castReason: role.castingPrimaryCid ? '' : 'manual_native',
        });
        if (role.castingPrimaryCid) {
          rememberCast(role.castingPrimaryCid);
          const dna = chatKey === currentKey() ? readChatu8DnaRecords() : null;
          captureRoleBoundFormAndHeadHash(roleName, role, dna?.[roleName]);
          const idx = idToIdx.get(role.castingPrimaryCid);
          if (idx !== undefined) {
            const sk = (await readSkins([idx])).get(idx);
            if (sk) {
              role.skinMetaSnap = normalizeSkinMetaSnap({ cid: role.castingPrimaryCid, ctag: sk.ctag, wtag: sk.wtag, tags: sk.tags, outfitTags: sk.outfitTags, trait: sk.trait });
              const plan = buildFacePlan(role, getRoleTraitHints(role, dna?.[roleName]), sk, { forDnaFanwork: true });
              if (plan.positive) skinPlanCache.set(`${role.identityMode}:${role.faceWeight || 0}:${role.castingPrimaryCid}:${(role.cancelledUc || []).join(',')}`, plan.positive);
            }
          }
        } else { delete role.castingBoundForm; role.castingBoundHeadHash = ''; delete role.skinMetaSnap; }
        store.roles[roleName] = role;
        await save(store);
        if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '绑定试镜皮套', false);
        return { ok: true, store: createChatStore(chatKey, store) };
      });
    }

    function resolveBoundCanonHits(chatKey = currentKey(), scanText = '', dnaRecords = null) {
      return serial(async () => {
        const store = await load(chatKey), text = String(scanText || '');
        const mentioned = mentionedDnaNames(text, dnaRecords, dnaNameIndex(dnaRecords));
        const out = [];
        for (const [name, role] of Object.entries(store.roles || {})) {
          if (role.castStatus !== 'canon' || !role.boundCanonCid) continue;
          const idx = idToIdx.get(role.boundCanonCid);
          if (idx === undefined || !records[idx]) continue;
          if (text && !(dnaRecords?.[name] ? mentioned.has(name) : text.includes(name))) continue;
          out.push({ idx, name: records[idx][0], cid: role.boundCanonCid, wtag: workAt(idx), matchedKeys: [name], roleName: name, viaWardrobeCanon: true });
        }
        return out;
      });
    }

    function addRoleAlias(roleName, rawAlias, chatKey = currentKey()) {
      if (!safeKey(roleName)) return Promise.resolve({ ok: false, reason: 'invalid_name' });
      return serial(async () => {
        const store = await load(chatKey), role = store.roles[roleName] || createRole();
        const prev = role.aliasText || '';
        const merged = WardrobeDnaBridge.mergeAliasText(roleName, prev, rawAlias);
        if (!merged) return { ok: false, reason: 'invalid_alias' };
        role.aliasText = merged;
        role.rev = (role.rev || 0) + 1;
        store.roles[roleName] = role;
        const dnaApi = chatKey === currentKey() ? WardrobeDnaBridge.getDnaApi() : null;
        if (dnaApi) WardrobeDnaBridge.syncRoleAliasesToDna(roleName, merged, dnaApi);
        if (merged !== prev) {
          pushLedger(store, { category: 'dna', floor: null, roleName, summary: `「${roleName}」新增触发别称：${merged}`, diffs: [{ field: '别称', before: prev, after: merged }] });
        }
        await save(store);
        if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '更新角色别称', false);
        return { ok: true, aliasText: merged, store: createChatStore(chatKey, store) };
      });
    }

    function renameRole(oldName, rawNewName, chatKey = currentKey()) {
      const newName = String(rawNewName || '').trim();
      if (!safeKey(oldName) || !validName(newName) || oldName === newName) return Promise.resolve({ ok: false, reason: 'invalid_name' });
      return serial(async () => {
        const store = await load(chatKey);
        const src = store.roles[oldName];
        if (!src) return { ok: false, reason: 'not_found' };
        const dst = store.roles[newName];
        let nextRole;
        if (dst) {
          nextRole = createRole({
            ...dst,
            hangers: { ...src.hangers, ...dst.hangers },
            lockedSlots: { ...src.lockedSlots, ...dst.lockedSlots },
            aliasText: WardrobeDnaBridge.mergeAliasText(newName, dst.aliasText, src.aliasText),
            castingPrimaryCid: dst.castingPrimaryCid || src.castingPrimaryCid,
            boundCanonCid: dst.boundCanonCid || src.boundCanonCid,
            lookParts: dst.lookParts || src.lookParts,
            rev: (dst.rev || 0) + 1,
          });
        } else {
          nextRole = createRole({ ...src, aliasText: WardrobeDnaBridge.mergeAliasText(newName, src.aliasText), rev: (src.rev || 0) + 1 });
        }
        store.roles[newName] = nextRole;
        delete store.roles[oldName];
        if (store.mutedGreenlightNames?.[oldName]) { store.mutedGreenlightNames[newName] = store.mutedGreenlightNames[oldName]; delete store.mutedGreenlightNames[oldName]; }
        if (store.rejectedFaces?.[oldName]) { store.rejectedFaces[newName] = unique([...(store.rejectedFaces[newName] || []), ...store.rejectedFaces[oldName]]); delete store.rejectedFaces[oldName]; }
        const dnaApi = chatKey === currentKey() ? WardrobeDnaBridge.getDnaApi() : null;
        if (dnaApi && nextRole.aliasText) WardrobeDnaBridge.syncRoleAliasesToDna(newName, nextRole.aliasText, dnaApi);
        pushLedger(store, { category: 'dna', floor: null, roleName: newName, summary: `将角色「${oldName}」改名迁移为「${newName}」（全部衣架与借脸已保留）`, diffs: [{ field: '姓名', before: oldName, after: newName }] });
        await save(store);
        if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '角色改名迁移', false);
        return { ok: true, merged: Boolean(dst), store: createChatStore(chatKey, store) };
      });
    }

    function syncDnaLedger(chatKey = currentKey(), dnaRecords = null) {
      return serial(async () => {
        const store = await load(chatKey);
        const recs = dnaRecords || (chatKey === currentKey() ? readChatu8DnaRecords() : null);
        if (!recs) return createChatStore(chatKey, store);
        const { entries, latestTsMap } = diffDnaLibraryChanges(recs, store.lastSeenDnaTs);
        if (!entries.length && JSON.stringify(latestTsMap) === JSON.stringify(store.lastSeenDnaTs)) return createChatStore(chatKey, store);
        store.lastSeenDnaTs = latestTsMap;
        for (const e of entries) pushLedger(store, e);
        store.updateLog.sort((a, b) => (b.ts || 0) - (a.ts || 0));
        await save(store);
        return createChatStore(chatKey, store);
      });
    }

    function markLedgerRead(chatKey = currentKey()) {
      return serial(async () => {
        const store = await load(chatKey);
        const latest = Math.max(Date.now(), store.updateLog?.[0]?.ts || 0);
        if ((store.ledgerReadTs || 0) >= latest) return createChatStore(chatKey, store);
        store.ledgerReadTs = latest;
        await save(store);
        return createChatStore(chatKey, store);
      });
    }

    function undoLedgerOutfit(logId, chatKey = currentKey()) {
      return serial(async () => {
        const store = await load(chatKey);
        const item = (store.updateLog || []).find(x => x.id === logId);
        if (!item?.undo || item.undone) return { ok: false, reason: 'not_undoable' };
        const { roleName, hangerKey, prevHanger, syncedDna } = item.undo;
        const role = store.roles[roleName];
        if (!role) return { ok: false, reason: 'role_missing' };
        if (prevHanger) role.hangers[hangerKey] = { ...prevHanger, dirty: false };
        else delete role.hangers[hangerKey];
        WardrobeSnapshots.syncLegacyPromptsFromHangers(role);
        role.rev = (role.rev || 0) + 1;
        item.undone = true;
        if (syncedDna && hangerKey === 'base' && prevHanger && chatKey === currentKey()) {
          const dnaApi = WardrobeDnaBridge.getDnaApi();
          if (dnaApi) WardrobeDnaBridge.syncExistingRoleBaseToDna(roleName, prevHanger, dnaApi);
        }
        await save(store);
        if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '撤回衣服修改', false);
        return { ok: true, store: createChatStore(chatKey, store) };
      });
    }

    function onChatChanged(chatKey = currentKey()) {
      WardrobeDnaBridge.clearLoreCache?.();
      WardrobeDnaBridge.setActiveGenContext({ chatKey, targetFloorId: null });
      WardrobeDnaBridge.getDnaApi();
      return loadChatStore(chatKey);
    }

    return {
      chatSummary() {
        const key = currentKey(), store = cache.get(key), roles = store?.roles || {};
        const names = lastPresent?.chatKey === key ? lastPresent.names : null;
        const presentSet = new Set(names || []);
        const lastGenSet = new Set(store?.lastGenNames || []);
        const totalOverrides = Object.values(roles).filter(r => r && r.outfitOverride && r.outfitOverride !== 'follow').length;
        const quickNames = unique([...(names || []), ...(store?.lastGenNames || []), ...Object.keys(roles).filter(n => roles[n]?.lastGenAt > 0 || roles[n]?.lastSeenFloor > 0 || roles[n]?.castingPrimaryCid || roles[n]?.boundCanonCid || (roles[n]?.outfitOverride && roles[n].outfitOverride !== 'follow'))]);
        quickNames.sort((a, b) => {
          const ra = roles[a] || {}, rb = roles[b] || {};
          return (Number(presentSet.has(b)) - Number(presentSet.has(a))) ||
            (Number(lastGenSet.has(b)) - Number(lastGenSet.has(a))) ||
            ((rb.lastGenAt || 0) - (ra.lastGenAt || 0)) ||
            ((rb.lastSeenFloor || 0) - (ra.lastSeenFloor || 0));
        });
        const quickRoles = quickNames.map(n => {
          const r = roles[n] || {};
          const cid = actorCid(r);
          const idx = cid ? idToIdx.get(cid) : undefined;
          const rec = idx !== undefined ? records[idx] : null;
          return {
            name: n, present: presentSet.has(n),
            castStatus: r.castStatus || 'pending', identityMode: r.identityMode || 'auto',
            cid: cid || '', actorName: rec ? rec[0] : '', actorWork: idx !== undefined ? workAt(idx) : '',
            ctag: rec ? (rec[3] || '') : '',
            outfitOverride: r.outfitOverride || 'follow',
          };
        });
        return { present: names?.length, presentNames: names ? names.slice() : null, records: Object.keys(roles).length,
          exceptions: names?.filter(n => roles[n] && roles[n].outfitOverride !== 'follow').length,
          totalOverrides, quickRoles,
          storyMode: store?.storyMode || 'fanwork',
          globalHangerMode: store?.globalHangerMode || '',
          globalWardrobeGender: store?.globalWardrobeGender || '' };
      },
      getConfig, updateConfig, createRole, createChatStore, loadChatStore, saveChatStore, onChatChanged, closeDb, getRecentCastLru,
      syncChatGlobalFromPreset, resetAllOverridesToFollow, redrawGlobalActiveHangers, clearGlobalRandomOverrides,
      countLegacyUnupgradedHangers, confirmLegacyPaletteUpgrade, redrawAllUnlockedNonBaseHangers,
      markUnlockedNonBaseDirty, setGlobalPaletteColors, setRolePaletteOrSubType,
      captureCandidateMap, captureCandidateRules, captureCandidateSnapshot, setRoleCanonicalCid, bindRoleSkin, resolveBoundCanonHits,
      eyeMaskOf, hairLengthOf, resolveRoleHairLength, getRoleTraitHints, resolveRoleGenderBit,
      readDnaLibrary, dnaForm, dnaHasFanworkIp, auditionHints, matchesTraits, skinMismatch, recentText,
      buildCastingExclusionSets, evictCollidingOcSkinsWhenCanonArrives, filterGreenlightHits,
      sampleCastingCandidates, queryCastingCatalog, listWorkCategories, searchWorksForCasting, updateCastingFilter,
      readChatu8DnaRecords, computeCoarseGarmentHash, computeRoleStoryGarmentHash,
      buildFacePlan, readSkins, faceFor, actorCid, currentCard, hairMaskOf, dnaNameIndex, outfitChoice, recommendFaces, validName,
      resolveFloorContinuityPlan, isRoleFormAppearanceChanged, importLocalRolesToDna,
      canonicalizeReturnedRoleName, addRoleAlias, renameRole, syncDnaLedger, markLedgerRead, undoLedgerOutfit,
      getCurrentHits: () => hitHistory.get(currentKey())?.hits || [],
      detectPresentAndNewRoles, buildWardrobeRelayPayloadAsync, parseAndApplyWardrobeSave,
    };
  })();
