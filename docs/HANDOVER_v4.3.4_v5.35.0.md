# 同人图鉴（oju706/fanwork-atlas）脚本侧交接文档（给 Antigravity / AGY）

- **分工协议**：Gemini 负责**数据侧**（角色/服装扩库、系列作 `scopeAliases` 分批精编、零撞车校验、云端 `sharded-v1` 数据包打包）；Antigravity（AGY）负责**脚本侧**（模块化重构、UI/CSS 适配、Worker/IndexedDB 工程化、真机 SillyTavern 联调与 GitHub 发版）。
- **当前基线版本**：
  - **数据侧基线**：`2026.12.08-v5.35.0`（`190,095` 角色、`78,975` 服装、`15,059` 作品；`shards/meta.json.gz` 大小 `1,108,760 bytes`，SHA256 前缀 `d5f137347b2b62d3`）
  - **脚本侧基线**：`v4.3.4`（单文件 JS `750.0 KB` / 酒馆助手一键导入 JSON `769.6 KB`，`node --check` 与 9/9 全量边界测试全通过）

---

## 一、数据侧做了哪些改动（v5.24.0 → v5.35.0）

1. **双轨扩库（v5.33.0）**：总角色从 `169,478` 扩充至 `190,095`（+20,617 具名作品角色，0 新增 `original`），服装从 `68,610` 扩充至 `78,975`（+10,365）。
2. **作品名中文化与同类作品归并（v5.34.0）**：
   - 补译 `+1,611` 部作品，简体中文覆盖率达 `95.79%`（`14,425 / 15,059`），`0` 假名、`0` 繁体。
   - 归并 `231` 对重复/分裂作品（`15,290 → 15,059` 部，如 `kamen_rider_geats_(series)` 归入 `kamen_rider_geats`）。
3. **新增数据侧限定简称表 `scopeAliases`（v5.35.0，核心接口变更）**：
   - 位置：`shards/meta.json.gz` 顶层新增 `scopeAliases` 与 `scopeAliasesMeta` 字段。
   - Schema：
     ```json
     {
       "scopeAliases": {
         "<exact_wtag>": {
           "<base_char_cn_name>": ["限定简称1", "限定简称2"]
         }
       },
       "scopeAliasesMeta": {
         "version": "2026.12.08-v5.35.0",
         "works": 73,
         "chars": 2293,
         "aliases": 3344,
         "batch": "Batch 1 Refined (Top Works & Series, Zero-Collision & Zero-Redundancy)"
       }
     }
     ```
   - 严格约束：同 `wtag` 内 **0 撞车**（不与同作品其他角色的 `scopeAliases` 或常规 `keys` 重名）、**0 子串冗余**（不包含该角色已有 `key`）、`length >= 2`、排除泛化职业词与生造后缀。
   - 后续扩充计划：第 2 批及之后系列作只需更新 `meta.json.gz -> scopeAliases`（或下发增量 JSON），**脚本侧无需再硬编码任何角色字典**。

---

## 二、脚本侧做了哪些改动（v4.2.4 → v4.3.4）

1. **仅扫 / 主场单触发引擎（`only` vs `home_plus_all`）**：
   - `only`（仅扫）：仅扫描 `scopeWorks` 内作品，默认单触发（命中 `keys` 或 `scopeExtraMap` 任一词即触发）。
   - `home_plus_all`（主场+全库）：主场作品享单触发 + 限定简称；客场作品走常规严格 AND 规则，绝不享限定简称。
   - 顶部自适应胶囊栏 `#fg_scope_bar`：提供一键切换 `🔒 严格AND`（防止单字本名如 `琴/空/荧/年/夕/令` 在日常对话误触）。
2. **纯数据侧 `scopeAliases` + 公平自动派生（`getScopeExtraMap`）**：
   - `v4.3.4` 已**彻底删除**历史硬编码字典 `SCOPE_ONLY_ALIASES`，完全从 `packMeta.scopeAliases[wt][baseName]` 读取。
   - 对未手工覆盖的作品，保留全作品公平自动派生（中点前半名 + 经日文罗马音音节校验的 4–6 字日系名后半段；同作品派生重名自动作废）。
   - 自动跳过 C 档皮肤（括号皮肤、`·` 皮肤变体；精确排除作品消歧括号）。
3. **前端抽屉可见性**：
   - `describeCharTriggerInfo` / `buildTriggerDetailHTML` 会在角色详情抽屉中实时展示当前模式下生效的限定简称，退出仅扫后自动隐藏。
4. **已修复的 4 个关键 BUG（重构时务必保留防护）**：
   - **[P0 已修]** 主线程曾缺少 `RE_SKIN` 导致 `ReferenceError`，已提升为顶层 `RE_SKIN_PAREN_GLOBAL`。
   - **[边界漏洞 #1 已修]** 原型链属性名防护：访问 `packMeta.scopeAliases[wt][baseName]` 必须用 `Object.prototype.hasOwnProperty.call`，防 `toString`/`constructor` 崩溃。
   - **[边界漏洞 #2 已修]** 畸形类型防护：必须校验 `Array.isArray(rawCloud)` 且每项 `typeof al === 'string' && t.length >= 2`，防字符串被拆成单字触发。
   - **[边界漏洞 #3 已修]** 跨来源退让：`curatedClaimed` 记录数据侧已认领简称（小写），`rawDerived` 自动派生遇冲突自动退让，保证“数据侧 + 自动派生”全局 0 撞车。

---

## 三、建议 AGY 接手后的工程化路线

1. **单文件拆模块 + 打包构建**：将 `750 KB` 单文件拆为 `src/core/`（索引与扫描）、`src/worker/`（Web Worker 源码）、`src/ui/`（抽屉与胶囊栏 CSS/DOM）、`src/storage/`（IndexedDB 热冷分片），用 `esbuild`/`Vite` 构建输出单文件 JS 与酒馆助手一键导入 JSON。
2. **数据契约保持兼容**：只要保留 `manifest.json` + `shards/meta.json.gz`（含 `scopeAliases`）+ `shards/chars_*.json.gz` + `shards/outfits_*.json.gz` 的 `sharded-v1` 协议，Gemini 侧产出的所有后续数据包（`v5.36.0+`）均可无缝直连热更新。
3. **真机浏览器联调重点**：重点实测手机端窄屏下 `#fg_scope_bar` 胶囊栏换行与触控热区、以及主线程/Worker 在切换 `scopeWorks` 时的缓存一致性。
