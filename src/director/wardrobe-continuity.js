  // 只读裁决和协议转换。不触碰聊天原文、世界书或外部 DNA 库。
  const WardrobeContinuity = (() => {
    const S = WardrobeSnapshots;
    const stripSaves = s => s.replace(/<wardrobe_save>[\s\S]*?<\/wardrobe_save>/gi, '');
    const wrapRelay = s => '<!-- FG_WARDROBE_BEGIN -->\n' + s + '\n<!-- FG_WARDROBE_END -->';
    const relayBlock = /<!--\s*FG_WARDROBE_BEGIN\s*-->[\s\S]*?<!--\s*FG_WARDROBE_END\s*-->/g;
    function cleanHistory(s) {
      return s.replace(/<历史剧情正文>[\s\S]*?<\/历史剧情正文>/g, stripSaves)
        .replace(/<历史前文>[\s\S]*?<\/历史前文>/g, block => {
          const i = block.search(/<世界书|<world_info\b|\[World Info\]|[\[【]世界书|\{\{世界书|<!--\s*FG_WARDROBE_BEGIN/i);
          return i < 0 ? block : stripSaves(block.slice(0, i)) + block.slice(i);
        });
    }
    function mapPrompt(prompt, transform) {
      if (typeof prompt === 'string') return transform(prompt);
      if (Array.isArray(prompt)) return prompt.map(m => mapPrompt(m, transform));
      if (prompt && typeof prompt === 'object') {
        if (Object.hasOwn(prompt, 'content')) return { ...prompt, content: mapPrompt(prompt.content, transform) };
        if (typeof prompt.text === 'string') return { ...prompt, text: transform(prompt.text) };
      }
      return prompt;
    }
    function sourceText(prompt) {
      const texts = [];
      mapPrompt(prompt, s => { texts.push(s); return s; });
      const found = [...texts.join('\n').matchAll(/<待编译源文本>((?:(?!<待编译源文本>)[\s\S])*?)<\/待编译源文本>/g)];
      return found.at(-1)?.[1]?.trim() || '';
    }
    function requestCopy(payload, record, relay, { injectIfMissing = false } = {}) {
      const copy = { ...payload };
      if (record?.targetFloorId != null) copy.floorId = record.targetFloorId;
      else delete copy.floorId;
      if (payload.prompt != null) {
        let replaced = false;
        let next = mapPrompt(payload.prompt, text => {
          const cleaned = cleanHistory(text);
          if (relay == null) return cleaned;
          return cleaned.replace(relayBlock, () => {
            replaced = true;
            return relay ? wrapRelay(relay) : '';
          });
        });
        if (injectIfMissing && relay && !replaced) {
          let injected = false;
          next = mapPrompt(next, text => {
            if (injected || !text.includes('<待编译源文本>')) return text;
            const at = text.lastIndexOf('<待编译源文本>');
            injected = true;
            return text.slice(0, at) + wrapRelay(relay) + '\n' + text.slice(at);
          });
        }
        copy.prompt = next;
      }
      return copy;
    }
    function matchesBody(frame, body, len, hash, chat) {
      if (!frame) return false;
      if (frame.body !== undefined) return frame.body === body;
      if (frame.bodyLen !== len || frame.bodyHash !== hash) return false;
      const m = chat?.[frame.floorId];
      return !!m && S.messageBody(m.mes) === body;
    }
    function locate(payload, frames, explicit, verified, ctx = stAdapter.getContext()) {
      if (frames.has(explicit)) return { targetFloorId: explicit, confidence: 'explicit' };
      const unknown = { targetFloorId: null, confidence: 'unknown' };
      const op = verified && S.matchesFrame(verified, frames.get(verified.floorId))
        ? { targetFloorId: verified.floorId, confidence: 'operation' } : null;
      // 先整体去掉可能跨行的思考、图片与存档块，再保留归一化后的自然段边界。
      const rawLines = S.messageBody(sourceText(payload.prompt), true);
      const parts = rawLines.split('\n').filter(Boolean);
      const body = parts.join('');
      if (!body) return op || unknown;
      const len = body.length, hash = S.fnv1aHex8(body), chat = ctx?.chat;
      const hits = new Set();
      const decide = confidence => hits.size === 1 ? { targetFloorId: hits.values().next().value, confidence }
        : op && hits.has(op.targetFloorId) ? op : unknown;
      for (const f of frames.values()) if (matchesBody(f, body, len, hash, chat)) hits.add(f.floorId);
      if (hits.size) return decide('unique');
      for (const [id, rawRx] of cachedRegexFloors(chat)) {
        if (frames.has(id) && S.messageBody(rawRx) === body) hits.add(id);
      }
      if (hits.size) return decide('regex_cache');
      if (len < 16) return unknown;
      // 允许正则删去段间折叠块，或对个别词做谐音/Emoji 局部替换；最新楼仍须排除历史重复。
      const order = new Set([op?.targetFloorId, S.detectLatestAiFloorId(ctx), ...frames.keys()]);
      const clauses = len >= 48
        ? rawLines.split(/[\n。！？!?；;…，,*#]+|[\u2600-\u27BF\uFE0F\u200D]|[\uD800-\uDFFF]+/).filter(c => c.length >= 6)
        : [];
      const clauseTotal = clauses.reduce((sum, c) => sum + c.length, 0);
      const minLen = clauseTotal >= 48 ? Math.floor(len * 0.5) : len;
      const fuzzyHits = new Set();
      for (const id of order) {
        const f = frames.get(id);
        if (!f || f.bodyLen < minLen) continue;
        const text = f.body ?? S.messageBody(chat?.[id]?.mes);
        if (f.bodyLen >= len) {
          let pos = 0;
          for (const part of parts) {
            pos = text.indexOf(part, pos);
            if (pos < 0) break;
            pos += part.length;
          }
          if (pos >= 0) {
            hits.add(id);
            if (hits.size > 1) break;
            continue;
          }
        }
        if (!hits.size && clauseTotal >= 48 && fuzzyHits.size < 2) {
          let pos = 0, matched = 0;
          for (const c of clauses) {
            const at = text.indexOf(c, pos);
            if (at >= 0) { matched += c.length; pos = at + c.length; }
          }
          if (matched >= 48 && matched / clauseTotal >= 0.72) fuzzyHits.add(id);
        }
      }
      if (hits.size) return decide('regex_subset');
      if (fuzzyHits.size) {
        for (const id of fuzzyHits) hits.add(id);
        return decide('regex_subset');
      }
      return unknown;
    }

    function history(store, target, frames) {
      return Object.values(store.floorSnapshots).filter(s => target != null && s.floorId <= target &&
        (!s.messageFingerprint || S.matchesFrame(s, frames.get(s.floorId)))).sort((a, b) => b.floorId - a.floorId);
    }
    function sceneAt(store, rows, target, frames, ttl, live = false) {
      const state = store.sceneState;
      if (state.isLocked) return { scenePrompt: store.latestScenePrompt, confirmedFloorId: state.confirmedFloorId };
      const row = rows.find(s => s.scene || s.sceneCleared);
      const local = store.latestSceneFloorId >= 0 && store.latestSceneFloorId <= target;
      const useLive = local && (live || !row || row.floorId < store.latestSceneFloorId);
      const confirmedFloorId = useLive ? state.confirmedFloorId ?? store.latestSceneFloorId : row?.confirmedFloorId;
      const value = useLive ? store.latestScenePrompt : row?.scene;
      const age = S.age(frames, confirmedFloorId, target);
      return { scenePrompt: value && age < ttl ? value : '', confirmedFloorId, age, expired: !!value && age >= ttl };
    }
    function decide(role, choice, current, rows, name, form, target, frames, reroll, dnaRole, dnaClothHash = '') {
      const { hangerKey: key } = choice;
      const compatible = rows.map(s => s.roles[name]).filter(r => r && r.formName === form);
      const snap = compatible.find(r => Object.keys(r.outfits).length);
      const eligible = reroll && !current.locked && !current.dirty && snap?.activeHangerKey === key &&
        (role.intentRev || 0) <= snap.intentRev;
      const fromSnap = Boolean(eligible && snap.outfits[key]);
      let selected = (fromSnap && snap.outfits[key]) || ((current.locked || !current.dirty) && current.hanger);
      if (dnaRole && key === 'base' && !current.locked && selected) {
        const df = dnaRole.fields || {}, dp = dnaRole.parts?.outfit || {};
        const hasDnaOutfit = Boolean(dp.upper || dp.lower || dp.current || df['上半身服装'] || df['下半身服装'] || df['当前衣着/装扮'] || df['服装DNA']);
        const sameText = ['上半身服装', '下半身服装'].some(k => df[k]) &&
          String(selected.upper || '').trim() === String(df['上半身服装'] || '').trim() &&
          String(selected.lower || '').trim() === String(df['下半身服装'] || '').trim();
        const hashMismatch = Boolean(selected.dnaHash && ((dnaClothHash && selected.dnaHash !== dnaClothHash) ||
          (role.storyDnaHash && selected.dnaHash !== role.storyDnaHash)));
        const legacyUnstampedMismatch = Boolean(fromSnap && !selected.source && !selected.dnaHash && hasDnaOutfit && !sameText);
        if (selected.source === 'local_no_dna' || legacyUnstampedMismatch || (!fromSnap && hasDnaOutfit && !sameText && hashMismatch)) {
          selected = null;
        }
      }
      const lockedHanger = selected && S.formatThreePartOutfit(selected)
        ? { upper: selected.upper || '', lower: selected.lower || '', details: selected.details || '' } : null;
      const outfitAction = lockedHanger ? 'replace' : key !== 'base' || current.dirty ? 'clear' : 'inherit';
      const prop = rows.find(s => s.roles[name]?.formName === form && s.roles[name].propPrompt !== undefined);
      const propPrompt = prop ? S.resolveCarryOverProp({ lastPropPrompt: prop.roles[name].propPrompt, lastPropFloorId: prop.floorId }, target, frames)
        : S.resolveCarryOverProp(role, target, frames);
      const eqRow = rows.find(s => s.roles[name]?.formName === form && s.roles[name].equipPrompt !== undefined);
      const rawEq = eqRow ? eqRow.roles[name].equipPrompt : (role.weaponEquipment || '');
      const equipPrompt = rawEq && rawEq !== 'none' ? rawEq : '';
      const dnaEq = dnaRole?.parts?.weaponEquipment || dnaRole?.fields?.['武器装备DNA'] || '';
      return { ...choice, formName: form, intentRev: role.intentRev || 0, lockedHanger, outfitAction, propPrompt,
        clearProp: !propPrompt && !!(prop || reroll || dnaRole?.parts?.roleProps || role.lastPropPrompt),
        equipPrompt, clearEquip: !equipPrompt && !!(eqRow || (reroll && dnaEq)) };
    }

    // 两条写入路径共用同一个解析器。保留旧协议里的普通竖线，只截掉配色列。
    function parseOutfit(value) {
      const [slot, ...rest] = value.split('|');
      const hk = WardrobeThemes.normalizeHangerKey(slot.trim());
      if (!hk || !rest.length) return null;
      const cut = rest.findIndex((part, i) => i > 0 && (WardrobeThemes.isSaveTagSegment(part) || /^\s*(?:[ABC]|base)\s*[,，]/i.test(part)));
      const tags = cut < 0 ? {} : WardrobeThemes.parseSaveTagSegment(rest[cut]);
      const text = (cut < 0 ? rest : rest.slice(0, cut)).join('|').trim();
      const hanger = S.parseThreePartOutfit(text, { ...tags, paletteVer: 1, subType: tags.subType || slot.trim().match(/#([ABC])$/i)?.[1] });
      return hanger && S.formatThreePartOutfit(hanger) ? { hk, hanger } : null;
    }
    function parseAnswer(raw) {
      const lines = [];
      const answer = String(raw || '').replace(/<(think|thinking|reasoning|director_thinking)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
      for (const block of answer.matchAll(/<wardrobe_save>([\s\S]*?)<\/wardrobe_save>/gi)) {
        for (const rawLine of block[1].split(/\r?\n/)) {
          const line = rawLine.trim().replace(/^[-*•]\s*/, '');
          const scene = line.match(/^@scene\s*\|(.+)$/i);
          if (scene) { lines.push({ kind: 'scene', value: scene[1].trim() }); continue; }
          const m = line.match(/^@(canon|cast|look|save|prop|equip|alias)\s*\|([^|]+)\|(.+)$/i);
          if (!m) continue;
          const kind = m[1].toLowerCase(), value = m[3].trim();
          const outfit = kind === 'save' ? parseOutfit(value) : null;
          if (kind !== 'save' || outfit) lines.push({ kind, name: m[2].trim(), value, outfit });
        }
      }
      // 先建外貌、应用剧情原装，再处理联动衣架。两种回传顺序得到相同的版本和快照。
      const rank = l => l.kind !== 'save' ? 0 : l.outfit.hk === 'base' ? 1 : 2;
      return { answer, lines: lines.sort((a, b) => rank(a) - rank(b)) };
    }
    // 仅以最后一幅正片的正向角色槽判断。多人场景无法归属、负面词、彩蛋均不能当作变貌证据。
    function conflictsWithAppearance(answer, name, hit, single) {
      if (!hit) return false;
      const main = [...answer.matchAll(/<image\b([^>]*)>([\s\S]*?)<\/image>/gi)]
        .filter(m => !/彩蛋|(?:^|\W)(?:egg|bonus)(?:\W|$)/i.test(m[1] + ' ' + (m[2].match(/<title[^>]*>(.*?)<\//)?.[1] || '')));
      const image = main.at(-1)?.[2]?.replace(/<(uc|negative|Tag_think)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
      if (!image) return false;
      const slots = [...image.matchAll(/<character_(\d+)>([\s\S]*?)<\/character_\1>/gi)];
      const slot = slots.find(m => m[2].includes(name)) || (slots.length === 1 && single && slots[0]);
      if (slots.length && !slot || !slots.length && !single && !image.includes(name)) return false;
      const positive = slot?.[2] || image;
      const old = hit.parts?.head || {};
      for (const [part, value] of [['hair', old.hairColor || hit.headSlots?.发色], ['eyes', old.eyes || hit.headSlots?.瞳色]]) {
        const color = new RegExp('\\b(black|white|red|blue|green|grey|gray|brown|silver|blonde?|pink|purple|golden|yellow|orange) (?:slit )?' + part + '\\b', 'gi');
        const read = t => [...String(t || '').replace(/_/g, ' ').matchAll(color)].map(m => m[1].toLowerCase().replace('grey', 'gray').replace('blonde','blond'));
        const a = read(value), b = read(positive);
        if (a.length === 1 && b.length === 1 && a[0] !== b[0]) return true;
      }
      return false;
    }

    return { conflictsWithAppearance, wrapRelay, stripSaves, requestCopy, locate, history, sceneAt, decide, parseAnswer };
  })();
