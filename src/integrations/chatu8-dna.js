  // ==================== Chatu8 DNA 只读档案、形态排序与特征提取 ====================
  function createChatu8DnaReader({ own, safeKey, unique, fnv1a32 }) {
    // 位定义与 core/taxonomy.js 共用，低两位分别为女、男。
    const HAIR_MASK = HAIR_BITS.reduce((mask, [bit]) => mask | bit, 0);
    const EYE_MASK = EYE_BITS.reduce((mask, [bit]) => mask | bit, 0);
    const HAIR_CN = ['黑', '棕褐栗茶', '金黄', '白银灰', '蓝青', '粉', '红赤', '紫', '绿', '橙', '彩'];
    const EYE_CN = ['蓝青', '棕褐茶', '红赤绯血', '绿翠碧', '紫堇', '金黄琥', '黑墨', '粉桃玫', '灰银', '橙橘', '异双'];

    function genderMaskOf(value) {
      if (typeof value === 'number') return value & 3;
      const word = String(value || '').normalize('NFKC').trim().replace(/^性别\s*[:=]\s*/, '');
      const tail = '(?=$|[\\s/|,、;:·\\-—~(\\d岁])';
      if (new RegExp(`^(?:(?:成年|青年|中年|老年|年轻|妙龄|年迈|美)?(?:女(?:性|角|生|孩|子|人|士|童)?|少女|妇人|老妇)|萝莉|御姐|f|female|1?girl|woman)${tail}`, 'i').test(word)) return 1;
      if (new RegExp(`^(?:(?:成年|青年|中年|老年|年轻|年迈)?(?:男(?:性|角|生|孩|子|人|士|童)?|少年)|大叔|壮汉|老汉|老翁|m|male|1?boy|man)${tail}`, 'i').test(word)) return 2;
      return 0;
    }

    function chineseHair(value) {
      return String(value || '').replace(/粉红/g, '粉').replace(/橘/g, '橙').replace(/乌黑|墨黑/g, '黑')
        .match(/[黑棕褐栗茶金黄白银灰蓝青粉红赤紫绿橙彩]色?的?(?:中长|及腰|长|短|齐肩|直|卷|盘|波浪|碎|头)*[发髮]|黑长直/)?.[0]?.[0] || '';
    }

    function hairMaskOf(value) {
      if (typeof value === 'number') return value & HAIR_MASK;
      const text = String(value || '').normalize('NFKC').trim().toLowerCase().replace(/粉红/g, '粉').replace(/橘/g, '橙');
      if (!text) return 0;
      let bits = extractCharTraits(text) & HAIR_MASK;
      for (const part of text.split(/[,、/|+;；]/)) {
        const color = part.trim();
        if (/^[a-z _-]+$/.test(color)) bits |= extractCharTraits(color.replace(/^gold$/, 'golden') + ' hair') & HAIR_MASK;
        const cn = chineseHair(color) || color.match(/^(?:浅|深|淡|亮|暗|冰|乌|墨|亚麻)?([黑棕褐栗茶金黄白银灰蓝青粉红赤紫绿橙彩])色?$/)?.[1];
        if (cn) bits |= HAIR_BITS[HAIR_CN.findIndex(chars => chars.includes(cn))][0];
      }
      return bits;
    }

    function extractChineseEye(text) {
      const s = String(text || '');
      const hetero = s.match(/(?:异色瞳|双色瞳|异瞳|阴阳眼)/);
      if (hetero) return hetero[0];
      return s.match(/(?:浅|深|淡|亮|暗|冰|血|鲜|翠|碧|琥珀)?[蓝青棕褐茶红赤绯血绿翠碧紫堇金黄琥黑墨粉桃玫灰银橙橘](?:色|珀)?(?:竖|圆|猫|狐|双)?(?:瞳|眸|眼)/)?.[0] || '';
    }

    function eyeMaskOf(value) {
      if (typeof value === 'number') return value & EYE_MASK;
      const text = String(value || '').trim().toLowerCase();
      if (!text) return 0;
      let bits = extractCharTraits(text) & EYE_MASK;
      for (const part of text.split(/[,，、/|+]/)) {
        const color = part.trim();
        if (!color) continue;
        if (/^(?:heterochromia|异色瞳|双色瞳|异瞳|阴阳眼|异色|双色)$/i.test(color)) {
          bits |= EYE_BITS[10][0];
          continue;
        }
        if (/^[a-z-]+$/.test(color)) bits |= extractCharTraits(color + ' eyes') & EYE_MASK;
        const cn = color.match(/^(?:浅|深|淡|亮|暗|冰|血|鲜)?([蓝青棕褐茶红赤绯血绿翠碧紫堇金黄琥黑墨粉桃玫灰银橙橘])(?:色|珀)?(?:竖|圆|猫|狐|双)?(?:瞳|眸|眼|眼睛)?$/);
        if (cn) {
          const idx = EYE_CN.findIndex(chars => chars.includes(cn[1]));
          if (idx >= 0) bits |= EYE_BITS[idx][0];
        }
      }
      return bits;
    }

    function hairLengthOf(value) {
      const s = String(value || '').normalize('NFKC').toLowerCase().replace(/_/g, ' ');
      if (!s) return '';
      if (/\b(?:very short|short|pixie|buzz|bob)(?:[\s-]+(?:hair|cut))\b/.test(s) || /(?:极短|超短|齐耳|寸头|波波头|短[发髮])/.test(s)) return 'short';
      if (/\b(?:medium|shoulder[\s-]+length)[\s-]+hair\b|^medium$/.test(s) || /(?:中长[发髮]|齐肩|及肩|过肩|中[发髮])/.test(s)) return 'medium';
      if (/\b(?:long|(?:waist|hip|knee|floor)[\s-]+length)[\s-]+hair\b|^long$/.test(s) || /(?:黑长直|及腰|及臀|及膝|长直|长卷|披肩长|长[发髮])/.test(s)) return 'long';
      return '';
    }

    function dnaHairLength(rec) {
      if (!rec || typeof rec !== 'object') return '';
      const head = rec['头部DNA'] || rec['头部dna'] || rec.head_dna || rec.headDNA || '';
      const pickBrace = (src, re) => {
        if (!src) return '';
        if (typeof src === 'object') {
          for (const k of Object.keys(src)) if (re.test(k)) return String(src[k] || '').trim();
          return '';
        }
        return String(src).match(new RegExp(`(?:${re.source})\\s*[:：]?\\s*[{｛]([^}｝]*)`, 'i'))?.[1]?.trim() || '';
      };
      const curStyle = pickBrace(head, /当前发型/);
      if (curStyle && !/^(?:same as initial|同初始|初始|none|无)$/i.test(curStyle)) {
        const curLen = hairLengthOf(curStyle);
        if (curLen) return curLen;
      }
      const mainStyle = pickBrace(head, /主发型|发长/);
      if (mainStyle) {
        const mainLen = hairLengthOf(mainStyle);
        if (mainLen) return mainLen;
      }
      for (const src of [rec['上半身外貌串'], rec.upper_appearance_prompt, rec['外貌特征'], rec['核心DNA'], rec.core_dna, head]) {
        const len = hairLengthOf(src);
        if (len) return len;
      }
      return '';
    }

    function resolveRoleHairLength(role = null, dna = null, text = '') {
      return hairLengthOf(role?.hairHint) || dnaHairLength(dna) || hairLengthOf(text);
    }

    function dnaAliases(rec) {
      if (!rec || typeof rec !== 'object') return [];
      const raw = rec['别称'] || rec['别名'] || rec.aliases || rec.alias || '';
      const list = Array.isArray(raw) ? raw : String(raw).split(/[、,，/；;|｜\n\r\t]+|\s{2,}/);
      return unique(list.map(s => String(s || '').trim()).filter(s => s.length >= 2 && safeKey(s)));
    }

    function dnaHasFanworkIp(rec) {
      if (!rec || typeof rec !== 'object') return false;
      const ip = String(rec['同人标签'] || rec.ip || rec.IP || rec['作品'] || rec['出处'] || '').trim();
      return Boolean(ip && !/^(?:无|没有|原创(?:角色)?|未知|不确定|不详|待定|未知标签|无标签|none|null|nil|oc|n\/?a|-+|—+|\?+|暂无)$/i.test(ip));
    }

    function dnaTraits(rec) {
      if (!rec) return 0;
      const head = rec['头部DNA'] || rec['头部dna'] || rec.head_dna || rec.headDNA || '';
      const core = rec['核心DNA'] || rec.core_dna || '';
      const look = rec['外貌特征'] || rec['体型/外貌'] || rec.appearance || '';
      const upper = rec['上半身外貌串'] || rec.upper_appearance_prompt || '';
      const appearance = [upper, rec['下半身外貌串'], rec['外貌串'], head, core, look, rec['上半身DNA']].filter(Boolean).join(', ');
      const gender = [rec['性别/年龄'], rec['性别／年龄'], rec['性别年龄'], rec['性别'], rec.gender_age, rec.gender, rec.genderHint,
        appearance.match(/\b(1?girl|1?boy|female|male|woman|man)\b/i)?.[1],
        appearance.match(/女性|男性|少女|少年|女孩|男孩|女子|男子/)?.[0]].map(genderMaskOf).find(Boolean) || 0;
      // 新模板的 发色{…}、瞳色{…} 独立取值，不能把发色细节、饰品或历史核心 DNA 混入主色。
      const hair = src => src['发色'] || String(src).match(/发色\s*[:：]?\s*[{｛]([^}｝]*)/)?.[1];
      const eye = src => {
        const pupil = src['特殊瞳孔/巩膜'] || String(src).match(/(?:特殊瞳孔\/巩膜|瞳孔)\s*[:：]?\s*[{｛]([^}｝]*)/)?.[1];
        if (pupil && /heterochromia|异色|双色/i.test(pupil)) return 'heterochromia';
        const val = src['瞳色'] || src['眼色'] || String(src).match(/(?:瞳色|眼色)\s*[:：]?\s*[{｛]([^}｝]*)/)?.[1];
        return val && !/^(?:none|null|无|未知)$/i.test(String(val).trim()) ? val : '';
      };
      const sources = [head, upper, look, core, rec['外貌串'], rec['上半身DNA']].filter(Boolean);
      const hairMask = hairMaskOf(rec['发色'] || rec.hairColor || rec.hair || rec.hairHint) ||
        sources.reduce((bits, src) => bits || hairMaskOf(hair(src)) || hairMaskOf(src), 0);
      const eyeMask = eyeMaskOf(rec['瞳色'] || rec['眼色'] || rec.eyeColor || rec.eyes || rec.eyeHint) ||
        sources.reduce((bits, src) => bits || eyeMaskOf(eye(src)) || eyeMaskOf(extractChineseEye(src)) || eyeMaskOf(src), 0);
      return gender | hairMask | eyeMask;
    }

    function getRoleTraitHints(role = null, dna = null) {
      const trait = dnaTraits(dna);
      return {
        genderMask: genderMaskOf(role?.genderHint) || (trait & 3),
        hairMask: hairMaskOf(role?.hairHint) || (trait & HAIR_MASK),
        eyeMask: eyeMaskOf(role?.eyeHint) || (trait & EYE_MASK),
      };
    }

    // 形态本身独立存档，只有会随剧情切换的状态后缀不参与衣柜主键。
    function dnaForm(raw, declared = '', knownBases = null) {
      const full = String(raw || '').trim();
      const mark = full.match(/\s*[\[【（(](当前|非当前|永久封印)[\]】）)]$/);
      const stripped = mark ? full.slice(0, mark.index).trim() : full;
      const name = safeKey(stripped) ? stripped : full;
      const parts = name.match(/^(.+)\s*(?:·([^·]+)|[（(【\[](.+?)[）)】\]])$/);
      const tail = (parts?.[2] || parts?.[3] || '').trim();
      const known = knownBases || (declared?.has ? declared : null);
      if (parts?.[2] && parts[1].includes('·') && !known?.has(parts[1].trim())) {
        const fi = name.indexOf('·'), fb = name.slice(0, fi).trim(), ff = name.slice(fi + 1).trim();
        if (fb && ff && (declared === true || known?.has(fb))) return { name, base: fb, form: ff, status: mark?.[1] || '' };
      }
      const form = parts && ((parts[2] && (mark && !parts[1].includes('·') || known?.has(parts[1].trim()))) || declared === true || declared === tail || /^(?:日常|默认|普通|常服|白天|夜间|夜晚|战斗|觉醒|幼年|成年|人形|兽形|本体|原初|变身|黑化|睡衣|泳装)$|形态$/.test(tail)) ? tail : '';
      return { name, base: form ? parts[1].trim() : name, form, status: mark?.[1] || '' };
    }

    function dnaForms(records) {
      const entries = Object.entries(records || {}), groups = new Map(), bases = new Set(Object.keys(records || {}));
      for (const [name, rec] of entries) {
        const info = dnaForm(rec['姓名'] || name, true);
        if (info.form && info.status) groups.set(info.base, (groups.get(info.base) || 0) | (info.status === '当前' ? 1 : 2));
      }
      return new Map(entries.map(([name, rec]) => {
        const raw = rec['姓名'] || name;
        const shared = groups.get(dnaForm(raw, true).base) === 3;
        return [name, dnaForm(raw, shared || rec['形态'] || rec.form, bases)];
      }));
    }

    function dnaNameIndex(records) {
      const names = new Map(), aliasToBase = new Map(), current = new Map(), firstUnsealed = new Map();
      for (const [name, info] of dnaForms(records)) {
        const rec = records[name];
        names.set(name, name);
        if (info.status === '当前') current.set(info.base, name);
        if (info.status === '永久封印') continue;
        if (!firstUnsealed.has(info.base)) firstUnsealed.set(info.base, name);
        const first = info.base.split('·')[0];
        for (const alias of [...dnaAliases(rec), ...(first !== info.base && first.length >= 2 && safeKey(first) ? [first] : [])]) {
          if (!aliasToBase.has(alias)) aliasToBase.set(alias, info.base);
          else if (aliasToBase.get(alias) !== info.base) aliasToBase.set(alias, '');
        }
      }
      for (const [base, name] of current) if (safeKey(base)) names.set(base, name);
      for (const [base, name] of firstUnsealed) if (safeKey(base) && !names.has(base)) names.set(base, name);
      for (const [alias, base] of aliasToBase) {
        const target = base && (current.get(base) || firstUnsealed.get(base));
        if (!names.has(alias)) names.set(alias, target || '');
      }
      return names;
    }

    function readDnaLibrary(stCtx = stAdapter.getContext()) {
      try {
        const conf = [stCtx?.extensionSettings, stCtx?.extension_settings, topWin?.extension_settings]
          .map(extensionSettings => findChatu8DnaConfig({ extensionSettings })?.conf)
          .find(c => c?.records && typeof c.records === 'object');
        const bags = conf?.records;
        if (!bags || typeof bags !== 'object') return null;
        const key = computeChatu8DnaCardKey(stCtx, conf);
        const baseKey = computeChatu8DnaCardKey(stCtx, { followMode: 'card' });
        const bag = bags[key] || (key !== '__shared__' && conf.followMode !== 'card' && bags[Chatu8SnsStore.getCurrentChatKey(stCtx)]);
        function collect(entries, onlyGlobal = false) {
          const out = {};
          for (const [k, rec] of Object.entries(entries || {})) {
            if (!rec || typeof rec !== 'object' || Array.isArray(rec) || (onlyGlobal && !rec._global)) continue;
            // 档案库按 entries 的键渲染。切换形态后，旧的姓名字段可能仍带上一次的状态。
            const full = String(Array.isArray(entries) || /^\d+$/.test(k) ? rec['姓名'] || rec.name || k : k).trim();
            const { name, status } = dnaForm(full);
            if (safeKey(name)) out[name] = (status || rec['姓名']) && rec['姓名'] !== full ? { ...rec, 姓名: full } : rec;
          }
          return out;
        }
        const globals = conf.globalOffCards?.[baseKey] && key !== '__shared__' ? {} : collect(bags.__shared__?.entries, true);
        let local = {};
        if (bag) local = collect(bag.entries || bag);
        else if (Array.isArray(bags) || !Object.values(bags).some(v => v?.entries) &&
                 Object.values(bags).some(v => v && ['姓名', '性别/年龄', '性别', 'gender', '发色', 'hairColor', '核心DNA', '头部DNA', '上半身外貌串', '同人标签', '服装DNA', '上半身服装'].some(k => own(v, k)))) {
          local = collect(bags);
        }
        // 对齐 DNA 的 renderList / formGroups。全局栏维持入库顺序，本卡按本名分组，当前形态优先。
        const globalNames = Object.keys(globals);
        const globalGroups = new Set(globalNames.map(n => dnaForm(n).base));
        const rows = [...dnaForms(local).values()].filter(info => key !== '__shared__' || !own(globals, info.name));
        rows.sort((a, b) => Number(globalGroups.has(b.base)) - Number(globalGroups.has(a.base)) ||
          a.base.localeCompare(b.base, 'zh') || Number(b.status === '当前') - Number(a.status === '当前') ||
          Number(!!a.form) - Number(!!b.form) || a.name.localeCompare(b.name, 'zh'));
        const localNames = rows.map(row => row.name);
        return { globals, globalNames, localNames, records: { ...globals, ...local } };
      } catch { return null; }
    }

    function readChatu8DnaRecords(stCtx) {
      return readDnaLibrary(stCtx)?.records ?? null;
    }

    function mentions(text, names) {
      const matches = [];
      for (const [word, name] of names) {
        if (!word) continue;
        let start = text.indexOf(word);
        while (start >= 0) {
          matches.push({ name, start, end:start + word.length });
          start = text.indexOf(word, start + word.length);
        }
      }
      let cursor = 0;
      return matches.sort((left,right) => left.start - right.start || right.end - left.end).filter(item => {
        if (item.start < cursor) return false;
        cursor = item.end;
        return true;
      });
    }

    function mentionedDnaNames(text, dna, names) {
      return new Set(mentions(text, names).map(item => item.name).filter(name => name && dnaForm(dna?.[name]?.['姓名']).status !== '永久封印'));
    }
    const GARMENT_SLOTS = ['上身内层', '上身外层', '下身主层', '连体'];
    function computeCoarseGarmentHash(rec) {
      if (!rec) return '';
      const source = rec['服装DNA'] || rec.clothing_dna || rec.clothing || rec.outfit || rec.garments || rec;
      const parts = [];
      const clean = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
      const add = (key, item) => {
        if (!/^(上身内层|上身外层|下身主层|连体)\d*$/.test(key)) return;
        if (Array.isArray(item)) return item.forEach(sub => add(key, sub));
        const field = name => typeof item === 'string'
          ? item.match(new RegExp('(?:^|[|;；])\\s*' + name + '\\s*[:：]\\s*([^|;；}]*)', 'i'))?.[1]
          : item?.[name];
        const style = clean(field('style')), color = clean(field('color'));
        if (style || color || clean(item) === 'none') parts.push([key, style, color]);
      };
      if (typeof source === 'string') {
        for (const match of source.matchAll(/(上身内层|上身外层|下身主层|连体)(\d*)\s*\{([^}]*)\}/g)) add(match[1] + match[2], match[3]);
      } else if (Array.isArray(source)) {
        for (const item of source) add(item?.slot || item?.name, item);
      } else {
        for (const [key, item] of Object.entries(source)) if (GARMENT_SLOTS.some(k => key.startsWith(k))) add(key, item);
      }
      if (!parts.length && typeof rec === 'object') {
        for (const k of ['上半身服装', '下半身服装', '当前衣着/装扮']) {
          const val = clean(rec[k]);
          if (val) parts.push([k, val, '']);
        }
      }
      return parts.length ? fnv1a32(JSON.stringify(parts.sort())).toString(16).padStart(8, '0') : '';
    }

    function currentCard(ctx = stAdapter.getContext()) {
      if (!ctx || ctx.groupId != null && ctx.groupId !== '' || ctx.selected_group) return {};
      const card = ctx.characters?.[ctx.characterId] || ctx.character;
      const name = String(card?.name || ctx.name2 || '').trim();
      if (!safeKey(name)) return {};
      const text = [card?.description, card?.data?.description, card?.creatorcomment, card?.data?.creator_notes, card?.notes].filter(Boolean).join('\n');
      return { name, text, reference:text.match(/(?:立绘|外貌|脸模|形象)(?:参考|参照|原型)?\s*[:：]\s*([^\n，,。;；]{1,60})/)?.[1]?.trim() || '' };
    }

    function collectDescriptions(text, names) {
      const byName = new Map();
      let subject = '';
      for (const passage of String(text).split(/([「」『』“”"\n])/)) {
        if (/^[「」『』“”"\n]$/.test(passage)) { subject = ''; continue; }
        for (const clause of passage.split(/[。！？；，,;!?]/)) {
          const hits = mentions(clause, names);
          if (!hits.length && subject) {
            if (/^\s*(?:[他她]们|另一|对方|旁边|那位|(?![他她])[\u3400-\u9fff·]{2,6}(?:留着|长着|梳着|有一头|戴着|是个|是一位|身穿))/.test(clause)) subject = '';
            else byName.get(subject).push(clause);
          }
          for (const [pos, item] of hits.entries()) {
            subject = item.name;
            if (!subject) continue;
            if (!byName.has(subject)) byName.set(subject, []);
            const left = clause.slice(pos ? hits[pos-1].end : 0, item.start).split(/(?:和|与|跟|看见|望向|对着|以及|还有)/).pop();
            const right = clause.slice(item.end, hits[pos+1]?.start).split(/(?:和|与|跟|看见|望向|对着|以及|还有)/)[0];
            byName.get(subject).push((!pos || /的\s*$/.test(left) ? left : '') + ' ' + right);
          }
        }
      }
      return byName;
    }

    function traitsOf(raw) {
      const text = String(raw || '').replace(/(?:临时|假装|假发|曾经|原本|看似)[^,，。;；\n]{0,24}/g, '')
        .replace(/(?:并非|不是|不再是|不像|并不|非)(?:(?!而是|实际|却是|[,，。;；\n]).){1,28}/g, ' ');
      const accent = /(?:挑染|发梢|发尾|发尖|一缕|几缕|夹杂|夹着)\s*(?:为|是|呈|染成|的|了|[:：])?\s*((?:浅|深|亮|淡)?[黑棕褐栗茶金黄白银灰蓝青粉红赤紫绿橙彩]色?|[a-z]+)|([黑棕褐栗茶金黄白银灰蓝青粉红赤紫绿橙彩]色?|\b[a-z]+)[\s_]*(?:挑染|发梢|发尾|发尖|streaks?|tips?|highlights?)/gi;
      let accentHairMask = 0;
      const base = text.replace(accent, (all, after, before) => { accentHairMask |= hairMaskOf(after || before); return ' '; });
      const gender = text.match(/少女|少年|[男女](?:性|生|孩|人|子|士|角)|(?<![\u4e00-\u9fff])[男女](?![\u4e00-\u9fff])|\b(?:1?girl|1?boy|female|male|woman|man)\b/i)?.[0];
      const hairMask = hairMaskOf(chineseHair(base)) || (extractCharTraits(base) & HAIR_MASK);
      const info = { genderMask:genderMaskOf(gender), hairMask, accentHairMask,
        eyeMask:eyeMaskOf(extractChineseEye(text)) || (extractCharTraits(text) & EYE_MASK), hairLength:hairLengthOf(text),
        hairStyle:CastingMatch.hairBits(text, true) & ~3, hairTone:CastingMatch.toneOf(base) };
      for (const [field, expression, tag] of [['glasses','眼镜|glasses','glasses'], ['ears','猫耳|猫娘|兽耳|狐耳|兔耳|(?:cat|animal|fox|rabbit)[ _]ears','animal ears'],
        ['headwear','帽子|头饰|headwear|hat','hat'], ['halo','光环|halo','halo'], ['wings','翅膀|双翼|wings','wings'], ['horns','犄角|双角|horns','horns'], ['tail','尾巴|\\btail\\b','tail']]) {
        const match = text.match(new RegExp('(没(?:有)?|不戴|不带|无|摘下|去掉|no |without )?(' + expression + ')', 'i'));
        if (match) {
          info[field] = !match[1];
          info[field+'Tag'] = ({猫耳:'cat ears',猫娘:'cat ears',狐耳:'fox ears',兔耳:'rabbit ears'})[match[2]] || tag;
        }
      }
      if (/渐变|双色发|阴阳发|gradient hair|two.tone hair/i.test(base) && !/主发色|底色/.test(base)) info.ambiguous = true;
      return info;
    }

    function auditionHints(name, role, dna, text = '', context = {}) {
      role ||= {};
      const card = context.card || currentCard();
      const names = context.names || new Map([[name,name]]);
      const parts = (context.descriptions || collectDescriptions(text,names)).get(name) || [];
      const result = { sources:{} };
      function merge(layer, source) {
        for (const [field, value] of Object.entries(layer)) {
          if (own(result.sources, field) || !value && value !== false) continue;
          result[field] = value;
          result.sources[field] = source;
        }
      }
      const manual = getRoleTraitHints(role);
      merge({ ...manual, hairLength:role.hairLengthHint || hairLengthOf(role.hairHint), hairTone:CastingMatch.toneOf(role.hairHint),
        hairStyle:role.hairStyleHint || CastingMatch.hairBits(role.hairHint,true) & ~3, ...role.traitHints }, '手填');
      if (dna) {
        const head = dna['头部DNA'] || dna.head_dna || dna.headDNA || '';
        const headText = typeof head === 'string' ? head : Object.values(head).join(', ');
        const look = [dna['发色'] || dna.hairColor,headText,dna['上半身外貌串'],dna['外貌特征'],dna.appearance,dna['核心DNA']].filter(Boolean).join(', ');
        const style = head['当前发型'] || headText.match(/当前发型\s*[:：]?\s*[{｛]([^}｝]+)/)?.[1];
        const fields = traitsOf(look);
        const explicit = dna['发色'] || dna.hairColor || head['发色'] || headText.match(/发色\s*[:：]?\s*[{｛]([^}｝]+)/)?.[1];
        merge({ ...fields, ...getRoleTraitHints(null,dna), hairMask:hairMaskOf(explicit) || fields.hairMask || (dnaTraits(dna) & HAIR_MASK),
          hairTone:CastingMatch.toneOf(explicit) || fields.hairTone, hairLength:dnaHairLength(dna),
          hairStyle:(CastingMatch.hairBits(style,true) & ~3) || fields.hairStyle }, '当前档案');
      }
      if (card.name === name || names.get(card.name) === name) merge(traitsOf(card.text), '角色卡');
      for (const part of parts.slice().reverse()) merge(traitsOf(part), '正文');
      if (role.ignoreEyes) result.eyeMask = 0;
      if (role.ignoreGender) result.genderMask = 0;
      if (role.ignoreHair) result.hairMask = 0;
      if (role.hairStyleHint === 'ignore') result.hairStyle = 0;
      if (role.hairLengthHint === 'ignore') result.hairLength = '';
      result.locked = Array.isArray(role.lockedTraits) ? role.lockedTraits : [];
      for (const field of ['genderMask','hairMask','eyeMask','hairStyle','accentHairMask']) result[field] ||= 0;
      result.primaryHairBit = result.ambiguous && result.sources.hairMask === result.sources.ambiguous ? 0 : CastingMatch.primary(result.hairMask);
      if (result.primaryHairBit !== 32) result.hairTone = '';
      return result;
    }

    const DNA_DIFF_FIELDS = ['别称', '同人标签', '物种', '性别/年龄', '头部DNA', '上半身DNA', '下半身DNA', '上半身服装', '下半身服装', '当前衣着/装扮'];
    const DNA_OUTFIT_SET = new Set(['上半身服装', '下半身服装', '当前衣着/装扮']);
    function diffDnaLibraryChanges(records, lastSeenTs = {}) {
      const entries = [], latestTsMap = { ...(lastSeenTs || {}) };
      const strVal = v => v == null ? '' : typeof v === 'string' ? v.trim() : JSON.stringify(v);
      for (const [name, rec] of Object.entries(records || {})) {
        const ts = Number(rec?._updated) || 0;
        if (!ts || ts <= (Number(lastSeenTs?.[name]) || 0)) continue;
        latestTsMap[name] = ts;
        const floor = Number.isInteger(rec._floor) ? rec._floor : null;
        const prev = Array.isArray(rec._hist) && rec._hist.length ? rec._hist[0] : null;
        if (!prev) {
          entries.push({ id: `dna:${name}:${ts}`, source: 'dna', category: 'new_role', ts, floor, roleName: name, summary: `DNA 档案库新建了角色「${name}」`, diffs: [] });
          continue;
        }
        const diffs = [];
        for (const f of DNA_DIFF_FIELDS) {
          const b = strVal(prev[f]), a = strVal(rec[f]);
          if (b !== a) diffs.push({ field: f, before: b, after: a });
        }
        if (!diffs.length) continue;
        const allOutfit = diffs.every(d => DNA_OUTFIT_SET.has(d.field));
        entries.push({
          id: `dna:${name}:${ts}`, source: 'dna', category: allOutfit ? 'outfit' : 'dna', ts, floor, roleName: name,
          summary: `DNA 档案库更新了「${name}」：修改了${diffs.map(d => '【' + d.field + '】').join('')}`,
          diffs,
        });
      }
      return { entries, latestTsMap };
    }

    return {
      HAIR_MASK, EYE_MASK, genderMaskOf, hairMaskOf, eyeMaskOf, hairLengthOf, resolveRoleHairLength, dnaHasFanworkIp, dnaTraits, getRoleTraitHints,
      dnaForm, dnaNameIndex, readDnaLibrary, readChatu8DnaRecords, mentionedDnaNames, computeCoarseGarmentHash, auditionHints, currentCard, collectDescriptions,
      diffDnaLibraryChanges,
    };
  }
