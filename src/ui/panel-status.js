  // ==================== 顶部 #fg_scope_bar 胶囊栏、诊断面板与命中/屏蔽胶囊刷新 (ui/panel-status.js) ====================
  function updateCloudResourceCenterUI(modal) {
    if (!modal) return;
    const setRow = (statId, badgeId, statTxt, badgeTxt, badgeCls) => {
      const sEl = modal.querySelector(statId);
      if (sEl) sEl.textContent = statTxt;
      const bEl = modal.querySelector(badgeId);
      if (bEl && !bEl.dataset.checkedRemote) {
        bEl.textContent = badgeTxt;
        bEl.className = `fg-crc-badge${badgeCls ? ` ${badgeCls}` : ''}`;
      }
    };
    if (records.length > 0) {
      const ver = packMeta && packMeta.version ? ` · ${packMeta.version}` : '';
      setRow('#fg_crc_atlas_stat', '#fg_crc_atlas_badge', `${records.length.toLocaleString()} 角色 · ${outfits.length.toLocaleString()} 服装${ver}`, '已缓存', 'ok');
    } else {
      setRow('#fg_crc_atlas_stat', '#fg_crc_atlas_badge', '尚未下载（支持分片秒更）', '未下载', 'warn');
    }
    const zStat = typeof tagZhGetStatus === 'function' ? tagZhGetStatus() : { ready: false, count: 0 };
    const bStat = typeof tagBankGetStatus === 'function' ? tagBankGetStatus() : { ready: false, count: 0, hasSrcCode: false };
    if (bStat.ready || zStat.ready) {
      const dTxt = `${zStat.ready ? `${zStat.count.toLocaleString()} 全词` : '未下全词'} · ${bStat.ready ? `${bStat.count.toLocaleString()} 分类词` : '未下分类词'}${bStat.hasSrcCode ? ' · 含法典/D站标记' : ' · 旧版缓存'}`;
      setRow('#fg_crc_dict_stat', '#fg_crc_dict_badge', dTxt, bStat.hasSrcCode ? '已就绪' : '可升级', bStat.hasSrcCode ? 'ok' : 'up');
    } else {
      setRow('#fg_crc_dict_stat', '#fg_crc_dict_badge', '尚未下载（12.3万词 + 16大类精选词）', '未下载', 'warn');
    }
    if (typeof eggIdbGetAllManifests === 'function') {
      eggIdbGetAllManifests().then((map) => {
        if (!map || isDestroyed) return;
        const packs = Array.from(map.values());
        const total = packs.reduce((acc, m) => acc + (Number(m && m.count) || 0), 0);
        if (packs.length > 0) {
          setRow('#fg_crc_eggs_stat', '#fg_crc_eggs_badge', `${packs.length} 个彩蛋包 · ${total.toLocaleString()} 条`, '已缓存', 'ok');
        } else {
          setRow('#fg_crc_eggs_stat', '#fg_crc_eggs_badge', '尚未下载（与主图鉴彻底隔离）', '未下载', 'warn');
        }
      }).catch(() => {});
    }
  }

  function updatePanelUI(forceFull = false) {
    const floatBtn = topDoc.getElementById(FLOAT_ID);
    if (floatBtn) {
      const cnt = lastMatched.length;
      const idleCls = (records.length === 0 || cnt === 0) ? ' idle' : '';
      const darkCls = cfg.theme === 'dark' ? ' dark' : '';
      floatBtn.className = `mode-${cfg.floatMode}${idleCls}${darkCls}`;
      floatBtn.style.top = `${cfg.floatTopPct}%`;
      if (cfg.floatMode === 'pill') {
        floatBtn.textContent = records.length === 0 ? '⚪ 导入图鉴' : (cnt > 0 ? `🟢 图鉴 ${cnt}` : '⚪ 图鉴 0');
      } else if (cfg.floatMode === 'edge') {
        floatBtn.textContent = cnt > 0 ? String(cnt) : '‹';
      } else {
        floatBtn.textContent = '';
      }
    }

    const modal = topDoc.getElementById(MODAL_ID);
    if (!modal) return;
    const bdCheck = topDoc.getElementById(BACKDROP_ID);
    const modalOpen = Boolean(forceFull || !bdCheck || bdCheck.classList.contains('open'));
    if (!modalOpen && modal.getAttribute('data-fg-inited') === '1') return;
    modal.setAttribute('data-fg-inited', '1');
    modal.classList.toggle('dark', cfg.theme === 'dark');

    const rbBtn = modal.querySelector('#fg_rollback_btn');
    if (rbBtn) rbBtn.style.display = hasBackup ? 'inline-block' : 'none';
    const packStat = modal.querySelector('#fg_pack_stat');
    if (packStat) {
      packStat.textContent = records.length > 0
        ? `已就绪：${records.length.toLocaleString()} 人 · ${workCatalog.length.toLocaleString()} 部作品`
        : '尚未导入全库数据包';
    }
    updateCloudResourceCenterUI(modal);

    const scopeBar = modal.querySelector('#fg_scope_bar');
    if (scopeBar) {
      if (cfg.scopeWorks.length > 0) {
        const names = cfg.scopeWorks.map((w) => (workByTag.get(w) || {}).cnLabel || w).join('、');
        const singleOn = cfg.scopeSingleTrigger !== false;
        const isHome = cfg.scopeMode === 'home_plus_all';
        scopeBar.classList.add('fg-scope-active');
        scopeBar.innerHTML = `<span class="fg-scope-txt">${isHome ? '🏠 主场作品' : '🎯 仅扫列表'}（${cfg.scopeWorks.length} 部）：${escapeHtml(names)}</span><span class="fg-scope-pills"><button id="fg_scope_mode_pill" class="fg-scope-single-pill${isHome ? ' on' : ''}" type="button" title="点击切换：纯仅扫（屏蔽其他作品）↔ 主场+全库客串（其他作品继续按原AND规则触发）">${isHome ? '🏠 主场+客串' : '🎯 仅扫所选'}</button><button id="fg_scope_single_pill" class="fg-scope-single-pill${singleOn ? ' on' : ''}" type="button" title="点击切换：开启后所选作品本体角色单名直触（免外貌/作品 AND），皮肤仍保留 AND">${singleOn ? '⚡ 单名直触：开' : '🔒 严格AND'}</button></span>`;
        const modeBtn = scopeBar.querySelector('#fg_scope_mode_pill');
        if (modeBtn) {
          modeBtn.addEventListener('click', () => {
            cfg.scopeMode = cfg.scopeMode === 'home_plus_all' ? 'only' : 'home_plus_all';
            saveCfg();
            setVal('#fg_scope_mode', cfg.scopeMode);
            runSync(true, cfg.scopeMode === 'home_plus_all' ? '切换为主场+全库客串' : '切换为纯仅扫所选');
            showToast(cfg.scopeMode === 'home_plus_all' ? '🏠 已切换为主场+全库客串（其余作品按原AND规则待命）' : '🎯 已切换为纯仅扫所选作品');
          });
        }
        const pillBtn = scopeBar.querySelector('#fg_scope_single_pill');
        if (pillBtn) {
          pillBtn.addEventListener('click', () => {
            cfg.scopeSingleTrigger = !(cfg.scopeSingleTrigger !== false);
            saveCfg();
            setChk('#fg_scope_single', cfg.scopeSingleTrigger);
            runSync(true, cfg.scopeSingleTrigger ? '仅扫作品开启单名直触' : '仅扫作品切回严格AND');
            showToast(cfg.scopeSingleTrigger ? '⚡ 所选作品已开启单名直触（本体免AND，皮肤仍保留AND）' : '🔒 所选作品已切回严格 AND 校验');
          });
        }
      } else {
        scopeBar.classList.remove('fg-scope-active');
        scopeBar.textContent = `全库扫描（${records.length.toLocaleString()} 人 / ${workCatalog.length.toLocaleString()} 部作品${outfits.length > 0 ? ` · 服装区 ${outfits.length} 件 / 已穿 ${lastMatchedOutfits.length} 件` : ''}）`;
      }
    }

    const diagMeta = modal.querySelector('#fg_diag_meta');
    if (diagMeta) {
      const diagFloorLabel = formatFloorLabel(lastDiag.floorIds);
      diagMeta.textContent = lastDiag.time
        ? `${lastDiag.trigger} · ${lastDiag.time} · ${lastDiag.costMs}ms · ${diagFloorLabel}（共${lastDiag.msgCount}条，${lastDiag.rawLen}→${lastDiag.cleanLen}字）${lastDiag.skippedGreeting && lastDiag.msgCount === 0 ? ' [已跳过开场白]' : ''}${lastDiag.skippedNoChange ? ' [无变化]' : ''}`
        : '尚未扫描';
    }
    const diagWb = modal.querySelector('#fg_diag_wb');
    if (diagWb) diagWb.textContent = `世界书：${lastDiag.worldbookStatus}`;
    const diagChatu8 = modal.querySelector('#fg_diag_chatu8');
    if (diagChatu8) diagChatu8.textContent = `智绘姬：${lastDiag.chatu8Status}`;
    const diagPrev = modal.querySelector('#fg_diag_preview');
    if (diagPrev) {
      diagPrev.textContent = lastDiag.preview
        ? `【完整扫描文本（共 ${lastDiag.cleanLen} 字，可滑动查看）】\n${lastDiag.preview}`
        : '等待扫描（收到 AI 回复或点右上角「立即扫描」后这里会显示完整清洗正文）';
    }

    renderBaiBaiPanel(modal);

    const setVal = (sel, val) => { const el = modal.querySelector(sel); if (el) el.value = String(val); };
    const setChk = (sel, val) => { const el = modal.querySelector(sel); if (el) el.checked = Boolean(val); };
    setVal('#fg_cloud_url', cfg.manifestUrl || '');
    setVal('#fg_float_mode', cfg.floatMode);
    setVal('#fg_skin_sel', getSkinObj(cfg.skin).id);
    setVal('#fg_theme_sel', cfg.theme);
    setVal('#fg_font_scale', cfg.fontScale || 'auto');
    const effScale = (cfg.fontScale === 'auto' || !cfg.fontScale) ? 1 : Number(cfg.fontScale);
    modal.style.setProperty('--fg-fs', String(effScale));
    const skinNow = getSkinObj(cfg.skin).id;
    modal.setAttribute('data-skin', skinNow);
    const floatElNow = topDoc.getElementById(FLOAT_ID);
    if (floatElNow) floatElNow.classList.toggle('skin-subtle', skinNow !== 'prichan-live');
    const pwrBtnNow = modal.querySelector('#fg_power_quick');
    if (pwrBtnNow) {
      pwrBtnNow.textContent = cfg.enabled ? '● 运行中' : '○ 已暂停';
      pwrBtnNow.classList.toggle('paused', !cfg.enabled);
    }
    const bTitleEl = modal.querySelector('#fg_brand_title');
    if (bTitleEl) bTitleEl.textContent = '同人图鉴';
    const bSubEl = modal.querySelector('#fg_brand_sub');
    if (bSubEl) bSubEl.textContent = `ON AIR · ATLAS ${SCRIPT_VERSION}`;
    const kTot = modal.querySelector('#fg_kpi_total');
    if (kTot) kTot.textContent = records.length.toLocaleString();
    const kAct = modal.querySelector('#fg_kpi_active');
    if (kAct) kAct.textContent = String(lastMatched.length);
    const kOut = modal.querySelector('#fg_kpi_outfits');
    if (kOut) kOut.textContent = `${lastMatchedOutfits.length} / ${outfits.length}`;
    setVal('#fg_role', cfg.scanRole);
    setVal('#fg_depth', cfg.scanDepth);
    setVal('#fg_max', cfg.maxEntries);
    setChk('#fg_enabled', cfg.enabled);
    setChk('#fg_send_chars', cfg.sendChars !== false);
    setChk('#fg_auto_select', cfg.autoSelectBook);
    setChk('#fg_chatu8_regex', cfg.useChatu8Regex !== false);
    setChk('#fg_clean_text', cfg.cleanText);
    setChk('#fg_skin_filter', cfg.smartSkinFilter);
    setChk('#fg_scope_single', cfg.scopeSingleTrigger !== false);
    setVal('#fg_scope_mode', cfg.scopeMode === 'home_plus_all' ? 'home_plus_all' : 'only');
    setChk('#fg_skip_greeting', cfg.skipGreeting !== false);
    setChk('#fg_toast_toggle', cfg.showToast);

    const activeTitle = modal.querySelector('#fg_active_title');
    if (activeTitle) activeTitle.textContent = cfg.sendChars === false ? `角色发送已关闭（不影响服装${lastMatchedOutfits.length > 0 ? ` ${lastMatchedOutfits.length} 件` : ''}与彩蛋正常发送）` : `当前绿灯中转角色（${lastMatched.length} 人${lastMatchedOutfits.length > 0 ? ` + 服装 ${lastMatchedOutfits.length} 件` : ''}）`;
    if (activeTab === 'outfits') renderOutfitTab();

    // 清理过期多选状态，防止后台同步后残留无效 ID
    const validActiveCids = new Set(lastMatched.map((m) => m.cid || recordIds[m.idx]).filter(Boolean));
    for (const c of Array.from(activeSelIds)) { if (!validActiveCids.has(c)) activeSelIds.delete(c); }
    if (lastMatched.length === 0) { activeBatchMode = false; activeSelIds.clear(); }

    const validBlockedCids = new Set(cfg.blockedIds || []);
    for (const c of Array.from(blockedSelIds)) { if (!validBlockedCids.has(c)) blockedSelIds.delete(c); }
    if (cfg.blockedIds.length === 0) { blockedBatchMode = false; blockedSelIds.clear(); }

    // 撤销按钮与绿灯区批量工具栏
    const undoBtn = modal.querySelector('#fg_batch_undo_btn');
    if (undoBtn) {
      undoBtn.style.display = lastBatchUndo ? 'inline-block' : 'none';
      if (lastBatchUndo) undoBtn.title = `撤销：${lastBatchUndo.desc}`;
    }
    const activeBatchBtn = modal.querySelector('#fg_active_batch_btn');
    const activeBatchBar = modal.querySelector('#fg_active_batch_bar');
    if (activeBatchBtn) {
      activeBatchBtn.style.display = (lastMatched.length >= 2 || activeBatchMode) ? 'inline-block' : 'none';
      activeBatchBtn.textContent = activeBatchMode ? '退出批量' : '批量管理';
      activeBatchBtn.className = activeBatchMode ? 'fg-btn sm green' : 'fg-btn sm sec';
    }
    if (activeBatchBar) {
      activeBatchBar.style.display = activeBatchMode ? 'flex' : 'none';
      if (activeBatchMode) {
        const selCount = activeSelIds.size;
        const dropCount = Math.max(0, lastMatched.length - selCount);
        const selAllBtn = modal.querySelector('#fg_active_sel_all');
        const blkSelBtn = modal.querySelector('#fg_active_blk_sel');
        const keepSelBtn = modal.querySelector('#fg_active_keep_sel');
        if (selAllBtn) selAllBtn.textContent = (selCount > 0 && selCount === lastMatched.length) ? '取消全选' : `全选 (${lastMatched.length})`;
        if (blkSelBtn) {
          blkSelBtn.disabled = selCount === 0;
          blkSelBtn.textContent = `屏蔽所选 (${selCount})`;
        }
        if (keepSelBtn) {
          keepSelBtn.disabled = selCount === 0 || dropCount === 0;
          keepSelBtn.textContent = dropCount > 0 && selCount > 0 ? `只留所选 (${selCount}，屏蔽其余${dropCount})` : `只留所选 (${selCount})`;
        }
      }
    }

    const chips = modal.querySelector('#fg_active_chips');
    const activeDetail = modal.querySelector('#fg_active_detail');
    if (chips) {
      chips.innerHTML = '';
      if (activeDetail && (lastMatched.length === 0 || activeBatchMode)) {
        activeDetail.style.display = 'none';
        activeDetail.innerHTML = '';
        activeDetail.removeAttribute('data-idx');
      }
      if (lastMatched.length === 0) {
        chips.innerHTML = '<span class="fg-muted">当前未命中角色（中转书保持零误触空状态）</span>';
      } else {
        for (const item of lastMatched) {
          const targetCid = item.cid || recordIds[item.idx];
          const chip = topDoc.createElement('span');
          const isSel = activeBatchMode && targetCid && activeSelIds.has(targetCid);
          chip.className = (item.pinned ? 'fg-chip pin' : 'fg-chip') + (activeBatchMode ? ' selectable' : '') + (isSel ? ' sel' : '');
          chip.style.cursor = 'pointer';
          if (activeBatchMode) {
            chip.title = '点击勾选 / 取消勾选';
            chip.textContent = `${isSel ? '☑ ' : '☐ '}${item.pinned ? '★ ' : ''}${cleanDisplayCharName(item.name)} (${item.matchedKeys[0] || ''})`;
            chip.addEventListener('click', () => {
              if (!targetCid) return;
              if (activeSelIds.has(targetCid)) activeSelIds.delete(targetCid);
              else activeSelIds.add(targetCid);
              updatePanelUI();
            });
          } else {
            chip.title = `点击查看完整触发条件与写入内容（本次命中：${item.matchedKeys.join(', ')}）`;
            chip.textContent = `${item.pinned ? '★ ' : '✦ '}${cleanDisplayCharName(item.name)} (${item.matchedKeys[0] || ''})`;
            chip.addEventListener('click', () => {
              if (!activeDetail) return;
              const curKey = activeDetail.getAttribute('data-idx');
              if (activeDetail.style.display !== 'none' && curKey === String(item.idx)) {
                activeDetail.style.display = 'none';
                activeDetail.removeAttribute('data-idx');
                return;
              }
              const tInfo = describeCharTriggerInfo(item.idx);
              if (!tInfo) return;
              activeDetail.setAttribute('data-idx', String(item.idx));
              activeDetail.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><strong>${escapeHtml(cleanDisplayCharName(tInfo.name))} · 触发条件详情</strong><button type="button" class="fg-btn sm sec" id="fg_close_active_detail">收起</button></div>${buildTriggerDetailHTML(tInfo, item.matchedKeys)}`;
              activeDetail.style.display = 'block';
              const clsBtn = activeDetail.querySelector('#fg_close_active_detail');
              if (clsBtn) clsBtn.addEventListener('click', () => { activeDetail.style.display = 'none'; activeDetail.removeAttribute('data-idx'); });
            });
            const rm = topDoc.createElement('button');
            rm.type = 'button';
            rm.textContent = '×';
            rm.title = item.pinned ? '移出手动中转' : '关掉此误触发（省 Token）';
            rm.addEventListener('click', (ev) => {
              ev.stopPropagation();
              if (item.pinned) {
                snapshotBatchUndo(`移出手动 ${item.name}`);
                cfg.pinnedIds = cfg.pinnedIds.filter((x) => x !== targetCid);
                saveCfg();
                runSync(true, '移出手动');
              } else if (targetCid) {
                snapshotBatchUndo(`屏蔽 ${item.name}`);
                if (!cfg.blockedIds.includes(targetCid)) cfg.blockedIds.push(targetCid);
                saveCfg();
                runSync(true, `手动关掉 ${item.name}`);
              }
            });
            chip.appendChild(rm);
          }
          chips.appendChild(chip);
        }
      }
    }

    // 渲染独立「屏蔽名单」卡片（支持精准批量恢复 + 本楼命中自动置顶 + 筛选全选）
    const blkTitle = modal.querySelector('#fg_blocked_title');
    const blkSearchRow = modal.querySelector('#fg_blocked_search_row');
    const blkSearchInput = modal.querySelector('#fg_blocked_search');
    const blkChips = modal.querySelector('#fg_blocked_chips');
    const clearBlkBtn = modal.querySelector('#fg_clear_blocks');
    const clearBlkCard = modal.querySelector('#fg_clear_blocks_card');
    const blkBatchBtn = modal.querySelector('#fg_blk_batch_btn');
    const blkBatchBar = modal.querySelector('#fg_blk_batch_bar');
    const blkFloorBtn = modal.querySelector('#fg_blk_floor_btn');
    const blkSelFloorBtn = modal.querySelector('#fg_blk_sel_floor');
    const blkSelVisBtn = modal.querySelector('#fg_blk_sel_vis');
    const blkRestoreSelBtn = modal.querySelector('#fg_blk_restore_sel');

    const hasBlocks = cfg.blockedIds.length > 0;
    const floorHitMap = new Map();
    for (const fh of lastBlockedFloorHits) {
      if (validBlockedCids.has(fh.cid)) floorHitMap.set(fh.cid, fh);
    }
    const floorHitCount = floorHitMap.size;

    if (blkTitle) {
      blkTitle.textContent = `🚫 屏蔽名单（${cfg.blockedIds.length} 人${floorHitCount > 0 ? ` · 本楼命中 ${floorHitCount} 人` : ''}）`;
    }
    if (clearBlkBtn) clearBlkBtn.style.display = hasBlocks ? 'inline-block' : 'none';
    if (clearBlkCard) clearBlkCard.style.display = hasBlocks ? 'inline-block' : 'none';
    if (blkBatchBtn) {
      blkBatchBtn.style.display = (cfg.blockedIds.length >= 2 || blockedBatchMode) ? 'inline-block' : 'none';
      blkBatchBtn.textContent = blockedBatchMode ? '退出批量' : '批量恢复';
      blkBatchBtn.className = blockedBatchMode ? 'fg-btn sm green' : 'fg-btn sm sec';
    }
    if (blkFloorBtn) {
      blkFloorBtn.style.display = floorHitCount > 0 ? 'inline-block' : 'none';
      blkFloorBtn.textContent = blockedBatchMode ? `选中本楼命中 (${floorHitCount})` : `恢复本楼命中 (${floorHitCount})`;
    }
    if (blkSearchRow) blkSearchRow.style.display = (cfg.blockedIds.length >= 2 || blockedBatchMode) ? 'flex' : 'none';

    const visibleBlockedIds = [];
    if (blkChips) {
      if (!hasBlocks) {
        blkChips.innerHTML = '<span class="fg-muted">暂无屏蔽角色（在上方命中胶囊点 × 或使用「批量管理」可屏蔽误触发，随时可在这里精准恢复）</span>';
      } else {
        const bq = (blkSearchInput && blkSearchInput.value ? blkSearchInput.value : '').trim().toLowerCase();
        blkChips.innerHTML = '';
        // 本楼命中的已屏蔽角色自动排在最前面
        const orderedBlocked = [...cfg.blockedIds].sort((a, b) => {
          const ha = floorHitMap.has(a) ? 0 : 1;
          const hb = floorHitMap.has(b) ? 0 : 1;
          return ha - hb;
        });
        let shown = 0;
        for (const bid of orderedBlocked) {
          const bIdx = idToIdx.get(bid);
          const bName = (bIdx !== undefined && records[bIdx]) ? cleanDisplayCharName(records[bIdx][0]) : bid.split('::').pop();
          const bWork = (bIdx !== undefined && recordWorkTag[bIdx] && workByTag.get(recordWorkTag[bIdx]))
            ? workByTag.get(recordWorkTag[bIdx]).cnLabel
            : '';
          if (bq && !bName.toLowerCase().includes(bq) && !bWork.toLowerCase().includes(bq) && !bid.toLowerCase().includes(bq)) {
            continue;
          }
          shown++;
          visibleBlockedIds.push(bid);
          const isFloorHit = floorHitMap.has(bid);
          const isSel = blockedBatchMode && blockedSelIds.has(bid);
          const bChip = topDoc.createElement('span');
          bChip.className = 'fg-chip blk' + (isFloorHit ? ' floor-hit' : '') + (blockedBatchMode ? ' selectable' : '') + (isSel ? ' sel' : '');
          bChip.style.cursor = 'pointer';
          if (blockedBatchMode) {
            bChip.title = `点击勾选 / 取消勾选「${bName}」`;
            bChip.innerHTML = `${isSel ? '☑ ' : '☐ '}${escapeHtml(bName)}${bWork ? ` · ${escapeHtml(bWork)}` : ''}${isFloorHit ? '<span class="fg-floor-tag">本楼</span>' : ''}`;
            bChip.addEventListener('click', () => {
              if (blockedSelIds.has(bid)) blockedSelIds.delete(bid);
              else blockedSelIds.add(bid);
              updatePanelUI();
            });
          } else {
            bChip.title = `点击恢复「${bName}」的自动触发`;
            bChip.innerHTML = `${escapeHtml(bName)}${bWork ? ` · ${escapeHtml(bWork)}` : ''}${isFloorHit ? '<span class="fg-floor-tag">本楼</span>' : ''} ↺`;
            bChip.addEventListener('click', () => {
              snapshotBatchUndo(`恢复 ${bName}`);
              cfg.blockedIds = cfg.blockedIds.filter((x) => x !== bid);
              saveCfg();
              runSync(true, `恢复 ${bName}`);
            });
          }
          blkChips.appendChild(bChip);
        }
        if (shown === 0) blkChips.innerHTML = '<span class="fg-muted">屏蔽名单里没有匹配该关键词的角色</span>';
      }
    }

    if (blkBatchBar) {
      blkBatchBar.style.display = blockedBatchMode ? 'flex' : 'none';
      if (blockedBatchMode) {
        const visAllSel = visibleBlockedIds.length > 0 && visibleBlockedIds.every((c) => blockedSelIds.has(c));
        if (blkSelVisBtn) {
          blkSelVisBtn.setAttribute('data-vis-ids', visibleBlockedIds.join('\n'));
          blkSelVisBtn.disabled = visibleBlockedIds.length === 0;
          blkSelVisBtn.textContent = visAllSel ? `取消当前筛选 (${visibleBlockedIds.length})` : `全选当前筛选 (${visibleBlockedIds.length})`;
        }
        if (blkSelFloorBtn) {
          blkSelFloorBtn.style.display = floorHitCount > 0 ? 'inline-block' : 'none';
          const floorAllSel = floorHitCount > 0 && Array.from(floorHitMap.keys()).every((c) => blockedSelIds.has(c));
          blkSelFloorBtn.textContent = floorAllSel ? `取消本楼命中 (${floorHitCount})` : `选中本楼命中 (${floorHitCount})`;
        }
        if (blkRestoreSelBtn) {
          const selN = blockedSelIds.size;
          blkRestoreSelBtn.disabled = selN === 0;
          blkRestoreSelBtn.textContent = `恢复所选 (${selN})`;
        }
      }
    }
  }

