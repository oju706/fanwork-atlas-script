  const DirectorProfiles = (() => {
    const D = DirectorDualCore, C = DirectorControls, B = DirectorBridge, F = DirectorFeatures;
    const prefix = '同人图鉴生图方案v1::', limit = 32768;
    const storageWarning = '本机设置未保存，当前只在本次打开期间有效，请复制分享码备份。';
    const defaults = { schemaVersion:1, adapter:'dual-core', sourceGen:31 };
    const builtin = (id,name,payload) => ({ ...defaults,id:'builtin_'+id,name,
      payload:{ engine:payload.mode.slice(0,2), egg:'关', wardrobeMode:'原装', bubble:'开', ...payload } });
    const builtins = [
      builtin('daily','日常图文混排',{ mode:'单格_轮换', count:7, polaroidStyle:'轻小表情', folioLayout:'双格手札',
        mix:{ sBase:true, sCarriers:['polaroid','folio'], sRatio:'4:3' } }),
      builtin('manga','纯净漫画',{ mode:'多格_纯漫画', count:7, climax:1 }),
      builtin('spicy','福利换装',{ mode:'单格_纯插图', count:5, bubble:'关', wardrobeMode:'色气暴改', wardrobeGender:'仅女角' }),
    ];
    function freeze(x) {
      if (x && typeof x === 'object') { Object.values(x).forEach(freeze); Object.freeze(x); }
      return x;
    }
    freeze(builtins);
    const clone = x => JSON.parse(JSON.stringify(x));
    const prefs = cfg.directorUiPrefs;
    const fail = msg => { throw new Error(msg || '方案格式或选项无效。'); };
    const invalid = /[\u0000-\u001f\u007f-\u009f\u200b\u202a-\u202e\u2066-\u2069]|\{@|@\}|\{\{|\}\}/u;
    function cleanName(s) {
      if (typeof s !== 'string' || invalid.test(s) || !s.trim().replace(/[\p{Cf}\p{M}\s]/gu,'') ||
          [...s.trim()].length > 20) fail('方案名需要 1–20 个可见字符，不能含宏或控制字符。');
      return s.trim();
    }
    function checkTree(x, depth = 0) {
      if (depth > 6 || (typeof x === 'string' && invalid.test(x))) fail();
      if (x && typeof x === 'object') for (const [k,v] of Object.entries(x)) {
        if (['__proto__','constructor','prototype'].includes(k) || invalid.test(k)) fail();
        checkTree(v,depth+1);
      }
    }
    // 只在本机记录中保存用户勾选的偏好，分享码的白名单没有这一层。
    const localLabels = Object.freeze({ wardrobeAutoAudition:'自动配脸', wardrobeProtectCanonOutfit:'原作服装保护',
      wardrobeMinPosts:'最低热度', materials:'图鉴彩蛋素材' });
    function localValues(keys = Object.keys(localLabels)) {
      return Object.fromEntries(keys.map(k => [k, k === 'materials' ? eggCfg.enabled : cfg[k]]));
    }
    function validateLocal(p) {
      if (!p || Array.isArray(p) || typeof p !== 'object') fail();
      for (const [k,v] of Object.entries(p)) if (!Object.hasOwn(localLabels,k) ||
          (k === 'wardrobeMinPosts' ? ![0,50,100,300].includes(v) : typeof v !== 'boolean')) fail();
      return { ...p };
    }
    function localSummary(p) {
      return Object.entries(p.localPrefs || {}).map(([k,v]) => localLabels[k]+(typeof v === 'number'?v:v?'开':'关')).join('、');
    }
    function validate(input) {
      checkTree(input);
      if (input?.schemaVersion !== 1 || !['dual-core','generic','schema-v1'].includes(input.adapter) ||
          !input.payload || Array.isArray(input.payload) || typeof input.payload !== 'object') fail();
      const { adapter,sourceGen } = input;
      let payload = clone(input.payload);
      const tools = C.toolKeys.filter(k => Object.hasOwn(payload,k));
      if (tools.some(k => typeof payload[k] !== 'boolean') || (payload.toolCallGuide === false && payload.forcedTool)) fail();
      if (adapter === 'dual-core') {
        if (!Number.isInteger(sourceGen) || sourceGen < 4 || sourceGen > 999 || !payload.mode) fail();
        for (const [old,k] of Object.entries({climaxCount:'climax', polaroidTier:'polaroidStyle', mixPref:'mix'})) {
          if (!Object.hasOwn(payload,old)) continue;
          if (Object.hasOwn(payload,k)) fail();
          payload[k] = payload[old];
          delete payload[old];
        }
        payload = D.normalizePayload(payload,sourceGen);
        payload.engine = F.mode(payload.mode).engine;
        for (const [k,min] of Object.entries({ mix:8, polaroidStyle:14, folioLayout:17, eggMode:17, eggAutoRotate:17,
          wardrobeMode:19, wardrobeGender:19, carrierTextMap:27, spicyGenre:34, spicyCast:34, spicyAttire:34 })) if (sourceGen < min && k in payload) fail();
        if (payload.eggAutoRotate && payload.eggMode && !D.CONCRETE_EGG_MODES.includes(payload.eggMode)) fail();
      } else {
        const a = payload.controls;
        if (sourceGen !== 0 || Object.keys(payload).length !== 1 + tools.length || !Array.isArray(a) || (!a.length && !tools.length) || a.length > 12 ||
            !a.every(C.safeControl) || new Set(a.map(C.signature)).size !== a.length) fail();
      }
      const p = { schemaVersion:1, name:cleanName(input.name), adapter, sourceGen, payload };
      if (Object.hasOwn(input,'localPrefs')) p.localPrefs = validateLocal(input.localPrefs);
      return p;
    }
    const list = () => [...builtins,...cfg.directorSavedProfiles];
    const get = id => list().find(p => p.id === id);
    const editable = id => cfg.directorSavedProfiles.find(p => p.id === id) || fail('内置方案只读，请另存副本。');
    // 初始化时剔除失效引用，别名只在读入边界转换。
    const ids = new Set();
    cfg.directorSavedProfiles = cfg.directorSavedProfiles.flatMap(p => {
      try {
        if (typeof p?.id !== 'string' || !/^p_[\w-]{1,80}$/.test(p.id) || ids.has(p.id)) return [];
        const safe = validate(p);
        ids.add(p.id);
        return [{ ...safe,id:p.id }];
      } catch { return []; }
    });
    cfg.directorCardProfileMap = Object.fromEntries(Object.entries(cfg.directorCardProfileMap)
      .filter(([k,id]) => /^(card|group):.+/.test(k) && get(id) && id !== 'builtin_spicy'));
    if (!get(cfg.directorDefaultProfileId)) cfg.directorDefaultProfileId = '';
    if (prefs.quickModes.length !== 2 || new Set(prefs.quickModes).size !== 2 || !prefs.quickModes.every(F.mode))
      prefs.quickModes = [...DEFAULT_CFG.directorUiPrefs.quickModes];
    let saved = true, selection = null, lastCard = '', timer, idleTimer = null, revision = 0, notice = '', bound = false, presetStateDirty = false;
    let eggSaved = true;
    function persist(materialsChanged = false) {
      if (materialsChanged) {
        eggSaved = PersistStore.writeJson(EGG_CFG_KEY,eggCfg) && PersistStore.readRaw(EGG_CFG_KEY) === JSON.stringify(eggCfg);
        if (eggCfg.enabled) startEggImageObserver();
        else stopEggImageObserver();
      }
      saved = saveCfg() && PersistStore.readRaw(CFG_KEY) === JSON.stringify(cfg) && eggSaved;
      return saved;
    }
    function optionsOf(v) {
      if (!v.connected) fail(v.reason);
      // 半开没有可复用的布尔值，不能在保存时替玩家决定开启或关闭。
      const tools = {};
      if (v.toolCallGuide && v.toolCallGuide !== 'partial') {
        tools.toolCallGuide = v.toolCallGuide === 'on';
        if (v.forcedTool != null) tools.forcedTool = tools.toolCallGuide && v.forcedTool;
      }
      if (v.adapter !== 'dual-core') {
        const mapped = v.controls.map(C.portable).filter(Boolean);
        return { ...tools, controls:mapped.filter(c => C.safeControl(c) && mapped.filter(x => C.signature(c) === C.signature(x)).length === 1) };
      }
      const p = Object.fromEntries(Object.keys(D.fields).filter(k => v[k] != null).map(k => [k,v[k]]));
      if (v.polaroidCustom) delete p.polaroidStyle;
      if (v.mix && v.custom.length < 2) p.mix = Object.fromEntries(Object.entries(v.mix).filter(([k]) => !v.custom.includes(k[0])));
      if (v.eggMode) p.eggAutoRotate = !!cfg.directorEggAutoRotate && D.EGG_ROTATION_POOL.includes(v.eggMode);
      if (v.gen >= 27) {
        const live = D.sanitizeCarrierTextMap(cfg.directorV23?.carrierTextMap);
        const cm = Object.keys(live).length ? live : D.sanitizeCarrierTextMap(v.carrierTextMap);
        if (Object.keys(cm).length) p.carrierTextMap = cm;
      }
      return { ...p, ...tools };
    }
    function snapshot(name,view) {
      const flushed = flushDirectorPending();
      if (flushed && !flushed.ok) fail(flushed.message);
      const v = flushed?.view || view || B.capture();
      return validate({ schemaVersion:1,name,adapter:v.adapter,sourceGen:v.gen || 0,payload:optionsOf(v) });
    }
    function unique(name, except) {
      const n = cleanName(name);
      if (list().some(p => p.id !== except && p.name === n)) fail('方案重名，请改名或明确覆盖已有方案。');
      return n;
    }
    function insert(profile,overwriteId) {
      const p = validate(profile);
      p.name = unique(p.name,overwriteId);
      if (overwriteId) {
        const old = editable(overwriteId);
        delete old.localPrefs;
        Object.assign(old,p);
      }
      else {
        p.id = 'p_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,10);
        cfg.directorSavedProfiles.push(p);
      }
      persist();
      return get(overwriteId || p.id);
    }
    function saveCurrent(name,{overwriteId,view,include = []} = {}) {
      const draft = snapshot(name,view);
      if (include.length) draft.localPrefs = validateLocal(localValues(include));
      const p = insert(draft,overwriteId);
      select(p,B.capture());
      return p;
    }
    const update = id => saveCurrent(editable(id).name,{overwriteId:id,include:Object.keys(get(id).localPrefs || {})});
    function rename(id,name) { editable(id).name = unique(name,id); persist(); return get(id); }
    const copy = (id,name) => insert({ ...get(id), name });
    const affected = id => Object.keys(cfg.directorCardProfileMap).filter(k => cfg.directorCardProfileMap[k] === id);
    function remove(id) {
      editable(id);
      for (const key of affected(id)) delete cfg.directorCardProfileMap[key];
      if (cfg.directorDefaultProfileId === id) cfg.directorDefaultProfileId = '';
      cfg.directorSavedProfiles = cfg.directorSavedProfiles.filter(p => p.id !== id);
      persist();
    }
    function recommend(id) {
      if (id && !get(id)) fail();
      cfg.directorDefaultProfileId = id;
      const v = B.capture();
      if (v.fingerprint) dismiss(v.fingerprint);
      else persist();
    }
    function exportCode(profile) {
      const p = typeof profile === 'string' ? get(profile) : profile;
      if (!p) fail();
      const {schemaVersion,name,adapter,sourceGen} = p;
      const keys = adapter === 'dual-core' ? [...Object.keys(D.fields),'mix','eggAutoRotate','carrierTextMap'] : ['controls'];
      keys.push(...C.toolKeys);
      const payload = Object.fromEntries(keys.filter(k=>Object.hasOwn(p.payload,k)).map(k=>[k,p.payload[k]]));
      const safe = validate({schemaVersion,name,adapter,sourceGen,payload});
      const bytes = new TextEncoder().encode(JSON.stringify(safe));
      if (bytes.length > limit) fail('分享码过长');
      const code = prefix+btoa(String.fromCharCode(...bytes));
      if (code.length > limit) fail('分享码过长');
      return code;
    }
    function decode(code) {
      if (typeof code !== 'string' || code.length > limit || !code.startsWith(prefix)) fail('分享码前缀或长度不正确。');
      let p;
      try {
        const raw = code.slice(prefix.length), bytes = atob(raw);
        if (btoa(bytes) !== raw) fail();
        p = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(bytes,c => c.charCodeAt(0))));
      } catch { fail('分享码内容无法读取。'); }
      if (!p || Object.keys(p).some(k => !['schemaVersion','name','adapter','sourceGen','payload'].includes(k))) fail();
      return validate(p);
    }
    function importCode(code) {
      const p = decode(code), name = p.name;
      for (let i=2;list().some(x => x.name === p.name);i++) {
        const suffix = ' '+i;
        p.name = [...name].slice(0,20-suffix.length).join('')+suffix;
      }
      return insert(p);
    }
    function diff(profile,v,updating = false) {
      if (profile.adapter !== v.adapter) return ['预设类型不同'];
      const live = localValues();
      const local = Object.entries(profile.localPrefs || {}).filter(([k,val])=>live[k] !== val).map(([k])=>localLabels[k]);
      const a = profile.payload, b = optionsOf(v);
      const fields = (x,y) => updating ? [...new Set([...Object.keys(x),...Object.keys(y || {})])] : Object.keys(x);
      if (a.controls) return a.controls.filter(c => !b.controls.some(x =>
        C.signature(x) === C.signature(c) && JSON.stringify(x.value) === JSON.stringify(c.value)))
        .concat(updating ? b.controls.filter(c => !a.controls.some(x => C.signature(x) === C.signature(c))) : [])
        .map(c => c.label || c.variable || c.stable || '模式选择')
        .concat(C.toolKeys.filter(k => (updating || Object.hasOwn(a,k)) && a[k] !== b[k]).map(F.label), local);
      return fields(a,b).filter(k => {
        if (k === 'eggMode' && a.eggAutoRotate && b.eggAutoRotate) return false;
        if (k === 'mix') {
          const extra = Object.keys(b.mix || {}).filter(x => x.endsWith('Counts') && Object.keys(a.mix || {}).some(ak => ak[0] === x[0]));
          return [...new Set([...fields(a.mix || {}, b.mix), ...extra])].some(x => JSON.stringify(a.mix?.[x]) !== JSON.stringify(b.mix?.[x]));
        }
        if (k === 'carrierTextMap') return JSON.stringify(a.carrierTextMap || {}) !== JSON.stringify(b.carrierTextMap || {});
        return a[k] !== b[k];
      }).map(F.label).concat(local);
    }
    function select(p,v) { selection = p ? { id:p.id, preset:v.presetName, adapter:v.adapter } : null; }
    function current(v = B.capture()) {
      if (!v.connected) return { name:'未连接' };
      const active = selection?.preset === v.presetName && selection.adapter === v.adapter && get(selection.id);
      const p = active || [...cfg.directorSavedProfiles,...builtins].find(p => p.adapter === v.adapter && !diff(p,v).length);
      if (!p) return { name:'当前设置' };
      const adjusted = !!diff(p,v).length;
      return { id:p.id, name:p.name+(adjusted?' · 已调整':''), adjusted };
    }
    function compatibility(profile,v = B.capture()) {
      const skipped = [];
      try {
        if (!v.writable) fail(v.reason);
        const normalized = validate(profile);
        const {adapter,payload} = normalized;
        if (adapter !== v.adapter) fail('预设类型不同');
        for (const k of C.toolKeys) {
          if (!Object.hasOwn(payload,k)) continue;
          if (v[k] == null || (k === 'forcedTool' && payload.toolCallGuide == null && v.toolCallGuide !== 'on')) {
            skipped.push(F.label(k) + '不可用');
            delete payload[k];
          }
        }
        if (payload.controls && !payload.controls.length && !C.toolKeys.some(k => Object.hasOwn(payload,k))) fail(skipped.join('、'));
        if (adapter === 'dual-core') {
          if (!D.supportsMode(payload.mode,v.gen)) fail('当前版本没有主画面模式');
          for (const k of Object.keys(payload)) {
            if (k === 'carrierTextMap') {
              if (v.gen < 27) { skipped.push(F.label(k) + '不支持'); delete payload[k]; }
              continue;
            }
            if (v[k === 'eggAutoRotate' ? 'eggMode' : k] == null || (k === 'polaroidStyle' && v.polaroidCustom) ||
                (k === 'wardrobeMode' && payload[k] === '内衣走光' && v.gen < 22)) {
              skipped.push(F.label(k)+(v.polaroidCustom && k === 'polaroidStyle'?'为作者自定义':'不支持'));
              delete payload[k];
            }
          }
          if (payload.mix) {
            for (const s of ['s','m']) {
              const ids = payload.mix[s+'Carriers'];
              if (!ids) continue;
              const allowed = (s === 's'?D.getSingleCatalog:D.getMangaCatalog)(v.gen);
              const valid = ids.filter(id => allowed.some(t => t.id === id));
              const custom = v.custom.includes(s);
              if (custom || ids.length !== valid.length) {
                skipped.push((s === 's'?'单格':'多格')+(custom?'自定义轮换受保护':'轮换缺少手札等选项'));
                if (custom || (!valid.length && !payload.mix[s+'Base'])) {
                  for (const k of Object.keys(payload.mix)) if (k[0] === s) delete payload.mix[k];
                } else {
                  payload.mix[s+'Carriers'] = valid;
                  if (payload.mix[s+'Counts']) {
                    const sc = D.sanitizeMixCounts?.(payload.mix[s+'Counts'], payload.mix[s+'Base'], valid, s);
                    if (sc) payload.mix[s+'Counts'] = sc; else delete payload.mix[s+'Counts'];
                  }
                }
              }
            }
            if (!Object.keys(payload.mix).length) delete payload.mix;
          }
        }
        const plan = B.preview(v,payload);
        skipped.push(...plan.skipped);
        if (plan.matched === 0) fail(skipped.join('、'));
        const level = skipped.length ? '部分可用' : '可完整应用';
        return { ok:true, level, skipped, payload, localPrefs:normalized.localPrefs, differences:diff(normalized,v),
          message:skipped.length ? level+'，跳过'+skipped.join('、') : '' };
      } catch (e) { return { ok:false, level:'无法应用', skipped, message:e.message }; }
    }

    function cardKey(ctx = stAdapter.getContext()) {
      if (!ctx) return '';
      if (ctx.groupId != null) {
        const g = String(ctx.groupId).trim();
        return g && g !== '-1' ? 'group:'+g : '';
      }
      const cards = ctx.characters, c = cards?.[ctx.characterId], avatar = c?.avatar;
      return typeof avatar === 'string' && avatar.trim() && avatar !== 'none' &&
        Object.values(cards).filter(x => x?.avatar === avatar).length === 1 ? 'card:'+avatar : '';
    }
    function bind(id, key = cardKey()) {
      if (!/^(card|group):.+/.test(key)) fail('无法唯一识别这张卡，请待聊天加载后重新绑定。');
      if (id) {
        if (!get(id) || id === 'builtin_spicy') fail('请选择允许自动使用的方案。');
        cfg.directorCardProfileMap[key] = id;
      } else delete cfg.directorCardProfileMap[key];
      persist();
    }
    function manual() {
      revision++;
      lastCard = cardKey();
      if (bound) notice = '已手动调整，切卡时保留本次设置。';
    }
    function switchCard(key = cardKey()) {
      const v = B.capture();
      if (!key) return notice = '角色卡或群聊标识不明确，已暂停绑定。';
      if (key === lastCard) return notice;
      lastCard = key;
      const profile = get(cfg.directorCardProfileMap[key]);
      const intact = bound && B.boundIntact(v);
      if (bound && !intact) {
        B.leaveBinding(v,false);
        bound = false;
        return notice = '设置已手调、被外部修改或预设已更换，本卡沿用当前设置。';
      }
      if (!profile) {
        const result = B.leaveBinding(v,!!intact);
        bound = false;
        if (result?.ok) selection = null;
        return notice = result ? (result.ok?'本卡未绑定，已恢复原配置。':result.message) :
          Object.keys(cfg.directorCardProfileMap).length ? '本卡未绑定，沿用当前设置。' : '';
      }
      const result = B.applyProfile(profile,{view:v,auto:true});
      if (result.ok) bound = true;
      return notice = result.ok ? '按本卡绑定使用'+profile.name : '自动应用已暂停，'+result.message+'。可在换方案中手动应用。';
    }
    function cancelIdleSync() {
      if (idleTimer == null) return;
      try {
        if (typeof topWin.cancelIdleCallback === 'function') topWin.cancelIdleCallback(idleTimer);
        else clearTimeout(idleTimer);
      } catch {}
      idleTimer = null;
    }
    function snapshotPresetRawEntries() {
      try {
        const ctx = stAdapter.getContext();
        const settings = ctx?.extensionSettings?.['st-chatu8'];
        const presetName = settings?.llm_request_type_configs?.image_gen?.context_profile;
        const entries = presetName && settings?.test_context_profiles?.[presetName]?.entries;
        if (!Array.isArray(entries)) return null;
        return { presetName, entries, snap: entries.map(e => [e, e?.enabled, e?.content]) };
      } catch { return null; }
    }
    function rawEntriesChanged(before) {
      if (!before) return false;
      try {
        const ctx = stAdapter.getContext();
        const settings = ctx?.extensionSettings?.['st-chatu8'];
        const presetName = settings?.llm_request_type_configs?.image_gen?.context_profile;
        const entries = presetName && settings?.test_context_profiles?.[presetName]?.entries;
        if (presetName !== before.presetName || entries !== before.entries || entries.length !== before.snap.length) return true;
        for (let i = 0; i < entries.length; i++) {
          const [ref, en, content] = before.snap[i];
          if (entries[i] !== ref || entries[i]?.enabled !== en || entries[i]?.content !== content) return true;
        }
        return false;
      } catch { return true; }
    }
    function flushPresetDirty({ forceRender = false } = {}) {
      if (!presetStateDirty) return false;
      presetStateDirty = false;
      cancelIdleSync();
      const key = cardKey();
      if (bound || Object.keys(cfg.directorCardProfileMap).length) switchCard(key);
      else { lastCard = key; }
      const bd = topDoc.getElementById(BACKDROP_ID);
      if (forceRender || (bd && bd.classList.contains('open'))) renderDirectorTab();
      return true;
    }
    function onChatChanged(boot = false) {
      clearTimeout(timer);
      cancelIdleSync();
      const job = ++revision;
      presetStateDirty = true;
      if (boot && !Object.keys(cfg.directorCardProfileMap).length) return;
      if (!boot) closeDirectorHelp();
      const pending = flushDirectorPending();
      const hasCardBindings = bound || Object.keys(cfg.directorCardProfileMap).length > 0;
      const initialKey = cardKey();
      const epoch = chatSessionEpoch;
      if (!hasCardBindings) {
        lastCard = initialKey;
        notice = pending && !pending.ok ? '切卡前的数量未写入。' : '';
        const bd = topDoc.getElementById(BACKDROP_ID);
        const modalOpen = Boolean(bd && bd.classList.contains('open'));
        const runLazy = () => {
          idleTimer = null;
          if (isDestroyed || epoch !== chatSessionEpoch || job !== revision || !presetStateDirty) return;
          presetStateDirty = false;
          if (topDoc.getElementById(BACKDROP_ID)?.classList.contains('open')) renderDirectorTab();
        };
        if (modalOpen) {
          timer = setTimeout(runLazy, 180);
        } else if (typeof topWin.requestIdleCallback === 'function') {
          idleTimer = topWin.requestIdleCallback(runLazy, { timeout: 2500 });
        }
        return;
      }
      const rawBefore = initialKey && cfg.directorCardProfileMap[initialKey] ? snapshotPresetRawEntries() : null;
      timer = setTimeout(() => {
        if (isDestroyed || epoch !== chatSessionEpoch || job !== revision) return;
        presetStateDirty = false;
        const key = cardKey();
        if (rawBefore && initialKey === key && key !== lastCard && rawEntriesChanged(rawBefore)) {
          lastCard = key;
          notice = '加载期间设置已变化，自动应用已暂停。请在换方案中手动应用。';
        } else switchCard(key);
        if (pending && !pending.ok) notice = '切卡前的数量未写入。'+notice;
        if (topDoc.getElementById(BACKDROP_ID)?.classList.contains('open')) renderDirectorTab();
      }, 180);
    }
    function upgrade(v) {
      const p = get(cfg.directorDefaultProfileId);
      if (!p || !v.writable || !v.fingerprint || p.adapter !== v.adapter || bound ||
          cfg.directorCardProfileMap[cardKey()] || prefs.dismissedUpgradeFingerprints.includes(v.fingerprint) ||
          !diff(p,v).length) return null;
      return { profile:p, fingerprint:v.fingerprint, factory:!!v.factory && !v.repairs && !v.custom.length };
    }
    function dismiss(fp) {
      prefs.dismissedUpgradeFingerprints = [...new Set([...prefs.dismissedUpgradeFingerprints,fp])].slice(-64);
      persist();
    }
    return { builtins, list, get, optionsOf, saveCurrent, update, rename, copy, remove, recommend, affected,
      validate, decode, exportCode, importCode, compatibility, current, diff, select, snapshot, persist, prefs,
      localLabels, localValues, validateLocal, localSummary,
      storageWarning, get saved(){return saved;}, get notice(){return notice;}, get presetStateDirty(){return presetStateDirty;}, cardKey, bind, switchCard, manual,
      onChatChanged, flushPresetDirty, upgrade, dismiss, cleanup(){ clearTimeout(timer); cancelIdleSync(); bindingReset(); } };
    function bindingReset() { revision++; bound = false; B.leaveBinding(null,false); }
  })();
