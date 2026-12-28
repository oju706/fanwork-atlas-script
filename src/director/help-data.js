  const DirectorHelp = (() => {
    const F = DirectorFeatures;
    const row = (key,short,effect,mech,tip,cat='设置与联动',icon='') =>
      ({key,short,title:short,effect,mech:[mech],tip,cat,icon});
    const HELP_CATALOG = [
      row('overview','预设和我的方案','在当前正文生图预设内选择 '+F.modeCount+' 种画面，第三方预设按实际控件显示。',
        '共用当前预设的聊天都会受到影响。可单独勾选本机偏好，分享码不带这些偏好，也不带人物和衣柜。',
        '浏览和刷新只读。选定设置后可在摘要下撤销，外部修改后先重新检查。'),
      row('dock_tab','状态页快捷卡','直接调数量、文字、彩蛋或换方案。','展开全部画面，点设为常用，再选第一个或第二个位置。',
        '点收起仍能看到下次生图摘要和完整设置。'),
    ];
    for (const engine of ['单格','多格']) {
      const modes = F.modes(engine), single = engine === '单格';
      const name = engine+'（'+modes.length+' 种）';
      const effect = single ? '每张独立成画，适合单幅插图、照片或游戏对话。':'一页可以有多个画面，适合连续对白和动作分镜。';
      HELP_CATALOG.push(row(single?'engine_single':'engine_manga',name,effect,modes.map(m => m.label).join('、'),
        '点任一画面就会切换到相应引擎。',name));
      for (const m of modes) {
        const tip = m.key.endsWith('_轮换') ? '在轮换种类与比例里预览张数，两组选择分别保存。' :
          /手札|推文/.test(m.key) ? '开启画面文字和图鉴互动显示后可看评论或翻页。' :
          '点当前画面可再看说明，切回原模式或点撤销即可恢复。';
        HELP_CATALOG.push(row('mode_'+m.key,m.label,m.desc,effect,tip,name,m.icon));
      }
    }
    const items = [
      ['mix_pool','轮换种类与比例','只在勾选的画面中轮换，至少留一种。','动态推文可与普通插画及拍立得等自由混排，仅与手札互斥。','只想整轮全画推文可直接选择单格动态推文。'],
      ['mix_ratio','轮换比例','控制普通和特殊两类各占多少张。','5:2 偶尔穿插，4:3 均衡，3:4 偏重特殊。两类都选时只有一张会画特殊。','预览不保证每一种特殊画面都会出现。'],
      ['ctrl_bubble','画面文字','控制对白、字幕、手写字、寄语和刊头。','关文字也会影响评论、手札内页和彩蛋互动。','互动区没显示时检查设置中的推文评论和三页手札。'],
      ['ctrl_egg','末尾彩蛋','正片结束后另外追加彩蛋。','关闭后仍记住彩蛋数量和玩法。','图鉴彩蛋素材单独开关，可在彩蛋页管理。'],
      ['ctrl_egg_count','彩蛋数量','可在正片之外追加一至五张彩蛋。','数量变量存在时联动图鉴素材抽取。','关掉彩蛋不会把上次的张数改成零。'],
      ['ctrl_egg_mode','彩蛋 10 载体与逐张指定','支持纯插画、分格小漫、拍立得、明信片、电影黑边、ADV框、杂志封面、番外推文、双格手札、整页笔记共 10 种载体。','可选统一同一种、每轮自动换、同轮不重样混抽，或按第 1~5 张逐张分别指定不同载体；单条彩蛋素材还能绑定专属推荐载体。','把彩蛋设为 2~3 张并开启逐张指定或同轮混抽，片尾像开特典盲盒一样爽。'],
      ['ctrl_folio_layout','手札版式','双格分上下两段，整页连续书写，混排则交替出现。','双核 15 可画手札，17 起可以切换文字内页。','正片和轮换共用版式，彩蛋手札单独选。'],
      ['ctrl_count','正片张数','单格 1–30 张或漫画基准 1–30 页。','长剧情可能扩页，数量变化同时重算两组轮换配额。','作者自定义配方会暂停重算，先检查对应组。'],
      ['ctrl_polaroid','拍立得边框与贴纸款式','共有 5 种风格：看气氛自动换、严肃无贴纸（冷峻黑钢笔字）、清爽轻点缀、满框贴纸风、纯白框无字。','日常图适合清爽轻点缀或满框贴纸风；战斗、受伤、悬疑对峙推荐选「看气氛自动换」或「严肃无贴纸」，彻底去掉可爱贴纸和颜文字。','选「纯白框无字」时不会关掉其他画面的文字；若给拍立得单独强制开字，会自动只写干净黑钢笔字。'],
      ['ctrl_universal_attach','图片额外彩蛋（翻背面 & 图下评论区）','给生成的图片加两样不破坏画面的趣味互动：点右下角折角翻到背面看彩蛋，以及在图片下方挂一串角色围观评论。','翻背面可写幕后小故事、双人双色互怼破功、UR/SSR 闪卡与怪物掉宝鉴定、异界闲鱼贴或刮刮乐（遇到翻页手札图会自动让位）；图下评论区可直接挂在普通插图、拍立得和电影黑边下面，不额外占画内头像位。','默认「只给拍立得翻背面 + 混着随机出」，想让普通插图也能翻背面或看评论，改成「挑 1~2 张图」即可。'],
      ['ctrl_climax','漫画整页特写','为漫画关键场面预留一整页大画面。','计入基准页数，上限为总页数的一半向上取整。','从七页调到三页时，最多保留两页特写。'],
    ];
    HELP_CATALOG.push(...items.map(a => row(...a)));
    const WARDROBE_HELP = [
      row('ctrl_wardrobe_mode','全员默认穿衣、走光张数与内衣防外穿',F.wardrobeHelp,'三档走光支持自定义每轮几张图拍走光（1~N张或4档配比），其余张数正常拍剧情；内衣走光默认70→50cm自然微短+worn underneath防内衣外穿，支持3档风味与手填自定义内衣款式；20款二游皮肤按男女双配方全员生效。','在预设页本场角色快挑条可直接挑脸或把单个角色设为「锁正常穿(免改)」；改完内衣款式后点「下轮重做新款」即可刷新已缓存角色。'),
      row('ctrl_wardrobe_gender','适用角色','只改女角、只改男角或男女都改。','只影响三档走光，日常和 20 款二游皮肤不筛选性别。',
        '按剧情正常穿决定穿哪类，固定款式决定剧情换衣时是否跟着换。'),
    ];
    HELP_CATALOG.push(...WARDROBE_HELP);
    const HELP_INDEX_MAP = new Map(HELP_CATALOG.map((h, i) => [h.key, i]));

    function buildLiveHelpHint(helpKey, st) {
      if (!st?.connected) return st?.reason || '请在智绘姬选中正文生图双核预设。';
      if (st.adapter !== 'dual-core') return st.reason || '按实际声明或安全识别的控件调整。';
      const { buildMixVariablesAndPreview } = DirectorDualCore;
      if (helpKey === 'overview') {
        return `📡 当前实时诊断 · 双核 ${st.gen} 代协议，共 ${st.totalEntries} 条，已激活 ${st.activeEntries} 条消息。` +
          (st.reason || (st.repairs ? `有 ${st.repairs} 条门控待修复。` : '17 个互斥组均正常。'));
      }
      if (['mix_pool', 'mix_ratio', 'mode_单格_轮换', 'mode_多格_轮换'].includes(helpKey)) {
        if (!st.mix) return '当前版本没有自选混搭池。';
        const manga = helpKey.startsWith('mode_') ? helpKey === 'mode_多格_轮换' : st.engine === '多格';
        if (st.custom.includes(manga ? 'm' : 's')) return '当前使用自定义配方，已暂停自动重算。';
        const preview = buildMixVariablesAndPreview(st.count, st.mix, st.gen);
        return manga ? preview.mPreview : preview.sPreview;
      }
      if (helpKey === 'ctrl_universal_attach') {
        const v23 = DirectorDualCore.normalizeV23Pref(cfg.directorV23);
        const pbScopeLbl = DirectorDualCore.POLAROID_BACK_SCOPES.find(x => x.key === v23.polaroidBackScope)?.label || v23.polaroidBackScope;
        const pbFlavorLbl = DirectorDualCore.POLAROID_BACK_FLAVORS.find(x => x.key === v23.polaroidBackFlavor)?.label || v23.polaroidBackFlavor;
        const snsScopeLbl = DirectorDualCore.SNS_ATTACHMENT_SCOPES.find(x => x.key === v23.snsAttachmentScope)?.label || v23.snsAttachmentScope;
        return st.gen >= 31 ? `🔄 翻背面：${st.gen >= 32 && v23.backCardMode === 'double' ? '双面纯图' : v23.backCardMode === 'off' ? '关' : pbScopeLbl+'（'+pbFlavorLbl+'）'}· 图下评论区：${snsScopeLbl} · 正面花纹：${v23.polaroidFrontOrnament === false ? '关' : '开'} · 半程定格：${v23.polaroidBackHold === true ? '开' : '关'}` : '当前预设版本低于双核 31，导入并选中 pri双核全体验31 后即可使用图片翻背面彩蛋与图下评论区。';
      }
      if (helpKey === 'ctrl_polaroid') {
        const polLbl = DirectorDualCore.POLAROID_TIERS.find(t => t.key === st.polaroidStyle)?.label || st.polaroidStyle;
        return st.polaroidStyle ? `📸 当前拍立得款式：${polLbl}${st.polaroidCustom ? '（含自定义风味词）' : ''}` : '当前预设为旧版双核，不含拍立得款式切换。';
      }
      if (helpKey === 'ctrl_bubble') {
        const muted = st.mode === '单格_拍立得' && st.polaroidStyle === '纯净无字' && st.bubble === '开';
        return '气泡及画面文字 · ' + st.bubble + (muted ? '（当前单格拍立得由「纯净无字」自动静默）' : '');
      }
      if (helpKey === 'ctrl_egg') return '末尾彩蛋 · ' + st.egg;
      if (helpKey === 'ctrl_wardrobe_mode') return st.wardrobeMode ? `👗 当前服装演出模式：${st.wardrobeMode}` : '当前预设未声明服装演出模式变量。';
      if (helpKey === 'ctrl_wardrobe_gender') return st.wardrobeGender ? `⚤ 三档改造适用：${st.wardrobeGender}` : '当前预设未声明服装演出适用性别变量。';
      if (helpKey === 'ctrl_egg_count') {
        return st.eggCount != null ? `🎁 当前彩蛋数量：${st.eggCount} 张（1–5 张可调，与图鉴彩蛋池同步）` : '当前预设未定义彩蛋数量变量。';
      }
      if (helpKey === 'ctrl_egg_mode') {
        if (!st.eggMode) return '当前预设为旧版双核，不含彩蛋 5 档互动变量（升级双核 17 解锁）。';
        return `🎁 当前彩蛋互动形态：${st.eggMode}${cfg.directorEggAutoRotate ? '（🎲 自动轮抽已开启）' : ''}`;
      }
      if (helpKey === 'ctrl_folio_layout') {
        return st.folioLayout ? `✒️ 当前手札/笔记版式：${st.folioLayout}` : '当前预设为旧版双核，不含手札内页版式切换（升级双核 17 解锁）。';
      }
      if (helpKey === 'ctrl_climax' && st.climax === null) return '当前版本未提供高潮页数量变量。';
      if (helpKey === 'ctrl_count') {
        return `🔢 当前已设数量：${st.count} ${st.engine === '多格' ? '页（漫画基准页数）' : '张（单格固定张数）'}`;
      }
      if (helpKey === 'ctrl_climax') {
        const maxS = Math.max(0, Math.ceil(clampInt(st.count, 1, 30, 7) / 2));
        return `★ 当前基准 ${st.count} 页下，高潮单格页设为 ${st.climax} 页（当前安全上限为 ${maxS} 页）。`;
      }
      return '';
    }
    // 保留独立脚本的完整原文供对照。图鉴运行时以当前 image_gen 和实际门控计数为准。
    const atlasOverview = HELP_CATALOG[0].mech;
    return { HELP_CATALOG, HELP_INDEX_MAP, WARDROBE_HELP, buildLiveHelpHint, atlasOverview };
  })();
