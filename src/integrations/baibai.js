  // ==================== 柏宝绘 ST-BaiBai-Image 按需只读自检与冲突核对 (integrations/baibai.js) ====================
    // v4.1.6 柏宝绘（ST-BaiBai-Image）独立隐藏页：未安装隐藏入口，平时浏览零触发，仅切入「柏宝绘」页时按需只读检测 + 全量同名档案去顺序依赖 + 折叠式绿灯世界书只读预览
  function renderBaiBaiPanel(modal = topDoc.getElementById(MODAL_ID)) {
      if (!modal) return;
      const tabBtn = modal.querySelector('#fg_tab_baibai');
      const card = modal.querySelector('#fg_baibai_card');
      const bbApi = (topWin && topWin.STBaiBaiImage) || (typeof globalThis !== 'undefined' && globalThis.STBaiBaiImage) || null;
      const hasBaiBai = Boolean(bbApi && Number(bbApi.apiVersion) === 1 && typeof bbApi.getCharacters === 'function');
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
      const confEl = modal.querySelector('#fg_baibai_conflicts');
      const tipsEl = modal.querySelector('#fg_baibai_tips');
      const sumEl = modal.querySelector('#fg_baibai_wb_preview_sum');
      const listEl = modal.querySelector('#fg_baibai_wb_preview_list');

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

      const activeChars = Array.isArray(lastMatched) ? lastMatched : [];
      const activeOutfitCnt = Array.isArray(lastMatchedOutfits) ? lastMatchedOutfits.length : (Array.isArray(cfg.pinnedOutfitIds) ? cfg.pinnedOutfitIds.length : 0);
      if (wbLineEl) {
        wbLineEl.textContent = `动态绿灯世界书【${RELAY_BOOK_NAME.replace(/^【|】$/g, '')}】：当前已写入 ${activeChars.length} 名角色、${activeOutfitCnt} 套服装（柏宝绘在独立拼装与预设模式下均会自动读取已激活世界书）。`;
      }

      if (confEl) {
        confEl.innerHTML = '';
        if (readErr) {
          const errDiv = topDoc.createElement('div');
          errDiv.className = 'fg-bb-item warn';
          errDiv.textContent = `读取柏宝绘角色库异常（${readErr}），不影响绿灯世界书正常写入。`;
          confEl.appendChild(errDiv);
        } else if (activeChars.length === 0) {
          const emptyDiv = topDoc.createElement('div');
          emptyDiv.className = 'fg-muted';
          emptyDiv.style.fontSize = '11.5px';
          emptyDiv.textContent = `当前未命中同人角色（柏宝绘现有 ${bbChars.length} 条角色档案，命中角色后将自动核对 fandom 冲突）。`;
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
        tipsEl.textContent = `防呆提醒：请勿在柏宝绘/柏宝书「排除名单」中屏蔽【同人图鉴_动态绿灯】${eggOn ? '；当前已开启随机彩蛋，若使用柏宝绘独立拼装模式且不希望串入随机主题，请按需关闭彩蛋开关' : ''}。`;
      }

      // 折叠式只读预览：展示当前实际写入【同人图鉴_动态绿灯】的生效条目（供柏宝绘出图时核对）
      const activeEntries = Array.isArray(lastWrittenRelayEntries) ? lastWrittenRelayEntries : [];
      if (sumEl) {
        sumEl.textContent = `查看当前会发送给柏宝绘的绿灯世界书条目（${activeEntries.length} 条 · 只读）`;
      }
      if (listEl) {
        listEl.innerHTML = '';
        if (activeEntries.length === 0) {
          if (typeof getWorldbook === 'function' && !listEl.getAttribute('data-wb-fallback-loading')) {
            listEl.setAttribute('data-wb-fallback-loading', '1');
            Promise.resolve(getWorldbook(RELAY_BOOK_NAME)).then((wbList) => {
              listEl.removeAttribute('data-wb-fallback-loading');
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
