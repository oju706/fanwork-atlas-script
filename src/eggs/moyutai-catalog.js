  // ==================== 摸鱼台云端彩蛋轻量目录头、分片按需补水与离线词典同步 (eggs/moyutai-catalog.js) ====================
  async function moyutaiRefreshEggManifestCount(force = false) {
    if (moyutaiRuntime.eggCountLoaded && !force) return moyutaiRuntime.eggTotalCount;
    let sum = 0;
    try {
      const manifests = await eggIdbGetAllManifests();
      for (const mf of manifests.values()) {
        sum += Math.max(0, Number(mf && mf.count) || 0);
      }
    } catch {}
    moyutaiRuntime.eggTotalCount = moyutaiRuntime.eggCatalogLoaded ? moyutaiRuntime.eggCatalog.length : sum;
    moyutaiRuntime.eggCountLoaded = true;
    return moyutaiRuntime.eggTotalCount;
  }

  async function moyutaiLoadEggCatalog(force) {
    if (moyutaiRuntime.eggCatalogLoaded && !force) return moyutaiRuntime.eggCatalog;
    if (moyutaiRuntime.eggCatalogLoading && !force) return moyutaiRuntime.eggCatalogLoading;
    const job = (async () => {
      const list = [];
      let sliceT0 = performance.now();
      try {
        const manifests = await eggIdbGetAllManifests();
        for (const mf of manifests.values()) {
          for (let i = 0; i < (mf.shards || []).length; i++) {
            const rows = await eggIdbGetShard(mf.packId, i);
            for (let rIdx = 0; rIdx < rows.length; rIdx++) {
              const row = rows[rIdx];
              if (eggIsValidEntryRow(row)) {
                list.push(typeof eggRowToHeader === 'function' ? eggRowToHeader(mf, row, i, rIdx) : eggRowToObj(mf, row));
              }
            }
            if (performance.now() - sliceT0 >= 10) {
              await new Promise((r) => setTimeout(r, 0));
              if (typeof isDestroyed !== 'undefined' && isDestroyed) break;
              sliceT0 = performance.now();
            }
          }
        }
      } catch {} finally {
        if (typeof clearEggShardCache === 'function') clearEggShardCache();
      }
      moyutaiRuntime.eggCatalog = list;
      moyutaiRuntime.eggTotalCount = list.length;
      moyutaiRuntime.eggCountLoaded = true;
      moyutaiRuntime.eggCatalogLoaded = true;
      moyutaiRuntime.eggCatalogLoading = null;
      return list;
    })();
    moyutaiRuntime.eggCatalogLoading = job;
    return job;
  }

  async function moyutaiResolveEggEntry(item) {
    if (!item || !item._headerOnly) return item;
    try {
      const manifests = await eggIdbGetAllManifests();
      const mf = manifests.get(item.packId);
      if (!mf) return item;
      const rows = await eggIdbGetShard(item.packId, Number(item._shardIdx) || 0);
      let row = rows[Number(item._rowIdx) || 0];
      if (!Array.isArray(row) || String(row[0]) !== String(item.id)) {
        row = rows.find((r) => Array.isArray(r) && String(r[0]) === String(item.id));
      }
      if (row && eggIsValidEntryRow(row)) return eggRowToObj(mf, row);
    } catch {}
    return item;
  }

  async function moyutaiSearchEggsDeepAsync(rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (q.length < 2) {
      moyutaiRuntime.eggDeepMatchQuery = '';
      moyutaiRuntime.eggDeepMatchKeys = null;
      return null;
    }
    if (moyutaiRuntime.eggDeepMatchQuery === q && moyutaiRuntime.eggDeepMatchKeys) {
      return moyutaiRuntime.eggDeepMatchKeys;
    }
    const seq = ++moyutaiRuntime.eggDeepSearchSeq;
    const hitKeys = new Set();
    let sliceT0 = performance.now();
    try {
      const manifests = await eggIdbGetAllManifests();
      for (const mf of manifests.values()) {
        for (let i = 0; i < (mf.shards || []).length; i++) {
          if (seq !== moyutaiRuntime.eggDeepSearchSeq || (typeof isDestroyed !== 'undefined' && isDestroyed)) return null;
          const rows = await eggIdbGetShard(mf.packId, i);
          for (let rIdx = 0; rIdx < rows.length; rIdx++) {
            const r = rows[rIdx];
            if (!Array.isArray(r)) continue;
            const tagsStr = String(r[6] || '');
            const slotsStr = Array.isArray(r[7]) ? r[7].join(' ') : '';
            const noteStr = typeof r[12] === 'string' ? r[12] : '';
            if (
              (tagsStr && tagsStr.toLowerCase().includes(q)) ||
              (slotsStr && slotsStr.toLowerCase().includes(q)) ||
              (noteStr && noteStr.toLowerCase().includes(q))
            ) {
              hitKeys.add(`${mf.packId}::${r[0]}`);
            }
          }
          if (performance.now() - sliceT0 >= 10) {
            await new Promise((res) => setTimeout(res, 0));
            sliceT0 = performance.now();
          }
        }
      }
    } catch {} finally {
      if (typeof clearEggShardCache === 'function') clearEggShardCache();
    }
    if (seq !== moyutaiRuntime.eggDeepSearchSeq) return null;
    moyutaiRuntime.eggDeepMatchQuery = q;
    moyutaiRuntime.eggDeepMatchKeys = hitKeys;
    return hitKeys;
  }


  function moyutaiLoadDictionaries(forceRefresh) {
    if (forceRefresh && typeof tagZhSyncCloudBundle === 'function') {
      return tagZhSyncCloudBundle().catch(() => null);
    }
    return Promise.all([tagZhEnsureLoaded(forceRefresh), tagBankEnsureLoaded(forceRefresh)]);
  }

  function moyutaiDictionarySummary() {
    const dict = tagZhGetStatus();
    const bank = tagBankGetStatus();
    const dictionary = dict.ready ? dict.count.toLocaleString() + ' 条中英释义' : '中英词典待同步';
    const categories = bank.ready ? bank.count.toLocaleString() + ' 条分类标签' : '分类标签库待同步';
    return dictionary + ' · ' + categories;
  }

  function moyutaiDictionaryErrors() {
    const dictError = tagZhGetStatus().error;
    const bankError = tagBankGetStatus().error;
    return [dictError && '中英词典：' + dictError, bankError && '分类标签库：' + bankError].filter(Boolean).join('；');
  }

  function moyutaiRefreshDictionaryUi() {
    const pane = topDoc.getElementById('fg_pane_moyutai');
    if (!pane) return;
    const busy = moyutaiRuntime.dictionaryBusy || moyutaiRuntime.syncingAll;
    const button = pane.querySelector('#fg_m_dictionary');
    if (button) button.title = moyutaiDictionarySummary();
    const status = pane.querySelector('#fg_m_dict_status');
    if (status) status.textContent = moyutaiRuntime.dictionaryMessage || moyutaiDictionarySummary();
    const error = pane.querySelector('#fg_m_dict_error');
    if (error) error.textContent = busy ? '' : moyutaiDictionaryErrors();
    const cats = pane.querySelector('#fg_m_tb_cats');
    if (cats) cats.innerHTML = moyutaiRenderDictionaryCategories();
    const results = pane.querySelector('#fg_m_tb_list');
    if (results) results.innerHTML = moyutaiRenderDictionaryResults();
    for (const el of pane.querySelectorAll('#fg_m_sync_dict_only, #fg_m_import_dict_btn, #fg_m_sync_all')) {
      el.disabled = busy;
    }
    moyutaiRefreshInputPreviews();
  }

  async function moyutaiSyncDictionaryOnly() {
    if (moyutaiRuntime.dictionaryBusy || moyutaiRuntime.syncingAll) return;
    moyutaiRuntime.dictionaryBusy = true;
    moyutaiRuntime.dictionaryMessage = '正在从云端同步词典和分类标签库…';
    moyutaiRefreshDictionaryUi();
    try {
      await moyutaiLoadDictionaries(true);
    } finally {
      moyutaiRuntime.dictionaryBusy = false;
      moyutaiRuntime.dictionaryMessage = '';
      moyutaiRefreshDictionaryUi();
    }
  }

  async function moyutaiImportDictionaryFiles(files) {
    if (!files.length || moyutaiRuntime.dictionaryBusy || moyutaiRuntime.syncingAll) return;
    moyutaiRuntime.dictionaryBusy = true;
    moyutaiRuntime.dictionaryMessage = '正在导入词库…';
    moyutaiRefreshDictionaryUi();
    const messages = [];
    let failed = false;
    try {
      for (const file of files) {
        try {
          const result = await tagZhImportFile(file);
          messages.push('已导入' + result.label + ' ' + result.count.toLocaleString() + ' 条'
            + (result.saved ? '' : '（仅当前页面可用，浏览器未保存）'));
        } catch (err) {
          failed = true;
          messages.push(file.name + ' 导入失败：' + (err.message || err));
        }
      }
    } finally {
      moyutaiRuntime.dictionaryBusy = false;
      moyutaiRuntime.dictionaryMessage = messages.join('；');
      moyutaiRefreshDictionaryUi();
      if (messages.length) showToast(moyutaiRuntime.dictionaryMessage, failed);
    }
  }

  async function moyutaiSyncAllCloudPacksAndDict() {
    if (moyutaiRuntime.syncingAll || moyutaiRuntime.dictionaryBusy) return;
    moyutaiRuntime.syncingAll = true;
    moyutaiRuntime.syncProgressText = '正在同步词典和分类标签库…';
    moyutaiRuntime.dictionaryMessage = '';
    renderMoyutaiTab();
    try {
      await moyutaiLoadDictionaries(true);
      const packs = await eggFetchCloudIndex();
      if (!packs.length) throw new Error('云端索引没有可用彩蛋包');
      const local = await eggIdbGetAllManifests();
      const failed = [];
      for (const pack of packs) {
        if (pack.version && local.get(pack.packId)?.version === pack.version) continue;
        moyutaiRuntime.syncProgressText = '同步彩蛋 · ' + pack.name;
        const progress = topDoc.getElementById('fg_m_sync_progress');
        if (progress) progress.textContent = moyutaiRuntime.syncProgressText;
        try {
          await eggImportFromCloudUrl(pack.manifestUrl);
        } catch (err) {
          failed.push(pack.name + '：' + (err.message || err));
        }
      }
      await moyutaiLoadEggCatalog(true);
      const warnings = [moyutaiDictionaryErrors(), ...failed].filter(Boolean);
      showToast(warnings.length ? warnings.join('；') : '词典已就绪 · 彩蛋 ' + moyutaiRuntime.eggCatalog.length.toLocaleString() + ' 条', warnings.length > 0);
    } catch (err) {
      showToast('同步失败：' + (err.message || err), true);
    } finally {
      moyutaiRuntime.syncingAll = false;
      moyutaiRuntime.syncProgressText = '';
      renderMoyutaiTab();
    }
  }
