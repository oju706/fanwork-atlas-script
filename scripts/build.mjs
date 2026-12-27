import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const srcEntryPath = path.join(ROOT, 'src', 'fanwork-atlas.js');
const assemblerPath = path.join(ROOT, 'src', 'assembler.js');
const metaPath = path.join(ROOT, 'src', 'script-meta.json');
const pkgPath = path.join(ROOT, 'package.json');
const manifestPath = path.join(ROOT, 'manifest.json');
const distDir = path.join(ROOT, 'dist');

const {
  SRC_ROOT,
  SCAN_CORE_REL_PATH,
  WORKER_REL_PATH,
  validateAllModules,
  assembleNativeStyles,
  assembleWorkerSource,
  assembleAtlasSource,
} = require(assemblerPath);

// 1. 逐文件独立语法校验（含同源扫描内核、独立 Worker、业务子模块、纯 CSS 与入口加载器）
const checkStats = validateAllModules(SRC_ROOT);
execFileSync(process.execPath, ['--check', path.join(SRC_ROOT, SCAN_CORE_REL_PATH)], { stdio: 'inherit' });
execFileSync(process.execPath, ['--check', path.join(SRC_ROOT, WORKER_REL_PATH)], { stdio: 'inherit' });
execFileSync(process.execPath, ['--check', assemblerPath], { stdio: 'inherit' });
execFileSync(process.execPath, ['--check', srcEntryPath], { stdio: 'inherit' });

// 2. 原生 ES 模块与酒馆助手经典脚本共用内联 Worker 和主界面。
const content = assembleAtlasSource(SRC_ROOT, { target: 'jsr' });
const nativeContent = assembleAtlasSource(SRC_ROOT, { target: 'native' });
const nativeCss = assembleNativeStyles(SRC_ROOT);
const workerAssembled = assembleWorkerSource(SRC_ROOT, { slim: true });
if (!workerAssembled.includes('scanCoreEvaluateCandidate') || !workerAssembled.includes('scanCoreFinalizeHits')) {
  throw new Error('Worker 同源扫描内核注入校验失败：缺少 scanCore 核心函数');
}

const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (manifest.js !== 'dist/st-extension.js' || manifest.css !== 'dist/st-extension.css' || 'generate_interceptor' in manifest) {
  throw new Error('原生扩展入口或拦截器配置不符合阶段一要求');
}

// 3. 校验两份产物和三份元数据的版本
const mVer = content.match(/const\s+SCRIPT_VERSION\s*=\s*'([^']+)'/);
if (!mVer) {
  throw new Error('未在模块化构建产物中找到 SCRIPT_VERSION 常量');
}
const scriptVersion = mVer[1];
for (const [name, data] of [['src/script-meta.json', meta], ['package.json', pkg], ['manifest.json', manifest]]) {
  if (data.version !== scriptVersion) throw new Error(`版本不一致：源码为 ${scriptVersion}，${name} 为 ${data.version}`);
}

// 4. 自动审计 AGENTS.md 五项红线防护是否完好存在
const REDLINE_GUARDS = [
  { name: '顶层 RE_SKIN_PAREN_GLOBAL', pattern: /const\s+RE_SKIN_PAREN_GLOBAL\s*=/ },
  { name: '原型链属性名防护 hasOwnProperty', pattern: /Object\.prototype\.hasOwnProperty\.call\(wtMap,\s*baseName\)/ },
  { name: '畸形类型防护 Array.isArray(rawCloud)', pattern: /Array\.isArray\(rawCloud\)/ },
  { name: '跨来源退让 curatedClaimed', pattern: /curatedClaimed\.has\(cl\)/ },
  { name: '旧版缓存自愈 hasLocalScopeAliasesField', pattern: /hasLocalScopeAliasesField/ },
];
for (const [target, source] of [['jsr', content], ['native', nativeContent]]) {
  if (!source.includes(mVer[0]) || !source.includes(`const __FANWORK_ATLAS_BUILD_TARGET__ = '${target}'`)) {
    throw new Error(`${target} 构建目标或版本不一致`);
  }
  const styles = target === 'native' ? nativeCss : source;
  if (!styles.includes('.fg-director') || !['DirectorDualCore', 'DirectorBridge', 'DirectorHelp', 'mountDirector', 'WardrobeThemes', 'WardrobeSnapshots', 'WardrobeDnaBridge'].every(name => source.includes(name))) {
    throw new Error(`${target} 导演台模块或样式装配不完整`);
  }
  for (const guard of REDLINE_GUARDS) {
    if (!guard.pattern.test(source)) throw new Error(`${target} 红线防护缺失：${guard.name}`);
  }
}
if (/<\/script[\s/>]/i.test(content)) throw new Error('产物包含会截断酒馆助手脚本的结束标签');

