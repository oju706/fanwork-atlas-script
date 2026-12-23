  // ==================== 酒馆楼层读取与动态绿灯世界书写入 (integrations/tavern-worldbook.js) ====================
  // -------------------- 读取最近楼层文本 --------------------
  function formatFloorLabel(floorIds) {
    if (!Array.isArray(floorIds) || floorIds.length === 0) return '无有效楼层';
    if (floorIds.length === 1) {
      return floorIds[0] === 0 ? '第 0 楼（开场白）' : `第 ${floorIds[0]} 楼`;
    }
    return `第 ${floorIds.join('、')} 楼`;
  }

  async function getRecentChatPayload(depth, scanRole = 'assistant', skipGreeting = cfg.skipGreeting !== false, includeWardrobeFloors = false) {
    const wantRole = scanRole === 'all' ? 'all' : 'assistant';
    const scanDepth = Math.max(1, Number(depth) || 1);
    const wantDepth = includeWardrobeFloors ? Math.max(2, scanDepth) : scanDepth;
    const formatEntry = (id, role, text) => {
      const tag = role === 'assistant' ? 'AI输出' : (role === 'user' ? '玩家输入' : '系统');
      const floorHint = id === 0 ? '第0楼·开场白' : `第${id}楼`;
      return `[${floorHint} · ${tag}]\n${text}`;
    };

    const ctx = stAdapter.getContext();
    const ctxChat = (ctx && Array.isArray(ctx.chat)) ? ctx.chat : null;
    const ctxLastId = (ctxChat && ctxChat.length > 0) ? (ctxChat.length - 1) : -1;

    let apiLastId = -1;
    try {
      const lid = Number(stAdapter.getLastMessageId());
      if (Number.isInteger(lid) && lid >= 0) apiLastId = lid;
    } catch {}

    // 永远取 getLastMessageId() 与 ctx.chat 末尾的最大值，避免过期 0 值把扫描钉死在第一楼
    const lastId = Math.max(apiLastId, ctxLastId);
    const shouldSkipZero = Boolean(skipGreeting && lastId > 0);
    let skippedGreeting = false;

    // 尝试 1：分页读取楼层，严格按 message_id 升序排列后再取末尾。
    try {
      if (lastId >= 0 || !isNativeBuild) {
        let msgs = [];
        if (lastId >= 0) {
          const minStart = shouldSkipZero ? 1 : 0;
          let endId = lastId;
          let step = wantRole === 'assistant' ? Math.max(wantDepth * 4 + 4, 16) : wantDepth + 6;
          const collected = [];
          for (let round = 0; round < 6 && endId >= minStart; round++) {
            const startId = Math.max(minStart, endId - step + 1);
            const batch = await stAdapter.getChatMessages(`${startId}-${endId}`, {
              role: includeWardrobeFloors ? 'all' : wantRole,
              hide_state: 'unhidden',
            });
            if (Array.isArray(batch) && batch.length > 0) {
              collected.unshift(...batch);
              const validCnt = collected.filter((m) => {
                if (!m || typeof m.message !== 'string' || !m.message.trim()) return false;
                if (shouldSkipZero && Number(m.message_id) === 0) return false;
                if (wantRole === 'assistant' && m.role && m.role !== 'assistant') return false;
                return true;
              }).length;
              if (validCnt >= wantDepth) break;
            }
            if (startId <= minStart) break;
            endId = startId - 1;
            step *= 2;
          }
          msgs = collected;
        } else {
          msgs = await stAdapter.getChatMessages(-1, { role: includeWardrobeFloors ? 'all' : wantRole, hide_state: 'unhidden' });
        }

        if (Array.isArray(msgs) && msgs.length > 0) {
          const normalized = [];
          for (const m of msgs) {
            if (!m || typeof m.message !== 'string' || !m.message.trim()) continue;
            const mid = Number(m.message_id);
            const safeId = Number.isFinite(mid) ? mid : -1;
            if (shouldSkipZero && safeId === 0) {
              skippedGreeting = true;
              continue;
            }
            if (m.role !== 'system') normalized.push({ id:safeId, role:m.role || 'assistant', text:m.message, swipe_id:m.swipe_id, branch_id:m.branch_id });
          }
          // 强制升序，彻底杜绝倒序返回时 .slice(-depth) 误取最旧楼层（第0/1楼）
          normalized.sort((a, b) => a.id - b.id);
          const picked = normalized.filter(row => wantRole === 'all' || row.role === 'assistant').slice(-scanDepth);
          const maxPickedId = picked.length > 0 ? picked[picked.length - 1].id : -1;

          // 如果 ctx.chat 存在更新的有效楼层而 getChatMessages 返回落后，继续走 ctx.chat 兜底
          let ctxHasNewer = false;
          if (ctxChat && ctxLastId > maxPickedId) {
            for (let i = ctxLastId; i > Math.max(maxPickedId, shouldSkipZero ? 0 : -1); i--) {
              const cm = ctxChat[i];
              if (!cm || cm.is_system || typeof cm.mes !== 'string' || !cm.mes.trim()) continue;
              const crole = cm.is_user ? 'user' : 'assistant';
              if (wantRole === 'assistant' && crole !== 'assistant' && (!includeWardrobeFloors || i <= normalized.at(-1)?.id)) continue;
              ctxHasNewer = true;
              break;
            }
          }

          if ((picked.length || includeWardrobeFloors && normalized.length) && !ctxHasNewer) {
            return {
              msgCount: picked.length,
              floorIds: picked.map((m) => m.id),
              totalFloors: lastId >= 0 ? lastId + 1 : picked.length,
              skippedGreeting,
              floors: picked,
              ...(includeWardrobeFloors ? { wardrobeFloors: normalized.slice(-2) } : {}),
              rawText: picked.map((m) => m.text).join('\n\n'),
              labeledText: picked.map((m) => formatEntry(m.id, m.role, m.text)).join('\n\n'),
            };
          }
        }
      }
    } catch {
      // fallback below
    }

    // 尝试 2：直接从 ctx.chat 末尾倒序扫描最新楼层
    try {
      if (ctxChat && ctxChat.length > 0) {
        const collected = [], wardrobeFloors = [];
        for (let i = ctxChat.length - 1; i >= 0 && (collected.length < scanDepth || includeWardrobeFloors && wardrobeFloors.length < 2); i--) {
          if (shouldSkipZero && i === 0) {
            skippedGreeting = true;
            continue;
          }
          const m = ctxChat[i];
          if (!m || m.is_system || typeof m.mes !== 'string' || !m.mes.trim()) continue;
          const role = m.is_user ? 'user' : 'assistant';
          if (includeWardrobeFloors && wardrobeFloors.length < 2) wardrobeFloors.unshift({ id:i,role,text:m.mes });
          if (wantRole === 'assistant' && role !== 'assistant') continue;
          collected.unshift({ id: i, role, mes: m.mes });
        }
        const picked = collected.slice(-scanDepth);
        if (picked.length > 0 || wardrobeFloors.length) {
          return {
            msgCount: picked.length,
            floorIds: picked.map((m) => m.id),
            totalFloors: ctxChat.length,
            skippedGreeting,
            floors: picked.map((m) => ({ id: m.id, role: m.role, text: m.mes })),
            ...(includeWardrobeFloors ? { wardrobeFloors } : {}),
            rawText: picked.map((m) => m.mes).join('\n\n'),
            labeledText: picked.map((m) => formatEntry(m.id, m.role, m.mes)).join('\n\n'),
          };
        }
      }
    } catch {
      // ignore
    }
    return {
      msgCount: 0,
      floorIds: [],
      totalFloors: lastId >= 0 ? lastId + 1 : 0,
      skippedGreeting,
      floors: [],
      rawText: '',
      labeledText: '',
    };
  }

  // -------------------- 写入固定绿灯中转世界书 --------------------
  function buildRelayWorldbookEntries(items, outfitItems = [], contentMap = null, outfitContentMap = null, eggOverride = undefined, wardrobeText = '') {
    const nowStr = new Date().toLocaleTimeString();
    const statusText = [
      `【同人图鉴·动态绿灯中转书 ${SCRIPT_VERSION}】由${isNativeBuild ? '同人图鉴原生扩展' : '酒馆助手脚本'}自动维护。`,
      `环境：${isTauriTavern ? 'TT酒馆' : '标准酒馆'} | 词库：${records.length} 人 / ${workCatalog.length} 部作品 / ${outfits.length} 件服饰 | 最近同步：${nowStr}`,
      `当前生效绿灯角色（${items.length} 人）：${items.map((x) => x.name).join('、') || '无'}`,
      `当前生效服装区（${outfitItems.length} 件）：${outfitItems.map((x) => x.name).join('、') || '无'}`,
    ].join('\n');

    const entries = [
      {
        uid: 0,
        name: `【状态】动态绿灯中转（当前 ${items.length} 人）`,
        enabled: false,
        strategy: {
          type: 'selective',
          keys: ['__同人图鉴_状态说明_勿启__'],
          keys_secondary: { logic: 'and_any', keys: [] },
          scan_depth: 'same_as_global',
        },
        position: { type: 'before_character_definition', role: 'system', depth: 4, order: 100 },
        content: statusText,
        probability: 100,
        recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
        effect: { sticky: null, cooldown: null, delay: null },
      },
    ];

    const bbRelayMode = (typeof getEffectiveBaiBaiRelayMode === 'function') ? getEffectiveBaiBaiRelayMode() : 'off';
    const useOutlet = bbRelayMode === 'outlet';
    const useBaiBaiConst = Boolean(bbRelayMode !== 'off' && cfg.baibaiConstantEntries !== false);
    const makeEntryPosition = (order) => ({
      type: useOutlet ? 'outlet' : 'before_character_definition',
      role: 'system',
      depth: 4,
      order,
    });
    const extraOutletProps = useOutlet ? { outletName: RELAY_OUTLET_NAME } : {};

    if (cfg.sendChars !== false) items.forEach((item, i) => {
      const rec = records[item.idx];
      if (!rec) return;
      const uid = i + 1;
      const greenKeys = item.pinned
        ? (Array.isArray(rec[1]) && rec[1].length > 0 ? rec[1] : [item.name])
        : item.matchedKeys;

      entries.push({
        uid,
        name: item.pinned ? `[手动] ${item.name}` : item.name,
        enabled: true,
        strategy: {
          type: (item.pinned || useBaiBaiConst) ? 'constant' : 'selective',
          keys: greenKeys,
          keys_secondary: { logic: 'and_any', keys: [] },
          scan_depth: 'same_as_global',
        },
        position: makeEntryPosition(100 + uid),
        ...extraOutletProps,
        content: (contentMap && contentMap.get(item.idx)) || rec[3] || '',
        probability: 100,
        recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
        effect: { sticky: null, cooldown: null, delay: null },
      });
    });

    (outfitItems || []).forEach((oItem, j) => {
      const oRec = outfits[oItem.idx];
      if (!oRec) return;
      const uid = items.length + j + 1;
      const greenKeys = oItem.pinned
        ? (Array.isArray(oRec[1]) && oRec[1].length > 0 ? oRec[1] : [oItem.name])
        : oItem.matchedKeys;
      entries.push({
        uid,
        name: oItem.pinned ? `[服饰·手动] ${oItem.name}` : `[服饰] ${oItem.name}`,
        enabled: true,
        strategy: {
          type: (oItem.pinned || useBaiBaiConst) ? 'constant' : 'selective',
          keys: greenKeys,
          keys_secondary: { logic: 'and_any', keys: [] },
          scan_depth: 'same_as_global',
        },
        position: makeEntryPosition(200 + uid),
        ...extraOutletProps,
        content: (outfitContentMap && outfitContentMap.get(oItem.idx)) || oRec[3] || '',
        probability: 100,
        recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
        effect: { sticky: null, cooldown: null, delay: null },
      });
    });

    const eggTarget = (eggOverride !== undefined)
      ? eggOverride
      : (typeof eggGetActiveBundle === 'function' ? eggGetActiveBundle() : (typeof eggActiveCurrent !== 'undefined' ? eggActiveCurrent : null));
    const eggList = Array.isArray(eggTarget) ? eggTarget.filter(Boolean) : (eggTarget ? [eggTarget] : []);
    if (typeof eggCfg !== 'undefined' && eggCfg.enabled && eggList.length > 0) {
      const eggUid = items.length + (outfitItems || []).length + 1;
      const eggTitle = eggList.length > 1
        ? `[彩蛋×${eggList.length}] ${eggList.map(e => e.title).join(' / ').slice(0, 48)}`
        : `[彩蛋] ${eggList[0].title}`;
      const eggContent = typeof buildEggWorldbookBundleContent === 'function'
        ? buildEggWorldbookBundleContent(eggList)
        : buildEggWorldbookContent(eggList[0]);
      entries.push({
        uid: eggUid,
        name: eggTitle,
        enabled: true,
        strategy: {
          type: 'constant',
          keys: ['__同人图鉴_生图彩蛋__'],
          keys_secondary: { logic: 'and_any', keys: [] },
          scan_depth: 'same_as_global',
        },
        position: makeEntryPosition(300 + eggUid),
        ...extraOutletProps,
        content: eggContent,
        probability: 100,
        recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
        effect: { sticky: null, cooldown: null, delay: null },
      });
    }

    if (wardrobeText) {
      entries.push({
        uid: items.length + outfitItems.length + 2,
        name: '[造型衣柜] 剧组锁定与试镜',
        enabled: true,
        strategy: {
          type: 'constant', keys: ['__同人图鉴_剧组造型衣柜__'],
          keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global',
        },
        position: makeEntryPosition(350),
        ...extraOutletProps,
        content: wardrobeText,
        probability: 100,
        recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
        effect: { sticky: null, cooldown: null, delay: null },
      });
    }
    return entries;
  }

  async function writeRelayWorldbook(entries) {
    await stAdapter.createOrReplaceWorldbook(RELAY_BOOK_NAME, entries, { render: 'none' });
    if (isDestroyed) return;
    hasWrittenRelayThisSession = true;
    lastWrittenRelayEntries = Array.isArray(entries)
      ? entries
          .filter((e) => e && e.enabled && !(e.name && e.name.includes('【状态】')))
          .map((e) => ({
            uid: e.uid,
            name: e.name || '',
            keys: Array.isArray(e.strategy && e.strategy.keys) ? e.strategy.keys : [],
            content: String(e.content || ''),
          }))
      : [];
    const bbModeForBind = (typeof getEffectiveBaiBaiRelayMode === 'function') ? getEffectiveBaiBaiRelayMode() : 'off';
    if (bbModeForBind !== 'off' && cfg.enabled && cfg.autoSelectBook && typeof ensureRelayWorldbookGlobalActive === 'function') {
      try { await ensureRelayWorldbookGlobalActive(); } catch {}
    }
  }

