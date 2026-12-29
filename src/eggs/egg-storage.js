  // 彩蛋配置、IDB 与词条清洗导入 (eggs/egg-storage.js)
  const EGG_DB_NAME = 'ST_Fanwork_Eggs_DB_v3';
  const EGG_DB_VER = 1;
  const EGG_CFG_KEY = 'st_fanwork_egg_cfg_v3';
  const EGG_BAGS_KEY = 'st_fanwork_egg_bags_v2';
  const EGG_HISTORY_KEY = 'st_fanwork_egg_history_v1';
  const EGG_HISTORY_MAX = 10;

  const DEFAULT_EGG_GUIDE = '严格保留当前正文角色的基础外貌、画风与关系；词条中出现的外貌、人数与背景细节均仅供参考、切勿硬抄，请以当前正文为准自然融合下方彩蛋创意。';

  const EGG_UNIFIED_THEMES = [
    { id: 'theme_creative_oc', label: '✨ OC / 群友脑洞', short: 'OC群友', defaultWeight: 1, barOpacity: 0.95 },
    { id: 'theme_nsfw_misc', label: '🌀 杂项涩涩 / 奇思', short: '杂项涩', defaultWeight: 1, barOpacity: 0.82 },
    { id: 'theme_nsfw_core', label: '🔥 涩涩主题 / 梦神', short: '涩涩', defaultWeight: 1, barOpacity: 0.7 },
    { id: 'theme_outfit_nsfw', label: '👙 涩涩服饰 / 改造', short: '涩服饰', defaultWeight: 1, barOpacity: 0.58 },
    { id: 'theme_outfit_sfw', label: '👗 常规服饰 / 穿搭', short: '常服饰', defaultWeight: 1, barOpacity: 0.48 },
    { id: 'theme_race_persona', label: '🧬 人外种族 / 人设', short: '人外', defaultWeight: 1, barOpacity: 0.4 },
    { id: 'theme_scene_comp', label: '🎬 场景 / 镜头构图', short: '场景构图', defaultWeight: 0.25, barOpacity: 0.32 },
    { id: 'theme_korean_pure', label: '🇰🇷 韩网精选图包', short: '韩网', defaultWeight: 0.25, barOpacity: 0.24 },
    { id: 'theme_ref_extreme', label: '⚠️ 仅浏览 / 重口 / 画风', short: '重口画风', defaultWeight: 0, barOpacity: 0.16 },
    { id: 'theme_custom', label: '📦 自导入 / 其他', short: '自导入', defaultWeight: 1, barOpacity: 0.52 },
  ];
  const EGG_THEME_BY_ID = new Map(EGG_UNIFIED_THEMES.map((t) => [t.id, t]));
  const EGG_SOURCE_LIST = [
    { id: '__ALL__', label: '全部来源' },
    { id: 'suozhang', label: '一般所长' },
    { id: 'mengshen', label: '梦神' },
    { id: 'liangxia', label: '凉夏之夜' },
    { id: 'korean', label: '韩网图包' },
    { id: 'custom', label: '自导入' },
  ];
  const EGG_PACK_DEFAULT_WEIGHTS = {
    codex_korean_packs_pure: 1,
    codex_composition_style: 1,
    codex_mengshen_r18: 1,
    egg_merged_v4iaw1: 1,
    codex_suozhang_n5: 1,
  };

  const DEFAULT_EGG_CFG = {
    enabled: false,
    showPreviews: true,
    blurByDefault: true,
    onlyNew: false,
    autoRotateOnImage: true,
    matchCharCountMods: true,
    contentChance: 100,
    outfitChance: 100,
    personaChance: 100,
    useCodexOutfits: true,
    useAtlasOutfits: true,
    outfitCodexPct: 85,
    bundleCount: 1,
    followPresetEggCount: true,
    slotQuotas: { content: 1, outfit: 1, persona: 1 },
    migrated100Pct: true,
    migratedV55Weights: true,
    guidePrompt: DEFAULT_EGG_GUIDE,
    allowedSlots: [0, 1, 2],
    allowedModes: [0, 1, 2, 3],
    importShardSize: 1500,
    importStripCounts: false,
    importStripAppearance: true,
    importStripQuality: true,
    importFixSyntax: true,
    importExcludePaths: '编纂者常用画师组,编纂者OC,质量词',
    cloudManifestUrl: 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/suozhang/egg_manifest.json',
    cloudIndexUrl: 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/index.json',
    lastCloudCheckAt: 0,
    packEnabled: {},
    packBlockedPaths: {},
    packWeights: {},
    themeWeights: {},
    pathWeights: {},
    r18gWeight: 0,
    blockedEntryIds: [],
    blockedEntryMeta: {},
    styleAutoBlockedPacks: {},
    entryCarrierMap: {},
    diyCustomRows: [],
  };

  const EGG_R18G_PATH_RE = /(?:r18g|重口)/i;
  const EGG_AUTO_EXCLUDE_STYLE_RE = /(?:编纂者常用画师组|编纂者OC|编纂者杂项|各种风格|画风搜集|质量词)/;

  function eggIsR18gPath(pathStr) {
    return EGG_R18G_PATH_RE.test(String(pathStr || ''));
  }
  function eggIsStyleRefPath(pathStr) {
    return EGG_AUTO_EXCLUDE_STYLE_RE.test(String(pathStr || ''));
  }
  // 严格仅匹配画风/编纂者杂项/质量词，绝不锁定 r18g/重口，保证重口可自由浏览、手动点选及独立调权
  function eggIsRefOnlyPath(pathStr) {
    return eggIsStyleRefPath(pathStr);
  }
  function eggNormalizeWeight(v, fallback) {
    const n = Number(v);
    if (n === 0 || n === 0.25 || n === 1) return n;
    return fallback;
  }
  function eggResolveUnifiedTheme(packId, pathName) {
    const pid = String(packId || '');
    const p = String(pathName || '');
    if (eggIsR18gPath(p) || eggIsStyleRefPath(p)) return 'theme_ref_extreme';
    if (pid === 'codex_korean_packs_pure') return 'theme_korean_pure';
    if (/(?:^OC杂项|\/ *OC杂项|群友处收录|群友色色串收录|网络色色串收录)/.test(p)) return 'theme_creative_oc';
    if (/杂项涩涩/.test(p)) return 'theme_nsfw_misc';
    if (/涩涩服饰/.test(p)) return 'theme_outfit_nsfw';
    if (pid === 'codex_mengshen_r18' || /(?:各种涩涩|基础涩涩)/.test(p)) return 'theme_nsfw_core';
    if (/(?:人外种族|服饰、人设杂项\s*\/\s*人设)/.test(p)) return 'theme_race_persona';
    if (/(?:各式服装|服饰、人设杂项\s*\/\s*服饰)/.test(p)) return 'theme_outfit_sfw';
    if (pid === 'codex_composition_style' || /(?:各式场景|自然语言|连续场景|连续漫画)/.test(p)) return 'theme_scene_comp';
    return 'theme_custom';
  }
  function eggResolveSourceKey(packId, pathName) {
    const pid = String(packId || '');
    if (pid === 'codex_korean_packs_pure') return 'korean';
    if (pid === 'codex_composition_style') return 'liangxia';
    if (pid === 'codex_mengshen_r18') return 'mengshen';
    if (pid === 'egg_merged_v4iaw1' || pid === 'codex_suozhang_n5') return 'suozhang';
    const p = String(pathName || '');
    if (/梦神/.test(p)) return 'mengshen';
    if (/凉夏/.test(p)) return 'liangxia';
    if (/所长|戒红所/.test(p)) return 'suozhang';
    return 'custom';
  }
  function eggResolveSubLabel(packId, pathName, themeId) {
    const p = String(pathName || '未分组');
    if (themeId === 'theme_ref_extreme') {
      if (eggIsR18gPath(p)) return 'r18g/重口';
      if (/画风搜集|各种风格/.test(p)) return '画风与风格';
      if (/编纂者/.test(p)) return '编纂者杂项';
      return '质量词';
    }
    if (packId === 'codex_composition_style') return '凉夏 · 构图风格';
    const segs = p.split(' / ').map((s) => s.trim()).filter(Boolean);
    if (packId === 'codex_suozhang_n5' && segs.length >= 2) return segs[1];
    if (packId === 'codex_korean_packs_pure') return segs[0] || '韩网图包';
    if (packId === 'codex_mengshen_r18') return segs[1] ? `梦神 · ${segs[1]}` : '梦神涩涩';
    if (segs.length >= 2 && (segs[0] === '各式场景' || segs[0] === '各种涩涩' || segs[0] === '杂项涩涩' || segs[0] === '各式服装' || segs[0] === '涩涩服饰' || segs[0] === '基础涩涩')) {
      return segs[1] === '场景' && segs[2] ? segs[2] : segs[1];
    }
    return segs[0] || '未分组';
  }
  function eggGetPackWeight(packId) {
    const pid = String(packId || '');
    if (eggCfg.packWeights && Object.prototype.hasOwnProperty.call(eggCfg.packWeights, pid)) {
      return eggNormalizeWeight(eggCfg.packWeights[pid], 1);
    }
    if (eggCfg.packEnabled && eggCfg.packEnabled[pid] === false) return 0;
    return Object.prototype.hasOwnProperty.call(EGG_PACK_DEFAULT_WEIGHTS, pid) ? EGG_PACK_DEFAULT_WEIGHTS[pid] : 1;
  }
  function eggGetCategoryWeight(packId, pathName) {
    const pid = String(packId || '');
    const p = String(pathName || '');
    const byPack = eggCfg.pathWeights && eggCfg.pathWeights[pid];
    if (byPack && Object.prototype.hasOwnProperty.call(byPack, p)) {
      return eggNormalizeWeight(byPack[p], 1);
    }
    // 严格隔离：画风/编纂者杂项/质量词永不继承 r18g 或外层开关
    if (eggIsStyleRefPath(p)) return 0;
    // r18g/重口独立档位，默认 0，可随时切 0.25 / 1
    if (eggIsR18gPath(p)) return eggNormalizeWeight(eggCfg.r18gWeight, 0);
    // 凉夏构图在「场景/镜头构图」大类默认 0.25x 下独立保权 1.0x
    if (pid === 'codex_composition_style') return 1;
    const tid = eggResolveUnifiedTheme(pid, p);
    if (eggCfg.themeWeights && Object.prototype.hasOwnProperty.call(eggCfg.themeWeights, tid)) {
      return eggNormalizeWeight(eggCfg.themeWeights[tid], 1);
    }
    const meta = EGG_THEME_BY_ID.get(tid);
    return meta ? meta.defaultWeight : 1;
  }
  function eggGetEffectiveWeight(packId, pathName, entryId) {
    if (entryId !== undefined && entryId !== null && Array.isArray(eggCfg.blockedEntryIds) && eggCfg.blockedEntryIds.includes(String(entryId))) {
      return 0;
    }
    const pw = eggGetPackWeight(packId);
    if (pw <= 0) return 0;
    const cw = eggGetCategoryWeight(packId, pathName);
    if (cw <= 0) return 0;
    return Number((pw * cw).toFixed(4));
  }
  function eggResetRecommendedWeights() {
    eggCfg.packWeights = { ...EGG_PACK_DEFAULT_WEIGHTS };
    eggCfg.themeWeights = {};
    eggCfg.pathWeights = {};
    eggCfg.r18gWeight = 0;
    eggCfg.packEnabled = {};
    eggCfg.packBlockedPaths = {};
    eggClearAllBags();
    saveEggCfg();
  }
  function eggComputePoolDistribution(packList) {
    const byThemeMap = new Map();
    for (const t of EGG_UNIFIED_THEMES) {
      byThemeMap.set(t.id, { ...t, rawCount: 0, effMass: 0, r18gCount: 0, styleRefCount: 0 });
    }
    let totalRaw = 0;
    let totalEff = 0;
    let offCount = 0;
    for (const mf of (packList || [])) {
      const paths = mf.paths || [];
      const pCounts = Array.isArray(mf.pathCounts) ? mf.pathCounts : [];
      for (let i = 0; i < paths.length; i++) {
        const p = paths[i] || '';
        const cnt = Number(pCounts[i]) || 0;
        if (cnt <= 0) continue;
        const tid = eggResolveUnifiedTheme(mf.packId, p);
        const rec = byThemeMap.get(tid) || byThemeMap.get('theme_custom');
        const w = eggGetEffectiveWeight(mf.packId, p);
        rec.rawCount += cnt;
        if (eggIsR18gPath(p)) rec.r18gCount += cnt;
        if (eggIsStyleRefPath(p)) rec.styleRefCount += cnt;
        totalRaw += cnt;
        if (w <= 0) {
          offCount += cnt;
        } else {
          rec.effMass += cnt * w;
          totalEff += cnt * w;
        }
      }
    }
    const byTheme = Array.from(byThemeMap.values())
      .filter((x) => x.rawCount > 0)
      .map((x) => ({ ...x, pct: totalEff > 0 ? (x.effMass / totalEff) * 100 : 0 }));
    return { totalRaw, totalEff, offCount, byTheme };
  }

  function eggApplyDefaultStyleBlocks(manifest) {
    if (!manifest || !manifest.packId) return false;
    if (!eggCfg.styleAutoBlockedPacks || typeof eggCfg.styleAutoBlockedPacks !== 'object') eggCfg.styleAutoBlockedPacks = {};
    if (eggCfg.styleAutoBlockedPacks[manifest.packId]) return false;
    eggCfg.styleAutoBlockedPacks[manifest.packId] = true;
    saveEggCfg();
    return false;
  }

  let eggCfg = (() => {
    try {
      const raw = topWin.localStorage.getItem(EGG_CFG_KEY) || topWin.localStorage.getItem('st_fanwork_egg_cfg_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const merged = { ...DEFAULT_EGG_CFG, ...parsed };
          if (!merged.packEnabled || typeof merged.packEnabled !== 'object') merged.packEnabled = {};
          if (!merged.packBlockedPaths || typeof merged.packBlockedPaths !== 'object') merged.packBlockedPaths = {};
          if (!merged.packWeights || typeof merged.packWeights !== 'object') merged.packWeights = {};
          if (!merged.themeWeights || typeof merged.themeWeights !== 'object') merged.themeWeights = {};
          if (!merged.pathWeights || typeof merged.pathWeights !== 'object') merged.pathWeights = {};
          if (!merged.blockedEntryMeta || typeof merged.blockedEntryMeta !== 'object') merged.blockedEntryMeta = {};
          if (!Array.isArray(merged.blockedEntryIds)) merged.blockedEntryIds = [];
          if (!Array.isArray(merged.diyCustomRows)) merged.diyCustomRows = [];
          merged.r18gWeight = eggNormalizeWeight(merged.r18gWeight, 0);
          if (!merged.cloudManifestUrl || merged.cloudManifestUrl.includes('oju706/fanwork-atlas-eggs/')) merged.cloudManifestUrl = 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/suozhang/egg_manifest.json';
          if (!merged.cloudIndexUrl) merged.cloudIndexUrl = 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/index.json';
          if (typeof merged.contentChance !== 'number') merged.contentChance = 100;
          if (typeof merged.outfitCodexPct !== 'number') merged.outfitCodexPct = 85;
          if (typeof merged.useCodexOutfits !== 'boolean') merged.useCodexOutfits = true;
          if (typeof merged.useAtlasOutfits !== 'boolean') merged.useAtlasOutfits = true;
          if (typeof merged.matchCharCountMods !== 'boolean') merged.matchCharCountMods = true;
          if (!merged.slotQuotas || typeof merged.slotQuotas !== 'object') merged.slotQuotas = { content: 1, outfit: 1, persona: 1 };
          if (!Number.isFinite(Number(merged.bundleCount)) || Number(merged.bundleCount) < 1) merged.bundleCount = 1;
      if (typeof merged.followPresetEggCount !== 'boolean') merged.followPresetEggCount = true;
          if (!parsed.migrated100Pct && Number(parsed.outfitChance) === 50 && Number(parsed.personaChance) === 30) {
            merged.outfitChance = 100;
            merged.personaChance = 100;
            merged.migrated100Pct = true;
          }
          if (!parsed.migratedPreviewV49) {
            merged.showPreviews = true;
            merged.blurByDefault = true;
            merged.migratedPreviewV49 = true;
          }
          // v5.5.0 一次性零破坏迁移：无缝承接旧包开关与旧分类屏蔽，不重下任何分片
          if (!parsed.migratedV55Weights) {
            for (const [pid, en] of Object.entries(merged.packEnabled)) {
              if (en === false && !Object.prototype.hasOwnProperty.call(merged.packWeights, pid)) {
                merged.packWeights[pid] = 0;
              }
            }
            for (const [pid, bps] of Object.entries(merged.packBlockedPaths)) {
              if (!Array.isArray(bps) || !bps.length) continue;
              if (!merged.pathWeights[pid] || typeof merged.pathWeights[pid] !== 'object') merged.pathWeights[pid] = {};
              for (const bp of bps) {
                if (!bp || eggIsStyleRefPath(bp) || eggIsR18gPath(bp)) continue;
                if (!Object.prototype.hasOwnProperty.call(merged.pathWeights[pid], bp)) {
                  merged.pathWeights[pid][bp] = 0;
                }
              }
            }
            merged.r18gWeight = 0;
            merged.migratedV55Weights = true;
            try { topWin.localStorage.setItem(EGG_CFG_KEY, JSON.stringify(merged)); } catch {}
          }
          return merged;
        }
      }
    } catch {}
    return { ...DEFAULT_EGG_CFG, packWeights: { ...EGG_PACK_DEFAULT_WEIGHTS } };
  })();

  function saveEggCfg() {
    PersistStore.writeJson(EGG_CFG_KEY, eggCfg);
  }

  let eggLockPromise = Promise.resolve();
  function withEggLock(fn) {
    const run = eggLockPromise.then(() => fn(), () => fn());
    eggLockPromise = run.catch(() => {});
    return run;
  }
  function eggIsValidEntryRow(row) {
    if (!Array.isArray(row) || row.length < 7) return false;
    const hasTags = typeof row[6] === 'string' && row[6].trim().length > 0;
    const hasChars = Array.isArray(row[7]) && row[7].some((c) => typeof c === 'string' && c.trim().length > 0);
    return hasTags || hasChars;
  }
  function eggValidateShardsStrict(manifest, rawShardArrays, sourceLabel) {
    const label = sourceLabel || '彩蛋包';
    if (!manifest || !manifest.packId) throw new Error(`${label}清单缺少 packId`);
    if (!Array.isArray(manifest.shards) || manifest.shards.length === 0) {
      throw new Error(`${label}清单分片为空（已拒绝覆盖本地旧库）`);
    }
    if (!Array.isArray(rawShardArrays) || rawShardArrays.length !== manifest.shards.length) {
      throw new Error(`${label}分片数量与清单不一致（期望 ${manifest.shards.length} 片，实际 ${Array.isArray(rawShardArrays) ? rawShardArrays.length : 0} 片；已拒绝覆盖本地旧库）`);
    }
    const cleanShards = [];
    let validCount = 0;
    for (let i = 0; i < manifest.shards.length; i++) {
      const sm = manifest.shards[i] || {};
      const rawArr = rawShardArrays[i];
      if (!Array.isArray(rawArr)) {
        throw new Error(`${label}第 ${i + 1} 个分片格式错误（非有效数组；已拒绝部分坏分片覆盖本地旧库）`);
      }
      const clean = rawArr.filter(eggIsValidEntryRow);
      if (clean.length !== rawArr.length) {
        throw new Error(`${label}第 ${i + 1} 个分片包含 ${rawArr.length - clean.length} 条损坏记录（已拒绝部分坏分片覆盖本地旧库）`);
      }
      const parseStrictCount = (v) => {
        if (typeof v === 'number') return (Number.isInteger(v) && v >= 0) ? v : null;
        if (typeof v === 'string' && /^\d+$/.test(v.trim())) {
          const n = Number(v.trim());
          return Number.isSafeInteger(n) ? n : null;
        }
        return null;
      };
      const hasShardCount = sm.count !== undefined && sm.count !== null;
      if (hasShardCount) {
        const expectedShardCount = parseStrictCount(sm.count);
        if (expectedShardCount === null) {
          throw new Error(`${label}第 ${i + 1} 个分片声明的 count 类型或数值无效（${typeof sm.count}；已拒绝覆盖本地旧库）`);
        }
        if (clean.length !== expectedShardCount) {
          throw new Error(`${label}第 ${i + 1} 个分片有效条数不匹配（清单声明 ${expectedShardCount} 条，实际 ${clean.length} 条；已拒绝覆盖本地旧库）`);
        }
      } else if (clean.length === 0) {
        throw new Error(`${label}第 ${i + 1} 个分片有效词条为 0（已拒绝空分片覆盖本地旧库）`);
      }
      cleanShards.push(clean);
      validCount += clean.length;
    }
    const hasTotalCount = manifest.count !== undefined && manifest.count !== null;
    if (hasTotalCount) {
      const parseStrictTotal = (v) => {
        if (typeof v === 'number') return (Number.isInteger(v) && v > 0) ? v : null;
        if (typeof v === 'string' && /^\d+$/.test(v.trim())) {
          const n = Number(v.trim());
          return (Number.isSafeInteger(n) && n > 0) ? n : null;
        }
        return null;
      };
      const expectedTotal = parseStrictTotal(manifest.count);
      if (expectedTotal === null) {
        throw new Error(`${label}清单声明总条数类型无效或为 0（${typeof manifest.count}；已拒绝覆盖本地旧库）`);
      }
      if (validCount !== expectedTotal) {
        throw new Error(`${label}总有效条数与清单不一致（清单声明 ${expectedTotal} 条，实际校验通过 ${validCount} 条；已拒绝覆盖本地旧库）`);
      }
    }
    if (validCount === 0) {
      throw new Error(`${label}有效词条为 0（已拒绝空包覆盖本地旧库）`);
    }
    return { cleanShards, validCount };
  }

  function eggSanitizeShardArrays(shardArrays) {
    const cleanShards = [];
    let validCount = 0;
    let droppedCount = 0;
    for (const arr of (Array.isArray(shardArrays) ? shardArrays : [])) {
      if (!Array.isArray(arr)) {
        cleanShards.push([]);
        continue;
      }
      const kept = [];
      for (const row of arr) {
        if (eggIsValidEntryRow(row)) {
          kept.push(row);
          validCount++;
        } else {
          droppedCount++;
        }
      }
      cleanShards.push(kept);
    }
    return { cleanShards, validCount, droppedCount };
  }
  let eggDbPromise = null;
  let eggDbHandle = null;
  function closeEggDB() { try { if (eggDbHandle && typeof eggDbHandle.close === 'function') eggDbHandle.close(); } catch {} eggDbHandle = null; eggDbPromise = null; }
  let eggManifestsCache = null;
  const eggShardLRU = new Map();
  const eggShuffleBags = new Map();
  let eggActiveCurrent = null;
  let eggActiveBundle = [];
  const eggRotateListeners = new Set();
  function eggOnRotate(cb) {
    if (typeof cb !== 'function') return () => {};
    eggRotateListeners.add(cb);
    return () => { eggRotateListeners.delete(cb); };
  }
  function eggEmitRotate(bundle, reason) {
    for (const cb of Array.from(eggRotateListeners)) {
      try { cb({ active: bundle[0] || null, bundle: bundle.slice(), reason: String(reason || '') }); } catch {}
    }
  }
  let eggLocked = false;
  const eggSeenReqIds = new Set();
  let eggRotateTimer = null;
  let eggLastRotateAt = 0;
  let eggLastRotateSource = '';
  let eggClickInterceptorBound = false;
  let eggRotateInFlight = false;
  let eggBagStats = { content: 0, outfit: 0, persona: 0 };

  // 跨包统一主题浏览 & 权重弹窗状态（v5.5.0）
  let eggViewPackId = '';
  let eggViewTheme = '__ALL__';
  let eggViewSource = '__ALL__';
  let eggViewSub = '__ALL__';
  let eggViewOnlyZh = false;
  let eggViewL1 = '__ALL__';
  let eggViewL2 = '__ALL__';
  let eggViewPath = '__ALL__';
  let eggViewSearch = '';
  let eggViewPage = 1;
  const EGG_PAGE_SIZE = 12;
  let eggViewTreeOpen = true;
  let eggExpandedCardId = '';
  let eggExpandedCardPackId = '';
  let eggShowPayloadPreview = false;
  let eggShowHistoryPanel = false;
  let eggHistoryExpandedIdx = -1;
  let eggWeightModalOpen = false;
  let eggWeightModalTab = 'themes'; // themes | packs | entries | guide
  let eggExpandedWeightTheme = 'theme_ref_extreme';
  let eggFineTuneChannel = ''; // '' | 'content' | 'outfit' | 'persona' | 'ratio'

  function eggLoadSendHistory() {
    try {
      const raw = topWin.localStorage.getItem(EGG_HISTORY_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((it) => it && typeof it === 'object' && typeof it.payload === 'string' && it.payload.trim())
        .slice(0, EGG_HISTORY_MAX);
    } catch {
      return [];
    }
  }
  let eggSendHistory = eggLoadSendHistory();

  function eggSaveSendHistory() {
    PersistStore.scheduleJson(EGG_HISTORY_KEY, () => eggSendHistory.slice(0, EGG_HISTORY_MAX), 120);
  }

  function eggClearSendHistory() {
    eggSendHistory = [];
    eggHistoryExpandedIdx = -1;
    try { topWin.localStorage.removeItem(EGG_HISTORY_KEY); } catch {}
  }

  function eggFormatHistoryTime(ts) {
    try {
      const d = new Date(Number(ts) || Date.now());
      const p2 = (n) => String(n).padStart(2, '0');
      return `${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
    } catch {
      return '';
    }
  }

  function eggCloneSnapshot(egg) {
    if (!egg || typeof egg !== 'object') return null;
    try {
      return {
        id: String(egg.id || ''),
        packId: String(egg.packId || ''),
        title: String(egg.title || '未命名彩蛋'),
        pathName: String(egg.pathName || ''),
        slotIdx: Number(egg.slotIdx) || 0,
        slotLabel: String(egg.slotLabel || ''),
        modeIdx: Number(egg.modeIdx) || 0,
        modeLabel: String(egg.modeLabel || ''),
        isNew: Boolean(egg.isNew),
        tags: String(egg.tags || ''),
        negative: String(egg.negative || ''),
        aspect: String(egg.aspect || ''),
        charSlots: Array.isArray(egg.charSlots) ? egg.charSlots.slice() : [],
        thumbUrl: String(egg.thumbUrl || ''),
        authors: String(egg.authors || '同人图鉴'),
        sourceUrl: String(egg.sourceUrl || ''),
        skipContent: Boolean(egg.skipContent),
        targetCharCount: Number(egg.targetCharCount) || 1,
        rotateSource: String(egg.rotateSource || ''),
        outfitMod: egg.outfitMod ? { title: String(egg.outfitMod.title || ''), tags: String(egg.outfitMod.tags || ''), authors: String(egg.outfitMod.authors || '') } : null,
        personaMod: egg.personaMod ? { title: String(egg.personaMod.title || ''), tags: String(egg.personaMod.tags || ''), authors: String(egg.personaMod.authors || '') } : null,
        outfitMods: Array.isArray(egg.outfitMods) ? egg.outfitMods.map((x) => ({ title: String(x.title || ''), tags: String(x.tags || ''), authors: String(x.authors || '') })) : [],
        personaMods: Array.isArray(egg.personaMods) ? egg.personaMods.map((x) => ({ title: String(x.title || ''), tags: String(x.tags || ''), authors: String(x.authors || '') })) : [],
      };
    } catch {
      return null;
    }
  }

  function eggRecordSendHistory(egg, payloadText, reason, bundleList = null) {
    const cleanPayload = String(payloadText || '').trim();
    if (!egg || !cleanPayload) return false;
    // 连续相同内容去重：避免角色绿灯刷新但彩蛋未轮换时重复刷屏历史
    if (eggSendHistory.length > 0 && eggSendHistory[0] && eggSendHistory[0].payload === cleanPayload) {
      return false;
    }
    const oList = Array.isArray(egg.outfitMods) && egg.outfitMods.length ? egg.outfitMods : (egg.outfitMod ? [egg.outfitMod] : []);
    const pList = Array.isArray(egg.personaMods) && egg.personaMods.length ? egg.personaMods : (egg.personaMod ? [egg.personaMod] : []);
    const rawBundle = Array.isArray(bundleList) && bundleList.length ? bundleList : [egg];
    const bundleSnapshot = rawBundle.map((x) => eggCloneSnapshot(x)).filter(Boolean);
    const entry = {
      uid: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      id: String(egg.id || ''),
      ts: Date.now(),
      reason: String(reason || egg.rotateSource || '自动同步'),
      title: String(egg.title || '未命名彩蛋'),
      authors: String(egg.authors || ''),
      pathName: String(egg.pathName || ''),
      skipContent: Boolean(egg.skipContent),
      outfitTitle: oList.map((x) => x.title).filter(Boolean).join(' + '),
      personaTitle: pList.map((x) => x.title).filter(Boolean).join(' + '),
      payload: cleanPayload,
      snapshot: eggCloneSnapshot(egg),
      bundleSnapshot,
    };
    eggSendHistory.unshift(entry);
    if (eggSendHistory.length > EGG_HISTORY_MAX) eggSendHistory.length = EGG_HISTORY_MAX;
    eggSaveSendHistory();
    if (eggHistoryExpandedIdx >= 0) {
      eggHistoryExpandedIdx = eggHistoryExpandedIdx + 1 < eggSendHistory.length ? eggHistoryExpandedIdx + 1 : -1;
    }
    return true;
  }
  const eggOpenL2Groups = new Set();
  let eggRenderSeq = 0;
  let eggLastStatusMsg = '';
  let eggCloudUpdateInfo = null; // { version, count, url, isNewPack }
  let eggCloudChecking = false;
  let eggCloudIndexPacks = null;

  async function eggFetchCloudIndex() {
    const idxUrl = String(eggCfg.cloudIndexUrl || '').trim();
    if (!idxUrl) return [];
    const { res, finalUrl } = await eggFetchWithFallback(idxUrl);
    const data = await res.json();
    const list = Array.isArray(data) ? data : (Array.isArray(data && data.packs) ? data.packs : []);
    const baseDir = finalUrl.replace(/[^/]+$/, '');
    const out = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const mPath = String(item.manifestUrl || item.manifestPath || item.url || '').trim();
      if (!mPath) continue;
      const fullUrl = /^https?:\/\//i.test(mPath) ? mPath : (baseDir + mPath.replace(/^\.\//, ''));
      out.push({
        packId: String(item.packId || item.id || mPath),
        name: String(item.name || item.packId || mPath),
        version: String(item.version || ''),
        count: Number(item.count) || 0,
        manifestUrl: fullUrl,
      });
    }
    eggCloudIndexPacks = out;
    return out;
  }

  function eggExtractCleanAtlasOutfitTags(rawText, outfitRec) {
    const txt = String(rawText || '');
    const rawChunks = [];
    if (txt) {
      const reTag = /(?:服装|穿搭|服饰)(?:的)?\s*(?:tag|Tag|标签)\s*(?:是|为|[:：])\s*([^\n。；;]+)/gi;
      let m;
      while ((m = reTag.exec(txt)) !== null) {
        if (m[1]) rawChunks.push(m[1].split(/(?:作品名|所属作品|角色|出处|来源|分类)(?:是|为|[:：])/)[0]);
      }
      const reDet = /(?:服装)?细节\s*(?:tag|Tag|标签)\s*(?:是|为|[:：])\s*([^\n。；;]+)/gi;
      while ((m = reDet.exec(txt)) !== null) {
        if (m[1]) rawChunks.push(m[1].split(/(?:作品名|所属作品|角色|出处|来源|分类|提示|说明|备注)(?:是|为|[:：])/)[0]);
      }
    }
    if (outfitRec && typeof outfitRec[8] === 'string' && outfitRec[8].trim()) rawChunks.push(outfitRec[8].trim());
    if (outfitRec && typeof outfitRec[9] === 'string' && outfitRec[9].trim()) rawChunks.push(outfitRec[9].trim());
    if (!rawChunks.length && txt) {
      // 兜底：非标准正文时逐行剥离中文前缀与说明段
      const lines = txt.split(/[\r\n]+/);
      for (const line of lines) {
        const stripped = line
          .replace(/^[^a-zA-Z0-9_\{\[]*?(?:tag|Tag|标签|提示词|内容)\s*(?:是|为|[:：])\s*/i, '')
          .replace(/(?:作品名|所属作品|角色|出处|来源|分类|提示|说明|备注)(?:是|为|[:：])[^，,。；;\n]*/g, '')
          .trim();
        if (stripped) rawChunks.push(stripped);
      }
    }
    const kept = [];
    const seen = new Set();
    for (const chunk of rawChunks) {
      const toks = String(chunk).split(/[,，、;；。\r\n]+/);
      for (let tok of toks) {
        tok = tok
          .replace(/[（(][^）)]*[\u4e00-\u9fff][^）)]*[）)]/g, '')
          .replace(/^[\s\u3000:：\-—·•]+|[\s\u3000:：\-—·•]+$/g, '')
          .trim();
        if (!tok) continue;
        // 丢弃任何仍含中文字符或不含英文字母的说明片段
        if (/[\u4e00-\u9fff]/.test(tok)) continue;
        if (!/[a-zA-Z]{2,}/.test(tok)) continue;
        const key = tok.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          kept.push(tok);
        }
      }
    }
    return kept.join(', ');
  }

  async function eggDrawFromAtlasOutfits() {
    if (typeof outfits === 'undefined' || !Array.isArray(outfits) || outfits.length === 0) return null;
    const blockedEntries = new Set(eggCfg.blockedEntryIds || []);
    const total = outfits.length;
    for (let tries = 0; tries < 16; tries++) {
      const idx = Math.floor(Math.random() * total);
      const o = outfits[idx];
      if (!o) continue;
      const eid = `atlas_outfit_${idx}`;
      if (blockedEntries.has(eid)) continue;
      let rawTags = typeof o[3] === 'string' ? o[3] : '';
      if (!rawTags && typeof fetchOutfitContentsByIndices === 'function') {
        try {
          const cm = await fetchOutfitContentsByIndices([idx]);
          rawTags = (cm && cm.get(idx)) || '';
        } catch {}
      }
      const cleanedTags = eggExtractCleanAtlasOutfitTags(rawTags, o);
      if (!cleanedTags) continue;
      const catLabel = String(o[6] || o[7] || '服装库').trim();
      return {
        id: eid,
        packId: '__atlas_outfits__',
        title: String(o[0] || `图鉴服装 #${idx + 1}`),
        pathName: `同人图鉴服装库 / ${catLabel}`,
        slotIdx: 1,
        slotLabel: '图鉴服装',
        modeIdx: 0,
        modeLabel: '通用',
        isNew: false,
        tags: cleanedTags,
        negative: '',
        aspect: '',
        charSlots: [],
        thumbUrl: '',
        authors: '同人图鉴服装库',
        sourceUrl: '',
      };
    }
    return null;
  }

  async function eggCheckCloudUpdate(forceCheck) {
    const url = String(eggCfg.cloudManifestUrl || '').trim();
    if (!url || eggCloudChecking) return;
    const now = Date.now();
    if (!forceCheck && eggCfg.lastCloudCheckAt && (now - eggCfg.lastCloudCheckAt) < 24 * 3600 * 1000) return;
    eggCloudChecking = true;
    try {
      const { res: resp } = await eggFetchWithFallback(url);
      const remoteMf = await resp.json();
      eggCfg.lastCloudCheckAt = now;
      saveEggCfg();
      if (!remoteMf || !remoteMf.packId) return;
      const localMap = await eggIdbGetAllManifests().catch(() => new Map());
      const localMf = localMap.get(remoteMf.packId);
      if (!localMf || String(localMf.version || '') !== String(remoteMf.version || '')) {
        eggCloudUpdateInfo = {
          packId: remoteMf.packId,
          name: remoteMf.name || remoteMf.packId,
          version: remoteMf.version || 'latest',
          count: Number(remoteMf.count) || 0,
          url,
          isNewPack: !localMf
        };
        if (activeTab === 'eggs') renderEggTab();
      } else {
        eggCloudUpdateInfo = null;
      }
    } catch {
      // 仓库尚未上传或离线时静默忽略，不影响本地使用
    } finally {
      eggCloudChecking = false;
    }
  }

  function openEggDB() {
    if (eggDbPromise) return eggDbPromise;
    eggDbPromise = new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) { settled = true; eggDbPromise = null; reject(new Error('打开独立彩蛋库超时（可能被旧页签占用）')); }
      }, 3500);
      try {
        const req = topWin.indexedDB.open(EGG_DB_NAME, EGG_DB_VER);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains('manifests')) db.createObjectStore('manifests', { keyPath: 'packId' });
          if (!db.objectStoreNames.contains('shards')) db.createObjectStore('shards', { keyPath: 'key' });
        };
        req.onsuccess = () => {
          if (settled) { try { req.result.close(); } catch {} return; }
          settled = true; clearTimeout(timer);
          const db = req.result;
          eggDbHandle = db;
          try { db.onversionchange = () => { closeEggDB(); }; } catch {}
          resolve(db);
        };
        req.onerror = () => {
          if (settled) return;
          settled = true; clearTimeout(timer); eggDbPromise = null; reject(req.error || new Error('IndexedDB 打开失败'));
        };
        req.onblocked = () => {
          if (settled) return;
          settled = true; clearTimeout(timer); eggDbPromise = null; reject(new Error('彩蛋库被旧页面阻塞，请刷新页面或点重置'));
        };
      } catch (e) {
        if (!settled) { settled = true; clearTimeout(timer); eggDbPromise = null; reject(e); }
      }
    });
    return eggDbPromise;
  }

  const EGG_DIY_PACK_ID = 'diy_custom_eggs';
  function eggDiyManifest(rows) {
    const clean = Array.isArray(rows) ? rows.filter(eggIsValidEntryRow) : [];
    const mf = {
      packId: EGG_DIY_PACK_ID,
      name: '✏️ 我的自定义彩蛋包',
      version: 'diy-local',
      paths: ['自定义彩蛋'],
      shards: [{ index: 0, count: clean.length }],
      credits: { authors: ['我自己 (DIY)'], sourceTitle: '本地自建自定义彩蛋', sourceUrl: '' },
    };
    return eggBuildManifestIndex(mf, [clean]);
  }
  function eggGetDiyRows() {
    return Array.isArray(eggCfg.diyCustomRows) ? eggCfg.diyCustomRows.filter(eggIsValidEntryRow) : [];
  }
  function eggBuildAdhocCustomEntry({ id, title, tags, carrier = '' } = {}) {
    const t = String(title || '').trim().slice(0, 40) || '自定义彩蛋';
    const raw = String(tags || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 500);
    if (!raw) return null;
    return {
      id: String(id || ('diy_adhoc_' + Date.now())),
      packId: EGG_DIY_PACK_ID,
      packName: '✏️ 我的自定义彩蛋包',
      title: t,
      pathName: '自定义彩蛋',
      slotIdx: 0, slot: 'scene', slotLabel: '情景/动作',
      modeIdx: 0, mode: 'any', modeLabel: '通用',
      isNew: true, isDiyCustom: true,
      tags: raw, negative: '', aspect: '', charSlots: [], thumbUrl: '',
      customCarrier: String(carrier || '').trim(),
      authors: '我自己 (DIY)', sourceUrl: '',
    };
  }
  async function eggSaveDiyRows(rows) {
    const clean = (Array.isArray(rows) ? rows : []).filter(eggIsValidEntryRow);
    eggCfg.diyCustomRows = clean;
    saveEggCfg();
    if (!clean.length) {
      try {
        const db = await openEggDB();
        await new Promise((res) => {
          const tx = db.transaction(['manifests', 'shards'], 'readwrite');
          tx.objectStore('manifests').delete(EGG_DIY_PACK_ID);
          tx.objectStore('shards').delete(`${EGG_DIY_PACK_ID}::0`);
          tx.oncomplete = tx.onerror = () => res();
        });
      } catch {}
      if (eggManifestsCache) eggManifestsCache.delete(EGG_DIY_PACK_ID);
      eggShardLRU.delete(`${EGG_DIY_PACK_ID}::0`);
      eggClearAllBags();
      return null;
    }
    const mf = eggDiyManifest(clean);
    try {
      const db = await openEggDB();
      await new Promise((res) => {
        const tx = db.transaction(['manifests', 'shards'], 'readwrite');
        tx.objectStore('manifests').put(mf);
        tx.objectStore('shards').put({ key: `${EGG_DIY_PACK_ID}::0`, packId: EGG_DIY_PACK_ID, index: 0, entries: clean });
        tx.oncomplete = tx.onerror = () => res();
      });
    } catch {}
    if (!eggManifestsCache) eggManifestsCache = new Map();
    eggManifestsCache.set(EGG_DIY_PACK_ID, mf);
    eggShardLRU.set(`${EGG_DIY_PACK_ID}::0`, clean);
    eggCfg.packEnabled[EGG_DIY_PACK_ID] = true;
    saveEggCfg();
    eggClearAllBags();
    return mf;
  }
  async function eggUpsertDiyEntry({ id, title, tags, carrier = '' } = {}) {
    const raw = String(tags || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 500);
    if (!raw) throw new Error('请输入自定义彩蛋内容或英文 Tag');
    const t = String(title || '').trim().slice(0, 40) || raw.slice(0, 16);
    const eid = String(id || ('diy_egg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)));
    const row = [eid, t, 0, 0, 0, 1, raw, [], '', '', '', null, ''];
    const list = eggGetDiyRows().slice();
    const idx = list.findIndex((r) => String(r[0]) === eid);
    if (idx >= 0) list[idx] = row;
    else list.unshift(row);
    if (!eggCfg.entryCarrierMap || typeof eggCfg.entryCarrierMap !== 'object') eggCfg.entryCarrierMap = {};
    if (carrier) eggCfg.entryCarrierMap[eid] = String(carrier);
    else delete eggCfg.entryCarrierMap[eid];
    const mf = await eggSaveDiyRows(list);
    return { ...eggRowToObj(mf, row), isDiyCustom: true, customCarrier: String(carrier || '') };
  }
  async function eggDeleteDiyEntry(id) {
    const eid = String(id || '');
    const list = eggGetDiyRows().filter((r) => String(r[0]) !== eid);
    if (eggCfg.entryCarrierMap) delete eggCfg.entryCarrierMap[eid];
    await eggSaveDiyRows(list);
    if (eggActiveCurrent && String(eggActiveCurrent.id) === eid) eggActiveCurrent = null;
    if (eggActiveBundle.length) eggActiveBundle = eggActiveBundle.filter((x) => String(x?.id) !== eid);
  }

  async function eggIdbGetAllManifests() {
    const syncDiy = (map) => {
      const diy = eggGetDiyRows();
      if (diy.length && !map.has(EGG_DIY_PACK_ID)) map.set(EGG_DIY_PACK_ID, eggDiyManifest(diy));
      return map;
    };
    if (eggManifestsCache) return syncDiy(eggManifestsCache);
    try {
      const db = await openEggDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('manifests', 'readonly');
        const req = tx.objectStore('manifests').getAll();
        req.onsuccess = () => {
          eggManifestsCache = new Map();
          for (const m of (req.result || [])) {
            eggManifestsCache.set(m.packId, m);
            eggApplyDefaultStyleBlocks(m);
          }
          resolve(syncDiy(eggManifestsCache));
        };
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      const diy = eggGetDiyRows();
      if (diy.length) {
        eggManifestsCache = new Map([[EGG_DIY_PACK_ID, eggDiyManifest(diy)]]);
        return eggManifestsCache;
      }
      throw err;
    }
  }


  // ---------- Step 1: 预计算分类树索引 + 预览图解析（0ms 开目录、跳过无关分片） ----------
  function eggResolveThumbUrl(manifest, thumb) {
    const t = String(thumb || '').trim();
    if (!t) return '';
    if (/^(?:https?:|data:|blob:)/i.test(t)) return t;
    const base = String((manifest && manifest.assetBaseUrl) || '').trim();
    if (!base) return t;
    return base.replace(/\/+$/, '') + '/' + t.replace(/^\/+/, '');
  }

  function eggBuildManifestIndex(manifest, shardArrays) {
    if (!manifest || !Array.isArray(shardArrays)) return manifest;
    const paths = Array.isArray(manifest.paths) ? manifest.paths : [];
    const pathCounts = new Array(paths.length).fill(0);
    const l1Map = new Map();
    const shardMetas = Array.isArray(manifest.shards) ? manifest.shards : [];
    let total = 0, newCount = 0, previewCount = 0;

    for (let sIdx = 0; sIdx < shardArrays.length; sIdx++) {
      const rows = Array.isArray(shardArrays[sIdx]) ? shardArrays[sIdx] : [];
      const pSet = new Set();
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (!Array.isArray(r)) continue;
        total++;
        if (r[5] & 1) newCount++;
        if (r[10] && String(r[10]).trim()) previewCount++;
        const pIdx = Number(r[2]);
        if (pIdx >= 0 && pIdx < paths.length) {
          pathCounts[pIdx]++;
          pSet.add(pIdx);
          const l1 = String(paths[pIdx] || '未分组').split(' / ')[0] || '未分组';
          l1Map.set(l1, (l1Map.get(l1) || 0) + 1);
        }
      }
      if (!shardMetas[sIdx]) shardMetas[sIdx] = { index: sIdx, count: rows.length };
      shardMetas[sIdx].index = sIdx;
      shardMetas[sIdx].count = rows.length;
      shardMetas[sIdx].pathIndices = Array.from(pSet).sort((a, b) => a - b);
    }

    const l1Counts = [];
    for (const [name, count] of l1Map.entries()) l1Counts.push({ name, count });

    manifest.indexVersion = 2;
    manifest.count = total;
    manifest.newCount = newCount;
    manifest.previewCount = previewCount;
    manifest.hasPreviews = previewCount > 0;
    manifest.pathCounts = pathCounts;
    manifest.l1Counts = l1Counts;
    manifest.shards = shardMetas;
    if (!manifest.credits || typeof manifest.credits !== 'object') {
      manifest.credits = { authors: ['原作者'], sourceTitle: manifest.name || manifest.packId || '', sourceUrl: '' };
    }
    if (!Array.isArray(manifest.credits.authors) || !manifest.credits.authors.length) {
      manifest.credits.authors = [manifest.author || '原作者'];
    }
    return manifest;
  }

  async function eggEnsurePackIndexed(manifest) {
    if (!manifest || !manifest.packId) return manifest;
    const hasPathCounts = Array.isArray(manifest.pathCounts) && manifest.pathCounts.length === (manifest.paths || []).length;
    const hasL1Counts = Array.isArray(manifest.l1Counts);
    const hasShardMap = Array.isArray(manifest.shards) && manifest.shards.every((s) => Array.isArray(s.pathIndices));
    if (manifest.indexVersion >= 2 && hasPathCounts && hasL1Counts && hasShardMap && typeof manifest.previewCount === 'number') {
      return manifest;
    }
    const shardArrays = [];
    for (let i = 0; i < (manifest.shards || []).length; i++) {
      shardArrays.push(await eggIdbGetShard(manifest.packId, i));
    }
    eggBuildManifestIndex(manifest, shardArrays);
    try {
      const db = await openEggDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('manifests', 'readwrite');
        tx.objectStore('manifests').put(manifest);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {}
    return manifest;
  }

  async function eggIdbSavePack(manifest, shardArrays) {
    if (!manifest || !manifest.packId) throw new Error('彩蛋包清单缺少 packId');
    const { cleanShards } = eggValidateShardsStrict(manifest, shardArrays, '彩蛋包');
    const prevMf = (await eggIdbGetAllManifests().catch(() => new Map())).get(manifest.packId);
    const prevShardCnt = prevMf && Array.isArray(prevMf.shards) ? prevMf.shards.length : 0;
    eggBuildManifestIndex(manifest, cleanShards);
    const db = await openEggDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['manifests', 'shards'], 'readwrite');
      tx.objectStore('manifests').put(manifest);
      const sStore = tx.objectStore('shards');
      for (let i = 0; i < cleanShards.length; i++) {
        sStore.put({ key: `${manifest.packId}::${i}`, packId: manifest.packId, index: i, entries: cleanShards[i] });
      }
      for (let i = cleanShards.length; i < prevShardCnt; i++) {
        try { sStore.delete(`${manifest.packId}::${i}`); } catch {}
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    if (!eggManifestsCache) eggManifestsCache = new Map();
    eggManifestsCache.set(manifest.packId, manifest);
    for (const k of Array.from(eggShardLRU.keys())) if (k.startsWith(`${manifest.packId}::`)) eggShardLRU.delete(k);
    if (eggActiveCurrent && eggActiveCurrent.packId === manifest.packId) eggActiveCurrent = null;
    if (eggActiveBundle.length) eggActiveBundle = eggActiveBundle.filter((x) => x && x.packId !== manifest.packId);
    if (!(manifest.packId in eggCfg.packEnabled)) {
      eggCfg.packEnabled[manifest.packId] = true;
    }
    if (eggCfg.styleAutoBlockedPacks) delete eggCfg.styleAutoBlockedPacks[manifest.packId];
    eggApplyDefaultStyleBlocks(manifest);
    saveEggCfg();
    eggViewPackId = manifest.packId;
    eggViewL1 = '__ALL__';
    eggViewL2 = '__ALL__';
    eggViewPath = '__ALL__';
    eggViewPage = 1;
    eggClearAllBags();
  }

  function eggIdbDeletePack(packId) { return withEggLock(async () => {
    const db = await openEggDB();
    const mf = (await eggIdbGetAllManifests()).get(packId);
    const shardCnt = mf && Array.isArray(mf.shards) ? mf.shards.length : 64;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['manifests', 'shards'], 'readwrite');
      tx.objectStore('manifests').delete(packId);
      const sStore = tx.objectStore('shards');
      for (let i = 0; i < shardCnt; i++) sStore.delete(`${packId}::${i}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    if (eggManifestsCache) eggManifestsCache.delete(packId);
    for (const k of Array.from(eggShardLRU.keys())) if (k.startsWith(`${packId}::`)) eggShardLRU.delete(k);
    delete eggCfg.packEnabled[packId];
    delete eggCfg.packBlockedPaths[packId];
    if (packId === EGG_DIY_PACK_ID) eggCfg.diyCustomRows = [];
    if (eggActiveCurrent && eggActiveCurrent.packId === packId) eggActiveCurrent = null;
    if (eggActiveBundle.length) eggActiveBundle = eggActiveBundle.filter((x) => x && x.packId !== packId);
    if (eggViewPackId === packId) { eggViewPackId = ''; eggViewL1 = '__ALL__'; eggViewL2 = '__ALL__'; eggViewPath = '__ALL__'; eggViewPage = 1; }
    saveEggCfg();
    eggClearAllBags();
  }); }

  function eggIdbClearAll() { return withEggLock(async () => {
    try {
      const db = await openEggDB();
      await new Promise((resolve) => {
        try {
          const tx = db.transaction(['manifests', 'shards'], 'readwrite');
          tx.objectStore('manifests').clear();
          tx.objectStore('shards').clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch { resolve(); }
      });
    } catch {}
    // 注意：绝不对当前活跃库 EGG_DB_NAME 调用 deleteDatabase（在手机 WebView/热重载下极易触发永久 pending-delete 锁死），仅清空 objectStore 即可 100% 彻底清库
    eggManifestsCache = new Map();
    eggShardLRU.clear();
    eggClearAllBags();
    eggActiveCurrent = null;
    eggActiveBundle = [];
    eggLocked = false;
    eggViewPackId = '';
    eggViewL1 = '__ALL__';
    eggViewL2 = '__ALL__';
    eggViewPath = '__ALL__';
    eggViewSearch = '';
    eggViewPage = 1;
    eggExpandedCardId = '';
    eggCfg.packEnabled = {};
    eggCfg.packBlockedPaths = {};
    eggCfg.blockedEntryIds = [];
    eggCfg.blockedEntryMeta = {};
    eggCfg.styleAutoBlockedPacks = {};
    eggCfg.onlyNew = false;
    eggClearSendHistory();
    for (const oldKey of ['st_fanwork_egg_cfg_v2', 'st_fanwork_egg_cfg_v1', 'st_fanwork_egg_bags_v1', EGG_BAGS_KEY, EGG_HISTORY_KEY]) {
      try { topWin.localStorage.removeItem(oldKey); } catch {}
    }
    saveEggCfg();
  }); }

  async function eggIdbGetShard(packId, shardIdx) {
    const k = `${packId}::${shardIdx}`;
    if (eggShardLRU.has(k)) {
      const val = eggShardLRU.get(k);
      eggShardLRU.delete(k);
      eggShardLRU.set(k, val);
      return val;
    }
    if (packId === EGG_DIY_PACK_ID && shardIdx === 0) {
      const diy = eggGetDiyRows();
      if (diy.length) { eggShardLRU.set(k, diy); return diy; }
    }
    const db = await openEggDB();
    const entries = await new Promise((resolve, reject) => {
      const tx = db.transaction('shards', 'readonly');
      const req = tx.objectStore('shards').get(k);
      req.onsuccess = () => resolve((req.result && req.result.entries) || []);
      req.onerror = () => reject(req.error);
    });
    eggShardLRU.set(k, entries);
    if (eggShardLRU.size > 3) eggShardLRU.delete(eggShardLRU.keys().next().value);
    return entries;
  }

  // ---------- 纯前端 ZIP / GZIP / DOCX 解析 ----------
  async function eggDecompressStream(u8, format) {
    const DS = (typeof topWin !== 'undefined' && topWin && typeof topWin.DecompressionStream === 'function')
      ? topWin.DecompressionStream
      : (typeof DecompressionStream === 'function' ? DecompressionStream : null);
    if (!DS) throw new Error('当前浏览器不支持原生 DecompressionStream');
    const Resp = (typeof topWin !== 'undefined' && topWin && typeof topWin.Response === 'function') ? topWin.Response : Response;
    const ds = new DS(format);
    const outPromise = new Resp(ds.readable).arrayBuffer();
    const writer = ds.writable.getWriter();
    await writer.write(u8);
    await writer.close();
    return new Uint8Array(await outPromise);
  }

  async function eggUnzipEntries(arrayBuffer, filterFn) {
    const u8 = new Uint8Array(arrayBuffer);
    const dv = new DataView(arrayBuffer);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65558); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('无效的 ZIP / DOCX 文件格式');
    const cdCount = dv.getUint16(eocd + 10, true);
    const cdOffset = dv.getUint32(eocd + 16, true);
    const results = new Map();
    const td = new TextDecoder('utf-8');
    let ptr = cdOffset, encryptedHit = false;
    for (let i = 0; i < cdCount; i++) {
      if (ptr + 46 > u8.length || dv.getUint32(ptr, true) !== 0x02014b50) break;
      const gpFlags = dv.getUint16(ptr + 8, true);
      const compMethod = dv.getUint16(ptr + 10, true);
      const compSize = dv.getUint32(ptr + 20, true);
      const nameLen = dv.getUint16(ptr + 28, true);
      const extraLen = dv.getUint16(ptr + 30, true);
      const commLen = dv.getUint16(ptr + 32, true);
      const lfhOffset = dv.getUint32(ptr + 42, true);
      const name = td.decode(u8.subarray(ptr + 46, ptr + 46 + nameLen));
      ptr += 46 + nameLen + extraLen + commLen;
      if ((gpFlags & 1) || compMethod === 99) { encryptedHit = true; continue; }
      if (filterFn && !filterFn(name)) continue;
      if (lfhOffset + 30 > u8.length) continue;
      const lNameLen = dv.getUint16(lfhOffset + 26, true);
      const lExtraLen = dv.getUint16(lfhOffset + 28, true);
      const dataStart = lfhOffset + 30 + lNameLen + lExtraLen;
      const slice = u8.subarray(dataStart, dataStart + compSize);
      if (compMethod === 0) results.set(name, slice);
      else if (compMethod === 8) results.set(name, await eggDecompressStream(slice, 'deflate-raw'));
    }
    if (encryptedHit && results.size === 0) throw new Error('该 ZIP 已加密，请先本地解压后再导入里面的 .docx 或分片 .zip');
    return results;
  }

  // ---------- v3 通用化清洗器 ----------
  const EGG_SLOT_NAMES = ['scene', 'outfit', 'composition', 'style', 'race_mod'];
  const EGG_SLOT_LABELS = ['情景/动作', '穿搭/服装', '构图/分镜', '画风/画师', '种族/变体'];
  const EGG_MODE_NAMES = ['any', 'solo', 'duo', 'group'];
  const EGG_MODE_LABELS = ['通用', '单人', '双人', '多人'];
  const EGG_COUNT_SET = new Set([
    '1girl','1boy','2girls','2boys','3girls','3boys','4girls','4boys',
    'multiple girls','multiple boys','solo','girl','boy','1other','2others',
    'solo focus','female focus','male focus'
  ]);
  const EGG_QUAL_SET = new Set([
    'masterpiece','best quality','very aesthetic','aesthetic','absurdres',
    'highres','newest','amazing quality','ultra-detailed','ultra detailed',
    'no text','watermark','signature','username','logo','official art',
    'year 2023','year 2024','year 2025','year 2026'
  ]);
  const EGG_HAIR_EYE_RE = /^(?:(?:blonde|black|white|silver|grey|gray|brown|red|pink|blue|green|purple|orange|yellow|aqua|lavender|crimson|golden|amber|violet|emerald|dark|light|pale|multicolored|two-tone|gradient|streaked)\s+(?:hair|eyes)|(?:long|short|medium|very long|absurdly long|floating|messy|wavy|curly|straight|spiky|bob|hime)\s+hair|twintails|ponytail|high ponytail|low ponytail|side ponytail|twin braids|single braid|braid|ahoge|blunt bangs|sidelocks|hair between eyes|hair over one eye|parted bangs|drill hair|hair bun|double bun|heterochromia|(?:flat chest|flatchest|small breasts|medium breasts|large breasts|huge breasts|gigantic breasts)|(?:dark-skinned|dark skin|tan|tanned|pale skin|brown skin|black skin|white skin)(?:\s+(?:female|male|girl|boy))?)$/i;
  const EGG_HAIR_EYE_CN_RE = /^(?:白发|黑发|金发|红发|蓝发|银发|粉发|紫发|棕发|绿发|长发|短发|双马尾|单马尾|波波头|姬发式|红瞳|蓝瞳|绿瞳|金瞳|紫瞳|异色瞳|短发女性|长发女性|苗条的女性|纤细的女性|丰满的女性|平胸|巨乳|黑皮|小麦色皮肤|白皙皮肤)$/;

  function eggSplitTokens(str) {
    if (!str) return [];
    const s = String(str).replace(/\r\n/g, '\n').replace(/\n/g, ',').replace(/\u00a0/g, ' ');
    const out = [];
    let buf = '', db = 0, dk = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '{') { db++; buf += ch; }
      else if (ch === '}') { db = Math.max(0, db - 1); buf += ch; }
      else if (ch === '[') { dk++; buf += ch; }
      else if (ch === ']') { dk = Math.max(0, dk - 1); buf += ch; }
      else if ((ch === ',' || ch === '，' || ch === '、' || ch === '；') && db === 0 && dk === 0) {
        const t = buf.trim();
        if (t) out.push(t);
        buf = '';
      } else { buf += ch; }
    }
    const last = buf.trim();
    if (last) out.push(last);
    return out;
  }

  function eggCleanPrompt(promptStr, slotIdx, audit) {
    const toks = eggSplitTokens(promptStr);
    const kept = [];
    const seen = new Set();
    for (let tok of toks) {
      tok = tok.replace(/\s+/g, ' ').trim();
      if (eggCfg.importFixSyntax) {
        if (slotIdx !== 3 && /^-?(?:[3-9]|\d{2,})(?:\.\d+)?::/.test(tok)) {
          tok = tok.replace(/^-?\d+(?:\.\d+)?::(.*?)(?:::)?$/, '$1').trim();
          audit.fixedSyntax++;
        }
        for (const [op, cl] of [['{', '}'], ['[', ']']]) {
          const d = (tok.split(op).length - 1) - (tok.split(cl).length - 1);
          if (d > 0) { tok += cl.repeat(d); audit.fixedSyntax++; }
          else if (d < 0) { tok = op.repeat(-d) + tok; audit.fixedSyntax++; }
        }
        if ((tok.split('::').length - 1) % 2 === 1) {
          tok = /^-?\d+(?:\.\d+)?::/.test(tok) ? (tok + '::') : tok.replace(/::/g, '');
          audit.fixedSyntax++;
        }
      }
      let norm = tok.replace(/^[\{\[]+|[\}\]]+$/g, '').trim();
      const wm = norm.match(/^-?\d+(?:\.\d+)?::(.*?)::$/);
      if (wm) norm = wm[1].trim();
      norm = norm.toLowerCase().replace(/_/g, ' ');
      if (!norm) continue;
      if (slotIdx !== 3) {
        if (eggCfg.importStripCounts && EGG_COUNT_SET.has(norm)) { audit.strippedCounts++; continue; }
        if (eggCfg.importStripQuality && (EGG_QUAL_SET.has(norm) || /^year\s*20\d\d$/i.test(norm) || /(?:^|\b)artist\s*:/i.test(tok))) { audit.strippedQuality++; continue; }
        if (eggCfg.importStripAppearance && slotIdx !== 4 && (EGG_HAIR_EYE_RE.test(norm) || EGG_HAIR_EYE_CN_RE.test(norm))) { audit.strippedAppearance++; continue; }
      } else {
        if (eggCfg.importStripCounts && EGG_COUNT_SET.has(norm)) { audit.strippedCounts++; continue; }
        if (eggCfg.importStripAppearance && (EGG_HAIR_EYE_RE.test(norm) || EGG_HAIR_EYE_CN_RE.test(norm))) { audit.strippedAppearance++; continue; }
      }
      const key = tok.toLowerCase();
      if (!seen.has(key)) { seen.add(key); kept.push(tok); }
    }
    return kept.join(', ');
  }

  function eggDetermineSlotIdx(pathStr) {
    if (/画师|画风|各种风格/.test(pathStr)) return 3;
    if (/服饰|服装|穿搭|衣柜/.test(pathStr)) return 1;
    if (/人外|种族/.test(pathStr)) return 4;
    if (/视角|打光|构图|漫画/.test(pathStr)) return 2;
    return 0;
  }

  function eggDetectModeIdx(rawText, cpLen) {
    if (cpLen >= 3) return 3;
    if (cpLen === 2) return 2;
    const low = String(rawText || '').toLowerCase();
    if (/3girls|4girls|multiple girls|multiple boys/.test(low)) return 3;
    if (/2girls|2boys|1girl,\s*1boy|couple|2cut/.test(low)) return 2;
    if (cpLen === 1 || /1girl|1boy|solo/.test(low)) return 1;
    return 0;
  }

  function eggIsPromptLine(t) {
    if (!t || /^(?:Sampler|Steps|CFG|Seed|Model|Resolution|Size|Scale|负面提示词|Negative|UC|ps|PS|注)[:：]/i.test(t)) return false;
    if (/^(?:char\s*\d+|角色\s*\d+|人物\s*\d+)\s*[:：]/i.test(t)) return true;
    if (t.includes('::') || t.includes('{{') || t.includes('[[')) return true;
    const ascii = (t.match(/[a-zA-Z]/g) || []).length;
    const seps = (t.match(/[,，、；]/g) || []).length;
    return (ascii >= 10 && seps >= 1) || (seps >= 3 && t.length >= 16) || (ascii / Math.max(1, t.length) > 0.55 && t.length >= 15);
  }

  function eggBuildShardedFromRawItems(meta, rawItems) {
    const audit = { strippedCounts: 0, strippedAppearance: 0, strippedArtists: 0, strippedQuality: 0, fixedSyntax: 0, excludedByPath: 0, remainingIssues: 0 };
    const excludeKws = String(eggCfg.importExcludePaths || '').split(/[,，\n]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    const shardSize = Math.max(200, Math.min(5000, Number(eggCfg.importShardSize) || 1500));
    const paths = [], pathMap = new Map(), tuples = [];
    let newCount = 0;
    const packId = meta.packId || ('egg_' + Math.abs(Array.from(meta.name).reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0)).toString(36));

    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      const ps = (Array.isArray(it.path) ? it.path.join(' / ') : String(it.path || '')) || '未分组';
      if (excludeKws.some((kw) => ps.toLowerCase().includes(kw))) { audit.excludedByPath++; continue; }
      const slotIdx = eggDetermineSlotIdx(ps);
      const cleanTags = eggCleanPrompt(it.tags || '', slotIdx, audit);
      const charSlots = [];
      if (slotIdx !== 3 && Array.isArray(it.charPrompts)) {
        for (const cp of it.charPrompts) {
          const ct = typeof cp === 'string' ? cp : (cp && cp.prompt ? cp.prompt : '');
          const cc = eggCleanPrompt(ct, slotIdx, audit);
          if (cc) charSlots.push(cc);
        }
      }
      if (!cleanTags && !charSlots.length) continue;
      let pIdx = pathMap.get(ps);
      if (pIdx === undefined) { pIdx = paths.length; pathMap.set(ps, pIdx); paths.push(ps); }
      const modeIdx = eggDetectModeIdx(it.tags, charSlots.length);
      const fullTxt = cleanTags + ' ' + charSlots.join(' ');
      let flags = 0;
      if (it.isNew) { flags |= 1; newCount++; }
      if (/\bpov\b/i.test(fullTxt)) flags |= 2;
      if (/[\u4e00-\u9fff\uac00-\ud7af]/.test(fullTxt)) flags |= 4;
      if (slotIdx === 1) flags |= 8;
      if (meta.model === 'NAI-V4.5') flags |= 16;
      const rawT = String(it.title || `条目 ${tuples.length + 1}`).trim();
      const aspect = /横图|宽屏/.test(rawT) ? 'landscape' : (/竖图|长图/.test(rawT) ? 'portrait' : '');
      const title = rawT.replace(/[（(][^）)]{5,}[）)]/g, '').trim() || rawT;
      tuples.push([it.id || `${packId}_${tuples.length + 1}`, title, pIdx, slotIdx, modeIdx, flags, cleanTags, charSlots, String(it.negative || '').trim(), aspect, String(it.thumb || '')]);
    }

    const shardArrays = [], shardMetas = [];
    for (let s = 0; s < tuples.length; s += shardSize) {
      const chunk = tuples.slice(s, s + shardSize);
      shardMetas.push({ index: shardArrays.length, count: chunk.length });
      shardArrays.push(chunk);
    }
    const manifest = {
      schema: 'egg-sharded-v2',
      packId,
      name: meta.name,
      model: meta.model || 'NAI-V5',
      version: meta.version || new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString().slice(0, 10),
      count: tuples.length,
      newCount,
      shardSize,
      assetBaseUrl: meta.assetBaseUrl || '',
      credits: meta.credits || { authors: [meta.author || '原作者'], sourceTitle: meta.name, sourceUrl: '', note: '原词库版权归原作者所有，本扩展仅做前端分片与通用化适配。' },
      audit,
      paths,
      shards: shardMetas,
    };
    return { manifest, shardArrays };
  }

  function eggImportFile(file) { return withEggLock(async () => {
    const name = file.name || 'pack';
    const low = name.toLowerCase();
    const buf = await file.arrayBuffer();
    const u8Head = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
    const isPkZip = u8Head.length >= 4 && u8Head[0] === 0x50 && u8Head[1] === 0x4b && u8Head[2] === 0x03 && u8Head[3] === 0x04;
    const isGzip = u8Head.length >= 2 && u8Head[0] === 0x1f && u8Head[1] === 0x8b;
    const td = new TextDecoder('utf-8');

    let treatAsDocx = low.endsWith('.docx');
    let treatAsEggZip = low.endsWith('.zip');
    if (isPkZip && !treatAsDocx && !treatAsEggZip) {
      // Android 文件管理器去掉后缀时，按容器内容自动识别是 egg-sharded-v2 ZIP 还是 DOCX
      const peek = await eggUnzipEntries(buf, (n) => n === 'egg_manifest.json' || n === 'word/document.xml');
      if (peek.has('egg_manifest.json')) treatAsEggZip = true;
      else if (peek.has('word/document.xml')) treatAsDocx = true;
    }

    if (treatAsDocx) {
      const files = await eggUnzipEntries(buf, (n) => n === 'word/document.xml');
      const xmlBytes = files.get('word/document.xml');
      if (!xmlBytes) throw new Error('DOCX 中未找到 word/document.xml');
      const doc = new DOMParser().parseFromString(td.decode(xmlBytes), 'application/xml');
      const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
      const pNodes = doc.getElementsByTagNameNS(W_NS, 'p');
      const rawItems = [], hStack = {};
      let inBody = false, curTitle = null, curTags = [], curCps = [], curNeg = [], curNew = false, curPath = [];
      const flush = () => {
        if (curTags.length || curCps.length) rawItems.push({ title: curTitle || '', path: curPath.slice(), tags: curTags.join(', '), negative: curNeg.join(', '), isNew: curNew, charPrompts: curCps.slice(), thumb: '' });
        curTitle = null; curTags = []; curCps = []; curNeg = []; curNew = false;
      };
      const walkP = (el, out) => {
        for (let c = el.firstChild; c; c = c.nextSibling) {
          if (c.nodeType !== 1) continue;
          const ln = c.localName || c.nodeName || '';
          if (ln === 't') out.push(c.textContent || '');
          else if (ln === 'br' || ln === 'cr' || ln === 'tab') out.push(', ');
          else walkP(c, out);
        }
      };
      for (let i = 0; i < pNodes.length; i++) {
        const p = pNodes[i];
        const parts = [];
        walkP(p, parts);
        const txt = parts.join('').replace(/\u00a0/g, ' ').trim();
        if (!txt) continue;
        if (txt.includes('以下正文')) { inBody = true; continue; }
        if (!inBody) continue;
        if (txt === '页尾') break;
        const olNodes = p.getElementsByTagNameNS(W_NS, 'outlineLvl');
        const hlNodes = p.getElementsByTagNameNS(W_NS, 'highlight');
        let isMag = false;
        for (let j = 0; j < hlNodes.length; j++) if ((hlNodes[j].getAttributeNS(W_NS, 'val') || hlNodes[j].getAttribute('w:val')) === 'magenta') { isMag = true; break; }
        if (olNodes.length) {
          flush();
          const lvl = parseInt(olNodes[0].getAttributeNS(W_NS, 'val') || olNodes[0].getAttribute('w:val') || '0', 10);
          hStack[lvl] = txt;
          for (const k of Object.keys(hStack)) if (Number(k) > lvl) delete hStack[k];
          curPath = Object.keys(hStack).map(Number).sort((a, b) => a - b).map((k) => hStack[k]);
          continue;
        }
        if (/^负面提示词[:：]/.test(txt)) { const nb = txt.replace(/^负面提示词[:：]/, '').trim(); if (nb) curNeg.push(nb); continue; }
        if (/^(?:Sampler|Steps|CFG|Seed|Model|Resolution|Size|Scale|ps|PS|注)[:：]/i.test(txt)) continue;
        const mcp = txt.match(/^(?:char\s*\d+|角色\s*\d+|人物\s*\d+)\s*[:：]\s*(.+)$/i);
        if (mcp) { curCps.push(mcp[1].trim()); if (isMag) curNew = true; continue; }
        if (eggIsPromptLine(txt)) { curTags.push(txt.replace(/^\d+[，,\.、]\s*/, '')); if (isMag) curNew = true; }
        else { flush(); curTitle = txt; curNew = isMag; }
      }
      flush();
      const stem = name.replace(/\.docx$/i, '');
      const model = /N5/i.test(stem) ? 'NAI-V5' : 'NAI-V4.5';
      const vm = stem.match(/(\d{4}\.\d{1,2}\.\d{1,2})/);
      const built = eggBuildShardedFromRawItems({
        name: `一般所长（戒红所） · ${stem}`,
        author: '一般所长（戒红所）',
        model,
        version: (vm ? vm[1] : new Date().toISOString().slice(0, 10)) + '-docx',
        credits: { authors: ['一般所长（戒红所）'], contributors: ['御堂/神宫寺', 'KKO', '泡面', '七号', '某别姓人士', '梦神', 'Enter', '@Antimomi642'], sourceTitle: stem, sourceUrl: 'https://ngabbs.com/read.php?tid=46533889', note: '原法典版权归原作者所有。' },
      }, rawItems);
      if (!built.manifest || built.manifest.count === 0) throw new Error('DOCX 中未提取到有效彩蛋词条（已拒绝空包覆盖本地旧库）');
      await eggIdbSavePack(built.manifest, built.shardArrays);
      return built.manifest;
    }

    if (treatAsEggZip || isPkZip) {
      const files = await eggUnzipEntries(buf, (n) => n === 'egg_manifest.json' || n.startsWith('shards/'));
      const mfBytes = files.get('egg_manifest.json');
      if (!mfBytes) throw new Error('ZIP 中未找到 egg_manifest.json');
      const manifest = JSON.parse(td.decode(mfBytes));
      if (!manifest || !manifest.packId || !Array.isArray(manifest.shards) || manifest.shards.length === 0) {
        throw new Error('ZIP 中 egg_manifest.json 无效或分片为空（已拒绝覆盖本地旧库）');
      }
      const shardArrays = [];
      for (let i = 0; i < manifest.shards.length; i++) {
        const sm = manifest.shards[i];
        if (!sm || typeof sm.file !== 'string' || !sm.file.trim()) {
          throw new Error(`本地彩蛋清单第 ${i + 1} 个分片缺少有效的 file 字段（已拒绝覆盖本地旧库）`);
        }
        const sBytes = files.get(sm.file);
        if (!sBytes) {
          throw new Error(`本地彩蛋 ZIP 缺少第 ${i + 1} 个分片文件 ${sm.file}（已拒绝覆盖本地旧库）`);
        }
        const rawJsonBytes = sm.file.endsWith('.gz') ? await eggDecompressStream(sBytes, 'gzip') : sBytes;
        const parsedRows = JSON.parse(td.decode(rawJsonBytes));
        if (!Array.isArray(parsedRows)) {
          throw new Error(`本地彩蛋第 ${i + 1} 个分片格式错误（非数组；已拒绝覆盖本地旧库）`);
        }
        shardArrays.push(parsedRows);
      }
      const { cleanShards } = eggValidateShardsStrict(manifest, shardArrays, '本地彩蛋包');
      await eggIdbSavePack(manifest, cleanShards);
      return manifest;
    }

    const jsonBytes = (low.endsWith('.gz') || isGzip) ? await eggDecompressStream(new Uint8Array(buf), 'gzip') : new Uint8Array(buf);
    const data = JSON.parse(td.decode(jsonBytes));
    const codexId = String(data.id || data.packId || name.replace(/\.json(\.gz)?$/i, ''));
    const rawItems = (Array.isArray(data.entries) ? data.entries : []).map((e) => {
      const img = String(e.image || e.thumb || '').trim();
      const webp = img.replace(/\.(jpg|jpeg|png)$/i, '.webp');
      return {
        id: e.id, title: e.title || '', path: e.path || (e.sourcePath ? String(e.sourcePath).split(' / ') : []),
        tags: e.tags || '', negative: e.negative || '', isNew: Boolean(e.isNew),
        charPrompts: e.characterPrompts || (Array.isArray(e.charSlots) ? e.charSlots.map((c) => (typeof c === 'string' ? c : c.prompt)) : []),
        thumb: img && !/^https?:\/\//i.test(img) ? `${codexId}/${webp}` : img,
      };
    });
    const author = (data.credits && Array.isArray(data.credits.authors) && data.credits.authors[0]) || data.author || '原作者';
    const built = eggBuildShardedFromRawItems({
      packId: codexId, name: data.name || `${author} · ${data.title || codexId}`, author,
      model: data.model || (/5/.test(codexId) ? 'NAI-V5' : 'NAI-V4.5'), version: data.version || new Date().toISOString().slice(0, 10),
      assetBaseUrl: data.assetBaseUrl || 'https://assets.quicktagcloud.com/cards/',
      credits: data.credits || { authors: [author], sourceTitle: data.title || codexId, sourceUrl: `https://novelai.quicktagcloud.com/?codex=${codexId}`, note: '原词库版权归原作者所有。' },
    }, rawItems);
    if (!built.manifest || built.manifest.count === 0) throw new Error('JSON 中有效彩蛋词条为 0（已拒绝空包覆盖本地旧库）');
    await eggIdbSavePack(built.manifest, built.shardArrays);
    return built.manifest;
  }); }

  function eggBuildCloudFallbacks(rawUrl) {
    const clean = String(rawUrl || '').trim();
    if (!clean) return [];
    const urls = [clean];
    const m = clean.match(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/(?:refs\/heads\/)?([^/]+)\/(.+)$/i);
    if (m) {
      urls.push(`https://cdn.jsdelivr.net/gh/${m[1]}/${m[2]}@${m[3]}/${m[4]}`);
      urls.push(`https://fastly.jsdelivr.net/gh/${m[1]}/${m[2]}@${m[3]}/${m[4]}`);
    }
    return Array.from(new Set(urls));
  }

  async function eggFetchWithFallback(rawUrl) {
    const cands = eggBuildCloudFallbacks(rawUrl);
    let lastErr = null;
    for (const u of cands) {
      try {
        const res = await fetch(u, { cache: 'no-store' });
        if (res.ok) return { res, finalUrl: u };
        lastErr = new Error(`HTTP ${res.status}`);
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('网络拉取失败');
  }

  function eggImportFromCloudUrl(manifestUrl, onProgress) { return withEggLock(async () => {
    const url = String(manifestUrl || '').trim();
    if (!/^https?:\/\//i.test(url)) throw new Error('请输入有效的 http(s):// egg_manifest.json 链接');
    if (onProgress) onProgress('正在获取彩蛋云端清单（支持 GitHub/jsDelivr 自动回退）...');
    const { res, finalUrl } = await eggFetchWithFallback(url);
    const manifest = await res.json();
    if (!manifest || !manifest.packId || !Array.isArray(manifest.shards)) throw new Error('无效的 egg-sharded-v2 清单');
    if (manifest.shards.length === 0) throw new Error('彩蛋云端清单分片为空（已拒绝空包覆盖本地旧库）');
    const baseDir = finalUrl.replace(/[^/]+$/, '');
    const td = new TextDecoder('utf-8');
    const shardArrays = [];
    for (let i = 0; i < manifest.shards.length; i++) {
      const sm = manifest.shards[i];
      if (!sm || typeof sm.file !== 'string' || !sm.file.trim()) {
        throw new Error(`彩蛋云端清单第 ${i + 1} 个分片缺少有效的 file 字段`);
      }
      if (onProgress) onProgress(`正在下载分片 ${i + 1}/${manifest.shards.length}...`);
      const sUrl = /^https?:\/\//i.test(sm.file) ? sm.file : (baseDir + sm.file.replace(/^\.\//, ''));
      const { res: sr } = await eggFetchWithFallback(sUrl);
      const ab = await sr.arrayBuffer();
      const rawBytes = sm.file.endsWith('.gz') ? await eggDecompressStream(new Uint8Array(ab), 'gzip') : new Uint8Array(ab);
      const parsedRows = JSON.parse(td.decode(rawBytes));
      if (!Array.isArray(parsedRows)) {
        throw new Error(`彩蛋云端第 ${i + 1} 个分片格式错误（非数组；已拒绝部分坏分片覆盖本地旧库）`);
      }
      shardArrays.push(parsedRows);
    }
    const { cleanShards } = eggValidateShardsStrict(manifest, shardArrays, '彩蛋云端包');
    await eggIdbSavePack(manifest, cleanShards);
    return manifest;
  }); }

  function eggPurifyAllStoredPacks() { return withEggLock(async () => {
    const manifests = await eggIdbGetAllManifests();
    let totalFixed = 0, totalDropped = 0, totalPacks = 0;
    for (const mf of manifests.values()) {
      totalPacks++;
      const audit = { strippedCounts: 0, strippedAppearance: 0, strippedArtists: 0, strippedQuality: 0, fixedSyntax: 0, excludedByPath: 0, remainingIssues: 0 };
      const newShards = [];
      let keptTotal = 0;
      for (let i = 0; i < (mf.shards || []).length; i++) {
        const rows = await eggIdbGetShard(mf.packId, i);
        const cleanRows = [];
        for (const r of (Array.isArray(rows) ? rows : [])) {
          if (!Array.isArray(r) || r.length < 7) { totalDropped++; continue; }
          const cleaned = eggCleanPrompt(r[6] || '', r[3] || 0, audit);
          const cSlots = Array.isArray(r[7]) ? r[7].map((c) => eggCleanPrompt(c, r[3] || 0, audit)).filter(Boolean) : [];
          if (!cleaned && !cSlots.length) { totalDropped++; continue; }
          const nr = r.slice(); nr[6] = cleaned; nr[7] = cSlots;
          cleanRows.push(nr); keptTotal++;
        }
        newShards.push(cleanRows);
      }
      totalFixed += audit.strippedCounts + audit.strippedAppearance + audit.strippedQuality + audit.fixedSyntax;
      if (keptTotal === 0) continue;
      const updatedMf = { ...mf, count: keptTotal, audit, shards: newShards.map((arr, idx) => ({ ...(mf.shards[idx] || {}), index: idx, count: arr.length })) };
      await eggIdbSavePack(updatedMf, newShards);
    }
    eggActiveCurrent = await eggRollOne();
    eggActiveBundle = eggActiveCurrent ? [eggActiveCurrent] : [];
    return { totalPacks, totalFixed, totalDropped };
  }); }

  // ---------- 辅助：格式化单条 tuple -> 对象 ----------
  function eggInferEntryAuthor(mf, pathName) {
    const p = String(pathName || '');
    const l1 = p.split(' / ')[0] || '';
    if (l1.includes('·')) {
      const prefix = l1.split('·')[0].trim();
      if (prefix && prefix.length <= 18) return prefix;
    }
    return (mf && mf.credits && Array.isArray(mf.credits.authors) && mf.credits.authors.length)
      ? mf.credits.authors.join(' / ')
      : '原作者';
  }

  function eggRowToObj(mf, row) {
    const rawThumb = row[10] || '';
    const thumbUrl = eggResolveThumbUrl(mf, rawThumb);
    const pathName = (mf.paths && mf.paths[row[2]]) || '未分组';
    const authors = eggInferEntryAuthor(mf, pathName);
    const sourceUrl = (mf && mf.credits && mf.credits.sourceUrl) ? String(mf.credits.sourceUrl) : 'https://novelai.quicktagcloud.com/';
    const themeId = eggResolveUnifiedTheme(mf.packId, pathName);
    const sourceKey = eggResolveSourceKey(mf.packId, pathName);
    return {
      packName: mf.name,
      packId: mf.packId,
      authors,
      sourceUrl,
      themeId,
      sourceKey,
      pathName,
      id: row[0],
      title: row[1],
      slot: EGG_SLOT_NAMES[row[3]] || 'scene',
      slotLabel: EGG_SLOT_LABELS[row[3]] || '情景/动作',
      mode: EGG_MODE_NAMES[row[4]] || 'any',
      modeLabel: EGG_MODE_LABELS[row[4]] || '通用',
      flags: row[5],
      tags: row[6],
      charSlots: Array.isArray(row[7]) ? row[7] : [],
      negative: row[8] || '',
      aspect: row[9] || '',
      thumbUrl,
      zhMap: (row[11] && typeof row[11] === 'object') ? row[11] : null,
      note: typeof row[12] === 'string' ? row[12] : '',
      rolledAt: new Date().toLocaleTimeString(),
    };
  }

  function eggRowToHeader(mf, row, shardIdx = 0, rowIdx = 0) {
    const rawThumb = row[10] || '';
    const thumbUrl = eggResolveThumbUrl(mf, rawThumb);
    const pathName = (mf.paths && mf.paths[row[2]]) || '未分组';
    const authors = eggInferEntryAuthor(mf, pathName);
    const hasZhMap = Boolean(row[11] && typeof row[11] === 'object' && !Array.isArray(row[11]) && Object.keys(row[11]).length > 0);
    const hasNote = Boolean(typeof row[12] === 'string' && row[12].trim());
    return {
      packName: mf.name,
      packId: mf.packId,
      authors,
      pathName,
      id: row[0],
      title: row[1],
      slot: EGG_SLOT_NAMES[row[3]] || 'scene',
      slotIdx: Number(row[3]) || 0,
      mode: EGG_MODE_NAMES[row[4]] || 'any',
      flags: row[5] || 0,
      aspect: row[9] || '',
      thumbUrl,
      hasZhMap,
      hasNote,
      snippet: thumbUrl ? '' : String(row[6] || '').slice(0, 90),
      _shardIdx: shardIdx,
      _rowIdx: rowIdx,
      _headerOnly: true,
    };
  }

  function clearEggShardCache() {
    try { eggShardLRU.clear(); } catch {}
  }
