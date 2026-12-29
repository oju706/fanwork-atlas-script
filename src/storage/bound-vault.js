  // ==================== 极简图文绑定相册存储 (storage/bound-vault.js) ====================
  // 数据库：st_chatu8_bound_vault_v1 / 表：saved_cards（原图路径优先，降级背图独立快照）
  const Chatu8BoundVault = (() => {
    const DB_NAME = 'st_chatu8_bound_vault_v1';
    const DB_VERSION = 2;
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
            const store = req.transaction.objectStore(STORE_NAME);
            if (!store.indexNames?.contains?.('cardId')) store.createIndex('cardId','cardId');
          };
          req.onsuccess = () => {
            const db = req.result;
            db.onversionchange = () => { db.close(); dbPromise = null; };
            resolve(db);
          };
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
        imgUrl, backImgUrl: String(input?.backImgUrl || '').trim(),
        isDoubleBack: Boolean(input?.isDoubleBack || input?.backImgUrl),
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
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const cv = topDoc.createElement('canvas');
        cv.width = w; cv.height = h;
        const g = cv.getContext?.('2d');
        if (!g) return url;
        g.drawImage(img, 0, 0, w, h);
        const webp = cv.toDataURL('image/webp', 0.92);
        if (webp && webp.startsWith('data:image/')) return webp;
        const jpg = cv.toDataURL('image/jpeg', 0.92);
        return (jpg && jpg.startsWith('data:image/')) ? jpg : url;
      } catch {
        return url;
      }
    }

    async function collectDouble(card,img,btn) {
      if (btn.disabled) return null;
      btn.disabled = true;
      try {
        const d = card.doubleBack, D = Chatu8DoubleImageRuntime;
        const imgUrl = snapshotBlobImg(img,img.currentSrc || img.src);
        const blob = !d.imgPath && await D.getBackImage(d.key);
        const saved = await saveCard({
          id:'db_' + Chatu8SnsProtocol.fnv1aHex(d.key), cardId:card.id, imgUrl,
          characterId:stAdapter.getContext()?.characterId, size:card.size, isBonusEgg:card.isBonusEgg,
          carrierType:card.sns ? 'sns' : 'image', title:'双面插画', isDoubleBack:true,
          rawFrontendXml:card.sns ? Chatu8SnsProtocol.serializeSnsRepliesToXml(card.sns) : '',
          backImgUrl:d.imgPath || (blob ? await D.dataUrl(blob) : '')
        });
        if (!saved) throw Error('原画尚未加载');
        btn.textContent = btn.classList?.contains?.('fg-db-tag') ? '🔄 双面 · ⭐ 已藏' : '⭐ 已藏';
        showToast('已收藏到图文相册');
        return saved;
      } catch (e) { showToast('收藏失败 ' + e.message,true); return null; }
      finally { btn.disabled = false; }
    }
    async function hasDouble(key) {
      if (!key) return false;
      const recId = 'db_' + Chatu8SnsProtocol.fnv1aHex(key);
      if (memFallback.has(recId)) return true;
      const db = await openDb();
      if (!db) return false;
      return new Promise(done => {
        try {
          const r = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(recId);
          r.onsuccess = () => done(Boolean(r.result));
          r.onerror = () => done(false);
        } catch { done(false); }
      });
    }
    async function toggleCollectDouble(card, img, btn, currentlySaved = false) {
      if (btn.disabled) return null;
      if (!currentlySaved) return collectDouble(card, img, btn);
      btn.disabled = true;
      try {
        const recId = 'db_' + Chatu8SnsProtocol.fnv1aHex(card.doubleBack.key);
        await removeCard(recId);
        btn.textContent = btn.classList?.contains?.('fg-db-tag') ? '🔄 双面 · ☆ 收藏' : '☆ 收藏';
        showToast('已从图文相册移除');
        return false;
      } catch (e) { showToast('移除失败 ' + e.message, true); return null; }
      finally { btn.disabled = false; }
    }
    async function syncDoubleBack(key,imgPath,blob) {
      if (!key || (!imgPath && !blob)) return;
      const id = 'db_' + Chatu8SnsProtocol.fnv1aHex(key);
      let rec = memFallback.get(id);
      if (!rec) {
        const db = await openDb();
        if (db) rec = await new Promise(done => {
          try {
            const r = db.transaction(STORE_NAME,'readonly').objectStore(STORE_NAME).get(id);
            r.onsuccess = () => done(r.result || null);
            r.onerror = () => done(null);
          } catch { done(null); }
        });
      }
      if (!rec) return;
      const nextUrl = imgPath || (blob ? await Chatu8DoubleImageRuntime.dataUrl(blob) : '');
      if (nextUrl && rec.backImgUrl !== nextUrl) await saveCard({ ...rec, backImgUrl: nextUrl });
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
      const db = await openDb();
      const all = [...memFallback.values()];
      if (db) for (const [index,key] of [['cardId',cid],['imgUrl',url]]) {
        if (key) await new Promise(done => {
          try {
            const r = db.transaction(STORE_NAME).objectStore(STORE_NAME).index(index).getAll(key);
            r.onsuccess = () => { all.push(...r.result); done(); };
            r.onerror = () => done();
          } catch { done(); }
        });
      }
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
      snapshotBlobImg, collectDouble, toggleCollectDouble, hasDouble, syncDoubleBack,
      saveCard,
      removeCard,
      listCards,
      findByUrl,
      collectNativeChatu8AlbumItems,
      closeDb,
    };
  })();
