  // ==================== 主面板挂载、服装页签、批量工具栏与 DIY 编辑器 (ui/modal-mount.js) ====================
  let switchToSettingsCloudCenter = null;
  let atlasShortcut = null;

  function removeAtlasWindowListeners() {
    if (atlasShortcut) topDoc.removeEventListener('keydown', atlasShortcut);
    atlasShortcut = null;
    if (vpResizeHandler) {
      topWin.removeEventListener('resize', vpResizeHandler);
      topWin.removeEventListener('orientationchange', vpResizeHandler);
      topWin.visualViewport?.removeEventListener('resize', vpResizeHandler);
      topWin.visualViewport?.removeEventListener('scroll', vpResizeHandler);
      vpResizeHandler = null;
    }
  }

  function mountUI() {
    removeAtlasWindowListeners();
    purgeStaleDOM();
    injectStyles();
    mountExtensionsMenuItem();
    const root = getMountRoot();

    if (!topDoc.getElementById(TOAST_ID)) {
      const toast = topDoc.createElement('div');
      toast.id = TOAST_ID;
      toast.setAttribute('data-tt-mobile-surface', 'free-window');
      root.appendChild(toast);
    }

    let floatBtn = topDoc.getElementById(FLOAT_ID);
    if (!floatBtn) {
      floatBtn = topDoc.createElement('button');
      floatBtn.id = FLOAT_ID;
      floatBtn.type = 'button';
      floatBtn.setAttribute('data-tt-mobile-surface', 'free-window');
      floatBtn.title = '同人图鉴 · 绿灯联动（可上下拖动，或在面板彻底隐藏）';
      setupFloatDrag(floatBtn);
      root.appendChild(floatBtn);
    }
    floatBtn.style.top = `${cfg.floatTopPct}%`;

    if (topDoc.getElementById(BACKDROP_ID)) return;
    const backdrop = topDoc.createElement('div');
    backdrop.id = BACKDROP_ID;
    backdrop.setAttribute('data-tt-mobile-surface', 'backdrop');
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });

    const modal = topDoc.createElement('div');
    modal.id = MODAL_ID;
    modal.setAttribute('data-tt-mobile-surface', 'fullscreen-window');
    // 阻止面板内滑动事件冒泡到酒馆底层，防止手机 Edge/Chrome 划不动
    modal.addEventListener('touchmove', (e) => { e.stopPropagation(); }, { passive: true });
    modal.addEventListener('wheel', (e) => { e.stopPropagation(); }, { passive: true });
    modal.innerHTML = `
      <div class="fg-hd">
        <div class="fg-hd-top">
          <button type="button" id="fg_studio_back" class="fg-ui-button">${atlasIcon('back')}返回</button>
          <button type="button" class="fg-brand-wrap" id="fg_mobile_help" aria-label="同人图鉴使用说明">
            <span class="fg-sign" aria-hidden="true"></span>
            <span id="fg_brand_title" class="fg-title">同人图鉴</span><span class="fg-brand-help" aria-hidden="true">?</span>
          </button>
          <div class="fg-hd-actions">
            <button id="fg_cmd_jump" class="fg-cmd-jump" type="button" title="快速全局搜角色 (Ctrl+K)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><span class="fg-cmd-txt">搜索角色</span><kbd class="fg-kbd">Ctrl K</kbd></button>
            <button type="button" id="fg_mobile_search" class="fg-ui-button" aria-label="搜索角色">${atlasIcon('search')}</button>
            <button type="button" id="fg_mobile_settings" class="fg-ui-button" aria-label="设置">${UI_ICONS.settings}</button>
            <button type="button" id="fg_daynight" class="fg-ui-button" aria-label="切换明暗主题">${atlasIcon('moon')}${atlasIcon('sun')}</button>
            <button id="fg_power_quick" class="fg-skin-toggle" type="button" title="一键暂停或恢复自动绿灯扫描">● 运行中</button>
            <button id="fg_quick_scan" class="fg-ui-button fg-main-cta" type="button">${atlasIcon('scan')}扫描</button>
            <button id="fg_close_btn" class="fg-close" type="button" aria-label="关闭">×</button>
          </div>
        </div>
        <div class="fg-tabs" role="navigation" aria-label="图鉴导航">
          <button class="fg-tab active" data-tab="status" type="button">${UI_ICONS.status}<span>状态</span></button>
          <button class="fg-tab" data-tab="works" type="button">${UI_ICONS.works}<span>作品</span></button>
          <button class="fg-tab" data-tab="outfits" type="button">${UI_ICONS.outfits}<span>服装</span></button>
          <button class="fg-tab" data-tab="director" type="button">${atlasIcon('sliders')}<span>预设</span></button>
          <button class="fg-tab" data-tab="eggs" type="button"><svg class="fg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg><span>彩蛋</span></button>
          <button class="fg-tab" data-tab="moyutai" type="button"><svg class="fg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 17.5h7"/><path d="M17.5 14v7"/></svg><span>摸鱼台</span></button>
          <button class="fg-tab" data-tab="baibai" id="fg_tab_baibai" type="button" style="display:none;"><svg class="fg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg><span>柏宝绘</span></button>
          <button class="fg-tab" data-tab="settings" type="button">${UI_ICONS.settings}<span>设置</span></button>
          <button class="fg-tab" data-tab="guide" type="button"><svg class="fg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg><span>说明</span></button>
        </div>
      </div>

      <div class="fg-body">
        <!-- TAB 1: 实时状态 -->
        <div class="fg-pane active" data-pane="status">
          <div id="fg_update_banner" class="fg-update-banner" role="status" hidden>
            <span class="fg-ub-dot" aria-hidden="true"></span>
            <span id="fg_update_banner_txt" class="fg-ub-txt"></span>
            <div class="fg-ub-acts">
              <button id="fg_update_banner_go" class="fg-btn sm" type="button">前往更新</button>
              <button id="fg_update_banner_skip" class="fg-btn sm sec" type="button" title="跳过此版提醒">跳过</button>
            </div>
          </div>
          <div class="fg-kpi-grid">
            <button id="fg_kpi_btn_works" class="fg-kpi" type="button" title="点击直达作品与角色库">
              <span class="fg-stamp">${atlasIcon('book')}</span><span class="fg-stub">${atlasIcon('arrow')}</span><span class="fg-kpi-label">角色库</span>
              <span id="fg_kpi_total" class="fg-kpi-val">0</span>
            </button>
            <button id="fg_kpi_btn_scan" class="fg-kpi" type="button" title="查看当前绿灯角色">
              <span class="fg-stamp">${atlasIcon('pulse')}</span><span class="fg-stub">${atlasIcon('arrow')}</span><span class="fg-kpi-label">绿灯中</span>
              <span id="fg_kpi_active" class="fg-kpi-val">0</span>
            </button>
            <button id="fg_kpi_btn_outfits" class="fg-kpi" type="button" title="点击直达独立服装区换装">
              <span class="fg-stamp">${atlasIcon('shirt')}</span><span class="fg-stub">${atlasIcon('arrow')}</span><span class="fg-kpi-label">穿戴 / 服装</span>
              <span id="fg_kpi_outfits" class="fg-kpi-val">0 / 0</span>
            </button>
          </div>
          <section class="fg-director" id="fg_status_director_quick" aria-label="正文生图预设、常用画面和我的方案" hidden></section>
          <div class="fg-dir-feedback" id="fg_director_quick_feedback" role="status" hidden></div>
          <div style="display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap;margin:-2px 0 6px;">
            <button id="fg_open_wardrobe_crew" class="fg-btn sm sec" type="button" aria-label="角色长相与衣柜">👗 角色长相与衣柜</button>
            <button id="fg_open_bound_album" class="fg-btn sm sec" type="button" title="查看收藏的手札与推文图文卡片（原生相册默认关闭零开销）">📖 藏品相册</button>
          </div>
          <div class="fg-status-workbench">
            <div class="fg-status-col-left">
              <div class="fg-card">
            <div class="fg-row" style="flex-wrap:wrap;gap:6px;">
              <strong id="fg_active_title">当前绿灯中转角色（0 人）</strong>
              <div class="fg-cast-actions">
                <button id="fg_active_batch_btn" class="fg-btn sm sec" type="button" style="display:none;">批量管理</button>
                <button id="fg_active_to_moyutai" class="fg-ui-button fg-main-cta" type="button">${atlasIcon('wand')}带入摸鱼台</button>
              </div>
            </div>
            <div id="fg_scope_bar" class="fg-muted" style="margin-bottom:4px;"></div>
            <div id="fg_active_batch_bar" class="fg-batch-bar" style="display:none;">
              <button id="fg_active_sel_all" class="fg-btn sm sec" type="button">全选</button>
              <button id="fg_active_blk_sel" class="fg-btn sm danger" type="button" disabled>屏蔽所选 (0)</button>
              <button id="fg_active_keep_sel" class="fg-btn sm green" type="button" disabled>只留所选 (0)</button>
              <button id="fg_active_batch_done" class="fg-btn sm sec" type="button">完成</button>
            </div>
            <div id="fg_active_chips" class="fg-chips"></div>
            <div id="fg_active_detail" class="fg-kw-drawer" style="display:none;"></div>
            <div class="fg-cast-foot">
              <span id="fg_manual_count"></span>
              <button id="fg_batch_undo_btn" class="fg-ui-button" type="button" style="display:none;">${atlasIcon('undo')}撤销</button>
              <button id="fg_clear_pins" class="fg-ui-button" type="button">清空手动</button>
            </div>
          </div>

          <div class="fg-card">
            <div class="fg-row" style="flex-wrap:wrap;gap:6px;">
              <strong id="fg_blocked_title">屏蔽名单（0 人）</strong>
              <div style="display:flex;flex-wrap:wrap;gap:5px;">
                <button id="fg_blk_floor_btn" class="fg-btn sm green" type="button" style="display:none;">恢复本楼命中 (0)</button>
                <button id="fg_blk_batch_btn" class="fg-btn sm sec" type="button" style="display:none;">批量恢复</button>
                <button id="fg_clear_blocks_card" class="fg-btn sm sec" type="button" style="display:none;">全部恢复</button>
              </div>
            </div>
            <div id="fg_blocked_search_row" class="fg-row" style="display:none;">
              <input id="fg_blocked_search" class="fg-input" type="text" placeholder="搜角色名或作品名筛选，支持全选批量恢复..." />
            </div>
            <div id="fg_blk_batch_bar" class="fg-batch-bar" style="display:none;">
              <button id="fg_blk_sel_vis" class="fg-btn sm sec" type="button">全选当前筛选 (0)</button>
              <button id="fg_blk_sel_floor" class="fg-btn sm sec" type="button" style="display:none;">选中本楼命中 (0)</button>
              <button id="fg_blk_restore_sel" class="fg-btn sm green" type="button" disabled>恢复所选 (0)</button>
              <button id="fg_blk_batch_done" class="fg-btn sm sec" type="button">完成</button>
            </div>
            <div id="fg_blocked_chips" class="fg-chips">
              <span class="fg-muted">暂无屏蔽角色</span>
            </div>
          </div>

            </div>
            <div class="fg-status-col-right">
              <div class="fg-card">
            <div class="fg-row">
              <strong class="fg-diag-title">${atlasIcon('pulse')}扫描诊断</strong>
              <span id="fg_diag_time"></span>
            </div>
            <div class="fg-diag-line">
              <span id="fg_diag_meta" class="fg-muted">尚未扫描</span>
            </div>
            <div id="fg_diag_wb" class="fg-muted">世界书：尚未写入</div>
            <div id="fg_diag_chatu8" class="fg-muted">智绘姬：尚未同步</div>
            <div class="fg-diag-label">扫描正文</div>
            <div id="fg_diag_preview" class="fg-preview">等待扫描</div>
          </div>

          <details class="fg-card">
            <summary>粘贴文本自检</summary>
            <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">
              <textarea id="fg_test_input" class="fg-textarea" placeholder="粘贴任意带 <think> / HTML / **加粗** 的回复测试..."></textarea>
              <div class="fg-row">
                <button id="fg_test_run" class="fg-btn sm" type="button">测试清洗并匹配</button>
                <span id="fg_test_stat" class="fg-muted"></span>
              </div>
              <div id="fg_test_out" class="fg-preview" style="display:none;"></div>
            </div>
          </details>
            </div>
          </div>
        </div>

        <!-- TAB 2: 全作品分级目录 & 手动中转（App 书架卡片风） -->
        <div class="fg-pane" data-pane="works">
          <div id="fg_works_dir_card" class="fg-workbench">
            <div id="fg_works_sheet_backdrop" class="fg-sheet-backdrop"></div>
            <aside id="fg_works_sidebar" class="fg-wb-side">
              <div class="fg-sheet-hd">
                <strong>作品分类与筛选</strong>
                <button id="fg_works_sheet_close" class="fg-btn sm green" type="button">完成</button>
              </div>
              <div class="fg-side-sec-lbl fg-pc-only-lbl">浏览视图</div>
              <div id="fg_work_view_seg_pc" class="fg-work-view-seg">
                <button type="button" class="fg-wv-btn active" data-wv="standalone"><span class="fg-wv-lbl">独立作品</span><span class="fg-wv-cnt" data-wv-cnt="standalone">0</span></button>
                <button type="button" class="fg-wv-btn" data-wv="series"><span class="fg-wv-lbl">系列合集</span><span class="fg-wv-cnt" data-wv-cnt="series">0</span></button>
              </div>
              <div class="fg-side-sec-lbl" style="margin-top:8px;">大类</div>
              <div id="fg_cat_bar" class="fg-cat-grid"></div>
              <div id="fg_sub_bar" class="fg-sub-scroll" style="display:none;"></div>
              <div class="fg-side-sec-lbl" style="margin-top:10px;">排序与筛选</div>
              <div id="fg_work_filter_drawer" class="fg-side-filters">
              <select id="fg_work_sort" class="fg-select">
                <option value="year_desc">排序：新→老</option>
                <option value="year_asc">排序：老→新</option>
                <option value="count_desc">排序：热门</option>
              </select>
              <select id="fg_work_region" class="fg-select">
                <option value="all">全部地区</option>
                <option value="jp">日本</option>
                <option value="cn">中国</option>
                <option value="west">欧美</option>
                <option value="kr">韩国</option>
                <option value="other">其他/企划</option>
              </select>
              <select id="fg_work_era" class="fg-select">
                <option value="all">全部年代</option>
                <option value="2020s">2020s (2020+)</option>
                <option value="2010s">2010s (2010-19)</option>
                <option value="2000s">2000s (2000-09)</option>
                <option value="1990s">90年代 (1990-99)</option>
                <option value="pre1990">80年代及更早</option>
                <option value="unknown">待补年份</option>
              </select>
            </div>
            </aside>
            <div class="fg-wb-main">
              <div class="fg-wb-top">
                <strong id="fg_work_header" class="fg-wb-title">全作品目录</strong>
                <div id="fg_work_view_seg_mb" class="fg-work-view-seg fg-wv-mobile">
                  <button type="button" class="fg-wv-btn active" data-wv="standalone"><span class="fg-wv-lbl">独立作品</span><span class="fg-wv-cnt" data-wv-cnt="standalone">0</span></button>
                  <button type="button" class="fg-wv-btn" data-wv="series"><span class="fg-wv-lbl">系列合集</span><span class="fg-wv-cnt" data-wv-cnt="series">0</span></button>
                </div>
                <div class="fg-wb-acts">
                  <button id="fg_diy_new_btn" class="fg-btn sm green" type="button">＋ 自建DIY</button>
                  <button id="fg_work_scope_batch_btn" class="fg-btn sm sec" type="button" title="一次勾选多部作品批量加入或移出仅扫列表">多选仅扫</button>
                  <button id="fg_open_global_char" class="fg-btn sm sec" type="button">直接搜角色 ›</button>
                  <button id="fg_scope_clear" class="fg-btn sm sec" type="button" style="display:none;">清空仅扫</button>
                </div>
              </div>
              <div class="fg-toolbar fg-wb-searchbar">
                <input id="fg_work_search" class="fg-input" type="text" placeholder="搜作品名 / 英文名 / 年份..." />
                <button id="fg_work_filter_toggle" class="fg-btn sm sec fg-sheet-trigger" type="button">分类 · 筛选 ▾</button>
              </div>
            <div id="fg_work_scope_batch_bar" style="display:none;margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(236,72,153,.08);border:1px solid rgba(236,72,153,.28);gap:6px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
              <span id="fg_work_scope_batch_info" style="font-size:12px;font-weight:700;">已勾选 0 部（支持跨页/搜索/点系列整组勾选）</span>
              <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                <button id="fg_ws_sel_page" class="fg-btn sm sec" type="button">全选本页</button>
                <button id="fg_ws_clear_sel" class="fg-btn sm sec" type="button">清空勾选</button>
                <button id="fg_ws_add_scope" class="fg-btn sm green" type="button">＋ 加入仅扫</button>
                <button id="fg_ws_set_scope" class="fg-btn sm" type="button">⚡ 仅扫所选</button>
                <button id="fg_ws_rm_scope" class="fg-btn sm sec" type="button">－ 移出仅扫</button>
              </div>
            </div>
            <div id="fg_franchise_bar" class="fg-franchise-bar"><span id="fg_franchise_title" style="font-weight:700;"></span><button id="fg_franchise_back" class="fg-btn sm sec" type="button">← 返回全作品</button></div>
          <div id="fg_work_chips" class="fg-work-grid"></div>
            <div id="fg_work_pager" class="fg-pager">
              <button id="fg_work_prev" class="fg-btn sm sec" type="button">‹ 上页</button>
              <span id="fg_work_page_info" class="fg-pager-txt">1 / 1 页</span>
              <button id="fg_work_next" class="fg-btn sm sec" type="button">下页 ›</button>
            </div>
            </div>
          </div>

          <div id="fg_works_char_card" class="fg-card" style="display:none;">
            <div class="fg-breadcrumb">
              <div class="fg-bc-left">
                <button id="fg_back_to_works" class="fg-btn sm sec" type="button">← 返回作品</button>
                <strong id="fg_char_scope_title" style="font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">全部作品角色</strong>
              </div>
              <div class="fg-bc-right"><button id="fg_fold_skins_btn" class="fg-btn sm sec" type="button" style="display:none;" title="折叠或展开同角色多套皮肤/形态">折叠皮肤</button><button id="fg_toggle_scope_btn" class="fg-btn sm sec" type="button" style="display:none;">仅扫此作品</button></div>
            </div>
            <div class="fg-toolbar" style="margin-bottom:6px;">
              <input id="fg_char_search" class="fg-input" type="text" placeholder="搜角色名或别名（如：企业、胡德）..." />
              <button id="fg_char_search_btn" class="fg-btn sm" type="button">搜索</button>
            </div>
            <div class="fg-toolbar fg-char-trait-row" style="margin-bottom:8px;gap:6px;">
              <select id="fg_char_gender" class="fg-select" style="flex:1;min-width:0;">
                <option value="all">性别: 全部</option>
                <option value="1">女</option>
                <option value="2">男</option>
                <option value="3">非人/其他</option>
              </select>
              <select id="fg_char_hair" class="fg-select" style="flex:1;min-width:0;">
                <option value="0">发色: 全部</option>
                <option value="4">黑发</option>
                <option value="8">棕发</option>
                <option value="16">金/黄发</option>
                <option value="32">白/银/灰发</option>
                <option value="64">蓝/青发</option>
                <option value="128">粉发</option>
                <option value="256">红发</option>
                <option value="512">紫发</option>
                <option value="1024">绿发</option>
                <option value="2048">橙发</option>
                <option value="4096">多色/渐变</option>
              </select>
              <select id="fg_char_eye" class="fg-select" style="flex:1;min-width:0;">
                <option value="0">瞳色: 全部</option>
                <option value="16384">蓝/青瞳</option>
                <option value="32768">棕瞳</option>
                <option value="65536">红瞳</option>
                <option value="131072">绿瞳</option>
                <option value="262144">紫瞳</option>
                <option value="524288">金/黄/琥珀</option>
                <option value="1048576">黑瞳</option>
                <option value="2097152">粉瞳</option>
                <option value="4194304">灰/白/银</option>
                <option value="8388608">橙瞳</option>
                <option value="16777216">异色瞳</option>
              </select>
              <button id="fg_char_trait_reset" class="fg-btn sm sec" type="button" style="display:none;flex-shrink:0;">重置</button>
            </div>
            <div class="fg-toolbar" style="margin-bottom:8px;gap:6px;flex-wrap:wrap;align-items:center;">
              <select id="fg_char_sort" class="fg-select" style="flex:1;min-width:118px;">
                <option value="default">排序: 默认</option>
                <option value="posts_desc">🔥 D站热度 高→低</option>
                <option value="posts_asc">🔥 D站热度 低→高</option>
              </select>
              <select id="fg_char_heat_preset" class="fg-select" style="flex:0.9;min-width:98px;">
                <option value="0">热度: 全部</option>
                <option value="1000">≥1,000贴</option>
                <option value="100">≥100贴</option>
                <option value="20">≥20贴</option>
                <option value="5">≥5贴</option>
              </select>
              <input id="fg_char_min_posts" class="fg-input" type="number" min="0" step="1" placeholder="精确最低贴数" style="flex:1 1 108px;min-width:96px;max-width:160px;" title="输入精确的 Danbooru 最低贴图数进行筛选" />
              <span id="fg_posts_updated_pill" class="fg-muted" style="font-size:11px;white-space:normal;overflow-wrap:anywhere;line-height:1.4;"></span>
            </div>
            <div id="fg_taxonomy_bar" class="fg-tax-bar"></div>
            <div id="fg_char_list" class="fg-list"></div>
            <div id="fg_char_pager" class="fg-pager" style="display:none;">
              <button id="fg_char_prev" class="fg-btn sm sec" type="button">‹ 上页</button>
              <span id="fg_char_page_info" class="fg-pager-txt">1 / 1 页</span>
              <button id="fg_char_next" class="fg-btn sm sec" type="button">下页 ›</button>
            </div>
          </div>
        </div>


        <!-- TAB 2.5: 服装区（专属校服/制服/礼装独立中转） -->
        <div class="fg-pane" data-pane="outfits">
          <div class="fg-workbench fg-outfits-wb">
            <div id="fg_outfits_sheet_backdrop" class="fg-sheet-backdrop"></div>
            <aside id="fg_outfits_sidebar" class="fg-wb-side">
              <div class="fg-sheet-hd">
                <strong>服饰来源与分类</strong>
                <button id="fg_outfits_sheet_close" class="fg-btn sm green" type="button">完成</button>
              </div>
              <div class="fg-side-sec-lbl">来源</div>
              <div id="fg_outfit_origin" class="fg-chips" style="margin-bottom:8px;display:none;"></div>
              <div class="fg-side-sec-lbl">大类</div>
              <div id="fg_outfit_cats" class="fg-chips" style="margin-bottom:8px;"></div>
              <div id="fg_outfit_subs" class="fg-chips" style="margin-bottom:6px;display:none;"></div>
            </aside>
            <div class="fg-wb-main">
              <div id="fg_outfit_worn_card" class="fg-worn-bar">
                <div class="fg-row">
                  <strong id="fg_outfit_active_title" style="font-size:13px;">当前已穿戴服装（0 件）</strong>
                  <div style="display:flex;gap:6px;align-items:center;">
                    <button id="fg_outfit_worn_toggle" class="fg-btn sm sec" type="button">管理 ▾</button>
                    <button id="fg_clear_outfit_pins" class="fg-btn sm sec" type="button">清空已穿</button>
                  </div>
                </div>
                <div id="fg_outfit_worn_body" class="fg-worn-body">
                  <div class="fg-row" style="margin-top:8px;gap:10px;flex-wrap:wrap;">
                    <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;">
                      <input id="fg_outfit_enable" type="checkbox" /> 启用服装区中转
                    </label>
                    <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;" title="默认关闭以防正文误触，推荐平时在下方手动点选需要穿的专属服装">
                      <input id="fg_outfit_auto" type="checkbox" /> 允许正文关键词自动触发（默认关闭防误触）
                    </label>
                  </div>
                  <div id="fg_outfit_active_chips" class="fg-chips" style="margin-top:6px;">
                    <span class="fg-muted">当前未穿戴专属服装（点击下方「穿上」即加入绿灯中转，不占角色名额）</span>
                  </div>
                  <details id="fg_outfit_preview_box" style="margin-top:8px;display:none;">
                    <summary class="fg-muted" style="font-size:11.5px;cursor:pointer;">查看实际发送的服装世界书文本</summary>
                    <div id="fg_outfit_send_preview" class="fg-outfit-send-preview"></div>
                  </details>
                </div>
              </div>

              <div class="fg-wb-top" style="margin-top:2px;">
                <strong id="fg_outfit_lib_title" class="fg-wb-title">专属服饰 / 校服库（0 件）</strong>
                <span id="fg_outfit_page_info" class="fg-muted"></span>
              </div>
              <div class="fg-toolbar fg-wb-searchbar">
                <input id="fg_outfit_search" class="fg-input" type="text" placeholder="搜校服/制服/作品名或英文tag..." />
                <button id="fg_outfit_filter_btn" class="fg-btn sm sec fg-sheet-trigger" type="button">全部分类 ▾</button>
              </div>
              <div id="fg_outfit_list" class="fg-outfit-grid"></div>
              <div class="fg-sticky-pager">
                <button id="fg_outfit_prev" class="fg-btn sm sec" type="button">‹ 上页</button>
                <span id="fg_outfit_pager_mid" class="fg-muted" style="font-size:12px;">1 / 1 页</span>
                <button id="fg_outfit_next" class="fg-btn sm sec" type="button">下页 ›</button>
              </div>
            </div>
          </div>
        </div>

        <!-- TAB 3: 词库管理与设置 -->
        <div class="fg-pane fg-director" data-pane="director" id="fg_pane_director"></div>
        <div class="fg-pane" data-pane="eggs" id="fg_pane_eggs"></div>
        <div class="fg-pane" data-pane="moyutai" id="fg_pane_moyutai"></div>
        <div class="fg-pane" data-pane="settings">
          <div class="fg-card fg-preferences">
            <div class="fg-pref-row"><strong>外观</strong>
              <div class="fg-theme-options" role="group" aria-label="明暗模式">
                <button type="button" data-theme-option="light">浅色</button>
                <button type="button" data-theme-option="dark">深色</button>
              </div>
                <select id="fg_theme_sel" class="fg-select" aria-label="明暗模式">
                  <option value="light">浅色</option>
                  <option value="dark">深色</option>
                </select>
            </div>
            <div class="fg-pref-row"><strong>扫描开关</strong>
              <div class="fg-theme-options fg-power-style-opts" role="group" aria-label="顶栏自动扫描开关样式">
                <button type="button" data-power-style-opt="pill">文字胶囊</button>
                <button type="button" data-power-style-opt="dot">极简圆点</button>
              </div>
            </div>
            <button type="button" id="fg_settings_guide" class="fg-row"><span>使用说明</span>${atlasIcon('arrow')}</button>
            <label class="fg-row" for="fg_remember_tab">记住上次页签<input type="checkbox" id="fg_remember_tab" /></label>
          </div>
          <section class="fg-card fg-release" id="fg_release_card" aria-label="版本更新">
            <div class="fg-release-row">
              <strong id="fg_release_heading">${isNativeBuild ? '扩展更新' : '脚本更新'} · v${SCRIPT_VERSION}</strong>
              <button id="fg_release_check" type="button" class="fg-btn sm sec">检查新版</button>
            </div>
            <label class="fg-release-row"><input id="fg_release_auto" type="checkbox" />打开图鉴时自动检查，每 24 小时一次</label>
            <div id="fg_release_status" class="fg-muted" role="status"></div>
            <div id="fg_release_offer" hidden>
              <strong id="fg_release_title"></strong>
              <div id="fg_release_notes"></div>
              <div id="fg_release_hint" class="fg-muted">${isNativeBuild ? '来自 GitHub · oju706/fanwork-atlas-script。确认后通过酒馆拉取最新扩展代码，保留全部设置与词库。' : '来自 GitHub · oju706/fanwork-atlas-script。确认后保存本机备份并重载脚本，保留现有设置。'}</div>
              <div class="fg-release-row">
                <button id="fg_release_install" type="button" class="fg-btn">确认更新</button>
                <button id="fg_release_skip" type="button" class="fg-btn sm sec">跳过此版</button>
              </div>
            </div>
            <div class="fg-release-row">
              <button id="fg_release_revert" type="button" class="fg-btn sm sec" hidden>回退</button>
              <button id="fg_release_reload" type="button" class="fg-btn sm green" hidden>立即刷新页面</button>
            </div>
          </section>
          <div class="fg-card fg-crc-card" id="fg_cloud_center_card">
            <div class="fg-row" style="margin-bottom:6px;">
              <strong style="font-size:13.5px;">云端资源中心</strong>
              <button id="fg_crc_check_btn" class="fg-btn sm sec" type="button">检查资源</button>
            </div>
            <div class="fg-crc-list">
              <label class="fg-crc-row">
                <input id="fg_crc_chk_atlas" type="checkbox" />
                <div class="fg-crc-info">
                  <div class="fg-crc-name">📚 主图鉴资料库</div>
                  <div id="fg_crc_atlas_stat" class="fg-crc-stat">检测本地缓存中...</div>
                </div>
                <span id="fg_crc_atlas_badge" class="fg-crc-badge">待检测</span>
              </label>
              <label class="fg-crc-row">
                <input id="fg_crc_chk_eggs" type="checkbox" />
                <div class="fg-crc-info">
                  <div class="fg-crc-name">🎁 彩蛋与法典库（全部包）</div>
                  <div id="fg_crc_eggs_stat" class="fg-crc-stat">检测本地缓存中...</div>
                </div>
                <span id="fg_crc_eggs_badge" class="fg-crc-badge">待检测</span>
              </label>
              <label class="fg-crc-row">
                <input id="fg_crc_chk_dict" type="checkbox" />
                <div class="fg-crc-info">
                  <div class="fg-crc-name">📖 中英双语词典（含法典/D站分类）</div>
                  <div id="fg_crc_dict_stat" class="fg-crc-stat">检测本地缓存中...</div>
                </div>
                <span id="fg_crc_dict_badge" class="fg-crc-badge">待检测</span>
              </label>
            </div>
            <div class="fg-crc-actions">
              <button id="fg_crc_sync_btn" class="fg-btn green" type="button" style="flex:1;" disabled>请先勾选资源</button>
            </div>
            <div id="fg_crc_msg" class="fg-muted" style="margin-top:6px;">仅同步勾选的资源。检查资源时只核对图鉴、彩蛋版本和本机词典状态。</div>
            <details class="fg-crc-adv">
              <summary>⚙️ 自定义主图鉴云端地址（高级）</summary>
              <div class="fg-toolbar" style="margin:6px 0 4px;">
                <input id="fg_cloud_url" class="fg-input" type="text" placeholder="填入 GitHub/直链 manifest.json 地址" />
                <button id="fg_cloud_dl" class="fg-btn sm green" type="button">单拉主图鉴</button>
              </div>
              <div id="fg_cloud_msg" class="fg-muted">留空即使用默认官方云端仓库。</div>
            </details>
          </div>

          <div class="fg-card">
            <div class="fg-row">
              <strong id="fg_pack_stat">未导入数据包</strong>
            </div>
            <div class="fg-row" style="gap:6px;">
              <label class="fg-btn sm" style="display:inline-block;">
                覆盖导入全库
                <input id="fg_file_full" type="file" accept=".json,.gz,application/json,application/gzip" style="display:none;" />
              </label>
              <label class="fg-btn sm green" style="display:inline-block;">
                增量合并去重
                <input id="fg_file_merge" type="file" accept=".json,.gz,application/json,application/gzip" style="display:none;" />
              </label>
              <button id="fg_export_pack" class="fg-btn sm sec" type="button">导出备份</button>
              <button id="fg_health_btn" class="fg-btn sm sec" type="button">词库体检</button>
              <button id="fg_chatu8_diag_btn" class="fg-btn sm sec" type="button">查智绘姬结构</button>
              <button id="fg_dedup_btn" class="fg-btn sm sec" type="button" style="display:none;">一键去重</button>
              <button id="fg_rollback_btn" class="fg-btn sm sec" type="button" style="display:none;">撤销导入</button>
            </div>
            <div class="fg-row">
              <label class="fg-muted"><input id="fg_merge_overwrite" type="checkbox" /> 增量合并时覆盖同名角色（不勾则自动跳过重复）</label>
            </div>
            <div id="fg_import_msg" class="fg-muted">支持本脚本数据包 JSON 或任意标准酒馆世界书单卷 JSON 直接去重合并。</div>
          </div>

          <div class="fg-card">
            <div class="fg-row">
              <label>悬浮球样式
                <select id="fg_float_mode" class="fg-select">
                  <option value="edge">贴边微条（不挡画面·推荐）</option>
                  <option value="pill">磨砂小胶囊（可上下拖动）</option>
                  <option value="hidden">完全隐藏（用魔棒菜单/脚本按钮）</option>
                </select>
              </label>
              <div class="fg-palette-setting">界面配色
                <select id="fg_skin_sel" hidden style="display:none" aria-label="界面配色">${SKIN_REGISTRY.map((s,i) => `<option value="${s.id}">${i+1}</option>`).join('')}</select>
                <div class="fg-swatches" role="group" aria-label="选择界面配色">${SKIN_REGISTRY.map((s,i) => `<button type="button" data-swatch="${s.id}" aria-label="${['浅粉与玫红','淡紫与深紫','粉色与天蓝','暖白与炭黑','灰白与莓红'][i]}" aria-pressed="false"><span></span></button>`).join('')}</div>
              </div>
              <label>字体大小
                <select id="fg_font_scale" class="fg-select">
                  <option value="auto">按屏幕自动适配（推荐）</option>
                  <option value="0.9">紧凑小号 (90%)</option>
                  <option value="1">标准比例 (100%)</option>
                  <option value="1.12">舒适偏大 (112%)</option>
                  <option value="1.25">护眼大号 (125%)</option>
                </select>
              </label>
            </div>
            <div class="fg-row">
              <label>扫描对象
                <select id="fg_role" class="fg-select">
                  <option value="assistant">仅 AI 输出（推荐）</option>
                  <option value="all">AI 输出 + 玩家输入</option>
                </select>
              </label>
              <label>最近
                <select id="fg_depth" class="fg-select">
                  <option value="1">1 楼</option>
                  <option value="2">2 楼</option>
                  <option value="3">3 楼</option>
                  <option value="4">4 楼</option>
                  <option value="5">5 楼</option>
                </select>
              </label>
              <label title="推荐 5~30（默认 12），填 0 表示仅手动中转不自动扫，无上下限；手动中转角色不占此名额">扫描上限
                <input id="fg_max" class="fg-input" type="number" min="0" step="1" style="width:68px;padding:4px 6px;" />
                <span class="fg-muted" style="font-size:11px;">人(推荐5~30·不限)</span>
              </label>
            </div>
            <div class="fg-row">
              <label><input id="fg_enabled" type="checkbox" /> 自动绿灯同步</label>
            <label title="关闭后绝不发送任何角色词条，不影响服装与彩蛋正常触发"><input id="fg_send_chars" type="checkbox" /> 发送角色词条（关掉仅留服装与彩蛋）</label>
              <label><input id="fg_auto_select" type="checkbox" /> 自动勾智绘姬白名单</label>
              <label><input id="fg_chatu8_regex" type="checkbox" /> 优先用智绘姬正则洗正文</label>
              <label title="纯只读监听智绘姬官方事件，绕过测试页 3 万字预览截断（不改智绘姬任何代码与设置，默认关闭）"><input id="fg_chatu8_full_reply" type="checkbox" /> 智绘姬 AI 回复看全文</label>
              <label title="不改智绘姬源码：在 NovelAI 发图出口自动恢复 Text:/teXt: 后的双换行空行、修复 .Text: 粘连，并将误拼在 Text: 后的画风/质量后缀移回 Text: 之前"><input id="fg_fix_nai_text" type="checkbox" /> NAI Text: 换行修复</label>
              <label title="不改智绘姬：按 <sns_replies> / <folio_note> / <polaroid_back> 无侵入渲染推文评论区、三页掀页手札与翻面盲盒背签（无标签时零开销）"><input id="fg_enable_sns_replies" type="checkbox" /> 推文评论 · 手札 · 翻面背签</label>
              <label title="当默认手札（note）对应的生图提示词含 nsfw / explicit 时自动升级为绯夜丝绒蕾丝皮肤"><input id="fg_folio_auto_velvet" type="checkbox" /> 福利图自动丝绒手札</label>
              <button id="fg_clear_sns_cache_btn" type="button" class="fg-btn" style="padding:2px 8px;font-size:12px;">清推文缓存</button>
              <label><input id="fg_clean_text" type="checkbox" /> 清洗思维链/HTML</label>
            </div>
            <div class="fg-row">
              <label><input id="fg_skin_filter" type="checkbox" /> 未点名皮肤防刷屏</label>
              <label title="开启「仅扫指定作品」时，所选作品内的本体角色自动免除作品/外貌 AND 校验、直接单名触发（C档换装皮肤仍保留 AND 防打架）"><input id="fg_scope_single" type="checkbox" /> 仅扫作品免AND(单名直触)</label>
              <label title="仅扫：只扫已选作品；主场+客串：已选作品享受单名直触，其余全库作品继续按原 AND 规则客串">作用域模式
                <select id="fg_scope_mode" class="fg-select" style="padding:3px 6px;font-size:12px;">
                  <option value="only">纯仅扫（只扫所选）</option>
                  <option value="home_plus_all">主场+全库客串</option>
                </select>
              </label>
              <label><input id="fg_skip_greeting" type="checkbox" /> 跳过开场白(第0楼)</label>
              <label><input id="fg_toast_toggle" type="checkbox" /> 命中顶部轻提示</label>
            </div>
          </div>

          <div class="fg-card">
            <div class="fg-card-hd"><span>🔬 性能诊断探针（120Hz / 10万词库排查）</span></div>
            <div class="fg-row" style="gap:6px;flex-wrap:wrap;margin-top:6px;">
              <button id="fg_perf_fps_btn" class="fg-btn sm sec" type="button">开启实时 FPS 监测</button>
              <button id="fg_perf_bench_btn" class="fg-btn sm green" type="button">⚡ 一键性能压测</button>
              <button id="fg_perf_copy_btn" class="fg-btn sm sec" type="button">📋 复制诊断报告</button>
            </div>
            <pre id="fg_perf_out" class="fg-diag-pre" style="margin:8px 0 0;padding:8px 10px;max-height:220px;overflow-y:auto;overflow-x:hidden;background:var(--fg-input);border:1px solid var(--fg-border);border-radius:8px;font-size:11px;line-height:1.45;white-space:pre-wrap;word-break:break-word;width:100%;box-sizing:border-box;">点击「⚡ 一键性能压测」或「开启实时 FPS 监测」后，这里会列出每一环节的真实毫秒耗时与帧率数据。</pre>
          </div>

          <div class="fg-row" style="justify-content:flex-end;">
            <button id="fg_clear_db" class="fg-btn sm danger" type="button">清空本地 IndexedDB 词库</button>
          </div>
        </div>

        <!-- TAB GUIDE: 内置使用说明页 -->
        <div class="fg-pane" data-pane="guide">
          <div class="fg-card">
            <div class="fg-row" style="margin-bottom:8px;">
              <strong style="font-size:14px;">📖 同人图鉴 · 使用说明（${SCRIPT_VERSION}）</strong>
              <button id="fg_guide_back" class="fg-btn sm sec" type="button">← 返回</button>
            </div>
            <div class="fg-muted" style="font-size:12px;line-height:1.65;">
              本脚本自动扫描最近 AI 回复中的同人角色，将命中角色的 5 行画图设定动态写入中转世界书（<code>${RELAY_BOOK_NAME}</code>），并自动同步给智绘姬（<code>st-chatu8</code> / <code>st-chatu8-dna</code>），同时支持 <b>柏宝绘（ST-BaiBai-Image）</b> 只读联动与 <b>🎁 彩蛋注入</b>；现已适配 <code>v5.37.0</code> 分片云端库（<b>21 万+</b> 纯简体中文精品角色 / <b>1.56 万+</b> 作品 / <b>10 万+</b> 服饰），并支持「仅扫/主场单名直触 + 云端系列作限定简称 + 统一云端资源中心」，实现零卡顿、低 Token 消耗出图。
            </div>
          </div>

          <div class="fg-card">
            <strong style="font-size:13px;">🚀 新手三步上手</strong>
            <ol style="margin:6px 0 0 18px;padding:0;font-size:12px;line-height:1.7;">
              <li><b>导入词库</b>：切到「设置」，点「下载/更新」（支持分片秒更，也支持直接导入本地完整 <code>.zip</code> / <code>.json.gz</code> 数据包）。</li>
              <li><b>开启自动扫描</b>：确认顶栏显示「● 运行中」，回到酒馆正常聊天，AI 回复后会自动极速同步中转世界书与智绘姬白名单。</li>
              <li><b>检查命中</b>：打开「实时状态」可查看本楼命中的角色胶囊，点击胶囊可展开完整触发词与实际写入正文。</li>
            </ol>
          </div>

          <details class="fg-card" id="fg_guide_prompt_order">
            <summary style="cursor:pointer;font-weight:700;font-size:13px;">📖 提示词写作顺序速查（主画面 & 角色区）</summary>
            <div style="margin-top:8px;display:flex;flex-direction:column;gap:8px;font-size:12px;line-height:1.65;">
              <div style="padding:7px 9px;border-radius:9px;background:var(--fg-card-soft);border:1px solid var(--fg-border);">
                <b>完整发送拼接顺序</b>：<code>顶栏🎨前置画风</code> → <b>① 主画面（正面大框 + 积木）</b> → <b>② 角色区（按槽位 1..N）</b> → <code>顶栏🎨后置画质</code>（点底栏 <b>👁️ 实发</b> 可随时透视真实英文）。
              </div>
              <div>
                <b>① 主画面写什么 & 顺序</b>：
                <ol style="margin:4px 0 0 18px;padding:0;">
                  <li>人数与镜头构图（如 <code>1girl / 2girls, upper body, from above</code>）</li>
                  <li>场景与背景（如 <code>classroom, sunset</code>）</li>
                  <li>全局光影氛围（或点 <b>✨氛围</b>）</li>
                  <li>多人互动与全局动作（画风画质词已由顶栏自动包好，不用手写）</li>
                </ol>
              </div>
              <div>
                <b>② 角色区写什么 & 顺序</b>：
                <ol style="margin:4px 0 0 18px;padding:0;">
                  <li>性别 + 角色名与作品名（从 19 万同人库选人会自动填）</li>
                  <li>外貌发色瞳色</li>
                  <li>服装与配饰（默认已脱原服，可点素材挂换装）</li>
                  <li>该角色专属表情与动作</li>
                  <li>站位坐标（默认 AI 自动，多人可在画布 <b>📍站位</b> 拖点）</li>
                </ol>
              </div>
              <div style="padding:7px 9px;border-radius:9px;background:var(--fg-pin-bg);border:1px solid var(--fg-pin-bd);">
                <b>新手 3 条避坑</b>：多人时把外貌/换装放角色区不串色；主画面人数要和启用角色数一致；想偷懒直接点 <b>🎲盲盒</b> 一键配齐。
              </div>
            </div>
          </details>

          <div class="fg-card">
            <strong style="font-size:13px;">🎛️ 核心功能速查</strong>
            <ul style="margin:6px 0 0 18px;padding:0;font-size:12px;line-height:1.7;">
              <li><b>固定常驻（手动中转）</b>：在「作品分类 → 角色列表」或形态抽屉点「手动中转」，角色条目会以<b>蓝灯常驻（<code>constant</code>）+ 智绘姬 <code>force</code></b> 写入，无需正文触发词也能 100% 发送，且<b>不占用自动扫描人数名额</b>。</li>
              <li><b>扫描上限无限制</b>：在「设置」中默认推荐 <code>12</code> 人（推荐区间 <code>5~30</code>），但已取消上下限约束——可填 <code>0</code>（仅用手动中转）或任意大数字。</li>
              <li><b>书架分类与 D 站热度（v4.2+）</b>：作品广场支持<b>系列合集 / 独立作品</b>分栏、23 细类书架目录、地区/年代筛选，以及<b>按 Danbooru 热度排序与热度阈值筛选</b>（支持全形态独立热度）。</li>
              <li><b>专属形态图鉴抽屉与细分筛选</b>：进入热门大作可按阵营 / 势力 / 学院 / 职阶等细分胶囊筛选；点角色卡右上「<code>N形态 ›</code>」可打开专属形态抽屉，查看原作设定与换装对比。</li>
              <li><b>独立服装区与 🎁 彩蛋库</b>：服装区默认关闭正文自动触发防误触，点「穿上」即蓝灯常驻（不占角色名额）；彩蛋页支持独立云端分片包（含所长 N5/N4.5、梦神涩涩、韩网纯内容清洗版与构图风格）、按角色数自动配装/人设，并在详情中提供「仅前端阅读、绝不发送」的中文释义对照。</li>
              <li><b>摸鱼台生图</b>。先在智绘姬设置生图引擎。打开「摸鱼台」，在「正面」写想生成的内容，在「负面」写要排除的内容。角色的专属正负面在「角色」编辑。点击「实发透视镜」核对提示词，再点「生成」。</li>
              <li><b>摸鱼台词典</b>。点顶栏「📖 词典」，选择「云端同步」或「从文件导入」。本地支持 <code>tag_zh_dict.json.gz</code> 和 <code>danbooru_tags_curated.json.gz</code>，也支持解压后的 JSON。查到词后选「加到正面」或「加到负面」，点击词条插入英文标签。</li>
              <li><b>角色与素材</b>。在「角色」添加人物，在「素材」选彩蛋或服装。关闭角色会暂停使用该角色的词和素材。NAI V4.5 最多发送 6 个分角色，V5 最多 18 个。</li>
              <li><b>DIY 修改与自建 OC</b>：任意角色可点「✏️ DIY」修改触发词或画图设定，也能点「＋ 自建DIY」捏原创角色；所有 DIY 独立保存，云端更新词库不会覆盖。</li>
            </ul>
          </div>

          <div class="fg-card">
            <strong style="font-size:13px;">🙏 彩蛋与摸鱼台词库来源及原作者鸣谢</strong>
            <div class="fg-muted" style="font-size:12px;line-height:1.65;margin-top:5px;">
              彩蛋与摸鱼台收录的法典、韩网图包清洗素材及缩略图均整理自公开站点 <a href="https://novelai.quicktagcloud.com/" target="_blank" rel="noopener noreferrer" style="color:#ec4899;font-weight:700;">法典图鉴 · NovelAI 提示词（QuickTagCloud）</a>（站长 <b>Enter</b>），所有原始词条与例图版权归各位原作者及贡献者所有：
            </div>
            <ul style="margin:6px 0 0 18px;padding:0;font-size:11.5px;line-height:1.65;">
              <li><b>一般所长（戒红所）</b>：所长 N4.5 / N5 常规与色色个人法典、韩网 N5 作品筛选整理（配图协助：<b>拉风de茶</b>等协作者）。</li>
              <li><b>梦神</b>：梦神·涩涩法典（配图提供：<b>无间的种</b>）、N5 / V4.5 韩网精选图包整理。</li>
              <li><b>凉夏之夜</b>：构图风格（镜头与场景氛围串）整理与配图提供。</li>
              <li><b>中文词义词典与 16×64 分类词库</b>：仅用于前端界面中文释义与中文找标签、绝不发送至生图提示词；词库优先采用法典图鉴手工校对释义，融合 <a href="https://github.com/ffdkj/ffdkj-Danbooru_Tag-Chinese-English-Translation-Table" target="_blank" rel="noopener noreferrer" style="color:#ec4899;"><b>ffdkj Danbooru 中英文对照表（MIT）</b></a>、<b>Auto-NovelAI-Refactor（GPL-3.0）</b> 与 <b>Danbooru</b> 标签体系。</li>
              <li><b>摸鱼台积木交互灵感鸣谢</b>：积木拼装、开关与权重微调交互思路参考开源项目 <a href="https://github.com/z15087716457-stack/W.O.F_NAI_Launcher" target="_blank" rel="noopener noreferrer" style="color:#ec4899;"><b>W.O.F NAI Studio（W.O.F_NAI_Launcher）</b></a>（Fork 自 <a href="https://github.com/Aaalice233/Aaalice_NAI_Launcher" target="_blank" rel="noopener noreferrer" style="color:#ec4899;"><b>Aaalice_NAI_Launcher</b></a>，MIT License），本脚本摸鱼台为 SillyTavern 浏览器环境纯原生独立实现。</li>
            </ul>
          </div>

          <div class="fg-card">
            <strong style="font-size:13px;">🛠️ 常见排查（没出图 / 没命中看这里）</strong>
            <ul style="margin:6px 0 0 18px;padding:0;font-size:12px;line-height:1.7;">
              <li><b>第 0 楼开场白没扫到？</b>脚本默认开启「跳过第 0 楼开场白」防开局误触，聊一轮让 AI 回复第 2 楼即可，或在「设置」里关掉该开关。</li>
              <li><b>重名角色没触发？</b>只有全局唯一全名支持直通；常见短名（如「企业」「爱丽丝」）需在对话上下文里同时出现作品名，或直接点「手动中转」蓝灯常驻。</li>
              <li><b>智绘姬自动生图没吃到最新角色？</b>脚本保留 200ms 稳妥防抖，并在智绘姬发出 <code>generate-image-request</code> 生图请求时门前拦截同步、写完中转书再放行，同时检测选区失效自动补写；若仍异常可在「实时状态」看「智绘姬同步」诊断行或点「⚡ 立即扫描」。</li>
              <li><b>导入出错想反悔？</b>在「设置」点「撤销导入」即可无损恢复上一个可用词库版本。</li>
            </ul>
          </div>
        </div>

        <div class="fg-pane" data-pane="baibai">
          <div id="fg_baibai_card" class="fg-card">
            <div class="fg-row" style="margin-bottom:6px;flex-wrap:wrap;gap:6px;">
              <strong style="font-size:13px;">柏宝绘（ST-BaiBai-Image）联动自检</strong>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <span id="fg_baibai_backend_badge" class="fg-bb-badge">探测中</span>
                <button id="fg_baibai_enable_wb" class="fg-btn sm green" type="button" style="display:none;">一键启用世界书</button>
                <button id="fg_baibai_unbind_wb" class="fg-btn sm sec" type="button" style="display:none;">取消全局挂载</button>
                <button id="fg_baibai_refresh" class="fg-btn sm sec" type="button">刷新自检</button>
              </div>
            </div>
            <div style="margin:6px 0 8px;display:flex;flex-direction:column;gap:6px;">
              <label style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12.5px;font-weight:600;">
                <span>中转世界书挂载模式（决定主聊是否耗 Token）：</span>
                <select id="fg_baibai_relay_mode" class="fg-select" style="flex:1 1 210px;min-width:0;">
                  <option value="off">不自动挂载（默认 · 智绘姬推荐 · 主聊 +0 Token）</option>
                  <option value="outlet">柏宝绘零消耗模式（推荐 · 主聊 +0 Token · 独立模式即开即用）</option>
                  <option value="inject">传统注入模式（正文 AI 可见 · ⚠️ 会增加主聊 Token）</option>
                </select>
              </label>
              <div id="fg_baibai_mode_guide" class="fg-bb-item" style="font-size:11.5px;line-height:1.5;"></div>
              <div id="fg_baibai_macro_row" style="display:none;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 9px;border-radius:8px;background:var(--fg-card-soft);border:1px dashed var(--fg-border);font-size:11.5px;">
                <span class="fg-muted">柏宝绘「预设模式」专用宏（独立模式无需理会）：</span>
                <code style="padding:2px 6px;border-radius:6px;background:var(--fg-input);border:1px solid var(--fg-border);user-select:all;">{{outlet::${RELAY_OUTLET_NAME}}}</code>
                <button id="fg_baibai_copy_macro" class="fg-btn sm sec" type="button">📋 一键复制宏</button>
              </div>
              <label id="fg_baibai_const_wrap" style="display:none;align-items:center;gap:6px;font-size:12px;" title="开启后自动命中的中转条目写为蓝灯常驻，避免柏宝绘裁剪单楼正文时二次关键词漏触发">
                <input id="fg_baibai_const_entries" type="checkbox" /> 自动命中条目写为蓝灯常驻（推荐：防柏宝绘裁剪单楼正文漏发）
              </label>
            </div>
            <div id="fg_baibai_wb_line" class="fg-muted" style="font-size:12px;line-height:1.5;"></div>
            <div id="fg_baibai_wb_status" style="margin-top:6px;display:flex;flex-direction:column;gap:5px;"></div>
            <div id="fg_baibai_conflicts" style="margin-top:6px;display:flex;flex-direction:column;gap:5px;"></div>
            <div id="fg_baibai_tips" class="fg-muted" style="margin-top:6px;font-size:11px;line-height:1.45;"></div>
          </div>

          <details class="fg-card" id="fg_baibai_wb_preview_box">
            <summary id="fg_baibai_wb_preview_sum" style="cursor:pointer;font-size:12.5px;font-weight:600;">查看当前会发送给柏宝绘的绿灯世界书条目（0 条 · 只读）</summary>
            <div id="fg_baibai_wb_preview_list" style="margin-top:8px;display:flex;flex-direction:column;gap:6px;max-height:360px;overflow-y:auto;"></div>
          </details>
        </div>
      </div>
      <div id="fg_diy_overlay" style="display:none;position:fixed;inset:0;z-index:2147483647;background:rgba(10,12,20,0.62);align-items:center;justify-content:center;padding:max(12px,var(--fg-safe-top,0px)) max(12px,var(--fg-safe-right,0px)) max(12px,var(--fg-safe-bottom,0px)) max(12px,var(--fg-safe-left,0px));box-sizing:border-box;">
        <div style="width:100%;max-width:460px;max-height:min(86vh,calc(var(--fg-vh,100dvh) - 24px));overflow-y:auto;background:var(--fg-card);color:var(--fg-text);border:1px solid var(--fg-border);border-radius:14px;padding:14px;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <strong id="fg_diy_title" style="font-size:14px;">✏️ DIY 编辑角色词条</strong>
            <button id="fg_diy_close" class="fg-btn sm sec" type="button">✕ 关闭</button>
          </div>
          <div class="fg-muted" style="font-size:11px;">所有 DIY 修改与自建角色均独立保存，云端更新词库时自动叠加保留、永不丢失。</div>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
            <span>角色显示名</span>
            <input id="fg_diy_name" class="fg-input" type="text" placeholder="例如：帆羽来爱 / 我的自建OC" />
          </label>
          <label id="fg_diy_work_wrap" style="display:none;flex-direction:column;gap:4px;font-size:12px;">
            <span>所属作品名（留空归入「我的 DIY 自建」）</span>
            <input id="fg_diy_work" class="fg-input" type="text" placeholder="例如：我的 DIY 自建" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
            <span>主触发词（用英文逗号 , 或中文逗号 ， 分隔）</span>
            <input id="fg_diy_keys" class="fg-input" type="text" placeholder="例如：帆羽来爱, 帆羽克蕾亚, Cure Eclair" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
            <span>辅助触发词（可选，留空=出现主词即直接触发）</span>
            <input id="fg_diy_sec" class="fg-input" type="text" placeholder="例如：名侦探光之美少女, 探Q" />
          </label>
          <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;">
            <span>写入世界书的 5 行画图设定正文</span>
            <textarea id="fg_diy_content" class="fg-input" rows="6" style="font-family:monospace;font-size:11.5px;resize:vertical;" placeholder="角色名，角色的tag是xxx，作品名是yyy。&#10;角色的外貌tag是..."></textarea>
          </label>
          <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:2px;">
            <button id="fg_diy_reset" class="fg-btn sm danger" type="button" style="display:none;margin-right:auto;">↩ 恢复原版</button>
            <button id="fg_diy_cancel" class="fg-btn sm sec" type="button">取消</button>
            <button id="fg_diy_save" class="fg-btn sm green" type="button">💾 保存并立即生效</button>
          </div>
        </div>
      </div>
      <div id="fg_perf_hud" class="fg-perf-hud"></div>
    `;

    backdrop.appendChild(modal);
    root.appendChild(backdrop);
    const atlasNav = setupAtlasNavigation(modal);
    mountDirector(modal);
    setupScriptUpdates(modal);
    vpResizeHandler = () => { if (backdrop.classList.contains('open')) syncViewportBox(); };
    const jumpGlobalSearch = () => {
      const wtab = modal.querySelector('.fg-tab[data-tab="works"]');
      if (wtab) wtab.click();
      const gbtn = modal.querySelector('#fg_open_global_char');
      if (gbtn) gbtn.click();
      setTimeout(() => {
        const inp = modal.querySelector('#fg_char_search');
        if (inp) { inp.focus(); inp.select && inp.select(); }
      }, 60);
    };
    const cmdBtn = modal.querySelector('#fg_cmd_jump');
    if (cmdBtn) cmdBtn.addEventListener('click', jumpGlobalSearch);
    atlasShortcut = (e) => {
      if (!backdrop.classList.contains('open') || OverlayStack.peek()?.id === 'director-help') return;
      if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
        e.preventDefault();
        jumpGlobalSearch();
      }
    };
    OverlayStack.bindGlobalKeydown();
    topDoc.addEventListener('keydown', atlasShortcut, getLifecycleOpts());
    try {
      topWin.addEventListener('resize', vpResizeHandler, getLifecycleOpts());
      topWin.addEventListener('orientationchange', vpResizeHandler, getLifecycleOpts());
      if (topWin.visualViewport) {
        topWin.visualViewport.addEventListener('resize', vpResizeHandler, getLifecycleOpts());
        topWin.visualViewport.addEventListener('scroll', vpResizeHandler, getLifecycleOpts());
      }
    } catch {}

    // 绑定 Tab 切换
    let lastNonGuideTab = 'status';
    modal.querySelectorAll('.fg-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const nextTab = tabBtn.getAttribute('data-tab') || 'status';
        const prevTab = activeTab;
        if (prevTab === 'director' || prevTab === 'status') flushDirectorPending();
        if (activeTab && activeTab !== 'guide' && nextTab === 'guide') lastNonGuideTab = activeTab;
        atlasNav.switchPage(activeTab, nextTab);
        activeTab = nextTab;
        modal.classList.toggle('fg-mode-moyutai', activeTab === 'moyutai');
        if (prevTab !== 'moyutai' && activeTab === 'moyutai' && typeof moyutaiArmGenerateGuard === 'function') {
          moyutaiArmGenerateGuard(600);
        }
        modal.querySelectorAll('.fg-tab').forEach((b) => b.classList.toggle('active', b === tabBtn));
        modal.querySelectorAll('.fg-pane').forEach((p) => p.classList.toggle('active', p.getAttribute('data-pane') === activeTab));
        if (activeTab === 'director' || activeTab === 'status') {
          renderDirectorTab();
        } else if (activeTab === 'works') {
          renderWorkChips();
          renderCharList();
        } else if (activeTab === 'outfits') {
          renderOutfitTab();
        } else if (activeTab === 'baibai') {
          if (typeof updatePanelUI === 'function') updatePanelUI();
        } else if (activeTab === 'eggs') {
          renderEggTab();
        } else if (activeTab === 'moyutai') {
          if (typeof renderMoyutaiTab === 'function') renderMoyutaiTab();
        } else if (activeTab === 'settings') {
          if (typeof updatePanelUI === 'function') updatePanelUI(true);
        }
        if (activeTab !== 'eggs' && typeof cleanupEggTabDom === 'function') {
          cleanupEggTabDom();
        }
      });
    });

    modal.querySelector('#fg_close_btn').addEventListener('click', closeModal);
    DelegatedRouter.bind(modal, 'click', [['a.fg-danbooru-link', (a, ev) => {
      const href = a.getAttribute('href') || '';
      if (typeof isDanbooruWarnSkipped === 'function' && isDanbooruWarnSkipped()) {
        try {
          const w = topWin.open(href, '_blank', 'noopener,noreferrer');
          if (w) ev.preventDefault();
        } catch {}
        return;
      }
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof openDanbooruConfirmDialog === 'function') {
        openDanbooruConfirmDialog(href, a.getAttribute('data-dbtag') || '');
      }
    }]]);
    modal.querySelector('#fg_quick_scan').addEventListener('click', () => runSync(true, '手动点击扫描'));
    modal.querySelector('#fg_guide_back')?.addEventListener('click', () => switchToTab(lastNonGuideTab || 'status'));

    function switchToTab(tabName) {
      const btn = modal.querySelector(`.fg-tab[data-tab="${tabName}"]`);
      if (btn) btn.click();
    }
    switchToSettingsCloudCenter = function switchToSettingsCloudCenterImpl() {
      switchToTab('settings');
      setTimeout(() => {
        const card = modal.querySelector('#fg_cloud_center_card');
        if (card) {
          try { card.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch {}
          card.classList.add('fg-crc-flash');
          setTimeout(() => card.classList.remove('fg-crc-flash'), 1200);
        }
      }, 40);
    };

    modal.querySelector('#fg_power_quick')?.addEventListener('click', () => {
      cfg.enabled = !cfg.enabled;
      saveCfg();
      updatePanelUI();
      if (cfg.enabled) {
        showToast('🟢 已恢复自动绿灯扫描');
        runSync(true, '顶栏恢复扫描');
      } else {
        showToast('⏸ 已暂停自动扫描（手动中转与服装区仍可操作）');
        runSync(true, '顶栏暂停扫描');
      }
    });
    modal.querySelector('#fg_kpi_btn_works')?.addEventListener('click', () => switchToTab('works'));
    modal.querySelector('#fg_kpi_btn_scan')?.addEventListener('click', () => { const el = modal.querySelector('#fg_active_title'); el.closest('.fg-card').scrollIntoView({block:'start'}); modal.querySelector('.fg-cast-view')?.focus({preventScroll:true}); });
    modal.querySelector('#fg_kpi_btn_outfits')?.addEventListener('click', () => switchToTab('outfits'));

    function syncWorksViewMode() {
      const dirCard = modal.querySelector('#fg_works_dir_card');
      const charCard = modal.querySelector('#fg_works_char_card');
      const showChars = worksViewMode === 'chars' || Boolean(selectedWorkTag);
      if (dirCard) dirCard.style.display = showChars ? 'none' : '';
      if (charCard) charCard.style.display = showChars ? 'block' : 'none';
    }
    const resetCharTraitControls = () => {
      selectedCharGender = 'all'; selectedCharHair = 0; selectedCharEye = 0;
      const gEl = modal.querySelector('#fg_char_gender'); if (gEl) gEl.value = 'all';
      const hEl = modal.querySelector('#fg_char_hair'); if (hEl) hEl.value = '0';
      const eEl = modal.querySelector('#fg_char_eye'); if (eEl) eEl.value = '0';
      const rBtn = modal.querySelector('#fg_char_trait_reset'); if (rBtn) rBtn.style.display = 'none';
    };
    modal.querySelector('#fg_back_to_works')?.addEventListener('click', () => {
      selectedWorkTag = '';
      selectedFacetIdx = 0;
      selectedFacetGroup = 'all';
      expandedPersonaKeys.clear();
      worksViewMode = 'dir';
      const inp = modal.querySelector('#fg_char_search');
      if (inp) inp.value = '';
      resetCharTraitControls();
      syncWorksViewMode();
      renderWorkChips();
    });
    modal.querySelector('#fg_open_global_char')?.addEventListener('click', () => {
      selectedWorkTag = '';
      worksViewMode = 'chars';
      charPage = 1;
      syncWorksViewMode();
      renderCharList();
      setTimeout(() => modal.querySelector('#fg_char_search')?.focus(), 40);
    });

    modal.querySelector('#fg_skin_sel')?.addEventListener('change', (e) => {
      cfg.skin = e.target.value || SKIN_REGISTRY[0].id;
      saveCfg();
      updatePanelUI();
    });


    // 统一「☁️ 云端资源中心」一键勾选同步 & 轻量检查更新
    const crcChks = ['#fg_crc_chk_atlas', '#fg_crc_chk_eggs', '#fg_crc_chk_dict'];
    const updateCrcSyncBtnText = () => {
      const btn = modal.querySelector('#fg_crc_sync_btn');
      if (!btn || btn.dataset.busy === '1') return;
      const cnt = crcChks.filter((sel) => Boolean(modal.querySelector(sel)?.checked)).length;
      btn.disabled = cnt === 0;
      btn.textContent = cnt > 0 ? `同步所选资源（${cnt}）` : '请先勾选资源';
    };
    crcChks.forEach((sel) => modal.querySelector(sel)?.addEventListener('change', updateCrcSyncBtnText));
    updateCrcSyncBtnText();

    modal.querySelector('#fg_crc_check_btn')?.addEventListener('click', async () => {
      const btn = modal.querySelector('#fg_crc_check_btn');
      const msgEl = modal.querySelector('#fg_crc_msg');
      if (btn) { btn.disabled = true; btn.textContent = '⏳ 检查中...'; }
      if (msgEl) msgEl.textContent = '正在核对图鉴、彩蛋版本和本机词典状态…';
      const setB = (id, text, cls) => {
        const el = modal.querySelector(id);
        if (!el) return;
        el.dataset.checkedRemote = '1';
        el.textContent = text;
        el.className = `fg-crc-badge${cls ? ` ${cls}` : ''}`;
      };
      const notes = [];
      try {
        try {
          const url = (modal.querySelector('#fg_cloud_url')?.value ?? cfg.manifestUrl ?? '').trim() || DEFAULT_MANIFEST_URL;
          const { decoded: mf } = typeof fetchFreshCloudManifest === 'function'
            ? await fetchFreshCloudManifest(url)
            : await fetchAndDecodeJsonCandidates(url, undefined, undefined, false, true);
          const remoteVer = String(mf && mf.version || '');
          if (!remoteVer) throw new Error('缺少版本');
          const localVer = String((packMeta && packMeta.version) || '');
          const verCmp = typeof compareAtlasVersion === 'function'
            ? compareAtlasVersion(remoteVer, localVer)
            : (remoteVer !== localVer ? 1 : 0);
          if (records.length === 0) {
            setB('#fg_crc_atlas_badge', '未下载', 'warn');
            notes.push(`主图鉴可下载 (${remoteVer || '最新'})`);
          } else if (verCmp > 0) {
            setB('#fg_crc_atlas_badge', '有更新', 'up');
            notes.push(`主图鉴有新版 ${remoteVer}`);
          } else {
            setB('#fg_crc_atlas_badge', '已最新', 'ok');
          }
        } catch {
          setB('#fg_crc_atlas_badge', '检查失败', 'warn');
          notes.push('主图鉴检查失败');
        }
        try {
          if (typeof eggFetchCloudIndex === 'function' && typeof eggIdbGetAllManifests === 'function') {
            const [remotePacks, localMap] = await Promise.all([eggFetchCloudIndex(), eggIdbGetAllManifests()]);
            if (!remotePacks.length) throw new Error('未取得彩蛋索引');
            const needUp = remotePacks.filter((p) => {
              const loc = localMap.get(p.packId);
              return !loc || (p.version && loc.version !== p.version);
            }).length;
            if (localMap.size === 0) {
              setB('#fg_crc_eggs_badge', '未下载', 'warn');
              notes.push(`彩蛋库可下载 (${remotePacks.length} 包)`);
            } else if (needUp > 0) {
              setB('#fg_crc_eggs_badge', `${needUp}包可更`, 'up');
              notes.push(`彩蛋库有 ${needUp} 个包可更新`);
            } else {
              setB('#fg_crc_eggs_badge', '已最新', 'ok');
            }
          }
        } catch {
          setB('#fg_crc_eggs_badge', '检查失败', 'warn');
          notes.push('彩蛋库检查失败');
        }
        const [bank, dict, savedSyncMeta] = await Promise.all([
          tagBankData || tagZhIdbGet(TAG_BANK_KEY),
          tagZhDict || tagZhIdbGet(TAG_ZH_DICT_KEY),
          tagZhSyncMeta || tagZhIdbGet(TAG_ZH_SYNC_META_KEY),
        ]);
        if (savedSyncMeta) tagZhSyncMeta = savedSyncMeta;
        let remoteDictMeta = null;
        let remoteDictErr = '';
        try {
          if (typeof tagZhFetchRemoteMeta === 'function') {
            remoteDictMeta = await tagZhFetchRemoteMeta();
          }
        } catch (e) {
          remoteDictErr = e && e.message ? e.message : String(e);
        }
        const dictCheck = typeof tagZhEvaluateDictStatus === 'function'
          ? tagZhEvaluateDictStatus({
            localDict: dict,
            localBank: bank,
            syncMeta: savedSyncMeta,
            remoteMeta: remoteDictMeta,
            remoteError: remoteDictErr,
            sourceKey: typeof tagZhGetCloudBaseKey === 'function' ? tagZhGetCloudBaseKey() : '',
          })
          : { status: 'local_only', label: '本地可用', badgeCls: 'ok', note: '词典本地可用' };
        tagZhLastRemoteCheck = { ...dictCheck, checkedAt: Date.now() };
        setB('#fg_crc_dict_badge', dictCheck.label, dictCheck.badgeCls);
        if (dictCheck.note) notes.push(dictCheck.note);
        if (msgEl) msgEl.textContent = notes.length ? `检查完成 · ${notes.join(' · ')}` : '主图鉴、彩蛋与词典均为最新版本。';
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '检查资源'; }
      }
    });

    modal.querySelector('#fg_crc_sync_btn')?.addEventListener('click', async () => {
      const btn = modal.querySelector('#fg_crc_sync_btn');
      const msgEl = modal.querySelector('#fg_crc_msg');
      const wantAtlas = Boolean(modal.querySelector('#fg_crc_chk_atlas')?.checked);
      const wantEggs = Boolean(modal.querySelector('#fg_crc_chk_eggs')?.checked);
      const wantDict = Boolean(modal.querySelector('#fg_crc_chk_dict')?.checked);
      const tasks = [];
      if (wantAtlas) tasks.push('atlas');
      if (wantEggs) tasks.push('eggs');
      if (wantDict) tasks.push('dict');
      if (!tasks.length || (btn && btn.dataset.busy === '1')) return;
      if (btn) { btn.dataset.busy = '1'; btn.disabled = true; btn.textContent = '⏳ 正在同步...'; }
      const done = [];
      const failed = [];
      let step = 0;
      const syncedBadges = {};
      const setMsg = (t) => { if (msgEl) msgEl.textContent = t; };
      try {
        if (wantAtlas) {
          step++;
          setMsg(`[${step}/${tasks.length}] 📚 正在同步主图鉴资料库...`);
          try {
            const url = (modal.querySelector('#fg_cloud_url')?.value ?? cfg.manifestUrl ?? '').trim() || DEFAULT_MANIFEST_URL;
            cfg.manifestUrl = url;
            saveCfg();
            await downloadCloudPack(url, (t) => setMsg(`[${step}/${tasks.length}] 📚 ${t}`));
            done.push(`主图鉴(${records.length.toLocaleString()}人/${outfits.length.toLocaleString()}服)`);
            syncedBadges['#fg_crc_atlas_badge'] = ['已最新', 'ok'];
          } catch (err) {
            failed.push(`主图鉴：${err && err.message ? err.message : err}`);
          }
        }
        if (wantEggs) {
          step++;
          setMsg(`[${step}/${tasks.length}] 🎁 正在同步云端彩蛋包...`);
          try {
            const packs = typeof eggFetchCloudIndex === 'function' ? await eggFetchCloudIndex() : [];
            if (!packs.length) throw new Error('云端索引无可用彩蛋包');
            const localMap = typeof eggIdbGetAllManifests === 'function' ? await eggIdbGetAllManifests() : new Map();
            let pulled = 0;
            for (const pack of packs) {
              if (pack.version && localMap.get(pack.packId)?.version === pack.version) continue;
              setMsg(`[${step}/${tasks.length}] 🎁 同步彩蛋：${pack.name}`);
              await eggImportFromCloudUrl(pack.manifestUrl);
              pulled++;
            }
            if (typeof moyutaiLoadEggCatalog === 'function') await moyutaiLoadEggCatalog(true);
            done.push(pulled > 0 ? `彩蛋库(更新${pulled}包)` : '彩蛋库(已最新)');
            syncedBadges['#fg_crc_eggs_badge'] = ['已最新', 'ok'];
          } catch (err) {
            failed.push(`彩蛋库：${err && err.message ? err.message : err}`);
          }
        }
        if (wantDict) {
          step++;
          setMsg(`[${step}/${tasks.length}] 📖 正在同步中英词典与分类词库...`);
          try {
            const res = typeof tagZhSyncCloudBundle === 'function'
              ? await tagZhSyncCloudBundle()
              : null;
            if (!res) {
              await Promise.all([
                typeof tagZhEnsureLoaded === 'function' ? tagZhEnsureLoaded(true) : Promise.resolve(),
                typeof tagBankEnsureLoaded === 'function' ? tagBankEnsureLoaded(true) : Promise.resolve(),
              ]);
              if (tagZhGetStatus().error || tagBankGetStatus().error) throw new Error('部分词库同步失败，请稍后重试');
            }
            if (typeof moyutaiRefreshDictionaryUi === 'function') moyutaiRefreshDictionaryUi();
            const bCnt = res ? res.bankCount : (typeof tagBankGetStatus === 'function' ? tagBankGetStatus().count : 0);
            done.push(`中英词典(${bCnt.toLocaleString()}精选词)`);
            const lbl = res && res.checkResult ? res.checkResult.label : '已最新';
            const cls = res && res.checkResult ? res.checkResult.badgeCls : 'ok';
            syncedBadges['#fg_crc_dict_badge'] = [lbl, cls];
          } catch (err) {
            failed.push(`中英词典：${err && err.message ? err.message : err}`);
          }
        }
        const summary = [
          done.length ? `✅ 已完成：${done.join(' · ')}` : '',
          failed.length ? `⚠️ 失败：${failed.join('；')}` : '',
        ].filter(Boolean).join(' ｜ ');
        setMsg(summary || '同步完成');
        showToast(summary || '同步完成', failed.length > 0);
      } finally {
        if (btn) { btn.dataset.busy = '0'; }
        updateCrcSyncBtnText();
        updatePanelUI(true);
        for (const [id, pair] of Object.entries(syncedBadges || {})) {
          const el = modal.querySelector(id);
          if (el && pair) {
            el.textContent = pair[0];
            el.className = `fg-crc-badge ${pair[1]}`;
            el.dataset.checkedRemote = '1';
          }
        }
      }
    });

    // 云端一键下载/更新（高级自定义地址单拉主图鉴）
    modal.querySelector('#fg_cloud_url').addEventListener('change', (e) => {
      cfg.manifestUrl = (e.target.value || '').trim();
      saveCfg();
    });
    modal.querySelector('#fg_cloud_dl').addEventListener('click', async () => {
      const urlEl = modal.querySelector('#fg_cloud_url');
      const msgEl = modal.querySelector('#fg_cloud_msg');
      const btn = modal.querySelector('#fg_cloud_dl');
      const url = (urlEl && urlEl.value ? urlEl.value : '').trim() || DEFAULT_MANIFEST_URL;
      cfg.manifestUrl = url;
      saveCfg();
      if (btn) btn.disabled = true;
      try {
        await downloadCloudPack(url, (t) => { if (msgEl) msgEl.textContent = t; });
      } catch (err) {
        if (msgEl) msgEl.textContent = `云端下载失败：${err && err.message ? err.message : String(err)}`;
        showToast(`🔴 云端下载失败`, true);
      } finally {
        if (btn) btn.disabled = false;
        updatePanelUI();
      }
    });

    // 导入/增量合并/导出
    modal.querySelector('#fg_file_full').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const msgEl = modal.querySelector('#fg_import_msg');
      try { await importFullPack(file, (t) => { msgEl.textContent = t; }); }
      catch (err) { msgEl.textContent = `导入失败：${err && err.message ? err.message : String(err)}`; }
      finally { e.target.value = ''; updatePanelUI(); }
    });

    modal.querySelector('#fg_file_merge').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const msgEl = modal.querySelector('#fg_import_msg');
      const ow = Boolean(modal.querySelector('#fg_merge_overwrite').checked);
      try { await importMergePack(file, ow, (t) => { msgEl.textContent = t; }); }
      catch (err) { msgEl.textContent = `合并失败：${err && err.message ? err.message : String(err)}`; }
      finally { e.target.value = ''; updatePanelUI(); }
    });

    modal.querySelector('#fg_export_pack').addEventListener('click', exportCurrentPack);

    // 服装区事件绑定与渲染
    renderOutfitTab = function renderOutfitTabImpl() {
      const libTitle = modal.querySelector('#fg_outfit_lib_title');
      if (libTitle) libTitle.textContent = `专属服饰 / 校服库（${outfits.length.toLocaleString()} 件）`;

      const actTitle = modal.querySelector('#fg_outfit_active_title');
      if (actTitle) actTitle.textContent = `当前已穿戴服装（${lastMatchedOutfits.length} 件）`;

      const enEl = modal.querySelector('#fg_outfit_enable');
      if (enEl) enEl.checked = cfg.enableOutfits !== false;
      const autoEl = modal.querySelector('#fg_outfit_auto');
      if (autoEl) autoEl.checked = cfg.outfitAutoTrigger === true;

      const actChips = modal.querySelector('#fg_outfit_active_chips');
      if (actChips) {
        actChips.innerHTML = '';
        if (lastMatchedOutfits.length === 0) {
          actChips.innerHTML = '<span class="fg-muted">当前未穿戴专属服装（在下方搜索并点击「穿上」即可手动加入绿灯中转，不占角色名额）</span>';
        } else {
          for (const item of lastMatchedOutfits) {
            const chip = topDoc.createElement('span');
            chip.className = item.pinned ? 'fg-chip pin' : 'fg-chip';
            chip.textContent = `${item.pinned ? '★ ' : '✦ '}${item.name}`;
            const rm = topDoc.createElement('button');
            rm.type = 'button';
            rm.textContent = '×';
            rm.title = '脱下 / 移出中转';
            rm.addEventListener('click', () => {
              cfg.pinnedOutfitIds = (cfg.pinnedOutfitIds || []).filter((x) => x !== item.oid);
              saveCfg();
              runSync(true, `脱下 ${item.name}`);
            });
            chip.appendChild(rm);
            actChips.appendChild(chip);
          }
        }
      }

      // 来源筛选（全部 / 通用穿搭 / 作品专属）+ 分类胶囊（8主类 × 72细类 + 跨类双归属）
      const originEl = modal.querySelector('#fg_outfit_origin');
      const catsEl = modal.querySelector('#fg_outfit_cats');
      const subsEl = modal.querySelector('#fg_outfit_subs');
      const isGenericOutfit = (o) => {
        if (!o) return false;
        const wt = String(o[5] || '').trim().toLowerCase();
        const wc = String(o[7] || '');
        return !wt || wt === 'general' || wt === 'generic_outfit' || wt === 'original' || wc.startsWith('通用');
      };
      const outfitMatchesOrigin = (o, origin) => (
        origin === 'all' ? true : (origin === 'generic' ? isGenericOutfit(o) : !isGenericOutfit(o))
      );
      const outfitMatchesCat = (o, cName) => {
        if (cName === 'all') return true;
        if ((o[6] || '其他服饰') === cName) return true;
        if (Array.isArray(o[10])) {
          for (let k = 0; k < o[10].length; k++) {
            if (outfitSubToCatName.get(o[10][k]) === cName) return true;
          }
        }
        return false;
      };
      let genTotal = 0;
      let workTotal = 0;
      for (let i = 0; i < outfits.length; i++) {
        if (isGenericOutfit(outfits[i])) genTotal++;
        else workTotal++;
      }
      if (originEl) {
        if (genTotal > 0 && workTotal > 0) {
          originEl.style.display = 'flex';
          originEl.innerHTML = '';
          const originOpts = [
            ['all', '全部', outfits.length],
            ['generic', '通用穿搭', genTotal],
            ['work', '作品专属', workTotal],
          ];
          for (const [ov, olabel, ocnt] of originOpts) {
            const ob = topDoc.createElement('button');
            ob.type = 'button';
            ob.className = `fg-seg-btn ${selectedOutfitOrigin === ov ? 'active' : ''}`;
            ob.dataset.origin = ov;
            ob.innerHTML = `<span class="fg-seg-lbl">${escapeHtml(olabel)}</span><span class="fg-seg-cnt">${ocnt}</span>`;
            ob.addEventListener('click', () => {
              selectedOutfitOrigin = ov;
              outfitPage = 1;
              renderOutfitTab();
            });
            originEl.appendChild(ob);
          }
        } else {
          originEl.style.display = 'none';
          originEl.innerHTML = '';
          selectedOutfitOrigin = 'all';
        }
      }
      if (catsEl) {
        const catMap = new Map();
        const subMap = new Map();
        let originTotal = 0;
        for (const o of outfits) {
          if (!outfitMatchesOrigin(o, selectedOutfitOrigin)) continue;
          originTotal++;
          const seenC = new Set();
          const c0 = o[6] || '其他服饰';
          seenC.add(c0);
          catMap.set(c0, (catMap.get(c0) || 0) + 1);
          if (Array.isArray(o[10])) {
            for (const sid of o[10]) {
              subMap.set(sid, (subMap.get(sid) || 0) + 1);
              const cn2 = outfitSubToCatName.get(sid);
              if (cn2 && !seenC.has(cn2)) {
                seenC.add(cn2);
                catMap.set(cn2, (catMap.get(cn2) || 0) + 1);
              }
            }
          }
        }
        if (selectedOutfitCat !== 'all' && !catMap.has(selectedOutfitCat)) {
          selectedOutfitCat = 'all';
          selectedOutfitSub = 'all';
          outfitSubsExpanded = false;
          outfitPage = 1;
        }
        if (selectedOutfitSub !== 'all' && !(subMap.get(selectedOutfitSub) > 0)) {
          selectedOutfitSub = 'all';
          outfitSubsExpanded = false;
          outfitPage = 1;
        }
        const cats = [['all', originTotal], ...Array.from(catMap.entries()).sort((a, b) => b[1] - a[1])];
        catsEl.innerHTML = '';
        for (const [cName, cnt] of cats) {
          const btn = topDoc.createElement('button');
          btn.type = 'button';
          btn.className = `fg-cat-chip ${selectedOutfitCat === cName ? 'active' : ''}`;
          const lbl = cName === 'all' ? '全部分类' : cName;
          btn.innerHTML = `<span class="fg-cc-name">${escapeHtml(lbl)}</span><span class="fg-cc-cnt">${cnt}</span>`;
          btn.addEventListener('click', () => {
            selectedOutfitCat = cName;
            selectedOutfitSub = 'all';
            outfitSubsExpanded = false;
            outfitPage = 1;
            renderOutfitTab();
          });
          catsEl.appendChild(btn);
        }
        if (subsEl) {
          const activeCatObj = (selectedOutfitCat !== 'all' && packOutfitTaxonomy)
            ? packOutfitTaxonomy.cats.find((c) => c.name === selectedOutfitCat)
            : null;
          if (activeCatObj && Array.isArray(activeCatObj.subs) && activeCatObj.subs.length > 0) {
            const recentList = Array.isArray(cfg.recentOutfitSubs) ? cfg.recentOutfitSubs.filter((x) => typeof x === 'string' && x.trim()).slice(0, 3) : [];
            const subItems = activeCatObj.subs
              .map(([sid, sname]) => [sid, sname, subMap.get(sid) || 0, recentList.indexOf(sid)])
              .filter((x) => x[2] > 0)
              .sort((a, b) => {
                const ra = a[3] >= 0 ? a[3] : 999;
                const rb = b[3] >= 0 ? b[3] : 999;
                if (ra !== rb) return ra - rb;
                return b[2] - a[2];
              });
            if (subItems.length > 0) {
              subsEl.style.display = 'flex';
              subsEl.classList.toggle('fg-subs-expanded', Boolean(outfitSubsExpanded));
              subsEl.innerHTML = '';
              const allBtn = topDoc.createElement('button');
              allBtn.type = 'button';
              allBtn.className = `fg-btn sm ${selectedOutfitSub === 'all' ? 'green' : 'sec'}`;
              allBtn.textContent = `全部细类 (${catMap.get(selectedOutfitCat) || 0})`;
              allBtn.addEventListener('click', () => { selectedOutfitSub = 'all'; outfitPage = 1; renderOutfitTab(); });
              subsEl.appendChild(allBtn);
              const visibleSubs = (outfitSubsExpanded || subItems.length <= 8) ? subItems : subItems.slice(0, 8);
              for (const [sid, sname, scnt, rIdx] of visibleSubs) {
                const sb = topDoc.createElement('button');
                sb.type = 'button';
                sb.className = `fg-btn sm ${selectedOutfitSub === sid ? 'green' : 'sec'}`;
                sb.textContent = `${rIdx >= 0 ? '★ ' : ''}${sname} (${scnt})`;
                sb.addEventListener('click', () => {
                  selectedOutfitSub = sid;
                  outfitPage = 1;
                  const nextRec = [sid, ...(Array.isArray(cfg.recentOutfitSubs) ? cfg.recentOutfitSubs.filter((x) => typeof x === 'string' && x.trim() && x !== sid) : [])].slice(0, 3);
                  cfg.recentOutfitSubs = nextRec;
                  try { saveCfg(); } catch {}
                  renderOutfitTab();
                });
                subsEl.appendChild(sb);
              }
              if (subItems.length > 8) {
                const expBtn = topDoc.createElement('button');
                expBtn.type = 'button';
                expBtn.id = 'fg_outfit_subs_toggle';
                expBtn.className = 'fg-btn sm sec fg-sub-more';
                expBtn.textContent = outfitSubsExpanded ? '收起 ▴' : `展开全部 (${subItems.length}) ▾`;
                expBtn.addEventListener('click', () => { outfitSubsExpanded = !outfitSubsExpanded; renderOutfitTab(); });
                subsEl.appendChild(expBtn);
              }
            } else {
              subsEl.style.display = 'none';
              subsEl.innerHTML = '';
            }
          } else {
            subsEl.style.display = 'none';
            subsEl.innerHTML = '';
          }
        }
      }

      // 搜索过滤 + 分页列表
      const q = (modal.querySelector('#fg_outfit_search')?.value || '').trim().toLowerCase();
      const matchedIdx = [];
      for (let i = 0; i < outfits.length; i++) {
        const o = outfits[i];
        if (!Array.isArray(o)) continue;
        if (!outfitMatchesOrigin(o, selectedOutfitOrigin)) continue;
        if (!outfitMatchesCat(o, selectedOutfitCat)) continue;
        if (selectedOutfitSub !== 'all' && !(Array.isArray(o[10]) && o[10].includes(selectedOutfitSub))) continue;
        if (q && !matchOutfitDirect(o, q)) continue;
        matchedIdx.push(i);
      }

      const totalPages = Math.max(1, Math.ceil(matchedIdx.length / OUTFIT_PAGE_SIZE));
      if (outfitPage > totalPages) outfitPage = totalPages;
      const start = (outfitPage - 1) * OUTFIT_PAGE_SIZE;
      const slice = matchedIdx.slice(start, start + OUTFIT_PAGE_SIZE);

      const pageInfo = modal.querySelector('#fg_outfit_page_info');
      if (pageInfo) pageInfo.textContent = `共 ${matchedIdx.length} 件`;
      const pMid = modal.querySelector('#fg_outfit_pager_mid');
      if (pMid) pMid.textContent = `第 ${outfitPage} / ${totalPages} 页`;
      const prevBox = modal.querySelector('#fg_outfit_preview_box');
      const prevTxt = modal.querySelector('#fg_outfit_send_preview');
      if (prevBox && prevTxt) {
        if (lastMatchedOutfits.length > 0) {
          prevBox.style.display = 'block';
          const renderPrevWithMap = (omap) => lastMatchedOutfits.map((it) => {
            const oRec = outfits[it.idx];
            const mode = it.pinned ? '常驻中转' : '绿灯触发';
            const kStr = oRec && Array.isArray(oRec[1]) ? oRec[1].join(' / ') : '';
            const sStr = oRec && Array.isArray(oRec[2]) ? oRec[2].join(' / ') : '';
            const body = (omap && omap.get(it.idx)) || (oRec && oRec[3]) || outfitContentCache.get(it.idx) || '';
            return `【${mode} · ${it.name}】\n触发词：${kStr}${sStr ? ` | 辅助词：${sStr}` : ''}\n${body}`;
          }).join('\n\n');
          prevTxt.textContent = renderPrevWithMap(null);
          if (lastMatchedOutfits.some((it) => outfits[it.idx] && !outfits[it.idx][3] && !outfitContentCache.has(it.idx))) {
            fetchOutfitContentsByIndices(lastMatchedOutfits.map((it) => it.idx)).then((omap) => {
              if (!isDestroyed && prevTxt) prevTxt.textContent = renderPrevWithMap(omap);
            }).catch(() => {});
          }
        } else {
          prevBox.style.display = 'none';
          prevTxt.textContent = '';
        }
      }

      const fBtn = modal.querySelector('#fg_outfit_filter_btn');
      if (fBtn) {
        const cLbl = selectedOutfitCat === 'all' ? '全部分类' : selectedOutfitCat;
        fBtn.textContent = `${cLbl} ▾`;
      }
      const wornCard = modal.querySelector('#fg_outfit_worn_card');
      if (wornCard) {
        const hasPins = Array.isArray(cfg.pinnedOutfitIds) && cfg.pinnedOutfitIds.length > 0;
        wornCard.classList.toggle('has-pins', hasPins);
      }
      const listEl = modal.querySelector('#fg_outfit_list');
      if (listEl) {
        listEl.innerHTML = '';
        if (outfits.length === 0) {
          listEl.innerHTML = '<div class="fg-muted">当前词库包未包含服装区数据，请到「⚙️ 词库设置」点击云端更新获取最新带服装区的版本。</div>';
        } else if (slice.length === 0) {
          listEl.innerHTML = '<div class="fg-muted">没有搜到匹配的专属服装，试试换个学校名、作品名或英文 tag。</div>';
        } else {
          const pinSet = new Set(cfg.pinnedOutfitIds || []);
          for (const idx of slice) {
            const o = outfits[idx];
            const oid = outfitIds[idx];
            const isPinned = pinSet.has(oid);
            const row = topDoc.createElement('div');
            row.className = `fg-coord-row fg-outfit-card${isPinned ? ' worn' : ''}`;
            const rawC = String(o[3] || '');
            const cachedO = rawC || (outfitContentCache.get(idx) || '');
            const topBar = topDoc.createElement('div');
            topBar.className = 'fg-oc-head';
            const titleDiv = topDoc.createElement('div');
            titleDiv.className = 'fg-oc-title';
            titleDiv.textContent = String(o[0] || '');
            const btnCol = topDoc.createElement('div');
            btnCol.className = 'fg-oc-acts';
            const actBtn = topDoc.createElement('button');
            actBtn.type = 'button';
            actBtn.className = `fg-btn sm ${isPinned ? 'green' : 'sec'}`;
            actBtn.textContent = isPinned ? '已穿' : '穿上';
            actBtn.addEventListener('click', () => {
              const prevOutfits = Array.isArray(cfg.pinnedOutfitIds) ? cfg.pinnedOutfitIds.slice() : [];
              if (pinSet.has(oid)) {
                cfg.pinnedOutfitIds = prevOutfits.filter((x) => x !== oid);
              } else {
                cfg.pinnedOutfitIds = [...prevOutfits, oid];
              }
              if (!saveCfg()) {
                cfg.pinnedOutfitIds = prevOutfits;
                showToast('本地存储空间已满，服装设置保存失败', true);
                return;
              }
              runSync(true, pinSet.has(oid) ? `脱下 ${o[0]}` : `穿上 ${o[0]}`);
              renderOutfitTab();
            });
            const detailBox = topDoc.createElement('div');
            detailBox.className = 'fg-kw-drawer';
            detailBox.style.cssText = 'display:none;flex:0 0 100%;width:100%;box-sizing:border-box;';
            let loadedOutfitTxt = cachedO;
            const extractOutfitTagsOnly = (txt) => {
              const mo = txt.match(/服装的tag是([^，,\n。]+)/);
              const md = txt.match(/服装细节tag是([^。\n]+)/);
              return Array.from(new Set([mo ? mo[1].trim() : (o[8] || ''), ...(md ? md[1].split(/[,，]+/).map((s) => s.trim()) : [])].filter(Boolean))).join(', ') || txt;
            };
            const ensureOutfitDetailLoaded = async () => {
              if (loadedOutfitTxt) return loadedOutfitTxt;
              dPre.textContent = '正在从本地冷块读取服装提示词...';
              const cmap = await fetchOutfitContentsByIndices([idx]);
              loadedOutfitTxt = cmap.get(idx) || '';
              dPre.textContent = loadedOutfitTxt || '（暂无服装提示词正文）';
              return loadedOutfitTxt;
            };
            const dActions = topDoc.createElement('div');
            dActions.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;';
            const cpTagBtn = topDoc.createElement('button');
            cpTagBtn.type = 'button';
            cpTagBtn.className = 'fg-btn sm sec';
            cpTagBtn.textContent = '复制英文tag';
            cpTagBtn.addEventListener('click', async () => {
              const txt = await ensureOutfitDetailLoaded();
              copyTextCompat(extractOutfitTagsOnly(txt), '已复制服装英文 tag');
            });
            const cpAllBtn = topDoc.createElement('button');
            cpAllBtn.type = 'button';
            cpAllBtn.className = 'fg-btn sm sec';
            cpAllBtn.textContent = '📋 复制完整提示词';
            cpAllBtn.addEventListener('click', async () => {
              const txt = await ensureOutfitDetailLoaded();
              copyTextCompat(txt, '已复制完整服装设定');
            });
            dActions.appendChild(cpTagBtn);
            dActions.appendChild(cpAllBtn);
            const dPre = topDoc.createElement('pre');
            dPre.style.userSelect = 'text';
            dPre.textContent = loadedOutfitTxt;
            detailBox.appendChild(dActions);
            detailBox.appendChild(dPre);

            const detBtn = topDoc.createElement('button');
            detBtn.type = 'button';
            detBtn.className = 'fg-btn sm sec';
            detBtn.textContent = '详情';
            detBtn.addEventListener('click', async () => {
              const show = detailBox.style.display === 'none';
              detailBox.style.display = show ? 'block' : 'none';
              detBtn.textContent = show ? '收起' : '详情';
              if (show && !loadedOutfitTxt) await ensureOutfitDetailLoaded();
            });
            btnCol.appendChild(actBtn);
            btnCol.appendChild(detBtn);
            topBar.appendChild(titleDiv);
            topBar.appendChild(btnCol);

            const metaBar = topDoc.createElement('div');
            metaBar.className = 'fg-oc-meta';
            const srcName = String(o[7] || o[5] || '').trim();
            if (srcName) {
              const srcTag = topDoc.createElement('span');
              srcTag.className = 'fg-oc-src';
              srcTag.textContent = srcName;
              metaBar.appendChild(srcTag);
            }
            const mOtag = cachedO ? cachedO.match(/服装的tag是([^，,\n。]+)/) : null;
            const mDet = cachedO ? cachedO.match(/服装细节tag是([^。\n]+)/) : null;
            const tagTxt = (mOtag ? mOtag[1].trim() : '') || o[8] || (mDet ? mDet[1] : '');
            if (tagTxt) {
              const pill = topDoc.createElement('span');
              pill.className = 'fg-otag-pill';
              pill.title = mDet ? mDet[1] : (o[8] || cachedO);
              pill.textContent = tagTxt;
              metaBar.appendChild(pill);
            }

            const keysArr = Array.isArray(o[1]) ? o[1] : [];
            const secArr = Array.isArray(o[2]) ? o[2] : [];
            const kwDiv = topDoc.createElement('div');
            kwDiv.className = 'fg-oc-kw fg-muted';
            const kwText = `触发词：${keysArr.join(' / ') || '无'}${secArr.length > 0 ? ` · 辅助：${secArr.slice(0, 3).join(' / ')}` : ''}`;
            kwDiv.textContent = kwText;
            kwDiv.title = kwText;

            row.appendChild(topBar);
            row.appendChild(metaBar);
            row.appendChild(kwDiv);
            row.appendChild(detailBox);
            listEl.appendChild(row);
          }
        }
      }
      const prevBtn = modal.querySelector('#fg_outfit_prev');
      const nextBtn = modal.querySelector('#fg_outfit_next');
      if (prevBtn) prevBtn.disabled = outfitPage <= 1;
      if (nextBtn) nextBtn.disabled = outfitPage >= totalPages;
    }

    modal.querySelector('#fg_outfit_enable')?.addEventListener('change', (e) => {
      cfg.enableOutfits = Boolean(e.target.checked);
      saveCfg();
      runSync(true, cfg.enableOutfits ? '启用服装区' : '关闭服装区');
    });
    modal.querySelector('#fg_outfit_auto')?.addEventListener('change', (e) => {
      cfg.outfitAutoTrigger = Boolean(e.target.checked);
      saveCfg();
      runSync(true, cfg.outfitAutoTrigger ? '开启服装正文自动触发' : '切回服装手动中转');
    });
    modal.querySelector('#fg_clear_outfit_pins')?.addEventListener('click', () => {
      cfg.pinnedOutfitIds = [];
      saveCfg();
      runSync(true, '清空服装区手动中转');
      renderOutfitTab();
    });
    const outfitSearchEl = modal.querySelector('#fg_outfit_search');
    if (outfitSearchEl) {
      let outfitComposing = false;
      const scheduleOutfitSearch = (delayMs = 120) => {
        clearTimeout(outfitSearchTimer);
        outfitSearchTimer = setTimeout(() => {
          outfitPage = 1;
          renderOutfitTab();
        }, delayMs);
      };
      outfitSearchEl.addEventListener('compositionstart', () => { outfitComposing = true; });
      outfitSearchEl.addEventListener('compositionend', () => { outfitComposing = false; scheduleOutfitSearch(80); });
      outfitSearchEl.addEventListener('input', (ev) => {
        if ((ev && ev.isComposing) || outfitComposing) return;
        scheduleOutfitSearch(120);
      });
    }
    modal.querySelector('#fg_outfit_prev')?.addEventListener('click', () => {
      if (outfitPage > 1) { outfitPage--; renderOutfitTab(); }
    });
    modal.querySelector('#fg_outfit_next')?.addEventListener('click', () => {
      outfitPage++; renderOutfitTab();
    });


    modal.querySelector('#fg_chatu8_diag_btn').addEventListener('click', async () => {
      const msgEl = modal.querySelector('#fg_import_msg');
      const ctx = stAdapter.getContext();
      const found = findChatu8Config(ctx);
      let realUids = [];
      try {
        const wb = await stAdapter.getWorldbook(RELAY_BOOK_NAME);
        realUids = (wb || []).slice(0, 6).map((e) => ({ uid: e.uid, en: e.enabled, n: (e.name || '').slice(0, 10) }));
      } catch (e) { realUids = [String(e)]; }

      const wbc = found && found.conf ? found.conf.worldBookConfig : null;
      const sampleWbSel = wbc && wbc.worldBookSelections ? JSON.stringify(wbc.worldBookSelections).slice(0, 220) : 'none';
      const sampleEntKeys = wbc && wbc.worldEntrySelections ? Object.keys(wbc.worldEntrySelections).slice(0, 6) : [];
      const relayEntVal = wbc && wbc.worldEntrySelections && wbc.worldEntrySelections[RELAY_BOOK_NAME]
        ? JSON.stringify(wbc.worldEntrySelections[RELAY_BOOK_NAME]).slice(0, 220)
        : 'none';
      const otherKeys = wbc ? Object.keys(wbc) : [];
      const summary = [
        `extKey=${found ? found.key : 'null'}`,
        `wbcKeys=${JSON.stringify(otherKeys)}`,
        `wbSel=${sampleWbSel}`,
        `entBooks=${JSON.stringify(sampleEntKeys)}`,
        `relayEnt=${relayEntVal}`,
        `realWB=${JSON.stringify(realUids)}`,
      ].join(' | ');
      if (msgEl) msgEl.textContent = summary;
      try {
        if (topWin.navigator && topWin.navigator.clipboard) {
          await topWin.navigator.clipboard.writeText(summary);
          showToast('已复制脱敏诊断结构');
        }
      } catch {}
    });

    modal.querySelector('#fg_health_btn').addEventListener('click', () => {
      const msgEl = modal.querySelector('#fg_import_msg');
      const dedupBtn = modal.querySelector('#fg_dedup_btn');
      if (records.length === 0) { msgEl.textContent = '词库为空，请先导入数据包。'; return; }
      const r = healthAuditRecords(records);
      msgEl.textContent = `词库体检完成：共 ${r.total.toLocaleString()} 条（唯一主键 ${r.unique.toLocaleString()}）· 重复 ${r.dupCount} 条 · 缺作品名 ${r.missingWork} · 空主词 ${r.emptyKeys} · 单字裸词 ${r.oneCharNaked} · Schema v${PACK_SCHEMA_VERSION}`;
      if (dedupBtn) dedupBtn.style.display = r.dupCount > 0 ? 'inline-block' : 'none';
    });

    modal.querySelector('#fg_dedup_btn').addEventListener('click', () => withImportLock(async () => {
      const msgEl = modal.querySelector('#fg_import_msg');
      try {
        const fullSnap = await getFullPackSnapshotAsync();
        const { removed, cleanPack } = deduplicateCurrentRecords(fullSnap.records, fullSnap.outfits);
        await savePackToDB(cleanPack);
        let backupSaved = false;
        try { await saveBackupToDB(fullSnap); backupSaved = true; } catch { hasBackup = false; }
        buildIndex(cleanPack);
        const snapNote = backupSaved ? '，已留存回滚快照' : '，⚠️回滚快照写入失败';
        msgEl.textContent = `🧹 去重完成：已清理 ${removed} 条重复（当前 ${records.length.toLocaleString()} 条唯一角色${snapNote}）`;
        modal.querySelector('#fg_dedup_btn').style.display = 'none';
        updatePanelUI();
        await runSync(true, '一键去重清理');
      } catch (err) {
        msgEl.textContent = `去重中止（已保护原词库）：${err && err.message ? err.message : String(err)}`;
      }
    }));

    modal.querySelector('#fg_rollback_btn').addEventListener('click', async () => {
      const msgEl = modal.querySelector('#fg_import_msg');
      try { await rollbackLastImport((t) => { msgEl.textContent = t; }); }
      catch (err) { msgEl.textContent = `回滚失败：${err && err.message ? err.message : String(err)}`; }
      finally { updatePanelUI(); }
    });

    const pauseH = () => { if (typeof CastingMatch !== 'undefined') CastingMatch.pauseHydration(1200); };
    modal.querySelector('.fg-body')?.addEventListener('scroll', pauseH, { passive: true });
    // 作品搜索、排序、分页与角色搜索（统一 180ms 防抖 + 中文输入法 IME 防误触）
    const bindDebouncedInput = (el, fn, getT, setT) => {
      if (!el) return;
      let composing = false;
      el.addEventListener('compositionstart', () => { composing = true; });
      el.addEventListener('compositionend', () => {
        composing = false; pauseH();
        if (getT()) clearTimeout(getT());
        setT(setTimeout(fn, 80));
      });
      el.addEventListener('input', () => {
        if (composing) return; pauseH();
        if (getT()) clearTimeout(getT());
        setT(setTimeout(fn, 180));
      });
    };

    bindDebouncedInput(
      modal.querySelector('#fg_work_search'),
      () => { workPage = 1; renderWorkChips(); },
      () => workSearchTimer,
      (t) => { workSearchTimer = t; }
    );
    bindDebouncedInput(
      modal.querySelector('#fg_char_search'),
      () => { charPage = 1; renderCharList(); },
      () => charSearchTimer,
      (t) => { charSearchTimer = t; }
    );
    bindDebouncedInput(
      modal.querySelector('#fg_blocked_search'),
      () => { updatePanelUI(); },
      () => blkSearchTimer,
      (t) => { blkSearchTimer = t; }
    );

    modal.querySelector('#fg_work_sort').addEventListener('change', (e) => { workSortMode = e.target.value; workPage = 1; renderWorkChips(); });
    modal.querySelector('#fg_work_region')?.addEventListener('change', (e) => {
      selectedRegion = e.target.value || 'all';
      selectedFranchiseId = '';
      workPage = 1;
      renderWorkChips(false);
    });
    modal.querySelector('#fg_work_era')?.addEventListener('change', (e) => {
      selectedEra = e.target.value || 'all';
      selectedFranchiseId = '';
      workPage = 1;
      renderWorkChips(false);
    });
    const onTraitFilterChange = async () => {
      selectedCharGender = modal.querySelector('#fg_char_gender')?.value || 'all';
      selectedCharHair = Number(modal.querySelector('#fg_char_hair')?.value) || 0;
      selectedCharEye = Number(modal.querySelector('#fg_char_eye')?.value) || 0;
      const hasAny = selectedCharGender !== 'all' || selectedCharHair !== 0 || selectedCharEye !== 0 || selectedCharMinPosts > 0 || selectedCharSort !== 'default';
      const rstBtn = modal.querySelector('#fg_char_trait_reset');
      if (rstBtn) rstBtn.style.display = hasAny ? 'inline-block' : 'none';
      charPage = 1;
      if (hasAny && !traitsHydrated) {
        const box = modal.querySelector('#fg_char_list');
        if (box) box.innerHTML = '<div class="fg-muted">正在从本地分片加载外貌特征索引（首次约 0.2 秒）...</div>';
        await hydrateTraitsFromChunksIfNeeded();
      }
      renderCharList();
    };
    modal.querySelector('#fg_char_gender')?.addEventListener('change', onTraitFilterChange);
    modal.querySelector('#fg_char_hair')?.addEventListener('change', onTraitFilterChange);
    modal.querySelector('#fg_char_eye')?.addEventListener('change', onTraitFilterChange);
    modal.querySelector('#fg_char_sort')?.addEventListener('change', (e) => {
      selectedCharSort = e.target.value || 'default';
      charPage = 1;
      onTraitFilterChange();
    });
    modal.querySelector('#fg_char_heat_preset')?.addEventListener('change', (e) => {
      const v = Math.max(0, parseInt(e.target.value, 10) || 0);
      selectedCharMinPosts = v;
      const inp = modal.querySelector('#fg_char_min_posts');
      if (inp) inp.value = v > 0 ? String(v) : '';
      charPage = 1;
      onTraitFilterChange();
    });
    modal.querySelector('#fg_char_min_posts')?.addEventListener('input', (e) => {
      const v = Math.max(0, parseInt(e.target.value, 10) || 0);
      selectedCharMinPosts = v;
      const pre = modal.querySelector('#fg_char_heat_preset');
      if (pre) pre.value = ['0','5','20','100','1000'].includes(String(v)) ? String(v) : '0';
      charPage = 1;
      onTraitFilterChange();
    });
    modal.querySelector('#fg_char_trait_reset')?.addEventListener('click', () => {
      selectedCharSort = 'default';
      selectedCharMinPosts = 0;
      const sEl = modal.querySelector('#fg_char_sort'); if (sEl) sEl.value = 'default';
      const pEl = modal.querySelector('#fg_char_heat_preset'); if (pEl) pEl.value = '0';
      const mEl = modal.querySelector('#fg_char_min_posts'); if (mEl) mEl.value = '';
      const gEl = modal.querySelector('#fg_char_gender'); if (gEl) gEl.value = 'all';
      const hEl = modal.querySelector('#fg_char_hair'); if (hEl) hEl.value = '0';
      const eEl = modal.querySelector('#fg_char_eye'); if (eEl) eEl.value = '0';
      onTraitFilterChange();
    });
    modal.querySelector('#fg_franchise_back')?.addEventListener('click', () => {
      selectedFranchiseId = '';
      workPage = 1;
      renderWorkChips(false);
    });
    modal.querySelector('#fg_work_prev').addEventListener('click', () => { if (workPage > 1) { workPage--; renderWorkChips(true); } });
    modal.querySelector('#fg_work_next').addEventListener('click', () => { workPage++; renderWorkChips(true); });
    modal.querySelector('#fg_fold_skins_btn')?.addEventListener('click', () => {
      foldSkinsMode = !foldSkinsMode;
      expandedPersonaKeys.clear();
      charPage = 1;
      renderCharList();
    });
    modal.querySelector('#fg_taxonomy_bar')?.addEventListener('click', (ev) => {
      const dimBtn = ev.target && ev.target.closest ? ev.target.closest('button[data-tax-dim]') : null;
      if (dimBtn) {
        selectedFacetIdx = Number(dimBtn.getAttribute('data-tax-dim')) || 0;
        selectedFacetGroup = 'all';
        charPage = 1;
        renderCharList();
        return;
      }
      const pill = ev.target && ev.target.closest ? ev.target.closest('button[data-tax-group]') : null;
      if (pill) {
        selectedFacetGroup = pill.getAttribute('data-tax-group') || 'all';
        charPage = 1;
        renderCharList();
      }
    });
    modal.querySelector('#fg_char_search_btn').addEventListener('click', () => { charPage = 1; renderCharList(); });
    modal.querySelector('#fg_char_search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { charPage = 1; renderCharList(); } });
    modal.querySelector('#fg_char_prev').addEventListener('click', () => { if (charPage > 1) { charPage--; renderCharList(); } });
    modal.querySelector('#fg_char_next').addEventListener('click', () => { charPage++; renderCharList(); });
    modal.querySelector('#fg_clear_blocks_card').addEventListener('click', () => {
      if (cfg.blockedIds.length > 0) snapshotBatchUndo(`恢复全部屏蔽(${cfg.blockedIds.length}人)`);
      cfg.blockedIds = [];
      blockedBatchMode = false;
      blockedSelIds.clear();
      saveCfg();
      runSync(true, '恢复全部屏蔽');
    });

    // 批量撤销
    modal.querySelector('#fg_batch_undo_btn').addEventListener('click', () => {
      if (!lastBatchUndo) return;
      const snap = lastBatchUndo;
      lastBatchUndo = null;
      cfg.pinnedIds = [...snap.pinnedIds];
      cfg.blockedIds = [...snap.blockedIds];
      activeSelIds.clear();
      blockedSelIds.clear();
      saveCfg();
      runSync(true, `撤销：${snap.desc}`);
      showToast(`↩ 已撤销：${snap.desc}`);
    });

    // 绿灯命中区批量管理
    modal.querySelector('#fg_active_batch_btn').addEventListener('click', () => {
      activeBatchMode = !activeBatchMode;
      activeSelIds.clear();
      const ad = modal.querySelector('#fg_active_detail');
      if (ad) { ad.style.display = 'none'; ad.removeAttribute('data-idx'); }
      updatePanelUI();
    });
    modal.querySelector('#fg_active_batch_done').addEventListener('click', () => {
      activeBatchMode = false;
      activeSelIds.clear();
      updatePanelUI();
    });
    modal.querySelector('#fg_active_sel_all').addEventListener('click', () => {
      const allCids = lastMatched.map((m) => m.cid || recordIds[m.idx]).filter(Boolean);
      const allSelected = allCids.length > 0 && allCids.every((c) => activeSelIds.has(c));
      if (allSelected) activeSelIds.clear();
      else allCids.forEach((c) => activeSelIds.add(c));
      updatePanelUI();
    });
    modal.querySelector('#fg_active_blk_sel').addEventListener('click', () => {
      if (activeSelIds.size === 0) return;
      const targets = lastMatched.filter((m) => activeSelIds.has(m.cid || recordIds[m.idx]));
      if (targets.length === 0) return;
      snapshotBatchUndo(`批量屏蔽/移出 ${targets.length} 人`);
      let blkAdded = 0;
      let pinRemoved = 0;
      for (const item of targets) {
        const cid = item.cid || recordIds[item.idx];
        if (!cid) continue;
        if (item.pinned) {
          cfg.pinnedIds = cfg.pinnedIds.filter((x) => x !== cid);
          pinRemoved++;
        } else {
          if (!cfg.blockedIds.includes(cid)) cfg.blockedIds.push(cid);
          blkAdded++;
        }
      }
      activeSelIds.clear();
      activeBatchMode = false;
      saveCfg();
      runSync(true, `批量屏蔽 ${blkAdded} 人${pinRemoved ? ` / 移出手动 ${pinRemoved} 人` : ''}`);
    });
    modal.querySelector('#fg_active_keep_sel').addEventListener('click', () => {
      const keepSet = new Set(activeSelIds);
      const toDrop = lastMatched.filter((m) => !keepSet.has(m.cid || recordIds[m.idx]));
      if (keepSet.size === 0 || toDrop.length === 0) return;
      snapshotBatchUndo(`只留 ${keepSet.size} 人（屏蔽其余 ${toDrop.length} 人）`);
      for (const item of toDrop) {
        const cid = item.cid || recordIds[item.idx];
        if (!cid) continue;
        if (item.pinned) {
          cfg.pinnedIds = cfg.pinnedIds.filter((x) => x !== cid);
        } else if (!cfg.blockedIds.includes(cid)) {
          cfg.blockedIds.push(cid);
        }
      }
      activeSelIds.clear();
      activeBatchMode = false;
      saveCfg();
      runSync(true, `只留 ${keepSet.size} 人，批量屏蔽 ${toDrop.length} 人`);
    });

    // 屏蔽名单区批量恢复 + 本楼命中一键恢复/选中
    modal.querySelector('#fg_blk_batch_btn').addEventListener('click', () => {
      blockedBatchMode = !blockedBatchMode;
      blockedSelIds.clear();
      updatePanelUI();
    });
    modal.querySelector('#fg_blk_batch_done').addEventListener('click', () => {
      blockedBatchMode = false;
      blockedSelIds.clear();
      updatePanelUI();
    });
    modal.querySelector('#fg_blk_floor_btn').addEventListener('click', () => {
      const floorCids = lastBlockedFloorHits.map((h) => h.cid).filter((c) => cfg.blockedIds.includes(c));
      if (floorCids.length === 0) return;
      if (blockedBatchMode) {
        floorCids.forEach((c) => blockedSelIds.add(c));
        updatePanelUI();
        return;
      }
      snapshotBatchUndo(`恢复本楼命中 ${floorCids.length} 人`);
      const fSet = new Set(floorCids);
      cfg.blockedIds = cfg.blockedIds.filter((x) => !fSet.has(x));
      floorCids.forEach((c) => blockedSelIds.delete(c));
      saveCfg();
      runSync(true, `恢复本楼命中 ${floorCids.length} 人`);
    });
    modal.querySelector('#fg_blk_sel_floor').addEventListener('click', () => {
      const floorCids = lastBlockedFloorHits.map((h) => h.cid).filter((c) => cfg.blockedIds.includes(c));
      if (floorCids.length === 0) return;
      const allSel = floorCids.every((c) => blockedSelIds.has(c));
      if (allSel) floorCids.forEach((c) => blockedSelIds.delete(c));
      else floorCids.forEach((c) => blockedSelIds.add(c));
      updatePanelUI();
    });
    modal.querySelector('#fg_blk_sel_vis').addEventListener('click', () => {
      const visAttr = modal.querySelector('#fg_blk_sel_vis').getAttribute('data-vis-ids') || '';
      const visIds = visAttr ? visAttr.split('\n').filter(Boolean) : [];
      if (visIds.length === 0) return;
      const allSel = visIds.every((c) => blockedSelIds.has(c));
      if (allSel) visIds.forEach((c) => blockedSelIds.delete(c));
      else visIds.forEach((c) => blockedSelIds.add(c));
      updatePanelUI();
    });
    modal.querySelector('#fg_blk_restore_sel').addEventListener('click', () => {
      const toRestore = cfg.blockedIds.filter((c) => blockedSelIds.has(c));
      if (toRestore.length === 0) return;
      snapshotBatchUndo(`批量恢复 ${toRestore.length} 人`);
      const rSet = new Set(toRestore);
      cfg.blockedIds = cfg.blockedIds.filter((c) => !rSet.has(c));
      blockedSelIds.clear();
      if (cfg.blockedIds.length === 0) blockedBatchMode = false;
      saveCfg();
      runSync(true, `批量恢复 ${toRestore.length} 人`);
    });

    modal.querySelector('#fg_scope_clear').addEventListener('click', () => {
      cfg.scopeWorks = [];
      saveCfg();
      runSync(true, '恢复全库扫描');
      renderWorkChips();
      renderCharList();
    });

    modal.querySelector('#fg_toggle_scope_btn').addEventListener('click', () => {
      if (!selectedWorkTag) return;
      if (cfg.scopeWorks.includes(selectedWorkTag)) {
        cfg.scopeWorks = cfg.scopeWorks.filter((w) => w !== selectedWorkTag);
      } else {
        cfg.scopeWorks = [...cfg.scopeWorks, selectedWorkTag];
      }
      saveCfg();
      runSync(true, '变更仅扫作品列表');
      renderWorkChips();
      renderCharList();
    });

    const setWorksSheet = (open) => {
      const sb = modal.querySelector('#fg_works_sidebar');
      const bd = modal.querySelector('#fg_works_sheet_backdrop');
      if (sb) sb.classList.toggle('sheet-open', Boolean(open));
      if (bd) bd.classList.toggle('sheet-open', Boolean(open));
      if (open) OverlayStack.push('works-sheet', () => setWorksSheet(false), () => Boolean(sb && sb.classList.contains('sheet-open')));
      else OverlayStack.remove('works-sheet');
    };
    modal.querySelector('#fg_work_filter_toggle')?.addEventListener('click', () => {
      const sb = modal.querySelector('#fg_works_sidebar');
      setWorksSheet(!(sb && sb.classList.contains('sheet-open')));
    });
    modal.querySelector('#fg_works_sheet_close')?.addEventListener('click', () => setWorksSheet(false));
    bindBottomSheetSwipeDismiss(modal.querySelector('#fg_works_sidebar'), () => setWorksSheet(false));
    modal.querySelectorAll('.fg-wv-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.wv === 'series' ? 'series' : 'standalone';
        if (workSeriesTab === nextMode && !selectedFranchiseId) return;
        workSeriesTab = nextMode;
        selectedFranchiseId = '';
        workPage = 1;
        // 若搜索框有字，点分栏时清空搜索以便直达目标分栏
        const sInp = modal.querySelector('#fg_work_search');
        if (sInp && sInp.value.trim()) sInp.value = '';
        renderWorkChips(false);
      });
    });
    modal.querySelector('#fg_works_sheet_backdrop')?.addEventListener('click', () => setWorksSheet(false));

    const setOutfitsSheet = (open) => {
      const sb = modal.querySelector('#fg_outfits_sidebar');
      const bd = modal.querySelector('#fg_outfits_sheet_backdrop');
      if (sb) sb.classList.toggle('sheet-open', Boolean(open));
      if (bd) bd.classList.toggle('sheet-open', Boolean(open));
      if (open) OverlayStack.push('outfits-sheet', () => setOutfitsSheet(false), () => Boolean(sb && sb.classList.contains('sheet-open')));
      else OverlayStack.remove('outfits-sheet');
    };
    modal.querySelector('#fg_outfit_filter_btn')?.addEventListener('click', () => {
      const sb = modal.querySelector('#fg_outfits_sidebar');
      setOutfitsSheet(!(sb && sb.classList.contains('sheet-open')));
    });
    modal.querySelector('#fg_outfits_sheet_close')?.addEventListener('click', () => setOutfitsSheet(false));
    bindBottomSheetSwipeDismiss(modal.querySelector('#fg_outfits_sidebar'), () => setOutfitsSheet(false));
    modal.querySelector('#fg_outfits_sheet_backdrop')?.addEventListener('click', () => setOutfitsSheet(false));

    modal.querySelector('#fg_outfit_worn_toggle')?.addEventListener('click', () => {
      const card = modal.querySelector('#fg_outfit_worn_card');
      const btn = modal.querySelector('#fg_outfit_worn_toggle');
      if (!card) return;
      const exp = card.classList.toggle('is-expanded');
      if (btn) btn.textContent = exp ? '收起 ▴' : '管理 ▾';
    });
    modal.querySelector('#fg_work_scope_batch_btn')?.addEventListener('click', () => {
      workScopeBatchMode = !workScopeBatchMode;
      if (!workScopeBatchMode) workScopeSelTags.clear();
      renderWorkChips(false);
    });
    modal.querySelector('#fg_ws_sel_page')?.addEventListener('click', () => {
      for (const item of lastDisplayedWorkItems) {
        if (item.type === 'franchise' && item.g && Array.isArray(item.g.works)) {
          for (const w of item.g.works) workScopeSelTags.add(w.wtag);
        } else if (item.w && item.w.wtag) {
          workScopeSelTags.add(item.w.wtag);
        }
      }
      renderWorkChips(false);
    });
    modal.querySelector('#fg_ws_clear_sel')?.addEventListener('click', () => {
      workScopeSelTags.clear();
      renderWorkChips(false);
    });
    modal.querySelector('#fg_ws_add_scope')?.addEventListener('click', () => {
      const picked = Array.from(workScopeSelTags);
      if (!picked.length) return;
      const merged = Array.from(new Set([...cfg.scopeWorks, ...picked]));
      cfg.scopeWorks = merged;
      workScopeSelTags.clear();
      saveCfg();
      runSync(true, `批量加入仅扫 ${picked.length} 部作品`);
      showToast(`🎯 已将 ${picked.length} 部作品加入仅扫列表（当前共 ${merged.length} 部）`);
      updatePanelUI();
      renderWorkChips(false);
      renderCharList();
    });
    modal.querySelector('#fg_ws_set_scope')?.addEventListener('click', () => {
      const picked = Array.from(workScopeSelTags);
      if (!picked.length) return;
      cfg.scopeWorks = picked.slice();
      workScopeSelTags.clear();
      saveCfg();
      runSync(true, `仅扫所选 ${picked.length} 部作品`);
      showToast(`🎯 已设定仅扫这 ${picked.length} 部作品`);
      updatePanelUI();
      renderWorkChips(false);
      renderCharList();
    });
    modal.querySelector('#fg_ws_rm_scope')?.addEventListener('click', () => {
      const picked = new Set(workScopeSelTags);
      if (!picked.size) return;
      const before = cfg.scopeWorks.length;
      cfg.scopeWorks = cfg.scopeWorks.filter((w) => !picked.has(w));
      const removed = before - cfg.scopeWorks.length;
      workScopeSelTags.clear();
      saveCfg();
      runSync(true, `批量移出仅扫 ${removed} 部作品`);
      showToast(removed > 0 ? `已从仅扫列表移出 ${removed} 部作品（剩余 ${cfg.scopeWorks.length} 部）` : '所选作品不在当前仅扫列表中');
      updatePanelUI();
      renderWorkChips(false);
      renderCharList();
    });

    // 设置项
    modal.querySelector('#fg_float_mode').addEventListener('change', (e) => {
      cfg.floatMode = e.target.value; saveCfg(); updatePanelUI();
    });
    modal.querySelector('#fg_remember_tab').addEventListener('change', (e) => {
      cfg.rememberLastTab = e.target.checked;
      cfg.lastActiveTab = cfg.rememberLastTab ? activeTab : 'status';
      saveCfg();
    });
    modal.querySelector('#fg_theme_sel').addEventListener('change', (e) => {
      cfg.theme = e.target.value === 'dark' ? 'dark' : 'light'; saveCfg(); updatePanelUI();
    });
    for (const btn of modal.querySelectorAll('[data-power-style-opt]')) {
      btn.addEventListener('click', () => {
        cfg.powerToggleStyle = btn.dataset.powerStyleOpt === 'dot' ? 'dot' : 'pill';
        saveCfg();
        updateAtlasAppearance(modal);
      });
    }
    modal.querySelector('#fg_font_scale').addEventListener('change', (e) => {
      const raw = e.target.value;
      if (raw === 'auto') {
        cfg.fontScale = 'auto';
      } else {
        const v = Number(raw);
        cfg.fontScale = [0.9, 1, 1.12, 1.25].includes(v) ? v : 'auto';
      }
      saveCfg();
      updatePanelUI();
    });
    modal.querySelector('#fg_role').addEventListener('change', (e) => {
      cfg.scanRole = e.target.value === 'all' ? 'all' : 'assistant'; saveCfg(); runSync(true, '切换扫描对象');
    });
    modal.querySelector('#fg_depth').addEventListener('change', (e) => {
      cfg.scanDepth = clampInt(e.target.value, 1, 5, 1); saveCfg(); runSync(true, '修改扫描楼层');
    });
    modal.querySelector('#fg_max').addEventListener('change', (e) => {
      const maxStr = String(e.target.value ?? '').trim(); const rawMax = maxStr === '' ? NaN : Math.floor(Number(maxStr)); cfg.maxEntries = (Number.isFinite(rawMax) && rawMax >= 0) ? rawMax : 12; e.target.value = String(cfg.maxEntries); saveCfg(); runSync(true, '修改上限');
    });
    modal.querySelector('#fg_enabled').addEventListener('change', (e) => {
      cfg.enabled = e.target.checked; saveCfg(); runSync(true, '切换自动开关');
    });
    modal.querySelector('#fg_send_chars')?.addEventListener('change', (e) => {
      cfg.sendChars = e.target.checked; saveCfg(); runSync(true, cfg.sendChars ? '开启角色发送' : '关闭角色发送');
    });
    modal.querySelector('#fg_auto_select').addEventListener('change', (e) => {
      cfg.autoSelectBook = e.target.checked; saveCfg(); runSync(true, '切换智绘姬联动');
    });
    modal.querySelector('#fg_chatu8_regex').addEventListener('change', (e) => {
      cfg.useChatu8Regex = e.target.checked; saveCfg(); if (cfg.useChatu8Regex) resetChatu8RegexCircuit(); runSync(true, '切换智绘姬正则');
    });
    modal.querySelector('#fg_chatu8_full_reply')?.addEventListener('change', (e) => {
      if (typeof setChatu8FullReplyViewerEnabled === 'function') setChatu8FullReplyViewerEnabled(e.target.checked);
    });
    modal.querySelector('#fg_fix_nai_text')?.addEventListener('change', (e) => {
      cfg.fixNaiTextNewlines = e.target.checked; saveCfg();
    });
    modal.querySelector('#fg_enable_sns_replies')?.addEventListener('change', (e) => Chatu8SnsRuntime.setEnabled(e.target.checked));
    modal.querySelector('#fg_folio_auto_velvet')?.addEventListener('change', (e) => {
      cfg.folioAutoVelvet = e.target.checked; saveCfg();
    });
    modal.querySelector('#fg_open_wardrobe_crew')?.addEventListener('click', () => {
      if (typeof WardrobeUI !== 'undefined') WardrobeUI.openCrewDrawer();
    });
    modal.querySelector('#fg_open_bound_album')?.addEventListener('click', () => {
      if (typeof Chatu8FolioRuntime !== 'undefined') Chatu8FolioRuntime.openBoundAlbumModal();
    });
    modal.querySelector('#fg_clear_sns_cache_btn')?.addEventListener('click', () => Chatu8SnsRuntime.clearCacheWithToast());
    modal.querySelector('#fg_clean_text').addEventListener('change', (e) => {
      cfg.cleanText = e.target.checked; saveCfg(); runSync(true, '切换文本清洗');
    });
    modal.querySelector('#fg_skin_filter').addEventListener('change', (e) => {
      cfg.smartSkinFilter = e.target.checked; saveCfg(); runSync(true, '切换皮肤防刷屏');
    });
    modal.querySelector('#fg_scope_single')?.addEventListener('change', (e) => {
      cfg.scopeSingleTrigger = e.target.checked; saveCfg(); runSync(true, cfg.scopeSingleTrigger ? '开启仅扫免AND单名直触' : '关闭仅扫免AND恢复严格校验');
    });
    modal.querySelector('#fg_scope_mode')?.addEventListener('change', (e) => {
      cfg.scopeMode = e.target.value === 'home_plus_all' ? 'home_plus_all' : 'only';
      saveCfg();
      runSync(true, cfg.scopeMode === 'home_plus_all' ? '切换为主场单触+全库客串' : '切换为纯仅扫所选作品');
    });
    modal.querySelector('#fg_skip_greeting').addEventListener('change', (e) => {
      cfg.skipGreeting = e.target.checked; saveCfg(); runSync(true, '切换跳过开场白');
    });
    modal.querySelector('#fg_toast_toggle').addEventListener('change', (e) => {
      cfg.showToast = e.target.checked; saveCfg();
    });
    modal.querySelector('#fg_active_to_moyutai')?.addEventListener('click', async () => {
      if (typeof moyutaiSyncFromAtlas === 'function') {
        await moyutaiSyncFromAtlas();
      }
      const tabBtn = topDoc.querySelector(`#${MODAL_ID} .fg-tab[data-tab="moyutai"]`);
      if (tabBtn) tabBtn.click();
    });
    modal.querySelector('#fg_clear_pins').addEventListener('click', () => {
      if (!topWin.confirm(`清空手动加入的 ${cfg.pinnedIds.length} 位角色和 ${cfg.pinnedOutfitIds.length} 件服装？自动命中不受影响。`)) return;
      cfg.pinnedIds = []; cfg.pinnedOutfitIds = []; saveCfg(); runSync(true, '清空手动');
    });

    modal.querySelector('#fg_baibai_refresh')?.addEventListener('click', () => {
      updatePanelUI(true);
    });
    modal.querySelector('#fg_baibai_enable_wb')?.addEventListener('click', async () => {
      if (!hasWrittenRelayThisSession) {
        try { await runSync(true, '初始化柏宝绘中转世界书'); } catch (_) {}
      }
      const res = await ensureRelayWorldbookGlobalActive();
      if (res && res.ok) {
        showToast(res.changed ? `✅ 已将 ${RELAY_BOOK_NAME} 启用到酒馆全局世界书` : `✅ ${RELAY_BOOK_NAME} 已处于启用状态`);
        renderBaiBaiPanel(modal);
      } else {
        showToast('自动绑定失败，请在酒馆世界书面板手动勾选启用', true);
      }
    });
    modal.querySelector('#fg_baibai_unbind_wb')?.addEventListener('click', async () => {
      const res = await unbindRelayWorldbookGlobal();
      if (res && res.ok) {
        showToast(res.changed ? `✅ 已从酒馆全局世界书移除 ${RELAY_BOOK_NAME}（主聊 +0 Token）` : '当前未挂载到全局世界书');
        renderBaiBaiPanel(modal);
      } else {
        showToast('自动解绑失败，请在酒馆世界书面板手动取消勾选', true);
      }
    });
    modal.querySelector('#fg_baibai_copy_macro')?.addEventListener('click', async () => {
      const m = `{{outlet::${RELAY_OUTLET_NAME}}}`;
      let ok = false;
      try { await topWin?.navigator?.clipboard?.writeText?.(m); ok = true; } catch (_) {}
      if (!ok) {
        try {
          const ta = topDoc.createElement('textarea');
          ta.value = m; ta.style.cssText = 'position:fixed;opacity:0';
          topDoc.body.appendChild(ta); ta.select(); ok = Boolean(topDoc.execCommand?.('copy')); ta.remove();
        } catch (_) {}
      }
      showToast(ok ? `✅ 已复制 ${m}，贴进柏宝绘生图预设即可 0 Token 生效` : `请手动复制：${m}`, !ok);
    });
    modal.querySelector('#fg_baibai_relay_mode')?.addEventListener('change', async (e) => {
      const v = String(e.target?.value || 'off');
      cfg.baibaiRelayMode = ['off', 'outlet', 'inject'].includes(v) ? v : 'off';
      saveCfg();
      if (cfg.baibaiRelayMode === 'off') {
        try { await unbindRelayWorldbookGlobal(); } catch (_) {}
        await runSync(true, '关闭柏宝绘挂载');
        showToast('已关闭自动挂载并解绑全局世界书（主聊 +0 Token）');
      } else {
        await runSync(true, cfg.baibaiRelayMode === 'outlet' ? '切换柏宝绘零消耗模式' : '切换柏宝绘传统注入');
        showToast(cfg.baibaiRelayMode === 'outlet' ? '已开启柏宝绘零消耗模式（主聊 +0 Token）' : '已切换传统注入模式（正文 AI 可见）');
      }
      renderBaiBaiPanel(modal);
    });
    modal.querySelector('#fg_baibai_const_entries')?.addEventListener('change', (e) => {
      cfg.baibaiConstantEntries = Boolean(e.target && e.target.checked);
      saveCfg();
      runSync(true, cfg.baibaiConstantEntries ? '柏宝绘切换蓝灯防漏发' : '柏宝绘切换绿灯触发');
    });
    try { delete topWin.__fgBaiBaiReadyBound; } catch (_) {}
    {
      const onBbReady = () => {
        if (isDestroyed) return;
        try { updatePanelUI(true); } catch (_) {}
        try {
          if (typeof getEffectiveBaiBaiRelayMode === 'function' && getEffectiveBaiBaiRelayMode() !== 'off' && cfg.enabled && cfg.autoSelectBook && typeof inspectRelayWorldbookActivation === 'function') {
            const act = inspectRelayWorldbookActivation(stAdapter.getContext());
            if (!act.active && act.canBindGlobal) scheduleSync(0, '柏宝绘就绪同步');
          }
        } catch (_) {}
      };
      const onBbChanged = () => {
        if (isDestroyed || activeTab !== 'baibai') return;
        try { renderBaiBaiPanel(modal); } catch (_) {}
      };
      try {
        topWin.addEventListener('st-baibai-image:ready', onBbReady, getLifecycleOpts());
        topWin.addEventListener('st-baibai-image:changed', onBbChanged, getLifecycleOpts());
        topWin.addEventListener('st-baibai-exclude-settings:changed', onBbChanged, getLifecycleOpts());
      } catch (_) {}
      try {
        if (window !== topWin) {
          window.addEventListener('st-baibai-image:ready', onBbReady, getLifecycleOpts());
          window.addEventListener('st-baibai-image:changed', onBbChanged, getLifecycleOpts());
          window.addEventListener('st-baibai-exclude-settings:changed', onBbChanged, getLifecycleOpts());
        }
      } catch (_) {}
    }

    modal.querySelector('#fg_test_run').addEventListener('click', async () => {
      const raw = modal.querySelector('#fg_test_input').value || '';
      const statEl = modal.querySelector('#fg_test_stat');
      const outEl = modal.querySelector('#fg_test_out');
      if (records.length === 0) { statEl.textContent = '请先导入数据包'; return; }
      const t0 = Date.now();
      resetChatu8RegexCircuit();
      const rxRes = await cleanViaChatu8Regex(raw);
      const cleaned = cfg.cleanText ? cleanTavernText(rxRes.text) : rxRes.text;
      const rxTag = rxRes.used ? (cfg.cleanText ? '智绘姬正则+本地' : '智绘姬正则') : (cfg.cleanText ? '本地清洗' : '原文');
      const hits = scanTextForMatches(cleaned);
      const scopeModeDesc = cfg.scopeWorks.length > 0
        ? `${cfg.scopeMode === 'home_plus_all' ? '主场+全库客串' : '纯仅扫'}(${cfg.scopeWorks.length}部·${cfg.scopeSingleTrigger !== false ? '单名直触' : '严格AND'})`
        : '全库扫描';
      statEl.textContent = `耗时 ${Date.now() - t0}ms (${rxTag} · ${scopeModeDesc}) · 清洗后 ${cleaned.length} 字 · 命中 ${hits.length} 人`;
      outEl.style.display = 'block';
      const hitLine = hits.length > 0
        ? hits.slice(0, 15).map((h) => {
            const ti = describeCharTriggerInfo(h.idx);
            const secStr = ti && ti.sec.length > 0 ? ` | 辅助:${ti.sec.slice(0, 4).join('/')}` : ' | 无辅助词限制';
            const modeTag = h.viaScopeAlias
              ? (cfg.scopeMode === 'home_plus_all' ? ' [🏠主场限定简称]' : ' [🎯仅扫限定简称]')
              : h.viaScopeSingle
                ? (cfg.scopeMode === 'home_plus_all' ? ' [🏠主场单名直触]' : ' [🎯仅扫单名直触]')
              : (cfg.scopeWorks.length > 0 && cfg.scopeMode === 'home_plus_all' && !h.inScope ? ' [🌐全库客串原规则]' : (ti && ti.directPassKeys.length > 0 ? ' [全名直通]' : ''));
            return `${h.name}${modeTag}\n  本次命中: ${h.matchedKeys.join(' / ')}\n  全部触发词: ${ti ? ti.keys.join(' / ') : ''}${secStr}`;
          }).join('\n')
        : '（未命中）';
      outEl.textContent = `【命中结果】\n${hitLine}\n\n【清洗后正文】\n${cleaned}`;
    });

    
    let cachedTotalDomNodes = -1;
    let cachedModalDomNodes = -1;
    const buildPerfReport = (refreshDom = true) => {
      const mem = (topWin.performance && topWin.performance.memory)
        ? `${(topWin.performance.memory.usedJSHeapSize / 1048576).toFixed(1)}MB / ${(topWin.performance.memory.totalJSHeapSize / 1048576).toFixed(1)}MB`
        : '浏览器未开放 memory API';
      if (refreshDom || cachedTotalDomNodes < 0) {
        cachedTotalDomNodes = topDoc.getElementsByTagName('*').length;
        cachedModalDomNodes = modal.getElementsByTagName('*').length;
      }
      const domNodes = cachedTotalDomNodes;
      const modalNodes = cachedModalDomNodes;
      const ua = (navigator.userAgent || '').slice(0, 90);
      return [
        `【同人图鉴 ${SCRIPT_VERSION} 性能诊断报告】`,
        `词库规模：${records.length} 人 / ${workCatalog.length} 作品 / ${outfits.length} 服装`,
        `隔离模式：${isHotSplitMode ? '冷热分离(角色' + (isOutfitHotSplitMode ? '+服装' : '') + 'IDB分片)' : '兼容模式'} + ${scanWorkerReady ? 'Web Worker(' + (perfStats.workerMode || '就绪') + (perfStats.workerInitMs ? ' ' + perfStats.workerInitMs + 'ms' : '') + ')' : '主线程兜底'}（正文缓存 ${contentCache.size} 条）`,
        `设备环境：${topWin.innerWidth}x${topWin.innerHeight} dpr=${topWin.devicePixelRatio || 1} | TT酒馆=${isTauriTavern}`,
        `页面总DOM节点：${domNodes}（图鉴面板仅占 ${modalNodes}）`,
        `JS 堆内存：${mem}`,
        `1) 启动 IndexedDB 读取：${perfStats.idbLoadMs} ms${perfStats.idbReadMs || perfStats.idbParseMs ? `（IO ${perfStats.idbReadMs}ms + 解析 ${perfStats.idbParseMs}ms）` : ''}`,
        `2) 索引构建 buildIndex：${perfStats.buildIndexMs} ms（${perfStats.buildPhases || '-'}）`,
        `3) 角色搜索表懒构建：${perfStats.haystackMs} ms（${searchHaystackBuilt ? '已构建' : '尚未触发'}）`,
        `4) 作品页全绘 / 翻页 / 角色页：${perfStats.lastWorkRenderMs} ms / ${perfStats.lastWorkPageMs} ms / ${perfStats.lastCharRenderMs} ms`,
        `5) 正文扫描 scanText：${perfStats.lastScanMs} ms（候选 ${perfStats.lastScanCandidates} 人）`,
        `6) 实时帧率 FPS：${perfStats.fpsNow || '-'} fps（最低 ${perfStats.fpsMin < 999 ? perfStats.fpsMin : '-'} | 最大单帧 ${perfStats.maxFrameMs.toFixed(1)} ms | >16.7ms掉帧 ${perfStats.drop16} | >33ms卡顿 ${perfStats.drop33} | LongTask ${perfStats.longTasks}）`,
        `UA：${ua}`,
      ].join('\n');
    };
    const updatePerfHud = () => {
      const hud = modal.querySelector('#fg_perf_hud');
      if (!hud) return;
      if (!perfStats.fpsActive) { hud.style.display = 'none'; return; }
      hud.style.display = 'block';
      hud.textContent = `⚡ ${perfStats.fpsNow || '-'}fps · 作品${perfStats.lastWorkPageMs || perfStats.lastWorkRenderMs}ms · 角色${perfStats.lastCharRenderMs}ms · 扫描${perfStats.lastScanMs}ms`;
    };
    const updatePerfOut = (refreshDom = true) => {
      const out = modal.querySelector('#fg_perf_out');
      if (out) out.textContent = buildPerfReport(refreshDom);
      updatePerfHud();
    };
    const fpsBtn = modal.querySelector('#fg_perf_fps_btn');
    if (fpsBtn) {
      fpsBtn.addEventListener('click', () => {
        if (perfStats.fpsActive) {
          perfStats.fpsActive = false;
          if (perfStats.fpsRafId) (topWin.cancelAnimationFrame || cancelAnimationFrame)(perfStats.fpsRafId);
          perfStats.fpsRafId = 0;
          fpsBtn.textContent = '开启实时 FPS 监测';
          fpsBtn.className = 'fg-btn sm sec';
          updatePerfOut(true);
          return;
        }
        perfStats.fpsActive = true;
        perfStats.fpsMin = 999;
        perfStats.maxFrameMs = 0;
        perfStats.drop16 = 0;
        perfStats.drop33 = 0;
        fpsBtn.textContent = '⏹ 停止 FPS 监测';
        fpsBtn.className = 'fg-btn sm danger';
        updatePerfOut(true);
        let lastT = 0;
        let frames = 0;
        let winStart = 0;
        const tick = (now) => {
          if (!perfStats.fpsActive) return;
          if (!lastT) {
            lastT = now;
            winStart = now;
            perfStats.fpsRafId = (topWin.requestAnimationFrame || requestAnimationFrame)(tick);
            return;
          }
          const dt = now - lastT;
          lastT = now;
          if (dt > perfStats.maxFrameMs && dt < 2000) perfStats.maxFrameMs = dt;
          if (dt > 16.7) perfStats.drop16++;
          if (dt > 33.3) perfStats.drop33++;
          frames++;
          if (now - winStart >= 500) {
            const fps = Math.round((frames * 1000) / (now - winStart));
            perfStats.fpsNow = fps;
            if (fps > 0 && fps < perfStats.fpsMin) perfStats.fpsMin = fps;
            frames = 0;
            winStart = now;
            // v6.1.1 监测期绝不每 500ms 扫全页 5 万+ DOM 节点，避免观察者效应拖低真实 FPS
            updatePerfOut(false);
          }
          perfStats.fpsRafId = (topWin.requestAnimationFrame || requestAnimationFrame)(tick);
        };
        perfStats.fpsRafId = (topWin.requestAnimationFrame || requestAnimationFrame)(tick);
      });
    }
    const benchBtn = modal.querySelector('#fg_perf_bench_btn');
    if (benchBtn) {
      benchBtn.addEventListener('click', async () => {
        const sample = '午后的阳光洒进甜品店，帆羽来爱和Cure Arcana、天手让叶、涅安、真中啦啦、桃山未来正在聊天，泳装少女与私服路人走过。'.repeat(12);
        const s0 = performance.now();
        await scanTextForMatchesAsync(sample);
        if (!perfStats.lastScanMs) perfStats.lastScanMs = Number((performance.now() - s0).toFixed(2));
        renderWorkChips(false);
        renderWorkChips(true);
        updatePerfOut();
        showToast('⚡ 性能压测完成，可点击「复制诊断报告」发给我分析');
      });
    }
    const copyPerfBtn = modal.querySelector('#fg_perf_copy_btn');
    if (copyPerfBtn) {
      copyPerfBtn.addEventListener('click', async () => {
        const txt = buildPerfReport();
        updatePerfOut();
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(txt);
            showToast('📋 已复制性能诊断报告');
            return;
          }
        } catch {}
        showToast('已刷新下方报告，请长按全选复制');
      });
    }
    
    setupDiyEditor(modal);

    modal.querySelector('#fg_clear_db').addEventListener('click', () => withImportLock(async () => {
      await clearPackFromDB();
      lastLoadedPackRef = { version: 'empty', count: 0, volumes: [], records: [], workMeta: {}, outfits: [] };
      selectedWorkTag = ''; selectedFranchiseId = ''; selectedCat = 'all'; selectedSub = 'all'; selectedRegion = 'all'; selectedEra = 'all'; selectedFacetIdx = 0; selectedFacetGroup = 'all'; taxonomyCompileCache.clear(); expandedPersonaKeys.clear(); worksViewMode = 'dir'; workPage = 1; charPage = 1;
      const regEl = modal.querySelector('#fg_work_region'); if (regEl) regEl.value = 'all';
      const eraEl = modal.querySelector('#fg_work_era'); if (eraEl) eraEl.value = 'all';
      resetCharTraitControls();
      syncWorksViewMode();
      lastMatched = []; lastMatchedOutfits = []; lastBlockedFloorHits = []; lastBatchUndo = null; activeBatchMode = false; blockedBatchMode = false; activeSelIds.clear(); blockedSelIds.clear(); lastSyncSig = ''; cfg.pinnedIds = []; cfg.scopeWorks = [];
      saveCfg();
      // 若仍保留了 DIY 自建角色，buildIndex 会自动为其重建完整索引；否则干净归零
      chatSessionEpoch++;
      buildIndex(lastLoadedPackRef);
      updatePanelUI(true);
      renderWorkChips(); renderCharList();
      let waitGuard = 0;
      while (syncing && !isDestroyed && waitGuard < 200) {
        waitGuard++;
        await new Promise((r) => setTimeout(r, 25));
      }
      const msgEl = modal.querySelector('#fg_import_msg');
      if (syncing) {
        pendingResync = true;
        pendingForce = true;
        pendingReason = '清空词库';
        if (msgEl) msgEl.textContent = '本地词库已清空，但世界书同步仍在响应中；待当前同步结束后将自动清空旧条目，请稍候再刷新。';
        showToast('⚠️ 本地词库已清空，世界书仍在同步中，请稍候再刷新', true);
      } else {
        await runSync(true, '清空词库');
        if (msgEl) msgEl.textContent = '已彻底清空本地 IndexedDB 词库与全部内存缓存。';
        showToast('已彻底清空本地词库');
      }
    }));

    updatePanelUI();
  }

