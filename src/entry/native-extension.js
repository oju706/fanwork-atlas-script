  // 仅原生扩展装配此模块。主界面、配置与 AtlasTabs / AtlasBus 仍由双端共用。
  const NATIVE_DRAWER_ID = SCRIPT_ID + '_settings';
  const NATIVE_RECOVERY_ID = SCRIPT_ID + '_recovery';
  const NATIVE_EXT_URL = (() => { try { return __INJECTED_EXTENSION_URL__ || ''; } catch { return ''; } })();
  let nativeCommand = null;
  let visibleFloatMode = 'edge';

  function parseNativeExtensionFolder(extUrl = NATIVE_EXT_URL) {
    const raw = String(extUrl || '').split(/[?#]/)[0];
    let folder = '';
    const mThird = raw.match(/\/third-party\/([^/]+)(?:\/|$)/i);
    if (mThird) folder = mThird[1];
    else {
      const mDist = raw.match(/\/([^/]+)\/dist\/st-extension\.js$/i);
      if (mDist) folder = mDist[1];
    }
    try { folder = decodeURIComponent(folder); } catch {}
    folder = folder.replace(/[^a-zA-Z0-9._-]/g, '').trim();
    return (!folder || folder === '.' || folder === '..') ? 'fanwork-atlas-script' : folder;
  }

  function getNativeAuthHeaders() {
    let base = {};
    try {
      const fn = (typeof stAdapter !== 'undefined' && stAdapter?.getContext?.()?.getRequestHeaders)
        || (typeof topWin !== 'undefined' && (topWin.SillyTavern?.getContext?.()?.getRequestHeaders || topWin.getRequestHeaders));
      if (typeof fn === 'function') base = fn() || {};
    } catch {}
    return { ...base, 'Content-Type': 'application/json' };
  }

  async function nativeExtPost(endpoint, payload, timeoutMs = 25000) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch('/api/extensions/' + endpoint, {
        method: 'POST',
        headers: getNativeAuthHeaders(),
        body: JSON.stringify(payload || {}),
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller ? controller.signal : undefined,
      });
      let data = null;
      if (res.status !== 204) {
        const text = await res.text().catch(() => '');
        if (text) {
          try { data = JSON.parse(text); } catch { data = { message: text }; }
        }
      }
      return { ok: res.ok, status: res.status, data };
    } catch (err) {
      return { ok: false, status: 0, data: null, error: err && err.name === 'AbortError' ? '请求超时，请检查网络连接' : (err?.message || '网络请求失败') };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function formatNativeApiError(res, fallback) {
    if (!res) return fallback;
    if (res.error) return res.error;
    if (res.status === 403) return '当前酒馆账号无权管理扩展，请改用管理员账号或手动切换分支';
    if (res.status === 404) return '未找到原生扩展目录（请确认扩展安装在 SillyTavern third-party 目录）';
    const msg = res.data?.error || res.data?.message;
    return msg ? String(msg).slice(0, 120) : (res.status ? `${fallback} (HTTP ${res.status})` : fallback);
  }

  async function resolveNativeExtensionScope(extensionName, extUrl = NATIVE_EXT_URL) {
    const lower = String(extensionName || '').toLowerCase();
    const matchName = (id) => {
      const s = String(id || '').toLowerCase();
      return s === lower || s === 'third-party/' + lower;
    };
    if (/^https?:\/\//i.test(String(extUrl || ''))) {
      for (const modUrl of [(() => { try { return new URL('../../../../extensions.js', extUrl).href; } catch { return ''; } })(), '/scripts/extensions.js']) {
        if (!modUrl) continue;
        try {
          const mod = await import(modUrl);
          const types = mod?.extensionTypes;
          if (types && typeof types === 'object') {
            const key = Object.keys(types).find(matchName);
            if (key && (types[key] === 'global' || types[key] === 'local')) {
              return { known: true, found: true, global: types[key] === 'global' };
            }
          }
          break;
        } catch {}
      }
    }
    try {
      const headers = getNativeAuthHeaders();
      delete headers['Content-Type'];
      const res = await fetch('/api/extensions/discover', {
        method: 'GET',
        headers,
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.ok) {
        const list = await res.json().catch(() => null);
        if (Array.isArray(list)) {
          const hit = list.find((item) => item && matchName(item.name));
          if (hit && (hit.type === 'global' || hit.type === 'local')) {
            return { known: true, found: true, global: hit.type === 'global' };
          }
          if (list.length > 0) return { known: true, found: false, global: false };
        }
      }
    } catch {}
    return { known: false, found: false, global: false };
  }

  async function detectNativeExtensionRepo(extUrl = NATIVE_EXT_URL) {
    const extensionName = parseNativeExtensionFolder(extUrl);
    const scope = await resolveNativeExtensionScope(extensionName, extUrl);
    if (scope.known && !scope.found) {
      return { ok: false, extensionName, global: false, isGitRepo: false, status: 404, error: '当前运行环境未在已安装扩展目录中发现此扩展' };
    }
    let global = scope.known ? scope.global : false;
    let res = await nativeExtPost('version', { extensionName, global }, 10000);
    if (!scope.known && !res.ok && res.status === 404) {
      const gRes = await nativeExtPost('version', { extensionName, global: true }, 10000);
      if (gRes.ok || gRes.status !== 404) { res = gRes; global = true; }
    }
    if (!res.ok || !res.data || typeof res.data !== 'object') {
      return { ok: false, extensionName, global, isGitRepo: false, status: res.status, error: formatNativeApiError(res, '无法查询扩展版本') };
    }
    const currentBranchName = String(res.data.currentBranchName || '').trim();
    const currentCommitHash = String(res.data.currentCommitHash || '').trim();
    return {
      ok: true,
      extensionName,
      global,
      currentBranchName,
      currentCommitHash,
      isUpToDate: Boolean(res.data.isUpToDate),
      remoteUrl: String(res.data.remoteUrl || ''),
      isGitRepo: Boolean(currentCommitHash),
    };
  }

  function isNativeRollbackBranch(branchName) {
    const b = String(branchName || '').trim();
    return Boolean(b && b !== 'main' && b !== 'master');
  }

  function pickNativeRollbackTarget(branches, currentBranch) {
    const list = Array.isArray(branches) ? branches.map(b => String(b?.name || b || '').trim()).filter(Boolean) : [];
    const has = (name) => list.includes(name);
    if (isNativeRollbackBranch(currentBranch)) {
      const target = has('origin/main') ? 'origin/main' : (has('main') ? 'main' : (has('origin/master') ? 'origin/master' : 'origin/main'));
      return { branch: target, displayName: 'main', toMain: true };
    }
    if (has('origin/prev-stable')) return { branch: 'origin/prev-stable', displayName: 'prev-stable', toMain: false };
    if (has('prev-stable')) return { branch: 'prev-stable', displayName: 'prev-stable', toMain: false };
    const backups = list
      .map(name => ({ name, m: name.match(/^(?:origin\/)?backup\/v(\d+\.\d+\.\d+)$/) }))
      .filter(x => x.m)
      .sort((a, b) => {
        const pa = a.m[1].split('.').map(Number);
        const pb = b.m[1].split('.').map(Number);
        for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pb[i] - pa[i];
        return (b.name.startsWith('origin/') ? 1 : 0) - (a.name.startsWith('origin/') ? 1 : 0);
      });
    const older = backups.find(x => newerScriptVersion(SCRIPT_VERSION, x.m[1])) || backups[0];
    if (older) return { branch: older.name, displayName: older.name.replace(/^origin\//, ''), toMain: false };
    return null;
  }

  async function runNativeUpdate(repoInfo) {
    ensureScriptIdle();
    const repo = repoInfo?.ok ? repoInfo : await detectNativeExtensionRepo();
    if (!repo.ok) throw new Error(repo.error || '无法连接酒馆扩展后端');
    if (!repo.isGitRepo) throw new Error('当前扩展非 Git 克隆安装，请通过酒馆「管理扩展」重新安装或手动覆盖');
    if (isNativeRollbackBranch(repo.currentBranchName)) {
      await nativeExtPost('branches', { extensionName: repo.extensionName, global: repo.global });
      const sw = await nativeExtPost('switch', { extensionName: repo.extensionName, branch: 'origin/main', global: repo.global });
      if (!sw.ok) throw new Error(formatNativeApiError(sw, '切回主线 main 失败'));
    }
    const upd = await nativeExtPost('update', { extensionName: repo.extensionName, global: repo.global });
    if (!upd.ok) throw new Error(formatNativeApiError(upd, '拉取更新失败'));
    return {
      shortCommitHash: String(upd.data?.shortCommitHash || '').trim(),
      isUpToDate: Boolean(upd.data?.isUpToDate),
    };
  }

  async function runNativeSwitchBranch(repoInfo, forceBranch = '', { allowDestroyed = false } = {}) {
    if (!allowDestroyed) ensureScriptIdle();
    const repo = repoInfo?.ok ? repoInfo : await detectNativeExtensionRepo();
    if (!repo.ok) throw new Error(repo.error || '无法连接酒馆扩展后端');
    if (!repo.isGitRepo) throw new Error('当前扩展非 Git 克隆安装，无法切换分支');
    const brRes = await nativeExtPost('branches', { extensionName: repo.extensionName, global: repo.global });
    if (!brRes.ok) throw new Error(formatNativeApiError(brRes, '获取远端分支列表失败'));
    const target = forceBranch === '__prev__'
      ? pickNativeRollbackTarget(brRes.data, 'main')
      : (forceBranch
        ? { branch: forceBranch, displayName: forceBranch.replace(/^origin\//, ''), toMain: /(?:^|\/)(?:main|master)$/.test(forceBranch) }
        : pickNativeRollbackTarget(brRes.data, repo.currentBranchName));
    if (!target) throw new Error('远端未找到 prev-stable 或备份分支，请在酒馆「管理扩展」手动切换');
    const sw = await nativeExtPost('switch', { extensionName: repo.extensionName, branch: target.branch, global: repo.global });
    if (!sw.ok) throw new Error(formatNativeApiError(sw, '切换分支失败'));
    // 若本地已存在旧的同名追踪分支，switch 仅切到旧指针；补一次 update 快进到远端最新提交。
    const upd = await nativeExtPost('update', { extensionName: repo.extensionName, global: repo.global });
    return {
      branch: target.branch,
      displayName: target.displayName,
      toMain: target.toMain,
      shortCommitHash: String(upd.data?.shortCommitHash || '').trim(),
    };
  }

  function setupNativeScriptUpdates({ modal, el, status, revert, cache, save, lock, showOffer, isBusy, getOffer }) {
    const reloadBtn = el('reload');
    let nativeRepo = null;
    let repoProbed = false;
    let repoProbing = false;
    function syncRevert(repo) {
      nativeRepo = repo && repo.ok ? repo : null;
      if (!revert) return;
      if (!nativeRepo || !nativeRepo.isGitRepo) {
        revert.hidden = true;
        return;
      }
      revert.textContent = isNativeRollbackBranch(nativeRepo.currentBranchName) ? '切回主线 main' : '回退上一稳定版';
      revert.hidden = false;
    }
    function probeRepoLazy() {
      if (repoProbed || repoProbing || isDestroyed) return;
      repoProbing = true;
      detectNativeExtensionRepo().then((repo) => {
        repoProbing = false;
        if (isDestroyed) return;
        repoProbed = Boolean(repo && (repo.ok || repo.status === 403 || repo.status === 404));
        syncRevert(repo);
        if (repo.ok && repo.isGitRepo && isNativeRollbackBranch(repo.currentBranchName) && !getOffer()) {
          const shortHash = repo.currentCommitHash.slice(0, 7);
          status.textContent = `当前位于回退分支 ${repo.currentBranchName}${shortHash ? ' (' + shortHash + ')' : ''}，随时可切回主线 main。`;
        }
      }).catch(() => { repoProbing = false; });
    }
    reloadBtn?.addEventListener('click', () => { try { topWin.location.reload(); } catch {} });
    async function runAction(reverting) {
      if (isBusy() || isDestroyed) return;
      const offer = getOffer();
      if (!reverting && !offer) return;
      const onRollback = isNativeRollbackBranch(nativeRepo?.currentBranchName);
      const confirmMsg = reverting
        ? (onRollback
          ? '切回主线 main 分支并拉取最新代码？完成后需刷新页面生效，现有设置与词库会保留。'
          : '回退到上一稳定版分支（prev-stable）？完成后需刷新页面生效，现有设置与词库会保留。')
        : ('通过酒馆后端拉取最新扩展代码（v' + offer.version + '）？完成后需刷新页面生效，现有设置与词库会保留。');
      if (typeof topWin.confirm === 'function' && !topWin.confirm(confirmMsg)) return;
      lock(true);
      status.textContent = reverting
        ? (onRollback ? '正在切回主线 main 分支…' : '正在拉取分支并切换到上一稳定版…')
        : '正在通过酒馆后端拉取最新扩展代码…';
      try {
        if (reverting) {
          const res = await runNativeSwitchBranch(nativeRepo);
          cache.skip = res.toMain ? '' : SCRIPT_VERSION;
          save();
          try {
            topWin.sessionStorage.setItem(RELEASE_HANDOFF, JSON.stringify({
              mode: 'native', reverting: !res.toMain, branch: res.displayName, at: Date.now(),
            }));
          } catch {}
          status.textContent = `已切换到 ${res.displayName} 分支${res.shortCommitHash ? ' (' + res.shortCommitHash + ')' : ''}，请点击「立即刷新页面」生效。`;
          if (reloadBtn) reloadBtn.hidden = false;
          const refreshed = await detectNativeExtensionRepo().catch(() => null);
          if (!isDestroyed && refreshed) syncRevert(refreshed);
        } else {
          const res = await runNativeUpdate(nativeRepo);
          cache.skip = '';
          save();
          showOffer(null);
          try {
            topWin.sessionStorage.setItem(RELEASE_HANDOFF, JSON.stringify({
              mode: 'native', reverting: false, version: offer?.version || '', at: Date.now(),
            }));
          } catch {}
          status.textContent = `扩展代码已更新${res.shortCommitHash ? ' (' + res.shortCommitHash + ')' : ''}，请点击「立即刷新页面」生效。`;
          if (reloadBtn) reloadBtn.hidden = false;
        }
      } catch (err) {
        status.textContent = '未完成' + (reverting ? '切换' : '更新') + ' · ' + (err.message || '请检查酒馆后端日志后重试');
      } finally {
        if (!isDestroyed) lock(false);
      }
    }
    el('install').addEventListener('click', () => runAction(false));
    revert.addEventListener('click', () => runAction(true));
    el('check')?.addEventListener('click', probeRepoLazy);
    modal?.querySelectorAll('.fg-tab[data-tab="settings"], #fg_mobile_settings').forEach((btn) => {
      btn.addEventListener('click', probeRepoLazy);
    });
    let fromHandoff = false;
    try {
      const msg = JSON.parse(topWin.sessionStorage.getItem(RELEASE_HANDOFF));
      if (msg && msg.mode === 'native' && Date.now() - msg.at < 60000) {
        topWin.sessionStorage.removeItem(RELEASE_HANDOFF);
        fromHandoff = true;
        status.textContent = msg.reverting
          ? `已回退到 ${msg.branch || '上一稳定版'}（当前运行 v${SCRIPT_VERSION}）。`
          : `扩展已刷新生效（当前运行 v${SCRIPT_VERSION}）。`;
      }
    } catch {}
    if (fromHandoff) probeRepoLazy();
  }

  function syncNativeFloatSwitch() {
    if (cfg.floatMode !== 'hidden') visibleFloatMode = cfg.floatMode;
    const toggle = topDoc.getElementById('fg_native_float');
    if (toggle) toggle.checked = cfg.floatMode !== 'hidden';
  }

  function mountNativeExtension() {
    if (isDestroyed) return;
    topDoc.getElementById(NATIVE_RECOVERY_ID)?.remove();
    mountExtensionsMenuItem();
    const settings = topDoc.getElementById('extensions_settings2');
    if (settings && !topDoc.getElementById(NATIVE_DRAWER_ID)) {
      const drawer = topDoc.createElement('div');
      drawer.id = NATIVE_DRAWER_ID;
      drawer.className = 'inline-drawer';
      drawer.innerHTML = `
        <div class="inline-drawer-toggle inline-drawer-header">
          <b>🎨 同人图鉴</b>
          <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content">
          <div class="fg-native-controls">
            <button type="button" class="menu_button" id="fg_native_open">打开主面板</button>
            <label class="checkbox_label"><input type="checkbox" id="fg_native_float">显示悬浮球</label>
            <small>v${SCRIPT_VERSION}</small>
          </div>
        </div>`;
      settings.appendChild(drawer);
      drawer.querySelector('#fg_native_open').addEventListener('click', () => {
        if (!topDoc.getElementById(BACKDROP_ID)?.classList.contains('open')) toggleModal();
      }, getLifecycleOpts());
      drawer.querySelector('#fg_native_float').addEventListener('change', (e) => {
        cfg.floatMode = e.target.checked ? visibleFloatMode : 'hidden';
        saveCfg();
        updatePanelUI();
      }, getLifecycleOpts());
    }
    syncNativeFloatSwitch();

    const { SlashCommandParser: parser, SlashCommand: command } = stAdapter.getContext() || {};
    if (nativeCommand || !parser?.addCommandObject || !command?.fromProps || parser.commands?.atlas) return;
    try {
      const definition = command.fromProps({
        name: 'atlas', helpString: '打开或收起同人图鉴',
        callback: () => { if (!isDestroyed) toggleModal(); return ''; },
      });
      parser.addCommandObject(definition);
      nativeCommand = { parser, definition };
    } catch (err) { console.warn('同人图鉴 /atlas 注册失败', err); }
  }

  // 独立于主面板与生命周期锁的应急恢复壳：主程序启动崩溃后仍可一键回退上一稳定版。
  function mountNativeEmergencyRecovery(err) {
    try {
      topDoc.getElementById(NATIVE_DRAWER_ID)?.remove();
      topDoc.getElementById(NATIVE_RECOVERY_ID)?.remove();
      const host = topDoc.getElementById('extensions_settings2') || topDoc.body;
      if (!host) return null;
      const box = topDoc.createElement('div');
      box.id = NATIVE_RECOVERY_ID;
      box.className = 'inline-drawer';
      box.innerHTML = `
        <div class="inline-drawer-toggle inline-drawer-header">
          <b>⚠️ 同人图鉴 v${SCRIPT_VERSION} 启动异常（应急恢复）</b>
        </div>
        <div class="inline-drawer-content" style="display:block;padding:8px 0;">
          <div id="fg_recovery_err" style="font-size:12px;opacity:.85;margin-bottom:8px;word-break:break-all;"></div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            <button type="button" class="menu_button" id="fg_recovery_rollback">一键回退上一稳定版</button>
            <button type="button" class="menu_button" id="fg_recovery_main">切回主线 main</button>
            <button type="button" class="menu_button" id="fg_recovery_reload" hidden>立即刷新页面</button>
          </div>
          <div id="fg_recovery_status" style="font-size:12px;margin-top:8px;">若按钮无法操作，可在酒馆「扩展 → 管理扩展 → 同人图鉴」手动切换至 prev-stable 分支后刷新。</div>
        </div>`;
      host.appendChild(box);
      const errText = err && err.message ? err.message : String(err || '未知初始化错误');
      const errEl = box.querySelector('#fg_recovery_err');
      if (errEl) errEl.textContent = '启动失败原因：' + errText.slice(0, 180);
      const statusEl = box.querySelector('#fg_recovery_status');
      const rollbackBtn = box.querySelector('#fg_recovery_rollback');
      const mainBtn = box.querySelector('#fg_recovery_main');
      const reloadBtn = box.querySelector('#fg_recovery_reload');
      const runSwitch = async (forceBranch, label) => {
        if (rollbackBtn) rollbackBtn.disabled = true;
        if (mainBtn) mainBtn.disabled = true;
        if (statusEl) statusEl.textContent = `正在${label}…`;
        try {
          const res = await runNativeSwitchBranch(null, forceBranch, { allowDestroyed: true });
          if (statusEl) statusEl.textContent = `已切换到 ${res.displayName} 分支${res.shortCommitHash ? ' (' + res.shortCommitHash + ')' : ''}，请点击「立即刷新页面」恢复。`;
          if (reloadBtn) reloadBtn.hidden = false;
        } catch (switchErr) {
          if (statusEl) statusEl.textContent = `${label}失败：${switchErr && switchErr.message ? switchErr.message : String(switchErr)}。可在「扩展 → 管理扩展 → 同人图鉴」手动切换分支。`;
          if (rollbackBtn) rollbackBtn.disabled = false;
          if (mainBtn) mainBtn.disabled = false;
        }
      };
      rollbackBtn?.addEventListener('click', () => { void runSwitch('__prev__', '回退上一稳定版'); });
      mainBtn?.addEventListener('click', () => { void runSwitch('origin/main', '切回主线 main'); });
      reloadBtn?.addEventListener('click', () => { try { topWin.location.reload(); } catch {} });
      return box;
    } catch {
      return null;
    }
  }

  function unmountNativeExtension() {
    topDoc.getElementById(NATIVE_DRAWER_ID)?.remove();
    if (!nativeCommand) return;
    const { parser, definition } = nativeCommand;
    nativeCommand = null;
    if (parser.commands && parser.commands.atlas !== definition) return;
    if (typeof parser.removeCommand === 'function') parser.removeCommand('atlas');
    else if (parser.commands) delete parser.commands.atlas;
  }
