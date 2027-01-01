  // 预挂载的两处入口共享一次读取和一条操作路径。只有帮助层与通用控件区按需渲染。
  let directorPanel = null;
  function renderDirectorTab() { directorPanel?.refresh(); }
  function flushDirectorPending() { return directorPanel?.flush(); }
  function closeDirectorHelp() { directorPanel?.closeHelp(); }
  function cleanupDirector() {
    directorPanel?.dispose();
    directorPanel = null;
  }

  function directorEggLinkHtml() {
    const view = DirectorBridge.capture({ skipEditorCheck: true });
    if (!view.connected) return '';
    if (view.adapter === 'dual-core') {
      const quickOn = view.writable && view.egg === '关' && typeof eggCfg !== 'undefined' && eggCfg.enabled
        ? `<button type="button" class="fg-egg-subtle-btn is-picked" data-dir-action="egg-enable-preset" style="margin-left:auto;">⚡ 一键开启预设彩蛋</button>` : '';
      return `<div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
        <button type="button" class="fg-dir-link" data-dir-action="director" style="flex:1;margin:0;">
          <span>当前预设彩蛋 · ${view.egg === '开' ? '已开启' : '已关闭'}</span><b>前往调整 ›</b></button>${quickOn}</div>`;
    }
    if (!view.eggState) return '';
    const stateText = view.eggState === '开' ? '已开启' : (view.eggState === '关' ? '已关闭' : '未配置');
    return `<button type="button" class="fg-dir-link" data-dir-action="director">
      <span>当前预设彩蛋 · ${stateText}</span><b>前往调整 ›</b></button>`;
  }

  function mountDirector(modal) {
    cleanupDirector();
    const quick = modal.querySelector('#fg_status_director_quick');
    const pane = modal.querySelector('#fg_pane_director');
    const quickFeedback = modal.querySelector('#fg_director_quick_feedback');
    const D = DirectorDualCore;
    const { POLAROID_TIERS, FOLIO_LAYOUT_TIERS, PEEK_QUOTA_PRESETS, LINGERIE_FLAVORS,
      EGG_CARRIER_CATALOG, EGG_ASSIGN_MODES, WARDROBE_MODE_TIERS, WARDROBE_GENDER_TIERS,
      SINGLE_MIX_CATALOG, MANGA_MIX_CATALOG, RATIO_TIERS, capabilities, buildMixVariablesAndPreview } = D;
    const { HELP_CATALOG, HELP_INDEX_MAP, buildLiveHelpHint } = DirectorHelp;
    const GENERIC_COUNT_CHIPS = ['1', '2', '3', '3-4'];
    const button = (action, value, label, attrs = '') =>
      `<button type="button" data-dir-action="${action}" data-dir-value="${value}" ${attrs}>${label}</button>`;
    const question = key => button('help', key, '?',
      `class="fg-dir-q" aria-haspopup="dialog" aria-label="${escapeHtml(HELP_CATALOG[HELP_INDEX_MAP.get(key)]?.short || key)}详解"`);
    const F = DirectorFeatures, P = DirectorProfiles, prefs = P.prefs;
    const engines = ['单格', '多格'];
    const stepper = (what, label, compact = false) => {
      const count = what === 'count', eggC = what === 'eggCount';
      return `<div class="fg-dir-step">
        ${button('step', '-1', '−', `data-dir-number="${what}" aria-label="减少${label}"`)}
        ${compact ? button('numbers', '', '', 'data-dir-text="count" aria-label="选择正片数量"') :
          `<input type="number" inputmode="numeric" step="1" data-dir-input="${what}" aria-label="${label}" min="${count || eggC ? 1 : 0}" max="${count ? 30 : (eggC ? 5 : 15)}">`}
        ${button('step', '1', '+', `data-dir-number="${what}" aria-label="增加${label}"`)}
      </div>`;
    };
    const counts = [1, 3, 5, 7, 10, 15].map(n => button('count', n, n)).join('');
    const dot = '<i class="fg-dir-dot" aria-hidden="true"></i>';
    const quickPick = (key, i) => button('mode', key, escapeHtml(F.mode(key).label), `data-dir-quick="${i}" aria-label="${F.mode(key).short}"`);
    const modeGrid = (engine, home) => {
      const all = F.modes(engine);
      return `<div class="fg-dir-modes">${all.map(m => {
        const rotation = home && m.key.endsWith('_轮换');
        const pick = button(rotation ? 'engine' : 'mode', rotation ? engine : m.key,
          home ? escapeHtml(m.label) : `${m.icon} ${escapeHtml(m.label)}`,
          `aria-label="${engine} ${escapeHtml(m.label)}" data-dir-mode="${m.key}"`);
        return home ? `<div class="fg-dir-side">${pick}${button('favorite', m.key, '设为常用', `aria-label="设${m.short}为常用"`)}</div>` :
          `<div class="fg-dir-pair">${pick}${question('mode_' + m.key)}</div>`;
      }).join('')}</div>`;
    };

    // 状态页快捷卡保持简洁稳定
    quick.innerHTML = `<div class="fg-dir-top">
      <div class="fg-dir-row">${dot}<strong data-dir-text="preset"></strong></div>
      ${button('collapse', '', atlasIcon('arrow'), 'aria-controls="fg_dir_quick_bar"')}
      ${button('director', '', '完整设置 ›', 'class="fg-dir-text-btn"')}</div>
      <p data-dir-text="next"></p>
      <div class="fg-dir-top" data-dir-show="canUndo" hidden><span data-dir-text="undo"></span>${button('ctrl-undo', '', '撤销')}</div>
      <div class="fg-dir-top" data-dir-show="expanded"><b data-dir-text="profileName"></b>
        ${button('profiles', 'switch', '换方案')}${button('wardrobe-crew', '', '角色长相与衣柜')}</div>
      <div id="fg_dir_quick_bar" data-dir-show="dualExpanded">
        <div class="fg-dir-top">${stepper('count', '正片数量', true)}${button('bubble', '', '', 'data-dir-text="quickBubble"')}${button('egg', '', '', 'data-dir-text="quickEgg"')}</div>
        <div class="fg-dir-counts" id="fg_dir_numbers" hidden>${counts}</div>
        <div class="fg-dir-tools">${prefs.quickModes.map(quickPick).join('')}${button('all-modes', '', '全部 ' + F.modeCount + ' 种画面', 'aria-expanded="false"')}</div>
        <div id="fg_dir_all" hidden>${engines.map(e => `<div class="fg-dir-row"><b>${e}（${F.modes(e).length} 种）</b></div>` + modeGrid(e, true)).join('')}</div>
        <div id="fg_dir_fav" hidden></div>
      </div>
      <div class="fg-dir-rail" id="fg_dir_gen_quick_bar" data-dir-show="genExpanded" hidden></div>`;

    function mixDrawer(scope) {
      const single = scope === 's';
      const catalog = single ? SINGLE_MIX_CATALOG : MANGA_MIX_CATALOG;
      const mixButton = (val, name) => button('mix', val, name, `data-dir-scope="${scope}"`);
      const ctextPill = (key, extraCap = '') =>
        button('v23-ctext', key, '🔗', `class="fg-dir-ctext-pill" data-dir-cap="${extraCap || 'perCarrierText'}" data-dir-ctext-key="${key}" title="单载体控字：跟随全局（点击切换）"`);
      return `<div class="fg-dir-subbox" data-dir-show="${scope}MixActive" hidden>
        <div class="fg-dir-row"><strong>🎛️ 勾选允许出现的${single ? '特殊画面' : '特殊拼贴页'} & 配比</strong>${question('mix_pool')}</div>
        <div class="fg-dir-preview" data-dir-text="${scope}Preview"></div>
        <div class="fg-dir-tools">
          ${mixButton('all', '全选可混搭')}${mixButton('plain', '只要普通画面')}${mixButton('carriers', '只要特殊画面')}${single ? button('mix', 'tweet_dual', '原画+推文', 'data-dir-scope="s" data-dir-cap="tweet"') : ''}${mixButton('reset', '恢复默认 4:3')}
        </div>
        ${single ? '<p class="fg-dir-note" data-dir-cap="tweet">推文可与普通插画及其他特殊画面混排，仅与手札二选一互斥。</p>' : ''}
        <div class="fg-dir-pool" data-dir-show="${scope}Pool">
          <span class="fg-dir-pool-item">${mixButton('base', single ? '普通插画' : '普通漫画')}${ctextPill(scope + '_base')}</span>
          ${catalog.map(c => `<span class="fg-dir-pool-item"${c.id === 'tweet' ? ' data-dir-cap="tweet"' : c.id.endsWith('folio') ? ' data-dir-cap="folio"' : ''}>${button('mix', c.id, c.icon + ' ' + c.short, `data-dir-scope="${scope}"`)}${c.id === 'magazine' ? '' : ctextPill(c.id)}</span>`).join('')}
        </div>
        <p class="fg-dir-note" data-dir-cap="perCarrierText">💡 点载体旁小胶囊可单独设定有字/无字（推文与手札支持「📖仅互动卡」画内无字；⑤风味杂志固定随全局文字）。</p>
        <div data-dir-show="${scope}Ratio">
          <div class="fg-dir-row"><b>普通与特殊画面比例</b>${question('mix_ratio')}</div>
          <div class="fg-dir-tiers">${RATIO_TIERS.map((r, i) => mixButton(r.key, ['偶尔穿插 ', '均衡 ', '多放特殊 '][i] + r.key)).join('')}</div>
          <p class="fg-dir-note" data-dir-text="${scope}RatioHint"></p>
        </div>
        <div id="fg_dir_${scope}_counts_box" data-dir-show="${scope}Pool"></div>
      </div>`;
    }
    const tierButtons = (kind, items) => `<div class="fg-dir-pol-tiers">${items.map(t =>
      button(kind, t.key, t.label, t.minGen ? 'data-dir-cap="wardrobePeek"' : '')).join('')}</div>`;

    // 全新单栏宽幅 4 工作区预设面板 (#18-A + #15 + #16 + #17)
    pane.innerHTML = `<div class="fg-dir-flow">
      <div class="fg-dir-top">
        <div class="fg-dir-row">${dot}<strong data-dir-text="preset"></strong><span class="fg-dir-muted" data-dir-text="profile"></span></div>
        <div class="fg-dir-row">${button('help', 'directory', '📖 说明')}${button('refresh', '', '🔄 刷新')}</div>
      </div>
      <div class="fg-dir-message" role="status">
        <div data-dir-text="status"></div>
        <div class="fg-dir-feedback" id="fg_director_feedback" hidden></div>
      </div>
      <div id="fg_dir_upgrade" hidden></div>

      <!-- 第1行：可点击的下次生图实时总览芯片条 -->
      <div class="fg-dir-chips-bar" id="fg_dir_summary_chips">
        ${button('chip-jump', 'visual:card_visual_mode', '', 'class="fg-dir-chip" data-dir-text="chipVisual"')}
        ${button('chip-jump', 'visual:card_visual_count', '', 'class="fg-dir-chip" data-dir-text="chipText"')}
        ${button('chip-jump', 'wardrobe:card_wd_global', '', 'class="fg-dir-chip" data-dir-text="chipWardrobe"')}
        ${button('chip-jump', 'wardrobe:card_wd_quickcast', '', 'class="fg-dir-chip" data-dir-text="chipRoles"')}
        ${button('chip-jump', 'egg:card_egg_main', '', 'class="fg-dir-chip" data-dir-text="chipEgg"')}
        ${button('ctrl-undo', '', '', 'class="fg-dir-chip is-undo" data-dir-show="canUndo" data-dir-text="undo" hidden')}
      </div>
      <strong class="fg-dir-sr-only" data-dir-text="next" role="status"></strong>

      <!-- 第2行：大白话即时搜索框 -->
      <div class="fg-dir-searchbar">
        <input id="fg_dir_query" type="search" class="fg-dir-custom-input" aria-label="查找功能" placeholder="🔍 搜你想干嘛：试试 走光张数、短裙、挑脸、恢复全局、彩蛋拍立得、不换衣服…">
        ${button('clear-find', '', '清空', 'id="fg_dir_clear_q" hidden')}
      </div>
      <div id="fg_dir_hits" class="fg-dir-tools"></div>

      <!-- 第3行：4 大分段工作区切换栏 -->
      <div class="fg-dir-ws-tabs" role="tablist" aria-label="导演台工作区">
        ${F.WORKSPACES.map(w => button('ws', w.id, `${w.icon} ${w.label}`, `role="tab" data-dir-ws-tab="${w.id}" aria-selected="${w.id === 'visual'}"`)).join('')}
      </div>

      <!-- 工作区 1：🎬 画面与张数 -->
      <div class="fg-dir-ws" id="fg_ws_visual" data-dir-ws-pane="visual">
        <div class="fg-dir-gen-grid" id="fg_dir_gen_grid" data-dir-show="genConnected" hidden></div>
        <section class="fg-dir-card" id="fg_card_visual_mode">
          <div class="fg-dir-top"><h3>🎬 怎么画这一轮</h3><span class="fg-dir-row">${question('engine_single')}${question('engine_manga')}</span></div>
          <p class="fg-dir-note" data-dir-show="notDual" hidden>以下为双核画面示例，当前预设请用上方实际控件调整。</p>
          <div class="fg-dir-engine-switch">
            ${button('switch-engine', '单格', '🖼️ 单格插画 <small>每张一幅画（9种）</small>', 'data-dir-eng-btn="单格"')}
            ${button('switch-engine', '多格', '📖 多格漫画 <small>一页多格分镜（5种）</small>', 'data-dir-eng-btn="多格"')}
          </div>
          <div class="fg-dir-preview fg-dir-top" id="fg_dir_eng_preview" data-dir-show="engPreviewDiff" hidden>
            <span data-dir-text="engPreviewTip"></span>
            ${button('confirm-engine', '', '确认切换', 'class="fg-dir-primary" data-dir-text="engConfirmBtn"')}
          </div>
          <div id="fg_dir_modes_single">${modeGrid('单格', false)}</div>
          <div id="fg_dir_modes_manga" hidden>${modeGrid('多格', false)}</div>
          <p class="fg-dir-caption" data-dir-text="description"></p>
          ${mixDrawer('s')}${mixDrawer('m')}
          <div class="fg-dir-subbox" id="fg_sub_polaroid" data-dir-show="polSubVisible" hidden>
            <div class="fg-dir-row"><strong>📸 拍立得边框与贴纸款式</strong>${question('ctrl_polaroid')}</div>
            ${tierButtons('polaroid-now', POLAROID_TIERS)}
            <p class="fg-dir-note" data-dir-text="polStyleDesc"></p>
          </div>
          <div class="fg-dir-subbox" id="fg_sub_folio" data-dir-show="folioSubVisible" hidden>
            <div class="fg-dir-row"><strong>✒️ 翻页手札内页写多长</strong>${question('ctrl_folio_layout')}</div>
            <p class="fg-dir-note">上下双段适合表面嘴硬 vs 涂黑真心话，整页笔记适合 150~350 字私密长信。</p>
            ${tierButtons('folio-now', FOLIO_LAYOUT_TIERS)}
          </div>
        </section>

        <section class="fg-dir-card" id="fg_card_visual_count" data-dir-show="dualConnected">
          <h3>🔢 每轮画几张 & 画面文字</h3>
          <div class="fg-dir-top"><span class="fg-dir-row"><b data-dir-text="countTitle"></b>${question('ctrl_count')}</span>${stepper('count', '正片数量')}</div>
          <div class="fg-dir-counts">${counts}</div>
          <div class="fg-dir-subbox" id="fg_sub_climax" data-dir-show="climaxVisible" hidden>
            <div class="fg-dir-top"><span class="fg-dir-row"><b>★ 其中留几页画整页大图特写</b>${question('ctrl_climax')}</span>${stepper('climax', '整页特写')}</div>
            <p class="fg-dir-note" data-dir-text="limit"></p>
          </div>
          <div class="fg-dir-divider fg-dir-top">
            <span class="fg-dir-row"><b>💬 画面对白与文字</b>${question('ctrl_bubble')}</span>
            ${button('bubble', '', '', 'data-dir-text="bubble" aria-label="画面文字"')}
          </div>
          <div class="fg-dir-subbox" id="fg_sub_standalone_ctext" data-dir-show="standaloneCarrierTextVisible" hidden>
            <div class="fg-dir-top"><b>🎯 当前载体独立控字</b><span class="fg-dir-muted" data-dir-text="standaloneCarrierLabel"></span></div>
            <div class="fg-dir-pol-tiers">
              ${button('v23-ctext-set', 'follow', '🔗 跟随全局')}
              ${button('v23-ctext-set', 'on', '💬 强制有字')}
              ${button('v23-ctext-set', 'card_only', '📖 仅互动卡', 'data-dir-show="standaloneCardOnlyBtn"')}
              ${button('v23-ctext-set', 'off', '🔇 强制无字')}
            </div>
            <p class="fg-dir-note">只覆写当前这一种载体；「📖仅互动卡」画内不写字、画外仍照常输出翻页手札或评论楼。</p>
          </div>
          <p data-dir-text="textHint" class="fg-dir-note"></p>
          ${button('interaction', '', '', 'class="fg-dir-link" data-dir-text="interaction"')}
        </section>
        <section class="fg-dir-card" id="fg_card_visual_attach" data-dir-cap="universalAttachments">
          <div id="fg_sub_universal_attach">
            <div class="fg-dir-row"><strong>🔄 画外互动 · 翻背面与图下评论区</strong>${question('ctrl_universal_attach')}</div>
            <div class="fg-dir-pol-tiers" data-dir-cap="doubleBack">
              ${button('v23-backCardMode','off','关闭')}${button('v23-backCardMode','text','文字背签')}${button('v23-backCardMode','double','🖼️ 双面纯图')}
            </div>
            <div data-dir-show="dbOn">
              <div class="fg-dir-top">
                <div><b data-dir-text="dbCountTitle">正片给几张配背面</b><div class="fg-dir-note" data-dir-text="dbScopeNote">除秘藏手札与多格漫画外，全部单格画面均支持双面。</div></div>
                <div class="fg-dir-step">
                  ${button('v23-db-step','-1','−','aria-label="减少背面张数"')}
                  <input type="number" min="1" max="30" step="1" data-dir-db-input="1" aria-label="正片背面张数">
                  <span class="fg-dir-muted" data-dir-text="dbMaxLabel"></span>
                  ${button('v23-db-step','1','+','aria-label="增加背面张数"')}
                </div>
              </div>
              <div class="fg-dir-pol-tiers">${[1,2,3].map(n => button('v23-doubleBackMaxCount',n,n+' 张')).join('')}${button('v23-doubleBackMaxCount','all','全部配背面')}</div>
              <div class="fg-dir-top" data-dir-show="dbEggBtn">
                <span class="fg-dir-note">末尾彩蛋同步开关（与正片独立计数）：</span>
                ${button('v23-eggDoubleBack','','🎁 彩蛋也配背面')}
              </div>
              <div class="fg-dir-pol-tiers" data-dir-cap="spicyVars">
                ${button('v23-doubleBackAssignMode','unified','🌐 全部背面统一')}
                ${button('v23-doubleBackAssignMode','per_slot','🎯 逐张独立指定')}
              </div>
              <div id="fg_dir_db_slots_body" data-dir-show="dbPerSlot" hidden></div>
              <div class="fg-dir-tools" data-dir-show="dbGlobalToggle" hidden>${button('dir-db-global-toggle','','⚙️ 全局默认兜底 ▾','id="fg_dir_db_global_btn" class="fg-dir-db-fallback-btn"')}</div>
              <div data-dir-show="dbGlobalFlavor">
                <div class="fg-dir-row"><b>背面画什么风味</b></div>
                <div class="fg-dir-pol-tiers">${Object.entries(D.doubleFlavors).map(([k,l]) => button('v23-doubleBackFlavor',k,l)).join('')}</div>
              </div>
            </div>
            <div data-dir-show="dbSpicy" class="fg-dir-divider">
              <div class="fg-dir-row"><b>🔥 本子题材</b><span class="fg-dir-muted" data-dir-text="spicySummary"></span></div>
              <div class="fg-dir-pol-tiers">${Object.entries(D.SPICY_GENRES).map(([k,l]) => button('spicyGenre',k,l)).join('')}</div>
              <div class="fg-dir-top">
                <select id="fg_dir_global_autocat" class="fg-dir-qc-select" data-dir-global-autocat="1" aria-label="锁大类每轮自动不重复抽签">
                  <option value="">📌 固定当前题材（不自动换签）</option>
                  <option value="all">🎲 全16类320题 · 每轮不重复（同轮不撞大类）</option>
                  <option value="custom">🎯 限定自选大类池 · 每轮不重复（勾选下方大类）</option>
                  ${D.DOUJIN_GENRE_LIBRARY.map(c => `<option value="${c.id}">🎲 ${c.icon}${c.label}（20题不重复）</option>`).join('')}
                </select>
                ${button('v23-spicy-rand','','🎲 换一题','id="fg_dir_spicy_rand_btn"')}
              </div>
              <div id="fg_dir_autocat_pool" hidden></div>
              <div id="fg_dir_global_roll_preview" class="fg-dir-roll-preview" hidden></div>
              <div class="fg-wd-theme-custom"><input type="text" maxlength="40" id="fg_dir_spicy_custom" data-dir-spicy-input="1" placeholder="✏️ 自定义题材(如 温泉魅魔姐妹)" aria-label="自定义题材">${button('spicy-custom-apply','','应用')}</div>
              <div class="fg-dir-tools">${button('dir-spicy-lib-toggle','','📚 16大本子流派·320经典题材库 ▾','id="fg_dir_spicy_lib_btn"')}</div>
              <div id="fg_dir_spicy_lib_body" hidden></div>
              <div class="fg-dir-row"><b>👥 背面人数</b></div>
              <div class="fg-dir-pol-tiers">${Object.entries(D.SPICY_CASTS).map(([k,l]) => button('spicyCast',k,l)).join('')}</div>
              <div class="fg-dir-row"><b>👙 本子战袍</b></div>
              <div class="fg-dir-pol-tiers">${Object.entries(D.SPICY_ATTIRES).map(([k,l]) => button('spicyAttire',k,l)).join('')}</div>
            </div>
            <div class="fg-dir-preview" data-dir-show="dbHint">
              <span data-dir-text="dbHint"></span>
              <div id="fg_db_actual" aria-live="polite"></div>
            </div>
            ${button('count',4,'⚡ 设为 4 张省额','data-dir-show="dbSave"')}
            <div data-dir-show="pbOn">
              <div class="fg-dir-row"><b>哪些图可翻文字背签</b></div>
              <div class="fg-dir-pol-tiers">${D.POLAROID_BACK_SCOPES.map(x => button('v23-pb-scope', x.key, x.label)).join('')}</div>
              <div class="fg-dir-row"><b>文字背签内容风味</b></div>
              <div class="fg-dir-pol-tiers">${D.POLAROID_BACK_FLAVORS.map(x => button('v23-pb-flavor', x.key, x.label)).join('')}</div>
              <p class="fg-dir-note" data-dir-text="pbFlavorDesc"></p>
            </div>
            <div class="fg-dir-pol-tiers">${button('v23-pb-ornament','toggle','✨ 正面花纹角饰')}${button('v23-pb-hold','toggle','📌 拖拽半程定格')}</div>
            <div class="fg-dir-row"><span class="fg-dir-muted">哪些图下方加角色评论区：</span></div>
            <div class="fg-dir-pol-tiers">${D.SNS_ATTACHMENT_SCOPES.map(x => button('v23-sns-scope', x.key, x.label)).join('')}</div>
            <p class="fg-dir-note">普通插图、拍立得、电影黑边下方也能直接接围观吐槽，不会像推文卡那样多占一个左上角头像位。</p>
          </div>
        </section>
      </div>

      <!-- 工作区 2：👗 角色与穿衣 -->
      <div class="fg-dir-ws" id="fg_ws_wardrobe" data-dir-ws-pane="wardrobe" hidden>
        <section class="fg-dir-card" id="fg_card_wd_global">
          <div class="fg-dir-top"><span class="fg-dir-row"><h3>🌍 全员默认穿什么</h3>${question('ctrl_wardrobe_mode')}</span><span class="fg-dir-muted" data-dir-text="state_wardrobeMode"></span></div>
          <p class="fg-dir-note">${F.wardrobeHelp}</p>
          <div data-dir-show="wardrobe">
            ${tierButtons('wardrobeMode', WARDROBE_MODE_TIERS)}
            <div id="fg_dir_global_hanger_row2" class="fg-wd-hanger-bar"></div>
            <div class="fg-dir-subbox" id="fg_sub_wd_gender" data-dir-show="wdGenderVisible" hidden>
              <div class="fg-dir-row"><strong>⚤ 这套穿衣改哪些人</strong>${question('ctrl_wardrobe_gender')}</div>
              ${tierButtons('wardrobeGender', WARDROBE_GENDER_TIERS)}
            </div>
            <div class="fg-dir-subbox" id="fg_sub_peek_quota" data-dir-show="peekQuotaVisible" hidden>
              <div class="fg-dir-row"><strong>🎯 每轮几张图拍走光角度</strong>${question('ctrl_peek_quota')}</div>
              <div class="fg-dir-pol-tiers">${PEEK_QUOTA_PRESETS.map(p => button('v23-peek-preset', p.key, p.label)).join('')}</div>
              <div class="fg-dir-top">
                <span class="fg-dir-note">精确指定张数：</span>
                <div class="fg-dir-step">
                  ${button('v23-peek-step', '-1', '−', 'aria-label="减少走光张数"')}
                  <span class="fg-dir-step-val" data-dir-text="peekCountVal">3 张</span>
                  ${button('v23-peek-step', '1', '+', 'aria-label="增加走光张数"')}
                </div>
              </div>
              <p class="fg-dir-note" data-dir-text="peekPreview"></p>
            </div>
            <div class="fg-dir-subbox" id="fg_sub_lingerie" data-dir-show="lingerieVisible" hidden>
              <div class="fg-dir-row"><strong>👙 内衣走光尺度与自定义款式</strong>${question('ctrl_lingerie')}</div>
              <div class="fg-dir-pol-tiers">${LINGERIE_FLAVORS.map(f => button('v23-lingerie-flavor', f.key, f.label)).join('')}</div>
              <p class="fg-dir-note" data-dir-text="lingerieDesc"></p>
              <div class="fg-wd-theme-custom">
                <input type="text" maxlength="40" id="fg_dir_lingerie_custom" data-dir-lingerie-input="1" placeholder="✏️ 选填想看的内衣款式（如 淡蓝纯棉运动内衣、黑色细肩带蕾丝内搭）" aria-label="自定义内衣款式">
                ${button('v23-lingerie-apply', '', '应用款式')}
              </div>
              <p class="fg-dir-note">💡 改完风味或款式后，若角色之前已缓存旧款内衣，点上方「🔄 下轮重做新款」即可换新。</p>
            </div>
          </div>
        </section>

        <section class="fg-dir-card" id="fg_card_wd_quickcast">
          <div class="fg-dir-top"><h3>🎭 本场出场角色快挑</h3><span class="fg-dir-muted" data-dir-text="qcCount"></span></div>
          <div id="fg_dir_scene_strip" class="fg-dir-scene-strip"></div>
          <p class="fg-dir-note">在预设页直接给本场角色挑动漫脸，或单独设置某人免改正常穿，无需绕道进大衣柜。</p>
          <div id="fg_dir_qc_bar" class="fg-dir-qc-bar" hidden>
            <input type="search" id="fg_dir_qc_filter" class="fg-dir-custom-input" data-dir-qc-filter="1" placeholder="筛角色名…">
            ${button('dir-qc-more', '', '', 'id="fg_dir_qc_more"')}
          </div>
          <div id="fg_dir_quickcast_body" class="fg-dir-qc-list"></div>
          <div class="fg-dir-tools fg-dir-divider">
            ${button('dir-qc-add', '', '➕ 手动添加未出场角色')}
            ${button('wardrobe-crew', '', '📂 打开完整衣柜（背景道具 / 已收集衣服 / 微调五官）›', 'class="fg-dir-text-btn"')}
          </div>
        </section>

        <section class="fg-dir-card" id="fg_card_wd_rules">
          <h3>🛡️ 自动认人与保护规则</h3>
          <div class="fg-dir-rule-row">
            <div><b>本聊天故事类型</b><p class="fg-dir-note">纯原创卡会关闭同名自动认亲与后台自动塞动漫脸，防止重名串戏。</p></div>
            <div class="fg-dir-seg-sm">
              ${button('dir-story-mode', 'fanwork', '🎭 同人/混穿卡')}
              ${button('dir-story-mode', 'original', '🧬 纯原创卡')}
            </div>
          </div>
          <label class="fg-dir-rule-row">
            <div><b>新角色自动配相似动漫脸</b><p class="fg-dir-note">正文新出场角色只要写明了性别和发色，自动挑一张不撞脸的动漫长相。</p></div>
            <input type="checkbox" data-dir-wd-cfg="wardrobeAutoAudition">
          </label>
          <label class="fg-dir-rule-row">
            <div><b>新角色自动建档与记原装</b><p class="fg-dir-note">首次画完自动把干净日常衣服记入档案库，以后换装随时能穿回来。</p></div>
            <input type="checkbox" data-dir-wd-cfg="wardrobeLockBaseWhenNoDna">
          </label>
          <label class="fg-dir-rule-row">
            <div><b>原作角色服装保护</b><p class="fg-dir-note">认出是动漫原作本人时，就算全局开了走光也保留她的原版衣服（二游皮肤除外）。</p></div>
            <input type="checkbox" data-dir-wd-cfg="wardrobeProtectCanonOutfit">
          </label>
        </section>
      </div>

      <!-- 工作区 3：🎁 末尾彩蛋 -->
      <div class="fg-dir-ws" id="fg_ws_egg" data-dir-ws-pane="egg" hidden>
        <section class="fg-dir-card" id="fg_card_egg_main">
          <div class="fg-dir-top">
            <span class="fg-dir-row"><h3>🎁 末尾番外彩蛋</h3>${question('ctrl_egg')}</span>
            ${button('egg', '', '', 'data-dir-text="egg" aria-label="末尾彩蛋"')}
          </div>
          <div class="fg-dir-top" data-dir-show="eggCount">
            <span class="fg-dir-row"><b>每次追加几张彩蛋 (1~5 张)</b>${question('ctrl_egg_count')}</span>
            ${stepper('eggCount', '彩蛋数量')}
          </div>
          <div id="fg_dir_egg_v23_box" data-dir-show="eggMode">
            <div class="fg-dir-divider fg-dir-row"><b>🎨 彩蛋载体分配方式（10 种视觉载体）</b>${question('ctrl_egg_mode')}</div>
            <div class="fg-dir-pol-tiers">${EGG_ASSIGN_MODES.map(m => button('v23-egg-assign', m.key, m.label)).join('')}</div>
            <p class="fg-dir-note" data-dir-text="eggAssignDesc"></p>
            <div id="fg_dir_egg_carriers_body"></div>
          </div>
          <div class="fg-dir-divider" data-dir-cap="doubleBack">
            <div class="fg-dir-row"><b>🃏 彩蛋独立双面盲盒</b><span class="fg-dir-muted">（仅手札/笔记与分格小漫保持单面）</span></div>
            <div class="fg-dir-pol-tiers">
              ${button('v23-egg-db','off','关闭')}${Object.entries(D.doubleFlavors).map(([k,l]) => button('v23-egg-db',k,k==='tarot'?'🃏 塔罗牌背':l)).join('')}
            </div>
          </div>
          <div class="fg-dir-divider">
            <div class="fg-dir-row"><b>✏️ 自定义本轮彩蛋命题</b><span class="fg-dir-muted">（应用后持续生效，点清空恢复随机）</span></div>
            <div class="fg-wd-theme-custom"><input type="text" maxlength="60" id="fg_dir_egg_custom" data-dir-egg-input="1" placeholder="✏️ 输入番外命题（如 温泉夜话、现代放学后）" aria-label="自定义彩蛋命题">${button('v23-egg-custom-apply','','应用命题')}${button('v23-egg-custom-clear','','清空','data-dir-show="eggCustomOn"')}</div>
          </div>
          <p class="fg-dir-note" data-dir-text="eggHint"></p>
        </section>

        <section class="fg-dir-card" id="fg_card_egg_materials">
          <div class="fg-dir-top">
            <div><h3>📦 图鉴彩蛋素材库 & 自建 DIY</h3><p class="fg-dir-note" data-dir-text="atlasEgg"></p><p class="fg-dir-note" data-dir-text="state_materials"></p></div>
            ${button('materials', '', '', 'data-dir-text="materialAction"')}
          </div>
          ${button('eggs-diy', '', '<span>✏️ 手写 / 自建长期 DIY 自定义彩蛋 & 修改绿灯引导语</span><b>去自定义 ›</b>', 'class="fg-dir-link"')}
          ${button('eggs', '', '<span>打开彩蛋素材库（给单条素材绑定专属推荐载体）</span><b>前往管理 ›</b>', 'class="fg-dir-link"')}
        </section>
      </div>

      <!-- 工作区 4：💾 方案与工具 -->
      <div class="fg-dir-ws" id="fg_ws_tools" data-dir-ws-pane="tools" hidden>
        <section class="fg-dir-card" id="fg_card_tools_profiles">
          <div class="fg-dir-top"><h3>💾 我的常用方案 · <span data-dir-text="profileName"></span></h3>
            <div class="fg-dir-row">${button('profiles', 'switch', '换方案')}${button('profiles', 'save', '保存当前')}</div>
          </div>
          <div class="fg-dir-tools">
            ${button('profiles', 'manage', '管理方案')}${button('profiles', 'bind', '绑定角色卡')}${button('profiles', 'share', '分享与导入')}
          </div>
          <div role="status" class="fg-dir-note" data-dir-text="notice"></div>
        </section>

        <section class="fg-dir-card" id="fg_card_tools_toolcall" data-dir-show="toolCallGuide" hidden>
          <h3>⚡ ToolCall 工具调用外壳开关（提速 / 兼容切换）</h3>
          <div id="fg_dir_toolcall"></div>
          <p class="fg-dir-note">全关会减少 7 条工具引导并关闭强制工具。若渠道依赖工具调用，请全开后再按需启用 #01。只切换开关，保留条目原文和顺序。</p>
        </section>
        <section class="fg-dir-card" id="fg_card_tools_repair">
          <div class="fg-dir-top"><span class="fg-dir-row"><h3>🔧 预设内部开关自检与修复</h3>${question('overview')}${question('dock_tab')}</span></div>
          <p class="fg-dir-note" data-dir-text="repairs"></p>
          <p class="fg-dir-note" data-dir-show="temporary" hidden>当前正在临时使用此预设。</p>
          <div class="fg-dir-tools">
            ${button('refresh', '', '🔄 重新检查')}
            ${button('repair', '', '🛠️ 一键修复不一致开关', 'data-dir-show="repair" class="fg-dir-primary"')}
            ${button('help', 'directory', '📖 查看全部功能说明')}
          </div>
        </section>
      </div>
    </div>`;

    const help = topDoc.createElement('dialog');
    help.id = 'fg_director_help';
    help.className = 'fg-director';
    help.setAttribute('aria-labelledby', 'fg_director_help_title');
    modal.appendChild(help);
    const feedback = pane.querySelector('#fg_director_feedback');
    const genGrid = pane.querySelector('#fg_dir_gen_grid');
    const genQuickBar = quick.querySelector('#fg_dir_gen_quick_bar');
    const nodes = selector => [...quick.querySelectorAll(selector), ...pane.querySelectorAll(selector)];
    const labels = nodes('[data-dir-text]');
    const sections = nodes('[data-dir-show]');
    const capNodes = nodes('[data-dir-cap]');
    const buttons = nodes('[data-dir-action]');
    const inputs = nodes('[data-dir-input]');
    const collapse = buttons.find(b => b.dataset.dirAction === 'collapse');
    let view = null, feedbackTimer = null, opener = null, helpKey = '';
    let customCountOpenId = '', eggSetupOpenId = '', lastPresetKey = '';
    let pendingStep = null, stepTimer = null;
    let activeWorkspace = 'visual', viewEngine = '单格', engPreviewSticky = false, lastGeneric = '', dirThemeOpen = false, qcShowAll = false, qcFilter = '', qcHydratedKey = '';
    let spicyLibOpen = false, spicyLibCat = D.DOUJIN_GENRE_LIBRARY[0].id, spicyLibTarget = 'global', dbGlobalFallbackOpen = false;
    const expandedDbSlots = new Set();
    const DB_SHORT_FL = { mix3: '智能三混', angle: '不同角度', contrast: '表里反差', secret_spicy: '里暗骚', tarot: '塔罗' };
    const ensureSpicySlotFlavor = (sl, globalFl) => (['secret_spicy', 'mix3'].includes(sl.flavor !== 'follow' ? sl.flavor : globalFl) ? sl.flavor : 'secret_spicy');
    function hydrateQuickCastIfNeeded() {
      const ck = Chatu8SnsStore.getCurrentChatKey();
      if (!ck || qcHydratedKey === ck || typeof WardrobeCasting === 'undefined') return;
      if (WardrobeCasting.chatSummary().present != null) { qcHydratedKey = ck; return; }
      qcHydratedKey = ck;
      Promise.all([
        WardrobeCasting.loadChatStore(ck),
        typeof getRecentChatPayload === 'function' ? getRecentChatPayload(2, 'all', cfg.skipGreeting !== false, true) : Promise.resolve({ rawText: '', floors: [] }),
      ]).then(([st, payload]) => {
        if (isDestroyed || Chatu8SnsStore.getCurrentChatKey() !== ck) return;
        const floors = payload?.wardrobeFloors || payload?.floors || [];
        if (!floors.length) return;
        const txt = WardrobeCasting.recentText(payload?.rawText || '', floors);
        const lib = WardrobeCasting.readDnaLibrary() || { records: {} };
        WardrobeCasting.detectPresentAndNewRoles(st, txt, floors, WardrobeCasting.getCurrentHits(), lib.records);
        if (view) sync(view);
      }).catch(() => {});
    }

    function switchWorkspace(wsId) {
      if (!F.WORKSPACES.some(w => w.id === wsId)) return;
      activeWorkspace = wsId;
      for (const el of pane.querySelectorAll('[data-dir-ws-pane]')) el.hidden = el.dataset.dirWsPane !== wsId;
      for (const btn of pane.querySelectorAll('[data-dir-ws-tab]')) {
        const on = btn.dataset.dirWsTab === wsId;
        btn.setAttribute('aria-selected', String(on));
        btn.setAttribute('aria-pressed', String(on));
      }
    }
    function flashCard(cardId) {
      const el = pane.querySelector('#fg_' + cardId) || pane.querySelector('#' + cardId);
      if (!el) return;
      el.scrollIntoView?.({ block: 'nearest' });
      el.classList.remove('fg-dir-flash-hi');
      void el.offsetWidth;
      el.classList.add('fg-dir-flash-hi');
      setTimeout(() => el.classList.remove('fg-dir-flash-hi'), 1200);
    }

    function hideFeedback() {
      clearTimeout(feedbackTimer);
      if (!quickFeedback.hidden) quickFeedback.hidden = true;
      if (!feedback.hidden) feedback.hidden = true;
    }
    function flash(message, warn = false) {
      clearTimeout(feedbackTimer);
      const bar = activeTab === 'status' ? quickFeedback : feedback;
      const other = bar === quickFeedback ? feedback : quickFeedback;
      if (!other.hidden) other.hidden = true;
      if (bar.textContent !== message) bar.textContent = message;
      bar.classList.toggle('fg-dir-warn', warn);
      if (bar.hidden) bar.hidden = false;
      feedbackTimer = setTimeout(hideFeedback, warn ? 4600 : 2600);
    }
    function clearPendingStep() {
      if (stepTimer) { clearTimeout(stepTimer); stepTimer = null; }
      pendingStep = null;
    }
    function applyOptimisticStep(kind, nextVal) {
      const nextCount = kind === 'count' ? nextVal : view.count;
      const maxC = Math.ceil(nextCount / 2);
      const nextClimax = kind === 'climax' ? nextVal : (view.engine === '多格' && view.climax !== null ? Math.min(view.climax, maxC) : view.climax);
      const nextEggCount = kind === 'eggCount' ? nextVal : view.eggCount;
      const eff = { count: nextCount, climax: nextClimax, eggCount: nextEggCount };
      const v23 = D.normalizeV23Pref(cfg.directorV23);
      const dbB = view.gen >= 32 ? D.computeCleanSingleSlotBounds(nextCount, view.mode, view.mix, view.gen) : { minClean: 0, maxClean: 0 };
      const dbCur = Math.min(v23.doubleBackMaxCount, dbB.maxClean);
      for (const input of inputs) {
        const k = input.dataset.dirInput;
        if (k === 'climax' && input.max !== String(maxC)) input.max = String(maxC);
        const s = String(eff[k] ?? '');
        if (input.value !== s) input.value = s;
      }
      const dbInp = pane.querySelector('[data-dir-db-input]');
      if (dbInp) {
        dbInp.max = String(Math.max(1, dbB.maxClean));
        dbInp.disabled = !view.writable || dbB.maxClean <= 0;
        const sv = dbB.maxClean > 0 ? String(dbCur) : '0';
        if (dbInp.value !== sv) dbInp.value = sv;
      }
      for (const el of labels) {
        const k = el.dataset.dirText;
        if (k === 'next') el.textContent = '下次生图：' + F.summary({ ...view, ...eff });
        if (k === 'dbHint' && view.gen >= 32) el.textContent = D.doubleHint({...view,...eff},v23,cfg.directorEggRotIdx);
        if (k === 'dbMaxLabel' && view.gen >= 32) el.textContent = dbB.maxClean > 0 ? `/ ${dbB.maxClean} ${view.engine === '多格' ? '页' : '张'}` : '正片单面';
        if (k === 'count') el.textContent = String(nextCount);
        else if (k === 'limit') el.textContent = `0–${maxC} 页，计入基准页数。`;
      }
      if (kind === 'count' && view.mix && !view.custom.length) {
        const preview = buildMixVariablesAndPreview(nextCount, view.mix, view.gen);
        for (const el of labels) {
          if (el.dataset.dirText === 'sPreview' || el.dataset.dirText === 'mPreview') el.textContent = mixSummary(preview, el.dataset.dirText[0]);
        }
        renderMixCountsBox('s', { ...view, count: nextCount });
        renderMixCountsBox('m', { ...view, count: nextCount });
      }
      for (const b of buttons) {
        const { dirAction: act, dirValue: val, dirNumber: dn } = b.dataset;
        if (act === 'count') b.setAttribute('aria-pressed', String(nextCount === Number(val)));
        else if (act === 'v23-doubleBackMaxCount') {
          const isAll = val === 'all', u = view.engine === '多格' ? '页' : '张';
          b.hidden = !isAll && dbB.maxClean > 0 && Number(val) >= dbB.maxClean;
          b.textContent = isAll ? (dbB.maxClean > 0 ? `全部配背面 (${dbB.maxClean}${u})` : '全部配背面') : `${val} ${u}`;
          b.disabled = !view.writable || dbB.maxClean <= 0 || (!isAll && Number(val) > dbB.maxClean);
          b.setAttribute('aria-pressed', String(dbB.maxClean > 0 && (isAll ? dbCur === dbB.maxClean : (dbCur === Number(val) && dbCur < dbB.maxClean))));
        } else if (act === 'v23-db-step') {
          b.disabled = !view.writable || dbB.maxClean <= 0 || (Number(val) < 0 ? dbCur <= 1 : dbCur >= dbB.maxClean);
        } else if (act === 'step') {
          const isCount = dn === 'count', isEggC = dn === 'eggCount';
          const lo = (isCount || isEggC) ? 1 : 0, hi = isCount ? 30 : (isEggC ? 5 : maxC);
          b.disabled = !view.writable || (Number(val) < 0 ? eff[dn] <= lo : eff[dn] >= hi);
        }
      }
    }
    function flushPendingStep() {
      if (!pendingStep) return;
      const job = pendingStep;
      clearPendingStep();
      if (!view || job.value === view[job.kind]) return;
      return apply({ kind: job.kind, value: job.value });
    }
    function queueStep(kind, delta) {
      if (!view || !view.writable) return;
      if (pendingStep && pendingStep.kind !== kind && flushPendingStep()?.ok === false) return;
      if (!view || !view.writable) return;
      const isCount = kind === 'count', isEggC = kind === 'eggCount';
      const lo = (isCount || isEggC) ? 1 : 0, hi = isCount ? 30 : (isEggC ? 5 : Math.ceil(view.count / 2));
      const base = pendingStep ? pendingStep.value : view[kind];
      if (!Number.isInteger(base)) return;
      const nextVal = Math.max(lo, Math.min(hi, base + delta));
      if (nextVal === base) return;
      pendingStep = { kind, value: nextVal };
      applyOptimisticStep(kind, nextVal);
      if (stepTimer) clearTimeout(stepTimer);
      stepTimer = setTimeout(flushPendingStep, 260);
    }
    function closeHelp() {
      OverlayStack.remove('director-help');
      if (help.open && typeof help.close === 'function') help.close();
      else help.removeAttribute('open');
      helpKey = '';
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      opener = null;
    }
    function showHelp(key, source) {
      if (!opener) opener = source;
      const directory = key === 'directory';
      if (!directory) helpKey = HELP_INDEX_MAP.has(key) ? key : 'overview';
      const at = HELP_INDEX_MAP.get(helpKey) || 0;
      const item = HELP_CATALOG[at], size = HELP_CATALOG.length;
      const nav = (delta, title) => button('help', HELP_CATALOG[(at + delta + size) % size].key, title);
      const hint = directory ? '' : buildLiveHelpHint(helpKey, DirectorBridge.capture({ readonly: true }));
      const list = entries => '<ul>' + entries.map(line => `<li>${escapeHtml(line)}</li>`).join('') + '</ul>';
      const body = directory ? '<div class="fg-dir-tools">' + F.list(view).map(f => button('jump', f.id, escapeHtml(f.label))).join('') + '</div>' + [...new Set(HELP_CATALOG.map(h => h.cat))].map(cat =>
        `<h3>${escapeHtml(cat)}</h3><div class="fg-dir-index">${HELP_CATALOG.filter(h => h.cat === cat)
          .map(h => button('help', h.key, escapeHtml(h.icon + ' ' + h.short), h.key === helpKey ? 'aria-current="true"' : '')).join('')}</div>`).join('') :
        `${hint ? `<div class="fg-dir-preview">${escapeHtml(hint)}</div>` : ''}
         <h3>核心效果</h3><p>${escapeHtml(item.effect)}</p>
         <h3>底层机制与开关联动</h3>${list(item.mech)}
         ${button('jump', item.key, '前往对应设置')}
         <h3>导演实战建议</h3><p>${escapeHtml(item.tip)}</p>`;
      help.innerHTML = `<section class="fg-dir-dialog">
        <header class="fg-dir-top">
          <h2 id="fg_director_help_title">${directory ? `📚 导演台 ${size} 项功能速查目录` : escapeHtml(item.icon + ' ' + item.title)}</h2>
          ${button('close-help', '', '×', 'aria-label="关闭说明"')}
        </header>
        <div class="fg-dir-scroll" tabindex="0">${body}</div>
        <footer class="fg-dir-top">${directory ? '选择一项查看详解' :
          nav(-1, '上一项') + `<span>${at + 1} / ${size}</span>` + nav(1, '下一项') + button('help', 'directory', '目录')}
          ${button('close-help', '', '知道了')}</footer></section>`;
      if (!help.open) {
        if (typeof help.showModal === 'function') help.showModal();
        else help.setAttribute('open', '');
      }
      help.querySelector('button')?.focus({ preventScroll: true });
      OverlayStack.push('director-help', closeHelp, () => Boolean(help.open || help.getAttribute('open') !== null));
    }

    function toolRow(v, status) {
      if (!v.toolCallGuide) return '';
      const on = v.toolCallGuide === 'on', partial = v.toolCallGuide === 'partial';
      const attrs = (pressed, locked = false) => `aria-pressed="${pressed}"${locked || !v.writable ? ' disabled' : ''}`;
      return `<div class="fg-dir-tools fg-dir-tool-row"><strong class="${partial ? 'fg-dir-tool-warn' : ''}">ToolCall · ${status}</strong>
        ${button('toolCallGuide', 'on', partial ? '一键全开修复' : '全开兼容', attrs(on))}
        ${button('toolCallGuide', 'off', partial ? '一键全关提速' : '全关提速', attrs(v.toolCallGuide === 'off'))}
        ${v.forcedTool == null ? '' : button('forcedTool', v.forcedTool ? 'off' : 'on',
          '#01 强制工具 · ' + (v.forcedTool ? '开' : '关'), attrs(v.forcedTool, !on))}</div>`;
    }
    function renderGenericQuickBar(next, tools) {
      const controls = next.controls || [], parts = [], dis = next.writable ? '' : ' disabled';
      for (const c of controls) {
        const cid = escapeHtml(c.id);
        if (c.kind === 'count') {
          const chips = Array.isArray(c.chips) && c.chips.length ? c.chips : GENERIC_COUNT_CHIPS;
          parts.push(`<div class="fg-dir-row">${chips.map(chip =>
            `<button type="button" data-dir-action="ctrl-count" data-dir-ctrl="${cid}" data-dir-value="${chip}" aria-pressed="${c.value === chip}"${dis}>${c.isEggCount ? '🎁' + chip : chip}</button>`
          ).join('')}${c.originalValue && c.value !== c.originalValue
            ? `<button type="button" data-dir-action="ctrl-restore-original" data-dir-ctrl="${cid}"${dis}>恢复原值</button>` : ''}</div>`);
        } else if (c.kind === 'exclusive') {
          parts.push(`<div class="fg-dir-segment">${c.options.map(o =>
            `<button type="button" data-dir-action="ctrl-exclusive" data-dir-ctrl="${cid}" data-dir-value="${escapeHtml(o.entryId)}" aria-pressed="${c.activeEntryId === o.entryId}"${dis}>${escapeHtml(o.label)}</button>`
          ).join('')}</div>`);
        } else if (c.kind === 'toggle' || c.kind === 'entry') {
          parts.push(`<button type="button" data-dir-action="ctrl-${c.kind}" data-dir-ctrl="${cid}" aria-pressed="${Boolean(c.enabled)}"${dis}>${escapeHtml(c.isEgg ? '彩蛋' : c.label)}</button>`);
        } else if (c.kind === 'wardrobe') {
          parts.push(`<div class="fg-dir-segment">${WARDROBE_MODE_TIERS.map(t =>
            `<button type="button" data-dir-action="ctrl-wardrobe-mode" data-dir-ctrl="${cid}" data-dir-value="${t.key}" aria-pressed="${c.mode === t.key}"${dis}>${t.label}</button>`
          ).join('')}</div>`);
        } else if (c.kind === 'egg-setup') parts.push(`<button type="button" data-dir-action="director">彩蛋·未配置</button>`);
      }
      genQuickBar.innerHTML = parts.join('') + tools;
    }
    function renderGenericPane(next, tools) {
      const controls = next.controls || [], dis = next.writable ? '' : ' disabled', cards = [], featureRows = [];
      for (const c of controls) {
        const cid = escapeHtml(c.id);
        if (c.kind === 'count') {
          const chips = Array.isArray(c.chips) && c.chips.length ? c.chips : GENERIC_COUNT_CHIPS;
          const isCustomOpen = customCountOpenId === c.id, isLong = c.value.length > 10, modified = Boolean(c.originalValue && c.value !== c.originalValue);
          cards.push(`<section class="fg-dir-card"><div class="fg-dir-top"><h3>${escapeHtml(c.label)}</h3><span class="fg-dir-val-tag">${escapeHtml(isLong ? '自然语言策略' : '当前 ' + c.value)}</span></div>
            ${isLong ? `<div class="fg-dir-caption fg-dir-quote">${escapeHtml(c.value)}</div>` : ''}
            <div class="fg-dir-gen-chips">${chips.map(chip => `<button type="button" data-dir-action="ctrl-count" data-dir-ctrl="${cid}" data-dir-value="${chip}" aria-pressed="${c.value === chip}"${dis}>${chip}</button>`).join('')}
              <button type="button" data-dir-action="ctrl-custom-open" data-dir-ctrl="${cid}" aria-pressed="${isCustomOpen || !chips.includes(c.value)}"${dis}>自定义</button></div>
            ${isCustomOpen ? `<div class="fg-dir-custom-box"><input type="text" class="fg-dir-custom-input" data-dir-custom-input="${cid}" value="${escapeHtml(c.value)}" placeholder="输入数量或策略"${dis}/>
              <div class="fg-dir-row fg-dir-custom-acts"><button type="button" data-dir-action="ctrl-custom-cancel" data-dir-ctrl="${cid}">取消</button><button type="button" data-dir-action="ctrl-custom-apply" data-dir-ctrl="${cid}" class="fg-dir-primary"${dis}>应用</button></div></div>` : ''}
            ${modified ? `<div class="fg-dir-top fg-dir-divider"><span class="fg-dir-note">原值：${escapeHtml(c.originalValue.slice(0, 26))}</span><button type="button" data-dir-action="ctrl-restore-original" data-dir-ctrl="${cid}"${dis}>恢复原策略</button></div>` : ''}</section>`);
        } else if (c.kind === 'egg-setup') {
          const open = eggSetupOpenId === c.id;
          cards.push(`<section class="fg-dir-card"><div class="fg-dir-top"><h3>${escapeHtml(c.label)}</h3><span class="fg-dir-val-tag">未配置</span></div>
            ${open ? `<div class="fg-dir-row fg-dir-custom-acts"><button type="button" data-dir-action="ctrl-egg-setup-cancel" data-dir-ctrl="${cid}">取消</button><button type="button" data-dir-action="ctrl-egg-setup" data-dir-ctrl="${cid}" data-dir-value="关"${dis}>设为关</button><button type="button" data-dir-action="ctrl-egg-setup" data-dir-ctrl="${cid}" data-dir-value="开" class="fg-dir-primary"${dis}>设为开</button></div>` :
              `<button type="button" data-dir-action="ctrl-egg-setup-open" data-dir-ctrl="${cid}"${dis}>配置彩蛋开关</button>`}</section>`);
        } else if (c.isEgg && (c.kind === 'toggle' || c.kind === 'entry')) {
          cards.push(`<section class="fg-dir-card"><div class="fg-dir-top"><h3>${escapeHtml(c.label)}</h3><button type="button" data-dir-action="ctrl-${c.kind}" data-dir-ctrl="${cid}" aria-pressed="${Boolean(c.enabled)}"${dis}>${c.enabled ? '已开启' : '已关闭'}</button></div></section>`);
        } else if (c.kind === 'wardrobe') {
          cards.push(`<section class="fg-dir-card"><div class="fg-dir-row"><h3>👗 ${escapeHtml(c.label)}</h3></div>
            <div class="fg-dir-pol-tiers">${WARDROBE_MODE_TIERS.map(t => `<button type="button" data-dir-action="ctrl-wardrobe-mode" data-dir-ctrl="${cid}" data-dir-value="${t.key}" aria-pressed="${c.mode === t.key}"${dis}>${t.label}</button>`).join('')}</div></section>`);
        } else if (c.kind === 'exclusive') {
          featureRows.push(`<div class="fg-dir-feat-blk"><div class="fg-dir-top"><h3>${escapeHtml(c.label)}</h3></div>
            <div class="fg-dir-exclusive">${c.options.map(o => `<button type="button" data-dir-action="ctrl-exclusive" data-dir-ctrl="${cid}" data-dir-value="${escapeHtml(o.entryId)}" aria-pressed="${c.activeEntryId === o.entryId}"${dis}>${escapeHtml(o.label)}</button>`).join('')}</div></div>`);
        } else if (c.kind === 'toggle' || c.kind === 'entry') {
          featureRows.push(`<div class="fg-dir-top${featureRows.length ? ' fg-dir-divider' : ''}"><span class="fg-dir-feat-lbl">${escapeHtml(c.label)}</span><button type="button" data-dir-action="ctrl-${c.kind}" data-dir-ctrl="${cid}" aria-pressed="${Boolean(c.enabled)}"${dis}>${c.enabled ? '已开启' : '已关闭'}</button></div>`);
        }
      }
      if (featureRows.length) cards.splice(cards.length > 0 ? 1 : 0, 0, `<section class="fg-dir-card">${featureRows.join('')}</section>`);
      genGrid.classList.toggle('single', cards.length <= 1);
      genGrid.innerHTML = tools + cards.join('');
    }

    const byId = id => modal.querySelector('#fg_dir_' + id);

    function renderDirGlobalRow2(v, summary) {
      const host = byId('global_hanger_row2');
      if (!host) return;
      const gMode = summary.globalHangerMode || ({ 内衣走光: 'lingerie_peek', 色气暴改: 'erotic', 直球走光: 'direct_peek', 泳装: 'theme:swimsuit' }[v.wardrobeMode] || '');
      const activeKey = WardrobeThemes.normalizeHangerKey(gMode || 'base') || 'base';
      const atk = activeKey.startsWith('theme:') ? activeKey : '';
      const totalOv = Number(summary.totalOverrides) || 0;
      const activeChip = atk ? `<button type="button" class="fg-wd-theme-active" data-dir-action="dir-wd-theme" data-dir-value="${escapeHtml(atk)}" aria-pressed="true">${escapeHtml(WardrobeThemes.getHangerLabel(atk))}</button>` : '';
      const row2 = `<div class="fg-wd-hanger-row2">${activeChip}
        ${button('dir-wd-toggle-themes', '', `🎭 挑二游皮肤${dirThemeOpen ? ' ▴' : ' (20款) ▾'}`, `aria-pressed="${dirThemeOpen}"`)}
        ${button('dir-wd-random', '', '🎲 随机抽皮肤')}
        ${activeKey !== 'base' ? button('dir-wd-redraw', activeKey, '🔄 下轮重做新款') : ''}
        ${totalOv > 0 ? button('dir-wd-reset-follow', '', `🔗 全员恢复跟随全局 (${totalOv}人)`, 'class="fg-dir-primary"') : button('dir-wd-reset-follow', '', '🔗 全员已跟随全局', 'disabled class="fg-wd-muted-btn"')}</div>`;
      if (!dirThemeOpen) { host.innerHTML = row2; return; }
      const groupsHtml = WardrobeThemes.THEME_GROUPS.map(([gid, gt]) => `<div class="fg-wd-theme-grp"><b>${escapeHtml(gt)}</b><div class="fg-wd-theme-chips">${
        WardrobeThemes.BUILTIN_THEME_KEYS.filter(k => WardrobeThemes.THEME_RECIPES[k].group === gid).map(k =>
          button('dir-wd-theme', k, WardrobeThemes.THEME_RECIPES[k].label, `aria-pressed="${activeKey === k}"`)
        ).join('')}</div></div>`).join('');
      const customBox = `<div class="fg-wd-theme-custom"><input type="text" maxlength="10" id="fg_dir_custom_theme_inp" data-dir-custom-theme="1" placeholder="✏️ 自定义2~10字主题（如 温泉浴巾、海盗船长）" aria-label="自定义服装主题">${button('dir-wd-custom', '', '定做此主题')}</div>`;
      host.innerHTML = `${row2}<div class="fg-wd-theme-drawer">${groupsHtml}${customBox}</div>`;
    }

    function renderSceneSummaryStrip(summary) {
      const host = byId('scene_strip');
      if (!host) return;
      const sp = String(summary.scenePrompt || '').trim();
      const props = Array.isArray(summary.activeProps) ? summary.activeProps : [];
      const sceneTxt = sp ? `${summary.sceneLocked ? '🔒' : ''}${sp.length > 34 ? sp.slice(0, 34) + '…' : sp}` : '随正文发挥';
      const propTxt = props.length ? `${props.length} 人手持道具` : '无临时道具';
      host.innerHTML = `<span class="fg-dir-scene-text">🏞️ 背景：<b>${escapeHtml(sceneTxt)}</b> · 🎒 ${escapeHtml(propTxt)}</span>${button('wardrobe-crew', '', '管理', 'class="fg-dir-chip"')}`;
    }

    function renderQuickCastList(summary) {
      renderSceneSummaryStrip(summary);
      const host = byId('quickcast_body');
      if (!host) return;
      const all = Array.isArray(summary.quickRoles) ? summary.quickRoles : [];
      const bar = byId('qc_bar'), more = byId('qc_more');
      bar.hidden = all.length <= 6;
      if (bar.hidden) {
        clearTimeout(qcFilterTimer);
        byId('qc_filter').value = qcFilter = '';
      }
      more.hidden = !!qcFilter.trim();
      more.textContent = qcShowAll ? '收起' : `展开其余 ${Math.max(0, all.length - 6)} 人`;
      if (!all.length) {
        host.innerHTML = '<div class="fg-dir-note">当前聊天还没有识别到出场角色。发一段剧情后会自动出现在这里，也可以点下方按钮手动添加。</div>';
        return;
      }
      const q = qcFilter.trim().toLowerCase();
      const filtered = q ? all.filter(r => r.name.toLowerCase().includes(q) || (r.actorName || '').toLowerCase().includes(q)) : all;
      const shown = (qcShowAll || q || filtered.length <= 6) ? filtered : filtered.slice(0, 6);
      const optsFor = ov => {
        const base = [
          ['follow', '🔗 跟随全局'],
          ['original', '🛡️ 锁正常穿(免改)'],
          ['lingerie_peek', '🎀 单独内衣走光'],
          ['erotic', '🔥 单独真空擦边'],
          ['direct_peek', '💋 单独真空直球'],
        ];
        if (ov && ov.startsWith('theme:')) base.push([ov, WardrobeThemes.getHangerLabel(ov)]);
        base.push(['__open_crew__', '🎭 去衣柜挑专属皮肤…']);
        return base.map(([k, lbl]) => `<option value="${escapeHtml(k)}"${ov === k ? ' selected' : ''}>${escapeHtml(lbl)}</option>`).join('');
      };
      host.innerHTML = shown.map(r => {
        const badge = r.castStatus === 'canon' && r.actorName
          ? `🌟 动漫原角色：${r.actorName}`
          : r.actorName ? `🎭 借动漫脸：${r.actorName}` : '🧬 原创长相';
        const thumbUrl = r.ctag && cfg.wardrobeShowThumbnails !== false && typeof getThumbUrl === 'function' ? getThumbUrl(r.ctag) : '';
        const avHtml = thumbUrl ? `<img src="${escapeHtml(thumbUrl)}" alt="" loading="lazy">` : escapeHtml([...r.name][0] || '?');
        return `<div class="fg-dir-qc-row">
          <div class="fg-dir-qc-left">
            <div class="fg-dir-qc-av">${avHtml}</div>
            <div class="fg-dir-qc-meta">
              <div class="fg-dir-qc-name">${escapeHtml(r.name)}${r.present ? '<span class="fg-dir-qc-here">在场</span>' : ''}</div>
              <div class="fg-dir-qc-badge">${escapeHtml(badge)}</div>
            </div>
          </div>
          <div class="fg-dir-qc-acts">
            ${button('dir-qc-pick', escapeHtml(r.name), r.actorName ? '🎭 换脸' : '🎭 挑脸')}
            <select class="fg-dir-qc-select" data-dir-qc-outfit="${escapeHtml(r.name)}" aria-label="${escapeHtml(r.name)}穿衣">${optsFor(r.outfitOverride || 'follow')}</select>
          </div>
        </div>`;
      }).join('');
    }

    function renderMixCountsBox(scope, v) {
      const host = byId(scope + '_counts_box');
      if (!host) return;
      const mix = v?.mix;
      if (!mix || v.custom?.includes(scope)) { host.innerHTML = ''; return; }
      const catalog = scope === 's' ? SINGLE_MIX_CATALOG : MANGA_MIX_CATALOG;
      const items = [
        ...(mix[scope + 'Base'] ? [{ id: 'base', label: scope === 's' ? '普通插画' : '普通漫画' }] : []),
        ...catalog.filter(c => mix[scope + 'Carriers'].includes(c.id)).map(c => ({ id: c.id, label: c.icon + c.short })),
      ];
      if (items.length <= 1) { host.innerHTML = ''; return; }
      const counts = mix[scope + 'Counts'] || {};
      const lockedKeys = Object.keys(counts);
      const N = v.count || 7, unit = scope === 's' ? '张' : '页';
      const dis = (!v.writable || v.adapter !== 'dual-core') ? ' disabled' : '';
      const preview = buildMixVariablesAndPreview(N, mix, v.gen)[scope];
      const chips = items.map(it => {
        const locked = Object.hasOwn(counts, it.id);
        const val = locked ? counts[it.id] : null;
        const effVal = locked && preview?.counts && Object.hasOwn(preview.counts, it.id) ? preview.counts[it.id] : val;
        const chipLbl = !locked ? '自动' : (effVal !== val ? `${effVal}${unit}(锁${val})` : `${val}${unit}`);
        return `<span class="fg-dir-cnt-chip${locked ? ' is-locked' : ''}"><span>${escapeHtml(it.label)}</span>` +
          button('mix', `count:${it.id}:-1`, '−', `data-dir-scope="${scope}" aria-label="减少${escapeHtml(it.label)}"${dis || (locked && effVal <= 0 ? ' disabled' : '')}`) +
          button('mix', `count:${it.id}:auto`, chipLbl, `data-dir-scope="${scope}" title="${locked ? '点击恢复自动' : '未锁定，按剩余自动补齐'}"${dis || (!locked ? ' disabled' : '')}`) +
          button('mix', `count:${it.id}:+1`, '+', `data-dir-scope="${scope}" aria-label="增加${escapeHtml(it.label)}"${dis || (locked && val >= N ? ' disabled' : '')}`) +
          '</span>';
      }).join('');
      const warn = preview?.overflow
        ? `<p class="fg-dir-note fg-dir-warn">⚠️ 已锁定总和（${preview.rawLockedSum}${unit}）超过当前总张数（${N}${unit}），超出部分已按顺序自动截断封顶为 ${N}${unit}！</p>` : '';
      host.innerHTML = `<div class="fg-dir-divider"><div class="fg-dir-top"><b>🎯 自由配张数（未锁项自动补齐）</b>` +
        (lockedKeys.length ? button('mix', 'count:all:auto', '🔄 全部恢复自动比例', `data-dir-scope="${scope}" class="fg-dir-chip"${dis}`) : '') +
        `</div><div class="fg-dir-cnt-list">${chips}</div>${warn}</div>`;
    }

    function renderCustomCatChipsHtml(v23, dis) {
      const cats = v23.globalAutoCats || D.DEFAULT_CUSTOM_AUTO_CATS;
      const chips = D.DOUJIN_GENRE_LIBRARY.map(c =>
        button('v23-autocat-toggle', c.id, `${c.icon}${c.label}`, `aria-pressed="${cats.includes(c.id)}" class="fg-dir-chip"${dis}`)
      ).join('');
      return `<div class="fg-dir-subbox"><div class="fg-dir-top"><b>🎯 限定轮换大类池（已选 ${cats.length} 类 · ${cats.length * 20} 题）</b><span class="fg-dir-note">同轮优先不撞大类</span></div><div class="fg-dir-chips-bar">${chips}</div></div>`;
    }

    function renderGlobalAutoCatPool(v, v23) {
      const host = byId('autocat_pool');
      if (!host) return;
      const on = v23.globalAutoCat === 'custom';
      host.hidden = !on;
      if (!on) { host.innerHTML = ''; return; }
      const dis = (!v.writable || v.adapter !== 'dual-core') ? ' disabled' : '';
      host.innerHTML = renderCustomCatChipsHtml(v23, dis);
    }

    function renderGlobalRollPreview(v, v23, dbCur) {
      const host = byId('global_roll_preview');
      if (!host) return;
      const showPrev = Boolean(v23.globalAutoCat) && (v23.doubleBackAssignMode === 'unified' || v23.eggDoubleBack);
      host.hidden = !showPrev;
      if (!showPrev) { host.innerHTML = ''; return; }
      const items = (v23.doubleBackAssignMode === 'unified' && dbCur >= 2 && v23.globalRolledGenres.length >= 2)
        ? v23.globalRolledGenres.slice(0, dbCur)
        : [v23.globalRolledGenres[0] || v.spicyGenre || '百变混搭'];
      const lines = items.map((g, i) => {
        const c = D.DOUJIN_CAT_MAP.get(D.DOUJIN_THEME_CAT_MAP.get(g));
        const tag = c ? `${c.icon}${c.label} · ` : '';
        return `<div>${items.length > 1 ? `<b>#${i + 1}</b> ` : ''}${escapeHtml(tag + g)}</div>`;
      }).join('');
      host.innerHTML = `<div class="fg-dir-note">🎲 本轮已自动抽签（生图完成后自动换新，不占用下方自定义框）：</div>${lines}`;
    }

    function renderDbPerSlotBox(v, v23, dbCur) {
      const host = byId('db_slots_body');
      if (!host) return;
      if (v23.backCardMode !== 'double' || v23.doubleBackAssignMode !== 'per_slot' || dbCur <= 0 || v.gen < 34) {
        host.innerHTML = ''; return;
      }
      const dis = (!v.writable || v.adapter !== 'dual-core') ? ' disabled' : '';
      const catCnt = (v23.globalAutoCats || D.DEFAULT_CUSTOM_AUTO_CATS).length;
      const autoOpts = cur => [
        ['', '📌固定/随全局'],
        ['all', '🎲全16类320题(不撞大类)'],
        ['custom', `🎯限定自选池(${catCnt}类)`],
        ...D.DOUJIN_GENRE_LIBRARY.map(c => [c.id, `🎲${c.icon}${c.label}(20题)`]),
      ].map(([k, l]) => `<option value="${k}"${cur === k ? ' selected' : ''}>${escapeHtml(l)}</option>`).join('');
      const optList = (map, cur, followLbl) =>
        `<option value="follow"${cur === 'follow' ? ' selected' : ''}>${followLbl}</option>` +
        Object.entries(map).map(([k, l]) => `<option value="${escapeHtml(k)}"${cur === k ? ' selected' : ''}>${escapeHtml(l)}</option>`).join('');
      let anyCustomSlot = false;
      const rows = Array.from({ length: dbCur }, (_, i) => {
        const sl = v23.doubleBackSlots?.[i] || { flavor: 'follow', autoCat: '', genre: 'follow', cast: 'follow', attire: 'follow' };
        if (sl.autoCat === 'custom') anyCustomSlot = true;
        const open = expandedDbSlots.has(i);
        const effFl = sl.flavor !== 'follow' ? sl.flavor : v23.doubleBackFlavor;
        const spicyOn = effFl === 'secret_spicy' || effFl === 'mix3';
        const catObj = sl.autoCat === 'all' ? { icon: '🎲', label: '全320题' }
          : sl.autoCat === 'custom' ? { icon: '🎯', label: `限定${catCnt}类池` }
          : D.DOUJIN_CAT_MAP.get(sl.autoCat);
        const gTxt = sl.genre !== 'follow' ? sl.genre : `跟随兜底：${v23.globalRolledGenres?.[i] || v.spicyGenre || '百变混搭'}`;
        const themeLine = spicyOn
          ? ((catObj ? `${catObj.icon}${catObj.label} · ` : '') + gTxt)
          : '常规画面反差（不走本子题材）';
        const spDis = dis || (sl.flavor !== 'follow' && !spicyOn ? ' disabled' : '');
        return `<div class="fg-dir-db-slot">
          <div class="fg-dir-db-slot-hd">
            <span class="fg-dir-db-slot-ttl"><b>#${i + 1}</b> <span class="fg-dir-db-slot-fl">${escapeHtml(DB_SHORT_FL[effFl] || effFl)}</span></span>
            <span class="fg-dir-row">${button('v23-db-slot-roll', i, '🎲 换一签', `class="fg-dir-chip"${dis}`)}${button('dir-db-slot-toggle', i, open ? '收起 ▴' : '编辑 ▾', 'class="fg-dir-chip"')}</span>
          </div>
          <div class="fg-dir-db-slot-theme">${escapeHtml(themeLine)}</div>
          <div class="fg-dir-db-slot-detail" data-dir-db-slot-detail="${i}"${open ? '' : ' hidden'}>
            <div class="fg-dir-db-slot-grid">
              <select class="fg-dir-qc-select" data-dir-db-slot-field="flavor" data-dir-slot-idx="${i}" aria-label="背面#${i + 1}风味"${dis}>${optList(D.doubleFlavors, sl.flavor, '🔗 风味随全局')}</select>
              <select class="fg-dir-qc-select" data-dir-db-slot-autocat="${i}" aria-label="背面#${i + 1}自动洗牌大类"${spDis}>${autoOpts(sl.autoCat || '')}</select>
              <select class="fg-dir-qc-select" data-dir-db-slot-field="cast" data-dir-slot-idx="${i}" aria-label="背面#${i + 1}人数"${spDis}>${optList(D.SPICY_CASTS, sl.cast, '🔗 人数随全局')}</select>
              <select class="fg-dir-qc-select" data-dir-db-slot-field="attire" data-dir-slot-idx="${i}" aria-label="背面#${i + 1}战袍"${spDis}>${optList(D.SPICY_ATTIRES, sl.attire, '🔗 战袍随全局')}</select>
            </div>
            <div class="fg-wd-theme-custom"><input type="text" maxlength="40" data-dir-db-slot-genre="${i}" value="${escapeHtml(sl.genre === 'follow' ? '' : sl.genre)}" placeholder="留空随全局，或填专属题材"${spDis}>${button('v23-db-slot-genre-apply', i, '应用', spDis)}</div>
          </div>
        </div>`;
      }).join('');
      const poolBox = anyCustomSlot ? renderCustomCatChipsHtml(v23, dis) : '';
      host.innerHTML = `<div class="fg-dir-subbox"><div class="fg-dir-top"><b>🎯 背面 #1~#${dbCur} 逐张独立配置</b>${button('v23-db-roll-all', '', `🎲 一键不重样抽齐 #1~#${dbCur}`, `class="fg-dir-chip"${dis}`)}</div>${rows}${poolBox}</div>`;
    }

    function renderSpicyLibraryBox(v) {
      const host = byId('spicy_lib_body'), btn = byId('spicy_lib_btn');
      if (btn) {
        btn.textContent = `📚 16大本子流派·320经典题材库 ${spicyLibOpen ? '▴' : '▾'}`;
        btn.setAttribute('aria-pressed', String(spicyLibOpen));
      }
      if (!host) return;
      host.hidden = !spicyLibOpen;
      if (!spicyLibOpen) { host.innerHTML = ''; return; }
      const dis = (!v.writable || v.adapter !== 'dual-core') ? ' disabled' : '';
      const v23 = D.normalizeV23Pref(cfg.directorV23);
      const dbB = v?.gen >= 32 ? D.computeCleanSingleSlotBounds(v.count || 7, v.mode, v.mix, v.gen) : { minClean: 0, maxClean: 0 };
      const dbCur = v23.backCardMode === 'double' && v23.doubleBackAssignMode === 'per_slot' ? Math.min(v23.doubleBackMaxCount, dbB.maxClean) : 0;
      if (spicyLibTarget !== 'global' && (!(Number.isInteger(+spicyLibTarget)) || +spicyLibTarget >= dbCur)) spicyLibTarget = 'global';
      const activeGenre = spicyLibTarget === 'global'
        ? v.spicyGenre
        : (v23.doubleBackSlots?.[+spicyLibTarget]?.genre || '');
      const targetBar = dbCur > 0
        ? `<div class="fg-dir-chips-bar"><span class="fg-dir-note">点选写入：</span>` +
          [['global', '🌐 全局默认'], ...Array.from({ length: dbCur }, (_, i) => [String(i), `🎯 背面#${i + 1}`])]
            .map(([k, lbl]) => button('dir-spicy-lib-target', k, lbl, `aria-pressed="${spicyLibTarget === k}" class="fg-dir-chip"`))
            .join('') + `</div>`
        : '';
      const cat = D.DOUJIN_CAT_MAP.get(spicyLibCat) || D.DOUJIN_GENRE_LIBRARY[0];
      const tabs = D.DOUJIN_GENRE_LIBRARY.map(c =>
        button('dir-spicy-lib-cat', c.id, `${c.icon}${c.label}`, `aria-pressed="${c.id === cat.id}" class="fg-dir-chip"`)
      ).join('');
      const items = cat.themes.map(t =>
        button('dir-spicy-lib-pick', escapeHtml(t), escapeHtml(t), `aria-pressed="${activeGenre === t}" class="fg-dir-chip"${dis}`)
      ).join('');
      host.innerHTML = `<div class="fg-dir-subbox">${targetBar}<div class="fg-dir-chips-bar">${tabs}</div><p class="fg-dir-note">${escapeHtml(cat.rule)}</p><div class="fg-dir-chips-bar">${items}</div></div>`;
    }

    function renderEggCarriersBox(v, v23) {
      const host = byId('egg_carriers_body');
      if (!host) return;
      const dis = (!v.writable || v.adapter !== 'dual-core') ? ' disabled' : '';
      const M = v.eggCount || 1;
      const mode = v23.eggAssignMode || 'unified';
      if (mode === 'unified') {
        const activeUnified = (v.egg === '开' && v.eggMode) ? v.eggMode : v23.eggUnifiedCarrier;
        host.innerHTML = `<div class="fg-dir-egg-grid">${EGG_CARRIER_CATALOG.map(c =>
          button('v23-egg-unified', c.key, `${c.icon} ${c.label}`, `aria-pressed="${activeUnified === c.key}" title="${escapeHtml(c.desc)}"${dis}`)
        ).join('')}</div>`;
      } else if (mode === 'rotate' || mode === 'pool_shuffle') {
        const pool = v23.eggPoolCarriers;
        const curSlots = D.resolveEggSlotCarriers(M, v23, cfg.directorEggRotIdx || 0);
        const curText = curSlots.map((k, i) => {
          const c = EGG_CARRIER_CATALOG.find(x => x.key === k);
          return `${M > 1 ? `第${i + 1}张:` : ''}${c ? c.icon + c.label : k}`;
        }).join(' · ');
        host.innerHTML = `<div class="fg-dir-egg-grid">${EGG_CARRIER_CATALOG.map(c =>
          button('v23-egg-pool', c.key, `${c.icon} ${c.label}`, `aria-pressed="${pool.includes(c.key)}" title="${escapeHtml(c.desc)}"${dis}`)
        ).join('')}</div>
        <div class="fg-dir-top fg-dir-divider"><span class="fg-dir-note">本次抽签：${escapeHtml(curText)}</span>${button('v23-egg-roll', '', '🎲 换一签', dis)}</div>`;
      } else {
        host.innerHTML = `<div class="fg-dir-egg-slots">${Array.from({ length: M }, (_, i) => {
          const picked = v23.eggPerSlotCarriers[i] || '纯画作';
          return `<div class="fg-dir-egg-slot-row"><b>🎁 彩蛋第 ${i + 1} 张</b>
            <select class="fg-dir-qc-select" data-dir-egg-slot="${i}" aria-label="彩蛋第${i + 1}张载体"${dis}>
              ${EGG_CARRIER_CATALOG.map(c => `<option value="${escapeHtml(c.key)}"${picked === c.key ? ' selected' : ''}>${c.icon} ${escapeHtml(c.label)} — ${escapeHtml(c.desc.slice(0, 14))}</option>`).join('')}
            </select></div>`;
        }).join('')}</div>`;
      }
    }

    async function applyDirGlobalTheme(themeKey) {
      const chatKey = Chatu8SnsStore.getCurrentChatKey();
      const st = await WardrobeCasting.loadChatStore(chatKey);
      st.globalHangerMode = themeKey;
      WardrobeCasting.clearGlobalRandomOverrides(st);
      await WardrobeCasting.saveChatStore(st);
      const targetPresetMode = themeKey === 'theme:swimsuit' ? '泳装' : '原装';
      if (view?.connected && view.writable && view.adapter === 'dual-core' && view.wardrobeMode !== targetPresetMode) {
        const r = DirectorBridge.applyCombo(view, { wardrobeMode: targetPresetMode }, '全局皮肤联动', { fromWardrobeUi: true });
        if (r?.view) view = r.view;
      }
      WardrobeUI.syncStatusEntry();
      sync(DirectorBridge.capture());
      flash('🎭 全局皮肤已切换为 ' + WardrobeThemes.getHangerLabel(themeKey));
    }

    async function runDirWardrobeAction(kind, value) {
      const chatKey = Chatu8SnsStore.getCurrentChatKey();
      if (kind === 'dir-wd-toggle-themes') { dirThemeOpen = !dirThemeOpen; sync(view); return; }
      if (kind === 'dir-wd-theme') return applyDirGlobalTheme(value);
      if (kind === 'dir-wd-custom') {
        const ck = WardrobeThemes.makeCustomThemeKey(modal.querySelector('#fg_dir_custom_theme_inp')?.value || '');
        if (!ck) return flash('请输入 2~10 个字的自定义服装主题（如 温泉浴巾、海盗船长）', true);
        dirThemeOpen = false;
        return applyDirGlobalTheme(ck);
      }
      if (kind === 'dir-wd-random') {
        const st = await WardrobeCasting.loadChatStore(chatKey);
        const presentNames = WardrobeCasting.chatSummary().presentNames;
        const roleNames = Array.isArray(presentNames) && presentNames.length ? presentNames : Object.keys(st.roles || {});
        const effGender = st.globalWardrobeGender || view?.wardrobeGender || '仅女角';
        const res = WardrobeCasting.applyGlobalRandomThemes(st, roleNames, effGender);
        if (res.multi) {
          await WardrobeCasting.saveChatStore(st);
          WardrobeUI.syncStatusEntry();
          scheduleSync(80, '随机抽皮肤', false);
          sync(DirectorBridge.capture());
          flash('🎲 已随机抽取不重样皮肤：' + Object.entries(res.pickedMap).map(([n, k]) => `${n}→${WardrobeThemes.getHangerLabel(k)}`).join('、'));
          return;
        }
        return applyDirGlobalTheme(res.pickedKey);
      }
      if (kind === 'dir-wd-redraw') {
        const res = await WardrobeCasting.redrawGlobalActiveHangers(chatKey);
        sync(DirectorBridge.capture());
        flash(res?.count ? `🔄 已标记 ${res.count} 名角色当前衣架下轮重做新款` : '当前没有需要重做的非日常衣架');
        return;
      }
      if (kind === 'dir-wd-reset-follow') {
        const res = await WardrobeCasting.resetAllOverridesToFollow(chatKey);
        WardrobeUI.syncStatusEntry();
        sync(DirectorBridge.capture());
        flash(res?.count ? `🔗 已将 ${res.count} 名角色全部恢复跟随全局穿衣` : '全员已处于跟随全局状态');
      }
    }

    function sync(next) {
      const presetKey = [next.adapter, next.presetName, chatSessionEpoch].join(':');
      if (presetKey !== lastPresetKey) {
        customCountOpenId = eggSetupOpenId = '';
        clearTimeout(qcFilterTimer);
        byId('qc_filter').value = qcFilter = '';
        qcShowAll = false;
        lastPresetKey = presetKey;
      }
      view = next;
      const { writable, connected, engine, mode, count, mix, gen, climax, eggMode } = view;
      const dual = view.adapter === 'dual-core', generic = connected && !dual, multi = engine === '多格';
      if (dual && engine && !engPreviewSticky) viewEngine = engine;
      const engDiff = dual && viewEngine !== engine;
      const cap = capabilities(dual ? gen : 0), max = Math.ceil((count || 7) / 2);
      const v23 = D.normalizeV23Pref(cfg.directorV23);
      const wdSummary = WardrobeCasting.chatSummary();
      if (wdSummary.present == null) hydrateQuickCastIfNeeded();
      const states = F.resolveFeatureState(view, cfg, { ...wdSummary, materials: eggCfg.enabled });
      renderDirGlobalRow2(view, wdSummary);
      renderQuickCastList(wdSummary);
      renderEggCarriersBox(view, v23);
      renderMixCountsBox('s', view);
      renderMixCountsBox('m', view);

      for (const cb of pane.querySelectorAll('[data-dir-wd-cfg]')) cb.checked = cfg[cb.dataset.dirWdCfg] !== false;
      const customLingerieEl = pane.querySelector('#fg_dir_lingerie_custom');
      if (customLingerieEl && topDoc.activeElement !== customLingerieEl) customLingerieEl.value = v23.lingerieCustomText || '';
      const customEggEl = pane.querySelector('#fg_dir_egg_custom');
      if (customEggEl && topDoc.activeElement !== customEggEl) customEggEl.value = v23.eggCustomPrompt || '';
      const spEl = pane.querySelector('#fg_dir_spicy_custom');
      if (spEl) {
        spEl.placeholder = v23.globalAutoCat ? '✏️ 自定义固定题材（点应用将退出自动抽签）' : '✏️ 自定义题材(如 温泉魅魔姐妹)';
        if (topDoc.activeElement !== spEl) {
          spEl.value = (!v23.globalAutoCat && cap.spicyVars && !Object.hasOwn(D.SPICY_GENRES, view.spicyGenre)) ? (view.spicyGenre || '') : '';
        }
      }
      const gAutoEl = pane.querySelector('#fg_dir_global_autocat');
      if (gAutoEl) {
        gAutoEl.disabled = !dual || !writable;
        if (gAutoEl.value !== (v23.globalAutoCat || '')) gAutoEl.value = v23.globalAutoCat || '';
      }
      const dbB = cap.doubleBack ? D.computeCleanSingleSlotBounds(count || 7, mode, mix, gen) : { minClean: 0, maxClean: 0 };
      const dbCur = Math.min(v23.doubleBackMaxCount, dbB.maxClean);
      renderGlobalAutoCatPool(view, v23);
      renderGlobalRollPreview(view, v23, dbCur);
      renderDbPerSlotBox(view, v23, dbCur);
      renderSpicyLibraryBox(view);
      const dbGlobalBtn = byId('db_global_btn');
      if (dbGlobalBtn) {
        const gFl = DB_SHORT_FL[v23.doubleBackFlavor] || v23.doubleBackFlavor;
        dbGlobalBtn.textContent = `⚙️ 全局默认兜底（未单独指定的槽位跟随：${gFl}）${dbGlobalFallbackOpen ? ' ▴' : ' ▾'}`;
        dbGlobalBtn.setAttribute('aria-pressed', String(dbGlobalFallbackOpen));
      }
      const dbInp = pane.querySelector('[data-dir-db-input]');
      if (dbInp) {
        dbInp.max = String(Math.max(1, dbB.maxClean));
        dbInp.disabled = !dual || !writable || dbB.maxClean <= 0;
        const sv = dbB.maxClean > 0 ? String(dbCur) : '0';
        if (topDoc.activeElement !== dbInp && dbInp.value !== sv) dbInp.value = sv;
      }

      // 切换单格/多格网格：仅展示当前引擎的模式，彻底告别 14 按钮糊满屏
      const singleBox = byId('modes_single'), mangaBox = byId('modes_manga');
      if (singleBox && mangaBox) {
        singleBox.hidden = viewEngine !== '单格';
        mangaBox.hidden = viewEngine !== '多格';
      }
      for (const eb of pane.querySelectorAll('[data-dir-eng-btn]')) {
        eb.setAttribute('aria-pressed', String(eb.dataset.dirEngBtn === viewEngine));
      }

      const collapsed = cfg.directorQuickCollapsed;
      const light = !writable ? 'off' : view.schemaWarning || view.repairs || view.custom?.length ? 'warn' : 'ready';
      for (const root of [quick, pane]) root.dataset.dirLight = light;
      quick.hidden = !writable;
      collapse.setAttribute('aria-controls', dual ? 'fg_dir_quick_bar' : 'fg_dir_gen_quick_bar');
      collapse.setAttribute('aria-expanded', String(!collapsed));
      collapse.setAttribute('aria-label', collapsed ? '展开预设快捷卡' : '收起预设快捷卡');

      const gHanger = wdSummary.globalHangerMode || '';
      const isGlobalTheme = gHanger.startsWith('theme:');
      const isPeekMode = dual && !isGlobalTheme && ['内衣走光', '色气暴改', '直球走光'].includes(view.wardrobeMode);
      const isLingerie = dual && !isGlobalTheme && view.wardrobeMode === '内衣走光';
      const rotating = dual && mode?.endsWith('_轮换');
      const polInPool = rotating && mix && ((multi ? mix.mCarriers.includes('m_polaroid') : mix.sCarriers.includes('polaroid')));
      const folioInPool = rotating && mix && ((multi ? mix.mCarriers.includes('m_folio') : mix.sCarriers.includes('folio')));
      const curStandaloneKey = (dual && cap.perCarrierText && !rotating && mode !== '单格_杂志') ? (D.MODE_TO_CARRIER_KEY[mode] || '') : '';
      const cTextMap = cap.perCarrierText ? D.sanitizeCarrierTextMap(v23.carrierTextMap) : {};
      const curStandaloneState = curStandaloneKey ? (cTextMap[curStandaloneKey] || 'follow') : 'follow';
      const isPerSlot = cap.spicyVars && v23.backCardMode === 'double' && v23.doubleBackAssignMode === 'per_slot' && dbCur > 0;
      const eggNeedsSpicy = v23.eggDoubleBack && ['mix3', 'secret_spicy'].includes(v23.eggDoubleFlavor);
      const show = {
        pbOn:!cap.doubleBack || v23.backCardMode === 'text',
        dbOn:cap.doubleBack && v23.backCardMode === 'double',
        dbPerSlot:isPerSlot,
        dbGlobalToggle:isPerSlot,
        dbGlobalFlavor:!isPerSlot || dbGlobalFallbackOpen,
        dbSpicy:cap.spicyVars && (eggNeedsSpicy || (v23.backCardMode === 'double' && (isPerSlot ? dbGlobalFallbackOpen : ['mix3','secret_spicy'].includes(v23.doubleBackFlavor)))),
        dbEggBtn:cap.doubleBack && view.egg === '开',
        eggCustomOn:Boolean(v23.eggCustomPrompt),
        dbHint:cap.doubleBack && (v23.backCardMode === 'double' || v23.eggDoubleBack),
        expanded: !collapsed, dualExpanded: dual && !collapsed, genExpanded: generic && !collapsed,
        genConnected: generic, dualConnected: dual, notDual: !dual, temporary: view.temporary,
        toolCallGuide: states.toolCallGuide.supported,
        canUndo: view.canUndo, repair: dual && view.repairs, engPreviewDiff: engDiff,
        sMixActive: dual && !multi && rotating && !!mix, mMixActive: dual && multi && rotating && !!mix,
        polSubVisible: dual && !!view.polaroidStyle && (mode?.endsWith('_拍立得') || polInPool),
        folioSubVisible: dual && !!view.folioLayout && (mode?.endsWith('_手札') || folioInPool),
        standaloneCarrierTextVisible: Boolean(curStandaloneKey),
        standaloneCardOnlyBtn: Boolean(curStandaloneKey && D.CARD_TEXT_CARRIERS.has(curStandaloneKey)),
        climaxVisible: dual && multi && climax != null,
        eggCount: dual && view.eggCount != null, eggMode: dual && !!eggMode,
        wardrobe: cap.wardrobe,
        wdGenderVisible: Boolean(isGlobalTheme || (dual && view.wardrobeMode && view.wardrobeMode !== '原装')),
        peekQuotaVisible: isPeekMode,
        lingerieVisible: isLingerie,
      };
      const peekN = count || 7, peekK = D.resolvePeekQuotaCount(peekN, v23);
      const peekPreview = peekK >= peekN
        ? `💡 下次生图共 ${peekN} 张：全部 ${peekN} 张均优先采用走光窥视机位。`
        : `💡 下次生图共 ${peekN} 张：AI 会挑最自然的 ${peekK} 张打散拍走光，其余 ${peekN - peekK} 张正常平视拍剧情${view.wardrobeMode === '直球走光' ? `（仅这 ${peekK} 张触发意外失守）` : ''}。`;
      const flavorMeta = LINGERIE_FLAVORS.find(f => f.key === v23.lingerieFlavor) || LINGERIE_FLAVORS[0];
      const assignMeta = EGG_ASSIGN_MODES.find(m => m.key === v23.eggAssignMode) || EGG_ASSIGN_MODES[0];
      const polMeta = POLAROID_TIERS.find(t => t.key === view.polaroidStyle) || POLAROID_TIERS[2];
      const pbFlavorMeta = D.POLAROID_BACK_FLAVORS.find(f => f.key === v23.polaroidBackFlavor) || D.POLAROID_BACK_FLAVORS[0];

      show.dbSave = show.dbHint && count > 4;
      const status = view.reason || view.schemaWarning || (dual ? (view.repairs ?
        `发现 ${view.repairs} 条门控开关与当前模式不符，请到「💾 方案与工具」一键修复。` : view.custom.length ?
        '检测到自定义轮换配方，已暂停数量联动。' : '已连接 · 调整后下次生图立即生效') :
        `${view.tierLabel} · 已识别 ${view.controls?.length} 项控件${view.author ? ' · ' + view.author : ''}`);
      const qRoles = wdSummary.quickRoles || [];
      const boundCnt = qRoles.filter(r => r.actorName).length;
      const text = {
        dbCountTitle: multi ? '正片给几页配背面' : '正片给几张配背面',
        dbHint:show.dbHint ? D.doubleHint(view,v23,cfg.directorEggRotIdx) : '',
        dbScopeNote:gen >= 36 ? '除秘藏手札外，单格与多格正片均支持双面（多格背面画成 1 页 2~4 格独立番外小漫）。' : '除秘藏手札与多格漫画外，全部单格画面均支持双面。',
        dbMaxLabel:dbB.maxClean > 0 ? `/ ${dbB.maxClean} ${multi ? '页' : '张'}` : '正片单面',
        spicySummary:cap.spicyVars ? `${v23.globalAutoCat ? (v23.globalAutoCat === 'all' ? '🎲全320题不撞大类' : v23.globalAutoCat === 'custom' ? `🎯限定${v23.globalAutoCats.length}类池` : `🎲${D.DOUJIN_CAT_MAP.get(v23.globalAutoCat)?.label || '自动抽签'}`) : view.spicyGenre} · ${view.spicyCast} · ${view.spicyAttire}` : '',
        ...directorStatusText(view), status, preset: view.presetName || '未选择预设',
        profile: view.profileName ? '· ' + view.profileName : '',
        notice: [P.notice, !P.saved && P.storageWarning].filter(Boolean).join(' '),
        undo: '↩ 撤销 · ' + (view.undoLabel || '上次修改'),
        chipVisual: dual ? `🎬 ${F.mode(mode)?.short || mode} ${count}${multi ? '页' : '张'}` : '🎬 画面设置',
        chipText: dual ? `💬 文字：${view.bubble}` : '💬 文字',
        chipWardrobe: `👗 ${states.wardrobeMode.valueText || '正常穿'}${isPeekMode ? `(${peekK}/${peekN}张)` : ''}`,
        state_wardrobeMode: [states.wardrobeMode.valueText, states.wardrobeMode.effectText].filter(Boolean).join(' · '),
        state_eggMode: [states.eggMode.valueText, states.eggMode.effectText].filter(Boolean).join(' · '),
        state_materials: [states.materials.valueText, states.materials.effectText].filter(Boolean).join(' · '),
        chipRoles: `🎭 本场角色：${qRoles.length}人${boundCnt ? `(${boundCnt}已配脸)` : ''}`,
        chipEgg: `🎁 ${F.eggCarrierSummary(view, v23, cfg.directorEggRotIdx || 0)}`,
        count: count || '', countTitle: multi ? '漫画基准页数 · 1–30' : '正片张数 · 1–30',
        engPreviewTip: engDiff ? `👀 正在预览「${viewEngine}」画面（当前仍为 ${F.mode(mode)?.short || mode}），点下方任一模式生效，防误触` : '',
        engConfirmBtn: `确认切到${viewEngine}·自选轮换`,
        description: dual ? F.mode(mode).short + ' · ' + F.mode(mode).desc : '点问号查看用途',
        bubble: view.bubble === '开' ? '开启文字 / 气泡' : '纯画面不写字',
        egg: view.egg === '开' ? '已开启' : '已关闭',
        interaction: '图鉴评论、手札与翻面彩蛋显示 · ' + (cfg.enableSnsReplies === false ? '已关' : '已开') + ' ›',
        polStyleDesc: polMeta?.desc || '只影响拍立得画面；选「纯白框无字」时保留全局文字开关不变。',
        pbFlavorDesc: v23.polaroidBackScope === 'off' ? '当前已关闭图片翻背面彩蛋；选上方任意范围后生效。' : (pbFlavorMeta?.desc || ''),
        textHint: view.bubble === '关' ? '关闭文字后画面不画对白、字幕、评论和手札翻页（双核 27 可对单个载体单独覆写有字）。' :
          cfg.enableSnsReplies === false ? '互动显示已关。请在设置开启推文评论和三页手札。' :
          D.effectiveBubble(view, view.mode, cTextMap) === '关' ? '当前载体已静默画内文字，全局文字开关仍开。' : '控制对白气泡、字幕、手写字、评论楼与翻页笔记。',
        standaloneCarrierLabel: curStandaloneKey ? (D.CARRIER_TEXT_LABELS[curStandaloneKey] || curStandaloneKey) : '',
        limit: `0–${max} 页（计入基准总页数，最多为总页数的一半）。`,
        peekCountVal: `${peekK} / ${peekN} 张`,
        peekPreview,
        lingerieDesc: flavorMeta.desc + (v23.lingerieCustomText ? ` 当前自定义：「${v23.lingerieCustomText}」` : ''),
        qcCount: `${qRoles.length} 人`,
        eggAssignDesc: assignMeta.desc,
        eggHint: view.egg === '关' ? '当前彩蛋开关已关闭，修改载体与张数会先记住，开启彩蛋后立即生效。' : (view.bubble === '关' ? '提示：当前画面文字已关，推文评论与翻页手札会以纯净无字版输出。' : ''),
        atlasEgg: '图鉴彩蛋素材 · ' + (eggCfg.enabled ? '已开启' : '未开启'),
        materialAction: (eggCfg.enabled ? '关闭' : '开启') + '图鉴彩蛋素材',
        repairs: dual ? `当前激活 ${view.activeEntries} / ${view.totalEntries} 条规则。${view.repairs ? `有 ${view.repairs} 条内部开关需要归位。` : '17 组互斥开关全部正常。'}` : '当前预设非双核结构，无需门控修复。',
      };
      if (mix) {
        const preview = buildMixVariablesAndPreview(count, mix, gen);
        for (const s of ['s', 'm']) {
          const custom = view.custom.includes(s);
          show[s + 'Pool'] = show[s + 'Ratio'] = !custom;
          text[s + 'Preview'] = custom ? '自定义配方已保护，点「恢复默认 4:3」可重置。' : mixSummary(preview, s);
          text[s + 'RatioHint'] = !mix[s + 'Base'] || !mix[s + 'Carriers'].length ? '普通和特殊两类都选时才会按比例分配。' : '';
        }
      }
      for (const el of capNodes) el.hidden = !cap[el.dataset.dirCap];
      for (const el of sections) {
        const hidden = !show[el.dataset.dirShow];
        if (el.hidden !== hidden) el.hidden = hidden;
      }
      for (const el of labels) {
        const value = String(text[el.dataset.dirText] ?? '');
        if (el.textContent !== value) el.textContent = value;
      }
      for (const input of inputs) {
        const k = input.dataset.dirInput;
        input.disabled = !dual || !writable || view[k] == null;
        if (k === 'climax') input.max = String(max);
        const value = String(view[k] ?? '');
        if (input.value !== value) input.value = value;
      }
      const activePresetWardrobe = isGlobalTheme && gHanger !== 'theme:swimsuit' ? '' : (gHanger === 'theme:swimsuit' ? '泳装' : view.wardrobeMode);
      const pressed = {
        bubble: view.bubble === '开', egg: view.egg === '开',
        'polaroid-now': view.polaroidStyle, 'folio-now': view.folioLayout,
        wardrobeMode: activePresetWardrobe, wardrobeGender: wdSummary.globalWardrobeGender || view.wardrobeGender,
        spicyGenre: view.spicyGenre, spicyCast: view.spicyCast, spicyAttire: view.spicyAttire,
        count: String(count), materials: eggCfg.enabled,
        'v23-peek-preset': v23.peekQuotaMode,
        'v23-lingerie-flavor': v23.lingerieFlavor,
        ...Object.fromEntries(dbKeys.map(k => ['v23-'+k, k === 'eggDoubleBack' ? v23[k] : String(v23[k])])),
        'v23-egg-db': v23.eggDoubleBack ? v23.eggDoubleFlavor : 'off',
        'v23-egg-assign': v23.eggAssignMode,
        'v23-ctext-set': curStandaloneState,
        'v23-pb-scope': v23.polaroidBackScope,
        'v23-pb-flavor': v23.polaroidBackFlavor,
        'v23-sns-scope': v23.snsAttachmentScope,
        'v23-pb-ornament': v23.polaroidFrontOrnament !== false,
        'v23-pb-hold': v23.polaroidBackHold === true,
        'dir-story-mode': wdSummary.storyMode || 'fanwork',
      };
      const ctextMeta = {
        follow: ['🔗', '随全局（点切换）'],
        on: ['💬', '单独有字（点切换）'],
        card_only: ['📖', '画内无字·留互动卡（点切换）'],
        off: ['🔇', '单独无字（点恢复）'],
      };
      for (const b of buttons) {
        const d = b.dataset, kind = d.dirAction, s = d.dirScope, k = d.dirNumber;
        if (d.dirQuick != null) {
          const m = F.mode(prefs.quickModes[Number(d.dirQuick)]);
          d.dirValue = m.key;
          b.setAttribute('aria-label', m.short);
          if (b.textContent !== m.label) b.textContent = m.label;
        }
        const value = d.dirValue;
        let selected, disabled = !dual || !writable;
        if (kind === 'v23-ctext') {
          const st = cTextMap[value] || 'follow';
          const [ico, tip] = ctextMeta[st] || ctextMeta.follow;
          if (b.textContent !== ico) b.textContent = ico;
          b.title = `${D.CARRIER_TEXT_LABELS[value] || value}：${tip}`;
          b.dataset.ctextState = st;
          selected = st !== 'follow';
          disabled = !dual || !writable || !cap.perCarrierText;
        } else if (kind === 'mode' || kind === 'engine') {
          const key = d.dirMode || value;
          const state = states['mode_' + key];
          selected = !!state?.active;
          disabled = !state?.writable;
        } else if (kind === 'v23-doubleBackMaxCount') {
          const isAll = value === 'all', u = multi ? '页' : '张';
          b.hidden = !isAll && dbB.maxClean > 0 && Number(value) >= dbB.maxClean;
          const lbl = isAll ? (dbB.maxClean > 0 ? `全部配背面 (${dbB.maxClean}${u})` : '全部配背面') : `${value} ${u}`;
          if (b.textContent !== lbl) b.textContent = lbl;
          selected = dbB.maxClean > 0 && (isAll ? dbCur === dbB.maxClean : (dbCur === Number(value) && dbCur < dbB.maxClean));
          disabled ||= dbB.maxClean <= 0 || (!isAll && Number(value) > dbB.maxClean);
        } else if (kind === 'v23-db-step') {
          disabled ||= dbB.maxClean <= 0 || (Number(value) < 0 ? dbCur <= 1 : dbCur >= dbB.maxClean);
        } else if (Object.hasOwn(pressed, kind)) {
          selected = typeof pressed[kind] === 'boolean' ? pressed[kind] : pressed[kind] === value;
          if (kind === 'materials' || kind === 'dir-story-mode' || (kind === 'wardrobeGender' && isGlobalTheme)) disabled = false;
        } else if (kind === 'step') {
          const lo = k === 'climax' ? 0 : 1, hi = k === 'count' ? 30 : k === 'climax' ? max : 5;
          disabled ||= view[k] == null || (Number(value) < 0 ? view[k] <= lo : view[k] >= hi);
        } else if (kind === 'v23-peek-step') {
          disabled ||= Number(value) < 0 ? peekK <= 1 : peekK >= peekN;
        } else if (kind === 'mix' && mix) {
          disabled ||= view.custom.includes(s) && value !== 'reset';
          if (value === 'base') selected = mix[s + 'Base'];
          else if (value.includes(':')) {
            selected = mix[s + 'Ratio'] === value;
            disabled ||= !mix[s + 'Base'] || !mix[s + 'Carriers'].length;
          } else if (!['all', 'reset', 'plain', 'carriers'].includes(value)) selected = mix[s + 'Carriers'].includes(value === 'tweet_dual' ? 'tweet' : value);
        } else if (kind === 'profiles') disabled = value === 'save' && !connected;
        else if (!['repair'].includes(kind)) continue;
        if (b.disabled !== disabled) b.disabled = disabled;
        if (selected !== undefined && b.getAttribute('aria-pressed') !== String(selected)) b.setAttribute('aria-pressed', String(selected));
      }
      const tools = toolRow(view, states.toolCallGuide.valueText);
      byId('toolcall').innerHTML = tools;
      const genKey = generic ? JSON.stringify([view.controls, tools, writable, customCountOpenId, eggSetupOpenId]) : '';
      if (genKey !== lastGeneric) {
        lastGeneric = genKey;
        if (generic) { renderGenericQuickBar(view, tools); renderGenericPane(view, tools); }
        else genQuickBar.innerHTML = genGrid.innerHTML = '';
      }
      const up = P.upgrade(view), banner = byId('upgrade');
      banner.hidden = !up;
      if (up) banner.innerHTML = (up.factory ? '新预设仍为出厂设置。' + button('use-profile', up.profile.id, '套用' + escapeHtml(up.profile.name)) :
        '发现新预设，可比较常用方案。' + button('profiles', 'switch', '查看差异')) + button('later', up.fingerprint, '暂不');
    }

    function mixSummary(preview, s) {
      const { plainCount, carrierCount, counts } = preview[s], unit = s === 's' ? ' 张' : ' 页';
      const catalog = s === 's' ? SINGLE_MIX_CATALOG : MANGA_MIX_CATALOG;
      if (counts) {
        const lbl = k => k === 'base' ? (s === 's' ? '普通插画' : '普通漫画') : (catalog.find(c => c.id === k)?.short || k);
        return '精准配额：' + Object.entries(counts).map(([k, v]) => `${lbl(k)} ${v}${unit}`).join(' + ') + (preview[s].rem > 0 ? ` + 其余 ${preview[s].rem}${unit}自动` : '');
      }
      const names = catalog.filter(c => view.mix[s + 'Carriers'].includes(c.id)).map(c => c.short);
      return '普通' + (s === 's' ? '插画' : '漫画') + ' ' + plainCount + unit + '，特殊画面 ' + carrierCount + unit +
        (names.length ? '（在 ' + names.join('、') + ' 间穿插）' : '');
    }
    function refresh() { flushPendingStep(); hideFeedback(); sync(DirectorBridge.capture()); }
    function apply(action) {
      if (!view) return;
      if (pendingStep) flushPendingStep();
      const previous = view;
      const result = DirectorBridge.commit(view, action);
      if (result.ok) {
        if (action.kind === 'ctrl-count' || action.kind === 'ctrl-restore-original' || action.kind === 'ctrl-undo') customCountOpenId = '';
        if (action.kind === 'ctrl-egg-setup' || action.kind === 'ctrl-undo') eggSetupOpenId = '';
      }
      sync(result.view);
      const limited = result.ok && result.view.engine === '多格' && result.view.climax < previous.climax &&
        (action.kind === 'mode' || action.kind === 'count');
      flash(limited ? result.message + '，整页特写已调至 ' + result.view.climax + ' 页' : result.message, !result.ok);
      return result;
    }
    function commitNumber(input) {
      const kind = input.dataset.dirInput;
      if (pendingStep && pendingStep.kind !== kind && flushPendingStep()?.ok === false) return;
      clearPendingStep();
      const value = Number(input.value);
      if (!input.value.trim() || !Number.isInteger(value)) { sync(view); flash('请输入整数。', true); }
      else if (value !== view[kind]) apply({ kind, value });
    }
    function findCustomInput(ctrlId) {
      return [...genGrid.querySelectorAll('[data-dir-custom-input]')].find(el => el.dataset.dirCustomInput === ctrlId);
    }
    function commitCustomCount(ctrlId) {
      const inp = findCustomInput(ctrlId);
      if (inp) apply({ kind: 'ctrl-count', id: ctrlId, value: inp.value });
    }

    const query = byId('query'), results = byId('hits'), clearQBtn = byId('clear_q');
    function find() {
      const q = query.value.trim();
      if (clearQBtn) clearQBtn.hidden = !q;
      results.innerHTML = F.search(q, view).map(f => button('jump', f.id, escapeHtml(f.label))).join('') ||
        (q ? '<span class="fg-dir-note">没找到相关项，试试 走光张数、短裙、挑脸、彩蛋拍立得 或 恢复全局。</span>' : '');
    }
    function clearSearch() {
      query.value = '';
      results.innerHTML = '';
      if (clearQBtn) clearQBtn.hidden = true;
    }
    query.addEventListener('input', e => { if (!e.isComposing) find(); });
    query.addEventListener('compositionend', find);

    function jump(id) {
      if (help.open) closeHelp();
      if (activeTab !== 'director') modal.querySelector('.fg-tab[data-tab="director"]')?.click();
      const cardMeta = F.FEATURE_CARDS.find(f => f.id === id || f.helpKey === id) ||
        F.search(id, view)[0];
      if (id.startsWith('mode_')) {
        const m = F.mode(id.slice(5));
        if (m) { viewEngine = m.engine; switchWorkspace('visual'); sync(view); return flashCard('card_visual_mode'); }
      }
      if (id.startsWith('control_')) {
        switchWorkspace('visual');
        return flashCard('dir_gen_grid');
      }
      if (id === 'undo') {
        if (!view?.canUndo) return flash('当前没有可撤销的操作');
        return apply({ kind: 'ctrl-undo' });
      }
      const ws = cardMeta?.workspace || ({ count: 'visual', bubble: 'visual', egg: 'egg', profiles: 'tools', dock_tab: 'tools' }[id] || 'visual');
      const cardId = cardMeta?.cardId || ({ count: 'card_visual_count', bubble: 'card_visual_count', egg: 'card_egg_main', profiles: 'card_tools_profiles' }[id] || 'card_visual_mode');
      switchWorkspace(ws);
      sync(view);
      flashCard(cardId);
    }

    function finish(result, message) {
      if (result.ok && help.open) closeHelp();
      sync(result.view);
      flash(result.ok && result.saved !== false && message || result.message, !result.ok || result.saved === false);
      if (!result.ok && help.open) profileError(result.message);
    }
    function mixAction(scope, value) {
      if (value === 'reset' && view.custom.includes(scope) &&
          !topWin.confirm('恢复默认将替换本组的自定义配额和名单，是否继续？')) return;
      apply({ kind: 'mix', scope, value });
    }
    const profileError = msg => {
      const el = byId('profile_error');
      if (help.open && el) el.textContent = msg;
      else flash(msg, true);
    };
    const profileSummary = p => {
      const a = p.payload;
      if (a.controls) return a.controls.map(c => [c.label || c.variable || c.stable || '选择', c.value].join(' ')).join(' · ');
      return [F.mode(a.mode)?.short, a.count && a.count + (a.engine === '单格' ? ' 张' : ' 页'), a.bubble && '文字' + a.bubble,
        a.egg && '彩蛋' + a.egg, WARDROBE_MODE_TIERS.find(t => t.key === a.wardrobeMode)?.label,
        WARDROBE_GENDER_TIERS.find(t => t.key === a.wardrobeGender)?.label].filter(Boolean).join(' · ');
    };
    let profileCard = '', previewView = null;
    const included = new Set();
    function profileSheet(page, source, id = '') {
      if (!opener) opener = source;
      profileCard = P.cardKey();
      const binding = cfg.directorCardProfileMap[profileCard];
      const titles = { switch: '换方案', save: '保存当前', manage: '管理方案', bind: '绑定角色卡', share: '分享与导入',
        rename: '改名', copy: '另存副本', imported: '已存为新方案', export: '复制分享码' };
      const a = (act, label, id = '', attrs = '') => button('profile-' + act, id, label, attrs);
      const p = P.get(id), local = '保存在本机当前酒馆地址。清理站点数据前请复制分享码备份。';
      let body = '', submit = '';
      previewView = DirectorBridge.capture();
      if (['save', 'copy', 'rename'].includes(page)) {
        body = `<p>${local}</p><label>方案名（1–20 个可见字符）<input id="fg_dir_name" class="fg-dir-custom-input" autocomplete="off"></label>`;
        submit = a('write', titles[page], id, `class="fg-dir-primary" data-dir-page="${page}"`);
        if (page === 'save') {
          included.clear();
          body += '<p>可选附带本机偏好（分享码始终排除这些偏好）：</p><div class="fg-dir-tools">' +
            Object.entries(P.localValues()).map(([k, v]) => a('pref', P.localSummary({ localPrefs: { [k]: v } }), k, 'aria-pressed="false"')).join('') + '</div>';
        }
      } else if (page === 'export') {
        body = `<p>只含方案名、适配器和画面选项。</p><textarea aria-label="分享码" id="fg_dir_code" readonly></textarea>${a('clipboard', '复制分享码')}`;
      } else if (page === 'imported') {
        body = `<p>${escapeHtml(p.name + ' · ' + profileSummary(p))}</p>${button('use-profile', id, '立即使用')}`;
      } else {
        if (page === 'switch') body += '<p>套用会改变当前智绘姬预设，未列出的设置保持原样。</p>';
        if (page === 'manage') body += '<p>' + local + '</p>';
        if (page === 'share') body += `<textarea id="fg_dir_code" aria-label="粘贴分享码" placeholder="粘贴分享码" maxlength="32769"></textarea>${a('inspect', '查看内容')}<div id="fg_dir_import"></div>`;
        if (page === 'bind') body += (profileCard ? `<p>${escapeHtml(profileCard)} · ${escapeHtml(P.get(binding)?.name || '未绑定')}</p>` : '<p>角色卡或群聊标识不明确，暂不能绑定。</p>') +
          '<p>打开这张卡时自动使用指定方案。</p>' + (binding ? a('unbind', '取消绑定') : '');
        for (const item of P.list()) {
          const key = item.id, builtin = key.startsWith('builtin_');
          if (page === 'bind' && key === 'builtin_spicy') continue;
          let actions = '';
          if (page === 'switch') {
            const c = P.compatibility(item, previewView);
            actions = '<p>' + escapeHtml(c.ok ? (c.message || c.level) + ' · ' + (c.differences.join('、') || '已一致') : c.message) + '</p>' + button('use-profile', key, '使用' + escapeHtml(item.name), c.ok ? '' : 'disabled');
          } else if (page === 'bind') actions = a('bind', '绑定此方案', key, profileCard ? '' : 'disabled');
          else if (page === 'share') actions = a('export', '导出分享码', key);
          else {
            const recommended = cfg.directorDefaultProfileId === key;
            actions = a('copy', '另存副本', key) + a('recommend', recommended ? '取消升级推荐' : '设为升级推荐', key);
            if (!builtin) actions += a('rename', '改名', key) + a('update', '用当前设置更新', key) + a('delete', '删除', key);
          }
          body += `<section class="fg-dir-card"><h3>${escapeHtml(item.name)} · ${builtin ? '内置只读' : '我的方案'}</h3>
            <p>${escapeHtml(profileSummary(item))}</p><div class="fg-dir-tools">${actions}</div></section>`;
        }
      }
      help.innerHTML = `<section class="fg-dir-dialog"><header class="fg-dir-top"><h2 id="fg_director_help_title">${titles[page]}</h2>
        ${button('close-help', '', '关闭')}</header><div class="fg-dir-scroll fg-dir-side">${body}</div>
        <footer class="fg-dir-top"><span role="status" id="fg_dir_profile_error"></span>${button('close-help', '', '取消')}${submit}</footer></section>`;
      if (!help.open) {
        if (help.showModal) help.showModal();
        else help.setAttribute('open', '');
        OverlayStack.push('director-help', closeHelp, () => help.open || help.getAttribute('open') !== null);
      }
      if (page === 'export') byId('code').value = P.exportCode(p);
      if (page === 'rename') byId('name').value = p.name;
      if (!P.saved) profileError(P.storageWarning);
      (byId('name') || byId('code') || help.querySelector('button'))?.focus?.();
    }
    function profileAction(kind, id, b) {
      const item = P.get(id);
      if (kind === 'profiles') return profileSheet(id, b);
      if (kind === 'later') { P.dismiss(id); sync(view); return; }
      if (kind === 'use-profile') {
        const v = help.open ? previewView : view;
        if (v?.writable && !DirectorBridge.isCurrent(v)) {
          if (help.open) profileSheet('switch', b); else refresh();
          return profileError('设置已改变，已刷新差异，请重新选择。');
        }
        const check = P.compatibility(item, v);
        if (!check.ok) return profileError(check.message);
        const warns = [];
        if (item.localPrefs) warns.push('将改变所有聊天共用的本机偏好。' + P.localSummary(item) + '。');
        const warnSpicy = id === 'builtin_spicy' && !prefs.seenNewFeatures.includes(id);
        if (warnSpicy) warns.push('福利换装仅改女角，使用真空擦边走光，受原作服装保护限制。');
        if (check.skipped.length) warns.push(check.message + '。只应用支持的项目。');
        if (warns.length && !topWin.confirm(warns.join('\n') + '确认套用？')) return;
        const result = DirectorBridge.applyProfile(item, { view: v, allowPartial: true });
        if (result.ok && warnSpicy) {
          prefs.seenNewFeatures = [...prefs.seenNewFeatures, id].slice(-64);
          P.persist();
        }
        if (result.ok && P.upgrade(v)?.profile.id === id) P.dismiss(v.fingerprint);
        return finish(result);
      }
      const act = kind.slice(8);
      if (['rename', 'copy', 'export'].includes(act)) return profileSheet(act, b, id);
      if (act === 'pref') {
        if (included.has(id)) included.delete(id); else included.add(id);
        b.setAttribute('aria-pressed', String(included.has(id)));
        return;
      }
      if (act === 'clipboard') {
        const el = byId('code'); el.select();
        const api = topWin.navigator?.clipboard;
        if (api) api.writeText(el.value).then(() => profileError('已复制'), () => profileError('请手动复制所选内容。'));
        else profileError('请手动复制所选内容。');
        return;
      }
      if (act === 'inspect') {
        const code = byId('code').value.trim(), p = P.decode(code);
        byId('import').innerHTML = '<p>' + escapeHtml(p.name + ' · ' + profileSummary(p)) + '</p>' + button('profile-import', '', '存为新方案');
        byId('import').dataset.preview = code;
        return;
      }
      if (act === 'import') {
        const code = byId('code').value.trim();
        if (code !== byId('import').dataset.preview) return profileError('分享码已改变，请重新查看内容。');
        const p = P.importCode(code); sync(view);
        return profileSheet('imported', b, p.id);
      }
      if (act === 'write') {
        const name = byId('name').value.trim();
        if (b.dataset.dirPage === 'rename') P.rename(id, name);
        else if (b.dataset.dirPage === 'copy') P.copy(id, name);
        else {
          const same = P.list().find(x => x.name === name);
          if (same?.id.startsWith('builtin_')) return profileError('内置方案只读，请换一个名称。');
          if (same && !topWin.confirm('已存在「' + name + '」。确定覆盖？')) return;
          P.saveCurrent(name, { overwriteId: same?.id, include: [...included] });
        }
      } else if (act === 'delete') {
        if (!topWin.confirm('删除「' + item.name + '」？')) return;
        P.remove(id);
      } else if (act === 'recommend') P.recommend(cfg.directorDefaultProfileId === id ? '' : id);
      else if (act === 'update') {
        if (!DirectorBridge.isCurrent(previewView)) { profileSheet('manage', b); return profileError('预设已变化，请核对后再更新。'); }
        if (!topWin.confirm('用当前设置更新「' + item.name + '」？')) return;
        P.update(id);
      } else if (act === 'bind' || act === 'unbind') {
        if (profileCard !== P.cardKey()) return profileError('角色卡已切换，请重新打开绑定。');
        P.bind(act === 'bind' ? id : '');
      } else return;
      closeHelp(); refresh();
      flash(P.saved ? '已保存到本机' : P.storageWarning, !P.saved);
    }

    const dbKeys = ['backCardMode','doubleBackMaxCount','doubleBackFlavor','doubleBackAssignMode','eggDoubleBack','eggDoubleFlavor'];
    function handleV23Action(kind, value) {
      const v23 = D.normalizeV23Pref(cfg.directorV23);
      const key = kind.slice(4);
      const dbB = view?.gen >= 32 ? D.computeCleanSingleSlotBounds(view.count || 7, view.mode, view.mix, view.gen) : { minClean: 0, maxClean: 0 };
      const dbCap = Math.max(1, dbB.maxClean);
      const dbCur = Math.min(v23.doubleBackMaxCount, dbB.maxClean);
      if (kind === 'v23-spicy-rand') {
        const bags = {};
        for (const [k, a] of Object.entries(v23.doujinShuffleBags)) bags[k] = a.slice();
        if (v23.globalAutoCat) {
          const needK = (v23.doubleBackAssignMode === 'unified' && v23.backCardMode === 'double') ? Math.max(1, dbCur) : 1;
          const prevList = v23.globalRolledGenres.length ? v23.globalRolledGenres : (view?.spicyGenre ? [view.spicyGenre] : []);
          const rolled = D.rollUnifiedDoubleBackGenres(v23, needK, bags, prevList);
          if (!rolled.length) return;
          return apply({ kind: 'v23', patch: { globalRolledGenres: rolled, doujinShuffleBags: bags }, payload: { spicyGenre: rolled[0] }, forceUniversal: true, forceEgg: v23.eggDoubleBack, label: needK > 1 ? `重抽 ${needK} 张不重样` : ('抽题·' + rolled[0].slice(0, 12)) });
        }
        const picked = D.drawDoujinFromBag('all', bags, view?.spicyGenre || '');
        if (!picked) return;
        return apply({ kind: 'v23', patch: { globalRolledGenres: [], doujinShuffleBags: bags }, payload: { spicyGenre: picked }, forceUniversal: true, forceEgg: v23.eggDoubleBack, label: '抽题·' + picked.slice(0, 12) });
      }
      if (kind === 'v23-autocat-toggle') {
        const cats = (v23.globalAutoCats || D.DEFAULT_CUSTOM_AUTO_CATS).slice();
        const idx = cats.indexOf(value);
        if (idx >= 0) {
          if (cats.length <= 1) return flash('至少保留 1 个大类在限定池中', true);
          cats.splice(idx, 1);
        } else if (D.DOUJIN_CAT_MAP.has(value)) cats.push(value);
        const bags = {};
        for (const [k, a] of Object.entries(v23.doujinShuffleBags)) bags[k] = a.slice();
        const nextPref = { ...v23, globalAutoCats: cats };
        const patch = { globalAutoCats: cats, doujinShuffleBags: bags };
        let payload;
        if (v23.globalAutoCat === 'custom') {
          const needK = (v23.doubleBackAssignMode === 'unified' && v23.backCardMode === 'double') ? Math.max(1, dbCur) : 1;
          const rolled = D.rollUnifiedDoubleBackGenres(nextPref, needK, bags, v23.globalRolledGenres);
          if (rolled.length) { patch.globalRolledGenres = rolled; payload = { spicyGenre: rolled[0] }; }
        }
        if (v23.doubleBackAssignMode === 'per_slot' && dbCur > 0) {
          const slots = v23.doubleBackSlots.map(s => ({ ...s }));
          const used = new Set(), usedCats = new Set();
          let changedSlot = false;
          for (let i = 0; i < dbCur; i++) {
            const sl = slots[i];
            if (sl?.autoCat !== 'custom' && sl?.genre && sl.genre !== 'follow') {
              used.add(sl.genre);
              const c = D.DOUJIN_THEME_CAT_MAP.get(sl.genre);
              if (c) usedCats.add(c);
            }
          }
          for (let i = 0; i < dbCur; i++) {
            const sl = slots[i];
            if (sl?.autoCat !== 'custom') continue;
            const curC = D.DOUJIN_THEME_CAT_MAP.get(sl.genre);
            if (!curC || !cats.includes(curC)) {
              const picked = D.drawDoujinFromCats(cats, bags, sl.genre !== 'follow' ? sl.genre : '', used, Math.random, usedCats);
              if (picked) { slots[i] = { ...sl, genre: picked }; changedSlot = true; }
            } else { used.add(sl.genre); usedCats.add(curC); }
          }
          if (changedSlot) patch.doubleBackSlots = slots;
        }
        return apply({ kind: 'v23', patch, payload, forceUniversal: true, forceEgg: v23.eggDoubleBack, label: `限定大类池(${cats.length}类)` });
      }
      if (kind === 'v23-db-slot-roll' || kind === 'v23-db-roll-all') {
        const bags = {};
        for (const [k, a] of Object.entries(v23.doujinShuffleBags)) bags[k] = a.slice();
        const slots = v23.doubleBackSlots.map(s => ({ ...s }));
        const ensureSlot = i => (slots[i] ||= { flavor: 'follow', autoCat: '', genre: 'follow', cast: 'follow', attire: 'follow' });
        const idxs = kind === 'v23-db-roll-all' ? Array.from({ length: dbCur }, (_, i) => i) : [Number(value)];
        const used = new Set(), usedCats = new Set();
        if (kind === 'v23-db-slot-roll') {
          for (let j = 0; j < dbCur; j++) {
            const g = slots[j]?.genre;
            if (j !== idxs[0] && g && g !== 'follow') {
              used.add(g);
              const c = D.DOUJIN_THEME_CAT_MAP.get(g);
              if (c) usedCats.add(c);
            }
          }
        }
        for (const i of idxs) {
          const sl = ensureSlot(i);
          const picked = D.drawDoujinByMode(sl.autoCat || 'all', v23.globalAutoCats, bags, sl.genre !== 'follow' ? sl.genre : '', used, Math.random, usedCats);
          if (picked) {
            sl.genre = picked;
            sl.flavor = ensureSpicySlotFlavor(sl, v23.doubleBackFlavor);
          }
        }
        return apply({ kind: 'v23', patch: { doubleBackAssignMode: 'per_slot', doubleBackSlots: slots, doujinShuffleBags: bags }, forceUniversal: true, label: kind === 'v23-db-roll-all' ? `抽齐背面 #1~#${dbCur}` : `背面#${idxs[0] + 1} 换一签` });
      }
      if (kind === 'v23-db-slot-genre-apply') {
        const idx = Number(value);
        const inp = [...pane.querySelectorAll('[data-dir-db-slot-genre]')].find(el => el.dataset.dirDbSlotGenre === String(idx));
        const txt = D.sanitizeSpicyCustom(inp?.value || '');
        const slots = v23.doubleBackSlots.map(s => ({ ...s }));
        for (let i = 0; i <= idx; i++) slots[i] ||= { flavor: 'follow', autoCat: '', genre: 'follow', cast: 'follow', attire: 'follow' };
        slots[idx] = { ...slots[idx], autoCat: '', genre: txt || 'follow', ...(txt ? { flavor: ensureSpicySlotFlavor(slots[idx], v23.doubleBackFlavor) } : {}) };
        return apply({ kind: 'v23', patch: { doubleBackSlots: slots }, forceUniversal: true, label: `背面#${idx + 1}题材` });
      }
      if (kind === 'v23-egg-db') {
        if (view.gen < 32) return;
        const off = value === 'off' || (v23.eggDoubleBack && v23.eggDoubleFlavor === value);
        const patch = off ? { eggDoubleBack: false } : { eggDoubleBack: true, eggDoubleFlavor: value };
        return apply({ kind: 'v23', patch, forceEgg: true, label: off ? '关闭彩蛋双面' : '彩蛋双面·' + (D.doubleFlavors[value] || value) });
      }
      if (kind === 'v23-egg-custom-apply' || kind === 'v23-egg-custom-clear') {
        const txt = kind === 'v23-egg-custom-clear' ? '' : D.sanitizeEggCustom(pane.querySelector('#fg_dir_egg_custom')?.value || '');
        return apply({ kind: 'v23', patch: { eggCustomPrompt: txt }, forceEgg: true, label: txt ? '自定义彩蛋命题' : '清空彩蛋命题' });
      }
      if (kind === 'v23-db-step') {
        if (view.gen < 32 || dbB.maxClean <= 0) return;
        const nextK = Math.max(1, Math.min(dbB.maxClean, dbCur + Number(value)));
        return apply({ kind: 'v23', patch: { doubleBackMaxCount: nextK }, label: `双面背面 ${nextK}/${dbB.maxClean} ${view.engine === '多格' ? '页' : '张'}` });
      }
      if (dbKeys.includes(key)) {
        if (view.gen < 32) return;
        let nextVal = value;
        if (key === 'eggDoubleBack') nextVal = !v23[key];
        else if (key === 'doubleBackMaxCount') nextVal = value === 'all' ? dbCap : Math.max(1, Math.min(dbCap, Number(value) || 1));
        const patch = { [key]: nextVal };
        if (key === 'backCardMode' && value === 'text' && v23.polaroidBackScope === 'off') patch.polaroidBackScope = 'polaroid';
        return apply({ kind: 'v23', patch, forceEgg: key === 'eggDoubleBack', label: key === 'eggDoubleBack' ? (nextVal ? '开启彩蛋配背面' : '关闭彩蛋配背面') : '双面图' });
      }
      if (kind === 'v23-peek-preset') return apply({ kind: 'v23', patch: { peekQuotaMode: value }, forceWardrobe: true, label: '走光张数配比' });
      if (kind === 'v23-peek-step') {
        const N = view?.count || 7, cur = D.resolvePeekQuotaCount(N, v23);
        const nextK = Math.max(1, Math.min(N, cur + Number(value)));
        return apply({ kind: 'v23', patch: { peekQuotaMode: 'exact', peekExactCount: nextK }, forceWardrobe: true, label: `走光 ${nextK}/${N} 张` });
      }
      if (kind === 'v23-lingerie-flavor' || kind === 'v23-lingerie-apply') {
        const flavor = kind === 'v23-lingerie-flavor';
        const txt = D.sanitizeLingerieCustom(pane.querySelector('#fg_dir_lingerie_custom')?.value || '');
        const result = apply({ kind: 'v23', patch: flavor ? { lingerieFlavor: value } : { lingerieCustomText: txt },
          forceWardrobe: true, label: flavor ? '内衣走光风味' : txt ? '自定义内衣款式' : '清空自定义内衣' });
        if (result?.ok && (!flavor || v23.lingerieFlavor !== value) && typeof WardrobeCasting !== 'undefined') {
          WardrobeCasting.redrawAllUnlockedNonBaseHangers?.(undefined, 'lingerie_peek').catch(() => {});
        }
        return result;
      }
      if (kind === 'v23-egg-assign') return apply({ kind: 'v23', patch: { eggAssignMode: value }, forceEgg: true, label: '彩蛋载体分配' });
      if (kind === 'v23-egg-unified') return apply({ kind: 'v23', patch: { eggAssignMode: 'unified', eggUnifiedCarrier: value }, forceEgg: true, label: '彩蛋载体 ' + value });
      if (kind === 'v23-egg-pool') {
        const pool = v23.eggPoolCarriers.slice();
        const idx = pool.indexOf(value);
        if (idx >= 0) {
          if (pool.length <= 1) return flash('至少保留 1 种彩蛋载体在轮抽池中', true);
          pool.splice(idx, 1);
        } else pool.push(value);
        return apply({ kind: 'v23', patch: { eggPoolCarriers: pool }, forceEgg: true, label: '彩蛋轮抽池' });
      }
      if (kind === 'v23-egg-roll') return apply({ kind: 'v23', patch: {}, advanceRot: true, forceEgg: true, label: '换一签彩蛋载体' });
      if (kind === 'v23-ctext') {
        const nextMap = { ...D.sanitizeCarrierTextMap(v23.carrierTextMap) };
        const isCard = D.CARD_TEXT_CARRIERS.has(value);
        const order = isCard ? ['follow', 'on', 'card_only', 'off'] : ['follow', 'on', 'off'];
        const cur = nextMap[value] || 'follow';
        const nextSt = order[(order.indexOf(cur) + 1) % order.length];
        if (nextSt === 'follow') delete nextMap[value];
        else nextMap[value] = nextSt;
        const stLbl = { follow: '随全局', on: '有字', card_only: '仅互动卡', off: '无字' }[nextSt];
        return apply({ kind: 'v23', patch: { carrierTextMap: nextMap }, forceCarrierText: true, label: `${D.CARRIER_TEXT_LABELS[value] || value}·${stLbl}` });
      }
      if (kind === 'v23-pb-scope') return apply({ kind: 'v23', patch: { polaroidBackScope: value, backCardMode:value === 'off' ? 'off' : 'text' }, forceUniversal: true, label: '图片翻背面范围' });
      if (kind === 'v23-pb-flavor') return apply({ kind: 'v23', patch: { polaroidBackFlavor: value }, forceUniversal: true, label: '图片背面内容' });
      if (kind === 'v23-sns-scope') return apply({ kind: 'v23', patch: { snsAttachmentScope: value }, forceUniversal: true, label: '图下评论区范围' });
      if (kind === 'v23-pb-ornament') {
        const nextShow = v23.polaroidFrontOrnament === false;
        const res = apply({ kind: 'v23', patch: { polaroidFrontOrnament: nextShow }, label: '正面花纹角饰' });
        if (res?.ok && typeof Chatu8PolaroidBackRuntime !== 'undefined') Chatu8PolaroidBackRuntime.syncOrnamentVisibility(nextShow);
        return res;
      }
      if (kind === 'v23-pb-hold') {
        const nextHold = v23.polaroidBackHold !== true;
        const res = apply({ kind: 'v23', patch: { polaroidBackHold: nextHold }, label: '拖拽半程定格' });
        if (res?.ok && typeof Chatu8PolaroidBackRuntime !== 'undefined') Chatu8PolaroidBackRuntime.syncHoldEnabled?.(nextHold);
        return res;
      }
      if (kind === 'v23-ctext-set') {
        const key = D.MODE_TO_CARRIER_KEY[view?.mode];
        if (!key) return;
        const nextMap = { ...D.sanitizeCarrierTextMap(v23.carrierTextMap) };
        if (value === 'follow') delete nextMap[key];
        else nextMap[key] = value;
        const stLbl = { follow: '随全局', on: '有字', card_only: '仅互动卡', off: '无字' }[value] || value;
        return apply({ kind: 'v23', patch: { carrierTextMap: nextMap }, forceCarrierText: true, label: `${D.CARRIER_TEXT_LABELS[key] || key}·${stLbl}` });
      }
    }

    modal.addEventListener('click', e => {
      if (e.target === help) { e.stopPropagation(); closeHelp(); return; }
      const b = e.target.closest?.('[data-dir-action]');
      if (!b || b.disabled) return;
      if (!quick.contains(b) && !pane.contains(b) && !help.contains(b) &&
          !((b.dataset.dirAction === 'director' || b.dataset.dirAction === 'egg-enable-preset') && modal.querySelector('#fg_pane_eggs')?.contains(b))) return;
      e.stopPropagation();
      const { dirAction: kind, dirValue: value, dirScope: scope, dirNumber, dirCtrl: ctrlId } = b.dataset;
      if (kind === 'egg-enable-preset') {
        const curV = DirectorBridge.capture();
        if (curV?.connected && curV.writable && curV.adapter === 'dual-core') {
          const res = DirectorBridge.applyCombo(curV, { egg: '开' }, '开启末尾彩蛋');
          if (res?.view) sync(res.view);
          if (typeof renderEggTab === 'function') renderEggTab();
          flash(res?.ok ? '⚡ 已开启预设末尾彩蛋，下次生图生效' : (res?.message || '开启失败'), !res?.ok);
        }
        return;
      }
      if (kind !== 'step' && pendingStep && flushPendingStep()?.ok === false) return;
      try {
        if (kind === 'ws') { switchWorkspace(value); return; }
        if (kind === 'chip-jump') {
          const [ws, cid] = String(value || '').split(':');
          switchWorkspace(ws || 'visual');
          if (cid) flashCard(cid);
          return;
        }
        if (kind === 'switch-engine') {
          viewEngine = value;
          engPreviewSticky = Boolean(view?.adapter === 'dual-core' && view.engine !== value);
          sync(view);
          return;
        }
        if (kind === 'confirm-engine') {
          engPreviewSticky = false;
          apply({ kind: 'mode', value: viewEngine + '_轮换' });
          return;
        }
        if (kind === 'jump') return jump(value);
        if (kind === 'clear-find') return clearSearch();
        if (kind === 'numbers' || kind === 'all-modes') {
          const area = byId(kind === 'numbers' ? 'numbers' : 'all');
          area.hidden = !area.hidden; byId('fav').hidden = true;
          b.setAttribute('aria-expanded', String(!area.hidden));
          return;
        }
        if (kind === 'favorite') {
          const box = byId('fav'); box.hidden = false;
          box.innerHTML = `<p>将${F.mode(value).short}设为常用</p>` + prefs.quickModes.map((key, i) =>
            button('pin-mode', value, '替换' + F.mode(key).short, `data-dir-slot="${i}"`)).join('');
          return;
        }
        if (kind === 'pin-mode') {
          const i = Number(b.dataset.dirSlot), old = prefs.quickModes.indexOf(value), next = [...prefs.quickModes];
          if (old >= 0) next[old] = next[i];
          next[i] = value; prefs.quickModes = next; P.persist(); byId('fav').hidden = true; sync(view);
          return;
        }
        if (kind === 'interaction') {
          modal.querySelector('.fg-tab[data-tab="settings"]')?.click();
          modal.querySelector('#fg_enable_sns_replies')?.focus?.({ preventScroll: true });
          return;
        }
        if (kind === 'materials' && !view?.writable) {
          eggCfg.enabled = !eggCfg.enabled; P.persist(true);
          scheduleSync(80, '图鉴彩蛋素材切换', true);
          return refresh();
        }
        if (kind === 'polaroid-now') return apply({ kind: 'polaroid', value });
        if (kind === 'folio-now') return apply({ kind: 'folioLayout', value });
        if (kind === 'dir-story-mode') {
          WardrobeCasting.loadChatStore().then(st => {
            st.storyMode = value === 'original' ? 'original' : 'fanwork';
            return WardrobeCasting.saveChatStore(st);
          }).then(() => {
            scheduleSync(80, '故事类型切换', false);
            sync(view);
            flash(value === 'original' ? '🧬 已切为纯原创卡模式（已停自动认亲与后台塞动漫脸）' : '🎭 已切为同人/混穿卡模式');
          }).catch(err => flash(String(err?.message || err), true));
          return;
        }
        if (kind === 'dir-qc-pick') {
          if (typeof WardrobeUI !== 'undefined') WardrobeUI.openPickerDrawer(value, { standalone: true });
          return;
        }
        if (kind === 'dir-qc-more') { qcShowAll = !qcShowAll; sync(view); return; }
        if (kind === 'dir-qc-add') {
          const raw = topWin.prompt('输入要添加的角色名（1~40字）：');
          const name = String(raw || '').trim();
          if (!name) return;
          if (!WardrobeCasting.validName(name)) return flash('角色名格式无效，请避免特殊符号。', true);
          WardrobeCasting.loadChatStore().then(st => {
            st.roles[name] ||= WardrobeCasting.createRole({ lastSeenFloor: 1 });
            return WardrobeCasting.saveChatStore(st);
          }).then(() => {
            sync(DirectorBridge.capture());
            flash(`已添加角色「${name}」，可立即为其挑脸或设穿衣`);
          }).catch(err => flash(String(err?.message || err), true));
          return;
        }
        if (kind === 'dir-db-global-toggle') { dbGlobalFallbackOpen = !dbGlobalFallbackOpen; sync(view); return; }
        if (kind === 'dir-db-slot-toggle') {
          const i = Number(value);
          if (expandedDbSlots.has(i)) expandedDbSlots.delete(i);
          else expandedDbSlots.add(i);
          sync(view);
          return;
        }
        if (kind === 'dir-spicy-lib-toggle') { spicyLibOpen = !spicyLibOpen; renderSpicyLibraryBox(view); return; }
        if (kind === 'dir-spicy-lib-cat') { spicyLibCat = value; renderSpicyLibraryBox(view); return; }
        if (kind === 'dir-spicy-lib-target') { spicyLibTarget = value; renderSpicyLibraryBox(view); return; }
        if (kind === 'dir-spicy-lib-pick') {
          if (spicyLibTarget !== 'global') {
            const idx = Number(spicyLibTarget);
            const v23 = D.normalizeV23Pref(cfg.directorV23);
            const slots = v23.doubleBackSlots.map(s => ({ ...s }));
            for (let i = 0; i <= idx; i++) slots[i] ||= { flavor: 'follow', autoCat: '', genre: 'follow', cast: 'follow', attire: 'follow' };
            slots[idx] = { ...slots[idx], autoCat: '', genre: value, flavor: ensureSpicySlotFlavor(slots[idx], v23.doubleBackFlavor) };
            apply({ kind: 'v23', patch: { doubleBackSlots: slots }, forceUniversal: true, label: `背面#${idx + 1}题材` });
            return;
          }
          apply({ kind: 'spicyGenre', value });
          return;
        }
        if (kind.startsWith('v23-')) { handleV23Action(kind, value); return; }
        if (kind === 'profiles' || kind.startsWith('profile-') || kind === 'use-profile' || kind === 'later')
          return profileAction(kind, value, b);
      } catch (err) { profileError(err.message); return; }

      if (kind === 'help') { showHelp(value, b); return; }
      if (kind === 'close-help') { closeHelp(); return; }
      if (kind === 'refresh') { refresh(); flash(view.reason || '已刷新当前预设', !view.writable); return; }
      if (kind === 'eggs-diy') { if (typeof openEggDiyPanel === 'function') openEggDiyPanel(); modal.querySelector('.fg-tab[data-tab="eggs"]')?.click(); return; }
      if (kind === 'director' && modal.querySelector('#fg_pane_eggs')?.contains(b) && view?.adapter === 'dual-core') { jump('egg'); return; }
      if (kind === 'director' || kind === 'eggs') { modal.querySelector(`.fg-tab[data-tab="${kind}"]`)?.click(); return; }
      if (kind === 'wardrobe-crew') { if (typeof WardrobeUI !== 'undefined') WardrobeUI.openCrewDrawer(); return; }
      if (kind.startsWith('dir-wd-')) { runDirWardrobeAction(kind, value).catch(err => flash(String(err?.message || err), true)); return; }
      if (!view) return;
      if (kind === 'collapse') { cfg.directorQuickCollapsed = !cfg.directorQuickCollapsed; saveCfg(); sync(view); }
      else if (kind === 'ctrl-custom-open') { customCountOpenId = customCountOpenId === ctrlId ? '' : ctrlId; sync(view); if (customCountOpenId) findCustomInput(ctrlId)?.focus?.(); }
      else if (kind === 'ctrl-custom-cancel') { customCountOpenId = ''; sync(view); }
      else if (kind === 'ctrl-custom-apply') commitCustomCount(ctrlId);
      else if (kind === 'ctrl-egg-setup-open') { eggSetupOpenId = eggSetupOpenId === ctrlId ? '' : ctrlId; sync(view); }
      else if (kind === 'ctrl-egg-setup-cancel') { eggSetupOpenId = ''; sync(view); }
      else if (kind === 'ctrl-undo') apply({ kind: 'ctrl-undo' });
      else if (DirectorControls.toolKeys.includes(kind)) apply({ kind, value: value === 'on' });
      else if (kind.startsWith('ctrl-')) apply({ kind, id: ctrlId, value });
      else if (kind === 'engine' || kind === 'mode') {
        const key = kind === 'engine' ? value + '_轮换' : value;
        engPreviewSticky = false;
        if (key === view.mode) showHelp('mode_' + key, b);
        else apply({ kind: 'mode', value: key });
      } else if (kind === 'step') queueStep(dirNumber, Number(value));
      else if (kind === 'mix') mixAction(scope, value);
      else if (kind === 'wardrobeGender' && (view.adapter !== 'dual-core' || !view.writable)) {
        WardrobeCasting.syncChatGlobalFromPreset({ wardrobeGender: value }).then(() => {
          WardrobeUI.syncStatusEntry();
          scheduleSync(80, '切换适用性别', false);
          sync(DirectorBridge.capture());
          flash(`⚤ 已切换穿衣适用性别：${value}`);
        }).catch(err => flash(String(err?.message || err), true));
      } else if (kind === 'spicy-custom-apply') {
        apply({ kind: 'spicyGenre', value: D.sanitizeSpicyCustom(pane.querySelector('#fg_dir_spicy_custom')?.value) || '百变混搭' });
      } else apply({ kind, scope, value: kind === 'count' ? Number(value) : value });
    });

    function commitDbCount(t) {
      const dbB = view?.gen >= 32 ? D.computeCleanSingleSlotBounds(view.count || 7, view.mode, view.mix, view.gen) : { minClean: 0, maxClean: 0 };
      const n = Number(t.value);
      if (!t.value.trim() || !Number.isInteger(n) || dbB.maxClean <= 0) { sync(view); flash('请输入整数。', true); return; }
      const clamped = Math.max(1, Math.min(dbB.maxClean, n));
      apply({ kind: 'v23', patch: { doubleBackMaxCount: clamped }, label: `双面背面 ${clamped}/${dbB.maxClean} ${view.engine === '多格' ? '页' : '张'}` });
    }
    pane.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.dirInput) commitNumber(t);
      else if (t.dataset.dirDbInput) commitDbCount(t);
      else if (t.dataset.dirWdCfg) {
        WardrobeCasting.updateConfig({ [t.dataset.dirWdCfg]: t.checked });
        sync(view);
      } else if (t.dataset.dirQcOutfit) {
        const rn = t.dataset.dirQcOutfit, val = t.value;
        if (val === '__open_crew__') {
          sync(view);
          if (typeof WardrobeUI !== 'undefined') WardrobeUI.openCrewDrawer();
          return;
        }
        WardrobeCasting.loadChatStore().then(st => {
          const r = (st.roles[rn] ||= WardrobeCasting.createRole());
          r.outfitOverride = val;
          delete r.overrideViaGlobalRandom;
          return WardrobeCasting.saveChatStore(st);
        }).then(() => {
          WardrobeUI.syncStatusEntry();
          scheduleSync(80, '单人穿衣设置', false);
          sync(DirectorBridge.capture());
          flash(`👗 已更新「${rn}」的穿衣设置`);
        }).catch(err => flash(String(err?.message || err), true));
      } else if (t.dataset.dirEggSlot != null) {
        const idx = Number(t.dataset.dirEggSlot);
        const v23 = D.normalizeV23Pref(cfg.directorV23);
        const slots = v23.eggPerSlotCarriers.slice();
        slots[idx] = t.value;
        apply({ kind: 'v23', patch: { eggAssignMode: 'per_egg', eggPerSlotCarriers: slots }, forceEgg: true, label: `彩蛋第${idx + 1}张载体` });
      } else if (t.dataset.dirGlobalAutocat) {
        const cat = t.value;
        const v23 = D.normalizeV23Pref(cfg.directorV23);
        const bags = {};
        for (const [k, a] of Object.entries(v23.doujinShuffleBags)) bags[k] = a.slice();
        const dbB = view?.gen >= 32 ? D.computeCleanSingleSlotBounds(view.count || 7, view.mode, view.mix, view.gen) : { minClean: 0, maxClean: 0 };
        const dbCur = Math.min(v23.doubleBackMaxCount, dbB.maxClean);
        const needK = (v23.doubleBackAssignMode === 'unified' && v23.backCardMode === 'double') ? Math.max(1, dbCur) : 1;
        const rolled = cat ? D.rollUnifiedDoubleBackGenres({ ...v23, globalAutoCat: cat }, needK, bags, v23.globalRolledGenres.length ? v23.globalRolledGenres : (view?.spicyGenre ? [view.spicyGenre] : [])) : [];
        apply({ kind: 'v23', patch: { globalAutoCat: cat, globalRolledGenres: rolled, doujinShuffleBags: bags }, payload: rolled[0] ? { spicyGenre: rolled[0] } : undefined, forceUniversal: true, forceEgg: v23.eggDoubleBack, label: cat === 'custom' ? '开启限定大类池自动轮换' : cat ? '开启洗牌袋自动抽题' : '关闭自动换签' });
      } else if (t.dataset.dirDbSlotAutocat != null) {
        const idx = Number(t.dataset.dirDbSlotAutocat), cat = t.value;
        const v23 = D.normalizeV23Pref(cfg.directorV23);
        const bags = {};
        for (const [k, a] of Object.entries(v23.doujinShuffleBags)) bags[k] = a.slice();
        const slots = v23.doubleBackSlots.map(s => ({ ...s }));
        for (let i = 0; i <= idx; i++) slots[i] ||= { flavor: 'follow', autoCat: '', genre: 'follow', cast: 'follow', attire: 'follow' };
        const used = new Set(), usedCats = new Set();
        for (let j = 0; j < slots.length; j++) {
          const g = slots[j]?.genre;
          if (j !== idx && g && g !== 'follow') {
            used.add(g);
            const c = D.DOUJIN_THEME_CAT_MAP.get(g);
            if (c) usedCats.add(c);
          }
        }
        const picked = cat ? D.drawDoujinByMode(cat, v23.globalAutoCats, bags, slots[idx].genre !== 'follow' ? slots[idx].genre : '', used, Math.random, usedCats) : '';
        slots[idx] = { ...slots[idx], autoCat: cat, ...(picked ? { genre: picked } : {}), ...(cat ? { flavor: ensureSpicySlotFlavor(slots[idx], v23.doubleBackFlavor) } : {}) };
        apply({ kind: 'v23', patch: { doubleBackSlots: slots, doujinShuffleBags: bags }, forceUniversal: true, label: `背面#${idx + 1}自动洗牌大类` });
      } else if (t.dataset.dirDbSlotField) {
        const idx = Number(t.dataset.dirSlotIdx), f = t.dataset.dirDbSlotField;
        const v23 = D.normalizeV23Pref(cfg.directorV23);
        const slots = v23.doubleBackSlots.map(s => ({ ...s }));
        for (let i = 0; i <= idx; i++) slots[i] ||= { flavor: 'follow', autoCat: '', genre: 'follow', cast: 'follow', attire: 'follow' };
        slots[idx] = { ...slots[idx], [f]: t.value };
        apply({ kind: 'v23', patch: { doubleBackSlots: slots }, forceUniversal: true, label: `背面#${idx + 1}` });
      }
    });
    let qcFilterTimer = null;
    const scheduleQcFilter = val => {
      clearTimeout(qcFilterTimer);
      qcFilterTimer = setTimeout(() => {
        qcFilterTimer = null;
        qcFilter = val;
        renderQuickCastList(WardrobeCasting.chatSummary());
      }, 120);
    };
    pane.addEventListener('input', e => {
      if (e.target.dataset.dirQcFilter) {
        if (e.isComposing) { clearTimeout(qcFilterTimer); return; }
        scheduleQcFilter(e.target.value);
      }
    });
    pane.addEventListener('compositionend', e => {
      if (e.target.dataset.dirQcFilter) scheduleQcFilter(e.target.value);
    });
    for (const event of ['keydown', 'keyup', 'keypress']) {
      pane.addEventListener(event, e => {
        if (!e.target.dataset.dirInput && !e.target.dataset.dirDbInput && !e.target.dataset.dirCustomInput && !e.target.dataset.dirCustomTheme && !e.target.dataset.dirLingerieInput && !e.target.dataset.dirEggInput && !e.target.dataset.dirSpicyInput && e.target.dataset.dirDbSlotGenre == null) return;
        e.stopPropagation();
        if (event === 'keydown' && e.key === 'Enter') {
          e.preventDefault();
          if (e.target.dataset.dirInput) commitNumber(e.target);
          else if (e.target.dataset.dirDbInput) commitDbCount(e.target);
          else if (e.target.dataset.dirCustomTheme) runDirWardrobeAction('dir-wd-custom', '').catch(err => flash(String(err?.message || err), true));
          else if (e.target.dataset.dirLingerieInput) handleV23Action('v23-lingerie-apply', '');
          else if (e.target.dataset.dirEggInput) handleV23Action('v23-egg-custom-apply', '');
          else if (e.target.dataset.dirSpicyInput) apply({ kind: 'spicyGenre', value: D.sanitizeSpicyCustom(e.target.value) || '百变混搭' });
          else if (e.target.dataset.dirDbSlotGenre != null) handleV23Action('v23-db-slot-genre-apply', e.target.dataset.dirDbSlotGenre);
          else commitCustomCount(e.target.dataset.dirCustomInput);
        } else if (event === 'keydown' && e.key === 'Escape' && e.target.dataset.dirCustomInput) {
          e.preventDefault(); customCountOpenId = ''; sync(view);
        }
      });
    }
    help.addEventListener('cancel', e => { e.preventDefault(); closeHelp(); });
    switchWorkspace('visual');
    directorPanel = { refresh, flush: flushPendingStep, closeHelp, switchWorkspace, dispose() { clearTimeout(qcFilterTimer); flushPendingStep(); hideFeedback(); closeHelp(); help.remove(); } };
  }
