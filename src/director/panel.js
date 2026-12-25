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
    const { POLAROID_TIERS, FOLIO_LAYOUT_TIERS, EGG_INTERACT_TIERS,
      WARDROBE_MODE_TIERS, WARDROBE_GENDER_TIERS,
      SINGLE_MIX_CATALOG, MANGA_MIX_CATALOG, RATIO_TIERS, capabilities, buildMixVariablesAndPreview } = DirectorDualCore;
    const { HELP_CATALOG, HELP_INDEX_MAP, buildLiveHelpHint } = DirectorHelp;
    const GENERIC_COUNT_CHIPS = ['1', '2', '3', '3-4'];
    const button = (action, value, label, attrs = '') =>
      `<button type="button" data-dir-action="${action}" data-dir-value="${value}" ${attrs}>${label}</button>`;
    const question = key => button('help', key, '?',
      `class="fg-dir-q" aria-haspopup="dialog" aria-label="${escapeHtml(HELP_CATALOG[HELP_INDEX_MAP.get(key)]?.short || key)}详解"`);
    const F = DirectorFeatures, P = DirectorProfiles, prefs = P.prefs;
    const engines = ['单格','多格'];
    const stepper = (what, label, compact = false) => {
      const count = what === 'count', eggC = what === 'eggCount';
      return `<div class="fg-dir-step">
        ${button('step', '-1', '−', `data-dir-number="${what}" aria-label="减少${label}"`)}
        ${compact ? button('numbers','','','data-dir-text="count" aria-label="选择正片数量"') :
          `<input type="number" inputmode="numeric" step="1" data-dir-input="${what}" aria-label="${label}" min="${count || eggC ? 1 : 0}" max="${count ? 30 : (eggC ? 5 : 15)}">`}
        ${button('step', '1', '+', `data-dir-number="${what}" aria-label="增加${label}"`)}
      </div>`;
    };
    const counts = [1,3,5,7,10,15].map(n => button('count',n,n)).join('');
    const dot = '<i class="fg-dir-dot" aria-hidden="true"></i>';
    const quickPick = (key,i) => button('mode',key,escapeHtml(F.mode(key).label),`data-dir-quick="${i}" aria-label="${F.mode(key).short}"`);
    const modeGrid = (engine,home) => {
      const all = F.modes(engine);
      return `<div class="fg-dir-row"><b>${engine}（${all.length} 种）</b>${home?'':question(engine === '单格'?'engine_single':'engine_manga')}</div>
        <p class="fg-dir-note fg-dir-smallhelp">${engine === '单格'?'每张画一个画面':'一页可以有多个画面'}</p>
        <div class="fg-dir-modes">${all.map(m => {
          const rotation = home && m.key.endsWith('_轮换');
          const pick = button(rotation?'engine':'mode',rotation?engine:m.key,escapeHtml(m.label),
            `aria-label="${engine} ${escapeHtml(m.label)}" data-dir-mode="${m.key}"`);
          return home ? `<div class="fg-dir-side">${pick}${button('favorite',m.key,'设为常用',`aria-label="设${m.short}为常用"`)}</div>` :
            `<div class="fg-dir-pair">${pick}${question('mode_'+m.key)}</div>`;
        }).join('')}</div>`;
    };
    quick.innerHTML = `<div class="fg-dir-top">
      <div class="fg-dir-row">${dot}<strong data-dir-text="preset"></strong></div>
      ${button('collapse','',atlasIcon('arrow'),'aria-controls="fg_dir_quick_bar"')}
      ${button('director','','完整设置 ›','class="fg-dir-text-btn"')}</div>
      <p data-dir-text="next"></p>
      <div class="fg-dir-top" data-dir-show="canUndo" hidden><span data-dir-text="undo"></span>${button('ctrl-undo','','撤销')}</div>
      <div class="fg-dir-top" data-dir-show="expanded"><b data-dir-text="profileName"></b>
        ${button('profiles','switch','换方案')}${button('wardrobe-crew','','角色长相与衣柜')}</div>
      <div id="fg_dir_quick_bar" data-dir-show="dualExpanded">
        <div class="fg-dir-top">${stepper('count','正片数量',true)}${button('bubble','','','data-dir-text="quickBubble"')}${button('egg','','','data-dir-text="quickEgg"')}</div>
        <div class="fg-dir-counts" id="fg_dir_numbers" hidden>${counts}</div>
        <div class="fg-dir-tools">${prefs.quickModes.map(quickPick).join('')}${button('all-modes','','全部 '+F.modeCount+' 种画面','aria-expanded="false"')}</div>
        <div id="fg_dir_all" hidden>${engines.map(e=>modeGrid(e,true)).join('')}</div>
        <div id="fg_dir_fav" hidden></div>
      </div>
      <div class="fg-dir-rail" id="fg_dir_gen_quick_bar" data-dir-show="genExpanded" hidden></div>`;

    function mixDrawer(scope) {
      const single = scope === 's';
      const catalog = single ? SINGLE_MIX_CATALOG : MANGA_MIX_CATALOG;
      const mixButton = (val, name) => button('mix', val, name, `data-dir-scope="${scope}"`);
      return `<section class="fg-dir-mix" data-dir-show="${scope}Mix">
        <div class="fg-dir-row"><strong>${single ? '单格' : '多格'}轮换</strong>${question('mix_pool')}</div>
        <div class="fg-dir-preview" data-dir-text="${scope}Preview"></div>
        ${button('mode-mix',scope,'切到'+(single?'单格':'多格')+'自选轮换')}
        <div class="fg-dir-tools">
          ${mixButton('all','全选可一起用的种类')}${mixButton('plain','只要普通画面')}${mixButton('carriers','只要特殊画面')}${single ? button('mix','tweet_dual','原画+推文','data-dir-scope="s" data-dir-cap="tweet"') : ''}${mixButton('reset','恢复默认 4:3')}
        </div>
        ${single?'<p data-dir-cap="tweet">全选不含推文。动态推文可与普通插画及其他特殊画面自由混排，仅与手札二选一互斥。</p>':''}
        <div class="fg-dir-pool" data-dir-show="${scope}Pool">
          ${mixButton('base',single?'普通插画':'普通漫画')}
          ${catalog.map(c => button('mix', c.id, c.short, `data-dir-scope="${scope}"`+
            (c.id === 'tweet'?' data-dir-cap="tweet"':c.id.endsWith('folio')?' data-dir-cap="folio"':''))).join('')}
        </div>
        <div data-dir-show="${scope}Ratio">
          <div class="fg-dir-row"><b>普通与特殊画面比例</b>${question('mix_ratio')}</div>
          <div class="fg-dir-tiers">${RATIO_TIERS.map((r,i)=>mixButton(r.key,['偶尔穿插 ','均衡 ','多放特殊 '][i]+r.key)).join('')}</div>
          <p data-dir-text="${scope}RatioHint"></p>
        </div>
      </section>`;
    }
    const tierButtons = (kind,items) => `<div class="fg-dir-pol-tiers">${items.map(t =>
      button(kind,t.key,t.key === '浓Emo贴纸'?'浓贴纸':t.label,t.minGen ? 'data-dir-cap="wardrobePeek"' : '')).join('')}</div>`;
    const details = {
      mix:mixDrawer('s')+mixDrawer('m'),
      polaroidStyle:`<div class="fg-dir-demo">排版示意 <b>白边照片<br>手写字 ♡</b><b>纯净白框<br>无字</b></div>
        <p>只影响拍立得，单格纯净无字保留全局文字偏好。</p>${question('ctrl_polaroid')}
        <div data-dir-show="polaroidStyle">${tierButtons('polaroid',POLAROID_TIERS)}
        ${button('save-photo','','只保存款式')}${button('combo','polaroid','改为单格拍立得并使用所选款式')}</div>`,
      folioLayout:`<div class="fg-dir-demo">排版示意 <b>上段<br>下段</b><b>整页笔记</b></div>
        <p>手札可把剧情做成翻页笔记。正片和轮换共用，彩蛋另选。</p>${question('ctrl_folio_layout')}
        <div data-dir-show="folioLayout">${tierButtons('folioLayout',FOLIO_LAYOUT_TIERS)}
          <p data-dir-text="draftLayout"></p>${button('save-layout','','只保存版式')}</div>
        <div data-dir-show="folio">${button('combo','folio','','data-dir-text="folioAction" class="fg-dir-primary"')}
          ${button('feature','mix','查看轮换种类与比例')}</div>`,
      climax:`${question('ctrl_climax')}<div data-dir-show="climax"><p data-dir-text="limit"></p>
        ${stepper('climax','整页特写')}${button('combo','manga','改为纯漫画并使用特写页数')}</div>`,
      eggMode:`<div data-dir-show="eggCount">${stepper('eggCount','彩蛋数量')}${question('ctrl_egg_count')}</div>
        ${question('ctrl_egg_mode')}<div data-dir-show="eggMode">${tierButtons('eggMode',EGG_INTERACT_TIERS)}</div>
        <p data-dir-text="eggHint"></p>${button('combo','egg','开启末尾彩蛋','data-dir-show="eggOff"')}`,
      materials:`<p data-dir-text="atlasEgg"></p>${button('materials','','','data-dir-text="materialAction"')}${button('eggs','','管理彩蛋素材 ›')}`,
      wardrobeMode:`<p>${F.wardrobeHelp}</p>${question('ctrl_wardrobe_mode')}
        <div data-dir-show="wardrobe">${tierButtons('wardrobeMode',WARDROBE_MODE_TIERS)}
        <div id="fg_dir_global_hanger_row2" class="fg-wd-hanger-bar"></div>
        <div class="fg-dir-row">三档走光改造的适用角色 ${question('ctrl_wardrobe_gender')}</div>${tierButtons('wardrobeGender',WARDROBE_GENDER_TIERS)}
        <div class="fg-wd-hanger-row2"><label><input type="checkbox" data-dir-wd-cfg="wardrobeLockBaseWhenNoDna"> 新角色自动建档与记原装</label><label><input type="checkbox" data-dir-wd-cfg="wardrobeProtectCanonOutfit"> 原作角色服装保护</label></div></div>`,
      crew:`<p>旧称「锁原装」涉及两件事。按剧情正常穿决定穿哪类，不随剧情换衣决定是否固定款式。</p>${button('wardrobe-crew','','管理长相与衣服 ›')}`,
      recognition:`<p>在剧组内调整发瞳匹配与自动配脸。手选的长相按聊天保存。</p>
        <div class="fg-wd-hanger-row2"><label><input type="checkbox" data-dir-wd-cfg="wardrobeLockBaseWhenNoDna"> 新角色自动建档与记原装</label><label><input type="checkbox" data-dir-wd-cfg="wardrobeProtectCanonOutfit"> 原作角色服装保护</label></div>
        ${button('wardrobe-crew','','打开角色识别设置 ›')}`,
      repair:`<p data-dir-text="repairs"></p>${button('refresh','','重新检查')}${button('repair','','修复不一致的门控','data-dir-show="repair"')}${question('overview')}${question('dock_tab')}`,
    };
    const featureRow = f => `<section class="fg-dir-feature">
      ${button('feature',f.id,`<b>${escapeHtml(f.label)} <small data-dir-text="new_${f.id}"></small></b><span class="fg-dir-smallhelp">${escapeHtml(f.shortHelp)}</span>
        <span data-dir-text="state_${f.id}"></span>`,`class="fg-dir-entry" aria-expanded="false" aria-controls="fg_detail_${f.id}"`)}
      <div class="fg-dir-detail" id="fg_detail_${f.id}" hidden>
        <p data-dir-text="why_${f.id}"></p><div id="fg_dir_related_${f.id}"></div>${details[f.id] || escapeHtml(f.shortHelp)}${button('close-feature',f.id,'取消')}
      </div></section>`;
    pane.innerHTML = `<div class="fg-dir-top"><h2>正文生图预设</h2>
      <div class="fg-dir-row">${button('find','','查找功能')}${button('help','directory','说明')}${button('refresh','','刷新')}</div></div>
      <div id="fg_dir_search" hidden><input id="fg_dir_query" type="search" class="fg-dir-custom-input" aria-label="查找功能" placeholder="试试日记、漫画大图、换脸">
        ${button('clear-find','','清空并返回')}<div id="fg_dir_hits" class="fg-dir-tools"></div></div>
      <div class="fg-dir-grid"><div class="fg-dir-side">
        <section class="fg-dir-card">
          <div class="fg-dir-info">${dot} <strong data-dir-text="preset"></strong> <span data-dir-text="profile"></span>
            <p data-dir-show="temporary">正在临时使用此预设</p></div>
          <div class="fg-dir-message" role="status"><div data-dir-text="status"></div><div class="fg-dir-feedback" id="fg_director_feedback" hidden></div></div>
          <div id="fg_dir_upgrade" hidden></div>
          <div class="fg-dir-top"><b>我的方案 · <span data-dir-text="profileName"></span></b>
            ${button('profiles','switch','换方案')}${button('profiles','save','保存当前')}</div>
          <div class="fg-dir-tools">${button('profiles','manage','管理方案')}${button('profiles','bind','绑定角色卡')}${button('profiles','share','分享与导入')}</div>
          <div role="status" data-dir-text="notice"></div>
          <strong class="fg-dir-quote" data-dir-text="next" role="status"></strong>
          <div class="fg-dir-top" data-dir-show="canUndo" hidden><span data-dir-text="undo"></span>${button('ctrl-undo','','撤销')}</div>
          ${button('wardrobe-crew','','','class="fg-dir-link" data-dir-text="people"')}
          <div class="fg-dir-note" data-dir-show="intro">先选画面，再调张数。下面还有彩蛋、手札和角色换衣。${button('intro','','知道了')}</div>
        </section>
        <section class="fg-dir-card" data-dir-show="dualConnected">
          <h3>常用操作</h3>
          <div class="fg-dir-top"><span class="fg-dir-row"><b data-dir-text="countTitle"></b>${question('ctrl_count')}</span>${stepper('count','正片数量')}</div>
          <div class="fg-dir-counts">${counts}</div>
          <div class="fg-dir-top"><span class="fg-dir-row"><b>画面文字</b>${question('ctrl_bubble')}</span>${button('bubble','','','data-dir-text="bubble" aria-label="画面文字"')}</div>
          <p data-dir-text="textHint" class="fg-dir-note"></p>
          ${button('interaction','','','class="fg-dir-link" data-dir-text="interaction"')}
          <div class="fg-dir-top"><span class="fg-dir-row"><b>末尾彩蛋</b>${question('ctrl_egg')}</span><span class="fg-dir-row">${button('egg','','','data-dir-text="egg" aria-label="末尾彩蛋"')}${button('feature','eggMode','数量与玩法 ›')}</span></div>
        </section>
        <div class="fg-dir-gen-grid" id="fg_dir_gen_grid" data-dir-show="genConnected" hidden></div>
        <section class="fg-dir-card"><h3>选择画面</h3>
          <p data-dir-show="notDual">以下为双核画面示例。当前预设按实际控件调整。</p>
          ${engines.map(e=>modeGrid(e,false)).join('')}
          <p class="fg-dir-caption" data-dir-text="description"></p>
        </section>
      </div><section class="fg-dir-card">
        <div class="fg-dir-top"><h3>还能怎么调</h3>${button('compact','','精简说明')}</div>
        ${F.groups.map(group => `<h3 class="fg-dir-group">${group}</h3>${F.catalog.filter(f=>f.group===group).map(featureRow).join('')}`).join('')}
      </section></div>`;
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
        if (k === 'next') el.textContent = '下次生图：'+F.summary({ ...view, ...eff });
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
            el.textContent = mixSummary(preview,k[0]);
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
      return apply({ kind: job.kind, value: job.value });
    }
    function queueStep(kind, delta) {
      if (!view || !view.writable) return;
      if (pendingStep && pendingStep.kind !== kind && flushPendingStep()?.ok === false) return;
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

      const list = entries => '<ul>' + entries.map(line => `<li>${escapeHtml(line)}</li>`).join('') + '</ul>';
      const body = directory ? '<div class="fg-dir-tools">'+F.list(view).map(f=>button('jump',f.id,escapeHtml(f.label))).join('')+'</div>'+[...new Set(HELP_CATALOG.map(h => h.cat))].map(cat =>
        `<h3>${cat}</h3><div class="fg-dir-index">${HELP_CATALOG.filter(h => h.cat === cat)
          .map(h => button('help', h.key, h.icon + ' ' + h.short, h.key === helpKey ? 'aria-current="true"' : '')).join('')}</div>`).join('') :
        `${hint ? `<div class="fg-dir-preview">${escapeHtml(hint)}</div>` : ''}
         <h3>核心效果</h3><p>${escapeHtml(item.effect)}</p>
         <h3>底层机制与开关联动</h3>${list(item.mech)}
         ${button('jump',item.key,'前往对应设置')}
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
          const shortLbl = c.isEgg ? '彩蛋' : c.label;
          parts.push(`<button type="button" data-dir-action="ctrl-${c.kind}" data-dir-ctrl="${cid}" aria-pressed="${Boolean(c.enabled)}"${dis}>${escapeHtml(shortLbl)}</button>`);
        } else if (c.kind === 'wardrobe') {
          parts.push(`<div class="fg-dir-segment">${WARDROBE_MODE_TIERS.map(t =>
            `<button type="button" data-dir-action="ctrl-wardrobe-mode" data-dir-ctrl="${cid}" data-dir-value="${t.key}" aria-pressed="${c.mode === t.key}"${dis}>${t.label}</button>`
          ).join('')}</div>`);
        } else if (c.kind === 'egg-setup') {
          parts.push(`<button type="button" data-dir-action="director">彩蛋·未配置</button>`);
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

    const byId = id => modal.querySelector('#fg_dir_'+id);
    const featureButton = id => buttons.find(b => b.classList.contains('fg-dir-entry') && b.dataset.dirValue === id);
    let opened = '', draftLayout = '', draftPhoto = '', lastGeneric = '', searchTop = null, lastFeature = '', dirThemeOpen = false;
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
        ${activeKey !== 'base' ? button('dir-wd-redraw', activeKey, '🔄 重做当前衣架') : ''}
        ${totalOv > 0 ? button('dir-wd-reset-follow', '', `🔗 全员恢复跟随全局 (${totalOv}人单独穿衣)`) : ''}</div>`;
      if (!dirThemeOpen) { host.innerHTML = row2; return; }
      const groupsHtml = WardrobeThemes.THEME_GROUPS.map(([gid, gt]) => `<div class="fg-wd-theme-grp"><b>${escapeHtml(gt)}</b><div class="fg-wd-theme-chips">${
        WardrobeThemes.BUILTIN_THEME_KEYS.filter(k => WardrobeThemes.THEME_RECIPES[k].group === gid).map(k =>
          button('dir-wd-theme', k, WardrobeThemes.THEME_RECIPES[k].label, `aria-pressed="${activeKey === k}"`)
        ).join('')}</div></div>`).join('');
      const customBox = `<div class="fg-wd-theme-custom"><input type="text" maxlength="10" id="fg_dir_custom_theme_inp" data-dir-custom-theme="1" placeholder="✏️ 自定义2~10字主题（如 温泉浴巾、海盗船长）" aria-label="自定义服装主题">${button('dir-wd-custom', '', '定做此主题')}</div>`;
      host.innerHTML = `${row2}<div class="fg-wd-theme-drawer">${groupsHtml}${customBox}</div>`;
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
        if (roleNames.length > 1) {
          const pm = WardrobeThemes.pickRandomThemesForRoles(roleNames, Object.fromEntries(roleNames.map(n => [n, st.roles[n]?.outfitOverride])));
          for (const [rn, hk] of Object.entries(pm)) { const r = (st.roles[rn] ||= WardrobeCasting.createRole()); r.outfitOverride = hk; r.overrideViaGlobalRandom = true; }
          await WardrobeCasting.saveChatStore(st);
          WardrobeUI.syncStatusEntry();
          sync(DirectorBridge.capture());
          flash('🎲 已随机抽取不重样皮肤：' + Object.entries(pm).map(([n, k]) => `${n}→${WardrobeThemes.getHangerLabel(k)}`).join('、'));
          return;
        }
        const picked = WardrobeThemes.pickRandomThemeKey({ currentKey: st.globalHangerMode });
        return applyDirGlobalTheme(picked);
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
        flash(res?.count ? `🔗 已将 ${res.count} 名角色全部恢复跟随全局穿衣（已收集的衣架仍完整保留）` : '全员已处于跟随全局状态');
      }
    }
    function sync(next) {
      const presetKey = [next.adapter,next.presetName,chatSessionEpoch].join(':');
      if (presetKey !== lastPresetKey) {
        customCountOpenId = eggSetupOpenId = draftLayout = draftPhoto = '';
        lastPresetKey = presetKey;
      }
      view = next;
      const { writable, connected, engine, mode, count, mix, gen, climax, eggMode } = view;
      const dual = view.adapter === 'dual-core', generic = connected && !dual, multi = engine === '多格';
      const cap = capabilities(dual ? gen : 0), max = Math.ceil(count/2);
      const wdSummary = WardrobeCasting.chatSummary();
      const states = F.resolveFeatureState(view,cfg,{ ...wdSummary, materials:eggCfg.enabled });
      renderDirGlobalRow2(view, wdSummary);
      for (const cb of pane.querySelectorAll('[data-dir-wd-cfg]')) cb.checked = cfg[cb.dataset.dirWdCfg] !== false;
      const inPool = mode?.endsWith('_轮换') && mix?.[multi?'mCarriers':'sCarriers'].includes(multi?'m_folio':'folio');
      const justText = (mode?.endsWith('_手札') || inPool) && view.bubble === '关';
      const collapsed = cfg.directorQuickCollapsed;
      const light = !writable?'off':view.schemaWarning || view.repairs || view.custom?.length?'warn':'ready';
      for (const root of [quick,pane]) root.dataset.dirLight = light;
      pane.classList.toggle('fg-dir-compact',prefs.compactHelp);
      quick.hidden = !writable;
      collapse.setAttribute('aria-controls',dual?'fg_dir_quick_bar':'fg_dir_gen_quick_bar');
      collapse.setAttribute('aria-expanded',String(!collapsed));
      collapse.setAttribute('aria-label',collapsed?'展开预设快捷卡':'收起预设快捷卡');
      const show = {
        expanded:!collapsed, dualExpanded:dual && !collapsed, genExpanded:generic && !collapsed,
        genConnected:generic, dualConnected:dual, notDual:!dual, temporary:view.temporary,
        intro:!prefs.dismissIntro, canUndo:view.canUndo, repair:dual && view.repairs,
        climax:dual && climax != null, eggCount:dual && view.eggCount != null,
        eggMode:dual && eggMode, eggOff:dual && view.egg === '关', folio:cap.folio,
        folioLayout:dual && view.folioLayout, polaroidStyle:dual && view.polaroidStyle, wardrobe:cap.wardrobe,
      };
      const status = view.reason || view.schemaWarning || (dual ? (view.repairs ?
        `发现 ${view.repairs} 条门控与当前模式不符，请查看预设检查与修复。` : view.custom.length ?
        '检测到自定义轮换配方，已暂停数量联动。' : '可调整 · 下次生图生效') :
        `${view.tierLabel} · 已识别 ${view.controls?.length} 项控件${view.author?' · '+view.author:''}`);
      const text = {
        ...directorStatusText(view), status, preset:view.presetName || '未选择预设',
        profile:view.profileName?'档案 · '+view.profileName:'', people:[states.wardrobeMode.valueText,states.crew.valueText,'›'].filter(Boolean).join(' · '),
        notice:[P.notice,!P.saved && P.storageWarning].filter(Boolean).join(' '), undo:'已改为'+(view.undoLabel || '当前设置'),
        count:count || '', countTitle:multi?'漫画基准页数 · 1–30':'正片张数 · 1–30',
        description:dual?F.mode(mode).short+' · '+F.mode(mode).desc:'点问号查看用途',
        bubble:view.bubble === '开'?'已开启':'已关闭', egg:view.egg === '开'?'已开启':'已关闭',
        interaction:'图鉴评论与手札翻页 · '+(cfg.enableSnsReplies === false?'已关':'已开')+' ›',
        textHint:view.bubble === '关'?'关闭文字会影响对白、推文评论、手札内页和彩蛋互动。':
          cfg.enableSnsReplies === false?'互动显示已关。请在设置开启推文评论和三页手札。':
          DirectorDualCore.effectiveBubble(view) === '关'?'本张无字，全局文字仍开。':'控制对白、寄语、字幕和笔记。',
        limit:`0–${max} 页，计入基准页数。${multi?'':'先记住页数，选多格才生效。'}`,
        eggHint:`${view.egg === '关'?'已关闭，修改只记住下次的设置。':''}${cfg.directorEggAutoRotate && eggMode?'正在轮抽 · '+eggMode:''}${states.materials.effectText}`,
        atlasEgg:'图鉴彩蛋素材 · '+(eggCfg.enabled?'已开启':'未开启'), materialAction:(eggCfg.enabled?'关闭':'开启')+'图鉴彩蛋素材',
        draftLayout:'仅查看 · '+(draftLayout || view.folioLayout || '')+'，当前仍画'+(F.mode(mode)?.label || '原画面'),
        folioAction:justText?'使用所选版式并开启画面文字':multi?'切到手札拼贴并开启文字':'改为单格手札并开启文字',
        repairs:dual?`已启用 ${view.activeEntries} / ${view.totalEntries} 条。17 组互斥条目中，${view.repairs} 条开关需按当前模式调整，其他内容保持原样。`:'当前预设未提供双核门控。',
      };
      for (const f of F.catalog) {
        const s = states[f.id];
        text['new_'+f.id] = f.isNew && !prefs.seenNewFeatures.includes(f.id)?'新':'';
        const related = view.controls?.find(c => (f.id === 'eggMode' && (c.isEggCount || c.isEgg)) ||
          (f.id === 'wardrobeMode' && c.kind === 'wardrobe'));
        const link = byId('related_'+f.id);
        const key = related?.id || '';
        if (link.dataset.related !== key) {
          link.dataset.related = key;
          link.innerHTML = related ? button('jump','control_'+key,'前往'+escapeHtml(related.label)) : '';
        }
        link.hidden = !related;
        text['state_'+f.id] = [s.valueText,s.reason || s.effectText,'›'].filter(Boolean).join(' · ');
        text['why_'+f.id] = [s.reason,s.effectText].filter(Boolean).join(' · ');
      }
      if (mix) {
        const preview = buildMixVariablesAndPreview(count,mix,gen);
        for (const s of ['s','m']) {
          const custom = view.custom.includes(s);
          show[s+'Mix'] = true;
          show[s+'Pool'] = show[s+'Ratio'] = !custom;
          text[s+'Preview'] = custom?'自定义配方已保护。恢复默认只替换本组配额和名单。':mixSummary(preview,s);
          text[s+'RatioHint'] = !mix[s+'Base'] || !mix[s+'Carriers'].length?'两类都选时才使用比例。':'';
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
      const gHanger = wdSummary.globalHangerMode || '';
      const activePresetWardrobe = gHanger.startsWith('theme:') && gHanger !== 'theme:swimsuit' ? '' : (gHanger === 'theme:swimsuit' ? '泳装' : view.wardrobeMode);
      const pressed = { bubble:view.bubble === '开', egg:view.egg === '开', polaroid:draftPhoto || view.polaroidStyle,
        wardrobeMode:activePresetWardrobe, wardrobeGender:wdSummary.globalWardrobeGender || view.wardrobeGender, folioLayout:draftLayout || view.folioLayout,
        eggMode:cfg.directorEggAutoRotate?'自动轮抽':eggMode, count:String(count), compact:prefs.compactHelp, materials:eggCfg.enabled };
      for (const b of buttons) {
        const d = b.dataset, kind = d.dirAction, s = d.dirScope, k = d.dirNumber;
        if (d.dirQuick != null) {
          const m = F.mode(prefs.quickModes[Number(d.dirQuick)]);
          d.dirValue = m.key;
          b.setAttribute('aria-label',m.short);
          if (b.textContent !== m.label) b.textContent = m.label;
        }
        const value = d.dirValue;
        let selected, disabled = !dual || !writable;
        if (kind === 'mode' || kind === 'engine') {
          const key = d.dirMode || value;
          const state = states['mode_'+key];
          selected = !!state?.active;
          disabled = !state?.writable;
          if (disabled) b.setAttribute('aria-description',view.reason || '当前预设不支持此画面，可点问号查看说明');
          else b.removeAttribute('aria-description');
        } else if (Object.hasOwn(pressed,kind)) {
          selected = typeof pressed[kind] === 'boolean'?pressed[kind]:pressed[kind] === value;
          if (kind === 'compact' || kind === 'materials') disabled = false;
        } else if (kind === 'step') {
          const lo = k === 'climax'?0:1, hi = k === 'count'?30:k === 'climax'?max:5;
          disabled ||= view[k] == null || (Number(value)<0?view[k]<=lo:view[k]>=hi);
        } else if (kind === 'mix' && mix) {
          disabled ||= view.custom.includes(s) && value !== 'reset';
          if (value === 'base') selected = mix[s+'Base'];
          else if (value.includes(':')) {
            selected = mix[s+'Ratio'] === value;
            disabled ||= !mix[s+'Base'] || !mix[s+'Carriers'].length;
          } else if (!['all','reset','plain','carriers'].includes(value)) selected = mix[s+'Carriers'].includes(value === 'tweet_dual'?'tweet':value);
        } else if (kind === 'profiles') disabled = value === 'save' && !connected;
        else if (!['combo','save-layout','save-photo','repair','mode-mix'].includes(kind)) continue;
        if (b.disabled !== disabled) b.disabled = disabled;
        if (selected !== undefined && b.getAttribute('aria-pressed') !== String(selected)) b.setAttribute('aria-pressed',String(selected));
      }
      const genKey = generic ? JSON.stringify([view.controls,writable,customCountOpenId,eggSetupOpenId]) : '';
      if (genKey !== lastGeneric) {
        lastGeneric = genKey;
        if (generic) { renderGenericQuickBar(view); renderGenericPane(view); }
        else genQuickBar.innerHTML = genGrid.innerHTML = '';
      }
      const up = P.upgrade(view), banner = byId('upgrade');
      banner.hidden = !up;
      if (up) banner.innerHTML = (up.factory?'新预设仍为出厂设置。'+button('use-profile',up.profile.id,'套用'+escapeHtml(up.profile.name)):
        '发现新预设，可比较常用方案。'+button('profiles','switch','查看差异'))+button('later',up.fingerprint,'暂不');
    }
    function mixSummary(preview,s) {
      const {plainCount,carrierCount} = preview[s], unit = s === 's'?' 张':' 页';
      const catalog = s === 's'?SINGLE_MIX_CATALOG:MANGA_MIX_CATALOG;
      const names = catalog.filter(c => view.mix[s+'Carriers'].includes(c.id)).map(c => c.short);
      return '普通'+(s === 's'?'插画':'漫画')+' '+plainCount+unit+'，特殊画面 '+carrierCount+unit+
        (names.length?'，在'+names.join('、')+'间轮换。':'');
    }

    function refresh() {
      flushPendingStep();
      hideFeedback();
      sync(DirectorBridge.capture());
    }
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
      if (result.ok && action.kind !== 'ctrl-undo') {
        lastFeature = ({ polaroid:'polaroidStyle', folioLayout:'folioLayout', eggCount:'eggMode',
          eggMode:'eggMode', materials:'materials', mix:'mix', climax:'climax', repair:'repair', wardrobeGender:'wardrobeMode', wardrobeMode:'wardrobeMode' })[action.kind] || '';
      }
      flash(limited ? result.message+'，整页特写已调至 '+result.view.climax+' 页' : result.message, !result.ok);
      return result;
    }
    function commitNumber(input) {
      const kind = input.dataset.dirInput;
      if (pendingStep && pendingStep.kind !== kind && flushPendingStep()?.ok === false) return;
      clearPendingStep();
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

    const focus = el => {
      el?.scrollIntoView?.({block:'nearest'});
      el?.focus?.({preventScroll:true});
    };
    function reveal(id, toggle = false) {
      const old = opened;
      opened = toggle && old === id ? '' : id;
      if (old !== opened) draftLayout = draftPhoto = '';
      for (const f of F.catalog) {
        const open = f.id === opened;
        pane.querySelector('#fg_detail_'+f.id).hidden = !open;
        featureButton(f.id).setAttribute('aria-expanded',String(open));
      }
      if (opened) lastFeature = opened;
      if (F.catalog.some(f=>f.id === opened && f.isNew) && !prefs.seenNewFeatures.includes(opened)) {
        prefs.seenNewFeatures = [...prefs.seenNewFeatures,opened].slice(-64);
        P.persist();
      }
      sync(view);
      focus(featureButton(opened || old));
    }
    const query = byId('query'), results = byId('hits'), search = byId('search');
    const scroller = modal.querySelector('.fg-body') || pane;
    function find() {
      results.innerHTML = F.search(query.value,view).map(f=>button('jump',f.id,escapeHtml(f.label))).join('') ||
        (query.value.trim()?'未找到功能，试试手札、衣柜或撤销。':'');
    }
    function clearSearch() {
      query.value = '';
      results.innerHTML = '';
      search.hidden = true;
      if (searchTop != null) scroller.scrollTop = searchTop;
      searchTop = null;
      buttons.find(b=>b.dataset.dirAction === 'find')?.focus({preventScroll:true});
    }
    query.addEventListener('input',e => {
      if (e.isComposing) return;
      find();
      if (!query.value && searchTop != null) scroller.scrollTop = searchTop;
    });
    query.addEventListener('compositionend',find);
    function jump(id) {
      if (help.open) closeHelp();
      if (activeTab !== 'director') modal.querySelector('.fg-tab[data-tab="director"]')?.click();
      const key = F.catalog.find(f=>f.helpKey === id)?.id ||
        ({ ctrl_wardrobe_gender:'wardrobeMode', ctrl_egg_count:'eggMode', mix_ratio:'mix', dock_tab:'profiles',
          engine_single:'mode_单格_纯插图', engine_manga:'mode_多格_纯漫画' })[id] || id.replace(/^ctrl_/,'');
      if (featureButton(key)) return reveal(key);
      if (key.startsWith('control_')) {
        const id = key.slice(8);
        return focus([...genGrid.querySelectorAll('[data-dir-ctrl]')].find(b=>b.dataset.dirCtrl === id));
      }
      if (key === 'undo' && !view.canUndo) { flash('当前没有可撤销的操作'); return; }
      const kind = key === 'undo'?'ctrl-undo':key;
      if (view.controls && ['count','egg'].includes(key)) {
        const c = view.controls.find(c=>key === 'count'?c.kind === 'count' && !c.isEggCount:c.isEgg);
        if (c) return jump('control_'+c.id);
      }
      const item = buttons.find(b=>pane.contains(b) && (b.dataset.dirMode === key.slice(5) || b.dataset.dirAction === kind));
      focus(item?.disabled ? buttons.find(b=>b.dataset.dirValue === key && b.dataset.dirAction === 'help') : item);
    }
    function finish(result, message) {
      if (result.ok) {
        draftPhoto = draftLayout = '';
        if (help.open) closeHelp();
      }
      sync(result.view);
      flash(result.ok && result.saved !== false && message || result.message,!result.ok || result.saved === false);
      if (!result.ok && help.open) profileError(result.message);
    }
    function combo(value) {
      const multi = view.engine === '多格';
      const patch = {};
      if (value === 'folio') {
        if (view.folioLayout) patch.folioLayout = draftLayout || view.folioLayout;
        const mixed = view.mode.endsWith('_轮换') && view.mix?.[multi?'mCarriers':'sCarriers'].includes(multi?'m_folio':'folio');
        if (!(mixed && view.bubble === '关')) patch.mode = view.engine+'_手札';
        patch.bubble = '开';
      } else if (value === 'polaroid') {
        if (view.polaroidCustom) { flash('自定义款式已保护，请先确认只保存款式。',true); return; }
        patch.mode = '单格_拍立得';
        patch.polaroidStyle = draftPhoto || view.polaroidStyle;
      } else if (value === 'manga') patch.mode = '多格_纯漫画';
      else if (value === 'egg') patch.egg = '开';
      const label = [patch.mode && F.mode(patch.mode).short,patch.folioLayout,patch.polaroidStyle,
        patch.bubble && '画面文字开',patch.egg && '末尾彩蛋开'].filter(Boolean).join(' · ');
      lastFeature = opened;
      finish(DirectorBridge.applyCombo(view,patch,label));
    }
    function mixAction(scope,value) {
      if (value === 'reset' && view.custom.includes(scope) &&
          !topWin.confirm('恢复默认将替换本组的自定义配额和名单，是否继续？')) return;
      apply({kind:'mix',scope,value});
    }
    const profileError = msg => {
      const el = byId('profile_error');
      if (help.open && el) el.textContent = msg;
      else flash(msg,true);
    };
    const profileSummary = p => {
      const a = p.payload;
      if (a.controls) return a.controls.map(c=>[c.label || c.variable || c.stable || '选择',c.value].join(' ')).join(' · ');
      return [F.mode(a.mode)?.short, a.count && a.count+(a.engine === '单格'?' 张':' 页'), a.bubble && '文字'+a.bubble,
        a.egg && '彩蛋'+a.egg, WARDROBE_MODE_TIERS.find(t=>t.key === a.wardrobeMode)?.label,
        a.wardrobeMode !== '泳装' && WARDROBE_GENDER_TIERS.find(t=>t.key === a.wardrobeGender)?.label].filter(Boolean).join(' · ');
    };
    let profileCard = '', previewView = null;
    const included = new Set();
    function profileSheet(page, source, id = '') {
      if (!opener) opener = source;
      profileCard = P.cardKey();
      const binding = cfg.directorCardProfileMap[profileCard];
      const titles = {switch:'换方案',save:'保存当前',manage:'管理方案',bind:'绑定角色卡',share:'分享与导入',
        rename:'改名',copy:'另存副本',imported:'已存为新方案',export:'复制分享码'};
      const a = (act,label,id='',attrs='')=>button('profile-'+act,id,label,attrs);
      const p = P.get(id), local = '保存在本机当前酒馆地址。清理站点数据前请复制分享码备份。';
      let body = '', submit = '';
      previewView = DirectorBridge.capture();
      if (['save','copy','rename'].includes(page)) {
        body = `<p>${local}</p><label>方案名（1–20 个可见字符）<input id="fg_dir_name" class="fg-dir-custom-input" autocomplete="off"></label>`;
        submit = a('write',titles[page],id,`class="fg-dir-primary" data-dir-page="${page}"`);
        if (page === 'save') {
          const v = previewView;
          included.clear();
          body += '<p>保存可安全重建的选项，包括关闭的彩蛋和未使用的轮换。人物、衣柜与聊天不随方案保存。</p>'+
            '<p>可选本机偏好，选中后套用时会影响所有聊天。分享码始终排除这些偏好。</p><div class="fg-dir-tools">'+
            Object.entries(P.localValues()).map(([k,v])=>a('pref',P.localSummary({localPrefs:{[k]:v}}),k,'aria-pressed="false"')).join('')+'</div>';
          if (v.custom?.length || v.polaroidCustom) body += '<p>不包含作者自定义配方。</p>';
          if (v.controls && v.controls.length > P.optionsOf(v).controls.length) body += '<p>文字策略、未定义开关和有歧义的选项会保留原值。</p>';
        }
      } else if (page === 'export') {
        body = `<p>只含方案名、适配器和画面选项。</p><textarea aria-label="分享码" id="fg_dir_code" readonly></textarea>${a('clipboard','复制分享码')}`;
      } else if (page === 'imported') {
        body = `<p>${escapeHtml(p.name+' · '+profileSummary(p))}</p>${button('use-profile',id,'立即使用')}`;
      } else {
        if (page === 'switch') body += '<p>套用会改变当前智绘姬预设，同用该预设的聊天也会受影响。未列出的设置保持原样。</p>';
        if (page === 'manage') body += '<p>'+local+'</p>';
        if (page === 'share') body += `<textarea id="fg_dir_code" aria-label="粘贴分享码" placeholder="粘贴分享码" maxlength="32769"></textarea>
          ${a('inspect','查看内容')}<div id="fg_dir_import"></div>`;
        if (page === 'bind') body += (profileCard?`<p>${escapeHtml(profileCard)} · ${escapeHtml(P.get(binding)?.name || '未绑定')}</p>`:'<p>角色卡或群聊标识不明确，暂不能绑定。</p>')+
          '<p>打开这张卡时自动使用指定方案，将改变当前智绘姬预设。离开时只恢复未被手调的配置。</p>'+(binding?a('unbind','取消绑定'):'');
        for (const item of P.list()) {
          const key = item.id, builtin = key.startsWith('builtin_');
          if (page === 'bind' && key === 'builtin_spicy') continue;
          let actions = '';
          if (page === 'switch') {
            const c = P.compatibility(item,previewView);
            const info = c.ok ? (c.message || c.level)+' · '+(c.differences.join('、') || '已一致') : c.message;
            actions = '<p>'+escapeHtml(info)+'</p>'+button('use-profile',key,'使用'+escapeHtml(item.name),c.ok?'':'disabled');
          } else if (page === 'bind') actions = a('bind','绑定此方案',key,profileCard?'':'disabled');
          else if (page === 'share') actions = a('export','导出分享码',key);
          else {
            const recommended = cfg.directorDefaultProfileId === key;
            actions = a('copy','另存副本',key)+a('recommend',recommended?'取消升级推荐':'设为升级推荐',key);
            if (!builtin) actions += a('rename','改名',key)+a('update','用当前设置更新此方案',key)+a('delete','删除',key);
          }
          body += `<section class="fg-dir-card"><h3>${escapeHtml(item.name)} · ${builtin?'内置只读':'我的方案'}</h3>
            <p>${escapeHtml(profileSummary(item))}</p>
            ${item.localPrefs && page !== 'share'?'<p>本机所有聊天 · '+escapeHtml(P.localSummary(item))+'</p>':''}
            <div class="fg-dir-tools">${actions}</div></section>`;
        }
      }
      help.innerHTML = `<section class="fg-dir-dialog"><header class="fg-dir-top"><h2 id="fg_director_help_title">${titles[page]}</h2>
        ${button('close-help','','关闭')}</header><div class="fg-dir-scroll fg-dir-side">${body}</div>
        <footer class="fg-dir-top"><span role="status" id="fg_dir_profile_error"></span>${button('close-help','','取消')}${submit}</footer></section>`;
      if (!help.open) {
        if (help.showModal) help.showModal();
        else help.setAttribute('open','');
        OverlayStack.push('director-help',closeHelp,()=>help.open || help.getAttribute('open') !== null);
      }
      if (page === 'export') byId('code').value = P.exportCode(p);
      if (page === 'rename') byId('name').value = p.name;
      if (!P.saved) profileError(P.storageWarning);
      (byId('name') || byId('code') || help.querySelector('button'))?.focus?.();
    }
    function profileAction(kind,id,b) {
      const item = P.get(id);
      if (kind === 'profiles') return profileSheet(id,b);
      if (kind === 'later') { P.dismiss(id); sync(view); return; }
      if (kind === 'use-profile') {
        const v = help.open ? previewView : view;
        if (v?.writable && !DirectorBridge.isCurrent(v)) {
          if (help.open) profileSheet('switch',b);
          else refresh();
          return profileError('设置已改变，已刷新差异，请重新选择。');
        }
        const check = P.compatibility(item,v);
        if (!check.ok) return profileError(check.message);
        const warns = [];
        if (item.localPrefs) warns.push('将改变所有聊天共用的本机偏好。'+P.localSummary(item)+'。');
        const warnSpicy = id === 'builtin_spicy' && !prefs.seenNewFeatures.includes(id);
        if (warnSpicy) warns.push('福利换装仅改女角，使用真空擦边走光，受原作服装保护限制。');
        if (check.skipped.length) warns.push(check.message+'。只应用支持的项目。');
        if (warns.length && !topWin.confirm(warns.join('\n')+'确认套用？')) return;
        const result = DirectorBridge.applyProfile(item,{view:v,allowPartial:true});
        if (result.ok && warnSpicy) {
          prefs.seenNewFeatures = [...prefs.seenNewFeatures,id].slice(-64);
          P.persist();
        }
        if (result.ok && P.upgrade(v)?.profile.id === id) P.dismiss(v.fingerprint);
        if (result.ok) lastFeature = '';
        return finish(result);
      }
      const act = kind.slice(8);
      if (['rename','copy','export'].includes(act)) return profileSheet(act,b,id);
      if (act === 'pref') {
        if (included.has(id)) included.delete(id);
        else included.add(id);
        b.setAttribute('aria-pressed',String(included.has(id)));
        return;
      }
      if (act === 'clipboard') {
        const el = byId('code');
        el.select();
        const api = topWin.navigator?.clipboard;
        if (api) api.writeText(el.value).then(()=>profileError('已复制'),()=>profileError('请手动复制所选内容。'));
        else profileError('请手动复制所选内容。');
        return;
      }
      if (act === 'inspect') {
        const code = byId('code').value.trim();
        const p = P.decode(code);
        byId('import').innerHTML = '<p>'+escapeHtml(p.name+' · '+profileSummary(p))+'</p>'+button('profile-import','','存为新方案');
        byId('import').dataset.preview = code;
        return;
      }
      if (act === 'import') {
        const code = byId('code').value.trim();
        if (code !== byId('import').dataset.preview) return profileError('分享码已改变，请重新查看内容。');
        const p = P.importCode(code);
        sync(view);
        return profileSheet('imported',b,p.id);
      }
      if (act === 'write') {
        const name = byId('name').value.trim();
        if (b.dataset.dirPage === 'rename') P.rename(id,name);
        else if (b.dataset.dirPage === 'copy') P.copy(id,name);
        else {
          const same = P.list().find(x=>x.name === name);
          if (same?.id.startsWith('builtin_')) return profileError('内置方案只读，请换一个名称。');
          if (same && !topWin.confirm('已存在「'+name+'」。确定用当前设置覆盖？取消后可以改名。')) return;
          if (previewView?.writable && !DirectorBridge.isCurrent(previewView)) {
            previewView = DirectorBridge.capture();
            return profileError('预设已变化，请核对当前设置后再次保存。');
          }
          P.saveCurrent(name,{overwriteId:same?.id,include:[...included]});
        }
      } else if (act === 'delete') {
        const cards = P.affected(id);
        if (!topWin.confirm('删除「'+item.name+'」？'+(cards.length?'同时解除绑定 '+cards.join('、'):'没有绑定角色卡。')+
            (cfg.directorDefaultProfileId === id?'同时取消升级推荐。':''))) return;
        P.remove(id);
      } else if (act === 'recommend') P.recommend(cfg.directorDefaultProfileId === id?'':id);
      else if (act === 'update') {
        if (!DirectorBridge.isCurrent(previewView)) {
          profileSheet('manage',b);
          return profileError('预设已变化或只读，请检查后再更新。');
        }
        const diff = P.diff(item,previewView,true);
        if (!topWin.confirm('用当前设置更新「'+item.name+'」？更改 '+(diff.join('、') || '无差异'))) return;
        P.update(id);
      } else if (act === 'bind' || act === 'unbind') {
        if (profileCard !== P.cardKey()) return profileError('角色卡已切换，请重新打开绑定。');
        if (item?.localPrefs && !topWin.confirm('打开这张卡时也会改变本机所有聊天的偏好。'+P.localSummary(item)+'。确认绑定？')) return;
        P.bind(act === 'bind'?id:'');
      } else return;
      closeHelp();
      refresh();
      flash(P.saved?'已保存到本机':P.storageWarning,!P.saved);
    }
    function discovery(kind,value,b) {
      if (kind === 'feature') return reveal(value,featureButton(value) === b);
      if (kind === 'close-feature') return reveal(value,true);
      if (kind === 'find') {
        if (search.hidden) searchTop = scroller.scrollTop;
        search.hidden = false;
        return focus(query);
      }
      if (kind === 'jump') return jump(value);
      if (kind === 'clear-find') return clearSearch();
      if (kind === 'compact' || kind === 'intro') {
        if (kind === 'compact') prefs.compactHelp = !prefs.compactHelp;
        else prefs.dismissIntro = true;
        P.persist();
        return sync(view);
      }
      if (kind === 'numbers' || kind === 'all-modes') {
        const area = byId(kind === 'numbers'?'numbers':'all');
        area.hidden = !area.hidden;
        byId('fav').hidden = true;
        b.setAttribute('aria-expanded',String(!area.hidden));
        return;
      }
      if (kind === 'favorite') {
        const box = byId('fav');
        box.hidden = false;
        box.innerHTML = `<p>将${F.mode(value).short}设为常用</p>`+prefs.quickModes.map((key,i)=>
          button('pin-mode',value,'替换'+F.mode(key).short,`data-dir-slot="${i}"`)).join('');
        return focus(box.querySelector('button'));
      }
      if (kind === 'pin-mode') {
        const i = Number(b.dataset.dirSlot), old = prefs.quickModes.indexOf(value);
        const next = [...prefs.quickModes];
        if (old >= 0) next[old] = next[i];
        next[i] = value;
        prefs.quickModes = next;
        P.persist();
        byId('fav').hidden = true;
        sync(view);
        return focus(buttons.find(el=>el.dataset.dirQuick === String(i)));
      }
      if (kind === 'interaction') {
        modal.querySelector('.fg-tab[data-tab="settings"]')?.click();
        return focus(modal.querySelector('#fg_enable_sns_replies'));
      }
      if (kind === 'materials' && !view.writable) {
        eggCfg.enabled = !eggCfg.enabled;
        P.persist(true);
        scheduleSync(80,'图鉴彩蛋素材切换',true);
        return refresh();
      }
      if (kind === 'mode-mix') return apply({kind:'mode', value:(value === 's'?'单格':'多格')+'_轮换'});
      if (kind === 'combo') return combo(value);
      if (kind === 'folioLayout' || kind === 'polaroid') {
        if (kind === 'folioLayout') draftLayout = value;
        else draftPhoto = value;
        return sync(view);
      }
      if (kind === 'save-layout' || kind === 'save-photo') {
        const folio = kind === 'save-layout';
        const k = folio?'folioLayout':'polaroid', choice = folio?draftLayout || view.folioLayout:draftPhoto || view.polaroidStyle;
        if (!folio && view.polaroidCustom && !topWin.confirm('只替换拍立得的五项风味变量，确认继续？')) return;
        const r = apply({kind:k,value:choice});
        if (r.ok) {
          draftLayout = draftPhoto = '';
          sync(view);
          flash('已记住'+choice+'，当前仍画'+F.mode(view.mode).label);
        }
        return;
      }
      if (kind === 'profiles' || kind.startsWith('profile-') || kind === 'use-profile' || kind === 'later')
        return profileAction(kind,value,b);
      return false;
    }

    modal.addEventListener('click', e => {
      if (e.target === help) { e.stopPropagation(); closeHelp(); return; }
      const b = e.target.closest?.('[data-dir-action]');
      if (!b || b.disabled) return;
      if (!quick.contains(b) && !pane.contains(b) && !help.contains(b) &&
          !(b.dataset.dirAction === 'director' && modal.querySelector('#fg_pane_eggs')?.contains(b))) return;
      e.stopPropagation();
      const { dirAction: kind, dirValue: value, dirScope: scope, dirNumber, dirCtrl: ctrlId } = b.dataset;
      if (kind !== 'step' && pendingStep && flushPendingStep()?.ok === false) return;
      try {
        if (discovery(kind,value,b) !== false) return;
      } catch (err) { profileError(err.message); return; }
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
      if (kind.startsWith('dir-wd-')) {
        runDirWardrobeAction(kind, value).catch(err => flash(String(err?.message || err), true));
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
        draftLayout = draftPhoto = '';
        const r = apply({kind:'ctrl-undo'});
        if (r?.ok && lastFeature && activeTab === 'director') focus(featureButton(lastFeature));
      } else if (kind.startsWith('ctrl-')) apply({kind,id:ctrlId,value});
      else if (kind === 'engine' || kind === 'mode') {
        const key = kind === 'engine'?value+'_轮换':value;
        if (key === view.mode) showHelp('mode_'+key,b);
        else apply({kind:'mode',value:key});
      } else if (kind === 'step') queueStep(dirNumber,Number(value));
      else if (kind === 'mix') mixAction(scope,value);
      else apply({kind,scope,value:kind === 'count'?Number(value):value});
    });
    pane.addEventListener('change', e => {
      if (e.target.dataset.dirInput) commitNumber(e.target);
      else if (e.target.dataset.dirWdCfg) {
        WardrobeCasting.updateConfig({ [e.target.dataset.dirWdCfg]: e.target.checked });
        sync(view);
      }
    });
    for (const event of ['keydown', 'keyup', 'keypress']) {
      pane.addEventListener(event, e => {
        if (!e.target.dataset.dirInput && !e.target.dataset.dirCustomInput && !e.target.dataset.dirCustomTheme) return;
        e.stopPropagation();
        if (event === 'keydown' && e.key === 'Enter') {
          e.preventDefault();
          if (e.target.dataset.dirInput) commitNumber(e.target);
          else if (e.target.dataset.dirCustomTheme) runDirWardrobeAction('dir-wd-custom', '').catch(err => flash(String(err?.message || err), true));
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
