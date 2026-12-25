  // 展示目录只接收公开状态。不要在这里读取宿主条目、扫描角色或写入预设。
  const DirectorFeatures = (() => {
    const D = DirectorDualCore;
    const groups = ['画面细节','彩蛋','角色与衣服','预设维护'];
    const wardrobeHelp = '按剧情正常穿保留日常装。内衣走光与两档真空走光均按适用性别生效且受原作服装保护限制。20 款二游主题皮肤（含泳装）按角色性别自动选男女专属配方全员生效，单人选「按剧情正常穿」即可豁免。';
    const catalog = [
      ['mix',0,'轮换种类与比例','普通画面和选中的特殊画面交替出现。','混搭池 配比 载体 推文双拼','mix_pool'],
      ['polaroidStyle',0,'拍立得款式','选择轻小表情、浓贴纸或纯净无字。','照片 白框 浓Emo 风味','ctrl_polaroid'],
      ['folioLayout',0,'手札版式','选择上下两段、整页笔记或交替混排。','日记 手账 内页 信笺 秘藏手札','ctrl_folio_layout'],
      ['climax',0,'漫画整页特写','在漫画里留几页给一个大画面。','漫画大图 高潮页 单格页','ctrl_climax'],
      ['eggMode',1,'彩蛋数量与玩法','纯图、番外推文、双格手札、整页笔记或自动轮抽。','彩蛋张数 末尾彩蛋 彩蛋互动','ctrl_egg_mode'],
      ['materials',1,'图鉴彩蛋素材','为彩蛋提供题材，和追加彩蛋分开设置。','彩蛋池 注入 题材'],
      ['wardrobeMode',2,'全局穿衣与适用角色','日常、内衣走光、两档真空走光与 20 款男女双版二游皮肤。','服装演出 内衣走光 色气暴改 二游皮肤 泳装 适用性别 锁原装 全员跟随','ctrl_wardrobe_mode'],
      ['crew',2,'角色长相与衣柜','给某个人挑脸、查看画图词、单独换衣。','换脸 借脸 剧组 不随剧情换衣 锁原装'],
      ['recognition',2,'角色识别与自动配脸','查看本机自动配脸、发瞳和原作服装保护。','试镜 选角 匹配要求'],
      ['repair',3,'预设检查与修复','核对当前设置和内部开关，查看修复范围。','门控 互斥 重新检查','overview'],
    ].map(([id,g,label,shortHelp,aliases,helpKey]) => ({id,group:groups[g],label,shortHelp,aliases,helpKey}));
    for (const feature of catalog) {
      feature.resolveFeatureState = (view,config,chat) => resolveFeatureState(view,config,chat)[feature.id];
    }
    const commands = [
      ['undo','撤销上次操作','返回 恢复'],['profiles','我的常用方案','保存当前 绑定角色卡 分享 导入 换方案 更新此方案 管理方案'],
      ['count','正片张数','生图数量 基准页数'],['bubble','画面文字','气泡 对白 字幕 评论 翻页'],['egg','末尾彩蛋','追加彩蛋'],
    ].map(([id,label,aliases]) => ({id,label,aliases}));
    const order = '纯插图 纯漫画 自选轮换 动态推文 手札拼贴 拍立得 拍立得集 明信片 明信片集 手札 游戏对话框 电影黑边 杂志封面'.split(' ');
    const modes = engine => D.MODES.filter(m => !engine || m.engine === engine)
      .sort((a,b) => order.indexOf(a.label) - order.indexOf(b.label));
    const mode = key => D.MODES.find(m => m.key === key);
    const list = (view = {}) => [...catalog,...(view.controls || []).map(c => ({
      id:'control_'+c.id, group:'当前预设控件', label:c.label, shortHelp:c.variable || '当前预设提供的选项', controlId:c.id,
    }))];
    function search(term, view) {
      const q = String(term).trim().toLowerCase();
      return q ? [...list(view), ...commands, ...modes().map(m => ({ id:'mode_'+m.key, label:m.short, aliases:[m.alias,m.key] }))]
        .filter(f => [f.label,f.shortHelp,f.aliases].join(' ').toLowerCase().includes(q)) : [];
    }
    const tier = (items, key) => items.find(t => t.key === key)?.label || key || '';
    function resolveFeatureState(v = {}, config = cfg, chat = {}) {
      const dual = v.adapter === 'dual-core', text = v.bubble === '开', multi = v.engine === '多格';
      const pool = v.mix, scope = multi ? 'm' : 's', rotating = v.mode?.endsWith('_轮换');
      const quota = pool && D.buildMixVariablesAndPreview(v.count,pool,v.gen)[scope];
      const hit = (name,key) => v.mode?.endsWith('_'+name) ||
        !!(rotating && quota?.carrierCount && !v.custom?.includes(scope) && pool[scope+'Carriers'].includes((multi?'m_':'')+key));
      const egg = (v.egg || v.eggState) === '开';
      const genericEgg = v.controls?.find(c=>c.isEggCount);
      const gHanger = String(chat.globalHangerMode || '');
      const isGlobalTheme = gHanger.startsWith('theme:');
      const wardrobeLabel = isGlobalTheme && typeof WardrobeThemes !== 'undefined' ? WardrobeThemes.getHangerLabel(gHanger) : tier(D.WARDROBE_MODE_TIERS,v.wardrobeMode);
      const wardrobeActive = Boolean(isGlobalTheme || (wardrobeLabel && v.wardrobeMode !== '原装'));
      const wardrobeEffect = isGlobalTheme ? '全员按性别配方生效'
        : v.wardrobeMode === '原装' ? '暂不筛选性别'
        : v.wardrobeMode === '泳装' ? '全员生效，单人设置优先' : tier(D.WARDROBE_GENDER_TIERS,v.wardrobeGender);
      const roles = chat.present == null ? '已记录 '+(chat.records || 0)+' 人' :
        '当前出场 '+chat.present+' 人，'+(chat.exceptions || 0)+' 人有单独设置';
      const out = {};
      function add(id, supported, active, valueText, effectText, reason = '', local = false) {
        const writable = !!supported && (local || v.writable === true);
        out[id] = { supported:!!supported, writable, active:!!active, valueText:String(valueText || ''),
          effectText:effectText || '', reason:!supported ? reason || '当前预设缺少这个选项' : !writable ? v.reason || '当前只读' : '',
          primaryAction:id };
      }
      add('mix',pool,rotating && pool && !v.custom?.includes(scope),v.custom?.length?'自定义配方受保护':rotating && quota ? '普通 '+quota.plainCount+' · 特殊 '+quota.carrierCount : '',
        rotating ? '抽到时生效' : '切到自选轮换后使用','自选轮换池需要双核 8 及以上');
      add('polaroidStyle',v.polaroidStyle,v.polaroidStyle && hit('拍立得','polaroid'),v.polaroidCustom?'作者自定义款式':v.polaroidStyle?.replace('浓Emo贴纸','浓贴纸'),
        hit('拍立得','polaroid') ? (rotating ? '抽到时生效' : '当前使用') : '选拍立得后生效','款式需要双核 14 及以上');
      add('folioLayout',v.folioLayout,v.folioLayout && hit('手札','folio') && text && config.enableSnsReplies !== false,v.folioLayout, !hit('手札','folio') ? '选手札并开文字后生效' :
        !text ? '开启画面文字才有内页' : config.enableSnsReplies === false ? '互动显示已关' : rotating ? '抽到时生效' : '当前使用',
        '版式需要双核 17 或对应字段，双核 15 可画手札');
      add('climax',v.climax != null,multi && v.climax > 0,v.climax != null ? v.climax+' 页' : '',multi ? '计入基准页数' : '选多格后可用');
      add('eggMode',genericEgg || (dual && (v.eggMode || v.eggCount != null)),egg,(egg?'已开':'已关')+
        (v.eggCount || genericEgg ? ' · '+(v.eggCount || genericEgg.value)+' 张' : ''),
        (v.eggMode ? (config.directorEggAutoRotate?'轮抽 · ':'')+v.eggMode : '互动玩法需要双核 17')+(!text && egg ? ' · 不加文字' : ''));
      add('materials',true,chat.materials,chat.materials?'已开':'已关',egg && !chat.materials?'会画彩蛋，未使用图鉴题材':
        !egg && chat.materials?'提供素材，预设未要求追加彩蛋':'管理素材','',true);
      add('wardrobeMode',Boolean(wardrobeLabel || isGlobalTheme),wardrobeActive,wardrobeLabel,
        wardrobeEffect,'需要双核 19 或服装演出变量');
      add('crew',true,true,roles,'本聊天独立保存','',true);
      add('recognition',true,config.wardrobeAutoAudition,'自动配脸'+(config.wardrobeAutoAudition?'开':'关')+' · 自动建档'+(config.wardrobeLockBaseWhenNoDna !== false?'开':'关'),'本机偏好','',true);
      add('repair',dual,v.repairs,dual ? (v.repairs ? v.repairs+' 条待修复' : '正常') : '', '查看详情','双核互斥组检查');
      for (const [id,k] of [['count','count'],['bubble','bubble'],['egg','egg']]) {
        const alt = v.controls?.find(c => id === 'count'?c.kind === 'count' && !c.isEggCount:id === 'egg' && c.isEgg);
        const value = v[k] ?? alt?.value ?? (alt?.enabled == null ? '' : alt.enabled?'开':'关');
        add(id,dual || alt,id === 'count'?!!value:value === '开',value,'');
      }
      for (const m of modes()) add('mode_'+m.key,dual && D.supportsMode(m.key,v.gen),m.key === v.mode,m.label,m.desc);
      add('undo',v.canUndo,v.canUndo,v.undoLabel,'','当前没有可撤销的操作');
      for (const c of v.controls || []) add('control_'+c.id,true,c.enabled ?? true,
        c.value || c.mode || c.options?.find(o => o.enabled)?.label || (c.enabled?'开':'关'),'');
      for (const f of catalog) if (!out[f.id]) add(f.id,false,false,'','',f.reason);
      return out;
    }
    function summary(v) {
      if (!v.connected) return '尚未连接预设';
      if (v.adapter !== 'dual-core') return v.controls.map(c => c.label+' '+(c.value || c.mode || c.options?.find(o=>o.enabled)?.label ||
        (c.enabled == null ? '待配置' : c.enabled?'开':'关'))).join(' · ');
      const noText = v.bubble === '开' && D.effectiveBubble(v) === '关';
      return [mode(v.mode)?.label+' '+v.count+(v.engine === '多格'?' 页':' 张'),
        v.mode.endsWith('_手札') && v.bubble === '开' && v.folioLayout,
        noText?'本张无字 · 全局文字仍开':'文字'+v.bubble,
        v.egg === '开'?'彩蛋'+(v.eggCount?' '+v.eggCount+' 张':'')+(v.eggMode?' '+v.eggMode:''):'无彩蛋'].filter(Boolean).join(' · ');
    }
    function label(key) {
      return [...catalog,...commands].find(x => x.id === key)?.label ||
        ({ mode:'画面', engine:'引擎', eggCount:'彩蛋数量', eggAutoRotate:'自动轮抽', wardrobeGender:'适用角色' })[key] || key;
    }
    function actionLabel(a,v) {
      if (a.kind.startsWith('ctrl-')) return v.controls?.find(c => c.id === a.id)?.label || '预设选项';
      if (a.kind === 'mode') return mode(v.mode)?.short;
      if (a.kind === 'count') return v.count+(v.engine === '多格'?' 页':' 张');
      if (a.kind === 'polaroid') return v.polaroidStyle;
      if (a.kind === 'materials') return '图鉴彩蛋素材'+(eggCfg.enabled?'开':'关');
      return label(a.kind)+(typeof v[a.kind] === 'object' ? '' : ' '+(v[a.kind] ?? ''));
    }
    return { catalog, groups, list, search, modes, mode, resolveFeatureState, summary, label, actionLabel, wardrobeHelp,
      get modeCount() { return D.MODES.length; } };
  })();
