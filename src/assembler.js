/**
 * 同人图鉴 · 零依赖模块化装配器 (src/assembler.js)
 * - 统一维护模块加载清单与内联资源（独立 Web Worker 源码 + 独立主样式表 CSS）。
 * - 同时供 src/fanwork-atlas.js（Node 单测实时动态加载）与 scripts/build.mjs（生产单文件构建）调用。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC_ROOT = __dirname;

const BUNDLE_HEADER = [
  '/**',
  ' * 同人图鉴十万级全库 · 绿灯动态联动脚本（酒馆助手 + 智绘姬 st-chatu8 / 柏宝绘 / 彩蛋库）',
  ' * 兼容：标准 SillyTavern (1.13.0+) 与 TT酒馆 (TauriTavern 桌面/Android/iOS)',
  ' * 说明：本单文件由 fanwork-atlas-script 模块化源码自动构建生成，保持零外部运行时依赖。',
  ' */',
  '',
  '(() => {',
  "  'use strict';",
  '',
].join('\n');

const BUNDLE_FOOTER = '})();\n';

const WORKER_REL_PATH = 'worker/scan-worker.js';
const STYLES_REL_PATH = 'ui/styles.css';
const UI_STYLES = [STYLES_REL_PATH, 'ui/interface.css', 'ui/appearance.css'];
// 同一提交在 Windows 与 Linux 下必须生成相同的发布摘要。
const readSource = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const readUiStyles = (dir) => UI_STYLES.map(file => readSource(path.join(dir, file))).join('\n');

const MODULE_MANIFEST = [
  // 1. 核心配置、共享状态、作用域简称、分类法、文本清洗、索引与扫描引擎
  'core/config.js',
  'core/state.js',
  'core/scope-aliases.js',
  'core/taxonomy.js',
  'core/text-cleaner.js',
  'core/prompt-edit.js',
  'core/indexer.js',
  'core/pack-merge.js',
  'core/scanner.js',

  // 2. Web Worker 生命周期与异步检索/扫描通信桥（内联 worker/scan-worker.js）
  'worker/worker-bridge.js',

  // 3. IndexedDB 冷热分片读写、sharded-v1 云端差分同步与本地导入导出
  'storage/idb.js',
  'storage/cloud-sync.js',
  'storage/pack-io.js',

  // 4. 现代双主题皮肤、样式注入（内联 ui/styles.css）、悬浮球、主弹窗与抽屉列表
  'ui/theme.js',
  'ui/updates.js',
  'ui/interface.js',
  'ui/float-ball.js',
  'ui/modal-mount.js',
  'ui/works-chars-drawer.js',
  'ui/panel-status.js',

  // 5. 独立生图彩蛋引擎、共享中文展示词典、树形目录图片墙 UI 与摸鱼台仿 NAI 积木画室
  'eggs/egg-storage.js',
  'eggs/egg-engine.js',
  'eggs/tag-zh-dict.js',
  'eggs/egg-ui.js',
  'eggs/moyutai-engine.js',
  'eggs/moyutai-style.js',
  'eggs/moyutai.js',

  // 6. 酒馆世界书写入、智绘姬/DNA 联动、智绘姬双语对照、柏宝绘只读自检、主同步流与扩展总线 API
  'integrations/tavern-worldbook.js',
  'integrations/chatu8.js',
  'integrations/chatu8-bilingual.js',
  'integrations/baibai.js',
  'integrations/sync-controller.js',
  'integrations/public-api.js',

  // 7. 实例生命周期、CommonJS 测试导出与浏览器启动入口
  'entry/bootstrap.js',
];

function validateAllModules(srcDir = SRC_ROOT) {
  const workerPath = path.join(srcDir, WORKER_REL_PATH);
  const workerCode = fs.readFileSync(workerPath, 'utf8');
  new vm.Script(workerCode, { filename: WORKER_REL_PATH });

  const stylesCss = readUiStyles(srcDir);
  for (const token of ['__FLOAT_ID__', '__TOAST_ID__', '__BACKDROP_ID__', '__MODAL_ID__']) {
    if (!stylesCss.includes(token)) {
      throw new Error(`样式表 ${STYLES_REL_PATH} 缺少挂载节点占位符: ${token}`);
    }
  }

  for (const rel of MODULE_MANIFEST) {
    const full = path.join(srcDir, rel);
    const raw = fs.readFileSync(full, 'utf8');
    new vm.Script(raw, { filename: rel });
  }

  return {
    moduleCount: MODULE_MANIFEST.length,
    workerBytes: Buffer.byteLength(workerCode, 'utf8'),
    stylesBytes: Buffer.byteLength(stylesCss, 'utf8'),
  };
}

function assembleAtlasSource(srcDir = SRC_ROOT) {
  const workerCode = readSource(path.join(srcDir, WORKER_REL_PATH));
  const stylesCss = readUiStyles(srcDir);

  const chunks = [BUNDLE_HEADER];
  for (const rel of MODULE_MANIFEST) {
    let part = readSource(path.join(srcDir, rel));
    if (part.includes('__INJECTED_SCAN_WORKER_SRC__')) {
      // 使用函数回调避免 worker 源码中的 $& 等正则替换符被 String.prototype.replace 误解析
      part = part.replace('__INJECTED_SCAN_WORKER_SRC__', () => JSON.stringify(workerCode));
    }
    if (part.includes('__INJECTED_STYLES_CSS__')) {
      part = part.replace('__INJECTED_STYLES_CSS__', () => JSON.stringify(stylesCss));
    }
    chunks.push(part);
  }
  chunks.push(BUNDLE_FOOTER);

  const assembled = chunks.join('\n');
  if (assembled.includes('__INJECTED_SCAN_WORKER_SRC__') || assembled.includes('__INJECTED_STYLES_CSS__')) {
    throw new Error('构建产物仍残留未替换的 __INJECTED_* 占位符');
  }

  new vm.Script(assembled, { filename: 'fanwork-atlas.bundle.js' });
  return assembled;
}

module.exports = {
  SRC_ROOT,
  WORKER_REL_PATH,
  STYLES_REL_PATH,
  MODULE_MANIFEST,
  validateAllModules,
  assembleAtlasSource,
};
