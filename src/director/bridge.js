  // 仅定位 image_gen 运行配置。快照保留在桥内，UI 只持有展示值和一次操作所需的凭证。
  const DirectorBridge = (() => {
    const snapshots = new WeakMap();
    const lastUndoMap = new Map();
    const drift = '智绘姬配置已变化，已刷新当前预设';
    const own = (obj, key) => obj && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
    const text = value => typeof value === 'string' ? value : '';

    function editorBusy(settings, presetName) {
      // v3.2.4 的普通列表和虚拟列表共用此容器。隐藏的编辑器也会保留选中值。
      const get = id => topDoc?.getElementById?.(id);
      const select = get('ch-test_context_select');
      const selected = select?.value || settings.current_test_context_profile;
      const visible = el => {
        if (!el || el.hidden || el.style?.display === 'none' || el.getAttribute?.('aria-hidden') === 'true') return false;
        if (typeof el.checkVisibility === 'function') return el.checkVisibility({ visibilityProperty: true });
        return !el.getClientRects || el.getClientRects().length > 0;
      };
      return (!selected || selected === presetName) &&
        [select, get('ch-preset-entries-container'), get('ch-entry-edit-modal')].some(visible);
    }

    function syncHiddenPreset(ctx, presetName) {
      try {
        const settings = ctx?.extensionSettings?.['st-chatu8'];
        const sel = topDoc?.getElementById?.('ch-test_context_select');
        if (!sel || sel.value !== presetName || !settings || editorBusy(settings, presetName)) return;
        const Ev = topWin?.Event || globalThis.Event;
        // 原生冒泡已通知 jQuery。模拟 DOM 会自行赋值 target，不能用只读的 Node Event。
        const native = typeof topWin?.EventTarget === 'function' && sel instanceof topWin.EventTarget;
        const ev = native && typeof Ev === 'function' ? new Ev('change', { bubbles: true }) : { type: 'change', target: sel, bubbles: true };
        sel.dispatchEvent?.(ev);
        if (!native && topWin?.jQuery) topWin.jQuery(sel).trigger('change');
      } catch {}
    }

    // 有门控痕迹或双核 14 配置中心特征时由双核适配器负责完整性检查，失败后不得降级套用其它写入规则。
    const dualCoreAdapter = {
      id: 'dual-core',
      matches: entries => entries.some(e =>
        (typeof e?.id === 'string' && e.id.startsWith('zhjgate__')) ||
        (typeof e?.content === 'string' && e.content.includes('{@' + 'setvar::拍立得风味档位::') && e.content.includes('{@' + 'setvar::引擎::'))
      ),
      inspect: DirectorDualCore.inspect,
      plan: DirectorDualCore.plan, planBatch: DirectorDualCore.planBatch,
    };

    const toolEntries = t => t.toolGuideEntries ? t.toolGuideEntries.concat(t.forcedToolEntry || []) : [];
    function hasReadOnlyTarget(adapterId, target) {
      if (toolEntries(target).some(e => !Object.getOwnPropertyDescriptor(e.item, 'enabled')?.writable)) return true;
      if (adapterId === 'dual-core') {
        return !Object.getOwnPropertyDescriptor(target.center, 'content')?.writable ||
          target.gates.some(g => !Object.getOwnPropertyDescriptor(g.item, 'enabled')?.writable);
      }
      for (const c of target.controls || []) {
        if (c.kind === 'wardrobe' && [c.modeHit,c.ruleHit,c.genderHit].some(h => h && !Object.getOwnPropertyDescriptor(h.entry,'content')?.writable)) return true;
        if (c.kind === 'count' || c.kind === 'toggle' || c.kind === 'egg-setup') {
          if (!Object.getOwnPropertyDescriptor(c.entry, 'content')?.writable) return true;
        } else if (c.kind === 'entry') {
          if (!Object.getOwnPropertyDescriptor(c.entry, 'enabled')?.writable) return true;
        } else if (c.kind === 'exclusive') {
          if (c.options.some(o => !Object.getOwnPropertyDescriptor(o.entry, 'enabled')?.writable)) return true;
        }
      }
      return false;
    }

    const intact = rec => rec.changes.every(c => c.item[c.key] === c.applied);

    function locate({ skipEditorCheck = false } = {}) {
      const ctx = stAdapter.getContext();
      const settings = ctx?.extensionSettings?.['st-chatu8'];
      const profileName = text(settings?.current_llm_request_type_profile);
      const configs = settings?.llm_request_type_configs;
      const presetName = text(configs?.image_gen?.context_profile);
      const saved = own(settings?.llm_request_type_profiles, profileName)?.image_gen?.context_profile;
      const base = { profileName, presetName, temporary: typeof saved === 'string' && saved !== presetName,
        connected: false, writable: false, adapter: null, schemaWarning: '', canUndo: false };
      const locked = (reason, extra = {}) => ({ view: { ...base, ...extra, reason } });
      if (!settings) return locked('尚未检测到智绘姬。启用后，请在这里刷新。');
      if (!presetName.trim()) return locked('请先在智绘姬为正文生图选择预设。');
      const entries = own(settings.test_context_profiles, presetName)?.entries;
      if (!Array.isArray(entries)) return locked('未找到当前正文生图预设的条目，请检查智绘姬配置。');

      let adapter = null;
      let target = null;
      let schemaWarning = '';
      const ctxData = { presetName, originals: cfg.directorOriginals || {} };

      if (dualCoreAdapter.matches(entries)) {
        adapter = dualCoreAdapter;
        const pref = cfg.directorMix?.presetName === presetName ? cfg.directorMix.mix : null;
        target = adapter.inspect(entries, pref);
        if (target.error) return locked(target.error);
      } else {
        if (DirectorControls.schemaAdapter.matches(entries)) {
          const res = DirectorControls.schemaAdapter.inspect(entries, ctxData);
          if (res.fallback) {
            schemaWarning = res.schemaWarning || '';
          } else if (res.error) {
            return locked(res.error);
          } else {
            adapter = DirectorControls.schemaAdapter;
            target = res;
          }
        }
        if (!adapter) {
          adapter = DirectorControls.genericAdapter;
          target = adapter.inspect(entries, ctxData);
          if (target.error) return locked(target.error, { schemaWarning });
        }
      }

      const shared = Object.keys(configs).filter(key => key !== 'image_gen' && configs[key]?.context_profile === presetName);
      let reason = '';
      if (moyutaiRuntime.sandboxBorrowed) reason = '摸鱼台正在借用智绘姬参数，请等待恢复后刷新。';
      else if (!skipEditorCheck && editorBusy(settings, presetName)) reason = '智绘姬正在编辑该预设，请完成编辑并关闭编辑器后刷新。';
      else if (shared.length) reason = '正文生图与 ' + shared.join('、') + ' 共用同一预设。请先在智绘姬为正文生图选择独立预设。';
      else if (hasReadOnlyTarget(adapter.id, target)) reason = '智绘姬预设包含只读字段，未做修改。';
      else if (!stAdapter.canSaveSettings(ctx)) reason = '酒馆保存接口暂不可用，请稍后刷新。';
      const view = { ...base, ...target.state, adapter:adapter.id, connected:true, writable:!reason, reason, schemaWarning };
      const snap = { view, ctx, entries, target, adapter, preset:settings.test_context_profiles[presetName],
        epoch:chatSessionEpoch, chat:Chatu8SnsStore.getCurrentChatKey(ctx),
        linked:JSON.stringify([cfg.directorMix, cfg.directorEggAutoRotate, cfg.directorEggRotIdx, cfg.directorV23 || null, DirectorProfiles.localValues()]) };
      if (adapter.id === 'dual-core') {
        // 本地核过的原版配置中心。只用于给出恢复建议，不按文件名认定出厂状态。
        const known = {14:'34e87239e3df6769',15:'9c10c4cbcca9fe61',17:'48abddfa2db1f0d3',18:'b397bc565e17d70f',
          19:'31b449b9be4df32d',20:'e34f45d42208d1dd',21:'c23a72de89cfd0de'};
        view.fingerprint = view.gen+'-'+Chatu8SnsProtocol.fnv1aHex(target.gates.map(g => g.id).sort().join('|')+'|'+target.id);
        view.factory = known[view.gen] === Chatu8SnsProtocol.fnv1aHex(target.content.replace(/\r/g,''));
      }
      const rec = lastUndoMap.get(presetName);
      view.canUndo = Boolean(!reason && rec && sameTarget(rec.after, snap) && intact(rec));
      view.undoLabel = view.canUndo ? rec.label : '';
      return snap;
    }

    // 初次连接和生图前读取共用此入口。仅迁移 #00 专规，不生成用户操作或改写撤销记录。
    function refreshLingerieRule({ view, target, ctx }) {
      if (!view.writable || view.adapter !== 'dual-core' || view.gen < 22 || view.wardrobeMode !== '内衣走光') return false;
      const slot = target.slots.get('服装演出全局专规');
      if (!slot || (!slot.value.includes('rating:questionable') && slot.value.includes(DirectorDualCore.LINGERIE_RULE_ANCHOR))) return false;
      const rule = DirectorDualCore.buildWardrobeGlobalVars(view.wardrobeMode, view.wardrobeGender, view.count, cfg.directorV23).服装演出全局专规;
      if (rule === slot.value) return false;
      const { center, content } = target;
      try {
        center.content = content.slice(0, slot.start) + rule + content.slice(slot.end);
        stAdapter.saveSettings(ctx);
      } catch {
        center.content = content;
        return false;
      }
      syncHiddenPreset(ctx, view.presetName);
      return true;
    }

    function refreshUniversalAttach({ view, target, ctx }) {
      if (!view?.writable || view.adapter !== 'dual-core' || view.gen < 31) return false;
      const D = DirectorDualCore, v23 = D.normalizeV23Pref(cfg.directorV23);
      const { center, content } = target;
      try {
        const proto = DirectorDualCore.buildSingleProtocolVars(view.mix, view.bubble, view.mode, view.folioLayout || '双格手札', view.gen, v23.carrierTextMap, v23, view.count, view);
        const eggKey = '彩蛋形式与前端互动专规';
        if (view.gen >= 32 && (v23.eggDoubleBack || v23.eggCustomPrompt || /<double_back>|【玩家自定义彩蛋命题/.test(target.slots.get(eggKey)?.value || ''))) {
          const pref = view.egg === '开' ? v23 : null;
          proto[eggKey] = D.buildEggFrontendVars(view.eggMode,view.bubble,view.eggCount,view.polaroidStyle,
            v23.eggAssignMode === 'unified' ? null : v23,cfg.directorEggRotIdx,v23.carrierTextMap,view.gen,pref,view)[eggKey];
        }
        const edits = [];
        for (const k of [D.UNIVERSAL_ATTACH_FIELD, '单格轮换前端附加协议', '多格轮换前端附加协议',eggKey]) {
          const sl = target.slots.get(k);
          if (sl && proto[k] && sl.value !== proto[k]) edits.push({ ...sl, value: proto[k] });
        }
        if (!edits.length) return false;
        let updated = content;
        for (const ed of edits.sort((a, b) => b.start - a.start)) {
          updated = updated.slice(0, ed.start) + ed.value + updated.slice(ed.end);
        }
        center.content = updated;
        stAdapter.saveSettings(ctx);
      } catch {
        center.content = content;
        return false;
      }
      syncHiddenPreset(ctx, view.presetName);
      return true;
    }

    function capture(opts) {
      try {
        let snapshot = locate(opts);
        if (!opts?.skipEditorCheck && !opts?.readonly && refreshLingerieRule(snapshot)) snapshot = locate(opts);
        if (!opts?.skipEditorCheck && !opts?.readonly && refreshUniversalAttach(snapshot)) snapshot = locate(opts);
        const { view } = snapshot;
        if (view.writable) snapshots.set(view, snapshot);
        return view;
      } catch {
        return { profileName: '', presetName: '', connected: false, writable: false, adapter: null,
          schemaWarning: '', canUndo: false, reason: '无法安全读取智绘姬配置，请刷新后重试。' };
      }
    }

    function sameTarget(before, after, crossChat = false) {
      const a = before.target, b = after?.target;
      if (!b || before.entries !== after.entries || before.adapter !== after.adapter || before.preset !== after.preset ||
          (!crossChat && (before.epoch !== after.epoch || before.chat !== after.chat)) || before.linked !== after.linked ||
          before.view.profileName !== after.view.profileName || before.view.presetName !== after.view.presetName) {
        return false;
      }
      const ta = toolEntries(a), tb = toolEntries(b);
      if (ta.length !== tb.length || ta.some((x, i) => x.item !== tb[i].item || x.index !== tb[i].index ||
          x.id !== tb[i].id || x.enabled !== tb[i].enabled || x.content !== tb[i].content)) return false;
      if (before.adapter.id === 'dual-core') {
        return a.center === b.center && a.id === b.id && a.content === b.content && a.gates.length === b.gates.length &&
          a.gates.every((g, i) => g.item === b.gates[i].item && g.id === b.gates[i].id && g.enabled === b.gates[i].enabled);
      }
      const wa = a.watched || [], wb = b.watched || [];
      return wa.length === wb.length && wa.every((w, i) =>
        w.item === wb[i].item && w.id === wb[i].id && w.name === wb[i].name && w.content === wb[i].content && w.enabled === wb[i].enabled);
    }

    function batch(target, payload, adapter, options = {}) {
      if (adapter.id !== 'dual-core') return adapter.planBatch(target, payload);
      const p = { ...payload }, local = {};
      const v23 = DirectorDualCore.normalizeV23Pref(options.v23 ?? cfg.directorV23);
      if (Object.hasOwn(p, 'eggAutoRotate')) {
        local.directorEggAutoRotate = p.eggAutoRotate;
        if (p.eggAutoRotate) {
          const useV23Pool = v23.eggAssignMode === 'rotate' || v23.eggAssignMode === 'pool_shuffle';
          const pool = useV23Pool ? v23.eggPoolCarriers : DirectorDualCore.EGG_ROTATION_POOL;
          const i = options.rotate ? (cfg.directorEggRotIdx + 1) % pool.length :
            cfg.directorEggAutoRotate ? (cfg.directorEggRotIdx % pool.length) : Math.max(0, pool.indexOf(p.eggMode));
          local.directorEggRotIdx = i;
          p.eggMode = pool[i];
        }
      }
      const rotIdx = local.directorEggRotIdx ?? cfg.directorEggRotIdx ?? 0;
      if (Object.hasOwn(p, 'carrierTextMap')) {
        local.directorV23 = DirectorDualCore.normalizeV23Pref({ ...v23, carrierTextMap: p.carrierTextMap });
      }
      return { ...adapter.planBatch(target, p, { ...options, v23: local.directorV23 || v23, rotIdx }), local };
    }
    function preview(view, payload, options = {}) {
      const snap = snapshots.get(view);
      if (!snap) throw new Error(view?.reason || drift);
      const plan = batch(snap.target, payload, snap.adapter, options);
      return { skipped: plan.skipped || [], matched: plan.matched, count: plan.changes.length };
    }
    function applyProfile(profile, options = {}) {
      const flushed = flushDirectorPending();
      const view = flushed?.view || options.view || capture();
      if (flushed && !flushed.ok) return flushed;
      const check = DirectorProfiles.compatibility(profile, view);
      if (!check.ok || (check.skipped.length && !options.allowPartial) ||
          (options.auto && (check.skipped.length || view.repairs || profile.id === 'builtin_spicy'))) {
        return { ...check, ok: false, view, message: check.message || '需要手动确认' };
      }
      const result = commit(view, { kind:'batch', payload:check.payload, label:profile.name, auto:options.auto,
        allowPartial:options.allowPartial, localPrefs:check.localPrefs, previous:DirectorProfiles.current(view).id || '' });
      if (result.ok) DirectorProfiles.select(profile, result.view);
      return result;
    }
    function applyCombo(view, patch, label, opts = {}) {
      const flushed = flushDirectorPending();
      if (flushed && !flushed.ok) return flushed;
      return commit(flushed?.view || view, { kind:'batch', payload:patch, label, ...opts });
    }
    // 一次绑定链只保留第一次进入前的值。切到另一张绑定卡时合并新增差异。
    let binding = null;
    function boundIntact(view) {
      const snap = snapshots.get(view);
      return !!binding && !!snap && sameTarget(binding.after, snap, true) && intact(binding);
    }
    function leaveBinding(view, restore) {
      const rec = binding;
      const valid = boundIntact(view);
      binding = null;
      if (!restore || !rec || !valid) return null;
      return commit(view, { kind:'restore', rec, auto:true, label:'进入绑定卡前的设置' });
    }
    function commit(view, action) {
      const before = snapshots.get(view);
      const current = capture();
      const after = snapshots.get(current);
      const fail = message => ({ ok: false, message, view:current });
      const undoing = action?.kind === 'ctrl-undo';
      const conflict = '设置已有新变化，无法直接撤销';
      if (!before || !after || !sameTarget(before, after)) {
        if (undoing) return fail(conflict);
        if (before && (view.profileName !== current.profileName || view.presetName !== current.presetName)) return fail(drift);
        return fail(!before ? view?.reason || drift : current.connected && !current.writable ? current.reason : drift);
      }
      const continueBinding = action?.rotation && boundIntact(view);
      let plan, previous;
      try {
        if (undoing || action.kind === 'restore') {
          const rec = undoing ? lastUndoMap.get(current.presetName) : action.rec;
          if (!rec || !intact(rec) || !sameTarget(rec.after, after, !undoing)) return fail(conflict);
          previous = rec.previous;
          plan = { changes: rec.changes.map(c => ({ item:c.item, key:c.key, value:c.old })) };
        } else if (action.kind === 'materials' || action.kind === 'batch') {
          const materials = action.kind === 'materials';
          plan = materials ? { changes:[] } : batch(after.target, action.payload, after.adapter, {});
          const prefs = DirectorProfiles.validateLocal(materials ? {materials:!eggCfg.enabled} : action.localPrefs || {});
          if (Object.hasOwn(prefs, 'wardrobeAutoAudition')) Object.assign(prefs, { wardrobeAutoAuditionExplicit:true, wardrobeAutoAuditionPending:false });
          if (Object.hasOwn(prefs, 'wardrobeMinPosts')) prefs.wardrobeMinPostsExplicit = true;
          for (const [k,value] of Object.entries(prefs)) {
            const item = k === 'materials' ? eggCfg : cfg;
            const key = item === eggCfg ? 'enabled' : k;
            if (item[key] !== value) plan.changes.push({item,key,value});
          }
          if (plan.skipped?.length && (!action.allowPartial || action.auto)) return fail(plan.skipped.join('、'));
        } else if (action.kind === 'eggMode' && after.adapter.id === 'dual-core') {
          const auto = action.value === '自动轮抽';
          plan = batch(after.target, { eggAutoRotate:auto, ...(auto ? {} : {eggMode:action.value}) }, after.adapter,
            { rotate:auto && cfg.directorEggAutoRotate,
              v23: auto ? cfg.directorV23 : { ...cfg.directorV23, eggAssignMode: 'unified' } });
        } else if (action.kind === 'v23' && after.adapter.id === 'dual-core') {
          const curV23 = DirectorDualCore.normalizeV23Pref(cfg.directorV23);
          const nextV23 = DirectorDualCore.normalizeV23Pref({ ...curV23, ...(action.patch || {}) });
          const nextRot = action.advanceRot ? ((cfg.directorEggRotIdx || 0) + 1) % Math.max(1, nextV23.eggPoolCarriers.length) : (cfg.directorEggRotIdx || 0);
          const autoRot = nextV23.eggAssignMode === 'rotate' || nextV23.eggAssignMode === 'pool_shuffle';
          const fw = !!action.forceWardrobe || nextV23.peekQuotaMode !== curV23.peekQuotaMode || nextV23.peekExactCount !== curV23.peekExactCount ||
            nextV23.lingerieFlavor !== curV23.lingerieFlavor || nextV23.lingerieCustomText !== curV23.lingerieCustomText;
          const fe = !!action.forceEgg || nextV23.eggDoubleBack !== curV23.eggDoubleBack || nextV23.eggDoubleFlavor !== curV23.eggDoubleFlavor || nextV23.eggCustomPrompt !== curV23.eggCustomPrompt || nextV23.eggAssignMode !== curV23.eggAssignMode || nextV23.eggUnifiedCarrier !== curV23.eggUnifiedCarrier ||
            JSON.stringify(nextV23.eggPoolCarriers) !== JSON.stringify(curV23.eggPoolCarriers) ||
            JSON.stringify(nextV23.eggPerSlotCarriers) !== JSON.stringify(curV23.eggPerSlotCarriers) || !!action.advanceRot;
          const fct = !!action.forceCarrierText || JSON.stringify(nextV23.carrierTextMap || {}) !== JSON.stringify(curV23.carrierTextMap || {});
          const fu = !!action.forceUniversal || ['backCardMode','doubleBackMaxCount','doubleBackFlavor','doubleBackAssignMode','globalAutoCat'].some(k => nextV23[k] !== curV23[k]) || JSON.stringify(nextV23.doubleBackSlots) !== JSON.stringify(curV23.doubleBackSlots) || JSON.stringify(nextV23.globalAutoCats) !== JSON.stringify(curV23.globalAutoCats) || JSON.stringify(nextV23.globalRolledGenres) !== JSON.stringify(curV23.globalRolledGenres) || nextV23.polaroidBackScope !== curV23.polaroidBackScope ||
            nextV23.polaroidBackFlavor !== curV23.polaroidBackFlavor || nextV23.snsAttachmentScope !== curV23.snsAttachmentScope;
          let nextPayload = action.payload;
          if (nextV23.globalAutoCat && nextV23.doubleBackAssignMode === 'unified' && nextV23.backCardMode === 'double' && after.target.state.gen >= 34) {
            const needK = Math.min(nextV23.doubleBackMaxCount, DirectorDualCore.computeCleanSingleSlotBounds(after.target.state.count, after.target.state.mode, after.target.state.mix, after.target.state.gen).maxClean);
            const curGenre = nextPayload?.spicyGenre || after.target.state.spicyGenre || '';
            const curCat = DirectorDualCore.DOUJIN_THEME_CAT_MAP.get(curGenre);
            const curMatchesPool = Boolean(curCat) && (nextV23.globalAutoCat === 'all' || (nextV23.globalAutoCat === 'custom' ? nextV23.globalAutoCats.includes(curCat) : nextV23.globalAutoCat === curCat));
            const seedList = nextV23.globalRolledGenres.length ? nextV23.globalRolledGenres.slice() : (curMatchesPool ? [curGenre] : []);
            if (needK > seedList.length) {
              const bags = {};
              for (const [k, a] of Object.entries(nextV23.doujinShuffleBags)) bags[k] = a.slice();
              const used = new Set(seedList), usedCats = new Set(seedList.map(g => DirectorDualCore.DOUJIN_THEME_CAT_MAP.get(g)).filter(Boolean));
              const extra = DirectorDualCore.rollUnifiedDoubleBackGenres(nextV23, needK - seedList.length, bags, seedList, Math.random, used, usedCats);
              if (extra.length) {
                nextV23.globalRolledGenres = [...seedList, ...extra];
                nextV23.doujinShuffleBags = bags;
                if (!nextPayload?.spicyGenre && nextV23.globalRolledGenres[0] !== after.target.state.spicyGenre) {
                  nextPayload = { ...(nextPayload || {}), spicyGenre: nextV23.globalRolledGenres[0] };
                }
              }
            }
          }
          plan = after.adapter.plan(after.target, { kind: 'v23', payload: nextPayload, v23: nextV23, forceWardrobe: fw, forceEgg: fe, forceCarrierText: fct, forceUniversal: fu, rotIdx: nextRot });
          plan.local = { ...(plan.local || {}), directorV23: nextV23, directorEggAutoRotate: autoRot, directorEggRotIdx: nextRot };
        } else {
          const curV23 = after.adapter.id === 'dual-core' ? DirectorDualCore.normalizeV23Pref(cfg.directorV23) : null;
          let clampedV23 = (curV23 && action.kind === 'count' && curV23.peekQuotaMode === 'exact' && Number.isInteger(action.value) && curV23.peekExactCount > action.value)
            ? { ...curV23, peekExactCount: Math.max(1, action.value) } : curV23;
          if (clampedV23 && action.kind === 'spicyGenre' && clampedV23.globalAutoCat) {
            clampedV23 = { ...clampedV23, globalAutoCat: '', globalRolledGenres: [] };
          } else if (clampedV23 && action.kind === 'count' && Number.isInteger(action.value) && clampedV23.globalAutoCat && clampedV23.doubleBackAssignMode === 'unified' && clampedV23.backCardMode === 'double' && after.target.state.gen >= 34) {
            const needK = Math.min(clampedV23.doubleBackMaxCount, DirectorDualCore.computeCleanSingleSlotBounds(action.value, after.target.state.mode, after.target.state.mix, after.target.state.gen).maxClean);
            if (needK > clampedV23.globalRolledGenres.length) {
              const bags = {};
              for (const [k, a] of Object.entries(clampedV23.doujinShuffleBags)) bags[k] = a.slice();
              const used = new Set(clampedV23.globalRolledGenres), usedCats = new Set(clampedV23.globalRolledGenres.map(g => DirectorDualCore.DOUJIN_THEME_CAT_MAP.get(g)).filter(Boolean));
              const extra = DirectorDualCore.rollUnifiedDoubleBackGenres(clampedV23, needK - clampedV23.globalRolledGenres.length, bags, clampedV23.globalRolledGenres, Math.random, used, usedCats);
              if (extra.length) clampedV23 = { ...clampedV23, globalRolledGenres: [...clampedV23.globalRolledGenres, ...extra], doujinShuffleBags: bags };
            }
          }
          plan = after.adapter.plan(after.target, { ...action, v23: clampedV23, rotIdx: cfg.directorEggRotIdx || 0 });
          if (clampedV23 && clampedV23 !== curV23) plan.local = { ...(plan.local || {}), directorV23: clampedV23 };
        }
      } catch (err) { return fail(err.message); }

      const { changes, mix, recordOriginal, records = [], local = {} } = plan;
      if (mix) local.directorMix = { presetName:current.presetName, mix };
      for (const [key,value] of Object.entries(local)) {
        if (JSON.stringify(cfg[key]) !== JSON.stringify(value)) changes.push({item:cfg,key,value});
      }
      const hostChanged = changes.some(c => c.item !== cfg && c.item !== eggCfg);
      const materialsChanged = changes.some(c => c.item === eggCfg);
      const wardrobeChanged = changes.some(c => c.item === cfg && c.key.startsWith('wardrobe'));
      const undo = [];
      try {
        if (changes.some(({item,key}) => {
          const desc = Object.getOwnPropertyDescriptor(item, key);
          return (item === cfg || item === eggCfg) ? Boolean(desc && !desc.writable) : !desc?.writable;
        })) return fail('智绘姬预设包含只读字段，未做修改。');
        for (const {item,key,value} of changes) {
          undo.push({ item, key, old:item[key], applied:value });
          item[key] = value;
        }
        if (hostChanged) {
          stAdapter.saveSettings(after.ctx);
          syncHiddenPreset(after.ctx, current.presetName);
        }
      } catch {
        for (const {item,key,old} of undo.reverse()) { try { item[key] = old; } catch {} }
        return fail('酒馆未能应用修改，请检查后刷新。');
      }
      if (recordOriginal) records.push(recordOriginal);
      for (const {key,value} of records)
        if (!Object.hasOwn(cfg.directorOriginals,key)) cfg.directorOriginals = { ...cfg.directorOriginals, [key]:value };
      const saved = (!records.length && !materialsChanged && !changes.some(c => c.item === cfg)) ||
        DirectorProfiles.persist(materialsChanged);
      const next = capture();
      const post = snapshots.get(next);
      const label = action.label || DirectorFeatures.actionLabel(action, next);
      if (undoing || undo.length) lastUndoMap.clear();
      if (undoing) {
        next.canUndo = false;
        next.undoLabel = '';
        if (previous !== undefined) DirectorProfiles.select(DirectorProfiles.get(previous), next);
      }
      if (!undoing && undo.length && post) {
        lastUndoMap.set(current.presetName, { after:post, changes:undo, label, previous:action.previous });
        next.canUndo = true;
        next.undoLabel = label;
      }
      if (((action.auto && action.kind === 'batch') || continueBinding) && post) {
        const merged = binding?.changes.slice() || [];
        for (const c of undo) {
          const i = merged.findIndex(b => b.item === c.item && b.key === c.key);
          if (i < 0) merged.push(c);
          else merged[i] = { ...c, old:merged[i].old };
        }
        binding = { after:post, changes:merged.filter(c => c.old !== c.applied) };
      } else if (!action.auto && !action.rotation && (undo.length || action.kind === 'batch')) DirectorProfiles.manual();
      const eggCount = v => v.eggCount ?? v.controls?.find(c => c.isEggCount)?.value;
      const modeChanged = current.wardrobeMode !== next.wardrobeMode || action?.kind === 'wardrobeMode' || (action?.kind === 'batch' && Object.hasOwn(action.payload || {}, 'wardrobeMode'));
      const genderChanged = current.wardrobeGender !== next.wardrobeGender || action?.kind === 'wardrobeGender';
      const wardrobe = wardrobeChanged || modeChanged || genderChanged;
      if ((modeChanged || genderChanged) && !action?.fromWardrobeUi && typeof WardrobeCasting !== 'undefined') {
        WardrobeCasting.syncChatGlobalFromPreset({
          ...(modeChanged ? { wardrobeMode: next.wardrobeMode } : {}),
          ...(genderChanged ? { wardrobeGender: next.wardrobeGender } : {}),
        }).then(() => {
          try { WardrobeUI.syncStatusEntry(); } catch {}
          try { if (typeof directorPanel !== 'undefined') directorPanel?.refresh?.(); } catch {}
        }).catch(() => {});
      }
      if (wardrobe) WardrobeUI.syncStatusEntry();
      // 素材开关变化触发的同步会按最终数量准备彩蛋，无需再抽一次。
      if (materialsChanged || wardrobe) scheduleSync(80, materialsChanged ? '图鉴彩蛋素材切换' : '服装演出切换', materialsChanged);
      if (!materialsChanged && (eggCount(current) !== eggCount(next) || (current.egg !== '开' && next.egg === '开'))) eggSyncWithPresetCount().catch(() => {});
      if (undo.length) snapshots.delete(view);
      const message = !saved ? DirectorProfiles.storageWarning : undoing ? '已撤销上次修改 · 下次生图生效' :
        undo.length ? '已应用 · 下次生图生效' : '当前配置已就绪';
      return { ok:true, message, view:next, saved, changed:!!undo.length };
    }
    function getPresetEggCount() {
      const v = capture();
      if (!v || !v.connected) return null;
      if (v.adapter === 'dual-core') {
        return Number.isInteger(v.eggCount) && v.eggCount >= 1 && v.eggCount <= 5 ? v.eggCount : null;
      }
      if (Array.isArray(v.controls)) {
        const c = v.controls.find(x => x && x.kind === 'count' && x.isEggCount);
        if (c) {
          const m = String(c.value || '').trim().match(/^(\d+)/);
          if (m) {
            const n = parseInt(m[1], 10);
            if (n >= 1 && n <= 5) return n;
          }
        }
      }
      return null;
    }
    function rotateEggFrontendIfAuto() {
      const rawV23 = cfg?.directorV23;
      const hasV23Auto = Boolean(rawV23 && (rawV23.eggAssignMode === 'rotate' || rawV23.eggAssignMode === 'pool_shuffle'));
      const mayDbAuto = Boolean(rawV23 && (rawV23.globalAutoCat || (Array.isArray(rawV23.doubleBackSlots) && rawV23.doubleBackSlots.some(s => s?.autoCat))));
      if (!cfg?.directorEggAutoRotate && !hasV23Auto && !mayDbAuto) return null;
      let v = capture();
      if (!v || !v.connected || !v.writable || v.adapter !== 'dual-core') return null;
      const cap = DirectorDualCore.capabilities(v.gen);
      const eggActive = (Boolean(cfg?.directorEggAutoRotate) || hasV23Auto) && v.egg === '开' && cap.eggInteract;
      let nextPicked = null, didChange = false;
      if (eggActive && !hasV23Auto) {
        const r1 = commit(v, { kind:'eggMode', value:'自动轮抽', rotation:true });
        if (r1.ok) {
          didChange = true;
          nextPicked = DirectorDualCore.EGG_ROTATION_POOL[(cfg.directorEggRotIdx || 0) % DirectorDualCore.EGG_ROTATION_POOL.length];
          v = r1.view || capture();
        }
      }
      const curV23 = (hasV23Auto || mayDbAuto) ? DirectorDualCore.normalizeV23Pref(cfg.directorV23) : null;
      const dbRoll = (mayDbAuto && v.gen >= 34 && curV23) ? DirectorDualCore.advanceDoubleBackAutoRoll(curV23, v) : null;
      if ((eggActive && hasV23Auto) || dbRoll) {
        const patch = dbRoll ? { doubleBackSlots: dbRoll.nextV23.doubleBackSlots, globalRolledGenres: dbRoll.nextV23.globalRolledGenres, doujinShuffleBags: dbRoll.nextV23.doujinShuffleBags } : {};
        const payload = (dbRoll && dbRoll.globalRolled) ? { spicyGenre: dbRoll.nextSpicyGenre } : undefined;
        const res = commit(v, { kind: 'v23', patch, payload, advanceRot: eggActive && hasV23Auto, forceEgg: (eggActive && hasV23Auto) || Boolean(dbRoll && dbRoll.globalRolled && curV23.eggDoubleBack), forceUniversal: Boolean(dbRoll), rotation: true });
        if (res.ok) {
          didChange = true;
          if (eggActive && hasV23Auto) {
            const pool = curV23.eggPoolCarriers;
            nextPicked = pool[(cfg.directorEggRotIdx || 0) % pool.length];
          } else if (dbRoll) {
            nextPicked = dbRoll.globalRolled ? dbRoll.nextSpicyGenre : (dbRoll.nextV23.doubleBackSlots.find(s => s?.autoCat)?.genre || null);
          }
        }
      }
      if (didChange && typeof renderDirectorTab === 'function') {
        try { renderDirectorTab(); } catch {}
      }
      return nextPicked;
    }
    function getWardrobeSettings() {
      const view = capture();
      return view.connected && view.wardrobeMode
        ? { wardrobeMode: view.wardrobeMode, wardrobeGender: view.wardrobeGender || '仅女角' }
        : { wardrobeMode: '原装', wardrobeGender: '仅女角' };
    }
    let genCache = null;
    function getPresetGen() {
      const ctx = stAdapter.getContext();
      const settings = ctx?.extensionSettings?.['st-chatu8'];
      const presetName = text(settings?.llm_request_type_configs?.image_gen?.context_profile);
      const entries = presetName ? own(settings?.test_context_profiles, presetName)?.entries : null;
      if (!Array.isArray(entries)) return 0;
      if (genCache && genCache.presetName === presetName && genCache.entries === entries && genCache.len === entries.length &&
          (!genCache.center || genCache.center.content === genCache.content)) {
        return genCache.gen;
      }
      const center = entries.find(e => e && typeof e.content === 'string' &&
        (e.id === 'entry_ide_config_center' || (e.content.includes('{@' + 'setvar::引擎::') && e.content.includes('{@' + 'setvar::彩蛋开关::'))));
      const content = center?.content || '';
      const m = content.match(/pri双核全体验\s*(\d+)\b/);
      let gen = m ? parseInt(m[1], 10) : 0;
      if (!gen && content.includes('{@' + 'setvar::服装演出模式::')) gen = 19;
      if (!gen && center) gen = capture()?.gen || 0;
      genCache = { presetName, entries, len: entries.length, center, content, gen };
      return gen;
    }
    function isCurrent(view) {
      const before = snapshots.get(view);
      return !!before && sameTarget(before,snapshots.get(capture()));
    }
    return { capture, isCurrent, commit, applyMutation:commit, preview, applyProfile, applyCombo, boundIntact, leaveBinding,
      getWardrobeSettings, getPresetEggCount, getPresetGen, rotateEggFrontendIfAuto };
  })();
