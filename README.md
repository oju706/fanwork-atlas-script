# 同人图鉴 · 绿灯动态联动脚本（`fanwork-atlas-script`）

SillyTavern（酒馆助手）与 TT酒馆（TauriTavern）动态绿灯联动脚本的独立工程仓库，与云端数据包仓库 [`oju706/fanwork-atlas`](https://github.com/oju706/fanwork-atlas) 分离维护。

## 协作分工

- **数据侧（`oju706/fanwork-atlas`）**：负责角色/服装扩库、作品中文化与归并、系列作限定简称 `scopeAliases` 分批精编，按 `sharded-v1` 协议打包发版。
- **脚本侧（本仓库）**：负责扫描引擎、IndexedDB 冷热分片存储、Web Worker、UI/CSS 适配、自动化边界测试与酒馆助手一键导入 JSON 构建。

## 安装与摸鱼台使用说明

1. 从 [v4.5.4 发布页](https://github.com/oju706/fanwork-atlas-script/releases/tag/v4.5.4) 下载 `fanwork-atlas-v4.5.4-tavern-helper.json`，在酒馆助手的脚本管理中导入并启用。
2. 确认智绘姬已经配置生图引擎。点「图鉴绿灯 → 摸鱼台」，在「正面」写画面，在「负面」写排除项。在「角色」编辑每位角色的专属词。
3. 打开「实发透视镜」检查正负面，再点「生成」。手机端可在底部打开「实发」或切到画布。

### 词典导入与加词

- 在「摸鱼台」顶栏点「📖 词典」，也可从「素材 → 词典」进入。
- 点「云端同步」可下载中英释义与分类标签库。点「从文件导入」可选择 `.json.gz` 或解压后的 `.json` 文件。 [中英词典](https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/dict/tag_zh_dict.json.gz) · [分类标签库](https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/dict/danbooru_tags_curated.json.gz)
- 搜中文或英文，选择「加到正面」或「加到负面」，点击结果即可插入英文标签。也可在正负面输入框里输入中文，选补全结果。

## v4.5.4 修复记录

完整的 [修改说明与维护交接](CHANGELOG.md)。

- 修复工作台分页点击和输入框失焦造成的首击丢失。正负面即时更新预览，生成使用当前稿。旧版整稿覆盖现在可直接编辑，也可切回积木拼接。
- 修复关闭或删除角色后服装和动作串位。删除人物后，原本明确绑定到该人物的积木可从下拉框重新绑定。NAI V4.5 分角色发送上限为 6，V5 为 18。
- 修复连续点击可能重复发送的问题。失败、停止等待或超时会释放生成状态并恢复本次生图借用的智绘姬配置。
- 接通角色正文、服装正文和彩蛋分片读取。独立词典入口可同步、导入、查词并向指定正负面框添加英文标签。

### 给维护者

- `src/eggs/moyutai.js` 处理页面事件、素材读取和发送。请求事件为 `generate-image-request`，全局正负面使用 `prompt` 和 `negative_prompt`。
- `src/eggs/moyutai-engine.js` 按原槽索引分派角色素材，输出连续的角色编号，并组装 `Character n UC`。`src/eggs/tag-zh-dict.js` 加载和缓存中英释义及分类标签库。

## 目录结构

```text
fanwork-atlas-script/
├── src/                   # 模块化源码（零外部依赖装配）
│   ├── core/              # 配置、状态、scopeAliases 派生、分类法、文本清洗、索引与扫描引擎
│   ├── worker/            # 独立 Web Worker 扫描源码（scan-worker.js）与主线程通信桥
│   ├── storage/           # IndexedDB 冷热分片读写、云端 sharded-v1 差分同步与导入导出
│   ├── ui/                # 独立主样式表 styles.css、悬浮球、#fg_scope_bar 胶囊栏与各类抽屉面板
│   ├── eggs/              # 独立生图彩蛋引擎、中文词典对照与摸鱼台积木生图工作台
│   ├── integrations/      # 世界书写入、智绘姬/DNA 联动、柏宝绘只读自检、主同步流与扩展总线
│   ├── entry/             # 实例生命周期与启动入口
│   ├── assembler.js       # 零依赖模块装配器
│   └── fanwork-atlas.js   # Node 动态加载入口（兼容热重载单测）
├── scripts/               # 自动化构建脚本（逐模块语法校验 + 红线审计 + 输出单文件 JS 与酒馆助手 JSON）
├── tests/                 # 自动化单元测试、Worker 主从一致性测试与摸鱼台沙盒校验
└── dist/                  # 构建产出目录（含酒馆助手一键导入 JSON 与单文件 JS）
```

## 常用命令

```bash
# 全模块独立语法检查
node scripts/build.mjs --check-only

# 构建单文件 JS 与酒馆助手一键导入 JSON
node scripts/build.mjs

# 构建完成后运行自动化测试
node --test "tests/*.test.mjs"
```
