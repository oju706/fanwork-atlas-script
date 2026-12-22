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

    // 有门控痕迹或双核 14 配置中心特征时由双核适配器负责完整性检查，失败后不得降级套用其它写入规则。
    const dualCoreAdapter = {
      id: 'dual-core',
      matches: entries => entries.some(e =>
        (typeof e?.id === 'string' && e.id.startsWith('zhjgate__')) ||
        (typeof e?.content === 'string' && e.content.includes('{@' + 'setvar::拍立得风味档位::') && e.content.includes('{@' + 'setvar::引擎::'))
      ),
      inspect: DirectorDualCore.inspect,
      plan: DirectorDualCore.plan,
    };

    function hasReadOnlyTarget(adapterId, target) {
      if (adapterId === 'dual-core') {
        return !Object.getOwnPropertyDescriptor(target.center, 'content')?.writable ||
          target.gates.some(g => !Object.getOwnPropertyDescriptor(g.item, 'enabled')?.writable);
      }
      for (const c of target.controls || []) {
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

    function canUndoPreset(presetName, entries) {
      const rec = lastUndoMap.get(presetName);
      if (!rec || rec.entries !== entries || !rec.changes.length) return false;
      return rec.changes.every(c => entries.includes(c.item) && c.item[c.key] === c.applied);
    }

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
      const canUndo = adapter.id !== 'dual-core' && !reason && canUndoPreset(presetName, entries);
      const view = {
        ...base, ...target.state, adapter: adapter.id, connected: true,
        writable: !reason, reason, schemaWarning, canUndo,
      };
      return { view, ctx, entries, target, adapter };
    }

    function capture(opts) {
      try {
        const snapshot = locate(opts);
        const { view } = snapshot;
        if (view.writable) snapshots.set(view, snapshot);
        return view;
      } catch {
        return { profileName: '', presetName: '', connected: false, writable: false, adapter: null,
          schemaWarning: '', canUndo: false, reason: '无法安全读取智绘姬配置，请刷新后重试。' };
      }
    }

    function sameTarget(before, after) {
      const a = before.target, b = after?.target;
      if (!b || before.entries !== after.entries || before.adapter !== after.adapter ||
          before.view.profileName !== after.view.profileName || before.view.presetName !== after.view.presetName) {
        return false;
      }
      if (before.adapter.id === 'dual-core') {
        return a.center === b.center && a.id === b.id && a.content === b.content && a.gates.length === b.gates.length &&
          a.gates.every((g, i) => g.item === b.gates[i].item && g.id === b.gates[i].id && g.enabled === b.gates[i].enabled);
      }
      const wa = a.watched || [], wb = b.watched || [];
      return wa.length === wb.length && wa.every((w, i) =>
        w.item === wb[i].item && w.id === wb[i].id && w.content === wb[i].content && w.enabled === wb[i].enabled);
    }

    function commit(view, action) {
      const before = snapshots.get(view);
      const current = capture();
      const after = snapshots.get(current);
      const fail = message => ({ ok: false, message, view: current });
      if (!before) return fail(view?.reason || drift);
      if (view.profileName !== current.profileName || view.presetName !== current.presetName) return fail(drift);
      if (!current.writable) return fail(current.connected ? current.reason : drift);
      if (!sameTarget(before, after)) return fail(drift);

      let plan;
      let isUndoAction = false;
      if (action?.kind === 'ctrl-undo' && after.adapter.id !== 'dual-core') {
        if (!canUndoPreset(current.presetName, after.entries)) return fail(drift);
        const rec = lastUndoMap.get(current.presetName);
        plan = { changes: rec.changes.map(c => ({ item: c.item, key: c.key, value: c.old })) };
        isUndoAction = true;
      } else {
        try { plan = after.adapter.plan(after.target, action); }
        catch (err) { return fail(err.message); }
      }

      const { changes, mix, recordOriginal, undoable } = plan;
      // 在第一次赋值前检查整批字段，异常时按相反顺序撤回，避免出现只改了一半的互斥组。
      const undo = [];
      try {
        if (changes.some(({ item, key }) => !Object.getOwnPropertyDescriptor(item, key)?.writable)) {
          return fail('智绘姬预设包含只读字段，未做修改。');
        }
        for (const { item, key, value } of changes) {
          undo.push({ item, key, old: item[key], applied: value });
          item[key] = value;
        }
        if (changes.length) stAdapter.saveSettings(after.ctx);
      } catch {
        for (const { item, key, old } of undo.reverse()) {
          try { item[key] = old; } catch {}
        }
        return { ok: false, message: '酒馆未能应用修改，请检查后刷新。', view: capture() };
      }

      if (isUndoAction) {
        lastUndoMap.delete(current.presetName);
      } else if (undoable && undo.length) {
        lastUndoMap.set(current.presetName, { entries: after.entries, changes: undo });
      }
      if (recordOriginal && (recordOriginal.key || current.presetName)) {
        const origKey = recordOriginal.key || current.presetName;
        if (!cfg.directorOriginals || typeof cfg.directorOriginals !== 'object' || Array.isArray(cfg.directorOriginals)) {
          cfg.directorOriginals = {};
        }
        if (!Object.prototype.hasOwnProperty.call(cfg.directorOriginals, origKey)) {
          cfg.directorOriginals[origKey] = recordOriginal.value;
          saveCfgDebounced();
        }
      }
      if (mix) {
        cfg.directorMix = { presetName: current.presetName, mix };
        saveCfgDebounced();
      }
      snapshots.delete(view);
      if (changes.length && ['wardrobeMode', 'wardrobeGender', 'ctrl-wardrobe-mode', 'ctrl-wardrobe-gender', 'ctrl-undo'].includes(action?.kind)) {
        scheduleSync(80, '服装演出切换', false);
      }
      const okMsg = isUndoAction
        ? '已撤销上次修改 · 下次生图生效'
        : (changes.length ? '已应用 · 下次生图生效' : '当前配置已就绪');
      return { ok: true, message: okMsg, view: capture({ skipEditorCheck: true }) };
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
      if (!cfg?.directorEggAutoRotate) return null;
      const v = capture();
      if (!v || !v.connected || !v.writable || v.adapter !== 'dual-core' || v.egg !== '开') return null;
      const cap = DirectorDualCore.capabilities(v.gen);
      if (!cap.eggInteract) return null;
      const pool = DirectorDualCore.EGG_ROTATION_POOL;
      cfg.directorEggRotIdx = ((cfg.directorEggRotIdx || 0) + 1) % pool.length;
      saveCfgDebounced();
      const nextPicked = pool[cfg.directorEggRotIdx];
      const res = commit(v, { kind: 'eggMode', value: nextPicked });
      if (res.ok && typeof renderDirectorTab === 'function') {
        try { renderDirectorTab(); } catch {}
      }
      return res.ok ? nextPicked : null;
    }
    function getWardrobeSettings() {
      const view = capture();
      return view.connected && view.wardrobeMode
        ? { wardrobeMode: view.wardrobeMode, wardrobeGender: view.wardrobeGender || '仅女角' }
        : { wardrobeMode: '原装', wardrobeGender: '仅女角' };
    }
    return { capture, commit, applyMutation: commit, getWardrobeSettings, getPresetEggCount, rotateEggFrontendIfAuto };
  })();
