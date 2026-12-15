/**
 * 同人图鉴 · 独立 Web Worker 后台扫描与检索源码
 * 构建时由 assembler.js / scripts/build.mjs 自动安全内联为 Blob Worker，保持单文件零外部依赖。
 */
'use strict';

let recs = [], wtags = [], cids = [], volNames = [], traitsArr = null;
let namesLower = [], keysLowerArr = [];
let bigramMap = new Map(), charMap = new Map(), uniqueBaseFullNames = new Set();
let scanStamp = new Uint32Array(0), scanEpoch = 0;
const wholeWordReCache = new Map();
const RE_SKIN = /(泳装|比基尼|水着|私服|便服|常服|校服|制服|花嫁|婚纱|新娘|礼服|晚礼服|万圣|圣诞|新年|春节|正月|情人节|女仆|兔女郎|旗袍|浴衣|和服|睡衣|运动服|体操服|舞台|演出|战斗服|装甲|联动|初始|衣装|一破|二破|三破|满破|灵基|再临|夏装|冬装|秋装|春装|日常|打工|客服|面具|形态|变身|觉醒|律者|幼年|成年|五年后|赛车|偶像|乐队|泳池|温泉|校园|女巫|修女|护士|警服|军服|西装|斗篷|cos|ver\.|lv\.)/i;
function escapeRe(s){ return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
const RE_HAS_CJK_W = /[一-鿿぀-ヿ]/;
function matchKeyFast(kw, kl, text, textLower, cs, ww, seenBg, seenChars){
  if(!kw) return false;
  const klen = kl.length;
  if(klen === 1){
    if(seenChars && !seenChars.has(kl)) return false;
  } else if(seenBg){
    if(!seenBg.has(kl.slice(0,2))) return false;
    if(klen >= 4 && !seenBg.has(kl.slice(klen-2))) return false;
  }
  if(ww && !RE_HAS_CJK_W.test(kw)){
    const ck = (cs?'1|':'0|') + kw;
    let re = wholeWordReCache.get(ck);
    if(!re){ if(wholeWordReCache.size>2048) wholeWordReCache.clear(); re = new RegExp('\\b'+escapeRe(kw)+'\\b', cs?'':'i'); wholeWordReCache.set(ck, re); }
    return re.test(text);
  }
  return cs ? text.includes(kw) : textLower.includes(kl);
}
function matchKey(kw, text, textLower, cs, ww){
  if(!kw) return false;
  if(ww && !RE_HAS_CJK_W.test(kw)){
    const ck = (cs?'1|':'0|') + kw;
    let re = wholeWordReCache.get(ck);
    if(!re){ if(wholeWordReCache.size>2048) wholeWordReCache.clear(); re = new RegExp('\\b'+escapeRe(kw)+'\\b', cs?'':'i'); wholeWordReCache.set(ck, re); }
    return re.test(text);
  }
  return cs ? text.includes(kw) : textLower.includes(kw.toLowerCase());
}
function buildWorkerBigram(modeLabel, t0){
  const n = recs.length;
  bigramMap = new Map(); charMap = new Map();
  namesLower = new Array(n); keysLowerArr = new Array(n);
  scanStamp = new Uint32Array(n); scanEpoch = 0;
  const bgFreq = new Map();
  for(let i=0;i<n;i++){
    namesLower[i] = String(recs[i][0] || '').toLowerCase();
    const keys = recs[i][1];
    if(!Array.isArray(keys) || keys.length === 0){ keysLowerArr[i] = []; continue; }
    const kls = new Array(keys.length);
    for(let j=0;j<keys.length;j++){
      const k = keys[j];
      const kl = (typeof k === 'string' && k) ? k.toLowerCase() : '';
      kls[j] = kl;
      const klen = kl.length;
      if(klen >= 2){
        for(let p=0;p<klen-1;p++){
          const bg = kl.slice(p, p+2);
          bgFreq.set(bg, (bgFreq.get(bg) || 0) + 1);
        }
      }
    }
    keysLowerArr[i] = kls;
  }
  for(let i=0;i<n;i++){
    const kls = keysLowerArr[i];
    if(!kls || kls.length === 0) continue;
    let bg0='', bg1='', bg2='', bg3='', bgExtra=null, bgCnt=0;
    let chSeen = null;
    for(let j=0;j<kls.length;j++){
      const kl = kls[j];
      const klen = kl.length;
      if(klen === 0) continue;
      if(klen === 1){
        if(!chSeen) chSeen = new Set();
        if(!chSeen.has(kl)){
          chSeen.add(kl);
          let carr = charMap.get(kl);
          if(!carr){ carr = []; charMap.set(kl, carr); }
          carr.push(i);
        }
      } else {
        let bestBg = kl.slice(0, 2);
        if(klen >= 3){
          let bestF = bgFreq.get(bestBg) || 1;
          for(let p=1;p<klen-1;p++){
            const cand = kl.slice(p, p+2);
            const f = bgFreq.get(cand) || 1;
            if(f < bestF){ bestF = f; bestBg = cand; if(bestF <= 1) break; }
          }
        }
        let dup = (bgCnt>0&&bestBg===bg0)||(bgCnt>1&&bestBg===bg1)||(bgCnt>2&&bestBg===bg2)||(bgCnt>3&&bestBg===bg3)||(bgExtra&&bgExtra.has(bestBg));
        if(!dup){
          if(bgCnt===0)bg0=bestBg; else if(bgCnt===1)bg1=bestBg; else if(bgCnt===2)bg2=bestBg; else if(bgCnt===3)bg3=bestBg; else { if(!bgExtra)bgExtra=new Set(); bgExtra.add(bestBg); }
          bgCnt++;
          let arr = bigramMap.get(bestBg);
          if(!arr){ arr=[]; bigramMap.set(bestBg, arr); }
          arr.push(i);
        }
      }
    }
  }
  self.postMessage({ type: 'ready', mode: modeLabel, ms: Number((performance.now()-t0).toFixed(1)) });
}
self.onmessage = function(ev){
  const msg = ev.data || {};
  if(msg.type === 'initIdb'){
    const t0 = performance.now();
    try {
      if (typeof indexedDB === 'undefined') { self.postMessage({ type: 'needPayload' }); return; }
      const req = indexedDB.open(msg.dbName, msg.dbVer);
      req.onerror = () => self.postMessage({ type: 'needPayload' });
      req.onsuccess = () => {
        const db = req.result;
        try {
          if (!db.objectStoreNames.contains(msg.storeName)) { db.close(); self.postMessage({ type: 'needPayload' }); return; }
          const tx = db.transaction(msg.storeName, 'readonly');
          const store = tx.objectStore(msg.storeName);
          if (msg.sharded && Array.isArray(msg.charShardKeys) && msg.charShardKeys.length > 0) {
            const metaReq = store.get(msg.metaKey || 'meta_pack');
            metaReq.onerror = () => { db.close(); self.postMessage({ type: 'needPayload' }); };
            metaReq.onsuccess = () => {
              let mObj = null;
              try { mObj = typeof metaReq.result === 'string' ? JSON.parse(metaReq.result) : metaReq.result; } catch { mObj = null; }
              if (!mObj || !mObj.sharded || String(mObj.version || '') !== msg.expectedVer || Number(mObj.count || 0) !== msg.expectedLen) {
                db.close();
                self.postMessage({ type: 'needPayload' });
                return;
              }
              const sKeys = msg.charShardKeys;
              const parts = new Array(sKeys.length);
              let left = sKeys.length;
              let fail = false;
              for (let si = 0; si < sKeys.length; si++) {
                const sReq = store.get(sKeys[si]);
                sReq.onerror = () => { if (!fail) { fail = true; db.close(); self.postMessage({ type: 'needPayload' }); } };
                sReq.onsuccess = () => {
                  if (fail) return;
                  try {
                    parts[si] = typeof sReq.result === 'string' ? JSON.parse(sReq.result) : sReq.result;
                  } catch { parts[si] = null; }
                  if (--left <= 0) {
                    db.close();
                    try {
                      let total = 0;
                      for (let p = 0; p < parts.length; p++) {
                        if (!Array.isArray(parts[p])) { self.postMessage({ type: 'needPayload' }); return; }
                        total += parts[p].length;
                      }
                      if (total !== msg.expectedLen) { self.postMessage({ type: 'needPayload' }); return; }
                      recs = new Array(total);
                      let idx = 0;
                      for (let p = 0; p < parts.length; p++) {
                        const arr = parts[p];
                        for (let k = 0; k < arr.length; k++) {
                          const r = arr[k];
                          recs[idx++] = [r[0], r[1], r[2], r[4] || 0, r[5] || 0];
                        }
                      }
                      wtags = msg.wtagsText ? msg.wtagsText.split(String.fromCharCode(10)) : [];
                      cids = msg.cidsText ? msg.cidsText.split(String.fromCharCode(10)) : [];
                      volNames = Array.isArray(mObj.volumes) ? mObj.volumes : (Array.isArray(msg.volNames) ? msg.volNames : []);
                      uniqueBaseFullNames = new Set(msg.uniqueBaseText ? msg.uniqueBaseText.split(String.fromCharCode(10)) : []);
                      buildWorkerBigram('IDB分片直读', t0);
                    } catch { self.postMessage({ type: 'needPayload' }); }
                  }
                };
              }
            };
            return;
          }
          const getReq = store.get(msg.hotKey);
          getReq.onerror = () => { db.close(); self.postMessage({ type: 'needPayload' }); };
          getReq.onsuccess = () => {
            db.close();
            try {
              const raw = getReq.result;
              if (!raw) { self.postMessage({ type: 'needPayload' }); return; }
              const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
              if (!p || !Array.isArray(p.records) || p.records.length !== msg.expectedLen || String(p.version || '') !== msg.expectedVer) {
                self.postMessage({ type: 'needPayload' });
                return;
              }
              const rawRecs = p.records;
              recs = new Array(rawRecs.length);
              for (let i = 0; i < rawRecs.length; i++) {
                const r = rawRecs[i];
                recs[i] = [r[0], r[1], r[2], r[4] || 0, r[5] || 0];
              }
              wtags = msg.wtagsText ? msg.wtagsText.split(String.fromCharCode(10)) : [];
              cids = msg.cidsText ? msg.cidsText.split(String.fromCharCode(10)) : [];
              volNames = Array.isArray(p.volumes) ? p.volumes : [];
              uniqueBaseFullNames = new Set(msg.uniqueBaseText ? msg.uniqueBaseText.split(String.fromCharCode(10)) : []);
              buildWorkerBigram('IDB直读', t0);
            } catch { self.postMessage({ type: 'needPayload' }); }
          };
        } catch { try { db.close(); } catch {} self.postMessage({ type: 'needPayload' }); }
      };
    } catch { self.postMessage({ type: 'needPayload' }); }
    return;
  }
  if(msg.type === 'initBuf'){
    const t0 = performance.now();
    try {
      const d = JSON.parse(new TextDecoder().decode(new Uint8Array(msg.buf)));
      recs = d.recs || []; wtags = d.wtags || []; cids = d.cids || []; volNames = d.volNames || [];
      uniqueBaseFullNames = new Set(d.uniqueBase || []);
      buildWorkerBigram('缓冲零拷贝', t0);
    } catch { self.postMessage({ type: 'needPayload', rawOnly: true }); }
    return;
  }
  if(msg.type === 'init'){
    const t0 = performance.now();
    recs = msg.recs || []; wtags = msg.wtags || []; cids = msg.cids || []; volNames = msg.volNames || [];
    uniqueBaseFullNames = new Set(msg.uniqueBase || []);
    buildWorkerBigram('标准克隆', t0);
    return;
  }
  if(msg.type === 'syncTraits'){
    if(msg.traitsBuf) traitsArr = new Int32Array(msg.traitsBuf);
    return;
  }
  if(msg.type === 'search'){
    const t0 = performance.now();
    const q = String(msg.q || '').trim().toLowerCase();
    const limit = Math.max(1, Number(msg.limit) || 360);
    const gNeed = Number(msg.gNeed) || 0;
    const hNeed = Number(msg.hNeed) || 0;
    const eNeed = Number(msg.eNeed) || 0;
    const hasTrait = Boolean(gNeed || hNeed || eNeed);
    if(!q || recs.length === 0){ self.postMessage({ type: 'searchRes', id: msg.id, indices: [], ms: 0 }); return; }
    const out = [];
    const seen = new Set();
    const matchTraitW = (idx) => {
      if(!hasTrait) return true;
      const m = (traitsArr && idx < traitsArr.length) ? traitsArr[idx] : 0;
      if(gNeed && (m & 3) !== gNeed) return false;
      if(hNeed && (m & hNeed) === 0) return false;
      if(eNeed && (m & eNeed) === 0) return false;
      return true;
    };
    const matchRec = (idx) => {
      if(!matchTraitW(idx)) return false;
      if(namesLower[idx] && namesLower[idx].includes(q)) return true;
      const kls = keysLowerArr[idx];
      if(kls){
        for(let j=0;j<kls.length;j++){ if(kls[j] && kls[j].includes(q)) return true; }
      }
      return false;
    };
    if(q.length >= 2){
      let bestBucket = null;
      for(let p=0;p<q.length-1;p++){
        const b = bigramMap.get(q.slice(p, p+2));
        if(b && (!bestBucket || b.length < bestBucket.length)) bestBucket = b;
      }
      if(bestBucket){
        for(let b=0;b<bestBucket.length && out.length<limit;b++){
          const idx = bestBucket[b];
          if(!seen.has(idx) && matchRec(idx)){ seen.add(idx); out.push(idx); }
        }
      }
    }
    if(out.length < limit){
      for(let i=0;i<recs.length && out.length<limit;i++){
        if(!seen.has(i) && matchRec(i)){ seen.add(i); out.push(i); }
      }
    }
    self.postMessage({ type: 'searchRes', id: msg.id, indices: out, ms: Number((performance.now()-t0).toFixed(2)) });
    return;
  }
  if(msg.type === 'scan'){
    const t0 = performance.now();
    const text = msg.text || '';
    if(!text || recs.length === 0){ self.postMessage({ type:'scanRes', id: msg.id, hits: [], candidates: 0, ms: 0 }); return; }
    const textLower = text.toLowerCase();
    const scopeSet = (msg.scopeWorks && msg.scopeWorks.length > 0) ? new Set(msg.scopeWorks) : null;
    const scopeCnSet = new Set(Array.isArray(msg.scopeWorkCns) ? msg.scopeWorkCns.map(s => String(s).trim().toLowerCase()).filter(Boolean) : []);
    const scopeMode = (msg.scopeMode === 'home_plus_all') ? 'home_plus_all' : 'only';
    const scopeSingle = Boolean(scopeSet && msg.scopeSingleTrigger !== false);
    const scopeExtraMap = (scopeSingle && Array.isArray(msg.scopeExtraEntries) && msg.scopeExtraEntries.length > 0) ? new Map(msg.scopeExtraEntries) : null;
    const blockedSet = (msg.blockedIds && msg.blockedIds.length > 0) ? new Set(msg.blockedIds) : null;
    scanEpoch++; if(scanEpoch >= 0xfffffff0){ scanStamp.fill(0); scanEpoch = 1; }
    const epoch = scanEpoch;
    const candidates = [];
    const seenChars = new Set();
    const seenBg = new Set();
    const tLen = textLower.length;
    for(let i=0;i<tLen;i++){
      const ch = textLower[i];
      if(!seenChars.has(ch)){
        seenChars.add(ch);
        const cb = charMap.get(ch);
        if(cb) for(let b=0;b<cb.length;b++){ const idx=cb[b]; if(scanStamp[idx]!==epoch){ scanStamp[idx]=epoch; candidates.push(idx); } }
      }
      if(i < tLen - 1){
        const bg = textLower.slice(i, i+2);
        if(!seenBg.has(bg)){
          seenBg.add(bg);
          const bucket = bigramMap.get(bg);
          if(bucket) for(let b=0;b<bucket.length;b++){ const idx=bucket[b]; if(scanStamp[idx]!==epoch){ scanStamp[idx]=epoch; candidates.push(idx); } }
        }
      }
    }
    if(scopeExtraMap){
      for(const [eIdx, exArr] of scopeExtraMap.entries()){
        if(scanStamp[eIdx] !== epoch){
          for(let x=0;x<exArr.length;x++){
            if(textLower.includes(String(exArr[x]).toLowerCase())){
              scanStamp[eIdx] = epoch;
              candidates.push(eIdx);
              break;
            }
          }
        }
      }
    }
    const hits = [];
    for(let c=0;c<candidates.length;c++){
      const idx = candidates[c];
      const inScope = Boolean(scopeSet && scopeSet.has(wtags[idx]));
      if(scopeSet && scopeMode === 'only' && !inScope) continue;
      if(blockedSet && blockedSet.has(cids[idx])) continue;
      const r = recs[idx], name = r[0], keys = r[1], sec = r[2], flags = r[3]||0, volIdx = r[4]||0;
      const kls = keysLowerArr[idx] || [];
      const cs = Boolean(flags & 1), ww = Boolean(flags & 2);
      const matchedKeys = [];
      let viaScopeAlias = false;
      for(let j=0;j<keys.length;j++) if(matchKeyFast(keys[j], kls[j] || '', text, textLower, cs, ww, seenBg, seenChars)) matchedKeys.push(keys[j]);
      if(scopeExtraMap && inScope){
        const exArr = scopeExtraMap.get(idx);
        if(exArr){
          for(let x=0;x<exArr.length;x++){
            const ek = exArr[x];
            if(matchKey(ek, text, textLower, cs, ww)){
              if(!matchedKeys.includes(ek)) matchedKeys.push(ek);
              viaScopeAlias = true;
            }
          }
        }
      }
      if(matchedKeys.length === 0) continue;
      let viaScopeSingle = false;
      if(Array.isArray(sec) && sec.length > 0){
        const isBase = name.indexOf('（')===-1 && name.indexOf('(')===-1;
        let secHit = isBase && matchedKeys.some((mk) => uniqueBaseFullNames.has(String(mk).trim().toLowerCase()));
        if(!secHit && scopeSingle && inScope){
          const mParenS = name.match(/[（(]([^）)]+)[）)]/);
          const parenTagS = mParenS && mParenS[1] ? mParenS[1].trim().toLowerCase() : '';
          const wtCleanS = String(wtags[idx] || '').replace(/_/g, ' ').toLowerCase();
          const isWorkDisambigS = Boolean(parenTagS && !RE_SKIN.test(parenTagS) && (scopeCnSet.has(parenTagS) || (wtCleanS && parenTagS === wtCleanS)));
          const midIdxS = name.indexOf('·'); const midPreS = midIdxS > 0 ? name.slice(0, midIdxS).trim() : ''; const midDotTailS = midIdxS > 0 ? name.slice(midIdxS + 1) : ''; const midDotSkinS = Boolean(midDotTailS && (RE_SKIN.test(midDotTailS) || /(?:装|服|礼|裙|形态|模式|皮肤|祭|版|Ver|\d{4})$/i.test(midDotTailS) || (keys.includes(midPreS) && !keys.includes(name))));
          if(!midDotSkinS && (!mParenS || isWorkDisambigS)){ secHit = true; viaScopeSingle = true; }
        }
        if(!secHit){ for(let s=0;s<sec.length;s++){ if(matchKey(sec[s], text, textLower, cs, ww)){ secHit=true; break; } } }
        if(!secHit) continue;
      }
      hits.push({ idx, cid: cids[idx], name, matchedKeys, wtag: wtags[idx]||'', volName: volNames[volIdx]||'', pinned: false, inScope, viaScopeSingle: viaScopeSingle || viaScopeAlias, viaScopeAlias });
    }
    const allKeys = Array.from(new Set(hits.flatMap(h => h.matchedKeys.map(k => k.toLowerCase())))).sort((a,b)=>b.length-a.length);
    const standalone = new Map();
    for(const k of allKeys){
      const parents = allKeys.filter(lk => lk.length > k.length && lk.includes(k));
      if(parents.length === 0){ standalone.set(k, true); continue; }
      let stripped = textLower;
      for(const lp of parents) stripped = stripped.split(lp).join(' ');
      standalone.set(k, stripped.includes(k));
    }
    const filtered = [];
    for(const h of hits){
      const validKeys = h.matchedKeys.filter(k => standalone.get(k.toLowerCase()));
      if(validKeys.length === 0) continue;
      const recSec = recs[h.idx][2] || [];
      const mParen = h.name.match(/[（(]([^）)]+)[）)]/);
      const parenTag = mParen && mParen[1] ? mParen[1].trim().toLowerCase() : '';
      const topWorkSec = new Set(recSec.slice(0,2).map(s => String(s).toLowerCase()));
      const isWorkDisambig = Boolean(parenTag && topWorkSec.has(parenTag) && !RE_SKIN.test(parenTag));
      const isSkin = Boolean(mParen && !isWorkDisambig);
      const skinExplicit = Boolean(isSkin && parenTag.length >= 2 && textLower.includes(parenTag));
      filtered.push({ ...h, matchedKeys: validKeys, isSkin, skinExplicit, maxKeyLen: Math.max(...validKeys.map(k => k.length)) });
    }
    filtered.sort((a,b) => {
      const pa = a.skinExplicit?0:(!a.isSkin?1:2), pb = b.skinExplicit?0:(!b.isSkin?1:2);
      const sa = a.inScope ? 0 : 1, sb = b.inScope ? 0 : 1;
      return sa - sb || pa - pb || b.maxKeyLen - a.maxKeyLen || a.idx - b.idx;
    });
    let out = filtered;
    if(msg.smartSkinFilter){
      const baseKeys = new Set();
      for(const h of filtered) if(!h.isSkin) for(const k of h.matchedKeys) baseKeys.add(k.toLowerCase());
      out = filtered.filter(h => (!h.isSkin || h.skinExplicit) ? true : !h.matchedKeys.every(k => baseKeys.has(k.toLowerCase())));
    }
    self.postMessage({ type: 'scanRes', id: msg.id, hits: out, candidates: candidates.length, ms: Number((performance.now()-t0).toFixed(2)) });
  }
};
