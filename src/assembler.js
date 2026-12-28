/**
 * 同人图鉴 · 零依赖模块化装配器与纯安全瘦身管线 (src/assembler.js)
 * - 统一维护模块加载清单、主线程/Worker 同源扫描内核注入（core/scan-core.js）与四合一纯样式表装配。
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
  '(() => {',
  "'use strict';",
].join('\n');

const BUNDLE_FOOTER = '})();\n';

const SCAN_CORE_REL_PATH = 'core/scan-core.js';
const WORKER_REL_PATH = 'worker/scan-worker.js';
const STYLES_REL_PATH = 'ui/styles.css';
const MOYUTAI_CSS_REL_PATH = 'eggs/moyutai.css';
const NATIVE_STYLE = 'ui/native-extension.css';
const DIRECTOR_STYLE = 'director/director.css';
const SNS_STYLE = 'integrations/chatu8-sns.css';
const FOLIO_STYLE = 'integrations/chatu8-folio.css';
const DOUBLE_IMAGE_STYLE = 'integrations/chatu8-double-image.css';
const POLAROID_BACK_STYLE = 'integrations/chatu8-polaroid-back.css';
const UI_STYLES = [STYLES_REL_PATH, 'ui/interface.css', 'ui/appearance.css', MOYUTAI_CSS_REL_PATH, DIRECTOR_STYLE];

const readSource = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

function minifyCssSafe(css, tight = false) {
  let out = '';
  const n = css.length;
  let i = 0;
  let quote = '';
  let pendingSpace = false;
  while (i < n) {
    const ch = css[i];
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < n) out += css[++i];
      else if (ch === quote) quote = '';
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      if (pendingSpace) { out += ' '; pendingSpace = false; }
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === '/' && css[i + 1] === '*') {
      i += 2;
      while (i < n && !(css[i] === '*' && css[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      if (out.length > 0) pendingSpace = true;
      i++;
      continue;
    }
    if (ch === '{' || ch === '}' || ch === ';') {
      pendingSpace = false;
      if (ch === '}' && out.endsWith(';')) out = out.slice(0, -1);
      out += ch;
      i++;
      while (i < n && (css[i] === ' ' || css[i] === '\t' || css[i] === '\n' || css[i] === '\r')) i++;
      continue;
    }
    // 卡面样式只压缩声明的冒号后空白。保留引号内容、选择器及 calc 运算符两侧的空白。
    if (tight && ch === ':' && /[;{][a-z-]+$/i.test(out.slice(-64))) {
      out += ':';
      i++;
      while (/\s/.test(css[i] || '')) i++;
      continue;
    }
    if (ch === ',') {
      pendingSpace = false;
      out += ',';
      i++;
      while (i < n && (css[i] === ' ' || css[i] === '\t' || css[i] === '\n' || css[i] === '\r')) i++;
      continue;
    }
    if (pendingSpace) { out += ' '; pendingSpace = false; }
    out += ch;
    i++;
  }
  return out.trim();
}

const REGEX_PRECEDING_KW = new Set([
  'return', 'throw', 'case', 'delete', 'void', 'typeof',
  'in', 'of', 'instanceof', 'new', 'yield', 'await', 'else', 'do',
]);
const COND_PAREN_KW = new Set(['if', 'while', 'for', 'with']);

function slimJsSafe(src, { compact = false } = {}) {
  const n = src.length;
  let out = '';
  let i = 0;
  let canBeRegex = true;
  let lastWord = '';
  let atLineStart = true;
  const tplBraceStack = [];
  const parenCondStack = [];

  const isIdStart = (c) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || c === '$' || c.charCodeAt(0) > 127;
  const isIdPart = (c) => isIdStart(c) || (c >= '0' && c <= '9');

  const consumeTemplateBody = () => {
    while (i < n) {
      const ch = src[i];
      if (ch === '\\' && i + 1 < n) { out += ch + src[i + 1]; i += 2; continue; }
      if (ch === '`') { out += '`'; i++; canBeRegex = false; atLineStart = false; return; }
      if (ch === '$' && src[i + 1] === '{') {
        out += '${';
        i += 2;
        tplBraceStack.push(0);
        canBeRegex = true;
        atLineStart = false;
        return;
      }
      out += ch;
      i++;
    }
  };

  while (i < n) {
    const ch = src[i];
    if (ch === '\n') {
      if (!atLineStart) {
        out += '\n';
        atLineStart = true;
      }
      i++;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      if (atLineStart) { i++; continue; }
      let j = i + 1;
      while (j < n && (src[j] === ' ' || src[j] === '\t' || src[j] === '\r')) j++;
      // 只移除代码标点旁的横向空白，模板、字符串、正则和 ASI 换行保持原样。
      if (compact && (',;:([{'.includes(src[i - 1]) || ')]}'.includes(src[j]))) {
        i = j;
        continue;
      }
      if (j < n && src[j] !== '\n' && !(src[j] === '/' && src[j + 1] === '/')) {
        out += ' ';
      }
      i = j;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      i += 2;
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      let hasNl = false;
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') hasNl = true;
        i++;
      }
      i += 2;
      if (hasNl && !atLineStart) { out += '\n'; atLineStart = true; }
      else if (!atLineStart) out += ' ';
      continue;
    }
    atLineStart = false;
    if (ch === "'" || ch === '"') {
      const q = ch;
      out += q;
      i++;
      while (i < n) {
        const c = src[i];
        out += c;
        i++;
        if (c === '\\' && i < n) { out += src[i++]; continue; }
        if (c === q) break;
      }
      canBeRegex = false;
      lastWord = '';
      continue;
    }
    if (ch === '`') {
      out += '`';
      i++;
      consumeTemplateBody();
      lastWord = '';
      continue;
    }
    if (ch === '/' && canBeRegex) {
      out += '/';
      i++;
      let inClass = false;
      while (i < n) {
        const c = src[i];
        out += c;
        i++;
        if (c === '\\' && i < n) { out += src[i++]; continue; }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) break;
      }
      while (i < n && isIdPart(src[i])) out += src[i++];
      canBeRegex = false;
      lastWord = '';
      continue;
    }
    if (ch === '(') {
      parenCondStack.push(COND_PAREN_KW.has(lastWord));
      out += '(';
      i++;
      canBeRegex = true;
      lastWord = '';
      continue;
    }
    if (ch === ')') {
      const wasCond = parenCondStack.length > 0 ? parenCondStack.pop() : false;
      out += ')';
      i++;
      canBeRegex = Boolean(wasCond);
      lastWord = '';
      continue;
    }
    if (ch === '{' && tplBraceStack.length > 0) {
      tplBraceStack[tplBraceStack.length - 1]++;
      out += '{';
      i++;
      canBeRegex = true;
      lastWord = '';
      continue;
    }
    if (ch === '}' && tplBraceStack.length > 0) {
      if (tplBraceStack[tplBraceStack.length - 1] === 0) {
        tplBraceStack.pop();
        out += '}';
        i++;
        consumeTemplateBody();
        lastWord = '';
        continue;
      }
      tplBraceStack[tplBraceStack.length - 1]--;
      out += '}';
      i++;
      canBeRegex = false;
      lastWord = '';
      continue;
    }
    if (isIdStart(ch)) {
      let j = i + 1;
      while (j < n && isIdPart(src[j])) j++;
      const word = src.slice(i, j);
      out += word;
      i = j;
      lastWord = word;
      canBeRegex = REGEX_PRECEDING_KW.has(word);
      continue;
    }
    if (ch >= '0' && ch <= '9') {
      let j = i + 1;
      while (j < n && (isIdPart(src[j]) || src[j] === '.')) j++;
      out += src.slice(i, j);
      i = j;
      lastWord = '';
      canBeRegex = false;
      continue;
    }
    if ((ch === '+' || ch === '-') && src[i + 1] === ch) {
      out += ch + ch;
      i += 2;
      lastWord = '';
      canBeRegex = false;
      continue;
    }
    out += ch;
    i++;
    lastWord = '';
    canBeRegex = ch !== ']';
  }
  return out.trim();
}

const readUiStyles = (dir, { minify = true, target = 'jsr' } = {}) => {
  // 原生扩展通过清单加载导演台样式，助手版将相同源码内联。
  const files = UI_STYLES.filter(file => target !== 'native' || file !== DIRECTOR_STYLE);
  const joined = files.map((file) => readSource(path.join(dir, file))).join('\n');
  return minify ? minifyCssSafe(joined) : joined;
};

const readSnsStyles = (dir, { minify = true } = {}) => {
  const raw = readSource(path.join(dir, SNS_STYLE));
  const sep = '/* === SHADOW === */';
  const idx = raw.indexOf(sep);
  const hostRaw = idx >= 0 ? raw.slice(0, idx) : raw;
  const threadRaw = idx >= 0 ? raw.slice(idx + sep.length) : '';
  return {
    hostCss: minify ? minifyCssSafe(hostRaw, true) : hostRaw,
    threadCss: minify ? minifyCssSafe(threadRaw, true) : threadRaw,
  };
};

