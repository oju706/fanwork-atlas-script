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
    PersistStore.scheduleJson(EGG_BAGS_KEY, () => bags, 120);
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
    const tw = Object.entries(eggCfg.themeWeights || {}).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `${k}=${v}`).join(',');
    const parts = ['v55', groupName, eggCfg.onlyNew ? 'N' : 'A', `r18g=${eggNormalizeWeight(eggCfg.r18gWeight, 0)}`, `tw=${tw}`, String((eggCfg.blockedEntryIds || []).length)];
    for (const mf of activePacks) {
      const pw = eggGetPackWeight(mf.packId);
      const pm = (eggCfg.pathWeights && eggCfg.pathWeights[mf.packId]) ? Object.entries(eggCfg.pathWeights[mf.packId]).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `${k}=${v}`).join('|') : '';
      parts.push(`${mf.packId}:${mf.count}:w${pw}:${pm}`);
    }
    return parts.join('#');
  }

  // 通用加权随机单抽（供摸鱼台盲盒等场景复用；权重<=0 自动排除）
  function eggPickWeightedItem(items, weightFn) {
    if (!Array.isArray(items) || !items.length) return null;
    let totalW = 0;
    const weighted = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const w = Number(weightFn ? weightFn(it) : 1) || 0;
      if (w > 0) {
        totalW += w;
        weighted.push({ it, w });
      }
    }
    if (!weighted.length || totalW <= 0) return null;
    let r = Math.random() * totalW;
    for (let i = 0; i < weighted.length; i++) {
      r -= weighted[i].w;
      if (r <= 0) return weighted[i].it;
    }
    return weighted[weighted.length - 1].it;
  }

  async function eggDrawFromGroupBag(activePacks, groupName, persistedBags) {
    const sig = eggComputePoolSig(activePacks, groupName);
    let bagObj = persistedBags[groupName];
    if (!bagObj || bagObj.sig !== sig || !Array.isArray(bagObj.q) || !bagObj.q.length) {
      // Efraimidis-Spirakis 加权无放回抽样（最小堆取 Top-240，O(N log 240)，防 5MB 配额溢出）
      const blockedEntries = new Set((eggCfg.blockedEntryIds || []).map(String));
      const BAG_CAP = 240;
      const heap = []; // [{ key, ref }]，heap[0] 为当前最小 key
      const heapPush = (node) => {
        heap.push(node);
        let idx = heap.length - 1;
        while (idx > 0) {
          const p = (idx - 1) >> 1;
          if (heap[p].key <= heap[idx].key) break;
          const t = heap[p]; heap[p] = heap[idx]; heap[idx] = t;
          idx = p;
        }
      };
      const heapReplaceMin = (node) => {
        heap[0] = node;
        let idx = 0;
        const len = heap.length;
        while (true) {
          const l = (idx << 1) + 1;
          const r = l + 1;
          let sm = idx;
          if (l < len && heap[l].key < heap[sm].key) sm = l;
          if (r < len && heap[r].key < heap[sm].key) sm = r;
          if (sm === idx) break;
          const t = heap[idx]; heap[idx] = heap[sm]; heap[sm] = t;
          idx = sm;
        }
      };

      let totalPool = 0;
      for (const mf of activePacks) {
        if (eggGetPackWeight(mf.packId) <= 0) continue;
        const paths = mf.paths || [];
        const pathWCache = paths.map((pName) => eggGetEffectiveWeight(mf.packId, pName));
        for (let sIdx = 0; sIdx < (mf.shards || []).length; sIdx++) {
          const rows = await eggIdbGetShard(mf.packId, sIdx);
          for (let rIdx = 0; rIdx < rows.length; rIdx++) {
            const row = rows[rIdx];
            if (!Array.isArray(row)) continue;
            if (blockedEntries.has(String(row[0]))) continue;
            const w = pathWCache[row[2]] || 0;
            if (w <= 0) continue;
            if (eggCfg.onlyNew && !(row[5] & 1)) continue;
            if (eggSlotGroupFor(row[3]) !== groupName) continue;
            totalPool++;
            const u = Math.max(1e-12, Math.random());
            const key = Math.log(u) / w; // key 越大越优先被抽中
            const ref = `${mf.packId}::${sIdx}::${rIdx}`;
            if (heap.length < BAG_CAP) {
              heapPush({ key, ref });
            } else if (key > heap[0].key) {
              heapReplaceMin({ key, ref });
            }
          }
        }
      }
      // 升序排列后，pop() 恰好按 key 从大到小弹出，符合精确加权无放回次序
      heap.sort((a, b) => a.key - b.key);
      const q = heap.map((x) => x.ref);
      const prevLastRef = bagObj && bagObj.lastRef ? bagObj.lastRef : '';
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
      if (eggGetPackWeight(mf.packId) <= 0) continue;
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
  function eggResolveDesiredCount(overrideCount) {
    if (overrideCount !== undefined && overrideCount !== null) {
      return Math.max(1, Math.min(5, Number(overrideCount) || 1));
    }
    if (eggCfg.followPresetEggCount !== false && typeof DirectorBridge !== 'undefined' && typeof DirectorBridge.getPresetEggCount === 'function') {
      try {
        const pCnt = DirectorBridge.getPresetEggCount();
        if (Number.isInteger(pCnt) && pCnt >= 1 && pCnt <= 5) return pCnt;
      } catch {}
    }
    return Math.max(1, Math.min(5, Number(eggCfg.bundleCount) || 1));
  }

  async function eggRollBatch(count, sourceLabel) {
    const n = eggResolveDesiredCount(count);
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

  function buildEggWorldbookBundleContent(target) {
    const list = Array.isArray(target) ? target.filter(Boolean) : (target ? [target] : []);
    if (!list.length) return '';
    if (list.length === 1) return buildEggWorldbookContent(list[0]);
    const head = [
      `【本轮彩蛋灵感（共 ${list.length} 条，按顺序分别用于末尾 ${list.length} 张彩蛋图，不回流正文）】`,
      `使用说明：${eggCfg.guidePrompt || DEFAULT_EGG_GUIDE}`,
    ];
    const parts = list.map((egg, idx) => {
      const singleLines = buildEggWorldbookContent(egg).split('\n').slice(2);
      return `=== 彩蛋 #${idx + 1} ===\n${singleLines.join('\n')}`;
    });
    return head.join('\n') + '\n\n' + parts.join('\n\n');
  }

  // 实际写入【同人图鉴_动态绿灯】的原文（绝不带原作者名！纯中文保留，中英对照只发英文）
  function buildEggWorldbookContent(egg) {
    const aspectMap = { landscape: '推荐横图', portrait: '推荐竖图', square: '推荐方图' };
    const lines = [
      '【本轮彩蛋灵感（仅用于最后一张彩蛋图，不回流正文）】',
      `使用说明：${eggCfg.guidePrompt || DEFAULT_EGG_GUIDE}`,
    ];
    const cKey = (egg && egg.customCarrier) || (egg && egg.id != null ? eggCfg.entryCarrierMap?.[String(egg.id)] : '');
    const cMeta = cKey && typeof DirectorDualCore !== 'undefined' ? DirectorDualCore.EGG_CARRIER_CATALOG.find(c => c.key === cKey) : null;
    const isComicEgg = !cMeta && /\b(?:2koma|3koma|4koma|6koma|2cut|3cut|4cut|comic|manga[\s_-]page|multi-panel)\b|四格|双格漫|多格漫|连续漫画|分格漫画/i.test(`${egg?.title || ''} ${egg?.tags || ''} ${egg?.path || ''}`);
    if (cMeta) lines.push(`【推荐专属载体：${cMeta.icon} ${cMeta.label}】`);
    else if (isComicEgg) lines.push('【推荐专属载体：🗯️ 分格小漫（彩蛋主体为多格漫画，单格相框自动让路且 UC 禁排斥 comic）】');
    if (!egg.skipContent && egg.tags) {
      const isDiy = Boolean(egg.isDiyCustom || egg.packId === 'diy_custom_eggs');
      const mainPrompt = isDiy ? String(egg.tags).replace(/[\r\n]+/g, ' ').trim().slice(0, 500) : eggFormatPromptForSend(egg.tags, egg.slot);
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

  let eggCfgRefreshTimer = null;
  let eggCfgDirty = false;
  let eggCfgDirtyReason = '';
  let eggLockedConfigHint = false;

  function hasPendingEggConfigRefresh() {
    return Boolean(eggCfgDirty || eggCfgRefreshTimer);
  }

  function scheduleEggRefreshOnConfigChange(reason = '彩蛋设置变更', delayMs = 180) {
    if (!eggCfg.enabled || isDestroyed) return;
    if (eggLocked) {
      eggLockedConfigHint = true;
      return;
    }
    eggLockedConfigHint = false;
    eggCfgDirty = true;
    eggCfgDirtyReason = reason;
    if (eggCfgRefreshTimer) clearTimeout(eggCfgRefreshTimer);
    eggCfgRefreshTimer = setTimeout(() => {
      eggCfgRefreshTimer = null;
      flushEggConfigRefresh(eggCfgDirtyReason || reason).catch(() => {});
    }, delayMs);
  }

  async function flushEggConfigRefresh(reason = '彩蛋设置变更') {
    if (eggCfgRefreshTimer) { clearTimeout(eggCfgRefreshTimer); eggCfgRefreshTimer = null; }
    if (!eggCfgDirty) return false;
    const effReason = reason || eggCfgDirtyReason || '彩蛋设置变更';
    eggCfgDirty = false;
    eggCfgDirtyReason = '';
    if (!eggCfg.enabled || eggLocked || isDestroyed) return false;
    await eggRollBatch(eggResolveDesiredCount(), effReason);
    try { await runSync(true, effReason); } catch {}
    if (activeTab === 'eggs') renderEggTab();
    return true;
  }

  async function eggPadBundleToCount(seedList, want, sourceLabel) {
    const out = Array.isArray(seedList) ? seedList.filter(Boolean).slice(0, want) : [];
    const seen = new Set(out.map((x) => String(x.id)));
    for (let attempt = 0; out.length < want && attempt < (want - out.length) * 3 + 3; attempt++) {
      const item = await eggRollOne(sourceLabel || '补齐多槽彩蛋');
      if (!item) break;
      if (!seen.has(String(item.id))) {
        seen.add(String(item.id));
        out.push(item);
      }
    }
    eggActiveBundle = out;
    eggActiveCurrent = out[0] || null;
    return out;
  }

  async function ensureActiveEggForSync(forceRoll) {
    if (!eggCfg.enabled) { eggActiveCurrent = null; eggActiveBundle = []; return null; }
    const want = eggResolveDesiredCount();
    const curList = eggGetActiveBundle();
    if (!forceRoll && curList.length && eggLocked) {
      if (curList.length !== want) await eggPadBundleToCount(curList, want, '锁定态补齐彩蛋槽位');
      return eggActiveCurrent;
    }
    if (forceRoll || !eggActiveCurrent || curList.length !== want) {
      await eggRollBatch(want, forceRoll ? '自动轮换' : (curList.length ? '同步彩蛋数量' : '初始上膛'));
    }
    return eggActiveCurrent;
  }

  async function eggSyncWithPresetCount(reason = '预设彩蛋数量联动') {
    if (!eggCfg.enabled || eggLocked || isDestroyed) return false;
    const want = eggResolveDesiredCount();
    if (eggGetActiveBundle().length === want) return false;
    await eggRollBatch(want, reason);
    try { await runSync(true, reason); } catch {}
    if (activeTab === 'eggs') renderEggTab();
    return true;
  }

  async function eggRotateAndSyncNow(reason) {
    if (!eggCfg.enabled || eggLocked || isDestroyed || eggRotateInFlight) return false;
    eggRotateInFlight = true;
    try {
      eggLastRotateAt = Date.now();
      const nextBatch = await eggRollBatch(eggResolveDesiredCount(), reason);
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
    if (!el || el.nodeType !== 1 || el.closest?.('[data-back-kind="double"],.fg-db-dock') || el.closest?.('.fg-sns-thread,.st-chatu8-sns-card')) return false;
    const modalEl = topDoc.getElementById(MODAL_ID);
    const btn = el.closest?.('button,[role="button"],.mes_button,.menu_button,a');
    if (!btn || modalEl?.contains(btn) || btn.closest?.('.fg-sns-thread,.st-chatu8-sns-card')) return false;
    const sig = `${btn.id || ''} ${btn.className || ''} ${btn.getAttribute('title') || ''} ${btn.getAttribute('aria-label') || ''} ${(btn.textContent || '').trim().slice(0, 24)}`;
    return Boolean((btn.closest?.('[class*="chatu8"],[id*="chatu8"],[data-chatu8]') || /chatu8/i.test(sig)) && /(draw|gen|redraw|regen|paint|img|生图|重画|画图|插图|刷新)/i.test(sig));
  }

  function eggPreImageClickInterceptor(ev) {
    if (!eggCfg.enabled || !eggCfg.autoRotateOnImage || eggLocked || isDestroyed) return;
    const btn = ev.target?.nodeType === 1 ? ev.target.closest?.('button,[role="button"],.mes_button,.menu_button,a') : null;
    if (!btn || !isChatu8TriggerButton(btn)) return;
    if (btn.__fgEggPassThrough) { btn.__fgEggPassThrough = false; return; }
    ev.preventDefault();
    ev.stopImmediatePropagation();
    eggRotateAndSyncNow('生图前拦截').finally(() => { try { btn.__fgEggPassThrough = true; btn.click(); } catch {} });
  }

  function onEggChatu8ImageGenRequest(p) {
    if (!eggCfg.enabled || !eggCfg.autoRotateOnImage || eggLocked || isDestroyed || !p || typeof p !== 'object') return;
    if (p.__fgBackImageReq || p.__fgMoyutaiSandboxReq || p.isVideo || p.activeMode === 'video') return;
    const id = p.requestId || p.id || '';
    if (id) {
      if (eggSeenReqIds.has(id)) return;
      eggSeenReqIds.add(id);
      if (eggSeenReqIds.size > 32) eggSeenReqIds.delete(eggSeenReqIds.values().next().value);
    }
    scheduleEggRotateAfterImage('检测到生图任务');
  }

  function startEggImageObserver() {
    if (!eggCfg.enabled) return;
    if (!eggClickInterceptorBound) {
      try {
        topDoc.addEventListener('click', eggPreImageClickInterceptor, typeof getLifecycleOpts === 'function' ? getLifecycleOpts(true) : true);
        eggClickInterceptorBound = true;
      } catch {}
    }
  }

  function stopEggImageObserver() {
    clearTimeout(eggRotateTimer);
    if (eggCfgRefreshTimer) { clearTimeout(eggCfgRefreshTimer); eggCfgRefreshTimer = null; }
    eggCfgDirty = false;
    if (eggClickInterceptorBound) {
      try { topDoc.removeEventListener('click', eggPreImageClickInterceptor, true); } catch {}
      eggClickInterceptorBound = false;
    }
    eggSeenReqIds.clear();
    try { topDoc.getElementById('fg_egg_extra_css')?.remove(); } catch {}
  }

