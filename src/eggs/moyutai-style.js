  // ==================== 🎨 摸鱼台最终双端排版样式：1:1 NAI V5 排版逻辑 + 100% 同人图鉴粉色美化 (eggs/moyutai-style.js) ====================
  function ensureMoyutaiStyles() {
    if (topDoc.getElementById('fg-moyutai-styles-v4')) return;
    for (const oldId of ['fg-moyutai-styles', 'fg-moyutai-styles-v2', 'fg-moyutai-styles-v3']) {
      const oldEl = topDoc.getElementById(oldId);
      if (oldEl) oldEl.remove();
    }
    const st = topDoc.createElement('style');
    st.id = 'fg-moyutai-styles-v4';
    st.textContent = `
/* ===== 切入摸鱼台时扩宽窗口（仅调排版尺寸，100% 保留同人图鉴原版粉色/浅色/深色皮肤） ===== */
#${MODAL_ID}.fg-mode-moyutai {
  width: min(96vw, 1740px) !important;
  max-width: 96vw !important;
  height: 94vh !important;
  max-height: 94vh !important;
}
#${MODAL_ID}.fg-mode-moyutai .fg-hd {
  padding-top: 6px !important;
  padding-bottom: 0 !important;
}
#${MODAL_ID}.fg-mode-moyutai .fg-hd-top { margin-bottom: 4px !important; }
#${MODAL_ID}.fg-mode-moyutai .fg-subtitle { display: none !important; }
#${MODAL_ID}.fg-mode-moyutai .fg-body {
  padding: 0 !important;
  overflow: hidden !important;
  display: flex !important;
  flex-direction: column !important;
  flex: 1 1 auto !important;
  min-height: 0 !important;
}
#${MODAL_ID}.fg-mode-moyutai .fg-pane[data-pane="moyutai"] {
  display: flex !important;
  flex-direction: column !important;
  flex: 1 1 auto !important;
  min-height: 0 !important;
  height: 100% !important;
  overflow: hidden !important;
  padding: 0 !important;
}

/* ===== 100% 映射回同人图鉴原生主题变量 ===== */
.fg-nai {
  --nai-bg: var(--fg-bg, #f5ebf0);
  --nai-surface: var(--fg-card, #fcf5f8);
  --nai-card: var(--fg-card-soft, #fdf7fa);
  --nai-card-hover: var(--fg-pin-bg, #fff0f7);
  --nai-input: var(--fg-input, #ffffff);
  --nai-border: var(--fg-border, #f0dce8);
  --nai-border-hi: var(--fg-pin-bd, #ff2e88);
  --nai-text: var(--fg-text, #18101c);
  --nai-muted: var(--fg-muted, #7a5c72);
  --nai-gold: var(--fg-brand, #ff2e88);
  --nai-gold-text: var(--fg-brand-tx, #ffffff);
  --nai-accent: var(--fg-pop, #e11d74);
  --nai-pin-bg: var(--fg-pin-bg, #fff0f7);
  --nai-pin-bd: var(--fg-pin-bd, #fbcfe8);
  --nai-pin-tx: var(--fg-pin-tx, #be185d);
  --nai-green-bg: var(--fg-green-bg, #ecfdf5);
  --nai-green-bd: var(--fg-green-bd, #a7f3d0);
  --nai-green-tx: var(--fg-green-tx, #047857);
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  background: var(--nai-bg);
  color: var(--nai-text);
  font-family: inherit;
  font-size: 12.5px;
  position: relative;
  overflow: hidden;
}
.fg-nai * { box-sizing: border-box; }

/* ===== 顶栏 ===== */
.fg-nai-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 12px;
  background: var(--nai-surface);
  border-bottom: 1px solid var(--nai-border);
  flex-shrink: 0;
  flex-wrap: wrap;
}
.fg-nai-topbar-l, .fg-nai-topbar-r {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.fg-nai-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background: var(--nai-pin-bg);
  border: 1px solid var(--nai-pin-bd);
  color: var(--nai-pin-tx);
}
.fg-nai-badge.ok { background: var(--nai-green-bg); border-color: var(--nai-green-bd); color: var(--nai-green-tx); }
.fg-nai-badge.warn { background: rgba(245, 158, 11, .14); border-color: rgba(245, 158, 11, .42); color: #b45309; }
.fg-nai-badge.err { background: rgba(239, 68, 68, .12); border-color: rgba(239, 68, 68, .4); color: #dc2626; }
.fg-nai-badge.cross { background: rgba(14, 165, 233, .12); border-color: rgba(14, 165, 233, .42); color: #0284c7; }
#${MODAL_ID}.dark .fg-nai-badge.warn { color: #fde68a; }
#${MODAL_ID}.dark .fg-nai-badge.err { color: #fda4af; }
#${MODAL_ID}.dark .fg-nai-badge.cross { color: #7dd3fc; }

/* 通用按钮 */
.fg-nb {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 8px;
  border: 1px solid var(--nai-border);
  background: var(--nai-input);
  color: var(--nai-text);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background .12s, border-color .12s, transform .08s, color .12s;
  white-space: nowrap;
}
.fg-nb:hover { background: var(--nai-card-hover); border-color: var(--nai-border-hi); color: var(--nai-pin-tx); }
.fg-nb:active { transform: translateY(0.5px); }
.fg-nb.active { background: var(--nai-pin-bg); border-color: var(--nai-border-hi); color: var(--nai-pin-tx); }
.fg-nb.sm { padding: 3px 8px; font-size: 11px; }
.fg-nb.xs { padding: 2px 6px; font-size: 10.5px; }
.fg-nb.danger { border-color: rgba(225, 29, 72, .35); color: #e11d48; }
.fg-nb.danger:hover { background: rgba(225, 29, 72, .12); border-color: #e11d48; }
#${MODAL_ID}.dark .fg-nb.danger { color: #fda4af; }
.fg-nb.gold {
  background: var(--nai-gold);
  border-color: var(--nai-gold);
  color: var(--nai-gold-text);
  font-weight: 800;
}
.fg-nb.gold:hover { filter: brightness(1.06); color: var(--nai-gold-text); }
.fg-nb.gold:disabled { opacity: .55; cursor: not-allowed; }

.fg-nai-gen-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 10px 20px;
  border-radius: 999px;
  border: 1px solid var(--nai-gold);
  background: var(--nai-gold);
  color: var(--nai-gold-text);
  font-size: 13.5px;
  font-weight: 800;
  letter-spacing: 0.3px;
  cursor: pointer;
  box-shadow: 0 4px 14px rgba(255, 46, 136, .24);
  transition: filter .14s, transform .1s;
  white-space: nowrap;
}
.fg-nai-gen-btn:hover { filter: brightness(1.06); }
.fg-nai-gen-btn:active { transform: scale(0.985); }
.fg-nai-gen-btn:disabled { opacity: .6; cursor: wait; }

/* ===== 明面 4 颗快捷大按钮（一键用同人/彩蛋/服装/中文加词） ===== */
.fg-quick-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.fg-quick-tile {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 7px 9px;
  border-radius: 9px;
  border: 1px solid var(--nai-pin-bd);
  background: var(--nai-pin-bg);
  color: var(--nai-pin-tx);
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  transition: border-color .12s, transform .08s, filter .12s;
  min-width: 0;
}
.fg-quick-tile:hover { border-color: var(--nai-gold); filter: brightness(0.98); }
.fg-quick-tile:active { transform: scale(0.985); }
.fg-quick-sub { font-size: 10px; font-weight: 600; opacity: .78; white-space: nowrap; }

/* ===== 原创粉色 · 水平角色标签页 + 宽敞框内直写提示词 ===== */
.fg-role-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-x: auto;
  padding-bottom: 4px;
  border-bottom: 1.5px solid var(--nai-border);
  scrollbar-width: thin;
}
.fg-rtab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 9px 9px 0 0;
  border: 1px solid var(--nai-border);
  border-bottom: none;
  background: var(--nai-card);
  color: var(--nai-muted);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background .12s, color .12s, border-color .12s;
}
.fg-rtab:hover { color: var(--nai-text); background: var(--nai-pin-bg); }
.fg-rtab.active {
  background: var(--nai-input);
  color: var(--nai-pin-tx);
  border-color: var(--nai-gold);
  box-shadow: inset 0 2.5px 0 var(--nai-gold);
}
.fg-rtab.off { opacity: .48; text-decoration: line-through; }
.fg-rtab-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
.fg-prompt-hero {
  min-height: 108px !important;
  font-size: 12.5px !important;
  line-height: 1.5 !important;
  padding: 8px 9px !important;
}
.fg-char-overview-row {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--nai-input);
  border: 1px solid var(--nai-border);
  border-left: 3.5px solid var(--char-clr, var(--nai-gold));
  cursor: pointer;
}
.fg-char-overview-row.active { border-color: var(--nai-gold); }
.fg-char-overview-row.off { opacity: .48; border-style: dashed; }

/* ===== 摸鱼台内部 5 大清爽分页栏（正面 / 负面 / 角色 / 素材 / 配置） ===== */
.fg-studio-nav {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
  padding: 6px 8px;
  background: var(--nai-surface);
  border-bottom: 1px solid var(--nai-border);
  flex-shrink: 0;
}
.fg-snav-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 6px 4px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--nai-muted);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: background .12s, color .12s, border-color .12s;
}
.fg-snav-btn:hover { background: var(--nai-pin-bg); color: var(--nai-text); }
.fg-snav-btn.active {
  background: var(--nai-pin-bg);
  border-color: var(--nai-gold);
  color: var(--nai-pin-tx);
}

/* ===== 电脑端：NAI V5 经典两栏（左分页工作区 + 右 60%+ 超大画布） ===== */
.fg-nai-shell {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  position: relative;
}
.fg-nai-col-left {
  width: 410px;
  min-width: 340px;
  max-width: 460px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: var(--nai-bg);
  border-right: 1px solid var(--nai-border);
  min-height: 0;
  overflow: hidden;
}
.fg-left-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.fg-left-gen-dock {
  padding: 9px 10px;
  background: var(--nai-surface);
  border-top: 1px solid var(--nai-border);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.fg-nai-col-center {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--nai-card);
  overflow: hidden;
}

/* ===== 按需滑出抽屉（电脑右侧滑出 380px / 手机底部弹出 76% 高） ===== */
.fg-picker-mask {
  position: absolute;
  inset: 0;
  z-index: 20;
  background: rgba(24, 16, 28, .28);
  display: flex;
  justify-content: flex-end;
  align-items: stretch;
}
.fg-picker-drawer {
  width: min(410px, 92vw);
  height: 100%;
  background: var(--nai-bg);
  border-left: 1.5px solid var(--nai-gold);
  box-shadow: -12px 0 32px rgba(0, 0, 0, .18);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.fg-picker-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 10px;
  background: var(--nai-surface);
  border-bottom: 1px solid var(--nai-border);
  flex-shrink: 0;
  flex-wrap: wrap;
}
.fg-picker-tabs {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.fg-picker-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* ===== 面板区块卡片 & 表单 ===== */
.fg-nai-sec {
  background: var(--nai-surface);
  border: 1px solid var(--nai-border);
  border-radius: 12px;
  padding: 9px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, .03);
}
.fg-nai-sec-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}
.fg-nai-sec-title {
  font-size: 12px;
  font-weight: 800;
  color: var(--nai-pin-tx);
  display: flex;
  align-items: center;
  gap: 5px;
}
.fg-nai-inp, .fg-nai-ta, .fg-nai-sel {
  width: 100%;
  background: var(--nai-input);
  color: var(--nai-text);
  border: 1px solid var(--nai-border);
  border-radius: 8px;
  padding: 6px 8px;
  font-size: 12px;
  outline: none;
  transition: border-color .12s, box-shadow .12s;
}
.fg-nai-inp:focus, .fg-nai-ta:focus, .fg-nai-sel:focus {
  border-color: var(--nai-border-hi);
  box-shadow: 0 0 0 2px var(--nai-pin-bg);
}
.fg-nai-ta {
  resize: vertical;
  min-height: 52px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  line-height: 1.45;
}

/* ===== 已挂积木（轻量展开式） ===== */
.fg-blk-list { display: flex; flex-direction: column; gap: 6px; }
.fg-blk {
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
  border-left: 3px solid var(--blk-accent, var(--nai-accent));
  border-radius: 9px;
  padding: 6px 8px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  transition: opacity .15s;
}
.fg-blk.disabled { opacity: 0.48; border-style: dashed; }
.fg-blk-hd { display: flex; align-items: center; justify-content: space-between; gap: 5px; flex-wrap: wrap; }
.fg-blk-title-wrap { display: flex; align-items: center; gap: 5px; min-width: 0; flex: 1; }
.fg-blk-title { font-size: 11.5px; font-weight: 700; color: var(--nai-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fg-blk-mod-tag {
  font-size: 10px; padding: 1px 6px; border-radius: 999px;
  background: var(--nai-pin-bg); color: var(--nai-pin-tx); border: 1px solid var(--nai-pin-bd); font-weight: 700; flex-shrink: 0;
}
.fg-blk-ops { display: flex; align-items: center; gap: 3px; flex-wrap: wrap; }
.fg-blk-w-pill { font-size: 10.5px; font-weight: 800; color: var(--nai-pin-tx); min-width: 32px; text-align: center; }

/* ===== 双语词典胶囊（严格仅 UI 展示） ===== */
.fg-pills-wrap { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.fg-pill {
  display: inline-flex; align-items: baseline; gap: 4px; padding: 2px 7px; border-radius: 6px;
  background: var(--nai-pin-bg); border: 1px solid var(--nai-pin-bd); color: var(--nai-text); font-size: 11px; line-height: 1.35; max-width: 100%;
}
.fg-pill.clickable { cursor: pointer; }
.fg-pill.clickable:hover { border-color: var(--nai-gold); }
.fg-pill.neg { background: rgba(225, 29, 72, .08); border-color: rgba(225, 29, 72, .28); }
.fg-pill.style { background: var(--nai-green-bg); border-color: var(--nai-green-bd); }
.fg-pill.end { background: rgba(14, 165, 233, .10); border-color: rgba(14, 165, 233, .30); }
.fg-pill-zh { font-weight: 700; color: var(--nai-text); }
.fg-pill-en { font-size: 10px; color: var(--nai-muted); font-family: ui-monospace, monospace; }
.fg-pill-w { font-size: 10px; color: var(--nai-pin-tx); font-weight: 800; }
.fg-pill-x { margin-left: 2px; color: #e11d48; font-weight: 800; cursor: pointer; padding: 0 2px; }

/* ===== ★ NovelAI V5 自由拖拽角色定位画布（取代老旧 5×5 网格） ===== */
.fg-v5-canvas {
  position: relative;
  width: 100%;
  height: 156px;
  border-radius: 10px;
  background:
    linear-gradient(to right, rgba(255, 46, 136, .08) 1px, transparent 1px) 0 0 / 25% 100%,
    linear-gradient(to bottom, rgba(255, 46, 136, .08) 1px, transparent 1px) 0 0 / 100% 25%,
    var(--nai-input);
  border: 1.5px solid var(--nai-pin-bd);
  touch-action: none;
  user-select: none;
  cursor: crosshair;
  overflow: hidden;
}
.fg-v5-pin {
  position: absolute;
  transform: translate(-50%, -50%);
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  color: #fff;
  box-shadow: 0 3px 10px rgba(0, 0, 0, .24);
  cursor: grab;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  border: 2px solid #fff;
  z-index: 2;
}
.fg-v5-pin.active { box-shadow: 0 0 0 3px rgba(255, 46, 136, .38), 0 4px 12px rgba(0, 0, 0, .28); z-index: 3; }
.fg-v5-pin:active { cursor: grabbing; transform: translate(-50%, -50%) scale(1.06); }

.fg-char-card {
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
  border-left: 3px solid var(--char-clr, var(--nai-accent));
  border-radius: 9px;
  padding: 7px 8px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.fg-char-hd { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }

/* ===== 超大画布区 + 历史胶片条 + 透视条 ===== */
.fg-stage-wrap {
  flex: 1 1 auto;
  min-height: 260px;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px 14px;
  overflow: hidden;
}
.fg-stage-img-box { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
.fg-stage-img {
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
  border-radius: 10px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, .18);
  cursor: zoom-in;
  transition: filter .2s;
}
.fg-stage-img.blurred { filter: blur(18px); }
.fg-stage-empty {
  text-align: center;
  color: var(--nai-muted);
  max-width: 420px;
  padding: 24px;
  border: 1.5px dashed var(--nai-pin-bd);
  border-radius: 14px;
  background: var(--nai-surface);
}
.fg-stage-float-bar {
  position: absolute;
  top: 10px;
  right: 12px;
  display: flex;
  gap: 5px;
  z-index: 4;
  background: var(--nai-surface);
  padding: 4px 6px;
  border-radius: 9px;
  border: 1px solid var(--nai-border);
  box-shadow: 0 4px 14px rgba(0, 0, 0, .08);
  flex-wrap: wrap;
}
.fg-stage-loading {
  position: absolute;
  inset: 0;
  background: rgba(255, 255, 255, .78);
  backdrop-filter: blur(4px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  z-index: 6;
  color: var(--nai-pin-tx);
  font-weight: 800;
}
#${MODAL_ID}.dark .fg-stage-loading { background: rgba(11, 12, 18, .76); }
.fg-spinner {
  width: 34px; height: 34px; border: 3px solid var(--nai-pin-bd); border-top-color: var(--nai-gold);
  border-radius: 50%; animation: fgNaiSpin .8s linear infinite;
}
@keyframes fgNaiSpin { to { transform: rotate(360deg); } }

.fg-filmstrip {
  display: flex; align-items: center; gap: 6px; padding: 6px 12px;
  background: var(--nai-surface); border-top: 1px solid var(--nai-border); overflow-x: auto; flex-shrink: 0; min-height: 58px;
}
.fg-film-item {
  width: 44px; height: 44px; border-radius: 6px; overflow: hidden; border: 2px solid var(--nai-border);
  cursor: pointer; flex-shrink: 0; background: var(--nai-card); padding: 0;
}
.fg-film-item.active { border-color: var(--nai-gold); box-shadow: 0 0 0 2px var(--nai-pin-bg); }
.fg-film-item img { width: 100%; height: 100%; object-fit: cover; display: block; }

.fg-inspector { background: var(--nai-surface); border-top: 1px solid var(--nai-border); flex-shrink: 0; display: flex; flex-direction: column; }
.fg-inspector-hd {
  display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 12px;
  background: var(--nai-card); border-bottom: 1px solid var(--nai-border); flex-wrap: wrap;
}
.fg-inspector-body { max-height: 170px; overflow-y: auto; padding: 8px 12px; display: flex; flex-direction: column; gap: 6px; }
.fg-inspector-body.collapsed { display: none; }
.fg-insp-seg {
  display: flex; flex-direction: column; gap: 3px; padding: 6px 8px; border-radius: 7px;
  background: var(--nai-card); border: 1px solid var(--nai-border); border-left: 3px solid var(--nai-accent);
}
.fg-insp-seg.front { border-left-color: #10b981; }
.fg-insp-seg.main { border-left-color: var(--nai-accent); }
.fg-insp-seg.char { border-left-color: #a855f7; }
.fg-insp-seg.end { border-left-color: #0ea5e9; }
.fg-insp-seg.neg { border-left-color: #e11d48; }
.fg-insp-seg-lbl { font-size: 10.5px; font-weight: 700; color: var(--nai-muted); display: flex; justify-content: space-between; gap: 6px; }
.fg-insp-raw { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 11px; color: var(--nai-text); white-space: pre-wrap; word-break: break-word; line-height: 1.45; }

/* 彩蛋墙 / 封面画风卡 / 配置网格 / 补全浮层 */
.fg-egg-wall { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.fg-egg-tile {
  background: var(--nai-surface); border: 1px solid var(--nai-border); border-radius: 10px; overflow: hidden;
  display: flex; flex-direction: column; cursor: pointer; text-align: left; padding: 0; color: var(--nai-text);
  transition: border-color .14s, transform .12s;
}
.fg-egg-tile:hover { border-color: var(--nai-border-hi); transform: translateY(-1px); }
.fg-egg-tile-img { width: 100%; aspect-ratio: 3 / 4; object-fit: cover; background: var(--nai-card); display: block; }
.fg-egg-tile-noimg { width: 100%; aspect-ratio: 4 / 3; display: flex; align-items: center; justify-content: center; background: var(--nai-card); color: var(--nai-muted); font-size: 11px; padding: 8px; text-align: center; }
.fg-egg-tile-meta { padding: 6px 7px; display: flex; flex-direction: column; gap: 2px; }
.fg-egg-tile-t { font-size: 11.5px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fg-egg-tile-s { font-size: 10px; color: var(--nai-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.fg-style-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.fg-style-card { background: var(--nai-surface); border: 1px solid var(--nai-border); border-radius: 10px; overflow: hidden; display: flex; flex-direction: column; }
.fg-style-card.active { border-color: var(--nai-gold); box-shadow: 0 0 0 2px var(--nai-pin-bg); }
.fg-style-cover { width: 100%; aspect-ratio: 4 / 3; background: var(--nai-pin-bg); display: flex; align-items: center; justify-content: center; overflow: hidden; }
.fg-style-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
.fg-style-cover-ph { font-size: 11px; color: var(--nai-pin-tx); padding: 8px; text-align: center; font-weight: 600; }
.fg-style-card-body { padding: 6px 7px; display: flex; flex-direction: column; gap: 5px; }

.fg-cfg-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.fg-cfg-field { display: flex; flex-direction: column; gap: 3px; }
.fg-cfg-field label { font-size: 10.5px; color: var(--nai-muted); font-weight: 600; }
.fg-cfg-field.full { grid-column: 1 / -1; }

.fg-ac-wrap { position: relative; }
.fg-ac-menu {
  position: absolute; left: 0; right: 0; top: calc(100% + 2px); max-height: 210px; overflow-y: auto;
  background: var(--nai-surface); border: 1.5px solid var(--nai-border-hi); border-radius: 9px;
  box-shadow: 0 12px 28px rgba(0, 0, 0, .18); z-index: 30; display: none; flex-direction: column;
}
.fg-ac-menu.open { display: flex; }
.fg-ac-item {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 9px;
  border: none; background: transparent; color: var(--nai-text); font-size: 11.5px; cursor: pointer; text-align: left;
  border-bottom: 1px solid var(--nai-border);
}
.fg-ac-item:hover { background: var(--nai-pin-bg); }
.fg-ac-zh { font-weight: 700; color: var(--nai-pin-tx); }
.fg-ac-en { font-family: ui-monospace, monospace; font-size: 11px; color: var(--nai-muted); }
.fg-ac-cat { font-size: 10px; color: var(--nai-muted); flex-shrink: 0; }

/* 全屏无边框缩放灯箱 */
.fg-lightbox {
  position: fixed; inset: 0; z-index: 2147483640; background: rgba(12, 10, 18, .92); backdrop-filter: blur(8px);
  display: flex; flex-direction: column; align-items: center; justify-content: center;
}
.fg-lightbox-stage { flex: 1 1 auto; width: 100%; min-height: 0; display: flex; align-items: center; justify-content: center; overflow: auto; padding: 16px; }
.fg-lightbox-img { max-width: 96vw; max-height: 84vh; object-fit: contain; border-radius: 6px; box-shadow: 0 18px 50px rgba(0, 0, 0, .65); transition: transform .15s ease; }
.fg-lightbox-bar { width: 100%; padding: 10px 16px; background: rgba(24, 16, 28, .9); border-top: 1px solid rgba(255, 255, 255, .14); display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap; }

/* 手机吸底操作条（桌面隐藏） */
.fg-mobile-dock { display: none; }

/* ===== 📱 手机竖屏（< 900px）：每页独占全屏，零白边零拥挤 ===== */
@media (max-width: 899px) {
  #${BACKDROP_ID}:has(#${MODAL_ID}.fg-mode-moyutai) {
    padding: 0 !important;
  }
  #${MODAL_ID}.fg-mode-moyutai {
    width: 100vw !important;
    max-width: 100vw !important;
    height: 100dvh !important;
    max-height: 100dvh !important;
    border-radius: 0 !important;
    border: none !important;
  }
  .fg-nai-topbar { padding: 5px 8px; gap: 4px; }
  .fg-desktop-only { display: none !important; }
  .fg-nai-shell {
    flex-direction: column;
    overflow: hidden;
  }
  .fg-nai-col-left {
    width: 100% !important;
    max-width: 100% !important;
    min-width: 0 !important;
    border-right: none;
    flex: 1 1 auto !important;
    min-height: 0 !important;
    overflow: hidden;
  }
  .fg-left-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 9px; -webkit-overflow-scrolling: touch; }
  .fg-left-gen-dock { display: none !important; }
  .fg-nai-col-center {
    display: none !important;
    flex: 1 1 auto !important;
    min-height: 0 !important;
    overflow: hidden;
  }
  /* 手机切到画布页时，全屏专享看大图与透视镜 */
  .fg-nai[data-studio-page="canvas"] .fg-nai-col-left { display: none !important; }
  .fg-nai[data-studio-page="canvas"] .fg-nai-col-center { display: flex !important; }
  .fg-stage-wrap {
    flex: 1 1 auto;
    min-height: 0;
    padding: 8px;
  }
  .fg-stage-img { max-height: 76vh; }
  .fg-mobile-dock {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 7px 8px calc(7px + env(safe-area-inset-bottom, 0px));
    background: var(--nai-surface);
    border-top: 1px solid var(--nai-border);
    flex-shrink: 0;
  }
  .fg-picker-mask { align-items: flex-end; }
  .fg-picker-drawer {
    width: 100%;
    height: 82%;
    border-left: none;
    border-top: 2px solid var(--nai-gold);
    border-radius: 16px 16px 0 0;
  }
}
`;
    topDoc.head.appendChild(st);
  }
