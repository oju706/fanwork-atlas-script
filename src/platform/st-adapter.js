  // 宿主边界。按方法选择实现，避免 JSR 只提供部分 API 时整套降级。
  function createSTAdapter({
    target = 'jsr', root = globalThis, host = root.window || root,
    worldInfoUrl = () => null, importModule = (url) => import(url),
  } = {}) {
    const scopes = new Set([root, root.window, host]);
    try { scopes.add(root.window?.parent); } catch {}
    const stops = new Set();
    const bookMetadata = new Map();
    const refreshedBooks = new Set();
    let worldModule;
    let loading;

    function getContext() {
      for (const scope of scopes) {
        try {
          const ctx = scope?.SillyTavern?.getContext?.();
          if (ctx) return ctx;
        } catch {}
      }
      return null;
    }

    function helper(name) {
      if (target !== 'jsr') return;
      for (const scope of scopes) {
        try {
          for (const api of [scope, scope?.TavernHelper]) {
            const value = api?.[name];
            if (typeof value === 'function') return value.bind(api);
            if ((name === 'tavern_events' || name === 'builtin') && value && typeof value === 'object') return value;
          }
        } catch {}
      }
    }

    // 模块命名空间保留为活引用。ST 修改选择时可能直接替换 selected_world_info 数组。
    async function loadModule() {
      try {
        const url = worldInfoUrl();
        if (url) return await importModule(url);
      } catch {}
      return importModule('/scripts/world-info.js');
    }

    async function ensureWorldInfoModule(required = ['loadWorldInfo', 'saveWorldInfo'], optional = []) {
      const ctx = getContext() || {};
      const missing = (key) => typeof ctx[key] !== 'function';
      if (!worldModule && (required.some(missing) || optional.some(missing))) {
        loading ||= loadModule();
        try { worldModule = await loading; }
        catch (err) {
          // 可选编辑器/列表接口缺失不能阻断已有的原生保存能力。
          if (required.some(missing)) throw err;
        }
        finally { loading = null; }
      }
      const api = {};
      for (const key of ['loadWorldInfo', 'saveWorldInfo', 'updateWorldInfoList', 'reloadWorldInfoEditor', 'getWorldInfoNames']) {
        const owner = typeof ctx[key] === 'function' ? ctx : worldModule;
        const fn = owner?.[key] ?? (key === 'reloadWorldInfoEditor' ? owner?.reloadEditor : null);
        if (typeof fn === 'function') api[key] = fn.bind(owner);
      }
      for (const key of required) {
        if (!api[key]) throw new Error('当前酒馆缺少世界书接口 ' + key);
      }
      return api;
    }

    function optionName(option) {
      // 原生 select 的 value 是 world_names 索引，显示文本才是书名。
      return String(option.textContent || option.text || option.label || option.value || '').trim();
    }
    function getGlobalWorldbookNames(ctx = getContext()) {
      const names = [helper('getGlobalWorldbookNames')?.(), ctx?.selected_world_info, ctx?.world_info?.selected_world_info,
        worldModule?.selected_world_info, host.selected_world_info, root.selected_world_info].find(Array.isArray);
      if (Array.isArray(names)) return names.slice();
      return Array.from(host.document?.querySelectorAll?.('#world_info option:checked') || [], optionName).filter(Boolean);
    }
    function canRebindGlobalWorldbooks() {
      return Boolean(helper('rebindGlobalWorldbooks') || host.document?.getElementById?.('world_info')?.options);
    }
    async function rebindGlobalWorldbooks(names) {
      const bind = helper('rebindGlobalWorldbooks');
      if (bind) return bind(names);
      const select = host.document?.getElementById?.('world_info');
      const options = Array.from(select?.options || []);
      const wanted = new Set(names);
      if (!select || names.some((name) => !options.some((o) => optionName(o) === name))) {
        throw new Error('酒馆世界书列表尚未就绪');
      }
      for (const option of options) option.selected = wanted.has(optionName(option));
      select.dispatchEvent(new host.Event('change', { bubbles: true }));
    }

    function getChatWorldbookName(ctx = getContext()) {
      return helper('getChatWorldbookName')?.('current') || ctx?.chatMetadata?.world || ctx?.chat_metadata?.world
        || ctx?.chatMetadata?.world_info || ctx?.chat_metadata?.world_info || '';
    }
    function getCharWorldbookNames(ctx = getContext()) {
      const read = helper('getCharWorldbookNames');
      if (read) return read('current');
      const chars = ctx?.characters || [];
      let current = [chars[ctx?.characterId]];
      if (ctx?.groupId != null && ctx.characterId === undefined) {
        const group = ctx.groups?.find((g) => String(g.id) === String(ctx.groupId));
        const byAvatar = new Map(Array.from(chars, (char) => [char?.avatar, char]));
        current = (group?.members || []).map((member) => byAvatar.get(member?.avatar ?? member));
      }
      const settingsLore = ctx?.extensionSettings?.world_info?.charLore;
      const lore = settingsLore ?? ctx?.world_info?.charLore ?? worldModule?.world_info?.charLore;
      const books = new Set();
      const add = (name) => { if (typeof name === 'string' && name.trim()) books.add(name.trim()); };
      let primary = null;
      for (const char of current) {
        if (!char) continue;
        const main = char.data?.extensions?.world;
        if (typeof main === 'string' && main.trim()) {
          primary ||= main.trim();
          add(main);
        }
        if (!char.avatar || !lore) continue;
        const find = (avatar) => Array.isArray(lore)
          ? lore.find((row) => row?.name === avatar || row?.avatar === avatar)
          : (Object.hasOwn(lore, avatar) ? lore[avatar] : null);
        // 扩展设置严格按头像文件名匹配。旧版原生 world_info 可能以去扩展名的文件名存储。
        const row = find(char.avatar) || (settingsLore == null && find(char.avatar.replace(/\.[^./]+$/, '')));
        const extras = row?.extraBooks;
        if (Array.isArray(extras)) extras.forEach(add);
      }
      add(getChatWorldbookName(ctx));
      books.delete(primary);
      return { primary, additional: [...books] };
    }

    const positions = ['before_character_definition', 'after_character_definition', 'before_author_note',
      'after_author_note', 'at_depth', 'before_example_messages', 'after_example_messages', 'outlet'];
    const roles = ['system', 'user', 'assistant'];
    const logic = ['and_any', 'not_all', 'not_any', 'and_all'];
    const list = (v) => Array.isArray(v) ? v.slice() : [];
    function fromNative(raw, uid) {
      const keys = list(raw.key ?? raw.keys);
      const secondaryKeys = list(raw.keysecondary ?? raw.secondaryKeys);
      const pos = raw.position;
      const order = raw.order ?? pos?.order ?? 100;
      const depth = raw.depth ?? pos?.depth ?? 4;
      const role = raw.role ?? pos?.role ?? 0;
      return {
        uid: raw.uid ?? Number(uid), name: raw.comment ?? raw.name ?? '', content: raw.content ?? '',
        enabled: !raw.disable, constant: Boolean(raw.constant), selective: Boolean(raw.selective),
        keys, secondaryKeys, order, depth, outletName: raw.outletName ?? pos?.outletName ?? '',
        position: { type: pos?.type ?? positions[pos] ?? pos ?? positions[0], role: roles[role] ?? role, order, depth },
        strategy: {
          type: raw.constant ? 'constant' : 'selective', keys,
          keys_secondary: { keys: secondaryKeys, logic: logic[raw.selectiveLogic] ?? logic[0] },
          scan_depth: raw.scanDepth ?? 'same_as_global',
        },
        probability: raw.probability ?? 100,
        recursion: { prevent_incoming: !!raw.excludeRecursion, prevent_outgoing: !!raw.preventRecursion, delay_until: raw.delayUntilRecursion || null },
        effect: { sticky: raw.sticky ?? null, cooldown: raw.cooldown ?? null, delay: raw.delay ?? null },
        _raw: raw,
      };
    }

    function toNative(item, index) {
      const raw = item._raw;
      const uid = item.uid ?? raw?.uid ?? index;
      const before = raw && fromNative(raw, uid);
      const out = { ...raw, uid, disable: !item.enabled };
      const pos = item.position;
      const strategy = item.strategy;
      // 兼容扁平字段和助手的嵌套字段。未改动的原生值（包括缺省字段与未知枚举）逐字保留。
      const same = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]));
      const choose = (key, nested) => item[key] !== undefined && !same(item[key], before?.[key]) ? item[key] : nested ?? item[key];
      const set = (key, value, old, convert = (v) => v) => {
        if (value !== undefined && (!before || !same(value, old))) out[key] = convert(value);
      };
      const enumValue = (choices) => (value) => choices.includes(value) ? choices.indexOf(value) : value;
      set('comment', item.name, before?.name);
      set('content', item.content, before?.content);
      set('key', choose('keys', strategy?.keys), before?.keys);
      set('keysecondary', choose('secondaryKeys', strategy?.keys_secondary?.keys), before?.secondaryKeys);
      set('selectiveLogic', strategy?.keys_secondary?.logic, before?.strategy.keys_secondary.logic, enumValue(logic));
      set('constant', choose('constant', strategy && strategy.type === 'constant'), before?.constant);
      set('selective', item.selective ?? (strategy && strategy.type === 'selective'), before?.selective);
      set('scanDepth', strategy?.scan_depth, before?.strategy.scan_depth, (v) => v === 'same_as_global' ? null : v);
      set('position', pos?.type ?? pos, before?.position.type, enumValue(positions));
      set('role', pos?.role, before?.position.role, enumValue(roles));
      set('order', choose('order', pos?.order), before?.order);
      set('depth', choose('depth', pos?.depth), before?.depth);
      set('outletName', item.outletName ?? pos?.outletName, before?.outletName);
      set('probability', item.probability, before?.probability);
      set('excludeRecursion', item.recursion?.prevent_incoming, before?.recursion.prevent_incoming);
      set('preventRecursion', item.recursion?.prevent_outgoing, before?.recursion.prevent_outgoing);
      set('delayUntilRecursion', item.recursion?.delay_until, before?.recursion.delay_until, (v) => v ?? false);
      for (const key of ['sticky', 'cooldown', 'delay']) set(key, item.effect?.[key], before?.effect[key]);
      if (!raw) return { key: [], keysecondary: [], comment: '', content: '', position: 0, order: 100, depth: 4,
        constant: false, selective: false, selectiveLogic: 0, useProbability: true, probability: 100, ...out };
      return out;
    }

    async function getWorldbook(name) {
      const read = helper('getWorldbook');
      if (read) return read(name);
      const api = await ensureWorldInfoModule(['loadWorldInfo']);
      const data = await api.loadWorldInfo(name);
      if (!data?.entries) return [];
      const { entries, ...metadata } = data;
      bookMetadata.set(name, metadata);
      return Object.entries(entries).map(([uid, raw]) => fromNative(raw, uid));
    }

    async function saveNativeBook(name, items, upsert, options) {
      if (!Array.isArray(items)) throw new TypeError('世界书条目必须为数组');
      const skipRender = options?.render === 'none';
      const optional = upsert
        ? (skipRender ? ['updateWorldInfoList'] : ['reloadWorldInfoEditor', 'updateWorldInfoList'])
        : (skipRender ? [] : ['reloadWorldInfoEditor']);
      const api = await ensureWorldInfoModule(['saveWorldInfo'], optional);
      const entries = {};
      for (const [index, item] of items.entries()) {
        const raw = toNative(item, index);
        if (!Number.isSafeInteger(Number(raw.uid)) || Number(raw.uid) < 0 || Object.hasOwn(entries, raw.uid)) {
          throw new Error('世界书条目 UID 无效或重复');
        }
        entries[raw.uid] = raw;
      }
      const known = upsert && (await api.getWorldInfoNames?.() ?? worldModule?.world_names);
      await api.saveWorldInfo(name, { ...bookMetadata.get(name), entries }, true);
      if (!skipRender) await api.reloadWorldInfoEditor?.(name, false);
      if (upsert && !(Array.isArray(known) ? known.includes(name) : refreshedBooks.has(name))) {
        await api.updateWorldInfoList?.();
        refreshedBooks.add(name);
      }
    }
    async function replaceWorldbook(name, entries, options) {
      const replace = helper('replaceWorldbook');
      if (replace) return replace(name, entries, options);
      return saveNativeBook(name, entries, false, options);
    }
    async function createWorldbook(name, entries = []) {
      const create = helper('createWorldbook');
      if (create) return create(name, entries);
      if (entries.length) return saveNativeBook(name, entries, true);
      const api = await ensureWorldInfoModule(['saveWorldInfo'], ['updateWorldInfoList']);
      await api.saveWorldInfo(name, { entries: {} }, true);
      bookMetadata.delete(name);
      await api.updateWorldInfoList?.();
      refreshedBooks.add(name);
    }
    async function createOrReplaceWorldbook(name, entries, options) {
      const write = helper('createOrReplaceWorldbook');
      if (write) return write(name, entries, options);
      const names = await helper('getWorldbookNames')?.();
      if (Array.isArray(names) && names.includes(name)) return replaceWorldbook(name, entries, options);
      if (helper('createWorldbook')) return createWorldbook(name, entries);
      if (helper('replaceWorldbook')) return replaceWorldbook(name, entries, options);
      // 原生保存可直接建书，首次刷新选择列表即可，无需弹窗或先写空书。
      return saveNativeBook(name, entries, true, options);
    }

    function getChatMessages(limit, options = {}) {
      const read = helper('getChatMessages');
      if (read) return read(limit, options);
      const chat = getContext()?.chat || [];
      const range = typeof limit === 'string' && limit.match(/^(\d+)-(\d+)$/);
      const start = range ? Number(range[1]) : Math.max(0, chat.length - Math.trunc(Math.abs(limit ?? chat.length)));
      const end = range ? Math.min(chat.length, Number(range[2]) + 1) : chat.length;
      const messages = [];
      for (let id = start; id < end; id++) {
        const m = chat[id];
        if (!m || typeof m.mes !== 'string' || (options.hide_state === 'unhidden' && m.is_system)) continue;
        const role = m.is_system ? 'system' : m.is_user ? 'user' : 'assistant';
        if (options.role && options.role !== 'all' && options.role !== role) continue;
        messages.push({ message_id: id, role, message: m.mes, name: m.name, is_hidden: !!m.is_system });
      }
      return messages;
    }

    function eventOn(name, handler, source) {
      if (!name || typeof handler !== 'function') return;
      // 智绘姬的请求/响应必须使用发出请求的同一条事件总线。
      const listen = !source && helper('eventOn');
      const bus = source || getContext()?.eventSource;
      if (!listen && !bus?.on) return;
      const result = listen ? listen(name, handler) : bus.on(name, handler);
      const unlisten = listen && (helper('eventRemoveListener') || helper('eventOff'));
      const stop = () => {
        if (!stops.delete(stop)) return;
        if (listen && typeof result?.stop === 'function') result.stop();
        else if (listen && typeof result === 'function') result();
        else if (unlisten) unlisten(name, handler);
        else if (typeof bus?.removeListener === 'function') bus.removeListener(name, handler);
        else bus?.off?.(name, handler);
      };
      stops.add(stop);
      return { stop };
    }
    function destroy() {
      for (const stop of stops) { try { stop(); } catch {} }
      bookMetadata.clear();
      refreshedBooks.clear();
    }
    return {
      getContext, ensureWorldInfoModule, getGlobalWorldbookNames, getCharWorldbookNames, getChatWorldbookName,
      canRebindGlobalWorldbooks, rebindGlobalWorldbooks, getWorldbook, replaceWorldbook, createWorldbook,
      createOrReplaceWorldbook, getChatMessages, eventOn, destroy,
      getLastMessageId: () => helper('getLastMessageId')?.() ?? ((getContext()?.chat?.length ?? 0) - 1),
      getButtonEvent: (name) => helper('getButtonEvent')?.(name),
      canSaveSettings(ctx = getContext()) {
        return typeof ctx?.saveSettingsDebounced === 'function' || typeof helper('builtin')?.saveSettings === 'function';
      },
      saveSettings(ctx = getContext()) {
        if (typeof ctx?.saveSettingsDebounced === 'function') ctx.saveSettingsDebounced();
        else helper('builtin')?.saveSettings?.();
      },
      canSaveChat(ctx = getContext()) {
        return typeof ctx?.saveChat === 'function' || typeof ctx?.saveChatDebounced === 'function' || typeof helper('saveChat') === 'function';
      },
      async saveChat(ctx = getContext()) {
        if (typeof ctx?.saveChat === 'function') return ctx.saveChat();
        if (typeof ctx?.saveChatDebounced === 'function') return ctx.saveChatDebounced();
        return helper('saveChat')?.();
      },
      get events() {
        const ctx = getContext();
        return helper('tavern_events') || ctx?.eventTypes || ctx?.event_types || {};
      },
    };
  }

  if (typeof module !== 'undefined' && module.exports && typeof __FANWORK_ATLAS_BUILD_TARGET__ === 'undefined') {
    module.exports = { createSTAdapter };
  }
