  // 纯双面图。不展开宏、不缓存正面 DOM 序号。版本由场景、角色和尺寸共同决定。
  const Chatu8DoubleImageRuntime = (() => {
    const css = __INJECTED_DOUBLE_IMAGE_CSS__;
    const hash = s => Chatu8SnsProtocol.fnv1aHex(s);
    const validSize = s => typeof s === 'string' && /^\d{3,4}x\d{3,4}$/.test(s) && s.split('x').every(n => n >= 128 && n <= 4096);
    const validPath = s => typeof s === 'string' && s.length < 512 && /^\/?(?:user\/)?images\/fanwork_double_back\/[\w.-]+\.(?:png|webp|jpe?g)(?:\?v=[\w-]+)?$/i.test(s);
    const fits = s => typeof s === 'string' && s.length && s.length <= 16384 && new Blob([s]).size <= 16384;
    function parseXml(xml, size) {
      if (typeof xml !== 'string') return null;
      const clean = xml.replace(/<!--[\s\S]*?-->/g, '');
      const tail = clean.replace(/^\s*<image\b[^>]*>/i,'').split(/<\/?image\b/i)[0].split(/<\/prompts>/i)[1];
      const body = tail?.match(/<double_back\b[^>]*>([\s\S]*?)<\/double_back>/i)?.[1];
      if (!fits(body) || !validSize(size) || /<\/?(?:prompts|scene_composition|character_\d+|size|regex|title_styled|double_back|sns_replies|folio_note|polaroid_back)\b/i.test(body)) return null;
      const field = (s, tag) => (s.match(new RegExp('<back_' + tag + '>([\\s\\S]*?)</back_' + tag + '>', 'i'))?.[1] || '').replace(/;/g, ',').replace(/\s+/g, ' ').trim();
      const scene = field(body, 'scene');
      if (!scene || (body.match(/<back_scene>/gi) || []).length !== 1) return null;
      const lines = ['Scene Composition: ' + scene + ';'], seen = new Set();
      for (const [, n, part] of body.matchAll(/<back_char_(\d+)>([\s\S]*?)<\/back_char_\1>/gi)) {
        const p = field(part, 'prompt'), c = field(part, 'centers'), u = field(part, 'uc');
        if ((part.match(/<back_prompt>/gi) || []).length !== 1 || (part.match(/<back_centers>/gi) || []).length !== 1) return null;
        if (!p || !/^[1-9]\d?$/.test(n) || seen.has(n) || !/^\{\s*(?:0(?:\.\d+)?|1(?:\.0+)?)\s*,\s*(?:0(?:\.\d+)?|1(?:\.0+)?)\s*\}$/.test(c)) return null;
        seen.add(n);
        lines.push('Character ' + n + ' Prompt: ' + p + ' | centers: ' + c + ';');
        if (u) lines.push('Character ' + n + ' UC: ' + u + ';');
      }
      if (!seen.size || seen.size * 2 !== (body.match(/<\/?back_char_/gi) || []).length) return null;
      return unpack([1, lines.join('\n'), size]);
    }
    // JSONL 元组会在扫楼时反复解码，不重复扫描几千字的提示词。
    const decoded = new WeakMap();
    function unpack(raw) {
      if (!Array.isArray(raw)) return null;
      const [v, p, size, path] = raw;
      if (v !== 1) return null;
      let hit = decoded.get(raw);
      if (!hit || hit.backRequestPrompt !== p || hit.size !== size) {
        if (!validSize(size) || !fits(p) || !/^Scene Composition: [^;]+;\s+Character \d+ Prompt: [^;]+ \| centers: \{[^;]+\};/.test(p)) return null;
        hit = {backRequestPrompt:p, size, backRevision:hash(size + '|' + p) + '-' + p.length};
        decoded.set(raw,hit);
      }
      return {...hit,imgPath:validPath(path) ? path : ''};
    }
    function pack(d) {
      const raw = [1, d.backRequestPrompt, d.size, validPath(d.imgPath) ? d.imgPath : ''];
      return unpack(raw) ? raw : null;
    }

    // 只验证宿主会展开的角色槽。预设未启用时仍可命中全库。
    const macroHint = /\$\s*\{|\}\s*\$|\{\s*"name"\s*:/;
    function preflight(p, ctx) {
      if (!macroHint.test(p)) return;
      const conf = findChatu8Config(ctx)?.conf || ctx?.extensionSettings?.['st-chatu8'] || {};
      const chars = conf.characterPresets || {}, outfits = conf.outfitPresets || {};
      const active = conf.characterEnablePresets?.[conf.characterEnablePresetId]?.characters || [];
      const common = conf.characterCommonPresets?.[conf.characterCommonPresetId]?.characters || [];
      const enabled = conf.outfitEnablePresets?.[conf.outfitEnablePresetId]?.outfits || [];
      const norm = x => x.toLowerCase().replace(/-/g,' ').replace(/[`´]/g,"'").replace(/\s+/g,' ').trim();
      const bad = () => { throw Error('历史宏格式错误，请检查角色与服装'); };
      for (const line of p.split(';')) {
        if (!macroHint.test(line)) continue;
        if (!/^\s*Character \d+ Prompt:/.test(line)) bad();
        const left = line.replace(/\$(\{[^$]*?\})\$/g, (_, json) => {
          let obj;
          try { obj = JSON.parse(json); } catch { bad(); }
          const role = 'angle' in obj;
          if (typeof obj.name !== 'string' || !norm(obj.name) || (role ? typeof obj.angle !== 'string' : !('upperBody' in obj || 'lowerBody' in obj))) bad();
          for (const k of ['upperBody','lowerBody']) {
            if (k in obj && (typeof obj[k] !== 'string' || !(role ? /^(?:sfw|nsfw|hidden)$/i : /^(?:visible|hidden)$/i).test(obj[k]))) bad();
          }
          const dict = role ? chars : outfits;
          const groups = role ? [active, common] : [[...enabled,...active.flatMap(k => chars[k?.characterPresetName || k]?.outfits || [])]];
          for (const ids of [...groups, Object.keys(dict)]) {
            const name = norm(obj.name);
            let best = 0, ties = 0;
            for (const id of new Set(ids.map(i => i?.characterPresetName || i))) {
              let score = 0;
              for (const n of [dict[id]?.nameCN,dict[id]?.nameEN]) {
                if (typeof n !== 'string') continue;
                for (const a of n.split('|').map(norm).filter(Boolean))
                  score = Math.max(score, a === name ? 1000+a.length : name.includes(a) ? 100+a.length : a.includes(name) ? 50+name.length : 0);
              }
              if (score > best) { best = score; ties = 1; }
              else if (score === best) ties++;
            }
            if (best && ties > 1) throw Error('预设重名，无法确定 ' + obj.name);
            if (best) return '';
          }
          throw Error('找不到' + (role ? '角色' : '服装') + '预设 ' + obj.name);
        });
        if (macroHint.test(left)) bad();
      }
    }

    // 共享库 v1。图片与轻量访问记录分表，一次读写事务内更新与淘汰。
    const images = 'back_images', meta = 'back_meta', limit = 28 * 1024 * 1024;
    const memory = new Map(), reads = new Map();
    let opening, last = 0;
    function openDb() {
      return opening ||= new Promise(resolve => {
        const fail = () => resolve(null);
        try {
          const r = topWin.indexedDB.open('ST_Fanwork_DoubleBack_DB', 1);
          r.onupgradeneeded = () => {
            const db = r.result;
            db.createObjectStore(images);
            db.createObjectStore('meta_cache');
            db.createObjectStore(meta, {keyPath:'key'}).createIndex('lastAccess', 'lastAccess');
          };
          r.onblocked = r.onerror = fail;
          r.onsuccess = () => {
            const db = r.result;
            db.onversionchange = () => { db.close(); opening = null; };
            resolve(db);
          };
        } catch { fail(); }
      });
    }
    async function transaction(names, fn, mode = 'readwrite') {
      const db = await openDb();
      if (!db) return;
      return new Promise(resolve => {
        try {
          const tx = db.transaction(names, mode);
          const get = fn(tx);
          tx.oncomplete = () => resolve(get ? get.result : true);
          tx.onabort = tx.onerror = () => resolve();
        } catch { resolve(); }
      });
    }
    function access(key, blob) {
      last = Math.max(Date.now(), last + 1);
      return {key, bytes:blob.size, lastAccess:last};
    }
    function prune(rows, drop) {
      let bytes = rows.reduce((s,r) => s + r.bytes, 0);
      while (rows.length > 120 || bytes > limit) {
        const r = rows.shift();
        bytes -= r.bytes;
        drop(r.key);
      }
    }
    async function putBackImage(key, blob) {
      if (!blob?.size || blob.size > limit) throw Error('背面图片过大或无效');
      memory.delete(key);
      const ok = await transaction([images,meta], tx => {
        const m = tx.objectStore(meta), store = tx.objectStore(images);
        store.put(blob, key);
        m.put(access(key,blob));
        const r = m.index('lastAccess').getAll();
        r.onsuccess = () => prune(r.result, k => { store.delete(k); m.delete(k); });
      });
      if (!ok) {
        memory.set(key,blob);
        prune(Array.from(memory, ([k,b]) => access(k,b)), k => memory.delete(k));
      }
    }
    function getBackImage(key) {
      const b = memory.get(key);
      if (b) { memory.delete(key); memory.set(key,b); return Promise.resolve(b); }
      if (!reads.has(key)) reads.set(key,transaction([images,meta], tx => {
        const r = tx.objectStore(images).get(key);
        r.onsuccess = () => { if (r.result) tx.objectStore(meta).put(access(key,r.result)); };
        return r;
      }).finally(() => reads.delete(key)));
      return reads.get(key);
    }

    function dataUrl(blob) {
      return new Promise((resolve,reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
    }
    async function upload(src, key, ctx, signal) {
      const fetcher = typeof topWin?.fetch === 'function' ? topWin.fetch.bind(topWin) : fetch;
      const url = src.startsWith('blob:') ? await dataUrl(await (await fetcher(src,{signal})).blob()) : src;
      const [,type,image] = url.match(/^data:([^;,]*);base64,(.+)$/i);
      const rawFmt = type.match(/^image\/(png|webp|jpe?g)$/i)?.[1].toLowerCase() || 'png';
      const format = rawFmt === 'jpg' ? 'jpeg' : rawFmt;
      const rawHeaders = ctx.getRequestHeaders?.() || topWin.getRequestHeaders?.() || {};
      const headers = Object.keys(rawHeaders).some(k => k.toLowerCase() === 'content-type')
        ? rawHeaders : {'Content-Type':'application/json',...rawHeaders};
      const res = await fetcher('/api/images/upload', {method:'POST', headers, signal,
        body:JSON.stringify({image,format,ch_name:'fanwork_double_back',filename:'db_' + hash(key)})});
      const path = res.ok && (await res.json()).path;
      if (!validPath(path)) throw Error('图床不可用');
      return path.split('?')[0] + '?v=' + Date.now().toString(36);
    }
    async function compress(src) {
      const img = topDoc.createElement('img');
      img.src = src;
      await img.decode();
      const cv = topDoc.createElement('canvas'), w = img.naturalWidth, h = img.naturalHeight;
      const scale = Math.min(1,1600/Math.max(w,h));
      cv.width = Math.round(w*scale);
      cv.height = Math.round(h*scale);
      cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
      for (const type of ['image/webp','image/jpeg']) {
        const b = await new Promise(resolve => cv.toBlob(resolve,type,.92)).catch(() => null);
        if (b?.type === type && b.size) return b;
      }
      throw Error('背面图片压缩失败');
    }

    // 队首独占宿主，收到结果先断开订阅，落盘完成后再放行下一张。
    const queue = [];
    let serial = 0;
    function finish(job, error) {
      const i = queue.indexOf(job);
      if (i < 0) return;
      queue.splice(i,1);
      clearTimeout(job.timer);
      job.abort.abort();
      try { job.sub?.stop(); } catch {}
      job.status('',error?.message || error);
      if (!i) queueMicrotask(pump);
    }
    function cancelAll() {
      for (const j of queue.slice()) finish(j);
    }
    function pump() {
      const j = queue[0];
      if (!j || j.started) return;
      if (!j.live()) return finish(j);
      if (moyutaiRuntime.sandboxBorrowed) {
        clearTimeout(j.timer);
        j.timer = setTimeout(pump,500);
        return;
      }
      j.started = true;
      const ctx = stAdapter.getContext(), es = ctx?.eventSource;
      const id = 'fg_db_' + Date.now() + '_' + ++serial;
      const fail = e => finish(j,e || '背面生图失败');
      const {backRequestPrompt:prompt,size} = j.d;
      const current = () => queue[0] === j && j.live();
      try {
        preflight(prompt, ctx);
        j.status('绘制中…');
        j.sub = stAdapter.eventOn('generate-image-response', async r => {
          if (r?.id !== id || j.received) return;
          j.received = true;
          try {
            j.sub.stop();
            if (!current()) return finish(j);
            const src = r.imageData;
            if (!r.success || !/^(data:image\/|blob:)/i.test(src)) return fail(r.error);
            let path = '', blob;
            try { path = await upload(src,j.key,ctx,j.abort.signal); }
            catch {
              if (!current()) return finish(j);
              blob = await compress(src);
              if (current()) await putBackImage(j.key,blob);
            }
            if (current()) {
              j.d.imgPath = path;
              Chatu8SnsStore.writeMessageCard(ctx,j.floor,j.card);
              j.display(path || blob);
              Chatu8BoundVault.syncDoubleBack?.(j.key,path,blob);
            }
            finish(j);
          } catch (e) { fail(e); }
        }, es);
        if (!j.sub || !es?.emit) return fail('智绘姬未连接');
        j.timer = setTimeout(() => fail('等待超过 180 秒，请重试'),180000);
        const [width,height] = size.split('x').map(Number);
        const payload = {id,prompt,width,height};
        Object.defineProperty(payload,'__fgBackImageReq',{value:true});
        Promise.resolve(es.emit('generate-image-request',payload)).catch(e => { if (!j.received) fail(e); });
      } catch (e) { fail(e); }
    }

    function mount(back,card,api,ctx,floor) {
      const doc = back.ownerDocument || topDoc, d = card.doubleBack;
      if (!doc.getElementById('fg_db_css')) {
        const style = doc.createElement('style');
        style.id = 'fg_db_css';
        style.textContent = css;
        doc.head.appendChild(style);
      }
      const S = Chatu8SnsStore, msg = ctx?.chat?.[floor], chat = S.getCurrentChatKey(ctx);
      const uid = S.boxOf(msg)?.uid, swipe = S.getSwipeId(msg), epoch = chatSessionEpoch;
      const key = JSON.stringify([chat,uid,swipe,card.id,d.backRevision]);
      d.key = key;
      const el = (tag,cls,title = '') => {
        const n = doc.createElement(tag);
        if (cls) n.classList.add(cls);
        n.textContent = title;
        if (tag === 'button') n.type = tag;
        return n;
      };
      back.setAttribute('data-back-kind','double');
      const art = el('img','fg-pb-back-art'), bar = el('div','fg-db-bar'), info = el('div','fg-db-info');
      const ret = el('button','','↩ 翻回正面'), gen = el('button','fg-db-gen-btn'), star = el('button','','☆ 收藏');
      const badge = el('button','fg-db-tag','🔄 双面 · ☆ 收藏');
      const syncSaved = saved => { if (saved) { badge.textContent = '🔄 双面 · ⭐ 已藏'; star.textContent = '⭐ 已藏'; } };
      api.img.parentNode.appendChild(badge);
      badge.addEventListener('click',e => { stop(e); Chatu8BoundVault.collectDouble(card,api.img,badge).then(syncSaved); });
      const album = el('button','','相册');
      album.addEventListener('click',() => Chatu8FolioRuntime.openBoundAlbumModal());
      art.hidden = true;
      art.alt = '背面插画';
      bar.append(ret,star,album,gen);
      back.append(art,info,bar);
      let dead, revealed, url, objectUrl, version = 0, job;
      function live() {
        const now = stAdapter.getContext(), m = now?.chat?.[floor];
        return !dead && back.isConnected && !isDestroyed && epoch === chatSessionEpoch && S.getCurrentChatKey(now) === chat && m === msg &&
          S.getSwipeId(m) === swipe && S.boxOf(m)?.uid === uid && S.boxOf(m)?.cards?.some(c =>
            c.id === card.id && c.db?.[1] === d.backRequestPrompt && c.db[2] === d.size);
      }
      function status(busy, error) {
        gen.disabled = !!busy;
        gen.textContent = busy || (url ? '重画背面' : '生成背面画面');
        info.textContent = error || busy || (url ? '' : '双面盲盒 · 点击生成才消耗额度');
        info.hidden = !info.textContent;
      }
      function clear() {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        url = objectUrl = '';
        art.hidden = true;
      }
      async function lookup() {
        const id = ++version;
        status('读取中…');
        const blob = await getBackImage(key);
        if (id === version && live()) display(blob);
      }
      function display(src) {
        const id = ++version;
        clear();
        if (src) {
          const disk = typeof src === 'string';
          url = disk ? src : (objectUrl = URL.createObjectURL(src));
          art.onerror = () => {
            if (dead || id !== version) return;
            clear();
            if (disk) { d.imgPath = ''; lookup(); }
            else status('','图片加载失败，请重试');
          };
          art.hidden = false;
          art.src = url;
        }
        status();
      }
      function reveal() {
        if (revealed || dead) return;
        revealed = true;
        if (d.imgPath) display(d.imgPath);
        else return lookup();
      }
      const stop = e => e.stopPropagation();
      for (const ev of ['pointerdown','touchstart','mousedown','click']) back.addEventListener(ev,stop);
      for (const ev of ['dblclick','contextmenu','dragstart']) back.addEventListener(ev,e => { stop(e); e.preventDefault(); });
      ret.addEventListener('click',api.returnFront);
      art.addEventListener('click',() => { if (url) moyutaiOpenLightbox(art.src,'背面插画'); });
      star.addEventListener('click',() => Chatu8BoundVault.collectDouble(card,api.img,star).then(syncSaved));
      gen.addEventListener('click',() => {
        if (gen.disabled || queue.some(j => j.key === key)) return;
        if (!live()) return status('','楼层已变化，请重新打开');
        version++;
        job = {key,card,d,floor,live,status,display,abort:new AbortController()};
        queue.push(job);
        status('排队中…');
        pump();
      });
      return { reveal, key, live, destroy() {
        dead = true;
        art.onerror = null;
        if (job) finish(job);
        clear();
      }};
    }
    // 只在请求原楼、原分支清退上一版背面。单张正面重画没有 LLM 回包，沿用原绑定。
    function accept(req,payload,blocks,query,unmount) {
      const floor = req?.targetFloorId;
      if (!Number.isInteger(floor) || floor < 0) return true;
      const S = Chatu8SnsStore, msg = stAdapter.getContext()?.chat?.[floor], box = S.boxOf(msg);
      if (req.invalid || req.backSwipe !== S.getSwipeId(msg) || (payload.floorId != null && +payload.floorId !== floor)) return false;
      if (!Array.isArray(box?.cards) || !box.cards.some(c => c.db)) return true;
      const kept = box.cards.filter(c => !c.db || blocks.some(b => !b.ambiguous && b.looseDigest === c.ld &&
        b.doubleBack?.backRequestPrompt === c.db[1] && b.doubleBack?.size === c.db[2]));
      if (kept.length !== box.cards.length) {
        box.cards = kept;
        const sw = msg.swipe_info?.[S.getSwipeId(msg)]?.extra;
        if (sw) sw.fg_sns_replies = box;
        S.scheduleChatSave(req.chatKey);
        const root = topDoc.querySelector('.mes[mesid="' + floor + '"]');
        for (const c of query(root,'.fg-polaroid-back-bound')) {
          const d = Chatu8PolaroidBackRuntime.getStage(c)?.double;
          if (d && !d.live()) unmount(c);
        }
      }
      return true;
    }
    function releaseDetached(el) {
      if (el.isConnected) return;
      const sel = '.fg-polaroid-back-bound';
      for (const c of el.matches?.(sel) ? [el] : (el.querySelectorAll?.(sel) || [])) {
        const api = Chatu8PolaroidBackRuntime.getStage(c);
        if (api?.double) api.destroy();
      }
    }
    function report(blocks) {
      const node = topDoc.getElementById?.('fg_db_actual');
      if (node) {
        const n = blocks.filter(b => b.doubleBack && !b.ambiguous).length;
        node.textContent = n ? '上轮实际写入 ' + blocks.length + ' 张正面、' + n + ' 张背面提示词' : '';
      }
    }
    return {accept,releaseDetached,report,parseXml,pack,unpack,preflight,transaction,putBackImage,getBackImage,upload,compress,dataUrl,mount,cancelAll,
      close() { cancelAll(); opening?.then(db => db?.close()); opening = null; }
    };
  })();
