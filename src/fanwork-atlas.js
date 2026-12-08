/**
 * 同人图鉴 · Node.js 模块化动态加载入口 (src/fanwork-atlas.js)
 * - 自动化测试与本地调试时：每次 require 实时装配 src/ 下全部子模块并在当前上下文执行，天然支持 delete require.cache 热重载。
 * - 生产发布时：由 scripts/build.mjs 静态编译输出零外部依赖的单文件 JS 与酒馆助手一键导入 JSON 至 dist/。
 */
'use strict';

const vm = require('node:vm');
const { assembleAtlasSource } = require('./assembler.js');

const bundledCode = assembleAtlasSource();
const compiledEntry = vm.compileFunction(
  bundledCode,
  ['exports', 'require', 'module', '__filename', '__dirname'],
  { filename: __filename }
);
compiledEntry(exports, require, module, __filename, __dirname);
