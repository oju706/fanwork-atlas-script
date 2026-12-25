  // ==================== 20 款二游专属双性别 A/B/C 层次衣架配方、单色词表与防撞色工具 (director/wardrobe-themes.js) ====================
  const WardrobeThemes = (() => {
    const THEME_GROUPS = [
      ['A', 'A 假日私密'],
      ['B', 'B 王牌诱惑'],
      ['C', 'C 东方异域'],
      ['D', 'D 礼服制服'],
      ['E', 'E 舞台奇幻'],
    ];

    // 14 种标准单色直选表：[key, zh, hex, primaryEn, secondaryEn]
    const COLOR_PALETTE = [
      ['white', '白', '#f8fafc', 'pure white', 'clean white trim and accents'],
      ['black', '黑', '#1e293b', 'jet black', 'black contrast trim and straps'],
      ['red', '红', '#dc2626', 'crimson red', 'crimson red ribbon and trim accents'],
      ['blue', '蓝', '#2563eb', 'royal blue / ice blue', 'blue trim and ribbon accents'],
      ['pink', '粉', '#f472b6', 'pastel rose-pink', 'soft pink frills and ribbon accents'],
      ['purple', '紫', '#9333ea', 'violet-purple', 'lavender-purple trim and accents'],
      ['yellow', '黄', '#eab308', 'pastel yellow', 'warm yellow ribbon and trim accents'],
      ['green', '绿', '#16a34a', 'emerald / mint green', 'mint-green trim and accents'],
      ['gold', '金', '#d97706', 'champagne gold', 'metallic gold embroidery and trim'],
      ['silver', '银', '#94a3b8', 'moonlight silver', 'silver trim and metallic accents'],
      ['grey', '灰', '#64748b', 'slate grey', 'smoke-grey contrast trim'],
      ['brown', '棕', '#92400e', 'warm mocha brown', 'dark brown leather/ribbon trim'],
      ['orange', '橙', '#ea580c', 'coral orange', 'warm orange accents'],
      ['cyan', '青', '#06b6d4', 'aqua cyan', 'teal-cyan trim and accents'],
    ];
    const COLOR_MAP = new Map();
    for (const c of COLOR_PALETTE) { COLOR_MAP.set(c[0], c); COLOR_MAP.set(c[1], c); }

    const sanitizeColorVal = (raw) => {
      const s = String(raw || '').replace(/[\r\n|<>{};；`@,+＋/]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!s) return '';
      if (s === 'none' || s === '无') return 'none';
      const hit = COLOR_MAP.get(s.toLowerCase()) || COLOR_MAP.get(s);
      return hit ? hit[0] : [...s].slice(0, 8).join('');
    };

    const findColorSpec = (raw) => {
      const s = String(raw || '').trim();
      return s ? (COLOR_MAP.get(s.toLowerCase()) || COLOR_MAP.get(s) || null) : null;
    };

    const colorZh = (raw) => {
      if (!raw) return '';
      if (raw === 'none') return '纯单色';
      const hit = findColorSpec(raw);
      return hit ? hit[1] : String(raw).trim();
    };

    const normalizeSubType = (raw) => {
      const s = String(raw || '').trim().toUpperCase();
      return s === 'A' || s === 'B' || s === 'C' ? s : '';
    };

    // 男角通用 3 个层次版型模板（物理零女裙/黑丝/丝袜词）
    const makeMaleVariants = (aDesc, bDesc, cDesc) => ({
      A: ['敞怀外搭', aDesc],
      B: ['修身长衫', bDesc],
      C: ['露肌短搭', cDesc],
    });

    // 剧情联动走光档 A/B/C 子版型
    const PEEK_VARIANTS = {
      lingerie_peek: {
        female: {
          A: ['领口微松', '外衣严守平地自然站直平视完全得体零走光(仅70cm→50cm自然微短微松，领口自然松开顶上1~2颗顶扣，禁挖洞高叉禁内衣外穿)，内层贴身穿主副色精致蕾丝内衣(禁1.1强权重，存档写清 worn underneath outer clothes，单图按摄影机物理视线能见才写)'],
          B: ['微宽领休闲', '外衣严守平地自然站直平视完全得体零走光(微宽领休闲衬衫或针织外搭，仅70cm→50cm自然微短微松，禁挖洞高叉禁内衣外穿)，内层贴身穿同色系精致细肩带蕾丝内衣(禁1.1强权重，存档写清 worn underneath outer clothes，单图按摄影机物理视线能见才写)'],
          C: ['50cm百褶裙', '外衣严守平地自然站直平视完全得体零走光(上半身原衣整齐得体，长裙70cm→50cm自然微短至轻盈膝上百褶短裙，禁挖洞高叉禁内衣外穿)，内层贴身穿精致蕾丝内衣(禁1.1强权重，存档写清 worn underneath outer clothes，严禁大腿袜环，单图按摄影机物理视线能见才写)'],
        },
        male: makeMaleVariants(
          '保留原外衣与配饰，衬衫/外套自然解开上方两颗扣子微敞领口，露内层深色战术胸背带边缘 subtle leather chest harness strap under open collar，禁套女装',
          '外衣半敞挽袖露锁骨与前臂肌理，内搭修身低领打底边缘隐约外露与低腰裤边细节，禁套女装',
          '上衣下摆随动作微扬露腰腹人鱼线与低腰内裤边细节，外衣版型保持克制，禁套女装'
        ),
      },
      erotic: {
        female: {
          A: ['薄软贴肤', '贴身薄软原上衣紧贴胸腰勾勒自然轮廓 + 微敞领口零内衣肩带痕迹(no bra, no panties 全真空零打底)'],
          B: ['敞襟露侧', '外衣/衬衫扣子半解微敞，侧身或抬臂时从衣襟侧隙露出侧胸柔美弧线零打底(no bra, no panties 全真空)'],
          C: ['高叉露胯', '裙摆/下装侧边高开叉或动作微掀，露出裸侧胯与腰窝线条、零底裤系带(no bra, no panties 全真空)'],
        },
        male: makeMaleVariants(
          '解扣敞怀露胸腹肌与锁骨，外衣松垮披肩配修身长裤低腰人鱼线，禁套女装',
          '修身微透湿润长袖衬衫大敞前襟，腰带松系露腹肌线条与腕饰细节，禁套女装',
          '无袖高领镂空或短款敞怀马甲大面积露胸肩腹肌与低腰长裤，禁套女装'
        ),
      },
    };

    // 20 款内置双性别 A/B/C 层次子版型字典（全裙型/外搭层次，彻底砍掉干瘪纯比基尼）
    const THEME_RECIPES = {
      'theme:swimsuit': {
        group: 'A', label: '👙 专属泳装',
        femaleVariants: {
          A: ['荷叶泳裙', '荷叶边蓬蓬裙型泳衣：挂脖蝴蝶结露腰泳装上衣 + 双层荷叶边A字小泳裙(frilled swim skirt，主色衣身+副色荷叶滚边，禁光板比基尼)'],
          B: ['连体纱裙', '修身连体+斜系雪纺纱裙：露背或侧镂空修身连体泳衣 + 腰侧斜系飘逸半透明长纱裙腰帕(one-piece swimsuit, sheer sarong wrap skirt)'],
          C: ['防晒百褶', '半透防晒短衫+百褶泳裙：微敞半透明轻纱连帽/立领防晒短外套 + 修身短泳衣与微百褶低腰泳裙(sheer cover-up jacket, pleated swim miniskirt)'],
        },
        maleVariants: makeMaleVariants(
          '敞怀印花度假沙滩短衫露胸腹肌线条 + 抽绳冲浪短裤 + 太阳镜挂颈与防水腕带',
          '半透轻薄防晒连帽短衫微敞 + 撞色修身冲浪短裤 + 贝壳项链与运动腕表',
          '拼色无袖露肩沙滩坎肩 + 低腰竞技泳裤与防晒披巾腰系细节'
        ),
      },
      'theme:pajamas': {
        group: 'A', label: '💤 私密睡衣',
        femaleVariants: {
          A: ['吊带晨袍', '吊带短睡裙+薄纱晨袍：真丝蕾丝细吊带露背短睡裙 + 外披半透明薄纱长袖晨袍与床袜'],
          B: ['男友衬衫裙', '微敞领宽大男友风衬衫裙：松垮微解扣长款丝棉衬衫裙(下摆刚过臀露腿根) + 副色滚边领口'],
          C: ['荷叶分体', '法式荷叶露腰分体睡衣：荷叶边蝴蝶结短款软缎睡衣上装 + 双层荷叶裙摆式短睡裤'],
        },
        maleVariants: makeMaleVariants(
          '真丝滚边微敞怀长浴袍(腰带松系露锁骨胸腹肌) + 同色系宽松丝质睡裤',
          '微解两颗顶扣的柔光丝棉宽松睡衣衬衫 + 撞色滚边居家宽松长裤',
          '轻薄居家短袖开衫微敞 + 抽绳条纹宽松居家短裤与腕饰'
        ),
      },
      'theme:bunny': {
        group: 'B', label: '🐰 兔女郎/兔侍应',
        femaleVariants: {
          A: ['燕尾纱裙', '燕尾纱裙礼服兔女郎：丝绒抹胸束腰马甲 + 撞色燕尾后摆与半透多层轻纱蓬蓬短裙 + 兔耳领结吊带袜'],
          B: ['挂脖百褶', '高领镂空挂脖+百褶裙兔女郎：丝缎立领胸口水滴镂空挂脖上装 + 高腰微百褶兔尾小短裙与袖口腕花'],
          C: ['机能短夹克', '机能短夹克+高叉裙摆兔女郎：敞怀亮面超短小夹克外搭 + 修身连体拼接侧开叉荷叶裙边与腿环'],
        },
        maleVariants: makeMaleVariants(
          '绅士兔耳发箍 + 露背丝绒马甲叠穿半解扣大敞领衬衫露胸膛锁骨 + 领结袖箍与修身西裤',
          '亮面翻领燕尾侍应短外套 + 丝缎微敞礼服衬衫与修身长裤皮鞋',
          '禁欲系修身无袖立领马甲 + 挽袖领结腕带与高腰西裤金属链'
        ),
      },
      'theme:race_queen': {
        group: 'B', label: '🏁 赛车女郎/车手',
        femaleVariants: {
          A: ['皮夹克百褶', '露腰短皮夹克+百褶赛车裙：亮面双拼色超短赛车夹克 + 低腰撞色微百褶短裙与长筒赛车靴'],
          B: ['连体防风裙', '斜肩镂空连体+半透防风腰裙：单肩修身赛车连体衣 + 腰侧搭扣斜系半透明拼色防风下摆'],
          C: ['背心开叉裙', '立领半敞拉链背心+开叉包臀裙：拉链微敞露脐紧身赛车背心 + 搭扣高开叉包臀短裙与腿环长袜'],
        },
        maleVariants: makeMaleVariants(
          '双拼色亮面拉链半敞重机赛车皮夹克(内层紧身低领露胸腹肌) + 战术半指手套与机车长裤长靴',
          '高领拉链半敞修身车手连体工装(袖口上挽配护腕) + 拼色赛道徽章腰带与赛靴',
          '拼色露臂机车马甲背心 + 绑带修身机车裤与护肘战术手套'
        ),
      },
      'theme:maid': {
        group: 'B', label: '🧹 女仆/执事',
        femaleVariants: {
          A: ['古典长裙', '古典维多利亚长裙女仆：过膝深褶长裙长袖女仆装 + 双层副色蕾丝荷叶大围裙与优雅头饰'],
          B: ['露肩蓬蓬', '露肩蓬蓬短裙轻女仆：露肩泡泡袖蕾丝蓬蓬超短裙 + 心形镂空小围裙、蝴蝶结颈圈与吊带丝袜'],
          C: ['马甲燕尾', '高领露背马甲燕尾女仆：禁欲系立领露背修身马甲背心 + 前短后长百褶燕尾女仆裙与怀表链'],
        },
        maleVariants: makeMaleVariants(
          '禁欲系暗色修身三件套执事燕尾服 + 银质怀表链、领巾胸针与白手套西裤',
          '挽袖修身执事马甲叠穿微敞领白衬衫 + 领结怀表链与西装长裤',
          '双排扣立领短款执事礼服外套 + 丝质领巾胸针与修身长裤皮靴'
        ),
      },
      'theme:nurse': {
        group: 'B', label: '🩺 甜心护士/医生',
        femaleVariants: {
          A: ['百褶连衣', '收腰排扣百褶护士连衣短裙：微敞翻领修身A字百褶护士短裙 + 角色色十字发卡与听诊器'],
          B: ['披肩铅笔裙', '护士小披肩+束腰高叉铅笔裙：短款圆领护士肩披外搭 + 贴身立领束腰上装与侧开叉包臀裙'],
          C: ['露肩荷叶', '露肩泡泡袖丝缎荷叶护士裙：露肩荷叶领泡泡袖短礼裙 + 副色蝴蝶结腰封围裙与蕾丝长筒袜'],
        },
        maleVariants: makeMaleVariants(
          '修身敞怀白大褂 + 内搭半解扣深色修身衬衫与松垮领带 + 听诊器挂颈与金属胸牌',
          '修身立领短款医师夹克 + 挽袖白衬衫与黑手套西裤',
          '微敞领修身医用刷手服短衫 + 听诊器挂颈、工作牌与修身长裤'
        ),
      },
      'theme:qipao': {
        group: 'C', label: '🏮 旗袍/新中式',
        femaleVariants: {
          A: ['古典高叉长', '古典立领高双开叉长旗袍：暗纹织锦立领盘扣水滴镂空及胯高双开叉长旗袍 + 玉佩流苏'],
          B: ['云肩蓬蓬短', '云肩薄纱改良蓬蓬短旗袍：半透刺绣云肩披纱 + 露肩改良盘扣收腰蓬蓬纱摆短旗袍裙'],
          C: ['分体露背纱', '挂脖大露背分体新中式：斜襟盘扣抹胸露腰短上装 + 高腰飘逸开叉丝绸长纱裙与发簪'],
        },
        maleVariants: makeMaleVariants(
          '暗纹丝绸立领盘扣新中式长衫外披半敞绣纹大袖外袍 + 玉佩流苏腰带与深色长裤',
          '改良立领斜襟盘扣修身唐装衬衫(半解上三颗盘扣露锁骨) + 修身长裤与折扇配饰',
          '新中式刺绣无袖盘扣马甲叠穿轻纱内搭 + 宽腰封玉佩与束脚长裤'
        ),
      },
      'theme:kimono': {
        group: 'C', label: '👘 和服浴衣',
        femaleVariants: {
          A: ['滑肩振袖', '微滑肩华丽振袖长和服：印花振袖长和服单侧微滑露锁骨 + 副色织锦大腰封带结与流苏'],
          B: ['大正袴裙', '大正浪漫振袖百褶袴裙：华丽印花短振袖上衣 + 高腰撞色百褶行灯袴裙与系带短靴'],
          C: ['浴衣羽织', '夏日印花浴衣+半透羽织纱衣：微敞领清凉浴衣外披半透明渐变薄纱羽织 + 蝴蝶结兵儿带'],
        },
        maleVariants: makeMaleVariants(
          '暗纹敞领男士和服外披刺绣长羽织(衣襟微敞露胸膛锁骨) + 织锦角带腰封与木屐',
          '大正风修身短振袖和服配高腰百褶男款行灯袴长裤 + 羽织绳结与短靴',
          '清凉印花夏日男士浴衣单衣半褪肩 + 折扇绳结腰饰与木屐'
        ),
      },
      'theme:miko': {
        group: 'C', label: '⛩️ 巫女/神官服',
        femaleVariants: {
          A: ['露腋长袴', '露腋系带小袖+高开叉长袴：传统露腋侧镂空系带小袖上衣 + 副色高腰开叉百褶长袴裙'],
          B: ['羽织短裙', '宽袖薄纱羽织+短款蓬蓬巫女裙：半透金纹宽袖羽织外搭 + 交领束腰短款巫女百褶蓬蓬裙与金铃'],
          C: ['挂脖层叠袴', '露肩挂脖交领+前短后长层叠袴：改良露肩交领巫女短上装 + 前短后长不对称层叠袴裙与绳结'],
        },
        maleVariants: makeMaleVariants(
          '冷冽日式神官微敞领狩衣单衣 + 织纹高腰指贯袴长裤 + 金铃纸垂护符绳结与木屐',
          '交领宽袖金纹神官外袍半敞 + 束腰绳带与高腰长袴长靴',
          '改良修身无袖神官短袍 + 护臂绑带、金铃绳结与束脚袴裤'
        ),
      },
      'theme:dancer': {
        group: 'C', label: '🕌 舞娘/沙漠王子',
        femaleVariants: {
          A: ['面纱长纱裙', '雪纺飞袖面纱+高开叉长纱裙：半透明面纱与露肩飞袖 + 缀宝石细链抹胸与双开叉飘逸长纱裙'],
          B: ['坎肩灯笼裙', '鎏金敞怀短坎肩+薄纱灯笼裤裙：金边短坎肩外搭 + 挂脖露腰上装与层叠半透灯笼纱裤裙'],
          C: ['斜披荷叶裙', '单肩斜披轻纱+不对称荷叶舞裙：单肩斜披渐变长纱 + 交叉系带束胸与前短后长荷叶雪纺裙'],
        },
        maleVariants: makeMaleVariants(
          '半透明金边敞怀短坎肩(展露胸腹肌与人鱼线) + 丝绸宽松灯笼长裤与宝石金属臂环',
          '大敞领垂坠真丝长袖异域长衫 + 宽织锦宝石腰封与宽松长裤长靴',
          '单肩斜披金丝轻纱与宝石胸链 + 低腰宽松异域长裤与金属腕环'
        ),
      },
      'theme:wedding': {
        group: 'D', label: '👰 婚纱/新郎礼服',
        femaleVariants: {
          A: ['鱼尾拖尾', '蕾丝长头纱+抹胸鱼尾拖尾婚纱：半透刺绣头纱 + 抹胸镂空贴身鱼尾长裙与肘上丝缎长手套'],
          B: ['蓬蓬短花嫁', '前短后长蓬蓬纱短款花嫁裙：露肩薄纱泡泡袖 + 层叠蓬蓬短婚纱裙配拖尾后纱与腿环丝袜'],
          C: ['挂脖披肩', '挂脖大露背高开叉丝缎婚纱：极简垂坠丝缎挂脖高开叉长婚纱 + 半透明轻纱披肩斗篷'],
        },
        maleVariants: makeMaleVariants(
          '高定修身新郎燕尾礼服西装 + 丝缎马甲领结、矜贵胸花与金属肩链白手套',
          '双排扣丝绒青果领礼服西装 + 微敞丝质领巾衬衫与修身礼服长裤',
          '立领金线刺绣王子风长款礼服外套 + 丝缎腰封肩章与修身长裤皮靴'
        ),
      },
      'theme:evening_gown': {
        group: 'D', label: '🥂 红毯晚礼服',
        femaleVariants: {
          A: ['挂脖鱼尾', '挂脖深V大露背高开叉鱼尾长裙：垂坠丝缎挂脖深V贴身鱼尾高开叉长礼裙 + 丝缎长手套'],
          B: ['单肩星光纱', '单肩不对称层叠星光轻纱礼裙：斜裁单肩束腰 + 渐变多层轻纱高腰开叉百褶晚礼裙'],
          C: ['露肩丝绒摆', '一字露肩丝绒束腰大摆礼裙：一字领露锁骨丝绒紧身胸衣 + 撞色丝缎高开叉大摆长裙与披帛'],
        },
        maleVariants: makeMaleVariants(
          '丝绒青果领修身晚礼服西装 + 微解两颗顶扣丝质衬衫露锁骨与宝石胸针',
          '敞怀长款暗纹提花礼服大衣 + 丝质高领垂坠衬衫与修身礼服长裤',
          '无领深V修身丝缎马甲配礼服长裤 + 宝石颈链与金属袖扣'
        ),
      },
      'theme:ol': {
        group: 'D', label: '👠 秘书OL/西装杀',
        femaleVariants: {
          A: ['衬衫铅笔裙', '微解扣修身衬衫+高开叉铅笔裙：微透紧绷修身衬衫松两颗顶扣 + 高腰包臀高开叉一步裙与黑丝'],
          B: ['西装百褶裙', '短款收腰小西装+低领吊带百褶裙：敞怀修身短西装外套 + 丝质低领内搭与高腰西装百褶短裙'],
          C: ['马甲窄身裙', '挂脖露臂西装马甲+开叉窄身裙：修身排扣挂脖西装马甲背心 + 高腰侧开叉过膝西装裙与工牌眼镜'],
        },
        maleVariants: makeMaleVariants(
          '修身西装马甲配挽袖紧绷衬衫(微解领扣配松垮领带) + 衬衫臂环、无框眼镜工牌与西裤',
          '敞怀修身双排扣西装外套 + 丝质低领衬衫与领带夹西裤皮鞋',
          '挽袖修身深色衬衫配皮革背带夹 + 工牌无框眼镜与高腰西装裤'
        ),
      },
      'theme:nun': {
        group: 'D', label: '⛪ 修女/禁欲神父',
        femaleVariants: {
          A: ['头纱高叉长', '修女头纱肩披+高双开叉长裙：十字刺绣头纱与立领肩披 + 紧身束腰及胯超高双开叉修女长裙'],
          B: ['哥特短百褶', '哥特露肩短款百褶修女裙：露肩挂脖十字束腰上装 + 多层百褶短裙配半透燕尾后纱摆'],
          C: ['排扣风衣裙', '排扣束腰大露背修女风衣裙：立领排扣修身长下摆外衣(前摆半敞露内层蕾丝短裙与吊带袜)'],
        },
        maleVariants: makeMaleVariants(
          '禁欲系十字刺绣立领修身神父长袍(微解领扣侧开叉下摆) + 银十字长链圣带与黑皮手套',
          '短款刺绣肩披叠穿高领排扣修身礼服长衣 + 金属十字挂饰与修身长裤长靴',
          '立领半敞修身哥特排扣马甲长袍 + 银链圣带与皮革护腕长裤'
        ),
      },
      'theme:agent': {
        group: 'E', label: '🕶️ 战术特工',
        femaleVariants: {
          A: ['风衣机能裙', '半透短款机能风衣+开叉战术短裙：半透明短风衣 + 哑光拉链露腰背心、开叉机能短裙与腿环枪套'],
          B: ['连体腰半裙', '高领露背战术连体+不对称腰封半裙：光学修身连体衣外搭单侧战术卡扣半裙下摆与战术手套'],
          C: ['夹克工装裙', '单肩战术短夹克+交叉绑带工装百褶裙：单肩披挂机能短夹克 + 束胸战术上装与低腰搭扣百褶短裙'],
        },
        maleVariants: makeMaleVariants(
          '哑光紧身无袖压缩衣勾勒肌理 + 外搭半敞短款机能风衣、腋下皮革枪套与战术耳麦长裤',
          '高领拉链修身战术夹克(挽袖配战术手表) + 多袋卡扣作战长裤与军靴',
          '战术肩带背心叠穿紧身黑短袖 + 半指手套、腿挂枪套与束脚作战裤'
        ),
      },
      'theme:jk': {
        group: 'E', label: '🏫 辣妹JK/学长DK',
        femaleVariants: {
          A: ['短水手百褶', '露腰短款水手服+格纹超短百褶裙：收腰短款水手领上衣 + 主副色格纹超短百褶裙、领结与泡泡袜'],
          B: ['开衫格纹裙', '宽松微敞针织开衫+衬衫格纹裙：慵懒微敞针织开衫 + 微解扣衬衫、松垮格纹领带与高腰短裙'],
          C: ['西装褶边裙', '修身双排扣学院小西装+褶边短裙：合身学院西装外套徽章 + 蝴蝶结立领衬衫与撞色格纹百褶裙'],
        },
        maleVariants: makeMaleVariants(
          '敞怀学院西装外套 + 微敞领白衬衫配松垮格纹领带与制服长裤乐福鞋',
          '慵懒微敞针织开衫叠穿挽袖白衬衫 + 耳机挂颈与修身制服长裤',
          '半解扣立领诘襟学兰制服外套(内搭简约T恤) + 银色校徽与修身长裤'
        ),
      },
      'theme:cheerleader': {
        group: 'E', label: '📣 啦啦队/王牌球衣',
        femaleVariants: {
          A: ['字标双百褶', '露脐无袖V领字标背心+双层百褶裙：主副拼色无袖露腰啦啦队短背心 + 双层撞色动感百褶短裙与彩球'],
          B: ['棒球衫百褶', '敞怀拼色短棒球衫+运动抹胸百褶裙：半敞短款棒球夹克 + 修身运动短上装与侧开叉百褶短裙'],
          C: ['露肩条纹裙', '露肩长袖超短上衣+高腰荷叶条纹短裙：露肩贴身长袖露脐上衣 + 高腰条纹荷叶边运动短裙与过膝袜'],
        },
        maleVariants: makeMaleVariants(
          '半敞拼色学院棒球夹克(内搭修身露腹运动背心) + 运动护腕与运动短裤球鞋',
          '大袖口主副拼色无袖王牌球衣背心 + 发带护腕、运动长袜与球鞋',
          '拉链半敞撞色复古运动短外套 + 束脚运动裤与哨子挂饰'
        ),
      },
      'theme:idol': {
        group: 'E', label: '🎤 舞台偶像',
        femaleVariants: {
          A: ['荷叶打歌裙', '露肩蝴蝶结+多层荷叶不对称打歌裙：亮片露肩丝带紧身上装 + 多层荷叶边不对称蓬蓬打歌短裙与星链'],
          B: ['军装燕尾纱', '军装肩章短夹克+抹胸百褶燕尾纱裙：帅气短款亮片肩章舞台小夹克 + 露腰抹胸与前短后长百褶纱裙'],
          C: ['挂脖星光纱', '挂脖大蝴蝶结丝缎上装+渐变层叠纱裙：挂脖露背亮缎打歌服 + 层叠半透星光薄纱蓬蓬裙与过膝靴'],
        },
        maleVariants: makeMaleVariants(
          '星光亮片金属链条短款不对称军装风舞台夹克 + 深V微敞丝质内搭、单耳耳麦与皮裤长靴',
          '闪耀刺绣长款燕尾打歌风衣 + 露锁骨丝缎领巾衬衫与修身舞台长裤',
          '亮片肩章无袖修身舞台马甲 + 金属臂链、耳麦与高腰紧身舞台裤'
        ),
      },
      'theme:succubus': {
        group: 'E', label: '😈 魅魔/暗夜梦魔',
        femaleVariants: {
          A: ['束腰蕾丝蓬', '交叉绑带束腰胸衣+多层蕾丝蓬蓬裙：哥特交叉系带紧身胸衣 + 不对称暗纹蕾丝荷叶蓬蓬短裙与蝠翼细尾'],
          B: ['斗篷丝绒长', '高领镂空小斗篷+高开叉丝绒长礼裙：半透黑纱小披肩斗篷 + 挂脖镂空及胯高开叉丝绒贴身长裙'],
          C: ['泡泡纱燕尾', '露肩泡泡纱袖皮扣短上装+半透燕尾裙：半透泡泡袖皮扣露腰上装 + 前短后长暗纹黑纱燕尾短裙与破洞丝袜'],
        },
        maleVariants: makeMaleVariants(
          '暗夜哥特敞怀皮扣束腰马甲长礼服大衣(大敞领露胸腹肌与锁链颈环) + 蝠翼细尾与皮靴长裤',
          '半透暗纹哥特宽袖长衫 + 交叉皮质束腰胸带、银链与修身皮裤',
          '哥特立领短款暗夜披肩斗篷 + 镂空绑带马甲与高腰金属扣长裤'
        ),
      },
      'theme:christmas': {
        group: 'E', label: '🎅 毛绒圣诞',
        femaleVariants: {
          A: ['绒边抹胸蓬', '白绒滚边抹胸露肩圣诞蓬蓬短礼裙：蓬松白绒毛边抹胸收腰蓬蓬短裙 + 毛绒手袖与金铃蝴蝶结颈圈'],
          B: ['毛绒连帽裙', '连帽毛绒圣诞小斗篷+挂脖百褶短裙：毛绒滚边连帽短披肩斗篷 + 丝绒挂脖短上装与百褶圣诞短裙'],
          C: ['双排扣大衣', '修身双排扣毛绒滚边圣诞礼服大衣裙：微敞领收腰双排扣毛绒边短大衣式礼裙 + 蝴蝶结腰封与过膝袜'],
        },
        maleVariants: makeMaleVariants(
          '白绒毛滚边微敞领修身圣诞礼服短大衣 + 金铃胸针、皮质腰带与长裤皮靴',
          '驯鹿角发箍配毛绒长围巾 + 半解扣假日厚针织开衫与修身长裤短靴',
          '丝绒毛绒滚边立领圣诞披肩短斗篷 + 衬衫马甲、金铃扣与修身长裤'
        ),
      },
    };

    // 向下兼容旧测试直接读取 THEME_RECIPES[k].female / .male
    for (const rec of Object.values(THEME_RECIPES)) {
      rec.female = rec.femaleVariants.A[1];
      rec.male = rec.maleVariants.A[1];
    }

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
      const s = String(raw || '').trim().replace(/#[ABCabc]$/, '');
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
      return normalizeHangerKey(key).startsWith('theme:');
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

    function getVariantDict(hangerKey, genderBit = 0) {
      const k = normalizeHangerKey(hangerKey);
      const isMale = genderBit === 2;
      if (Object.prototype.hasOwnProperty.call(PEEK_VARIANTS, k)) return isMale ? PEEK_VARIANTS[k].male : PEEK_VARIANTS[k].female;
      if (Object.prototype.hasOwnProperty.call(THEME_RECIPES, k)) return isMale ? THEME_RECIPES[k].maleVariants : THEME_RECIPES[k].femaleVariants;
      if (k.startsWith('theme:')) {
        const w = k.startsWith('theme:custom:') ? k.slice('theme:custom:'.length) : k.slice('theme:'.length);
        return isMale
          ? makeMaleVariants(`「${w}」男角敞怀外搭款（露锁骨与层次外搭，禁套女裙丝袜）`, `「${w}」男角修身长衫/正装款（层次剪裁，禁套女裙丝袜）`, `「${w}」男角利落短搭/背心款（展露肩臂与腰带细节，禁套女裙丝袜）`)
          : {
            A: ['飘逸长裙', `「${w}」女角飘逸长裙/高叉层次款（主副色层次分明，写满上装下装细节）`],
            B: ['蓬蓬短裙', `「${w}」女角蓬蓬短裙/荷叶边甜美款（主副色层次分明，写满上装下装细节）`],
            C: ['短外搭裙', `「${w}」女角短外套/披肩配百褶裙款（外搭+内搭层次分明，写满上装下装细节）`],
          };
      }
      return null;
    }

    function getSubTypeOptions(hangerKey, genderBit = 0) {
      const d = getVariantDict(hangerKey, genderBit);
      return d ? ['A', 'B', 'C'].map(code => ({ code, short: d[code][0], desc: d[code][1] })) : [];
    }

    function getSubTypeLabel(hangerKey, subType, genderBit = 0) {
      const c = normalizeSubType(subType);
      if (!c) return '';
      const d = getVariantDict(hangerKey, genderBit);
      return d?.[c] ? `${c} ${d[c][0]}` : c;
    }

    function pickBalancedSubType(roleName, used = null) {
      let h = 2166136261;
      const s = String(roleName || '');
      for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
      const start = (h >>> 0) % 3;
      const codes = ['A', 'B', 'C'];
      const countOf = c => {
        if (!used) return 0;
        if (typeof used.get === 'function') return Number(used.get(c)) || 0;
        if (typeof used.has === 'function') return used.has(c) ? 1 : 0;
        return Number(used[c]) || 0;
      };
      let best = codes[start], bestCount = countOf(best);
      for (let step = 1; step < 3; step++) {
        const c = codes[(start + step) % 3];
        const cnt = countOf(c);
        if (cnt < bestCount) { best = c; bestCount = cnt; }
      }
      return { subType: best, dupCount: bestCount };
    }

    function pickDeterministicSubType(roleName, used = null) {
      return pickBalancedSubType(roleName, used).subType;
    }

    function isSaveTagSegment(raw) {
      const s = String(raw || '').trim();
      if (!s || s.length > 24 || /[;；]/.test(s)) return false;
      if (/^(?:[ABC]|base)$/i.test(s)) return true;
      if (/^(?:[ABC]|base)\s*[,，/·]\s*[^\s|]{1,16}$/i.test(s)) return true;
      if (/^[^\s|+＋]{1,8}\s*[+＋]\s*[^\s|+＋]{1,8}$/.test(s)) return true;
      return Boolean(findColorSpec(s));
    }

    function parseSaveTagSegment(raw) {
      const s = String(raw || '').trim();
      if (!s) return { subType: '', primaryColor: '', secondaryColor: '' };
      const m = s.match(/^(?:([ABC]|base)\s*[,，/·]\s*)?([^+＋,，/|\s]{1,8})(?:\s*[+＋/与配]\s*([^,，/|\s]{1,8}))?$/i);
      if (!m) {
        const onlySub = normalizeSubType(s);
        return { subType: onlySub, primaryColor: '', secondaryColor: '' };
      }
      const rawSub = String(m[1] || '').trim();
      const subType = /^base$/i.test(rawSub) ? '' : normalizeSubType(rawSub);
      const pRaw = String(m[2] || '').trim();
      const sRaw = String(m[3] || '').trim();
      const cleanC = v => (!v || /^(?:无|none|auto|自动|base)$/i.test(v)) ? '' : [...v].slice(0, 6).join('');
      if (!rawSub && normalizeSubType(pRaw) && !sRaw) return { subType: normalizeSubType(pRaw), primaryColor: '', secondaryColor: '' };
      return { subType, primaryColor: cleanC(pRaw), secondaryColor: cleanC(sRaw) };
    }

    function buildColorDirective({ primary = '', secondary = '', refNote = '', avoidColors = [], prevColorLabel = '', dupSubType = false, isPeek = false } = {}) {
      const p = sanitizeColorVal(primary);
      const s = sanitizeColorVal(secondary);
      const pSpec = findColorSpec(p), sSpec = findColorSpec(s);
      const parts = [];
      if (prevColorLabel) {
        parts.push(`【🔄配色/版型已变更·强制重做：废弃旧版(${prevColorLabel})，改按新要求重新设计并必须回传新 @save 覆盖】`);
      }
      if (p || s) {
        const pTxt = p ? (pSpec ? `${pSpec[1]}(${pSpec[3]})` : p) : '由AI按角色原型自主定主色';
        const sTxt = s === 'none' ? '纯单色同色系深浅层次(无撞色副色)' : (s ? (sSpec ? `${sSpec[1]}(${sSpec[4]})` : s) : '由AI按和谐层次自主配副色');
        parts.push(`【🎨玩家指定配色：主色 ${pTxt} + 副色 ${sTxt}】`);
      } else if (refNote) {
        parts.push(refNote);
      }
      if (Array.isArray(avoidColors) && avoidColors.length && !p) {
        parts.push(`（⚠️同框防撞色：场上其他角色已占用主色[${avoidColors.join('、')}]，请优先从本角色原型衣服与发瞳中提炼不同主色或明显拉开深浅明度，避免同色调审美疲劳）`);
      }
      if (dupSubType) {
        parts.push(`（⚠️同款多人细分差异：本版型已有同框角色穿着，请刻意错开领口/袖型/材质纹理或边饰细节${isPeek ? '（如蕾丝花纹与露边层次）' : ''}并错开主色，确保各自辨识度）`);
      }
      return parts.join(' ');
    }

    // 按角色性别位精准单选配方：1=女角只发female，2=男角只发male（物理零女裙/丝袜词），0=未知拼合双分支
    function selectThemeRecipeByGender(hangerKey, genderBit = 0, subType = '') {
      const k = normalizeHangerKey(hangerKey);
      const g = genderBit === 1 ? 1 : (genderBit === 2 ? 2 : 0);
      const st = normalizeSubType(subType);
      const suffix = '；继承原衣面料与衣身标志图案/涂鸦印花/刺绣纹样（用 1.1::... print/motif:: 顺移保留在显眼衣面，禁洗成纯色素布）并100%保留头颈耳腕招牌配饰';
      if (Object.prototype.hasOwnProperty.call(THEME_RECIPES, k)) {
        const rec = THEME_RECIPES[k];
        const fPick = st ? `[${st}款·${rec.femaleVariants[st][0]}] ${rec.femaleVariants[st][1]}` : rec.femaleVariants.A[1];
        const mPick = st ? `[${st}款·${rec.maleVariants[st][0]}] ${rec.maleVariants[st][1]}` : rec.maleVariants.A[1];
        if (g === 1) return fPick + suffix;
        if (g === 2) return mPick + suffix;
        return `女角：${fPick}；男角：${mPick}${suffix}`;
      }
      if (k.startsWith('theme:')) {
        const fDict = getVariantDict(k, 1), mDict = getVariantDict(k, 2);
        const fText = st && fDict?.[st] ? `[${st}款·${fDict[st][0]}] ${fDict[st][1]}` : fDict.A[1];
        const mText = st && mDict?.[st] ? `[${st}款·${mDict[st][0]}] ${mDict[st][1]}` : mDict.A[1];
        if (g === 1) return fText + suffix;
        if (g === 2) return mText + suffix;
        return `女角：${fText}；男角：${mText}${suffix}`;
      }
      return '';
    }

    function buildHangerTodoLine(roleName, hangerKey, genderBit = 0, extraUc = '', opts = null) {
      const k = normalizeHangerKey(hangerKey);
      const ucTail = extraUc ? ` | uc:${extraUc}` : '';
      const st = normalizeSubType(opts?.subType || '');
      const colorNote = opts?.colorDirective ? ` ${opts.colorDirective}` : '';
      const saveFmt = k === 'base'
        ? `（回传：@save|${roleName}|base|上装; 下装; 细节|base,主色+副色）`
        : `（回传：@save|${roleName}|${k}|上装; 下装; 细节|${st || 'A/B/C'},主色+副色）`;
      if (k === 'lingerie_peek') {
        const pd = getVariantDict('lingerie_peek', genderBit);
        const subHint = st && pd?.[st] ? `[${st}款·${pd[st][0]}] ${pd[st][1]}` : '';
        if (genderBit === 2) {
          return `【🎀待定妆内衣走光(${subHint || pd.A[1]})】${roleName} @need_wardrobe_save=lingerie_peek${colorNote}${ucTail}${saveFmt}`;
        }
        const v23 = (opts && ('lingerieFlavor' in opts || 'lingerieCustomText' in opts)) ? opts
          : (typeof DirectorDualCore !== 'undefined' && DirectorDualCore.normalizeV23Pref
            ? DirectorDualCore.normalizeV23Pref(typeof cfg !== 'undefined' ? cfg.directorV23 : null)
            : { lingerieFlavor: 'natural50', lingerieCustomText: '' });
        const customNote = v23.lingerieCustomText ? `；玩家指定内衣款式「${v23.lingerieCustomText}」(须穿在外衣里面 worn underneath)` : '';
        const flavorTag = subHint && v23.lingerieFlavor === 'strappy'
          ? '；内搭风味：同色系精致细肩带蕾丝内衣'
          : (subHint && v23.lingerieFlavor === 'cotton' ? '；内搭风味：干净纯棉小蝴蝶结日常内衣' : '');
        const flavorDesc = subHint ? (subHint + flavorTag) : (v23.lingerieFlavor === 'strappy'
          ? '外衣保持平地站直平视完全得体零走光(仅70cm→50cm自然微短微松禁挖洞高叉禁内衣外穿)，内层贴身穿同色系精致细肩带蕾丝内衣(禁1.1权重，存档写清 worn underneath outer clothes)'
          : v23.lingerieFlavor === 'cotton'
            ? '外衣保持平地站直平视完全得体零走光(仅70cm→50cm自然微短微松，膝上短裙/松两颗扣禁内衣外穿)，内层贴身穿干净纯棉小蝴蝶结内衣(禁1.1权重，存档写清 soft cotton bra and panties worn underneath outer clothes)'
            : pd.A[1]);
        return `【🎀待定妆内衣走光(${flavorDesc}${customNote})】${roleName} @need_wardrobe_save=lingerie_peek${colorNote}${ucTail}${saveFmt}`;
      }
      if (k === 'erotic') {
        const pd = getVariantDict('erotic', genderBit);
        const gHint = st && pd?.[st]
          ? `([${st}款·${pd[st][0]}] ${pd[st][1]})`
          : (genderBit === 2 ? `(${pd.A[1]})` : genderBit === 1 ? `(${pd.A[1]})` : '(女角全真空；男角敞怀露胸腹肌)');
        return `【🔥待定妆真空走光${gHint}】${roleName} @need_wardrobe_save=erotic${colorNote}${ucTail}${saveFmt}`;
      }
      if (k.startsWith('theme:')) {
        const recipeText = selectThemeRecipeByGender(k, genderBit, st);
        return `【🎭待定妆主题衣架(${k}｜${recipeText})】${roleName} @need_wardrobe_save=${k}${colorNote}${ucTail}${saveFmt}`;
      }
      return `【📌待锁首套原装】${roleName} @need_wardrobe_save=base${ucTail}${saveFmt}`;
    }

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
      COLOR_PALETTE,
      sanitizeColorVal,
      findColorSpec,
      colorZh,
      normalizeSubType,
      getSubTypeOptions,
      getSubTypeLabel,
      pickBalancedSubType,
      pickDeterministicSubType,
      isSaveTagSegment,
      parseSaveTagSegment,
      buildColorDirective,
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
