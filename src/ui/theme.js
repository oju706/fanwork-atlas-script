  // ==================== 主题皮肤注册表、样式注入与通用提示弹窗 (ui/theme.js) ====================
  // -------------------- Toast --------------------
  const TOAST_ID = `${SCRIPT_ID}_toast`;
  function showToast(text, isError = false) {
    if (!cfg.showToast && !isError) return;
    const el = topDoc.getElementById(TOAST_ID);
    if (!el) return;
    el.textContent = text;
    el.className = isError ? 'fg-toast err show' : 'fg-toast show';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), isError ? 3800 : 2300);
  }

  async function copyTextCompat(text, okMsg = '已复制到剪贴板') {
    const str = String(text || '');
    if (!str) return;
    try {
      if (topWin.navigator && topWin.navigator.clipboard && typeof topWin.navigator.clipboard.writeText === 'function') {
        await topWin.navigator.clipboard.writeText(str);
        showToast(`📋 ${okMsg}`);
        return;
      }
    } catch {}
    try {
      const ta = topDoc.createElement('textarea');
      ta.value = str;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      topDoc.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = topDoc.execCommand && topDoc.execCommand('copy');
      ta.remove();
      showToast(ok ? `📋 ${okMsg}` : '复制失败，请长按下方文本框手动复制', !ok);
    } catch {
      showToast('复制失败，请长按下方文本框手动复制', true);
    }
  }
  const DANBOORU_SKIP_WARN_KEY = 'st_fanwork_danbooru_skip_warn_v1';
  function isDanbooruWarnSkipped() {
    return PersistStore.readRaw(DANBOORU_SKIP_WARN_KEY, '') === '1';
  }

  function openExternalDanbooruUrl(url) {
    if (!url) return false;
    let opened = false;
    try {
      const w = topWin.open(url, '_blank', 'noopener,noreferrer');
      if (w) opened = true;
    } catch {}
    if (!opened) {
      try {
        const a = topDoc.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.style.display = 'none';
        topDoc.body.appendChild(a);
        a.click();
        setTimeout(() => { try { a.remove(); } catch {} }, 300);
        opened = true;
      } catch {}
    }
    return opened;
  }

  function openDanbooruConfirmDialog(url, tag) {
    const old = topDoc.getElementById('fg_danbooru_confirm_mask');
    if (old) old.remove();
    const mask = topDoc.createElement('div');
    mask.id = 'fg_danbooru_confirm_mask';
    mask.setAttribute('data-tt-mobile-surface', 'backdrop');
    mask.style.cssText = 'position:fixed!important;top:0!important;left:0!important;right:0!important;bottom:0!important;width:100vw!important;height:100dvh!important;margin:0!important;transform:none!important;z-index:2147483640!important;background:rgba(15,23,42,.58)!important;display:flex!important;align-items:center!important;justify-content:center!important;padding:16px!important;box-sizing:border-box!important;overflow:hidden!important;';
    mask.innerHTML = `
      <div style="width:min(420px,100%);background:#fff;color:#0f172a;border-radius:14px;padding:16px;box-shadow:0 16px 40px rgba(0,0,0,.28);font-family:inherit;line-height:1.5;box-sizing:border-box;">
        <div style="font-size:15px;font-weight:700;margin-bottom:8px;">🔗 即将跳转至 Danbooru 官方标签页</div>
        <div style="font-size:12.5px;color:#475569;margin-bottom:8px;">此按钮为纯明文官方外链（不产生任何后台请求、不携带来源页信息）。原站可能包含 NSFW 内容，且部分网络环境需科学上网。</div>
        <div style="font-size:11.5px;font-family:ui-monospace,Consolas,monospace;background:var(--fg-card-soft);border:1px solid var(--fg-border);border-radius:8px;padding:8px 10px;word-break:break-all;color:#334155;margin-bottom:10px;user-select:all;">${escapeHtml(url)}</div>
        <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:#334155;cursor:pointer;margin-bottom:12px;">
          <input type="checkbox" id="fg_db_skip_chk" style="width:15px;height:15px;cursor:pointer;"/>
          <span>下次不再提醒（以后点击直接跳转）</span>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
          <button type="button" id="fg_db_cancel_btn" style="padding:6px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;font-size:12.5px;cursor:pointer;">取消</button>
          <button type="button" id="fg_db_copy_btn" style="padding:6px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;font-size:12.5px;cursor:pointer;">📋 复制链接</button>
          <a id="fg_db_go_link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="padding:6px 14px;border-radius:8px;background:#0f172a;color:#fff;font-size:12.5px;font-weight:600;text-decoration:none;display:inline-flex;align-items:center;cursor:pointer;">继续前往 D站 ↗</a>
        </div>
      </div>`;
    ((typeof getMountRoot === 'function' ? getMountRoot() : null) || topDoc.documentElement || topDoc.body).appendChild(mask);
    const close = () => { OverlayStack.remove('danbooru-confirm'); try { mask.remove(); } catch {} };
    OverlayStack.push('danbooru-confirm', close, () => Boolean(topDoc.getElementById('fg_danbooru_confirm_mask')));
    mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
    mask.querySelector('#fg_db_cancel_btn')?.addEventListener('click', close);
    mask.querySelector('#fg_db_copy_btn')?.addEventListener('click', async () => {
      try {
        if (topWin.navigator && topWin.navigator.clipboard) await topWin.navigator.clipboard.writeText(url);
        if (typeof showToast === 'function') showToast('已复制 D站链接');
      } catch {
        if (typeof showToast === 'function') showToast('请长按上方链接框手动复制');
      }
    });
    mask.querySelector('#fg_db_go_link')?.addEventListener('click', (ev) => {
      const chk = mask.querySelector('#fg_db_skip_chk');
      if (chk && chk.checked) {
        PersistStore.writeRaw(DANBOORU_SKIP_WARN_KEY, '1');
      }
      // 在 Tauri / Android WebView 下直接 window.open 更稳；若被拦截则保留 <a> 默认行为
      try {
        const w = topWin.open(url, '_blank', 'noopener,noreferrer');
        if (w) ev.preventDefault();
      } catch {}
      setTimeout(close, 350);
    });
  }

  function buildTriggerDetailHTML(info, matchedKeys = null) {
    if (!info) return '';
    const mkSet = new Set((matchedKeys || []).map((k) => String(k).toLowerCase()));
    const dpSet = new Set((info.directPassKeys || []).map((k) => String(k).toLowerCase()));
    const renderKeyBadges = (arr, highlightMatched) => {
      if (!arr || arr.length === 0) return '<span class="fg-muted">无</span>';
      return arr.map((k) => {
        const kl = String(k).toLowerCase();
        const isDirect = highlightMatched && dpSet.has(kl);
        const isHit = highlightMatched && mkSet.has(kl);
        const cls = (isHit || isDirect) ? 'fg-kw-badge direct' : 'fg-kw-badge';
        const prefix = isHit ? '✓ ' : (isDirect ? '★ ' : '');
        return `<span class="${cls}">${prefix}${escapeHtml(k)}</span>`;
      }).join('');
    };
    return `
      <div class="fg-kw-drawer-sec"><strong>触发规则：</strong><span class="fg-muted">${escapeHtml(info.ruleSummary)}</span></div>
      ${matchedKeys && matchedKeys.length > 0 ? `<div class="fg-kw-drawer-sec"><strong>本次命中词：</strong>${renderKeyBadges(matchedKeys, true)}</div>` : ''}
      <div class="fg-kw-drawer-sec"><strong>全部主触发词（${info.keys.length}）：</strong>${renderKeyBadges(info.keys, true)}</div>
      ${info.scopeExtraKeys && info.scopeExtraKeys.length > 0 ? `<div class="fg-kw-drawer-sec"><strong>${cfg.scopeMode === 'home_plus_all' ? '🏠 主场' : '🎯 仅扫'}限定简称（${info.scopeExtraKeys.length}，仅当前模式生效）：</strong>${renderKeyBadges(info.scopeExtraKeys, true)}</div>` : ''}
      <div class="fg-kw-drawer-sec"><strong>全部辅助条件词（${info.sec.length}）：</strong>${renderKeyBadges(info.sec, false)}</div>
      ${(() => {
        const dbTag = extractDanbooruCharTag(info.name, info.keys, info.content);
        const dbUrl = buildDanbooruTagUrl(dbTag);
        return dbUrl ? `<div class="fg-kw-drawer-sec"><strong>D站原站参考：</strong><a class="fg-btn sm sec fg-danbooru-link" href="${escapeHtml(dbUrl)}" target="_blank" rel="noopener noreferrer" data-dbtag="${escapeHtml(dbTag)}" style="text-decoration:none;display:inline-flex;align-items:center;gap:4px;">🔗 查看 ${escapeHtml(dbTag)} ↗</a></div>` : '';
      })()}
      <div class="fg-kw-drawer-sec"><strong>写入世界书内容：</strong><pre>${escapeHtml(info.content)}</pre></div>
    `;
  }

  const INSTANCE_ID = `${SCRIPT_VERSION}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  // -------------------- 现代扁平双主题 UI + 三态悬浮入口 + 魔棒菜单入口 --------------------
  const STYLE_ID = `${SCRIPT_ID}_style`;
  const BACKDROP_ID = `${SCRIPT_ID}_backdrop`;
  const MODAL_ID = `${SCRIPT_ID}_modal`;
  const FLOAT_ID = `${SCRIPT_ID}_float`;
  const MENU_ITEM_ID = `${SCRIPT_ID}_ext_menu`;


  // -------------------- 可扩展皮肤注册表（将来心情好可随时新增皮肤） --------------------
  const SKIN_REGISTRY = [
    { id: 'sakura-mist',    label: '樱雾奶油粉', fullName: '樱雾奶油粉（柔雾淡樱底 × 奶霜粉面 × 玫瑰莓红）' },
    { id: 'lavender-mist',  label: '柔雾薰衣草', fullName: '柔雾薰衣草灰（淡紫雾灰底 × 月光紫面 × 薰衣草紫）' },
    { id: 'prichan-live',   label: '桃金晴空',   fullName: '桃金晴空（柔樱底 × 桃红 × 柠檬金 × 晴空青）' },
    { id: 'prichan-subtle', label: '暖雾炭黑',   fullName: '暖雾炭黑（燕麦暖雾底 × 哑光炭黑）' },
    { id: 'palette-05', label: '', fullName: '' },
  ];

  const UI_ICONS = {
    star: '<svg class="fg-star-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z"/></svg>',
    sparkleBg: '<svg class="fg-hd-sparkle" viewBox="0 0 120 120" fill="currentColor" aria-hidden="true"><path d="M72 8l8 24 24 8-24 8-8 24-8-24-24-8 24-8 8-24zM28 68l4 12 12 4-12 4-4 12-4-12-12-4 12-4 4-12z"/></svg>',
    status: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14"/></svg>',
    works: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    outfits: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a2 2 0 0 1 2 2c0 .74-.4 1.39-1 1.73V7l7 4.2a2 2 0 0 1-1.03 3.72H5.03A2 2 0 0 1 4 11.2L11 7V5.73A2 2 0 0 1 12 2z"/><path d="M7 15v5h10v-5"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  };

  function getSkinObj(skinId) {
    return SKIN_REGISTRY.find((s) => s.id === skinId) || SKIN_REGISTRY[0];
  }

  function injectStyles() {
    const old = topDoc.getElementById(STYLE_ID);
    if (old && old.parentNode) old.parentNode.removeChild(old);
    const style = topDoc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = __INJECTED_STYLES_CSS__
      .replace(/__FLOAT_ID__/g, FLOAT_ID)
      .replace(/__TOAST_ID__/g, TOAST_ID)
      .replace(/__BACKDROP_ID__/g, BACKDROP_ID)
      .replace(/__MODAL_ID__/g, MODAL_ID);
    topDoc.head.appendChild(style);
  }
