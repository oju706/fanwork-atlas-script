  // ==================== 十万级索引与服装索引构建引擎 (core/indexer.js) ====================
  // -------------------- 索引 + 6,807+ 部作品精准分类构建 --------------------
  const RE_WORK = /作品名是([^。\n，]+)/;
  const RE_CTAG = /角色的tag是([^，,\n。]+)/;

  function extractWorkTag(content, fallbackVolName) {
    if (typeof content === 'string') {
      const p = content.indexOf('作品名是');
      if (p !== -1) {
        let end = p + 4;
        const n = content.length;
        while (end < n) {
          const ch = content.charCodeAt(end);
          if (ch === 12290 || ch === 10 || ch === 65292) break;
          end++;
        }
        const val = content.slice(p + 4, end).trim();
        if (val) return val;
      }
    }
    return fallbackVolName || '未分类作品';
  }

  const RE_OTAG = /服装的tag是([^，,\n。]+)/;
  function computeOutfitId(rec) {
    const content = String((rec && rec[3]) || '');
    const m = content ? content.match(RE_OTAG) : null;
    const otag = (rec && typeof rec[8] === 'string' && rec[8]) ? rec[8].trim().toLowerCase() : (m && m[1] ? m[1].trim().toLowerCase() : '');
    const name = String((rec && rec[0]) || '').trim().toLowerCase().replace(/\s+/g, '');
    if (otag) return `${otag}::${name}`;
    const wtag = String((rec && rec[5]) || '').trim().toLowerCase();
    return `${wtag}::${name}`;
  }

  function matchOutfitDirect(o, q) {
    if (!q) return true;
    if (!o) return false;
    if (o[0] && String(o[0]).toLowerCase().includes(q)) return true;
    if (o[7] && String(o[7]).toLowerCase().includes(q)) return true;
    if (o[6] && String(o[6]).toLowerCase().includes(q)) return true;
    if (o[5] && String(o[5]).toLowerCase().includes(q)) return true;
    if (o[8] && String(o[8]).toLowerCase().includes(q)) return true;
    if (o[9] && String(o[9]).toLowerCase().includes(q)) return true;
    if (Array.isArray(o[1])) {
      for (let j = 0; j < o[1].length; j++) {
        if (o[1][j] && String(o[1][j]).toLowerCase().includes(q)) return true;
      }
    }
    if (Array.isArray(o[2])) {
      for (let j = 0; j < o[2].length; j++) {
        if (o[2][j] && String(o[2][j]).toLowerCase().includes(q)) return true;
      }
    }
    if (Array.isArray(o[10])) {
      for (let j = 0; j < o[10].length; j++) {
        const sid = o[10][j];
        const cn = outfitSubToName.get(sid);
        if (cn && cn.toLowerCase().includes(q)) return true;
        const mn = outfitSubToCatName.get(sid);
        if (mn && mn.toLowerCase().includes(q)) return true;
      }
    }
    if (o[3] && String(o[3]).toLowerCase().includes(q)) return true;
    return false;
  }

  function rebuildOutfit2GramIndex() {
    outfit2Gram = new Map();
    outfitShortList = [];
    outfitScanStamp = new Uint32Array(outfits.length);
    outfitScanEpoch = 0;
    for (let i = 0; i < outfits.length; i++) {
      const o = outfits[i];
      if (!Array.isArray(o)) continue;
      const keys = Array.isArray(o[1]) ? o[1] : [];
      const cs = Boolean((o[4] || 0) & 1);
      let addedShort = false;
      let bg0 = '', bg1 = '', bg2 = '', bg3 = '';
      let bgExtra = null;
      let bgCount = 0;
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j];
        if (!k) continue;
        const ks = String(k);
        const kl = ks.toLowerCase();
        if (!kl) continue;
        if (kl.length < 2 || (cs && ks.length !== kl.length)) {
          if (!addedShort) {
            outfitShortList.push(i);
            addedShort = true;
          }
        } else {
          const bg = pickSmartBigram(kl);
          const dup = (bgCount > 0 && bg === bg0)
            || (bgCount > 1 && bg === bg1)
            || (bgCount > 2 && bg === bg2)
            || (bgCount > 3 && bg === bg3)
            || Boolean(bgExtra && bgExtra.has(bg));
          if (!dup) {
            if (bgCount === 0) bg0 = bg;
            else if (bgCount === 1) bg1 = bg;
            else if (bgCount === 2) bg2 = bg;
            else if (bgCount === 3) bg3 = bg;
            else {
              if (!bgExtra) bgExtra = new Set();
              bgExtra.add(bg);
            }
            bgCount++;
            let bucket = outfit2Gram.get(bg);
            if (!bucket) {
              bucket = [];
              outfit2Gram.set(bg, bucket);
            }
            bucket.push(i);
          }
        }
      }
    }
    outfit2GramBuiltVer = outfitIndexVersion;
    outfit2GramBuiltRef = outfits;
    outfit2GramBuiltLen = outfits.length;
  }

  function ensureOutfit2GramIndex() {
    if (
      outfit2GramBuiltVer !== outfitIndexVersion ||
      outfit2GramBuiltRef !== outfits ||
      outfit2GramBuiltLen !== outfits.length
    ) {
      rebuildOutfit2GramIndex();
    }
  }

  function buildOutfitIndex(rawOutfits, lazy2Gram = false) {
    outfits = Array.isArray(rawOutfits) ? rawOutfits.filter((o) => Array.isArray(o) && o.length > 0) : [];
    outfitIds = new Array(outfits.length);
    outfitIdToIdx = new Map();
    // v3.5.9 50万+ 内存瘦身：不再启动预建全量 outfitHaystack（立省 45-100MB 堆内存），改为零分配直筛 matchOutfitDirect
    outfitHaystack = [];
    for (let i = 0; i < outfits.length; i++) {
      const o = outfits[i];
      if (!Array.isArray(o)) { outfitIds[i] = ''; continue; }
      const oid = computeOutfitId(o);
      outfitIds[i] = oid;
      outfitIdToIdx.set(oid, i);
    }
    outfitIndexVersion++;
    if (lazy2Gram) {
      outfit2Gram = new Map();
      outfitShortList = [];
      outfitScanStamp = new Uint32Array(0);
      outfitScanEpoch = 0;
      outfit2GramBuiltVer = -1;
      outfit2GramBuiltRef = null;
      outfit2GramBuiltLen = -1;
    } else {
      rebuildOutfit2GramIndex();
    }
  }

  async function buildOutfitIndexAsync(rawOutfits, maybeYield) {
    const src = Array.isArray(rawOutfits) ? rawOutfits : [];
    const nextOutfits = [];
    for (let i = 0; i < src.length; i++) {
      if ((i & 4095) === 4095 && !(await maybeYield())) return false;
      const o = src[i];
      if (Array.isArray(o) && o.length > 0) nextOutfits.push(o);
    }
    outfits = nextOutfits;
    outfitIds = new Array(outfits.length);
    outfitIdToIdx = new Map();
    outfitHaystack = [];
    for (let i = 0; i < outfits.length; i++) {
      if ((i & 2047) === 2047 && !(await maybeYield())) return false;
      const o = outfits[i];
      const oid = computeOutfitId(o);
      outfitIds[i] = oid;
      outfitIdToIdx.set(oid, i);
    }
    outfitIndexVersion++;
    // v6.1.1 大库冷启动懒构建：15 万套服装 2-gram 倒排索引在首次 scanTextForOutfits 时按需构建，启动零耗时、零额外堆内存
    outfit2Gram = new Map();
    outfitShortList = [];
    outfitScanStamp = new Uint32Array(0);
    outfitScanEpoch = 0;
    outfit2GramBuiltVer = -1;
    outfit2GramBuiltRef = null;
    outfit2GramBuiltLen = -1;
    return true;
  }


  function extractCtag(content) {
    if (typeof content !== 'string') return '';
    const p = content.indexOf('角色的tag是');
    if (p === -1) return '';
    let end = p + 7;
    const n = content.length;
    while (end < n) {
      const ch = content.charCodeAt(end);
      if (ch === 65292 || ch === 44 || ch === 10 || ch === 12290) break;
      end++;
    }
    return content.slice(p + 7, end).trim().toLowerCase();
  }

  function normName(s) {
    if (!s) return '';
    const str = String(s);
    const len = str.length;
    let out = '';
    for (let i = 0; i < len; i++) {
      const c = str.charCodeAt(i);
      if (c <= 32 || c === 95 || c === 45 || c === 183 || c === 8226 || c === 12539 || c === 12288) continue;
      if (c === 65288) out += '(';
      else if (c === 65289) out += ')';
      else if (c >= 65 && c <= 90) out += String.fromCharCode(c + 32);
      else out += str[i];
    }
    return out;
  }

  function countCjkChars(str) {
    let c = 0;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code >= 0x4e00 && code <= 0x9fff) c++;
    }
    return c;
  }

  function ensureSearchHaystack() {
    if (searchHaystackBuilt) return;
    const __hsT0 = performance.now();
    const n = records.length;
    searchHaystack = new Array(n);
    for (let i = 0; i < n; i++) {
      const rec = records[i];
      const keys = rec[1];
      searchHaystack[i] = `${rec[0] || ''}\x01${Array.isArray(keys) ? keys.join('\x01') : ''}`.toLowerCase();
    }
    searchHaystackBuilt = true;
    perfStats.haystackMs = Number((performance.now() - __hsT0).toFixed(1));
  }

  // 全局稳定主键：ctag::normName（皮肤与本体永不误撞，同名同tag跨卷自动识别为同一人）
  function computeCanonicalId(rec) {
    if (rec && typeof rec[8] === 'string' && rec[8]) return rec[8];
    const name = normName(rec[0]);
    const ctag = (typeof rec[6] === 'string' && rec[6]) ? rec[6] : extractCtag(rec[3]);
    if (ctag) return `${ctag}::${name}`;
    const wtag = ((typeof rec[7] === 'string' && rec[7]) ? rec[7] : extractWorkTag(rec[3], '')).toLowerCase();
    const k0 = Array.isArray(rec[1]) && rec[1][0] ? String(rec[1][0]).trim().toLowerCase() : '';
    return `${wtag}::${name}::${k0}`;
  }

  function recordRichness(rec) {
    return ((rec[1] && rec[1].length) || 0) * 10 + ((rec[2] && rec[2].length) || 0) * 5 + ((rec[3] && rec[3].length) || 0);
  }

  function healthAuditRecords(recList) {
    const seen = new Set();
    let dupCount = 0;
    let missingWork = 0;
    let emptyKeys = 0;
    let oneCharNaked = 0;
    for (let i = 0; i < recList.length; i++) {
      const r = recList[i];
      const cid = computeCanonicalId(r);
      if (seen.has(cid)) dupCount++;
      else seen.add(cid);
      if (!(typeof r[7] === 'string' && r[7].trim()) && !RE_WORK.test(r[3] || '')) missingWork++;
      const ks = Array.isArray(r[1]) ? r[1] : [];
      const sec = Array.isArray(r[2]) ? r[2] : [];
      if (ks.length === 0) emptyKeys++;
      if (sec.length === 0 && ks.some((k) => String(k).trim().length === 1)) oneCharNaked++;
    }
    return { total: recList.length, unique: seen.size, dupCount, missingWork, emptyKeys, oneCharNaked };
  }

  const FAT_SKIN_PREFIXES = new Set([
    '泳装','私服','便服','礼服','夏日','圣诞','花嫁','女仆','兔女','旗袍','浴衣','和服',
    '校服','制服','睡衣','运动','舞台','演出','战斗','万圣','新年','春节','正月','情人',
    '日常','偶像','乐队','女巫','修女','护士','警服','军服','西装','联动','初始','一破',
    '二破','三破','满破','夏装','冬装','秋装','春装','温泉','泳池','赛车','婚纱','新娘'
  ]);
  function pickSmartBigram(kl) {
    let bg = kl.slice(0, 2);
    if (kl.length >= 4 && FAT_SKIN_PREFIXES.has(bg)) {
      let off = 2;
      while (off + 2 <= kl.length && (kl[off] === ' ' || kl[off] === '_' || kl[off] === '（' || kl[off] === '(' || kl[off] === '·')) off++;
      if (off + 2 <= kl.length) bg = kl.slice(off, off + 2);
    }
    return bg;
  }
  function ensureMainBigramIndex() {
    if (!mainBigramReleased && bigramMap.size > 0) return;
    bigramMap = new Map();
    shortList = [];
    mainBigramReleased = false;
    outfitContentCache.clear();
    mainBigramReleased = false;
    for (let i = 0; i < records.length; i++) {
      const keys = records[i] && records[i][1];
      if (!Array.isArray(keys)) continue;
      let addedShort = false;
      let bg0 = '', bg1 = '', bg2 = '', bg3 = '';
      let bgExtra = null;
      let bgCount = 0;
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j];
        if (typeof k !== 'string' || !k) continue;
        const kl = k.toLowerCase();
        if (kl.length === 1) {
          if (!addedShort) { shortList.push(i); addedShort = true; }
        } else {
          const bg = pickSmartBigram(kl);
          let dup = (bgCount > 0 && bg === bg0) || (bgCount > 1 && bg === bg1) || (bgCount > 2 && bg === bg2) || (bgCount > 3 && bg === bg3) || (bgExtra && bgExtra.has(bg));
          if (!dup) {
            if (bgCount === 0) bg0 = bg;
            else if (bgCount === 1) bg1 = bg;
            else if (bgCount === 2) bg2 = bg;
            else if (bgCount === 3) bg3 = bg;
            else { if (!bgExtra) bgExtra = new Set(); bgExtra.add(bg); }
            bgCount++;
            let bucket = bigramMap.get(bg);
            if (!bucket) { bucket = []; bigramMap.set(bg, bucket); }
            bucket.push(i);
          }
        }
      }
    }
    mainBigramReleased = false;
  }

  function buildIndex(pack, skipDiy = false) {
    const __biT0 = performance.now();
    // 递增索引版本号并先作废旧 Worker，杜绝索引切换期间挂起请求返回旧索引命中
    indexVersion++;
    contentCache.clear();
    terminateScanWorker();
    lastLoadedPackRef = pack;
    packMeta = {
      version: pack.version || 'unknown',
      count: Array.isArray(pack.records) ? pack.records.length : 0,
      volumes: Array.isArray(pack.volumes) ? pack.volumes : [],
      scopeAliases: normalizeScopeAliasesMap(pack.scopeAliases),
      scopeAliasesMeta: normalizeScopeAliasesMeta(pack.scopeAliasesMeta),
    };
    scopeExtraCacheKey = '';
    scopeExtraCacheMap = new Map();
    basePackWorkMeta = (pack.workMeta && typeof pack.workMeta === 'object') ? { ...pack.workMeta } : {};
    packWorkMeta = { ...basePackWorkMeta };
    basePackWorkTaxonomy = (pack.workTaxonomy && typeof pack.workTaxonomy === 'object') ? { ...pack.workTaxonomy } : {};
    basePackVariantNotes = (pack.variantNotes && typeof pack.variantNotes === 'object') ? { ...pack.variantNotes } : {};
    packWorkTaxonomy = { ...basePackWorkTaxonomy };
    taxonomyCompileCache.clear();
    expandedPersonaKeys.clear();
    const baseRecs = Array.isArray(pack.records) ? pack.records : [];
    baseRecordCount = baseRecs.length;
    trackedOverriddenBaseIdxs = new Set();
    const hasDiyOvr = !skipDiy && cfg.diyOverrides && Object.keys(cfg.diyOverrides).length > 0;
    const hasDiyCust = !skipDiy && Array.isArray(cfg.diyCustomChars) && cfg.diyCustomChars.length > 0;
    if (hasDiyOvr || hasDiyCust) {
      records = baseRecs.slice();
      if (hasDiyOvr) {
        for (let i = 0; i < records.length; i++) {
          const r = records[i];
          const origCid = computeCanonicalId(r);
          const ov = cfg.diyOverrides[origCid];
          if (ov) {
            trackedOverriddenBaseIdxs.add(i);
            const ctag = (typeof r[6] === 'string' && r[6]) ? r[6] : extractCtag(r[3]);
            const wtag = (typeof r[7] === 'string' && r[7]) ? r[7] : extractWorkTag(r[3], packMeta.volumes[r[5] || 0] || '');
            const ovHasContent = typeof ov.content === 'string' && ov.content.trim().length > 0;
            const ovTraits = ovHasContent ? extractCharTraits(ov.content) : (typeof r[9] === 'number' ? r[9] : 0);
            records[i] = [
              ov.name || r[0],
              Array.isArray(ov.keys) && ov.keys.length > 0 ? ov.keys : r[1],
              Array.isArray(ov.sec) ? ov.sec : r[2],
              ovHasContent ? ov.content : r[3],
              r[4] || 0,
              r[5] || 0,
              ctag,
              wtag,
              origCid, // 锁定原稳定主键：DIY 改名后固定/屏蔽/恢复原版全部永不失效
              ovTraits,
            ];
            if (typeof ov.content === 'string' && ov.content.trim()) cachePutContent(i, ov.content);
          }
        }
      }
      if (hasDiyCust) {
        if (!packWorkMeta['diy_custom']) packWorkMeta['diy_custom'] = ['other', '我的 DIY 自建', 2026, '我的 DIY 自建'];
        for (let c = 0; c < cfg.diyCustomChars.length; c++) {
          const dc = cfg.diyCustomChars[c];
          const wt = (dc.wtag || 'diy_custom').trim() || 'diy_custom';
          if (wt !== 'diy_custom' && dc.workCn && !packWorkMeta[wt]) {
            packWorkMeta[wt] = ['other', '我的 DIY 自建', 2026, dc.workCn];
          }
          const idxNew = records.length;
          const origDiyCid = dc.cid || `diy_${c}::${normName(dc.name)}`;
          const ctagDiy = String(origDiyCid).split('::')[0];
          records.push([
            dc.name,
            Array.isArray(dc.keys) && dc.keys.length > 0 ? dc.keys : [dc.name],
            Array.isArray(dc.sec) ? dc.sec : [],
            String(dc.content || ''),
            0,
            0,
            ctagDiy,
            wt,
            origDiyCid, // 锁定自建角色主键，改名后仍精准对应同一条 DIY 记录
            (typeof dc.traits === 'number' && dc.traits > 0) ? dc.traits : extractCharTraits(String(dc.content || '')),
          ]);
          if (dc.content) cachePutContent(idxNew, String(dc.content));
        }
      }
    } else {
      records = baseRecs;
    }
    const skipMainBigram = (records.length >= 2000) && Boolean(
      (topWin.Worker || (typeof Worker === 'function' ? Worker : null)) &&
      (topWin.Blob || (typeof Blob === 'function' ? Blob : null)) &&
      (topWin.URL || (typeof URL !== 'undefined' ? URL : null)) &&
      typeof (topWin.URL || URL).createObjectURL === 'function'
    );
    bigramMap = new Map();
    shortList = [];
    mainBigramReleased = skipMainBigram;
    recordWorkTag = new Array(records.length);
    recordIds = new Array(records.length);
    recordTraits = new Int32Array(records.length);
    let __traitsMissingCnt = 0;
    searchHaystack = [];
    searchHaystackBuilt = false;
    charFoldCacheKey = '';
    charFoldCacheGroups = null;
    scanStamp = new Uint32Array(records.length);
    scanEpoch = 0;
    idToIdx = new Map();
    workFilterCacheKey = '';
    workDisplayCacheKey = '';
    if (selectedWorkTag && !workByTag.has(selectedWorkTag)) {
      selectedWorkTag = '';
      selectedFacetIdx = 0;
      selectedFacetGroup = 'all';
      worksViewMode = 'dir';
      charPage = 1;
    }
    workDisplayCacheItems = [];
    workFilterCacheList = [];
    packOutfitTaxonomy = (pack && pack.outfitTaxonomy && Array.isArray(pack.outfitTaxonomy.cats)) ? pack.outfitTaxonomy : null;
    outfitSubToCatName = new Map();
    outfitSubToName = new Map();
    if (packOutfitTaxonomy) {
      for (const c of packOutfitTaxonomy.cats) {
        for (const pair of (c.subs || [])) {
          if (Array.isArray(pair) && pair[0]) {
            outfitSubToCatName.set(pair[0], c.name || '');
            outfitSubToName.set(pair[0], pair[1] || '');
          }
        }
      }
    }
    buildOutfitIndex(pack && Array.isArray(pack.outfits) ? pack.outfits : []);
    selectedOutfitOrigin = 'all';
    if (selectedOutfitCat !== 'all') {
      const hasCatInTax = Boolean(packOutfitTaxonomy && packOutfitTaxonomy.cats.some((c) => c && c.name === selectedOutfitCat));
      const hasCatInOutfits = hasCatInTax || outfits.some((o) => {
        if (!o) return false;
        if ((o[6] || '其他服装') === selectedOutfitCat) return true;
        if (Array.isArray(o[10])) {
          for (let k = 0; k < o[10].length; k++) {
            if (outfitSubToCatName.get(o[10][k]) === selectedOutfitCat) return true;
          }
        }
        return false;
      });
      if (!hasCatInOutfits) {
        selectedOutfitCat = 'all';
        selectedOutfitSub = 'all';
        outfitSubsExpanded = false;
        outfitPage = 1;
      }
    }
    if (selectedOutfitSub !== 'all') {
      const subCat = outfitSubToCatName.get(selectedOutfitSub);
      if (!packOutfitTaxonomy || !subCat || (selectedOutfitCat !== 'all' && subCat !== selectedOutfitCat)) {
        selectedOutfitSub = 'all';
        outfitSubsExpanded = false;
        outfitPage = 1;
      }
    }

    const workBuckets = new Map(); // wtag -> { wtag, indices: [], cnFreq: Map<string, number>, volNames: Set }

    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      const keys = rec[1];
      const sec = rec[2];
      const content = rec[3];
      const volName = packMeta.volumes[rec[5] || 0] || '';
      if (typeof rec[9] === 'number' && rec[9] > 0) {
        recordTraits[i] = rec[9];
      } else if (typeof content === 'string' && content.length > 0) {
        recordTraits[i] = extractCharTraits(content);
      } else {
        __traitsMissingCnt++;
      }

      // 0) 稳定主键与预计算小写检索串（消除搜索期 GC 抖动）
      const cid = computeCanonicalId(rec);
      recordIds[i] = cid;
      if (!idToIdx.has(cid)) idToIdx.set(cid, i);
      // searchHaystack 按需延迟构建，降低启动耗时与内存占用

      // 1) 作品归类
      const wtag = (typeof rec[7] === 'string' && rec[7]) ? rec[7] : extractWorkTag(content, volName);
      recordWorkTag[i] = wtag;
      let wb = workBuckets.get(wtag);
      if (!wb) {
        const wm = packWorkMeta[wtag];
        const hasStdCn = Array.isArray(wm) && typeof wm[3] === 'string' && wm[3].trim().length > 0;
        wb = { wtag, indices: [], cnFreq: new Map(), volNames: new Set(), needCnFreq: !hasStdCn };
        workBuckets.set(wtag, wb);
      }
      wb.indices.push(i);
      if (volName) wb.volNames.add(volName);
      if ((wb.needCnFreq || wb.cnFreq.size < 6) && Array.isArray(sec) && sec.length > 0) {
        // 次级关键词前 2 个通常是作品中文名与简称（过滤掉「指定作品」等占位词与外貌词）
        for (let s = 0; s < Math.min(2, sec.length); s++) {
          const sk = sec[s];
          if (
            typeof sk === 'string' &&
            sk.length >= 2 &&
            !/^(指定作品|原作|原著|未分类|未知作品|其他|通用|角色|动漫|游戏|特摄)$/.test(sk) &&
            !/[发瞳眼辫耳尾角翼裙服]/.test(sk)
          ) {
            wb.cnFreq.set(sk, (wb.cnFreq.get(sk) || 0) + 1);
          }
        }
      }

      // 2) 2-gram 主词索引（Worker 可用时启动期跳过主线程构建，省 50MB 瞬时堆与 500ms+ 主线程阻塞）
      if (skipMainBigram || !Array.isArray(keys)) continue;
      let addedShort = false;
      let bg0 = '', bg1 = '', bg2 = '', bg3 = '';
      let bgExtra = null;
      let bgCount = 0;
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j];
        if (typeof k !== 'string' || !k) continue;
        const kl = k.toLowerCase();
        if (kl.length === 1) {
          if (!addedShort) {
            shortList.push(i);
            addedShort = true;
          }
        } else {
          const bg = pickSmartBigram(kl);
          let dup = false;
          if (bgCount > 0 && bg === bg0) dup = true;
          else if (bgCount > 1 && bg === bg1) dup = true;
          else if (bgCount > 2 && bg === bg2) dup = true;
          else if (bgCount > 3 && bg === bg3) dup = true;
          else if (bgExtra && bgExtra.has(bg)) dup = true;
          if (!dup) {
            if (bgCount === 0) bg0 = bg;
            else if (bgCount === 1) bg1 = bg;
            else if (bgCount === 2) bg2 = bg;
            else if (bgCount === 3) bg3 = bg;
            else {
              if (!bgExtra) bgExtra = new Set();
              bgExtra.add(bg);
            }
            bgCount++;
            let arr = bigramMap.get(bg);
            if (!arr) {
              arr = [];
              bigramMap.set(bg, arr);
            }
            arr.push(i);
          }
        }
      }
    }

    const __biT1 = performance.now();
    // 构建「唯一全名直通表」：统计所有本体角色(无括号)的>=3汉字主词，仅全局唯一者免强求作品名sec
    uniqueBaseFullNames = new Set();
    const baseKeyFreq = new Map();
    for (let i = 0; i < records.length; i++) {
      const rName = String(records[i][0] || '');
      if (rName.indexOf('（') !== -1 || rName.indexOf('(') !== -1) continue;
      const rKeys = records[i][1];
      if (!Array.isArray(rKeys)) continue;
      for (let j = 0; j < rKeys.length; j++) {
        const rawK = rKeys[j];
        if (typeof rawK !== 'string' || rawK.length < 3) continue;
        if (countCjkChars(rawK) < 3) continue;
        const kl = rawK.trim().toLowerCase();
        if (!kl || GENERIC_FULLNAME_BLOCK.has(kl)) continue;
        baseKeyFreq.set(kl, (baseKeyFreq.get(kl) || 0) + 1);
      }
    }
    for (const [kl, cnt] of baseKeyFreq.entries()) {
      if (cnt === 1) uniqueBaseFullNames.add(kl);
    }

    const __biT2 = performance.now();
    // 生成按人数降序排列的作品目录
    workCatalog = [];
    workByTag = new Map();
    for (const wb of workBuckets.values()) {
      let bestCn = '';
      let bestCnt = 0;
      const aliases = [];
      for (const [k, cnt] of wb.cnFreq.entries()) {
        aliases.push(k);
        if (cnt > bestCnt || (cnt === bestCnt && k.length > bestCn.length)) {
          bestCn = k;
          bestCnt = cnt;
        }
      }
      const volList = Array.from(wb.volNames);
      const prettyWtag = wb.wtag
        .replace(/_\(series\)$/i, '')
        .replace(/_/g, ' ')
        .replace(/\b([a-z])/g, (_, ch) => ch.toUpperCase());
      const wmEntry = packWorkMeta[wb.wtag];
      let cat = 'acg';
      let sub = '经典 / 综合漫改';
      let year = 0;
      let stdCn = '';
      if (Array.isArray(wmEntry) && wmEntry.length >= 2) {
        cat = wmEntry[0] || 'acg';
        sub = wmEntry[1] || '经典 / 综合漫改';
        year = Number(wmEntry[2]) || 0;
        if (typeof wmEntry[3] === 'string' && wmEntry[3].trim()) {
          stdCn = wmEntry[3].trim();
        }
      } else {
        const vStr = volList.join(' ');
        if (/特摄怪兽/.test(vStr)) { cat = 'other'; sub = '特摄与怪兽'; }
        else if (/虚拟主播/.test(vStr)) { cat = 'other'; sub = '虚拟主播 / VTuber'; }
        else if (/欧美动画影视/.test(vStr)) { cat = 'other'; sub = '欧美动画与影视'; }
        else if (/视觉小说/.test(vStr)) { cat = 'game'; sub = '视觉小说 / Galgame'; }
        else if (/主机PC单机|宝可梦|数码宝贝/.test(vStr)) { cat = 'game'; sub = '主机 / PC 单机'; }
        else if (/二游偶像|碧蓝|明日方舟|御城|千年战争|怪物弹珠|智龙迷城|花骑士|赛马娘|米哈游|蔚蓝档案|Fate/.test(vStr)) { cat = 'game'; sub = '二游 / 手游抽卡'; }
        else if (/高达/.test(vStr)) { cat = 'acg'; sub = '机甲 / 科幻 / 赛博'; }
      }
      const cnLabel = stdCn || bestCn || prettyWtag;
      const metaRegion = (Array.isArray(wmEntry) && typeof wmEntry[4] === 'string') ? wmEntry[4] : '';
      const metaFranchise = (Array.isArray(wmEntry) && typeof wmEntry[5] === 'string') ? wmEntry[5] : '';
      const region = inferWorkRegion(wb.wtag, sub, metaRegion);
      const era = getWorkEra(year);
      const fi = getFranchiseInfo(wb.wtag, metaFranchise);
      const obj = {
        wtag: wb.wtag,
        cnLabel,
        origLabel: prettyWtag,
        cat,
        sub,
        year,
        region,
        era,
        franchiseId: fi ? fi.id : '',
        franchiseLabel: fi ? fi.label : '',
        count: wb.indices.length,
        indices: wb.indices,
        searchStr: `${cnLabel} ${prettyWtag} ${wb.wtag} ${sub} ${year || ''} ${aliases.slice(0, 6).join(' ')} ${volList.join(' ')}`.toLowerCase(),
      };
      workCatalog.push(obj);
      workByTag.set(wb.wtag, obj);
    }
    // 自动消歧：若多部不同 wtag 的作品共用同一个简称（如多个奥特曼共用「光之国」、多部迪士尼共用「迪士尼」），自动拼接可读作品原名，彻底杜绝同名迷惑卡片
    const labelFreq = new Map();
    for (const w of workCatalog) {
      labelFreq.set(w.cnLabel, (labelFreq.get(w.cnLabel) || 0) + 1);
    }
    for (const w of workCatalog) {
      if (labelFreq.get(w.cnLabel) > 1) {
        const readable = w.wtag.replace(/_/g, ' ').replace(/\b([a-z])/g, (_, ch) => ch.toUpperCase());
        w.cnLabel = readable.toLowerCase() === w.cnLabel.toLowerCase()
          ? `${w.cnLabel} (${w.wtag})`
          : `${w.cnLabel} · ${readable}`;
        w.searchStr = `${w.cnLabel} ${w.searchStr}`.toLowerCase();
      }
    }

    workCatalog.sort((a, b) => b.count - a.count || a.wtag.localeCompare(b.wtag));
    catCountsCache = { all: workCatalog.length, game: 0, acg: 0, other: 0 };
    for (let i = 0; i < workCatalog.length; i++) {
      const c = workCatalog[i].cat;
      catCountsCache[c] = (catCountsCache[c] || 0) + 1;
    }

    // 自动一次性迁移旧版 pinnedIndices -> 稳定主键 pinnedIds
    if (Array.isArray(cfg.legacyPinnedIndices) && cfg.legacyPinnedIndices.length > 0 && records.length > 0) {
      const migrated = new Set(cfg.pinnedIds);
      for (const oldIdx of cfg.legacyPinnedIndices) {
        if (oldIdx >= 0 && oldIdx < recordIds.length && recordIds[oldIdx]) {
          migrated.add(recordIds[oldIdx]);
        }
      }
      cfg.pinnedIds = Array.from(migrated);
      cfg.legacyPinnedIndices = [];
      saveCfg();
    }
    const __biT3 = performance.now();
    traitsHydrated = (__traitsMissingCnt === 0);
    perfStats.buildIndexMs = Number((__biT3 - __biT0).toFixed(1));
    perfStats.buildPhases = `主循环${(__biT1 - __biT0).toFixed(0)}ms${skipMainBigram ? '(免2-gram)' : ''} + 唯一表${(__biT2 - __biT1).toFixed(0)}ms + 目录${(__biT3 - __biT2).toFixed(0)}ms`;
    try { scanWorkerInitTimer = setTimeout(() => { scanWorkerInitTimer = null; initScanWorker(); }, 150); } catch {}
  }

  function syncUniqueNamesAndWorkCatalog() {
    uniqueBaseFullNames = new Set();
    const baseKeyFreq = new Map();
    const workBuckets = new Map();
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      const rName = String(rec[0] || '');
      const rKeys = rec[1];
      if (rName.indexOf('（') === -1 && rName.indexOf('(') === -1 && Array.isArray(rKeys)) {
        for (let j = 0; j < rKeys.length; j++) {
          const rawK = rKeys[j];
          if (typeof rawK === 'string' && rawK.length >= 3 && countCjkChars(rawK) >= 3) {
            const kl = rawK.trim().toLowerCase();
            if (kl && !GENERIC_FULLNAME_BLOCK.has(kl)) baseKeyFreq.set(kl, (baseKeyFreq.get(kl) || 0) + 1);
          }
        }
      }
      const volName = (packMeta && packMeta.volumes && packMeta.volumes[rec[5] || 0]) || '';
      const wtag = recordWorkTag[i] || ((typeof rec[7] === 'string' && rec[7]) ? rec[7] : extractWorkTag(rec[3], volName));
      recordWorkTag[i] = wtag;
      let wb = workBuckets.get(wtag);
      if (!wb) {
        const wm = packWorkMeta[wtag];
        const hasStdCn = Array.isArray(wm) && typeof wm[3] === 'string' && wm[3].trim().length > 0;
        wb = { wtag, indices: [], cnFreq: new Map(), volNames: new Set(), needCnFreq: !hasStdCn };
        workBuckets.set(wtag, wb);
      }
      wb.indices.push(i);
      if (volName) wb.volNames.add(volName);
      const sec = rec[2];
      if ((wb.needCnFreq || wb.cnFreq.size < 6) && Array.isArray(sec) && sec.length > 0) {
        for (let s = 0; s < Math.min(2, sec.length); s++) {
          const sk = sec[s];
          if (typeof sk === 'string' && sk.length >= 2 && !/^(指定作品|原作|原著|未分类|未知作品|其他|通用|角色|动漫|游戏|特摄)$/.test(sk) && !/[发瞳眼辫耳尾角翼裙服]/.test(sk)) {
            wb.cnFreq.set(sk, (wb.cnFreq.get(sk) || 0) + 1);
          }
        }
      }
    }
    for (const [kl, cnt] of baseKeyFreq.entries()) if (cnt === 1) uniqueBaseFullNames.add(kl);
    workCatalog = [];
    workByTag = new Map();
    for (const wb of workBuckets.values()) {
      let bestCn = '', bestCnt = 0;
      const aliases = [];
      for (const [k, cnt] of wb.cnFreq.entries()) {
        aliases.push(k);
        if (cnt > bestCnt || (cnt === bestCnt && k.length > bestCn.length)) { bestCn = k; bestCnt = cnt; }
      }
      const volList = Array.from(wb.volNames);
      const prettyWtag = wb.wtag.replace(/_\(series\)$/i, '').replace(/_/g, ' ').replace(/\b([a-z])/g, (_, ch) => ch.toUpperCase());
      const wmEntry = packWorkMeta[wb.wtag];
      let cat = 'acg', sub = '经典 / 综合漫改', year = 0, stdCn = '';
      if (Array.isArray(wmEntry) && wmEntry.length >= 2) {
        cat = wmEntry[0] || 'acg'; sub = wmEntry[1] || '经典 / 综合漫改'; year = Number(wmEntry[2]) || 0;
        if (typeof wmEntry[3] === 'string' && wmEntry[3].trim()) stdCn = wmEntry[3].trim();
      } else {
        const vStr = volList.join(' ');
        if (/特摄怪兽/.test(vStr)) { cat = 'other'; sub = '特摄与怪兽'; }
        else if (/虚拟主播/.test(vStr)) { cat = 'other'; sub = '虚拟主播 / VTuber'; }
        else if (/欧美动画影视/.test(vStr)) { cat = 'other'; sub = '欧美动画与影视'; }
        else if (/视觉小说/.test(vStr)) { cat = 'game'; sub = '视觉小说 / Galgame'; }
        else if (/主机PC单机|宝可梦|数码宝贝/.test(vStr)) { cat = 'game'; sub = '主机 / PC 单机'; }
        else if (/二游偶像|碧蓝|明日方舟|御城|千年战争|怪物弹珠|智龙迷城|花骑士|赛马娘|米哈游|蔚蓝档案|Fate/.test(vStr)) { cat = 'game'; sub = '二游 / 手游抽卡'; }
        else if (/高达/.test(vStr)) { cat = 'acg'; sub = '机甲 / 科幻 / 赛博'; }
      }
      const cnLabel = stdCn || bestCn || prettyWtag;
      const metaRegion = (Array.isArray(wmEntry) && typeof wmEntry[4] === 'string') ? wmEntry[4] : '';
      const metaFranchise = (Array.isArray(wmEntry) && typeof wmEntry[5] === 'string') ? wmEntry[5] : '';
      const fi = getFranchiseInfo(wb.wtag, metaFranchise);
      const obj = {
        wtag: wb.wtag, cnLabel, origLabel: prettyWtag, cat, sub, year,
        region: inferWorkRegion(wb.wtag, sub, metaRegion), era: getWorkEra(year),
        franchiseId: fi ? fi.id : '', franchiseLabel: fi ? fi.label : '',
        count: wb.indices.length, indices: wb.indices,
        searchStr: `${cnLabel} ${prettyWtag} ${wb.wtag} ${sub} ${year || ''} ${aliases.slice(0, 6).join(' ')} ${volList.join(' ')}`.toLowerCase(),
      };
      workCatalog.push(obj);
      workByTag.set(wb.wtag, obj);
    }
    const labelFreq = new Map();
    for (const w of workCatalog) labelFreq.set(w.cnLabel, (labelFreq.get(w.cnLabel) || 0) + 1);
    for (const w of workCatalog) {
      if (labelFreq.get(w.cnLabel) > 1) {
        const readable = w.wtag.replace(/_/g, ' ').replace(/\b([a-z])/g, (_, ch) => ch.toUpperCase());
        w.cnLabel = readable.toLowerCase() === w.cnLabel.toLowerCase() ? `${w.cnLabel} (${w.wtag})` : `${w.cnLabel} · ${readable}`;
        w.searchStr = `${w.cnLabel} ${w.searchStr}`.toLowerCase();
      }
    }
    workCatalog.sort((a, b) => b.count - a.count || a.wtag.localeCompare(b.wtag));
    catCountsCache = { all: workCatalog.length, game: 0, acg: 0, other: 0 };
    for (let i = 0; i < workCatalog.length; i++) catCountsCache[workCatalog[i].cat] = (catCountsCache[workCatalog[i].cat] || 0) + 1;
    workFilterCacheKey = ''; workDisplayCacheKey = ''; workDisplayCacheItems = []; workFilterCacheList = [];
  }

  async function syncUniqueNamesAndWorkCatalogAsync(maybeYield) {
    uniqueBaseFullNames = new Set();
    const baseKeyFreq = new Map();
    const workBuckets = new Map();
    for (let i = 0; i < records.length; i++) {
      if ((i & 2047) === 2047 && !(await maybeYield())) return false;
      const rec = records[i];
      const rName = String(rec[0] || '');
      const rKeys = rec[1];
      if (rName.indexOf('（') === -1 && rName.indexOf('(') === -1 && Array.isArray(rKeys)) {
        for (let j = 0; j < rKeys.length; j++) {
          const rawK = rKeys[j];
          if (typeof rawK === 'string' && rawK.length >= 3 && countCjkChars(rawK) >= 3) {
            const kl = rawK.trim().toLowerCase();
            if (kl && !GENERIC_FULLNAME_BLOCK.has(kl)) baseKeyFreq.set(kl, (baseKeyFreq.get(kl) || 0) + 1);
          }
        }
      }
      const volName = (packMeta && packMeta.volumes && packMeta.volumes[rec[5] || 0]) || '';
      const wtag = recordWorkTag[i] || ((typeof rec[7] === 'string' && rec[7]) ? rec[7] : extractWorkTag(rec[3], volName));
      recordWorkTag[i] = wtag;
      let wb = workBuckets.get(wtag);
      if (!wb) {
        const wm = packWorkMeta[wtag];
        const hasStdCn = Array.isArray(wm) && typeof wm[3] === 'string' && wm[3].trim().length > 0;
        wb = { wtag, indices: [], cnFreq: new Map(), volNames: new Set(), needCnFreq: !hasStdCn };
        workBuckets.set(wtag, wb);
      }
      wb.indices.push(i);
      if (volName) wb.volNames.add(volName);
      const sec = rec[2];
      if ((wb.needCnFreq || wb.cnFreq.size < 6) && Array.isArray(sec) && sec.length > 0) {
        for (let s = 0; s < Math.min(2, sec.length); s++) {
          const sk = sec[s];
          if (typeof sk === 'string' && sk.length >= 2 && !/^(指定作品|原作|原著|未分类|未知作品|其他|通用|角色|动漫|游戏|特摄)$/.test(sk) && !/[发瞳眼辫耳尾角翼裙服]/.test(sk)) {
            wb.cnFreq.set(sk, (wb.cnFreq.get(sk) || 0) + 1);
          }
        }
      }
    }
    if (!(await maybeYield())) return false;
    let freqTick = 0;
    for (const [kl, cnt] of baseKeyFreq.entries()) {
      if ((++freqTick & 8191) === 0 && !(await maybeYield())) return false;
      if (cnt === 1) uniqueBaseFullNames.add(kl);
    }
    workCatalog = [];
    workByTag = new Map();
    let wbTick = 0;
    for (const wb of workBuckets.values()) {
      if ((++wbTick & 511) === 0 && !(await maybeYield())) return false;
      let bestCn = '', bestCnt = 0;
      const aliases = [];
      for (const [k, cnt] of wb.cnFreq.entries()) {
        aliases.push(k);
        if (cnt > bestCnt || (cnt === bestCnt && k.length > bestCn.length)) { bestCn = k; bestCnt = cnt; }
      }
      const volList = Array.from(wb.volNames);
      const prettyWtag = wb.wtag.replace(/_\(series\)$/i, '').replace(/_/g, ' ').replace(/\b([a-z])/g, (_, ch) => ch.toUpperCase());
      const wmEntry = packWorkMeta[wb.wtag];
      let cat = 'acg', sub = '经典 / 综合漫改', year = 0, stdCn = '';
      if (Array.isArray(wmEntry) && wmEntry.length >= 2) {
        cat = wmEntry[0] || 'acg'; sub = wmEntry[1] || '经典 / 综合漫改'; year = Number(wmEntry[2]) || 0;
        if (typeof wmEntry[3] === 'string' && wmEntry[3].trim()) stdCn = wmEntry[3].trim();
      } else {
        const vStr = volList.join(' ');
        if (/特摄怪兽/.test(vStr)) { cat = 'other'; sub = '特摄与怪兽'; }
        else if (/虚拟主播/.test(vStr)) { cat = 'other'; sub = '虚拟主播 / VTuber'; }
        else if (/欧美动画影视/.test(vStr)) { cat = 'other'; sub = '欧美动画与影视'; }
        else if (/视觉小说/.test(vStr)) { cat = 'game'; sub = '视觉小说 / Galgame'; }
        else if (/主机PC单机|宝可梦|数码宝贝/.test(vStr)) { cat = 'game'; sub = '主机 / PC 单机'; }
        else if (/二游偶像|碧蓝|明日方舟|御城|千年战争|怪物弹珠|智龙迷城|花骑士|赛马娘|米哈游|蔚蓝档案|Fate/.test(vStr)) { cat = 'game'; sub = '二游 / 手游抽卡'; }
        else if (/高达/.test(vStr)) { cat = 'acg'; sub = '机甲 / 科幻 / 赛博'; }
      }
      const cnLabel = stdCn || bestCn || prettyWtag;
      const metaRegion = (Array.isArray(wmEntry) && typeof wmEntry[4] === 'string') ? wmEntry[4] : '';
      const metaFranchise = (Array.isArray(wmEntry) && typeof wmEntry[5] === 'string') ? wmEntry[5] : '';
      const fi = getFranchiseInfo(wb.wtag, metaFranchise);
      const obj = {
        wtag: wb.wtag, cnLabel, origLabel: prettyWtag, cat, sub, year,
        region: inferWorkRegion(wb.wtag, sub, metaRegion), era: getWorkEra(year),
        franchiseId: fi ? fi.id : '', franchiseLabel: fi ? fi.label : '',
        count: wb.indices.length, indices: wb.indices,
        searchStr: `${cnLabel} ${prettyWtag} ${wb.wtag} ${sub} ${year || ''} ${aliases.slice(0, 6).join(' ')} ${volList.join(' ')}`.toLowerCase(),
      };
      workCatalog.push(obj);
      workByTag.set(wb.wtag, obj);
    }
    if (!(await maybeYield())) return false;
    const labelFreq = new Map();
    for (const w of workCatalog) labelFreq.set(w.cnLabel, (labelFreq.get(w.cnLabel) || 0) + 1);
    for (const w of workCatalog) {
      if (labelFreq.get(w.cnLabel) > 1) {
        const readable = w.wtag.replace(/_/g, ' ').replace(/\b([a-z])/g, (_, ch) => ch.toUpperCase());
        w.cnLabel = readable.toLowerCase() === w.cnLabel.toLowerCase() ? `${w.cnLabel} (${w.wtag})` : `${w.cnLabel} · ${readable}`;
        w.searchStr = `${w.cnLabel} ${w.searchStr}`.toLowerCase();
      }
    }
    workCatalog.sort((a, b) => b.count - a.count || a.wtag.localeCompare(b.wtag));
    catCountsCache = { all: workCatalog.length, game: 0, acg: 0, other: 0 };
    for (let i = 0; i < workCatalog.length; i++) catCountsCache[workCatalog[i].cat] = (catCountsCache[workCatalog[i].cat] || 0) + 1;
    workFilterCacheKey = ''; workDisplayCacheKey = ''; workDisplayCacheItems = []; workFilterCacheList = [];
    return true;
  }

  async function buildIndexAsync(pack, skipDiy = false, sliceBudgetMs = 10) {
    if (!pack || !Array.isArray(pack.records) || pack.records.length < 4000) {
      buildIndex(pack || { version: 'empty', count: 0, volumes: [], records: [], outfits: [] }, skipDiy);
      return true;
    }
    const __biT0 = performance.now();
    const myVer = ++indexVersion;
    terminateScanWorker();
    let sliceClock = performance.now(), sliceCount = 1;
    const maybeYield = async () => {
      if (performance.now() - sliceClock >= sliceBudgetMs) {
        await new Promise((r) => setTimeout(r, 0));
        if (isDestroyed || myVer !== indexVersion) return false;
        sliceClock = performance.now();
        sliceCount++;
      }
      return !(isDestroyed || myVer !== indexVersion);
    };
    lastLoadedPackRef = pack;
    packMeta = {
      version: pack.version || 'unknown', count: pack.records.length,
      volumes: Array.isArray(pack.volumes) ? pack.volumes : [],
      scopeAliases: normalizeScopeAliasesMap(pack.scopeAliases),
      scopeAliasesMeta: normalizeScopeAliasesMeta(pack.scopeAliasesMeta),
    };
    scopeExtraCacheKey = ''; scopeExtraCacheMap = new Map();
    basePackWorkMeta = (pack.workMeta && typeof pack.workMeta === 'object') ? { ...pack.workMeta } : {};
    packWorkMeta = { ...basePackWorkMeta };
    basePackWorkTaxonomy = (pack.workTaxonomy && typeof pack.workTaxonomy === 'object') ? { ...pack.workTaxonomy } : {};
    basePackVariantNotes = (pack.variantNotes && typeof pack.variantNotes === 'object') ? { ...pack.variantNotes } : {};
    packWorkTaxonomy = { ...basePackWorkTaxonomy };
    taxonomyCompileCache.clear(); expandedPersonaKeys.clear();
    const baseRecs = pack.records;
    baseRecordCount = baseRecs.length;
    trackedOverriddenBaseIdxs = new Set();
    const hasDiyOvr = !skipDiy && cfg.diyOverrides && Object.keys(cfg.diyOverrides).length > 0;
    const hasDiyCust = !skipDiy && Array.isArray(cfg.diyCustomChars) && cfg.diyCustomChars.length > 0;
    if (hasDiyOvr || hasDiyCust) {
      records = baseRecs.slice();
      if (hasDiyOvr) {
        for (let i = 0; i < records.length; i++) {
          if ((i & 2047) === 2047 && !(await maybeYield())) return false;
          const r = records[i], origCid = computeCanonicalId(r), ov = cfg.diyOverrides[origCid];
          if (ov) {
            trackedOverriddenBaseIdxs.add(i);
            const ctag = (typeof r[6] === 'string' && r[6]) ? r[6] : extractCtag(r[3]);
            const wtag = (typeof r[7] === 'string' && r[7]) ? r[7] : extractWorkTag(r[3], packMeta.volumes[r[5] || 0] || '');
            const ovHas = typeof ov.content === 'string' && ov.content.trim().length > 0;
            const ovTr = ovHas ? extractCharTraits(ov.content) : (typeof r[9] === 'number' ? r[9] : 0);
            records[i] = [ov.name || r[0], Array.isArray(ov.keys) && ov.keys.length > 0 ? ov.keys : r[1], Array.isArray(ov.sec) ? ov.sec : r[2], ovHas ? ov.content : r[3], r[4] || 0, r[5] || 0, ctag, wtag, origCid, ovTr];
            if (ovHas) cachePutContent(i, ov.content);
          }
        }
      }
      if (hasDiyCust) {
        if (!packWorkMeta['diy_custom']) packWorkMeta['diy_custom'] = ['other', '我的 DIY 自建', 2026, '我的 DIY 自建'];
        for (let c = 0; c < cfg.diyCustomChars.length; c++) {
          const dc = cfg.diyCustomChars[c], wt = (dc.wtag || 'diy_custom').trim() || 'diy_custom';
          if (wt !== 'diy_custom' && dc.workCn && !packWorkMeta[wt]) packWorkMeta[wt] = ['other', '我的 DIY 自建', 2026, dc.workCn];
          const idxNew = records.length, origDiyCid = dc.cid || `diy_${c}::${normName(dc.name)}`, diyTxt = String(dc.content || '');
          const diyTraits = (typeof dc.traits === 'number' && dc.traits > 0) ? dc.traits : extractCharTraits(diyTxt);
          records.push([dc.name, Array.isArray(dc.keys) && dc.keys.length > 0 ? dc.keys : [dc.name], Array.isArray(dc.sec) ? dc.sec : [], diyTxt, 0, 0, String(origDiyCid).split('::')[0], wt, origDiyCid, diyTraits]);
          if (diyTxt) cachePutContent(idxNew, diyTxt);
        }
      }
    } else records = baseRecs;
    const skipMainBigram = (records.length >= 2000) && Boolean((topWin.Worker || (typeof Worker === 'function' ? Worker : null)) && (topWin.Blob || (typeof Blob === 'function' ? Blob : null)) && (topWin.URL || (typeof URL !== 'undefined' ? URL : null)) && typeof (topWin.URL || URL).createObjectURL === 'function');
    bigramMap = new Map(); shortList = []; mainBigramReleased = skipMainBigram;
    recordWorkTag = new Array(records.length); recordIds = new Array(records.length); recordTraits = new Int32Array(records.length);
    searchHaystack = []; searchHaystackBuilt = false; charFoldCacheKey = ''; charFoldCacheGroups = null;
    scanStamp = new Uint32Array(records.length); scanEpoch = 0; idToIdx = new Map();
    packOutfitTaxonomy = (pack.outfitTaxonomy && Array.isArray(pack.outfitTaxonomy.cats)) ? pack.outfitTaxonomy : null;
    outfitSubToCatName = new Map(); outfitSubToName = new Map();
    if (packOutfitTaxonomy) {
      for (const c of packOutfitTaxonomy.cats) for (const pair of (c.subs || [])) if (Array.isArray(pair) && pair[0]) { outfitSubToCatName.set(pair[0], c.name || ''); outfitSubToName.set(pair[0], pair[1] || ''); }
    }
    if (!(await maybeYield())) return false;
    if (!(await buildOutfitIndexAsync(Array.isArray(pack.outfits) ? pack.outfits : [], maybeYield))) return false;
    selectedOutfitOrigin = 'all';
    if (!(await maybeYield())) return false;
    let __traitsMissingCnt = 0;
    for (let i = 0; i < records.length; i++) {
      if ((i & 2047) === 2047 && !(await maybeYield())) return false;
      const rec = records[i], keys = rec[1], content = rec[3], volName = packMeta.volumes[rec[5] || 0] || '';
      if (typeof rec[9] === 'number' && rec[9] > 0) recordTraits[i] = rec[9];
      else if (typeof content === 'string' && content.length > 0) recordTraits[i] = extractCharTraits(content);
      else __traitsMissingCnt++;
      const cid = computeCanonicalId(rec);
      recordIds[i] = cid;
      if (!idToIdx.has(cid)) idToIdx.set(cid, i);
      recordWorkTag[i] = (typeof rec[7] === 'string' && rec[7]) ? rec[7] : extractWorkTag(content, volName);
      if (skipMainBigram || !Array.isArray(keys)) continue;
      let addedShort = false, bg0 = '', bg1 = '', bg2 = '', bg3 = '', bgExtra = null, bgCount = 0;
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j];
        if (typeof k !== 'string' || !k) continue;
        const kl = k.toLowerCase();
        if (kl.length === 1) { if (!addedShort) { shortList.push(i); addedShort = true; } }
        else {
          const bg = pickSmartBigram(kl);
          const dup = (bgCount > 0 && bg === bg0) || (bgCount > 1 && bg === bg1) || (bgCount > 2 && bg === bg2) || (bgCount > 3 && bg === bg3) || Boolean(bgExtra && bgExtra.has(bg));
          if (!dup) {
            if (bgCount === 0) bg0 = bg; else if (bgCount === 1) bg1 = bg; else if (bgCount === 2) bg2 = bg; else if (bgCount === 3) bg3 = bg; else { if (!bgExtra) bgExtra = new Set(); bgExtra.add(bg); }
            bgCount++;
            let arr = bigramMap.get(bg);
            if (!arr) { arr = []; bigramMap.set(bg, arr); }
            arr.push(i);
          }
        }
      }
    }
    const __biT1 = performance.now();
    if (!(await maybeYield())) return false;
    if (!(await syncUniqueNamesAndWorkCatalogAsync(maybeYield))) return false;
    if (selectedWorkTag && !workByTag.has(selectedWorkTag)) { selectedWorkTag = ''; selectedFacetIdx = 0; selectedFacetGroup = 'all'; worksViewMode = 'dir'; charPage = 1; }
    if (Array.isArray(cfg.legacyPinnedIndices) && cfg.legacyPinnedIndices.length > 0 && records.length > 0) {
      const migrated = new Set(cfg.pinnedIds);
      for (const oldIdx of cfg.legacyPinnedIndices) if (oldIdx >= 0 && oldIdx < recordIds.length && recordIds[oldIdx]) migrated.add(recordIds[oldIdx]);
      cfg.pinnedIds = Array.from(migrated); cfg.legacyPinnedIndices = []; saveCfg();
    }
    const __biT3 = performance.now();
    traitsHydrated = (__traitsMissingCnt === 0);
    perfStats.buildIndexMs = Number((__biT3 - __biT0).toFixed(1));
    perfStats.buildPhases = `切片×${sliceCount}(主循环${(__biT1 - __biT0).toFixed(0)}ms${skipMainBigram ? '·免2-gram' : ''}·服装懒索引 + 目录${(__biT3 - __biT1).toFixed(0)}ms)`;
    try { scanWorkerInitTimer = setTimeout(() => { scanWorkerInitTimer = null; initScanWorker(); }, 120); } catch {}
    return true;
  }

  function applyDiyIncrementalUpdate() {
    const basePack = lastLoadedPackRef;
    if (!basePack || !Array.isArray(basePack.records) || baseRecordCount === 0) {
      buildIndex(basePack || { version: 'diy-only', count: 0, volumes: [], records: [], workMeta: {}, outfits: [] });
      return { mode: 'full' };
    }
    const baseRecs = basePack.records;
    if (records === baseRecs) records = baseRecs.slice();
    packWorkMeta = { ...basePackWorkMeta };
    const nextOverridden = new Set(), upserts = [];
    for (const idx of trackedOverriddenBaseIdxs) {
      if (idx < 0 || idx >= baseRecordCount) continue;
      const origR = baseRecs[idx], origCid = computeCanonicalId(origR);
      if (!cfg.diyOverrides || !cfg.diyOverrides[origCid]) {
        records[idx] = origR;
        const volName = (packMeta && packMeta.volumes && packMeta.volumes[origR[5] || 0]) || '';
        const wtag = (typeof origR[7] === 'string' && origR[7]) ? origR[7] : extractWorkTag(origR[3], volName);
        const trait = (typeof origR[9] === 'number' && origR[9] > 0) ? origR[9] : (origR[3] ? extractCharTraits(origR[3]) : 0);
        recordWorkTag[idx] = wtag; recordIds[idx] = origCid;
        if (idx < recordTraits.length) recordTraits[idx] = trait;
        upserts.push({ idx, rec: [origR[0], origR[1], origR[2], origR[4] || 0, origR[5] || 0], wtag, cid: origCid, trait });
      }
    }
    if (cfg.diyOverrides && typeof cfg.diyOverrides === 'object') {
      for (const [ovCid, ov] of Object.entries(cfg.diyOverrides)) {
        if (!ov) continue;
        let idx = idToIdx.has(ovCid) ? idToIdx.get(ovCid) : -1;
        if (idx < 0 || idx >= baseRecordCount) {
          for (let i = 0; i < baseRecordCount; i++) if (computeCanonicalId(baseRecs[i]) === ovCid) { idx = i; break; }
        }
        if (idx < 0 || idx >= baseRecordCount) continue;
        nextOverridden.add(idx);
        const r = baseRecs[idx], volName = (packMeta && packMeta.volumes && packMeta.volumes[r[5] || 0]) || '';
        const ctag = (typeof r[6] === 'string' && r[6]) ? r[6] : extractCtag(r[3]);
        const wtag = (typeof r[7] === 'string' && r[7]) ? r[7] : extractWorkTag(r[3], volName);
        const ovHas = typeof ov.content === 'string' && ov.content.trim().length > 0;
        const ovTraits = ovHas ? extractCharTraits(ov.content) : ((typeof r[9] === 'number' && r[9] > 0) ? r[9] : (recordTraits[idx] || 0));
        const nextRow = [ov.name || r[0], Array.isArray(ov.keys) && ov.keys.length > 0 ? ov.keys : r[1], Array.isArray(ov.sec) ? ov.sec : r[2], ovHas ? ov.content : r[3], r[4] || 0, r[5] || 0, ctag, wtag, ovCid, ovTraits];
        records[idx] = nextRow; recordWorkTag[idx] = wtag; recordIds[idx] = ovCid;
        if (idx < recordTraits.length) recordTraits[idx] = ovTraits;
        if (ovHas) cachePutContent(idx, ov.content);
        upserts.push({ idx, rec: [nextRow[0], nextRow[1], nextRow[2], nextRow[4] || 0, nextRow[5] || 0], wtag, cid: ovCid, trait: ovTraits });
      }
    }
    trackedOverriddenBaseIdxs = nextOverridden;
    records.length = baseRecordCount; recordWorkTag.length = baseRecordCount; recordIds.length = baseRecordCount;
    const tailCustom = [];
    if (Array.isArray(cfg.diyCustomChars) && cfg.diyCustomChars.length > 0) {
      if (!packWorkMeta['diy_custom']) packWorkMeta['diy_custom'] = ['other', '我的 DIY 自建', 2026, '我的 DIY 自建'];
      for (let c = 0; c < cfg.diyCustomChars.length; c++) {
        const dc = cfg.diyCustomChars[c], wt = (dc.wtag || 'diy_custom').trim() || 'diy_custom';
        if (wt !== 'diy_custom' && dc.workCn && !packWorkMeta[wt]) packWorkMeta[wt] = ['other', '我的 DIY 自建', 2026, dc.workCn];
        const idxNew = records.length, origDiyCid = dc.cid || `diy_${c}::${normName(dc.name)}`, diyTxt = String(dc.content || '');
        const diyTraits = (typeof dc.traits === 'number' && dc.traits > 0) ? dc.traits : extractCharTraits(diyTxt);
        const row = [dc.name, Array.isArray(dc.keys) && dc.keys.length > 0 ? dc.keys : [dc.name], Array.isArray(dc.sec) ? dc.sec : [], diyTxt, 0, 0, String(origDiyCid).split('::')[0], wt, origDiyCid, diyTraits];
        records.push(row); recordWorkTag.push(wt); recordIds.push(origDiyCid);
        if (diyTxt) cachePutContent(idxNew, diyTxt);
        tailCustom.push({ rec: [row[0], row[1], row[2], 0, 0], wtag: wt, cid: origDiyCid, trait: diyTraits });
      }
    }
    const nextTraits = new Int32Array(records.length);
    nextTraits.set(recordTraits.subarray(0, Math.min(recordTraits.length, baseRecordCount)));
    for (let t = 0; t < tailCustom.length; t++) nextTraits[baseRecordCount + t] = tailCustom[t].trait || 0;
    recordTraits = nextTraits;
    if (scanStamp.length < records.length) { scanStamp = new Uint32Array(records.length); scanEpoch = 0; }
    idToIdx = new Map();
    for (let i = 0; i < recordIds.length; i++) if (!idToIdx.has(recordIds[i])) idToIdx.set(recordIds[i], i);
    searchHaystack = []; searchHaystackBuilt = false; charFoldCacheKey = ''; charFoldCacheGroups = null;
    scopeExtraCacheKey = ''; scopeExtraCacheMap = new Map();
    diyRevision++;
    syncUniqueNamesAndWorkCatalog();
    if (!mainBigramReleased) { bigramMap.clear(); shortList = []; ensureMainBigramIndex(); }
    const patched = typeof postWorkerDiyPatch === 'function' ? postWorkerDiyPatch({ baseCount: baseRecordCount, upserts, tailCustom }) : false;
    return { mode: patched ? 'worker-patch' : 'main-only', upserts: upserts.length, tailCustom: tailCustom.length };
  }

  async function hydrateTraitsFromChunksIfNeeded() {
    if (traitsHydrated || !isHotSplitMode || baseRecordCount === 0) return;
    if (traitsHydratePromise && traitsHydrateVer === indexVersion) { await traitsHydratePromise; return; }
    const myVer = indexVersion;
    const run = (async () => {
      let hadError = false;
      try {
        const needChunks = new Map();
        for (let i = 0; i < baseRecordCount; i++) {
          if (!recordTraits[i]) {
            const ref = resolveCharChunkRef(i);
            let ent = needChunks.get(ref.key);
            if (!ent) { ent = { base: ref.base, list: [] }; needChunks.set(ref.key, ent); }
            ent.list.push(i);
          }
        }
        if (needChunks.size === 0) { if (myVer === indexVersion && !isDestroyed) traitsHydrated = true; return; }
        const db = await openDB();
        if (!db.objectStoreNames.contains(DB_CHUNK_STORE)) { db.close(); return; }
        await new Promise((resolve) => {
          const tx = db.transaction(DB_CHUNK_STORE, 'readonly');
          const store = tx.objectStore(DB_CHUNK_STORE);
          let done = 0;
          const totalReqs = needChunks.size;
          const step = () => { if (++done >= totalReqs) { db.close(); resolve(); } };
          for (const [ckey, ent] of needChunks.entries()) {
            const req = store.get(ckey);
            req.onsuccess = () => {
              try {
                if (myVer === indexVersion && !isDestroyed) {
                  const arr = req.result ? (typeof req.result === 'string' ? JSON.parse(req.result) : req.result) : null;
                  if (!Array.isArray(arr)) hadError = true;
                  else {
                    for (let k = 0; k < ent.list.length; k++) {
                      const idx = ent.list[k], txt = arr[idx - ent.base];
                      if (!recordTraits[idx] && typeof txt === 'string') {
                        const mask = extractCharTraits(txt);
                        recordTraits[idx] = mask;
                        if (Array.isArray(records[idx]) && !(records[idx][9] > 0)) records[idx][9] = mask;
                      }
                    }
                  }
                }
              } catch { hadError = true; }
              step();
            };
            req.onerror = () => { hadError = true; step(); };
          }
        });
        if (myVer === indexVersion && !isDestroyed && !hadError) traitsHydrated = true;
      } catch { hadError = true; } finally {
        if (traitsHydratePromise === run) { traitsHydratePromise = null; traitsHydrateVer = -1; }
      }
    })();
    traitsHydratePromise = run; traitsHydrateVer = myVer;
    await run;
    if (!traitsHydrated && !isDestroyed && myVer !== indexVersion && isHotSplitMode && baseRecordCount > 0) {
      await hydrateTraitsFromChunksIfNeeded();
    }
  }
