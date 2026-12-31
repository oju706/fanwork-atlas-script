  // 保留同步目录的键、顺序和映射。说明只在访问说明/预设或检查更新时加载。
  const GuidePackLoader = (() => {
    const store = 'meta_cache';
    const base = DirectorHelp.HELP_CATALOG.map(h => ({...h,mech:h.mech.slice()}));
    const clean = s => typeof s === 'string' ? s.trim().replace(/\\n/g,'\n') : '';
    const lines = s => clean(s).split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const okG = m => +m?.[1] > 31 && +m[1] < 1e3;
    const valid = p => p?.schema === 'fanwork-atlas-help-pack-v1' && typeof p.version === 'string' &&
      okG(p.version.match(/^(?:\d+\.\d+\.\d+-)?p([1-9]\d+)(?:[-.][\w]+)?$/)) &&
      okG(p.presetBaseline?.match?.(/^pri双核全体验([1-9]\d+)$/)) && p.directorHelp && typeof p.directorHelp === 'object' &&
      Array.isArray(p.guideModules) && p.guideModules.some(m => clean(m?.title) && Array.isArray(m.items));
    let current, loading, refreshing;
    function applyToCatalog(pack, catalog = DirectorHelp.HELP_CATALOG) {
      if (!valid(pack)) return false;
      const help = pack.directorHelp;
      for (const h of catalog) {
        const local = base.find(x => x.key === h.key);
        if (!local) continue;
        const row = help[local.key], mech = lines(row?.mech);
        for (const k of ['title','icon','effect','tip']) h[k] = clean(row?.[k]) || local[k];
        const list = mech.length ? mech : local.mech.slice();
        if (local.key === 'ctrl_wardrobe_mode') for (const k of ['ctrl_peek_quota','ctrl_lingerie']) {
          const extra = help[k];
          if (extra) list.push(...[extra.title,extra.effect,extra.mech,extra.tip].flatMap(lines));
        }
        h.mech.splice(0,h.mech.length,...list);
      }
      return true;
    }
    const cache = (fn,mode) => Chatu8DoubleImageRuntime.transaction(store,tx => fn(tx.objectStore(store)),mode);
    async function request(url) {
      if (!url) return;
      try {
        const res = await fetchWithTimeout(url,{cache:'no-cache'},5000);
        if (!res.ok || +res.headers?.get?.('content-length') > 512000) return;
        const data = await res.json();
        if (valid(data) && JSON.stringify(data).length <= 512000) return data;
      } catch {}
    }
    function adopt(pack, save) {
      if (!isDestroyed && applyToCatalog(pack)) {
        current = pack;
        if (save) cache(s => { s.put({scriptVer:SCRIPT_VERSION,packVer:pack.version,checkedAt:Date.now(),pack},'guide'); }).catch(() => {});
        render();
      }
      return current;
    }
    async function local() {
      const file = 'docs/help-pack.json';
      // 仅原生扩展目录或 Node 单测读取本地文件；浏览器 JSR 单文件模式跳过本地请求避免必现 404
      const localUrl = isNativeBuild && NATIVE_EXT_URL ? new URL('../' + file,NATIVE_EXT_URL).href : (isAtlasCommonJS ? file : '');
      const pack = await request(localUrl);
      if (pack) return adopt(pack,true);
      const hit = await cache(s => s.get('guide'),'readonly');
      if (hit && hit.packVer === hit.pack?.version && valid(hit.pack)) {
        const adopted = adopt(hit.pack);
        if (hit.scriptVer !== SCRIPT_VERSION || !(Date.now() - (hit.checkedAt || 0) < 21600000)) {
          refreshSilently();
        }
        return adopted;
      }
      return current || refreshSilently();
    }
    function refreshSilently() {
      if (!topWin.location?.origin || isDestroyed) return Promise.resolve(current);
      return refreshing ||= (async () => {
        const raw = 'https://raw.githubusercontent.com/' + RELEASE_REPO + '/main/docs/help-pack.json';
        const urls = typeof buildCloudCandidateUrls === 'function' ? buildCloudCandidateUrls(raw) : [raw];
        for (const u of urls) {
          const p = await request(u);
          if (p) return adopt(p, true);
        }
        return current;
      })().catch(() => current).finally(() => { refreshing = null; });
    }
    function load() {
      if (current) { render(); return Promise.resolve(current); }
      return loading ||= local().catch(() => current).finally(() => { loading = null; render(); });
    }
    function render() {
      const body = topDoc.getElementById('fg_guide_body');
      if (!body || isDestroyed) return;
      const esc = v => escapeHtml(clean(v));
      const escWithLinks = v => esc(v).replace(/https:\/\/(?:github\.com|novelai\.quicktagcloud\.com)\/[\w./-]*/g,
        u => `<a href="${u}" target="_blank" rel="noopener noreferrer" style="color:var(--fg-accent,#7dd3fc);text-decoration:underline;">${u}</a>`);
      if (!current) {
        body.innerHTML = '<div class="fg-card">暂时无法加载完整说明。请在设置下载词库，开启绿灯后正常聊天。双面图翻面免费，点击生成才会使用额度。可在导演台点问号查阅各项说明。</div>';
        return;
      }
      const {intro,guideModules} = current;
      const search = body.querySelector('#fg_guide_search')?.value || '';
      body.innerHTML = '<div class="fg-card"><strong>' + esc(intro?.title) + '</strong><p>' + esc(intro?.subtitle) +
        '</p><input type="search" id="fg_guide_search" style="width:100%" aria-label="搜索使用说明" placeholder="' + esc(intro?.searchPlaceholder) + '"></div><div id="fg_guide_results"></div>';
      const input = body.querySelector('#fg_guide_search'), results = body.querySelector('#fg_guide_results');
      const filter = () => {
        const q = input.value.trim().toLowerCase();
        results.innerHTML = guideModules.filter(m => m && Array.isArray(m.items) && (!q || JSON.stringify(m).toLowerCase().includes(q))).map(m =>
          '<details class="fg-card"' + (q || m.id === 'quickstart' ? ' open' : '') + '><summary>' + esc(m.icon) + ' ' + esc(m.title) + ' · ' + esc(m.badge) +
          '</summary><p>' + esc(m.summary) + '</p>' + m.items.map(i => '<b>' + esc(i?.title) + '</b><p style="white-space:pre-wrap">' + escWithLinks(i?.body) + '</p>').join('') +
          '</details>').join('') || '<p>没有找到相关说明。</p>';
      };
      input.value = search;
      input.addEventListener('input',filter);
      filter();
    }
    return {load,refreshSilently,applyToCatalog,render};
  })();
