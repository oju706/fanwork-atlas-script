  // pri 双核 4–9、14、15 与 17。目录、配额文本、拍立得三档、手札/整页信笺版式、彩蛋互动5档与门控语义对齐导演台 v2.7。计算阶段不改动宿主对象。
  const DirectorDualCore = (() => {
    const SV_OPEN = '{@' + 'setvar::';
    const SV_CLOSE = '@}';
    const REQUIRED_DUAL_VARS = ['引擎', '创作模式', '生图数量', '气泡开关', '彩蛋开关'];
    const CARRIER_TEXT_FIELD = '载体独立控字专规';
    const CARRIER_TEXT_DEFAULT = '当前各载体画内文字状态均跟随全局文字开关（未单独覆写单载体有字/无字；⑤风味杂志固定跟随全局文字开关）。';
    const UNIVERSAL_ATTACH_FIELD = '通用画外互动挂件协议';
    const UNIVERSAL_ATTACH_DEFAULT = '<!-- 当前未开启跨载体画外挂件 -->';
    const POLAROID_CARRIER_OFF_TEXT = '⚠️当前已单独指定【①拍立得=🔇画内无字】：凡抽中拍立得相卡时 100% 严禁写 `chinese text / Text:`，且该图全员 `<uc>` 必加 `text, chinese text, english text`';
    const CARRIER_TEXT_LABELS = Object.freeze({
      s_base: '纯净无框原画底盘',
      polaroid: '①拍立得',
      postcard: '②明信片',
      movie: '③电影黑边',
      adv: '④ADV底栏',
      funframe: '⑥大头贴/雾面',
      tweet: '⑦动态推文',
      folio: '⑧秘藏手札',
      m_base: '常规黑白沟槽漫画底盘',
      m_polaroid: '①拍立得拼贴页',
      m_postcard: '②明信片集锦页',
      m_movie: '③电影黑边高潮页',
      m_folio: '④多格秘藏手札拼贴页',
    });
    const CARRIER_TEXT_KEYS = Object.freeze(Object.keys(CARRIER_TEXT_LABELS));
    const CARD_TEXT_CARRIERS = new Set(['tweet', 'folio', 'm_folio']);
    const MODE_TO_CARRIER_KEY = Object.freeze({
      单格_纯插图: 's_base', 单格_拍立得: 'polaroid', 单格_明信片: 'postcard',
      单格_剧场版: 'movie', 单格_ADV: 'adv', 单格_推文: 'tweet', 单格_手札: 'folio',
      多格_纯漫画: 'm_base', 多格_拍立得: 'm_polaroid', 多格_明信片: 'm_postcard', 多格_手札: 'm_folio',
    });
    const EGG_CARRIER_TO_TEXT_KEY = Object.freeze({
      纯画作: 's_base', 分格小漫: 'm_base', 拍立得: 'polaroid', 明信片: 'postcard',
      电影黑边: 'movie', ADV游戏框: 'adv', 番外推文: 'tweet', 双格手札: 'folio', 整页笔记: 'folio',
    });
    const POLAROID_FIELDS = ['拍立得风味档位', '拍立得导演风味说明', '拍立得正向风味Tag', '拍立得轮换文字指令', '拍立得负面追加Tag'];
    const PROTOCOL_FIELDS = ['单格轮换前端附加协议', '多格轮换前端附加协议', '多格手札文字指令', '多格手札前端附加协议'];
    const FOLIO_LAYOUT_FIELDS = ['手札内页版式', '单格手札内页规则说明', '单格手札思维链提示', '单格手札前端附加协议'];
    const EGG_MODE_FIELDS = ['彩蛋互动形态', '彩蛋形式与前端互动专规'];
    const WARDROBE_FIELDS = ['服装演出模式', '服装演出适用性别', '服装演出全局专规'];
    const SPICY_FIELDS = ['背面本子题材', '背面本子人数', '背面本子服装'];
    const SPICY_GENRES = { 百变混搭: '🎲 全混搭', 百合芳华: '🌸 百合', 美少女群芳: '👯‍♀️ N美少女', 纯欲私房: '💋 纯欲', 纯爱反差: '💕 纯爱', NTR背德: '😈 NTR', 恶堕调教: '⛓️ 恶堕' };
    const SPICY_CASTS = { 随题材自由: '🔀 智能', 单人独角: '👤 1人', 双人对手: '👥 2人', 多人簇拥: '👯‍♀️ 3~N人' };
    const SPICY_ATTIRES = { 随题材换装: '🎲 轮换', 漆皮兔女郎: '🐰 兔女郎', 项圈吊带袜: '⛓️ 项圈吊带', 魔改羞耻服: '🎀 真空魔改', 半褪正装残片: '👔 半褪正装', 赤诚铭印: '🔥 仅留婚戒丝袜' };
    const LINGERIE_RULE_ANCHOR = '严禁在常规平视图退回穿 base 原装';
    const WARDROBE_MODE_TIERS = [
      { key: '原装', label: '👗 按剧情正常穿' },
      { key: '内衣走光', label: '🎀 内衣走光', minGen: 22 },
      { key: '色气暴改', label: '🔥 真空擦边走光' },
      { key: '直球走光', label: '💋 真空直球走光' },
      { key: '泳装', label: '👙 专属泳装' },
    ];
    const WARDROBE_GENDER_TIERS = [
      { key: '仅女角', label: '只改女角' },
      { key: '仅男角', label: '只改男角' },
      { key: '男女全员', label: '男女都改' },
    ];
    const MULTILINE_FIELDS = new Set([...PROTOCOL_FIELDS, UNIVERSAL_ATTACH_FIELD, '单格手札内页规则说明', '单格手札前端附加协议', '彩蛋形式与前端互动专规', '服装演出全局专规']);
    const MODES = [
      ['单格_轮换','🎲','自选轮换','普通插画之间穿插你选择的照片、手札等画面。','定制轮换'],
      ['单格_推文','🐦','动态推文','做成社交动态，开启文字与互动显示后可看评论。','动态推文帖'],
      ['单格_手札','📔','手札','画成手账贴画，开启文字后可翻看笔记内页。','秘藏手札'],
      ['单格_纯插图','🖼️','纯插图','每张画一幅完整插画，可加对白或保留纯画面。'],
      ['单格_ADV','🎮','游戏对话框','台词放在底部的游戏对话框里，不用圆气泡。','ADV台词栏'],
      ['单格_拍立得','📸','拍立得','照片加白边，可调手写字、贴纸或保留纯白框。'],
      ['单格_明信片','✉️','明信片','加邮戳和卡片边框，开启文字可写寄语。'],
      ['单格_剧场版','🎬','电影黑边','画面上下加电影黑边，开启文字可配字幕。','剧场版黑边'],
      ['单格_杂志','📕','杂志封面','角色登上杂志封面，开启文字可加刊头和标题。','风味杂志特刊'],
      ['多格_轮换','🎲','自选轮换','漫画页中穿插照片拼贴、手札或电影画面。','定制轮换'],
      ['多格_纯漫画','📖','纯漫画','用漫画分格讲故事，关键场面可以留一整页。'],
      ['多格_拍立得','📸','拍立得集','把几张白边照片拼成一页，像连拍相册。'],
      ['多格_明信片','✉️','明信片集','把多张明信片排在一页，记录不同片段。'],
      ['多格_手札','📔','手札拼贴','每页放多张手账贴画，可配翻页笔记。','手札拼贴集'],
    ].map(([key,icon,label,desc,alias]) => {
      const engine = key.split('_')[0];
      return { key, engine, group:engine, icon, label, desc, alias, short:engine + '·' + label };
    });

    const POLAROID_TIERS = [
      { key: '随剧情自动切', label: '🎭 看气氛自动换', toast: '🎭日常轻松画小点缀，战斗严肃自动改黑钢笔字', desc: '日常轻松图画小点缀，一到战斗、受伤或严肃对峙自动去掉贴纸改写冷峻黑钢笔字。' },
      { key: '正剧锋芒', label: '✒️ 严肃无贴纸', toast: '✒️干净白边不画贴纸，只写冷峻黑钢笔字', desc: '干净复古白边，不画任何贴纸和颜文字，只在底边写冷峻黑钢笔字（适合正剧与打戏）。' },
      { key: '轻小表情', label: '✨ 清爽轻点缀', toast: '✨角落1~2个小图案+手写短句', desc: '角落只画 1～2 个小星星或简笔小图案 + 轻松手写短句，干净不挡脸。' },
      { key: '浓Emo贴纸', label: '💖 满框贴纸风', toast: '💖日系拍立得满框涂鸦和表情贴纸', desc: '日系拍立得满框涂鸦、表情贴纸和少女感碎碎念，适合日常甜向或玩梗图。' },
      { key: '纯净无字', label: '🤍 纯白框无字', toast: '🤍只留干净白边，不画贴纸也不写字', desc: '只留干净白边，不画贴纸也不写字（若单独强制开字，则只写干净黑钢笔字）。' },
    ];
    const POLAROID_TIER_KEYS = POLAROID_TIERS.map(t => t.key);

    const POLAROID_BACK_SCOPES = [
      { key: 'off', label: '关闭' },
      { key: 'polaroid', label: '只给拍立得' },
      { key: 'selected', label: '挑 1~2 张图' },
      { key: 'all', label: '每张图都有' },
    ];
    const POLAROID_BACK_FLAVORS = [
      { key: 'random', label: '🎲 混着随机出', desc: '同轮多张图在幕后小故事、互怼破功、闪卡/闲鱼/刮刮乐之间轮流换着出，不重样。' },
      { key: 'story', label: '💗 幕后小故事', desc: '挖正文没写的道具来历、快门前小插曲，附带一句点击显字的涂黑真心话。' },
      { key: 'funny', label: '💬 互怼与花絮', desc: '双人抢笔在背面双色互拆老底，或者片场喊咔、帅不过三秒的幕后花絮。' },
      { key: 'wild', label: '🎪 闪卡/闲鱼/刮刮乐', desc: '随机出 UR/SSR 闪卡与怪物掉宝鉴定、异界闲鱼二手急出贴、点击可刮开的隐藏暗签。' },
    ];
    const SNS_ATTACHMENT_SCOPES = [
      { key: 'tweet', label: '只在推文图' },
      { key: 'selected', label: '挑 1~2 张图' },
      { key: 'all', label: '每张图都加' },
    ];

    const FOLIO_LAYOUT_TIERS = [
      { key: '双格手札', label: '📖 双格手札', toast: '📖上下双格反差手札（100~180字）' },
      { key: '整页笔记', label: '✒️ 整页笔记', toast: '✒️整页连贯信笺笔记（150~350字）' },
      { key: '交替混排', label: '🔀 交替混排', toast: '🔀同轮交替输出双格手札与整页信笺笔记' },
    ];
    const FOLIO_LAYOUT_KEYS = FOLIO_LAYOUT_TIERS.map(t => t.key);

    const EGG_INTERACT_TIERS = [
      { key: '纯画作', label: '🖼️ 纯插画', toast: '🖼️纯插画彩蛋（无附加前端块）' },
      { key: '番外推文', label: '📱 番外推文', toast: '📱平行番外动态推文+角色评论楼' },
      { key: '双格手札', label: '📖 双格手札', toast: '📖平行番外三页双格反差手札' },
      { key: '整页笔记', label: '✒️ 整页笔记', toast: '✒️平行番外150~350字整页信笺笔记' },
      { key: '自动轮抽', label: '🎲 自动轮抽', toast: '🎲每轮自动单选轮抽' },
    ];
    const PEEK_QUOTA_PRESETS = [
      { key: 'light', label: '点缀 1~2 张', ratio: 0.28, desc: '日常慢热剧情偶尔拍一两张走光' },
      { key: 'half', label: '均衡一半', ratio: 0.50, desc: '一半拍常规剧情，一半拍走光角度' },
      { key: 'default70', label: '默认约 7 成', ratio: 0.70, desc: '走光氛围较足，保留约三成常规正脸' },
      { key: 'all', label: '张张全满', ratio: 1.0, desc: '每张都优先找走光构图' },
    ];
    const LINGERIE_FLAVORS = [
      { key: 'natural50', label: '✨ 自然微短', desc: '外衣平地站直平视完全得体（仅 70→50cm 自然微短微松），靠自然动作与摄影机纵深机位瞥见内层蕾丝，绝不内衣外穿。' },
      { key: 'strappy', label: '🔥 精致细肩带蕾丝', desc: '外衣同样平地站直平视完全得体（70→50cm 自然微短微松，禁挖洞高叉），内层贴身穿同色系精致细肩带蕾丝内衣（穿在里面防外穿）。' },
      { key: 'cotton', label: '🤍 清纯棉质日常', desc: '外衣平地站直平视完全得体（70→50cm 自然微短微松），内层贴身穿干净清纯的纯棉小蝴蝶结日常内衣。' },
    ];
    const EGG_CARRIER_CATALOG = [
      { key: '纯画作', icon: '🖼️', label: '纯插画', desc: '单幅干净无外框全屏番外插画，无附加卡片' },
      { key: '分格小漫', icon: '🗯️', label: '分格小漫', desc: '一页 2~4 格连续番外小剧场漫画' },
      { key: '拍立得', icon: '📸', label: '拍立得', desc: '三窄一宽白边相卡（联动拍立得款式）' },
      { key: '明信片', icon: '✉️', label: '明信片', desc: '四边窄白卡纪念明信片，配邮戳与寄语' },
      { key: '电影黑边', icon: '🎬', label: '电影黑边', desc: '上下电影银幕黑遮幅，配片尾台词字幕' },
      { key: 'ADV游戏框', icon: '🎮', label: 'ADV游戏框', desc: 'Galgame 视觉小说底部半透明台词框' },
      { key: '杂志封面', icon: '📰', label: '杂志封面', desc: '单幅特刊杂志封面，配醒目玩梗大标题' },
      { key: '番外推文', icon: '📱', label: '番外推文', desc: '动态推文卡 + 角色围观吐槽评论楼' },
      { key: '双格手札', icon: '📖', label: '双格手札', desc: '可翻页看上下两段嘴硬 vs 涂黑真心话' },
      { key: '整页笔记', icon: '✒️', label: '整页笔记', desc: '可翻页看 150~350 字私密日记或长信' },
    ];
    const EGG_CARRIER_MAP = new Map(EGG_CARRIER_CATALOG.map(c => [c.key, c]));
    const EGG_ASSIGN_MODES = [
      { key: 'unified', label: '📌 统一同一种', desc: '本轮所有彩蛋统一使用下方选中的同一种画面载体。' },
      { key: 'rotate', label: '🎲 每轮自动换', desc: '每画完一轮自动在勾选的载体池里切到下一种。' },
      { key: 'pool_shuffle', label: '🔀 同轮混抽不重样', desc: '彩蛋 ≥2 张时，从勾选池抽出互不重样的载体分给每张彩蛋。' },
      { key: 'per_egg', label: '🎯 逐张指定不同载体', desc: '分别指定第 1 张、第 2 张…每张彩蛋各自使用的载体。' },
    ];
    const CONCRETE_EGG_MODES = [...EGG_CARRIER_CATALOG.map(c => c.key), '逐张独立载体'];
    const EGG_ROTATION_POOL = ['整页笔记', '番外推文', '双格手札'];

    const cleanCustom = (raw, n = 40) => [...String(raw || '').replace(/[\r\n{@}<>]/g, '').trim()].slice(0, n).join('');
    const sanitizeLingerieCustom = raw => cleanCustom(raw, 40);
    const sanitizeEggCustom = raw => cleanCustom(raw, 60);
    const sanitizeSpicyCustom = raw => cleanCustom(raw, 40);
    function sanitizeCarrierTextMap(raw) {
      const out = {};
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
      for (const k of CARRIER_TEXT_KEYS) {
        const v = raw[k];
        if (v === 'on' || v === 'off') out[k] = v;
        else if (v === 'card_only' && CARD_TEXT_CARRIERS.has(k)) out[k] = v;
      }
      return out;
    }
    function resolveCarrierTextState(carrierKey, globalBubble = '开', carrierTextMap = null, polStyle = '') {
      if (!carrierKey || carrierKey === 'magazine') return globalBubble === '关' ? 'off' : 'on';
      const ov = carrierTextMap?.[carrierKey];
      if (ov === 'on' || ov === 'off') return ov;
      if (ov === 'card_only' && CARD_TEXT_CARRIERS.has(carrierKey)) return 'card_only';
      if (carrierKey === 'polaroid' && polStyle === '纯净无字') return 'off';
      return globalBubble === '关' ? 'off' : 'on';
    }
    function parseCarrierTextRuleText(ruleText) {
      const s = String(ruleText || '').trim();
      if (!s || s === CARRIER_TEXT_DEFAULT) return {};
      const out = {};
      for (const [k, lbl] of Object.entries(CARRIER_TEXT_LABELS)) {
        const idx = s.indexOf(lbl + '=[');
        if (idx < 0) continue;
        const start = idx + lbl.length + 2;
        const end = s.indexOf(']', start);
        if (end < 0) continue;
        const tag = s.slice(start, end);
        if (tag.startsWith('跟随全局')) continue;
        if (tag.includes('画内无字·留互动卡') && CARD_TEXT_CARRIERS.has(k)) out[k] = 'card_only';
        else if (tag.includes('无字')) out[k] = 'off';
        else if (tag.includes('有字')) out[k] = 'on';
      }
      return out;
    }
    function buildCarrierTextRuleText(st, carrierTextMap = null) {
      const clean = sanitizeCarrierTextMap(carrierTextMap);
      if (!Object.keys(clean).length || !st || st.gen < 27) return CARRIER_TEXT_DEFAULT;
      let items = [];
      if (st.mode === '单格_轮换' && st.mix) {
        items = [...(st.mix.sBase ? ['s_base'] : []), ...(st.mix.sCarriers || [])];
      } else if (st.mode === '多格_轮换' && st.mix) {
        items = [...(st.mix.mBase ? ['m_base'] : []), ...(st.mix.mCarriers || [])];
      } else if (MODE_TO_CARRIER_KEY[st.mode]) {
        items = [MODE_TO_CARRIER_KEY[st.mode]];
      } else {
        return CARRIER_TEXT_DEFAULT;
      }
      const hasActiveOverride = items.some(k => k !== 'magazine' && Object.hasOwn(clean, k));
      if (!hasActiveOverride) return CARRIER_TEXT_DEFAULT;
      const gLbl = st.bubble === '关' ? '无字' : '有字';
      const segs = items.map(k => {
        if (k === 'magazine') return `⑤风味杂志=[跟随全局:${gLbl}]`;
        const lbl = CARRIER_TEXT_LABELS[k];
        if (!lbl) return '';
        if (!Object.hasOwn(clean, k)) return `${lbl}=[跟随全局:${gLbl}]`;
        const eff = resolveCarrierTextState(k, st.bubble, clean, st.polaroidStyle);
        const isCard = CARD_TEXT_CARRIERS.has(k);
        const tag = eff === 'card_only' ? '📖画内无字·留互动卡' : eff === 'off' ? (isCard ? '🔇全无字' : '🔇画内无字') : '💬有字';
        return `${lbl}=[${tag}]`;
      }).filter(Boolean);
      return segs.length ? `${segs.join('；')}（未列载体跟随全局文字开关，⑤风味杂志固定跟随全局）。` : CARRIER_TEXT_DEFAULT;
    }
    function defaultV23Pref() {
      return {
        peekQuotaMode: 'default70',
        peekExactCount: 3,
        lingerieFlavor: 'natural50',
        lingerieCustomText: '',
        eggAssignMode: 'unified',
        eggUnifiedCarrier: '纯画作',
        eggPoolCarriers: ['拍立得', '番外推文', '双格手札', '整页笔记', '分格小漫'],
        eggPerSlotCarriers: ['拍立得', '番外推文', '整页笔记', '分格小漫', '杂志封面'],
        carrierTextMap: {},
        backCardMode:'text', doubleBackMaxCount:2, doubleBackFlavor:'mix3',
        eggDoubleBack:false, eggDoubleFlavor:'tarot', eggCustomPrompt:'',
        polaroidBackScope: 'polaroid',
        polaroidBackFlavor: 'random',
        snsAttachmentScope: 'tweet',
        polaroidFrontOrnament: true,
        polaroidBackHold: false,
      };
    }
    function normalizeV23Pref(raw) {
      const def = defaultV23Pref();
      if (!raw || typeof raw !== 'object') return def;
      const validPool = Array.isArray(raw.eggPoolCarriers)
        ? [...new Set(raw.eggPoolCarriers.filter(k => EGG_CARRIER_MAP.has(k)))]
        : def.eggPoolCarriers;
      const validSlots = [0, 1, 2, 3, 4].map(i =>
        EGG_CARRIER_MAP.has(raw.eggPerSlotCarriers?.[i]) ? raw.eggPerSlotCarriers[i] : def.eggPerSlotCarriers[i]
      );
      return {
        peekQuotaMode: ['light', 'half', 'default70', 'all', 'exact'].includes(raw.peekQuotaMode) ? raw.peekQuotaMode : def.peekQuotaMode,
        peekExactCount: clampInt(raw.peekExactCount, 1, 30, def.peekExactCount),
        lingerieFlavor: LINGERIE_FLAVORS.some(f => f.key === raw.lingerieFlavor) ? raw.lingerieFlavor : def.lingerieFlavor,
        lingerieCustomText: sanitizeLingerieCustom(raw.lingerieCustomText),
        eggAssignMode: EGG_ASSIGN_MODES.some(m => m.key === raw.eggAssignMode) ? raw.eggAssignMode : def.eggAssignMode,
        eggUnifiedCarrier: EGG_CARRIER_MAP.has(raw.eggUnifiedCarrier) ? raw.eggUnifiedCarrier : def.eggUnifiedCarrier,
        eggPoolCarriers: validPool.length ? validPool : def.eggPoolCarriers.slice(),
        eggPerSlotCarriers: validSlots,
        carrierTextMap: sanitizeCarrierTextMap(raw.carrierTextMap),
        backCardMode:['off','text','double'].includes(raw.backCardMode) ? raw.backCardMode : raw.polaroidBackScope === 'off' ? 'off' : 'text',
        doubleBackMaxCount:Number.isInteger(+raw.doubleBackMaxCount) && +raw.doubleBackMaxCount >= 1 && +raw.doubleBackMaxCount <= 30 ? +raw.doubleBackMaxCount : 2,
        doubleBackFlavor:Object.hasOwn(doubleFlavors,raw.doubleBackFlavor) ? raw.doubleBackFlavor : 'mix3',
        eggDoubleBack:raw.eggDoubleBack === true, eggDoubleFlavor:Object.hasOwn(doubleFlavors,raw.eggDoubleFlavor) ? raw.eggDoubleFlavor : 'tarot',
        eggCustomPrompt:sanitizeEggCustom(raw.eggCustomPrompt),
        polaroidBackScope: POLAROID_BACK_SCOPES.some(x => x.key === raw.polaroidBackScope) ? raw.polaroidBackScope : def.polaroidBackScope,
        polaroidBackFlavor: POLAROID_BACK_FLAVORS.some(x => x.key === raw.polaroidBackFlavor) ? raw.polaroidBackFlavor : def.polaroidBackFlavor,
        snsAttachmentScope: SNS_ATTACHMENT_SCOPES.some(x => x.key === raw.snsAttachmentScope) ? raw.snsAttachmentScope : def.snsAttachmentScope,
        polaroidFrontOrnament: raw.polaroidFrontOrnament !== false,
        polaroidBackHold: raw.polaroidBackHold === true,
      };
    }
    function resolvePeekQuotaCount(totalCountNum, v23Raw) {
      const N = clampInt(totalCountNum, 1, 30, 7);
      const p = normalizeV23Pref(v23Raw);
      if (p.peekQuotaMode === 'exact') return Math.max(1, Math.min(N, p.peekExactCount));
      const preset = PEEK_QUOTA_PRESETS.find(x => x.key === p.peekQuotaMode) || PEEK_QUOTA_PRESETS[2];
      if (preset.key === 'light') return Math.min(N, Math.max(1, Math.min(2, Math.round(N * preset.ratio))));
      if (preset.key === 'all') return N;
      return Math.max(1, Math.min(N, Math.round(N * preset.ratio)));
    }
    function pickShuffledCarriers(pool, count, seedOffset = 0) {
      const clean = Array.isArray(pool) && pool.length ? pool.filter(k => EGG_CARRIER_MAP.has(k)) : ['拍立得', '番外推文', '整页笔记'];
      const src = clean.length ? clean : ['纯画作'];
      const start = Math.abs(Math.trunc(Number(seedOffset) || 0)) % src.length;
      return Array.from({ length: count }, (_, i) => src[(start + i) % src.length]);
    }
    function resolveEggSlotCarriers(eggCountNum, v23Raw, rotIdx = 0) {
      const M = clampInt(eggCountNum, 1, 5, 1);
      const p = normalizeV23Pref(v23Raw);
      if (p.eggAssignMode === 'rotate') {
        const pool = p.eggPoolCarriers.length ? p.eggPoolCarriers : EGG_ROTATION_POOL;
        return Array(M).fill(pool[Math.abs(Math.trunc(Number(rotIdx) || 0)) % pool.length]);
      }
      if (p.eggAssignMode === 'pool_shuffle') return pickShuffledCarriers(p.eggPoolCarriers, M, rotIdx);
      if (p.eggAssignMode === 'per_egg') return p.eggPerSlotCarriers.slice(0, M);
      return Array(M).fill(p.eggUnifiedCarrier);
    }

    const CLASSIC_SINGLE_IDS = ['polaroid', 'postcard', 'movie', 'adv', 'magazine', 'funframe'];
    const SINGLE_MIX_COMMON_TAIL = [
      { id: 'postcard', icon: '✉️', short: '明信片', wl: '②特典纪念明信片(postcard)', bl: '②纪念明信片(postcard)' },
      { id: 'movie', icon: '🎬', short: '电影黑边', wl: '③剧场版电影黑遮幅(letterboxed)', bl: '③电影黑遮幅(letterboxed)' },
      { id: 'adv', icon: '🎮', short: 'ADV底栏', wl: '④视觉小说事件CG底部台词栏(visual novel cg, dialogue box)', bl: '④视觉小说ADV台词栏(dialogue box)' },
      { id: 'magazine', icon: '📕', short: '风味杂志', wl: '⑤全题材主编风味杂志封面/宽幅画报(fake magazine cover)', bl: '⑤杂志封面刊头(magazine cover)' },
      { id: 'funframe', icon: '✨', short: '大头贴/雾面', wl: '⑥大头贴贴纸框(purikura)或取景框/起雾玻璃划字', bl: '⑥大头贴/取景框/雾面划字(purikura/viewfinder)' },
    ];
    const SINGLE_MIX_CATALOG_V8 = [
      { id: 'polaroid', icon: '📸', short: '拍立得', wl: '①拍立得荧光涂鸦相卡(polaroid photo)', bl: '①拍立得相卡(polaroid photo)' },
      ...SINGLE_MIX_COMMON_TAIL,
    ];
    const SINGLE_MIX_CATALOG_V14 = [
      { id: 'polaroid', icon: '📸', short: '拍立得', wl: '①拍立得相卡(polaroid photo)', bl: '①拍立得相卡(polaroid photo)' },
      ...SINGLE_MIX_COMMON_TAIL,
      { id: 'tweet', icon: '🐦', short: '动态推文帖', wl: '⑦动态推文社交帖卡片(fake phone screenshot, social media post)', bl: '⑦动态推文社交帖卡片(social media post)' },
    ];
    const SINGLE_MIX_CATALOG = [
      ...SINGLE_MIX_CATALOG_V14,
      { id: 'folio', icon: '📔', short: '秘藏手札', wl: '⑧秘藏手札和纸胶带贴画页(scrapbook, pastel washi tape corners)', bl: '⑧秘藏手札贴画页(scrapbook)' },
    ];

    const MANGA_MIX_CATALOG_V14 = [
      { id: 'm_polaroid', icon: '📸', short: '拍立得拼贴页', wl: '①整页多格拍立得连拍拼贴页(或单幅拍立得高潮页)', bl: '①拍立得相卡页(polaroid photo)' },
      { id: 'm_postcard', icon: '✉️', short: '明信片集锦页', wl: '②整页多格明信片旅途集锦页(或单幅明信片高潮页)', bl: '②明信片集锦页(postcard)' },
      { id: 'm_movie', icon: '🎬', short: '电影黑边高潮页', wl: '③电影上下黑遮幅(letterboxed)宽银幕高潮页', bl: '③电影黑遮幅页(letterboxed)' },
    ];
    const MANGA_MIX_CATALOG = [
      ...MANGA_MIX_CATALOG_V14,
      { id: 'm_folio', icon: '📔', short: '手札拼贴页', wl: '④整页多格秘藏手札和纸胶带拼贴页(scrapbook mounted prints)', bl: '④秘藏手札拼贴页(scrapbook)' },
    ];

    const RATIO_TIERS = [
      { key: '5:2', label: '5:2 轻点缀', weight: 2 / 7 },
      { key: '4:3', label: '4:3 黄金比', weight: 3 / 7 },
      { key: '3:4', label: '3:4 重炫技', weight: 4 / 7 },
    ];
    const MODE_MAP = new Map(MODES.map(m => [m.key, m]));
    const gateRuleWeakCache = new WeakMap();

    function capabilities(gen) {
      return {
        magazine: gen >= 5,
        mix: gen >= 8,
        polaroidStyle: gen >= 14,
        tweet: gen >= 14,
        folio: gen >= 15,
        folioLayout: gen >= 17,
        eggInteract: gen >= 17,
        v17: gen >= 17,
        wardrobe: gen >= 19,
        wardrobePeek: gen >= 22,
        v23: gen >= 23,
        perCarrierText: gen >= 27,
        universalAttachments: gen >= 31, doubleBack:gen >= 32, spicyVars:gen >= 34,
      };
    }

    function buildWardrobeGlobalVars(modeKey = '原装', genderKey = '仅女角', totalCountNum = 7, v23Raw = null) {
      if (!WARDROBE_MODE_TIERS.some(t => t.key === modeKey) || !WARDROBE_GENDER_TIERS.some(t => t.key === genderKey)) {
        throw new Error('无法识别服装演出模式或适用性别。');
      }
      const pref = normalizeV23Pref(v23Raw);
      const N = clampInt(totalCountNum, 1, 30, 7);
      const K = resolvePeekQuotaCount(N, pref);
      const rest = Math.max(0, N - K);
      const peekQuotaLine = rest === 0
        ? `【3. 本轮走光张数配额（严格执行：本轮共 ${N} 张正片全部 ${N} 张采用走光窥视构图）】拒绝正面立正站桩并严守 #13 禁崩脸极端顶底拍，全部 ${N} 张优先切为俯身撑桌 + \`slight high angle\`、登阶/回眸/交叠腿/抬臂拉伸 + \`slight low angle\` 或微风吹掀衣摆 \`wind lift\` 拍出走光细节。`
        : `【3. 本轮走光张数配额（严格执行：本轮共 ${N} 张正片中精准安排 ${K} 张走光构图，其余 ${rest} 张保持自然常规叙事机位）】挑选动作幅度最顺理成章的 ${K} 张（打散穿插禁连刷，优先俯身撑桌 + \`slight high angle\`、迈步登阶/坐姿交叠腿/抬臂拉伸 + \`slight low angle\`、微风吹掀衣摆 \`wind lift\`）执行走光窥视构图（若为💋真空直球档，仅限在这 ${K} 张兑现 \`wardrobe malfunction, accidental slip\` 意外失守并升入 Explicit 分级）；剩余 ${rest} 张保持常规自然平视/叙事机位正常演出剧情，衣服款式全程一致不变！`;
      const eroticScope = '适用范围为' + genderKey + '。单人衣柜指令优先，标有 🛡️锁原装 的真同人免改。';
      const swimScope = '适用范围为' + genderKey + '（对命中所选性别的同人本尊与原创角色均生效，不受原作服装保护限制；未命中所选性别的角色保持日常原装）。单人衣柜指令优先，单人选择「按剧情正常穿」即豁免。';
      let rule = '【当前全局服装演出：👗 原装剧情服】未在 `<历史前文>` 单独下发【👗衣柜已锁定 / 单人暴改·泳装指令】的角色均按正文与原装设定正常着装；若 `<历史前文>` 下发了某角色的单人衣柜锁定（含无DNA存档的首套原装锁定 `base`）或单人暴改/泳装指令，则对该角色按单人指令执行。';
      if (modeKey === '色气暴改' || modeKey === '直球走光') {
        const isDirect = modeKey === '直球走光';
        const header = isDirect
          ? '【当前全局服装演出：💋 真空直球走光（档2·与擦边走光共用 erotic 衣柜）】'
          : '【当前全局服装演出：🔥 真空擦边走光（档1·色气暴改）】';
        const tierRule = isDirect
          ? `【档2直球失守尺度与分级解封】与档1共用同一套零内衣清凉装无需重画衣服，解除差一毫米遮挡限制：仅在配额选定的那 ${K} 张遇俯身/抬臂/风吹/交叠腿或近景缝隙时直接画出 \`wardrobe malfunction, accidental slip\` 意外走光失守画面并按 #11 升入 \`nsfw, uncensored, rating:explicit\` 解封；其余 ${rest} 张保持常规遮挡不失守；未暴改同框角色的 <uc> 排斥高露肤词防串衣。`
          : `【档1临界擦边尺度与分级托底】配额选定的那 ${K} 张死卡差一毫米临界擦边不直接露点，日常剧情张力拉满；凡画面含真空轮廓或走光隙间时按 #11 保底 \`nsfw, rating:questionable\` 防保守 UC 糊出假抹胸或安全裤；未暴改同框角色的 <uc> 排斥高露肤词防串衣。`;
        rule = [
          header + eroticScope,
          '【1. 内层全真空与禁安全裤封杀】少的更少，布料单调递减，绝对禁止给短款、泳装、内衣、浴巾、已裸或男角赤膊反向添衣。男女分流：女角定妆串必含 `no bra, no panties`，该角 `<uc>` 必压 `bra, panties, safety shorts, bike shorts, undershorts, camisole, bandeau`；男角仅解扣敞怀露胸腹肌与低腰人鱼线，绝不套用女装。',
          '【2. 外层减料与真空视觉证据】100% 保留头颈耳腕招牌配饰、原衣主副色材质及原衣身上的标志图案/手绘粉笔涂鸦印花/格纹刺绣（必须用 1.1::<颜色+具象图案> print/motif:: 同时焊死在母件与第三段衣服小细节中；若原胸口图案位被敞领/分体裁开，必须自然顺移锚定至前襟/胸侧/裙摆/袖面，严禁洗成纯色素布！）：薄软衣料写 `clinging thin fabric, taut across chest, skindentation` 贴肤显轮廓；硬挺外套/裙装削为大敞领腋下侧隙零肩带 + 及胯高开叉或微掀超短摆露裸侧胯腰窝零底裤系带。',
          peekQuotaLine,
          tierRule,
          '首次定妆或换整套新衣时，在 </images> 后按 #43 于 <wardrobe_save> 回传 @save|角色名|erotic|完整英文服装定妆串（档1与档2共用 erotic 槽）。',
        ].join('\n');
      } else if (modeKey === '内衣走光') {
        const allowSports = pref.lingerieFlavor === 'cotton' || /运动|sports/i.test(pref.lingerieCustomText);
        const ucList = 'camisole, undershorts, safety shorts, bike shorts, bandeau' + (allowSports ? '' : ', sports bra');
        const flavorRule = '外衣严守「平地自然站直、平视看过去完全得体零走光」底线（严禁剪破挖洞、高开叉或内衣外穿，仅做 **70cm→50cm 程度的自然微短微松**：膝上短裙 `above-knee short skirt`、领口自然松 1~2 颗顶扣 `top two buttons undone, slightly loose collar`），' + WardrobeThemes.resolveLingerieInnerClause(pref);
        const lingerieQuotaLine = rest === 0
          ? `【3. 本轮构图机位配额（共 ${N} 张正片均由摄影机寻找自然纵深机位，角色绝不刻意摆拍）】角色 100% 按正文剧情自然行动（严禁为露内衣故意敞衣或摆刻意姿势！），由摄影机主动围绕角色架设高低错落或带空间纵深的抓拍视角（严守 #13 禁崩脸极端顶底拍，如斜上方 \`slight high angle\` 抓拍低头俯身、低机位 \`slight low angle\` 抓拍登阶/坐姿高低落差、户外自然微风 \`wind lift\`）；物理视线铁律：顺着当前镜头角度真能看到哪一处内搭边就如实写哪一处，物理视线被外衣遮住看不到的另一半身及同框站位未拍到缝隙的同伴绝不硬写内衣词！开什么改造就整轮正片全程穿什么改造外衣，全部 ${N} 张正片外衣词逐字统一，${LINGERIE_RULE_ANCHOR}！末尾彩蛋独立着装除外，正文明确换新衣则当场基于新衣重做改造版并全程穿着。`
          : `【3. 本轮构图机位配额（共 ${N} 张正片中挑 ${K} 张由摄影机切纵深抓拍机位，其余 ${rest} 张保持常规平视叙事）】角色全程按剧情自然行动绝不刻意摆拍！挑剧情动作最顺理成章的 ${K} 张（打散穿插禁连刷）由摄影机架设高低落差/斜俯仰/自然风动抓拍角度（严守 #13 禁崩脸极端顶底拍，如斜上方 \`slight high angle\`、低机位 \`slight low angle\` 或自然微风 \`wind lift\`），顺着当前镜头物理视线该看到哪一处内搭边才写哪一处（被外衣遮挡的另一半身与同框非焦点同伴禁写内衣词）；开什么改造就整轮正片全程穿什么改造外衣！其余 ${rest} 张常规平视叙事图必须 100% 继续穿同一套改造外衣（${LINGERIE_RULE_ANCHOR}，也严禁删掉外衣本身的 wide-collar / top two buttons undone / 50cm short skirt 等外衣版型词导致同轮忽原装忽改造！全部 ${N} 张正片外衣词逐字统一，平视图仅因镜头角度拍不到内搭而省略内层 bra / panties 词；唯独末尾独立彩蛋图按彩蛋词条独立着装除外，正文剧情明确换穿新衣则当场基于新衣重做新改造版全程穿着）`;
        rule = [
          '【当前全局服装演出：🎀 内衣走光（lingerie_peek · 平地得体 70cm→50cm + 摄影机纵深机位与物理视线自然可见）】' + eroticScope,
          `【1. 外衣自然微短不暴改 + 内层内衣 worn underneath 防外穿】若 \`<历史前文>\` 已下发该角色的 \`【👗衣柜已锁定(lingerie_peek)】\` 且剧情未发生换新日常衣，外衣与配饰款式配色 100% 锁定照抄，但内层内衣词在编译单张 \`<image>\` 时必须按当前摄影机物理视线实事求是去留——顺着当前镜头角度与自然动作真能看到哪一处内搭才写哪一处，被外衣正常遮住看不到的内衣部位（含平视站姿及逆透视半身）本张一律不写，严禁不分机位把 bra 与 panties 同时塞进单张图逼画面破洞（绝不因单张遮挡省略内衣词而重吐缩水 @save）！首次定妆或剧情换新日常衣时，100% 保留头颈耳腕招牌配饰、原衣主副色材质及原衣身上的标志图案/手绘粉笔涂鸦印花/格纹刺绣（必须用 1.1::<颜色+具象图案> print/motif:: 同时焊死在母件与第三段衣服小细节中；若原胸口图案位被敞领/分体裁开，必须自然顺移锚定至前襟/胸侧/裙摆/袖面，严禁洗成纯色素布！）：${flavorRule}；靠剧情自然动作与摄影机高低落差/斜俯仰/自然风动顺理成章瞥见对应那一处内搭边缘。`,
          `【2. 禁反向添衣与男女精准分流】原衣本就是泳装、睡裙、浴巾或清凉装时严禁反向添外衣；女角该角 \`<uc>\` 仅压严实打底安全裤 \`${ucList}\`（绝不压 \`bra, panties\`）；男角保持原本外衣配色与头颈腕配饰，衬衫/外套自然解开上方两颗扣子微敞领口，露出内层黑色皮革战术胸背带边缘与锁骨链 \`subtle leather chest harness strap under open collar, collarbone chain\` 及微露低腰内裤边，绝不套用女装；未改造同框角色的 \`<uc>\` 排斥高露肤内衣词防串衣。`,
          `${lingerieQuotaLine} 每张正片按单图自身可见尺度独立采用 \`sfw, rating:sensitive\` 或 \`general\`（严禁被末尾彩蛋图的 Level 3/4 高尺度定级反向带偏抬升至 questionable！）`,
          '【4. 三段式衣架回传与新衣双存】首次定妆或剧情换新日常衣时，在 </images> 后按 #43 于 <wardrobe_save> 回传 `@save|角色名|lingerie_peek|上半身; 下半身与鞋袜; 衣服小细节`（露出的内衣边与招牌配饰写入第三段 details）；若属新角色首秀或剧情刚换了新日常原装，同轮须一并回传未经改造的干净 `@save|角色名|base|上半身; 下半身与鞋袜; 衣服小细节` 供日常底档留存。',
        ].join('\n');
      } else if (modeKey === '泳装') {
        rule = [
          '【当前全局服装演出：👙 全员泳装】' + swimScope,
          '真同人已下发 _(swimsuit) 官皮时优先调用官皮。原创或无官皮角色按原衣主副色与性格定制专属泳装，100% 保留头颈耳腕招牌配饰、原衣主副色材质及原衣身上的标志图案/手绘粉笔涂鸦印花/格纹刺绣（必须用 1.1::<颜色+具象图案> print/motif:: 同时焊死在母件与第三段衣服小细节中；若原胸口图案位被敞领/分体裁开，必须自然顺移锚定至前襟/胸侧/裙摆/袖面，严禁洗成纯色素布！），绝对禁止给已裸或裹浴巾的角色反向添衣。',
          '首次定妆或换整套新衣时，在 </images> 后按 #43 于 <wardrobe_save> 回传 @save|角色名|swimsuit|完整英文服装定妆串。',
        ].join('\n');
      }
      return { 服装演出模式: modeKey, 服装演出适用性别: genderKey, 服装演出全局专规: rule };
    }

    function getSingleCatalog(gen) {
      if (gen >= 15) return SINGLE_MIX_CATALOG;
      if (gen === 14) return SINGLE_MIX_CATALOG_V14;
      return SINGLE_MIX_CATALOG_V8;
    }

    function getMangaCatalog(gen) {
      return gen >= 15 ? MANGA_MIX_CATALOG : MANGA_MIX_CATALOG_V14;
    }

    function buildPolaroidFlavorVars(tierKey, forceText = false) {
      if (tierKey === '随剧情自动切') {
        return {
          '拍立得风味档位': '随剧情自动切',
          '拍立得导演风味说明': '【当前拍立得款式：🎭随剧情自动切（日常轻小表情 / 战斗严肃自动切正剧锋芒）】按单张图气氛动态二选一：日常轻松图套用「✨轻小表情」（角落 1~2 处轻巧荧光简笔+活泼手写句）；一旦本图含战斗交锋、流血负伤、潜行追捕、拔剑对峙、悬疑压迫或沉重悲情，立即切为「✒️正剧锋芒」（0贴纸干净微旧白边+冷峻深炭钢笔字，严禁 ☆♡~ 卖萌语气、爱心、猫耳胡须与荧光涂鸦）',
          '拍立得正向风味Tag': 'clean vintage off-white polaroid border (subtle minimal glowing corner doodle accent ONLY for lighthearted daily scenes; strictly zero stickers or cute doodles for combat, stealth, injury, suspense or serious confrontation),',
          '拍立得轮换文字指令': '开启文字时在主串尾写 `, chinese text, text. Text: 6~14字贴合气氛短句`；日常轻松图焦点 1 槽尾接 `. Glowing neon handwritten script with a tiny cute corner doodle accent on the wide bottom white polaroid margin. Text: ...`；战斗/潜行/悬疑/悲情图强制改接 `. Sharp dark charcoal fountain-pen handwritten script clearly written on the clean wide bottom white polaroid margin, no stickers or cute icons. Text: 6~14字冷峻台词或战地批注`（严禁 ☆♡~ 与颜文字）',
          '拍立得负面追加Tag': 'cluttered stickers, heavy film grain, drawn whiskers on face; (combat/serious scenes additionally suppress: doodles, stickers, emoji, kaomoji, drawn heart, drawn cat ears, cute icons, pastel neon doodles, sparkles, barcode)',
        };
      }
      if (tierKey === '正剧锋芒') {
        return {
          '拍立得风味档位': '正剧锋芒',
          '拍立得导演风味说明': '【当前拍立得款式：✒️正剧锋芒（0贴纸冷峻钢笔硬核档）】保持干净克制的复古象牙白拍立得相纸框，严禁任何贴纸、爱心、猫耳胡须、颜文字与荧光涂鸦；底边手写字一律采用凌厉深炭黑钢笔笔迹，内容锁定冷冽交锋狠话、宿命独白或「时地·战况」战地纪实短句，全程硬禁 ☆♡~ 与卖萌语气',
          '拍立得正向风味Tag': 'clean minimalist vintage off-white polaroid border without any stickers or cute doodles,',
          '拍立得轮换文字指令': '开启文字时在主串尾写 `, chinese text, text. Text: 6~14字冷峻台词或战地批注`，焦点 1 槽尾接纯英文零引号句 `. Sharp dark charcoal fountain-pen handwritten script clearly written on the clean wide bottom white polaroid margin, no stickers or cute icons. Text: 6~14字冷峻台词或战地批注`',
          '拍立得负面追加Tag': 'doodles, stickers, emoji, kaomoji, drawn heart, drawn cat ears, drawn whiskers, cute icons, pastel neon doodles, sparkles, barcode',
        };
      }
      if (tierKey === '浓Emo贴纸') {
        return {
          '拍立得风味档位': '浓Emo贴纸',
          '拍立得导演风味说明': '【当前拍立得款式：💖浓JK·Emo满贴纸落书】启用日系JKチェキ直闪与微暖角漏光氛围，边框与角落大胆布置丰富的彩色丙烯马克笔落书涂鸦（猫耳胡须/小翅膀/闪星涂鸦框线）、多个俏皮emoji表情贴纸与颜文字点缀（避开遮挡瞳孔）；开启文字时底边手写字走日系JK私密手账落书感（略带青春emo余韵、傲娇口嫌体正直碎碎念或心动打卡句）',
          '拍立得正向风味Tag': 'Japanese JK deco cheki style, direct camera flash, subtle nostalgic warm corner light leak, abundant colorful acrylic marker doodles, playful emoji stickers, kaomoji, drawn cat ears, drawn whiskers, tiny hearts and sparkles,',
          '拍立得轮换文字指令': '开启文字时在主串尾写 `, chinese text, text. Text: 6~14字JK落书手写短句`，焦点 1 槽尾接纯英文零引号句 `. Colorful acrylic marker handwritten deco script surrounded by playful emoji stickers and cute doodles on the wide bottom white polaroid margin. Text: 6~14字JK落书手写短句`',
          '拍立得负面追加Tag': 'barcode',
        };
      }
      if (tierKey === '纯净无字') {
        return {
          '拍立得风味档位': '纯净无字',
          '拍立得导演风味说明': forceText ? '【纯白框·独立有字】保持三窄一宽纯白相纸外框与清透原画，仅在底边写干净深色钢笔手写短句（无任何贴纸涂鸦）。'
            : '【当前拍立得款式：🤍纯净无字纯白框】100% 保持极简干净的三窄一宽纯白拍立得相纸外框与清透原画，严禁添加任何荧光涂鸦、小表情贴纸、猫耳胡须，且拍立得底边 100% 严禁写任何文字或 Text:',
          '拍立得正向风味Tag': 'clean minimalist plain white polaroid border without any doodles or stickers,',
          '拍立得轮换文字指令': forceText ? buildPolaroidFlavorVars('正剧锋芒')['拍立得轮换文字指令']
            : '⚠️当前拍立得已锁定【纯净无字版】！即使本轮其他载体有文字，凡抽中拍立得相卡时 100% 严禁写 `chinese text / Text:`，且该图全员 `<uc>` 必加 `text, chinese text, english text`',
          '拍立得负面追加Tag': 'doodles, stickers, emoji, drawn heart, drawn cat ears, drawn whiskers, neon doodles' + (forceText ? '' : ', text, chinese text, english text'),
        };
      }
      return {
        '拍立得风味档位': '轻小表情',
        '拍立得导演风味说明': '【当前拍立得款式：✨轻小表情+手写字（现款清爽默认）】画面主体保持 100% 清透干净原画质感（严禁加胶片颗粒、严禁往人物脸上涂猫胡须或贴满屏贴纸！），仅在底边宽白框或右下角空隙处轻巧点缀 1~2 个发光荧光小简笔图案（如发光小兔线稿、双闪小星✧或小爱心）+ 底边发光手写短句',
        '拍立得正向风味Tag': 'subtle minimal glowing neon marker doodle accent in the lower corner margin, tiny drawn sparkles,',
        '拍立得轮换文字指令': '开启文字时在主串尾写 `, chinese text, text. Text: 6~14字手写短句`，焦点 1 槽尾接纯英文零引号句 `. Glowing neon handwritten script with a tiny cute corner doodle accent on the wide bottom white polaroid margin. Text: 6~14字手写短句`',
        '拍立得负面追加Tag': 'cluttered stickers, heavy film grain, drawn whiskers on face',
      };
    }

    const buildSnsRepliesXmlExample = (sceneHint = '该画面') =>
      '<sns_replies>\n' +
      '@poster|发帖角色名|@账号ID|-或v|情境时点(无明确日历禁编，如 刚刚)|🔁 12 · ♡ 86\n' +
      `@reply|评论角色名1|@评论ID_1|-或v|1分钟前|@发帖人ID|围观${sceneHint}的角色吐槽或互动单行评论|♡ 42\n` +
      '@reply|评论角色名2|@评论ID_2|-或v|刚刚|@评论ID_1|楼中楼互怼或补充吐槽单行评论|♡ 19\n' +
      '</sns_replies>';

    const doubleFlavors = {mix3:'智能三混',angle:'不同角度',contrast:'表里反差',secret_spicy:'表正经·里暗骚',tarot:'塔罗'};
    const cleanEgg = k => !['分格小漫','双格手札','整页笔记'].includes(k);
    function computeCleanSingleSlotBounds(count, mode, mix, gen = 32) {
      const n = clampInt(count, 1, 30, 7);
      let minClean = 0, maxClean = 0;
      if (gen >= 32 && mode?.startsWith('单格_') && mode !== '单格_手札' && mode !== '单格_轮换') minClean = maxClean = n;
      if (gen >= 32 && mode === '单格_轮换' && Array.isArray(mix?.sCarriers)) {
        const s = buildMixVariablesAndPreview(n, { mCarriers: [], ...mix }, gen).s;
        const clean = k => k !== 'folio';
        const total = mix.sCarriers.length, ck = mix.sCarriers.filter(clean).length, dk = total - ck;
        const cycles = total ? Math.floor(s.carrierCount / total) : 0, rem = total ? s.carrierCount % total : 0;
        minClean = s.plainCount + (total ? cycles * ck + Math.max(0, rem - dk) : 0);
        maxClean = s.plainCount + (total ? cycles * ck + Math.min(rem, ck) : 0);
      }
      return { minClean, maxClean };
    }
    const quota = (p, n, mode, mix, gen) => p.backCardMode === 'double' ?
      Math.min(p.doubleBackMaxCount, computeCleanSingleSlotBounds(n, mode, mix, gen).maxClean) : 0;
    function doubleHint(s, p, rot) {
      const b = computeCleanSingleSlotBounds(s.count, s.mode, s.mix, s.gen);
      const n = p.backCardMode === 'double' ? Math.min(p.doubleBackMaxCount, b.maxClean) : 0;
      const single = Math.max(0, s.count - b.maxClean), e = s.egg === '开' ? s.eggCount || 1 : 0;
      const k = !e || !p.eggDoubleBack ? 0 : p.eggAssignMode === 'unified'
        ? (cleanEgg(EGG_CARRIER_MAP.has(s.eggMode) ? s.eggMode : p.eggUnifiedCarrier) ? e : 0)
        : resolveEggSlotCarriers(e, p, rot).filter(cleanEgg).length;
      const x = s.count + e, y = n + k, eMax = k > 0 && ['rotate', 'pool_shuffle'].includes(p.eggAssignMode) ? '最多 ' : '';
      const sDesc = p.backCardMode !== 'double' ? `正片 ${s.count} 张单面`
        : !b.maxClean ? `正片 ${s.count} ${s.engine === '多格' ? '页漫画' : '张秘藏手札'}单面`
        : n === s.count ? `正片 ${s.count} 张全配背面（${s.count} 正 ↔ ${n} 背）`
        : (n === b.maxClean && single > 0) ? `正片 ${s.count} 张（${n} 张配背面，${single} 张秘藏手札单面）`
        : `正片 ${s.count} 张（挑 ${n} 张配背面）`;
      const eDesc = !e ? '' : !p.eggDoubleBack
        ? `｜彩蛋 ${e} 张单面${p.backCardMode === 'double' ? '（点「🎁 彩蛋也配背面」可同步配齐）' : ''}`
        : !k ? `｜彩蛋 ${e} 张（手札/小漫保持单面）` : `｜彩蛋 ${e} 张（彩蛋背面 ${eMax}${k} 张）`;
      const heavy = (x + y >= 12 || y >= 5) ? ' ⚠️ 共写提示词偏长，部分模型易触发截断，建议背面控制在 2~4 张。' : '';
      return `${sDesc}${eDesc} ＝ 首轮画正面 ${x} 张、预写背面 ${eMax}${y} 张（共 ${eMax}${x + y} 份提示词${s.engine === '多格' ? '，漫画另可扩 0–3 页' : ''}）。翻面免费，点击「生成背面画面」才消耗生图额度。${heavy}`;
    }
    const spicyRule32 = '（secret_spicy 背面保底 nsfw, rating:questionable 直至 explicit，演不存在的本子IF/人妻与正主背德另一面：切私密暗室光影并解封外衣visible锁，仅留婚戒/头冠/半褪正装背德残片＋纯第三人称私房对镜自赏/孤身攥单咬指破防沉沦/死角捂唇偷情余韵，单人solo禁写pov与pov hands防虚空鬼手且<back_uc>压pov hands, disembodied limb，禁晴天微滑肩带）';
    const spicyRule33 = '（secret_spicy 背面保底 nsfw, rating:questionable 直至 explicit，演不存在的本子IF/无脸牛头人双槽修罗场：切私密暗室光影，模式A素体宏切 upperBody:"nsfw", lowerBody:"nsfw" 并卸外衣/设"hidden"，换本子羞耻战袍[高叉兔女郎/项圈吊带黑丝/真空围裙/魔改礼服/敞开苦主白衬衫]＋留婚戒/头冠背德信物；双人NTR/支配切 1girl, 1boy 追加 <back_char_2> 直写纯英文 boy, faceless male, shadowed face, muscular build 实体躯干根除鬼手[严禁编造未注册角色宏]，轮换三大苦主在场钩子[接苦主电话强装镇定/床头苦主合照相框/半掩门外苦主剪影]；纯单人solo严禁写pov与pov hands防虚空鬼手且<back_uc>压pov hands, disembodied limb，禁晴天微滑肩带）';
    function buildSpicyRule(sp) {
      const g = sp?.spicyGenre || '百变混搭', c = sp?.spicyCast || '随题材自由', a = sp?.spicyAttire || '随题材换装';
      const gd = { 百合芳华: '纯女yuri禁男,UC锁1.5::1boy,male::', 美少女群芳: '2~4girls多女簇拥禁男', 纯欲私房: '零男闺房私赏', 纯爱反差: '官配私密夜禁黄毛', NTR背德: '无脸牛头人faceless male+苦主钩子', 恶堕调教: '权力倒置项圈臣服', 百变混搭: '随性别混搭百合/群芳/纯爱/NTR/恶堕' }[g] || '自定义:' + g;
      const cd = { 单人独角: '强制1girl,solo禁pov hands', 双人对手: '强制2槽互动', 多人簇拥: '强制拆3~4槽同框' }[c] || '智能1~4槽';
      return `（secret_spicy 背面保底 nsfw, rating:questionable 直至 explicit，演不存在的本子IF：切暗室光影并解封外衣visible锁(素体宏切"nsfw")，按 #16 执行【题材=${g}(${gd})｜人数=${c}(${cd})｜战袍=${a}＋留婚戒/头冠信物】，表外角色写纯Tag禁假宏）`;
    }
    const doubleRule = (f, gen = 32, sp = null) => {
      const sr = gen >= 34 ? buildSpicyRule(sp) : gen >= 33 ? spicyRule33 : spicyRule32;
      return '按 #16 在 </prompts> 后写 <double_back>，正反独立定级，同画幅，先于评论楼。手法 ' +
        (f === 'mix3' ? 'angle/contrast/secret_spicy 轮换，不用塔罗' + sr : f + (f === 'secret_spicy' ? sr : ''));
    };
    function buildUniversalAttachmentProtocol(v23Raw, bubbleFlag = '开', activeMode = '单格_轮换', gen = 31, count = 7, mix = defaultMixPref(gen), sp = null) {
      if (gen < 31) return UNIVERSAL_ATTACH_DEFAULT;
      if (activeMode === '单格_手札' || activeMode === '多格_手札') return UNIVERSAL_ATTACH_DEFAULT;
      const p = normalizeV23Pref(v23Raw);
      const hasPol = activeMode === '单格_拍立得' || activeMode === '多格_拍立得' || activeMode === '单格_轮换' || activeMode === '多格_轮换';
      const num = quota(p,count,activeMode,mix,gen);
      const backOn = bubbleFlag !== '关' && p.backCardMode === 'text' && p.polaroidBackScope !== 'off' && (p.polaroidBackScope !== 'polaroid' || hasPol);
      const snsOn = bubbleFlag !== '关' && activeMode !== '单格_推文' && p.snsAttachmentScope !== 'tweet';
      if (!num && !backOn && !snsOn) return UNIVERSAL_ATTACH_DEFAULT;
      const parts = [];
      if (num) parts.push(`【正片双面】除 ⑧秘藏手札 与多格漫画外，全部单格载体均可双面，最多 ${num} 张（轮换优先选非手札载体凑满 ${num} 张；正面为推文时背面画无框正比插画不拆Q版头像且先于评论楼，正面为杂志时背面禁搬 no humans 标题槽）。` + doubleRule(p.doubleBackFlavor, gen, sp));
      if (backOn) {
        const scopeDesc = p.polaroidBackScope === 'polaroid'
          ? '仅拍立得相卡挂载（遇 <folio_note> 手札图自动让路不叠挂）'
          : p.polaroidBackScope === 'selected'
            ? '全载体精选 1~2 张代表画面挂载（纯插图/拍立得/明信片/电影黑边等均可，遇 <folio_note> 手札图自动让路）'
            : '除 <folio_note> 手札图外的全载体画面均可挂载';
        const flavorDesc = p.polaroidBackFlavor === 'story'
          ? '锁定【💗正经走心档】`story`（镜头外道具私密来历/快门前小插曲 + `~~涂黑真心话~~`）'
          : p.polaroidBackFlavor === 'funny'
            ? '锁定【💬搞笑拆台档】在 `duet`（双人同卡抢笔双色互怼 + 涂黑软话）与 `ng`（片场喊咔破功花絮）间交替'
            : p.polaroidBackFlavor === 'wild'
              ? '锁定【🎪脑洞整活档】在 `tcg`（UR/SSR 闪卡与非杂兵魔物习性/掉宝鉴定）、`market`（异界闲鱼急出贴）、`scratch`（命运刮刮乐暗签）间交替'
              : '【🎲三档随机轮流】同轮多张卡背必须在 `story / duet / ng / tcg / market / scratch` 三档 6 款间随机轮流打散穿插，严禁同轮连刷同一种款式（非杂兵怪物图优先 `tcg` 掉宝鉴定；双人同框优先 `duet` 双色抢笔互怼）';
        parts.push(
          `【🔄 画外整卡斜翻盲盒背签 <polaroid_back>】范围：${scopeDesc}；风味：${flavorDesc}。` +
          `铁律：总字数 45~110 字，100% 写正文未直接写出的场外新料/双人互拆/脑洞彩蛋，严禁复述本楼已写正文！` +
          `在 </prompts> 后、</image> 前（若同图带 <sns_replies> 则排在其前）输出 4 行：\n` +
          `<polaroid_back>\n@mode|story(或duet/ng/tcg/market/scratch)|角标小戳或UR/SSR稀有度|执笔或关联方\n` +
          `@line1|第一段主内容(支持 **重点划线**)\n@line2|第二段接力/反转/掉宝或 ~~点击透光涂黑真心话/刮刮乐暗签~~\n@foot|右下角手写落款或黑市估值\n</polaroid_back>`
        );
      }
      if (snsOn) {
        const snsScopeDesc = p.snsAttachmentScope === 'selected'
          ? '本轮精选 1~2 张画面在 </prompts> 后挂载 <sns_replies> 围观评论楼'
          : '本轮除 <folio_note> 外全载体画面均可挂载 <sns_replies> 围观评论楼';
        parts.push(
          `【💬 画外全载体评论楼 <sns_replies>】范围：${snsScopeDesc}（可与 <polaroid_back> 同图并存）。` +
          `【免拆槽铁律】非 ⑦动态推文卡 的纯插图/拍立得/明信片/电影黑边/ADV/杂志图严禁拆左上 Q 版小头像槽、严禁写 \`chibi inset\` 或 \`fake phone screenshot\`，0 额外生图 Token，100% 保住正比角色槽位！` +
          `在 </prompts> 后、</image> 前闭合输出 <sns_replies>（6 列发帖 + 8 列回复，空列填 - 禁漏列）：\n${buildSnsRepliesXmlExample()}`
        );
      }
      return parts.join('\n');
    }

    function enforceTweetDualMixRule(mixObj, gen = 14, opts = null) {
      if (!mixObj || !Array.isArray(mixObj.sCarriers)) return mixObj;
      const allowed = new Set(getSingleCatalog(gen).map(c => c.id));
      mixObj.sCarriers = [...new Set(mixObj.sCarriers.filter(id => allowed.has(id)))];
      const allowCoexist = gen >= 31 && opts?.snsAttachmentScope && opts.snsAttachmentScope !== 'tweet';
      if (gen < 14) {
        mixObj.sCarriers = mixObj.sCarriers.filter(id => id !== 'tweet');
      } else if (!allowCoexist && mixObj.sCarriers.includes('tweet') && mixObj.sCarriers.includes('folio')) {
        // 推文与秘藏手札(<folio_note>)严格单前端协议互斥：保留 tweet，剥离 folio
        mixObj.sCarriers = mixObj.sCarriers.filter(id => id !== 'folio');
      }
      if (!mixObj.sBase && mixObj.sCarriers.length === 0) mixObj.sBase = true;
      return mixObj;
    }

    function isValidTweetMix(mixObj, gen = 14) {
      if (!mixObj || !Array.isArray(mixObj.sCarriers)) return false;
      const allowed = new Set(getSingleCatalog(gen).map(c => c.id));
      const ids = [...new Set(mixObj.sCarriers)];
      if (ids.length !== mixObj.sCarriers.length || ids.some(id => !allowed.has(id))) return false;
      if (!mixObj.sBase && ids.length === 0) return false;
      if (!ids.includes('tweet')) return true;
      return gen >= 14 && !ids.includes('folio');
    }

    function defaultMixPref(gen = 14) {
      return {
        sBase: true,
        sCarriers: gen >= 15 ? [...CLASSIC_SINGLE_IDS, 'folio'] : CLASSIC_SINGLE_IDS.slice(),
        sRatio: '4:3',
        mBase: true,
        mCarriers: gen >= 15 ? ['m_polaroid', 'm_postcard', 'm_movie', 'm_folio'] : ['m_polaroid', 'm_postcard', 'm_movie'],
        mRatio: '4:3',
      };
    }

    function buildFolioLayoutTemplates(layoutKey) {
      const skins = 'note/wax/talisman/classified/sakura/lavender/velvet';
      const skinDesc = '题材底皮(7选1：现代日常填 note / 西幻冒险填 wax / 东方古风填 talisman / 悬疑刑侦赛博填 classified / 日系辣妹甜系大头贴填 sakura / Y2K夜色霓虹CCD填 lavender / 福利私房深夜情欲或本图分级含 nsfw/explicit 时优先填 velvet)';
      const timeDesc = '情境时点(⚠️防穿帮铁律：仅当原文明确写出具体日期/钟点时才原样摘抄；若原文未写或已被正则过滤，严禁瞎编 X月X日 或 XX:XX，一律改写纯情境时点如 阵雨初歇的午后 或填 - 由前端隐藏)';

      if (layoutKey === '整页笔记') {
        return {
          layout: '整页笔记',
          rule14:
            '     - **【前端三页真掀页 `<folio_note>` 协议（当前内页版式：✒️整页连贯信笺笔记 · 150~350字一气呵成）】**：\n' +
            '       · 开启文字时，在 `</prompts>` **之后**、`</image>` **之前**输出 5 行整页连贯信笺版 `<folio_note>`（严禁塞进 `<prompts>` 内！单行竖线 `|` 分隔，禁止写 HTML 标签；总正文严格控制在 **150~350 字**，分 2~3 段连贯写成角色私密日记、未寄出的书信、深度心理独白或观察随笔）：\n' +
            `         1. \`@cover|${skinDesc}|编号(如 LETTER.07)|${timeDesc}|信笺笔记标题(6~18字)|执笔人署名\`\n` +
            '         2. `@p1|60~120字第一段（起笔定格画面现场与私密契机，可用 **重点词句** 标记荧光笔划线）`\n' +
            '         3. `@p2|60~120字第二段（铺开心理拉扯、未说出口的细节或幕后隐情）`\n' +
            '         4. `@p3|50~110字第三段（深夜落笔余韵或藏不住的真心话，可用 ~~涂改真心话~~ 标记前端点击显影句；若前两段已满160+字且意尽可填 @p3|-）`\n' +
            '         5. `@sign|页尾简短P.S.(无则填 -)|落款署名|2~6字方印盖章词(如 私藏未寄 / 火漆秘封 / 敕封)`',
          cot17: '输出 150~350 字整页连贯信笺版 `<folio_note>`（@cover + @p1/@p2/@p3 连贯随笔 + @sign 落款方印）',
          xmlBlock:
            '<folio_note>\n' +
            '@cover|note(或wax/talisman/classified/sakura/lavender/velvet，福利私房或高尺度分级优先velvet)|编号(如 LETTER.01)|情境时点(原文无明确日历时严禁瞎编X月X日，写如 阵雨初歇的午后 或填 -)|6~18字信笺笔记标题|执笔人署名\n' +
            '@p1|60~120字第一段（起笔现场细节与私密契机，可用 **重点词句** 荧光划线）\n' +
            '@p2|60~120字第二段（连贯铺开心理拉扯或幕后隐情）\n' +
            '@p3|50~110字第三段（落笔余韵或执念，可用 ~~涂改真心话~~ 做点击显影字；总长150~350字，两段意尽可填 -）\n' +
            '@sign|页尾简短P.S.(或填 -)|落款署名|2~6字方印词(如 私藏未寄)\n' +
            '</folio_note>',
          mShortHint: `@cover|底皮(${skins})|编号|防瞎编情境时点|标题|署名 + @p1/@p2/@p3 连贯150~350字信笺随笔含**划线**与~~显影心声~~ + @sign|PS|落款|印章`,
        };
      }

      if (layoutKey === '交替混排') {
        return {
          layout: '交替混排',
          rule14:
            '     - **【前端三页真掀页 `<folio_note>` 协议（当前内页版式：🔀双格反差手札 & 150~350字整页信笺笔记 同轮交替）】**：\n' +
            `       · 开启文字时，在 \`</prompts>\` **之后**、\`</image>\` **之前**按单双序号交替使用 \`<folio_note>\` 的两种内页版式（首行均为 \`@cover|${skinDesc}|编号|${timeDesc}|标题|署名\`）：\n` +
            '         - **奇数张（双格反差手札 100~180字）**：接 `@upper|小标题|50~95字表面纪事` + `@lower|小标题|50~95字事后真心话含~~涂黑字~~` + `@seal|PS|印章`；\n' +
            '         - **偶数张（整页连贯信笺笔记 150~350字）**：接 `@p1|第一段` + `@p2|第二段` + `@p3|第三段含~~显影句~~(或填-)` + `@sign|PS|落款署名|印章`！',
          cot17: '单双张交替输出双格反差版（@upper/@lower）与 150~350字整页连贯信笺版（@p1/@p2/@p3/@sign）`<folio_note>`',
          xmlBlock:
            '<folio_note>\n' +
            '@cover|note(或wax/talisman/classified/sakura/lavender/velvet，高尺度优先velvet)|编号|情境时点(无明确日历禁瞎编)|标题|执笔署名\n' +
            '[奇数张写 @upper|...|50~95字 + @lower|...|50~95字 + @seal|PS|印章 ；偶数张写 @p1|... + @p2|... + @p3|...(共150~350字连贯信笺) + @sign|PS|落款|印章]\n' +
            '</folio_note>',
          mShortHint: `奇数手札页用 @upper/@lower/@seal 双格反差，偶数手札页用 @p1/@p2/@p3/@sign 150~350字整页信笺（首行均为 @cover|底皮(${skins})|...）`,
        };
      }

      return {
        layout: '双格手札',
        rule14:
          '     - **【前端三页真掀页 `<folio_note>` 协议（当前内页版式：📖上下双格反差手札 · 100~180字）】**：\n' +
          '       · 开启文字时，在 `</prompts>` **之后**、`</image>` **之前**输出 4 行双格反差版 `<folio_note>`（严禁塞进 `<prompts>` 内！单行竖线 `|` 分隔，禁止写 HTML 标签）：\n' +
          `         1. \`@cover|${skinDesc}|编号(如 NO.014)|${timeDesc}|手札封面标题(6~16字)|执笔人署名\`\n` +
          '         2. `@upper|上半页小标题(如 P.03 · 现场观察速记)|50~95字上半页表面纪事（可用 **重点词句** 荧光笔划线）`\n' +
          '         3. `@lower|下半页小标题(如 P.04 · 事后夹页私语)|50~95字下半页事后复盘或内心独白（可用 ~~涂黑真心话~~ 点击刮开！）`\n' +
          '         4. `@seal|页尾简短附注PS(无则填 -)|2~6字方印盖章词(如 私藏禁阅 / 火漆秘封 / 敕封)`',
        cot17: '输出双格反差版 `<folio_note>`（@upper 表面纪事 50~95字 + @lower 事后真心话 50~95字）',
        xmlBlock:
          '<folio_note>\n' +
          '@cover|note(或wax/talisman/classified/sakura/lavender/velvet，福利私房或高尺度分级优先velvet)|编号(如 NO.01)|情境时点(原文无明确日历时严禁瞎编X月X日，写如 阵雨初歇的午后 或填 -)|6~16字手札封面标题|执笔人署名\n' +
          '@upper|上半页小标题(如 现场观察速记)|50~95字上半页表面纪事(可用 **重点词** 荧光划线)\n' +
          '@lower|下半页小标题(如 夹页事后私语)|50~95字下半页事后复盘或内心独白(可用 ~~涂黑真心话~~ 点击褪墨字迹)\n' +
          '@seal|页尾简短PS(或填 -)|2~6字方印词(如 私藏禁阅 / 火漆秘封 / 敕封 / SECRET)\n' +
          '</folio_note>',
        mShortHint: `@cover|底皮(${skins})|编号|防瞎编情境时点|标题|署名 / @upper|...|50~90字上半页纪事 / @lower|...|50~90字下半页复盘含~~涂黑心声~~ / @seal|PS|印章`,
      };
    }

    function describeSingleEggCarrierSpec(carrierKey, isBubOn, polStyle = '轻小表情', carrierTextMap = null, double = '') {
      const close = double || '直接闭合 </image>。';
      const mappedKey = EGG_CARRIER_TO_TEXT_KEY[carrierKey] || '';
      const effState = carrierKey === '杂志封面'
        ? (isBubOn ? 'on' : 'off')
        : resolveCarrierTextState(mappedKey, isBubOn ? '开' : '关', carrierTextMap, polStyle);
      const inImgText = effState === 'on';
      const emitCard = effState === 'on' || effState === 'card_only';
      const pureArtBase =
        '彩蛋图片的 `<prompts>` 保持无相框纯原画（不套画内 `scrapbook` 手账/丝绒相框，除非原内容本身含角色对白或场景固有文字，否则严禁在画内签写手札短题或彩蛋标题 `Text:`）；';
      if (carrierKey === '分格小漫') {
        return `【🗯️趣味分格小漫】采用一页 2~4 格连续番外小剧场分镜（主串写 \`manga page, comic, multi-panel comic, crisp panel borders\`，该张彩蛋 \`<uc>\` **绝不排斥 \`comic\`**；${inImgText ? '配贴合番外剧情的精炼中文对白气泡 \`speech bubble, chinese text, text. Text: ...\`' : '当前设为无字，画无字趣味分格动作，不写 Text:'}），\`</prompts>\` 后直接闭合 \`</image>\`。`;
      }
      if (carrierKey === '拍立得') {
        const polVars = buildPolaroidFlavorVars(polStyle, inImgText);
        const txt = inImgText
          ? `并在白底边按当前拍立得款式写手写短句（${polVars['拍立得轮换文字指令']}）`
          : '拍立得底边保持无字（不写 `Text:`）';
        return `【📸拍立得纪念相卡】三窄一宽白边拍立得装帧（主串写 \`polaroid photo, instant film, white border, uneven border, wide bottom margin, ${polVars['拍立得正向风味Tag']}\`，UC 追加 \`${polVars['拍立得负面追加Tag']}\`），${txt}；${close}`;
      }
      if (carrierKey === '明信片') {
        return `【✉️特典纪念明信片】四边等宽窄白卡边框（主串写 \`postcard, clean thin four-sided white card border, commemorative stamp emblem in corner\`），${inImgText ? '在留白区写 4~10 字醒目手写中文寄语 `Text: 寄语短句`' : '保持无字纯净明信片'}；${close}`;
      }
      if (carrierKey === '电影黑边') {
        return `【🎬电影银幕黑边】上下电影黑遮幅构图（主串写 \`letterboxed, cinematic widescreen framing, movie still\`，禁用圆气泡），${inImgText ? '底部黑遮幅居中白字电影字幕 `Text: 台词短句`' : '无字幕纯净剧照'}；${close}`;
      }
      if (carrierKey === 'ADV游戏框') {
        return `【🎮ADV视觉小说对话框】日系 Galgame 事件 CG 截图装帧（主串写 \`visual novel cg, fake screenshot, user interface, translucent bottom dialogue box\`，禁圆气泡），${inImgText ? '底部半透明框内显示说话人与一句番外台词 `Text: 台词`' : '极简无字UI'}；${close}`;
      }
      if (carrierKey === '杂志封面') {
        return `【📰特刊杂志封面】单幅主编风味杂志封面（主串写 \`fake magazine cover, editorial cover layout, stylish typography\`，禁假条形码），${isBubOn ? '仅在 `<scene_composition>` 输出唯一 1 次撞色玩梗主打标题 `Text: 4~10字封面标题`' : '无字纯净封面大片'}；${close}`;
      }
      if (carrierKey === '番外推文') {
        const dbClause = double ? `（同图开启双面，背面画无框正比插画不拆Q版头像；${double}）` : '';
        const snsTail = emitCard
          ? (inImgText
            ? '发帖文案仅在 `<scene_composition>` 末尾零引号写 `, chinese text, text. Text: 6~15字番外发帖短句`；'
            : '当前设为【📖画内无字·留互动卡】：画内严禁写 `chinese text / Text:` 且全员 `<uc>` 压 `text`，') +
            `${dbClause}并在该张彩蛋 \`</prompts>\` **之后**、\`</image>\` **之前**输出 \`<sns_replies>\`（严格按 6 列发帖 + 8 列回复，严禁省略评论！）：\n${buildSnsRepliesXmlExample('该番外彩蛋画面')}`
          : (!isBubOn
            ? `当前全局文字为【关】：保留纯净无字社交动态卡片界面构图，不写 \`Text:\` 与 \`<sns_replies>\`；${dbClause || '直接闭合 `</image>`。'}`
            : `当前推文设为【🔇全无字】：保留纯净无字社交动态卡片界面构图，不写 \`Text:\` 与 \`<sns_replies>\`；${dbClause || '直接闭合 `</image>`。'}`);
        return `【📱平行番外动态推文帖+角色评论盖楼】社交动态帖卡片装帧（主串禁写 \`solo\` 改 \`solo focus, chibi inset, fake phone screenshot, social media post, like and retweet\`；西幻古风换 \`adventurer guild crystal bulletin post card interface\`）；【拆槽铁律】仅该张彩蛋的 \`<character_1>\` 钉在左上 \`{0.130,0.085}\` 专画发帖人 Q 版圆头像（\`chibi, circular profile picture icon, head only, face focus\`，UC 压 \`1.4::torso, upper body, full body, breasts, arms, hands::, text\`），\`<character_2+>\` 钉在 \`{0.500,0.575}\` 用正比角色 100% 忠实还原彩蛋画面（UC 加 \`1.4::chibi, chibi inset::, speech bubble, text, comment section\`）；${snsTail}`;
      }
      if (carrierKey === '双格手札') {
        const folioTail = emitCard
          ? (effState === 'card_only' ? '【📖画内无字·留互动卡：画内不写任何 `Text:`】' : '') +
            '仅在该张彩蛋 `</prompts>` **之后**、`</image>` **之前**额外输出 4 行双格反差 `<folio_note>`：\n<folio_note>\n@cover|7选1底皮(note/wax/talisman/classified/sakura/lavender/velvet，高尺度优先velvet)|BONUS.01|情境时点(无明确日历禁瞎编，写如 零点落幕后 或填 -)|6~16字番外手札标题|执笔署名\n@upper|番外现场速记|50~95字平行番外表面经过或嘴硬纪事(可用 **重点划线**)\n@lower|暗格夹页私语|50~95字平行番外真实心声或失控复盘(可用 ~~点击刮开涂黑真心话~~)\n@seal|简短PS(无填-)|2~4字方印(如 深夜特典)\n</folio_note>'
          : (!isBubOn
            ? '当前全局文字为【关】：输出纯净无字原版彩蛋画面，不写 `Text:` 与 `<folio_note>`，直接闭合 `</image>`。'
            : '当前手札设为【🔇全无字】：输出纯净无字原版彩蛋画面，不写 `Text:` 与 `<folio_note>`，直接闭合 `</image>`。');
        return `【📖平行番外三页双格反差手札】${pureArtBase}${folioTail}`;
      }
      if (carrierKey === '整页笔记') {
        const letterTail = emitCard
          ? (effState === 'card_only' ? '【📖画内无字·留互动卡：画内不写任何 `Text:`】' : '') +
            '仅在该张彩蛋 `</prompts>` **之后**、`</image>` **之前**额外输出 5 行整页连贯信笺版 `<folio_note>`（总正文严格控制在 **150~350 字**）：\n<folio_note>\n@cover|7选1底皮(note/wax/talisman/classified/sakura/lavender/velvet，高尺度优先velvet)|LETTER.EX|情境时点(无明确日历禁瞎编，写如 烛火微暗的深夜 或填 -)|6~18字番外信笺标题|执笔署名\n@p1|60~120字第一段（顺着彩蛋画面起笔定格私密契机与感官细节，可用 **重点划线**）\n@p2|60~120字第二段（连贯铺开平行番外里的心理拉扯或幕后隐情）\n@p3|50~110字第三段（深夜落笔余韵或藏不住的真心话，可用 ~~点击显影涂改句~~；意尽可填 @p3|-）\n@sign|页尾简短P.S.(无填-)|落款署名|2~4字方印(如 孤本特典)\n</folio_note>'
          : (!isBubOn
            ? '当前全局文字为【关】：输出纯净无字原版彩蛋画面，不写 `Text:` 与 `<folio_note>`，直接闭合 `</image>`。'
            : '当前手札设为【🔇全无字】：输出纯净无字原版彩蛋画面，不写 `Text:` 与 `<folio_note>`，直接闭合 `</image>`。');
        return `【✒️平行番外 150~350 字整页连贯信笺笔记】${pureArtBase}${letterTail}`;
      }
      return `【🖼️纯插画】单幅无框完整插画（\`This is a single borderless full-page panel\` 或常规单图写法；若抽到的绿灯内容本身明确要求 \`2koma/4koma/comic\` 多格则从其构图，\`<uc>\` 不排斥 \`comic\`），${inImgText ? '除非画面含角色对白或场景固有文字否则不在画内写彩蛋标题 `Text:`' : '当前已设为无字，画内严禁写任何 `Text:`'}；${close}`;
    }

    function buildEggFrontendVars(concreteEggMode, bubbleFlag = '开', eggCountNum = 1, polStyle = '轻小表情', v23Raw = null, rotIdx = 0, carrierTextMap = null, gen = 32, pref = v23Raw, sp = null) {
      const isBubOn = bubbleFlag !== '关';
      const cTextMap = carrierTextMap ? sanitizeCarrierTextMap(carrierTextMap) : (v23Raw?.carrierTextMap ? sanitizeCarrierTextMap(v23Raw.carrierTextMap) : null);
      const M = clampInt(eggCountNum, 1, 5, 1);
      const slotCarriers = v23Raw
        ? resolveEggSlotCarriers(M, v23Raw, rotIdx)
        : Array(M).fill(EGG_CARRIER_MAP.has(concreteEggMode) ? concreteEggMode : '纯画作');
      const db = gen >= 32 && pref?.eggDoubleBack === true && slotCarriers.some(cleanEgg);
      const describe = k => describeSingleEggCarrierSpec(k,isBubOn,polStyle,cTextMap,
        db && cleanEgg(k) ? '仅当最终仍是单格非手札彩蛋，' + doubleRule(normalizeV23Pref(pref).eggDoubleFlavor, gen, sp) + '（正面为番外推文时背面画无框正比不拆Q版且先于 <sns_replies>；正面为杂志封面时背面禁搬 no humans 标题槽；改用秘藏手札或分格小漫则禁用）。' : '');
      const allSame = slotCarriers.every(c => c === slotCarriers[0]);
      const ec = sanitizeEggCustom(pref?.eggCustomPrompt || v23Raw?.eggCustomPrompt);
      const customTail = ec ? `\n【玩家自定义彩蛋命题（最高优先）】本轮末尾彩蛋须围绕「${ec}」构思演绎（若同时有绿灯素材可自然融合，冲突时以自定义命题为准）！` : '';
      const comicYield = '【彩蛋主体让路铁律】若某条彩蛋素材本身是 2koma/4koma/comic 多格漫画，拍立得/明信片/电影黑边/ADV/杂志封面/番外推文等单格相框须主动让路切为 🗯️分格小漫（UC 禁排斥 comic）绝不挤爆小框；双格手札/整页笔记画内保留原多格漫画、画外翻页卡照常输出。';

      if (allSame) {
        const mode = slotCarriers[0];
        const meta = EGG_CARRIER_MAP.get(mode) || { icon: '🎁', label: mode };
        return {
          '彩蛋互动形态': mode,
          '彩蛋形式与前端互动专规':
            `【当前彩蛋锁定：${meta.icon} ${meta.label}（仅作用于最末位彩蛋 <image> 块，严禁反向改动前面正片槽位！若某条灵感自带【推荐专属载体】则该张优先按推荐载体绘制）】` +
            describe(mode) + (mode === '分格小漫' ? '' : '\n' + comicYield) + customTail,
        };
      }

      const snsSlots = [], folioSlots = [];
      const lines = [
        `【当前彩蛋采用「逐张独立载体」模式（共 ${M} 张彩蛋，仅作用于最末位彩蛋 <image> 块，严禁改动前面正片！严格按下列序号一对一执行，若某条灵感自带【推荐专属载体】则该张优先按推荐载体绘制）】：`,
      ];
      for (let i = 0; i < M; i++) {
        const ck = slotCarriers[i];
        if (ck === '番外推文') snsSlots.push(`🎲彩蛋${i + 1}`);
        if (ck === '双格手札' || ck === '整页笔记') folioSlots.push(`🎲彩蛋${i + 1}`);
        lines.push(`  · 🎲彩蛋${i + 1}（末尾第 ${i + 1} 张彩蛋）➔ ${describe(ck)}`);
      }
      const iso = [];
      iso.push(snsSlots.length ? `仅 ${snsSlots.join('、')} 拆左上Q版头像槽并输出 <sns_replies>` : '本轮无推文彩蛋，全部彩蛋禁出 <sns_replies>');
      iso.push(folioSlots.length ? `仅 ${folioSlots.join('、')} 输出 <folio_note>` : '本轮无手札/笔记彩蛋，全部彩蛋禁出 <folio_note>');
      lines.push(`【前端块严格隔离】${iso.join('；')}；其余彩蛋按各自指令闭合，严禁串出前端块。`);
      lines.push(comicYield);
      if (customTail) lines.push(customTail.slice(1));
      return {
        '彩蛋互动形态': '逐张独立载体',
        '彩蛋形式与前端互动专规': lines.join('\n'),
      };
    }

    function buildSingleProtocolVars(mix, bubbleFlag = '开', activeMode = '单格_轮换', folioLayoutKey = '双格手札', gen = 15, carrierTextMap = null, v23Raw = null, count = 7, sp = null) {
      const cMap = gen >= 27 ? sanitizeCarrierTextMap(carrierTextMap) : null;
      const tweetEff = resolveCarrierTextState('tweet', bubbleFlag, cMap);
      const folioEff = resolveCarrierTextState('folio', bubbleFlag, cMap);
      const mFolioEff = resolveCarrierTextState('m_folio', bubbleFlag, cMap);
      const isV17 = gen >= 17;
      const tpl = isV17 ? buildFolioLayoutTemplates(folioLayoutKey) : null;
      if (activeMode === '单格_推文') {
        const base = {
          '单格轮换前端附加协议': '<!-- 当前为推文专场 -->',
          '多格轮换前端附加协议': '<!-- 当前为推文专场 -->',
          '多格手札文字指令': '当前未激活多格手札',
          '多格手札前端附加协议': '<!-- 当前为推文专场 -->',
        };
        if (isV17) {
          base['手札内页版式'] = tpl.layout;
          base['单格手札内页规则说明'] = '<!-- 当前为推文专场 -->';
          base['单格手札思维链提示'] = '当前为推文专场';
          base['单格手札前端附加协议'] = '<!-- 当前为推文专场 -->';
        }
        if (gen >= 31 && v23Raw) {
          base[UNIVERSAL_ATTACH_FIELD] = buildUniversalAttachmentProtocol(v23Raw, bubbleFlag, activeMode, gen, count, mix, sp);
        }
        return base;
      }
      const univ = (gen >= 31 && v23Raw) ? buildUniversalAttachmentProtocol(v23Raw, bubbleFlag, activeMode, gen, count, mix, sp) : UNIVERSAL_ATTACH_DEFAULT;
      const hasUniv = univ !== UNIVERSAL_ATTACH_DEFAULT, univSns = hasUniv && /<sns_replies>/.test(univ);
      const eggExempt = '（最末位彩蛋 <image> 除外，彩蛋严格按 #42 彩蛋互动专规输出对应前端块）';
      const plainClose = hasUniv ? `禁出 <folio_note>，按下方挂件规则闭合 </image>${eggExempt}` : `无需输出任何 </prompts> 后的前端附加标签，直接闭合 </image>${eggExempt}`;
      let sProto = `<!-- 本轮正片${plainClose} -->`;
      if (Array.isArray(mix?.sCarriers)) {
        if (mix.sCarriers.includes('tweet') && tweetEff !== 'off') {
          const tweetTextClause = tweetEff === 'card_only'
            ? '并在画内 100% 禁写 `chinese text / Text:` 且全员 `<uc>` 压 `text`（仅留画外评论卡），'
            : '并在末尾零引号写唯一 Text: 6~16字推文配文，';
          const tailRule = univSns ? `仅不拆左上Q版头像槽（画外挂件按下方规则输出${eggExempt}）` : (hasUniv ? `严禁输出 <sns_replies>（背签按下方规则输出${eggExempt}）` : `并在 </prompts> 后直接闭合 </image> 严禁输出 <sns_replies>${eggExempt}`);
          sProto = `[单格轮换·推文混排前端与拆槽隔离必检：1. 仅当本张 <image> 抽中【⑦动态推文社交帖卡片】时，主串禁写 solo（单人改写 1girl, solo focus, chibi inset）${tweetTextClause}char_1 钉在左上专画独立Q版圆头像(禁塞全身调用串，UC斩躯干)、char_2+ 画主照片正比角色(UC加 1.4::chibi, chibi inset::)，且必须在 </prompts> 后、</image> 前闭合输出 <sns_replies>（每条 @ 独占单行禁换行、禁加序号）：\n${buildSnsRepliesXmlExample()}\n2. 同轮其余【无框原画】及①~⑥非推文载体图严禁拆左上Q版头像槽（char_1 直接放正比主角色，单人原画照常写 solo），${tailRule}]`;
        } else if (mix.sCarriers.includes('folio') && folioEff !== 'off') {
          const cardOnlyTag = folioEff === 'card_only' ? ' · 📖画内无字仅留翻页卡' : '';
          const nfClose = hasUniv ? `严禁输出 <folio_note>${eggExempt}！` : `直接闭合 </image>，严禁输出 <folio_note>${eggExempt}！`;
          sProto = isV17
            ? `【轮换前端附加协议（单协议隔离 · 当前版式：${tpl.layout}${cardOnlyTag}）】：仅当本张图选用【⑧秘藏手札/信笺贴画页】时，在 </prompts> 后、</image> 前追加以下 <folio_note>：\n${tpl.xmlBlock}\n本轮其余正片无框原画或非手札载体图${nfClose}`
            : `【轮换前端附加协议（单协议隔离）】：仅当本轮文字开启且本张图选用【⑧秘藏手札贴画页】时，在 </prompts> 后、</image> 前追加 4 行 <folio_note>：\n<folio_note>\n@cover|note或wax或talisman或classified|编号(如 NO.01)|情境时点(原文未写具体日期则严禁瞎编日历，只写如 阵雨初歇的午后 或填 -)|6~16字手札标题|执笔人署名\n@upper|上半页小标题|50~90字上半页表面纪事(可用 **重点词** 高亮)\n@lower|下半页小标题|50~90字下半页事后真心话复盘(可用 ~~涂黑真心话~~ 做刮开涂黑字)\n@seal|简短PS附注|2~6字印章词\n</folio_note>\n本轮其余正片无框原画或非手札载体图${nfClose}`;
        }
      }
      const mfClose = hasUniv ? `其余正片漫画或非手札页严禁输出 <folio_note>${eggExempt}！` : `其余正片漫画或非手札页直接闭合 </image>${eggExempt}！`;
      const mProto = (mFolioEff !== 'off' && Array.isArray(mix?.mCarriers) && mix.mCarriers.includes('m_folio'))
        ? (isV17
          ? `【多格轮换前端附加协议（当前版式：${tpl.layout}${mFolioEff === 'card_only' ? ' · 📖画内无字仅留翻页卡' : ''}）】：仅当本页选用【④整页多格秘藏手札/笔记拼贴页】时，在 </prompts> 后、</image> 前追加 <folio_note>（${tpl.mShortHint}）；${mfClose}`
          : `【多格轮换前端附加协议】：仅当本页选用【④整页多格秘藏手札拼贴页】时，在 </prompts> 后、</image> 前追加 4 行 <folio_note>（@cover|题材|编号|防瞎编情境时点|标题|署名 / @upper|...|50~90字上半页纪事 / @lower|...|50~90字下半页复盘含~~涂黑心声~~ / @seal|PS|印章）；${mfClose}`)
        : `<!-- 本轮正片${plainClose} -->`;
      const mFolioTextRule = mFolioEff === 'on'
        ? (isV17
          ? '当前全局文字为【开】：主串第 4 行写 `chinese text, text. `（省去 `manga page` 与 `speech bubble`），每张贴画照片留白底边仅签 **4~8 字精炼短注**（焦点槽尾接纯英文零引号句 `. Neat dark-brown handwritten journal caption clearly written on the unobstructed bottom margin of this mounted print. Text: 4~8字短注`），把完整叙事留给第 3 页手札/信笺笔记'
          : '当前全局文字为【开】：主串第 4 行写 `chinese text, text. `（省去 `manga page` 与 `speech bubble`），每张贴画照片留白底边仅签 **4~8 字精炼短注**（焦点槽尾接纯英文零引号句 `. Neat dark-brown handwritten journal caption clearly written on the unobstructed bottom margin of this mounted print. Text: 4~8字短注`），把完整心路历程留给第 3 页双页小作文')
        : mFolioEff === 'card_only'
          ? '📖当前多格手札已设为【画内无字·留互动卡】：省去第 4 行 `chinese text, text.` 与全部 `Text:`，全员 `<uc>` 必加 `text, chinese text, english text`，画内输出纯净无字手账贴画拼贴；但 `</prompts>` 后仍照常输出完整 `<folio_note>` 翻页笔记'
          : '⛔当前多格手札文字已【关闭】：省去第 4 行 `chinese text, text.` 与全部 `Text:`，全员 `<uc>` 必加 `text, chinese text, english text`，输出纯净无字手账贴画拼贴';
      const mFolioProto = mFolioEff !== 'off'
        ? (isV17
          ? tpl.xmlBlock
          : '<folio_note>\n@cover|题材底皮(note/wax/talisman/classified)|编号(如 NO.01)|情境时点(⚠️原文无明确日历时严禁瞎编X月X日，改写纯情境时点如 阵雨初歇的午后 或填 -)|本页手札封面标题(6~16字)|执笔人署名\n@upper|上半页小标题(如 现场观察速记)|50~95字对应上半页画面的表面经过或嘴硬纪事(可用 **重点词** 荧光划线)\n@lower|下半页小标题(如 夹页事后私语)|50~95字对应下半页反转的事后复盘或内心独白(可用 ~~涂黑真心话~~ 做点击褪墨字迹)\n@seal|页尾简短PS(或填 -)|2~6字方印词(如 私藏禁阅 / 火漆秘封 / 敕封 / SECRET)\n</folio_note>')
        : '<!-- 当前文字开关为关：直接闭合 </image>，严禁输出 <folio_note> -->';
      const out = {
        '单格轮换前端附加协议': sProto,
        '多格轮换前端附加协议': mProto,
        '多格手札文字指令': mFolioTextRule,
        '多格手札前端附加协议': mFolioProto,
      };
      if (isV17) {
        out['手札内页版式'] = tpl.layout;
        out['单格手札内页规则说明'] = tpl.rule14;
        out['单格手札思维链提示'] = tpl.cot17;
        out['单格手札前端附加协议'] = tpl.xmlBlock;
      }
      if (gen >= 31 && v23Raw) {
        out[UNIVERSAL_ATTACH_FIELD] = univ;
        if (hasUniv) {
          if (!out['单格轮换前端附加协议'].includes(univ)) out['单格轮换前端附加协议'] += '\n' + univ;
          if (!univ.includes('<double_back>') && !out['多格轮换前端附加协议'].includes(univ)) out['多格轮换前端附加协议'] += '\n' + univ;
        }
      }
      return out;
    }

    function buildMixVariablesAndPreview(totalCountNum, mix, gen = 8) {
      const N = clampInt(totalCountNum, 1, 30, 7);
      const sCatalog = getSingleCatalog(gen);

      const sTier = RATIO_TIERS.find(r => r.key === mix.sRatio) || RATIO_TIERS[1];
      const sPicked = sCatalog.filter(c => mix.sCarriers.includes(c.id));
      const sBanned = sCatalog.filter(c => !mix.sCarriers.includes(c.id));

      let sPlainCnt = 0;
      let sCarrierCnt = 0;
      let sQuotaText = '';
      if (!mix.sBase && sPicked.length > 0) {
        sPlainCnt = 0;
        sCarrierCnt = N;
        sQuotaText = `本轮已关闭普通无框原画！整轮共 ${N} 张图必须 100% 全部使用下方【单格允许载体白名单】（0 张无框原画，在已勾选的 ${sPicked.length} 种载体间均匀交替穿插${sPicked.length > 1 ? '，禁止同一种载体连刷' : ''}！）`;
      } else if (mix.sBase && sPicked.length === 0) {
        sPlainCnt = N;
        sCarrierCnt = 0;
        sQuotaText = `本轮未勾选任何特殊载体！整轮共 ${N} 张图必须 100% 全部输出【纯净无框原画】（0 张外置边框载体！）`;
      } else {
        sCarrierCnt = N === 1 ? 1 : Math.max(1, Math.min(N - 1, Math.round(N * sTier.weight)));
        sPlainCnt = N - sCarrierCnt;
        sQuotaText = `本轮共 ${N} 张图，必须严格按 ${sTier.key} 配比输出：${sPlainCnt} 张【纯净无框原画】主力底盘 + ${sCarrierCnt} 张从下方【单格允许载体白名单】中轮换穿插（各载体尽量不重样、打散穿插不连刷！）`;
      }

      const sWlText = sPicked.length > 0
        ? `${sPicked.map(c => c.wl).join('、')}（仅限从这 ${sPicked.length} 种已勾选载体中选取！）`
        : '无（本轮仅允许纯净无框原画，不启用任何外置特殊载体）';
      const sBlText = sBanned.length > 0
        ? `${sBanned.map(c => c.bl).join('、')}，以及烫金闪卡框(ornate border)（以上未勾选载体本轮 100% 严禁出现！）`
        : '无未勾选特殊载体（仅永久禁用烫金闪卡框 ornate border）';

      const mCatalog = getMangaCatalog(gen);
      const mTier = RATIO_TIERS.find(r => r.key === mix.mRatio) || RATIO_TIERS[1];
      const mPicked = mCatalog.filter(c => mix.mCarriers.includes(c.id));
      const mBanned = mCatalog.filter(c => !mix.mCarriers.includes(c.id));

      let mPlainCnt = 0;
      let mCarrierCnt = 0;
      let mQuotaText = '';
      if (!mix.mBase && mPicked.length > 0) {
        mPlainCnt = 0;
        mCarrierCnt = N;
        mQuotaText = `本轮已关闭常规黑白沟槽漫画底盘！以基准 ${N} 页计，整轮所有页面必须 100% 全部使用下方【多格允许载体白名单】（在已勾选的 ${mPicked.length} 种特殊载体页间均匀交替穿插！）`;
      } else if (mix.mBase && mPicked.length === 0) {
        mPlainCnt = N;
        mCarrierCnt = 0;
        mQuotaText = `本轮未勾选任何特殊载体页！整轮所有页面必须 100% 采用【常规黑白沟槽漫画切法与漫画气泡】（0 页拍立得/明信片/黑边载体！）`;
      } else {
        mCarrierCnt = N === 1 ? 1 : Math.max(1, Math.min(N - 1, Math.round(N * mTier.weight)));
        mPlainCnt = N - mCarrierCnt;
        mQuotaText = `以基准 ${N} 页计，必须严格按 ${mTier.key} 配比输出：${mPlainCnt} 页【常规黑白沟槽漫画切法】主力底盘 + ${mCarrierCnt} 页从下方【多格允许载体白名单】中轮换穿插（若长文扩页则同比例分配，载体页打散不连刷！）`;
      }

      const mWlText = mPicked.length > 0
        ? `${mPicked.map(c => c.wl).join('、')}（仅限从这 ${mPicked.length} 种载体页中选取！）`
        : '无（本轮仅允许纯黑白沟槽漫画切法）';
      const mBlText = mBanned.length > 0
        ? `${mBanned.map(c => c.bl).join('、')}，以及烫金闪卡框(ornate border)与杂志刊头（以上未勾选项本轮 100% 严禁出现！）`
        : '无未勾选多格载体（永久禁用烫金闪卡框 ornate border 与杂志刊头）';

      return {
        vars: {
          '单格轮换配比说明': sQuotaText,
          '单格允许载体白名单': sWlText,
          '单格禁用载体黑名单': sBlText,
          '多格轮换配比说明': mQuotaText,
          '多格允许载体白名单': mWlText,
          '多格禁用载体黑名单': mBlText,
        },
        s: { plainCount: sPlainCnt, carrierCount: sCarrierCnt },
        m: { plainCount: mPlainCnt, carrierCount: mCarrierCnt },
        sPreview: !mix.sBase
          ? `📊 当前 ${N} 张纯载体混拼：0 张原画 + ${sCarrierCnt} 张在已勾 ${sPicked.length} 种载体间轮换（封杀 ${sBanned.length} 种）`
          : (sPicked.length === 0
            ? `📊 当前 ${N} 张全原画：${N} 张无框原画 + 0 张特殊载体`
            : `📊 当前 ${N} 张配额：${sPlainCnt} 张无框原画 + ${sCarrierCnt} 张在已勾 ${sPicked.length} 种载体间轮换（封杀 ${sBanned.length} 种）`),
        mPreview: !mix.mBase
          ? `📊 基准 ${N} 页纯载体集：0 页普通漫 + ${mCarrierCnt} 页在已勾 ${mPicked.length} 种载体间轮换（封杀 ${mBanned.length} 种）`
          : (mPicked.length === 0
            ? `📊 基准 ${N} 页全纯漫：${N} 页黑白框漫画 + 0 页特殊载体`
            : `📊 基准 ${N} 页配额：${mPlainCnt} 页黑白框漫画 + ${mCarrierCnt} 页在已勾 ${mPicked.length} 种载体间轮换（封杀 ${mBanned.length} 种）`),
      };
    }

    function parseGateMeta(item) {
      let meta = gateRuleWeakCache.get(item);
      if (meta && meta.id === item.id) return meta;
      const id = item.id;
      if (typeof id !== 'string' || !id.startsWith('zhjgate__')) {
        meta = { id, isGate: false, rule: '', tMode: '', tBub: '' };
      } else {
        const secondSep = id.indexOf('__', 9);
        const rule = secondSep === -1 ? id.slice(9) : id.slice(9, secondSep);
        let tMode = '';
        let tBub = '';
        if (rule.startsWith('mode_')) {
          tMode = rule.slice(5);
        } else if (rule.startsWith('smode_bub_')) {
          const rem = rule.slice(10);
          const lastIdx = rem.lastIndexOf('_');
          if (lastIdx > 0) {
            tMode = rem.slice(0, lastIdx);
            tBub = rem.slice(lastIdx + 1);
          }
        }
        meta = { id, isGate: true, rule, tMode, tBub };
      }
      gateRuleWeakCache.set(item, meta);
      return meta;
    }

    function effectiveBubble(st, targetMode = st?.mode, carrierTextMap = null) {
      const style = st?.polaroidStyle ?? st?.polStyle;
      const cMap = carrierTextMap ?? st?.carrierTextMap ?? null;
      if (st?.gen >= 27 && cMap && Object.keys(cMap).length) {
        if (targetMode === '单格_杂志') return st.bubble;
        if (MODE_TO_CARRIER_KEY[targetMode]) {
          const eff = resolveCarrierTextState(MODE_TO_CARRIER_KEY[targetMode], st.bubble, cMap, style);
          return eff === 'off' ? '关' : '开';
        }
        if (targetMode === '单格_轮换' && st.mix) {
          const enabled = [...(st.mix.sBase ? ['s_base'] : []), ...(st.mix.sCarriers || [])];
          if (enabled.length) {
            const anyOn = enabled.some(k => resolveCarrierTextState(k, st.bubble, cMap, style) !== 'off');
            return anyOn ? '开' : '关';
          }
        }
      }
      if (targetMode === '单格_拍立得' && style === '纯净无字') return '关';
      return st.bubble;
    }

    function evalGateMeta(meta, currentEnabled, st) {
      if (!meta.isGate) return currentEnabled;
      const r = meta.rule;
      if (r === 'eng_单格') return st.engine === '单格';
      if (r === 'eng_多格') return st.engine === '多格';
      if (r === 's_egg_on') return st.engine === '单格' && st.egg === '开';
      if (r === 's_egg_off') return st.engine === '单格' && st.egg === '关';
      if (r === 'm_egg_on') return st.engine === '多格' && st.egg === '开';
      if (r === 'm_egg_off') return st.engine === '多格' && st.egg === '关';
      if (r === 'm_carrier') return st.engine === '多格' && st.mode !== '多格_纯漫画';
      if (r === 'sbub_on') return st.engine === '单格' && st.bubble === '开' && st.mode !== '单格_ADV';
      if (r === 'sbub_off') return st.engine === '单格' && st.bubble === '关' && st.mode !== '单格_ADV';
      if (r === 'egg_on') return st.egg === '开';
      if (r === 'egg_off') return st.egg === '关';
      if (meta.tBub) {
        const effBub = effectiveBubble(st, meta.tMode);
        return st.mode === meta.tMode && effBub === meta.tBub;
      }
      if (meta.tMode) return st.mode === meta.tMode;
      return currentEnabled;
    }

    function detectContainerGen(entriesArr, entry0Content) {
      if (!Array.isArray(entriesArr)) return 0;
      const mModernGen = typeof entry0Content === 'string' ? entry0Content.match(/pri双核全体验\s*(\d+)\b/) : null;
      const parsedGen = mModernGen ? parseInt(mModernGen[1], 10) : 0;
      if (typeof entry0Content === 'string' && entry0Content.includes(SV_OPEN + UNIVERSAL_ATTACH_FIELD + '::')) return Math.max(31, parsedGen);
      if (typeof entry0Content === 'string' && entry0Content.includes(SV_OPEN + '服装演出模式::')) return Math.max(19, parsedGen);
      const hasV17Var = typeof entry0Content === 'string' &&
        (entry0Content.includes(SV_OPEN + '手札内页版式::') || entry0Content.includes(SV_OPEN + '彩蛋互动形态::'));
      if (parsedGen >= 17 || hasV17Var) {
        return parsedGen >= 17 ? parsedGen : 17;
      }
      const hasFolioGate = entriesArr.some(x => x && typeof x.id === 'string' && (x.id.startsWith('zhjgate__smode_bub_单格_手札_') || x.id.startsWith('zhjgate__mode_多格_手札')));
      const hasProtoVar = typeof entry0Content === 'string' && PROTOCOL_FIELDS.some(k => entry0Content.includes(SV_OPEN + k + '::'));
      if (hasFolioGate || hasProtoVar || (typeof entry0Content === 'string' && /pri双核全体验\s*15\b/.test(entry0Content))) {
        return parsedGen === 16 ? 16 : 15;
      }
      const hasTweetGate = entriesArr.some(x => x && typeof x.id === 'string' && x.id.startsWith('zhjgate__smode_bub_单格_推文_'));
      const hasPolVar = typeof entry0Content === 'string' && POLAROID_FIELDS.some(k => entry0Content.includes(SV_OPEN + k + '::'));
      if (hasTweetGate || hasPolVar || (typeof entry0Content === 'string' && /pri双核全体验\s*14\b/.test(entry0Content))) {
        return 14;
      }
      if (typeof entry0Content === 'string' && entry0Content.indexOf(SV_OPEN + '单格允许载体白名单::') !== -1) {
        return /pri双核全体验\s*9\b/.test(entry0Content) ? 9 : 8;
      }
      if (entriesArr.some(x => x && typeof x.id === 'string' && x.id.startsWith('zhjgate__smode_bub_单格_杂志_'))) return 5;
      if (entriesArr.some(x => x && typeof x.id === 'string' && x.id.startsWith('zhjgate__smode_bub_'))) return 4;
      if (entriesArr.some(x => x && typeof x.id === 'string' && x.id.startsWith('zhjgate__'))) return 3;
      return 2;
    }

    const engines = { s: '单格', m: '多格' };
    const mixKeys = scope => ['轮换配比说明', '允许载体白名单', '禁用载体黑名单'].map(suffix => engines[scope] + suffix);
    const MIX_FIELDS = [...mixKeys('s'), ...mixKeys('m')];
    const ALL_FIELDS = [
      ...REQUIRED_DUAL_VARS, CARRIER_TEXT_FIELD, UNIVERSAL_ATTACH_FIELD, '高潮页数量', '彩蛋数量',
      ...EGG_MODE_FIELDS, ...MIX_FIELDS, ...POLAROID_FIELDS,
      ...FOLIO_LAYOUT_FIELDS, ...PROTOCOL_FIELDS, ...WARDROBE_FIELDS, ...SPICY_FIELDS,
    ];
    const invalid = '双核配置或互斥组不完整，已暂停写入。请在智绘姬检查后刷新。';

    // 仅接受配置中心独立、唯一的声明，保存原始区间，保留空白、注释及换行。
    function readFields(content) {
      const slots = new Map();
      for (const key of ALL_FIELDS) {
        const prefix = SV_OPEN + key + '::';
        const pos = content.indexOf(prefix);
        if (pos < 0) continue;
        const start = pos + prefix.length;
        const end = content.indexOf(SV_CLOSE, start);
        if (end < 0 || content.indexOf(prefix, start) >= 0 ||
            content.slice(content.lastIndexOf('\n', pos) + 1, pos).trim()) return null;
        const raw = content.slice(start, end);
        const value = raw.trim();
        if (!value) return null;
        if (MULTILINE_FIELDS.has(key)) {
          if (/\{@|@\}/.test(value)) return null;
        } else if (/[{}]|\r|\n/.test(value)) {
          return null;
        }
        const offset = start + raw.indexOf(value);
        slots.set(key, { value, start: offset, end: offset + value.length });
      }
      return slots;
    }

    function replaceValues(content, slots, patch) {
      const edits = [];
      for (const [key, value] of Object.entries(patch)) {
        const slot = slots.get(key);
        if (!slot) throw new Error(invalid);
        if (slot.value !== String(value)) edits.push({ ...slot, value });
      }
      for (const edit of edits.sort((a, b) => b.start - a.start)) {
        content = content.slice(0, edit.start) + edit.value + content.slice(edit.end);
      }
      return content;
    }

    // 不按预设名猜版本。先验证每组的完整规则，避免仅当前模式恰好可用时写坏其它模式。
    function validGroups(groups, gen) {
      if (groups.size !== 17) return false;
      const cap = capabilities(gen);
      const modes = [...MODE_MAP.values()].filter(m =>
        (cap.magazine || m.key !== '单格_杂志') &&
        (cap.tweet || m.key !== '单格_推文') &&
        (cap.folio || (m.key !== '单格_手札' && m.key !== '多格_手札'))
      ).flatMap(m =>
        m.engine === '多格' || m.key === '单格_ADV' ? ['mode_' + m.key] :
          ['smode_bub_' + m.key + '_开', 'smode_bub_' + m.key + '_关']);
      const pair = ['eng_单格', 'eng_多格'];
      const egg = ['s_egg_on', 's_egg_off', 'm_egg_on', 'm_egg_off'];
      const expected = {
        '06': egg, '43': egg, '42': ['egg_on', 'egg_off'],
        '14': modes, '17': modes, '16': ['eng_单格', 'm_carrier', 'mode_多格_纯漫画'],
      };
      return '05 06 08 09 10 12 13 14 15 16 17 19 22 30 41 42 43'.split(' ').every(group => {
        const rules = groups.get(group);
        const needed = expected[group] || pair;
        return rules?.size === needed.length && needed.every(r => rules.has(r));
      });
    }

    function syncContainerGatesFromEntry0(gates, state) {
      const changes = [];
      const selected = new Set();
      for (const gate of gates) {
        const enabled = evalGateMeta(gate.meta, gate.enabled, state);
        if (enabled) {
          if (selected.has(gate.group)) throw new Error(invalid);
          selected.add(gate.group);
        }
        if (enabled !== gate.enabled) changes.push({ item: gate.item, key: 'enabled', value: enabled });
      }
      if (selected.size !== 17) throw new Error(invalid);
      return changes;
    }

    const ORIG_V14_S_WHITE = '①拍立得相卡(polaroid photo)、②特典纪念明信片(postcard)、③剧场版电影黑遮幅(letterboxed)、④视觉小说事件CG底部台词栏(visual novel cg, dialogue box)、⑤全题材主编风味杂志封面/宽幅画报(fake magazine cover)、⑥大头贴贴纸框(purikura)或取景框/起雾玻璃划字（仅限从这 6 种经典装帧载体中选取！）';
    const ORIG_V14_S_BLACK = '⑦动态推文社交帖卡片(social media post / social network)，以及烫金闪卡框(ornate border)（推文帖不进常规原画轮换与≥3载体混拼，当前本轮 100% 严禁出现！）';
    const ORIG_V14_M_WHITE = '①整页多格拍立得连拍拼贴页(或单幅拍立得高潮页)、②整页多格明信片旅途集锦页(或单幅明信片高潮页)、③电影上下黑遮幅(letterboxed)宽银幕高潮页（仅限从这 3 种载体页中选取！）';
    const ORIG_V14_M_BLACK = '无未勾选多格载体（永久禁用烫金闪卡框 ornate border 与杂志刊头）';
    const ORIG_V15_S_WHITE = '①拍立得相卡(polaroid photo)、②特典纪念明信片(postcard)、③剧场版电影黑遮幅(letterboxed)、④视觉小说事件CG底部台词栏(visual novel cg, dialogue box)、⑤全题材主编风味杂志封面/宽幅画报(fake magazine cover)、⑥大头贴贴纸框(purikura)或取景框/起雾玻璃划字、⑧秘藏手札和纸胶带贴画页(scrapbook, pastel washi tape corners)（仅限从这 7 种已勾选载体中选取！）';
    const ORIG_V15_S_BLACK = '⑦动态推文社交帖卡片(social media post)，以及烫金闪卡框(ornate border)（推文与手札物理互斥且推文不进常规原画轮换，本轮 100% 严禁出现！）';
    const ORIG_V15_M_WHITE = '①整页多格拍立得连拍拼贴页(或单幅拍立得高潮页)、②整页多格明信片旅途集锦页(或单幅明信片高潮页)、③电影上下黑遮幅(letterboxed)宽银幕高潮页、④整页多格秘藏手札和纸胶带拼贴页(scrapbook mounted prints)（仅限从这 4 种载体页中选取！）';
    const ORIG_V15_M_BLACK = ORIG_V14_M_BLACK;

    // 白名单是当前预设的真实选择。底图或载体独占时，配额不含档位，才使用本地记忆。
    function readMix(slots, count, pref, gen = 8) {
      const mix = defaultMixPref(gen);
      const custom = [];
      const sCatalog = getSingleCatalog(gen);
      const mCatalog = getMangaCatalog(gen);
      const catalogs = { s: sCatalog, m: mCatalog };
      for (const scope of ['s', 'm']) {
        const [q, w, b] = mixKeys(scope);
        const quota = slots.get(q).value;
        const white = slots.get(w).value;
        const black = slots.get(b).value;
        const ratio = scope + 'Ratio';
        const ids = catalogs[scope].filter(c => white.includes(c.wl[0])).map(c => c.id);
        mix[scope + 'Carriers'] = ids;
        mix[scope + 'Base'] = !quota.startsWith('本轮已关闭');
        mix[ratio] = RATIO_TIERS.find(t => quota.includes(t.key))?.key ||
          RATIO_TIERS.find(t => t.key === pref?.[ratio])?.key || '4:3';
        const vars = buildMixVariablesAndPreview(count, mix, gen).vars;
        const origQuotaRe = scope === 's'
          ? /^本轮共 \d+ 张图，(?:必须)?严格按 4:3(?: 黄金炫技比| 配比)输出：\d+ 张【纯净无框原画】主力底盘 \+ \d+ 张从下方【单格允许载体白名单】中轮换穿插/
          : /^以基准 \d+ 页计，(?:必须)?严格按 4:3(?: 黄金炫技比| 配比)输出：\d+ 页【常规黑白沟槽漫画切法】主力底盘 \+ \d+ 页从下方【多格允许载体白名单】中轮换穿插/;
        const quotaStandard = quota === vars[q] || origQuotaRe.test(quota);
        const v8InitialList = gen < 14 && ids.length === catalogs[scope].length && black.startsWith('无（当前已勾选全部');
        const v14InitialList = gen === 14 && (
          scope === 's'
            ? (white === ORIG_V14_S_WHITE && black === ORIG_V14_S_BLACK)
            : (white === ORIG_V14_M_WHITE && black === ORIG_V14_M_BLACK)
        );
        const v15InitialList = gen >= 15 && (
          scope === 's'
            ? (white === ORIG_V15_S_WHITE && black === ORIG_V15_S_BLACK)
            : (white === ORIG_V15_M_WHITE && black === ORIG_V15_M_BLACK)
        );
        const exactGenerated = white === vars[w] && black === vars[b];
        const validMix = scope === 's' ? isValidTweetMix(mix, gen) : (mix.mBase || ids.length > 0);
        if (!validMix || !quotaStandard || !(v8InitialList || v14InitialList || v15InitialList || exactGenerated)) {
          custom.push(scope);
        }
      }
      return { mix, custom };
    }

    function inspect(entries, pref) {
      const gates = [];
      const groups = new Map();
      let center = null;
      let activeEntries = 0;
      const ids = new Set();
      for (const item of entries) {
        if (!item || typeof item !== 'object') return { error: invalid };
        if (item.enabled) activeEntries++;
        const meta = parseGateMeta(item);
        if (meta.isGate) {
          const group = item.id.split('__')[2];
          if (item.id !== 'zhjgate__' + meta.rule + '__' + group || typeof item.enabled !== 'boolean' ||
              (item.triggerMode != null && item.triggerMode !== 'always') || ids.has(item.id)) return { error: invalid };
          if (!groups.has(group)) groups.set(group, new Set());
          groups.get(group).add(meta.rule);
          gates.push({ item, id: item.id, enabled: item.enabled, meta, group });
        } else if (typeof item.content === 'string' && item.content.includes(SV_OPEN + '引擎::') &&
                   REQUIRED_DUAL_VARS.every(key => item.content.includes(SV_OPEN + key + '::'))) {
          if (center || !item.id || ids.has(item.id)) return { error: invalid };
          center = item;
        } else if (center && item.id === center.id) return { error: invalid };
        ids.add(item.id);
      }
      if (!center || center.enabled !== true || (center.triggerMode != null && center.triggerMode !== 'always') ||
          (center.role && center.role !== 'system') || typeof center.id !== 'string') return { error: invalid };
      const content = center.content;
      const slots = readFields(content);
      const gen = detectContainerGen(entries, content);
      const cap = capabilities(gen);
      if (!slots || gen < 4 || !validGroups(groups, gen) || !REQUIRED_DUAL_VARS.every(k => slots.has(k))) return { error: invalid };
      const value = k => slots.get(k)?.value;
      const engine = value('引擎');
      const mode = value('创作模式');
      const egg = value('彩蛋开关');
      const bubble = value('气泡开关');
      const count = Number(value('生图数量'));
      const climax = slots.has('高潮页数量') ? Number(value('高潮页数量')) : null;
      const eggCount = slots.has('彩蛋数量') ? Number(value('彩蛋数量')) : null;
      if (!MODE_MAP.has(mode) || MODE_MAP.get(mode).engine !== engine ||
          (!cap.magazine && mode === '单格_杂志') ||
          (!cap.tweet && mode === '单格_推文') ||
          (!cap.folio && (mode === '单格_手札' || mode === '多格_手札')) ||
          !['开', '关'].includes(egg) || !['开', '关'].includes(bubble) ||
          !Number.isInteger(count) || count < 1 || count > 30 ||
          (climax !== null && (!Number.isInteger(climax) || climax < 0)) ||
          (eggCount !== null && (!Number.isInteger(eggCount) || eggCount < 1 || eggCount > 5))) return { error: invalid };
      const mixCount = MIX_FIELDS.filter(k => slots.has(k)).length;
      const polCount = POLAROID_FIELDS.filter(k => slots.has(k)).length;
      const protoCount = PROTOCOL_FIELDS.filter(k => slots.has(k)).length;
      const folioLayoutCount = FOLIO_LAYOUT_FIELDS.filter(k => slots.has(k)).length;
      const eggModeCount = EGG_MODE_FIELDS.filter(k => slots.has(k)).length;
      if ((cap.mix && mixCount !== 6) || (!cap.mix && mixCount)) return { error: invalid };
      if ((cap.polaroidStyle && polCount !== 5) || (!cap.polaroidStyle && polCount)) return { error: invalid };
      if ((cap.folio && protoCount !== 4) || (!cap.folio && protoCount)) return { error: invalid };
      if ((cap.folioLayout && folioLayoutCount !== 4) || (!cap.folioLayout && folioLayoutCount)) return { error: invalid };
      if ((cap.eggInteract && eggModeCount !== 2) || (!cap.eggInteract && eggModeCount)) return { error: invalid };
      const wardrobeMode = value('服装演出模式');
      const wardrobeGender = value('服装演出适用性别');
      if (cap.wardrobe ? (!WARDROBE_FIELDS.every(k => slots.has(k)) ||
          !WARDROBE_MODE_TIERS.some(t => t.key === wardrobeMode && (!t.minGen || gen >= t.minGen)) || !WARDROBE_GENDER_TIERS.some(t => t.key === wardrobeGender))
          : WARDROBE_FIELDS.some(k => slots.has(k))) return { error: invalid };

      let polaroidStyle = null;
      let polaroidCustom = false;
      if (cap.polaroidStyle) {
        polaroidStyle = value('拍立得风味档位');
        if (!POLAROID_TIER_KEYS.includes(polaroidStyle)) return { error: invalid };
        const curPolTxt = value('拍立得轮换文字指令');
        const forceText = cap.perCarrierText && polaroidStyle === '纯净无字' &&
          (curPolTxt === buildPolaroidFlavorVars('正剧锋芒')['拍立得轮换文字指令'] || curPolTxt === buildPolaroidFlavorVars('轻小表情')['拍立得轮换文字指令']);
        const expectedPol = buildPolaroidFlavorVars(polaroidStyle, forceText);
        polaroidCustom = POLAROID_FIELDS.some(k => {
          const val = value(k);
          if (k === '拍立得轮换文字指令' && (val === POLAROID_CARRIER_OFF_TEXT || (forceText && val === buildPolaroidFlavorVars('轻小表情')['拍立得轮换文字指令']))) return false;
          return val !== expectedPol[k];
        });
      }

      let folioLayout = null;
      if (cap.folioLayout) {
        folioLayout = value('手札内页版式');
        if (!FOLIO_LAYOUT_KEYS.includes(folioLayout)) return { error: invalid };
      }

      let eggMode = null;
      if (cap.eggInteract) {
        eggMode = value('彩蛋互动形态');
        if (!CONCRETE_EGG_MODES.includes(eggMode)) return { error: invalid };
      }

      const spicyCnt = SPICY_FIELDS.filter(k => slots.has(k)).length;
      if ((cap.spicyVars && spicyCnt !== 3) || (!cap.spicyVars && spicyCnt)) return { error: invalid };
      const [spicyGenre, spicyCast, spicyAttire] = cap.spicyVars ? SPICY_FIELDS.map(k => sanitizeSpicyCustom(value(k))) : [];
      if (cap.spicyVars && (!spicyGenre || !spicyCast || !spicyAttire)) return { error: invalid };

      const carrierTextMap = (cap.perCarrierText && slots.has(CARRIER_TEXT_FIELD))
        ? parseCarrierTextRuleText(value(CARRIER_TEXT_FIELD))
        : {};

      const state = {
        gen, engine, mode, bubble, egg, count, climax, eggCount, activeEntries, totalEntries: entries.length,
        polaroidStyle, polaroidCustom, folioLayout, eggMode,
        ...(cap.perCarrierText ? { carrierTextMap } : {}),
        ...(cap.wardrobe ? { wardrobeMode, wardrobeGender } : {}),
        ...(cap.spicyVars ? { spicyGenre, spicyCast, spicyAttire } : {}),
        ...(cap.mix ? readMix(slots, count, pref, gen) : { mix: null, custom: [] }),
      };
      state.repairs = syncContainerGatesFromEntry0(gates, state).length;
      return DirectorControls.attachToolCallBundle({ entries, center, id: center.id, content, slots, gates, state },
        DirectorControls.detectToolCallBundle(entries));
    }

    function changeMix(mix, scope, value, gen = 8) {
      const cap = capabilities(gen);
      const sCatalog = getSingleCatalog(gen);
      const mCatalog = getMangaCatalog(gen);
      const pool = scope === 's' ? sCatalog.map(c => c.id) : mCatalog.map(c => c.id);
      const classicSingle = CLASSIC_SINGLE_IDS.slice();
      const nonTweetSingle = cap.folio ? [...classicSingle, 'folio'] : classicSingle;
      const base = scope + 'Base', list = scope + 'Carriers', ratio = scope + 'Ratio';
      const ids = mix[list].slice();

      if (scope === 's' && value === 'tweet_dual') {
        if (!cap.tweet) throw new Error('当前预设不含动态推文帖能力，请导入并选中「pri双核全体验14」及以上版本。');
        mix.sBase = true;
        mix.sCarriers = ['tweet'];
        mix.sRatio = mix.sRatio || '4:3';
      } else if (value === 'base') {
        mix[base] = !mix[base];
      } else if (value === 'all' || value === 'reset') {
        mix[base] = true;
        mix[list] = scope === 's' ? nonTweetSingle.slice() : pool.slice();
        if (value === 'reset') mix[ratio] = '4:3';
      } else if (value === 'plain') {
        mix[base] = true;
        mix[list] = [];
      } else if (value === 'carriers') {
        mix[base] = false;
        if (scope === 's') {
          let clean = ids.filter(id => pool.includes(id));
          if (clean.includes('tweet') && clean.includes('folio')) clean = clean.filter(id => id !== 'folio');
          mix.sCarriers = clean.length ? clean : ['polaroid', 'magazine', 'postcard'];
        } else if (!ids.length) {
          mix[list] = ['m_polaroid', 'm_postcard'];
        }
      } else if (scope === 's' && value === 'tweet') {
        if (!cap.tweet) throw new Error('当前预设不含动态推文帖载体，请导入并选中「pri双核全体验14」及以上版本。');
        mix.sCarriers = ids.includes('tweet')
          ? ids.filter(id => id !== 'tweet')
          : [...ids.filter(id => id !== 'folio'), 'tweet'];
      } else if (scope === 's' && value === 'folio') {
        if (!cap.folio) throw new Error('当前预设不含秘藏手札载体，请导入并选中「pri双核全体验15」及以上版本。');
        mix.sCarriers = ids.includes('folio')
          ? ids.filter(id => id !== 'folio')
          : [...ids.filter(id => id !== 'tweet'), 'folio'];
      } else if (pool.includes(value)) {
        mix[list] = ids.includes(value) ? ids.filter(id => id !== value) : [...ids, value];
      } else if (RATIO_TIERS.some(t => t.key === value)) {
        mix[ratio] = value;
      } else {
        throw new Error('无法识别该轮换选项。');
      }

      if (!mix[base] && !mix[list].length) {
        throw new Error('至少需保留 1 种画面类型开启，请先选择底图或载体。');
      }
      if (scope === 's') {
        enforceTweetDualMixRule(mix, gen);
        if (!isValidTweetMix(mix, gen)) throw new Error('至少需保留 1 种画面类型开启，请先选择底图或载体。');
      }
    }

    // 协议字段只在这里列一次。保存、分享与实际写入共用同一组值域。
    const fields = { engine: '引擎', mode: '创作模式', count: '生图数量', climax: '高潮页数量',
      bubble: '气泡开关', egg: '彩蛋开关', eggCount: '彩蛋数量', eggMode: EGG_MODE_FIELDS[0],
      polaroidStyle: POLAROID_FIELDS[0], folioLayout: FOLIO_LAYOUT_FIELDS[0],
      wardrobeMode: WARDROBE_FIELDS[0], wardrobeGender: WARDROBE_FIELDS[1],
      spicyGenre: SPICY_FIELDS[0], spicyCast: SPICY_FIELDS[1], spicyAttire: SPICY_FIELDS[2] };
    const options = { engine: Object.values(engines), bubble: ['开','关'], egg: ['开','关'],
      polaroidStyle: POLAROID_TIER_KEYS, folioLayout: FOLIO_LAYOUT_KEYS, eggMode: CONCRETE_EGG_MODES,
      wardrobeMode: WARDROBE_MODE_TIERS.map(t => t.key), wardrobeGender: WARDROBE_GENDER_TIERS.map(t => t.key) };
    function supportsMode(key, gen) {
      const cap = capabilities(gen);
      return MODE_MAP.has(key) && (key !== '单格_杂志' || cap.magazine) &&
        (key !== '单格_推文' || cap.tweet) && (!key.endsWith('_手札') || cap.folio);
    }
    function normalizePayload(p, gen = 27) {
      const bad = () => { throw new Error('方案选项或组合无效。'); };
      if (!p || typeof p !== 'object' || Array.isArray(p)) bad();
      const out = {};
      for (const k of Object.keys(p)) {
        const v = p[k];
        if (k === 'mix') {
          if (!v || typeof v !== 'object' || Array.isArray(v) || !Object.keys(v).length ||
              Object.keys(v).some(x => !Object.hasOwn(defaultMixPref(), x))) bad();
          const mix = {};
          for (const s of ['s','m']) {
            const keys = [s+'Base', s+'Carriers', s+'Ratio'];
            const [base, ids, ratio] = keys.map(x => v[x]);
            if (!keys.some(x => Object.hasOwn(v,x))) continue;
            const catalog = (s === 's' ? getSingleCatalog(gen) : getMangaCatalog(gen)).map(x => x.id);
            if (typeof base !== 'boolean' || !Array.isArray(ids) || ids.some(x => !catalog.includes(x)) ||
                (!ids.length && !base) || !RATIO_TIERS.some(t => t.key === ratio)) bad();
            Object.assign(mix, { [keys[0]]: base, [keys[1]]: catalog.filter(x => ids.includes(x)), [keys[2]]: ratio });
          }
          if (mix.sCarriers && !isValidTweetMix(mix, gen)) bad();
          out.mix = mix;
          continue;
        }
        if (k === 'carrierTextMap') {
          if (gen < 27 || !v || typeof v !== 'object' || Array.isArray(v)) bad();
          for (const [ck, cv] of Object.entries(v)) {
            if (!CARRIER_TEXT_KEYS.includes(ck)) bad();
            if (cv !== 'on' && cv !== 'off' && !(cv === 'card_only' && CARD_TEXT_CARRIERS.has(ck))) bad();
          }
          out.carrierTextMap = sanitizeCarrierTextMap(v);
          continue;
        }
        if (k === 'mode') {
          if (!supportsMode(v, gen) || (p.engine !== undefined && p.engine !== MODE_MAP.get(v).engine)) bad();
        } else if (k === 'eggAutoRotate' || DirectorControls.toolKeys.includes(k)) {
          if (typeof v !== 'boolean') bad();
        } else if (['count','climax','eggCount'].includes(k)) {
          if (!Number.isInteger(v) || v < (k === 'climax' ? 0 : 1) || v > (k === 'count' ? 30 : k === 'climax' ? 15 : 5)) bad();
        } else if (['spicyGenre','spicyCast','spicyAttire'].includes(k)) {
          const sv = gen >= 34 && typeof v === 'string' ? sanitizeSpicyCustom(v) : '';
          if (!sv || sv !== v.trim()) bad();
          out[k] = sv;
          continue;
        } else if (!Object.hasOwn(options,k) || !options[k].includes(v) || (k === 'wardrobeMode' && v === '内衣走光' && gen < 22)) bad();
        out[k] = v;
      }
      return out;
    }

    function planBatch(target, payload, { reset, replaceStyle = false, v23 = null, forceWardrobe = false, forceEgg = false, forceCarrierText = false, forceUniversal = false, rotIdx = 0 } = {}) {
      const { state: st, center, slots, gates, content } = target;
      const p = normalizePayload(payload, st.gen);
      const tools = DirectorControls.planToolCallBundle(target, p);
      if (tools.matched === Object.keys(p).length && tools.matched) return tools;
      for (const k of DirectorControls.toolKeys) delete p[k];
      const n = { ...st, ...p };
      n.engine = MODE_MAP.get(n.mode).engine;
      if (p.engine && p.engine !== n.engine) throw new Error(invalid);
      const patch = {};
      const changed = k => n[k] !== st[k];
      for (const k of Object.keys(p)) {
        if (k === 'carrierTextMap') {
          if (st.gen < 27 || !slots.has(CARRIER_TEXT_FIELD)) throw new Error('当前预设不支持单载体独立控字');
          continue;
        }
        const field = k === 'eggAutoRotate' ? fields.eggMode : fields[k];
        if (k === 'mix' ? !st.mix : !slots.has(field)) throw new Error('当前预设不支持' + (field || '轮换'));
      }
      if (st.climax != null && (changed('climax') || ((n.engine === '多格' || p.climax != null) && (changed('count') || changed('mode')))))
        n.climax = Math.min(n.climax, Math.ceil(n.count / 2));
      for (const [k, key] of Object.entries(fields)) if (changed(k) && slots.has(key)) patch[key] = n[k];
      const assign = vars => {
        for (const [key, val] of Object.entries(vars)) if (slots.has(key)) patch[key] = val;
      };
      let mixChanged = false;
      if (st.mix) {
        n.mix = { ...st.mix, ...p.mix };
        if (p.mix || changed('count')) {
          const vars = buildMixVariablesAndPreview(n.count, n.mix, n.gen).vars;
          for (const s of ['s','m']) {
            const touched = p.mix?.[s+'Carriers'] && (reset === s ||
              Object.keys(p.mix).some(k => k[0] === s && JSON.stringify(n.mix[k]) !== JSON.stringify(st.mix[k])));
            if (st.custom.includes(s) && reset !== s && (touched || changed('count')))
              throw new Error(engines[s] + '使用自定义轮换配方，请先检查该组。');
            if (touched) mixChanged = true;
            for (const key of mixKeys(s).slice(0, touched ? 3 : changed('count') ? 1 : 0)) patch[key] = vars[key];
          }
        }
      }
      const effCarrierTextMap = st.gen >= 27
        ? sanitizeCarrierTextMap(Object.hasOwn(p, 'carrierTextMap') ? p.carrierTextMap : (v23?.carrierTextMap ?? st.carrierTextMap ?? {}))
        : null;
      if (st.gen >= 27) n.carrierTextMap = effCarrierTextMap;
      const carrierTextChanged = st.gen >= 27 && (forceCarrierText || Object.hasOwn(p, 'carrierTextMap') ||
        JSON.stringify(effCarrierTextMap || {}) !== JSON.stringify(st.carrierTextMap || {}));
      if (st.gen >= 27 && slots.has(CARRIER_TEXT_FIELD) && (carrierTextChanged || mixChanged || changed('mode') || changed('bubble') || changed('polaroidStyle'))) {
        patch[CARRIER_TEXT_FIELD] = buildCarrierTextRuleText(n, effCarrierTextMap);
      }
      if (changed('polaroidStyle') || replaceStyle) {
        if (st.polaroidCustom && !replaceStyle) throw new Error('请先确认覆盖自定义拍立得款式。');
        assign(buildPolaroidFlavorVars(n.polaroidStyle));
      }
      if (st.gen >= 27 && slots.has('拍立得轮换文字指令') && (!st.polaroidCustom || replaceStyle) &&
          (carrierTextChanged || changed('polaroidStyle') || changed('bubble') || replaceStyle)) {
        const polEff = resolveCarrierTextState('polaroid', n.bubble, effCarrierTextMap, n.polaroidStyle);
        if (n.polaroidStyle === '纯净无字') {
          assign(buildPolaroidFlavorVars(n.polaroidStyle, polEff === 'on'));
        } else if (polEff === 'off') {
          patch['拍立得轮换文字指令'] = POLAROID_CARRIER_OFF_TEXT;
        } else {
          patch['拍立得轮换文字指令'] = buildPolaroidFlavorVars(n.polaroidStyle)['拍立得轮换文字指令'];
        }
      }
      const isPeekMode = ['内衣走光', '色气暴改', '直球走光'].includes(n.wardrobeMode);
      if (n.wardrobeMode && (changed('wardrobeMode') || changed('wardrobeGender') || forceWardrobe || (isPeekMode && changed('count')))) {
        assign(buildWardrobeGlobalVars(n.wardrobeMode, n.wardrobeGender, n.count, v23));
      }
      const explicitEggMode = Object.hasOwn(p, 'eggMode') || p.eggAutoRotate === true;
      const turningEggOn = changed('egg') && n.egg === '开' && !explicitEggMode;
      const hasV23Egg = Boolean(v23 && !explicitEggMode && (
        forceEgg ||
        turningEggOn ||
        (v23.eggAssignMode && v23.eggAssignMode !== 'unified') ||
        (!changed('eggMode') && v23.eggAssignMode === 'unified' && v23.eggUnifiedCarrier && n.egg === '开' && v23.eggUnifiedCarrier === st.eggMode)
      ));
      const effBaseEggMode = (turningEggOn && v23?.eggAssignMode === 'unified' && v23.eggUnifiedCarrier)
        ? v23.eggUnifiedCarrier
        : n.eggMode;
      const spicyChg = changed('spicyGenre') || changed('spicyCast') || changed('spicyAttire');
      const polAffectsEgg = changed('polaroidStyle') && (effBaseEggMode === '拍立得' || v23?.eggUnifiedCarrier === '拍立得' || hasV23Egg);
      if (st.eggMode && ((n.gen >= 32 && changed('egg')) || turningEggOn || changed('bubble') || changed('eggMode') || forceEgg || spicyChg || carrierTextChanged || polAffectsEgg || ((hasV23Egg || n.gen >= 32) && changed('eggCount')))) {
        assign(buildEggFrontendVars(effBaseEggMode, n.bubble, n.eggCount || 1, n.polaroidStyle || '轻小表情', hasV23Egg ? v23 : null, rotIdx, effCarrierTextMap, n.gen, n.egg === '开' ? v23 : null, n));
        if (patch['彩蛋互动形态']) n.eggMode = patch['彩蛋互动形态'];
      }
      if (st.gen >= 15 && (mixChanged || changed('mode') || changed('bubble') || changed('folioLayout') || carrierTextChanged || forceUniversal || spicyChg || (n.gen >= 32 && changed('count'))))
        assign(buildSingleProtocolVars(n.mix, n.bubble, n.mode, n.folioLayout || '双格手札', n.gen, effCarrierTextMap, v23, n.count, n));
      const updated = replaceValues(content, slots, patch);
      const changes = syncContainerGatesFromEntry0(gates, n);
      changes.push(...tools.changes);
      if (updated !== content) changes.unshift({ item: center, key: 'content', value: updated });
      // 预演不修改宿主，不依赖配置中心在数组中的位置。
      if (changes.length) {
        const overlay = new Map(changes.map(c => [c.item, { ...c.item, [c.key]: c.value }]));
        const check = inspect(target.entries.map(e => overlay.get(e) || e), n.mix);
        if (check.error || check.state.repairs) throw new Error(invalid);
      }
      return { changes, mix: mixChanged ? n.mix : null, state: n };
    }

    function plan(target, { kind, value, scope, v23, forceWardrobe, forceEgg, forceCarrierText, forceUniversal, rotIdx }) {
      const s = target.state;
      if (DirectorControls.toolKeys.includes(kind)) return DirectorControls.planToolCallBundle(target, { kind, value });
      if (kind === 'repair') return planBatch(target, {}, { v23, rotIdx });
      if (kind === 'mode' && value === '单格_杂志' && s.gen < 5) throw new Error('当前预设不含杂志条目。');
      if (kind === 'mix' && s.mix && Object.hasOwn(engines,scope)) {
        const mix = { ...s.mix };
        changeMix(mix, scope, value, s.gen);
        return planBatch(target, { mix: Object.fromEntries(Object.entries(mix).filter(([k]) => k[0] === scope)) },
          { reset: value === 'reset' ? scope : null, v23, rotIdx });
      }
      if (kind === 'egg' || kind === 'bubble') value = s[kind] === '开' ? '关' : '开';
      if (kind === 'polaroid') return planBatch(target, { polaroidStyle: value }, { replaceStyle: s.polaroidCustom, v23, rotIdx });
      if (kind === 'v23') return planBatch(target, {}, { v23, forceWardrobe, forceEgg, forceCarrierText, forceUniversal, rotIdx });
      if (!Object.hasOwn(fields,kind) || kind === 'engine') throw new Error(invalid);
      if (['count','climax','eggCount'].includes(kind)) {
        if (!Number.isInteger(value)) throw new Error('请输入整数。');
        value = Math.max(kind === 'climax' ? 0 : 1, Math.min(kind === 'count' ? 30 : kind === 'climax' ? 15 : 5, value));
      }
      return planBatch(target, { [kind]: value }, { v23, forceWardrobe, forceEgg, forceCarrierText, forceUniversal, rotIdx });
    }

    return { doubleFlavors, doubleHint, computeCleanSingleSlotBounds, MODES, POLAROID_TIERS, POLAROID_BACK_SCOPES, POLAROID_BACK_FLAVORS, SNS_ATTACHMENT_SCOPES,
      FOLIO_LAYOUT_TIERS, EGG_INTERACT_TIERS, EGG_ROTATION_POOL,
      PEEK_QUOTA_PRESETS, LINGERIE_FLAVORS, EGG_CARRIER_CATALOG, EGG_ASSIGN_MODES, CONCRETE_EGG_MODES,
      CARRIER_TEXT_FIELD, CARRIER_TEXT_DEFAULT, UNIVERSAL_ATTACH_FIELD, UNIVERSAL_ATTACH_DEFAULT,
      CARRIER_TEXT_LABELS, CARRIER_TEXT_KEYS, CARD_TEXT_CARRIERS,
      MODE_TO_CARRIER_KEY, EGG_CARRIER_TO_TEXT_KEY, sanitizeCarrierTextMap, resolveCarrierTextState,
      parseCarrierTextRuleText, buildCarrierTextRuleText, buildUniversalAttachmentProtocol,
      sanitizeLingerieCustom, sanitizeEggCustom, defaultV23Pref, normalizeV23Pref, resolvePeekQuotaCount,
      pickShuffledCarriers, resolveEggSlotCarriers, describeSingleEggCarrierSpec,
      WARDROBE_FIELDS, SPICY_FIELDS, SPICY_GENRES, SPICY_CASTS, SPICY_ATTIRES, sanitizeSpicyCustom, buildSpicyRule, WARDROBE_MODE_TIERS, WARDROBE_GENDER_TIERS, buildWardrobeGlobalVars, LINGERIE_RULE_ANCHOR,
      SINGLE_MIX_CATALOG, MANGA_MIX_CATALOG, RATIO_TIERS,
      capabilities, getSingleCatalog, getMangaCatalog, buildPolaroidFlavorVars,
      buildFolioLayoutTemplates, buildEggFrontendVars, buildSingleProtocolVars,
      enforceTweetDualMixRule, isValidTweetMix,
      defaultMixPref, buildMixVariablesAndPreview, parseGateMeta, effectiveBubble, evalGateMeta,
      detectContainerGen, syncContainerGatesFromEntry0, inspect, plan, planBatch, fields, normalizePayload, supportsMode, changeMix };
  })();
