  // ==================== 🎨 摸鱼台最终双端排版样式：1:1 NAI V5 排版逻辑 + 100% 同人图鉴粉色美化 (eggs/moyutai-style.js) ====================
  function ensureMoyutaiStyles() {
    if (topDoc.getElementById('fg-moyutai-styles-v590')) return;
    for (const oldId of ['fg-moyutai-styles', 'fg-moyutai-styles-v2', 'fg-moyutai-styles-v3', 'fg-moyutai-styles-v4', 'fg-moyutai-styles-v46', 'fg-moyutai-styles-v47', 'fg-moyutai-styles-v48', 'fg-moyutai-styles-v49', 'fg-moyutai-styles-v50', 'fg-moyutai-styles-v501', 'fg-moyutai-styles-v503', 'fg-moyutai-styles-v510', 'fg-moyutai-styles-v520', 'fg-moyutai-styles-v530', 'fg-moyutai-styles-v531', 'fg-moyutai-styles-v532', 'fg-moyutai-styles-v533', 'fg-moyutai-styles-v534', 'fg-moyutai-styles-v535', 'fg-moyutai-styles-v536', 'fg-moyutai-styles-v537', 'fg-moyutai-styles-v538', 'fg-moyutai-styles-v539', 'fg-moyutai-styles-v5310', 'fg-moyutai-styles-v5311', 'fg-moyutai-styles-v540', 'fg-moyutai-styles-v542', 'fg-moyutai-styles-v550', 'fg-moyutai-styles-v551', 'fg-moyutai-styles-v560', 'fg-moyutai-styles-v581']) {
      const oldEl = topDoc.getElementById(oldId);
      if (oldEl) oldEl.remove();
    }
    const st = topDoc.createElement('style');
    st.id = 'fg-moyutai-styles-v590';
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
.fg-moyu-overlay-host {
  position: absolute;
  inset: 0;
  z-index: 60;
  pointer-events: none;
}
.fg-moyu-overlay-host > * { pointer-events: auto; }
.fg-nai .is-behind-overlay { pointer-events: none !important; user-select: none; }
.fg-nai .fg-nai-gen-btn.is-guarded { opacity: 0.62; transition: opacity .15s ease; }
.fg-nai .fg-nai-gen-btn.is-confirming { box-shadow: 0 0 0 2px var(--nai-border-hi), 0 4px 14px rgba(225,29,72,.35); }
.fg-blk-v2-hd-acts { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.fg-blk-pill-v2.is-sort-sel {
  border-color: var(--nai-border-hi) !important;
  box-shadow: 0 0 0 2px rgba(236,72,153,.28) !important;
  background: var(--nai-pin-bg) !important;
}
.fg-blk-sort-bar {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 6px 8px;
  margin-bottom: 6px;
  border-radius: 10px;
  border: 1px solid var(--nai-border-hi);
  background: var(--nai-pin-bg);
  font-size: 11px;
  color: var(--nai-text);
}
.fg-blk-sort-info { line-height: 1.4; color: var(--nai-pin-tx); }
.fg-blk-sort-btns { display: flex; gap: 5px; flex-wrap: wrap; }
.fg-blk-sort-btns .fg-nb { min-height: 32px; padding-inline: 10px; }
.fg-blk-ins-bar {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 6px 8px;
  border-radius: 9px;
  border: 1px solid var(--nai-border);
  background: var(--nai-card);
}
.fg-blk-ins-res { display: flex; flex-wrap: wrap; gap: 4px; max-height: 86px; overflow-y: auto; }
.fg-blk-v2-badge.is-pos {
  background: rgba(236, 72, 153, .14);
  border: 1px solid var(--nai-pin-bd);
  color: var(--nai-pin-tx);
}
.fg-ab-slot-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  flex-wrap: wrap;
  padding: 4px 7px;
  border-radius: 9px;
  background: var(--nai-surface);
  border: 1px dashed var(--nai-pin-bd);
  font-size: 10.5px;
}
.fg-ab-slot-lbl {
  font-weight: 800;
  color: var(--nai-muted);
  white-space: nowrap;
}
.fg-ab-slot-group {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.fg-ab-pill {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  border: 1px solid var(--nai-border);
  background: var(--nai-input);
  overflow: hidden;
}
.fg-ab-pill.is-active {
  border-color: var(--nai-gold);
  background: var(--nai-pin-bg);
  box-shadow: 0 0 0 1px var(--nai-pin-bd);
}
.fg-ab-apply {
  border: none;
  background: transparent;
  color: var(--nai-text);
  font-size: 10.5px;
  font-weight: 700;
  padding: 3px 7px;
  cursor: pointer;
  white-space: nowrap;
}
.fg-ab-pill.is-active .fg-ab-apply { color: var(--nai-pin-tx); font-weight: 800; }
.fg-ab-mini {
  border: none;
  border-left: 1px solid var(--nai-border);
  background: transparent;
  color: var(--nai-muted);
  font-size: 10.5px;
  padding: 3px 5px;
  cursor: pointer;
  line-height: 1;
}
.fg-ab-mini:hover { color: var(--nai-pin-tx); background: var(--nai-card-hover); }
.fg-ab-mini.del:hover { color: #e11d48; background: rgba(225, 29, 72, .1); }
.fg-blk-flow-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 7px 8px;
  border-radius: 10px;
  border: 1px solid var(--nai-pin-bd);
  background: var(--nai-surface);
}
.fg-blk-flow-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 10.5px;
  color: var(--nai-muted);
}
.fg-blk-flow-stream {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.fg-flow-txt {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--nai-input);
  border: 1px solid var(--nai-border);
  color: var(--nai-text);
  font-size: 11px;
  font-family: ui-monospace, monospace;
  max-width: 100%;
  word-break: break-all;
}
.fg-flow-txt.is-prot {
  border-style: dashed;
  color: var(--nai-muted);
}
.fg-flow-blk {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 4px;
  border-radius: 999px;
  background: var(--nai-pin-bg);
  border: 1.5px solid var(--nai-gold);
  color: var(--nai-pin-tx);
  font-size: 11px;
  font-weight: 700;
}
.fg-flow-blk.is-off { opacity: .52; border-style: dashed; }
.fg-flow-blk.is-sel { box-shadow: 0 0 0 2px rgba(236, 72, 153, .28); }
.fg-flow-blk-main {
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  padding: 0 4px;
  cursor: pointer;
  white-space: nowrap;
}
.fg-flow-step {
  border: none;
  background: rgba(255, 255, 255, .45);
  color: var(--nai-pin-tx);
  border-radius: 999px;
  width: 18px;
  height: 18px;
  font-size: 9.5px;
  line-height: 1;
  padding: 0;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.fg-flow-step:hover { background: var(--nai-gold); color: var(--nai-gold-text); }
.fg-flow-gap {
  border: 1px dashed var(--nai-border-hi);
  background: transparent;
  color: var(--nai-pin-tx);
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  cursor: pointer;
}
.fg-flow-gap:hover { background: var(--nai-pin-bg); }

/* ===== 极简轻盈顶栏（引擎 + 画风二合一，砍掉多余横条） ===== */
.fg-nai-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 10px;
  background: var(--nai-surface);
  border-bottom: 1px solid var(--nai-border);
  flex-shrink: 0;
  flex-wrap: nowrap;
  min-width: 0;
}
.fg-nai-topbar-l {
  display: flex;
  align-items: center;
  gap: 5px;
  flex: 1 1 auto;
  min-width: 0;
  flex-wrap: nowrap;
}
.fg-nai-topbar-r {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  flex-wrap: nowrap;
}
.fg-top-style-wrap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 1 1 auto;
  min-width: 0;
  max-width: 340px;
  background: var(--nai-pin-bg);
  border: 1px solid var(--nai-pin-bd);
  border-radius: 999px;
  padding: 1px 4px 1px 8px;
}
.fg-top-style-wrap.is-custom {
  border-color: var(--nai-gold);
  box-shadow: 0 0 0 1px var(--nai-pin-bd);
}
.fg-top-style-lbl {
  font-size: 10.5px;
  font-weight: 800;
  color: var(--nai-pin-tx);
  white-space: nowrap;
  flex-shrink: 0;
}
.fg-top-style-sel {
  flex: 1 1 auto;
  min-width: 0;
  border: none !important;
  background: transparent !important;
  color: var(--nai-text);
  font-size: 11.5px;
  font-weight: 700;
  padding: 2px 2px;
  outline: none;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fg-top-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  height: 26px;
  padding: 0 7px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--nai-muted);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background .12s, color .12s, border-color .12s;
}
.fg-top-icon-btn:hover { background: var(--nai-pin-bg); color: var(--nai-text); }
.fg-top-icon-btn.active { background: var(--nai-pin-bg); border-color: var(--nai-pin-bd); color: var(--nai-pin-tx); }
.fg-nai-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
  flex-shrink: 0;
  background: var(--nai-pin-bg);
  border: 1px solid var(--nai-pin-bd);
  color: var(--nai-pin-tx);
}
.fg-nai-badge .fg-b-short { display: none; }
.fg-nai-badge .fg-b-full { display: inline; }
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

