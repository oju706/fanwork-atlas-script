  // ==================== 主线程 / Web Worker 零 DOM 同源扫描纯函数内核 (core/scan-core.js) ====================
  const SCAN_CORE_RE_SKIN = /(泳装|比基尼|水着|私服|便服|常服|校服|制服|花嫁|婚纱|新娘|礼服|晚礼服|万圣|圣诞|新年|春节|正月|情人节|女仆|兔女郎|旗袍|浴衣|和服|睡衣|运动服|体操服|舞台|演出|战斗服|装甲|联动|初始|衣装|一破|二破|三破|满破|灵基|再临|夏装|冬装|秋装|春装|日常|打工|客服|面具|形态|变身|觉醒|律者|幼年|成年|五年后|赛车|偶像|乐队|泳池|温泉|校园|女巫|修女|护士|警服|军服|西装|斗篷|cos|ver\.|lv\.)/i;
  const SCAN_CORE_RE_MIDDOT_TAIL = /(?:装|服|礼|裙|形态|模式|皮肤|祭|版|Ver|\d{4})$/i;
  const SCAN_CORE_RE_HAS_CJK = /[\u4e00-\u9fff\u3040-\u30ff]/;

  const GENERIC_FULLNAME_BLOCK = new Set([
    '流浪者','开拓者','旅行者','漂泊者','指挥官','管理员','制作人','审神者','魔法少女',
    '圣骑士','大魔法师','机器人','女主角','男主角','学生会长','大小姐','骑士团长','黑衣人',
    '神秘人','吸血鬼','堕天使','大天使','美少女','女忍者','小恶魔','召唤师','冒险者',
    '驯兽师','阴阳师','驱魔师','赏金猎人','雇佣兵','暗杀者','狙击手','炼金术士','占星术士',
    '司令官','女高中生','小学生','中学生','大学生','上班族','服务员','调酒师','设计师',
    '漫画家','小说家','科学家','青梅竹马','未婚妻','未婚夫','史莱姆','哥布林','兔女郎',
    '机械人','外星人','超能力者','时空旅者','守墓人','引路人','守门人','观察者','记录者',
    '执行官','审判官','仲裁者','老板娘','服务生','快递员','外卖员','程序员','飞行员',
    '宇航员','潜水员','消防员','救生员','运动员','拳击手','魔术师','占卜师','药剂师',
    '锻造师','工程师','建筑师','摄影师','吉他手','贝斯手','键盘手','小提琴手','钢琴家',
    '大提琴手','指挥家','作曲家','作词家','经纪人','主持人','解说员','训练员','饲养员',
    '甜点师','面包师','咖啡师','茶艺师','花艺师','牧羊人','吟游诗人','死灵法师','狂战士',
    '弓箭手','飞行兵','装甲兵','特种兵','不良少年','不良少女','天然呆','中二病',
  ]);

  function scanCoreCountCjkChars(str) {
    let c = 0;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code >= 0x4e00 && code <= 0x9fff) c++;
    }
    return c;
  }

  function scanCoreEscapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function scanCoreMatchKey(keyword, text, textLower, cs, ww, reCache) {
    if (!keyword) return false;
    if (ww && !SCAN_CORE_RE_HAS_CJK.test(keyword)) {
      const ck = (cs ? '1|' : '0|') + keyword;
      let re = reCache ? reCache.get(ck) : null;
      if (!re) {
        if (reCache && reCache.size > 2048) reCache.clear();
        re = new RegExp(`\\b${scanCoreEscapeRegExp(keyword)}\\b`, cs ? '' : 'i');
        if (reCache) reCache.set(ck, re);
      }
      return re.test(text);
    }
    return cs ? text.includes(keyword) : textLower.includes(keyword.toLowerCase());
  }

  function scanCoreMatchKeyFast(kw, kl, text, textLower, cs, ww, seenBg, seenChars, reCache) {
    if (!kw) return false;
    const low = kl || kw.toLowerCase();
    const klen = low.length;
    if (klen === 1) {
      if (seenChars && !seenChars.has(low)) return false;
    } else if (seenBg) {
      if (!seenBg.has(low.slice(0, 2))) return false;
      if (klen >= 4 && !seenBg.has(low.slice(klen - 2))) return false;
    }
    if (ww && !SCAN_CORE_RE_HAS_CJK.test(kw)) {
      const ck = (cs ? '1|' : '0|') + kw;
      let re = reCache ? reCache.get(ck) : null;
      if (!re) {
        if (reCache && reCache.size > 2048) reCache.clear();
        re = new RegExp(`\\b${scanCoreEscapeRegExp(kw)}\\b`, cs ? '' : 'i');
        if (reCache) reCache.set(ck, re);
      }
      return re.test(text);
    }
    return cs ? text.includes(kw) : textLower.includes(low);
  }

  function scanCoreIsMidDotSkin(name, keys) {
    const midIdx = name.indexOf('·');
    if (midIdx <= 0) return false;
    const midPre = name.slice(0, midIdx).trim();
    const midDotTailS = name.slice(midIdx + 1);
    if (!midDotTailS) return false;
    return Boolean(
      SCAN_CORE_RE_SKIN.test(midDotTailS) ||
      /(?:装|服|礼|裙|形态|模式|皮肤|祭|版|Ver|\d{4})$/i.test(midDotTailS) ||
      (Array.isArray(keys) && keys.includes(midPre) && !keys.includes(name))
    );
  }

  function scanCoreCanScopeSinglePass(name, keys, wtag, scopeCnSet) {
    if (scanCoreIsMidDotSkin(name, keys)) return false;
    const mParen = name.match(/[（(]([^）)]+)[）)]/);
    if (!mParen) return true;
    const parenTag = mParen[1] ? mParen[1].trim().toLowerCase() : '';
    const wtClean = String(wtag || '').replace(/_/g, ' ').toLowerCase();
    return Boolean(
      parenTag &&
      !SCAN_CORE_RE_SKIN.test(parenTag) &&
      ((scopeCnSet && scopeCnSet.has(parenTag)) || (wtClean && parenTag === wtClean))
    );
  }

  function scanCoreEvaluateCandidate(params) {
    const {
      idx, name, keys, keysLower, sec, flags, volName, cid, wtag,
      text, textLower, scopeSet, scopeCnSet, scopeMode, scopeSingle,
      scopeExtraMap, blockedSet, uniqueBaseSet, seenBg, seenChars, reCache,
    } = params;
    const inScope = Boolean(scopeSet && scopeSet.has(wtag));
    if (scopeSet && scopeMode === 'only' && !inScope) return null;
    if (blockedSet && blockedSet.has(cid)) return null;

    const cs = Boolean(flags & 1);
    const ww = Boolean(flags & 2);
    const matchedKeys = [];
    let viaScopeAlias = false;

    if (Array.isArray(keys)) {
      const useFast = Boolean(keysLower && (seenBg || seenChars));
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j];
        const ok = useFast
          ? scanCoreMatchKeyFast(k, keysLower[j] || '', text, textLower, cs, ww, seenBg, seenChars, reCache)
          : scanCoreMatchKey(k, text, textLower, cs, ww, reCache);
        if (ok) matchedKeys.push(k);
      }
    }
    if (scopeExtraMap && inScope) {
      const exArr = scopeExtraMap.get(idx);
      if (exArr) {
        for (let x = 0; x < exArr.length; x++) {
          const ek = exArr[x];
          if (scanCoreMatchKey(ek, text, textLower, cs, ww, reCache)) {
            if (!matchedKeys.includes(ek)) matchedKeys.push(ek);
            viaScopeAlias = true;
          }
        }
      }
    }
    if (matchedKeys.length === 0) return null;

    let viaScopeSingle = false;
    if (Array.isArray(sec) && sec.length > 0) {
      const isBase = name.indexOf('（') === -1 && name.indexOf('(') === -1;
      let secHit = Boolean(
        isBase &&
        uniqueBaseSet &&
        matchedKeys.some((mk) => uniqueBaseSet.has(String(mk).trim().toLowerCase()))
      );
      if (!secHit && scopeSingle && inScope && scanCoreCanScopeSinglePass(name, keys, wtag, scopeCnSet)) {
        secHit = true;
        viaScopeSingle = true;
      }
      if (!secHit) {
        for (let s = 0; s < sec.length; s++) {
          if (scanCoreMatchKey(sec[s], text, textLower, cs, ww, reCache)) {
            secHit = true;
            break;
          }
        }
      }
      if (!secHit) return null;
    }

    return {
      idx,
      cid,
      inScope,
      viaScopeSingle: viaScopeSingle || viaScopeAlias,
      viaScopeAlias,
      name,
      matchedKeys,
      wtag: wtag || '',
      volName: volName || '',
      pinned: false,
    };
  }

  function scanCoreFinalizeHits(hits, getSecByIdx, textLower, smartSkinFilter) {
    if (!hits || hits.length === 0) return [];
    const allKeys = Array.from(
      new Set(hits.flatMap((h) => h.matchedKeys.map((k) => k.toLowerCase())))
    ).sort((a, b) => b.length - a.length);

    const standalone = new Map();
    for (let i = 0; i < allKeys.length; i++) {
      const k = allKeys[i];
      const parents = allKeys.filter((lk) => lk.length > k.length && lk.includes(k));
      if (parents.length === 0) {
        standalone.set(k, true);
        continue;
      }
      let stripped = textLower;
      for (let p = 0; p < parents.length; p++) {
        stripped = stripped.split(parents[p]).join(' ');
      }
      standalone.set(k, stripped.includes(k));
    }

    const filtered = [];
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const validKeys = h.matchedKeys.filter((k) => standalone.get(k.toLowerCase()));
      if (validKeys.length === 0) continue;
      const recSec = getSecByIdx(h.idx) || [];
      const mParen = h.name.match(/[（(]([^）)]+)[）)]/);
      const parenTag = mParen && mParen[1] ? mParen[1].trim().toLowerCase() : '';
      const topWorkSec = new Set(recSec.slice(0, 2).map((s) => String(s).toLowerCase()));
      const isWorkDisambig = Boolean(parenTag && topWorkSec.has(parenTag) && !SCAN_CORE_RE_SKIN.test(parenTag));
      const isSkin = Boolean(mParen && !isWorkDisambig);
      const skinExplicit = Boolean(isSkin && parenTag.length >= 2 && textLower.includes(parenTag));
      let maxKeyLen = 0;
      for (let vk = 0; vk < validKeys.length; vk++) {
        if (validKeys[vk].length > maxKeyLen) maxKeyLen = validKeys[vk].length;
      }
      filtered.push({
        ...h,
        matchedKeys: validKeys,
        isSkin,
        skinExplicit,
        maxKeyLen,
      });
    }

    filtered.sort((a, b) => {
      const pa = a.skinExplicit ? 0 : (!a.isSkin ? 1 : 2);
      const pb = b.skinExplicit ? 0 : (!b.isSkin ? 1 : 2);
      const sa = a.inScope ? 0 : 1;
      const sb = b.inScope ? 0 : 1;
      return sa - sb || pa - pb || b.maxKeyLen - a.maxKeyLen || a.idx - b.idx;
    });

    if (!smartSkinFilter) return filtered;
    const baseKeys = new Set();
    for (let i = 0; i < filtered.length; i++) {
      const h = filtered[i];
      if (!h.isSkin) {
        for (let k = 0; k < h.matchedKeys.length; k++) baseKeys.add(h.matchedKeys[k].toLowerCase());
      }
    }
    return filtered.filter((h) => {
      if (!h.isSkin || h.skinExplicit) return true;
      return !h.matchedKeys.every((k) => baseKeys.has(k.toLowerCase()));
    });
  }
