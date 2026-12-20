import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readRel(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function extractMediaBlocks(css, queryPattern) {
  const blocks = [];
  let idx = 0;
  while (idx < css.length) {
    const matchIdx = css.slice(idx).search(queryPattern);
    if (matchIdx < 0) break;
    const start = idx + matchIdx;
    const openBrace = css.indexOf('{', start);
    if (openBrace < 0) break;
    let depth = 0;
    let end = openBrace;
    for (; end < css.length; end++) {
      if (css[end] === '{') depth++;
      else if (css[end] === '}') {
        depth--;
        if (depth === 0) break;
      }
    }
    blocks.push(css.slice(start, end + 1));
    idx = end + 1;
  }
  return blocks;
}

test('安全区变量完备：四向 safe-area 与 TT 软键盘 --tt-ime-bottom 全面接入，且 <=600px 不得覆盖顶部刘海安全区', () => {
  const interfaceCss = readRel('src/ui/interface.css');
  const appearanceCss = readRel('src/ui/appearance.css');
  const stylesCss = readRel('src/ui/styles.css');
  const eggUiJs = readRel('src/eggs/egg-ui.js');
  const moyutaiStyleJs = readRel('src/eggs/moyutai.css');

  for (const v of ['--fg-safe-top:', '--fg-safe-right:', '--fg-safe-bottom:', '--fg-safe-left:', '--tt-ime-bottom']) {
    assert.ok(interfaceCss.includes(v), `interface.css 必须定义并接入 ${v}`);
  }

  // 检查 @media (max-width:600px) 中凡是修改 .fg-hd-top 的 padding，都必须保留 --fg-safe-top
  for (const [name, css] of [['interface.css', interfaceCss], ['appearance.css', appearanceCss]]) {
    const blocks = extractMediaBlocks(css, /@media\s*\(\s*max-width\s*:\s*600px\s*\)/);
    assert.ok(blocks.length > 0, `${name} 应包含 max-width:600px 媒体查询`);
    for (const blk of blocks) {
      const hdTopMatches = blk.match(/\.fg-hd-top\s*\{[^}]*\}/g) || [];
      for (const rule of hdTopMatches) {
        if (/padding\s*:/.test(rule)) {
          assert.ok(rule.includes('--fg-safe-top'), `${name} 的 600px .fg-hd-top padding 必须保留 --fg-safe-top，实际: ${rule}`);
        }
      }
    }
  }

  // 所有底部抽屉与导航均应使用安全区变量
  const bottom = extractMediaBlocks(interfaceCss, /@media\s*\(max-width:899px\)/).join('\n');
  assert.doesNotMatch(interfaceCss, /fg_nav_(?:sheet|more)/);
  assert.match(bottom, /\.fg-hd \.fg-tabs\s*\{[^}]*grid-auto-flow:\s*column[^}]*grid-auto-columns:\s*minmax\(0,\s*1fr\)[^}]*--fg-safe-bottom/);
  assert.match(bottom, /\.fg-tabs \.fg-tab\s*\{[^}]*min-height:52px/);
  assert.match(bottom, /\.fg-kb-open \.fg-hd \.fg-tabs/);
  assert.ok(/\.fg-wb-side\.sheet-open[\s\S]*?--fg-safe-bottom/.test(stylesCss));
  assert.ok(/\.fg-vs-panel[\s\S]*?--fg-safe-bottom/.test(stylesCss));
  assert.ok(/\.fg-egg-detail-sheet[\s\S]*?--fg-safe-bottom/.test(eggUiJs));
  assert.ok(/\.fg-picker-drawer[\s\S]*?--fg-safe-bottom/.test(moyutaiStyleJs));
  assert.ok(interfaceCss.includes('@media (max-width:899px) and (max-height:500px)'), '应包含横屏矮视口紧凑适配');
});

test('作品→角色页手机端排版修复：面包屑允许换行防叠字 + 角色卡触发词强制左对齐 + 屏蔽解锁按钮右对齐', () => {
  const stylesCss = readRel('src/ui/styles.css');
  const appearanceCss = readRel('src/ui/appearance.css');
  const modalMountJs = readRel('src/ui/modal-mount.js') + '\n' + readRel('src/ui/diy-editor.js');
  const drawerJs = readRel('src/ui/works-chars-drawer.js');

  assert.ok(modalMountJs.includes('class="fg-bc-left"') && modalMountJs.includes('class="fg-bc-right"'),
    'modal-mount.js 面包屑必须具备语义化容器 .fg-bc-left / .fg-bc-right');
  assert.ok(/\.fg-breadcrumb\s*\{[^}]*flex-wrap\s*:\s*wrap/.test(stylesCss),
    'styles.css .fg-breadcrumb 必须允许 flex-wrap: wrap');
  assert.ok(appearanceCss.includes('.fg-breadcrumb {flex-direction:column;align-items:stretch'),
    'appearance.css 在 <=899px 下应将面包屑分为清爽两行，防止窄屏叠字与标题消失');

  assert.ok(/\.fg-kw-line\s*\{[^}]*width\s*:\s*100%[^}]*text-align\s*:\s*left/.test(stylesCss),
    '.fg-kw-line 必须全宽且强制左对齐');
  assert.ok(/#fg_works_char_card\s+\.fg-item\.fg-char-card\s*\{[^}]*align-items\s*:\s*stretch\s*!important/.test(stylesCss),
    '.fg-item.fg-char-card 必须覆盖 .fg-item 的 align-items:center');
  assert.ok(stylesCss.includes('[data-act="unblock"]'),
    '被屏蔽角色卡的 [data-act="unblock"] 必须与 [data-act="pin"] 共享右对齐');

  assert.ok(drawerJs.includes('＋ 加入仅扫') && drawerJs.includes('✓ 已在仅扫('),
    '仅扫按钮文案应精简并把完整说明放到 title 悬浮提示');
});

