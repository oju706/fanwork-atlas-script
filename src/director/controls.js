  // 通用正文生图预设精简适配与轻量开放协议 Director Schema v1 (director/controls.js)
  // 原则：能不动就不动，只读写白名单目标宏值与明确常驻开关，逐字节保留预设其余内容。
  const DirectorControls = (() => {
    const SCHEMA_KEY = 'zhj_director_schema';
    const MAX_SCHEMA_CONTROLS = 6;
    const PIPELINE_VAR_SET = new Set([
      'think_tag', 'payload_tag', 'hidden_tag', 'ide_workspace', 'ide_compiler_cmd',
      'terminal_commands', 'tool_name', 'buffer_content',
    ]);
    const PIPELINE_VAR_RE = /(?:^|_)(?:tag|cmd|commands|workspace|pipe|sink|tool|schema|prompt)$/i;
    const TECH_ENTRY_RE = /ToolCall|引导|协议|模板|强制工具|思维链|管道|\bCOT\b|防截断|配置中心|系统声明|末尾工具返回|占位|示例|词库/i;
    const STANDALONE_EGG_NAME_RE = /^(?:[#*\s🎨✨⚙️📌]*)(?:彩蛋系统|彩蛋模式|末尾彩蛋|彩蛋模块|彩蛋规则|彩蛋)(?:\s*[（(][^）)]*[）)])?$/;
    const EGG_VALUE_PAIRS = [
      ['开', '关'],
      ['开启', '关闭'],
      ['true', 'false'],
      ['1', '0'],
      ['on', 'off'],
      ['yes', 'no'],
    ];
    const EGG_COUNT_VARS = ['彩蛋数量', '彩蛋张数', 'egg_count', 'eggCount', 'bonus_count'];
    const EGG_COUNT_CHIPS = ['1', '2', '3', '4', '5'];
    const MACRO_FORBIDDEN_RE = /\{@|@\}|\{\{|\}\}|::|[\r\n]/;

    const GUIDE_IDS = 'sys req ack act tool-desc field-desc tool-return'.split(' ').map(s => 'ate-toolcall-guide-' + s);
    const FORCED_ID = 'entry_ide_forced_tool_switch';
    const toolKeys = Object.freeze(['toolCallGuide', 'forcedTool']);
    function isAlwaysEntry(entry) {
      // 工具条目只允许整组切换，不能再被通用宏或 Schema 当成独立的写入目标。
      return Boolean(entry && typeof entry === 'object' && !GUIDE_IDS.includes(entry.id) && entry.id !== FORCED_ID &&
        (!entry.triggerMode || entry.triggerMode === 'always'));
    }
    function isEnabledAlways(entry) {
      return isAlwaysEntry(entry) && entry.enabled !== false;
    }
    function isPipelineVar(name) {
      const k = String(name || '').trim();
      return !k || PIPELINE_VAR_SET.has(k.toLowerCase()) || PIPELINE_VAR_RE.test(k);
    }
    function isSchemaEntry(entry) {
      if (!entry || typeof entry !== 'object') return false;
      const nm = typeof entry.name === 'string' ? entry.name.trim() : '';
      return entry.id === SCHEMA_KEY || nm === SCHEMA_KEY;
    }
    function isSafeMacroValue(val) {
      if (typeof val !== 'string') return false;
      const t = val.trim();
      return Boolean(t) && t.length <= 240 && !MACRO_FORBIDDEN_RE.test(t);
    }

    // 用等宽空格遮罩注释，确保正则命中的起止下标与原文完全一致，且注释中的宏不被误识别。
    function maskComments(content) {
      const src = String(content || '');
      const blank = m => m.replace(/[^\r\n]/g, ' ');
      return src
        .replace(/\/\/\*[\s\S]*?\*\/\//g, blank)
        .replace(/<!--[\s\S]*?-->/g, blank)
        .replace(/\/\/\*[^\r\n]*/g, blank);
    }

    function escapeReg(str) {
      return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function findSetvarMatches(content, varName, allowMultiline = false) {
      const src = String(content || '');
      const masked = maskComments(src);
      const key = escapeReg(varName);
      const re = new RegExp(`(\\{@setvar::${key}::|\\{\\{setvar::${key}::)([\\s\\S]*?)(@\\}|\\}\\})`, 'g');
      const out = [];
      let m;
      while ((m = re.exec(masked)) !== null) {
        const open = m[1];
        const close = m[3];
        const style = open.startsWith('{@') ? 'at' : 'curly';
        if ((style === 'at' && close !== '@}') || (style === 'curly' && close !== '}}')) continue;
        const rawStart = m.index + open.length;
        const rawEnd = rawStart + m[2].length;
        const rawVal = src.slice(rawStart, rawEnd);
        if (allowMultiline ? /\{@|\{\{/.test(rawVal) : /\{@|\{\{|[\r\n]/.test(rawVal)) return null;
        const trimmed = rawVal.trim();
        if (!trimmed) return null;
        const lead = rawVal.indexOf(trimmed);
        out.push({
          style,
          macroStart: m.index,
          macroEnd: m.index + m[0].length,
          valStart: rawStart + lead,
          valEnd: rawStart + lead + trimmed.length,
          value: trimmed,
        });
      }
      return out;
    }

    function findGetvarCount(content, varName) {
      const masked = maskComments(content);
      const key = escapeReg(varName);
      const re = new RegExp(`\\{@getvar::${key}@\\}|\\{\\{getvar::${key}\\}\\}`, 'g');
      let count = 0;
      while (re.exec(masked)) count++;
      return count;
    }

    function detectMacroStyle(content) {
      const masked = maskComments(content);
      if (masked.includes('{@setvar::')) return 'at';
      if (masked.includes('{{setvar::')) return 'curly';
      return 'at';
    }

    function formatSetvarLine(style, key, value) {
      return style === 'curly' ? `{{setvar::${key}::${value}}}` : `{@setvar::${key}::${value}@}`;
    }

    function inferTogglePair(val) {
      const low = String(val || '').trim().toLowerCase();
      for (const [on, off] of EGG_VALUE_PAIRS) {
        if (low === on.toLowerCase() || low === off.toLowerCase()) return [on, off];
      }
      return null;
    }

    function replaceMacroSpan(content, slot, nextValue) {
      return content.slice(0, slot.valStart) + nextValue + content.slice(slot.valEnd);
    }

    function collectWatched(items) {
      const seen = new Set();
      const watched = [];
      for (const item of items) {
        if (!item || seen.has(item)) continue;
        seen.add(item);
        watched.push({ item, id: item.id, name:item.name, content: item.content, enabled: item.enabled !== false });
      }
      return watched;
    }

    function cleanSwitchTitle(raw) {
      return String(raw || '')
        .replace(/^#+\s*/, '')
        .replace(/^条目[^\s：:]*[：:]\s*/, '')
        .replace(/【开关】\s*/g, '')
        .trim();
    }

    function stripHeadingPrefix(raw) {
      return String(raw || '').replace(/^#+\s*/, '').trim();
    }

    function hasOpenCloseSemantics(contents, varName) {
      const key = escapeReg(varName);
      const zhRe = new RegExp(`getvar::${key}(?:@\\}|\\}\\})?[^\\r\\n]{0,24}(?:==|!=)\\s*['"]?(?:开|关)['"]?|['"]?(?:开|关)['"]?\\s*(?:==|!=)[^\\r\\n]{0,24}getvar::${key}`);
      const nonZhRe = new RegExp(`getvar::${key}(?:@\\}|\\}\\})?[^\\r\\n]{0,24}(?:==|!=)\\s*['"]?(?:true|false|1|0|on|off)['"]?`, 'i');
      let hasZh = false;
      for (const c of contents) {
        const masked = maskComments(c);
        if (nonZhRe.test(masked)) return false;
        if (zhRe.test(masked)) hasZh = true;
      }
      return hasZh;
    }

    function originalKey(presetName, variable) {
      return variable === '生图数量' ? presetName : `${presetName}::${variable}`;
    }

    function resolveEggStateFromControls(controls) {
      for (const c of controls) {
        if (c.isEgg) {
          if (c.kind === 'egg-setup') return 'unset';
          if (c.kind === 'toggle') return c.value === c.on ? '开' : '关';
          if (c.kind === 'entry') return c.enabled ? '开' : '关';
        }
      }
      return null;
    }

    function buildEntryIndex(entries) {
      const map = new Map();
      const dupes = new Set();
      for (const e of entries) {
        if (!e || typeof e.id !== 'string' || !e.id) continue;
        if (map.has(e.id)) dupes.add(e.id);
        else map.set(e.id, e);
      }
      return { map, dupes };
    }

    function detectToolCallBundle(entries) {
      if (!Array.isArray(entries)) return null;
      const { map, dupes } = buildEntryIndex(entries);
      const snapshot = id => {
        const item = map.get(id);
        if (!item || dupes.has(id) || typeof item.enabled !== 'boolean') return null;
        if (item.triggerMode !== 'always' && !(id === FORCED_ID && item.triggerMode == null)) return null;
        return { item, id, enabled: item.enabled, content: item.content, index: entries.indexOf(item) };
      };
      const toolGuideEntries = GUIDE_IDS.map(snapshot), forcedToolEntry = snapshot(FORCED_ID);
      if (toolGuideEntries.includes(null) || (map.has(FORCED_ID) && !forcedToolEntry)) return null;
      const enabledCount = toolGuideEntries.filter(e => e.enabled).length;
      return { toolGuideEntries, forcedToolEntry, enabledCount, state: enabledCount === 7 ? 'on' : enabledCount ? 'partial' : 'off' };
    }

    function attachToolCallBundle(target, bundle) {
      if (bundle) {
        const { toolGuideEntries, forcedToolEntry, state, enabledCount } = bundle;
        Object.assign(target, { toolGuideEntries, forcedToolEntry });
        Object.assign(target.state, { toolCallGuide: state, toolGuideCount: enabledCount });
        if (forcedToolEntry) target.state.forcedTool = forcedToolEntry.enabled;
      }
      return target;
    }

    // 单击和方案批量应用共用一次写入计划。不经过配置中心、宏替换或门控修复。
    function planToolCallBundle(bundle, action) {
      const patch = action.kind ? { [action.kind]: action.value } : action;
      const keys = toolKeys.filter(k => Object.hasOwn(patch, k));
      const changes = [];
      if (!keys.length) return { changes, matched: 0 };
      const { toolGuideEntries: guides, forcedToolEntry: forced } = bundle || {};
      if (!guides || keys.some(k => typeof patch[k] !== 'boolean') || (keys.includes('forcedTool') && !forced))
        throw new Error('当前预设不支持此工具开关。');
      const set = (entry, value) => {
        if (entry.enabled !== value) changes.push({ item: entry.item, key: 'enabled', value });
      };
      const guide = keys.includes('toolCallGuide') ? patch.toolCallGuide : null;
      if (guide != null) for (const e of guides) set(e, guide);
      if (guide === false && forced) set(forced, false);
      else if (keys.includes('forcedTool')) {
        if (!guide && !guides.every(e => e.enabled)) throw new Error('请先全开 ToolCall 引导。');
        set(forced, patch.forcedTool);
      }
      return { changes, matched: keys.length };
    }

    // ==================== 第二档：Director Schema v1 ====================
    const schemaAdapter = {
      id: 'schema-v1',
      matches(entries) {
        return Array.isArray(entries) && entries.some(e => isSchemaEntry(e) && e.enabled === false);
      },
      inspect(entries, ctxData = {}) {
        const schemaEntries = entries.filter(e => isSchemaEntry(e));
        if (schemaEntries.length !== 1 || schemaEntries[0].enabled !== false) {
          return { fallback: true, schemaWarning: '检测到重复或未关闭的 zhj_director_schema 条目，已安全回退通用模式。' };
        }
        const schemaEntry = schemaEntries[0];
        let parsed;
        try {
          parsed = JSON.parse(String(schemaEntry.content || ''));
        } catch {
          return { fallback: true, schemaWarning: 'zhj_director_schema JSON 格式有误，已安全回退通用模式。' };
        }
        if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.controls)) {
          return { fallback: true, schemaWarning: 'zhj_director_schema 版本或结构无效，已安全回退通用模式。' };
        }

        const { map, dupes } = buildEntryIndex(entries);
        const controls = [];
        const watchedItems = [schemaEntry];
        const rawList = parsed.controls.slice(0, MAX_SCHEMA_CONTROLS);
        let skipped = 0;

        for (let i = 0; i < rawList.length; i++) {
          const def = rawList[i];
          if (!def || typeof def !== 'object') { skipped++; continue; }
          const type = def.type;
          const id = `schema_${i}_${type}`;

          if (type === 'count' || type === 'toggle') {
            const entryId = typeof def.entryId === 'string' ? def.entryId : '';
            const variable = typeof def.variable === 'string' ? def.variable.trim() : '';
            if (!entryId || dupes.has(entryId) || isPipelineVar(variable)) { skipped++; continue; }
            const entry = map.get(entryId);
            if (!entry || entry === schemaEntry || !isEnabledAlways(entry)) { skipped++; continue; }
            const matches = findSetvarMatches(entry.content, variable);
            if (!matches || matches.length !== 1) { skipped++; continue; }
            const slot = matches[0];
            if (type === 'count') {
              const origKey = originalKey(ctxData.presetName, variable);
              const orig = ctxData.originals?.[origKey];
              const originalValue = typeof orig === 'string' && orig ? orig : slot.value;
              const label = (typeof def.label === 'string' && def.label.trim()) || variable;
              const isEggCnt = EGG_COUNT_VARS.includes(variable) || /彩蛋|egg/i.test(label);
              controls.push({
                id, kind: 'count', label,
                variable, value: slot.value, originalValue, origKey, hasProseRuleHint: false,
                entry, slot, isEgg: false, isEggCount: isEggCnt,
                chips: isEggCnt ? EGG_COUNT_CHIPS : null,
              });
              watchedItems.push(entry);
            } else {
              const on = typeof def.on === 'string' ? def.on.trim() : '';
              const off = typeof def.off === 'string' ? def.off.trim() : '';
              if (!isSafeMacroValue(on) || !isSafeMacroValue(off) || on === off) { skipped++; continue; }
              const label = (typeof def.label === 'string' && def.label.trim()) || variable;
              const isEgg = variable === '彩蛋开关' || /彩蛋/.test(label);
              controls.push({
                id, kind: 'toggle', label, variable, on, off, value: slot.value,
                entry, slot, isEgg,
              });
              watchedItems.push(entry);
            }
          } else if (type === 'entry') {
            const entryId = typeof def.entryId === 'string' ? def.entryId : '';
            if (!entryId || dupes.has(entryId)) { skipped++; continue; }
            const entry = map.get(entryId);
            if (!entry || entry === schemaEntry || !isAlwaysEntry(entry)) { skipped++; continue; }
            const label = (typeof def.label === 'string' && def.label.trim()) || cleanSwitchTitle(entry.name) || entryId;
            controls.push({
              id, kind: 'entry', label, enabled: entry.enabled !== false, entry,
              isEgg: /彩蛋/.test(label),
            });
            watchedItems.push(entry);
          } else if (type === 'exclusive') {
            const opts = Array.isArray(def.options) ? def.options : [];
            if (opts.length < 2 || opts.length > 6) { skipped++; continue; }
            const resolved = [];
            const usedIds = new Set();
            let ok = true;
            for (const opt of opts) {
              const entryId = typeof opt?.entryId === 'string' ? opt.entryId : '';
              const optLabel = typeof opt?.label === 'string' ? opt.label.trim() : '';
              if (!entryId || !optLabel || usedIds.has(entryId) || dupes.has(entryId)) { ok = false; break; }
              const entry = map.get(entryId);
              if (!entry || entry === schemaEntry || !isAlwaysEntry(entry)) { ok = false; break; }
              usedIds.add(entryId);
              resolved.push({ label: optLabel, key: typeof opt.key === 'string' ? opt.key : '', entryId, entry, enabled: entry.enabled !== false });
            }
            if (!ok) { skipped++; continue; }
            const active = resolved.filter(o => o.enabled);
            controls.push({
              id, kind: 'exclusive',
              label: (typeof def.label === 'string' && def.label.trim()) || '模式选择',
              options: resolved,
              activeEntryId: active.length === 1 ? active[0].entryId : null,
              isEgg: false,
            });
            for (const o of resolved) watchedItems.push(o.entry);
          } else {
            skipped++;
          }
          const ctrl = controls[controls.length - 1];
          if (ctrl?.id === id) ctrl.stable = [def.key,def.id].find(k => typeof k === 'string' && k.trim()) || '';
        }

        if (!controls.length) {
          return { fallback: true, schemaWarning: 'zhj_director_schema 未包含有效控件，已安全回退通用模式。' };
        }

        const watched = collectWatched(watchedItems);
        const publicControls = controls.map(c => ({ ...toPublicControl(c), stable: c.stable, entryId: c.entry?.id }));
        return attachToolCallBundle({
          watched,
          controls,
          schemaEntry,
          state: {
            tierLabel: 'Schema 扩展',
            author: typeof parsed.author === 'string' ? parsed.author.trim() : '',
            activeEntries: entries.filter(e => e && e.enabled !== false).length,
            totalEntries: entries.length,
            controls: publicControls,
            eggState: resolveEggStateFromControls(publicControls),
            skippedControls: skipped,
          },
        }, detectToolCallBundle(entries));
      },
      plan: planControls, planBatch,
    };

    // ==================== 第三档：通用预设精简适配 ====================
    const genericAdapter = {
      id: 'generic',
      matches: entries => Array.isArray(entries),
      inspect(entries, ctxData = {}) {
        const controls = [];
        const watchedItems = [];

        // 1) 生图数量（仅唯一常驻启用声明，保留原文字符串）
        const countHits = [];
        let hasCountGetvar = false;
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          if (!isEnabledAlways(e)) continue;
          const ms = findSetvarMatches(e.content, '生图数量');
          if (ms === null) { countHits.push({ invalid: true }); break; }
          for (const slot of ms) countHits.push({ entry: e, index: i, slot });
          if (findGetvarCount(e.content, '生图数量') > 0) hasCountGetvar = true;
        }
        let countHit = null;
        if (countHits.length === 1 && !countHits[0].invalid) {
          countHit = countHits[0];
          const origKey = originalKey(ctxData.presetName, '生图数量');
          const orig = ctxData.originals?.[origKey];
          const originalValue = typeof orig === 'string' && orig ? orig : countHit.slot.value;
          controls.push({
            id: 'gen_count',
            kind: 'count',
            label: '生图数量',
            variable: '生图数量',
            value: countHit.slot.value,
            originalValue,
            origKey,
            hasProseRuleHint: !hasCountGetvar,
            entry: countHit.entry,
            slot: countHit.slot,
            isEgg: false,
          });
          watchedItems.push(countHit.entry);
        }

        // 2) 预设彩蛋（4 档零侵入识别：A 明确 setvar / B 独立常驻条目 / C 孤儿 getvar 首次安全配置 / D 无彩蛋不显示）
        const eggSetHits = [];
        const eggGetEntries = [];
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          if (!isEnabledAlways(e)) continue;
          const ms = findSetvarMatches(e.content, '彩蛋开关');
          if (ms === null) { eggSetHits.push({ invalid: true }); break; }
          for (const slot of ms) eggSetHits.push({ entry: e, index: i, slot });
          if (findGetvarCount(e.content, '彩蛋开关') > 0) eggGetEntries.push({ entry: e, index: i });
        }

        if (eggSetHits.length === 1 && !eggSetHits[0].invalid) {
          const hit = eggSetHits[0];
          const pair = inferTogglePair(hit.slot.value);
          if (pair) {
            controls.push({
              id: 'gen_egg',
              kind: 'toggle',
              label: '预设末尾彩蛋',
              variable: '彩蛋开关',
              on: pair[0],
              off: pair[1],
              value: hit.slot.value,
              entry: hit.entry,
              slot: hit.slot,
              isEgg: true,
            });
            watchedItems.push(hit.entry);
          }
        } else if (eggSetHits.length === 0 && eggGetEntries.length > 0) {
          // 情况 C（如大乘初期）：默认打开零写入；核对唯一常驻配置中心且位于所有引用之前 + 明确开/关语义
          const earliestRef = eggGetEntries[0].index;
          let configCenter = countHit;
          if (!configCenter) {
            const centers = [];
            for (let i = 0; i < entries.length; i++) {
              const e = entries[i];
              if (!isEnabledAlways(e)) continue;
              const masked = maskComments(e.content);
              if (masked.includes('{@setvar::') || masked.includes('{{setvar::')) centers.push({ entry: e, index: i, slot: null });
            }
            if (centers.length === 1) configCenter = centers[0];
          }
          const canSetup = Boolean(
            configCenter &&
            configCenter.index < earliestRef &&
            hasOpenCloseSemantics(eggGetEntries.map(x => x.entry.content), '彩蛋开关')
          );
          if (canSetup) {
            controls.push({
              id: 'gen_egg_setup',
              kind: 'egg-setup',
              label: '预设末尾彩蛋',
              variable: '彩蛋开关',
              entry: configCenter.entry,
              anchorSlot: configCenter.slot,
              style: detectMacroStyle(configCenter.entry.content),
              refCount: eggGetEntries.reduce((sum, x) => sum + findGetvarCount(x.entry.content, '彩蛋开关'), 0),
              isEgg: true,
            });
            watchedItems.push(configCenter.entry);
          }
        } else if (eggSetHits.length === 0 && eggGetEntries.length === 0) {
          // 情况 B：无彩蛋开关变量，检查是否存在唯一独立常驻彩蛋条目
          const eggEntries = entries.filter(e =>
            isAlwaysEntry(e) &&
            !TECH_ENTRY_RE.test(String(e.name || '')) &&
            STANDALONE_EGG_NAME_RE.test(String(e.name || '').trim())
          );
          if (eggEntries.length === 1) {
            const e = eggEntries[0];
            controls.push({
              id: 'gen_egg_entry',
              kind: 'entry',
              label: cleanSwitchTitle(e.name) || '彩蛋系统',
              enabled: e.enabled !== false,
              entry: e,
              isEgg: true,
            });
            watchedItems.push(e);
          }
        }

        // 2b) 通用预设彩蛋数量（任意预设只要声明了 彩蛋数量 / 彩蛋张数 / egg_count 等唯一常驻变量即自动适配）
        for (const varName of EGG_COUNT_VARS) {
          const hits = [];
          for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            if (!isEnabledAlways(e)) continue;
            const ms = findSetvarMatches(e.content, varName);
            if (ms === null) { hits.push({ invalid: true }); break; }
            for (const slot of ms) hits.push({ entry: e, index: i, slot });
          }
          if (hits.length === 1 && !hits[0].invalid) {
            const hit = hits[0];
            const origKey = originalKey(ctxData.presetName, varName);
            const orig = ctxData.originals?.[origKey];
            const originalValue = typeof orig === 'string' && orig ? orig : hit.slot.value;
            controls.push({
              id: 'gen_egg_count',
              kind: 'count',
              label: '彩蛋数量',
              variable: varName,
              value: hit.slot.value,
              originalValue,
              origKey,
              hasProseRuleHint: false,
              entry: hit.entry,
              slot: hit.slot,
              isEgg: false,
              isEggCount: true,
              chips: EGG_COUNT_CHIPS,
            });
            watchedItems.push(hit.entry);
            break;
          }
        }

        // 2c) 通用预设服装演出特征探测（任意第三方/改名预设声明了 服装演出模式 即可无条件解锁）
        let detectedWardrobeMode = null;
        let detectedWardrobeGender = '仅女角';
        const findUniqueVar = (varName, allowMultiline = false) => {
          const hits = [];
          for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            if (!isEnabledAlways(e)) continue;
            const ms = findSetvarMatches(e.content, varName, allowMultiline);
            if (ms === null) return null;
            for (const slot of ms) hits.push({ entry: e, index: i, slot });
          }
          return hits.length === 1 ? hits[0] : null;
        };
        const wModeHit = findUniqueVar('服装演出模式', false);
        const wModeKeys = DirectorDualCore.WARDROBE_MODE_TIERS.map(t => t.key);
        const wGenderKeys = DirectorDualCore.WARDROBE_GENDER_TIERS.map(t => t.key);
        if (wModeHit && wModeKeys.includes(wModeHit.slot.value)) {
          const wGenderHit = findUniqueVar('服装演出适用性别', false);
          const validGender = wGenderHit && wGenderKeys.includes(wGenderHit.slot.value) ? wGenderHit : null;
          const wRuleHit = findUniqueVar('服装演出全局专规', true);
          detectedWardrobeMode = wModeHit.slot.value;
          detectedWardrobeGender = validGender ? validGender.slot.value : '仅女角';
          controls.push({
            id: 'gen_wardrobe',
            kind: 'wardrobe',
            label: '服装演出',
            mode: detectedWardrobeMode,
            gender: detectedWardrobeGender,
            hasGender: Boolean(validGender),
            hasRule: Boolean(wRuleHit),
            modeHit: wModeHit,
            genderHit: validGender,
            ruleHit: wRuleHit,
            isEgg: false,
          });
          watchedItems.push(wModeHit.entry);
          if (validGender) watchedItems.push(validGender.entry);
          if (wRuleHit) watchedItems.push(wRuleHit.entry);
        }

        // 3) 极少量明确用户开关（正向白名单：最多 1 组互斥 + 最多 2 个明确【开关】常驻生图条目）
        const maleEntries = entries.filter(e => isAlwaysEntry(e) && stripHeadingPrefix(e.name) === '男性向预设');
        const femaleEntries = entries.filter(e => isAlwaysEntry(e) && stripHeadingPrefix(e.name) === '女性向预设');
        if (maleEntries.length === 1 && femaleEntries.length === 1 && maleEntries[0] !== femaleEntries[0]) {
          const opts = [
            { label: '男性向', entryId: maleEntries[0].id || 'male', entry: maleEntries[0], enabled: maleEntries[0].enabled !== false },
            { label: '女性向', entryId: femaleEntries[0].id || 'female', entry: femaleEntries[0], enabled: femaleEntries[0].enabled !== false },
          ];
          const active = opts.filter(o => o.enabled);
          controls.push({
            id: 'gen_orientation',
            kind: 'exclusive',
            label: '画面倾向',
            options: opts,
            activeEntryId: active.length === 1 ? active[0].entryId : null,
            isEgg: false,
          });
          watchedItems.push(maleEntries[0], femaleEntries[0]);
        }

        const explicitSwitches = entries.filter(e =>
          isAlwaysEntry(e) &&
          typeof e.name === 'string' &&
          e.name.includes('【开关】') &&
          !TECH_ENTRY_RE.test(e.name) &&
          !watchedItems.includes(e)
        ).slice(0, 2);
        for (let i = 0; i < explicitSwitches.length; i++) {
          const e = explicitSwitches[i];
          const label = cleanSwitchTitle(e.name);
          if (!label) continue;
          controls.push({
            id: `gen_switch_${i}`,
            kind: 'entry',
            label,
            enabled: e.enabled !== false,
            entry: e,
            isEgg: false,
          });
          watchedItems.push(e);
        }

        const bundle = detectToolCallBundle(entries);
        if (!controls.length && !bundle) {
          return { error: '当前预设没有可识别的快捷配置。' };
        }

        const watched = collectWatched(watchedItems);
        const publicControls = controls.map(toPublicControl);
        return attachToolCallBundle({
          watched,
          controls,
          state: {
            tierLabel: '通用精简',
            activeEntries: entries.filter(e => e && e.enabled !== false).length,
            totalEntries: entries.length,
            controls: publicControls,
            eggState: resolveEggStateFromControls(publicControls),
            ...(detectedWardrobeMode ? { wardrobeMode: detectedWardrobeMode, wardrobeGender: detectedWardrobeGender } : {}),
          },
        }, bundle);
      },
      plan: planControls, planBatch,
    };

    function toPublicControl(c) {
      if (c.kind === 'count') {
        return {
          id: c.id, kind: 'count', label: c.label, variable: c.variable,
          value: c.value, originalValue: c.originalValue,
          hasProseRuleHint: Boolean(c.hasProseRuleHint), isEgg: false,
          isEggCount: Boolean(c.isEggCount),
          chips: Array.isArray(c.chips) ? c.chips.slice() : null,
        };
      }
      if (c.kind === 'toggle') {
        return {
          id: c.id, kind: 'toggle', label: c.label, variable: c.variable,
          on: c.on, off: c.off, value: c.value, enabled: c.value === c.on, isEgg: Boolean(c.isEgg),
        };
      }
      if (c.kind === 'egg-setup') {
        return {
          id: c.id, kind: 'egg-setup', label: c.label, variable: c.variable,
          refCount: c.refCount, isEgg: true,
        };
      }
      if (c.kind === 'entry') {
        return {
          id: c.id, kind: 'entry', label: c.label, enabled: c.enabled, isEgg: Boolean(c.isEgg),
        };
      }
      if (c.kind === 'exclusive') {
        return {
          id: c.id, kind: 'exclusive', label: c.label, activeEntryId: c.activeEntryId,
          options: c.options.map(o => ({ label: o.label, key: o.key, entryId: o.entryId, enabled: o.enabled })),
          isEgg: false,
        };
      }
      if (c.kind === 'wardrobe') {
        return {
          id: c.id, kind: 'wardrobe', label: c.label,
          mode: c.mode, gender: c.gender, hasGender: Boolean(c.hasGender), hasRule: Boolean(c.hasRule),
          isEgg: false,
        };
      }
      return { id: c.id, kind: c.kind, label: c.label };
    }

    function planControls(target, action) {
      if (!action || typeof action !== 'object') throw new Error('未知预设操作。');
      if (toolKeys.includes(action.kind)) return planToolCallBundle(target, action);
      const ctrl = target.controls.find(c => c.id === action.id);
      if (!ctrl) throw new Error('目标控件已不存在，请刷新当前预设。');

      if (action.kind === 'ctrl-count') {
        if (ctrl.kind !== 'count') throw new Error('目标控件不是生图数量。');
        const nextVal = String(action.value ?? '').trim();
        if (!isSafeMacroValue(nextVal)) {
          throw new Error('数量文本不能为空，也不能包含换行或宏控制符（{@ @} {{ }} ::）。');
        }
        if (nextVal === ctrl.value) return { changes: [] };
        const nextContent = replaceMacroSpan(ctrl.entry.content, ctrl.slot, nextVal);
        return {
          changes: [{ item: ctrl.entry, key: 'content', value: nextContent }],
          recordOriginal: { key: ctrl.origKey, value: ctrl.originalValue },
          undoable: true,
        };
      }

      if (action.kind === 'ctrl-restore-original') {
        if (ctrl.kind !== 'count') throw new Error('目标控件不支持恢复原值。');
        const orig = String(ctrl.originalValue || '').trim();
        if (!isSafeMacroValue(orig)) throw new Error('原始策略不可用。');
        if (orig === ctrl.value) return { changes: [] };
        const nextContent = replaceMacroSpan(ctrl.entry.content, ctrl.slot, orig);
        return {
          changes: [{ item: ctrl.entry, key: 'content', value: nextContent }],
          undoable: true,
        };
      }

      if (action.kind === 'ctrl-toggle') {
        if (ctrl.kind !== 'toggle') throw new Error('目标控件不是变量开关。');
        const nextVal = ctrl.value === ctrl.on ? ctrl.off : ctrl.on;
        const nextContent = replaceMacroSpan(ctrl.entry.content, ctrl.slot, nextVal);
        return {
          changes: [{ item: ctrl.entry, key: 'content', value: nextContent }],
          undoable: true,
        };
      }

      if (action.kind === 'ctrl-entry') {
        if (ctrl.kind !== 'entry') throw new Error('目标控件不是条目开关。');
        return {
          changes: [{ item: ctrl.entry, key: 'enabled', value: !ctrl.enabled }],
          undoable: true,
        };
      }

      if (action.kind === 'ctrl-exclusive') {
        if (ctrl.kind !== 'exclusive') throw new Error('目标控件不是互斥选择。');
        const chosen = ctrl.options.find(o => o.entryId === action.value);
        if (!chosen) throw new Error('未知选项。');
        const changes = [];
        for (const opt of ctrl.options) {
          const want = opt === chosen;
          if ((opt.entry.enabled !== false) !== want) {
            changes.push({ item: opt.entry, key: 'enabled', value: want });
          }
        }
        return { changes, undoable: true };
      }

      if (action.kind === 'ctrl-egg-setup') {
        if (ctrl.kind !== 'egg-setup') throw new Error('当前预设无需补充彩蛋变量。');
        const val = action.value === '开' ? '开' : (action.value === '关' ? '关' : '');
        if (!val) throw new Error('请明确选择开启或关闭。');
        const raw = String(ctrl.entry.content || '');
        const eol = raw.includes('\r\n') ? '\r\n' : '\n';
        const line = formatSetvarLine(ctrl.style, ctrl.variable, val);
        let nextContent;
        if (ctrl.anchorSlot) {
          const lineEnd = raw.indexOf('\n', ctrl.anchorSlot.macroEnd);
          if (lineEnd >= 0) {
            const insertAt = lineEnd + 1;
            nextContent = raw.slice(0, insertAt) + line + eol + raw.slice(insertAt);
          } else {
            nextContent = raw + eol + line;
          }
        } else {
          nextContent = raw ? (raw + eol + line) : line;
        }
        return {
          changes: [{ item: ctrl.entry, key: 'content', value: nextContent }],
          undoable: true,
        };
      }

      if (action.kind === 'ctrl-wardrobe-mode' || action.kind === 'ctrl-wardrobe-gender') {
        if (ctrl.kind !== 'wardrobe') throw new Error('目标控件不是服装演出。');
        const nextMode = action.kind === 'ctrl-wardrobe-mode' ? String(action.value || '') : ctrl.mode;
        const nextGender = action.kind === 'ctrl-wardrobe-gender' ? String(action.value || '') : ctrl.gender;
        const built = DirectorDualCore.buildWardrobeGlobalVars(nextMode, nextGender);
        const editsByEntry = new Map();
        const pushEdit = (hit, val) => {
          if (!hit || hit.slot.value === val) return;
          if (!editsByEntry.has(hit.entry)) editsByEntry.set(hit.entry, []);
          editsByEntry.get(hit.entry).push({ slot: hit.slot, val });
        };
        pushEdit(ctrl.modeHit, built.服装演出模式);
        if (ctrl.genderHit) pushEdit(ctrl.genderHit, built.服装演出适用性别);
        if (ctrl.ruleHit) pushEdit(ctrl.ruleHit, built.服装演出全局专规);
        const changes = [];
        for (const [entry, edits] of editsByEntry) {
          edits.sort((a, b) => b.slot.valStart - a.slot.valStart);
          let nextContent = String(entry.content || '');
          for (const ed of edits) nextContent = replaceMacroSpan(nextContent, ed.slot, ed.val);
          if (nextContent !== entry.content) changes.push({ item: entry, key: 'content', value: nextContent });
        }
        return { changes, undoable: true };
      }

      throw new Error('未知预设操作。');
    }

    // 序号仅供本轮 DOM 委托。可移植控件按声明键或语义签名寻址。
    const norm = v => String(v || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
    const signature = c => JSON.stringify([c.kind, c.variable, c.label, c.stable, c.options]);
    function portable(c) {
      if (c.kind === 'egg-setup') return null;
      const schema = c.id.startsWith('schema_');
      const keys = c.options?.map(o => schema ? o.key || o.entryId : norm(o.label));
      const pick = c.options?.findIndex(o => o.entryId === c.activeEntryId);
      const value = c.kind === 'count' ? c.value : c.kind === 'exclusive' ? keys[pick] :
        c.kind === 'wardrobe' ? [c.mode, ...(c.hasGender ? [c.gender] : [])] :
          c.kind === 'toggle' && ![c.on,c.off].includes(c.value) ? null : c.enabled;
      return { kind: c.kind, variable: c.variable || '', label: schema ? '' : norm(c.label),
        stable: schema ? c.stable || c.entryId || '' : '',
        options: keys ? keys.slice().sort() : c.kind === 'toggle' ? [c.on,c.off] :
          c.kind === 'wardrobe' ? [c.hasGender ? 'gender' : 'mode'] : [], value };
    }
    function safeControl(c) {
      if (!c || typeof c !== 'object' || Object.keys(c).some(k => !['kind','variable','label','stable','options','value'].includes(k)) ||
          !['count','toggle','entry','exclusive','wardrobe'].includes(c.kind) ||
          ![c.variable,c.label,c.stable].every(x => typeof x === 'string' && (!x || isSafeMacroValue(x))) ||
          !Array.isArray(c.options) || c.options.length > 6 || !c.options.every(isSafeMacroValue) ||
          new Set(c.options).size !== c.options.length) return false;
      const v = c.value, len = c.options.length;
      if (c.kind === 'count') return !len && !!c.variable && typeof v === 'string' &&
        /^(?:[1-9]|[12]\d|30)(?:-(?:[1-9]|[12]\d|30))?$/.test(v) &&
        (!v.includes('-') || +v.split('-')[0] <= +v.split('-')[1]) &&
        (!EGG_COUNT_VARS.includes(c.variable) || /^[1-5]$/.test(v));
      if (c.kind === 'exclusive') return len >= 2 && c.options.includes(v);
      if (c.kind === 'wardrobe') return Array.isArray(v) && len === 1 && ['gender','mode'].includes(c.options[0]) && v.length === (c.options[0] === 'gender' ? 2 : 1) &&
        DirectorDualCore.WARDROBE_MODE_TIERS.some(t => t.key === v[0]) &&
        (v.length === 1 || DirectorDualCore.WARDROBE_GENDER_TIERS.some(t => t.key === v[1]));
      return typeof v === 'boolean' && (c.kind === 'toggle' ? len === 2 && !!c.variable : !len);
    }
    function planBatch(target, payload) {
      const { changes, matched } = planToolCallBundle(target, payload);
      const skipped = [], records = [], edits = new Map(), desired = payload?.controls ?? [];
      if (!Array.isArray(desired) || (!desired.length && !matched)) throw new Error('没有可安全映射的控件。');
      const available = target.state.controls.map(portable);
      const candidates = [];
      for (const src of desired) {
        const label = src?.label || src?.variable || src?.stable || '控件';
        const match = a => a && signature(a) === signature(src);
        const idx = available.findIndex(match);
        const c = target.controls[idx], dst = available[idx];
        if (!safeControl(src) || idx < 0 || available.filter(match).length !== 1 || desired.filter(match).length !== 1 ||
            (c.kind === 'toggle' && ![c.on,c.off].includes(c.value)) ||
            (c.kind === 'count' && c.isEggCount && !/^[1-5]$/.test(src.value))) {
          skipped.push(label + ' 未找到唯一且安全的对应项');
          continue;
        }
        const ops = [];
        const add = (hit, value) => { if (hit) ops.push({ item: hit.entry, slot: hit.slot, value }); };
        const v = src.value;
        if (c.kind === 'count') add(c, v);
        if (c.kind === 'toggle') add(c, v ? c.on : c.off);
        if (c.kind === 'entry') add(c, v);
        if (c.kind === 'exclusive') c.options.forEach(o => add(o, (target.schemaEntry ? o.key || o.entryId : norm(o.label)) === v));
        if (c.kind === 'wardrobe' && JSON.stringify(v) !== JSON.stringify(dst.value)) {
          const vars = DirectorDualCore.buildWardrobeGlobalVars(...v);
          add(c.modeHit, vars.服装演出模式);
          add(c.genderHit, vars.服装演出适用性别);
          add(c.ruleHit, vars.服装演出全局专规);
        }
        candidates.push({ c, ops, label });
      }
      const all = candidates.flatMap(x => x.ops);
      for (const { c, ops, label } of candidates) {
        if (ops.some(a => all.some(b => a !== b && a.item === b.item && a.slot?.valStart === b.slot?.valStart))) {
          skipped.push(label + ' 的写入位置有冲突');
          continue;
        }
        for (const {item, slot, value} of ops) {
          if (slot) {
            if (slot.value === value) continue;
            if (c.kind === 'count') records.push({key:c.origKey, value:c.originalValue});
            if (!edits.has(item)) edits.set(item, []);
            edits.get(item).push({ slot, value });
          } else if ((item.enabled !== false) !== value) changes.push({ item, key:'enabled', value });
        }
      }
      for (const [item, list] of edits) {
        let value = item.content;
        for (const e of list.sort((a,b) => b.slot.valStart - a.slot.valStart)) value = replaceMacroSpan(value, e.slot, e.value);
        changes.push({ item, key:'content', value });
      }
      return { changes, skipped, records, matched: matched + desired.length - skipped.length };
    }
    return { portable, signature, safeControl, planBatch,
      detectToolCallBundle, attachToolCallBundle, planToolCallBundle, toolKeys,
      SCHEMA_KEY,
      MAX_SCHEMA_CONTROLS,
      isSafeMacroValue,
      maskComments,
      findSetvarMatches,
      schemaAdapter,
      genericAdapter,
    };
  })();
