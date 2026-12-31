  // ==================== 7 部位素体、多衣架 3 段存储与 40 楼三态快照引擎 (director/wardrobe-snapshots.js) ====================
  const WardrobeSnapshots = (() => {
    const HANGER_LIMIT = 28, FLOOR_SNAPSHOT_LIMIT = 40;
    const PROTECTED_HANGERS = new Set(['base', 'lingerie_peek', 'erotic']);
    const LOOK_NOISE_RE = /\b(?:oval face|small nose|full lips|silky hair)\b/gi;
    const CAMERA_NOISE_RE = /\b(?:close[- ]up|extreme close[- ]up|medium shot|cowboy shot|full shot|wide shot|long shot|establishing shot|from above|from below|from behind|from side|high angle|low angle|slight high angle|slight low angle|dutch angle|pov|first-person view|depth of field|bokeh|portrait|upper body|lower body|full body|head out of frame|cropped)\b/gi;

    function fnv1aHex8(text) {
      let h = 0x811c9dc5;
      const s = String(text || '');
      for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
      return (h >>> 0).toString(16).padStart(8, '0');
    }

    function cleanLookAtom(raw) {
      const c = String(raw || '').replace(/[{}｛｝\r\n]+/g, ' ').replace(LOOK_NOISE_RE, ' ')
        .replace(/\s*,\s*(?:,|\s)*/g, ', ').replace(/^[\s,;；]+|[\s,;；]+$/g, '').replace(/\s+/g, ' ').trim();
      return /^(?:none|null|无|-)$/i.test(c) ? '' : c;
    }

    function parseSevenPartLook(raw, floorId = 0, source = 'auto_grounded') {
      if (!raw) return null;
      if (typeof raw === 'object' && !Array.isArray(raw)) {
        const legacyBody = raw.body && !raw.upperBody ? cleanLookAtom(raw.body) : '';
        const lp = {
          hairColor: cleanLookAtom(raw.hairColor), hairStyle: cleanLookAtom(raw.hairStyle),
          eyes: cleanLookAtom(raw.eyes), faceBone: cleanLookAtom(raw.faceBone), faceMarks: cleanLookAtom(raw.faceMarks),
          upperBody: cleanLookAtom(raw.upperBody || legacyBody),
          lowerBody: raw.body && !raw.upperBody ? '' : cleanLookAtom(raw.lowerBody),
          source: String(raw.source || source || 'auto_grounded'),
          updatedFloorId: Number.isInteger(raw.updatedFloorId) ? raw.updatedFloorId : (Number.isInteger(floorId) ? floorId : 0),
        };
        return (lp.hairColor || lp.upperBody || lp.hairStyle || lp.eyes) ? lp : null;
      }
      const segs = String(raw).split(/[;；]/);
      if (segs.length < 6) return null;
      const [hairColor, hairStyle, eyes, faceBone, faceMarks, upperBody] = segs.slice(0, 6).map(cleanLookAtom);
      const lowerBody = segs.length >= 7 ? cleanLookAtom(segs.slice(6).join(', ')) : '';
      if (!hairColor || !upperBody) return null;
      return { hairColor, hairStyle, eyes, faceBone, faceMarks, upperBody, lowerBody, source, updatedFloorId: Number.isInteger(floorId) && floorId >= 0 ? floorId : 0 };
    }

    function parseThreePartOutfit(raw, meta = {}) {
      if (!raw) return null;
      const pickTag = (src, fallback) => {
        const subType = WardrobeThemes.normalizeSubType(src?.subType ?? fallback?.subType);
        const primaryColor = String(src?.primaryColor ?? fallback?.primaryColor ?? '').trim().slice(0, 14);
        const secondaryColor = String(src?.secondaryColor ?? fallback?.secondaryColor ?? '').trim().slice(0, 14);
        const paletteVer = Number(src?.paletteVer ?? fallback?.paletteVer) || 0;
        return {
          ...(subType ? { subType } : {}),
          ...(primaryColor ? { primaryColor } : {}),
          ...(secondaryColor ? { secondaryColor } : {}),
          ...(paletteVer ? { paletteVer } : {}),
        };
      };
      if (typeof raw === 'object' && !Array.isArray(raw)) {
        const cl = v => String(v || '').replace(/[\r\n]+/g, ' ').trim();
        const upper = cl(raw.upper), lower = cl(raw.lower), details = cl(raw.details);
        if (!upper && !lower && !details && !raw.dirty) return null;
        return {
          upper, lower, details,
          ...(raw.dnaHash || meta.dnaHash ? { dnaHash: String(raw.dnaHash || meta.dnaHash) } : {}),
          ...(raw.source || meta.source ? { source: String(raw.source || meta.source) } : {}),
          ...pickTag(raw, meta),
          dirty: Boolean(raw.dirty ?? meta.dirty),
          usedAt: Number(raw.usedAt || meta.usedAt || Date.now()),
        };
      }
      const s = String(raw).replace(/[\r\n]+/g, ' ').trim();
      if (!s) return null;
      const segs = s.split(/\s*[;；]\s*/);
      return {
        upper: (segs[0] || '').trim(),
        lower: (segs[1] || '').trim(),
        details: segs.length > 2 ? segs.slice(2).join(', ').trim() : '',
        ...(meta.dnaHash ? { dnaHash: String(meta.dnaHash) } : {}),
        ...(meta.source ? { source: String(meta.source) } : {}),
        ...pickTag(null, meta),
        dirty: Boolean(meta.dirty),
        usedAt: Number(meta.usedAt || Date.now()),
      };
    }

    function formatThreePartOutfit(hanger) {
      if (!hanger || typeof hanger !== 'object') return '';
      const { upper = '', lower = '', details = '' } = hanger;
      if (!lower && !details) return String(upper || '').trim();
      return [upper, lower, details].map(x => String(x || '').trim()).join('; ').replace(/(?:;\s*)+$/, '').trim();
    }

    function computeLocalBaseHash(base) {
      return base && (base.upper || base.lower || base.details)
        ? fnv1aHex8(JSON.stringify([base.upper || '', base.lower || '', base.details || ''])) : '';
    }

    function pruneRoleHangers(hangers = {}, activeKey = '') {
      const out = {};
      for (const [rk, val] of Object.entries(hangers || {})) {
        const k = WardrobeThemes.normalizeHangerKey(rk);
        const p = k && val && parseThreePartOutfit(val);
        if (p) out[k] = p;
      }
      const keys = Object.keys(out);
      if (keys.length <= HANGER_LIMIT) return out;
      const act = WardrobeThemes.normalizeHangerKey(activeKey);
      const evict = keys.filter(k => !PROTECTED_HANGERS.has(k) && k !== act).sort((a, b) => (out[a].usedAt || 0) - (out[b].usedAt || 0));
      while (Object.keys(out).length > HANGER_LIMIT && evict.length) delete out[evict.shift()];
      return out;
    }

    function syncLegacyPromptsFromHangers(role) {
      if (!role || typeof role !== 'object') return role;
      const h = role.hangers || {};
      if (h.base) { role.basePrompt = formatThreePartOutfit(h.base); role.baseDirty = Boolean(h.base.dirty); }
      if (h.erotic) {
        role.eroticPrompt = formatThreePartOutfit(h.erotic);
        role.eroticDirty = Boolean(h.erotic.dirty);
        if (h.erotic.dnaHash) role.eroticBaseHash = h.erotic.dnaHash;
      }
      if (h['theme:swimsuit']) {
        role.swimsuitPrompt = formatThreePartOutfit(h['theme:swimsuit']);
        role.swimsuitDirty = Boolean(h['theme:swimsuit'].dirty);
      }
      return role;
    }

    function migrateLegacyRole(role = {}) {
      const hangers = {};
      for (const [k, v] of Object.entries(role.hangers || {})) {
        const nk = WardrobeThemes.normalizeHangerKey(k);
        const p = nk && parseThreePartOutfit(v);
        if (p) hangers[nk] = p;
      }
      // 当调用方传入覆盖式的 basePrompt / eroticPrompt / swimsuitPrompt 时优先同步进对应衣架
      for (const [hk, pf, df, hf] of [['base', 'basePrompt', 'baseDirty', ''], ['erotic', 'eroticPrompt', 'eroticDirty', 'eroticBaseHash'], ['theme:swimsuit', 'swimsuitPrompt', 'swimsuitDirty', '']]) {
        const pv = role[pf];
        if (pv && (!hangers[hk] || (!role._v692Migrated && formatThreePartOutfit(hangers[hk]) !== pv))) {
          const p = parseThreePartOutfit(pv, { dirty: role[df], dnaHash: hf ? role[hf] : undefined });
          if (p) hangers[hk] = p;
        }
      }
      role.hangers = pruneRoleHangers(hangers, role.outfitOverride);
      role.lookParts = role.lookParts ? parseSevenPartLook(role.lookParts, role.lookParts.updatedFloorId || 0, role.lookParts.source || 'auto_grounded') : null;
      role.keepOcEyes = role.keepOcEyes === true;
      if (role._v692Migrated && !role._v6119HairMigrated && !role.keepOcTouched && role.keepOcHairStyle === false) {
        role.keepOcHairStyle = true;
      }
      role.keepOcHairStyle = role.keepOcHairStyle !== false;
      role._v6119HairMigrated = true;
      role.keepOcHairColor = role.keepOcHairColor === true;
      role.storyDnaHash = String(role.storyDnaHash || role.eroticBaseHash || computeLocalBaseHash(role.hangers.base) || '');
      role.diyPrimaryColor = WardrobeThemes.sanitizeColorVal(role.diyPrimaryColor);
      role.diySecondaryColor = WardrobeThemes.sanitizeColorVal(role.diySecondaryColor);
      const rawSubs = role.diySubTypes && typeof role.diySubTypes === 'object' ? role.diySubTypes : {};
      const cleanSubs = {};
      for (const [sk, sv] of Object.entries(rawSubs)) {
        const nk = WardrobeThemes.normalizeHangerKey(sk), nc = WardrobeThemes.normalizeSubType(sv);
        if (nk && nc) cleanSubs[nk] = nc;
      }
      role.diySubTypes = cleanSubs;
      role.lastPropPrompt = typeof role.lastPropPrompt === 'string' ? role.lastPropPrompt : '';
      role.lastPropFloorId = Number.isInteger(role.lastPropFloorId) ? role.lastPropFloorId : -1;
      role.weaponEquipment = typeof role.weaponEquipment === 'string' ? role.weaponEquipment : '';
      role.baseWeaponEquipment = typeof role.baseWeaponEquipment === 'string' ? role.baseWeaponEquipment : '';
      role._v692Migrated = true;
      return syncLegacyPromptsFromHangers(role);
    }

    function trimEnglishWords(text, maxWords) {
      const c = String(text || '').replace(/[\r\n|<>]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!c) return '';
      const w = c.split(/\s+/);
      return (w.length <= maxWords ? c : w.slice(0, maxWords).join(' ')).replace(/[,;；]+$/, '').trim();
    }

    function cleanPropPrompt(raw) {
      const s = String(raw || '').trim();
      return (!s || /^(?:none|null|无|-)$/i.test(s)) ? 'none' : (trimEnglishWords(s, 15) || 'none');
    }

    function cleanEquipPrompt(raw) {
      const s = String(raw || '').replace(/[\r\n<>]+/g, ' ').replace(/\s+/g, ' ').trim();
      return (!s || /^(?:none|null|无|-)$/i.test(s)) ? 'none' : [...s].slice(0, 480).join('').trim();
    }

    function cleanScenePrompt(raw) {
      const s = String(raw || '').replace(CAMERA_NOISE_RE, ' ').replace(/\s*,\s*(?:,|\s)*/g, ', ').replace(/^[\s,;；]+|[\s,;；]+$/g, '').replace(/\s+/g, ' ').trim();
      return (!s || /^(?:none|null|无|-)$/i.test(s)) ? '' : trimEnglishWords(s, 20);
    }

    function normalizeFloorSnapshots(raw = {}) {
      const out = {};
      if (!raw || typeof raw !== 'object') return out;
      for (const [fid, snap] of Object.entries(raw).filter(([k, v]) => /^\d+$/.test(k) && v && typeof v === 'object').sort((a, b) => Number(a[0]) - Number(b[0])).slice(-FLOOR_SNAPSHOT_LIMIT)) {
        const roles = {};
        for (const [rName, rSnap] of Object.entries(snap.roles || {})) {
          if (!rSnap || typeof rSnap !== 'object' || Object.hasOwn(Object.prototype, rName)) continue;
          const activeHangerKey = WardrobeThemes.normalizeHangerKey(rSnap.activeHangerKey || rSnap.hangerKey) || 'base';
          const outfits = {};
          for (const [key, value] of Object.entries({ ...(rSnap.outfit ? { [activeHangerKey]: rSnap.outfit } : {}), ...rSnap.outfits })) {
            const hk = WardrobeThemes.normalizeHangerKey(key), h = hk && parseThreePartOutfit(value);
            if (!h) continue;
            const { upper, lower, details, subType, primaryColor, secondaryColor, source, dnaHash } = h;
            outfits[hk] = { upper, lower, details, ...(subType && { subType }), ...(primaryColor && { primaryColor }), ...(secondaryColor && { secondaryColor }), ...(hk === 'base' && source && { source }), ...(hk === 'base' && dnaHash && { dnaHash }) };
          }
          roles[rName] = {
            activeHangerKey, outfits, intentRev: Number(rSnap.intentRev) || 0, formName: String(rSnap.formName || ''),
            ...(typeof rSnap.propPrompt === 'string' ? { propPrompt: rSnap.propPrompt } : {}),
            ...(typeof rSnap.equipPrompt === 'string' ? { equipPrompt: rSnap.equipPrompt } : {}),
          };
        }
        out[fid] = {
          floorId: Number(fid), sourceFloorId: snap.sourceFloorId ?? Number(fid), swipeId: snap.swipeId ?? null,
          messageFingerprint: String(snap.messageFingerprint || ''), branchFingerprint: String(snap.branchFingerprint || ''),
          ts: Number(snap.ts || Date.now()), activeDnaForms: { ...snap.activeDnaForms }, roles,
          ...(snap.scene || snap.sceneCleared ? { scene: String(snap.scene || ''), sceneCleared: !!snap.sceneCleared,
            confirmedFloorId: snap.confirmedFloorId ?? Number(fid) } : {}),
        };
      }
      return out;
    }

    function findNearestSnapshotAtOrBefore(snaps, targetFloorId) {
      if (!snaps || !Number.isInteger(targetFloorId) || targetFloorId < 0) return null;
      if (snaps[String(targetFloorId)]) return { floorId: targetFloorId, exact: true, snapshot: snaps[String(targetFloorId)] };
      let best = -1;
      for (const k of Object.keys(snaps)) { const n = Number(k); if (Number.isInteger(n) && n <= targetFloorId && n > best) best = n; }
      return best >= 0 ? { floorId: best, exact: false, snapshot: snaps[String(best)] } : null;
    }

    function buildStandaloneLookPrompt(role, hasLockedSkin = false) {
      const lp = role?.lookParts;
      if (!lp) return '';
      const cl = s => String(s || '').replace(/[{};；\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
      const w12 = s => { const c = cl(s); return !c ? '' : /^\d+(?:\.\d+)?::/.test(c) ? c : `1.2::${c}::`; };
      if (!hasLockedSkin) return [lp.hairColor, lp.hairStyle, lp.eyes, lp.faceBone, lp.faceMarks, lp.upperBody, lp.lowerBody].map(cl).filter(Boolean).join(', ');
      const kept = [];
      if (role.keepOcHairColor && lp.hairColor) kept.push(w12(lp.hairColor));
      if (role.keepOcHairStyle !== false && lp.hairStyle) kept.push(cl(lp.hairStyle));
      if (role.keepOcEyes && lp.eyes) kept.push(w12(lp.eyes));
      for (const p of [lp.faceMarks, lp.upperBody, lp.lowerBody]) if (p) kept.push(cl(p));
      return kept.filter(Boolean).join(', ');
    }

    function messageBody(text, keepLines = false) {
      return cleanTavernText(String(text || '')
        .replace(/(?:<font\b[^>]*>\[[^\]]*\]<\/font>\s*)?(?:<Tag_think>[\s\S]*?<\/Tag_think>\s*)?<(images?)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
        .replace(/image###[\s\S]*?###/gi, '')).replace(keepLines ? /[^\S\n]+/g : /\s+/g, '');
    }

    function isValidAi(m) {
      return !!m && !m.is_system && !m.is_user && !m.is_hidden && m.role !== 'user' && m.role !== 'system' &&
        typeof m.mes === 'string' && !!m.mes.trim() && m.mes.trim() !== '...';
    }

    function detectLatestAiFloorId(ctx = stAdapter.getContext()) {
      const chat = ctx?.chat;
      if (Array.isArray(chat)) for (let i = chat.length - 1; i >= 0; i--) if (isValidAi(chat[i])) return i;
      return null;
    }

    const msgMetaCache = new WeakMap();
    let lastTl = null;
    function inspectMessage(m) {
      const swipeId = m.swipe_id ?? m.swipeId ?? 0;
      const validAi = isValidAi(m);
      const prev = msgMetaCache.get(m);
      if (prev && prev.rawMes === m.mes && prev.swipeId === swipeId && prev.name === m.name &&
          prev.sendDate === m.send_date && prev.isUser === m.is_user && prev.isSystem === m.is_system &&
          prev.validAi === validAi) {
        return prev;
      }
      const body = messageBody(m.mes);
      const bodyLen = body.length;
      const bodyHash = fnv1aHex8(body);
      const messageFingerprint = fnv1aHex8(JSON.stringify([m.name, m.send_date, m.is_user, m.is_system, body]));
      const meta = { m, rawMes: m.mes, swipeId, name: m.name, sendDate: m.send_date, isUser: m.is_user, isSystem: m.is_system, validAi, bodyLen, bodyHash, messageFingerprint };
      msgMetaCache.set(m, meta);
      return meta;
    }

    // 前缀指纹使中间删除、编辑和切分支后的后续快照同时失效。补插图片不改变正文身份。
    function timeline(ctx = stAdapter.getContext()) {
      const chat = ctx?.chat;
      if (!Array.isArray(chat)) { lastTl = null; return new Map(); }
      const len = chat.length;
      if (lastTl && lastTl.chat === chat && lastTl.len === len) {
        let same = true;
        for (let i = 0; i < len; i++) {
          const m = chat[i], prev = lastTl.metas[i];
          if (!m || typeof m !== 'object') { if (prev) { same = false; break; } continue; }
          if (!prev || prev.m !== m || prev.rawMes !== m.mes || prev.swipeId !== (m.swipe_id ?? m.swipeId ?? 0) ||
              prev.name !== m.name || prev.sendDate !== m.send_date || prev.isUser !== m.is_user ||
              prev.isSystem !== m.is_system || prev.validAi !== isValidAi(m)) {
            same = false; break;
          }
        }
        if (same) return lastTl.frames;
      }
      const frames = new Map(), metas = new Array(len);
      let branch = '';
      for (let i = 0; i < len; i++) {
        const m = chat[i];
        if (!m || typeof m !== 'object') continue;
        const meta = inspectMessage(m);
        metas[i] = meta;
        branch = fnv1aHex8([branch, i, meta.swipeId, meta.messageFingerprint].join('/'));
        if (meta.validAi) {
          frames.set(i, {
            floorId: i, swipeId: meta.swipeId, messageFingerprint: meta.messageFingerprint,
            branchFingerprint: branch, bodyLen: meta.bodyLen, bodyHash: meta.bodyHash, ordinal: frames.size,
          });
        }
      }
      lastTl = { chat, len, metas, frames };
      return frames;
    }

    function identity(frame) {
      if (!frame) return {};
      const { floorId, swipeId, messageFingerprint, branchFingerprint } = frame;
      return { floorId, sourceFloorId: floorId, swipeId, messageFingerprint, branchFingerprint };
    }

    function matchesFrame(snap, frame) {
      return !!frame && (!snap.messageFingerprint || (snap.messageFingerprint === frame.messageFingerprint &&
        snap.swipeId === frame.swipeId && (!snap.branchFingerprint || snap.branchFingerprint === frame.branchFingerprint)));
    }

    function age(frames, from, to) {
      if (from == null || to == null || from < 0 || from > to) return Infinity;
      if (frames.has(from) && frames.has(to)) return frames.get(to).ordinal - frames.get(from).ordinal;
      return from === to ? 0 : Infinity;
    }

    function resolveCarryOverProp(role, target, frames = timeline()) {
      return role?.lastPropPrompt && role.lastPropPrompt !== 'none' && age(frames, role.lastPropFloorId, target) <= 1
        ? role.lastPropPrompt : '';
    }

    return {
      HANGER_LIMIT, FLOOR_SNAPSHOT_LIMIT, PROTECTED_HANGERS, CAMERA_NOISE_RE,
      fnv1aHex8, cleanLookAtom, parseSevenPartLook, parseThreePartOutfit, formatThreePartOutfit,
      computeLocalBaseHash, pruneRoleHangers, syncLegacyPromptsFromHangers, migrateLegacyRole,
      cleanPropPrompt, cleanEquipPrompt, cleanScenePrompt, normalizeFloorSnapshots, findNearestSnapshotAtOrBefore,
      buildStandaloneLookPrompt, resolveCarryOverProp, detectLatestAiFloorId,
      messageBody, isValidAi, timeline, identity, matchesFrame, age, clearTimeline: () => { lastTl = null; },
    };
  })();
