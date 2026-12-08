import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const srcPath = path.join(ROOT, 'src', 'fanwork-atlas.js');
const metaPath = path.join(ROOT, 'src', 'script-meta.json');
const distDir = path.join(ROOT, 'dist');

const content = fs.readFileSync(srcPath, 'utf8');
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

// 1. 语法自检
execFileSync(process.execPath, ['--check', srcPath], { stdio: 'inherit' });

// 2. 校验 SCRIPT_VERSION 与 script-meta.json 一致
const mVer = content.match(/const\s+SCRIPT_VERSION\s*=\s*'([^']+)'/);
if (!mVer) {
  throw new Error('未在 src/fanwork-atlas.js 中找到 SCRIPT_VERSION 常量');
}
const scriptVersion = mVer[1];
if (meta.version && meta.version !== scriptVersion) {
  throw new Error(`版本不一致：src/fanwork-atlas.js 为 ${scriptVersion}，src/script-meta.json 为 ${meta.version}`);
}

fs.mkdirSync(distDir, { recursive: true });

// 3. 输出单文件 JS
const jsOutName = `同人图鉴_v${scriptVersion}_绿灯动态联动.js`;
const jsOutPath = path.join(distDir, jsOutName);
fs.writeFileSync(jsOutPath, content, 'utf8');

// 4. 输出酒馆助手一键导入 JSON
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

console.log(`✅ 构建完成 v${scriptVersion}`);
console.log(`   JS  : ${jsOutPath} (${(Buffer.byteLength(content, 'utf8') / 1024).toFixed(1)} KB)`);
console.log(`   JSON: ${jsonOutPath} (${(fs.statSync(jsonOutPath).size / 1024).toFixed(1)} KB)`);
