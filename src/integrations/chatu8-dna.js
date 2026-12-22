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
      if (/^(?:女(?:性|角|生|孩|子|人|士)?|少女|成年女性|f|female|1?girl|woman)(?=$|[\s/|,、;:(\d岁])/i.test(word)) return 1;
      if (/^(?:男(?:性|角|生|孩|子|人|士)?|少年|成年男性|m|male|1?boy|man)(?=$|[\s/|,、;:(\d岁])/i.test(word)) return 2;
      return 0;
    }

    function chineseHair(value) {
      return String(value || '').replace(/粉红/g, '粉').replace(/橘/g, '橙').replace(/乌黑|墨黑/g, '黑')
        .match(/[黑棕褐栗茶金黄白银灰蓝青粉红赤紫绿橙彩]色?(?:中长|及腰|长|短|齐肩)?(?:直|卷|盘|波浪|碎|头)?[发髮]/)?.[0]?.[0] || '';
    }

    function hairMaskOf(value) {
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
      if (/\b(?:medium|shoulder[\s-]+length)(?:[\s-]+hair)?\b/.test(s) || /(?:中长[发髮]|齐肩|及肩|过肩|中[发髮])/.test(s)) return 'medium';
      if (/\b(?:absurdly long|very long|long|waist[\s-]+length|hip[\s-]+length|knee[\s-]+length|floor[\s-]+length)(?:[\s-]+hair)?\b/.test(s) || /(?:黑长直|及腰|及臀|及膝|长直|长卷|披肩长|长[发髮])/.test(s)) return 'long';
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
    function dnaForm(raw) {
      const full = String(raw || '').trim();
      const mark = full.match(/\s*[\[【（(](当前|非当前|永久封印)[\]】）)]$/);
      const stripped = mark ? full.slice(0, mark.index).trim() : full;
      const name = safeKey(stripped) ? stripped : full;
      const parts = name.match(/^(.+?)\s*(?:·(.+)|[（(【\[](.+?)[）)】\]])$/);
      const form = parts ? (parts[2] || parts[3]).trim().replace(/形态$/, '') : '';
      return { name, base: parts ? parts[1] : name, form, status: mark?.[1] || '' };
    }

    function dnaNameIndex(records) {
      const names = new Map(), aliases = new Map(), current = new Map();
      for (const [name, rec] of Object.entries(records || {})) {
        const info = dnaForm(rec['姓名'] || name);
        names.set(name, name);
        if (info.status === '当前') current.set(info.base, name);
        if (info.status === '永久封印') continue;
        for (const alias of dnaAliases(rec)) {
          if (!aliases.has(alias)) aliases.set(alias, name);
          else if (aliases.get(alias) !== name) aliases.set(alias, '');
        }
      }
      for (const [alias, name] of aliases) if (!names.has(alias)) names.set(alias, name);
      for (const [base, name] of current) if (safeKey(base)) names.set(base, name);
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
        const rows = Object.keys(local).filter(n => key !== '__shared__' || !own(globals, n))
          .map(n => dnaForm(local[n]['姓名'] || n));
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

    function mentionedDnaNames(text, dna, names) {
      const found = new Set();
      // 先取完整形态名，防止“甲·夜间”中的“甲”再命中当前形态。
      for (const [name, rec] of Object.entries(dna || {})) {
        const info = dnaForm(rec['姓名'] || name);
        if (info.form && text.includes(name)) {
          if (info.status !== '永久封印') found.add(name);
          text = text.replaceAll(name, ' ');
        }
      }
      for (const [word, name] of names) {
        if (name && text.includes(word) && dnaForm(dna[name]?.['姓名']).status !== '永久封印') found.add(name);
      }
      return found;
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

    function auditionHints(name, role, dna, text = '') {
      const hints = getRoleTraitHints(role, dna);
      if (!name || !text) return hints;
      // 优先取对话头的单人括注，不能从相邻的说话人或台词中借用外貌。
      const header = text.lastIndexOf('{' + name + '}');
      const start = header >= 0 ? header + 1 : text.lastIndexOf(name);
      if (start < 0) return hints;
      const after = text.slice(start + name.length, start + name.length + 84).replace(/^[}】]?\s*[：:]?\s*/, '');
      const note = after.match(/^[（(]([^()（）{}【】\n]{0,80})[）)]/)?.[1];
      const left = text.slice(Math.max(0, start - 20), start).split(/[，。！？；、\n{}【】「」]/).pop();
      const local = note ?? (left + ' ' + after.split(/[，。！？；、\n{}【】「」]/)[0].slice(0, 32));
      const g = local.match(/[男女](?:性|生|孩|人|子|士|角)|少女|少年|\b(?:1?girl|1?boy|female|male)\b/i)?.[0];
      hints.genderMask ||= genderMaskOf(g);
      hints.hairMask ||= hairMaskOf(chineseHair(local)) || (extractCharTraits(local) & HAIR_MASK);
      hints.eyeMask ||= eyeMaskOf(extractChineseEye(local)) || (extractCharTraits(local) & EYE_MASK);
      return hints;
    }

    return {
      HAIR_MASK, EYE_MASK, genderMaskOf, eyeMaskOf, hairLengthOf, resolveRoleHairLength, dnaHasFanworkIp, dnaTraits, getRoleTraitHints,
      dnaForm, dnaNameIndex, readDnaLibrary, readChatu8DnaRecords, mentionedDnaNames, computeCoarseGarmentHash, auditionHints,
    };
  }
