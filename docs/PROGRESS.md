# 项目开发进度账本（PROGRESS.md）

> 每次开启新对话时，先读取 `AGENTS.md`、本文件与最近 `git log`，即可无缝衔接上一次工作。

## 当前基线状态

- **脚本最新版本**：`v4.5.0`（已发布 [GitHub Release v4.5.0](https://github.com/oju706/fanwork-atlas-script/releases/tag/v4.5.0)，旧版 `v4.4.2` 已保留独立回档分支 `backup/v4.4.2`）
- **适配数据基线**：`2026.12.08-v5.35.0`（`190,095` 角色 / `15,059` 作品 / `78,975` 服装 / `73` 作品 `3,344` 条 `scopeAliases`）
- **自动化测试状态**：`tests/*.test.mjs` `21 / 21` 全部通过（含 30 个子模块 + 独立 Worker + 5 项红线审计 + W.O.F 积木魔改隔离 + 加画风前后实发透视 + 跨引擎未激活档位沙盒 100% 原子恢复 + `dist/` 字节级等价校验 + 52 视图组合 UI 渲染烟雾验收）

## 已完成里程碑

- [x] **M0 · 独立脚本仓库建仓与基线存档（`v4.3.4`）**
  - 初始化 `E:\Antigravity\projects\fanwork-atlas-script` 与公开 GitHub 仓库 `oju706/fanwork-atlas-script`。
  - 沉淀构建脚本 `scripts/build.mjs`（自动校验语法 + 一致性检查 + 输出单文件 JS 与酒馆助手一键导入 JSON）。
  - 配置本仓库直连 GitHub 推送与 `gh` CLI 授权（绕开全局 `gh-proxy.com` 只读代理）。
- [x] **M1 · 修复 `scopeAliases` P0 全链路断点并发布 `v4.3.5`**
  - 修复 `downloadShardedCloudPack`、`buildIndex` 及本地导入/合并/去重/快照丢失 `scopeAliases` / `scopeAliasesMeta` 的 P0 问题。
  - 增加 `v4.3.4` 升级自愈机制（检测旧缓存缺失 `scopeAliases` 时仅补拉 `shards/meta.json.gz`，跳过角色/服装分片）。
  - 补充 6 组自动化单元测试与 `v5.35.0` 真包契约校验，发布 GitHub Release `v4.3.5`。
- [x] **M1.5 · 长期协作记忆落地**
  - 建立项目级自动加载规则 `AGENTS.md` 与进度账本 `docs/PROGRESS.md`。
- [x] **M2 · 750 KB 单文件无损模块化拆分**
  - 将原 15,688 行单文件按职责拆分为 `src/core/`（8 模块）、`src/worker/`（独立 `scan-worker.js` + 主线程桥接）、`src/storage/`（3 模块）、`src/ui/`（独立 `styles.css` + 5 模块）、`src/eggs/`（3 模块）、`src/integrations/`（5 模块）与 `src/entry/bootstrap.js`。
  - 建立零外部依赖装配器 `src/assembler.js` 与升级版构建管线 `scripts/build.mjs`（支持逐模块语法检查、5 项红线自动审计、输出单文件 JS 与酒馆助手一键导入 JSON），保留 `src/fanwork-atlas.js` 动态加载兼容全量单测。
  - 新增 `tests/core-worker.test.mjs` 与 `tests/integrations-bundle.test.mjs`，全套自动化测试扩展至 `13 / 13` 全绿。

## 待办路线图（按推荐优先级）

- [x] **M2.5 · `v4.4.0` 发布：法典纯内容清洗入库 + 共享中文词典/8,420 分类标签库 + 独立「🐟 摸鱼台」积木生图工作台**
  - **独立数据仓升级 (`oju706/egg-sharded-v2-`, commits `58becd8` & `7a5c13b`, GitHub Actions 全绿)**：
    - 实测采用法典图鉴官方 R2 CAS v2 协议 + 双黑名单（19 万同人角色 233,989 词 + 官方画师 18,705 词）+ AST 嵌套权重清洗器（经 DS 20 样本质检迭代至 v3.1），新增 4 套标准分片包（`suozhang_n5` 1,847 条、`mengshen_r18` 351 条、`korean_packs_pure` 4,023 条纯内容去画师换角版、`composition_style` 64 条；全库累计 **25,355 条**，严格剔除社群共创/个人画风/AI杂图/R18G/韩文漫画）。
    - 新增剪枝共享中文词典 `dict/tag_zh_dict.json.gz`（融合 `ffdkj` MIT 对照表与法典词库，标准词典 18,122 词 + 长尾 69,224 词，仅前端展示、绝不发送）及 8 大分类去重高频标签库 `dict/danbooru_tags_curated.json.gz`（8,420 条，142.4 KB）。
  - **脚本模块化新增与联动 (`src/eggs/tag-zh-dict.js`, `src/eggs/moyutai.js`, `src/eggs/egg-ui.js`, `src/ui/modal-mount.js`)**：
    - 彩蛋区新增「⚡ 一键全拉 + 词典」、详情中文对照胶囊、与「🐟 送去摸鱼台」直达按钮。
    - 顶栏新增独立 `🐟 摸鱼台` 页签：主角积木（1~3 人自动脱默认服防撞衫 + NAI 5×5 画布站位 `centers` + 每角色独立负面 `UC`）+ 韩网/彩蛋卡中文胶囊单点删词/调权 + `ffdkj` 8,420 条中文找动作/穿搭/表情积木 + 7.8 万服装库换装与镜头芯片 + 可折叠进阶手改精修，支持直连智绘姬 `generate-image-request` / `generate-image-response`（0 LLM 消耗，兼容 NAI v4.5/v5 `Scene Composition:` 原生分角色）并在摸鱼台内直接显示成图与 12 张历史画廊。
    - 经 DeepSeek 代码审查修复全部 P0/P1/P2（防空保护、局部刷新不打断中文 IME、localStorage 瘦身、卸载清理零泄漏、NAI 分角色防孤立槽串色等）。
    - 在 `guide` 使用说明页、摸鱼台顶栏、彩蛋详情与分片仓 README 多处完整署名 [法典图鉴](https://novelai.quicktagcloud.com/)（Enter）、[ffdkj 对照表（MIT）](https://github.com/ffdkj/ffdkj-Danbooru_Tag-Chinese-English-Translation-Table) 与戒红所、梦神、拉风de茶、无间的种、凉夏之夜、Auto-NovelAI-Refactor (GPL-3.0)。
    - 新增 `tests/moyutai-tagzh.test.mjs`，全量自动化测试扩至 `19 / 19` 全绿。
- [x] **M2.6 · `v4.4.1` / `v4.4.2` 发布：智绘姬画风/参数无污染沙盒 + ComfyUI/SD 深度适配（已归档为回档分支 `backup/v4.4.2`）**
  - 新增「🎛️ 6. 智绘姬画风 & 参数沙盒」与 ComfyUI `AQT_comfyui` / `UCP_comfyui`、NAI `AQT_novelai` / `UCP_novelai` 覆盖。
- [x] **M2.7 · `v4.5.0` 发布：摸鱼台全面重做为仿 NovelAI 官网沉浸画室 + W.O.F 积木引擎 + 手机独立 App 双端 UI**
  - 模块化拆分为 `src/eggs/moyutai-engine.js`、`src/eggs/moyutai-style.js`、`src/eggs/moyutai.js`（全工程共 30 个业务子模块）。
  - **W.O.F 风格积木提示词（MIT 理念原生重写）**：单块开关、权重微调、归属全局或角色 1~3、随时 `✏️ 文本魔改`（仅改当前工作区副本，原彩蛋/原服装/原预设永远不污染，支持 `↺ 恢复原版` 与 `⭐ 另存为我的魔改积木`），并支持与 NAI 原味纯文本模式一键互切及 8.7 万词典中英文实时联想补全。
  - **仿 NAI 官网全屏沉浸画室 + 手机独立 App 布局**：电脑端切入摸鱼台自动扩宽至 `96vw×94vh`（暗夜靛蓝 + 暖鹅黄 Generate 按钮、左右栏可折叠、`🖼️ 纯享大图`、无边框全屏缩放灯箱、历史胶片条）；手机端铺满 `100vw×100dvh` 采用底部 5 页签 App 导航 + 吸底暖金快捷生成。
  - **智绘姬全配置自由中心 & 跨引擎 0 污染沙盒**：完整读取智绘姬全部引擎（NovelAI/ComfyUI/SD/RunningHub）与未激活配置档位（`*_profiles`）、全部工作流与隐藏开关，支持跨引擎临时借用并在出图/超时/异常/`beforeunload` 后 100% 原子恢复；仅读取用户本地智绘姬画风做可视化画风卡与本地封面（绝不内置外部画师/画风串）。
  - **实时发包透视镜**：支持 `[含画风后 ↔ 仅我的积木]` 与 `[中文对照 ↔ 实发英文]` 双切换，五色分段清晰呈现实际发给画图引擎的完整正负面。
  - 自动化单测扩展至 `21 / 21` 全绿，并通过 E2E 跨引擎仿真与 52 视图组合渲染烟雾测试。
- [ ] **M3 · 全站前端 UI 视觉升级与真机 SillyTavern / TT酒馆 联调**
  - 在「摸鱼台」功能落位后，统一优化顶栏多页签收纳布局、现代视觉卡片与手机端窄屏 `#fg_scope_bar` 触控体验。
  - 实测主线程 / Worker 切换 `scopeWorks` 与 `scopeMode` 时的缓存一致性。
- [ ] **M4 · 新功能迭代**
  - 在模块化后的清晰结构上按需叠加新功能（待根据真机体验收集需求）。