/* ===== 原创粉色 · 18 角色花名册矩阵（≤5人自动换行胶囊 / ≥6人焦点条 + 3列粉色矩阵） ===== */
.fg-role-tabs.is-wrap {
  flex-wrap: wrap;
  overflow-x: visible;
  gap: 5px;
  padding-bottom: 6px;
}
.fg-role-tabs.is-wrap .fg-rtab {
  border-radius: 8px;
  border-bottom: 1px solid var(--nai-border);
  padding: 4px 8px;
}
.fg-role-tabs.is-wrap .fg-rtab.active {
  border-color: var(--nai-gold);
}
.fg-roster-focus {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 9px;
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
}
.fg-roster-focus-l {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  flex: 1 1 auto;
}
.fg-roster-cur-name {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 800;
  color: var(--nai-pin-tx);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fg-roster-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding-top: 4px;
}
.fg-roster-cell {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3px;
  height: 29px;
  padding: 0 5px 0 6px;
  border-radius: 7px;
  border: 1px solid var(--nai-border);
  border-left: 2.5px solid var(--char-clr, var(--nai-gold));
  background: var(--nai-input);
  color: var(--nai-text);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  min-width: 0;
  transition: border-color .12s, background .12s, opacity .12s;
}
.fg-roster-cell:hover {
  border-color: var(--nai-gold);
  background: var(--nai-pin-bg);
}
.fg-roster-cell.active {
  border-color: var(--nai-gold);
  background: var(--nai-pin-bg);
  color: var(--nai-pin-tx);
  box-shadow: 0 0 0 1px var(--nai-pin-bd);
}
.fg-roster-cell.off {
  opacity: .46;
  border-style: dashed;
}
.fg-roster-cell.off .fg-roster-lbl {
  text-decoration: line-through;
}
.fg-roster-lbl {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
}
.fg-roster-state-dot {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--nai-green-tx);
  font-size: 11px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
}
.fg-roster-cell.off .fg-roster-state-dot {
  color: var(--nai-muted);
}
.fg-roster-state-dot:hover {
  background: var(--nai-pin-bg);
}

/* ===== 盲盒防误点原地确认条 ===== */
.fg-lucky-confirm {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  padding: 6px 8px;
  border-radius: 9px;
  background: var(--nai-pin-bg);
  border: 1px solid var(--nai-pin-bd);
  font-size: 11px;
  color: var(--nai-pin-tx);
}
.fg-lucky-confirm-acts {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

/* ===== 已挂积木：紧凑乐高胶囊轨 + 单块手风琴精修 ===== */
.fg-blk-rail-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.fg-blk-rail {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}
.fg-blk-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  height: 27px;
  padding: 0 5px 0 6px;
  border-radius: 8px;
  border: 1px solid var(--nai-border);
  border-left: 3px solid var(--blk-accent, var(--nai-accent));
  background: var(--nai-input);
  color: var(--nai-text);
  font-size: 11px;
  font-weight: 700;
  transition: border-color .12s, background .12s, opacity .12s;
}
.fg-blk-pill.active {
  background: var(--nai-pin-bg);
  border-color: var(--nai-gold);
  color: var(--nai-pin-tx);
}
.fg-blk-pill.disabled {
  opacity: .48;
  border-style: dashed;
}
.fg-blk-pill-main {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: 170px;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  padding: 0;
}
.fg-blk-pill-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fg-blk-pill-meta {
  font-size: 10px;
  font-weight: 600;
  color: var(--nai-muted);
  flex-shrink: 0;
}
.fg-blk-pill-mini {
  border: none;
  background: transparent;
  color: var(--nai-muted);
  cursor: pointer;
  padding: 0 2px;
  font-size: 11px;
  line-height: 1;
  flex-shrink: 0;
}
.fg-blk-pill-mini:hover { color: var(--nai-pin-tx); }
.fg-blk-pill-mini.del:hover { color: #e11d48; }

.fg-prompt-hero {
  min-height: 152px !important;
  font-size: 13px !important;
  line-height: 1.55 !important;
  padding: 9px 10px !important;
  border-radius: 8px !important;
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

/* ===== 摸鱼台内部高颜值粉色「底部指示线」分页栏（桌面 5 列，手机单行顺滑含画布） ===== */
.fg-studio-nav {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 2px;
  padding: 0 8px;
  background: var(--nai-surface);
  border-bottom: 1px solid var(--nai-border);
  flex-shrink: 0;
}
.fg-studio-nav .fg-snav-btn[data-studio-page="canvas"] {
  display: none;
}
.fg-snav-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 9px 6px 8px;
  border-radius: 0;
  border: none;
  border-bottom: 2.5px solid transparent;
  background: transparent;
  color: var(--nai-muted);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: color .14s, border-color .14s, background .14s;
}
.fg-snav-btn:hover { color: var(--nai-text); background: var(--nai-pin-bg); }
.fg-snav-btn.active {
  background: transparent;
  border-bottom-color: var(--nai-gold);
  color: var(--nai-pin-tx);
}
.fg-snav-cnt {
  font-size: 10px;
  font-weight: 800;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--nai-pin-bg);
  color: var(--nai-pin-tx);
  line-height: 1.4;
}

