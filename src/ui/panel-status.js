  function resolveEffectiveFontScale(rawScale = cfg.fontScale, win = topWin) {
    if (rawScale && rawScale !== 'auto') {
      const n = Number(rawScale);
      if (Number.isFinite(n) && n > 0) return n;
    }
    const w = Number(win?.innerWidth || 0), dpr = Number(win?.devicePixelRatio || 1);
    return (w > 0 && w <= 480) ? 1.06 : (w >= 1440 && dpr < 1.5) ? 1.08 : 1;
  }

  function applyModalFontScale(modal) {
    if (!modal) return;
    const s = resolveEffectiveFontScale(cfg.fontScale), n = Number(topWin?.innerWidth || 1280) <= 899;
    modal.style.setProperty('--fg-fs', String(s));
    for (const [k, b] of [['--fg-base',n?13:14],['--fg-fs-title',n?16:18],['--fg-fs-kpi',n?17:20],['--fg-title-size',n?14:15],['--fg-fs-card',n?13.5:14],['--fg-small',12.5],['--fg-fs-meta',12],['--fg-fs-pill',12]]) {
      modal.style.setProperty(k, `${Math.max(12, Math.round(b * s))}px`);
    }
  }

  // 快捷卡与完整设置共用同一份展示值，连点时也只替换数字和摘要。
  function directorStatusText(view) {
    return { next:'下次生图：'+DirectorFeatures.summary(view),
      profileName:DirectorProfiles.current(view).name,
      quickBubble:'文字'+(view.bubble || ''), quickEgg:'彩蛋'+(view.egg || '') };
  }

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
    const cachedCheck = (typeof tagZhLastRemoteCheck !== 'undefined' && tagZhLastRemoteCheck && tagZhLastRemoteCheck.label)
      ? tagZhLastRemoteCheck
      : null;
    if (bStat.ready || zStat.ready) {
      const dTxt = `${zStat.ready ? `${zStat.count.toLocaleString()} 全词` : '未下全词'} · ${bStat.ready ? `${bStat.count.toLocaleString()} 分类词` : '未下分类词'}${bStat.hasSrcCode ? ' · 含法典/D站标记' : ' · 旧版缓存'}`;
      const badgeTxt = cachedCheck ? cachedCheck.label : (bStat.hasSrcCode ? '本地可用' : '可升级');
      const badgeCls = cachedCheck ? cachedCheck.badgeCls : (bStat.hasSrcCode ? 'ok' : 'up');
      setRow('#fg_crc_dict_stat', '#fg_crc_dict_badge', dTxt, badgeTxt, badgeCls);
    } else {
      setRow('#fg_crc_dict_stat', '#fg_crc_dict_badge', '词典尚未加载，可检查本机缓存', '待检查', '');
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
    if (isNativeBuild) syncNativeFloatSwitch();
    const floatBtn = topDoc.getElementById(FLOAT_ID);
    if (floatBtn) {
      const cnt = lastMatched.length;
      const idleCls = (records.length === 0 || cnt === 0) ? ' idle' : '';
      const darkCls = cfg.theme === 'dark' ? ' dark' : '';
      const bdNow = topDoc.getElementById(BACKDROP_ID);
      const hideModalCls = (bdNow && bdNow.classList.contains('open')) ? ' fg-hidden-by-modal' : '';
      floatBtn.className = `mode-${cfg.floatMode}${idleCls}${darkCls}${hideModalCls}`;
      const floatSkin = getSkinObj(cfg.skin).id;
      floatBtn.setAttribute('data-skin', floatSkin);
      floatBtn.classList.toggle('skin-subtle', floatSkin !== 'prichan-live');
      if (typeof syncFloatUpdateBadge === 'function') syncFloatUpdateBadge(floatBtn);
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
    updateAtlasAppearance(modal);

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
        scopeBar.textContent = `全库扫描 · ${workCatalog.length.toLocaleString()} 部作品`;
      }
    }

    renderAtlasDiagnostics(modal);

    renderBaiBaiPanel(modal);
    if (typeof WardrobeUI !== 'undefined') WardrobeUI.syncStatusEntry(modal);

    const setVal = (sel, val) => { const el = modal.querySelector(sel); if (el) el.value = String(val); };
    const setChk = (sel, val) => { const el = modal.querySelector(sel); if (el) el.checked = Boolean(val); };
    setVal('#fg_cloud_url', cfg.manifestUrl || '');
    setVal('#fg_float_mode', cfg.floatMode);
    setVal('#fg_skin_sel', getSkinObj(cfg.skin).id);
    setVal('#fg_theme_sel', cfg.theme);
    setVal('#fg_font_scale', cfg.fontScale || 'auto');
    applyModalFontScale(modal);
    const kTot = modal.querySelector('#fg_kpi_total');
    if (kTot) kTot.textContent = records.length.toLocaleString();
    const kAct = modal.querySelector('#fg_kpi_active');
    if (kAct) kAct.textContent = String(lastMatched.length);
    const kOut = modal.querySelector('#fg_kpi_outfits');
    if (kOut) {
      kOut.textContent = outfits.length.toLocaleString();
      const kOutLbl = modal.querySelector('#fg_kpi_btn_outfits .fg-kpi-label');
      if (kOutLbl) kOutLbl.textContent = '服装库 · 已穿 ' + lastMatchedOutfits.length;
    }
    setVal('#fg_role', cfg.scanRole);
    setVal('#fg_depth', cfg.scanDepth);
    setVal('#fg_max', cfg.maxEntries);
    setChk('#fg_enabled', cfg.enabled);
    setChk('#fg_send_chars', cfg.sendChars !== false);
    setChk('#fg_auto_select', cfg.autoSelectBook);
    setChk('#fg_chatu8_regex', cfg.useChatu8Regex !== false);
    setChk('#fg_chatu8_full_reply', cfg.chatu8FullReplyViewer === true);
    setChk('#fg_fix_nai_text', cfg.fixNaiTextNewlines !== false);
    setChk('#fg_enable_sns_replies', cfg.enableSnsReplies !== false);
    setChk('#fg_folio_auto_velvet', cfg.folioAutoVelvet !== false);
    setChk('#fg_clean_text', cfg.cleanText);
    setChk('#fg_skin_filter', cfg.smartSkinFilter);
    setChk('#fg_scope_single', cfg.scopeSingleTrigger !== false);
    setVal('#fg_scope_mode', cfg.scopeMode === 'home_plus_all' ? 'home_plus_all' : 'only');
    setChk('#fg_skip_greeting', cfg.skipGreeting !== false);
    setChk('#fg_toast_toggle', cfg.showToast);

    const activeTitle = modal.querySelector('#fg_active_title');
    if (activeTitle) activeTitle.innerHTML = cfg.sendChars === false
      ? '角色发送已关闭<small>服装和彩蛋仍可发送</small>'
      : `当前绿灯 <span>${lastMatched.length}</span>`;
    if (activeTab === 'outfits') renderOutfitTab();

    // 清理过期多选状态，防止后台同步后残留无效 ID
    const validActiveCids = new Set(lastMatched.map((m) => m.cid || recordIds[m.idx]).filter(Boolean));
    for (const c of Array.from(activeSelIds)) { if (!validActiveCids.has(c)) activeSelIds.delete(c); }
    if (lastMatched.length === 0) { activeBatchMode = false; activeSelIds.clear(); }

    const validBlockedCids = new Set(cfg.blockedIds || []);
    for (const c of Array.from(blockedSelIds)) { if (!validBlockedCids.has(c)) blockedSelIds.delete(c); }
    if (cfg.blockedIds.length === 0) { blockedBatchMode = false; blockedSelIds.clear(); }

    const manual = cfg.pinnedIds.length + cfg.pinnedOutfitIds.length;
    const clearPinsEl = modal.querySelector('#fg_clear_pins'); if (clearPinsEl) clearPinsEl.hidden = !manual;
    const manualCntEl = modal.querySelector('#fg_manual_count'); if (manualCntEl) manualCntEl.textContent = manual ? `手动加入 ${cfg.pinnedIds.length} 人 · ${cfg.pinnedOutfitIds.length} 套服装` : '';
    const castFootEl = modal.querySelector('.fg-cast-foot'); if (castFootEl) castFootEl.hidden = !manual && !lastBatchUndo;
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
          blkSelBtn.textContent = `屏蔽或移出 (${selCount})`;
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
      if (activeDetail && chips.contains(activeDetail)) chips.after(activeDetail);
      chips.innerHTML = '';
      if (activeDetail && (activeBatchMode || !lastMatched.some(m => String(m.idx) === activeDetail.getAttribute('data-idx')))) {
        activeDetail.style.display = 'none';
        activeDetail.innerHTML = '';
        activeDetail.removeAttribute('data-idx');
      }
      if (lastMatched.length === 0) {
        chips.innerHTML = '<span class="fg-muted fg-cast-empty"></span>';
        chips.firstChild.textContent = !records.length ? '图鉴为空，请先在设置里同步或导入角色库。' : cfg.enabled ? '本次没有命中。可以从作品页手动加入角色。' : '已暂停自动扫描，仍可手动加入角色。';
      } else {
        for (const item of lastMatched) {
          const targetCid = item.cid || recordIds[item.idx];
          const chip = topDoc.createElement('div');
          const isSel = activeBatchMode && targetCid && activeSelIds.has(targetCid);
          chip.className = 'fg-cast-row' + (item.pinned ? ' pin' : '') + (isSel ? ' sel' : '');
          const viewer = topDoc.createElement('button');
          viewer.type = 'button';
          viewer.className = 'fg-cast-view';
          renderAtlasCastButton(viewer, item, isSel);
          chip.appendChild(viewer);
          const expanded = () => activeDetail && activeDetail.style.display !== 'none' && activeDetail.getAttribute('data-idx') === String(item.idx);
          if (activeBatchMode) {
            viewer.addEventListener('click', () => {
              if (!targetCid) return;
              if (activeSelIds.has(targetCid)) activeSelIds.delete(targetCid);
              else activeSelIds.add(targetCid);
              updatePanelUI();
            });
          } else {
            viewer.setAttribute('aria-expanded', String(!!expanded()));
            viewer.title = '查看触发条件和写入内容';
            viewer.addEventListener('click', () => {
              if (!activeDetail) return;
              for (const b of chips.querySelectorAll('[aria-expanded="true"]')) b.setAttribute('aria-expanded','false');
              const curKey = activeDetail.getAttribute('data-idx');
              if (activeDetail.style.display !== 'none' && curKey === String(item.idx)) {
                activeDetail.style.display = 'none';
                activeDetail.removeAttribute('data-idx');
                return;
              }
              const tInfo = describeCharTriggerInfo(item.idx);
              if (!tInfo) return;
              chip.after(activeDetail);
              viewer.setAttribute('aria-expanded', 'true');
              activeDetail.setAttribute('data-idx', String(item.idx));
              activeDetail.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><strong>${escapeHtml(cleanDisplayCharName(tInfo.name))} · 触发条件详情</strong><button type="button" class="fg-btn sm sec" id="fg_close_active_detail">收起</button></div>${buildTriggerDetailHTML(tInfo, item.matchedKeys)}`;
              activeDetail.style.display = 'block';
              const clsBtn = activeDetail.querySelector('#fg_close_active_detail');
              if (clsBtn) clsBtn.addEventListener('click', () => {
                activeDetail.style.display = 'none';
                activeDetail.removeAttribute('data-idx');
                const trigger = chips.querySelector('[aria-expanded="true"]');
                trigger?.setAttribute('aria-expanded', 'false');
                trigger?.focus({preventScroll:true});
              });
            });
            const rm = topDoc.createElement('button');
            rm.type = 'button';
            rm.className = 'fg-cast-remove';
            rm.textContent = item.pinned ? '移出' : '屏蔽';
            rm.title = item.pinned ? '移出手动中转，仍可自动命中' : '屏蔽此角色，可在屏蔽名单中恢复';
            rm.setAttribute('aria-label', rm.textContent + cleanDisplayCharName(item.name));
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
          if (expanded()) chip.after(activeDetail);
        }
      }
    }

    // 渲染独立「屏蔽名单」卡片（支持精准批量恢复 + 本楼命中自动置顶 + 筛选全选）
    const blkTitle = modal.querySelector('#fg_blocked_title');
    const blkSearchRow = modal.querySelector('#fg_blocked_search_row');
    const blkSearchInput = modal.querySelector('#fg_blocked_search');
    const blkChips = modal.querySelector('#fg_blocked_chips');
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
      blkTitle.innerHTML = atlasIcon('stop') + `屏蔽名单 <span>${cfg.blockedIds.length}</span>${floorHitCount ? ' · 本楼命中 ' + floorHitCount + ' 人' : ''}`;
    }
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
        blkChips.innerHTML = '<span class="fg-muted">暂无屏蔽角色</span>';
      } else {
        const bq = (blkSearchInput && blkSearchInput.value ? blkSearchInput.value : '').trim().toLowerCase();
        blkChips.innerHTML = '';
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
          const bChip = topDoc.createElement('button');
          bChip.type = 'button';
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