const readFolioStyles = (dir, { minify = true } = {}) => {
  const raw = readSource(path.join(dir, FOLIO_STYLE));
  const sepFolio = '/* === FOLIO === */';
  const sepAlbum = '/* === ALBUM === */';
  const iF = raw.indexOf(sepFolio);
  const iA = raw.indexOf(sepAlbum);
  const hostRaw = iF >= 0 ? raw.slice(0, iF) : raw;
  const cardRaw = iF >= 0 ? raw.slice(iF + sepFolio.length, iA >= 0 ? iA : raw.length) : '';
  const albumRaw = iA >= 0 ? raw.slice(iA + sepAlbum.length) : '';
  return {
    hostCss: minify ? minifyCssSafe(hostRaw, true) : hostRaw,
    cardCss: minify ? minifyCssSafe(cardRaw, true) : cardRaw,
    albumCss: minify ? minifyCssSafe(albumRaw, true) : albumRaw,
  };
};

const readDoubleImageStyle = (dir, { minify = true } = {}) => {
  const raw = readSource(path.join(dir, DOUBLE_IMAGE_STYLE));
  return minify ? minifyCssSafe(raw) : raw;
};

const readPolaroidBackStyle = (dir, { minify = true } = {}) => {
  const raw = readSource(path.join(dir, POLAROID_BACK_STYLE));
  return minify ? minifyCssSafe(raw, true) : raw;
};

