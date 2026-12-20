  // 预挂载的两处入口共享一次读取和一条操作路径。只有帮助层按需创建内容。
  let directorPanel = null;
  function renderDirectorTab() { directorPanel?.refresh(); }
  function closeDirectorHelp() { directorPanel?.closeHelp(); }
  function cleanupDirector() {
    directorPanel?.dispose();
    directorPanel = null;
  }

  function directorEggLinkHtml() {
    const view = DirectorBridge.capture();
    if (!view.connected) return '';
    return `<button type="button" class="fg-dir-link" data-dir-action="director">
      <span>当前预设彩蛋 · ${view.egg === '开' ? '已开启' : '已关闭'}</span><b>前往调整 ›</b></button>`;
  }

  function mountDirector(modal) {
    cleanupDirector();
    const quick = modal.querySelector('#fg_status_director_quick');
    const pane = modal.querySelector('#fg_pane_director');
    const quickFeedback = modal.querySelector('#fg_director_quick_feedback');
    const { MODES, SINGLE_MIX_CATALOG, MANGA_MIX_CATALOG, RATIO_TIERS, buildMixVariablesAndPreview } = DirectorDualCore;
    const { HELP_CATALOG, HELP_INDEX_MAP, buildLiveHelpHint } = DirectorHelp;
    const button = (action, value, label, attrs = '') =>
      `<button type="button" data-dir-action="${action}" data-dir-value="${value}" ${attrs}>${label}</button>`;
    const question = key => button('help', key, '?',
      `class="fg-dir-q" aria-haspopup="dialog" aria-label="${HELP_CATALOG[HELP_INDEX_MAP.get(key)].short}详解"`);
    const engines = ['单格', '多格'];
    const stepper = (what, label, compact = false) => {
      const count = what === 'count';
      return `<div class="fg-dir-step">
        ${button('step', '-1', '−', `data-dir-number="${what}" aria-label="减少${label}"`)}
        ${compact ? '<b data-dir-text="count"></b>' :
          `<input type="number" inputmode="numeric" step="1" data-dir-input="${what}" aria-label="${label}" min="${count ? 1 : 0}" max="${count ? 30 : 15}">`}
        ${button('step', '1', '+', `data-dir-number="${what}" aria-label="增加${label}"`)}
      </div>`;
    };
    const toggles = [['bubble', '文字气泡', '气泡'], ['egg', '末尾彩蛋', '彩蛋']];
    const dot = '<i class="fg-dir-dot" aria-hidden="true"></i>';
    quick.innerHTML = `<div class="fg-dir-row fg-dir-head">
      ${dot}<strong data-dir-text="preset"></strong>${stepper('count', '生图数量', true)}
      ${button('collapse', '', atlasIcon('arrow'), 'aria-controls="fg_dir_quick_bar"')}
      ${button('director', '', '完整设置 ›', 'class="fg-dir-text-btn"')}</div>
      <div class="fg-dir-rail" id="fg_dir_quick_bar" data-dir-show="expanded">
        <div class="fg-dir-segment">${engines.map(engine => button('engine', engine, engine)).join('')}</div>
        ${engines.map(engine => `<div class="fg-dir-row" data-dir-show="${engine}">
          ${MODES.filter(m => m.engine === engine).map(m => button('mode', m.key, m.key.split('_')[1], `title="${m.desc}"`)).join('')}
        </div>`).join('')}
        ${toggles.map(([kind, , short]) => button(kind, '', short)).join('')}
      </div>`;

    function mixDrawer(scope) {
      const single = scope === 's';
      const catalog = single ? SINGLE_MIX_CATALOG : MANGA_MIX_CATALOG;
      const mixButton = (val, name) => button('mix', val, name, `data-dir-scope="${scope}"`);
      return `<section class="fg-dir-mix" data-dir-show="${scope}Mix">
        <div class="fg-dir-row"><strong>${single ? '单格' : '多格'}轮换自选池</strong>${question('mix_pool')}</div>
        <div class="fg-dir-tools">
          ${mixButton('all', '全选')}${mixButton('plain', '仅底图')}${mixButton('carriers', single ? '仅载体混拼' : '仅载体页混拼')}${mixButton('reset', '恢复默认 4:3')}
        </div>
        <div class="fg-dir-pool" data-dir-show="${scope}Pool">
          ${mixButton('base', single ? '纯插图底图' : '纯漫画底图')}
          ${catalog.map(c => mixButton(c.id, c.short)).join('')}
        </div>
        <div data-dir-show="${scope}Ratio">
          <div class="fg-dir-row"><b>底图与载体配比</b>${question('mix_ratio')}</div>
          <div class="fg-dir-tiers">${RATIO_TIERS.map(r => mixButton(r.key, r.label)).join('')}</div>
        </div>
        <div class="fg-dir-preview" data-dir-text="${scope}Preview"></div>
      </section>`;
    }
    pane.innerHTML = `<div class="fg-dir-top">
        <div class="fg-dir-row"><h2>正文生图预设</h2>${question('overview')}</div>
        <div class="fg-dir-row">${button('help', 'directory', '📚 目录速查')}${button('refresh', '', atlasIcon('refresh') + '刷新')}</div>
      </div>
      <div class="fg-dir-info">
        <div class="fg-dir-row">${dot}<strong data-dir-text="preset"></strong><span data-dir-text="profile"></span></div>
        <div data-dir-show="temporary">档案中的正文生图选项已临时调整</div>
      </div>
      <div class="fg-dir-message" role="status">
        <div data-dir-text="status"></div>
        <div class="fg-dir-feedback" id="fg_director_feedback" hidden></div>
      </div>
      <div class="fg-dir-grid" data-dir-show="connected" hidden>
        <section class="fg-dir-card">
          <div class="fg-dir-row"><h3>创作模式</h3><span data-dir-text="summary"></span></div>
          <div class="fg-dir-engines">${engines.map((engine, i) =>
            `<div class="fg-dir-pair">${button('engine', engine, engine)}${question(i ? 'engine_manga' : 'engine_single')}</div>`).join('')}</div>
          ${engines.map(engine => `<div class="fg-dir-modes" data-dir-show="${engine}">
            ${MODES.filter(m => m.engine === engine).map(m =>
              `<div class="fg-dir-pair">${button('mode', m.key, m.icon + ' ' + m.label, `title="${m.desc}"`)}${question('mode_' + m.key)}</div>`).join('')}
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
              <div class="fg-dir-row"><h3>${label}</h3>${question('ctrl_' + kind)}</div>
              ${button(kind, '', '', `aria-label="${label}" data-dir-text="${kind}"`)}
            </div>`).join('')}
            <button type="button" class="fg-dir-link" data-dir-action="eggs"><span data-dir-text="atlasEgg"></span><b>管理彩蛋 ›</b></button>
          </section>
          <div class="fg-dir-top fg-dir-footer">
            <div class="fg-dir-row">首页快捷卡${question('dock_tab')}</div>
            ${button('repair', '', '修复门控', 'title="按当前预设重新核对并修复 17 个互斥组"')}
          </div>
        </div>
      </div>`;

    const help = topDoc.createElement('dialog');
    help.id = 'fg_director_help';
    help.className = 'fg-director';
    help.setAttribute('aria-labelledby', 'fg_director_help_title');
    modal.appendChild(help);
    const feedback = pane.querySelector('#fg_director_feedback');
    const nodes = selector => [...quick.querySelectorAll(selector), ...pane.querySelectorAll(selector)];
    const labels = nodes('[data-dir-text]');
    const sections = nodes('[data-dir-show]');
    const buttons = nodes('[data-dir-action]');
    const inputs = nodes('[data-dir-input]');
    const collapse = buttons.find(b => b.dataset.dirAction === 'collapse');
    let view = null, feedbackTimer = null, opener = null, helpKey = '';

    function hideFeedback() {
      clearTimeout(feedbackTimer);
      quickFeedback.hidden = feedback.hidden = true;
    }
    function flash(message, warn = false) {
      hideFeedback();
      const bar = activeTab === 'status' ? quickFeedback : feedback;
      bar.textContent = message;
      bar.classList.toggle('fg-dir-warn', warn);
      bar.hidden = false;
      feedbackTimer = setTimeout(hideFeedback, warn ? 4600 : 2600);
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
          <h2 id="fg_director_help_title">${directory ? '📚 导演台 21 项功能速查目录' : item.icon + ' ' + item.title}</h2>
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

    function sync(next) {
      view = next;
      const { connected, writable, engine, count, climax, mode, mix, gen } = view;
      const manga = engine === '多格';
      const meta = MODES.find(m => m.key === mode);
      const max = Math.ceil(count / 2);
      const collapsed = cfg.directorQuickCollapsed;
      const light = !writable ? 'off' : (gen < 8 || view.repairs || view.custom.length ? 'warn' : 'ready');
      for (const root of [quick, pane]) root.dataset.dirLight = light;
      quick.hidden = !writable;
      if (collapse) {
        collapse.setAttribute('aria-expanded', String(!collapsed));
        collapse.setAttribute('aria-label', collapsed ? '展开预设快捷卡' : '收起预设快捷卡');
      }
      const show = { connected, expanded: !collapsed, temporary: view.temporary,
        单格: !manga, 多格: manga, climax: manga && climax !== null };
      let status = view.reason || (gen < 8 ? '旧版双核 · 当前版本未提供自选轮换池' : '17 个互斥组正常');
      if (writable && view.repairs) status = `发现 ${view.repairs} 条门控与当前模式不符，可一键修复。`;
      else if (writable && view.custom.length) status = '检测到自定义配方，已暂停数量联动。请在对应轮换池检查。';
      const text = {
        preset: view.presetName || '未选择预设', profile: view.profileName ? '档案 · ' + view.profileName : '',
        status, count, countTitle: manga ? '基准页数 · 1–30' : '生图数量 · 1–30',
        summary: connected ? `已启用 ${view.activeEntries} / ${view.totalEntries} 条` : '',
        limit: `0–${max}${climax > max ? ' · 超出上限' : ''}`,
        description: meta ? meta.short + ' · ' + meta.desc : '',
        bubble: view.bubble === '开' ? '已开启' : '已关闭',
        egg: view.egg === '开' ? '已开启' : '已关闭',
        atlasEgg: '图鉴彩蛋注入 · ' + (eggCfg.enabled ? '已开启' : '未开启'),
      };
      if (mix) {
        const preview = buildMixVariablesAndPreview(count, mix);
        for (const s of ['s', 'm']) {
          const custom = view.custom.includes(s);
          show[s + 'Mix'] = mode === (s === 's' ? '单格_轮换' : '多格_轮换');
          show[s + 'Pool'] = !custom;
          show[s + 'Ratio'] = !custom && mix[s + 'Base'] && mix[s + 'Carriers'].length > 0;
          text[s + 'Preview'] = custom ? '自定义配方已保护。恢复默认将替换本池的配额和黑白名单。' : preview[s + 'Preview'];
        }
      }
      for (const el of sections) el.hidden = !show[el.dataset.dirShow];
      for (const el of labels) {
        const value = String(text[el.dataset.dirText] ?? '');
        if (el.textContent !== value) el.textContent = value;
        if (el.dataset.dirText === 'preset') el.title = value;
      }
      for (const input of inputs) {
        const key = input.dataset.dirInput;
        input.disabled = !writable;
        if (key === 'climax') input.max = String(max);
        const value = String(view[key] ?? '');
        if (input.value !== value) input.value = value;
      }
      for (const b of buttons) {
        const { dirAction: kind, dirValue: value, dirScope: s, dirNumber } = b.dataset;
        if (['help', 'refresh', 'collapse', 'eggs', 'director'].includes(kind)) continue;
        let selected;
        b.disabled = !writable;
        if (!connected) continue;
        if (kind === 'engine') selected = engine === value;
        if (kind === 'mode') selected = mode === value;
        if (kind === 'bubble' || kind === 'egg') selected = view[kind] === '开';
        if (kind === 'count') selected = count === Number(value);
        if (kind === 'step') {
          const isCount = dirNumber === 'count';
          b.disabled ||= Number(value) < 0 ? view[dirNumber] <= (isCount ? 1 : 0) : view[dirNumber] >= (isCount ? 30 : max);
        }
        if (kind === 'mix' && mix) {
          b.disabled ||= view.custom.includes(s) && value !== 'reset';
          if (value === 'base') selected = mix[s + 'Base'];
          else if (value.includes(':')) selected = mix[s + 'Ratio'] === value;
          else if (!['all', 'reset', 'plain', 'carriers'].includes(value)) selected = mix[s + 'Carriers'].includes(value);
        }
        if (selected !== undefined) b.setAttribute('aria-pressed', String(selected));
      }
    }

    function refresh() {
      hideFeedback();
      sync(DirectorBridge.capture());
    }
    function apply(action) {
      if (!view) return;
      const result = DirectorBridge.commit(view, action);
      sync(result.view);
      flash(result.message, !result.ok);
    }
    function commitNumber(input) {
      const kind = input.dataset.dirInput;
      const value = Number(input.value);
      if (!input.value.trim() || !Number.isInteger(value)) {
        sync(view);
        flash('请输入整数。', true);
      } else if (value !== view[kind]) apply({ kind, value });
    }

    modal.addEventListener('click', e => {
      if (e.target === help) { e.stopPropagation(); closeHelp(); return; }
      const b = e.target.closest?.('[data-dir-action]');
      if (!b || b.disabled) return;
      if (!quick.contains(b) && !pane.contains(b) && !help.contains(b) &&
          !(b.dataset.dirAction === 'director' && modal.querySelector('#fg_pane_eggs')?.contains(b))) return;
      e.stopPropagation();
      const { dirAction: kind, dirValue: value, dirScope: scope, dirNumber } = b.dataset;
      if (kind === 'help') { showHelp(value, b); return; }
      if (kind === 'close-help') { closeHelp(); return; }
      if (kind === 'refresh') { refresh(); flash(view.reason || '已刷新当前预设', !view.writable); return; }
      if (kind === 'director' || kind === 'eggs') {
        modal.querySelector(`.fg-tab[data-tab="${kind}"]`)?.click();
        return;
      }
      if (!view) return;
      if (kind === 'collapse') {
        cfg.directorQuickCollapsed = !cfg.directorQuickCollapsed;
        saveCfg();
        sync(view);
      } else if (kind === 'engine') {
        apply({ kind: 'mode', value: view.engine === value ? view.mode : value + '_轮换' });
        const rail = quick.querySelector('#fg_dir_quick_bar');
        if (rail) rail.scrollLeft = 0;
      } else if (kind === 'step') {
        apply({ kind: dirNumber, value: view[dirNumber] + Number(value) });
      } else {
        if (kind === 'mix' && value === 'reset' && view.custom.includes(scope) &&
            !topWin.confirm('恢复默认将替换当前轮换池的自定义配额和黑白名单，是否继续？')) return;
        apply({ kind, scope, value: kind === 'count' ? Number(value) : value });
      }
    });
    pane.addEventListener('change', e => {
      if (e.target.dataset.dirInput) commitNumber(e.target);
    });
    for (const event of ['keydown', 'keyup', 'keypress']) {
      pane.addEventListener(event, e => {
        if (!e.target.dataset.dirInput) return;
        e.stopPropagation();
        if (event === 'keydown' && e.key === 'Enter') {
          e.preventDefault();
          commitNumber(e.target);
        }
      });
    }
    help.addEventListener('cancel', e => { e.preventDefault(); closeHelp(); });
    directorPanel = { refresh, closeHelp, dispose() { hideFeedback(); closeHelp(); help.remove(); } };
  }
