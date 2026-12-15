  // ==================== 作品广场卡片流与角色折叠列表/详情抽屉 (ui/works-chars-drawer.js) ====================
  function renderWorkChips(pageOnly = false) {
    const __rwT0 = performance.now();
    const modal = topDoc.getElementById(MODAL_ID);
    if (!modal) return;

    if (!pageOnly) {
      const clearBtn = modal.querySelector('#fg_scope_clear');
      if (clearBtn) clearBtn.style.display = cfg.scopeWorks.length > 0 ? 'inline-block' : 'none';

      // 动态刷新年代/具体年份下拉项（带每年的作品数量）
      const eraSel = modal.querySelector('#fg_work_era');
      if (eraSel && eraSel.getAttribute('data-ver') !== String(indexVersion)) {
        eraSel.setAttribute('data-ver', String(indexVersion));
        const yrCounts = new Map();
        const eraCounts = { '2020s': 0, '2010s': 0, '2000s': 0, '1990s': 0, 'pre1990': 0, 'unknown': 0 };
        for (let i = 0; i < workCatalog.length; i++) {
          const w = workCatalog[i];
          eraCounts[w.era] = (eraCounts[w.era] || 0) + 1;
          if (w.year && w.year >= 1900) yrCounts.set(w.year, (yrCounts.get(w.year) || 0) + 1);
        }
        const sortedYears = Array.from(yrCounts.entries()).sort((a, b) => b[0] - a[0]);
        const eraOpts = [
          `<option value="all">全部年代</option>`,
          `<optgroup label="按年代段">`,
          `<option value="2020s">2020s (2020+) · ${eraCounts['2020s']}部</option>`,
          `<option value="2010s">2010s (2010-19) · ${eraCounts['2010s']}部</option>`,
          `<option value="2000s">2000s (2000-09) · ${eraCounts['2000s']}部</option>`,
          `<option value="1990s">90年代 (1990-99) · ${eraCounts['1990s']}部</option>`,
          `<option value="pre1990">80年代及更早 · ${eraCounts['pre1990']}部</option>`,
          `<option value="unknown">待补年份 · ${eraCounts['unknown']}部</option>`,
          `</optgroup>`,
        ];
        if (sortedYears.length > 0) {
          eraOpts.push(`<optgroup label="按具体年份">`);
          for (let y = 0; y < sortedYears.length; y++) {
            const [yr, cnt] = sortedYears[y];
            eraOpts.push(`<option value="y:${yr}">${yr}年 · ${cnt}部</option>`);
          }
          eraOpts.push(`</optgroup>`);
        }
        eraSel.innerHTML = eraOpts.join('');
        eraSel.value = selectedEra;
        if (eraSel.value !== selectedEra) { selectedEra = 'all'; eraSel.value = 'all'; }
      }

      // 1) 4等分大类栏：全部 / 游戏 / 动漫 / 其他（永不折行）
      const catBar = modal.querySelector('#fg_cat_bar');
      if (catBar) {
        const cc = catCountsCache;
        const cats = [
          ['all', '全部', cc.all],
          ['game', '游戏', cc.game],
          ['acg', '动漫', cc.acg],
          ['other', '其他', cc.other],
        ];
        const catFrag = topDoc.createDocumentFragment();
        for (const [ck, lb, ct] of cats) {
          const btn = topDoc.createElement('button');
          btn.type = 'button';
          btn.className = `fg-cat-btn${selectedCat === ck ? ' sel' : ''}`;
          btn.innerHTML = `<span class="fg-cat-lb">${lb}</span><span class="fg-cat-ct">${ct}</span>`;
          btn.addEventListener('click', () => {
            selectedCat = ck;
            selectedSub = 'all';
            selectedWorkTag = '';
            selectedFranchiseId = '';
            workPage = 1;
            charPage = 1;
            renderWorkChips(false);
            renderCharList();
          });
          catFrag.appendChild(btn);
        }
        catBar.innerHTML = '';
        catBar.appendChild(catFrag);
      }

      // 2) 横滑子风格细条
      const subBar = modal.querySelector('#fg_sub_bar');
      if (subBar) {
        if (selectedCat === 'all') {
          subBar.style.display = 'none';
          subBar.innerHTML = '';
        } else {
          subBar.style.display = 'flex';
          const subMap = new Map();
          for (let i = 0; i < workCatalog.length; i++) {
            const w = workCatalog[i];
            if (w.cat === selectedCat) subMap.set(w.sub, (subMap.get(w.sub) || 0) + 1);
          }
          const totalSubCnt = Array.from(subMap.values()).reduce((a, b) => a + b, 0);
          const subs = [['all', '全部细类', totalSubCnt], ...Array.from(subMap.entries()).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, k, v])];
          const subFrag = topDoc.createDocumentFragment();
          for (const [sk, label, cnt] of subs) {
            const s = topDoc.createElement('button');
            s.type = 'button';
            s.className = `fg-sub-pill${selectedSub === sk ? ' sel' : ''}`;
            s.title = `${label}（${cnt} 部）`;
            s.innerHTML = `<span class="fg-sub-name">${escapeHtml(label)}</span><span class="fg-sub-cnt">${cnt}</span>`;
            s.addEventListener('click', () => {
              selectedSub = sk;
              selectedWorkTag = '';
              selectedFranchiseId = '';
              workPage = 1;
              charPage = 1;
              renderWorkChips(false);
              renderCharList();
            });
            subFrag.appendChild(s);
          }
          subBar.innerHTML = '';
          subBar.appendChild(subFrag);
        }
      }
    }

    // 3) 2列整齐作品卡片网格（支持「大系列 → 小作品 → 角色」三层目录 + 单次 innerHTML 委托，120Hz 零掉帧）
    const q = (modal.querySelector('#fg_work_search').value || '').trim().toLowerCase();
    const filtered = getFilteredSortedWorks(q);
    const fBar = modal.querySelector('#fg_franchise_bar');
    const fTitle = modal.querySelector('#fg_franchise_title');

    const dispCacheKey = `${selectedCat}|${selectedSub}|${selectedRegion}|${selectedEra}|${workSortMode}|${q}|${selectedFranchiseId}|${workSeriesTab}`;
    let displayItems;
    if (dispCacheKey === workDisplayCacheKey) {
      displayItems = workDisplayCacheItems;
    } else {
      displayItems = [];
      if (q) {
        if (fBar) fBar.style.display = 'none';
        for (let i = 0; i < filtered.length; i++) displayItems.push({ type: 'work', w: filtered[i] });
      } else if (selectedFranchiseId) {
        const rule = FRANCHISE_RULES.find((r) => r.id === selectedFranchiseId);
        const subWorks = filtered.filter((w) => w.franchiseId === selectedFranchiseId);
        if (subWorks.length === 0) {
          selectedFranchiseId = '';
          if (fBar) fBar.style.display = 'none';
          for (let i = 0; i < filtered.length; i++) displayItems.push({ type: 'work', w: filtered[i] });
        } else {
          if (fBar) fBar.style.display = 'flex';
          if (fTitle) fTitle.textContent = `📁 ${rule ? rule.label : selectedFranchiseId}（${subWorks.length} 部小作品）`;
          for (let i = 0; i < subWorks.length; i++) displayItems.push({ type: 'work', w: subWorks[i] });
        }
      } else {
        if (fBar) fBar.style.display = 'none';
        const fMap = new Map();
        for (let i = 0; i < filtered.length; i++) {
          const w = filtered[i];
          if (w.franchiseId) {
            let g = fMap.get(w.franchiseId);
            if (!g) {
              g = { id: w.franchiseId, label: w.franchiseLabel, works: [], totalChars: 0, maxYear: 0, sub: w.sub };
              fMap.set(w.franchiseId, g);
            }
            g.works.push(w);
            g.totalChars += w.count;
            if (w.year && w.year > g.maxYear) g.maxYear = w.year;
          }
        }
        const emittedF = new Set();
        const seriesItems = [];
        const standaloneItems = [];
        for (let i = 0; i < filtered.length; i++) {
          const w = filtered[i];
          if (w.franchiseId) {
            const g = fMap.get(w.franchiseId);
            if (g && g.works.length >= 2) {
              if (!emittedF.has(w.franchiseId)) {
                emittedF.add(w.franchiseId);
                seriesItems.push({ type: 'franchise', g });
              }
              continue;
            }
          }
          standaloneItems.push({ type: 'work', w });
        }
        // 更新双端分段条精确计数（不破坏搜索穿透）
        modal.querySelectorAll('[data-wv-cnt="standalone"]').forEach((el) => { el.textContent = String(standaloneItems.length); });
        modal.querySelectorAll('[data-wv-cnt="series"]').forEach((el) => { el.textContent = String(seriesItems.length); });
        // 若当前分栏为空而另一分栏有内容（例如某筛选下无系列），仍保留用户选择并显示友好提示
        displayItems = workSeriesTab === 'series' ? seriesItems : standaloneItems;
      }
      workDisplayCacheKey = dispCacheKey;
      workDisplayCacheItems = displayItems;
    }

    const totalPages = Math.max(1, Math.ceil(displayItems.length / WORK_PAGE_SIZE));
    if (workPage > totalPages) workPage = totalPages;
    if (workPage < 1) workPage = 1;

    const hd = modal.querySelector('#fg_work_header');
    if (hd) {
      hd.textContent = selectedFranchiseId && !q
        ? `系列作品（${displayItems.length} 部）`
        : `全作品目录（${filtered.length.toLocaleString()} 部）`;
    }

    const box = modal.querySelector('#fg_work_chips');
    if (!box) return;

    if (!box.getAttribute('data-fg-delegated')) {
      box.setAttribute('data-fg-delegated', '1');
      box.addEventListener('click', (ev) => {
        const card = ev.target && ev.target.closest ? ev.target.closest('.fg-work-card') : null;
        if (!card) return;
        const fid = card.getAttribute('data-franchise');
        if (fid) {
          if (workScopeBatchMode) {
            const fItem = lastDisplayedWorkItems.find((x) => x.type === 'franchise' && x.g && x.g.id === fid);
            if (fItem && fItem.g && Array.isArray(fItem.g.works)) {
              const allSel = fItem.g.works.every((w) => workScopeSelTags.has(w.wtag));
              for (const w of fItem.g.works) {
                if (allSel) workScopeSelTags.delete(w.wtag);
                else workScopeSelTags.add(w.wtag);
              }
              renderWorkChips(false);
              return;
            }
          }
          selectedFranchiseId = fid;
          workPage = 1;
          renderWorkChips(false);
          box.scrollTop = 0;
          return;
        }
        const wt = card.getAttribute('data-wtag');
        if (!wt) return;
        if (workScopeBatchMode) {
          if (workScopeSelTags.has(wt)) workScopeSelTags.delete(wt);
          else workScopeSelTags.add(wt);
          renderWorkChips(false);
          return;
        }
        selectedWorkTag = wt; selectedFacetIdx = 0; selectedFacetGroup = 'all'; expandedPersonaKeys.clear();
        worksViewMode = 'chars';
        charPage = 1;
        const dirCard = modal.querySelector('#fg_works_dir_card');
        const charCard = modal.querySelector('#fg_works_char_card');
        if (dirCard) dirCard.style.display = 'none';
        if (charCard) charCard.style.display = 'block';
        renderCharList();
      });
    }

    // 同步双端分段按钮高亮与搜索穿透态
    modal.querySelectorAll('.fg-work-view-seg').forEach((seg) => {
      seg.classList.toggle('is-searching', Boolean(q));
      seg.querySelectorAll('.fg-wv-btn').forEach((b) => {
        b.classList.toggle('active', !q && b.dataset.wv === workSeriesTab);
      });
    });
    const slice = displayItems.slice((workPage - 1) * WORK_PAGE_SIZE, workPage * WORK_PAGE_SIZE);
    lastDisplayedWorkItems = slice;
    const batchBtn = modal.querySelector('#fg_work_scope_batch_btn');
    if (batchBtn) {
      batchBtn.textContent = workScopeBatchMode ? '✓ 退出多选' : '多选仅扫';
      batchBtn.className = workScopeBatchMode ? 'fg-btn sm green' : 'fg-btn sm sec';
    }
    const batchBar = modal.querySelector('#fg_work_scope_batch_bar');
    if (batchBar) batchBar.style.display = workScopeBatchMode ? 'flex' : 'none';
    const batchInfo = modal.querySelector('#fg_work_scope_batch_info');
    if (batchInfo) batchInfo.textContent = `已勾选 ${workScopeSelTags.size} 部（当前仅扫列表 ${cfg.scopeWorks.length} 部 · 支持跨页/点系列整组勾选）`;

    if (slice.length === 0) {
      box.innerHTML = '<div class="fg-muted" style="grid-column:1/-1;padding:12px 0;text-align:center;">没有匹配的作品</div>';
    } else {
      const scopeSet = cfg.scopeWorks.length > 0 ? new Set(cfg.scopeWorks) : null;
      const htmlParts = new Array(slice.length);
      for (let i = 0; i < slice.length; i++) {
        const item = slice[i];
        if (item.type === 'franchise') {
          const g = item.g;
          const fSelCnt = workScopeBatchMode ? g.works.filter((w) => workScopeSelTags.has(w.wtag)).length : 0;
          const fScopedCnt = scopeSet ? g.works.filter((w) => scopeSet.has(w.wtag)).length : 0;
          const fMark = workScopeBatchMode ? (fSelCnt === g.works.length ? '☑ ' : (fSelCnt > 0 ? '▣ ' : '☐ ')) : (fScopedCnt > 0 ? '● ' : '');
          const metaStr = `系列 · ${g.works.length}部`;
          htmlParts[i] = `<button type="button" class="fg-work-card fg-franchise-card fg-work-series${workScopeBatchMode && fSelCnt > 0 ? ' sel' : ''}" data-franchise="${escapeHtml(g.id)}" title="${escapeHtml(`${g.label} · ${workScopeBatchMode ? '点击整组勾选/取消' : '点击展开'} ${g.works.length} 部小作品`)}"><div class="fg-wc-main"><div class="fg-wc-name">${fMark}${escapeHtml(g.label)}</div><div class="fg-wc-en fg-wc-series-sub">系列合集 · 含 ${g.works.length} 部作品</div></div><div class="fg-wc-meta"><span class="fg-wc-cnt">${workScopeBatchMode ? `${fSelCnt}/${g.works.length}` : `${g.totalChars}人 ›`}</span><span class="fg-wc-yr fg-wc-series-meta">${escapeHtml(metaStr)}</span></div></button>`;
        } else {
          const w = item.w;
          const isScoped = scopeSet ? scopeSet.has(w.wtag) : false;
          const isPicked = workScopeBatchMode && workScopeSelTags.has(w.wtag);
          const subShort = (w.sub || '').split('/')[0].trim();
          const metaLeft = w.year ? String(w.year) : (subShort || '综合');
          const enPretty = String(w.wtag || '')
            .replace(/_/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/(^|[\s:\-\/\(])([a-z])/g, (_, p, c) => p + c.toUpperCase());
          const showEn = enPretty && enPretty.toLowerCase() !== String(w.cnLabel || '').trim().toLowerCase();
          const titleAttr = escapeHtml(`${w.cnLabel}${showEn ? ` / ${enPretty}` : ''} · ${w.sub}${w.year ? ` · ${w.year}年` : ''}`);
          const prefixMark = workScopeBatchMode ? (isPicked ? '☑ ' : '☐ ') : (isScoped ? '● ' : '');
          htmlParts[i] = `<button type="button" class="fg-work-card${(workScopeBatchMode ? isPicked : selectedWorkTag === w.wtag) ? ' sel' : ''}" data-wtag="${escapeHtml(w.wtag)}" title="${titleAttr}"><div class="fg-wc-main"><div class="fg-wc-name">${prefixMark}${escapeHtml(w.cnLabel)}</div>${showEn ? `<div class="fg-wc-en">${escapeHtml(enPretty)}</div>` : ''}</div><div class="fg-wc-meta"><span class="fg-wc-cnt">${w.count}人</span><span class="fg-wc-yr">${escapeHtml(metaLeft)}</span></div></button>`;
        }
      }
      box.innerHTML = htmlParts.join('');
    }
    if (pageOnly) box.scrollTop = 0;

    const pageInfo = modal.querySelector('#fg_work_page_info');
    if (pageInfo) pageInfo.textContent = `${workPage} / ${totalPages} 页`;
    const prevBtn = modal.querySelector('#fg_work_prev');
    const nextBtn = modal.querySelector('#fg_work_next');
    if (prevBtn) prevBtn.disabled = workPage <= 1;
    if (nextBtn) nextBtn.disabled = workPage >= totalPages;
    const __rwCost = Number((performance.now() - __rwT0).toFixed(2));
    if (pageOnly) perfStats.lastWorkPageMs = __rwCost; else perfStats.lastWorkRenderMs = __rwCost;
  }

  function renderCharList(preserveScroll = false) {
    const __rcT0 = performance.now();
    const modal = topDoc.getElementById(MODAL_ID);
    if (!modal) return;
    const titleEl = modal.querySelector('#fg_char_scope_title');
    const scopeBtn = modal.querySelector('#fg_toggle_scope_btn');
    const box = modal.querySelector('#fg_char_list');
    if (!box) return;

    const q = (modal.querySelector('#fg_char_search').value || '').trim().toLowerCase();
    const wObj = selectedWorkTag ? workByTag.get(selectedWorkTag) : null;

    if (wObj) {
      titleEl.textContent = `${wObj.cnLabel}（${wObj.count} 人）`;
      titleEl.title = `${wObj.cnLabel}（${wObj.count} 人）`;
      scopeBtn.style.display = 'inline-flex';
      const scoped = cfg.scopeWorks.includes(wObj.wtag);
      scopeBtn.textContent = scoped
        ? `✓ 已在仅扫(${cfg.scopeWorks.length})`
        : (cfg.scopeWorks.length > 0 ? `＋ 加入仅扫(${cfg.scopeWorks.length})` : '＋ 加入仅扫');
      scopeBtn.title = scoped
        ? `当前作品已在仅扫列表（共 ${cfg.scopeWorks.length} 部），点此移出`
        : (cfg.scopeWorks.length > 0 ? `加入仅扫列表（当前已选 ${cfg.scopeWorks.length} 部，可多选）` : '加入仅扫列表（可多选作品，开启后免作品名直触）');
      scopeBtn.className = scoped ? 'fg-btn sm green' : 'fg-btn sm sec';
    } else {
      titleEl.textContent = '全部作品角色';
      titleEl.title = '全部作品角色（搜名字点「手动中转」）';
      scopeBtn.style.display = 'none';
    }
    const bcRight = modal.querySelector('.fg-breadcrumb .fg-bc-right');
    const syncBcRightVis = () => {
      if (!bcRight) return;
      const fb = modal.querySelector('#fg_fold_skins_btn');
      const hasAny = (scopeBtn && scopeBtn.style.display !== 'none') || (fb && fb.style.display !== 'none');
      bcRight.style.display = hasAny ? '' : 'none';
    };
    syncBcRightVis();

    if (records.length === 0) {
      const emptyPager = modal.querySelector('#fg_char_pager');
      if (emptyPager) emptyPager.style.display = 'none';
      box.innerHTML = '<div class="fg-muted">尚未导入数据包，请先到「词库设置」导入。</div>';
      return;
    }

    const pager = modal.querySelector('#fg_char_pager');
    const gNeed = selectedCharGender !== 'all' ? Number(selectedCharGender) : 0;
    const hNeed = selectedCharHair || 0;
    const eNeed = selectedCharEye || 0;
    const minPostsNeed = Math.max(0, Number(selectedCharMinPosts) || 0);
    const hasHeatFilter = Boolean(minPostsNeed > 0 || selectedCharSort !== 'default');
    const hasTraitFilter = Boolean(gNeed || hNeed || eNeed || hasHeatFilter);
    const psPill = modal.querySelector('#fg_posts_updated_pill');
    if (psPill) {
      psPill.textContent = postsStatsMeta.updatedAt
        ? `热度快照：${postsStatsMeta.updatedAt}（每${postsStatsMeta.updateCadenceDays || 14}天同步）`
        : (recordPosts.length > 0 ? '热度已加载' : '同步 v4.7.0+ 后启用D站热度');
    }
    const matchTrait = (idx) => {
      if (!hasTraitFilter) return true;
      const m = recordTraits[idx] || 0;
      if (gNeed && (m & 3) !== gNeed) return false;
      if (hNeed && (m & hNeed) === 0) return false;
      if (eNeed && (m & eNeed) === 0) return false;
      if (minPostsNeed > 0 && (recordPosts[idx] || 0) < minPostsNeed) return false;
      return true;
    };
    const matchRecDirect = (idx, qLower) => {
      const r = records[idx];
      if (!r) return false;
      if (r[0] && String(r[0]).toLowerCase().includes(qLower)) return true;
      const ks = r[1];
      if (Array.isArray(ks)) {
        for (let j = 0; j < ks.length; j++) {
          if (ks[j] && String(ks[j]).toLowerCase().includes(qLower)) return true;
        }
      }
      return false;
    };
    const taxBar = modal.querySelector('#fg_taxonomy_bar');
    const foldBtn = modal.querySelector('#fg_fold_skins_btn');
    const pool = wObj ? wObj.indices : null;
    const compiledTax = (wObj && pool) ? getCompiledWorkTaxonomy(wObj.wtag, pool) : null;
    let activeFacetSet = null;
    if (taxBar) {
      if (compiledTax && compiledTax.facets.length > 0) {
        if (selectedFacetIdx >= compiledTax.facets.length) selectedFacetIdx = 0;
        const curFacet = compiledTax.facets[selectedFacetIdx];
        if (selectedFacetGroup !== 'all') {
          const gObj = curFacet.groups.find((g) => g.name === selectedFacetGroup);
          if (gObj) activeFacetSet = gObj.set;
          else selectedFacetGroup = 'all';
        }
        const barParts = [];
        if (compiledTax.facets.length > 1) {
          const nextIdx = (selectedFacetIdx + 1) % compiledTax.facets.length;
          barParts.push(`<button type="button" class="fg-tax-dim" data-tax-dim="${nextIdx}" title="点击切换细分维度">${escapeHtml(curFacet.name)} ⇄</button>`);
        } else {
          barParts.push(`<span style="font-size:11px;font-weight:700;color:var(--fg-muted);flex-shrink:0;">${escapeHtml(curFacet.name)}:</span>`);
        }
        barParts.push(`<button type="button" class="fg-tax-pill${selectedFacetGroup === 'all' ? ' active' : ''}" data-tax-group="all">全部 (${pool.length})</button>`);
        for (let gi = 0; gi < curFacet.groups.length; gi++) {
          const g = curFacet.groups[gi];
          barParts.push(`<button type="button" class="fg-tax-pill${selectedFacetGroup === g.name ? ' active' : ''}" data-tax-group="${escapeHtml(g.name)}">${escapeHtml(g.name)} · ${g.count}</button>`);
        }
        taxBar.innerHTML = barParts.join('');
        taxBar.style.display = 'flex';
      } else {
        taxBar.style.display = 'none';
        taxBar.innerHTML = '';
      }
    }
    const mySearchSeq = ++charSearchSeq;
    let allFound;
    if (pool) {
      if (!q && !hasTraitFilter && !activeFacetSet) {
        allFound = pool;
      } else {
        allFound = [];
        for (let p = 0; p < pool.length; p++) {
          const idx = pool[p];
          if (activeFacetSet && !activeFacetSet.has(idx)) continue;
          if ((!q || matchRecDirect(idx, q)) && matchTrait(idx)) allFound.push(idx);
        }
      }
    } else if (q) {
      if (scanWorker && scanWorkerReady && !arguments[1]) {
        searchCharsInWorkerAsync(q, 360, gNeed, hNeed, eNeed).then((workerIdxList) => {
          if (isDestroyed || mySearchSeq !== charSearchSeq) return;
          if (Array.isArray(workerIdxList)) {
            renderCharList(preserveScroll, workerIdxList.slice(0, 360));
          } else {
            renderCharList(preserveScroll, '__fallback__');
          }
        });
        return;
      }
      if (Array.isArray(arguments[1])) {
        allFound = arguments[1];
      } else {
        ensureSearchHaystack();
        allFound = [];
        const seen = new Set();
        if (q.length >= 2) {
          const bucket = bigramMap.get(q.slice(0, 2));
          if (bucket) {
            for (let b = 0; b < bucket.length && allFound.length < 360; b++) {
              const idx = bucket[b];
              if (searchHaystack[idx] && searchHaystack[idx].includes(q) && matchTrait(idx)) {
                seen.add(idx);
                allFound.push(idx);
              }
            }
          }
        }
        if (allFound.length < 180) {
          for (let i = 0; i < searchHaystack.length && allFound.length < 360; i++) {
            if (!seen.has(i) && searchHaystack[i].includes(q) && matchTrait(i)) allFound.push(i);
          }
        }
      }
    } else if (hasTraitFilter) {
      allFound = [];
      for (let i = 0; i < records.length; i++) {
        if (matchTrait(i)) allFound.push(i);
      }
    } else {
      if (pager) pager.style.display = 'none';
      box.innerHTML = '<div class="fg-muted">点上方任意作品胶囊可分页浏览该作品全部角色，或在上方输入框搜角色名 / 按性别发色瞳色组合筛选。</div>';
      return;
    }

    if (allFound.length === 0) {
      if (pager) pager.style.display = 'none';
      box.innerHTML = '<div class="fg-muted">未找到匹配角色</div>';
      return;
    }

    if (selectedCharSort === 'posts_desc' && recordPosts.length > 0) {
      allFound.sort((a, b) => (recordPosts[b] || 0) - (recordPosts[a] || 0) || a - b);
    } else if (selectedCharSort === 'posts_asc' && recordPosts.length > 0) {
      allFound.sort((a, b) => (recordPosts[a] || 0) - (recordPosts[b] || 0) || a - b);
    }
    const canFold = Boolean(wObj || allFound.length <= 3000);
    if (foldBtn) {
      foldBtn.style.display = canFold ? 'inline-flex' : 'none';
      foldBtn.textContent = foldSkinsMode ? '已折叠皮肤' : '折叠皮肤';
      foldBtn.className = foldSkinsMode ? 'fg-btn sm green' : 'fg-btn sm sec';
    }
    syncBcRightVis();
    const useFold = Boolean(canFold && foldSkinsMode);
    let displayGroups = null;
    if (useFold) {
      let listHash = 2166136261;
      for (let hi = 0; hi < allFound.length; hi++) {
        listHash = Math.imul(listHash ^ allFound[hi], 16777619) >>> 0;
      }
      const fKey = `${indexVersion}|${wObj ? wObj.wtag : ''}|${q}|${gNeed}|${hNeed}|${eNeed}|${minPostsNeed}|${selectedCharSort}|${selectedFacetIdx}|${selectedFacetGroup}|${allFound.length}|${listHash}`;
      if (charFoldCacheKey === fKey && Array.isArray(charFoldCacheGroups)) {
        displayGroups = charFoldCacheGroups;
      } else {
        displayGroups = foldCharIndices(allFound, wObj ? wObj.wtag : '', compiledTax);
        charFoldCacheKey = fKey;
        charFoldCacheGroups = displayGroups;
      }
    }
    if (useFold && Array.isArray(displayGroups) && recordPosts.length > 0 && (selectedCharSort === 'posts_desc' || selectedCharSort === 'posts_asc')) {
      const grpScore = (g) => {
        let mx = 0;
        for (let gi = 0; gi < g.indices.length; gi++) {
          const v = recordPosts[g.indices[gi]] || 0;
          if (v > mx) mx = v;
        }
        return mx;
      };
      displayGroups = displayGroups.slice().sort((a, b) => {
        const sa = grpScore(a), sb = grpScore(b);
        return selectedCharSort === 'posts_desc' ? (sb - sa || a.indices[0] - b.indices[0]) : (sa - sb || a.indices[0] - b.indices[0]);
      });
    }
    lastCharDisplayGroups = useFold && Array.isArray(displayGroups) ? displayGroups : [];
    const displayTotal = useFold ? displayGroups.length : allFound.length;

    const totalCharPages = Math.max(1, Math.ceil(displayTotal / CHAR_PAGE_SIZE));
    if (charPage > totalCharPages) charPage = totalCharPages;
    if (charPage < 1) charPage = 1;
    const startIdx = (charPage - 1) * CHAR_PAGE_SIZE;
    const endIdx = Math.min(displayTotal, startIdx + CHAR_PAGE_SIZE);

    if (pager) {
      pager.style.display = totalCharPages > 1 ? 'flex' : 'none';
      const cInfo = modal.querySelector('#fg_char_page_info');
      if (cInfo) {
        cInfo.textContent = useFold && displayTotal !== allFound.length
          ? `${charPage} / ${totalCharPages} 页 · ${displayTotal}人(${allFound.length}形态)`
          : `${charPage} / ${totalCharPages} 页 · ${allFound.length}人`;
      }
      const cp = modal.querySelector('#fg_char_prev');
      const cn = modal.querySelector('#fg_char_next');
      if (cp) cp.disabled = charPage <= 1;
      if (cn) cn.disabled = charPage >= totalCharPages;
    }

    // 单一事件委托：支持皮肤折叠展开、触发词按需构建与手动中转防抖写入
    if (!box.getAttribute('data-fg-char-delegated')) {
      box.setAttribute('data-fg-char-delegated', '1');
      box.addEventListener('click', (ev) => {
        const foldToggle = ev.target && ev.target.closest ? ev.target.closest('button[data-persona-key]') : null;
        if (foldToggle) {
          const pk = foldToggle.getAttribute('data-persona-key');
          if (pk && typeof openVariantSheetByKey === 'function') {
            openVariantSheetByKey(pk);
          }
          return;
        }
        const btn = ev.target && ev.target.closest ? ev.target.closest('button[data-act]') : null;
        if (!btn) return;
        const wrap = btn.closest('.fg-item-wrap');
        const idx = Number(btn.getAttribute('data-idx'));
        if (!Number.isFinite(idx) || !records[idx]) return;
        const act = btn.getAttribute('data-act');
        if (act === 'edit') {
          if (typeof openDiyEditor === 'function') openDiyEditor(idx);
          return;
        }
        if (act === 'danbooru') {
          ev.preventDefault();
          ev.stopPropagation();
          const recObj = records[idx];
          const oldTxt = btn.textContent;
          const go = (t) => {
            btn.textContent = oldTxt;
            const url = buildDanbooruTagUrl(t);
            if (!url) { showToast('未找到该角色的英文 Danbooru Tag', true); return; }
            if (isDanbooruWarnSkipped()) {
              openExternalDanbooruUrl(url);
            } else {
              openDanbooruConfirmDialog(url, t);
            }
          };
          try {
            const cachedContent = (contentCache && contentCache.get(idx)) || recObj[3] || '';
            const tag = extractDanbooruCharTag(recObj[0], recObj[1], cachedContent);
            if (tag) { go(tag); return; }
            btn.textContent = '读取中...';
            fetchCharContentsByIndices([idx]).then((cm) => {
              const c = (cm && typeof cm.get === 'function' ? cm.get(idx) : '') || '';
              go(extractDanbooruCharTag(recObj[0], recObj[1], c));
            }).catch((err) => {
              btn.textContent = oldTxt;
              showToast('读取角色 Tag 失败：' + (err && err.message ? err.message : err), true);
            });
          } catch (err) {
            btn.textContent = oldTxt;
            showToast('打开 D站失败：' + (err && err.message ? err.message : err), true);
          }
          return;
        }
        if (act === 'detail') {
          const drawer = wrap ? wrap.querySelector('.fg-kw-drawer') : null;
          if (!drawer) return;
          const isOpen = drawer.style.display !== 'none';
          if (isOpen) {
            drawer.style.display = 'none';
            btn.textContent = '触发词';
          } else {
            if (!drawer.getAttribute('data-loaded')) {
              const tInfo = describeCharTriggerInfo(idx);
              if (!tInfo.content) {
                drawer.innerHTML = '<div class="fg-muted">正在按需读取角色设定正文...</div>';
                fetchCharContentsByIndices([idx]).then((cm) => {
                  tInfo.content = cm.get(idx) || '';
                  drawer.innerHTML = buildTriggerDetailHTML(tInfo);
                  drawer.setAttribute('data-loaded', '1');
                });
              } else {
                drawer.innerHTML = buildTriggerDetailHTML(tInfo);
                drawer.setAttribute('data-loaded', '1');
              }
            }
            drawer.style.display = 'block';
            btn.textContent = '收起';
          }
          return;
        }
        const cid = recordIds[idx];
        const rec = records[idx];
        if (act === 'unblock') {
          cfg.blockedIds = cfg.blockedIds.filter((x) => x !== cid);
          saveCfg();
          const nowPinned = cfg.pinnedIds.includes(cid);
          btn.setAttribute('data-act', 'pin');
          btn.className = nowPinned ? 'fg-btn sm sec' : 'fg-btn sm green';
          btn.textContent = nowPinned ? '移出手动' : '手动中转';
          scheduleSync(120, `恢复 ${rec[0]}`);
        } else if (act === 'pin') {
          const isPinned = cfg.pinnedIds.includes(cid);
          if (isPinned) {
            cfg.pinnedIds = cfg.pinnedIds.filter((x) => x !== cid);
            btn.className = 'fg-btn sm green';
            btn.textContent = '手动中转';
          } else {
            cfg.pinnedIds.push(cid);
            btn.className = 'fg-btn sm sec';
            btn.textContent = '移出手动';
          }
          saveCfg();
          scheduleSync(120, isPinned ? '移出手动' : `手动中转 ${rec[0]}`);
        }
      });
    }

    const pinnedSet = new Set(cfg.pinnedIds);
    const blockedSet = new Set(cfg.blockedIds);
    const fixedWorkLabel = wObj ? wObj.cnLabel : '';
    // v4.1.5 方案B：主列表保持单层整齐卡片 + 点击「N形态 ›」打开专属形态图鉴抽屉（PC居中浮层 / 手机Bottom Sheet）
    // 严格仅在前端抽屉展示给玩家看，绝不写入世界书或发送给 AI
    const CN_VISUAL_GLOSS = {
      white_hair: '白发', silver_hair: '银发', black_hair: '黑发', blonde_hair: '金发',
      red_hair: '红发', blue_hair: '蓝发', pink_hair: '粉发', green_hair: '绿发',
      purple_hair: '紫发', brown_hair: '棕发', grey_hair: '灰发', orange_hair: '橘发',
      long_hair: '长发', short_hair: '短发', twintails: '双马尾', ponytail: '马尾',
      braid: '麻花辫', twin_braids: '双麻花辫', hair_bun: '丸子头', double_bun: '双丸子头',
      drill_hair: '螺旋卷发', wavy_hair: '波浪长发', curly_hair: '卷发', ahoge: '呆毛',
      red_eyes: '红瞳', blue_eyes: '蓝瞳', yellow_eyes: '金瞳', green_eyes: '绿瞳',
      purple_eyes: '紫瞳', pink_eyes: '粉瞳', orange_eyes: '橘瞳', black_eyes: '黑瞳',
      brown_eyes: '棕瞳', grey_eyes: '灰瞳', heterochromia: '异色瞳',
      rinnegan: '轮回眼', sharingan: '写轮眼', glowing_eyes: '发光瞳', slit_pupils: '竖瞳',
      glasses: '眼镜', sunglasses: '墨镜', goggles: '护目镜', eyepatch: '眼罩', mask: '面具',
      horns: '头角', demon_horns: '恶魔角', halo: '光环', wings: '羽翼', angel_wings: '天使翼',
      demon_wings: '恶魔翼', bat_wings: '蝠翼', fairy_wings: '精灵翼',
      cat_ears: '猫耳', fox_ears: '狐耳', rabbit_ears: '兔耳', wolf_ears: '狼耳',
      dog_ears: '犬耳', horse_ears: '马耳', elf_ears: '精灵耳', pointy_ears: '尖耳',
      tail: '尾巴', cat_tail: '猫尾', fox_tail: '狐尾', dragon_tail: '龙尾', demon_tail: '恶魔尾',
      scar: '伤疤', scar_on_face: '面部伤疤', tattoo: '纹身', facial_mark: '面纹',
      bikini: '比基尼', swimsuit: '泳装', 'one-piece_swimsuit': '连体泳衣', school_swimsuit: '校园泳衣',
      kimono: '和服', yukata: '浴衣', miko: '巫女服', hakama: '袴裤', haori: '羽织', white_haori: '白羽织',
      china_dress: '旗袍', qipao: '旗袍', hanfu: '汉服',
      maid: '女仆装', maid_headdress: '女仆发饰', bunny_girl: '兔女郎装', playboy_bunny: '兔女郎装',
      wedding_dress: '婚纱', bridal_veil: '头纱', evening_gown: '晚礼服', ball_gown: '舞会礼裙',
      dress: '连衣裙', white_dress: '白裙', black_dress: '黑裙', red_dress: '红裙', blue_dress: '蓝裙',
      pink_dress: '粉裙', sundress: '夏日连衣裙', gothic_lolita: '哥特洛丽塔', lolita_fashion: '洛丽塔裙',
      school_uniform: '校服', serafuku: '水手服', sailor_collar: '水手领', blazer: '西装校服',
      suit: '西装', business_suit: '正装西服', tuxedo: '燕尾服', necktie: '领带',
      armor: '盔甲', plate_armor: '重甲', breastplate: '胸甲', bodysuit: '紧身衣', plugsuit: '驾驶服',
      military_uniform: '军装', police_uniform: '警服', nurse: '护士服', nun: '修女服',
      witch_hat: '魔女帽', wizard_hat: '巫师帽', crown: '王冠', tiara: '头冠', beret: '贝雷帽',
      santa_costume: '圣诞装', race_queen: '赛车女郎装', cheerleader: '啦啦队服',
      hoodie: '连帽卫衣', sweater: '毛衣', cardigan: '针织开衫', jacket: '夹克', coat: '大衣',
      cloak: '斗篷', cape: '披风', white_cloak: '白色斗篷', black_cloak: '黑色斗篷',
      akatsuki_cloak: '晓组织风衣', labcoat: '白大褂', apron: '围裙',
      pajamas: '睡衣', gym_uniform: '体操服', track_suit: '运动服', sportswear: '运动装',
      thighhighs: '过膝袜', pantyhose: '连裤袜', black_pantyhose: '黑丝', white_thighhighs: '白丝',
      boots: '长靴', high_heels: '高跟鞋', barefoot: '赤足', gloves: '手套', scarf: '围巾',
      sword: '配剑', katana: '武士刀', spear: '长枪', bow: '弓箭', staff: '法杖', gun: '枪械',
      chibi: 'Q版造型', miniature: '迷你形态', animal_costume: '兽装',
    };

    const parseLineTagsCn = (content, prefix) => {
      const m = String(content || '').match(new RegExp(prefix + '[:：\\s]*([^。\n]+)'));
      if (!m) return [];
      return m[1]
        .split(/[,，]+/)
        .map((x) => x.trim().toLowerCase().replace(/\s+/g, '_'))
        .filter((x) => x && x !== '无' && x !== 'character_focus' && x !== 'official_outfit' && x !== 'anime_style');
    };

    const getPlayerVariantNote = (subIdx, baseIdx, isBaseCard) => {
      const ct = getCtagFromIdx(subIdx);
      // 1. 优先读取 v4.5.1 数据包中精编的人话原作设定+外貌说明
      if (ct && basePackVariantNotes && basePackVariantNotes[ct]) {
        return String(basePackVariantNotes[ct]).trim();
      }
      if (isBaseCard) {
        return '「本体」角色常驻基准造型，搭配服装区自由换装最百搭。';
      }
      // 2. 长尾皮肤：仅用全中文词典提炼自然人话（严禁向玩家甩生硬英文下划线 Tag）
      const subC = String((records[subIdx] && records[subIdx][3]) || contentCache.get(subIdx) || '');
      const baseC = String((records[baseIdx] && records[baseIdx][3]) || contentCache.get(baseIdx) || '');
      if (!subC || !baseC) return '';
      const baseApp = new Set(parseLineTagsCn(baseC, '角色的外貌tag是'));
      const subAppCn = Array.from(new Set(
        parseLineTagsCn(subC, '角色的外貌tag是')
          .filter((t) => !baseApp.has(t) && CN_VISUAL_GLOSS[t])
          .map((t) => CN_VISUAL_GLOSS[t])
      ));
      const baseOut = new Set(parseLineTagsCn(baseC, '原作的服装tag是'));
      const subOutCn = Array.from(new Set(
        parseLineTagsCn(subC, '原作的服装tag是')
          .filter((t) => !baseOut.has(t) && CN_VISUAL_GLOSS[t])
          .map((t) => CN_VISUAL_GLOSS[t])
      ));
      if (subAppCn.length > 0 && subOutCn.length > 0) {
        return `「外貌与穿搭变化」带${subAppCn.slice(0, 3).join('、')}特征，换穿${subOutCn.slice(0, 3).join('、')}造型。`;
      }
      if (subOutCn.length > 0) {
        return `「换装造型」保留本体长相，直接换穿${subOutCn.slice(0, 4).join('、')}（不占服装区名额）。`;
      }
      if (subAppCn.length > 0) {
        return `「外观变化形态」相较本体带有${subAppCn.slice(0, 4).join('、')}特征，直接锁定该形态。`;
      }
      // 3. 宁缺毋滥：无精编说明且无中文视觉词命中时直接隐藏中行，不塞废话
      return '';
    };

    const formatNoteHtml = (txt) => {
      if (!txt) return '';
      const m = txt.match(/^(「[^」]{1,18}」)(.*)$/);
      if (m) {
        return `<span class="fg-vs-note-lead">${escapeHtml(m[1])}</span>${escapeHtml(m[2])}`;
      }
      return escapeHtml(txt);
    };

    const getShortVariantTitle = (idx, baseLabel, isBaseCard) => {
      const full = cleanDisplayCharName((records[idx] && records[idx][0]) || '');
      if (isBaseCard) return full || baseLabel;
      if (baseLabel && full.startsWith(baseLabel)) {
        let rest = full.slice(baseLabel.length).trim();
        rest = rest.replace(/^[（(]/, '').replace(/[）)]$/, '').replace(/^[·・\-_\s]+/, '').trim();
        if (rest) return rest;
      }
      return full;
    };

    const buildSingleCharCardHtml = (idx, skinBadgeHtml = '') => {
      const rec = records[idx];
      const cid = recordIds[idx];
      const pinned = pinnedSet.has(cid);
      const blocked = blockedSet.has(cid);
      const nameStr = String(rec[0] || '');
      const keys = Array.isArray(rec[1]) ? rec[1] : [];
      const sec = Array.isArray(rec[2]) ? rec[2] : [];
      const wLabel = fixedWorkLabel || ((workByTag.get(recordWorkTag[idx]) || {}).cnLabel || '');
      const keysPreview = keys.slice(0, 5).join(' / ') + (keys.length > 5 ? ` 等${keys.length}个` : '');
      const isBase = nameStr.indexOf('（') === -1 && nameStr.indexOf('(') === -1;
      let hasDirect = false;
      if (isBase && sec.length > 0) {
        for (let j = 0; j < keys.length; j++) {
          if (uniqueBaseFullNames.has(String(keys[j] || '').trim().toLowerCase())) { hasDirect = true; break; }
        }
      }
      const secPreview = sec.length === 0
        ? '无辅助词限制'
        : (hasDirect
          ? `★ 全名直通 · 辅助词：${sec.slice(0, 3).join(' / ')}${sec.length > 3 ? ` 等${sec.length}个` : ''}`
          : `需辅助词：${sec.slice(0, 3).join(' / ')}${sec.length > 3 ? ` 等${sec.length}个` : ''}`);
      const actBtnHtml = blocked
        ? `<button type="button" class="fg-btn sm danger" data-act="unblock" data-idx="${idx}">🚫 已屏蔽·恢复</button>`
        : `<button type="button" class="fg-btn sm ${pinned ? 'sec' : 'green'}" data-act="pin" data-idx="${idx}">${pinned ? '移出手动' : '手动中转'}</button>`;
      const pcVal = recordPosts[idx] || 0;
      const heatPillHtml = recordPosts.length > 0
        ? `<span class="fg-char-heat-pill${pcVal === 0 ? ' zero' : ''}" title="Danbooru 精准贴图数：${pcVal.toLocaleString()}（快照：${escapeHtml(postsStatsMeta.updatedAt || '最新')} · 每${postsStatsMeta.updateCadenceDays || 14}天更新）">🔥 ${pcVal.toLocaleString()}</span>`
        : '';
      const workPillHtml = wLabel ? `<span class="fg-char-work-pill" title="${escapeHtml(wLabel)}">${escapeHtml(wLabel)}</span>` : '';
      return `<div class="fg-item-wrap"><div class="fg-item fg-char-card"><div class="fg-char-head"><strong class="fg-char-name" title="${escapeHtml(cleanDisplayCharName(nameStr))}">${escapeHtml(cleanDisplayCharName(nameStr))}</strong>${heatPillHtml}${skinBadgeHtml}${workPillHtml}</div><div class="fg-kw-line">触发词：${escapeHtml(keysPreview || '无')} · ${escapeHtml(secPreview)}</div><div class="fg-char-foot"><button type="button" class="fg-btn sm sec fg-char-detail-btn" data-act="detail" data-idx="${idx}">触发词</button><button type="button" class="fg-btn sm sec" data-act="edit" data-idx="${idx}" title="DIY修改此角色译名/触发词/画图设定">DIY</button><button type="button" class="fg-btn sm sec" data-act="danbooru" data-idx="${idx}" title="跳转 Danbooru 原站查看该角色标签">D站</button>${actBtnHtml}</div></div><div class="fg-kw-drawer" style="display:none;"></div></div>`;
    };

    // 专属形态图鉴抽屉（PC居中浮层 + 手机Bottom Sheet）
    const ensureVariantSheetEl = () => {
      let bd = modal.querySelector('#fg_variant_sheet_backdrop');
      if (bd) return bd;
      bd = topDoc.createElement('div');
      bd.id = 'fg_variant_sheet_backdrop';
      bd.className = 'fg-vs-backdrop';
      bd.innerHTML = `<div class="fg-vs-panel" id="fg_variant_sheet" role="dialog" aria-modal="true"><div class="fg-vs-handle"></div><div class="fg-vs-head"><div class="fg-vs-title-wrap"><div class="fg-vs-title" id="fg_vs_title"></div><div class="fg-vs-sub" id="fg_vs_sub"></div></div><div style="display:flex;align-items:center;gap:6px;flex-shrink:0;"><button type="button" class="fg-btn sm sec" id="fg_vs_toggle_all_notes" style="font-size:11px;padding:3px 8px;">展开说明</button><button type="button" class="fg-vs-close" id="fg_vs_close" title="关闭 (ESC)">✕</button></div></div><div class="fg-vs-search-bar" id="fg_vs_search_bar" style="display:none;"><input type="text" class="fg-vs-search" id="fg_vs_search" placeholder="筛选形态名或外观关键词（如：泳装、礼服、觉醒）..."></div><div class="fg-vs-body" id="fg_vs_body"></div></div>`;
      modal.appendChild(bd);
      const closeSheet = () => {
        bd.classList.remove('open');
        bd.removeAttribute('data-open-key');
      };
      bd.addEventListener('click', (ev) => {
        if (ev.target === bd) closeSheet();
      });
      bd.querySelector('#fg_vs_close')?.addEventListener('click', closeSheet);
      bd.querySelector('#fg_vs_toggle_all_notes')?.addEventListener('click', (ev) => {
        const tBtn = ev.currentTarget;
        const body = bd.querySelector('#fg_vs_body');
        if (!body) return;
        const allNotes = Array.from(body.querySelectorAll('.fg-vs-note[data-has-note="1"]'));
        if (allNotes.length === 0) return;
        const anyClosed = allNotes.some((el) => !el.classList.contains('open'));
        allNotes.forEach((el) => el.classList.toggle('open', anyClosed));
        body.querySelectorAll('button[data-vs-act="note"]').forEach((b) => {
          b.textContent = anyClosed ? '收起说明 ▴' : '说明 ▾';
        });
        if (tBtn) tBtn.textContent = anyClosed ? '收起说明' : '展开说明';
      });
      if (typeof bindBottomSheetSwipeDismiss === 'function') {
        bindBottomSheetSwipeDismiss(bd.querySelector('#fg_variant_sheet'), closeSheet, '#fg_vs_body');
      }
      topWin.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && bd.classList.contains('open')) {
          ev.stopPropagation();
          closeSheet();
        }
      }, typeof getLifecycleOpts === 'function' ? getLifecycleOpts() : undefined);
      const vsSearchEl = bd.querySelector('#fg_vs_search');
      if (vsSearchEl) {
        let vsComposing = false;
        const runVsSearch = () => {
          const curKey = bd.getAttribute('data-open-key');
          if (curKey && typeof renderVariantSheetBody === 'function') renderVariantSheetBody(curKey);
        };
        vsSearchEl.addEventListener('compositionstart', () => { vsComposing = true; });
        vsSearchEl.addEventListener('compositionend', () => { vsComposing = false; runVsSearch(); });
        vsSearchEl.addEventListener('input', (ev) => {
          if ((ev && ev.isComposing) || vsComposing) return;
          runVsSearch();
        });
      }
      bd.querySelector('#fg_vs_body')?.addEventListener('click', (ev) => {
        const noteBtn = ev.target && ev.target.closest ? ev.target.closest('button[data-vs-act="note"]') : null;
        if (noteBtn) {
          const row = noteBtn.closest('.fg-vs-row');
          const nEl = row ? row.querySelector('.fg-vs-note') : null;
          if (nEl) {
            const willOpen = !nEl.classList.contains('open');
            nEl.classList.toggle('open', willOpen);
            noteBtn.textContent = willOpen ? '收起说明 ▴' : '说明 ▾';
          }
          return;
        }
        const btn = ev.target && ev.target.closest ? ev.target.closest('button[data-vs-act]') : null;
        if (!btn) return;
        const idx = Number(btn.getAttribute('data-idx'));
        const act = btn.getAttribute('data-vs-act');
        if (!Number.isFinite(idx) || !records[idx]) return;
        const row = btn.closest('.fg-vs-row');
        if (act === 'pin') {
          const cid = recordIds[idx];
          const pIdx = cfg.pinnedIds.indexOf(cid);
          const isPinned = pIdx >= 0;
          if (isPinned) {
            cfg.pinnedIds.splice(pIdx, 1);
            btn.className = 'fg-btn sm green';
            btn.textContent = '手动中转';
          } else {
            cfg.pinnedIds.push(cid);
            btn.className = 'fg-btn sm sec';
            btn.textContent = '移出手动';
          }
          saveCfg();
          scheduleSync(120, isPinned ? '移出手动' : `手动中转 ${records[idx][0]}`);
          const curKey = bd.getAttribute('data-open-key');
          if (curKey && typeof renderVariantSheetBody === 'function') renderVariantSheetBody(curKey, true);
          renderCharList(true);
          return;
        }
        if (act === 'unblock') {
          const cid = recordIds[idx];
          cfg.blockedIds = cfg.blockedIds.filter((x) => x !== cid);
          saveCfg();
          scheduleSync(120, `恢复 ${records[idx][0]}`);
          const curKey = bd.getAttribute('data-open-key');
          if (curKey && typeof renderVariantSheetBody === 'function') renderVariantSheetBody(curKey, true);
          renderCharList(true);
          return;
        }
        if (act === 'edit') {
          closeSheet();
          if (typeof openDiyEditor === 'function') openDiyEditor(idx);
          return;
        }
        if (act === 'danbooru') {
          const recObj = records[idx];
          const cachedContent = (contentCache && contentCache.get(idx)) || recObj[3] || '';
          const tag = extractDanbooruCharTag(recObj[0], recObj[1], cachedContent) || getCtagFromIdx(idx);
          const url = buildDanbooruTagUrl(tag);
          if (!url) { showToast('未找到该角色的英文 Danbooru Tag', true); return; }
          if (isDanbooruWarnSkipped()) openExternalDanbooruUrl(url);
          else openDanbooruConfirmDialog(url, tag);
          return;
        }
        if (act === 'detail') {
          const drawer = row ? row.querySelector('.fg-vs-drawer') : null;
          if (!drawer) return;
          const isOpen = drawer.style.display !== 'none';
          if (isOpen) {
            drawer.style.display = 'none';
            btn.textContent = '触发词';
          } else {
            if (!drawer.getAttribute('data-loaded')) {
              const tInfo = describeCharTriggerInfo(idx);
              if (!tInfo.content) {
                drawer.innerHTML = '<div class="fg-muted">正在读取角色设定...</div>';
                fetchCharContentsByIndices([idx]).then((cm) => {
                  tInfo.content = cm.get(idx) || '';
                  drawer.innerHTML = buildTriggerDetailHTML(tInfo);
                  drawer.setAttribute('data-loaded', '1');
                });
              } else {
                drawer.innerHTML = buildTriggerDetailHTML(tInfo);
                drawer.setAttribute('data-loaded', '1');
              }
            }
            drawer.style.display = 'block';
            btn.textContent = '收起触发词';
          }
        }
      });
      return bd;
    };

    const renderVariantSheetBody = (pk, preserveScrollOnly = false) => {
      const bd = modal.querySelector('#fg_variant_sheet_backdrop');
      if (!bd || !Array.isArray(lastCharDisplayGroups)) return;
      const grp = lastCharDisplayGroups.find((g) => g.key === pk);
      if (!grp) return;
      const baseIdx = grp.indices[0];
      const baseLabel = grp.label || cleanDisplayCharName((records[baseIdx] && records[baseIdx][0]) || '');
      const curPinned = new Set(cfg.pinnedIds);
      const curBlocked = new Set(cfg.blockedIds);
      let pinnedInGrp = 0;
      for (let i = 0; i < grp.indices.length; i++) {
        if (curPinned.has(recordIds[grp.indices[i]])) pinnedInGrp++;
      }
      const titleEl = bd.querySelector('#fg_vs_title');
      const subEl = bd.querySelector('#fg_vs_sub');
      const sBar = bd.querySelector('#fg_vs_search_bar');
      const sInp = bd.querySelector('#fg_vs_search');
      const bodyEl = bd.querySelector('#fg_vs_body');
      if (titleEl) titleEl.textContent = baseLabel;
      if (subEl) subEl.textContent = `共 ${grp.indices.length} 个形态${pinnedInGrp > 0 ? ` · 已手动中转 ${pinnedInGrp}` : ''} · 仅玩家可见说明`;
      if (sBar) sBar.style.display = grp.indices.length >= 6 ? 'block' : 'none';
      const sq = (sInp && grp.indices.length >= 6 ? String(sInp.value || '').trim().toLowerCase() : '');

      const rowsHtml = [];
      const needHydrate = new Set();
      for (let i = 0; i < grp.indices.length; i++) {
        const sIdx = grp.indices[i];
        const isBase = i === 0;
        const shortName = getShortVariantTitle(sIdx, baseLabel, isBase);
        const noteText = getPlayerVariantNote(sIdx, baseIdx, isBase);
        if (sq) {
          const hay = `${shortName} ${records[sIdx] && records[sIdx][0] || ''} ${noteText}`.toLowerCase();
          if (!hay.includes(sq)) continue;
        }
        const cid = recordIds[sIdx];
        const isPinned = curPinned.has(cid);
        const isBlocked = curBlocked.has(cid);
        const actBtn = isBlocked
          ? `<button type="button" class="fg-btn sm danger" data-vs-act="unblock" data-idx="${sIdx}">恢复</button>`
          : `<button type="button" class="fg-btn sm ${isPinned ? 'sec' : 'green'}" data-vs-act="pin" data-idx="${sIdx}">${isPinned ? '移出手动' : '手动中转'}</button>`;
        const baseTagHtml = isBase ? `<span class="fg-vs-base-tag">本体</span>` : '';
        const vsPc = recordPosts[sIdx] || 0;
        const vsHeatHtml = recordPosts.length > 0
          ? `<span class="fg-char-heat-pill${vsPc === 0 ? ' zero' : ''}" title="Danbooru 精准贴图数：${vsPc.toLocaleString()}（快照：${escapeHtml(postsStatsMeta.updatedAt || '最新')}）">🔥 ${vsPc.toLocaleString()}</span>`
          : '';
        const hasNote = Boolean(noteText);
        const noteHtml = `<div class="fg-vs-note" data-vs-sub="${sIdx}" data-vs-base="${baseIdx}" data-has-note="${hasNote ? '1' : '0'}">${hasNote ? formatNoteHtml(noteText) : ''}</div>`;
        const noteToggleHtml = `<button type="button" class="fg-vs-link" data-vs-act="note" data-idx="${sIdx}" style="${hasNote ? '' : 'display:none;'}">说明 ▾</button><span class="fg-vs-dot" data-vs-note-dot="${sIdx}" style="${hasNote ? '' : 'display:none;'}">·</span>`;
        if (!isBase && !(basePackVariantNotes && basePackVariantNotes[getCtagFromIdx(sIdx)])) {
          if (!((records[sIdx] && records[sIdx][3]) || contentCache.get(sIdx))) needHydrate.add(sIdx);
          if (!((records[baseIdx] && records[baseIdx][3]) || contentCache.get(baseIdx))) needHydrate.add(baseIdx);
        }
        rowsHtml.push(`<div class="fg-vs-row"><div class="fg-vs-row-top"><div class="fg-vs-row-name-wrap"><span class="fg-vs-row-name">${escapeHtml(shortName)}</span>${vsHeatHtml}${baseTagHtml}</div>${actBtn}</div><div class="fg-vs-row-foot">${noteToggleHtml}<button type="button" class="fg-vs-link" data-vs-act="detail" data-idx="${sIdx}">触发词</button><span class="fg-vs-dot">·</span><button type="button" class="fg-vs-link" data-vs-act="edit" data-idx="${sIdx}">DIY</button><span class="fg-vs-dot">·</span><button type="button" class="fg-vs-link" data-vs-act="danbooru" data-idx="${sIdx}">D站</button></div>${noteHtml}<div class="fg-vs-drawer" style="display:none;"></div></div>`);
      }
      const prevScroll = preserveScrollOnly && bodyEl ? bodyEl.scrollTop : 0;
      if (bodyEl) {
        bodyEl.innerHTML = rowsHtml.length > 0 ? rowsHtml.join('') : '<div class="fg-muted" style="text-align:center;padding:24px 0;">未找到匹配的形态</div>';
        if (preserveScrollOnly) bodyEl.scrollTop = prevScroll;
      }
      if (needHydrate.size > 0 && typeof fetchCharContentsByIndices === 'function') {
        fetchCharContentsByIndices(Array.from(needHydrate)).then((cm) => {
          if (!cm || !bodyEl) return;
          cm.forEach((v, k) => { if (v) contentCache.set(k, v); });
          bodyEl.querySelectorAll('.fg-vs-note[data-vs-sub]').forEach((el) => {
            const si = Number(el.getAttribute('data-vs-sub'));
            const bi = Number(el.getAttribute('data-vs-base'));
            if (Number.isFinite(si) && Number.isFinite(bi) && si !== bi) {
              const txt = getPlayerVariantNote(si, bi, false);
              if (txt) {
                el.innerHTML = formatNoteHtml(txt);
                el.setAttribute('data-has-note', '1');
                const row = el.closest('.fg-vs-row');
                const nb = row ? row.querySelector('button[data-vs-act="note"]') : null;
                const nd = row ? row.querySelector(`[data-vs-note-dot="${si}"]`) : null;
                if (nb) nb.style.display = '';
                if (nd) nd.style.display = '';
              }
            }
          });
        }).catch(() => {});
      }
    };

    const openVariantSheetByKey = (pk) => {
      const bd = ensureVariantSheetEl();
      bd.setAttribute('data-open-key', pk);
      const sInp = bd.querySelector('#fg_vs_search');
      if (sInp) sInp.value = '';
      const tAll = bd.querySelector('#fg_vs_toggle_all_notes');
      if (tAll) tAll.textContent = '展开说明';
      renderVariantSheetBody(pk, false);
      bd.classList.add('open');
    };

    const htmlParts = new Array(endIdx - startIdx);
    for (let k = startIdx; k < endIdx; k++) {
      if (useFold) {
        const grp = displayGroups[k];
        if (grp.indices.length === 1) {
          htmlParts[k - startIdx] = buildSingleCharCardHtml(grp.indices[0]);
        } else {
          const baseIdx = grp.indices[0];
          let subPinned = 0;
          for (let si = 1; si < grp.indices.length; si++) {
            if (pinnedSet.has(recordIds[grp.indices[si]])) subPinned++;
          }
          const pinPill = subPinned > 0 ? `<span class="fg-skin-pin-cnt">已选${subPinned}</span>` : '';
          const badge = `<button type="button" class="fg-skin-badge" data-persona-key="${escapeHtml(grp.key)}" title="点击打开全部 ${grp.indices.length} 个形态与说明">${grp.indices.length}形态 ›${pinPill}</button>`;
          htmlParts[k - startIdx] = buildSingleCharCardHtml(baseIdx, badge);
        }
      } else {
        htmlParts[k - startIdx] = buildSingleCharCardHtml(allFound[k]);
      }
    }
    const __prevScrollTop = preserveScroll ? box.scrollTop : 0;
    box.innerHTML = htmlParts.join('');
    box.scrollTop = __prevScrollTop;

    perfStats.lastCharRenderMs = Number((performance.now() - __rcT0).toFixed(2));
    if (perfStats.fpsActive) {
      const hud = modal.querySelector('#fg_perf_hud');
      if (hud) hud.textContent = `⚡ ${perfStats.fpsNow || '-'}fps · 作品${perfStats.lastWorkPageMs || perfStats.lastWorkRenderMs}ms · 角色${perfStats.lastCharRenderMs}ms · 扫描${perfStats.lastScanMs}ms`;
    }
  }

