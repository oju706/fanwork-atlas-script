  // 仅定位 image_gen 运行配置。快照保留在桥内，UI 只持有展示值和一次操作所需的凭证。
  const DirectorBridge = (() => {
    const snapshots = new WeakMap();
    const drift = '智绘姬配置已变化，已刷新当前预设';
    const unsupported = '当前为非双核预设（通用精简适配将在下一阶段开放）';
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

    // 有门控痕迹时由双核适配器负责完整性检查，失败后不得降级套用其它写入规则。
    const adapters = [{
      id: 'dual-core',
      matches: entries => entries.some(e => typeof e?.id === 'string' && e.id.startsWith('zhjgate__')),
      inspect: DirectorDualCore.inspect,
      plan: DirectorDualCore.plan,
    }];

    function locate() {
      const ctx = stAdapter.getContext();
      const settings = ctx?.extensionSettings?.['st-chatu8'];
      const profileName = text(settings?.current_llm_request_type_profile);
      const configs = settings?.llm_request_type_configs;
      const presetName = text(configs?.image_gen?.context_profile);
      const saved = own(settings?.llm_request_type_profiles, profileName)?.image_gen?.context_profile;
      const base = { profileName, presetName, temporary: typeof saved === 'string' && saved !== presetName,
        connected: false, writable: false, adapter: null };
      const locked = reason => ({ view: { ...base, reason } });
      if (!settings) return locked('尚未检测到智绘姬。启用后，请在这里刷新。');
      if (!presetName.trim()) return locked('请先在智绘姬为正文生图选择预设。');
      const entries = own(settings.test_context_profiles, presetName)?.entries;
      if (!Array.isArray(entries)) return locked('未找到当前正文生图预设的条目，请检查智绘姬配置。');
      const adapter = adapters.find(a => a.matches(entries));
      if (!adapter) return locked(unsupported);
      const pref = cfg.directorMix?.presetName === presetName ? cfg.directorMix.mix : null;
      const target = adapter.inspect(entries, pref);
      if (target.error) return locked(target.error);
      const shared = Object.keys(configs).filter(key => key !== 'image_gen' && configs[key]?.context_profile === presetName);
      let reason = '';
      if (moyutaiRuntime.sandboxBorrowed) reason = '摸鱼台正在借用智绘姬参数，请等待恢复后刷新。';
      else if (editorBusy(settings, presetName)) reason = '智绘姬正在编辑该预设，请完成编辑并关闭编辑器后刷新。';
      else if (shared.length) reason = '正文生图与 ' + shared.join('、') + ' 共用同一预设。请先在智绘姬为正文生图选择独立预设。';
      else if (!Object.getOwnPropertyDescriptor(target.center, 'content')?.writable ||
               target.gates.some(g => !Object.getOwnPropertyDescriptor(g.item, 'enabled')?.writable)) {
        reason = '智绘姬预设包含只读字段，未做修改。';
      } else if (!stAdapter.canSaveSettings(ctx)) reason = '酒馆保存接口暂不可用，请稍后刷新。';
      const view = { ...base, ...target.state, adapter: adapter.id, connected: true, writable: !reason, reason };
      return { view, ctx, entries, target, adapter };
    }

    function capture() {
      try {
        const snapshot = locate();
        const { view } = snapshot;
        if (view.writable) snapshots.set(view, snapshot);
        return view;
      } catch {
        return { profileName: '', presetName: '', connected: false, writable: false, reason: '无法安全读取智绘姬配置，请刷新后重试。' };
      }
    }

    function sameTarget(before, after) {
      const a = before.target, b = after?.target;
      return !!b && before.entries === after.entries && before.adapter === after.adapter &&
        before.view.profileName === after.view.profileName && before.view.presetName === after.view.presetName &&
        a.center === b.center && a.id === b.id && a.content === b.content && a.gates.length === b.gates.length &&
        a.gates.every((g, i) => g.item === b.gates[i].item && g.id === b.gates[i].id && g.enabled === b.gates[i].enabled);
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
      try { plan = after.adapter.plan(after.target, action); }
      catch (err) { return fail(err.message); }
      const { changes, mix } = plan;
      // 在第一次赋值前检查整批字段，异常时按相反顺序撤回，避免出现只改了一半的互斥组。
      const undo = [];
      try {
        if (changes.some(({ item, key }) => !Object.getOwnPropertyDescriptor(item, key)?.writable)) {
          return fail('智绘姬预设包含只读字段，未做修改。');
        }
        for (const { item, key, value } of changes) {
          undo.push({ item, key, old: item[key] });
          item[key] = value;
        }
        if (changes.length) stAdapter.saveSettings(after.ctx);
      } catch {
        for (const { item, key, old } of undo.reverse()) {
          try { item[key] = old; } catch {}
        }
        return { ok: false, message: '酒馆未能应用修改，请检查后刷新。', view: capture() };
      }
      if (mix) {
        cfg.directorMix = { presetName: current.presetName, mix };
        saveCfgDebounced();
      }
      snapshots.delete(view);
      return { ok: true, message: changes.length ? '已应用 · 下次生图生效' : '当前配置已就绪', view: capture() };
    }
    return { capture, commit };
  })();
