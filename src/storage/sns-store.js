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
    const MAX_CARDS_PER_MSG = 12;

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

    function encodeCardForExtra(card) {
      if (card.folio) {
        const f = card.folio;
        const fo = [f.skin, f.code, f.time, f.title, f.author, f.upperSub, f.upperParas || [], f.lowerSub, f.lowerParas || [], f.ps, f.stamp];
        if (f.layout === 'letter' || (Array.isArray(f.letterParas) && f.letterParas.length > 0)) {
          fo.push(f.layout || 'letter', f.letterParas || [], f.signName || '');
        }
        const out = {
          k: 'f',
          id: card.id,
          td: card.tagDigest,
          nd: card.normDigest,
          ld: card.looseDigest || '',
          sd: card.sceneDigest || '',
          ad: card.anchorDigest || '',
          sz: card.size || '',
          sk: card.skinOverride || '',
          to: card.timeOverride != null ? card.timeOverride : '',
          fo,
        };
        if (card.isBonusEgg) out.eb = 1;
        return out;
      }
      const p = card.sns?.poster;
      const poster = p ? [p.name, p.handle, p.verified ? 1 : 0, p.time, p.stats] : null;
      const replies = (card.sns?.replies || []).map(r => [
        r.name, r.handle, r.verified ? 1 : 0, r.time, r.replyTo, r.text, r.likesNum,
      ]);
      const out = {
        id: card.id,
        td: card.tagDigest,
        nd: card.normDigest,
        ld: card.looseDigest || '',
        sd: card.sceneDigest || '',
        ad: card.anchorDigest || '',
        sz: card.size || '',
        th: card.theme || '',
        p: poster,
        r: replies,
      };
      if (card.isBonusEgg) out.eb = 1;
      return out;
    }

    function decodeCardFromExtra(raw) {
      if (!raw || typeof raw !== 'object' || (!raw.td && !raw.nd && !raw.ld)) return null;
      if (raw.k === 'f' && Array.isArray(raw.fo)) {
        const fo = raw.fo;
        const letterParas = Array.isArray(fo[12]) ? fo[12].map(String) : [];
        const layout = fo[11] === 'letter' || letterParas.length > 0 ? 'letter' : 'split';
        const author = String(fo[4] || '');
        const folio = {
          layout,
          skin: String(fo[0] || 'note'),
          code: String(fo[1] || ''),
          time: String(fo[2] || ''),
          title: String(fo[3] || '秘藏观察手札'),
          author,
          upperSub: String(fo[5] || '上半页 · 现场纪事'),
          upperParas: Array.isArray(fo[6]) ? fo[6].map(String) : [],
          lowerSub: String(fo[7] || '下半页 · 夹页私语'),
          lowerParas: Array.isArray(fo[8]) ? fo[8].map(String) : [],
          letterParas,
          signName: String(fo[13] || author),
          ps: String(fo[9] || ''),
          stamp: String(fo[10] || ''),
        };
        if (!folio.upperParas.length && !folio.lowerParas.length && !folio.letterParas.length) return null;
        return {
          id: String(raw.id || ('f_' + (raw.ld || raw.nd || raw.td).slice(0, 10))),
          tagDigest: String(raw.td || ''),
          normDigest: String(raw.nd || ''),
          looseDigest: String(raw.ld || ''),
          sceneDigest: String(raw.sd || ''),
          anchorDigest: String(raw.ad || ''),
          size: String(raw.sz || ''),
          isBonusEgg: Boolean(raw.eb),
          skinOverride: raw.sk ? String(raw.sk) : '',
          timeOverride: raw.to ? String(raw.to) : '',
          folio,
          sns: null,
        };
      }
      const poster = Array.isArray(raw.p) ? {
        name: String(raw.p[0] || '匿名用户'),
        handle: String(raw.p[1] || ''),
        verified: Boolean(raw.p[2]),
        time: String(raw.p[3] || '刚刚'),
        stats: String(raw.p[4] || ''),
      } : null;
      const replies = Array.isArray(raw.r) ? raw.r.filter(Array.isArray).map(x => ({
        name: String(x[0] || '吃瓜路人'),
        handle: String(x[1] || ''),
        verified: Boolean(x[2]),
        time: String(x[3] || ''),
        replyTo: String(x[4] || ''),
        text: String(x[5] || ''),
        likesNum: Number.isFinite(Number(x[6])) ? Number(x[6]) : 16,
      })) : [];
      if (!poster && !replies.length) return null;
      return {
        id: String(raw.id || ('c_' + (raw.ld || raw.nd || raw.td).slice(0, 10))),
        tagDigest: String(raw.td || ''),
        normDigest: String(raw.nd || ''),
        looseDigest: String(raw.ld || ''),
        sceneDigest: String(raw.sd || ''),
        anchorDigest: String(raw.ad || ''),
        size: String(raw.sz || ''),
        isBonusEgg: Boolean(raw.eb),
        theme: raw.th === 'dark' || raw.th === 'light' ? raw.th : '',
        folio: null,
        sns: { poster, replies },
      };
    }

    function readMessageCards(msg) {
      if (!msg || typeof msg !== 'object') return [];
      const swipeId = getSwipeId(msg);
      const fromDirect = msg.extra?.fg_sns_replies;
      const fromSwipe = Array.isArray(msg.swipe_info) ? msg.swipe_info[swipeId]?.extra?.fg_sns_replies : null;
      const directMatches = Boolean(fromDirect && (fromDirect.swipeId == null || fromDirect.swipeId === swipeId));
      const box = directMatches ? fromDirect : (fromSwipe || null);
      if (!box || !Array.isArray(box.cards) || !box.cards.length) return [];
      const out = [];
      for (const raw of box.cards) {
        const card = decodeCardFromExtra(raw);
        if (card) out.push(card);
      }
      return out;
    }

    function writeMessageCard(ctx, mesId, card, { chatKey, epoch, persist = true } = {}) {
      const chat = ctx?.chat;
      if (!Array.isArray(chat) || mesId < 0 || mesId >= chat.length) return null;
      const msg = chat[mesId];
      if (!msg || typeof msg !== 'object') return null;
      const swipeId = getSwipeId(msg);
      if (!msg.extra || typeof msg.extra !== 'object') msg.extra = {};
      const existingBox = msg.extra.fg_sns_replies;
      const uid = (existingBox && typeof existingBox.uid === 'string' && existingBox.uid) || ensureMessageUid(msg);
      const prevCards = (existingBox && existingBox.swipeId === swipeId && Array.isArray(existingBox.cards))
        ? existingBox.cards.slice()
        : [];

      const encoded = encodeCardForExtra(card);
      const idx = prevCards.findIndex(c => c && (c.id === encoded.id || (encoded.ld && c.ld === encoded.ld) || (encoded.nd && c.nd === encoded.nd)));
      if (idx >= 0) prevCards[idx] = encoded;
      else {
        prevCards.push(encoded);
        if (prevCards.length > MAX_CARDS_PER_MSG) prevCards.splice(0, prevCards.length - MAX_CARDS_PER_MSG);
      }

      const nextBox = { v: 1, uid, swipeId, cards: prevCards };
      msg.extra.fg_sns_replies = nextBox;
      if (Array.isArray(msg.swipe_info) && msg.swipe_info[swipeId] && typeof msg.swipe_info[swipeId] === 'object') {
        if (!msg.swipe_info[swipeId].extra || typeof msg.swipe_info[swipeId].extra !== 'object') {
          msg.swipe_info[swipeId].extra = {};
        }
        msg.swipe_info[swipeId].extra.fg_sns_replies = nextBox;
      }

      const ck = chatKey || getCurrentChatKey(ctx);
      putMemCard(ck, swipeId, card);
      putIdbCard(ck, uid, swipeId, card).catch(() => {});
      if (persist) scheduleChatSave(ck, chatSessionEpoch);
      return uid;
    }

    function updateMessageCardTheme(ctx, mesId, cardId, theme) {
      if (theme !== 'dark' && theme !== 'light') return;
      const msg = ctx?.chat?.[mesId];
      const box = msg?.extra?.fg_sns_replies;
      if (!box || !Array.isArray(box.cards)) return;
      const found = box.cards.find(c => c && c.id === cardId);
      if (found && found.th !== theme) found.th = theme;
    }

    function updateMessageCardFolioMeta(ctx, mesId, cardId, { skinOverride, timeOverride } = {}) {
      const msg = ctx?.chat?.[mesId];
      const box = msg?.extra?.fg_sns_replies;
      if (!box || !Array.isArray(box.cards)) return;
      const found = box.cards.find(c => c && c.id === cardId);
      if (!found) return;
      let changed = false;
      if (typeof skinOverride === 'string' && found.sk !== skinOverride) { found.sk = skinOverride; changed = true; }
      if (typeof timeOverride === 'string' && found.to !== timeOverride) { found.to = timeOverride; changed = true; }
      if (changed) scheduleChatSave(getCurrentChatKey(ctx), chatSessionEpoch);
    }

    function scheduleChatSave(chatKey, expectedChatEpoch = chatSessionEpoch, delayMs = 900) {
      if (isDestroyed || !stAdapter.canSaveChat()) return;
      pendingSaveMeta = { chatKey, expectedChatEpoch };
      clearTimeout(saveChatTimer);
      saveChatTimer = setTimeout(() => {
        saveChatTimer = null;
        const meta = pendingSaveMeta;
        pendingSaveMeta = null;
        if (!meta || isDestroyed) return;
        const ctx = stAdapter.getContext();
        if (!ctx || meta.expectedChatEpoch !== chatSessionEpoch || (meta.chatKey && getCurrentChatKey(ctx) !== meta.chatKey)) return;
        Promise.resolve(stAdapter.saveChat(ctx)).catch(() => {});
      }, delayMs);
    }

    async function hasIdbCardsForChat(chatKey) {
      const db = await openSnsDb();
      if (!db || !chatKey) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_CARDS, 'readonly');
          const req = tx.objectStore(STORE_CARDS).index('chatKey').count(chatKey);
          req.onsuccess = () => resolve(Number(req.result || 0) > 0);
          req.onerror = () => resolve(false);
        } catch { resolve(false); }
      });
    }

    function memKey(chatKey, swipeId, digest) {
      return `${chatKey}|s${swipeId}|${digest}`;
    }

    function putMemCard(chatKey, swipeId, card) {
      if (!card) return;
      const keys = [...new Set([card.looseDigest, card.normDigest, card.tagDigest].filter(Boolean))];
      for (const d of keys) {
        const k = memKey(chatKey || '', swipeId || 0, d);
        if (memCardMap.has(k)) memCardMap.delete(k);
        memCardMap.set(k, card);
      }
      while (memCardMap.size > 256) {
        const first = memCardMap.keys().next().value;
        memCardMap.delete(first);
      }
    }

    function getMemCard(chatKey, swipeId, digests) {
      const d = typeof digests === 'string' ? { normDigest: digests } : (digests || {});
      for (const key of [d.tagDigest, d.normDigest, d.looseDigest]) {
        if (!key) continue;
        const hit = memCardMap.get(memKey(chatKey || '', swipeId || 0, key));
        if (hit) return hit;
      }
      return null;
    }

    function openSnsDb() {
      if (snsDbFailed || typeof topWin?.indexedDB === 'undefined') return Promise.resolve(null);
      if (snsDbPromise) return snsDbPromise;
      snsDbPromise = new Promise((resolve) => {
        try {
          const req = topWin.indexedDB.open(SNS_DB_NAME, SNS_DB_VERSION);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_CARDS)) {
              const s = db.createObjectStore(STORE_CARDS, { keyPath: 'key' });
              s.createIndex('updatedAt', 'updatedAt', { unique: false });
              s.createIndex('chatKey', 'chatKey', { unique: false });
            }
            if (!db.objectStoreNames.contains(STORE_PREFS)) {
              const p = db.createObjectStore(STORE_PREFS, { keyPath: 'key' });
              p.createIndex('updatedAt', 'updatedAt', { unique: false });
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => { snsDbFailed = true; snsDbPromise = null; resolve(null); };
        } catch {
          snsDbFailed = true;
          snsDbPromise = null;
          resolve(null);
        }
      });
      return snsDbPromise;
    }

    let idbPruneChecked = false;
    async function putIdbCard(chatKey, uid, swipeId, card) {
      const db = await openSnsDb();
      if (!db) return;
      const now = Date.now();
      const encoded = encodeCardForExtra(card);
      const record = {
        key: `${chatKey || '_'}::s${swipeId || 0}::${card.looseDigest || card.normDigest || card.tagDigest}`,
        chatKey: chatKey || '_',
        uid: uid || '',
        swipeId: swipeId || 0,
        updatedAt: now,
        bytes: JSON.stringify(encoded).length,
        card: encoded,
      };
      await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_CARDS, 'readwrite');
          tx.objectStore(STORE_CARDS).put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch { resolve(); }
      });
      if (!idbPruneChecked) {
        idbPruneChecked = true;
        pruneIdbCards(db).catch(() => {});
      }
    }

    async function getIdbCard(chatKey, swipeId, digests) {
      const db = await openSnsDb();
      if (!db) return null;
      const d = typeof digests === 'string' ? { normDigest: digests } : (digests || {});
      const keys = [...new Set([d.looseDigest, d.normDigest, d.tagDigest].filter(Boolean))]
        .map(x => `${chatKey || '_'}::s${swipeId || 0}::${x}`);
      for (const key of keys) {
        const rec = await new Promise((resolve) => {
          try {
            const tx = db.transaction(STORE_CARDS, 'readonly');
            const req = tx.objectStore(STORE_CARDS).get(key);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
          } catch { resolve(null); }
        });
        if (rec?.card) {
          const decoded = decodeCardFromExtra(rec.card);
          if (decoded) {
            putMemCard(chatKey, swipeId, decoded);
            return decoded;
          }
        }
      }
      return null;
    }

    async function pruneIdbCards(db) {
      const all = await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_CARDS, 'readonly');
          const req = tx.objectStore(STORE_CARDS).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        } catch { resolve([]); }
      });
      if (!all.length) return;
      const now = Date.now();
      const stale = [];
      let totalBytes = 0;
      const kept = [];
      for (const row of all) {
        if (!row || (now - (row.updatedAt || 0)) > MAX_AGE_MS) {
          if (row?.key) stale.push(row.key);
        } else {
          totalBytes += Number(row.bytes || 512);
          kept.push(row);
        }
      }
      if (kept.length > MAX_IDB_CARDS || totalBytes > MAX_IDB_BYTES) {
        kept.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
        const targetCount = Math.floor(MAX_IDB_CARDS * 0.8);
        const targetBytes = Math.floor(MAX_IDB_BYTES * 0.8);
        while (kept.length > 0 && (kept.length > targetCount || totalBytes > targetBytes)) {
          const old = kept.shift();
          stale.push(old.key);
          totalBytes -= Number(old.bytes || 512);
        }
      }
      if (!stale.length) return;
      await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_CARDS, 'readwrite');
          const st = tx.objectStore(STORE_CARDS);
          for (const k of stale) st.delete(k);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch { resolve(); }
      });
    }

    function getPrefSync(cardId) {
      return memPrefMap.get(cardId) || { liked: [], expanded: false };
    }

    async function loadPref(cardId) {
      if (memPrefMap.has(cardId)) return memPrefMap.get(cardId);
      const db = await openSnsDb();
      if (!db) return { liked: [], expanded: false };
      const rec = await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_PREFS, 'readonly');
          const req = tx.objectStore(STORE_PREFS).get(cardId);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch { resolve(null); }
      });
      const val = {
        liked: Array.isArray(rec?.liked) ? rec.liked : [],
        expanded: Boolean(rec?.expanded),
      };
      memPrefMap.set(cardId, val);
      return val;
    }

    function savePref(cardId, pref) {
      const clean = {
        liked: Array.isArray(pref?.liked) ? pref.liked.slice(0, 64) : [],
        expanded: Boolean(pref?.expanded),
      };
      memPrefMap.set(cardId, clean);
      openSnsDb().then((db) => {
        if (!db) return;
        try {
          const tx = db.transaction(STORE_PREFS, 'readwrite');
          tx.objectStore(STORE_PREFS).put({ key: cardId, ...clean, updatedAt: Date.now() });
        } catch {}
      }).catch(() => {});
    }

    async function clearSnsLocalCache() {
      memCardMap.clear();
      memPrefMap.clear();
      const db = await openSnsDb();
      if (!db) return;
      await new Promise((resolve) => {
        try {
          const tx = db.transaction([STORE_CARDS, STORE_PREFS], 'readwrite');
          tx.objectStore(STORE_CARDS).clear();
          tx.objectStore(STORE_PREFS).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch { resolve(); }
      });
    }

    function closeSnsDb() {
      clearTimeout(saveChatTimer);
      saveChatTimer = null;
      pendingSaveMeta = null;
      idbPruneChecked = false;
      if (snsDbPromise) {
        snsDbPromise.then(db => { try { db?.close?.(); } catch {} }).catch(() => {});
        snsDbPromise = null;
      }
      snsDbFailed = false;
    }

    return {
      getChatId, getCurrentChatKey,
      getSwipeId,
      readMessageCards,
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
