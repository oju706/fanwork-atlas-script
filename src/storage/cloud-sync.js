  // ==================== 云端 sharded-v1 差分下载、校验与缓存自愈 (storage/cloud-sync.js) ====================
  async function syncPostsStatsFromManifest(mObj, baseManifestUrl, onStatus) {
    try {
      const ps = mObj && mObj.postsStats;
      if (!ps || !ps.file || !ps.sha256) return false;
      const psSha = normSha256(ps.sha256);
      if (postsStatsMeta.sha256 === psSha && recordPosts.length === Number(ps.count || 0) && recordPosts.length > 0) {
        return false;
      }
      if (onStatus) onStatus(`正在同步 Danbooru 精准热度快照（${ps.updatedAt || '最新'}）...`);
      const psUrl = resolveRelativeUrl(baseManifestUrl.split('?')[0], String(ps.file));
      const preferFreshPs = /^https?:\/\/raw\.githubusercontent\.com\//i.test(String(baseManifestUrl || ''));
      const { bytes } = await fetchShardBytesVerified(psUrl, psSha, Number(ps.bytes) || 0, undefined, preferFreshPs);
      const dec = await decodeJsonBytes(bytes);
      if (dec && Array.isArray(dec.posts)) {
        recordPosts = Uint32Array.from(dec.posts);
        postsStatsMeta = {
          updatedAt: String(dec.updatedAt || ps.updatedAt || ''),
          sha256: psSha,
          updateCadenceDays: Number(dec.updateCadenceDays || ps.updateCadenceDays) || 14,
          matchedCount: Number(dec.matchedCount || ps.matchedCount) || 0,
        };
        await savePostsStatsToDB({ ...postsStatsMeta, posts: dec.posts });
        return true;
      }
    } catch (e) {
      console.warn('[FanworkAtlas] postsStats sync skipped:', e);
    }
    return false;
  }
  // -------------------- 云端一键下载与检查更新（适配 DC 仅发 60KB 脚本） --------------------
  function buildCloudCandidateUrls(url, preferFresh = false) {
    const clean = String(url || '').trim().split('?')[0];
    if (!clean) return [];
    const list = [];
    const mRaw = clean.match(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/(?:refs\/heads\/)?([^/]+)\/(.+)$/i);
    if (mRaw) {
      const [, owner, repo, branch, filePath] = mRaw;
      const cdn1 = `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`;
      const cdn2 = `https://fastly.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`;
      if (preferFresh) list.push(clean, cdn1, cdn2);
      else list.push(cdn1, cdn2, clean);
      return Array.from(new Set(list));
    }
    const mCdn = clean.match(/^https?:\/\/(?:cdn|fastly)\.jsdelivr\.net\/gh\/([^/]+)\/([^/@]+)@([^/]+)\/(.+)$/i);
    if (mCdn) {
      const [, owner, repo, branch, filePath] = mCdn;
      const raw = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
      const cdn1 = `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`;
      const cdn2 = `https://fastly.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`;
      if (preferFresh) list.push(raw, cdn1, cdn2);
      else list.push(cdn1, cdn2, raw);
      return Array.from(new Set(list));
    }
    const mBlob = clean.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i);
    if (mBlob) {
      const [, owner, repo, branch, filePath] = mBlob;
      const raw = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
      const cdn1 = `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`;
      const cdn2 = `https://fastly.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`;
      if (preferFresh) list.push(raw, cdn1, cdn2);
      else list.push(cdn1, cdn2, raw);
      return Array.from(new Set(list));
    }
    list.push(clean);
    return list;
  }

  function resolveRelativeUrl(baseUrl, relOrAbs) {
    try {
      return new URL(String(relOrAbs || '').trim(), String(baseUrl || '').split('?')[0]).href;
    } catch {
      if (/^https?:\/\//i.test(relOrAbs)) return relOrAbs;
      return String(baseUrl || '').split('?')[0].replace(/[^/]+$/, '') + String(relOrAbs || '').replace(/^\.?\//, '');
    }
  }

  async function fetchWithTimeout(url, opts = {}, timeoutMs = 10000) {
    if (typeof AbortController === 'undefined' || !timeoutMs) return fetch(url, opts);
    const ctrl = new AbortController();
    const timer = setTimeout(() => { try { ctrl.abort(); } catch {} }, timeoutMs);
    try {
      return await fetch(url, { ...opts, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchWithFallback(url, onProgress, directOnly = false) {
    const candidates = directOnly ? [String(url || '').trim()].filter(Boolean) : buildCloudCandidateUrls(url);
    let lastErr = null;
    for (let i = 0; i < candidates.length; i++) {
      const target = candidates[i];
      try {
        const res = await fetchWithTimeout(target, { cache: 'no-store' }, 30000);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const total = Number(res.headers.get('content-length')) || 0;
        if (res.body && typeof res.body.getReader === 'function' && onProgress) {
          const reader = res.body.getReader();
          const chunks = [];
          let loaded = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            loaded += value.byteLength;
            onProgress(loaded, total);
          }
          const merged = new Uint8Array(loaded);
          let off = 0;
          for (const ch of chunks) { merged.set(ch, off); off += ch.byteLength; }
          return { bytes: merged, usedUrl: target };
        }
        const buf = await res.arrayBuffer();
        return { bytes: new Uint8Array(buf), usedUrl: target };
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('所有下载线路均失败，请检查网络或云端链接');
  }

  async function fetchAndDecodeJsonCandidates(url, onProgress, onStatus, directOnly = false, preferFresh = false) {
    const candidates = directOnly ? [String(url || '').trim()].filter(Boolean) : buildCloudCandidateUrls(url, preferFresh);
    let lastErr = null;
    for (let i = 0; i < candidates.length; i++) {
      try {
        const cand = candidates[i];
        const isRaw = /^https?:\/\/raw\.githubusercontent\.com\//i.test(cand);
        const target = (preferFresh && isRaw) ? `${cand}${cand.includes('?') ? '&' : '?'}_t=${Date.now()}` : cand;
        const res = await fetchWithFallback(target, onProgress, true);
        const decoded = await decodeJsonBytes(res.bytes, onStatus);
        return { decoded, usedUrl: res.usedUrl };
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('所有下载线路均返回无效数据');
  }

  function parseAtlasVersionTuple(verStr) {
    const s = String(verStr || '').trim();
    if (!s) return null;
    const mSem = s.match(/v(\d+)\.(\d+)\.(\d+)/i);
    const mDate = s.match(/(\d{4})[.\-/](\d{2})[.\-/](\d{2})/);
    if (!mSem && !mDate) return null;
    return {
      sem: mSem ? [Number(mSem[1]), Number(mSem[2]), Number(mSem[3])] : null,
      date: mDate ? `${mDate[1]}-${mDate[2]}-${mDate[3]}` : '',
    };
  }

  function compareAtlasVersion(remoteVer, localVer) {
    const r = String(remoteVer || '').trim();
    const l = String(localVer || '').trim();
    if (!r) return 0;
    if (!l) return 1;
    if (r === l) return 0;
    const pr = parseAtlasVersionTuple(r);
    const pl = parseAtlasVersionTuple(l);
    if (pr && pl) {
      if (pr.sem && pl.sem) {
        for (let i = 0; i < 3; i++) {
          if (pr.sem[i] !== pl.sem[i]) return pr.sem[i] > pl.sem[i] ? 1 : -1;
        }
      }
      if (pr.date && pl.date && pr.date !== pl.date) {
        return pr.date > pl.date ? 1 : -1;
      }
      return 0;
    }
    return 1;
  }

  async function fetchFreshCloudManifest(url) {
    const result = await fetchAndDecodeJsonCandidates(url, undefined, undefined, false, true);
    GuidePackLoader.refreshSilently();
    return result;
  }

  async function decodeJsonBytes(bytes, onStatus) {
    let jsonText = '';
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') {
        throw new Error('当前浏览器不支持自动解压 .gz，请改用未压缩 .json 链接或升级浏览器');
      }
      if (onStatus) onStatus('正在解压 Gzip 数据包...');
      const ds = new DecompressionStream('gzip');
      const stream = new Blob([bytes]).stream().pipeThrough(ds);
      jsonText = await new Response(stream).text();
    } else {
      jsonText = new TextDecoder('utf-8').decode(bytes);
    }
    return JSON.parse(jsonText);
  }


  const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  function sha256HexFallback(bytes) {
    const srcBytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const len = srcBytes.length;
    const bitLenHi = Math.floor((len * 8) / 0x100000000);
    const bitLenLo = (len * 8) >>> 0;
    const paddedLen = ((len + 9 + 63) >> 6) << 6;
    const buf = new Uint8Array(paddedLen);
    buf.set(srcBytes, 0);
    buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(paddedLen - 8, bitLenHi, false);
    dv.setUint32(paddedLen - 4, bitLenLo, false);
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);
    for (let off = 0; off < paddedLen; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('');
  }

  async function sha256HexBytes(bytes) {
    try {
      const c = (topWin && topWin.crypto && topWin.crypto.subtle) || (window && window.crypto && window.crypto.subtle);
      if (c && typeof c.digest === 'function') {
        const digest = await c.digest('SHA-256', bytes);
        const arr = new Uint8Array(digest);
        let hex = '';
        for (let i = 0; i < arr.length; i++) hex += arr[i].toString(16).padStart(2, '0');
        if (hex.length === 64) return hex;
      }
    } catch {}
    try {
      return sha256HexFallback(bytes);
    } catch {
      return '';
    }
  }

  function normSha256(v) {
    const s = String(v || '').trim().toLowerCase();
    return /^[0-9a-f]{64}$/.test(s) ? s : '';
  }

  async function fetchShardBytesVerified(url, expectedSha, expectedBytes, onProgress, preferFresh = false) {
    const candidates = buildCloudCandidateUrls(url, preferFresh);
    const cleanSha = normSha256(expectedSha);
    const expBytes = Number(expectedBytes) || 0;
    let lastErr = null;
    for (let i = 0; i < candidates.length; i++) {
      try {
        const isRaw = /^https?:\/\/raw\.githubusercontent\.com\//i.test(candidates[i]);
        const targetUrl = (isRaw && (preferFresh || i > 0))
          ? `${candidates[i]}${candidates[i].includes('?') ? '&' : '?'}_t=${Date.now()}`
          : candidates[i];
        const res = await fetchWithFallback(targetUrl, onProgress, true);
        if (expBytes > 0 && res.bytes.byteLength !== expBytes) {
          throw new Error(`分片字节长度不一致 (${res.bytes.byteLength} != ${expBytes})`);
        }
        if (cleanSha) {
          const actualSha = await sha256HexBytes(res.bytes);
          if (!actualSha) {
            throw new Error('当前环境无法计算 SHA-256，已拒绝未校验分片');
          }
          if (actualSha !== cleanSha) {
            throw new Error(`分片校验和不一致 (${actualSha.slice(0, 8)} != ${cleanSha.slice(0, 8)})`);
          }
        }
        return res;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('分片下载或校验失败');
  }

  function validateShardedManifest(mObj) {
    if (!mObj || mObj.format !== 'sharded-v1') throw new Error('无效的分片清单格式');
    if (!mObj.meta || !mObj.meta.file || !normSha256(mObj.meta.sha256)) {
      throw new Error('分片清单缺少合法的 meta.file 或 meta.sha256');
    }
    const charShards = Array.isArray(mObj.charShards) ? mObj.charShards : [];
    const outfitShards = Array.isArray(mObj.outfitShards) ? mObj.outfitShards : [];
    const declaredCount = Number(mObj.count || 0);
    const declaredOutfits = Number(mObj.outfitsCount || 0);
    if (charShards.length === 0 || declaredCount <= 0) {
      throw new Error('分片清单角色分片为空或总数为 0（已拒绝空库覆盖）');
    }
    const seenIds = new Set();
    let expStart = 0;
    const normChars = [];
    for (let i = 0; i < charShards.length; i++) {
      const s = charShards[i];
      const sha = normSha256(s && s.sha256);
      if (!s || !s.id || !s.file || !sha) throw new Error(`角色分片 #${i} 缺少 id/file/sha256`);
      if (seenIds.has(s.id)) throw new Error(`角色分片 id 重复：${s.id}`);
      seenIds.add(s.id);
      const st = Number(s.start);
      const cnt = Number(s.count);
      if (!Number.isInteger(st) || st !== expStart || st % CHUNK_SIZE !== 0 || !Number.isInteger(cnt) || cnt <= 0) {
        throw new Error(`角色分片 ${s.id} 偏移或数量不合法 (start=${s.start}, count=${s.count}, expectedStart=${expStart})`);
      }
      expStart += cnt;
      normChars.push({ id: String(s.id), file: String(s.file), start: st, count: cnt, sha256: sha, gen: sha.slice(0, 12), bytes: Number(s.bytes) || 0 });
    }
    if (expStart !== declaredCount) {
      throw new Error(`角色分片累加总数(${expStart})与清单声明(${declaredCount})不一致`);
    }
    const seenOIds = new Set();
    let expOStart = 0;
    const normOutfits = [];
    for (let i = 0; i < outfitShards.length; i++) {
      const s = outfitShards[i];
      const sha = normSha256(s && s.sha256);
      if (!s || !s.id || !s.file || !sha) throw new Error(`服装分片 #${i} 缺少 id/file/sha256`);
      if (seenOIds.has(s.id)) throw new Error(`服装分片 id 重复：${s.id}`);
      seenOIds.add(s.id);
      const st = Number(s.start);
      const cnt = Number(s.count);
      if (!Number.isInteger(st) || st !== expOStart || st % CHUNK_SIZE !== 0 || !Number.isInteger(cnt) || cnt <= 0) {
        throw new Error(`服装分片 ${s.id} 偏移或数量不合法 (start=${s.start}, count=${s.count}, expectedStart=${expOStart})`);
      }
      expOStart += cnt;
      normOutfits.push({ id: String(s.id), file: String(s.file), start: st, count: cnt, sha256: sha, gen: sha.slice(0, 12), bytes: Number(s.bytes) || 0 });
    }
    if (declaredOutfits > 0 && expOStart !== declaredOutfits) {
      throw new Error(`服装分片累加总数(${expOStart})与清单声明(${declaredOutfits})不一致`);
    }
    return {
      verText: String(mObj.version || mObj.updatedAt || '最新版'),
      metaSha: normSha256(mObj.meta.sha256),
      metaFile: String(mObj.meta.file),
      metaBytes: Number(mObj.meta.bytes) || 0,
      charShards: normChars,
      outfitShards: normOutfits,
      declaredCount,
      declaredOutfits: expOStart,
    };
  }

  async function downloadShardedCloudPack(mObj, baseManifestUrl, onStatus) {
    const spec = validateShardedManifest(mObj);
    const { verText, metaSha, metaFile, metaBytes, charShards, outfitShards, declaredCount, declaredOutfits } = spec;
    const localMeta = await readShardedMetaFromDB(DB_META_KEY);
    const localCharMap = new Map();
    const localOutfitMap = new Map();
    if (localMeta && Array.isArray(localMeta.charShards)) {
      for (const s of localMeta.charShards) localCharMap.set(s.id, s);
    }
    if (localMeta && Array.isArray(localMeta.outfitShards)) {
      for (const s of localMeta.outfitShards) localOutfitMap.set(s.id, s);
    }
    const hasLocalScopeAliasesField = Boolean(
      localMeta && Object.prototype.hasOwnProperty.call(localMeta, 'scopeAliases') &&
      localMeta.scopeAliases && typeof localMeta.scopeAliases === 'object' && !Array.isArray(localMeta.scopeAliases)
    );
    const sameMeta = Boolean(localMeta && normSha256(localMeta.metaSha256) === metaSha && hasLocalScopeAliasesField);
    const sameChars = Boolean(
      localMeta && localCharMap.size === charShards.length &&
      charShards.every((s) => {
        const ls = localCharMap.get(s.id);
        return ls && normSha256(ls.sha256) === s.sha256 && ls.start === s.start && ls.count === s.count;
      })
    );
    const sameOutfits = Boolean(
      localMeta && localOutfitMap.size === outfitShards.length &&
      outfitShards.every((s) => {
        const ls = localOutfitMap.get(s.id);
        return ls && normSha256(ls.sha256) === s.sha256 && ls.start === s.start && ls.count === s.count;
      })
    );
    const localAudit = (isShardedStoreMode && localMeta && localMeta.sharded)
      ? await auditLocalShardedKeysInDB(localMeta)
      : { allIntact: false, missingCharIds: new Set(), missingOutfitIds: new Set() };

    if (
      isShardedStoreMode && sameMeta && sameChars && sameOutfits &&
      localAudit.allIntact &&
      String(localMeta.version || '') === verText &&
      baseRecordCount === declaredCount &&
      outfits.length === declaredOutfits
    ) {
      const postsUpdated = await syncPostsStatsFromManifest(mObj, baseManifestUrl, onStatus);
      const msg = postsUpdated
        ? `🔥 已同步最新 Danbooru 热度快照（${postsStatsMeta.updatedAt || '最新'}，仅下载约 90 KB，0 角色分片变动）`
        : `☁️ 已是最新云端分片版本 ${verText}（0 分片需下载，秒级跳过）`;
      onStatus(msg);
      showToast(`🟢 ${msg}`);
      return { ...mObj, __diffStats: { downloaded: 0, skipped: charShards.length + outfitShards.length + 1 } };
    }

    if (isDestroyed) throw new Error('实例已销毁，已中止云端更新');
    const isSameVersionRepair = Boolean(
      isShardedStoreMode && localMeta && localMeta.sharded &&
      sameMeta && sameChars && sameOutfits &&
      String(localMeta.version || '') === verText &&
      !localAudit.allIntact
    );
    const canCoWBackup = Boolean(!isSameVersionRepair && isShardedStoreMode && localMeta && localMeta.sharded);
    let legacyBackupSnap = null;
    let legacySnapFailed = false;
    if (!isSameVersionRepair && !canCoWBackup && baseRecordCount > 0) {
      onStatus('正在备份原全量词库回滚快照...');
      try { legacyBackupSnap = await getFullPackSnapshotAsync(); } catch { legacyBackupSnap = null; legacySnapFailed = true; }
    }
    const stagedPackKeys = [];
    const stagedChunkKeys = [];
    let downloadedCnt = 0;
    let skippedCnt = 0;

    try {
      let metaData = null;
      if (sameMeta && localMeta) {
        metaData = {
          volumes: localMeta.volumes || [],
          workMeta: localMeta.workMeta || {},
          workTaxonomy: localMeta.workTaxonomy || {},
          variantNotes: localMeta.variantNotes || {},
          scopeAliases: normalizeScopeAliasesMap(localMeta.scopeAliases),
          scopeAliasesMeta: normalizeScopeAliasesMeta(localMeta.scopeAliasesMeta),
          outfitTaxonomy: localMeta.outfitTaxonomy || null,
        };
        skippedCnt++;
      } else {
        onStatus(`正在下载元数据分片 (${verText})...`);
        const metaUrl = resolveRelativeUrl(baseManifestUrl.split('?')[0], metaFile);
        const preferFreshShards = /^https?:\/\/raw\.githubusercontent\.com\//i.test(String(baseManifestUrl || ''));
        const { bytes: metaBytesBuf } = await fetchShardBytesVerified(metaUrl, metaSha, metaBytes, undefined, preferFreshShards);
        metaData = await decodeJsonBytes(metaBytesBuf);
        downloadedCnt++;
      }

      const totalSteps = charShards.length + outfitShards.length;
      let stepIdx = 0;
      for (let i = 0; i < charShards.length; i++) {
        if (isDestroyed) throw new Error('实例已销毁，已中止云端更新');
        stepIdx++;
        const s = charShards[i];
        const ls = localCharMap.get(s.id);
        if (isShardedStoreMode && ls && normSha256(ls.sha256) === s.sha256 && ls.start === s.start && ls.count === s.count && !localAudit.missingCharIds.has(s.id)) {
          skippedCnt++;
          onStatus(`分片差分检查 (${stepIdx}/${totalSteps})：跳过未变动 ${s.id}`);
          continue;
        }
        onStatus(`正在下载角色分片 ${s.id} (${stepIdx}/${totalSteps})...`);
        const sUrl = resolveRelativeUrl(baseManifestUrl.split('?')[0], s.file);
        const { bytes: sBytes } = await fetchShardBytesVerified(sUrl, s.sha256, s.bytes);
        const sJson = await decodeJsonBytes(sBytes);
        const sRecs = Array.isArray(sJson && sJson.records) ? sJson.records : [];
        if (sRecs.length !== s.count) {
          throw new Error(`角色分片 ${s.id} 数量(${sRecs.length})与清单声明(${s.count})不一致`);
        }
        const emptyIdx = sRecs.findIndex((r) => !Array.isArray(r) || typeof r[3] !== 'string' || !r[3].trim());
        if (emptyIdx >= 0) throw new Error(`角色分片 ${s.id} 第 ${emptyIdx + 1} 条正文为空`);
        const written = await saveCharShardToDB(s.id, s.gen, sRecs, metaData.volumes || []);
        stagedPackKeys.push(written.hotKey);
        for (const ck of written.chunkKeys) stagedChunkKeys.push(ck);
        downloadedCnt++;
      }

      for (let i = 0; i < outfitShards.length; i++) {
        if (isDestroyed) throw new Error('实例已销毁，已中止云端更新');
        stepIdx++;
        const s = outfitShards[i];
        const ls = localOutfitMap.get(s.id);
        if (isShardedStoreMode && ls && normSha256(ls.sha256) === s.sha256 && ls.start === s.start && ls.count === s.count && !localAudit.missingOutfitIds.has(s.id)) {
          skippedCnt++;
          onStatus(`分片差分检查 (${stepIdx}/${totalSteps})：跳过未变动 ${s.id}`);
          continue;
        }
        onStatus(`正在下载服装分片 ${s.id} (${stepIdx}/${totalSteps})...`);
        const sUrl = resolveRelativeUrl(baseManifestUrl.split('?')[0], s.file);
        const { bytes: sBytes } = await fetchShardBytesVerified(sUrl, s.sha256, s.bytes);
        const sJson = await decodeJsonBytes(sBytes);
        const sOutfits = Array.isArray(sJson && sJson.outfits) ? sJson.outfits : [];
        if (sOutfits.length !== s.count) {
          throw new Error(`服装分片 ${s.id} 数量(${sOutfits.length})与清单声明(${s.count})不一致`);
        }
        const badOutfitIdx = sOutfits.findIndex((o) => !Array.isArray(o) || typeof o[3] !== 'string' || !o[3].trim());
        if (badOutfitIdx >= 0) throw new Error(`服装分片 ${s.id} 第 ${badOutfitIdx + 1} 条正文为空或损坏`);
        const written = await saveOutfitShardToDB(s.id, s.gen, sOutfits);
        stagedPackKeys.push(written.hotKey);
        for (const ck of written.chunkKeys) stagedChunkKeys.push(ck);
        downloadedCnt++;
      }

      const newMetaObj = {
        sharded: true,
        schemaVersion: PACK_SCHEMA_VERSION,
        idRule: 'ctag::name',
        version: verText,
        updatedAt: mObj.updatedAt || new Date().toISOString().slice(0, 10),
        count: declaredCount,
        outfitsCount: declaredOutfits,
        metaSha256: metaSha,
        volumes: Array.isArray(metaData.volumes) ? metaData.volumes : [],
        workMeta: (metaData.workMeta && typeof metaData.workMeta === 'object') ? metaData.workMeta : {},
        workTaxonomy: (metaData.workTaxonomy && typeof metaData.workTaxonomy === 'object') ? metaData.workTaxonomy : {},
        variantNotes: (metaData.variantNotes && typeof metaData.variantNotes === 'object') ? metaData.variantNotes : {},
        scopeAliases: normalizeScopeAliasesMap(metaData.scopeAliases),
        scopeAliasesMeta: normalizeScopeAliasesMeta(metaData.scopeAliasesMeta),
        outfitTaxonomy: (metaData.outfitTaxonomy && typeof metaData.outfitTaxonomy === 'object' && Array.isArray(metaData.outfitTaxonomy.cats)) ? metaData.outfitTaxonomy : null,
        charShards: charShards.map((s) => ({ id: s.id, start: s.start, count: s.count, sha256: s.sha256, gen: s.gen })),
        outfitShards: outfitShards.map((s) => ({ id: s.id, start: s.start, count: s.count, sha256: s.sha256, gen: s.gen })),
        hotSplit: true,
        outfitHotSplit: true,
      };
      onStatus('正在原子提交分片索引...');
      await commitShardedMetaToDB(newMetaObj, localMeta, canCoWBackup, legacyBackupSnap, isSameVersionRepair);
    } catch (err) {
      await cleanupStagedKeys(stagedPackKeys, stagedChunkKeys);
      throw err;
    }

    const loadedPack = await loadPackFromDB();
    buildIndex(loadedPack);
    const prunedCnt = pruneStaleUserCfgIds();
    const wmCnt = Object.keys(packWorkMeta || {}).length;
    const diffNote = `下载 ${downloadedCnt} 片 / 跳过 ${skippedCnt} 片`;
    const bakNote = legacySnapFailed ? ' · ⚠️原全量库快照读取失败' : '';
    await syncPostsStatsFromManifest(mObj, baseManifestUrl, onStatus);
    const msg = `☁️ 云端分片更新完成：${records.length.toLocaleString()} 人 / ${outfits.length.toLocaleString()} 服装 / ${workCatalog.length.toLocaleString()} 部作品（${diffNote}，官译 ${wmCnt.toLocaleString()} 条${prunedCnt > 0 ? `，清理 ${prunedCnt} 失效ID` : ''}）${bakNote}`;
    onStatus(msg);
    showToast(`🟢 ${msg}`);
    await runSync(true, '云端分片更新');
    return { ...mObj, __diffStats: { downloaded: downloadedCnt, skipped: skippedCnt } };
  }

  function downloadCloudPack(manifestUrl, onStatus) { return withImportLock(async () => {
    const mUrl = String(manifestUrl || '').trim();
    if (!mUrl) throw new Error('请先填写云端 manifest.json 地址');

    onStatus('正在检查云端版本清单...');
    const manifestCandidates = buildCloudCandidateUrls(mUrl, true);
    let shardedManifest = null;
    let shardedManifestUrl = '';
    let manifest = null;
    let parsed = null;
    let normalized = null;
    let downloadedPatches = [];
    let lastCloudErr = null;
    for (let mi = 0; mi < manifestCandidates.length; mi++) {
      const candManifestUrl = manifestCandidates[mi];
      try {
        const isRawUrl = /^https?:\/\/raw\.githubusercontent\.com\//i.test(candManifestUrl);
        const fetchManifestUrl = isRawUrl
          ? `${candManifestUrl}${candManifestUrl.includes('?') ? '&' : '?'}_t=${Date.now()}`
          : candManifestUrl;
        const mr = await fetchWithTimeout(fetchManifestUrl, { cache: 'no-store' }, 8000);
        if (!mr.ok) throw new Error(`HTTP ${mr.status}`);
        const mBytes = new Uint8Array(await mr.arrayBuffer());
        const mObj = await decodeJsonBytes(mBytes);
        if (mObj && mObj.format === 'sharded-v1') {
          validateShardedManifest(mObj);
          shardedManifest = mObj;
          shardedManifestUrl = candManifestUrl;
          break;
        }
        if (!mObj || !mObj.packFile) throw new Error('云端 manifest.json 缺少 packFile 字段');
        const packUrl = resolveRelativeUrl(candManifestUrl.split('?')[0], mObj.packFile);
        const verText = mObj.version || mObj.updatedAt || '最新版';
        onStatus(`发现云端版本 ${verText}（${(mObj.count || 0).toLocaleString()} 人），开始下载...`);
        const { decoded: pDec } = await fetchAndDecodeJsonCandidates(packUrl, (loaded, total) => {
          const mb = (loaded / (1024 * 1024)).toFixed(2);
          const tot = total || mObj.packSizeBytes || 0;
          if (tot > 0) {
            const pct = Math.min(100, Math.round((loaded / tot) * 100));
            onStatus(`正在下载资料库：${mb} / ${(tot / (1024 * 1024)).toFixed(2)} MB (${pct}%)`);
          } else {
            onStatus(`正在下载资料库：${mb} MB...`);
          }
        }, onStatus, false);
        const pNorm = normalizeImportedRecords(pDec, '云端全库');
        if (pNorm.records.length === 0) throw new Error('云端数据包有效角色为 0');
        const emptyIdx = pNorm.records.findIndex((r) => !Array.isArray(r) || typeof r[3] !== 'string' || !r[3].trim());
        if (emptyIdx >= 0) throw new Error(`云端数据包存在空正文记录（第 ${emptyIdx + 1} 条）`);
        if (Number.isFinite(Number(mObj.count)) && Number(mObj.count) > 0 && pNorm.records.length !== Number(mObj.count)) {
          throw new Error(`数据包数量(${pNorm.records.length})与清单声明(${mObj.count})不一致`);
        }
        if (mObj.version && pDec && pDec.version && String(mObj.version) !== String(pDec.version)) {
          throw new Error(`数据包版本(${pDec.version})与清单声明(${mObj.version})不一致`);
        }
        const candPatches = [];
        if (Array.isArray(mObj.patches) && mObj.patches.length > 0) {
          for (let i = 0; i < mObj.patches.length; i++) {
            const pf = mObj.patches[i];
            if (!pf) continue;
            onStatus(`正在预下载云端增量补丁 (${i + 1}/${mObj.patches.length})...`);
            const patchRaw = typeof pf === 'string' ? pf : pf.file;
            const patchIsAbs = /^https?:\/\//i.test(String(patchRaw || '').trim());
            const patchUrl = resolveRelativeUrl(candManifestUrl, patchRaw);
            const { decoded: pJson } = await fetchAndDecodeJsonCandidates(patchUrl, undefined, undefined, !patchIsAbs);
            const patchNorm = normalizeImportedRecords(pJson, `补丁${i + 1}`);
            const pEmptyIdx = patchNorm.records.findIndex((r) => !Array.isArray(r) || typeof r[3] !== 'string' || !r[3].trim());
            if (pEmptyIdx >= 0) throw new Error(`云端补丁 ${i + 1} 存在空正文记录（第 ${pEmptyIdx + 1} 条）`);
            candPatches.push(patchNorm);
          }
        }
        manifest = mObj;
        parsed = pDec;
        normalized = pNorm;
        downloadedPatches = candPatches;
        break;
      } catch (e) {
        lastCloudErr = e;
      }
    }
    if (shardedManifest) {
      return await downloadShardedCloudPack(shardedManifest, shardedManifestUrl, onStatus);
    }
    if (!manifest || !parsed || !normalized) {
      throw lastCloudErr || new Error('所有云端清单与数据包线路均失败');
    }

    if (isDestroyed) throw new Error('实例已销毁，已中止云端更新');
    let prevSnap = null;
    let snapReadFailed = false;
    if (baseRecordCount > 0) {
      try { prevSnap = await getFullPackSnapshotAsync(); } catch { prevSnap = null; snapReadFailed = true; }
    }
    if (isDestroyed) throw new Error('实例已销毁，已中止云端更新');
    let pack = {
      schemaVersion: PACK_SCHEMA_VERSION,
      idRule: 'ctag::name',
      version: manifest.version || parsed.version || `cloud-${new Date().toISOString().slice(0, 10)}`,
      updatedAt: manifest.updatedAt || new Date().toISOString().slice(0, 10),
      count: normalized.records.length,
      volumes: normalized.volumes,
      workMeta: normalized.workMeta || {},
      workTaxonomy: normalized.workTaxonomy || {},
      variantNotes: normalized.variantNotes || {},
      scopeAliases: normalizeScopeAliasesMap(normalized.scopeAliases || (parsed && parsed.scopeAliases)),
      scopeAliasesMeta: normalizeScopeAliasesMeta(normalized.scopeAliasesMeta || (parsed && parsed.scopeAliasesMeta)),
      outfitTaxonomy: normalized.outfitTaxonomy || ((parsed && parsed.outfitTaxonomy && Array.isArray(parsed.outfitTaxonomy.cats)) ? parsed.outfitTaxonomy : null),
      records: normalized.records,
      outfits: Array.isArray(parsed && parsed.outfits) ? parsed.outfits : [],
    };
    const cloudTargetVersion = pack.version;
    let patchAdded = 0;
    for (let i = 0; i < downloadedPatches.length; i++) {
      const res = mergePackRecords(downloadedPatches[i], true, null, pack);
      pack = res.mergedPack;
      pack.version = cloudTargetVersion;
      patchAdded += res.added;
    }
    onStatus(`正在原子写入全新云端词库（${pack.count.toLocaleString()} 人）...`);
    await savePackToDB(pack);
    let backupFailed = snapReadFailed;
    if (prevSnap) {
      try { await saveBackupToDB(prevSnap); } catch { hasBackup = false; backupFailed = true; }
    }
    buildIndex(pack);

    const prunedCnt = pruneStaleUserCfgIds();
    const wmCnt = Object.keys(packWorkMeta || {}).length;
    const bakNote = backupFailed ? ' · ⚠️回滚快照写入失败（新库已生效）' : '';
    const msg = `☁️ 云端全量换新完成：${records.length.toLocaleString()} 人 / ${workCatalog.length.toLocaleString()} 部作品（官译 ${wmCnt.toLocaleString()} 条${patchAdded > 0 ? `，补丁+${patchAdded}` : ''}${prunedCnt > 0 ? `，已清理 ${prunedCnt} 条失效配置ID` : ''}）${bakNote}`;
    onStatus(msg);
    showToast(`🟢 ${msg}`);
    await runSync(true, '云端全量更新');
    return manifest;
  }); }

