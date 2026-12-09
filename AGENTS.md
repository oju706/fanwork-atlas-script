# fanwork-atlas-script 项目规则与工程约束（AGENTS.md）

本仓库（`oju706/fanwork-atlas-script`）负责「同人图鉴 · 绿灯动态联动脚本」（SillyTavern 酒馆助手 / TT酒馆）的长期工程化维护，与云端数据包仓库 `oju706/fanwork-atlas` 分离协作。

## 1. 协作分工与数据契约

- **数据侧（Gemini / `oju706/fanwork-atlas`）**：维护 `manifest.json` + `shards/meta.json.gz` + `shards/chars_*.json.gz` + `shards/outfits_*.json.gz`（`sharded-v1` 协议）。
- **脚本侧（Antigravity / 本仓库）**：负责源码维护、模块化重构、UI/CSS 适配、Worker/IndexedDB 工程化、自动化测试、打包输出单文件 JS 与酒馆助手一键导入 JSON，以及 GitHub Release 发版。
- **核心数据接口（必须持续兼容）**：
  - `shards/meta.json.gz` 顶层包含 `scopeAliases`（`{ [wtag]: { [base_char_cn_name]: string[] } }`）与 `scopeAliasesMeta`。
  - 脚本侧严禁硬编码角色简称字典；所有 `v5.36.0+` 增量数据均通过云端 `meta.json.gz` 热更新生效。

## 2. 本机工具链路径（Windows / E 盘）

本机工具安装在 E 盘与系统目录（未必全部在默认 `PATH` 中），运行命令时可直接使用完整路径：
- **Node.js (v22)**：`E:\env\node.exe`
- **Git**：`E:\env\cmd\git.exe`（本仓库 `.git/config` 已配置 `oju706` 专属 `insteadOf` 绕开全局 `gh-proxy.com` 只读代理，并绑定 `gh` 凭据助手）
- **GitHub CLI**：`C:\Program Files\GitHub CLI\gh.exe`（已登录 `oju706`）
- **本地最新云端测试包参考目录**：`E:\同人图鉴\`（如 `同人图鉴_v5.35.0_系列作限定简称数据化终版_云端更新包.zip`）

## 3. 常用验证与构建命令

每次修改代码后、提交或发版前必须执行：
```powershell
# 1. 全模块逐文件语法检查（含独立 Worker、26 个业务模块与入口）
& 'E:\env\node.exe' scripts/build.mjs --check-only

# 2. 全量自动化测试（含边界防护 + 独立 Worker 一致性 + 外部联动 + 本地 v5.35.0 真实数据包契约校验）
& 'E:\env\node.exe' --test 'tests/*.test.mjs'

# 3. 构建单文件 JS 与酒馆助手一键导入 JSON（含 5 项红线防护自动审计，输出至 dist/）
& 'E:\env\node.exe' scripts/build.mjs
```

## 4. 重构与迭代必留的 5 项红线防护

修改或拆模块时**严禁删除或破坏**以下防护：
1. **顶层 `RE_SKIN_PAREN_GLOBAL`**：主线程禁止引用仅存在于 Worker 内的 `RE_SKIN`，防 `ReferenceError`。
2. **原型链属性名防护**：读取 `packMeta.scopeAliases[wt][baseName]` 必须使用 `Object.prototype.hasOwnProperty.call`，防 `toString` / `constructor` / `valueOf` 崩溃。
3. **畸形类型防护**：必须校验 `Array.isArray(rawCloud)` 且逐项校验 `typeof al === 'string' && t.length >= 2`，防字符串被拆成单字触发。
4. **跨来源退让**：`curatedClaimed` 记录数据侧已认领简称（小写），`rawDerived` 自动派生遇冲突自动退让，保证全局 0 撞车。
5. **全链路元数据透传与缓存自愈**：`downloadShardedCloudPack`、`buildIndex`、`normalizeImportedRecords`、`mergePackRecords`、`deduplicateCurrentRecords`、`getCurrentPackSnapshot`、`importFullPack` 必须完整保留 `scopeAliases` 与 `scopeAliasesMeta`，且保留 `hasLocalScopeAliasesField` 检查确保旧版缓存可自动仅补拉 `meta.json.gz`。

## 5. DeepSeek 省额子代理（MCP）主动委派策略

当环境已加载 `deepseek-subagent` MCP 工具（`deepseek_analyze_files`、`deepseek_review_diff`、`deepseek_ask`）时，可委派以下重 Token 体力活给 DeepSeek 以节省主代理额度，但**必须严格遵守“提前通知、防止乱跑”红线**：
- **调用前必须提前通知**：每次调用任何 `deepseek_*` 工具前，必须先用简洁的一句话告知用户**调用目的、所用模型与涉及的文件/行号范围**，严禁静默乱调；若单次任务需要连续调用超过 2 次，必须先列计划征得用户同意再继续。
- **大文件通读与模块边界梳理**（例如分析 `src/fanwork-atlas.js` 超过 500 行的区段）：优先调用 `deepseek_analyze_files` 按行号切片让 DeepSeek 直接从本机磁盘读取并输出精简函数表、状态依赖表或拆分方案，避免把数千行源码直接读入主代理上下文。
- **改动后回归审查**：在完成较大改动后、提交前，主动调用 `deepseek_review_diff` 让 DeepSeek 复核 P0/P1/P2 边界风险（尤其核对第 4 节的 5 项红线防护）。
- **分工边界**：DeepSeek 只负责分析、起草与审查；**所有最终代码修改、自动化测试执行、构建与 Git 推送/发版均由 Antigravity 主代理亲自核验并执行**。

## 6. 回复与工作规范

- 始终使用简体中文与用户沟通，面向非专业开发者，用清晰易懂的语言解释改动与影响。
- 每完成一个里程碑：更新 `docs/PROGRESS.md` → 跑通全部测试与构建 → 本地 Git 提交并按需打 tag / 推 GitHub Release。
