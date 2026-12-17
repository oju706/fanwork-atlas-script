  // ==================== 柏宝绘 ST-BaiBai-Image 联动发书保障、按需自检与冲突核对 (integrations/baibai.js) ====================
  function getBaiBaiApi() {
    const bbApi = (topWin && topWin.STBaiBaiImage) || (typeof globalThis !== 'undefined' && globalThis.STBaiBaiImage) || null;
    if (bbApi && Number(bbApi.apiVersion) === 1 && typeof bbApi.getCharacters === 'function') return bbApi;
    return null;
  }

  function isBaiBaiInstalled() {
    return Boolean(getBaiBaiApi());
  }

  function getEffectiveBaiBaiRelayMode() {
    if (!isBaiBaiInstalled()) return 'off';
    return (cfg.baibaiRelayMode === 'outlet' || cfg.baibaiRelayMode === 'inject') ? cfg.baibaiRelayMode : 'off';
  }

  function readGlobalBooks(ctx) {
    try {
      if (typeof getGlobalWorldbookNames === 'function') {
        const list = getGlobalWorldbookNames();
        if (Array.isArray(list)) return { books: list.map((x) => String(x || '').trim()).filter(Boolean), canBind: typeof rebindGlobalWorldbooks === 'function' };
      }
    } catch (_) {}
    try {
      const raw = (ctx && ctx.world_info && Array.isArray(ctx.world_info.selected_world_info))
        ? ctx.world_info.selected_world_info
        : (topWin && Array.isArray(topWin.selected_world_info) ? topWin.selected_world_info : null);
      if (Array.isArray(raw)) return { books: raw.map((x) => String(x || '').trim()).filter(Boolean), canBind: false };
    } catch (_) {}
    return { books: [], canBind: false };
  }

  function inspectRelayWorldbookActivation(ctx = getSTContext()) {
    const { books: globalBooks, canBind: canBindGlobal } = readGlobalBooks(ctx);
    if (globalBooks.includes(RELAY_BOOK_NAME)) return { active: true, scope: 'global', canBindGlobal, globalBooks };
    try {
      const chatBook = (typeof getChatWorldbookName === 'function' ? getChatWorldbookName('current') : '')
        || (ctx && ctx.chatMetadata && typeof ctx.chatMetadata.world_info === 'string' ? ctx.chatMetadata.world_info : '');
      if (String(chatBook || '').trim() === RELAY_BOOK_NAME) return { active: true, scope: 'chat', canBindGlobal, globalBooks };
    } catch (_) {}
    try {
      const charBooks = [];
      if (typeof getCharWorldbookNames === 'function') {
        const cb = getCharWorldbookNames('current');
        if (cb && cb.primary) charBooks.push(String(cb.primary).trim());
        if (cb && Array.isArray(cb.additional)) cb.additional.forEach((b) => b && charBooks.push(String(b).trim()));
      } else if (ctx && Array.isArray(ctx.characters) && ctx.characterId != null) {
        const p = ctx.characters[Number(ctx.characterId)]?.data?.extensions?.world;
        if (typeof p === 'string' && p.trim()) charBooks.push(p.trim());
      }
      if (charBooks.includes(RELAY_BOOK_NAME)) return { active: true, scope: 'char', canBindGlobal, globalBooks };
    } catch (_) {}
    return { active: false, scope: 'none', canBindGlobal, globalBooks };
  }

  async function ensureRelayWorldbookGlobalActive(ctx = getSTContext()) {
    const info = inspectRelayWorldbookActivation(ctx);
    if (info.active) return { ok: true, changed: false, scope: info.scope };
    if (!info.canBindGlobal) return { ok: false, changed: false, scope: 'none', reason: 'no_api' };
    try {
      const cur = readGlobalBooks(ctx).books;
      if (cur.includes(RELAY_BOOK_NAME)) return { ok: true, changed: false, scope: 'global' };
      await rebindGlobalWorldbooks([...cur, RELAY_BOOK_NAME]);
      return { ok: true, changed: true, scope: 'global' };
    } catch (err) {
      return { ok: false, changed: false, scope: 'none', reason: err?.message || String(err) };
    }
  }

  async function unbindRelayWorldbookGlobal() {
    const { books: cur, canBind } = readGlobalBooks(getSTContext());
    if (!canBind) return { ok: false, changed: false, reason: 'no_api' };
    if (!cur.includes(RELAY_BOOK_NAME)) return { ok: true, changed: false };
    try {
      await rebindGlobalWorldbooks(cur.filter((n) => n !== RELAY_BOOK_NAME));
      return { ok: true, changed: true };
    } catch (err) {
      return { ok: false, changed: false, reason: err?.message || String(err) };
    }
  }

  function inspectBaiBaiExcludes(ctx = getSTContext(), entries = lastWrittenRelayEntries) {
    const ext = ctx && ctx.extensionSettings;
    const shared = (ext && ext.baibai_exclude_settings) || (ext && ext.baibai_image && ext.baibai_image.excludes) || null;
    const toList = (arr) => Array.isArray(arr) ? arr.map((x) => String(x || '').trim()).filter(Boolean) : [];
    const exWorlds = toList(shared && shared.excludedWorldNames);
    const exPatterns = toList(shared && shared.excludedWorldInfoPatterns);
    const exChars = toList(shared && shared.excludedChars);
    const list = Array.isArray(entries) ? entries : [];
    const matchedPatterns = exPatterns.filter((pat) => {
      let re = null;
      try { re = new RegExp(pat, 'i'); } catch (_) {}
      return list.some((e) => {
        const name = String(e?.name || '').trim();
        return name && (re ? re.test(name) : name.toLowerCase().includes(pat.toLowerCase()));
      });
    });
    const chatCharName = (!ctx?.groupId && Array.isArray(ctx?.characters) && ctx.characterId != null && ctx.characterId !== '')
      ? String(ctx.characters[Number(ctx.characterId)]?.name || '').trim()
      : '';
    return { bookExcluded: exWorlds.includes(RELAY_BOOK_NAME), matchedPatterns, chatExcluded: Boolean(chatCharName && exChars.includes(chatCharName)), chatCharName };
  }

    // 柏宝绘（ST-BaiBai-Image）独立隐藏页：未安装隐藏入口，平时浏览零触发，仅切入「柏宝绘」页时按需只读检测 + 全量同名档案去顺序依赖 + 折叠式绿灯世界书只读预览
  function renderBaiBaiPanel(modal = topDoc.getElementById(MODAL_ID)) {
      if (!modal) return;
      const tabBtn = modal.querySelector('#fg_tab_baibai');
      const card = modal.querySelector('#fg_baibai_card');
      const bbApi = getBaiBaiApi();
      const hasBaiBai = Boolean(bbApi);
      if (tabBtn) tabBtn.style.display = hasBaiBai ? '' : 'none';
      if (!hasBaiBai) {
        if (activeTab === 'baibai') {
          const stBtn = modal.querySelector('.fg-tab[data-tab="status"]');
          if (stBtn) stBtn.click();
        }
        return;
      }
      // 平时不在柏宝绘页时，绝不调用 getBackendStatus / getCharacters（零日常开销）
      if (activeTab !== 'baibai' || !card) return;

      const badgeEl = modal.querySelector('#fg_baibai_backend_badge');
      const wbLineEl = modal.querySelector('#fg_baibai_wb_line');
      const wbStatusEl = modal.querySelector('#fg_baibai_wb_status');
      const enableWbBtn = modal.querySelector('#fg_baibai_enable_wb');
      const unbindWbBtn = modal.querySelector('#fg_baibai_unbind_wb');
      const relayModeSel = modal.querySelector('#fg_baibai_relay_mode');
      const modeGuideEl = modal.querySelector('#fg_baibai_mode_guide');
      const macroRowEl = modal.querySelector('#fg_baibai_macro_row');
      const constWrapEl = modal.querySelector('#fg_baibai_const_wrap');
      const constModeChk = modal.querySelector('#fg_baibai_const_entries');
      const confEl = modal.querySelector('#fg_baibai_conflicts');
      const tipsEl = modal.querySelector('#fg_baibai_tips');
      const sumEl = modal.querySelector('#fg_baibai_wb_preview_sum');
      const listEl = modal.querySelector('#fg_baibai_wb_preview_list');

      const relayMode = getEffectiveBaiBaiRelayMode();
      if (relayModeSel) relayModeSel.value = relayMode;
      if (constModeChk) constModeChk.checked = cfg.baibaiConstantEntries !== false;
      if (constWrapEl) constWrapEl.style.display = relayMode === 'off' ? 'none' : '';
      if (macroRowEl) macroRowEl.style.display = relayMode === 'outlet' ? 'flex' : 'none';

      if (modeGuideEl) {
        const gMap = {
          off: ['fg-bb-item', '主聊正文 +0 Token。主用智绘姬请保持此项；如需柏宝绘自动读图鉴，请切到「柏宝绘零消耗模式」。'],
          outlet: ['fg-bb-item ok', '主聊正文严格 +0 Token！写入出口 fanwork_atlas：柏宝绘独立模式与智绘姬开箱即用；预设模式点下方复制宏贴进生图预设即可。'],
          inject: ['fg-bb-item warn', '⚠️ 会增加主聊消耗（约 80~150 Token × 命中人数）。仅在需要正文 AI 读取角色画图设定或不想改预设时开启。'],
        };
        const [cls, txt] = gMap[relayMode] || gMap.off;
        modeGuideEl.className = cls;
        modeGuideEl.textContent = txt;
      }

      let st = null;
      try {
        if (typeof bbApi.getBackendStatus === 'function') st = bbApi.getBackendStatus();
      } catch (_) {}
      if (badgeEl) {
        if (st && st.configured) {
          const bk = String(st.backend || '').toUpperCase();
          const mdl = String(st.model || '').trim();
          badgeEl.textContent = mdl ? `${bk} · ${mdl}` : `${bk} 已就绪`;
          badgeEl.className = 'fg-bb-badge ok';
        } else if (st && !st.configured) {
          badgeEl.textContent = `未就绪：${String(st.reason || '未配置出图渠道')}`;
          badgeEl.className = 'fg-bb-badge warn';
        } else {
          badgeEl.textContent = `API v${bbApi.apiVersion}`;
          badgeEl.className = 'fg-bb-badge';
        }
      }

      const normTag = (t) => String(t || '').toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
      const normName = (n) => String(n || '').toLowerCase().replace(/[\s·・•]/g, '').trim();

      let bbChars = [];
      let readErr = '';
      try {
        const res = bbApi.getCharacters();
        if (res && Array.isArray(res.characters)) bbChars = res.characters;
      } catch (e) {
        readErr = String((e && e.code) || (e && e.message) || '读取失败');
      }

      const stCtx = getSTContext();
      const wbAct = inspectRelayWorldbookActivation(stCtx);
      const exCheck = inspectBaiBaiExcludes(stCtx, lastWrittenRelayEntries);

      const activeChars = Array.isArray(lastMatched) ? lastMatched : [];
      const sentCharCnt = cfg.sendChars === false ? 0 : activeChars.length;
      const activeOutfitCnt = Array.isArray(lastMatchedOutfits) ? lastMatchedOutfits.length : (Array.isArray(cfg.pinnedOutfitIds) ? cfg.pinnedOutfitIds.length : 0);
      if (wbLineEl) {
        const charNote = cfg.sendChars === false ? '0 名角色（已关闭发送角色词条）' : `${sentCharCnt} 名角色`;
        const modeNote = relayMode === 'outlet'
          ? `专属出口 ${RELAY_OUTLET_NAME} · 主聊 +0 Token`
          : (relayMode === 'inject'
            ? (cfg.baibaiConstantEntries !== false ? '传统注入 · 蓝灯常驻' : '传统注入 · 绿灯触发')
            : '未自动挂载 · 主聊 +0 Token');
        wbLineEl.textContent = `中转世界书【${RELAY_BOOK_NAME.replace(/^【|】$/g, '')}】：当前已写入 ${charNote}、${activeOutfitCnt} 套服装（${modeNote}）。`;
      }

      if (wbStatusEl) {
        wbStatusEl.innerHTML = '';
        const pushRow = (cls, text) => {
          const d = topDoc.createElement('div');
          d.className = cls;
          d.textContent = text;
          wbStatusEl.appendChild(d);
        };
        const scopeText = wbAct.scope === 'global' ? '全局世界书' : (wbAct.scope === 'chat' ? '聊天世界书' : '角色卡世界书');
        if (relayMode === 'off') {
          pushRow(wbAct.active ? 'fg-bb-item warn' : 'fg-bb-item', wbAct.active
            ? `已手动启用（${scopeText}），正文与柏宝绘均可读（耗主聊 Token）；可切「零消耗模式」或取消全局挂载。`
            : '未挂载全局世界书（主聊 +0 Token），智绘姬照常读取；需联动柏宝绘请选「零消耗模式」。');
        } else if (wbAct.active) {
          pushRow(relayMode === 'outlet' ? 'fg-bb-item ok' : 'fg-bb-item warn', relayMode === 'outlet'
            ? `已启用（${scopeText} · 出口 ${RELAY_OUTLET_NAME}）：主聊正文 +0 Token，柏宝绘独立模式可直接读取。`
            : `已启用（${scopeText} · 传统注入）：柏宝绘双模式与正文 AI 均可见。`);
        } else {
          pushRow('fg-bb-item danger', '尚未在酒馆启用！请点上方「一键启用世界书」或手动勾选全局世界书。');
        }
        if (exCheck.bookExcluded) pushRow('fg-bb-item danger', `排除冲突：柏宝绘/柏宝书排除了「${RELAY_BOOK_NAME}」，请在排除设置中移除！`);
        if (exCheck.matchedPatterns.length) pushRow('fg-bb-item warn', `条目排除命中：${exCheck.matchedPatterns.join('、')}，部分条目将被过滤。`);
        if (exCheck.chatExcluded) pushRow('fg-bb-item warn', `当前角色「${exCheck.chatCharName}」在排除名单中，本聊不会自动出图。`);
      }
      if (enableWbBtn) {
        enableWbBtn.style.display = (relayMode !== 'off' && !wbAct.active && wbAct.canBindGlobal) ? '' : 'none';
      }
      if (unbindWbBtn) {
        unbindWbBtn.style.display = (relayMode === 'off' && wbAct.active && wbAct.scope === 'global' && wbAct.canBindGlobal) ? '' : 'none';
      }

      if (confEl) {
        confEl.innerHTML = '';
        if (readErr) {
          const errDiv = topDoc.createElement('div');
          errDiv.className = 'fg-bb-item warn';
          errDiv.textContent = `读取柏宝绘角色库异常（${readErr}），不影响绿灯世界书正常写入。`;
          confEl.appendChild(errDiv);
        } else if (sentCharCnt === 0) {
          const emptyDiv = topDoc.createElement('div');
          emptyDiv.className = 'fg-muted';
          emptyDiv.style.fontSize = '11.5px';
          emptyDiv.textContent = cfg.sendChars === false
            ? `已关闭「发送角色词条」（柏宝绘现有 ${bbChars.length} 条角色档案）。`
            : `当前未命中同人角色（柏宝绘现有 ${bbChars.length} 条角色档案，命中角色后将自动核对 fandom 冲突）。`;
          confEl.appendChild(emptyDiv);
        } else {
          for (const ch of activeChars) {
            const rec = (ch && typeof ch.idx === 'number' && records[ch.idx]) ? records[ch.idx] : null;
            const cn = String((rec && rec[0]) || ch.cn || ch.name || '').trim();
            const ctag = String((rec && rec[6]) || ch.ctag || (typeof ch.idx === 'number' ? getCtagFromIdx(ch.idx) : '') || '').trim();
            const keys = Array.isArray(rec && rec[1]) ? rec[1] : (Array.isArray(ch.keys) ? ch.keys : []);
            const namePool = new Set([normName(cn), ...keys.map(normName)].filter(Boolean));
            // v4.1.6 修复：核对全部同名档案（filter 而非 find），彻底消除跨作品同名档案的数组顺序依赖
            const bbHits = bbChars.filter((b) => b && namePool.has(normName(b.name)));
            const row = topDoc.createElement('div');
            if (bbHits.length === 0) {
              row.className = 'fg-bb-item ok';
              row.textContent = `${cn}（${ctag || '无ctag'}）：就绪 · 柏宝绘尚未建档，下次出图将直接按绿灯世界书精准建档`;
            } else {
              const want = normTag(ctag);
              const wantBase = want.replace(/\s*\([^)]*\)\s*$/g, '').trim();
              const alignedHits = [];
              const otherHits = [];
              for (const b of bbHits) {
                const bbFandom = normTag(b.fields && b.fields.fandom ? b.fields.fandom : '');
                const bbFullTag = normTag(b.tag || '');
                const isAl = Boolean(want && (bbFandom === want || (bbFandom && bbFandom.includes(want)) || (wantBase && bbFandom === wantBase) || bbFullTag.includes(want)));
                if (isAl) alignedHits.push(b);
                else otherHits.push(b);
              }
              if (alignedHits.length > 0 && otherHits.length === 0) {
                const scopes = Array.from(new Set(alignedHits.map((b) => b.scope === 'global' ? '全局库' : '本聊库'))).sort().join('/');
                row.className = 'fg-bb-item ok';
                row.textContent = `${cn}：已对齐（柏宝绘 ${scopes} fandom 与图鉴一致）`;
              } else if (alignedHits.length > 0 && otherHits.length > 0) {
                const otherSummary = otherHits
                  .map((b) => normTag(b.fields && b.fields.fandom ? b.fields.fandom : '') || '缺失 fandom')
                  .sort()
                  .join('、');
                row.className = 'fg-bb-item warn';
                row.textContent = `${cn}：已对齐（存在精确匹配档，另检测到 ${otherHits.length} 条同名跨作档案：${otherSummary}，请注意区分）`;
              } else {
                const conflictSummary = otherHits
                  .map((b) => `${b.scope === 'global' ? '全局冻结档' : '本聊旧档'}:${normTag(b.fields && b.fields.fandom ? b.fields.fandom : '') || '缺失 fandom'}`)
                  .sort()
                  .join(' / ');
                row.className = 'fg-bb-item danger';
                row.textContent = `${cn}：冲突 · 柏宝绘已有 ${otherHits.length} 条同名旧档（${conflictSummary}，图鉴：${ctag}），建议在柏宝绘角色管理中删除/更新旧档以防覆盖`;
              }
            }
            confEl.appendChild(row);
          }
        }
      }

      if (tipsEl) {
        const eggOn = Boolean(typeof eggCfg !== 'undefined' && eggCfg && eggCfg.enabled);
        tipsEl.textContent = `时序说明：开启柏宝绘联动（或手动挂载中转书）后，收到 AI 回复会 0ms 抢先同步中转世界书，赶在柏宝绘自动分析前写入最新角色${eggOn ? '；当前已开启随机彩蛋，若不希望串入随机主题可按需关闭彩蛋开关' : ''}。`;
      }

      // 折叠式只读预览：展示当前实际写入【同人图鉴_动态绿灯】的生效条目（供柏宝绘出图时核对）
      const activeEntries = Array.isArray(lastWrittenRelayEntries) ? lastWrittenRelayEntries : [];
      if (sumEl) {
        sumEl.textContent = `查看当前会发送给柏宝绘的绿灯世界书条目（${activeEntries.length} 条 · 只读）`;
      }
      if (listEl) {
        listEl.innerHTML = '';
        if (activeEntries.length === 0) {
          if (!hasWrittenRelayThisSession && typeof getWorldbook === 'function' && !listEl.getAttribute('data-wb-fallback-loading')) {
            listEl.setAttribute('data-wb-fallback-loading', '1');
            Promise.resolve(getWorldbook(RELAY_BOOK_NAME)).then((wbList) => {
              listEl.removeAttribute('data-wb-fallback-loading');
              if (hasWrittenRelayThisSession) return;
              if (Array.isArray(wbList)) {
                const live = wbList
                  .filter((e) => e && e.enabled && !(e.name && e.name.includes('【状态】')))
                  .map((e) => ({
                    uid: e.uid,
                    name: e.name || '',
                    keys: Array.isArray(e.strategy && e.strategy.keys) ? e.strategy.keys : [],
                    content: String(e.content || ''),
                  }));
                if (live.length > 0) {
                  lastWrittenRelayEntries = live;
                  if (activeTab === 'baibai') renderBaiBaiPanel(modal);
                }
              }
            }).catch(() => { listEl.removeAttribute('data-wb-fallback-loading'); });
          }
          const empty = topDoc.createElement('div');
          empty.className = 'fg-muted';
          empty.style.fontSize = '11.5px';
          empty.textContent = '当前尚未向【同人图鉴_动态绿灯】写入生效条目（触发角色/服装或手动中转后会在此列出只读正文）。';
          listEl.appendChild(empty);
        } else {
          for (const ent of activeEntries) {
            const boxItem = topDoc.createElement('div');
            boxItem.style.cssText = 'padding:8px 10px;border-radius:10px;border:1px solid var(--fg-border);background:var(--fg-card-soft);font-size:11.5px;line-height:1.5;';
            const head = topDoc.createElement('div');
            head.style.cssText = 'font-weight:600;color:var(--fg-text);margin-bottom:4px;';
            head.textContent = `${ent.name || '未命名条目'}${ent.keys && ent.keys.length ? `（触发词：${ent.keys.slice(0, 4).join(' / ')}）` : ''}`;
            const pre = topDoc.createElement('pre');
            pre.style.cssText = 'margin:0;white-space:pre-wrap;word-break:break-word;font-family:inherit;color:var(--fg-muted);font-size:11px;';
            pre.textContent = ent.content;
            boxItem.appendChild(head);
            boxItem.appendChild(pre);
            listEl.appendChild(boxItem);
          }
        }
      }
  }
