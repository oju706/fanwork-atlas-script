  // 正式版元数据只从这个仓库读取。资源地址和发行说明均不能指定可执行文件的来源。
  const RELEASE_REPO = 'oju706/fanwork-atlas-script';
  const RELEASE_CACHE = SCRIPT_ID + '_release_v1';
  const RELEASE_HANDOFF = SCRIPT_ID + '_reload';
  const RELEASE_INTERVAL = 24 * 60 * 60 * 1000;
  const RELEASE_VERSION = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
  let releasePanel = null;
  let releaseRequest = null;
  let releaseHandoffTimer = null;
  let releaseBootTimer = null;
  let currentReleaseOffer = null;
  function resolveScriptHostWin() {
    return (typeof window !== 'undefined' && typeof window.getScriptId === 'function')
      ? window
      : ((typeof topWin !== 'undefined' && topWin && typeof topWin.getScriptId === 'function') ? topWin : window);
  }

  function newerScriptVersion(candidate, installed) {
    if (typeof candidate !== 'string' || typeof installed !== 'string') return false;
    if (!RELEASE_VERSION.test(candidate) || !RELEASE_VERSION.test(installed)) return false;
    const a = candidate.split('.').map(Number);
    const b = installed.split('.').map(Number);
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
    return false;
  }

  function parseScriptRelease(data) {
    if (data?.draft !== false || data.prerelease !== false || !data.tag_name?.startsWith('v')) {
      throw new Error('未取得正式版信息');
    }
    const version = data.tag_name.slice(1);
    if (!RELEASE_VERSION.test(version)) throw new Error('正式版版本号无效');
    if (!newerScriptVersion(version, SCRIPT_VERSION)) return { version };
    const name = 'fanwork-atlas-v' + version + '.json';
    const files = (data.assets || []).filter(a => a.name === name && a.state === 'uploaded');
    const file = files[0];
    if (files.length !== 1 || !/^sha256:[0-9a-f]{64}$/.test(file.digest) ||
        !Number.isSafeInteger(file.size) || file.size <= 0 || file.size > 12 * 1024 * 1024) {
      throw new Error('正式版缺少可验证的安装包，请稍后重试');
    }
    return { version, size: file.size, sha: file.digest.slice(7), notes: String(data.body || '').slice(0, 1400) };
  }

  async function requestReleaseFile(url, json = false) {
    if (releaseRequest) { try { releaseRequest.abort(); } catch {} }
    const controller = new AbortController();
    releaseRequest = controller;
    const timeout = setTimeout(() => controller.abort(), json ? 12000 : 30000);
    try {
      const res = await fetch(url, {
        credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
        redirect: 'follow', signal: controller.signal,
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return json ? await res.json() : new Uint8Array(await res.arrayBuffer());
    } finally {
      clearTimeout(timeout);
      if (releaseRequest === controller) releaseRequest = null;
    }
  }

  async function getOfficialRelease() {
    let data;
    try {
      data = await requestReleaseFile('https://api.github.com/repos/' + RELEASE_REPO + '/releases/latest', true);
    } catch {
      throw new Error('暂时无法访问 GitHub，请稍后重试');
    }
    return parseScriptRelease(data);
  }

  function matchesAtlasContent(content, version) {
    return typeof content === 'string' && RELEASE_VERSION.test(version) &&
      content.match(/\bconst\s+SCRIPT_ID\s*=\s*'([^']+)'/)?.[1] === SCRIPT_ID &&
      content.match(/\bconst\s+SCRIPT_VERSION\s*=\s*'([^']+)'/)?.[1] === version &&
      !/<\/script[\s/>]/i.test(content);
  }

  async function verifyScriptPackage(bytes, release) {
    if (bytes.byteLength !== release.size || !release.sha || await sha256HexBytes(bytes) !== release.sha) {
      throw new Error('安装包校验失败');
    }
    const script = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (script?.type !== 'script' || script.id !== 'st-fanwork-greenlight-chatu8-v1' ||
        !matchesAtlasContent(script.content, release.version) || typeof script.info !== 'string') {
      throw new Error('安装包身份或版本不符');
    }
    return { content: script.content, info: script.info };
  }

  async function downloadScriptRelease(offer) {
    // 本地缓存仅供展示，点击确认后必须重新核对同一版本及摘要。
    const live = await getOfficialRelease();
    if (!newerScriptVersion(live.version, SCRIPT_VERSION) || live.version !== offer.version ||
        live.sha !== offer.sha || live.size !== offer.size) {
      throw new Error('发布信息已改变，请重新检查并确认');
    }
    const path = 'v' + live.version + '/update/atlas.json';
    const urls = [
      'https://raw.githubusercontent.com/' + RELEASE_REPO + '/' + path,
      'https://cdn.jsdelivr.net/gh/' + RELEASE_REPO + '@' + path,
      'https://fastly.jsdelivr.net/gh/' + RELEASE_REPO + '@' + path,
    ];
    for (const url of urls) {
      if (isDestroyed) break;
      let bytes;
      try { bytes = await requestReleaseFile(url); } catch { continue; }
      return verifyScriptPackage(bytes, live);
    }
    throw new Error('无法下载对应版本的安装包，请稍后重试');
  }

  function scriptMatches(trees, id) {
    return trees.flatMap(t => t.type === 'folder' ? t.scripts : [t])
      .filter(s => s.type === 'script' && s.id === id);
  }

  function currentAtlasScript() {
    const hostWin = resolveScriptHostWin();
    if (!hostWin || typeof hostWin.getScriptId !== 'function' || typeof hostWin.getScriptTrees !== 'function' ||
        typeof hostWin.updateScriptTreesWith !== 'function' || hostWin.getScriptWorldbookName?.() != null) {
      throw new Error('当前脚本环境不支持酒馆助手原地更新');
    }
    const id = hostWin.getScriptId();
    if (!id) throw new Error('无法确定当前脚本');
    const found = [];
    for (const type of ['global', 'preset', 'character']) {
      const matches = scriptMatches(hostWin.getScriptTrees({ type }) || [], id);
      for (const script of matches) found.push({ type, id, script });
    }
    if (found.length !== 1 || !matchesAtlasContent(found[0].script.content, SCRIPT_VERSION)) {
      throw new Error('无法唯一匹配当前图鉴脚本');
    }
    return found[0];
  }

  function scriptHash(content) {
    return sha256HexBytes(new TextEncoder().encode(content));
  }

  async function scriptBackup(target, value, prunePrevious = false) {
    const db = await openDB();
    // 按目标版本隔离。下载后的写入若被打断，当前版本仍能使用原有的回退备份。
    const prefix = 'script_backup:' + target.type + ':' + target.id + ':';
    const key = prefix + (value?.installed || SCRIPT_VERSION);
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction([DB_STORE], value ? 'readwrite' : 'readonly');
        const store = tx.objectStore(DB_STORE);
        if (prunePrevious) store.delete(prefix + value.version);
        else if (value) store.put(value, key);
        const read = store.get(key);
        tx.oncomplete = () => resolve(read.result);
        tx.onabort = tx.onerror = () => reject(new Error('无法访问本机回退备份'));
      });
    } finally { db.close(); }
  }

  async function validScriptBackup(target, backup) {
    return Boolean(backup && backup.installed === SCRIPT_VERSION && backup.before && backup.after &&
      newerScriptVersion(SCRIPT_VERSION, backup.version) &&
      matchesAtlasContent(backup.content, backup.version) && typeof backup.info === 'string' &&
      await scriptHash(target.script.content) === backup.after &&
      await scriptHash(backup.content) === backup.before);
  }

  function ensureScriptIdle() {
    if (isDestroyed || syncing || (typeof moyutaiRuntime !== 'undefined' && (moyutaiRuntime.generating || moyutaiRuntime.sandboxBorrowed)) ||
        topDoc.getElementById('fg_crc_sync_btn')?.dataset.busy === '1' || topDoc.getElementById('fg_cloud_dl')?.disabled) {
      throw new Error('请在扫描、生成或资源同步完成后再操作');
    }
  }

  function replaceAtlasScript(target, next, version, reverting) {
    ensureScriptIdle();
    const current = currentAtlasScript();
    const changed = new Error('当前脚本已变化，请重新检查');
    if (current.id !== target.id || current.type !== target.type) throw changed;
    // 酒馆助手会重建当前 iframe。所有异步工作都要在这次同步写入之前完成。
    const hostWin = resolveScriptHostWin();
    const updated = hostWin.updateScriptTreesWith(trees => {
      const items = scriptMatches(trees, target.id);
      if (items.length !== 1 || items[0].content !== target.script.content || !items[0].enabled) throw changed;
      const script = items[0];
      const defaultPrefix = '同人图鉴十万级_绿灯动态联动_v';
      if (script.name === defaultPrefix + SCRIPT_VERSION) script.name = defaultPrefix + version;
      script.content = next.content;
      script.info = next.info;
      return trees;
    }, { type: target.type });
    if (scriptMatches(updated, target.id)[0]?.content !== next.content) throw new Error('酒馆助手没有保存新版');
    try {
      topWin.sessionStorage.setItem(RELEASE_HANDOFF, JSON.stringify({
        id: target.id, version, reverting, at: Date.now(),
      }));
    } catch {}
  }

  async function installAtlasRelease(offer) {
    ensureScriptIdle();
    const target = currentAtlasScript();
    const next = await downloadScriptRelease(offer);
    const { content, info } = target.script;
    const before = await scriptHash(content);
    const after = await scriptHash(next.content);
    if (!before || !after || isDestroyed) throw new Error('无法验证备份');
    const saved = await scriptBackup(target, { version: SCRIPT_VERSION, installed: offer.version, content, info, before, after });
    if (saved?.content !== content || saved.info !== info || saved.before !== before || saved.after !== after ||
        saved.version !== SCRIPT_VERSION || saved.installed !== offer.version) {
      throw new Error('本机备份校验失败');
    }
    replaceAtlasScript(target, next, offer.version, false);
  }

  function syncFloatUpdateBadge(btn) {
    const floatBtn = btn || topDoc.getElementById(FLOAT_ID);
    if (!floatBtn) return;
    const has = Boolean(currentReleaseOffer);
    floatBtn.classList.toggle('fg-has-update', has);
    floatBtn.title = has
      ? ('同人图鉴 · 发现新版本 v' + currentReleaseOffer.version + '（点击打开面板一键更新）')
      : '同人图鉴 · 绿灯联动（可上下拖动，或在面板彻底隐藏）';
  }

  function cancelScriptCheck() {
    releaseRequest?.abort();
    releaseRequest = null;
    if (releaseHandoffTimer) {
      clearTimeout(releaseHandoffTimer);
      releaseHandoffTimer = null;
    }
    if (releaseBootTimer) {
      clearTimeout(releaseBootTimer);
      releaseBootTimer = null;
    }
    currentReleaseOffer = null;
    releasePanel = null;
  }

  function checkScriptRelease() {
    if (cfg.autoCheckScript) releasePanel?.check(false);
  }

  function scheduleBootReleaseCheck() {
    if (releaseBootTimer) { clearTimeout(releaseBootTimer); releaseBootTimer = null; }
    if (!cfg.autoCheckScript || isDestroyed) return;
    releaseBootTimer = setTimeout(() => {
      releaseBootTimer = null;
      if (!isDestroyed) checkScriptRelease();
    }, 2500);
  }

  function setupScriptUpdates(modal) {
    const el = key => modal.querySelector('#fg_release_' + key);
    const auto = el('auto');
    const status = el('status');
    const revert = el('revert');
    let busy = false;
    let offer = null;
    let backupVersion = '';
    let cache = {};
    try { cache = JSON.parse(topWin.localStorage.getItem(RELEASE_CACHE)) || {}; } catch {}
    if (!cache || typeof cache !== 'object') cache = {};
    const save = () => {
      try { topWin.localStorage.setItem(RELEASE_CACHE, JSON.stringify(cache)); } catch {}
    };
    function lock(working) {
      busy = working;
      for (const k of ['check', 'install', 'skip', 'revert', 'auto']) { const node = el(k); if (node) node.disabled = working; }
    }
    function showOffer(release) {
      offer = release && newerScriptVersion(release.version, SCRIPT_VERSION) && release.version !== cache.skip ? release : null;
      currentReleaseOffer = offer;
      el('offer').hidden = !offer;
      modal.querySelectorAll('.fg-tab[data-tab="settings"], #fg_mobile_settings').forEach(btn => {
        btn.classList.toggle('fg-has-update', Boolean(offer));
      });
      syncFloatUpdateBadge();
      const banner = modal.querySelector('#fg_update_banner');
      if (banner) {
        banner.hidden = !offer;
        const btxt = modal.querySelector('#fg_update_banner_txt');
        if (btxt && offer) btxt.textContent = '发现新版本 v' + offer.version + ' · 可前往设置一键更新';
      }
      if (offer) {
        el('title').textContent = '发现新版 v' + offer.version;
        el('notes').textContent = offer.notes || '';
        if (cache.notified !== offer.version) {
          cache.notified = offer.version;
          save();
          if (typeof showToast === 'function') showToast('🆕 同人图鉴发现新版本 v' + offer.version + '，打开面板可一键更新');
        }
      }
    }
    async function check(manual) {
      if (busy || isDestroyed) return;
      const age = Date.now() - Number(cache.at);
      if (!manual && age >= 0 && age < RELEASE_INTERVAL) return;
      lock(true);
      status.textContent = '正在检查 GitHub 正式版…';
      try {
        const release = await getOfficialRelease();
        if (isDestroyed) return;
        cache.at = Date.now();
        cache.latest = release;
        if (manual) cache.skip = '';
        delete cache.failed;
        save();
        showOffer(release);
        status.textContent = offer ? '新版已就绪，等待你确认。' :
          newerScriptVersion(release.version, SCRIPT_VERSION) ? '已跳过此版。' : '当前已是最新正式版。';
      } catch (err) {
        if (isDestroyed) return;
        cache.at = Date.now();
        cache.failed = true;
        save();
        status.textContent = err.message + '。可手动重试。';
      } finally { if (!isDestroyed) lock(false); }
    }
    releasePanel = { check };
    auto.checked = cfg.autoCheckScript;
    auto.addEventListener('change', () => {
      cfg.autoCheckScript = auto.checked;
      if (!saveCfg()) status.textContent = '未能保存自动检查设置。';
      if (auto.checked) check(false);
    });
    el('check').addEventListener('click', () => check(true));
    function skipCurrentOffer() {
      if (busy || !offer) return;
      cache.skip = offer.version;
      save();
      showOffer(null);
      status.textContent = '已跳过此版，手动检查可重新显示。';
    }
    el('skip').addEventListener('click', skipCurrentOffer);
    modal.querySelector('#fg_update_banner_skip')?.addEventListener('click', skipCurrentOffer);
    modal.querySelector('#fg_update_banner_go')?.addEventListener('click', () => {
      modal.querySelector('.fg-tab[data-tab="settings"]')?.click();
      el('card')?.scrollIntoView?.({ block: 'start' });
    });
    showOffer(cache.latest);
    status.textContent = cache.failed ? '上次检查失败，可手动重试。' :
      (offer ? '发现新版本。' : cache.at ? '上次检查 ' + new Date(cache.at).toLocaleString() : '可随时手动检查正式版。');
    if (typeof isNativeBuild !== 'undefined' && isNativeBuild && typeof setupNativeScriptUpdates === 'function') {
      setupNativeScriptUpdates({ modal, el, status, revert, cache, save, lock, showOffer, isBusy: () => busy, getOffer: () => offer });
      return;
    }
    async function changeVersion(reverting) {
      if (busy || isDestroyed || (reverting ? !backupVersion : !offer)) return;
      if (reverting && !topWin.confirm('回退到 v' + backupVersion + ' 并重载图鉴？现有设置会保留。')) return;
      lock(true);
      status.textContent = reverting ? '正在核验本机备份…' : '正在下载、校验并备份，请勿关闭酒馆…';
      try {
        if (reverting) {
          ensureScriptIdle();
          const target = currentAtlasScript();
          const backup = await scriptBackup(target);
          if (backup?.version !== backupVersion || !await validScriptBackup(target, backup)) {
            throw new Error('本机备份与当前脚本不匹配');
          }
          replaceAtlasScript(target, backup, backup.version, true);
          cache.skip = SCRIPT_VERSION;
        } else {
          await installAtlasRelease(offer);
          cache.skip = '';
        }
        save();
        status.textContent = '已交给酒馆助手重载。若版本未变化，请稍后刷新酒馆。';
      } catch (err) {
        status.textContent = '未完成' + (reverting ? '回退' : '更新') + ' · ' + (err.message || '请检查本机存储后重试');
        lock(false);
      }
    }
    el('install').addEventListener('click', () => changeVersion(false));
    revert.addEventListener('click', () => changeVersion(true));
    try {
      const hostWin = resolveScriptHostWin();
      const msg = JSON.parse(topWin.sessionStorage.getItem(RELEASE_HANDOFF));
      if (msg && msg.version === SCRIPT_VERSION && msg.id === hostWin?.getScriptId?.() && Date.now() - msg.at < 30000) {
        topWin.sessionStorage.removeItem(RELEASE_HANDOFF);
        status.textContent = (msg.reverting ? '已回退到 ' : '已更新到 ') + 'v' + SCRIPT_VERSION + '。';
        releaseHandoffTimer = setTimeout(() => {
          releaseHandoffTimer = null;
          if (isDestroyed) return;
          if (!topDoc.getElementById(BACKDROP_ID)?.classList.contains('open')) toggleModal();
          modal.querySelector('.fg-tab[data-tab="settings"]')?.click();
          el('card')?.scrollIntoView({ block: 'start' });
        }, 80);
      }
    } catch {}
    // 只在这份脚本有本机备份时才读取并校验完整脚本树。
    (async () => {
      const hostWin = resolveScriptHostWin();
      if (!hostWin || typeof hostWin.getScriptId !== 'function') return;
      const id = hostWin.getScriptId();
      for (const type of ['global', 'preset', 'character']) {
        const backup = await scriptBackup({ type, id });
        if (!backup || backup.installed !== SCRIPT_VERSION || isDestroyed) continue;
        let target = null;
        try { target = currentAtlasScript(); } catch { continue; }
        if (target.type === type && await validScriptBackup(target, backup)) {
          backupVersion = backup.version;
          revert.textContent = '回退到 v' + backup.version;
          revert.hidden = false;
          // 确认新脚本已运行并能回退之后，才清理上上次备份。
          await scriptBackup(target, backup, true);
          break;
        }
      }
    })().catch(() => {});
  }
