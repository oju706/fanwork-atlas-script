  // ==================== 独立彩蛋引擎：持久化洗牌袋抽取与生图轮换拦截 (eggs/egg-engine.js) ====================
  // ---------- Step 3: 持久化洗牌袋 + 三角度拼装 + 中英精简 + 生图前前置拦截 ----------
  function eggLoadPersistedBags() {
    try {
      const raw = topWin.localStorage.getItem(EGG_BAGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  }

  function eggSavePersistedBags(bags) {
    try { topWin.localStorage.setItem(EGG_BAGS_KEY, JSON.stringify(bags)); } catch {}
  }

  function eggClearAllBags() {
    eggShuffleBags.clear();
    eggBagStats = { content: 0, outfit: 0, persona: 0 };
    try { topWin.localStorage.removeItem(EGG_BAGS_KEY); } catch {}
  }

  // 中英双语智能发送格式化 + 彩蛋区运行时轻过滤：
  // 仓库分片可放心存未清洗原文，彩蛋区自动发词时才动态剥离画师/画质/发色瞳色防串味；若滤空则安全回退原英文词
  function eggFormatPromptForSend(rawTags, slotIdx) {
    const toks = eggSplitTokens(rawTags);
    if (!toks.length) return '';
    const hasLatinTok = toks.filter((t) => /[a-zA-Z]{2,}/.test(t)).length >= 2;
    if (!hasLatinTok) {
      return toks.slice(0, 24).join(', ');
    }
    const rawEn = [];
    const cleanEn = [];
    for (let t of toks) {
      if (!/[a-zA-Z]/.test(t) && /[\u4e00-\u9fff]/.test(t)) continue;
      t = t.replace(/[（(][^）)]*[\u4e00-\u9fff][^）)]*[）)]/g, '').trim();
      if (!t) continue;
      rawEn.push(t);
      let norm = t.replace(/^[\{\[]+|[\}\]]+$/g, '').trim();
      const wm = norm.match(/^-?\d+(?:\.\d+)?::(.*?)::$/);
      if (wm) norm = wm[1].trim();
      norm = norm.toLowerCase().replace(/_/g, ' ');
      if (slotIdx !== 3) {
        if (EGG_QUAL_SET.has(norm) || /^year\s*20\d\d$/i.test(norm) || /(?:^|\b)artist\s*:/i.test(t)) continue;
        if (slotIdx !== 4 && (EGG_HAIR_EYE_RE.test(norm) || EGG_HAIR_EYE_CN_RE.test(norm))) continue;
      } else {
        if (EGG_HAIR_EYE_RE.test(norm) || EGG_HAIR_EYE_CN_RE.test(norm)) continue;
      }
      cleanEn.push(t);
    }
    const picked = cleanEn.length ? cleanEn : (rawEn.length ? rawEn : toks);
    return picked.slice(0, 24).join(', ');
  }

  function eggSlotGroupFor(slotIdx) {
    if (slotIdx === 1) return 'outfit';
    if (slotIdx === 4) return 'persona';
    if (slotIdx === 3) return 'ref';
    return 'content'; // 0=情景/动作, 2=构图/分镜
  }

  function eggComputePoolSig(activePacks, groupName) {
    const parts = [groupName, eggCfg.onlyNew ? 'N' : 'A', String((eggCfg.blockedEntryIds || []).length)];
    for (const mf of activePacks) {
      const bp = (eggCfg.packBlockedPaths[mf.packId] || []).slice().sort().join('|');
      parts.push(`${mf.packId}:${mf.count}:${bp}`);
    }
    return parts.join('#');
  }

  async function eggDrawFromGroupBag(activePacks, groupName, persistedBags) {
    const sig = eggComputePoolSig(activePacks, groupName);
    let bagObj = persistedBags[groupName];
    if (!bagObj || bagObj.sig !== sig || !Array.isArray(bagObj.q) || !bagObj.q.length) {
      // Rebuild shuffled queue for this group across all active packs
      const blockedEntries = new Set(eggCfg.blockedEntryIds || []);
      const q = [];
      for (const mf of activePacks) {
        const blockedPaths = new Set(eggCfg.packBlockedPaths[mf.packId] || []);
        for (const pName of (mf.paths || [])) { if (eggIsRefOnlyPath(pName)) blockedPaths.add(pName); }
        const paths = mf.paths || [];
        for (let sIdx = 0; sIdx < (mf.shards || []).length; sIdx++) {
          const rows = await eggIdbGetShard(mf.packId, sIdx);
          for (let rIdx = 0; rIdx < rows.length; rIdx++) {
            const row = rows[rIdx];
            if (!Array.isArray(row)) continue;
            if (blockedEntries.has(row[0])) continue;
            const pName = paths[row[2]] || '';
            if (blockedPaths.has(pName)) continue;
            if (eggCfg.onlyNew && !(row[5] & 1)) continue;
            const grp = eggSlotGroupFor(row[3]);
            if (grp !== groupName) continue;
            q.push(`${mf.packId}::${sIdx}::${rIdx}`);
          }
        }
      }
      // Fisher-Yates shuffle & cap persisted batch to 240 items (prevents localStorage 5MB quota overflow on 19k+ packs!)
      for (let i = q.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = q[i]; q[i] = q[j]; q[j] = tmp;
      }
      const prevLastRef = bagObj && bagObj.lastRef ? bagObj.lastRef : '';
      const totalPool = q.length;
      if (q.length > 240) q.length = 240;
      // 防止洗牌袋重新装填时首张与上一张撞车（跨轮 0 连抽）
      if (prevLastRef && q.length > 1 && q[q.length - 1] === prevLastRef) {
        const tmp = q[0]; q[0] = q[q.length - 1]; q[q.length - 1] = tmp;
      }
      bagObj = { sig, q, totalPool, lastRef: prevLastRef };
      persistedBags[groupName] = bagObj;
    }

    const packById = new Map(activePacks.map((m) => [m.packId, m]));
    while (bagObj.q.length) {
      const ref = bagObj.q.pop();
      const parts = String(ref).split('::');
      if (parts.length !== 3) continue;
      const mf = packById.get(parts[0]);
      if (!mf) continue;
      const rows = await eggIdbGetShard(mf.packId, Number(parts[1]));
      const row = rows && rows[Number(parts[2])];
      if (!row) continue;
      bagObj.lastRef = ref;
      eggBagStats[groupName] = bagObj.q.length;
      return eggRowToObj(mf, row);
    }
    eggBagStats[groupName] = 0;
    return null;
  }

  function eggInferTargetCharCount(mainObj) {
    if (!mainObj || typeof mainObj !== 'object') return 1;
    // 1. 最可靠：多角色分槽数量（上限 3）
    if (Array.isArray(mainObj.charSlots) && mainObj.charSlots.length >= 2) {
      return Math.max(1, Math.min(3, mainObj.charSlots.length));
    }
    const raw = `${mainObj.tags || ''} ${mainObj.title || ''}`.toLowerCase();
    // 2. 精确解析 Danbooru 人数标签（支持 2girls / 1girl, 1boy / 2girls, 1boy / 3girls 等混性别求和）
    let girls = 0;
    let boys = 0;
    const gMatches = raw.matchAll(/(?:^|[\s,，、\(\[\{])([1-6])\s*girls?(?=$|[\s,，、\)\]\}])/gi);
    for (const m of gMatches) girls = Math.max(girls, Number(m[1]) || 0);
    const bMatches = raw.matchAll(/(?:^|[\s,，、\(\[\{])([1-6])\s*boys?(?=$|[\s,，、\)\]\}])/gi);
    for (const m of bMatches) boys = Math.max(boys, Number(m[1]) || 0);
    if (girls + boys >= 2) {
      return Math.max(1, Math.min(3, girls + boys));
    }
    const rawNoObj = raw.replace(/(?:双人|两人|2人|二人|三人|3人)(?:床|沙发|座|椅|桌|房|间|浴缸|伞|秋千|帐篷|车|套餐|份)/g, '');
    if (/multiple[_\s]+girls|multiple[_\s]+boys|3人|三人|多人互动/.test(rawNoObj)) return 3;
    if (/couple|双人|两人|2人|二人/.test(rawNoObj) && !/1girl|1boy|solo/.test(rawNoObj)) return 2;
    // 3. 兜底使用 modeIdx，但排除仅因 2cut 双格分镜误判的单人词条
    const isComicCutOnly = /\b(?:2cut|3cut|4koma|2koma)\b/i.test(raw) && !/2girls|2boys|3girls|multiple|couple|双人|三人/.test(raw);
    if (!isComicCutOnly) {
      if (mainObj.modeIdx === 3) return 3;
      if (mainObj.modeIdx === 2) return 2;
    }
    return 1;
  }

  async function eggRollOne(sourceLabel) {
    const manifests = await eggIdbGetAllManifests();
    const activePacks = [];
    for (const mf of manifests.values()) {
      if (eggCfg.packEnabled[mf.packId] === false) continue;
      if (!mf.shards || !mf.shards.length) continue;
      activePacks.push(mf);
    }
    const hasAtlasOutfits = Boolean(eggCfg.useAtlasOutfits !== false && typeof outfits !== 'undefined' && Array.isArray(outfits) && outfits.length > 0);
    if (!activePacks.length && !hasAtlasOutfits) return null;
    const persistedBags = eggLoadPersistedBags();

    const quotas = (eggCfg.slotQuotas && typeof eggCfg.slotQuotas === 'object') ? eggCfg.slotQuotas : { content: 1, outfit: 1, persona: 1 };
    const outfitQuota = Math.max(1, Math.min(5, Number(quotas.outfit) || 1));
    const personaQuota = Math.max(1, Math.min(5, Number(quotas.persona) || 1));

    const cChance = Math.max(0, Math.min(100, typeof eggCfg.contentChance === 'number' ? eggCfg.contentChance : 100));
    let mainObj = null;
    if (activePacks.length && cChance > 0 && Math.random() * 100 < cChance) {
      mainObj = await eggDrawFromGroupBag(activePacks, 'content', persistedBags);
    } else if (persistedBags.content && Array.isArray(persistedBags.content.q)) {
      eggBagStats.content = persistedBags.content.q.length;
    }

    const targetCharCount = (eggCfg.matchCharCountMods !== false && mainObj) ? eggInferTargetCharCount(mainObj) : 1;
    const effectiveOutfitQuota = Math.max(outfitQuota, targetCharCount);
    const effectivePersonaQuota = Math.max(personaQuota, targetCharCount);

    const seenModIds = new Set(mainObj ? [String(mainObj.id)] : []);
    const seenOutfitTitles = new Set();
    const seenPersonaTitles = new Set();

    const outfitMods = [];
    const oChance = Math.max(0, Math.min(100, Number(eggCfg.outfitChance) || 0));
    const allowCodexOutfit = Boolean(eggCfg.useCodexOutfits !== false && activePacks.length);
    const allowAtlasOutfit = Boolean(eggCfg.useAtlasOutfits !== false && hasAtlasOutfits);
    const codexPct = Math.max(0, Math.min(100, typeof eggCfg.outfitCodexPct === 'number' ? eggCfg.outfitCodexPct : 85));
    if (oChance > 0 && (allowCodexOutfit || allowAtlasOutfit) && Math.random() * 100 < oChance) {
      for (let q = 0; q < effectiveOutfitQuota; q++) {
        let picked = null;
        for (let attempt = 0; attempt < 4; attempt++) {
          let pickCodex = allowCodexOutfit;
          if (allowCodexOutfit && allowAtlasOutfit) {
            pickCodex = (Math.random() * 100) < codexPct;
          } else if (!allowCodexOutfit && allowAtlasOutfit) {
            pickCodex = false;
          }
          let cand = null;
          if (pickCodex) {
            cand = await eggDrawFromGroupBag(activePacks, 'outfit', persistedBags);
            if (!cand && allowAtlasOutfit) cand = await eggDrawFromAtlasOutfits();
          } else {
            cand = await eggDrawFromAtlasOutfits();
            if (!cand && allowCodexOutfit) cand = await eggDrawFromGroupBag(activePacks, 'outfit', persistedBags);
          }
          if (!cand) break;
          const cid = String(cand.id);
          const tnorm = String(cand.title || '').trim().toLowerCase();
          if (!seenModIds.has(cid) && (!tnorm || !seenOutfitTitles.has(tnorm))) {
            seenModIds.add(cid);
            if (tnorm) seenOutfitTitles.add(tnorm);
            picked = cand;
            break;
          }
        }
        if (picked) outfitMods.push(picked);
      }
    } else if (persistedBags.outfit && Array.isArray(persistedBags.outfit.q)) {
      eggBagStats.outfit = persistedBags.outfit.q.length;
    }

    const personaMods = [];
    const pChance = Math.max(0, Math.min(100, Number(eggCfg.personaChance) || 0));
    if (activePacks.length && pChance > 0 && Math.random() * 100 < pChance) {
      for (let q = 0; q < effectivePersonaQuota; q++) {
        let picked = null;
        for (let attempt = 0; attempt < 4; attempt++) {
          const cand = await eggDrawFromGroupBag(activePacks, 'persona', persistedBags);
          if (!cand) break;
          const cid = String(cand.id);
          const tnorm = String(cand.title || '').trim().toLowerCase();
          if (!seenModIds.has(cid) && (!tnorm || !seenPersonaTitles.has(tnorm))) {
            seenModIds.add(cid);
            if (tnorm) seenPersonaTitles.add(tnorm);
            picked = cand;
            break;
          }
        }
        if (picked) personaMods.push(picked);
      }
    } else if (persistedBags.persona && Array.isArray(persistedBags.persona.q)) {
      eggBagStats.persona = persistedBags.persona.q.length;
    }

    eggSavePersistedBags(persistedBags);
    if (!mainObj && !outfitMods.length && !personaMods.length) return null;
    if (sourceLabel) eggLastRotateSource = sourceLabel;

    const baseObj = mainObj || {
      id: (outfitMods[0] && outfitMods[0].id) || (personaMods[0] && personaMods[0].id) || ('egg_mod_' + Date.now()),
      packId: (outfitMods[0] && outfitMods[0].packId) || (personaMods[0] && personaMods[0].packId) || '__mods_only__',
      title: outfitMods[0] ? `仅服装/人设：${outfitMods[0].title}` : `仅人设：${personaMods[0].title}`,
      pathName: (outfitMods[0] && outfitMods[0].pathName) || (personaMods[0] && personaMods[0].pathName) || '魔改组合',
      slotIdx: 0, slotLabel: '魔改组合', modeIdx: 0, modeLabel: '通用', isNew: false,
      tags: '', negative: '', aspect: '', charSlots: [], thumbUrl: '',
      authors: (outfitMods[0] && outfitMods[0].authors) || (personaMods[0] && personaMods[0].authors) || '同人图鉴',
      sourceUrl: '',
      skipContent: true,
    };

    return {
      ...baseObj,
      skipContent: !mainObj,
      outfitMod: outfitMods[0] || null,
      personaMod: personaMods[0] || null,
      targetCharCount,
      outfitMods,
      personaMods,
      rotateSource: sourceLabel || eggLastRotateSource || '手动抽取',
      bagStats: { ...eggBagStats },
    };
  }
  async function eggRollBatch(count, sourceLabel) {
    const n = Math.max(1, Math.min(5, Number(count || eggCfg.bundleCount) || 1));
    const out = [];
    const seen = new Set();
    for (let i = 0; i < n; i++) {
      const item = await eggRollOne(sourceLabel);
      if (!item) break;
      if (!seen.has(String(item.id))) {
        seen.add(String(item.id));
        out.push(item);
      }
    }
    eggActiveBundle = out;
    eggActiveCurrent = out[0] || null;
    eggEmitRotate(out, sourceLabel || 'batch');
    return out;
  }

  function eggGetActiveBundle() {
    if (eggActiveBundle.length) return eggActiveBundle.slice();
    return eggActiveCurrent ? [eggActiveCurrent] : [];
  }

  // 实际写入【同人图鉴_动态绿灯】的原文（绝不带原作者名！纯中文保留，中英对照只发英文）
  function buildEggWorldbookContent(egg) {
    const aspectMap = { landscape: '推荐横图', portrait: '推荐竖图', square: '推荐方图' };
    const lines = [
      '【本轮彩蛋灵感（仅用于最后一张彩蛋图，不回流正文）】',
      `使用说明：${eggCfg.guidePrompt || DEFAULT_EGG_GUIDE}`,
    ];
    if (!egg.skipContent && egg.tags) {
      const mainPrompt = eggFormatPromptForSend(egg.tags, egg.slot);
      if (mainPrompt) lines.push(`【主题内容】${egg.title}：${mainPrompt}`);
    }
    if (egg.aspect && aspectMap[egg.aspect]) lines.push(`画幅建议：${aspectMap[egg.aspect]}`);
    if (egg.charSlots && egg.charSlots.length) {
      lines.push(`多角色分槽参考：${egg.charSlots.map((c, i) => `角色${i + 1}[${eggFormatPromptForSend(c)}]`).join('；')}`);
    }
    const oList = Array.isArray(egg.outfitMods) && egg.outfitMods.length ? egg.outfitMods : (egg.outfitMod ? [egg.outfitMod] : []);
    const pList = Array.isArray(egg.personaMods) && egg.personaMods.length ? egg.personaMods : (egg.personaMod ? [egg.personaMod] : []);
    if (oList.length > 1 || pList.length > 1) {
      lines.push('多人魔改分配规则：下方多套服装与人设请按编号分别写入对应角色的分槽提示词（角色1/角色2/角色3），严禁混穿串色；若实际出场人数少于槽位数，按顺序取用即可。');
    }
    oList.forEach((om, idx) => {
      const label = oList.length > 1 ? `【服装魔改#${idx + 1}（角色${idx + 1}）】` : '【服装魔改】';
      lines.push(`${label}${om.title}：${eggFormatPromptForSend(om.tags)}`);
    });
    pList.forEach((pm, idx) => {
      const label = pList.length > 1 ? `【人设魔改#${idx + 1}（角色${idx + 1}）】` : '【人设魔改】';
      lines.push(`${label}${pm.title}：${eggFormatPromptForSend(pm.tags)}`);
    });
    if (egg.negative) lines.push(`避雷负面参考：${egg.negative}`);
    return lines.join('\n');
  }

  async function ensureActiveEggForSync(forceRoll) {
    if (!eggCfg.enabled) { eggActiveCurrent = null; eggActiveBundle = []; return null; }
    if (!forceRoll && eggActiveCurrent && eggLocked) return eggActiveCurrent;
    if (forceRoll || !eggActiveCurrent) {
      eggActiveCurrent = await eggRollOne(forceRoll ? '自动轮换' : '初始上膛');
      eggActiveBundle = eggActiveCurrent ? [eggActiveCurrent] : [];
    }
    return eggActiveCurrent;
  }

  async function eggRotateAndSyncNow(reason) {
    if (!eggCfg.enabled || eggLocked || isDestroyed || eggRotateInFlight) return false;
    eggRotateInFlight = true;
    try {
      eggLastRotateAt = Date.now();
      const nextBatch = await eggRollBatch(eggCfg.bundleCount || 1, reason);
      if (!nextBatch.length) return false;
      try { await runSync(true, `彩蛋轮换(${reason})`); } catch {}
      if (activeTab === 'eggs') renderEggTab();
      return true;
    } finally {
      eggRotateInFlight = false;
    }
  }

  function scheduleEggRotateAfterImage(reason) {
    if (!eggCfg.enabled || !eggCfg.autoRotateOnImage || eggLocked) return;
    const now = Date.now();
    if (now - eggLastRotateAt < 1100) return;
    clearTimeout(eggRotateTimer);
    eggRotateTimer = setTimeout(() => { eggRotateAndSyncNow(reason); }, 350);
  }

  function onEggGenerationTriggered(reason) {
    if (!eggCfg.enabled || !eggCfg.autoRotateOnImage || eggLocked) return;
    scheduleEggRotateAfterImage(reason || '发起生成');
  }

  function isChatu8TriggerButton(el) {
    if (!el || el.nodeType !== 1) return false;
    const modalEl = topDoc.getElementById(MODAL_ID);
    if (modalEl && modalEl.contains(el)) return false;
    const btn = el.closest ? el.closest('button, [role="button"], .mes_button, .menu_button, a') : null;
    if (!btn) return false;
    if (modalEl && modalEl.contains(btn)) return false;
    const inChatu8Wrap = Boolean(btn.closest && btn.closest('[class*="chatu8"], [id*="chatu8"], [data-chatu8]'));
    const sig = `${btn.id || ''} ${btn.className || ''} ${btn.getAttribute('title') || ''} ${btn.getAttribute('aria-label') || ''} ${(btn.textContent || '').trim().slice(0, 24)}`;
    if ((inChatu8Wrap || /chatu8/i.test(sig)) && /(draw|gen|redraw|regen|paint|img|生图|重画|画图|插图|刷新)/i.test(sig)) return true;
    return false;
  }

  function eggPreImageClickInterceptor(ev) {
    if (!eggCfg.enabled || !eggCfg.autoRotateOnImage || eggLocked || isDestroyed) return;
    const target = ev.target;
    if (!target || target.nodeType !== 1) return;
    const btn = target.closest ? target.closest('button, [role="button"], .mes_button, .menu_button, a') : null;
    if (!btn || !isChatu8TriggerButton(btn)) return;
    if (btn.__fgEggPassThrough) {
      btn.__fgEggPassThrough = false;
      return;
    }
    // 捕获阶段先拦住点击，写入最新彩蛋到绿灯世界书后再放行给智绘姬！
    ev.preventDefault();
    ev.stopImmediatePropagation();
    eggRotateAndSyncNow('生图前拦截').finally(() => {
      try {
        btn.__fgEggPassThrough = true;
        btn.click();
      } catch {}
    });
  }

  function startEggImageObserver() {
    if (!eggCfg.enabled) return;
    if (!eggClickInterceptorBound) {
      try {
        topDoc.addEventListener('click', eggPreImageClickInterceptor, true);
        eggClickInterceptorBound = true;
      } catch {}
    }
    if (eggImageObserver) return;
    const chatRoot = topDoc.getElementById('chat');
    if (!chatRoot) return;
    eggImageObserver = new MutationObserver((muts) => {
      if (!eggCfg.enabled || !eggCfg.autoRotateOnImage || eggLocked) return;
      for (const m of muts) {
        for (const node of m.addedNodes) {
          if (!node || node.nodeType !== 1) continue;
          const cls = String(node.className || '');
          // 既监测生图开始 loading 占位（即使失败也推进），也监测出图节点兜底
          const isStartOrImg = /chatu8/i.test(cls)
            || (node.tagName === 'IMG' && /chatu8|generated|mes_img/i.test(cls))
            || (node.querySelector && node.querySelector('.chatu8-loading, .chatu8-image-container, img[src*="chatu8"], img[class*="chatu8"]'));
          if (isStartOrImg) { scheduleEggRotateAfterImage('检测到生图任务'); return; }
        }
      }
    });
    eggImageObserver.observe(chatRoot, { childList: true, subtree: true });
  }

  function stopEggImageObserver() {
    clearTimeout(eggRotateTimer);
    if (eggClickInterceptorBound) {
      try { topDoc.removeEventListener('click', eggPreImageClickInterceptor, true); } catch {}
      eggClickInterceptorBound = false;
    }
    try { const oldSt = topDoc.getElementById('fg_egg_extra_css'); if (oldSt) oldSt.remove(); } catch {}
    if (eggImageObserver) { try { eggImageObserver.disconnect(); } catch {} eggImageObserver = null; }
  }

