  // pri 双核 4–9、14、15 与 17。目录、配额文本、拍立得三档、手札/整页信笺版式、彩蛋互动5档与门控语义对齐导演台 v2.7。计算阶段不改动宿主对象。
  const DirectorDualCore = (() => {
    const SV_OPEN = '{@' + 'setvar::';
    const SV_CLOSE = '@}';
    const REQUIRED_DUAL_VARS = ['引擎', '创作模式', '生图数量', '气泡开关', '彩蛋开关'];
    const POLAROID_FIELDS = ['拍立得风味档位', '拍立得导演风味说明', '拍立得正向风味Tag', '拍立得轮换文字指令', '拍立得负面追加Tag'];
    const PROTOCOL_FIELDS = ['单格轮换前端附加协议', '多格轮换前端附加协议', '多格手札文字指令', '多格手札前端附加协议'];
    const FOLIO_LAYOUT_FIELDS = ['手札内页版式', '单格手札内页规则说明', '单格手札思维链提示', '单格手札前端附加协议'];
    const EGG_MODE_FIELDS = ['彩蛋互动形态', '彩蛋形式与前端互动专规'];
    const WARDROBE_FIELDS = ['服装演出模式', '服装演出适用性别', '服装演出全局专规'];
    const WARDROBE_MODE_TIERS = [
      { key: '原装', label: '👗 按剧情正常穿' },
      { key: '内衣走光', label: '🎀 内衣走光', minGen: 22 },
      { key: '色气暴改', label: '🔥 真空擦边走光' },
      { key: '直球走光', label: '💋 真空直球走光' },
      { key: '泳装', label: '👙 全员泳装' },
    ];
    const WARDROBE_GENDER_TIERS = [
      { key: '仅女角', label: '只改女角' },
      { key: '仅男角', label: '只改男角' },
      { key: '男女全员', label: '男女都改' },
    ];
    const MULTILINE_FIELDS = new Set([...PROTOCOL_FIELDS, '单格手札内页规则说明', '单格手札前端附加协议', '彩蛋形式与前端互动专规', '服装演出全局专规']);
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
      { key: '轻小表情', label: '✨ 轻小表情', toast: '✨轻小表情+字（清爽默认）' },
      { key: '浓Emo贴纸', label: '💖 浓Emo', toast: '💖浓JK·Emo多表情贴纸+字' },
      { key: '纯净无字', label: '🤍 纯无字', toast: '🤍纯净无字无涂鸦白框' },
    ];
    const POLAROID_TIER_KEYS = POLAROID_TIERS.map(t => t.key);

    const FOLIO_LAYOUT_TIERS = [
      { key: '双格手札', label: '📖 双格手札', toast: '📖上下双格反差手札（100~180字）' },
      { key: '整页笔记', label: '✒️ 整页笔记', toast: '✒️整页连贯信笺笔记（150~350字）' },
      { key: '交替混排', label: '🔀 交替混排', toast: '🔀同轮交替输出双格手札与整页信笺笔记' },
    ];
    const FOLIO_LAYOUT_KEYS = FOLIO_LAYOUT_TIERS.map(t => t.key);

    const EGG_INTERACT_TIERS = [
      { key: '纯画作', label: '🖼️ 纯图', toast: '🖼️纯画作彩蛋（无附加前端块）' },
      { key: '番外推文', label: '📱 推文', toast: '📱平行番外动态推文+角色评论楼' },
      { key: '双格手札', label: '📖 手札', toast: '📖平行番外三页双格反差手札' },
      { key: '整页笔记', label: '✒️ 笔记', toast: '✒️平行番外150~350字整页信笺笔记' },
      { key: '自动轮抽', label: '🎲 轮抽', toast: '🎲每轮自动单选轮抽（推文/手札/笔记）' },
    ];
    const CONCRETE_EGG_MODES = ['纯画作', '番外推文', '双格手札', '整页笔记'];
    const EGG_ROTATION_POOL = ['整页笔记', '番外推文', '双格手札'];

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
      };
    }

    function buildWardrobeGlobalVars(modeKey = '原装', genderKey = '仅女角') {
      if (!WARDROBE_MODE_TIERS.some(t => t.key === modeKey) || !WARDROBE_GENDER_TIERS.some(t => t.key === genderKey)) {
        throw new Error('无法识别服装演出模式或适用性别。');
      }
      const eroticScope = '适用范围为' + genderKey + '。单人衣柜指令优先，标有 🛡️锁原装 的真同人免改。';
      const swimScope = '全局泳装对同人本尊与原创全员生效（不受原作服装保护限制），忽略改造档的「' + genderKey + '」性别筛选。单人衣柜指令优先，单人选择「按剧情正常穿」即豁免。';
      let rule = '【当前全局服装演出：👗 原装剧情服】未在 `<历史前文>` 单独下发【👗衣柜已锁定 / 单人暴改·泳装指令】的角色均按正文与原装设定正常着装；若 `<历史前文>` 下发了某角色的单人衣柜锁定（含无DNA存档的首套原装锁定 `base`）或单人暴改/泳装指令，则对该角色按单人指令执行。';
      if (modeKey === '色气暴改' || modeKey === '直球走光') {
        const isDirect = modeKey === '直球走光';
        const header = isDirect
          ? '【当前全局服装演出：💋 真空直球走光（档2·与擦边走光共用 erotic 衣柜）】'
          : '【当前全局服装演出：🔥 真空擦边走光（档1·色气暴改）】';
        const tierRule = isDirect
          ? '【档2直球失守尺度与分级解封】与档1共用同一套零内衣清凉装无需重画衣服，解除差一毫米遮挡限制：遇俯身/抬臂/风吹/交叠腿或近景缝隙时允许直接画出 `wardrobe malfunction, accidental slip` 意外走光失守画面，触发失守图按 #11 自动升入 `nsfw, uncensored, rating:explicit` 解封；未暴改同框角色的 <uc> 排斥高露肤词防串衣。'
          : '【档1临界擦边尺度与分级托底】死卡差一毫米临界擦边不直接露点，日常剧情张力拉满；凡画面含真空轮廓或走光隙间时按 #11 保底 `nsfw, rating:questionable` 防保守 UC 糊出假抹胸或安全裤；未暴改同框角色的 <uc> 排斥高露肤词防串衣。';
        rule = [
          header + eroticScope,
          '【1. 内层全真空与禁安全裤封杀】少的更少，布料单调递减，绝对禁止给短款、泳装、内衣、浴巾、已裸或男角赤膊反向添衣。男女分流：女角定妆串必含 `no bra, no panties`，该角 `<uc>` 必压 `bra, panties, safety shorts, bike shorts, undershorts, camisole, bandeau`；男角仅解扣敞怀露胸腹肌与低腰人鱼线，绝不套用女装。',
          '【2. 外层减料与真空视觉证据】100% 保留头颈耳腕标志身份配饰与原衣主副色材质：薄软衣料写 `clinging thin fabric, taut across chest, skindentation` 贴肤显轮廓；硬挺外套/裙装削为大敞领腋下侧隙零肩带 + 及胯高开叉或微掀超短摆露裸侧胯腰窝零底裤系带。',
          '【3. 70%+ 走光窥视构图与微物理催化】拒绝正面立正站桩并严守 #13 禁崩脸极端顶底拍，7成以上镜头自动切为「俯身撑桌 + `slight high angle` 窥敞领无内衣深沟」「登阶/回眸/交叠腿/抬臂拉伸下摆 + `slight low angle` 拍微扬短摆无安全裤腿根与裸侧胯」「微风吹贴掀角 `wind lift` 或单手虚按裙摆 + 局部侧胯裙沿特写」。',
          tierRule,
          '首次定妆或换整套新衣时，在 </images> 后按 #43 于 <wardrobe_save> 回传 @save|角色名|erotic|完整英文服装定妆串（档1与档2共用 erotic 槽）。',
        ].join('\n');
      } else if (modeKey === '内衣走光') {
        rule = [
          '【当前全局服装演出：🎀 内衣走光（lingerie_peek · 外衣剪裁暴改 + 角色色心机内衣双层露边）】' + eroticScope,
          '【1. 外衣「少的更少」同步剪裁暴改 + 内层角色色心机内衣双层露边】若 `<历史前文>` 已下发该角色的 `【👗衣柜已锁定(lingerie_peek)】` 且剧情未发生换新日常衣，100% 原样照抄该锁定三段串严禁改色改款！首次定妆或剧情换新日常衣时，100% 保留原衣主副色、标志材质与头颈耳腕招牌配饰：严实高领/长袍/长上衣同步剪裁改造成超短露腰 `cropped`、深 V 大敞领或滑肩款；严实长裤/长裙改造成低腰超短款或及胯超高开叉；从敞领、露腰沿、低腰高叉处大面积露出同色系超细系带镂空蕾丝内搭、高拉腰侧系带与吊带腿环形成双层露边。',
          '【2. 禁反向添衣与男女精准分流】原衣本就是泳装、睡裙、浴巾或清凉装时严禁反向添外衣，直接就地做镂空细带化心机改造；女角该角 `<uc>` 压制严实打底词 `camisole, undershorts, safety shorts, bike shorts` 防把精致蕾丝细带糊成普通秋衣打底裤；男角改造成短款敞怀西装或半解扣紧身衬衫，露出皮革战术胸背带（harness）与低腰人鱼线，绝不套用女装蕾丝裙袜；未改造同框角色的 `<uc>` 排斥高露肤内衣词防串衣。',
          '【3. 70%+ 走光窥视构图与分级托底】拒绝正面呆板站桩并严守 #13 禁崩脸极端顶底拍，7 成以上镜头切为俯身撑桌 + `slight high angle` 拍敞领蕾丝深沟、登阶/交叠腿/抬臂拉伸下摆 + `slight low angle` 拍高叉裙沿吊带腿环与腰侧细带、或微风吹掀衣角 `wind lift` 特写；凡含大面积内衣走光露边时按 #11 保底 `rating:questionable` 防保守 UC 抹平蕾丝细节。',
          '【4. 三段式衣架回传与新衣双存】首次定妆或剧情换新日常衣时，在 </images> 后按 #43 于 <wardrobe_save> 回传 `@save|角色名|lingerie_peek|上半身; 下半身与鞋袜; 衣服小细节`（露出的蕾丝边、系带腿环与招牌配饰写入第三段 details）；若属新角色首秀或剧情刚换了新日常原装，同轮须一并回传未经改造的干净 `@save|角色名|base|上半身; 下半身与鞋袜; 衣服小细节` 供日常底档留存。',
        ].join('\n');
      } else if (modeKey === '泳装') {
        rule = [
          '【当前全局服装演出：👙 全员泳装】' + swimScope,
          '真同人已下发 _(swimsuit) 官皮时优先调用官皮。原创或无官皮角色按原衣主副色与性格定制专属泳装，100% 保留头颈耳腕标志身份配饰，绝对禁止给已裸或裹浴巾的角色反向添衣。',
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

    function buildPolaroidFlavorVars(tierKey) {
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
          '拍立得导演风味说明': '【当前拍立得款式：🤍纯净无字纯白框】100% 保持极简干净的三窄一宽纯白拍立得相纸外框与清透原画，严禁添加任何荧光涂鸦、小表情贴纸、猫耳胡须，且拍立得底边 100% 严禁写任何文字或 Text:',
          '拍立得正向风味Tag': 'clean minimalist plain white polaroid border without any doodles or stickers,',
          '拍立得轮换文字指令': '⚠️当前拍立得已锁定【纯净无字版】！即使本轮其他载体有文字，凡抽中拍立得相卡时 100% 严禁写 `chinese text / Text:`，且该图全员 `<uc>` 必加 `text, chinese text, english text`',
          '拍立得负面追加Tag': 'doodles, stickers, emoji, drawn heart, drawn cat ears, drawn whiskers, neon doodles, text, chinese text, english text',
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

    function enforceTweetDualMixRule(mixObj, gen = 14) {
      if (!mixObj || !Array.isArray(mixObj.sCarriers)) return mixObj;
      const allowed = new Set(getSingleCatalog(gen).map(c => c.id));
      mixObj.sCarriers = [...new Set(mixObj.sCarriers.filter(id => allowed.has(id)))];
      if (gen < 14) {
        mixObj.sCarriers = mixObj.sCarriers.filter(id => id !== 'tweet');
      } else if (mixObj.sCarriers.includes('tweet') && mixObj.sCarriers.includes('folio')) {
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

    function buildEggFrontendVars(concreteEggMode, bubbleFlag = '开') {
      const isBubOn = bubbleFlag !== '关';
      const mode = CONCRETE_EGG_MODES.includes(concreteEggMode) ? concreteEggMode : '纯画作';
      const pureArtBase =
        '彩蛋第 2 页图片的 `<prompts>` 保持原版纯画作彩蛋形式不变：按抽到的绿灯内容或画面张力自由选用**单图、二格或多格漫画、分屏或媒介 UI**（单图用 `This is a single borderless full-page panel` 或常规单图写法；分格漫画 `<uc>` 不排斥 `comic`），**不套画内 `scrapbook` 手账/丝绒相框，且除非彩蛋画面内容本身含角色对白或衣服印字/标牌/屏幕等场景文字，否则严禁在画内签写手札短题或彩蛋标题 `Text:`**；';

      if (mode === '番外推文') {
        const snsTail = isBubOn
          ? '发帖文案仅在 `<scene_composition>` 末尾零引号写 `, chinese text, text. Text: 6~15字番外发帖短句`；并在该彩蛋 `</prompts>` **之后**、`</image>` **之前**输出以下 `<sns_replies>`（严格按 6 列发帖 + 8 列回复，严禁省略评论！）：\n<sns_replies>\n@poster|发帖角色名|@账号ID|-或v|情境时点(无明确日历禁瞎编，如 刚刚)|🔁 12 · ♡ 86\n@reply|评论角色名1|@评论ID_1|-或v|1分钟前|@发帖人ID|围观该番外彩蛋画面的角色吐槽或起哄评论|♡ 42\n@reply|评论角色名2|@评论ID_2|-或v|刚刚|@评论ID_1|楼中楼互怼或补充吐槽|♡ 19\n</sns_replies>'
          : '当前全局文字为【关】：保留纯净无字社交动态卡片界面构图，不写 `Text:` 与 `<sns_replies>`，直接闭合 `</image>`。';
        return {
          '彩蛋互动形态': '番外推文',
          '彩蛋形式与前端互动专规':
            '【当前彩蛋锁定：📱平行番外动态推文帖 + 角色评论盖楼（仅作用于最末位彩蛋 `<image>` 块，严禁反向改动前面正片正常图的槽位结构！）】本轮彩蛋画面统一采用社交动态帖卡片装帧：主串禁写 `solo`（改用 `solo focus, chibi inset`），竖图 `832x1216` 写 `fake phone screenshot, social network, social media post, like and retweet, chibi inset, full-screen clean minimalist white or sleek dark-mode social media post card interface, subtle red heart like icon and retweet arrows along bottom bar`（横图 `1216x832` 换 `fake screenshot, full-width widescreen desktop social media post card interface spanning edge to edge`；西幻/古风换 `full-bleed fantasy adventurer guild crystal bulletin post card interface`）；【拆槽铁律】该彩蛋的 `<character_1>` 钉在左上 `{0.130,0.085}`（横 `{0.095,0.110}`）专画发帖人 Q 版圆头像（写 `girl/boy, chibi, chibi inset, circular profile picture icon, head only, face focus` + 极简发色瞳色Q版表情，禁塞全身调用串，UC 压 `1.4::torso, upper body, full body, breasts, arms, hands::, text`），`<character_2+>` 钉在 `{0.500,0.575}` 用正比角色 100% 忠实还原抽到的绿灯彩蛋词条画面（保原尺度/姿态/服装，UC 必加 `1.4::chibi, chibi inset::, speech bubble, text, comment section`）；' + snsTail,
        };
      }

      if (mode === '双格手札') {
        const folioTail = isBubOn
          ? '仅在该彩蛋 `</prompts>` **之后**、`</image>` **之前**额外输出 4 行双格反差 `<folio_note>`：\n<folio_note>\n@cover|7选1底皮(note/wax/talisman/classified/sakura/lavender/velvet，高尺度优先velvet)|BONUS.01|情境时点(无明确日历禁瞎编，写如 零点落幕后 或填 -)|6~16字番外手札标题|执笔署名\n@upper|番外现场速记|50~95字平行番外表面经过或嘴硬纪事(可用 **重点划线**)\n@lower|暗格夹页私语|50~95字平行番外真实心声或失控复盘(可用 ~~点击刮开涂黑真心话~~)\n@seal|简短PS(无填-)|2~4字方印(如 深夜特典)\n</folio_note>'
          : '当前全局文字为【关】：输出纯净无字原版彩蛋画面，不写 `Text:` 与 `<folio_note>`，直接闭合 `</image>`。';
        return {
          '彩蛋互动形态': '双格手札',
          '彩蛋形式与前端互动专规':
            '【当前彩蛋锁定：📖平行番外三页双格反差手札（仅作用于最末位彩蛋 `<image>` 块！）】' + pureArtBase + folioTail,
        };
      }

      if (mode === '整页笔记') {
        const letterTail = isBubOn
          ? '仅在该彩蛋 `</prompts>` **之后**、`</image>` **之前**额外输出 5 行整页连贯信笺版 `<folio_note>`（总正文严格控制在 **150~350 字**：单张彩蛋推荐写满 220~340 字铺开平行 IF 微故事或深夜私密长日记，若彩蛋数量≥2 则每篇精炼在 150~220 字）：\n<folio_note>\n@cover|7选1底皮(note/wax/talisman/classified/sakura/lavender/velvet，高尺度优先velvet)|LETTER.EX|情境时点(无明确日历禁瞎编，写如 烛火微暗的深夜 或填 -)|6~18字番外信笺标题|执笔署名\n@p1|60~120字第一段（顺着抽到的绿灯彩蛋画面起笔定格私密契机与感官细节，可用 **重点划线**）\n@p2|60~120字第二段（连贯铺开平行番外里的心理拉扯、角色关系张力或幕后隐情）\n@p3|50~110字第三段（深夜落笔余韵或藏不住的真心话，可用 ~~点击显影涂改句~~；若前两段已满160+字且意尽可填 @p3|-）\n@sign|页尾简短P.S.(无填-)|落款署名|2~4字方印(如 孤本特典)\n</folio_note>'
          : '当前全局文字为【关】：输出纯净无字原版彩蛋画面，不写 `Text:` 与 `<folio_note>`，直接闭合 `</image>`。';
        return {
          '彩蛋互动形态': '整页笔记',
          '彩蛋形式与前端互动专规':
            '【当前彩蛋锁定：✒️平行番外 150~350 字整页连贯信笺笔记（仅作用于最末位彩蛋 `<image>` 块！）】' + pureArtBase + letterTail,
        };
      }

      return {
        '彩蛋互动形态': '纯画作',
        '彩蛋形式与前端互动专规':
          '【当前彩蛋互动形态：🖼️ 纯画作（无附加前端块）】彩蛋不强制画成多格漫画，完全按抽到的绿灯内容或画面张力自由选用**单图、二格或多格漫画、分屏或媒介 UI**；若选用单图则用 `This is a single borderless full-page panel` 或常规单图写法；若选用分格漫画，每格单帧定格、格间有视线/因果/时间联动、`<uc>` 中绝不排斥 `comic`；除非画面内容本身含角色对白或场景固有文字，否则不在画内写彩蛋标题 `Text:`；在 `</prompts>` 后直接闭合 `</image>`，不输出任何前端附加标签。',
      };
    }

    function buildSingleProtocolVars(mix, bubbleFlag = '开', activeMode = '单格_轮换', folioLayoutKey = '双格手札', gen = 15) {
      const isBubOn = bubbleFlag !== '关';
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
        return base;
      }
      const eggExempt = '（最末位彩蛋 <image> 除外，彩蛋严格按 #42 彩蛋互动专规输出对应前端块）';
      let sProto = `<!-- 本轮正片无需输出任何 </prompts> 后的前端附加标签，直接闭合 </image>${eggExempt} -->`;
      if (isBubOn && Array.isArray(mix?.sCarriers)) {
        if (mix.sCarriers.includes('tweet')) {
          sProto = `[单格轮换·推文混排前端与拆槽隔离必检：1. 仅当本张 <image> 抽中【⑦动态推文社交帖卡片】时，主串禁写 solo（单人改写 1girl, solo focus, chibi inset）并在末尾零引号写唯一 Text: 6~16字推文配文，char_1 钉在左上专画独立Q版圆头像(禁塞全身调用串，UC斩躯干)、char_2+ 画主照片正比角色(UC加 1.4::chibi, chibi inset::)，且必须在 </prompts> 后、</image> 前闭合输出 <sns_replies>（每条 @ 独占单行禁换行、禁加序号）：\n<sns_replies>\n@poster|发帖角色名|@账号ID|-或v|情境时点(无明确日历禁编，如 刚刚)|🔁 12 · ♡ 86\n@reply|评论角色名1|@评论ID_1|-或v|1分钟前|@发帖人ID|角色围观吐槽或嘴硬互动单行评论|♡ 42\n@reply|评论角色名2|@评论ID_2|-或v|刚刚|@评论ID_1|楼中楼互怼或起哄单行评论|♡ 19\n</sns_replies>\n2. 同轮其余【无框原画】及①~⑥非推文载体图严禁拆左上Q版头像槽（char_1 直接放正比主角色，单人原画照常写 solo），并在 </prompts> 后直接闭合 </image> 严禁输出 <sns_replies>${eggExempt}]`;
        } else if (mix.sCarriers.includes('folio')) {
          sProto = isV17
            ? `【轮换前端附加协议（单协议隔离 · 当前版式：${tpl.layout}）】：仅当本轮文字开启且本张图选用【⑧秘藏手札/信笺贴画页】时，在 </prompts> 后、</image> 前追加以下 <folio_note>：\n${tpl.xmlBlock}\n本轮其余正片无框原画或非手札载体图直接闭合 </image>，严禁输出 <folio_note>${eggExempt}！`
            : `【轮换前端附加协议（单协议隔离）】：仅当本轮文字开启且本张图选用【⑧秘藏手札贴画页】时，在 </prompts> 后、</image> 前追加 4 行 <folio_note>：\n<folio_note>\n@cover|note或wax或talisman或classified|编号(如 NO.01)|情境时点(原文未写具体日期则严禁瞎编日历，只写如 阵雨初歇的午后 或填 -)|6~16字手札标题|执笔人署名\n@upper|上半页小标题|50~90字上半页表面纪事(可用 **重点词** 高亮)\n@lower|下半页小标题|50~90字下半页事后真心话复盘(可用 ~~涂黑真心话~~ 做刮开涂黑字)\n@seal|简短PS附注|2~6字印章词\n</folio_note>\n本轮其余正片无框原画或非手札载体图直接闭合 </image>，严禁输出 <folio_note>${eggExempt}！`;
        }
      }
      const mProto = (isBubOn && Array.isArray(mix?.mCarriers) && mix.mCarriers.includes('m_folio'))
        ? (isV17
          ? `【多格轮换前端附加协议（当前版式：${tpl.layout}）】：仅当本页选用【④整页多格秘藏手札/笔记拼贴页】时，在 </prompts> 后、</image> 前追加 <folio_note>（${tpl.mShortHint}）；其余正片漫画或非手札页直接闭合 </image>${eggExempt}！`
          : `【多格轮换前端附加协议】：仅当本页选用【④整页多格秘藏手札拼贴页】时，在 </prompts> 后、</image> 前追加 4 行 <folio_note>（@cover|题材|编号|防瞎编情境时点|标题|署名 / @upper|...|50~90字上半页纪事 / @lower|...|50~90字下半页复盘含~~涂黑心声~~ / @seal|PS|印章）；其余正片漫画或非手札页直接闭合 </image>${eggExempt}！`)
        : `<!-- 本轮正片无需输出任何 </prompts> 后的前端附加标签，直接闭合 </image>${eggExempt} -->`;
      const mFolioTextRule = isBubOn
        ? (isV17
          ? '当前全局文字为【开】：主串第 4 行写 `chinese text, text. `（省去 `manga page` 与 `speech bubble`），每张贴画照片留白底边仅签 **4~8 字精炼短注**（焦点槽尾接纯英文零引号句 `. Neat dark-brown handwritten journal caption clearly written on the unobstructed bottom margin of this mounted print. Text: 4~8字短注`），把完整叙事留给第 3 页手札/信笺笔记'
          : '当前全局文字为【开】：主串第 4 行写 `chinese text, text. `（省去 `manga page` 与 `speech bubble`），每张贴画照片留白底边仅签 **4~8 字精炼短注**（焦点槽尾接纯英文零引号句 `. Neat dark-brown handwritten journal caption clearly written on the unobstructed bottom margin of this mounted print. Text: 4~8字短注`），把完整心路历程留给第 3 页双页小作文')
        : '⛔当前全局文字已【关闭】：省去第 4 行 `chinese text, text.` 与全部 `Text:`，全员 `<uc>` 必加 `text, chinese text, english text`，输出纯净无字手账贴画拼贴';
      const mFolioProto = isBubOn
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
        sQuotaText = `本轮已关闭普通无框原画！整轮共 ${N} 张图必须 100% 全部使用下方【单格允许载体白名单】（0 张无框原画，在已勾选的 ${sPicked.length} 种载体间均匀交替穿插，禁止同一种载体连刷！）`;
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

    function effectiveBubble(st, targetMode = st?.mode) {
      const style = st?.polaroidStyle ?? st?.polStyle;
      return (targetMode === '单格_拍立得' && style === '纯净无字') ? '关' : st.bubble;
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
      ...REQUIRED_DUAL_VARS, '高潮页数量', '彩蛋数量',
      ...EGG_MODE_FIELDS, ...MIX_FIELDS, ...POLAROID_FIELDS,
      ...FOLIO_LAYOUT_FIELDS, ...PROTOCOL_FIELDS, ...WARDROBE_FIELDS,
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
        const expectedPol = buildPolaroidFlavorVars(polaroidStyle);
        polaroidCustom = POLAROID_FIELDS.some(k => value(k) !== expectedPol[k]);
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

      const state = {
        gen, engine, mode, bubble, egg, count, climax, eggCount, activeEntries, totalEntries: entries.length,
        polaroidStyle, polaroidCustom, folioLayout, eggMode,
        ...(cap.wardrobe ? { wardrobeMode, wardrobeGender } : {}),
        ...(cap.mix ? readMix(slots, count, pref, gen) : { mix: null, custom: [] }),
      };
      state.repairs = syncContainerGatesFromEntry0(gates, state).length;
      return { entries, center, id: center.id, content, slots, gates, state };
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
      wardrobeMode: WARDROBE_FIELDS[0], wardrobeGender: WARDROBE_FIELDS[1] };
    const options = { engine: Object.values(engines), bubble: ['开','关'], egg: ['开','关'],
      polaroidStyle: POLAROID_TIER_KEYS, folioLayout: FOLIO_LAYOUT_KEYS, eggMode: CONCRETE_EGG_MODES,
      wardrobeMode: WARDROBE_MODE_TIERS.map(t => t.key), wardrobeGender: WARDROBE_GENDER_TIERS.map(t => t.key) };
    function supportsMode(key, gen) {
      const cap = capabilities(gen);
      return MODE_MAP.has(key) && (key !== '单格_杂志' || cap.magazine) &&
        (key !== '单格_推文' || cap.tweet) && (!key.endsWith('_手札') || cap.folio);
    }
    function normalizePayload(p, gen = 22) {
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
        if (k === 'mode') {
          if (!supportsMode(v, gen) || (p.engine !== undefined && p.engine !== MODE_MAP.get(v).engine)) bad();
        } else if (k === 'eggAutoRotate') {
          if (typeof v !== 'boolean') bad();
        } else if (['count','climax','eggCount'].includes(k)) {
          if (!Number.isInteger(v) || v < (k === 'climax' ? 0 : 1) || v > (k === 'count' ? 30 : k === 'climax' ? 15 : 5)) bad();
        } else if (!Object.hasOwn(options,k) || !options[k].includes(v) || (k === 'wardrobeMode' && v === '内衣走光' && gen < 22)) bad();
        out[k] = v;
      }
      return out;
    }

    function planBatch(target, payload, { reset, replaceStyle = false } = {}) {
      const { state: st, center, slots, gates, content } = target;
      const p = normalizePayload(payload, st.gen);
      const n = { ...st, ...p };
      n.engine = MODE_MAP.get(n.mode).engine;
      if (p.engine && p.engine !== n.engine) throw new Error(invalid);
      const patch = {};
      const changed = k => n[k] !== st[k];
      for (const k of Object.keys(p)) {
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
      if (changed('polaroidStyle') || replaceStyle) {
        if (st.polaroidCustom && !replaceStyle) throw new Error('请先确认覆盖自定义拍立得款式。');
        assign(buildPolaroidFlavorVars(n.polaroidStyle));
      }
      if (changed('wardrobeMode') || changed('wardrobeGender')) assign(buildWardrobeGlobalVars(n.wardrobeMode, n.wardrobeGender));
      if (st.eggMode && (changed('bubble') || changed('eggMode'))) assign(buildEggFrontendVars(n.eggMode, n.bubble));
      if (st.gen >= 15 && (mixChanged || changed('mode') || changed('bubble') || changed('folioLayout')))
        assign(buildSingleProtocolVars(n.mix, n.bubble, n.mode, n.folioLayout || '双格手札', n.gen));
      const updated = replaceValues(content, slots, patch);
      const changes = syncContainerGatesFromEntry0(gates, n);
      if (updated !== content) changes.unshift({ item: center, key: 'content', value: updated });
      // 预演不修改宿主，不依赖配置中心在数组中的位置。
      if (changes.length) {
        const overlay = new Map(changes.map(c => [c.item, { ...c.item, [c.key]: c.value }]));
        const check = inspect(target.entries.map(e => overlay.get(e) || e), n.mix);
        if (check.error || check.state.repairs) throw new Error(invalid);
      }
      return { changes, mix: mixChanged ? n.mix : null, state: n };
    }

    function plan(target, { kind, value, scope }) {
      const s = target.state;
      if (kind === 'repair') return planBatch(target, {});
      if (kind === 'mode' && value === '单格_杂志' && s.gen < 5) throw new Error('当前预设不含杂志条目。');
      if (kind === 'mix' && s.mix && Object.hasOwn(engines,scope)) {
        const mix = { ...s.mix };
        changeMix(mix, scope, value, s.gen);
        return planBatch(target, { mix: Object.fromEntries(Object.entries(mix).filter(([k]) => k[0] === scope)) },
          { reset: value === 'reset' ? scope : null });
      }
      if (kind === 'egg' || kind === 'bubble') value = s[kind] === '开' ? '关' : '开';
      if (kind === 'polaroid') return planBatch(target, { polaroidStyle: value }, { replaceStyle: s.polaroidCustom });
      if (!Object.hasOwn(fields,kind) || kind === 'engine') throw new Error(invalid);
      if (['count','climax','eggCount'].includes(kind)) {
        if (!Number.isInteger(value)) throw new Error('请输入整数。');
        value = Math.max(kind === 'climax' ? 0 : 1, Math.min(kind === 'count' ? 30 : kind === 'climax' ? 15 : 5, value));
      }
      return planBatch(target, { [kind]: value });
    }

    return { MODES, POLAROID_TIERS, FOLIO_LAYOUT_TIERS, EGG_INTERACT_TIERS, EGG_ROTATION_POOL,
      WARDROBE_FIELDS, WARDROBE_MODE_TIERS, WARDROBE_GENDER_TIERS, buildWardrobeGlobalVars,
      SINGLE_MIX_CATALOG, MANGA_MIX_CATALOG, RATIO_TIERS,
      capabilities, getSingleCatalog, getMangaCatalog, buildPolaroidFlavorVars,
      buildFolioLayoutTemplates, buildEggFrontendVars, buildSingleProtocolVars,
      enforceTweetDualMixRule, isValidTweetMix,
      defaultMixPref, buildMixVariablesAndPreview, parseGateMeta, effectiveBubble, evalGateMeta,
      detectContainerGen, syncContainerGatesFromEntry0, inspect, plan, planBatch, fields, normalizePayload, supportsMode, changeMix };
  })();
