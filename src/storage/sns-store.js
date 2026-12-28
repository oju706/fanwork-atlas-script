  // ==================== 推文评论双写持久化 (storage/sns-store.js) ====================
  // 主权威存 message.extra.fg_sns_replies（随 JSONL 导出与 Swipe 同步），独立 IndexedDB ST_Fanwork_SNS_DB 作本机高速缓存与点赞状态库。
  const Chatu8SnsStore = (() => {
    const SNS_DB_NAME = 'ST_Fanwork_SNS_DB';
    const SNS_DB_VERSION = 1;
    const STORE_CARDS = 'cards';
    const STORE_PREFS = 'prefs';
    const MAX_IDB_CARDS = 1000;
    const MAX_IDB_BYTES = 8 * 1024 * 1024;
    const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
    const MAX_CARDS_PER_MSG = 38;

    let snsDbPromise = null;
    let snsDbFailed = false;
    let saveChatTimer = null;
    let pendingSaveMeta = null;
    const memCardMap = new Map(); // key -> cardRecord (bounded LRU <= 256)
    const memPrefMap = new Map(); // cardId -> { liked: number[], expanded: boolean }

    // 与档案库 chatStoreId 的回退顺序一致。部分宿主提供了方法，但切卡时会暂时返回空值。
    function getChatId(ctx) {
      if (!ctx) return '';
      if (ctx.chatId) return String(ctx.chatId);
      try {
        const id = ctx.getCurrentChatId?.();
        if (id) return String(id);
      } catch {}
      const group = ctx.groupId != null && ctx.groups?.find?.(g => g?.id === ctx.groupId);
      return String(group?.chat_id || ctx.characters?.[ctx.characterId]?.chat ||
        ctx.chat_metadata?.chat_id || ctx.chatMetadata?.chat_id || '');
    }

    function getCurrentChatKey(ctx = stAdapter.getContext()) {
      if (!ctx) return '';
      const raw = getChatId(ctx);
      const scope = ctx.groupId != null ? `g:${ctx.groupId}` : `c:${ctx.characterId ?? ''}`;
      return raw ? `${scope}|${raw}` : scope;
    }

    function getSwipeId(msg) {
      if (!msg || typeof msg !== 'object') return 0;
      return Number.isInteger(msg.swipe_id) ? msg.swipe_id : 0;
    }

    function ensureMessageUid(msg) {
      if (!msg || typeof msg !== 'object') return '';
      const existing = msg.extra?.fg_sns_replies?.uid;
      if (typeof existing === 'string' && existing) return existing;
      const base = `${msg.send_date || ''}|${(msg.name || '').slice(0, 24)}|${String(msg.mes || '').slice(0, 64)}`;
      return 'm_' + Chatu8SnsProtocol.fnv1aHex(base + '|' + Math.random().toString(36).slice(2, 6));
    }

    function encodeCardForExtra(c) {
      const base = { id: c.id, td: c.tagDigest, nd: c.normDigest, ld: c.looseDigest || '', sd: c.sceneDigest || '', ad: c.anchorDigest || '', sz: c.size || '' };
      if (c.skeletonDigest) base.kd = c.skeletonDigest;
      if (c.boundLinkDigest) base.bd = c.boundLinkDigest;
      if (c.rawTagDigest && c.rawTagDigest !== c.tagDigest) base.rtd = c.rawTagDigest;
      if (c.rawNormDigest && c.rawNormDigest !== c.normDigest) base.rnd = c.rawNormDigest;
      if (Number.isInteger(c.sourceIndex) && c.sourceIndex >= 0) base.si = c.sourceIndex;
      if (Number.isInteger(c.totalBlocks) && c.totalBlocks > 0) base.tb = c.totalBlocks;
      if (c.anchorText) base.at = String(c.anchorText).slice(-80);
      if (c.isBonusEgg) base.eb = 1;
      if (c.folio) {
        const f = c.folio, fo = [f.skin, f.code, f.time, f.title, f.author, f.upperSub, f.upperParas || [], f.lowerSub, f.lowerParas || [], f.ps, f.stamp];
        if (f.layout === 'letter' || f.letterParas?.length) fo.push(f.layout || 'letter', f.letterParas || [], f.signName || '');
        return { k: 'f', ...base, sk: c.skinOverride || '', to: c.timeOverride != null ? c.timeOverride : '', fo };
      }
      if (c.doubleBack) base.db = Chatu8DoubleImageRuntime.pack(c.doubleBack);
      const p = c.sns?.poster;
      const pb = c.polaroidBack ? [c.polaroidBack.mode || 'story', c.polaroidBack.skin || 'warm', c.polaroidBack.tier || 'UR', c.polaroidBack.badge || '', c.polaroidBack.author || '', c.polaroidBack.line1 || '', c.polaroidBack.line2 || '', c.polaroidBack.foot || ''] : null;
      return { ...base, th: c.theme || '', p: p ? [p.name, p.handle, p.verified ? 1 : 0, p.time, p.stats] : null,
        r: (c.sns?.replies || []).map(r => [r.name, r.handle, r.verified ? 1 : 0, r.time, r.replyTo, r.text, r.likesNum]),
        ...(pb ? { pb } : {}) };
    }

    function decodeCardFromExtra(raw) {
      if (!raw || typeof raw !== 'object' || (!raw.td && !raw.nd && !raw.ld && !raw.bd)) return null;
      const S = (v, d = '') => String(v || d);
      const base = {
        tagDigest: S(raw.td), normDigest: S(raw.nd), looseDigest: S(raw.ld), skeletonDigest: S(raw.kd), boundLinkDigest: S(raw.bd),
        rawTagDigest: S(raw.rtd), rawNormDigest: S(raw.rnd), sceneDigest: S(raw.sd), anchorDigest: S(raw.ad),
        anchorText: S(raw.at), sourceIndex: Number.isInteger(raw.si) ? raw.si : -1, totalBlocks: Number.isInteger(raw.tb) && raw.tb > 0 ? raw.tb : 0, size: S(raw.sz), isBonusEgg: Boolean(raw.eb),
      };
      if (raw.k === 'f' && Array.isArray(raw.fo)) {
        const fo = raw.fo, lp = Array.isArray(fo[12]) ? fo[12].map(String) : [], author = S(fo[4]);
        const folio = { layout: fo[11] === 'letter' || lp.length ? 'letter' : 'split', skin: S(fo[0], 'note'), code: S(fo[1]), time: S(fo[2]),
          title: S(fo[3], '秘藏观察手札'), author, upperSub: S(fo[5], '上半页 · 现场纪事'), upperParas: Array.isArray(fo[6]) ? fo[6].map(String) : [],
          lowerSub: S(fo[7], '下半页 · 夹页私语'), lowerParas: Array.isArray(fo[8]) ? fo[8].map(String) : [],
          letterParas: lp, signName: S(fo[13], author), ps: S(fo[9]), stamp: S(fo[10]) };
        if (!folio.upperParas.length && !folio.lowerParas.length && !lp.length) return null;
        return { id: S(raw.id, 'f_' + (raw.ld || raw.nd || raw.td || raw.bd).slice(0, 10)), ...base, skinOverride: S(raw.sk), timeOverride: S(raw.to), folio, polaroidBack: null, sns: null };
      }
      const poster = Array.isArray(raw.p) ? { name: S(raw.p[0], '匿名用户'), handle: S(raw.p[1]), verified: Boolean(raw.p[2]), time: S(raw.p[3], '刚刚'), stats: S(raw.p[4]) } : null;
      const replies = Array.isArray(raw.r) ? raw.r.filter(Array.isArray).map(x => ({
        name: S(x[0], '吃瓜路人'), handle: S(x[1]), verified: Boolean(x[2]), time: S(x[3]), replyTo: S(x[4]), text: S(x[5]),
        likesNum: Number.isFinite(Number(x[6])) ? Number(x[6]) : 16,
      })) : [];
      const doubleBack = raw.db && Chatu8DoubleImageRuntime.unpack(raw.db);
      const polaroidBack = !doubleBack && Array.isArray(raw.pb) && (raw.pb[5] || raw.pb[6]) ? {
        mode: S(raw.pb[0], 'story'), skin: S(raw.pb[1], 'warm'), tier: S(raw.pb[2], 'UR'),
        badge: S(raw.pb[3]), author: S(raw.pb[4]), line1: S(raw.pb[5]), line2: S(raw.pb[6]), foot: S(raw.pb[7]),
      } : null;
      const sns = (poster || replies.length) ? { poster, replies } : null;
      if (!sns && !polaroidBack && !doubleBack) return null;
      return { id: S(raw.id, (polaroidBack && !sns ? 'b_' : 'c_') + (raw.ld || raw.nd || raw.td || raw.bd).slice(0, 10)), ...base, theme: raw.th === 'dark' || raw.th === 'light' ? raw.th : '', folio: null, polaroidBack, doubleBack, sns };
    }

    function boxOf(msg) {
      const sw = getSwipeId(msg), d = msg?.extra?.fg_sns_replies;
      return d && (d.swipeId == null || d.swipeId === sw) ? d : msg?.swipe_info?.[sw]?.extra?.fg_sns_replies;
    }
    function readMessageCards(msg) {
      const box = boxOf(msg);
      return Array.isArray(box?.cards) ? box.cards.map(decodeCardFromExtra).filter(Boolean) : [];
    }

    function writeMessageCard(ctx, mesId, card, { chatKey, persist = true } = {}) {
      const msg = Array.isArray(ctx?.chat) ? ctx.chat[mesId] : null;
      if (!msg || typeof msg !== 'object') return null;
      const sw = getSwipeId(msg);
      if (!msg.extra || typeof msg.extra !== 'object') msg.extra = {};
      const cur = boxOf(msg), uid = cur?.uid || ensureMessageUid(msg);
      const prev = Array.isArray(cur?.cards) ? cur.cards.slice() : [], enc = encodeCardForExtra(card);
      const i = prev.findIndex(c => c && (c.id === enc.id || (enc.ld && c.ld === enc.ld) || (enc.nd && c.nd === enc.nd)));
      if (i >= 0) {
        const old = prev[i].db;
        if (old && enc.db && !card.doubleBack?.key && old[1] === enc.db[1] && old[2] === enc.db[2]) enc.db[3] = old[3];
        prev[i] = enc;
      }
      else { prev.push(enc); if (prev.length > MAX_CARDS_PER_MSG) prev.splice(0, prev.length - MAX_CARDS_PER_MSG); }
      const box = { v: 1, uid, swipeId: sw, cards: prev };
      msg.extra.fg_sns_replies = box;
      const swInfo = Array.isArray(msg.swipe_info) && msg.swipe_info[sw];
      if (swInfo && typeof swInfo === 'object') (swInfo.extra && typeof swInfo.extra === 'object' ? swInfo.extra : (swInfo.extra = {})).fg_sns_replies = box;
      const ck = chatKey || getCurrentChatKey(ctx);
      putMemCard(ck, sw, card);
      if (!card.doubleBack) putIdbCard(ck, uid, sw, card).catch(() => {});
      if (persist) scheduleChatSave(ck, chatSessionEpoch);
      return uid;
    }

    function updateMessageCardTheme(ctx, mesId, cardId, theme) {
      if (theme !== 'dark' && theme !== 'light') return;
      const f = ctx?.chat?.[mesId]?.extra?.fg_sns_replies?.cards?.find?.(c => c?.id === cardId);
      if (f && f.th !== theme) f.th = theme;
    }

    function updateMessageCardFolioMeta(ctx, mesId, cardId, { skinOverride, timeOverride } = {}) {
      const f = ctx?.chat?.[mesId]?.extra?.fg_sns_replies?.cards?.find?.(c => c?.id === cardId);
      if (!f) return;
      let ch = false;
      if (typeof skinOverride === 'string' && f.sk !== skinOverride) { f.sk = skinOverride; ch = true; }
      if (typeof timeOverride === 'string' && f.to !== timeOverride) { f.to = timeOverride; ch = true; }
      if (ch) scheduleChatSave(getCurrentChatKey(ctx), chatSessionEpoch);
    }

    function scheduleChatSave(chatKey, expectedChatEpoch = chatSessionEpoch, delayMs = 900) {
      if (isDestroyed || !stAdapter.canSaveChat()) return;
      pendingSaveMeta = { chatKey, expectedChatEpoch };
      clearTimeout(saveChatTimer);
      saveChatTimer = setTimeout(() => {
        saveChatTimer = null;
        const m = pendingSaveMeta; pendingSaveMeta = null;
        if (!m || isDestroyed) return;
        const ctx = stAdapter.getContext();
        if (ctx && m.expectedChatEpoch === chatSessionEpoch && (!m.chatKey || getCurrentChatKey(ctx) === m.chatKey)) Promise.resolve(stAdapter.saveChat(ctx)).catch(() => {});
      }, delayMs);
    }

    const idbOp = (db, stores, mode, fn, fb = null) => !db ? Promise.resolve(fb) : new Promise(res => {
      try {
        const tx = db.transaction(stores, mode);
        const r = fn(tx);
        if (r && 'onsuccess' in r) { r.onsuccess = () => res(r.result ?? fb); r.onerror = () => res(fb); }
        else { tx.oncomplete = () => res(true); tx.onerror = () => res(fb); }
      } catch { res(fb); }
    });

    async function hasIdbCardsForChat(chatKey) {
      if (!chatKey) return false;
      return Number(await idbOp(await openSnsDb(), STORE_CARDS, 'readonly', tx => tx.objectStore(STORE_CARDS).index('chatKey').count(chatKey), 0)) > 0;
    }

    const memKey = (ck, sw, d) => `${ck}|s${sw}|${d}`;
    function putMemCard(ck, sw, card) {
      if (!card || card.doubleBack) return;
      for (const d of new Set([card.looseDigest, card.boundLinkDigest, card.skeletonDigest, card.normDigest, card.rawNormDigest, card.tagDigest, card.rawTagDigest].filter(Boolean))) {
        const k = memKey(ck || '', sw || 0, d);
        memCardMap.delete(k); memCardMap.set(k, card);
      }
      while (memCardMap.size > 256) memCardMap.delete(memCardMap.keys().next().value);
    }
    function getMemCard(ck, sw, digests) {
      const d = typeof digests === 'string' ? { normDigest: digests } : (digests || {});
      for (const k of [d.tagDigest, d.normDigest, d.looseDigest, d.skeletonDigest]) {
        const hit = k && memCardMap.get(memKey(ck || '', sw || 0, k));
        if (hit) return hit;
      }
      return null;
    }

    function openSnsDb() {
      if (snsDbFailed || typeof topWin?.indexedDB === 'undefined') return Promise.resolve(null);
      return snsDbPromise ||= new Promise(res => {
        try {
          const req = topWin.indexedDB.open(SNS_DB_NAME, SNS_DB_VERSION);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_CARDS)) {
              const s = db.createObjectStore(STORE_CARDS, { keyPath: 'key' });
              s.createIndex('updatedAt', 'updatedAt', { unique: false });
              s.createIndex('chatKey', 'chatKey', { unique: false });
            }
            if (!db.objectStoreNames.contains(STORE_PREFS)) db.createObjectStore(STORE_PREFS, { keyPath: 'key' }).createIndex('updatedAt', 'updatedAt', { unique: false });
          };
          req.onsuccess = () => res(req.result);
          req.onerror = () => { snsDbFailed = true; snsDbPromise = null; res(null); };
        } catch { snsDbFailed = true; snsDbPromise = null; res(null); }
      });
    }

    let idbPruneChecked = false;
    async function putIdbCard(ck, uid, sw, card) {
      const db = await openSnsDb();
      if (!db) return;
      const enc = encodeCardForExtra(card), now = Date.now(), bytes = JSON.stringify(enc).length;
      const keys = [...new Set([card.looseDigest || card.normDigest || card.tagDigest, card.boundLinkDigest, card.skeletonDigest].filter(Boolean))];
      await idbOp(db, STORE_CARDS, 'readwrite', tx => {
        const st = tx.objectStore(STORE_CARDS);
        for (const k of keys) st.put({ key: `${ck || '_'}::s${sw || 0}::${k}`, chatKey: ck || '_', uid: uid || '', swipeId: sw || 0, updatedAt: now, bytes, card: enc });
      });
      if (!idbPruneChecked) { idbPruneChecked = true; pruneIdbCards(db).catch(() => {}); }
    }

    async function getIdbCard(ck, sw, digests) {
      const db = await openSnsDb();
      if (!db) return null;
      const d = typeof digests === 'string' ? { normDigest: digests } : (digests || {});
      for (const x of new Set([d.looseDigest, d.normDigest, d.tagDigest, d.skeletonDigest].filter(Boolean))) {
        const rec = await idbOp(db, STORE_CARDS, 'readonly', tx => tx.objectStore(STORE_CARDS).get(`${ck || '_'}::s${sw || 0}::${x}`));
        const dec = rec?.card && decodeCardFromExtra(rec.card);
        if (dec) { putMemCard(ck, sw, dec); return dec; }
      }
      return null;
    }

    async function pruneIdbCards(db) {
      const all = await idbOp(db, STORE_CARDS, 'readonly', tx => tx.objectStore(STORE_CARDS).getAll(), []);
      if (!Array.isArray(all) || !all.length) return;
      const now = Date.now(), stale = [], kept = [];
      let bytes = 0;
      for (const r of all) {
        if (!r || now - (r.updatedAt || 0) > MAX_AGE_MS) { if (r?.key) stale.push(r.key); }
        else { bytes += Number(r.bytes || 512); kept.push(r); }
      }
      if (kept.length > MAX_IDB_CARDS || bytes > MAX_IDB_BYTES) {
        kept.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
        while (kept.length && (kept.length > MAX_IDB_CARDS * 0.8 || bytes > MAX_IDB_BYTES * 0.8)) {
          const o = kept.shift(); stale.push(o.key); bytes -= Number(o.bytes || 512);
        }
      }
      if (stale.length) await idbOp(db, STORE_CARDS, 'readwrite', tx => { const st = tx.objectStore(STORE_CARDS); for (const k of stale) st.delete(k); });
    }

    const getPrefSync = id => memPrefMap.get(id) || { liked: [], expanded: false };
    async function loadPref(id) {
      if (memPrefMap.has(id)) return memPrefMap.get(id);
      const rec = await idbOp(await openSnsDb(), STORE_PREFS, 'readonly', tx => tx.objectStore(STORE_PREFS).get(id));
      const val = { liked: Array.isArray(rec?.liked) ? rec.liked : [], expanded: Boolean(rec?.expanded) };
      memPrefMap.set(id, val); return val;
    }
    function savePref(id, pref) {
      const clean = { liked: Array.isArray(pref?.liked) ? pref.liked.slice(0, 64) : [], expanded: Boolean(pref?.expanded) };
      memPrefMap.set(id, clean);
      openSnsDb().then(db => idbOp(db, STORE_PREFS, 'readwrite', tx => { tx.objectStore(STORE_PREFS).put({ key: id, ...clean, updatedAt: Date.now() }); })).catch(() => {});
    }
    async function clearSnsLocalCache() {
      memCardMap.clear(); memPrefMap.clear();
      await idbOp(await openSnsDb(), [STORE_CARDS, STORE_PREFS], 'readwrite', tx => { tx.objectStore(STORE_CARDS).clear(); tx.objectStore(STORE_PREFS).clear(); });
    }
    function closeSnsDb() {
      clearTimeout(saveChatTimer); saveChatTimer = pendingSaveMeta = null; idbPruneChecked = false;
      if (snsDbPromise) { snsDbPromise.then(db => { try { db?.close?.(); } catch {} }).catch(() => {}); snsDbPromise = null; }
      snsDbFailed = false;
    }

    return {
      getChatId, getCurrentChatKey,
      getSwipeId,
      boxOf, readMessageCards,
      writeMessageCard,
      updateMessageCardTheme,
      updateMessageCardFolioMeta,
      getMemCard,
      getIdbCard,
      hasIdbCardsForChat,
      scheduleChatSave,
      getPrefSync,
      loadPref,
      savePref,
      clearSnsLocalCache,
      closeSnsDb,
      encodeCardForExtra,
      decodeCardFromExtra,
    };
  })();
