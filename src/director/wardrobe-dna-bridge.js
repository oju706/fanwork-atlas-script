  // ==================== 对接 st-chatu8-dna v4.3.1 官方 Chatu8DNA 正门桥与防瞎编门禁 (director/wardrobe-dna-bridge.js) ====================
  const WardrobeDnaBridge = (() => {
    const HOOK_ID = 'fanwork-atlas';
    const cleanSlotVal = s => String(s || '').replace(/[{};；\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
    const hasEquipField = r => Boolean(r && (Object.hasOwn(r.parts || {}, 'weaponEquipment') || Object.hasOwn(r.fields || {}, '武器装备DNA')));
    function safePatchRoleParts(api, target, patch, opts) {
      try {
        const res = api.patchRoleParts(target, patch, opts);
        if (res?.ok || !Object.hasOwn(patch || {}, 'weaponEquipment')) return res;
      } catch (err) {
        if (!Object.hasOwn(patch || {}, 'weaponEquipment')) throw err;
      }
      const { weaponEquipment, ...rest } = patch;
      return Object.keys(rest).length ? api.patchRoleParts(target, rest, opts) : { ok: false, reason: 'legacy_dna_no_equip' };
    }
    const wrap12 = s => { const c = cleanSlotVal(s); return !c ? '' : /^\d+(?:\.\d+)?::/.test(c) ? c : `1.2::${c}::`; };
    const toFloor = v => (v !== null && v !== undefined && v !== '' && Number.isInteger(+v) && +v >= 0) ? +v : null;
    let registeredApi = null, planResolver = null, sending = null;
    const forcedForms = new Map(), customKeywords = new Map();
    function withRequest(record, dispatch) {
      const previous = sending;
      sending = record;
      try { return dispatch(); } finally { sending = previous; }
    }
    function setFormKeywords(base, form, words) {
      customKeywords.set(JSON.stringify([base, form]), Array.isArray(words) ? words.map(String).filter(Boolean) : []);
    }
    function queueForm(base, form) {
      if (base && form) forcedForms.set(JSON.stringify([base, form]), { base, form });
    }
    function toggleQueuedForm(base, form) {
      if (!base || !form) return false;
      const id = JSON.stringify([base, form]);
      if (forcedForms.has(id)) { forcedForms.delete(id); return false; }
      forcedForms.set(id, { base, form });
      return true;
    }
    function isFormQueued(base, form) {
      return Boolean(base && form && forcedForms.has(JSON.stringify([base, form])));
    }
    const DNA_CACHE_TTL_MS = 400;
    let dnaCache = null, changeApi = null;
    let dnaInheritDirty = true;
    function invalidateCache(markInheritDirty = true) {
      dnaCache = null;
      if (markInheritDirty) dnaInheritDirty = true;
    }
    function consumeInheritDirty() {
      if (!dnaInheritDirty) return false;
      dnaInheritDirty = false;
      return true;
    }
    function ensureDnaIndex(api) {
      if (!api) return null;
      const now = Date.now();
      if (dnaCache && dnaCache.api === api && now >= dnaCache.ts && now - dnaCache.ts < DNA_CACHE_TTL_MS) return dnaCache;
      let list = [];
      try { list = api.listRoles?.(); } catch {}
      if (!Array.isArray(list)) list = [];
      const knownBases = new Set(), currentForms = {};
      for (const r of list) {
        if (!r?.baseName) continue;
        knownBases.add(r.baseName);
        if (!Object.hasOwn(Object.prototype, r.baseName) && !r.isSealed && !(api.apiVersion >= 2 && !r.isCurrent)) {
          currentForms[r.baseName] = r.formName || '';
        }
      }
      dnaCache = { api, ts: now, list, knownBases, currentForms, roleCache: new Map(), canCacheRoles: api === changeApi };
      return dnaCache;
    }

    function resetForms() {
      forcedForms.clear();
      customKeywords.clear();
      invalidateCache(true);
    }
    let activeGenContext = { chatKey: '', targetFloorId: null };
    const loreExcerptCache = new Map();
    const clearLoreCache = () => loreExcerptCache.clear();

    const APPEARANCE_EVIDENCE_RE = /(?:[黑棕褐栗茶金黄白银灰蓝青粉红赤紫绿橙彩亚麻乌墨银白粉红橘](?:色|系)?(?:的)?(?:长|短|中长|及腰|齐肩|披肩|卷|直|盘|碎|双马尾|马尾|丸子头|麻花辫|辫|刘海)?[发髮]|黑长直|(?:蓝|红|紫|金|绿|黑|棕|琥珀|灰|银|粉|异色|双色|竖|猫|狐|圆|丹凤|桃花|兽|复|独|血)(?:色)?(?:瞳|眸|眼)|(?:少女|少年|女子|男子|女人|男人|女孩|男孩|青年|妇人|老者|大叔|萝莉|御姐|高挑|娇小|纤细|修长|丰满|魁梧|消瘦|白皙|小麦色|古铜色|冷白皮)|(?:鳞片|龙鳞|甲壳|骨甲|外骨骼|龙角|犄角|弯角|利爪|兽爪|骨翼|肉翼|羽翼|巨翼|触手|獠牙|巨口|毛皮|鬃毛|巨躯|尾刃|长尾|蛇尾|魔纹|发光核心|机甲|机械臂)|(?:身穿|穿着|披着|换上|一袭|一身|戴着|系着|套着|西装|衬衫|连衣裙|长裙|短裙|校服|制服|长袍|风衣|外套|夹克|卫衣|毛衣|旗袍|和服|铠甲|盔甲|长裤|短裤|牛仔裤|丝袜|长靴|高跟鞋|眼镜|发卡|发带|耳环|项链|领带)|\b(?:hair|eyes|tall|petite|slender|curvy|shirt|dress|skirt|jacket|coat|uniform|glasses|scales|carapace|exoskeleton|horns|antlers|claws|talons|wings|tentacles|fangs|maw|snout|slit pupils|compound eyes|fur|mane|tail|mecha)\b)/i;

    const FORM_TAIL_RE = /^(?:日常|默认|普通|常服|白天|夜间|夜晚|战斗|觉醒|幼年|成年|人形|兽形|本体|原初|变身|黑化|睡衣|泳装)$|形态$/;
    function splitRoleForm(roleName, knownBases) {
      const raw = String(roleName || '').trim();
      const s = raw.replace(/\s*[\[【（(](当前|非当前|永久封印)[\]】）)]$/, '').trim();
      const i = s.lastIndexOf('·'), base = s.slice(0, i).trim(), tail = s.slice(i + 1).trim();
      if (i > 0 && tail && (raw !== s && !base.includes('·') || FORM_TAIL_RE.test(tail) || knownBases?.has(base))) {
        return { base, form: tail };
      }
      const fi = s.indexOf('·');
      if (fi > 0 && fi !== i) {
        const fb = s.slice(0, fi).trim(), ff = s.slice(fi + 1).trim();
        if (fb && ff && knownBases?.has(fb)) return { base: fb, form: ff };
      }
      return { base: s, form: '' };
    }

    function listRoles(api) {
      return ensureDnaIndex(api)?.list || [];
    }

    function currentForms(api) {
      return { ...(ensureDnaIndex(api)?.currentForms || {}) };
    }

    function getDnaApi() {
      for (const h of [topWin, globalThis, typeof window !== 'undefined' ? window : null]) {
        try {
          const api = h?.Chatu8DNA;
          if (api && typeof api.registerBeforeSend === 'function' && typeof api.getRole === 'function') {
            ensureHookRegistered(api);
            return api;
          }
        } catch {}
      }
      return null;
    }

    function getDnaRole(roleName, api = getDnaApi(), formOverride) {
      if (!api?.getRole || !roleName) return null;
      try {
        const idx = ensureDnaIndex(api);
        const known = roleName.includes('·') ? idx?.knownBases : null;
        const { base, form } = splitRoleForm(roleName, known);
        const selected = formOverride ?? form;
        const ck = idx?.canCacheRoles
          ? `${base}\0${formOverride !== undefined ? '\x01' + String(selected) : (selected ? '\x01' + selected : '')}`
          : '';
        if (ck && idx.roleCache.has(ck)) return idx.roleCache.get(ck);
        let hit = null;
        if (selected || formOverride !== undefined) {
          const raw = api.getRole(base, selected);
          hit = raw && (!selected || raw.formName === selected) ? raw : null;
        } else {
          hit = api.getRole(base) || null;
        }
        if (!hit && roleName.includes('·') && formOverride === undefined && idx?.list?.length) {
          const s = String(roleName || '').replace(/\s*[\[【（(](当前|非当前|永久封印)[\]】）)]$/, '').trim();
          const m = idx.list.find(r => r && !r.isSealed && (
            String(r.fullKey || '').replace(/\s*[\[【（(](当前|非当前|永久封印)[\]】）)]$/, '').trim() === s ||
            (r.formName && `${r.baseName}·${r.formName}` === s)
          ));
          if (m) hit = api.getRole(m.baseName, m.formName || '') || null;
        }
        if (ck) idx.roleCache.set(ck, hit);
        return hit;
      } catch { return null; }
    }

    function isDnaSendEnabled(stCtx = stAdapter.getContext()) {
      const api = getDnaApi();
      if (!api) return false;
      try {
        const status = api.getStatus?.();
        if (status) return status.enabled !== false && status.sendEnabled !== false;
      } catch {}
      try {
        const conf = [stCtx?.extensionSettings, stCtx?.extension_settings, topWin?.extension_settings]
          .map(extensionSettings => findChatu8DnaConfig({ extensionSettings })?.conf).find(Boolean);
        if (conf && (conf.enabled === false || conf.sendEnabled === false)) return false;
      } catch {}
      return true;
    }

    function setActiveGenContext(patch = {}) {
      if (patch.chatKey !== undefined) activeGenContext.chatKey = String(patch.chatKey || '');
      if (patch.targetFloorId !== undefined) activeGenContext.targetFloorId = toFloor(patch.targetFloorId);
    }
    const getActiveGenContext = () => ({ ...activeGenContext });
    const setContinuityPlanResolver = fn => { planResolver = typeof fn === 'function' ? fn : null; };

    function computeHeadAppearanceHash(e) {
      if (!e || typeof e !== 'object') return '';
      const f = e.fields || e;
      const slots = e.headSlots || e.parts?.head?.slots || (() => {
        const out = {}, raw = f['头部DNA'] || f['头部dna'] || f.head_dna || '';
        if (typeof raw === 'string') for (const [, k, v] of raw.matchAll(/([^;；{}\n]+)\{([^{}]*)\}/g)) out[k.trim()] = v.trim();
        else if (raw && typeof raw === 'object') Object.assign(out, raw);
        return out;
      })();
      const pick = (k, fb = '') => {
        const v = String(slots[k] || fb || '').trim().toLowerCase();
        return /^(?:none|无|同初始|same as initial)$/i.test(v) ? '' : v;
      };
      const j = [
        pick('发色', e.parts?.head?.hairColor || f['发色'] || f.hairColor),
        pick('当前发型') || pick('主发型', e.parts?.head?.hairStyle || f.hairStyle),
        pick('瞳色', e.parts?.head?.eyes || f['瞳色'] || f.eyes),
        pick('非人部位', slots['非人部位（兽耳/角/光环等）']),
        String(f['物种'] || f.species || '').trim().toLowerCase(),
      ].join('|');
      return j.replace(/\|/g, '') ? WardrobeSnapshots.fnv1aHex8(j) : '';
    }

    const HUMAN_BODY_RE = /\b(?:1?girl|1?boy|woman|man|female|male|catgirl|kemonomimi|succubus|loli|shota)\b/i;
    const MONSTER_BODY_RE = /\b(?:1?other|no humans|non[- ]human|monster|dragon|wyvern|drake|beast|creature|golem|slime|undead|skeleton|lich|insectoid|arachnid|mecha|mech|automaton|kaiju|behemoth|serpent|hydra|chimera)\b/i;
    const MONSTER_SPECIES_SET = new Set(['龙族', '魔兽/异兽', '魔物/异形', '亡灵/骨骸', '虫族/甲壳种', '元素/粘液生命', '机械生命/机甲']);

    function isNonHumanMonsterLook(lp = null, dnaRec = null) {
      const body = [lp?.upperBody, lp?.lowerBody, dnaRec?.['上半身DNA'], dnaRec?.['下半身DNA']].filter(Boolean).join(', ');
      if (HUMAN_BODY_RE.test(body)) return false;
      const ga = String(dnaRec?.['性别/年龄'] || dnaRec?.['性别'] || '').trim();
      if (/[男女]/.test(ga) && !/无性别|异种/.test(ga)) return false;
      if (MONSTER_BODY_RE.test(body)) return true;
      const sp = String(dnaRec?.['物种'] || '').trim();
      return Boolean(sp && MONSTER_SPECIES_SET.has(sp));
    }

    function inferSpeciesFromLook(lp = {}) {
      const all = [lp.hairColor, lp.hairStyle, lp.eyes, lp.faceBone, lp.faceMarks, lp.upperBody, lp.lowerBody].filter(Boolean).join(', ').toLowerCase();
      if (isNonHumanMonsterLook(lp)) {
        if (/\b(?:dragon|wyvern|drake|dragon scales|dragon wings|bone dragon)\b/.test(all)) return '龙族';
        if (/\b(?:skeleton|undead|bone|skull|lich|zombie|ribcage|skeletal)\b/.test(all)) return '亡灵/骨骸';
        if (/\b(?:carapace|exoskeleton|insect|insectoid|arachnid|spider|beetle|mantis|compound eyes|chitin)\b/.test(all)) return '虫族/甲壳种';
        if (/\b(?:slime|elemental|ooze|gelatinous|liquid body|energy body|flame body)\b/.test(all)) return '元素/粘液生命';
        if (/\b(?:mecha|mech|robot|automaton|golem|mechanical arm|armor plating|glowing core)\b/.test(all)) return '机械生命/机甲';
        if (/\b(?:wolf|lion|tiger|bear|fox|serpent|griffin|behemoth|beast|fur|mane|paws|hooves|snout|fangs)\b/.test(all)) return '魔兽/异兽';
        return '魔物/异形';
      }
      for (const [re, sp] of [
        [/\b(?:elf|pointy ears|pointed ears)\b/, '精灵'], [/\b(?:cat ears|cat tail|nekomimi)\b/, '猫兽人'],
        [/\b(?:fox ears|fox tail|kitsune)\b/, '狐兽人'], [/\b(?:wolf ears|dog ears|wolf tail)\b/, '犬狼兽人'],
        [/\b(?:demon horns|demon tail|demon wings|succubus)\b/, '魔族'], [/\b(?:angel wings|halo)\b/, '天使'],
        [/\b(?:dragon horns|dragon tail)\b/, '龙族'], [/\bvampire\b/, '吸血鬼'],
        [/\b(?:android|cyborg|mechanical|robot joints)\b/, '机械人形'],
      ]) if (re.test(all)) return sp;
      return /\b(?:rabbit ears|bunny ears)\b/.test(all) && !/\bfake\b/.test(all) ? '兔兽人' : '人类';
    }

    function inferChineseGenderAge(upper = '', gh = '') {
      const s = String(upper || '').toLowerCase(), g0 = String(gh || '').toLowerCase();
      const g = (/\b(?:1?girl|woman|female)\b/.test(s) || /^(?:1|f|female|女)/.test(g0)) ? '女'
        : (/\b(?:1?boy|man|male)\b/.test(s) || /^(?:2|m|male|男)/.test(g0)) ? '男' : '';
      const age = /\b(?:child|loli|shota|little)\b/.test(s) ? '幼年' : /\b(?:teen|schoolgirl|schoolboy)\b/.test(s) ? '少年'
        : /\b(?:mature|middle[- ]aged|milf)\b/.test(s) ? '成熟' : /\b(?:elderly|old)\b/.test(s) ? '老年'
        : /\b(?:young woman|young man|young adult)\b/.test(s) ? '青年' : '';
      if (g || age) return (g && age) ? `${g}/${age}` : (g || age);
      return MONSTER_BODY_RE.test(s) ? '无性别/异种' : '未知';
    }

    function addForms(ctx, api, plan) {
      if (!(api?.apiVersion >= 2) || typeof ctx.includeForm !== 'function') return;
      const body = String(ctx.bodyText || ''), alternatives = new Map();
      const sent = new Set(ctx.entries.map(e => JSON.stringify([e.baseName, e.overrideForm ?? e.formName])));
      const candidates = listRoles(api).slice().sort((a, b) => Number(b?.formName === '原形') - Number(a?.formName === '原形'));
      for (const r of candidates) {
        const base = r?.baseName, form = r?.formName, id = JSON.stringify([base, form]);
        if (!base || !form || r.isSealed || sent.has(id)) continue;
        const active = ctx.entries.some(e => e.baseName === base) || body.includes(base);
        const words = [form, ...form.split(/[\s,，、·+/|_-]+/), ...(form.match(/[\u4e00-\u9fa5]{1,3}(?:色|发|瞳)|高马尾|双马尾|长发|短发|兽耳|长角/g) || [])];
        const custom = customKeywords.get(id) || [];
        const keyword = cfg.wardrobeFormKeywords !== false && (custom.some(w => body.includes(w)) ||
          body.includes(form) || active && words.some(w => w.length > 1 && body.includes(w)));
        const resident = cfg.wardrobeIncludeAlternates && active && (alternatives.get(base) || 0) < 3;
        if (!keyword && !forcedForms.has(id) && !resident) continue;
        if (ctx.includeForm(base, form)) {
          sent.add(id);
          forcedForms.delete(id);
          if (resident) alternatives.set(base, (alternatives.get(base) || 0) + 1);
        }
      }
    }

    // 比较本次实际发送的字段，不能因为两个形态的原始档案相同而省掉不同的临时覆写。
    function sentFields(role, patch) {
      const fields = { ...role.fields };
      for (const [key, value] of Object.entries({
        同人标签: patch.fanwork, 角色道具: patch.roleProps, 武器装备DNA: patch.weaponEquipment, 衣服小细节: patch.outfitDetails,
        上半身服装: patch.outfit?.upper, 下半身服装: patch.outfit?.lower,
        上半身DNA: patch.body?.upper, 下半身DNA: patch.body?.lower, 物种: patch.species,
        '性别/年龄': patch.genderAge, 别称: patch.alias,
      })) if (value !== undefined) fields[key] = value;
      if (patch.head) fields.头部DNA = JSON.stringify([fields.头部DNA, patch.head]);
      if (patch.outfit?.upper !== undefined) fields['当前衣着/装扮'] = '';
      if (patch.outfit?.stripHeadPrefix) fields._stripHeadPrefix = true;
      return fields;
    }

    const STR_FIELD_DEPS = {
      '上半身外貌串': ['头部DNA', '上半身DNA'],
      '下半身外貌串': ['下半身DNA'],
      '上半身服装串': ['上半身服装', '头部DNA', '_stripHeadPrefix'],
      '下半身服装串': ['下半身服装'],
    };

    function deduplicateForms(ctx, effective) {
      const primary = new Map();
      for (const entry of ctx.entries) {
        if (!entry || !entry.baseName || entry.isSealed) continue;
        const patch = entry.patch ||= {}, role = effective.get(entry) || entry;
        const fields = sentFields(role, patch);
        const first = primary.get(entry.baseName);
        if (!first) { primary.set(entry.baseName, { fields, form: role.formName }); continue; }
        const omit = new Set(patch.omitFields || []);
        for (const [k, value] of Object.entries(fields)) {
          if (k === '姓名' || k === '本名' || k.startsWith('_') || !value || first.fields[k] !== value) continue;
          if (k === '武器装备DNA' && !hasEquipField(role)) continue;
          if (k.endsWith('串')) {
            const deps = STR_FIELD_DEPS[k] || [k.slice(0, -1)];
            if (deps.some(dep => first.fields[dep] !== fields[dep])) continue;
          }
          omit.add(k);
          if (k === '衣服小细节') patch.outfitDetails = '';
          if (k === '角色道具') patch.roleProps = '';
          if (k === '武器装备DNA') patch.weaponEquipment = '';
        }
        patch.omitFields = [...omit];
        patch.headerNote = '同一角色的另一形态，省略部位沿用主形态「' + (first.form || entry.baseName) + '」。';
      }
    }

    function runBeforeSendHook(ctx) {
      try {
        if (isDestroyed || !cfg.enabled || typeof planResolver !== 'function') return;
        const liveKey = Chatu8SnsStore.getCurrentChatKey();
        const chatKey = liveKey || activeGenContext.chatKey;
        const fl = toFloor(ctx?.floorId) ?? (activeGenContext.chatKey === chatKey ? activeGenContext.targetFloorId : null);
        if (sending && (sending.chatKey !== chatKey || sending.chatEpoch !== chatSessionEpoch)) return;
        if (!sending) invalidateCache(false);
        const plan = sending?.continuityPlan || planResolver(chatKey, fl);
        if (!plan || !isDnaSendEnabled()) return;
        const api = registeredApi || getDnaApi();
        if (ctx.scene && !ctx.scene.isLocked) {
          const owner = plan.sceneState?.owner || '';
          const legacyMatch = !owner && ctx.scene.env && ctx.scene.env === plan.latestScenePrompt;
          const owned = (owner === HOOK_ID && ctx.scene.env === plan.sceneState.lastMirroredValue) || legacyMatch;
          if (owned || (!owner && !ctx.scene.env)) ctx.scene.env = plan.scenePrompt || '';
        }
        if (!Array.isArray(ctx.entries)) return;
        const effective = new Map(), primary = new Set();
        for (const entry of ctx.entries) {
          if (!entry || primary.has(entry.baseName)) continue;
          primary.add(entry.baseName);
          const hf = plan.isHistoricalReroll ? plan.activeDnaForms?.[entry.baseName] : undefined;
          if (hf === undefined || hf === entry.formName) continue;
          const historical = getDnaRole(entry.baseName, api, hf);
          if (historical && !historical.isSealed && historical.formName === hf) {
            if (hf) entry.overrideForm = hf;
            else Object.assign(entry, historical);
            effective.set(entry, historical);
          }
        }
        addForms(ctx, api, plan);
        const counts = new Map();
        for (const e of ctx.entries) if (e) counts.set(e.baseName, (counts.get(e.baseName) || 0) + 1);
        for (const entry of ctx.entries) {
          if (!entry || entry.isSealed) continue;
          const eff = effective.get(entry) || entry;
          const key = eff.formName ? eff.baseName + '·' + eff.formName : eff.baseName;
          let rp = counts.get(entry.baseName) === 1 && api?.apiVersion < 2 ? plan.roles[entry.baseName] : plan.roles[key];
          if (!rp && counts.get(entry.baseName) === 1) rp = plan.roles[entry.baseName];
          if (!rp || (counts.get(entry.baseName) > 1 && rp.formName !== (eff.formName || ''))) continue;
          const patch = entry.patch || (entry.patch = {});
          const curHash = computeHeadAppearanceHash(eff);
          const morphed = Boolean(rp.castingBoundForm !== undefined && eff.formName !== rp.castingBoundForm && rp.castingBoundHeadHash && curHash && curHash !== rp.castingBoundHeadHash);
          if (rp.hasLockedSkin && rp.skinFanworkPrompt && !morphed) {
            const h = eff.parts?.head || {};
            const rawHead = String(eff.fields?.['头部DNA'] || '');
            const legacyPlainHead = Boolean(rawHead && !rawHead.includes('{'));
            const pickHead = (partVal, keys, fb) => {
              if (cleanSlotVal(partVal)) return cleanSlotVal(partVal);
              for (const k of keys) {
                const m = rawHead.match(new RegExp(k + '\\s*\\{([^{}]*)\\}'));
                const v = cleanSlotVal(m?.[1] || eff.fields?.[k]);
                if (v && !/^(?:none|无|-)$/i.test(v)) return v;
              }
              return cleanSlotVal(fb);
            };
            const srcHairColor = pickHead(h.hairColor, ['发色'], rp.fallbackHairColor);
            const srcHairStyle = pickHead(h.hairStyle, ['主发型', '当前发型', '发型'], rp.fallbackHairStyle);
            const srcEyes = pickHead(h.eyes, ['瞳色', '眼睛'], rp.fallbackEyes);
            const keepHairColor = rp.keepOcHairColor && srcHairColor ? wrap12(srcHairColor) : '';
            const keepHairStyle = rp.keepOcHairStyle && srcHairStyle ? cleanSlotVal(srcHairStyle) : '';
            const keepEyes = rp.keepOcEyes && srcEyes ? wrap12(srcEyes) : '';
            const effHairColor = rp.keepOcHairColor ? keepHairColor : cleanSlotVal(rp.actorHairColor);
            const effEyes = rp.keepOcEyes ? keepEyes : cleanSlotVal(rp.actorEyes);
            patch.fanwork = `[🎭皮套已锁定] ${rp.skinFanworkPrompt}${rp.skinNegative ? ' | uc:' + rp.skinNegative : ''}`;
            patch.head = {
              face: '',
              ...(rp.keepOcHairColor ? (keepHairColor ? { hairColor: keepHairColor } : {}) : { hairColor: effHairColor }),
              ...(rp.keepOcHairStyle ? (keepHairStyle ? { hairStyle: keepHairStyle } : {}) : { hairStyle: '' }),
              ...(rp.keepOcEyes ? (keepEyes ? { eyes: keepEyes } : {}) : { eyes: effEyes }),
              ...(legacyPlainHead ? {
                slots: {
                  '发色': effHairColor || 'none',
                  '主发型': keepHairStyle || 'none',
                  '瞳色': effEyes || 'none',
                  '脸型': 'none',
                },
              } : {}),
            };
            if (legacyPlainHead && entry.fields && typeof entry.fields === 'object') entry.fields['头部DNA'] = '';
            patch.outfit = { ...(patch.outfit || {}), stripHeadPrefix: true };
          } else if (rp.isCanon && rp.canonFanworkPrompt) {
            patch.fanwork = `[🌟真同人本尊] ${rp.canonFanworkPrompt}（保留原生特征，禁套皮或剥离）`;
          }
          if (rp.explicitOriginal) {
            patch.fanwork = '';
            patch.omitFields = [...new Set([...(patch.omitFields || []), '同人标签'])];
          }
          if (rp.outfitAction === 'clear') {
            patch.outfit = { all: '', upper: '', lower: '', stripHeadPrefix: true };
            patch.outfitDetails = '';
          } else if (rp.outfitAction === 'replace') {
            const { upper = '', lower = '', details = '' } = rp.lockedHanger;
            patch.outfit = { ...(patch.outfit || {}), upper, lower, stripHeadPrefix: true };
            patch.outfitDetails = details;
          }
          if (rp.propPrompt && rp.propPrompt !== 'none') patch.roleProps = rp.propPrompt;
          else if (rp.clearProp) patch.roleProps = '';
          if (hasEquipField(eff)) {
            if (rp.equipPrompt && rp.equipPrompt !== 'none') patch.weaponEquipment = rp.equipPrompt;
            else if (rp.clearEquip) patch.weaponEquipment = '';
          }
        }
        deduplicateForms(ctx, effective);
      } catch {}
    }

    function ensureHookRegistered(api) {
      if (!api || typeof api.registerBeforeSend !== 'function') return false;
      if (registeredApi === api) return true;
      if (registeredApi) unregisterHook();
      try { api.registerBeforeSend(HOOK_ID, runBeforeSendHook); registeredApi = api; } catch { return false; }
      try {
        if (typeof api.registerOnChange === 'function' && api.registerOnChange(HOOK_ID, ev => WardrobeCasting.onExternalDnaChanged?.(ev) ?? WardrobeCasting.invalidateDna()) !== false) changeApi = api;
      } catch {}
      return true;
    }

    function unregisterHook() {
      try {
        if (registeredApi?.unregisterBeforeSend) registeredApi.unregisterBeforeSend(HOOK_ID);
        else for (const h of [topWin, globalThis]) h?.Chatu8DNA?.unregisterBeforeSend?.(HOOK_ID);
      } catch {}
      try { registeredApi?.unregisterOnChange?.(HOOK_ID); } catch {}
      resetForms();
      registeredApi = changeApi = null;
    }

    const GENERIC_ALIAS_RE = /^(?:少女|少年|女人|男人|女生|男生|女孩|男孩|女子|男子|老板|妈妈|母亲|爸爸|父亲|主人|老师|医生|护士|学生|女仆|管家|小姐|少爷|师尊|师父|师兄|师姐|师弟|师妹|前辈|后辈|大人|殿下|陛下|公主|王子|骑士|勇者|魔王|玩家|主角|路人|服务员|店员|经理|主任|部长|局长|校长|班长|同学|朋友|闺蜜|女友|男友|妻子|丈夫|老公|老婆|姐姐|妹妹|哥哥|弟弟|阿姨|大叔|老头|老婆婆|大妈|她|他|它|我|你|您)$/;

    function mergeAliasText(baseName, ...parts) {
      const seen = new Set(), out = [], b = String(baseName || '').trim();
      for (const p of parts) {
        for (const raw of String(p || '').split(/[,，、;/|\s]+/)) {
          const w = cleanSlotVal(raw).replace(/^[【《「『（(\[]+|[】》」』）)\]]+$/g, '').trim();
          if (!w || [...w].length < 2 || w === b || GENERIC_ALIAS_RE.test(w) || seen.has(w)) continue;
          try { if (getDnaApi()?.isAliasBanned?.(w)) continue; } catch {}
          seen.add(w);
          out.push(w);
        }
      }
      return out.join('、');
    }

    function deriveSafeAliases(baseName, rawName = '', existingAliasText = '', excerpt = '') {
      const b = splitRoleForm(baseName).base || String(baseName || '').trim();
      const extra = [];
      if (b.includes('·')) {
        const first = b.split('·')[0].trim();
        if ([...first].length >= 2 && !GENERIC_ALIAS_RE.test(first)) extra.push(first);
      }
      const rn = String(rawName || '').trim();
      const paren = rn.match(/[（(【\[]([^）)】\]]+)[）)】\]]/);
      if (paren && !/^(?:当前|非当前|永久封印)$/.test(paren[1]) && !FORM_TAIL_RE.test(paren[1].trim())) extra.push(paren[1].trim());
      if (rn.includes('/')) extra.push(...rn.split('/').slice(1));
      if (/^[\u4e00-\u9fa5]{3,4}$/.test(b) && excerpt) {
        const given = b.slice(-2);
        if (excerpt.includes(given) && !GENERIC_ALIAS_RE.test(given)) extra.push(given);
      }
      return mergeAliasText(b, existingAliasText, ...extra);
    }

    function autoUpsertRoleToDna(roleName, role, api = getDnaApi(), targetForm = null, valid = () => true, { allowSwitchForm = true } = {}) {
      if (cfg.wardrobeLockBaseWhenNoDna === false) return { ok: false, reason: 'auto_archive_disabled' };
      if (!api?.patchRoleParts || !role?.lookParts) return { ok: false, reason: 'no_api_or_look' };
      const lp = role.lookParts, b = role.hangers?.base || {};
      const { base, form } = targetForm || splitRoleForm(roleName, new Set(listRoles(api).map(r => r.baseName)));
      if (form && !(api.apiVersion >= 2)) return { ok: false, reason: 'legacy_form' };
      const target = base || roleName;
      const prevAlias = getDnaRole(target, api, form || undefined)?.fields?.['别称'] || '';
      const mergedAlias = deriveSafeAliases(target, roleName, mergeAliasText(target, prevAlias, role.aliasText));
      if (mergedAlias) role.aliasText = mergedAlias;
      try {
        if (!valid()) return { ok: false, reason: 'stale' };
        const res = safePatchRoleParts(api, target, {
          fanwork: role.identityMode === 'fanwork' && role.canonTag ? role.canonTag : '无',
          species: inferSpeciesFromLook(lp),
          genderAge: inferChineseGenderAge(lp.upperBody, role.genderHint),
          ...(mergedAlias ? { alias: mergedAlias } : {}),
          head: {
            hairColor: cleanSlotVal(lp.hairColor),
            slots: { '主发型': cleanSlotVal(lp.hairStyle) },
            eyes: cleanSlotVal(lp.eyes),
            face: lp.faceBone && lp.faceBone !== 'none' ? cleanSlotVal(lp.faceBone) : '',
            marks: lp.faceMarks && lp.faceMarks !== 'none' ? cleanSlotVal(lp.faceMarks) : '',
          },
          body: { upper: cleanSlotVal(lp.upperBody), lower: cleanSlotVal(lp.lowerBody) },
          outfit: { ...(b.upper ? { upper: b.upper } : {}), ...(b.lower ? { lower: b.lower } : {}), stripHeadPrefix: false },
          ...(b.details ? { outfitDetails: b.details } : {}),
          ...(role.lastPropPrompt && role.lastPropPrompt !== 'none' ? { roleProps: role.lastPropPrompt } : {}),
          ...(role.weaponEquipment && role.weaponEquipment !== 'none' ? { weaponEquipment: role.weaponEquipment } : {}),
        }, { formName: form, createIfAbsent: true, makeCurrent: Boolean(form) && allowSwitchForm, skipLockedFields: true });
        if (res?.ok) invalidateCache(true);
        return res;
      } catch (err) { return { ok: false, reason: String(err?.message || err) }; }
    }

    // 整轮先在图鉴副本内合并，再按形态提交。新形态由 makeCurrent 原子切换，不二次补写旧档。
    function commitRole(api, name, role, identity, changes, valid, { allowSwitchForm = true } = {}) {
      const { base, form } = identity;
      try {
        const hit = getDnaRole(base, api, form || undefined);
        if (hit?.isSealed || hit?.isLocked || (form && !hit && !(api.apiVersion >= 2))) return false;
        if (!hit && role.lookParts && (changes.has('look') || changes.has('base'))) {
          return autoUpsertRoleToDna(name, role, api, identity, valid, { allowSwitchForm })?.ok;
        }
        if (!hit && !form) return false;
        const patch = {};
        if (changes.has('base')) {
          const { upper = '', lower = '', details = '' } = role.hangers.base;
          patch.outfit = { upper, lower, current: '', stripHeadPrefix: false };
          patch.outfitDetails = details;
        }
        if (changes.has('prop')) patch.roleProps = role.lastPropPrompt || '';
        if (changes.has('equip') && (!hit || hasEquipField(hit))) patch.weaponEquipment = role.weaponEquipment || '';
        if (changes.has('canon')) patch.fanwork = role.canonTag;
        if (changes.has('alias')) patch.alias = mergeAliasText(base, hit?.fields?.['别称'], role.aliasText);
        const switchForm = allowSwitchForm && !!form && (changes.has('base') || changes.has('look') || changes.has('save'));
        if (Object.keys(patch).length || (!hit && !!form)) {
          if (!valid()) return false;
          const result = safePatchRoleParts(api, base, patch, {
            formName: form || hit?.formName || '', createIfAbsent: !hit, makeCurrent: !hit && switchForm, skipLockedFields: true,
          });
          if (!result?.ok) return false;
          invalidateCache(true);
        }
        if (hit && switchForm && api.apiVersion >= 2 && !hit.isCurrent && api.setCurrentForm) {
          if (!valid()) return false;
          const sw = api.setCurrentForm(hit.formName ? hit.baseName : hit.fullKey, hit.formName || '')?.ok;
          if (sw) invalidateCache(true);
          return sw;
        }
        return true;
      } catch { return false; }
    }

    function syncRoleAliasesToDna(roleName, aliasText, api = getDnaApi()) {
      if (cfg.wardrobeLockBaseWhenNoDna === false || !api?.patchRoleParts) return { ok: false };
      const hit = getDnaRole(roleName, api);
      if (!hit) return { ok: false, reason: 'not_found' };
      const base = hit.baseName || splitRoleForm(roleName).base || roleName;
      const oldAlias = hit.fields?.['别称'] || '';
      const merged = mergeAliasText(base, oldAlias, aliasText);
      if (!merged || merged === mergeAliasText(base, oldAlias)) return { ok: true, unchanged: true, alias: merged };
      try {
        const res = api.patchRoleParts(base, { alias: merged }, { formName: hit.formName || '', createIfAbsent: false });
        if (res?.ok) invalidateCache(false);
        return res;
      } catch (err) { return { ok: false, reason: String(err?.message || err) }; }
    }

    function patchExistingDna(roleName, patch, api = getDnaApi()) {
      if (cfg.wardrobeLockBaseWhenNoDna === false) return { ok: false, reason: 'auto_archive_disabled' };
      if (!api?.patchRoleParts) return { ok: false, reason: 'no_api' };
      const hit = getDnaRole(roleName, api);
      if (!hit) return { ok: false, reason: 'not_found' };
      try {
        const res = api.patchRoleParts(hit.baseName || splitRoleForm(roleName).base, patch, { formName: hit.formName || '', createIfAbsent: false });
        if (res?.ok) invalidateCache(false);
        return res;
      } catch (err) { return { ok: false, reason: String(err?.message || err) }; }
    }

    const syncExistingRoleBaseToDna = (n, b, api) => b ? patchExistingDna(n, {
      outfit: { ...(b.upper !== undefined ? { upper: b.upper } : {}), ...(b.lower !== undefined ? { lower: b.lower } : {}), stripHeadPrefix: false },
      ...(b.details !== undefined ? { outfitDetails: b.details } : {}),
    }, api) : { ok: false };
    const syncRolePropToDna = (n, prop, api) => patchExistingDna(n, { roleProps: prop && prop !== 'none' ? prop : '' }, api);
    const syncRoleEquipToDna = (n, eq, api = getDnaApi()) => {
      const h = getDnaRole(n, api);
      return h && hasEquipField(h) ? patchExistingDna(n, { weaponEquipment: eq && eq !== 'none' ? eq : '' }, api) : { ok: false, reason: 'no_equip_field' };
    };
    const syncCanonFanworkToDna = (n, tag, api) => tag ? patchExistingDna(n, { fanwork: cleanSlotVal(tag) }, api) : { ok: false };
    function clearRoleFanworkInDna(roleName, api = getDnaApi()) {
      if (!api?.patchRoleParts) return { ok: false, reason: 'no_api' };
      const hit = getDnaRole(roleName, api);
      if (!hit) return { ok: false, reason: 'not_found' };
      const cur = cleanSlotVal(hit.fields?.['同人标签']);
      if (!cur || /^(?:无|none|-)$/i.test(cur)) return { ok: true, unchanged: true };
      try {
        const res = api.patchRoleParts(hit.baseName || splitRoleForm(roleName).base, { fanwork: '' }, {
          formName: hit.formName || '', createIfAbsent: false, skipLockedFields: true,
        });
        if (res?.ok) invalidateCache(false);
        return res;
      } catch (err) { return { ok: false, reason: String(err?.message || err) }; }
    }
    function syncSceneToDna(scenePrompt, floorId, api = getDnaApi(), state = {}, valid = () => true, { allowClaimLegacy = false, prevAtlasScene = '' } = {}) {
      if (cfg.wardrobeLockBaseWhenNoDna === false || !api?.patchScene || !api?.getScene) return false;
      try {
        const live = api.getScene();
        if (!live || live.isLocked) return false;
        const owner = state.owner || '';
        if (owner === 'external') return false;
        if (!owner) {
          if (live.env && !allowClaimLegacy && live.env !== prevAtlasScene) {
            state.owner = 'external';
            return false;
          }
        } else if (owner !== HOOK_ID || live.env !== state.lastMirroredValue) {
          if (owner === HOOK_ID) state.owner = 'external';
          return false;
        }
        if (live.env === scenePrompt && live.updatedFloorId === floorId) {
          state.owner = HOOK_ID;
          state.lastMirroredValue = scenePrompt;
          return false;
        }
        if (!valid()) return false;
        const result = api.patchScene({ env: scenePrompt, floorId });
        if (!result?.ok) return false;
        state.owner = HOOK_ID;
        state.lastMirroredValue = scenePrompt;
        return true;
      } catch { return false; }
    }

    function extractExcerpt(src, name, maxLen = 180) {
      const t = String(src || '').replace(/<wardrobe_save>[\s\S]*?<\/wardrobe_save>/gi, ' ').trim();
      if (!t || !name || !t.includes(name)) return '';
      const out = [];
      for (const p of t.split(/\n+/).map(s => s.trim()).filter(Boolean)) {
        if (!p.includes(name)) continue;
        const i = p.indexOf(name);
        out.push(p.slice(Math.max(0, i - 36), i + maxLen).trim());
        if (out.join(' ').length >= maxLen) break;
      }
      return out.join(' ').replace(/[\r\n|<>]+/g, ' ').replace(/\s+/g, ' ').slice(0, maxLen).trim();
    }

    function collectBoundLoreExcerpt(name, stCtx = stAdapter.getContext(), chatKey = activeGenContext.chatKey || '') {
      if (!name || !stCtx) return '';
      const books = stCtx.worldInfo || stCtx.world_info_data || stCtx.lorebooks;
      const bCnt = books && typeof books === 'object' ? Object.keys(books).length : 0;
      const cKey = `${chatKey}\0${bCnt}\0${name}`;
      if (loreExcerptCache.has(cKey)) return loreExcerptCache.get(cKey);
      const chunks = [];
      try {
        const card = stCtx.characters?.[stCtx.characterId] || stCtx.character;
        const scan = entries => {
          const list = Array.isArray(entries) ? entries : (entries && typeof entries === 'object' ? Object.values(entries) : []);
          for (const e of list) {
            if (!e || e.enabled === false || e.disable === true) continue;
            const ks = Array.isArray(e.keys || e.key) ? (e.keys || e.key) : [], c = String(e.content || '');
            if (String(e.comment || e.name || '').includes(name) || ks.some(k => String(k).includes(name)) || c.includes(name)) {
              const s = extractExcerpt(c, name, 180) || c.replace(/[\r\n|<>]+/g, ' ').slice(0, 180).trim();
              if (s) chunks.push(s);
            }
            if (chunks.join('；').length >= 350) break;
          }
        };
        if (card) {
          const cs = [card.description, card.data?.description, card.personality, card.data?.personality, card.scenario, card.data?.scenario].filter(Boolean).join('\n');
          const s = card.name === name ? cs.replace(/[\r\n|<>]+/g, ' ').replace(/\s+/g, ' ').slice(0, 240).trim() : extractExcerpt(cs, name, 200);
          if (s) chunks.push(s);
          scan(card.data?.character_book?.entries);
        }
        const uName = String(stCtx.name1 || stCtx.userName || '').trim();
        const persona = String(stCtx.powerUserSettings?.persona_description || stCtx.power_user?.persona_description || stCtx.persona || '').trim();
        if (persona) {
          const s = uName === name ? persona.replace(/[\r\n|<>]+/g, ' ').replace(/\s+/g, ' ').slice(0, 220) : extractExcerpt(persona, name, 180);
          if (s) chunks.push(s);
        }
        if (books && typeof books === 'object') {
          for (const [bn, bd] of Object.entries(books)) {
            if (bn !== RELAY_BOOK_NAME && bd) scan(bd.entries);
            if (chunks.join('；').length >= 350) break;
          }
        }
        const g0 = stCtx.chat?.[0];
        if (g0 && !g0.is_system && typeof g0.mes === 'string' && g0.mes.includes(name)) {
          const gs = extractExcerpt(g0.mes, name, 180);
          if (gs && APPEARANCE_EVIDENCE_RE.test(gs)) chunks.push(gs);
        }
      } catch {}
      const out = [...[...new Set(chunks.filter(Boolean))].join('；').replace(/\s+/g, ' ').trim()].slice(0, 350).join('');
      if (loreExcerptCache.size >= 256) loreExcerptCache.delete(loreExcerptCache.keys().next().value);
      loreExcerptCache.set(cKey, out);
      return out;
    }

    function hasCachedLoreExcerpt(name, stCtx = stAdapter.getContext(), chatKey = activeGenContext.chatKey || '') {
      if (!name || !stCtx) return false;
      const books = stCtx.worldInfo || stCtx.world_info_data || stCtx.lorebooks;
      const bCnt = books && typeof books === 'object' ? Object.keys(books).length : 0;
      return loreExcerptCache.has(`${chatKey}\0${bCnt}\0${name}`);
    }

    function inspectNewRoleGrounding(name, { descriptions = null, hints = null, floorText = '', stCtx = stAdapter.getContext(), chatKey = activeGenContext.chatKey || '', skipLore = false } = {}) {
      if (!skipLore) {
        const ex = collectBoundLoreExcerpt(name, stCtx, chatKey);
        if (ex) return { grounded: true, excerpt: ex, via: 'lore' };
      }
      const cl = descriptions?.get?.(name) || [];
      const sc = cl.length ? cl.join('，') : extractExcerpt(floorText, name, 200);
      if ((hints && (hints.hairMask || hints.eyeMask || hints.hairLength || hints.hairStyle)) || (sc && APPEARANCE_EVIDENCE_RE.test(sc))) {
        return { grounded: true, excerpt: '', via: 'floor' };
      }
      return { grounded: false, excerpt: '', via: 'passerby_blocked' };
    }

    function buildEffectiveSendPreview({ roleName = '', role = {}, dnaApiRole = null, dnaRec = null, plan = {}, choice = {}, actorLabel = '', hints = null, skin = null } = {}) {
      const f = dnaApiRole?.fields || dnaRec || {};
      const h = dnaApiRole?.parts?.head || {}, lp = role?.lookParts || {};
      const rawHead = String(f['头部DNA'] || '');
      const pickH = (pv, keys, fb = '') => {
        if (cleanSlotVal(pv)) return cleanSlotVal(pv);
        for (const k of keys) {
          const v = cleanSlotVal(rawHead.match(new RegExp(k + '\\s*\\{([^{}]*)\\}'))?.[1] || f[k]);
          if (v && !/^(?:none|无|-)$/i.test(v)) return v;
        }
        return cleanSlotVal(fb);
      };
      const isCanon = Boolean(choice.isCanon || role.identityMode === 'fanwork' || role.castStatus === 'canon');
      const hasBorrow = Boolean(!isCanon && role.castingPrimaryCid && !plan.suspended && plan.positive);
      const explicitOrig = Boolean(!isCanon && !hasBorrow && (['oc', 'cos_oc'].includes(role.identityMode) || role.castStatus === 'native_bo' || role.castReason === 'manual_native'));
      const who = actorLabel || '借来角色';
      const origFan = cleanSlotVal(f['同人标签']) || '无';
      const dnaSkinSrc = skin || plan?.source || null;
      const dnaFanPlan = (isCanon || hasBorrow) && dnaSkinSrc?.ctag && typeof CastingMatch?.buildFacePlan === 'function'
        ? CastingMatch.buildFacePlan(isCanon ? { ...role, identityMode: 'fanwork' } : role, hints || {}, dnaSkinSrc, { forDnaFanwork: true })
        : null;
      const cleanFanPos = dnaFanPlan?.positive || String(plan.positive || '')
        .split(/,\s*/)
        .filter(t => !/^(?:1\.2::)?.+\b(?:eyes|hair)(?:::)?$/i.test(t.trim()))
        .join(', ');
      const formattedFan = isCanon
        ? `[🌟真同人本尊] ${cleanFanPos || origFan}（保留原生特征，禁套皮或剥离）`
        : `[🎭皮套已锁定] ${cleanFanPos}${plan.negative ? ' | uc:' + plan.negative : ''}`;
      const finalFan = (isCanon || hasBorrow)
        ? (cleanFanPos ? formattedFan : origFan)
        : (explicitOrig && origFan !== '无' ? '无（原创长相，已压空旧同人标签）' : origFan);
      const origEyes = pickH(h.eyes, ['瞳色', '眼睛'], lp.eyes || CastingMatch.maskToEyeTag(hints?.eyeMask || 0));
      const origHairColor = pickH(h.hairColor, ['发色'], lp.hairColor || CastingMatch.maskToHairTag(hints?.primaryHairBit || hints?.hairMask || 0, hints?.hairTone));
      const origHairStyle = pickH(h.hairStyle, ['主发型', '当前发型', '发型'], lp.hairStyle || CastingMatch.maskToStyleTag(hints?.hairLength || '', hints?.hairStyle || 0));
      const origFace = pickH(h.face, ['脸型', '眼型', '唇型'], lp.faceBone);
      const origMarks = pickH(h.marks, ['永久面部标记及位置', '面部标记'], lp.faceMarks);
      const origUpperBody = cleanSlotVal(dnaApiRole?.parts?.body?.upper || f['上半身DNA'] || lp.upperBody);
      const origLowerBody = cleanSlotVal(dnaApiRole?.parts?.body?.lower || f['下半身DNA'] || lp.lowerBody);
      const hk = choice.hangerKey || 'base';
      const baseH = role.hangers?.base || {};
      const origUp = cleanSlotVal(f['上半身服装'] || baseH.upper);
      const origLow = cleanSlotVal(f['下半身服装'] || baseH.lower);
      const origDet = cleanSlotVal(f['衣服小细节'] || f['当前衣着/装扮'] || baseH.details);
      const curH = role.hangers?.[hk] || null;
      const hasCur = Boolean(curH && (curH.upper || curH.lower || curH.details));
      const curDirty = Boolean(curH?.dirty);
      const hkLbl = hk === 'base' ? '日常原装' : WardrobeThemes.getHangerLabel(hk);
      const fmt3 = (u, l, d) => [u && `上装:${u}`, l && `下装:${l}`, d && `细节:${d}`].filter(Boolean).join('；') || '（暂无记录）';
      const sTrait = Number(skin?.trait) || 0;
      const sEyeMask = skin?.eyeMask || (sTrait & 0x1ffc000);
      const sHairMask = skin?.hairMask || skin?.primaryHairBit || (sTrait & 0x1ffc);
      const sEyeZh = EYE_BITS.flatMap(([b], i) => (sEyeMask & b) ? [CastingMatch.eyeNames[i]] : []).join('/');
      const sHairZh = HAIR_BITS.flatMap(([b], i) => (sHairMask & b) ? [CastingMatch.hairNames[i]] : []).join('/');
      const sStyleParts = [
        ({ short: '短发', medium: '中长发', long: '长发' })[skin?.hairLength || CastingMatch.lengths[(CastingMatch.hairBits?.((skin?.tags || []).join(', ')) || 0) & 3]] || '',
        ...CastingMatch.styles.filter(([k]) => (skin?.hairStyle || CastingMatch.hairBits?.((skin?.tags || []).join(', ')) || 0) & CastingMatch.STYLE[k]).map(([, cn]) => cn),
      ].filter(Boolean);
      const sStyleZh = [...new Set(sStyleParts)].join('、');
      const { actorEyes, actorHairColor } = hasBorrow ? CastingMatch.extractActorEyeAndHairTags(skin, sTrait) : { actorEyes: '', actorHairColor: '' };
      const headRow = (label, orig, keep, wrapIt, partWord, actorTraitZh = '', actorTag = '') => {
        if (!hasBorrow) return { label, before: orig || '未填', after: orig || '按正文画', state: 'same' };
        if (keep) {
          const val = orig ? (wrapIt ? wrap12(orig) : orig) : '';
          return { label, before: orig || '未填', after: val || '档案未填（点上方「✏️改特征」可补）', state: val ? 'keep' : 'warn' };
        }
        if (actorTag) return { label, before: orig || '未填', after: `${actorTag}（使用「${who}」原本的${actorTraitZh || partWord}替换）`, state: 'replaced' };
        const traitNote = actorTraitZh ? `${actorTraitZh} · ` : '';
        return { label, before: orig || '未填', after: `使用「${who}」原本的${partWord}（${traitNote}原档案暂不发送）`, state: 'replaced' };
      };
      const outfitChanged = hk !== 'base' || (hasCur && (cleanSlotVal(curH.upper) !== origUp || cleanSlotVal(curH.lower) !== origLow || cleanSlotVal(curH.details) !== origDet));
      const outfitBefore = fmt3(origUp, origLow, origDet);
      const outfitAfter = hk !== 'base' && (!hasCur || curDirty)
        ? `【${hkLbl}】下轮生图首次定妆（附带原衣底档参考）`
        : (hasCur ? `【${hkLbl}】${fmt3(curH.upper, curH.lower, curH.details)}` : `原样发档案库服装：${outfitBefore}`);
      const rows = [
        { label: '🎭 身份/同人标签', before: origFan, after: finalFan, state: finalFan !== origFan ? 'replaced' : 'same' },
        headRow('👁️ 眼睛', origEyes, role.keepOcEyes, true, '眼睛', sEyeZh, actorEyes),
        headRow('💇‍♀️ 发型', origHairStyle, role.keepOcHairStyle !== false, false, '发型', sStyleZh),
        headRow('🎨 发色', origHairColor, role.keepOcHairColor, true, '发色', sHairZh, actorHairColor),
        ...(hasBorrow ? [{ label: '🙂 脸型/五官', before: origFace || '未填', after: `使用「${who}」原本的脸型（原档案暂不发送）`, state: 'replaced' }] : []),
        ...(origMarks ? [{ label: '✨ 面部印记', before: origMarks, after: origMarks, state: 'same' }] : []),
        ...((origUpperBody || origLowerBody) ? [{ label: '🧍 身材（上半身DNA / 下半身DNA）', before: [origUpperBody, origLowerBody].filter(Boolean).join(' / '), after: [origUpperBody, origLowerBody].filter(Boolean).join(' / '), state: 'same' }] : []),
        { label: '👗 服装', before: outfitBefore, after: outfitAfter, state: outfitChanged ? 'replaced' : 'same' },
        ...(role.lastPropPrompt ? [{ label: '🎒 临时道具', before: cleanSlotVal(f['角色道具']) || '无', after: role.lastPropPrompt, state: cleanSlotVal(f['角色道具']) !== role.lastPropPrompt ? 'replaced' : 'same' }] : []),
        ...((role.weaponEquipment || f['武器装备DNA']) ? [{ label: '⚔️ 武器装备', before: String(f['武器装备DNA'] || '').trim() || '无', after: role.weaponEquipment || String(f['武器装备DNA'] || '').trim() || '无', state: (role.weaponEquipment || String(f['武器装备DNA'] || '').trim()) !== String(f['武器装备DNA'] || '').trim() ? 'replaced' : 'same' }] : []),
      ];
      const copyText = [
        `【${roleName} 最终发给 AI 摘要】`,
        ...rows.map(r => `${r.label}：${r.after}`),
        ...(plan.negative ? [`🚫 排除词：${plan.negative}`] : []),
      ].join('\n');
      return { rows, copyText, hasBorrow, isCanon };
    }

    return {
      HOOK_ID, cleanSlotVal, hasEquipField, safePatchRoleParts, toFloor, splitRoleForm, APPEARANCE_EVIDENCE_RE,
      getDnaApi, getDnaRole, isDnaSendEnabled, listRoles, currentForms, invalidateCache, consumeInheritDirty, withRequest, queueForm, toggleQueuedForm, isFormQueued, setFormKeywords, resetForms, ensureHookRegistered, unregisterHook,
      setActiveGenContext, getActiveGenContext, setContinuityPlanResolver,
      computeHeadAppearanceHash, isNonHumanMonsterLook, inferSpeciesFromLook, inferChineseGenderAge,
      commitRole, autoUpsertRoleToDna, syncExistingRoleBaseToDna, syncRolePropToDna, syncRoleEquipToDna, syncCanonFanworkToDna, clearRoleFanworkInDna, syncSceneToDna,
      mergeAliasText, deriveSafeAliases, syncRoleAliasesToDna,
      collectBoundLoreExcerpt, hasCachedLoreExcerpt, clearLoreCache, inspectNewRoleGrounding, buildEffectiveSendPreview,
    };
  })();
