  const WardrobeUI = (() => {
    const wardrobe = WardrobeCasting, esc = value => escapeHtml(String(value ?? ''));
    const hairOptions = HAIR_BITS.map(([bit],index) => [bit,CastingMatch.hairNames[index]]);
    const eyeOptions = EYE_BITS.map(([bit],index) => [bit,CastingMatch.eyeNames[index]]);
    const genders = [[1,'女'],[2,'男']];
    const outfits = [['follow','跟随顶部设置'],['original','👗 按剧情正常穿'],['erotic','🔥 擦边走光'],['direct_peek','💋 直球走光'],['swimsuit','👙 单独穿泳装']];
    const weights = [[0.8,'0.8 常规'],[0.85,'0.85'],[0.9,'0.9 偏像'],[1,'1.0 还原']];
    const postPresets = [[0,0,'不限'],[150,2500,'黄金 150~2500'],[20,250,'冷门 20~250'],[250,0,'热门 ≥250']];
    const slots = { base:'日常衣服',erotic:'走光改造（两档共用）',swimsuit:'泳装' };
    const identities = [['fanwork','原作本人'],['cos_oc','借原作长相换衣'],['oc','原创角色']];
    const chatKey = () => Chatu8SnsStore.getCurrentChatKey();
    const crewExpanded = new Set(), plans = new Map();
    const thumbCache = new Map(), thumbPending = new Set(), thumbQueue = [];
    let thumbInflight = 0;
    let crewDlg, pickerDlg, crewStore, scene, library, pickerFocus, crewFocus, editingSlot, editName;
    let crewText = '', crewMessage = '', query = '', historyOpen = false, mutedOpen = false, addRoleOpen = false;
    let pickerState = {}, crewRequest = 0, pickerRequest = 0, viewRequest = 0, statusStoryReq = 0, statusStoryBusy = false;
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

    function workLabelByTag(wtag) {
      if (!wtag) return '';
      return workByTag.get(wtag)?.cnLabel || wtag;
    }
    function refUrls(cid, ctag, wtag) {
      const idx = idToIdx.get(cid);
      const name = idx !== undefined && records[idx] ? cleanDisplayCharName(records[idx][0]) : (ctag || '');
      const workCn = workByTag.get(wtag)?.cnLabel || '';
      const q = [name, workCn].filter(Boolean).join(' ');
      return {
        bing: 'https://cn.bing.com/images/search?q=' + encodeURIComponent(q),
        danbooru: ctag ? 'https://danbooru.donmai.us/posts?tags=' + encodeURIComponent(ctag + ' rating:g') : '',
      };
    }
    function renderThumbHtml(ctag, labelText) {
      const key = String(ctag || '').trim().toLowerCase();
      if (!key) return '';
      const entry = thumbCache.get(key);
      if (!entry) return `<div class="fg-wd-thumb-slot" data-thumb-ctag="${esc(key)}"><span>加载参考图…</span></div>`;
      if (entry.status === 'ok' && entry.preview) {
        return `<div class="fg-wd-thumb-slot is-ready" data-thumb-ctag="${esc(key)}"><img src="${esc(entry.preview)}" alt="${esc(labelText)}" loading="lazy" referrerpolicy="no-referrer" data-wp-act="zoom-thumb" data-wp-cid="${esc(key)}" data-wp-value="${esc(labelText)}"></div>`;
      }
      return `<div class="fg-wd-thumb-slot is-empty" data-thumb-ctag="${esc(key)}"><span>${entry.status === 'err' ? '直连受限，点下方看图' : '暂无全年龄参考图'}</span></div>`;
    }
    function patchThumbSlots(key) {
      if (!pickerDlg || !isOpen(pickerDlg)) return;
      const entry = thumbCache.get(key);
      pickerDlg.querySelectorAll('.fg-wd-thumb-slot[data-thumb-ctag]').forEach(slot => {
        if (slot.dataset.thumbCtag !== key) return;
        const labelText = slot.dataset.thumbLabel || key;
        if (entry?.status === 'ok' && entry.preview) {
          slot.className = 'fg-wd-thumb-slot is-ready';
          slot.innerHTML = `<img src="${esc(entry.preview)}" alt="${esc(labelText)}" loading="lazy" referrerpolicy="no-referrer" data-wp-act="zoom-thumb" data-wp-cid="${esc(key)}" data-wp-value="${esc(labelText)}">`;
        } else {
          slot.className = 'fg-wd-thumb-slot is-empty';
          slot.innerHTML = `<span>${entry?.status === 'err' ? '直连受限，点下方看图' : '暂无全年龄参考图'}</span>`;
        }
      });
    }
    async function fetchDanbooruThumb(key) {
      let timer;
      try {
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        if (ctrl) timer = setTimeout(() => ctrl.abort(), 7000);
        const url = 'https://danbooru.donmai.us/posts.json?tags=' + encodeURIComponent(key) + '+rating:g&limit=6';
        const res = await fetch(url, { signal: ctrl?.signal, credentials: 'omit' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const posts = await res.json();
        const valid = Array.isArray(posts) ? posts.filter(p => p && p.preview_file_url) : [];
        const scorePost = p => {
          const t = String(p.tag_string || '');
          const solo = /\bsolo\b/.test(t) ? 100000 : 0;
          const bad = /\b(?:monochrome|greyscale|sketch|comic|4koma|lineart)\b/.test(t) ? -50000 : 0;
          return solo + bad + (Number(p.fav_count) || 0);
        };
        valid.sort((a, b) => scorePost(b) - scorePost(a));
        const best = valid[0];
        if (thumbCache.size >= 240) thumbCache.delete(thumbCache.keys().next().value);
        if (best) {
          thumbCache.set(key, {
            status: 'ok',
            preview: best.preview_file_url,
            large: best.large_file_url || best.file_url || best.preview_file_url,
            page: best.id ? 'https://danbooru.donmai.us/posts/' + best.id : '',
          });
        } else {
          thumbCache.set(key, { status: 'empty' });
        }
      } catch {
        if (thumbCache.size >= 240) thumbCache.delete(thumbCache.keys().next().value);
        thumbCache.set(key, { status: 'err' });
      } finally {
        clearTimeout(timer);
        thumbPending.delete(key);
        patchThumbSlots(key);
      }
    }
    function pumpThumbQueue() {
      if (!cfg.wardrobeShowThumbnails || !isOpen(pickerDlg)) { thumbQueue.length = 0; return; }
      while (thumbInflight < 3 && thumbQueue.length) {
        const key = thumbQueue.shift();
        if (!key || thumbCache.has(key) || thumbPending.has(key)) continue;
        thumbPending.add(key);
        thumbInflight++;
        fetchDanbooruThumb(key).finally(() => {
          thumbInflight = Math.max(0, thumbInflight - 1);
          pumpThumbQueue();
        });
      }
    }
    function scheduleThumbsForVisible() {
      if (!cfg.wardrobeShowThumbnails || !pickerDlg || !isOpen(pickerDlg)) return;
      thumbQueue.length = 0;
      pickerDlg.querySelectorAll('.fg-wd-thumb-slot[data-thumb-ctag]').forEach(slot => {
        const key = slot.dataset.thumbCtag;
        if (key && !thumbCache.has(key) && !thumbPending.has(key)) thumbQueue.push(key);
      });
      pumpThumbQueue();
    }
    function openThumbZoom(key, labelText) {
      const entry = thumbCache.get(key);
      if (!entry || entry.status !== 'ok') return;
      const host = pickerDlg?.querySelector('.fg-wd-dialog-box');
      if (!host) return;
      host.querySelector('#fg_wd_thumb_zoom')?.remove();
      const box = topDoc.createElement('div');
      box.id = 'fg_wd_thumb_zoom';
      box.className = 'fg-wd-zoom';
      box.innerHTML = `<div class="fg-wd-zoom-card"><img src="${esc(entry.large || entry.preview)}" alt="${esc(labelText)}" referrerpolicy="no-referrer"><div class="fg-wd-zoom-bar"><b>${esc(labelText)}</b>${entry.page ? `<a href="${esc(entry.page)}" target="_blank" rel="noopener noreferrer">打开 Danbooru 原帖</a>` : ''}<button type="button" data-wp-act="close-zoom">关闭大图</button></div></div>`;
      box.addEventListener('click', e => { if (e.target === box) box.remove(); });
      host.appendChild(box);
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
        pickerDlg.addEventListener('cancel', (e) => {
          e.preventDefault();
          const zoom = pickerDlg.querySelector('#fg_wd_thumb_zoom');
          if (zoom) { zoom.remove(); return; }
          closePickerDrawer();
        });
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
              } else if (ev === 'keydown' && e.key === 'Enter' && (e.target.id === 'fg_wd_f_min' || e.target.id === 'fg_wd_f_max')) {
                e.preventDefault();
                pickerAction({ wpAct: 'apply-posts' }).catch(error);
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
      thumbQueue.length = 0;
      pickerDlg?.querySelector('#fg_wd_thumb_zoom')?.remove();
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

    function paintStoryBar(bar, mode) {
      if (!bar) return;
      const isOrig = mode === 'original';
      bar.innerHTML = isOrig
        ? `<button type="button" class="fg-btn sm sec fg-wd-story-pill is-orig" data-wd-story-toggle="fanwork">📝 纯原创模式 · 已关动漫同名扫描（仅本聊天，点切回）</button><div class="fg-wd-story-note">防原创角色撞名串戏；手动中转、手选借脸、DIY 与衣柜照常独立生效。</div>`
        : `<button type="button" class="fg-btn sm sec fg-wd-story-pill" data-wd-story-toggle="original" title="仅对当前聊天生效：关闭动漫同名自动联想，保留手动中转、手选借脸、DIY 与衣柜">🎭 本聊天扫描：含同人（点切纯原创防撞名）</button>`;
    }

    async function toggleStatusStoryMode(nextMode, modal) {
      if (statusStoryBusy) return;
      statusStoryBusy = true;
      try {
        const key = chatKey();
        const fresh = await wardrobe.loadChatStore(key);
        fresh.storyMode = nextMode === 'original' ? 'original' : 'fanwork';
        const saved = await wardrobe.saveChatStore(fresh);
        if (key !== chatKey() || isDestroyed) return;
        if (crewStore?.chatKey === key) crewStore = saved;
        paintStoryBar(modal?.querySelector?.('#fg_wd_story_bar'), saved.storyMode);
        if (isOpen(crewDlg)) await renderCrew();
        if (cfg.enabled && records.length) runSync(true, '切换本聊天故事类型').catch(() => {});
        showToast(saved.storyMode === 'original'
          ? '📝 已切换为纯原创模式（仅本聊天关闭动漫同名扫描，手动中转/借脸/DIY/衣柜照常生效）'
          : '🎭 已切回含同人角色扫描（仅本聊天）');
      } catch (err) {
        error(err);
      } finally {
        statusStoryBusy = false;
      }
    }

    function syncStatusEntry(modal = topDoc.getElementById(MODAL_ID)) {
      if (!modal) return;
      const btn = modal.querySelector('#fg_open_wardrobe_crew');
      if (btn) {
        const ws = typeof DirectorBridge !== 'undefined' ? DirectorBridge.getWardrobeSettings() : { wardrobeMode: '原装' };
        const modeTag = ({ 色气暴改:' · 🔥暴改', 直球走光:' · 💋直球走光', 泳装:' · 👙泳装' })[ws.wardrobeMode] || '';
        const mutedCnt = Array.isArray(lastMutedGreenlightHits) ? lastMutedGreenlightHits.length : 0;
        const mutedTag = mutedCnt > 0 ? ` · 静音${mutedCnt}` : '';
        btn.textContent = `👗 角色长相与衣柜${modeTag}${mutedTag}`;
        btn.classList.toggle('fg-wd-entry-hot', Boolean(modeTag || mutedCnt > 0));
      }
      const scopeBar = modal.querySelector('#fg_scope_bar');
      if (!scopeBar) return;
      let storyBar = modal.querySelector('#fg_wd_story_bar');
      if (!storyBar) {
        storyBar = topDoc.createElement('div');
        storyBar.id = 'fg_wd_story_bar';
        storyBar.className = 'fg-wd-story-bar';
        storyBar.addEventListener('click', (e) => {
          const t = e.target.closest?.('[data-wd-story-toggle]');
          if (!t) return;
          e.stopPropagation();
          toggleStatusStoryMode(t.dataset.wdStoryToggle, modal);
        });
        if (typeof scopeBar.insertAdjacentElement === 'function') scopeBar.insertAdjacentElement('afterend', storyBar);
        else if (typeof scopeBar.parentNode?.insertBefore === 'function') scopeBar.parentNode.insertBefore(storyBar, scopeBar.nextSibling || null);
        else scopeBar.parentNode?.appendChild?.(storyBar);
      }
      const key = chatKey();
      if (crewStore?.chatKey === key) {
        paintStoryBar(storyBar, crewStore.storyMode);
      } else {
        const req = ++statusStoryReq;
        wardrobe.loadChatStore(key).then((st) => {
          if (req !== statusStoryReq || key !== chatKey() || isDestroyed || !storyBar.isConnected) return;
          paintStoryBar(storyBar, st.storyMode);
        }).catch(() => {});
      }
    }

    const roleOf = name => crewStore.roles[name] || wardrobe.createRole();
    const hintsOf = name => scene.traits.get(name) || wardrobe.auditionHints(name,roleOf(name),library.records[name],crewText,scene);
    const isCanon = (name, role) => scene.confirmed.has(name) || role.identityMode === 'fanwork' || role.castStatus === 'canon' || role.identityMode === 'auto' && wardrobe.dnaHasFanworkIp(library.records[name]);
    const faceId = (name,role) => isCanon(name,role) ? role.boundCanonCid || scene.hits.find(hit => hit.roleName === name)?.cid : role.castingPrimaryCid;
    const valueOf = id => topDoc.getElementById('fg_wd_'+id)?.value || '';
    const hot = idx => CastingMatch.postsAt(idx) ? '热度 ' + CastingMatch.postsAt(idx) : '热度未知';
    function traitForm(name = '') {
      const role = roleOf(name), skip = '忽略此项';
      const autoHints = name ? wardrobe.auditionHints(name, {
        ...role, genderHint:0, hairHint:0, eyeHint:0, hairLengthHint:'', hairStyleHint:0,
        ignoreGender:false, ignoreHair:false, ignoreEyes:false,
      }, library.records[name], crewText, scene) : {};
      const genderName = m => m === 1 ? '女' : m === 2 ? '男' : '';
      const maskNames = (mask, bits, names) => bits.flatMap(([bit], i) => (mask & bit) ? [names[i]] : []).join('/');
      const autoLabel = val => val ? `自动读取（当前：${val}）` : '自动读取（未识别）';
      const autoGender = genderName(autoHints.genderMask);
      const autoHair = maskNames(autoHints.hairMask || 0, HAIR_BITS, CastingMatch.hairNames);
      const autoEyes = maskNames(autoHints.eyeMask || 0, EYE_BITS, CastingMatch.eyeNames);
      const autoLen = ({ short:'短发', medium:'中长发', long:'长发' })[autoHints.hairLength] || '';
      const autoStyle = CastingMatch.styles.filter(([k]) => (autoHints.hairStyle || 0) & CastingMatch.STYLE[k]).map(([, cn]) => cn).join('/');
      const curGender = role.ignoreGender ? 'ignore' : wardrobe.getRoleTraitHints(role).genderMask;
      const curHair = role.ignoreHair ? 'ignore' : wardrobe.getRoleTraitHints(role).hairMask;
      const curEyes = role.ignoreEyes ? 'ignore' : wardrobe.eyeMaskOf(role.eyeHint);
      const curLen = role.hairLengthHint || '';
      const curStyle = role.hairStyleHint || '';
      const fieldRow = (selHtml, fieldKey, isManual) => `<span class="fg-wd-trait-field">${selHtml}${name && isManual ? button('reset-trait','↩ 恢复此项',name,fieldKey) : ''}</span>`;
      return `<div class="fg-wd-add-box"><div class="fg-wd-actions">${name ? '' : '<input id="fg_wd_add_name" maxlength="80" placeholder="姓名" aria-label="姓名">'}
        ${fieldRow(select('fg_wd_gender','性别',[...genders,['ignore',skip]],curGender,name ? autoLabel(autoGender) : '未指定'),'gender',Boolean(curGender))}
        ${fieldRow(select('fg_wd_hair','发色',[...hairOptions,['ignore',skip]],curHair,name ? autoLabel(autoHair) : '未指定'),'hair',Boolean(curHair))}
        ${fieldRow(select('fg_wd_eyes','瞳色',[...eyeOptions,['ignore',skip]],curEyes,name ? autoLabel(autoEyes) : '未指定'),'eyes',Boolean(curEyes))}
        ${fieldRow(select('fg_wd_length','发长',[['short','短发'],['medium','中长发'],['long','长发'],['ignore',skip]],curLen,name ? autoLabel(autoLen) : '未指定'),'length',Boolean(curLen))}
        ${fieldRow(select('fg_wd_style','发型',CastingMatch.styles.map(([key,cn]) => [CastingMatch.STYLE[key],cn]).concat([['ignore',skip]]),curStyle,name ? autoLabel(autoStyle) : '未指定'),'style',Boolean(curStyle))}
        ${button('save-traits',name ? '保存特征' : '添加角色',name)}${name ? button('reset-traits','全部恢复自动',name) : ''}${button('cancel-traits','取消')}</div>
        ${note('手填优先，留空或点单项「↩ 恢复此项」会立即切回自动读取（不改动其他手动项，也不修改档案库原文）。')}</div>`;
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
      const cancelled = Array.isArray(plan.cancelledRemoved) ? plan.cancelledRemoved : [];
      const ucChips = !picker && (plan.removed.length || cancelled.length) ? `<div class="fg-wd-uc-bar"><span class="fg-wd-muted">排除项（点击可单项取消或恢复）：</span>${
        plan.removed.map(t => `<button type="button" class="fg-wd-uc-chip" data-wd-act="cancel-uc" data-wd-role="${esc(name)}" data-wd-val="${esc(t)}" title="点击取消此项排除">${esc(t)} ×</button>`).join('')
      }${
        cancelled.map(t => `<button type="button" class="fg-wd-uc-chip is-restorable" data-wd-act="restore-uc" data-wd-role="${esc(name)}" data-wd-val="${esc(t)}" title="点击重新启用此项排除">+ 恢复 ${esc(t)}</button>`).join('')
      }${cancelled.length > 1 ? button('reset-uc','恢复全部排除',name) : ''}</div>` : '';
      return `<div class="fg-wd-preview"><strong>本次角色画图词</strong>${words('positive','正面词')}${words('negative','排除词')}${ucChips}
        <details><summary>为什么这样配</summary>${esc([...plan.reasons,...why].join('；'))}<br>保留：${esc(plan.kept.join(', ') || '无额外要求')}<br>去除：${esc(plan.removed.join(', ') || '无')}${cancelled.length ? '<br>已手动取消排除：' + esc(cancelled.join(', ')) : ''}<br>差异：${esc(plan.differences.join('、') || '未发现明确冲突')}</details></div>`;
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
        ${skin ? `<div>${esc(CastingMatch.sketch(skin))} · ${esc(plan.reasons.join('；'))}</div>` : ''}
        ${!canon && cid ? `<div class="fg-wd-weight-row"><span class="fg-wd-muted">借脸权重（0.8~1.0）：</span><div class="fg-wd-seg">${weights.map(([w,lbl]) => button('weight',lbl,name,String(w),Math.abs((plan.weight || 0.8) - w) < 0.01)).join('')}</div></div>${(plan.weight || 0.8) >= 0.95 && plan.differences.length ? `<div class="fg-wd-muted">提示：高权重可能带出原角色的${esc(plan.differences.join('、'))}。</div>` : ''}` : ''}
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
        ${select('fg_wd_story','故事类型',[['fanwork','含同人角色（自动认动漫名）'],['original','纯原创故事（防撞名串戏）']],crewStore.storyMode,'')}
        ${toggle('wardrobeAutoAudition','新角色自动配脸')}${toggle('wardrobeCompact','精简说明')}
        ${select('fg_wd_strict','匹配要求',[['strict','只看完全符合'],['near','另看近似，手动确认']],cfg.wardrobeStrictHairEye ? 'strict' : 'near','')}
        ${select('fg_wd_range','候选范围',[['balanced','优先常见，不足再找冷门'],['popular','优先热门'],['all','全部热度']],cfg.wardrobeRange,'')}
        <details><summary>衣柜设置</summary>${toggle('wardrobeLockBaseWhenNoDna','自动记住第一套日常衣服')}${toggle('wardrobeProtectCanonOutfit','原作角色服装保护')}
        <div class="fg-wd-muted">保护只阻挡全局色气改造。全局泳装全员生效，单人选「按剧情正常穿」可独立豁免。</div></details></div>
        ${crewStore.storyMode === 'original' ? '<div class="fg-wd-story-banner">📝 当前为纯原创故事（仅本聊天生效）：已关闭动漫同名自动联想，防原创角色撞名串戏；手动中转、借脸、手选原作、DIY 和衣柜均照常独立生效，随时切回即可恢复。</div>' : ''}
        ${note('自动配脸仅用于性别和主发色明确的新角色；纯原创故事仅对当前聊天生效，不查找动漫同名人物，保留手动中转、借脸、手选和 DIY。')}`;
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
      if (id === 'fg_wd_story') return changeStore('',(_,store) => { store.storyMode = value; }).then(() => syncStatusEntry()).catch(error);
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
        } else if (act === 'reset-trait') {
          if (value === 'gender') { role.genderHint = 0; role.ignoreGender = false; }
          else if (value === 'hair') { role.hairHint = 0; role.ignoreHair = false; }
          else if (value === 'eyes') { role.eyeHint = 0; role.ignoreEyes = false; }
          else if (value === 'length') role.hairLengthHint = '';
          else if (value === 'style') role.hairStyleHint = 0;
          else return false;
          delete role.lastConfirmedTraits;
          role.rerollNonce++;
        } else if (act === 'weight') {
          role.faceWeight = CastingMatch.clampWeight(value, 0.8);
        } else if (act === 'cancel-uc') {
          const tag = String(value || '').trim();
          if (!tag) return false;
          role.cancelledUc = [...new Set([...(role.cancelledUc || []), tag])];
        } else if (act === 'restore-uc') {
          role.cancelledUc = (role.cancelledUc || []).filter(t => t !== value);
        } else if (act === 'reset-uc') {
          role.cancelledUc = [];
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
        filterOpen:false, workQuery:'',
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
          const page = await wardrobe.queryCastingCatalog({ ...state,chatKey:state.key,useStoreFilter:true,pageSize:16 });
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
      const curRole = roleOf(name);
      const mode = state.mode || (curRole.identityMode === 'cos_oc' ? 'cos_oc' : 'oc');
      const role = { ...curRole, identityMode:mode, castStatus:'bound', keepSkinTraits:state.keep,
        cancelledUc: item.cid === curRole.castingPrimaryCid ? curRole.cancelledUc : [] };
      const plan = wardrobe.buildFacePlan(role,hints,item);
      const btn = (act,label) => pickButton(act,label,item.cid);
      const actions = catalog ? btn('pick-primary','只借脸型') + btn('pick-cos','用原作长相换衣') + btn('pick-canon','这是原作本人')
        : btn('pick-primary','就用这张脸') + pickButton('reject-face','暂不推荐',item.cid);
      const diff = plan.differences.join('、');
      const title = recLabelByCid(item.cid);
      const subCat = workByTag.get(item.wtag)?.sub || '';
      const urls = refUrls(item.cid, item.ctag, item.wtag);
      const thumbHtml = cfg.wardrobeShowThumbnails && item.ctag
        ? renderThumbHtml(item.ctag, title).replace('data-thumb-ctag=', `data-thumb-label="${esc(title)}" data-thumb-ctag=`) : '';
      return `<article class="fg-wd-cand"><div class="fg-wd-cand-head">${thumbHtml}<div class="fg-wd-cand-info"><b>${esc(title)}</b>
        <div class="fg-wd-cand-meta">${subCat ? `<span class="fg-wd-chip-soft">${esc(subCat)}</span> ` : ''}${esc(item.wtag)} · ${hot(item.idx)}</div>
        <div class="fg-wd-sketch">${esc(CastingMatch.sketch(item) || CastingMatch.label(item))}</div>
        <div class="fg-wd-ref-links"><a href="${esc(urls.bing)}" target="_blank" rel="noopener noreferrer">🔎 必应看图</a>${urls.danbooru ? `<a href="${esc(urls.danbooru)}" target="_blank" rel="noopener noreferrer">Danbooru</a>` : ''}</div>
        </div></div>
        ${diff ? '<div>需要确认：'+esc(diff)+'</div>' : note(item.tier === 'B' ? '外貌符合，资料较少。' : '已识别的外貌符合。')}
        ${item.alreadyBoundBy || item.canonInUse ? '<div>已用于 '+esc(item.alreadyBoundBy || '原作人物')+'</div>' : ''}
        ${preview(plan,name,'pick:'+item.cid,true)}<div class="fg-wd-cand-acts">${actions}</div></article>`;
    }
    function renderWorkSuggest(q = '') {
      const works = wardrobe.searchWorksForCasting(q, 8);
      if (!works.length) return '<div class="fg-wd-muted">没有匹配的作品。</div>';
      return works.map(w => `<div class="fg-wd-work-row"><span><b>${esc(w.cnLabel)}</b> <small>${esc(w.sub || w.wtag)} · ${w.count}人</small></span><span class="fg-wd-actions">${pickButton('work-inc','+ 只看',w.wtag)}${pickButton('work-exc','− 排除',w.wtag)}${pickButton('work-browse','看全员',w.wtag)}</span></div>`).join('');
    }
    function renderPickerFilterPanel(state) {
      const f = crewStore?.castingFilter || { includeCats:[], excludeCats:[], includeWorks:[], excludeWorks:[], minPosts:0, maxPosts:0 };
      const rejected = crewStore?.rejectedFaces?.[state.roleName] || [];
      const activeCount = f.includeCats.length + f.excludeCats.length + f.includeWorks.length + f.excludeWorks.length + (f.minPosts || f.maxPosts ? 1 : 0);
      const cats = wardrobe.listWorkCategories();
      const chips = [
        ...(f.minPosts || f.maxPosts ? [`<button type="button" class="fg-wd-fchip" data-wp-act="clear-posts">热度: ${f.minPosts || 0}~${f.maxPosts || '不限'} ×</button>`] : []),
        ...f.includeCats.map(c => `<button type="button" class="fg-wd-fchip is-inc" data-wp-act="rm-cat-inc" data-wp-value="${esc(c)}">只看分类: ${esc(c)} ×</button>`),
        ...f.excludeCats.map(c => `<button type="button" class="fg-wd-fchip is-exc" data-wp-act="rm-cat-exc" data-wp-value="${esc(c)}">排除分类: ${esc(c)} ×</button>`),
        ...f.includeWorks.map(w => `<button type="button" class="fg-wd-fchip is-inc" data-wp-act="rm-work-inc" data-wp-value="${esc(w)}">只看作品: ${esc(workLabelByTag(w))} ×</button>`),
        ...f.excludeWorks.map(w => `<button type="button" class="fg-wd-fchip is-exc" data-wp-act="rm-work-exc" data-wp-value="${esc(w)}">排除作品: ${esc(workLabelByTag(w))} ×</button>`),
        ...rejected.map(cid => `<button type="button" class="fg-wd-fchip is-exc" data-wp-act="unreject-face" data-wp-cid="${esc(cid)}">暂不推荐: ${esc(recLabelByCid(cid))} ×</button>`),
      ];
      const chipsBar = chips.length ? `<div class="fg-wd-fchips">${chips.join('')}${activeCount ? pickButton('clear-filters','清空筛选池') : ''}</div>` : '';
      return `${chipsBar}<details class="fg-wd-filter-box" id="fg_wd_filter_details"${state.filterOpen ? ' open' : ''}>
        <summary>🎛️ 筛选池（23 作品分类 / 热度范围 / 指定作品）· ${activeCount ? `已启用 ${activeCount} 项` : '未限定'}</summary>
        <div class="fg-wd-filter-body">
          <div class="fg-wd-filter-row"><span class="fg-wd-muted">热度范围：</span>${postPresets.map(([mn,mx,lbl]) => pickButton('posts-preset',lbl,'',`${mn}:${mx}`,f.minPosts === mn && f.maxPosts === mx)).join('')}
            <span class="fg-wd-posts-custom"><input id="fg_wd_f_min" type="number" min="0" max="1000000" value="${f.minPosts || ''}" placeholder="最低" aria-label="最低热度"> ~ <input id="fg_wd_f_max" type="number" min="0" max="1000000" value="${f.maxPosts || ''}" placeholder="最高(不限)" aria-label="最高热度">${pickButton('apply-posts','应用')}</span></div>
          <div class="fg-wd-filter-row"><label>作品分类 <select id="fg_wd_f_cat" class="fg-wd-sel">${cats.length ? cats.map(c => `<option value="${esc(c.name)}"${state.selectedCat === c.name ? ' selected' : ''}>${esc(c.name)}（${c.charCount}人）</option>`).join('') : '<option value="">暂无分类（请先载入图鉴包）</option>'}</select></label>${pickButton('cat-inc','+ 只看此分类')}${pickButton('cat-exc','− 排除此分类')}</div>
          <div class="fg-wd-filter-row fg-wd-work-pick"><input id="fg_wd_f_work_q" type="search" value="${esc(state.workQuery || '')}" placeholder="按作品名或英文 tag 搜索（如 原神、碧蓝档案、fgo）" aria-label="搜索作品">
            <div class="fg-wd-work-suggest" id="fg_wd_work_suggest">${renderWorkSuggest(state.workQuery || '')}</div></div>
        </div></details>`;
    }
    function renderPicker() {
      for (const id of plans.keys()) if (id.startsWith('pick:')) plans.delete(id);
      const state = pickerState, hints = hintsOf(state.roleName), smart = state.tab === 'smart';
      const grid = list => `<div class="fg-wd-cand-grid">${list.map(candidateCard).join('')}</div>`;
      const focusId = topDoc.activeElement?.id, cursor = topDoc.activeElement?.selectionStart;
      const tools = smart ? `<div class="fg-wd-actions">${pickButton('reroll','换一批')}${pickButton('native','不用借脸')}
        ${cfg.wardrobeStrictHairEye && !state.nearEnabled ? pickButton('allow-near','查看近似') : ''}</div>` :
        `<div class="fg-wd-cat-bar"><input id="fg_wd_cat_q" type="search" aria-label="搜索姓名、作品或画图词" value="${esc(state.query)}" placeholder="姓名、作品中文/英文、画图词">${pickButton('search','搜索')}</div>
        <div class="fg-wd-cat-filters">${select('fg_wd_genderFilter','性别',genders,state.gender,'全部')}${select('fg_wd_hairMask','发色',hairOptions,state.hairMask,'全部')}${select('fg_wd_eyeMask','瞳色',eyeOptions,state.eyeMask,'全部')}</div>`;
      const results = state.loading ? '正在读取角色资料…' : state.error ? esc(state.error)+pickButton('search','重试') : smart ?
        !CastingMatch.canMatch(hints) ? '需先确认性别和主发色。'+pickButton('traits','补充特征') :
          `<h3>完全符合 · ${state.exact.length} 人</h3>${grid(state.exact)}${state.exact.length ? '' : '暂无完全符合的脸，可放宽上方筛选池或先按正文画。'}
          ${state.incomplete ? '部分资料暂不可用，请稍后重试。' : ''}${state.near.length ? '<h3>近似 · 需你确认</h3>'+grid(state.near) : ''}` :
        `<b>找到 ${state.total} 人</b>${grid(state.catalog)}<div class="fg-wd-pager">${state.page > 1 ? pickButton('prev','上一页') : ''}第 ${state.page} 页${state.total > 16*state.page ? pickButton('next','下一页') : ''}</div>`;
      pickerDlg.innerHTML = `<section class="fg-dir-dialog fg-wd-dialog-box"><header class="fg-dir-top fg-wd-hd"><div><h2>为 ${esc(state.roleName)} 挑脸</h2>${esc(CastingMatch.label(hints))}</div>${pickButton('close','返回衣柜')}</header>
        <div class="fg-wd-tabs">${pickButton('tab','按特征推荐','','smart',smart)}${pickButton('tab',`搜索全部角色（${records.length} 人）`,'','catalog',!smart)}</div>
        <div class="fg-dir-scroll fg-wd-body"><div class="fg-wd-toggles"><label><input id="fg_wd_keep" type="checkbox" ${state.keep ? 'checked' : ''}> 保留参考角色特征</label>
        <label><input id="fg_wd_thumb_toggle" type="checkbox" ${cfg.wardrobeShowThumbnails ? 'checked' : ''}> 🖼️ 显示角色参考缩略图（Danbooru 全年龄）</label></div>
        ${note('未说明的耳朵、眼镜等不会被随意去掉；每张卡片均提供中文外貌素描与必应/Danbooru 看原图入口。')}${renderPickerFilterPanel(state)}${tools}${results}</div></section>`;
      const det = pickerDlg.querySelector('#fg_wd_filter_details');
      if (det) det.addEventListener('toggle', () => { state.filterOpen = det.open; });
      if (focusId === 'fg_wd_cat_q' || focusId === 'fg_wd_f_work_q') {
        const input = pickerDlg.querySelector('#' + focusId);
        input?.focus?.({preventScroll:true}); input?.setSelectionRange?.(cursor,cursor);
      }
      scheduleThumbsForVisible();
    }
    function onPickerInput(event) {
      if (event.target.id === 'fg_wd_f_work_q') {
        pickerState.workQuery = event.target.value;
        const box = pickerDlg?.querySelector('#fg_wd_work_suggest');
        if (box) box.innerHTML = renderWorkSuggest(pickerState.workQuery);
        return;
      }
      if (event.target.id !== 'fg_wd_cat_q') return;
      pickerRequest++; pickerState.query = event.target.value; pickerState.page = 1;
      clearTimeout(pickerState.searchTimer);
      pickerState.searchTimer = setTimeout(() => loadPickerCatalog().catch(error),220);
    }
    function onPickerFilterChange(event) {
      const field = event.target.id.replace('fg_wd_','');
      if (field === 'keep') { pickerState.keep = event.target.checked; renderPicker(); return; }
      if (field === 'thumb_toggle') {
        wardrobe.updateConfig({ wardrobeShowThumbnails: event.target.checked });
        renderPicker();
        return;
      }
      if (['genderFilter','hairMask','eyeMask'].includes(field)) {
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
    async function mutateFilter(fn) {
      const next = await wardrobe.updateCastingFilter(fn(crewStore?.castingFilter || {}), pickerState.key);
      if (next.chatKey === chatKey()) crewStore = next;
      pickerState.page = 1;
    }
    async function pickerAction({ wpAct:act,wpCid:cid,wpValue:value }) {
      const state = pickerState, name = state.roleName;
      const detEl = pickerDlg?.querySelector('#fg_wd_filter_details');
      if (detEl) state.filterOpen = detEl.open;
      const catEl = pickerDlg?.querySelector('#fg_wd_f_cat');
      if (catEl?.value) state.selectedCat = catEl.value;
      if (act === 'close' || !validPicker(state)) return closePickerDrawer();
      if (act === 'close-zoom') { pickerDlg?.querySelector('#fg_wd_thumb_zoom')?.remove(); return; }
      if (act === 'zoom-thumb') { openThumbZoom(cid, value); return; }
      if (act === 'copy') return copyWords(cid,value);
      if (act === 'traits') { closePickerDrawer(); editName = name; return renderCrew(); }
      if (act === 'native') return finish(await wardrobe.bindRoleSkin(name,{ primaryCid:'',expectedRev:state.rev }));
      if (act === 'tab') { state.tab = value; state.page = 1; }
      else if (act === 'allow-near') state.nearEnabled = true;
      else if (act === 'reroll') {
        state.nonce++;
        for (const item of state.exact.concat(state.near)) state.previous.add(item.cid);
      } else if (act === 'prev' || act === 'next') state.page += act === 'prev' ? -1 : 1;
      else if (act === 'posts-preset') {
        const [mn, mx] = String(value || '0:0').split(':').map(Number);
        await mutateFilter(() => ({ minPosts: mn || 0, maxPosts: mx || 0 }));
      } else if (act === 'apply-posts') {
        const mn = Number(pickerDlg?.querySelector('#fg_wd_f_min')?.value) || 0;
        const mx = Number(pickerDlg?.querySelector('#fg_wd_f_max')?.value) || 0;
        await mutateFilter(() => ({ minPosts: mn, maxPosts: mx }));
      } else if (act === 'clear-posts') {
        await mutateFilter(() => ({ minPosts: 0, maxPosts: 0 }));
      } else if (act === 'cat-inc' || act === 'cat-exc') {
        const cat = pickerDlg?.querySelector('#fg_wd_f_cat')?.value;
        if (!cat) return;
        await mutateFilter(f => act === 'cat-inc'
          ? { includeCats: [...f.includeCats, cat], excludeCats: f.excludeCats.filter(x => x !== cat) }
          : { excludeCats: [...f.excludeCats, cat], includeCats: f.includeCats.filter(x => x !== cat) });
      } else if (act === 'rm-cat-inc') {
        await mutateFilter(f => ({ includeCats: f.includeCats.filter(x => x !== value) }));
      } else if (act === 'rm-cat-exc') {
        await mutateFilter(f => ({ excludeCats: f.excludeCats.filter(x => x !== value) }));
      } else if (act === 'work-inc' || act === 'work-exc') {
        if (!cid) return;
        await mutateFilter(f => act === 'work-inc'
          ? { includeWorks: [...f.includeWorks, cid], excludeWorks: f.excludeWorks.filter(x => x !== cid) }
          : { excludeWorks: [...f.excludeWorks, cid], includeWorks: f.includeWorks.filter(x => x !== cid) });
      } else if (act === 'work-browse') {
        if (!cid) return;
        await mutateFilter(f => ({ includeWorks: [cid], excludeWorks: f.excludeWorks.filter(x => x !== cid) }));
        state.tab = 'catalog'; state.query = ''; state.page = 1;
      } else if (act === 'rm-work-inc') {
        await mutateFilter(f => ({ includeWorks: f.includeWorks.filter(x => x !== value) }));
      } else if (act === 'rm-work-exc') {
        await mutateFilter(f => ({ excludeWorks: f.excludeWorks.filter(x => x !== value) }));
      } else if (act === 'clear-filters') {
        await mutateFilter(() => ({ includeCats:[], excludeCats:[], includeWorks:[], excludeWorks:[], minPosts:0, maxPosts:0 }));
      } else if (act === 'reject-face' || act === 'unreject-face') {
        if (!cid) return;
        const fresh = await wardrobe.loadChatStore(state.key);
        const cur = fresh.rejectedFaces[name] || [];
        fresh.rejectedFaces[name] = act === 'reject-face' ? [...new Set([...cur, cid])] : cur.filter(x => x !== cid);
        if (!fresh.rejectedFaces[name].length) delete fresh.rejectedFaces[name];
        crewStore = await wardrobe.saveChatStore(fresh);
      } else if (act.startsWith('pick-')) {
        const item = (state.tab === 'smart' ? state.exact.concat(state.near) : state.catalog).find(row => row.cid === cid);
        if (!item || state.loading) return;
        const mode = act === 'pick-canon' ? 'fanwork' : act === 'pick-cos' || state.tab === 'smart' && roleOf(name).identityMode === 'cos_oc' ? 'cos_oc' : 'oc';
        const hints = hintsOf(name), curRole = roleOf(name), role = { identityMode:mode, keepSkinTraits:state.keep, faceWeight:curRole.faceWeight };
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
