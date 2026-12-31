  // 展示目录只接收公开状态。不要在这里读取宿主条目、扫描角色或写入预设。
  const DirectorFeatures = (() => {
    const D = DirectorDualCore;
    const WORKSPACES = [
      { id: 'visual', icon: '🎬', label: '画面与张数' },
      { id: 'wardrobe', icon: '👗', label: '角色与穿衣' },
      { id: 'egg', icon: '🎁', label: '末尾彩蛋' },
      { id: 'tools', icon: '💾', label: '方案与工具' },
    ];
    const groups = WORKSPACES.map(w => w.label);
    const wardrobeHelp = '按剧情正常穿保留日常装。🎀内衣走光默认外衣仅微短一点点（70→50cm）防内衣外穿，两档真空走光与内衣走光均支持自定义每轮几张图拍走光；20 款二游皮肤与泳装均遵守「只改女角 / 只改男角 / 男女都改」性别筛选，未命中性别保持原装，单人选「锁正常穿」即可豁免。';
    // 声明式 FeatureCard 注册表：以后新增功能只需追加一项，搜索、跳转、工作区归属自动生效
    const FEATURE_CARDS = [
      ['mix', 'visual', 'card_visual_mode', '', '轮换种类与比例', '自选普通画面与特殊画面的穿插种类和配比。', '混搭池 配比 载体 推文双拼 自选轮换 封杀 自由配张数 精准配额 随机补齐', 'mix_pool'],
      ['polaroidStyle', 'visual', 'card_visual_mode', 'mix', '拍立得款式', '选看气氛自动换、严肃无贴纸、清爽轻点缀、满框贴纸风或纯白框无字。', '照片 白框 浓Emo 风味 拍立得 贴纸 正剧锋芒 严肃 无贴纸 钢笔 自动切 自动换', 'ctrl_polaroid'],
      ['universalAttach', 'visual', 'card_visual_attach', '', '图片额外彩蛋（翻背面 & 图下评论区）', '点图片右下角翻背面看小彩蛋，或直接在任意图片下方接角色吐槽评论区。', '双面图 盲盒 塔罗 翻面 翻背面 卷页 背签 盲盒 刮刮乐 闪卡 闲鱼 评论楼 评论区 挂件 正面角饰 花纹 本子 牛头人 百合牛头人 百合破坏 恶堕 赌约 羞耻换装 兔女郎 催眠 时间停止 逐张独立 多格双面', 'ctrl_universal_attach'],
      ['folioLayout', 'visual', 'card_visual_mode', 'mix', '翻页手札内页', '选上下两段反差、整页长信日记或交替混排。', '日记 手账 内页 信笺 秘藏手札 长信', 'ctrl_folio_layout'],
      ['climax', 'visual', 'card_visual_count', '', '漫画整页大图特写', '在多格漫画里留几页画一整页大画面。', '漫画大图 高潮页 单格页 整页特写', 'ctrl_climax'],
      ['wardrobeMode', 'wardrobe', 'card_wd_global', '', '全员默认穿衣与二游皮肤', '日常、内衣走光、两档真空走光与 20 款男女双版二游皮肤。', '服装演出 穿衣 衣服 正常穿 内衣走光 真空擦边 真空直球 色气暴改 二游皮肤 泳装 适用性别 不换衣服 恢复全局 全员跟随', 'ctrl_wardrobe_mode'],
      ['peekQuota', 'wardrobe', 'card_wd_global', 'wardrobeMode', '每轮几张图拍走光角度', '只挑几张动作自然的画面拍走光，其余图片正常拍剧情。', '走光张数 走光数量 偷拍比例 擦边张数 几张走光 点缀 审美疲劳', 'ctrl_wardrobe_mode'],
      ['lingerieStyle', 'wardrobe', 'card_wd_global', 'wardrobeMode', '内衣走光尺度与自定义款式', '外衣微短 70→50cm 防内衣外穿，支持 3 档风味与手填款式。', '短裙 50cm 内衣款式 防外穿 蕾丝 纯棉 吊带袜 运动内衣 自定义内衣', 'ctrl_wardrobe_mode'],
      ['crew', 'wardrobe', 'card_wd_quickcast', '', '本场角色挑脸与完整衣柜', '在预设页直接给在场角色挑动漫脸、单人免改或打开完整衣柜。', '挑脸 换脸 借脸 本场角色 单人豁免 剧组 衣柜 锁正常穿 不随剧情换衣', 'ctrl_wardrobe_mode'],
      ['recognition', 'wardrobe', 'card_wd_rules', '', '自动认人与保护规则', '切换原创/同人模式、新角色自动配脸、存原装与原作服装保护。', '试镜 选角 故事类型 原创 同人 自动建档 原作保护 匹配要求', 'ctrl_wardrobe_gender'],
      ['eggMode', 'egg', 'card_egg_main', '', '彩蛋张数与 10 种载体', '末尾 1~5 张彩蛋，支持 10 种视觉载体与逐张指定不同载体。', '彩蛋双面 塔罗 彩蛋 彩蛋张数 彩蛋载体 彩蛋拍立得 末尾彩蛋 逐张指定 混抽 小漫 杂志 明信片 推文 手札 笔记 轮抽', 'ctrl_egg_mode'],
      ['materials', 'egg', 'card_egg_materials', '', '图鉴彩蛋素材库', '管理彩蛋灵感池，也可给单条素材绑定专属推荐载体。', '彩蛋池 注入 题材 单条载体 推荐载体', 'ctrl_egg'],
      ['repair', 'tools', 'card_tools_repair', '', '预设内部开关自检与修复', '核对 46/113 条开关一致性，一键归位冲突项。', '门控 互斥 46 体检 重新检查 修复', 'overview'],
      ['toolCallGuide', 'tools', 'card_tools_toolcall', '', 'ToolCall 工具调用外壳', '全关可减少引导文本，全开可兼容依赖工具调用的渠道。', '工具 提速 toolcall 强制工具 #01 兼容', 'overview'],
    ].map(([id, workspace, cardId, parentCardId, label, shortHelp, aliases, helpKey]) => ({
      id, workspace, cardId, parentCardId,
      group: WORKSPACES.find(w => w.id === workspace)?.label || workspace,
      label, shortHelp, aliases, helpKey,
    }));
    const catalog = FEATURE_CARDS;
    for (const feature of catalog) {
      feature.resolveFeatureState = (view, config, chat) => resolveFeatureState(view, config, chat)[feature.id];
    }
    const commands = [
      ['undo', 'tools', 'card_tools_profiles', '撤销上次操作', '返回 恢复'],
      ['profiles', 'tools', 'card_tools_profiles', '我的常用方案', '保存当前 绑定角色卡 分享 导入 换方案 更新此方案 管理方案'],
      ['count', 'visual', 'card_visual_count', '正片张数', '生图数量 基准页数 几张'],
      ['bubble', 'visual', 'card_visual_count', '画面文字与对白', '气泡 对白 字幕 评论 翻页 无字'],
      ['egg', 'egg', 'card_egg_main', '末尾彩蛋开关', '追加彩蛋 番外'],
    ].map(([id, workspace, cardId, label, aliases]) => ({ id, workspace, cardId, label, aliases }));
    const order = '纯插图 纯漫画 自选轮换 动态推文 手札拼贴 拍立得 拍立得集 明信片 明信片集 手札 游戏对话框 电影黑边 杂志封面'.split(' ');
    const modes = engine => D.MODES.filter(m => !engine || m.engine === engine)
      .sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
    const mode = key => D.MODES.find(m => m.key === key);
    const list = view => [...catalog.filter(f => f.id !== 'toolCallGuide' || !view || view.toolCallGuide), ...(view?.controls || []).map(c => ({
      id: 'control_' + c.id, workspace: 'visual', cardId: 'dir_gen_grid', group: '当前预设控件',
      label: c.label, shortHelp: c.variable || '当前预设提供的选项', controlId: c.id,
    }))];
    function search(term, view) {
      const q = String(term).trim().toLowerCase();
      if (!q) return [];
      const tokens = q.split(/\s+/).filter(Boolean);
      return [...list(view), ...commands, ...modes().map(m => ({
        id: 'mode_' + m.key, workspace: 'visual', cardId: 'card_visual_mode',
        label: m.icon + ' ' + m.short, shortHelp: m.desc, aliases: [m.alias, m.key, m.engine].join(' '),
      }))].filter(f => {
        const hay = [f.label, f.shortHelp, f.aliases].join(' ').toLowerCase();
        return tokens.every(t => hay.includes(t));
      });
    }
    const tier = (items, key) => items.find(t => t.key === key)?.label || key || '';
    function eggCarrierSummary(v, v23Raw = cfg?.directorV23, rotIdx = cfg?.directorEggRotIdx || 0) {
      if (!v || v.egg !== '开') return '无彩蛋';
      const cnt = v.eggCount || 1;
      const v23 = D.normalizeV23Pref(v23Raw);
      const useV23 = v23.eggAssignMode !== 'unified' || !v.eggMode || v.eggMode === v23.eggUnifiedCarrier || v.eggMode === '逐张独立载体';
      const slots = useV23 ? D.resolveEggSlotCarriers(cnt, v23, rotIdx) : Array(cnt).fill(v.eggMode);
      const uniq = [...new Set(slots)].map(k => D.EGG_CARRIER_CATALOG.find(c => c.key === k)?.label || k);
      return `彩蛋 ${cnt} 张(${uniq.slice(0, 3).join('+')}${uniq.length > 3 ? '…' : ''})`;
    }
    function resolveFeatureState(v = {}, config = cfg, chat = {}) {
      const dual = v.adapter === 'dual-core', text = v.bubble === '开', multi = v.engine === '多格';
      const pool = v.mix, scope = multi ? 'm' : 's', rotating = v.mode?.endsWith('_轮换');
      const quota = pool && D.buildMixVariablesAndPreview(v.count, pool, v.gen)[scope];
      const hit = (name, key) => v.mode?.endsWith('_' + name) ||
        !!(rotating && quota?.carrierCount && !v.custom?.includes(scope) && pool[scope + 'Carriers'].includes((multi ? 'm_' : '') + key));
      const egg = (v.egg || v.eggState) === '开';
      const genericEgg = v.controls?.find(c => c.isEggCount);
      const gHanger = String(chat.globalHangerMode || '');
      const isGlobalTheme = gHanger.startsWith('theme:');
      const v23 = D.normalizeV23Pref(config?.directorV23);
      const isPeek = !isGlobalTheme && ['内衣走光', '色气暴改', '直球走光'].includes(v.wardrobeMode);
      const peekK = D.resolvePeekQuotaCount(v.count || 7, v23);
      const wardrobeLabel = isGlobalTheme && typeof WardrobeThemes !== 'undefined' ? WardrobeThemes.getHangerLabel(gHanger) : tier(D.WARDROBE_MODE_TIERS, v.wardrobeMode);
      const wardrobeActive = Boolean(isGlobalTheme || (wardrobeLabel && v.wardrobeMode !== '原装'));
      const effGender = chat.globalWardrobeGender || v.wardrobeGender || '仅女角';
      const genderEffNote = `${tier(D.WARDROBE_GENDER_TIERS, effGender)} · ${effGender === '男女全员' ? '按男女双配方生效' : '未命中性别保持原装'}`;
      const wardrobeEffect = isGlobalTheme || v.wardrobeMode === '泳装' ? genderEffNote
        : v.wardrobeMode === '原装' ? '按剧情正常着装'
        : `${tier(D.WARDROBE_GENDER_TIERS, effGender)} · 每轮 ${peekK}/${v.count || 7} 张走光`;
      const roles = chat.present == null ? '已记录 ' + (chat.records || 0) + ' 人' :
        '在场 ' + chat.present + ' 人' + (chat.exceptions ? ' · ' + chat.exceptions + ' 人单独穿衣' : '');
      const out = {};
      function add(id, supported, active, valueText, effectText, reason = '', local = false) {
        const writable = !!supported && (local || v.writable === true);
        out[id] = {
          supported: !!supported, writable, active: !!active, valueText: String(valueText || ''),
          effectText: effectText || '', reason: !supported ? reason || '当前预设缺少这个选项' : !writable ? v.reason || '当前只读' : '',
          primaryAction: id,
        };
      }
      add('mix', pool, rotating && pool && !v.custom?.includes(scope), v.custom?.length ? '自定义配方受保护' : rotating && quota ? '普通 ' + quota.plainCount + ' · 特殊 ' + quota.carrierCount : '',
        rotating ? '抽到时生效' : '切到自选轮换后使用', '自选轮换池需要双核 8 及以上');
      add('polaroidStyle', v.polaroidStyle, v.polaroidStyle && hit('拍立得', 'polaroid'), v.polaroidCustom ? '作者自定义款式' : (D.POLAROID_TIERS.find(t => t.key === v.polaroidStyle)?.label || v.polaroidStyle),
        hit('拍立得', 'polaroid') ? (rotating ? '抽到时生效' : '当前使用') : '选拍立得后生效', '款式需要双核 14 及以上');
      add('universalAttach', v.gen >= 31, v.gen >= 31 && (v23.backCardMode !== 'off' || v23.snsAttachmentScope !== 'tweet'),
        v23.backCardMode === 'off' && v23.snsAttachmentScope === 'tweet' ? '未开启额外彩蛋' : '已开启图片彩蛋',
        '不改原画构图，点角翻背面或图下接评论', '需要双核 31 及以上预设');
      add('folioLayout', v.folioLayout, v.folioLayout && hit('手札', 'folio') && text && config.enableSnsReplies !== false, v.folioLayout, !hit('手札', 'folio') ? '选手札并开文字后生效' :
        !text ? '开启画面文字才有内页' : config.enableSnsReplies === false ? '互动显示已关' : rotating ? '抽到时生效' : '当前使用',
        '版式需要双核 17 或对应字段，双核 15 可画手札');
      add('climax', v.climax != null, multi && v.climax > 0, v.climax != null ? v.climax + ' 页' : '', multi ? '计入基准页数' : '选多格后可用');
      add('eggMode', genericEgg || (dual && (v.eggMode || v.eggCount != null)), egg, (egg ? '已开' : '已关') +
        (v.eggCount || genericEgg ? ' · ' + (v.eggCount || genericEgg.value) + ' 张' : ''),
        egg ? eggCarrierSummary(v, v23, config?.directorEggRotIdx || 0) : '开启后生效');
      add('materials', true, chat.materials, chat.materials ? '已开' : '已关', egg && !chat.materials ? '会画彩蛋，未使用图鉴素材' :
        !egg && chat.materials ? '提供素材，预设未要求追加彩蛋' : '管理素材', '', true);
      add('wardrobeMode', Boolean(wardrobeLabel || isGlobalTheme), wardrobeActive, wardrobeLabel, wardrobeEffect, '需要双核 19 或服装演出变量');
      add('peekQuota', dual && Boolean(v.wardrobeMode), isPeek, `${peekK}/${v.count || 7} 张`, isPeek ? '打散穿插拍走光，其余正常拍剧情' : '选走光档后生效');
      add('lingerieStyle', dual && v.gen >= 22, !isGlobalTheme && v.wardrobeMode === '内衣走光',
        D.LINGERIE_FLAVORS.find(f => f.key === v23.lingerieFlavor)?.label || '✨ 自然微短',
        v23.lingerieCustomText ? '自定义：' + v23.lingerieCustomText : '70→50cm 防内衣外穿');
      add('crew', true, true, roles, '预设页直接挑脸与单人免改', '', true);
      add('recognition', true, config.wardrobeAutoAudition, '自动配脸' + (config.wardrobeAutoAudition ? '开' : '关') + ' · 存原装' + (config.wardrobeLockBaseWhenNoDna !== false ? '开' : '关'), '全剧组统一规则', '', true);
      add('repair', dual, v.repairs, dual ? (v.repairs ? v.repairs + ' 条待修复' : '正常') : '', '查看详情', '双核互斥组检查');
      add('toolCallGuide', v.toolCallGuide, v.toolCallGuide === 'on', v.toolCallGuide === 'partial'
        ? '⚠️ 半开异常 (' + v.toolGuideCount + '/7)' : v.toolCallGuide === 'on' ? '全开 (7/7)' : '全关 (0/7)', '只切换启用状态');
      for (const [id, k] of [['count', 'count'], ['bubble', 'bubble'], ['egg', 'egg']]) {
        const alt = v.controls?.find(c => id === 'count' ? c.kind === 'count' && !c.isEggCount : id === 'egg' && c.isEgg);
        const value = v[k] ?? alt?.value ?? (alt?.enabled == null ? '' : alt.enabled ? '开' : '关');
        add(id, dual || alt, id === 'count' ? !!value : value === '开', value, '');
      }
      for (const m of modes()) add('mode_' + m.key, dual && D.supportsMode(m.key, v.gen), m.key === v.mode, m.label, m.desc);
      add('undo', v.canUndo, v.canUndo, v.undoLabel, '', '当前没有可撤销的操作');
      for (const c of v.controls || []) add('control_' + c.id, true, c.enabled ?? true,
        c.value || c.mode || c.options?.find(o => o.enabled)?.label || (c.enabled ? '开' : '关'), '');
      for (const f of catalog) if (!out[f.id]) add(f.id, false, false, '', '', f.reason);
      return out;
    }
    function summary(v) {
      if (!v.connected) return '尚未连接预设';
      if (v.adapter !== 'dual-core') return v.controls.map(c => c.label + ' ' + (c.value || c.mode || c.options?.find(o => o.enabled)?.label ||
        (c.enabled == null ? '待配置' : c.enabled ? '开' : '关'))).join(' · ');
      const noText = v.bubble === '开' && D.effectiveBubble(v) === '关';
      return [mode(v.mode)?.label + ' ' + v.count + (v.engine === '多格' ? ' 页' : ' 张'),
        v.mode.endsWith('_手札') && v.bubble === '开' && v.folioLayout,
        noText ? '本张无字 · 全局文字仍开' : '文字' + v.bubble,
        eggCarrierSummary(v)].filter(Boolean).join(' · ');
    }
    function label(key) {
      if (key === 'forcedTool') return '#01 强制工具';
      return [...catalog, ...commands].find(x => x.id === key)?.label ||
        ({ mode: '画面', engine: '引擎', eggCount: '彩蛋数量', eggAutoRotate: '自动轮抽', wardrobeGender: '适用角色', carrierTextMap: '单载体独立控字', spicyGenre: '背面本子题材', spicyCast: '背面本子人数', spicyAttire: '背面本子服装', v23: '穿衣/彩蛋细调' })[key] || key;
    }
    function actionLabel(a, v) {
      if (DirectorControls.toolKeys.includes(a.kind)) return label(a.kind) + (a.value ? '开启' : '关闭');
      if (a.kind.startsWith('ctrl-')) return v.controls?.find(c => c.id === a.id)?.label || '预设选项';
      if (a.kind === 'mode') return mode(v.mode)?.short;
      if (a.kind === 'count') return v.count + (v.engine === '多格' ? ' 页' : ' 张');
      if (a.kind === 'polaroid') return v.polaroidStyle;
      if (a.kind === 'materials') return '图鉴彩蛋素材' + (eggCfg.enabled ? '开' : '关');
      if (a.kind === 'v23') return a.label || '穿衣/彩蛋细调';
      return label(a.kind) + (typeof v[a.kind] === 'object' ? '' : ' ' + (v[a.kind] ?? ''));
    }
    return {
      WORKSPACES, FEATURE_CARDS, catalog, groups, list, search, modes, mode,
      resolveFeatureState, eggCarrierSummary, summary, label, actionLabel, wardrobeHelp,
      get modeCount() { return D.MODES.length; },
    };
  })();
