  // ==================== 全局共享运行时状态 (core/state.js) ====================
  let packMeta = null;
  let records = [];         // Array<[name, keys, sec, content, flags, volIdx]>
  let outfits = [];         // Array<[name, keys, sec, content, flags, wtag, cat, workCn]>
  let outfitIds = [];       // string[] canonical IDs aligned with outfits
  let outfitIdToIdx = new Map();
  let outfitHaystack = [];  // 预计算服装检索串
  let outfit2Gram = new Map();
  let outfitShortList = [];
  let outfitScanStamp = new Uint32Array(0);
  let outfitScanEpoch = 0;
  let outfitIndexVersion = 0;
  let outfit2GramBuiltVer = -1;
  let outfit2GramBuiltRef = null;
  let outfit2GramBuiltLen = -1;
  let selectedOutfitOrigin = 'all';
  let selectedOutfitCat = 'all';
  let selectedOutfitSub = 'all';
  let outfitSubsExpanded = false;
  let packOutfitTaxonomy = null;
  let outfitSubToCatName = new Map();
  let outfitSubToName = new Map();
  let outfitPage = 1;
  const OUTFIT_PAGE_SIZE = 20;
  let outfitSearchTimer = null;
  let lastMatchedOutfits = [];
  let activeBatchMode = false;
  let activeSelIds = new Set();
  let blockedBatchMode = false;
  let workScopeBatchMode = false;
  let workSeriesTab = 'standalone'; // 'standalone' | 'series'（浏览分家，搜索自动全库穿透）
  let workScopeSelTags = new Set();
  let lastDisplayedWorkItems = [];
  let blockedSelIds = new Set();
  let lastBlockedFloorHits = [];
  let lastBatchUndo = null;
  let isHotSplitMode = false;
  let isShardedStoreMode = false;
  let shardedMetaRef = null;
  let lastLoadedPackRef = null;
  let baseRecordCount = 0;
  let legacyMigrateTimer = null;
  let dbWriteEpoch = 0;
  let isDestroyed = false;
  let lifecycleAbort = new AbortController();
  function getLifecycleOpts(extra) {
    if (!extra) return { signal: lifecycleAbort.signal };
    if (typeof extra === 'boolean') return { capture: extra, signal: lifecycleAbort.signal };
    return { ...extra, signal: lifecycleAbort.signal };
  }
  function resetLifecycleAbortIfNeeded() {
    if (isDestroyed || lifecycleAbort.signal.aborted) {
      isDestroyed = false;
      lifecycleAbort = new AbortController();
    }
  }
  let diyRevision = 0;
  let trackedOverriddenBaseIdxs = new Set();
  let chatSessionEpoch = 0;
  let importLockPromise = Promise.resolve();
  function withImportLock(fn) {
    const run = importLockPromise.then(() => fn(), () => fn());
    importLockPromise = run.catch(() => {});
    return run;
  }
  const contentCache = new Map();
  let scanWorker = null;
  let scanWorkerReady = false;
  let scanWorkerReqId = 0;
  let scanWorkerInitTimer = null;
  let indexVersion = 0;
  const scanWorkerPending = new Map();
  const perfStats = {
    idbLoadMs: 0,
    idbReadMs: 0,
    idbParseMs: 0,
    workerMode: '',
    workerInitMs: 0,
    buildIndexMs: 0,
    buildPhases: '',
    haystackMs: 0,
    lastWorkRenderMs: 0,
    lastWorkPageMs: 0,
    lastCharRenderMs: 0,
    lastScanMs: 0,
    lastScanCandidates: 0,
    fpsActive: false,
    fpsNow: 0,
    fpsMin: 999,
    maxFrameMs: 0,
    drop16: 0,
    drop33: 0,
    longTasks: 0,
    fpsRafId: 0,
  };
  let perfLongTaskObs = null;
  try {
    if (typeof topWin.PerformanceObserver === 'function') {
      const po = new topWin.PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.duration >= 50) perfStats.longTasks++;
        }
      });
      po.observe({ entryTypes: ['longtask'] });
      perfLongTaskObs = po;
    }
  } catch {}
  let renderOutfitTab = () => {};
  let openDiyEditor = () => {};
  let bigramMap = new Map();
  let scanStamp = new Uint32Array(0);
  let scanEpoch = 0;
  let searchHaystackBuilt = false;
  let charFoldCacheKey = '';
  let charFoldCacheGroups = null;
  let lastCharDisplayGroups = [];
  let charSearchSeq = 0;
  let workerTraitsSyncedVer = -1;
  const wholeWordReCache = new Map();
  let shortList = [];
  let uniqueBaseFullNames = new Set(); // 全库唯一且>=3汉字的本体全名（免强求作品名sec直通触发）
  const GENERIC_FULLNAME_BLOCK = new Set([
    '流浪者','开拓者','旅行者','漂泊者','指挥官','管理员','制作人','审神者','魔法少女',
    '圣骑士','大魔法师','机器人','女主角','男主角','学生会长','大小姐','骑士团长','黑衣人',
    '神秘人','吸血鬼','堕天使','大天使','美少女','女忍者','小恶魔','召唤师','冒险者',
    '驯兽师','阴阳师','驱魔师','赏金猎人','雇佣兵','暗杀者','狙击手','炼金术士','占星术士',
    '司令官','女高中生','小学生','中学生','大学生','上班族','服务员','调酒师','设计师',
    '漫画家','小说家','科学家','青梅竹马','未婚妻','未婚夫','史莱姆','哥布林','兔女郎',
    '机械人','外星人','超能力者','时空旅者','守墓人','引路人','守门人','观察者','记录者',
    '执行官','审判官','仲裁者','老板娘','服务生','快递员','外卖员','程序员','飞行员',
    '宇航员','潜水员','消防员','救生员','运动员','拳击手','魔术师','占卜师','药剂师',
    '锻造师','工程师','建筑师','摄影师','吉他手','贝斯手','键盘手','小提琴手','钢琴家',
    '大提琴手','指挥家','作曲家','作词家','经纪人','主持人','解说员','训练员','饲养员',
    '甜点师','面包师','咖啡师','茶艺师','花艺师','牧羊人','吟游诗人','死灵法师','狂战士',
    '弓箭手','飞行兵','装甲兵','特种兵','不良少年','不良少女','天然呆','中二病'
  ]);
  let workCatalog = [];     // Array<{ wtag, cnLabel, count, indices, searchStr }>
  let workByTag = new Map();// Map<wtag, workObj>
  let recordWorkTag = [];   // string[] aligned with records
  let recordIds = [];       // string[] canonical IDs aligned with records
  let idToIdx = new Map();  // Map<canonicalId, number>
  let hasBackup = false;
  let selectedWorkTag = ''; // 当前作品库 tab 选中的作品 wtag（空=全部）
  let selectedFranchiseId = ''; // 当前钻取的大系列 ID（空=顶层广场，非空=大系列下属小作品）
  let recordTraits = new Int32Array(0);
  let traitsHydrated = false;
  let traitsHydratePromise = null;
  let traitsHydrateVer = -1;

  let worksViewMode = 'dir'; // 'dir' 作品广场 | 'chars' 钻取角色列表
  let selectedCat = 'all';  // 'all' | 'game' | 'acg' | 'other'
  let selectedSub = 'all';  // 'all' | 子风格名
  let selectedRegion = 'all'; // 'all' | 'jp' | 'cn' | 'west' | 'kr' | 'other'
  let selectedEra = 'all';    // 'all' | '2020s' | '2010s' | '2000s' | '1990s' | 'pre1990' | 'unknown'
  let selectedCharGender = 'all';
  let selectedCharHair = 0;
  let selectedCharEye = 0;
  let selectedCharSort = 'default';
  let selectedCharMinPosts = 0;
  let recordPosts = new Uint32Array(0);
  let postsStatsMeta = { updatedAt: '', sha256: '', updateCadenceDays: 14, matchedCount: 0 };

  let workSortMode = 'year_desc'; // 'year_desc' | 'year_asc' | 'count_desc'
  let workPage = 1;
  let charPage = 1;
  const WORK_PAGE_SIZE = 20;
  const CHAR_PAGE_SIZE = 20;
  let packWorkMeta = {};
  let basePackWorkTaxonomy = {};
  let basePackVariantNotes = {};
  let packWorkTaxonomy = {};
  let selectedFacetIdx = 0;
  let selectedFacetGroup = 'all';
  let foldSkinsMode = true;
  const taxonomyCompileCache = new Map(); // LRU max 5 works
  const expandedPersonaKeys = new Set();    // wtag -> [cat, sub, year]
  let searchHaystack = [];  // 预计算小写检索串（避免搜索时 22 万次临时 toLowerCase 触发 WebView GC 停顿）
  let catCountsCache = { all: 0, game: 0, acg: 0, other: 0 };
  let workFilterCacheKey = '';
  let workFilterCacheList = [];
  let workDisplayCacheKey = '';
  let workDisplayCacheItems = [];
  let workSearchTimer = null;
  let charSearchTimer = null;
  let blkSearchTimer = null;
  let activeTab = 'status';
  let lastWrittenRelayEntries = []; // 'status' | 'works' | 'settings'
  let lastMatched = [];
  let lastSyncSig = '';
  let lastSyncedEnabled = Boolean(cfg && cfg.enabled !== false);
  let lastDiag = {
    trigger: '尚未扫描',
    time: '',
    costMs: 0,
    msgCount: 0,
    floorIds: [],
    skippedGreeting: false,
    rawLen: 0,
    cleanLen: 0,
    preview: '',
    worldbookStatus: '尚未写入',
    chatu8Status: '尚未同步',
    skippedNoChange: false,
  };
  let debounceTimer = null;
  let toastTimer = null;
  let syncing = false;
  let pendingResync = false;
  let pendingForce = false;
  let scheduledForce = false;
  let pendingReason = '自动更新';
  let eventStops = [];

  const outfitContentCache = new Map(); // LRU: outfitIdx -> full outfit prompt (max 64)
  let isOutfitHotSplitMode = false;
  let mainBigramReleased = false;
  let basePackWorkMeta = {};
