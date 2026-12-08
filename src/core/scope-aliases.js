  // ==================== 作用域限定简称与公平自动派生 (core/scope-aliases.js) ====================
  const RE_SKIN_PAREN_GLOBAL = /(泳装|比基尼|水着|私服|便服|常服|校服|制服|花嫁|婚纱|新娘|礼服|晚礼服|万圣|圣诞|新年|春节|正月|情人节|女仆|兔女郎|旗袍|浴衣|和服|睡衣|运动服|体操服|舞台|演出|战斗服|装甲|联动|初始|衣装|一破|二破|三破|满破|灵基|再临|夏装|冬装|秋装|春装|日常|打工|客服|面具|形态|变身|觉醒|律者|幼年|成年|五年后|赛车|偶像|乐队|泳池|温泉|校园|女巫|修女|护士|警服|军服|西装|斗篷|cos|ver\.|lv\.)/i;

  // ★ 仅扫/主场模式限定称呼表已完全迁移至云端数据侧（shards/meta.json.gz -> scopeAliases），脚本零硬编码
  function normalizeScopeAliasesMap(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return raw;
  }
  function normalizeScopeAliasesMeta(raw) {
    return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? { ...raw } : null;
  }
  function mergeScopeAliasesMaps(baseMap, incMap) {
    const out = {};
    const apply = (src) => {
      if (!src || typeof src !== 'object' || Array.isArray(src)) return;
      for (const wt of Object.keys(src)) {
        if (wt === '__proto__' || wt === 'constructor' || wt === 'prototype') continue;
        const wm = src[wt];
        if (!wm || typeof wm !== 'object' || Array.isArray(wm)) continue;
        if (!Object.prototype.hasOwnProperty.call(out, wt)) out[wt] = {};
        const dst = out[wt];
        for (const cn of Object.keys(wm)) {
          if (cn === '__proto__' || cn === 'constructor' || cn === 'prototype') continue;
          const val = wm[cn];
          if (Array.isArray(val)) dst[cn] = val.slice();
        }
      }
    };
    apply(baseMap);
    apply(incMap);
    return out;
  }
  const SCOPE_DERIVE_STOP = new Set([
    '老师','学生','少女','少年','公主','王子','骑士','魔王','医生','护士','警官','队长','将军',
    '大人','小姐','先生','前辈','同学','哥哥','姐姐','妹妹','弟弟','母亲','父亲','女儿','儿子',
    '英雄','战士','法师','魔女','修女','女仆','执事','偶像','巫女','神明','天使','恶魔','精灵',
    '博士','船长','舰长','团长','社长','会长','院长','校长','班长','部长','课长','主任','经理',
  ]);
  let scopeExtraCacheKey = '';
  let scopeExtraCacheMap = new Map(); // idx -> string[] (ONLY for records in scopeWorks!)
  function getScopeExtraMap(scopeWorksArr) {
    if (!Array.isArray(scopeWorksArr) || scopeWorksArr.length === 0 || records.length === 0) return new Map();
    const key = `${indexVersion}|${scopeWorksArr.slice().sort().join(',')}`;
    if (key === scopeExtraCacheKey) return scopeExtraCacheMap;
    const scopeSet = new Set(scopeWorksArr);
    const scopeCnSet = new Set(scopeWorksArr.map((w) => ((workByTag.get(w) || {}).cnLabel || '').replace(/（.*?）/g, '').trim().toLowerCase()).filter(Boolean));
    const derivedCounts = new Map();
    const rawDerived = []; // [idx, cand]
    const curatedMap = new Map(); // idx -> Set<string>
    const cjk46Re = /^[\u4e00-\u9fff]{4,6}$/;
    const jpRomajiPartRe = /^(?:[kgsztdnhbpmyrw]?[aiueo]|sh[aiuo]|ch[aiuo]|ts[u]|f[u]|j[aiuo]|ky[auo]|gy[auo]|ny[auo]|hy[auo]|by[auo]|py[auo]|my[auo]|ry[auo]|n(?![aiueoy])|ou|uu)+$/i;
    const enTitleRe = /^(?:queen|king|prince|prinz|admiral|general|captain|lord|lady|saint|st\.|new|north|south|east|west|little|li'l|mini|super|dark|black|white|red|blue|golden|silver|royal|imperial|grand|great|observer|universal|adventure)$/i;

    for (let i = 0; i < records.length; i++) {
      const wt = recordWorkTag[i];
      if (!scopeSet.has(wt)) continue;
      const rec = records[i];
      const name = String(rec[0] || '').trim();
      if (!name) continue;
      const mParen = name.match(/[（(]([^）)]+)[）)]/);
      const parenTag = mParen && mParen[1] ? mParen[1].trim().toLowerCase() : '';
      const wtClean = wt.replace(/_/g, ' ').toLowerCase();
      const isWorkDisambig = Boolean(parenTag && !RE_SKIN_PAREN_GLOBAL.test(parenTag) && (scopeCnSet.has(parenTag) || (wtClean && parenTag === wtClean)));
      if (mParen && !isWorkDisambig) continue; // C-tier skins never get scope extra aliases
      const midIdxEx = name.indexOf('·'); const midPreEx = midIdxEx > 0 ? name.slice(0, midIdxEx).trim() : ''; const midTailEx = midIdxEx > 0 ? name.slice(midIdxEx + 1) : ''; if (midTailEx && (RE_SKIN_PAREN_GLOBAL.test(midTailEx) || /(?:装|服|礼|裙|形态|模式|皮肤|祭|版|Ver|\d{4})$/i.test(midTailEx) || ((rec[1] || []).includes(midPreEx) && !(rec[1] || []).includes(name)))) continue;
      const baseName = mParen ? name.slice(0, mParen.index).trim() : name;
      const existingLower = new Set((rec[1] || []).map((k) => String(k).trim().toLowerCase()));

      // 1) Curated work-specific aliases: 纯数据侧驱动（hasOwn + Array.isArray 防原型链污染与畸形类型）
      const scopeRoot = (packMeta && typeof packMeta.scopeAliases === 'object' && packMeta.scopeAliases !== null) ? packMeta.scopeAliases : null;
      const wtMap = (scopeRoot && Object.prototype.hasOwnProperty.call(scopeRoot, wt) && scopeRoot[wt] && typeof scopeRoot[wt] === 'object') ? scopeRoot[wt] : null;
      const rawCloud = (wtMap && Object.prototype.hasOwnProperty.call(wtMap, baseName)) ? wtMap[baseName] : null;
      const cloudAliases = Array.isArray(rawCloud) ? rawCloud : [];
      if (cloudAliases.length > 0) {
        let s = curatedMap.get(i);
        if (!s) { s = new Set(); curatedMap.set(i, s); }
        for (const al of cloudAliases) {
          if (typeof al !== 'string') continue;
          const t = al.trim();
          if (t.length >= 2 && !existingLower.has(t.toLowerCase())) s.add(t);
        }
      }

      // 2) Auto-derived safe short names (Rule A: middot first name; Rule B: 4-char JP name with '_' in ctag)
      if (baseName.includes('·')) {
        const first = baseName.split('·')[0].trim();
        if (first.length >= 2 && !SCOPE_DERIVE_STOP.has(first) && !existingLower.has(first.toLowerCase())) {
          const fl = first.toLowerCase();
          derivedCounts.set(fl, (derivedCounts.get(fl) || 0) + 1);
          rawDerived.push([i, first]);
        }
      } else if (cjk46Re.test(baseName)) {
        const ctag = String(rec[6] || '');
        const ctagBase = ctag.replace(/_\([^)]+\)/g, '');
        const parts = ctagBase.split('_').filter(Boolean);
        let given = '';
        if (parts.length === 2 && !/(改|二改|三改|级|型|号|装|服|版)$/.test(baseName) && !/[拉莉莎蒂娜菲妮露薇琳]/.test(baseName.slice(-2)) && !enTitleRe.test(parts[0]) && !enTitleRe.test(parts[1]) && jpRomajiPartRe.test(parts[0]) && jpRomajiPartRe.test(parts[1])) {
          if (baseName.length === 4) {
            given = baseName.slice(2);
          } else if (baseName.length === 5) {
            const syl = (w) => (w.toLowerCase().replace(/ou|uu|ei|oo|aa/g, 'a').match(/[aiueo]|n(?![aiueoy])/g) || []).length;
            given = (syl(parts[1]) >= 3 && syl(parts[0]) <= 2) ? baseName.slice(2) : baseName.slice(3);
          } else if (baseName.length === 6) {
            given = baseName.slice(3);
          }
        }
        if (given.length >= 2 && given.length <= 3 && !SCOPE_DERIVE_STOP.has(given) && !existingLower.has(given.toLowerCase())) {
          const gl = given.toLowerCase();
          derivedCounts.set(gl, (derivedCounts.get(gl) || 0) + 1);
          rawDerived.push([i, given]);
        }
      }
    }

    const res = new Map();
    const curatedClaimed = new Set(); // 已由数据侧精编认领的简称（小写），自动派生遇冲突自动退让，确保跨来源0撞车
    for (const [idx, s] of curatedMap.entries()) {
      const arr = Array.from(s);
      res.set(idx, arr);
      for (const a of arr) curatedClaimed.add(a.toLowerCase());
    }
    for (const [idx, cand] of rawDerived) {
      const cl = cand.toLowerCase();
      if (derivedCounts.get(cl) !== 1) continue; // Must be unique within selected scopeWorks!
      if (curatedClaimed.has(cl)) continue; // Avoid cross-source collision with curated scopeAliases!
      let arr = res.get(idx);
      if (!arr) { arr = []; res.set(idx, arr); }
      if (!arr.includes(cand)) arr.push(cand);
    }
    scopeExtraCacheKey = key;
    scopeExtraCacheMap = res;
    return res;
  }

