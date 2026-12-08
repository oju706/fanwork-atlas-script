# 同人图鉴 · 绿灯动态联动脚本（`fanwork-atlas-script`）

SillyTavern（酒馆助手）与 TT酒馆（TauriTavern）动态绿灯联动脚本的独立工程仓库，与云端数据包仓库 [`oju706/fanwork-atlas`](https://github.com/oju706/fanwork-atlas) 分离维护。

## 协作分工

- **数据侧（`oju706/fanwork-atlas`）**：负责角色/服装扩库、作品中文化与归并、系列作限定简称 `scopeAliases` 分批精编，按 `sharded-v1` 协议打包发版。
- **脚本侧（本仓库）**：负责扫描引擎、IndexedDB 冷热分片存储、Web Worker、UI/CSS 适配、自动化边界测试与酒馆助手一键导入 JSON 构建。

## 目录结构

```text
fanwork-atlas-script/
├── docs/                  # 数据侧与脚本侧交接文档与契约说明
├── src/                   # 脚本源码（当前为单文件基线，后续按 core/worker/storage/ui 拆分）
├── scripts/               # 自动化构建脚本（输出酒馆助手一键导入 JSON）
├── tests/                 # 自动化单元测试、边界防回归测试与真实数据包契约校验
└── dist/                  # 构建产出目录（含酒馆助手一键导入 JSON 与单文件 JS）
```

## 常用命令

```powershell
# 语法检查
E:\env\node.exe --check src/fanwork-atlas.js

# 运行全量自动化测试（含 v5.35.0 真实数据包契约测试）
E:\env\node.exe --test tests/scope-aliases.test.mjs

# 构建单文件 JS 与酒馆助手一键导入 JSON
E:\env\node.exe scripts/build.mjs
```
