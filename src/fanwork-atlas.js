/**
 * 同人图鉴十万级全库 · 绿灯动态联动脚本 v2.8.1（酒馆助手 + 智绘姬 st-chatu8）
 * 兼容：标准 SillyTavern (1.13.0+) 与 TT酒馆 (TauriTavern 桌面/Android/iOS)
 * v1.4 升级：
 *   1. 悬浮球三态自由隐藏：贴边极细微条 / 可拖动磨砂小胶囊 / 完全隐藏（同步注册酒馆魔棒扩展菜单 + 快速回复栏按钮）
 *   2. 6,807+ 部作品自动精准分类：中英文搜作品、按作品浏览/手动中转、支持锁定「仅扫指定作品」作用域
 *   3. 一卷增量合并去重：直接导入标准酒馆世界书 JSON 或数据包 JSON，自动按 ctag / 角色名去重扩展，并支持导出当前全库备份
 *   4. 全新现代扁平三标签页前端（极简浅色默认，支持一键切深色夜间）
 */

(() => {
  'use strict';

  const SCRIPT_ID = 'st_fanwork_greenlight_v1';
  const SCRIPT_VERSION = '4.3.5';
  const RELAY_BOOK_NAME = '【同人图鉴_动态绿灯】';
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

  const topWin = (() => {
    try {
      return window.parent && window.parent.document ? window.parent : window;
    } catch {
      return window;
    }
  })();
  const topDoc = topWin.document;
  const isTauriTavern = Boolean(topWin.__TAURITAVERN__);

  const DEFAULT_CFG = {
    enabled: true,
    sendChars: true,
    scanRole: 'assistant',
    scanDepth: 1,
    maxEntries: 12,
    autoSelectBook: true,
    syncKnowledgeBase: true,
    syncDnaSendData: true,  // 自动同步 st-chatu8-dna「发送数据」世界书与条目勾选
    floatMode: 'edge',      // 'edge' 贴边微条 | 'pill' 扁平胶囊 | 'hidden' 完全隐藏
    floatTopPct: 74,        // 悬浮球纵向位置百分比 (12~88)
    theme: 'light',         // 'light' 浅色 | 'dark' 深色
    fontScale: 'auto',      // 字体缩放：'auto'(按屏幕比例) | 0.9 | 1 | 1.12 | 1.25
    skin: 'sakura-mist', // 'sakura-mist' 樱雾奶油粉 | 'lavender-mist' 柔雾薰衣草灰 | 'prichan-live' 桃金晴空 | 'prichan-subtle' 暖雾炭黑
    showToast: true,
    cleanText: true,
    useChatu8Regex: true,  // 优先走智绘姬正则清洗思维链/状态栏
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
  };


  const RE_SKIN_PAREN_GLOBAL = /(泳装|比基尼|水着|私服|便服|常服|校服|制服|花嫁|婚纱|新娘|礼服|晚礼服|万圣|圣诞|新年|春节|正月|情人节|女仆|兔女郎|旗袍|浴衣|和服|睡衣|运动服|体操服|舞台|演出|战斗服|装甲|联动|初始|衣装|一破|二破|三破|满破|灵基|再临|夏装|冬装|秋装|春装|日常|打工|客服|面具|形态|变身|觉醒|律者|幼年|成年|五年后|赛车|偶像|乐队|泳池|温泉|校园|女巫|修女|护士|警服|军服|西装|斗篷|cos|ver\.|lv\.)/i;

  // ★ 仅扫/主场模式限定称呼表已完全迁移至云端数据侧（shards/meta.json.gz -> scopeAliases），脚本零硬编码
  function normalizeScopeAliasesMap(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return raw;
  }
  function normalizeScopeAliasesMeta(raw) {
    return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? { ...raw } : null;
  }
  function mergeScopeAliasesMaps(baseMap, incMap) {
    const out = {};
    const apply = (src) => {
      if (!src || typeof src !== 'object' || Array.isArray(src)) return;
      for (const wt of Object.keys(src)) {
        if (wt === '__proto__' || wt === 'constructor' || wt === 'prototype') continue;
        const wm = src[wt];
        if (!wm || typeof wm !== 'object' || Array.isArray(wm)) continue;
        if (!Object.prototype.hasOwnProperty.call(out, wt)) out[wt] = {};
        const dst = out[wt];
        for (const cn of Object.keys(wm)) {
          if (cn === '__proto__' || cn === 'constructor' || cn === 'prototype') continue;
          const val = wm[cn];
          if (Array.isArray(val)) dst[cn] = val.slice();
        }
      }
    };
    apply(baseMap);
    apply(incMap);
    return out;
  }
  const SCOPE_DERIVE_STOP = new Set([
    '老师','学生','少女','少年','公主','王子','骑士','魔王','医生','护士','警官','队长','将军',
    '大人','小姐','先生','前辈','同学','哥哥','姐姐','妹妹','弟弟','母亲','父亲','女儿','儿子',
    '英雄','战士','法师','魔女','修女','女仆','执事','偶像','巫女','神明','天使','恶魔','精灵',
    '博士','船长','舰长','团长','社长','会长','院长','校长','班长','部长','课长','主任','经理',
  ]);
  let scopeExtraCacheKey = '';
  let scopeExtraCacheMap = new Map(); // idx -> string[] (ONLY for records in scopeWorks!)
  function getScopeExtraMap(scopeWorksArr) {
    if (!Array.isArray(scopeWorksArr) || scopeWorksArr.length === 0 || records.length === 0) return new Map();
    const key = `${indexVersion}|${scopeWorksArr.slice().sort().join(',')}`;
    if (key === scopeExtraCacheKey) return scopeExtraCacheMap;
    const scopeSet = new Set(scopeWorksArr);
    const scopeCnSet = new Set(scopeWorksArr.map((w) => ((workByTag.get(w) || {}).cnLabel || '').replace(/（.*?）/g, '').trim().toLowerCase()).filter(Boolean));
    const derivedCounts = new Map();
    const rawDerived = []; // [idx, cand]
    const curatedMap = new Map(); // idx -> Set<string>
    const cjk46Re = /^[\u4e00-\u9fff]{4,6}$/;
    const jpRomajiPartRe = /^(?:[kgsztdnhbpmyrw]?[aiueo]|sh[aiuo]|ch[aiuo]|ts[u]|f[u]|j[aiuo]|ky[auo]|gy[auo]|ny[auo]|hy[auo]|by[auo]|py[auo]|my[auo]|ry[auo]|n(?![aiueoy])|ou|uu)+$/i;
    const enTitleRe = /^(?:queen|king|prince|prinz|admiral|general|captain|lord|lady|saint|st\.|new|north|south|east|west|little|li'l|mini|super|dark|black|white|red|blue|golden|silver|royal|imperial|grand|great|observer|universal|adventure)$/i;

    for (let i = 0; i < records.length; i++) {
      const wt = recordWorkTag[i];
      if (!scopeSet.has(wt)) continue;
      const rec = records[i];
      const name = String(rec[0] || '').trim();
      if (!name) continue;
      const mParen = name.match(/[（(]([^）)]+)[）)]/);
      const parenTag = mParen && mParen[1] ? mParen[1].trim().toLowerCase() : '';
      const wtClean = wt.replace(/_/g, ' ').toLowerCase();
      const isWorkDisambig = Boolean(parenTag && !RE_SKIN_PAREN_GLOBAL.test(parenTag) && (scopeCnSet.has(parenTag) || (wtClean && parenTag === wtClean)));
      if (mParen && !isWorkDisambig) continue; // C-tier skins never get scope extra aliases
      const midIdxEx = name.indexOf('·'); const midPreEx = midIdxEx > 0 ? name.slice(0, midIdxEx).trim() : ''; const midTailEx = midIdxEx > 0 ? name.slice(midIdxEx + 1) : ''; if (midTailEx && (RE_SKIN_PAREN_GLOBAL.test(midTailEx) || /(?:装|服|礼|裙|形态|模式|皮肤|祭|版|Ver|\d{4})$/i.test(midTailEx) || ((rec[1] || []).includes(midPreEx) && !(rec[1] || []).includes(name)))) continue;
      const baseName = mParen ? name.slice(0, mParen.index).trim() : name;
      const existingLower = new Set((rec[1] || []).map((k) => String(k).trim().toLowerCase()));

      // 1) Curated work-specific aliases: 纯数据侧驱动（hasOwn + Array.isArray 防原型链污染与畸形类型）
      const scopeRoot = (packMeta && typeof packMeta.scopeAliases === 'object' && packMeta.scopeAliases !== null) ? packMeta.scopeAliases : null;
      const wtMap = (scopeRoot && Object.prototype.hasOwnProperty.call(scopeRoot, wt) && scopeRoot[wt] && typeof scopeRoot[wt] === 'object') ? scopeRoot[wt] : null;
      const rawCloud = (wtMap && Object.prototype.hasOwnProperty.call(wtMap, baseName)) ? wtMap[baseName] : null;
      const cloudAliases = Array.isArray(rawCloud) ? rawCloud : [];
      if (cloudAliases.length > 0) {
        let s = curatedMap.get(i);
        if (!s) { s = new Set(); curatedMap.set(i, s); }
        for (const al of cloudAliases) {
          if (typeof al !== 'string') continue;
          const t = al.trim();
          if (t.length >= 2 && !existingLower.has(t.toLowerCase())) s.add(t);
        }
      }

      // 2) Auto-derived safe short names (Rule A: middot first name; Rule B: 4-char JP name with '_' in ctag)
      if (baseName.includes('·')) {
        const first = baseName.split('·')[0].trim();
        if (first.length >= 2 && !SCOPE_DERIVE_STOP.has(first) && !existingLower.has(first.toLowerCase())) {
          const fl = first.toLowerCase();
          derivedCounts.set(fl, (derivedCounts.get(fl) || 0) + 1);
          rawDerived.push([i, first]);
        }
      } else if (cjk46Re.test(baseName)) {
        const ctag = String(rec[6] || '');
        const ctagBase = ctag.replace(/_\([^)]+\)/g, '');
        const parts = ctagBase.split('_').filter(Boolean);
        let given = '';
        if (parts.length === 2 && !/(改|二改|三改|级|型|号|装|服|版)$/.test(baseName) && !/[拉莉莎蒂娜菲妮露薇琳]/.test(baseName.slice(-2)) && !enTitleRe.test(parts[0]) && !enTitleRe.test(parts[1]) && jpRomajiPartRe.test(parts[0]) && jpRomajiPartRe.test(parts[1])) {
          if (baseName.length === 4) {
            given = baseName.slice(2);
          } else if (baseName.length === 5) {
            const syl = (w) => (w.toLowerCase().replace(/ou|uu|ei|oo|aa/g, 'a').match(/[aiueo]|n(?![aiueoy])/g) || []).length;
            given = (syl(parts[1]) >= 3 && syl(parts[0]) <= 2) ? baseName.slice(2) : baseName.slice(3);
          } else if (baseName.length === 6) {
            given = baseName.slice(3);
          }
        }
        if (given.length >= 2 && given.length <= 3 && !SCOPE_DERIVE_STOP.has(given) && !existingLower.has(given.toLowerCase())) {
          const gl = given.toLowerCase();
          derivedCounts.set(gl, (derivedCounts.get(gl) || 0) + 1);
          rawDerived.push([i, given]);
        }
      }
    }

    const res = new Map();
    const curatedClaimed = new Set(); // 已由数据侧精编认领的简称（小写），自动派生遇冲突自动退让，确保跨来源0撞车
    for (const [idx, s] of curatedMap.entries()) {
      const arr = Array.from(s);
      res.set(idx, arr);
      for (const a of arr) curatedClaimed.add(a.toLowerCase());
    }
    for (const [idx, cand] of rawDerived) {
      const cl = cand.toLowerCase();
      if (derivedCounts.get(cl) !== 1) continue; // Must be unique within selected scopeWorks!
      if (curatedClaimed.has(cl)) continue; // Avoid cross-source collision with curated scopeAliases!
      let arr = res.get(idx);
      if (!arr) { arr = []; res.set(idx, arr); }
      if (!arr.includes(cand)) arr.push(cand);
    }
    scopeExtraCacheKey = key;
    scopeExtraCacheMap = res;
    return res;
  }

  let cfg = loadCfg();
  let packMeta = null;
  let records = [];         // Array<[name, keys, sec, content, flags, volIdx]>
  let outfits = [];         // Array<[name, keys, sec, content, flags, wtag, cat, workCn]>
  let outfitIds = [];       // string[] canonical IDs aligned with outfits
  let outfitIdToIdx = new Map();
  let outfitHaystack = [];  // 预计算服装检索串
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
  const FRANCHISE_RULES = [
    { id: 'ultraman', label: '奥特曼系列', re: /^(?:shin_)?ultraman(?:$|_)/i },
    { id: 'kamen_rider', label: '假面骑士系列', re: /^(?:shin_)?kamen_rider(?:$|_)/i },
    { id: 'super_sentai', label: '超级战队系列', re: /(?:^super_sentai$|_sentai_)/i },
    { id: 'precure', label: '光之美少女系列', re: /(?:precure|pretty_cure)/i },
    { id: 'yugioh', label: '游戏王系列', re: /^yu[-_]gi[-_]oh/i },
    { id: 'gundam', label: '机动战士高达系列', re: /(?:^gundam|mobile_suit_gundam|_gundam$|char's_counterattack|g_no_reconguista)/i },
    { id: 'fate', label: 'Fate / 型月系列', re: /^(?:fate\/|tsukihime|kara_no_kyoukai|mahoutsukai_no_yoru)/i },
    { id: 'idolmaster', label: '偶像大师系列', re: /(?:idolmaster|idolm@ster)/i },
    { id: 'lovelive', label: 'Love Live! 系列', re: /^love_live/i },
    { id: 'final_fantasy', label: '最终幻想系列', re: /^final_fantasy/i },
    { id: 'fire_emblem', label: '火焰纹章系列', re: /^fire_emblem/i },
    { id: 'digimon', label: '数码宝贝系列', re: /^digimon/i },
    { id: 'pokemon', label: '宝可梦系列', re: /^pokemon/i },
    { id: 'resident_evil', label: '生化危机系列', re: /^resident_evil/i },
    { id: 'atelier', label: '炼金工房系列', re: /^atelier_/i },
    { id: 'persona_smt', label: '女神异闻录 / 真女神转生', re: /^(?:persona|shin_megami_tensei|megami_tensei)/i },
    { id: 'trails', label: '英雄传说 / 轨迹系列', re: /^(?:eiyuu_densetsu|trails_)/i },
    { id: 'bang_dream', label: 'BanG Dream! 系列', re: /^bang_dream/i },
    { id: 'pretty_series', label: '美妙系列（美妙天堂/频道/旋律）', re: /^(?:pripara|prichan|pretty_rhythm|kiratto_pri|waccha_primagi|himitsu_no_aipri|idol_land_pripara)/i },
    { id: 'aikatsu', label: '偶像活动系列', re: /^aikatsu/i },
  ];
  function getFranchiseInfo(wtag, metaFranchise = '') {
    if (metaFranchise && typeof metaFranchise === 'string') {
      const sep = metaFranchise.indexOf('::');
      if (sep > 0) return { id: metaFranchise.slice(0, sep), label: metaFranchise.slice(sep + 2) };
      const byId = FRANCHISE_RULES.find((r) => r.id === metaFranchise);
      if (byId) return byId;
      return { id: metaFranchise, label: metaFranchise };
    }
    for (let i = 0; i < FRANCHISE_RULES.length; i++) {
      if (FRANCHISE_RULES[i].re.test(wtag)) return FRANCHISE_RULES[i];
    }
    return null;
  }
  const RE_CN_WORKS = /^(?:genshin_impact|honkai|arknights|azur_lane|azur_promilia|girls'?_frontline|wuthering_waves|zenless_zone_zero|punishing:?_gray_raven|reverse:?_?1999|path_to_nowhere|identity_v|neverness_to_everness|snowbreak|strinova|ash_echoes|tower_of_fantasy|mo_dao_zu_shi|tian_guan_ci_fu|scissor_seven|link_click|black_myth|naraka|onmyoji|aether_gazer|neural_cloud|love_and_deepspace|tears_of_themis|mr_love|shining_nikki|infinity_nikki|love_nikki|food_fantasy|morimens|gfl2|honor_of_kings)/i;
  const RE_KR_WORKS = /^(?:blue_archive|goddess_of_victory:?_nikke|nikke|limbus_company|library_of_ruina|lobotomy_corporation|project_moon|brown_dust|epic_seven|guardian_tales|counter:?_?side|ragnarok_online|elsword|maplestory|dungeon_fighter_online|closers|trickcal|destiny_child|last_origin|soulworker|lost_ark|solo_leveling|tower_of_god|stellar_blade|eternal_return|djmax|cookie_run|magna_carta|lineage|black_desert)/i;
  const RE_WEST_WORKS = /^(?:league_of_legends|arcane|overwatch|valorant|dota_2|apex_legends|world_of_warcraft|warcraft|diablo|starcraft|hearthstone|warhammer|baldur'?s_gate|cyberpunk_2077|the_witcher|undertale|deltarune|hollow_knight|team_fortress|half-life|portal|left_4_dead|minecraft|fortnite|roblox|skullgirls|shantae|rwby|hazbin_hotel|helluva_boss|my_little_pony|gravity_falls|adventure_time|steven_universe|the_owl_house|amphibia|avatar:_the_last_airbender|teen_titans|dc_comics|marvel|star_wars|disney|pixar|dreamworks|mass_effect|dragon_age|the_elder_scrolls|skyrim|fallout|doom|halo|god_of_war|the_last_of_us|uncharted|grand_theft_auto|red_dead|assassin'?s_creed|rainbow_six|borderlands|bioshock|dishonored|hades|celeste|cuphead|five_nights_at_freddy|omori|ddlc|doki_doki_literature_club|friday_night_funkin)/i;
  // -------------------- v2.6.2 外挂式作品细化分类与形态聚合引擎（懒编译 + LRU 5部缓存） --------------------
  const DEFAULT_WORK_TAXONOMY = {
    'bang_dream!': {
      facets: [{
        id: 'band',
        name: '乐队',
        groups: {
          "Poppin'Party": ['toyama_kasumi', 'hanazono_tae', 'ushigome_rimi', 'yamabuki_saya', 'yamabuki_saaya', 'ichigaya_arisa'],
          'Afterglow': ['mitake_ran', 'aoba_moca', 'uehara_himari', 'udagawa_tomoe', 'hazawa_tsugumi'],
          'Pastel*Palettes': ['maruyama_aya', 'hikawa_hina', 'shirasagi_chisato', 'yamato_maya', 'wakamiya_eve'],
          'Roselia': ['minato_yukina', 'hikawa_sayo', 'imai_lisa', 'udagawa_ako', 'shirokane_rinko'],
          'Hello, Happy World!': ['tsurumaki_kokoro', 'seta_kaoru', 'kitazawa_hagumi', 'matsubara_kanon', 'okusawa_misaki', 'michelle'],
          'Morfonica': ['kurata_mashiro', 'kirigaya_toko', 'hiromachi_nanami', 'futaba_tsukushi', 'yashio_rui'],
          'RAISE A SUILEN': ['wakana_rei', 'asahi_rokka', 'sato_masuki', 'nyubara_reona', 'tamade_chiyu', 'layer', 'lock', 'masking', 'pareo', 'chu2'],
          'MyGO!!!!!': ['takamatsu_tomori', 'chihaya_anon', 'kaname_raana', 'nagasaki_soyo', 'shiina_taki'],
          'Ave Mujica': ['togawa_sakiko', 'wakaba_mutsumi', 'misumi_uika', 'yahata_umiri', 'yuutenji_nyamu', 'oblivionis', 'mortis', 'doloris', 'timoris', 'amoris'],
        }
      }],
      personas: [
        { name: '丰川祥子', match: ['togawa_sakiko', 'oblivionis'] },
        { name: '若叶睦', match: ['wakaba_mutsumi', 'mortis'] },
        { name: '三角初华', match: ['misumi_uika', 'doloris'] },
        { name: '八幡海铃', match: ['yahata_umiri', 'timoris'] },
        { name: '祐天寺若麦', match: ['yuutenji_nyamu', 'amoris'] },
        { name: '奥泽美咲', match: ['okusawa_misaki', 'michelle'] },
      ]
    },
    'one_piece': {
      facets: [{
        id: 'faction',
        name: '势力',
        groups: {
          '草帽一伙': ['monkey_d._luffy', 'roronoa_zoro', 'nami', 'usopp', 'sanji', 'tony_tony_chopper', 'nico_robin', 'franky', 'brook', 'jinbe', 'nefertari_vivi'],
          '海军': ['sakazuki', 'akainu', 'borsalino', 'kizaru', 'kuzan', 'aokiji', 'issho', 'fujitora', 'aramaki', 'monkey_d._garp', 'sengoku', 'smoker', 'tashigi', 'koby', 'helmeppo', 'hina', 'tsuru', 'hibari', 'doll'],
          '四皇与海贼团': ['shanks', 'uta', 'marshall_d._teach', 'edward_newgate', 'marco', 'portgas_d._ace', 'kaido', 'kaidou', 'yamato', 'king', 'queen', 'ulti', 'page_one', 'black_maria', 'charlotte_linlin', 'charlotte_katakuri', 'charlotte_pudding', 'charlotte_smoothie', 'buggy', 'benn_beckman'],
          '七武海': ['dracule_mihawk', 'boa_hancock', 'donquixote_doflamingo', 'crocodile', 'bartholomew_kuma', 'gecko_moria', 'perona', 'trafalgar_law', 'edward_weevil'],
          '革命军': ['monkey_d._dragon', 'sabo', 'koala', 'emporio_ivankov', 'belo_betty', 'jewelry_bonney', 'karasu', 'morley', 'lindbergh'],
          '超新星 / 和之国': ['eustass_kid', 'killer', 'scratchmen_apoo', 'basil_hawkins', 'capone_bege', 'x_drake', 'urouge', 'kozuki_oden', 'kouzuki_oden', 'kozuki_hiyori', 'kouzuki_hiyori', 'kozuki_momonosuke', 'kouzuki_momonosuke', 'kikunojo', 'carrot', 'wanda'],
          '世界政府 / CP': ['rob_lucci', 'kaku', 'kalifa', 'stussy', 'vegapunk', 'lilith', 'york', 'atlas', 'shaka', 'imu', 'nerona_imu', 'shirley'],
        }
      }]
    },
    'genshin_impact': {
      facets: [
        {
          id: 'nation',
          name: '国度',
          groups: {
            '蒙德': ['venti', 'jean', 'diluc', 'klee', 'kaeya', 'lisa', 'amber', 'barbara', 'fischl', 'mona', 'albedo', 'eula', 'sucrose', 'noelle', 'bennett', 'razor', 'diona', 'rosaria', 'mika'],
            '璃月': ['zhongli', 'ningguang', 'keqing', 'ganyu', 'xiao', 'hu_tao', 'shenhe', 'yelan', 'baizhu', 'xianyun', 'xiangling', 'xingqiu', 'chongyun', 'beidou', 'xinyan', 'yanfei', 'yun_jin', 'yaoyao', 'gaming', 'qiqi', 'lan_yan'],
            '稻妻': ['raiden_shogun', 'yae_miko', 'kamisato_ayaka', 'kamisato_ayato', 'kaedehara_kazuha', 'yoimiya', 'sangonomiya_kokomi', 'arataki_itto', 'kuki_shinobu', 'kujou_sara', 'gorou', 'thoma', 'sayu', 'shikanoin_heizou', 'kirara', 'chiori', 'yumemizuki_mizuki'],
            '须弥': ['nahida', 'alhaitham', 'cyno', 'nilou', 'tighnari', 'dehya', 'wanderer', 'scaramouche', 'collei', 'dori', 'candace', 'layla', 'faruzan', 'kaveh', 'sethos'],
            '枫丹': ['furina', 'neuvillette', 'navia', 'clorinde', 'arlecchino', 'wriothesley', 'lyney', 'lynette', 'freminet', 'charlotte', 'chevreuse', 'chiori', 'sigewinne', 'emilie', 'escoffier'],
            '纳塔': ['mavuika', 'mualani', 'kinich', 'kachina', 'xilonen', 'chasca', 'ororon', 'citlali', 'iansan', 'varesa', 'ifa'],
            '至冬 / 旅人': ['lumine', 'aether', 'paimon', 'tartaglia', 'arlecchino', 'columbina', 'sandrone', 'signora', 'dottore', 'capitano', 'pantalone', 'dainsleif', 'skirk'],
          }
        },
        {
          id: 'element',
          name: '神之眼',
          groups: {
            '火': ['diluc', 'klee', 'hu_tao', 'yoimiya', 'amber', 'xiangling', 'bennett', 'xinyan', 'yanfei', 'thoma', 'dehya', 'lyney', 'chevreuse', 'gaming', 'arlecchino', 'mavuika'],
            '水': ['furina', 'neuvillette', 'yelan', 'sangonomiya_kokomi', 'kamisato_ayato', 'nilou', 'mona', 'tartaglia', 'barbara', 'xingqiu', 'candace', 'sigewinne', 'mualani'],
            '雷': ['raiden_shogun', 'yae_miko', 'keqing', 'cyno', 'clorinde', 'fischl', 'beidou', 'razor', 'lisa', 'kujou_sara', 'kuki_shinobu', 'dori', 'sethos', 'ororon', 'varesa', 'iansan'],
            '草': ['nahida', 'alhaitham', 'tighnari', 'baizhu', 'emilie', 'kinich', 'collei', 'yaoyao', 'kaveh', 'kirara'],
            '冰': ['ganyu', 'kamisato_ayaka', 'eula', 'shenhe', 'wriothesley', 'citlali', 'qiqi', 'kaeya', 'chongyun', 'diona', 'rosaria', 'layla', 'mika', 'freminet', 'charlotte', 'escoffier', 'skirk'],
            '风': ['venti', 'kaedehara_kazuha', 'xiao', 'jean', 'wanderer', 'xianyun', 'chasca', 'sucrose', 'sayu', 'shikanoin_heizou', 'faruzan', 'lynette', 'lan_yan', 'yumemizuki_mizuki', 'ifa'],
            '岩': ['zhongli', 'albedo', 'arataki_itto', 'navia', 'chiori', 'xilonen', 'ningguang', 'noelle', 'gorou', 'yun_jin', 'kachina'],
          }
        }
      ]
    },
    'blue_archive': {
      facets: [{
        id: 'school',
        name: '学院',
        groups: {
          '阿拜多斯': ['shiroko', 'hoshino', 'serika', 'nonomi', 'ayane'],
          '歌赫娜': ['hina', 'ako', 'iori', 'chinatsu', 'aru', 'mutsuki', 'kayoko', 'haruka', 'haruna', 'junko', 'izumi', 'akari', 'fuuka', 'juri', 'sena', 'iroha', 'makoto', 'ibuki', 'kasumi', 'megu', 'kirara', 'erica', 'erika'],
          '圣三一': ['hifumi', 'azusa', 'hanako', 'koharu', 'nagisa', 'mika', 'seia', 'tsurugi', 'hasumi', 'mashiro', 'ichika', 'mari', 'sakurako', 'hinata', 'mine', 'hanae', 'serina', 'ui', 'shimiko', 'kazusa', 'natsu', 'yoshimi', 'airi', 'reisa', 'suzumi'],
          '千年科技': ['yuuka', 'noa', 'koyuki', 'rio', 'neru', 'asuna', 'karin', 'akane', 'toki', 'aris', 'momoi', 'midori', 'yuzu', 'hibiki', 'utaha', 'kotori', 'maki', 'chihiro', 'hare', 'kotama', 'sumire', 'eimi', 'himari'],
          '百鬼夜行': ['wakamo', 'izuna', 'michiru', 'tsukuyo', 'tsubaki', 'mimori', 'kaede', 'chise', 'shizuko', 'pina', 'umika', 'niya', 'kaho', 'yukari', 'renge', 'kikyou', 'nagusa'],
          '山海经': ['shun', 'kokona', 'kisaki', 'mina', 'rumi', 'reijo', 'saya'],
          '赤冬': ['cherino', 'marina', 'tomoe', 'nodoka', 'shigure', 'meru', 'momiji', 'minori'],
          '瓦尔基里 / SRT': ['kanna', 'kirino', 'fubuki', 'miyako', 'saki', 'moe', 'miyu'],
          '阿里乌斯': ['saori', 'atsuko', 'misaki', 'hiyori'],
          '联邦学生会 / 其他': ['arona', 'plana', 'rin', 'momoka', 'ayumu', 'kaya', 'aoi', 'sora'],
        }
      }],
      personas: [
        { name: '砂狼白子', match: ['shiroko'] },
        { name: '小鸟游星野', match: ['hoshino'] },
        { name: '空崎日奈', match: ['hina'] },
      ]
    },
    'fate/grand_order': {
      facets: [{
        id: 'class',
        name: '职阶',
        groups: {
          'Saber': ['re:(?:^|_)saber(?:_|$)|剑阶|artoria_pendragon_\\(fate\\)|nero_claudius|okita_souji_\\(fate\\)|mordred|miyamoto_musashi_\\(fate\\)|senji_muramasa|barghest|ibuki_douji'],
          'Archer': ['re:(?:^|_)archer(?:_|$)|弓阶|gilgamesh|emiya|ishtar_\\(fate\\)|atalante|chloe_von_einzbern|baobhan_sith|sei_shounagon|super_orion|oda_nobunaga'],
          'Lancer': ['re:(?:^|_)lancer(?:_|$)|枪阶|scathach_\\(fate\\)|cu_chulainn|ereshkigal|melusine|karna|brynhildr|tamamo_no_mae_\\(lancer\\)|caenis|percival'],
          'Rider': ['re:(?:^|_)rider(?:_|$)|骑阶|medusa|ushiwakamaru|astolfo|iskandar|ozymandias|medb|habetrot|leonardo_da_vinci'],
          'Caster': ['re:(?:^|_)caster(?:_|$)|术阶|artoria_caster|merlin|tamamo_no_mae_\\(fate\\)|zhuge_liang|skadi|nitocris_\\(fate\\)|anastasia|illyasviel|miss_crane'],
          'Assassin': ['re:(?:^|_)assassin(?:_|$)|杀阶|jack_the_ripper|koyanskaya|(?<![a-z])kama(?:_|$)|shuten_douji|hassan|charlotte_corday|huyan_zhuo'],
          'Berserker': ['re:(?:^|_)berserker(?:_|$)|狂阶|morgan_\\(fate\\)|morgan_le_fay|minamoto_no_raikou|ibaraki_douji|heracles|kiyohime|florence_nightingale|sen_no_rikyu|louhi'],
          'Ruler / Avenger': ["re:(?:^|_)ruler(?:_|$)|(?:^|_)avenger(?:_|$)|jeanne_d'arc|sherlock_holmes|himiko|edmond_dantes|space_ishtar|taira_no_kagekiyo|nitocris_alter|count_of_monte_cristo"],
          'Extra 特殊职阶': ['re:alter_ego|foreigner|pretender|moon_cancer|shielder|beast|mash_kyrielight|bb_\\(fate\\)|bb_dubai|abigail_williams|katsushika_hokusai|oberon|meltryllis|meltlilith|passionlip|sessyoin_kiara|archetype|draco|tiamat|kukulkan'],
        }
      }],
      personas: [
        { name: '阿尔托莉雅', match: ['artoria_pendragon', 'artoria_caster', 'mysterious_heroine_x', 'altria', 'saber_alter'] },
        { name: '贞德', match: ["jeanne_d'arc", 'metatron_jeanne'] },
        { name: '尼禄', match: ['nero_claudius', 'queen_draco', "sodom's_beast/draco"] },
        { name: '玉藻前', match: ['tamamo_no_mae'] },
        { name: '高扬斯卡娅', match: ['koyanskaya'] },
        { name: '伊什塔尔', match: ['ishtar', 'space_ishtar'] },
        { name: '艾蕾什基伽尔', match: ['ereshkigal'] },
        { name: '斯卡哈', match: ['scathach_(fate)', 'scathach_(swimsuit', 'scathach_(piercing'] },
        { name: '斯卡哈·斯卡蒂', match: ['scathach_skadi', 'scathach-skadi'] },
        { name: '冲田总司', match: ['okita_souji', 'okita_j_souji'] },
        { name: 'BB', match: ['bb_(fate)', 'bb_(swimsuit', 'bb_dubai'] },
        { name: '梅尔特莉莉丝', match: ['meltryllis', 'meltlilith'] },
      ]
    }
  };

  function getWorkTaxonomyDef(wtag) {
    if (!wtag) return null;
    if (packWorkTaxonomy && packWorkTaxonomy[wtag]) return packWorkTaxonomy[wtag];
    if (DEFAULT_WORK_TAXONOMY[wtag]) return DEFAULT_WORK_TAXONOMY[wtag];
    const lw = String(wtag).toLowerCase();
    if (lw.startsWith('bang_dream!')) return (packWorkTaxonomy && packWorkTaxonomy['bang_dream!']) || DEFAULT_WORK_TAXONOMY['bang_dream!'];
    if (lw.startsWith('one_piece')) return (packWorkTaxonomy && packWorkTaxonomy['one_piece']) || DEFAULT_WORK_TAXONOMY['one_piece'];
    if (lw.startsWith('fate/')) return (packWorkTaxonomy && packWorkTaxonomy['fate/grand_order']) || DEFAULT_WORK_TAXONOMY['fate/grand_order'];
    return null;
  }

  const _taxReCache = new Map();
  function matchTaxonomyPattern(pat, ctagLower, cnLower) {
    if (!pat) return false;
    if (pat.startsWith('re:')) {
      let re = _taxReCache.get(pat);
      if (re === undefined) {
        try {
          if (_taxReCache.size > 512) _taxReCache.clear();
          re = new RegExp(pat.slice(3), 'i');
        } catch { re = null; }
        _taxReCache.set(pat, re);
      }
      return re ? (re.test(ctagLower) || re.test(cnLower)) : false;
    }
    const p = pat.toLowerCase();
    if (ctagLower === p) return true;
    if (ctagLower.startsWith(p + '_(') || ctagLower.startsWith(p + '_')) return true;
    return false;
  }

  function getCompiledWorkTaxonomy(wtag, poolIndices) {
    if (!wtag || !Array.isArray(poolIndices) || poolIndices.length === 0) return null;
    const def = getWorkTaxonomyDef(wtag);
    if (!def) return null;
    const cacheKey = `${wtag}|${poolIndices.length}|${indexVersion}`;
    if (taxonomyCompileCache.has(cacheKey)) {
      const hit = taxonomyCompileCache.get(cacheKey);
      taxonomyCompileCache.delete(cacheKey);
      taxonomyCompileCache.set(cacheKey, hit);
      return hit;
    }
    const facetsOut = [];
    if (Array.isArray(def.facets)) {
      for (let fi = 0; fi < def.facets.length; fi++) {
        const f = def.facets[fi];
        if (!f || !f.groups || typeof f.groups !== 'object') continue;
        const groupsOut = [];
        for (const [gName, pats] of Object.entries(f.groups)) {
          if (!Array.isArray(pats) || pats.length === 0) continue;
          const set = new Set();
          for (let k = 0; k < poolIndices.length; k++) {
            const idx = poolIndices[k];
            const ct = String(recordIds[idx] || '').split('::')[0];
            const cn = String((records[idx] && records[idx][0]) || '').toLowerCase();
            for (let p = 0; p < pats.length; p++) {
              if (matchTaxonomyPattern(pats[p], ct, cn)) { set.add(idx); break; }
            }
          }
          if (set.size > 0) groupsOut.push({ name: gName, set, count: set.size });
        }
        if (groupsOut.length > 0) facetsOut.push({ id: f.id || `f${fi}`, name: f.name || '分组', groups: groupsOut });
      }
    }
    const personaIdxToKey = new Map();
    const personaKeyToLabel = new Map();
    if (Array.isArray(def.personas)) {
      for (let pi = 0; pi < def.personas.length; pi++) {
        const pDef = def.personas[pi];
        if (!pDef || !pDef.name || !Array.isArray(pDef.match)) continue;
        const pKey = `p:${wtag}:${pi}`;
        for (let k = 0; k < poolIndices.length; k++) {
          const idx = poolIndices[k];
          if (personaIdxToKey.has(idx)) continue;
          const ct = String(recordIds[idx] || '').split('::')[0];
          const cn = String((records[idx] && records[idx][0]) || '').toLowerCase();
          for (let m = 0; m < pDef.match.length; m++) {
            if (matchTaxonomyPattern(pDef.match[m], ct, cn)) {
              personaIdxToKey.set(idx, pKey);
              personaKeyToLabel.set(pKey, pDef.name);
              break;
            }
          }
        }
      }
    }
    const compiled = { facets: facetsOut, personaIdxToKey, personaKeyToLabel };
    if (taxonomyCompileCache.size >= 5) {
      const oldest = taxonomyCompileCache.keys().next().value;
      if (oldest !== undefined) taxonomyCompileCache.delete(oldest);
    }
    taxonomyCompileCache.set(cacheKey, compiled);
    return compiled;
  }

  function extractBaseCharNameForFold(name) {
    const clean = cleanDisplayCharName(name);
    const m = clean.match(/^([^（(\[〔【]+?)(?:\s*[（(\[〔【].*)$/);
    return (m && m[1] && m[1].trim().length >= 1) ? m[1].trim() : clean;
  }

  const RE_DC_MARVEL_WORKS = /^(?:dc_comics|marvel|batman|superman|spider-man|x-men|avengers|justice_league|teen_titans|wonder_woman|deadpool|harley_quinn)/i;
  const MANTLE_STEMS = new Set([
    'robin', 'batgirl', 'flash', 'green_lantern', 'spider-man', 'spider-woman',
    'supergirl', 'superboy', 'captain_america', 'wolverine', 'thor', 'hawkeye',
    'ant-man', 'ghost_rider', 'blue_beetle', 'power_girl', 'catwoman', 'venom'
  ]);
  function getCtagFromIdx(idx) {
    return String(recordIds[idx] || '').split('::')[0].trim().toLowerCase();
  }
  function getCtagBaseStem(ct) {
    if (!ct) return '';
    const p = ct.indexOf('_(');
    return p > 0 ? ct.slice(0, p) : ct;
  }
  function isBaseFormScore(idx, wt) {
    const ct = getCtagFromIdx(idx);
    const stem = getCtagBaseStem(ct);
    const nameStr = String((records[idx] && records[idx][0]) || '');
    const hasParenName = /[（(]/.test(nameStr) || /·META/i.test(nameStr);
    if (ct && ct === stem) return 0;
    if (ct && wt && ct === `${stem}_(${wt})`) return 1;
    if (ct && /^[^()]+_\([^()]+\)$/.test(ct) && !hasParenName) return 2;
    if (!hasParenName) return 3;
    return 4;
  }
  function foldCharIndices(idxs, wtag, compiledTax) {
    if (!Array.isArray(idxs) || idxs.length === 0) return [];
    const groups = [];
    const keyToGroup = new Map();
    const pIdxMap = compiledTax ? compiledTax.personaIdxToKey : null;
    const pLabelMap = compiledTax ? compiledTax.personaKeyToLabel : null;
    // Pre-scan ctag stems within same work to detect multi-form stems (>=2 entries)
    const stemCounts = new Map();
    for (let i = 0; i < idxs.length; i++) {
      const idx = idxs[i];
      const wt = wtag || recordWorkTag[idx] || '';
      const stem = getCtagBaseStem(getCtagFromIdx(idx));
      if (stem && stem.length >= 2 && !(RE_DC_MARVEL_WORKS.test(wt) && MANTLE_STEMS.has(stem))) {
        const sk = `${wt}|${stem}`;
        stemCounts.set(sk, (stemCounts.get(sk) || 0) + 1);
      }
    }
    for (let i = 0; i < idxs.length; i++) {
      const idx = idxs[i];
      const rec = records[idx];
      if (!rec) continue;
      const wt = wtag || recordWorkTag[idx] || '';
      const stem = getCtagBaseStem(getCtagFromIdx(idx));
      let gKey = '';
      let gLabel = '';
      if (pIdxMap && pIdxMap.has(idx)) {
        gKey = pIdxMap.get(idx);
        gLabel = pLabelMap.get(gKey) || cleanDisplayCharName(rec[0]);
      } else if (stem && RE_DC_MARVEL_WORKS.test(wt) && MANTLE_STEMS.has(stem)) {
        gKey = `m:${wt}:${getCtagFromIdx(idx) || idx}`;
        gLabel = cleanDisplayCharName(rec[0]);
      } else if (stem && (stemCounts.get(`${wt}|${stem}`) || 0) >= 2) {
        gKey = `s:${wt}:${stem}`;
        gLabel = extractBaseCharNameForFold(rec[0]) || cleanDisplayCharName(rec[0]);
      } else {
        const base = extractBaseCharNameForFold(rec[0]);
        gKey = `b:${wt}:${base.toLowerCase()}`;
        gLabel = base;
      }
      let grp = keyToGroup.get(gKey);
      if (!grp) {
        grp = { key: gKey, label: gLabel, indices: [], wtag: wt };
        keyToGroup.set(gKey, grp);
        groups.push(grp);
      }
      grp.indices.push(idx);
    }
    // Ensure true base character is always sorted to index 0 of each folded group
    for (let gi = 0; gi < groups.length; gi++) {
      const grp = groups[gi];
      if (grp.indices.length > 1) {
        grp.indices.sort((a, b) => {
          const sa = isBaseFormScore(a, grp.wtag);
          const sb = isBaseFormScore(b, grp.wtag);
          if (sa !== sb) return sa - sb;
          return a - b;
        });
        const baseName = cleanDisplayCharName((records[grp.indices[0]] && records[grp.indices[0]][0]) || '');
        if (baseName) grp.label = extractBaseCharNameForFold(baseName) || baseName;
      }
    }
    return groups;
  }

  function inferWorkRegion(wtag, sub, explicitRegion) {
    if (explicitRegion && typeof explicitRegion === 'string') return explicitRegion;
    if (sub === '欧美动画与影视' || RE_WEST_WORKS.test(wtag)) return 'west';
    if (RE_CN_WORKS.test(wtag)) return 'cn';
    if (RE_KR_WORKS.test(wtag)) return 'kr';
    if (sub === '原创 / 画师企划 / 其他') return 'other';
    return 'jp';
  }
  function getWorkEra(year) {
    const y = Number(year) || 0;
    if (y < 1900) return 'unknown';
    if (y >= 2020) return '2020s';
    if (y >= 2010) return '2010s';
    if (y >= 2000) return '2000s';
    if (y >= 1990) return '1990s';
    return 'pre1990';
  }
  const RE_TRAIT_GENDER = /角色性别[：:]\s*([^\s。，\n]+)/;
  // 仅允许颜色与 hair/eyes 之间隔 0-1 个短修饰词（如 silver-white hair / light blue eyes），避免跨词误标 red_ribbon_in_black_hair
  const HAIR_BITS = [
    [1 << 2, /(?:^|[^a-z])black(?:[\s_-](?:white|silver|grey|gray|blue|red|brown|purple|green|pink|orange|blonde|blond|gold|golden|tinted|colored|ish))?[\s_-]+hair\b/i],
    [1 << 3, /(?:^|[^a-z])(?:brown|chestnut|brunette|auburn)(?:[\s_-](?:black|blonde|blond|red|orange|grey|gray|white|gold|golden|ish))?[\s_-]+hair\b/i],
    [1 << 4, /(?:^|[^a-z])(?:blonde|blond|golden|yellow)(?:[\s_-](?:white|silver|pink|orange|brown|green|ish))?[\s_-]+hair\b/i],
    [1 << 5, /(?:^|[^a-z])(?:white|silver|grey|gray)(?:[\s_-](?:white|silver|grey|gray|blue|purple|pink|blonde|blond|black|ish))?[\s_-]+hair\b/i],
    [1 << 6, /(?:^|[^a-z])(?:blue|aqua|cyan|teal)(?:[\s_-](?:green|white|silver|grey|gray|purple|black|ish))?[\s_-]+hair\b/i],
    [1 << 7, /(?:^|[^a-z])(?:pink|magenta)(?:[\s_-](?:white|silver|blonde|blond|purple|red|orange|ish))?[\s_-]+hair\b/i],
    [1 << 8, /(?:^|[^a-z])(?:red|crimson|scarlet)(?:[\s_-](?:brown|orange|pink|black|purple|ish))?[\s_-]+hair\b/i],
    [1 << 9, /(?:^|[^a-z])(?:purple|violet|lavender)(?:[\s_-](?:blue|pink|white|silver|black|grey|gray|ish))?[\s_-]+hair\b/i],
    [1 << 10, /(?:^|[^a-z])(?:green|emerald)(?:[\s_-](?:blue|yellow|black|white|grey|gray|ish))?[\s_-]+hair\b/i],
    [1 << 11, /(?:^|[^a-z])(?:orange|ginger)(?:[\s_-](?:red|brown|yellow|blonde|blond|pink|ish))?[\s_-]+hair\b/i],
    [1 << 12, /(?:^|[^a-z])(?:multicolored|two-tone|gradient|split-color|rainbow)[\s_-]+hair\b/i],
  ];
  const EYE_BITS = [
    [1 << 14, /(?:^|[^a-z])(?:blue|aqua|cyan)(?:[\s_-](?:green|grey|gray|purple|ish))?[\s_-]+eyes\b/i],
    [1 << 15, /(?:^|[^a-z])brown(?:[\s_-](?:red|amber|gold|golden|ish))?[\s_-]+eyes\b/i],
    [1 << 16, /(?:^|[^a-z])(?:red|crimson)(?:[\s_-](?:orange|pink|purple|brown|ish))?[\s_-]+eyes\b/i],
    [1 << 17, /(?:^|[^a-z])(?:green|emerald)(?:[\s_-](?:blue|yellow|gold|golden|ish))?[\s_-]+eyes\b/i],
    [1 << 18, /(?:^|[^a-z])(?:purple|violet)(?:[\s_-](?:blue|pink|red|ish))?[\s_-]+eyes\b/i],
    [1 << 19, /(?:^|[^a-z])(?:yellow|amber|golden|gold)(?:[\s_-](?:orange|green|brown|ish))?[\s_-]+eyes\b/i],
    [1 << 20, /(?:^|[^a-z])black[\s_-]+eyes\b/i],
    [1 << 21, /(?:^|[^a-z])pink(?:[\s_-](?:red|purple|ish))?[\s_-]+eyes\b/i],
    [1 << 22, /(?:^|[^a-z])(?:grey|gray|white|silver)(?:[\s_-](?:blue|green|purple|ish))?[\s_-]+eyes\b/i],
    [1 << 23, /(?:^|[^a-z])orange(?:[\s_-](?:red|yellow|amber|ish))?[\s_-]+eyes\b/i],
    [1 << 24, /\bheterochromia\b/i],
  ];
  function extractCharTraits(content) {
    if (!content || typeof content !== 'string') return 0;
    let mask = 0;
    const mg = RE_TRAIT_GENDER.exec(content);
    if (mg) {
      const g = mg[1];
      const baseG = g.replace(/[（(][^）)]*[）)]/g, '');
      const hasF = baseG.includes('女');
      const hasM = baseG.includes('男');
      if (hasF && hasM) mask |= 3;
      else if (hasF) mask |= 1;
      else if (hasM) mask |= 2;
      else mask |= 3;
    }
    for (let i = 0; i < HAIR_BITS.length; i++) {
      if (HAIR_BITS[i][1].test(content)) mask |= HAIR_BITS[i][0];
    }
    for (let i = 0; i < EYE_BITS.length; i++) {
      if (EYE_BITS[i][1].test(content)) mask |= EYE_BITS[i][0];
    }
    return mask;
  }
  async function copyTextCompat(text, okMsg = '已复制到剪贴板') {
    const str = String(text || '');
    if (!str) return;
    try {
      if (topWin.navigator && topWin.navigator.clipboard && typeof topWin.navigator.clipboard.writeText === 'function') {
        await topWin.navigator.clipboard.writeText(str);
        showToast(`📋 ${okMsg}`);
        return;
      }
    } catch {}
    try {
      const ta = topDoc.createElement('textarea');
      ta.value = str;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      topDoc.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = topDoc.execCommand && topDoc.execCommand('copy');
      ta.remove();
      showToast(ok ? `📋 ${okMsg}` : '复制失败，请长按下方文本框手动复制', !ok);
    } catch {
      showToast('复制失败，请长按下方文本框手动复制', true);
    }
  }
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

  async function savePostsStatsToDB(payloadObj) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction([DB_STORE], 'readwrite');
        tx.objectStore(DB_STORE).put(payloadObj, DB_POSTS_KEY);
        tx.oncomplete = () => { try { db.close(); } catch {} resolve(); };
        tx.onerror = () => { try { db.close(); } catch {} reject(tx.error); };
      });
    } catch {}
  }

  async function loadPostsStatsFromDB() {
    try {
      const db = await openDB();
      const res = await new Promise((resolve) => {
        const tx = db.transaction([DB_STORE], 'readonly');
        const req = tx.objectStore(DB_STORE).get(DB_POSTS_KEY);
        req.onsuccess = () => { try { db.close(); } catch {} resolve(req.result || null); };
        req.onerror = () => { try { db.close(); } catch {} resolve(null); };
      });
      if (res && Array.isArray(res.posts)) {
        recordPosts = Uint32Array.from(res.posts);
        postsStatsMeta = {
          updatedAt: String(res.updatedAt || ''),
          sha256: String(res.sha256 || ''),
          updateCadenceDays: Number(res.updateCadenceDays) || 14,
          matchedCount: Number(res.matchedCount) || 0,
        };
      }
    } catch {}
  }

  async function syncPostsStatsFromManifest(mObj, baseManifestUrl, onStatus) {
    try {
      const ps = mObj && mObj.postsStats;
      if (!ps || !ps.file || !ps.sha256) return false;
      const psSha = normSha256(ps.sha256);
      if (postsStatsMeta.sha256 === psSha && recordPosts.length === Number(ps.count || 0) && recordPosts.length > 0) {
        return false;
      }
      if (onStatus) onStatus(`正在同步 Danbooru 精准热度快照（${ps.updatedAt || '最新'}）...`);
      const psUrl = resolveRelativeUrl(baseManifestUrl.split('?')[0], String(ps.file));
      const preferFreshPs = /^https?:\/\/raw\.githubusercontent\.com\//i.test(String(baseManifestUrl || ''));
      const { bytes } = await fetchShardBytesVerified(psUrl, psSha, Number(ps.bytes) || 0, undefined, preferFreshPs);
      const dec = await decodeJsonBytes(bytes);
      if (dec && Array.isArray(dec.posts)) {
        recordPosts = Uint32Array.from(dec.posts);
        postsStatsMeta = {
          updatedAt: String(dec.updatedAt || ps.updatedAt || ''),
          sha256: psSha,
          updateCadenceDays: Number(dec.updateCadenceDays || ps.updateCadenceDays) || 14,
          matchedCount: Number(dec.matchedCount || ps.matchedCount) || 0,
        };
        await savePostsStatsToDB({ ...postsStatsMeta, posts: dec.posts });
        return true;
      }
    } catch (e) {
      console.warn('[FanworkAtlas] postsStats sync skipped:', e);
    }
    return false;
  }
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
        fontScale: parsed.fontScale === 'auto' ? 'auto' : ([0.9, 1, 1.12, 1.25].includes(Number(parsed.fontScale)) ? Number(parsed.fontScale) : 'auto'),
        scanRole: parsed.scanRole === 'all' ? 'all' : 'assistant',
        scanDepth: clampInt(parsed.scanDepth, 1, 5, DEFAULT_CFG.scanDepth),
        maxEntries: (parsed.maxEntries !== null && parsed.maxEntries !== undefined && String(parsed.maxEntries).trim() !== '' && Number.isFinite(Number(parsed.maxEntries)) && Number(parsed.maxEntries) >= 0) ? Math.floor(Number(parsed.maxEntries)) : DEFAULT_CFG.maxEntries,
        maxOutfits: clampInt(parsed.maxOutfits, 1, 15, DEFAULT_CFG.maxOutfits),
        skin: (typeof parsed.skin === 'string' && parsed.skin) ? parsed.skin : DEFAULT_CFG.skin,
        skipGreeting: parsed.skipGreeting !== false,
        enableOutfits: parsed.enableOutfits !== false,
        outfitAutoTrigger: parsed.outfitAutoTrigger === true,
        pinnedOutfitIds: Array.isArray(parsed.pinnedOutfitIds) ? parsed.pinnedOutfitIds.filter((x) => typeof x === 'string' && x) : [],
        recentOutfitSubs: Array.isArray(parsed.recentOutfitSubs)
          ? Array.from(new Set(parsed.recentOutfitSubs.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()))).slice(0, 3)
          : [],
        diyOverrides: (parsed.diyOverrides && typeof parsed.diyOverrides === 'object' && !Array.isArray(parsed.diyOverrides)) ? parsed.diyOverrides : {},
        diyCustomChars: Array.isArray(parsed.diyCustomChars) ? parsed.diyCustomChars.filter((x) => x && typeof x.name === 'string' && x.name.trim()) : [],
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
    try {
      topWin.localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
      return true;
    } catch (err) {
      if (err && err.name === 'SecurityError') return true;
      return false;
    }
  }

  function clampInt(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  // -------------------- 酒馆多格式文本清洗 --------------------
  function cleanTavernText(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let s = raw;
    s = s.replace(/<(think|thinking|thought|reasoning|cot|scratchpad|antThinking|reflection|inner_thought|thinking_process)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    s = s.replace(/\[(思考|thinking|thought|cot)\][\s\S]*?\[\/\1\]/gi, ' ');
    // 若存在未配对开标签但有闭合 </think> 或 </thinking> 且位于文本前半段，剔除其前部思考残余
    const loneEnd = s.search(/<\/(think|thinking|thought|reasoning|antThinking)\s*>/i);
    if (loneEnd > 0 && loneEnd < s.length * 0.65) {
      const mClose = s.slice(loneEnd).match(/^<\/(think|thinking|thought|reasoning|antThinking)\s*>/i);
      if (mClose) s = s.slice(loneEnd + mClose[0].length);
    }
    s = s.replace(/<\/?(think|thinking|thought|reasoning|cot|scratchpad|antThinking|reflection|inner_thought|thinking_process)\b[^>]*>/gi, ' ');
    s = s.replace(/<(script|style|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    s = s.replace(/<!--[\s\S]*?-->/g, ' ');
    s = s.replace(/<(images|image|UpdateVariable|variable_update|memory|status_block)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    s = s.replace(/```[\s\S]*?```/g, ' ');
    s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
    s = s.replace(/<\/?[a-zA-Z][^>]*>/g, '');
    s = s
      .replace(/&nbsp;/gi, ' ')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&amp;/gi, '&');
    s = s.replace(/[\u200B-\u200D\uFEFF]/g, '');
    s = s.replace(/(\*\*|__|~~|`)/g, '');
    s = s.replace(/\*([^\n*]{1,24})\*/g, '$1');
    s = s.replace(/[ \t\r]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    return s;
  }

  // -------------------- IndexedDB 存储 --------------------
  function getIDB() {
    return topWin.indexedDB || window.indexedDB;
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      const idb = getIDB();
      if (!idb) return reject(new Error('当前环境不支持 IndexedDB'));
      const req = idb.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
        if (!db.objectStoreNames.contains(DB_CHUNK_STORE)) {
          db.createObjectStore(DB_CHUNK_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('打开 IndexedDB 失败'));
    });
  }

  function cachePutContent(idx, text) {
    if (contentCache.size >= 300) {
      const firstKey = contentCache.keys().next().value;
      if (firstKey !== undefined) contentCache.delete(firstKey);
    }
    contentCache.set(idx, text);
  }


  function shardGenFromSha(sha) {
    return String(sha || '').trim().toLowerCase().slice(0, 12);
  }
  function resolveCharChunkRef(idx) {
    if (isShardedStoreMode && shardedMetaRef && Array.isArray(shardedMetaRef.charShards)) {
      const shards = shardedMetaRef.charShards;
      for (let i = 0; i < shards.length; i++) {
        const s = shards[i];
        if (idx >= s.start && idx < s.start + s.count) {
          const localChunk = Math.floor((idx - s.start) / CHUNK_SIZE);
          const gen = s.gen || shardGenFromSha(s.sha256);
          return { key: `chunk_${gen}_${localChunk}`, base: s.start + localChunk * CHUNK_SIZE };
        }
      }
    }
    const cid = Math.floor(idx / CHUNK_SIZE);
    return { key: `chunk_${cid}`, base: cid * CHUNK_SIZE };
  }
  function resolveOutfitChunkRef(idx) {
    if (isShardedStoreMode && shardedMetaRef && Array.isArray(shardedMetaRef.outfitShards)) {
      const shards = shardedMetaRef.outfitShards;
      for (let i = 0; i < shards.length; i++) {
        const s = shards[i];
        if (idx >= s.start && idx < s.start + s.count) {
          const localChunk = Math.floor((idx - s.start) / CHUNK_SIZE);
          const gen = s.gen || shardGenFromSha(s.sha256);
          return { key: `outfit_chunk_${gen}_${localChunk}`, base: s.start + localChunk * CHUNK_SIZE };
        }
      }
    }
    const cid = Math.floor(idx / CHUNK_SIZE);
    return { key: `outfit_chunk_${cid}`, base: cid * CHUNK_SIZE };
  }
  function listStoreKeys(store, cb) {
    if (typeof store.getAllKeys === 'function') {
      const req = store.getAllKeys();
      req.onsuccess = () => cb(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => cb([]);
      return;
    }
    const keys = [];
    const curReq = typeof store.openKeyCursor === 'function' ? store.openKeyCursor() : (typeof store.openCursor === 'function' ? store.openCursor() : null);
    if (!curReq) { cb([]); return; }
    curReq.onsuccess = (e) => {
      const cur = e.target.result;
      if (cur) { keys.push(cur.key); cur.continue(); }
      else cb(keys);
    };
    curReq.onerror = () => cb(keys);
  }
  async function auditLocalShardedKeysInDB(meta) {
    const missingCharIds = new Set();
    const missingOutfitIds = new Set();
    if (!meta || !meta.sharded) return { allIntact: false, missingCharIds, missingOutfitIds };
    try {
      const db = await openDB();
      if (!db.objectStoreNames.contains(DB_STORE) || !db.objectStoreNames.contains(DB_CHUNK_STORE)) {
        try { db.close(); } catch {}
        for (const s of (meta.charShards || [])) missingCharIds.add(s.id);
        for (const s of (meta.outfitShards || [])) missingOutfitIds.add(s.id);
        return { allIntact: false, missingCharIds, missingOutfitIds };
      }
      return await new Promise((resolve) => {
        const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readonly');
        const pStore = tx.objectStore(DB_STORE);
        const cStore = tx.objectStore(DB_CHUNK_STORE);
        let pSet = null;
        let cSet = null;
        const finish = () => {
          if (!pSet || !cSet) return;
          try { db.close(); } catch {}
          for (const s of (meta.charShards || [])) {
            const gen = s.gen || shardGenFromSha(s.sha256);
            const hotKey = gen ? `hot_shard_${s.id}_${gen}` : `hot_shard_${s.id}`;
            if (!pSet.has(hotKey)) { missingCharIds.add(s.id); continue; }
            const cnt = Math.ceil((s.count || 0) / CHUNK_SIZE);
            for (let k = 0; k < cnt; k++) {
              if (!cSet.has(`chunk_${gen}_${k}`)) { missingCharIds.add(s.id); break; }
            }
          }
          for (const s of (meta.outfitShards || [])) {
            const gen = s.gen || shardGenFromSha(s.sha256);
            const hotKey = gen ? `hot_outfit_shard_${s.id}_${gen}` : `hot_outfit_shard_${s.id}`;
            if (!pSet.has(hotKey)) { missingOutfitIds.add(s.id); continue; }
            const cnt = Math.ceil((s.count || 0) / CHUNK_SIZE);
            for (let k = 0; k < cnt; k++) {
              if (!cSet.has(`outfit_chunk_${gen}_${k}`)) { missingOutfitIds.add(s.id); break; }
            }
          }
          resolve({ allIntact: missingCharIds.size === 0 && missingOutfitIds.size === 0, missingCharIds, missingOutfitIds });
        };
        listStoreKeys(pStore, (keys) => { pSet = new Set(keys.map(String)); finish(); });
        listStoreKeys(cStore, (keys) => { cSet = new Set(keys.map(String)); finish(); });
        tx.onerror = () => {
          try { db.close(); } catch {}
          for (const s of (meta.charShards || [])) missingCharIds.add(s.id);
          for (const s of (meta.outfitShards || [])) missingOutfitIds.add(s.id);
          resolve({ allIntact: false, missingCharIds, missingOutfitIds });
        };
      });
    } catch {
      for (const s of (meta.charShards || [])) missingCharIds.add(s.id);
      for (const s of (meta.outfitShards || [])) missingOutfitIds.add(s.id);
      return { allIntact: false, missingCharIds, missingOutfitIds };
    }
  }

  function collectLiveShardKeys(meta) {
    const pKeys = new Set();
    const cKeys = new Set();
    if (!meta || !meta.sharded) return { pKeys, cKeys };
    for (const s of (meta.charShards || [])) {
      const gen = s.gen || shardGenFromSha(s.sha256);
      pKeys.add(`hot_shard_${s.id}_${gen}`);
      const cnt = Math.ceil((s.count || 0) / CHUNK_SIZE);
      for (let k = 0; k < cnt; k++) cKeys.add(`chunk_${gen}_${k}`);
    }
    for (const s of (meta.outfitShards || [])) {
      const gen = s.gen || shardGenFromSha(s.sha256);
      pKeys.add(`hot_outfit_shard_${s.id}_${gen}`);
      const cnt = Math.ceil((s.count || 0) / CHUNK_SIZE);
      for (let k = 0; k < cnt; k++) cKeys.add(`outfit_chunk_${gen}_${k}`);
    }
    return { pKeys, cKeys };
  }

  async function fetchCharContentsByIndices(idxs) {
    const result = new Map();
    if (!Array.isArray(idxs) || idxs.length === 0) return result;
    const missingByChunk = new Map();
    for (let i = 0; i < idxs.length; i++) {
      const idx = idxs[i];
      if (idx < 0 || idx >= records.length) continue;
      const recCid = recordIds[idx];
      const diyOv = recCid && cfg.diyOverrides && cfg.diyOverrides[recCid];
      if (diyOv && typeof diyOv.content === 'string' && diyOv.content.trim()) {
        cachePutContent(idx, diyOv.content);
        result.set(idx, diyOv.content);
        continue;
      }
      if (contentCache.has(idx)) {
        result.set(idx, contentCache.get(idx));
        continue;
      }
      const inMem = records[idx] && records[idx][3];
      if (typeof inMem === 'string' && inMem.length > 0) {
        cachePutContent(idx, inMem);
        result.set(idx, inMem);
        continue;
      }
      const ref = resolveCharChunkRef(idx);
      let entry = missingByChunk.get(ref.key);
      if (!entry) { entry = { base: ref.base, list: [] }; missingByChunk.set(ref.key, entry); }
      entry.list.push(idx);
    }
    if (missingByChunk.size === 0) return result;
    try {
      const db = await openDB();
      if (!db.objectStoreNames.contains(DB_CHUNK_STORE)) { db.close(); return result; }
      await new Promise((resolve) => {
        const tx = db.transaction(DB_CHUNK_STORE, 'readonly');
        const store = tx.objectStore(DB_CHUNK_STORE);
        let left = missingByChunk.size;
        const doneOne = () => { if (--left <= 0) { db.close(); resolve(); } };
        for (const [ckey, entry] of missingByChunk.entries()) {
          const { base, list } = entry;
          const req = store.get(ckey);
          req.onsuccess = () => {
            try {
              const raw = req.result;
              const arr = typeof raw === 'string' ? JSON.parse(raw) : (Array.isArray(raw) ? raw : []);
              for (let k = 0; k < list.length; k++) {
                const idx = list[k];
                const txt = String(arr[idx - base] || '');
                cachePutContent(idx, txt);
                result.set(idx, txt);
              }
            } catch {}
            doneOne();
          };
          req.onerror = () => doneOne();
        }
      });
    } catch {}
    return result;
  }

  async function hydrateFullRecordsForExport(strict = true, excludeDiy = true) {
    // 当 excludeDiy=true（用于备份、增量合并、云端补丁、一键去重）时，仅读取纯净底库（不含 DIY 覆盖与自建角色），防止 DIY 被永久写进底库或重复叠加
    const srcList = (excludeDiy && lastLoadedPackRef && Array.isArray(lastLoadedPackRef.records))
      ? lastLoadedPackRef.records
      : records;
    const n = srcList.length;
    const out = new Array(n);
    const needChunks = new Map();
    for (let i = 0; i < n; i++) {
      const r = srcList[i];
      if (typeof r[3] === 'string' && r[3].length > 0) {
        out[i] = [r[0], r[1], r[2], r[3], r[4] || 0, r[5] || 0];
      } else if (!excludeDiy && contentCache.has(i) && contentCache.get(i)) {
        out[i] = [r[0], r[1], r[2], contentCache.get(i), r[4] || 0, r[5] || 0];
      } else {
        const ref = resolveCharChunkRef(i);
        let entry = needChunks.get(ref.key);
        if (!entry) { entry = { base: ref.base, end: i + 1 }; needChunks.set(ref.key, entry); }
        else if (i + 1 > entry.end) entry.end = i + 1;
      }
    }
    if (needChunks.size > 0) {
      const db = await openDB();
      if (!db.objectStoreNames.contains(DB_CHUNK_STORE)) {
        db.close();
        if (strict && isHotSplitMode) throw new Error('本地正文分片表缺失，已中止以防写入空正文');
      } else {
        await new Promise((resolve, reject) => {
          let failed = false;
          const fail = (err) => {
            if (failed) return;
            failed = true;
            try { db.close(); } catch {}
            reject(err instanceof Error ? err : new Error(String(err || '读取正文分片失败')));
          };
          const tx = db.transaction(DB_CHUNK_STORE, 'readonly');
          const store = tx.objectStore(DB_CHUNK_STORE);
          let left = needChunks.size;
          const doneOne = () => { if (!failed && --left <= 0) { db.close(); resolve(); } };
          tx.onerror = () => { if (strict) fail(tx.error || new Error('正文分片事务失败')); else doneOne(); };
          for (const [ckey, entry] of needChunks.entries()) {
            const { base, end } = entry;
            const req = store.get(ckey);
            req.onsuccess = () => {
              if (failed) return;
              try {
                const raw = req.result;
                if (raw === undefined || raw === null) {
                  if (strict && isHotSplitMode) return fail(new Error(`缺失本地正文分片 ${ckey}`));
                }
                const arr = typeof raw === 'string' ? JSON.parse(raw) : (Array.isArray(raw) ? raw : null);
                const limit = Math.min(n, end);
                const expectedLen = limit - base;
                if (!Array.isArray(arr) || (strict && isHotSplitMode && arr.length < expectedLen)) {
                  if (strict && isHotSplitMode) return fail(new Error(`正文分片 ${ckey} 损坏或截短 (${Array.isArray(arr) ? arr.length : 0}/${expectedLen})`));
                } else {
                  for (let i = base; i < limit; i++) {
                    const cell = arr[i - base];
                    if (strict && isHotSplitMode && (typeof cell !== 'string' || !cell.trim())) {
                      return fail(new Error(`正文分片 ${ckey} 第 ${i - base} 条正文为空或损坏`));
                    }
                    if (!out[i]) {
                      const r = srcList[i];
                      out[i] = [r[0], r[1], r[2], String(cell || ''), r[4] || 0, r[5] || 0];
                    }
                  }
                }
              } catch (err) {
                if (strict) return fail(err);
              }
              doneOne();
            };
            req.onerror = () => {
              if (strict) fail(req.error || new Error(`读取正文分片 ${ckey} 失败`));
              else doneOne();
            };
          }
        });
      }
    }
    for (let i = 0; i < n; i++) {
      if (!out[i]) {
        const r = srcList[i];
        out[i] = [r[0], r[1], r[2], String(r[3] || ''), r[4] || 0, r[5] || 0];
      }
    }
    return out;
  }

  const outfitContentCache = new Map(); // LRU: outfitIdx -> full outfit prompt (max 64)
  let isOutfitHotSplitMode = false;
  function cachePutOutfitContent(idx, text) {
    if (outfitContentCache.has(idx)) outfitContentCache.delete(idx);
    outfitContentCache.set(idx, text);
    if (outfitContentCache.size > 64) {
      const oldest = outfitContentCache.keys().next().value;
      if (oldest !== undefined) outfitContentCache.delete(oldest);
    }
  }
  async function fetchOutfitContentsByIndices(indices) {
    const result = new Map();
    if (!Array.isArray(indices) || indices.length === 0) return result;
    const needByChunk = new Map();
    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k];
      const o = outfits[idx];
      if (!o) continue;
      if (typeof o[3] === 'string' && o[3].length > 0) {
        result.set(idx, o[3]);
      } else if (outfitContentCache.has(idx)) {
        const hit = outfitContentCache.get(idx);
        outfitContentCache.delete(idx);
        outfitContentCache.set(idx, hit);
        result.set(idx, hit);
      } else {
        const ref = resolveOutfitChunkRef(idx);
        let entry = needByChunk.get(ref.key);
        if (!entry) { entry = { base: ref.base, idxList: [] }; needByChunk.set(ref.key, entry); }
        entry.idxList.push(idx);
      }
    }
    if (needByChunk.size === 0) return result;
    try {
      const db = await openDB();
      if (!db.objectStoreNames.contains(DB_CHUNK_STORE)) { db.close(); return result; }
      await new Promise((resolve) => {
        const tx = db.transaction(DB_CHUNK_STORE, 'readonly');
        const store = tx.objectStore(DB_CHUNK_STORE);
        let left = needByChunk.size;
        const doneOne = () => { if (--left <= 0) { db.close(); resolve(); } };
        for (const [ckey, entry] of needByChunk.entries()) {
          const { base, idxList } = entry;
          const req = store.get(ckey);
          req.onsuccess = () => {
            try {
              const raw = req.result;
              const arr = typeof raw === 'string' ? JSON.parse(raw) : (Array.isArray(raw) ? raw : null);
              if (arr) {
                for (let j = 0; j < idxList.length; j++) {
                  const idx = idxList[j];
                  const txt = arr[idx - base];
                  if (typeof txt === 'string' && txt) {
                    cachePutOutfitContent(idx, txt);
                    result.set(idx, txt);
                  }
                }
              }
            } catch {}
            doneOne();
          };
          req.onerror = doneOne;
        }
      });
    } catch {}
    return result;
  }
  async function hydrateAllOutfitsAsync(strict = false) {
    const n = outfits.length;
    if (n === 0) return [];
    const cloneOutfitWithContent = (o, txt) => (
      Array.isArray(o[10])
        ? [o[0], o[1], o[2], txt, o[4] || 0, o[5] || '', o[6] || '', o[7] || '', o[8] || '', o[9] || '', o[10].slice()]
        : [o[0], o[1], o[2], txt, o[4] || 0, o[5] || '', o[6] || '', o[7] || '', o[8] || '', o[9] || '']
    );
    const out = new Array(n);
    const needChunks = new Map();
    for (let i = 0; i < n; i++) {
      const o = outfits[i];
      if (typeof o[3] === 'string' && o[3].length > 0) {
        out[i] = cloneOutfitWithContent(o, o[3]);
      } else if (!strict && outfitContentCache.has(i) && outfitContentCache.get(i)) {
        out[i] = cloneOutfitWithContent(o, outfitContentCache.get(i));
      } else {
        const ref = resolveOutfitChunkRef(i);
        let entry = needChunks.get(ref.key);
        if (!entry) { entry = { base: ref.base, end: i + 1 }; needChunks.set(ref.key, entry); }
        else if (i + 1 > entry.end) entry.end = i + 1;
      }
    }
    if (needChunks.size > 0) {
      const db = await openDB();
      if (!db.objectStoreNames.contains(DB_CHUNK_STORE)) {
        db.close();
        if (strict && isOutfitHotSplitMode) throw new Error('本地服装分片表缺失');
      } else {
        await new Promise((resolve, reject) => {
          let failed = false;
          const fail = (err) => { if (failed) return; failed = true; try { db.close(); } catch {} reject(err); };
          const tx = db.transaction(DB_CHUNK_STORE, 'readonly');
          const store = tx.objectStore(DB_CHUNK_STORE);
          let left = needChunks.size;
          const doneOne = () => { if (!failed && --left <= 0) { db.close(); resolve(); } };
          tx.onerror = () => { if (strict) fail(tx.error || new Error('服装分片事务失败')); else doneOne(); };
          for (const [ckey, entry] of needChunks.entries()) {
            const { base, end } = entry;
            const req = store.get(ckey);
            req.onsuccess = () => {
              if (failed) return;
              try {
                const raw = req.result;
                const arr = typeof raw === 'string' ? JSON.parse(raw) : (Array.isArray(raw) ? raw : null);
                const limit = Math.min(n, end);
                const expectedLen = limit - base;
                if (!Array.isArray(arr) || (strict && isOutfitHotSplitMode && arr.length < expectedLen)) {
                  if (strict && isOutfitHotSplitMode) return fail(new Error(`服装分片 ${ckey} 缺失或截短`));
                } else {
                  for (let i = base; i < limit; i++) {
                    const cell = arr[i - base];
                    if (strict && isOutfitHotSplitMode && typeof cell !== 'string') {
                      return fail(new Error(`服装分片 ${ckey} 第 ${i - base} 条数据类型损坏`));
                    }
                    if (!out[i]) {
                      const o = outfits[i];
                      out[i] = cloneOutfitWithContent(o, String(cell || ''));
                    }
                  }
                }
              } catch (err) { if (strict) return fail(err); }
              doneOne();
            };
            req.onerror = () => { if (strict) fail(req.error || new Error(`读取服装分片 ${ckey} 失败`)); else doneOne(); };
          }
        });
      }
    }
    for (let i = 0; i < n; i++) {
      if (!out[i]) {
        const o = outfits[i];
        out[i] = cloneOutfitWithContent(o, String(o[3] || ''));
      }
    }
    return out;
  }

  async function readShardedMetaFromDB(key = DB_META_KEY, strict = false) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        let settled = false;
        const finishOk = (val) => { if (!settled) { settled = true; try { db.close(); } catch {} resolve(val); } };
        const finishErr = (err) => {
          if (settled) return;
          settled = true;
          try { db.close(); } catch {}
          if (strict) reject(err instanceof Error ? err : new Error(String(err || `读取分片元数据 ${key} 失败`)));
          else resolve(null);
        };
        const tx = db.transaction(DB_STORE, 'readonly');
        const req = tx.objectStore(DB_STORE).get(key);
        req.onsuccess = () => {
          const raw = req.result;
          if (raw === undefined || raw === null) return finishOk(null);
          try {
            const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (obj && obj.sharded) return finishOk(obj);
            if (strict) return finishErr(new Error(`分片元数据 ${key} 结构无效`));
            finishOk(null);
          } catch (e) {
            finishErr(e);
          }
        };
        req.onerror = () => finishErr(req.error || new Error(`读取分片元数据 ${key} 失败`));
        tx.onerror = () => finishErr(tx.error || new Error(`分片元数据事务 ${key} 失败`));
      });
    } catch (e) {
      if (strict) throw e;
      return null;
    }
  }

  async function saveCharShardToDB(shardId, gen, rawRecs, vols) {
    if (isDestroyed) throw new Error('实例已销毁，已中止分片写入');
    const n = Array.isArray(rawRecs) ? rawRecs.length : 0;
    const hotShard = new Array(n);
    const chunks = [];
    for (let base = 0; base < n; base += CHUNK_SIZE) {
      const end = Math.min(n, base + CHUNK_SIZE);
      const slice = new Array(end - base);
      for (let i = base; i < end; i++) {
        const r = rawRecs[i];
        const content = String((r && r[3]) || '');
        slice[i - base] = content;
        const ctag = (typeof r[6] === 'string' && r[6]) ? r[6] : extractCtag(content);
        const wtag = (typeof r[7] === 'string' && r[7]) ? r[7] : extractWorkTag(content, (vols && vols[r[5] || 0]) || '');
        const traits = (typeof r[9] === 'number' && r[9] > 0) ? r[9] : extractCharTraits(content);
        hotShard[i] = [r[0], r[1], r[2], '', r[4] || 0, r[5] || 0, ctag, wtag, r[8] || '', traits];
      }
      chunks.push([`chunk_${gen}_${Math.floor(base / CHUNK_SIZE)}`, JSON.stringify(slice)]);
    }
    const hotKey = `hot_shard_${shardId}_${gen}`;
    const hotPayload = JSON.stringify(hotShard);
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readwrite');
      const pStore = tx.objectStore(DB_STORE);
      const cStore = tx.objectStore(DB_CHUNK_STORE);
      pStore.put(hotPayload, hotKey);
      for (let c = 0; c < chunks.length; c++) cStore.put(chunks[c][1], chunks[c][0]);
      tx.oncomplete = () => { db.close(); resolve({ hotKey, chunkKeys: chunks.map((c) => c[0]) }); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error(`写入角色分片 ${shardId} 失败`)); };
    });
  }

  async function saveOutfitShardToDB(shardId, gen, rawOutfits) {
    if (isDestroyed) throw new Error('实例已销毁，已中止服装分片写入');
    const m = Array.isArray(rawOutfits) ? rawOutfits.length : 0;
    const hotOutfits = new Array(m);
    const chunks = [];
    for (let base = 0; base < m; base += CHUNK_SIZE) {
      const end = Math.min(m, base + CHUNK_SIZE);
      const oSlice = new Array(end - base);
      for (let i = base; i < end; i++) {
        const o = rawOutfits[i];
        const oc = String((o && o[3]) || '');
        oSlice[i - base] = oc;
        const om = oc.match(/服装的tag是([^，,\n。]+)/);
        const od = oc.match(/服装细节tag是([^。\n]+)/);
        const otag = (o && typeof o[8] === 'string' && o[8]) ? o[8] : (om && om[1] ? om[1].trim().toLowerCase() : '');
        const odet = (o && typeof o[9] === 'string' && o[9]) ? o[9] : (od && od[1] ? od[1].trim().toLowerCase() : '');
        hotOutfits[i] = Array.isArray(o && o[10])
          ? [o[0], o[1], o[2], '', o[4] || 0, o[5] || '', o[6] || '', o[7] || '', otag, odet, o[10]]
          : [o[0], o[1], o[2], '', o[4] || 0, o[5] || '', o[6] || '', o[7] || '', otag, odet];
      }
      chunks.push([`outfit_chunk_${gen}_${Math.floor(base / CHUNK_SIZE)}`, JSON.stringify(oSlice)]);
    }
    const hotKey = `hot_outfit_shard_${shardId}_${gen}`;
    const hotPayload = JSON.stringify(hotOutfits);
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readwrite');
      const pStore = tx.objectStore(DB_STORE);
      const cStore = tx.objectStore(DB_CHUNK_STORE);
      pStore.put(hotPayload, hotKey);
      for (let c = 0; c < chunks.length; c++) cStore.put(chunks[c][1], chunks[c][0]);
      tx.oncomplete = () => { db.close(); resolve({ hotKey, chunkKeys: chunks.map((c) => c[0]) }); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error(`写入服装分片 ${shardId} 失败`)); };
    });
  }

  async function cleanupStagedKeys(stagedPackKeys, stagedChunkKeys) {
    if ((!stagedPackKeys || stagedPackKeys.length === 0) && (!stagedChunkKeys || stagedChunkKeys.length === 0)) return;
    try {
      const db = await openDB();
      await new Promise((resolve) => {
        const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readwrite');
        const pStore = tx.objectStore(DB_STORE);
        const cStore = tx.objectStore(DB_CHUNK_STORE);
        for (const k of (stagedPackKeys || [])) { try { pStore.delete(k); } catch {} }
        for (const k of (stagedChunkKeys || [])) { try { cStore.delete(k); } catch {} }
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); resolve(); };
      });
    } catch {}
  }

  async function commitShardedMetaToDB(metaObj, prevMeta, keepPrevAsBackup = false, legacyBackupSnap = null, preserveExistingBackup = false) {
    if (isDestroyed) throw new Error('实例已销毁，已中止提交元数据');
    const myWriteEpoch = ++dbWriteEpoch;
    if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
    const liveNew = collectLiveShardKeys(metaObj);
    let existingBakMeta = null;
    let skipShardGC = false;
    if (preserveExistingBackup) {
      try {
        existingBakMeta = await readShardedMetaFromDB(DB_BACKUP_META_KEY, true);
      } catch {
        existingBakMeta = null;
        skipShardGC = true;
      }
    }
    const liveBak = preserveExistingBackup
      ? ((existingBakMeta && existingBakMeta.sharded) ? collectLiveShardKeys(existingBakMeta) : { pKeys: new Set(), cKeys: new Set() })
      : ((keepPrevAsBackup && prevMeta && prevMeta.sharded) ? collectLiveShardKeys(prevMeta) : { pKeys: new Set(), cKeys: new Set() });
    const keepP = new Set([...liveNew.pKeys, ...liveBak.pKeys]);
    const keepC = new Set([...liveNew.cKeys, ...liveBak.cKeys]);
    const db = await openDB();
    if (isDestroyed || myWriteEpoch !== dbWriteEpoch) {
      try { db.close(); } catch {}
      throw new Error('数据库提交已过期或实例已销毁');
    }
    const metaPayload = JSON.stringify(metaObj);
    const bakMetaPayload = (keepPrevAsBackup && prevMeta && prevMeta.sharded) ? JSON.stringify(prevMeta) : null;
    const legacyBakPayload = (!bakMetaPayload && legacyBackupSnap && Array.isArray(legacyBackupSnap.records) && legacyBackupSnap.records.length > 0)
      ? JSON.stringify(legacyBackupSnap)
      : null;
    return new Promise((resolve, reject) => {
      const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readwrite');
      const pStore = tx.objectStore(DB_STORE);
      const cStore = tx.objectStore(DB_CHUNK_STORE);
      pStore.put(metaPayload, DB_META_KEY);
      if (!preserveExistingBackup) {
        if (bakMetaPayload) {
          pStore.put(bakMetaPayload, DB_BACKUP_META_KEY);
          try { pStore.delete(DB_BACKUP_KEY); } catch {}
        } else if (legacyBakPayload) {
          pStore.put(legacyBakPayload, DB_BACKUP_KEY);
          try { pStore.delete(DB_BACKUP_META_KEY); } catch {}
        } else {
          try { pStore.delete(DB_BACKUP_META_KEY); } catch {}
        }
      }
      try { pStore.delete(DB_HOT_KEY); } catch {}
      try { pStore.delete(DB_KEY); } catch {}
      if (!skipShardGC) {
        listStoreKeys(pStore, (allPKeys) => {
          for (const k of allPKeys) {
            const ks = String(k);
            if ((ks.startsWith('hot_shard_') || ks.startsWith('hot_outfit_shard_')) && !keepP.has(ks)) {
              try { pStore.delete(k); } catch {}
            }
          }
        });
        listStoreKeys(cStore, (allCKeys) => {
          for (const k of allCKeys) {
            const ks = String(k);
            if ((ks.startsWith('chunk_') || ks.startsWith('outfit_chunk_')) && !keepC.has(ks)) {
              try { cStore.delete(k); } catch {}
            }
          }
        });
      }
      tx.oncomplete = () => {
        db.close();
        contentCache.clear(); outfitContentCache.clear();
        isHotSplitMode = true;
        isOutfitHotSplitMode = true;
        isShardedStoreMode = true;
        shardedMetaRef = metaObj;
        if (bakMetaPayload || legacyBakPayload) hasBackup = true;
        resolve();
      };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('提交分片元数据失败')); };
    });
  }

  async function rollbackShardedMetaInDB() {
    const bakMeta = await readShardedMetaFromDB(DB_BACKUP_META_KEY);
    if (!bakMeta) return null;
    const audit = await auditLocalShardedKeysInDB(bakMeta);
    if (!audit.allIntact) {
      throw new Error('旧备份分片不完整，已中止回滚以保护当前词库');
    }
    const curMeta = await readShardedMetaFromDB(DB_META_KEY);
    await commitShardedMetaToDB(bakMeta, curMeta, false);
    hasBackup = false;
    return await loadPackFromDB();
  }

  async function savePackToDB(pack) {
    if (isDestroyed) throw new Error('实例已销毁，已中止写入');
    const myWriteEpoch = ++dbWriteEpoch;
    if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
    const db = await openDB();
    if (isDestroyed || myWriteEpoch !== dbWriteEpoch) {
      try { db.close(); } catch {}
      throw new Error('数据库写入已过期或实例已销毁，已中止覆盖');
    }
    const obj = typeof pack === 'string' ? JSON.parse(pack) : pack;
    const rawRecs = Array.isArray(obj && obj.records) ? obj.records : [];
    const vols = Array.isArray(obj && obj.volumes) ? obj.volumes : [];
    const hasChunksStore = db.objectStoreNames.contains(DB_CHUNK_STORE);
    const hasContentInRecs = rawRecs.some((r) => typeof r[3] === 'string' && r[3].length > 0);

    if (!hasChunksStore || !hasContentInRecs) {
      const payload = JSON.stringify(obj);
      return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        const pStore = tx.objectStore(DB_STORE);
        pStore.put(payload, obj && obj.hotSplit ? DB_HOT_KEY : DB_KEY);
        try { pStore.delete(DB_META_KEY); } catch {}
        try { pStore.delete(DB_BACKUP_META_KEY); } catch {}
        listStoreKeys(pStore, (allPKeys) => {
          for (const k of allPKeys) {
            const ks = String(k);
            if (ks.startsWith('hot_shard_') || ks.startsWith('hot_outfit_shard_')) { try { pStore.delete(k); } catch {} }
          }
        });
        tx.oncomplete = () => { db.close(); outfitContentCache.clear(); isOutfitHotSplitMode = Boolean(obj && obj.outfitHotSplit); isShardedStoreMode = false; shardedMetaRef = null; resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error || new Error('写入 IndexedDB 失败')); };
      });
    }

    // 冷热分离写入：10万条5行正文按500人/块沉底存 content_chunks；内存与 hot_pack 只留轻量索引
    const n = rawRecs.length;
    const hotRecords = new Array(n);
    const chunks = [];
    for (let base = 0; base < n; base += CHUNK_SIZE) {
      const end = Math.min(n, base + CHUNK_SIZE);
      const slice = new Array(end - base);
      for (let i = base; i < end; i++) {
        const r = rawRecs[i];
        const content = String(r[3] || '');
        slice[i - base] = content;
        const ctag = (typeof r[6] === 'string' && r[6]) ? r[6] : extractCtag(content);
        const wtag = (typeof r[7] === 'string' && r[7]) ? r[7] : extractWorkTag(content, vols[r[5] || 0] || '');
        const traits = (typeof r[9] === 'number' && r[9] > 0) ? r[9] : extractCharTraits(content);
        hotRecords[i] = [r[0], r[1], r[2], '', r[4] || 0, r[5] || 0, ctag, wtag, r[8] || '', traits];
      }
      chunks.push([`chunk_${Math.floor(base / CHUNK_SIZE)}`, JSON.stringify(slice)]);
    }
    // v2.8.1 服装区同步冷热分离：15,464+ 套服装正文按 500 套/块沉底存 outfit_chunk_*，热库仅留索引与 o[8]/o[9]/o[10]
    const rawOutfits = Array.isArray(obj && obj.outfits) ? obj.outfits : [];
    const hasOutfitContent = rawOutfits.some((o) => Array.isArray(o) && typeof o[3] === 'string' && o[3].length > 0);
    let hotOutfits = rawOutfits;
    let outfitSplit = Boolean(obj && obj.outfitHotSplit);
    if (hasOutfitContent && rawOutfits.length > 0) {
      const m = rawOutfits.length;
      hotOutfits = new Array(m);
      for (let base = 0; base < m; base += CHUNK_SIZE) {
        const end = Math.min(m, base + CHUNK_SIZE);
        const oSlice = new Array(end - base);
        for (let i = base; i < end; i++) {
          const o = rawOutfits[i];
          const oc = String((o && o[3]) || '');
          oSlice[i - base] = oc;
          const om = oc.match(/服装的tag是([^，,\n。]+)/);
          const od = oc.match(/服装细节tag是([^。\n]+)/);
          const otag = (o && typeof o[8] === 'string' && o[8]) ? o[8] : (om && om[1] ? om[1].trim().toLowerCase() : '');
          const odet = (o && typeof o[9] === 'string' && o[9]) ? o[9] : (od && od[1] ? od[1].trim().toLowerCase() : '');
          hotOutfits[i] = Array.isArray(o && o[10]) ? [o[0], o[1], o[2], '', o[4] || 0, o[5] || '', o[6] || '', o[7] || '', otag, odet, o[10]] : [o[0], o[1], o[2], '', o[4] || 0, o[5] || '', o[6] || '', o[7] || '', otag, odet];
        }
        chunks.push([`outfit_chunk_${Math.floor(base / CHUNK_SIZE)}`, JSON.stringify(oSlice)]);
      }
      outfitSplit = true;
    }
    const hotPack = { ...obj, records: hotRecords, outfits: hotOutfits, hotSplit: true, outfitHotSplit: outfitSplit };
    const hotPayload = JSON.stringify(hotPack);

    return new Promise((resolve, reject) => {
      const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readwrite');
      const pStore = tx.objectStore(DB_STORE);
      const cStore = tx.objectStore(DB_CHUNK_STORE);
      cStore.clear();
      for (let c = 0; c < chunks.length; c++) {
        cStore.put(chunks[c][1], chunks[c][0]);
      }
      pStore.put(hotPayload, DB_HOT_KEY);
      try { pStore.delete(DB_KEY); } catch {}
      try { pStore.delete(DB_META_KEY); } catch {}
      try { pStore.delete(DB_BACKUP_META_KEY); } catch {}
      listStoreKeys(pStore, (allPKeys) => {
        for (const k of allPKeys) {
          const ks = String(k);
          if (ks.startsWith('hot_shard_') || ks.startsWith('hot_outfit_shard_')) { try { pStore.delete(k); } catch {} }
        }
      });
      tx.oncomplete = () => {
        db.close();
        contentCache.clear(); outfitContentCache.clear();
        isHotSplitMode = true;
        isOutfitHotSplitMode = outfitSplit;
        isShardedStoreMode = false;
        shardedMetaRef = null;
        if (Array.isArray(obj.records)) {
          obj.records = hotRecords;
          obj.hotSplit = true;
        }
        if (outfitSplit && Array.isArray(obj.outfits)) {
          obj.outfits = hotOutfits;
          obj.outfitHotSplit = true;
        }
        resolve();
      };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('写入冷热分片 IndexedDB 失败')); };
    });
  }

  async function migrateHotPackOutfitsInPlace(parsedHot, migEpoch) {
    if (isDestroyed || migEpoch !== dbWriteEpoch) return;
    const rawOutfits = Array.isArray(parsedHot.outfits) ? parsedHot.outfits : [];
    const m = rawOutfits.length;
    if (m === 0) return;
    const hotOutfits = new Array(m);
    const oChunks = [];
    for (let base = 0; base < m; base += CHUNK_SIZE) {
      const end = Math.min(m, base + CHUNK_SIZE);
      const oSlice = new Array(end - base);
      for (let i = base; i < end; i++) {
        const o = rawOutfits[i];
        const oc = String((o && o[3]) || '');
        oSlice[i - base] = oc;
        const om = oc.match(/服装的tag是([^，,\n。]+)/);
        const od = oc.match(/服装细节tag是([^。\n]+)/);
        const otag = (o && typeof o[8] === 'string' && o[8]) ? o[8] : (om && om[1] ? om[1].trim().toLowerCase() : '');
        const odet = (o && typeof o[9] === 'string' && o[9]) ? o[9] : (od && od[1] ? od[1].trim().toLowerCase() : '');
        hotOutfits[i] = Array.isArray(o && o[10]) ? [o[0], o[1], o[2], '', o[4] || 0, o[5] || '', o[6] || '', o[7] || '', otag, odet, o[10]] : [o[0], o[1], o[2], '', o[4] || 0, o[5] || '', o[6] || '', o[7] || '', otag, odet];
      }
      oChunks.push([`outfit_chunk_${Math.floor(base / CHUNK_SIZE)}`, JSON.stringify(oSlice)]);
    }
    const updatedHot = { ...parsedHot, outfits: hotOutfits, outfitHotSplit: true };
    const hotPayload = JSON.stringify(updatedHot);
    if (isDestroyed || migEpoch !== dbWriteEpoch) return;
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction([DB_STORE, DB_CHUNK_STORE], 'readwrite');
      const pStore = tx.objectStore(DB_STORE);
      const cStore = tx.objectStore(DB_CHUNK_STORE);
      for (let c = 0; c < oChunks.length; c++) cStore.put(oChunks[c][1], oChunks[c][0]);
      pStore.put(hotPayload, DB_HOT_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('后台迁移服装分片失败')); };
    });
    if (!isDestroyed && migEpoch === dbWriteEpoch && lastLoadedPackRef === parsedHot) {
      parsedHot.outfits = hotOutfits;
      parsedHot.outfitHotSplit = true;
      isOutfitHotSplitMode = true;
      outfitContentCache.clear();
      buildOutfitIndex(hotOutfits);
    }
  }

  async function loadPackFromDB() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const store = tx.objectStore(DB_STORE);
      const __ioT0 = performance.now();
      const metaReq = store.get(DB_META_KEY);
      const readLegacyHotOrMain = () => {
      const hotReq = store.get(DB_HOT_KEY);
      hotReq.onsuccess = () => {
        if (hotReq.result) {
          const __ioT1 = performance.now();
          perfStats.idbReadMs = Number((__ioT1 - __ioT0).toFixed(1));
          db.close();
          isHotSplitMode = true;
          const rawHot = hotReq.result;
          try {
            const __pT0 = performance.now();
            const parsedHot = typeof rawHot === 'string' ? JSON.parse(rawHot) : rawHot;
            perfStats.idbParseMs = Number((performance.now() - __pT0).toFixed(1));
            isOutfitHotSplitMode = Boolean(parsedHot && parsedHot.outfitHotSplit);
            // v2.7.3 自动后台迁移旧版 hot_pack 中尚未冷热分离的服装正文（不动角色分片）
            if (
              parsedHot && !parsedHot.outfitHotSplit &&
              Array.isArray(parsedHot.outfits) && parsedHot.outfits.length > 0 &&
              parsedHot.outfits.some((o) => Array.isArray(o) && typeof o[3] === 'string' && o[3].length > 0)
            ) {
              const migEpoch = dbWriteEpoch;
              if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
              legacyMigrateTimer = setTimeout(() => {
                legacyMigrateTimer = null;
                if (isDestroyed || migEpoch !== dbWriteEpoch || lastLoadedPackRef !== parsedHot) return;
                migrateHotPackOutfitsInPlace(parsedHot, migEpoch).catch(() => {});
              }, 3500);
            }
            return resolve(parsedHot);
          } catch (e) {
            return reject(e);
          }
        }
        const legacyReq = store.get(DB_KEY);
        legacyReq.onsuccess = () => {
          db.close();
          const raw = legacyReq.result;
          if (!raw) return resolve(null);
          let parsed = raw;
          if (typeof raw === 'string') {
            try { parsed = JSON.parse(raw); } catch (e) { return reject(e); }
          }
          isHotSplitMode = false; isOutfitHotSplitMode = false;
          try {
            const migEpoch = dbWriteEpoch;
            if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
            legacyMigrateTimer = setTimeout(() => {
              legacyMigrateTimer = null;
              if (isDestroyed || migEpoch !== dbWriteEpoch) return; // 实例已销毁或已有新库写入，严禁旧库回写覆盖
              savePackToDB(parsed).then(() => {
                if (isDestroyed || lastLoadedPackRef !== parsed) return;
                if (parsed && Array.isArray(parsed.records) && parsed.records.length === baseRecordCount) {
                  for (let i = 0; i < baseRecordCount; i++) {
                    const cid = recordIds[i];
                    const ov = cid && cfg.diyOverrides && cfg.diyOverrides[cid];
                    if (ov && typeof ov.content === 'string' && ov.content.trim()) {
                      cachePutContent(i, ov.content);
                      continue;
                    }
                    if (records[i] && typeof records[i][3] === 'string' && records[i][3].length > 0) {
                      const ctag = records[i][6] || extractCtag(records[i][3]);
                      const wtag = records[i][7] || recordWorkTag[i] || '';
                      records[i] = [records[i][0], records[i][1], records[i][2], '', records[i][4] || 0, records[i][5] || 0, ctag, wtag, records[i][8] || ''];
                    }
                  }
                  isHotSplitMode = true;
                }
              }).catch(() => {});
            }, 1200);
          } catch {}
          resolve(parsed);
        };
        legacyReq.onerror = () => { db.close(); reject(legacyReq.error || new Error('读取 IndexedDB 失败')); };
      };
      hotReq.onerror = () => { db.close(); reject(hotReq.error || new Error('读取热索引失败')); };
      };
      metaReq.onerror = () => readLegacyHotOrMain();
      metaReq.onsuccess = () => {
        const rawMeta = metaReq.result;
        if (!rawMeta) return readLegacyHotOrMain();
        let meta = null;
        try { meta = typeof rawMeta === 'string' ? JSON.parse(rawMeta) : rawMeta; } catch { meta = null; }
        if (!meta || !meta.sharded || !Array.isArray(meta.charShards)) return readLegacyHotOrMain();
        const cShards = meta.charShards;
        const oShards = Array.isArray(meta.outfitShards) ? meta.outfitShards : [];
        const totalReqs = cShards.length + oShards.length;
        if (totalReqs === 0) {
          db.close();
          isHotSplitMode = true; isOutfitHotSplitMode = true; isShardedStoreMode = true; shardedMetaRef = meta;
          return resolve({ ...meta, records: [], outfits: [] });
        }
        const cResults = new Array(cShards.length);
        const oResults = new Array(oShards.length);
        let left = totalReqs;
        let parseMsAcc = 0;
        let failed = false;
        const finishCheck = () => {
          if (failed || --left > 0) return;
          const __ioT1 = performance.now();
          perfStats.idbReadMs = Number(Math.max(0, __ioT1 - __ioT0 - parseMsAcc).toFixed(1));
          perfStats.idbParseMs = Number(parseMsAcc.toFixed(1));
          db.close();
          const allRecs = [];
          for (let i = 0; i < cResults.length; i++) {
            const arr = cResults[i];
            if (!Array.isArray(arr)) return reject(new Error(`角色热分片 ${cShards[i].id} 缺失或损坏`));
            for (let k = 0; k < arr.length; k++) allRecs.push(arr[k]);
          }
          const allOutfits = [];
          for (let i = 0; i < oResults.length; i++) {
            const arr = oResults[i];
            if (!Array.isArray(arr)) return reject(new Error(`服装热分片 ${oShards[i].id} 缺失或损坏`));
            for (let k = 0; k < arr.length; k++) allOutfits.push(arr[k]);
          }
          isHotSplitMode = true;
          isOutfitHotSplitMode = true;
          isShardedStoreMode = true;
          shardedMetaRef = meta;
          loadPostsStatsFromDB().catch(() => {});
          resolve({ ...meta, records: allRecs, outfits: allOutfits });
        };
        for (let i = 0; i < cShards.length; i++) {
          const cGen = cShards[i].gen || shardGenFromSha(cShards[i].sha256);
          const req = store.get(cGen ? `hot_shard_${cShards[i].id}_${cGen}` : `hot_shard_${cShards[i].id}`);
          req.onsuccess = () => {
            if (failed) return;
            const __p0 = performance.now();
            try { cResults[i] = typeof req.result === 'string' ? JSON.parse(req.result) : req.result; } catch { cResults[i] = null; }
            parseMsAcc += (performance.now() - __p0);
            finishCheck();
          };
          req.onerror = () => { if (!failed) { failed = true; db.close(); reject(req.error || new Error('读取角色热分片失败')); } };
        }
        for (let i = 0; i < oShards.length; i++) {
          const oGen = oShards[i].gen || shardGenFromSha(oShards[i].sha256);
          const req = store.get(oGen ? `hot_outfit_shard_${oShards[i].id}_${oGen}` : `hot_outfit_shard_${oShards[i].id}`);
          req.onsuccess = () => {
            if (failed) return;
            const __p0 = performance.now();
            try { oResults[i] = typeof req.result === 'string' ? JSON.parse(req.result) : req.result; } catch { oResults[i] = null; }
            parseMsAcc += (performance.now() - __p0);
            finishCheck();
          };
          req.onerror = () => { if (!failed) { failed = true; db.close(); reject(req.error || new Error('读取服装热分片失败')); } };
        }
      };
    });
  }

  async function saveBackupToDB(pack) {
    if (!pack || !Array.isArray(pack.records) || pack.records.length === 0) return;
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(typeof pack === 'string' ? pack : JSON.stringify(pack), DB_BACKUP_KEY);
      tx.oncomplete = () => { db.close(); hasBackup = true; resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('写入快照失败')); };
    });
  }

  async function clearLegacyBackupInDB() {
    try {
      const db = await openDB();
      await new Promise((resolve) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        try { tx.objectStore(DB_STORE).delete(DB_BACKUP_KEY); } catch {}
        tx.oncomplete = () => { db.close(); hasBackup = false; resolve(); };
        tx.onerror = () => { db.close(); resolve(); };
      });
    } catch { hasBackup = false; }
  }

  async function loadBackupFromDB() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(DB_BACKUP_KEY);
      req.onsuccess = () => { db.close(); const r = req.result; if (!r) return resolve(null); if (typeof r === 'string') { try { return resolve(JSON.parse(r)); } catch { return resolve(null); } } resolve(r); };
      req.onerror = () => { db.close(); reject(req.error || new Error('读取快照失败')); };
    });
  }

  async function hasBackupInDB() {
    try {
      const db = await openDB();
      return await new Promise((resolve) => {
        try {
          const tx = db.transaction(DB_STORE, 'readonly');
          const store = tx.objectStore(DB_STORE);
          const req1 = typeof store.count === 'function' ? store.count(DB_BACKUP_META_KEY) : store.get(DB_BACKUP_META_KEY);
          req1.onsuccess = () => {
            if (req1.result) { db.close(); return resolve(true); }
            const req2 = typeof store.count === 'function' ? store.count(DB_BACKUP_KEY) : store.get(DB_BACKUP_KEY);
            req2.onsuccess = () => { db.close(); resolve(Boolean(req2.result)); };
            req2.onerror = () => { db.close(); resolve(false); };
          };
          req1.onerror = () => { db.close(); resolve(false); };
        } catch {
          try { db.close(); } catch {}
          resolve(false);
        }
      });
    } catch {
      return false;
    }
  }

  async function clearPackFromDB() {
    dbWriteEpoch++;
    if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const hasChunks = db.objectStoreNames.contains(DB_CHUNK_STORE);
      const tx = db.transaction(hasChunks ? [DB_STORE, DB_CHUNK_STORE] : DB_STORE, 'readwrite');
      const store = tx.objectStore(DB_STORE);
      store.delete(DB_KEY);
      store.delete(DB_HOT_KEY);
      store.delete(DB_META_KEY);
      store.delete(DB_BACKUP_META_KEY);
      store.delete(DB_BACKUP_KEY);
      listStoreKeys(store, (allPKeys) => {
        for (const k of allPKeys) {
          const ks = String(k);
          if (ks.startsWith('hot_shard_') || ks.startsWith('hot_outfit_shard_')) { try { store.delete(k); } catch {} }
        }
      });
      if (hasChunks) tx.objectStore(DB_CHUNK_STORE).clear();
      tx.oncomplete = () => { db.close(); contentCache.clear(); outfitContentCache.clear(); isHotSplitMode = false; isOutfitHotSplitMode = false; isShardedStoreMode = false; shardedMetaRef = null; hasBackup = false; resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('清空 IndexedDB 失败')); };
    });
  }



  function pruneStaleUserCfgIds() {
    let pruned = 0;
    const validWtags = new Set((workCatalog || []).map((w) => w.wtag));
    if (Array.isArray(cfg.pinnedIds) && cfg.pinnedIds.length > 0) {
      const next = cfg.pinnedIds.filter((id) => idToIdx.has(id));
      pruned += cfg.pinnedIds.length - next.length;
      cfg.pinnedIds = next;
    }
    if (Array.isArray(cfg.blockedIds) && cfg.blockedIds.length > 0) {
      const next = cfg.blockedIds.filter((id) => idToIdx.has(id));
      pruned += cfg.blockedIds.length - next.length;
      cfg.blockedIds = next;
    }
    if (Array.isArray(cfg.scopeWorks) && cfg.scopeWorks.length > 0) {
      const next = cfg.scopeWorks.filter((wt) => validWtags.has(wt));
      pruned += cfg.scopeWorks.length - next.length;
      cfg.scopeWorks = next;
    }
    if (Array.isArray(cfg.pinnedOutfitIds) && cfg.pinnedOutfitIds.length > 0 && outfits.length > 0) {
      const nextO = cfg.pinnedOutfitIds.filter((id) => outfitIdToIdx.has(id));
      pruned += cfg.pinnedOutfitIds.length - nextO.length;
      cfg.pinnedOutfitIds = nextO;
    }
    if (pruned > 0) saveCfg();
    return pruned;
  }

  // -------------------- 索引 + 6,807+ 部作品精准分类构建 --------------------
  const RE_WORK = /作品名是([^。\n，]+)/;
  const RE_CTAG = /角色的tag是([^，,\n。]+)/;

  function extractWorkTag(content, fallbackVolName) {
    if (typeof content === 'string') {
      const p = content.indexOf('作品名是');
      if (p !== -1) {
        let end = p + 4;
        const n = content.length;
        while (end < n) {
          const ch = content.charCodeAt(end);
          if (ch === 12290 || ch === 10 || ch === 65292) break;
          end++;
        }
        const val = content.slice(p + 4, end).trim();
        if (val) return val;
      }
    }
    return fallbackVolName || '未分类作品';
  }

  const RE_OTAG = /服装的tag是([^，,\n。]+)/;
  function computeOutfitId(rec) {
    const content = String((rec && rec[3]) || '');
    const m = content ? content.match(RE_OTAG) : null;
    const otag = (rec && typeof rec[8] === 'string' && rec[8]) ? rec[8].trim().toLowerCase() : (m && m[1] ? m[1].trim().toLowerCase() : '');
    const name = String((rec && rec[0]) || '').trim().toLowerCase().replace(/\s+/g, '');
    if (otag) return `${otag}::${name}`;
    const wtag = String((rec && rec[5]) || '').trim().toLowerCase();
    return `${wtag}::${name}`;
  }

  function matchOutfitDirect(o, q) {
    if (!q) return true;
    if (!o) return false;
    if (o[0] && String(o[0]).toLowerCase().includes(q)) return true;
    if (o[7] && String(o[7]).toLowerCase().includes(q)) return true;
    if (o[6] && String(o[6]).toLowerCase().includes(q)) return true;
    if (o[5] && String(o[5]).toLowerCase().includes(q)) return true;
    if (o[8] && String(o[8]).toLowerCase().includes(q)) return true;
    if (o[9] && String(o[9]).toLowerCase().includes(q)) return true;
    if (Array.isArray(o[1])) {
      for (let j = 0; j < o[1].length; j++) {
        if (o[1][j] && String(o[1][j]).toLowerCase().includes(q)) return true;
      }
    }
    if (Array.isArray(o[2])) {
      for (let j = 0; j < o[2].length; j++) {
        if (o[2][j] && String(o[2][j]).toLowerCase().includes(q)) return true;
      }
    }
    if (Array.isArray(o[10])) {
      for (let j = 0; j < o[10].length; j++) {
        const sid = o[10][j];
        const cn = outfitSubToName.get(sid);
        if (cn && cn.toLowerCase().includes(q)) return true;
        const mn = outfitSubToCatName.get(sid);
        if (mn && mn.toLowerCase().includes(q)) return true;
      }
    }
    if (o[3] && String(o[3]).toLowerCase().includes(q)) return true;
    return false;
  }

  function buildOutfitIndex(rawOutfits) {
    outfits = Array.isArray(rawOutfits) ? rawOutfits.filter((o) => Array.isArray(o) && o.length > 0) : [];
    outfitIds = new Array(outfits.length);
    outfitIdToIdx = new Map();
    // v3.5.9 50万+ 内存瘦身：不再启动预建全量 outfitHaystack（立省 45-100MB 堆内存），改为零分配直筛 matchOutfitDirect
    outfitHaystack = [];
    for (let i = 0; i < outfits.length; i++) {
      const o = outfits[i];
      if (!Array.isArray(o)) { outfitIds[i] = ''; continue; }
      const oid = computeOutfitId(o);
      outfitIds[i] = oid;
      outfitIdToIdx.set(oid, i);
    }
  }

  function scanTextForOutfits(text) {
    if (!text || outfits.length === 0) return [];
    const textLower = text.toLowerCase();
    const hits = [];
    for (let i = 0; i < outfits.length; i++) {
      const o = outfits[i];
      const keys = Array.isArray(o[1]) ? o[1] : [];
      const sec = Array.isArray(o[2]) ? o[2] : [];
      const flags = o[4] || 0;
      const cs = Boolean(flags & 1);
      const ww = Boolean(flags & 2);
      const matchedKeys = [];
      for (const k of keys) {
        if (k && matchSingleKey(k, text, textLower, cs, ww)) {
          matchedKeys.push(k);
        }
      }
      if (matchedKeys.length === 0) continue;
      if (sec.length > 0) {
        let secOk = false;
        for (const s of sec) {
          if (s && matchSingleKey(s, text, textLower, false, false)) {
            secOk = true;
            break;
          }
        }
        if (!secOk) continue;
      }
      hits.push({
        idx: i,
        oid: outfitIds[i],
        name: o[0],
        matchedKeys,
        wtag: o[5] || '',
        cat: o[6] || '专属服饰',
        workCn: o[7] || o[5] || '',
        pinned: false,
      });
    }
    return hits;
  }


  function extractCtag(content) {
    if (typeof content !== 'string') return '';
    const p = content.indexOf('角色的tag是');
    if (p === -1) return '';
    let end = p + 7;
    const n = content.length;
    while (end < n) {
      const ch = content.charCodeAt(end);
      if (ch === 65292 || ch === 44 || ch === 10 || ch === 12290) break;
      end++;
    }
    return content.slice(p + 7, end).trim().toLowerCase();
  }

  function normName(s) {
    if (!s) return '';
    const str = String(s);
    const len = str.length;
    let out = '';
    for (let i = 0; i < len; i++) {
      const c = str.charCodeAt(i);
      if (c <= 32 || c === 95 || c === 45 || c === 183 || c === 8226 || c === 12539 || c === 12288) continue;
      if (c === 65288) out += '(';
      else if (c === 65289) out += ')';
      else if (c >= 65 && c <= 90) out += String.fromCharCode(c + 32);
      else out += str[i];
    }
    return out;
  }

  function countCjkChars(str) {
    let c = 0;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code >= 0x4e00 && code <= 0x9fff) c++;
    }
    return c;
  }

  function ensureSearchHaystack() {
    if (searchHaystackBuilt) return;
    const __hsT0 = performance.now();
    const n = records.length;
    searchHaystack = new Array(n);
    for (let i = 0; i < n; i++) {
      const rec = records[i];
      const keys = rec[1];
      searchHaystack[i] = `${rec[0] || ''}\x01${Array.isArray(keys) ? keys.join('\x01') : ''}`.toLowerCase();
    }
    searchHaystackBuilt = true;
    perfStats.haystackMs = Number((performance.now() - __hsT0).toFixed(1));
  }

  // 全局稳定主键：ctag::normName（皮肤与本体永不误撞，同名同tag跨卷自动识别为同一人）
  function computeCanonicalId(rec) {
    if (rec && typeof rec[8] === 'string' && rec[8]) return rec[8];
    const name = normName(rec[0]);
    const ctag = (typeof rec[6] === 'string' && rec[6]) ? rec[6] : extractCtag(rec[3]);
    if (ctag) return `${ctag}::${name}`;
    const wtag = ((typeof rec[7] === 'string' && rec[7]) ? rec[7] : extractWorkTag(rec[3], '')).toLowerCase();
    const k0 = Array.isArray(rec[1]) && rec[1][0] ? String(rec[1][0]).trim().toLowerCase() : '';
    return `${wtag}::${name}::${k0}`;
  }

  function recordRichness(rec) {
    return ((rec[1] && rec[1].length) || 0) * 10 + ((rec[2] && rec[2].length) || 0) * 5 + ((rec[3] && rec[3].length) || 0);
  }

  function healthAuditRecords(recList) {
    const seen = new Set();
    let dupCount = 0;
    let missingWork = 0;
    let emptyKeys = 0;
    let oneCharNaked = 0;
    for (let i = 0; i < recList.length; i++) {
      const r = recList[i];
      const cid = computeCanonicalId(r);
      if (seen.has(cid)) dupCount++;
      else seen.add(cid);
      if (!(typeof r[7] === 'string' && r[7].trim()) && !RE_WORK.test(r[3] || '')) missingWork++;
      const ks = Array.isArray(r[1]) ? r[1] : [];
      const sec = Array.isArray(r[2]) ? r[2] : [];
      if (ks.length === 0) emptyKeys++;
      if (sec.length === 0 && ks.some((k) => String(k).trim().length === 1)) oneCharNaked++;
    }
    return { total: recList.length, unique: seen.size, dupCount, missingWork, emptyKeys, oneCharNaked };
  }

  const FAT_SKIN_PREFIXES = new Set([
    '泳装','私服','便服','礼服','夏日','圣诞','花嫁','女仆','兔女','旗袍','浴衣','和服',
    '校服','制服','睡衣','运动','舞台','演出','战斗','万圣','新年','春节','正月','情人',
    '日常','偶像','乐队','女巫','修女','护士','警服','军服','西装','联动','初始','一破',
    '二破','三破','满破','夏装','冬装','秋装','春装','温泉','泳池','赛车','婚纱','新娘'
  ]);
  function pickSmartBigram(kl) {
    let bg = kl.slice(0, 2);
    if (kl.length >= 4 && FAT_SKIN_PREFIXES.has(bg)) {
      let off = 2;
      while (off + 2 <= kl.length && (kl[off] === ' ' || kl[off] === '_' || kl[off] === '（' || kl[off] === '(' || kl[off] === '·')) off++;
      if (off + 2 <= kl.length) bg = kl.slice(off, off + 2);
    }
    return bg;
  }
  let mainBigramReleased = false;
  function ensureMainBigramIndex() {
    if (!mainBigramReleased && bigramMap.size > 0) return;
    bigramMap = new Map();
    shortList = [];
    mainBigramReleased = false;
    outfitContentCache.clear();
    mainBigramReleased = false;
    for (let i = 0; i < records.length; i++) {
      const keys = records[i] && records[i][1];
      if (!Array.isArray(keys)) continue;
      let addedShort = false;
      let bg0 = '', bg1 = '', bg2 = '', bg3 = '';
      let bgExtra = null;
      let bgCount = 0;
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j];
        if (typeof k !== 'string' || !k) continue;
        const kl = k.toLowerCase();
        if (kl.length === 1) {
          if (!addedShort) { shortList.push(i); addedShort = true; }
        } else {
          const bg = pickSmartBigram(kl);
          let dup = (bgCount > 0 && bg === bg0) || (bgCount > 1 && bg === bg1) || (bgCount > 2 && bg === bg2) || (bgCount > 3 && bg === bg3) || (bgExtra && bgExtra.has(bg));
          if (!dup) {
            if (bgCount === 0) bg0 = bg;
            else if (bgCount === 1) bg1 = bg;
            else if (bgCount === 2) bg2 = bg;
            else if (bgCount === 3) bg3 = bg;
            else { if (!bgExtra) bgExtra = new Set(); bgExtra.add(bg); }
            bgCount++;
            let bucket = bigramMap.get(bg);
            if (!bucket) { bucket = []; bigramMap.set(bg, bucket); }
            bucket.push(i);
          }
        }
      }
    }
    mainBigramReleased = false;
  }

  let basePackWorkMeta = {};
  function buildIndex(pack, skipDiy = false) {
    const __biT0 = performance.now();
    // 递增索引版本号并先作废旧 Worker，杜绝索引切换期间挂起请求返回旧索引命中
    indexVersion++;
    terminateScanWorker();
    lastLoadedPackRef = pack;
    packMeta = {
      version: pack.version || 'unknown',
      count: Array.isArray(pack.records) ? pack.records.length : 0,
      volumes: Array.isArray(pack.volumes) ? pack.volumes : [],
      scopeAliases: normalizeScopeAliasesMap(pack.scopeAliases),
      scopeAliasesMeta: normalizeScopeAliasesMeta(pack.scopeAliasesMeta),
    };
    scopeExtraCacheKey = '';
    scopeExtraCacheMap = new Map();
    basePackWorkMeta = (pack.workMeta && typeof pack.workMeta === 'object') ? { ...pack.workMeta } : {};
    packWorkMeta = { ...basePackWorkMeta };
    basePackWorkTaxonomy = (pack.workTaxonomy && typeof pack.workTaxonomy === 'object') ? { ...pack.workTaxonomy } : {};
    basePackVariantNotes = (pack.variantNotes && typeof pack.variantNotes === 'object') ? { ...pack.variantNotes } : {};
    packWorkTaxonomy = { ...basePackWorkTaxonomy };
    taxonomyCompileCache.clear();
    expandedPersonaKeys.clear();
    const baseRecs = Array.isArray(pack.records) ? pack.records : [];
    baseRecordCount = baseRecs.length;
    const hasDiyOvr = !skipDiy && cfg.diyOverrides && Object.keys(cfg.diyOverrides).length > 0;
    const hasDiyCust = !skipDiy && Array.isArray(cfg.diyCustomChars) && cfg.diyCustomChars.length > 0;
    if (hasDiyOvr || hasDiyCust) {
      records = baseRecs.slice();
      if (hasDiyOvr) {
        for (let i = 0; i < records.length; i++) {
          const r = records[i];
          const origCid = computeCanonicalId(r);
          const ov = cfg.diyOverrides[origCid];
          if (ov) {
            const ctag = (typeof r[6] === 'string' && r[6]) ? r[6] : extractCtag(r[3]);
            const wtag = (typeof r[7] === 'string' && r[7]) ? r[7] : extractWorkTag(r[3], packMeta.volumes[r[5] || 0] || '');
            const ovHasContent = typeof ov.content === 'string' && ov.content.trim().length > 0;
            const ovTraits = ovHasContent ? extractCharTraits(ov.content) : (typeof r[9] === 'number' ? r[9] : 0);
            records[i] = [
              ov.name || r[0],
              Array.isArray(ov.keys) && ov.keys.length > 0 ? ov.keys : r[1],
              Array.isArray(ov.sec) ? ov.sec : r[2],
              ovHasContent ? ov.content : r[3],
              r[4] || 0,
              r[5] || 0,
              ctag,
              wtag,
              origCid, // 锁定原稳定主键：DIY 改名后固定/屏蔽/恢复原版全部永不失效
              ovTraits,
            ];
            if (typeof ov.content === 'string' && ov.content.trim()) cachePutContent(i, ov.content);
          }
        }
      }
      if (hasDiyCust) {
        if (!packWorkMeta['diy_custom']) packWorkMeta['diy_custom'] = ['other', '我的 DIY 自建', 2026, '我的 DIY 自建'];
        for (let c = 0; c < cfg.diyCustomChars.length; c++) {
          const dc = cfg.diyCustomChars[c];
          const wt = (dc.wtag || 'diy_custom').trim() || 'diy_custom';
          if (wt !== 'diy_custom' && dc.workCn && !packWorkMeta[wt]) {
            packWorkMeta[wt] = ['other', '我的 DIY 自建', 2026, dc.workCn];
          }
          const idxNew = records.length;
          const origDiyCid = dc.cid || `diy_${c}::${normName(dc.name)}`;
          const ctagDiy = String(origDiyCid).split('::')[0];
          records.push([
            dc.name,
            Array.isArray(dc.keys) && dc.keys.length > 0 ? dc.keys : [dc.name],
            Array.isArray(dc.sec) ? dc.sec : [],
            String(dc.content || ''),
            0,
            0,
            ctagDiy,
            wt,
            origDiyCid, // 锁定自建角色主键，改名后仍精准对应同一条 DIY 记录
          ]);
          if (dc.content) cachePutContent(idxNew, String(dc.content));
        }
      }
    } else {
      records = baseRecs;
    }
    const skipMainBigram = (records.length >= 2000) && Boolean(
      (topWin.Worker || (typeof Worker === 'function' ? Worker : null)) &&
      (topWin.Blob || (typeof Blob === 'function' ? Blob : null)) &&
      (topWin.URL || (typeof URL !== 'undefined' ? URL : null)) &&
      typeof (topWin.URL || URL).createObjectURL === 'function'
    );
    bigramMap = new Map();
    shortList = [];
    mainBigramReleased = skipMainBigram;
    recordWorkTag = new Array(records.length);
    recordIds = new Array(records.length);
    recordTraits = new Int32Array(records.length);
    let __traitsMissingCnt = 0;
    searchHaystack = [];
    searchHaystackBuilt = false;
    charFoldCacheKey = '';
    charFoldCacheGroups = null;
    scanStamp = new Uint32Array(records.length);
    scanEpoch = 0;
    idToIdx = new Map();
    workFilterCacheKey = '';
    workDisplayCacheKey = '';
    if (selectedWorkTag && !workByTag.has(selectedWorkTag)) {
      selectedWorkTag = '';
      selectedFacetIdx = 0;
      selectedFacetGroup = 'all';
      worksViewMode = 'dir';
      charPage = 1;
    }
    workDisplayCacheItems = [];
    workFilterCacheList = [];
    packOutfitTaxonomy = (pack && pack.outfitTaxonomy && Array.isArray(pack.outfitTaxonomy.cats)) ? pack.outfitTaxonomy : null;
    outfitSubToCatName = new Map();
    outfitSubToName = new Map();
    if (packOutfitTaxonomy) {
      for (const c of packOutfitTaxonomy.cats) {
        for (const pair of (c.subs || [])) {
          if (Array.isArray(pair) && pair[0]) {
            outfitSubToCatName.set(pair[0], c.name || '');
            outfitSubToName.set(pair[0], pair[1] || '');
          }
        }
      }
    }
    buildOutfitIndex(pack && Array.isArray(pack.outfits) ? pack.outfits : []);
    selectedOutfitOrigin = 'all';
    if (selectedOutfitCat !== 'all') {
      const hasCatInTax = Boolean(packOutfitTaxonomy && packOutfitTaxonomy.cats.some((c) => c && c.name === selectedOutfitCat));
      const hasCatInOutfits = hasCatInTax || outfits.some((o) => {
        if (!o) return false;
        if ((o[6] || '其他服装') === selectedOutfitCat) return true;
        if (Array.isArray(o[10])) {
          for (let k = 0; k < o[10].length; k++) {
            if (outfitSubToCatName.get(o[10][k]) === selectedOutfitCat) return true;
          }
        }
        return false;
      });
      if (!hasCatInOutfits) {
        selectedOutfitCat = 'all';
        selectedOutfitSub = 'all';
        outfitSubsExpanded = false;
        outfitPage = 1;
      }
    }
    if (selectedOutfitSub !== 'all') {
      const subCat = outfitSubToCatName.get(selectedOutfitSub);
      if (!packOutfitTaxonomy || !subCat || (selectedOutfitCat !== 'all' && subCat !== selectedOutfitCat)) {
        selectedOutfitSub = 'all';
        outfitSubsExpanded = false;
        outfitPage = 1;
      }
    }

    const workBuckets = new Map(); // wtag -> { wtag, indices: [], cnFreq: Map<string, number>, volNames: Set }

    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      const keys = rec[1];
      const sec = rec[2];
      const content = rec[3];
      const volName = packMeta.volumes[rec[5] || 0] || '';
      if (typeof rec[9] === 'number' && rec[9] > 0) {
        recordTraits[i] = rec[9];
      } else if (typeof content === 'string' && content.length > 0) {
        recordTraits[i] = extractCharTraits(content);
      } else {
        __traitsMissingCnt++;
      }

      // 0) 稳定主键与预计算小写检索串（消除搜索期 GC 抖动）
      const cid = computeCanonicalId(rec);
      recordIds[i] = cid;
      if (!idToIdx.has(cid)) idToIdx.set(cid, i);
      // searchHaystack 按需延迟构建，降低启动耗时与内存占用

      // 1) 作品归类
      const wtag = (typeof rec[7] === 'string' && rec[7]) ? rec[7] : extractWorkTag(content, volName);
      recordWorkTag[i] = wtag;
      let wb = workBuckets.get(wtag);
      if (!wb) {
        const wm = packWorkMeta[wtag];
        const hasStdCn = Array.isArray(wm) && typeof wm[3] === 'string' && wm[3].trim().length > 0;
        wb = { wtag, indices: [], cnFreq: new Map(), volNames: new Set(), needCnFreq: !hasStdCn };
        workBuckets.set(wtag, wb);
      }
      wb.indices.push(i);
      if (volName) wb.volNames.add(volName);
      if ((wb.needCnFreq || wb.cnFreq.size < 6) && Array.isArray(sec) && sec.length > 0) {
        // 次级关键词前 2 个通常是作品中文名与简称（过滤掉「指定作品」等占位词与外貌词）
        for (let s = 0; s < Math.min(2, sec.length); s++) {
          const sk = sec[s];
          if (
            typeof sk === 'string' &&
            sk.length >= 2 &&
            !/^(指定作品|原作|原著|未分类|未知作品|其他|通用|角色|动漫|游戏|特摄)$/.test(sk) &&
            !/[发瞳眼辫耳尾角翼裙服]/.test(sk)
          ) {
            wb.cnFreq.set(sk, (wb.cnFreq.get(sk) || 0) + 1);
          }
        }
      }

      // 2) 2-gram 主词索引（Worker 可用时启动期跳过主线程构建，省 50MB 瞬时堆与 500ms+ 主线程阻塞）
      if (skipMainBigram || !Array.isArray(keys)) continue;
      let addedShort = false;
      let bg0 = '', bg1 = '', bg2 = '', bg3 = '';
      let bgExtra = null;
      let bgCount = 0;
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j];
        if (typeof k !== 'string' || !k) continue;
        const kl = k.toLowerCase();
        if (kl.length === 1) {
          if (!addedShort) {
            shortList.push(i);
            addedShort = true;
          }
        } else {
          const bg = pickSmartBigram(kl);
          let dup = false;
          if (bgCount > 0 && bg === bg0) dup = true;
          else if (bgCount > 1 && bg === bg1) dup = true;
          else if (bgCount > 2 && bg === bg2) dup = true;
          else if (bgCount > 3 && bg === bg3) dup = true;
          else if (bgExtra && bgExtra.has(bg)) dup = true;
          if (!dup) {
            if (bgCount === 0) bg0 = bg;
            else if (bgCount === 1) bg1 = bg;
            else if (bgCount === 2) bg2 = bg;
            else if (bgCount === 3) bg3 = bg;
            else {
              if (!bgExtra) bgExtra = new Set();
              bgExtra.add(bg);
            }
            bgCount++;
            let arr = bigramMap.get(bg);
            if (!arr) {
              arr = [];
              bigramMap.set(bg, arr);
            }
            arr.push(i);
          }
        }
      }
    }

    const __biT1 = performance.now();
    // 构建「唯一全名直通表」：统计所有本体角色(无括号)的>=3汉字主词，仅全局唯一者免强求作品名sec
    uniqueBaseFullNames = new Set();
    const baseKeyFreq = new Map();
    for (let i = 0; i < records.length; i++) {
      const rName = String(records[i][0] || '');
      if (rName.indexOf('（') !== -1 || rName.indexOf('(') !== -1) continue;
      const rKeys = records[i][1];
      if (!Array.isArray(rKeys)) continue;
      for (let j = 0; j < rKeys.length; j++) {
        const rawK = rKeys[j];
        if (typeof rawK !== 'string' || rawK.length < 3) continue;
        if (countCjkChars(rawK) < 3) continue;
        const kl = rawK.trim().toLowerCase();
        if (!kl || GENERIC_FULLNAME_BLOCK.has(kl)) continue;
        baseKeyFreq.set(kl, (baseKeyFreq.get(kl) || 0) + 1);
      }
    }
    for (const [kl, cnt] of baseKeyFreq.entries()) {
      if (cnt === 1) uniqueBaseFullNames.add(kl);
    }

    const __biT2 = performance.now();
    // 生成按人数降序排列的作品目录
    workCatalog = [];
    workByTag = new Map();
    for (const wb of workBuckets.values()) {
      let bestCn = '';
      let bestCnt = 0;
      const aliases = [];
      for (const [k, cnt] of wb.cnFreq.entries()) {
        aliases.push(k);
        if (cnt > bestCnt || (cnt === bestCnt && k.length > bestCn.length)) {
          bestCn = k;
          bestCnt = cnt;
        }
      }
      const volList = Array.from(wb.volNames);
      const prettyWtag = wb.wtag
        .replace(/_\(series\)$/i, '')
        .replace(/_/g, ' ')
        .replace(/\b([a-z])/g, (_, ch) => ch.toUpperCase());
      const wmEntry = packWorkMeta[wb.wtag];
      let cat = 'acg';
      let sub = '经典 / 综合漫改';
      let year = 0;
      let stdCn = '';
      if (Array.isArray(wmEntry) && wmEntry.length >= 2) {
        cat = wmEntry[0] || 'acg';
        sub = wmEntry[1] || '经典 / 综合漫改';
        year = Number(wmEntry[2]) || 0;
        if (typeof wmEntry[3] === 'string' && wmEntry[3].trim()) {
          stdCn = wmEntry[3].trim();
        }
      } else {
        const vStr = volList.join(' ');
        if (/特摄怪兽/.test(vStr)) { cat = 'other'; sub = '特摄与怪兽'; }
        else if (/虚拟主播/.test(vStr)) { cat = 'other'; sub = '虚拟主播 / VTuber'; }
        else if (/欧美动画影视/.test(vStr)) { cat = 'other'; sub = '欧美动画与影视'; }
        else if (/视觉小说/.test(vStr)) { cat = 'game'; sub = '视觉小说 / Galgame'; }
        else if (/主机PC单机|宝可梦|数码宝贝/.test(vStr)) { cat = 'game'; sub = '主机 / PC 单机'; }
        else if (/二游偶像|碧蓝|明日方舟|御城|千年战争|怪物弹珠|智龙迷城|花骑士|赛马娘|米哈游|蔚蓝档案|Fate/.test(vStr)) { cat = 'game'; sub = '二游 / 手游抽卡'; }
        else if (/高达/.test(vStr)) { cat = 'acg'; sub = '机甲 / 科幻 / 赛博'; }
      }
      const cnLabel = stdCn || bestCn || prettyWtag;
      const metaRegion = (Array.isArray(wmEntry) && typeof wmEntry[4] === 'string') ? wmEntry[4] : '';
      const metaFranchise = (Array.isArray(wmEntry) && typeof wmEntry[5] === 'string') ? wmEntry[5] : '';
      const region = inferWorkRegion(wb.wtag, sub, metaRegion);
      const era = getWorkEra(year);
      const fi = getFranchiseInfo(wb.wtag, metaFranchise);
      const obj = {
        wtag: wb.wtag,
        cnLabel,
        origLabel: prettyWtag,
        cat,
        sub,
        year,
        region,
        era,
        franchiseId: fi ? fi.id : '',
        franchiseLabel: fi ? fi.label : '',
        count: wb.indices.length,
        indices: wb.indices,
        searchStr: `${cnLabel} ${prettyWtag} ${wb.wtag} ${sub} ${year || ''} ${aliases.slice(0, 6).join(' ')} ${volList.join(' ')}`.toLowerCase(),
      };
      workCatalog.push(obj);
      workByTag.set(wb.wtag, obj);
    }
    // 自动消歧：若多部不同 wtag 的作品共用同一个简称（如多个奥特曼共用「光之国」、多部迪士尼共用「迪士尼」），自动拼接可读作品原名，彻底杜绝同名迷惑卡片
    const labelFreq = new Map();
    for (const w of workCatalog) {
      labelFreq.set(w.cnLabel, (labelFreq.get(w.cnLabel) || 0) + 1);
    }
    for (const w of workCatalog) {
      if (labelFreq.get(w.cnLabel) > 1) {
        const readable = w.wtag.replace(/_/g, ' ').replace(/\b([a-z])/g, (_, ch) => ch.toUpperCase());
        w.cnLabel = readable.toLowerCase() === w.cnLabel.toLowerCase()
          ? `${w.cnLabel} (${w.wtag})`
          : `${w.cnLabel} · ${readable}`;
        w.searchStr = `${w.cnLabel} ${w.searchStr}`.toLowerCase();
      }
    }

    workCatalog.sort((a, b) => b.count - a.count || a.wtag.localeCompare(b.wtag));
    catCountsCache = { all: workCatalog.length, game: 0, acg: 0, other: 0 };
    for (let i = 0; i < workCatalog.length; i++) {
      const c = workCatalog[i].cat;
      catCountsCache[c] = (catCountsCache[c] || 0) + 1;
    }

    // 自动一次性迁移旧版 pinnedIndices -> 稳定主键 pinnedIds
    if (Array.isArray(cfg.legacyPinnedIndices) && cfg.legacyPinnedIndices.length > 0 && records.length > 0) {
      const migrated = new Set(cfg.pinnedIds);
      for (const oldIdx of cfg.legacyPinnedIndices) {
        if (oldIdx >= 0 && oldIdx < recordIds.length && recordIds[oldIdx]) {
          migrated.add(recordIds[oldIdx]);
        }
      }
      cfg.pinnedIds = Array.from(migrated);
      cfg.legacyPinnedIndices = [];
      saveCfg();
    }
    const __biT3 = performance.now();
    traitsHydrated = (__traitsMissingCnt === 0);
    perfStats.buildIndexMs = Number((__biT3 - __biT0).toFixed(1));
    perfStats.buildPhases = `主循环${(__biT1 - __biT0).toFixed(0)}ms${skipMainBigram ? '(免2-gram)' : ''} + 唯一表${(__biT2 - __biT1).toFixed(0)}ms + 目录${(__biT3 - __biT2).toFixed(0)}ms`;
    try { scanWorkerInitTimer = setTimeout(() => { scanWorkerInitTimer = null; initScanWorker(); }, 150); } catch {}
  }

  async function hydrateTraitsFromChunksIfNeeded() {
    if (traitsHydrated || !isHotSplitMode || baseRecordCount === 0) return;
    if (traitsHydratePromise && traitsHydrateVer === indexVersion) {
      await traitsHydratePromise;
      return;
    }
    const myVer = indexVersion;
    const run = (async () => {
      let hadError = false;
      try {
        const db = await openDB();
        if (!db.objectStoreNames.contains(DB_CHUNK_STORE)) { db.close(); return; }
        const totalChunks = Math.ceil(baseRecordCount / CHUNK_SIZE);
        await new Promise((resolve) => {
          const tx = db.transaction(DB_CHUNK_STORE, 'readonly');
          const store = tx.objectStore(DB_CHUNK_STORE);
          let done = 0;
          const step = () => { if (++done >= totalChunks) { db.close(); resolve(); } };
          for (let cid = 0; cid < totalChunks; cid++) {
            const req = store.get(`chunk_${cid}`);
            req.onsuccess = () => {
              try {
                if (myVer === indexVersion && !isDestroyed) {
                  if (!req.result) {
                    hadError = true;
                  } else {
                    const arr = typeof req.result === 'string' ? JSON.parse(req.result) : req.result;
                    if (!Array.isArray(arr)) {
                      hadError = true;
                    } else {
                      const base = cid * CHUNK_SIZE;
                      const lim = Math.min(baseRecordCount, base + arr.length);
                      for (let i = base; i < lim; i++) {
                        if (!recordTraits[i] && typeof arr[i - base] === 'string') {
                          recordTraits[i] = extractCharTraits(arr[i - base]);
                        }
                      }
                    }
                  }
                }
              } catch {
                hadError = true;
              }
              step();
            };
            req.onerror = () => { hadError = true; step(); };
          }
        });
        if (myVer === indexVersion && !isDestroyed && !hadError) traitsHydrated = true;
      } catch {
        hadError = true;
      } finally {
        if (traitsHydratePromise === run) {
          traitsHydratePromise = null;
          traitsHydrateVer = -1;
        }
      }
    })();
    traitsHydratePromise = run;
    traitsHydrateVer = myVer;
    await run;
    if (!traitsHydrated && !isDestroyed && myVer !== indexVersion && isHotSplitMode && baseRecordCount > 0) {
      await hydrateTraitsFromChunksIfNeeded();
    }
  }

  // -------------------- 独立 Web Worker 后台扫描引擎（线程 + V8堆内存硬隔离，不支持时自动降级主线程） --------------------
  function terminateScanWorker() {
    if (scanWorkerInitTimer) { clearTimeout(scanWorkerInitTimer); scanWorkerInitTimer = null; }
    if (scanWorker) {
      try { scanWorker.terminate(); } catch {}
      scanWorker = null;
    }
    scanWorkerReady = false;
    workerTraitsSyncedVer = -1;
    for (const [, p] of scanWorkerPending.entries()) {
      try { p.resolve({ __stale: true }); } catch {}
    }
    scanWorkerPending.clear();
  }

  function initScanWorker() {
    terminateScanWorker();
    if (records.length < 2000) return;
    const Wk = topWin.Worker || (typeof Worker === 'function' ? Worker : null);
    const Bl = topWin.Blob || (typeof Blob === 'function' ? Blob : null);
    const Ur = topWin.URL || (typeof URL !== 'undefined' ? URL : null);
    if (!Wk || !Bl || !Ur || typeof Ur.createObjectURL !== 'function') return;
    try {
      const workerSrc = `
        let recs = [], wtags = [], cids = [], volNames = [], traitsArr = null;
        let namesLower = [], keysLowerArr = [];
        let bigramMap = new Map(), charMap = new Map(), uniqueBaseFullNames = new Set();
        let scanStamp = new Uint32Array(0), scanEpoch = 0;
        const wholeWordReCache = new Map();
        const RE_SKIN = /(泳装|比基尼|水着|私服|便服|常服|校服|制服|花嫁|婚纱|新娘|礼服|晚礼服|万圣|圣诞|新年|春节|正月|情人节|女仆|兔女郎|旗袍|浴衣|和服|睡衣|运动服|体操服|舞台|演出|战斗服|装甲|联动|初始|衣装|一破|二破|三破|满破|灵基|再临|夏装|冬装|秋装|春装|日常|打工|客服|面具|形态|变身|觉醒|律者|幼年|成年|五年后|赛车|偶像|乐队|泳池|温泉|校园|女巫|修女|护士|警服|军服|西装|斗篷|cos|ver\\.|lv\\.)/i;
        function escapeRe(s){ return s.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&'); }
        const RE_HAS_CJK_W = /[\u4e00-\u9fff\u3040-\u30ff]/;
        function matchKeyFast(kw, kl, text, textLower, cs, ww, seenBg, seenChars){
          if(!kw) return false;
          const klen = kl.length;
          if(klen === 1){
            if(seenChars && !seenChars.has(kl)) return false;
          } else if(seenBg){
            if(!seenBg.has(kl.slice(0,2))) return false;
            if(klen >= 4 && !seenBg.has(kl.slice(klen-2))) return false;
          }
          if(ww && !RE_HAS_CJK_W.test(kw)){
            const ck = (cs?'1|':'0|') + kw;
            let re = wholeWordReCache.get(ck);
            if(!re){ if(wholeWordReCache.size>2048) wholeWordReCache.clear(); re = new RegExp('\\\\b'+escapeRe(kw)+'\\\\b', cs?'':'i'); wholeWordReCache.set(ck, re); }
            return re.test(text);
          }
          return cs ? text.includes(kw) : textLower.includes(kl);
        }
        function matchKey(kw, text, textLower, cs, ww){
          if(!kw) return false;
          if(ww && !RE_HAS_CJK_W.test(kw)){
            const ck = (cs?'1|':'0|') + kw;
            let re = wholeWordReCache.get(ck);
            if(!re){ if(wholeWordReCache.size>2048) wholeWordReCache.clear(); re = new RegExp('\\\\b'+escapeRe(kw)+'\\\\b', cs?'':'i'); wholeWordReCache.set(ck, re); }
            return re.test(text);
          }
          return cs ? text.includes(kw) : textLower.includes(kw.toLowerCase());
        }
        function buildWorkerBigram(modeLabel, t0){
          const n = recs.length;
          bigramMap = new Map(); charMap = new Map();
          namesLower = new Array(n); keysLowerArr = new Array(n);
          scanStamp = new Uint32Array(n); scanEpoch = 0;
          const bgFreq = new Map();
          for(let i=0;i<n;i++){
            namesLower[i] = String(recs[i][0] || '').toLowerCase();
            const keys = recs[i][1];
            if(!Array.isArray(keys) || keys.length === 0){ keysLowerArr[i] = []; continue; }
            const kls = new Array(keys.length);
            for(let j=0;j<keys.length;j++){
              const k = keys[j];
              const kl = (typeof k === 'string' && k) ? k.toLowerCase() : '';
              kls[j] = kl;
              const klen = kl.length;
              if(klen >= 2){
                for(let p=0;p<klen-1;p++){
                  const bg = kl.slice(p, p+2);
                  bgFreq.set(bg, (bgFreq.get(bg) || 0) + 1);
                }
              }
            }
            keysLowerArr[i] = kls;
          }
          for(let i=0;i<n;i++){
            const kls = keysLowerArr[i];
            if(!kls || kls.length === 0) continue;
            let bg0='', bg1='', bg2='', bg3='', bgExtra=null, bgCnt=0;
            let chSeen = null;
            for(let j=0;j<kls.length;j++){
              const kl = kls[j];
              const klen = kl.length;
              if(klen === 0) continue;
              if(klen === 1){
                if(!chSeen) chSeen = new Set();
                if(!chSeen.has(kl)){
                  chSeen.add(kl);
                  let carr = charMap.get(kl);
                  if(!carr){ carr = []; charMap.set(kl, carr); }
                  carr.push(i);
                }
              } else {
                let bestBg = kl.slice(0, 2);
                if(klen >= 3){
                  let bestF = bgFreq.get(bestBg) || 1;
                  for(let p=1;p<klen-1;p++){
                    const cand = kl.slice(p, p+2);
                    const f = bgFreq.get(cand) || 1;
                    if(f < bestF){ bestF = f; bestBg = cand; if(bestF <= 1) break; }
                  }
                }
                let dup = (bgCnt>0&&bestBg===bg0)||(bgCnt>1&&bestBg===bg1)||(bgCnt>2&&bestBg===bg2)||(bgCnt>3&&bestBg===bg3)||(bgExtra&&bgExtra.has(bestBg));
                if(!dup){
                  if(bgCnt===0)bg0=bestBg; else if(bgCnt===1)bg1=bestBg; else if(bgCnt===2)bg2=bestBg; else if(bgCnt===3)bg3=bestBg; else { if(!bgExtra)bgExtra=new Set(); bgExtra.add(bestBg); }
                  bgCnt++;
                  let arr = bigramMap.get(bestBg);
                  if(!arr){ arr=[]; bigramMap.set(bestBg, arr); }
                  arr.push(i);
                }
              }
            }
          }
          self.postMessage({ type: 'ready', mode: modeLabel, ms: Number((performance.now()-t0).toFixed(1)) });
        }
        self.onmessage = function(ev){
          const msg = ev.data || {};
          if(msg.type === 'initIdb'){
            const t0 = performance.now();
            try {
              if (typeof indexedDB === 'undefined') { self.postMessage({ type: 'needPayload' }); return; }
              const req = indexedDB.open(msg.dbName, msg.dbVer);
              req.onerror = () => self.postMessage({ type: 'needPayload' });
              req.onsuccess = () => {
                const db = req.result;
                try {
                  if (!db.objectStoreNames.contains(msg.storeName)) { db.close(); self.postMessage({ type: 'needPayload' }); return; }
                  const tx = db.transaction(msg.storeName, 'readonly');
                  const store = tx.objectStore(msg.storeName);
                  if (msg.sharded && Array.isArray(msg.charShardKeys) && msg.charShardKeys.length > 0) {
                    const metaReq = store.get(msg.metaKey || 'meta_pack');
                    metaReq.onerror = () => { db.close(); self.postMessage({ type: 'needPayload' }); };
                    metaReq.onsuccess = () => {
                      let mObj = null;
                      try { mObj = typeof metaReq.result === 'string' ? JSON.parse(metaReq.result) : metaReq.result; } catch { mObj = null; }
                      if (!mObj || !mObj.sharded || String(mObj.version || '') !== msg.expectedVer || Number(mObj.count || 0) !== msg.expectedLen) {
                        db.close();
                        self.postMessage({ type: 'needPayload' });
                        return;
                      }
                      const sKeys = msg.charShardKeys;
                      const parts = new Array(sKeys.length);
                      let left = sKeys.length;
                      let fail = false;
                      for (let si = 0; si < sKeys.length; si++) {
                        const sReq = store.get(sKeys[si]);
                        sReq.onerror = () => { if (!fail) { fail = true; db.close(); self.postMessage({ type: 'needPayload' }); } };
                        sReq.onsuccess = () => {
                          if (fail) return;
                          try {
                            parts[si] = typeof sReq.result === 'string' ? JSON.parse(sReq.result) : sReq.result;
                          } catch { parts[si] = null; }
                          if (--left <= 0) {
                            db.close();
                            try {
                              let total = 0;
                              for (let p = 0; p < parts.length; p++) {
                                if (!Array.isArray(parts[p])) { self.postMessage({ type: 'needPayload' }); return; }
                                total += parts[p].length;
                              }
                              if (total !== msg.expectedLen) { self.postMessage({ type: 'needPayload' }); return; }
                              recs = new Array(total);
                              let idx = 0;
                              for (let p = 0; p < parts.length; p++) {
                                const arr = parts[p];
                                for (let k = 0; k < arr.length; k++) {
                                  const r = arr[k];
                                  recs[idx++] = [r[0], r[1], r[2], r[4] || 0, r[5] || 0];
                                }
                              }
                              wtags = msg.wtagsText ? msg.wtagsText.split(String.fromCharCode(10)) : [];
                              cids = msg.cidsText ? msg.cidsText.split(String.fromCharCode(10)) : [];
                              volNames = Array.isArray(mObj.volumes) ? mObj.volumes : (Array.isArray(msg.volNames) ? msg.volNames : []);
                              uniqueBaseFullNames = new Set(msg.uniqueBaseText ? msg.uniqueBaseText.split(String.fromCharCode(10)) : []);
                              buildWorkerBigram('IDB分片直读', t0);
                            } catch { self.postMessage({ type: 'needPayload' }); }
                          }
                        };
                      }
                    };
                    return;
                  }
                  const getReq = store.get(msg.hotKey);
                  getReq.onerror = () => { db.close(); self.postMessage({ type: 'needPayload' }); };
                  getReq.onsuccess = () => {
                    db.close();
                    try {
                      const raw = getReq.result;
                      if (!raw) { self.postMessage({ type: 'needPayload' }); return; }
                      const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
                      if (!p || !Array.isArray(p.records) || p.records.length !== msg.expectedLen || String(p.version || '') !== msg.expectedVer) {
                        self.postMessage({ type: 'needPayload' });
                        return;
                      }
                      const rawRecs = p.records;
                      recs = new Array(rawRecs.length);
                      for (let i = 0; i < rawRecs.length; i++) {
                        const r = rawRecs[i];
                        recs[i] = [r[0], r[1], r[2], r[4] || 0, r[5] || 0];
                      }
                      wtags = msg.wtagsText ? msg.wtagsText.split(String.fromCharCode(10)) : [];
                      cids = msg.cidsText ? msg.cidsText.split(String.fromCharCode(10)) : [];
                      volNames = Array.isArray(p.volumes) ? p.volumes : [];
                      uniqueBaseFullNames = new Set(msg.uniqueBaseText ? msg.uniqueBaseText.split(String.fromCharCode(10)) : []);
                      buildWorkerBigram('IDB直读', t0);
                    } catch { self.postMessage({ type: 'needPayload' }); }
                  };
                } catch { try { db.close(); } catch {} self.postMessage({ type: 'needPayload' }); }
              };
            } catch { self.postMessage({ type: 'needPayload' }); }
            return;
          }
          if(msg.type === 'initBuf'){
            const t0 = performance.now();
            try {
              const d = JSON.parse(new TextDecoder().decode(new Uint8Array(msg.buf)));
              recs = d.recs || []; wtags = d.wtags || []; cids = d.cids || []; volNames = d.volNames || [];
              uniqueBaseFullNames = new Set(d.uniqueBase || []);
              buildWorkerBigram('缓冲零拷贝', t0);
            } catch { self.postMessage({ type: 'needPayload', rawOnly: true }); }
            return;
          }
          if(msg.type === 'init'){
            const t0 = performance.now();
            recs = msg.recs || []; wtags = msg.wtags || []; cids = msg.cids || []; volNames = msg.volNames || [];
            uniqueBaseFullNames = new Set(msg.uniqueBase || []);
            buildWorkerBigram('标准克隆', t0);
            return;
          }
          if(msg.type === 'syncTraits'){
            if(msg.traitsBuf) traitsArr = new Int32Array(msg.traitsBuf);
            return;
          }
          if(msg.type === 'search'){
            const t0 = performance.now();
            const q = String(msg.q || '').trim().toLowerCase();
            const limit = Math.max(1, Number(msg.limit) || 360);
            const gNeed = Number(msg.gNeed) || 0;
            const hNeed = Number(msg.hNeed) || 0;
            const eNeed = Number(msg.eNeed) || 0;
            const hasTrait = Boolean(gNeed || hNeed || eNeed);
            if(!q || recs.length === 0){ self.postMessage({ type: 'searchRes', id: msg.id, indices: [], ms: 0 }); return; }
            const out = [];
            const seen = new Set();
            const matchTraitW = (idx) => {
              if(!hasTrait) return true;
              const m = (traitsArr && idx < traitsArr.length) ? traitsArr[idx] : 0;
              if(gNeed && (m & 3) !== gNeed) return false;
              if(hNeed && (m & hNeed) === 0) return false;
              if(eNeed && (m & eNeed) === 0) return false;
              return true;
            };
            const matchRec = (idx) => {
              if(!matchTraitW(idx)) return false;
              if(namesLower[idx] && namesLower[idx].includes(q)) return true;
              const kls = keysLowerArr[idx];
              if(kls){
                for(let j=0;j<kls.length;j++){ if(kls[j] && kls[j].includes(q)) return true; }
              }
              return false;
            };
            if(q.length >= 2){
              let bestBucket = null;
              for(let p=0;p<q.length-1;p++){
                const b = bigramMap.get(q.slice(p, p+2));
                if(b && (!bestBucket || b.length < bestBucket.length)) bestBucket = b;
              }
              if(bestBucket){
                for(let b=0;b<bestBucket.length && out.length<limit;b++){
                  const idx = bestBucket[b];
                  if(!seen.has(idx) && matchRec(idx)){ seen.add(idx); out.push(idx); }
                }
              }
            }
            if(out.length < limit){
              for(let i=0;i<recs.length && out.length<limit;i++){
                if(!seen.has(i) && matchRec(i)){ seen.add(i); out.push(i); }
              }
            }
            self.postMessage({ type: 'searchRes', id: msg.id, indices: out, ms: Number((performance.now()-t0).toFixed(2)) });
            return;
          }
          if(msg.type === 'scan'){
            const t0 = performance.now();
            const text = msg.text || '';
            if(!text || recs.length === 0){ self.postMessage({ type:'scanRes', id: msg.id, hits: [], candidates: 0, ms: 0 }); return; }
            const textLower = text.toLowerCase();
            const scopeSet = (msg.scopeWorks && msg.scopeWorks.length > 0) ? new Set(msg.scopeWorks) : null;
            const scopeCnSet = new Set(Array.isArray(msg.scopeWorkCns) ? msg.scopeWorkCns.map(s => String(s).trim().toLowerCase()).filter(Boolean) : []);
            const scopeMode = (msg.scopeMode === 'home_plus_all') ? 'home_plus_all' : 'only';
            const scopeSingle = Boolean(scopeSet && msg.scopeSingleTrigger !== false);
            const scopeExtraMap = (scopeSingle && Array.isArray(msg.scopeExtraEntries) && msg.scopeExtraEntries.length > 0) ? new Map(msg.scopeExtraEntries) : null;
            const blockedSet = (msg.blockedIds && msg.blockedIds.length > 0) ? new Set(msg.blockedIds) : null;
            scanEpoch++; if(scanEpoch >= 0xfffffff0){ scanStamp.fill(0); scanEpoch = 1; }
            const epoch = scanEpoch;
            const candidates = [];
            const seenChars = new Set();
            const seenBg = new Set();
            const tLen = textLower.length;
            for(let i=0;i<tLen;i++){
              const ch = textLower[i];
              if(!seenChars.has(ch)){
                seenChars.add(ch);
                const cb = charMap.get(ch);
                if(cb) for(let b=0;b<cb.length;b++){ const idx=cb[b]; if(scanStamp[idx]!==epoch){ scanStamp[idx]=epoch; candidates.push(idx); } }
              }
              if(i < tLen - 1){
                const bg = textLower.slice(i, i+2);
                if(!seenBg.has(bg)){
                  seenBg.add(bg);
                  const bucket = bigramMap.get(bg);
                  if(bucket) for(let b=0;b<bucket.length;b++){ const idx=bucket[b]; if(scanStamp[idx]!==epoch){ scanStamp[idx]=epoch; candidates.push(idx); } }
                }
              }
            }
            if(scopeExtraMap){
              for(const [eIdx, exArr] of scopeExtraMap.entries()){
                if(scanStamp[eIdx] !== epoch){
                  for(let x=0;x<exArr.length;x++){
                    if(textLower.includes(String(exArr[x]).toLowerCase())){
                      scanStamp[eIdx] = epoch;
                      candidates.push(eIdx);
                      break;
                    }
                  }
                }
              }
            }
            const hits = [];
            for(let c=0;c<candidates.length;c++){
              const idx = candidates[c];
              const inScope = Boolean(scopeSet && scopeSet.has(wtags[idx]));
              if(scopeSet && scopeMode === 'only' && !inScope) continue;
              if(blockedSet && blockedSet.has(cids[idx])) continue;
              const r = recs[idx], name = r[0], keys = r[1], sec = r[2], flags = r[3]||0, volIdx = r[4]||0;
              const kls = keysLowerArr[idx] || [];
              const cs = Boolean(flags & 1), ww = Boolean(flags & 2);
              const matchedKeys = [];
              let viaScopeAlias = false;
              for(let j=0;j<keys.length;j++) if(matchKeyFast(keys[j], kls[j] || '', text, textLower, cs, ww, seenBg, seenChars)) matchedKeys.push(keys[j]);
              if(scopeExtraMap && inScope){
                const exArr = scopeExtraMap.get(idx);
                if(exArr){
                  for(let x=0;x<exArr.length;x++){
                    const ek = exArr[x];
                    if(matchKey(ek, text, textLower, cs, ww)){
                      if(!matchedKeys.includes(ek)) matchedKeys.push(ek);
                      viaScopeAlias = true;
                    }
                  }
                }
              }
              if(matchedKeys.length === 0) continue;
              let viaScopeSingle = false;
              if(Array.isArray(sec) && sec.length > 0){
                const isBase = name.indexOf('（')===-1 && name.indexOf('(')===-1;
                let secHit = isBase && matchedKeys.some((mk) => uniqueBaseFullNames.has(String(mk).trim().toLowerCase()));
                if(!secHit && scopeSingle && inScope){
                  const mParenS = name.match(/[（(]([^）)]+)[）)]/);
                  const parenTagS = mParenS && mParenS[1] ? mParenS[1].trim().toLowerCase() : '';
                  const wtCleanS = String(wtags[idx] || '').replace(/_/g, ' ').toLowerCase();
                  const isWorkDisambigS = Boolean(parenTagS && !RE_SKIN.test(parenTagS) && (scopeCnSet.has(parenTagS) || (wtCleanS && parenTagS === wtCleanS)));
                  const midIdxS = name.indexOf('·'); const midPreS = midIdxS > 0 ? name.slice(0, midIdxS).trim() : ''; const midDotTailS = midIdxS > 0 ? name.slice(midIdxS + 1) : ''; const midDotSkinS = Boolean(midDotTailS && (RE_SKIN.test(midDotTailS) || /(?:装|服|礼|裙|形态|模式|皮肤|祭|版|Ver|\d{4})$/i.test(midDotTailS) || (keys.includes(midPreS) && !keys.includes(name))));
                  if(!midDotSkinS && (!mParenS || isWorkDisambigS)){ secHit = true; viaScopeSingle = true; }
                }
                if(!secHit){ for(let s=0;s<sec.length;s++){ if(matchKey(sec[s], text, textLower, cs, ww)){ secHit=true; break; } } }
                if(!secHit) continue;
              }
              hits.push({ idx, cid: cids[idx], name, matchedKeys, wtag: wtags[idx]||'', volName: volNames[volIdx]||'', pinned: false, inScope, viaScopeSingle: viaScopeSingle || viaScopeAlias, viaScopeAlias });
            }
            const allKeys = Array.from(new Set(hits.flatMap(h => h.matchedKeys.map(k => k.toLowerCase())))).sort((a,b)=>b.length-a.length);
            const standalone = new Map();
            for(const k of allKeys){
              const parents = allKeys.filter(lk => lk.length > k.length && lk.includes(k));
              if(parents.length === 0){ standalone.set(k, true); continue; }
              let stripped = textLower;
              for(const lp of parents) stripped = stripped.split(lp).join(' ');
              standalone.set(k, stripped.includes(k));
            }
            const filtered = [];
            for(const h of hits){
              const validKeys = h.matchedKeys.filter(k => standalone.get(k.toLowerCase()));
              if(validKeys.length === 0) continue;
              const recSec = recs[h.idx][2] || [];
              const mParen = h.name.match(/[（(]([^）)]+)[）)]/);
              const parenTag = mParen && mParen[1] ? mParen[1].trim().toLowerCase() : '';
              const topWorkSec = new Set(recSec.slice(0,2).map(s => String(s).toLowerCase()));
              const isWorkDisambig = Boolean(parenTag && topWorkSec.has(parenTag) && !RE_SKIN.test(parenTag));
              const isSkin = Boolean(mParen && !isWorkDisambig);
              const skinExplicit = Boolean(isSkin && parenTag.length >= 2 && textLower.includes(parenTag));
              filtered.push({ ...h, matchedKeys: validKeys, isSkin, skinExplicit, maxKeyLen: Math.max(...validKeys.map(k => k.length)) });
            }
            filtered.sort((a,b) => {
              const pa = a.skinExplicit?0:(!a.isSkin?1:2), pb = b.skinExplicit?0:(!b.isSkin?1:2);
              const sa = a.inScope ? 0 : 1, sb = b.inScope ? 0 : 1;
              return sa - sb || pa - pb || b.maxKeyLen - a.maxKeyLen || a.idx - b.idx;
            });
            let out = filtered;
            if(msg.smartSkinFilter){
              const baseKeys = new Set();
              for(const h of filtered) if(!h.isSkin) for(const k of h.matchedKeys) baseKeys.add(k.toLowerCase());
              out = filtered.filter(h => (!h.isSkin || h.skinExplicit) ? true : !h.matchedKeys.every(k => baseKeys.has(k.toLowerCase())));
            }
            self.postMessage({ type: 'scanRes', id: msg.id, hits: out, candidates: candidates.length, ms: Number((performance.now()-t0).toFixed(2)) });
          }
        };
      `;
      const blob = new Bl([workerSrc], { type: 'application/javascript' });
      const blobUrl = Ur.createObjectURL(blob);
      const w = new Wk(blobUrl);
      setTimeout(() => { try { Ur.revokeObjectURL(blobUrl); } catch {} }, 5000);
      const sendWorkerPayload = (rawOnly) => {
        const compactRecs = new Array(records.length);
        for (let i = 0; i < records.length; i++) {
          const r = records[i];
          compactRecs[i] = [r[0], r[1], r[2], r[4] || 0, r[5] || 0];
        }
        const payload = {
          recs: compactRecs,
          wtags: recordWorkTag,
          cids: recordIds,
          volNames: (packMeta && packMeta.volumes) || [],
          uniqueBase: Array.from(uniqueBaseFullNames),
        };
        if (!rawOnly && typeof TextEncoder === 'function') {
          try {
            const bytes = new TextEncoder().encode(JSON.stringify(payload));
            w.postMessage({ type: 'initBuf', buf: bytes.buffer }, [bytes.buffer]);
            return;
          } catch {}
        }
        w.postMessage({ type: 'init', ...payload });
      };
      w.onmessage = (ev) => {
        const d = ev.data || {};
        if (d.type === 'ready') {
          scanWorkerReady = true;
          perfStats.workerMode = d.mode || '标准克隆';
          perfStats.workerInitMs = d.ms || 0;
          // Worker 独立索引就绪后立即释放主线程重复的 5万+ 桶 bigramMap，手机端立省 40-60MB 堆内存
          if (bigramMap && bigramMap.size > 0) {
            bigramMap.clear();
            shortList = [];
            mainBigramReleased = true;
          }
        } else if (d.type === 'needPayload') {
          if (scanWorker === w && !isDestroyed) sendWorkerPayload(Boolean(d.rawOnly));
        } else if (d.type === 'scanRes') {
          const p = scanWorkerPending.get(d.id);
          if (p) {
            scanWorkerPending.delete(d.id);
            perfStats.lastScanCandidates = d.candidates || 0;
            perfStats.lastScanMs = d.ms || 0;
            p.resolve(d.hits || []);
          }
        } else if (d.type === 'searchRes') {
          const p = scanWorkerPending.get(d.id);
          if (p) {
            scanWorkerPending.delete(d.id);
            p.resolve(Array.isArray(d.indices) ? d.indices : []);
          }
        }
      };
      w.onerror = (ev) => { try { console.warn('[FanworkAtlas] ScanWorker error, falling back to main thread:', ev && ev.message || ev); } catch {} terminateScanWorker(); };
      scanWorker = w;
      const hasDiyOnMain = (records.length !== baseRecordCount) || (cfg.diyOverrides && Object.keys(cfg.diyOverrides).length > 0);
      if (isHotSplitMode && !hasDiyOnMain && baseRecordCount > 0) {
        w.postMessage({
          type: 'initIdb',
          dbName: DB_NAME,
          dbVer: DB_VERSION,
          storeName: DB_STORE,
          hotKey: DB_HOT_KEY,
          sharded: isShardedStoreMode,
          metaKey: DB_META_KEY,
          charShardKeys: (shardedMetaRef && Array.isArray(shardedMetaRef.charShards)) ? shardedMetaRef.charShards.map((s) => `hot_shard_${s.id}_${s.gen || shardGenFromSha(s.sha256)}`) : [],
          volNames: (packMeta && packMeta.volumes) || [],
          expectedLen: records.length,
          expectedVer: String((packMeta && packMeta.version) || ''),
          wtagsText: recordWorkTag.join('\n'),
          cidsText: recordIds.join('\n'),
          uniqueBaseText: Array.from(uniqueBaseFullNames).join('\n'),
        });
      } else {
        sendWorkerPayload(false);
      }
    } catch {
      terminateScanWorker();
    }
  }

  async function searchCharsInWorkerAsync(q, limit = 360, gNeed = 0, hNeed = 0, eNeed = 0) {
    if (!q || !scanWorker || !scanWorkerReady) return null;
    const reqVer = indexVersion;
    const needTraits = Boolean(gNeed || hNeed || eNeed);
    const traitsVerTag = `${indexVersion}:${traitsHydrated ? 1 : 0}`;
    if (needTraits) {
      if (!recordTraits || recordTraits.length !== records.length) return null;
      if (workerTraitsSyncedVer !== traitsVerTag) {
        try {
          const copy = recordTraits.slice();
          scanWorker.postMessage({ type: 'syncTraits', traitsBuf: copy.buffer }, [copy.buffer]);
          workerTraitsSyncedVer = traitsVerTag;
        } catch {
          return null;
        }
      }
    }
    const res = await new Promise((resolve) => {
      const id = ++scanWorkerReqId;
      const timer = setTimeout(() => {
        if (scanWorkerPending.has(id)) {
          scanWorkerPending.delete(id);
          resolve(null);
        }
      }, 1200);
      scanWorkerPending.set(id, {
        resolve: (payload) => {
          clearTimeout(timer);
          resolve(payload);
        },
      });
      try {
        scanWorker.postMessage({ type: 'search', id, q, limit, gNeed, hNeed, eNeed });
      } catch {
        clearTimeout(timer);
        scanWorkerPending.delete(id);
        resolve(null);
      }
    });
    if (!Array.isArray(res) || reqVer !== indexVersion) return null;
    return res;
  }

  async function scanTextForMatchesAsync(text) {
    if (!text || records.length === 0) return [];
    if (scanWorker && scanWorkerReady) {
      const reqVer = indexVersion;
      const res = await new Promise((resolve) => {
        const id = ++scanWorkerReqId;
        const timer = setTimeout(() => {
          if (scanWorkerPending.has(id)) {
            scanWorkerPending.delete(id);
            resolve({ __stale: true });
          }
        }, 1500);
        scanWorkerPending.set(id, {
          resolve: (payload) => {
            clearTimeout(timer);
            resolve(payload);
          },
        });
        try {
          scanWorker.postMessage({
            type: 'scan',
            id,
            text,
            scopeWorks: cfg.scopeWorks,
            scopeWorkCns: (cfg.scopeWorks || []).map((w) => ((workByTag.get(w) || {}).cnLabel || '').replace(/（.*?）/g, '').trim()).filter(Boolean),
            scopeExtraEntries: (cfg.scopeWorks && cfg.scopeWorks.length > 0 && cfg.scopeSingleTrigger !== false) ? Array.from(getScopeExtraMap(cfg.scopeWorks).entries()) : [],
            scopeMode: cfg.scopeMode === 'home_plus_all' ? 'home_plus_all' : 'only',
            scopeSingleTrigger: cfg.scopeSingleTrigger !== false,
            blockedIds: cfg.blockedIds,
            smartSkinFilter: cfg.smartSkinFilter,
          });
        } catch {
          clearTimeout(timer);
          scanWorkerPending.delete(id);
          resolve({ __stale: true });
        }
      });
      // 若期间索引已切换或 Worker 被终止，在微任务后用全新主线程索引重扫，绝不返回旧索引的错位命中
      if (!Array.isArray(res) || reqVer !== indexVersion) {
        return scanTextForMatches(text);
      }
      return res;
    }
    return scanTextForMatches(text);
  }


  // -------------------- 增量合并去重（支持标准酒馆世界书 JSON 与数据包 JSON） --------------------
  function normalizeImportedRecords(parsed, sourceName = '增量导入') {
    // 1. 紧凑数据包格式 { records: [...] }
    if (parsed && Array.isArray(parsed.records)) {
      return {
        volumes: Array.isArray(parsed.volumes) ? parsed.volumes : [sourceName],
        workMeta: (parsed.workMeta && typeof parsed.workMeta === 'object') ? parsed.workMeta : {},
        workTaxonomy: (parsed.workTaxonomy && typeof parsed.workTaxonomy === 'object') ? parsed.workTaxonomy : {},
        variantNotes: (parsed.variantNotes && typeof parsed.variantNotes === 'object') ? parsed.variantNotes : {},
        scopeAliases: normalizeScopeAliasesMap(parsed.scopeAliases),
        scopeAliasesMeta: normalizeScopeAliasesMeta(parsed.scopeAliasesMeta),
        outfitTaxonomy: (parsed.outfitTaxonomy && typeof parsed.outfitTaxonomy === 'object' && Array.isArray(parsed.outfitTaxonomy.cats)) ? parsed.outfitTaxonomy : null,
        records: parsed.records,
        outfits: Array.isArray(parsed.outfits) ? parsed.outfits : [],
      };
    }
    // 2. 标准 SillyTavern 世界书格式 { entries: { "0": {...}, ... } }
    if (parsed && parsed.entries && typeof parsed.entries === 'object') {
      const list = Array.isArray(parsed.entries)
        ? parsed.entries
        : Object.values(parsed.entries);
      const out = [];
      for (const e of list) {
        if (!e || e.disable) continue;
        const name = (e.comment || e.name || '').trim();
        const keys = Array.isArray(e.key) ? e.key.filter((k) => typeof k === 'string' && k.trim()) : [];
        const sec = Array.isArray(e.keysecondary) ? e.keysecondary.filter((k) => typeof k === 'string' && k.trim()) : [];
        const content = typeof e.content === 'string' ? e.content : '';
        if (!content || keys.length === 0) continue;
        let flags = 0;
        if (e.caseSensitive === true) flags |= 1;
        if (e.matchWholeWords === true) flags |= 2;
        out.push([name || keys[0], keys, sec, content, flags, 0]);
      }
      return { volumes: [sourceName], records: out };
    }
    throw new Error('未识别的 JSON 格式（支持本脚本数据包 JSON 或标准酒馆世界书 JSON）');
  }

  function mergePackRecords(incoming, overwriteExisting = false, sourceRecords = null, basePackOverride = null) {
    const baseVolumes = (basePackOverride && Array.isArray(basePackOverride.volumes))
      ? [...basePackOverride.volumes]
      : (packMeta && Array.isArray(packMeta.volumes) ? [...packMeta.volumes] : []);
    const srcArr = (basePackOverride && Array.isArray(basePackOverride.records))
      ? basePackOverride.records
      : (Array.isArray(sourceRecords) ? sourceRecords : records);
    const baseRecords = srcArr.map((r) => [...r]);

    const cidToIdx = new Map();
    for (let i = 0; i < baseRecords.length; i++) {
      const cid = computeCanonicalId(baseRecords[i]);
      if (!cidToIdx.has(cid)) cidToIdx.set(cid, i);
    }

    const volMap = new Map();
    baseVolumes.forEach((v, idx) => volMap.set(v, idx));
    const ensureVolIdx = (vname) => {
      const vn = vname || '增量扩展';
      if (volMap.has(vn)) return volMap.get(vn);
      const next = baseVolumes.length;
      baseVolumes.push(vn);
      volMap.set(vn, next);
      return next;
    };

    let added = 0;
    let updated = 0;
    let skipped = 0;
    let rejected = 0;
    let riskyOneChar = 0;

    for (const rawRec of incoming.records) {
      const cleanName = String(rawRec[0] || '').trim();
      const cleanKeys = Array.from(new Set((Array.isArray(rawRec[1]) ? rawRec[1] : []).map((k) => String(k || '').trim()).filter(Boolean)));
      const cleanSec = Array.from(new Set((Array.isArray(rawRec[2]) ? rawRec[2] : []).map((k) => String(k || '').trim()).filter(Boolean)));
      const cleanContent = String(rawRec[3] || '').trim();

      if (!cleanContent || cleanKeys.length === 0 || cleanName.includes('目录说明')) {
        rejected++;
        continue;
      }
      if (cleanSec.length === 0 && cleanKeys.some((k) => k.length === 1)) {
        riskyOneChar++;
      }

      const srcVolName = (incoming.volumes && incoming.volumes[rawRec[5] || 0]) || '增量扩展';
      const newRec = [cleanName || cleanKeys[0], cleanKeys, cleanSec, cleanContent, rawRec[4] || 0, ensureVolIdx(srcVolName)];
      const cid = computeCanonicalId(newRec);
      const existIdx = cidToIdx.has(cid) ? cidToIdx.get(cid) : -1;

      if (existIdx >= 0) {
        if (overwriteExisting) {
          baseRecords[existIdx] = newRec;
          updated++;
        } else {
          skipped++;
        }
      } else {
        const idx = baseRecords.length;
        baseRecords.push(newRec);
        cidToIdx.set(cid, idx);
        added++;
      }
    }

    // 同步合并去重服装区（按 otag::name）
    const srcOutfits = (basePackOverride && Array.isArray(basePackOverride.outfits)) ? basePackOverride.outfits : outfits;
    const baseOutfits = Array.isArray(srcOutfits) ? srcOutfits.map((o) => [...o]) : [];
    const oidMap = new Map();
    for (let i = 0; i < baseOutfits.length; i++) oidMap.set(computeOutfitId(baseOutfits[i]), i);
    if (Array.isArray(incoming.outfits)) {
      for (let i = 0; i < incoming.outfits.length; i++) {
        const incO = incoming.outfits[i];
        if (!Array.isArray(incO) || !incO[0]) continue;
        const oid = computeOutfitId(incO);
        if (oidMap.has(oid)) {
          if (overwriteExisting) baseOutfits[oidMap.get(oid)] = [...incO];
        } else {
          oidMap.set(oid, baseOutfits.length);
          baseOutfits.push([...incO]);
        }
      }
    }
    const mergedPack = {
      schemaVersion: PACK_SCHEMA_VERSION,
      idRule: 'ctag::name',
      version: `merged-${new Date().toISOString().slice(0, 10)}`,
      updatedAt: new Date().toISOString().slice(0, 10),
      count: baseRecords.length,
      volumes: baseVolumes,
      workMeta: (() => {
        const cleanWm = {};
        const srcWm = (basePackOverride && basePackOverride.workMeta)
          ? basePackOverride.workMeta
          : ((lastLoadedPackRef && lastLoadedPackRef.workMeta) ? lastLoadedPackRef.workMeta : basePackWorkMeta);
        for (const [wk, wv] of Object.entries(srcWm || {})) {
          if (wk !== 'diy_custom' && !wk.startsWith('diy_')) cleanWm[wk] = wv;
        }
        for (const [wk, wv] of Object.entries(incoming.workMeta || {})) {
          if (wk !== 'diy_custom' && !wk.startsWith('diy_')) cleanWm[wk] = wv;
        }
        return cleanWm;
      })(),
      workTaxonomy: {
          ...((basePackOverride && basePackOverride.workTaxonomy) || (lastLoadedPackRef && lastLoadedPackRef.workTaxonomy) || basePackWorkTaxonomy || {}),
          ...((incoming && incoming.workTaxonomy) || {}),
        },
        variantNotes: {
          ...((basePackOverride && basePackOverride.variantNotes) || (lastLoadedPackRef && lastLoadedPackRef.variantNotes) || basePackVariantNotes || {}),
          ...((incoming && incoming.variantNotes) || {}),
        },
      scopeAliases: mergeScopeAliasesMaps(
        (basePackOverride && basePackOverride.scopeAliases) || (lastLoadedPackRef && lastLoadedPackRef.scopeAliases) || (packMeta && packMeta.scopeAliases) || {},
        (incoming && incoming.scopeAliases) || {}
      ),
      scopeAliasesMeta: normalizeScopeAliasesMeta(
        (incoming && incoming.scopeAliasesMeta) ||
        (basePackOverride && basePackOverride.scopeAliasesMeta) ||
        (lastLoadedPackRef && lastLoadedPackRef.scopeAliasesMeta) ||
        (packMeta && packMeta.scopeAliasesMeta) ||
        null
      ),
      outfitTaxonomy: (incoming && incoming.outfitTaxonomy && Array.isArray(incoming.outfitTaxonomy.cats))
        ? incoming.outfitTaxonomy
        : ((basePackOverride && basePackOverride.outfitTaxonomy && Array.isArray(basePackOverride.outfitTaxonomy.cats))
          ? basePackOverride.outfitTaxonomy
          : (packOutfitTaxonomy || null)),
      records: baseRecords,
      outfits: baseOutfits,
      outfitsCount: baseOutfits.length,
    };

    return { mergedPack, added, updated, skipped, rejected, riskyOneChar };
  }

  function deduplicateCurrentRecords(sourceRecords = null, sourceOutfits = null) {
    const srcArr = Array.isArray(sourceRecords) ? sourceRecords : records;
    const byId = new Map();
    const order = [];
    let removed = 0;
    for (const rec of srcArr) {
      const cid = computeCanonicalId(rec);
      if (byId.has(cid)) {
        removed++;
        const prev = byId.get(cid);
        const [winner, loser] = recordRichness(rec) > recordRichness(prev) ? [rec, prev] : [prev, rec];
        const mKeys = Array.from(new Set([...(winner[1] || []), ...(loser[1] || [])]));
        const mSec = Array.from(new Set([...(winner[2] || []), ...(loser[2] || [])]));
        byId.set(cid, [winner[0], mKeys, mSec, winner[3], winner[4], winner[5]]);
      } else {
        byId.set(cid, rec);
        order.push(cid);
      }
    }
    const clean = order.map((cid) => byId.get(cid));
    return {
      removed,
      cleanPack: {
        schemaVersion: PACK_SCHEMA_VERSION,
        idRule: 'ctag::name',
        version: `dedup-${new Date().toISOString().slice(0, 10)}`,
        updatedAt: new Date().toISOString().slice(0, 10),
        count: clean.length,
        volumes: (packMeta && packMeta.volumes) || [],
        workMeta: { ...(basePackWorkMeta || {}) },
        workTaxonomy: { ...(basePackWorkTaxonomy || {}) },
        variantNotes: { ...(basePackVariantNotes || {}) },
        scopeAliases: mergeScopeAliasesMaps((packMeta && packMeta.scopeAliases) || {}, null),
        scopeAliasesMeta: normalizeScopeAliasesMeta(packMeta && packMeta.scopeAliasesMeta),
        outfitTaxonomy: packOutfitTaxonomy || null,
        records: clean,
        outfits: Array.isArray(sourceOutfits) ? sourceOutfits : outfits,
      },
    };
  }

  // -------------------- 毫秒级精确匹配（支持按作品限定作用域） --------------------
  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  const RE_HAS_CJK = /[\u4e00-\u9fff\u3040-\u30ff]/;
  function matchSingleKey(keyword, text, textLower, caseSensitive, matchWholeWords) {
    if (!keyword) return false;
    if (matchWholeWords && !RE_HAS_CJK.test(keyword)) {
      const ck = (caseSensitive ? '1|' : '0|') + keyword;
      let re = wholeWordReCache.get(ck);
      if (!re) {
        if (wholeWordReCache.size > 2048) wholeWordReCache.clear();
        re = new RegExp(`\\b${escapeRegExp(keyword)}\\b`, caseSensitive ? '' : 'i');
        wholeWordReCache.set(ck, re);
      }
      return re.test(text);
    }
    return caseSensitive ? text.includes(keyword) : textLower.includes(keyword.toLowerCase());
  }

  // RE_SKIN_PAREN_GLOBAL 已提升至顶部作用域

  function describeCharTriggerInfo(idx) {
    const rec = records[idx];
    if (!rec) return null;
    const name = String(rec[0] || '');
    const keys = Array.isArray(rec[1]) ? rec[1].filter(Boolean) : [];
    const sec = Array.isArray(rec[2]) ? rec[2].filter(Boolean) : [];
    const content = String(rec[3] || '');
    const flags = rec[4] || 0;
    const cs = Boolean(flags & 1);
    const ww = Boolean(flags & 2);
    const isBaseChar = !name.includes('（') && !name.includes('(');
    const directPassKeys = isBaseChar
      ? keys.filter((k) => uniqueBaseFullNames.has(String(k).trim().toLowerCase()))
      : [];
    const mParen = name.match(/[（(]([^）)]+)[）)]/);
    const parenTag = mParen && mParen[1] ? mParen[1].trim() : '';
    const topWorkSec = new Set(sec.slice(0, 2).map((s) => String(s).toLowerCase()));
    const isWorkDisambig = Boolean(parenTag && topWorkSec.has(parenTag.toLowerCase()) && !RE_SKIN_PAREN_GLOBAL.test(parenTag));
    const isSkin = Boolean(mParen && !isWorkDisambig);

    let ruleSummary = '';
    if (sec.length === 0) {
      ruleSummary = '无辅助词限制（命中任一主触发词即触发）';
    } else if (directPassKeys.length > 0) {
      ruleSummary = `全名「${directPassKeys.slice(0, 2).join(' / ')}」免辅助词直通；其余简称需同时命中辅助词`;
    } else {
      ruleSummary = '需同时命中：主触发词 + 任一辅助词';
    }
    const wtCur = recordWorkTag[idx] || '';
    const inScopeNow = Boolean(Array.isArray(cfg.scopeWorks) && cfg.scopeWorks.includes(wtCur));
    const midIdxD = name.indexOf('·');
    const midPreD = midIdxD > 0 ? name.slice(0, midIdxD).trim() : '';
    const midTailD = midIdxD > 0 ? name.slice(midIdxD + 1) : '';
    const isMidDotSkin = Boolean(midTailD && (RE_SKIN_PAREN_GLOBAL.test(midTailD) || /(?:装|服|礼|裙|形态|模式|皮肤|祭|版|Ver|\d{4})$/i.test(midTailD) || (keys.includes(midPreD) && !keys.includes(name))));
    const inScopeSingle = Boolean(inScopeNow && cfg.scopeSingleTrigger !== false && !isSkin && !isMidDotSkin);
    const scopeExtraKeys = inScopeSingle ? (getScopeExtraMap(cfg.scopeWorks).get(idx) || []) : [];
    if (inScopeSingle && sec.length > 0) {
      ruleSummary = `已启用${cfg.scopeMode === 'home_plus_all' ? '🏠主场' : '🎯仅扫'}单名直触：本体免辅助词直接触发（原规则：${ruleSummary}）`;
    }
    if (isSkin || isMidDotSkin) {
      ruleSummary += `；皮肤条目（始终保留严格 AND${parenTag ? `，防刷屏开启时需正文点名「${parenTag}」` : ''}）`;
    }
    if (cs || ww) {
      ruleSummary += `；高级限制：${[cs ? '区分大小写' : '', ww ? '整词匹配' : ''].filter(Boolean).join(' + ')}`;
    }
    return {
      idx,
      name,
      keys,
      sec,
      directPassKeys,
      scopeExtraKeys,
      inScopeSingle,
      isSkin: isSkin || isMidDotSkin,
      isWorkDisambig,
      parenTag,
      caseSensitive: cs,
      matchWholeWords: ww,
      content,
      ruleSummary,
    };
  }

  const DANBOORU_SKIP_WARN_KEY = 'st_fanwork_danbooru_skip_warn_v1';

  function extractDanbooruCharTag(nameStr, keys, content) {
    const c = String(content || '');
    if (c) {
      // 优先匹配云端分片包标准格式："角色的tag是amiya_(arknights)" / "角色tag：xxx" / "英文Tag: xxx"
      const mShi = c.match(/角色的\s*tag\s*(?:是|为|[:：])\s*([a-z0-9_:\-/!&.'()]+)/i);
      if (mShi && mShi[1]) return mShi[1].trim().replace(/[，。,]+$/, '').toLowerCase();
      const mLine = c.match(/(?:英文|角色)?(?:Tag|tag|标签)\s*(?:是|为|[:：])\s*([a-z0-9_:\-/!&.'() ]{2,80})/);
      if (mLine && mLine[1]) {
        const firstTok = mLine[1].split(/[,，。]/)[0].trim();
        if (firstTok && /[a-z]/i.test(firstTok)) return firstTok.replace(/\s+/g, '_').toLowerCase();
      }
    }
    const s = String(nameStr || '').trim();
    const mName = s.match(/\(([a-z0-9_:\-/!&.]+(?:\s*\([^)]*\))?)\)\s*$/i);
    if (mName && mName[1]) return mName[1].trim().replace(/\s+/g, '_').toLowerCase();
    if (Array.isArray(keys)) {
      for (const k of keys) {
        const ks = String(k || '').trim();
        if (/^[a-z0-9_:\-/!&.'()]+$/i.test(ks) && ks.includes('_')) return ks.toLowerCase();
      }
      for (const k of keys) {
        const ks = String(k || '').trim();
        if (/^[a-z][a-z0-9_\- ]{2,48}$/i.test(ks)) return ks.replace(/\s+/g, '_').toLowerCase();
      }
    }
    return '';
  }

  function buildDanbooruTagUrl(tag) {
    const t = String(tag || '').trim();
    if (!t) return '';
    return `https://danbooru.donmai.us/posts?tags=${encodeURIComponent(t)}`;
  }

  function isDanbooruWarnSkipped() {
    try { return topWin.localStorage.getItem(DANBOORU_SKIP_WARN_KEY) === '1'; } catch { return false; }
  }

  function openExternalDanbooruUrl(url) {
    if (!url) return false;
    let opened = false;
    try {
      const w = topWin.open(url, '_blank', 'noopener,noreferrer');
      if (w) opened = true;
    } catch {}
    if (!opened) {
      try {
        const a = topDoc.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.style.display = 'none';
        topDoc.body.appendChild(a);
        a.click();
        setTimeout(() => { try { a.remove(); } catch {} }, 300);
        opened = true;
      } catch {}
    }
    return opened;
  }

  function openDanbooruConfirmDialog(url, tag) {
    const old = topDoc.getElementById('fg_danbooru_confirm_mask');
    if (old) old.remove();
    const mask = topDoc.createElement('div');
    mask.id = 'fg_danbooru_confirm_mask';
    mask.style.cssText = 'position:fixed;inset:0;z-index:2147483640;background:rgba(15,23,42,.58);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;';
    mask.innerHTML = `
      <div style="width:min(420px,100%);background:#fff;color:#0f172a;border-radius:14px;padding:16px;box-shadow:0 16px 40px rgba(0,0,0,.28);font-family:inherit;line-height:1.5;box-sizing:border-box;">
        <div style="font-size:15px;font-weight:700;margin-bottom:8px;">🔗 即将跳转至 Danbooru 官方标签页</div>
        <div style="font-size:12.5px;color:#475569;margin-bottom:8px;">此按钮为纯明文官方外链（不产生任何后台请求、不携带来源页信息）。原站可能包含 NSFW 内容，且部分网络环境需科学上网。</div>
        <div style="font-size:11.5px;font-family:ui-monospace,Consolas,monospace;background:var(--fg-card-soft);border:1px solid var(--fg-border);border-radius:8px;padding:8px 10px;word-break:break-all;color:#334155;margin-bottom:10px;user-select:all;">${escapeHtml(url)}</div>
        <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:#334155;cursor:pointer;margin-bottom:12px;">
          <input type="checkbox" id="fg_db_skip_chk" style="width:15px;height:15px;cursor:pointer;"/>
          <span>下次不再提醒（以后点击直接跳转）</span>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
          <button type="button" id="fg_db_cancel_btn" style="padding:6px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;font-size:12.5px;cursor:pointer;">取消</button>
          <button type="button" id="fg_db_copy_btn" style="padding:6px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;font-size:12.5px;cursor:pointer;">📋 复制链接</button>
          <a id="fg_db_go_link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="padding:6px 14px;border-radius:8px;background:#0f172a;color:#fff;font-size:12.5px;font-weight:600;text-decoration:none;display:inline-flex;align-items:center;cursor:pointer;">继续前往 D站 ↗</a>
        </div>
      </div>`;
    (typeof getOverlayMountRoot === 'function' ? getOverlayMountRoot() : (topDoc.documentElement || topDoc.body)).appendChild(mask);
    const close = () => { try { mask.remove(); } catch {} };
    mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
    mask.querySelector('#fg_db_cancel_btn')?.addEventListener('click', close);
    mask.querySelector('#fg_db_copy_btn')?.addEventListener('click', async () => {
      try {
        if (topWin.navigator && topWin.navigator.clipboard) await topWin.navigator.clipboard.writeText(url);
        if (typeof showToast === 'function') showToast('已复制 D站链接');
      } catch {
        if (typeof showToast === 'function') showToast('请长按上方链接框手动复制');
      }
    });
    mask.querySelector('#fg_db_go_link')?.addEventListener('click', (ev) => {
      const chk = mask.querySelector('#fg_db_skip_chk');
      if (chk && chk.checked) {
        try { topWin.localStorage.setItem(DANBOORU_SKIP_WARN_KEY, '1'); } catch {}
      }
      // 在 Tauri / Android WebView 下直接 window.open 更稳；若被拦截则保留 <a> 默认行为
      try {
        const w = topWin.open(url, '_blank', 'noopener,noreferrer');
        if (w) ev.preventDefault();
      } catch {}
      setTimeout(close, 350);
    });
  }

  function buildTriggerDetailHTML(info, matchedKeys = null) {
    if (!info) return '';
    const mkSet = new Set((matchedKeys || []).map((k) => String(k).toLowerCase()));
    const dpSet = new Set((info.directPassKeys || []).map((k) => String(k).toLowerCase()));
    const renderKeyBadges = (arr, highlightMatched) => {
      if (!arr || arr.length === 0) return '<span class="fg-muted">无</span>';
      return arr.map((k) => {
        const kl = String(k).toLowerCase();
        const isDirect = highlightMatched && dpSet.has(kl);
        const isHit = highlightMatched && mkSet.has(kl);
        const cls = (isHit || isDirect) ? 'fg-kw-badge direct' : 'fg-kw-badge';
        const prefix = isHit ? '✓ ' : (isDirect ? '★ ' : '');
        return `<span class="${cls}">${prefix}${escapeHtml(k)}</span>`;
      }).join('');
    };
    return `
      <div class="fg-kw-drawer-sec"><strong>触发规则：</strong><span class="fg-muted">${escapeHtml(info.ruleSummary)}</span></div>
      ${matchedKeys && matchedKeys.length > 0 ? `<div class="fg-kw-drawer-sec"><strong>本次命中词：</strong>${renderKeyBadges(matchedKeys, true)}</div>` : ''}
      <div class="fg-kw-drawer-sec"><strong>全部主触发词（${info.keys.length}）：</strong>${renderKeyBadges(info.keys, true)}</div>
      ${info.scopeExtraKeys && info.scopeExtraKeys.length > 0 ? `<div class="fg-kw-drawer-sec"><strong>${cfg.scopeMode === 'home_plus_all' ? '🏠 主场' : '🎯 仅扫'}限定简称（${info.scopeExtraKeys.length}，仅当前模式生效）：</strong>${renderKeyBadges(info.scopeExtraKeys, true)}</div>` : ''}
      <div class="fg-kw-drawer-sec"><strong>全部辅助条件词（${info.sec.length}）：</strong>${renderKeyBadges(info.sec, false)}</div>
      ${(() => {
        const dbTag = extractDanbooruCharTag(info.name, info.keys, info.content);
        const dbUrl = buildDanbooruTagUrl(dbTag);
        return dbUrl ? `<div class="fg-kw-drawer-sec"><strong>D站原站参考：</strong><a class="fg-btn sm sec fg-danbooru-link" href="${escapeHtml(dbUrl)}" target="_blank" rel="noopener noreferrer" data-dbtag="${escapeHtml(dbTag)}" style="text-decoration:none;display:inline-flex;align-items:center;gap:4px;">🔗 查看 ${escapeHtml(dbTag)} ↗</a></div>` : '';
      })()}
      <div class="fg-kw-drawer-sec"><strong>写入世界书内容：</strong><pre>${escapeHtml(info.content)}</pre></div>
    `;
  }

  function scanTextForMatches(text) {
    if (!text || records.length === 0) return [];
    ensureMainBigramIndex();
    const __scT0 = performance.now();
    const textLower = text.toLowerCase();
    const scopeSet = cfg.scopeWorks.length > 0 ? new Set(cfg.scopeWorks) : null;
    const scopeCnSet = new Set((cfg.scopeWorks || []).map((w) => ((workByTag.get(w) || {}).cnLabel || '').replace(/（.*?）/g, '').trim().toLowerCase()).filter(Boolean));
    const scopeMode = cfg.scopeMode === 'home_plus_all' ? 'home_plus_all' : 'only';
    const scopeSingle = Boolean(scopeSet && cfg.scopeSingleTrigger !== false);
    const scopeExtraMap = scopeSingle ? getScopeExtraMap(cfg.scopeWorks) : null;
    const blockedSet = cfg.blockedIds.length > 0 ? new Set(cfg.blockedIds) : null;

    if (scanStamp.length !== records.length) scanStamp = new Uint32Array(records.length);
    scanEpoch++;
    if (scanEpoch >= 0xfffffff0) { scanStamp.fill(0); scanEpoch = 1; }
    const epoch = scanEpoch;
    const candidates = [];

    for (let s = 0; s < shortList.length; s++) {
      const idx = shortList[s];
      if (scanStamp[idx] !== epoch) {
        scanStamp[idx] = epoch;
        candidates.push(idx);
      }
    }

    const seenTextBg = new Set();
    const len = textLower.length;
    for (let i = 0; i < len - 1; i++) {
      const bg = textLower.slice(i, i + 2);
      if (seenTextBg.has(bg)) continue;
      seenTextBg.add(bg);
      const bucket = bigramMap.get(bg);
      if (bucket) {
        for (let b = 0; b < bucket.length; b++) {
          const idx = bucket[b];
          if (scanStamp[idx] !== epoch) {
            scanStamp[idx] = epoch;
            candidates.push(idx);
          }
        }
      }
    }

    if (scopeExtraMap && scopeExtraMap.size > 0) {
      for (const [eIdx, exArr] of scopeExtraMap.entries()) {
        if (scanStamp[eIdx] !== epoch) {
          for (let x = 0; x < exArr.length; x++) {
            if (textLower.includes(String(exArr[x]).toLowerCase())) {
              scanStamp[eIdx] = epoch;
              candidates.push(eIdx);
              break;
            }
          }
        }
      }
    }
    perfStats.lastScanCandidates = candidates.length;
    const hits = [];
    for (let c = 0; c < candidates.length; c++) {
      const idx = candidates[c];
      const inScope = Boolean(scopeSet && scopeSet.has(recordWorkTag[idx]));
      if (scopeSet && scopeMode === 'only' && !inScope) continue;
      if (blockedSet && blockedSet.has(recordIds[idx])) continue;

      const rec = records[idx];
      const name = rec[0];
      const keys = rec[1];
      const sec = rec[2];
      const flags = rec[4] || 0;
      const volIdx = rec[5] || 0;
      const cs = Boolean(flags & 1);
      const ww = Boolean(flags & 2);

      const matchedKeys = [];
      let viaScopeAlias = false;
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j];
        if (matchSingleKey(k, text, textLower, cs, ww)) {
          matchedKeys.push(k);
        }
      }
      if (scopeExtraMap && inScope) {
        const exArr = scopeExtraMap.get(idx);
        if (exArr) {
          for (let x = 0; x < exArr.length; x++) {
            const ek = exArr[x];
            if (matchSingleKey(ek, text, textLower, cs, ww)) {
              if (!matchedKeys.includes(ek)) matchedKeys.push(ek);
              viaScopeAlias = true;
            }
          }
        }
      }
      if (matchedKeys.length === 0) continue;

      let viaScopeSingle = false;
      if (Array.isArray(sec) && sec.length > 0) {
        const isBaseChar = !name.includes('（') && !name.includes('(');
        let secHit = isBaseChar && matchedKeys.some((mk) => uniqueBaseFullNames.has(String(mk).trim().toLowerCase()));
        if (!secHit && scopeSingle && inScope) {
          const mParenS = name.match(/[（(]([^）)]+)[）)]/);
          const parenTagS = mParenS && mParenS[1] ? mParenS[1].trim().toLowerCase() : '';
          const wtCleanS = String(recordWorkTag[idx] || '').replace(/_/g, ' ').toLowerCase();
          const isWorkDisambigS = Boolean(parenTagS && !RE_SKIN_PAREN_GLOBAL.test(parenTagS) && (scopeCnSet.has(parenTagS) || (wtCleanS && parenTagS === wtCleanS)));
          const midIdxS = name.indexOf('·'); const midPreS = midIdxS > 0 ? name.slice(0, midIdxS).trim() : ''; const midDotTailS = midIdxS > 0 ? name.slice(midIdxS + 1) : ''; const midDotSkinS = Boolean(midDotTailS && (RE_SKIN_PAREN_GLOBAL.test(midDotTailS) || /(?:装|服|礼|裙|形态|模式|皮肤|祭|版|Ver|\d{4})$/i.test(midDotTailS) || (keys.includes(midPreS) && !keys.includes(name))));
          if (!midDotSkinS && (!mParenS || isWorkDisambigS)) { secHit = true; viaScopeSingle = true; }
        }
        if (!secHit) {
          for (let s = 0; s < sec.length; s++) {
            if (matchSingleKey(sec[s], text, textLower, cs, ww)) {
              secHit = true;
              break;
            }
          }
        }
        if (!secHit) continue;
      }

      hits.push({
        idx,
        cid: recordIds[idx],
        inScope,
        viaScopeSingle: viaScopeSingle || viaScopeAlias,
        viaScopeAlias,
        name,
        matchedKeys,
        wtag: recordWorkTag[idx] || '',
        volName: (packMeta && packMeta.volumes[volIdx]) || '',
        pinned: false,
      });
    }

    // 1) 长词吞噬短子串去重
    const allMatchedKeys = Array.from(
      new Set(hits.flatMap((h) => h.matchedKeys.map((k) => k.toLowerCase())))
    ).sort((a, b) => b.length - a.length);

    const keyHasStandaloneOccurrence = new Map();
    for (const k of allMatchedKeys) {
      const longerParents = allMatchedKeys.filter((lk) => lk.length > k.length && lk.includes(k));
      if (longerParents.length === 0) {
        keyHasStandaloneOccurrence.set(k, true);
        continue;
      }
      let stripped = textLower;
      for (const lp of longerParents) {
        stripped = stripped.split(lp).join(' ');
      }
      keyHasStandaloneOccurrence.set(k, stripped.includes(k));
    }

    const filteredHits = [];
    for (const h of hits) {
      const validKeys = h.matchedKeys.filter((k) => keyHasStandaloneOccurrence.get(k.toLowerCase()));
      if (validKeys.length === 0) continue;
      const recSec = (records[h.idx] && records[h.idx][2]) || [];
      const secLowerSet = new Set(recSec.map((s) => String(s).toLowerCase()));
      const mParen = h.name.match(/[（(]([^）)]+)[）)]/);
      const parenTag = mParen && mParen[1] ? mParen[1].trim().toLowerCase() : '';
      const topWorkSec = new Set(recSec.slice(0, 2).map((s) => String(s).toLowerCase()));
      const isWorkDisambig = Boolean(parenTag && topWorkSec.has(parenTag) && !RE_SKIN_PAREN_GLOBAL.test(parenTag));
      const isSkin = Boolean(mParen && !isWorkDisambig);
      let skinExplicit = false;
      if (isSkin && parenTag.length >= 2 && textLower.includes(parenTag)) {
        skinExplicit = true;
      }
      filteredHits.push({
        ...h,
        matchedKeys: validKeys,
        isSkin,
        skinExplicit,
        maxKeyLen: Math.max(...validKeys.map((k) => k.length)),
      });
    }

    filteredHits.sort((a, b) => {
      const pa = a.skinExplicit ? 0 : (!a.isSkin ? 1 : 2);
      const pb = b.skinExplicit ? 0 : (!b.isSkin ? 1 : 2);
      const sa = a.inScope ? 0 : 1, sb = b.inScope ? 0 : 1;
      return sa - sb || pa - pb || b.maxKeyLen - a.maxKeyLen || a.idx - b.idx;
    });

    if (cfg.smartSkinFilter) {
      const baseMatchedPrimary = new Set();
      for (const h of filteredHits) {
        if (!h.isSkin) {
          for (const k of h.matchedKeys) baseMatchedPrimary.add(k.toLowerCase());
        }
      }
      const smartOut = filteredHits.filter((h) => {
        if (!h.isSkin || h.skinExplicit) return true;
        return !h.matchedKeys.every((k) => baseMatchedPrimary.has(k.toLowerCase()));
      });
      perfStats.lastScanMs = Number((performance.now() - __scT0).toFixed(2));
      return smartOut;
    }

    perfStats.lastScanMs = Number((performance.now() - __scT0).toFixed(2));
    return filteredHits;
  }

  function scanBlockedHitsInText(text) {
    if (!text || !Array.isArray(cfg.blockedIds) || cfg.blockedIds.length === 0 || records.length === 0) return [];
    const textLower = text.toLowerCase();
    const out = [];
    for (const bid of cfg.blockedIds) {
      const idx = idToIdx.get(bid);
      if (idx === undefined || idx < 0 || idx >= records.length) continue;
      const rec = records[idx];
      const name = rec[0];
      const keys = rec[1] || [];
      const sec = rec[2] || [];
      const flags = rec[4] || 0;
      const cs = Boolean(flags & 1);
      const ww = Boolean(flags & 2);
      const matchedKeys = [];
      for (let j = 0; j < keys.length; j++) {
        if (matchSingleKey(keys[j], text, textLower, cs, ww)) matchedKeys.push(keys[j]);
      }
      if (matchedKeys.length === 0) continue;
      if (Array.isArray(sec) && sec.length > 0) {
        const isBaseChar = !name.includes('（') && !name.includes('(');
        let secHit = isBaseChar && matchedKeys.some((mk) => uniqueBaseFullNames.has(String(mk).trim().toLowerCase()));
        if (!secHit) {
          for (let s = 0; s < sec.length; s++) {
            if (matchSingleKey(sec[s], text, textLower, cs, ww)) { secHit = true; break; }
          }
        }
        if (!secHit) continue;
      }
      out.push({ cid: bid, idx, name, matchedKeys });
    }
    return out;
  }

  function snapshotBatchUndo(desc) {
    lastBatchUndo = {
      pinnedIds: [...(cfg.pinnedIds || [])],
      blockedIds: [...(cfg.blockedIds || [])],
      desc: desc || '上次操作',
    };
  }

  // -------------------- 读取最近楼层文本 --------------------
  function formatFloorLabel(floorIds) {
    if (!Array.isArray(floorIds) || floorIds.length === 0) return '无有效楼层';
    if (floorIds.length === 1) {
      return floorIds[0] === 0 ? '第 0 楼（开场白）' : `第 ${floorIds[0]} 楼`;
    }
    return `第 ${floorIds.join('、')} 楼`;
  }

  async function getRecentChatPayload(depth, scanRole = 'assistant', skipGreeting = cfg.skipGreeting !== false) {
    const wantRole = scanRole === 'all' ? 'all' : 'assistant';
    const wantDepth = Math.max(1, Number(depth) || 1);
    const formatEntry = (id, role, text) => {
      const tag = role === 'assistant' ? 'AI输出' : (role === 'user' ? '玩家输入' : '系统');
      const floorHint = id === 0 ? '第0楼·开场白' : `第${id}楼`;
      return `[${floorHint} · ${tag}]\n${text}`;
    };

    const ctx = getSTContext();
    const ctxChat = (ctx && Array.isArray(ctx.chat)) ? ctx.chat : null;
    const ctxLastId = (ctxChat && ctxChat.length > 0) ? (ctxChat.length - 1) : -1;

    let apiLastId = -1;
    try {
      if (typeof getLastMessageId === 'function') {
        const lid = Number(getLastMessageId());
        if (Number.isInteger(lid) && lid >= 0) apiLastId = lid;
      }
    } catch {}

    // 永远取 getLastMessageId() 与 ctx.chat 末尾的最大值，避免过期 0 值把扫描钉死在第一楼
    const lastId = Math.max(apiLastId, ctxLastId);
    const shouldSkipZero = Boolean(skipGreeting && lastId > 0);
    let skippedGreeting = false;

    // 尝试 1：酒馆助手 getChatMessages（严格按 message_id 升序排列后再取末尾）
    try {
      if (typeof getChatMessages === 'function') {
        let msgs = [];
        if (lastId >= 0) {
          const minStart = shouldSkipZero ? 1 : 0;
          let endId = lastId;
          let step = wantRole === 'assistant' ? Math.max(wantDepth * 4 + 4, 16) : wantDepth + 6;
          const collected = [];
          for (let round = 0; round < 6 && endId >= minStart; round++) {
            const startId = Math.max(minStart, endId - step + 1);
            const batch = await getChatMessages(`${startId}-${endId}`, {
              role: wantRole,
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
          msgs = await getChatMessages(-1, { role: wantRole, hide_state: 'unhidden' });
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
            if (wantRole === 'assistant' && m.role && m.role !== 'assistant') continue;
            normalized.push({ id: safeId, role: m.role || 'assistant', text: m.message });
          }
          // 强制升序，彻底杜绝倒序返回时 .slice(-depth) 误取最旧楼层（第0/1楼）
          normalized.sort((a, b) => a.id - b.id);
          const picked = normalized.slice(-wantDepth);
          const maxPickedId = picked.length > 0 ? picked[picked.length - 1].id : -1;

          // 如果 ctx.chat 存在更新的有效楼层而 getChatMessages 返回落后，继续走 ctx.chat 兜底
          let ctxHasNewer = false;
          if (ctxChat && ctxLastId > maxPickedId) {
            for (let i = ctxLastId; i > Math.max(maxPickedId, shouldSkipZero ? 0 : -1); i--) {
              const cm = ctxChat[i];
              if (!cm || cm.is_system || typeof cm.mes !== 'string' || !cm.mes.trim()) continue;
              const crole = cm.is_user ? 'user' : 'assistant';
              if (wantRole === 'assistant' && crole !== 'assistant') continue;
              ctxHasNewer = true;
              break;
            }
          }

          if (picked.length > 0 && !ctxHasNewer) {
            return {
              msgCount: picked.length,
              floorIds: picked.map((m) => m.id),
              totalFloors: lastId >= 0 ? lastId + 1 : picked.length,
              skippedGreeting,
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
        const picked = [];
        for (let i = ctxChat.length - 1; i >= 0 && picked.length < wantDepth; i--) {
          if (shouldSkipZero && i === 0) {
            skippedGreeting = true;
            continue;
          }
          const m = ctxChat[i];
          if (!m || m.is_system || typeof m.mes !== 'string' || !m.mes.trim()) continue;
          const role = m.is_user ? 'user' : 'assistant';
          if (wantRole === 'assistant' && role !== 'assistant') continue;
          picked.unshift({ id: i, role, mes: m.mes });
        }
        if (picked.length > 0) {
          return {
            msgCount: picked.length,
            floorIds: picked.map((m) => m.id),
            totalFloors: ctxChat.length,
            skippedGreeting,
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
      rawText: '',
      labeledText: '',
    };
  }

  function getSTContext() {
    try {
      if (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function') {
        return SillyTavern.getContext();
      }
    } catch {}
    try {
      if (topWin.SillyTavern && typeof topWin.SillyTavern.getContext === 'function') {
        return topWin.SillyTavern.getContext();
      }
    } catch {}
    return null;
  }

  // -------------------- 写入固定绿灯中转世界书 --------------------
  function buildRelayWorldbookEntries(items, outfitItems = [], contentMap = null, outfitContentMap = null, eggOverride = undefined) {
    const nowStr = new Date().toLocaleTimeString();
    const statusText = [
      `【同人图鉴·动态绿灯中转书 ${SCRIPT_VERSION}】由酒馆助手脚本自动维护。`,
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
          type: item.pinned ? 'constant' : 'selective',
          keys: greenKeys,
          keys_secondary: { logic: 'and_any', keys: [] },
          scan_depth: 'same_as_global',
        },
        position: { type: 'before_character_definition', role: 'system', depth: 4, order: 100 + uid },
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
          type: oItem.pinned ? 'constant' : 'selective',
          keys: greenKeys,
          keys_secondary: { logic: 'and_any', keys: [] },
          scan_depth: 'same_as_global',
        },
        position: { type: 'before_character_definition', role: 'system', depth: 4, order: 200 + uid },
        content: (outfitContentMap && outfitContentMap.get(oItem.idx)) || oRec[3] || '',
        probability: 100,
        recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
        effect: { sticky: null, cooldown: null, delay: null },
      });
    });

    const eggTarget = (eggOverride !== undefined)
      ? eggOverride
      : (typeof eggActiveCurrent !== 'undefined' ? eggActiveCurrent : null);
    if (typeof eggCfg !== 'undefined' && eggCfg.enabled && eggTarget) {
      const eggUid = items.length + (outfitItems || []).length + 1;
      entries.push({
        uid: eggUid,
        name: `[彩蛋] ${eggTarget.title}`,
        enabled: true,
        strategy: {
          type: 'constant',
          keys: ['__同人图鉴_生图彩蛋__'],
          keys_secondary: { logic: 'and_any', keys: [] },
          scan_depth: 'same_as_global',
        },
        position: { type: 'before_character_definition', role: 'system', depth: 4, order: 300 + eggUid },
        content: buildEggWorldbookContent(eggTarget),
        probability: 100,
        recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
        effect: { sticky: null, cooldown: null, delay: null },
      });
    }

    return entries;
  }

  async function writeRelayWorldbook(entries) {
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
    if (typeof createOrReplaceWorldbook === 'function') {
      await createOrReplaceWorldbook(RELAY_BOOK_NAME, entries, { render: 'none' });
      return;
    }
    const existing = typeof getWorldbookNames === 'function' ? getWorldbookNames() : [];
    if (existing.includes(RELAY_BOOK_NAME) && typeof replaceWorldbook === 'function') {
      await replaceWorldbook(RELAY_BOOK_NAME, entries, { render: 'none' });
    } else if (typeof createWorldbook === 'function') {
      await createWorldbook(RELAY_BOOK_NAME, entries);
    } else {
      throw new Error('未检测到酒馆助手世界书 API');
    }
  }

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

  function applySelectionContainer(container, bookName, activeUids, autoSelectBook, disabledUids = [0], forceUids = []) {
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
    const forceSet = new Set((forceUids || []).map((x) => String(x)));
    const nextMap = {};
    for (const du of disabledUids) nextMap[String(du)] = false;
    for (const uid of activeUids) nextMap[String(uid)] = forceSet.has(String(uid)) ? 'force' : true;

    // 2) 同时写 savedEntrySelections（主数据源，防止 recalculateEffectiveWorldBooks 把我们的勾选覆盖掉）与 worldEntrySelections（生图实时读取表）
    for (const entKey of ['savedEntrySelections', 'worldEntrySelections']) {
      if (!container[entKey] || typeof container[entKey] !== 'object') {
        container[entKey] = {};
      }
      container[entKey][bookName] = { ...nextMap };
    }
    return true;
  }

  // -------------------- 借用智绘姬正则管道清洗正文 --------------------
  let chatu8RegexCooldownUntil = 0;
  const CHATU8_REGEX_COOLDOWN_MS = 30000;
  function resetChatu8RegexCircuit() {
    chatu8RegexCooldownUntil = 0;
  }
  async function cleanViaChatu8Regex(raw) {
    const text = String(raw || '');
    if (!text.trim() || !cfg.useChatu8Regex || Date.now() < chatu8RegexCooldownUntil) return { text, used: false };
    let stCtx = null;
    try { stCtx = getSTContext(); } catch { stCtx = null; }
    const es = stCtx && stCtx.eventSource;
    const ext = stCtx && stCtx.extensionSettings;
    const chKey = ext ? Object.keys(ext).find((k) => k === 'st-chatu8' || k === 'chatu8' || k === 'st_chatu8') : '';
    const ch = chKey ? ext[chKey] : null;
    if (!ch || !es || typeof es.emit !== 'function' || typeof es.on !== 'function') {
      return { text, used: false };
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
        const finish = (val, timedOut) => {
          if (done) return;
          done = true;
          try { es.removeListener && es.removeListener(RES, onRes); } catch {}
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
          es.on(RES, onRes);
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
    const mode = (dnaConf && ['global', 'card', 'chat'].includes(dnaConf.followMode)) ? dnaConf.followMode : 'chat';
    if (mode === 'global') return '__shared__';
    let base = '__no_card__';
    if (ctx && ctx.groupId) {
      const g = (ctx.groups || []).find((x) => x && x.id === ctx.groupId);
      base = 'group:' + (g && g.name ? g.name : ctx.groupId);
    } else if (ctx && Array.isArray(ctx.characters)) {
      const ch = ctx.characters[ctx.characterId];
      if (ch && ch.avatar) base = ch.avatar;
      else if (ch && ch.name) base = 'char:' + ch.name;
    }
    if (mode !== 'chat' || base === '__shared__') return base;
    let chat = '';
    try {
      if (ctx && typeof ctx.chatId === 'string' && ctx.chatId) chat = ctx.chatId;
      else if (ctx && typeof ctx.getCurrentChatId === 'function') chat = String(ctx.getCurrentChatId() || '');
      else if (ctx && ctx.groupId) {
        const g = (ctx.groups || []).find((x) => x && x.id === ctx.groupId);
        if (g && g.chat_id) chat = String(g.chat_id);
      } else if (ctx && Array.isArray(ctx.characters)) {
        const ch = ctx.characters[ctx.characterId];
        if (ch && typeof ch.chat === 'string' && ch.chat) chat = ch.chat;
      }
      if (!chat && ctx && ctx.chat_metadata && ctx.chat_metadata.chat_id) chat = String(ctx.chat_metadata.chat_id);
    } catch {}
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
    const prevEntries = Array.isArray(cur.entries) ? cur.entries.filter((x) => typeof x === 'string' && x) : [];
    const keptOther = prevEntries.filter((x) => !x.startsWith(prefix));
    let books = Array.isArray(cur.books) ? cur.books.filter((x) => typeof x === 'string' && x) : [];
    if (!books.length && typeof cur.book === 'string' && cur.book) books = [cur.book];
    // 关键保护：若用户此前未手动选书（books 为空，DNA 默认跟随角色卡主世界书），
    // 追加中转世界书前必须把角色卡/聊天主世界书及已有勾选条目所属世界书一并纳入 books，防止 DNA 停止读取角色卡主世界书！
    if (!books.length) {
      try {
        const chatWb = ctx && ctx.chatMetadata && typeof ctx.chatMetadata.world_info === 'string' ? ctx.chatMetadata.world_info.trim() : '';
        const ch = (ctx && Array.isArray(ctx.characters)) ? ctx.characters[ctx.characterId] : null;
        const cardWb = ch && ch.data && ch.data.extensions && typeof ch.data.extensions.world === 'string' ? ch.data.extensions.world.trim() : '';
        const primaryWb = chatWb || cardWb;
        if (primaryWb && !books.includes(primaryWb)) books.push(primaryWb);
      } catch {}
      for (const ent of keptOther) {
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
    conf.sendSel[cKey] = {
      books,
      focus,
      entries: [...keptOther, ...nextRelayEntries],
    };
    return { key: dnaFound.key, count: nextRelayEntries.length, cardKey: cKey };
  }

  function syncChatu8Whitelist(entries) {
    const ctx = getSTContext();
    const found = findChatu8Config(ctx);
    const activeEntries = entries.filter((e) => e && e.enabled && !(e.name && e.name.includes('【状态】')));
    const activeUids = activeEntries.map((e) => e.uid);
    const forceUids = activeEntries
      .filter((e) => (e.name && (e.name.startsWith('[手动]') || e.name.startsWith('[服饰·手动]'))) || (e.strategy && e.strategy.type === 'constant'))
      .map((e) => e.uid);
    const disabledUids = entries
      .filter((e) => e && (!e.enabled || (e.name && e.name.includes('【状态】'))))
      .map((e) => e.uid);

    const msgs = [];
    if (found) {
      const targets = [];
      if (found.conf.worldBookConfig) {
        applySelectionContainer(found.conf.worldBookConfig, RELAY_BOOK_NAME, activeUids, cfg.autoSelectBook, disabledUids, forceUids);
        targets.push('世界书');
      }
      if (cfg.syncKnowledgeBase && found.conf.knowledgeBaseConfig) {
        applySelectionContainer(
          found.conf.knowledgeBaseConfig,
          RELAY_BOOK_NAME,
          activeUids,
          cfg.autoSelectBook && Boolean(found.conf.knowledgeBaseConfig.enabled),
          disabledUids,
          forceUids,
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
    try {
      if (typeof ctx.saveSettingsDebounced === 'function') ctx.saveSettingsDebounced();
      else if (typeof builtin !== 'undefined' && typeof builtin.saveSettings === 'function') builtin.saveSettings();
    } catch {}
    return msgs.join(' + ');
  }

  // -------------------- Toast --------------------
  const TOAST_ID = `${SCRIPT_ID}_toast`;
  function showToast(text, isError = false) {
    if (!cfg.showToast && !isError) return;
    const el = topDoc.getElementById(TOAST_ID);
    if (!el) return;
    el.textContent = text;
    el.className = isError ? 'fg-toast err show' : 'fg-toast show';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), isError ? 3800 : 2300);
  }

  // -------------------- 主同步流程 --------------------
  async function runSync(force = false, reason = '手动扫描') {
    if (syncing) {
      pendingResync = true;
      pendingReason = reason;
      if (force) pendingForce = true;
      return;
    }
    if (!cfg.enabled && !force) return;
    if (records.length === 0 && !force) {
      updatePanelUI();
      return;
    }

    if (force) resetChatu8RegexCircuit();
    syncing = true;
    const myChatEpoch = chatSessionEpoch;
    const t0 = Date.now();
    try {
      const merged = [];
      const seenIdx = new Set();

      for (const pid of cfg.pinnedIds) {
        const pIdx = idToIdx.get(pid);
        if (pIdx !== undefined && pIdx >= 0 && pIdx < records.length && !seenIdx.has(pIdx)) {
          const rec = records[pIdx];
          seenIdx.add(pIdx);
          merged.push({
            idx: pIdx,
            cid: pid,
            name: rec[0],
            matchedKeys: rec[1] || [rec[0]],
            wtag: recordWorkTag[pIdx] || '',
            volName: (packMeta && packMeta.volumes[rec[5] || 0]) || '',
            pinned: true,
          });
        }
      }

      let msgCount = 0;
      let floorIds = [];
      let skippedGreeting = false;
      let rawLen = 0;
      let cleanLen = 0;
      let preview = '';
      lastBlockedFloorHits = [];

      if (cfg.enabled) {
        const payload = await getRecentChatPayload(cfg.scanDepth, cfg.scanRole, cfg.skipGreeting !== false);
        msgCount = payload.msgCount;
        floorIds = Array.isArray(payload.floorIds) ? payload.floorIds : [];
        skippedGreeting = Boolean(payload.skippedGreeting);
        rawLen = payload.rawText.length;
        const rxRes = await cleanViaChatu8Regex(payload.rawText);
        const rxLabeled = rxRes.used ? (await cleanViaChatu8Regex(payload.labeledText || payload.rawText)).text : (payload.labeledText || payload.rawText);
        const scanTarget = cfg.cleanText ? cleanTavernText(rxRes.text) : rxRes.text;
        const fullLabeled = cfg.cleanText ? cleanTavernText(rxLabeled) : rxLabeled;
        var regexModeTag = rxRes.used ? (cfg.cleanText ? '智绘姬正则 + 本地清洗' : '纯智绘姬正则') : (cfg.cleanText ? '本地清洗' : '原文未洗');
        cleanLen = scanTarget.length;
        preview = fullLabeled;

        const autoHits = await scanTextForMatchesAsync(scanTarget);
        lastBlockedFloorHits = scanBlockedHitsInText(scanTarget);
        let autoCount = 0;
        for (const h of autoHits) {
          if (seenIdx.has(h.idx)) continue;
          if (autoCount >= cfg.maxEntries) break;
          seenIdx.add(h.idx);
          merged.push(h);
          autoCount++;
        }
      }

      const mergedOutfits = [];
      const seenOIdx = new Set();
      if (cfg.enableOutfits && outfits.length > 0) {
        for (const oid of (cfg.pinnedOutfitIds || [])) {
          const oIdx = outfitIdToIdx.get(oid);
          if (oIdx !== undefined && oIdx >= 0 && oIdx < outfits.length && !seenOIdx.has(oIdx)) {
            const o = outfits[oIdx];
            seenOIdx.add(oIdx);
            mergedOutfits.push({
              idx: oIdx,
              oid,
              name: o[0],
              matchedKeys: o[1] || [o[0]],
              wtag: o[5] || '',
              cat: o[6] || '专属服饰',
              workCn: o[7] || o[5] || '',
              pinned: true,
            });
          }
        }
        if (cfg.enabled && cfg.outfitAutoTrigger && preview) {
          const oHits = scanTextForOutfits(preview);
          let oAuto = 0;
          for (const oh of oHits) {
            if (seenOIdx.has(oh.idx)) continue;
            if (oAuto >= (cfg.maxOutfits || 6)) break;
            seenOIdx.add(oh.idx);
            mergedOutfits.push(oh);
            oAuto++;
          }
        }
      }

      const sigChars = merged.map((m) => `${m.idx}:${m.pinned ? 'P' : 'A'}:${m.matchedKeys.join(',')}`).join('|');
      const sigOutfits = mergedOutfits.map((m) => `O${m.idx}:${m.pinned ? 'P' : 'A'}`).join('|');
      const sigEgg = (typeof eggCfg !== 'undefined' && eggCfg.enabled)
        ? `E:${(typeof eggActiveCurrent !== 'undefined' && eggActiveCurrent && eggActiveCurrent.id) ? eggActiveCurrent.id : 'PENDING'}`
        : 'E:OFF';
      const sig = `${sigChars}||${sigOutfits}||${sigEgg}`;
      if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
      lastMatched = merged;
      lastMatchedOutfits = mergedOutfits;
      const nowStr = new Date().toLocaleTimeString();

      let chatu8SelectionStale = false;
      try {
        const stCtx = getSTContext();
        const chFound = findChatu8Config(stCtx);
        if (chFound && chFound.conf && chFound.conf.worldBookConfig) {
          const wbc = chFound.conf.worldBookConfig;
          const wbSel = wbc.worldBookSelections;
          const entSel = wbc.worldEntrySelections && wbc.worldEntrySelections[RELAY_BOOK_NAME];
          const hasBook = Array.isArray(wbSel) ? wbSel.includes(RELAY_BOOK_NAME) : Boolean(wbSel && wbSel[RELAY_BOOK_NAME]);
          const hasExpectedActive = (merged.length > 0 && cfg.sendChars !== false) || mergedOutfits.length > 0;
          if ((cfg.autoSelectBook && !hasBook) || !entSel || typeof entSel !== 'object' || (hasExpectedActive && Object.keys(entSel).length === 0)) chatu8SelectionStale = true;
        }
      } catch {}

      if (!force && !chatu8SelectionStale && sig === lastSyncSig) {
        lastDiag = {
          ...lastDiag,
          trigger: reason,
          time: nowStr,
          costMs: Date.now() - t0,
          msgCount,
          floorIds,
          skippedGreeting,
          regexMode: typeof regexModeTag === 'string' ? regexModeTag : '',
          rawLen,
          cleanLen,
          preview,
          skippedNoChange: true,
        };
        updatePanelUI();
        return;
      }

      const contentMap = await fetchCharContentsByIndices(merged.map((m) => m.idx));
      if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
      const outfitContentMap = mergedOutfits.length > 0 ? await fetchOutfitContentsByIndices(mergedOutfits.map((x) => x.idx)) : null;
          if (typeof ensureActiveEggForSync === 'function') await ensureActiveEggForSync(false);
          if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
          const sentEggSnap = (typeof eggCfg !== 'undefined' && eggCfg.enabled && typeof eggActiveCurrent !== 'undefined' && eggActiveCurrent && typeof eggCloneSnapshot === 'function')
            ? eggCloneSnapshot(eggActiveCurrent)
            : null;
          const entries = buildRelayWorldbookEntries(merged, mergedOutfits, contentMap, outfitContentMap, sentEggSnap);
          const sentEggEntry = sentEggSnap && Array.isArray(entries)
            ? entries.find((e) => e && e.strategy && Array.isArray(e.strategy.keys) && e.strategy.keys.includes('__同人图鉴_生图彩蛋__'))
            : null;
          const sentEggPayload = sentEggEntry && sentEggEntry.content
            ? sentEggEntry.content
            : (sentEggSnap ? buildEggWorldbookContent(sentEggSnap) : '');
      if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
      await writeRelayWorldbook(entries);
      if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
      try {
        if (sentEggSnap && sentEggPayload && typeof eggRecordSendHistory === 'function') {
          eggRecordSendHistory(sentEggSnap, sentEggPayload, reason);
        }
      } catch {}
      let realEntries = entries;
      try {
        if (typeof getWorldbook === 'function') {
          const fetched = await getWorldbook(RELAY_BOOK_NAME);
          if (Array.isArray(fetched) && fetched.length > 0) realEntries = fetched;
        }
      } catch {}
      if (isDestroyed || myChatEpoch !== chatSessionEpoch) return;
      const chatu8Msg = syncChatu8Whitelist(realEntries);
      const costMs = Date.now() - t0;

      lastSyncSig = sig;
      lastDiag = {
        trigger: reason,
        time: nowStr,
        costMs,
        msgCount,
        floorIds,
        skippedGreeting,
        regexMode: typeof regexModeTag === 'string' ? regexModeTag : '',
        rawLen,
        cleanLen,
        preview,
        worldbookStatus: `已写入 ${RELAY_BOOK_NAME}（${merged.length} 条绿灯）`,
        chatu8Status: chatu8Msg,
        skippedNoChange: false,
      };
      updatePanelUI();

      const floorLabel = formatFloorLabel(floorIds);
      const isQuietAuto = !force && (reason === '启动自动扫描' || reason === '切换聊天');
      if (merged.length > 0) {
        if (!isQuietAuto) {
          const names = merged.slice(0, 4).map((m) => m.name).join('、') + (merged.length > 4 ? ` 等${merged.length}人` : '');
          showToast(`🟢 ${floorLabel}命中（${costMs}ms）：${names}`);
        }
      } else if (force) {
        if (skippedGreeting && msgCount === 0) {
          showToast(`⚪ 已跳过第 0 楼开场白，等待 AI 新回复`);
        } else {
          showToast(`⚪ 已扫${floorLabel}（${costMs}ms），未命中角色`);
        }
      }
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      lastDiag = { ...lastDiag, trigger: reason, time: new Date().toLocaleTimeString(), costMs: Date.now() - t0, worldbookStatus: `写入异常：${msg}` };
      updatePanelUI();
      showToast(`🔴 同步异常：${msg}`, true);
    } finally {
      syncing = false;
      if (pendingResync) {
        const nextReason = pendingReason;
        const nextForce = pendingForce;
        pendingResync = false;
        pendingForce = false;
        scheduleSync(150, nextReason, nextForce);
      }
    }
  }

  function scheduleSync(delay = 250, reason = '自动触发', force = false) {
    if (force) scheduledForce = true;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      if (isDestroyed) { scheduledForce = false; return; }
      const nextForce = scheduledForce;
      scheduledForce = false;
      runSync(nextForce, reason);
    }, delay);
  }

  // -------------------- 云端一键下载与检查更新（适配 DC 仅发 60KB 脚本） --------------------
  function buildCloudCandidateUrls(url, preferFresh = false) {
    const clean = String(url || '').trim().split('?')[0];
    if (!clean) return [];
    const list = [];
    const mRaw = clean.match(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/(?:refs\/heads\/)?([^/]+)\/(.+)$/i);
    if (mRaw) {
      const [, owner, repo, branch, filePath] = mRaw;
      const cdn1 = `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`;
      const cdn2 = `https://fastly.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`;
      if (preferFresh) list.push(clean, cdn1, cdn2);
      else list.push(cdn1, cdn2, clean);
      return Array.from(new Set(list));
    }
    const mCdn = clean.match(/^https?:\/\/(?:cdn|fastly)\.jsdelivr\.net\/gh\/([^/]+)\/([^/@]+)@([^/]+)\/(.+)$/i);
    if (mCdn) {
      const [, owner, repo, branch, filePath] = mCdn;
      const raw = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
      const cdn1 = `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`;
      const cdn2 = `https://fastly.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`;
      if (preferFresh) list.push(raw, cdn1, cdn2);
      else list.push(cdn1, cdn2, raw);
      return Array.from(new Set(list));
    }
    const mBlob = clean.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i);
    if (mBlob) {
      const [, owner, repo, branch, filePath] = mBlob;
      const raw = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
      const cdn1 = `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`;
      const cdn2 = `https://fastly.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`;
      if (preferFresh) list.push(raw, cdn1, cdn2);
      else list.push(cdn1, cdn2, raw);
      return Array.from(new Set(list));
    }
    list.push(clean);
    return list;
  }

  function resolveRelativeUrl(baseUrl, relOrAbs) {
    try {
      return new URL(String(relOrAbs || '').trim(), String(baseUrl || '').split('?')[0]).href;
    } catch {
      if (/^https?:\/\//i.test(relOrAbs)) return relOrAbs;
      return String(baseUrl || '').split('?')[0].replace(/[^/]+$/, '') + String(relOrAbs || '').replace(/^\.?\//, '');
    }
  }

  async function fetchWithTimeout(url, opts = {}, timeoutMs = 10000) {
    if (typeof AbortController === 'undefined' || !timeoutMs) return fetch(url, opts);
    const ctrl = new AbortController();
    const timer = setTimeout(() => { try { ctrl.abort(); } catch {} }, timeoutMs);
    try {
      return await fetch(url, { ...opts, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchWithFallback(url, onProgress, directOnly = false) {
    const candidates = directOnly ? [String(url || '').trim()].filter(Boolean) : buildCloudCandidateUrls(url);
    let lastErr = null;
    for (let i = 0; i < candidates.length; i++) {
      const target = candidates[i];
      try {
        const res = await fetchWithTimeout(target, { cache: 'no-store' }, 30000);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const total = Number(res.headers.get('content-length')) || 0;
        if (res.body && typeof res.body.getReader === 'function' && onProgress) {
          const reader = res.body.getReader();
          const chunks = [];
          let loaded = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            loaded += value.byteLength;
            onProgress(loaded, total);
          }
          const merged = new Uint8Array(loaded);
          let off = 0;
          for (const ch of chunks) { merged.set(ch, off); off += ch.byteLength; }
          return { bytes: merged, usedUrl: target };
        }
        const buf = await res.arrayBuffer();
        return { bytes: new Uint8Array(buf), usedUrl: target };
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('所有下载线路均失败，请检查网络或云端链接');
  }

  async function fetchAndDecodeJsonCandidates(url, onProgress, onStatus, directOnly = false) {
    const candidates = directOnly ? [String(url || '').trim()].filter(Boolean) : buildCloudCandidateUrls(url);
    let lastErr = null;
    for (let i = 0; i < candidates.length; i++) {
      try {
        const res = await fetchWithFallback(candidates[i], onProgress, true);
        const decoded = await decodeJsonBytes(res.bytes, onStatus);
        return { decoded, usedUrl: res.usedUrl };
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('所有下载线路均返回无效数据');
  }

  async function decodeJsonBytes(bytes, onStatus) {
    let jsonText = '';
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') {
        throw new Error('当前浏览器不支持自动解压 .gz，请改用未压缩 .json 链接或升级浏览器');
      }
      if (onStatus) onStatus('正在解压 Gzip 数据包...');
      const ds = new DecompressionStream('gzip');
      const stream = new Blob([bytes]).stream().pipeThrough(ds);
      jsonText = await new Response(stream).text();
    } else {
      jsonText = new TextDecoder('utf-8').decode(bytes);
    }
    return JSON.parse(jsonText);
  }


  const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  function sha256HexFallback(bytes) {
    const srcBytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const len = srcBytes.length;
    const bitLenHi = Math.floor((len * 8) / 0x100000000);
    const bitLenLo = (len * 8) >>> 0;
    const paddedLen = ((len + 9 + 63) >> 6) << 6;
    const buf = new Uint8Array(paddedLen);
    buf.set(srcBytes, 0);
    buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(paddedLen - 8, bitLenHi, false);
    dv.setUint32(paddedLen - 4, bitLenLo, false);
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);
    for (let off = 0; off < paddedLen; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('');
  }

  async function sha256HexBytes(bytes) {
    try {
      const c = (topWin && topWin.crypto && topWin.crypto.subtle) || (window && window.crypto && window.crypto.subtle);
      if (c && typeof c.digest === 'function') {
        const digest = await c.digest('SHA-256', bytes);
        const arr = new Uint8Array(digest);
        let hex = '';
        for (let i = 0; i < arr.length; i++) hex += arr[i].toString(16).padStart(2, '0');
        if (hex.length === 64) return hex;
      }
    } catch {}
    try {
      return sha256HexFallback(bytes);
    } catch {
      return '';
    }
  }

  function normSha256(v) {
    const s = String(v || '').trim().toLowerCase();
    return /^[0-9a-f]{64}$/.test(s) ? s : '';
  }

  async function fetchShardBytesVerified(url, expectedSha, expectedBytes, onProgress, preferFresh = false) {
    const candidates = buildCloudCandidateUrls(url, preferFresh);
    const cleanSha = normSha256(expectedSha);
    const expBytes = Number(expectedBytes) || 0;
    let lastErr = null;
    for (let i = 0; i < candidates.length; i++) {
      try {
        const isRaw = /^https?:\/\/raw\.githubusercontent\.com\//i.test(candidates[i]);
        const targetUrl = (isRaw && (preferFresh || i > 0))
          ? `${candidates[i]}${candidates[i].includes('?') ? '&' : '?'}_t=${Date.now()}`
          : candidates[i];
        const res = await fetchWithFallback(targetUrl, onProgress, true);
        if (expBytes > 0 && res.bytes.byteLength !== expBytes) {
          throw new Error(`分片字节长度不一致 (${res.bytes.byteLength} != ${expBytes})`);
        }
        if (cleanSha) {
          const actualSha = await sha256HexBytes(res.bytes);
          if (!actualSha) {
            throw new Error('当前环境无法计算 SHA-256，已拒绝未校验分片');
          }
          if (actualSha !== cleanSha) {
            throw new Error(`分片校验和不一致 (${actualSha.slice(0, 8)} != ${cleanSha.slice(0, 8)})`);
          }
        }
        return res;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('分片下载或校验失败');
  }

  function validateShardedManifest(mObj) {
    if (!mObj || mObj.format !== 'sharded-v1') throw new Error('无效的分片清单格式');
    if (!mObj.meta || !mObj.meta.file || !normSha256(mObj.meta.sha256)) {
      throw new Error('分片清单缺少合法的 meta.file 或 meta.sha256');
    }
    const charShards = Array.isArray(mObj.charShards) ? mObj.charShards : [];
    const outfitShards = Array.isArray(mObj.outfitShards) ? mObj.outfitShards : [];
    const declaredCount = Number(mObj.count || 0);
    const declaredOutfits = Number(mObj.outfitsCount || 0);
    if (charShards.length === 0 || declaredCount <= 0) {
      throw new Error('分片清单角色分片为空或总数为 0（已拒绝空库覆盖）');
    }
    const seenIds = new Set();
    let expStart = 0;
    const normChars = [];
    for (let i = 0; i < charShards.length; i++) {
      const s = charShards[i];
      const sha = normSha256(s && s.sha256);
      if (!s || !s.id || !s.file || !sha) throw new Error(`角色分片 #${i} 缺少 id/file/sha256`);
      if (seenIds.has(s.id)) throw new Error(`角色分片 id 重复：${s.id}`);
      seenIds.add(s.id);
      const st = Number(s.start);
      const cnt = Number(s.count);
      if (!Number.isInteger(st) || st !== expStart || st % CHUNK_SIZE !== 0 || !Number.isInteger(cnt) || cnt <= 0) {
        throw new Error(`角色分片 ${s.id} 偏移或数量不合法 (start=${s.start}, count=${s.count}, expectedStart=${expStart})`);
      }
      expStart += cnt;
      normChars.push({ id: String(s.id), file: String(s.file), start: st, count: cnt, sha256: sha, gen: sha.slice(0, 12), bytes: Number(s.bytes) || 0 });
    }
    if (expStart !== declaredCount) {
      throw new Error(`角色分片累加总数(${expStart})与清单声明(${declaredCount})不一致`);
    }
    const seenOIds = new Set();
    let expOStart = 0;
    const normOutfits = [];
    for (let i = 0; i < outfitShards.length; i++) {
      const s = outfitShards[i];
      const sha = normSha256(s && s.sha256);
      if (!s || !s.id || !s.file || !sha) throw new Error(`服装分片 #${i} 缺少 id/file/sha256`);
      if (seenOIds.has(s.id)) throw new Error(`服装分片 id 重复：${s.id}`);
      seenOIds.add(s.id);
      const st = Number(s.start);
      const cnt = Number(s.count);
      if (!Number.isInteger(st) || st !== expOStart || st % CHUNK_SIZE !== 0 || !Number.isInteger(cnt) || cnt <= 0) {
        throw new Error(`服装分片 ${s.id} 偏移或数量不合法 (start=${s.start}, count=${s.count}, expectedStart=${expOStart})`);
      }
      expOStart += cnt;
      normOutfits.push({ id: String(s.id), file: String(s.file), start: st, count: cnt, sha256: sha, gen: sha.slice(0, 12), bytes: Number(s.bytes) || 0 });
    }
    if (declaredOutfits > 0 && expOStart !== declaredOutfits) {
      throw new Error(`服装分片累加总数(${expOStart})与清单声明(${declaredOutfits})不一致`);
    }
    return {
      verText: String(mObj.version || mObj.updatedAt || '最新版'),
      metaSha: normSha256(mObj.meta.sha256),
      metaFile: String(mObj.meta.file),
      metaBytes: Number(mObj.meta.bytes) || 0,
      charShards: normChars,
      outfitShards: normOutfits,
      declaredCount,
      declaredOutfits: expOStart,
    };
  }

  async function downloadShardedCloudPack(mObj, baseManifestUrl, onStatus) {
    const spec = validateShardedManifest(mObj);
    const { verText, metaSha, metaFile, metaBytes, charShards, outfitShards, declaredCount, declaredOutfits } = spec;
    const localMeta = await readShardedMetaFromDB(DB_META_KEY);
    const localCharMap = new Map();
    const localOutfitMap = new Map();
    if (localMeta && Array.isArray(localMeta.charShards)) {
      for (const s of localMeta.charShards) localCharMap.set(s.id, s);
    }
    if (localMeta && Array.isArray(localMeta.outfitShards)) {
      for (const s of localMeta.outfitShards) localOutfitMap.set(s.id, s);
    }
    const hasLocalScopeAliasesField = Boolean(
      localMeta && Object.prototype.hasOwnProperty.call(localMeta, 'scopeAliases') &&
      localMeta.scopeAliases && typeof localMeta.scopeAliases === 'object' && !Array.isArray(localMeta.scopeAliases)
    );
    const sameMeta = Boolean(localMeta && normSha256(localMeta.metaSha256) === metaSha && hasLocalScopeAliasesField);
    const sameChars = Boolean(
      localMeta && localCharMap.size === charShards.length &&
      charShards.every((s) => {
        const ls = localCharMap.get(s.id);
        return ls && normSha256(ls.sha256) === s.sha256 && ls.start === s.start && ls.count === s.count;
      })
    );
    const sameOutfits = Boolean(
      localMeta && localOutfitMap.size === outfitShards.length &&
      outfitShards.every((s) => {
        const ls = localOutfitMap.get(s.id);
        return ls && normSha256(ls.sha256) === s.sha256 && ls.start === s.start && ls.count === s.count;
      })
    );
    const localAudit = (isShardedStoreMode && localMeta && localMeta.sharded)
      ? await auditLocalShardedKeysInDB(localMeta)
      : { allIntact: false, missingCharIds: new Set(), missingOutfitIds: new Set() };

    if (
      isShardedStoreMode && sameMeta && sameChars && sameOutfits &&
      localAudit.allIntact &&
      String(localMeta.version || '') === verText &&
      baseRecordCount === declaredCount &&
      outfits.length === declaredOutfits
    ) {
      const postsUpdated = await syncPostsStatsFromManifest(mObj, baseManifestUrl, onStatus);
      const msg = postsUpdated
        ? `🔥 已同步最新 Danbooru 热度快照（${postsStatsMeta.updatedAt || '最新'}，仅下载约 90 KB，0 角色分片变动）`
        : `☁️ 已是最新云端分片版本 ${verText}（0 分片需下载，秒级跳过）`;
      onStatus(msg);
      showToast(`🟢 ${msg}`);
      return { ...mObj, __diffStats: { downloaded: 0, skipped: charShards.length + outfitShards.length + 1 } };
    }

    if (isDestroyed) throw new Error('实例已销毁，已中止云端更新');
    const isSameVersionRepair = Boolean(
      isShardedStoreMode && localMeta && localMeta.sharded &&
      sameMeta && sameChars && sameOutfits &&
      String(localMeta.version || '') === verText &&
      !localAudit.allIntact
    );
    const canCoWBackup = Boolean(!isSameVersionRepair && isShardedStoreMode && localMeta && localMeta.sharded);
    let legacyBackupSnap = null;
    let legacySnapFailed = false;
    if (!isSameVersionRepair && !canCoWBackup && baseRecordCount > 0) {
      onStatus('正在备份原全量词库回滚快照...');
      try { legacyBackupSnap = await getFullPackSnapshotAsync(); } catch { legacyBackupSnap = null; legacySnapFailed = true; }
    }
    const stagedPackKeys = [];
    const stagedChunkKeys = [];
    let downloadedCnt = 0;
    let skippedCnt = 0;

    try {
      let metaData = null;
      if (sameMeta && localMeta) {
        metaData = {
          volumes: localMeta.volumes || [],
          workMeta: localMeta.workMeta || {},
          workTaxonomy: localMeta.workTaxonomy || {},
          variantNotes: localMeta.variantNotes || {},
          scopeAliases: normalizeScopeAliasesMap(localMeta.scopeAliases),
          scopeAliasesMeta: normalizeScopeAliasesMeta(localMeta.scopeAliasesMeta),
          outfitTaxonomy: localMeta.outfitTaxonomy || null,
        };
        skippedCnt++;
      } else {
        onStatus(`正在下载元数据分片 (${verText})...`);
        const metaUrl = resolveRelativeUrl(baseManifestUrl.split('?')[0], metaFile);
        const preferFreshShards = /^https?:\/\/raw\.githubusercontent\.com\//i.test(String(baseManifestUrl || ''));
        const { bytes: metaBytesBuf } = await fetchShardBytesVerified(metaUrl, metaSha, metaBytes, undefined, preferFreshShards);
        metaData = await decodeJsonBytes(metaBytesBuf);
        downloadedCnt++;
      }

      const totalSteps = charShards.length + outfitShards.length;
      let stepIdx = 0;
      for (let i = 0; i < charShards.length; i++) {
        if (isDestroyed) throw new Error('实例已销毁，已中止云端更新');
        stepIdx++;
        const s = charShards[i];
        const ls = localCharMap.get(s.id);
        if (isShardedStoreMode && ls && normSha256(ls.sha256) === s.sha256 && ls.start === s.start && ls.count === s.count && !localAudit.missingCharIds.has(s.id)) {
          skippedCnt++;
          onStatus(`分片差分检查 (${stepIdx}/${totalSteps})：跳过未变动 ${s.id}`);
          continue;
        }
        onStatus(`正在下载角色分片 ${s.id} (${stepIdx}/${totalSteps})...`);
        const sUrl = resolveRelativeUrl(baseManifestUrl.split('?')[0], s.file);
        const { bytes: sBytes } = await fetchShardBytesVerified(sUrl, s.sha256, s.bytes);
        const sJson = await decodeJsonBytes(sBytes);
        const sRecs = Array.isArray(sJson && sJson.records) ? sJson.records : [];
        if (sRecs.length !== s.count) {
          throw new Error(`角色分片 ${s.id} 数量(${sRecs.length})与清单声明(${s.count})不一致`);
        }
        const emptyIdx = sRecs.findIndex((r) => !Array.isArray(r) || typeof r[3] !== 'string' || !r[3].trim());
        if (emptyIdx >= 0) throw new Error(`角色分片 ${s.id} 第 ${emptyIdx + 1} 条正文为空`);
        const written = await saveCharShardToDB(s.id, s.gen, sRecs, metaData.volumes || []);
        stagedPackKeys.push(written.hotKey);
        for (const ck of written.chunkKeys) stagedChunkKeys.push(ck);
        downloadedCnt++;
      }

      for (let i = 0; i < outfitShards.length; i++) {
        if (isDestroyed) throw new Error('实例已销毁，已中止云端更新');
        stepIdx++;
        const s = outfitShards[i];
        const ls = localOutfitMap.get(s.id);
        if (isShardedStoreMode && ls && normSha256(ls.sha256) === s.sha256 && ls.start === s.start && ls.count === s.count && !localAudit.missingOutfitIds.has(s.id)) {
          skippedCnt++;
          onStatus(`分片差分检查 (${stepIdx}/${totalSteps})：跳过未变动 ${s.id}`);
          continue;
        }
        onStatus(`正在下载服装分片 ${s.id} (${stepIdx}/${totalSteps})...`);
        const sUrl = resolveRelativeUrl(baseManifestUrl.split('?')[0], s.file);
        const { bytes: sBytes } = await fetchShardBytesVerified(sUrl, s.sha256, s.bytes);
        const sJson = await decodeJsonBytes(sBytes);
        const sOutfits = Array.isArray(sJson && sJson.outfits) ? sJson.outfits : [];
        if (sOutfits.length !== s.count) {
          throw new Error(`服装分片 ${s.id} 数量(${sOutfits.length})与清单声明(${s.count})不一致`);
        }
        const badOutfitIdx = sOutfits.findIndex((o) => !Array.isArray(o) || typeof o[3] !== 'string' || !o[3].trim());
        if (badOutfitIdx >= 0) throw new Error(`服装分片 ${s.id} 第 ${badOutfitIdx + 1} 条正文为空或损坏`);
        const written = await saveOutfitShardToDB(s.id, s.gen, sOutfits);
        stagedPackKeys.push(written.hotKey);
        for (const ck of written.chunkKeys) stagedChunkKeys.push(ck);
        downloadedCnt++;
      }

      const newMetaObj = {
        sharded: true,
        schemaVersion: PACK_SCHEMA_VERSION,
        idRule: 'ctag::name',
        version: verText,
        updatedAt: mObj.updatedAt || new Date().toISOString().slice(0, 10),
        count: declaredCount,
        outfitsCount: declaredOutfits,
        metaSha256: metaSha,
        volumes: Array.isArray(metaData.volumes) ? metaData.volumes : [],
        workMeta: (metaData.workMeta && typeof metaData.workMeta === 'object') ? metaData.workMeta : {},
        workTaxonomy: (metaData.workTaxonomy && typeof metaData.workTaxonomy === 'object') ? metaData.workTaxonomy : {},
        variantNotes: (metaData.variantNotes && typeof metaData.variantNotes === 'object') ? metaData.variantNotes : {},
        scopeAliases: normalizeScopeAliasesMap(metaData.scopeAliases),
        scopeAliasesMeta: normalizeScopeAliasesMeta(metaData.scopeAliasesMeta),
        outfitTaxonomy: (metaData.outfitTaxonomy && typeof metaData.outfitTaxonomy === 'object' && Array.isArray(metaData.outfitTaxonomy.cats)) ? metaData.outfitTaxonomy : null,
        charShards: charShards.map((s) => ({ id: s.id, start: s.start, count: s.count, sha256: s.sha256, gen: s.gen })),
        outfitShards: outfitShards.map((s) => ({ id: s.id, start: s.start, count: s.count, sha256: s.sha256, gen: s.gen })),
        hotSplit: true,
        outfitHotSplit: true,
      };
      onStatus('正在原子提交分片索引...');
      await commitShardedMetaToDB(newMetaObj, localMeta, canCoWBackup, legacyBackupSnap, isSameVersionRepair);
    } catch (err) {
      await cleanupStagedKeys(stagedPackKeys, stagedChunkKeys);
      throw err;
    }

    const loadedPack = await loadPackFromDB();
    buildIndex(loadedPack);
    const prunedCnt = pruneStaleUserCfgIds();
    const wmCnt = Object.keys(packWorkMeta || {}).length;
    const diffNote = `下载 ${downloadedCnt} 片 / 跳过 ${skippedCnt} 片`;
    const bakNote = legacySnapFailed ? ' · ⚠️原全量库快照读取失败' : '';
    await syncPostsStatsFromManifest(mObj, baseManifestUrl, onStatus);
    const msg = `☁️ 云端分片更新完成：${records.length.toLocaleString()} 人 / ${outfits.length.toLocaleString()} 服装 / ${workCatalog.length.toLocaleString()} 部作品（${diffNote}，官译 ${wmCnt.toLocaleString()} 条${prunedCnt > 0 ? `，清理 ${prunedCnt} 失效ID` : ''}）${bakNote}`;
    onStatus(msg);
    showToast(`🟢 ${msg}`);
    await runSync(true, '云端分片更新');
    return { ...mObj, __diffStats: { downloaded: downloadedCnt, skipped: skippedCnt } };
  }

  function downloadCloudPack(manifestUrl, onStatus) { return withImportLock(async () => {
    const mUrl = String(manifestUrl || '').trim();
    if (!mUrl) throw new Error('请先填写云端 manifest.json 地址');

    onStatus('正在检查云端版本清单...');
    const manifestCandidates = buildCloudCandidateUrls(mUrl, true);
    let shardedManifest = null;
    let shardedManifestUrl = '';
    let manifest = null;
    let parsed = null;
    let normalized = null;
    let downloadedPatches = [];
    let lastCloudErr = null;
    for (let mi = 0; mi < manifestCandidates.length; mi++) {
      const candManifestUrl = manifestCandidates[mi];
      try {
        const isRawUrl = /^https?:\/\/raw\.githubusercontent\.com\//i.test(candManifestUrl);
        const fetchManifestUrl = isRawUrl
          ? `${candManifestUrl}${candManifestUrl.includes('?') ? '&' : '?'}_t=${Date.now()}`
          : candManifestUrl;
        const mr = await fetchWithTimeout(fetchManifestUrl, { cache: 'no-store' }, 8000);
        if (!mr.ok) throw new Error(`HTTP ${mr.status}`);
        const mBytes = new Uint8Array(await mr.arrayBuffer());
        const mObj = await decodeJsonBytes(mBytes);
        if (mObj && mObj.format === 'sharded-v1') {
          validateShardedManifest(mObj);
          shardedManifest = mObj;
          shardedManifestUrl = candManifestUrl;
          break;
        }
        if (!mObj || !mObj.packFile) throw new Error('云端 manifest.json 缺少 packFile 字段');
        const packUrl = resolveRelativeUrl(candManifestUrl.split('?')[0], mObj.packFile);
        const verText = mObj.version || mObj.updatedAt || '最新版';
        onStatus(`发现云端版本 ${verText}（${(mObj.count || 0).toLocaleString()} 人），开始下载...`);
        const { decoded: pDec } = await fetchAndDecodeJsonCandidates(packUrl, (loaded, total) => {
          const mb = (loaded / (1024 * 1024)).toFixed(2);
          const tot = total || mObj.packSizeBytes || 0;
          if (tot > 0) {
            const pct = Math.min(100, Math.round((loaded / tot) * 100));
            onStatus(`正在下载资料库：${mb} / ${(tot / (1024 * 1024)).toFixed(2)} MB (${pct}%)`);
          } else {
            onStatus(`正在下载资料库：${mb} MB...`);
          }
        }, onStatus, false);
        const pNorm = normalizeImportedRecords(pDec, '云端全库');
        if (pNorm.records.length === 0) throw new Error('云端数据包有效角色为 0');
        const emptyIdx = pNorm.records.findIndex((r) => !Array.isArray(r) || typeof r[3] !== 'string' || !r[3].trim());
        if (emptyIdx >= 0) throw new Error(`云端数据包存在空正文记录（第 ${emptyIdx + 1} 条）`);
        if (Number.isFinite(Number(mObj.count)) && Number(mObj.count) > 0 && pNorm.records.length !== Number(mObj.count)) {
          throw new Error(`数据包数量(${pNorm.records.length})与清单声明(${mObj.count})不一致`);
        }
        if (mObj.version && pDec && pDec.version && String(mObj.version) !== String(pDec.version)) {
          throw new Error(`数据包版本(${pDec.version})与清单声明(${mObj.version})不一致`);
        }
        const candPatches = [];
        if (Array.isArray(mObj.patches) && mObj.patches.length > 0) {
          for (let i = 0; i < mObj.patches.length; i++) {
            const pf = mObj.patches[i];
            if (!pf) continue;
            onStatus(`正在预下载云端增量补丁 (${i + 1}/${mObj.patches.length})...`);
            const patchRaw = typeof pf === 'string' ? pf : pf.file;
            const patchIsAbs = /^https?:\/\//i.test(String(patchRaw || '').trim());
            const patchUrl = resolveRelativeUrl(candManifestUrl, patchRaw);
            const { decoded: pJson } = await fetchAndDecodeJsonCandidates(patchUrl, undefined, undefined, !patchIsAbs);
            const patchNorm = normalizeImportedRecords(pJson, `补丁${i + 1}`);
            const pEmptyIdx = patchNorm.records.findIndex((r) => !Array.isArray(r) || typeof r[3] !== 'string' || !r[3].trim());
            if (pEmptyIdx >= 0) throw new Error(`云端补丁 ${i + 1} 存在空正文记录（第 ${pEmptyIdx + 1} 条）`);
            candPatches.push(patchNorm);
          }
        }
        manifest = mObj;
        parsed = pDec;
        normalized = pNorm;
        downloadedPatches = candPatches;
        break;
      } catch (e) {
        lastCloudErr = e;
      }
    }
    if (shardedManifest) {
      return await downloadShardedCloudPack(shardedManifest, shardedManifestUrl, onStatus);
    }
    if (!manifest || !parsed || !normalized) {
      throw lastCloudErr || new Error('所有云端清单与数据包线路均失败');
    }

    if (isDestroyed) throw new Error('实例已销毁，已中止云端更新');
    let prevSnap = null;
    let snapReadFailed = false;
    if (baseRecordCount > 0) {
      try { prevSnap = await getFullPackSnapshotAsync(); } catch { prevSnap = null; snapReadFailed = true; }
    }
    if (isDestroyed) throw new Error('实例已销毁，已中止云端更新');
    let pack = {
      schemaVersion: PACK_SCHEMA_VERSION,
      idRule: 'ctag::name',
      version: manifest.version || parsed.version || `cloud-${new Date().toISOString().slice(0, 10)}`,
      updatedAt: manifest.updatedAt || new Date().toISOString().slice(0, 10),
      count: normalized.records.length,
      volumes: normalized.volumes,
      workMeta: normalized.workMeta || {},
      workTaxonomy: normalized.workTaxonomy || {},
      variantNotes: normalized.variantNotes || {},
      scopeAliases: normalizeScopeAliasesMap(normalized.scopeAliases || (parsed && parsed.scopeAliases)),
      scopeAliasesMeta: normalizeScopeAliasesMeta(normalized.scopeAliasesMeta || (parsed && parsed.scopeAliasesMeta)),
      outfitTaxonomy: normalized.outfitTaxonomy || ((parsed && parsed.outfitTaxonomy && Array.isArray(parsed.outfitTaxonomy.cats)) ? parsed.outfitTaxonomy : null),
      records: normalized.records,
      outfits: Array.isArray(parsed && parsed.outfits) ? parsed.outfits : [],
    };
    const cloudTargetVersion = pack.version;
    let patchAdded = 0;
    for (let i = 0; i < downloadedPatches.length; i++) {
      const res = mergePackRecords(downloadedPatches[i], true, null, pack);
      pack = res.mergedPack;
      pack.version = cloudTargetVersion;
      patchAdded += res.added;
    }
    onStatus(`正在原子写入全新云端词库（${pack.count.toLocaleString()} 人）...`);
    await savePackToDB(pack);
    let backupFailed = snapReadFailed;
    if (prevSnap) {
      try { await saveBackupToDB(prevSnap); } catch { hasBackup = false; backupFailed = true; }
    }
    buildIndex(pack);

    const prunedCnt = pruneStaleUserCfgIds();
    const wmCnt = Object.keys(packWorkMeta || {}).length;
    const bakNote = backupFailed ? ' · ⚠️回滚快照写入失败（新库已生效）' : '';
    const msg = `☁️ 云端全量换新完成：${records.length.toLocaleString()} 人 / ${workCatalog.length.toLocaleString()} 部作品（官译 ${wmCnt.toLocaleString()} 条${patchAdded > 0 ? `，补丁+${patchAdded}` : ''}${prunedCnt > 0 ? `，已清理 ${prunedCnt} 条失效配置ID` : ''}）${bakNote}`;
    onStatus(msg);
    showToast(`🟢 ${msg}`);
    await runSync(true, '云端全量更新');
    return manifest;
  }); }

  // -------------------- 文件导入 / 增量合并 / 导出 --------------------
  async function readJsonFromFile(file, onStatus) {
    onStatus('正在读取文件...');
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let jsonText = '';
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') {
        throw new Error('当前环境不支持自动解压 .gz，请先解压为 .json');
      }
      onStatus('正在解压 Gzip...');
      const ds = new DecompressionStream('gzip');
      const stream = new Blob([bytes]).stream().pipeThrough(ds);
      jsonText = await new Response(stream).text();
    } else {
      jsonText = new TextDecoder('utf-8').decode(bytes);
    }
    return JSON.parse(jsonText);
  }

  function getCurrentPackSnapshot() {
    const baseRecs = records.slice(0, baseRecordCount);
    return {
      schemaVersion: PACK_SCHEMA_VERSION,
      idRule: 'ctag::name',
      version: (packMeta && packMeta.version) || `snap-${new Date().toISOString().slice(0, 10)}`,
      updatedAt: new Date().toISOString().slice(0, 10),
      count: baseRecs.length,
      volumes: (packMeta && packMeta.volumes) || [],
      workMeta: { ...(basePackWorkMeta || {}) },
      workTaxonomy: { ...(basePackWorkTaxonomy || {}) },
      variantNotes: { ...(basePackVariantNotes || {}) },
      scopeAliases: mergeScopeAliasesMaps((packMeta && packMeta.scopeAliases) || {}, null),
      scopeAliasesMeta: normalizeScopeAliasesMeta(packMeta && packMeta.scopeAliasesMeta),
      outfitTaxonomy: packOutfitTaxonomy || null,
      records: baseRecs,
      outfits,
    };
  }

  async function getFullPackSnapshotAsync() {
    const fullRecs = await hydrateFullRecordsForExport();
    const fullOutfits = await hydrateAllOutfitsAsync(true);
    return { ...getCurrentPackSnapshot(), records: fullRecs, outfits: fullOutfits, hotSplit: false, outfitHotSplit: false };
  }

  function importFullPack(file, onStatus) { return withImportLock(async () => {
    const parsed = await readJsonFromFile(file, onStatus);
    const normalized = normalizeImportedRecords(parsed, file.name.replace(/\.json(\.gz)?$/i, ''));
    if (normalized.records.length === 0) {
      throw new Error('导入文件有效角色为 0（已拒绝空包覆盖本地旧库）');
    }
    const emptyImpIdx = normalized.records.findIndex((r) => !Array.isArray(r) || typeof r[3] !== 'string' || !r[3].trim());
    if (emptyImpIdx >= 0) {
      throw new Error(`导入文件存在空正文记录（第 ${emptyImpIdx + 1} 条，已拒绝覆盖）`);
    }
    let prevSnap = null;
    let fullSnapReadFailed = false;
    if (baseRecordCount > 0) {
      try { prevSnap = await getFullPackSnapshotAsync(); } catch { prevSnap = null; fullSnapReadFailed = true; }
    }
    const pack = {
      schemaVersion: PACK_SCHEMA_VERSION,
      idRule: 'ctag::name',
      version: parsed.version || `import-${new Date().toISOString().slice(0, 10)}`,
      updatedAt: new Date().toISOString().slice(0, 10),
      count: normalized.records.length,
      volumes: normalized.volumes,
      workMeta: (parsed && parsed.workMeta && typeof parsed.workMeta === 'object') ? parsed.workMeta : {},
      workTaxonomy: (parsed && parsed.workTaxonomy && typeof parsed.workTaxonomy === 'object') ? parsed.workTaxonomy : {},
      variantNotes: (parsed && parsed.variantNotes && typeof parsed.variantNotes === 'object') ? parsed.variantNotes : {},
      scopeAliases: normalizeScopeAliasesMap(normalized.scopeAliases || (parsed && parsed.scopeAliases)),
      scopeAliasesMeta: normalizeScopeAliasesMeta(normalized.scopeAliasesMeta || (parsed && parsed.scopeAliasesMeta)),
      outfitTaxonomy: normalized.outfitTaxonomy || ((parsed && parsed.outfitTaxonomy && Array.isArray(parsed.outfitTaxonomy.cats)) ? parsed.outfitTaxonomy : null),
      records: normalized.records,
      outfits: Array.isArray(parsed && parsed.outfits) ? parsed.outfits : [],
    };
    onStatus(`正在写入 IndexedDB（${pack.count.toLocaleString()} 人）...`);
    await savePackToDB(pack);
    let backupSaved = false;
    if (prevSnap) {
      try { await saveBackupToDB(prevSnap); backupSaved = true; } catch { hasBackup = false; }
    }
    buildIndex(pack);
    const wmCnt = Object.keys(packWorkMeta || {}).length;
    const snapNote = prevSnap ? (backupSaved ? '，已留存回滚快照' : '，⚠️回滚快照写入失败') : (fullSnapReadFailed ? '，⚠️旧库分片读取失败未留存回滚快照' : '');
    onStatus(`导入完成：${records.length.toLocaleString()} 人 / ${workCatalog.length.toLocaleString()} 部作品（官译与年份表 ${wmCnt.toLocaleString()} 条${snapNote}）`);
    await runSync(true, '覆盖导入全库');
  }); }

  function importMergePack(file, overwriteExisting, onStatus) { return withImportLock(async () => {
    const parsed = await readJsonFromFile(file, onStatus);
    const normalized = normalizeImportedRecords(parsed, file.name.replace(/\.json(\.gz)?$/i, ''));
    onStatus('正在回填本地分片正文以防合并丢失...');
    const prevSnap = baseRecordCount > 0 ? await getFullPackSnapshotAsync() : null;
    const hydratedBeforeMerge = prevSnap ? prevSnap.records : [];
    onStatus(`正在按稳定主键(ctag::name)去重合并...`);
    const { mergedPack, added, updated, skipped, rejected, riskyOneChar } = mergePackRecords(normalized, overwriteExisting, hydratedBeforeMerge, prevSnap);
    await savePackToDB(mergedPack);
    let mergeBackupFailed = false;
    if (prevSnap) {
      try { await saveBackupToDB(prevSnap); } catch { hasBackup = false; mergeBackupFailed = true; }
    }
    buildIndex(mergedPack);
    const riskNote = riskyOneChar > 0 ? ` · ⚠️含${riskyOneChar}条单字裸词` : '';
    const bakNote = mergeBackupFailed ? ' · ⚠️回滚快照写入失败' : '';
    const msg = `合并完成：新增 ${added} · 更新 ${updated} · 跳过重复 ${skipped} · 拦截无效 ${rejected}${riskNote}${bakNote}（总计 ${records.length.toLocaleString()} 人）`;
    onStatus(msg);
    showToast(`🟢 ${msg}`);
    await runSync(true, '增量合并扩展');
  }); }

  function rollbackLastImport(onStatus) { return withImportLock(async () => {
    const shardedRolled = await rollbackShardedMetaInDB();
    if (shardedRolled) {
      buildIndex(shardedRolled);
      const msg = `已秒级回滚到上次分片快照：${records.length.toLocaleString()} 人 / ${outfits.length.toLocaleString()} 服装`;
      onStatus(msg);
      showToast(`↩️ ${msg}`);
      await runSync(true, '回滚分片快照');
      return;
    }
    const snap = await loadBackupFromDB();
    if (!snap || !Array.isArray(snap.records) || snap.records.length === 0) {
      throw new Error('当前没有可撤销的备份快照');
    }
    await savePackToDB(snap);
    await clearLegacyBackupInDB();
    buildIndex(snap);
    const msg = `已回滚到上次快照：${records.length.toLocaleString()} 人 / ${workCatalog.length.toLocaleString()} 部作品`;
    onStatus(msg);
    showToast(`↩️ ${msg}`);
    await runSync(true, '回滚词库快照');
  }); }

  function exportCurrentPack() { return withImportLock(async () => {
    if (baseRecordCount === 0) {
      showToast('当前本地底库为空，无法导出', true);
      return;
    }
    try {
      const pack = await getFullPackSnapshotAsync();
      const fullRecs = pack.records;
      const blob = new Blob([JSON.stringify(pack)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = topDoc.createElement('a');
      a.href = url;
      a.download = `同人图鉴_${fullRecs.length}人全库备份.json`;
      topDoc.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1000);
      showToast(`📤 已导出 ${fullRecs.length.toLocaleString()} 人全库备份`);
    } catch (err) {
      showToast(`导出失败：${err && err.message ? err.message : String(err)}`, true);
    }
  }); }

  // -------------------- 现代扁平双主题 UI + 三态悬浮入口 + 魔棒菜单入口 --------------------
  const STYLE_ID = `${SCRIPT_ID}_style`;
  const BACKDROP_ID = `${SCRIPT_ID}_backdrop`;
  const MODAL_ID = `${SCRIPT_ID}_modal`;
  const FLOAT_ID = `${SCRIPT_ID}_float`;
  const MENU_ITEM_ID = `${SCRIPT_ID}_ext_menu`;


  // -------------------- 可扩展皮肤注册表（将来心情好可随时新增皮肤） --------------------
  const SKIN_REGISTRY = [
    { id: 'sakura-mist',    label: '樱雾奶油粉', fullName: '樱雾奶油粉（柔雾淡樱底 × 奶霜粉面 × 玫瑰莓红）' },
    { id: 'lavender-mist',  label: '柔雾薰衣草', fullName: '柔雾薰衣草灰（淡紫雾灰底 × 月光紫面 × 薰衣草紫）' },
    { id: 'prichan-live',   label: '桃金晴空',   fullName: '桃金晴空（柔樱底 × 桃红 × 柠檬金 × 晴空青）' },
    { id: 'prichan-subtle', label: '暖雾炭黑',   fullName: '暖雾炭黑（燕麦暖雾底 × 哑光炭黑）' },
  ];

  const UI_ICONS = {
    star: '<svg class="fg-star-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z"/></svg>',
    sparkleBg: '<svg class="fg-hd-sparkle" viewBox="0 0 120 120" fill="currentColor" aria-hidden="true"><path d="M72 8l8 24 24 8-24 8-8 24-8-24-24-8 24-8 8-24zM28 68l4 12 12 4-12 4-4 12-4-12-12-4 12-4 4-12z"/></svg>',
    status: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14"/></svg>',
    works: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    outfits: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a2 2 0 0 1 2 2c0 .74-.4 1.39-1 1.73V7l7 4.2a2 2 0 0 1-1.03 3.72H5.03A2 2 0 0 1 4 11.2L11 7V5.73A2 2 0 0 1 12 2z"/><path d="M7 15v5h10v-5"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  };

  function getSkinObj(skinId) {
    return SKIN_REGISTRY.find((s) => s.id === skinId) || SKIN_REGISTRY[0];
  }

  function injectStyles() {
    const old = topDoc.getElementById(STYLE_ID);
    if (old && old.parentNode) old.parentNode.removeChild(old);
    const style = topDoc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${FLOAT_ID} {
        position: fixed;
        right: calc(0px + max(env(safe-area-inset-right, 0px), var(--tt-inset-right, 0px)));
        z-index: 2147482900 !important;
        pointer-events: auto !important;
        border: none;
        cursor: pointer;
        user-select: none;
        touch-action: none;
        transition: transform 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", sans-serif;
        font-variant-numeric: tabular-nums;
      }
      #${FLOAT_ID}.mode-edge {
        width: 22px;
        height: 54px;
        padding: 0;
        border-radius: 10px 0 0 10px;
        background: #ff2e88;
        box-shadow: -3px 3px 12px rgba(255, 46, 136, 0.32);
        font-size: 11px;
        font-weight: 800;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      #${FLOAT_ID}.mode-edge.skin-subtle {
        background: #111318;
        border-left: 2px solid #ff2e88;
        box-shadow: -2px 2px 10px rgba(0, 0, 0, 0.25);
      }
      #${FLOAT_ID}.mode-edge.idle {
        background: #64748b;
        box-shadow: -2px 2px 6px rgba(15, 23, 42, 0.14);
      }
      #${FLOAT_ID}.mode-pill {
        right: calc(12px + max(env(safe-area-inset-right, 0px), var(--tt-inset-right, 0px)));
        padding: 7px 14px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 700;
        display: flex;
        align-items: center;
        gap: 6px;
        background: #ffffff;
        color: #111827;
        border: 1.5px solid #111827;
        box-shadow: 0 4px 0 rgba(17, 24, 39, 0.12);
      }
      #${FLOAT_ID}.mode-pill.dark {
        background: #12141c;
        color: #f9fafb;
        border-color: #374151;
      }
      #${FLOAT_ID}.mode-hidden { display: none !important; }

      #${TOAST_ID} {
        position: fixed;
        left: 50%;
        top: calc(16px + max(env(safe-area-inset-top, 0px), var(--tt-inset-top, 0px)));
        transform: translateX(-50%) translateY(-12px);
        z-index: 2147483100;
        background: #0f1117;
        color: #ffffff;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 999px;
        padding: 8px 18px;
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.01em;
        max-width: 90vw;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        box-shadow: 0 14px 32px rgba(0, 0, 0, 0.30);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.18s ease, transform 0.18s ease;
      }
      #${TOAST_ID}.err { background: #dc2626; border-color: #f87171; }
      #${TOAST_ID}.show { opacity: 1; transform: translateX(-50%) translateY(0); }

      #${BACKDROP_ID} {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        width: 100vw !important;
        height: 100vh;
        height: 100dvh !important;
        margin: 0 !important;
        transform: none !important;
        zoom: 1 !important;
        z-index: 2147483000 !important;
        background: rgba(8, 10, 16, 0.62) !important;
        display: none !important;
        align-items: flex-start !important;
        justify-content: center !important;
        padding:
          calc(26px + max(env(safe-area-inset-top, 0px), var(--tt-inset-top, 0px)))
          calc(10px + max(env(safe-area-inset-right, 0px), var(--tt-inset-right, 0px)))
          calc(18px + max(env(safe-area-inset-bottom, 0px), var(--tt-inset-bottom, 0px), var(--tt-ime-bottom, 0px)))
          calc(10px + max(env(safe-area-inset-left, 0px), var(--tt-inset-left, 0px))) !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
        overscroll-behavior: contain !important;
      }
      #${BACKDROP_ID}.open { display: flex !important; }

      /* ================================================================
         SKIN 1: prichan-subtle（私货画报 · 极简美术馆风 — 暖白 / 哑光炭黑）
         ================================================================ */
      #${MODAL_ID} {
        --fg-bg: #f1ede8;
        --fg-card: #faf7f3;
        --fg-card-soft: #f1efe9;
        --fg-border: #e5e2d9;
        --fg-text: #141413;
        --fg-muted: #716f68;
        --fg-brand: #141413;
        --fg-brand-tx: #ffffff;
        --fg-pop: #e11d74;
        --fg-pop-2: #0ea5e9;
        --fg-pop-3: #f59e0b;
        --fg-green-bg: #ecfdf5;
        --fg-green-bd: #a7f3d0;
        --fg-green-tx: #047857;
        --fg-pin-bg: #fff1f7;
        --fg-pin-bd: #fbcfe8;
        --fg-pin-tx: #be185d;
        --fg-input: #ffffff;
        --fg-hd-bg: #ffffff;
        --fg-hd-tx: #141413;
        --fg-hd-sub: #716f68;
        --fg-stripe: linear-gradient(90deg, #ff2e88 0%, #ffd43b 50%, #0ea5e9 100%);
        --fg-coord-bar: #141413;
        --fg-pattern: none;

        width: 100% !important;
        max-width: min(94vw, 1140px) !important;
        height: min(calc(var(--fg-vh, 820px) - 44px), 900px) !important;
        max-height: calc(100% - 4px) !important;
        min-height: 0 !important;
        margin: 0 auto !important;
        background: var(--fg-bg) !important;
        color: var(--fg-text) !important;
        border: 1px solid var(--fg-border) !important;
        border-radius: 18px !important;
        display: flex !important;
        flex-direction: column !important;
        overflow: hidden !important;
        box-sizing: border-box !important;
        position: relative !important;
        pointer-events: auto !important;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", sans-serif;
        font-variant-numeric: tabular-nums;
        font-size: 13px;
        line-height: 1.5;
        box-shadow: 0 10px 28px rgba(10, 12, 18, 0.18);
      }
      #${MODAL_ID}::before {
        content: "";
        display: block;
        height: 3px;
        width: 100%;
        flex: 0 0 3px;
        background: var(--fg-stripe);
      }
      #${MODAL_ID}.dark {
        --fg-bg: #0b0c10;
        --fg-card: #13151c;
        --fg-card-soft: #1a1d27;
        --fg-border: #252938;
        --fg-text: #f4f4f6;
        --fg-muted: #8b90a0;
        --fg-brand: #f4f4f6;
        --fg-brand-tx: #0b0c10;
        --fg-green-bg: rgba(16, 185, 129, 0.14);
        --fg-green-bd: rgba(52, 211, 153, 0.36);
        --fg-green-tx: #6ee7b7;
        --fg-pin-bg: rgba(255, 46, 136, 0.14);
        --fg-pin-bd: rgba(255, 102, 168, 0.42);
        --fg-pin-tx: #f9a8d4;
        --fg-input: #0e1016;
        --fg-hd-bg: #11131a;
        --fg-hd-tx: #f8fafc;
        --fg-hd-sub: #8b90a0;
        --fg-coord-bar: linear-gradient(180deg, #ff2e88 0%, #ffd43b 50%, #0ea5e9 100%);
      }

      /* ================================================================
         SKIN 2: prichan-live（闪耀频道 · 日式流行平面海报风 — 纯白撞色 / 午夜演播厅）
         ================================================================ */
      #${MODAL_ID}[data-skin="prichan-live"] {
        --fg-bg: #f5ebf0;
        --fg-card: #fcf5f8;
        --fg-card-soft: #fdf7fa;
        --fg-border: #f0dce8;
        --fg-text: #18101c;
        --fg-muted: #7a5c72;
        --fg-brand: #ff2e88;
        --fg-brand-tx: #ffffff;
        --fg-green-bg: #ecfeff;
        --fg-green-bd: #67e8f9;
        --fg-green-tx: #0e7490;
        --fg-pin-bg: #fff0f7;
        --fg-pin-bd: #ff2e88;
        --fg-pin-tx: #d61f69;
        --fg-input: #ffffff;
        --fg-hd-bg: linear-gradient(135deg, #fff5fa 0%, #fffdf4 52%, #f0f9ff 100%);
        --fg-hd-tx: #1f1426;
        --fg-hd-sub: #7a5c72;
        --fg-stripe: linear-gradient(90deg, #ff2e88 0%, #ff2e88 38%, #ffd43b 38%, #ffd43b 66%, #0ea5e9 66%, #0ea5e9 100%);
        --fg-coord-bar: linear-gradient(180deg, #ff2e88 0%, #ffd43b 52%, #0ea5e9 100%);
        --fg-pattern: radial-gradient(rgba(255, 46, 136, 0.055) 1px, transparent 1px);
        border: 1.5px solid #eccde0 !important;
        box-shadow: 0 8px 24px rgba(190, 24, 93, 0.12);
      }
      #${MODAL_ID}[data-skin="prichan-live"].dark {
        --fg-bg: #090a12;
        --fg-card: #121422;
        --fg-card-soft: #181b2e;
        --fg-border: #2a2545;
        --fg-text: #f8fafc;
        --fg-muted: #9b97b8;
        --fg-brand: #ff2e88;
        --fg-brand-tx: #ffffff;
        --fg-green-bg: rgba(14, 165, 233, 0.16);
        --fg-green-bd: rgba(56, 189, 248, 0.45);
        --fg-green-tx: #7dd3fc;
        --fg-pin-bg: rgba(255, 46, 136, 0.16);
        --fg-pin-bd: rgba(255, 46, 136, 0.58);
        --fg-pin-tx: #ff8ec0;
        --fg-input: #0c0e18;
        --fg-hd-bg: #0e101c;
        --fg-hd-tx: #ffffff;
        --fg-hd-sub: #a5a2c4;
        --fg-pattern: radial-gradient(rgba(255, 255, 255, 0.045) 1px, transparent 1px);
        border: 1.5px solid #352b58 !important;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255, 46, 136, 0.18);
      }

      /* 海报级顶栏：大气留白 + 几何星芒水印 + 英文微标 */
      #${MODAL_ID} .fg-hd {
        flex: 0 0 auto !important;
        padding: 16px 18px 0 !important;
        background: var(--fg-hd-bg) !important;
        color: var(--fg-hd-tx) !important;
        border-bottom: 1px solid var(--fg-border) !important;
        display: flex !important;
        flex-direction: column !important;
        gap: 12px !important;
        position: relative;
        overflow: hidden;
      }
      #${MODAL_ID}[data-skin="prichan-live"] .fg-hd::after {
        content: "";
        position: absolute;
        right: -24px;
        top: -28px;
        width: 170px;
        height: 170px;
        border-radius: 50%;
        background: radial-gradient(circle, rgba(255, 46, 136, 0.34) 0%, rgba(14, 165, 233, 0.14) 55%, transparent 72%);
        pointer-events: none;
      }
      #${MODAL_ID} .fg-hd-sparkle {
        display: none;
        position: absolute;
        right: 14px;
        top: 6px;
        width: 78px;
        height: 78px;
        color: #ffd43b;
        opacity: 0.18;
        pointer-events: none;
      }
      #${MODAL_ID}[data-skin="prichan-live"] .fg-hd-sparkle { display: block; }
      #${MODAL_ID} .fg-hd-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        position: relative;
        z-index: 1;
      }
      #${MODAL_ID} .fg-brand-wrap {
        display: flex;
        align-items: center;
        gap: 9px;
        min-width: 0;
      }
      #${MODAL_ID} .fg-brand-mark {
        width: 30px;
        height: 30px;
        border-radius: 9px;
        background: var(--fg-card-soft);
        border: 1px solid var(--fg-border);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        color: #ff2e88;
      }
      #${MODAL_ID}[data-skin="prichan-live"] .fg-brand-mark {
        background: linear-gradient(135deg, #ff2e88 0%, #ff70a6 100%);
        border-color: transparent;
        color: #ffd43b;
        box-shadow: 0 4px 12px rgba(255, 46, 136, 0.38);
      }
      #${MODAL_ID} .fg-star-icon { width: 16px; height: 16px; }
      #${MODAL_ID} .fg-title-stack {
        display: flex;
        flex-direction: column;
        min-width: 0;
        line-height: 1.15;
      }
      #${MODAL_ID} .fg-title {
        font-weight: 800;
        font-size: 16px;
        letter-spacing: -0.02em;
        color: var(--fg-hd-tx);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #${MODAL_ID} .fg-subtitle {
        font-size: 9.5px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--fg-hd-sub);
        margin-top: 2px;
        display: flex;
        align-items: center;
        white-space: nowrap;
        gap: 6px;
      }
      #${MODAL_ID} .fg-onair-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #10b981;
        display: inline-block;
      }
      #${MODAL_ID}[data-skin="prichan-live"] .fg-onair-dot {
        background: #ffd43b;
        box-shadow: 0 0 8px #ffd43b;
      }
      #${MODAL_ID} .fg-hd-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      #${MODAL_ID} .fg-skin-toggle {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border-radius: 999px;
        padding: 5px 11px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        border: 1px solid var(--fg-border);
        background: var(--fg-card-soft);
        color: var(--fg-text);
        white-space: nowrap;
        transition: transform 0.12s ease, background 0.14s ease;
      }
      #${MODAL_ID} .fg-skin-toggle:active { transform: scale(0.95); }
      #${MODAL_ID}[data-skin="prichan-live"] .fg-skin-toggle {
        background: #fffbeb;
        color: #b45309;
        border-color: #fcd34d;
      }
      #${MODAL_ID}[data-skin="prichan-live"].dark .fg-skin-toggle {
        background: rgba(255, 255, 255, 0.12);
        color: #ffd43b;
        border-color: rgba(255, 212, 59, 0.45);
      }
      #${MODAL_ID} .fg-close {
        background: transparent;
        border: 1px solid var(--fg-border);
        color: var(--fg-hd-sub);
        width: 28px;
        height: 28px;
        border-radius: 999px;
        font-size: 16px;
        line-height: 1;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.14s ease, color 0.14s ease;
      }
      #${MODAL_ID}[data-skin="prichan-live"] .fg-close {
        border-color: #ebd0e2;
        color: #7a5c72;
      }
      #${MODAL_ID}[data-skin="prichan-live"].dark .fg-close {
        border-color: rgba(255, 255, 255, 0.22);
        color: #ffffff;
      }
      #${MODAL_ID} .fg-close:hover { background: rgba(128, 128, 128, 0.18); }

      /* 海报下划线式 4 栏导航（更通透、高级，告别厚重灰盒） */
      #${MODAL_ID} .fg-tabs {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 2px;
        position: relative;
        z-index: 1;
      }
      #${MODAL_ID} .fg-tab {
        border: none;
        border-bottom: 2.5px solid transparent;
        background: transparent;
        color: var(--fg-hd-sub);
        font-size: 12px;
        font-weight: 600;
        padding: 8px 4px 10px;
        border-radius: 0;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        transition: color 0.15s ease, border-color 0.15s ease;
      }
      #${MODAL_ID} .fg-tab:hover { color: var(--fg-hd-tx); }
      #${MODAL_ID} .fg-tab svg { width: 14px; height: 14px; flex-shrink: 0; }
      #${MODAL_ID} .fg-tab.active {
        color: var(--fg-hd-tx);
        font-weight: 800;
        border-bottom-color: #ff2e88;
      }
      #${MODAL_ID}[data-skin="prichan-live"] .fg-tab.active {
        color: #e11d74;
        border-bottom-color: #e11d74;
      }
      #${MODAL_ID}[data-skin="prichan-live"].dark .fg-tab.active {
        color: #ffd43b;
        border-bottom-color: #ffd43b;
      }

      /* 主画布区（海报风自带微弱网点底纹） */
      #${MODAL_ID} .fg-body {
        flex: 1 1 0% !important;
        min-height: 0 !important;
        padding: 14px 16px 20px !important;
        background: var(--fg-bg);
        overflow-y: auto !important;
        overflow-x: hidden !important;
        -webkit-overflow-scrolling: touch !important;
        touch-action: pan-y !important;
        overscroll-behavior: contain !important;
        display: flex !important;
        flex-direction: column !important;
        gap: 12px !important;
        scrollbar-width: thin;
        scrollbar-color: var(--fg-border) transparent;
      }
      #${MODAL_ID} .fg-pane { display: none; flex-direction: column; gap: 12px; }
      #${MODAL_ID} .fg-pane.active { display: flex; }

      /* 杂志编号级 Bento 仪表条 */
      #${MODAL_ID} .fg-kpi-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
      }
      #${MODAL_ID} .fg-kpi {
        background: var(--fg-card);
        border: 1px solid var(--fg-border);
        border-radius: 12px;
        padding: 11px 13px;
        display: flex;
        flex-direction: column;
        gap: 3px;
        position: relative;
        overflow: hidden;
        cursor: pointer;
        text-align: left;
        transition: border-color 0.14s ease, transform 0.12s ease;
      }
      #${MODAL_ID} .fg-kpi:hover { border-color: #ff2e88; }
      #${MODAL_ID} .fg-kpi:active { transform: scale(0.98); }
      #${MODAL_ID} .fg-skin-toggle.paused { opacity: 0.65; }
      #${MODAL_ID}[data-skin="prichan-live"] .fg-kpi:nth-child(1) { border-top: 3px solid #ff2e88; }
      #${MODAL_ID}[data-skin="prichan-live"] .fg-kpi:nth-child(2) { border-top: 3px solid #ffd43b; }
      #${MODAL_ID}[data-skin="prichan-live"] .fg-kpi:nth-child(3) { border-top: 3px solid #0ea5e9; }
      #${MODAL_ID} .fg-kpi-label {
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--fg-muted);
      }
      #${MODAL_ID} .fg-kpi-val {
        font-size: 21px;
        font-weight: 900;
        letter-spacing: -0.03em;
        line-height: 1.15;
        color: var(--fg-text);
      }

      #${MODAL_ID} .fg-card {
        background: var(--fg-card);
        border: 1px solid var(--fg-border);
        border-radius: 14px;
        padding: 14px 16px;
      }
      #${MODAL_ID} .fg-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        margin-bottom: 9px;
      }
      #${MODAL_ID} .fg-row:last-child { margin-bottom: 0; }



      #${MODAL_ID} .fg-cat-btn.sel {
        background: var(--fg-brand) !important;
        color: var(--fg-brand-tx) !important;
        border-color: var(--fg-brand) !important;
      }
      #${MODAL_ID} .fg-cat-btn.sel .fg-cat-ct {
        color: var(--fg-brand-tx) !important;
        opacity: 0.85;
      }

      /* 舒展去边框分割线列表 + 吸底紧凑分页栏 */
      #${MODAL_ID} .fg-work-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 9px;
      }
      @media (max-width: 520px) {
        #${MODAL_ID} .fg-work-grid { grid-template-columns: 1fr; }
      }
      #${MODAL_ID} .fg-perf-hud {
        display: none;
        position: fixed;
        left: 12px;
        bottom: 12px;
        z-index: 2147483647;
        padding: 4px 9px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.86);
        color: #f8fafc;
        font-size: 11px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        pointer-events: none;
        box-shadow: 0 2px 8px rgba(0,0,0,0.28);
      }
            #${MODAL_ID} .fg-franchise-bar {
        display: none; align-items: center; justify-content: space-between; gap: 8px;
        padding: 6px 10px; margin-bottom: 6px; border-radius: 9px;
        background: var(--fg-card-soft); border: 1px solid var(--fg-border); font-size: 12px;
      }
      #${MODAL_ID} .fg-franchise-card {
        border-color: var(--fg-pin-bd) !important;
        background: var(--fg-pin-bg) !important;
      }
      #${MODAL_ID} .fg-franchise-tag {
        display: inline-block; font-size: 10px; font-weight: 700; padding: 1px 5px;
        border-radius: 5px; background: var(--fg-brand); color: var(--fg-brand-tx);
        margin-right: 4px; vertical-align: 1px;
      }
      #${MODAL_ID} .fg-work-card { contain: layout style paint;
        padding: 11px 13px !important;
        border-radius: 10px !important;
        transition: border-color 0.14s ease, transform 0.12s ease;
      }
      #${MODAL_ID} .fg-work-card:hover { border-color: #ff2e88 !important; }
      #${MODAL_ID} .fg-list, #${MODAL_ID} #fg_outfit_list {
        gap: 0 !important;
        border-top: 1px solid var(--fg-border);
      }
      #${MODAL_ID} .fg-list > div, #${MODAL_ID} .fg-char-row {
        border: none !important;
        border-bottom: 1px solid var(--fg-border) !important;
        border-radius: 0 !important;
        background: transparent !important;
        padding: 11px 6px !important;
      }
      #${MODAL_ID} .fg-coord-row {
        border: none !important;
        border-bottom: 1px solid var(--fg-border) !important;
        border-radius: 0 !important;
        background: transparent !important;
        padding: 12px 6px 12px 14px !important;
      }
      #${MODAL_ID} .fg-coord-row.worn {
        background: var(--fg-pin-bg) !important;
        border-radius: 8px !important;
        margin: 4px 0;
      }
      #${MODAL_ID} .fg-pager, #${MODAL_ID} .fg-sticky-pager {
        position: sticky;
        bottom: -18px;
        z-index: 4;
        background: var(--fg-card);
        border-top: 1px solid var(--fg-border);
        margin: 8px -16px -14px;
        padding: 9px 16px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 12px;
      }
      #${MODAL_ID} .fg-breadcrumb {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding-bottom: 10px;
        margin-bottom: 10px;
        border-bottom: 1px solid var(--fg-border);
      }
      #${MODAL_ID} .fg-outfit-send-preview {
        margin-top: 8px;
        padding: 8px 10px;
        border-radius: 8px;
        background: var(--fg-card-soft);
        border: 1px solid var(--fg-border);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11px;
        line-height: 1.5;
        color: var(--fg-muted);
        white-space: pre-wrap;
        word-break: break-word;
      }

      /* 单行横向滑动分类胶囊轨（消灭多行杂乱小框！） */
      #${MODAL_ID} #fg_outfit_cats, #${MODAL_ID} #fg_outfit_subs {
        display: flex;
        flex-wrap: nowrap;
        overflow-x: auto;
        gap: 6px;
        padding-bottom: 4px;
        margin-top: 2px;
        scrollbar-width: none;
      }
      #${MODAL_ID} #fg_outfit_cats::-webkit-scrollbar, #${MODAL_ID} #fg_outfit_subs::-webkit-scrollbar { display: none; }
      #${MODAL_ID} #fg_outfit_cats .fg-btn, #${MODAL_ID} #fg_outfit_subs .fg-btn { flex-shrink: 0; border-radius: 999px; min-height: 28px; padding: 4px 10px; }
      #${MODAL_ID} #fg_outfit_subs.fg-subs-expanded { flex-wrap: wrap !important; overflow-x: visible !important; }
      #${MODAL_ID} #fg_outfit_subs:not(.fg-subs-expanded) { -webkit-mask-image: linear-gradient(to right, #000 90%, transparent 100%); mask-image: linear-gradient(to right, #000 90%, transparent 100%); padding-right: 18px; }

      /* Coord 时尚票根换装卡 */
      #${MODAL_ID} .fg-coord-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding: 11px 13px 11px 16px;
        border-radius: 11px;
        border: 1px solid var(--fg-border);
        background: var(--fg-card);
        position: relative;
        overflow: hidden;
        transition: border-color 0.14s ease, transform 0.12s ease;
      }
      #${MODAL_ID} .fg-coord-row::before {
        content: "";
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 4px;
        background: var(--fg-coord-bar);
      }
      #${MODAL_ID} .fg-coord-row.worn {
        border-color: var(--fg-pin-bd);
        background: var(--fg-pin-bg);
      }
      #${MODAL_ID} .fg-otag-pill {
        display: inline-block;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
        padding: 1px 6px;
        border-radius: 4px;
        background: var(--fg-card-soft);
        color: var(--fg-muted);
        margin-top: 4px;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      #${MODAL_ID} .fg-btn {
        background: var(--fg-brand);
        color: var(--fg-brand-tx);
        border: 1px solid transparent;
        border-radius: 999px;
        padding: 6px 13px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        transition: transform 0.12s ease, opacity 0.14s ease, background 0.14s ease;
      }
      #${MODAL_ID} .fg-btn:hover { opacity: 0.90; }
      #${MODAL_ID} .fg-btn:active { transform: scale(0.95); }
      #${MODAL_ID} .fg-btn:disabled { opacity: 0.40; cursor: not-allowed; }
      #${MODAL_ID} .fg-btn.sec {
        background: var(--fg-card-soft);
        color: var(--fg-text);
        border: 1px solid var(--fg-border);
      }
      #${MODAL_ID} .fg-btn.green { background: var(--fg-brand); color: var(--fg-brand-tx); }
      #${MODAL_ID}[data-skin="prichan-live"] .fg-hd .fg-btn.green {
        background: #ff2e88;
        color: #ffffff;
        box-shadow: 0 3px 10px rgba(255, 46, 136, 0.35);
      }
      #${MODAL_ID} .fg-btn.danger { background: #dc2626; color: #ffffff; }
      #${MODAL_ID} .fg-btn.sm { padding: 5px 11px; font-size: 11.5px; }

      #${MODAL_ID} .fg-input, #${MODAL_ID} .fg-select, #${MODAL_ID} .fg-textarea {
        background: var(--fg-input);
        color: var(--fg-text);
        border: 1px solid var(--fg-border);
        border-radius: 10px;
        padding: 8px 12px;
        font-size: 12.5px;
        outline: none;
        transition: border-color 0.14s ease;
      }
      #${MODAL_ID} .fg-input:focus, #${MODAL_ID} .fg-select:focus, #${MODAL_ID} .fg-textarea:focus {
        border-color: #ff2e88;
      }
      #${MODAL_ID} .fg-input { flex: 1; min-width: 130px; }
      #${MODAL_ID} .fg-textarea { width: 100%; box-sizing: border-box; min-height: 70px; resize: vertical; }

      @media (max-width: 480px) {
        #${MODAL_ID} .fg-hd { padding: 13px 13px 0 !important; gap: 10px !important; }
        #${MODAL_ID} .fg-brand-mark { width: 26px; height: 26px; }
        #${MODAL_ID} .fg-title { font-size: 14.5px; }
        #${MODAL_ID} .fg-subtitle { font-size: 8.5px; letter-spacing: 0.10em; }
        #${MODAL_ID} .fg-skin-toggle { padding: 4px 8px; font-size: 10.5px; }
        #${MODAL_ID} .fg-hd .fg-btn.sm { padding: 4px 9px; font-size: 10.5px; }
        #${MODAL_ID} .fg-tab { font-size: 11.5px; gap: 3px; padding: 7px 2px 9px; }
        #${MODAL_ID} .fg-kpi-val { font-size: 18px; }
      }

      #${MODAL_ID} .fg-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
      #${MODAL_ID} { --fg-base: 13px; font-size: calc(var(--fg-base) * var(--fg-fs, 1)); -webkit-font-smoothing: auto; text-rendering: auto; }
      #${MODAL_ID} .fg-body { font-size: calc(var(--fg-base) * var(--fg-fs, 1)); }
      #${MODAL_ID} .fg-btn { font-size: calc(var(--fg-base) * 0.92 * var(--fg-fs, 1)); }
      #${MODAL_ID} .fg-btn.sm { font-size: calc(var(--fg-base) * 0.88 * var(--fg-fs, 1)); }
      #${MODAL_ID} .fg-chip { font-size: calc(var(--fg-base) * 0.92 * var(--fg-fs, 1)); }
      #${MODAL_ID} .fg-input, #${MODAL_ID} .fg-select { font-size: calc(var(--fg-base) * 0.92 * var(--fg-fs, 1)); max-width: 100%; box-sizing: border-box; }
      #${MODAL_ID} label { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; max-width: 100%; }
      #${MODAL_ID} input[type="checkbox"] {
        -webkit-appearance: none !important;
        appearance: none !important;
        display: inline-grid !important;
        place-content: center !important;
        width: 17px !important;
        height: 17px !important;
        min-width: 17px !important;
        min-height: 17px !important;
        margin: 0 !important;
        padding: 0 !important;
        border-radius: 5px !important;
        border: 1.8px solid var(--fg-muted, #94a3b8) !important;
        background: var(--fg-input, #ffffff) !important;
        box-shadow: none !important;
        cursor: pointer !important;
        flex-shrink: 0 !important;
        vertical-align: middle !important;
        position: relative !important;
        transition: background 0.14s ease, border-color 0.14s ease !important;
      }
      #${MODAL_ID} input[type="checkbox"]::before,
      #${MODAL_ID} input[type="checkbox"]::after {
        content: "" !important;
        display: none !important;
      }
      #${MODAL_ID} input[type="checkbox"]:checked {
        background: var(--fg-brand, #e11d74) !important;
        border-color: var(--fg-brand, #e11d74) !important;
      }
      #${MODAL_ID} input[type="checkbox"]:checked::after {
        content: "" !important;
        display: block !important;
        width: 4.5px !important;
        height: 8.5px !important;
        border: solid var(--fg-brand-tx, #ffffff) !important;
        border-width: 0 2.2px 2.2px 0 !important;
        transform: rotate(45deg) translate(-0.5px, -0.8px) !important;
        background: transparent !important;
      }
      #${MODAL_ID} .fg-muted { font-size: calc(11.5px * var(--fg-fs, 1)); }
      #${MODAL_ID} .fg-work-title, #${MODAL_ID} .fg-work-card strong { font-size: calc(13px * var(--fg-fs, 1)); }
      #${MODAL_ID} .fg-kw-line { margin-top: 4px; font-size: calc(11.5px * var(--fg-fs, 1)); color: var(--fg-muted); line-height: 1.45; word-break: break-word; }
      #${MODAL_ID} .fg-char-card { display: flex; flex-direction: column; gap: 6px; width: 100%; box-sizing: border-box; }
      #${MODAL_ID} .fg-char-head { display: flex; align-items: center; gap: 6px; min-width: 0; width: 100%; }
      #${MODAL_ID} .fg-char-name { font-size: calc(13.5px * var(--fg-fs, 1)); font-weight: 700; color: var(--fg-text); white-space: nowrap; flex-shrink: 0; max-width: 55%; overflow: hidden; text-overflow: ellipsis; }
      #${MODAL_ID} .fg-tax-bar {
        display: none; align-items: center; gap: 5px; margin-bottom: 8px;
        overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none;
        padding: 2px 0;
      }
      #${MODAL_ID} .fg-tax-bar::-webkit-scrollbar { display: none; }
      #${MODAL_ID} .fg-tax-pill {
        flex: 0 0 auto; padding: 4px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
        border: 1px solid var(--fg-border); background: var(--fg-card-soft); color: var(--fg-tx);
        cursor: pointer; white-space: nowrap; line-height: 1.3;
      }
      #${MODAL_ID} .fg-tax-pill.active {
        background: var(--fg-brand); color: var(--fg-brand-tx); border-color: var(--fg-brand);
      }
      #${MODAL_ID} .fg-tax-dim {
        flex: 0 0 auto; padding: 4px 8px; border-radius: 7px; font-size: 11px; font-weight: 700;
        border: 1px dashed var(--fg-brand); background: transparent; color: var(--fg-brand);
        cursor: pointer; white-space: nowrap;
      }
      #${MODAL_ID} .fg-skin-badge {
        display: inline-flex; align-items: center; gap: 3px; font-size: 11px; font-weight: 700;
        padding: 2px 7px; border-radius: 999px; background: var(--fg-pin-bg);
        border: 1px solid var(--fg-pin-bd); color: var(--fg-brand); cursor: pointer; flex-shrink: 0;
      }
      #${MODAL_ID} .fg-skin-children {
        margin: 4px 0 2px 10px; padding-left: 8px; border-left: 2px solid var(--fg-pin-bd);
        display: flex; flex-direction: column; gap: 6px;
      }
      #${MODAL_ID} .fg-char-heat-pill.zero { background:rgba(148,163,184,0.14); color:#94a3b8; font-weight:500; }
      .fg-char-heat-pill { display:inline-flex; align-items:center; gap:2px; font-size:11px; padding:1px 6px; border-radius:999px; background:rgba(249,115,22,0.12); color:#ea580c; font-weight:600; flex-shrink:0; font-variant-numeric:tabular-nums; }
      .fg-char-work-pill { display: inline-block; font-size: calc(10.5px * var(--fg-fs, 1)); color: var(--fg-muted); background: rgba(128,128,128,.09); border: 1px solid var(--fg-border); border-radius: 999px; padding: 1px 7px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
      #${MODAL_ID} .fg-char-foot { display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex-wrap: wrap; }
      #${MODAL_ID} .fg-kw-badge { display: inline-block; padding: 1px 6px; margin: 1px 4px 1px 0; border-radius: 999px; font-size: 10.5px; background: rgba(128,128,128,.12); color: var(--fg-text); border: 1px solid var(--fg-border); }
      #${MODAL_ID} .fg-kw-badge.direct { background: rgba(16,185,129,.12); border-color: rgba(16,185,129,.35); color: #059669; }
      #${MODAL_ID}.dark .fg-kw-badge.direct { color: #34d399; }
      #${MODAL_ID} .fg-kw-drawer { margin-top: 8px; padding: 10px 12px; border-radius: 10px; background: rgba(128,128,128,.06); border: 1px solid var(--fg-border); font-size: 11.5px; line-height: 1.55; }
      #${MODAL_ID} .fg-kw-drawer-sec { margin-top: 6px; }
      #${MODAL_ID} .fg-kw-drawer-sec:first-child { margin-top: 0; }
      #${MODAL_ID} .fg-kw-drawer pre { margin: 4px 0 0; padding: 8px; border-radius: 8px; background: var(--fg-bg); border: 1px solid var(--fg-border); font-size: 11px; white-space: pre-wrap; word-break: break-word; max-height: 140px; overflow: auto; }
      #${MODAL_ID} .fg-item-wrap { contain: layout style; padding: 8px 0; border-bottom: 1px solid var(--fg-border); }
      #${MODAL_ID} .fg-item-wrap:last-child { border-bottom: none; }
      #${MODAL_ID} .fg-item-wrap > .fg-item { border-bottom: none; padding: 0; }
      #${MODAL_ID} .fg-item-actions { display: flex; gap: 6px; align-items: center; flex-shrink: 0; }
      #${MODAL_ID} .fg-batch-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 6px 0 8px; padding: 7px 9px; border-radius: 9px; background: rgba(128,128,128,.08); border: 1px dashed var(--fg-border); }
      #${MODAL_ID} .fg-batch-bar .fg-btn:disabled { opacity: .45; cursor: not-allowed; }
      #${MODAL_ID} .fg-chip.selectable { user-select: none; cursor: pointer; }
      #${MODAL_ID} .fg-chip.selectable.sel { outline: 2px solid var(--fg-accent, #10b981); outline-offset: 1px; background: rgba(16,185,129,.18) !important; border-color: rgba(16,185,129,.6) !important; font-weight: 600; }
      #${MODAL_ID} .fg-chip.blk.floor-hit { border-color: rgba(245,158,11,.7) !important; background: rgba(245,158,11,.14) !important; }
      #${MODAL_ID} .fg-floor-tag { display: inline-block; margin-left: 4px; padding: 0 5px; border-radius: 999px; font-size: 10px; background: rgba(245,158,11,.24); color: #b45309; font-weight: 600; }
      #${MODAL_ID}.dark .fg-floor-tag { color: #fbbf24; }
      #${MODAL_ID} .fg-chip {
        background: var(--fg-green-bg);
        color: var(--fg-green-tx);
        border: 1px solid var(--fg-green-bd);
        border-radius: 999px;
        padding: 3px 10px;
        font-size: 12px;
        font-weight: 500;
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      #${MODAL_ID} .fg-chip.pin {
        background: var(--fg-pin-bg);
        color: var(--fg-pin-tx);
        border-color: var(--fg-pin-bd);
      }
      #${MODAL_ID} .fg-chip.blk {
        background: var(--fg-card-soft);
        color: var(--fg-muted);
        border-color: var(--fg-border);
        text-decoration: line-through;
      }
      #${MODAL_ID} .fg-chip.work {
        background: var(--fg-card-soft);
        color: var(--fg-text);
        border-color: var(--fg-border);
        cursor: pointer;
      }
      #${MODAL_ID} .fg-chip.work.sel {
        background: var(--fg-accent);
        color: #fff;
        border-color: var(--fg-accent);
      }
      #${MODAL_ID} .fg-chip button {
        background: none;
        border: none;
        color: inherit;
        cursor: pointer;
        padding: 0 2px;
        font-size: 13px;
      }

      #${MODAL_ID} .fg-muted { color: var(--fg-muted); font-size: 11.5px; line-height: 1.5; }
      #${MODAL_ID} .fg-preview {
        margin-top: 6px;
        background: var(--fg-input);
        border: 1px solid var(--fg-border);
        border-radius: 9px;
        padding: 8px 10px;
        font-size: 11.5px;
        color: var(--fg-text);
        white-space: pre-wrap;
        word-break: break-word;
        max-height: 260px;
        overflow-y: auto;
      }
      #${MODAL_ID} .fg-list {
        max-height: clamp(220px, calc(var(--fg-vh, 800px) - 330px), 640px);
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
        margin-top: 6px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      #${MODAL_ID} .fg-item {
        background: var(--fg-input);
        border: 1px solid var(--fg-border);
        border-radius: 9px;
        padding: 7px 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      /* 4等分大类分段条（绝不折行） */
      #${MODAL_ID} .fg-cat-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 5px;
        margin-bottom: 8px;
      }
      #${MODAL_ID} .fg-cat-btn {
        border: 1px solid var(--fg-border);
        background: var(--fg-card-soft);
        color: var(--fg-text);
        border-radius: 10px;
        padding: 6px 2px;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1px;
        line-height: 1.2;
        transition: all 0.14s ease;
      }
      #${MODAL_ID} .fg-cat-btn .fg-cat-lb { font-size: 11.5px; font-weight: 700; white-space: nowrap; }
      #${MODAL_ID} .fg-cat-btn .fg-cat-ct { font-size: 10px; color: var(--fg-muted); }
      #${MODAL_ID} .fg-cat-btn.sel {
        background: var(--fg-accent);
        border-color: var(--fg-accent);
        color: #fff;
        box-shadow: 0 3px 10px rgba(37, 99, 235, 0.22);
      }
      #${MODAL_ID} .fg-cat-btn.sel .fg-cat-ct { color: rgba(255, 255, 255, 0.85); }

      /* 子风格横向滑动细条（不占纵向空间） */
      #${MODAL_ID} .fg-sub-scroll {
        display: flex;
        flex-wrap: nowrap;
        gap: 6px;
        overflow-x: auto;
        padding-bottom: 4px;
        margin-bottom: 6px;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: none;
      }
      #${MODAL_ID} .fg-sub-scroll::-webkit-scrollbar { display: none; }
      #${MODAL_ID} .fg-sub-pill {
        flex: 0 0 auto;
        border: 1px solid var(--fg-border);
        background: var(--fg-input);
        color: var(--fg-muted);
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
      }
      #${MODAL_ID} .fg-sub-pill.sel {
        background: var(--fg-accent-soft);
        color: var(--fg-accent);
        border-color: var(--fg-accent);
      }

      /* 搜索与排序单行工具条 */
      #${MODAL_ID} .fg-toolbar {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: nowrap;
        margin-bottom: 8px;
      }
      #${MODAL_ID} .fg-toolbar .fg-input {
        min-width: 0;
        flex: 1;
        padding: 6px 10px;
        font-size: 12px;
      }
      #${MODAL_ID} .fg-toolbar .fg-select {
        flex: 0 0 auto;
        padding: 6px 8px;
        font-size: 11.5px;
      }

      /* 2列整齐作品卡片网格（告别杂乱胶囊堆） */
      #${MODAL_ID} .fg-work-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 7px;
        max-height: clamp(220px, calc(var(--fg-vh, 800px) - 340px), 620px);
        overflow-y: auto;
        padding: 2px 1px;
        -webkit-overflow-scrolling: touch;
      }
      @media (min-width: 760px) {
        #${MODAL_ID} .fg-work-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
      }
      /* v3.6.0 结构与排版精修：单行导航、去重套框、4pt 呼吸留白、单一滚动与移动端安全区 */
      #${MODAL_ID} .fg-tabs { flex-wrap: nowrap !important; overflow-x: auto !important; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
      #${MODAL_ID} .fg-tabs::-webkit-scrollbar { display: none; }
      #${MODAL_ID} .fg-tab { flex: 0 0 auto; white-space: nowrap; }
      #${MODAL_ID} .fg-work-card { padding: 11px 12px !important; border-radius: 12px !important; gap: 6px !important; }
      #${MODAL_ID} .fg-wc-name { font-size: 13.5px !important; font-weight: 600 !important; line-height: 1.38 !important; letter-spacing: -0.01em; }
      #${MODAL_ID} .fg-wc-meta { margin-top: 2px; font-size: 11.5px !important; }
      #${MODAL_ID} .fg-wc-yr { background: transparent !important; border: none !important; padding: 0 !important; font-size: 11px !important; max-width: none !important; opacity: 0.78; }
      #${MODAL_ID} .fg-wc-series-meta { color: var(--fg-accent) !important; font-weight: 600; opacity: 0.92 !important; }
      #${MODAL_ID} .fg-wc-cnt { font-size: 11.5px !important; font-weight: 500; font-variant-numeric: tabular-nums; }
      @media (max-width: 640px) {
        #${MODAL_ID} {
          max-width: 100% !important;
          height: calc(var(--fg-vh, 800px) - max(16px, env(safe-area-inset-top, 0px)) - max(12px, env(safe-area-inset-bottom, 0px))) !important;
          margin-top: env(safe-area-inset-top, 0px);
          border-radius: 16px !important;
        }
        #${MODAL_ID} .fg-hd { padding: max(12px, env(safe-area-inset-top, 0px)) 12px 0 !important; gap: 8px !important; }
        #${MODAL_ID} .fg-body { padding-bottom: max(20px, calc(14px + env(safe-area-inset-bottom, 0px))) !important; }
        #${MODAL_ID} .fg-cmd-jump { display: none !important; }
        #${MODAL_ID} .fg-hd-actions { gap: 4px; }
        #${MODAL_ID} .fg-title { font-size: 15px; }
        #${MODAL_ID} .fg-subtitle { font-size: 9px; letter-spacing: 0.05em; }
        #${MODAL_ID} .fg-skin-toggle { padding: 4px 8px; font-size: 10.5px; }
        #${MODAL_ID} .fg-work-grid {
          max-height: none !important;
          overflow-y: visible !important;
          gap: 10px !important;
        }
        #${MODAL_ID} .fg-list {
          max-height: none !important;
          overflow-y: visible !important;
        }
      }
      #${MODAL_ID} .fg-work-card {
        background: var(--fg-input);
        border: 1px solid var(--fg-border);
        border-radius: 10px;
        padding: 7px 9px;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
        text-align: left;
        transition: border-color 0.14s ease, background 0.14s ease;
      }
      #${MODAL_ID} .fg-work-card.sel {
        background: var(--fg-accent-soft);
        border-color: var(--fg-accent);
        box-shadow: inset 3px 0 0 var(--fg-accent);
      }
      #${MODAL_ID} .fg-wc-name {
        font-size: 12.5px;
        font-weight: 600;
        color: var(--fg-text);
        line-height: 1.35;
        white-space: normal;
        word-break: break-word;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      #${MODAL_ID} .fg-work-card.sel .fg-wc-name { color: var(--fg-accent); }
      #${MODAL_ID} .fg-wc-meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        font-size: 10.5px;
        color: var(--fg-muted);
      }
      #${MODAL_ID} .fg-wc-yr {
        background: var(--fg-card);
        border: 1px solid var(--fg-border);
        border-radius: 5px;
        padding: 0 5px;
        font-size: 10px;
        color: var(--fg-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 72%;
      }
      #${MODAL_ID} .fg-wc-cnt {
        font-weight: 600;
        color: var(--fg-muted);
        white-space: nowrap;
      }

      /* 永不折行的简洁三段分页栏 */
      #${MODAL_ID} .fg-pager {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: nowrap;
        gap: 8px;
        margin-top: 9px;
        padding-top: 8px;
        border-top: 1px solid var(--fg-border);
      }
      #${MODAL_ID} .fg-pager button {
        flex: 0 0 auto;
        white-space: nowrap;
      }
      #${MODAL_ID} .fg-pager button:disabled {
        opacity: 0.42;
        cursor: not-allowed;
      }
      #${MODAL_ID} .fg-pager-txt {
        font-size: 11.5px;
        color: var(--fg-muted);
        white-space: nowrap;
        text-align: center;
      }
      #${MODAL_ID} summary { cursor: pointer; font-weight: 600; color: var(--fg-accent); user-select: none; }

      /* ================================================================
         STEP 1 · Editorial Studio 现代设计系统与桌面工作台升级
         ================================================================ */
      #${MODAL_ID} {
        border-radius: 16px !important;
        box-shadow: 0 22px 60px rgba(8, 10, 18, 0.24), 0 0 0 1px rgba(255, 255, 255, 0.06) inset !important;
      }
      #${MODAL_ID}::before {
        height: 2px;
        flex: 0 0 2px;
        opacity: 0.92;
      }
      #${MODAL_ID}.dark {
        --fg-bg: #0c0d12;
        --fg-card: #13151d;
        --fg-card-soft: #1a1d28;
        --fg-border: rgba(255, 255, 255, 0.09);
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.56), 0 1px 0 rgba(255, 255, 255, 0.06) inset !important;
      }
      #${MODAL_ID}[data-skin="prichan-live"] {
        border-width: 1px !important;
        box-shadow: 0 20px 52px rgba(190, 24, 93, 0.14), 0 0 0 1px rgba(255, 46, 136, 0.08) !important;
      }
      #${MODAL_ID}[data-skin="prichan-live"].dark {
        border-width: 1px !important;
        --fg-border: rgba(255, 112, 166, 0.20);
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.58), 0 0 0 1px rgba(255, 46, 136, 0.22) !important;
      }
      #${MODAL_ID} .fg-hd {
        padding: 14px 20px 0 !important;
        gap: 10px !important;
      }
      #${MODAL_ID} .fg-card {
        border-radius: 13px;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
        transition: border-color 0.16s ease, box-shadow 0.16s ease;
      }
      #${MODAL_ID}.dark .fg-card {
        box-shadow: 0 1px 0 rgba(255, 255, 255, 0.035) inset;
      }
      #${MODAL_ID} .fg-kpi {
        border-radius: 13px;
        padding: 12px 15px;
        position: relative;
        overflow: hidden;
      }
      #${MODAL_ID} .fg-kpi:hover {
        border-color: var(--fg-pop);
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.06);
      }
      #${MODAL_ID}.dark .fg-kpi:hover {
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
      }
      #${MODAL_ID} .fg-tab {
        border-radius: 8px 8px 0 0;
        padding: 8px 8px 10px;
        transition: color 0.15s ease, background 0.15s ease, border-color 0.15s ease;
      }
      #${MODAL_ID} .fg-tab:hover {
        background: rgba(128, 128, 128, 0.07);
      }
      #${MODAL_ID} .fg-tab.active {
        background: rgba(225, 29, 116, 0.06);
      }
      #${MODAL_ID}.dark .fg-tab.active {
        background: rgba(255, 46, 136, 0.10);
      }

      /* 状态工作台布局容器：窄屏单栏，宽屏双栏 */
      #${MODAL_ID} .fg-status-workbench,
      #${MODAL_ID} .fg-status-col-left,
      #${MODAL_ID} .fg-status-col-right {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: 0;
      }

      /* ================================================================
         STEP 2 · 精致视觉细节、快捷直搜入口与双端服装网格
         ================================================================ */
      #${MODAL_ID} .fg-body {
        background-image: radial-gradient(rgba(128, 128, 128, 0.08) 1px, transparent 1px);
        background-size: 18px 18px;
      }
      #${MODAL_ID}.dark .fg-body {
        background-image: radial-gradient(rgba(255, 255, 255, 0.045) 1px, transparent 1px);
        background-size: 18px 18px;
      }
      #${MODAL_ID} .fg-kpi::before {
        content: "";
        position: absolute;
        left: 0; top: 0; right: 0;
        height: 2.5px;
        opacity: 0.9;
      }
      #${MODAL_ID} #fg_kpi_btn_works::before { background: linear-gradient(90deg, #6366f1, #0ea5e9); }
      #${MODAL_ID} #fg_kpi_btn_scan::before  { background: linear-gradient(90deg, #10b981, #34d399); }
      #${MODAL_ID} #fg_kpi_btn_outfits::before { background: linear-gradient(90deg, #ff2e88, #f59e0b); }
      #${MODAL_ID} .fg-kpi-val {
        font-size: 20px;
        font-weight: 800;
        letter-spacing: -0.02em;
      }
      #${MODAL_ID} .fg-input:focus, #${MODAL_ID} .fg-select:focus, #${MODAL_ID} .fg-textarea:focus {
        outline: none;
        border-color: var(--fg-pop);
        box-shadow: 0 0 0 3px rgba(225, 29, 116, 0.14);
      }
      #${MODAL_ID} .fg-cmd-jump {
        display: none;
        align-items: center;
        gap: 6px;
        margin-left: auto;
        margin-bottom: 6px;
        padding: 5px 10px;
        border-radius: 9px;
        border: 1px solid var(--fg-border);
        background: var(--fg-card-soft);
        color: var(--fg-muted);
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
      }
      #${MODAL_ID} .fg-cmd-jump svg { width: 13px; height: 13px; flex-shrink: 0; }
      #${MODAL_ID} .fg-cmd-jump:hover {
        border-color: var(--fg-pop);
        color: var(--fg-text);
        background: var(--fg-card);
      }
      #${MODAL_ID} .fg-kbd {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 10px;
        padding: 1px 5px;
        border-radius: 5px;
        border: 1px solid var(--fg-border);
        background: var(--fg-card);
        color: var(--fg-muted);
      }
      #${MODAL_ID} .fg-outfit-grid {
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      #${MODAL_ID} .fg-work-card:hover {
        border-color: var(--fg-pop);
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);
      }
      #${MODAL_ID}.dark .fg-work-card:hover {
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
      }

      /* ================================================================
         STEP 3 · 手机端 Segmented 胶囊导航 + 精致 KPI + 轻量切换微动效
         ================================================================ */
      @keyframes fgPaneIn {
        from { opacity: 0.35; }
        to   { opacity: 1; }
      }
      #${MODAL_ID} .fg-pane.active {
        animation: fgPaneIn 0.16s ease-out;
      }
      @media (max-width: 919px) {
        #${MODAL_ID} .fg-hd {
          padding: 12px 12px 10px !important;
          gap: 9px !important;
        }
        #${MODAL_ID} .fg-tabs {
          grid-template-columns: repeat(5, minmax(0, 1fr)) auto;
          align-items: center;
          background: var(--fg-card-soft);
          border: 1px solid var(--fg-border);
          border-radius: 12px;
          padding: 3px;
          gap: 3px;
        }
        #${MODAL_ID} .fg-tab {
          border-bottom: none !important;
          border-radius: 9px;
          padding: 7px 2px;
          font-size: 11.5px;
          gap: 4px;
        }
        #${MODAL_ID} .fg-tab.active {
          background: var(--fg-card) !important;
          color: var(--fg-hd-tx) !important;
          box-shadow: 0 1px 4px rgba(15, 23, 42, 0.08);
        }
        #${MODAL_ID}.dark .fg-tab.active {
          background: #232736 !important;
          color: #ffffff !important;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
        }
        #${MODAL_ID}[data-skin="prichan-live"] .fg-tab.active {
          color: #e11d74 !important;
        }
        #${MODAL_ID}[data-skin="prichan-live"].dark .fg-tab.active {
          color: #ffd43b !important;
        }
        #${MODAL_ID} .fg-cmd-jump {
          display: inline-flex;
          position: relative;
          padding: 5px 9px;
          margin: 0;
          border-radius: 9px;
          justify-content: center;
          flex-shrink: 0;
        }
        #${MODAL_ID} .fg-cmd-jump .fg-cmd-txt,
        #${MODAL_ID} .fg-cmd-jump .fg-kbd {
          display: none;
        }
        #${MODAL_ID} .fg-kpi-grid {
          gap: 7px;
        }
        #${MODAL_ID} .fg-kpi {
          padding: 10px 9px;
          border-radius: 12px;
        }
        #${MODAL_ID} .fg-kpi-label {
          font-size: 10px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        #${MODAL_ID} .fg-kpi-val {
          font-size: 17px;
        }
      }

      @media (max-width: 639px) {
        #${BACKDROP_ID} {
          padding:
            calc(10px + max(env(safe-area-inset-top, 0px), var(--tt-inset-top, 0px)))
            calc(6px + max(env(safe-area-inset-right, 0px), var(--tt-inset-right, 0px)))
            calc(10px + max(env(safe-area-inset-bottom, 0px), var(--tt-inset-bottom, 0px), var(--tt-ime-bottom, 0px)))
            calc(6px + max(env(safe-area-inset-left, 0px), var(--tt-inset-left, 0px))) !important;
        }
        #${MODAL_ID} {
          max-width: 100% !important;
          height: calc(var(--fg-vh, 720px) - 20px) !important;
          border-radius: 14px !important;
        }
      }

      @media (min-width: 640px) and (max-width: 919px) {
        #${MODAL_ID} {
          max-width: min(96vw, 880px) !important;
          height: min(calc(var(--fg-vh, 800px) - 28px), 92vh) !important;
        }
      }

      @media (min-width: 920px) {
        #${BACKDROP_ID} {
          align-items: center !important;
          padding: 20px 24px !important;
        }
        #${MODAL_ID} {
          --fg-base: 14px;
          font-size: calc(14px * var(--fg-fs, 1));
          line-height: 1.58;
          max-width: min(92vw, 1200px) !important;
          height: min(calc(var(--fg-vh, 860px) - 40px), 90vh) !important;
          -webkit-font-smoothing: auto;
        }
        #${MODAL_ID} .fg-pane.active { animation: none; }
        #${MODAL_ID} .fg-tabs {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        #${MODAL_ID} .fg-tab {
          padding: 8px 16px 10px;
          flex: 0 0 auto;
        }
        #${MODAL_ID} .fg-body {
          padding: 16px 22px 22px !important;
        }
        #${MODAL_ID} .fg-status-workbench {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
          align-items: start;
          gap: 14px;
        }
        #${MODAL_ID} .fg-work-grid {
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 9px;
        }
        #${MODAL_ID} .fg-list {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
          align-content: start;
        }
        #${MODAL_ID} .fg-list > .fg-muted,
        #${MODAL_ID} .fg-list > .fg-empty {
          grid-column: 1 / -1;
        }
        #${MODAL_ID} .fg-cmd-jump {
          display: inline-flex;
        }
        #${MODAL_ID} .fg-outfit-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
          align-content: start;
        }
        #${MODAL_ID} .fg-outfit-grid > .fg-muted,
        #${MODAL_ID} .fg-outfit-grid > .fg-empty {
          grid-column: 1 / -1;
        }
      }

      @media (min-width: 1440px) {
        #${MODAL_ID} {
          max-width: min(88vw, 1380px) !important;
          height: min(calc(var(--fg-vh, 960px) - 48px), 90vh) !important;
        }
        #${MODAL_ID} .fg-work-grid {
          grid-template-columns: repeat(5, minmax(0, 1fr));
        }
        #${MODAL_ID} .fg-list,
        #${MODAL_ID} .fg-outfit-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
      }

      @media (max-height: 740px) and (min-width: 920px) {
        #${BACKDROP_ID} { padding: 10px 16px !important; }
        #${MODAL_ID} { height: calc(var(--fg-vh, 680px) - 20px) !important; }
        #${MODAL_ID} .fg-hd { padding: 8px 18px 6px !important; gap: 6px !important; }
      }
    
      /* v3.7.0 全端（PC + 手机）人机工程与结构化 UI 重构 */
      /* 1. 全站复选框永不换行错位 */
      #${MODAL_ID} label:has(> input[type="checkbox"]) {
        display: inline-flex !important;
        flex-wrap: nowrap !important;
        align-items: flex-start !important;
        gap: 7px !important;
        line-height: 1.45;
      }
      #${MODAL_ID} label > input[type="checkbox"] {
        flex: 0 0 auto !important;
        width: 16px !important;
        height: 16px !important;
        margin: 2px 0 0 0 !important;
      }

      /* 2. 作品卡片双语名层级 + PC 3列 / 手机 2列自适应 */
      #${MODAL_ID} .fg-work-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
      }
      #${MODAL_ID} .fg-work-card {
        display: flex !important;
        flex-direction: column !important;
        justify-content: space-between !important;
        gap: 3px !important;
        text-align: left !important;
        min-height: 76px;
      }
      #${MODAL_ID} .fg-wc-en {
        font-size: 11px;
        line-height: 1.3;
        color: var(--fg-muted);
        opacity: 0.78;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        width: 100%;
        margin-bottom: 2px;
      }

      /* 3. 服装页：等宽三段来源控件 + 完整可视分类网格（彻底废除盲滑裁断条） */
      #${MODAL_ID} #fg_outfit_origin {
        display: grid !important;
        grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
        gap: 6px !important;
        margin-bottom: 8px !important;
        padding: 3px;
        border-radius: 10px;
        background: var(--fg-card-soft, rgba(128,128,128,0.08));
        border: 1px solid var(--fg-border);
      }
      #${MODAL_ID} .fg-seg-btn {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1px;
        padding: 6px 4px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--fg-text);
        cursor: pointer;
        font-family: inherit;
        transition: background 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
      }
      #${MODAL_ID} .fg-seg-btn .fg-seg-lbl { font-size: 12px; font-weight: 600; line-height: 1.25; }
      #${MODAL_ID} .fg-seg-btn .fg-seg-cnt { font-size: 10.5px; opacity: 0.72; font-variant-numeric: tabular-nums; }
      #${MODAL_ID} .fg-seg-btn.active {
        background: var(--fg-brand, #ff2e88);
        color: var(--fg-brand-tx, #fff);
        box-shadow: 0 2px 6px rgba(0,0,0,0.12);
      }
      #${MODAL_ID} .fg-seg-btn.active .fg-seg-cnt { opacity: 0.92; color: inherit; }

      #${MODAL_ID} #fg_outfit_cats {
        display: grid !important;
        grid-template-columns: repeat(auto-fill, minmax(145px, 1fr)) !important;
        flex-wrap: unset !important;
        overflow-x: visible !important;
        gap: 6px !important;
        margin-bottom: 8px !important;
        padding-bottom: 0 !important;
      }
      #${MODAL_ID} .fg-cat-chip {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 7px 10px;
        border-radius: 9px;
        border: 1px solid var(--fg-border);
        background: var(--fg-card, #fff);
        color: var(--fg-text);
        font-size: 12px;
        font-weight: 500;
        text-align: left;
        cursor: pointer;
        font-family: inherit;
        min-width: 0;
        transition: border-color 0.14s ease, background 0.14s ease;
      }
      #${MODAL_ID} .fg-cat-chip .fg-cc-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
        flex: 1;
      }
      #${MODAL_ID} .fg-cat-chip .fg-cc-cnt {
        font-size: 11px;
        color: var(--fg-muted);
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
      }
      #${MODAL_ID} .fg-cat-chip.active {
        background: var(--fg-brand, #ff2e88);
        border-color: var(--fg-brand, #ff2e88);
        color: var(--fg-brand-tx, #fff);
        font-weight: 600;
      }
      #${MODAL_ID} .fg-cat-chip.active .fg-cc-cnt { color: inherit; opacity: 0.9; }

      #${MODAL_ID} #fg_outfit_subs {
        display: flex;
        flex-wrap: wrap !important;
        overflow-x: visible !important;
        gap: 6px !important;
        padding: 8px !important;
        margin-bottom: 8px !important;
        border-radius: 10px;
        background: var(--fg-card-soft, rgba(128,128,128,0.06));
        border: 1px solid var(--fg-border);
        -webkit-mask-image: none !important;
        mask-image: none !important;
      }
      #${MODAL_ID} #fg_outfit_subs .fg-btn {
        flex-shrink: 0;
        border-radius: 8px !important;
        padding: 4px 9px !important;
        font-size: 11.5px !important;
      }

      /* 4. 服装列表卡片：PC 2列网格 / 手机单列，顶部名称与按钮同行，零孤立黑点 */
      #${MODAL_ID} #fg_outfit_list {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 8px !important;
        border-top: none !important;
        padding-top: 2px;
      }
      #${MODAL_ID} .fg-outfit-card {
        display: flex !important;
        flex-direction: column !important;
        align-items: stretch !important;
        gap: 6px !important;
        padding: 10px 12px !important;
        border: 1px solid var(--fg-border) !important;
        border-radius: 10px !important;
        background: var(--fg-card, #fff) !important;
        box-sizing: border-box;
        min-width: 0;
      }
      #${MODAL_ID} .fg-outfit-card.worn {
        border-color: var(--fg-brand, #ff2e88) !important;
      }
      #${MODAL_ID} .fg-oc-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
      }
      #${MODAL_ID} .fg-oc-title {
        font-weight: 700;
        font-size: 13px;
        line-height: 1.38;
        color: var(--fg-text);
        word-break: break-word;
        flex: 1;
        min-width: 0;
      }
      #${MODAL_ID} .fg-oc-acts {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      #${MODAL_ID} .fg-oc-meta {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        min-width: 0;
      }
      #${MODAL_ID} .fg-oc-src {
        font-size: 11.5px;
        font-weight: 500;
        color: var(--fg-muted);
      }
      #${MODAL_ID} .fg-outfit-card .fg-otag-pill {
        display: inline-block;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        margin: 0 !important;
        padding: 2px 7px !important;
        font-size: 11px !important;
        border-radius: 6px !important;
      }
      #${MODAL_ID} .fg-oc-kw {
        font-size: 11px;
        line-height: 1.4;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        width: 100%;
      }

      /* 5. 彩蛋页：废除盲滑横条，分类清晰换行；滑块与开关双端对齐 */
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-strip {
        display: flex !important;
        flex-wrap: wrap !important;
        overflow-x: visible !important;
        gap: 6px !important;
        padding: 8px !important;
        margin: 6px 0 !important;
        border-radius: 10px;
        background: var(--fg-card-soft, rgba(128,128,128,0.06));
        border: 1px solid var(--fg-border);
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip {
        border-radius: 8px !important;
        padding: 5px 10px !important;
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-sliders {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px 12px;
        margin: 8px 0;
        padding: 10px 11px;
        border-radius: 10px;
        background: var(--fg-card-soft, #f8fafc);
        border: 1px solid var(--fg-border, #e2e8f0);
        font-size: 11.5px;
        color: var(--fg-text, #334155);
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-sliders > label {
        display: flex !important;
        align-items: center !important;
        gap: 8px !important;
        min-width: 0;
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-sliders > label > span {
        min-width: 82px;
        flex-shrink: 0;
      }

      /* 6. 设置页表单双端对齐 */
      #${MODAL_ID} [data-pane="settings"] .fg-card > .fg-row:has(select) {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px 14px;
        align-items: end;
      }
      #${MODAL_ID} [data-pane="settings"] .fg-card > .fg-row:has(select) > label {
        display: flex !important;
        flex-direction: column !important;
        align-items: flex-start !important;
        text-align: left !important;
        gap: 5px;
        font-size: 12px;
        color: var(--fg-muted);
        min-width: 0;
      }
      #${MODAL_ID} [data-pane="settings"] .fg-card > .fg-row:has(select) > label > select {
        width: 100%;
      }

      @media (max-width: 640px) {
        #${MODAL_ID} {
          margin-top: max(32px, env(safe-area-inset-top, 0px)) !important;
          height: calc(var(--fg-vh, 800px) - max(42px, env(safe-area-inset-top, 0px)) - max(14px, env(safe-area-inset-bottom, 0px))) !important;
        }
        #${MODAL_ID} .fg-work-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          gap: 8px !important;
        }
        #${MODAL_ID} #fg_outfit_cats {
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        }
        #${MODAL_ID} #fg_outfit_list {
          grid-template-columns: 1fr !important;
          gap: 8px !important;
        }
        #${MODAL_ID} #fg_pane_eggs .fg-egg-pills {
          display: grid !important;
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          gap: 6px !important;
        }
        #${MODAL_ID} #fg_pane_eggs .fg-egg-pill {
          justify-content: flex-start !important;
          width: 100% !important;
          box-sizing: border-box !important;
          border-radius: 9px !important;
          padding: 7px 9px !important;
        }
        #${MODAL_ID} #fg_pane_eggs .fg-egg-sliders {
          grid-template-columns: 1fr !important;
          gap: 8px !important;
        }
        #${MODAL_ID} [data-pane="settings"] .fg-card > .fg-row:has(select) {
          grid-template-columns: 1fr !important;
          gap: 8px !important;
        }
      }


      /* ================================================================
         v4.0.0 图鉴级 UI 架构：双非白柔雾皮肤 + PC双栏工作台 + 手机单列/抽屉 + 去套娃边框
         ================================================================ */

      /* SKIN A: sakura-mist（樱雾奶油粉 · 默认，零纯白） */
      #${MODAL_ID}[data-skin="sakura-mist"] {
        --fg-bg: #f5ebf0;
        --fg-card: #fcf5f8;
        --fg-card-soft: #efe0e8;
        --fg-border: rgba(182, 118, 148, 0.22);
        --fg-text: #2a1b24;
        --fg-muted: #7a5c6d;
        --fg-brand: #e13b7c;
        --fg-brand-tx: #fff8fb;
        --fg-green-bg: #f9e6f0;
        --fg-green-bd: rgba(225, 59, 124, 0.35);
        --fg-green-tx: #b82560;
        --fg-pin-bg: #fae8f1;
        --fg-pin-bd: rgba(225, 59, 124, 0.48);
        --fg-pin-tx: #c22563;
        --fg-input: #faf0f4;
        --fg-hd-bg: linear-gradient(135deg, #f8eaf1 0%, #fbf3f6 55%, #f5e6ee 100%);
        --fg-hd-tx: #2a1b24;
        --fg-hd-sub: #826174;
        --fg-stripe: linear-gradient(90deg, #e13b7c 0%, #f472b6 55%, #fbbf24 100%);
        --fg-coord-bar: linear-gradient(180deg, #e13b7c 0%, #f472b6 100%);
        --fg-pattern: none;
        border: 1px solid rgba(196, 128, 160, 0.30) !important;
        box-shadow: 0 12px 32px rgba(130, 52, 92, 0.14);
      }
      #${MODAL_ID}[data-skin="sakura-mist"].dark {
        --fg-bg: #171219;
        --fg-card: #211a24;
        --fg-card-soft: #2b2230;
        --fg-border: rgba(236, 148, 188, 0.18);
        --fg-text: #f6ecf2;
        --fg-muted: #a992a1;
        --fg-brand: #f05a96;
        --fg-brand-tx: #fff8fb;
        --fg-green-bg: rgba(240, 90, 150, 0.16);
        --fg-green-bd: rgba(240, 90, 150, 0.42);
        --fg-green-tx: #f9a8cc;
        --fg-pin-bg: rgba(240, 90, 150, 0.18);
        --fg-pin-bd: rgba(240, 90, 150, 0.52);
        --fg-pin-tx: #f9a8cc;
        --fg-input: #1c1620;
        --fg-hd-bg: #1c1520;
        --fg-hd-tx: #f6ecf2;
        --fg-hd-sub: #a992a1;
        --fg-pattern: none;
        border: 1px solid rgba(236, 148, 188, 0.22) !important;
      }

      /* SKIN B: lavender-mist（柔雾薰衣草灰 · 清冷通透，零纯白） */
      #${MODAL_ID}[data-skin="lavender-mist"] {
        --fg-bg: #edecf5;
        --fg-card: #f7f6fc;
        --fg-card-soft: #e4e2f0;
        --fg-border: rgba(120, 112, 174, 0.22);
        --fg-text: #1e1c2e;
        --fg-muted: #656182;
        --fg-brand: #7357d8;
        --fg-brand-tx: #f9f8ff;
        --fg-green-bg: #ebe7fb;
        --fg-green-bd: rgba(115, 87, 216, 0.35);
        --fg-green-tx: #5b3ec4;
        --fg-pin-bg: #ece8fc;
        --fg-pin-bd: rgba(115, 87, 216, 0.48);
        --fg-pin-tx: #5b3ec4;
        --fg-input: #f2f1f9;
        --fg-hd-bg: linear-gradient(135deg, #eae8f5 0%, #f4f3fa 55%, #e7e5f4 100%);
        --fg-hd-tx: #1e1c2e;
        --fg-hd-sub: #6a668a;
        --fg-stripe: linear-gradient(90deg, #7357d8 0%, #a78bfa 55%, #ec4899 100%);
        --fg-coord-bar: linear-gradient(180deg, #7357d8 0%, #a78bfa 100%);
        --fg-pattern: none;
        border: 1px solid rgba(124, 114, 178, 0.28) !important;
        box-shadow: 0 12px 32px rgba(64, 52, 128, 0.13);
      }
      #${MODAL_ID}[data-skin="lavender-mist"].dark {
        --fg-bg: #12121d;
        --fg-card: #1b1b2b;
        --fg-card-soft: #25253a;
        --fg-border: rgba(164, 152, 232, 0.18);
        --fg-text: #efeff8;
        --fg-muted: #9895b8;
        --fg-brand: #947bf0;
        --fg-brand-tx: #f9f8ff;
        --fg-green-bg: rgba(148, 123, 240, 0.16);
        --fg-green-bd: rgba(148, 123, 240, 0.42);
        --fg-green-tx: #c4b5fd;
        --fg-pin-bg: rgba(148, 123, 240, 0.18);
        --fg-pin-bd: rgba(148, 123, 240, 0.52);
        --fg-pin-tx: #c4b5fd;
        --fg-input: #161624;
        --fg-hd-bg: #161624;
        --fg-hd-tx: #efeff8;
        --fg-hd-sub: #9895b8;
        --fg-pattern: none;
        border: 1px solid rgba(164, 152, 232, 0.22) !important;
      }

      /* 彻底消除非白主题下的纯白按钮/标签/输入残留 */
      #${MODAL_ID} .fg-tab.active,
      #${MODAL_ID} .fg-input,
      #${MODAL_ID} .fg-select,
      #${MODAL_ID} .fg-btn.sec {
        background: var(--fg-card) !important;
        color: var(--fg-text) !important;
      }
      #${MODAL_ID} .fg-input,
      #${MODAL_ID} .fg-select {
        background: var(--fg-input) !important;
      }
      #${MODAL_ID} .fg-tabs {
        background: var(--fg-card-soft) !important;
      }
      #${MODAL_ID} .fg-card {
        background: var(--fg-card) !important;
        border-color: var(--fg-border) !important;
        box-shadow: none !important;
      }

      /* 去套娃边框 + PC 双栏工作台（左栏分类 224px + 右栏纯内容） */
      #${MODAL_ID} .fg-workbench {
        display: grid;
        grid-template-columns: 224px minmax(0, 1fr);
        gap: 14px;
        align-items: start;
        width: 100%;
      }
      #${MODAL_ID} .fg-outfits-wb {
        grid-template-columns: 236px minmax(0, 1fr);
      }
      #${MODAL_ID} .fg-wb-side {
        position: sticky;
        top: 0;
        background: var(--fg-card);
        border: 1px solid var(--fg-border);
        border-radius: 12px;
        padding: 12px;
        max-height: calc(var(--fg-vh, 800px) - 150px);
        overflow-y: auto;
        scrollbar-width: thin;
      }
      #${MODAL_ID} .fg-side-sec-lbl {
        font-size: 11px;
        font-weight: 700;
        color: var(--fg-muted);
        letter-spacing: 0.04em;
        margin-bottom: 6px;
      }
      #${MODAL_ID} .fg-sheet-hd,
      #${MODAL_ID} .fg-sheet-backdrop,
      #${MODAL_ID} .fg-sheet-trigger {
        display: none;
      }
      #${MODAL_ID} .fg-wb-main {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      #${MODAL_ID} .fg-wb-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      #${MODAL_ID} .fg-wb-title {
        font-size: 14px;
        font-weight: 700;
        color: var(--fg-text);
      }
      #${MODAL_ID} .fg-wb-acts {
        display: flex;
        gap: 6px;
        align-items: center;
        flex-wrap: wrap;
      }
      #${MODAL_ID} .fg-wb-searchbar {
        margin: 0 !important;
      }

      /* PC 左侧边栏内：作品大类 2x2 网格、筛选竖排、服装大类竖排完整可视 */
      #${MODAL_ID} .fg-wb-side .fg-cat-grid {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 6px !important;
        margin-bottom: 8px !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-sub-scroll {
        display: flex;
        flex-wrap: wrap !important;
        overflow-x: visible !important;
        gap: 5px !important;
        margin-bottom: 8px !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-side-filters {
        display: flex !important;
        flex-direction: column !important;
        gap: 6px !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-side-filters select {
        width: 100% !important;
      }
      #${MODAL_ID} .fg-outfits-wb .fg-wb-side #fg_outfit_cats {
        display: flex !important;
        flex-direction: column !important;
        gap: 5px !important;
      }
      #${MODAL_ID} .fg-outfits-wb .fg-wb-side .fg-cat-chip {
        width: 100%;
        padding: 7px 10px;
      }
      #${MODAL_ID} .fg-cat-chip .fg-cc-name {
        white-space: normal !important;
        line-height: 1.3;
        word-break: break-word;
      }

      /* 作品卡片重构：PC 2列宽卡（450px+，超长轻小说名不截断），左主右副零空洞 */
      #${MODAL_ID} .fg-work-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 8px !important;
        max-height: none !important;
        overflow-y: visible !important;
      }
      #${MODAL_ID} .fg-work-card {
        display: flex !important;
        flex-direction: row !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 12px !important;
        padding: 11px 14px !important;
        min-height: 0 !important;
        background: var(--fg-card) !important;
        border: 1px solid var(--fg-border) !important;
        border-radius: 11px !important;
      }
      #${MODAL_ID} .fg-work-card.fg-work-series {
        background: var(--fg-pin-bg) !important;
        border-color: var(--fg-pin-bd) !important;
      }
      #${MODAL_ID} .fg-wc-main {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      #${MODAL_ID} .fg-wc-name {
        font-size: 13.5px !important;
        font-weight: 600 !important;
        line-height: 1.38 !important;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
      }
      #${MODAL_ID} .fg-wc-en {
        font-size: 11.5px !important;
        line-height: 1.3 !important;
        color: var(--fg-muted) !important;
        opacity: 0.82;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin: 0 !important;
      }
      #${MODAL_ID} .fg-wc-series-sub {
        color: var(--fg-pin-tx) !important;
        opacity: 0.85;
      }
      #${MODAL_ID} .fg-wc-meta {
        flex: 0 0 auto;
        display: flex !important;
        flex-direction: column !important;
        align-items: flex-end !important;
        justify-content: center !important;
        gap: 2px !important;
        margin: 0 !important;
        text-align: right;
      }
      #${MODAL_ID} .fg-wc-cnt {
        font-size: 12.5px !important;
        font-weight: 600 !important;
        color: var(--fg-text) !important;
      }
      #${MODAL_ID} .fg-wc-yr {
        font-size: 11px !important;
        color: var(--fg-muted) !important;
        opacity: 0.78;
      }

      /* 服装页顶部紧凑已穿戴条 */
      #${MODAL_ID} .fg-worn-bar {
        background: var(--fg-card);
        border: 1px solid var(--fg-border);
        border-radius: 11px;
        padding: 9px 12px;
      }
      #${MODAL_ID} .fg-worn-bar:not(.is-expanded):not(.has-pins) .fg-worn-body {
        display: none;
      }

      /* 彩蛋页可折叠分类目录 */
      #${MODAL_ID} .fg-egg-cat-fold {
        border: 1px solid var(--fg-border);
        border-radius: 10px;
        background: var(--fg-card-soft);
        padding: 7px 10px;
        margin: 6px 0;
      }
      #${MODAL_ID} .fg-egg-cat-fold-sum {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
        color: var(--fg-text);
        cursor: pointer;
        list-style: none;
      }
      #${MODAL_ID} .fg-egg-cat-fold-sum::-webkit-details-marker { display: none; }
      #${MODAL_ID} .fg-egg-fold-hint {
        font-size: 11px;
        font-weight: 600;
        color: var(--fg-brand);
        flex-shrink: 0;
      }
      #${MODAL_ID} .fg-egg-cat-fold .fg-egg-cat-strip {
        margin: 8px 0 0 !important;
        padding: 6px 0 0 !important;
        border: none !important;
        border-top: 1px solid var(--fg-border) !important;
        background: transparent !important;
        border-radius: 0 !important;
      }

      /* ================================================================
         手机端（≤ 640px）：全宽单列零截断 + 底部弹出抽屉（Bottom Sheet）
         ================================================================ */
      @media (max-width: 640px) {
        #${MODAL_ID} .fg-body {
          padding: 10px 10px max(20px, calc(14px + env(safe-area-inset-bottom, 0px))) !important;
        }
        #${MODAL_ID} .fg-workbench,
        #${MODAL_ID} .fg-outfits-wb {
          display: block;
        }
        #${MODAL_ID} .fg-sheet-trigger {
          display: inline-flex !important;
          align-items: center;
          white-space: nowrap;
          flex-shrink: 0;
        }
        #${MODAL_ID} .fg-sheet-backdrop.sheet-open {
          display: block !important;
          position: fixed;
          inset: 0;
          background: rgba(20, 12, 24, 0.42);
          z-index: 9998;
          backdrop-filter: blur(2px);
        }
        #${MODAL_ID} .fg-wb-side {
          display: none !important;
        }
        #${MODAL_ID} .fg-wb-side.sheet-open {
          display: block !important;
          position: fixed !important;
          left: 0;
          right: 0;
          bottom: 0;
          top: auto !important;
          max-height: 76vh !important;
          z-index: 9999;
          border-radius: 18px 18px 0 0 !important;
          padding: 14px 14px max(20px, env(safe-area-inset-bottom, 0px)) !important;
          box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.22);
          background: var(--fg-card) !important;
        }
        #${MODAL_ID} .fg-wb-side.sheet-open .fg-sheet-hd {
          display: flex !important;
          align-items: center;
          justify-content: space-between;
          padding-bottom: 10px;
          margin-bottom: 10px;
          border-bottom: 1px solid var(--fg-border);
          font-size: 14px;
        }
        #${MODAL_ID} .fg-outfits-wb .fg-wb-side.sheet-open #fg_outfit_cats {
          display: grid !important;
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          gap: 6px !important;
        }
        /* 手机端作品列表：全宽单列双语行（可用宽 ~280px，超长轻小说名完整显示！） */
        #${MODAL_ID} .fg-work-grid {
          grid-template-columns: 1fr !important;
          gap: 6px !important;
        }
        #${MODAL_ID} .fg-work-card {
          padding: 11px 13px !important;
          border-radius: 10px !important;
        }
        #${MODAL_ID} .fg-wc-name {
          font-size: 14px !important;
        }
        #${MODAL_ID} .fg-wc-en {
          font-size: 11.5px !important;
        }
      }


      /* v4.0.1 彩蛋页全端统一重构：顶控折叠 + PC左栏分类目录 + 手机磨砂抽屉 + 主题色同步 */
      #${MODAL_ID} .fg-egg-ctrl-fold {
        margin-top: 8px;
        padding: 7px 10px;
        border-radius: 10px;
        background: var(--fg-card-soft);
        border: 1px solid var(--fg-border);
      }
      #${MODAL_ID} .fg-egg-ctrl-sum {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
        color: var(--fg-text);
        cursor: pointer;
        list-style: none;
      }
      #${MODAL_ID} .fg-egg-ctrl-sum::-webkit-details-marker { display: none; }
      #${MODAL_ID} .fg-egg-ctrl-fold[open] .fg-egg-ctrl-sum {
        padding-bottom: 8px;
        margin-bottom: 6px;
        border-bottom: 1px solid var(--fg-border);
      }
      #${MODAL_ID} .fg-eggs-wb {
        grid-template-columns: 244px minmax(0, 1fr) !important;
        margin-bottom: 10px;
      }
      #${MODAL_ID} .fg-eggs-wb .fg-wb-side .fg-egg-cat-strip {
        display: flex !important;
        flex-direction: column !important;
        gap: 5px !important;
        padding: 0 !important;
        margin: 0 !important;
        border: none !important;
        background: transparent !important;
      }
      #${MODAL_ID} .fg-eggs-wb .fg-wb-side .fg-egg-cat-chip {
        width: 100% !important;
        justify-content: space-between !important;
        padding: 7px 10px !important;
        border-radius: 9px !important;
        background: var(--fg-card-soft) !important;
        border-color: var(--fg-border) !important;
        color: var(--fg-text) !important;
      }
      #${MODAL_ID} .fg-eggs-wb .fg-wb-side .fg-egg-cat-chip .fg-ec-lbl {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
        flex: 1;
        text-align: left;
      }
      #${MODAL_ID} .fg-eggs-wb .fg-wb-side .fg-egg-cat-chip.active,
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip.active,
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subchip.active {
        background: var(--fg-brand) !important;
        color: var(--fg-brand-tx) !important;
        border-color: var(--fg-brand) !important;
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-card {
        background: var(--fg-card) !important;
        border-color: var(--fg-border) !important;
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-curbar {
        background: var(--fg-card) !important;
        border: 1px solid var(--fg-border) !important;
        border-radius: 10px !important;
        padding: 8px 11px !important;
        color: var(--fg-text) !important;
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-author-bar {
        background: var(--fg-card-soft) !important;
        border-color: var(--fg-border) !important;
        color: var(--fg-muted) !important;
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subtle-btn {
        background: var(--fg-card) !important;
        border-color: var(--fg-border) !important;
        color: var(--fg-text) !important;
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subtle-btn.is-picked {
        background: var(--fg-pin-bg) !important;
        border-color: var(--fg-pin-bd) !important;
        color: var(--fg-pin-tx) !important;
      }
      @media (max-width: 640px) {
        #${MODAL_ID} .fg-eggs-wb {
          display: block !important;
        }
        #${MODAL_ID} .fg-eggs-wb .fg-wb-side.sheet-open .fg-egg-cat-strip {
          display: grid !important;
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          gap: 6px !important;
        }
      }


      /* v4.0.2 精准消除多余留白与双层外框（角色列表 + 彩蛋卡片 + 手机紧致边距） */
      #${MODAL_ID} #fg_works_char_card {
        background: transparent !important;
        border: none !important;
        padding: 0 !important;
        margin: 0 !important;
      }
      #${MODAL_ID} #fg_works_char_card .fg-list {
        display: flex !important;
        flex-direction: column !important;
        gap: 7px !important;
        border-top: none !important;
        padding-top: 2px !important;
      }
      #${MODAL_ID} #fg_works_char_card .fg-list > div,
      #${MODAL_ID} #fg_works_char_card .fg-item-wrap {
        background: transparent !important;
        border: none !important;
        border-radius: 0 !important;
        padding: 0 !important;
        margin: 0 !important;
      }
      #${MODAL_ID} #fg_works_char_card .fg-item.fg-char-card {
        background: var(--fg-card) !important;
        border: 1px solid var(--fg-border) !important;
        border-radius: 11px !important;
        padding: 10px 12px !important;
        margin: 0 !important;
        box-shadow: none !important;
      }
      #${MODAL_ID} #fg_works_char_card .fg-char-foot {
        justify-content: flex-start !important;
        width: 100%;
        gap: 6px !important;
      }
      #${MODAL_ID} #fg_works_char_card .fg-char-foot [data-act="pin"] {
        margin-left: auto !important;
      }
      #${MODAL_ID} #fg_works_char_card .fg-faction-bar,
      #${MODAL_ID} #fg_works_char_card [id*="faction"] {
        flex-wrap: wrap !important;
        overflow-x: visible !important;
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-item-card {
        background: var(--fg-card) !important;
        border: 1px solid var(--fg-border) !important;
        border-radius: 11px !important;
        padding: 10px 11px !important;
        gap: 5px !important;
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-slot-tag {
        font-size: 10.5px;
        color: var(--fg-muted);
        background: var(--fg-card-soft);
        border: 1px solid var(--fg-border);
        padding: 2px 7px;
        border-radius: 6px;
        white-space: nowrap;
        flex-shrink: 0;
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-snip {
        font-size: 11.5px;
        color: var(--fg-text);
        opacity: 0.86;
        line-height: 1.42;
        word-break: break-word;
        background: var(--fg-card-soft);
        padding: 6px 8px;
        border-radius: 8px;
        border: 1px solid var(--fg-border);
      }
      #${MODAL_ID} #fg_pane_eggs .fg-egg-card-acts {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-top: 2px;
      }
      @media (max-width: 640px) {
        #${MODAL_ID} .fg-body {
          padding: 8px 8px max(18px, calc(12px + env(safe-area-inset-bottom, 0px))) !important;
        }
        #${MODAL_ID} #fg_pane_eggs .fg-egg-text-grid {
          gap: 7px !important;
        }
      }


      /* v4.1.0 柏宝绘（ST-BaiBai-Image）零侵入联动自检样式 */
      #${MODAL_ID} .fg-bb-badge {
        font-size: 11px;
        font-weight: 600;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--fg-card-soft);
        border: 1px solid var(--fg-border);
        color: var(--fg-muted);
      }
      #${MODAL_ID} .fg-bb-badge.ok {
        background: var(--fg-green-bg);
        border-color: var(--fg-green-bd);
        color: var(--fg-green-tx);
      }
      #${MODAL_ID} .fg-bb-badge.warn {
        background: rgba(245, 158, 11, 0.14);
        border-color: rgba(245, 158, 11, 0.42);
        color: #b45309;
      }
      #${MODAL_ID} .fg-bb-item {
        font-size: 11.5px;
        line-height: 1.45;
        padding: 6px 9px;
        border-radius: 8px;
        border: 1px solid var(--fg-border);
        background: var(--fg-card-soft);
        color: var(--fg-text);
        word-break: break-word;
      }
      #${MODAL_ID} .fg-bb-item.ok {
        border-color: var(--fg-green-bd);
      }
      #${MODAL_ID} .fg-bb-item.danger {
        background: rgba(220, 38, 38, 0.09);
        border-color: rgba(220, 38, 38, 0.42);
        color: #b91c1c;
        font-weight: 600;
      }
      #${MODAL_ID}.dark .fg-bb-item.danger {
        color: #fca5a5;
      }
      #${MODAL_ID} .fg-bb-item.warn {
        background: rgba(245, 158, 11, 0.10);
        border-color: rgba(245, 158, 11, 0.42);
      }


      /* v4.1.1 系列合集 / 独立作品双端分栏（PC左侧栏 + 手机顶栏0增高） */
      #${MODAL_ID} .fg-work-view-seg {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 4px;
        padding: 3px;
        border-radius: 9px;
        background: var(--fg-card-soft);
        border: 1px solid var(--fg-border);
      }
      #${MODAL_ID} .fg-work-view-seg.is-searching {
        opacity: 0.58;
      }
      #${MODAL_ID} .fg-wv-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 5px 6px;
        border-radius: 7px;
        border: none;
        background: transparent;
        color: var(--fg-text);
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        font-family: inherit;
        white-space: nowrap;
        min-width: 0;
        transition: background 0.14s ease, color 0.14s ease;
      }
      #${MODAL_ID} .fg-wv-cnt {
        font-size: 10.5px;
        opacity: 0.72;
        font-variant-numeric: tabular-nums;
      }
      #${MODAL_ID} .fg-wv-btn.active {
        background: var(--fg-brand);
        color: var(--fg-brand-tx);
        box-shadow: 0 2px 5px rgba(0,0,0,0.10);
      }
      #${MODAL_ID} .fg-wv-btn.active .fg-wv-cnt {
        color: inherit;
        opacity: 0.92;
      }
      #${MODAL_ID} .fg-wv-mobile {
        display: none;
      }
            #${MODAL_ID} #fg_scope_bar.fg-scope-active {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 6px 10px;
        margin-bottom: 6px;
        padding: 6px 9px;
        border-radius: 10px;
        background: color-mix(in srgb, var(--fg-accent, #ec4899) 8%, transparent);
        border: 1px solid color-mix(in srgb, var(--fg-accent, #ec4899) 24%, var(--fg-border));
      }
      #${MODAL_ID} #fg_scope_bar .fg-scope-txt {
        flex: 1 1 200px;
        min-width: 0;
        font-size: 12px;
        line-height: 1.45;
        word-break: break-word;
      }
      #${MODAL_ID} .fg-scope-pills {
        flex: 0 0 auto;
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px;
      }
            #${MODAL_ID} .fg-scope-single-pill {
        flex: 0 0 auto;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 9px;
        min-height: 26px;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 700;
        cursor: pointer;
        border: 1px solid var(--fg-border);
        background: var(--fg-card, #fff);
        color: var(--fg-muted, #666);
        transition: background .15s, border-color .15s, color .15s;
        white-space: nowrap;
      }
      #${MODAL_ID} .fg-scope-single-pill.on {
        border-color: color-mix(in srgb, var(--fg-accent, #ec4899) 55%, transparent);
        background: color-mix(in srgb, var(--fg-accent, #ec4899) 16%, var(--fg-card, #fff));
        color: var(--fg-accent, #db2777);
      }
      @media (max-width: 640px) {
        #${MODAL_ID} #fg_scope_bar.fg-scope-active {
          padding: 7px 9px;
          gap: 6px;
        }
        #${MODAL_ID} #fg_scope_bar .fg-scope-txt {
          flex-basis: 100%;
        }
        #${MODAL_ID} .fg-scope-single-pill {
          min-height: 30px;
          padding: 4px 11px;
          font-size: 12px;
        }
      }
      @media (max-width: 640px) {
        #${MODAL_ID} #fg_work_header {
          display: none !important;
        }
        #${MODAL_ID} .fg-wv-mobile {
          display: grid !important;
          width: 100%;
        }
        #${MODAL_ID} #fg_work_view_seg_pc {
          display: none !important;
        }
      }


      /* v4.2.0 作品分类区高级重构（保留全部23细类：单行大类分段条 + 书架目录清单 + 去原生黑箭头下拉框） */
      #${MODAL_ID} .fg-wb-side .fg-cat-grid {
        display: grid !important;
        grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
        gap: 3px !important;
        padding: 3px !important;
        border-radius: 12px !important;
        background: var(--fg-card-soft) !important;
        border: 1px solid var(--fg-border) !important;
        margin-bottom: 10px !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-cat-btn {
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 1px !important;
        padding: 6px 2px !important;
        border-radius: 9px !important;
        border: 1px solid transparent !important;
        background: transparent !important;
        color: var(--fg-sub) !important;
        box-shadow: none !important;
        min-height: 0 !important;
        transition: background-color 0.15s ease, color 0.15s ease !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-cat-btn:hover {
        color: var(--fg-text) !important;
        background: rgba(236, 72, 153, 0.06) !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-cat-btn.sel {
        background: var(--fg-brand) !important;
        color: #fff !important;
        box-shadow: 0 2px 8px rgba(236, 72, 153, 0.24) !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-cat-lb {
        font-size: 12px !important;
        font-weight: 700 !important;
        line-height: 1.2 !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-cat-ct {
        font-size: 10px !important;
        opacity: 0.78 !important;
        line-height: 1.1 !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-sub-scroll {
        display: flex !important;
        flex-direction: column !important;
        flex-wrap: nowrap !important;
        gap: 3px !important;
        max-height: 270px !important;
        overflow-y: auto !important;
        overflow-x: hidden !important;
        padding: 2px 2px 4px 0 !important;
        margin-bottom: 10px !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-sub-pill {
        width: 100% !important;
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 6px !important;
        padding: 6px 9px !important;
        border-radius: 9px !important;
        border: 1px solid transparent !important;
        background: transparent !important;
        color: var(--fg-text) !important;
        font-size: 12px !important;
        text-align: left !important;
        position: relative !important;
        box-sizing: border-box !important;
        transition: background-color 0.14s ease, border-color 0.14s ease !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-sub-pill:hover {
        background: var(--fg-card-soft) !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-sub-pill.sel {
        background: rgba(236, 72, 153, 0.10) !important;
        border-color: rgba(236, 72, 153, 0.28) !important;
        color: var(--fg-brand) !important;
        font-weight: 700 !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-sub-pill.sel::before {
        content: '';
        position: absolute;
        left: 2px;
        top: 6px;
        bottom: 6px;
        width: 3px;
        border-radius: 999px;
        background: var(--fg-brand);
      }
      #${MODAL_ID} .fg-sub-name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        padding-left: 3px;
      }
      #${MODAL_ID} .fg-sub-cnt {
        font-size: 10.5px;
        padding: 1px 6px;
        border-radius: 999px;
        background: var(--fg-card-soft);
        color: var(--fg-sub);
        flex-shrink: 0;
        font-weight: 600;
      }
      #${MODAL_ID} .fg-wb-side .fg-sub-pill.sel .fg-sub-cnt {
        background: rgba(236, 72, 153, 0.16);
        color: var(--fg-brand);
      }
      #${MODAL_ID} .fg-wb-side .fg-side-filters {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 6px !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-side-filters #fg_work_sort {
        grid-column: 1 / -1 !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-side-filters select.fg-select {
        appearance: none !important;
        -webkit-appearance: none !important;
        width: 100% !important;
        min-width: 0 !important;
        height: 33px !important;
        padding: 0 24px 0 10px !important;
        border-radius: 10px !important;
        border: 1px solid var(--fg-border) !important;
        background-color: var(--fg-card-soft) !important;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%239d6b84' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E") !important;
        background-repeat: no-repeat !important;
        background-position: right 8px center !important;
        background-size: 12px 12px !important;
        color: var(--fg-text) !important;
        font-size: 12px !important;
        font-weight: 500 !important;
        cursor: pointer !important;
      }
      #${MODAL_ID} .fg-wb-side .fg-side-filters select.fg-select:hover,
      #${MODAL_ID} .fg-wb-side .fg-side-filters select.fg-select:focus {
        border-color: var(--fg-brand) !important;
      }
      @media (max-width: 767px) {
        #${MODAL_ID} .fg-pc-only-lbl { display: none !important; }
        #${MODAL_ID} .fg-wb-side .fg-sub-scroll {
          display: grid !important;
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          gap: 6px !important;
          max-height: 220px !important;
        }
        #${MODAL_ID} .fg-wb-side .fg-sub-pill {
          background: var(--fg-card-soft) !important;
          border: 1px solid var(--fg-border) !important;
          padding: 7px 9px !important;
        }
        #${MODAL_ID} .fg-wb-side .fg-sub-pill.sel::before {
          display: none !important;
        }
      }

      /* v4.1.5 方案B：专属形态图鉴抽屉（PC居中浮层 + 手机Bottom Sheet + 三层轻词条排版） */
      #${MODAL_ID} .fg-vs-backdrop {
        position: fixed;
        inset: 0;
        z-index: 2147483020;
        background: rgba(24, 18, 28, 0.42);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        display: none;
        align-items: center;
        justify-content: center;
        padding: 16px;
        box-sizing: border-box;
      }
      #${MODAL_ID} .fg-vs-backdrop.open {
        display: flex;
      }
      #${MODAL_ID} .fg-vs-panel {
        width: min(600px, 88vw);
        max-height: 78vh;
        display: flex;
        flex-direction: column;
        background: var(--fg-bg);
        border: 1px solid var(--fg-border);
        border-radius: 18px;
        box-shadow: 0 20px 48px rgba(24, 18, 32, 0.24);
        overflow: hidden;
        color: var(--fg-text);
      }
      #${MODAL_ID} .fg-vs-handle {
        display: none;
      }
      #${MODAL_ID} .fg-vs-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 14px 18px 12px;
        border-bottom: 1px solid var(--fg-border);
        background: var(--fg-card);
        flex-shrink: 0;
      }
      #${MODAL_ID} .fg-vs-title-wrap {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      #${MODAL_ID} .fg-vs-title {
        font-size: 15px;
        font-weight: 700;
        color: var(--fg-text);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #${MODAL_ID} .fg-vs-sub {
        font-size: 11.5px;
        color: var(--fg-sub);
      }
      #${MODAL_ID} .fg-vs-close {
        width: 30px;
        height: 30px;
        border-radius: 999px;
        border: 1px solid var(--fg-border);
        background: var(--fg-card-soft);
        color: var(--fg-sub);
        font-size: 14px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      #${MODAL_ID} .fg-vs-close:hover {
        color: var(--fg-text);
        border-color: var(--fg-brand);
      }
      #${MODAL_ID} .fg-vs-search-bar {
        padding: 10px 18px 6px;
        background: var(--fg-bg);
        flex-shrink: 0;
      }
      #${MODAL_ID} .fg-vs-search {
        width: 100%;
        box-sizing: border-box;
        height: 34px;
        padding: 0 12px;
        border-radius: 10px;
        border: 1px solid var(--fg-border);
        background: var(--fg-card);
        color: var(--fg-text);
        font-size: 12.5px;
        outline: none;
      }
      #${MODAL_ID} .fg-vs-search:focus {
        border-color: var(--fg-brand);
      }
      #${MODAL_ID} .fg-vs-body {
        flex: 1 1 auto;
        overflow-y: auto;
        padding: 12px 18px 18px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        -webkit-overflow-scrolling: touch;
      }
      #${MODAL_ID} .fg-vs-row {
        background: var(--fg-card);
        border: 1px solid var(--fg-border);
        border-radius: 12px;
        padding: 10px 13px;
        transition: border-color 0.15s ease, background-color 0.15s ease;
      }
      #${MODAL_ID} .fg-vs-row:hover {
        border-color: var(--fg-brand-border, var(--fg-brand));
      }
      #${MODAL_ID} .fg-vs-row-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      #${MODAL_ID} .fg-vs-row-name-wrap {
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      #${MODAL_ID} .fg-vs-row-name {
        font-size: 13.5px;
        font-weight: 600;
        color: var(--fg-text);
        line-height: 1.35;
        word-break: break-word;
      }
      #${MODAL_ID} .fg-vs-base-tag {
        font-size: 10.5px;
        font-weight: 600;
        padding: 1px 6px;
        border-radius: 999px;
        background: var(--fg-green-bg, rgba(22, 163, 74, 0.12));
        color: var(--fg-green-tx, #15803d);
        flex-shrink: 0;
      }
      #${MODAL_ID} .fg-vs-note {
        display: none;
        margin-top: 6px;
        padding: 6px 9px;
        border-radius: 8px;
        background: var(--fg-card-soft);
        font-size: 12px;
        line-height: 1.55;
        color: var(--fg-sub);
        word-break: break-word;
      }
      #${MODAL_ID} .fg-vs-note.open {
        display: block;
      }
      #${MODAL_ID} .fg-vs-note-lead {
        color: var(--fg-brand);
        font-weight: 600;
        margin-right: 2px;
      }
      #${MODAL_ID} .fg-vs-row-foot {
        margin-top: 6px;
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 11.5px;
        color: var(--fg-sub);
      }
      #${MODAL_ID} .fg-vs-link {
        background: none;
        border: none;
        padding: 0;
        font-size: 11.5px;
        color: var(--fg-sub);
        cursor: pointer;
      }
      #${MODAL_ID} .fg-vs-link:hover {
        color: var(--fg-brand);
        text-decoration: underline;
      }
      #${MODAL_ID} .fg-vs-dot {
        opacity: 0.45;
        user-select: none;
      }
      #${MODAL_ID} .fg-vs-drawer {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px dashed var(--fg-border);
      }
      #${MODAL_ID} .fg-skin-pin-cnt {
        font-size: 10.5px;
        padding: 1px 5px;
        border-radius: 999px;
        background: var(--fg-green-bg, rgba(22, 163, 74, 0.14));
        color: var(--fg-green-tx, #15803d);
        margin-left: 3px;
        font-weight: 600;
      }
      @media (max-width: 767px) {
        #${MODAL_ID} .fg-vs-backdrop {
          align-items: flex-end;
          padding: 0;
        }
        #${MODAL_ID} .fg-vs-panel {
          width: 100%;
          max-width: 100%;
          max-height: 82vh;
          border-radius: 20px 20px 0 0;
          border-left: none;
          border-right: none;
          border-bottom: none;
          padding-bottom: env(safe-area-inset-bottom, 0px);
        }
        #${MODAL_ID} .fg-vs-handle {
          display: block;
          width: 36px;
          height: 4px;
          border-radius: 999px;
          background: var(--fg-border);
          margin: 8px auto 2px;
          flex-shrink: 0;
        }
        #${MODAL_ID} .fg-vs-head {
          padding: 8px 14px 10px;
        }
        #${MODAL_ID} .fg-vs-search-bar {
          padding: 8px 14px 4px;
        }
        #${MODAL_ID} .fg-vs-body {
          padding: 10px 14px 16px;
        }
      }

`;
    topDoc.head.appendChild(style);
  }

  function mountExtensionsMenuItem() {
    const menu = topDoc.getElementById('extensionsMenu');
    if (!menu || topDoc.getElementById(MENU_ITEM_ID)) return;
    const item = topDoc.createElement('div');
    item.id = MENU_ITEM_ID;
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.style.cursor = 'pointer';
    item.innerHTML = `<i class="fa-solid fa-book-open" style="color:#16a34a;"></i><span>同人图鉴 · 绿灯联动</span>`;
    item.addEventListener('click', () => {
      toggleModal();
    });
    menu.appendChild(item);
  }

  function setupFloatDrag(btn) {
    let startY = 0;
    let startPct = cfg.floatTopPct;
    let moved = false;

    const onStart = (clientY) => {
      startY = clientY;
      startPct = cfg.floatTopPct;
      moved = false;
    };
    const onMove = (clientY) => {
      const dy = clientY - startY;
      if (Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      const vh = topWin.innerHeight || 700;
      cfg.floatTopPct = clampInt(startPct + (dy / vh) * 100, 12, 88, 74);
      btn.style.top = `${cfg.floatTopPct}%`;
    };
    const onEnd = () => {
      if (moved) saveCfg();
    };

    btn.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) onStart(e.touches[0].clientY);
    }, { passive: true });
    btn.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches[0]) onMove(e.touches[0].clientY);
    }, { passive: true });
    btn.addEventListener('touchend', onEnd);

    btn.addEventListener('click', (e) => {
      if (moved) {
        e.preventDefault();
        moved = false;
        return;
      }
      toggleModal();
    });
  }

  const CTRL_KEY = '__ST_FANWORK_GREENLIGHT_CTRL__';
  const INSTANCE_ID = `${SCRIPT_VERSION}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  function purgeStaleDOM() {
    for (const id of [FLOAT_ID, TOAST_ID, BACKDROP_ID, STYLE_ID, MENU_ITEM_ID]) {
      const el = topDoc.getElementById(id);
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }
  }

  function getMountRoot() {
    return topDoc.documentElement || topDoc.body;
  }

  function syncViewportBox() {
    const bd = topDoc.getElementById(BACKDROP_ID);
    const md = topDoc.getElementById(MODAL_ID);
    if (!bd || !md) return;
    const vv = topWin.visualViewport;
    const vh = Math.max(320, Math.floor((vv && vv.height) ? vv.height : (topWin.innerHeight || 700)));
    const offsetTop = (vv && typeof vv.offsetTop === 'number') ? Math.max(0, Math.floor(vv.offsetTop)) : 0;
    bd.style.top = `${offsetTop}px`;
    bd.style.height = `${vh}px`;
    md.style.setProperty('--fg-vh', `${vh}px`);
    md.style.maxHeight = `${Math.max(280, vh - 44)}px`;
  }

  let vpResizeHandler = null;

  function mountUI() {
    if (vpResizeHandler) {
      try {
        topWin.removeEventListener('resize', vpResizeHandler);
        if (topWin.visualViewport) topWin.visualViewport.removeEventListener('resize', vpResizeHandler);
      } catch {}
      vpResizeHandler = null;
    }
    purgeStaleDOM();
    injectStyles();
    mountExtensionsMenuItem();
    const root = getMountRoot();

    if (!topDoc.getElementById(TOAST_ID)) {
      const toast = topDoc.createElement('div');
      toast.id = TOAST_ID;
      toast.setAttribute('data-tt-mobile-surface', 'free-window');
      root.appendChild(toast);
    }

    let floatBtn = topDoc.getElementById(FLOAT_ID);
    if (!floatBtn) {
      floatBtn = topDoc.createElement('button');
      floatBtn.id = FLOAT_ID;
      floatBtn.type = 'button';
      floatBtn.setAttribute('data-tt-mobile-surface', 'free-window');
      floatBtn.title = '同人图鉴 · 绿灯联动（可上下拖动，或在面板彻底隐藏）';
      setupFloatDrag(floatBtn);
      root.appendChild(floatBtn);
    }
    floatBtn.style.top = `${cfg.floatTopPct}%`;

    if (topDoc.getElementById(BACKDROP_ID)) return;
    const backdrop = topDoc.createElement('div');
    backdrop.id = BACKDROP_ID;
    backdrop.setAttribute('data-tt-mobile-surface', 'backdrop');
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });

    const modal = topDoc.createElement('div');
    modal.id = MODAL_ID;
    modal.setAttribute('data-tt-mobile-surface', 'fullscreen-window');
    // 阻止面板内滑动事件冒泡到酒馆底层，防止手机 Edge/Chrome 划不动
    modal.addEventListener('touchmove', (e) => { e.stopPropagation(); }, { passive: true });
    modal.addEventListener('wheel', (e) => { e.stopPropagation(); }, { passive: true });
    modal.innerHTML = `
      <div class="fg-hd">
        ${UI_ICONS.sparkleBg}
        <div class="fg-hd-top">
          <div class="fg-brand-wrap">
            <div class="fg-brand-mark">${UI_ICONS.star}</div>
            <div class="fg-title-stack">
              <span id="fg_brand_title" class="fg-title">同人图鉴</span>
              <span class="fg-subtitle"><span class="fg-onair-dot"></span><span id="fg_brand_sub">ON AIR · ATLAS ${SCRIPT_VERSION}</span></span>
            </div>
          </div>
          <div class="fg-hd-actions">
            <button id="fg_power_quick" class="fg-skin-toggle" type="button" title="一键暂停或恢复自动绿灯扫描">● 运行中</button>
            <button id="fg_quick_scan" class="fg-btn sm green" type="button">扫描</button>
            <button id="fg_close_btn" class="fg-close" type="button" aria-label="关闭">×</button>
          </div>
        </div>
        <div class="fg-tabs">
          <button class="fg-tab active" data-tab="status" type="button">${UI_ICONS.status}<span>状态</span></button>
          <button class="fg-tab" data-tab="works" type="button">${UI_ICONS.works}<span>作品</span></button>
          <button class="fg-tab" data-tab="outfits" type="button">${UI_ICONS.outfits}<span>服装</span></button>
          <button class="fg-tab" data-tab="eggs" type="button"><svg class="fg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg><span>彩蛋</span></button>
          <button class="fg-tab" data-tab="settings" type="button">${UI_ICONS.settings}<span>设置</span></button>
          <button class="fg-tab" data-tab="guide" type="button"><svg class="fg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg><span>说明</span></button>
          <button class="fg-tab" data-tab="baibai" id="fg_tab_baibai" type="button" style="display:none;"><svg class="fg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg><span>柏宝绘</span></button>
          <button id="fg_cmd_jump" class="fg-cmd-jump" type="button" title="快速全局搜角色 (Ctrl+K)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><span class="fg-cmd-txt">直搜角色</span><kbd class="fg-kbd">Ctrl K</kbd></button>
        </div>
      </div>

      <div class="fg-body">
        <!-- TAB 1: 实时状态 -->
        <div class="fg-pane active" data-pane="status">
          <div class="fg-kpi-grid">
            <button id="fg_kpi_btn_works" class="fg-kpi" type="button" title="点击直达作品与角色库">
              <span class="fg-kpi-label">01 / 角色库 ›</span>
              <span id="fg_kpi_total" class="fg-kpi-val">0</span>
            </button>
            <button id="fg_kpi_btn_scan" class="fg-kpi" type="button" title="点击立即扫描刷新绿灯角色">
              <span class="fg-kpi-label">02 / 绿灯中 ↻</span>
              <span id="fg_kpi_active" class="fg-kpi-val">0</span>
            </button>
            <button id="fg_kpi_btn_outfits" class="fg-kpi" type="button" title="点击直达独立服装区换装">
              <span class="fg-kpi-label">03 / 服装区 ›</span>
              <span id="fg_kpi_outfits" class="fg-kpi-val">0 / 0</span>
            </button>
          </div>
          <div class="fg-status-workbench">
            <div class="fg-status-col-left">
              <div class="fg-card">
            <div class="fg-row" style="flex-wrap:wrap;gap:6px;">
              <strong id="fg_active_title">当前绿灯中转角色（0 人）</strong>
              <div style="display:flex;flex-wrap:wrap;gap:5px;">
                <button id="fg_active_batch_btn" class="fg-btn sm sec" type="button" style="display:none;">批量管理</button>
                <button id="fg_batch_undo_btn" class="fg-btn sm sec" type="button" style="display:none;">↩ 撤销</button>
                <button id="fg_clear_pins" class="fg-btn sm sec" type="button">清空手动</button>
                <button id="fg_clear_blocks" class="fg-btn sm sec" type="button" style="display:none;">恢复屏蔽</button>
              </div>
            </div>
            <div id="fg_scope_bar" class="fg-muted" style="margin-bottom:4px;"></div>
            <div id="fg_active_batch_bar" class="fg-batch-bar" style="display:none;">
              <button id="fg_active_sel_all" class="fg-btn sm sec" type="button">全选</button>
              <button id="fg_active_blk_sel" class="fg-btn sm danger" type="button" disabled>屏蔽所选 (0)</button>
              <button id="fg_active_keep_sel" class="fg-btn sm green" type="button" disabled>只留所选 (0)</button>
              <button id="fg_active_batch_done" class="fg-btn sm sec" type="button">完成</button>
            </div>
            <div id="fg_active_chips" class="fg-chips"></div>
            <div id="fg_active_detail" class="fg-kw-drawer" style="display:none;"></div>
          </div>

          <div class="fg-card">
            <div class="fg-row" style="flex-wrap:wrap;gap:6px;">
              <strong id="fg_blocked_title">屏蔽名单（0 人）</strong>
              <div style="display:flex;flex-wrap:wrap;gap:5px;">
                <button id="fg_blk_floor_btn" class="fg-btn sm green" type="button" style="display:none;">恢复本楼命中 (0)</button>
                <button id="fg_blk_batch_btn" class="fg-btn sm sec" type="button" style="display:none;">批量恢复</button>
                <button id="fg_clear_blocks_card" class="fg-btn sm sec" type="button" style="display:none;">全部恢复</button>
              </div>
            </div>
            <div id="fg_blocked_search_row" class="fg-row" style="display:none;">
              <input id="fg_blocked_search" class="fg-input" type="text" placeholder="搜角色名或作品名筛选，支持全选批量恢复..." />
            </div>
            <div id="fg_blk_batch_bar" class="fg-batch-bar" style="display:none;">
              <button id="fg_blk_sel_vis" class="fg-btn sm sec" type="button">全选当前筛选 (0)</button>
              <button id="fg_blk_sel_floor" class="fg-btn sm sec" type="button" style="display:none;">选中本楼命中 (0)</button>
              <button id="fg_blk_restore_sel" class="fg-btn sm green" type="button" disabled>恢复所选 (0)</button>
              <button id="fg_blk_batch_done" class="fg-btn sm sec" type="button">完成</button>
            </div>
            <div id="fg_blocked_chips" class="fg-chips">
              <span class="fg-muted">暂无屏蔽角色（在上方命中胶囊点 × 可临时屏蔽误触发，随时可在这里恢复）</span>
            </div>
          </div>

            </div>
            <div class="fg-status-col-right">
              <div class="fg-card">
            <div class="fg-row">
              <strong>扫描诊断</strong>
              <span id="fg_diag_meta" class="fg-muted">尚未扫描</span>
            </div>
            <div id="fg_diag_wb" class="fg-muted">世界书：尚未写入</div>
            <div id="fg_diag_chatu8" class="fg-muted">智绘姬：尚未同步</div>
            <div id="fg_diag_preview" class="fg-preview">等待扫描（收到 AI 回复或点右上角「立即扫描」后这里会显示完整清洗正文）</div>
          </div>

          <details class="fg-card">
            <summary>粘贴文本自检（验证花式格式清洗与命中）</summary>
            <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">
              <textarea id="fg_test_input" class="fg-textarea" placeholder="粘贴任意带 <think> / HTML / **加粗** 的回复测试..."></textarea>
              <div class="fg-row">
                <button id="fg_test_run" class="fg-btn sm" type="button">测试清洗并匹配</button>
                <span id="fg_test_stat" class="fg-muted"></span>
              </div>
              <div id="fg_test_out" class="fg-preview" style="display:none;"></div>
            </div>
          </details>
            </div>
          </div>
        </div>

        <!-- TAB 2: 全作品分级目录 & 手动中转（App 书架卡片风） -->
        <div class="fg-pane" data-pane="works">
          <div id="fg_works_dir_card" class="fg-workbench">
            <div id="fg_works_sheet_backdrop" class="fg-sheet-backdrop"></div>
            <aside id="fg_works_sidebar" class="fg-wb-side">
              <div class="fg-sheet-hd">
                <strong>作品分类与筛选</strong>
                <button id="fg_works_sheet_close" class="fg-btn sm green" type="button">完成</button>
              </div>
              <div class="fg-side-sec-lbl fg-pc-only-lbl">浏览视图</div>
              <div id="fg_work_view_seg_pc" class="fg-work-view-seg">
                <button type="button" class="fg-wv-btn active" data-wv="standalone"><span class="fg-wv-lbl">独立作品</span><span class="fg-wv-cnt" data-wv-cnt="standalone">0</span></button>
                <button type="button" class="fg-wv-btn" data-wv="series"><span class="fg-wv-lbl">系列合集</span><span class="fg-wv-cnt" data-wv-cnt="series">0</span></button>
              </div>
              <div class="fg-side-sec-lbl" style="margin-top:8px;">大类</div>
              <div id="fg_cat_bar" class="fg-cat-grid"></div>
              <div id="fg_sub_bar" class="fg-sub-scroll" style="display:none;"></div>
              <div class="fg-side-sec-lbl" style="margin-top:10px;">排序与筛选</div>
              <div id="fg_work_filter_drawer" class="fg-side-filters">
              <select id="fg_work_sort" class="fg-select" style="flex:1;min-width:86px;">
                <option value="year_desc">排序：新→老</option>
                <option value="year_asc">排序：老→新</option>
                <option value="count_desc">排序：热门</option>
              </select>
              <select id="fg_work_region" class="fg-select" style="flex:1;min-width:96px;">
                <option value="all">全部地区</option>
                <option value="jp">日本</option>
                <option value="cn">中国</option>
                <option value="west">欧美</option>
                <option value="kr">韩国</option>
                <option value="other">其他/企划</option>
              </select>
              <select id="fg_work_era" class="fg-select" style="flex:1;min-width:96px;">
                <option value="all">全部年代</option>
                <option value="2020s">2020s (2020+)</option>
                <option value="2010s">2010s (2010-19)</option>
                <option value="2000s">2000s (2000-09)</option>
                <option value="1990s">90年代 (1990-99)</option>
                <option value="pre1990">80年代及更早</option>
                <option value="unknown">待补年份</option>
              </select>
            </div>
            </aside>
            <div class="fg-wb-main">
              <div class="fg-wb-top">
                <strong id="fg_work_header" class="fg-wb-title">全作品目录</strong>
                <div id="fg_work_view_seg_mb" class="fg-work-view-seg fg-wv-mobile">
                  <button type="button" class="fg-wv-btn active" data-wv="standalone"><span class="fg-wv-lbl">独立作品</span><span class="fg-wv-cnt" data-wv-cnt="standalone">0</span></button>
                  <button type="button" class="fg-wv-btn" data-wv="series"><span class="fg-wv-lbl">系列合集</span><span class="fg-wv-cnt" data-wv-cnt="series">0</span></button>
                </div>
                <div class="fg-wb-acts">
                  <button id="fg_diy_new_btn" class="fg-btn sm green" type="button">＋ 自建DIY</button>
                  <button id="fg_work_scope_batch_btn" class="fg-btn sm sec" type="button" title="一次勾选多部作品批量加入或移出仅扫列表">多选仅扫</button>
                  <button id="fg_open_global_char" class="fg-btn sm sec" type="button">直接搜角色 ›</button>
                  <button id="fg_scope_clear" class="fg-btn sm sec" type="button" style="display:none;">清空仅扫</button>
                </div>
              </div>
              <div class="fg-toolbar fg-wb-searchbar">
                <input id="fg_work_search" class="fg-input" type="text" placeholder="搜作品名 / 英文名 / 年份..." />
                <button id="fg_work_filter_toggle" class="fg-btn sm sec fg-sheet-trigger" type="button">分类 · 筛选 ▾</button>
              </div>
            <div id="fg_work_scope_batch_bar" style="display:none;margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(236,72,153,.08);border:1px solid rgba(236,72,153,.28);gap:6px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
              <span id="fg_work_scope_batch_info" style="font-size:12px;font-weight:700;">已勾选 0 部（支持跨页/搜索/点系列整组勾选）</span>
              <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                <button id="fg_ws_sel_page" class="fg-btn sm sec" type="button">全选本页</button>
                <button id="fg_ws_clear_sel" class="fg-btn sm sec" type="button">清空勾选</button>
                <button id="fg_ws_add_scope" class="fg-btn sm green" type="button">＋ 加入仅扫</button>
                <button id="fg_ws_set_scope" class="fg-btn sm" type="button">⚡ 仅扫所选</button>
                <button id="fg_ws_rm_scope" class="fg-btn sm sec" type="button">－ 移出仅扫</button>
              </div>
            </div>
            <div id="fg_franchise_bar" class="fg-franchise-bar"><span id="fg_franchise_title" style="font-weight:700;"></span><button id="fg_franchise_back" class="fg-btn sm sec" type="button">← 返回全作品</button></div>
          <div id="fg_work_chips" class="fg-work-grid"></div>
            <div id="fg_work_pager" class="fg-pager">
              <button id="fg_work_prev" class="fg-btn sm sec" type="button">‹ 上页</button>
              <span id="fg_work_page_info" class="fg-pager-txt">1 / 1 页</span>
              <button id="fg_work_next" class="fg-btn sm sec" type="button">下页 ›</button>
            </div>
            </div>
          </div>

          <div id="fg_works_char_card" class="fg-card" style="display:none;">
            <div class="fg-breadcrumb">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                <button id="fg_back_to_works" class="fg-btn sm sec" type="button">← 返回作品</button>
                <strong id="fg_char_scope_title" style="font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">全部作品角色</strong>
              </div>
              <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;"><button id="fg_fold_skins_btn" class="fg-btn sm sec" type="button" style="display:none;" title="折叠或展开同角色多套皮肤/形态">折叠皮肤</button><button id="fg_toggle_scope_btn" class="fg-btn sm sec" type="button" style="display:none;">仅扫此作品</button></div>
            </div>
            <div class="fg-toolbar" style="margin-bottom:6px;">
              <input id="fg_char_search" class="fg-input" type="text" placeholder="搜角色名或别名（如：企业、胡德）..." />
              <button id="fg_char_search_btn" class="fg-btn sm" type="button">搜索</button>
            </div>
            <div class="fg-toolbar" style="margin-bottom:8px;gap:6px;">
              <select id="fg_char_gender" class="fg-select" style="flex:1;min-width:0;">
                <option value="all">性别: 全部</option>
                <option value="1">女</option>
                <option value="2">男</option>
                <option value="3">非人/其他</option>
              </select>
              <select id="fg_char_hair" class="fg-select" style="flex:1;min-width:0;">
                <option value="0">发色: 全部</option>
                <option value="4">黑发</option>
                <option value="8">棕发</option>
                <option value="16">金/黄发</option>
                <option value="32">白/银/灰发</option>
                <option value="64">蓝/青发</option>
                <option value="128">粉发</option>
                <option value="256">红发</option>
                <option value="512">紫发</option>
                <option value="1024">绿发</option>
                <option value="2048">橙发</option>
                <option value="4096">多色/渐变</option>
              </select>
              <select id="fg_char_eye" class="fg-select" style="flex:1;min-width:0;">
                <option value="0">瞳色: 全部</option>
                <option value="16384">蓝/青瞳</option>
                <option value="32768">棕瞳</option>
                <option value="65536">红瞳</option>
                <option value="131072">绿瞳</option>
                <option value="262144">紫瞳</option>
                <option value="524288">金/黄/琥珀</option>
                <option value="1048576">黑瞳</option>
                <option value="2097152">粉瞳</option>
                <option value="4194304">灰/白/银</option>
                <option value="8388608">橙瞳</option>
                <option value="16777216">异色瞳</option>
              </select>
              <button id="fg_char_trait_reset" class="fg-btn sm sec" type="button" style="display:none;flex-shrink:0;">重置</button>
            </div>
            <div class="fg-toolbar" style="margin-bottom:8px;gap:6px;flex-wrap:wrap;align-items:center;">
              <select id="fg_char_sort" class="fg-select" style="flex:1;min-width:118px;">
                <option value="default">排序: 默认</option>
                <option value="posts_desc">🔥 D站热度 高→低</option>
                <option value="posts_asc">🔥 D站热度 低→高</option>
              </select>
              <select id="fg_char_heat_preset" class="fg-select" style="flex:0.9;min-width:98px;">
                <option value="0">热度: 全部</option>
                <option value="1000">≥1,000贴</option>
                <option value="100">≥100贴</option>
                <option value="20">≥20贴</option>
                <option value="5">≥5贴</option>
              </select>
              <input id="fg_char_min_posts" class="fg-input" type="number" min="0" step="1" placeholder="精确最低贴数" style="width:108px;flex:0 0 108px;" title="输入精确的 Danbooru 最低贴图数进行筛选" />
              <span id="fg_posts_updated_pill" class="fg-muted" style="font-size:11px;white-space:nowrap;"></span>
            </div>
            <div id="fg_taxonomy_bar" class="fg-tax-bar"></div>
            <div id="fg_char_list" class="fg-list"></div>
            <div id="fg_char_pager" class="fg-pager" style="display:none;">
              <button id="fg_char_prev" class="fg-btn sm sec" type="button">‹ 上页</button>
              <span id="fg_char_page_info" class="fg-pager-txt">1 / 1 页</span>
              <button id="fg_char_next" class="fg-btn sm sec" type="button">下页 ›</button>
            </div>
          </div>
        </div>


        <!-- TAB 2.5: 服装区（专属校服/制服/礼装独立中转） -->
        <div class="fg-pane" data-pane="outfits">
          <div class="fg-workbench fg-outfits-wb">
            <div id="fg_outfits_sheet_backdrop" class="fg-sheet-backdrop"></div>
            <aside id="fg_outfits_sidebar" class="fg-wb-side">
              <div class="fg-sheet-hd">
                <strong>服饰来源与分类</strong>
                <button id="fg_outfits_sheet_close" class="fg-btn sm green" type="button">完成</button>
              </div>
              <div class="fg-side-sec-lbl">来源</div>
              <div id="fg_outfit_origin" class="fg-chips" style="margin-bottom:8px;display:none;"></div>
              <div class="fg-side-sec-lbl">大类</div>
              <div id="fg_outfit_cats" class="fg-chips" style="margin-bottom:8px;"></div>
              <div id="fg_outfit_subs" class="fg-chips" style="margin-bottom:6px;display:none;"></div>
            </aside>
            <div class="fg-wb-main">
              <div id="fg_outfit_worn_card" class="fg-worn-bar">
                <div class="fg-row">
                  <strong id="fg_outfit_active_title" style="font-size:13px;">当前已穿戴服装（0 件）</strong>
                  <div style="display:flex;gap:6px;align-items:center;">
                    <button id="fg_outfit_worn_toggle" class="fg-btn sm sec" type="button">管理 ▾</button>
                    <button id="fg_clear_outfit_pins" class="fg-btn sm sec" type="button">清空已穿</button>
                  </div>
                </div>
                <div id="fg_outfit_worn_body" class="fg-worn-body">
                  <div class="fg-row" style="margin-top:8px;gap:10px;flex-wrap:wrap;">
                    <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;">
                      <input id="fg_outfit_enable" type="checkbox" /> 启用服装区中转
                    </label>
                    <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;" title="默认关闭以防正文误触，推荐平时在下方手动点选需要穿的专属服装">
                      <input id="fg_outfit_auto" type="checkbox" /> 允许正文关键词自动触发（默认关闭防误触）
                    </label>
                  </div>
                  <div id="fg_outfit_active_chips" class="fg-chips" style="margin-top:6px;">
                    <span class="fg-muted">当前未穿戴专属服装（点击下方「穿上」即加入绿灯中转，不占角色名额）</span>
                  </div>
                  <details id="fg_outfit_preview_box" style="margin-top:8px;display:none;">
                    <summary class="fg-muted" style="font-size:11.5px;cursor:pointer;">查看实际发送的服装世界书文本</summary>
                    <div id="fg_outfit_send_preview" class="fg-outfit-send-preview"></div>
                  </details>
                </div>
              </div>

              <div class="fg-wb-top" style="margin-top:2px;">
                <strong id="fg_outfit_lib_title" class="fg-wb-title">专属服饰 / 校服库（0 件）</strong>
                <span id="fg_outfit_page_info" class="fg-muted"></span>
              </div>
              <div class="fg-toolbar fg-wb-searchbar">
                <input id="fg_outfit_search" class="fg-input" type="text" placeholder="搜校服/制服/作品名或英文tag..." />
                <button id="fg_outfit_filter_btn" class="fg-btn sm sec fg-sheet-trigger" type="button">全部分类 ▾</button>
              </div>
              <div id="fg_outfit_list" class="fg-outfit-grid"></div>
              <div class="fg-sticky-pager">
                <button id="fg_outfit_prev" class="fg-btn sm sec" type="button">‹ 上页</button>
                <span id="fg_outfit_pager_mid" class="fg-muted" style="font-size:12px;">1 / 1 页</span>
                <button id="fg_outfit_next" class="fg-btn sm sec" type="button">下页 ›</button>
              </div>
            </div>
          </div>
        </div>

        <!-- TAB 3: 词库管理与设置 -->
        <div class="fg-pane" data-pane="eggs" id="fg_pane_eggs"></div>
          <div class="fg-pane" data-pane="settings">
          <div class="fg-card">
            <div class="fg-row">
              <strong>云端在线下载资料库（免传大文件）</strong>
            </div>
            <div class="fg-toolbar" style="margin-bottom:6px;">
              <input id="fg_cloud_url" class="fg-input" type="text" placeholder="填入 GitHub/直链 manifest.json 地址" />
              <button id="fg_cloud_dl" class="fg-btn sm green" type="button">下载/更新</button>
            </div>
            <div id="fg_cloud_msg" class="fg-muted">支持 GitHub Raw / jsDelivr 自动加速回退与分片差分秒更（单片 < 3 MB，零 OOM）。</div>
          </div>

          <div class="fg-card">
            <div class="fg-row">
              <strong id="fg_pack_stat">未导入数据包</strong>
            </div>
            <div class="fg-row" style="gap:6px;">
              <label class="fg-btn sm" style="display:inline-block;">
                覆盖导入全库
                <input id="fg_file_full" type="file" accept=".json,.gz,application/json,application/gzip" style="display:none;" />
              </label>
              <label class="fg-btn sm green" style="display:inline-block;">
                增量合并去重
                <input id="fg_file_merge" type="file" accept=".json,.gz,application/json,application/gzip" style="display:none;" />
              </label>
              <button id="fg_export_pack" class="fg-btn sm sec" type="button">导出备份</button>
              <button id="fg_health_btn" class="fg-btn sm sec" type="button">词库体检</button>
              <button id="fg_chatu8_diag_btn" class="fg-btn sm sec" type="button">查智绘姬结构</button>
              <button id="fg_dedup_btn" class="fg-btn sm sec" type="button" style="display:none;">一键去重</button>
              <button id="fg_rollback_btn" class="fg-btn sm sec" type="button" style="display:none;">撤销导入</button>
            </div>
            <div class="fg-row">
              <label class="fg-muted"><input id="fg_merge_overwrite" type="checkbox" /> 增量合并时覆盖同名角色（不勾则自动跳过重复）</label>
            </div>
            <div id="fg_import_msg" class="fg-muted">支持本脚本数据包 JSON 或任意标准酒馆世界书单卷 JSON 直接去重合并。</div>
          </div>

          <div class="fg-card">
            <div class="fg-row">
              <label>悬浮球样式
                <select id="fg_float_mode" class="fg-select">
                  <option value="edge">贴边微条（不挡画面·推荐）</option>
                  <option value="pill">磨砂小胶囊（可上下拖动）</option>
                  <option value="hidden">完全隐藏（用魔棒菜单/脚本按钮）</option>
                </select>
              </label>
              <label>界面主题
                <select id="fg_skin_sel" class="fg-select" title="切换界面皮肤（支持持续扩展）">${SKIN_REGISTRY.map((s) => `<option value="${s.id}">${s.label}</option>`).join('')}</select>
                <select id="fg_theme_sel" class="fg-select">
                  <option value="light">极简浅色</option>
                  <option value="dark">深色夜间</option>
                </select>
              </label>
              <label>字体大小
                <select id="fg_font_scale" class="fg-select">
                  <option value="auto">按屏幕自动适配（推荐）</option>
                  <option value="0.9">紧凑小号 (90%)</option>
                  <option value="1">标准比例 (100%)</option>
                  <option value="1.12">舒适偏大 (112%)</option>
                  <option value="1.25">护眼大号 (125%)</option>
                </select>
              </label>
            </div>
            <div class="fg-row">
              <label>扫描对象
                <select id="fg_role" class="fg-select">
                  <option value="assistant">仅 AI 输出（推荐）</option>
                  <option value="all">AI 输出 + 玩家输入</option>
                </select>
              </label>
              <label>最近
                <select id="fg_depth" class="fg-select">
                  <option value="1">1 楼</option>
                  <option value="2">2 楼</option>
                  <option value="3">3 楼</option>
                  <option value="4">4 楼</option>
                  <option value="5">5 楼</option>
                </select>
              </label>
              <label title="推荐 5~30（默认 12），填 0 表示仅手动中转不自动扫，无上下限；手动中转角色不占此名额">扫描上限
                <input id="fg_max" class="fg-input" type="number" min="0" step="1" style="width:68px;padding:4px 6px;" />
                <span class="fg-muted" style="font-size:11px;">人(推荐5~30·不限)</span>
              </label>
            </div>
            <div class="fg-row">
              <label><input id="fg_enabled" type="checkbox" /> 自动绿灯同步</label>
            <label title="关闭后绝不发送任何角色词条，不影响服装与彩蛋正常触发"><input id="fg_send_chars" type="checkbox" /> 发送角色词条（关掉仅留服装与彩蛋）</label>
              <label><input id="fg_auto_select" type="checkbox" /> 自动勾智绘姬白名单</label>
              <label><input id="fg_chatu8_regex" type="checkbox" /> 优先用智绘姬正则洗正文</label>
              <label><input id="fg_clean_text" type="checkbox" /> 清洗思维链/HTML</label>
            </div>
            <div class="fg-row">
              <label><input id="fg_skin_filter" type="checkbox" /> 未点名皮肤防刷屏</label>
              <label title="开启「仅扫指定作品」时，所选作品内的本体角色自动免除作品/外貌 AND 校验、直接单名触发（C档换装皮肤仍保留 AND 防打架）"><input id="fg_scope_single" type="checkbox" /> 仅扫作品免AND(单名直触)</label>
              <label title="仅扫：只扫已选作品；主场+客串：已选作品享受单名直触，其余全库作品继续按原 AND 规则客串">作用域模式
                <select id="fg_scope_mode" class="fg-select" style="padding:3px 6px;font-size:12px;">
                  <option value="only">纯仅扫（只扫所选）</option>
                  <option value="home_plus_all">主场+全库客串</option>
                </select>
              </label>
              <label><input id="fg_skip_greeting" type="checkbox" /> 跳过开场白(第0楼)</label>
              <label><input id="fg_toast_toggle" type="checkbox" /> 命中顶部轻提示</label>
            </div>
          </div>

          <div class="fg-card">
            <div class="fg-card-hd"><span>🔬 性能诊断探针（120Hz / 10万词库排查）</span></div>
            <div class="fg-row" style="gap:6px;flex-wrap:wrap;margin-top:6px;">
              <button id="fg_perf_fps_btn" class="fg-btn sm sec" type="button">开启实时 FPS 监测</button>
              <button id="fg_perf_bench_btn" class="fg-btn sm green" type="button">⚡ 一键性能压测</button>
              <button id="fg_perf_copy_btn" class="fg-btn sm sec" type="button">📋 复制诊断报告</button>
            </div>
            <pre id="fg_perf_out" class="fg-diag-pre" style="margin:8px 0 0;padding:8px 10px;max-height:220px;overflow-y:auto;overflow-x:hidden;background:var(--fg-input);border:1px solid var(--fg-border);border-radius:8px;font-size:11px;line-height:1.45;white-space:pre-wrap;word-break:break-word;width:100%;box-sizing:border-box;">点击「⚡ 一键性能压测」或「开启实时 FPS 监测」后，这里会列出每一环节的真实毫秒耗时与帧率数据。</pre>
          </div>

          <div class="fg-row" style="justify-content:flex-end;">
            <button id="fg_clear_db" class="fg-btn sm danger" type="button">清空本地 IndexedDB 词库</button>
          </div>
        </div>

        <!-- TAB GUIDE: 内置使用说明页 -->
        <div class="fg-pane" data-pane="guide">
          <div class="fg-card">
            <div class="fg-row" style="margin-bottom:8px;">
              <strong style="font-size:14px;">📖 同人图鉴 · 使用说明（${SCRIPT_VERSION}）</strong>
              <button id="fg_guide_back" class="fg-btn sm sec" type="button">← 返回</button>
            </div>
            <div class="fg-muted" style="font-size:12px;line-height:1.65;">
              本脚本自动扫描最近 AI 回复中的同人角色，将命中角色的 5 行画图设定动态写入中转世界书（<code>${RELAY_BOOK_NAME}</code>），并自动同步给智绘姬（<code>st-chatu8</code> / <code>st-chatu8-dna</code>），同时支持 <b>柏宝绘（ST-BaiBai-Image）</b> 只读联动与 <b>🎁 彩蛋注入</b>；现已适配 <code>v5.35.0</code> 分片云端库（<b>19 万+</b> 纯简体中文精品角色 / <b>1.5 万+</b> 作品 / <b>7.89 万+</b> 服饰），并支持「仅扫/主场单名直触 + 云端系列作限定简称」，实现零卡顿、低 Token 消耗出图。
            </div>
          </div>

          <div class="fg-card">
            <strong style="font-size:13px;">🚀 新手三步上手</strong>
            <ol style="margin:6px 0 0 18px;padding:0;font-size:12px;line-height:1.7;">
              <li><b>导入词库</b>：切到「设置」，点「下载/更新」（支持分片秒更，也支持直接导入本地完整 <code>.zip</code> / <code>.json.gz</code> 数据包）。</li>
              <li><b>开启自动扫描</b>：确认顶栏显示「● 运行中」，回到酒馆正常聊天，AI 回复后会自动极速同步中转世界书与智绘姬白名单。</li>
              <li><b>检查命中</b>：打开「实时状态」可查看本楼命中的角色胶囊，点击胶囊可展开完整触发词与实际写入正文。</li>
            </ol>
          </div>

          <div class="fg-card">
            <strong style="font-size:13px;">🎛️ 核心功能速查</strong>
            <ul style="margin:6px 0 0 18px;padding:0;font-size:12px;line-height:1.7;">
              <li><b>固定常驻（手动中转）</b>：在「作品分类 → 角色列表」或形态抽屉点「手动中转」，角色条目会以<b>蓝灯常驻（<code>constant</code>）+ 智绘姬 <code>force</code></b> 写入，无需正文触发词也能 100% 发送，且<b>不占用自动扫描人数名额</b>。</li>
              <li><b>扫描上限无限制</b>：在「设置」中默认推荐 <code>12</code> 人（推荐区间 <code>5~30</code>），但已取消上下限约束——可填 <code>0</code>（仅用手动中转）或任意大数字。</li>
              <li><b>书架分类与 D 站热度（v4.2+）</b>：作品广场支持<b>系列合集 / 独立作品</b>分栏、23 细类书架目录、地区/年代筛选，以及<b>按 Danbooru 热度排序与热度阈值筛选</b>（支持全形态独立热度）。</li>
              <li><b>专属形态图鉴抽屉与细分筛选</b>：进入热门大作可按阵营 / 势力 / 学院 / 职阶等细分胶囊筛选；点角色卡右上「<code>N形态 ›</code>」可打开专属形态抽屉，查看原作设定与换装对比。</li>
              <li><b>独立服装区与 🎁 彩蛋库</b>：服装区默认关闭正文自动触发防误触，点「穿上」即蓝灯常驻（不占角色名额）；彩蛋页支持独立云端分片包与按角色数自动配装/人设。</li>
              <li><b>DIY 修改与自建 OC</b>：任意角色可点「✏️ DIY」修改触发词或画图设定，也能点「＋ 自建DIY」捏原创角色；所有 DIY 独立保存，云端更新词库不会覆盖。</li>
            </ul>
          </div>

          <div class="fg-card">
            <strong style="font-size:13px;">🛠️ 常见排查（没出图 / 没命中看这里）</strong>
            <ul style="margin:6px 0 0 18px;padding:0;font-size:12px;line-height:1.7;">
              <li><b>第 0 楼开场白没扫到？</b>脚本默认开启「跳过第 0 楼开场白」防开局误触，聊一轮让 AI 回复第 2 楼即可，或在「设置」里关掉该开关。</li>
              <li><b>重名角色没触发？</b>只有全局唯一全名支持直通；常见短名（如「企业」「爱丽丝」）需在对话上下文里同时出现作品名，或直接点「手动中转」蓝灯常驻。</li>
              <li><b>智绘姬自动生图没吃到最新角色？</b>脚本保留 200ms 稳妥防抖，并在智绘姬发出 <code>generate-image-request</code> 生图请求时门前拦截同步、写完中转书再放行，同时检测选区失效自动补写；若仍异常可在「实时状态」看「智绘姬同步」诊断行或点「⚡ 立即扫描」。</li>
              <li><b>导入出错想反悔？</b>在「设置」点「撤销导入」即可无损恢复上一个可用词库版本。</li>
            </ul>
          </div>
        </div>

        <div class="fg-pane" data-pane="baibai">
          <div id="fg_baibai_card" class="fg-card">
            <div class="fg-row" style="margin-bottom:6px;">
              <strong style="font-size:13px;">柏宝绘（ST-BaiBai-Image）联动自检（按需只读）</strong>
              <div style="display:flex;gap:6px;align-items:center;">
                <span id="fg_baibai_backend_badge" class="fg-bb-badge">探测中</span>
                <button id="fg_baibai_refresh" class="fg-btn sm sec" type="button">刷新自检</button>
              </div>
            </div>
            <div id="fg_baibai_wb_line" class="fg-muted" style="font-size:12px;line-height:1.5;"></div>
            <div id="fg_baibai_conflicts" style="margin-top:6px;display:flex;flex-direction:column;gap:5px;"></div>
            <div id="fg_baibai_tips" class="fg-muted" style="margin-top:6px;font-size:11px;line-height:1.45;"></div>
          </div>

          <details class="fg-card" id="fg_baibai_wb_preview_box">
            <summary id="fg_baibai_wb_preview_sum" style="cursor:pointer;font-size:12.5px;font-weight:600;">查看当前会发送给柏宝绘的绿灯世界书条目（0 条 · 只读）</summary>
            <div id="fg_baibai_wb_preview_list" style="margin-top:8px;display:flex;flex-direction:column;gap:6px;max-height:360px;overflow-y:auto;"></div>
          </details>
        </div>
      </div>
      <div id="fg_diy_overlay" style="display:none;position:fixed;inset:0;z-index:2147483647;background:rgba(10,12,20,0.62);align-items:center;justify-content:center;padding:12px;box-sizing:border-box;">
        <div style="width:100%;max-width:460px;max-height:86vh;overflow-y:auto;background:var(--fg-card);color:var(--fg-text);border:1px solid var(--fg-border);border-radius:14px;padding:14px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <strong id="fg_diy_title" style="font-size:14px;">✏️ DIY 编辑角色词条</strong>
            <button id="fg_diy_close" class="fg-btn sm sec" type="button">✕ 关闭</button>
          </div>
          <div class="fg-muted" style="font-size:11px;">所有 DIY 修改与自建角色均独立保存，云端更新词库时自动叠加保留、永不丢失。</div>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
            <span>角色显示名</span>
            <input id="fg_diy_name" class="fg-input" type="text" placeholder="例如：帆羽来爱 / 我的自建OC" />
          </label>
          <label id="fg_diy_work_wrap" style="display:none;flex-direction:column;gap:4px;font-size:12px;">
            <span>所属作品名（留空归入「我的 DIY 自建」）</span>
            <input id="fg_diy_work" class="fg-input" type="text" placeholder="例如：我的 DIY 自建" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
            <span>主触发词（用英文逗号 , 或中文逗号 ， 分隔）</span>
            <input id="fg_diy_keys" class="fg-input" type="text" placeholder="例如：帆羽来爱, 帆羽克蕾亚, Cure Eclair" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
            <span>辅助触发词（可选，留空=出现主词即直接触发）</span>
            <input id="fg_diy_sec" class="fg-input" type="text" placeholder="例如：名侦探光之美少女, 探Q" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
            <span>写入世界书的 5 行画图设定正文</span>
            <textarea id="fg_diy_content" class="fg-input" rows="6" style="font-family:monospace;font-size:11.5px;resize:vertical;" placeholder="角色名，角色的tag是xxx，作品名是yyy。&#10;角色的外貌tag是..."></textarea>
          </label>
          <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:2px;">
            <button id="fg_diy_reset" class="fg-btn sm danger" type="button" style="display:none;margin-right:auto;">↩ 恢复原版</button>
            <button id="fg_diy_cancel" class="fg-btn sm sec" type="button">取消</button>
            <button id="fg_diy_save" class="fg-btn sm green" type="button">💾 保存并立即生效</button>
          </div>
        </div>
      </div>
      <div id="fg_perf_hud" class="fg-perf-hud"></div>
    `;

    backdrop.appendChild(modal);
    root.appendChild(backdrop);
    vpResizeHandler = () => { if (backdrop.classList.contains('open')) syncViewportBox(); };
    const jumpGlobalSearch = () => {
      const wtab = modal.querySelector('.fg-tab[data-tab="works"]');
      if (wtab) wtab.click();
      const gbtn = modal.querySelector('#fg_open_global_char');
      if (gbtn) gbtn.click();
      setTimeout(() => {
        const inp = modal.querySelector('#fg_char_search');
        if (inp) { inp.focus(); inp.select && inp.select(); }
      }, 60);
    };
    const cmdBtn = modal.querySelector('#fg_cmd_jump');
    if (cmdBtn) cmdBtn.addEventListener('click', jumpGlobalSearch);
    topDoc.addEventListener('keydown', (e) => {
      if (!backdrop.classList.contains('open')) return;
      if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
        e.preventDefault();
        jumpGlobalSearch();
      }
    });
    try {
      topWin.addEventListener('resize', vpResizeHandler);
      if (topWin.visualViewport) topWin.visualViewport.addEventListener('resize', vpResizeHandler);
    } catch {}

    // 绑定 Tab 切换
    let lastNonGuideTab = 'status';
    modal.querySelectorAll('.fg-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const nextTab = tabBtn.getAttribute('data-tab') || 'status';
        if (activeTab && activeTab !== 'guide' && nextTab === 'guide') lastNonGuideTab = activeTab;
        activeTab = nextTab;
        modal.querySelectorAll('.fg-tab').forEach((b) => b.classList.toggle('active', b === tabBtn));
        modal.querySelectorAll('.fg-pane').forEach((p) => p.classList.toggle('active', p.getAttribute('data-pane') === activeTab));
        if (activeTab === 'works') {
          renderWorkChips();
          renderCharList();
        } else if (activeTab === 'outfits') {
          renderOutfitTab();
        } else if (activeTab === 'baibai') {
          if (typeof updatePanelUI === 'function') updatePanelUI();
        } else if (activeTab === 'eggs') {
          renderEggTab();
        }
        if (activeTab !== 'eggs' && typeof cleanupEggTabDom === 'function') {
          cleanupEggTabDom();
        }
      });
    });

    modal.querySelector('#fg_close_btn').addEventListener('click', closeModal);
    modal.addEventListener('click', (ev) => {
      const a = ev.target && ev.target.closest ? ev.target.closest('a.fg-danbooru-link') : null;
      if (!a) return;
      const href = a.getAttribute('href') || '';
      if (typeof isDanbooruWarnSkipped === 'function' && isDanbooruWarnSkipped()) {
        try {
          const w = topWin.open(href, '_blank', 'noopener,noreferrer');
          if (w) ev.preventDefault();
        } catch {}
        return;
      }
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof openDanbooruConfirmDialog === 'function') {
        openDanbooruConfirmDialog(href, a.getAttribute('data-dbtag') || '');
      }
    });
    modal.querySelector('#fg_quick_scan').addEventListener('click', () => runSync(true, '手动点击扫描'));
    modal.querySelector('#fg_guide_back')?.addEventListener('click', () => switchToTab(lastNonGuideTab || 'status'));

    function switchToTab(tabName) {
      const btn = modal.querySelector(`.fg-tab[data-tab="${tabName}"]`);
      if (btn) btn.click();
    }

    function applySkinVisuals() {
      const skinId = getSkinObj(cfg.skin).id;
      modal.setAttribute('data-skin', skinId);
      const isLive = skinId === 'prichan-live';
      const bTitle = modal.querySelector('#fg_brand_title');
      if (bTitle) bTitle.textContent = '同人图鉴';
      const bSub = modal.querySelector('#fg_brand_sub');
      if (bSub) bSub.textContent = `ON AIR · ATLAS ${SCRIPT_VERSION}`;
      const floatEl = topDoc.getElementById(FLOAT_ID);
      if (floatEl) floatEl.classList.toggle('skin-subtle', !isLive);
      const pwrBtn = modal.querySelector('#fg_power_quick');
      if (pwrBtn) {
        pwrBtn.textContent = cfg.enabled ? '● 运行中' : '○ 已暂停';
        pwrBtn.classList.toggle('paused', !cfg.enabled);
      }
    }

    modal.querySelector('#fg_power_quick')?.addEventListener('click', () => {
      cfg.enabled = !cfg.enabled;
      saveCfg();
      applySkinVisuals();
      updatePanelUI();
      if (cfg.enabled) {
        showToast('🟢 已恢复自动绿灯扫描');
        runSync(true, '顶栏恢复扫描');
      } else {
        showToast('⏸ 已暂停自动扫描（手动中转与服装区仍可操作）');
      }
    });
    modal.querySelector('#fg_kpi_btn_works')?.addEventListener('click', () => switchToTab('works'));
    modal.querySelector('#fg_kpi_btn_scan')?.addEventListener('click', () => runSync(true, '仪表条快捷扫描'));
    modal.querySelector('#fg_kpi_btn_outfits')?.addEventListener('click', () => switchToTab('outfits'));

    function syncWorksViewMode() {
      const dirCard = modal.querySelector('#fg_works_dir_card');
      const charCard = modal.querySelector('#fg_works_char_card');
      const showChars = worksViewMode === 'chars' || Boolean(selectedWorkTag);
      if (dirCard) dirCard.style.display = showChars ? 'none' : 'block';
      if (charCard) charCard.style.display = showChars ? 'block' : 'none';
    }
    const resetCharTraitControls = () => {
      selectedCharGender = 'all'; selectedCharHair = 0; selectedCharEye = 0;
      const gEl = modal.querySelector('#fg_char_gender'); if (gEl) gEl.value = 'all';
      const hEl = modal.querySelector('#fg_char_hair'); if (hEl) hEl.value = '0';
      const eEl = modal.querySelector('#fg_char_eye'); if (eEl) eEl.value = '0';
      const rBtn = modal.querySelector('#fg_char_trait_reset'); if (rBtn) rBtn.style.display = 'none';
    };
    modal.querySelector('#fg_back_to_works')?.addEventListener('click', () => {
      selectedWorkTag = '';
      selectedFacetIdx = 0;
      selectedFacetGroup = 'all';
      expandedPersonaKeys.clear();
      worksViewMode = 'dir';
      const inp = modal.querySelector('#fg_char_search');
      if (inp) inp.value = '';
      resetCharTraitControls();
      syncWorksViewMode();
      renderWorkChips();
    });
    modal.querySelector('#fg_open_global_char')?.addEventListener('click', () => {
      selectedWorkTag = '';
      worksViewMode = 'chars';
      charPage = 1;
      syncWorksViewMode();
      renderCharList();
      setTimeout(() => modal.querySelector('#fg_char_search')?.focus(), 40);
    });

    modal.querySelector('#fg_skin_sel')?.addEventListener('change', (e) => {
      cfg.skin = e.target.value || SKIN_REGISTRY[0].id;
      saveCfg();
      applySkinVisuals();
      updatePanelUI();
    });
    applySkinVisuals();


    // 云端一键下载/更新
    modal.querySelector('#fg_cloud_url').addEventListener('change', (e) => {
      cfg.manifestUrl = (e.target.value || '').trim();
      saveCfg();
    });
    modal.querySelector('#fg_cloud_dl').addEventListener('click', async () => {
      const urlEl = modal.querySelector('#fg_cloud_url');
      const msgEl = modal.querySelector('#fg_cloud_msg');
      const btn = modal.querySelector('#fg_cloud_dl');
      const url = (urlEl && urlEl.value ? urlEl.value : '').trim();
      cfg.manifestUrl = url;
      saveCfg();
      if (btn) btn.disabled = true;
      try {
        await downloadCloudPack(url, (t) => { if (msgEl) msgEl.textContent = t; });
      } catch (err) {
        if (msgEl) msgEl.textContent = `云端下载失败：${err && err.message ? err.message : String(err)}`;
        showToast(`🔴 云端下载失败`, true);
      } finally {
        if (btn) btn.disabled = false;
        updatePanelUI();
      }
    });

    // 导入/增量合并/导出
    modal.querySelector('#fg_file_full').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const msgEl = modal.querySelector('#fg_import_msg');
      try { await importFullPack(file, (t) => { msgEl.textContent = t; }); }
      catch (err) { msgEl.textContent = `导入失败：${err && err.message ? err.message : String(err)}`; }
      finally { e.target.value = ''; updatePanelUI(); }
    });

    modal.querySelector('#fg_file_merge').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const msgEl = modal.querySelector('#fg_import_msg');
      const ow = Boolean(modal.querySelector('#fg_merge_overwrite').checked);
      try { await importMergePack(file, ow, (t) => { msgEl.textContent = t; }); }
      catch (err) { msgEl.textContent = `合并失败：${err && err.message ? err.message : String(err)}`; }
      finally { e.target.value = ''; updatePanelUI(); }
    });

    modal.querySelector('#fg_export_pack').addEventListener('click', exportCurrentPack);

    // 服装区事件绑定与渲染
    renderOutfitTab = function renderOutfitTabImpl() {
      const libTitle = modal.querySelector('#fg_outfit_lib_title');
      if (libTitle) libTitle.textContent = `专属服饰 / 校服库（${outfits.length.toLocaleString()} 件）`;

      const actTitle = modal.querySelector('#fg_outfit_active_title');
      if (actTitle) actTitle.textContent = `当前已穿戴服装（${lastMatchedOutfits.length} 件）`;

      const enEl = modal.querySelector('#fg_outfit_enable');
      if (enEl) enEl.checked = cfg.enableOutfits !== false;
      const autoEl = modal.querySelector('#fg_outfit_auto');
      if (autoEl) autoEl.checked = cfg.outfitAutoTrigger === true;

      const actChips = modal.querySelector('#fg_outfit_active_chips');
      if (actChips) {
        actChips.innerHTML = '';
        if (lastMatchedOutfits.length === 0) {
          actChips.innerHTML = '<span class="fg-muted">当前未穿戴专属服装（在下方搜索并点击「穿上」即可手动加入绿灯中转，不占角色名额）</span>';
        } else {
          for (const item of lastMatchedOutfits) {
            const chip = topDoc.createElement('span');
            chip.className = item.pinned ? 'fg-chip pin' : 'fg-chip';
            chip.textContent = `${item.pinned ? '★ ' : '✦ '}${item.name}`;
            const rm = topDoc.createElement('button');
            rm.type = 'button';
            rm.textContent = '×';
            rm.title = '脱下 / 移出中转';
            rm.addEventListener('click', () => {
              cfg.pinnedOutfitIds = (cfg.pinnedOutfitIds || []).filter((x) => x !== item.oid);
              saveCfg();
              runSync(true, `脱下 ${item.name}`);
            });
            chip.appendChild(rm);
            actChips.appendChild(chip);
          }
        }
      }

      // 来源筛选（全部 / 通用穿搭 / 作品专属）+ 分类胶囊（8主类 × 72细类 + 跨类双归属）
      const originEl = modal.querySelector('#fg_outfit_origin');
      const catsEl = modal.querySelector('#fg_outfit_cats');
      const subsEl = modal.querySelector('#fg_outfit_subs');
      const isGenericOutfit = (o) => {
        if (!o) return false;
        const wt = String(o[5] || '').trim().toLowerCase();
        const wc = String(o[7] || '');
        return !wt || wt === 'general' || wt === 'generic_outfit' || wt === 'original' || wc.startsWith('通用');
      };
      const outfitMatchesOrigin = (o, origin) => (
        origin === 'all' ? true : (origin === 'generic' ? isGenericOutfit(o) : !isGenericOutfit(o))
      );
      const outfitMatchesCat = (o, cName) => {
        if (cName === 'all') return true;
        if ((o[6] || '其他服饰') === cName) return true;
        if (Array.isArray(o[10])) {
          for (let k = 0; k < o[10].length; k++) {
            if (outfitSubToCatName.get(o[10][k]) === cName) return true;
          }
        }
        return false;
      };
      let genTotal = 0;
      let workTotal = 0;
      for (let i = 0; i < outfits.length; i++) {
        if (isGenericOutfit(outfits[i])) genTotal++;
        else workTotal++;
      }
      if (originEl) {
        if (genTotal > 0 && workTotal > 0) {
          originEl.style.display = 'flex';
          originEl.innerHTML = '';
          const originOpts = [
            ['all', '全部', outfits.length],
            ['generic', '通用穿搭', genTotal],
            ['work', '作品专属', workTotal],
          ];
          for (const [ov, olabel, ocnt] of originOpts) {
            const ob = topDoc.createElement('button');
            ob.type = 'button';
            ob.className = `fg-seg-btn ${selectedOutfitOrigin === ov ? 'active' : ''}`;
            ob.dataset.origin = ov;
            ob.innerHTML = `<span class="fg-seg-lbl">${escapeHtml(olabel)}</span><span class="fg-seg-cnt">${ocnt}</span>`;
            ob.addEventListener('click', () => {
              selectedOutfitOrigin = ov;
              outfitPage = 1;
              renderOutfitTab();
            });
            originEl.appendChild(ob);
          }
        } else {
          originEl.style.display = 'none';
          originEl.innerHTML = '';
          selectedOutfitOrigin = 'all';
        }
      }
      if (catsEl) {
        const catMap = new Map();
        const subMap = new Map();
        let originTotal = 0;
        for (const o of outfits) {
          if (!outfitMatchesOrigin(o, selectedOutfitOrigin)) continue;
          originTotal++;
          const seenC = new Set();
          const c0 = o[6] || '其他服饰';
          seenC.add(c0);
          catMap.set(c0, (catMap.get(c0) || 0) + 1);
          if (Array.isArray(o[10])) {
            for (const sid of o[10]) {
              subMap.set(sid, (subMap.get(sid) || 0) + 1);
              const cn2 = outfitSubToCatName.get(sid);
              if (cn2 && !seenC.has(cn2)) {
                seenC.add(cn2);
                catMap.set(cn2, (catMap.get(cn2) || 0) + 1);
              }
            }
          }
        }
        if (selectedOutfitCat !== 'all' && !catMap.has(selectedOutfitCat)) {
          selectedOutfitCat = 'all';
          selectedOutfitSub = 'all';
          outfitSubsExpanded = false;
          outfitPage = 1;
        }
        if (selectedOutfitSub !== 'all' && !(subMap.get(selectedOutfitSub) > 0)) {
          selectedOutfitSub = 'all';
          outfitSubsExpanded = false;
          outfitPage = 1;
        }
        const cats = [['all', originTotal], ...Array.from(catMap.entries()).sort((a, b) => b[1] - a[1])];
        catsEl.innerHTML = '';
        for (const [cName, cnt] of cats) {
          const btn = topDoc.createElement('button');
          btn.type = 'button';
          btn.className = `fg-cat-chip ${selectedOutfitCat === cName ? 'active' : ''}`;
          const lbl = cName === 'all' ? '全部分类' : cName;
          btn.innerHTML = `<span class="fg-cc-name">${escapeHtml(lbl)}</span><span class="fg-cc-cnt">${cnt}</span>`;
          btn.addEventListener('click', () => {
            selectedOutfitCat = cName;
            selectedOutfitSub = 'all';
            outfitSubsExpanded = false;
            outfitPage = 1;
            renderOutfitTab();
          });
          catsEl.appendChild(btn);
        }
        if (subsEl) {
          const activeCatObj = (selectedOutfitCat !== 'all' && packOutfitTaxonomy)
            ? packOutfitTaxonomy.cats.find((c) => c.name === selectedOutfitCat)
            : null;
          if (activeCatObj && Array.isArray(activeCatObj.subs) && activeCatObj.subs.length > 0) {
            const recentList = Array.isArray(cfg.recentOutfitSubs) ? cfg.recentOutfitSubs.filter((x) => typeof x === 'string' && x.trim()).slice(0, 3) : [];
            const subItems = activeCatObj.subs
              .map(([sid, sname]) => [sid, sname, subMap.get(sid) || 0, recentList.indexOf(sid)])
              .filter((x) => x[2] > 0)
              .sort((a, b) => {
                const ra = a[3] >= 0 ? a[3] : 999;
                const rb = b[3] >= 0 ? b[3] : 999;
                if (ra !== rb) return ra - rb;
                return b[2] - a[2];
              });
            if (subItems.length > 0) {
              subsEl.style.display = 'flex';
              subsEl.classList.toggle('fg-subs-expanded', Boolean(outfitSubsExpanded));
              subsEl.innerHTML = '';
              const allBtn = topDoc.createElement('button');
              allBtn.type = 'button';
              allBtn.className = `fg-btn sm ${selectedOutfitSub === 'all' ? 'green' : 'sec'}`;
              allBtn.textContent = `全部细类 (${catMap.get(selectedOutfitCat) || 0})`;
              allBtn.addEventListener('click', () => { selectedOutfitSub = 'all'; outfitPage = 1; renderOutfitTab(); });
              subsEl.appendChild(allBtn);
              const visibleSubs = (outfitSubsExpanded || subItems.length <= 8) ? subItems : subItems.slice(0, 8);
              for (const [sid, sname, scnt, rIdx] of visibleSubs) {
                const sb = topDoc.createElement('button');
                sb.type = 'button';
                sb.className = `fg-btn sm ${selectedOutfitSub === sid ? 'green' : 'sec'}`;
                sb.textContent = `${rIdx >= 0 ? '★ ' : ''}${sname} (${scnt})`;
                sb.addEventListener('click', () => {
                  selectedOutfitSub = sid;
                  outfitPage = 1;
                  const nextRec = [sid, ...(Array.isArray(cfg.recentOutfitSubs) ? cfg.recentOutfitSubs.filter((x) => typeof x === 'string' && x.trim() && x !== sid) : [])].slice(0, 3);
                  cfg.recentOutfitSubs = nextRec;
                  try { saveCfg(); } catch {}
                  renderOutfitTab();
                });
                subsEl.appendChild(sb);
              }
              if (subItems.length > 8) {
                const expBtn = topDoc.createElement('button');
                expBtn.type = 'button';
                expBtn.id = 'fg_outfit_subs_toggle';
                expBtn.className = 'fg-btn sm sec fg-sub-more';
                expBtn.textContent = outfitSubsExpanded ? '收起 ▴' : `展开全部 (${subItems.length}) ▾`;
                expBtn.addEventListener('click', () => { outfitSubsExpanded = !outfitSubsExpanded; renderOutfitTab(); });
                subsEl.appendChild(expBtn);
              }
            } else {
              subsEl.style.display = 'none';
              subsEl.innerHTML = '';
            }
          } else {
            subsEl.style.display = 'none';
            subsEl.innerHTML = '';
          }
        }
      }

      // 搜索过滤 + 分页列表
      const q = (modal.querySelector('#fg_outfit_search')?.value || '').trim().toLowerCase();
      const matchedIdx = [];
      for (let i = 0; i < outfits.length; i++) {
        const o = outfits[i];
        if (!Array.isArray(o)) continue;
        if (!outfitMatchesOrigin(o, selectedOutfitOrigin)) continue;
        if (!outfitMatchesCat(o, selectedOutfitCat)) continue;
        if (selectedOutfitSub !== 'all' && !(Array.isArray(o[10]) && o[10].includes(selectedOutfitSub))) continue;
        if (q && !matchOutfitDirect(o, q)) continue;
        matchedIdx.push(i);
      }

      const totalPages = Math.max(1, Math.ceil(matchedIdx.length / OUTFIT_PAGE_SIZE));
      if (outfitPage > totalPages) outfitPage = totalPages;
      const start = (outfitPage - 1) * OUTFIT_PAGE_SIZE;
      const slice = matchedIdx.slice(start, start + OUTFIT_PAGE_SIZE);

      const pageInfo = modal.querySelector('#fg_outfit_page_info');
      if (pageInfo) pageInfo.textContent = `共 ${matchedIdx.length} 件`;
      const pMid = modal.querySelector('#fg_outfit_pager_mid');
      if (pMid) pMid.textContent = `第 ${outfitPage} / ${totalPages} 页`;
      const prevBox = modal.querySelector('#fg_outfit_preview_box');
      const prevTxt = modal.querySelector('#fg_outfit_send_preview');
      if (prevBox && prevTxt) {
        if (lastMatchedOutfits.length > 0) {
          prevBox.style.display = 'block';
          const renderPrevWithMap = (omap) => lastMatchedOutfits.map((it) => {
            const oRec = outfits[it.idx];
            const mode = it.pinned ? '常驻中转' : '绿灯触发';
            const kStr = oRec && Array.isArray(oRec[1]) ? oRec[1].join(' / ') : '';
            const sStr = oRec && Array.isArray(oRec[2]) ? oRec[2].join(' / ') : '';
            const body = (omap && omap.get(it.idx)) || (oRec && oRec[3]) || outfitContentCache.get(it.idx) || '';
            return `【${mode} · ${it.name}】\n触发词：${kStr}${sStr ? ` | 辅助词：${sStr}` : ''}\n${body}`;
          }).join('\n\n');
          prevTxt.textContent = renderPrevWithMap(null);
          if (lastMatchedOutfits.some((it) => outfits[it.idx] && !outfits[it.idx][3] && !outfitContentCache.has(it.idx))) {
            fetchOutfitContentsByIndices(lastMatchedOutfits.map((it) => it.idx)).then((omap) => {
              if (!isDestroyed && prevTxt) prevTxt.textContent = renderPrevWithMap(omap);
            }).catch(() => {});
          }
        } else {
          prevBox.style.display = 'none';
          prevTxt.textContent = '';
        }
      }

      const fBtn = modal.querySelector('#fg_outfit_filter_btn');
      if (fBtn) {
        const cLbl = selectedOutfitCat === 'all' ? '全部分类' : selectedOutfitCat;
        fBtn.textContent = `${cLbl} ▾`;
      }
      const wornCard = modal.querySelector('#fg_outfit_worn_card');
      if (wornCard) {
        const hasPins = Array.isArray(cfg.pinnedOutfitIds) && cfg.pinnedOutfitIds.length > 0;
        wornCard.classList.toggle('has-pins', hasPins);
      }
      const listEl = modal.querySelector('#fg_outfit_list');
      if (listEl) {
        listEl.innerHTML = '';
        if (outfits.length === 0) {
          listEl.innerHTML = '<div class="fg-muted">当前词库包未包含服装区数据，请到「⚙️ 词库设置」点击云端更新获取最新带服装区的版本。</div>';
        } else if (slice.length === 0) {
          listEl.innerHTML = '<div class="fg-muted">没有搜到匹配的专属服装，试试换个学校名、作品名或英文 tag。</div>';
        } else {
          const pinSet = new Set(cfg.pinnedOutfitIds || []);
          for (const idx of slice) {
            const o = outfits[idx];
            const oid = outfitIds[idx];
            const isPinned = pinSet.has(oid);
            const row = topDoc.createElement('div');
            row.className = `fg-coord-row fg-outfit-card${isPinned ? ' worn' : ''}`;
            const rawC = String(o[3] || '');
            const cachedO = rawC || (outfitContentCache.get(idx) || '');
            const topBar = topDoc.createElement('div');
            topBar.className = 'fg-oc-head';
            const titleDiv = topDoc.createElement('div');
            titleDiv.className = 'fg-oc-title';
            titleDiv.textContent = String(o[0] || '');
            const btnCol = topDoc.createElement('div');
            btnCol.className = 'fg-oc-acts';
            const actBtn = topDoc.createElement('button');
            actBtn.type = 'button';
            actBtn.className = `fg-btn sm ${isPinned ? 'green' : 'sec'}`;
            actBtn.textContent = isPinned ? '已穿' : '穿上';
            actBtn.addEventListener('click', () => {
              const prevOutfits = Array.isArray(cfg.pinnedOutfitIds) ? cfg.pinnedOutfitIds.slice() : [];
              if (pinSet.has(oid)) {
                cfg.pinnedOutfitIds = prevOutfits.filter((x) => x !== oid);
              } else {
                cfg.pinnedOutfitIds = [...prevOutfits, oid];
              }
              if (!saveCfg()) {
                cfg.pinnedOutfitIds = prevOutfits;
                showToast('本地存储空间已满，服装设置保存失败', true);
                return;
              }
              runSync(true, pinSet.has(oid) ? `脱下 ${o[0]}` : `穿上 ${o[0]}`);
              renderOutfitTab();
            });
            const detailBox = topDoc.createElement('div');
            detailBox.className = 'fg-kw-drawer';
            detailBox.style.cssText = 'display:none;flex:0 0 100%;width:100%;box-sizing:border-box;';
            let loadedOutfitTxt = cachedO;
            const extractOutfitTagsOnly = (txt) => {
              const mo = txt.match(/服装的tag是([^，,\n。]+)/);
              const md = txt.match(/服装细节tag是([^。\n]+)/);
              return Array.from(new Set([mo ? mo[1].trim() : (o[8] || ''), ...(md ? md[1].split(/[,，]+/).map((s) => s.trim()) : [])].filter(Boolean))).join(', ') || txt;
            };
            const ensureOutfitDetailLoaded = async () => {
              if (loadedOutfitTxt) return loadedOutfitTxt;
              dPre.textContent = '正在从本地冷块读取服装提示词...';
              const cmap = await fetchOutfitContentsByIndices([idx]);
              loadedOutfitTxt = cmap.get(idx) || '';
              dPre.textContent = loadedOutfitTxt || '（暂无服装提示词正文）';
              return loadedOutfitTxt;
            };
            const dActions = topDoc.createElement('div');
            dActions.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;';
            const cpTagBtn = topDoc.createElement('button');
            cpTagBtn.type = 'button';
            cpTagBtn.className = 'fg-btn sm sec';
            cpTagBtn.textContent = '复制英文tag';
            cpTagBtn.addEventListener('click', async () => {
              const txt = await ensureOutfitDetailLoaded();
              copyTextCompat(extractOutfitTagsOnly(txt), '已复制服装英文 tag');
            });
            const cpAllBtn = topDoc.createElement('button');
            cpAllBtn.type = 'button';
            cpAllBtn.className = 'fg-btn sm sec';
            cpAllBtn.textContent = '📋 复制完整提示词';
            cpAllBtn.addEventListener('click', async () => {
              const txt = await ensureOutfitDetailLoaded();
              copyTextCompat(txt, '已复制完整服装设定');
            });
            dActions.appendChild(cpTagBtn);
            dActions.appendChild(cpAllBtn);
            const dPre = topDoc.createElement('pre');
            dPre.style.userSelect = 'text';
            dPre.textContent = loadedOutfitTxt;
            detailBox.appendChild(dActions);
            detailBox.appendChild(dPre);

            const detBtn = topDoc.createElement('button');
            detBtn.type = 'button';
            detBtn.className = 'fg-btn sm sec';
            detBtn.textContent = '详情';
            detBtn.addEventListener('click', async () => {
              const show = detailBox.style.display === 'none';
              detailBox.style.display = show ? 'block' : 'none';
              detBtn.textContent = show ? '收起' : '详情';
              if (show && !loadedOutfitTxt) await ensureOutfitDetailLoaded();
            });
            btnCol.appendChild(actBtn);
            btnCol.appendChild(detBtn);
            topBar.appendChild(titleDiv);
            topBar.appendChild(btnCol);

            const metaBar = topDoc.createElement('div');
            metaBar.className = 'fg-oc-meta';
            const srcName = String(o[7] || o[5] || '').trim();
            if (srcName) {
              const srcTag = topDoc.createElement('span');
              srcTag.className = 'fg-oc-src';
              srcTag.textContent = srcName;
              metaBar.appendChild(srcTag);
            }
            const mOtag = cachedO ? cachedO.match(/服装的tag是([^，,\n。]+)/) : null;
            const mDet = cachedO ? cachedO.match(/服装细节tag是([^。\n]+)/) : null;
            const tagTxt = (mOtag ? mOtag[1].trim() : '') || o[8] || (mDet ? mDet[1] : '');
            if (tagTxt) {
              const pill = topDoc.createElement('span');
              pill.className = 'fg-otag-pill';
              pill.title = mDet ? mDet[1] : (o[8] || cachedO);
              pill.textContent = tagTxt;
              metaBar.appendChild(pill);
            }

            const keysArr = Array.isArray(o[1]) ? o[1] : [];
            const secArr = Array.isArray(o[2]) ? o[2] : [];
            const kwDiv = topDoc.createElement('div');
            kwDiv.className = 'fg-oc-kw fg-muted';
            const kwText = `触发词：${keysArr.join(' / ') || '无'}${secArr.length > 0 ? ` · 辅助：${secArr.slice(0, 3).join(' / ')}` : ''}`;
            kwDiv.textContent = kwText;
            kwDiv.title = kwText;

            row.appendChild(topBar);
            row.appendChild(metaBar);
            row.appendChild(kwDiv);
            row.appendChild(detailBox);
            listEl.appendChild(row);
          }
        }
      }
      const prevBtn = modal.querySelector('#fg_outfit_prev');
      const nextBtn = modal.querySelector('#fg_outfit_next');
      if (prevBtn) prevBtn.disabled = outfitPage <= 1;
      if (nextBtn) nextBtn.disabled = outfitPage >= totalPages;
    }

    modal.querySelector('#fg_outfit_enable')?.addEventListener('change', (e) => {
      cfg.enableOutfits = Boolean(e.target.checked);
      saveCfg();
      runSync(true, cfg.enableOutfits ? '启用服装区' : '关闭服装区');
    });
    modal.querySelector('#fg_outfit_auto')?.addEventListener('change', (e) => {
      cfg.outfitAutoTrigger = Boolean(e.target.checked);
      saveCfg();
      runSync(true, cfg.outfitAutoTrigger ? '开启服装正文自动触发' : '切回服装手动中转');
    });
    modal.querySelector('#fg_clear_outfit_pins')?.addEventListener('click', () => {
      cfg.pinnedOutfitIds = [];
      saveCfg();
      runSync(true, '清空服装区手动中转');
      renderOutfitTab();
    });
    modal.querySelector('#fg_outfit_search')?.addEventListener('input', () => {
      clearTimeout(outfitSearchTimer);
      outfitSearchTimer = setTimeout(() => {
        outfitPage = 1;
        renderOutfitTab();
      }, 120);
    });
    modal.querySelector('#fg_outfit_prev')?.addEventListener('click', () => {
      if (outfitPage > 1) { outfitPage--; renderOutfitTab(); }
    });
    modal.querySelector('#fg_outfit_next')?.addEventListener('click', () => {
      outfitPage++; renderOutfitTab();
    });


    modal.querySelector('#fg_chatu8_diag_btn').addEventListener('click', async () => {
      const msgEl = modal.querySelector('#fg_import_msg');
      const ctx = getSTContext();
      const found = findChatu8Config(ctx);
      let realUids = [];
      try {
        if (typeof getWorldbook === 'function') {
          const wb = await getWorldbook(RELAY_BOOK_NAME);
          realUids = (wb || []).slice(0, 6).map((e) => ({ uid: e.uid, en: e.enabled, n: (e.name || '').slice(0, 10) }));
        }
      } catch (e) { realUids = [String(e)]; }

      const wbc = found && found.conf ? found.conf.worldBookConfig : null;
      const sampleWbSel = wbc && wbc.worldBookSelections ? JSON.stringify(wbc.worldBookSelections).slice(0, 220) : 'none';
      const sampleEntKeys = wbc && wbc.worldEntrySelections ? Object.keys(wbc.worldEntrySelections).slice(0, 6) : [];
      const relayEntVal = wbc && wbc.worldEntrySelections && wbc.worldEntrySelections[RELAY_BOOK_NAME]
        ? JSON.stringify(wbc.worldEntrySelections[RELAY_BOOK_NAME]).slice(0, 220)
        : 'none';
      const otherKeys = wbc ? Object.keys(wbc) : [];
      const summary = [
        `extKey=${found ? found.key : 'null'}`,
        `wbcKeys=${JSON.stringify(otherKeys)}`,
        `wbSel=${sampleWbSel}`,
        `entBooks=${JSON.stringify(sampleEntKeys)}`,
        `relayEnt=${relayEntVal}`,
        `realWB=${JSON.stringify(realUids)}`,
      ].join(' | ');
      if (msgEl) msgEl.textContent = summary;
      try {
        if (topWin.navigator && topWin.navigator.clipboard) {
          await topWin.navigator.clipboard.writeText(summary);
          showToast('已复制脱敏诊断结构');
        }
      } catch {}
    });

    modal.querySelector('#fg_health_btn').addEventListener('click', () => {
      const msgEl = modal.querySelector('#fg_import_msg');
      const dedupBtn = modal.querySelector('#fg_dedup_btn');
      if (records.length === 0) { msgEl.textContent = '词库为空，请先导入数据包。'; return; }
      const r = healthAuditRecords(records);
      msgEl.textContent = `词库体检完成：共 ${r.total.toLocaleString()} 条（唯一主键 ${r.unique.toLocaleString()}）· 重复 ${r.dupCount} 条 · 缺作品名 ${r.missingWork} · 空主词 ${r.emptyKeys} · 单字裸词 ${r.oneCharNaked} · Schema v${PACK_SCHEMA_VERSION}`;
      if (dedupBtn) dedupBtn.style.display = r.dupCount > 0 ? 'inline-block' : 'none';
    });

    modal.querySelector('#fg_dedup_btn').addEventListener('click', () => withImportLock(async () => {
      const msgEl = modal.querySelector('#fg_import_msg');
      try {
        const fullSnap = await getFullPackSnapshotAsync();
        const { removed, cleanPack } = deduplicateCurrentRecords(fullSnap.records, fullSnap.outfits);
        await savePackToDB(cleanPack);
        let backupSaved = false;
        try { await saveBackupToDB(fullSnap); backupSaved = true; } catch { hasBackup = false; }
        buildIndex(cleanPack);
        const snapNote = backupSaved ? '，已留存回滚快照' : '，⚠️回滚快照写入失败';
        msgEl.textContent = `🧹 去重完成：已清理 ${removed} 条重复（当前 ${records.length.toLocaleString()} 条唯一角色${snapNote}）`;
        modal.querySelector('#fg_dedup_btn').style.display = 'none';
        updatePanelUI();
        await runSync(true, '一键去重清理');
      } catch (err) {
        msgEl.textContent = `去重中止（已保护原词库）：${err && err.message ? err.message : String(err)}`;
      }
    }));

    modal.querySelector('#fg_rollback_btn').addEventListener('click', async () => {
      const msgEl = modal.querySelector('#fg_import_msg');
      try { await rollbackLastImport((t) => { msgEl.textContent = t; }); }
      catch (err) { msgEl.textContent = `回滚失败：${err && err.message ? err.message : String(err)}`; }
      finally { updatePanelUI(); }
    });

    // 作品搜索、排序、分页与角色搜索（统一 180ms 防抖 + 中文输入法 IME 防误触）
    const bindDebouncedInput = (el, fn, getT, setT) => {
      if (!el) return;
      let composing = false;
      el.addEventListener('compositionstart', () => { composing = true; });
      el.addEventListener('compositionend', () => {
        composing = false;
        if (getT()) clearTimeout(getT());
        setT(setTimeout(fn, 80));
      });
      el.addEventListener('input', () => {
        if (composing) return;
        if (getT()) clearTimeout(getT());
        setT(setTimeout(fn, 180));
      });
    };

    bindDebouncedInput(
      modal.querySelector('#fg_work_search'),
      () => { workPage = 1; renderWorkChips(); },
      () => workSearchTimer,
      (t) => { workSearchTimer = t; }
    );
    bindDebouncedInput(
      modal.querySelector('#fg_char_search'),
      () => { charPage = 1; renderCharList(); },
      () => charSearchTimer,
      (t) => { charSearchTimer = t; }
    );
    bindDebouncedInput(
      modal.querySelector('#fg_blocked_search'),
      () => { updatePanelUI(); },
      () => blkSearchTimer,
      (t) => { blkSearchTimer = t; }
    );

    modal.querySelector('#fg_work_sort').addEventListener('change', (e) => { workSortMode = e.target.value; workPage = 1; renderWorkChips(); });
    modal.querySelector('#fg_work_region')?.addEventListener('change', (e) => {
      selectedRegion = e.target.value || 'all';
      selectedFranchiseId = '';
      workPage = 1;
      renderWorkChips(false);
    });
    modal.querySelector('#fg_work_era')?.addEventListener('change', (e) => {
      selectedEra = e.target.value || 'all';
      selectedFranchiseId = '';
      workPage = 1;
      renderWorkChips(false);
    });
    const onTraitFilterChange = async () => {
      selectedCharGender = modal.querySelector('#fg_char_gender')?.value || 'all';
      selectedCharHair = Number(modal.querySelector('#fg_char_hair')?.value) || 0;
      selectedCharEye = Number(modal.querySelector('#fg_char_eye')?.value) || 0;
      const hasAny = selectedCharGender !== 'all' || selectedCharHair !== 0 || selectedCharEye !== 0 || selectedCharMinPosts > 0 || selectedCharSort !== 'default';
      const rstBtn = modal.querySelector('#fg_char_trait_reset');
      if (rstBtn) rstBtn.style.display = hasAny ? 'inline-block' : 'none';
      charPage = 1;
      if (hasAny && !traitsHydrated) {
        const box = modal.querySelector('#fg_char_list');
        if (box) box.innerHTML = '<div class="fg-muted">正在从本地分片加载外貌特征索引（首次约 0.2 秒）...</div>';
        await hydrateTraitsFromChunksIfNeeded();
      }
      renderCharList();
    };
    modal.querySelector('#fg_char_gender')?.addEventListener('change', onTraitFilterChange);
    modal.querySelector('#fg_char_hair')?.addEventListener('change', onTraitFilterChange);
    modal.querySelector('#fg_char_eye')?.addEventListener('change', onTraitFilterChange);
    modal.querySelector('#fg_char_sort')?.addEventListener('change', (e) => {
      selectedCharSort = e.target.value || 'default';
      charPage = 1;
      onTraitFilterChange();
    });
    modal.querySelector('#fg_char_heat_preset')?.addEventListener('change', (e) => {
      const v = Math.max(0, parseInt(e.target.value, 10) || 0);
      selectedCharMinPosts = v;
      const inp = modal.querySelector('#fg_char_min_posts');
      if (inp) inp.value = v > 0 ? String(v) : '';
      charPage = 1;
      onTraitFilterChange();
    });
    modal.querySelector('#fg_char_min_posts')?.addEventListener('input', (e) => {
      const v = Math.max(0, parseInt(e.target.value, 10) || 0);
      selectedCharMinPosts = v;
      const pre = modal.querySelector('#fg_char_heat_preset');
      if (pre) pre.value = ['0','5','20','100','1000'].includes(String(v)) ? String(v) : '0';
      charPage = 1;
      onTraitFilterChange();
    });
    modal.querySelector('#fg_char_trait_reset')?.addEventListener('click', () => {
      selectedCharSort = 'default';
      selectedCharMinPosts = 0;
      const sEl = modal.querySelector('#fg_char_sort'); if (sEl) sEl.value = 'default';
      const pEl = modal.querySelector('#fg_char_heat_preset'); if (pEl) pEl.value = '0';
      const mEl = modal.querySelector('#fg_char_min_posts'); if (mEl) mEl.value = '';
      const gEl = modal.querySelector('#fg_char_gender'); if (gEl) gEl.value = 'all';
      const hEl = modal.querySelector('#fg_char_hair'); if (hEl) hEl.value = '0';
      const eEl = modal.querySelector('#fg_char_eye'); if (eEl) eEl.value = '0';
      onTraitFilterChange();
    });
    modal.querySelector('#fg_franchise_back')?.addEventListener('click', () => {
      selectedFranchiseId = '';
      workPage = 1;
      renderWorkChips(false);
    });
    modal.querySelector('#fg_work_prev').addEventListener('click', () => { if (workPage > 1) { workPage--; renderWorkChips(true); } });
    modal.querySelector('#fg_work_next').addEventListener('click', () => { workPage++; renderWorkChips(true); });
    modal.querySelector('#fg_fold_skins_btn')?.addEventListener('click', () => {
      foldSkinsMode = !foldSkinsMode;
      expandedPersonaKeys.clear();
      charPage = 1;
      renderCharList();
    });
    modal.querySelector('#fg_taxonomy_bar')?.addEventListener('click', (ev) => {
      const dimBtn = ev.target && ev.target.closest ? ev.target.closest('button[data-tax-dim]') : null;
      if (dimBtn) {
        selectedFacetIdx = Number(dimBtn.getAttribute('data-tax-dim')) || 0;
        selectedFacetGroup = 'all';
        charPage = 1;
        renderCharList();
        return;
      }
      const pill = ev.target && ev.target.closest ? ev.target.closest('button[data-tax-group]') : null;
      if (pill) {
        selectedFacetGroup = pill.getAttribute('data-tax-group') || 'all';
        charPage = 1;
        renderCharList();
      }
    });
    modal.querySelector('#fg_char_search_btn').addEventListener('click', () => { charPage = 1; renderCharList(); });
    modal.querySelector('#fg_char_search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { charPage = 1; renderCharList(); } });
    modal.querySelector('#fg_char_prev').addEventListener('click', () => { if (charPage > 1) { charPage--; renderCharList(); } });
    modal.querySelector('#fg_char_next').addEventListener('click', () => { charPage++; renderCharList(); });
    modal.querySelector('#fg_clear_blocks_card').addEventListener('click', () => {
      if (cfg.blockedIds.length > 0) snapshotBatchUndo(`恢复全部屏蔽(${cfg.blockedIds.length}人)`);
      cfg.blockedIds = [];
      blockedBatchMode = false;
      blockedSelIds.clear();
      saveCfg();
      runSync(true, '恢复全部屏蔽');
    });

    // 批量撤销
    modal.querySelector('#fg_batch_undo_btn').addEventListener('click', () => {
      if (!lastBatchUndo) return;
      const snap = lastBatchUndo;
      lastBatchUndo = null;
      cfg.pinnedIds = [...snap.pinnedIds];
      cfg.blockedIds = [...snap.blockedIds];
      activeSelIds.clear();
      blockedSelIds.clear();
      saveCfg();
      runSync(true, `撤销：${snap.desc}`);
      showToast(`↩ 已撤销：${snap.desc}`);
    });

    // 绿灯命中区批量管理
    modal.querySelector('#fg_active_batch_btn').addEventListener('click', () => {
      activeBatchMode = !activeBatchMode;
      activeSelIds.clear();
      const ad = modal.querySelector('#fg_active_detail');
      if (ad) { ad.style.display = 'none'; ad.removeAttribute('data-idx'); }
      updatePanelUI();
    });
    modal.querySelector('#fg_active_batch_done').addEventListener('click', () => {
      activeBatchMode = false;
      activeSelIds.clear();
      updatePanelUI();
    });
    modal.querySelector('#fg_active_sel_all').addEventListener('click', () => {
      const allCids = lastMatched.map((m) => m.cid || recordIds[m.idx]).filter(Boolean);
      const allSelected = allCids.length > 0 && allCids.every((c) => activeSelIds.has(c));
      if (allSelected) activeSelIds.clear();
      else allCids.forEach((c) => activeSelIds.add(c));
      updatePanelUI();
    });
    modal.querySelector('#fg_active_blk_sel').addEventListener('click', () => {
      if (activeSelIds.size === 0) return;
      const targets = lastMatched.filter((m) => activeSelIds.has(m.cid || recordIds[m.idx]));
      if (targets.length === 0) return;
      snapshotBatchUndo(`批量屏蔽/移出 ${targets.length} 人`);
      let blkAdded = 0;
      let pinRemoved = 0;
      for (const item of targets) {
        const cid = item.cid || recordIds[item.idx];
        if (!cid) continue;
        if (item.pinned) {
          cfg.pinnedIds = cfg.pinnedIds.filter((x) => x !== cid);
          pinRemoved++;
        } else {
          if (!cfg.blockedIds.includes(cid)) cfg.blockedIds.push(cid);
          blkAdded++;
        }
      }
      activeSelIds.clear();
      activeBatchMode = false;
      saveCfg();
      runSync(true, `批量屏蔽 ${blkAdded} 人${pinRemoved ? ` / 移出手动 ${pinRemoved} 人` : ''}`);
    });
    modal.querySelector('#fg_active_keep_sel').addEventListener('click', () => {
      const keepSet = new Set(activeSelIds);
      const toDrop = lastMatched.filter((m) => !keepSet.has(m.cid || recordIds[m.idx]));
      if (keepSet.size === 0 || toDrop.length === 0) return;
      snapshotBatchUndo(`只留 ${keepSet.size} 人（屏蔽其余 ${toDrop.length} 人）`);
      for (const item of toDrop) {
        const cid = item.cid || recordIds[item.idx];
        if (!cid) continue;
        if (item.pinned) {
          cfg.pinnedIds = cfg.pinnedIds.filter((x) => x !== cid);
        } else if (!cfg.blockedIds.includes(cid)) {
          cfg.blockedIds.push(cid);
        }
      }
      activeSelIds.clear();
      activeBatchMode = false;
      saveCfg();
      runSync(true, `只留 ${keepSet.size} 人，批量屏蔽 ${toDrop.length} 人`);
    });

    // 屏蔽名单区批量恢复 + 本楼命中一键恢复/选中
    modal.querySelector('#fg_blk_batch_btn').addEventListener('click', () => {
      blockedBatchMode = !blockedBatchMode;
      blockedSelIds.clear();
      updatePanelUI();
    });
    modal.querySelector('#fg_blk_batch_done').addEventListener('click', () => {
      blockedBatchMode = false;
      blockedSelIds.clear();
      updatePanelUI();
    });
    modal.querySelector('#fg_blk_floor_btn').addEventListener('click', () => {
      const floorCids = lastBlockedFloorHits.map((h) => h.cid).filter((c) => cfg.blockedIds.includes(c));
      if (floorCids.length === 0) return;
      if (blockedBatchMode) {
        floorCids.forEach((c) => blockedSelIds.add(c));
        updatePanelUI();
        return;
      }
      snapshotBatchUndo(`恢复本楼命中 ${floorCids.length} 人`);
      const fSet = new Set(floorCids);
      cfg.blockedIds = cfg.blockedIds.filter((x) => !fSet.has(x));
      floorCids.forEach((c) => blockedSelIds.delete(c));
      saveCfg();
      runSync(true, `恢复本楼命中 ${floorCids.length} 人`);
    });
    modal.querySelector('#fg_blk_sel_floor').addEventListener('click', () => {
      const floorCids = lastBlockedFloorHits.map((h) => h.cid).filter((c) => cfg.blockedIds.includes(c));
      if (floorCids.length === 0) return;
      const allSel = floorCids.every((c) => blockedSelIds.has(c));
      if (allSel) floorCids.forEach((c) => blockedSelIds.delete(c));
      else floorCids.forEach((c) => blockedSelIds.add(c));
      updatePanelUI();
    });
    modal.querySelector('#fg_blk_sel_vis').addEventListener('click', () => {
      const visAttr = modal.querySelector('#fg_blk_sel_vis').getAttribute('data-vis-ids') || '';
      const visIds = visAttr ? visAttr.split('\n').filter(Boolean) : [];
      if (visIds.length === 0) return;
      const allSel = visIds.every((c) => blockedSelIds.has(c));
      if (allSel) visIds.forEach((c) => blockedSelIds.delete(c));
      else visIds.forEach((c) => blockedSelIds.add(c));
      updatePanelUI();
    });
    modal.querySelector('#fg_blk_restore_sel').addEventListener('click', () => {
      const toRestore = cfg.blockedIds.filter((c) => blockedSelIds.has(c));
      if (toRestore.length === 0) return;
      snapshotBatchUndo(`批量恢复 ${toRestore.length} 人`);
      const rSet = new Set(toRestore);
      cfg.blockedIds = cfg.blockedIds.filter((c) => !rSet.has(c));
      blockedSelIds.clear();
      if (cfg.blockedIds.length === 0) blockedBatchMode = false;
      saveCfg();
      runSync(true, `批量恢复 ${toRestore.length} 人`);
    });

    modal.querySelector('#fg_scope_clear').addEventListener('click', () => {
      cfg.scopeWorks = [];
      saveCfg();
      runSync(true, '恢复全库扫描');
      renderWorkChips();
      renderCharList();
    });

    modal.querySelector('#fg_toggle_scope_btn').addEventListener('click', () => {
      if (!selectedWorkTag) return;
      if (cfg.scopeWorks.includes(selectedWorkTag)) {
        cfg.scopeWorks = cfg.scopeWorks.filter((w) => w !== selectedWorkTag);
      } else {
        cfg.scopeWorks = [...cfg.scopeWorks, selectedWorkTag];
      }
      saveCfg();
      runSync(true, '变更仅扫作品列表');
      renderWorkChips();
      renderCharList();
    });

    const setWorksSheet = (open) => {
      const sb = modal.querySelector('#fg_works_sidebar');
      const bd = modal.querySelector('#fg_works_sheet_backdrop');
      if (sb) sb.classList.toggle('sheet-open', Boolean(open));
      if (bd) bd.classList.toggle('sheet-open', Boolean(open));
    };
    modal.querySelector('#fg_work_filter_toggle')?.addEventListener('click', () => {
      const sb = modal.querySelector('#fg_works_sidebar');
      setWorksSheet(!(sb && sb.classList.contains('sheet-open')));
    });
    modal.querySelector('#fg_works_sheet_close')?.addEventListener('click', () => setWorksSheet(false));
    modal.querySelectorAll('.fg-wv-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.wv === 'series' ? 'series' : 'standalone';
        if (workSeriesTab === nextMode && !selectedFranchiseId) return;
        workSeriesTab = nextMode;
        selectedFranchiseId = '';
        workPage = 1;
        // 若搜索框有字，点分栏时清空搜索以便直达目标分栏
        const sInp = modal.querySelector('#fg_work_search');
        if (sInp && sInp.value.trim()) sInp.value = '';
        renderWorkChips(false);
      });
    });
    modal.querySelector('#fg_works_sheet_backdrop')?.addEventListener('click', () => setWorksSheet(false));

    const setOutfitsSheet = (open) => {
      const sb = modal.querySelector('#fg_outfits_sidebar');
      const bd = modal.querySelector('#fg_outfits_sheet_backdrop');
      if (sb) sb.classList.toggle('sheet-open', Boolean(open));
      if (bd) bd.classList.toggle('sheet-open', Boolean(open));
    };
    modal.querySelector('#fg_outfit_filter_btn')?.addEventListener('click', () => {
      const sb = modal.querySelector('#fg_outfits_sidebar');
      setOutfitsSheet(!(sb && sb.classList.contains('sheet-open')));
    });
    modal.querySelector('#fg_outfits_sheet_close')?.addEventListener('click', () => setOutfitsSheet(false));
    modal.querySelector('#fg_outfits_sheet_backdrop')?.addEventListener('click', () => setOutfitsSheet(false));

    modal.querySelector('#fg_outfit_worn_toggle')?.addEventListener('click', () => {
      const card = modal.querySelector('#fg_outfit_worn_card');
      const btn = modal.querySelector('#fg_outfit_worn_toggle');
      if (!card) return;
      const exp = card.classList.toggle('is-expanded');
      if (btn) btn.textContent = exp ? '收起 ▴' : '管理 ▾';
    });
    modal.querySelector('#fg_work_scope_batch_btn')?.addEventListener('click', () => {
      workScopeBatchMode = !workScopeBatchMode;
      if (!workScopeBatchMode) workScopeSelTags.clear();
      renderWorkChips(false);
    });
    modal.querySelector('#fg_ws_sel_page')?.addEventListener('click', () => {
      for (const item of lastDisplayedWorkItems) {
        if (item.type === 'franchise' && item.g && Array.isArray(item.g.works)) {
          for (const w of item.g.works) workScopeSelTags.add(w.wtag);
        } else if (item.w && item.w.wtag) {
          workScopeSelTags.add(item.w.wtag);
        }
      }
      renderWorkChips(false);
    });
    modal.querySelector('#fg_ws_clear_sel')?.addEventListener('click', () => {
      workScopeSelTags.clear();
      renderWorkChips(false);
    });
    modal.querySelector('#fg_ws_add_scope')?.addEventListener('click', () => {
      const picked = Array.from(workScopeSelTags);
      if (!picked.length) return;
      const merged = Array.from(new Set([...cfg.scopeWorks, ...picked]));
      cfg.scopeWorks = merged;
      workScopeSelTags.clear();
      saveCfg();
      runSync(true, `批量加入仅扫 ${picked.length} 部作品`);
      showToast(`🎯 已将 ${picked.length} 部作品加入仅扫列表（当前共 ${merged.length} 部）`);
      updatePanelUI();
      renderWorkChips(false);
      renderCharList();
    });
    modal.querySelector('#fg_ws_set_scope')?.addEventListener('click', () => {
      const picked = Array.from(workScopeSelTags);
      if (!picked.length) return;
      cfg.scopeWorks = picked.slice();
      workScopeSelTags.clear();
      saveCfg();
      runSync(true, `仅扫所选 ${picked.length} 部作品`);
      showToast(`🎯 已设定仅扫这 ${picked.length} 部作品`);
      updatePanelUI();
      renderWorkChips(false);
      renderCharList();
    });
    modal.querySelector('#fg_ws_rm_scope')?.addEventListener('click', () => {
      const picked = new Set(workScopeSelTags);
      if (!picked.size) return;
      const before = cfg.scopeWorks.length;
      cfg.scopeWorks = cfg.scopeWorks.filter((w) => !picked.has(w));
      const removed = before - cfg.scopeWorks.length;
      workScopeSelTags.clear();
      saveCfg();
      runSync(true, `批量移出仅扫 ${removed} 部作品`);
      showToast(removed > 0 ? `已从仅扫列表移出 ${removed} 部作品（剩余 ${cfg.scopeWorks.length} 部）` : '所选作品不在当前仅扫列表中');
      updatePanelUI();
      renderWorkChips(false);
      renderCharList();
    });

    // 设置项
    modal.querySelector('#fg_float_mode').addEventListener('change', (e) => {
      cfg.floatMode = e.target.value; saveCfg(); updatePanelUI();
    });
    modal.querySelector('#fg_theme_sel').addEventListener('change', (e) => {
      cfg.theme = e.target.value === 'dark' ? 'dark' : 'light'; saveCfg(); updatePanelUI();
    });
    modal.querySelector('#fg_font_scale').addEventListener('change', (e) => {
      const raw = e.target.value;
      if (raw === 'auto') {
        cfg.fontScale = 'auto';
      } else {
        const v = Number(raw);
        cfg.fontScale = [0.9, 1, 1.12, 1.25].includes(v) ? v : 'auto';
      }
      saveCfg();
      updatePanelUI();
    });
    modal.querySelector('#fg_role').addEventListener('change', (e) => {
      cfg.scanRole = e.target.value === 'all' ? 'all' : 'assistant'; saveCfg(); runSync(true, '切换扫描对象');
    });
    modal.querySelector('#fg_depth').addEventListener('change', (e) => {
      cfg.scanDepth = clampInt(e.target.value, 1, 5, 1); saveCfg(); runSync(true, '修改扫描楼层');
    });
    modal.querySelector('#fg_max').addEventListener('change', (e) => {
      const maxStr = String(e.target.value ?? '').trim(); const rawMax = maxStr === '' ? NaN : Math.floor(Number(maxStr)); cfg.maxEntries = (Number.isFinite(rawMax) && rawMax >= 0) ? rawMax : 12; e.target.value = String(cfg.maxEntries); saveCfg(); runSync(true, '修改上限');
    });
    modal.querySelector('#fg_enabled').addEventListener('change', (e) => {
      cfg.enabled = e.target.checked; saveCfg(); runSync(true, '切换自动开关');
    });
    modal.querySelector('#fg_send_chars')?.addEventListener('change', (e) => {
      cfg.sendChars = e.target.checked; saveCfg(); runSync(true, cfg.sendChars ? '开启角色发送' : '关闭角色发送');
    });
    modal.querySelector('#fg_auto_select').addEventListener('change', (e) => {
      cfg.autoSelectBook = e.target.checked; saveCfg(); runSync(true, '切换智绘姬联动');
    });
    modal.querySelector('#fg_chatu8_regex').addEventListener('change', (e) => {
      cfg.useChatu8Regex = e.target.checked; saveCfg(); if (cfg.useChatu8Regex) resetChatu8RegexCircuit(); runSync(true, '切换智绘姬正则');
    });
    modal.querySelector('#fg_clean_text').addEventListener('change', (e) => {
      cfg.cleanText = e.target.checked; saveCfg(); runSync(true, '切换文本清洗');
    });
    modal.querySelector('#fg_skin_filter').addEventListener('change', (e) => {
      cfg.smartSkinFilter = e.target.checked; saveCfg(); runSync(true, '切换皮肤防刷屏');
    });
    modal.querySelector('#fg_scope_single')?.addEventListener('change', (e) => {
      cfg.scopeSingleTrigger = e.target.checked; saveCfg(); runSync(true, cfg.scopeSingleTrigger ? '开启仅扫免AND单名直触' : '关闭仅扫免AND恢复严格校验');
    });
    modal.querySelector('#fg_scope_mode')?.addEventListener('change', (e) => {
      cfg.scopeMode = e.target.value === 'home_plus_all' ? 'home_plus_all' : 'only';
      saveCfg();
      runSync(true, cfg.scopeMode === 'home_plus_all' ? '切换为主场单触+全库客串' : '切换为纯仅扫所选作品');
    });
    modal.querySelector('#fg_skip_greeting').addEventListener('change', (e) => {
      cfg.skipGreeting = e.target.checked; saveCfg(); runSync(true, '切换跳过开场白');
    });
    modal.querySelector('#fg_toast_toggle').addEventListener('change', (e) => {
      cfg.showToast = e.target.checked; saveCfg();
    });
    modal.querySelector('#fg_clear_pins').addEventListener('click', () => {
      cfg.pinnedIds = []; cfg.pinnedOutfitIds = []; saveCfg(); runSync(true, '清空手动');
    });
    modal.querySelector('#fg_clear_blocks').addEventListener('click', () => {
      if (cfg.blockedIds.length > 0) snapshotBatchUndo(`恢复全部屏蔽(${cfg.blockedIds.length}人)`);
      cfg.blockedIds = []; blockedBatchMode = false; blockedSelIds.clear(); saveCfg(); runSync(true, '恢复全部屏蔽');
    });

    modal.querySelector('#fg_baibai_refresh')?.addEventListener('click', () => {
      updatePanelUI(true);
    });
    if (!topWin.__fgBaiBaiReadyBound) {
      topWin.__fgBaiBaiReadyBound = true;
      const onBbReady = () => { try { updatePanelUI(true); } catch (_) {} };
      try { topWin.addEventListener('st-baibai-image:ready', onBbReady, { once: true }); } catch (_) {}
      try { if (window !== topWin) window.addEventListener('st-baibai-image:ready', onBbReady, { once: true }); } catch (_) {}
    }

    modal.querySelector('#fg_test_run').addEventListener('click', async () => {
      const raw = modal.querySelector('#fg_test_input').value || '';
      const statEl = modal.querySelector('#fg_test_stat');
      const outEl = modal.querySelector('#fg_test_out');
      if (records.length === 0) { statEl.textContent = '请先导入数据包'; return; }
      const t0 = Date.now();
      resetChatu8RegexCircuit();
      const rxRes = await cleanViaChatu8Regex(raw);
      const cleaned = cfg.cleanText ? cleanTavernText(rxRes.text) : rxRes.text;
      const rxTag = rxRes.used ? (cfg.cleanText ? '智绘姬正则+本地' : '智绘姬正则') : (cfg.cleanText ? '本地清洗' : '原文');
      const hits = scanTextForMatches(cleaned);
      const scopeModeDesc = cfg.scopeWorks.length > 0
        ? `${cfg.scopeMode === 'home_plus_all' ? '主场+全库客串' : '纯仅扫'}(${cfg.scopeWorks.length}部·${cfg.scopeSingleTrigger !== false ? '单名直触' : '严格AND'})`
        : '全库扫描';
      statEl.textContent = `耗时 ${Date.now() - t0}ms (${rxTag} · ${scopeModeDesc}) · 清洗后 ${cleaned.length} 字 · 命中 ${hits.length} 人`;
      outEl.style.display = 'block';
      const hitLine = hits.length > 0
        ? hits.slice(0, 15).map((h) => {
            const ti = describeCharTriggerInfo(h.idx);
            const secStr = ti && ti.sec.length > 0 ? ` | 辅助:${ti.sec.slice(0, 4).join('/')}` : ' | 无辅助词限制';
            const modeTag = h.viaScopeAlias
              ? (cfg.scopeMode === 'home_plus_all' ? ' [🏠主场限定简称]' : ' [🎯仅扫限定简称]')
              : h.viaScopeSingle
                ? (cfg.scopeMode === 'home_plus_all' ? ' [🏠主场单名直触]' : ' [🎯仅扫单名直触]')
              : (cfg.scopeWorks.length > 0 && cfg.scopeMode === 'home_plus_all' && !h.inScope ? ' [🌐全库客串原规则]' : (ti && ti.directPassKeys.length > 0 ? ' [全名直通]' : ''));
            return `${h.name}${modeTag}\n  本次命中: ${h.matchedKeys.join(' / ')}\n  全部触发词: ${ti ? ti.keys.join(' / ') : ''}${secStr}`;
          }).join('\n')
        : '（未命中）';
      outEl.textContent = `【命中结果】\n${hitLine}\n\n【清洗后正文】\n${cleaned}`;
    });

    
    const buildPerfReport = () => {
      const mem = (topWin.performance && topWin.performance.memory)
        ? `${(topWin.performance.memory.usedJSHeapSize / 1048576).toFixed(1)}MB / ${(topWin.performance.memory.totalJSHeapSize / 1048576).toFixed(1)}MB`
        : '浏览器未开放 memory API';
      const domNodes = topDoc.getElementsByTagName('*').length;
      const modalNodes = modal.getElementsByTagName('*').length;
      const ua = (navigator.userAgent || '').slice(0, 90);
      return [
        `【同人图鉴 ${SCRIPT_VERSION} 性能诊断报告】`,
        `词库规模：${records.length} 人 / ${workCatalog.length} 作品 / ${outfits.length} 服装`,
        `隔离模式：${isHotSplitMode ? '冷热分离(角色' + (isOutfitHotSplitMode ? '+服装' : '') + 'IDB分片)' : '兼容模式'} + ${scanWorkerReady ? 'Web Worker(' + (perfStats.workerMode || '就绪') + (perfStats.workerInitMs ? ' ' + perfStats.workerInitMs + 'ms' : '') + ')' : '主线程兜底'}（正文缓存 ${contentCache.size} 条）`,
        `设备环境：${topWin.innerWidth}x${topWin.innerHeight} dpr=${topWin.devicePixelRatio || 1} | TT酒馆=${isTauriTavern}`,
        `页面总DOM节点：${domNodes}（图鉴面板仅占 ${modalNodes}）`,
        `JS 堆内存：${mem}`,
        `1) 启动 IndexedDB 读取：${perfStats.idbLoadMs} ms${perfStats.idbReadMs || perfStats.idbParseMs ? `（IO ${perfStats.idbReadMs}ms + 解析 ${perfStats.idbParseMs}ms）` : ''}`,
        `2) 索引构建 buildIndex：${perfStats.buildIndexMs} ms（${perfStats.buildPhases || '-'}）`,
        `3) 角色搜索表懒构建：${perfStats.haystackMs} ms（${searchHaystackBuilt ? '已构建' : '尚未触发'}）`,
        `4) 作品页全绘 / 翻页 / 角色页：${perfStats.lastWorkRenderMs} ms / ${perfStats.lastWorkPageMs} ms / ${perfStats.lastCharRenderMs} ms`,
        `5) 正文扫描 scanText：${perfStats.lastScanMs} ms（候选 ${perfStats.lastScanCandidates} 人）`,
        `6) 实时帧率 FPS：${perfStats.fpsNow || '-'} fps（最低 ${perfStats.fpsMin < 999 ? perfStats.fpsMin : '-'} | 最大单帧 ${perfStats.maxFrameMs.toFixed(1)} ms | >16.7ms掉帧 ${perfStats.drop16} | >33ms卡顿 ${perfStats.drop33} | LongTask ${perfStats.longTasks}）`,
        `UA：${ua}`,
      ].join('\n');
    };
    const updatePerfHud = () => {
      const hud = modal.querySelector('#fg_perf_hud');
      if (!hud) return;
      if (!perfStats.fpsActive) { hud.style.display = 'none'; return; }
      hud.style.display = 'block';
      hud.textContent = `⚡ ${perfStats.fpsNow || '-'}fps · 作品${perfStats.lastWorkPageMs || perfStats.lastWorkRenderMs}ms · 角色${perfStats.lastCharRenderMs}ms · 扫描${perfStats.lastScanMs}ms`;
    };
    const updatePerfOut = () => {
      const out = modal.querySelector('#fg_perf_out');
      if (out) out.textContent = buildPerfReport();
      updatePerfHud();
    };
    const fpsBtn = modal.querySelector('#fg_perf_fps_btn');
    if (fpsBtn) {
      fpsBtn.addEventListener('click', () => {
        if (perfStats.fpsActive) {
          perfStats.fpsActive = false;
          if (perfStats.fpsRafId) (topWin.cancelAnimationFrame || cancelAnimationFrame)(perfStats.fpsRafId);
          perfStats.fpsRafId = 0;
          fpsBtn.textContent = '开启实时 FPS 监测';
          fpsBtn.className = 'fg-btn sm sec';
          updatePerfOut();
          return;
        }
        perfStats.fpsActive = true;
        perfStats.fpsMin = 999;
        perfStats.maxFrameMs = 0;
        perfStats.drop16 = 0;
        perfStats.drop33 = 0;
        fpsBtn.textContent = '⏹ 停止 FPS 监测';
        fpsBtn.className = 'fg-btn sm danger';
        let lastT = performance.now();
        let frames = 0;
        let winStart = lastT;
        const tick = (now) => {
          if (!perfStats.fpsActive) return;
          const dt = now - lastT;
          lastT = now;
          if (dt > perfStats.maxFrameMs && dt < 2000) perfStats.maxFrameMs = dt;
          if (dt > 16.7) perfStats.drop16++;
          if (dt > 33.3) perfStats.drop33++;
          frames++;
          if (now - winStart >= 500) {
            const fps = Math.round((frames * 1000) / (now - winStart));
            perfStats.fpsNow = fps;
            if (fps > 0 && fps < perfStats.fpsMin) perfStats.fpsMin = fps;
            frames = 0;
            winStart = now;
            updatePerfOut();
          }
          perfStats.fpsRafId = (topWin.requestAnimationFrame || requestAnimationFrame)(tick);
        };
        perfStats.fpsRafId = (topWin.requestAnimationFrame || requestAnimationFrame)(tick);
      });
    }
    const benchBtn = modal.querySelector('#fg_perf_bench_btn');
    if (benchBtn) {
      benchBtn.addEventListener('click', async () => {
        const sample = '午后的阳光洒进甜品店，帆羽来爱和Cure Arcana、天手让叶、涅安、真中啦啦、桃山未来正在聊天，泳装少女与私服路人走过。'.repeat(12);
        const s0 = performance.now();
        await scanTextForMatchesAsync(sample);
        if (!perfStats.lastScanMs) perfStats.lastScanMs = Number((performance.now() - s0).toFixed(2));
        renderWorkChips(false);
        renderWorkChips(true);
        updatePerfOut();
        showToast('⚡ 性能压测完成，可点击「复制诊断报告」发给我分析');
      });
    }
    const copyPerfBtn = modal.querySelector('#fg_perf_copy_btn');
    if (copyPerfBtn) {
      copyPerfBtn.addEventListener('click', async () => {
        const txt = buildPerfReport();
        updatePerfOut();
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(txt);
            showToast('📋 已复制性能诊断报告');
            return;
          }
        } catch {}
        showToast('已刷新下方报告，请长按全选复制');
      });
    }
    
    // -------------------- DIY 词库编辑与自建角色弹窗逻辑 --------------------
    let diyEditMode = 'new';
    let diyTargetCid = '';
    let diyTargetIdx = -1;
    let diyContentLoading = false;
    let diyLoadSeq = 0;
    const diyOv = modal.querySelector('#fg_diy_overlay');
    const diyTitle = modal.querySelector('#fg_diy_title');
    const diyNameEl = modal.querySelector('#fg_diy_name');
    const diyWorkWrap = modal.querySelector('#fg_diy_work_wrap');
    const diyWorkEl = modal.querySelector('#fg_diy_work');
    const diyKeysEl = modal.querySelector('#fg_diy_keys');
    const diySecEl = modal.querySelector('#fg_diy_sec');
    const diyContentEl = modal.querySelector('#fg_diy_content');
    const diyResetBtn = modal.querySelector('#fg_diy_reset');
    const closeDiy = () => { if (diyOv) diyOv.style.display = 'none'; };
    const splitCsv = (s) => String(s || '').split(/[,，\n]+/).map((x) => x.trim()).filter(Boolean);

    openDiyEditor = async (idx = -1) => {
      if (!diyOv) return;
      if (idx >= 0 && records[idx]) {
        const rec = records[idx];
        const cid = recordIds[idx];
        diyTargetIdx = idx;
        diyTargetCid = cid;
        const customIdx = (cfg.diyCustomChars || []).findIndex((c) => c.cid === cid);
        diyEditMode = customIdx >= 0 ? 'custom' : 'override';
        if (diyTitle) diyTitle.textContent = customIdx >= 0 ? `✏️ 编辑自建角色：${rec[0]}` : `✏️ DIY 修改角色：${rec[0]}`;
        if (diyWorkWrap) diyWorkWrap.style.display = customIdx >= 0 ? 'flex' : 'none';
        if (diyWorkEl) diyWorkEl.value = customIdx >= 0 ? (cfg.diyCustomChars[customIdx].workCn || '我的 DIY 自建') : '';
        if (diyNameEl) diyNameEl.value = String(rec[0] || '');
        if (diyKeysEl) diyKeysEl.value = (Array.isArray(rec[1]) ? rec[1] : []).join(', ');
        if (diySecEl) diySecEl.value = (Array.isArray(rec[2]) ? rec[2] : []).join(', ');
        if (diyResetBtn) {
          const hasOv = Boolean(cfg.diyOverrides && cfg.diyOverrides[cid]);
          diyResetBtn.style.display = (customIdx >= 0 || hasOv) ? 'inline-block' : 'none';
          diyResetBtn.textContent = customIdx >= 0 ? '🗑 删除此自建角色' : '↩ 恢复原版';
        }
        const saveBtnEl = modal.querySelector('#fg_diy_save');
        const seq = ++diyLoadSeq;
        diyContentLoading = true;
        if (saveBtnEl) { saveBtnEl.disabled = true; saveBtnEl.textContent = '读取正文中...'; }
        if (diyContentEl) { diyContentEl.disabled = true; diyContentEl.value = ''; diyContentEl.placeholder = '正在从本地分片读取角色正文...'; }
        diyOv.style.display = 'flex';
        const cm = await fetchCharContentsByIndices([idx]);
        if (seq !== diyLoadSeq) return;
        diyContentLoading = false;
        if (diyContentEl) { diyContentEl.disabled = false; diyContentEl.value = cm.get(idx) || String(rec[3] || ''); }
        if (saveBtnEl) { saveBtnEl.disabled = false; saveBtnEl.textContent = '💾 保存并立即生效'; }
      } else {
        diyLoadSeq++;
        diyContentLoading = false;
        const saveBtnEl = modal.querySelector('#fg_diy_save');
        if (saveBtnEl) { saveBtnEl.disabled = false; saveBtnEl.textContent = '💾 保存并立即生效'; }
        if (diyContentEl) diyContentEl.disabled = false;
        diyEditMode = 'new';
        diyTargetIdx = -1;
        diyTargetCid = '';
        if (diyTitle) diyTitle.textContent = '＋ 新建 DIY 自定义角色 / OC';
        if (diyWorkWrap) diyWorkWrap.style.display = 'flex';
        if (diyWorkEl) diyWorkEl.value = '我的 DIY 自建';
        if (diyNameEl) diyNameEl.value = '';
        if (diyKeysEl) diyKeysEl.value = '';
        if (diySecEl) diySecEl.value = '';
        if (diyContentEl) diyContentEl.value = '';
        if (diyResetBtn) diyResetBtn.style.display = 'none';
        diyOv.style.display = 'flex';
      }
    };

    modal.querySelector('#fg_diy_new_btn')?.addEventListener('click', () => openDiyEditor(-1));
    modal.querySelector('#fg_diy_close')?.addEventListener('click', closeDiy);
    modal.querySelector('#fg_diy_cancel')?.addEventListener('click', closeDiy);
    modal.querySelector('#fg_diy_save')?.addEventListener('click', () => {
      if (diyContentLoading) { showToast('角色正文仍在读取中，请稍候片刻再保存', true); return; }
      const name = (diyNameEl ? diyNameEl.value : '').trim();
      if (!name) { showToast('请填写角色显示名', true); return; }
      const keys = splitCsv(diyKeysEl ? diyKeysEl.value : '');
      const sec = splitCsv(diySecEl ? diySecEl.value : '');
      const content = (diyContentEl ? diyContentEl.value : '').trim();
      const finalKeys = keys.length > 0 ? keys : [name];
      let prevOv = undefined;
      let hasPrevOv = false;
      let prevCustomIdx = -1;
      let prevCustomObj = null;
      if (diyEditMode === 'override' && diyTargetCid) {
        if (!cfg.diyOverrides || typeof cfg.diyOverrides !== 'object') cfg.diyOverrides = {};
        hasPrevOv = Object.prototype.hasOwnProperty.call(cfg.diyOverrides, diyTargetCid);
        prevOv = hasPrevOv ? cfg.diyOverrides[diyTargetCid] : undefined;
        cfg.diyOverrides[diyTargetCid] = { name, keys: finalKeys, sec, content };
      } else if (diyEditMode === 'custom' && diyTargetCid) {
        const workCn = (diyWorkEl ? diyWorkEl.value : '').trim() || '我的 DIY 自建';
        prevCustomIdx = (cfg.diyCustomChars || []).findIndex((c) => c.cid === diyTargetCid);
        if (prevCustomIdx >= 0) {
          prevCustomObj = cfg.diyCustomChars[prevCustomIdx];
          cfg.diyCustomChars[prevCustomIdx] = { ...prevCustomObj, name, workCn, keys: finalKeys, sec, content };
        }
      } else {
        const workCn = (diyWorkEl ? diyWorkEl.value : '').trim() || '我的 DIY 自建';
        const wtag = workCn === '我的 DIY 自建' ? 'diy_custom' : `diy_${normName(workCn) || 'custom'}`;
        const cid = `diy_${Date.now().toString(36)}::${normName(name)}`;
        const finalContent = content || `${name}，角色的tag是${normName(name)}，作品名是${wtag}。`;
        if (!Array.isArray(cfg.diyCustomChars)) cfg.diyCustomChars = [];
        cfg.diyCustomChars.push({ cid, name, workCn, wtag, keys: finalKeys, sec, content: finalContent });
      }
      if (!saveCfg()) {
        if (diyEditMode === 'override' && diyTargetCid && cfg.diyOverrides) {
          if (hasPrevOv) cfg.diyOverrides[diyTargetCid] = prevOv;
          else delete cfg.diyOverrides[diyTargetCid];
        } else if (diyEditMode === 'custom' && prevCustomIdx >= 0 && prevCustomObj) {
          cfg.diyCustomChars[prevCustomIdx] = prevCustomObj;
        } else if (diyEditMode === 'new' && Array.isArray(cfg.diyCustomChars)) {
          cfg.diyCustomChars.pop();
        }
        showToast('本地存储空间已满，DIY 保存失败（已保留原有配置）', true);
        return;
      }
      buildIndex(lastLoadedPackRef || { version: 'diy-only', count: 0, volumes: [], records: [], workMeta: {}, outfits: [] });
      closeDiy();
      renderWorkChips(false);
      const hasActiveTrait = selectedCharGender !== 'all' || selectedCharHair !== 0 || selectedCharEye !== 0;
      if (hasActiveTrait && !traitsHydrated) {
        hydrateTraitsFromChunksIfNeeded().then(() => renderCharList());
      } else {
        renderCharList();
      }
      updatePanelUI(true);
      lastSyncSig = '';
      runSync(true, `DIY 保存 ${name}`);
      showToast(`✅ 已保存 DIY 词条「${name}」（云端更新不丢失）`);
    });
    diyResetBtn?.addEventListener('click', () => {
      const prevCustom = Array.isArray(cfg.diyCustomChars) ? cfg.diyCustomChars.slice() : [];
      const prevOvVal = (cfg.diyOverrides && Object.prototype.hasOwnProperty.call(cfg.diyOverrides, diyTargetCid)) ? cfg.diyOverrides[diyTargetCid] : undefined;
      const hadPrevOv = prevOvVal !== undefined;
      if (diyEditMode === 'custom' && diyTargetCid) {
        cfg.diyCustomChars = prevCustom.filter((c) => c.cid !== diyTargetCid);
      } else if (diyEditMode === 'override' && diyTargetCid && cfg.diyOverrides) {
        delete cfg.diyOverrides[diyTargetCid];
      }
      if (!saveCfg()) {
        cfg.diyCustomChars = prevCustom;
        if (hadPrevOv && cfg.diyOverrides) cfg.diyOverrides[diyTargetCid] = prevOvVal;
        showToast('本地存储空间已满，操作失败（已保留原配置）', true);
        return;
      }
      if (diyEditMode === 'custom') showToast('🗑 已删除该自建 DIY 角色');
      else if (diyEditMode === 'override') { contentCache.delete(diyTargetIdx); showToast('↩ 已恢复该角色原版数据'); }
      buildIndex(lastLoadedPackRef || { version: 'diy-only', count: 0, volumes: [], records: [], workMeta: {}, outfits: [] });
      closeDiy();
      renderWorkChips(false);
      const hasActiveTrait = selectedCharGender !== 'all' || selectedCharHair !== 0 || selectedCharEye !== 0;
      if (hasActiveTrait && !traitsHydrated) {
        hydrateTraitsFromChunksIfNeeded().then(() => renderCharList());
      } else {
        renderCharList();
      }
      updatePanelUI(true);
      lastSyncSig = '';
      runSync(true, 'DIY 恢复原版');
    });

    modal.querySelector('#fg_clear_db').addEventListener('click', () => withImportLock(async () => {
      await clearPackFromDB();
      lastLoadedPackRef = { version: 'empty', count: 0, volumes: [], records: [], workMeta: {}, outfits: [] };
      selectedWorkTag = ''; selectedFranchiseId = ''; selectedCat = 'all'; selectedSub = 'all'; selectedRegion = 'all'; selectedEra = 'all'; selectedFacetIdx = 0; selectedFacetGroup = 'all'; taxonomyCompileCache.clear(); expandedPersonaKeys.clear(); worksViewMode = 'dir'; workPage = 1; charPage = 1;
      const regEl = modal.querySelector('#fg_work_region'); if (regEl) regEl.value = 'all';
      const eraEl = modal.querySelector('#fg_work_era'); if (eraEl) eraEl.value = 'all';
      resetCharTraitControls();
      syncWorksViewMode();
      lastMatched = []; lastMatchedOutfits = []; lastBlockedFloorHits = []; lastBatchUndo = null; activeBatchMode = false; blockedBatchMode = false; activeSelIds.clear(); blockedSelIds.clear(); lastSyncSig = ''; cfg.pinnedIds = []; cfg.scopeWorks = [];
      saveCfg();
      // 若仍保留了 DIY 自建角色，buildIndex 会自动为其重建完整索引；否则干净归零
      chatSessionEpoch++;
      buildIndex(lastLoadedPackRef);
      updatePanelUI(true);
      renderWorkChips(); renderCharList();
      let waitGuard = 0;
      while (syncing && !isDestroyed && waitGuard < 200) {
        waitGuard++;
        await new Promise((r) => setTimeout(r, 25));
      }
      const msgEl = modal.querySelector('#fg_import_msg');
      if (syncing) {
        pendingResync = true;
        pendingForce = true;
        pendingReason = '清空词库';
        if (msgEl) msgEl.textContent = '本地词库已清空，但世界书同步仍在响应中；待当前同步结束后将自动清空旧条目，请稍候再刷新。';
        showToast('⚠️ 本地词库已清空，世界书仍在同步中，请稍候再刷新', true);
      } else {
        await runSync(true, '清空词库');
        if (msgEl) msgEl.textContent = '已彻底清空本地 IndexedDB 词库与全部内存缓存。';
        showToast('已彻底清空本地词库');
      }
    }));

    updatePanelUI();
  }

  function getFilteredSortedWorks(q = '') {
    const cacheKey = `${selectedCat}|${selectedSub}|${selectedRegion}|${selectedEra}|${workSortMode}|${q}`;
    if (cacheKey === workFilterCacheKey) return workFilterCacheList;
    let list = workCatalog;
    if (selectedCat !== 'all') list = list.filter((w) => w.cat === selectedCat);
    if (selectedSub !== 'all') list = list.filter((w) => w.sub === selectedSub);
    if (selectedRegion !== 'all') list = list.filter((w) => w.region === selectedRegion);
    if (selectedEra !== 'all') {
      if (selectedEra.startsWith('y:')) {
        const targetYear = Number(selectedEra.slice(2)) || 0;
        list = list.filter((w) => w.year === targetYear);
      } else {
        list = list.filter((w) => w.era === selectedEra);
      }
    }
    if (q) list = list.filter((w) => w.searchStr.includes(q));
    const arr = [...list];
    if (workSortMode === 'year_desc') {
      arr.sort((a, b) => {
        if (a.year && b.year) return b.year - a.year || b.count - a.count;
        if (a.year) return -1;
        if (b.year) return 1;
        return b.count - a.count || a.wtag.localeCompare(b.wtag);
      });
    } else if (workSortMode === 'year_asc') {
      arr.sort((a, b) => {
        if (a.year && b.year) return a.year - b.year || b.count - a.count;
        if (a.year) return -1;
        if (b.year) return 1;
        return b.count - a.count || a.wtag.localeCompare(b.wtag);
      });
    } else {
      arr.sort((a, b) => b.count - a.count || a.wtag.localeCompare(b.wtag));
    }
    workFilterCacheKey = cacheKey;
    workFilterCacheList = arr;
    return arr;
  }

  // =========================================================================
  // 10_5_egg_extension.js — 独立彩蛋扩展引擎 v3.2.2 (Step 2: 官网同款树形目录 + 2列防社死图片墙 + 每页原作者署名)（官网同款树形目录 + 分类卡片浏览 + 每页原作者署名）
  // 核心逻辑：每次生图随机轮换 1 条彩蛋灵感写入【同人图鉴_动态绿灯】供智绘姬自然融合（保留原人数，以实际剧情为准）
  // 严格懒加载：eggCfg.enabled === false 时，启动 0 IDB 读取、0 内存占用、0 绿灯写入
  // =========================================================================
  const EGG_DB_NAME = 'ST_Fanwork_Eggs_DB_v3';
  const EGG_DB_VER = 1;
  const EGG_CFG_KEY = 'st_fanwork_egg_cfg_v3';
  const EGG_BAGS_KEY = 'st_fanwork_egg_bags_v2';
  const EGG_HISTORY_KEY = 'st_fanwork_egg_history_v1';
  const EGG_HISTORY_MAX = 10;

  const DEFAULT_EGG_GUIDE = '严格保留当前正文角色的基础外貌、画风与关系；词条中出现的外貌、人数与背景细节均仅供参考、切勿硬抄，请以当前正文为准自然融合下方彩蛋创意。';

  const DEFAULT_EGG_CFG = {
    enabled: false,
    showPreviews: false,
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
    slotQuotas: { content: 1, outfit: 1, persona: 1 },
    migrated100Pct: true,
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
    blockedEntryIds: [],
    blockedEntryMeta: {},
    styleAutoBlockedPacks: {},
  };

  const EGG_AUTO_EXCLUDE_STYLE_RE = /(?:编纂者常用画师组|编纂者OC|各种风格|画风搜集|质量词)/;
  function eggIsRefOnlyPath(pathStr) {
    return EGG_AUTO_EXCLUDE_STYLE_RE.test(String(pathStr || ''));
  }
  function eggApplyDefaultStyleBlocks(manifest) {
    if (!manifest || !manifest.packId) return false;
    if (!eggCfg.styleAutoBlockedPacks || typeof eggCfg.styleAutoBlockedPacks !== 'object') eggCfg.styleAutoBlockedPacks = {};
    if (eggCfg.styleAutoBlockedPacks[manifest.packId]) return false;
    const allPaths = Array.isArray(manifest.paths) ? manifest.paths : [];
    const autoList = [];
    if (Array.isArray(manifest.defaultBlockedPaths)) {
      for (const p of manifest.defaultBlockedPaths) if (p && !autoList.includes(p)) autoList.push(p);
    }
    for (const p of allPaths) {
      if (EGG_AUTO_EXCLUDE_STYLE_RE.test(String(p || '')) && !autoList.includes(p)) autoList.push(p);
    }
    eggCfg.styleAutoBlockedPacks[manifest.packId] = true;
    if (!autoList.length) { saveEggCfg(); return false; }
    const existing = Array.isArray(eggCfg.packBlockedPaths[manifest.packId]) ? eggCfg.packBlockedPaths[manifest.packId] : [];
    const merged = Array.from(new Set([...existing, ...autoList]));
    eggCfg.packBlockedPaths[manifest.packId] = merged;
    saveEggCfg();
    eggClearAllBags();
    return true;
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
          if (!merged.blockedEntryMeta || typeof merged.blockedEntryMeta !== 'object') merged.blockedEntryMeta = {};
          if (!Array.isArray(merged.blockedEntryIds)) merged.blockedEntryIds = [];
          if (!merged.cloudManifestUrl || merged.cloudManifestUrl.includes('oju706/fanwork-atlas-eggs/')) merged.cloudManifestUrl = 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/suozhang/egg_manifest.json';
          if (!merged.cloudIndexUrl) merged.cloudIndexUrl = 'https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/index.json';
          if (typeof merged.contentChance !== 'number') merged.contentChance = 100;
          if (typeof merged.outfitCodexPct !== 'number') merged.outfitCodexPct = 85;
          if (typeof merged.useCodexOutfits !== 'boolean') merged.useCodexOutfits = true;
          if (typeof merged.useAtlasOutfits !== 'boolean') merged.useAtlasOutfits = true;
          if (typeof merged.matchCharCountMods !== 'boolean') merged.matchCharCountMods = true;
          if (!merged.slotQuotas || typeof merged.slotQuotas !== 'object') merged.slotQuotas = { content: 1, outfit: 1, persona: 1 };
          if (!Number.isFinite(Number(merged.bundleCount)) || Number(merged.bundleCount) < 1) merged.bundleCount = 1;
          if (!parsed.migrated100Pct && Number(parsed.outfitChance) === 50 && Number(parsed.personaChance) === 30) {
            merged.outfitChance = 100;
            merged.personaChance = 100;
            merged.migrated100Pct = true;
          }
          return merged;
        }
      }
    } catch {}
    return { ...DEFAULT_EGG_CFG };
  })();

  function saveEggCfg() {
    try { topWin.localStorage.setItem(EGG_CFG_KEY, JSON.stringify(eggCfg)); } catch {}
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
  let eggImageObserver = null;
  let eggRotateTimer = null;
  let eggLastRotateAt = 0;
  let eggLastRotateSource = '';
  let eggClickInterceptorBound = false;
  let eggRotateInFlight = false;
  let eggBagStats = { content: 0, outfit: 0, persona: 0 };

  // 官网同款浏览状态
  let eggViewPackId = '';
  let eggViewL1 = '__ALL__';
  let eggViewL2 = '__ALL__';
  let eggViewPath = '__ALL__';
  let eggViewSearch = '';
  let eggViewPage = 1;
  const EGG_PAGE_SIZE = 12;
  let eggViewTreeOpen = true;
  let eggExpandedCardId = '';
  let eggShowPayloadPreview = false;
  let eggShowHistoryPanel = false;
  let eggHistoryExpandedIdx = -1;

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
    try { topWin.localStorage.setItem(EGG_HISTORY_KEY, JSON.stringify(eggSendHistory.slice(0, EGG_HISTORY_MAX))); } catch {}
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

  function eggRecordSendHistory(egg, payloadText, reason) {
    const cleanPayload = String(payloadText || '').trim();
    if (!egg || !cleanPayload) return false;
    // 连续相同内容去重：避免角色绿灯刷新但彩蛋未轮换时重复刷屏历史
    if (eggSendHistory.length > 0 && eggSendHistory[0] && eggSendHistory[0].payload === cleanPayload) {
      return false;
    }
    const oList = Array.isArray(egg.outfitMods) && egg.outfitMods.length ? egg.outfitMods : (egg.outfitMod ? [egg.outfitMod] : []);
    const pList = Array.isArray(egg.personaMods) && egg.personaMods.length ? egg.personaMods : (egg.personaMod ? [egg.personaMod] : []);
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

  async function eggIdbGetAllManifests() {
    if (eggManifestsCache) return eggManifestsCache;
    const db = await openEggDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('manifests', 'readonly');
      const req = tx.objectStore('manifests').getAll();
      req.onsuccess = () => {
        eggManifestsCache = new Map();
        for (const m of (req.result || [])) {
          eggManifestsCache.set(m.packId, m);
          eggApplyDefaultStyleBlocks(m);
        }
        resolve(eggManifestsCache);
      };
      req.onerror = () => reject(req.error);
    });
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
    return {
      packName: mf.name,
      packId: mf.packId,
      authors,
      pathName: mf.paths[row[2]] || '未分组',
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
      rolledAt: new Date().toLocaleTimeString(),
    };
  }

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

  // 中英双语智能发送格式化：纯中文原样保留（NAI V5原生懂中文）；中英对照词条只发英文、中文留前端给人看
  function eggFormatPromptForSend(rawTags) {
    const toks = eggSplitTokens(rawTags);
    if (!toks.length) return '';
    const hasLatinTok = toks.filter((t) => /[a-zA-Z]{2,}/.test(t)).length >= 2;
    if (!hasLatinTok) {
      // 纯中文或中文自然语言：完整保留
      return toks.slice(0, 24).join(', ');
    }
    const out = [];
    for (let t of toks) {
      // 若单个 token 仅含中文/标点（无英文字母），属于附带中文翻译，发送时省略
      if (!/[a-zA-Z]/.test(t) && /[\u4e00-\u9fff]/.test(t)) continue;
      // 去掉英文 token 末尾括号里的中文翻译注释，例如 "sitting (坐着)" -> "sitting"
      t = t.replace(/[（(][^）)]*[\u4e00-\u9fff][^）)]*[）)]/g, '').trim();
      if (t) out.push(t);
    }
    return (out.length ? out : toks).slice(0, 24).join(', ');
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
      const mainPrompt = eggFormatPromptForSend(egg.tags);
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

  // ---------- 官网同款树形目录 + 2列防社死图片墙 UI (Step 2) ----------
  function cleanupEggTabDom() {
    try {
      const pane = topDoc.getElementById('fg_pane_eggs');
      if (pane && pane.childNodes.length) {
        pane.querySelectorAll('img').forEach((im) => { try { im.removeAttribute('src'); } catch {} });
        pane.innerHTML = '';
      }
    } catch {}
  }

  function ensureEggUiCss() {
    let st = topDoc.getElementById('fg_egg_extra_css');
    if (st && st.dataset.ver === SCRIPT_VERSION) return;
    if (!st) { st = topDoc.createElement('style'); st.id = 'fg_egg_extra_css'; topDoc.head.appendChild(st); }
    st.dataset.ver = SCRIPT_VERSION;
    st.textContent = `
      #${MODAL_ID} #fg_pane_eggs{padding:12px 10px 36px !important;box-sizing:border-box !important;overflow:visible !important;flex:0 0 auto !important;width:100% !important;min-height:120px !important;}
      #${MODAL_ID} #fg_pane_eggs.active{display:block !important;}
      #${MODAL_ID} #fg_pane_eggs *{box-sizing:border-box;min-width:0;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-card{display:block;flex:0 0 auto;border:1px solid var(--fg-border,#f1d5e1);border-radius:14px;padding:11px;margin-bottom:10px;background:var(--fg-card,#fff);width:100%;max-width:100%;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0;width:100%;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-pills{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0;width:100%;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-pill{display:inline-flex !important;align-items:center !important;gap:5px !important;padding:5px 10px !important;margin:0 !important;border-radius:999px !important;border:1px solid var(--fg-border,#f1d5e1) !important;background:var(--fg-card-soft,#fdf2f8) !important;font-size:12px !important;line-height:1.2 !important;cursor:pointer;width:auto !important;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-strip{display:flex;gap:6px;overflow-x:auto;padding:4px 0 6px;width:100%;-webkit-overflow-scrolling:touch;scrollbar-width:none;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-strip::-webkit-scrollbar{display:none;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip{flex:0 0 auto;display:inline-flex;align-items:center;gap:4px;padding:5px 11px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid var(--fg-border,#f1d5e1);background:var(--fg-card);color:var(--fg-text);cursor:pointer;white-space:nowrap;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip .cnt{font-size:11px;opacity:.72;font-weight:500;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip.active{background:linear-gradient(135deg,#ec4899,#f43f5e);color:#fff;border-color:transparent;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip.active .cnt{opacity:.92;color:#fff;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip.is-blocked{opacity:.58;text-decoration:line-through;background:#f8fafc;border-style:dashed;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-cat-chip.active.is-blocked{background:#64748b;color:#fff;border-color:#64748b;opacity:.92;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subbar{display:flex;flex-wrap:wrap;gap:5px;padding:6px 8px;margin:4px 0 6px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);width:100%;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subchip{display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:8px;font-size:11.5px;font-weight:600;border:1px solid #e2e8f0;background:#fff;color:#334155;cursor:pointer;line-height:1.25;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subchip .cnt{font-size:10.5px;opacity:.68;font-weight:500;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subchip.active{background:#fdf2f8;border-color:#ec4899;color:#be185d;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subchip.is-blocked{opacity:.55;text-decoration:line-through;border-style:dashed;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-curbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:6px 9px;margin:4px 0 8px;border-radius:10px;background:#fff;border:1px solid #e2e8f0;font-size:11.5px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-author-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:7px 10px;border-radius:10px;background:linear-gradient(90deg,rgba(236,72,153,.10),rgba(245,158,11,.08));border:1px solid rgba(236,72,153,.22);font-size:12px;margin:6px 0 8px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree{max-height:210px;overflow-y:auto;border:1px solid var(--fg-border,#f3d6e3);border-radius:10px;padding:6px 8px;background:var(--fg-card-soft,#fff9fb);margin:6px 0;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree-row{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 6px;border-radius:8px;font-size:12px;cursor:pointer;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree-row:hover{background:rgba(236,72,153,.06);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree-row.active{background:rgba(236,72,153,.14);font-weight:700;color:#be185d;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree-row.is-blocked{opacity:.55;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree-row.is-blocked .fg-egg-tree-label{text-decoration:line-through;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tree-cnt{font-size:11px;opacity:.7;white-space:nowrap;padding:1px 6px;border-radius:999px;background:rgba(15,23,42,.05);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-input{display:block !important;width:100% !important;max-width:100% !important;min-width:0 !important;padding:8px 10px !important;border-radius:10px !important;border:1px solid var(--fg-border,#e2d4dc) !important;font-size:12px !important;background:#fff !important;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-badge-live{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:600;background:#dcfce7;color:#15803d;white-space:nowrap;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-badge-off{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:600;background:#f3f4f6;color:#6b7280;white-space:nowrap;}

      /* 实际发送内容预览框 */
      #${MODAL_ID} #fg_pane_eggs .fg-egg-payload-box{margin-top:8px;padding:8px 10px;border-radius:10px;background:#0f172a;color:#e2e8f0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.5;white-space:pre-wrap;word-break:break-word;max-height:200px;overflow-y:auto;border:1px solid rgba(148,163,184,.25);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-hist-wrap{margin-top:8px;padding:9px 10px;border-radius:10px;background:#fff;border:1px solid #e2e8f0;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-hist-list{display:flex;flex-direction:column;gap:6px;margin-top:6px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-hist-item{padding:7px 9px;border-radius:9px;background:var(--fg-card-soft);border:1px solid var(--fg-border);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-hist-top{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-hist-idx{display:inline-flex;align-items:center;justify-content:center;min-width:22px;padding:1px 6px;border-radius:999px;background:#fce7f3;color:#be185d;font-size:10.5px;font-weight:700;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-hist-reason{display:inline-block;padding:1px 6px;border-radius:6px;background:#e0f2fe;color:#0369a1;font-size:10.5px;font-weight:600;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subtle-btn{display:inline-flex !important;align-items:center !important;justify-content:center !important;gap:3px !important;padding:4px 8px !important;border-radius:8px !important;border:1px solid #e2e8f0 !important;background:#f8fafc !important;color:#334155 !important;font-size:11px !important;font-weight:600 !important;line-height:1.2 !important;cursor:pointer !important;box-shadow:none !important;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-subtle-btn.is-picked{background:#fdf2f8 !important;border-color:#f472b6 !important;color:#be185d !important;}

      /* 官网同款 2 列视觉卡片墙（align-items:start 绝不撑变形） */
      #${MODAL_ID} #fg_pane_eggs .fg-egg-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;width:100%;align-items:start;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vcard{display:flex;flex-direction:column;border:1px solid #e5e7eb;border-radius:12px;background:#fff;overflow:hidden;width:100%;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vcard.is-active-pick{border-color:#ec4899;box-shadow:0 0 0 2px rgba(236,72,153,.16);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vmedia{position:relative;width:100%;aspect-ratio:3/4;background:#0f172a;overflow:hidden;display:flex;align-items:center;justify-content:center;cursor:pointer;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vmedia img{width:100%;height:100%;object-fit:cover;display:block;transition:filter .2s,transform .2s;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vmedia.is-blurred img{filter:blur(22px) brightness(.72);transform:scale(1.08);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-blur-btn{position:absolute;z-index:5;padding:5px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.42);background:rgba(15,23,42,.82);color:#fff;font-size:11px;line-height:1.2;cursor:pointer;backdrop-filter:blur(6px);white-space:nowrap;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vmedia:not(.is-blurred) .fg-egg-blur-btn{right:6px;top:6px;padding:3px 7px;font-size:10px;opacity:.85;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vbadge{position:absolute;left:6px;top:6px;z-index:4;padding:2px 6px;border-radius:6px;background:rgba(15,23,42,.72);color:#fff;font-size:10px;backdrop-filter:blur(4px);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vbody{padding:7px 8px 8px;display:flex;flex-direction:column;gap:4px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vtitle{font-size:12px;font-weight:700;line-height:1.3;color:#1e293b;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:31px;cursor:pointer;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vmeta{font-size:10px;color:#64748b;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vactions{display:flex;gap:4px;padding-top:4px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-vactions .fg-egg-subtle-btn{flex:1;padding:4px 5px !important;font-size:10px !important;}

      /* 独立详情弹窗（清爽阅读原文+发送内容，不破坏网格） */
      #${MODAL_ID} .fg-egg-detail-mask{position:fixed;inset:0;z-index:2147483640;background:rgba(15,23,42,.56);display:flex;align-items:flex-end;justify-content:center;padding:12px;backdrop-filter:blur(3px);}
      #${MODAL_ID} .fg-egg-detail-sheet{width:100%;max-width:440px;max-height:82vh;overflow-y:auto;background:#fff;color:#1e293b;border-radius:16px;padding:14px;box-shadow:0 20px 45px rgba(15,23,42,.35);display:flex;flex-direction:column;gap:8px;}
      #${MODAL_ID} .fg-egg-detail-pre{padding:9px 10px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);color:#1e293b;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word;user-select:text;}
      @media (max-width: 380px) {
        #${MODAL_ID} #fg_pane_eggs{padding:10px 8px 32px !important;}
        #${MODAL_ID} #fg_pane_eggs .fg-egg-grid-2{gap:6px;}
        #${MODAL_ID} #fg_pane_eggs .fg-egg-vbody{padding:6px;}
        #${MODAL_ID} #fg_pane_eggs .fg-egg-vactions .fg-egg-subtle-btn{padding:3px 4px !important;font-size:10px !important;}
      }
      @media (min-width: 680px) {
        #${MODAL_ID} #fg_pane_eggs{padding:16px 18px 36px !important;}
        #${MODAL_ID} #fg_pane_eggs .fg-egg-grid-2{grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:12px;}
        #${MODAL_ID} .fg-egg-detail-mask{align-items:center;padding:24px;}
        #${MODAL_ID} .fg-egg-detail-sheet{max-width:560px;max-height:80vh;padding:18px;}
      }

      /* 极速纯文本卡片网格（手机单列，电脑自动双列） */
      #${MODAL_ID} #fg_pane_eggs .fg-egg-text-grid{display:grid;grid-template-columns:1fr;gap:8px;width:100%;align-items:start;}
      @media (min-width: 680px){#${MODAL_ID} #fg_pane_eggs .fg-egg-text-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;}}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-item-card{border:1px solid #e5e7eb;border-radius:12px;padding:10px 11px;background:#fff;width:100%;display:flex;flex-direction:column;gap:4px;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-item-card.is-active-pick{border-color:#ec4899;box-shadow:0 0 0 2px rgba(236,72,153,.14);}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px;width:100%;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-tag{display:inline-block !important;font-size:10px !important;line-height:1.25 !important;padding:2px 6px !important;margin:0 !important;border-radius:6px !important;border:1px solid rgba(236,72,153,.22) !important;background:rgba(236,72,153,.07) !important;color:var(--fg-text,#374151) !important;max-width:100% !important;overflow-wrap:anywhere !important;word-break:break-word !important;}
      #${MODAL_ID} #fg_pane_eggs .fg-egg-pager{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:10px;padding-top:8px;border-top:1px dashed var(--fg-border,#f1d5e1);font-size:11px;}
    `;
  }

  async function renderEggTab() {
    const pane = topDoc.getElementById('fg_pane_eggs');
    if (!pane) return;
    const mySeq = ++eggRenderSeq;
    ensureEggUiCss();
    if (!pane.innerHTML.trim()) {
      pane.innerHTML = `<div class="fg-egg-card" style="text-align:center;padding:24px 12px;font-size:12.5px;color:#475569;">⏳ 正在读取独立彩蛋库...</div>`;
    }
    try {

    let packList = [], idbWarn = '';
    try {
      const manifests = await eggIdbGetAllManifests();
      packList = Array.from(manifests.values());
    } catch (e) {
      idbWarn = `独立彩蛋库暂不可用：${e && e.message ? e.message : e}`;
    }

    if (packList.length && !packList.some((m) => m.packId === eggViewPackId)) {
      eggViewPackId = packList[0].packId;
      eggViewL1 = '__ALL__';
      eggViewL2 = '__ALL__';
      eggViewPath = '__ALL__';
      eggViewPage = 1;
    }
    let activeMf = packList.find((m) => m.packId === eggViewPackId) || null;
    if (activeMf) {
      try { activeMf = await eggEnsurePackIndexed(activeMf); } catch {}
    }

    const blockedPaths = new Set(activeMf ? (eggCfg.packBlockedPaths[activeMf.packId] || []) : []);
    const blockedEntries = new Set(eggCfg.blockedEntryIds || []);

    // Step 1+2: 0ms 直接从 manifest.pathCounts / l1Counts 构建目录树，并跳过无关分片
    const l1Map = new Map(); // l1 -> { paths: [{ path, idx, count }], count }
    const l2Map = new Map(); // l2 -> { name, count, paths: [{ path, idx, count, l3 }] }
    let filteredRows = [];
    if (activeMf) {
      const allPaths = activeMf.paths || [];
      const pCounts = Array.isArray(activeMf.pathCounts) ? activeMf.pathCounts : [];
      for (let idx = 0; idx < allPaths.length; idx++) {
        const p = allPaths[idx] || '未分组';
        const l1 = p.split(' / ')[0] || '未分组';
        const c = Number(pCounts[idx]) || 0;
        if (!l1Map.has(l1)) l1Map.set(l1, { paths: [], count: 0 });
        l1Map.get(l1).paths.push({ path: p, idx, count: c });
        l1Map.get(l1).count += c;
      }

      // 构建 L1 -> L2 -> L3 三级结构，支持点击任意一级直接浏览其下全部词条
      // populate l2Map
      if (eggViewL1 !== '__ALL__' && l1Map.has(eggViewL1)) {
        for (const it of l1Map.get(eggViewL1).paths) {
          const segs = it.path.split(' / ').slice(1);
          const l2 = segs[0] || eggViewL1;
          const l3 = segs.slice(1).join(' / ');
          if (!l2Map.has(l2)) l2Map.set(l2, { name: l2, count: 0, paths: [] });
          const g = l2Map.get(l2);
          g.count += it.count;
          g.paths.push({ ...it, l3 });
        }
      }
      if (eggViewL2 !== '__ALL__' && !l2Map.has(eggViewL2)) { eggViewL2 = '__ALL__'; eggViewPath = '__ALL__'; }

      // 计算命中的 pIdx 集合，仅读取命中的分片
      let targetPIdxSet = null;
      if (eggViewPath !== '__ALL__') {
        const idx = allPaths.indexOf(eggViewPath);
        targetPIdxSet = new Set(idx >= 0 ? [idx] : []);
      } else if (eggViewL2 !== '__ALL__' && l2Map.has(eggViewL2)) {
        targetPIdxSet = new Set(l2Map.get(eggViewL2).paths.map((x) => x.idx));
      } else if (eggViewL1 !== '__ALL__' && l1Map.has(eggViewL1)) {
        targetPIdxSet = new Set(l1Map.get(eggViewL1).paths.map((x) => x.idx));
      }

      const q = eggViewSearch.trim().toLowerCase();
      const shardMetas = activeMf.shards || [];
      const canFastPage = !q && blockedEntries.size === 0;
      let fastTotal = 0;
      if (canFastPage) {
        if (eggViewPath !== '__ALL__') {
          const pi = allPaths.indexOf(eggViewPath);
          fastTotal = pi >= 0 ? (Number(pCounts[pi]) || 0) : 0;
        } else if (eggViewL2 !== '__ALL__' && l2Map.has(eggViewL2)) {
          fastTotal = l2Map.get(eggViewL2).count;
        } else if (eggViewL1 !== '__ALL__' && l1Map.has(eggViewL1)) {
          fastTotal = l1Map.get(eggViewL1).count;
        } else {
          fastTotal = Number(activeMf.count) || 0;
        }
      }

      if (canFastPage && fastTotal > 0) {
        const tp = Math.max(1, Math.ceil(fastTotal / EGG_PAGE_SIZE));
        if (eggViewPage > tp) eggViewPage = tp;
        if (eggViewPage < 1) eggViewPage = 1;
        const needStart = (eggViewPage - 1) * EGG_PAGE_SIZE;
        const needEnd = needStart + EGG_PAGE_SIZE;
        let seenMatched = 0;
        for (let s = 0; s < shardMetas.length && filteredRows.length < EGG_PAGE_SIZE; s++) {
          const sm = shardMetas[s];
          if (!targetPIdxSet && seenMatched + (Number(sm.count) || 0) <= needStart) {
            seenMatched += (Number(sm.count) || 0);
            continue; // 0 I/O 直接跳过前面整片
          }
          if (targetPIdxSet && Array.isArray(sm.pathIndices)) {
            let hit = false;
            for (const pi of sm.pathIndices) { if (targetPIdxSet.has(pi)) { hit = true; break; } }
            if (!hit) continue;
          }
          let rows = []; try { rows = await eggIdbGetShard(activeMf.packId, s); } catch { eggDbPromise = null; try { rows = await eggIdbGetShard(activeMf.packId, s); } catch { rows = []; } }
          for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            if (targetPIdxSet && !targetPIdxSet.has(r[2])) continue;
            if (seenMatched >= needStart && seenMatched < needEnd) filteredRows.push(r);
            seenMatched++;
            if (seenMatched >= needEnd) break;
          }
        }
        filteredRows.__fastTotal = fastTotal;
      } else {
        for (let s = 0; s < shardMetas.length; s++) {
          const sm = shardMetas[s];
          if (targetPIdxSet && Array.isArray(sm.pathIndices)) {
            let hit = false;
            for (const pi of sm.pathIndices) { if (targetPIdxSet.has(pi)) { hit = true; break; } }
            if (!hit) continue;
          }
          let rows = []; try { rows = await eggIdbGetShard(activeMf.packId, s); } catch { eggDbPromise = null; try { rows = await eggIdbGetShard(activeMf.packId, s); } catch { rows = []; } }
          for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            if (blockedEntries.has(r[0])) continue;
            if (targetPIdxSet && !targetPIdxSet.has(r[2])) continue;
            if (q && !(String(r[1] || '').toLowerCase().includes(q) || String(r[6] || '').toLowerCase().includes(q))) continue;
            filteredRows.push(r);
          }
        }
      }
    }

    const totalMatchedCount = typeof filteredRows.__fastTotal === 'number' ? filteredRows.__fastTotal : filteredRows.length;
    const totalPages = Math.max(1, Math.ceil(totalMatchedCount / EGG_PAGE_SIZE));
    if (eggViewPage > totalPages) eggViewPage = totalPages;
    if (eggViewPage < 1) eggViewPage = 1;
    const pageRows = typeof filteredRows.__fastTotal === 'number'
      ? filteredRows
      : filteredRows.slice((eggViewPage - 1) * EGG_PAGE_SIZE, eggViewPage * EGG_PAGE_SIZE);

    const cur = eggActiveCurrent;
    const packAuthors = activeMf && activeMf.credits && Array.isArray(activeMf.credits.authors)
      ? activeMf.credits.authors.join(' / ') : '原作者';
    const currentViewAuthor = activeMf
      ? (eggViewPath !== '__ALL__' ? eggInferEntryAuthor(activeMf, eggViewPath)
        : (eggViewL1 !== '__ALL__' ? eggInferEntryAuthor(activeMf, eggViewL1) : packAuthors))
      : '原作者';
    const activeSourceUrl = activeMf && activeMf.credits && activeMf.credits.sourceUrl ? activeMf.credits.sourceUrl : '';
    const useVisualWall = Boolean(eggCfg.showPreviews && activeMf && activeMf.hasPreviews);
    if (mySeq !== eggRenderSeq) return;
    const topStatusText = eggLastStatusMsg || idbWarn || '';

    pane.innerHTML = `
      <input type="file" id="fg_egg_file_input" multiple style="position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;"/>
      <div class="fg-egg-card">
        <div class="fg-egg-head">
          <strong style="font-size:14px;">生图随机彩蛋（智绘姬绿灯融合）</strong>
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
            <label for="fg_egg_file_input" class="fg-egg-subtle-btn" id="fg_egg_import_top" style="margin:0 !important;">导入</label>
            ${packList.length ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_clear_top" style="color:#dc2626 !important;border-color:#fecaca !important;background:#fef2f2 !important;">清空(${packList.length})</button>` : ''}
            <span class="${eggCfg.enabled ? 'fg-egg-badge-live' : 'fg-egg-badge-off'}">${eggCfg.enabled ? '● 已接入绿灯' : '○ 未开启'}</span>
          </div>
        </div>
        <div id="fg_egg_top_status" style="${topStatusText ? '' : 'display:none;'}margin:4px 0 8px;padding:7px 10px;border-radius:10px;font-size:12px;line-height:1.4;background:var(--fg-card-soft);border:1px solid var(--fg-border);color:var(--fg-text);word-break:break-word;">${escapeHtml(topStatusText)}</div>
        ${eggCloudUpdateInfo ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 8px;padding:7px 10px;border-radius:10px;background:#ecfdf5;border:1px solid #6ee7b7;font-size:12px;color:#065f46;">
            <span>${eggCloudUpdateInfo.isNewPack ? '检测到云端常规彩蛋库' : '发现云端新版'}：<b>${escapeHtml(eggCloudUpdateInfo.version)}</b>（${eggCloudUpdateInfo.count} 条）</span>
            <button type="button" class="fg-egg-subtle-btn is-picked" id="fg_egg_cloud_quick_pull" style="flex:0 0 auto;">一键同步</button>
          </div>` : ''}
        <details class="fg-egg-ctrl-fold" ${typeof window !== 'undefined' && window.innerWidth > 640 ? 'open' : ''}>
          <summary class="fg-egg-ctrl-sum">
            <span>开关与概率（主题 ${typeof eggCfg.contentChance === 'number' ? eggCfg.contentChance : 100}% · 服装 ${Number(eggCfg.outfitChance) || 0}% · 人设 ${Number(eggCfg.personaChance) || 0}%）</span>
            <span class="fg-egg-fold-hint">设置 ▾</span>
          </summary>
        <div class="fg-egg-pills">
          <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_enabled" ${eggCfg.enabled ? 'checked' : ''}/> <b>开启彩蛋注入</b></label>
          <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_auto_rot" ${eggCfg.autoRotateOnImage ? 'checked' : ''}/> 每次生图换新</label>
          <label class="fg-egg-pill" title="抽到2人/3人主题时自动配齐2套/3套不同服装与人设魔改（上限3套）"><input type="checkbox" id="fg_egg_match_cnt" ${eggCfg.matchCharCountMods !== false ? 'checked' : ''}/> 按角色数配服装/人设</label>
          <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_show_img" ${eggCfg.showPreviews ? 'checked' : ''}/> 显示预览图</label>
          ${eggCfg.showPreviews ? `<label class="fg-egg-pill"><input type="checkbox" id="fg_egg_blur" ${eggCfg.blurByDefault ? 'checked' : ''}/> 默认打码</label>` : ''}
          <label class="fg-egg-pill"><input type="checkbox" id="fg_egg_only_new" ${eggCfg.onlyNew ? 'checked' : ''}/> 仅抽新增</label>
        </div>
        <div class="fg-egg-sliders">
          <label style="display:flex;align-items:center;gap:6px;">
            <span style="white-space:nowrap;">主题内容 <b id="fg_egg_content_pct">${typeof eggCfg.contentChance === 'number' ? eggCfg.contentChance : 100}%</b></span>
            <input type="range" id="fg_egg_content_slider" min="0" max="100" step="5" value="${typeof eggCfg.contentChance === 'number' ? eggCfg.contentChance : 100}" style="flex:1;accent-color:#0ea5e9;"/>
          </label>
          <label style="display:flex;align-items:center;gap:6px;">
            <span style="white-space:nowrap;">服装魔改 <b id="fg_egg_outfit_pct">${Number(eggCfg.outfitChance) || 0}%</b></span>
            <input type="range" id="fg_egg_outfit_slider" min="0" max="100" step="5" value="${Number(eggCfg.outfitChance) || 0}" style="flex:1;accent-color:#ec4899;"/>
          </label>
          <label style="display:flex;align-items:center;gap:6px;">
            <span style="white-space:nowrap;">人设魔改 <b id="fg_egg_persona_pct">${Number(eggCfg.personaChance) || 0}%</b></span>
            <input type="range" id="fg_egg_persona_slider" min="0" max="100" step="5" value="${Number(eggCfg.personaChance) || 0}" style="flex:1;accent-color:#8b5cf6;"/>
          </label>
          <div style="grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-top:5px;border-top:1px dashed #cbd5e1;">
            <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="fg_egg_use_codex_outfit" ${eggCfg.useCodexOutfits !== false ? 'checked' : ''}/> 法典服装</label>
            <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="fg_egg_use_atlas_outfit" ${eggCfg.useAtlasOutfits !== false ? 'checked' : ''}/> 主图鉴服装(${typeof outfits !== 'undefined' && Array.isArray(outfits) ? outfits.length : 0})</label>
            ${eggCfg.useCodexOutfits !== false && eggCfg.useAtlasOutfits !== false ? `
              <label style="display:flex;align-items:center;gap:6px;flex:1;min-width:170px;">
                <span style="white-space:nowrap;">配比：<b id="fg_egg_ratio_lbl">法典${typeof eggCfg.outfitCodexPct === 'number' ? eggCfg.outfitCodexPct : 85}% / 图鉴${100 - (typeof eggCfg.outfitCodexPct === 'number' ? eggCfg.outfitCodexPct : 85)}%</b></span>
                <input type="range" id="fg_egg_ratio_slider" min="0" max="100" step="5" value="${typeof eggCfg.outfitCodexPct === 'number' ? eggCfg.outfitCodexPct : 85}" style="flex:1;accent-color:#f59e0b;"/>
              </label>` : ''}
          </div>
        </div>
        </details>
        <div style="margin-top:8px;padding:9px 11px;border-radius:10px;background:var(--fg-card-soft);border:1px solid var(--fg-border);">
          <div class="fg-egg-head" style="margin-bottom:4px;">
            <span style="font-size:12.5px;font-weight:700;color:var(--fg-text);">下次生图待命：${cur ? escapeHtml(cur.title) : '（未抽取）'}</span>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button type="button" class="fg-egg-subtle-btn" id="fg_egg_roll_now">换一条</button>
              <button type="button" class="fg-egg-subtle-btn" id="fg_egg_lock_btn">${eggLocked ? '已锁定' : '锁定'}</button>
              ${cur ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_payload_toggle">${eggShowPayloadPreview ? '收起原文' : '看发送内容'}</button>` : ''}
              <button type="button" class="fg-egg-subtle-btn ${eggShowHistoryPanel ? 'is-picked' : ''}" id="fg_egg_history_toggle">发送历史 (${eggSendHistory.length}/${EGG_HISTORY_MAX})</button>
            </div>
          </div>
          ${cur ? `<div style="font-size:11px;color:#475569;">原作者：<b>${escapeHtml(cur.authors)}</b> ｜ 分类：${escapeHtml(cur.pathName)}</div>` : ''}
          ${cur && Number(cur.targetCharCount) >= 2 ? `<div style="font-size:11px;color:#0369a1;margin-top:2px;">识别为 <b>${Number(cur.targetCharCount)} 角色</b> 内容 → 已按角色数自动配齐多套不同服装/人设</div>` : ''}
          ${(() => {
            if (!cur) return '';
            const ol = Array.isArray(cur.outfitMods) && cur.outfitMods.length ? cur.outfitMods : (cur.outfitMod ? [cur.outfitMod] : []);
            return ol.map((om, idx) => `<div style="font-size:11px;color:#be185d;margin-top:2px;">${ol.length > 1 ? `角色${idx + 1}服装` : '叠加服装'}：<b>${escapeHtml(om.title)}</b>（${escapeHtml(om.authors || '同人图鉴')}）</div>`).join('');
          })()}
          ${(() => {
            if (!cur) return '';
            const pl = Array.isArray(cur.personaMods) && cur.personaMods.length ? cur.personaMods : (cur.personaMod ? [cur.personaMod] : []);
            return pl.map((pm, idx) => `<div style="font-size:11px;color:#6d28d9;margin-top:2px;">${pl.length > 1 ? `角色${idx + 1}人设` : '叠加人设'}：<b>${escapeHtml(pm.title)}</b>（${escapeHtml(pm.authors || '同人图鉴')}）</div>`).join('');
          })()}
          ${cur ? `<div style="font-size:10.5px;color:#64748b;margin-top:3px;">洗牌袋余量：内容 ${eggBagStats.content} · 服装 ${eggBagStats.outfit} · 人设 ${eggBagStats.persona}${cur.rotateSource ? ` ｜ 最近触发：${escapeHtml(cur.rotateSource)}` : ''}</div>` : ''}
          ${cur && eggShowPayloadPreview ? `
            <div style="font-size:10.5px;color:#64748b;margin-top:6px;">${eggCfg.enabled ? '✅ 以下为当前已写入【同人图鉴_动态绿灯】、实际发给生图 AI 的完整原文：' : '⚠️ 当前总开关未开启；开启后将把以下完整原文写入【同人图鉴_动态绿灯】：'}</div>
            <div class="fg-egg-payload-box">${escapeHtml(buildEggWorldbookContent(cur))}</div>
          ` : ''}
          ${eggShowHistoryPanel ? `
            <div class="fg-egg-hist-wrap" id="fg_egg_history_panel">
              <div class="fg-egg-head" style="margin-bottom:2px;">
                <span style="font-size:12px;font-weight:700;color:#0f172a;">最近发送历史（最多保留 ${EGG_HISTORY_MAX} 次 · 按时间倒序）</span>
                ${eggSendHistory.length ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_history_clear" style="color:#dc2626 !important;border-color:#fecaca !important;background:#fef2f2 !important;">清空历史</button>` : ''}
              </div>
              ${eggSendHistory.length ? `
                <div class="fg-egg-hist-list">
                  ${eggSendHistory.map((h, idx) => {
                    const isExp = eggHistoryExpandedIdx === idx;
                    return `
                      <div class="fg-egg-hist-item" data-hidx="${idx}">
                        <div class="fg-egg-hist-top">
                          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                            <span class="fg-egg-hist-idx">#${idx + 1}</span>
                            <span style="font-size:11px;color:#64748b;font-family:ui-monospace,Consolas,monospace;">${escapeHtml(eggFormatHistoryTime(h.ts))}</span>
                            <span class="fg-egg-hist-reason">${escapeHtml(h.reason || '自动同步')}</span>
                          </div>
                          <div style="display:flex;gap:4px;flex-wrap:wrap;">
                            <button type="button" class="fg-egg-subtle-btn fg-egg-hist-exp" data-hidx="${idx}">${isExp ? '收起原文' : '原文'}</button>
                            <button type="button" class="fg-egg-subtle-btn fg-egg-hist-copy" data-hidx="${idx}">复制</button>
                            ${h.snapshot ? `<button type="button" class="fg-egg-subtle-btn fg-egg-hist-reuse" data-hidx="${idx}">复用</button>` : ''}
                          </div>
                        </div>
                        <div style="font-size:12px;font-weight:700;color:#1e293b;margin-top:4px;word-break:break-word;">${escapeHtml(h.title || '未命名彩蛋')}</div>
                        ${h.outfitTitle ? `<div style="font-size:11px;color:#be185d;margin-top:2px;">服装：${escapeHtml(h.outfitTitle)}</div>` : ''}
                        ${h.personaTitle ? `<div style="font-size:11px;color:#6d28d9;margin-top:2px;">人设：${escapeHtml(h.personaTitle)}</div>` : ''}
                        ${isExp ? `<div class="fg-egg-payload-box">${escapeHtml(h.payload || '')}</div>` : ''}
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : `<div style="font-size:11.5px;color:#64748b;padding:8px 2px;">暂无彩蛋发送记录（开启彩蛋注入并触发绿灯同步/生图后，会自动记录最近 ${EGG_HISTORY_MAX} 次实际发送内容）。</div>`}
            </div>
          ` : ''}
        </div>
      </div>

      ${activeMf ? `
      <div class="fg-workbench fg-eggs-wb">
        <div id="fg_eggs_sheet_backdrop" class="fg-sheet-backdrop"></div>
        <aside id="fg_eggs_sidebar" class="fg-wb-side">
          <div class="fg-sheet-hd">
            <strong>彩蛋包与分类目录</strong>
            <button id="fg_eggs_sheet_close" class="fg-btn sm green" type="button">完成</button>
          </div>
          <div class="fg-side-sec-lbl">当前彩蛋包</div>
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;">
            <select id="fg_egg_pack_sel" class="fg-egg-input" style="flex:1 !important;min-width:0;padding:5px 8px !important;font-weight:600;">
              ${packList.map((m) => `<option value="${escapeHtml(m.packId)}" ${m.packId === activeMf.packId ? 'selected' : ''}>${escapeHtml(m.name)} (${m.count})</option>`).join('')}
            </select>
            <button type="button" class="fg-egg-subtle-btn" id="fg_egg_del_cur_pack" style="color:#dc2626 !important;border-color:rgba(220,38,38,.3) !important;white-space:nowrap;">删此包</button>
          </div>
          <div class="fg-egg-author-bar" style="margin-bottom:10px;">
            <span>作者：<b>${escapeHtml(currentViewAuthor)}</b>${activeMf.hasPreviews ? ` · ${activeMf.previewCount}/${activeMf.count} 配图` : ' · 纯文本'}</span>
            ${activeSourceUrl ? `<a href="${escapeHtml(activeSourceUrl)}" target="_blank" rel="noopener" style="color:var(--fg-brand);text-decoration:none;font-weight:600;">原址 ↗</a>` : ''}
          </div>
          <div class="fg-side-sec-lbl">一级分类</div>
          <div class="fg-egg-cat-strip">
            <button type="button" class="fg-egg-cat-chip ${eggViewL1 === '__ALL__' ? 'active' : ''}" data-l1="__ALL__"><span class="fg-ec-lbl">全部分类</span><span class="cnt">${activeMf.count}</span></button>
            ${Array.from(l1Map.entries()).map(([l1, info]) => {
              const allBlk = info.paths.every((x) => blockedPaths.has(x.path));
              return `<button type="button" class="fg-egg-cat-chip ${eggViewL1 === l1 ? 'active' : ''} ${allBlk ? 'is-blocked' : ''}" data-l1="${escapeHtml(l1)}"><span class="fg-ec-lbl">${escapeHtml(l1)}</span><span class="cnt">${info.count}</span></button>`;
            }).join('')}
          </div>
          ${eggViewL1 !== '__ALL__' && l2Map.size > 0 ? `
            <div class="fg-side-sec-lbl" style="margin-top:8px;">二级分类</div>
            <div class="fg-egg-subbar">
              <button type="button" class="fg-egg-subchip ${eggViewL2 === '__ALL__' ? 'active' : ''}" data-l2="__ALL__">全部二级 <span class="cnt">${l1Map.get(eggViewL1).count}</span></button>
              ${Array.from(l2Map.values()).map((g) => {
                const allBlk = g.paths.every((x) => blockedPaths.has(x.path));
                return `<button type="button" class="fg-egg-subchip ${eggViewL2 === g.name ? 'active' : ''} ${allBlk ? 'is-blocked' : ''}" data-l2="${escapeHtml(g.name)}">${escapeHtml(g.name)} <span class="cnt">${g.count}</span></button>`;
              }).join('')}
            </div>
          ` : ''}
          ${eggViewL2 !== '__ALL__' && l2Map.has(eggViewL2) && l2Map.get(eggViewL2).paths.some((x) => x.l3) ? `
            <div class="fg-side-sec-lbl" style="margin-top:8px;">三级细类</div>
            <div class="fg-egg-subbar">
              <button type="button" class="fg-egg-subchip ${eggViewPath === '__ALL__' ? 'active' : ''}" data-l3="__ALL__">全部小类 <span class="cnt">${l2Map.get(eggViewL2).count}</span></button>
              ${l2Map.get(eggViewL2).paths.map((it) => {
                const isBlk = blockedPaths.has(it.path);
                const lbl = it.l3 || eggViewL2;
                return `<button type="button" class="fg-egg-subchip ${eggViewPath === it.path ? 'active' : ''} ${isBlk ? 'is-blocked' : ''}" data-l3="${escapeHtml(it.path)}">${escapeHtml(lbl)} <span class="cnt">${it.count}</span></button>`;
              }).join('')}
            </div>
          ` : ''}
        </aside>
        <div class="fg-wb-main">
        ${(() => {
          // 当前浏览范围对应的路径集合，支持一键屏蔽/恢复当前大类、中类或小类！
          let curScopePaths = [];
          let curScopeLabel = '全部';
          if (eggViewPath !== '__ALL__') {
            curScopePaths = [eggViewPath];
            curScopeLabel = eggViewPath;
          } else if (eggViewL2 !== '__ALL__' && l2Map.has(eggViewL2)) {
            curScopePaths = l2Map.get(eggViewL2).paths.map((x) => x.path);
            curScopeLabel = `${eggViewL1} / ${eggViewL2}`;
          } else if (eggViewL1 !== '__ALL__' && l1Map.has(eggViewL1)) {
            curScopePaths = l1Map.get(eggViewL1).paths.map((x) => x.path);
            curScopeLabel = eggViewL1;
          }
          const allCurRefOnly = curScopePaths.length > 0 && curScopePaths.every((p) => eggIsRefOnlyPath(p));
          const toggleablePaths = curScopePaths.filter((p) => !eggIsRefOnlyPath(p));
          const isCurBlocked = toggleablePaths.length > 0 && toggleablePaths.every((p) => blockedPaths.has(p));
          return `
            <div class="fg-egg-curbar">
              <span>当前：<b>${escapeHtml(curScopeLabel)}</b>（${totalMatchedCount} 条）· ${escapeHtml(currentViewAuthor)}</span>
              ${allCurRefOnly
                ? `<span class="fg-egg-subtle-btn" style="cursor:default !important;opacity:.85;background:#f1f5f9 !important;color:#475569 !important;">仅浏览参考（不可发给AI）</span>`
                : (toggleablePaths.length ? `<button type="button" class="fg-egg-subtle-btn ${isCurBlocked ? '' : 'is-picked'}" id="fg_egg_scope_block_btn" data-paths="${encodeURIComponent(JSON.stringify(toggleablePaths))}">${isCurBlocked ? '恢复本分类抽取' : '屏蔽本分类不抽'}</button>` : '')}
            </div>`;
        })()}

        <div class="fg-toolbar fg-wb-searchbar" style="margin:4px 0 6px !important;">
          <input id="fg_egg_search" type="text" class="fg-egg-input fg-input" style="flex:1 !important;" value="${escapeHtml(eggViewSearch)}" placeholder="搜当前分类标题或英文 tag..."/>
          <button type="button" id="fg_egg_cat_sheet_btn" class="fg-btn sm sec fg-sheet-trigger">${escapeHtml(eggViewL1 === '__ALL__' ? '全部分类' : eggViewL1)} ▾</button>
        </div>



        <div id="fg_egg_cards_container" class="${useVisualWall ? 'fg-egg-grid-2' : 'fg-egg-text-grid'}">
          ${pageRows.length ? pageRows.map((r) => {
            const obj = eggRowToObj(activeMf, r);
            const isPicked = cur && String(cur.id) === String(obj.id);
            const isExpanded = String(eggExpandedCardId) === String(obj.id);
            const toks = eggSplitTokens(obj.tags).slice(0, 10);
            if (useVisualWall) {
              return `
                <div class="fg-egg-vcard ${isPicked ? 'is-active-pick' : ''}">
                  <div class="fg-egg-vmedia ${eggCfg.blurByDefault ? 'is-blurred' : ''}">
                    ${obj.thumbUrl
                      ? `<img src="${escapeHtml(obj.thumbUrl)}" alt="${escapeHtml(obj.title)}" loading="lazy" decoding="async"/>`
                      : `<div style="color:#94a3b8;font-size:11px;padding:8px;text-align:center;">暂无配图</div>`}
                    <span class="fg-egg-vbadge">${escapeHtml(obj.slotLabel)}</span>
                    ${obj.thumbUrl ? `<button type="button" class="fg-egg-blur-btn">${eggCfg.blurByDefault ? '🔒 点击看图' : '🙈 打码'}</button>` : ''}
                  </div>
                  <div class="fg-egg-vbody">
                    <div class="fg-egg-vtitle fg-egg-detail-btn" data-eid="${escapeHtml(obj.id)}" title="${escapeHtml(obj.title)}">${escapeHtml(obj.title)}</div>
                    <div class="fg-egg-vmeta">✍️ ${escapeHtml(obj.authors)}</div>
                    <div class="fg-egg-vmeta">${escapeHtml(obj.pathName)}</div>
                    <div class="fg-egg-vactions">
                      ${eggIsRefOnlyPath(obj.pathName)
                        ? `<span class="fg-egg-subtle-btn" style="cursor:default !important;opacity:.75;">🔒 仅参考</span>`
                        : `<button type="button" class="fg-egg-subtle-btn ${isPicked ? 'is-picked' : ''} fg-egg-pick-btn" data-eid="${escapeHtml(obj.id)}">${isPicked ? '✅ 已选' : '选用'}</button>`}
                      <button type="button" class="fg-egg-subtle-btn fg-egg-detail-btn" data-eid="${escapeHtml(obj.id)}">详情</button>
                      <button type="button" class="fg-egg-subtle-btn fg-egg-ban-btn" data-eid="${escapeHtml(obj.id)}" style="flex:0 0 auto;padding:4px 7px !important;" title="屏蔽">🚫</button>
                    </div>
                  </div>
                </div>`;
            }
            const snippet = String(obj.tags || '').slice(0, 110) + (String(obj.tags || '').length > 110 ? '…' : '');
            return `
              <div class="fg-egg-item-card ${isPicked ? 'is-active-pick' : ''}">
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:6px;">
                  <strong class="fg-egg-detail-btn" data-eid="${escapeHtml(obj.id)}" style="font-size:13.5px;color:var(--fg-text);cursor:pointer;line-height:1.35;">${escapeHtml(obj.title)}</strong>
                  <span class="fg-egg-slot-tag">${escapeHtml(obj.slotLabel)}</span>
                </div>
                <div style="font-size:11px;color:var(--fg-muted);line-height:1.35;">${escapeHtml(obj.authors)} · ${escapeHtml(obj.pathName)}</div>
                <div class="fg-egg-snip">${escapeHtml(snippet)}</div>
                <div class="fg-egg-card-acts">
                  <div style="display:flex;gap:6px;align-items:center;">
                    ${eggIsRefOnlyPath(obj.pathName)
                      ? `<span class="fg-egg-subtle-btn" style="cursor:default !important;opacity:.75;">仅参考</span>`
                      : `<button type="button" class="fg-egg-subtle-btn ${isPicked ? 'is-picked' : ''} fg-egg-pick-btn" data-eid="${escapeHtml(obj.id)}">${isPicked ? '已选' : '选用'}</button>`}
                    <button type="button" class="fg-egg-subtle-btn fg-egg-detail-btn" data-eid="${escapeHtml(obj.id)}">详情 / 预览</button>
                  </div>
                  <button type="button" class="fg-egg-subtle-btn fg-egg-ban-btn" data-eid="${escapeHtml(obj.id)}" title="屏蔽此条">屏蔽</button>
                </div>
              </div>`;
          }).join('') : '<div style="grid-column:1/-1;text-align:center;font-size:12px;opacity:.7;padding:18px 0;">当前分类或搜索条件下暂无条目</div>'}
        </div>

        <div class="fg-egg-pager">
          <button type="button" class="fg-btn" id="fg_egg_prev_page" ${eggViewPage <= 1 ? 'disabled' : ''} style="padding:4px 10px;font-size:12px;">上一页</button>
          <span>第 ${eggViewPage} / ${totalPages} 页 · ${escapeHtml(currentViewAuthor)}</span>
          <button type="button" class="fg-btn" id="fg_egg_next_page" ${eggViewPage >= totalPages ? 'disabled' : ''} style="padding:4px 10px;font-size:12px;">下一页</button>
        </div>
        </div>
      </div>` : ''}

      ${(() => {
        const allBlockedPaths = [];
        for (const mf of packList) {
          const bps = eggCfg.packBlockedPaths[mf.packId] || [];
          for (const bp of bps) {
            if (!eggIsRefOnlyPath(bp)) allBlockedPaths.push({ packId: mf.packId, packName: mf.name, path: bp });
          }
        }
        const bIds = Array.isArray(eggCfg.blockedEntryIds) ? eggCfg.blockedEntryIds : [];
        const bMeta = eggCfg.blockedEntryMeta || {};
        return `
        <details class="fg-egg-card">
          <summary style="cursor:pointer;font-weight:700;font-size:13px;">屏蔽管理与引导语（已屏蔽 ${allBlockedPaths.length} 个分类 · ${bIds.length} 条彩蛋）</summary>
          <div style="margin-top:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
              <span style="font-size:11.5px;font-weight:700;color:#334155;">已屏蔽的单条彩蛋（${bIds.length} 条）</span>
              ${bIds.length ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_unban_all_entries">全部恢复单条</button>` : ''}
            </div>
            ${bIds.length ? `<div style="max-height:140px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;margin-bottom:8px;">${bIds.map((eid) => {
              const info = bMeta[eid] || { title: eid, path: '' };
              return `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 8px;border-radius:8px;background:var(--fg-card-soft);border:1px solid var(--fg-border);font-size:11px;">
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><b>${escapeHtml(info.title || eid)}</b>${info.path ? ` <span style="opacity:.68;">(${escapeHtml(info.path)})</span>` : ''}</span>
                <button type="button" class="fg-egg-subtle-btn fg-egg-unban-entry" data-eid="${escapeHtml(eid)}" style="flex:0 0 auto;">恢复</button>
              </div>`;
            }).join('')}</div>` : '<div style="font-size:11px;opacity:.68;margin-bottom:8px;">暂无单独屏蔽的彩蛋（点击卡片或详情里的 🚫 即可屏蔽）。</div>'}

            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
              <span style="font-size:11.5px;font-weight:700;color:#334155;">已屏蔽/仅浏览不发的分类（${allBlockedPaths.length} 个）</span>
              ${allBlockedPaths.length ? `<button type="button" class="fg-egg-subtle-btn" id="fg_egg_unban_all_paths">全部恢复分类</button>` : ''}
            </div>
            ${allBlockedPaths.length ? `<div style="max-height:140px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;margin-bottom:10px;">${allBlockedPaths.map((bp) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 8px;border-radius:8px;background:var(--fg-card-soft);border:1px solid var(--fg-border);font-size:11px;">
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(bp.path)}</span>
                <button type="button" class="fg-egg-subtle-btn fg-egg-unban-path" data-pid="${escapeHtml(bp.packId)}" data-path="${escapeHtml(bp.path)}" style="flex:0 0 auto;">恢复抽取</button>
              </div>`).join('')}</div>` : '<div style="font-size:11px;opacity:.68;margin-bottom:10px;">当前所有分类均参与随机抽取。</div>'}

            <div style="font-size:11.5px;font-weight:700;color:#334155;margin-bottom:4px;">✏️ 写入绿灯的「使用说明」引导语（可自定义）</div>
            <textarea id="fg_egg_guide_input" class="fg-egg-input" rows="3" style="resize:vertical;line-height:1.45;">${escapeHtml(eggCfg.guidePrompt || DEFAULT_EGG_GUIDE)}</textarea>
            <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:6px;">
              <button type="button" class="fg-egg-subtle-btn" id="fg_egg_guide_reset">恢复默认</button>
              <button type="button" class="fg-egg-subtle-btn is-picked" id="fg_egg_guide_save">💾 保存并刷新绿灯</button>
            </div>
          </div>
        </details>`;
      })()}

      <details class="fg-egg-card" ${!activeMf ? 'open' : ''}>
        <summary style="cursor:pointer;font-weight:700;font-size:13px;">彩蛋独立导入与管理（${packList.length} 个包 · 与主图鉴彻底隔离）</summary>
        <div class="fg-egg-row" style="margin-top:8px;">
          <label for="fg_egg_file_input" class="fg-btn" id="fg_egg_import_btn" style="flex:1;text-align:center;cursor:pointer;">本地导入 .docx / .json / .zip</label>
        </div>
        <div class="fg-egg-row">
          <input id="fg_egg_cloud_url" type="text" class="fg-egg-input" value="${escapeHtml(eggCfg.cloudManifestUrl || '')}" placeholder="独立云端清单 URL (https://.../egg_manifest.json)"/>
          <div style="display:flex;gap:6px;width:100%;">
            <button type="button" class="fg-btn" id="fg_egg_cloud_pull" style="flex:1;">拉取/更新彩蛋包</button>
            <button type="button" class="fg-btn sec" id="fg_egg_cloud_index_btn" style="white-space:nowrap;">查云端总目录</button>
          </div>
          ${Array.isArray(eggCloudIndexPacks) && eggCloudIndexPacks.length ? `
            <div style="width:100%;display:flex;flex-direction:column;gap:4px;margin-top:4px;padding:6px 8px;border-radius:8px;background:var(--fg-card-soft);border:1px solid var(--fg-border);font-size:11.5px;">
              <div style="font-weight:700;color:#334155;">📚 云端仓库可用彩蛋包（${eggCloudIndexPacks.length} 个）</div>
              ${eggCloudIndexPacks.map((ip) => `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:3px 0;border-top:1px dashed #e2e8f0;">
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><b>${escapeHtml(ip.name)}</b>${ip.count ? ` (${ip.count}条)` : ''}${ip.version ? ` · ${escapeHtml(ip.version)}` : ''}</span>
                  <button type="button" class="fg-egg-subtle-btn is-picked fg-egg-idx-pull" data-murl="${escapeHtml(ip.manifestUrl)}" style="flex:0 0 auto;">拉取</button>
                </div>`).join('')}
            </div>` : ''}
        </div>
        <div class="fg-egg-row" style="justify-content:space-between;">
          <button type="button" class="fg-btn" id="fg_egg_purify_all" style="padding:4px 10px;font-size:12px;">词库体检净化已导包</button>
          <button type="button" class="fg-btn" id="fg_egg_clear_all" style="padding:4px 10px;font-size:12px;color:#dc2626;">🗑️ 清空彩蛋库</button>
        </div>
        <div id="fg_egg_status" style="font-size:12px;opacity:.85;margin-top:4px;">${idbWarn ? escapeHtml(idbWarn) : ''}</div>
        ${packList.length ? `<div style="margin-top:8px;">${packList.map((mf) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 0;border-top:1px dashed var(--fg-border,#f1d5e1);font-size:12px;">
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
              <input type="checkbox" class="fg-egg-pack-toggle" data-pid="${escapeHtml(mf.packId)}" ${eggCfg.packEnabled[mf.packId] !== false ? 'checked' : ''}/>
              <span>${escapeHtml(mf.name)} (${mf.count}条)</span>
            </label>
            <button type="button" class="fg-btn fg-egg-del-pack" data-pid="${escapeHtml(mf.packId)}" style="padding:2px 8px;font-size:11px;">删</button>
          </div>`).join('')}</div>` : ''}
      </details>
      ${(() => {
        if (!eggExpandedCardId || !activeMf) return '';
        const foundRow = pageRows.find((r) => String(r[0]) === String(eggExpandedCardId));
        if (!foundRow) return '';
        const dObj = eggRowToObj(activeMf, foundRow);
        return `
          <div class="fg-egg-detail-mask" id="fg_egg_detail_mask">
            <div class="fg-egg-detail-sheet" id="fg_egg_detail_sheet">
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
                <div>
                  <div style="font-size:14px;font-weight:700;color:#0f172a;">${escapeHtml(dObj.title)}</div>
                  <div style="font-size:11px;color:#64748b;margin-top:2px;">原作者：<b>${escapeHtml(dObj.authors)}</b> ｜ ${escapeHtml(dObj.pathName)}</div>
                </div>
                <button type="button" class="fg-egg-subtle-btn" id="fg_egg_detail_close">✕ 关闭</button>
              </div>
              <div style="font-size:11.5px;font-weight:700;color:#334155;">📝 原始提示词（整段可读）</div>
              <div class="fg-egg-detail-pre">${escapeHtml(dObj.tags)}${dObj.charSlots && dObj.charSlots.length ? '\n' + dObj.charSlots.map((c, i) => `char${i+1}: ${c}`).join('\n') : ''}${dObj.negative ? '\nUC: ' + dObj.negative : ''}</div>
              <div style="font-size:11.5px;font-weight:700;color:#334155;">📤 选中后实际注入【同人图鉴_动态绿灯】的完整发送内容</div>
              <div class="fg-egg-payload-box" style="margin-top:0;">${escapeHtml(buildEggWorldbookContent(dObj))}</div>
              <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:2px;">
                <button type="button" class="fg-egg-subtle-btn fg-egg-ban-btn" data-eid="${escapeHtml(dObj.id)}" style="color:#dc2626 !important;">🚫 屏蔽此条</button>
                <button type="button" class="fg-egg-subtle-btn" id="fg_egg_detail_copy">📋 复制词条</button>
                ${eggIsRefOnlyPath(dObj.pathName)
                  ? `<span class="fg-egg-subtle-btn" style="cursor:default !important;opacity:.78;">🔒 仅参考（不发给AI）</span>`
                  : `<button type="button" class="fg-egg-subtle-btn is-picked fg-egg-pick-btn" data-eid="${escapeHtml(dObj.id)}">📌 设为下次生图彩蛋</button>`}
              </div>
            </div>
          </div>`;
      })()}
    `;

    // ---- Bind Events ----
    pane.querySelector('#fg_egg_enabled')?.addEventListener('change', async (ev) => {
      eggCfg.enabled = ev.target.checked; saveEggCfg();
      if (eggCfg.enabled) { startEggImageObserver(); if (!eggActiveCurrent) eggActiveCurrent = await eggRollOne(); }
      else stopEggImageObserver();
      try { await runSync(true, eggCfg.enabled ? '开启彩蛋注入' : '关闭彩蛋注入'); } catch {}
      renderEggTab();
    });
    pane.querySelector('#fg_egg_auto_rot')?.addEventListener('change', (ev) => { eggCfg.autoRotateOnImage = ev.target.checked; saveEggCfg(); });
    pane.querySelector('#fg_egg_match_cnt')?.addEventListener('change', (ev) => { eggCfg.matchCharCountMods = ev.target.checked; saveEggCfg(); renderEggTab(); });
    pane.querySelector('#fg_egg_show_img')?.addEventListener('change', (ev) => { eggCfg.showPreviews = ev.target.checked; saveEggCfg(); renderEggTab(); });
    pane.querySelector('#fg_egg_blur')?.addEventListener('change', (ev) => { eggCfg.blurByDefault = ev.target.checked; saveEggCfg(); renderEggTab(); });
    pane.querySelector('#fg_egg_only_new')?.addEventListener('change', (ev) => { eggCfg.onlyNew = ev.target.checked; eggClearAllBags(); saveEggCfg(); });
    pane.querySelector('#fg_egg_content_slider')?.addEventListener('input', (ev) => {
      eggCfg.contentChance = Number(ev.target.value) || 0;
      const lbl = pane.querySelector('#fg_egg_content_pct');
      if (lbl) lbl.textContent = `${eggCfg.contentChance}%`;
      saveEggCfg();
    });
    pane.querySelector('#fg_egg_use_codex_outfit')?.addEventListener('change', (ev) => {
      eggCfg.useCodexOutfits = ev.target.checked; saveEggCfg(); renderEggTab();
    });
    pane.querySelector('#fg_egg_use_atlas_outfit')?.addEventListener('change', (ev) => {
      eggCfg.useAtlasOutfits = ev.target.checked; saveEggCfg(); renderEggTab();
    });
    pane.querySelector('#fg_egg_ratio_slider')?.addEventListener('input', (ev) => {
      eggCfg.outfitCodexPct = Number(ev.target.value) || 0;
      const lbl = pane.querySelector('#fg_egg_ratio_lbl');
      if (lbl) lbl.textContent = `法典${eggCfg.outfitCodexPct}% / 图鉴${100 - eggCfg.outfitCodexPct}%`;
      saveEggCfg();
    });
    pane.querySelector('#fg_egg_outfit_slider')?.addEventListener('input', (ev) => {
      eggCfg.outfitChance = Number(ev.target.value) || 0;
      const lbl = pane.querySelector('#fg_egg_outfit_pct');
      if (lbl) lbl.textContent = `${eggCfg.outfitChance}%`;
      saveEggCfg();
    });
    pane.querySelector('#fg_egg_persona_slider')?.addEventListener('input', (ev) => {
      eggCfg.personaChance = Number(ev.target.value) || 0;
      const lbl = pane.querySelector('#fg_egg_persona_pct');
      if (lbl) lbl.textContent = `${eggCfg.personaChance}%`;
      saveEggCfg();
    });

    pane.querySelector('#fg_egg_roll_now')?.addEventListener('click', async () => {
      eggActiveCurrent = await eggRollOne();
      eggActiveBundle = eggActiveCurrent ? [eggActiveCurrent] : [];
      if (eggCfg.enabled) { try { await runSync(true, '手动换一条彩蛋'); } catch {} }
      renderEggTab();
    });
    pane.querySelector('#fg_egg_lock_btn')?.addEventListener('click', () => { eggLocked = !eggLocked; renderEggTab(); });
    pane.querySelector('#fg_egg_payload_toggle')?.addEventListener('click', () => { eggShowPayloadPreview = !eggShowPayloadPreview; renderEggTab(); });
    pane.querySelector('#fg_egg_history_toggle')?.addEventListener('click', () => { eggShowHistoryPanel = !eggShowHistoryPanel; renderEggTab(); });
    pane.querySelector('#fg_egg_history_clear')?.addEventListener('click', () => {
      eggClearSendHistory();
      try { if (topWin.toastr) topWin.toastr.info('已清空彩蛋发送历史'); } catch {}
      renderEggTab();
    });
    pane.querySelectorAll('.fg-egg-hist-exp').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.hidx);
        eggHistoryExpandedIdx = (eggHistoryExpandedIdx === idx) ? -1 : idx;
        renderEggTab();
      });
    });
    pane.querySelectorAll('.fg-egg-hist-copy').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.hidx);
        const h = eggSendHistory[idx];
        if (!h || !h.payload) return;
        try {
          await navigator.clipboard.writeText(h.payload);
          if (topWin.toastr) topWin.toastr.success(`已复制第 #${idx + 1} 条彩蛋发送原文`);
        } catch {}
      });
    });
    pane.querySelectorAll('.fg-egg-hist-reuse').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.hidx);
        const h = eggSendHistory[idx];
        if (!h || !h.snapshot) return;
        eggActiveCurrent = { ...h.snapshot, rotateSource: `复用历史 #${idx + 1}` };
        eggActiveBundle = [eggActiveCurrent];
        if (eggCfg.enabled) { try { await runSync(true, `复用历史彩蛋`); } catch {} }
        try { if (topWin.toastr) topWin.toastr.success(`已重新装载彩蛋：${eggActiveCurrent.title}`); } catch {}
        renderEggTab();
      });
    });
    pane.querySelector('#fg_egg_detail_close')?.addEventListener('click', () => { eggExpandedCardId = ''; renderEggTab(); });
    pane.querySelector('#fg_egg_detail_mask')?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'fg_egg_detail_mask') { eggExpandedCardId = ''; renderEggTab(); } });
    pane.querySelector('#fg_egg_detail_copy')?.addEventListener('click', async () => {
      const foundRow = pageRows.find((r) => String(r[0]) === String(eggExpandedCardId));
      if (!foundRow || !activeMf) return;
      const dObj = eggRowToObj(activeMf, foundRow);
      try { await navigator.clipboard.writeText(dObj.tags || ''); if (topWin.toastr) topWin.toastr.success('已复制词条原文'); } catch {}
    });

    const setEggsSheet = (open) => {
      const sb = pane.querySelector('#fg_eggs_sidebar');
      const bd = pane.querySelector('#fg_eggs_sheet_backdrop');
      if (sb) sb.classList.toggle('sheet-open', Boolean(open));
      if (bd) bd.classList.toggle('sheet-open', Boolean(open));
    };
    pane.querySelector('#fg_egg_cat_sheet_btn')?.addEventListener('click', () => {
      const sb = pane.querySelector('#fg_eggs_sidebar');
      setEggsSheet(!(sb && sb.classList.contains('sheet-open')));
    });
    pane.querySelector('#fg_eggs_sheet_close')?.addEventListener('click', () => setEggsSheet(false));
    pane.querySelector('#fg_eggs_sheet_backdrop')?.addEventListener('click', () => setEggsSheet(false));

    pane.querySelector('#fg_egg_pack_sel')?.addEventListener('change', (ev) => {
      eggViewPackId = ev.target.value; eggViewL1 = '__ALL__'; eggViewL2 = '__ALL__'; eggViewPath = '__ALL__'; eggViewSearch = ''; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab();
    });
    pane.querySelector('#fg_egg_tree_toggle')?.addEventListener('click', () => { eggViewTreeOpen = !eggViewTreeOpen; renderEggTab(); });
    pane.querySelectorAll('.fg-egg-cat-chip').forEach((btn) => {
      btn.addEventListener('click', () => { eggViewL1 = btn.dataset.l1; eggViewL2 = '__ALL__'; eggViewPath = '__ALL__'; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab(); });
    });
    pane.querySelectorAll('[data-l2]').forEach((btn) => {
      btn.addEventListener('click', () => { eggViewL2 = btn.dataset.l2; eggViewPath = '__ALL__'; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab(); });
    });
    pane.querySelectorAll('[data-l3]').forEach((btn) => {
      btn.addEventListener('click', () => { eggViewPath = btn.dataset.l3; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab(); });
    });
    const scopeBtn = pane.querySelector('#fg_egg_scope_block_btn');
    if (scopeBtn) {
      scopeBtn.addEventListener('click', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        if (!activeMf) return;
        let ps = [];
        try { ps = JSON.parse(decodeURIComponent(scopeBtn.getAttribute('data-paths') || '%5B%5D')); } catch {}
        if (!ps.length) return;
        const set = new Set(eggCfg.packBlockedPaths[activeMf.packId] || []);
        const allBlk = ps.every((p) => set.has(p));
        for (const p of ps) { if (allBlk) set.delete(p); else set.add(p); }
        eggCfg.packBlockedPaths[activeMf.packId] = Array.from(set);
        eggClearAllBags(); saveEggCfg(); renderEggTab();
      });
    }
    pane.querySelectorAll('[data-browse-path]').forEach((el) => {
      el.addEventListener('click', () => { eggViewPath = el.dataset.browsePath; eggViewPage = 1; eggExpandedCardId = ''; renderEggTab(); });
    });
    pane.querySelector('#fg_egg_l1_toggle')?.addEventListener('click', () => {
      if (!activeMf || !l1Map.has(eggViewL1)) return;
      const set = new Set(eggCfg.packBlockedPaths[activeMf.packId] || []);
      const ps = l1Map.get(eggViewL1).paths.map((x) => x.path);
      const allOn = ps.every((p) => !set.has(p));
      for (const p of ps) { if (allOn) set.add(p); else set.delete(p); }
      eggCfg.packBlockedPaths[activeMf.packId] = Array.from(set);
      eggClearAllBags(); saveEggCfg(); renderEggTab();
    });
    pane.querySelectorAll('.fg-egg-l2-toggle').forEach((el) => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const k = el.dataset.gkey;
        if (eggOpenL2Groups.has(k)) eggOpenL2Groups.delete(k); else eggOpenL2Groups.add(k);
        renderEggTab();
      });
    });
    pane.querySelectorAll('.fg-egg-l2-chk').forEach((chk) => {
      chk.addEventListener('change', () => {
        const pid = chk.dataset.pid;
        let ps = [];
        try { ps = JSON.parse(chk.dataset.paths || '[]'); } catch {}
        const set = new Set(eggCfg.packBlockedPaths[pid] || []);
        for (const pName of ps) { if (chk.checked) set.delete(pName); else set.add(pName); }
        eggCfg.packBlockedPaths[pid] = Array.from(set);
        eggClearAllBags(); saveEggCfg(); renderEggTab();
      });
    });
    pane.querySelectorAll('.fg-egg-path-chk').forEach((chk) => {
      chk.addEventListener('change', () => {
        const pid = chk.dataset.pid, pName = chk.dataset.path;
        const set = new Set(eggCfg.packBlockedPaths[pid] || []);
        if (chk.checked) set.delete(pName); else set.add(pName);
        eggCfg.packBlockedPaths[pid] = Array.from(set);
        eggClearAllBags(); saveEggCfg(); renderEggTab();
      });
    });

    const searchEl = pane.querySelector('#fg_egg_search');
    if (searchEl) {
      let stTimer = null;
      searchEl.addEventListener('input', () => {
        clearTimeout(stTimer);
        stTimer = setTimeout(() => { eggViewSearch = searchEl.value; eggViewPage = 1; renderEggTab(); }, 220);
      });
    }
    pane.querySelector('#fg_egg_prev_page')?.addEventListener('click', () => { if (eggViewPage > 1) { eggViewPage--; eggExpandedCardId = ''; renderEggTab(); } });
    pane.querySelector('#fg_egg_next_page')?.addEventListener('click', () => { if (eggViewPage < totalPages) { eggViewPage++; eggExpandedCardId = ''; renderEggTab(); } });

    // 单图独立点击打码/解开（防社死）
    pane.querySelectorAll('.fg-egg-vmedia').forEach((wrap) => {
      const btn = wrap.querySelector('.fg-egg-blur-btn');
      const toggle = (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const isB = wrap.classList.toggle('is-blurred');
        if (btn) btn.textContent = isB ? '🔒 点击看图' : '🙈 打码';
      };
      wrap.addEventListener('click', toggle);
    });

    // 展开/收起单张卡片词条抽屉
    pane.querySelectorAll('.fg-egg-detail-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const eid = btn.dataset.eid;
        eggExpandedCardId = (String(eggExpandedCardId) === String(eid)) ? '' : eid;
        renderEggTab();
      });
    });

    // 卡片「选用」与「屏蔽」
    pane.querySelectorAll('.fg-egg-pick-btn').forEach((btn) => {
      btn.addEventListener('click', async (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        const eid = btn.dataset.eid;
        const found = pageRows.find((r) => String(r[0]) === String(eid));
        if (!found || !activeMf) return;
        if (eggIsRefOnlyPath((activeMf.paths || [])[found[2]] || '')) return;
        eggActiveCurrent = eggRowToObj(activeMf, found);
        eggActiveBundle = eggActiveCurrent ? [eggActiveCurrent] : [];
        eggLocked = true;
        if (eggCfg.enabled) { try { await runSync(true, '指定彩蛋'); } catch {} }
        renderEggTab();
      });
    });
    pane.querySelectorAll('.fg-egg-ban-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const eid = btn.dataset.eid;
        const set = new Set(eggCfg.blockedEntryIds || []);
        set.add(eid);
        eggCfg.blockedEntryIds = Array.from(set);
        const found = pageRows.find((r) => String(r[0]) === String(eid));
        if (found && activeMf) {
          if (!eggCfg.blockedEntryMeta || typeof eggCfg.blockedEntryMeta !== 'object') eggCfg.blockedEntryMeta = {};
          eggCfg.blockedEntryMeta[eid] = { title: String(found[1] || eid), path: (activeMf.paths && activeMf.paths[found[2]]) || '' };
        }
        if (String(eggExpandedCardId) === String(eid)) eggExpandedCardId = '';
        eggClearAllBags(); saveEggCfg();
        if (eggActiveCurrent && String(eggActiveCurrent.id) === String(eid)) {
          eggActiveCurrent = await eggRollOne('屏蔽后补抽');
          if (eggCfg.enabled) { try { await runSync(true, '屏蔽后补抽彩蛋'); } catch {} }
        }
        renderEggTab();
      });
    });
    pane.querySelectorAll('.fg-egg-unban-entry').forEach((btn) => {
      btn.addEventListener('click', () => {
        const eid = btn.dataset.eid;
        eggCfg.blockedEntryIds = (eggCfg.blockedEntryIds || []).filter((x) => String(x) !== String(eid));
        if (eggCfg.blockedEntryMeta) delete eggCfg.blockedEntryMeta[eid];
        eggClearAllBags(); saveEggCfg(); renderEggTab();
      });
    });
    pane.querySelector('#fg_egg_unban_all_entries')?.addEventListener('click', () => {
      eggCfg.blockedEntryIds = [];
      eggCfg.blockedEntryMeta = {};
      eggClearAllBags(); saveEggCfg(); renderEggTab();
    });
    pane.querySelectorAll('.fg-egg-unban-path').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.pid, pName = btn.dataset.path;
        eggCfg.packBlockedPaths[pid] = (eggCfg.packBlockedPaths[pid] || []).filter((x) => x !== pName);
        eggClearAllBags(); saveEggCfg(); renderEggTab();
      });
    });
    pane.querySelector('#fg_egg_unban_all_paths')?.addEventListener('click', () => {
      for (const pid of Object.keys(eggCfg.packBlockedPaths || {})) {
        eggCfg.packBlockedPaths[pid] = (eggCfg.packBlockedPaths[pid] || []).filter((p) => eggIsRefOnlyPath(p));
      }
      eggClearAllBags(); saveEggCfg(); renderEggTab();
    });
    pane.querySelector('#fg_egg_guide_reset')?.addEventListener('click', async () => {
      eggCfg.guidePrompt = DEFAULT_EGG_GUIDE; saveEggCfg();
      if (eggCfg.enabled) { try { await runSync(true, '恢复默认引导语'); } catch {} }
      renderEggTab();
    });
    pane.querySelector('#fg_egg_guide_save')?.addEventListener('click', async () => {
      const val = (pane.querySelector('#fg_egg_guide_input')?.value || '').trim();
      eggCfg.guidePrompt = val || DEFAULT_EGG_GUIDE; saveEggCfg();
      if (eggCfg.enabled) { try { await runSync(true, '更新彩蛋引导语'); } catch {} }
      try { if (topWin.toastr) topWin.toastr.success('已保存彩蛋引导语'); } catch {}
      renderEggTab();
    });

    // 导入、云端拉取、体检净化、删包、清库
    const fInput = pane.querySelector('#fg_egg_file_input');
    const stEl = pane.querySelector('#fg_egg_status');
    const topStEl = pane.querySelector('#fg_egg_top_status');
    const setEggStatus = (msg) => {
      eggLastStatusMsg = String(msg || '');
      if (stEl) stEl.textContent = eggLastStatusMsg;
      if (topStEl) {
        topStEl.textContent = eggLastStatusMsg;
        topStEl.style.display = eggLastStatusMsg ? 'block' : 'none';
      }
    };
    fInput?.addEventListener('change', async () => {
      const files = Array.from(fInput.files || []);
      if (!files.length) return;
      try {
        for (const f of files) {
          setEggStatus(`⏳ 正在解析并分片：${f.name}...`);
          try {
            const mf = await eggImportFile(f);
            const okMsg = `✅ 已导入 ${mf.name}（${mf.count} 条 / ${(mf.shards || []).length} 片）`;
            setEggStatus(okMsg);
            try { if (topWin.toastr) topWin.toastr.success(okMsg); } catch {}
          } catch (err) {
            const errMsg = `❌ 导入失败（${f.name}）：${err && err.message ? err.message : err}`;
            setEggStatus(errMsg);
            try { if (topWin.toastr) topWin.toastr.error(errMsg); } catch {}
          }
        }
        try { if (!eggActiveCurrent) eggActiveCurrent = await eggRollOne(); } catch {}
      } finally {
        try { fInput.value = ''; } catch {}
      }
      renderEggTab();
    });
    pane.querySelector('#fg_egg_cloud_url')?.addEventListener('change', (ev) => { eggCfg.cloudManifestUrl = ev.target.value.trim(); saveEggCfg(); });
    const runCloudSync = async (u) => {
      const targetUrl = String(u || eggCfg.cloudManifestUrl || '').trim();
      if (!targetUrl) return setEggStatus('❌ 请先填写云端清单 URL');
      eggCfg.cloudManifestUrl = targetUrl; saveEggCfg();
      setEggStatus('⏳ 正在连接云端彩蛋仓库...');
      try {
        const mf = await eggImportFromCloudUrl(targetUrl, (msg) => setEggStatus(msg));
        eggCloudUpdateInfo = null;
        eggCfg.lastCloudCheckAt = Date.now();
        saveEggCfg();
        setEggStatus(`✅ 云端同步完成：${mf.name}（${mf.count} 条）`);
        if (!eggActiveCurrent) eggActiveCurrent = await eggRollOne();
        renderEggTab();
      } catch (err) { setEggStatus(`❌ 云端同步失败：${err && err.message ? err.message : err}`); }
    };
    pane.querySelector('#fg_egg_cloud_pull')?.addEventListener('click', () => runCloudSync(pane.querySelector('#fg_egg_cloud_url')?.value));
    pane.querySelector('#fg_egg_cloud_quick_pull')?.addEventListener('click', () => runCloudSync(eggCloudUpdateInfo && eggCloudUpdateInfo.url));
    pane.querySelector('#fg_egg_cloud_index_btn')?.addEventListener('click', async () => {
      setEggStatus('⏳ 正在读取云端总包目录 index.json...');
      try {
        const list = await eggFetchCloudIndex();
        setEggStatus(list.length ? `✅ 已获取云端目录（共 ${list.length} 个彩蛋包）` : '⚠️ 云端总目录为空');
        renderEggTab();
      } catch (err) {
        setEggStatus(`❌ 读取云端目录失败：${err && err.message ? err.message : err}`);
      }
    });
    pane.querySelectorAll('.fg-egg-idx-pull').forEach((btn) => {
      btn.addEventListener('click', () => runCloudSync(btn.getAttribute('data-murl') || ''));
    });
    if (eggCfg.cloudManifestUrl) { setTimeout(() => { eggCheckCloudUpdate(false); }, 150); }
    pane.querySelector('#fg_egg_purify_all')?.addEventListener('click', async () => {
      if (stEl) stEl.textContent = '正在体检净化...';
      try {
        const res = await eggPurifyAllStoredPacks();
        if (stEl) stEl.textContent = `✅ 体检完成（${res.totalPacks} 包）：清理修复 ${res.totalFixed} 处，移除 ${res.totalDropped} 坏条`;
        renderEggTab();
      } catch (err) { if (stEl) stEl.textContent = `❌ 体检失败：${err.message || err}`; }
    });
    const handleClearAllEggs = async () => {
      if (stEl) stEl.textContent = '正在彻底清空彩蛋库与历史缓存...';
      await eggIdbClearAll();
      try { await runSync(true, '彻底清空彩蛋库'); } catch {}
      try { if (topWin.toastr && typeof topWin.toastr.success === 'function') topWin.toastr.success('已彻底清空全部彩蛋包与旧缓存'); } catch {}
      await renderEggTab();
      const stAfter = topDoc.getElementById('fg_egg_status');
      if (stAfter) stAfter.textContent = '✅ 已彻底清空全部彩蛋库与历史残留，可重新导入干净分片包。';
    };
    pane.querySelector('#fg_egg_clear_all')?.addEventListener('click', handleClearAllEggs);
    pane.querySelector('#fg_egg_clear_top')?.addEventListener('click', handleClearAllEggs);
    pane.querySelector('#fg_egg_del_cur_pack')?.addEventListener('click', async () => {
      if (!activeMf) return;
      await eggIdbDeletePack(activeMf.packId);
      try { await runSync(true, '删除当前彩蛋包'); } catch {}
      await renderEggTab();
    });
    pane.querySelectorAll('.fg-egg-pack-toggle').forEach((chk) => {
      chk.addEventListener('change', () => { eggCfg.packEnabled[chk.dataset.pid] = chk.checked; eggClearAllBags(); saveEggCfg(); });
    });
    pane.querySelectorAll('.fg-egg-del-pack').forEach((btn) => {
      btn.addEventListener('click', async () => { await eggIdbDeletePack(btn.dataset.pid); renderEggTab(); });
    });
    } catch (fatalErr) {
      const msg = fatalErr && fatalErr.message ? fatalErr.message : String(fatalErr);
      pane.innerHTML = `
        <div class="fg-egg-card" style="border-color:#fecaca;background:#fef2f2;">
          <div style="font-size:13px;font-weight:700;color:#b91c1c;margin-bottom:6px;">⚠️ 彩蛋页渲染遇到异常（已拦截防白屏）</div>
          <div style="font-size:11.5px;color:#7f1d1d;word-break:break-all;margin-bottom:10px;">${escapeHtml(msg)}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="fg-egg-subtle-btn" id="fg_egg_fatal_retry">🔄 重试加载</button>
            <button type="button" class="fg-egg-subtle-btn" id="fg_egg_fatal_reset" style="color:#dc2626 !important;">🗑️ 重置彩蛋库并恢复</button>
          </div>
        </div>`;
      pane.querySelector('#fg_egg_fatal_retry')?.addEventListener('click', () => { eggDbPromise = null; eggManifestsCache = null; renderEggTab(); });
      pane.querySelector('#fg_egg_fatal_reset')?.addEventListener('click', async () => { await eggIdbClearAll(); renderEggTab(); });
    }
  }
  function renderWorkChips(pageOnly = false) {
    const __rwT0 = performance.now();
    const modal = topDoc.getElementById(MODAL_ID);
    if (!modal) return;

    if (!pageOnly) {
      const clearBtn = modal.querySelector('#fg_scope_clear');
      if (clearBtn) clearBtn.style.display = cfg.scopeWorks.length > 0 ? 'inline-block' : 'none';

      // 动态刷新年代/具体年份下拉项（带每年的作品数量）
      const eraSel = modal.querySelector('#fg_work_era');
      if (eraSel && eraSel.getAttribute('data-ver') !== String(indexVersion)) {
        eraSel.setAttribute('data-ver', String(indexVersion));
        const yrCounts = new Map();
        const eraCounts = { '2020s': 0, '2010s': 0, '2000s': 0, '1990s': 0, 'pre1990': 0, 'unknown': 0 };
        for (let i = 0; i < workCatalog.length; i++) {
          const w = workCatalog[i];
          eraCounts[w.era] = (eraCounts[w.era] || 0) + 1;
          if (w.year && w.year >= 1900) yrCounts.set(w.year, (yrCounts.get(w.year) || 0) + 1);
        }
        const sortedYears = Array.from(yrCounts.entries()).sort((a, b) => b[0] - a[0]);
        const eraOpts = [
          `<option value="all">全部年代</option>`,
          `<optgroup label="按年代段">`,
          `<option value="2020s">2020s (2020+) · ${eraCounts['2020s']}部</option>`,
          `<option value="2010s">2010s (2010-19) · ${eraCounts['2010s']}部</option>`,
          `<option value="2000s">2000s (2000-09) · ${eraCounts['2000s']}部</option>`,
          `<option value="1990s">90年代 (1990-99) · ${eraCounts['1990s']}部</option>`,
          `<option value="pre1990">80年代及更早 · ${eraCounts['pre1990']}部</option>`,
          `<option value="unknown">待补年份 · ${eraCounts['unknown']}部</option>`,
          `</optgroup>`,
        ];
        if (sortedYears.length > 0) {
          eraOpts.push(`<optgroup label="按具体年份">`);
          for (let y = 0; y < sortedYears.length; y++) {
            const [yr, cnt] = sortedYears[y];
            eraOpts.push(`<option value="y:${yr}">${yr}年 · ${cnt}部</option>`);
          }
          eraOpts.push(`</optgroup>`);
        }
        eraSel.innerHTML = eraOpts.join('');
        eraSel.value = selectedEra;
        if (eraSel.value !== selectedEra) { selectedEra = 'all'; eraSel.value = 'all'; }
      }

      // 1) 4等分大类栏：全部 / 游戏 / 动漫 / 其他（永不折行）
      const catBar = modal.querySelector('#fg_cat_bar');
      if (catBar) {
        const cc = catCountsCache;
        const cats = [
          ['all', '全部', cc.all],
          ['game', '游戏', cc.game],
          ['acg', '动漫', cc.acg],
          ['other', '其他', cc.other],
        ];
        const catFrag = topDoc.createDocumentFragment();
        for (const [ck, lb, ct] of cats) {
          const btn = topDoc.createElement('button');
          btn.type = 'button';
          btn.className = `fg-cat-btn${selectedCat === ck ? ' sel' : ''}`;
          btn.innerHTML = `<span class="fg-cat-lb">${lb}</span><span class="fg-cat-ct">${ct}</span>`;
          btn.addEventListener('click', () => {
            selectedCat = ck;
            selectedSub = 'all';
            selectedWorkTag = '';
            selectedFranchiseId = '';
            workPage = 1;
            charPage = 1;
            renderWorkChips(false);
            renderCharList();
          });
          catFrag.appendChild(btn);
        }
        catBar.innerHTML = '';
        catBar.appendChild(catFrag);
      }

      // 2) 横滑子风格细条
      const subBar = modal.querySelector('#fg_sub_bar');
      if (subBar) {
        if (selectedCat === 'all') {
          subBar.style.display = 'none';
          subBar.innerHTML = '';
        } else {
          subBar.style.display = 'flex';
          const subMap = new Map();
          for (let i = 0; i < workCatalog.length; i++) {
            const w = workCatalog[i];
            if (w.cat === selectedCat) subMap.set(w.sub, (subMap.get(w.sub) || 0) + 1);
          }
          const totalSubCnt = Array.from(subMap.values()).reduce((a, b) => a + b, 0);
          const subs = [['all', '全部细类', totalSubCnt], ...Array.from(subMap.entries()).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, k, v])];
          const subFrag = topDoc.createDocumentFragment();
          for (const [sk, label, cnt] of subs) {
            const s = topDoc.createElement('button');
            s.type = 'button';
            s.className = `fg-sub-pill${selectedSub === sk ? ' sel' : ''}`;
            s.title = `${label}（${cnt} 部）`;
            s.innerHTML = `<span class="fg-sub-name">${escapeHtml(label)}</span><span class="fg-sub-cnt">${cnt}</span>`;
            s.addEventListener('click', () => {
              selectedSub = sk;
              selectedWorkTag = '';
              selectedFranchiseId = '';
              workPage = 1;
              charPage = 1;
              renderWorkChips(false);
              renderCharList();
            });
            subFrag.appendChild(s);
          }
          subBar.innerHTML = '';
          subBar.appendChild(subFrag);
        }
      }
    }

    // 3) 2列整齐作品卡片网格（支持「大系列 → 小作品 → 角色」三层目录 + 单次 innerHTML 委托，120Hz 零掉帧）
    const q = (modal.querySelector('#fg_work_search').value || '').trim().toLowerCase();
    const filtered = getFilteredSortedWorks(q);
    const fBar = modal.querySelector('#fg_franchise_bar');
    const fTitle = modal.querySelector('#fg_franchise_title');

    const dispCacheKey = `${selectedCat}|${selectedSub}|${selectedRegion}|${selectedEra}|${workSortMode}|${q}|${selectedFranchiseId}|${workSeriesTab}`;
    let displayItems;
    if (dispCacheKey === workDisplayCacheKey) {
      displayItems = workDisplayCacheItems;
    } else {
      displayItems = [];
      if (q) {
        if (fBar) fBar.style.display = 'none';
        for (let i = 0; i < filtered.length; i++) displayItems.push({ type: 'work', w: filtered[i] });
      } else if (selectedFranchiseId) {
        const rule = FRANCHISE_RULES.find((r) => r.id === selectedFranchiseId);
        const subWorks = filtered.filter((w) => w.franchiseId === selectedFranchiseId);
        if (subWorks.length === 0) {
          selectedFranchiseId = '';
          if (fBar) fBar.style.display = 'none';
          for (let i = 0; i < filtered.length; i++) displayItems.push({ type: 'work', w: filtered[i] });
        } else {
          if (fBar) fBar.style.display = 'flex';
          if (fTitle) fTitle.textContent = `📁 ${rule ? rule.label : selectedFranchiseId}（${subWorks.length} 部小作品）`;
          for (let i = 0; i < subWorks.length; i++) displayItems.push({ type: 'work', w: subWorks[i] });
        }
      } else {
        if (fBar) fBar.style.display = 'none';
        const fMap = new Map();
        for (let i = 0; i < filtered.length; i++) {
          const w = filtered[i];
          if (w.franchiseId) {
            let g = fMap.get(w.franchiseId);
            if (!g) {
              g = { id: w.franchiseId, label: w.franchiseLabel, works: [], totalChars: 0, maxYear: 0, sub: w.sub };
              fMap.set(w.franchiseId, g);
            }
            g.works.push(w);
            g.totalChars += w.count;
            if (w.year && w.year > g.maxYear) g.maxYear = w.year;
          }
        }
        const emittedF = new Set();
        const seriesItems = [];
        const standaloneItems = [];
        for (let i = 0; i < filtered.length; i++) {
          const w = filtered[i];
          if (w.franchiseId) {
            const g = fMap.get(w.franchiseId);
            if (g && g.works.length >= 2) {
              if (!emittedF.has(w.franchiseId)) {
                emittedF.add(w.franchiseId);
                seriesItems.push({ type: 'franchise', g });
              }
              continue;
            }
          }
          standaloneItems.push({ type: 'work', w });
        }
        // 更新双端分段条精确计数（不破坏搜索穿透）
        modal.querySelectorAll('[data-wv-cnt="standalone"]').forEach((el) => { el.textContent = String(standaloneItems.length); });
        modal.querySelectorAll('[data-wv-cnt="series"]').forEach((el) => { el.textContent = String(seriesItems.length); });
        // 若当前分栏为空而另一分栏有内容（例如某筛选下无系列），仍保留用户选择并显示友好提示
        displayItems = workSeriesTab === 'series' ? seriesItems : standaloneItems;
      }
      workDisplayCacheKey = dispCacheKey;
      workDisplayCacheItems = displayItems;
    }

    const totalPages = Math.max(1, Math.ceil(displayItems.length / WORK_PAGE_SIZE));
    if (workPage > totalPages) workPage = totalPages;
    if (workPage < 1) workPage = 1;

    const hd = modal.querySelector('#fg_work_header');
    if (hd) {
      hd.textContent = selectedFranchiseId && !q
        ? `系列作品（${displayItems.length} 部）`
        : `全作品目录（${filtered.length.toLocaleString()} 部）`;
    }

    const box = modal.querySelector('#fg_work_chips');
    if (!box) return;

    if (!box.getAttribute('data-fg-delegated')) {
      box.setAttribute('data-fg-delegated', '1');
      box.addEventListener('click', (ev) => {
        const card = ev.target && ev.target.closest ? ev.target.closest('.fg-work-card') : null;
        if (!card) return;
        const fid = card.getAttribute('data-franchise');
        if (fid) {
          if (workScopeBatchMode) {
            const fItem = lastDisplayedWorkItems.find((x) => x.type === 'franchise' && x.g && x.g.id === fid);
            if (fItem && fItem.g && Array.isArray(fItem.g.works)) {
              const allSel = fItem.g.works.every((w) => workScopeSelTags.has(w.wtag));
              for (const w of fItem.g.works) {
                if (allSel) workScopeSelTags.delete(w.wtag);
                else workScopeSelTags.add(w.wtag);
              }
              renderWorkChips(false);
              return;
            }
          }
          selectedFranchiseId = fid;
          workPage = 1;
          renderWorkChips(false);
          box.scrollTop = 0;
          return;
        }
        const wt = card.getAttribute('data-wtag');
        if (!wt) return;
        if (workScopeBatchMode) {
          if (workScopeSelTags.has(wt)) workScopeSelTags.delete(wt);
          else workScopeSelTags.add(wt);
          renderWorkChips(false);
          return;
        }
        selectedWorkTag = wt; selectedFacetIdx = 0; selectedFacetGroup = 'all'; expandedPersonaKeys.clear();
        worksViewMode = 'chars';
        charPage = 1;
        const dirCard = modal.querySelector('#fg_works_dir_card');
        const charCard = modal.querySelector('#fg_works_char_card');
        if (dirCard) dirCard.style.display = 'none';
        if (charCard) charCard.style.display = 'block';
        renderCharList();
      });
    }

    // 同步双端分段按钮高亮与搜索穿透态
    modal.querySelectorAll('.fg-work-view-seg').forEach((seg) => {
      seg.classList.toggle('is-searching', Boolean(q));
      seg.querySelectorAll('.fg-wv-btn').forEach((b) => {
        b.classList.toggle('active', !q && b.dataset.wv === workSeriesTab);
      });
    });
    const slice = displayItems.slice((workPage - 1) * WORK_PAGE_SIZE, workPage * WORK_PAGE_SIZE);
    lastDisplayedWorkItems = slice;
    const batchBtn = modal.querySelector('#fg_work_scope_batch_btn');
    if (batchBtn) {
      batchBtn.textContent = workScopeBatchMode ? '✓ 退出多选' : '多选仅扫';
      batchBtn.className = workScopeBatchMode ? 'fg-btn sm green' : 'fg-btn sm sec';
    }
    const batchBar = modal.querySelector('#fg_work_scope_batch_bar');
    if (batchBar) batchBar.style.display = workScopeBatchMode ? 'flex' : 'none';
    const batchInfo = modal.querySelector('#fg_work_scope_batch_info');
    if (batchInfo) batchInfo.textContent = `已勾选 ${workScopeSelTags.size} 部（当前仅扫列表 ${cfg.scopeWorks.length} 部 · 支持跨页/点系列整组勾选）`;

    if (slice.length === 0) {
      box.innerHTML = '<div class="fg-muted" style="grid-column:1/-1;padding:12px 0;text-align:center;">没有匹配的作品</div>';
    } else {
      const scopeSet = cfg.scopeWorks.length > 0 ? new Set(cfg.scopeWorks) : null;
      const htmlParts = new Array(slice.length);
      for (let i = 0; i < slice.length; i++) {
        const item = slice[i];
        if (item.type === 'franchise') {
          const g = item.g;
          const fSelCnt = workScopeBatchMode ? g.works.filter((w) => workScopeSelTags.has(w.wtag)).length : 0;
          const fScopedCnt = scopeSet ? g.works.filter((w) => scopeSet.has(w.wtag)).length : 0;
          const fMark = workScopeBatchMode ? (fSelCnt === g.works.length ? '☑ ' : (fSelCnt > 0 ? '▣ ' : '☐ ')) : (fScopedCnt > 0 ? '● ' : '');
          const metaStr = `系列 · ${g.works.length}部`;
          htmlParts[i] = `<button type="button" class="fg-work-card fg-franchise-card fg-work-series${workScopeBatchMode && fSelCnt > 0 ? ' sel' : ''}" data-franchise="${escapeHtml(g.id)}" title="${escapeHtml(`${g.label} · ${workScopeBatchMode ? '点击整组勾选/取消' : '点击展开'} ${g.works.length} 部小作品`)}"><div class="fg-wc-main"><div class="fg-wc-name">${fMark}${escapeHtml(g.label)}</div><div class="fg-wc-en fg-wc-series-sub">系列合集 · 含 ${g.works.length} 部作品</div></div><div class="fg-wc-meta"><span class="fg-wc-cnt">${workScopeBatchMode ? `${fSelCnt}/${g.works.length}` : `${g.totalChars}人 ›`}</span><span class="fg-wc-yr fg-wc-series-meta">${escapeHtml(metaStr)}</span></div></button>`;
        } else {
          const w = item.w;
          const isScoped = scopeSet ? scopeSet.has(w.wtag) : false;
          const isPicked = workScopeBatchMode && workScopeSelTags.has(w.wtag);
          const subShort = (w.sub || '').split('/')[0].trim();
          const metaLeft = w.year ? String(w.year) : (subShort || '综合');
          const enPretty = String(w.wtag || '')
            .replace(/_/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/(^|[\s:\-\/\(])([a-z])/g, (_, p, c) => p + c.toUpperCase());
          const showEn = enPretty && enPretty.toLowerCase() !== String(w.cnLabel || '').trim().toLowerCase();
          const titleAttr = escapeHtml(`${w.cnLabel}${showEn ? ` / ${enPretty}` : ''} · ${w.sub}${w.year ? ` · ${w.year}年` : ''}`);
          const prefixMark = workScopeBatchMode ? (isPicked ? '☑ ' : '☐ ') : (isScoped ? '● ' : '');
          htmlParts[i] = `<button type="button" class="fg-work-card${(workScopeBatchMode ? isPicked : selectedWorkTag === w.wtag) ? ' sel' : ''}" data-wtag="${escapeHtml(w.wtag)}" title="${titleAttr}"><div class="fg-wc-main"><div class="fg-wc-name">${prefixMark}${escapeHtml(w.cnLabel)}</div>${showEn ? `<div class="fg-wc-en">${escapeHtml(enPretty)}</div>` : ''}</div><div class="fg-wc-meta"><span class="fg-wc-cnt">${w.count}人</span><span class="fg-wc-yr">${escapeHtml(metaLeft)}</span></div></button>`;
        }
      }
      box.innerHTML = htmlParts.join('');
    }
    if (pageOnly) box.scrollTop = 0;

    const pageInfo = modal.querySelector('#fg_work_page_info');
    if (pageInfo) pageInfo.textContent = `${workPage} / ${totalPages} 页`;
    const prevBtn = modal.querySelector('#fg_work_prev');
    const nextBtn = modal.querySelector('#fg_work_next');
    if (prevBtn) prevBtn.disabled = workPage <= 1;
    if (nextBtn) nextBtn.disabled = workPage >= totalPages;
    const __rwCost = Number((performance.now() - __rwT0).toFixed(2));
    if (pageOnly) perfStats.lastWorkPageMs = __rwCost; else perfStats.lastWorkRenderMs = __rwCost;
  }

  function renderCharList(preserveScroll = false) {
    const __rcT0 = performance.now();
    const modal = topDoc.getElementById(MODAL_ID);
    if (!modal) return;
    const titleEl = modal.querySelector('#fg_char_scope_title');
    const scopeBtn = modal.querySelector('#fg_toggle_scope_btn');
    const box = modal.querySelector('#fg_char_list');
    if (!box) return;

    const q = (modal.querySelector('#fg_char_search').value || '').trim().toLowerCase();
    const wObj = selectedWorkTag ? workByTag.get(selectedWorkTag) : null;

    if (wObj) {
      titleEl.textContent = `${wObj.cnLabel}（${wObj.count} 人）`;
      scopeBtn.style.display = 'inline-block';
      const scoped = cfg.scopeWorks.includes(wObj.wtag);
      scopeBtn.textContent = scoped
        ? `✓ 已在仅扫列表（共${cfg.scopeWorks.length}部·点此移出）`
        : (cfg.scopeWorks.length > 0 ? `＋ 加入仅扫列表（已选${cfg.scopeWorks.length}部）` : '＋ 加入仅扫列表（可多选）');
      scopeBtn.className = scoped ? 'fg-btn sm green' : 'fg-btn sm sec';
    } else {
      titleEl.textContent = '全部作品角色（搜名字点「手动中转」）';
      scopeBtn.style.display = 'none';
    }

    if (records.length === 0) {
      const emptyPager = modal.querySelector('#fg_char_pager');
      if (emptyPager) emptyPager.style.display = 'none';
      box.innerHTML = '<div class="fg-muted">尚未导入数据包，请先到「词库设置」导入。</div>';
      return;
    }

    const pager = modal.querySelector('#fg_char_pager');
    const gNeed = selectedCharGender !== 'all' ? Number(selectedCharGender) : 0;
    const hNeed = selectedCharHair || 0;
    const eNeed = selectedCharEye || 0;
    const minPostsNeed = Math.max(0, Number(selectedCharMinPosts) || 0);
    const hasHeatFilter = Boolean(minPostsNeed > 0 || selectedCharSort !== 'default');
    const hasTraitFilter = Boolean(gNeed || hNeed || eNeed || hasHeatFilter);
    const psPill = modal.querySelector('#fg_posts_updated_pill');
    if (psPill) {
      psPill.textContent = postsStatsMeta.updatedAt
        ? `热度快照：${postsStatsMeta.updatedAt}（每${postsStatsMeta.updateCadenceDays || 14}天同步）`
        : (recordPosts.length > 0 ? '热度已加载' : '同步 v4.7.0+ 后启用D站热度');
    }
    const matchTrait = (idx) => {
      if (!hasTraitFilter) return true;
      const m = recordTraits[idx] || 0;
      if (gNeed && (m & 3) !== gNeed) return false;
      if (hNeed && (m & hNeed) === 0) return false;
      if (eNeed && (m & eNeed) === 0) return false;
      if (minPostsNeed > 0 && (recordPosts[idx] || 0) < minPostsNeed) return false;
      return true;
    };
    const matchRecDirect = (idx, qLower) => {
      const r = records[idx];
      if (!r) return false;
      if (r[0] && String(r[0]).toLowerCase().includes(qLower)) return true;
      const ks = r[1];
      if (Array.isArray(ks)) {
        for (let j = 0; j < ks.length; j++) {
          if (ks[j] && String(ks[j]).toLowerCase().includes(qLower)) return true;
        }
      }
      return false;
    };
    const taxBar = modal.querySelector('#fg_taxonomy_bar');
    const foldBtn = modal.querySelector('#fg_fold_skins_btn');
    const pool = wObj ? wObj.indices : null;
    const compiledTax = (wObj && pool) ? getCompiledWorkTaxonomy(wObj.wtag, pool) : null;
    let activeFacetSet = null;
    if (taxBar) {
      if (compiledTax && compiledTax.facets.length > 0) {
        if (selectedFacetIdx >= compiledTax.facets.length) selectedFacetIdx = 0;
        const curFacet = compiledTax.facets[selectedFacetIdx];
        if (selectedFacetGroup !== 'all') {
          const gObj = curFacet.groups.find((g) => g.name === selectedFacetGroup);
          if (gObj) activeFacetSet = gObj.set;
          else selectedFacetGroup = 'all';
        }
        const barParts = [];
        if (compiledTax.facets.length > 1) {
          const nextIdx = (selectedFacetIdx + 1) % compiledTax.facets.length;
          barParts.push(`<button type="button" class="fg-tax-dim" data-tax-dim="${nextIdx}" title="点击切换细分维度">${escapeHtml(curFacet.name)} ⇄</button>`);
        } else {
          barParts.push(`<span style="font-size:11px;font-weight:700;color:var(--fg-muted);flex-shrink:0;">${escapeHtml(curFacet.name)}:</span>`);
        }
        barParts.push(`<button type="button" class="fg-tax-pill${selectedFacetGroup === 'all' ? ' active' : ''}" data-tax-group="all">全部 (${pool.length})</button>`);
        for (let gi = 0; gi < curFacet.groups.length; gi++) {
          const g = curFacet.groups[gi];
          barParts.push(`<button type="button" class="fg-tax-pill${selectedFacetGroup === g.name ? ' active' : ''}" data-tax-group="${escapeHtml(g.name)}">${escapeHtml(g.name)} · ${g.count}</button>`);
        }
        taxBar.innerHTML = barParts.join('');
        taxBar.style.display = 'flex';
      } else {
        taxBar.style.display = 'none';
        taxBar.innerHTML = '';
      }
    }
    const mySearchSeq = ++charSearchSeq;
    let allFound;
    if (pool) {
      if (!q && !hasTraitFilter && !activeFacetSet) {
        allFound = pool;
      } else {
        allFound = [];
        for (let p = 0; p < pool.length; p++) {
          const idx = pool[p];
          if (activeFacetSet && !activeFacetSet.has(idx)) continue;
          if ((!q || matchRecDirect(idx, q)) && matchTrait(idx)) allFound.push(idx);
        }
      }
    } else if (q) {
      if (scanWorker && scanWorkerReady && !arguments[1]) {
        searchCharsInWorkerAsync(q, 360, gNeed, hNeed, eNeed).then((workerIdxList) => {
          if (isDestroyed || mySearchSeq !== charSearchSeq) return;
          if (Array.isArray(workerIdxList)) {
            renderCharList(preserveScroll, workerIdxList.slice(0, 360));
          } else {
            renderCharList(preserveScroll, '__fallback__');
          }
        });
        return;
      }
      if (Array.isArray(arguments[1])) {
        allFound = arguments[1];
      } else {
        ensureSearchHaystack();
        allFound = [];
        const seen = new Set();
        if (q.length >= 2) {
          const bucket = bigramMap.get(q.slice(0, 2));
          if (bucket) {
            for (let b = 0; b < bucket.length && allFound.length < 360; b++) {
              const idx = bucket[b];
              if (searchHaystack[idx] && searchHaystack[idx].includes(q) && matchTrait(idx)) {
                seen.add(idx);
                allFound.push(idx);
              }
            }
          }
        }
        if (allFound.length < 180) {
          for (let i = 0; i < searchHaystack.length && allFound.length < 360; i++) {
            if (!seen.has(i) && searchHaystack[i].includes(q) && matchTrait(i)) allFound.push(i);
          }
        }
      }
    } else if (hasTraitFilter) {
      allFound = [];
      for (let i = 0; i < records.length; i++) {
        if (matchTrait(i)) allFound.push(i);
      }
    } else {
      if (pager) pager.style.display = 'none';
      box.innerHTML = '<div class="fg-muted">点上方任意作品胶囊可分页浏览该作品全部角色，或在上方输入框搜角色名 / 按性别发色瞳色组合筛选。</div>';
      return;
    }

    if (allFound.length === 0) {
      if (pager) pager.style.display = 'none';
      box.innerHTML = '<div class="fg-muted">未找到匹配角色</div>';
      return;
    }

    if (selectedCharSort === 'posts_desc' && recordPosts.length > 0) {
      allFound.sort((a, b) => (recordPosts[b] || 0) - (recordPosts[a] || 0) || a - b);
    } else if (selectedCharSort === 'posts_asc' && recordPosts.length > 0) {
      allFound.sort((a, b) => (recordPosts[a] || 0) - (recordPosts[b] || 0) || a - b);
    }
    const canFold = Boolean(wObj || allFound.length <= 3000);
    if (foldBtn) {
      foldBtn.style.display = canFold ? 'inline-block' : 'none';
      foldBtn.textContent = foldSkinsMode ? '已折叠皮肤' : '折叠皮肤';
      foldBtn.className = foldSkinsMode ? 'fg-btn sm green' : 'fg-btn sm sec';
    }
    const useFold = Boolean(canFold && foldSkinsMode);
    let displayGroups = null;
    if (useFold) {
      let listHash = 2166136261;
      for (let hi = 0; hi < allFound.length; hi++) {
        listHash = Math.imul(listHash ^ allFound[hi], 16777619) >>> 0;
      }
      const fKey = `${indexVersion}|${wObj ? wObj.wtag : ''}|${q}|${gNeed}|${hNeed}|${eNeed}|${minPostsNeed}|${selectedCharSort}|${selectedFacetIdx}|${selectedFacetGroup}|${allFound.length}|${listHash}`;
      if (charFoldCacheKey === fKey && Array.isArray(charFoldCacheGroups)) {
        displayGroups = charFoldCacheGroups;
      } else {
        displayGroups = foldCharIndices(allFound, wObj ? wObj.wtag : '', compiledTax);
        charFoldCacheKey = fKey;
        charFoldCacheGroups = displayGroups;
      }
    }
    if (useFold && Array.isArray(displayGroups) && recordPosts.length > 0 && (selectedCharSort === 'posts_desc' || selectedCharSort === 'posts_asc')) {
      const grpScore = (g) => {
        let mx = 0;
        for (let gi = 0; gi < g.indices.length; gi++) {
          const v = recordPosts[g.indices[gi]] || 0;
          if (v > mx) mx = v;
        }
        return mx;
      };
      displayGroups = displayGroups.slice().sort((a, b) => {
        const sa = grpScore(a), sb = grpScore(b);
        return selectedCharSort === 'posts_desc' ? (sb - sa || a.indices[0] - b.indices[0]) : (sa - sb || a.indices[0] - b.indices[0]);
      });
    }
    lastCharDisplayGroups = useFold && Array.isArray(displayGroups) ? displayGroups : [];
    const displayTotal = useFold ? displayGroups.length : allFound.length;

    const totalCharPages = Math.max(1, Math.ceil(displayTotal / CHAR_PAGE_SIZE));
    if (charPage > totalCharPages) charPage = totalCharPages;
    if (charPage < 1) charPage = 1;
    const startIdx = (charPage - 1) * CHAR_PAGE_SIZE;
    const endIdx = Math.min(displayTotal, startIdx + CHAR_PAGE_SIZE);

    if (pager) {
      pager.style.display = totalCharPages > 1 ? 'flex' : 'none';
      const cInfo = modal.querySelector('#fg_char_page_info');
      if (cInfo) {
        cInfo.textContent = useFold && displayTotal !== allFound.length
          ? `${charPage} / ${totalCharPages} 页 · ${displayTotal}人(${allFound.length}形态)`
          : `${charPage} / ${totalCharPages} 页 · ${allFound.length}人`;
      }
      const cp = modal.querySelector('#fg_char_prev');
      const cn = modal.querySelector('#fg_char_next');
      if (cp) cp.disabled = charPage <= 1;
      if (cn) cn.disabled = charPage >= totalCharPages;
    }

    // 单一事件委托：支持皮肤折叠展开、触发词按需构建与手动中转防抖写入
    if (!box.getAttribute('data-fg-char-delegated')) {
      box.setAttribute('data-fg-char-delegated', '1');
      box.addEventListener('click', (ev) => {
        const foldToggle = ev.target && ev.target.closest ? ev.target.closest('button[data-persona-key]') : null;
        if (foldToggle) {
          const pk = foldToggle.getAttribute('data-persona-key');
          if (pk && typeof openVariantSheetByKey === 'function') {
            openVariantSheetByKey(pk);
          }
          return;
        }
        const btn = ev.target && ev.target.closest ? ev.target.closest('button[data-act]') : null;
        if (!btn) return;
        const wrap = btn.closest('.fg-item-wrap');
        const idx = Number(btn.getAttribute('data-idx'));
        if (!Number.isFinite(idx) || !records[idx]) return;
        const act = btn.getAttribute('data-act');
        if (act === 'edit') {
          if (typeof openDiyEditor === 'function') openDiyEditor(idx);
          return;
        }
        if (act === 'danbooru') {
          ev.preventDefault();
          ev.stopPropagation();
          const recObj = records[idx];
          const oldTxt = btn.textContent;
          const go = (t) => {
            btn.textContent = oldTxt;
            const url = buildDanbooruTagUrl(t);
            if (!url) { showToast('未找到该角色的英文 Danbooru Tag', true); return; }
            if (isDanbooruWarnSkipped()) {
              openExternalDanbooruUrl(url);
            } else {
              openDanbooruConfirmDialog(url, t);
            }
          };
          try {
            const cachedContent = (contentCache && contentCache.get(idx)) || recObj[3] || '';
            const tag = extractDanbooruCharTag(recObj[0], recObj[1], cachedContent);
            if (tag) { go(tag); return; }
            btn.textContent = '读取中...';
            fetchCharContentsByIndices([idx]).then((cm) => {
              const c = (cm && typeof cm.get === 'function' ? cm.get(idx) : '') || '';
              go(extractDanbooruCharTag(recObj[0], recObj[1], c));
            }).catch((err) => {
              btn.textContent = oldTxt;
              showToast('读取角色 Tag 失败：' + (err && err.message ? err.message : err), true);
            });
          } catch (err) {
            btn.textContent = oldTxt;
            showToast('打开 D站失败：' + (err && err.message ? err.message : err), true);
          }
          return;
        }
        if (act === 'detail') {
          const drawer = wrap ? wrap.querySelector('.fg-kw-drawer') : null;
          if (!drawer) return;
          const isOpen = drawer.style.display !== 'none';
          if (isOpen) {
            drawer.style.display = 'none';
            btn.textContent = '触发词';
          } else {
            if (!drawer.getAttribute('data-loaded')) {
              const tInfo = describeCharTriggerInfo(idx);
              if (!tInfo.content) {
                drawer.innerHTML = '<div class="fg-muted">正在按需读取角色设定正文...</div>';
                fetchCharContentsByIndices([idx]).then((cm) => {
                  tInfo.content = cm.get(idx) || '';
                  drawer.innerHTML = buildTriggerDetailHTML(tInfo);
                  drawer.setAttribute('data-loaded', '1');
                });
              } else {
                drawer.innerHTML = buildTriggerDetailHTML(tInfo);
                drawer.setAttribute('data-loaded', '1');
              }
            }
            drawer.style.display = 'block';
            btn.textContent = '收起';
          }
          return;
        }
        const cid = recordIds[idx];
        const rec = records[idx];
        if (act === 'unblock') {
          cfg.blockedIds = cfg.blockedIds.filter((x) => x !== cid);
          saveCfg();
          const nowPinned = cfg.pinnedIds.includes(cid);
          btn.setAttribute('data-act', 'pin');
          btn.className = nowPinned ? 'fg-btn sm sec' : 'fg-btn sm green';
          btn.textContent = nowPinned ? '移出手动' : '手动中转';
          scheduleSync(120, `恢复 ${rec[0]}`);
        } else if (act === 'pin') {
          const isPinned = cfg.pinnedIds.includes(cid);
          if (isPinned) {
            cfg.pinnedIds = cfg.pinnedIds.filter((x) => x !== cid);
            btn.className = 'fg-btn sm green';
            btn.textContent = '手动中转';
          } else {
            cfg.pinnedIds.push(cid);
            btn.className = 'fg-btn sm sec';
            btn.textContent = '移出手动';
          }
          saveCfg();
          scheduleSync(120, isPinned ? '移出手动' : `手动中转 ${rec[0]}`);
        }
      });
    }

    const pinnedSet = new Set(cfg.pinnedIds);
    const blockedSet = new Set(cfg.blockedIds);
    const fixedWorkLabel = wObj ? wObj.cnLabel : '';
    // v4.1.5 方案B：主列表保持单层整齐卡片 + 点击「N形态 ›」打开专属形态图鉴抽屉（PC居中浮层 / 手机Bottom Sheet）
    // 严格仅在前端抽屉展示给玩家看，绝不写入世界书或发送给 AI
    const CN_VISUAL_GLOSS = {
      white_hair: '白发', silver_hair: '银发', black_hair: '黑发', blonde_hair: '金发',
      red_hair: '红发', blue_hair: '蓝发', pink_hair: '粉发', green_hair: '绿发',
      purple_hair: '紫发', brown_hair: '棕发', grey_hair: '灰发', orange_hair: '橘发',
      long_hair: '长发', short_hair: '短发', twintails: '双马尾', ponytail: '马尾',
      braid: '麻花辫', twin_braids: '双麻花辫', hair_bun: '丸子头', double_bun: '双丸子头',
      drill_hair: '螺旋卷发', wavy_hair: '波浪长发', curly_hair: '卷发', ahoge: '呆毛',
      red_eyes: '红瞳', blue_eyes: '蓝瞳', yellow_eyes: '金瞳', green_eyes: '绿瞳',
      purple_eyes: '紫瞳', pink_eyes: '粉瞳', orange_eyes: '橘瞳', black_eyes: '黑瞳',
      brown_eyes: '棕瞳', grey_eyes: '灰瞳', heterochromia: '异色瞳',
      rinnegan: '轮回眼', sharingan: '写轮眼', glowing_eyes: '发光瞳', slit_pupils: '竖瞳',
      glasses: '眼镜', sunglasses: '墨镜', goggles: '护目镜', eyepatch: '眼罩', mask: '面具',
      horns: '头角', demon_horns: '恶魔角', halo: '光环', wings: '羽翼', angel_wings: '天使翼',
      demon_wings: '恶魔翼', bat_wings: '蝠翼', fairy_wings: '精灵翼',
      cat_ears: '猫耳', fox_ears: '狐耳', rabbit_ears: '兔耳', wolf_ears: '狼耳',
      dog_ears: '犬耳', horse_ears: '马耳', elf_ears: '精灵耳', pointy_ears: '尖耳',
      tail: '尾巴', cat_tail: '猫尾', fox_tail: '狐尾', dragon_tail: '龙尾', demon_tail: '恶魔尾',
      scar: '伤疤', scar_on_face: '面部伤疤', tattoo: '纹身', facial_mark: '面纹',
      bikini: '比基尼', swimsuit: '泳装', 'one-piece_swimsuit': '连体泳衣', school_swimsuit: '校园泳衣',
      kimono: '和服', yukata: '浴衣', miko: '巫女服', hakama: '袴裤', haori: '羽织', white_haori: '白羽织',
      china_dress: '旗袍', qipao: '旗袍', hanfu: '汉服',
      maid: '女仆装', maid_headdress: '女仆发饰', bunny_girl: '兔女郎装', playboy_bunny: '兔女郎装',
      wedding_dress: '婚纱', bridal_veil: '头纱', evening_gown: '晚礼服', ball_gown: '舞会礼裙',
      dress: '连衣裙', white_dress: '白裙', black_dress: '黑裙', red_dress: '红裙', blue_dress: '蓝裙',
      pink_dress: '粉裙', sundress: '夏日连衣裙', gothic_lolita: '哥特洛丽塔', lolita_fashion: '洛丽塔裙',
      school_uniform: '校服', serafuku: '水手服', sailor_collar: '水手领', blazer: '西装校服',
      suit: '西装', business_suit: '正装西服', tuxedo: '燕尾服', necktie: '领带',
      armor: '盔甲', plate_armor: '重甲', breastplate: '胸甲', bodysuit: '紧身衣', plugsuit: '驾驶服',
      military_uniform: '军装', police_uniform: '警服', nurse: '护士服', nun: '修女服',
      witch_hat: '魔女帽', wizard_hat: '巫师帽', crown: '王冠', tiara: '头冠', beret: '贝雷帽',
      santa_costume: '圣诞装', race_queen: '赛车女郎装', cheerleader: '啦啦队服',
      hoodie: '连帽卫衣', sweater: '毛衣', cardigan: '针织开衫', jacket: '夹克', coat: '大衣',
      cloak: '斗篷', cape: '披风', white_cloak: '白色斗篷', black_cloak: '黑色斗篷',
      akatsuki_cloak: '晓组织风衣', labcoat: '白大褂', apron: '围裙',
      pajamas: '睡衣', gym_uniform: '体操服', track_suit: '运动服', sportswear: '运动装',
      thighhighs: '过膝袜', pantyhose: '连裤袜', black_pantyhose: '黑丝', white_thighhighs: '白丝',
      boots: '长靴', high_heels: '高跟鞋', barefoot: '赤足', gloves: '手套', scarf: '围巾',
      sword: '配剑', katana: '武士刀', spear: '长枪', bow: '弓箭', staff: '法杖', gun: '枪械',
      chibi: 'Q版造型', miniature: '迷你形态', animal_costume: '兽装',
    };

    const parseLineTagsCn = (content, prefix) => {
      const m = String(content || '').match(new RegExp(prefix + '[:：\\s]*([^。\n]+)'));
      if (!m) return [];
      return m[1]
        .split(/[,，]+/)
        .map((x) => x.trim().toLowerCase().replace(/\s+/g, '_'))
        .filter((x) => x && x !== '无' && x !== 'character_focus' && x !== 'official_outfit' && x !== 'anime_style');
    };

    const getPlayerVariantNote = (subIdx, baseIdx, isBaseCard) => {
      const ct = getCtagFromIdx(subIdx);
      // 1. 优先读取 v4.5.1 数据包中精编的人话原作设定+外貌说明
      if (ct && basePackVariantNotes && basePackVariantNotes[ct]) {
        return String(basePackVariantNotes[ct]).trim();
      }
      if (isBaseCard) {
        return '「本体」角色常驻基准造型，搭配服装区自由换装最百搭。';
      }
      // 2. 长尾皮肤：仅用全中文词典提炼自然人话（严禁向玩家甩生硬英文下划线 Tag）
      const subC = String((records[subIdx] && records[subIdx][3]) || contentCache.get(subIdx) || '');
      const baseC = String((records[baseIdx] && records[baseIdx][3]) || contentCache.get(baseIdx) || '');
      if (!subC || !baseC) return '';
      const baseApp = new Set(parseLineTagsCn(baseC, '角色的外貌tag是'));
      const subAppCn = Array.from(new Set(
        parseLineTagsCn(subC, '角色的外貌tag是')
          .filter((t) => !baseApp.has(t) && CN_VISUAL_GLOSS[t])
          .map((t) => CN_VISUAL_GLOSS[t])
      ));
      const baseOut = new Set(parseLineTagsCn(baseC, '原作的服装tag是'));
      const subOutCn = Array.from(new Set(
        parseLineTagsCn(subC, '原作的服装tag是')
          .filter((t) => !baseOut.has(t) && CN_VISUAL_GLOSS[t])
          .map((t) => CN_VISUAL_GLOSS[t])
      ));
      if (subAppCn.length > 0 && subOutCn.length > 0) {
        return `「外貌与穿搭变化」带${subAppCn.slice(0, 3).join('、')}特征，换穿${subOutCn.slice(0, 3).join('、')}造型。`;
      }
      if (subOutCn.length > 0) {
        return `「换装造型」保留本体长相，直接换穿${subOutCn.slice(0, 4).join('、')}（不占服装区名额）。`;
      }
      if (subAppCn.length > 0) {
        return `「外观变化形态」相较本体带有${subAppCn.slice(0, 4).join('、')}特征，直接锁定该形态。`;
      }
      // 3. 宁缺毋滥：无精编说明且无中文视觉词命中时直接隐藏中行，不塞废话
      return '';
    };

    const formatNoteHtml = (txt) => {
      if (!txt) return '';
      const m = txt.match(/^(「[^」]{1,18}」)(.*)$/);
      if (m) {
        return `<span class="fg-vs-note-lead">${escapeHtml(m[1])}</span>${escapeHtml(m[2])}`;
      }
      return escapeHtml(txt);
    };

    const getShortVariantTitle = (idx, baseLabel, isBaseCard) => {
      const full = cleanDisplayCharName((records[idx] && records[idx][0]) || '');
      if (isBaseCard) return full || baseLabel;
      if (baseLabel && full.startsWith(baseLabel)) {
        let rest = full.slice(baseLabel.length).trim();
        rest = rest.replace(/^[（(]/, '').replace(/[）)]$/, '').replace(/^[·・\-_\s]+/, '').trim();
        if (rest) return rest;
      }
      return full;
    };

    const buildSingleCharCardHtml = (idx, skinBadgeHtml = '') => {
      const rec = records[idx];
      const cid = recordIds[idx];
      const pinned = pinnedSet.has(cid);
      const blocked = blockedSet.has(cid);
      const nameStr = String(rec[0] || '');
      const keys = Array.isArray(rec[1]) ? rec[1] : [];
      const sec = Array.isArray(rec[2]) ? rec[2] : [];
      const wLabel = fixedWorkLabel || ((workByTag.get(recordWorkTag[idx]) || {}).cnLabel || '');
      const keysPreview = keys.slice(0, 5).join(' / ') + (keys.length > 5 ? ` 等${keys.length}个` : '');
      const isBase = nameStr.indexOf('（') === -1 && nameStr.indexOf('(') === -1;
      let hasDirect = false;
      if (isBase && sec.length > 0) {
        for (let j = 0; j < keys.length; j++) {
          if (uniqueBaseFullNames.has(String(keys[j] || '').trim().toLowerCase())) { hasDirect = true; break; }
        }
      }
      const secPreview = sec.length === 0
        ? '无辅助词限制'
        : (hasDirect
          ? `★ 全名直通 · 辅助词：${sec.slice(0, 3).join(' / ')}${sec.length > 3 ? ` 等${sec.length}个` : ''}`
          : `需辅助词：${sec.slice(0, 3).join(' / ')}${sec.length > 3 ? ` 等${sec.length}个` : ''}`);
      const actBtnHtml = blocked
        ? `<button type="button" class="fg-btn sm danger" data-act="unblock" data-idx="${idx}">🚫 已屏蔽·恢复</button>`
        : `<button type="button" class="fg-btn sm ${pinned ? 'sec' : 'green'}" data-act="pin" data-idx="${idx}">${pinned ? '移出手动' : '手动中转'}</button>`;
      const pcVal = recordPosts[idx] || 0;
      const heatPillHtml = recordPosts.length > 0
        ? `<span class="fg-char-heat-pill${pcVal === 0 ? ' zero' : ''}" title="Danbooru 精准贴图数：${pcVal.toLocaleString()}（快照：${escapeHtml(postsStatsMeta.updatedAt || '最新')} · 每${postsStatsMeta.updateCadenceDays || 14}天更新）">🔥 ${pcVal.toLocaleString()}</span>`
        : '';
      const workPillHtml = wLabel ? `<span class="fg-char-work-pill" title="${escapeHtml(wLabel)}">${escapeHtml(wLabel)}</span>` : '';
      return `<div class="fg-item-wrap"><div class="fg-item fg-char-card"><div class="fg-char-head"><strong class="fg-char-name" title="${escapeHtml(cleanDisplayCharName(nameStr))}">${escapeHtml(cleanDisplayCharName(nameStr))}</strong>${heatPillHtml}${skinBadgeHtml}${workPillHtml}</div><div class="fg-kw-line">触发词：${escapeHtml(keysPreview || '无')} · ${escapeHtml(secPreview)}</div><div class="fg-char-foot"><button type="button" class="fg-btn sm sec fg-char-detail-btn" data-act="detail" data-idx="${idx}">触发词</button><button type="button" class="fg-btn sm sec" data-act="edit" data-idx="${idx}" title="DIY修改此角色译名/触发词/画图设定">DIY</button><button type="button" class="fg-btn sm sec" data-act="danbooru" data-idx="${idx}" title="跳转 Danbooru 原站查看该角色标签">D站</button>${actBtnHtml}</div></div><div class="fg-kw-drawer" style="display:none;"></div></div>`;
    };

    // 专属形态图鉴抽屉（PC居中浮层 + 手机Bottom Sheet）
    const ensureVariantSheetEl = () => {
      let bd = modal.querySelector('#fg_variant_sheet_backdrop');
      if (bd) return bd;
      bd = topDoc.createElement('div');
      bd.id = 'fg_variant_sheet_backdrop';
      bd.className = 'fg-vs-backdrop';
      bd.innerHTML = `<div class="fg-vs-panel" id="fg_variant_sheet" role="dialog" aria-modal="true"><div class="fg-vs-handle"></div><div class="fg-vs-head"><div class="fg-vs-title-wrap"><div class="fg-vs-title" id="fg_vs_title"></div><div class="fg-vs-sub" id="fg_vs_sub"></div></div><div style="display:flex;align-items:center;gap:6px;flex-shrink:0;"><button type="button" class="fg-btn sm sec" id="fg_vs_toggle_all_notes" style="font-size:11px;padding:3px 8px;">展开说明</button><button type="button" class="fg-vs-close" id="fg_vs_close" title="关闭 (ESC)">✕</button></div></div><div class="fg-vs-search-bar" id="fg_vs_search_bar" style="display:none;"><input type="text" class="fg-vs-search" id="fg_vs_search" placeholder="筛选形态名或外观关键词（如：泳装、礼服、觉醒）..."></div><div class="fg-vs-body" id="fg_vs_body"></div></div>`;
      modal.appendChild(bd);
      const closeSheet = () => {
        bd.classList.remove('open');
        bd.removeAttribute('data-open-key');
      };
      bd.addEventListener('click', (ev) => {
        if (ev.target === bd) closeSheet();
      });
      bd.querySelector('#fg_vs_close')?.addEventListener('click', closeSheet);
      bd.querySelector('#fg_vs_toggle_all_notes')?.addEventListener('click', (ev) => {
        const tBtn = ev.currentTarget;
        const body = bd.querySelector('#fg_vs_body');
        if (!body) return;
        const allNotes = Array.from(body.querySelectorAll('.fg-vs-note[data-has-note="1"]'));
        if (allNotes.length === 0) return;
        const anyClosed = allNotes.some((el) => !el.classList.contains('open'));
        allNotes.forEach((el) => el.classList.toggle('open', anyClosed));
        body.querySelectorAll('button[data-vs-act="note"]').forEach((b) => {
          b.textContent = anyClosed ? '收起说明 ▴' : '说明 ▾';
        });
        if (tBtn) tBtn.textContent = anyClosed ? '收起说明' : '展开说明';
      });
      topWin.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && bd.classList.contains('open')) {
          ev.stopPropagation();
          closeSheet();
        }
      });
      bd.querySelector('#fg_vs_search')?.addEventListener('input', () => {
        const curKey = bd.getAttribute('data-open-key');
        if (curKey && typeof renderVariantSheetBody === 'function') renderVariantSheetBody(curKey);
      });
      bd.querySelector('#fg_vs_body')?.addEventListener('click', (ev) => {
        const noteBtn = ev.target && ev.target.closest ? ev.target.closest('button[data-vs-act="note"]') : null;
        if (noteBtn) {
          const row = noteBtn.closest('.fg-vs-row');
          const nEl = row ? row.querySelector('.fg-vs-note') : null;
          if (nEl) {
            const willOpen = !nEl.classList.contains('open');
            nEl.classList.toggle('open', willOpen);
            noteBtn.textContent = willOpen ? '收起说明 ▴' : '说明 ▾';
          }
          return;
        }
        const btn = ev.target && ev.target.closest ? ev.target.closest('button[data-vs-act]') : null;
        if (!btn) return;
        const idx = Number(btn.getAttribute('data-idx'));
        const act = btn.getAttribute('data-vs-act');
        if (!Number.isFinite(idx) || !records[idx]) return;
        const row = btn.closest('.fg-vs-row');
        if (act === 'pin') {
          const cid = recordIds[idx];
          const pIdx = cfg.pinnedIds.indexOf(cid);
          const isPinned = pIdx >= 0;
          if (isPinned) {
            cfg.pinnedIds.splice(pIdx, 1);
            btn.className = 'fg-btn sm green';
            btn.textContent = '手动中转';
          } else {
            cfg.pinnedIds.push(cid);
            btn.className = 'fg-btn sm sec';
            btn.textContent = '移出手动';
          }
          saveCfg();
          scheduleSync(120, isPinned ? '移出手动' : `手动中转 ${records[idx][0]}`);
          const curKey = bd.getAttribute('data-open-key');
          if (curKey && typeof renderVariantSheetBody === 'function') renderVariantSheetBody(curKey, true);
          renderCharList(true);
          return;
        }
        if (act === 'unblock') {
          const cid = recordIds[idx];
          cfg.blockedIds = cfg.blockedIds.filter((x) => x !== cid);
          saveCfg();
          scheduleSync(120, `恢复 ${records[idx][0]}`);
          const curKey = bd.getAttribute('data-open-key');
          if (curKey && typeof renderVariantSheetBody === 'function') renderVariantSheetBody(curKey, true);
          renderCharList(true);
          return;
        }
        if (act === 'edit') {
          closeSheet();
          if (typeof openDiyEditor === 'function') openDiyEditor(idx);
          return;
        }
        if (act === 'danbooru') {
          const recObj = records[idx];
          const cachedContent = (contentCache && contentCache.get(idx)) || recObj[3] || '';
          const tag = extractDanbooruCharTag(recObj[0], recObj[1], cachedContent) || getCtagFromIdx(idx);
          const url = buildDanbooruTagUrl(tag);
          if (!url) { showToast('未找到该角色的英文 Danbooru Tag', true); return; }
          if (isDanbooruWarnSkipped()) openExternalDanbooruUrl(url);
          else openDanbooruConfirmDialog(url, tag);
          return;
        }
        if (act === 'detail') {
          const drawer = row ? row.querySelector('.fg-vs-drawer') : null;
          if (!drawer) return;
          const isOpen = drawer.style.display !== 'none';
          if (isOpen) {
            drawer.style.display = 'none';
            btn.textContent = '触发词';
          } else {
            if (!drawer.getAttribute('data-loaded')) {
              const tInfo = describeCharTriggerInfo(idx);
              if (!tInfo.content) {
                drawer.innerHTML = '<div class="fg-muted">正在读取角色设定...</div>';
                fetchCharContentsByIndices([idx]).then((cm) => {
                  tInfo.content = cm.get(idx) || '';
                  drawer.innerHTML = buildTriggerDetailHTML(tInfo);
                  drawer.setAttribute('data-loaded', '1');
                });
              } else {
                drawer.innerHTML = buildTriggerDetailHTML(tInfo);
                drawer.setAttribute('data-loaded', '1');
              }
            }
            drawer.style.display = 'block';
            btn.textContent = '收起触发词';
          }
        }
      });
      return bd;
    };

    const renderVariantSheetBody = (pk, preserveScrollOnly = false) => {
      const bd = modal.querySelector('#fg_variant_sheet_backdrop');
      if (!bd || !Array.isArray(lastCharDisplayGroups)) return;
      const grp = lastCharDisplayGroups.find((g) => g.key === pk);
      if (!grp) return;
      const baseIdx = grp.indices[0];
      const baseLabel = grp.label || cleanDisplayCharName((records[baseIdx] && records[baseIdx][0]) || '');
      const curPinned = new Set(cfg.pinnedIds);
      const curBlocked = new Set(cfg.blockedIds);
      let pinnedInGrp = 0;
      for (let i = 0; i < grp.indices.length; i++) {
        if (curPinned.has(recordIds[grp.indices[i]])) pinnedInGrp++;
      }
      const titleEl = bd.querySelector('#fg_vs_title');
      const subEl = bd.querySelector('#fg_vs_sub');
      const sBar = bd.querySelector('#fg_vs_search_bar');
      const sInp = bd.querySelector('#fg_vs_search');
      const bodyEl = bd.querySelector('#fg_vs_body');
      if (titleEl) titleEl.textContent = baseLabel;
      if (subEl) subEl.textContent = `共 ${grp.indices.length} 个形态${pinnedInGrp > 0 ? ` · 已手动中转 ${pinnedInGrp}` : ''} · 仅玩家可见说明`;
      if (sBar) sBar.style.display = grp.indices.length >= 6 ? 'block' : 'none';
      const sq = (sInp && grp.indices.length >= 6 ? String(sInp.value || '').trim().toLowerCase() : '');

      const rowsHtml = [];
      const needHydrate = new Set();
      for (let i = 0; i < grp.indices.length; i++) {
        const sIdx = grp.indices[i];
        const isBase = i === 0;
        const shortName = getShortVariantTitle(sIdx, baseLabel, isBase);
        const noteText = getPlayerVariantNote(sIdx, baseIdx, isBase);
        if (sq) {
          const hay = `${shortName} ${records[sIdx] && records[sIdx][0] || ''} ${noteText}`.toLowerCase();
          if (!hay.includes(sq)) continue;
        }
        const cid = recordIds[sIdx];
        const isPinned = curPinned.has(cid);
        const isBlocked = curBlocked.has(cid);
        const actBtn = isBlocked
          ? `<button type="button" class="fg-btn sm danger" data-vs-act="unblock" data-idx="${sIdx}">恢复</button>`
          : `<button type="button" class="fg-btn sm ${isPinned ? 'sec' : 'green'}" data-vs-act="pin" data-idx="${sIdx}">${isPinned ? '移出手动' : '手动中转'}</button>`;
        const baseTagHtml = isBase ? `<span class="fg-vs-base-tag">本体</span>` : '';
        const vsPc = recordPosts[sIdx] || 0;
        const vsHeatHtml = recordPosts.length > 0
          ? `<span class="fg-char-heat-pill${vsPc === 0 ? ' zero' : ''}" title="Danbooru 精准贴图数：${vsPc.toLocaleString()}（快照：${escapeHtml(postsStatsMeta.updatedAt || '最新')}）">🔥 ${vsPc.toLocaleString()}</span>`
          : '';
        const hasNote = Boolean(noteText);
        const noteHtml = `<div class="fg-vs-note" data-vs-sub="${sIdx}" data-vs-base="${baseIdx}" data-has-note="${hasNote ? '1' : '0'}">${hasNote ? formatNoteHtml(noteText) : ''}</div>`;
        const noteToggleHtml = `<button type="button" class="fg-vs-link" data-vs-act="note" data-idx="${sIdx}" style="${hasNote ? '' : 'display:none;'}">说明 ▾</button><span class="fg-vs-dot" data-vs-note-dot="${sIdx}" style="${hasNote ? '' : 'display:none;'}">·</span>`;
        if (!isBase && !(basePackVariantNotes && basePackVariantNotes[getCtagFromIdx(sIdx)])) {
          if (!((records[sIdx] && records[sIdx][3]) || contentCache.get(sIdx))) needHydrate.add(sIdx);
          if (!((records[baseIdx] && records[baseIdx][3]) || contentCache.get(baseIdx))) needHydrate.add(baseIdx);
        }
        rowsHtml.push(`<div class="fg-vs-row"><div class="fg-vs-row-top"><div class="fg-vs-row-name-wrap"><span class="fg-vs-row-name">${escapeHtml(shortName)}</span>${vsHeatHtml}${baseTagHtml}</div>${actBtn}</div><div class="fg-vs-row-foot">${noteToggleHtml}<button type="button" class="fg-vs-link" data-vs-act="detail" data-idx="${sIdx}">触发词</button><span class="fg-vs-dot">·</span><button type="button" class="fg-vs-link" data-vs-act="edit" data-idx="${sIdx}">DIY</button><span class="fg-vs-dot">·</span><button type="button" class="fg-vs-link" data-vs-act="danbooru" data-idx="${sIdx}">D站</button></div>${noteHtml}<div class="fg-vs-drawer" style="display:none;"></div></div>`);
      }
      const prevScroll = preserveScrollOnly && bodyEl ? bodyEl.scrollTop : 0;
      if (bodyEl) {
        bodyEl.innerHTML = rowsHtml.length > 0 ? rowsHtml.join('') : '<div class="fg-muted" style="text-align:center;padding:24px 0;">未找到匹配的形态</div>';
        if (preserveScrollOnly) bodyEl.scrollTop = prevScroll;
      }
      if (needHydrate.size > 0 && typeof fetchCharContentsByIndices === 'function') {
        fetchCharContentsByIndices(Array.from(needHydrate)).then((cm) => {
          if (!cm || !bodyEl) return;
          cm.forEach((v, k) => { if (v) contentCache.set(k, v); });
          bodyEl.querySelectorAll('.fg-vs-note[data-vs-sub]').forEach((el) => {
            const si = Number(el.getAttribute('data-vs-sub'));
            const bi = Number(el.getAttribute('data-vs-base'));
            if (Number.isFinite(si) && Number.isFinite(bi) && si !== bi) {
              const txt = getPlayerVariantNote(si, bi, false);
              if (txt) {
                el.innerHTML = formatNoteHtml(txt);
                el.setAttribute('data-has-note', '1');
                const row = el.closest('.fg-vs-row');
                const nb = row ? row.querySelector('button[data-vs-act="note"]') : null;
                const nd = row ? row.querySelector(`[data-vs-note-dot="${si}"]`) : null;
                if (nb) nb.style.display = '';
                if (nd) nd.style.display = '';
              }
            }
          });
        }).catch(() => {});
      }
    };

    const openVariantSheetByKey = (pk) => {
      const bd = ensureVariantSheetEl();
      bd.setAttribute('data-open-key', pk);
      const sInp = bd.querySelector('#fg_vs_search');
      if (sInp) sInp.value = '';
      const tAll = bd.querySelector('#fg_vs_toggle_all_notes');
      if (tAll) tAll.textContent = '展开说明';
      renderVariantSheetBody(pk, false);
      bd.classList.add('open');
    };

    const htmlParts = new Array(endIdx - startIdx);
    for (let k = startIdx; k < endIdx; k++) {
      if (useFold) {
        const grp = displayGroups[k];
        if (grp.indices.length === 1) {
          htmlParts[k - startIdx] = buildSingleCharCardHtml(grp.indices[0]);
        } else {
          const baseIdx = grp.indices[0];
          let subPinned = 0;
          for (let si = 1; si < grp.indices.length; si++) {
            if (pinnedSet.has(recordIds[grp.indices[si]])) subPinned++;
          }
          const pinPill = subPinned > 0 ? `<span class="fg-skin-pin-cnt">已选${subPinned}</span>` : '';
          const badge = `<button type="button" class="fg-skin-badge" data-persona-key="${escapeHtml(grp.key)}" title="点击打开全部 ${grp.indices.length} 个形态与说明">${grp.indices.length}形态 ›${pinPill}</button>`;
          htmlParts[k - startIdx] = buildSingleCharCardHtml(baseIdx, badge);
        }
      } else {
        htmlParts[k - startIdx] = buildSingleCharCardHtml(allFound[k]);
      }
    }
    const __prevScrollTop = preserveScroll ? box.scrollTop : 0;
    box.innerHTML = htmlParts.join('');
    box.scrollTop = __prevScrollTop;

    perfStats.lastCharRenderMs = Number((performance.now() - __rcT0).toFixed(2));
    if (perfStats.fpsActive) {
      const hud = modal.querySelector('#fg_perf_hud');
      if (hud) hud.textContent = `⚡ ${perfStats.fpsNow || '-'}fps · 作品${perfStats.lastWorkPageMs || perfStats.lastWorkRenderMs}ms · 角色${perfStats.lastCharRenderMs}ms · 扫描${perfStats.lastScanMs}ms`;
    }
  }

  function cleanDisplayCharName(name) {
    return String(name || '').replace(/\s*\([a-z0-9_:\-/!&.]+(?:\s*\([^)]*\))?\)\s*$/i, '').trim() || String(name || '');
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function toggleModal() {
    const bd = topDoc.getElementById(BACKDROP_ID);
    if (!bd) return;
    if (bd.classList.contains('open')) closeModal();
    else {
      syncViewportBox();
      updatePanelUI(true);
      if (activeTab === 'works') { renderWorkChips(); renderCharList(); }
      else if (activeTab === 'outfits' && typeof renderOutfitTab === 'function') { renderOutfitTab(); }
      else if (activeTab === 'eggs' && typeof renderEggTab === 'function') { renderEggTab(); }
      bd.classList.add('open');
      setTimeout(syncViewportBox, 60);
    }
  }

  function closeModal() {
    if (searchHaystackBuilt) { searchHaystack = []; searchHaystackBuilt = false; }
    outfitHaystack = [];
    charFoldCacheKey = ''; charFoldCacheGroups = null;
    if (taxonomyCompileCache.size > 2) taxonomyCompileCache.clear();
    if (contentCache.size > 300) {
      let dropN = contentCache.size - 300;
      for (const k of contentCache.keys()) { contentCache.delete(k); if (--dropN <= 0) break; }
    }
    if (typeof outfitContentCache !== 'undefined' && outfitContentCache && outfitContentCache.size > 300) {
      let dropN = outfitContentCache.size - 300;
      for (const k of outfitContentCache.keys()) { outfitContentCache.delete(k); if (--dropN <= 0) break; }
    }
    const bd = topDoc.getElementById(BACKDROP_ID);
    if (bd) bd.classList.remove('open');
    // 面板关闭后主动回收长列表 DOM 节点，防止应用久开后内存与排版节点累积
    const modal = topDoc.getElementById(MODAL_ID);
    if (modal) {
      const cList = modal.querySelector('#fg_char_list');
      if (cList) cList.innerHTML = '';
      const wChips = modal.querySelector('#fg_work_chips');
      if (wChips) wChips.innerHTML = '';
    }
  }

  function updatePanelUI(forceFull = false) {
    const floatBtn = topDoc.getElementById(FLOAT_ID);
    if (floatBtn) {
      const cnt = lastMatched.length;
      const idleCls = (records.length === 0 || cnt === 0) ? ' idle' : '';
      const darkCls = cfg.theme === 'dark' ? ' dark' : '';
      floatBtn.className = `mode-${cfg.floatMode}${idleCls}${darkCls}`;
      floatBtn.style.top = `${cfg.floatTopPct}%`;
      if (cfg.floatMode === 'pill') {
        floatBtn.textContent = records.length === 0 ? '⚪ 导入图鉴' : (cnt > 0 ? `🟢 图鉴 ${cnt}` : '⚪ 图鉴 0');
      } else if (cfg.floatMode === 'edge') {
        floatBtn.textContent = cnt > 0 ? String(cnt) : '‹';
      } else {
        floatBtn.textContent = '';
      }
    }

    const modal = topDoc.getElementById(MODAL_ID);
    if (!modal) return;
    const bdCheck = topDoc.getElementById(BACKDROP_ID);
    const modalOpen = Boolean(forceFull || !bdCheck || bdCheck.classList.contains('open'));
    if (!modalOpen && modal.getAttribute('data-fg-inited') === '1') return;
    modal.setAttribute('data-fg-inited', '1');
    modal.classList.toggle('dark', cfg.theme === 'dark');

    const rbBtn = modal.querySelector('#fg_rollback_btn');
    if (rbBtn) rbBtn.style.display = hasBackup ? 'inline-block' : 'none';
    const packStat = modal.querySelector('#fg_pack_stat');
    if (packStat) {
      packStat.textContent = records.length > 0
        ? `已就绪：${records.length.toLocaleString()} 人 · ${workCatalog.length.toLocaleString()} 部作品`
        : '尚未导入全库数据包';
    }

    const scopeBar = modal.querySelector('#fg_scope_bar');
    if (scopeBar) {
      if (cfg.scopeWorks.length > 0) {
        const names = cfg.scopeWorks.map((w) => (workByTag.get(w) || {}).cnLabel || w).join('、');
        const singleOn = cfg.scopeSingleTrigger !== false;
        const isHome = cfg.scopeMode === 'home_plus_all';
        scopeBar.classList.add('fg-scope-active');
        scopeBar.innerHTML = `<span class="fg-scope-txt">${isHome ? '🏠 主场作品' : '🎯 仅扫列表'}（${cfg.scopeWorks.length} 部）：${escapeHtml(names)}</span><span class="fg-scope-pills"><button id="fg_scope_mode_pill" class="fg-scope-single-pill${isHome ? ' on' : ''}" type="button" title="点击切换：纯仅扫（屏蔽其他作品）↔ 主场+全库客串（其他作品继续按原AND规则触发）">${isHome ? '🏠 主场+客串' : '🎯 仅扫所选'}</button><button id="fg_scope_single_pill" class="fg-scope-single-pill${singleOn ? ' on' : ''}" type="button" title="点击切换：开启后所选作品本体角色单名直触（免外貌/作品 AND），皮肤仍保留 AND">${singleOn ? '⚡ 单名直触：开' : '🔒 严格AND'}</button></span>`;
        const modeBtn = scopeBar.querySelector('#fg_scope_mode_pill');
        if (modeBtn) {
          modeBtn.addEventListener('click', () => {
            cfg.scopeMode = cfg.scopeMode === 'home_plus_all' ? 'only' : 'home_plus_all';
            saveCfg();
            setVal('#fg_scope_mode', cfg.scopeMode);
            runSync(true, cfg.scopeMode === 'home_plus_all' ? '切换为主场+全库客串' : '切换为纯仅扫所选');
            showToast(cfg.scopeMode === 'home_plus_all' ? '🏠 已切换为主场+全库客串（其余作品按原AND规则待命）' : '🎯 已切换为纯仅扫所选作品');
          });
        }
        const pillBtn = scopeBar.querySelector('#fg_scope_single_pill');
        if (pillBtn) {
          pillBtn.addEventListener('click', () => {
            cfg.scopeSingleTrigger = !(cfg.scopeSingleTrigger !== false);
            saveCfg();
            setChk('#fg_scope_single', cfg.scopeSingleTrigger);
            runSync(true, cfg.scopeSingleTrigger ? '仅扫作品开启单名直触' : '仅扫作品切回严格AND');
            showToast(cfg.scopeSingleTrigger ? '⚡ 所选作品已开启单名直触（本体免AND，皮肤仍保留AND）' : '🔒 所选作品已切回严格 AND 校验');
          });
        }
      } else {
        scopeBar.classList.remove('fg-scope-active');
        scopeBar.textContent = `全库扫描（${records.length.toLocaleString()} 人 / ${workCatalog.length.toLocaleString()} 部作品${outfits.length > 0 ? ` · 服装区 ${outfits.length} 件 / 已穿 ${lastMatchedOutfits.length} 件` : ''}）`;
      }
    }

    const diagMeta = modal.querySelector('#fg_diag_meta');
    if (diagMeta) {
      const diagFloorLabel = formatFloorLabel(lastDiag.floorIds);
      diagMeta.textContent = lastDiag.time
        ? `${lastDiag.trigger} · ${lastDiag.time} · ${lastDiag.costMs}ms · ${diagFloorLabel}（共${lastDiag.msgCount}条，${lastDiag.rawLen}→${lastDiag.cleanLen}字）${lastDiag.skippedGreeting && lastDiag.msgCount === 0 ? ' [已跳过开场白]' : ''}${lastDiag.skippedNoChange ? ' [无变化]' : ''}`
        : '尚未扫描';
    }
    const diagWb = modal.querySelector('#fg_diag_wb');
    if (diagWb) diagWb.textContent = `世界书：${lastDiag.worldbookStatus}`;
    const diagChatu8 = modal.querySelector('#fg_diag_chatu8');
    if (diagChatu8) diagChatu8.textContent = `智绘姬：${lastDiag.chatu8Status}`;
    const diagPrev = modal.querySelector('#fg_diag_preview');
    if (diagPrev) {
      diagPrev.textContent = lastDiag.preview
        ? `【完整扫描文本（共 ${lastDiag.cleanLen} 字，可滑动查看）】\n${lastDiag.preview}`
        : '等待扫描（收到 AI 回复或点右上角「立即扫描」后这里会显示完整清洗正文）';
    }

    // v4.1.6 柏宝绘（ST-BaiBai-Image）独立隐藏页：未安装隐藏入口，平时浏览零触发，仅切入「柏宝绘」页时按需只读检测 + 全量同名档案去顺序依赖 + 折叠式绿灯世界书只读预览
    const renderBaiBaiPanel = () => {
      const tabBtn = modal.querySelector('#fg_tab_baibai');
      const card = modal.querySelector('#fg_baibai_card');
      const bbApi = (topWin && topWin.STBaiBaiImage) || (typeof globalThis !== 'undefined' && globalThis.STBaiBaiImage) || null;
      const hasBaiBai = Boolean(bbApi && Number(bbApi.apiVersion) === 1 && typeof bbApi.getCharacters === 'function');
      if (tabBtn) tabBtn.style.display = hasBaiBai ? '' : 'none';
      if (!hasBaiBai) {
        if (activeTab === 'baibai') {
          const stBtn = modal.querySelector('.fg-tab[data-tab="status"]');
          if (stBtn) stBtn.click();
        }
        return;
      }
      // 平时不在柏宝绘页时，绝不调用 getBackendStatus / getCharacters（零日常开销）
      if (activeTab !== 'baibai' || !card) return;

      const badgeEl = modal.querySelector('#fg_baibai_backend_badge');
      const wbLineEl = modal.querySelector('#fg_baibai_wb_line');
      const confEl = modal.querySelector('#fg_baibai_conflicts');
      const tipsEl = modal.querySelector('#fg_baibai_tips');
      const sumEl = modal.querySelector('#fg_baibai_wb_preview_sum');
      const listEl = modal.querySelector('#fg_baibai_wb_preview_list');

      let st = null;
      try {
        if (typeof bbApi.getBackendStatus === 'function') st = bbApi.getBackendStatus();
      } catch (_) {}
      if (badgeEl) {
        if (st && st.configured) {
          const bk = String(st.backend || '').toUpperCase();
          const mdl = String(st.model || '').trim();
          badgeEl.textContent = mdl ? `${bk} · ${mdl}` : `${bk} 已就绪`;
          badgeEl.className = 'fg-bb-badge ok';
        } else if (st && !st.configured) {
          badgeEl.textContent = `未就绪：${String(st.reason || '未配置出图渠道')}`;
          badgeEl.className = 'fg-bb-badge warn';
        } else {
          badgeEl.textContent = `API v${bbApi.apiVersion}`;
          badgeEl.className = 'fg-bb-badge';
        }
      }

      const normTag = (t) => String(t || '').toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
      const normName = (n) => String(n || '').toLowerCase().replace(/[\s·・•]/g, '').trim();

      let bbChars = [];
      let readErr = '';
      try {
        const res = bbApi.getCharacters();
        if (res && Array.isArray(res.characters)) bbChars = res.characters;
      } catch (e) {
        readErr = String((e && e.code) || (e && e.message) || '读取失败');
      }

      const activeChars = Array.isArray(lastMatched) ? lastMatched : [];
      const activeOutfitCnt = Array.isArray(lastMatchedOutfits) ? lastMatchedOutfits.length : (Array.isArray(cfg.pinnedOutfitIds) ? cfg.pinnedOutfitIds.length : 0);
      if (wbLineEl) {
        wbLineEl.textContent = `动态绿灯世界书【${RELAY_BOOK_NAME.replace(/^【|】$/g, '')}】：当前已写入 ${activeChars.length} 名角色、${activeOutfitCnt} 套服装（柏宝绘在独立拼装与预设模式下均会自动读取已激活世界书）。`;
      }

      if (confEl) {
        confEl.innerHTML = '';
        if (readErr) {
          const errDiv = topDoc.createElement('div');
          errDiv.className = 'fg-bb-item warn';
          errDiv.textContent = `读取柏宝绘角色库异常（${readErr}），不影响绿灯世界书正常写入。`;
          confEl.appendChild(errDiv);
        } else if (activeChars.length === 0) {
          const emptyDiv = topDoc.createElement('div');
          emptyDiv.className = 'fg-muted';
          emptyDiv.style.fontSize = '11.5px';
          emptyDiv.textContent = `当前未命中同人角色（柏宝绘现有 ${bbChars.length} 条角色档案，命中角色后将自动核对 fandom 冲突）。`;
          confEl.appendChild(emptyDiv);
        } else {
          for (const ch of activeChars) {
            const rec = (ch && typeof ch.idx === 'number' && records[ch.idx]) ? records[ch.idx] : null;
            const cn = String((rec && rec[0]) || ch.cn || ch.name || '').trim();
            const ctag = String((rec && rec[6]) || ch.ctag || (typeof ch.idx === 'number' ? getCtagFromIdx(ch.idx) : '') || '').trim();
            const keys = Array.isArray(rec && rec[1]) ? rec[1] : (Array.isArray(ch.keys) ? ch.keys : []);
            const namePool = new Set([normName(cn), ...keys.map(normName)].filter(Boolean));
            // v4.1.6 修复：核对全部同名档案（filter 而非 find），彻底消除跨作品同名档案的数组顺序依赖
            const bbHits = bbChars.filter((b) => b && namePool.has(normName(b.name)));
            const row = topDoc.createElement('div');
            if (bbHits.length === 0) {
              row.className = 'fg-bb-item ok';
              row.textContent = `${cn}（${ctag || '无ctag'}）：就绪 · 柏宝绘尚未建档，下次出图将直接按绿灯世界书精准建档`;
            } else {
              const want = normTag(ctag);
              const wantBase = want.replace(/\s*\([^)]*\)\s*$/g, '').trim();
              const alignedHits = [];
              const otherHits = [];
              for (const b of bbHits) {
                const bbFandom = normTag(b.fields && b.fields.fandom ? b.fields.fandom : '');
                const bbFullTag = normTag(b.tag || '');
                const isAl = Boolean(want && (bbFandom === want || (bbFandom && bbFandom.includes(want)) || (wantBase && bbFandom === wantBase) || bbFullTag.includes(want)));
                if (isAl) alignedHits.push(b);
                else otherHits.push(b);
              }
              if (alignedHits.length > 0 && otherHits.length === 0) {
                const scopes = Array.from(new Set(alignedHits.map((b) => b.scope === 'global' ? '全局库' : '本聊库'))).sort().join('/');
                row.className = 'fg-bb-item ok';
                row.textContent = `${cn}：已对齐（柏宝绘 ${scopes} fandom 与图鉴一致）`;
              } else if (alignedHits.length > 0 && otherHits.length > 0) {
                const otherSummary = otherHits
                  .map((b) => normTag(b.fields && b.fields.fandom ? b.fields.fandom : '') || '缺失 fandom')
                  .sort()
                  .join('、');
                row.className = 'fg-bb-item warn';
                row.textContent = `${cn}：已对齐（存在精确匹配档，另检测到 ${otherHits.length} 条同名跨作档案：${otherSummary}，请注意区分）`;
              } else {
                const conflictSummary = otherHits
                  .map((b) => `${b.scope === 'global' ? '全局冻结档' : '本聊旧档'}:${normTag(b.fields && b.fields.fandom ? b.fields.fandom : '') || '缺失 fandom'}`)
                  .sort()
                  .join(' / ');
                row.className = 'fg-bb-item danger';
                row.textContent = `${cn}：冲突 · 柏宝绘已有 ${otherHits.length} 条同名旧档（${conflictSummary}，图鉴：${ctag}），建议在柏宝绘角色管理中删除/更新旧档以防覆盖`;
              }
            }
            confEl.appendChild(row);
          }
        }
      }

      if (tipsEl) {
        const eggOn = Boolean(typeof eggCfg !== 'undefined' && eggCfg && eggCfg.enabled);
        tipsEl.textContent = `防呆提醒：请勿在柏宝绘/柏宝书「排除名单」中屏蔽【同人图鉴_动态绿灯】${eggOn ? '；当前已开启随机彩蛋，若使用柏宝绘独立拼装模式且不希望串入随机主题，请按需关闭彩蛋开关' : ''}。`;
      }

      // 折叠式只读预览：展示当前实际写入【同人图鉴_动态绿灯】的生效条目（供柏宝绘出图时核对）
      const activeEntries = Array.isArray(lastWrittenRelayEntries) ? lastWrittenRelayEntries : [];
      if (sumEl) {
        sumEl.textContent = `查看当前会发送给柏宝绘的绿灯世界书条目（${activeEntries.length} 条 · 只读）`;
      }
      if (listEl) {
        listEl.innerHTML = '';
        if (activeEntries.length === 0) {
          if (typeof getWorldbook === 'function' && !listEl.getAttribute('data-wb-fallback-loading')) {
            listEl.setAttribute('data-wb-fallback-loading', '1');
            Promise.resolve(getWorldbook(RELAY_BOOK_NAME)).then((wbList) => {
              listEl.removeAttribute('data-wb-fallback-loading');
              if (Array.isArray(wbList)) {
                const live = wbList
                  .filter((e) => e && e.enabled && !(e.name && e.name.includes('【状态】')))
                  .map((e) => ({
                    uid: e.uid,
                    name: e.name || '',
                    keys: Array.isArray(e.strategy && e.strategy.keys) ? e.strategy.keys : [],
                    content: String(e.content || ''),
                  }));
                if (live.length > 0) {
                  lastWrittenRelayEntries = live;
                  if (activeTab === 'baibai') renderBaiBaiPanel();
                }
              }
            }).catch(() => { listEl.removeAttribute('data-wb-fallback-loading'); });
          }
          const empty = topDoc.createElement('div');
          empty.className = 'fg-muted';
          empty.style.fontSize = '11.5px';
          empty.textContent = '当前尚未向【同人图鉴_动态绿灯】写入生效条目（触发角色/服装或手动中转后会在此列出只读正文）。';
          listEl.appendChild(empty);
        } else {
          for (const ent of activeEntries) {
            const boxItem = topDoc.createElement('div');
            boxItem.style.cssText = 'padding:8px 10px;border-radius:10px;border:1px solid var(--fg-border);background:var(--fg-card-soft);font-size:11.5px;line-height:1.5;';
            const head = topDoc.createElement('div');
            head.style.cssText = 'font-weight:600;color:var(--fg-text);margin-bottom:4px;';
            head.textContent = `${ent.name || '未命名条目'}${ent.keys && ent.keys.length ? `（触发词：${ent.keys.slice(0, 4).join(' / ')}）` : ''}`;
            const pre = topDoc.createElement('pre');
            pre.style.cssText = 'margin:0;white-space:pre-wrap;word-break:break-word;font-family:inherit;color:var(--fg-sub);font-size:11px;';
            pre.textContent = ent.content;
            boxItem.appendChild(head);
            boxItem.appendChild(pre);
            listEl.appendChild(boxItem);
          }
        }
      }
    };
    renderBaiBaiPanel();

    const setVal = (sel, val) => { const el = modal.querySelector(sel); if (el) el.value = String(val); };
    const setChk = (sel, val) => { const el = modal.querySelector(sel); if (el) el.checked = Boolean(val); };
    setVal('#fg_cloud_url', cfg.manifestUrl || '');
    setVal('#fg_float_mode', cfg.floatMode);
    setVal('#fg_skin_sel', getSkinObj(cfg.skin).id);
    setVal('#fg_theme_sel', cfg.theme);
    setVal('#fg_font_scale', cfg.fontScale || 'auto');
    const effScale = (cfg.fontScale === 'auto' || !cfg.fontScale) ? 1 : Number(cfg.fontScale);
    modal.style.setProperty('--fg-fs', String(effScale));
    const skinNow = getSkinObj(cfg.skin).id;
    modal.setAttribute('data-skin', skinNow);
    const floatElNow = topDoc.getElementById(FLOAT_ID);
    if (floatElNow) floatElNow.classList.toggle('skin-subtle', skinNow !== 'prichan-live');
    const pwrBtnNow = modal.querySelector('#fg_power_quick');
    if (pwrBtnNow) {
      pwrBtnNow.textContent = cfg.enabled ? '● 运行中' : '○ 已暂停';
      pwrBtnNow.classList.toggle('paused', !cfg.enabled);
    }
    const bTitleEl = modal.querySelector('#fg_brand_title');
    if (bTitleEl) bTitleEl.textContent = '同人图鉴';
    const bSubEl = modal.querySelector('#fg_brand_sub');
    if (bSubEl) bSubEl.textContent = `ON AIR · ATLAS ${SCRIPT_VERSION}`;
    const kTot = modal.querySelector('#fg_kpi_total');
    if (kTot) kTot.textContent = records.length.toLocaleString();
    const kAct = modal.querySelector('#fg_kpi_active');
    if (kAct) kAct.textContent = String(lastMatched.length);
    const kOut = modal.querySelector('#fg_kpi_outfits');
    if (kOut) kOut.textContent = `${lastMatchedOutfits.length} / ${outfits.length}`;
    setVal('#fg_role', cfg.scanRole);
    setVal('#fg_depth', cfg.scanDepth);
    setVal('#fg_max', cfg.maxEntries);
    setChk('#fg_enabled', cfg.enabled);
    setChk('#fg_send_chars', cfg.sendChars !== false);
    setChk('#fg_auto_select', cfg.autoSelectBook);
    setChk('#fg_chatu8_regex', cfg.useChatu8Regex !== false);
    setChk('#fg_clean_text', cfg.cleanText);
    setChk('#fg_skin_filter', cfg.smartSkinFilter);
    setChk('#fg_scope_single', cfg.scopeSingleTrigger !== false);
    setVal('#fg_scope_mode', cfg.scopeMode === 'home_plus_all' ? 'home_plus_all' : 'only');
    setChk('#fg_skip_greeting', cfg.skipGreeting !== false);
    setChk('#fg_toast_toggle', cfg.showToast);

    const activeTitle = modal.querySelector('#fg_active_title');
    if (activeTitle) activeTitle.textContent = cfg.sendChars === false ? `角色发送已关闭（不影响服装${lastMatchedOutfits.length > 0 ? ` ${lastMatchedOutfits.length} 件` : ''}与彩蛋正常发送）` : `当前绿灯中转角色（${lastMatched.length} 人${lastMatchedOutfits.length > 0 ? ` + 服装 ${lastMatchedOutfits.length} 件` : ''}）`;
    if (activeTab === 'outfits') renderOutfitTab();

    // 清理过期多选状态，防止后台同步后残留无效 ID
    const validActiveCids = new Set(lastMatched.map((m) => m.cid || recordIds[m.idx]).filter(Boolean));
    for (const c of Array.from(activeSelIds)) { if (!validActiveCids.has(c)) activeSelIds.delete(c); }
    if (lastMatched.length === 0) { activeBatchMode = false; activeSelIds.clear(); }

    const validBlockedCids = new Set(cfg.blockedIds || []);
    for (const c of Array.from(blockedSelIds)) { if (!validBlockedCids.has(c)) blockedSelIds.delete(c); }
    if (cfg.blockedIds.length === 0) { blockedBatchMode = false; blockedSelIds.clear(); }

    // 撤销按钮与绿灯区批量工具栏
    const undoBtn = modal.querySelector('#fg_batch_undo_btn');
    if (undoBtn) {
      undoBtn.style.display = lastBatchUndo ? 'inline-block' : 'none';
      if (lastBatchUndo) undoBtn.title = `撤销：${lastBatchUndo.desc}`;
    }
    const activeBatchBtn = modal.querySelector('#fg_active_batch_btn');
    const activeBatchBar = modal.querySelector('#fg_active_batch_bar');
    if (activeBatchBtn) {
      activeBatchBtn.style.display = (lastMatched.length >= 2 || activeBatchMode) ? 'inline-block' : 'none';
      activeBatchBtn.textContent = activeBatchMode ? '退出批量' : '批量管理';
      activeBatchBtn.className = activeBatchMode ? 'fg-btn sm green' : 'fg-btn sm sec';
    }
    if (activeBatchBar) {
      activeBatchBar.style.display = activeBatchMode ? 'flex' : 'none';
      if (activeBatchMode) {
        const selCount = activeSelIds.size;
        const dropCount = Math.max(0, lastMatched.length - selCount);
        const selAllBtn = modal.querySelector('#fg_active_sel_all');
        const blkSelBtn = modal.querySelector('#fg_active_blk_sel');
        const keepSelBtn = modal.querySelector('#fg_active_keep_sel');
        if (selAllBtn) selAllBtn.textContent = (selCount > 0 && selCount === lastMatched.length) ? '取消全选' : `全选 (${lastMatched.length})`;
        if (blkSelBtn) {
          blkSelBtn.disabled = selCount === 0;
          blkSelBtn.textContent = `屏蔽所选 (${selCount})`;
        }
        if (keepSelBtn) {
          keepSelBtn.disabled = selCount === 0 || dropCount === 0;
          keepSelBtn.textContent = dropCount > 0 && selCount > 0 ? `只留所选 (${selCount}，屏蔽其余${dropCount})` : `只留所选 (${selCount})`;
        }
      }
    }

    const chips = modal.querySelector('#fg_active_chips');
    const activeDetail = modal.querySelector('#fg_active_detail');
    if (chips) {
      chips.innerHTML = '';
      if (activeDetail && (lastMatched.length === 0 || activeBatchMode)) {
        activeDetail.style.display = 'none';
        activeDetail.innerHTML = '';
        activeDetail.removeAttribute('data-idx');
      }
      if (lastMatched.length === 0) {
        chips.innerHTML = '<span class="fg-muted">当前未命中角色（中转书保持零误触空状态）</span>';
      } else {
        for (const item of lastMatched) {
          const targetCid = item.cid || recordIds[item.idx];
          const chip = topDoc.createElement('span');
          const isSel = activeBatchMode && targetCid && activeSelIds.has(targetCid);
          chip.className = (item.pinned ? 'fg-chip pin' : 'fg-chip') + (activeBatchMode ? ' selectable' : '') + (isSel ? ' sel' : '');
          chip.style.cursor = 'pointer';
          if (activeBatchMode) {
            chip.title = '点击勾选 / 取消勾选';
            chip.textContent = `${isSel ? '☑ ' : '☐ '}${item.pinned ? '★ ' : ''}${cleanDisplayCharName(item.name)} (${item.matchedKeys[0] || ''})`;
            chip.addEventListener('click', () => {
              if (!targetCid) return;
              if (activeSelIds.has(targetCid)) activeSelIds.delete(targetCid);
              else activeSelIds.add(targetCid);
              updatePanelUI();
            });
          } else {
            chip.title = `点击查看完整触发条件与写入内容（本次命中：${item.matchedKeys.join(', ')}）`;
            chip.textContent = `${item.pinned ? '★ ' : '✦ '}${cleanDisplayCharName(item.name)} (${item.matchedKeys[0] || ''})`;
            chip.addEventListener('click', () => {
              if (!activeDetail) return;
              const curKey = activeDetail.getAttribute('data-idx');
              if (activeDetail.style.display !== 'none' && curKey === String(item.idx)) {
                activeDetail.style.display = 'none';
                activeDetail.removeAttribute('data-idx');
                return;
              }
              const tInfo = describeCharTriggerInfo(item.idx);
              if (!tInfo) return;
              activeDetail.setAttribute('data-idx', String(item.idx));
              activeDetail.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><strong>${escapeHtml(cleanDisplayCharName(tInfo.name))} · 触发条件详情</strong><button type="button" class="fg-btn sm sec" id="fg_close_active_detail">收起</button></div>${buildTriggerDetailHTML(tInfo, item.matchedKeys)}`;
              activeDetail.style.display = 'block';
              const clsBtn = activeDetail.querySelector('#fg_close_active_detail');
              if (clsBtn) clsBtn.addEventListener('click', () => { activeDetail.style.display = 'none'; activeDetail.removeAttribute('data-idx'); });
            });
            const rm = topDoc.createElement('button');
            rm.type = 'button';
            rm.textContent = '×';
            rm.title = item.pinned ? '移出手动中转' : '关掉此误触发（省 Token）';
            rm.addEventListener('click', (ev) => {
              ev.stopPropagation();
              if (item.pinned) {
                snapshotBatchUndo(`移出手动 ${item.name}`);
                cfg.pinnedIds = cfg.pinnedIds.filter((x) => x !== targetCid);
                saveCfg();
                runSync(true, '移出手动');
              } else if (targetCid) {
                snapshotBatchUndo(`屏蔽 ${item.name}`);
                if (!cfg.blockedIds.includes(targetCid)) cfg.blockedIds.push(targetCid);
                saveCfg();
                runSync(true, `手动关掉 ${item.name}`);
              }
            });
            chip.appendChild(rm);
          }
          chips.appendChild(chip);
        }
      }
    }

    // 渲染独立「屏蔽名单」卡片（支持精准批量恢复 + 本楼命中自动置顶 + 筛选全选）
    const blkTitle = modal.querySelector('#fg_blocked_title');
    const blkSearchRow = modal.querySelector('#fg_blocked_search_row');
    const blkSearchInput = modal.querySelector('#fg_blocked_search');
    const blkChips = modal.querySelector('#fg_blocked_chips');
    const clearBlkBtn = modal.querySelector('#fg_clear_blocks');
    const clearBlkCard = modal.querySelector('#fg_clear_blocks_card');
    const blkBatchBtn = modal.querySelector('#fg_blk_batch_btn');
    const blkBatchBar = modal.querySelector('#fg_blk_batch_bar');
    const blkFloorBtn = modal.querySelector('#fg_blk_floor_btn');
    const blkSelFloorBtn = modal.querySelector('#fg_blk_sel_floor');
    const blkSelVisBtn = modal.querySelector('#fg_blk_sel_vis');
    const blkRestoreSelBtn = modal.querySelector('#fg_blk_restore_sel');

    const hasBlocks = cfg.blockedIds.length > 0;
    const floorHitMap = new Map();
    for (const fh of lastBlockedFloorHits) {
      if (validBlockedCids.has(fh.cid)) floorHitMap.set(fh.cid, fh);
    }
    const floorHitCount = floorHitMap.size;

    if (blkTitle) {
      blkTitle.textContent = `🚫 屏蔽名单（${cfg.blockedIds.length} 人${floorHitCount > 0 ? ` · 本楼命中 ${floorHitCount} 人` : ''}）`;
    }
    if (clearBlkBtn) clearBlkBtn.style.display = hasBlocks ? 'inline-block' : 'none';
    if (clearBlkCard) clearBlkCard.style.display = hasBlocks ? 'inline-block' : 'none';
    if (blkBatchBtn) {
      blkBatchBtn.style.display = (cfg.blockedIds.length >= 2 || blockedBatchMode) ? 'inline-block' : 'none';
      blkBatchBtn.textContent = blockedBatchMode ? '退出批量' : '批量恢复';
      blkBatchBtn.className = blockedBatchMode ? 'fg-btn sm green' : 'fg-btn sm sec';
    }
    if (blkFloorBtn) {
      blkFloorBtn.style.display = floorHitCount > 0 ? 'inline-block' : 'none';
      blkFloorBtn.textContent = blockedBatchMode ? `选中本楼命中 (${floorHitCount})` : `恢复本楼命中 (${floorHitCount})`;
    }
    if (blkSearchRow) blkSearchRow.style.display = (cfg.blockedIds.length >= 2 || blockedBatchMode) ? 'flex' : 'none';

    const visibleBlockedIds = [];
    if (blkChips) {
      if (!hasBlocks) {
        blkChips.innerHTML = '<span class="fg-muted">暂无屏蔽角色（在上方命中胶囊点 × 或使用「批量管理」可屏蔽误触发，随时可在这里精准恢复）</span>';
      } else {
        const bq = (blkSearchInput && blkSearchInput.value ? blkSearchInput.value : '').trim().toLowerCase();
        blkChips.innerHTML = '';
        // 本楼命中的已屏蔽角色自动排在最前面
        const orderedBlocked = [...cfg.blockedIds].sort((a, b) => {
          const ha = floorHitMap.has(a) ? 0 : 1;
          const hb = floorHitMap.has(b) ? 0 : 1;
          return ha - hb;
        });
        let shown = 0;
        for (const bid of orderedBlocked) {
          const bIdx = idToIdx.get(bid);
          const bName = (bIdx !== undefined && records[bIdx]) ? cleanDisplayCharName(records[bIdx][0]) : bid.split('::').pop();
          const bWork = (bIdx !== undefined && recordWorkTag[bIdx] && workByTag.get(recordWorkTag[bIdx]))
            ? workByTag.get(recordWorkTag[bIdx]).cnLabel
            : '';
          if (bq && !bName.toLowerCase().includes(bq) && !bWork.toLowerCase().includes(bq) && !bid.toLowerCase().includes(bq)) {
            continue;
          }
          shown++;
          visibleBlockedIds.push(bid);
          const isFloorHit = floorHitMap.has(bid);
          const isSel = blockedBatchMode && blockedSelIds.has(bid);
          const bChip = topDoc.createElement('span');
          bChip.className = 'fg-chip blk' + (isFloorHit ? ' floor-hit' : '') + (blockedBatchMode ? ' selectable' : '') + (isSel ? ' sel' : '');
          bChip.style.cursor = 'pointer';
          if (blockedBatchMode) {
            bChip.title = `点击勾选 / 取消勾选「${bName}」`;
            bChip.innerHTML = `${isSel ? '☑ ' : '☐ '}${escapeHtml(bName)}${bWork ? ` · ${escapeHtml(bWork)}` : ''}${isFloorHit ? '<span class="fg-floor-tag">本楼</span>' : ''}`;
            bChip.addEventListener('click', () => {
              if (blockedSelIds.has(bid)) blockedSelIds.delete(bid);
              else blockedSelIds.add(bid);
              updatePanelUI();
            });
          } else {
            bChip.title = `点击恢复「${bName}」的自动触发`;
            bChip.innerHTML = `${escapeHtml(bName)}${bWork ? ` · ${escapeHtml(bWork)}` : ''}${isFloorHit ? '<span class="fg-floor-tag">本楼</span>' : ''} ↺`;
            bChip.addEventListener('click', () => {
              snapshotBatchUndo(`恢复 ${bName}`);
              cfg.blockedIds = cfg.blockedIds.filter((x) => x !== bid);
              saveCfg();
              runSync(true, `恢复 ${bName}`);
            });
          }
          blkChips.appendChild(bChip);
        }
        if (shown === 0) blkChips.innerHTML = '<span class="fg-muted">屏蔽名单里没有匹配该关键词的角色</span>';
      }
    }

    if (blkBatchBar) {
      blkBatchBar.style.display = blockedBatchMode ? 'flex' : 'none';
      if (blockedBatchMode) {
        const visAllSel = visibleBlockedIds.length > 0 && visibleBlockedIds.every((c) => blockedSelIds.has(c));
        if (blkSelVisBtn) {
          blkSelVisBtn.setAttribute('data-vis-ids', visibleBlockedIds.join('\n'));
          blkSelVisBtn.disabled = visibleBlockedIds.length === 0;
          blkSelVisBtn.textContent = visAllSel ? `取消当前筛选 (${visibleBlockedIds.length})` : `全选当前筛选 (${visibleBlockedIds.length})`;
        }
        if (blkSelFloorBtn) {
          blkSelFloorBtn.style.display = floorHitCount > 0 ? 'inline-block' : 'none';
          const floorAllSel = floorHitCount > 0 && Array.from(floorHitMap.keys()).every((c) => blockedSelIds.has(c));
          blkSelFloorBtn.textContent = floorAllSel ? `取消本楼命中 (${floorHitCount})` : `选中本楼命中 (${floorHitCount})`;
        }
        if (blkRestoreSelBtn) {
          const selN = blockedSelIds.size;
          blkRestoreSelBtn.disabled = selN === 0;
          blkRestoreSelBtn.textContent = `恢复所选 (${selN})`;
        }
      }
    }
  }

  function cleanupUI() {
    isDestroyed = true;
    try { if (typeof stopEggImageObserver === 'function') stopEggImageObserver(); } catch {}
    try { if (typeof closeEggDB === 'function') closeEggDB(); } catch {}
    if (legacyMigrateTimer) { clearTimeout(legacyMigrateTimer); legacyMigrateTimer = null; }
    terminateScanWorker();
    if (perfStats.fpsRafId) { cancelAnimationFrame(perfStats.fpsRafId); perfStats.fpsRafId = 0; perfStats.fpsActive = false; }
    if (debounceTimer) clearTimeout(debounceTimer);
    if (toastTimer) clearTimeout(toastTimer);
    if (workSearchTimer) clearTimeout(workSearchTimer);
    if (charSearchTimer) clearTimeout(charSearchTimer);
    if (blkSearchTimer) clearTimeout(blkSearchTimer);
    if (outfitSearchTimer) clearTimeout(outfitSearchTimer);
    for (const st of eventStops) {
      try { if (st && typeof st.stop === 'function') st.stop(); } catch {}
    }
    eventStops = [];
    try {
      const cur = topWin[CTRL_KEY];
    try { if (restoreChatu8Emit) restoreChatu8Emit(); } catch {}
    try { if (perfLongTaskObs) { perfLongTaskObs.disconnect(); perfLongTaskObs = null; } } catch {}
    try { if (typeof AtlasBus !== "undefined" && AtlasBus.clear) AtlasBus.clear(); } catch {}
    try { if (typeof atlasPublicApi !== "undefined" && topWin.FanworkAtlasAPI === atlasPublicApi) delete topWin.FanworkAtlasAPI; } catch {}
      if (!cur || cur.instanceId === INSTANCE_ID) purgeStaleDOM();
    } catch { purgeStaleDOM(); }
    try {
      if (topWin[CTRL_KEY] && topWin[CTRL_KEY].instanceId === INSTANCE_ID) {
        delete topWin[CTRL_KEY];
      }
    } catch {}
  }


  let restoreChatu8Emit = null;
  const preGenPassedPayloads = new WeakSet();
  function installChatu8PreGenGate() {
    if (restoreChatu8Emit) return;
    try {
      const ctx = getSTContext();
      const es = ctx && ctx.eventSource;
      if (!es || typeof es.emit !== 'function') return;
      if (es.emit.__fgPreGenWrapped) return;
      const origEmit = es.emit;
      const wrappedEmit = function (eventName, ...args) {
        if (
          eventName === 'generate-image-request' &&
          !isDestroyed &&
          cfg.enabled &&
          cfg.autoSelectBook &&
          records.length > 0 &&
          args[0] && typeof args[0] === 'object' && typeof args[0].prompt === 'string' &&
          !preGenPassedPayloads.has(args[0]) &&
          (debounceTimer || syncing)
        ) {
          preGenPassedPayloads.add(args[0]);
          if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
            scheduledForce = false;
          }
          const syncPromise = (async () => {
            try {
              if (syncing) {
                const waitStart = Date.now();
                while (syncing && Date.now() - waitStart < 1500) {
                  await new Promise((r) => setTimeout(r, 25));
                }
              }
              if (!isDestroyed) {
                await Promise.race([
                  runSync(false, '生图前拦截同步'),
                  new Promise((r) => setTimeout(r, 1500)),
                ]);
              }
            } catch {}
            return origEmit.apply(this, [eventName, ...args]);
          })();
          return syncPromise;
        }
        return origEmit.apply(this, [eventName, ...args]);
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

  function bindEvents() {
    if (typeof eventOn !== 'function') return;
    const listen = (ev, fn) => {
      if (!ev) return;
      try {
        const res = eventOn(ev, fn);
        if (res && typeof res.stop === 'function') eventStops.push(res);
      } catch {}
    };
    if (typeof tavern_events !== 'undefined') {
      listen(tavern_events.MESSAGE_RECEIVED, () => scheduleSync(200, '收到AI回复'));
      listen(tavern_events.MESSAGE_SENT, () => {
        if (cfg.scanRole === 'all') scheduleSync(200, '发送消息');
        if (typeof onEggGenerationTriggered === 'function') onEggGenerationTriggered('发送消息');
      });
      listen(tavern_events.MESSAGE_EDITED, () => scheduleSync(250, '编辑消息'));
      listen(tavern_events.MESSAGE_SWIPED, () => { scheduleSync(250, '切换回复'); if (typeof onEggGenerationTriggered === 'function') onEggGenerationTriggered('切换回复'); });
      if (tavern_events.GENERATION_STARTED) listen(tavern_events.GENERATION_STARTED, () => { if (typeof onEggGenerationTriggered === 'function') onEggGenerationTriggered('开始生成'); });
      listen(tavern_events.MESSAGE_DELETED, () => scheduleSync(250, '删除消息'));
      listen(tavern_events.CHAT_CHANGED, () => {
        chatSessionEpoch++;
        lastSyncSig = '';
        activeBatchMode = false;
        blockedBatchMode = false;
        activeSelIds.clear();
        blockedSelIds.clear();
        scheduleSync(400, '切换聊天');
      });
    }
    installChatu8PreGenGate();
    if (typeof getButtonEvent === 'function') {
      listen(getButtonEvent(BUTTON_NAME), toggleModal);
    }
  }

  async function init() {
    try {
      const prev = topWin[CTRL_KEY];
      if (prev && prev.instanceId !== INSTANCE_ID && typeof prev.destroy === 'function') {
        prev.destroy();
      }
      topWin[CTRL_KEY] = { version: SCRIPT_VERSION, instanceId: INSTANCE_ID, destroy: cleanupUI };
    } catch {}
    mountUI();
    bindEvents();
    if (eggCfg.enabled) startEggImageObserver();
    try {
      const __idbT0 = performance.now();
      const [saved, bakExists] = await Promise.all([loadPackFromDB(), hasBackupInDB().catch(() => false)]);
      perfStats.idbLoadMs = Number((performance.now() - __idbT0).toFixed(1));
      if (isDestroyed) return;
      hasBackup = Boolean(bakExists);
      const hasDiyCustomOnBoot = Array.isArray(cfg.diyCustomChars) && cfg.diyCustomChars.length > 0;
      if (saved && Array.isArray(saved.records) && saved.records.length > 0) {
        buildIndex(saved);
        updatePanelUI();
        scheduleSync(800, '启动自动扫描');
      } else if (hasDiyCustomOnBoot) {
        buildIndex({ version: 'diy-only', count: 0, volumes: [], records: [], workMeta: {}, outfits: [] });
        updatePanelUI();
        scheduleSync(800, '启动自动扫描');
      }
    } catch (err) {
      lastDiag.worldbookStatus = `IndexedDB 提示：${err && err.message ? err.message : String(err)}`;
      updatePanelUI();
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      RELAY_BOOK_NAME,
      cleanTavernText,
      cleanDisplayCharName,
      buildCloudCandidateUrls,
      applySelectionContainer,
      resolveRelativeUrl,
      buildIndex,
      normalizeImportedRecords,
      computeCanonicalId,
      healthAuditRecords,
      deduplicateCurrentRecords,
      mergePackRecords,
      getPinnedIds: () => cfg.pinnedIds,
      setPinnedIds: (ids) => { cfg.pinnedIds = ids; },
      getBlockedIds: () => cfg.blockedIds,
      setBlockedIds: (ids) => { cfg.blockedIds = ids; },
      getIdToIdx: () => idToIdx,
      scanTextForMatches,
      getRecentChatPayload,
      formatFloorLabel,
      describeCharTriggerInfo,
      scanBlockedHitsInText,
      setSkipGreeting: (v) => { cfg.skipGreeting = Boolean(v); },
      getWorkCatalog: () => workCatalog,
      getFilteredSortedWorks,
      setCatFilter: (c, s = 'all', sort = 'year_desc') => { selectedCat = c; selectedSub = s; workSortMode = sort; },
      setScopeWorks: (arr) => { cfg.scopeWorks = arr; },
      setScopeMode: (m) => { cfg.scopeMode = m === 'home_plus_all' ? 'home_plus_all' : 'only'; },
      setScopeSingleTrigger: (v) => { cfg.scopeSingleTrigger = v !== false; },
      getScopeExtraMap,
      getPackMeta: () => packMeta,
      getCurrentPackSnapshot,
      RE_SKIN_PAREN_GLOBAL,
      init,
      toggleModal,
      cleanupUI,
      matchSingleKey,
      findChatu8Config,
      findChatu8DnaConfig,
      computeChatu8DnaCardKey,
      syncChatu8Whitelist,
      importMergePack,
      downloadCloudPack,
      getOutfitsCount: () => outfits.length,
      getRecords: () => records,
      extractCharTraits,
      inferWorkRegion,
      getWorkEra,
      setRegionEraFilter: (reg = 'all', era = 'all') => { selectedRegion = reg; selectedEra = era; },
    };
    return;
  }


  // -------------------- v2.7.0 可扩展插槽（事件总线 / 卡片动作 / 声明式配置 / 页签注册 / 外部互通 API） --------------------
  const AtlasBus = (() => {
    const map = new Map();
    return {
      on(ev, fn) { if (!map.has(ev)) map.set(ev, new Set()); map.get(ev).add(fn); return () => map.get(ev)?.delete(fn); },
      off(ev, fn) { map.get(ev)?.delete(fn); },
      clear() { map.clear(); },
      emit(ev, payload) { const s = map.get(ev); if (!s) return; for (const fn of s) { try { fn(payload); } catch {} } },
    };
  })();
  const AtlasCardActions = {
    _reg: { char: [], outfit: [] },
    register(scope, def) {
      if (!this._reg[scope] || !def || !def.id) return;
      this._reg[scope] = this._reg[scope].filter((x) => x.id !== def.id);
      this._reg[scope].push(def);
    },
    list(scope) { return (this._reg[scope] || []).slice(); },
  };
  const AtlasTabs = {
    _reg: [],
    register(def) {
      if (!def || !def.id) return;
      this._reg = this._reg.filter((x) => x.id !== def.id);
      this._reg.push(def);
    },
    list() { return this._reg.slice(); },
  };
  const CONFIG_SCHEMA = [
    { key: 'enabled', type: 'boolean', default: true, label: '启用自动绿灯扫描' },
    { key: 'enableOutfits', type: 'boolean', default: true, label: '启用独立服装区' },
    { key: 'outfitAutoTrigger', type: 'boolean', default: false, label: '服装正文自动触发' },
    { key: 'smartSkinFilter', type: 'boolean', default: true, label: '智能防重复皮肤过滤' },
    { key: 'skipGreeting', type: 'boolean', default: true, label: '跳过第 0 楼开场白' },
  ];
  const atlasPublicApi = {
    version: SCRIPT_VERSION,
    getStats: () => ({
      version: SCRIPT_VERSION,
      packVersion: (packMeta && packMeta.version) || '',
      chars: records.length,
      works: workByTag.size,
      outfits: outfits.length,
      taxonomyWorks: Object.keys(packWorkTaxonomy || {}).length,
      scopeAliasesWorks: (packMeta && packMeta.scopeAliases) ? Object.keys(packMeta.scopeAliases).length : 0,
      scopeAliasesMeta: (packMeta && packMeta.scopeAliasesMeta) || null,
      charHotSplit: isHotSplitMode,
      outfitHotSplit: isOutfitHotSplitMode,
      sharded: isShardedStoreMode,
    }),
    searchChars: (query, limit = 30) => {
      const q = String(query || '').trim().toLowerCase();
      if (!q || records.length === 0) return [];
      const out = [];
      for (let i = 0; i < records.length && out.length < limit; i++) {
        const r = records[i];
        if ((r[0] && r[0].toLowerCase().includes(q)) || (Array.isArray(r[1]) && r[1].some((k) => String(k).toLowerCase().includes(q)))) {
          out.push({ idx: i, cid: recordIds[i], name: r[0], wtag: recordWorkTag[i] || '', keys: r[1] || [] });
        }
      }
      return out;
    },
    getRandomChar: (wtag = '') => {
      const pool = wtag && workByTag.has(wtag) ? workByTag.get(wtag).indices : null;
      const n = pool ? pool.length : records.length;
      if (n === 0) return null;
      const idx = pool ? pool[Math.floor(Math.random() * n)] : Math.floor(Math.random() * n);
      const r = records[idx];
      return r ? { idx, cid: recordIds[idx], name: r[0], wtag: recordWorkTag[idx] || '', keys: r[1] || [] } : null;
    },
    getCharDetail: async (cidOrIdx) => {
      const ver = indexVersion;
      const idx = typeof cidOrIdx === 'number' ? cidOrIdx : idToIdx.get(String(cidOrIdx));
      if (idx === undefined || idx < 0 || idx >= records.length) return null;
      const r = records[idx];
      const snap = { idx, cid: recordIds[idx], name: r[0], wtag: recordWorkTag[idx] || '', keys: Array.isArray(r[1]) ? r[1].slice() : [], sec: Array.isArray(r[2]) ? r[2].slice() : [] };
      const cmap = await fetchCharContentsByIndices([idx]);
      if (indexVersion !== ver || isDestroyed) return null;
      return { ...snap, content: cmap.get(idx) || r[3] || '' };
    },
    getOutfitDetail: async (oidOrIdx) => {
      const ver = indexVersion;
      const idx = typeof oidOrIdx === 'number' ? oidOrIdx : outfitIdToIdx.get(String(oidOrIdx));
      if (idx === undefined || idx < 0 || idx >= outfits.length) return null;
      const o = outfits[idx];
      const snap = { idx, oid: outfitIds[idx], name: o[0], wtag: o[5] || '', cat: o[6] || '', workCn: o[7] || '', otag: o[8] || '', odet: o[9] || '', taxSubs: Array.isArray(o[10]) ? o[10].slice() : [] };
      const omap = await fetchOutfitContentsByIndices([idx]);
      if (indexVersion !== ver || isDestroyed) return null;
      return { ...snap, content: omap.get(idx) || o[3] || '' };
    },
    bus: AtlasBus,
    cardActions: AtlasCardActions,
    tabs: AtlasTabs,
    configSchema: CONFIG_SCHEMA,
  };
  atlasPublicApi.egg = {
    apiVersion: 1,
    getCfg: () => ({ ...eggCfg, slotQuotas: { ...(eggCfg.slotQuotas || { content: 1, outfit: 1, persona: 1 }) } }),
    rollOne: eggRollOne,
    rollBatch: eggRollBatch,
    getActiveBundle: eggGetActiveBundle,
    buildPayload: (target) => {
      const list = Array.isArray(target) ? target : (target ? [target] : eggGetActiveBundle());
      if (!list.length) return '';
      if (list.length === 1) return buildEggWorldbookContent(list[0]);
      return list.map((it, idx) => `--- 彩蛋 #${idx + 1} ---\n${buildEggWorldbookContent(it)}`).join('\n\n');
    },
    onRotate: eggOnRotate,
    importFile: eggImportFile,
    importFromCloudUrl: eggImportFromCloudUrl,
    getHistory: () => eggSendHistory.slice(),
    clearHistory: () => { eggClearSendHistory(); },
  };
  try { topWin.FanworkAtlasAPI = atlasPublicApi; } catch {}

  if (typeof $ === 'function') {
    $(() => { init(); });
    $(window).on('pagehide', cleanupUI);
  } else {
    setTimeout(init, 300);
    window.addEventListener('pagehide', cleanupUI);
  }
})();