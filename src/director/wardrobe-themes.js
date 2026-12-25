  // ==================== 20 款二游专属双性别主题衣架配方与盲盒/自定义工具 (director/wardrobe-themes.js) ====================
  const WardrobeThemes = (() => {
    const THEME_GROUPS = [
      ['A', 'A 假日私密'],
      ['B', 'B 王牌诱惑'],
      ['C', 'C 东方异域'],
      ['D', 'D 礼服制服'],
      ['E', 'E 舞台奇幻'],
    ];

    // 20 款内置独立「女款 female + 男款 male」双配方字典（按角色性别位单选投喂，防男角误穿女裙黑丝 & 省一半 Token）
    const THEME_RECIPES = {
      'theme:swimsuit': {
        group: 'A',
        label: '👙 专属泳装',
        female: '角色代表色定制泳装（飒爽金环细绳比基尼配半透防晒短衫 / 冷艳高叉镂空连体泳衣配薄纱腰帕 / 甜美荷叶边分体泳衣）',
        male: '角色代表色敞怀印花沙滩短衫露胸腹肌线条 + 抽绳冲浪短裤或竞技低腰泳裤 + 防水腕带太阳镜挂颈细节',
      },
      'theme:pajamas': {
        group: 'A',
        label: '💤 私密睡衣',
        female: '角色代表色真丝蕾丝细吊带露背短睡裙配半透明薄纱晨袍与松软床袜（或宽大松垮微敞领男友风白衬衫露腿根）',
        male: '角色代表色真丝滚边微敞怀浴袍/睡袍（腰带松系大方露出锁骨与胸腹肌）+ 同色系宽松丝质睡裤',
      },
      'theme:bunny': {
        group: 'B',
        label: '🐰 兔女郎/兔侍应',
        female: '禁千篇一律黑皮赌场模板！角色原衣色与面料（丝绒/亮面/工装拉链）定制高叉露背兔女郎连体礼服 + 同色兔耳发箍 + 吊带丝袜颈饰',
        male: '角色代表色绅士兔耳发箍 + 修身露背丝绒马甲叠穿半解扣大敞领白衬衫露胸膛锁骨 + 领结、袖箍腕带与修身西裤皮鞋',
      },
      'theme:race_queen': {
        group: 'B',
        label: '🏁 赛车女郎/车手',
        female: '亮面漆皮角色双拼色超短露腰赛车夹克 + 超高叉紧身赛车连体衣或微百褶短裙 + 单/双侧长筒袜配腿环搭扣与赛车短靴',
        male: '角色双拼色重机车亮面拉链半敞赛车皮夹克（内层无打底或紧身低领背心露胸腹肌）+ 战术半指赛车手套与修身机车皮裤长靴',
      },
      'theme:maid': {
        group: 'B',
        label: '🧹 女仆/执事',
        female: '按性格适配古典长裙女仆或露肩蕾丝超短裙轻女仆 + 精致荷叶边围裙、蝴蝶结颈圈、蕾丝头饰与吊带白丝/黑丝',
        male: '禁欲系角色暗色修身三件套执事燕尾服（或挽袖执事马甲衬衫）+ 银质怀表链、领巾胸针与白手套西裤',
      },
      'theme:nurse': {
        group: 'B',
        label: '🩺 甜心护士/医生',
        female: '修身收腰微敞领短款粉白/纯白护士连衣裙 + 角色色十字发卡 + 听诊器挂饰与白色蕾丝吊带长筒丝袜',
        male: '禁欲系修身敞怀白大褂 + 内搭半解扣角色色修身衬衫与松垮领带 + 听诊器挂颈、金属胸牌与黑色医用/皮质手套',
      },
      'theme:qipao': {
        group: 'C',
        label: '🏮 旗袍/新中式',
        female: '角色代表色丝绸暗纹织锦改良旗袍 + 精致盘扣与胸口水滴镂空/大露背剪裁 + 及胯超高双开叉露大腿金属/蕾丝腿环与细高跟',
        male: '角色代表色暗纹丝绸改良新中式立领盘扣唐装/长衫（半解上三颗盘扣敞露胸肌锁骨）+ 修身深色长裤与玉佩流苏腰饰',
      },
      'theme:kimono': {
        group: 'C',
        label: '👘 和服浴衣',
        female: '印有角色代表色花卉暗纹的华丽和服或夏日浴衣 + 撞色织锦大腰封带结与流苏绳饰 + 单侧微滑肩露锁骨与发簪小细节',
        male: '角色代表色暗纹敞领男士和服浴衣外披羽织（衣襟微敞露结实胸膛锁骨）+ 织锦角带腰封、折扇或腰挂绳饰与木屐',
      },
      'theme:miko': {
        group: 'C',
        label: '⛩️ 巫女/神官服',
        female: '露腋侧镂空系带白小袖上衣 + 角色色/绯红高腰开叉巫女袴裙 + 宽蝴蝶结发带、金铃铛与足袋木屐细节',
        male: '冷冽日式神官风：微敞领纯白狩衣单衣 + 角色色/绯红织纹高腰指贯袴长裤 + 金铃纸垂护符绳结与木屐细节',
      },
      'theme:dancer': {
        group: 'C',
        label: '🕌 舞娘/沙漠王子',
        female: '半透明彩色雪纺露腰飞袖与轻纱 + 缀满金币宝石细链的角色色抹胸与低腰高开叉飘逸长纱裙 + 赤足金属脚链手镯腰链',
        male: '异域沙漠王子风：半透明金边角色色敞怀短坎肩（完全展露胸腹肌与人鱼线）+ 丝绸宽松灯笼长裤与宝石金属臂环、宽腰封颈链',
      },
      'theme:wedding': {
        group: 'D',
        label: '👰 婚纱/新郎礼服',
        female: '甜美纯白珠光花嫁或高冷黑金/绯红暗黑花嫁自适应：半透蕾丝头纱 + 抹胸镂空鱼尾/高开叉层叠纱裙 + 蕾丝长手套、吊带丝袜捧花',
        male: '纯白金边或暗黑绯红高定修身新郎燕尾礼服西装 + 丝缎马甲领结、角色色矜贵胸花、金属肩链与礼服白手套',
      },
      'theme:evening_gown': {
        group: 'D',
        label: '🥂 红毯晚礼服',
        female: '角色代表色丝缎挂脖深 V 大露背贴身鱼尾高开叉晚礼服长裙 + 肘上丝缎长手套、细钻颈链与细高跟凉鞋',
        male: '角色代表色丝绒青果领修身晚礼服西装外套 + 微解两颗顶扣的丝质礼服衬衫露锁骨、宝石袖扣胸针与修身礼服长裤',
      },
      'theme:ol': {
        group: 'D',
        label: '👠 秘书OL/西装杀',
        female: '紧绷微透修身衬衫（微解顶扣隐约透出同色蕾丝边）+ 高腰包臀高开叉一步铅笔裙 + 超薄透肉黑丝与细高跟 + 无框眼镜工牌细节',
        male: '斯文败类风修身西装马甲配挽袖紧绷衬衫（微解领扣配松垮角色色领带）+ 黑色衬衫臂环/衬衫夹、无框眼镜工牌与修身西裤',
      },
      'theme:nun': {
        group: 'D',
        label: '⛪ 修女/禁欲神父',
        female: '黑白金十字刺绣滚边修女头纱与立领肩披 + 紧身束腰露背及胯超高开叉修女长裙 + 金属十字吊坠与吊带黑丝/白丝腿环',
        male: '禁欲系黑白金十字刺绣立领修身神父长袍（微解领扣或步态侧高开叉下摆）+ 银十字架长链吊坠、角色色圣带与黑色皮手套长靴',
      },
      'theme:agent': {
        group: 'E',
        label: '🕶️ 战术特工',
        female: '哑光贴身光学机能战斗紧身服/局部胶衣拼接 + 大腿战术绑带卡扣枪套 + 角色色半透明短款机能风衣外套与战术耳麦手套',
        male: '哑光紧身战术无袖压缩衣勾勒胸臂肌理 + 外搭半敞角色色短款机能风衣、皮革腋下战术肩带枪套、作战长裤与战术耳麦手套',
      },
      'theme:jk': {
        group: 'E',
        label: '🏫 辣妹JK/学长DK',
        female: '短款收腰露腰线水手服（或微敞宽松针织开衫搭白衬衫）+ 角色色格纹超短百褶裙 + 领结、泡泡袜或大腿过膝袜与乐福鞋',
        male: '日系不良/清爽 DK 学长风：微敞领白衬衫配松垮角色色格纹领带 + 敞怀学院西装外套（或半解扣立领诘襟学兰制服）与制服长裤',
      },
      'theme:cheerleader': {
        group: 'E',
        label: '📣 啦啦队/王牌球衣',
        female: '角色主副拼色露脐短款啦啦队字标背心 + 同色系超短动感百褶裙 + 运动护腕、条纹短袜与啦啦队彩球细节',
        male: '荷尔蒙王牌球员风：角色主副拼色大袖口无袖运动球衣背心（或半敞拼色棒球夹克露腹肌）+ 运动护腕发带与运动短裤球鞋',
      },
      'theme:idol': {
        group: 'E',
        label: '🎤 舞台偶像',
        female: '星光亮片多层荷叶边不对称打歌短裙 + 露肩丝带蝴蝶结、腰间星链挂饰、绝对领域过膝长靴与耳麦舞台细节',
        male: '闪耀男团 C 位打歌服：角色色星光亮片金属链条短款不对称军装风舞台夹克 + 深 V 微敞丝质/网格内搭、单耳耳麦与修身皮裤长靴',
      },
      'theme:succubus': {
        group: 'E',
        label: '😈 魅魔/暗夜梦魔',
        female: '爱心尾尖细尾与腰后小蝙蝠翼装饰 + 角色暗色系哥特交叉绑带紧身胸衣超短裙 + 颈圈与不对称破洞吊带丝袜',
        male: '暗夜梦魔伯爵风：角色暗色系哥特敞怀皮扣束腰马甲长礼服大衣（大敞领露胸腹肌与锁链颈环）+ 小恶魔蝠翼细尾装饰与修身皮靴长裤',
      },
      'theme:christmas': {
        group: 'E',
        label: '🎅 毛绒圣诞',
        female: '角色代表色/绯红拼纯白蓬松绒毛边的抹胸露肩圣诞短礼裙 + 毛绒手袖、铃铛蝴蝶结颈圈与丝带过膝袜',
        male: '角色色/绯红拼纯白绒毛滚边的微敞领修身圣诞礼服短大衣（或驯鹿角发箍配毛绒围巾与半解扣假日针织衫长裤）、金铃胸针与皮靴',
      },
    };

    const BUILTIN_THEME_KEYS = Object.freeze(Object.keys(THEME_RECIPES));
    const STORY_LINKED_HANGERS = new Set(['base', 'lingerie_peek', 'erotic']);

    function sanitizeCustomThemeWord(raw) {
      const word = String(raw || '').replace(/[\r\n|<>{};；`@]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!word) return '';
      return [...word].slice(0, 10).join('');
    }

    function makeCustomThemeKey(raw) {
      const clean = sanitizeCustomThemeWord(raw);
      return [...clean].length >= 2 ? 'theme:custom:' + clean : '';
    }

    function normalizeHangerKey(raw) {
      const s = String(raw || '').trim();
      if (!s) return 'base';
      const low = s.toLowerCase();
      if (low === 'original' || low === 'base') return 'base';
      if (low === 'lingerie_peek') return 'lingerie_peek';
      if (low === 'erotic' || low === 'direct_peek') return 'erotic';
      if (low === 'swimsuit' || low === 'theme:swimsuit') return 'theme:swimsuit';
      if (Object.prototype.hasOwnProperty.call(THEME_RECIPES, low)) return low;
      if (low.startsWith('theme:custom:')) {
        const tail = sanitizeCustomThemeWord(s.slice('theme:custom:'.length));
        return tail ? 'theme:custom:' + tail : '';
      }
      if (low.startsWith('theme:')) {
        const tail = sanitizeCustomThemeWord(s.slice('theme:'.length));
        return tail ? 'theme:' + tail.toLowerCase().replace(/\s+/g, '_') : '';
      }
      return '';
    }

    function isThemeHanger(key) {
      const k = normalizeHangerKey(key);
      return k.startsWith('theme:');
    }

    function isStoryLinkedHanger(key) {
      return STORY_LINKED_HANGERS.has(normalizeHangerKey(key));
    }

    function getHangerLabel(key) {
      const k = normalizeHangerKey(key);
      if (k === 'base') return '👗 正常穿';
      if (k === 'lingerie_peek') return '🎀 内衣走光';
      if (k === 'erotic') return '🔥 真空走光';
      if (Object.prototype.hasOwnProperty.call(THEME_RECIPES, k)) return THEME_RECIPES[k].label;
      if (k.startsWith('theme:custom:')) return '✏️ ' + k.slice('theme:custom:'.length);
      if (k.startsWith('theme:')) return '🎭 ' + k.slice('theme:'.length);
      return k || '👗 正常穿';
    }

    // 按角色性别位精准单选配方：1=女角只发female，2=男角只发male（物理零女裙/丝袜词），0=未知拼合双分支
    function selectThemeRecipeByGender(hangerKey, genderBit = 0) {
      const k = normalizeHangerKey(hangerKey);
      const g = genderBit === 1 ? 1 : (genderBit === 2 ? 2 : 0);
      const suffix = '；继承原衣主副色、面料与衣身标志图案/涂鸦印花/刺绣纹样（用 1.1::... print/motif:: 顺移保留在显眼衣面，禁洗成纯色素布）并100%保留头颈耳腕招牌配饰';
      if (Object.prototype.hasOwnProperty.call(THEME_RECIPES, k)) {
        const rec = THEME_RECIPES[k];
        if (g === 1) return rec.female + suffix;
        if (g === 2) return rec.male + suffix;
        return `女角：${rec.female}；男角：${rec.male}${suffix}`;
      }
      if (k.startsWith('theme:')) {
        const word = k.startsWith('theme:custom:') ? k.slice('theme:custom:'.length) : k.slice('theme:'.length);
        const fText = `「${word}」主题女角专属定制套装（按女角贴身魅力版型写满上半身、下半身与配饰小细节）`;
        const mText = `「${word}」主题男角荷尔蒙修身/敞领版型定制套装（写满上半身、下半身与配饰小细节，严禁套用女裙或丝袜）`;
        if (g === 1) return fText + suffix;
        if (g === 2) return mText + suffix;
        return `女角：${fText}；男角：${mText}${suffix}`;
      }
      return '';
    }

    function buildHangerTodoLine(roleName, hangerKey, genderBit = 0, extraUc = '', v23Opt = null) {
      const k = normalizeHangerKey(hangerKey);
      const ucTail = extraUc ? ` | uc:${extraUc}` : '';
      if (k === 'lingerie_peek') {
        if (genderBit === 2) {
          return `【🎀待定妆内衣走光(男角保留原外衣与配饰，衬衫/外套自然解开上方两颗扣子微敞领口，露内层黑色皮革战术胸背带边缘 subtle leather chest harness strap under open collar 与低腰内裤边，禁套女装)】${roleName} @need_wardrobe_save=lingerie_peek${ucTail}`;
        }
        const v23 = v23Opt || (typeof DirectorDualCore !== 'undefined' && DirectorDualCore.normalizeV23Pref
          ? DirectorDualCore.normalizeV23Pref(typeof cfg !== 'undefined' ? cfg.directorV23 : null)
          : { lingerieFlavor: 'natural50', lingerieCustomText: '' });
        const customNote = v23.lingerieCustomText ? `；玩家指定内衣款式「${v23.lingerieCustomText}」(须穿在外衣里面 worn underneath)` : '';
        const flavorDesc = v23.lingerieFlavor === 'strappy'
          ? '外衣领口与裙叉适度放宽禁内衣外穿，内层穿同色系镂空细带蕾丝与大腿吊带袜环(禁1.1权重，写清 worn underneath outer clothes)'
          : v23.lingerieFlavor === 'cotton'
            ? '外衣仅做70cm→50cm自然微短微松(膝上短裙/松两颗扣，禁内衣外穿)，内层穿干净纯棉小蝴蝶结内衣(禁1.1权重，写清 soft cotton bra and panties worn underneath outer clothes)'
            : '外衣保持原本日常版型不暴改禁内衣外穿，仅做70cm→50cm自然微短微松(膝上短裙 above-knee short skirt / 领口松1~2颗扣)，内层贴身穿角色色精致蕾丝内衣(禁1.1权重，写清 worn underneath outer clothes)';
        return `【🎀待定妆内衣走光(${flavorDesc}${customNote})】${roleName} @need_wardrobe_save=lingerie_peek${ucTail}`;
      }
      if (k === 'erotic') {
        const gHint = genderBit === 2 ? '(男角解扣敞怀露胸腹肌与低腰人鱼线，禁套女装)' : genderBit === 1 ? '(女角全真空零打底+敞领/高叉裸侧胯微凸)' : '(女角全真空；男角敞怀露胸腹肌)';
        return `【🔥待定妆真空走光${gHint}】${roleName} @need_wardrobe_save=erotic${ucTail}`;
      }
      if (k.startsWith('theme:')) {
        const recipeText = selectThemeRecipeByGender(k, genderBit);
        return `【🎭待定妆主题衣架(${k}｜${recipeText})】${roleName} @need_wardrobe_save=${k}${ucTail}`;
      }
      return `【📌待锁首套原装】${roleName} @need_wardrobe_save=base${ucTail}`;
    }

    // 🎲 随机抽皮肤（支持多角色防重样，当 20 款全占满时自动回退去重当前衣架）
    function pickRandomThemeKey({ usedKeys = [], currentKey = '', rng = Math.random } = {}) {
      const used = new Set((Array.isArray(usedKeys) ? usedKeys : [...usedKeys]).map(normalizeHangerKey).filter(Boolean));
      const cur = normalizeHangerKey(currentKey);
      let pool = BUILTIN_THEME_KEYS.filter(k => !used.has(k) && k !== cur);
      if (!pool.length) pool = BUILTIN_THEME_KEYS.filter(k => k !== cur);
      if (!pool.length) pool = BUILTIN_THEME_KEYS.slice();
      const idx = Math.max(0, Math.min(pool.length - 1, Math.floor(rng() * pool.length)));
      return pool[idx];
    }

    function pickRandomThemesForRoles(roleNames = [], existingMap = {}, rng = Math.random) {
      const used = new Set();
      const out = {};
      for (const name of roleNames) {
        const picked = pickRandomThemeKey({ usedKeys: used, currentKey: existingMap?.[name] || '', rng });
        used.add(picked);
        out[name] = picked;
      }
      return out;
    }

    return {
      THEME_GROUPS,
      THEME_RECIPES,
      BUILTIN_THEME_KEYS,
      sanitizeCustomThemeWord,
      makeCustomThemeKey,
      normalizeHangerKey,
      isThemeHanger,
      isStoryLinkedHanger,
      getHangerLabel,
      selectThemeRecipeByGender,
      buildHangerTodoLine,
      pickRandomThemeKey,
      pickRandomThemesForRoles,
    };
  })();
