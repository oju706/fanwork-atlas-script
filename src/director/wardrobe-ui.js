  // ==================== 剧组选角与衣柜面板 & 双 Tab 试镜/本尊选型抽屉 (director/wardrobe-ui.js) ====================
  const WardrobeUI = (() => {
    const HAIR_LABELS = ['黑发', '棕发', '金/黄发', '白/银/灰发', '蓝发', '粉发', '红发', '紫发', '绿发', '橙发', '多色/渐变'];
    const EYE_LABELS = ['蓝瞳', '棕瞳', '红瞳', '绿瞳', '紫瞳', '金/黄瞳', '黑瞳', '粉瞳', '灰/银瞳', '橙瞳', '异色瞳'];
    const HAIR_OPTS = [[0, '发色: 全部'], ...HAIR_BITS.map(([bit], i) => [bit, HAIR_LABELS[i]])];
    const EYE_OPTS = [[0, '瞳色: 全部'], ...EYE_BITS.map(([bit], i) => [bit, EYE_LABELS[i]])];
    const SLOT_META = [
      { key: 'base', label: '👗 原装 (base)', dirtyKey: '' },
      { key: 'erotic', label: '🔥 色气暴改 (erotic)', dirtyKey: 'eroticDirty' },
      { key: 'swimsuit', label: '👙 泳装 (swimsuit)', dirtyKey: 'swimsuitDirty' },
    ];
    const OVERRIDE_BTNS = [
      ['follow', '跟随全局'], ['original', '👗锁原装'], ['erotic', '🔥单暴改'], ['swimsuit', '👙单泳装'],
    ];
    const ID_BTNS = [
      ['auto', '🤖自动'], ['fanwork', '🌟同人'], ['oc', '🎭原创'],
    ];

    let crewDlg = null;
    let pickerDlg = null;
    let crewStore = null;
    let crewText = '';
    let crewMessage = '';
    let crewRequest = 0, pickerRequest = 0;
    const chatKey = () => Chatu8SnsStore.getCurrentChatKey();

    const HAIR_LEN_LABELS = { short: '短发', medium: '中长发', long: '长发' };
    function traitLabel(hints) {
      const labels = [hints.genderMask === 1 ? '女' : hints.genderMask === 2 ? '男' : '性别未识别'];
      const colors = (bits, mask, names) => bits.flatMap(([bit], i) => (mask & bit) ? [names[i]] : []).join(' / ');
      labels.push(colors(HAIR_BITS, hints.hairMask, HAIR_LABELS) || '发色未识别');
      if (hints.hairLength && HAIR_LEN_LABELS[hints.hairLength]) labels.push(HAIR_LEN_LABELS[hints.hairLength]);
      if (hints.eyeMask) labels.push(colors(EYE_BITS, hints.eyeMask, EYE_LABELS));
      return labels.join(' · ');
    }

    function roleHints(name, role, dna) {
      return {
        ...WardrobeCasting.auditionHints(name, role, dna, crewText),
        hairLength: WardrobeCasting.resolveRoleHairLength(role, dna, crewText),
      };
    }
    let crewExpanded = new Set();
    let editingSlot = null; // { roleName, slot }
    let addRoleOpen = false;
    let pickerState = {
      roleName: '',
      tab: 'smart', // 'smart' | 'catalog'
      loading: false,
      smartItems: [],
      catalogTotal: 0,
      catalogItems: [],
      query: '',
      gender: '',
      hairMask: 0,
      eyeMask: 0,
      minPosts: 0,
      page: 1,
      searchTimer: null,
    };

    function recLabelByCid(cid) {
      if (!cid) return '';
      const idx = idToIdx.get(cid);
      if (idx === undefined || !records[idx]) return cid.split('::').pop() || cid;
      const name = cleanDisplayCharName(records[idx][0]);
      const wtag = recordWorkTag[idx] || records[idx][7] || '';
      const wLabel = (wtag && workByTag.get(wtag)?.cnLabel) || '';
      return wLabel ? `${name}（${wLabel}）` : name;
    }

    function shortChatLabel(chatKey) {
      const s = String(chatKey || '');
      const sep = s.indexOf('|');
      const tail = sep >= 0 ? s.slice(sep + 1) : s;
      if (!tail) return '当前会话';
      const dash = tail.lastIndexOf(' - ');
      const shown = (dash >= 0 ? tail.slice(dash + 3) : tail).trim() || tail;
      return shown.length > 22 ? shown.slice(0, 22) + '…' : shown;
    }

    function ensureDialogs() {
      const modal = topDoc.getElementById(MODAL_ID);
      if (!modal) return false;
      if (!crewDlg || !crewDlg.isConnected) {
        crewDlg = topDoc.createElement('dialog');
        crewDlg.id = 'fg_wardrobe_crew_dlg';
        crewDlg.className = 'fg-director fg-wd-dlg';
        crewDlg.setAttribute('aria-label', '剧组选角与衣柜');
        crewDlg.addEventListener('cancel', (e) => { e.preventDefault(); closeCrewDrawer(); });
        crewDlg.addEventListener('click', onCrewClick);
        crewDlg.addEventListener('change', onCrewChange);
        for (const ev of ['keydown', 'keyup', 'keypress']) {
          crewDlg.addEventListener(ev, (e) => {
            if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
              e.stopPropagation();
              if (ev === 'keydown' && e.key === 'Enter' && e.target.id === 'fg_wd_add_name') {
                e.preventDefault();
                submitAddRole();
              }
            }
          });
        }
        modal.appendChild(crewDlg);
      }
      if (!pickerDlg || !pickerDlg.isConnected) {
        pickerDlg = topDoc.createElement('dialog');
        pickerDlg.id = 'fg_wardrobe_picker_dlg';
        pickerDlg.className = 'fg-director fg-wd-dlg fg-wd-picker-dlg';
        pickerDlg.setAttribute('aria-label', '试镜与同人本尊选型');
        pickerDlg.addEventListener('cancel', (e) => { e.preventDefault(); closePickerDrawer(); });
        pickerDlg.addEventListener('click', onPickerClick);
        pickerDlg.addEventListener('change', onPickerFilterChange);
        pickerDlg.addEventListener('input', onPickerInput);
        for (const ev of ['keydown', 'keyup', 'keypress']) {
          pickerDlg.addEventListener(ev, (e) => {
            if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) {
              e.stopPropagation();
              if (ev === 'keydown' && e.key === 'Enter' && e.target.id === 'fg_wd_cat_q') {
                e.preventDefault();
                pickerState.page = 1;
                loadPickerCatalog();
              }
            }
          });
        }
        modal.appendChild(pickerDlg);
      }
      return true;
    }

    function isOpen(dlg) {
      return Boolean(dlg && (dlg.open || dlg.getAttribute('open') !== null));
    }

    function showDlg(dlg) {
      if (!dlg || isOpen(dlg)) return;
      if (typeof dlg.showModal === 'function') {
        try { dlg.showModal(); return; } catch {}
      }
      dlg.setAttribute('open', '');
    }

    function hideDlg(dlg) {
      if (!dlg) return;
      if (dlg.open && typeof dlg.close === 'function') {
        try { dlg.close(); } catch {}
      }
      dlg.removeAttribute('open');
    }

    function closePickerDrawer() {
      pickerRequest++;
      clearTimeout(pickerState.searchTimer);
      OverlayStack.remove('wardrobe-picker');
      hideDlg(pickerDlg);
    }

    function closeCrewDrawer() {
      crewRequest++;
      closePickerDrawer();
      OverlayStack.remove('wardrobe-crew');
      editingSlot = null;
      addRoleOpen = false;
      hideDlg(crewDlg);
    }

    function cleanup() {
      closeCrewDrawer();
      try { pickerDlg?.remove(); } catch {}
      try { crewDlg?.remove(); } catch {}
      pickerDlg = null;
      crewDlg = null;
      crewStore = null;
      crewExpanded.clear();
    }

    async function refreshCrew(reopen = false) {
      if (!ensureDialogs()) return;
      const id = ++crewRequest, key = chatKey();
      const active = () => !isDestroyed && id === crewRequest && key === chatKey() && crewDlg?.isConnected;
      const status = crewDlg.querySelector('#fg_wd_refresh_status');
      const btn = crewDlg.querySelector('#fg_wd_refresh');
      if (btn) btn.disabled = true;
      if (status) status.textContent = '正在读取当前聊天和档案…';
      try {
        if (crewStore?.chatKey !== key) {
          crewExpanded.clear();
          editingSlot = null;
          addRoleOpen = false;
        }
        let store = await WardrobeCasting.loadChatStore(key, { refresh: true });
        if (!active()) return;
        let message = '';
        if (!reopen && cfg.enabled && records.length) {
          const queued = syncing;
          await runSync(true, '剧组刷新');
          if (!active()) return;
          store = await WardrobeCasting.loadChatStore(key);
          if (queued) message = '绿灯同步已排队';
          else if (lastDiag.wardrobeError || lastDiag.worldbookStatus?.startsWith('写入异常')) {
            message = '同步异常 · ' + (lastDiag.wardrobeError || lastDiag.worldbookStatus);
          }
        }
        if (!active()) return;
        const payload = await getRecentChatPayload(2, cfg.scanRole, cfg.skipGreeting !== false, true);
        if (!active()) return;
        crewText = WardrobeCasting.recentText(payload.rawText, payload.wardrobeFloors || payload.floors);
        crewStore = store;
        crewMessage = reopen ? '' : ['已刷新 ' + new Date().toLocaleTimeString(), message].filter(Boolean).join(' · ');
        renderCrew();
        if (reopen) {
          showDlg(crewDlg);
          OverlayStack.push('wardrobe-crew', closeCrewDrawer, () => isOpen(crewDlg));
        }
        syncStatusEntry();
      } catch (err) {
        if (!active()) return;
        const error = '剧组刷新失败 · ' + (err?.message || String(err));
        if (status) status.textContent = error;
        showToast(error, true);
      } finally {
        if (active() && btn) btn.disabled = false;
      }
    }

    function openCrewDrawer() {
      return refreshCrew(true);
    }

    function syncStatusEntry(modal = topDoc.getElementById(MODAL_ID)) {
      if (!modal) return;
      const btn = modal.querySelector('#fg_open_wardrobe_crew');
      if (!btn) return;
      const ws = typeof DirectorBridge !== 'undefined' ? DirectorBridge.getWardrobeSettings() : { wardrobeMode: '原装' };
      const modeTag = ws.wardrobeMode === '色气暴改' ? ' · 🔥暴改' : (ws.wardrobeMode === '泳装' ? ' · 👙泳装' : '');
      const mutedCnt = Array.isArray(lastMutedGreenlightHits) ? lastMutedGreenlightHits.length : 0;
      const mutedTag = mutedCnt > 0 ? ` · 静音${mutedCnt}` : '';
      btn.textContent = `🎭 剧组与衣柜${modeTag}${mutedTag}`;
      btn.classList.toggle('fg-wd-entry-hot', Boolean(modeTag || mutedCnt > 0));
    }

    function renderCrew() {
      if (!crewDlg || !crewStore) return;
      const wCfg = WardrobeCasting.getConfig();
      const ws = typeof DirectorBridge !== 'undefined' ? DirectorBridge.getWardrobeSettings() : { wardrobeMode: '原装', wardrobeGender: '仅女角' };
      const library = WardrobeCasting.readDnaLibrary();
      const dnaRecords = library?.records || {};
      const storeRoles = crewStore.roles;
      const { pendingNames } = WardrobeCasting.detectPresentAndNewRoles(crewStore, crewText, [], [], dnaRecords);
      const extra = [...new Set([...Object.keys(storeRoles), ...pendingNames])]
        .filter(name => !dnaRecords[name]).sort((a, b) => a.localeCompare(b, 'zh'));
      const sections = [
        ['全局角色', library?.globalNames || []],
        ['当前档案', library?.localNames || []],
        ['仅本聊天', extra],
      ].filter(([, names]) => names.length);
      const feedback = [crewMessage, library ? 'DNA 档案 ' + Object.keys(dnaRecords).length + ' 人' : '未读取到 DNA 档案库',
        !records.length ? '尚未导入图鉴角色库' : !cfg.enabled ? '自动扫描已暂停' : ''].filter(Boolean).join(' · ');
      const scroll = crewDlg.querySelector('.fg-wd-body')?.scrollTop || 0;
      const mutedMap = crewStore.mutedGreenlightNames || {};
      const mutedHitNames = (lastMutedGreenlightHits || []).map(h => h.roleName || cleanDisplayCharName(h.name)).filter(Boolean);
      const allMutedNames = [...new Set([...Object.keys(mutedMap).filter(k => mutedMap[k]), ...mutedHitNames])];

      const renderRole = (name, global) => {
        const saved = storeRoles[name];
        const role = saved || WardrobeCasting.createRole();
        const dna = global ? library.globals[name] : dnaRecords[name];
        const info = WardrobeCasting.dnaForm(dna?.['姓名'] || name);
        const hints = roleHints(name, role, dna);
        const mismatch = WardrobeCasting.skinMismatch(role, hints);
        const canon = role.identityMode === 'fanwork' || (role.identityMode !== 'oc' && WardrobeCasting.dnaHasFanworkIp(dna));
        const expanded = crewExpanded.has(name);
        const safeName = escapeHtml(name);

        if (global && dna !== dnaRecords[name]) {
          return `<article class="fg-wd-role-card"><strong>${safeName} · 全局</strong><span class="fg-wd-muted">${escapeHtml(traitLabel(WardrobeCasting.getRoleTraitHints(null, dna)))} · 本卡有同名副本，选皮请用下方本卡档案</span></article>`;
        }
        let castPillText = '🎬 待试镜 · 选皮套 / 指定本尊 ▾';
        let castPillCls = 'pending';
        if (role.castStatus === 'canon' && role.boundCanonCid) {
          castPillText = `🌟 本尊：${recLabelByCid(role.boundCanonCid)} · 换形态 ▾`;
          castPillCls = 'canon';
        } else if (role.castStatus === 'bound' && role.castingPrimaryCid) {
          const pLbl = recLabelByCid(role.castingPrimaryCid);
          const sLbl = role.castingSecondaryCid ? ` + 0.45 ${recLabelByCid(role.castingSecondaryCid)}` : '';
          castPillText = `🎭 皮套：${pLbl}${sLbl} · 换脸 ▾`;
          castPillCls = 'bound';
        } else if (role.castStatus === 'native_bo') {
          castPillText = '🎨 原生画风（不套皮）· 改选 ▾';
          castPillCls = 'native';
        } else if (canon) {
          castPillText = '🌟 同人本尊（自动绿灯）· 指定准确形态 ▾';
          castPillCls = 'canon';
        }

        const slotCount = ['basePrompt', 'eroticPrompt', 'swimsuitPrompt'].filter(k => Boolean(role[k])).length;
        const slotsHtml = expanded ? `<div class="fg-wd-slots">
          <div class="fg-wd-slot-note">换脸/切形态不会清空下方三套已定妆衣柜；点「标脏换新款」可让下轮重设计。</div>
          ${SLOT_META.map((sm) => {
            const val = role[sm.key + 'Prompt'] || '';
            const isDirty = sm.dirtyKey ? Boolean(role[sm.dirtyKey]) : false;
            const isEd = editingSlot && editingSlot.roleName === name && editingSlot.slot === sm.key;
            return `<div class="fg-wd-slot">
              <div class="fg-dir-top">
                <span class="fg-wd-slot-lbl">${sm.label}${isDirty ? ' <em class="fg-wd-dirty">待换新款</em>' : ''}</span>
                <div class="fg-dir-row fg-wd-slot-acts">
                  <button type="button" data-wd-act="edit-slot" data-wd-role="${safeName}" data-wd-slot="${sm.key}">✏️ 手改</button>
                  ${sm.dirtyKey ? `<button type="button" data-wd-act="dirty-slot" data-wd-role="${safeName}" data-wd-slot="${sm.key}"${val ? '' : ' disabled'}>🔄 换新款</button>` : ''}
                  ${val ? `<button type="button" data-wd-act="clear-slot" data-wd-role="${safeName}" data-wd-slot="${sm.key}">清空</button>` : ''}
                </div>
              </div>
              ${isEd ? `<div class="fg-wd-edit-box">
                <textarea class="fg-wd-textarea" id="fg_wd_slot_input" rows="3" placeholder="输入英文画图服装词（如 white sundress, ribbon...）">${escapeHtml(val)}</textarea>
                <div class="fg-dir-row fg-dir-custom-acts">
                  <button type="button" data-wd-act="cancel-slot">取消</button>
                  <button type="button" class="fg-dir-primary" data-wd-act="save-slot" data-wd-role="${safeName}" data-wd-slot="${sm.key}">保存定妆</button>
                </div>
              </div>` : `<div class="fg-wd-slot-val">${val ? escapeHtml(val) : '<span class="fg-wd-muted">未定妆（触发该模式时由下轮 &lt;wardrobe_save&gt; 自动捕获）</span>'}</div>`}
            </div>`;
          }).join('')}
        </div>` : '';

        return `<article class="fg-wd-role-card">
          <div class="fg-wd-role-line1">
            <div class="fg-wd-role-title">
              <strong>${safeName}</strong>
              ${info.status ? '<span class="fg-wd-chip-soft">' + escapeHtml(info.status) + '</span>' : ''}
              ${canon ? '<span class="fg-dir-badge">同人本尊</span>' : ''}
              ${!saved && !dna ? '<span class="fg-wd-chip-soft">正文识别</span>' : ''}
            </div>
            <div class="fg-dir-segment fg-wd-seg">${ID_BTNS.map(([k, lbl]) =>
              `<button type="button" data-wd-act="identity" data-wd-role="${safeName}" data-wd-val="${k}" aria-pressed="${role.identityMode === k}">${lbl}</button>`
            ).join('')}</div>
            ${saved ? `<button type="button" class="fg-wd-del" data-wd-act="del-role" data-wd-role="${safeName}" title="仅从当前聊天剧组移除">🗑️</button>` : ''}
          </div>
          <div class="fg-wd-traits">${escapeHtml(traitLabel(hints))}
            ${role.genderHint || role.hairHint || role.eyeHint ? '<span class="fg-wd-chip-soft">含手动提示</span>' : ''}
            ${mismatch ? '<span class="fg-wd-warn-badge">已选皮套与当前条件不符，可重新选皮</span>' : ''}
          </div>
          <div class="fg-wd-role-cast">
            <button type="button" class="fg-wd-cast-pill ${castPillCls}" data-wd-act="open-picker" data-wd-role="${safeName}">${escapeHtml(castPillText)}</button>
          </div>
          <div class="fg-wd-role-line2">
            <div class="fg-dir-segment fg-wd-seg fg-wd-ov-seg">${OVERRIDE_BTNS.map(([k, lbl]) =>
              `<button type="button" data-wd-act="override" data-wd-role="${safeName}" data-wd-val="${k}" aria-pressed="${role.outfitOverride === k}">${lbl}</button>`
            ).join('')}</div>
            <div class="fg-dir-row fg-wd-role-tools">
              <button type="button" data-wd-act="hardlock" data-wd-role="${safeName}" aria-pressed="${Boolean(role.hardLockOutfit)}" title="焊死定妆：禁止因剧情或换装自动标脏">🔒 焊死</button>
              <button type="button" data-wd-act="dirty-active" data-wd-role="${safeName}" title="把当前生效暴改/泳装槽标脏，下轮重设计新款">🔄 换新款</button>
              <button type="button" data-wd-act="toggle-slots" data-wd-role="${safeName}" aria-pressed="${expanded}">👗 衣柜(${slotCount}/3) ${expanded ? '▴' : '▾'}</button>
            </div>
          </div>
          ${slotsHtml}
        </article>`;
      };
      const roleCardsHtml = sections.length ? sections.map(([title, names]) =>
        `<section class="fg-wd-role-list"><h3>${title} · ${names.length}</h3>${names.map(n => renderRole(n, title === '全局角色')).join('')}</section>`
      ).join('') : `<div class="fg-wd-empty">
        当前聊天暂无剧组角色。你可以点上方「➕ 添加角色」或「🎯 下轮试镜」，也可以直接在聊天里推进剧情自动识别。
      </div>`;

      crewDlg.innerHTML = `<section class="fg-dir-dialog fg-wd-dialog-box">
        <header class="fg-dir-top fg-wd-hd">
          <div class="fg-dir-row" style="flex-wrap:wrap;gap:6px;">
            <h2>🎭 剧组选角与衣柜</h2>
            <span class="fg-dir-badge" title="${escapeHtml(crewStore.chatKey)}">本聊天独立存档 · ${escapeHtml(shortChatLabel(crewStore.chatKey))}</span>
            <span class="fg-wd-chip-soft">全局：${escapeHtml(ws.wardrobeMode)} · ${escapeHtml(ws.wardrobeGender)}</span>
          </div>
          <button type="button" data-wd-act="close-crew" aria-label="关闭剧组与衣柜">×</button>
        </header>
        <div class="fg-dir-scroll fg-wd-body">
          <div class="fg-wd-toolbar">
            <div class="fg-wd-toggles">
              <button type="button" data-wd-act="cfg-bool" data-wd-key="wardrobeAutoAudition" aria-pressed="${Boolean(wCfg.wardrobeAutoAudition)}">自动试镜</button>
              <button type="button" data-wd-act="cfg-bool" data-wd-key="wardrobeLockBaseWhenNoDna" aria-pressed="${Boolean(wCfg.wardrobeLockBaseWhenNoDna)}">无DNA锁首套原装</button>
              <button type="button" data-wd-act="cfg-bool" data-wd-key="wardrobeProtectCanonOutfit" aria-pressed="${Boolean(wCfg.wardrobeProtectCanonOutfit)}">真同人原装保护</button>
              <button type="button" data-wd-act="cfg-bool" data-wd-key="wardrobeStrictHairEye" aria-pressed="${Boolean(wCfg.wardrobeStrictHairEye)}" title="开启后仅匹配与档案库发色和瞳色完全一致的候选角色，绝不用异瞳或双色发凑数">严格发瞳一致</button>
              <label class="fg-wd-minposts">热度门槛
                <select id="fg_wd_min_posts">
                  ${[0, 50, 100, 300].map(v => `<option value="${v}"${wCfg.wardrobeMinPosts === v ? ' selected' : ''}>${v === 0 ? '不限(0)' : '≥ ' + v}</option>`).join('')}
                </select>
              </label>
            </div>
            <div class="fg-wd-actions">
              <button type="button" data-wd-act="toggle-add" aria-pressed="${addRoleOpen}">➕ 添加角色</button>
              <button type="button" data-wd-act="arm-audition" aria-pressed="${Boolean(crewStore.manualAuditionArmed)}">${crewStore.manualAuditionArmed ? '🎯 已预约下轮试镜' : '🎯 下轮试镜'}</button>
              <button id="fg_wd_refresh" type="button" data-wd-act="refresh-crew">🔄 刷新</button>
            </div>
          </div>
          <div class="fg-wd-muted" id="fg_wd_refresh_status" role="status" aria-live="polite">${escapeHtml(feedback)}</div>
          ${addRoleOpen ? `<div class="fg-wd-add-box">
            <input type="text" id="fg_wd_add_name" class="fg-dir-custom-input" placeholder="输入角色名（如：林小希、贝莉卡）" maxlength="40" />
            <div class="fg-dir-row" style="flex-wrap:wrap;">
              <select id="fg_wd_add_gender" class="fg-wd-sel">
                <option value="">性别提示: 不限</option><option value="女">女</option><option value="男">男</option>
              </select>
              <input type="text" id="fg_wd_add_hair" class="fg-dir-custom-input" style="flex:1;min-width:110px;" placeholder="可选发色（如：银发 / pink）" maxlength="24" />
              <input type="text" id="fg_wd_add_eye" class="fg-dir-custom-input" style="flex:1;min-width:110px;" placeholder="可选瞳色（如：绿瞳 / 异色瞳）" maxlength="24" />
              <button type="button" class="fg-dir-primary" data-wd-act="submit-add">加入本聊天剧组</button>
            </div>
          </div>` : ''}
          ${allMutedNames.length ? `<div class="fg-wd-muted-bar">
            <div class="fg-wd-muted-hd">🔇 本聊天已静默同名野生绿灯（不影响全局屏蔽名单）：</div>
            <div class="fg-wd-muted-chips">${allMutedNames.map(n =>
              `<button type="button" data-wd-act="unmute-name" data-wd-role="${escapeHtml(n)}" title="点击在本聊天恢复该名称的自动绿灯">↩️ 恢复「${escapeHtml(n)}」</button>`
            ).join('')}</div>
          </div>` : ''}
          <div class="fg-wd-role-list">${roleCardsHtml}</div>
        </div>
      </section>`;
      const body = crewDlg.querySelector('.fg-wd-body');
      if (body) body.scrollTop = scroll;
    }

    async function mutateStore(fn, toastMsg = '') {
      const store = await WardrobeCasting.loadChatStore();
      const res = await fn(store);
      if (res === false) return;
      crewStore = await WardrobeCasting.saveChatStore(store);
      renderCrew();
      syncStatusEntry();
      if (toastMsg && typeof showToast === 'function') showToast(toastMsg);
    }

    async function submitAddRole() {
      const nameEl = crewDlg?.querySelector('#fg_wd_add_name');
      const genderEl = crewDlg?.querySelector('#fg_wd_add_gender');
      const hairEl = crewDlg?.querySelector('#fg_wd_add_hair');
      const eyeEl = crewDlg?.querySelector('#fg_wd_add_eye');
      const name = String(nameEl?.value || '').trim();
      if (!name || /[|<>\r\n]/.test(name)) {
        if (typeof showToast === 'function') showToast('请输入有效的角色名（不含 | < > 换行）');
        return;
      }
      const genderHint = String(genderEl?.value || '');
      const hairHint = String(hairEl?.value || '').trim();
      const eyeHint = String(eyeEl?.value || '').trim();
      addRoleOpen = false;
      await mutateStore((store) => {
        store.roles[name] = WardrobeCasting.createRole({ ...(store.roles[name] || {}), genderHint, hairHint, eyeHint });
      }, `已将「${name}」加入本聊天剧组`);
    }

    function onCrewChange(e) {
      if (e.target && e.target.id === 'fg_wd_min_posts') {
        const v = Number(e.target.value);
        try {
          WardrobeCasting.updateConfig({ wardrobeMinPosts: v });
          renderCrew();
        } catch {}
      }
    }

    function onCrewClick(e) {
      if (e.target === crewDlg) { e.stopPropagation(); closeCrewDrawer(); return; }
      const btn = e.target.closest?.('[data-wd-act]');
      if (!btn || btn.disabled) return;
      e.stopPropagation();
      const act = btn.dataset.wdAct;
      const roleName = btn.dataset.wdRole || '';
      const val = btn.dataset.wdVal || '';
      const slot = btn.dataset.wdSlot || '';

      if (act === 'close-crew') { closeCrewDrawer(); return; }
      if (act === 'refresh-crew') { void refreshCrew(); return; }
      if (crewStore?.chatKey !== chatKey()) { void refreshCrew(); return; }
      if (act === 'toggle-add') {
        addRoleOpen = !addRoleOpen;
        renderCrew();
        if (addRoleOpen) crewDlg.querySelector('#fg_wd_add_name')?.focus?.();
        return;
      }
      if (act === 'submit-add') { submitAddRole().catch(() => {}); return; }
      if (act === 'cfg-bool') {
        const key = btn.dataset.wdKey;
        const cur = WardrobeCasting.getConfig()[key];
        try { WardrobeCasting.updateConfig({ [key]: !cur }); renderCrew(); } catch {}
        return;
      }
      if (act === 'arm-audition') {
        mutateStore((store) => { store.manualAuditionArmed = !store.manualAuditionArmed; },
          crewStore?.manualAuditionArmed ? '已取消下轮试镜预约' : '🎯 已预约下轮试镜池').catch(() => {});
        return;
      }
      if (act === 'unmute-name' && roleName) {
        mutateStore((store) => {
          delete store.mutedGreenlightNames[roleName];
          if (store.roles[roleName]?.identityMode === 'oc') store.roles[roleName].identityMode = 'auto';
        }, `已在本聊天恢复「${roleName}」绿灯`).catch(() => {});
        return;
      }
      if (act === 'identity' && roleName) {
        mutateStore((store) => {
          const role = store.roles[roleName] || WardrobeCasting.createRole();
          role.identityMode = val;
          if (val === 'fanwork') {
            delete store.mutedGreenlightNames[roleName];
            role.castingPrimaryCid = '';
            role.castingSecondaryCid = '';
            if (!role.boundCanonCid) role.castStatus = 'pending';
          } else if (val === 'oc') {
            role.boundCanonCid = '';
            if (role.castStatus === 'canon') role.castStatus = role.castingPrimaryCid ? 'bound' : 'pending';
            store.mutedGreenlightNames[roleName] = true;
          }
          store.roles[roleName] = role;
        }).catch(() => {});
        return;
      }
      if (act === 'override' && roleName) {
        mutateStore((store) => {
          const role = store.roles[roleName] || WardrobeCasting.createRole();
          role.outfitOverride = val;
          store.roles[roleName] = role;
        }).catch(() => {});
        return;
      }
      if (act === 'hardlock' && roleName) {
        mutateStore((store) => {
          const role = store.roles[roleName] || WardrobeCasting.createRole();
          role.hardLockOutfit = !role.hardLockOutfit;
          store.roles[roleName] = role;
        }).catch(() => {});
        return;
      }
      if (act === 'dirty-active' && roleName) {
        mutateStore((store) => {
          const role = store.roles[roleName] || WardrobeCasting.createRole();
          const ws = typeof DirectorBridge !== 'undefined' ? DirectorBridge.getWardrobeSettings() : { wardrobeMode: '原装' };
          const target = role.outfitOverride === 'swimsuit' || (role.outfitOverride === 'follow' && ws.wardrobeMode === '泳装')
            ? 'swimsuitDirty' : 'eroticDirty';
          role.hardLockOutfit = false;
          role[target] = true;
          store.roles[roleName] = role;
        }, `已标脏「${roleName}」定妆，下轮将重新设计新款`).catch(() => {});
        return;
      }
      if (act === 'del-role' && roleName) {
        mutateStore((store) => {
          delete store.roles[roleName];
          delete store.mutedGreenlightNames[roleName];
          crewExpanded.delete(roleName);
        }, `已从本聊天剧组移除「${roleName}」`).catch(() => {});
        return;
      }
      if (act === 'toggle-slots' && roleName) {
        if (crewExpanded.has(roleName)) crewExpanded.delete(roleName);
        else crewExpanded.add(roleName);
        editingSlot = null;
        renderCrew();
        return;
      }
      if (act === 'edit-slot' && roleName && slot) {
        editingSlot = { roleName, slot };
        crewExpanded.add(roleName);
        renderCrew();
        crewDlg.querySelector('#fg_wd_slot_input')?.focus?.();
        return;
      }
      if (act === 'cancel-slot') {
        editingSlot = null;
        renderCrew();
        return;
      }
      if (act === 'save-slot' && roleName && slot) {
        const text = String(crewDlg.querySelector('#fg_wd_slot_input')?.value || '').trim();
        editingSlot = null;
        mutateStore((store) => {
          const role = store.roles[roleName] || WardrobeCasting.createRole();
          role[slot + 'Prompt'] = text;
          if (slot === 'erotic') role.eroticDirty = false;
          if (slot === 'swimsuit') role.swimsuitDirty = false;
          store.roles[roleName] = role;
        }, `已保存「${roleName}」${slot} 衣柜定妆`).catch(() => {});
        return;
      }
      if (act === 'dirty-slot' && roleName && slot) {
        mutateStore((store) => {
          const role = store.roles[roleName] || WardrobeCasting.createRole();
          if (slot === 'erotic') role.eroticDirty = true;
          if (slot === 'swimsuit') role.swimsuitDirty = true;
          role.hardLockOutfit = false;
          store.roles[roleName] = role;
        }, '已标记待换新款').catch(() => {});
        return;
      }
      if (act === 'clear-slot' && roleName && slot) {
        mutateStore((store) => {
          const role = store.roles[roleName] || WardrobeCasting.createRole();
          role[slot + 'Prompt'] = '';
          if (slot === 'erotic') role.eroticDirty = false;
          if (slot === 'swimsuit') role.swimsuitDirty = false;
          store.roles[roleName] = role;
        }, '已清空该衣柜槽位').catch(() => {});
        return;
      }
      if (act === 'open-picker' && roleName) {
        const role = crewStore?.roles?.[roleName];
        const dna = WardrobeCasting.readChatu8DnaRecords()?.[roleName];
        const preferCatalog = role?.identityMode === 'fanwork' || role?.castStatus === 'canon' ||
          (role?.identityMode !== 'oc' && WardrobeCasting.dnaHasFanworkIp(dna));
        openPickerDrawer(roleName, preferCatalog ? 'catalog' : 'smart').catch(() => {});
      }
    }

    // ==================== 双 Tab 选角 & 28万全库自由挑 / 本尊选型抽屉 ====================
    async function openPickerDrawer(roleName, initialTab = 'smart') {
      if (!ensureDialogs()) return;
      const key = chatKey(), id = ++pickerRequest;
      clearTimeout(pickerState.searchTimer);
      const store = await WardrobeCasting.loadChatStore(key);
      if (id !== pickerRequest || key !== chatKey()) return;
      crewStore = store;
      pickerState.roleName = roleName;
      pickerState.loading = false;
      pickerState.message = '';
      pickerState.tab = initialTab;
      pickerState.query = initialTab === 'catalog' ? WardrobeCasting.dnaForm(roleName).base : '';
      pickerState.gender = '';
      pickerState.hairMask = 0;
      pickerState.eyeMask = 0;
      pickerState.minPosts = 0;
      pickerState.page = 1;
      pickerState.smartItems = [];
      pickerState.catalogItems = [];
      pickerState.catalogTotal = 0;
      renderPicker();
      showDlg(pickerDlg);
      OverlayStack.push('wardrobe-picker', closePickerDrawer, () => isOpen(pickerDlg));
      if (initialTab === 'smart') await loadPickerSmart();
      else await loadPickerCatalog();
    }

    async function loadPickerSmart(reroll = false) {
      const roleName = pickerState.roleName;
      if (!roleName) return;
      const id = ++pickerRequest, key = chatKey();
      clearTimeout(pickerState.searchTimer);
      const previousCids = reroll ? pickerState.smartItems.map(item => item.cid) : [];
      pickerState.message = '';
      pickerState.loading = true;
      renderPicker();
      try {
        const store = await WardrobeCasting.loadChatStore(key);
        if (id !== pickerRequest || key !== chatKey()) return;
        crewStore = store;
        const role = store.roles[roleName] || WardrobeCasting.createRole();
        const dna = WardrobeCasting.readChatu8DnaRecords()?.[roleName];
        const items = await WardrobeCasting.sampleCastingCandidates({
          chatStore: store, seedKey: roleName, rerollNonce: role.rerollNonce || 0,
          ...roleHints(roleName, role, dna), previousCids,
          keepSkinTraits: Boolean(role.keepSkinTraits), limit: 8,
        });
        if (id !== pickerRequest || key !== chatKey()) return;
        pickerState.smartItems = items;
        if (reroll && items.length && items.every(s => previousCids.includes(s.cid))) {
          pickerState.message = '没有更多符合条件的新角色，已保留同条件候选。';
        }
      } catch (err) {
        if (id !== pickerRequest) return;
        pickerState.smartItems = [];
        pickerState.message = '读取推荐失败 · ' + err.message;
      } finally {
        if (id === pickerRequest && key === chatKey()) {
          pickerState.loading = false;
          renderPicker();
        }
      }
    }

    async function loadPickerCatalog() {
      const id = ++pickerRequest, key = chatKey();
      clearTimeout(pickerState.searchTimer);
      pickerState.message = '';
      pickerState.loading = true;
      renderPicker();
      try {
        const res = await WardrobeCasting.queryCastingCatalog({
          query: pickerState.query,
          gender: pickerState.gender,
          hairMask: pickerState.hairMask,
          eyeMask: pickerState.eyeMask,
          minPosts: pickerState.minPosts,
          page: pickerState.page,
          pageSize: 24,
        });
        if (id !== pickerRequest || key !== chatKey()) return;
        pickerState.catalogTotal = res.total;
        pickerState.catalogItems = res.items;
      } catch (err) {
        if (id !== pickerRequest) return;
        pickerState.catalogItems = [];
        pickerState.catalogTotal = 0;
        pickerState.message = '检索失败 · ' + err.message;
      } finally {
        if (id === pickerRequest && key === chatKey()) {
          pickerState.loading = false;
          renderPicker();
        }
      }
    }

    function renderPicker() {
      if (!pickerDlg) return;
      const roleName = pickerState.roleName;
      const role = crewStore?.roles?.[roleName] || WardrobeCasting.createRole();
      const safeRole = escapeHtml(roleName);
      const dna = WardrobeCasting.readChatu8DnaRecords()?.[roleName];
      const hints = roleHints(roleName, role, dna);
      const totalPages = Math.max(1, Math.ceil(pickerState.catalogTotal / 24));
      const curDesc = role.castStatus === 'canon' && role.boundCanonCid
        ? `当前本尊：${recLabelByCid(role.boundCanonCid)}`
        : (role.castStatus === 'bound' && role.castingPrimaryCid
          ? `当前主皮套：${recLabelByCid(role.castingPrimaryCid)}${role.castingSecondaryCid ? ' + 副皮套：' + recLabelByCid(role.castingSecondaryCid) : ''}`
          : (role.castStatus === 'native_bo' ? '当前：原生画风（不套皮）' : '当前：尚未绑定'));

      let bodyHtml = '';
      if (pickerState.tab === 'smart') {
        const cards = pickerState.loading
          ? '<div class="fg-wd-empty">正在异步抽取去衣纯骨样本…</div>'
          : (pickerState.smartItems.length ? pickerState.smartItems.map((s) => {
            const wLbl = (s.wtag && workByTag.get(s.wtag)?.cnLabel) || s.wtag;
            const cName = recLabelByCid(s.cid);
            const isPrim = role.castingPrimaryCid === s.cid;
            const isSec = role.castingSecondaryCid === s.cid;
            return `<div class="fg-wd-cand">
              <div class="fg-dir-top">
                <strong>${escapeHtml(s.code)} · ${escapeHtml(cName)}</strong>
                <span class="fg-wd-chip-soft">${escapeHtml(wLbl)}${s.posts ? ' · 热度 ' + s.posts : ''}</span>
              </div>
              <div class="fg-wd-traits">${escapeHtml(traitLabel({ genderMask: s.trait & 3, hairMask: s.trait, eyeMask: s.trait, hairLength: s.hairLength }))}</div>
              <div class="fg-wd-cand-meta">${escapeHtml(s.ctag)} · ${escapeHtml(s.description)}</div>
              <div class="fg-wd-cand-acts">
                <button type="button" data-wp-act="pick-primary" data-wp-cid="${escapeHtml(s.cid)}" aria-pressed="${isPrim}">选为主皮套</button>
                <button type="button" data-wp-act="pick-secondary" data-wp-cid="${escapeHtml(s.cid)}" aria-pressed="${isSec}">+ 0.45 混血副皮套</button>
              </div>
            </div>`;
          }).join('') : `<div class="fg-wd-empty">${WardrobeCasting.getConfig().wardrobeStrictHairEye ? '严格发色+瞳色完全一致条件下没有可用候选。可去剧组顶栏关闭「严格发瞳一致」放宽，或切去全库手选。' : '没有符合条件的候选。请检查图鉴角色库、性别与发色，也可以切换至全库手选。'}</div>`);

        bodyHtml = `<div class="fg-wd-toolbar">
          <div class="fg-wd-toggles">
            <button type="button" data-wp-act="reroll"${pickerState.loading ? ' disabled' : ''}>🎲 换一批</button>
            <button type="button" data-wp-act="toggle-keep-traits" aria-pressed="${Boolean(role.keepSkinTraits)}" title="保留该皮套原本的兽耳/光环/眼镜/翅膀等标志特征">✨ 保留皮套特征</button>
            <button type="button" data-wp-act="set-native" aria-pressed="${role.castStatus === 'native_bo'}">🎨 原生画风(不套皮)</button>
            ${WardrobeCasting.getConfig().wardrobeStrictHairEye ? '<span class="fg-dir-badge">🎯 严格发瞳一致</span>' : ''}
          </div>
          ${role.castingSecondaryCid ? '<button type="button" data-wp-act="clear-secondary">清除副皮套</button>' : ''}
        </div>
        <div class="fg-wd-cand-grid">${cards}</div>`;
      } else {
        const rows = pickerState.loading
          ? '<div class="fg-wd-empty">正在检索 28 万角色全库…</div>'
          : (pickerState.catalogItems.length ? pickerState.catalogItems.map((item) => {
            const wLbl = (item.wtag && workByTag.get(item.wtag)?.cnLabel) || item.wtag || '未归类';
            const isCanon = role.castStatus === 'canon' && role.boundCanonCid === item.cid;
            const isPrim = role.castingPrimaryCid === item.cid;
            const isSec = role.castingSecondaryCid === item.cid;
            return `<div class="fg-wd-cand">
              <div class="fg-dir-top">
                <strong>${escapeHtml(cleanDisplayCharName(item.name))}</strong>
                <div class="fg-dir-row" style="flex-wrap:wrap;gap:4px;">
                  ${item.canonInUse ? '<span class="fg-wd-warn-badge">⚠️ 本尊已在场</span>' : ''}
                  ${item.alreadyBoundBy && item.alreadyBoundBy !== roleName ? `<span class="fg-wd-warn-badge">📌 已被「${escapeHtml(item.alreadyBoundBy)}」占用</span>` : ''}
                  <span class="fg-wd-chip-soft">${escapeHtml(wLbl)}${item.posts ? ' · ' + item.posts : ''}</span>
                </div>
              </div>
              <div class="fg-wd-traits">${escapeHtml(traitLabel({ genderMask: item.trait & 3, hairMask: item.trait, eyeMask: item.trait }))}</div>
              <div class="fg-wd-cand-meta">${escapeHtml(item.ctag || item.cid)}</div>
              <div class="fg-wd-cand-acts">
                <button type="button" data-wp-act="pick-canon" data-wp-cid="${escapeHtml(item.cid)}" aria-pressed="${isCanon}" title="把该条指定为「${safeRole}」在本聊天的准确同人本尊标签/形态">🎯 指定为本尊标签</button>
                <button type="button" data-wp-act="pick-primary" data-wp-cid="${escapeHtml(item.cid)}" data-wp-collision="${item.canonInUse ? '1' : ''}" aria-pressed="${isPrim}">选为主皮套</button>
                <button type="button" data-wp-act="pick-secondary" data-wp-cid="${escapeHtml(item.cid)}" data-wp-collision="${item.canonInUse ? '1' : ''}" aria-pressed="${isSec}">+ 0.45 副皮套</button>
              </div>
            </div>`;
          }).join('') : '<div class="fg-wd-empty">未找到匹配角色，试试放宽关键词或筛选条件。</div>');

        bodyHtml = `<div class="fg-wd-cat-bar">
          <div class="fg-dir-row" style="width:100%;">
            <input type="text" id="fg_wd_cat_q" class="fg-dir-custom-input" style="flex:1;" value="${escapeHtml(pickerState.query)}" placeholder="搜角色名 / 英文tag / 作品tag..." />
            <button type="button" data-wp-act="fill-role-name" title="填入当前角色名快速找同人本尊形态">搜「${safeRole}」</button>
            <button type="button" class="fg-dir-primary" data-wp-act="cat-search">搜索</button>
          </div>
          <div class="fg-wd-cat-filters">
            <select id="fg_wd_cat_gender" class="fg-wd-sel">
              <option value=""${!pickerState.gender ? ' selected' : ''}>性别: 全部</option>
              <option value="女"${pickerState.gender === '女' ? ' selected' : ''}>女</option>
              <option value="男"${pickerState.gender === '男' ? ' selected' : ''}>男</option>
            </select>
            <select id="fg_wd_cat_hair" class="fg-wd-sel">${HAIR_OPTS.map(([v, l]) => `<option value="${v}"${pickerState.hairMask === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
            <select id="fg_wd_cat_eye" class="fg-wd-sel">${EYE_OPTS.map(([v, l]) => `<option value="${v}"${pickerState.eyeMask === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
            <select id="fg_wd_cat_posts" class="fg-wd-sel">${[0, 50, 100, 300].map(v => `<option value="${v}"${pickerState.minPosts === v ? ' selected' : ''}>${v === 0 ? '热度: 不限' : '热度 ≥ ' + v}</option>`).join('')}</select>
          </div>
        </div>
        <div class="fg-wd-cand-grid">${rows}</div>
        <div class="fg-dir-top fg-wd-pager">
          <span class="fg-wd-muted">共 ${pickerState.catalogTotal.toLocaleString()} 条 · 第 ${pickerState.page} / ${totalPages} 页</span>
          <div class="fg-dir-row">
            <button type="button" data-wp-act="cat-prev"${pickerState.page <= 1 ? ' disabled' : ''}>‹ 上页</button>
            <button type="button" data-wp-act="cat-next"${pickerState.page >= totalPages ? ' disabled' : ''}>下页 ›</button>
          </div>
        </div>`;
      }

      pickerDlg.innerHTML = `<section class="fg-dir-dialog fg-wd-dialog-box">
        <header class="fg-dir-top fg-wd-hd">
          <div>
            <h2>🎬 为「${safeRole}」选皮套 / 指定本尊</h2>
            <div class="fg-wd-traits">${escapeHtml(traitLabel(hints))}${pickerState.tab === 'smart' ? ' · 按已识别的性别和发色筛选' : ' · 全库手选'}</div>
            <div class="fg-wd-muted" style="font-size:12px;">${escapeHtml(curDesc)} · 换脸完整保留三套衣柜</div>
          </div>
          <button type="button" data-wp-act="close-picker" aria-label="关闭选角抽屉">×</button>
        </header>
        <div class="fg-wd-tabs">
          <button type="button" data-wp-act="tab" data-wp-tab="smart" aria-pressed="${pickerState.tab === 'smart'}">✨ 智能推荐自选</button>
          <button type="button" data-wp-act="tab" data-wp-tab="catalog" aria-pressed="${pickerState.tab === 'catalog'}">🌐 28万全库自由挑 & 指定本尊</button>
        </div>
        <div class="fg-dir-scroll fg-wd-body">
          ${pickerState.message ? '<div role="status" class="fg-wd-muted">' + escapeHtml(pickerState.message) + '</div>' : ''}
          ${bodyHtml}
        </div>
      </section>`;
    }

    function onPickerInput(e) {
      if (e.target && e.target.id === 'fg_wd_cat_q') {
        pickerState.query = e.target.value;
        clearTimeout(pickerState.searchTimer);
        pickerState.searchTimer = setTimeout(() => {
          pickerState.page = 1;
          loadPickerCatalog().catch(() => {});
        }, 220);
      }
    }

    function onPickerFilterChange(e) {
      const id = e.target?.id;
      if (id === 'fg_wd_cat_gender') pickerState.gender = e.target.value;
      else if (id === 'fg_wd_cat_hair') pickerState.hairMask = Number(e.target.value) || 0;
      else if (id === 'fg_wd_cat_eye') pickerState.eyeMask = Number(e.target.value) || 0;
      else if (id === 'fg_wd_cat_posts') pickerState.minPosts = Number(e.target.value) || 0;
      else return;
      pickerState.page = 1;
      loadPickerCatalog().catch(() => {});
    }

    function onPickerClick(e) {
      if (e.target === pickerDlg) { e.stopPropagation(); closePickerDrawer(); return; }
      const btn = e.target.closest?.('[data-wp-act]');
      if (!btn || btn.disabled) return;
      e.stopPropagation();
      const act = btn.dataset.wpAct;
      const cid = btn.dataset.wpCid || '';
      const roleName = pickerState.roleName;

      if (act === 'close-picker') { closePickerDrawer(); return; }
      if (crewStore?.chatKey !== chatKey()) { closeCrewDrawer(); return; }
      if (act === 'tab') {
        pickerState.tab = btn.dataset.wpTab === 'catalog' ? 'catalog' : 'smart';
        if (pickerState.tab === 'smart') loadPickerSmart().catch(() => {});
        else loadPickerCatalog().catch(() => {});
        return;
      }
      if (act === 'fill-role-name') {
        pickerState.query = roleName;
        pickerState.page = 1;
        loadPickerCatalog().catch(() => {});
        return;
      }
      if (act === 'cat-search') {
        pickerState.query = String(pickerDlg.querySelector('#fg_wd_cat_q')?.value || '');
        pickerState.page = 1;
        loadPickerCatalog().catch(() => {});
        return;
      }
      if (act === 'cat-prev' && pickerState.page > 1) {
        pickerState.page--;
        loadPickerCatalog().catch(() => {});
        return;
      }
      if (act === 'cat-next') {
        pickerState.page++;
        loadPickerCatalog().catch(() => {});
        return;
      }
      if (act === 'reroll') {
        btn.disabled = true;
        const id = pickerRequest;
        mutateStore((store) => {
          const role = store.roles[roleName] || WardrobeCasting.createRole();
          role.rerollNonce = (role.rerollNonce || 0) + 1;
          store.roles[roleName] = role;
        }).then(() => { if (id === pickerRequest) return loadPickerSmart(true); }).catch(err => {
          btn.disabled = false;
          if (id === pickerRequest) { pickerState.message = '换一批失败 · ' + err.message; renderPicker(); }
        });
        return;
      }
      if (act === 'toggle-keep-traits') {
        mutateStore((store) => {
          const role = store.roles[roleName] || WardrobeCasting.createRole();
          role.keepSkinTraits = !role.keepSkinTraits;
          store.roles[roleName] = role;
        }).then(() => loadPickerSmart()).catch(() => {});
        return;
      }
      if (act === 'set-native') {
        mutateStore((store) => {
          const role = store.roles[roleName] || WardrobeCasting.createRole();
          role.castStatus = 'native_bo';
          role.boundCanonCid = '';
          role.castingPrimaryCid = '';
          role.castingSecondaryCid = '';
          store.roles[roleName] = role;
        }, `已将「${roleName}」设为原生画风（不套皮）`).then(() => closePickerDrawer()).catch(() => {});
        return;
      }
      if (act === 'clear-secondary') {
        WardrobeCasting.bindRoleSkin(roleName, { secondaryCid: '' }).then((r) => {
          if (r.ok) { crewStore = r.store; renderCrew(); renderPicker(); }
        }).catch(() => {});
        return;
      }
      if (act === 'pick-canon' && cid) {
        WardrobeCasting.setRoleCanonicalCid(roleName, cid).then((r) => {
          if (r.ok) {
            crewStore = r.store;
            renderCrew();
            syncStatusEntry();
            if (typeof showToast === 'function') showToast(`🌟 已指定「${roleName}」本聊天本尊：${recLabelByCid(cid)}`);
            closePickerDrawer();
          }
        }).catch(() => {});
        return;
      }
      if ((act === 'pick-primary' || act === 'pick-secondary') && cid) {
        if (btn.dataset.wpCollision === '1' && !topWin.confirm('该角色本尊已在本聊天在场，强行借作原创皮套可能导致撞脸，确定继续？')) {
          return;
        }
        const role = crewStore?.roles?.[roleName] || WardrobeCasting.createRole();
        const dna = WardrobeCasting.readChatu8DnaRecords()?.[roleName];
        const hints = roleHints(roleName, role, dna);
        const item = (pickerState.tab === 'smart' ? pickerState.smartItems : pickerState.catalogItems).find(s => s.cid === cid);
        if (!item) return;
        if (!WardrobeCasting.matchesTraits(item.trait, hints)) {
          if (pickerState.tab === 'smart') { void loadPickerSmart(); return; }
          if (!topWin.confirm('这位候选与当前性别或发色不符。仍要手动选用吗？')) return;
        }
        const opts = act === 'pick-primary'
          ? { primaryCid: cid }
          : { primaryCid: role.castingPrimaryCid || cid, secondaryCid: role.castingPrimaryCid ? cid : '' };
        WardrobeCasting.bindRoleSkin(roleName, opts).then((r) => {
          if (r.ok) {
            crewStore = r.store;
            renderCrew();
            renderPicker();
            if (typeof showToast === 'function') {
              showToast(act === 'pick-primary' ? `🎭 已为「${roleName}」绑定主皮套（原衣柜完好保留）` : `🧬 已为「${roleName}」叠合 0.45 混血副皮套`);
            }
            if (act === 'pick-primary') closePickerDrawer();
          }
        }).catch(() => {});
      }
    }

    return { openCrewDrawer, closeCrewDrawer, openPickerDrawer, closePickerDrawer, syncStatusEntry, cleanup };
  })();
