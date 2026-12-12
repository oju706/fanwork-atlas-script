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
const distDir = path.join(ROOT, 'dist');

const {
  SRC_ROOT,
  WORKER_REL_PATH,
  MODULE_MANIFEST,
  validateAllModules,
  assembleAtlasSource,
} = require(assemblerPath);

// 1. 逐文件独立语法校验（含独立 Worker、26 个业务子模块与入口加载器）
const checkStats = validateAllModules(SRC_ROOT);
execFileSync(process.execPath, ['--check', path.join(SRC_ROOT, WORKER_REL_PATH)], { stdio: 'inherit' });
execFileSync(process.execPath, ['--check', assemblerPath], { stdio: 'inherit' });
execFileSync(process.execPath, ['--check', srcEntryPath], { stdio: 'inherit' });

if (process.argv.includes('--check-only')) {
  console.log(`✅ 模块化语法检查全部通过（${MODULE_MANIFEST.length} 个业务模块 + 独立 Worker + 装配器）`);
  process.exit(0);
}

// 2. 装配零依赖单文件产物
const content = assembleAtlasSource(SRC_ROOT);
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

// 3. 校验 SCRIPT_VERSION 与 script-meta.json / package.json 一致
const mVer = content.match(/const\s+SCRIPT_VERSION\s*=\s*'([^']+)'/);
if (!mVer) {
  throw new Error('未在模块化构建产物中找到 SCRIPT_VERSION 常量');
}
const scriptVersion = mVer[1];
if (meta.version && meta.version !== scriptVersion) {
  throw new Error(`版本不一致：源码 SCRIPT_VERSION 为 ${scriptVersion}，src/script-meta.json 为 ${meta.version}`);
}
if (pkg.version && pkg.version !== scriptVersion) {
  throw new Error(`版本不一致：源码 SCRIPT_VERSION 为 ${scriptVersion}，package.json 为 ${pkg.version}`);
}

// 4. 自动审计 AGENTS.md 五项红线防护是否完好存在
const REDLINE_GUARDS = [
  { name: '顶层 RE_SKIN_PAREN_GLOBAL', pattern: /const\s+RE_SKIN_PAREN_GLOBAL\s*=/ },
  { name: '原型链属性名防护 hasOwnProperty', pattern: /Object\.prototype\.hasOwnProperty\.call\(wtMap,\s*baseName\)/ },
  { name: '畸形类型防护 Array.isArray(rawCloud)', pattern: /Array\.isArray\(rawCloud\)/ },
  { name: '跨来源退让 curatedClaimed', pattern: /curatedClaimed\.has\(cl\)/ },
  { name: '旧版缓存自愈 hasLocalScopeAliasesField', pattern: /hasLocalScopeAliasesField/ },
];
for (const guard of REDLINE_GUARDS) {
  if (!guard.pattern.test(content)) {
    throw new Error(`红线防护缺失：${guard.name}`);
  }
}

fs.mkdirSync(distDir, { recursive: true });

// 5. 输出单文件 JS 并执行 node --check 终检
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

// 浏览器不能稳定地跨域读取 Release 附件。版本标签下的副本必须与附件逐字节一致。
if (process.argv.includes('--update')) {
  if (/<\/script[\s/>]/i.test(content)) throw new Error('产物包含会截断酒馆助手脚本的结束标签');
  const updateDir = path.join(ROOT, 'update');
  fs.mkdirSync(updateDir, { recursive: true });
  fs.copyFileSync(jsonOutPath, path.join(updateDir, 'atlas.json'));
  console.log('update/atlas.json SHA-256', createHash('sha256').update(fs.readFileSync(jsonOutPath)).digest('hex'));
}

console.log(`✅ 模块化构建完成 v${scriptVersion}（共装配 ${checkStats.moduleCount} 个子模块 + 独立 Worker + 独立 CSS）`);
console.log(`   JS  : ${jsOutPath} (${(Buffer.byteLength(content, 'utf8') / 1024).toFixed(1)} KB)`);
console.log(`   JSON: ${jsonOutPath} (${(fs.statSync(jsonOutPath).size / 1024).toFixed(1)} KB)`);