test('641–899px 断点统一、抽屉层级抬升、iOS 防放大与悬浮球防穿帮门禁', () => {
  const stylesCss = readRel('src/ui/styles.css');
  const interfaceCss = readRel('src/ui/interface.css');
  const modalMountJs = readRel('src/ui/modal-mount.js') + '\n' + readRel('src/ui/diy-editor.js');
  const floatBallJs = readRel('src/ui/float-ball.js');

  // 侧栏底抽屉、彩蛋工作台、作品头部切换与形态抽屉均应在 <=899px 触发，而非遗留在 640px/767px
  const blocks899 = extractMediaBlocks(stylesCss, /@media\s*\(\s*max-width\s*:\s*899px\s*\)/).join('\n');
  for (const sel of ['.fg-workbench', '.fg-eggs-wb', '.fg-sheet-backdrop.sheet-open', '.fg-wb-side.sheet-open', '#fg_work_header', '.fg-wv-mobile', '.fg-vs-panel', '.fg-pc-only-lbl']) {
    assert.ok(blocks899.includes(sel), `styles.css <=899px 断点必须接管 ${sel}，消除 641–899px 分裂`);
  }

  // 底抽屉 z-index 高于主弹窗背景层 (2147483000)
  assert.ok(stylesCss.includes('z-index: 2147483010') && stylesCss.includes('z-index: 2147483011'),
    '侧栏 Bottom Sheet 的 z-index 必须高于主弹窗层 (2147483000)');

  // iOS 16px 防自动缩放覆盖数字输入框与 DIY 编辑器
  assert.ok(interfaceCss.includes('#fg_char_min_posts') && interfaceCss.includes('#fg_diy_overlay :is(input,textarea)'),
    'interface.css 移动端 16px 防缩放规则必须覆盖最低贴数与 DIY 编辑器输入');

  // 悬浮球打开弹窗时自动隐藏 + updatePanelUI 保留避让状态 + 返回作品不破坏桌面端 grid 双栏
  const panelStatusJs = readRel('src/ui/panel-status.js');
  assert.ok(stylesCss.includes('#__FLOAT_ID__.fg-hidden-by-modal'), 'styles.css 必须提供悬浮球避让隐藏样式');
  assert.ok(floatBallJs.includes('fg-hidden-by-modal'), 'float-ball.js 开关弹窗时必须同步显隐悬浮球');
  assert.ok(panelStatusJs.includes('fg-hidden-by-modal'), 'panel-status.js 刷新悬浮球 className 时不得冲掉 fg-hidden-by-modal');
  assert.ok(modalMountJs.includes("dirCard.style.display = showChars ? 'none' : ''"),
    'syncWorksViewMode 返回作品目录时必须清空 inline display，防止把桌面端 .fg-workbench 的 display:grid 覆盖为 block');
  assert.ok(floatBallJs.includes('vw <= 899'), 'syncViewportBox 在 <=899px 移动端不得把 maxHeight 裁成 vh - 44');
  assert.ok(modalMountJs.includes("'orientationchange'") && modalMountJs.includes("'scroll'"),
    'modal-mount.js 必须同时监听并清理 orientationchange 与 visualViewport.scroll');

  // 云端资源中心副标题允许最多 2 行折行，防止 360px 截断版本状态
  assert.ok(/\.fg-crc-stat\s*\{[^}]*-webkit-line-clamp\s*:\s*2/.test(stylesCss),
    '.fg-crc-stat 应允许最多 2 行折行展示状态信息');

  // 双端 7 级统一字号阶梯、解除 13px 下限死锁、暗色变量映射与防长串溢出
  const appearanceCss = readRel('src/ui/appearance.css');
  for (const v of ['--fg-fs-title:', '--fg-fs-kpi:', '--fg-title-size:', '--fg-fs-card:', '--fg-small:', '--fg-fs-meta:', '--fg-fs-pill:']) {
    assert.ok(appearanceCss.includes(v), `appearance.css 必须定义统一语义字号变量 ${v}`);
  }
  assert.equal(/(?:font-size|--fg-small|--fg-fs-[a-z]+)\s*:\s*max\(13px/.test(appearanceCss), false, 'appearance.css 不得再用 max(13px, ...) 锁死小字下限，确保 0.9 紧凑缩放生效');
  assert.ok(appearanceCss.includes('overflow-wrap:anywhere'), '#fg_diag_preview 必须防超长英文串撑宽容器');
  assert.ok(interfaceCss.includes('--fg-tx: var(--fg-text)') && interfaceCss.includes('--fg-sub: var(--fg-muted)'),
    'interface.css 必须映射 --fg-tx 与 --fg-sub，杜绝深色模式下回退为默认黑字');
  assert.ok(stylesCss.includes('#__MODAL_ID__.dark .fg-bb-badge.warn'), 'styles.css 必须提供 .fg-bb-badge.warn 深色模式高对比字色');
});