/* 正面清爽唯一工具条（柔和轻盈，告别五彩小药丸堆积） */
.fg-pos-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-bottom: 2px;
}
.fg-pos-toolbar-l {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow-x: auto;
  scrollbar-width: none;
  flex: 1 1 auto;
  min-width: 0;
  padding: 1px 0;
}
.fg-pos-toolbar-l::-webkit-scrollbar { display: none; }
.fg-pos-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 28px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid var(--nai-border);
  background: var(--nai-input);
  color: var(--nai-text);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: border-color .12s, background .12s, color .12s;
}
.fg-pos-chip:hover { border-color: var(--nai-gold); background: var(--nai-pin-bg); color: var(--nai-pin-tx); }
.fg-pos-chip.primary { background: var(--nai-pin-bg); border-color: var(--nai-gold); color: var(--nai-pin-tx); }
.fg-pos-chip.active { background: var(--nai-pin-bg); border-color: var(--nai-gold); color: var(--nai-pin-tx); }
.fg-pos-clear-btn {
  border: none;
  background: transparent;
  color: var(--nai-muted);
  font-size: 11px;
  font-weight: 700;
  padding: 4px 6px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.fg-pos-clear-btn:hover { color: #e11d48; background: rgba(225, 29, 72, .08); }

/* 词典二级子分类芯片栏 */
.fg-dict-subbar {
  display: flex;
  align-items: center;
  gap: 5px;
  overflow-x: auto;
  scrollbar-width: none;
  padding: 2px 0 4px;
}
.fg-dict-subbar::-webkit-scrollbar { display: none; }
.fg-dict-subchip {
  flex: 0 0 auto;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--nai-border);
  background: var(--nai-input);
  color: var(--nai-muted);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}
.fg-dict-subchip.active {
  background: var(--nai-pin-bg);
  border-color: var(--nai-gold);
  color: var(--nai-pin-tx);
}
.fg-egg-note-box {
  padding: 7px 10px;
  border-radius: 9px;
  background: var(--nai-pin-bg);
  border: 1px solid var(--nai-pin-bd);
  color: var(--nai-text);
  font-size: 11.5px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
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
@media (min-width: 1440px) {
  .fg-nai-col-left {
    width: clamp(430px, 29vw, 500px);
    max-width: 500px;
  }
}
.fg-left-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 8px 16px;
  background: var(--nai-surface);
  display: flex;
  flex-direction: column;
  gap: 0;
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
  padding: 6px 8px;
  background: var(--nai-surface);
  border-bottom: 1px solid var(--nai-border);
  flex-shrink: 0;
  flex-wrap: nowrap;
}
.fg-picker-tabs {
  display: flex;
  gap: 4px;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
}
.fg-picker-insp-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  padding: 6px 8px;
  background: var(--nai-card);
  border-bottom: 1px solid var(--nai-border);
  flex-shrink: 0;
}
.fg-picker-insp-group {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.fg-picker-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* ===== 面板区块卡片 & 表单 ===== */
.fg-nai-sec {
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--nai-border);
  border-radius: 0;
  padding: 8px 2px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  box-shadow: none;
}
.fg-nai-sec:last-child { border-bottom: none; }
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
.fg-stage-img-box {
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}
.fg-stage-img {
  max-width: 100% !important;
  max-height: 100% !important;
  width: auto !important;
  height: auto !important;
  object-fit: contain !important;
  display: block;
  border-radius: 8px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, .24);
  cursor: zoom-in;
  transition: filter .2s;
}
.fg-stage-img.blurred { filter: blur(18px); }
.fg-stage-empty {
  position: relative;
  text-align: center;
  color: var(--nai-muted);
  max-width: 380px;
  padding: 26px 22px;
  border: 1px solid var(--nai-border);
  border-radius: 12px;
  background: var(--nai-surface);
}
.fg-stage-empty::before,
.fg-stage-empty::after {
  content: "";
  position: absolute;
  width: 12px;
  height: 12px;
  border-color: var(--nai-gold);
  border-style: solid;
  pointer-events: none;
  opacity: .72;
}
.fg-stage-empty::before {
  top: 8px;
  left: 8px;
  border-width: 2px 0 0 2px;
  border-radius: 3px 0 0 0;
}
.fg-stage-empty::after {
  right: 8px;
  bottom: 8px;
  border-width: 0 2px 2px 0;
  border-radius: 0 0 3px 0;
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
.fg-egg-tile-img { width: 100%; height: 100%; object-fit: cover; background: var(--nai-card); display: block; }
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

/* 全站最高层级无遮挡手势缩放灯箱（独立暗色磨砂配色，绝不依赖 .fg-nai 变量；顶部关闭 + 底部居中避让胶囊） */
.fg-lightbox {
  position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100dvh !important;
  z-index: 2147483647 !important; background: rgba(12, 10, 18, .95) !important; backdrop-filter: blur(10px);
  display: flex !important; flex-direction: column; align-items: stretch; justify-content: space-between;
  pointer-events: auto !important; user-select: none; -webkit-user-select: none; overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
.fg-lb-top {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: max(12px, env(safe-area-inset-top, 12px)) 14px 8px;
  flex-shrink: 0; z-index: 5; pointer-events: none;
}
.fg-lb-top > * { pointer-events: auto; }
.fg-lb-title {
  color: rgba(255, 255, 255, .92); font-size: 12.5px; font-weight: 700;
  background: rgba(28, 22, 36, .78); border: 1px solid rgba(255, 255, 255, .16);
  padding: 5px 12px; border-radius: 999px; max-width: 68vw;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; backdrop-filter: blur(8px);
}
.fg-lightbox-stage {
  flex: 1 1 auto; width: 100%; min-height: 0; position: relative;
  display: flex; align-items: center; justify-content: center;
  overflow: hidden; padding: 6px 10px; touch-action: none; cursor: grab;
}
.fg-lightbox-stage.is-dragging { cursor: grabbing; }
.fg-lightbox-img {
  max-width: 96vw; max-height: 100%; width: auto; height: auto;
  object-fit: contain; border-radius: 8px; box-shadow: 0 18px 50px rgba(0, 0, 0, .72);
  will-change: transform; transform-origin: center center; display: block;
  -webkit-user-drag: none; user-drag: none;
}
.fg-lb-foot {
  display: flex; align-items: center; justify-content: center;
  padding: 8px 14px max(22px, calc(12px + max(env(safe-area-inset-bottom, 0px), var(--tt-inset-bottom, 0px))));
  flex-shrink: 0; z-index: 5; pointer-events: none;
}
.fg-lightbox-bar {
  pointer-events: auto; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  padding: 6px 10px; border-radius: 999px; max-width: min(92vw, 460px);
  background: rgba(28, 22, 36, .88); border: 1px solid rgba(255, 255, 255, .18);
  box-shadow: 0 10px 30px rgba(0, 0, 0, .48); backdrop-filter: blur(12px);
  flex-wrap: nowrap;
}
.fg-lb-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  height: 34px; padding: 0 11px; border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, .20) !important;
  background: rgba(255, 255, 255, .12) !important;
  color: #ffffff !important; font-size: 12px !important; font-weight: 700 !important;
  line-height: 1 !important; cursor: pointer !important; text-decoration: none !important;
  white-space: nowrap; flex-shrink: 0; transition: background .14s, transform .1s;
}
.fg-lb-btn:hover { background: rgba(255, 255, 255, .22) !important; }
.fg-lb-btn:active { transform: scale(.96); }
.fg-lb-btn:disabled { opacity: .36 !important; cursor: not-allowed !important; }
.fg-lb-btn.icon { width: 34px; padding: 0; font-size: 13px !important; }
.fg-lb-btn.primary {
  background: #ff2e88 !important; border-color: #ff5ca3 !important; color: #ffffff !important;
}
.fg-lb-btn.primary:hover { background: #e11d74 !important; }
.fg-lb-btn.close {
  background: rgba(225, 29, 72, .85) !important; border-color: rgba(255, 160, 185, .45) !important;
  color: #ffffff !important; padding: 0 13px;
}
.fg-lb-hint {
  position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%);
  font-size: 10.5px; color: rgba(255, 255, 255, .58); pointer-events: none;
  background: rgba(0, 0, 0, .38); padding: 2px 9px; border-radius: 999px; white-space: nowrap;
}

