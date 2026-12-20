# 同人图鉴 · 绿灯动态联动脚本（`fanwork-atlas-script`）

本仓库构建 SillyTavern 原生扩展和酒馆助手脚本，后者也用于 TT酒馆（TauriTavern）。云端数据包由 [`oju706/fanwork-atlas`](https://github.com/oju706/fanwork-atlas) 单独维护。

## 协作分工

- **数据侧（`oju706/fanwork-atlas`）**：负责角色/服装扩库、作品中文化与归并、系列作限定简称 `scopeAliases` 分批精编，按 `sharded-v1` 协议打包发版。
- **脚本侧（本仓库）**：负责扫描引擎、IndexedDB 冷热分片存储、Web Worker、UI/CSS 适配、自动化边界测试与酒馆助手一键导入 JSON 构建。

## 安装与摸鱼台使用说明

两种安装方式任选一种。沿用同一浏览器和酒馆地址可继续使用原来的设置与本地资源。

- **SillyTavern 原生扩展**　手动安装时，将 `manifest.json`、`dist/st-extension.js` 和 `dist/st-extension.css` 放入同一个扩展目录，保留 `dist/` 子目录。重载酒馆后，从魔棒菜单的「🎨 同人图鉴」或扩展设置抽屉打开面板。支持斜杠命令的宿主还可输入 `/atlas` 切换面板。原生版由酒馆管理扩展更新。
- **酒馆助手脚本**　从 [Releases 发布页](https://github.com/oju706/fanwork-atlas-script/releases/latest) 下载 `fanwork-atlas-v版本号.json`，或使用本地构建的「酒馆助手一键导入」JSON。在全局脚本管理中导入并启用，点击「图鉴绿灯」打开面板。

从 v6.2.0 起，两端同时加载时优先运行原生扩展。更早的助手脚本无法识别新锁，迁移前建议先停用旧脚本。

1. 确认智绘姬已配置生图引擎。在图鉴中打开「摸鱼台」，在「正面」写画面（或点 `🎲盲盒` / `📦素材` 5 合 1 抽屉原地拼装），在「负面」写排除项，在「角色」编辑每位角色的专属词。
2. 打开「实发透视镜」检查正负面，再点「生成」。手机端可在底部打开「实发」或切到画布与最高层无遮挡缩放灯箱。

### 调整正文生图预设

点底栏或顶部的「预设」即可查看智绘姬当前生效的正文生图预设。手机点顶栏齿轮进入设置，点「同人图鉴 ?」打开说明。开启「记住上次页签」后，在预设页关闭图鉴，下次打开可直接回到这里。

- 在可写的双核预设下，状态页会显示快捷卡。左右滑动第二行可切模式、气泡和末尾彩蛋，点「完整设置」调整轮换池、精确配比和多格高潮页。修改后下次生图生效。
- 打开和刷新都不会自动改动预设。发现互斥条目误开时，可点「修复门控」。若预设被其他请求共用、编辑器正在编辑或摸鱼台正在借用，请先解除占用再刷新。非双核预设在本阶段仅展示名称。
- 图鉴彩蛋开关决定是否注入素材。预设彩蛋开关决定是否启用末尾彩蛋规则。两者可独立调整。

### 酒馆助手版更新和回退

- 电脑进入「设置」，手机点顶栏齿轮。打开图鉴时默认每 24 小时检查一次 GitHub 最新正式版，可以关闭自动检查，也可以点「检查新版」。检查时不下载安装包。
- 查看更新说明后，点一次「确认更新」。图鉴会再次核对版本，下载并校验安装包，保存本机备份，然后通过酒馆助手更新当前脚本。等待重载和酒馆保存完成再离开。点「跳过此版」可停止提醒，手动检查会重新显示。
- 保留脚本 ID、所在文件夹、按钮、数据和自定义名称。自行编辑过的脚本正文会被替换。需要恢复时，在同一浏览器和酒馆地址点「回退到 v…」。回退恢复上一版脚本，沿用现在的设置和资源。清理站点存储、换设备或手工改写脚本可能使备份不可用。
- 已在 SillyTavern 1.19.1 与酒馆助手 4.13.0 的全局脚本中验证更新、保存、重载和回退，覆盖桌面及移动触控模拟。要求可用的 IndexedDB 和酒馆助手脚本读写接口。世界书脚本、多份相同 ID、安装包不匹配或无法备份时会停止。TT 酒馆和手机原生环境请以本机实际支持为准。
- 主图鉴、彩蛋和词典单独管理。在「云端资源中心」勾选需要的项目，再点「同步所选资源」。脚本升级不会重下这三类资源。

### 词典导入与加词

- 在「摸鱼台」点 `📖查词` 或顶部 `📦素材 → 📖词典` 即可原地打开 5 合 1 素材抽屉，无需跳页。
- 点右上角 `☁️同步` 可拉取云端最新 **12.3 万法典优先中英词典** 与 **16 大类 × 64 二级子分类 D 站词库**，也支持本地导入 `.json.gz` / `.json`：[中英词典](https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/dict/tag_zh_dict.json.gz) · [16×64 分类标签库](https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/dict/danbooru_tags_curated.json.gz)
- 搜中文或英文，选择「加到正面」或「加到负面」，点击结果即可实时回填英文标签；也可在正负面输入框直接打中文或半个角色名触发自动补全。

## 开源与原作者鸣谢

- **摸鱼台积木交互灵感**：参考开源项目 [W.O.F NAI Studio (`W.O.F_NAI_Launcher`)](https://github.com/z15087716457-stack/W.O.F_NAI_Launcher)（Fork 自 [Aaalice_NAI_Launcher](https://github.com/Aaalice233/Aaalice_NAI_Launcher)，MIT License），本仓库为 SillyTavern 浏览器环境纯原生重写实现。
- **彩蛋法典与配图素材来源**：整理自公开站点 [法典图鉴 · NovelAI 提示词（QuickTagCloud）](https://novelai.quicktagcloud.com/)（站长 **Enter**），感谢各位原作者与协作者：**一般所长（戒红所）**、**拉风de茶**、**梦神**、**无间的种**、**凉夏之夜**。
- **中文展示词典与分类词库**：仅用于前端中文阅读与检索，绝不发送中文至生图提示词；融合法典图鉴手工校对释义、[ffdkj Danbooru 中英文对照表（MIT）](https://github.com/ffdkj/ffdkj-Danbooru_Tag-Chinese-English-Translation-Table) 与 Auto-NovelAI-Refactor（GPL-3.0）。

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
├── manifest.json          # SillyTavern 原生扩展清单
├── src/                   # 模块化源码（零外部依赖装配）
│   ├── platform/          # SillyTavern 与酒馆助手的宿主 API 适配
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
├── update/atlas.json      # 版本标签下的更新文件，与正式版 JSON 附件保持相同字节
└── dist/                  # 原生扩展 JS/CSS、酒馆助手一键导入 JSON 与单文件 JS
```

## 常用命令

```bash
# 全模块独立语法检查
npm run check

# 同时构建原生扩展与酒馆助手脚本
npm run build

# 发布前重新构建，并同步生成 update/atlas.json
npm run release:prepare

# 构建完成后运行自动化测试
npm test
```

### 发布可原地安装的正式版

1. 同步修改 `package.json`、`manifest.json`、`src/script-meta.json` 和 `src/core/config.js` 中的版本，运行上面的构建与测试命令。
2. 把生成的 `dist/st-extension.js`、`dist/st-extension.css`、`update/atlas.json` 与对应源码一起提交。在该提交创建 `v主版本.次版本.修订号` 标签。
3. 发布 GitHub 正式版，将同一份 `update/atlas.json` 作为 `fanwork-atlas-v主版本.次版本.修订号.json` 附件上传，设为最新正式版。上传前后核对 SHA-256。不要改动已发布的标签或安装包。

客户端仅通过本仓库的 GitHub Releases 接口获取正式版和附件摘要。下载地址固定为该版本标签的 GitHub Raw，连接失败时尝试同标签的 jsDelivr。自定义资源地址不会影响脚本更新。脚本接口参考酒馆助手的 [脚本树接口](https://github.com/N0VI028/JS-Slash-Runner/blob/49d19ce4d63118a8dc77de104063bc6ccd83ae05/src/function/script.ts) 与 [脚本加载实现](https://github.com/N0VI028/JS-Slash-Runner/blob/49d19ce4d63118a8dc77de104063bc6ccd83ae05/src/panel/script/Iframe.vue)。
