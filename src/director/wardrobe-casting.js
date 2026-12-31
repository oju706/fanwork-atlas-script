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
    const S = WardrobeSnapshots, C = WardrobeContinuity;
    let timelineRevision = 0, verifiedTarget = null, observedTimeline = null, lastRelay = null;
    const bumpIntent = role => { role.intentRev = (role.intentRev || 0) + 1; };

    const optionKeys = ['wardrobeAutoAudition', 'wardrobeLockBaseWhenNoDna', 'wardrobeProtectCanonOutfit', 'wardrobeStrictHairEye', 'wardrobeMinPosts', 'wardrobeRange', 'wardrobeCompact', 'wardrobeShowThumbnails', 'wardrobeFormKeywords', 'wardrobeIncludeAlternates', 'wardrobeSceneTtl'];
    const getConfig = (extended = false) => Object.fromEntries([...optionKeys, 'wardrobeAutoAuditionPending']
      .filter(k => extended || !['wardrobeSceneTtl', 'wardrobeFormKeywords', 'wardrobeIncludeAlternates'].includes(k)).map(k => [k, cfg[k]]));

    function updateConfig(patch = {}) {
      const next = getConfig(true);
      for (const k of optionKeys) {
        if (!own(patch, k)) continue;
        if (k === 'wardrobeSceneTtl' ? !Number.isInteger(patch[k]) || patch[k] < 1 : k === 'wardrobeRange' ? !['balanced', 'popular', 'all'].includes(patch[k]) : k === 'wardrobeMinPosts' ? ![0, 50, 100, 300].includes(patch[k]) : typeof patch[k] !== 'boolean') {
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
      const { castingSecondaryCid, hardLockOutfit, skinMetaSnap, ...fields } = patch;
      const lockedSlots = { ...patch.lockedSlots };
      if (hardLockOutfit) {
        for (const s of legacySlots) if (patch[s + 'Prompt']) lockedSlots[s] = true;
        for (const hk of Object.keys(patch.hangers || {})) if (hk !== 'theme:swimsuit' || !lockedSlots.swimsuit) lockedSlots[hk] = true;
      }
      if (castingSecondaryCid && !patch.castingPrimaryCid && !patch.boundCanonCid) {
        fields.needsReselect = true;
        fields.castStatus = 'pending';
      }
      const snap = normalizeSkinMetaSnap(skinMetaSnap);
      return WardrobeSnapshots.migrateLegacyRole({
        identityMode: 'auto', castStatus: 'pending', boundCanonCid: '', castingPrimaryCid: '',
        castingBoundForm: patch.castingBoundForm, castingBoundHeadHash: String(patch.castingBoundHeadHash || ''),
        keepOcEyes: patch.keepOcEyes === true, keepOcHairStyle: patch.keepOcHairStyle !== false, keepOcHairColor: patch.keepOcHairColor === true,
        keepOcTouched: patch.keepOcTouched === true,
        _v6119HairMigrated: patch._v6119HairMigrated === true || !patch._v692Migrated,
        intentRev: 0, rerollNonce: 0, keepSkinTraits: false, outfitOverride: 'follow',
        overrideViaGlobalRandom: patch.overrideViaGlobalRandom === true,
        inferredGenderBit: patch.inferredGenderBit === 1 || patch.inferredGenderBit === 2 ? patch.inferredGenderBit : 0,
        ...(snap ? { skinMetaSnap: snap } : {}),
        basePrompt: '', eroticPrompt: '', eroticBaseHash: '', eroticDirty: false, swimsuitPrompt: '', swimsuitDirty: false,
        aliasText: String(patch.aliasText || ''),
        lastSeenFloor: 0, lastGenAt: Number(patch.lastGenAt) || 0, genderHint: '', hairHint: '', eyeHint: '', rev: 0, ...fields, lockedSlots,
        faceWeight: CastingMatch.clampWeight(patch.faceWeight, 0),
        cancelledUc: strList(patch.cancelledUc),
        traitHints: { ...patch.traitHints }, slotRev: { ...patch.slotRev }, autoFloors: { ...patch.autoFloors },
      });
    }

    function createChatStore(chatKey, raw = {}) {
      const roles = {};
      for (const [name, role] of Object.entries(raw.roles || {})) {
        if (safeKey(name) && role && typeof role === 'object') roles[dnaForm(name).name] = createRole(role);
      }
      const isBrandNew = !Object.keys(roles).length && !raw.latestScenePrompt &&
        !Object.keys(raw.floorSnapshots || {}).length && !raw.migrationRev && !raw.dnaMigrationRev;
      return {
        version: 692, chatKey, updatedAt: raw.updatedAt || Date.now(),
        storyMode: raw.storyMode === 'original' ? 'original' : 'fanwork',
        globalHangerMode: typeof raw.globalHangerMode === 'string' && raw.globalHangerMode ? raw.globalHangerMode : '',
        globalWardrobeGender: ['仅女角', '仅男角', '男女全员'].includes(raw.globalWardrobeGender) ? raw.globalWardrobeGender : '',
        globalPrimaryColor: WardrobeThemes.sanitizeColorVal(raw.globalPrimaryColor),
        globalSecondaryColor: WardrobeThemes.sanitizeColorVal(raw.globalSecondaryColor),
        paletteSchemaRev: Number(raw.paletteSchemaRev) || (Object.keys(roles).length === 0 ? 1 : 0),
        migrationRev: isBrandNew ? MIGRATION_REV_613 : (Number(raw.migrationRev) || 0),
        dnaMigrationRev: isBrandNew ? MIGRATION_REV_6134 : (Number(raw.dnaMigrationRev) || 0),
        latestScenePrompt: String(raw.latestScenePrompt || ''),
        sceneState: { owner: '', lastMirroredValue: '', confirmedFloorId: null, ...raw.sceneState },
        activeDnaForms: { ...raw.activeDnaForms },
        latestSceneFloorId: Number.isInteger(raw.latestSceneFloorId) ? raw.latestSceneFloorId : -1,
        floorSnapshots: WardrobeSnapshots.normalizeFloorSnapshots(raw.floorSnapshots),
        blockedMatches: { ...raw.blockedMatches }, restoredMatches: { ...raw.restoredMatches },
        activeCandidateMap: { ...raw.activeCandidateMap }, activeCandidateRules: { ...raw.activeCandidateRules },
        activeRequestedNames: strList(raw.activeRequestedNames),
        lastGenNames: strList(raw.lastGenNames),
        updateLog: Array.isArray(raw.updateLog) ? JSON.parse(JSON.stringify(raw.updateLog.slice(0, 40))) : [],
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
      observedTimeline = verifiedTarget = null;
      S.clearTimeline();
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

    const MIGRATION_REV_613 = 613, MIGRATION_REV_6134 = 6134;
    const STRAY_SAVE_TAIL_RE = /\s*\|\s*((?:[ABC]|base)\s*[,，/·]\s*[^|;；]{1,28})$/i;

    function stripStraySaveTail(text) {
      const s = String(text || '');
      const m = s.match(STRAY_SAVE_TAIL_RE);
      if (!m) return { cleaned: s, tags: null, changed: false };
      const cleaned = s.slice(0, m.index).replace(/[\s,;；]+$/, '').trim();
      const tags = WardrobeThemes.parseSaveTagSegment(m[1]);
      return { cleaned, tags, changed: true };
    }

    function cleanHangerTail(hanger) {
      if (!hanger || typeof hanger !== 'object' || !hanger.details) return false;
      const { cleaned, tags, changed } = stripStraySaveTail(hanger.details);
      if (!changed) return false;
      hanger.details = cleaned;
      if (tags?.subType && !hanger.subType) hanger.subType = tags.subType;
      if (tags?.primaryColor && !hanger.primaryColor) hanger.primaryColor = tags.primaryColor;
      if (tags?.secondaryColor && !hanger.secondaryColor) hanger.secondaryColor = tags.secondaryColor;
      return true;
    }

    function runLocalMigration613(store) {
      if (!store || (Number(store.migrationRev) || 0) >= MIGRATION_REV_613) return false;
      let changed = false;
      const v23 = typeof DirectorDualCore !== 'undefined' && DirectorDualCore.normalizeV23Pref
        ? DirectorDualCore.normalizeV23Pref(cfg.directorV23) : null;
      const customLing = String(v23?.lingerieCustomText || '').trim();
      const wantNonLace = Boolean(v23 && ((customLing && !/蕾丝|\blace\b/i.test(customLing)) || (!customLing && v23.lingerieFlavor === 'cotton')));
      for (const role of Object.values(store.roles || {})) {
        if (!role || typeof role !== 'object') continue;
        // 迁移 ①：纯原创模式下退回历史自动塞入的借脸（严禁触碰手选 skinSource === 'manual'）
        if (store.storyMode === 'original' && role.castingPrimaryCid && role.skinSource !== 'manual') {
          if (!role.savedBorrowCid) role.savedBorrowCid = role.castingPrimaryCid;
          role.castingPrimaryCid = '';
          role.castStatus = 'pending';
          role.castReason = '';
          delete role.castingBoundForm;
          role.castingBoundHeadHash = '';
          delete role.skinMetaSnap;
          role.rev = (role.rev || 0) + 1;
          changed = true;
        }
        // 迁移 ③：切净衣架与旧兼容字段末尾粘入的 |A, 粉+白 脏尾巴（连同锁定衣架也仅清语法坏尾巴）
        let hangerTouched = false;
        for (const h of Object.values(role.hangers || {})) {
          if (cleanHangerTail(h)) hangerTouched = true;
        }
        for (const pf of ['basePrompt', 'eroticPrompt', 'swimsuitPrompt']) {
          if (role[pf]) {
            const st = stripStraySaveTail(role[pf]);
            if (st.changed) { role[pf] = st.cleaned; hangerTouched = true; }
          }
        }
        // 迁移 ④：纯棉/无蕾丝内衣设置下，将未锁的旧蕾丝内衣走光衣架静默标脏待重做
        const lpH = role.hangers?.lingerie_peek;
        if (wantNonLace && lpH && !role.lockedSlots?.lingerie_peek) {
          const txt = S.formatThreePartOutfit(lpH);
          if (/\blace\b/i.test(txt) && !/\bcotton\b/i.test(txt) && !lpH.dirty) {
            lpH.dirty = true;
            hangerTouched = true;
          }
        }
        if (hangerTouched) {
          S.syncLegacyPromptsFromHangers(role);
          role.rev = (role.rev || 0) + 1;
          changed = true;
        }
      }
      // 迁移 ③-快照：切净楼层快照内衣服小细节坏尾巴
      for (const snap of Object.values(store.floorSnapshots || {})) {
        for (const rSnap of Object.values(snap?.roles || {})) {
          for (const h of Object.values(rSnap?.outfits || {})) {
            if (cleanHangerTail(h)) changed = true;
          }
        }
      }
      store.migrationRev = MIGRATION_REV_613;
      return true;
    }

    function inheritPureBaseWardrobeToOrigForm(store, dnaApi = WardrobeDnaBridge.getDnaApi()) {
      if (!store?.roles || !dnaApi?.listRoles) return false;
      const list = WardrobeDnaBridge.listRoles(dnaApi);
      if (!list.length) return false;
      const formsByBase = new Map();
      for (const item of list) {
        if (!item?.baseName || item.isSealed) continue;
        if (!formsByBase.has(item.baseName)) formsByBase.set(item.baseName, []);
        formsByBase.get(item.baseName).push(item);
      }
      const supportsMultiFormList = Number(dnaApi.apiVersion || 1) >= 2;
      let changed = false;
      for (const [base, items] of formsByBase) {
        const src = store.roles[base];
        if (!src) continue;
        const origItem = items.find(x => x.formName === '原形');
        const targetItem = origItem || (supportsMultiFormList && items.length === 1 && items[0].formName ? items[0] : null);
        if (!targetItem) continue;
        const form = targetItem.formName;
        const targetKey = `${base}·${form}`;
        if (own(store.roles, targetKey)) continue;
        const hasAsset = Boolean(
          Object.keys(src.hangers || {}).length || src.lookParts ||
          src.castingPrimaryCid || src.boundCanonCid ||
          src.diyPrimaryColor || src.diySecondaryColor || Object.keys(src.diySubTypes || {}).length ||
          (src.outfitOverride && src.outfitOverride !== 'follow') || src.aliasText
        );
        if (!hasAsset) continue;
        const targetDna = targetItem.fields ? targetItem : WardrobeDnaBridge.getDnaRole(base, dnaApi, form);
        const cloned = JSON.parse(JSON.stringify(src));
        if (targetDna) {
          cloned.lookParts = null;
          if (!cloned.lockedSlots?.base) {
            if (cloned.hangers) delete cloned.hangers.base;
            cloned.basePrompt = '';
            cloned.baseDirty = false;
            if (cloned.autoFloors) delete cloned.autoFloors.base;
          }
          if (cloned.skinSource !== 'manual') {
            cloned.castingPrimaryCid = '';
            cloned.skinMetaSnap = null;
            if (cloned.castStatus === 'bound') cloned.castStatus = 'pending';
            delete cloned.castingBoundForm;
            cloned.castingBoundHeadHash = '';
          }
        }
        const migrated = createRole({
          ...cloned,
          castingBoundForm: cloned.skinSource === 'manual' ? form : (form === '原形' ? '原形' : ''),
          lastPropPrompt: '',
          lastPropFloorId: -1,
          rev: (src.rev || 0) + 1,
        });
        S.syncLegacyPromptsFromHangers(migrated);
        store.roles[targetKey] = migrated;
        changed = true;
      }
      return changed;
    }

    function reconcileLegacyDnaSceneOwnership(store, dnaApi = WardrobeDnaBridge.getDnaApi()) {
      if (!store || !dnaApi?.getScene || store.sceneState?.owner) return false;
      const live = dnaApi.getScene();
      if (!live?.env || live.isLocked) return false;
      const target = resolveLiveSceneSummary(store).scenePrompt || '';
      if (target === live.env) {
        store.sceneState.owner = WardrobeDnaBridge.HOOK_ID;
        store.sceneState.lastMirroredValue = live.env;
        return true;
      }
      return WardrobeDnaBridge.syncSceneToDna(target, S.detectLatestAiFloorId(), dnaApi, store.sceneState, () => true, { allowClaimLegacy: true });
    }

    function isRetiredPureBaseKey(name, roles, activeDnaForms, dnaRecords = null) {
      if (!name || name.includes('·')) return false;
      if (own(roles, `${name}·原形`) || activeDnaForms?.[name]) return true;
      const prefix = `${name}·`;
      if (roles && Object.keys(roles).some(k => k.startsWith(prefix))) return true;
      if (dnaRecords) {
        for (const k of Object.keys(dnaRecords)) if (k.startsWith(prefix)) return true;
      }
      return false;
    }

    function reconcileRoleWithAuthoritativeDna(roleName, role, dnaRole, rawDnaRec, { store = null, fromExternalEvent = false, latestFloorId = null } = {}) {
      if (!role || !dnaRole) return false;
      let changed = false;
      const dnaIsMonster = WardrobeDnaBridge.isNonHumanMonsterLook(null, dnaRole.fields);
      if (Boolean(role.isNonHumanMonster) !== dnaIsMonster) {
        role.isNonHumanMonster = dnaIsMonster;
        changed = true;
      }
      const hadLook = Boolean(role.lookParts);
      if (hadLook) { role.lookParts = null; changed = true; }
      const base = role.hangers?.base;
      const wasLocalNoDna = base?.source === 'local_no_dna';
      const rawTs = Number(rawDnaRec?._updated) || 0;
      const dnaClothHash = computeCoarseGarmentHash(dnaRole.fields);
      let staleBase = false;
      if (!role.lockedSlots?.base) {
        const df = dnaRole.fields || {};
        const sameBaseText = base && ['上半身服装', '下半身服装'].some(k => df[k]) &&
          String(base.upper || '').trim() === String(df['上半身服装'] || '').trim() &&
          String(base.lower || '').trim() === String(df['下半身服装'] || '').trim();
        staleBase = Boolean(base && (fromExternalEvent || (rawTs > 0 && rawTs > (role.dnaSyncedTs || 0)) || wasLocalNoDna ||
          (dnaClothHash && dnaClothHash !== role.storyDnaHash && !sameBaseText)));
        if (staleBase) {
          delete role.hangers.base;
          role.basePrompt = '';
          role.baseDirty = false;
          if (role.autoFloors) delete role.autoFloors.base;
          S.syncLegacyPromptsFromHangers(role);
          if (dnaClothHash) role.storyDnaHash = dnaClothHash;
          role.dnaSyncedTs = rawTs || Date.now();
          for (const lk of ['lingerie_peek', 'erotic']) {
            if (role.hangers?.[lk] && !role.lockedSlots?.[lk]) {
              role.hangers[lk].dirty = true;
              if (lk === 'erotic') role.eroticDirty = true;
            }
          }
          bumpIntent(role);
          for (const snap of Object.values(store?.floorSnapshots || {})) {
            if (snap?.roles?.[roleName]?.outfits?.base) delete snap.roles[roleName].outfits.base;
          }
          role.rev = (role.rev || 0) + 1;
          changed = true;
        } else if (rawTs > (role.dnaSyncedTs || 0) || (dnaClothHash && !role.storyDnaHash)) {
          if (rawTs > (role.dnaSyncedTs || 0)) role.dnaSyncedTs = rawTs;
          if (dnaClothHash && !role.storyDnaHash) role.storyDnaHash = dnaClothHash;
        }
      }
      if (WardrobeDnaBridge.hasEquipField(dnaRole)) {
        const dnaEq = String(dnaRole.parts?.weaponEquipment ?? dnaRole.fields?.['武器装备DNA'] ?? '').trim();
        const normEq = /^(?:none|null|无|-)$/i.test(dnaEq) ? '' : dnaEq;
        const hasEqSnap = Object.values(store?.floorSnapshots || {}).some(s => s?.roles?.[roleName]?.equipPrompt !== undefined);
        const freshDna = (rawTs > 0 && rawTs > (role.dnaSyncedTs || 0));
        if (!hasEqSnap && (fromExternalEvent || freshDna || (!role.baseWeaponEquipment && normEq))) role.baseWeaponEquipment = normEq;
        if ((fromExternalEvent || (!hasEqSnap && (freshDna || (!role.weaponEquipment && normEq)))) && role.weaponEquipment !== normEq) {
          role.weaponEquipment = normEq;
          if (fromExternalEvent && !hasEqSnap) role.baseWeaponEquipment = normEq;
          changed = true;
        }
      }
      if (!dnaHasFanworkIp(dnaRole.fields) && role.skinSource === 'auto' && role.castingPrimaryCid) {
        const mismatch = skinMismatch(role, auditionHints(roleName, role, dnaRole.fields));
        if (fromExternalEvent || hadLook || wasLocalNoDna || staleBase || mismatch) {
          role.castingPrimaryCid = '';
          role.skinMetaSnap = null;
          role.castStatus = 'native_bo';
          delete role.castingBoundForm;
          role.castingBoundHeadHash = '';
          role.rev = (role.rev || 0) + 1;
          changed = true;
        }
      }
      return changed;
    }

    function reconcileStoreWithAuthoritativeDna(store, dnaApi = WardrobeDnaBridge.getDnaApi(), rawDnaRecords = null, { targetBase = '', targetFullKey = '', fromExternalEvent = false } = {}) {
      if (!store?.roles || !dnaApi) return false;
      const stripTag = s => String(s || '').replace(/\s*[\[【（(](当前|非当前|永久封印)[\]】）)]$/, '').trim();
      const wantFull = stripTag(targetFullKey), wantBase = stripTag(targetBase);
      const latestFloorId = S.detectLatestAiFloorId();
      let changed = false;
      for (const [roleName, role] of Object.entries(store.roles)) {
        if (!role) continue;
        const dnaRole = WardrobeDnaBridge.getDnaRole(roleName, dnaApi);
        if (!dnaRole || dnaRole.isSealed) continue;
        const dnaFull = stripTag(dnaRole.fullKey) || (dnaRole.formName ? `${dnaRole.baseName}·${dnaRole.formName}` : dnaRole.baseName);
        if (wantFull || wantBase) {
          const hitTarget = (wantFull && (roleName === wantFull || dnaFull === wantFull)) ||
            (wantBase && (dnaRole.baseName === wantBase || roleName === wantBase || roleName.startsWith(wantBase + '·')));
          if (!hitTarget) continue;
        }
        const rawRec = rawDnaRecords?.[roleName] || rawDnaRecords?.[dnaFull] || rawDnaRecords?.[dnaRole.baseName] || null;
        if (reconcileRoleWithAuthoritativeDna(roleName, role, dnaRole, rawRec, { store, fromExternalEvent, latestFloorId })) changed = true;
      }
      return changed;
    }

    function runDnaMigration613(store, dnaApi = WardrobeDnaBridge.getDnaApi()) {
      if (!store || !dnaApi || (Number(store.dnaMigrationRev) || 0) >= MIGRATION_REV_6134) return false;
      if ((Number(store.dnaMigrationRev) || 0) < MIGRATION_REV_613) {
        reconcileLegacyDnaSceneOwnership(store, dnaApi);
        for (const [name, role] of Object.entries(store.roles || {})) {
          if (!role) continue;
          const isOrigRole = role.castStatus === 'native_bo' || (role.identityMode === 'oc' && !role.castingPrimaryCid && !role.boundCanonCid);
          if (!isOrigRole) continue;
          if (role.canonTag) role.canonTag = '';
          WardrobeDnaBridge.clearRoleFanworkInDna(name, dnaApi);
        }
        for (const r of WardrobeDnaBridge.listRoles(dnaApi)) {
          if (!r?.baseName || r.isSealed) continue;
          const full = r.fields ? r : WardrobeDnaBridge.getDnaRole(r.baseName, dnaApi, r.formName || '');
          const det = String(full?.fields?.['衣服小细节'] || full?.parts?.outfitDetails || '');
          if (!det) continue;
          const st = stripStraySaveTail(det);
          if (st.changed && dnaApi.patchRoleParts) {
            try {
              const res = dnaApi.patchRoleParts(r.baseName, { outfitDetails: st.cleaned }, {
                formName: r.formName || '', createIfAbsent: false, skipLockedFields: true,
              });
              if (res?.ok) WardrobeDnaBridge.invalidateCache(false);
            } catch {}
          }
        }
        inheritPureBaseWardrobeToOrigForm(store, dnaApi);
        WardrobeDnaBridge.consumeInheritDirty?.();
      }
      const cleaned = reconcileStoreWithAuthoritativeDna(store, dnaApi, readChatu8DnaRecords());
      store.activeDnaForms = WardrobeDnaBridge.currentForms(dnaApi);
      store.dnaMigrationRev = MIGRATION_REV_6134;
      if (cleaned && !isDestroyed && store.chatKey === currentKey()) {
        lastRelay = null;
        scheduleSync(80, 'DNA存档静默自愈同步', false);
      }
      return true;
    }

    async function loadInternal(chatKey = currentKey()) {
      await ensureReady();
      let store = cache.get(chatKey);
      let needSave = false;
      if (!store && chatLru.includes(chatKey)) {
        const row = await readRow('chats', chatKey) || {};
        await migrate(row);
        store = createChatStore(chatKey, row);
        const dnaRecs = chatKey === currentKey() ? readChatu8DnaRecords() : null;
        const pruned = prunePollutedGhostRoles(store.roles, dnaRecs, store.floorSnapshots);
        if (pruned > 0) needSave = true;
        if (runLocalMigration613(store)) needSave = true;
        if (Array.isArray(row.wildNames)) rememberHits(chatKey, { wild: new Set(row.wildNames.slice(-WILD_NAME_LIMIT)), hits: [], muted: [] });
        cache.set(chatKey, store);
      }
      if (store && chatKey === currentKey()) {
        const dnaApi = WardrobeDnaBridge.getDnaApi();
        if (dnaApi) {
          if (runDnaMigration613(store, dnaApi)) needSave = true;
          else if (WardrobeDnaBridge.consumeInheritDirty?.() && inheritPureBaseWardrobeToOrigForm(store, dnaApi)) needSave = true;
        }
      }
      if (store && needSave) await save(store);
      else if (store && chatLru[0] !== chatKey) {
        chatLru = [chatKey, ...chatLru.filter(k => k !== chatKey)];
        await persist(null);
      }
      return store || createChatStore(chatKey);
    }

    async function load(chatKey) {
      return createChatStore(chatKey, await loadInternal(chatKey));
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
            const pruned = prunePollutedGhostRoles(refreshed.roles, chatKey === currentKey() ? readChatu8DnaRecords() : null, refreshed.floorSnapshots);
            const migLocal = runLocalMigration613(refreshed);
            const migDna = chatKey === currentKey() ? runDnaMigration613(refreshed) : false;
            cache.set(chatKey, refreshed);
            if (pruned > 0 || migLocal || migDna) await save(refreshed);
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
          const globalChange = snapshot.globalHangerMode !== previous.globalHangerMode ||
            snapshot.globalWardrobeGender !== previous.globalWardrobeGender;
          let changedIntent = old && ((globalChange && role.outfitOverride === 'follow') ||
            ['outfitOverride', 'diyPrimaryColor', 'diySecondaryColor', 'diySubTypes', 'lockedSlots']
              .some(k => JSON.stringify(old[k]) !== JSON.stringify(role[k])));
          if (!old || JSON.stringify(role) !== JSON.stringify(old)) role.rev = Math.max(role.rev, old?.rev || 0) + 1;
          for (const s of legacySlots) {
            if (old && (old[s + 'Prompt'] !== role[s + 'Prompt'] || old[s + 'Dirty'] !== role[s + 'Dirty'] || old.lockedSlots[s] !== role.lockedSlots[s])) {
              role.slotRev[s] = (old.slotRev[s] || 0) + 1;
            }
          }
          for (const hk of new Set([...Object.keys(old?.hangers || {}), ...Object.keys(role.hangers || {})])) {
            const a = WardrobeSnapshots.formatThreePartOutfit(old?.hangers?.[hk]), b = WardrobeSnapshots.formatThreePartOutfit(role.hangers?.[hk]);
            if (old && (a !== b || Boolean(old?.hangers?.[hk]?.dirty) !== Boolean(role.hangers?.[hk]?.dirty) || old.lockedSlots?.[hk] !== role.lockedSlots?.[hk])) {
              changedIntent = true;
              delete role.autoFloors[hk];
              role.slotRev[hk] = (old.slotRev[hk] || 0) + 1;
            }
          }
          if (old) role.intentRev = Math.max(old.intentRev || 0, role.intentRev || 0);
          if (changedIntent) bumpIntent(role);
        }
        snapshot.floorSnapshots = WardrobeSnapshots.normalizeFloorSnapshots(snapshot.floorSnapshots);
        skinPlanCache.clear();
        WardrobeDnaBridge.invalidateCache?.(false);
        await save(snapshot);
        if (!isDestroyed && snapshot.chatKey === currentKey()) scheduleSync(80, '衣柜造型同步', false);
        return createChatStore(snapshot.chatKey, snapshot);
      });
    }

    const captureCandidateMap = k => { const s = cache.get(k); return s ? { ...s.activeCandidateMap } : null; };
    const captureCandidateRules = k => { const s = cache.get(k); return s ? { ...s.activeCandidateRules } : null; };

    function captureCandidateSnapshot(chatKey = currentKey(), floorOrPayload = null, previous = null) {
      const payload = floorOrPayload && typeof floorOrPayload === 'object' ? floorOrPayload : null;
      const requestId = String(payload?.id ?? payload?.requestId ?? '');
      const ctx = stAdapter.getContext(), frames = S.timeline(ctx), latest = S.detectLatestAiFloorId(ctx);
      observedTimeline = frames;
      const explicit = toFloor(payload ? payload.floorId ?? payload.messageId ?? payload.mesId : floorOrPayload);
      const store = cache.get(chatKey) || createChatStore(chatKey);
      // 同一请求在生图前同步后会重新采样，不能二次消耗下一次操作的凭证。
      const operation = previous ? (previous.requestId === requestId && previous.confidence === 'operation' && requestValid(previous, chatKey) ? previous : null)
        : verifiedTarget && verifiedTarget.chatKey === chatKey && verifiedTarget.revision === timelineRevision ? verifiedTarget : null;
      const located = payload ? C.locate(payload, frames, explicit, operation, ctx) : { targetFloorId: explicit, confidence: 'direct' };
      if (payload && !previous) verifiedTarget = null;
      // 旧单核调用只有 id，没有智绘姬 prompt。真实 prompt 一律要求已验证的楼层。
      const legacy = payload && !('prompt' in payload) && explicit === null && !WardrobeDnaBridge.isDnaSendEnabled();
      if (legacy && located.targetFloorId === null) Object.assign(located, { targetFloorId: latest, confidence: 'legacy' });
      const { targetFloorId, confidence } = located;
      const writePolicy = payload && (targetFloorId === null || payload.testMode || payload.__fgMoyutaiSandboxReq) ? 'restricted'
        : latest !== null && targetFloorId !== null && targetFloorId < latest ? 'snapshot' : 'latest';
      const continuityPlan = resolveFloorContinuityPlan(chatKey, targetFloorId, '', '', store, frames);
      const roleRevisions = {};
      for (const [name, r] of Object.entries(store.roles || {})) {
        const hangerFormats = {};
        for (const [hk, hv] of Object.entries(r.hangers || {})) hangerFormats[hk] = WardrobeSnapshots.formatThreePartOutfit(hv);
        roleRevisions[name] = {
          rev: r.rev || 0, intentRev: r.intentRev, slotRev: { ...r.slotRev },
          basePrompt: r.basePrompt || '', eroticPrompt: r.eroticPrompt || '', swimsuitPrompt: r.swimsuitPrompt || '',
          hangerFormats,
        };
      }
      const meta = {};
      for (const [k, v] of Object.entries(candidateMetaCache.get(chatKey) || {})) meta[k] = { ...v };
      const reqNames = (store.activeRequestedNames || []).slice();
      if (reqNames.length && writePolicy === 'latest') {
        const now = Date.now();
        store.lastGenNames = reqNames;
        for (const rn of reqNames) if (store.roles?.[rn]) store.roles[rn].lastGenAt = now;
      }
      return {
        requestId, chatKey, indexVersion, diyRevision, chatSessionEpoch, chatEpoch: chatSessionEpoch, timelineRevision,
        targetFloorId, confidence, continuityPlan, writePolicy, messageFingerprint: '', swipeId: null,
        ...S.identity(frames.get(targetFloorId)),
        candidates: { ...store.activeCandidateMap }, rules: { ...store.activeCandidateRules },
        requestedNames: reqNames,
        meta, roleRevisions,
      };
    }

    function requestValid(record, key = currentKey()) {
      if (!record) return true;
      if (isDestroyed || record.invalid || record.writePolicy === 'restricted' || record.chatKey !== key ||
          record.chatKey !== currentKey() || record.chatEpoch !== chatSessionEpoch ||
          record.indexVersion !== indexVersion || record.diyRevision !== diyRevision) return false;
      if (!record.messageFingerprint) return record.confidence === 'direct' && record.timelineRevision === timelineRevision;
      return S.matchesFrame(record, S.timeline().get(record.targetFloorId));
    }

    function verifyOperationTarget(floorId, chatKey = currentKey()) {
      const frame = S.timeline().get(toFloor(floorId));
      verifiedTarget = frame && chatKey === currentKey() ? { ...S.identity(frame), revision: timelineRevision, chatKey } : null;
      return !!verifiedTarget;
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

    function resolveIsNonHumanMonster(role, dnaRec = null, hints = null, inMonsterSet = false) {
      if (hints?.genderMask === 1 || hints?.genderMask === 2) return false;
      if (resolveRoleGenderBit(role, dnaRec) !== 0) return false;
      if (WardrobeDnaBridge.isNonHumanMonsterLook(role?.lookParts, dnaRec)) return true;
      if (role?.lookParts || dnaRec) return false;
      return Boolean(role?.isNonHumanMonster || inMonsterSet);
    }

    function clearGlobalRandomOverrides(store) {
      let cleared = 0;
      for (const role of Object.values(store?.roles || {})) {
        if (role?.overrideViaGlobalRandom) {
          role.outfitOverride = 'follow';
          bumpIntent(role);
          delete role.overrideViaGlobalRandom;
          cleared++;
        }
      }
      return cleared;
    }

    function pruneGlobalRandomOverridesByGender(store, effGender, dnaRecords = null) {
      if (!store?.roles || !effGender || effGender === '男女全员') return 0;
      const want = effGender === '仅男角' ? 2 : 1;
      let cleared = 0;
      for (const [rn, role] of Object.entries(store.roles)) {
        if (!role?.overrideViaGlobalRandom) continue;
        const dna = dnaRecords?.[rn] || WardrobeDnaBridge.getDnaRole(rn)?.fields || null;
        if (resolveRoleGenderBit(role, dna) !== want) {
          role.outfitOverride = 'follow';
          bumpIntent(role);
          delete role.overrideViaGlobalRandom;
          cleared++;
        }
      }
      return cleared;
    }

    function applyGlobalRandomThemes(store, roleNames = [], effGender = '仅女角', dnaRecords = null) {
      const dna = dnaRecords || readChatu8DnaRecords();
      const gender = ['仅女角', '仅男角', '男女全员'].includes(effGender) ? effGender : (store?.globalWardrobeGender || '仅女角');
      const want = gender === '仅男角' ? 2 : 1;
      pruneGlobalRandomOverridesByGender(store, gender, dna);
      const eligible = unique(roleNames).filter(rn => {
        if (isRetiredPureBaseKey(rn, store?.roles, store?.activeDnaForms, dna)) return false;
        const rec = dna?.[rn] || WardrobeDnaBridge.getDnaRole(rn)?.fields || null;
        if (resolveIsNonHumanMonster(store?.roles?.[rn], rec)) return false;
        if (gender === '男女全员') return true;
        return resolveRoleGenderBit(store?.roles?.[rn], rec) === want;
      });
      if (eligible.length >= 2) {
        const pm = WardrobeThemes.pickRandomThemesForRoles(eligible, Object.fromEntries(eligible.map(n => [n, store.roles?.[n]?.outfitOverride])));
        for (const [rn, hk] of Object.entries(pm)) {
          const r = (store.roles[rn] ||= createRole());
          r.outfitOverride = hk;
          r.overrideViaGlobalRandom = true;
          bumpIntent(r);
        }
        return { multi: true, pickedMap: pm, eligible };
      }
      const picked = WardrobeThemes.pickRandomThemeKey({ currentKey: store?.globalHangerMode });
      store.globalHangerMode = picked;
      clearGlobalRandomOverrides(store);
      return { multi: false, pickedKey: picked, eligible };
    }

    function syncChatGlobalFromPreset({ wardrobeMode, wardrobeGender } = {}, chatKey = currentKey()) {
      const mapped = wardrobeMode !== undefined
        ? ({ 原装: '', 内衣走光: 'lingerie_peek', 色气暴改: 'erotic', 直球走光: 'direct_peek', 泳装: 'theme:swimsuit' })[wardrobeMode]
        : undefined;
      function applyGlobal(store) {
        const gender = ['仅女角', '仅男角', '男女全员'].includes(wardrobeGender) ? wardrobeGender : store.globalWardrobeGender;
        const changed = (mapped !== undefined && store.globalHangerMode !== mapped) || store.globalWardrobeGender !== gender;
        if (changed) for (const r of Object.values(store.roles)) if (r.outfitOverride === 'follow') bumpIntent(r);
        store.globalWardrobeGender = gender;
        if (mapped !== undefined) store.globalHangerMode = mapped;
        const pruned = wardrobeGender !== undefined ? pruneGlobalRandomOverridesByGender(store, gender) : 0;
        return (mapped !== undefined && clearGlobalRandomOverrides(store) > 0) || pruned > 0 || changed;
      }
      const cached = cache.get(chatKey);
      const immediate = cached && applyGlobal(cached);
      return serial(async () => {
        const store = await load(chatKey);
        if (applyGlobal(store) || immediate) await save(store);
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
            bumpIntent(role);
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
          bumpIntent(role);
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
            bumpIntent(role);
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
          bumpIntent(role);
          role.rev = (role.rev || 0) + 1;
          store.roles[roleName] = role;
          await save(store);
          if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '单人改造配色/版型更新', false);
        }
        return { ok: true, changed: colorChanged || subChanged, dirtyCount, store: createChatStore(chatKey, store) };
      });
    }

    function redrawAllUnlockedNonBaseHangers(chatKey = currentKey(), onlyHangerKey = '') {
      return serial(async () => {
        const store = await load(chatKey);
        let count = 0;
        for (const role of Object.values(store.roles || {})) {
          const touched = markUnlockedNonBaseDirty(role, onlyHangerKey);
          if (!touched) continue;
          count += touched;
          bumpIntent(role);
          role.rev = (role.rev || 0) + 1;
          if (onlyHangerKey) role.slotRev[onlyHangerKey] = (role.slotRev[onlyHangerKey] || 0) + 1;
        }
        if (count > 0) {
          await save(store);
          if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, onlyHangerKey ? '内衣款式更新' : '重刷未锁改造衣架', false);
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
        const store = await loadInternal(chatKey);
        const traits = rawHits.length && floors?.length ? detectPresentAndNewRoles(store, '', floors, rawHits, dna).traits : null;
        const { hits, mutedHits, changed } = classifyHits(store, rawHits, dna, traits);
        if (changed) await save(store);
        return { hits, mutedHits };
      });
    }

    function getChatStoryMode(chatKey = currentKey()) {
      return serial(() => loadInternal(chatKey).then(s => s?.storyMode || 'fanwork', () => 'fanwork'));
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

    const UNSAFE_SPEAKER_WORD_RE = /(?:不知|知道|说道|问道|笑道|答道|喊道|暗道|心道|心想|思忖|思索|寻思|摇头|点头|转身|抬头|低头|回头|侧头|皱眉|挑眉|叹气|叹息|叹了|冷笑|苦笑|轻笑|微笑|大笑|倒吸|深吸|屏住|看着|望着|盯着|瞥了|听见|听到|觉得|感到|以为|发现|明白|意识|自己|对方|两人|众人|大家|有人|没人|少女|少年|男人|女人|女子|男子|女孩|男孩|身影|声音|目光|眼神|脸色|神色|嘴角|眉宇|语气|心头|心中|心里|脑海|耳边|眼前|身后|身旁|突然|忽然|不由|不禁|似乎|仿佛|好像|果然|竟然|居然|顿时|立刻|连忙|急忙|缓缓|慢慢|轻轻|微微|默默|静静|一边|一面|如此|这样|那样|什么|怎么|为何|多少|轻声|低声|小声|大声|高声|沉声|冷声|柔声|齐声|失声|厉声|闷声|娇声|颤声|哑声|朗声|怒声|喝声|喃喃|低语|轻语|耳语|开口|出声|应声|随口|顺口)/;
    const UNSAFE_SPEAKER_PARTICLE_RE = /[的得地着了过把被向往从在给对朝却便就才又也都还只正再更很太真并已曾将要会能可]/;
    const isPlausibleUntaggedSpeaker = raw => {
      const s = String(raw || '').trim();
      if (!validName(s)) return false;
      const len = [...s].length;
      if (s.includes('·') ? (len < 2 || len > 9) : (len < 2 || len > 5)) return false;
      return !UNSAFE_SPEAKER_WORD_RE.test(s) && !UNSAFE_SPEAKER_PARTICLE_RE.test(s);
    };
    function prunePollutedGhostRoles(roles, dnaRecords = null, floorSnapshots = null) {
      if (!roles || typeof roles !== 'object') return 0;
      const ctx = stAdapter.getContext(), card = currentCard(ctx);
      const uName = String(ctx?.name1 || ctx?.userName || '').trim();
      const dnaNames = dnaNameIndex(dnaRecords);
      let pruned = 0;
      for (const [name, r] of Object.entries(roles)) {
        if (!r || isPlausibleUntaggedSpeaker(name)) continue;
        if (dnaRecords?.[name] || dnaNames.has(name) || (card?.name && name === card.name) || (uName && name === uName)) continue;
        if (r.skinSource === 'manual' || r.castStatus === 'canon') continue;
        const unsafeWord = UNSAFE_SPEAKER_WORD_RE.test(name);
        if (!unsafeWord) {
          if (r.castingPrimaryCid || r.boundCanonCid || r.identityMode !== 'auto' || r.castStatus === 'native_bo') continue;
          if (r.lookParts || r.basePrompt || r.eroticPrompt || r.swimsuitPrompt || Object.keys(r.hangers || {}).length > 0) continue;
          if (r.aliasText || r.genderHint || r.hairHint || r.eyeHint || (r.outfitOverride && r.outfitOverride !== 'follow') || r.lastGenAt > 0) continue;
        }
        delete roles[name];
        if (floorSnapshots && typeof floorSnapshots === 'object') {
          for (const snap of Object.values(floorSnapshots)) {
            if (snap?.roles && Object.prototype.hasOwnProperty.call(snap.roles, name)) delete snap.roles[name];
          }
        }
        pruned++;
      }
      return pruned;
    }
    const FODDER_MOB_NAME_RE = /^(?:(?:一只|一群|数只|几名|多名|成群)?(?:哥布林|史莱姆|骷髅兵?|僵尸|丧尸|魔物|怪物|野狼|灰狼|魔狼|毒蛛|蜘蛛|蝙蝠|老鼠|强盗|山贼|盗贼|土匪|喽啰|杂兵|小怪|士兵|卫兵|守卫|骑士兵|佣兵|步兵|弓手|兽人兵?|蜥蜴人|食尸鬼|触手怪|虫族|亡灵)(?:[甲乙丙丁戊己庚辛壬癸A-Z0-9一二三四五六七八九十]+|们|群|队|众|兵|小队)?)$/i;
    const MONSTER_EPITHET_TAIL_SRC = '深渊魔龙|守门巨像|守门兽|触手魔|构装体|吞噬者|深渊魔|巨龙|魔龙|古龙|骨龙|冰龙|火龙|黑龙|白龙|邪龙|幼龙|巨像|石像|骨像|魔像|狼王|狮王|蛛皇|蛛后|母皇|蛇王|魔兽|异兽|巨兽|凶兽|妖兽|古兽|神兽|巨蟒|大蛇|机甲|魔神|领主|霸主|暴君|主宰';
    const MONSTER_EPITHET_TAIL_RE = new RegExp(`(?:${MONSTER_EPITHET_TAIL_SRC})$`);
    const MONSTER_UNSAFE_PHRASE_RE = /(?:小心|快跑|快躲|快看|别碰|不要|那头|这头|那只|这只|一头|一只|[,，。！？；：、\s])/;
    const MONSTER_BARE_PREFIX_SPLIT_RE = /(?:看见|望向|盯着|面对|迎战|遭遇|直面|召唤出?|指向|发现|遇见|遇上)/g;
    const MONSTER_BARE_LEAD_STRIP_RE = /^(?:那头|这头|那只|这只|一头|一只|巨型|巨大的|庞大的|可怕的)+/;
    const MONSTER_BARE_SCAN_RE = new RegExp(`(?:^|[\\n。！？；，、\\s])([\\u3400-\\u9fff·]{1,18}?(?:${MONSTER_EPITHET_TAIL_SRC}))(?![龙兽像皇蟒蛇])([^。\\n！？；]{0,18})(咆哮|嘶吼|低吼|怒吼|扑击|挥爪|甩尾|吐息|喷吐|盘踞|振翼|凝视|锁定|威压|破土而出|显露真身)`, 'g');
    const validName = name => safeKey(name) && !FODDER_MOB_NAME_RE.test(String(name || '').trim()) && !/^(?:系统.*|任务.*|状态栏|提示|时间|日期|地点|场景|心声|旁白|天气.*|环境|描述|章节|众人|所有人|群聊|消息|内容|对话|他|她|我|你|角色|user|char|system|assistant|narrator|\d+)$/i.test(name);
    const original = role => ['oc', 'cos_oc'].includes(role?.identityMode);
    function detectPresentAndNewRoles(store, scanText, recentFloors, greenlightHits = [], dnaRecords = null) {
      prunePollutedGhostRoles(store?.roles, dnaRecords, store?.floorSnapshots);
      const roles = store.roles || {}, names = dnaNameIndex(dnaRecords), confirmed = new Set(), uncertain = new Set(), taggedNames = new Set(), monsterNames = new Set();
      const ctx = stAdapter.getContext(), card = currentCard(ctx);
      const opening = !recentFloors?.length && !scanText || recentFloors?.length === 1 && Number(recentFloors[0]?.id) === 0;
      const text = recentText(scanText || (opening && ctx?.chat?.length === 1 ? ctx.chat[0].mes : ''), recentFloors);
      const register = name => { if (validName(name) && !names.has(name)) names.set(name, name); };
      const roleKnown = new Set([...Object.keys(roles), ...Object.keys(store.activeDnaForms || {})]);
      for (const [name, r] of Object.entries(roles)) {
        register(name);
        if (r?.aliasText) {
          const base = dnaForm(name, roleKnown).base;
          const activeTarget = names.get(base) || (store.activeDnaForms?.[base] ? `${base}·${store.activeDnaForms[base]}` : name);
          for (const a of r.aliasText.split(/[,，、;/|\s]+/)) {
            const w = a.trim();
            if (w && [...w].length >= 2 && validName(w) && !names.has(w)) names.set(w, activeTarget);
          }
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
      for (const m of text.matchAll(/[【《]([^【】《》\n]{2,18})[】》]/g)) {
        const n = m[1].trim();
        if (!validName(n) || FODDER_MOB_NAME_RE.test(n) || MONSTER_UNSAFE_PHRASE_RE.test(n) ||
            UNSAFE_SPEAKER_WORD_RE.test(n) || UNSAFE_SPEAKER_PARTICLE_RE.test(n)) continue;
        if (MONSTER_EPITHET_TAIL_RE.test(n) || (n.includes('·') && MONSTER_EPITHET_TAIL_RE.test(n.split('·')[0].trim()))) {
          register(n);
          const mapped = names.get(n) || n;
          if (validName(mapped)) monsterNames.add(mapped);
        }
      }
      for (const m of text.matchAll(MONSTER_BARE_SCAN_RE)) {
        let cand = m[1].trim();
        let splitAt = -1;
        for (const sm of cand.matchAll(MONSTER_BARE_PREFIX_SPLIT_RE)) splitAt = sm.index + sm[0].length;
        if (splitAt > 0) cand = cand.slice(splitAt);
        cand = cand.replace(MONSTER_BARE_LEAD_STRIP_RE, '').trim();
        if (!cand || cand.length < 2 || cand.length > 12 || !validName(cand) || FODDER_MOB_NAME_RE.test(cand) ||
            MONSTER_UNSAFE_PHRASE_RE.test(cand) || UNSAFE_SPEAKER_WORD_RE.test(cand) || UNSAFE_SPEAKER_PARTICLE_RE.test(cand)) continue;
        register(cand);
        const mapped = names.get(cand) || cand;
        if (validName(mapped)) monsterNames.add(mapped);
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
      for (const mn of monsterNames) if (validName(mn)) present.add(mn);
      const descriptions = collectDescriptions(text, names), traits = new Map(), eligibleNames = [], presentNames = [...present].filter(validName);
      for (const name of presentNames) {
        const role = roles[name], dna = dnaRecords?.[name];
        const hints = auditionHints(name, role, dna, text, { names, card, descriptions });
        const isMonster = resolveIsNonHumanMonster(role, dna, hints, monsterNames.has(name));
        if (isMonster) monsterNames.add(name);
        else monsterNames.delete(name);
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
        if (!isMonster && cfg.wardrobeAutoAudition && store.storyMode !== 'original' && CastingMatch.canMatch(hints) && !confirmed.has(name) && !uncertain.has(name) && role?.skinSource !== 'manual' &&
            !role?.needsReselect && role?.castStatus !== 'native_bo' && role?.identityMode !== 'cos_oc' &&
            (!role?.castingPrimaryCid || role.skinSource === 'auto' && skinMismatch(role, hints))) eligibleNames.push(name);
      }
      if (presentNames.length && store?.chatKey && store.chatKey === currentKey()) lastPresent = { chatKey: store.chatKey, names: presentNames.slice() };
      return { presentNames, eligibleNames, pendingNames: eligibleNames, traits, confirmed, uncertain, taggedNames, monsterNames, text, card, names, descriptions };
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
          meta[code] = { cid: choice.cid, ctag: choice.ctag, wtag: choice.wtag, tags: choice.tags, trait: choice.trait };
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
      const isMonster = resolveIsNonHumanMonster(role, dna);
      const genderBit = resolveRoleGenderBit(role, dna, trait);
      const gm = mapModeToHangerAndEffective(mode), globalIsTheme = WardrobeThemes.isThemeHanger(gm.hangerKey);
      const applies = !isMonster && (gender === '男女全员' || genderBit === (gender === '仅男角' ? 2 : 1));
      const om = override !== 'follow' ? mapModeToHangerAndEffective(override) : null;
      const protect = override === 'original' || override === 'base' || (override === 'follow' && isMonster) || (override === 'follow' && isCanon && cfg.wardrobeProtectCanonOutfit && !globalIsTheme);
      const effectiveMode = protect ? 'original' : om ? om.effectiveMode : applies ? gm.effectiveMode : 'original';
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
      const local = role.hangers?.base;
      const sameBase = local && ['上半身服装', '下半身服装'].some(k => dnaRec?.[k]) &&
        [local.upper, local.lower].every((v, i) => String(v || '').trim() === String(dnaRec?.[['上半身服装', '下半身服装'][i]] || '').trim());
      for (const hk of ['lingerie_peek', 'erotic']) {
        const h = role.hangers?.[hk];
        if (h && (h.upper || h.lower || h.details) && !role.lockedSlots?.[hk] && !h.dirty) {
          const boundHash = h.dnaHash || (hk === 'erotic' ? role.eroticBaseHash : '') || role.storyDnaHash;
          if (boundHash !== curHash && (!boundHash || sameBase || role.storyDnaHash === curHash && !role.hashAligned)) {
            h.dnaHash = curHash;
            if (hk === 'erotic') role.eroticBaseHash = curHash;
            touched = true;
          } else if (boundHash && boundHash !== curHash) {
            h.dirty = true;
            if (hk === 'erotic') role.eroticDirty = true;
            touched = true;
          }
        }
      }
      if (role.storyDnaHash !== curHash || !role.hashAligned) { role.storyDnaHash = curHash; role.hashAligned = true; touched = true; }
      return touched;
    }

    const actorCid = role => role.boundCanonCid || role.castingPrimaryCid;
    function faceFor(role, hints, skin, canon, conflict = false) {
      const suspended = !canon && role.skinSource !== 'manual' && role.castingPrimaryCid &&
        (conflict || !skin || skin.unverified || CastingMatch.grade(hints, skin, false) === null);
      return { ...buildFacePlan(canon ? { ...role, identityMode: 'fanwork' } : role, hints, suspended ? {} : skin), suspended: !!suspended };
    }

    function skinCacheKey(role, isCanon, cid, hints) {
      return JSON.stringify([cid, isCanon, role.identityMode, role.faceWeight, role.cancelledUc,
        role.keepSkinTraits, role.removeUnknown, ...['ears', 'glasses', 'headwear', 'halo', 'wings', 'horns', 'tail']
          .map(k => [hints[k], hints[k + 'Tag']])]);
    }

    function resolveSyncSkinPlan(role, isCanon, dnaRec = null, roleName = '') {
      const empty = { fanworkPositive: '', negative: '' };
      const cid = isCanon ? role.boundCanonCid : role.castingPrimaryCid;
      if (!cid) return empty;
      const hints = auditionHints(roleName, role, dnaRec);
      const snap = role.skinMetaSnap?.cid === cid ? role.skinMetaSnap : null;
      const idx = idToIdx.get(cid), rec = idx !== undefined ? records[idx] : null;
      const cachedSk = CastingMatch.getCachedSkin?.(cid);
      const tags = snap?.ctag ? { ctag: snap.ctag, wtag: snap.wtag } : (cachedSk?.ctag ? { ctag: cachedSk.ctag, wtag: cachedSk.wtag } : (idx !== undefined ? identityTags(idx, rec?.[3] || '') : { ctag: '', wtag: '' }));
      if (!tags.ctag) return { fanworkPositive: isCanon ? String(cid) : '', negative: '' };
      const skinObj = snap?.tags?.length ? snap : (cachedSk?.tags?.length ? cachedSk : { cid, ctag: tags.ctag, wtag: tags.wtag, tags: rec?.[3] || '', trait: idx !== undefined ? traitAt(idx) : 0 });
      const targetRole = isCanon ? { ...role, identityMode: 'fanwork' } : role;
      const dnaPlan = buildFacePlan(targetRole, hints, skinObj, { forDnaFanwork: true });
      const ck = skinCacheKey(role, isCanon, cid, hints);
      return {
        fanworkPositive: skinPlanCache.has(ck) ? skinPlanCache.get(ck) : (dnaPlan.positive || ''),
        negative: dnaPlan.negative || '',
      };
    }

    function resolveSyncSkinPositive(role, isCanon, dnaRec = null, roleName = '') {
      return resolveSyncSkinPlan(role, isCanon, dnaRec, roleName).fanworkPositive;
    }

    function sceneTtl() {
      const ttl = cfg.wardrobeSceneTtl || 6;
      if (ttl !== 6) return ttl;
      const gen = typeof DirectorBridge !== 'undefined'
        ? (DirectorBridge.getPresetGen ? DirectorBridge.getPresetGen() : (DirectorBridge.capture()?.gen || 0))
        : 0;
      return gen > 0 && gen < 29 ? 8 : ttl;
    }

    function resolveLiveSceneSummary(store, frames = null) {
      const ttl = sceneTtl();
      if (!store) return { scenePrompt: '', confirmedFloorId: null, age: 0, expired: false, sceneTtl: ttl };
      if (store.sceneState?.isLocked) {
        return { scenePrompt: store.latestScenePrompt || '', confirmedFloorId: store.sceneState.confirmedFloorId ?? store.latestSceneFloorId, age: 0, expired: false, sceneTtl: ttl };
      }
      const latestAiFloorId = S.detectLatestAiFloorId();
      if (latestAiFloorId === null) return { scenePrompt: '', confirmedFloorId: null, age: 0, expired: false, sceneTtl: ttl };
      const tl = frames || S.timeline();
      const rows = C.history(store, latestAiFloorId, tl);
      return { ...C.sceneAt(store, rows, latestAiFloorId, tl, ttl, true), sceneTtl: ttl };
    }

    function resolveFloorContinuityPlan(chatKey = currentKey(), rawTargetFloorId = null, modeOverride = '', genderOverride = '',
        store = cache.get(chatKey), frames = S.timeline()) {
      if (!store) return null;
      const latestAiFloorId = S.detectLatestAiFloorId();
      const parsedTarget = toFloor(rawTargetFloorId);
      const targetFloorId = parsedTarget ?? latestAiFloorId;
      const isHistoricalReroll = latestAiFloorId !== null && targetFloorId !== null && targetFloorId < latestAiFloorId;
      const rows = C.history(store, targetFloorId, frames);
      const isSameLatestReroll = parsedTarget !== null && !isHistoricalReroll && rows[0]?.floorId === targetFloorId;
      const modeState = isHistoricalReroll ? 'historical_reroll' : isSameLatestReroll ? 'same_floor_reroll' : 'advance_latest';
      const api = WardrobeDnaBridge.getDnaApi(), dnaRecords = readChatu8DnaRecords();
      const currentForms = WardrobeDnaBridge.currentForms(api);
      const activeDnaForms = { ...currentForms };
      if (isHistoricalReroll) {
        const seen = new Set();
        for (const row of rows) for (const [base, form] of Object.entries(row.activeDnaForms)) {
          if (seen.has(base)) continue;
          seen.add(base);
          const hit = WardrobeDnaBridge.getDnaRole(base, api, form);
          if (hit && !hit.isSealed && hit.formName === form) activeDnaForms[base] = form;
        }
      }
      const { rawMode, gender } = resolveEffectiveGlobalMode(store, modeOverride, genderOverride);
      const dnaSendOn = WardrobeDnaBridge.isDnaSendEnabled(api);
      const ttl = sceneTtl(), scene = C.sceneAt(store, rows, targetFloorId, frames, ttl, !isHistoricalReroll);
      const rolesPlan = {}, known = new Set([...Object.keys(store.roles), ...Object.keys(activeDnaForms), ...WardrobeDnaBridge.listRoles(api).map(r => r.baseName)]);
      for (const [name, role] of Object.entries(store.roles)) {
        const { base, form } = dnaForm(name, known);
        const formName = form || activeDnaForms[base] || '';
        const dnaRole = WardrobeDnaBridge.getDnaRole(name, api, formName || undefined);
        if (dnaRole?.isSealed) continue;
        const dnaRec = dnaRole?.fields || dnaRecords?.[name] || (!form && dnaRecords?.[base]) || null;
        const isCanon = role.identityMode === 'fanwork' || role.castStatus === 'canon' ||
          (store.storyMode !== 'original' && !original(role) && dnaHasFanworkIp(dnaRec));
        const choice = outfitChoice(role, isCanon, dnaRec, modeOverride || rawMode, genderOverride || gender, traitAt(idToIdx.get(actorCid(role))));
        const st = getRoleHangerPromptAndState(role, choice.hangerKey, choice.slot);
        const activeDnaForDecide = dnaSendOn ? dnaRole : null;
        const decision = C.decide(role, choice, st, rows, name, formName, targetFloorId, frames,
          isHistoricalReroll || isSameLatestReroll, activeDnaForDecide, activeDnaForDecide ? computeCoarseGarmentHash(activeDnaForDecide.fields) : '');
        const isMonster = resolveIsNonHumanMonster(role, dnaRec);
        const pausedOriginalAuto = (store.storyMode === 'original' || isMonster) && role.skinSource !== 'manual';
        const hasLockedSkin = Boolean(!isCanon && !isMonster && !pausedOriginalAuto && role.castingPrimaryCid && role.castStatus === 'bound');
        const roleHints = getRoleTraitHints(role, dnaRec);
        const fallbackHairColor = role.lookParts?.hairColor || CastingMatch.maskToHairTag(roleHints.hairMask, CastingMatch.toneOf(role.hairHint));
        const fallbackHairStyle = role.lookParts?.hairStyle || CastingMatch.maskToStyleTag(role.hairLengthHint || '', role.hairStyleHint && role.hairStyleHint !== 'ignore' ? Number(role.hairStyleHint) : 0);
        const fallbackEyes = role.lookParts?.eyes || CastingMatch.maskToEyeTag(roleHints.eyeMask);
        const skinIdx = hasLockedSkin ? idToIdx.get(role.castingPrimaryCid) : undefined;
        const skinSnap = hasLockedSkin
          ? ((role.skinMetaSnap?.cid === role.castingPrimaryCid ? role.skinMetaSnap : null) || CastingMatch.getCachedSkin?.(role.castingPrimaryCid) || (skinIdx !== undefined && records[skinIdx]?.[3] ? { tags: records[skinIdx][3], trait: traitAt(skinIdx) } : null))
          : null;
        const { actorEyes, actorHairColor } = hasLockedSkin ? CastingMatch.extractActorEyeAndHairTags(skinSnap, skinIdx !== undefined ? traitAt(skinIdx) : 0) : { actorEyes: '', actorHairColor: '' };
        const skinPlan = hasLockedSkin ? resolveSyncSkinPlan(role, false, dnaRec, name) : null;
        rolesPlan[name] = {
          ...decision, name, baseName: base, isNonHumanMonster: isMonster, explicitOriginal: !isCanon && !hasLockedSkin &&
            (isMonster || original(role) || role.castStatus === 'native_bo' || role.castReason === 'manual_native' || store.storyMode === 'original'),
          isCanon, canonFanworkPrompt: isCanon && (role.boundCanonCid || role.canonTag) ? (role.canonTag || resolveSyncSkinPositive(role, true, dnaRec, name)) : '',
          hasLockedSkin,
          skinFanworkPrompt: skinPlan ? skinPlan.fanworkPositive : '',
          skinNegative: skinPlan ? skinPlan.negative : '',
          castingBoundForm: role.castingBoundForm, castingBoundHeadHash: role.castingBoundHeadHash,
          keepOcEyes: Boolean(role.keepOcEyes), keepOcHairStyle: role.keepOcHairStyle !== false, keepOcHairColor: Boolean(role.keepOcHairColor),
          fallbackEyes, fallbackHairColor, fallbackHairStyle, actorEyes, actorHairColor,
        };
      }
      for (const [base, form] of Object.entries(activeDnaForms)) {
        const exact = form && rolesPlan[base + '·' + form];
        const baseRole = store.roles[base], exactRole = store.roles[base + '·' + form];
        const baseHasExplicit = baseRole && exactRole && (
          (baseRole.intentRev || 0) > (exactRole.intentRev || 0) ||
          (baseRole.outfitOverride && baseRole.outfitOverride !== 'follow' && (!exactRole.outfitOverride || exactRole.outfitOverride === 'follow'))
        );
        if (exact && !baseHasExplicit) rolesPlan[base] = exact;
      }
      return {
        chatKey, targetFloorId, latestAiFloorId, modeState, isHistoricalReroll, isSameLatestReroll,
        ...scene, latestScenePrompt: store.latestScenePrompt || '', sceneState: { ...store.sceneState }, sceneTtl: ttl, activeDnaForms, roles: rolesPlan,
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
      const cleanVal = v => String(v || '').replace(/^这是生图的[上下]半身服装提示词\s*[:：]\s*/i, '').trim();
      const pickDnaCloth = keys => [...new Set(keys.map(k => cleanVal(dnaRec?.[k])).filter(v => v && !/^(?:none|无|-)$/i.test(v)))].join('; ');
      const baseDna = !baseLocal && dnaRec
        ? (pickDnaCloth(['上半身服装', '下半身服装', '衣服小细节', '当前衣着/装扮']) ||
           pickDnaCloth(['服装DNA']) ||
           pickDnaCloth(['上半身服装串', '下半身服装串']))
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
      const lockedHanger = planRole ? planRole.lockedHanger : (st.hanger && (st.locked || !st.dirty) ? st.hanger : null);
      const formattedLocked = WardrobeSnapshots.formatThreePartOutfit(lockedHanger);
      const tierFlag = effectiveMode === 'direct_peek' ? '[💋档2·真空直球走光]'
        : effectiveMode === 'erotic' ? '[🔥档1·真空擦边走光]'
        : effectiveMode === 'lingerie_peek' ? '[🎀内衣走光]' : '';
      const autoArchiveOn = cfg.wardrobeLockBaseWhenNoDna !== false;
      const needDesign = hangerKey !== 'base' && !formattedLocked;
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
      const needNewLook = Boolean(autoArchiveOn && !choice.isCanon && !role.lookParts && !dnaRec && (hasExistingBase || grounding?.grounded));
      if (needNewLook) {
        const ex = grounding?.excerpt ? ` 【📖原设摘录：${grounding.excerpt}】` : '';
        flags.push(`[📌待锁首套原装] 【🧬待建外貌档】${roleName} @need_look_save=1${hasExistingBase ? '' : ' @need_wardrobe_save=base'}${ex}`);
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

    function buildIdentityRelayPart({ role, canon, cid, pausedOrigAuto, formMorphed, dnaRoleActive, dnaIdentityReady = true, plan, dnaApiRole, dnaRec, hints }) {
      if (canon && cid) {
        if (dnaRoleActive && dnaIdentityReady) return { text: '', emittedUc: true };
        return { text: '[🌟真同人本尊] ' + (plan.positive || String(cid)) + '（保留原生特征，禁套皮或剥离）', emittedUc: false };
      }
      if (pausedOrigAuto) return { text: '', emittedUc: false };
      if (formMorphed) return { text: '⚡当前形态外貌已变，已自动暂停旧皮套', emittedUc: false };
      if (!dnaRoleActive && plan.suspended) return { text: '原长相与当前档案不符或暂不可用，保留原貌', emittedUc: false };
      if (!plan.suspended && plan.positive) {
        if (dnaRoleActive && dnaIdentityReady) return { text: '', emittedUc: true };
        const keepOc = buildKeepOcSummary(role, dnaApiRole, dnaRec, hints);
        return {
          text: '[🎭皮套已锁定] ' + plan.positive + (keepOc ? ' | 保留原创: ' + keepOc : '') + (plan.negative ? ' | uc:' + plan.negative : ''),
          emittedUc: Boolean(plan.negative),
        };
      }
      return { text: '', emittedUc: false };
    }

    // 目标与预写世界书不一致时，只为本次事件渲染，不能重跑试镜、写入角色或改全局书。
    function requestPayload(payload, record, { forceRewrite = false } = {}) {
      const plan = record?.continuityPlan, store = cache.get(record?.chatKey);
      const prewritten = lastRelay?.chatKey === record?.chatKey && lastRelay?.floorId === record?.targetFloorId &&
        lastRelay?.revision === timelineRevision;
      if (!payload.prompt || !plan || !store || record.targetFloorId === null) {
        return C.requestCopy(payload, record);
      }
      if (prewritten && !plan.isHistoricalReroll) {
        return forceRewrite
          ? C.requestCopy(payload, record, lastRelay.entryText || '', { injectIfMissing: true })
          : C.requestCopy(payload, record);
      }
      const body = stAdapter.getContext()?.chat?.[record.targetFloorId]?.mes || '';
      const api = WardrobeDnaBridge.getDnaApi(), sendingDna = WardrobeDnaBridge.isDnaSendEnabled();
      const requested = new Set(), seenRoleForm = new Set(), lines = [];
      const exact = store.floorSnapshots[record.targetFloorId]?.roles || {};
      const orderedPlans = [...new Set(Object.values(plan.roles))].sort((a, b) =>
        ((store.roles[b.name]?.intentRev || 0) - (store.roles[a.name]?.intentRev || 0)) ||
        (Number(b.name === b.baseName + '·' + b.formName) - Number(a.name === a.baseName + '·' + a.formName)));
      for (const rp of orderedPlans) {
        const name = rp.name, role = store.roles[name];
        if (!role) continue;
        const active = plan.activeDnaForms[rp.baseName];
        if (active !== undefined && rp.formName !== active && !body.includes(name)) continue;
        if (!own(exact, name) && !body.includes(rp.baseName) && !role.aliasText?.split(/[、,，\s]+/).some(a => a && body.includes(a))) continue;
        const rfKey = rp.baseName + '·' + (rp.formName || '');
        if (seenRoleForm.has(rfKey)) continue;
        seenRoleForm.add(rfKey);
        requested.add(name);
        const dnaRole = WardrobeDnaBridge.getDnaRole(rp.baseName, api, rp.formName || undefined);
        const viaDna = !!(sendingDna && dnaRole);
        const cid = actorCid(role);
        const pausedOrigAuto = !rp.isCanon && store.storyMode === 'original' && role.skinSource !== 'manual';
        const formMorphed = !rp.isCanon && isRoleFormAppearanceChanged(name, role, dnaRole?.fields);
        const hints = auditionHints(name, role, dnaRole?.fields);
        let facePlan = { positive: '', negative: '', removed: [], suspended: true };
        if (rp.isCanon) {
          facePlan = { positive: rp.canonFanworkPrompt || '', negative: '', removed: [], suspended: false };
        } else if (!pausedOrigAuto && rp.hasLockedSkin && cid) {
          const snap = role.skinMetaSnap?.cid === cid ? role.skinMetaSnap : null;
          const idx = idToIdx.get(cid), rec = idx !== undefined ? records[idx] : null;
          const cachedSk = CastingMatch.getCachedSkin?.(cid);
          const skinObj = snap?.tags?.length ? snap : (cachedSk?.tags?.length ? cachedSk : (idx !== undefined && rec ? { cid, ...identityTags(idx, rec[3] || ''), tags: rec[3] || '', trait: traitAt(idx) } : null));
          facePlan = skinObj ? buildFacePlan(role, hints, skinObj) : { positive: rp.skinFanworkPrompt || '', negative: '', removed: [], suspended: false };
          if (!facePlan.positive && rp.skinFanworkPrompt) facePlan.positive = rp.skinFanworkPrompt;
        }
        const parts = [];
        const idPart = buildIdentityRelayPart({ role, canon: rp.isCanon, cid, pausedOrigAuto, formMorphed, dnaRoleActive: viaDna, dnaIdentityReady: Boolean(rp.isCanon ? rp.canonFanworkPrompt : rp.skinFanworkPrompt), plan: facePlan, dnaApiRole: dnaRole, dnaRec: dnaRole?.fields, hints });
        if (idPart.text) parts.push(idPart.text);
        const look = !viaDna && S.buildStandaloneLookPrompt(role, Boolean(!rp.isCanon && !formMorphed && rp.hasLockedSkin && facePlan.positive));
        if (look) parts.push('【🧬外貌已锁定】' + look);
        const outfit = buildStandaloneOutfitRelayDirective(name, role, rp, rp, viaDna, viaDna && !rp.isCanon && !formMorphed && !idPart.emittedUc ? facePlan.negative : '', { grounded: true },
          !!(role.hangers.base || computeCoarseGarmentHash(dnaRole?.fields)), false, dnaRole?.fields,
          { subType: role.diySubTypes?.[rp.hangerKey], primaryColor: role.diyPrimaryColor || store.globalPrimaryColor,
            secondaryColor: role.diySecondaryColor || store.globalSecondaryColor });
        if (outfit) parts.push(outfit);
        if (!viaDna && rp.propPrompt) parts.push('【🎒道具场记】' + rp.propPrompt);
        if ((!viaDna || !WardrobeDnaBridge.hasEquipField(dnaRole)) && rp.equipPrompt) parts.push('【⚔️武器装备】' + rp.equipPrompt);
        if (parts.length) lines.push('- ' + name + '：' + parts.join('｜'));
      }
      if (!sendingDna && plan.scenePrompt) lines.push('【🏞️场景场记】' + plan.scenePrompt);
      record.requestedNames = [...requested];
      const text = lines.length ? '【剧组造型与衣柜锁定令（优先级高于末尾原始DNA）】\n' + lines.join('\n') : '';
      return C.requestCopy(payload, record, text, { injectIfMissing: forceRewrite });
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
        const isMonster = resolveIsNonHumanMonster(existing, dnaRecords?.[name], hints, found.monsterNames?.has(name));
        if (!inDna && !existing?.lookParts && !existing?.hangers?.base && !hasHit) {
          if (isMonster) {
            grounding = { grounded: true, excerpt: descriptions.get(name)?.join('；').slice(0, 100) || '', via: 'monster' };
          } else {
            const cached = WardrobeDnaBridge.hasCachedLoreExcerpt?.(name, stCtx, chatKey);
            const skipLore = !isCardOrUser && !cached && coldLoreLookups >= 4;
            if (!cached && !skipLore) coldLoreLookups++;
            grounding = WardrobeDnaBridge.inspectNewRoleGrounding(name, { descriptions, hints, floorText: cleanedFloorText, stCtx, chatKey, skipLore });
          }
        }
        groundingMap.set(name, grounding);
        if (!existing && !inDna && !hasHit && !isCardOrUser && !taggedNames.has(name) && !isMonster && !grounding.grounded) continue;
        let role = existing;
        if (!role) { role = store.roles[name] = createRole(isMonster ? { identityMode: 'oc', isNonHumanMonster: true } : {}); storeDirty = true; }
        else if (isMonster && (!role.isNonHumanMonster || role.identityMode === 'auto')) { role.isNonHumanMonster = true; if (role.identityMode === 'auto') role.identityMode = 'oc'; storeDirty = true; }
        else if (!isMonster && role.isNonHumanMonster) { role.isNonHumanMonster = false; storeDirty = true; }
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
        if (!cid) { if (store.storyMode !== 'original' && eligibleNames.includes(name)) pendingNames.push(name); continue; }
        if (confirmed.has(name) || uncertain.has(name) || role.skinSource === 'manual') continue;
        if (store.storyMode === 'original') continue;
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
        if (!canon && store.storyMode === 'original' && role.skinSource !== 'manual') continue;
        const cid = lookup(name), idx = idToIdx.get(cid), skin = details.get(idx);
        if (cid && skin) {
          if (!canon && (!role.skinMetaSnap || role.skinMetaSnap.cid !== cid || !role.skinMetaSnap.tags?.length)) {
            const nextSnap = normalizeSkinMetaSnap({ cid, ctag: skin.ctag, wtag: skin.wtag, tags: skin.tags, outfitTags: skin.outfitTags, trait: skin.trait });
            if (nextSnap) { role.skinMetaSnap = nextSnap; storeDirty = true; }
          }
          const plan = faceFor(role, hints, skin, canon, uncertain.has(name) || occupied.has(person(cid)));
          if (!plan.suspended && plan.positive) {
            const dnaPos = buildFacePlan(canon ? { ...role, identityMode: 'fanwork' } : role, hints, skin, { forDnaFanwork: true }).positive;
            if (dnaPos) skinPlanCache.set(skinCacheKey(role, canon, cid, hints), dnaPos);
          }
        }
      }
      const frames = S.timeline(stCtx);
      const continuityPlan = resolveFloorContinuityPlan(chatKey, parsedExplicit, effMode, effGender, store, frames);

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
        const choice = continuityPlan.roles[name] || { ...outfitChoice(role, canon, dnaRec, effMode, effGender, hints.genderMask || traitAt(idx)), isCanon: canon };
        precomputedChoice.set(name, { choice, dnaApiRole, dnaRec, cid, idx });
        const st = getRoleHangerPromptAndState(role, choice.hangerKey, choice.slot);
        const planRole = continuityPlan?.roles?.[name];
        const lockedH = planRole ? planRole.lockedHanger : (st.hanger && (st.locked || !st.dirty) ? st.hanger : null);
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
        const pausedOrigAuto = !canon && store.storyMode === 'original' && role.skinSource !== 'manual';
        const formMorphed = isRoleFormAppearanceChanged(name, role, dnaRec);
        const plan = pausedOrigAuto ? { positive: '', negative: '', removed: [], suspended: true } : faceFor(role, hints, skin, canon, uncertain.has(name) || occupied.has(person(cid)));
        const planRole = continuityPlan?.roles?.[name];
        const hasExistingBase = Boolean(computeCoarseGarmentHash(dnaRec) || WardrobeSnapshots.computeLocalBaseHash(role.hangers?.base));
        const allowLegacyBaseTodo = Boolean(!hasStoryLore && taggedNames.has(name));

        let styleCtx = null;
        if (choice.hangerKey !== 'base') {
          const stInfo = getRoleHangerPromptAndState(role, choice.hangerKey, choice.slot);
          const lockedH = planRole ? planRole.lockedHanger : (stInfo.hanger && (stInfo.locked || !stInfo.dirty) ? stInfo.hanger : null);
          if (!WardrobeSnapshots.formatThreePartOutfit(lockedH)) {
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

        const idPart = buildIdentityRelayPart({ role, canon, cid, pausedOrigAuto, formMorphed, dnaRoleActive, dnaIdentityReady: Boolean(canon ? planRole?.canonFanworkPrompt : planRole?.skinFanworkPrompt), plan, dnaApiRole, dnaRec, hints });
        if (idPart.text) parts.push(idPart.text);
        const emittedIdentityUc = idPart.emittedUc;
        if (!dnaRoleActive) {
          const lookPrompt = WardrobeSnapshots.buildStandaloneLookPrompt(role, Boolean(!canon && !formMorphed && !plan.suspended && plan.positive));
          if (lookPrompt) parts.push(`【🧬外貌已锁定】${lookPrompt}`);
        }
        if (hit && !canon && !original(role)) parts.push('[🔍同名同人待验身] ' + hit.name + '（本尊回传 @canon|' + name + '|' + hit.cid + '）');
        const outfit = buildStandaloneOutfitRelayDirective(name, role, choice, planRole, dnaRoleActive, dnaRoleActive && !canon && !formMorphed && !emittedIdentityUc ? plan.negative : '', groundingMap.get(name), hasExistingBase, allowLegacyBaseTodo, dnaRec, styleCtx);
        if (outfit) parts.push(outfit);
        if (!dnaRoleActive && planRole?.propPrompt && planRole.propPrompt !== 'none') parts.push(`【🎒道具场记】${planRole.propPrompt}`);
        if ((!dnaRoleActive || !WardrobeDnaBridge.hasEquipField(dnaApiRole)) && planRole?.equipPrompt) parts.push(`【⚔️武器装备】${planRole.equipPrompt}`);
        if (parts.length) lines.push('- ' + name + '：' + parts.join('｜'));
      }
      if (!dnaSendOn && continuityPlan?.scenePrompt) lines.push(`【🏞️场景场记】${continuityPlan.scenePrompt}`);
      const activeSet = new Set(activeNames);
      const liveForms = continuityPlan?.activeDnaForms || store.activeDnaForms || {};
      const offKnown = new Set([...Object.keys(store.roles || {}), ...Object.keys(liveForms), ...WardrobeDnaBridge.listRoles(dnaApi).map(r => r.baseName)]);
      const manualOffstage = Object.entries(store.roles || {}).filter(([n, r]) => {
        if (activeSet.has(n) || r?.skinSource !== 'manual' || !actorCid(r)) return false;
        const { base, form } = dnaForm(n, offKnown);
        if (liveForms[base] && form && form !== liveForms[base]) return false;
        if (!form && isRetiredPureBaseKey(n, store.roles, liveForms, dnaRecords)) return false;
        if (dnaSendOn && (dnaRecords?.[n] || dnaRecords?.[base] || WardrobeDnaBridge.getDnaRole(n, dnaApi))) return false;
        return true;
      });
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
        if (parsedExplicit === null) lastRelay = { chatKey, floorId: continuityPlan.targetFloorId, revision: timelineRevision, entryText };
        else if (chatKey === currentKey()) verifyOperationTarget(parsedExplicit, chatKey);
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

    function canonicalizeReturnedRoleName(rawName, { requestedNames = [], rules = {}, store = null, dnaNames = null, stCtx = null, knownBases = null } = {}) {
      const marked = dnaForm(rawName);
      let s = String(marked.status ? marked.name : rawName || '').trim().replace(/^@+/, '').replace(/^[【《「『"'\[]+|[】》」』"'\]]+$/g, '').trim();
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
      const known = knownBases || new Set([...Object.keys(store?.roles || {}), ...requestedNames, ...(dnaNames?.keys() || [])]);
      const f = marked.form ? marked : dnaForm(s, known);
      if (f.form) return { name: f.base + '·' + f.form, extraAlias };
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
      const { answer, lines } = C.parseAnswer(rawText);
      const stale = () => !requestValid(requestSnapshot, chatKey);
      const skipped = { applied: false, events: [] };
      const hasAltImageCheck = Boolean(cfg.wardrobeIncludeAlternates && /<image\b/i.test(answer));
      if ((!lines.length && !hasAltImageCheck) || stale()) return Promise.resolve(skipped);
      const dna = chatKey === currentKey() ? readChatu8DnaRecords() : null;
      const names = dnaNameIndex(dna);
      const dnaApi = chatKey === currentKey() ? WardrobeDnaBridge.getDnaApi() : null;

      return serial(async () => {
        WardrobeDnaBridge.invalidateCache?.(false);
        const store = await load(chatKey);
        const hits = recentHits(chatKey);
        const candidates = requestSnapshot?.candidates || requestCandidates || store.activeCandidateMap;
        const rules = requestSnapshot?.rules || requestRules || store.activeCandidateRules;
        const requestedNames = requestSnapshot?.requestedNames || store.activeRequestedNames || [];
        const candidateMeta = requestSnapshot?.meta || candidateMetaCache.get(chatKey) || null;
        const roleRevisions = requestSnapshot?.roleRevisions || null;
        const existingNames = new Set(Object.keys(store.roles));

        const ctx = stAdapter.getContext();
        if (stale()) return skipped;
        const knownBases = new Set([...Object.keys(store.roles), ...requestedNames, ...names.keys(),
          ...WardrobeDnaBridge.listRoles(dnaApi).map(r => r.baseName)]);
        const resolveName = raw => canonicalizeReturnedRoleName(raw, { requestedNames, rules, store, dnaNames: names, stCtx: ctx, knownBases });
        const latestAiFloorId = S.detectLatestAiFloorId(ctx);
        const explicitFl = toFloor(requestSnapshot?.targetFloorId ?? options?.floorId ?? options?.messageId ?? options?.mesId);
        const targetFloorId = explicitFl ?? latestAiFloorId;
        const isHistoricalReroll = latestAiFloorId !== null && targetFloorId !== null && targetFloorId < latestAiFloorId;
        const frames = S.timeline(ctx);
        observedTimeline = frames;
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

        if (stale()) return skipped;
        const batchLookGender = new Map(), saveKindsByRole = new Map();
        const validated = [], identities = new Map();
        const single = new Set(lines.filter(l => l.kind === 'save').map(l => dnaForm(l.name, knownBases).base)).size === 1;
        for (const item of lines) {
          if (item.kind === 'scene') { validated.push(item); continue; }
          if (!safeKey(item.name)) continue;
          const { name, extraAlias } = resolveName(item.name);
          if (!safeKey(name)) continue;
          const identity = dnaForm(name, knownBases);
          identities.set(name, identity);
          const existing = store.roles[name], saved = roleRevisions?.[name];
          if (roleRevisions) {
            if (saved && !existing) continue;
            if (!saved && existing && ((existing.intentRev || 0) > 0 || existing.skinSource === 'manual' ||
                existing.castReason === 'manual_native' || Object.values(existing.lockedSlots || {}).some(Boolean))) continue;
          }
          if (saved && saved.intentRev !== existing?.intentRev) continue;
          // 在本包写入之前校验版本，避免同包的 @look 或 @prop 自增 rev 后误拒 @cast。
          if (saved && (item.kind === 'canon' || item.kind === 'cast') && saved.rev !== existing.rev) continue;
          const hit = WardrobeDnaBridge.getDnaRole(identity.base, dnaApi, identity.form || undefined);
          if (hit?.isSealed || dnaForm(item.name).status === '永久封印') continue;
          if (item.kind === 'save') {
            const { hk } = item.outfit;
            const slot = hk === 'theme:swimsuit' ? 'swimsuit' : hk;
            if (existing?.lockedSlots?.[hk] || existing?.lockedSlots?.[slot] || hk === 'base' && !autoArchiveOn) continue;
            if (hk === 'base' && C.conflictsWithAppearance(answer, identity.base, hit, single)) continue;
            if (saved && (saved.slotRev[hk] || 0) !== (existing.slotRev[hk] || 0)) continue;
            if (!saveKindsByRole.has(name)) saveKindsByRole.set(name, new Set());
            saveKindsByRole.get(name).add(hk);
          } else if (item.kind === 'look') {
            const lp = S.parseSevenPartLook(item.value, targetFloorId);
            if (!lp) continue;
            const gb = resolveRoleGenderBit({ lookParts: lp }, null, 0);
            if (gb) batchLookGender.set(name, gb);
          }
          validated.push({ ...item, rawName: item.name, name, extraAlias, hit });
        }

        const { rawMode: effGlobalMode, gender: effGlobalGender } = resolveEffectiveGlobalMode(store);
        const events = [], changes = new Map(), genTouchedRoles = new Set(), settledCasts = new Set(), allowSwitchFormByRole = new Map();
        const note = (name, field) => {
          if (!changes.has(name)) changes.set(name, new Set());
          changes.get(name).add(field);
        };
        const laterSnaps = targetFloorId !== null
          ? Object.values(store.floorSnapshots || {})
              .filter(s => s && s.floorId > targetFloorId && (!s.messageFingerprint || S.matchesFrame(s, frames.get(s.floorId))))
              .sort((a, b) => b.floorId - a.floorId)
          : [];
        const previous = store.floorSnapshots[targetFloorId], frame = frames.get(targetFloorId);
        const snapEntry = previous && (!previous.messageFingerprint || S.matchesFrame(previous, frame)) ? previous
          : { floorId: targetFloorId, sourceFloorId: targetFloorId, activeDnaForms: {}, roles: {} };
        Object.assign(snapEntry, S.identity(frame));
        let snapTouched = false, sceneTouched = false;
        const prevAtlasScene = store.latestScenePrompt || '';
        const plan = requestSnapshot?.continuityPlan || resolveFloorContinuityPlan(chatKey, targetFloorId, '', '', store, frames);
        snapEntry.activeDnaForms = { ...plan.activeDnaForms };
        function snapRole(name, role, hk) {
          const { form, base } = identities.get(name);
          const planned = plan.roles[name];
          const activeHangerKey = planned?.hangerKey || hk || 'base';
          const formName = form || snapEntry.activeDnaForms[base] || '';
          const old = snapEntry.roles[name];
          const row = old?.formName === formName ? old : { outfits: {} };
          Object.assign(row, { activeHangerKey, formName, intentRev: role.intentRev || 0 });
          snapTouched = true;
          return snapEntry.roles[name] = row;
        }

        for (const { kind, name, rawName, value, extraAlias, outfit, hit } of validated) {
          if (kind === 'scene') {
            if (store.sceneState.isLocked) continue;
            const clear = /^none$/i.test(value), keep = /^keep$/i.test(value);
            const cs = clear ? '' : keep ? plan.scenePrompt : S.cleanScenePrompt(value);
            if (!clear && !cs) continue;
            Object.assign(snapEntry, { scene: cs, sceneCleared: clear, confirmedFloorId: targetFloorId });
            snapTouched = true;
            const canAdvanceScene = !isHistoricalReroll || ((store.latestSceneFloorId ?? -1) <= targetFloorId &&
              !laterSnaps.some(s => s.scene || s.sceneCleared) && S.age(frames, targetFloorId, latestAiFloorId) < sceneTtl());
            if (canAdvanceScene) {
              const prevScene = store.latestScenePrompt || '';
              store.latestScenePrompt = cs;
              store.latestSceneFloorId = targetFloorId ?? -1;
              store.sceneState.confirmedFloorId = targetFloorId;
              sceneTouched = true;
              if (prevScene !== cs) {
                pushLedger(store, {
                  category: 'scene', floor: targetFloorId, roleName: '本场背景',
                  summary: cs ? '更新了本场背景场记' : '清空了本场背景场记',
                  diffs: [{ field: '背景', before: prevScene, after: cs }],
                });
              }
            }
            events.push({ kind, scene: cs, floorId: targetFloorId, historical: !canAdvanceScene });
            continue;
          }
          genTouchedRoles.add(name);
          const identity = identities.get(name) || dnaForm(name, knownBases);
          if (isHistoricalReroll && identity.form && !allowSwitchFormByRole.has(name)) {
            const hasLaterFormForBase = laterSnaps.some(s =>
              s.activeDnaForms?.[identity.base] ||
              Object.keys(s.roles || {}).some(rk => dnaForm(rk, knownBases).base === identity.base)
            );
            allowSwitchFormByRole.set(name, !hasLaterFormForBase);
          }

          const role = store.roles[name] || createRole();
          if (extraAlias) {
            const mergedExtra = WardrobeDnaBridge.deriveSafeAliases(name, rawName, WardrobeDnaBridge.mergeAliasText(name, role.aliasText, extraAlias));
            if (mergedExtra && mergedExtra !== (role.aliasText || '')) {
              role.aliasText = mergedExtra;
              note(name, 'alias');
            }
          }
          const saved = roleRevisions?.[name];
          if ((kind === 'canon' || kind === 'cast') && settledCasts.has(name)) continue;

          if (kind === 'canon') {
            if (isHistoricalReroll && (role.castStatus === 'canon' || role.castStatus === 'bound' || role.castingPrimaryCid || role.boundCanonCid)) continue;
            if (!idToIdx.has(value) || original(role) || role.skinSource === 'manual' || store.storyMode === 'original' ||
                !hits.some(hit => hit.cid === value && hit.roleName === name && !isMuted(store, hit))) continue;
            const same = role.castStatus === 'canon' && role.boundCanonCid === value && !store.mutedGreenlightNames[name];
            const idx = idToIdx.get(value), idTags = idx !== undefined ? identityTags(idx, records[idx]?.[3] || '') : { ctag: '', wtag: '' };
            const bareCanonTag = [idTags.ctag, idTags.wtag].filter(Boolean).join(', ') || String(value);
            Object.assign(role, { identityMode: 'fanwork', castStatus: 'canon', boundCanonCid: value, canonTag: bareCanonTag, castingPrimaryCid: '', rev: (role.rev || 0) + 1 });
            delete store.mutedGreenlightNames[name];
            store.roles[name] = role;
            note(name, 'canon');
            const evicted = await evict(store, value, hits);
            settledCasts.add(name);
            for (const n of evicted) settledCasts.add(n);
            if (!same || evicted.length) events.push({ kind, name, cid: value, evicted });
          } else if (kind === 'cast') {
            if (isHistoricalReroll && (role.castStatus === 'bound' || role.castStatus === 'canon' || role.castingPrimaryCid || role.boundCanonCid)) continue;
            if (!cfg.wardrobeAutoAudition || store.storyMode === 'original' || !own(rules, name) || role.skinSource === 'manual' || role.identityMode === 'cos_oc' || role.needsReselect || role.castReason === 'manual_native') continue;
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
            if (cid) {
              const ti = idToIdx.get(cid);
              const cachedFm = metaByCid.get(cid) || CastingMatch.getCachedSkin?.(cid);
              const fm = cachedFm?.tags?.length ? cachedFm : ((ti !== undefined ? (await readSkins([ti])).get(ti) : null) || cachedFm);
              role.skinMetaSnap = normalizeSkinMetaSnap({
                cid,
                ctag: fm?.ctag || (ti !== undefined ? identityTags(ti, records[ti]?.[3] || '').ctag : ''),
                wtag: fm?.wtag || (ti !== undefined ? workAt(ti) : ''),
                tags: Array.isArray(fm?.tags) ? fm.tags : [],
                outfitTags: Array.isArray(fm?.outfitTags) ? fm.outfitTags : [],
                trait: (ti !== undefined && traitAt(ti)) || fm?.trait || 0,
              });
              captureRoleBoundFormAndHeadHash(name, role, dna?.[name]);
              rememberCast(cid);
            } else {
              delete role.skinMetaSnap;
            }
            store.roles[name] = role;
            settledCasts.add(name);
            events.push({ kind, name, cid, status });
          } else if (kind === 'alias') {
            const prevAlias = role.aliasText || '';
            const nextAlias = WardrobeDnaBridge.deriveSafeAliases(name, rawName, WardrobeDnaBridge.mergeAliasText(name, prevAlias, value));
            if (!nextAlias || nextAlias === prevAlias) continue;
            role.aliasText = nextAlias;
            role.rev = (role.rev || 0) + 1;
            store.roles[name] = role;
            note(name, 'alias');
            pushLedger(store, {
              category: 'dna', floor: targetFloorId, roleName: name,
              summary: `「${name}」新增触发别称：${nextAlias}`,
              diffs: [{ field: '别称', before: prevAlias, after: nextAlias }],
            });
            events.push({ kind: 'alias', name, alias: nextAlias });
          } else if (kind === 'look') {
            if (!autoArchiveOn) continue;
            if (hit) {
              if (!isHistoricalReroll && identity.form) note(name, 'look');
              continue;
            }
            if ((isHistoricalReroll || (roleRevisions && !saved && existingNames.has(name))) && role.lookParts) continue;
            const parsedLook = WardrobeSnapshots.parseSevenPartLook(value, targetFloorId, 'auto_grounded');
            if (!parsedLook) continue;
            role.lookParts = parsedLook;
            const monsterLook = WardrobeDnaBridge.isNonHumanMonsterLook(parsedLook, dna?.[name]);
            role.isNonHumanMonster = monsterLook;
            if (monsterLook && role.identityMode === 'auto') role.identityMode = 'oc';
            const autoAlias = WardrobeDnaBridge.deriveSafeAliases(name, rawName, role.aliasText);
            if (autoAlias) role.aliasText = autoAlias;
            role.rev = (role.rev || 0) + 1;
            store.roles[name] = role;
            note(name, 'look');
            snapRole(name, role);
            pushLedger(store, {
              category: 'new_role', floor: targetFloorId, roleName: name,
              summary: `新收录角色「${name}」（已建 7 部位外貌档${dnaApi ? '并同步至 DNA 档案库' : ''}${autoAlias ? ' · 别称：' + autoAlias : ''}）`,
              diffs: [],
            });
            events.push({ kind: 'look', name, lookParts: parsedLook });
          } else if (kind === 'save') {
            const { hk, hanger: parsedHanger } = outfit;
            const dnaRec = hit?.fields || dna?.[name] || null;
            const isCanon = role.identityMode === 'fanwork' || role.castStatus === 'canon' || (!original(role) && dnaHasFanworkIp(dnaRec));
            const activeChoice = outfitChoice(role, isCanon, dnaRec, effGlobalMode, effGlobalGender, batchLookGender.get(name) || traitAt(idToIdx.get(actorCid(role))));
            const enforceBase = options?.enforceActiveBaseMode ?? Boolean(options && typeof options === 'object' && ('id' in options || 'data' in options));
            const globalHanger = mapModeToHangerAndEffective(effGlobalMode).hangerKey;
            const allowUnknownGenderGlobal = Boolean(effGlobalGender === '男女全员' && hk === globalHanger && activeChoice.genderBit === 0 && !activeChoice.protect && (role.outfitOverride || 'follow') === 'follow');
            if (!isHistoricalReroll && activeChoice.hangerKey === 'base' && hk !== 'base' && enforceBase && !allowUnknownGenderGlobal) continue;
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
            const oldHanger = role.hangers?.[hk], oldFmt = WardrobeSnapshots.formatThreePartOutfit(oldHanger);
            if (hk === 'base') parsedHanger.source = hit ? 'dna_synced' : 'local_no_dna';
            snapRole(name, role, activeChoice.hangerKey).outfits[hk] = parsedHanger;
            const autoFl = role.autoFloors?.[hk];
            const hasLaterRoleSnap = laterSnaps.some(s =>
              s.roles?.[name]?.outfits?.[hk] ||
              (hk === 'base' && (s.roles?.[name] || (identity.base && Object.keys(s.roles || {}).some(rk => dnaForm(rk, knownBases).base === identity.base))))
            );
            const hasNewerOutfit = isHistoricalReroll && (
              (autoFl !== undefined ? autoFl > targetFloorId : Boolean(oldFmt)) ||
              (hk !== 'base' && Boolean(oldFmt) && laterSnaps.length > 0) ||
              hasLaterRoleSnap
            );
            if (hasNewerOutfit) {
              events.push({ kind, name, slot: legacySlot, hangerKey: hk, historical: true });
              continue;
            }
            note(name, 'save');
            const newFmt = WardrobeSnapshots.formatThreePartOutfit(parsedHanger);

            if (hk === 'base') {
              const newBaseHash = S.computeLocalBaseHash(parsedHanger);
              note(name, 'base');
              role.dnaSyncedTs = Number(dna?.[name]?._updated) || role.dnaSyncedTs || 0;
              if (oldFmt === newFmt && !oldHanger?.dirty && (!newBaseHash || newBaseHash === role.storyDnaHash)) continue;
              parsedHanger.dnaHash = newBaseHash;
              role.hangers.base = parsedHanger;
              role.storyDnaHash = newBaseHash;
              if (prevBaseHash && oldFmt !== newFmt) {
                const sameTurn = saveKindsByRole.get(name) || new Set();
                for (const lk of ['lingerie_peek', 'erotic']) {
                  if (!sameTurn.has(lk) && role.hangers?.[lk] && !role.lockedSlots?.[lk]) role.hangers[lk].dirty = true;
                }
              }

            } else if (WardrobeThemes.isStoryLinkedHanger(hk)) {
              const curHash = computeRoleStoryGarmentHash(role, dnaRec);
              if (oldFmt === newFmt && !oldHanger?.dirty && (!curHash || curHash === oldHanger?.dnaHash)) continue;
              if (curHash) parsedHanger.dnaHash = curHash;
              role.hangers[hk] = parsedHanger;
            } else {
              if (oldFmt === newFmt && !oldHanger?.dirty) continue;
              role.hangers[hk] = parsedHanger;
            }

            role.autoFloors[hk] = targetFloorId;
            role.hangers = WardrobeSnapshots.pruneRoleHangers(role.hangers, activeChoice.hangerKey);
            WardrobeSnapshots.syncLegacyPromptsFromHangers(role);
            role.slotRev[hk] = (role.slotRev[hk] || 0) + 1;
            if (legacySlot !== hk) role.slotRev[legacySlot] = (role.slotRev[legacySlot] || 0) + 1;
            role.rev = (role.rev || 0) + 1;
            store.roles[name] = role;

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
            snapRole(name, role).propPrompt = cp;
            const canAdvanceProp = !isHistoricalReroll || ((role.lastPropFloorId ?? -1) <= targetFloorId &&
              !laterSnaps.some(s => s.roles?.[name]?.propPrompt !== undefined) && S.age(frames, targetFloorId, latestAiFloorId) <= 1);
            if (!canAdvanceProp) {
              events.push({ kind, name, prop: cp, historical: true });
              continue;
            }
            const prevProp = role.lastPropPrompt || '';
            const nextProp = cp === 'none' ? '' : cp;
            role.lastPropPrompt = nextProp;
            role.lastPropFloorId = cp === 'none' ? -1 : targetFloorId;
            role.rev = (role.rev || 0) + 1;
            store.roles[name] = role;
            note(name, 'prop');
            if (prevProp !== nextProp) {
              pushLedger(store, {
                category: 'prop', floor: targetFloorId, roleName: name,
                summary: nextProp ? `「${name}」更新了随身道具` : `「${name}」移除了随身道具`,
                diffs: [{ field: '临时道具', before: prevProp, after: nextProp }],
              });
            }
            events.push({ kind: 'prop', name, prop: cp });
          } else if (kind === 'equip') {
            const ce = WardrobeSnapshots.cleanEquipPrompt(value);
            if (!role.baseWeaponEquipment && role.weaponEquipment &&
                !Object.entries(store.floorSnapshots || {}).some(([fid, s]) => +fid !== targetFloorId && s?.roles?.[name]?.equipPrompt !== undefined)) {
              role.baseWeaponEquipment = role.weaponEquipment;
            }
            snapRole(name, role).equipPrompt = ce;
            const canAdvanceEq = !isHistoricalReroll || !laterSnaps.some(s => s.roles?.[name]?.equipPrompt !== undefined);
            if (!canAdvanceEq) {
              events.push({ kind, name, equip: ce, historical: true });
              continue;
            }
            const prevEq = role.weaponEquipment || '';
            const nextEq = ce === 'none' ? '' : ce;
            role.weaponEquipment = nextEq;
            role.rev = (role.rev || 0) + 1;
            store.roles[name] = role;
            note(name, 'equip');
            if (prevEq !== nextEq) {
              pushLedger(store, {
                category: 'equip', floor: targetFloorId, roleName: name,
                summary: nextEq ? `「${name}」更新了武器装备` : `「${name}」清空了武器装备`,
                diffs: [{ field: '武器装备', before: prevEq, after: nextEq }],
              });
            }
            events.push({ kind: 'equip', name, equip: ce });
          }
        }

        // 副本准备完成。异步查库和选角都已结束，任何外部调用之前再查一次请求身份。
        if (stale()) return skipped;
        const valid = () => !stale() && chatKey === currentKey();
        if (!isHistoricalReroll) {
          if (plan.expired && !sceneTouched && !store.sceneState.isLocked) {
            store.latestScenePrompt = '';
            sceneTouched = true;
          }
          for (const [name, r] of Object.entries(store.roles)) {
            if (r.lastPropPrompt && S.age(frames, r.lastPropFloorId, targetFloorId) > 1 && !changes.get(name)?.has('prop')) {
              r.lastPropPrompt = '';
              r.lastPropFloorId = -1;
              note(name, 'prop');
            }
          }
        }
        if (dnaApi && autoArchiveOn && sceneTouched) {
          WardrobeDnaBridge.syncSceneToDna(store.latestScenePrompt, targetFloorId, dnaApi, store.sceneState, valid, { prevAtlasScene });
        }
        for (const [name, fields] of changes) {
          const role = store.roles[name];
          if (!role) continue;
          const id = identities.get(name) || dnaForm(name, knownBases);
          const allowSwitchForm = allowSwitchFormByRole.get(name) !== false;
          if (dnaApi && autoArchiveOn) {
            if (stale()) return skipped;
            WardrobeDnaBridge.commitRole(dnaApi, name, role, id, fields, valid, { allowSwitchForm });
          }
          if (id.form && allowSwitchForm) {
            store.activeDnaForms[id.base] = id.form;
            snapEntry.activeDnaForms[id.base] = id.form;
          }
          if (!fields.has('save')) continue;
          const finalDna = WardrobeDnaBridge.getDnaRole(id.base, dnaApi, id.form || undefined)?.fields || dna?.[name];
          const finalDnaHash = computeRoleStoryGarmentHash(role, finalDna);
          if (!finalDnaHash) continue;
          role.storyDnaHash = finalDnaHash;
          role.hashAligned = true;
          if (dnaApi && finalDna && role.hangers?.base) {
            role.hangers.base.source = 'dna_synced';
            const rawAfter = readChatu8DnaRecords();
            role.dnaSyncedTs = Number(rawAfter?.[name]?._updated || dna?.[name]?._updated) || role.dnaSyncedTs || 0;
          }
          for (const hk of ['base', 'lingerie_peek', 'erotic']) {
            if (saveKindsByRole.get(name)?.has(hk) && role.hangers[hk]) role.hangers[hk].dnaHash = finalDnaHash;
          }
          S.syncLegacyPromptsFromHangers(role);
        }
        if (!isHistoricalReroll) {
          if (dnaApi?.apiVersion >= 2 && cfg.wardrobeIncludeAlternates && dnaApi.listForms && dnaApi.setCurrentForm) {
            const mains = [...answer.matchAll(/<image\b([^>]*)>([\s\S]*?)<\/image>/gi)]
              .filter(m => !/彩蛋|(?:^|\W)(?:egg|bonus)(?:\W|$)/i.test(m[1] + ' ' + (m[2].match(/<title[^>]*>(.*?)<\//)?.[1] || '')));
            const lastImg = mains.at(-1)?.[2]?.replace(/<(uc|negative|Tag_think)\b[^>]*>[\s\S]*?<\/\1>/gi, '') || '';
            if (lastImg) {
              const slots = [...lastImg.matchAll(/<character_(\d+)>([\s\S]*?)<\/character_\1>/gi)].map(m => m[2]);
              const bases = unique([...Object.keys(store.activeDnaForms || {}), ...requestedNames.map(n => dnaForm(n, knownBases).base)]);
              for (const base of bases) {
                if ([...changes.keys()].some(n => dnaForm(n, knownBases).base === base)) continue;
                const forms = (dnaApi.listForms(base) || []).filter(f => f && !f.isSealed && f.formName);
                if (forms.length < 2) continue;
                const slotTxt = (slots.find(s => s.includes(base)) || (slots.length === 1 && bases.length === 1 ? slots[0] : '') || (lastImg.includes(base) ? lastImg : '')).toLowerCase().replace(/_/g, ' ');
                if (!slotTxt) continue;
                const scoreForm = f => {
                  const full = f.fields ? f : WardrobeDnaBridge.getDnaRole(base, dnaApi, f.formName);
                  const h = full?.parts?.head || {};
                  const toks = [h.hairColor, h.eyes, h.hairStyle, full?.fields?.['发色'], full?.fields?.['瞳色']]
                    .flatMap(v => String(v || '').toLowerCase().replace(/_/g, ' ').split(/[,;；]+/)).map(s => s.trim()).filter(s => s.length >= 4);
                  return unique(toks).reduce((acc, tk) => acc + (slotTxt.includes(tk) ? 1 : 0), 0);
                };
                const cur = forms.find(f => f.isCurrent), curScore = cur ? scoreForm(cur) : 0;
                const best = forms.filter(f => !f.isCurrent).map(f => ({ f, sc: scoreForm(f) })).sort((a, b) => b.sc - a.sc)[0];
                if (best && best.sc > curScore && best.sc >= 1 && valid()) {
                  if (dnaApi.setCurrentForm(base, best.f.formName)?.ok) {
                    WardrobeDnaBridge.invalidateCache();
                    snapEntry.activeDnaForms[base] = best.f.formName;
                    snapTouched = true;
                  }
                }
              }
            }
          }
          if (dnaApi?.listRoles) snapEntry.activeDnaForms = WardrobeDnaBridge.currentForms(dnaApi);
          store.activeDnaForms = { ...snapEntry.activeDnaForms };
        }

        if (stale()) return skipped;
        if (snapTouched && targetFloorId !== null) {
          snapEntry.ts = Date.now();
          store.floorSnapshots[String(targetFloorId)] = snapEntry;
          store.floorSnapshots = WardrobeSnapshots.normalizeFloorSnapshots(store.floorSnapshots);
        }

        const hasMainUpdate = changes.size > 0 || sceneTouched || events.some(e => e.kind === 'cast' || e.kind === 'canon');
        if ((!isHistoricalReroll || hasMainUpdate) && genTouchedRoles.size) {
          const now = Date.now();
          store.lastGenNames = unique([...genTouchedRoles, ...(requestedNames || [])]).slice(0, 32);
          for (const rn of genTouchedRoles) if (store.roles?.[rn]) {
            store.roles[rn].lastGenAt = now;
            if (targetFloorId > 0) store.roles[rn].lastSeenFloor = Math.max(store.roles[rn].lastSeenFloor || 0, targetFloorId);
          }
        }
        if (stale()) return { applied: false, events: [] };
        if (events.length || snapTouched || sceneTouched) {
          await save(store);
          if (!isDestroyed && (hasMainUpdate || (!isHistoricalReroll && events.length))) scheduleSync(80, '衣柜造型同步', false);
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
              const bindHints = auditionHints(roleName, role, dna?.[roleName]);
              const plan = buildFacePlan(role, bindHints, sk, { forDnaFanwork: true });
              if (plan.positive) skinPlanCache.set(skinCacheKey(role, false, role.castingPrimaryCid, bindHints), plan.positive);
            }
          }
        } else {
          role.canonTag = '';
          delete role.castingBoundForm;
          role.castingBoundHeadHash = '';
          delete role.skinMetaSnap;
          bumpIntent(role);
          if (chatKey === currentKey()) WardrobeDnaBridge.clearRoleFanworkInDna(roleName);
        }
        store.roles[roleName] = role;
        await save(store);
        if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '绑定试镜皮套', false);
        return { ok: true, store: createChatStore(chatKey, store) };
      });
    }

    function resetAllRolesToOriginal(chatKey = currentKey()) {
      return serial(async () => {
        const store = await load(chatKey);
        const dnaApi = chatKey === currentKey() ? WardrobeDnaBridge.getDnaApi() : null;
        const dnaRecs = chatKey === currentKey() ? readChatu8DnaRecords() : null;
        let count = 0, dnaCleared = 0;
        const resetOne = (name, role) => {
          const hadFace = Boolean(
            role.castingPrimaryCid || role.boundCanonCid || role.canonTag ||
            role.castStatus === 'canon' || role.castStatus === 'bound' ||
            role.identityMode === 'fanwork' || role.identityMode === 'cos_oc'
          );
          if (role.castingPrimaryCid) role.savedBorrowCid = role.castingPrimaryCid;
          Object.assign(role, {
            identityMode: 'oc', castStatus: 'native_bo', castReason: 'manual_native',
            castingPrimaryCid: '', boundCanonCid: '', canonTag: '',
            skinSource: 'manual', castingBoundHeadHash: '', needsReselect: false,
            rev: (role.rev || 0) + 1,
          });
          delete role.castingBoundForm;
          delete role.skinMetaSnap;
          delete role.previousFace;
          bumpIntent(role);
          if (hadFace) count++;
          if (dnaApi) {
            const res = WardrobeDnaBridge.clearRoleFanworkInDna(name, dnaApi);
            if (res?.ok && !res.unchanged) dnaCleared++;
          }
        };
        for (const [name, role] of Object.entries(store.roles || {})) {
          if (role) resetOne(name, role);
        }
        if (dnaApi && dnaRecs) {
          for (const [name, rec] of Object.entries(dnaRecs)) {
            const fw = WardrobeDnaBridge.cleanSlotVal(rec?.['同人标签']);
            if (!fw || /^(?:无|none|-)$/i.test(fw) || own(store.roles, name)) continue;
            const role = store.roles[name] = createRole();
            resetOne(name, role);
          }
        }
        if (dnaApi) {
          for (const item of WardrobeDnaBridge.listRoles(dnaApi)) {
            if (!item?.baseName || item.isSealed) continue;
            const full = item.fields ? item : WardrobeDnaBridge.getDnaRole(item.baseName, dnaApi, item.formName || '');
            const fw = WardrobeDnaBridge.cleanSlotVal(full?.fields?.['同人标签']);
            if (!fw || /^(?:无|none|-)$/i.test(fw)) continue;
            try {
              const res = dnaApi.patchRoleParts(item.baseName, { fanwork: '' }, {
                formName: item.formName || '', createIfAbsent: false, skipLockedFields: true,
              });
              if (res?.ok) { dnaCleared++; WardrobeDnaBridge.invalidateCache(false); }
            } catch {}
          }
        }
        await save(store);
        if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '一键全员回原创长相', false);
        return { ok: true, count, dnaCleared, store: createChatStore(chatKey, store) };
      });
    }

    function listSceneHistory(store) {
      if (!store?.floorSnapshots) return [];
      const out = [], seen = new Set();
      for (const snap of Object.values(store.floorSnapshots).sort((a, b) => (b.floorId || 0) - (a.floorId || 0))) {
        const sc = String(snap?.scene || '').trim();
        if (!sc || seen.has(sc)) continue;
        seen.add(sc);
        out.push({ floorId: snap.confirmedFloorId ?? snap.floorId, scene: sc });
        if (out.length >= 10) break;
      }
      return out;
    }

    function updateChatScene({ prompt, locked, clear } = {}, chatKey = currentKey()) {
      return serial(async () => {
        const store = await load(chatKey);
        const latest = S.detectLatestAiFloorId();
        const dnaApi = chatKey === currentKey() ? WardrobeDnaBridge.getDnaApi() : null;
        const prev = store.latestScenePrompt || '';
        let touched = false;
        let dnaLocked = false;
        if (clear) {
          store.latestScenePrompt = '';
          store.latestSceneFloorId = latest ?? -1;
          store.sceneState.isLocked = false;
          store.sceneState.confirmedFloorId = latest;
          store.sceneState.owner = WardrobeDnaBridge.HOOK_ID;
          store.sceneState.lastMirroredValue = '';
          if (dnaApi?.patchScene) {
            try {
              const live = dnaApi.getScene?.();
              if (live?.isLocked) dnaLocked = true;
              else dnaApi.patchScene({ env: '', floorId: latest });
            } catch {}
          }
          if (prev) {
            pushLedger(store, {
              category: 'scene', floor: latest, roleName: '本场背景',
              summary: '手动清空了本场背景', diffs: [{ field: '背景', before: prev, after: '' }],
            });
          }
          touched = true;
        } else {
          if (prompt !== undefined) {
            const cleaned = S.cleanScenePrompt(prompt);
            store.latestScenePrompt = cleaned;
            store.latestSceneFloorId = latest ?? -1;
            store.sceneState.confirmedFloorId = latest;
            if (!cleaned) store.sceneState.isLocked = false;
            if (dnaApi?.patchScene) {
              try {
                const live = dnaApi.getScene?.();
                if (!live?.isLocked) {
                  const res = dnaApi.patchScene({ env: cleaned, floorId: latest });
                  if (res?.ok) {
                    store.sceneState.owner = cleaned ? WardrobeDnaBridge.HOOK_ID : '';
                    store.sceneState.lastMirroredValue = cleaned;
                  }
                }
              } catch {}
            }
            if (prev !== cleaned) {
              pushLedger(store, {
                category: 'scene', floor: latest, roleName: '本场背景',
                summary: cleaned ? '手动更新了本场背景' : '手动清空了本场背景',
                diffs: [{ field: '背景', before: prev, after: cleaned }],
              });
            }
            touched = true;
          }
          if (locked !== undefined) {
            const live = dnaApi?.getScene?.();
            const hasScene = Boolean(store.latestScenePrompt || live?.env);
            const nextLock = Boolean(locked && hasScene);
            if (nextLock && !store.latestScenePrompt && live?.env) {
              store.latestScenePrompt = S.cleanScenePrompt(live.env);
              store.latestSceneFloorId = latest ?? -1;
            }
            store.sceneState.isLocked = nextLock;
            if (nextLock && store.sceneState.confirmedFloorId == null) {
              store.sceneState.confirmedFloorId = latest ?? store.latestSceneFloorId;
            }
            if (dnaApi?.patchScene) {
              try { dnaApi.patchScene({ isLocked: nextLock }); } catch {}
            }
            touched = true;
          }
        }
        if (touched) {
          await save(store);
          if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '更新本场背景', false);
        }
        return { ok: true, dnaLocked, store: createChatStore(chatKey, store) };
      });
    }

    function updateRoleProp(roleName, rawProp = '', chatKey = currentKey()) {
      if (!safeKey(roleName)) return Promise.resolve({ ok: false });
      return serial(async () => {
        const store = await load(chatKey);
        const role = store.roles[roleName] || createRole();
        const prev = role.lastPropPrompt || '';
        const cp = S.cleanPropPrompt(rawProp);
        const nextProp = cp === 'none' ? '' : cp;
        const latest = S.detectLatestAiFloorId();
        role.lastPropPrompt = nextProp;
        role.lastPropFloorId = nextProp ? (latest ?? 0) : -1;
        role.rev = (role.rev || 0) + 1;
        bumpIntent(role);
        store.roles[roleName] = role;
        if (chatKey === currentKey()) WardrobeDnaBridge.syncRolePropToDna(roleName, nextProp || 'none');
        if (prev !== nextProp) {
          pushLedger(store, {
            category: 'prop', floor: latest, roleName,
            summary: nextProp ? `「${roleName}」手动设置临时道具` : `「${roleName}」清空了临时道具`,
            diffs: [{ field: '临时道具', before: prev, after: nextProp }],
          });
        }
        await save(store);
        if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '更新临时道具', false);
        return { ok: true, store: createChatStore(chatKey, store) };
      });
    }

    function switchRoleDnaForm(baseName, formName = '', chatKey = currentKey()) {
      return serial(async () => {
        const dnaApi = chatKey === currentKey() ? WardrobeDnaBridge.getDnaApi() : null;
        if (!dnaApi?.setCurrentForm || !baseName) return { ok: false, reason: 'no_api' };
        const res = dnaApi.setCurrentForm(baseName, formName || '');
        if (!res?.ok) return { ok: false, reason: res?.reason || 'failed' };
        skinPlanCache.clear();
        WardrobeDnaBridge.invalidateCache?.(true);
        const store = await load(chatKey);
        store.activeDnaForms ||= {};
        store.activeDnaForms[baseName] = formName || '';
        inheritPureBaseWardrobeToOrigForm(store, dnaApi);
        await save(store);
        if (!isDestroyed && chatKey === currentKey()) scheduleSync(80, '切换角色形态', false);
        return { ok: true, store: createChatStore(chatKey, store) };
      });
    }

    function resolveBoundCanonHits(chatKey = currentKey(), scanText = '', dnaRecords = null) {
      return serial(async () => {
        const store = await loadInternal(chatKey), text = String(scanText || '');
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
        const inherited = chatKey === currentKey() ? inheritPureBaseWardrobeToOrigForm(store) : false;
        const recs = dnaRecords || (chatKey === currentKey() ? readChatu8DnaRecords() : null);
        if (!recs) {
          if (inherited) await save(store);
          return createChatStore(chatKey, store);
        }
        const { entries, latestTsMap } = diffDnaLibraryChanges(recs, store.lastSeenDnaTs);
        if (!inherited && !entries.length && JSON.stringify(latestTsMap) === JSON.stringify(store.lastSeenDnaTs)) return createChatStore(chatKey, store);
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
        bumpIntent(role);
        delete role.autoFloors[hangerKey];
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

    function reconcileTimeline(chatKey = currentKey(), reason = 'change', notifyOnly = false) {
      // 后台事件无需取回整份衣柜，外部调用则不能拿到可直接篡改的缓存引用。
      const result = store => notifyOnly ? undefined : createChatStore(chatKey, store);
      const ctx = stAdapter.getContext(), frames = S.timeline(ctx);
      const latest = S.detectLatestAiFloorId(ctx), previous = observedTimeline;
      const unchanged = previous && previous.size === frames.size &&
        [...frames].every(([id, frame]) => frame.branchFingerprint === previous.get(id)?.branchFingerprint);
      // 宿主插入图片也会报 EDITED。正文和 swipe 身份都没变时，请求仍然有效。
      if (reason === 'edit' && unchanged) return serial(async () => result(await loadInternal(chatKey)));
      observedTimeline = frames;
      verifiedTarget = null;
      const revision = ++timelineRevision, epoch = chatSessionEpoch;
      const valid = () => !isDestroyed && chatKey === currentKey() && epoch === chatSessionEpoch && revision === timelineRevision;
      return serial(async () => {
        const store = await loadInternal(chatKey);
        if (!valid() || !Array.isArray(ctx?.chat)) return result(store);
        let changed = false;
        const removed = new Set();
        for (const [key, snap] of Object.entries(store.floorSnapshots)) {
          const frame = frames.get(+key);
          if (!S.matchesFrame(snap, frame) || (!snap.messageFingerprint && previous &&
              previous.get(+key)?.branchFingerprint !== frame.branchFingerprint)) {
            delete store.floorSnapshots[key];
            removed.add(+key);
            changed = true;
          } else if (!snap.messageFingerprint) {
            Object.assign(snap, S.identity(frame));
            changed = true;
          }
        }
        const rows = C.history(store, latest, frames);
        const api = WardrobeDnaBridge.getDnaApi();
        const forms = {};
        for (const row of rows) for (const [base, form] of Object.entries(row.activeDnaForms)) {
          if (own(forms, base)) continue;
          const hit = WardrobeDnaBridge.getDnaRole(base, api, form);
          if (hit && !hit.isSealed && hit.formName === form) forms[base] = form;
        }
        if (JSON.stringify(forms) !== JSON.stringify(store.activeDnaForms)) {
          store.activeDnaForms = forms;
          changed = true;
        }
        if (!store.sceneState.isLocked) {
          const row = rows.find(s => s.scene || s.sceneCleared);
          const scene = row && !row.sceneCleared && S.age(frames, row.confirmedFloorId, latest) < sceneTtl() ? row.scene : '';
          const confirmed = row?.confirmedFloorId ?? -1;
          if (scene !== store.latestScenePrompt || confirmed !== store.latestSceneFloorId) {
            const prevScene = store.latestScenePrompt || '';
            store.latestScenePrompt = scene;
            store.latestSceneFloorId = confirmed;
            store.sceneState.confirmedFloorId = confirmed;
            changed = true;
            if (valid()) WardrobeDnaBridge.syncSceneToDna(scene, latest, api, store.sceneState, valid, { prevAtlasScene: prevScene });
          }
        }
        for (const [name, role] of Object.entries(store.roles)) {
          const prop = rows.find(s => s.roles[name]?.propPrompt !== undefined);
          const cp = prop && prop.roles[name].propPrompt !== 'none' && S.age(frames, prop.floorId, latest) <= 1
            ? prop.roles[name].propPrompt : '';
          if (role.lastPropPrompt !== cp || role.lastPropFloorId !== (cp ? prop.floorId : -1)) {
            role.lastPropPrompt = cp;
            role.lastPropFloorId = cp ? prop.floorId : -1;
            changed = true;
          }
          const eq = rows.find(s => s.roles[name]?.equipPrompt !== undefined);
          const ce = eq ? (eq.roles[name].equipPrompt === 'none' ? '' : eq.roles[name].equipPrompt) : (role.baseWeaponEquipment || '');
          const syncEq = valid() && api && cfg.wardrobeLockBaseWhenNoDna !== false;
          if (role.weaponEquipment !== ce) {
            role.weaponEquipment = ce;
            changed = true;
            if (syncEq) WardrobeDnaBridge.syncRoleEquipToDna(name, ce, api);
          } else if (removed.size && syncEq) {
            const liveDna = WardrobeDnaBridge.getDnaRole(name, api);
            const liveEq = liveDna && WardrobeDnaBridge.hasEquipField(liveDna) ? String(liveDna.parts?.weaponEquipment ?? liveDna.fields?.['武器装备DNA'] ?? '').trim() : ce;
            if (liveEq !== ce) WardrobeDnaBridge.syncRoleEquipToDna(name, ce, api);
          }
          for (const [hk, id] of Object.entries(role.autoFloors)) {
            const slot = hk === 'theme:swimsuit' ? 'swimsuit' : hk;
            if ((!removed.has(id) && frames.has(id)) || role.lockedSlots[hk] || role.lockedSlots[slot]) continue;
            const row = rows.find(s => s.roles[name]?.outfits[hk] && s.roles[name].intentRev === role.intentRev);
            if (row) {
              role.hangers[hk] = S.parseThreePartOutfit(row.roles[name].outfits[hk]);
              role.autoFloors[hk] = row.floorId;
            } else {
              delete role.autoFloors[hk];
              delete role.hangers[hk];
              if (legacySlots.includes(slot)) role[slot + 'Prompt'] = '';
            }
            role.slotRev[hk] = (role.slotRev[hk] || 0) + 1;
            S.syncLegacyPromptsFromHangers(role);
            changed = true;
          }
        }
        if (changed && valid()) await save(store);
        return result(store);
      });
    }

    function onChatChanged(chatKey = currentKey(), notifyOnly = false) {
      skinPlanCache.clear();
      WardrobeDnaBridge.resetForms();
      WardrobeDnaBridge.clearLoreCache?.();
      WardrobeDnaBridge.setActiveGenContext({ chatKey, targetFloorId: null });
      WardrobeDnaBridge.getDnaApi();
      lastRelay = null;
      observedTimeline = null;
      return reconcileTimeline(chatKey, 'chat', notifyOnly);
    }

    function onExternalDnaChanged(ev = null) {
      skinPlanCache.clear();
      WardrobeDnaBridge.invalidateCache?.(true);
      lastRelay = null;
      const reason = ev?.reason || ev?.type || '';
      if (reason === 'patch') return Promise.resolve(false);
      const key = currentKey();
      return serial(async () => {
        const api = WardrobeDnaBridge.getDnaApi();
        if (!api || isDestroyed || key !== currentKey()) return false;
        const store = await loadInternal(key);
        const recs = readChatu8DnaRecords();
        const inherited = inheritPureBaseWardrobeToOrigForm(store, api);
        const reconciled = reconcileStoreWithAuthoritativeDna(store, api, recs, {
          targetBase: ev?.baseName || '',
          targetFullKey: ev?.fullKey || '',
          fromExternalEvent: true,
        });
        const nextForms = WardrobeDnaBridge.currentForms(api);
        const formsChanged = JSON.stringify(store.activeDnaForms || {}) !== JSON.stringify(nextForms);
        if (formsChanged) store.activeDnaForms = nextForms;
        const changed = inherited || reconciled || formsChanged;
        if (changed) {
          await save(store);
          if (!isDestroyed && key === currentKey()) scheduleSync(60, 'DNA手动建档权威接管', false);
        }
        return changed;
      });
    }

    return {
      chatSummary() {
        const key = currentKey(), store = cache.get(key), roles = store?.roles || {};
        const retired = n => isRetiredPureBaseKey(n, roles, store?.activeDnaForms);
        const names = lastPresent?.chatKey === key ? lastPresent.names : null;
        const presentSet = new Set(names || []);
        const lastGenSet = new Set(store?.lastGenNames || []);
        const totalOverrides = Object.entries(roles).filter(([n, r]) => !retired(n) && r && r.outfitOverride && r.outfitOverride !== 'follow').length;
        const quickNames = unique([...(names || []), ...(store?.lastGenNames || []), ...Object.keys(roles).filter(n => roles[n]?.lastGenAt > 0 || roles[n]?.lastSeenFloor > 0 || roles[n]?.castingPrimaryCid || roles[n]?.boundCanonCid || (roles[n]?.outfitOverride && roles[n].outfitOverride !== 'follow'))]).filter(n => !retired(n));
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
        const liveScene = store ? resolveLiveSceneSummary(store) : null;
        const activeProps = Object.entries(roles).filter(([n, r]) => r?.lastPropPrompt &&
          (!retired(n) || !Object.entries(roles).some(([k, rv]) => k.startsWith(n + '·') && rv?.lastPropPrompt)))
          .map(([n, r]) => ({ name: n, prop: r.lastPropPrompt }));
        return { present: names?.length, presentNames: names ? names.slice() : null, records: Object.keys(roles).filter(n => !retired(n)).length,
          exceptions: names?.filter(n => !retired(n) && roles[n] && roles[n].outfitOverride !== 'follow').length,
          totalOverrides, quickRoles,
          storyMode: store?.storyMode || 'fanwork',
          globalHangerMode: store?.globalHangerMode || '',
          globalWardrobeGender: store?.globalWardrobeGender || '',
          scenePrompt: liveScene?.scenePrompt || '',
          sceneLocked: Boolean(store?.sceneState?.isLocked || WardrobeDnaBridge.getDnaApi()?.getScene?.()?.isLocked),
          activeProps };
      },
      invalidateDna: () => { skinPlanCache.clear(); WardrobeDnaBridge.invalidateCache?.(true); lastRelay = null; },
      onExternalDnaChanged, isRetiredPureBaseKey, pruneGlobalRandomOverridesByGender, applyGlobalRandomThemes,
      reconcileRoleWithAuthoritativeDna, reconcileStoreWithAuthoritativeDna,
      getConfig, updateConfig, createRole, createChatStore, loadChatStore, getChatStoryMode, saveChatStore, onChatChanged, reconcileTimeline, closeDb, getRecentCastLru,
      syncChatGlobalFromPreset, resetAllOverridesToFollow, redrawGlobalActiveHangers, clearGlobalRandomOverrides,
      countLegacyUnupgradedHangers, confirmLegacyPaletteUpgrade, redrawAllUnlockedNonBaseHangers,
      markUnlockedNonBaseDirty, setGlobalPaletteColors, setRolePaletteOrSubType,
      resetAllRolesToOriginal, listSceneHistory, updateChatScene, updateRoleProp, switchRoleDnaForm,
      runLocalMigration613, runDnaMigration613, inheritPureBaseWardrobeToOrigForm, stripStraySaveTail,
      captureCandidateMap, captureCandidateRules, captureCandidateSnapshot, requestValid, verifyOperationTarget, requestPayload, setRoleCanonicalCid, bindRoleSkin, resolveBoundCanonHits,
      eyeMaskOf, hairLengthOf, resolveRoleHairLength, getRoleTraitHints, resolveRoleGenderBit,
      readDnaLibrary, dnaForm, dnaHasFanworkIp, auditionHints, matchesTraits, skinMismatch, recentText,
      buildCastingExclusionSets, evictCollidingOcSkinsWhenCanonArrives, filterGreenlightHits,
      sampleCastingCandidates, queryCastingCatalog, listWorkCategories, searchWorksForCasting, updateCastingFilter,
      readChatu8DnaRecords, computeCoarseGarmentHash, computeRoleStoryGarmentHash,
      buildFacePlan, readSkins, faceFor, actorCid, currentCard, hairMaskOf, dnaNameIndex, outfitChoice, recommendFaces, validName, FODDER_MOB_NAME_RE,
      resolveLiveSceneSummary, resolveFloorContinuityPlan, isRoleFormAppearanceChanged, importLocalRolesToDna,
      canonicalizeReturnedRoleName, addRoleAlias, renameRole, syncDnaLedger, markLedgerRead, undoLedgerOutfit,
      getCurrentHits: () => hitHistory.get(currentKey())?.hits || [],
      detectPresentAndNewRoles, buildWardrobeRelayPayloadAsync, parseAndApplyWardrobeSave,
    };
  })();