/* 手机吸底操作条（桌面隐藏） */
.fg-mobile-dock { display: none; }

/* ===== 彩蛋防社死打码 & 紧凑积木条 & 画风预览条 ===== */
.fg-egg-tile-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--nai-border);
  border-radius: 10px;
  overflow: hidden;
  background: var(--nai-card);
}
.fg-egg-tile-media {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  overflow: hidden;
  background: var(--nai-card);
}
.fg-egg-tile-img.is-blurred {
  filter: blur(18px) saturate(0.85);
  transform: scale(1.14);
  transition: filter .2s ease, transform .2s ease;
}
.fg-egg-blur-veil {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, .22);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  pointer-events: none;
  text-shadow: 0 1px 3px rgba(0,0,0,.55);
}
.fg-egg-unblur-btn {
  position: absolute;
  top: 5px;
  right: 5px;
  z-index: 3;
  border: 1px solid rgba(255,255,255,.45);
  background: rgba(15, 23, 42, .62);
  color: #fff;
  border-radius: 999px;
  padding: 2px 7px;
  font-size: 10.5px;
  cursor: pointer;
  backdrop-filter: blur(4px);
}
.fg-egg-tile-acts {
  display: flex;
  gap: 4px;
  padding: 5px 6px 6px;
  border-top: 1px solid var(--nai-border);
  background: var(--nai-surface);
}
.fg-egg-tile-acts .fg-nb { flex: 1; justify-content: center; padding: 4px 5px; font-size: 10.5px; }
.fg-blk-thumb {
  width: 24px;
  height: 24px;
  border-radius: 5px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid var(--nai-border);
}
.fg-blk-thumb.is-blurred { filter: blur(6px); }
.fg-style-preview-box {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--nai-input);
  border: 1px dashed var(--nai-border);
  font-size: 11px;
  line-height: 1.4;
}
.fg-style-preview-row {
  display: flex;
  gap: 5px;
  align-items: baseline;
}
.fg-style-preview-lbl {
  flex-shrink: 0;
  font-weight: 800;
  font-size: 10px;
  color: var(--nai-pin-tx);
}
.fg-style-preview-val {
  color: var(--nai-muted);
  font-family: ui-monospace, Consolas, monospace;
  font-size: 10.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  word-break: break-word;
}
.fg-fold-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 7px;
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
  font-size: 11px;
  color: var(--nai-muted);
  cursor: pointer;
}
.fg-char-strip {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  padding: 7px 2px 9px;
  border-radius: 0;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--nai-border);
}