function assembleWorkerSource(srcDir = SRC_ROOT, { slim = true } = {}) {
  const scanCoreSrc = readSource(path.join(srcDir, SCAN_CORE_REL_PATH));
  const workerTemplate = readSource(path.join(srcDir, WORKER_REL_PATH));
  const marker = '/* __INJECTED_SCAN_CORE_SRC__ */';
  if (!workerTemplate.includes(marker)) {
    throw new Error(`${WORKER_REL_PATH} 缺少同源扫描内核注入标记: ${marker}`);
  }
  const merged = workerTemplate.replace(marker, () => scanCoreSrc);
  const finalWorker = slim ? slimJsSafe(merged) : merged;
  new vm.Script(finalWorker, { filename: WORKER_REL_PATH });
  return finalWorker;
}

const MODULE_MANIFEST = [
  // 1. 先完成双装互斥，再初始化宿主适配、扫描内核、共享状态与索引。
  'core/config.js',
  'platform/st-adapter.js',
  'core/scan-core.js',
  'core/state.js',
  'core/infra.js',
  'core/scope-aliases.js',
  'core/taxonomy.js',
  'core/text-cleaner.js',
  'core/prompt-edit.js',
  'core/indexer.js',
  'core/pack-merge.js',
  'core/scanner.js',

  // 2. Web Worker 生命周期与异步检索/扫描通信桥（同源内联 core/scan-core.js + worker/scan-worker.js）
  'worker/worker-bridge.js',

  // 3. IndexedDB 冷热分片读写、sharded-v1 云端差分同步与本地导入导出
  'storage/idb.js',
  'storage/cloud-sync.js',
  'storage/pack-io.js',

  // 4. 导演台与图鉴共用皮肤、悬浮球、主弹窗和导航
  'director/dual-core.js',
  'director/controls.js',
  'director/features.js',
  'director/bridge.js',
  'director/profiles.js',
  'director/help-data.js',
  'ui/guide-loader.js',
  'director/panel.js',
  'director/nai-text.js',
  'ui/theme.js',
  'ui/updates.js',
  'ui/interface.js',
  'ui/float-ball.js',
  'ui/diy-editor.js',
  'ui/modal-mount.js',
  'ui/works-chars-drawer.js',
  'ui/panel-status.js',

  // 5. 独立生图彩蛋引擎、共享中文词典、树形图片墙 UI 与摸鱼台画室（引擎 / 目录同步 / 沙盒灯箱 / 工作台）
  'eggs/egg-storage.js',
  'eggs/egg-engine.js',
  'eggs/tag-zh-dict.js',
  'eggs/egg-ui.js',
  'eggs/moyutai-engine.js',
  'eggs/moyutai-catalog.js',
  'eggs/moyutai-lightbox.js',
  'eggs/moyutai.js',

  // 6. 酒馆世界书写入、智绘姬/DNA 联动、智绘姬双语对照、推文评论区无缝拼接、柏宝绘只读自检、主同步流与扩展总线 API
  'integrations/chatu8.js',
  'integrations/chatu8-bilingual.js',
  'integrations/chatu8-double-image.js',
  'integrations/chatu8-sns-protocol.js',
  'storage/sns-store.js',
  'storage/bound-vault.js',
  'integrations/chatu8-dna.js',
  'director/casting-match.js',
  'director/wardrobe-themes.js',
  'director/wardrobe-snapshots.js',
  'director/wardrobe-continuity.js',
  'director/wardrobe-dna-bridge.js',
  'director/wardrobe-casting.js',
  'director/wardrobe-ui.js',
  'integrations/tavern-worldbook.js',
  'integrations/chatu8-folio.js',
  'integrations/chatu8-polaroid-back.js',
  'integrations/chatu8-sns.js',
  'integrations/baibai.js',
  'integrations/sync-controller.js',
  'integrations/public-api.js',

  // 7. 实例生命周期、CommonJS 测试导出与浏览器启动入口
  'entry/native-extension.js',
  'entry/bootstrap.js',
];

