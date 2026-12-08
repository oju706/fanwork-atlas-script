# 项目开发进度账本（PROGRESS.md）

> 每次开启新对话时，先读取 `AGENTS.md`、本文件与最近 `git log`，即可无缝衔接上一次工作。

## 当前基线状态

- **脚本最新版本**：`v4.3.5`（已打 tag 并发布 [GitHub Release v4.3.5](https://github.com/oju706/fanwork-atlas-script/releases/tag/v4.3.5)）
- **适配数据基线**：`2026.12.08-v5.35.0`（`190,095` 角色 / `15,059` 作品 / `78,975` 服装 / `73` 作品 `3,344` 条 `scopeAliases`）
- **自动化测试状态**：`tests/*.test.mjs` `13 / 13` 全部通过（覆盖 `scopeAliases` 全链路 + 本地 `v5.35.0` 真包契约 + 核心清洗/分类 + 独立 Worker 主从一致性 + 智绘姬/DNA/柏宝绘联动 + `dist/` 产物等价校验）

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

- [ ] **M2.5 · 独立「摸鱼台」（所长法典彩蛋 + 智绘姬联动娱乐生图工作台）**
  - **已拍板设计方案（2026-12-09 确认）**：
    1. **独立入口**：在主面板顶栏新增独立页签 **`摸鱼台`**（与原有「彩蛋」词库管理页分开），定位为酒馆写故事卡文/疲惫时的轻松扭蛋换装小玩具。
    2. **三槽扭蛋玩法**：角色槽（一键抓当前登场角色 / 19 万全库随机盲盒 / 搜索指定，自动提纯英文外貌 Tag）+ 情景槽（独立彩蛋仓 `oju706/egg-sharded-v2-`）+ 穿搭混搭槽（法典穿搭 / 图鉴 7.89 万服饰），支持单槽独立重摇与锁定，默认沙盒模式不污染当前聊天绿灯世界书。
    3. **智绘姬生图对接**：生图 API 调用与展示统一走智绘姬（`st-chatu8` `ctx.eventSource` 的 `generate-image-request` / `generate-image-response` 事件协议，参考本地 `E:\同人图鉴\st-chatu8-v3.2.4-dna正式版\st-chatu8\chatu8.js` 与 `E:\同人图鉴\st_chatu8.md`）。
    4. **双处醒目致谢与原作者署名**：在内置「使用说明」页与「摸鱼台 / 彩蛋页」显著标明彩蛋词库源自 **[法典图鉴 · NovelAI 提示词](https://novelai.quicktagcloud.com/?c=suozhang)**，当前仅接入原作者**「所长」**编纂分卷，版权归原作者所有并附原站直链。
- [ ] **M3 · 全站前端 UI 视觉升级与真机 SillyTavern / TT酒馆 联调**
  - 在「摸鱼台」功能落位后，统一优化顶栏多页签收纳布局、现代视觉卡片与手机端窄屏 `#fg_scope_bar` 触控体验。
  - 实测主线程 / Worker 切换 `scopeWorks` 与 `scopeMode` 时的缓存一致性。
- [ ] **M4 · 新功能迭代**
  - 在模块化后的清晰结构上按需叠加新功能（待根据真机体验收集需求）。
