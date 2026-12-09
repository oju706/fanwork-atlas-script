  // ==================== 🎨 摸鱼台仿 NovelAI 官网暗夜靛蓝 + 手机 App 双端沉浸样式 (eggs/moyutai-style.js) ====================
  function ensureMoyutaiStyles() {
    if (topDoc.getElementById('fg-moyutai-styles-v2')) return;
    const oldV1 = topDoc.getElementById('fg-moyutai-styles');
    if (oldV1) oldV1.remove();
    const st = topDoc.createElement('style');
    st.id = 'fg-moyutai-styles-v2';
    st.textContent = `
/* ===== 切入摸鱼台时自动扩张为全屏沉浸画室 ===== */
#${MODAL_ID}.fg-mode-moyutai {
  width: min(96vw, 1780px) !important;
  max-width: 96vw !important;
  height: 94vh !important;
  max-height: 94vh !important;
  background: #0e1022 !important;
  border-color: #2b2f52 !important;
  box-shadow: 0 24px 64px rgba(0, 0, 0, .65) !important;
}
#${MODAL_ID}.fg-mode-moyutai .fg-hd {
  padding: 6px 12px 0 !important;
  background: #13152c !important;
  border-bottom: 1px solid #262a4a !important;
}
#${MODAL_ID}.fg-mode-moyutai .fg-hd-top {
  margin-bottom: 4px !important;
}
#${MODAL_ID}.fg-mode-moyutai .fg-brand-mark {
  width: 24px !important; height: 24px !important;
}
#${MODAL_ID}.fg-mode-moyutai .fg-title { font-size: 13px !important; color: #f5f3c2 !important; }
#${MODAL_ID}.fg-mode-moyutai .fg-subtitle { display: none !important; }
#${MODAL_ID}.fg-mode-moyutai .fg-tabs { gap: 4px !important; }
#${MODAL_ID}.fg-mode-moyutai .fg-tab { padding: 5px 9px !important; font-size: 11.5px !important; }
#${MODAL_ID}.fg-mode-moyutai .fg-body {
  padding: 0 !important;
  overflow: hidden !important;
  display: flex !important;
  flex-direction: column !important;
  flex: 1 1 auto !important;
  min-height: 0 !important;
  background: #0e1022 !important;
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

/* ===== 仿 NovelAI 官网基础色系变量 ===== */
.fg-nai {
  --nai-bg: #0e1022;
  --nai-surface: #13152c;
  --nai-card: #191c38;
  --nai-card-hover: #21254a;
  --nai-input: #0b0d1b;
  --nai-border: #2a2e54;
  --nai-border-hi: #484f86;
  --nai-text: #eef0ff;
  --nai-muted: #9399c4;
  --nai-gold: #f5f3c2;
  --nai-gold-hover: #fffde0;
  --nai-gold-text: #13152c;
  --nai-accent: #818cf8;
  --nai-green: #4ade80;
  --nai-pink: #f472b6;
  --nai-cyan: #38bdf8;
  --nai-red: #fb7185;
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  background: var(--nai-bg);
  color: var(--nai-text);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 12.5px;
  position: relative;
  overflow: hidden;
}
.fg-nai * { box-sizing: border-box; }

/* ===== 顶栏：紧凑状态与折叠控制 ===== */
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
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  background: rgba(129, 140, 248, .14);
  border: 1px solid rgba(129, 140, 248, .3);
  color: #c7d2fe;
}
.fg-nai-badge.ok { background: rgba(74, 222, 128, .12); border-color: rgba(74, 222, 128, .35); color: #86efac; }
.fg-nai-badge.warn { background: rgba(251, 191, 36, .14); border-color: rgba(251, 191, 36, .4); color: #fde68a; }
.fg-nai-badge.err { background: rgba(251, 113, 133, .14); border-color: rgba(251, 113, 133, .4); color: #fda4af; }
.fg-nai-badge.cross { background: rgba(56, 189, 248, .15); border-color: rgba(56, 189, 248, .45); color: #7dd3fc; }

/* 通用精简按钮 */
.fg-nb {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 5px;
  border: 1px solid var(--nai-border);
  background: var(--nai-card);
  color: var(--nai-text);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background .12s, border-color .12s, transform .08s;
  white-space: nowrap;
}
.fg-nb:hover { background: var(--nai-card-hover); border-color: var(--nai-border-hi); }
.fg-nb:active { transform: translateY(0.5px); }
.fg-nb.active {
  background: rgba(245, 243, 194, .16);
  border-color: var(--nai-gold);
  color: var(--nai-gold);
}
.fg-nb.sm { padding: 2px 6px; font-size: 11px; }
.fg-nb.xs { padding: 1px 5px; font-size: 10.5px; }
.fg-nb.danger { border-color: rgba(251, 113, 133, .4); color: #fda4af; }
.fg-nb.danger:hover { background: rgba(251, 113, 133, .18); }
.fg-nb.gold {
  background: var(--nai-gold);
  border-color: var(--nai-gold);
  color: var(--nai-gold-text);
  font-weight: 800;
}
.fg-nb.gold:hover { background: var(--nai-gold-hover); }
.fg-nb.gold:disabled { opacity: .55; cursor: not-allowed; }

/* 仿 NAI 官网标志性暖鹅黄主生成按钮 */
.fg-nai-gen-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 9px 22px;
  border-radius: 6px;
  border: 1px solid #fff8b8;
  background: linear-gradient(180deg, #faf8ce 0%, #f1edae 100%);
  color: #13152c;
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.4px;
  cursor: pointer;
  box-shadow: 0 2px 14px rgba(245, 243, 194, .22);
  transition: filter .14s, transform .1s;
  white-space: nowrap;
}
.fg-nai-gen-btn:hover { filter: brightness(1.06); }
.fg-nai-gen-btn:active { transform: scale(0.985); }
.fg-nai-gen-btn:disabled { opacity: .6; cursor: wait; }

/* ===== 电脑端三栏工作区 ===== */
.fg-nai-shell {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}
.fg-nai-col-left {
  width: 390px;
  min-width: 320px;
  max-width: 440px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: var(--nai-surface);
  border-right: 1px solid var(--nai-border);
  overflow-y: auto;
  padding: 10px;
  gap: 10px;
}
.fg-nai-col-left.collapsed { display: none; }

.fg-nai-col-center {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: radial-gradient(circle at 50% 35%, #171a36 0%, #0d0f20 75%);
  overflow: hidden;
}

.fg-nai-col-right {
  width: 370px;
  min-width: 310px;
  max-width: 430px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: var(--nai-surface);
  border-left: 1px solid var(--nai-border);
  overflow: hidden;
}
.fg-nai-col-right.collapsed { display: none; }

/* ===== 面板区块卡片 ===== */
.fg-nai-sec {
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
  border-radius: 7px;
  padding: 9px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.fg-nai-sec-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.fg-nai-sec-title {
  font-size: 12px;
  font-weight: 700;
  color: #f5f3c2;
  display: flex;
  align-items: center;
  gap: 5px;
}

/* 输入框 & 下拉框 */
.fg-nai-inp, .fg-nai-ta, .fg-nai-sel {
  width: 100%;
  background: var(--nai-input);
  color: var(--nai-text);
  border: 1px solid var(--nai-border);
  border-radius: 5px;
  padding: 6px 8px;
  font-size: 12px;
  outline: none;
  transition: border-color .12s;
}
.fg-nai-inp:focus, .fg-nai-ta:focus, .fg-nai-sel:focus {
  border-color: var(--nai-gold);
}
.fg-nai-ta {
  resize: vertical;
  min-height: 54px;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  line-height: 1.45;
}

/* ===== W.O.F 风格积木卡片 ===== */
.fg-blk-list { display: flex; flex-direction: column; gap: 7px; }
.fg-blk {
  background: #141730;
  border: 1px solid var(--nai-border);
  border-left: 3px solid var(--blk-accent, #818cf8);
  border-radius: 6px;
  padding: 7px 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: opacity .15s, border-color .15s;
}
.fg-blk.disabled { opacity: 0.45; border-style: dashed; }
.fg-blk.modified { box-shadow: inset 0 0 0 1px rgba(245, 243, 194, .28); }
.fg-blk-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  flex-wrap: wrap;
}
.fg-blk-title-wrap {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 1;
}
.fg-blk-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--nai-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fg-blk-mod-tag {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 3px;
  background: rgba(245, 243, 194, .18);
  color: var(--nai-gold);
  border: 1px solid rgba(245, 243, 194, .4);
  flex-shrink: 0;
}
.fg-blk-ops {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-wrap: wrap;
}
.fg-blk-w-pill {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--nai-gold);
  padding: 1px 4px;
  min-width: 34px;
  text-align: center;
}

/* ===== 词典中英对照彩色胶囊（严格仅 UI 展示） ===== */
.fg-pills-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}
.fg-pill {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 4px;
  background: rgba(129, 140, 248, .13);
  border: 1px solid rgba(129, 140, 248, .28);
  color: #e2e8f0;
  font-size: 11px;
  line-height: 1.3;
  max-width: 100%;
}
.fg-pill.clickable { cursor: pointer; }
.fg-pill.clickable:hover { background: rgba(129, 140, 248, .26); border-color: var(--nai-accent); }
.fg-pill.neg { background: rgba(251, 113, 133, .12); border-color: rgba(251, 113, 133, .32); color: #fecdd3; }
.fg-pill.style { background: rgba(74, 222, 128, .12); border-color: rgba(74, 222, 128, .3); color: #bbf7d0; }
.fg-pill.end { background: rgba(56, 189, 248, .12); border-color: rgba(56, 189, 248, .3); color: #bae6fd; }
.fg-pill-zh { font-weight: 700; color: #f8fafc; }
.fg-pill-en { font-size: 10px; color: var(--nai-muted); font-family: ui-monospace, monospace; }
.fg-pill-w { font-size: 10px; color: var(--nai-gold); font-weight: 800; }
.fg-pill-x {
  margin-left: 2px;
  color: #fda4af;
  font-weight: 700;
  cursor: pointer;
  padding: 0 2px;
}
.fg-pill-x:hover { color: #fff; }

/* ===== NAI 原味分角色卡 + 5x5 九宫格站位 ===== */
.fg-char-card {
  background: #141730;
  border: 1px solid rgba(167, 139, 250, .35);
  border-left: 3px solid #a78bfa;
  border-radius: 6px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.fg-char-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.fg-grid-5x5 {
  display: grid;
  grid-template-columns: repeat(5, 18px);
  grid-template-rows: repeat(5, 18px);
  gap: 2px;
  padding: 3px;
  background: var(--nai-input);
  border: 1px solid var(--nai-border);
  border-radius: 5px;
  width: fit-content;
}
.fg-grid-cell {
  width: 18px;
  height: 18px;
  border-radius: 3px;
  border: 1px solid #2b2f52;
  background: #171a34;
  cursor: pointer;
  padding: 0;
}
.fg-grid-cell:hover { border-color: var(--nai-gold); }
.fg-grid-cell.active { background: var(--nai-gold); border-color: #fff; }

/* ===== 中央超大画布区 ===== */
.fg-stage-wrap {
  flex: 1 1 auto;
  min-height: 0;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px 14px;
  overflow: hidden;
}
.fg-stage-img-box {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}
.fg-stage-img {
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
  border-radius: 6px;
  box-shadow: 0 12px 36px rgba(0, 0, 0, .55);
  cursor: zoom-in;
  transition: filter .2s;
}
.fg-stage-img.blurred { filter: blur(18px); }
.fg-stage-empty {
  text-align: center;
  color: var(--nai-muted);
  max-width: 380px;
  padding: 24px;
  border: 1px dashed var(--nai-border);
  border-radius: 10px;
  background: rgba(19, 21, 44, .55);
}
.fg-stage-float-bar {
  position: absolute;
  top: 10px;
  right: 12px;
  display: flex;
  gap: 5px;
  z-index: 4;
  background: rgba(14, 16, 34, .78);
  backdrop-filter: blur(8px);
  padding: 4px 6px;
  border-radius: 6px;
  border: 1px solid var(--nai-border);
}
.fg-stage-loading {
  position: absolute;
  inset: 0;
  background: rgba(14, 16, 34, .74);
  backdrop-filter: blur(4px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  z-index: 6;
  color: var(--nai-gold);
  font-weight: 700;
}
.fg-spinner {
  width: 34px;
  height: 34px;
  border: 3px solid rgba(245, 243, 194, .22);
  border-top-color: var(--nai-gold);
  border-radius: 50%;
  animation: fgNaiSpin .8s linear infinite;
}
@keyframes fgNaiSpin { to { transform: rotate(360deg); } }

/* 历史胶片条 */
.fg-filmstrip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background: rgba(19, 21, 44, .85);
  border-top: 1px solid var(--nai-border);
  overflow-x: auto;
  flex-shrink: 0;
  min-height: 58px;
}
.fg-film-item {
  width: 44px;
  height: 44px;
  border-radius: 4px;
  overflow: hidden;
  border: 2px solid transparent;
  cursor: pointer;
  flex-shrink: 0;
  background: #0b0d1b;
  padding: 0;
}
.fg-film-item.active { border-color: var(--nai-gold); box-shadow: 0 0 8px rgba(245, 243, 194, .4); }
.fg-film-item img { width: 100%; height: 100%; object-fit: cover; display: block; }

/* 实时发包透视镜 */
.fg-inspector {
  background: #111328;
  border-top: 1px solid var(--nai-border);
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
}
.fg-inspector-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 12px;
  background: #151833;
  flex-wrap: wrap;
}
.fg-inspector-body {
  max-height: 155px;
  overflow-y: auto;
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.fg-inspector-body.collapsed { display: none; }
.fg-insp-seg {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 5px 7px;
  border-radius: 5px;
  background: rgba(11, 13, 27, .75);
  border-left: 3px solid #818cf8;
}
.fg-insp-seg.front { border-left-color: #4ade80; }
.fg-insp-seg.main { border-left-color: #818cf8; }
.fg-insp-seg.char { border-left-color: #c084fc; }
.fg-insp-seg.end { border-left-color: #38bdf8; }
.fg-insp-seg.neg { border-left-color: #fb7185; }
.fg-insp-seg-lbl {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--nai-muted);
  display: flex;
  justify-content: space-between;
  gap: 6px;
}
.fg-insp-raw {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  color: #cbd5e1;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.4;
}

/* 中栏底部 NAI 招牌控制条 */
.fg-gen-dock {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: var(--nai-surface);
  border-top: 1px solid var(--nai-border);
  flex-shrink: 0;
  flex-wrap: wrap;
}
.fg-aspect-group {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

/* ===== 右栏 6 合 1 抽屉 ===== */
.fg-right-tabs {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 3px;
  padding: 6px 8px;
  background: #101227;
  border-bottom: 1px solid var(--nai-border);
  flex-shrink: 0;
}
.fg-right-tab {
  padding: 5px 2px;
  border-radius: 5px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--nai-muted);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  text-align: center;
  white-space: nowrap;
}
.fg-right-tab:hover { color: var(--nai-text); background: var(--nai-card); }
.fg-right-tab.active {
  color: var(--nai-gold);
  background: rgba(245, 243, 194, .12);
  border-color: rgba(245, 243, 194, .38);
}
.fg-right-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 9px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* 彩蛋视觉大图墙（保留用户喜欢的卡片流） */
.fg-egg-wall {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.fg-egg-tile {
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
  border-radius: 7px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  transition: border-color .14s, transform .12s;
  text-align: left;
  padding: 0;
  color: var(--nai-text);
}
.fg-egg-tile:hover { border-color: var(--nai-gold); transform: translateY(-1px); }
.fg-egg-tile-img {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  background: #0b0d1b;
  display: block;
}
.fg-egg-tile-noimg {
  width: 100%;
  aspect-ratio: 4 / 3;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #12152d;
  color: var(--nai-muted);
  font-size: 11px;
  padding: 8px;
  text-align: center;
}
.fg-egg-tile-meta {
  padding: 5px 7px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.fg-egg-tile-t {
  font-size: 11.5px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fg-egg-tile-s {
  font-size: 10px;
  color: var(--nai-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 可视化画风卡（仅读取用户自己智绘姬预设 + 本地封面） */
.fg-style-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.fg-style-card {
  background: var(--nai-card);
  border: 1px solid var(--nai-border);
  border-radius: 7px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.fg-style-card.active { border-color: var(--nai-gold); box-shadow: 0 0 0 1px rgba(245, 243, 194, .35); }
.fg-style-cover {
  width: 100%;
  aspect-ratio: 4 / 3;
  background: linear-gradient(135deg, #1b1f40 0%, #111329 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  overflow: hidden;
}
.fg-style-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
.fg-style-cover-ph { font-size: 11px; color: var(--nai-muted); padding: 8px; text-align: center; }
.fg-style-card-body { padding: 6px 7px; display: flex; flex-direction: column; gap: 5px; }

/* 配置中心表单网格 */
.fg-cfg-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.fg-cfg-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.fg-cfg-field label {
  font-size: 10.5px;
  color: var(--nai-muted);
  font-weight: 600;
}
.fg-cfg-field.full { grid-column: 1 / -1; }

/* 中英文词典自动补全浮层 */
.fg-ac-wrap { position: relative; }
.fg-ac-menu {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 2px);
  max-height: 220px;
  overflow-y: auto;
  background: #141731;
  border: 1px solid var(--nai-gold);
  border-radius: 6px;
  box-shadow: 0 12px 30px rgba(0, 0, 0, .6);
  z-index: 30;
  display: none;
  flex-direction: column;
}
.fg-ac-menu.open { display: flex; }
.fg-ac-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 9px;
  border: none;
  background: transparent;
  color: var(--nai-text);
  font-size: 11.5px;
  cursor: pointer;
  text-align: left;
  border-bottom: 1px solid rgba(42, 46, 84, .5);
}
.fg-ac-item:hover { background: rgba(245, 243, 194, .14); }
.fg-ac-zh { font-weight: 700; color: #f5f3c2; }
.fg-ac-en { font-family: ui-monospace, monospace; font-size: 11px; color: #cbd5e1; }
.fg-ac-cat { font-size: 10px; color: var(--nai-muted); flex-shrink: 0; }

/* ===== 全屏无边框缩放灯箱 (Lightbox) ===== */
.fg-lightbox {
  position: fixed;
  inset: 0;
  z-index: 2147483640;
  background: rgba(6, 7, 16, .94);
  backdrop-filter: blur(8px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.fg-lightbox-stage {
  flex: 1 1 auto;
  width: 100%;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: auto;
  padding: 16px;
}
.fg-lightbox-img {
  max-width: 96vw;
  max-height: 84vh;
  object-fit: contain;
  border-radius: 4px;
  box-shadow: 0 18px 50px rgba(0, 0, 0, .75);
  transition: transform .15s ease;
  transform-origin: center center;
}
.fg-lightbox-bar {
  width: 100%;
  padding: 10px 16px;
  background: rgba(19, 21, 44, .92);
  border-top: 1px solid #2a2e54;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* ===== 手机端独立 App 导航栏（桌面隐藏） ===== */
.fg-mobile-nav { display: none; }

/* ===== 📱 手机竖屏专属独立布局（< 900px，不硬挤三栏） ===== */
@media (max-width: 899px) {
  #${MODAL_ID}.fg-mode-moyutai {
    width: 100vw !important;
    max-width: 100vw !important;
    height: 100dvh !important;
    max-height: 100dvh !important;
    border-radius: 0 !important;
    border: none !important;
  }
  .fg-nai-topbar {
    padding: 5px 8px;
    gap: 4px;
  }
  .fg-desktop-only { display: none !important; }
  .fg-nai-shell {
    position: relative;
    flex-direction: column;
  }
  .fg-nai-col-left,
  .fg-nai-col-center,
  .fg-nai-col-right {
    display: none !important;
    width: 100% !important;
    max-width: 100% !important;
    min-width: 0 !important;
    border: none !important;
    flex: 1 1 auto !important;
    min-height: 0 !important;
  }
  /* 按当前手机页签 100% 宽度独占显示 */
  .fg-nai[data-mobile-tab="canvas"] .fg-nai-col-center { display: flex !important; }
  .fg-nai[data-mobile-tab="canvas"] .fg-inspector { display: none !important; }

  .fg-nai[data-mobile-tab="blocks"] .fg-nai-col-left { display: flex !important; }

  .fg-nai[data-mobile-tab="eggs"] .fg-nai-col-right { display: flex !important; }

  .fg-nai[data-mobile-tab="config"] .fg-nai-col-right { display: flex !important; }

  .fg-nai[data-mobile-tab="inspector"] .fg-nai-col-center { display: flex !important; }
  .fg-nai[data-mobile-tab="inspector"] .fg-stage-wrap,
  .fg-nai[data-mobile-tab="inspector"] .fg-filmstrip,
  .fg-nai[data-mobile-tab="inspector"] .fg-gen-dock { display: none !important; }
  .fg-nai[data-mobile-tab="inspector"] .fg-inspector {
    flex: 1 1 auto !important;
    border-top: none !important;
  }
  .fg-nai[data-mobile-tab="inspector"] .fg-inspector-body {
    display: flex !important;
    max-height: none !important;
    flex: 1 1 auto !important;
  }

  .fg-stage-wrap { padding: 6px; }
  .fg-gen-dock { padding: 7px 8px; gap: 6px; }
  .fg-nai-gen-btn { padding: 9px 14px; font-size: 13px; flex: 1; }
  .fg-right-tabs { grid-template-columns: repeat(5, 1fr); }

  /* 手机底栏 App 导航 + 吸底暖金快捷生成 */
  .fg-mobile-nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 3px;
    padding: 5px 6px calc(5px + env(safe-area-inset-bottom, 0px));
    background: #13152c;
    border-top: 1px solid #2b2f52;
    flex-shrink: 0;
  }
  .fg-mob-tab {
    flex: 1 1 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 5px 2px;
    border-radius: 6px;
    border: 1px solid transparent;
    background: transparent;
    color: #9399c4;
    font-size: 10.5px;
    font-weight: 700;
    cursor: pointer;
  }
  .fg-mob-tab.active {
    color: #f5f3c2;
    background: rgba(245, 243, 194, .12);
    border-color: rgba(245, 243, 194, .35);
  }
  .fg-mob-gen {
    flex: 1.25 1 0;
    padding: 8px 6px;
    border-radius: 7px;
    border: 1px solid #fff8b8;
    background: linear-gradient(180deg, #faf8ce 0%, #f1edae 100%);
    color: #13152c;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
  }
  .fg-mob-gen:disabled { opacity: .55; }
}
`;
    topDoc.head.appendChild(st);
  }