function assembleNativeStyles(srcDir = SRC_ROOT) {
  const director = readSource(path.join(srcDir, DIRECTOR_STYLE)).replace(/__MODAL_ID__/g, 'st_fanwork_greenlight_v1_modal');
  const css = minifyCssSafe(readSource(path.join(srcDir, NATIVE_STYLE)) + '\n' + director);
  if (!css.includes('#st_fanwork_greenlight_v1_settings')) throw new Error('缺少原生扩展设置作用域');
  return css + '\n';
}

function validateAllModules(srcDir = SRC_ROOT) {
  const workerCode = assembleWorkerSource(srcDir, { slim: true });
  const stylesCss = readUiStyles(srcDir, { minify: true });
  const nativeCss = assembleNativeStyles(srcDir);
  const snsStyles = readSnsStyles(srcDir, { minify: true });
  if (!snsStyles.hostCss || !snsStyles.threadCss) {
    throw new Error(`${SNS_STYLE} 缺少宿主或 Shadow 样式段`);
  }
  const folioStyles = readFolioStyles(srcDir, { minify: true });
  if (!folioStyles.hostCss || !folioStyles.cardCss || !folioStyles.albumCss) {
    throw new Error(`${FOLIO_STYLE} 缺少宿主、手札或相册样式段`);
  }
  if (!readDoubleImageStyle(srcDir)) throw new Error(`${DOUBLE_IMAGE_STYLE} 样式为空`);
  const polaroidBackCss = readPolaroidBackStyle(srcDir, { minify: true });
  if (!polaroidBackCss) throw new Error(`${POLAROID_BACK_STYLE} 样式为空`);
  for (const token of ['__FLOAT_ID__', '__TOAST_ID__', '__BACKDROP_ID__', '__MODAL_ID__']) {
    if (!stylesCss.includes(token)) {
      throw new Error(`样式表缺少挂载节点占位符: ${token}`);
    }
  }

  for (const rel of MODULE_MANIFEST) {
    const full = path.join(srcDir, rel);
    const raw = fs.readFileSync(full, 'utf8');
    // 子模块在同一个 IIFE 中运行，入口允许提前 return。
    new vm.Script([BUNDLE_HEADER, raw, BUNDLE_FOOTER].join('\n'), { filename: rel });
  }

  return {
    moduleCount: MODULE_MANIFEST.length,
    cssCount: UI_STYLES.length + 1,
    workerBytes: Buffer.byteLength(workerCode, 'utf8'),
    stylesBytes: Buffer.byteLength(stylesCss + nativeCss, 'utf8'),
  };
}

