  const CastingMatch = (() => {
    const CASTING_SCHEMA_VERSION = 1;
    const FLAGS = { parsed: 1, costume: 2, creature: 4, glasses: 8, ears: 16, tone: 96, review: 128 };
    const STYLE = { braid: 4, bun: 8, double: 16, twin: 32, pony: 64, bob: 128, hime: 256, curl: 512,
      wave: 1024, spike: 2048, pixie: 4096, single: 8192, bangs: 16384, straight: 32768 };
    const lengths = ['', 'short', 'medium', 'long'];
    const tones = ['', 'white', 'silver', 'grey'];
    const hairNames = ['黑发','棕发','金发','白/银/灰发','蓝发','粉发','红发','紫发','绿发','橙发','多色发'];
    const hairTags = ['black','brown','blonde','silver','blue','pink','red','purple','green','orange'];
    const eyeNames = ['蓝瞳','棕瞳','红瞳','绿瞳','紫瞳','金瞳','黑瞳','粉瞳','灰瞳','橙瞳','异色瞳'];
    const eyeTags = ['blue','brown','red','green','purple','gold','black','pink','grey','orange'];
    const maskToEyeTag = mask => {
      if (!single(mask) || mask >= (1 << 24)) return '';
      const i = EYE_BITS.findIndex(([bit]) => bit === mask);
      return i >= 0 && eyeTags[i] ? eyeTags[i] + ' eyes' : '';
    };
    const maskToHairTag = (mask, tone = '') => {
      const bit = primary(mask);
      if (!bit) return '';
      const i = HAIR_BITS.findIndex(([b]) => b === bit);
      if (i < 0 || !hairTags[i]) return '';
      return (i === 3 && tone ? tone : hairTags[i]) + ' hair';
    };
    const maskToStyleTag = (len = '', styleMask = 0) => {
      const out = [];
      if (len && ['short', 'medium', 'long'].includes(len)) out.push(len + ' hair');
      if (styleMask) for (const [k, , tag] of styles) if (styleMask & STYLE[k]) out.push(tag);
      return [...new Set(out)].join(', ');
    };
    const ACTOR_EYE_TAG_RE = /^(?:(?:light|dark|pale|bright|deep|vivid) )?(?:blue|aqua|cyan|brown|amber|red|crimson|scarlet|green|emerald|teal|purple|violet|lavender|yellow|gold|golden|black|pink|magenta|grey|gray|white|silver|orange)(?:[- ](?:blue|aqua|cyan|brown|amber|red|green|purple|yellow|gold|pink|grey|gray|orange|ish))? eyes$|^heterochromia$|^(?:slit|symbol-shaped|star-shaped|heart-shaped|vertical|ringed|cross-shaped|flower-shaped|diamond-shaped) pupils$/;
    const ACTOR_HAIR_COLOR_RE = /^(?:(?:light|dark|pale|platinum|strawberry|ash|dirty|bleach|rose|pastel|bright|deep) )?(?:black|brown|chestnut|brunette|auburn|blonde|blond|golden|yellow|white|silver|grey|gray|blue|aqua|cyan|teal|pink|magenta|red|crimson|scarlet|purple|violet|lavender|green|emerald|orange|ginger)(?:[- ](?:black|brown|blonde|blond|white|silver|grey|gray|blue|pink|red|purple|green|orange|tinted|colored|ish))? hair$|^(?:multicolored|two-tone|gradient|split-color|streaked) hair$|^colored inner hair$/;
    function extractActorEyeAndHairTags(skin = null, fallbackTrait = 0, fallbackTone = '') {
      const tags = Array.isArray(skin?.tags) ? skin.tags.map(plain) : split(skin?.tags || skin?.appearance || '');
      const eyeList = [...new Set(tags.filter(t => ACTOR_EYE_TAG_RE.test(t)))];
      const hairList = [...new Set(tags.filter(t => ACTOR_HAIR_COLOR_RE.test(t)))];
      const tr = Number(skin?.trait) || Number(fallbackTrait) || 0;
      const actorEyes = eyeList.length ? eyeList.join(', ') : maskToEyeTag(skin?.eyeMask || (tr & eyeMask));
      const actorHairColor = hairList.length ? hairList.join(', ') : maskToHairTag(skin?.primaryHairBit || skin?.hairMask || (tr & hairMask), skin?.hairTone || fallbackTone);
      return { actorEyes, actorHairColor };
    }
    const getCachedSkin = cid => (cid && skinMetaCache.get(cid)) || null;
    const styles = [
      ['braid','编发','braid',/^(?:(?:single|side|twin|french|crown|long|short) )?braids?$|^braided (?:hair|bun|ponytail)$/,/编发|麻花辫|发辫|辫子/],
      ['bun','丸子头','hair bun',/^(?:(?:single|double|twin|braided) )?(?:hair )?buns?$/,/丸子头|发髻|包子头/],
      ['double','双丸子头','double bun',/^(?:double|twin) (?:hair )?buns?$|^hair buns$/,/双(?:丸子头?|发髻|包子头)/],
      ['single','单丸子头','single hair bun',/^single (?:hair )?bun$/,/单(?:丸子头?|发髻|包子头)/],
      ['twin','双马尾','twintails',/^(?:(?:low|high|short|long) )?(?:twintails|twin tails)$/,/双(?:高|低)?马尾/],
      ['pony','马尾','ponytail',/^(?:(?:low|high|short|long|side|braided) )?ponytail$/,/(?<!双)(?<!双高)(?<!双低)马尾/],
      ['bob','波波头','bob cut',/^bob cut$/,/波波头/], ['hime','姬发','hime cut',/^hime cut$/,/姬发|公主切/],
      ['curl','卷发','curly hair',/^(?:curly|drill) hair$/,/卷发|卷髮/], ['wave','大波浪','wavy hair',/^wavy hair$/,/波浪/],
      ['spike','刺发','spiky hair',/^spiky hair$/,/刺发|刺猬头/], ['pixie','碎发','pixie cut',/^(?:pixie cut|buzz cut|messy hair)$/,/碎发|寸头/],
      ['bangs','齐刘海','blunt bangs',/^blunt bangs$/,/齐刘海/], ['straight','直发','straight hair',/^straight hair$/,/长直|直发/],
    ];
    const hairMask = 0x1ffc, eyeMask = 0x1ffc000;
    const single = mask => !!mask && !(mask & (mask - 1));
    const plain = text => String(text || '').toLowerCase().replace(/_/g, ' ').trim();
    const split = text => plain(text).split(/[,，;；。\n]/).map(tag => tag.trim()).filter(Boolean);
    const beast = /^(?:animal|cat|fox|dog|wolf|rabbit|bunny|horse|bear|lion|tiger|cow|sheep|goat) ears$/;
    const glasses = /^(?:(?:round|red|rimless|black|semi-rimless) )?(?:glasses|eyewear|monocle|sunglasses|goggles)$/;
    const creature = /^(?:furry|anthro|feral|non[- ]humanoid|no humans|pokemon ?\(creature\)|quadruped|animal focus|mascot)$/;
    const headwear = /(?:^| )(?:headwear|hat|cap|beret|helmet|crown|headdress|veil|tiara|bonnet|headband)$/;
    const traitAt = idx => recordTraits[idx] || records[idx]?.[9] || 0;
    const workAt = idx => recordWorkTag[idx] || records[idx]?.[7] || '';
    const postsAt = idx => recordPosts?.[idx] || 0;
    function appearance(text) {
      const line = String(text || '').match(/(?:角色的?)?外貌\s*(?:tag|标签)\s*(?:是|为|[：:])\s*([^。\n]+)/i);
      return line ? line[1] : String(text || '').replace(/(?:角色的?tag|作品名|原作的?服装|角色性别)[^。\n]*/gi, '');
    }
    function toneOf(text) {
      const word = plain(text).match(/\b(white|silver|gr[ae]y)(?: hair|$)|([白银灰])色?(?:的)?(?:及腰|中长|长|短|直|卷|头)*[发髮]|^([白银灰])色?$/);
      return word ? ({白:'white',银:'silver',灰:'grey',gray:'grey'}[word[1] || word[2] || word[3]] || word[1]) : '';
    }
    function hairBits(text, narrative = false) {
      const tags = split(text);
      let bits = 0;
      for (const [key,,,pattern,cn] of styles) {
        if (tags.some(tag => pattern.test(tag)) || narrative && cn.test(text)) bits |= STYLE[key];
      }
      for (const tag of tags) {
        if (/^(?:very )?short hair$|^(?:pixie|bob|buzz) cut$/.test(tag)) return bits | 1;
        if (/^(?:medium|shoulder length) hair$/.test(tag)) return bits | 2;
        if (/^(?:(?:absurdly|very) )?long hair$/.test(tag)) return bits | 3;
      }
      return bits;
    }
    function encode(text) {
      if (!text) return 0;
      const look = appearance(text), tags = split(look);
      let flags = FLAGS.parsed | (tones.indexOf(toneOf(look)) << 5);
      const body = String(text).match(/身材\s*tag\s*(?:是|为|[：:])([^。\n]+)/i)?.[1];
      if (tags.some(tag => creature.test(tag)) || body && split(body).some(tag => creature.test(tag))) flags |= FLAGS.creature;
      if (tags.some(tag => glasses.test(tag))) flags |= FLAGS.glasses;
      if (tags.some(tag => beast.test(tag))) flags |= FLAGS.ears;
      if (tags.some(tag => /(?:streaked|multicolored|two[- ]tone|gradient|split[- ]color) hair|streaks?|highlights?|tips|inner hair/.test(tag))) flags |= FLAGS.review;
      return (CASTING_SCHEMA_VERSION << 24) | (flags << 16) | hairBits(look);
    }
    const groups = new Map(), personas = new Map(), skinMetaCache = new Map(), sketchCache = new Map();
    const SKETCH_CACHE_MAX = 2000;
    let extra = [], generation = 0, pending = 0, timer, hydration, ready = false, hydrationPausedUntil = 0;
    const person = cid => personas.get(cid) || cid;
    function costumeVariant(name, tag) {
      const qualifier = /[（(]([^）)]+)[）)]/.exec(name);
      return !!(qualifier && RE_SKIN_PAREN_GLOBAL.test(qualifier[1])) || /(?:^|[_ (])(?:swimsuit|bikini|kimono|yukata|leotard|cardigan|armou?r|dress|uniform|costume|outfit|attire|lingerie|pajamas|cheongsam|halloween)(?=$|[_ )])/i.test(tag);
    }
    function noteAt(idx) {
      const tag = records[idx]?.[6] || getCtagFromIdx(idx);
      return basePackVariantNotes[tag] || basePackVariantNotes[recordIds[idx]] || '';
    }
    function fold(work) {
      const { wtag, indices } = work;
      if (indices.length < 2) return;
      const tax = getWorkTaxonomyDef(wtag)?.personas && getCompiledWorkTaxonomy(wtag, indices);
      const pool = tax ? indices : indices.filter(idx => getCtagFromIdx(idx).includes('_('));
      if (!pool.length) return;
      for (const group of foldCharIndices(indices, wtag, tax)) {
        if (group.indices.length < 2 || !/^[sp]:/.test(group.key)) continue;
        const base = group.indices[0], stem = getCtagBaseStem(getCtagFromIdx(base));
        for (const idx of group.indices.slice(1)) {
          const note = noteAt(idx);
          if (/不同人物|独立角色|另一人物/.test(String(note))) continue;
          const tag = getCtagFromIdx(idx);
          const costume = tag.startsWith(stem + '_(') && (tag.endsWith('_(' + wtag + ')') && tag !== stem + '_(' + wtag + ')' ||
            extractBaseCharNameForFold(records[base][0]) === extractBaseCharNameForFold(records[idx][0]) && /[（(]/.test(records[idx][0]));
          if (!tax?.personaIdxToKey.has(idx) && !costume && !(castingFlags[idx] & FLAGS.costume)) continue;
          personas.set(recordIds[idx], recordIds[base]);
          if (costume && isBaseFormScore(base, wtag) < isBaseFormScore(idx, wtag) && !/形态|觉醒|幼年|成年|alter|form|younger|older/i.test([tag,records[idx][0],note].join(' '))) castingFlags[idx] |= FLAGS.costume;
        }
      }
    }
    function applyBits(idx, bits) {
      if (bits >>> 24 !== CASTING_SCHEMA_VERSION || !(bits >>> 16 & FLAGS.parsed)) return;
      if (!(castingFlags[idx] & FLAGS.parsed)) pending--;
      castingHair[idx] = bits & 65535;
      castingFlags[idx] |= bits >>> 16 & 255;
    }
    function fillTrait(idx, trait) {
      if (!trait || recordTraits[idx]) return;
      recordTraits[idx] = trait;
      if (!records[idx][9]) records[idx][9] = trait;
    }
    function* prepare() {
      clearTimeout(timer);
      generation++;
      ready = false;
      groups.clear(); personas.clear(); skinMetaCache.clear(); sketchCache.clear();
      pending = records.length;
      castingHair = new Uint16Array(pending);
      castingFlags = new Uint8Array(pending);
      for (let idx = 0; idx < records.length; idx++) {
        const rec = records[idx], cid = recordIds[idx], note = noteAt(idx);
        applyBits(idx, rec[3] ? encode(rec[3]) : rec[10]);
        const label = typeof note === 'object' ? [note.species,note.variantKind,note.note,note.nonHumanoid && '非人形'].join(' ') : note;
        if (/非人形|非人类本体|四足|兽形本体|吉祥物|\b(?:furry|anthro|feral|non[-_ ]?humanoid|quadruped|mascot|animal_focus|no_humans)\b/i.test(label)) castingFlags[idx] |= FLAGS.creature;
        if (costumeVariant(rec[0], rec[6] || cid) || /皮肤|衣装|服装变体|换装|costume|outfit|\bskin\b/i.test(label)) castingFlags[idx] |= FLAGS.costume;
        if (note?.baseCid && idToIdx.has(note.baseCid)) personas.set(cid, note.baseCid);
        if (note?.personaId) personas.set(cid, workAt(idx) + ':' + note.personaId);
        if ((idx & 127) === 127) yield;
      }
      yield* regroup();
      let count = 0;
      for (const work of workCatalog) {
        fold(work);
        if ((++count & 31) === 0) yield;
      }
      ready = true;
      if ((pending || !traitsHydrated) && isHotSplitMode) timer = setTimeout(() => hydrate().catch(() => {}), 120);
    }
    function* regroup() {
      const buckets = new Map(), rest = [];
      for (let idx = 0; idx < records.length; idx++) {
        const trait = traitAt(idx), hair = trait & hairMask, sex = trait & 3;
        if (single(sex) && single(hair) && hair !== 4096 && !(castingFlags[idx] & FLAGS.review) && idx < baseRecordCount && !trackedOverriddenBaseIdxs.has(idx)) {
          const key = sex | hair;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(idx);
        } else if (sex !== 3 && (!(castingFlags[idx] & FLAGS.parsed) || sex && hair)) rest.push(idx);
        if ((idx & 2047) === 2047) yield;
      }
      groups.clear();
      for (const [key,list] of buckets) groups.set(key,Uint32Array.from(list));
      extra = Uint32Array.from(rest);
    }
    function rebuild() {
      const steps = prepare();
      while (!steps.next().done) continue;
    }
    async function rebuildAsync(maybeYield) {
      const steps = prepare();
      while (!steps.next().done) if (!(await maybeYield())) return false;
      return true;
    }
    function* indices(options = {}) {
      const sex = options.genderMask & 3, hair = (options.primaryHairBit || options.hairMask) & hairMask;
      if (!ready || options.fullScan || !single(sex) || !single(hair) || hair === 4096) {
        for (let idx = 0; idx < records.length; idx++) yield idx;
        return;
      }
      const group = groups.get(sex | hair) || [], rest = extra;
      let left = 0, right = 0;
      while (left < group.length || right < rest.length) {
        const idx = Math.min(group[left] ?? Infinity, rest[right] ?? Infinity);
        if (group[left] === idx) left++;
        if (rest[right] === idx) right++;
        yield idx;
      }
    }
    async function checkpoint(key, value) {
      return withDB((db) => new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, value ? 'readwrite' : 'readonly');
        const store = tx.objectStore(DB_STORE);
        const request = value ? store.put(value, key) : store.get(key);
        tx.oncomplete = () => resolve(request?.result);
        tx.onerror = tx.onabort = () => reject(tx.error);
      }));
    }
    const pause = (ms = 0) => new Promise(r => setTimeout(r, ms));
    const pauseHydration = (ms = 1200) => { hydrationPausedUntil = Math.max(hydrationPausedUntil, Date.now() + Math.max(0, Number(ms) || 0)); };
    async function waitIfHydrationPaused(current) {
      while (current()) {
        const waitMs = hydrationPausedUntil - Date.now();
        if (waitMs <= 0) return true;
        await pause(Math.min(waitMs, 300));
      }
      return false;
    }
    function hydrate() {
      if (hydration?.token === generation && hydration.version === indexVersion) return hydration.run;
      const task = { token:generation, version:indexVersion, epoch:dbWriteEpoch };
      hydration = task;
      task.run = hydrateChunks(task).finally(() => { if (hydration === task) hydration = null; });
      return task.run;
    }
    async function hydrateChunks({ token,version,epoch }) {
      const current = () => !isDestroyed && token === generation && version === indexVersion && epoch === dbWriteEpoch;
      let clock = performance.now();
      let complete = true;
      for (let start = 0; start < baseRecordCount && current();) {
        if (!(await waitIfHydrationPaused(current))) return;
        const { key, base } = resolveCharChunkRef(start);
        let end = Math.min(base + CHUNK_SIZE, baseRecordCount);
        if (isShardedStoreMode) while (end > start + 1 && resolveCharChunkRef(end - 1).key !== key) end--;
        start = end;
        if (castingFlags.subarray(base, end).every((flag,offset) => flag & FLAGS.parsed && (traitsHydrated || traitAt(base+offset)))) continue;
        const id = 'casting:' + base;
        const stamp = JSON.stringify([CASTING_SCHEMA_VERSION,packMeta.version,key,recordIds.slice(base,end)]);
        const saved = await checkpoint(id).catch(() => null);
        if (!current()) return;
        if (!(await waitIfHydrationPaused(current))) return;
        const valid = saved?.stamp === stamp && saved.traits instanceof Uint32Array && saved.traits.length === end - base &&
          saved.bits instanceof Uint32Array && saved.bits.length === end - base &&
          saved.bits.every(bits => bits >>> 24 === CASTING_SCHEMA_VERSION && (bits >>> 16 & FLAGS.parsed));
        const bits = valid ? saved.bits : new Uint32Array(end - base);
        const traits = valid ? saved.traits : new Uint32Array(end - base);
        const chunk = valid ? null : await readCharChunk(key);
        if (!current()) return;
        if (!valid && !chunk) { complete = false; continue; }
        for (let idx = base; idx < end; idx++) {
          const offset = idx - base;
          if (!valid) {
            const text = chunk[offset];
            bits[offset] = encode(text);
            traits[offset] = extractCharTraits(text);
            if (!bits[offset]) complete = false;
          }
          if (!trackedOverriddenBaseIdxs.has(idx) || !records[idx][3]) {
            applyBits(idx, bits[offset]);
            fillTrait(idx, traits[offset]);
          }
          if ((offset & 31) === 31 && (performance.now() - clock >= 6 || hydrationPausedUntil > Date.now())) {
            await pause();
            if (!(await waitIfHydrationPaused(current))) return;
            clock = performance.now();
          }
        }
        if (!valid && bits.every(Boolean)) await checkpoint(id, { stamp,bits,traits }).catch(() => {});
      }
      if (!current()) return;
      if (!traitsHydrated) {
        const steps = regroup();
        while (!steps.next().done) if (performance.now() - clock >= 6) {
          await pause();
          if (!current()) return;
          clock = performance.now();
        }
      }
      if (complete) traitsHydrated = true;
    }
    function identityTags(idx, text) {
      const rec = records[idx];
      const clean = tag => String(tag || '').replace(/[\r\n|<>]/g, '').trim();
      return { ctag: clean(rec?.[6] || extractCtag(text) || extractDanbooruCharTag(rec?.[0], rec?.[1], text)), wtag: clean(workAt(idx)) };
    }
    function primary(mask) {
      const color = mask & 4092;
      return single(color) ? color : 0;
    }
    function metadata(idx, text) {
      const look = appearance(text), tags = split(look);
      const trait = traitAt(idx), actual = extractCharTraits(look), gender = extractCharTraits(text) & 3;
      const verified = (gender || trait & 3) | (actual & hairMask || trait & hairMask) | (actual & eyeMask || trait & eyeMask);
      const bits = encode(text);
      applyBits(idx, bits);
      if (text) fillTrait(idx, verified);
      const hair = castingHair[idx], flags = castingFlags[idx];
      const color = verified & hairMask;
      const first = tags.find(tag => / hair$/.test(tag) && primary(extractCharTraits(tag)));
      const accent = tags.filter(tag => /(?:streak|highlight|tips|inner hair)/.test(tag)).reduce((mask, tag) => mask | extractCharTraits(tag.split(' ')[0] + ' hair') & 4092, 0);
      const ambiguous = tags.some(tag => /^(?:gradient|two.tone|split.color) hair$/.test(tag));
      const main = ambiguous && !accent ? 0 : primary(color) || (accent && first ? primary(extractCharTraits(first)) : 0);
      const features = tags.filter(tag => glasses.test(tag) || beast.test(tag) || /^(?:halo|horns?|wings|tails?|mole(?: under .*?)?|(?:sharp|narrow|wide) eyes|(?:blunt|parted|swept) bangs|sidelocks|ahoge|freckles|fangs?|slit pupils|heart-shaped pupils|tareme|tsurime|jitome)$/.test(tag));
      const outfitRaw = text.match(/服装\s*tag(?:是|为|[：:])([^。\n]+)/i)?.[1] || '';
      const outfitTags = split(outfitRaw).slice(0, 6);
      const accessories = split(text.match(/(?:服装|身材)\s*tag(?:是|为|[：:])[^。\n]+/gi)?.join(', ').replace(/(?:服装|身材)\s*tag(?:是|为|[：:])/gi,'') || '');
      return { idx, cid: recordIds[idx], ...identityTags(idx, text), trait: verified, genderMask: verified & 3, hairMask: color,
        primaryHairBit: main, accentHairMask: accent | (color & 4092 & ~main), eyeMask: verified & eyeMask,
        hairLength: lengths[hair & 3], hairStyle: hair & ~3, hairTone: tones[(flags & FLAGS.tone) >>> 5], flags,
        tags: [...new Set([...tags,...accessories.filter(tag => headwear.test(tag) || tag === 'maid' || glasses.test(tag) || creature.test(tag))])], features, outfitTags };
    }
    async function readSkins(indices) {
      const token = generation, version = indexVersion;
      const out = new Map(), need = [];
      for (const idx of new Set(indices)) {
        if (!records[idx]) continue;
        const cached = skinMetaCache.get(recordIds[idx]);
        if (cached?.idx === idx) out.set(idx, cached);
        else need.push(idx);
      }
      if (need.length) {
        const contents = await fetchCharContentsByIndices(need);
        if (token !== generation || version !== indexVersion || isDestroyed) throw new Error('图鉴已更新，请重试');
        for (const idx of need) {
          const text = contents.get(idx);
          if (!text && !records[idx][6]) continue;
          const meta = metadata(idx, text || '');
          if (text) {
            if (skinMetaCache.size >= 256) skinMetaCache.delete(skinMetaCache.keys().next().value);
            skinMetaCache.set(meta.cid, meta);
          } else meta.unverified = true;
          out.set(idx, meta);
        }
      }
      return out;
    }
    const SKETCH_FALLBACK_ZH = Object.fromEntries('black hair:黑发|brown hair:棕发|blonde hair:金发|silver hair:银发|white hair:白发|grey hair:灰发|blue hair:蓝发|pink hair:粉发|red hair:红发|purple hair:紫发|green hair:绿发|orange hair:橙发|blue eyes:蓝瞳|brown eyes:棕瞳|red eyes:红瞳|green eyes:绿瞳|purple eyes:紫瞳|gold eyes:金瞳|golden eyes:金瞳|yellow eyes:金瞳|black eyes:黑瞳|pink eyes:粉瞳|grey eyes:灰瞳|orange eyes:橙瞳|long hair:长发|short hair:短发|medium hair:中长发|ponytail:马尾|twintails:双马尾|double bun:双丸子头|hair bun:丸子头|braid:编发|alternate costume:换装|tsurime:吊眼|tareme:垂眼|jitome:半睁眼|sharp eyes:锐利眼型|narrow eyes:细长眼|wide eyes:圆大眼|blunt bangs:齐刘海|parted bangs:中分/偏分刘海|swept bangs:斜刘海|sidelocks:鬓发|ahoge:呆毛|mole under eye:泪痣|mole under mouth:唇边痣|freckles:雀斑|fang:小虎牙|fangs:小虎牙|slit pupils:竖瞳|heart-shaped pupils:爱心瞳|cat ears:猫耳|fox ears:狐耳|rabbit ears:兔耳|bunny ears:兔耳|wolf ears:狼耳|dog ears:犬耳|animal ears:兽耳|glasses:眼镜|eyewear:眼镜|monocle:单片眼镜|halo:光环|wings:翅膀|horns:角|tail:尾巴|maid headdress:女仆头饰|school uniform:校服|sailor collar:水手服|kimono:和服|dress:连衣裙|maid:女仆装|armor:盔甲|military uniform:军装|hoodie:卫衣|blazer:西装外套|slender:纤细|fair skin:白皙皮肤|long legs:长腿|oval face:鹅蛋脸|round face:圆脸|white sailor shirt:白色水手服|navy pleated skirt:藏青百褶裙|red ribbon:红丝带'.split('|').map(s => s.split(':')));
    function translateAtom(tag) {
      const clean = plain(tag);
      if (!clean) return '';
      if (typeof tagZhLookup === 'function') {
        const info = tagZhLookup(clean.replace(/ /g, '_')) || tagZhLookup(clean);
        const zh = typeof info === 'string' ? info : (info?.zh || info?.cn || info?.t || '');
        if (zh && zh !== clean) return zh;
      }
      return SKETCH_FALLBACK_ZH[clean] || '';
    }
    function sketch(meta) {
      if (!meta) return '';
      const cidKey = meta.cid && !meta.unverified ? (meta.features ? 'f:' + meta.cid : 'h:' + meta.cid) : '';
      if (cidKey && sketchCache.has(cidKey)) {
        const hit = sketchCache.get(cidKey);
        sketchCache.delete(cidKey);
        sketchCache.set(cidKey, hit);
        return hit;
      }
      const base = label(meta);
      const extras = [];
      for (const t of (meta.features || [])) {
        const zh = translateAtom(t);
        if (zh && !base.includes(zh) && !extras.includes(zh)) extras.push(zh);
      }
      for (const t of (meta.outfitTags || []).slice(0, 4)) {
        const zh = translateAtom(t);
        if (zh && !base.includes(zh) && !extras.includes(zh)) extras.push('原衣:' + zh);
      }
      const out = extras.length ? `${base}${base ? ' · ' : ''}${extras.slice(0, 6).join(' · ')}` : base;
      if (cidKey) {
        if (sketchCache.size >= SKETCH_CACHE_MAX) sketchCache.delete(sketchCache.keys().next().value);
        sketchCache.set(cidKey, out);
      }
      return out;
    }
    function matchesWorkFilter(wtag, filter) {
      if (!filter) return true;
      const incW = filter.includeWorks?.length ? new Set(filter.includeWorks) : null;
      const excW = filter.excludeWorks?.length ? new Set(filter.excludeWorks) : null;
      if (incW && !incW.has(wtag)) return false;
      if (excW && excW.has(wtag)) return false;
      const incC = filter.includeCats?.length ? new Set(filter.includeCats) : null;
      const excC = filter.excludeCats?.length ? new Set(filter.excludeCats) : null;
      if (!incC && !excC) return true;
      const w = workByTag.get(wtag);
      const wm = packWorkMeta?.[wtag];
      const cat = w?.cat || (Array.isArray(wm) ? wm[0] : '') || '';
      const sub = w?.sub || (Array.isArray(wm) ? wm[1] : '') || '';
      if (incC && !incC.has(sub) && !incC.has(cat)) return false;
      if (excC && (excC.has(sub) || excC.has(cat))) return false;
      return true;
    }
    function clampWeight(raw, fallback) {
      const n = Number(raw);
      if (!Number.isFinite(n) || n <= 0) return fallback;
      const clamped = Math.max(0.8, Math.min(1.0, Math.round(n * 20) / 20));
      return Number(clamped.toFixed(2));
    }
    function label(meta) {
      const labels = [meta.genderMask === 1 ? '女' : meta.genderMask === 2 ? '男' : '',
        ...HAIR_BITS.flatMap(([bit], idx) => meta.hairMask & bit ? [idx === 3 && meta.hairTone ? ['','白发','银发','灰发'][tones.indexOf(meta.hairTone)] : hairNames[idx]] : []),
        ...EYE_BITS.flatMap(([bit], idx) => meta.eyeMask & bit ? [eyeNames[idx]] : []),
        ({ short:'短发',medium:'中长发',long:'长发' })[meta.hairLength],
        ...styles.filter(([key]) => meta.hairStyle & STYLE[key] && !(key === 'bun' && meta.hairStyle & (STYLE.double | STYLE.single))).map(row => row[1]),
        meta.flags & FLAGS.glasses || meta.glasses ? '戴眼镜' : '', meta.flags & FLAGS.ears || meta.ears ? '兽耳' : ''];
      return labels.filter(Boolean).join(' · ');
    }
    function differences(target, source) {
      const diff = [];
      if (target.genderMask && target.genderMask !== source.genderMask) diff.push('性别不同或未知');
      if (target.primaryHairBit && target.primaryHairBit !== source.primaryHairBit) diff.push('主发色不同或未知');
      if (target.hairTone && target.hairTone !== source.hairTone) diff.push('同色组，具体颜色不同或未知');
      if (target.eyeMask && target.eyeMask !== source.eyeMask) diff.push(source.eyeMask ? '瞳色不同' : '瞳色未知');
      if (target.hairLength && target.hairLength !== source.hairLength) diff.push(source.hairLength ? '发长不同' : '发长未知');
      if (target.hairStyle & ~source.hairStyle) diff.push(source.hairStyle ? '发型不同' : '发型未知');
      return diff;
    }
    function buildFacePlan(role = {}, target = {}, source = {}, options = {}) {
      const canon = role.identityMode === 'fanwork' || role.castStatus === 'canon';
      const diff = differences(target, source), kept = [], removed = [], reasons = [];
      const pair = [source.ctag,source.wtag].filter(Boolean).join(', ');
      const defaultWeight = 1.0;
      const numWeight = canon ? 1.0 : clampWeight(options.faceWeight ?? role.faceWeight, defaultWeight);
      const isFullWeight = Math.abs(numWeight - 1) < 1e-6;
      const weight = Number.isInteger(numWeight) ? numWeight.toFixed(1) : String(numWeight);
      const positive = source.ctag ? [isFullWeight ? pair : weight + '::' + pair + '::'] : [];
      const tags = Array.isArray(source.tags) ? source.tags : split(source.tags || source.appearance);
      const cancelledSet = new Set((options.cancelledUc ?? role.cancelledUc ?? []).map(t => plain(t)).filter(Boolean));
      const linkedPosByRemoved = new Map();
      if (!canon && source.ctag) {
        positive.push('alternate costume');
        const keep = options.keepSkinTraits ?? role.keepSkinTraits;
        const feature = (field, pattern, replacement, fallback) => {
          const present = tags.filter(tag => pattern.test(tag));
          if (target[field] === true) kept.push(target[field + 'Tag'] || present[0] || fallback);
          else if (!keep && (target[field] === false || options.removeUnknown || role.removeUnknown) && present.length) {
            removed.push(...present);
            if (replacement) {
              const allCancelled = present.every(t => cancelledSet.has(plain(t)));
              if (!allCancelled) positive.push(replacement);
              for (const t of present) linkedPosByRemoved.set(plain(t), replacement);
            }
          } else if (field !== 'headwear' || keep) kept.push(...present);
        };
        feature('ears', beast, 'human ears', 'animal ears');
        feature('glasses', glasses, 'no eyewear', 'glasses');
        feature('headwear', headwear, 'no headwear', 'headwear');
        for (const field of ['halo','wings','horns','tail']) feature(field, new RegExp('^' + field.replace(/s$/, '') + 's?$'), '', field);
        const applyOcHairStyle = role.keepOcHairStyle !== false;
        if (!options.forDnaFanwork && applyOcHairStyle) {
          const wanted = target.hairStyle | (target.hairStyle & (STYLE.single|STYLE.double) ? STYLE.bun : 0);
          if (wanted) {
            for (const [key,,tag] of styles) {
              if ((wanted & STYLE[key]) && (key !== 'bun' || !(wanted & (STYLE.double|STYLE.single)))) kept.push(tag);
            }
          }
          if (target.hairLength && target.hairLength !== source.hairLength) {
            kept.push(target.hairLength + ' hair');
          }
        }
        if (!options.forDnaFanwork) {
          const { actorEyes, actorHairColor } = extractActorEyeAndHairTags(source);
          const from = source.eyeMask ?? (source.trait & eyeMask), to = target.eyeMask;
          const eyeWord = maskToEyeTag(to);
          if (role.keepOcEyes === true) {
            if (eyeWord && !tags.includes('heterochromia') && (to !== from || !from)) positive.push('1.2::' + eyeWord + '::');
          } else if (actorEyes) {
            positive.push(actorEyes);
          }
          const fromHair = source.primaryHairBit ?? primary(source.hairMask ?? (source.trait & hairMask));
          const toHair = target.primaryHairBit ?? primary(target.hairMask);
          const hairWord = maskToHairTag(toHair, target.hairTone);
          if (role.keepOcHairColor === true) {
            if (hairWord && (toHair !== fromHair || !fromHair)) positive.push('1.2::' + hairWord + '::');
          } else if (actorHairColor) {
            positive.push(actorHairColor);
          }
        }
        positive.push(...kept);
        reasons.push(...(diff.length ? diff : ['已知外貌符合']), '只借长相，衣服按当前角色设置');
      } else reasons.push(canon ? '原作本人，保留原作特征' : '按正文和档案画脸');
      const positives = [...new Set(positive.filter(Boolean))];
      const posPlainSet = new Set(positives.map(t => plain(String(t).replace(/^\d+(?:\.\d+)?::|::$/g, ''))));
      const rawNegatives = [...new Set(removed)].filter(tag => !positives.includes(tag) && !posPlainSet.has(plain(tag)));
      const negatives = rawNegatives.filter(tag => !cancelledSet.has(plain(tag)));
      const cancelledRemoved = rawNegatives.filter(tag => cancelledSet.has(plain(tag)));
      return { positive: positives.join(', '), negative: negatives.join(', '), kept: [...new Set(kept)], removed: negatives,
        cancelledRemoved, weight: numWeight, differences: diff, reasons, source: { cid:source.cid, ctag:source.ctag, wtag:source.wtag, tags, fields:target.sources || {} } };
    }
    function canMatch(target) {
      const hair = target.primaryHairBit ?? primary(target.hairMask);
      return (target.genderMask === 1 || target.genderMask === 2) && hair !== 0 && primary(hair) === hair;
    }
    function hotMeta(idx) {
      const trait = traitAt(idx), flags = castingFlags[idx], hair = castingHair[idx];
      return { idx, cid:recordIds[idx], wtag:workAt(idx), trait, flags, genderMask:trait & 3, hairMask:trait & hairMask,
        primaryHairBit: primary(trait), eyeMask:trait & eyeMask, hairLength:lengths[hair & 3], hairStyle:hair & ~3,
        hairTone:tones[(flags & FLAGS.tone) >>> 5] };
    }
    function grade(target, meta, approximate) {
      if (!single(meta.genderMask) || !meta.primaryHairBit || target.genderMask && meta.genderMask !== target.genderMask ||
          target.primaryHairBit && meta.primaryHairBit !== target.primaryHairBit || meta.flags & (FLAGS.creature | FLAGS.costume) ||
          meta.tags?.some(tag => creature.test(tag)) || meta.ctag && costumeVariant('', meta.ctag)) return null;
      if (target.eyeMask && meta.eyeMask !== target.eyeMask && (!single(meta.eyeMask) || !single(target.eyeMask) ||
          (meta.eyeMask | target.eyeMask) & (1 << 24))) return null;
      const diff = differences(target, meta);
      if (diff.length && !approximate) return null;
      if (target.locked?.some(field => field === 'hairStyle' ? target.hairStyle & ~meta.hairStyle : target[field] && target[field] !== meta[field])) return null;
      return diff;
    }
    function compare(left, right) {
      return left.diff.length - right.diff.length || left.style - right.style || left.tone - right.tone ||
        left.length - right.length || left.features - right.features || left.tier - right.tier ||
        left.avoid - right.avoid || right.posts - left.posts || left.tie - right.tie || left.idx - right.idx;
    }
    function shortlist(sorted, size) {
      const counts = new Map(), chosen = [], spare = [], people = new Set();
      let bucket = '';
      for (const row of sorted) {
        const rank = [row.diff.length,row.style,row.tone,row.length,row.features,row.tier,row.avoid].join('/');
        if (rank !== bucket) {
          chosen.push(...spare.splice(0,size-chosen.length));
          if (chosen.length === size) break;
          bucket = rank;
        }
        const key = person(row.cid);
        if (people.has(key)) continue;
        people.add(key);
        const count = counts.get(row.wtag) || 0;
        if (count < 2) {
          chosen.push(row);
          counts.set(row.wtag, count + 1);
          if (chosen.length === size) break;
        } else spare.push(row);
      }
      return chosen.concat(spare.slice(0, size - chosen.length));
    }
    function candidate(meta, target, role, code, tier) {
      const plan = buildFacePlan(role, target, meta);
      const description = label(meta);
      const line = '#' + code + ' | ' + plan.positive + ' | uc:' + (plan.negative || '-') + ' | ' + description;
      return { ...meta, tags:meta.tags.slice(), features:meta.features.slice(), name:cleanDisplayCharName(records[meta.idx][0]),
        posts:postsAt(meta.idx), code, line, description, plan, tier, requiresConfirmation:tier === 'C',
        stripPos:(plan.positive.includes('::, ') ? plan.positive.split('::, ')[1]?.split(', ') : plan.positive.split(', ').slice([meta.ctag, meta.wtag].filter(Boolean).length)) || [], stripUc:plan.removed };
    }
    async function recommend(options, { usedCids = new Set(), activeCanonWorkTags = new Set(), recent = [], seed = 0 } = {}) {
      const target = { ...options, primaryHairBit:options.primaryHairBit ?? primary(options.hairMask) };
      const approximate = options.approximate ?? (options.strict ?? cfg.wardrobeStrictHairEye) === false;
      const size = options.limit || 8, hard = options.minPosts ?? (cfg.wardrobeMinPostsExplicit ? cfg.wardrobeMinPosts : 0);
      const maxPosts = Number(options.maxPosts) > 0 ? Number(options.maxPosts) : 0;
      const workFilter = (options.includeCats?.length || options.excludeCats?.length || options.includeWorks?.length || options.excludeWorks?.length)
        ? { includeCats: options.includeCats, excludeCats: options.excludeCats, includeWorks: options.includeWorks, excludeWorks: options.excludeWorks } : null;
      const threshold = ({ popular:300, all:0, balanced:50 })[cfg.wardrobeRange] ?? 50;
      const excluded = new Set([...usedCids,...cfg.blockedIds,...(options.excluded || [])].map(person));
      const avoid = new Set(recent), previous = new Set(options.previousCids || []);
      const token = generation, version = indexVersion, posts = recordPosts;
      const check = () => {
        if (token !== generation || version !== indexVersion || posts !== recordPosts || isDestroyed || options.cancelled?.()) throw new Error('查询已变化，请重试');
      };
      const exact = [], near = [], unresolved = [];
      function score(meta, diff) {
        const { idx, cid, wtag, flags } = meta;
        let tie = Math.imul(seed ^ idx, 0x45d9f3b);
        tie = Math.imul(tie ^ (tie >>> 16), 0x45d9f3b);
        const features = Number(target.glasses === true && !(flags & FLAGS.glasses)) + Number(target.ears === true && !(flags & FLAGS.ears)) +
          Number(!!target.accentHairMask && !(meta.accentHairMask & target.accentHairMask));
        return { idx,cid,wtag,diff,tie,features, style:Number(!!(target.hairStyle & ~meta.hairStyle)),
          tone:Number(!!target.hairTone && target.hairTone !== meta.hairTone), length:Number(!!target.hairLength && target.hairLength !== meta.hairLength),
          posts:postsAt(idx), tier:Number(postsAt(idx) < threshold), avoid:previous.has(cid) ? 2 : Number(avoid.has(cid)) };
      }
      function consider(meta) {
        const diff = grade(target, meta, approximate);
        if (diff) (diff.length ? near : exact).push(score(meta, diff));
      }
      let clock = performance.now(), count = 0;
      for (const idx of indices(target)) {
        if ((++count & 1023) === 0 && performance.now() - clock >= 6) { await pause(); check(); clock = performance.now(); }
        const cid = recordIds[idx], flags = castingFlags[idx], wtag = workAt(idx), p = postsAt(idx);
        if (!cid || idToIdx.get(cid) !== idx || excluded.has(person(cid)) || activeCanonWorkTags.has(wtag) ||
            flags & (FLAGS.creature | FLAGS.costume) || p < hard || (maxPosts && p > maxPosts) ||
            (workFilter && !matchesWorkFilter(wtag, workFilter))) continue;
        const hot = hotMeta(idx);
        if (target.genderMask && hot.genderMask && hot.genderMask !== target.genderMask ||
            target.primaryHairBit && (hot.hairMask & 4092) && !(target.primaryHairBit & hot.hairMask)) continue;
        if (flags & FLAGS.parsed && (!hot.genderMask || !hot.primaryHairBit && !(flags & FLAGS.review))) continue;
        if (!approximate && target.eyeMask && hot.eyeMask && target.eyeMask !== hot.eyeMask && single(hot.eyeMask)) continue;
        if (flags & FLAGS.review && (target.accentHairMask || !hot.primaryHairBit) || !hot.genderMask || !hot.primaryHairBit && !single(hot.hairMask) ||
            !(flags & FLAGS.parsed) && (target.hairLength || target.hairStyle || target.hairTone || target.glasses || target.ears)) unresolved.push(idx);
        else consider(hot);
      }
      let incomplete = false;
      for (let start = 0; start < unresolved.length; start += 64) {
        const batch = unresolved.slice(start,start + 64);
        const details = await readSkins(batch);
        check();
        for (const idx of batch) {
          const meta = details.get(idx);
          if (meta && !meta.unverified) consider(meta);
          else incomplete = true;
        }
        if (performance.now() - clock >= 6) { await pause(); check(); clock = performance.now(); }
      }
      async function verify(pool, isNear) {
        pool.sort(compare);
        const seen = new Set(), checked = [];
        for (;;) {
          const next = shortlist(pool.filter(row => !seen.has(row.idx)), size - checked.length);
          if (!next.length) break;
          const metas = await readSkins(next.map(row => row.idx));
          check();
          for (const row of next) {
            seen.add(row.idx);
            const meta = metas.get(row.idx);
            if (!meta || meta.unverified) { incomplete = true; continue; }
            if (!meta.ctag) continue;
            const diff = grade(target, meta, approximate);
            if (!diff) continue;
            if (!isNear && diff.length) { near.push(score(meta,diff)); continue; }
            if (isNear !== !!diff.length || checked.some(item => person(item.cid) === person(meta.cid))) continue;
            checked.push({ ...score(meta,diff), meta });
          }
          if (checked.length >= size) break;
        }
        return checked.map((row, idx) => candidate(row.meta, target, options.role || {}, 'C' + String(idx+1).padStart(2,'0'), isNear ? 'C' : row.tier ? 'B' : 'A'));
      }
      const matched = await verify(exact, false);
      const similar = approximate ? await verify(near, true) : [];
      return { exact:matched, near:similar, incomplete };
    }
    function assign(pools, reserved = []) {
      const taken = new Set([...reserved].map(person)), owner = new Map(), result = new Map();
      const entries = pools instanceof Map ? [...pools] : Object.entries(pools);
      const choices = new Map(entries.map(([name, list]) => [name,list.filter(item => !item.requiresConfirmation && !taken.has(person(item.cid || item)))]));
      function place(name, seen) {
        const list = choices.get(name);
        for (const move of [false,true]) for (const item of list) {
          const key = person(item.cid || item);
          if (seen.has(key) || owner.has(key) !== move) continue;
          seen.add(key);
          if (!move || place(owner.get(key), seen)) {
            result.set(name, item);
            owner.set(key, name);
            return true;
          }
        }
        return false;
      }
      for (const [name] of [...choices].sort((left,right) => left[1].length - right[1].length)) place(name,new Set());
      return result;
    }
    return { CASTING_SCHEMA_VERSION, STYLE, FLAGS, lengths, styles, hairNames, eyeNames, encode, hairBits, toneOf, primary, label, sketch, translateAtom, matchesWorkFilter, clampWeight,
      maskToEyeTag, maskToHairTag, maskToStyleTag, extractActorEyeAndHairTags, getCachedSkin,
      rebuild, rebuildAsync, hydrate, pauseHydration, person, indices, traitAt, workAt, postsAt, identityTags, readSkins, grade, canMatch, candidate,
      buildFacePlan, recommend, assign, get castingHair() { return castingHair; }, get castingFlags() { return castingFlags; },
      get progress() { return { pending, total:records.length, ready }; } };
  })();
