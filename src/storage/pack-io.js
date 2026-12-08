  // ==================== 本地数据包导入、合并、回滚与导出 (storage/pack-io.js) ====================
  // -------------------- 文件导入 / 增量合并 / 导出 --------------------
  async function readJsonFromFile(file, onStatus) {
    onStatus('正在读取文件...');
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let jsonText = '';
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') {
        throw new Error('当前环境不支持自动解压 .gz，请先解压为 .json');
      }
      onStatus('正在解压 Gzip...');
      const ds = new DecompressionStream('gzip');
      const stream = new Blob([bytes]).stream().pipeThrough(ds);
      jsonText = await new Response(stream).text();
    } else {
      jsonText = new TextDecoder('utf-8').decode(bytes);
    }
    return JSON.parse(jsonText);
  }

  function getCurrentPackSnapshot() {
    const baseRecs = records.slice(0, baseRecordCount);
    return {
      schemaVersion: PACK_SCHEMA_VERSION,
      idRule: 'ctag::name',
      version: (packMeta && packMeta.version) || `snap-${new Date().toISOString().slice(0, 10)}`,
      updatedAt: new Date().toISOString().slice(0, 10),
      count: baseRecs.length,
      volumes: (packMeta && packMeta.volumes) || [],
      workMeta: { ...(basePackWorkMeta || {}) },
      workTaxonomy: { ...(basePackWorkTaxonomy || {}) },
      variantNotes: { ...(basePackVariantNotes || {}) },
      scopeAliases: mergeScopeAliasesMaps((packMeta && packMeta.scopeAliases) || {}, null),
      scopeAliasesMeta: normalizeScopeAliasesMeta(packMeta && packMeta.scopeAliasesMeta),
      outfitTaxonomy: packOutfitTaxonomy || null,
      records: baseRecs,
      outfits,
    };
  }

  async function getFullPackSnapshotAsync() {
    const fullRecs = await hydrateFullRecordsForExport();
    const fullOutfits = await hydrateAllOutfitsAsync(true);
    return { ...getCurrentPackSnapshot(), records: fullRecs, outfits: fullOutfits, hotSplit: false, outfitHotSplit: false };
  }

  function importFullPack(file, onStatus) { return withImportLock(async () => {
    const parsed = await readJsonFromFile(file, onStatus);
    const normalized = normalizeImportedRecords(parsed, file.name.replace(/\.json(\.gz)?$/i, ''));
    if (normalized.records.length === 0) {
      throw new Error('导入文件有效角色为 0（已拒绝空包覆盖本地旧库）');
    }
    const emptyImpIdx = normalized.records.findIndex((r) => !Array.isArray(r) || typeof r[3] !== 'string' || !r[3].trim());
    if (emptyImpIdx >= 0) {
      throw new Error(`导入文件存在空正文记录（第 ${emptyImpIdx + 1} 条，已拒绝覆盖）`);
    }
    let prevSnap = null;
    let fullSnapReadFailed = false;
    if (baseRecordCount > 0) {
      try { prevSnap = await getFullPackSnapshotAsync(); } catch { prevSnap = null; fullSnapReadFailed = true; }
    }
    const pack = {
      schemaVersion: PACK_SCHEMA_VERSION,
      idRule: 'ctag::name',
      version: parsed.version || `import-${new Date().toISOString().slice(0, 10)}`,
      updatedAt: new Date().toISOString().slice(0, 10),
      count: normalized.records.length,
      volumes: normalized.volumes,
      workMeta: (parsed && parsed.workMeta && typeof parsed.workMeta === 'object') ? parsed.workMeta : {},
      workTaxonomy: (parsed && parsed.workTaxonomy && typeof parsed.workTaxonomy === 'object') ? parsed.workTaxonomy : {},
      variantNotes: (parsed && parsed.variantNotes && typeof parsed.variantNotes === 'object') ? parsed.variantNotes : {},
      scopeAliases: normalizeScopeAliasesMap(normalized.scopeAliases || (parsed && parsed.scopeAliases)),
      scopeAliasesMeta: normalizeScopeAliasesMeta(normalized.scopeAliasesMeta || (parsed && parsed.scopeAliasesMeta)),
      outfitTaxonomy: normalized.outfitTaxonomy || ((parsed && parsed.outfitTaxonomy && Array.isArray(parsed.outfitTaxonomy.cats)) ? parsed.outfitTaxonomy : null),
      records: normalized.records,
      outfits: Array.isArray(parsed && parsed.outfits) ? parsed.outfits : [],
    };
    onStatus(`正在写入 IndexedDB（${pack.count.toLocaleString()} 人）...`);
    await savePackToDB(pack);
    let backupSaved = false;
    if (prevSnap) {
      try { await saveBackupToDB(prevSnap); backupSaved = true; } catch { hasBackup = false; }
    }
    buildIndex(pack);
    const wmCnt = Object.keys(packWorkMeta || {}).length;
    const snapNote = prevSnap ? (backupSaved ? '，已留存回滚快照' : '，⚠️回滚快照写入失败') : (fullSnapReadFailed ? '，⚠️旧库分片读取失败未留存回滚快照' : '');
    onStatus(`导入完成：${records.length.toLocaleString()} 人 / ${workCatalog.length.toLocaleString()} 部作品（官译与年份表 ${wmCnt.toLocaleString()} 条${snapNote}）`);
    await runSync(true, '覆盖导入全库');
  }); }

  function importMergePack(file, overwriteExisting, onStatus) { return withImportLock(async () => {
    const parsed = await readJsonFromFile(file, onStatus);
    const normalized = normalizeImportedRecords(parsed, file.name.replace(/\.json(\.gz)?$/i, ''));
    onStatus('正在回填本地分片正文以防合并丢失...');
    const prevSnap = baseRecordCount > 0 ? await getFullPackSnapshotAsync() : null;
    const hydratedBeforeMerge = prevSnap ? prevSnap.records : [];
    onStatus(`正在按稳定主键(ctag::name)去重合并...`);
    const { mergedPack, added, updated, skipped, rejected, riskyOneChar } = mergePackRecords(normalized, overwriteExisting, hydratedBeforeMerge, prevSnap);
    await savePackToDB(mergedPack);
    let mergeBackupFailed = false;
    if (prevSnap) {
      try { await saveBackupToDB(prevSnap); } catch { hasBackup = false; mergeBackupFailed = true; }
    }
    buildIndex(mergedPack);
    const riskNote = riskyOneChar > 0 ? ` · ⚠️含${riskyOneChar}条单字裸词` : '';
    const bakNote = mergeBackupFailed ? ' · ⚠️回滚快照写入失败' : '';
    const msg = `合并完成：新增 ${added} · 更新 ${updated} · 跳过重复 ${skipped} · 拦截无效 ${rejected}${riskNote}${bakNote}（总计 ${records.length.toLocaleString()} 人）`;
    onStatus(msg);
    showToast(`🟢 ${msg}`);
    await runSync(true, '增量合并扩展');
  }); }

  function rollbackLastImport(onStatus) { return withImportLock(async () => {
    const shardedRolled = await rollbackShardedMetaInDB();
    if (shardedRolled) {
      buildIndex(shardedRolled);
      const msg = `已秒级回滚到上次分片快照：${records.length.toLocaleString()} 人 / ${outfits.length.toLocaleString()} 服装`;
      onStatus(msg);
      showToast(`↩️ ${msg}`);
      await runSync(true, '回滚分片快照');
      return;
    }
    const snap = await loadBackupFromDB();
    if (!snap || !Array.isArray(snap.records) || snap.records.length === 0) {
      throw new Error('当前没有可撤销的备份快照');
    }
    await savePackToDB(snap);
    await clearLegacyBackupInDB();
    buildIndex(snap);
    const msg = `已回滚到上次快照：${records.length.toLocaleString()} 人 / ${workCatalog.length.toLocaleString()} 部作品`;
    onStatus(msg);
    showToast(`↩️ ${msg}`);
    await runSync(true, '回滚词库快照');
  }); }

  function exportCurrentPack() { return withImportLock(async () => {
    if (baseRecordCount === 0) {
      showToast('当前本地底库为空，无法导出', true);
      return;
    }
    try {
      const pack = await getFullPackSnapshotAsync();
      const fullRecs = pack.records;
      const blob = new Blob([JSON.stringify(pack)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = topDoc.createElement('a');
      a.href = url;
      a.download = `同人图鉴_${fullRecs.length}人全库备份.json`;
      topDoc.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1000);
      showToast(`📤 已导出 ${fullRecs.length.toLocaleString()} 人全库备份`);
    } catch (err) {
      showToast(`导出失败：${err && err.message ? err.message : String(err)}`, true);
    }
  }); }