function assembleAtlasSource(srcDir = SRC_ROOT, { slim = true, target = 'jsr' } = {}) {
  if (!['jsr', 'native'].includes(target)) throw new Error('未知构建目标 ' + target);
  const workerCode = assembleWorkerSource(srcDir, { slim });
  const stylesCss = readUiStyles(srcDir, { minify: slim, target });
  const snsStyles = readSnsStyles(srcDir, { minify: slim });
  const folioStyles = readFolioStyles(srcDir, { minify: slim });
  const polaroidBackCss = readPolaroidBackStyle(srcDir, { minify: slim });

  const bodyChunks = [];
  for (const rel of MODULE_MANIFEST) {
    if (rel === 'entry/native-extension.js' && target !== 'native') continue;
    let part = readSource(path.join(srcDir, rel));
    if (part.includes('__INJECTED_WORLD_INFO_URL__')) {
      // 酒馆助手以经典脚本执行，不能出现 import.meta 语法。
      part = part.replace('__INJECTED_WORLD_INFO_URL__', target === 'native'
        ? "new URL('../../../world-info.js', import.meta.url).href" : 'null');
    }
    if (part.includes('__INJECTED_EXTENSION_URL__')) {
      part = part.replace('__INJECTED_EXTENSION_URL__', target === 'native' ? 'import.meta.url' : 'null');
    }
    if (part.includes('__INJECTED_SCAN_WORKER_SRC__')) {
      part = part.replace('__INJECTED_SCAN_WORKER_SRC__', () => JSON.stringify(workerCode));
    }
    if (part.includes('__INJECTED_STYLES_CSS__')) {
      part = part.replace('__INJECTED_STYLES_CSS__', () => JSON.stringify(stylesCss));
    }
    if (part.includes('__INJECTED_SNS_HOST_CSS__')) {
      part = part.replace('__INJECTED_SNS_HOST_CSS__', () => JSON.stringify(snsStyles.hostCss));
    }
    if (part.includes('__INJECTED_SNS_THREAD_CSS__')) {
      part = part.replace('__INJECTED_SNS_THREAD_CSS__', () => JSON.stringify(snsStyles.threadCss));
    }
    if (part.includes('__INJECTED_FOLIO_HOST_CSS__')) {
      part = part.replace('__INJECTED_FOLIO_HOST_CSS__', () => JSON.stringify(folioStyles.hostCss));
    }
    if (part.includes('__INJECTED_FOLIO_CARD_CSS__')) {
      part = part.replace('__INJECTED_FOLIO_CARD_CSS__', () => JSON.stringify(folioStyles.cardCss));
    }
    if (part.includes('__INJECTED_FOLIO_ALBUM_CSS__')) {
      part = part.replace('__INJECTED_FOLIO_ALBUM_CSS__', () => JSON.stringify(folioStyles.albumCss));
    }
    if (part.includes('__INJECTED_DOUBLE_IMAGE_CSS__')) {
      part = part.replace('__INJECTED_DOUBLE_IMAGE_CSS__', () => JSON.stringify(readDoubleImageStyle(srcDir, { minify: slim })));
    }
    if (part.includes('__INJECTED_POLAROID_BACK_CSS__')) {
      part = part.replace('__INJECTED_POLAROID_BACK_CSS__', () => JSON.stringify(polaroidBackCss));
    }
    bodyChunks.push(slim ? slimJsSafe(part, { compact: true }) : part);
  }

  const buildTarget = `const __FANWORK_ATLAS_BUILD_TARGET__ = '${target}';`;
  const assembled = [BUNDLE_HEADER, buildTarget, bodyChunks.join('\n'), BUNDLE_FOOTER].join('\n');
  if (
    assembled.includes('__INJECTED_WORLD_INFO_URL__') ||
    assembled.includes('__INJECTED_EXTENSION_URL__') ||
    assembled.includes('__INJECTED_SCAN_WORKER_SRC__') ||
    assembled.includes('__INJECTED_STYLES_CSS__') ||
    assembled.includes('__INJECTED_SNS_HOST_CSS__') ||
    assembled.includes('__INJECTED_SNS_THREAD_CSS__') ||
    assembled.includes('__INJECTED_FOLIO_HOST_CSS__') ||
    assembled.includes('__INJECTED_FOLIO_CARD_CSS__') ||
    assembled.includes('__INJECTED_FOLIO_ALBUM_CSS__') ||
    assembled.includes('__INJECTED_DOUBLE_IMAGE_CSS__') ||
    assembled.includes('__INJECTED_POLAROID_BACK_CSS__') ||
    assembled.includes('__INJECTED_SCAN_CORE_SRC__')
  ) {
    throw new Error('构建产物仍残留未替换的 __INJECTED_* 占位符');
  }

  // 原生入口为 ES 模块，由构建器使用 node --check 验证。
  if (target === 'jsr') new vm.Script(assembled, { filename: 'fanwork-atlas.bundle.js' });
  return assembled;
}

module.exports = {
  SRC_ROOT,
  SCAN_CORE_REL_PATH,
  WORKER_REL_PATH,
  STYLES_REL_PATH,
  MOYUTAI_CSS_REL_PATH,
  UI_STYLES,
  MODULE_MANIFEST,
  SNS_STYLE,
  FOLIO_STYLE,
  POLAROID_BACK_STYLE,
  readSnsStyles,
  readFolioStyles,
  readDoubleImageStyle,
  DOUBLE_IMAGE_STYLE,
  readPolaroidBackStyle,
  minifyCssSafe,
  slimJsSafe,
  assembleWorkerSource,
  assembleNativeStyles,
  validateAllModules,
  assembleAtlasSource,
};
