  // ==================== 核心常量与配置读写 (core/config.js) ====================
  const SCRIPT_ID = 'st_fanwork_greenlight_v1';
  const SCRIPT_VERSION = '6.15.11';
  const isNativeBuild = __FANWORK_ATLAS_BUILD_TARGET__ === 'native';
  const isAtlasCommonJS = typeof module !== 'undefined' && Boolean(module.exports);
  const topWin = (() => {
    try {
      const host = window.top || window.parent || window;
      // 读取跨域 WindowProxy 的自定义属性会抛出 SecurityError。
      void host.__FANWORK_ATLAS_LOCK__;
      return host;
    } catch { return window; }
  })();
  const CTRL_KEY = '__ST_FANWORK_GREENLIGHT_CTRL__';
  const atlasLock = { mode: __FANWORK_ATLAS_BUILD_TARGET__, version: SCRIPT_VERSION, ts: Date.now() };
  function claimAtlasLock() {
    const previous = topWin.__FANWORK_ATLAS_LOCK__;
    if (previous === atlasLock) return true;
    if (!isNativeBuild && previous?.mode === 'native') {
      const message = '检测到已安装同人图鉴原生扩展，酒馆助手旧脚本已自动停用避免冲突';
      const toast = topWin.toastr || globalThis.toastr;
      if (typeof toast?.warning === 'function') toast.warning(message);
      else console.warn(message);
      return false;
    }
    // 兼容尚未引入锁、只公开控制器的旧版脚本。
    const controller = topWin[CTRL_KEY];
    try {
      if (typeof controller?.destroy === 'function') controller.destroy();
      else previous?.destroy?.();
    } catch (err) { console.warn('同人图鉴旧实例清理失败', err); }
    topWin.__FANWORK_ATLAS_LOCK__ = atlasLock;
    return true;
  }
  // 在配置读取、公开 API、DOM ready 回调及数据库访问之前退让。Node 测试仅在显式 init 时占锁。
  if (!isAtlasCommonJS && !claimAtlasLock()) return;

  const topDoc = topWin.document;
  const stAdapter = createSTAdapter({
    target: __FANWORK_ATLAS_BUILD_TARGET__,
    host: topWin,
    worldInfoUrl: () => __INJECTED_WORLD_INFO_URL__,
  });
  const RELAY_BOOK_NAME = '【同人图鉴_动态绿灯】';
  const RELAY_OUTLET_NAME = 'fanwork_atlas';
  const DB_NAME = 'ST_Fanwork_Greenlight_DB';
  const DB_VERSION = 2;
  const DB_STORE = 'packs';
  const DB_KEY = 'main_pack';
  const DB_BACKUP_KEY = 'backup_pack';
  const DB_HOT_KEY = 'hot_pack';
  const DB_META_KEY = 'meta_pack';
  const DB_BACKUP_META_KEY = 'backup_meta_pack';
  const DB_POSTS_KEY = 'posts_stats_pack';
  const DB_CHUNK_STORE = 'content_chunks';
  const CHUNK_SIZE = 500;
  const PACK_SCHEMA_VERSION = 2;
  const CFG_VERSION = 2;
  const CFG_KEY = 'st_fanwork_greenlight_cfg_v1';
  const BUTTON_NAME = '图鉴绿灯';
  // ★ 作者发 DC 前只需把下面改成你的 GitHub manifest.json 链接（支持 raw.githubusercontent.com 或 jsDelivr 直链）
  const DEFAULT_MANIFEST_URL = 'https://raw.githubusercontent.com/oju706/fanwork-atlas/main/manifest.json';

  const isTauriTavern = Boolean(topWin.__TAURITAVERN__);
  const MOYUTAI_CRASH_GUARD_KEY = 'fg_moyutai_crash_guard_v1';
  function getSafeSessionStorage() {
    try {
      if (topWin && topWin.sessionStorage) return topWin.sessionStorage;
    } catch {}
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) return sessionStorage;
    } catch {}
    return null;
  }

  const DEFAULT_CFG = {
    enabled: true,
    sendChars: true,
    scanRole: 'assistant',
    scanDepth: 1,
    maxEntries: 12,
    autoSelectBook: true,
    syncKnowledgeBase: true,
    syncDnaSendData: true,  // 自动同步 st-chatu8-dna「发送数据」世界书与条目勾选
    baibaiRelayMode: 'off', // 柏宝绘/正文世界书挂载模式：'off'(默认不自动挂载·+0 Token) | 'outlet'(柏宝绘零消耗出口·主聊+0 Token) | 'inject'(传统注入·正文AI可见)
    baibaiConstantEntries: true,   // 柏宝绘挂载开启时，自动命中条目写为蓝灯常驻防止裁剪漏发
    floatMode: 'edge',      // 'edge' 贴边微条 | 'pill' 扁平胶囊 | 'hidden' 完全隐藏
    floatTopPct: 74,        // 悬浮球纵向位置百分比 (12~88)
    theme: 'light',         // 'light' 浅色 | 'dark' 深色
    powerToggleStyle: 'pill', // 'pill' 文字胶囊（默认） | 'dot' 极简圆点
    rememberLastTab: false,
    lastActiveTab: 'status',
    directorQuickCollapsed: false,
    directorMix: null,
    directorOriginals: {},
    directorSavedProfiles: [],
    directorCardProfileMap: {},
    directorDefaultProfileId: '',
    directorUiPrefs: { compactHelp:false, quickModes:['单格_纯插图','多格_纯漫画'], dismissIntro:false,
      seenNewFeatures:[], dismissedUpgradeFingerprints:[] },
    directorEggAutoRotate: false,
    directorEggRotIdx: 0,
    directorV23: null,
    fontScale: 'auto',      // 字体缩放：'auto'(按屏幕比例) | 0.9 | 1 | 1.12 | 1.25
    skin: 'palette-05',
    autoCheckScript: true,
    showToast: true,
    cleanText: true,
    useChatu8Regex: true,  // 优先走智绘姬正则清洗思维链/状态栏
    chatu8FullReplyViewer: false, // 智绘姬 AI 回复完整全文查看（默认关闭，按需在设置页开启）
    smartSkinFilter: true,
    skipGreeting: true,     // 多楼层时跳过第 0 楼开场白，防止回退误扫第一楼
    cfgVersion: CFG_VERSION,
    scopeWorks: [],         // 空数组=全库作品；非空=仅扫描指定 wtag 列表
    scopeSingleTrigger: true, // 仅扫作品时，本体角色免除作品/外貌 AND 校验（C档皮肤仍保留 AND）
    scopeMode: 'only',        // 'only'=仅扫所选作品 | 'home_plus_all'=所选作品为主场(单名直触)+其余作品按原AND客串
    pinnedIds: [],          // 稳定主键 ID（ctag::name），跨版本更新/重排永不串位
    blockedIds: [],         // 手动关掉的无关/误触发角色稳定主键 ID
    manifestUrl: DEFAULT_MANIFEST_URL,
    legacyPinnedIndices: [],// 仅用于从 v1.4 自动迁移一次
    enableOutfits: true,    // 启用独立服装区
    outfitAutoTrigger: false,
    recentOutfitSubs: [],// 服装区默认手动中转防误触，开启后允许正文关键词触发
    maxOutfits: 6,          // 服装区独立上限（不占角色名额）
    pinnedOutfitIds: [],    // 手动穿上的专属服装稳定 ID（otag::name）
    diyOverrides: {},       // DIY 覆盖修改：{ [cid]: { name, keys, sec, content } }（云端更新永不丢失）
    diyCustomChars: [],     // DIY 自建角色：[{ cid, name, workCn, wtag, keys, sec, content }]
    moyutaiConfirmBeforeGen: true, // 摸鱼台生成前二次轻触确认（默认开启防误触，配置页可关闭）
    moyutaiConfirmGenUserSet: false,
    fixNaiTextNewlines: true, // 无侵入修复智绘姬 NovelAI V4.5/V5 Text: 换行丢失与后缀倒序
    enableSnsReplies: true,   // 无侵入拼接智绘姬 <sns_replies> 推特评论区与 <folio_note> 三页手札
    wardrobeAutoAudition: false,
    wardrobeAutoAuditionExplicit: false,
    wardrobeAutoAuditionPending: false,
    wardrobeRange: 'balanced',
    wardrobeMinPostsExplicit: false,
    wardrobeCompact: false,
    wardrobeShowThumbnails: false,
    wardrobeSceneTtl: 6,
    wardrobeFormKeywords: true,
    wardrobeIncludeAlternates: false,
    wardrobeLockBaseWhenNoDna: true,
    wardrobeProtectCanonOutfit: true,
    wardrobeStrictHairEye: true,
    wardrobeMinPosts: 50,
    folioAutoVelvet: true,    // 福利/NSFW 提示词默认手札自动套用绯夜丝绒蕾丝主题
  };


  // -------------------- 配置读写 --------------------
  function loadCfg() {
    try {
      const raw = topWin.localStorage.getItem(CFG_KEY);
      if (!raw) return { ...DEFAULT_CFG };
      const parsed = JSON.parse(raw);
      // 兼容旧版 showFloatBtn 字段
      let floatMode = parsed.floatMode;
      if (!floatMode) {
        floatMode = parsed.showFloatBtn === false ? 'hidden' : 'edge';
      }
      return {
        ...DEFAULT_CFG,
        ...parsed,
        floatMode: ['edge', 'pill', 'hidden'].includes(floatMode) ? floatMode : 'edge',
        floatTopPct: clampInt(parsed.floatTopPct, 12, 88, DEFAULT_CFG.floatTopPct),
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        powerToggleStyle: parsed.powerToggleStyle === 'dot' ? 'dot' : 'pill',
        rememberLastTab: parsed.rememberLastTab === true,
        lastActiveTab: typeof parsed.lastActiveTab === 'string' ? parsed.lastActiveTab : 'status',
        directorQuickCollapsed: parsed.directorQuickCollapsed === true,
        directorSavedProfiles: Array.isArray(parsed.directorSavedProfiles) ? parsed.directorSavedProfiles : [],
        directorCardProfileMap: parsed.directorCardProfileMap && typeof parsed.directorCardProfileMap === 'object' &&
          !Array.isArray(parsed.directorCardProfileMap) ? parsed.directorCardProfileMap : {},
        directorDefaultProfileId: typeof parsed.directorDefaultProfileId === 'string' ? parsed.directorDefaultProfileId : '',
        directorUiPrefs: Object.fromEntries(Object.entries(DEFAULT_CFG.directorUiPrefs).map(([key,def]) => {
          const v = parsed.directorUiPrefs?.[key];
          return [key, Array.isArray(def) ? (Array.isArray(v) && v.every(x => typeof x === 'string') ? v.slice(-64) : def) :
            typeof v === 'boolean' ? v : def];
        })),
        directorOriginals: (parsed.directorOriginals && typeof parsed.directorOriginals === 'object' && !Array.isArray(parsed.directorOriginals)) ? parsed.directorOriginals : {},
        directorEggAutoRotate: parsed.directorEggAutoRotate === true,
        directorEggRotIdx: Number.isFinite(Number(parsed.directorEggRotIdx)) ? Math.abs(Math.trunc(Number(parsed.directorEggRotIdx))) % 3 : 0,
        fontScale: parsed.fontScale === 'auto' ? 'auto' : ([0.9, 1, 1.12, 1.25].includes(Number(parsed.fontScale)) ? Number(parsed.fontScale) : 'auto'),
        scanRole: parsed.scanRole === 'all' ? 'all' : 'assistant',
        scanDepth: clampInt(parsed.scanDepth, 1, 5, DEFAULT_CFG.scanDepth),
        maxEntries: (parsed.maxEntries !== null && parsed.maxEntries !== undefined && String(parsed.maxEntries).trim() !== '' && Number.isFinite(Number(parsed.maxEntries)) && Number(parsed.maxEntries) >= 0) ? Math.floor(Number(parsed.maxEntries)) : DEFAULT_CFG.maxEntries,
        maxOutfits: clampInt(parsed.maxOutfits, 1, 15, DEFAULT_CFG.maxOutfits),
        skin: (typeof parsed.skin === 'string' && parsed.skin) ? parsed.skin : DEFAULT_CFG.skin,
        autoCheckScript: parsed.autoCheckScript !== false,
        chatu8FullReplyViewer: parsed.chatu8FullReplyViewer === true,
        fixNaiTextNewlines: parsed.fixNaiTextNewlines !== false,
        enableSnsReplies: parsed.enableSnsReplies !== false,
        wardrobeAutoAudition: parsed.wardrobeAutoAudition === true && parsed.wardrobeAutoAuditionExplicit === true,
        wardrobeAutoAuditionExplicit: parsed.wardrobeAutoAuditionExplicit === true,
        wardrobeAutoAuditionPending: parsed.wardrobeAutoAuditionExplicit !== true && (parsed.wardrobeAutoAudition === true || parsed.wardrobeAutoAuditionPending === true),
        wardrobeRange: ['balanced', 'popular', 'all'].includes(parsed.wardrobeRange) ? parsed.wardrobeRange : 'balanced',
        wardrobeMinPostsExplicit: parsed.wardrobeMinPostsExplicit ?? [100, 300].includes(parsed.wardrobeMinPosts),
        wardrobeCompact: parsed.wardrobeCompact === true,
        wardrobeShowThumbnails: parsed.wardrobeShowThumbnails === true,
        wardrobeSceneTtl: Number.isInteger(parsed.wardrobeSceneTtl) && parsed.wardrobeSceneTtl > 0 ? parsed.wardrobeSceneTtl : 6,
        wardrobeFormKeywords: parsed.wardrobeFormKeywords !== false,
        wardrobeIncludeAlternates: parsed.wardrobeIncludeAlternates === true,
        wardrobeLockBaseWhenNoDna: parsed.wardrobeLockBaseWhenNoDna !== false,
        wardrobeProtectCanonOutfit: parsed.wardrobeProtectCanonOutfit !== false,
        wardrobeStrictHairEye: parsed.wardrobeStrictHairEye !== false,
        wardrobeMinPosts: [0, 50, 100, 300].includes(parsed.wardrobeMinPosts) ? parsed.wardrobeMinPosts : DEFAULT_CFG.wardrobeMinPosts,
        folioAutoVelvet: parsed.folioAutoVelvet !== false,
        baibaiRelayMode: ['off', 'outlet', 'inject'].includes(parsed.baibaiRelayMode) ? parsed.baibaiRelayMode : 'off',
        baibaiConstantEntries: parsed.baibaiConstantEntries !== false,
        skipGreeting: parsed.skipGreeting !== false,
        enableOutfits: parsed.enableOutfits !== false,
        outfitAutoTrigger: parsed.outfitAutoTrigger === true,
        pinnedOutfitIds: Array.isArray(parsed.pinnedOutfitIds) ? parsed.pinnedOutfitIds.filter((x) => typeof x === 'string' && x) : [],
        recentOutfitSubs: Array.isArray(parsed.recentOutfitSubs)
          ? Array.from(new Set(parsed.recentOutfitSubs.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()))).slice(0, 3)
          : [],
        diyOverrides: (parsed.diyOverrides && typeof parsed.diyOverrides === 'object' && !Array.isArray(parsed.diyOverrides)) ? parsed.diyOverrides : {},
        diyCustomChars: Array.isArray(parsed.diyCustomChars) ? parsed.diyCustomChars.filter((x) => x && typeof x.name === 'string' && x.name.trim()) : [],
        moyutaiConfirmGenUserSet: parsed.moyutaiConfirmGenUserSet === true,
        moyutaiConfirmBeforeGen: parsed.moyutaiConfirmGenUserSet === true ? parsed.moyutaiConfirmBeforeGen === true : true,
        scopeWorks: Array.isArray(parsed.scopeWorks) ? parsed.scopeWorks.filter(Boolean) : [],
        scopeSingleTrigger: parsed.scopeSingleTrigger !== false,
        scopeMode: parsed.scopeMode === 'home_plus_all' ? 'home_plus_all' : 'only',
        cfgVersion: CFG_VERSION,
        pinnedIds: Array.isArray(parsed.pinnedIds)
          ? Array.from(new Set(parsed.pinnedIds.filter((x) => typeof x === 'string' && x)))
          : [],
        blockedIds: Array.isArray(parsed.blockedIds)
          ? Array.from(new Set(parsed.blockedIds.filter((x) => typeof x === 'string' && x)))
          : [],
        manifestUrl: typeof parsed.manifestUrl === 'string' && parsed.manifestUrl.trim()
          ? parsed.manifestUrl.trim()
          : DEFAULT_MANIFEST_URL,
        legacyPinnedIndices: (!Array.isArray(parsed.pinnedIds) && Array.isArray(parsed.pinnedIndices))
          ? parsed.pinnedIndices.filter((x) => Number.isInteger(x) && x >= 0)
          : [],
      };
    } catch {
      return { ...DEFAULT_CFG };
    }
  }

  function saveCfg() {
    if (typeof PersistStore !== 'undefined') return PersistStore.writeJson(CFG_KEY, cfg);
    try {
      topWin.localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
      return true;
    } catch (err) {
      if (err && err.name === 'SecurityError') return true;
      return false;
    }
  }

  function saveCfgDebounced(delayMs = 160) {
    if (typeof PersistStore !== 'undefined') {
      PersistStore.scheduleJson(CFG_KEY, () => cfg, delayMs);
      return;
    }
    saveCfg();
  }

  function clampInt(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  let cfg = loadCfg();