/* ===== 半字秒搜角色浮层下拉 ===== */
.fg-qchar-wrap { position: relative; width: 100%; }
.fg-qchar-menu {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  z-index: 60;
  background: var(--nai-surface);
  border: 1px solid var(--nai-border-hi);
  border-radius: 10px;
  box-shadow: 0 10px 28px rgba(15, 23, 42, .22);
  max-height: 240px;
  overflow-y: auto;
  display: none;
  flex-direction: column;
  padding: 4px;
  gap: 3px;
}
.fg-qchar-menu.open { display: flex; }
.fg-qchar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 7px;
  border-radius: 7px;
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
}
.fg-qchar-info {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.fg-qchar-name {
  font-size: 12px;
  font-weight: 700;
  color: var(--nai-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fg-qchar-work {
  font-size: 10.5px;
  color: var(--nai-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fg-qchar-btns { display: flex; gap: 4px; flex-shrink: 0; }

/* ===== 📱 手机竖屏（< 900px）：适配小米/安卓/iOS visualViewport(--fg-vh) + 安全区，彻底消灭底栏截断 ===== */
@media (max-width: 899px) {
  #${BACKDROP_ID}:has(#${MODAL_ID}.fg-mode-moyutai) {
    position: fixed !important;
    top: 0 !important;
    left: 0 !important;
    right: 0 !important;
    bottom: 0 !important;
    width: 100vw !important;
    height: var(--fg-vh, 100dvh) !important;
    max-height: var(--fg-vh, 100dvh) !important;
    padding: max(var(--fg-safe-top, 0px), env(safe-area-inset-top, 0px), var(--tt-inset-top, 0px)) 0 max(var(--fg-safe-bottom, 0px), env(safe-area-inset-bottom, 0px), var(--tt-inset-bottom, 0px), var(--tt-ime-bottom, 0px)) 0 !important;
    margin: 0 !important;
    align-items: stretch !important;
    justify-content: stretch !important;
    box-sizing: border-box !important;
  }
  #${MODAL_ID}.fg-mode-moyutai {
    width: 100% !important;
    max-width: 100% !important;
    height: 100% !important;
    max-height: 100% !important;
    margin: 0 !important;
    margin-top: 0 !important;
    margin-bottom: 0 !important;
    border-radius: 0 !important;
    border: none !important;
  }
  .fg-nai-topbar { padding: 5px 8px; gap: 4px; }
  .fg-desktop-only { display: none !important; }
  .fg-nai-shell {
    flex-direction: column;
    overflow: hidden;
    flex: 1 1 auto;
    min-height: 0;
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
  .fg-left-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 4px 6px 14px; background: var(--nai-surface); -webkit-overflow-scrolling: touch; }
  .fg-left-gen-dock { display: none !important; }
  .fg-nai-col-center {
    display: none !important;
    flex: 1 1 auto !important;
    min-height: 0 !important;
    overflow: hidden;
  }
  /* 手机切到画布页时，全屏专享看大图 */
  .fg-nai[data-studio-page="canvas"] .fg-nai-col-left { display: none !important; }
  .fg-nai[data-studio-page="canvas"] .fg-nai-col-center { display: flex !important; flex: 1 1 100% !important; max-width: 100% !important; }
}
.fg-live-zh-strip {
  max-height: 66px;
  overflow-y: auto;
  padding: 4px 6px;
  border-radius: 7px;
  background: var(--nai-surface);
  border: 1px solid var(--nai-border);
}
.fg-blk-preview-line {
  font-size: 10.5px;
  color: var(--nai-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px 2px 0;
  opacity: .9;
}
.fg-ac-char-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 8px;
  border-bottom: 1px solid var(--nai-border);
  background: var(--nai-surface);
}
.fg-ac-char-row:hover { background: var(--nai-pin-bg); }
.fg-ac-char-main {
  flex: 1 1 auto;
  min-width: 0;
  text-align: left;
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
  color: var(--nai-text);
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.fg-ac-char-title { font-size: 12px; font-weight: 800; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fg-ac-char-sub { font-size: 10px; color: var(--nai-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fg-ac-char-btns { display: flex; gap: 3px; flex-shrink: 0; }
/* ===== 官网风格独立画布（NovelAI V5 Stage + 5x5 A1-E5 坐标拖拽层） ===== */
.fg-nai-canvas-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  padding: 6px 8px;
  border-radius: 10px;
  background: var(--nai-surface);
  border: 1px solid var(--nai-border);
  flex-shrink: 0;
}
.fg-nai-canvas-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  font-size: 11px;
  color: var(--nai-muted);
}
.fg-nai-canvas-acts {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.fg-nai-stage-dark {
  background: var(--nai-card) !important;
  border: none !important;
  position: relative;
}
.fg-nai-stage-dark.has-image {
  background: radial-gradient(circle at 50% 40%, #1f1b26 0%, #131018 100%) !important;
  border: 1px solid rgba(255, 255, 255, .06) !important;
}
.fg-canvas-grid-overlay {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  grid-template-rows: repeat(5, 1fr);
  background: rgba(15, 18, 28, .26);
  touch-action: none;
  user-select: none;
  z-index: 6;
}
.fg-canvas-grid-cell {
  border: 1px dashed rgba(255, 255, 255, .22);
  display: flex;
  align-items: flex-start;
  justify-content: flex-start;
  padding: 3px 5px;
  font-size: 9.5px;
  font-weight: 700;
  color: rgba(255, 255, 255, .45);
  pointer-events: none;
}
.fg-canvas-pin {
  position: absolute;
  transform: translate(-50%, -50%);
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 2px solid #fff;
  color: #fff;
  font-size: 11px;
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 3px 10px rgba(0,0,0,.45);
  cursor: grab;
  z-index: 8;
  touch-action: none;
}
.fg-canvas-pin:active { cursor: grabbing; transform: translate(-50%, -50%) scale(1.12); }
.fg-canvas-pin-lbl {
  position: absolute;
  top: 30px;
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(15, 18, 28, .85);
  color: #fff;
  pointer-events: none;
}
.fg-canvas-grid-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  padding: 5px 8px;
  border-radius: 8px;
  background: var(--nai-pin-bg);
  color: var(--nai-pin-tx);
  font-size: 11px;
  flex-shrink: 0;
}
@media (max-width: 899px) {
  .fg-stage-wrap {
    flex: 1 1 auto;
    min-height: 0;
    padding: 6px;
  }
  .fg-stage-img {
    max-width: 100% !important;
    max-height: 100% !important;
  }
  .fg-nai-col-center .fg-inspector {
    display: none !important;
  }
  .fg-nai-canvas-bar {
    padding: 5px 8px !important;
    gap: 5px !important;
  }
  .fg-nai-canvas-bar {
    flex-direction: column !important;
    align-items: stretch !important;
    gap: 5px !important;
    padding: 6px 8px !important;
  }
  .fg-nai-canvas-meta {
    flex-wrap: nowrap !important;
    overflow: hidden !important;
    justify-content: space-between !important;
  }
  .fg-nai-canvas-acts {
    display: grid !important;
    grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
    gap: 4px !important;
    overflow-x: visible !important;
    width: 100% !important;
    max-width: 100% !important;
  }
  .fg-nai-canvas-acts > * {
    min-width: 0 !important;
    justify-content: center !important;
    padding: 4px 2px !important;
    font-size: 11px !important;
    white-space: nowrap !important;
  }
  .fg-mobile-dock {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px max(10px, var(--fg-safe-right, 0px)) max(12px, calc(8px + var(--fg-safe-bottom, max(env(safe-area-inset-bottom, 0px), var(--tt-inset-bottom, 0px), var(--tt-ime-bottom, 0px))))) max(10px, var(--fg-safe-left, 0px));
    background: var(--nai-surface);
    border-top: 1px solid var(--nai-border);
    flex-shrink: 0;
    z-index: 20;
  }
  .fg-pill { font-size: 11px; padding: 2px 6px; line-height: 1.3; }
  .fg-picker-mask { align-items: flex-end; }
  .fg-picker-drawer {
    width: 100%;
    height: 88%;
    border-left: none;
    border-top: 2px solid var(--nai-gold);
    border-radius: 16px 16px 0 0;
    padding-left: var(--fg-safe-left, 0px);
    padding-right: var(--fg-safe-right, 0px);
    padding-bottom: var(--fg-safe-bottom, 0px);
    box-sizing: border-box;
  }
}
.fg-egg-tile-snip {
  font-size: 10.5px;
  line-height: 1.38;
  color: var(--nai-muted);
  background: var(--nai-card);
  padding: 5px 6px;
  border-radius: 6px;
  margin: 5px 6px 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
/* ===== v5.1.0 视觉降噪：全屏只留 Generate 为亮粉主按钮，其余辅助按钮改柔和描边 ===== */
.fg-nai .fg-nb.gold {
  background: var(--nai-pin-bg) !important;
  color: var(--nai-pin-tx) !important;
  border-color: var(--nai-border-hi) !important;
  box-shadow: none !important;
}
.fg-nai-topbar {
  flex-wrap: nowrap !important;
  padding: 5px 8px !important;
  gap: 6px !important;
}
.fg-nai-topbar-l, .fg-nai-topbar-r {
  flex-wrap: nowrap !important;
  gap: 4px !important;
  min-width: 0;
}
.fg-compact-row {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: nowrap;
  padding: 6px 2px;
  border-bottom: 1px solid var(--nai-border);
}
.fg-compact-row-scroll {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1 1 auto;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
  flex-wrap: nowrap;
}
.fg-compact-row-scroll::-webkit-scrollbar { display: none; }
.fg-prompt-stage {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 260px;
}
.fg-ac-stretch {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 220px;
}
.fg-ac-stretch .fg-prompt-hero {
  flex: 1 1 auto !important;
  height: 100% !important;
  min-height: 220px !important;
}
.fg-prompt-foot-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 4px 2px 0;
  font-size: 11px;
  color: var(--nai-muted);
  flex-shrink: 0;
}
/* ===== 词典采用与「作品」页同款精致卡片网格 UI ===== */
.fg-dict-cats {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  flex-wrap: nowrap;
  padding: 2px 1px 4px;
  scrollbar-width: none;
}
.fg-dict-cats::-webkit-scrollbar { display: none; }
.fg-dict-cat {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: 0 0 auto;
  padding: 6px 10px;
  border-radius: 9px;
  border: 1px solid var(--nai-border);
  background: var(--nai-surface);
  color: var(--nai-text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color .14s, background .14s, color .14s;
}
.fg-dict-cat .fg-dc-cnt {
  font-size: 10.5px;
  opacity: .65;
  font-variant-numeric: tabular-nums;
}
.fg-dict-cat.active {
  background: var(--nai-accent, #ec4899);
  border-color: var(--nai-accent, #ec4899);
  color: #fff;
}
.fg-dict-cat.active .fg-dc-cnt { opacity: .9; }
.fg-dict-cats-wrap {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 100%;
}
.fg-dict-focus-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 9px;
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
}
.fg-dict-focus-lbl {
  font-size: 11.5px;
  color: var(--nai-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.fg-dict-cat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
  width: 100%;
}
@media (min-width: 900px) {
  .fg-dict-cat-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 5px;
  }
}
.fg-dict-cat-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  padding: 5px 3px;
  border-radius: 8px;
  border: 1px solid var(--nai-border);
  background: var(--nai-surface);
  color: var(--nai-text);
  cursor: pointer;
  min-width: 0;
  transition: border-color .12s, background .12s, color .12s;
}
.fg-dict-cat-cell:hover {
  border-color: var(--nai-accent, #ec4899);
  background: var(--nai-pin-bg);
}
.fg-dict-cat-cell.active {
  background: var(--nai-accent, #ec4899);
  border-color: var(--nai-accent, #ec4899);
  color: #fff;
}
.fg-dict-cat-cell .fg-dc-lbl {
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.fg-dict-cat-cell .fg-dc-cnt {
  font-size: 9.5px;
  opacity: .68;
  font-variant-numeric: tabular-nums;
}
.fg-dict-cat-cell.active .fg-dc-cnt { opacity: .92; }
.fg-dict-subbar {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  padding: 5px 6px;
  border-radius: 8px;
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
  width: 100%;
}
.fg-dict-subbar::-webkit-scrollbar { display: none; }
.fg-dict-subchip {
  flex: 0 0 auto;
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid var(--nai-border);
  background: var(--nai-input);
  color: var(--nai-text);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color .12s, background .12s, color .12s;
}
.fg-dict-subchip.active {
  background: var(--nai-pin-bg);
  border-color: var(--nai-gold);
  color: var(--nai-pin-tx);
}
.fg-dict-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
}
@media (min-width: 900px) {
  .fg-dict-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; }
}
.fg-dict-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 4px;
  padding: 9px 11px;
  border-radius: 10px;
  border: 1px solid var(--nai-border);
  background: var(--nai-surface);
  color: var(--nai-text);
  text-align: left;
  cursor: pointer;
  min-width: 0;
  transition: border-color .14s ease, background .14s ease, transform .12s ease;
}
.fg-dict-card:hover {
  border-color: var(--nai-accent, #ec4899);
  transform: translateY(-1px);
}
.fg-dict-card.sel {
  background: var(--nai-pin-bg);
  border-color: var(--nai-accent, #ec4899);
  box-shadow: inset 3px 0 0 var(--nai-accent, #ec4899);
}
.fg-dict-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}
.fg-dict-zh {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--nai-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.fg-dict-card.sel .fg-dict-zh { color: var(--nai-pin-tx); }
.fg-dict-mark {
  font-size: 11px;
  font-weight: 800;
  color: var(--nai-muted);
  flex-shrink: 0;
}
.fg-dict-card.sel .fg-dict-mark { color: var(--nai-accent, #ec4899); }
.fg-dict-en {
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: var(--nai-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fg-dict-pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 0 4px;
  width: 100%;
}
/* ===== 双端适配：法典同款全宽词条对照弹层（电脑居中弹窗 / 手机底部抽屉，绝不撑变形双列网格） ===== */
.fg-egg-ruby-mask {
  position: absolute;
  inset: 0;
  z-index: 45;
  background: rgba(15, 18, 28, .48);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.fg-egg-ruby-sheet {
  width: min(640px, 94%);
  max-height: 82%;
  background: var(--nai-surface);
  border: 1px solid var(--nai-border);
  border-radius: 14px;
  box-shadow: 0 18px 46px rgba(0, 0, 0, .28);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.fg-egg-ruby-hd {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px 8px;
  border-bottom: 1px solid var(--nai-border);
  flex-shrink: 0;
}
.fg-egg-ruby-acts {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 8px 12px;
  background: var(--nai-card);
  border-bottom: 1px solid var(--nai-border);
  flex-shrink: 0;
}
.fg-egg-ruby-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.fg-ruby-box {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
  padding: 10px;
  border-radius: 10px;
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
}
.fg-ruby-tok {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 5px 8px;
  border-radius: 7px;
  border: 1px solid var(--nai-border);
  background: var(--nai-surface);
  cursor: pointer;
  max-width: 100%;
  text-align: left;
  transition: border-color .14s, background .14s;
}
.fg-ruby-tok:hover {
  border-color: var(--nai-accent, #ec4899);
  background: var(--nai-pin-bg);
}
.fg-ruby-en {
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: var(--nai-text);
  line-height: 1.3;
  word-break: break-word;
}
.fg-ruby-zh {
  font-size: 10.5px;
  color: var(--nai-muted);
  line-height: 1.25;
  user-select: none !important;
  -webkit-user-select: none !important;
}
.fg-sheet-tok {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 7px 5px 9px;
  border-radius: 8px;
  border: 1px solid var(--nai-border);
  background: var(--nai-surface);
  max-width: 100%;
  transition: border-color .14s, background .14s;
}
.fg-sheet-tok:hover {
  border-color: var(--nai-accent, #ec4899);
}
.fg-sheet-tok.neg {
  border-color: rgba(225, 29, 72, .28);
}
.fg-sheet-tok-main {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 0;
}
.fg-sheet-tok-top {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.fg-sheet-tok-x {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  border-radius: 99px;
  border: none;
  background: transparent;
  color: var(--nai-muted);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.fg-sheet-tok-x:hover {
  background: rgba(225, 29, 72, .12);
  color: #e11d48;
}
.fg-pill-pick {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  padding: 0 2px;
}
.fg-pill-pick:hover {
  color: var(--nai-accent, #ec4899);
}
.fg-pill-plus {
  font-size: 10px;
  font-weight: 800;
  color: var(--nai-accent, #ec4899);
  user-select: none;
  -webkit-user-select: none;
}
.fg-left-gen-dock {
  display: flex;
  align-items: center;
  gap: 6px;
}
.fg-dock-asp-btn {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 36px;
  padding: 0 10px;
  border-radius: 10px;
  border: 1px solid var(--nai-border);
  background: var(--nai-card);
  color: var(--nai-text);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color .14s, background .14s, color .14s;
}
.fg-dock-asp-btn:hover {
  border-color: var(--nai-accent, #ec4899);
}
.fg-dock-asp-btn.is-custom {
  border-color: var(--nai-accent, #ec4899);
  background: var(--nai-pin-bg);
  color: var(--nai-accent, #ec4899);
}
.fg-asp-sheet {
  width: min(480px, 94%);
}
.fg-asp-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.fg-asp-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 10px;
  border: 1px solid var(--nai-border);
  background: var(--nai-card);
  cursor: pointer;
  text-align: left;
  transition: border-color .14s, background .14s, transform .1s;
}
.fg-asp-card:hover {
  border-color: var(--nai-accent, #ec4899);
}
.fg-asp-card.active {
  border-color: var(--nai-accent, #ec4899);
  background: var(--nai-pin-bg);
  box-shadow: inset 3px 0 0 var(--nai-accent, #ec4899);
}
.fg-asp-card.full {
  grid-column: 1 / -1;
}
.fg-asp-frame-wrap {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.fg-asp-frame {
  border: 1.8px solid currentColor;
  border-radius: 3px;
  background: rgba(236, 72, 153, .08);
  color: var(--nai-muted);
}
.fg-asp-card.active .fg-asp-frame {
  color: var(--nai-accent, #ec4899);
  background: rgba(236, 72, 153, .16);
}
.fg-asp-custom-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px dashed var(--nai-border);
  background: var(--nai-card);
}
.fg-asp-custom-row input {
  width: 72px;
  padding: 5px 7px;
  border-radius: 7px;
  border: 1px solid var(--nai-border);
  background: var(--nai-surface);
  color: var(--nai-text);
  font-size: 12px;
  font-family: ui-monospace, monospace;
  text-align: center;
}
.fg-blk-cg-wrap {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--nai-border);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.fg-blk-cg-card {
  padding: 6px 7px;
  border-radius: 7px;
  border: 1px solid var(--nai-border);
  background: var(--nai-surface);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.fg-blk-cg-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
}
@media (max-width: 899px) {
  .fg-asp-sheet {
    width: 100%;
  }
  .fg-dock-asp-btn {
    height: 34px;
    padding: 0 8px;
    font-size: 11px;
  }
}
@media (max-width: 899px) {
  .fg-egg-ruby-mask {
    align-items: flex-end;
    padding: 0;
  }
  .fg-egg-ruby-sheet {
    width: 100%;
    max-height: 80%;
    border-radius: 16px 16px 0 0;
    border-left: none;
    border-right: none;
    border-bottom: none;
  }
}
@media (max-width: 899px) {
  /* 手机端顶栏极限瘦身：外层 7 项主导航（状态/作品/服装/彩蛋/摸鱼台/设置/说明）等分一屏全显，零横滑 */
  #${MODAL_ID}.fg-mode-moyutai .fg-hd {
    padding: 6px 8px 4px !important;
  }
  #${MODAL_ID}.fg-mode-moyutai .fg-tabs {
    display: grid !important;
    grid-template-columns: repeat(7, minmax(0, 1fr)) !important;
    overflow-x: visible !important;
    padding: 3px 3px !important;
    gap: 2px !important;
  }
  #${MODAL_ID}.fg-mode-moyutai .fg-tab {
    min-width: 0 !important;
    white-space: nowrap !important;
    justify-content: center !important;
    padding: 5px 1px !important;
    font-size: 11px !important;
    gap: 2px !important;
  }
  .fg-nai-badge {
    padding: 2px 6px !important;
    font-size: 10.5px !important;
  }
  .fg-nai-badge .fg-b-full { display: none !important; }
  .fg-nai-badge .fg-b-short { display: inline !important; }
  .fg-top-style-wrap { max-width: none !important; padding: 1px 3px 1px 6px !important; }
  .fg-top-style-lbl { font-size: 10px !important; }
  .fg-top-icon-btn { padding: 0 5px !important; font-size: 11px !important; }

  /* 正面页 360px 零横滑 5 键等分 */
  .fg-pos-toolbar {
    display: block !important;
    padding-bottom: 2px !important;
  }
  .fg-pos-toolbar-l {
    display: grid !important;
    grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
    gap: 4px !important;
    overflow-x: visible !important;
    width: 100% !important;
  }
  .fg-pos-chip {
    justify-content: center !important;
    padding: 0 2px !important;
    font-size: 11px !important;
    gap: 2px !important;
    min-width: 0 !important;
  }
  .fg-studio-nav {
    display: flex !important;
    flex-wrap: nowrap !important;
    overflow-x: auto !important;
    scrollbar-width: none !important;
    gap: 2px !important;
    padding: 0 6px !important;
    -webkit-overflow-scrolling: touch;
  }
  .fg-studio-nav::-webkit-scrollbar { display: none !important; }
  .fg-studio-nav .fg-snav-btn[data-studio-page="canvas"] {
    display: inline-flex !important;
  }
  .fg-snav-btn {
    flex: 1 0 auto !important;
    min-width: 56px !important;
    font-size: 12px !important;
    padding: 8px 8px 7px !important;
    white-space: nowrap !important;
    overflow: visible !important;
    text-overflow: clip !important;
  }
  .fg-picker-drawer {
    height: 88% !important;
  }
  .fg-prompt-stage {
    flex: 1 1 auto !important;
    display: flex !important;
    flex-direction: column !important;
    min-height: 280px !important;
  }
  .fg-ac-stretch {
    flex: 1 1 auto !important;
    display: flex !important;
    flex-direction: column !important;
    min-height: 240px !important;
  }
  .fg-ac-stretch .fg-prompt-hero {
    flex: 1 1 auto !important;
    height: 100% !important;
    min-height: 240px !important;
    font-size: 13.5px !important;
    line-height: 1.6 !important;
    resize: none !important;
  }
  #fg_m_char_pos_ta {
    min-height: 190px !important;
  }
}
@media (max-width: 420px) {
  #${MODAL_ID}.fg-mode-moyutai .fg-tab svg {
    display: none !important;
  }
}
.fg-guide-box {
  padding: 9px 11px;
  border-radius: 10px;
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
  color: var(--nai-text);
  font-size: 12px;
  line-height: 1.55;
}
.fg-guide-box.is-pin {
  background: var(--nai-card-hover);
  border-color: var(--nai-border-hi);
}
.fg-guide-title {
  font-size: 12.5px;
  font-weight: 800;
  color: var(--fg-pin-tx, var(--nai-text));
  margin-bottom: 4px;
}
.fg-guide-flow {
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--nai-input);
  border: 1px dashed var(--nai-border-hi);
  font-size: 11.5px;
  word-break: break-word;
}
.fg-guide-tip {
  margin-top: 5px;
  font-size: 11px;
  color: var(--nai-muted);
}
.fg-guide-ol, .fg-guide-ul {
  margin: 4px 0 0 18px;
  padding: 0;
  font-size: 11.5px;
  line-height: 1.6;
}
.fg-egg-wbadge {
  position: absolute;
  left: 5px;
  bottom: 5px;
  z-index: 4;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--fg-pin-bg, var(--nai-card-hover));
  border: 1px solid var(--fg-pin-bd, var(--nai-border-hi));
  color: var(--fg-pin-tx, var(--nai-text));
  font-size: 9.5px;
  font-weight: 700;
  line-height: 1.3;
}
.fg-egg-wbadge.zh {
  left: auto;
  right: 5px;
  background: var(--fg-brand, #ff2e88);
  border-color: transparent;
  color: var(--fg-brand-tx, #ffffff);
}
.fg-egg-wbadge.inline {
  position: static;
  display: inline-block;
  margin-left: 4px;
  vertical-align: middle;
}

/* ===== v5.6.0 积木 2.0 极简防误触胶囊区（100% 原生粉色主题变量，360px 零横滑） ===== */
.fg-m-onboard-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  background: var(--nai-pin-bg);
  border-bottom: 1px solid var(--nai-pin-bd);
  color: var(--nai-pin-tx);
  font-size: 11.5px;
  font-weight: 700;
  flex-shrink: 0;
}
.fg-blk-v2-sec {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 7px 9px;
  border-radius: 11px;
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
  width: 100%;
  box-sizing: border-box;
}
.fg-blk-v2-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  font-weight: 800;
  color: var(--nai-text);
  flex-wrap: wrap;
}
.fg-blk-v2-hint {
  font-size: 10px;
  font-weight: 500;
  color: var(--nai-muted);
}
.fg-blk-v2-warn {
  font-size: 10px;
  font-weight: 700;
  color: #d97706;
}
#${MODAL_ID}.dark .fg-blk-v2-warn { color: #fde68a; }
.fg-blk-v2-rail {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  width: 100%;
  min-width: 0;
}
.fg-blk-pill-v2 {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  min-height: 31px;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--nai-input);
  border: 1px solid var(--nai-pin-bd);
  color: var(--nai-text);
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1.2;
  cursor: pointer;
  user-select: none;
  box-sizing: border-box;
  transition: transform .1s, border-color .14s, background .14s;
}
.fg-blk-pill-v2:hover {
  background: var(--nai-card-hover);
  border-color: var(--nai-border-hi);
}
.fg-blk-pill-v2:active { transform: scale(0.975); }
.fg-blk-pill-v2.is-off,
.fg-blk-pill-v2.is-char-off {
  opacity: 0.56;
  border-style: dashed;
}
.fg-blk-pill-v2.is-proj {
  background: var(--nai-pin-bg);
  border-color: var(--nai-pin-bd);
  color: var(--nai-pin-tx);
}
.fg-blk-pill-v2.is-nav {
  background: var(--nai-pin-bg);
  border-color: var(--nai-pin-bd);
  color: var(--nai-pin-tx);
}
.fg-blk-pill-v2.is-orphan {
  background: rgba(245, 158, 11, .12);
  border: 1px dashed rgba(245, 158, 11, .65);
  color: #b45309;
}
#${MODAL_ID}.dark .fg-blk-pill-v2.is-orphan { color: #fde68a; }
.fg-blk-pill-v2.is-dashed {
  background: transparent;
  border: 1px dashed var(--nai-border-hi);
  color: var(--nai-pin-tx);
}
.fg-blk-v2-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}
.fg-blk-v2-thumb.is-blurred { filter: blur(4px); }
.fg-blk-v2-ico { flex-shrink: 0; font-size: 12px; }
.fg-blk-v2-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 155px;
}
.fg-blk-v2-badge {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 999px;
  background: var(--nai-pin-bg);
  color: var(--nai-pin-tx);
  flex-shrink: 0;
}
.fg-blk-v2-muted {
  font-size: 9.5px;
  padding: 1px 5px;
  border-radius: 999px;
  background: var(--nai-surface);
  border: 1px solid var(--nai-border);
  color: var(--nai-muted);
  flex-shrink: 0;
}
.fg-blk-v2-dot {
  width: 12px;
  height: 12px;
  padding: 0;
  margin-left: 2px;
  border-radius: 50%;
  border: 1.5px solid var(--nai-muted);
  background: transparent;
  cursor: pointer;
  flex-shrink: 0;
}
.fg-blk-v2-dot.is-on {
  border-color: var(--nai-gold);
  background: var(--nai-gold);
  box-shadow: 0 0 0 2px var(--nai-pin-bg);
}

/* ===== v5.6.0 弹出式积木精修层（手机 Bottom Sheet / PC 居中卡，零文档流挤压） ===== */
.fg-blk-sheet-mask {
  position: absolute;
  inset: 0;
  z-index: 65;
  background: rgba(15, 18, 28, .48);
  backdrop-filter: blur(3px);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 0;
}
.fg-blk-sheet {
  width: 100%;
  max-width: 560px;
  max-height: 86%;
  display: flex;
  flex-direction: column;
  background: var(--nai-surface);
  color: var(--nai-text);
  border-top: 1.5px solid var(--nai-gold);
  border-radius: 18px 18px 0 0;
  box-shadow: 0 -10px 36px rgba(0, 0, 0, .26);
  padding: 8px 12px calc(12px + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
  overflow: hidden;
}
@media (min-width: 900px) {
  .fg-blk-sheet-mask {
    align-items: center;
    padding: 20px;
  }
  .fg-blk-sheet {
    border: 1px solid var(--nai-pin-bd);
    border-radius: 16px;
    max-height: 84%;
    padding: 12px 16px 14px;
    box-shadow: 0 20px 48px rgba(0, 0, 0, .28);
  }
}
.fg-blk-sheet-handle {
  width: 36px;
  height: 4px;
  border-radius: 999px;
  background: var(--nai-border);
  margin: 0 auto 8px;
  flex-shrink: 0;
}
.fg-blk-sheet-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--nai-border);
  flex-shrink: 0;
}
.fg-blk-sheet-hd-l {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 auto;
  min-width: 0;
}
.fg-blk-sheet-hd-r {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}
.fg-blk-sheet-thumb {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  object-fit: cover;
  cursor: zoom-in;
  border: 1px solid var(--nai-pin-bd);
  flex-shrink: 0;
}
.fg-blk-sheet-thumb.is-blurred { filter: blur(6px); }
.fg-blk-sheet-ico { font-size: 16px; flex-shrink: 0; }
.fg-blk-sheet-ttl {
  font-size: 13.5px;
  font-weight: 800;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fg-blk-sheet-title-inp {
  flex: 1 1 auto;
  min-width: 0;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--nai-text);
  font-size: 13.5px;
  font-weight: 800;
  padding: 3px 6px;
  outline: none;
}
.fg-blk-sheet-title-inp:focus {
  background: var(--nai-input);
  border-color: var(--nai-border-hi);
}
.fg-blk-sheet-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  padding: 10px 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.fg-blk-sheet-orphan-tip {
  padding: 7px 9px;
  border-radius: 9px;
  background: rgba(245, 158, 11, .12);
  border: 1px dashed rgba(245, 158, 11, .55);
  color: #b45309;
  font-size: 11px;
  font-weight: 600;
}
#${MODAL_ID}.dark .fg-blk-sheet-orphan-tip { color: #fde68a; }
.fg-blk-sheet-sec {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.fg-blk-sheet-lbl {
  font-size: 11px;
  font-weight: 700;
  color: var(--nai-muted);
}
.fg-blk-sheet-pills,
.fg-blk-sheet-wrow,
.fg-blk-sheet-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: center;
}
.fg-blk-sheet-wstep {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
}
.fg-sh-pill {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--nai-border);
  background: var(--nai-input);
  color: var(--nai-text);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.fg-sh-pill.active {
  background: var(--nai-gold);
  border-color: var(--nai-gold);
  color: var(--nai-gold-text);
  font-weight: 800;
}
.fg-blk-sheet-ft {
  padding-top: 8px;
  border-top: 1px solid var(--nai-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}

/* ===== v5.6.0 中英词典 c/d 来源筛选与微徽标（360px 零横滑） ===== */
.fg-dict-src-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
  width: 100%;
}
.fg-dict-src-pill {
  padding: 5px 4px;
  border-radius: 999px;
  border: 1px solid var(--nai-border);
  background: var(--nai-input);
  color: var(--nai-muted);
  font-size: 11px;
  font-weight: 700;
  text-align: center;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fg-dict-src-pill.active {
  background: var(--nai-gold);
  border-color: var(--nai-gold);
  color: var(--nai-gold-text);
}
.fg-dict-top-r {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.fg-dict-src-badge {
  font-size: 9.5px;
  font-weight: 700;
  padding: 0 5px;
  border-radius: 999px;
  line-height: 1.45;
  flex-shrink: 0;
}
.fg-dict-src-badge.is-c {
  background: var(--nai-pin-bg);
  border: 1px solid var(--nai-pin-bd);
  color: var(--nai-pin-tx);
}
.fg-dict-src-badge.is-d {
  background: var(--nai-surface);
  border: 1px solid var(--nai-border);
  color: var(--nai-muted);
}
.fg-dict-upgrade-tip {
  padding: 16px 12px;
  border-radius: 11px;
  background: var(--nai-card);
  border: 1px dashed var(--nai-pin-bd);
  color: var(--nai-muted);
  font-size: 11.5px;
  line-height: 1.55;
  text-align: center;
}
`;
    topDoc.head.appendChild(st);
  }
