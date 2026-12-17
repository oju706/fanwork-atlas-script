  // ==================== 柏宝绘 ST-BaiBai-Image 联动发书保障、按需自检与冲突核对 (integrations/baibai.js) ====================
  function getBaiBaiApi() {
    const bbApi = (topWin && topWin.STBaiBaiImage) || (typeof globalThis !== 'undefined' && globalThis.STBaiBaiImage) || null;
    if (bbApi && Number(bbApi.apiVersion) === 1 && typeof bbApi.getCharacters === 'function') return bbApi;
    return null;
  }

  function isBaiBaiInstalled() {
    return Boolean(getBaiBaiApi());
  }

  function inspectRelayWorldbookActivation(ctx = getSTContext()) {
    let globalBooks = null;
    let canBindGlobal = false;
    try {
      if (typeof getGlobalWorldbookNames === 'function') {
        const list = getGlobalWorldbookNames();
        if (Array.isArray(list)) {
          globalBooks = list.map((x) => String(x || '').trim()).filter(Boolean);
          canBindGlobal = typeof rebindGlobalWorldbooks === 'function';
        }
      }
    } catch (_) {}
    if (!globalBooks) {
      try {
        const rawSel = (ctx && ctx.world_info && Array.isArray(ctx.world_info.selected_world_info))
          ? ctx.world_info.selected_world_info
          : (topWin && Array.isArray(topWin.selected_world_info) ? topWin.selected_world_info : null);
        if (Array.isArray(rawSel)) {
          globalBooks = rawSel.map((x) => String(x || '').trim()).filter(Boolean);
        }
      } catch (_) {}
    }
    if (globalBooks && globalBooks.includes(RELAY_BOOK_NAME)) {
      return { active: true, scope: 'global', canBindGlobal, globalBooks };
    }
    try {
      const chatBook = (typeof getChatWorldbookName === 'function' ? getChatWorldbookName('current') : '')
        || (ctx && ctx.chatMetadata && typeof ctx.chatMetadata.world_info === 'string' ? ctx.chatMetadata.world_info : '');
      if (String(chatBook || '').trim() === RELAY_BOOK_NAME) {
        return { active: true, scope: 'chat', canBindGlobal, globalBooks: globalBooks || [] };
      }
    } catch (_) {}
    try {
      let charBooks = [];
      if (typeof getCharWorldbookNames === 'function') {
        const cb = getCharWorldbookNames('current');
        if (cb && typeof cb === 'object') {
          if (cb.primary) charBooks.push(String(cb.primary).trim());
          if (Array.isArray(cb.additional)) {
            for (const b of cb.additional) if (b) charBooks.push(String(b).trim());
          }
        }
      } else if (ctx && Array.isArray(ctx.characters) && ctx.characterId !== undefined && ctx.characterId !== null) {
        const ch = ctx.characters[Number(ctx.characterId)];
        const primary = ch && ch.data && ch.data.extensions && typeof ch.data.extensions.world === 'string' ? ch.data.extensions.world.trim() : '';
        if (primary) charBooks.push(primary);
      }
      if (charBooks.includes(RELAY_BOOK_NAME)) {
        return { active: true, scope: 'char', canBindGlobal, globalBooks: globalBooks || [] };
      }
    } catch (_) {}
    return { active: false, scope: 'none', canBindGlobal, globalBooks: globalBooks || [] };
  }

  async function ensureRelayWorldbookGlobalActive(ctx = getSTContext()) {
    const info = inspectRelayWorldbookActivation(ctx);
    if (info.active) return { ok: true, changed: false, scope: info.scope };
    if (typeof getGlobalWorldbookNames !== 'function' || typeof rebindGlobalWorldbooks !== 'function') {
      return { ok: false, changed: false, scope: 'none', reason: 'no_api' };
    }
    try {
      const curRaw = getGlobalWorldbookNames();
      const cur = Array.isArray(curRaw) ? curRaw.map((x) => String(x || '').trim()).filter(Boolean) : [];
      if (cur.includes(RELAY_BOOK_NAME)) return { ok: true, changed: false, scope: 'global' };
      const next = [...cur, RELAY_BOOK_NAME];
      await rebindGlobalWorldbooks(next);
      return { ok: true, changed: true, scope: 'global' };
    } catch (err) {
      return { ok: false, changed: false, scope: 'none', reason: (err && err.message) ? err.message : String(err) };
    }
  }

  function inspectBaiBaiExcludes(ctx = getSTContext(), entries = lastWrittenRelayEntries) {
    const ext = (ctx && ctx.extensionSettings) ? ctx.extensionSettings : null;
    const shared = ext && ext.baibai_exclude_settings && typeof ext.baibai_exclude_settings === 'object'
      ? ext.baibai_exclude_settings
      : (ext && ext.baibai_image && ext.baibai_image.excludes && typeof ext.baibai_image.excludes === 'object'
        ? ext.baibai_image.excludes
        : null);
    const exWorlds = Array.isArray(shared && shared.excludedWorldNames)
      ? shared.excludedWorldNames.map((x) => String(x || '').trim()).filter(Boolean)
      : [];
    const exPatterns = Array.isArray(shared && shared.excludedWorldInfoPatterns)
      ? shared.excludedWorldInfoPatterns.map((x) => String(x || '').trim()).filter(Boolean)
      : [];
    const exChars = Array.isArray(shared && shared.excludedChars)
      ? shared.excludedChars.map((x) => String(x || '').trim()).filter(Boolean)
      : [];

    const bookExcluded = exWorlds.includes(RELAY_BOOK_NAME);
    const matchedPatterns = [];
    const list = Array.isArray(entries) ? entries : [];
    for (const pat of exPatterns) {
      let re = null;
      try { re = new RegExp(pat, 'i'); } catch (_) { re = null; }
      const hit = list.some((e) => {
        const name = String((e && e.name) || '').trim();
        if (!name) return false;
        return re ? re.test(name) : name.toLowerCase().includes(pat.toLowerCase());
      });
      if (hit) matchedPatterns.push(pat);
    }

    let chatCharName = '';
    try {
      if (ctx && !ctx.groupId && Array.isArray(ctx.characters) && ctx.characterId !== undefined && ctx.characterId !== null && ctx.characterId !== '') {
        const ch = ctx.characters[Number(ctx.characterId)];
        if (ch && typeof ch.name === 'string') chatCharName = ch.name.trim();
      }
    } catch (_) {}
    const chatExcluded = Boolean(chatCharName && exChars.includes(chatCharName));
    return { bookExcluded, matchedPatterns, chatExcluded, chatCharName };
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
      const autoBindChk = modal.querySelector('#fg_baibai_auto_bind');
      const constModeChk = modal.querySelector('#fg_baibai_const_entries');
      const confEl = modal.querySelector('#fg_baibai_conflicts');
      const tipsEl = modal.querySelector('#fg_baibai_tips');
      const sumEl = modal.querySelector('#fg_baibai_wb_preview_sum');
      const listEl = modal.querySelector('#fg_baibai_wb_preview_list');

      if (autoBindChk) autoBindChk.checked = cfg.baibaiAutoBindWorldbook !== false;
      if (constModeChk) constModeChk.checked = cfg.baibaiConstantEntries !== false;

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
        const modeNote = cfg.baibaiConstantEntries !== false ? '蓝灯常驻防裁剪漏发' : '绿灯关键词触发';
        wbLineEl.textContent = `动态中转世界书【${RELAY_BOOK_NAME.replace(/^【|】$/g, '')}】：当前已写入 ${charNote}、${activeOutfitCnt} 套服装（${modeNote}）。`;
      }

      if (wbStatusEl) {
        wbStatusEl.innerHTML = '';
        const actDiv = topDoc.createElement('div');
        if (wbAct.active) {
          const scopeText = wbAct.scope === 'global' ? '全局世界书' : (wbAct.scope === 'chat' ? '当前聊天世界书' : '当前角色卡世界书');
          actDiv.className = 'fg-bb-item ok';
          actDiv.textContent = `世界书激活状态：已启用（${scopeText}），柏宝绘调用 checkWorldInfo 可正常读取`;
        } else {
          actDiv.className = 'fg-bb-item danger';
          actDiv.textContent = '世界书激活状态：未在酒馆启用！柏宝绘通过 checkWorldInfo 只读已启用世界书，请点右侧「一键启用世界书」或手动勾选全局世界书';
        }
        wbStatusEl.appendChild(actDiv);

        if (exCheck.bookExcluded) {
          const exDiv = topDoc.createElement('div');
          exDiv.className = 'fg-bb-item danger';
          exDiv.textContent = `排除名单冲突：柏宝绘/柏宝书已将「${RELAY_BOOK_NAME}」整本排除，请到柏宝绘排除设置中移除该书名！`;
          wbStatusEl.appendChild(exDiv);
        }
        if (exCheck.matchedPatterns.length > 0) {
          const patDiv = topDoc.createElement('div');
          patDiv.className = 'fg-bb-item warn';
          patDiv.textContent = `条目名排除规则命中：${exCheck.matchedPatterns.join('、')}，部分中转条目会被柏宝绘过滤。`;
          wbStatusEl.appendChild(patDiv);
        }
        if (exCheck.chatExcluded) {
          const chDiv = topDoc.createElement('div');
          chDiv.className = 'fg-bb-item warn';
          chDiv.textContent = `当前角色「${exCheck.chatCharName}」在柏宝绘排除角色名单中，柏宝绘本聊不会自动出图。`;
          wbStatusEl.appendChild(chDiv);
        }
      }
      if (enableWbBtn) {
        enableWbBtn.style.display = (!wbAct.active && wbAct.canBindGlobal) ? '' : 'none';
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
        tipsEl.textContent = `联动说明：检测到柏宝绘时，收到 AI 回复会 0ms 抢先同步中转世界书（赶在柏宝绘自动分析前写入）${eggOn ? '；当前已开启随机彩蛋，若不希望串入随机主题可按需关闭彩蛋开关' : ''}。`;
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
            pre.style.cssText = 'margin:0;white-space:pre-wrap;word-break:break-word;font-family:inherit;color:var(--fg-sub);font-size:11px;';
            pre.textContent = ent.content;
            boxItem.appendChild(head);
            boxItem.appendChild(pre);
            listEl.appendChild(boxItem);
          }
        }
      }
  }
