  // ==================== DIY 词库覆盖修改与自建 OC 角色弹窗编辑器 (ui/diy-editor.js) ====================
  function setupDiyEditor(modal) {
    // -------------------- DIY 词库编辑与自建角色弹窗逻辑 --------------------
    let diyEditMode = 'new';
    let diyTargetCid = '';
    let diyTargetIdx = -1;
    let diyContentLoading = false;
    let diyLoadSeq = 0;
    const diyOv = modal.querySelector('#fg_diy_overlay');
    const diyTitle = modal.querySelector('#fg_diy_title');
    const diyNameEl = modal.querySelector('#fg_diy_name');
    const diyWorkWrap = modal.querySelector('#fg_diy_work_wrap');
    const diyWorkEl = modal.querySelector('#fg_diy_work');
    const diyKeysEl = modal.querySelector('#fg_diy_keys');
    const diySecEl = modal.querySelector('#fg_diy_sec');
    const diyContentEl = modal.querySelector('#fg_diy_content');
    const diyResetBtn = modal.querySelector('#fg_diy_reset');
    const closeDiy = () => { if (diyOv) diyOv.style.display = 'none'; OverlayStack.remove('diy-editor'); };
    const splitCsv = (s) => String(s || '').split(/[,，\n]+/).map((x) => x.trim()).filter(Boolean);

    openDiyEditor = async (idx = -1) => {
      if (!diyOv) return;
      if (idx >= 0 && records[idx]) {
        const rec = records[idx];
        const cid = recordIds[idx];
        diyTargetIdx = idx;
        diyTargetCid = cid;
        const customIdx = (cfg.diyCustomChars || []).findIndex((c) => c.cid === cid);
        diyEditMode = customIdx >= 0 ? 'custom' : 'override';
        if (diyTitle) diyTitle.textContent = customIdx >= 0 ? `✏️ 编辑自建角色：${rec[0]}` : `✏️ DIY 修改角色：${rec[0]}`;
        if (diyWorkWrap) diyWorkWrap.style.display = customIdx >= 0 ? 'flex' : 'none';
        if (diyWorkEl) diyWorkEl.value = customIdx >= 0 ? (cfg.diyCustomChars[customIdx].workCn || '我的 DIY 自建') : '';
        if (diyNameEl) diyNameEl.value = String(rec[0] || '');
        if (diyKeysEl) diyKeysEl.value = (Array.isArray(rec[1]) ? rec[1] : []).join(', ');
        if (diySecEl) diySecEl.value = (Array.isArray(rec[2]) ? rec[2] : []).join(', ');
        if (diyResetBtn) {
          const hasOv = Boolean(cfg.diyOverrides && cfg.diyOverrides[cid]);
          diyResetBtn.style.display = (customIdx >= 0 || hasOv) ? 'inline-block' : 'none';
          diyResetBtn.textContent = customIdx >= 0 ? '🗑 删除此自建角色' : '↩ 恢复原版';
        }
        const saveBtnEl = modal.querySelector('#fg_diy_save');
        const seq = ++diyLoadSeq;
        diyContentLoading = true;
        if (saveBtnEl) { saveBtnEl.disabled = true; saveBtnEl.textContent = '读取正文中...'; }
        if (diyContentEl) { diyContentEl.disabled = true; diyContentEl.value = ''; diyContentEl.placeholder = '正在从本地分片读取角色正文...'; }
        diyOv.style.display = 'flex';
        OverlayStack.push('diy-editor', closeDiy, () => Boolean(diyOv && diyOv.style.display !== 'none'));
        const cm = await fetchCharContentsByIndices([idx]);
        if (seq !== diyLoadSeq) return;
        diyContentLoading = false;
        if (diyContentEl) { diyContentEl.disabled = false; diyContentEl.value = cm.get(idx) || String(rec[3] || ''); }
        if (saveBtnEl) { saveBtnEl.disabled = false; saveBtnEl.textContent = '💾 保存并立即生效'; }
      } else {
        diyLoadSeq++;
        diyContentLoading = false;
        const saveBtnEl = modal.querySelector('#fg_diy_save');
        if (saveBtnEl) { saveBtnEl.disabled = false; saveBtnEl.textContent = '💾 保存并立即生效'; }
        if (diyContentEl) diyContentEl.disabled = false;
        diyEditMode = 'new';
        diyTargetIdx = -1;
        diyTargetCid = '';
        if (diyTitle) diyTitle.textContent = '＋ 新建 DIY 自定义角色 / OC';
        if (diyWorkWrap) diyWorkWrap.style.display = 'flex';
        if (diyWorkEl) diyWorkEl.value = '我的 DIY 自建';
        if (diyNameEl) diyNameEl.value = '';
        if (diyKeysEl) diyKeysEl.value = '';
        if (diySecEl) diySecEl.value = '';
        if (diyContentEl) diyContentEl.value = '';
        if (diyResetBtn) diyResetBtn.style.display = 'none';
        diyOv.style.display = 'flex';
        OverlayStack.push('diy-editor', closeDiy, () => Boolean(diyOv && diyOv.style.display !== 'none'));
      }
    };

    modal.querySelector('#fg_diy_new_btn')?.addEventListener('click', () => openDiyEditor(-1));
    modal.querySelector('#fg_diy_close')?.addEventListener('click', closeDiy);
    modal.querySelector('#fg_diy_cancel')?.addEventListener('click', closeDiy);
    modal.querySelector('#fg_diy_save')?.addEventListener('click', () => {
      if (diyContentLoading) { showToast('角色正文仍在读取中，请稍候片刻再保存', true); return; }
      const name = (diyNameEl ? diyNameEl.value : '').trim();
      if (!name) { showToast('请填写角色显示名', true); return; }
      const keys = splitCsv(diyKeysEl ? diyKeysEl.value : '');
      const sec = splitCsv(diySecEl ? diySecEl.value : '');
      const content = (diyContentEl ? diyContentEl.value : '').trim();
      const finalKeys = keys.length > 0 ? keys : [name];
      let prevOv = undefined;
      let hasPrevOv = false;
      let prevCustomIdx = -1;
      let prevCustomObj = null;
      if (diyEditMode === 'override' && diyTargetCid) {
        if (!cfg.diyOverrides || typeof cfg.diyOverrides !== 'object') cfg.diyOverrides = {};
        hasPrevOv = Object.prototype.hasOwnProperty.call(cfg.diyOverrides, diyTargetCid);
        prevOv = hasPrevOv ? cfg.diyOverrides[diyTargetCid] : undefined;
        cfg.diyOverrides[diyTargetCid] = { name, keys: finalKeys, sec, content };
      } else if (diyEditMode === 'custom' && diyTargetCid) {
        const workCn = (diyWorkEl ? diyWorkEl.value : '').trim() || '我的 DIY 自建';
        prevCustomIdx = (cfg.diyCustomChars || []).findIndex((c) => c.cid === diyTargetCid);
        if (prevCustomIdx >= 0) {
          prevCustomObj = cfg.diyCustomChars[prevCustomIdx];
          cfg.diyCustomChars[prevCustomIdx] = { ...prevCustomObj, name, workCn, keys: finalKeys, sec, content };
        }
      } else {
        const workCn = (diyWorkEl ? diyWorkEl.value : '').trim() || '我的 DIY 自建';
        const wtag = workCn === '我的 DIY 自建' ? 'diy_custom' : `diy_${normName(workCn) || 'custom'}`;
        const cid = `diy_${Date.now().toString(36)}::${normName(name)}`;
        const finalContent = content || `${name}，角色的tag是${normName(name)}，作品名是${wtag}。`;
        if (!Array.isArray(cfg.diyCustomChars)) cfg.diyCustomChars = [];
        cfg.diyCustomChars.push({ cid, name, workCn, wtag, keys: finalKeys, sec, content: finalContent });
      }
      if (!saveCfg()) {
        if (diyEditMode === 'override' && diyTargetCid && cfg.diyOverrides) {
          if (hasPrevOv) cfg.diyOverrides[diyTargetCid] = prevOv;
          else delete cfg.diyOverrides[diyTargetCid];
        } else if (diyEditMode === 'custom' && prevCustomIdx >= 0 && prevCustomObj) {
          cfg.diyCustomChars[prevCustomIdx] = prevCustomObj;
        } else if (diyEditMode === 'new' && Array.isArray(cfg.diyCustomChars)) {
          cfg.diyCustomChars.pop();
        }
        showToast('本地存储空间已满，DIY 保存失败（已保留原有配置）', true);
        return;
      }
      applyDiyIncrementalUpdate();
      closeDiy();
      renderWorkChips(false);
      const hasActiveTrait = selectedCharGender !== 'all' || selectedCharHair !== 0 || selectedCharEye !== 0;
      if (hasActiveTrait && !traitsHydrated) {
        hydrateTraitsFromChunksIfNeeded().then(() => renderCharList());
      } else {
        renderCharList();
      }
      updatePanelUI(true);
      lastSyncSig = '';
      runSync(true, `DIY 保存 ${name}`);
      showToast(`✅ 已保存 DIY 词条「${name}」（云端更新不丢失）`);
    });
    diyResetBtn?.addEventListener('click', () => {
      const prevCustom = Array.isArray(cfg.diyCustomChars) ? cfg.diyCustomChars.slice() : [];
      const prevOvVal = (cfg.diyOverrides && Object.prototype.hasOwnProperty.call(cfg.diyOverrides, diyTargetCid)) ? cfg.diyOverrides[diyTargetCid] : undefined;
      const hadPrevOv = prevOvVal !== undefined;
      if (diyEditMode === 'custom' && diyTargetCid) {
        cfg.diyCustomChars = prevCustom.filter((c) => c.cid !== diyTargetCid);
      } else if (diyEditMode === 'override' && diyTargetCid && cfg.diyOverrides) {
        delete cfg.diyOverrides[diyTargetCid];
      }
      if (!saveCfg()) {
        cfg.diyCustomChars = prevCustom;
        if (hadPrevOv && cfg.diyOverrides) cfg.diyOverrides[diyTargetCid] = prevOvVal;
        showToast('本地存储空间已满，操作失败（已保留原配置）', true);
        return;
      }
      if (diyEditMode === 'custom') showToast('🗑 已删除该自建 DIY 角色');
      else if (diyEditMode === 'override') { contentCache.delete(diyTargetIdx); showToast('↩ 已恢复该角色原版数据'); }
      applyDiyIncrementalUpdate();
      closeDiy();
      renderWorkChips(false);
      const hasActiveTrait = selectedCharGender !== 'all' || selectedCharHair !== 0 || selectedCharEye !== 0;
      if (hasActiveTrait && !traitsHydrated) {
        hydrateTraitsFromChunksIfNeeded().then(() => renderCharList());
      } else {
        renderCharList();
      }
      updatePanelUI(true);
      lastSyncSig = '';
      runSync(true, 'DIY 恢复原版');
    });

  }
