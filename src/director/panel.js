  // 预挂载的两处入口共享一次读取和一条操作路径。只有帮助层与通用控件区按需渲染。
  let directorPanel = null;
  function renderDirectorTab() { directorPanel?.refresh(); }
  function flushDirectorPending() { directorPanel?.flush(); }
  function closeDirectorHelp() { directorPanel?.closeHelp(); }
  function cleanupDirector() {
    directorPanel?.dispose();
    directorPanel = null;
  }

  function directorEggLinkHtml() {
    const view = DirectorBridge.capture();
    if (!view.connected) return '';
    if (view.adapter === 'dual-core') {
      return `<button type="button" class="fg-dir-link" data-dir-action="director">
        <span>当前预设彩蛋 · ${view.egg === '开' ? '已开启' : '已关闭'}</span><b>前往调整 ›</b></button>`;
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
    const { MODES, POLAROID_TIERS, FOLIO_LAYOUT_TIERS, EGG_INTERACT_TIERS, EGG_ROTATION_POOL,
      WARDROBE_MODE_TIERS, WARDROBE_GENDER_TIERS,
      SINGLE_MIX_CATALOG, MANGA_MIX_CATALOG, RATIO_TIERS, capabilities, buildMixVariablesAndPreview } = DirectorDualCore;
    const { HELP_CATALOG, HELP_INDEX_MAP, buildLiveHelpHint } = DirectorHelp;
    const GENERIC_COUNT_CHIPS = ['1', '2', '3', '3-4'];
    const button = (action, value, label, attrs = '') =>
      `<button type="button" data-dir-action="${action}" data-dir-value="${value}" ${attrs}>${label}</button>`;
    const question = key => button('help', key, '?',
      `class="fg-dir-q" aria-haspopup="dialog" aria-label="${HELP_CATALOG[HELP_INDEX_MAP.get(key)].short}详解"`);
    const engines = ['单格', '多格'];
    const stepper = (what, label, compact = false) => {
      const count = what === 'count';
      const eggC = what === 'eggCount';
      return `<div class="fg-dir-step"${compact ? ' data-dir-show="dualHeadStep"' : ''}>
        ${button('step', '-1', '−', `data-dir-number="${what}" aria-label="减少${label}"`)}
        ${compact ? '<b data-dir-text="count"></b>' :
          `<input type="number" inputmode="numeric" step="1" data-dir-input="${what}" aria-label="${label}" min="${count || eggC ? 1 : 0}" max="${count ? 30 : (eggC ? 5 : 15)}">`}
        ${button('step', '1', '+', `data-dir-number="${what}" aria-label="增加${label}"`)}
      </div>`;
    };
    const toggles = [['bubble', '文字气泡', '气泡'], ['egg', '末尾彩蛋', '彩蛋']];
    const dot = '<i class="fg-dir-dot" aria-hidden="true"></i>';
    quick.innerHTML = `<div class="fg-dir-row fg-dir-head">
      ${dot}<strong data-dir-text="preset"></strong>${stepper('count', '生图数量', true)}
      <span class="fg-dir-badge" data-dir-show="genCountBadge" data-dir-text="genCountShort" hidden></span>
      ${button('collapse', '', atlasIcon('arrow'), 'aria-controls="fg_dir_quick_bar"')}
      ${button('director', '', '完整设置 ›', 'class="fg-dir-text-btn"')}</div>
      <div class="fg-dir-rail" id="fg_dir_quick_bar" data-dir-show="dualExpanded">
        <div class="fg-dir-segment">${engines.map(engine => button('engine', engine, engine)).join('')}</div>
        ${engines.map(engine => `<div class="fg-dir-row" data-dir-show="${engine}">
          ${MODES.filter(m => m.engine === engine).map(m => {
            const capAttr = m.key === '单格_推文' ? ' data-dir-cap="tweet"'
              : (m.key === '单格_杂志' ? ' data-dir-cap="magazine"'
                : ((m.key === '单格_手札' || m.key === '多格_手札') ? ' data-dir-cap="folio"' : ''));
            return button('mode', m.key, m.key.split('_')[1], `title="${m.desc}"${capAttr}`);
          }).join('')}
        </div>`).join('')}
        ${toggles.map(([kind, , short]) => button(kind, '', short)).join('')}
      </div>
      <div class="fg-dir-rail" id="fg_dir_gen_quick_bar" data-dir-show="genExpanded" hidden></div>`;

    function mixDrawer(scope) {
      const single = scope === 's';
      const catalog = single ? SINGLE_MIX_CATALOG : MANGA_MIX_CATALOG;
      const mixButton = (val, name) => button('mix', val, name, `data-dir-scope="${scope}"`);
      return `<section class="fg-dir-mix" data-dir-show="${scope}Mix">
        <div class="fg-dir-row"><strong>${single ? '单格' : '多格'}轮换自选池</strong>${question('mix_pool')}</div>
        <div class="fg-dir-tools">
          ${mixButton('all', '全选')}${mixButton('plain', '仅底图')}${mixButton('carriers', single ? '仅载体混拼' : '仅载体页混拼')}${single ? button('mix', 'tweet_dual', '🐦推文双拼', `data-dir-scope="${scope}" data-dir-cap="tweet"`) : ''}${mixButton('reset', '恢复默认 4:3')}
        </div>
        <div class="fg-dir-pool" data-dir-show="${scope}Pool">
          ${mixButton('base', single ? '纯插图底图' : '纯漫画底图')}
          ${catalog.map(c => {
            const capAttr = c.id === 'tweet' ? ' data-dir-cap="tweet"'
              : ((c.id === 'folio' || c.id === 'm_folio') ? ' data-dir-cap="folio"' : '');
            return button('mix', c.id, c.short, `data-dir-scope="${scope}"${capAttr}`);
          }).join('')}
        </div>
        <div data-dir-show="${scope}Ratio">
          <div class="fg-dir-row"><b>底图与载体配比</b>${question('mix_ratio')}</div>
          <div class="fg-dir-tiers">${RATIO_TIERS.map(r => mixButton(r.key, r.label)).join('')}</div>
        </div>
        <div class="fg-dir-preview" data-dir-text="${scope}Preview"></div>
      </section>`;
    }
    pane.innerHTML = `<div class="fg-dir-top">
        <div class="fg-dir-row"><h2>正文生图预设</h2>
          <span data-dir-show="dualOnly">${question('overview')}</span>
          <span class="fg-dir-tier" data-dir-show="genOnly" data-dir-text="tierBadge" hidden></span>
        </div>
        <div class="fg-dir-row">
          <span data-dir-show="dualOnly">${button('help', 'directory', '📚 目录速查')}</span>
          ${button('ctrl-undo', '', atlasIcon('undo') + '撤销', 'data-dir-show="canUndo" hidden')}
          ${button('refresh', '', atlasIcon('refresh') + '刷新')}
        </div>
      </div>
      <div class="fg-dir-info">
        <div class="fg-dir-row">${dot}<strong data-dir-text="preset"></strong><span data-dir-text="profile"></span></div>
        <div data-dir-show="temporary">档案中的正文生图选项已临时调整</div>
      </div>
      <div class="fg-dir-message" role="status">
        <div data-dir-text="status"></div>
        <div class="fg-dir-feedback" id="fg_director_feedback" hidden></div>
      </div>
      <div class="fg-dir-grid" data-dir-show="dualConnected" hidden>
        <section class="fg-dir-card">
          <div class="fg-dir-row"><h3>创作模式</h3><span data-dir-text="summary"></span></div>
          <div class="fg-dir-engines">${engines.map((engine, i) =>
            `<div class="fg-dir-pair">${button('engine', engine, engine)}${question(i ? 'engine_manga' : 'engine_single')}</div>`).join('')}</div>
          ${engines.map(engine => `<div class="fg-dir-modes" data-dir-show="${engine}">
            ${MODES.filter(m => m.engine === engine).map(m => {
              const capAttr = m.key === '单格_推文' ? ' data-dir-cap="tweet"'
                : (m.key === '单格_杂志' ? ' data-dir-cap="magazine"'
                  : ((m.key === '单格_手札' || m.key === '多格_手札') ? ' data-dir-cap="folio"' : ''));
              return `<div class="fg-dir-pair"${capAttr}>${button('mode', m.key, m.icon + ' ' + m.label, `title="${m.desc}"`)}${question('mode_' + m.key)}</div>`;
            }).join('')}
          </div>`).join('')}
          <div class="fg-dir-caption" data-dir-text="description"></div>
          ${mixDrawer('s')}${mixDrawer('m')}
        </section>
        <div class="fg-dir-side">
          <section class="fg-dir-card">
            <div class="fg-dir-top">
              <div class="fg-dir-row"><h3 data-dir-text="countTitle"></h3>${question('ctrl_count')}</div>
              ${stepper('count', '生图数量')}
            </div>
            <div class="fg-dir-counts">${[1, 3, 5, 7, 10, 15].map(n => button('count', n, n)).join('')}</div>
            <div class="fg-dir-top fg-dir-divider" data-dir-show="climax">
              <div class="fg-dir-row"><b>★ 高潮单格页</b><span data-dir-text="limit"></span>${question('ctrl_climax')}</div>
              ${stepper('climax', '高潮单格页')}
            </div>
          </section>
          <section class="fg-dir-card">
            ${toggles.map(([kind, label]) => `<div class="fg-dir-top">
              <div class="fg-dir-row"><h3>${label}</h3>${question('ctrl_' + kind)}${kind === 'bubble' ? '<span class="fg-dir-badge" data-dir-show="bubMuted" hidden>纯净无字静默</span>' : ''}</div>
              ${button(kind, '', '', `aria-label="${label}" data-dir-text="${kind}"`)}
            </div>`).join('')}
            <div class="fg-dir-top fg-dir-divider" data-dir-show="eggCount" hidden>
              <div class="fg-dir-row"><b>🎁 彩蛋数量</b>${question('ctrl_egg_count')}<span>1–5 张 · 同步注入</span></div>
              ${stepper('eggCount', '彩蛋数量')}
            </div>
            <div class="fg-dir-divider" data-dir-show="eggMode" hidden>
              <div class="fg-dir-row"><b>🎁 彩蛋互动</b>${question('ctrl_egg_mode')}<span class="fg-dir-badge" data-dir-show="eggRotBadge" data-dir-text="eggRotText" hidden></span></div>
              <div class="fg-dir-egg-tiers">${EGG_INTERACT_TIERS.map(t => button('eggMode', t.key, t.label, `title="${t.toast}"`)).join('')}</div>
            </div>
            <div class="fg-dir-divider" data-dir-show="folioLayout" hidden>
              <div class="fg-dir-row"><b>✒️ 手札版式</b>${question('ctrl_folio_layout')}</div>
              <div class="fg-dir-pol-tiers">${FOLIO_LAYOUT_TIERS.map(t => button('folioLayout', t.key, t.label, `title="${t.toast}"`)).join('')}</div>
            </div>
            <div class="fg-dir-divider" data-dir-show="polaroidStyle" hidden>
              <div class="fg-dir-row"><b>📸 拍立得款式</b>${question('ctrl_polaroid')}<span class="fg-dir-badge" data-dir-show="polCustom" hidden>自定义风味</span></div>
              <div class="fg-dir-pol-tiers">${POLAROID_TIERS.map(t => button('polaroid', t.key, t.label, `title="${t.toast}"`)).join('')}</div>
            </div>
            <div class="fg-dir-divider" data-dir-show="wardrobe" hidden>
              <div class="fg-dir-row"><b>👗 服装演出</b>${question('ctrl_wardrobe_mode')}</div>
              <div class="fg-dir-pol-tiers">${WARDROBE_MODE_TIERS.map(t => button('wardrobeMode', t.key, t.label)).join('')}</div>
              <div class="fg-dir-row" style="margin-top:8px;"><b>⚤ 生效性别</b>${question('ctrl_wardrobe_gender')}</div>
              <div class="fg-dir-pol-tiers">${WARDROBE_GENDER_TIERS.map(t => button('wardrobeGender', t.key, t.label)).join('')}</div>
              <button type="button" class="fg-dir-link" style="margin-top:8px;" data-dir-action="wardrobe-crew"><span>🎭 剧组试镜与衣柜 · 本聊天独立存档</span><b>打开剧组 ›</b></button>
            </div>
            <button type="button" class="fg-dir-link" data-dir-action="eggs"><span data-dir-text="atlasEgg"></span><b>管理彩蛋 ›</b></button>
          </section>
          <div class="fg-dir-top fg-dir-footer">
            <div class="fg-dir-row">首页快捷卡${question('dock_tab')}</div>
            ${button('repair', '', '修复门控', 'title="按当前预设重新核对并修复 17 个互斥组"')}
          </div>
        </div>
      </div>
      <div class="fg-dir-gen-grid" id="fg_dir_gen_grid" data-dir-show="genConnected" hidden></div>`;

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
      for (const input of inputs) {
        const k = input.dataset.dirInput;
        if (k === 'climax' && input.max !== String(maxC)) input.max = String(maxC);
        const s = String(eff[k] ?? '');
        if (input.value !== s) input.value = s;
      }
      for (const el of labels) {
        const k = el.dataset.dirText;
        if (k === 'count') {
          const s = String(nextCount);
          if (el.textContent !== s) el.textContent = s;
        } else if (k === 'limit') {
          const s = `0–${maxC}${nextClimax > maxC ? ' · 超出上限' : ''}`;
          if (el.textContent !== s) el.textContent = s;
        }
      }
      if (kind === 'count' && view.mix && !view.custom.length) {
        const preview = buildMixVariablesAndPreview(nextCount, view.mix, view.gen);
        for (const el of labels) {
          const k = el.dataset.dirText;
          if (k === 'sPreview' || k === 'mPreview') {
            if (el.textContent !== preview[k]) el.textContent = preview[k];
          }
        }
      }
      for (const b of buttons) {
        const { dirAction: act, dirValue: val, dirNumber: dn } = b.dataset;
        if (act === 'count') {
          const sel = String(nextCount === Number(val));
          if (b.getAttribute('aria-pressed') !== sel) b.setAttribute('aria-pressed', sel);
        } else if (act === 'step') {
          const isCount = dn === 'count', isEggC = dn === 'eggCount';
          const lo = (isCount || isEggC) ? 1 : 0;
          const hi = isCount ? 30 : (isEggC ? 5 : maxC);
          const dis = !view.writable || (Number(val) < 0 ? eff[dn] <= lo : eff[dn] >= hi);
          if (b.disabled !== dis) b.disabled = dis;
        }
      }
    }
    function flushPendingStep() {
      if (!pendingStep) return;
      const job = pendingStep;
      clearPendingStep();
      if (!view || job.value === view[job.kind]) return;
      apply({ kind: job.kind, value: job.value });
    }
    function queueStep(kind, delta) {
      if (!view || !view.writable) return;
      if (pendingStep && pendingStep.kind !== kind) flushPendingStep();
      if (!view || !view.writable) return;
      const isCount = kind === 'count', isEggC = kind === 'eggCount';
      const lo = (isCount || isEggC) ? 1 : 0;
      const hi = isCount ? 30 : (isEggC ? 5 : Math.ceil(view.count / 2));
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
      const hint = directory ? '' : buildLiveHelpHint(helpKey, DirectorBridge.capture());
      const overview = item.key === 'overview';
      const list = entries => '<ul>' + entries.map(line => `<li>${escapeHtml(line)}</li>`).join('') + '</ul>';
      const body = directory ? [...new Set(HELP_CATALOG.map(h => h.cat))].map(cat =>
        `<h3>${cat}</h3><div class="fg-dir-index">${HELP_CATALOG.filter(h => h.cat === cat)
          .map(h => button('help', h.key, h.icon + ' ' + h.short, h.key === helpKey ? 'aria-current="true"' : '')).join('')}</div>`).join('') :
        `${hint ? `<div class="fg-dir-preview">${escapeHtml(hint)}</div>` : ''}
         <h3>核心效果</h3><p>${escapeHtml(item.effect)}</p>
         <h3>底层机制与开关联动</h3>${list(overview ? DirectorHelp.atlasOverview : item.mech)}
         ${overview ? `<details><summary>旧版独立脚本的状态灯与选版说明（仅供对照）</summary>${list(item.mech.slice(1))}</details>` : ''}
         <h3>导演实战建议</h3><p>${escapeHtml(item.tip)}</p>`;
      help.innerHTML = `<section class="fg-dir-dialog">
        <header class="fg-dir-top">
          <h2 id="fg_director_help_title">${directory ? `📚 导演台 ${size} 项功能速查目录` : item.icon + ' ' + item.title}</h2>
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

    function shortCountBadge(val) {
      const s = String(val || '').trim();
      if (!s) return '';
      return s.length <= 8 ? s : '动态策略';
    }

    function renderGenericQuickBar(next) {
      const controls = next.controls || [];
      const parts = [];
      const dis = next.writable ? '' : ' disabled';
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
          const shortLbl = c.isEgg ? '彩蛋' : (c.label.length > 6 ? c.label.slice(0, 6) + '…' : c.label);
          parts.push(`<button type="button" data-dir-action="ctrl-${c.kind}" data-dir-ctrl="${cid}" aria-pressed="${Boolean(c.enabled)}" title="${escapeHtml(c.label)}"${dis}>${escapeHtml(shortLbl)}</button>`);
        } else if (c.kind === 'wardrobe') {
          parts.push(`<div class="fg-dir-segment">${WARDROBE_MODE_TIERS.map(t =>
            `<button type="button" data-dir-action="ctrl-wardrobe-mode" data-dir-ctrl="${cid}" data-dir-value="${t.key}" aria-pressed="${c.mode === t.key}"${dis}>${t.label}</button>`
          ).join('')}</div>`);
        } else if (c.kind === 'egg-setup') {
          parts.push(`<button type="button" data-dir-action="director" title="前往预设页配置彩蛋开关">彩蛋·未配置</button>`);
        }
      }
      genQuickBar.innerHTML = parts.join('');
    }

    function renderGenericPane(next) {
      const controls = next.controls || [];
      const dis = next.writable ? '' : ' disabled';
      const cards = [];
      const featureRows = [];

      for (const c of controls) {
        const cid = escapeHtml(c.id);
        if (c.kind === 'count') {
          const chips = Array.isArray(c.chips) && c.chips.length ? c.chips : GENERIC_COUNT_CHIPS;
          const isCustomOpen = customCountOpenId === c.id;
          const isLong = c.value.length > 10;
          const modified = Boolean(c.originalValue && c.value !== c.originalValue);
          const customPressed = isCustomOpen || !chips.includes(c.value);
          cards.push(`<section class="fg-dir-card">
            <div class="fg-dir-top">
              <h3>${escapeHtml(c.label)}</h3>
              <span class="fg-dir-val-tag">${escapeHtml(isLong ? '自然语言策略' : '当前 ' + c.value)}</span>
            </div>
            ${isLong ? `<div class="fg-dir-caption fg-dir-quote">${escapeHtml(c.value)}</div>` : ''}
            <div class="fg-dir-gen-chips">
              ${chips.map(chip =>
                `<button type="button" data-dir-action="ctrl-count" data-dir-ctrl="${cid}" data-dir-value="${chip}" aria-pressed="${c.value === chip}"${dis}>${chip}</button>`
              ).join('')}
              <button type="button" data-dir-action="ctrl-custom-open" data-dir-ctrl="${cid}" aria-pressed="${customPressed}"${dis}>自定义</button>
            </div>
            ${isCustomOpen ? `<div class="fg-dir-custom-box">
              <input type="text" class="fg-dir-custom-input" data-dir-custom-input="${cid}" value="${escapeHtml(c.value)}" placeholder="输入数量、区间（如 3-4）或文字策略" aria-label="自定义${escapeHtml(c.label)}"${dis} />
              <div class="fg-dir-row fg-dir-custom-acts">
                <button type="button" data-dir-action="ctrl-custom-cancel" data-dir-ctrl="${cid}">取消</button>
                <button type="button" data-dir-action="ctrl-custom-apply" data-dir-ctrl="${cid}" class="fg-dir-primary"${dis}>应用</button>
              </div>
            </div>` : ''}
            ${modified ? `<div class="fg-dir-top fg-dir-divider">
              <span class="fg-dir-note">原值：${escapeHtml(c.originalValue.length > 26 ? c.originalValue.slice(0, 26) + '…' : c.originalValue)}</span>
              <button type="button" data-dir-action="ctrl-restore-original" data-dir-ctrl="${cid}"${dis}>恢复原策略</button>
            </div>` : ''}
            ${c.isEggCount ? `<div class="fg-dir-note">✨ 修改后将自动同步图鉴彩蛋池抽取对应条数注入世界书。</div>` : ''}
            ${c.hasProseRuleHint ? `<div class="fg-dir-note">ⓘ 该预设另有正文数量规则，修改变量可能无法完全决定最终张数。</div>` : ''}
          </section>`);
        } else if (c.kind === 'egg-setup') {
          const open = eggSetupOpenId === c.id;
          cards.push(`<section class="fg-dir-card">
            <div class="fg-dir-top">
              <h3>${escapeHtml(c.label)}</h3>
              <span class="fg-dir-val-tag">未配置</span>
            </div>
            <div class="fg-dir-caption">该预设引用了 ${c.refCount} 次彩蛋开关，但未定义初始值。</div>
            ${open ? `<div class="fg-dir-setup-box">
              <div class="fg-dir-caption">将在当前预设的配置中心补充一条彩蛋变量，原有彩蛋规则保持不变。</div>
              <div class="fg-dir-row fg-dir-custom-acts">
                <button type="button" data-dir-action="ctrl-egg-setup-cancel" data-dir-ctrl="${cid}">取消</button>
                <button type="button" data-dir-action="ctrl-egg-setup" data-dir-ctrl="${cid}" data-dir-value="关"${dis}>设置为关</button>
                <button type="button" data-dir-action="ctrl-egg-setup" data-dir-ctrl="${cid}" data-dir-value="开" class="fg-dir-primary"${dis}>设置为开</button>
              </div>
            </div>` : `<div class="fg-dir-row fg-dir-custom-acts">
              <button type="button" data-dir-action="ctrl-egg-setup-open" data-dir-ctrl="${cid}"${dis}>配置彩蛋开关</button>
            </div>`}
            <button type="button" class="fg-dir-link" data-dir-action="eggs"><span>图鉴彩蛋注入 · ${eggCfg.enabled ? '已开启' : '未开启'}</span><b>管理彩蛋 ›</b></button>
          </section>`);
        } else if (c.isEgg && (c.kind === 'toggle' || c.kind === 'entry')) {
          cards.push(`<section class="fg-dir-card">
            <div class="fg-dir-top">
              <h3>${escapeHtml(c.label)}</h3>
              <button type="button" data-dir-action="ctrl-${c.kind}" data-dir-ctrl="${cid}" aria-pressed="${Boolean(c.enabled)}"${dis}>${c.enabled ? '已开启' : '已关闭'}</button>
            </div>
            <button type="button" class="fg-dir-link" data-dir-action="eggs"><span>图鉴彩蛋注入 · ${eggCfg.enabled ? '已开启' : '未开启'}</span><b>管理彩蛋 ›</b></button>
          </section>`);
        } else if (c.kind === 'wardrobe') {
          cards.push(`<section class="fg-dir-card">
            <div class="fg-dir-row"><h3>👗 ${escapeHtml(c.label)}</h3>${question('ctrl_wardrobe_mode')}<span class="fg-dir-badge">通用特征识别</span></div>
            <div class="fg-dir-pol-tiers">${WARDROBE_MODE_TIERS.map(t =>
              `<button type="button" data-dir-action="ctrl-wardrobe-mode" data-dir-ctrl="${cid}" data-dir-value="${t.key}" aria-pressed="${c.mode === t.key}"${dis}>${t.label}</button>`
            ).join('')}</div>
            ${c.hasGender ? `<div class="fg-dir-row fg-dir-divider"><b>⚤ 生效性别</b>${question('ctrl_wardrobe_gender')}</div>
            <div class="fg-dir-pol-tiers">${WARDROBE_GENDER_TIERS.map(t =>
              `<button type="button" data-dir-action="ctrl-wardrobe-gender" data-dir-ctrl="${cid}" data-dir-value="${t.key}" aria-pressed="${c.gender === t.key}"${dis}>${t.label}</button>`
            ).join('')}</div>` : ''}
            <button type="button" class="fg-dir-link" data-dir-action="wardrobe-crew"><span>🎭 剧组试镜与衣柜 · 本聊天独立存档</span><b>打开剧组 ›</b></button>
          </section>`);
        } else if (c.kind === 'exclusive') {
          featureRows.push(`<div class="fg-dir-feat-blk">
            <div class="fg-dir-top">
              <h3>${escapeHtml(c.label)}</h3>
              ${c.activeEntryId === null ? '<span class="fg-dir-val-tag">当前未明确选择</span>' : ''}
            </div>
            <div class="fg-dir-exclusive">${c.options.map(o =>
              `<button type="button" data-dir-action="ctrl-exclusive" data-dir-ctrl="${cid}" data-dir-value="${escapeHtml(o.entryId)}" aria-pressed="${c.activeEntryId === o.entryId}"${dis}>${escapeHtml(o.label)}</button>`
            ).join('')}</div>
          </div>`);
        } else if (c.kind === 'toggle' || c.kind === 'entry') {
          featureRows.push(`<div class="fg-dir-top${featureRows.length ? ' fg-dir-divider' : ''}">
            <span class="fg-dir-feat-lbl">${escapeHtml(c.label)}</span>
            <button type="button" data-dir-action="ctrl-${c.kind}" data-dir-ctrl="${cid}" aria-pressed="${Boolean(c.enabled)}"${dis}>${c.enabled ? '已开启' : '已关闭'}</button>
          </div>`);
        }
      }

      if (featureRows.length) {
        cards.splice(cards.length > 0 ? 1 : 0, 0, `<section class="fg-dir-card">${featureRows.join('')}</section>`);
      }
      genGrid.classList.toggle('single', cards.length <= 1);
      genGrid.innerHTML = cards.join('');
    }

    function sync(next) {
      const presetKey = `${next.adapter || ''}:${next.presetName || ''}`;
      if (presetKey !== lastPresetKey) {
        customCountOpenId = '';
        eggSetupOpenId = '';
        lastPresetKey = presetKey;
      }
      view = next;
      const isDual = view.adapter === 'dual-core';
      const isGen = view.adapter === 'generic' || view.adapter === 'schema-v1';
      const { connected, writable, engine, count, climax, mode, mix, gen } = view;
      const manga = isDual && engine === '多格';
      const meta = isDual ? MODES.find(m => m.key === mode) : null;
      const max = isDual ? Math.ceil(count / 2) : 0;
      const collapsed = cfg.directorQuickCollapsed;
      let light = 'off';
      if (writable) {
        if (isDual) light = (gen < 8 || view.repairs || view.custom.length) ? 'warn' : 'ready';
        else light = view.schemaWarning ? 'warn' : 'ready';
      }
      for (const root of [quick, pane]) root.dataset.dirLight = light;
      quick.hidden = !writable;
      if (collapse) {
        collapse.setAttribute('aria-controls', isDual ? 'fg_dir_quick_bar' : 'fg_dir_gen_quick_bar');
        collapse.setAttribute('aria-expanded', String(!collapsed));
        collapse.setAttribute('aria-label', collapsed ? '展开预设快捷卡' : '收起预设快捷卡');
      }
      const genCountCtrl = isGen ? (view.controls || []).find(c => c.kind === 'count' && !c.isEggCount) : null;
      const cap = isDual ? capabilities(gen) : { magazine: false, mix: false, polaroidStyle: false, tweet: false, folio: false, folioLayout: false, eggInteract: false, v17: false, wardrobe: false };
      const bubMuted = isDual && cap.polaroidStyle && mode === '单格_拍立得' && view.polaroidStyle === '纯净无字' && view.bubble === '开';
      const eggRotOn = isDual && cap.eggInteract && view.egg === '开' && Boolean(cfg.directorEggAutoRotate);
      const show = {
        dualOnly: isDual || !connected,
        genOnly: isGen,
        dualHeadStep: isDual,
        genCountBadge: isGen && Boolean(genCountCtrl),
        dualExpanded: isDual && !collapsed,
        genExpanded: isGen && !collapsed,
        dualConnected: connected && isDual,
        genConnected: connected && isGen,
        canUndo: isGen && Boolean(view.canUndo),
        temporary: view.temporary,
        单格: isDual && !manga,
        多格: isDual && manga,
        climax: isDual && manga && climax !== null,
        eggCount: isDual && view.eggCount !== null && view.eggCount !== undefined && view.egg === '开',
        eggMode: isDual && cap.eggInteract && view.egg === '开',
        eggRotBadge: eggRotOn,
        folioLayout: isDual && cap.folioLayout,
        polaroidStyle: isDual && cap.polaroidStyle,
        wardrobe: isDual && cap.wardrobe,
        polCustom: isDual && Boolean(view.polaroidCustom),
        bubMuted,
      };
      for (const el of capNodes) el.hidden = !cap[el.dataset.dirCap];
      let status = view.reason || '';
      if (!status) {
        if (isDual) {
          status = gen < 8 ? '旧版双核 · 当前版本未提供自选轮换池' : '17 个互斥组正常';
          if (writable && view.repairs) status = `发现 ${view.repairs} 条门控与当前模式不符，可一键修复。`;
          else if (writable && view.custom.length) status = '检测到自定义配方，已暂停数量联动。请在对应轮换池检查。';
        } else if (isGen) {
          status = view.schemaWarning || (view.adapter === 'schema-v1'
            ? `已加载作者声明的 ${view.controls.length} 项核心配置${view.author ? ' · ' + view.author : ''}`
            : `已精简识别 ${view.controls.length} 项核心生图配置，其余条目保持原状`);
        }
      } else if (view.schemaWarning && !status.includes('schema')) {
        status = `${view.schemaWarning} ${status}`;
      }

      const text = {
        preset: view.presetName || '未选择预设',
        profile: view.profileName ? '档案 · ' + view.profileName : '',
        tierBadge: view.tierLabel || '',
        genCountShort: genCountCtrl ? shortCountBadge(genCountCtrl.value) : '',
        status,
        count: isDual ? count : '',
        countTitle: manga ? '基准页数 · 1–30' : '生图数量 · 1–30',
        summary: connected && isDual ? `已启用 ${view.activeEntries} / ${view.totalEntries} 条` : '',
        limit: isDual ? `0–${max}${climax > max ? ' · 超出上限' : ''}` : '',
        description: meta ? meta.short + ' · ' + meta.desc : '',
        bubble: isDual ? (view.bubble === '开' ? '已开启' : '已关闭') : '',
        egg: isDual ? (view.egg === '开' ? '已开启' : '已关闭') : '',
        eggRotText: eggRotOn ? `轮抽中 · ${view.eggMode || EGG_ROTATION_POOL[cfg.directorEggRotIdx || 0]}` : '',
        atlasEgg: '图鉴彩蛋注入 · ' + (eggCfg.enabled ? '已开启' : '未开启'),
      };
      if (isDual && mix) {
        const preview = buildMixVariablesAndPreview(count, mix, gen);
        for (const s of ['s', 'm']) {
          const custom = view.custom.includes(s);
          show[s + 'Mix'] = mode === (s === 's' ? '单格_轮换' : '多格_轮换');
          show[s + 'Pool'] = !custom;
          show[s + 'Ratio'] = !custom && mix[s + 'Base'] && mix[s + 'Carriers'].length > 0;
          text[s + 'Preview'] = custom ? '自定义配方已保护。恢复默认将替换本池的配额和黑白名单。' : preview[s + 'Preview'];
        }
      }
      for (const el of sections) {
        const wantHidden = !show[el.dataset.dirShow];
        if (el.hidden !== wantHidden) el.hidden = wantHidden;
      }
      for (const el of labels) {
        const value = String(text[el.dataset.dirText] ?? '');
        if (el.textContent !== value) el.textContent = value;
        if (el.dataset.dirText === 'preset' && el.title !== value) el.title = value;
      }
      if (isDual) {
        const maxStr = String(max);
        for (const input of inputs) {
          const key = input.dataset.dirInput;
          const wantDis = !writable;
          if (input.disabled !== wantDis) input.disabled = wantDis;
          if (key === 'climax' && input.max !== maxStr) input.max = maxStr;
          const value = String(view[key] ?? '');
          if (input.value !== value) input.value = value;
        }
        for (const b of buttons) {
          const { dirAction: kind, dirValue: value, dirScope: s, dirNumber } = b.dataset;
          if (['help', 'refresh', 'collapse', 'eggs', 'director', 'wardrobe-crew', 'ctrl-undo'].includes(kind)) continue;
          let selected;
          let wantDis = !writable;
          if (!connected) {
            if (b.disabled !== wantDis) b.disabled = wantDis;
            continue;
          }
          if (kind === 'engine') selected = engine === value;
          if (kind === 'mode') selected = mode === value;
          if (kind === 'bubble' || kind === 'egg') selected = view[kind] === '开';
          if (kind === 'polaroid') selected = view.polaroidStyle === value;
          if (kind === 'wardrobeMode') selected = view.wardrobeMode === value;
          if (kind === 'wardrobeGender') selected = view.wardrobeGender === value;
          if (kind === 'folioLayout') selected = view.folioLayout === value;
          if (kind === 'eggMode') selected = cfg.directorEggAutoRotate ? value === '自动轮抽' : view.eggMode === value;
          if (kind === 'count') selected = count === Number(value);
          if (kind === 'step') {
            const isCount = dirNumber === 'count';
            const isEggC = dirNumber === 'eggCount';
            const lo = (isCount || isEggC) ? 1 : 0;
            const hi = isCount ? 30 : (isEggC ? 5 : max);
            wantDis ||= Number(value) < 0 ? view[dirNumber] <= lo : view[dirNumber] >= hi;
          }
          if (kind === 'mix' && mix) {
            wantDis ||= view.custom.includes(s) && value !== 'reset';
            if (value === 'base') selected = mix[s + 'Base'];
            else if (value === 'tweet_dual') selected = s === 's' && !mix.sBase && mix.sCarriers.includes('tweet') && mix.sCarriers.length === 2;
            else if (value.includes(':')) selected = mix[s + 'Ratio'] === value;
            else if (!['all', 'reset', 'plain', 'carriers'].includes(value)) selected = mix[s + 'Carriers'].includes(value);
          }
          if (b.disabled !== wantDis) b.disabled = wantDis;
          if (selected !== undefined) {
            const nextPressed = String(selected);
            if (b.getAttribute('aria-pressed') !== nextPressed) b.setAttribute('aria-pressed', nextPressed);
          }
        }
        if (genQuickBar.firstChild) genQuickBar.innerHTML = '';
        if (genGrid.firstChild) genGrid.innerHTML = '';
      } else if (isGen) {
        renderGenericQuickBar(view);
        renderGenericPane(view);
      } else {
        if (genQuickBar.firstChild) genQuickBar.innerHTML = '';
        if (genGrid.firstChild) genGrid.innerHTML = '';
      }
    }

    function refresh() {
      flushPendingStep();
      hideFeedback();
      sync(DirectorBridge.capture());
    }
    function apply(action) {
      if (!view) return;
      if (pendingStep) flushPendingStep();
      const result = DirectorBridge.commit(view, action);
      if (result.ok) {
        if (action.kind === 'ctrl-count' || action.kind === 'ctrl-restore-original' || action.kind === 'ctrl-undo') customCountOpenId = '';
        if (action.kind === 'ctrl-egg-setup' || action.kind === 'ctrl-undo') eggSetupOpenId = '';
        if ((action.kind === 'eggCount' || action.kind === 'ctrl-count' || action.kind === 'ctrl-restore-original') && typeof eggSyncWithPresetCount === 'function') {
          eggSyncWithPresetCount('预设彩蛋数量变更').catch(() => {});
        }
      }
      sync(result.view);
      flash(result.message, !result.ok);
    }
    function commitNumber(input) {
      clearPendingStep();
      const kind = input.dataset.dirInput;
      const value = Number(input.value);
      if (!input.value.trim() || !Number.isInteger(value)) {
        sync(view);
        flash('请输入整数。', true);
      } else if (value !== view[kind]) apply({ kind, value });
    }
    function findCustomInput(ctrlId) {
      return [...genGrid.querySelectorAll('[data-dir-custom-input]')].find(el => el.dataset.dirCustomInput === ctrlId);
    }
    function commitCustomCount(ctrlId) {
      const inp = findCustomInput(ctrlId);
      if (!inp) return;
      apply({ kind: 'ctrl-count', id: ctrlId, value: inp.value });
    }

    modal.addEventListener('click', e => {
      if (e.target === help) { e.stopPropagation(); closeHelp(); return; }
      const b = e.target.closest?.('[data-dir-action]');
      if (!b || b.disabled) return;
      if (!quick.contains(b) && !pane.contains(b) && !help.contains(b) &&
          !(b.dataset.dirAction === 'director' && modal.querySelector('#fg_pane_eggs')?.contains(b))) return;
      e.stopPropagation();
      const { dirAction: kind, dirValue: value, dirScope: scope, dirNumber, dirCtrl: ctrlId } = b.dataset;
      if (kind === 'help') { showHelp(value, b); return; }
      if (kind === 'close-help') { closeHelp(); return; }
      if (kind === 'refresh') { refresh(); flash(view.reason || '已刷新当前预设', !view.writable); return; }
      if (kind === 'director' || kind === 'eggs') {
        modal.querySelector(`.fg-tab[data-tab="${kind}"]`)?.click();
        return;
      }
      if (kind === 'wardrobe-crew') {
        if (typeof WardrobeUI !== 'undefined') WardrobeUI.openCrewDrawer();
        return;
      }
      if (!view) return;
      if (kind === 'collapse') {
        cfg.directorQuickCollapsed = !cfg.directorQuickCollapsed;
        saveCfg();
        sync(view);
      } else if (kind === 'ctrl-custom-open') {
        customCountOpenId = customCountOpenId === ctrlId ? '' : ctrlId;
        sync(view);
        if (customCountOpenId) findCustomInput(ctrlId)?.focus?.();
      } else if (kind === 'ctrl-custom-cancel') {
        customCountOpenId = '';
        sync(view);
      } else if (kind === 'ctrl-custom-apply') {
        commitCustomCount(ctrlId);
      } else if (kind === 'ctrl-egg-setup-open') {
        eggSetupOpenId = eggSetupOpenId === ctrlId ? '' : ctrlId;
        sync(view);
      } else if (kind === 'ctrl-egg-setup-cancel') {
        eggSetupOpenId = '';
        sync(view);
      } else if (kind === 'ctrl-undo') {
        apply({ kind: 'ctrl-undo' });
      } else if (kind.startsWith('ctrl-')) {
        apply({ kind, id: ctrlId, value });
      } else if (kind === 'engine') {
        apply({ kind: 'mode', value: view.engine === value ? view.mode : value + '_轮换' });
        const rail = quick.querySelector('#fg_dir_quick_bar');
        if (rail) rail.scrollLeft = 0;
      } else if (kind === 'step') {
        queueStep(dirNumber, Number(value));
      } else if (kind === 'eggMode') {
        if (value === '自动轮抽') {
          const already = Boolean(cfg.directorEggAutoRotate);
          cfg.directorEggAutoRotate = true;
          cfg.directorEggRotIdx = ((cfg.directorEggRotIdx || 0) + (already ? 1 : 0)) % EGG_ROTATION_POOL.length;
          saveCfgDebounced();
          const picked = EGG_ROTATION_POOL[cfg.directorEggRotIdx];
          const res = DirectorBridge.commit(view, { kind: 'eggMode', value: picked });
          sync(res.view);
          flash(res.ok ? `🎲 彩蛋自动轮抽已开启（本轮预抽：${picked}）` : res.message, !res.ok);
        } else {
          cfg.directorEggAutoRotate = false;
          saveCfgDebounced();
          apply({ kind: 'eggMode', value });
        }
      } else {
        if (kind === 'mix' && value === 'reset' && view.custom.includes(scope) &&
            !topWin.confirm('恢复默认将替换当前轮换池的自定义配额和黑白名单，是否继续？')) return;
        if (kind === 'polaroid' && view.polaroidCustom &&
            !topWin.confirm('当前拍立得风味含自定义修改，切换档位将覆盖 5 项风味变量，是否继续？')) return;
        apply({ kind, scope, value: kind === 'count' ? Number(value) : value });
      }
    });
    pane.addEventListener('change', e => {
      if (e.target.dataset.dirInput) commitNumber(e.target);
    });
    for (const event of ['keydown', 'keyup', 'keypress']) {
      pane.addEventListener(event, e => {
        if (!e.target.dataset.dirInput && !e.target.dataset.dirCustomInput) return;
        e.stopPropagation();
        if (event === 'keydown' && e.key === 'Enter') {
          e.preventDefault();
          if (e.target.dataset.dirInput) commitNumber(e.target);
          else commitCustomCount(e.target.dataset.dirCustomInput);
        } else if (event === 'keydown' && e.key === 'Escape' && e.target.dataset.dirCustomInput) {
          e.preventDefault();
          customCountOpenId = '';
          sync(view);
        }
      });
    }
    help.addEventListener('cancel', e => { e.preventDefault(); closeHelp(); });
    directorPanel = { refresh, flush: flushPendingStep, closeHelp, dispose() { flushPendingStep(); hideFeedback(); closeHelp(); help.remove(); } };
  }
