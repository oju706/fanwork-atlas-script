  const WardrobeUI = (() => {
    const wardrobe = WardrobeCasting, esc = value => escapeHtml(String(value ?? ''));
    const hairOptions = HAIR_BITS.map(([bit],index) => [bit,CastingMatch.hairNames[index]]);
    const eyeOptions = EYE_BITS.map(([bit],index) => [bit,CastingMatch.eyeNames[index]]);
    const genders = [[1,'女'],[2,'男']];
    const outfits = [['follow','跟随顶部设置'],['original','👗 按剧情正常穿'],['erotic','🔥 擦边走光'],['direct_peek','💋 直球走光'],['swimsuit','👙 单独穿泳装']];
    const slots = { base:'日常衣服',erotic:'走光改造（两档共用）',swimsuit:'泳装' };
    const identities = [['fanwork','原作本人'],['cos_oc','借原作长相换衣'],['oc','原创角色']];
    const chatKey = () => Chatu8SnsStore.getCurrentChatKey();
    const crewExpanded = new Set(), plans = new Map();
    let crewDlg, pickerDlg, crewStore, scene, library, pickerFocus, crewFocus, editingSlot, editName;
    let crewText = '', crewMessage = '', query = '', historyOpen = false, mutedOpen = false, addRoleOpen = false;
    let pickerState = {}, crewRequest = 0, pickerRequest = 0, viewRequest = 0;
    const select = (id, label, rows, current, empty = '未指定') => `<label>${label} <select id="${id}" class="fg-wd-sel">${(empty ? [['',empty],...rows] : rows).map(([value,text]) => `<option value="${esc(value)}"${String(current) === String(value) ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
    const button = (act,text,name = '',value = '',active) => `<button type="button" data-wd-act="${act}" data-wd-role="${esc(name)}" data-wd-val="${esc(value)}"${active === undefined ? '' : ' aria-pressed="'+active+'"'}>${esc(text)}</button>`;
    const note = text => `<div class="fg-wd-muted fg-wd-explain">${esc(text)}</div>`;
    const error = reason => showToast(String(reason.message || reason),true);
    function restoreFocus(target) {
      if (target?.isConnected) target.focus?.({ preventScroll:true });
      else if (target?.dataset?.wdRole) crewDlg?.querySelectorAll('[data-wd-act]').forEach(btn => {
        if (btn.dataset.wdRole === target.dataset.wdRole && btn.dataset.wdAct === target.dataset.wdAct) btn.focus?.({ preventScroll:true });
      });
    }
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
        crewDlg.setAttribute('aria-label', '角色长相与衣柜');
        crewDlg.addEventListener('input',onCrewSearch);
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
        pickerDlg.setAttribute('aria-label', '自己挑脸');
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
      restoreFocus(pickerFocus);
      pickerFocus = null;
    }

    function closeCrewDrawer() {
      crewRequest++;
      closePickerDrawer();
      OverlayStack.remove('wardrobe-crew');
      editingSlot = null;
      addRoleOpen = false;
      hideDlg(crewDlg);
      restoreFocus(crewFocus);
      viewRequest++;
      historyOpen = mutedOpen = false;
      editName = query = '';
      crewExpanded.clear();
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
      if (reopen) crewFocus = topDoc.activeElement;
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
        const payload = await getRecentChatPayload(2, 'all', cfg.skipGreeting !== false, true);
        if (!active()) return;
        crewText = WardrobeCasting.recentText(payload.rawText, payload.wardrobeFloors || payload.floors);
        scene = { floors:payload.wardrobeFloors || payload.floors };
        crewStore = store;
        crewMessage = reopen ? '' : ['已刷新 ' + new Date().toLocaleTimeString(), message].filter(Boolean).join(' · ');
        await renderCrew();
        if (!active()) return;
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
      const modeTag = ({ 色气暴改:' · 🔥暴改', 直球走光:' · 💋直球走光', 泳装:' · 👙泳装' })[ws.wardrobeMode] || '';
      const mutedCnt = Array.isArray(lastMutedGreenlightHits) ? lastMutedGreenlightHits.length : 0;
      const mutedTag = mutedCnt > 0 ? ` · 静音${mutedCnt}` : '';
      btn.textContent = `👗 角色长相与衣柜${modeTag}${mutedTag}`;
      btn.classList.toggle('fg-wd-entry-hot', Boolean(modeTag || mutedCnt > 0));
    }

    const roleOf = name => crewStore.roles[name] || wardrobe.createRole();
    const hintsOf = name => scene.traits.get(name) || wardrobe.auditionHints(name,roleOf(name),library.records[name],crewText,scene);
    const isCanon = (name, role) => scene.confirmed.has(name) || role.identityMode === 'fanwork' || role.castStatus === 'canon' || role.identityMode === 'auto' && wardrobe.dnaHasFanworkIp(library.records[name]);
    const faceId = (name,role) => isCanon(name,role) ? role.boundCanonCid || scene.hits.find(hit => hit.roleName === name)?.cid : role.castingPrimaryCid;
    const valueOf = id => topDoc.getElementById('fg_wd_'+id)?.value || '';
    const hot = idx => CastingMatch.postsAt(idx) ? '热度 ' + CastingMatch.postsAt(idx) : '热度未知';
    function traitForm(name = '') {
      const role = roleOf(name), skip = '忽略此项';
      return `<div class="fg-wd-add-box"><div class="fg-wd-actions">${name ? '' : '<input id="fg_wd_add_name" maxlength="80" placeholder="姓名" aria-label="姓名">'}
        ${select('fg_wd_gender','性别',[...genders,['ignore',skip]],role.ignoreGender ? 'ignore' : wardrobe.getRoleTraitHints(role).genderMask)}
        ${select('fg_wd_hair','发色',[...hairOptions,['ignore',skip]],role.ignoreHair ? 'ignore' : wardrobe.getRoleTraitHints(role).hairMask)}
        ${select('fg_wd_eyes','瞳色',[...eyeOptions,['ignore',skip]],role.ignoreEyes ? 'ignore' : wardrobe.eyeMaskOf(role.eyeHint))}
        ${select('fg_wd_length','发长',[['short','短发'],['medium','中长发'],['long','长发'],['ignore',skip]],role.hairLengthHint)}
        ${select('fg_wd_style','发型',CastingMatch.styles.map(([key,cn]) => [CastingMatch.STYLE[key],cn]).concat([['ignore',skip]]),role.hairStyleHint)}
        ${button('save-traits',name ? '保存特征' : '添加角色',name)}${name ? button('reset-traits','恢复自动读取',name) : ''}${button('cancel-traits','取消')}</div>
        ${note('手填优先，未指定的内容会从档案、角色卡和正文补齐。')}</div>`;
    }
    function showSlots(name,role) {
      return `<div class="fg-wd-slots">${Object.entries(slots).map(([slot,label]) => {
        const value = role[slot+'Prompt'], fixed = role.lockedSlots[slot];
        const editing = editingSlot?.name === name && editingSlot.slot === slot;
        const act = (key,text) => button(key,text,name,slot);
        return `<div class="fg-wd-slot"><b>${label}${fixed ? ' · 已固定' : role[slot+'Dirty'] ? ' · 等待重画' : ''}</b>
          ${editing ? `<textarea class="fg-wd-textarea" id="fg_wd_slot_input" aria-label="${label}画图词">${esc(value)}</textarea>${act('save-slot','保存')}${act('cancel-slot','取消')}` :
            `<div class="fg-wd-slot-val">${esc(value || '还没记下这套衣服，可手填或在下次穿到时记住。')}</div><div class="fg-wd-actions">${act('edit-slot','手填衣服')}${value ? act('lock',fixed ? '允许随剧情换衣' : '不随剧情换衣') + act('clear-slot','清空') : ''}${act('redraw','重画一套新衣')}</div>`}</div>`;
      }).join('')}</div>`;
    }
    function preview(plan, name, id, picker = false) {
      plans.set(id,plan);
      const words = (field,label) => `<div class="fg-wd-words"><b>${label}</b><code>${esc(plan[field] || (field === 'positive' ? '按正文描写画脸' : '无'))}</code>${plan[field] ? (picker ? pickButton('copy','复制'+label,id,field) : button('copy','复制'+label,name,field)) : ''}</div>`;
      const fields = { genderMask:'性别',hairMask:'发色',eyeMask:'瞳色',hairLength:'发长',hairStyle:'发型',ears:'兽耳',glasses:'眼镜',accentHairMask:'挑染' };
      const why = Object.entries(plan.source.fields).filter(([key]) => fields[key]).map(([key,source]) => fields[key]+'来自'+source);
      return `<div class="fg-wd-preview"><strong>本次角色画图词</strong>${words('positive','正面词')}${words('negative','排除词')}
        <details><summary>为什么这样配</summary>${esc([...plan.reasons,...why].join('；'))}<br>保留：${esc(plan.kept.join(', ') || '无额外要求')}<br>去除：${esc(plan.removed.join(', ') || '无')}<br>差异：${esc(plan.differences.join('、') || '未发现明确冲突')}</details></div>`;
    }
    function roleCard(name, skins) {
      const role = roleOf(name), hints = hintsOf(name), canon = isCanon(name,role), cid = faceId(name,role);
      const idx = idToIdx.get(cid), skin = skins.get(idx), plan = wardrobe.faceFor(role,hints,skin,canon,scene.uncertain.has(name) || scene.occupied.has(CastingMatch.person(cid)));
      const global = DirectorBridge.getWardrobeSettings();
      const choice = wardrobe.outfitChoice(role,canon,library.records[name],global.wardrobeMode,global.wardrobeGender,hints.genderMask || skin?.trait);
      const action = (act,text,val) => button(act,text,name,val);
      const switcher = (act,items,current) => `<div class="fg-wd-seg">${items.map(([key,label]) => button(act,label,name,key,current === key)).join('')}</div>`;
      const identity = canon ? '原作本人' : scene.uncertain.has(name) ? '同名，待确认身份' : role.identityMode === 'cos_oc' ? '借原作长相换衣' : '原创角色';
      const stored = Object.keys(slots).filter(slot => role[slot+'Prompt']).length;
      const ref = scene.names.get(scene.card.name) === name && !role.ignoreRef && scene.card.reference;
      const status = wardrobe.dnaForm(library.records[name]?.['姓名'] || name).status;
      const reason = role.needsReselect ? '旧记录只有第二张脸，已备份，请重新挑选。' : plan.suspended ? '档案已变化或资料暂不可用，先按正文画。' :
        ({manual_native:'你选择了不用借脸。',no_match:'暂时没有完全符合的脸，可查看近似或搜索全部。',retry:'资料还在准备，可重新读取。'})[role.castReason] || '';
      const missing = [![1,2].includes(hints.genderMask) && '性别',!hints.primaryHairBit && '主发色'].filter(Boolean);
      const currentMode = outfits.find(([key]) => key === choice.effectiveMode)?.[1];
      return `<article class="fg-wd-role-card"><div class="fg-wd-role-line1"><strong>${esc(name)}${status ? ' · '+status : ''}</strong><span class="fg-wd-chip-soft">${identity}</span>${action('remove','移出列表')}</div>
        <div class="fg-wd-traits">${esc(CastingMatch.label(hints) || '还没有外貌描述')}${missing.length ? ' · 待补'+missing.join('、') : ''} ${action('traits','补充或修改特征')}</div>
        ${editName === name ? traitForm(name) : ''}${switcher('identity',identities,role.identityMode)}${action('identity','恢复根据档案判断','auto')}
        ${ref ? `<div>角色卡提到参考：${esc(ref)}${action('reference','只借脸型','oc')}${action('reference','用原作长相换衣','cos_oc')}${action('ignore-ref','忽略')}</div>` : ''}
        <div><b>长相 · </b>${esc(cid ? recLabelByCid(cid)+' · '+(skin?.wtag || '')+' · '+hot(idx) : '按正文描写画脸')}</div>
        ${skin ? `<div>${esc(CastingMatch.label(skin))} · ${esc(plan.reasons.join('；'))}</div>` : ''}
        ${reason ? `<div role="status">${esc(reason)}</div>` : ''}${role.previousFace ? '档案更新，已换为同发色候选。'+action('undo-face','撤销') : ''}
        ${!records.length ? '<div>载入角色库后可挑脸。</div>' : ''}
        <div class="fg-wd-actions">${!canon ? action('match',cid ? '换一张' : '按特征配一张') : ''}${action('open-picker',canon ? '选择原作人物或形态' : '自己挑脸')}${!canon && (cid || role.castReason !== 'manual_native') ? action('native','不用借脸') : ''}</div>
        ${preview(plan,name,name)}<b>穿衣 · 本次${esc(currentMode)}</b>${switcher('outfit',outfits,role.outfitOverride)}
        <div class="fg-wd-muted">${canon ? '原作服装保护只挡顶部的两档走光改造。全局泳装全员生效，选「按剧情正常穿」可让这个人豁免。' : '只借长相，绝不穿所借动漫角色的衣服。选「按剧情正常穿」可单独退出顶部改造或泳装。'}</div>
        ${note('正常穿仍可随剧情换衣。固定一套衣服后，只在穿到这一套时保持不变。')}
        ${role.lockedSlots[choice.slot] ? '<div>已固定'+slots[choice.slot]+'，剧情换衣暂不更新。</div>' : ''}
        <div class="fg-wd-actions">${role[choice.slot+'Prompt'] ? action('lock',role.lockedSlots[choice.slot] ? '允许随剧情换衣' : '不随剧情换衣',choice.slot) : ''}${action('redraw','重画一套新衣',choice.slot)}${action('slots',`${crewExpanded.has(name) ? '收起' : '查看'}已存衣服 (${stored}/3)`)}</div>
        ${crewExpanded.has(name) ? showSlots(name,role) : ''}</article>`;
    }
    function settings() {
      const toggle = (key,text) => `<label><input type="checkbox" data-wd-cfg="${key}" ${cfg[key] ? 'checked' : ''}> ${text}</label>`;
      return `<div class="fg-wd-toolbar"><input type="search" id="fg_wd_search" value="${esc(query)}" placeholder="搜索当前和历史角色" aria-label="搜索当前和历史角色">
        ${button('add','提前加角色')}<button type="button" id="fg_wd_refresh" data-wd-act="refresh">重新读取当前聊天</button>
        ${select('fg_wd_story','故事类型',[['fanwork','含同人角色'],['original','纯原创故事']],crewStore.storyMode,'')}
        ${toggle('wardrobeAutoAudition','新角色自动配脸')}${toggle('wardrobeCompact','精简说明')}
        ${select('fg_wd_strict','匹配要求',[['strict','只看完全符合'],['near','另看近似，手动确认']],cfg.wardrobeStrictHairEye ? 'strict' : 'near','')}
        ${select('fg_wd_range','候选范围',[['balanced','优先常见，不足再找冷门'],['popular','优先热门'],['all','全部热度']],cfg.wardrobeRange,'')}
        <details><summary>衣柜设置</summary>${toggle('wardrobeLockBaseWhenNoDna','自动记住第一套日常衣服')}${toggle('wardrobeProtectCanonOutfit','原作角色服装保护')}
        <div class="fg-wd-muted">保护只阻挡全局色气改造。全局泳装全员生效，单人选「按剧情正常穿」可独立豁免。</div></details></div>
        ${note('自动配脸仅用于性别和主发色明确的新角色；纯原创故事不查找动漫同名人物，保留手选和钉选。')}`;
    }
    async function renderCrew() {
      if (!crewDlg || !crewStore || crewStore.chatKey !== chatKey()) return;
      const request = ++viewRequest, key = chatKey(), scroll = crewDlg.querySelector('.fg-wd-body')?.scrollTop || 0;
      const focusSearch = topDoc.activeElement?.id === 'fg_wd_search', cursor = topDoc.activeElement?.selectionStart;
      library = wardrobe.readDnaLibrary() || { records:{},globalNames:[],localNames:[] };
      const hits = wardrobe.getCurrentHits(), floors = scene?.floors || [];
      scene = { ...wardrobe.detectPresentAndNewRoles(crewStore,crewText,floors,hits,library.records),hits,floors };
      scene.occupied = new Set(hits.map(hit => CastingMatch.person(hit.cid)));
      const present = scene.presentNames, current = new Set(present), local = new Set(library.localNames);
      const history = [['全局角色',library.globalNames],['本卡档案',library.localNames],['仅本聊天',Object.keys(crewStore.roles).filter(name => !library.records[name]).sort((left,right) => left.localeCompare(right,'zh'))]];
      const matches = name => !query || [name,recLabelByCid(wardrobe.actorCid(roleOf(name))),library.records[name]?.['别称']].join(' ').toLowerCase().includes(query.trim().toLowerCase());
      const visible = present.filter(matches), archive = [...new Set(history.flatMap(row => row[1]))].filter(name => !current.has(name));
      const expanded = historyOpen || !!query, names = visible.concat(expanded ? archive.filter(matches) : []);
      const skins = await wardrobe.readSkins(names.map(name => idToIdx.get(faceId(name,roleOf(name)))));
      if (request !== viewRequest || key !== chatKey() || isDestroyed) return;
      plans.clear();
      const cards = list => list.map(name => roleCard(name,skins)).join('');
      const sections = expanded ? history.map(([label,list],index) => {
        const rows = list.filter(name => !current.has(name) && matches(name));
        return rows.length ? `<h4>${label}</h4>`+rows.map(name => !index && local.has(name) ? `<div>${esc(name)} · 全局来源，本卡有同名档案，请在本卡修改。</div>` : roleCard(name,skins)).join('') : '';
      }).join('') : '';
      const muted = [...Object.keys(crewStore.blockedMatches),...Object.keys(crewStore.mutedGreenlightNames).filter(name => crewStore.mutedGreenlightNames[name])];
      const total = present.length, missing = present.filter(name => !isCanon(name,roleOf(name)) && !CastingMatch.canMatch(hintsOf(name))).length;
      const borrowed = present.filter(name => {
        const role = roleOf(name);
        return role.castingPrimaryCid && !isCanon(name,role) && (role.skinSource === 'manual' || !scene.uncertain.has(name) && !['retry','conflict','no_match'].includes(role.castReason));
      }).length;
      const progress = CastingMatch.progress;
      crewDlg.innerHTML = `<div class="fg-dir-dialog fg-wd-dialog-box${cfg.wardrobeCompact ? ' fg-wd-compact' : ''}"><div class="fg-dir-top fg-wd-hd"><div><h2>👗 角色长相与衣柜 · 人物记录仅对当前聊天生效</h2>
        <b>当前出场 ${total} 人 · 待补特征 ${missing} 人 · 已借脸 ${borrowed} 人</b></div>${button('close','关闭')}</div>
        <div class="fg-dir-scroll fg-wd-body"><div class="fg-wd-muted" id="fg_wd_refresh_status" role="status">${esc([crewMessage, shortChatLabel(key), 'DNA 档案 ' + Object.keys(library.records).length + ' 人', progress.pending ? '正在整理本地资料 ' + (progress.total - progress.pending) + '/' + progress.total : ''].filter(Boolean).join(' · '))}</div>
        ${cfg.wardrobeAutoAuditionPending ? '<div>原来开着自动配脸，是否继续？'+button('resume','继续开启')+button('pause','保持关闭')+'</div>' : ''}${settings()}${addRoleOpen ? traitForm() : ''}
        <h3>📍 当前出场角色</h3>${cards(visible) || '<div class="fg-wd-muted">没有符合的出场角色。可提前加角色，或搜索历史档案。</div>'}
        ${button('history',`🗂️ 未出场与历史档案 ${archive.length} 人 · ${expanded ? '收起' : '搜索或展开'}`)}${sections}
        ${button('muted',`🔇 已拦下的重名角色 ${muted.length} 人 · 查看或恢复`)}${mutedOpen ? muted.map(item => {
          const [name,work,cid] = crewStore.blockedMatches[item] ? JSON.parse(item) : [item];
          return button('restore',[name,work,recLabelByCid(cid),'恢复'].filter(Boolean).join(' · '),name,item);
        }).join('') : ''}</div></div>`;
      const body = crewDlg.querySelector('.fg-wd-body');
      if (body) body.scrollTop = query ? 0 : scroll;
      if (focusSearch) {
        const input = crewDlg.querySelector('#fg_wd_search');
        input?.focus?.({ preventScroll:true }); input?.setSelectionRange?.(cursor,cursor);
      }
    }
    function onCrewSearch(event) {
      if (event.target.id !== 'fg_wd_search') return;
      query = event.target.value;
      renderCrew().catch(error);
    }
    async function changeStore(name, mutate) {
      const key = crewStore.chatKey, request = crewRequest;
      const fresh = await wardrobe.loadChatStore(key);
      if (key !== chatKey() || request !== crewRequest) return;
      if (name && (fresh.roles[name]?.rev || 0) !== roleOf(name).rev) throw new Error('人物记录已更新，请重新读取');
      const role = name && (fresh.roles[name] ||= wardrobe.createRole());
      if (mutate(role,fresh) === false) return;
      const next = await wardrobe.saveChatStore(fresh);
      if (key !== chatKey() || request !== crewRequest) return;
      crewStore = next;
      await renderCrew();
    }
    function onCrewChange(event) {
      const { id, dataset, value, checked } = event.target;
      if (crewStore.chatKey !== chatKey()) return;
      if (id === 'fg_wd_story') return changeStore('',(_,store) => { store.storyMode = value; }).catch(error);
      if (id === 'fg_wd_strict') wardrobe.updateConfig({ wardrobeStrictHairEye:value === 'strict' });
      else if (id === 'fg_wd_range') wardrobe.updateConfig({ wardrobeRange:value });
      else if (dataset.wdCfg) wardrobe.updateConfig({ [dataset.wdCfg]:checked });
      else return;
      renderCrew().catch(error);
    }
    function submitAddRole() {
      const name = editName || valueOf('add_name').trim();
      if (!wardrobe.validName(name)) return error('请输入有效的角色姓名');
      if (!editName && (crewStore.roles[name] || library.records[name])) { query = name; addRoleOpen = false; return renderCrew(); }
      const patch = { genderHint:Number(valueOf('gender')) || 0,hairHint:Number(valueOf('hair')) || 0,eyeHint:Number(valueOf('eyes')) || 0,
        ignoreGender:valueOf('gender') === 'ignore', ignoreHair:valueOf('hair') === 'ignore',
        ignoreEyes:valueOf('eyes') === 'ignore', hairLengthHint:valueOf('length'),hairStyleHint:valueOf('style') === 'ignore' ? 'ignore' : Number(valueOf('style')) };
      if (!editName) { historyOpen = true; query = name; }
      editName = ''; addRoleOpen = false;
      return changeStore(name,role => { Object.assign(role,patch); role.rerollNonce++; }).catch(error);
    }
    async function finish(result) {
      if (!result?.ok) throw new Error('资料已更新，请重新挑选');
      if (result.store.chatKey !== chatKey() || !isOpen(crewDlg)) return;
      crewStore = result.store;
      await renderCrew();
      closePickerDrawer();
      syncStatusEntry();
    }
    async function matchOne(name) {
      const hints = hintsOf(name), role = roleOf(name), key = chatKey(), request = ++pickerRequest;
      if (!CastingMatch.canMatch(hints)) { editName = name; addRoleOpen = false; return renderCrew(); }
      const cancelled = () => request !== pickerRequest || key !== chatKey();
      const pool = await wardrobe.recommendFaces({ ...hints,role,chatKey:key,seedKey:name,rerollNonce:role.rerollNonce+1,previousCids:role.seenFaces,limit:1,approximate:false,cancelled });
      if (cancelled()) return;
      if (!pool.exact.length) return openPickerDrawer(name,'smart');
      await finish(await wardrobe.bindRoleSkin(name,{ primaryCid:pool.exact[0].cid, identityMode:role.identityMode, expectedRev:role.rev },key));
    }
    function onCrewClick(event) {
      const btn = event.target.closest?.('[data-wd-act]');
      if (!btn) return;
      event.stopPropagation();
      crewAction(btn.dataset).catch(error);
    }
    async function crewAction({ wdAct:act, wdRole:name, wdVal:value }) {
      if (act === 'close') return closeCrewDrawer();
      if (act === 'refresh' || crewStore.chatKey !== chatKey()) return refreshCrew();
      if (act === 'copy') return copyWords(name,value);
      if (act === 'open-picker') return openPickerDrawer(name,isCanon(name,roleOf(name)) ? 'catalog' : 'smart');
      if (act === 'reference') return openPickerDrawer(name,'catalog',scene.card.reference,value);
      if (act === 'native') return finish(await wardrobe.bindRoleSkin(name,{ primaryCid:'',expectedRev:roleOf(name).rev }));
      if (act === 'match') return matchOne(name);
      if (act === 'save-traits') return submitAddRole();
      if (act === 'add' || act === 'traits' || act === 'cancel-traits') {
        addRoleOpen = act === 'add'; editName = act === 'traits' ? name : '';
      } else if (act === 'history') { historyOpen = !(historyOpen || query); query = ''; }
      else if (act === 'muted') mutedOpen = !mutedOpen;
      else if (act === 'resume' || act === 'pause') wardrobe.updateConfig({ wardrobeAutoAudition:act === 'resume' });
      else if (act === 'slots') crewExpanded.has(name) ? crewExpanded.delete(name) : crewExpanded.add(name);
      else if (act === 'edit-slot' || act === 'cancel-slot') editingSlot = act === 'edit-slot' ? { name,slot:value } : null;
      else if (act === 'restore') return changeStore('',(_,store) => {
        if (store.blockedMatches[value]) { store.restoredMatches[value] = store.blockedMatches[value]; delete store.blockedMatches[value]; }
        else delete store.mutedGreenlightNames[name];
      });
      else if (act === 'identity' && value === 'fanwork') return openPickerDrawer(name,'catalog',wardrobe.dnaForm(name).base,'fanwork');
      else if (act === 'identity' && value === 'cos_oc' && !wardrobe.actorCid(roleOf(name))) return openPickerDrawer(name,'catalog','','cos_oc');
      else return changeStore(name,(role,store) => {
        if (act === 'remove') {
          if (!topWin.confirm('移除「'+name+'」在本聊天的脸和三套衣服？外部档案不会删除，再次出场时仍会显示。')) return false;
          delete store.roles[name]; delete store.mutedGreenlightNames[name];
        } else if (act === 'reset-traits') {
          for (const key of ['genderHint','hairHint','eyeHint','hairStyleHint','hairLengthHint','traitHints','ignoreEyes','ignoreGender','ignoreHair','lockedTraits']) delete role[key];
          editName = '';
        } else if (act === 'identity') {
          const cid = wardrobe.actorCid(role);
          delete role.previousFace;
          role.identityMode = value; role.boundCanonCid = ''; role.castingPrimaryCid = value === 'auto' ? '' : cid;
          role.skinSource = role.castingPrimaryCid ? 'manual' : ''; role.castStatus = role.castingPrimaryCid ? 'bound' : 'pending';
          role.castReason = ''; delete store.mutedGreenlightNames[name];
        } else if (act === 'ignore-ref') role.ignoreRef = true;
        else if (act === 'undo-face') {
          role.castingPrimaryCid = role.previousFace; role.previousFace = ''; role.skinSource = 'manual';
        } else if (act === 'outfit') role.outfitOverride = value;
        else if (Object.hasOwn(slots,value)) {
          const field = value+'Prompt';
          if (act === 'lock') role.lockedSlots[value] = !role.lockedSlots[value];
          else if (act === 'save-slot') {
            const words = valueOf('slot_input').trim();
            if (!words) return false;
            role[field] = words; role[value+'Dirty'] = false; editingSlot = null;
            if (value === 'erotic') role.eroticBaseHash = wardrobe.computeCoarseGarmentHash(library.records[name]);
          } else if (act === 'clear-slot' || act === 'redraw') {
            if (role[field] && !topWin.confirm(act === 'clear-slot' ? '清空这套衣服？' : '解除这套衣服的固定，下次穿到时重画？')) return false;
            if (act === 'clear-slot') role[field] = '';
            role[value+'Dirty'] = act === 'redraw'; role.lockedSlots[value] = false;
          }
        } else return false;
      });
      await renderCrew();
      if (addRoleOpen) crewDlg.querySelector('#fg_wd_add_name')?.focus?.();
    }
    async function copyWords(id, field) {
      const text = plans.get(id)?.[field];
      if (!text) return;
      await topWin.navigator.clipboard.writeText(text);
      showToast('已复制'+(field === 'positive' ? '正面词' : '排除词'));
    }
    async function openPickerDrawer(roleName, tab = 'smart', search = '', mode = '') {
      if (!wardrobe.validName(roleName)) return;
      if (!crewStore || crewStore.chatKey !== chatKey() || !isOpen(crewDlg)) await openCrewDrawer();
      if (!crewStore || crewStore.chatKey !== chatKey()) return;
      clearTimeout(pickerState.searchTimer);
      const role = roleOf(roleName);
      pickerFocus = topDoc.activeElement;
      pickerState = { roleName, tab, query:search, page:1, mode, nonce:role.rerollNonce, keep:role.keepSkinTraits,
        catalog:[], exact:[], near:[], previous:new Set(role.seenFaces), key:chatKey(), rev:role.rev, version:indexVersion, epoch:chatSessionEpoch };
      showDlg(pickerDlg);
      OverlayStack.push('wardrobe-picker',closePickerDrawer,() => isOpen(pickerDlg));
      await loadPickerCatalog();
    }
    const pickButton = (act,text,cid = '',value = '',active) => `<button type="button" data-wp-act="${act}" data-wp-cid="${esc(cid)}" data-wp-value="${esc(value)}"${active === undefined ? '' : ' aria-pressed="'+active+'"'}>${esc(text)}</button>`;
    const validPicker = state => isOpen(pickerDlg) && state === pickerState && state.key === chatKey() && state.epoch === chatSessionEpoch && state.version === indexVersion;
    async function loadPickerCatalog() {
      const state = pickerState, request = ++pickerRequest, name = state.roleName;
      const cancelled = () => request !== pickerRequest || !validPicker(state);
      const hints = hintsOf(name), role = { ...roleOf(name), keepSkinTraits:state.keep };
      state.loading = true; state.error = '';
      renderPicker();
      try {
        if (state.tab === 'smart') {
          const pool = CastingMatch.canMatch(hints) ? await wardrobe.recommendFaces({ ...hints,role,chatKey:state.key,seedKey:name,
            rerollNonce:state.nonce,previousCids:state.previous,limit:8,cancelled,approximate:state.nearEnabled || !cfg.wardrobeStrictHairEye }) : { exact:[],near:[] };
          if (cancelled()) return;
          Object.assign(state,pool);
        } else {
          const page = await wardrobe.queryCastingCatalog({ ...state,chatKey:state.key,pageSize:16 });
          if (cancelled()) return;
          const details = await wardrobe.readSkins(page.items.map(item => item.idx));
          if (cancelled()) return;
          state.catalog = page.items.map(item => ({ ...item,...details.get(item.idx) }));
          state.total = page.total;
        }
      } catch (reason) { if (!cancelled()) state.error = '读取失败，可重试：'+reason.message; }
      if (!cancelled()) { state.loading = false; renderPicker(); }
    }
    function candidateCard(item) {
      const state = pickerState, name = state.roleName, hints = hintsOf(name), catalog = state.tab === 'catalog';
      const mode = state.mode || (roleOf(name).identityMode === 'cos_oc' ? 'cos_oc' : 'oc');
      const role = { ...roleOf(name),identityMode:mode,castStatus:'bound',keepSkinTraits:state.keep };
      const plan = wardrobe.buildFacePlan(role,hints,item);
      const btn = (act,label) => pickButton(act,label,item.cid);
      const actions = catalog ? btn('pick-primary','只借脸型') + btn('pick-cos','用原作长相换衣') + btn('pick-canon','这是原作本人') : btn('pick-primary','就用这张脸');
      const diff = plan.differences.join('、');
      return `<article class="fg-wd-cand"><b>${esc(recLabelByCid(item.cid))}</b><div class="fg-wd-cand-meta">${esc(item.wtag)} · ${hot(item.idx)}<br>${esc(CastingMatch.label(item))}</div>
        ${diff ? '<div>需要确认：'+esc(diff)+'</div>' : note(item.tier === 'B' ? '外貌符合，资料较少。' : '已识别的外貌符合。')}
        ${item.alreadyBoundBy || item.canonInUse ? '<div>已用于 '+esc(item.alreadyBoundBy || '原作人物')+'</div>' : ''}
        ${preview(plan,name,'pick:'+item.cid,true)}<div class="fg-wd-cand-acts">${actions}</div></article>`;
    }
    function renderPicker() {
      for (const id of plans.keys()) if (id.startsWith('pick:')) plans.delete(id);
      const state = pickerState, hints = hintsOf(state.roleName), smart = state.tab === 'smart';
      const grid = list => `<div class="fg-wd-cand-grid">${list.map(candidateCard).join('')}</div>`;
      const focus = topDoc.activeElement?.id === 'fg_wd_cat_q', cursor = topDoc.activeElement?.selectionStart;
      const tools = smart ? `<div class="fg-wd-actions">${pickButton('reroll','换一批')}${pickButton('native','不用借脸')}
        ${cfg.wardrobeStrictHairEye && !state.nearEnabled ? pickButton('allow-near','查看近似') : ''}</div>` :
        `<div class="fg-wd-cat-bar"><input id="fg_wd_cat_q" type="search" aria-label="搜索姓名、作品或画图词" value="${esc(state.query)}" placeholder="姓名、作品、画图词">${pickButton('search','搜索')}</div>
        <div class="fg-wd-cat-filters">${select('fg_wd_genderFilter','性别',genders,state.gender,'全部')}${select('fg_wd_hairMask','发色',hairOptions,state.hairMask,'全部')}${select('fg_wd_eyeMask','瞳色',eyeOptions,state.eyeMask,'全部')}${select('fg_wd_minPosts','最低热度',[[50,50],[100,100],[300,300]],state.minPosts,'不限')}</div>`;
      const results = state.loading ? '正在读取角色资料…' : state.error ? esc(state.error)+pickButton('search','重试') : smart ?
        !CastingMatch.canMatch(hints) ? '需先确认性别和主发色。'+pickButton('traits','补充特征') :
          `<h3>完全符合 · ${state.exact.length} 人</h3>${grid(state.exact)}${state.exact.length ? '' : '暂无完全符合的脸，先按正文画。'}
          ${state.incomplete ? '部分资料暂不可用，请稍后重试。' : ''}${state.near.length ? '<h3>近似 · 需你确认</h3>'+grid(state.near) : ''}` :
        `<b>找到 ${state.total} 人</b>${grid(state.catalog)}<div class="fg-wd-pager">${state.page > 1 ? pickButton('prev','上一页') : ''}第 ${state.page} 页${state.total > 16*state.page ? pickButton('next','下一页') : ''}</div>`;
      pickerDlg.innerHTML = `<section class="fg-dir-dialog fg-wd-dialog-box"><header class="fg-dir-top fg-wd-hd"><div><h2>为 ${esc(state.roleName)} 挑脸</h2>${esc(CastingMatch.label(hints))}</div>${pickButton('close','返回衣柜')}</header>
        <div class="fg-wd-tabs">${pickButton('tab','按特征推荐','','smart',smart)}${pickButton('tab',`搜索全部角色（${records.length} 人）`,'','catalog',!smart)}</div>
        <div class="fg-dir-scroll fg-wd-body"><label><input id="fg_wd_keep" type="checkbox" ${state.keep ? 'checked' : ''}> 保留参考角色特征</label>${note('未说明的耳朵、眼镜等不会被随意去掉。近似人选只有你确认后才会使用。')}${tools}${results}</div></section>`;
      if (focus) {
        const input = pickerDlg.querySelector('#fg_wd_cat_q');
        input?.focus?.({preventScroll:true}); input?.setSelectionRange?.(cursor,cursor);
      }
    }
    function onPickerInput(event) {
      if (event.target.id !== 'fg_wd_cat_q') return;
      pickerRequest++; pickerState.query = event.target.value; pickerState.page = 1;
      clearTimeout(pickerState.searchTimer);
      pickerState.searchTimer = setTimeout(() => loadPickerCatalog().catch(error),220);
    }
    function onPickerFilterChange(event) {
      const field = event.target.id.replace('fg_wd_','');
      if (field === 'keep') { pickerState.keep = event.target.checked; renderPicker(); return; }
      if (['genderFilter','hairMask','eyeMask','minPosts'].includes(field)) {
        pickerState[field === 'genderFilter' ? 'gender' : field] = Number(event.target.value);
        pickerState.page = 1;
        loadPickerCatalog().catch(error);
      }
    }
    function onPickerClick(event) {
      const btn = event.target.closest?.('[data-wp-act]');
      if (!btn) return;
      event.stopPropagation();
      pickerAction(btn.dataset).catch(error);
    }
    async function pickerAction({ wpAct:act,wpCid:cid,wpValue:value }) {
      const state = pickerState, name = state.roleName;
      if (act === 'close' || !validPicker(state)) return closePickerDrawer();
      if (act === 'copy') return copyWords(cid,value);
      if (act === 'traits') { closePickerDrawer(); editName = name; return renderCrew(); }
      if (act === 'native') return finish(await wardrobe.bindRoleSkin(name,{ primaryCid:'',expectedRev:state.rev }));
      if (act === 'tab') { state.tab = value; state.page = 1; }
      else if (act === 'allow-near') state.nearEnabled = true;
      else if (act === 'reroll') {
        state.nonce++;
        for (const item of state.exact.concat(state.near)) state.previous.add(item.cid);
      } else if (act === 'prev' || act === 'next') state.page += act === 'prev' ? -1 : 1;
      else if (act.startsWith('pick-')) {
        const item = (state.tab === 'smart' ? state.exact.concat(state.near) : state.catalog).find(row => row.cid === cid);
        if (!item || state.loading) return;
        const mode = act === 'pick-canon' ? 'fanwork' : act === 'pick-cos' || state.tab === 'smart' && roleOf(name).identityMode === 'cos_oc' ? 'cos_oc' : 'oc';
        const hints = hintsOf(name), role = { identityMode:mode, keepSkinTraits:state.keep };
        const plan = wardrobe.buildFacePlan(role,hints,item,{ confirmed:true });
        const warning = [...plan.differences];
        if (item.canonInUse || item.alreadyBoundBy) warning.push('这张脸已有人使用');
        if (item.flags & (CastingMatch.FLAGS.creature | CastingMatch.FLAGS.costume)) warning.push('非人形或特殊衣装');
        if (item.unverified || !item.tags) warning.push('资料不完整');
        if (warning.length && !topWin.confirm(`${warning.join('、')}。确定使用？\n正面词：${plan.positive}\n排除词：${plan.negative || '无'}`)) return;
        if (mode === 'fanwork') return finish(await wardrobe.setRoleCanonicalCid(name,cid,state.key,state.rev));
        return finish(await wardrobe.bindRoleSkin(name,{ primaryCid:cid,identityMode:mode,keepSkinTraits:state.keep,
          expectedRev:state.rev,eyeCorrection:plan.positive.includes('1.25::') ? hints.eyeMask : 0 },state.key));
      }
      clearTimeout(state.searchTimer);
      await loadPickerCatalog();
    }

    return { openCrewDrawer, closeCrewDrawer, openPickerDrawer, closePickerDrawer, syncStatusEntry, cleanup };
  })();