if (process.argv.includes('--check-only')) {
  execFileSync(process.execPath, ['--check', '--input-type=module'], {
    input: nativeContent, stdio: ['pipe', 'inherit', 'inherit'],
  });
  console.log(`✅ 双端语法和五项红线检查通过（${checkStats.moduleCount} 个业务模块 + 同源 Worker + ${checkStats.cssCount} 份纯 CSS）`);
  process.exit(0);
}

fs.mkdirSync(distDir, { recursive: true });

// 5. 输出双端 JS 与独立扩展样式，并逐份执行 node --check 终检
const nativeJsPath = path.join(ROOT, manifest.js);
const nativeCssPath = path.join(ROOT, manifest.css);
fs.writeFileSync(nativeJsPath, nativeContent, 'utf8');
fs.writeFileSync(nativeCssPath, nativeCss, 'utf8');
execFileSync(process.execPath, ['--check', '--input-type=module'], {
  input: nativeContent, stdio: ['pipe', 'inherit', 'inherit'],
});
const jsOutName = `同人图鉴_v${scriptVersion}_绿灯动态联动.js`;
const jsOutPath = path.join(distDir, jsOutName);
fs.writeFileSync(jsOutPath, content, 'utf8');
execFileSync(process.execPath, ['--check', jsOutPath], { stdio: 'inherit' });

// 6. 输出酒馆助手一键导入 JSON
const payload = {
  type: 'script',
  enabled: true,
  name: `同人图鉴十万级_绿灯动态联动_v${scriptVersion}`,
  id: meta.id || 'st-fanwork-greenlight-chatu8-v1',
  content,
  info: meta.info,
  button: meta.button || {
    enabled: true,
    buttons: [{ name: '图鉴绿灯', visible: true }],
  },
  data: {},
  export_with: {
    data: false,
    button: true,
  },
};

const jsonOutName = `同人图鉴_v${scriptVersion}_绿灯动态联动_酒馆助手一键导入.json`;
const jsonOutPath = path.join(distDir, jsonOutName);
fs.writeFileSync(jsonOutPath, JSON.stringify(payload, null, 2), 'utf8');

if (process.argv.includes('--update')) {
  const updateDir = path.join(ROOT, 'update');
  fs.mkdirSync(updateDir, { recursive: true });
  fs.copyFileSync(jsonOutPath, path.join(updateDir, 'atlas.json'));
  console.log('update/atlas.json SHA-256', createHash('sha256').update(fs.readFileSync(jsonOutPath)).digest('hex'));
}

const rawKb = (Buffer.byteLength(assembleAtlasSource(SRC_ROOT, { slim: false }), 'utf8') / 1024).toFixed(1);
const slimKb = (Buffer.byteLength(content, 'utf8') / 1024).toFixed(1);
console.log(`✅ 模块化构建完成 v${scriptVersion}（共装配 ${checkStats.moduleCount} 个子模块 + 同源 Worker + ${checkStats.cssCount} 份纯 CSS）`);
console.log(`   扩展: ${nativeJsPath} + ${nativeCssPath}`);
console.log(`   JS  : ${jsOutPath} (${slimKb} KB · 未压缩原始装配 ${rawKb} KB)`);
console.log(`   JSON: ${jsonOutPath} (${(fs.statSync(jsonOutPath).size / 1024).toFixed(1)} KB)`);
