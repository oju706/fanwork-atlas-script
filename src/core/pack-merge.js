  // ==================== 数据包归一化、增量合并与去重审计 (core/pack-merge.js) ====================
  // -------------------- 增量合并去重（支持标准酒馆世界书 JSON 与数据包 JSON） --------------------
  function normalizeImportedRecords(parsed, sourceName = '增量导入') {
    // 1. 紧凑数据包格式 { records: [...] }
    if (parsed && Array.isArray(parsed.records)) {
      return {
        volumes: Array.isArray(parsed.volumes) ? parsed.volumes : [sourceName],
        workMeta: (parsed.workMeta && typeof parsed.workMeta === 'object') ? parsed.workMeta : {},
        workTaxonomy: (parsed.workTaxonomy && typeof parsed.workTaxonomy === 'object') ? parsed.workTaxonomy : {},
        variantNotes: (parsed.variantNotes && typeof parsed.variantNotes === 'object') ? parsed.variantNotes : {},
        scopeAliases: normalizeScopeAliasesMap(parsed.scopeAliases),
        scopeAliasesMeta: normalizeScopeAliasesMeta(parsed.scopeAliasesMeta),
        outfitTaxonomy: (parsed.outfitTaxonomy && typeof parsed.outfitTaxonomy === 'object' && Array.isArray(parsed.outfitTaxonomy.cats)) ? parsed.outfitTaxonomy : null,
        records: parsed.records,
        outfits: Array.isArray(parsed.outfits) ? parsed.outfits : [],
      };
    }
    // 2. 标准 SillyTavern 世界书格式 { entries: { "0": {...}, ... } }
    if (parsed && parsed.entries && typeof parsed.entries === 'object') {
      const list = Array.isArray(parsed.entries)
        ? parsed.entries
        : Object.values(parsed.entries);
      const out = [];
      for (const e of list) {
        if (!e || e.disable) continue;
        const name = (e.comment || e.name || '').trim();
        const keys = Array.isArray(e.key) ? e.key.filter((k) => typeof k === 'string' && k.trim()) : [];
        const sec = Array.isArray(e.keysecondary) ? e.keysecondary.filter((k) => typeof k === 'string' && k.trim()) : [];
        const content = typeof e.content === 'string' ? e.content : '';
        if (!content || keys.length === 0) continue;
        let flags = 0;
        if (e.caseSensitive === true) flags |= 1;
        if (e.matchWholeWords === true) flags |= 2;
        const ctag = extractCtag(content);
        const wtag = RE_WORK.test(content) ? extractWorkTag(content, '') : '';
        const traits = extractCharTraits(content);
        out.push([name || keys[0], keys, sec, content, flags, 0, ctag, wtag, '', traits]);
      }
      return { volumes: [sourceName], records: out };
    }
    throw new Error('未识别的 JSON 格式（支持本脚本数据包 JSON 或标准酒馆世界书 JSON）');
  }

  function mergePackRecords(incoming, overwriteExisting = false, sourceRecords = null, basePackOverride = null) {
    const baseVolumes = (basePackOverride && Array.isArray(basePackOverride.volumes))
      ? [...basePackOverride.volumes]
      : (packMeta && Array.isArray(packMeta.volumes) ? [...packMeta.volumes] : []);
    const srcArr = (basePackOverride && Array.isArray(basePackOverride.records))
      ? basePackOverride.records
      : (Array.isArray(sourceRecords) ? sourceRecords : records);
    const baseRecords = srcArr.map((r) => [...r]);

    const cidToIdx = new Map();
    for (let i = 0; i < baseRecords.length; i++) {
      const cid = computeCanonicalId(baseRecords[i]);
      if (!cidToIdx.has(cid)) cidToIdx.set(cid, i);
    }

    const volMap = new Map();
    baseVolumes.forEach((v, idx) => volMap.set(v, idx));
    const ensureVolIdx = (vname) => {
      const vn = vname || '增量扩展';
      if (volMap.has(vn)) return volMap.get(vn);
      const next = baseVolumes.length;
      baseVolumes.push(vn);
      volMap.set(vn, next);
      return next;
    };

    let added = 0;
    let updated = 0;
    let skipped = 0;
    let rejected = 0;
    let riskyOneChar = 0;

    for (const rawRec of incoming.records) {
      const cleanName = String(rawRec[0] || '').trim();
      const cleanKeys = Array.from(new Set((Array.isArray(rawRec[1]) ? rawRec[1] : []).map((k) => String(k || '').trim()).filter(Boolean)));
      const cleanSec = Array.from(new Set((Array.isArray(rawRec[2]) ? rawRec[2] : []).map((k) => String(k || '').trim()).filter(Boolean)));
      const cleanContent = String(rawRec[3] || '').trim();

      if (!cleanContent || cleanKeys.length === 0 || cleanName.includes('目录说明')) {
        rejected++;
        continue;
      }
      if (cleanSec.length === 0 && cleanKeys.some((k) => k.length === 1)) {
        riskyOneChar++;
      }

      const srcVolName = (incoming.volumes && incoming.volumes[rawRec[5] || 0]) || '增量扩展';
      const ctag = (typeof rawRec[6] === 'string' && rawRec[6]) ? rawRec[6] : extractCtag(cleanContent);
      const wtag = (typeof rawRec[7] === 'string' && rawRec[7]) ? rawRec[7] : (RE_WORK.test(cleanContent) ? extractWorkTag(cleanContent, '') : '');
      const rawCid = (typeof rawRec[8] === 'string' && rawRec[8]) ? rawRec[8] : '';
      const traits = (typeof rawRec[9] === 'number' && rawRec[9] > 0) ? rawRec[9] : extractCharTraits(cleanContent);
      const newRec = [cleanName || cleanKeys[0], cleanKeys, cleanSec, cleanContent, rawRec[4] || 0, ensureVolIdx(srcVolName), ctag, wtag, rawCid, traits];
      const cid = computeCanonicalId(newRec);
      const existIdx = cidToIdx.has(cid) ? cidToIdx.get(cid) : -1;

      if (existIdx >= 0) {
        if (overwriteExisting) {
          baseRecords[existIdx] = newRec;
          updated++;
        } else {
          skipped++;
        }
      } else {
        const idx = baseRecords.length;
        baseRecords.push(newRec);
        cidToIdx.set(cid, idx);
        added++;
      }
    }

    // 同步合并去重服装区（按 otag::name）
    const srcOutfits = (basePackOverride && Array.isArray(basePackOverride.outfits)) ? basePackOverride.outfits : outfits;
    const baseOutfits = Array.isArray(srcOutfits) ? srcOutfits.map((o) => [...o]) : [];
    const oidMap = new Map();
    for (let i = 0; i < baseOutfits.length; i++) oidMap.set(computeOutfitId(baseOutfits[i]), i);
    if (Array.isArray(incoming.outfits)) {
      for (let i = 0; i < incoming.outfits.length; i++) {
        const incO = incoming.outfits[i];
        if (!Array.isArray(incO) || !incO[0]) continue;
        const oid = computeOutfitId(incO);
        if (oidMap.has(oid)) {
          if (overwriteExisting) baseOutfits[oidMap.get(oid)] = [...incO];
        } else {
          oidMap.set(oid, baseOutfits.length);
          baseOutfits.push([...incO]);
        }
      }
    }
    const mergedPack = {
      schemaVersion: PACK_SCHEMA_VERSION,
      idRule: 'ctag::name',
      version: `merged-${new Date().toISOString().slice(0, 10)}`,
      updatedAt: new Date().toISOString().slice(0, 10),
      count: baseRecords.length,
      volumes: baseVolumes,
      workMeta: (() => {
        const cleanWm = {};
        const srcWm = (basePackOverride && basePackOverride.workMeta)
          ? basePackOverride.workMeta
          : ((lastLoadedPackRef && lastLoadedPackRef.workMeta) ? lastLoadedPackRef.workMeta : basePackWorkMeta);
        for (const [wk, wv] of Object.entries(srcWm || {})) {
          if (wk !== 'diy_custom' && !wk.startsWith('diy_')) cleanWm[wk] = wv;
        }
        for (const [wk, wv] of Object.entries(incoming.workMeta || {})) {
          if (wk !== 'diy_custom' && !wk.startsWith('diy_')) cleanWm[wk] = wv;
        }
        return cleanWm;
      })(),
      workTaxonomy: {
          ...((basePackOverride && basePackOverride.workTaxonomy) || (lastLoadedPackRef && lastLoadedPackRef.workTaxonomy) || basePackWorkTaxonomy || {}),
          ...((incoming && incoming.workTaxonomy) || {}),
        },
        variantNotes: {
          ...((basePackOverride && basePackOverride.variantNotes) || (lastLoadedPackRef && lastLoadedPackRef.variantNotes) || basePackVariantNotes || {}),
          ...((incoming && incoming.variantNotes) || {}),
        },
      scopeAliases: mergeScopeAliasesMaps(
        (basePackOverride && basePackOverride.scopeAliases) || (lastLoadedPackRef && lastLoadedPackRef.scopeAliases) || (packMeta && packMeta.scopeAliases) || {},
        (incoming && incoming.scopeAliases) || {}
      ),
      scopeAliasesMeta: normalizeScopeAliasesMeta(
        (incoming && incoming.scopeAliasesMeta) ||
        (basePackOverride && basePackOverride.scopeAliasesMeta) ||
        (lastLoadedPackRef && lastLoadedPackRef.scopeAliasesMeta) ||
        (packMeta && packMeta.scopeAliasesMeta) ||
        null
      ),
      outfitTaxonomy: (incoming && incoming.outfitTaxonomy && Array.isArray(incoming.outfitTaxonomy.cats))
        ? incoming.outfitTaxonomy
        : ((basePackOverride && basePackOverride.outfitTaxonomy && Array.isArray(basePackOverride.outfitTaxonomy.cats))
          ? basePackOverride.outfitTaxonomy
          : (packOutfitTaxonomy || null)),
      records: baseRecords,
      outfits: baseOutfits,
      outfitsCount: baseOutfits.length,
    };

    return { mergedPack, added, updated, skipped, rejected, riskyOneChar };
  }

  function deduplicateCurrentRecords(sourceRecords = null, sourceOutfits = null) {
    const srcArr = Array.isArray(sourceRecords) ? sourceRecords : records;
    const byId = new Map();
    const order = [];
    let removed = 0;
    for (const rec of srcArr) {
      const cid = computeCanonicalId(rec);
      if (byId.has(cid)) {
        removed++;
        const prev = byId.get(cid);
        const [winner, loser] = recordRichness(rec) > recordRichness(prev) ? [rec, prev] : [prev, rec];
        const mKeys = Array.from(new Set([...(winner[1] || []), ...(loser[1] || [])]));
        const mSec = Array.from(new Set([...(winner[2] || []), ...(loser[2] || [])]));
        const wTxt = String(winner[3] || '');
        const lTxt = String(loser[3] || '');
        const ctag = (typeof winner[6] === 'string' && winner[6]) ? winner[6] : ((typeof loser[6] === 'string' && loser[6]) ? loser[6] : extractCtag(wTxt || lTxt));
        const wtag = (typeof winner[7] === 'string' && winner[7]) ? winner[7] : ((typeof loser[7] === 'string' && loser[7]) ? loser[7] : (RE_WORK.test(wTxt) ? extractWorkTag(wTxt, '') : ''));
        const rawCid = (typeof winner[8] === 'string' && winner[8]) ? winner[8] : ((typeof loser[8] === 'string' && loser[8]) ? loser[8] : '');
        const traits = (typeof winner[9] === 'number' && winner[9] > 0)
          ? winner[9]
          : ((typeof loser[9] === 'number' && loser[9] > 0) ? loser[9] : extractCharTraits(wTxt || lTxt));
        byId.set(cid, [winner[0], mKeys, mSec, winner[3], winner[4], winner[5], ctag, wtag, rawCid, traits]);
      } else {
        byId.set(cid, rec);
        order.push(cid);
      }
    }
    const clean = order.map((cid) => byId.get(cid));
    return {
      removed,
      cleanPack: {
        schemaVersion: PACK_SCHEMA_VERSION,
        idRule: 'ctag::name',
        version: `dedup-${new Date().toISOString().slice(0, 10)}`,
        updatedAt: new Date().toISOString().slice(0, 10),
        count: clean.length,
        volumes: (packMeta && packMeta.volumes) || [],
        workMeta: { ...(basePackWorkMeta || {}) },
        workTaxonomy: { ...(basePackWorkTaxonomy || {}) },
        variantNotes: { ...(basePackVariantNotes || {}) },
        scopeAliases: mergeScopeAliasesMaps((packMeta && packMeta.scopeAliases) || {}, null),
        scopeAliasesMeta: normalizeScopeAliasesMeta(packMeta && packMeta.scopeAliasesMeta),
        outfitTaxonomy: packOutfitTaxonomy || null,
        records: clean,
        outfits: Array.isArray(sourceOutfits) ? sourceOutfits : outfits,
      },
    };
  }

