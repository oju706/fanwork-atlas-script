  // ==================== 主线程毫秒级精确扫描与触发解析 (core/scanner.js) ====================
  // -------------------- 毫秒级精确匹配（支持按作品限定作用域） --------------------
  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  const RE_HAS_CJK = /[\u4e00-\u9fff\u3040-\u30ff]/;
  function matchSingleKey(keyword, text, textLower, caseSensitive, matchWholeWords) {
    if (!keyword) return false;
    if (matchWholeWords && !RE_HAS_CJK.test(keyword)) {
      const ck = (caseSensitive ? '1|' : '0|') + keyword;
      let re = wholeWordReCache.get(ck);
      if (!re) {
        if (wholeWordReCache.size > 2048) wholeWordReCache.clear();
        re = new RegExp(`\\b${escapeRegExp(keyword)}\\b`, caseSensitive ? '' : 'i');
        wholeWordReCache.set(ck, re);
      }
      return re.test(text);
    }
    return caseSensitive ? text.includes(keyword) : textLower.includes(keyword.toLowerCase());
  }

  function scanTextForOutfits(text) {
    if (!text || outfits.length === 0) return [];
    ensureOutfit2GramIndex();
    const textLower = text.toLowerCase();
    if (outfitScanStamp.length !== outfits.length) {
      outfitScanStamp = new Uint32Array(outfits.length);
    }
    outfitScanEpoch++;
    if (outfitScanEpoch >= 0xfffffff0) {
      outfitScanStamp.fill(0);
      outfitScanEpoch = 1;
    }
    const epoch = outfitScanEpoch;
    const candidates = [];

    for (let s = 0; s < outfitShortList.length; s++) {
      const idx = outfitShortList[s];
      if (idx >= 0 && idx < outfits.length && outfitScanStamp[idx] !== epoch) {
        outfitScanStamp[idx] = epoch;
        candidates.push(idx);
      }
    }

    const seenBg = new Set();
    const len = textLower.length;
    for (let p = 0; p < len - 1; p++) {
      const bg = textLower.slice(p, p + 2);
      if (seenBg.has(bg)) continue;
      seenBg.add(bg);
      const bucket = outfit2Gram.get(bg);
      if (!bucket) continue;
      for (let b = 0; b < bucket.length; b++) {
        const idx = bucket[b];
        if (idx >= 0 && idx < outfits.length && outfitScanStamp[idx] !== epoch) {
          outfitScanStamp[idx] = epoch;
          candidates.push(idx);
        }
      }
    }

    if (candidates.length === 0) return [];
    // 严格按原始下标升序校验，保证与 0..outfits.length-1 全表遍历结果 100% 严格等价
    candidates.sort((a, b) => a - b);

    const hits = [];
    for (let c = 0; c < candidates.length; c++) {
      const i = candidates[c];
      const o = outfits[i];
      if (!Array.isArray(o)) continue;
      const keys = Array.isArray(o[1]) ? o[1] : [];
      const sec = Array.isArray(o[2]) ? o[2] : [];
      const flags = o[4] || 0;
      const cs = Boolean(flags & 1);
      const ww = Boolean(flags & 2);
      const matchedKeys = [];
      for (const k of keys) {
        if (k && matchSingleKey(k, text, textLower, cs, ww)) {
          matchedKeys.push(k);
        }
      }
      if (matchedKeys.length === 0) continue;
      if (sec.length > 0) {
        let secOk = false;
        for (const s of sec) {
          if (s && matchSingleKey(s, text, textLower, false, false)) {
            secOk = true;
            break;
          }
        }
        if (!secOk) continue;
      }
      const oid = outfitIds[i] || computeOutfitId(o);
      hits.push({
        idx: i,
        oid,
        name: o[0],
        matchedKeys,
        wtag: o[5] || '',
        cat: o[6] || '专属服饰',
        workCn: o[7] || o[5] || '',
        pinned: false,
      });
    }
    return hits;
  }

  // RE_SKIN_PAREN_GLOBAL 已提升至顶部作用域

  function describeCharTriggerInfo(idx) {
    const rec = records[idx];
    if (!rec) return null;
    const name = String(rec[0] || '');
    const keys = Array.isArray(rec[1]) ? rec[1].filter(Boolean) : [];
    const sec = Array.isArray(rec[2]) ? rec[2].filter(Boolean) : [];
    const content = String(rec[3] || '');
    const flags = rec[4] || 0;
    const cs = Boolean(flags & 1);
    const ww = Boolean(flags & 2);
    const isBaseChar = !name.includes('（') && !name.includes('(');
    const directPassKeys = isBaseChar
      ? keys.filter((k) => uniqueBaseFullNames.has(String(k).trim().toLowerCase()))
      : [];
    const mParen = name.match(/[（(]([^）)]+)[）)]/);
    const parenTag = mParen && mParen[1] ? mParen[1].trim() : '';
    const topWorkSec = new Set(sec.slice(0, 2).map((s) => String(s).toLowerCase()));
    const isWorkDisambig = Boolean(parenTag && topWorkSec.has(parenTag.toLowerCase()) && !RE_SKIN_PAREN_GLOBAL.test(parenTag));
    const isSkin = Boolean(mParen && !isWorkDisambig);

    let ruleSummary = '';
    if (sec.length === 0) {
      ruleSummary = '无辅助词限制（命中任一主触发词即触发）';
    } else if (directPassKeys.length > 0) {
      ruleSummary = `全名「${directPassKeys.slice(0, 2).join(' / ')}」免辅助词直通；其余简称需同时命中辅助词`;
    } else {
      ruleSummary = '需同时命中：主触发词 + 任一辅助词';
    }
    const wtCur = recordWorkTag[idx] || '';
    const inScopeNow = Boolean(Array.isArray(cfg.scopeWorks) && cfg.scopeWorks.includes(wtCur));
    const midIdxD = name.indexOf('·');
    const midPreD = midIdxD > 0 ? name.slice(0, midIdxD).trim() : '';
    const midTailD = midIdxD > 0 ? name.slice(midIdxD + 1) : '';
    const isMidDotSkin = Boolean(midTailD && (RE_SKIN_PAREN_GLOBAL.test(midTailD) || /(?:装|服|礼|裙|形态|模式|皮肤|祭|版|Ver|\d{4})$/i.test(midTailD) || (keys.includes(midPreD) && !keys.includes(name))));
    const inScopeSingle = Boolean(inScopeNow && cfg.scopeSingleTrigger !== false && !isSkin && !isMidDotSkin);
    const scopeExtraKeys = inScopeSingle ? (getScopeExtraMap(cfg.scopeWorks).get(idx) || []) : [];
    if (inScopeSingle && sec.length > 0) {
      ruleSummary = `已启用${cfg.scopeMode === 'home_plus_all' ? '🏠主场' : '🎯仅扫'}单名直触：本体免辅助词直接触发（原规则：${ruleSummary}）`;
    }
    if (isSkin || isMidDotSkin) {
      ruleSummary += `；皮肤条目（始终保留严格 AND${parenTag ? `，防刷屏开启时需正文点名「${parenTag}」` : ''}）`;
    }
    if (cs || ww) {
      ruleSummary += `；高级限制：${[cs ? '区分大小写' : '', ww ? '整词匹配' : ''].filter(Boolean).join(' + ')}`;
    }
    return {
      idx,
      name,
      keys,
      sec,
      directPassKeys,
      scopeExtraKeys,
      inScopeSingle,
      isSkin: isSkin || isMidDotSkin,
      isWorkDisambig,
      parenTag,
      caseSensitive: cs,
      matchWholeWords: ww,
      content,
      ruleSummary,
    };
  }


  function extractDanbooruCharTag(nameStr, keys, content) {
    const c = String(content || '');
    if (c) {
      // 优先匹配云端分片包标准格式："角色的tag是amiya_(arknights)" / "角色tag：xxx" / "英文Tag: xxx"
      const mShi = c.match(/角色的\s*tag\s*(?:是|为|[:：])\s*([a-z0-9_:\-/!&.'()]+)/i);
      if (mShi && mShi[1]) return mShi[1].trim().replace(/[，。,]+$/, '').toLowerCase();
      const mLine = c.match(/(?:英文|角色)?(?:Tag|tag|标签)\s*(?:是|为|[:：])\s*([a-z0-9_:\-/!&.'() ]{2,80})/);
      if (mLine && mLine[1]) {
        const firstTok = mLine[1].split(/[,，。]/)[0].trim();
        if (firstTok && /[a-z]/i.test(firstTok)) return firstTok.replace(/\s+/g, '_').toLowerCase();
      }
    }
    const s = String(nameStr || '').trim();
    const mName = s.match(/\(([a-z0-9_:\-/!&.]+(?:\s*\([^)]*\))?)\)\s*$/i);
    if (mName && mName[1]) return mName[1].trim().replace(/\s+/g, '_').toLowerCase();
    if (Array.isArray(keys)) {
      for (const k of keys) {
        const ks = String(k || '').trim();
        if (/^[a-z0-9_:\-/!&.'()]+$/i.test(ks) && ks.includes('_')) return ks.toLowerCase();
      }
      for (const k of keys) {
        const ks = String(k || '').trim();
        if (/^[a-z][a-z0-9_\- ]{2,48}$/i.test(ks)) return ks.replace(/\s+/g, '_').toLowerCase();
      }
    }
    return '';
  }

  function buildDanbooruTagUrl(tag) {
    const t = String(tag || '').trim();
    if (!t) return '';
    return `https://danbooru.donmai.us/posts?tags=${encodeURIComponent(t)}`;
  }

  function scanTextForMatches(text) {
    if (!text || records.length === 0) return [];
    ensureMainBigramIndex();
    const __scT0 = performance.now();
    const textLower = text.toLowerCase();
    const scopeSet = cfg.scopeWorks.length > 0 ? new Set(cfg.scopeWorks) : null;
    const scopeCnSet = new Set((cfg.scopeWorks || []).map((w) => ((workByTag.get(w) || {}).cnLabel || '').replace(/（.*?）/g, '').trim().toLowerCase()).filter(Boolean));
    const scopeMode = cfg.scopeMode === 'home_plus_all' ? 'home_plus_all' : 'only';
    const scopeSingle = Boolean(scopeSet && cfg.scopeSingleTrigger !== false);
    const scopeExtraMap = scopeSingle ? getScopeExtraMap(cfg.scopeWorks) : null;
    const blockedSet = cfg.blockedIds.length > 0 ? new Set(cfg.blockedIds) : null;

    if (scanStamp.length !== records.length) scanStamp = new Uint32Array(records.length);
    scanEpoch++;
    if (scanEpoch >= 0xfffffff0) { scanStamp.fill(0); scanEpoch = 1; }
    const epoch = scanEpoch;
    const candidates = [];

    for (let s = 0; s < shortList.length; s++) {
      const idx = shortList[s];
      if (scanStamp[idx] !== epoch) {
        scanStamp[idx] = epoch;
        candidates.push(idx);
      }
    }

    const seenTextBg = new Set();
    const len = textLower.length;
    for (let i = 0; i < len - 1; i++) {
      const bg = textLower.slice(i, i + 2);
      if (seenTextBg.has(bg)) continue;
      seenTextBg.add(bg);
      const bucket = bigramMap.get(bg);
      if (bucket) {
        for (let b = 0; b < bucket.length; b++) {
          const idx = bucket[b];
          if (scanStamp[idx] !== epoch) {
            scanStamp[idx] = epoch;
            candidates.push(idx);
          }
        }
      }
    }

    if (scopeExtraMap && scopeExtraMap.size > 0) {
      for (const [eIdx, exArr] of scopeExtraMap.entries()) {
        if (scanStamp[eIdx] !== epoch) {
          for (let x = 0; x < exArr.length; x++) {
            if (textLower.includes(String(exArr[x]).toLowerCase())) {
              scanStamp[eIdx] = epoch;
              candidates.push(eIdx);
              break;
            }
          }
        }
      }
    }
    perfStats.lastScanCandidates = candidates.length;
    const hits = [];
    for (let c = 0; c < candidates.length; c++) {
      const idx = candidates[c];
      const inScope = Boolean(scopeSet && scopeSet.has(recordWorkTag[idx]));
      if (scopeSet && scopeMode === 'only' && !inScope) continue;
      if (blockedSet && blockedSet.has(recordIds[idx])) continue;

      const rec = records[idx];
      const name = rec[0];
      const keys = rec[1];
      const sec = rec[2];
      const flags = rec[4] || 0;
      const volIdx = rec[5] || 0;
      const cs = Boolean(flags & 1);
      const ww = Boolean(flags & 2);

      const matchedKeys = [];
      let viaScopeAlias = false;
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j];
        if (matchSingleKey(k, text, textLower, cs, ww)) {
          matchedKeys.push(k);
        }
      }
      if (scopeExtraMap && inScope) {
        const exArr = scopeExtraMap.get(idx);
        if (exArr) {
          for (let x = 0; x < exArr.length; x++) {
            const ek = exArr[x];
            if (matchSingleKey(ek, text, textLower, cs, ww)) {
              if (!matchedKeys.includes(ek)) matchedKeys.push(ek);
              viaScopeAlias = true;
            }
          }
        }
      }
      if (matchedKeys.length === 0) continue;

      let viaScopeSingle = false;
      if (Array.isArray(sec) && sec.length > 0) {
        const isBaseChar = !name.includes('（') && !name.includes('(');
        let secHit = isBaseChar && matchedKeys.some((mk) => uniqueBaseFullNames.has(String(mk).trim().toLowerCase()));
        if (!secHit && scopeSingle && inScope) {
          const mParenS = name.match(/[（(]([^）)]+)[）)]/);
          const parenTagS = mParenS && mParenS[1] ? mParenS[1].trim().toLowerCase() : '';
          const wtCleanS = String(recordWorkTag[idx] || '').replace(/_/g, ' ').toLowerCase();
          const isWorkDisambigS = Boolean(parenTagS && !RE_SKIN_PAREN_GLOBAL.test(parenTagS) && (scopeCnSet.has(parenTagS) || (wtCleanS && parenTagS === wtCleanS)));
          const midIdxS = name.indexOf('·'); const midPreS = midIdxS > 0 ? name.slice(0, midIdxS).trim() : ''; const midDotTailS = midIdxS > 0 ? name.slice(midIdxS + 1) : ''; const midDotSkinS = Boolean(midDotTailS && (RE_SKIN_PAREN_GLOBAL.test(midDotTailS) || /(?:装|服|礼|裙|形态|模式|皮肤|祭|版|Ver|\d{4})$/i.test(midDotTailS) || (keys.includes(midPreS) && !keys.includes(name))));
          if (!midDotSkinS && (!mParenS || isWorkDisambigS)) { secHit = true; viaScopeSingle = true; }
        }
        if (!secHit) {
          for (let s = 0; s < sec.length; s++) {
            if (matchSingleKey(sec[s], text, textLower, cs, ww)) {
              secHit = true;
              break;
            }
          }
        }
        if (!secHit) continue;
      }

      hits.push({
        idx,
        cid: recordIds[idx],
        inScope,
        viaScopeSingle: viaScopeSingle || viaScopeAlias,
        viaScopeAlias,
        name,
        matchedKeys,
        wtag: recordWorkTag[idx] || '',
        volName: (packMeta && packMeta.volumes[volIdx]) || '',
        pinned: false,
      });
    }

    // 1) 长词吞噬短子串去重
    const allMatchedKeys = Array.from(
      new Set(hits.flatMap((h) => h.matchedKeys.map((k) => k.toLowerCase())))
    ).sort((a, b) => b.length - a.length);

    const keyHasStandaloneOccurrence = new Map();
    for (const k of allMatchedKeys) {
      const longerParents = allMatchedKeys.filter((lk) => lk.length > k.length && lk.includes(k));
      if (longerParents.length === 0) {
        keyHasStandaloneOccurrence.set(k, true);
        continue;
      }
      let stripped = textLower;
      for (const lp of longerParents) {
        stripped = stripped.split(lp).join(' ');
      }
      keyHasStandaloneOccurrence.set(k, stripped.includes(k));
    }

    const filteredHits = [];
    for (const h of hits) {
      const validKeys = h.matchedKeys.filter((k) => keyHasStandaloneOccurrence.get(k.toLowerCase()));
      if (validKeys.length === 0) continue;
      const recSec = (records[h.idx] && records[h.idx][2]) || [];
      const secLowerSet = new Set(recSec.map((s) => String(s).toLowerCase()));
      const mParen = h.name.match(/[（(]([^）)]+)[）)]/);
      const parenTag = mParen && mParen[1] ? mParen[1].trim().toLowerCase() : '';
      const topWorkSec = new Set(recSec.slice(0, 2).map((s) => String(s).toLowerCase()));
      const isWorkDisambig = Boolean(parenTag && topWorkSec.has(parenTag) && !RE_SKIN_PAREN_GLOBAL.test(parenTag));
      const isSkin = Boolean(mParen && !isWorkDisambig);
      let skinExplicit = false;
      if (isSkin && parenTag.length >= 2 && textLower.includes(parenTag)) {
        skinExplicit = true;
      }
      filteredHits.push({
        ...h,
        matchedKeys: validKeys,
        isSkin,
        skinExplicit,
        maxKeyLen: Math.max(...validKeys.map((k) => k.length)),
      });
    }

    filteredHits.sort((a, b) => {
      const pa = a.skinExplicit ? 0 : (!a.isSkin ? 1 : 2);
      const pb = b.skinExplicit ? 0 : (!b.isSkin ? 1 : 2);
      const sa = a.inScope ? 0 : 1, sb = b.inScope ? 0 : 1;
      return sa - sb || pa - pb || b.maxKeyLen - a.maxKeyLen || a.idx - b.idx;
    });

    if (cfg.smartSkinFilter) {
      const baseMatchedPrimary = new Set();
      for (const h of filteredHits) {
        if (!h.isSkin) {
          for (const k of h.matchedKeys) baseMatchedPrimary.add(k.toLowerCase());
        }
      }
      const smartOut = filteredHits.filter((h) => {
        if (!h.isSkin || h.skinExplicit) return true;
        return !h.matchedKeys.every((k) => baseMatchedPrimary.has(k.toLowerCase()));
      });
      perfStats.lastScanMs = Number((performance.now() - __scT0).toFixed(2));
      return smartOut;
    }

    perfStats.lastScanMs = Number((performance.now() - __scT0).toFixed(2));
    return filteredHits;
  }

  function scanBlockedHitsInText(text) {
    if (!text || !Array.isArray(cfg.blockedIds) || cfg.blockedIds.length === 0 || records.length === 0) return [];
    const textLower = text.toLowerCase();
    const out = [];
    for (const bid of cfg.blockedIds) {
      const idx = idToIdx.get(bid);
      if (idx === undefined || idx < 0 || idx >= records.length) continue;
      const rec = records[idx];
      const name = rec[0];
      const keys = rec[1] || [];
      const sec = rec[2] || [];
      const flags = rec[4] || 0;
      const cs = Boolean(flags & 1);
      const ww = Boolean(flags & 2);
      const matchedKeys = [];
      for (let j = 0; j < keys.length; j++) {
        if (matchSingleKey(keys[j], text, textLower, cs, ww)) matchedKeys.push(keys[j]);
      }
      if (matchedKeys.length === 0) continue;
      if (Array.isArray(sec) && sec.length > 0) {
        const isBaseChar = !name.includes('（') && !name.includes('(');
        let secHit = isBaseChar && matchedKeys.some((mk) => uniqueBaseFullNames.has(String(mk).trim().toLowerCase()));
        if (!secHit) {
          for (let s = 0; s < sec.length; s++) {
            if (matchSingleKey(sec[s], text, textLower, cs, ww)) { secHit = true; break; }
          }
        }
        if (!secHit) continue;
      }
      out.push({ cid: bid, idx, name, matchedKeys });
    }
    return out;
  }

  function snapshotBatchUndo(desc) {
    lastBatchUndo = {
      pinnedIds: [...(cfg.pinnedIds || [])],
      blockedIds: [...(cfg.blockedIds || [])],
      desc: desc || '上次操作',
    };
  }

