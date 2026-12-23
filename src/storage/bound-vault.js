  // ==================== 极简图文绑定相册存储 (storage/bound-vault.js) ====================
  // 数据库：st_chatu8_bound_vault_v1 / 表：saved_cards（仅存 1~2 KB 纯文本 + imgUrl 引用，不存大体积 Base64）
  const Chatu8BoundVault = (() => {
    const DB_NAME = 'st_chatu8_bound_vault_v1';
    const DB_VERSION = 1;
    const STORE_NAME = 'saved_cards';
    const NATIVE_TOGGLE_KEY = 'st_fanwork_bound_native_album_v1';

    let dbPromise = null;
    let dbFailed = false;
    const memFallback = new Map();

    function getReadNativeAlbum() {
      try { return topWin?.localStorage?.getItem(NATIVE_TOGGLE_KEY) === '1'; } catch { return false; }
    }
    function setReadNativeAlbum(enabled) {
      try { topWin?.localStorage?.setItem(NATIVE_TOGGLE_KEY, enabled ? '1' : '0'); } catch {}
    }

    function openDb() {
      if (dbFailed || typeof topWin?.indexedDB === 'undefined') return Promise.resolve(null);
      if (dbPromise) return dbPromise;
      dbPromise = new Promise((resolve) => {
        try {
          const req = topWin.indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
              const s = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
              s.createIndex('characterId', 'characterId', { unique: false });
              s.createIndex('savedAt', 'savedAt', { unique: false });
              s.createIndex('imgUrl', 'imgUrl', { unique: false });
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => { dbFailed = true; dbPromise = null; resolve(null); };
          req.onblocked = () => { dbPromise = null; resolve(null); };
        } catch {
          dbFailed = true;
          dbPromise = null;
          resolve(null);
        }
      });
      return dbPromise;
    }

    function normalizeRecord(input) {
      const charId = String(input?.characterId ?? '');
      const imgUrl = String(input?.imgUrl || '').trim();
      const carrierType = input?.carrierType === 'folio' || input?.carrierType === 'sns' ? input.carrierType : 'image';
      return {
        id: String(input?.id || `${charId || 'global'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        cardId: String(input?.cardId || ''),
        characterId: charId,
        carrierType,
        imgUrl,
        size: String(input?.size || '832x1216'),
        title: String(input?.title || '收藏画面').slice(0, 120),
        rawFrontendXml: String(input?.rawFrontendXml || ''),
        skinOverride: input?.skinOverride ? String(input.skinOverride) : null,
        timeOverride: input?.timeOverride ? String(input.timeOverride) : null,
        isBonusEgg: Boolean(input?.isBonusEgg),
        savedAt: Number(input?.savedAt) || Date.now(),
      };
    }

    function snapshotBlobImg(img, rawUrl) {
      const url = String(rawUrl || '').trim();
      if (!url || !/^blob:/i.test(url)) return url;
      try {
        if (!img || !img.naturalWidth || !img.naturalHeight || !topDoc?.createElement) return url;
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const cv = topDoc.createElement('canvas');
        cv.width = w; cv.height = h;
        const g = cv.getContext?.('2d');
        if (!g) return url;
        g.drawImage(img, 0, 0, w, h);
        const webp = cv.toDataURL('image/webp', 0.86);
        if (webp && webp.startsWith('data:image/')) return webp;
        const jpg = cv.toDataURL('image/jpeg', 0.88);
        return (jpg && jpg.startsWith('data:image/')) ? jpg : url;
      } catch {
        return url;
      }
    }

    async function saveCard(input) {
      const rec = normalizeRecord(input);
      if (!rec.imgUrl) return null;
      memFallback.set(rec.id, rec);
      const db = await openDb();
      if (!db) return rec;
      await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(rec);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        } catch { resolve(); }
      });
      return rec;
    }

    async function removeCard(id) {
      const key = String(id || '');
      if (!key) return;
      memFallback.delete(key);
      const db = await openDb();
      if (!db) return;
      await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        } catch { resolve(); }
      });
    }

    async function listCards({ characterId = '' } = {}) {
      const db = await openDb();
      let rows = [];
      if (db) {
        rows = await new Promise((resolve) => {
          try {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const req = tx.objectStore(STORE_NAME).getAll();
            req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
            req.onerror = () => resolve([...memFallback.values()]);
            tx.onabort = () => resolve([...memFallback.values()]);
          } catch { resolve([...memFallback.values()]); }
        });
      } else {
        rows = [...memFallback.values()];
      }
      const filterChar = String(characterId || '');
      if (filterChar) rows = rows.filter(r => r && String(r.characterId || '') === filterChar);
      return rows.sort((a, b) => (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0));
    }

    async function findByUrl(imgUrl, carrierType = '', cardId = '') {
      const url = String(imgUrl || '').trim();
      const cid = String(cardId || '').trim();
      if (!url && !cid) return null;
      const all = await listCards();
      return all.find(r => r && (!carrierType || r.carrierType === carrierType) &&
        ((url && r.imgUrl === url) || (cid && r.cardId === cid))) || null;
    }

    // 仅当用户主动拨开「同时读取智绘姬原生纯图相册」开关时按需调用，平时严格 0 扫描。
    function collectNativeChatu8AlbumItems(existingUrls = new Set()) {
      const out = [];
      const seen = new Set(existingUrls);
      try {
        const imgs = topDoc?.querySelectorAll?.('.st-chatu8-image-container > img') || [];
        for (const img of imgs) {
          const src = String(img.currentSrc || img.src || '').trim();
          if (!src || seen.has(src)) continue;
          seen.add(src);
          out.push({
            id: 'native_' + Chatu8SnsProtocol.fnv1aHex(src),
            characterId: String(stAdapter.getContext()?.characterId ?? ''),
            carrierType: 'image',
            isNative: true,
            imgUrl: src,
            size: (img.naturalWidth && img.naturalHeight) ? `${img.naturalWidth}x${img.naturalHeight}` : '832x1216',
            title: '原生相册纯图',
            rawFrontendXml: '',
            savedAt: 0,
          });
        }
      } catch {}
      return out;
    }

    function closeDb() {
      const p = dbPromise;
      dbPromise = null;
      if (p) p.then(db => { try { db?.close?.(); } catch {} }).catch(() => {});
    }

    return {
      DB_NAME,
      STORE_NAME,
      getReadNativeAlbum,
      setReadNativeAlbum,
      snapshotBlobImg,
      saveCard,
      removeCard,
      listCards,
      findByUrl,
      collectNativeChatu8AlbumItems,
      closeDb,
    };
  })();
