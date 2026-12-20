  // pri 双核 4–9。目录、配额文本和门控语义沿用导演台 v2.2。计算阶段不改动宿主对象。
  const DirectorDualCore = (() => {
    const SV_OPEN = '{@' + 'setvar::';
    const SV_CLOSE = '@}';
    const REQUIRED_DUAL_VARS = ['引擎', '创作模式', '生图数量', '气泡开关', '彩蛋开关'];
    const MODES = [
      { key: '单格_轮换', engine: '单格', group: '单格', icon: '🎲', short: '单格·定制轮换', label: '定制轮换 (可勾选种类)', desc: '自由勾选下方想参与轮换的载体种类！脚本按 4:3 等配比自动算好精确张数并封杀未勾选项' },
      { key: '单格_纯插图', engine: '单格', group: '单格', icon: '🖼️', short: '单格·纯插图', label: '纯插图', desc: '100% 纯净无外框单格插画/单格彩漫，关闭一切相卡、刊头与黑边 UI（约 5:2 竖主横辅）' },
      { key: '单格_ADV', engine: '单格', group: '单格', icon: '🎮', short: '单格·ADV', label: 'ADV台词栏', desc: 'Galgame 视觉小说底部半透明台词栏专场，无圆气泡（约 5:2 端游横CG + 手游竖屏ADV双栖）' },
      { key: '单格_拍立得', engine: '单格', group: '单格', icon: '📸', short: '单格·拍立得', label: '拍立得', desc: '三窄一宽白边荧光涂鸦拍立得专场，底边手写字（约 5:2 经典竖チェキ + 宽幅横卡混排）' },
      { key: '单格_明信片', engine: '单格', group: '单格', icon: '✉️', short: '单格·明信片', label: '明信片', desc: '四边窄白卡纪念明信片专场，角落邮戳/奇幻纹章 + 下角清晰适中字号手写寄语（约 5:2 横竖混排）' },
      { key: '单格_剧场版', engine: '单格', group: '单格', icon: '🎬', short: '单格·剧场版', label: '剧场版黑边', desc: 'letterboxed 上下电影黑遮幅 + 居中白字电影台词字幕专场（宽银幕为主穿插竖特写）' },
      { key: '单格_杂志', engine: '单格', group: '单格', icon: '📕', short: '单格·杂志特刊', label: '风味杂志特刊', desc: '单格专属全题材真杂志：随剧情起八卦拱火/暧昧/燃系风味大标题 + 动态配色特色艺术字体（5:2 竖封面+横跨页）' },
      { key: '多格_轮换', engine: '多格', group: '多格', icon: '🎲', short: '漫画·定制轮换', label: '定制轮换 (可勾选)', desc: '自由勾选下方想穿插的多格载体页！默认按 4:3 配比在漫画中穿插所选载体页，未勾选项严禁出现' },
      { key: '多格_纯漫画', engine: '多格', group: '多格', icon: '📖', short: '漫画·纯漫画', label: '纯漫画', desc: '100% 纯正黑白沟槽漫画分格与气泡，彻底关闭拍立得、明信片等外置载体' },
      { key: '多格_拍立得', engine: '多格', group: '多格', icon: '📸', short: '漫画·拍立得集', label: '拍立得集', desc: '整话每页均为 2~3 张白边拍立得相卡叠放连拍拼贴 + 底边荧光手写字专场' },
      { key: '多格_明信片', engine: '多格', group: '多格', icon: '✉️', short: '漫画·明信片集', label: '明信片集', desc: '整话每页均为 2~3 张四边窄白卡明信片错落陈列 + 清晰适中字号手写寄语专场' },
    ];

    const SINGLE_MIX_CATALOG = [
      { id: 'polaroid', icon: '📸', short: '拍立得', wl: '①拍立得荧光涂鸦相卡(polaroid photo)', bl: '①拍立得相卡(polaroid photo)' },
      { id: 'postcard', icon: '✉️', short: '明信片', wl: '②特典纪念明信片(postcard)', bl: '②纪念明信片(postcard)' },
      { id: 'movie', icon: '🎬', short: '电影黑边', wl: '③剧场版电影黑遮幅(letterboxed)', bl: '③电影黑遮幅(letterboxed)' },
      { id: 'adv', icon: '🎮', short: 'ADV底栏', wl: '④视觉小说事件CG底部台词栏(visual novel cg, dialogue box)', bl: '④视觉小说ADV台词栏(dialogue box)' },
      { id: 'magazine', icon: '📕', short: '风味杂志', wl: '⑤全题材主编风味杂志封面/宽幅画报(fake magazine cover)', bl: '⑤杂志封面刊头(magazine cover)' },
      { id: 'funframe', icon: '✨', short: '大头贴/雾面', wl: '⑥大头贴贴纸框(purikura)或取景框/起雾玻璃划字', bl: '⑥大头贴/取景框/雾面划字(purikura/viewfinder)' },
    ];

    const MANGA_MIX_CATALOG = [
      { id: 'm_polaroid', icon: '📸', short: '拍立得拼贴页', wl: '①整页多格拍立得连拍拼贴页(或单幅拍立得高潮页)', bl: '①拍立得相卡页(polaroid photo)' },
      { id: 'm_postcard', icon: '✉️', short: '明信片集锦页', wl: '②整页多格明信片旅途集锦页(或单幅明信片高潮页)', bl: '②明信片集锦页(postcard)' },
      { id: 'm_movie', icon: '🎬', short: '电影黑边高潮页', wl: '③电影上下黑遮幅(letterboxed)宽银幕高潮页', bl: '③电影黑遮幅页(letterboxed)' },
    ];

    const RATIO_TIERS = [
      { key: '5:2', label: '5:2 轻点缀', weight: 2 / 7 },
      { key: '4:3', label: '4:3 黄金比', weight: 3 / 7 },
      { key: '3:4', label: '3:4 重炫技', weight: 4 / 7 },
    ];
    const MODE_MAP = new Map(MODES.map(m => [m.key, m]));
    const gateRuleWeakCache = new WeakMap();

    function defaultMixPref() {
      return {
        sBase: true,
        sCarriers: ['polaroid', 'postcard', 'movie', 'adv', 'magazine', 'funframe'],
        sRatio: '4:3',
        mBase: true,
        mCarriers: ['m_polaroid', 'm_postcard', 'm_movie'],
        mRatio: '4:3',
      };
    }

    function buildMixVariablesAndPreview(totalCountNum, mix) {
      const N = clampInt(totalCountNum, 1, 30, 7);

      const sTier = RATIO_TIERS.find(r => r.key === mix.sRatio) || RATIO_TIERS[1];
      const sPicked = SINGLE_MIX_CATALOG.filter(c => mix.sCarriers.includes(c.id));
      const sBanned = SINGLE_MIX_CATALOG.filter(c => !mix.sCarriers.includes(c.id));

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

      const mTier = RATIO_TIERS.find(r => r.key === mix.mRatio) || RATIO_TIERS[1];
      const mPicked = MANGA_MIX_CATALOG.filter(c => mix.mCarriers.includes(c.id));
      const mBanned = MANGA_MIX_CATALOG.filter(c => !mix.mCarriers.includes(c.id));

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
      if (meta.tBub) return st.mode === meta.tMode && st.bubble === meta.tBub;
      if (meta.tMode) return st.mode === meta.tMode;
      return currentEnabled;
    }

    function detectContainerGen(entriesArr, entry0Content) {
      if (!Array.isArray(entriesArr)) return 0;
      if (typeof entry0Content === 'string' && entry0Content.indexOf(SV_OPEN + '单格允许载体白名单::') !== -1) {
        return /pri双核全体验\s*9\b/.test(entry0Content) ? 9 : 8;
      }
      if (entriesArr.some(x => x && typeof x.id === 'string' && x.id.startsWith('zhjgate__smode_bub_单格_杂志_'))) return 5;
      if (entriesArr.some(x => x && typeof x.id === 'string' && x.id.startsWith('zhjgate__smode_bub_'))) return 4;
      if (entriesArr.some(x => x && typeof x.id === 'string' && x.id.startsWith('zhjgate__'))) return 3;
      return 2;
    }

    const engines = { s: '单格', m: '多格' };
    const catalogs = { s: SINGLE_MIX_CATALOG, m: MANGA_MIX_CATALOG };
    const mixKeys = scope => ['轮换配比说明', '允许载体白名单', '禁用载体黑名单'].map(suffix => engines[scope] + suffix);
    const fields = [...REQUIRED_DUAL_VARS, '高潮页数量', ...mixKeys('s'), ...mixKeys('m')];
    const invalid = '双核配置或互斥组不完整，已暂停写入。请在智绘姬检查后刷新。';

    // 仅接受配置中心独立、唯一的声明，保存原始区间，保留空白、注释及换行。
    function readFields(content) {
      const slots = new Map();
      for (const key of fields) {
        const prefix = SV_OPEN + key + '::';
        const pos = content.indexOf(prefix);
        if (pos < 0) continue;
        const start = pos + prefix.length;
        const end = content.indexOf(SV_CLOSE, start);
        if (end < 0 || content.indexOf(prefix, start) >= 0 ||
            content.slice(content.lastIndexOf('\n', pos) + 1, pos).trim()) return null;
        const raw = content.slice(start, end);
        const value = raw.trim();
        if (!value || /[{}]|\r|\n/.test(value)) return null;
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
      const modes = MODES.filter(m => gen >= 5 || m.key !== '单格_杂志').flatMap(m =>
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

    // 白名单是当前预设的真实选择。底图或载体独占时，配额不含档位，才使用本地记忆。
    function readMix(slots, count, pref) {
      const mix = defaultMixPref();
      const custom = [];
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
        const vars = buildMixVariablesAndPreview(count, mix).vars;
        // 原始 8/9 包使用简写名单和“黄金炫技比”，助手写回后使用完整载体名。
        const initialList = ids.length === catalogs[scope].length && black.startsWith('无（当前已勾选全部');
        const original = initialList &&
          (scope === 's' ? /^本轮共 \d+ 张图，严格按 4:3 黄金炫技比输出：\d+ 张【纯净无框原画】主力底盘 \+ \d+ 张从下方【单格允许载体白名单】中轮换穿插（所选载体尽量互不重样、打散穿插不连刷！）$/ :
            /^以基准 \d+ 页计，严格按 4:3 黄金炫技比输出：\d+ 页【常规黑白沟槽漫画切法】主力底盘 \+ \d+ 页从下方【多格允许载体白名单】中轮换穿插（若长文阶梯扩页则同比例分配，载体页打散不连刷！）$/).test(quota);
        const generated = quota === vars[q] && (initialList || (white === vars[w] && black === vars[b]));
        if (!original && !generated) custom.push(scope);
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
      if (!slots || gen < 4 || !validGroups(groups, gen) || !REQUIRED_DUAL_VARS.every(k => slots.has(k))) return { error: invalid };
      const value = k => slots.get(k)?.value;
      const engine = value('引擎');
      const mode = value('创作模式');
      const egg = value('彩蛋开关');
      const bubble = value('气泡开关');
      const count = Number(value('生图数量'));
      const climax = slots.has('高潮页数量') ? Number(value('高潮页数量')) : null;
      if (!MODE_MAP.has(mode) || MODE_MAP.get(mode).engine !== engine || (gen < 5 && mode === '单格_杂志') ||
          !['开', '关'].includes(egg) || !['开', '关'].includes(bubble) ||
          !Number.isInteger(count) || count < 1 || count > 30 ||
          (climax !== null && (!Number.isInteger(climax) || climax < 0))) return { error: invalid };
      const mixCount = fields.slice(6).filter(k => slots.has(k)).length;
      if ((gen >= 8 && (mixCount !== 6 || climax === null)) || (gen < 8 && mixCount)) return { error: invalid };
      const state = { gen, engine, mode, bubble, egg, count, climax, activeEntries, totalEntries: entries.length,
        ...(gen >= 8 ? readMix(slots, count, pref) : { mix: null, custom: [] }) };
      state.repairs = syncContainerGatesFromEntry0(gates, state).length;
      return { center, id: center.id, content, slots, gates, state };
    }

    function changeMix(mix, scope, value) {
      const pool = catalogs[scope].map(c => c.id);
      const base = scope + 'Base', list = scope + 'Carriers', ratio = scope + 'Ratio';
      const ids = mix[list];
      if (value === 'base') mix[base] = !mix[base];
      else if (value === 'all' || value === 'reset') {
        mix[base] = true;
        mix[list] = pool;
        if (value === 'reset') mix[ratio] = '4:3';
      } else if (value === 'plain') {
        mix[base] = true;
        mix[list] = [];
      } else if (value === 'carriers') {
        mix[base] = false;
        if (!ids.length) mix[list] = scope === 's' ? ['polaroid', 'magazine', 'postcard'] : ['m_polaroid', 'm_postcard'];
      } else if (pool.includes(value)) {
        mix[list] = ids.includes(value) ? ids.filter(id => id !== value) : [...ids, value];
      } else if (RATIO_TIERS.some(t => t.key === value)) mix[ratio] = value;
      else throw new Error('无法识别该轮换选项。');
      if (!mix[base] && !mix[list].length) throw new Error('至少需保留 1 种画面类型开启，请先选择底图或载体。');
    }

    function plan(target, { kind, value, scope }) {
      const { state, slots, content, center, gates } = target;
      const next = { ...state };
      const patch = {};
      const maxClimax = count => Math.ceil(count / 2);
      const integer = (min, max) => {
        if (!Number.isInteger(value)) throw new Error('请输入整数。');
        return Math.max(min, Math.min(max, value));
      };
      if (kind === 'mode') {
        if (!MODE_MAP.has(value)) throw new Error(invalid);
        if (value === '单格_杂志' && state.gen < 5) throw new Error('当前预设不含杂志条目，请导入并选中「pri双核全体验9」。');
        patch['引擎'] = next.engine = MODE_MAP.get(value).engine;
        patch['创作模式'] = next.mode = value;
      } else if (kind === 'bubble' || kind === 'egg') {
        patch[kind === 'bubble' ? '气泡开关' : '彩蛋开关'] = next[kind] = state[kind] === '开' ? '关' : '开';
      } else if (kind === 'count') {
        patch['生图数量'] = next.count = integer(1, 30);
      } else if (kind === 'climax' && state.engine === '多格' && state.climax !== null) {
        patch['高潮页数量'] = integer(0, maxClimax(state.count));
      } else if (kind === 'mix' && state.mix && ['s', 'm'].includes(scope) && state.mode === engines[scope] + '_轮换') {
        if (state.custom.includes(scope) && value !== 'reset') throw new Error('当前为自定义配方，请先确认恢复默认。');
        next.mix = { ...state.mix };
        changeMix(next.mix, scope, value);
        const vars = buildMixVariablesAndPreview(state.count, next.mix).vars;
        for (const key of mixKeys(scope)) patch[key] = vars[key];
      } else if (kind !== 'repair') throw new Error(invalid);

      if ((kind === 'count' || kind === 'mode') && next.engine === '多格' && state.climax > maxClimax(next.count)) {
        patch['高潮页数量'] = maxClimax(next.count);
      }
      if (next.count !== state.count && state.mix) {
        if (state.custom.length) throw new Error('检测到自定义轮换配比。请先检查对应轮换池，以免覆盖作者的配方。');
        const vars = buildMixVariablesAndPreview(next.count, state.mix).vars;
        // 数量变化只动两条配额说明，名单本身逐字保留。
        for (const s of ['s', 'm']) patch[mixKeys(s)[0]] = vars[mixKeys(s)[0]];
      }
      const updated = replaceValues(content, slots, patch);
      const changes = syncContainerGatesFromEntry0(gates, next);
      if (updated !== content) changes.unshift({ item: center, key: 'content', value: updated });
      return { changes, mix: kind === 'mix' ? next.mix : null };
    }

    return { MODES, SINGLE_MIX_CATALOG, MANGA_MIX_CATALOG, RATIO_TIERS, defaultMixPref,
      buildMixVariablesAndPreview, parseGateMeta, evalGateMeta, detectContainerGen,
      syncContainerGatesFromEntry0, inspect, plan };
  })();
