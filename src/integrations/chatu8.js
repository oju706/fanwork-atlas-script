  // ==================== 智绘姬 st-chatu8 / st-chatu8-dna 联动与生图前拦截门 (integrations/chatu8.js) ====================
  // -------------------- 自动同步智绘姬 (st-chatu8) 白名单 --------------------
  function findChatu8Config(ctx) {
    if (!ctx || !ctx.extensionSettings) return null;
    const ext = ctx.extensionSettings;
    for (const k of ['st-chatu8', 'chatu8', 'st_chatu8']) {
      if (ext[k] && typeof ext[k] === 'object' && (ext[k].worldBookConfig || ext[k].knowledgeBaseConfig)) {
        return { key: k, conf: ext[k] };
      }
    }
    for (const [k, v] of Object.entries(ext)) {
      if (!/chatu8/i.test(k)) continue;
      if (v && typeof v === 'object' && (v.worldBookConfig || v.knowledgeBaseConfig)) {
        const wbc = v.worldBookConfig;
        const kbc = v.knowledgeBaseConfig;
        if (
          (wbc && ('worldBookSelections' in wbc || 'worldEntrySelections' in wbc)) ||
          (kbc && ('worldBookSelections' in kbc || 'worldEntrySelections' in kbc))
        ) {
          return { key: k, conf: v };
        }
      }
    }
    return null;
  }

  function detectChatu8ForceValue(container, parentConf = null) {
    // st-chatu8 v3.2.5+ 引入 WORLD_ENTRY_STATE_VERSION = 3，将原 'force' 拆分为 'always' / 'bypass' / 'always_bypass'；
    // 旧版 <= v3.2.4 仍使用 'force'。仅在确认 v3.2.5+ 协议时写入 'always'，旧版保持 'force' 向下兼容。
    const containers = [];
    if (container && typeof container === 'object') containers.push(container);
    if (parentConf && typeof parentConf === 'object') {
      if (parentConf.worldBookConfig && typeof parentConf.worldBookConfig === 'object' && !containers.includes(parentConf.worldBookConfig)) {
        containers.push(parentConf.worldBookConfig);
      }
      if (parentConf.knowledgeBaseConfig && typeof parentConf.knowledgeBaseConfig === 'object' && !containers.includes(parentConf.knowledgeBaseConfig)) {
        containers.push(parentConf.knowledgeBaseConfig);
      }
    }
    for (const c of containers) {
      if (Number(c.worldEntryStateVersion) >= 2) return 'always';
    }
    for (const c of containers) {
      for (const mapKey of ['worldEntrySelections', 'savedEntrySelections']) {
        const maps = c[mapKey];
        if (!maps || typeof maps !== 'object') continue;
        for (const dict of Object.values(maps)) {
          if (!dict || typeof dict !== 'object') continue;
          for (const val of Object.values(dict)) {
            if (val === 'always' || val === 'bypass' || val === 'always_bypass') return 'always';
          }
        }
      }
    }
    try {
      if (topDoc && typeof topDoc.querySelector === 'function') {
        if (topDoc.querySelector('#ch-send-data-always-all, #ch-send-data-bypass-all, .st-chatu8-batch-grid')) {
          return 'always';
        }
      }
    } catch {}
    return 'force';
  }

  function applySelectionContainer(container, bookName, activeUids, autoSelectBook, disabledUids = [0], forceUids = [], forceValue = null) {
    if (!container || typeof container !== 'object') return false;
    if (autoSelectBook) {
      // 1) 同时写 savedSelections（st-chatu8 真正主数据源）与 worldBookSelections（生效表）
      for (const selKey of ['savedSelections', 'worldBookSelections']) {
        if (Array.isArray(container[selKey])) {
          if (!container[selKey].includes(bookName)) container[selKey].push(bookName);
        } else {
          if (!container[selKey] || typeof container[selKey] !== 'object') {
            container[selKey] = {};
          }
          container[selKey][bookName] = true;
        }
      }
    }
    const resolvedForceVal = (typeof forceValue === 'string' && forceValue) ? forceValue : detectChatu8ForceValue(container);
    const forceSet = new Set((forceUids || []).map((x) => String(x)));
    const nextMap = {};
    for (const du of disabledUids) nextMap[String(du)] = false;
    for (const uid of activeUids) nextMap[String(uid)] = forceSet.has(String(uid)) ? resolvedForceVal : true;

    // 2) 同时写 savedEntrySelections（主数据源，防止 recalculateEffectiveWorldBooks 把我们的勾选覆盖掉）与 worldEntrySelections（生图实时读取表）
    for (const entKey of ['savedEntrySelections', 'worldEntrySelections']) {
      if (!container[entKey] || typeof container[entKey] !== 'object') {
        container[entKey] = {};
      }
      container[entKey][bookName] = { ...nextMap };
    }
    return true;
  }

  // -------------------- 借用智绘姬正则管道清洗正文（单飞互斥 + 焦点避让） --------------------
  let chatu8RegexCooldownUntil = 0;
  let chatu8RegexMutex = Promise.resolve();
  const CHATU8_REGEX_COOLDOWN_MS = 30000;
  function resetChatu8RegexCircuit() {
    chatu8RegexCooldownUntil = 0;
  }
  function isChatu8RegexInputFocused() {
    try {
      if (!topDoc || typeof topDoc.querySelector !== 'function' || !topDoc.activeElement) return false;
      const origEl = topDoc.querySelector('#ch-regex-test-original-text');
      const resEl = topDoc.querySelector('#ch-regex-test-result-text');
      return Boolean((origEl && topDoc.activeElement === origEl) || (resEl && topDoc.activeElement === resEl));
    } catch {
      return false;
    }
  }
  async function cleanViaChatu8Regex(raw) {
    const text = String(raw || '');
    if (!text.trim() || !cfg.useChatu8Regex || Date.now() < chatu8RegexCooldownUntil) return { text, used: false };
    if (isChatu8RegexInputFocused()) {
      return { text: cfg.cleanText ? cleanTavernText(text) : text, used: false, skippedFocus: true };
    }
    const stCtx = stAdapter.getContext();
    const es = stCtx && stCtx.eventSource;
    const ext = stCtx && stCtx.extensionSettings;
    const chKey = ext ? Object.keys(ext).find((k) => k === 'st-chatu8' || k === 'chatu8' || k === 'st_chatu8') : '';
    const ch = chKey ? ext[chKey] : null;
    if (!ch || !es || typeof es.emit !== 'function' || typeof es.on !== 'function') {
      return { text, used: false };
    }
    const runTask = async () => {
      if (Date.now() < chatu8RegexCooldownUntil) return { text, used: false };
      if (isChatu8RegexInputFocused()) {
        return { text: cfg.cleanText ? cleanTavernText(text) : text, used: false, skippedFocus: true };
      }
      let scene = null;
      try {
        scene = {
          log: ch.log,
          orig: (topDoc.querySelector('#ch-regex-test-original-text') || {}).value,
          res: (topDoc.querySelector('#ch-regex-test-result-text') || {}).value,
        };
      } catch {}
      try {
        const cleaned = await new Promise((resolve) => {
          const REQ = 'regex-st-chatu8-test-message';
          const RES = 'regex-st-chatu8-result-message';
          const rid = 'fg-rx-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
          let done = false;
          let subscription;
          const finish = (val, timedOut) => {
            if (done) return;
            done = true;
            try { subscription?.stop(); } catch {}
            clearTimeout(timer);
            if (timedOut) {
              chatu8RegexCooldownUntil = Date.now() + CHATU8_REGEX_COOLDOWN_MS;
              resolve({ text, used: false });
            } else {
              chatu8RegexCooldownUntil = 0;
              resolve({ text: typeof val === 'string' ? val : text, used: true });
            }
          };
          const onRes = (d) => { if (d && d.id === rid) finish(d.message, false); };
          const timer = setTimeout(() => finish(text, true), 800);
          try {
            subscription = stAdapter.eventOn(RES, onRes, es);
            es.emit(REQ, { message: text, id: rid });
          } catch {
            finish(text, true);
          }
        });
        return cleaned;
      } finally {
        if (scene) {
          try {
            if (scene.log !== undefined) ch.log = scene.log;
            const origEl = topDoc.querySelector('#ch-regex-test-original-text');
            if (origEl && scene.orig !== undefined) origEl.value = scene.orig;
            const resEl = topDoc.querySelector('#ch-regex-test-result-text');
            if (resEl && scene.res !== undefined) resEl.value = scene.res;
          } catch {}
        }
      }
    };
    const queued = chatu8RegexMutex.then(runTask, runTask);
    chatu8RegexMutex = queued.catch(() => {});
    return queued;
  }

  function findChatu8DnaConfig(ctx) {
    if (!ctx || !ctx.extensionSettings) return null;
    const ext = ctx.extensionSettings;
    for (const k of ['st-chatu8-dna', 'st_chatu8_dna', 'chatu8-dna']) {
      if (ext[k] && typeof ext[k] === 'object') return { key: k, conf: ext[k] };
    }
    for (const [k, v] of Object.entries(ext)) {
      if (!/chatu8/i.test(k) || !/dna/i.test(k)) continue;
      if (v && typeof v === 'object') return { key: k, conf: v };
    }
    return null;
  }

  function computeChatu8DnaCardKey(ctx, dnaConf) {
    const mode = dnaConf?.followMode ?? (dnaConf?.followChar === false ? 'global' : 'chat');
    if (mode === 'global') return '__shared__';
    let base = '__no_card__';
    if (ctx && ctx.groupId) {
      const g = (ctx.groups || []).find((x) => x && x.id === ctx.groupId);
      base = 'group:' + (g && g.name ? g.name : ctx.groupId);
    } else if (ctx?.characters) {
      const ch = ctx.characters[ctx.characterId];
      if (ch && ch.avatar) base = ch.avatar;
      else if (ch && ch.name) base = 'char:' + ch.name;
    }
    if (mode === 'card' || base === '__shared__') return base;
    const chat = Chatu8SnsStore.getChatId(ctx);
    return chat ? `${base}::${chat}` : base;
  }

  function syncChatu8DnaSendData(ctx, activeUids) {
    if (cfg.syncDnaSendData === false) return null;
    const dnaFound = findChatu8DnaConfig(ctx);
    if (!dnaFound) return null;
    const conf = dnaFound.conf;
    if (conf.sendSource === 'chatu8') return null;
    // v4.1.6 修复：不再凭空伪造 conf.sendSel；若 DNA 2.9.35+ 未启用或已更换发送列表结构，绝不误报「已联动」
    if (!conf.sendSel || typeof conf.sendSel !== 'object' || Array.isArray(conf.sendSel)) {
      return { key: dnaFound.key, unsupported: true, count: 0, cardKey: '' };
    }
    const cKey = computeChatu8DnaCardKey(ctx, conf);
    const cur = (conf.sendSel[cKey] && typeof conf.sendSel[cKey] === 'object') ? conf.sendSel[cKey] : {};
    const prefix = `${RELAY_BOOK_NAME}::`;
    // DNA 4.x 将发送选择拆成常驻、触发和整书跟随。只替换图鉴自己的条目。
    const keepOthers = list => Array.isArray(list) ? list.filter(x => typeof x === 'string' && x && !x.startsWith(prefix)) : [];
    const modern = Array.isArray(cur.always) || Array.isArray(cur.filter) || !!cur.live || conf.sendSource === 'st';
    const useLegacy = !cur.always?.length && !cur.filter?.length;
    const always = keepOthers(useLegacy ? cur.entries : cur.always);
    const filter = keepOthers(cur.filter);
    let books = Array.isArray(cur.books) ? cur.books.filter((x) => typeof x === 'string' && x) : [];
    if (!books.length && typeof cur.book === 'string' && cur.book) books = [cur.book];
    // 关键保护：若用户此前未手动选书（books 为空，DNA 默认跟随角色卡主世界书），
    // 追加中转世界书前必须把角色卡/聊天主世界书及已有勾选条目所属世界书一并纳入 books，防止 DNA 停止读取角色卡主世界书！
    if (!books.length) {
      try {
        const chatWb = stAdapter.getChatWorldbookName(ctx);
        const card = stAdapter.getCharWorldbookNames(ctx);
        const defaults = ctx?.groupId != null && ctx.characterId === undefined
          ? [card?.primary, ...(card?.additional || []), chatWb]
          : [chatWb || card?.primary];
        for (const book of defaults) {
          if (typeof book === 'string' && book.trim() && !books.includes(book.trim())) books.push(book.trim());
        }
      } catch {}
      for (const ent of [...always, ...filter]) {
        const cut = ent.indexOf('::');
        if (cut > 0) {
          const bName = ent.slice(0, cut).trim();
          if (bName && !books.includes(bName)) books.push(bName);
        }
      }
    }
    if (cfg.autoSelectBook && !books.includes(RELAY_BOOK_NAME)) {
      books = [...books, RELAY_BOOK_NAME];
    }
    const nextRelayEntries = activeUids.map((uid) => `${prefix}${uid}`);
    const focus = (typeof cur.focus === 'string' && books.includes(cur.focus)) ? cur.focus : '';
    const next = { ...cur, books, focus };
    if (modern) {
      next.always = [...always, ...nextRelayEntries];
      next.filter = filter;
      delete next.entries; // 空选择不能再被旧字段激活。
    } else next.entries = [...always, ...nextRelayEntries];
    conf.sendSel[cKey] = next;
    return { key: dnaFound.key, count: nextRelayEntries.length, cardKey: cKey };
  }

  function syncChatu8Whitelist(entries) {
    const ctx = stAdapter.getContext();
    const found = findChatu8Config(ctx);
    const activeEntries = entries.filter((e) => e && e.enabled && !(e.name && e.name.includes('【状态】')));
    const activeUids = activeEntries.map((e) => e.uid);
    const forceUids = activeEntries
      .filter((e) => (e.name && (e.name.startsWith('[手动]') || e.name.startsWith('[服饰·手动]'))) || (e.strategy && e.strategy.type === 'constant'))
      .map((e) => e.uid);
    const disabledUids = entries
      .filter((e) => e && (!e.enabled || (e.name && e.name.includes('【状态】'))))
      .map((e) => e.uid);

    const forceUidSet = new Set(forceUids.map((x) => String(x)));
    const activeAutoKeySet = new Set();
    if (cfg.enabled) {
      for (const uid of activeUids) {
        const su = String(uid);
        if (!forceUidSet.has(su)) {
          activeAutoKeySet.add(su);
          activeAutoKeySet.add(`${RELAY_BOOK_NAME}::${su}`);
        }
      }
    }
    const pruneFgAutoMap = (stateObj) => {
      if (!stateObj || typeof stateObj !== 'object' || Array.isArray(stateObj)) return;
      for (const [k, v] of Object.entries(stateObj)) {
        if (v === 'fg-auto') {
          if (!cfg.enabled || !activeAutoKeySet.has(String(k))) {
            delete stateObj[k];
          }
        } else if (v && typeof v === 'object' && !Array.isArray(v)) {
          for (const [sk, sv] of Object.entries(v)) {
            if (sv === 'fg-auto') {
              const composite = `${k}::${sk}`;
              if (!cfg.enabled || (!activeAutoKeySet.has(String(sk)) && !activeAutoKeySet.has(composite))) {
                delete v[sk];
              }
            }
          }
        }
      }
    };

    const dnaFound = findChatu8DnaConfig(ctx);
    const dnaCardKey = dnaFound ? computeChatu8DnaCardKey(ctx, dnaFound.conf) : '';
    const snapWhitelist = () => {
      try {
        const w = found?.conf?.worldBookConfig, k = found?.conf?.knowledgeBaseConfig;
        return JSON.stringify([
          found?.conf?.worldbookEntryStates,
          w?.worldBookSelections, w?.worldEntrySelections?.[RELAY_BOOK_NAME], w?.savedEntrySelections?.[RELAY_BOOK_NAME], w?.worldbookEntryStates?.[RELAY_BOOK_NAME],
          k?.worldBookSelections, k?.worldEntrySelections?.[RELAY_BOOK_NAME], k?.savedEntrySelections?.[RELAY_BOOK_NAME], k?.worldbookEntryStates?.[RELAY_BOOK_NAME],
          dnaFound?.conf?.sendSel?.[dnaCardKey],
        ]);
      } catch { return ''; }
    };
    const beforeWhitelistSig = snapWhitelist();

    const msgs = [];
    if (found) {
      const targets = [];
      pruneFgAutoMap(found.conf.worldbookEntryStates);
      if (found.conf.worldBookConfig) {
        pruneFgAutoMap(found.conf.worldBookConfig.worldbookEntryStates);
        pruneFgAutoMap(found.conf.worldBookConfig.savedEntrySelections);
        pruneFgAutoMap(found.conf.worldBookConfig.worldEntrySelections);
        const wbForceVal = detectChatu8ForceValue(found.conf.worldBookConfig, found.conf);
        applySelectionContainer(found.conf.worldBookConfig, RELAY_BOOK_NAME, activeUids, cfg.autoSelectBook, disabledUids, forceUids, wbForceVal);
        targets.push('世界书');
      }
      if (cfg.syncKnowledgeBase && found.conf.knowledgeBaseConfig) {
        pruneFgAutoMap(found.conf.knowledgeBaseConfig.worldbookEntryStates);
        pruneFgAutoMap(found.conf.knowledgeBaseConfig.savedEntrySelections);
        pruneFgAutoMap(found.conf.knowledgeBaseConfig.worldEntrySelections);
        const kbForceVal = detectChatu8ForceValue(found.conf.knowledgeBaseConfig, found.conf);
        applySelectionContainer(
          found.conf.knowledgeBaseConfig,
          RELAY_BOOK_NAME,
          activeUids,
          cfg.autoSelectBook && Boolean(found.conf.knowledgeBaseConfig.enabled),
          disabledUids,
          forceUids,
          kbForceVal,
        );
        targets.push('知识库');
      }
      msgs.push(`已联动 [${found.key}]（${targets.join('+')} · 白名单 ${activeUids.length} 条）`);
    }

    const dnaRes = syncChatu8DnaSendData(ctx, activeUids);
    if (dnaRes) {
      if (dnaRes.unsupported) {
        msgs.push(`检测到 [${dnaRes.key}]（未发现兼容的 sendSel 发送列表，未自动写入以防误报）`);
      } else {
        msgs.push(`已联动 [${dnaRes.key}]（发送数据 · ${dnaRes.count} 条）`);
      }
    }

    if (!msgs.length) return '未检测到智绘姬或 DNA 扩展配置（若已安装，请先打开一次扩展设置）';
    const afterWhitelistSig = snapWhitelist();
    if (!beforeWhitelistSig || afterWhitelistSig !== beforeWhitelistSig) {
      if (typeof moyutaiRuntime !== 'undefined' && moyutaiRuntime && moyutaiRuntime.sandboxBorrowed) {
        moyutaiRuntime.deferredSaveSettings = true;
      } else {
        try { stAdapter.saveSettings(ctx); } catch {}
      }
    }
    return msgs.join(' + ');
  }

  let restoreChatu8Emit = null;
  const preGenPassedPayloads = new WeakSet();
  function installChatu8PreGenGate() {
    if (restoreChatu8Emit) return;
    try {
      const ctx = stAdapter.getContext();
      const es = ctx && ctx.eventSource;
      if (!es || typeof es.emit !== 'function') return;
      if (es.emit.__fgPreGenWrapped) return;
      const origEmit = es.emit;
      const wrappedEmit = function (eventName, ...args) {
        const p = args[0] && typeof args[0] === 'object' ? args[0] : null;
        const isPreLlm = eventName === 'ch-llm-image-gen-request' || eventName === 'ch-llm-execute-request';
        if (!isDestroyed && p) {
          if (eventName === 'generate-image-request') {
            if (cfg.fixNaiTextNewlines !== false) captureChatu8RawTextSnapshots(p);
            if (!p.__fgBackImageReq && typeof onEggChatu8ImageGenRequest === 'function') onEggChatu8ImageGenRequest(p);
          } else if (eventName === 'regex-st-chatu8-result-message' && cfg.enabled && /^chatDataUtils-/.test(p.id) && typeof p.message === 'string') {
            args[0] = { ...p, message: WardrobeContinuity.stripSaves(p.message) };
          } else if (eventName === 'ch-llm-image-gen-response' || eventName === 'ch-llm-execute-response') {
            if (typeof Chatu8SnsRuntime !== 'undefined') Chatu8SnsRuntime._onLlmResponse(p, eventName);
          } else if (eventName === 'generate-image-response') {
            if (!/^fg_db_/.test(p.id || p.requestId) && typeof Chatu8SnsRuntime !== 'undefined') Chatu8SnsRuntime._onGenerateImageResponse(p);
          }
        }
        const epoch = chatSessionEpoch;
        const dispatch = (req, forceRewrite = false) => {
          const send = () => origEmit.call(this, eventName, ...args);
          if (!p || !isPreLlm || isDestroyed || epoch !== chatSessionEpoch || p.__fgMoyutaiSandboxReq) return send();
          if (!cfg.enabled || eventName !== 'ch-llm-image-gen-request') return send();
          args[0] = WardrobeCasting.requestPayload(p, req, { forceRewrite });
          return WardrobeDnaBridge.withRequest(req, send);
        };
        const request = isPreLlm && p && !isDestroyed && !p.__fgMoyutaiSandboxReq ? Chatu8SnsRuntime._onLlmRequest(p) : null;
        const pendingEggRefresh = typeof hasPendingEggConfigRefresh === 'function' && hasPendingEggConfigRefresh();
        const needPreSync = Boolean(
          p && !isDestroyed && cfg.enabled && cfg.autoSelectBook &&
          (records.length > 0 || (typeof eggCfg !== 'undefined' && eggCfg.enabled)) &&
          !p.__fgBackImageReq && !p.__fgMoyutaiSandboxReq && !preGenPassedPayloads.has(p) && (debounceTimer || syncing || pendingEggRefresh) &&
          (isPreLlm || (eventName === 'generate-image-request' && typeof p.prompt === 'string')) &&
          !request?.continuityPlan?.isHistoricalReroll
        );
        if (needPreSync) {
          preGenPassedPayloads.add(p);
          if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null; scheduledForce = false; }

          return (async () => {
            try {
              const t0 = Date.now();
              while (syncing && Date.now() - t0 < 1500) await new Promise(r => setTimeout(r, 25));
              if (!isDestroyed && epoch === chatSessionEpoch) {
                if (typeof flushEggConfigRefresh === 'function' && hasPendingEggConfigRefresh()) {
                  await Promise.race([flushEggConfigRefresh('生图前冲刷彩蛋设置'), new Promise(r => setTimeout(r, 1500))]);
                }
                await Promise.race([runSync(false, '生图前拦截同步'), new Promise(r => setTimeout(r, 1500))]);
              }
            } catch {}
            const freshReq = isPreLlm && p && !isDestroyed && epoch === chatSessionEpoch && !p.__fgMoyutaiSandboxReq
              ? (Chatu8SnsRuntime._onLlmRequest(p, { refresh: true }) || request) : request;
            return dispatch(freshReq, true);
          })();
        }
        return dispatch(request, false);
      };
      wrappedEmit.__fgPreGenWrapped = true;
      es.emit = wrappedEmit;
      restoreChatu8Emit = () => {
        try {
          if (es.emit === wrappedEmit) es.emit = origEmit;
        } catch {}
        restoreChatu8Emit = null;
      };
    } catch {}
  }

