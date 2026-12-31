  const WardrobeUI = (() => {
    const wardrobe = WardrobeCasting, esc = v => escapeHtml(String(v ?? ''));
    const hairOptions = HAIR_BITS.map(([b], i) => [b, CastingMatch.hairNames[i]]);
    const eyeOptions = EYE_BITS.map(([b], i) => [b, CastingMatch.eyeNames[i]]);
    const genders = [[1, '女'], [2, '男']];
    const quickRoleOutfits = [['follow', '🔗 跟随全局'], ['original', '🛡️ 锁正常穿'], ['lingerie_peek', '🎀 内衣走光'], ['erotic', '🔥 真空擦边'], ['direct_peek', '💋 真空直球']];
    const quickGlobalOutfits = [['', '👗 正常穿'], ['lingerie_peek', '🎀 内衣走光'], ['erotic', '🔥 真空擦边'], ['direct_peek', '💋 真空直球']];
    const weights = [[0.8, '0.8'], [0.85, '0.85'], [0.9, '0.9'], [1, '1.0(默认)']];
    const postPresets = [[0, 0, '不限'], [150, 2500, '黄金 150~2500'], [20, 250, '冷门 20~250'], [250, 0, '热门 ≥250']];
    const plainIdentities = [['native', '🧬 原创长相（不套脸）'], ['borrow', '🎭 借动漫脸（只借五官）'], ['fanwork', '🌟 动漫原角色（她本人）']];
    const chatKey = () => Chatu8SnsStore.getCurrentChatKey();
    const crewExpanded = new Set(), themeDrawerOpen = new Set(), paletteDrawerOpen = new Set(), faceTuningOpen = new Set(), sendPreviewOpen = new Set(), candWordsOpen = new Set(), ledgerDiffOpen = new Set(), plans = new Map();
    const thumbCache = new Map(), thumbPending = new Set(), thumbQueue = [];
    let thumbInflight = 0;
    let crewDlg, pickerDlg, crewStore, scene, library, pickerFocus, crewFocus, editingSlot, editName, propEditName = '';
    let crewText = '', crewMessage = '', query = '', historyOpen = false, mutedOpen = false, addRoleOpen = false, globalThemeOpen = false, globalPaletteOpen = false, rulesOpen = false, globalBarOpen = false, ledgerOpen = false, ledgerFilter = 'all', sceneEditing = false, sceneHistoryOpen = false;
    let pickerState = {}, crewRequest = 0, pickerRequest = 0, pickerQuerySeq = 0, viewRequest = 0, statusStoryReq = 0, statusStoryBusy = false;
    let pickerShellKey = '', pickerAbort = null;
    const select = (id, lbl, rows, cur, empty = '未指定') => `<label>${lbl} <select id="${id}" class="fg-wd-sel">${(empty ? [['', empty], ...rows] : rows).map(([v, t]) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    const button = (act, text, name = '', val = '', active) => `<button type="button" data-wd-act="${act}" data-wd-role="${esc(name)}" data-wd-val="${esc(val)}"${active === undefined ? '' : ' aria-pressed="' + active + '"'}>${esc(text)}</button>`;
    const note = text => `<div class="fg-wd-muted fg-wd-explain">${esc(text)}</div>`;
    const error = r => showToast(String(r.message || r), true);
    function restoreFocus(t) {
      if (t?.isConnected) t.focus?.({ preventScroll: true });
      else if (t?.dataset?.wdRole) crewDlg?.querySelectorAll('[data-wd-act]').forEach(b => {
        if (b.dataset.wdRole === t.dataset.wdRole && b.dataset.wdAct === t.dataset.wdAct) b.focus?.({ preventScroll: true });
      });
    }
    const recLabelByCid = cid => {
      if (!cid) return '';
      const i = idToIdx.get(cid);
      if (i === undefined || !records[i]) return cid.split('::').pop() || cid;
      const n = cleanDisplayCharName(records[i][0]), w = workByTag.get(recordWorkTag[i] || records[i][7] || '')?.cnLabel;
      return w ? `${n}（${w}）` : n;
    };
    const workLabelByTag = wt => wt ? workByTag.get(wt)?.cnLabel || wt : '';
    function refUrls(cid, ctag, wtag) {
      const i = idToIdx.get(cid), q = [i !== undefined && records[i] ? cleanDisplayCharName(records[i][0]) : (ctag || ''), workByTag.get(wtag)?.cnLabel || ''].filter(Boolean).join(' ');
      return { bing: 'https://cn.bing.com/images/search?q=' + encodeURIComponent(q), danbooru: ctag ? 'https://danbooru.donmai.us/posts?tags=' + encodeURIComponent(ctag + ' rating:g') : '' };
    }
    const thumbInner = (k, e, lbl) => e?.status === 'ok' && e.preview
      ? `<img src="${esc(e.preview)}" alt="${esc(lbl)}" loading="lazy" referrerpolicy="no-referrer" data-wp-act="zoom-thumb" data-wp-cid="${esc(k)}" data-wp-value="${esc(lbl)}">`
      : `<span>${!e ? '加载参考图…' : e.status === 'err' ? '直连受限，点下方看图' : '暂无全年龄参考图'}</span>`;
    function renderThumbHtml(ctag, lbl) {
      const k = String(ctag || '').trim().toLowerCase();
      if (!k) return '';
      const e = thumbCache.get(k), cls = !e ? '' : e.status === 'ok' && e.preview ? ' is-ready' : ' is-empty';
      return `<div class="fg-wd-thumb-slot${cls}" data-thumb-label="${esc(lbl)}" data-thumb-ctag="${esc(k)}">${thumbInner(k, e, lbl)}</div>`;
    }
    function patchThumbSlots(k) {
      if (!pickerDlg || !isOpen(pickerDlg)) return;
      const e = thumbCache.get(k);
      pickerDlg.querySelectorAll('.fg-wd-thumb-slot[data-thumb-ctag]').forEach(s => {
        if (s.dataset.thumbCtag !== k) return;
        s.className = 'fg-wd-thumb-slot ' + (e?.status === 'ok' && e.preview ? 'is-ready' : 'is-empty');
        s.innerHTML = thumbInner(k, e, s.dataset.thumbLabel || k);
      });
    }
    const setThumb = (k, v) => { if (thumbCache.size >= 240) thumbCache.delete(thumbCache.keys().next().value); thumbCache.set(k, v); };
    async function fetchDanbooruThumb(k) {
      let timer;
      try {
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        if (ctrl) timer = setTimeout(() => ctrl.abort(), 7000);
        const res = await fetch('https://danbooru.donmai.us/posts.json?tags=' + encodeURIComponent(k) + '+rating:g&limit=6', { signal: ctrl?.signal, credentials: 'omit' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const posts = await res.json(), valid = Array.isArray(posts) ? posts.filter(p => p?.preview_file_url) : [];
        const sc = p => { const t = String(p.tag_string || ''); return (/\bsolo\b/.test(t) ? 1e5 : 0) - (/\b(?:monochrome|greyscale|sketch|comic|4koma|lineart)\b/.test(t) ? 5e4 : 0) + (Number(p.fav_count) || 0); };
        const best = valid.sort((a, b) => sc(b) - sc(a))[0];
        setThumb(k, best ? { status: 'ok', preview: best.preview_file_url, large: best.large_file_url || best.file_url || best.preview_file_url, page: best.id ? 'https://danbooru.donmai.us/posts/' + best.id : '' } : { status: 'empty' });
      } catch { setThumb(k, { status: 'err' }); }
      finally { clearTimeout(timer); thumbPending.delete(k); patchThumbSlots(k); }
    }
    function pumpThumbQueue() {
      if (!cfg.wardrobeShowThumbnails || !isOpen(pickerDlg)) { thumbQueue.length = 0; return; }
      while (thumbInflight < 3 && thumbQueue.length) {
        const k = thumbQueue.shift();
        if (!k || thumbCache.has(k) || thumbPending.has(k)) continue;
        thumbPending.add(k); thumbInflight++;
        fetchDanbooruThumb(k).finally(() => { thumbInflight = Math.max(0, thumbInflight - 1); pumpThumbQueue(); });
      }
    }
    function scheduleThumbsForVisible() {
      if (!cfg.wardrobeShowThumbnails || !isOpen(pickerDlg)) return;
      thumbQueue.length = 0;
      pickerDlg.querySelectorAll('.fg-wd-thumb-slot[data-thumb-ctag]').forEach(s => { const k = s.dataset.thumbCtag; if (k && !thumbCache.has(k) && !thumbPending.has(k)) thumbQueue.push(k); });
      pumpThumbQueue();
    }
    function openThumbZoom(k, lbl) {
      const e = thumbCache.get(k), host = pickerDlg?.querySelector('.fg-wd-dialog-box');
      if (e?.status !== 'ok' || !host) return;
      host.querySelector('#fg_wd_thumb_zoom')?.remove();
      const box = Object.assign(topDoc.createElement('div'), { id: 'fg_wd_thumb_zoom', className: 'fg-wd-zoom',
        innerHTML: `<div class="fg-wd-zoom-card"><img src="${esc(e.large || e.preview)}" alt="${esc(lbl)}" referrerpolicy="no-referrer"><div class="fg-wd-zoom-bar"><b>${esc(lbl)}</b>${e.page ? `<a href="${esc(e.page)}" target="_blank" rel="noopener noreferrer">打开 Danbooru 原帖</a>` : ''}<button type="button" data-wp-act="close-zoom">关闭大图</button></div></div>` });
      box.addEventListener('click', ev => { if (ev.target === box) box.remove(); });
      host.appendChild(box);
    }
    function shortChatLabel(k) {
      const s = String(k || ''), tail = s.slice(s.indexOf('|') + 1);
      if (!tail) return '当前会话';
      const d = tail.lastIndexOf(' - '), shown = (d >= 0 ? tail.slice(d + 3) : tail).trim() || tail;
      return shown.length > 22 ? shown.slice(0, 22) + '…' : shown;
    }

    let crewSearchTimer = null;
    function scheduleCrewSearch(val) {
      clearTimeout(crewSearchTimer);
      crewSearchTimer = setTimeout(() => {
        crewSearchTimer = null;
        query = val;
        renderCrewListOnly().catch(error);
      }, 120);
    }

    function ensureDialogs() {
      const modal = topDoc.getElementById(MODAL_ID);
      if (!modal) return false;
      const pause = () => CastingMatch.pauseHydration(1200);
      const wire = (dlg, cls, lbl, onEnter) => {
        dlg.className = cls; dlg.setAttribute('aria-label', lbl);
        dlg.addEventListener('scroll', pause, { passive: true, capture: true });
        for (const ev of ['keydown', 'keyup', 'keypress']) dlg.addEventListener(ev, e => {
          if (!/^(?:INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
          e.stopPropagation();
          if (ev === 'keydown' && e.key === 'Enter') onEnter(e);
        });
        modal.appendChild(dlg);
      };
      if (!crewDlg?.isConnected) {
        crewDlg = Object.assign(topDoc.createElement('dialog'), { id: 'fg_wardrobe_crew_dlg' });
        crewDlg.addEventListener('input', e => {
          if (e.target.id === 'fg_wd_search') {
            pause();
            if (e.isComposing) { clearTimeout(crewSearchTimer); return; }
            scheduleCrewSearch(e.target.value);
          }
        });
        crewDlg.addEventListener('compositionend', e => {
          if (e.target.id === 'fg_wd_search') { pause(); scheduleCrewSearch(e.target.value); }
        });
        crewDlg.addEventListener('cancel', e => { e.preventDefault(); closeCrewDrawer(); });
        crewDlg.addEventListener('click', e => { const b = e.target.closest?.('[data-wd-act]'); if (b) { e.stopPropagation(); crewAction(b.dataset).catch(error); } });
        crewDlg.addEventListener('change', onCrewChange);
        wire(crewDlg, 'fg-director fg-wd-dlg', '角色长相与衣柜', e => {
          if (e.target.id === 'fg_wd_add_name') { e.preventDefault(); submitAddRole(); }
          else if (e.target.id === 'fg_wd_scene_input') { e.preventDefault(); crewAction({ wdAct: 'save-scene' }).catch(error); }
          else if (e.target.id === 'fg_wd_prop_input') { e.preventDefault(); crewAction({ wdAct: 'save-prop', wdRole: propEditName }).catch(error); }
          else if (e.target.dataset?.wdCustomInput !== undefined) {
            e.preventDefault();
            crewAction({ wdAct: 'apply-custom-theme', wdRole: e.target.dataset.wdCustomInput }).catch(error);
          } else if (e.target.dataset?.wdCustomColor !== undefined) {
            e.preventDefault();
            crewAction({ wdAct: 'apply-custom-color', wdRole: e.target.dataset.wdCustomColor, wdVal: 'primary' }).catch(error);
          }
        });
      }
      if (!pickerDlg?.isConnected) {
        pickerDlg = Object.assign(topDoc.createElement('dialog'), { id: 'fg_wardrobe_picker_dlg' });
        pickerDlg.addEventListener('cancel', e => { e.preventDefault(); const z = pickerDlg.querySelector('#fg_wd_thumb_zoom'); z ? z.remove() : closePickerDrawer(); });
        pickerDlg.addEventListener('click', e => { const b = e.target.closest?.('[data-wp-act]'); if (b) { e.stopPropagation(); pickerAction(b.dataset).catch(error); } });
        pickerDlg.addEventListener('change', onPickerFilterChange);
        pickerDlg.addEventListener('input', onPickerInput);
        wire(pickerDlg, 'fg-director fg-wd-dlg fg-wd-picker-dlg', '自己挑脸', e => {
          if (e.target.id === 'fg_wd_cat_q') { e.preventDefault(); pickerState.page = 1; loadPickerCatalog(true); }
          else if (e.target.id === 'fg_wd_f_min' || e.target.id === 'fg_wd_f_max') { e.preventDefault(); pickerAction({ wpAct: 'apply-posts' }).catch(error); }
        });
      }
      return true;
    }

    const isOpen = dlg => Boolean(dlg && (dlg.open || dlg.getAttribute('open') !== null));
    const showDlg = dlg => { if (!dlg || isOpen(dlg)) return; try { if (dlg.showModal) { dlg.showModal(); return; } } catch {} dlg.setAttribute('open', ''); };
    const hideDlg = dlg => { if (!dlg) return; try { if (dlg.open && dlg.close) dlg.close(); } catch {} dlg.removeAttribute('open'); };
    function closePickerDrawer() {
      pickerRequest++; pickerQuerySeq++; try { pickerAbort?.abort?.(); } catch {}
      pickerAbort = null; pickerShellKey = ''; thumbQueue.length = 0;
      pickerDlg?.querySelector('#fg_wd_thumb_zoom')?.remove();
      clearTimeout(pickerState.searchTimer);
      OverlayStack.remove('wardrobe-picker'); hideDlg(pickerDlg);
      restoreFocus(pickerFocus); pickerFocus = null;
    }
    function closeCrewDrawer() {
      crewRequest++; clearTimeout(crewSearchTimer); crewSearchTimer = null; closePickerDrawer(); OverlayStack.remove('wardrobe-crew');
      editingSlot = null; propEditName = ''; sceneEditing = false; sceneHistoryOpen = false;
      addRoleOpen = false; globalThemeOpen = false; globalPaletteOpen = false; rulesOpen = false; globalBarOpen = false; hideDlg(crewDlg);
      restoreFocus(crewFocus); viewRequest++; historyOpen = mutedOpen = false;
      editName = query = ''; crewExpanded.clear(); themeDrawerOpen.clear(); paletteDrawerOpen.clear(); faceTuningOpen.clear(); candWordsOpen.clear();
      plans.clear(); ledgerDiffOpen.clear(); sendPreviewOpen.clear();
      crewText = ''; library = scene = null;
    }
    function cleanup() {
      closeCrewDrawer();
      try { pickerDlg?.remove(); crewDlg?.remove(); } catch {}
      pickerDlg = crewDlg = crewStore = null; crewExpanded.clear(); themeDrawerOpen.clear(); paletteDrawerOpen.clear();
    }

    async function refreshCrew(reopen = false) {
      if (!ensureDialogs()) return;
      CastingMatch.pauseHydration(1200);
      const id = ++crewRequest, key = chatKey(), active = () => !isDestroyed && id === crewRequest && key === chatKey() && crewDlg?.isConnected;
      const status = crewDlg.querySelector('#fg_wd_refresh_status'), btn = crewDlg.querySelector('#fg_wd_refresh');
      if (btn) btn.disabled = true;
      if (status) status.textContent = '正在读取当前聊天和档案…';
      if (reopen) crewFocus = topDoc.activeElement;
      try {
        if (crewStore?.chatKey !== key) { crewExpanded.clear(); themeDrawerOpen.clear(); editingSlot = null; addRoleOpen = false; globalThemeOpen = false; }
        let store = await wardrobe.loadChatStore(key, { refresh: true }), msg = '';
        if (!active()) return;
        if (!reopen && cfg.enabled && records.length) {
          const queued = syncing;
          await runSync(true, '剧组刷新');
          if (!active()) return;
          store = await wardrobe.loadChatStore(key);
          if (queued) msg = '绿灯同步已排队';
          else if (lastDiag.wardrobeError || lastDiag.worldbookStatus?.startsWith('写入异常')) msg = '同步异常 · ' + (lastDiag.wardrobeError || lastDiag.worldbookStatus);
        }
        const payload = await getRecentChatPayload(2, 'all', cfg.skipGreeting !== false, true);
        if (!active()) return;
        const floors = payload.wardrobeFloors || payload.floors;
        crewText = wardrobe.recentText(payload.rawText, floors);
        scene = { floors }; crewStore = store;
        crewMessage = reopen ? '' : ['已刷新 ' + new Date().toLocaleTimeString(), msg].filter(Boolean).join(' · ');
        await renderCrew();
        if (!active()) return;
        if (reopen) { showDlg(crewDlg); OverlayStack.push('wardrobe-crew', closeCrewDrawer, () => isOpen(crewDlg)); }
        syncStatusEntry();
      } catch (err) {
        if (!active()) return;
        const msg = '剧组刷新失败 · ' + (err?.message || String(err));
        if (status) status.textContent = msg;
        showToast(msg, true);
      } finally { if (active() && btn) btn.disabled = false; }
    }
    const openCrewDrawer = () => refreshCrew(true);

    function paintStoryBar(bar, mode) {
      if (!bar) return;
      bar.innerHTML = mode === 'original'
        ? `<button type="button" class="fg-btn sm sec fg-wd-story-pill is-orig" data-wd-story-toggle="fanwork">🧬 纯原创卡 · 已停自动认亲与塞动漫脸（仅本聊天，点切回）</button><div class="fg-wd-story-note">防原创角色撞名串戏；手选借动漫脸、手动中转、DIY 与衣柜照常独立生效。</div>`
        : `<button type="button" class="fg-btn sm sec fg-wd-story-pill" data-wd-story-toggle="original" title="仅对当前聊天生效：关闭动漫同名自动认亲与后台自动配脸，保留手选借脸、DIY 与衣柜">🎭 同人/混穿卡（按名自动认动漫角色 · 点切纯原创）</button>`;
    }

    async function toggleStatusStoryMode(nextMode, modal) {
      if (statusStoryBusy) return;
      statusStoryBusy = true;
      try {
        const key = chatKey(), fresh = await wardrobe.loadChatStore(key);
        fresh.storyMode = nextMode === 'original' ? 'original' : 'fanwork';
        const saved = await wardrobe.saveChatStore(fresh);
        if (key !== chatKey() || isDestroyed) return;
        if (crewStore?.chatKey === key) crewStore = saved;
        paintStoryBar(modal?.querySelector?.('#fg_wd_story_bar'), saved.storyMode);
        if (isOpen(crewDlg)) await renderCrew();
        if (cfg.enabled && records.length) runSync(true, '切换本聊天故事类型').catch(() => {});
        showToast(saved.storyMode === 'original'
          ? '🧬 已切换为纯原创卡模式（已停同名自动认亲与后台自动塞动漫脸，手选借脸与衣柜照常生效）'
          : '🎭 已切回同人/混穿卡模式（仅本聊天）');
      } catch (err) { error(err); }
      finally { statusStoryBusy = false; }
    }
    function syncStatusEntry(modal = topDoc.getElementById(MODAL_ID)) {
      if (!modal) return;
      const btn = modal.querySelector('#fg_open_wardrobe_crew');
      if (btn) {
        const ws = typeof DirectorBridge !== 'undefined' ? DirectorBridge.getWardrobeSettings() : { wardrobeMode: '原装' };
        const gm = crewStore?.chatKey === chatKey() && crewStore.globalHangerMode ? crewStore.globalHangerMode : ws.wardrobeMode;
        const mTag = ({ 内衣走光: ' · 🎀内衣走光', lingerie_peek: ' · 🎀内衣走光', 色气暴改: ' · 🔥暴改', erotic: ' · 🔥暴改', 直球走光: ' · 💋直球走光', direct_peek: ' · 💋直球走光', 泳装: ' · 👙泳装' })[gm] ||
          (String(gm || '').startsWith('theme:') ? ' · ' + WardrobeThemes.getHangerLabel(gm) : '');
        const mu = Array.isArray(lastMutedGreenlightHits) ? lastMutedGreenlightHits.length : 0;
        btn.textContent = `👗 角色长相与衣柜${mTag}${mu > 0 ? ` · 静音${mu}` : ''}`;
        btn.classList.toggle('fg-wd-entry-hot', Boolean(mTag || mu > 0));
      }
      const scopeBar = modal.querySelector('#fg_scope_bar');
      if (!scopeBar) return;
      let bar = modal.querySelector('#fg_wd_story_bar');
      if (!bar) {
        bar = Object.assign(topDoc.createElement('div'), { id: 'fg_wd_story_bar', className: 'fg-wd-story-bar' });
        bar.addEventListener('click', e => { const t = e.target.closest?.('[data-wd-story-toggle]'); if (t) { e.stopPropagation(); toggleStatusStoryMode(t.dataset.wdStoryToggle, modal); } });
        if (typeof scopeBar.insertAdjacentElement === 'function') scopeBar.insertAdjacentElement('afterend', bar);
        else scopeBar.parentNode?.insertBefore?.(bar, scopeBar.nextSibling || null) ?? scopeBar.parentNode?.appendChild?.(bar);
      }
      const key = chatKey();
      if (crewStore?.chatKey === key) paintStoryBar(bar, crewStore.storyMode);
      else {
        const req = ++statusStoryReq;
        wardrobe.loadChatStore(key).then(st => { if (req === statusStoryReq && key === chatKey() && !isDestroyed && bar.isConnected) paintStoryBar(bar, st.storyMode); }).catch(() => {});
      }
    }

    const roleOf = n => crewStore.roles[n] || wardrobe.createRole();
    const hintsOf = n => scene.traits.get(n) || wardrobe.auditionHints(n, roleOf(n), library.records[n], crewText, scene);
    const isCanon = (n, r) => !['oc', 'cos_oc'].includes(r.identityMode) && (scene.confirmed.has(n) || r.identityMode === 'fanwork' || r.castStatus === 'canon' || r.identityMode === 'auto' && wardrobe.dnaHasFanworkIp(library.records[n]));
    const faceId = (n, r) => isCanon(n, r) ? r.boundCanonCid || scene.hits.find(h => h.roleName === n)?.cid : r.castingPrimaryCid;
    const valueOf = id => topDoc.getElementById('fg_wd_' + id)?.value || '';
    const hot = idx => CastingMatch.postsAt(idx) ? '热度 ' + CastingMatch.postsAt(idx) : '热度未知';

    function traitForm(name = '') {
      const role = roleOf(name), skip = ['ignore', '忽略此项'], th = wardrobe.getRoleTraitHints(role);
      const ah = name ? wardrobe.auditionHints(name, { ...role, genderHint: 0, hairHint: 0, eyeHint: 0, hairLengthHint: '', hairStyleHint: 0, ignoreGender: false, ignoreHair: false, ignoreEyes: false }, library.records[name], crewText, scene) : {};
      const mNames = (m, bits, names) => bits.flatMap(([b], i) => (m & b) ? [names[i]] : []).join('/');
      const aLbl = v => name ? (v ? `自动读取（当前：${v}）` : '自动读取（未识别）') : '未指定';
      const rows = [
        ['gender', '性别', [...genders, skip], role.ignoreGender ? 'ignore' : th.genderMask, ah.genderMask === 1 ? '女' : ah.genderMask === 2 ? '男' : ''],
        ['hair', '发色', [...hairOptions, skip], role.ignoreHair ? 'ignore' : th.hairMask, mNames(ah.hairMask || 0, HAIR_BITS, CastingMatch.hairNames)],
        ['eyes', '瞳色', [...eyeOptions, skip], role.ignoreEyes ? 'ignore' : wardrobe.eyeMaskOf(role.eyeHint), mNames(ah.eyeMask || 0, EYE_BITS, CastingMatch.eyeNames)],
        ['length', '发长', [['short', '短发'], ['medium', '中长发'], ['long', '长发'], skip], role.hairLengthHint || '', ({ short: '短发', medium: '中长发', long: '长发' })[ah.hairLength] || ''],
        ['style', '发型', [...CastingMatch.styles.map(([k, cn]) => [CastingMatch.STYLE[k], cn]), skip], role.hairStyleHint || '', CastingMatch.styles.filter(([k]) => (ah.hairStyle || 0) & CastingMatch.STYLE[k]).map(([, cn]) => cn).join('/')],
      ];
      return `<div class="fg-wd-add-box"><div class="fg-wd-actions">${name ? '' : '<input id="fg_wd_add_name" maxlength="80" placeholder="姓名" aria-label="姓名">'}
        ${rows.map(([k, lbl, opts, cur, auto]) => `<span class="fg-wd-trait-field">${select('fg_wd_' + k, lbl, opts, cur, aLbl(auto))}${name && cur ? button('reset-trait', '↩ 恢复此项', name, k) : ''}</span>`).join('')}
        ${button('save-traits', name ? '保存特征' : '添加角色', name)}${name ? button('reset-traits', '全部恢复自动', name) : ''}${button('cancel-traits', '取消')}</div>
        ${note('手填优先，留空或点单项「↩ 恢复此项」立即切回自动读取（不修改档案库原文）。')}</div>`;
    }

    function renderTwoRowHangerSelector(rn, role, activeKey, curSel) {
      const isG = !rn, act = isG ? 'global-outfit' : 'outfit', open = isG ? globalThemeOpen : themeDrawerOpen.has(rn);
      const hangers = role?.hangers || {}, hasH = hk => Boolean(hangers[hk] && (hangers[hk].upper || hangers[hk].lower || hangers[hk].details));
      const row1 = `<div class="fg-wd-seg">${(isG ? quickGlobalOutfits : quickRoleOutfits).map(([k, l]) => button(act, l, rn, k, String(curSel || '') === k)).join('')}</div>`;
      const atk = activeKey.startsWith('theme:') ? activeKey : '';
      const activeChip = atk ? `<button type="button" class="fg-wd-theme-active" data-wd-act="${act}" data-wd-role="${esc(rn)}" data-wd-val="${esc(atk)}" aria-pressed="${String(curSel) === atk}">${esc(WardrobeThemes.getHangerLabel(atk))}${hasH(atk) && !hangers[atk]?.dirty ? ' <i class="fg-wd-collected-dot">✓ 已挂入衣架</i>' : ''}</button>` : '';
      const savedChips = !isG ? Object.keys(hangers).filter(k => k.startsWith('theme:') && hasH(k) && k !== atk).slice(0, 4).map(k =>
        `<button type="button" class="fg-wd-theme-saved" data-wd-act="outfit" data-wd-role="${esc(rn)}" data-wd-val="${esc(k)}" aria-pressed="false">${esc(WardrobeThemes.getHangerLabel(k))} <i class="fg-wd-collected-dot">✓</i></button>`
      ).join('') : '';
      const totalOv = isG ? Object.values(crewStore?.roles || {}).filter(r => r && r.outfitOverride && r.outfitOverride !== 'follow').length : 0;
      const row2 = `<div class="fg-wd-hanger-row2">${activeChip}${savedChips}
        ${button('toggle-theme-drawer', `🎭 挑二游皮肤${open ? ' ▴' : ' (20款) ▾'}`, rn, '', open)}
        ${button(isG ? 'random-global-theme' : 'random-role-theme', '🎲 随机抽皮肤', rn)}
        ${isG ? (activeKey !== 'base' ? button('redraw-global', '🔄 重做当前衣架', '', activeKey) : '') : button('redraw', '🔄 重做当前衣架', rn, activeKey)}</div>`;
      if (!open) return `<div class="fg-wd-hanger-bar">${row1}${row2}</div>`;
      const groupsHtml = WardrobeThemes.THEME_GROUPS.map(([gid, gt]) => `<div class="fg-wd-theme-grp"><b>${esc(gt)}</b><div class="fg-wd-theme-chips">${
        WardrobeThemes.BUILTIN_THEME_KEYS.filter(k => WardrobeThemes.THEME_RECIPES[k].group === gid).map(k =>
          button(act, WardrobeThemes.THEME_RECIPES[k].label + (!isG && hasH(k) && !hangers[k]?.dirty ? ' ✓' : ''), rn, k, String(curSel) === k)
        ).join('')}</div></div>`).join('');
      const customBox = `<div class="fg-wd-theme-custom"><input type="text" maxlength="10" data-wd-custom-input="${esc(rn)}" placeholder="✏️ 自定义2~10字主题（如 温泉浴巾、海盗船长）" aria-label="自定义服装主题">${button('apply-custom-theme', '定做此主题', rn)}</div>`;
      return `<div class="fg-wd-hanger-bar">${row1}${row2}<div class="fg-wd-theme-drawer">${groupsHtml}${customBox}</div></div>`;
    }

    function formatPaletteLabel(primary, secondary) {
      const p = WardrobeThemes.colorZh(primary), s = WardrobeThemes.colorZh(secondary);
      if (p && s) return `${p}+${s}`;
      if (p) return `${p}+自动`;
      if (s) return `自动+${s}`;
      return '';
    }

    function renderPaletteDrawerHtml({ roleName = '', role = null, choice = null, genderBit = 0 } = {}) {
      const isGlobal = !roleName;
      const actP = isGlobal ? 'set-global-primary' : 'set-role-primary';
      const actS = isGlobal ? 'set-global-secondary' : 'set-role-secondary';
      const curP = isGlobal ? (crewStore?.globalPrimaryColor || '') : (role?.diyPrimaryColor || '');
      const curS = isGlobal ? (crewStore?.globalSecondaryColor || '') : (role?.diySecondaryColor || '');
      const curH = !isGlobal && choice && choice.hangerKey !== 'base' ? role?.hangers?.[choice.hangerKey] : null;
      const aiP = curH?.primaryColor || '', aiS = curH?.secondaryColor || '';
      const subRow = (() => {
        if (isGlobal || !choice || choice.hangerKey === 'base') return '';
        const opts = WardrobeThemes.getSubTypeOptions(choice.hangerKey, genderBit);
        if (!opts.length) return '';
        const curSub = WardrobeThemes.normalizeSubType(role?.diySubTypes?.[choice.hangerKey]);
        return `<div class="fg-wd-pal-row"><span class="fg-wd-pal-lbl">版型</span><div class="fg-wd-pal-chips">
          ${button('set-subtype', '🎲 自动错开', roleName, `${choice.hangerKey}|`, !curSub)}
          ${opts.map(o => button('set-subtype', `${o.code} ${o.short}`, roleName, `${choice.hangerKey}|${o.code}`, curSub === o.code)).join('')}
        </div></div>`;
      })();
      const dots = (act, cur) => WardrobeThemes.COLOR_PALETTE.map(([k, zh, hex]) =>
        `<button type="button" class="fg-wd-color-dot" data-wd-act="${act}" data-wd-role="${esc(roleName)}" data-wd-val="${esc(k)}" aria-pressed="${cur === k}" title="${esc(zh)}"><i style="background:${hex}"></i><span>${esc(zh)}</span></button>`
      ).join('');
      const pAutoLbl = !curP && aiP ? `🤖 自动(${aiP})` : '🤖 自动';
      const sAutoLbl = !curS && aiS ? `🤖 自动(${aiS})` : '🤖 自动';
      return `<div class="fg-wd-palette-drawer">
        ${subRow}
        <div class="fg-wd-pal-row"><span class="fg-wd-pal-lbl">主色</span><div class="fg-wd-color-dots">
          ${button(actP, pAutoLbl, roleName, '', !curP)}${dots(actP, curP)}
        </div></div>
        <div class="fg-wd-pal-row"><span class="fg-wd-pal-lbl">副色</span><div class="fg-wd-color-dots">
          ${button(actS, sAutoLbl, roleName, '', !curS)}${button(actS, '🚫 无', roleName, 'none', curS === 'none')}${dots(actS, curS)}
        </div></div>
        <div class="fg-wd-pal-custom">
          <input type="text" maxlength="8" data-wd-custom-color="${esc(roleName)}" placeholder="✏️ 自定义色词（如 酒红、薄荷绿）" aria-label="自定义颜色">
          ${button('apply-custom-color', '设主色', roleName, 'primary')}
          ${button('apply-custom-color', '设副色', roleName, 'secondary')}
          ${isGlobal ? button('redraw-all-unlocked', '🔄 重刷未锁改造衣架') : ''}
        </div>
        <div class="fg-wd-muted">💡 配色与版型仅对走光/皮肤衣架生效，不影响「正常穿」原装；改色后未加锁的改造衣架会在下轮自动重做。</div>
      </div>`;
    }

    function showSlots(name, role) {
      const entries = [], seen = new Set();
      for (const hk of ['base', 'lingerie_peek', 'erotic', ...Object.keys(role.hangers || {})]) {
        const nk = WardrobeThemes.normalizeHangerKey(hk);
        if (!nk || seen.has(nk)) continue;
        seen.add(nk);
        const h = role.hangers?.[nk];
        if (h || ['base', 'lingerie_peek', 'erotic'].includes(nk)) entries.push([nk, WardrobeThemes.getHangerLabel(nk), h]);
      }
      return `<div class="fg-wd-slots">${entries.map(([hk, lbl, h]) => {
        const val = WardrobeSnapshots.formatThreePartOutfit(h), fixed = Boolean(role.lockedSlots?.[hk]), dirty = Boolean(h?.dirty);
        const editing = editingSlot?.name === name && editingSlot.slot === hk, act = (k, t) => button(k, t, name, hk);
        const metaBadgeText = [
          h?.subType ? WardrobeThemes.getSubTypeLabel(hk, h.subType, role.inferredGenderBit || 0) : '',
          [h?.primaryColor, h?.secondaryColor].filter(Boolean).join('+'),
        ].filter(Boolean).join(' · ');
        const partsHtml = val
          ? `<div class="fg-wd-slot-parts">${h?.upper ? `<div><b>👕 上装</b><span>${esc(h.upper)}</span></div>` : ''}${h?.lower ? `<div><b>🩳 下装</b><span>${esc(h.lower)}</span></div>` : ''}${h?.details ? `<div><b>✨ 细节与内搭</b><span>${esc(h.details)}</span></div>` : ''}</div>`
          : '<div class="fg-wd-slot-val">尚未收集此套衣服，穿戴生图自动存入或点手改填写。</div>';
        return `<div class="fg-wd-slot"><b>${esc(lbl)}${val ? ' <span class="fg-wd-collected-dot">✓ 已存</span>' : ''}${metaBadgeText ? ` <span class="fg-wd-chip-soft">${esc(metaBadgeText)}</span>` : ''}${fixed ? ' · 🔒已固定' : dirty ? ' · 待重做' : ''}</b>
          ${editing ? `<textarea class="fg-wd-textarea" id="fg_wd_slot_input" placeholder="上半身; 下半身与鞋袜; 衣服小细节（分号 ; 隔开）" aria-label="${esc(lbl)}画图词">${esc(val)}</textarea>${act('save-slot', '保存')}${act('cancel-slot', '取消')}` :
            `${partsHtml}<div class="fg-wd-actions fg-wd-slot-acts">${act('outfit', '穿这套')}${val ? act('lock', fixed ? '解除固定' : '🔒 固定') : ''}${act('redraw', '🔄 重做')}${act('edit-slot', '✏️ 手改')}${val ? act('clear-slot', '🗑️') : ''}</div>`}</div>`;
      }).join('')}</div>`;
    }

    function renderKeepOcSwitches(name, role) {
      const sw = (f, lbl, keep) => `<div class="fg-wd-oc-keep-item"><span>${lbl}：</span><div class="fg-wd-seg">${button('keep-oc', '跟同人', name, `${f}:0`, !keep)}${button('keep-oc', '留原创', name, `${f}:1`, Boolean(keep))}</div></div>`;
      return `<div class="fg-wd-oc-keep-box">${sw('keepOcEyes', '👁️ 眼睛', role.keepOcEyes)}${sw('keepOcHairStyle', '💇‍♀️ 发型', role.keepOcHairStyle !== false)}${sw('keepOcHairColor', '🎨 发色', role.keepOcHairColor)}
        <div class="fg-wd-muted">固定底线：原创角色上下半身身段、虎牙/泪痣等面部印记与当前衣架配饰 100% 保留。</div></div>`;
    }

    function translatePromptBrief(text) {
      const s = String(text || '').trim();
      if (!s || !/[a-zA-Z]{2,}/.test(s)) return '';
      const clean = s.replace(/【[^】]*】|（[^）]*）/g, '').replace(/(?:上装|下装|细节):/g, ',');
      const out = [], seen = new Set();
      for (const raw of clean.split(/[,;；/\n]+/)) {
        const tok = raw.trim().replace(/^\d+(?:\.\d+)?::|::$/g, '').trim();
        if (!tok || !/[a-zA-Z]{2,}/.test(tok)) continue;
        let zh = '';
        if (typeof CastingMatch !== 'undefined' && CastingMatch.translateAtom) zh = CastingMatch.translateAtom(tok);
        else if (typeof tagZhLookup === 'function') {
          const hit = tagZhLookup(tok) || tagZhLookup(tok.replace(/ /g, '_'));
          zh = typeof hit === 'string' ? hit : (hit?.zh || hit?.cn || hit?.t || '');
        }
        if (zh && zh !== tok && !seen.has(zh)) {
          seen.add(zh);
          out.push(zh);
          if (out.length >= 10) break;
        }
      }
      return out.join('、');
    }

    function preview(plan, name, id, picker = false, ctxInfo = null) {
      if (picker) {
        plans.set(id, plan);
        const words = (f, l) => `<div class="fg-wd-words"><b>${l}</b><code>${esc(plan[f] || (f === 'positive' ? '按正文描写画脸' : '无'))}</code>${plan[f] ? pickButton('copy', '复制' + l, id, f) : ''}</div>`;
        return `<div class="fg-wd-preview"><strong>本次角色画图词</strong>${words('positive', '正面词')}${words('negative', '排除词')}</div>`;
      }
      const sp = WardrobeDnaBridge.buildEffectiveSendPreview({
        roleName: name, role: ctxInfo?.role || roleOf(name),
        dnaApiRole: WardrobeDnaBridge.getDnaRole(name), dnaRec: library?.records?.[name] || null,
        plan, choice: ctxInfo?.choice || {}, actorLabel: ctxInfo?.actorLabel || '', hints: ctxInfo?.hints || null, skin: ctxInfo?.skin || null,
      });
      plans.set(id, { ...plan, full: sp.copyText });
      const cancelled = Array.isArray(plan.cancelledRemoved) ? plan.cancelledRemoved : [];
      const ucHtml = (plan.removed.length || cancelled.length) ? `<div class="fg-wd-uc-bar"><span class="fg-wd-muted">🚫 排除项（点 × 取消）：</span>${
        plan.removed.map(t => `<button type="button" class="fg-wd-uc-chip" data-wd-act="cancel-uc" data-wd-role="${esc(name)}" data-wd-val="${esc(t)}">${esc(t)} ×</button>`).join('')
      }${
        cancelled.map(t => `<button type="button" class="fg-wd-uc-chip is-restorable" data-wd-act="restore-uc" data-wd-role="${esc(name)}" data-wd-val="${esc(t)}">+ 恢复 ${esc(t)}</button>`).join('')
      }${cancelled.length > 1 ? button('reset-uc', '恢复全部', name) : ''}</div>` : '';
      const rowsHtml = sp.rows.map(r => {
        const zhBefore = r.state === 'replaced' ? translatePromptBrief(r.before) : '';
        const zhAfter = translatePromptBrief(r.after);
        return `<div class="fg-wd-sp-row is-${r.state}">
          <div class="fg-wd-sp-lbl">${esc(r.label)}</div>
          <div class="fg-wd-sp-val">
            ${r.state === 'replaced' ? `<div class="fg-wd-sp-before">原档案：<span>${esc(r.before)}</span>${zhBefore ? `<em>（译：${esc(zhBefore)}）</em>` : ''}</div>` : ''}
            <div class="fg-wd-sp-after"><b>${r.state === 'same' ? '原样发送：' : '最终发送：'}</b>${esc(r.after)}${zhAfter ? `<span class="fg-wd-sp-zh">译：${esc(zhAfter)}</span>` : ''}</div>
          </div>
        </div>`;
      }).join('');
      return `<div class="fg-wd-send-preview">
        <div class="fg-wd-sp-hd"><strong>📤 最终发给 AI 预览（替换前 ➔ 替换后）</strong>${button('copy', '📋 复制全文', name, 'full')}</div>
        <div class="fg-wd-sp-list">${rowsHtml}</div>${ucHtml}
      </div>`;
    }

    function roleCard(name, skins) {
      const role = roleOf(name), hints = hintsOf(name), canon = isCanon(name, role), cid = faceId(name, role);
      const idx = idToIdx.get(cid), skin = skins.get(idx) || (role.skinMetaSnap?.cid === cid ? role.skinMetaSnap : undefined), plan = wardrobe.faceFor(role, hints, skin, canon, scene.uncertain.has(name) || scene.occupied.has(CastingMatch.person(cid)));
      const pws = DirectorBridge.getWardrobeSettings();
      const choice = wardrobe.outfitChoice(role, canon, library.records[name], crewStore.globalHangerMode || pws.wardrobeMode, crewStore.globalWardrobeGender || pws.wardrobeGender, hints.genderMask || skin?.trait);
      const action = (a, t, v, active) => button(a, t, name, v, active);
      const storedCount = Object.values(role.hangers || {}).filter(h => h && (h.upper || h.lower || h.details)).length;
      const status = wardrobe.dnaForm(library.records[name]?.['姓名'] || name).status;
      const formMorphed = !canon && cid && wardrobe.isRoleFormAppearanceChanged(name, role, library.records[name]);
      const reason = role.needsReselect ? '旧记录已备份，请重新挑选。' :
        formMorphed ? '⚡ 当前形态外貌已变，已自动暂停旧借脸（切回自动恢复）' :
        (!canon && cid && crewStore.storyMode === 'original' && role.skinSource !== 'manual') ? '🧬 纯原创卡已暂停旧自动配脸（如需使用请改用手动挑脸）' :
        plan.suspended ? '档案变化，暂按原创设定画。' : '';
      const missing = [![1, 2].includes(hints.genderMask) && '性别', !hints.primaryHairBit && '主发色'].filter(Boolean);
      const curLbl = choice.effectiveMode === 'direct_peek' ? '💋 真空直球' : choice.effectiveMode === 'erotic' ? '🔥 真空擦边' : WardrobeThemes.getHangerLabel(choice.hangerKey);
      const activeLocked = Boolean(role.lockedSlots?.[choice.hangerKey]);
      const pausedOrigAuto = !canon && cid && crewStore.storyMode === 'original' && role.skinSource !== 'manual';
      const plainIdState = canon ? 'fanwork' : (cid && !pausedOrigAuto ? 'borrow' : 'native');
      const tuneOpen = faceTuningOpen.has(name), spOpen = sendPreviewOpen.has(name);
      const ctagKey = String(skin?.ctag || '').trim().toLowerCase();
      const thumbEntry = ctagKey ? thumbCache.get(ctagKey) : null;
      const avHtml = thumbEntry?.status === 'ok' && thumbEntry.preview
        ? `<img src="${esc(thumbEntry.preview)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
        : esc([...name][0] || '?');
      const here = scene?.presentNames?.includes(name);
      const inLastGen = Boolean(crewStore?.lastGenNames?.includes(name));
      const baseName = wardrobe.dnaForm(name).base || name;
      const aliasStr = WardrobeDnaBridge.mergeAliasText(baseName, role.aliasText, library.records[name]?.['别称']);
      const triggers = [baseName, ...(aliasStr ? aliasStr.split('、') : [])].filter(Boolean);
      const floorTxt = String(scene?.text || crewText || '');
      const hitWord = triggers.find(w => floorTxt && floorTxt.includes(w)) || '';
      const given2 = /^[\u4e00-\u9fa5]{3,4}$/.test(baseName) && !triggers.includes(baseName.slice(-2)) ? baseName.slice(-2) : '';
      const latestLog = (crewStore?.updateLog || []).find(x => x.roleName === name);
      const logBadge = latestLog
        ? `<button type="button" class="fg-wd-log-pill" data-wd-act="open-role-ledger" data-wd-role="${esc(name)}" data-wd-val="${esc(latestLog.id)}">${esc(latestLog.category === 'new_role'
          ? `🆕 ${latestLog.floor != null ? '第' + latestLog.floor + '楼' : ''}新入库`
          : `📝 ${latestLog.floor != null ? '第' + latestLog.floor + '楼' : ''}改过：${(latestLog.diffs || []).map(d => d.field).slice(0, 2).join('/') || '档案'}`)}</button>`
        : '';
      const trigHtml = here || hitWord
        ? `<div class="fg-wd-trig-line is-ok"><span>🟢 本楼已触发${hitWord ? `（正文命中「${esc(hitWord)}」）` : ''}｜触发词：${esc(triggers.join('、'))}</span>${button('add-alias', '+ 加别称', name)}</div>`
        : `<div class="fg-wd-trig-line is-warn"><span>🟡 本楼未提及该名字（正文须出现「${esc(baseName)}」或别称才会触发）</span>${given2 ? button('quick-alias', `+ 一键把「${given2}」加为触发别称`, name, given2) : ''}${button('add-alias', '+ 加别称', name)}</div>`;
      plans.set(name, plan);
      const palOpen = paletteDrawerOpen.has(name);
      const activeHangerObj = choice.hangerKey !== 'base' ? role.hangers?.[choice.hangerKey] : null;
      const diySubCode = choice.hangerKey !== 'base' ? WardrobeThemes.normalizeSubType(role.diySubTypes?.[choice.hangerKey]) : '';
      const shownSubCode = diySubCode || activeHangerObj?.subType || '';
      const palSubText = choice.hangerKey === 'base'
        ? '改造版型·切换走光/皮肤后可选'
        : (shownSubCode ? `${diySubCode ? '' : 'AI:'}${WardrobeThemes.getSubTypeLabel(choice.hangerKey, shownSubCode, choice.genderBit)}` : '🎲自动版型');
      const diyColLbl = formatPaletteLabel(role.diyPrimaryColor, role.diySecondaryColor);
      const globalColLbl = formatPaletteLabel(crewStore?.globalPrimaryColor, crewStore?.globalSecondaryColor);
      const aiColLbl = [activeHangerObj?.primaryColor, activeHangerObj?.secondaryColor].filter(Boolean).join('+');
      const palColText = diyColLbl ? `自选:${diyColLbl}` : (aiColLbl ? `AI:${aiColLbl}` : (globalColLbl ? `全局:${globalColLbl}` : '🤖AI自动配色'));
      const palSummaryLine = `<div class="fg-wd-palette-strip">
        <span class="fg-wd-pal-summary">🎨 <b>${esc(palSubText)}</b> · ${esc(palColText)}</span>
        ${button('toggle-palette-drawer', palOpen ? '收起配色 ▴' : '改色/换款 ▸', name, '', palOpen)}
      </div>${palOpen ? renderPaletteDrawerHtml({ roleName: name, role, choice, genderBit: choice.genderBit }) : ''}`;
      const dnaApi = WardrobeDnaBridge.getDnaApi();
      const dnaForms = dnaApi?.listForms ? (dnaApi.listForms(baseName) || []) : [];
      const formsHtml = dnaForms.length >= 2 ? `<div class="fg-wd-forms-row">
        <span class="fg-wd-forms-lbl">🧬 形态 (${dnaForms.length})</span>
        <div class="fg-wd-forms-chips">${dnaForms.map(f => {
          const fn = f.formName || '', fl = fn || '原形';
          if (f.isSealed) return `<span class="fg-wd-form-chip is-sealed" title="已永久封印，不会发送">${esc(fl)} · 🔒封印</span>`;
          if (f.isCurrent) return `<button type="button" class="fg-wd-form-chip is-current" aria-pressed="true" disabled>${esc(fl)} [当前]</button>`;
          const queued = WardrobeDnaBridge.isFormQueued(baseName, fn);
          return `<span class="fg-wd-form-pair">${button('switch-dna-form', fl, baseName, fn)}${button('toggle-co-send-form', queued ? '📌已同发' : '📌同发', baseName, fn, queued)}</span>`;
        }).join('')}</div>
      </div>` : '';
      const propHtml = propEditName === name
        ? `<div class="fg-wd-prop-row is-editing"><input id="fg_wd_prop_input" type="text" maxlength="120" value="${esc(role.lastPropPrompt || '')}" placeholder="输入英文临时道具（如 holding silver umbrella）" aria-label="临时道具">${action('save-prop', '保存')}${action('cancel-prop', '取消')}</div>`
        : role.lastPropPrompt
          ? `<div class="fg-wd-prop-row"><span>🎒 <b>临时道具</b>：${esc(role.lastPropPrompt)}</span><span class="fg-wd-actions">${action('edit-prop', '✏️ 改')}${action('clear-prop', '× 清空')}</span></div>`
          : '';
      const faceStatusHtml = canon && cid
        ? `<span class="fg-wd-face-info"><span class="fg-wd-src-badge is-canon">🌟原角色</span> ${esc(recLabelByCid(cid))} · ${esc(hot(idx))}</span>`
        : (!pausedOrigAuto && cid)
          ? `<span class="fg-wd-face-info"><span class="fg-wd-src-badge${role.skinSource === 'manual' ? ' is-manual' : ''}">${role.skinSource === 'manual' ? '✋手选' : '🤖自动配脸'}</span> ${esc(recLabelByCid(cid))} · ${esc(hot(idx))}</span>`
          : `<span class="fg-wd-face-info">🧬 当前：纯原创外貌（按角色设定与 DNA 画，不用现成动漫角色词）</span>`;
      const faceSubNote = canon && cid
        ? '<div class="fg-wd-muted">当前：动漫/游戏原角色本人 · 完整还原原作外貌与标志特征</div>'
        : (!pausedOrigAuto && cid)
          ? '<div class="fg-wd-muted">仅借脸型画风，发型与衣服仍按本卡角色画</div>'
          : '';
      return `<article class="fg-wd-role-card" data-wd-card="${esc(name)}">
        <div class="fg-wd-card-hd">
          <div class="fg-wd-card-who">
            <div class="fg-wd-avatar-mini">${avHtml}</div>
            <div class="fg-wd-card-who-text">
              <div class="fg-wd-role-title"><strong>${esc(name)}${status ? ' · ' + status : ''}</strong>${here ? '<span class="fg-wd-here-dot">在场</span>' : ''}${inLastGen ? '<span class="fg-wd-here-dot">上轮生图</span>' : ''}${logBadge}</div>
              <div class="fg-wd-traits">${esc(CastingMatch.label(hints) || '暂无外貌描述')}${missing.length ? ' · 待补' + missing.join('、') : ''} ${action('traits', '✏️改特征')}</div>
            </div>
          </div>
          <div class="fg-wd-card-hd-acts">${action('rename-role', '✏️ 改名')}<button type="button" class="fg-wd-del" data-wd-act="remove" data-wd-role="${esc(name)}">移出本聊天</button></div>
        </div>
        ${trigHtml}
        ${formsHtml}
        ${editName === name ? traitForm(name) : ''}
        <div class="fg-wd-card-grid">
          <div class="fg-wd-subbox">
            <div class="fg-wd-subbox-hd"><span>🎭 她长什么样（长相）</span></div>
            <div class="fg-wd-seg fg-wd-id-seg">${plainIdentities.map(([k, l]) => action('identity-plain', l, k, plainIdState === k)).join('')}</div>
            <div class="fg-wd-face-row">
              ${faceStatusHtml}
              <span class="fg-wd-actions">${action('open-picker', '🔍 自己挑脸')}${!canon ? action('match', '🎲 随机换一张') : ''}${plainIdState !== 'native' ? action('identity-plain', '× 退回原创', 'native') : ''}</span>
            </div>
            ${faceSubNote}
            ${reason ? `<div class="fg-wd-muted" role="status">${esc(reason)}</div>` : ''}
            ${role.previousFace ? `<div class="fg-wd-muted">档案更新已自动换脸 ${action('undo-face', '撤销')}</div>` : ''}
            ${!canon && cid && !pausedOrigAuto ? `<button type="button" class="fg-wd-collapse-btn" data-wd-act="toggle-face-tune" data-wd-role="${esc(name)}" aria-expanded="${tuneOpen}">⚙️ 微调五官保留 & 借脸相似度 ${tuneOpen ? '▴' : '▾'}</button>` : ''}
            ${tuneOpen && !canon && cid && !pausedOrigAuto ? `${renderKeepOcSwitches(name, role)}
              <div class="fg-wd-weight-row"><span class="fg-wd-muted">借脸相似度：</span><div class="fg-wd-seg fg-wd-seg-4">${weights.map(([w, l]) => button('weight', l, name, String(w), Math.abs((plan.weight || 1.0) - w) < 0.01)).join('')}</div></div>` : ''}
            <button type="button" class="fg-wd-collapse-btn" data-wd-act="toggle-send-preview" data-wd-role="${esc(name)}" aria-expanded="${spOpen}">📤 查看发给 AI 预览（替换前/后 · 含翻译） ${spOpen ? '▴' : '▾'}</button>
            ${spOpen ? preview(plan, name, name, false, { role, choice: { ...choice, isCanon: canon }, actorLabel: cid ? recLabelByCid(cid).replace(/（.*）$/, '') : '', hints, skin }) : ''}
          </div>
          <div class="fg-wd-subbox">
            <div class="fg-wd-subbox-hd">
              <span>👗 她穿什么：${esc(curLbl)}${role.outfitOverride && role.outfitOverride !== 'follow' ? '' : '（跟随全局）'}</span>
              <span class="fg-wd-actions">${!role.lastPropPrompt && propEditName !== name ? action('edit-prop', '🎒 +道具') : ''}${role.hangers?.[choice.hangerKey] ? action('lock', activeLocked ? '🔒 已固定' : '🔓 随剧情', choice.hangerKey, activeLocked) : ''}</span>
            </div>
            ${renderTwoRowHangerSelector(name, role, choice.hangerKey, role.outfitOverride || 'follow')}
            ${palSummaryLine}
            ${propHtml}
            <button type="button" class="fg-wd-collapse-btn" data-wd-act="slots" data-wd-role="${esc(name)}" aria-expanded="${crewExpanded.has(name)}">🗄️ 已收集衣架盒 (${storedCount} 套) ${crewExpanded.has(name) ? '▴' : '▾'}</button>
            ${crewExpanded.has(name) ? showSlots(name, role) : ''}
          </div>
        </div>
      </article>`;
    }

    function renderSceneCard() {
      const dnaApi = WardrobeDnaBridge.getDnaApi();
      const dnaScene = dnaApi?.getScene ? dnaApi.getScene() : null;
      const plan = wardrobe.resolveLiveSceneSummary(crewStore);
      const dnaLocked = Boolean(dnaScene?.isLocked);
      const locked = Boolean(crewStore.sceneState?.isLocked || dnaLocked);
      const prompt = plan?.scenePrompt || (dnaLocked ? dnaScene?.env : '') || '';
      const hasAny = Boolean(prompt || crewStore.latestScenePrompt || dnaScene?.env);
      const ttl = plan?.sceneTtl || 6, age = Number.isFinite(plan?.age) ? plan.age : 0;
      const remain = Math.max(0, ttl - age);
      const fl = plan?.confirmedFloorId;
      const badge = crewStore.sceneState?.isLocked ? '🔒 已锁定'
        : dnaLocked ? '🔒 DNA 锁定'
        : prompt ? `${fl != null && fl >= 0 ? `第 ${fl} 楼 · ` : ''}剩余 ${remain} 轮淡出`
        : '随正文自然发挥';
      const hist = wardrobe.listSceneHistory(crewStore);
      return `<div class="fg-wd-scene-card" id="fg_wd_scene_card">
        <div class="fg-wd-scene-hd">
          <span>🏞️ <b>本场背景</b> <span class="fg-wd-chip-soft">${esc(badge)}</span></span>
          <div class="fg-wd-actions">
            ${button('edit-scene', '✏️ 编辑')}
            ${button('toggle-scene-lock', locked ? '🔓 解锁' : '🔒 锁定', '', locked ? '0' : '1', locked)}
            ${hasAny ? button('clear-scene', '🧹 清空') : ''}
            ${hist.length ? button('toggle-scene-history', `🕒 历史 (${hist.length}) ${sceneHistoryOpen ? '▴' : '▾'}`, '', '', sceneHistoryOpen) : ''}
          </div>
        </div>
        ${sceneEditing
          ? `<div class="fg-wd-scene-edit"><input id="fg_wd_scene_input" type="text" maxlength="160" value="${esc(prompt || crewStore.latestScenePrompt || dnaScene?.env || '')}" placeholder="输入英文背景词（最多 20 词，如 sunset rooftop, city skyline）" aria-label="本场背景词">${button('save-scene', '保存')}${button('cancel-scene', '取消')}</div>`
          : `<div class="fg-wd-scene-val">${esc(prompt || '当前未固定背景，生图将完全按本楼正文环境描写发挥。')}</div>`}
        ${sceneHistoryOpen && hist.length ? `<div class="fg-wd-scene-hist">${hist.map(h =>
          `<div class="fg-wd-scene-hist-row"><span><b>第 ${esc(h.floorId)} 楼</b> · ${esc(h.scene)}</span>${button('restore-scene', '恢复此背景', '', h.scene)}</div>`
        ).join('')}</div>` : ''}
      </div>`;
    }

    function renderLedgerPanel() {
      const log = crewStore?.updateLog || [];
      const unread = log.filter(x => (x.ts || 0) > (crewStore?.ledgerReadTs || 0)).length;
      const cnt = k => log.filter(x => x.category === k).length;
      const cntSp = cnt('scene') + cnt('prop') + cnt('equip');
      const headSummary = log.length
        ? `最近变动：${cnt('new_role') ? `新增角色 ${cnt('new_role')} · ` : ''}${cnt('outfit') ? `修改衣服 ${cnt('outfit')} · ` : ''}${cntSp ? `背景/道具/武器 ${cntSp} · ` : ''}${cnt('dna') ? `档案修改 ${cnt('dna')}` : ''}`.replace(/ · $/, '')
        : '暂无变动记录（后台建档、换衣、背景道具、武器装备与 DNA 更新都会静默记在这里）';
      const tabs = [['all', `全部 (${log.length})`], ['new_role', `👤 新增角色 (${cnt('new_role')})`], ['dna', `🧬 档案库修改 (${cnt('dna')})`], ['outfit', `👗 衣服修改 (${cnt('outfit')})`], ...(cntSp ? [['scene_prop', `🏞️ 背景/道具/武器 (${cntSp})`]] : [])];
      const rows = ledgerOpen ? log.filter(x => ledgerFilter === 'all' || (ledgerFilter === 'scene_prop' ? (x.category === 'scene' || x.category === 'prop' || x.category === 'equip') : x.category === ledgerFilter)).map(item => {
        const icon = item.category === 'new_role' ? '👤' : item.category === 'outfit' ? '👗' : item.category === 'scene' ? '🏞️' : item.category === 'prop' ? '🎒' : item.category === 'equip' ? '⚔️' : '🧬';
        const fl = item.floor != null ? `第 ${item.floor} 楼 · ` : '';
        const diffOn = ledgerDiffOpen.has(item.id);
        const diffsHtml = diffOn && item.diffs?.length
          ? `<div class="fg-wd-ledger-diffs">${item.diffs.map(d => `<div><b>${esc(d.field)}</b><span class="fg-wd-diff-old">${esc(d.before || '（空）')}</span><span>→</span><span class="fg-wd-diff-new">${esc(d.after || '（空）')}</span></div>`).join('')}</div>`
          : '';
        return `<div class="fg-wd-ledger-item">
          <div class="fg-wd-ledger-row"><span>${icon} ${esc(fl + item.summary)}</span>
            <span class="fg-wd-actions">${item.diffs?.length ? button('toggle-ledger-diff', diffOn ? '收起对比' : '查看前后对比', '', item.id) : ''}${item.undo && !item.undone ? button('undo-ledger', '↩ 撤回此次修改', '', item.id) : item.undone ? '<span class="fg-wd-muted">已撤回</span>' : ''}</span>
          </div>${diffsHtml}</div>`;
      }).join('') : '';
      return `<div class="fg-wd-ledger-bar">
        <div class="fg-wd-ledger-hd">
          <span>📋 <b>档案与衣柜变动记录</b>${unread > 0 ? `<span class="fg-wd-unread-dot">未读 ${unread}</span>` : ''} <span class="fg-wd-muted">${esc(headSummary)}</span></span>
          ${button('toggle-ledger', ledgerOpen ? '收起明细 ▴' : '展开查看明细 ▾', '', '', ledgerOpen)}
        </div>
        ${ledgerOpen ? `<div class="fg-wd-ledger-body">
          <div class="fg-wd-seg">${tabs.map(([k, l]) => button('ledger-filter', l, '', k, ledgerFilter === k)).join('')}</div>
          ${rows || '<div class="fg-wd-muted">该分类下暂无变动记录。</div>'}
        </div>` : ''}
      </div>`;
    }

    function settings() {
      const toggle = (k, t) => `<label><input type="checkbox" data-wd-cfg="${k}" ${cfg[k] ? 'checked' : ''}> ${t}</label>`;
      const dnaApi = WardrobeDnaBridge.getDnaApi();
      const unimp = dnaApi ? Object.entries(crewStore?.roles || {}).filter(([n, r]) => r?.lookParts && !WardrobeDnaBridge.getDnaRole(n, dnaApi)).length : 0;
      const pws = DirectorBridge.getWardrobeSettings();
      const curSel = crewStore.globalHangerMode || ({ 内衣走光: 'lingerie_peek', 色气暴改: 'erotic', 直球走光: 'direct_peek', 泳装: 'theme:swimsuit' }[pws.wardrobeMode] || '');
      const curKey = WardrobeThemes.normalizeHangerKey(curSel || 'base') || 'base';
      const curGender = crewStore.globalWardrobeGender || pws.wardrobeGender || '仅女角';
      const curLbl = curSel === 'direct_peek' ? '💋 真空直球' : curSel === 'erotic' ? '🔥 真空擦边' : WardrobeThemes.getHangerLabel(curKey);
      const isRet = n => wardrobe.isRetiredPureBaseKey(n, crewStore?.roles, crewStore?.activeDnaForms, library?.records);
      const totalOv = Object.entries(crewStore?.roles || {}).filter(([n, r]) => !isRet(n) && r && r.outfitOverride && r.outfitOverride !== 'follow').length;
      const borrowedOrCanonCount = Object.values(crewStore?.roles || {}).filter(r => r && (r.castingPrimaryCid || r.boundCanonCid || r.canonTag || r.castStatus === 'canon' || r.castStatus === 'bound')).length;
      const legacyCount = wardrobe.countLegacyUnupgradedHangers(crewStore);
      const gPalLbl = formatPaletteLabel(crewStore?.globalPrimaryColor, crewStore?.globalSecondaryColor) || 'AI自动';
      return `${legacyCount > 0 ? `<div class="fg-wd-legacy-banner" role="status">
        <span>✨ 发现 <b>${legacyCount}</b> 件旧版走光/皮肤衣架，是否一键按新版「A/B/C层次版型 + 防撞色配色」重做？（不影响日常原装、已绑脸与已🔒固定衣架）</span>
        <div class="fg-wd-actions">
          <button type="button" class="fg-wd-primary-btn" data-wd-act="confirm-legacy-upgrade" data-wd-val="1">✅ 确认一键重做</button>
          <button type="button" data-wd-act="confirm-legacy-upgrade" data-wd-val="0">暂不重做</button>
        </div>
      </div>` : ''}
      ${renderSceneCard()}
      <div class="fg-wd-topbar">
        <input type="search" id="fg_wd_search" value="${esc(query)}" placeholder="🔍 搜索在场或历史角色名…" aria-label="搜索当前和历史角色">
        <div class="fg-wd-actions">
          ${button('add', '➕ 加角色')}
          <button type="button" id="fg_wd_refresh" data-wd-act="refresh">🔄 刷新</button>
          ${button('toggle-rules', `⚙️ 配脸规则 ${rulesOpen ? '▴' : '▾'}`, '', '', rulesOpen)}
        </div>
      </div>
      ${rulesOpen ? `<div class="fg-wd-rules-box">
        <div class="fg-wd-actions">
          ${select('fg_wd_story', '故事类型', [['fanwork', '🎭 同人/混穿卡（按名自动认动漫角色）'], ['original', '🧬 纯原创卡（防重名 + 停自动塞动漫脸）']], crewStore.storyMode, '')}
          ${select('fg_wd_strict', '匹配严格度', [['strict', '只看完全符合'], ['near', '含近似手动确认']], cfg.wardrobeStrictHairEye ? 'strict' : 'near', '')}
          ${select('fg_wd_range', '热度范围', [['balanced', '优先常见'], ['popular', '优先热门'], ['all', '全部热度']], cfg.wardrobeRange, '')}
          ${unimp > 0 ? button('import-local-dna', `📥 补导入本地角色到 DNA (${unimp}人)`) : ''}
        </div>
        <div class="fg-wd-toggles">
          ${toggle('wardrobeAutoAudition', '新角色自动配脸')}
          ${toggle('wardrobeLockBaseWhenNoDna', '新角色自动存下日常原装')}
          ${toggle('wardrobeProtectCanonOutfit', '保护原作本人不被走光改造')}
          ${toggle('wardrobeFormKeywords', '🧬 关键词自动激发多形态（默认开）')}
          ${toggle('wardrobeIncludeAlternates', '🧬 常驻附带备选形态 Top 3（默认关）')}
          ${toggle('wardrobeCompact', '精简说明')}
        </div>
      </div>` : ''}
      <div class="fg-wd-global-strip">
        <span>🌍 全员默认：<b>${esc(curLbl)}</b>${curKey !== 'base' ? ` · ${esc(curGender)}` : ''}</span>
        <div class="fg-wd-actions">
          ${button('toggle-global-bar', `换全局穿衣 ${globalBarOpen ? '▴' : '▾'}`, '', '', globalBarOpen)}
          ${button('toggle-global-palette', `🎨 全局配色：${gPalLbl} ${globalPaletteOpen ? '▴' : '▾'}`, '', '', globalPaletteOpen)}
          ${totalOv > 0 ? `<button type="button" class="fg-wd-primary-btn" data-wd-act="reset-all-follow">🔗 全员恢复跟随全局 (${totalOv}人)</button>` : '<button type="button" class="fg-wd-muted-btn" disabled>🔗 全员已跟随全局</button>'}
          ${(borrowedOrCanonCount > 0 || crewStore.storyMode === 'original') ? `<button type="button" class="fg-wd-warn-btn" data-wd-act="reset-all-original">🧹 一键全员回原创长相${borrowedOrCanonCount > 0 ? ` (${borrowedOrCanonCount}人)` : ''}</button>` : ''}
        </div>
      </div>
      ${globalPaletteOpen ? renderPaletteDrawerHtml() : ''}
      ${globalBarOpen ? `<div class="fg-wd-global-hanger-card"><div class="fg-dir-top"><b>🌍 全员默认穿衣与适用性别</b>
        <div class="fg-wd-seg">${[['仅女角', '只改女角'], ['仅男角', '只改男角'], ['男女全员', '男女都改']].map(([g, l]) => button('global-gender', l, '', g, curGender === g)).join('')}</div></div>
        ${renderTwoRowHangerSelector('', null, curKey, curSel)}</div>` : ''}
      ${crewStore.storyMode === 'original' ? '<div class="fg-wd-story-banner">🧬 当前为纯原创卡（仅本聊天）：已关闭同名动漫自动认亲与后台自动配脸；只有你自己手选的「借动漫脸」和衣柜照常生效。</div>' : ''}`;
    }
    const crewSummaryText = (p = scene?.presentNames || []) => {
      const miss = p.filter(n => !isCanon(n, roleOf(n)) && !CastingMatch.canMatch(hintsOf(n))).length;
      const bor = p.filter(n => { const r = roleOf(n); return r.castingPrimaryCid && !isCanon(n, r) && (r.skinSource === 'manual' || !scene.uncertain.has(n) && !['retry', 'conflict', 'no_match'].includes(r.castReason)); }).length;
      return `当前出场 ${p.length} 人 · 待补特征 ${miss} 人 · 已借脸 ${bor} 人`;
    };
    function findRoleCardEl(name) {
      if (!crewDlg) return null;
      try { const h = crewDlg.querySelector(`[data-wd-card="${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(name) : String(name).replace(/["\\]/g, '\\$&')}"]`); if (h) return h; } catch {}
      return [...crewDlg.querySelectorAll('[data-wd-card]')].find(el => el.dataset?.wdCard === name) || null;
    }
    function patchSingleRoleCardDom(name, skins) {
      if (!crewDlg || !isOpen(crewDlg) || crewStore?.chatKey !== chatKey() || !scene) return false;
      const el = findRoleCardEl(name);
      if (!el || !('outerHTML' in el)) return false;
      el.outerHTML = roleCard(name, skins instanceof Map ? skins : new Map());
      const sumEl = crewDlg.querySelector('#fg_wd_crew_summary');
      if (sumEl) sumEl.textContent = crewSummaryText();
      return true;
    }
    async function refreshSingleRoleCard(name, preloaded) {
      if (!crewDlg || !isOpen(crewDlg) || crewStore?.chatKey !== chatKey() || !scene) return false;
      const el = findRoleCardEl(name);
      if (!el || !('outerHTML' in el)) { await renderCrew(); return true; }
      const idx = idToIdx.get(faceId(name, roleOf(name))), skins = preloaded instanceof Map ? new Map(preloaded) : new Map();
      if (idx !== undefined && !skins.has(idx)) for (const [k, v] of await wardrobe.readSkins([idx])) skins.set(k, v);
      return patchSingleRoleCardDom(name, skins);
    }
    function runOptimisticBind(name, key, optMutate, persistTask, skinMap) {
      if (crewStore?.chatKey === key) { optMutate(crewStore.roles[name] ||= wardrobe.createRole()); patchSingleRoleCardDom(name, skinMap); }
      Promise.resolve().then(async () => {
        try {
          const res = await persistTask();
          if (!res?.ok) throw new Error('资料已更新，请重新挑选');
          if (res.store.chatKey !== chatKey()) return;
          crewStore = res.store;
          if (isOpen(crewDlg)) await (res.evicted?.length ? renderCrew() : refreshSingleRoleCard(name));
          syncStatusEntry();
          try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
        } catch (err) { error(err); if (isOpen(crewDlg)) refreshCrew().catch(() => {}); }
      });
    }
    function buildCrewListPartitions() {
      const lastGenSet = new Set(crewStore?.lastGenNames || []);
      const sortByRecent = list => list.slice().sort((a, b) => {
        const ra = crewStore.roles[a] || {}, rb = crewStore.roles[b] || {};
        const da = library.records[a] || {}, db = library.records[b] || {};
        return (Number(lastGenSet.has(b)) - Number(lastGenSet.has(a))) ||
          ((rb.lastGenAt || 0) - (ra.lastGenAt || 0)) ||
          (Math.max(rb.lastSeenFloor || 0, Number(db._floor) || 0) - Math.max(ra.lastSeenFloor || 0, Number(da._floor) || 0)) ||
          ((Number(db._updated) || 0) - (Number(da._updated) || 0));
      });
      const present = sortByRecent(scene.presentNames), current = new Set(present), local = new Set(library.localNames);
      const history = [['全局角色', sortByRecent(library.globalNames)], ['本卡档案', sortByRecent(library.localNames)], ['仅本聊天', sortByRecent(Object.keys(crewStore.roles).filter(n => !library.records[n] && !wardrobe.isRetiredPureBaseKey(n, crewStore.roles, crewStore.activeDnaForms, library.records)).sort((a, b) => a.localeCompare(b, 'zh')))]];
      const matches = n => !query || [n, recLabelByCid(wardrobe.actorCid(roleOf(n))), library.records[n]?.['别称']].join(' ').toLowerCase().includes(query.trim().toLowerCase());
      const visible = present.filter(matches), archive = [...new Set(history.flatMap(r => r[1]))].filter(n => !current.has(n));
      const expanded = historyOpen || !!query, names = visible.concat(expanded ? archive.filter(matches) : []);
      return { present, current, local, history, matches, visible, archive, expanded, names };
    }
    function renderCrewListHtml(parts, skins) {
      const { current, local, history, matches, visible, archive, expanded } = parts;
      const cards = l => l.map(n => roleCard(n, skins)).join('');
      const sections = expanded ? history.map(([lbl, l], idx) => {
        const rows = l.filter(n => !current.has(n) && matches(n));
        return rows.length ? `<h4>${lbl}</h4>` + rows.map(n => !idx && local.has(n) ? `<div>${esc(n)} · 全局来源，本卡有同名档案，请在本卡修改。</div>` : roleCard(n, skins)).join('') : '';
      }).join('') : '';
      return `<h3>📍 当前出场角色</h3>${cards(visible) || '<div class="fg-wd-muted">没有符合的出场角色。可提前加角色，或搜索历史档案。</div>'}
        ${button('history', `🗂️ 未出场与历史档案 ${archive.length} 人 · ${expanded ? '收起' : '搜索或展开'}`)}${sections}`;
    }
    async function renderCrewListOnly() {
      const listEl = crewDlg?.querySelector('#fg_wd_crew_list');
      if (!isOpen(crewDlg) || !crewStore || crewStore.chatKey !== chatKey()) return;
      if (!listEl || !scene?.presentNames || !library) return renderCrew();
      const request = ++viewRequest, key = chatKey();
      const parts = buildCrewListPartitions();
      const skins = await wardrobe.readSkins(parts.names.map(n => idToIdx.get(faceId(n, roleOf(n)))));
      if (request !== viewRequest || key !== chatKey() || isDestroyed) return;
      for (const id of plans.keys()) if (!id.startsWith('pick:')) plans.delete(id);
      listEl.innerHTML = renderCrewListHtml(parts, skins);
    }
    async function renderCrew() {
      if (!crewDlg || !crewStore || crewStore.chatKey !== chatKey()) return;
      clearTimeout(crewSearchTimer); crewSearchTimer = null;
      const request = ++viewRequest, key = chatKey(), scroll = crewDlg.querySelector('.fg-wd-body')?.scrollTop || 0;
      const focusSearch = topDoc.activeElement?.id === 'fg_wd_search', cursor = topDoc.activeElement?.selectionStart;
      const nextLibrary = wardrobe.readDnaLibrary() || { records: {}, globalNames: [], localNames: [] };
      const nextStore = await wardrobe.syncDnaLedger(key, nextLibrary.records);
      if (request !== viewRequest || key !== chatKey() || isDestroyed) return;
      library = nextLibrary;
      crewStore = nextStore;
      const hits = wardrobe.getCurrentHits(), floors = scene?.floors || [];
      scene = { ...wardrobe.detectPresentAndNewRoles(crewStore, crewText, floors, hits, library.records), hits, floors };
      scene.occupied = new Set(hits.map(h => CastingMatch.person(h.cid)));
      const parts = buildCrewListPartitions();
      const skins = await wardrobe.readSkins(parts.names.map(n => idToIdx.get(faceId(n, roleOf(n)))));
      if (request !== viewRequest || key !== chatKey() || isDestroyed) return;
      plans.clear();
      const listHtml = renderCrewListHtml(parts, skins);
      const muted = [...Object.keys(crewStore.blockedMatches), ...Object.keys(crewStore.mutedGreenlightNames).filter(n => crewStore.mutedGreenlightNames[n])];
      const prog = CastingMatch.progress, dnaApi = WardrobeDnaBridge.getDnaApi(), dnaOn = Boolean(dnaApi);
      const dnaStatusLbl = !dnaOn ? 'DNA 档案 ' : (dnaApi.apiVersion >= 2 ? 'DNA v4.3.1 多形态直连 · DNA 档案 ' : 'DNA 旧版接口（建议升 v4.3.1+）· DNA 档案 ');
      crewDlg.innerHTML = `<div class="fg-dir-dialog fg-wd-dialog-box${cfg.wardrobeCompact ? ' fg-wd-compact' : ''}"><div class="fg-dir-top fg-wd-hd"><div><h2>👗 角色长相与衣柜</h2>
        <b id="fg_wd_crew_summary">${crewSummaryText(parts.present)}</b></div>${button('close', '关闭')}</div>
        <div class="fg-dir-scroll fg-wd-body"><div class="fg-wd-muted" id="fg_wd_refresh_status" role="status">${esc([crewMessage, shortChatLabel(key), dnaStatusLbl + Object.keys(library.records).length + ' 人', prog.pending ? '正在整理本地资料 ' + (prog.total - prog.pending) + '/' + prog.total : ''].filter(Boolean).join(' · '))}</div>
        ${cfg.wardrobeAutoAuditionPending ? '<div>原来开着自动配脸，是否继续？' + button('resume', '继续开启') + button('pause', '保持关闭') + '</div>' : ''}${renderLedgerPanel()}${settings()}${addRoleOpen ? traitForm() : ''}
        <div id="fg_wd_crew_list">${listHtml}</div>
        ${button('muted', `🔇 已拦下的重名角色 ${muted.length} 人 · 查看或恢复`)}${mutedOpen ? muted.map(item => {
          const [n, w, c] = crewStore.blockedMatches[item] ? JSON.parse(item) : [item];
          return button('restore', [n, w, recLabelByCid(c), '恢复'].filter(Boolean).join(' · '), n, item);
        }).join('') : ''}</div></div>`;
      const body = crewDlg.querySelector('.fg-wd-body');
      if (body) body.scrollTop = query ? 0 : scroll;
      if (focusSearch) {
        const inp = crewDlg.querySelector('#fg_wd_search');
        inp?.focus?.({ preventScroll: true }); inp?.setSelectionRange?.(cursor, cursor);
      }
    }
    async function changeStore(name, mutate, { singleCard = false } = {}) {
      const key = crewStore.chatKey, request = crewRequest, fresh = await wardrobe.loadChatStore(key);
      if (key !== chatKey() || request !== crewRequest) return;
      if (name && (fresh.roles[name]?.rev || 0) !== roleOf(name).rev) throw new Error('人物记录已更新，请重新读取');
      const role = name && (fresh.roles[name] ||= wardrobe.createRole());
      if (mutate(role, fresh) === false) return;
      const next = await wardrobe.saveChatStore(fresh);
      if (key !== chatKey() || request !== crewRequest) return;
      crewStore = next;
      syncStatusEntry();
      try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
      await (singleCard && name ? refreshSingleRoleCard(name) : renderCrew());
    }
    function onCrewChange(ev) {
      const { id, dataset, value, checked } = ev.target;
      if (crewStore.chatKey !== chatKey()) return;
      if (id === 'fg_wd_story') return changeStore('', (_, s) => { s.storyMode = value; }).then(() => syncStatusEntry()).catch(error);
      if (id === 'fg_wd_strict') wardrobe.updateConfig({ wardrobeStrictHairEye: value === 'strict' });
      else if (id === 'fg_wd_range') wardrobe.updateConfig({ wardrobeRange: value });
      else if (dataset.wdCfg) wardrobe.updateConfig({ [dataset.wdCfg]: checked });
      else return;
      try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
      renderCrew().catch(error);
    }
    function submitAddRole() {
      const name = editName || valueOf('add_name').trim();
      if (!wardrobe.validName(name)) return error('请输入有效的角色姓名');
      if (!editName && (crewStore.roles[name] || library.records[name])) { query = name; addRoleOpen = false; return renderCrew(); }
      const patch = { genderHint: Number(valueOf('gender')) || 0, hairHint: Number(valueOf('hair')) || 0, eyeHint: Number(valueOf('eyes')) || 0,
        ignoreGender: valueOf('gender') === 'ignore', ignoreHair: valueOf('hair') === 'ignore',
        ignoreEyes: valueOf('eyes') === 'ignore', hairLengthHint: valueOf('length'), hairStyleHint: valueOf('style') === 'ignore' ? 'ignore' : Number(valueOf('style')) };
      if (!editName) { historyOpen = true; query = name; }
      editName = ''; addRoleOpen = false;
      return changeStore(name, r => { Object.assign(r, patch); r.rerollNonce++; }).catch(error);
    }
    async function matchOne(name) {
      const hints = hintsOf(name), role = roleOf(name), key = chatKey(), request = ++pickerRequest;
      if (!CastingMatch.canMatch(hints)) { editName = name; addRoleOpen = false; return renderCrew(); }
      const cancelled = () => request !== pickerRequest || key !== chatKey();
      const pool = await wardrobe.recommendFaces({ ...hints, role, chatKey: key, seedKey: name, rerollNonce: role.rerollNonce + 1, previousCids: role.seenFaces, limit: 1, approximate: false, cancelled });
      if (cancelled()) return;
      if (!pool.exact.length) return openPickerDrawer(name, 'smart');
      const res = await wardrobe.bindRoleSkin(name, { primaryCid: pool.exact[0].cid, identityMode: role.identityMode, expectedRev: role.rev }, key);
      if (!res?.ok) throw new Error('资料已更新，请重新挑选');
      if (res.store.chatKey !== chatKey() || !isOpen(crewDlg)) return;
      crewStore = res.store; await renderCrew(); closePickerDrawer(); syncStatusEntry();
    }

    function syncGlobalToDirectorPreset(modeVal, genderVal) {
      try {
        if (typeof DirectorBridge === 'undefined') return;
        const v = DirectorBridge.capture();
        if (!v?.connected || !v.writable || v.adapter !== 'dual-core') return;
        const mapped = ({ '': '原装', original: '原装', base: '原装', lingerie_peek: '内衣走光', erotic: '色气暴改', direct_peek: '直球走光', 'theme:swimsuit': '泳装', swimsuit: '泳装' })[modeVal];
        const pMode = mapped ?? (String(modeVal || '').startsWith('theme:') ? '原装' : undefined);
        if (pMode && (pMode !== '内衣走光' || (v.gen && v.gen >= 22))) {
          DirectorBridge.applyCombo(v, { wardrobeMode: pMode, ...(genderVal ? { wardrobeGender: genderVal } : {}) }, '全局衣架联动', { fromWardrobeUi: true });
        }
      } catch {}
    }

    async function crewAction({ wdAct: act, wdRole: name, wdVal: value }) {
      if (act === 'close') return closeCrewDrawer();
      if (act === 'refresh' || crewStore.chatKey !== chatKey()) return refreshCrew();
      if (act === 'copy') return copyWords(name, value);
      if (act === 'open-picker') return openPickerDrawer(name, isCanon(name, roleOf(name)) ? 'catalog' : 'smart');
      if (act === 'reference') return openPickerDrawer(name, 'catalog', scene.card.reference, value);
      if (act === 'import-local-dna') {
        const res = await wardrobe.importLocalRolesToDna(chatKey());
        showToast(res?.ok ? `📥 已将 ${res.imported} 名本地角色补导入 DNA 档案库` : '当前未检测到可用的 Chatu8DNA 接口', !res?.ok);
        return renderCrew();
      }
      if (act === 'toggle-rules') { rulesOpen = !rulesOpen; return renderCrew(); }
      if (act === 'edit-scene') { sceneEditing = true; await renderCrew(); crewDlg?.querySelector('#fg_wd_scene_input')?.focus?.(); return; }
      if (act === 'cancel-scene') { sceneEditing = false; return renderCrew(); }
      if (act === 'save-scene') {
        const val = valueOf('scene_input').trim();
        const res = await wardrobe.updateChatScene({ prompt: val }, chatKey());
        if (res?.store) crewStore = res.store;
        sceneEditing = false;
        try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
        return renderCrew();
      }
      if (act === 'toggle-scene-lock') {
        const wantLock = value === '1';
        const dnaEnv = WardrobeDnaBridge.getDnaApi()?.getScene?.()?.env || '';
        if (wantLock && !crewStore.latestScenePrompt && !dnaEnv) return error('当前尚无背景词，请先点「✏️ 编辑」填写后再锁定');
        const res = await wardrobe.updateChatScene({ locked: wantLock }, chatKey());
        if (res?.store) crewStore = res.store;
        try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
        return renderCrew();
      }
      if (act === 'clear-scene') {
        const res = await wardrobe.updateChatScene({ clear: true }, chatKey());
        if (res?.store) crewStore = res.store;
        sceneEditing = false;
        showToast(res?.dnaLocked ? '🧹 已清空图鉴本场背景（DNA 场景已锁定，保持原样）' : '🧹 已清空本场背景（图鉴与 DNA 同步清空）');
        try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
        return renderCrew();
      }
      if (act === 'toggle-scene-history') { sceneHistoryOpen = !sceneHistoryOpen; return renderCrew(); }
      if (act === 'restore-scene' && value) {
        const res = await wardrobe.updateChatScene({ prompt: value }, chatKey());
        if (res?.store) crewStore = res.store;
        sceneHistoryOpen = false;
        showToast('🏞️ 已恢复历史背景');
        try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
        return renderCrew();
      }
      if (act === 'edit-prop' && name) {
        propEditName = name;
        await refreshSingleRoleCard(name);
        crewDlg?.querySelector('#fg_wd_prop_input')?.focus?.();
        return;
      }
      if (act === 'cancel-prop') {
        const prev = propEditName; propEditName = '';
        return prev ? refreshSingleRoleCard(prev) : renderCrew();
      }
      if (act === 'save-prop' && name) {
        const val = valueOf('prop_input').trim();
        const res = await wardrobe.updateRoleProp(name, val, chatKey());
        if (res?.store) crewStore = res.store;
        propEditName = '';
        try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
        return refreshSingleRoleCard(name);
      }
      if (act === 'clear-prop' && name) {
        const res = await wardrobe.updateRoleProp(name, 'none', chatKey());
        if (res?.store) crewStore = res.store;
        if (propEditName === name) propEditName = '';
        try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
        return refreshSingleRoleCard(name);
      }
      if (act === 'switch-dna-form' && name) {
        const res = await wardrobe.switchRoleDnaForm(name, value || '', chatKey());
        if (!res?.ok) return error(res?.reason === 'locked' ? '该角色当前形态在 DNA 中已锁定，无法切换' : '切换形态失败：请确认 DNA 档案库已开启');
        if (res.store) crewStore = res.store;
        showToast(`🧬 已切换「${name}」当前形态为：${value || '原形'}`);
        return renderCrew();
      }
      if (act === 'toggle-co-send-form' && name) {
        const on = WardrobeDnaBridge.toggleQueuedForm(name, value || '');
        showToast(on ? `📌 下轮生图将额外同发「${name}·${value || '原形'}」形态` : `已取消同发「${name}·${value || '原形'}」`);
        return renderCrew();
      }
      if (act === 'reset-all-original') {
        if (!topWin.confirm('确认将本聊天所有角色退回「🧬 原创长相（不套脸）」并同步清空 DNA 档案库里的旧同人标签？\n（已收集的衣服衣架与外貌身材档案均完整保留）')) return;
        const res = await wardrobe.resetAllRolesToOriginal(chatKey());
        if (res?.store) crewStore = res.store;
        syncStatusEntry();
        try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
        showToast(res?.count || res?.dnaCleared ? `🧹 已将 ${Math.max(res.count, res.dnaCleared)} 名角色退回原创长相` : '当前全部角色已为原创长相');
        return renderCrew();
      }
      if (act === 'toggle-global-bar') { globalBarOpen = !globalBarOpen; return renderCrew(); }
      if (act === 'toggle-global-palette') { globalPaletteOpen = !globalPaletteOpen; return renderCrew(); }
      if (act === 'toggle-palette-drawer' && name) {
        paletteDrawerOpen.has(name) ? paletteDrawerOpen.delete(name) : paletteDrawerOpen.add(name);
        return refreshSingleRoleCard(name);
      }
      if (act === 'confirm-legacy-upgrade') {
        const apply = value === '1';
        const res = await wardrobe.confirmLegacyPaletteUpgrade(chatKey(), apply);
        if (res?.store) crewStore = res.store;
        if (apply && res?.count) showToast(`✨ 已将 ${res.count} 件旧版未锁改造衣架标记为下轮按新版配色与版型重做`);
        return renderCrew();
      }
      if (act === 'redraw-all-unlocked') {
        const res = await wardrobe.redrawAllUnlockedNonBaseHangers(chatKey());
        if (res?.store) crewStore = res.store;
        showToast(res?.count ? `🔄 已将 ${res.count} 件未加锁的改造/皮肤衣架标记为下轮重做` : '当前没有需要重刷的未锁改造衣架');
        return renderCrew();
      }
      if (act === 'set-global-primary' || act === 'set-global-secondary') {
        const res = await wardrobe.setGlobalPaletteColors(
          act === 'set-global-primary' ? value : undefined,
          act === 'set-global-secondary' ? value : undefined,
          chatKey(),
        );
        if (res?.store) crewStore = res.store;
        return renderCrew();
      }
      if (act === 'set-role-primary' || act === 'set-role-secondary') {
        const res = await wardrobe.setRolePaletteOrSubType(name, {
          ...(act === 'set-role-primary' ? { primary: value } : { secondary: value }),
        }, chatKey());
        if (res?.store) crewStore = res.store;
        return refreshSingleRoleCard(name);
      }
      if (act === 'set-subtype' && name) {
        const [hk, st] = String(value || '').split('|');
        const res = await wardrobe.setRolePaletteOrSubType(name, { hangerKey: hk, subType: st || '' }, chatKey());
        if (res?.store) crewStore = res.store;
        return refreshSingleRoleCard(name);
      }
      if (act === 'apply-custom-color') {
        const inp = [...(crewDlg?.querySelectorAll('[data-wd-custom-color]') || [])].find(el => (el.dataset.wdCustomColor || '') === (name || ''));
        const clean = WardrobeThemes.sanitizeColorVal(inp?.value || '');
        if (!clean) return error('请输入 1~8 个字的颜色词（如 酒红、薄荷绿、香槟金）');
        if (!name) {
          const res = await wardrobe.setGlobalPaletteColors(value === 'primary' ? clean : undefined, value === 'secondary' ? clean : undefined, chatKey());
          if (res?.store) crewStore = res.store;
          return renderCrew();
        }
        const res = await wardrobe.setRolePaletteOrSubType(name, value === 'primary' ? { primary: clean } : { secondary: clean }, chatKey());
        if (res?.store) crewStore = res.store;
        return refreshSingleRoleCard(name);
      }
      if (act === 'toggle-ledger') {
        ledgerOpen = !ledgerOpen;
        if (ledgerOpen) crewStore = await wardrobe.markLedgerRead(chatKey());
        return renderCrew();
      }
      if (act === 'ledger-filter') { ledgerFilter = value || 'all'; return renderCrew(); }
      if (act === 'toggle-ledger-diff' && value) {
        ledgerDiffOpen.has(value) ? ledgerDiffOpen.delete(value) : ledgerDiffOpen.add(value);
        return renderCrew();
      }
      if (act === 'open-role-ledger' && value) {
        ledgerOpen = true; ledgerFilter = 'all'; ledgerDiffOpen.add(value);
        crewStore = await wardrobe.markLedgerRead(chatKey());
        return renderCrew();
      }
      if (act === 'undo-ledger' && value) {
        const res = await wardrobe.undoLedgerOutfit(value, chatKey());
        if (res?.store) crewStore = res.store;
        if (!res?.ok) error('该条记录已撤回或无法还原');
        return renderCrew();
      }
      if (act === 'quick-alias' && name && value) {
        const res = await wardrobe.addRoleAlias(name, value, chatKey());
        if (res?.store) crewStore = res.store;
        return refreshSingleRoleCard(name);
      }
      if (act === 'add-alias' && name) {
        const input = topWin.prompt?.(`为「${name}」添加触发别称（多个用顿号隔开，至少 2 字）：`, roleOf(name).aliasText || '');
        if (!input || !input.trim()) return;
        const res = await wardrobe.addRoleAlias(name, input, chatKey());
        if (!res?.ok) return error('请输入有效的别称（至少 2 字且不能是泛称）');
        crewStore = res.store;
        return refreshSingleRoleCard(name);
      }
      if (act === 'rename-role' && name) {
        const input = topWin.prompt?.(`将「${name}」改名为（全部衣架与借脸会自动迁移）：`, name);
        const nextName = String(input || '').trim();
        if (!nextName || nextName === name) return;
        const res = await wardrobe.renameRole(name, nextName, chatKey());
        if (!res?.ok) return error('改名失败：请检查新名字是否有效');
        crewStore = res.store;
        syncStatusEntry();
        try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
        return renderCrew();
      }
      if (act === 'toggle-face-tune' && name) {
        faceTuningOpen.has(name) ? faceTuningOpen.delete(name) : faceTuningOpen.add(name);
        return refreshSingleRoleCard(name);
      }
      if (act === 'toggle-send-preview' && name) {
        const opening = !sendPreviewOpen.has(name);
        opening ? sendPreviewOpen.add(name) : sendPreviewOpen.delete(name);
        if (opening && typeof tagZhEnsureLoaded === 'function') {
          tagZhEnsureLoaded(false).then(() => { if (sendPreviewOpen.has(name)) refreshSingleRoleCard(name); }).catch(() => {});
        }
        return refreshSingleRoleCard(name);
      }
      if (act === 'identity-plain' && name) {
        const cur = roleOf(name);
        if (value === 'fanwork') return openPickerDrawer(name, 'catalog', wardrobe.dnaForm(name).base, 'fanwork');
        if (value === 'native') {
          WardrobeDnaBridge.clearRoleFanworkInDna(name);
          return changeStore(name, r => {
            if (r.castingPrimaryCid) r.savedBorrowCid = r.castingPrimaryCid;
            Object.assign(r, {
              identityMode: 'oc', castStatus: 'native_bo', castReason: 'manual_native',
              castingPrimaryCid: '', boundCanonCid: '', canonTag: '',
              skinSource: 'manual', castingBoundHeadHash: '',
            });
            delete r.castingBoundForm;
            delete r.skinMetaSnap;
            r.intentRev = (r.intentRev || 0) + 1;
          }, { singleCard: true });
        }
        if (value === 'borrow') {
          const restoreCid = cur.castingPrimaryCid || cur.savedBorrowCid || cur.previousFace || '';
          if (!restoreCid) return openPickerDrawer(name, 'smart', '', 'oc');
          return changeStore(name, r => {
            Object.assign(r, { identityMode: 'oc', boundCanonCid: '', castingPrimaryCid: restoreCid, castStatus: 'bound', castReason: '', skinSource: 'manual' });
          }, { singleCard: true });
        }
        return;
      }
      if (act === 'toggle-theme-drawer') {
        if (!name) { globalThemeOpen = !globalThemeOpen; return renderCrew(); }
        themeDrawerOpen.has(name) ? themeDrawerOpen.delete(name) : themeDrawerOpen.add(name);
        return refreshSingleRoleCard(name);
      }
      if (act === 'global-outfit') {
        syncGlobalToDirectorPreset(value, crewStore.globalWardrobeGender);
        return changeStore('', (_, s) => {
          s.globalHangerMode = value || '';
          wardrobe.clearGlobalRandomOverrides(s);
        });
      }
      if (act === 'global-gender') {
        syncGlobalToDirectorPreset(crewStore.globalHangerMode, value);
        return changeStore('', (_, s) => {
          s.globalWardrobeGender = value;
          wardrobe.pruneGlobalRandomOverridesByGender(s, value, library?.records);
        });
      }
      if (act === 'redraw-global') {
        const res = await wardrobe.redrawGlobalActiveHangers(chatKey(), { presentNames: scene?.presentNames || [] });
        if (res?.store) crewStore = res.store;
        showToast(res?.count ? `🔄 已标记 ${res.count} 名角色当前衣架下轮重做新款` : '当前没有需要重做的非日常衣架');
        return renderCrew();
      }
      if (act === 'reset-all-follow') {
        const res = await wardrobe.resetAllOverridesToFollow(chatKey());
        if (res?.store) crewStore = res.store;
        showToast(res?.count ? `🔗 已将 ${res.count} 名角色全部恢复跟随全局穿衣（已收集的衣架仍完整保留）` : '全员已处于跟随全局状态');
        syncStatusEntry();
        try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
        return renderCrew();
      }
      if (act === 'random-global-theme') {
        const present = scene?.presentNames || [];
        const effGender = crewStore.globalWardrobeGender || DirectorBridge.getWardrobeSettings().wardrobeGender || '仅女角';
        return changeStore('', (_, s) => {
          const res = wardrobe.applyGlobalRandomThemes(s, present.length ? present : Object.keys(s.roles || {}), effGender, library?.records);
          if (res.multi) {
            showToast('🎲 已随机抽取不重样皮肤：' + Object.entries(res.pickedMap).map(([n, k]) => `${n}→${WardrobeThemes.getHangerLabel(k)}`).join('、'));
          } else {
            syncGlobalToDirectorPreset(res.pickedKey, effGender);
            showToast('🎲 已抽中全局皮肤：' + WardrobeThemes.getHangerLabel(res.pickedKey));
          }
        });
      }
      if (act === 'random-role-theme' && name) {
        const used = (scene?.presentNames || []).filter(n => n !== name).map(n => roleOf(n).outfitOverride).filter(k => String(k || '').startsWith('theme:'));
        const picked = WardrobeThemes.pickRandomThemeKey({ usedKeys: used, currentKey: roleOf(name).outfitOverride });
        showToast(`🎲 ${name} 抽中皮肤：${WardrobeThemes.getHangerLabel(picked)}`);
        return changeStore(name, r => { r.outfitOverride = picked; delete r.overrideViaGlobalRandom; }, { singleCard: true });
      }
      if (act === 'apply-custom-theme') {
        const inp = [...(crewDlg?.querySelectorAll('[data-wd-custom-input]') || [])].find(el => (el.dataset.wdCustomInput || '') === (name || ''));
        const ck = WardrobeThemes.makeCustomThemeKey(inp?.value || '');
        if (!ck) return error('请输入 2~10 个字的自定义服装主题（如 温泉浴巾、海盗船长）');
        if (!name) {
          syncGlobalToDirectorPreset(ck, crewStore.globalWardrobeGender);
          return changeStore('', (_, s) => { s.globalHangerMode = ck; wardrobe.clearGlobalRandomOverrides(s); globalThemeOpen = false; });
        }
        return changeStore(name, r => { r.outfitOverride = ck; delete r.overrideViaGlobalRandom; themeDrawerOpen.delete(name); }, { singleCard: true });
      }
      if (act === 'native') {
        const rev = roleOf(name).rev, key = chatKey();
        runOptimisticBind(name, key, r => Object.assign(r, { castingPrimaryCid: '', boundCanonCid: '', skinSource: 'manual', castStatus: 'native_bo', castReason: 'manual_native' }),
          () => wardrobe.bindRoleSkin(name, { primaryCid: '', expectedRev: rev }, key));
        return;
      }
      if (act === 'match') return matchOne(name);
      if (act === 'save-traits') return submitAddRole();
      if (act === 'add' || act === 'traits' || act === 'cancel-traits') {
        const prev = editName;
        addRoleOpen = act === 'add'; editName = act === 'traits' ? name : '';
        if (act !== 'add' && (name || prev)) {
          if (prev && prev !== name) await refreshSingleRoleCard(prev);
          if (name) await refreshSingleRoleCard(name);
          return;
        }
      } else if (act === 'history') { historyOpen = !(historyOpen || query); query = ''; }
      else if (act === 'muted') mutedOpen = !mutedOpen;
      else if (act === 'resume' || act === 'pause') wardrobe.updateConfig({ wardrobeAutoAudition: act === 'resume' });
      else if (act === 'slots') {
        crewExpanded.has(name) ? crewExpanded.delete(name) : crewExpanded.add(name);
        await refreshSingleRoleCard(name);
        return;
      }
      else if (act === 'edit-slot' || act === 'cancel-slot') {
        const prev = editingSlot?.name;
        editingSlot = act === 'edit-slot' ? { name, slot: WardrobeThemes.normalizeHangerKey(value) || value } : null;
        if (prev && prev !== name) await refreshSingleRoleCard(prev);
        if (name) { await refreshSingleRoleCard(name); return; }
      }
      else if (act === 'restore') return changeStore('', (_, s) => {
        if (s.blockedMatches[value]) { s.restoredMatches[value] = s.blockedMatches[value]; delete s.blockedMatches[value]; }
        else delete s.mutedGreenlightNames[name];
      });
      else if (act === 'identity' && value === 'fanwork') return openPickerDrawer(name, 'catalog', wardrobe.dnaForm(name).base, 'fanwork');
      else if (act === 'identity' && value === 'cos_oc' && !wardrobe.actorCid(roleOf(name))) return openPickerDrawer(name, 'catalog', '', 'cos_oc');
      else {
        const singleActs = new Set(['weight', 'keep-oc', 'cancel-uc', 'restore-uc', 'reset-uc', 'ignore-ref', 'undo-face', 'outfit', 'lock', 'save-slot', 'clear-slot', 'redraw', 'reset-trait', 'reset-traits', 'identity']);
        return changeStore(name, (role, store) => {
          if (act === 'remove') {
            if (!topWin.confirm('移除「' + name + '」在本聊天的脸和全部收集衣架？外部档案不会删除，再次出场时仍会显示。')) return false;
            delete store.roles[name]; delete store.mutedGreenlightNames[name];
          } else if (act === 'reset-traits') {
            for (const k of ['genderHint', 'hairHint', 'eyeHint', 'hairStyleHint', 'hairLengthHint', 'traitHints', 'ignoreEyes', 'ignoreGender', 'ignoreHair', 'lockedTraits']) delete role[k];
            editName = '';
          } else if (act === 'reset-trait') {
            const m = { gender: { genderHint: 0, ignoreGender: false }, hair: { hairHint: 0, ignoreHair: false }, eyes: { eyeHint: 0, ignoreEyes: false }, length: { hairLengthHint: '' }, style: { hairStyleHint: 0 } }[value];
            if (!m) return false;
            Object.assign(role, m); delete role.lastConfirmedTraits; role.rerollNonce++;
          } else if (act === 'weight') role.faceWeight = CastingMatch.clampWeight(value, 1.0);
          else if (act === 'keep-oc') {
            const [f, fl] = String(value || '').split(':');
            if (!['keepOcEyes', 'keepOcHairStyle', 'keepOcHairColor'].includes(f)) return false;
            role[f] = fl === '1';
            role.keepOcTouched = true;
            role._v6119HairMigrated = true;
          } else if (act === 'cancel-uc' || act === 'restore-uc' || act === 'reset-uc') {
            const t = String(value || '').trim();
            if (act === 'cancel-uc' && !t) return false;
            role.cancelledUc = act === 'reset-uc' ? [] : act === 'cancel-uc' ? [...new Set([...(role.cancelledUc || []), t])] : (role.cancelledUc || []).filter(x => x !== value);
          } else if (act === 'identity') {
            const cid = wardrobe.actorCid(role);
            const hasDnaCanon = wardrobe.dnaHasFanworkIp(library.records[name]);
            delete role.previousFace;
            role.identityMode = value;
            if (value === 'auto' && hasDnaCanon) {
              role.boundCanonCid = ''; role.castingPrimaryCid = ''; role.skinSource = ''; role.castStatus = 'pending';
            } else {
              role.boundCanonCid = ''; role.castingPrimaryCid = cid;
              role.skinSource = role.castingPrimaryCid ? 'manual' : '';
              role.castStatus = role.castingPrimaryCid ? 'bound' : 'pending';
            }
            role.castReason = ''; delete store.mutedGreenlightNames[name];
          } else if (act === 'ignore-ref') role.ignoreRef = true;
          else if (act === 'undo-face') { role.castingPrimaryCid = role.previousFace; role.previousFace = ''; role.skinSource = 'manual'; }
          else if (act === 'outfit') {
            role.outfitOverride = value;
            delete role.overrideViaGlobalRandom;
            if (role.hangers?.[value]) role.hangers[value].usedAt = Date.now();
          } else {
            const hk = WardrobeThemes.normalizeHangerKey(value);
            if (!hk) return false;
            const ls = hk === 'theme:swimsuit' ? 'swimsuit' : hk;
            if (act === 'lock') {
              role.lockedSlots[hk] = !role.lockedSlots[hk];
              if (ls !== hk) role.lockedSlots[ls] = role.lockedSlots[hk];
            } else if (act === 'save-slot') {
              const words = valueOf('slot_input').trim();
              if (!words) return false;
              const p = WardrobeSnapshots.parseThreePartOutfit(words, {
                dirty: false,
                dnaHash: WardrobeThemes.isStoryLinkedHanger(hk) ? wardrobe.computeRoleStoryGarmentHash(role, library.records[name]) : undefined,
              });
              if (!p) return false;
              role.hangers[hk] = p;
              WardrobeSnapshots.syncLegacyPromptsFromHangers(role);
              editingSlot = null;
            } else if (act === 'clear-slot') {
              if (role.hangers?.[hk] && !topWin.confirm('清空这件衣架？')) return false;
              delete role.hangers[hk];
              if (['base', 'erotic', 'swimsuit'].includes(ls)) { role[ls + 'Prompt'] = ''; role[ls + 'Dirty'] = false; }
              role.lockedSlots[hk] = false;
            } else if (act === 'redraw') {
              if (!role.hangers[hk]) role.hangers[hk] = { upper: '', lower: '', details: '', dirty: true, usedAt: Date.now() };
              else role.hangers[hk].dirty = true;
              role.lockedSlots[hk] = false;
              if (ls !== hk) role.lockedSlots[ls] = false;
              WardrobeSnapshots.syncLegacyPromptsFromHangers(role);
              showToast(`🔄 已标记「${WardrobeThemes.getHangerLabel(hk)}」下轮生图重做新款`);
            } else return false;
          }
        }, { singleCard: singleActs.has(act) });
      }
      await renderCrew();
      if (addRoleOpen) crewDlg.querySelector('#fg_wd_add_name')?.focus?.();
    }
    async function copyWords(id, field) {
      const text = plans.get(id)?.[field];
      if (!text) return;
      await topWin.navigator.clipboard.writeText(text);
      showToast('已复制' + (field === 'full' ? '最终发送预览' : field === 'positive' ? '正面词' : '排除词'));
    }
    async function openPickerDrawer(roleName, tabOrOpts = 'smart', search = '', mode = '') {
      if (!wardrobe.validName(roleName)) return;
      CastingMatch.pauseHydration(1200);
      const opts = (tabOrOpts && typeof tabOrOpts === 'object') ? tabOrOpts : { tab: tabOrOpts };
      const standalone = Boolean(opts.standalone) && !isOpen(crewDlg);
      const tab = opts.tab || 'smart';
      if (standalone) {
        if (!ensureDialogs()) return;
        const key = chatKey();
        crewStore = await wardrobe.loadChatStore(key, { refresh: true });
        library = wardrobe.readDnaLibrary() || { records: {}, globalNames: [], localNames: [] };
        const payload = await getRecentChatPayload(2, 'all', cfg.skipGreeting !== false, true);
        const floors = payload.wardrobeFloors || payload.floors;
        crewText = wardrobe.recentText(payload.rawText, floors);
        const hits = wardrobe.getCurrentHits();
        scene = { ...wardrobe.detectPresentAndNewRoles(crewStore, crewText, floors, hits, library.records), hits, floors };
        scene.occupied = new Set(hits.map(h => CastingMatch.person(h.cid)));
      } else if (!crewStore || crewStore.chatKey !== chatKey() || !isOpen(crewDlg)) {
        await openCrewDrawer();
      }
      if (!crewStore || crewStore.chatKey !== chatKey()) return;
      clearTimeout(pickerState.searchTimer);
      pickerShellKey = ''; candWordsOpen.clear();
      const role = roleOf(roleName);
      pickerFocus = topDoc.activeElement;
      pickerState = { roleName, tab, query: opts.search ?? search, page: 1, mode: opts.mode ?? mode, standalone, nonce: role.rerollNonce, keep: role.keepSkinTraits,
        filterOpen: false, workQuery: '',
        catalog: [], exact: [], near: [], previous: new Set(role.seenFaces), key: chatKey(), rev: role.rev, version: indexVersion, epoch: chatSessionEpoch };
      showDlg(pickerDlg);
      OverlayStack.push('wardrobe-picker', closePickerDrawer, () => isOpen(pickerDlg));
      await loadPickerCatalog(false);
    }
    const pickButton = (act, text, cid = '', val = '', active) => `<button type="button" data-wp-act="${act}" data-wp-cid="${esc(cid)}" data-wp-value="${esc(val)}"${active === undefined ? '' : ' aria-pressed="' + active + '"'}>${esc(text)}</button>`;
    const validPicker = s => isOpen(pickerDlg) && s === pickerState && s.key === chatKey() && s.epoch === chatSessionEpoch && s.version === indexVersion;
    async function loadPickerCatalog(resultsOnly = true) {
      const state = pickerState, request = ++pickerRequest, seq = ++pickerQuerySeq, name = state.roleName;
      try { pickerAbort?.abort?.(); } catch {}
      pickerAbort = typeof AbortController === 'function' ? new AbortController() : null;
      const signal = pickerAbort?.signal;
      const cancelled = () => seq !== pickerQuerySeq || request !== pickerRequest || !validPicker(state);
      const hints = hintsOf(name), role = { ...roleOf(name), keepSkinTraits: state.keep };
      state.loading = true; state.error = '';
      renderPicker(resultsOnly);
      try {
        if (state.tab === 'smart') {
          const pool = CastingMatch.canMatch(hints) ? await wardrobe.recommendFaces({ ...hints, role, chatKey: state.key, seedKey: name,
            rerollNonce: state.nonce, previousCids: state.previous, limit: 8, cancelled, approximate: state.nearEnabled || !cfg.wardrobeStrictHairEye }) : { exact: [], near: [] };
          if (cancelled()) return;
          Object.assign(state, pool);
        } else {
          const page = await wardrobe.queryCastingCatalog({ ...state, chatKey: state.key, useStoreFilter: true, pageSize: 16, signal, cancelled });
          if (cancelled() || page.cancelled) return;
          const details = await wardrobe.readSkins(page.items.map(i => i.idx));
          if (cancelled()) return;
          state.catalog = page.items.map(i => ({ ...i, ...details.get(i.idx) }));
          state.total = page.total;
        }
      } catch (r) { if (!cancelled()) state.error = '读取失败，可重试：' + r.message; }
      if (!cancelled()) { state.loading = false; renderPicker(true); }
    }
    function candidateCard(item) {
      const state = pickerState, name = state.roleName, hints = hintsOf(name), catalog = state.tab === 'catalog';
      const curRole = roleOf(name), mode = state.mode || (curRole.identityMode === 'cos_oc' ? 'cos_oc' : 'oc');
      const role = { ...curRole, identityMode: mode, castStatus: 'bound', keepSkinTraits: state.keep, cancelledUc: item.cid === curRole.castingPrimaryCid ? curRole.cancelledUc : [] };
      const plan = wardrobe.buildFacePlan(role, hints, item);
      const pid = 'pick:' + item.cid;
      plans.set(pid, plan);
      const wordsOpen = candWordsOpen.has(item.cid);
      const btn = (a, l, cls = '') => `<button type="button"${cls ? ` class="${cls}"` : ''} data-wp-act="${a}" data-wp-cid="${esc(item.cid)}">${esc(l)}</button>`;
      const actions = catalog
        ? btn('pick-primary', '✨ 只借她的脸（保持原创）', 'fg-dir-primary') + btn('pick-canon', '🌟 她就是该动漫角色本人') + btn('toggle-cand-words', wordsOpen ? '词 ▴' : '词 ▾')
        : btn('pick-primary', '✨ 只借她的脸（保持原创）', 'fg-dir-primary') + pickButton('reject-face', '暂不推荐', item.cid) + btn('toggle-cand-words', wordsOpen ? '词 ▴' : '词 ▾');
      const diff = plan.differences.join('、'), title = recLabelByCid(item.cid);
      const subCat = workByTag.get(item.wtag)?.sub || '', urls = refUrls(item.cid, item.ctag, item.wtag);
      return `<article class="fg-wd-cand"><div class="fg-wd-cand-head">${cfg.wardrobeShowThumbnails && item.ctag ? renderThumbHtml(item.ctag, title) : ''}<div class="fg-wd-cand-info"><b>${esc(title)}</b>
        <div class="fg-wd-cand-meta">${subCat ? `<span class="fg-wd-chip-soft">${esc(subCat)}</span> ` : ''}${hot(item.idx)}</div>
        <div class="fg-wd-sketch">${esc(CastingMatch.sketch(item) || CastingMatch.label(item))}</div>
        <div class="fg-wd-ref-links"><a href="${esc(urls.bing)}" target="_blank" rel="noopener noreferrer">🔎 必应看图</a>${urls.danbooru ? `<a href="${esc(urls.danbooru)}" target="_blank" rel="noopener noreferrer">Danbooru</a>` : ''}</div>
        </div></div>
        ${diff ? `<div class="fg-wd-warn-badge">⚠️ 需确认：${esc(diff)}</div>` : (item.alreadyBoundBy || item.canonInUse ? `<div class="fg-wd-warn-badge">已用于 ${esc(item.alreadyBoundBy || '原作人物')}</div>` : '')}
        ${wordsOpen ? preview(plan, name, pid, true) : ''}<div class="fg-wd-cand-acts">${actions}</div></article>`;
    }
    function renderWorkSuggest(q = '') {
      const works = wardrobe.searchWorksForCasting(q, 8);
      if (!works.length) return '<div class="fg-wd-muted">没有匹配的作品。</div>';
      return works.map(w => `<div class="fg-wd-work-row"><span><b>${esc(w.cnLabel)}</b> <small>${esc(w.sub || w.wtag)} · ${w.count}人</small></span><span class="fg-wd-actions">${pickButton('work-inc', '+ 只看', w.wtag)}${pickButton('work-exc', '− 排除', w.wtag)}${pickButton('work-browse', '看全员', w.wtag)}</span></div>`).join('');
    }
    function renderPickerFilterBody(state) {
      const f = crewStore?.castingFilter || { minPosts: 0, maxPosts: 0 }, cats = wardrobe.listWorkCategories();
      return `<div class="fg-wd-filter-row"><span class="fg-wd-muted">热度范围：</span>${postPresets.map(([mn, mx, lbl]) => pickButton('posts-preset', lbl, '', `${mn}:${mx}`, f.minPosts === mn && f.maxPosts === mx)).join('')}
        <span class="fg-wd-posts-custom"><input id="fg_wd_f_min" type="number" min="0" max="1000000" value="${f.minPosts || ''}" placeholder="最低" aria-label="最低热度"> ~ <input id="fg_wd_f_max" type="number" min="0" max="1000000" value="${f.maxPosts || ''}" placeholder="最高(不限)" aria-label="最高热度">${pickButton('apply-posts', '应用')}</span></div>
      <div class="fg-wd-filter-row"><label>作品分类 <select id="fg_wd_f_cat" class="fg-wd-sel">${cats.length ? cats.map(c => `<option value="${esc(c.name)}"${state.selectedCat === c.name ? ' selected' : ''}>${esc(c.name)}（${c.charCount}人）</option>`).join('') : '<option value="">暂无分类（请先载入图鉴包）</option>'}</select></label>${pickButton('cat-inc', '+ 只看此分类')}${pickButton('cat-exc', '− 排除此分类')}</div>
      <div class="fg-wd-filter-row fg-wd-work-pick"><input id="fg_wd_f_work_q" type="search" value="${esc(state.workQuery || '')}" placeholder="按作品名或英文 tag 搜索（如 原神、碧蓝档案、fgo）" aria-label="搜索作品">
        <div class="fg-wd-work-suggest" id="fg_wd_work_suggest">${renderWorkSuggest(state.workQuery || '')}</div></div>`;
    }
    function renderPickerFilterPanel(state) {
      const f = crewStore?.castingFilter || { includeCats: [], excludeCats: [], includeWorks: [], excludeWorks: [], minPosts: 0, maxPosts: 0 };
      const rej = crewStore?.rejectedFaces?.[state.roleName] || [], n = f.includeCats.length + f.excludeCats.length + f.includeWorks.length + f.excludeWorks.length + (f.minPosts || f.maxPosts ? 1 : 0);
      const chip = (a, t, c = '', v = '', cid) => `<button type="button" class="fg-wd-fchip${c}" data-wp-act="${a}" ${cid ? 'data-wp-cid' : 'data-wp-value'}="${esc(v)}">${esc(t)} ×</button>`;
      const chips = [
        ...(f.minPosts || f.maxPosts ? [chip('clear-posts', `热度: ${f.minPosts || 0}~${f.maxPosts || '不限'}`)] : []),
        ...f.includeCats.map(c => chip('rm-cat-inc', '只看分类: ' + c, ' is-inc', c)),
        ...f.excludeCats.map(c => chip('rm-cat-exc', '排除分类: ' + c, ' is-exc', c)),
        ...f.includeWorks.map(w => chip('rm-work-inc', '只看作品: ' + workLabelByTag(w), ' is-inc', w)),
        ...f.excludeWorks.map(w => chip('rm-work-exc', '排除作品: ' + workLabelByTag(w), ' is-exc', w)),
        ...rej.map(c => chip('unreject-face', '暂不推荐: ' + recLabelByCid(c), ' is-exc', c, 1)),
      ];
      return `${chips.length ? `<div class="fg-wd-fchips">${chips.join('')}${n ? pickButton('clear-filters', '清空筛选池') : ''}</div>` : ''}<details class="fg-wd-filter-box" id="fg_wd_filter_details"${state.filterOpen ? ' open' : ''}>
        <summary>🎛️ 筛选池（23 作品分类 / 热度范围 / 指定作品）· ${n ? `已启用 ${n} 项` : '未限定'}</summary>
        <div class="fg-wd-filter-body" id="fg_wd_filter_body">${state.filterOpen ? renderPickerFilterBody(state) : ''}</div></details>`;
    }
    function buildPickerResultsHtml(s, hints) {
      for (const id of plans.keys()) if (id.startsWith('pick:')) plans.delete(id);
      const grid = l => `<div class="fg-wd-cand-grid">${l.map(candidateCard).join('')}</div>`;
      if (s.error) return esc(s.error) + pickButton('search', '重试');
      if (s.tab === 'smart') return !CastingMatch.canMatch(hints) ? '需先确认性别和主发色。' + pickButton('traits', '补充特征')
        : `<h3>完全符合 · ${s.exact.length} 人</h3>${grid(s.exact)}${s.exact.length ? '' : '暂无完全符合的脸，可放宽上方筛选池或先按正文画。'}${s.incomplete ? '部分资料暂不可用，请稍后重试。' : ''}${s.near.length ? '<h3>近似 · 需你确认</h3>' + grid(s.near) : ''}`;
      return `<b>找到 ${s.total || 0} 人</b>${grid(s.catalog)}<div class="fg-wd-pager">${s.page > 1 ? pickButton('prev', '上一页') : ''}第 ${s.page} 页${(s.total || 0) > 16 * s.page ? pickButton('next', '下一页') : ''}</div>`;
    }
    function renderPicker(resultsOnly = false) {
      const state = pickerState, hints = hintsOf(state.roleName), smart = state.tab === 'smart';
      const shellKey = `${state.roleName}|${state.tab}|${state.version}|${state.keep ? 1 : 0}|${cfg.wardrobeShowThumbnails ? 1 : 0}`;
      const resultsBox = pickerDlg?.querySelector('#fg_wd_picker_results');
      if (resultsOnly && resultsBox && pickerShellKey === shellKey) {
        resultsBox.classList.toggle('is-loading', Boolean(state.loading));
        if (state.loading) {
          if (!resultsBox.innerHTML.trim()) resultsBox.innerHTML = '<div class="fg-picker-loading">正在读取角色资料…</div>';
          else if (!resultsBox.querySelector('.fg-picker-loading')) {
            const h = Object.assign(topDoc.createElement('div'), { className: 'fg-picker-loading', textContent: '正在筛选角色…' });
            resultsBox.prepend ? resultsBox.prepend(h) : resultsBox.appendChild(h);
          }
          return;
        }
        resultsBox.innerHTML = buildPickerResultsHtml(state, hints);
        scheduleThumbsForVisible();
        return;
      }
      pickerShellKey = shellKey;
      const focusId = topDoc.activeElement?.id, cursor = topDoc.activeElement?.selectionStart;
      const tools = smart ? `<div class="fg-wd-actions">${pickButton('reroll', '换一批')}${pickButton('native', '🧬 不用动漫脸（回原创长相）')}${cfg.wardrobeStrictHairEye && !state.nearEnabled ? pickButton('allow-near', '查看近似') : ''}</div>`
        : `<div class="fg-wd-cat-bar"><input id="fg_wd_cat_q" type="search" aria-label="搜索姓名、作品或画图词" value="${esc(state.query)}" placeholder="姓名、作品中文/英文、画图词">${pickButton('search', '搜索')}</div>
        <div class="fg-wd-cat-filters">${select('fg_wd_genderFilter', '性别', genders, state.gender, '全部')}${select('fg_wd_hairMask', '发色', hairOptions, state.hairMask, '全部')}${select('fg_wd_eyeMask', '瞳色', eyeOptions, state.eyeMask, '全部')}</div>`;
      const resultsHtml = state.loading ? '<div class="fg-picker-loading">正在读取角色资料…</div>' : buildPickerResultsHtml(state, hints);
      pickerDlg.innerHTML = `<section class="fg-dir-dialog fg-wd-dialog-box"><header class="fg-dir-top fg-wd-hd"><div><h2>为 ${esc(state.roleName)} 挑脸</h2>${esc(CastingMatch.label(hints))}</div>${pickButton('close', state.standalone ? '关闭' : '返回衣柜')}</header>
        <div class="fg-wd-tabs">${pickButton('tab', '按特征推荐', '', 'smart', smart)}${pickButton('tab', `搜索全部角色（${records.length} 人）`, '', 'catalog', !smart)}</div>
        <div class="fg-dir-scroll fg-wd-body"><div class="fg-wd-toggles"><label><input id="fg_wd_keep" type="checkbox" ${state.keep ? 'checked' : ''}> 保留参考角色特征</label>
        <label><input id="fg_wd_thumb_toggle" type="checkbox" ${cfg.wardrobeShowThumbnails ? 'checked' : ''}> 🖼️ 显示角色参考缩略图（Danbooru 全年龄）</label></div>
        ${note('未说明的耳朵、眼镜等不会被随意去掉；每张卡片均提供中文外貌素描与必应/Danbooru 看原图入口。')}${renderPickerFilterPanel(state)}${tools}<div class="fg-picker-results${state.loading ? ' is-loading' : ''}" id="fg_wd_picker_results">${resultsHtml}</div></div></section>`;
      const det = pickerDlg.querySelector('#fg_wd_filter_details');
      if (det) det.addEventListener('toggle', () => {
        state.filterOpen = det.open;
        const b = pickerDlg.querySelector('#fg_wd_filter_body');
        if (det.open && b && !b.innerHTML.trim()) b.innerHTML = renderPickerFilterBody(state);
      });
      if (focusId === 'fg_wd_cat_q' || focusId === 'fg_wd_f_work_q') {
        const inp = pickerDlg.querySelector('#' + focusId);
        inp?.focus?.({ preventScroll: true }); inp?.setSelectionRange?.(cursor, cursor);
      }
      if (!state.loading) scheduleThumbsForVisible();
    }
    function onPickerInput(ev) {
      CastingMatch.pauseHydration(1200);
      if (ev.target.id === 'fg_wd_f_work_q') {
        pickerState.workQuery = ev.target.value;
        const box = pickerDlg?.querySelector('#fg_wd_work_suggest');
        if (box) box.innerHTML = renderWorkSuggest(pickerState.workQuery);
        return;
      }
      if (ev.target.id !== 'fg_wd_cat_q') return;
      pickerRequest++; pickerQuerySeq++;
      try { pickerAbort?.abort?.(); } catch {}
      pickerState.query = ev.target.value; pickerState.page = 1;
      clearTimeout(pickerState.searchTimer);
      pickerState.searchTimer = setTimeout(() => loadPickerCatalog(true).catch(error), 220);
    }
    function onPickerFilterChange(e) {
      CastingMatch.pauseHydration(1200);
      const f = e.target.id.replace('fg_wd_', '');
      if (f === 'keep') { pickerState.keep = e.target.checked; renderPicker(false); }
      else if (f === 'thumb_toggle') { wardrobe.updateConfig({ wardrobeShowThumbnails: e.target.checked }); renderPicker(false); }
      else if (['genderFilter', 'hairMask', 'eyeMask'].includes(f)) {
        pickerState[f === 'genderFilter' ? 'gender' : f] = Number(e.target.value);
        pickerState.page = 1; loadPickerCatalog(true).catch(error);
      }
    }
    async function mutateFilter(fn) {
      const next = await wardrobe.updateCastingFilter(fn(crewStore?.castingFilter || {}), pickerState.key);
      if (next.chatKey === chatKey()) crewStore = next;
      pickerState.page = 1;
    }
    async function pickerAction({ wpAct: act, wpCid: cid, wpValue: value }) {
      const state = pickerState, name = state.roleName;
      const detEl = pickerDlg?.querySelector('#fg_wd_filter_details');
      if (detEl) state.filterOpen = detEl.open;
      const catEl = pickerDlg?.querySelector('#fg_wd_f_cat');
      if (catEl?.value) state.selectedCat = catEl.value;
      if (act === 'close' || !validPicker(state)) return closePickerDrawer();
      if (act === 'toggle-cand-words' && cid) {
        candWordsOpen.has(cid) ? candWordsOpen.delete(cid) : candWordsOpen.add(cid);
        renderPicker(true);
        return;
      }
      if (act === 'close-zoom') { pickerDlg?.querySelector('#fg_wd_thumb_zoom')?.remove(); return; }
      if (act === 'zoom-thumb') { openThumbZoom(cid, value); return; }
      if (act === 'copy') return copyWords(cid, value);
      if (act === 'traits') { closePickerDrawer(); editName = name; return renderCrew(); }
      if (act === 'native') {
        const tk = state.key, tr = state.rev;
        closePickerDrawer();
        runOptimisticBind(name, tk, r => Object.assign(r, { castingPrimaryCid: '', boundCanonCid: '', skinSource: 'manual', castStatus: 'native_bo', castReason: 'manual_native' }),
          () => wardrobe.bindRoleSkin(name, { primaryCid: '', expectedRev: tr }, tk));
        return;
      }
      if (act === 'tab') { state.tab = value; state.page = 1; }
      else if (act === 'allow-near') state.nearEnabled = true;
      else if (act === 'reroll') {
        state.nonce++;
        for (const i of state.exact.concat(state.near)) state.previous.add(i.cid);
      } else if (act === 'prev' || act === 'next') state.page += act === 'prev' ? -1 : 1;
      else if (act === 'posts-preset' || act === 'apply-posts' || act === 'clear-posts') {
        const [mn, mx] = act === 'clear-posts' ? [0, 0] : act === 'posts-preset' ? String(value || '0:0').split(':').map(Number)
          : [Number(pickerDlg?.querySelector('#fg_wd_f_min')?.value) || 0, Number(pickerDlg?.querySelector('#fg_wd_f_max')?.value) || 0];
        await mutateFilter(() => ({ minPosts: mn || 0, maxPosts: mx || 0 }));
      } else if (/^(?:rm-)?(?:cat|work)-(?:inc|exc)$/.test(act)) {
        const isCat = act.includes('cat'), isRm = act.startsWith('rm-'), isInc = act.endsWith('inc');
        const k1 = (isInc ? 'include' : 'exclude') + (isCat ? 'Cats' : 'Works');
        const k2 = (isInc ? 'exclude' : 'include') + (isCat ? 'Cats' : 'Works');
        const v = isRm ? value : (isCat ? pickerDlg?.querySelector('#fg_wd_f_cat')?.value : cid);
        if (!v) return;
        await mutateFilter(f => isRm ? { [k1]: f[k1].filter(x => x !== v) } : { [k1]: [...f[k1], v], [k2]: f[k2].filter(x => x !== v) });
      } else if (act === 'work-browse') {
        if (!cid) return;
        await mutateFilter(f => ({ includeWorks: [cid], excludeWorks: f.excludeWorks.filter(x => x !== cid) }));
        state.tab = 'catalog'; state.query = ''; state.page = 1;
      } else if (act === 'clear-filters') {
        await mutateFilter(() => ({ includeCats: [], excludeCats: [], includeWorks: [], excludeWorks: [], minPosts: 0, maxPosts: 0 }));
      } else if (act === 'reject-face' || act === 'unreject-face') {
        if (!cid) return;
        const fresh = await wardrobe.loadChatStore(state.key), cur = fresh.rejectedFaces[name] || [];
        fresh.rejectedFaces[name] = act === 'reject-face' ? [...new Set([...cur, cid])] : cur.filter(x => x !== cid);
        if (!fresh.rejectedFaces[name].length) delete fresh.rejectedFaces[name];
        crewStore = await wardrobe.saveChatStore(fresh);
      } else if (act.startsWith('pick-')) {
        const item = (state.tab === 'smart' ? state.exact.concat(state.near) : state.catalog).find(r => r.cid === cid);
        if (!item || state.loading) return;
        const mode = act === 'pick-canon' ? 'fanwork' : act === 'pick-cos' || state.tab === 'smart' && roleOf(name).identityMode === 'cos_oc' ? 'cos_oc' : 'oc';
        const hints = hintsOf(name), curRole = roleOf(name), role = { identityMode: mode, keepSkinTraits: state.keep, faceWeight: curRole.faceWeight };
        const plan = wardrobe.buildFacePlan(role, hints, item, { confirmed: true });
        const warn = [...plan.differences];
        if (item.canonInUse || item.alreadyBoundBy) warn.push('这张脸已有人使用');
        if (item.flags & (CastingMatch.FLAGS.creature | CastingMatch.FLAGS.costume)) warn.push('非人形或特殊衣装');
        if (item.unverified || !item.tags) warn.push('资料不完整');
        if (warn.length && !topWin.confirm(`${warn.join('、')}。确定使用？\n正面词：${plan.positive}\n排除词：${plan.negative || '无'}`)) return;
        const tk = state.key, tr = state.rev, kt = state.keep, ec = 0;
        closePickerDrawer();
        const idx = idToIdx.get(cid);
        runOptimisticBind(name, tk, opt => {
          delete opt.previousFace; opt.needsReselect = false; opt.skinSource = 'manual';
          if (mode === 'fanwork') Object.assign(opt, { identityMode: 'fanwork', castStatus: 'canon', boundCanonCid: cid, castingPrimaryCid: '' });
          else Object.assign(opt, { identityMode: mode, boundCanonCid: '', castingPrimaryCid: cid, keepSkinTraits: kt, eyeCorrection: ec, castStatus: 'bound', castReason: '', ...(cid !== curRole.castingPrimaryCid ? { cancelledUc: [] } : {}) });
        }, () => mode === 'fanwork'
          ? wardrobe.setRoleCanonicalCid(name, cid, tk, tr)
          : wardrobe.bindRoleSkin(name, { primaryCid: cid, identityMode: mode, keepSkinTraits: kt, expectedRev: tr, eyeCorrection: ec }, tk),
          idx !== undefined ? new Map([[idx, item]]) : new Map());
        return;
      }
      clearTimeout(state.searchTimer);
      await loadPickerCatalog(['reroll', 'prev', 'next', 'search'].includes(act));
    }

    return { openCrewDrawer, closeCrewDrawer, openPickerDrawer, closePickerDrawer, refreshSingleRoleCard, renderPicker, syncStatusEntry, cleanup };
  })();
