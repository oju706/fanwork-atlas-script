# 同人图鉴 · 绿灯动态联动脚本（`fanwork-atlas-script`）

SillyTavern（酒馆助手）与 TT酒馆（TauriTavern）动态绿灯联动脚本的独立工程仓库，与云端数据包仓库 [`oju706/fanwork-atlas`](https://github.com/oju706/fanwork-atlas) 分离维护。

## 协作分工

- **数据侧（`oju706/fanwork-atlas`）**：负责角色/服装扩库、作品中文化与归并、系列作限定简称 `scopeAliases` 分批精编，按 `sharded-v1` 协议打包发版。
- **脚本侧（本仓库）**：负责扫描引擎、IndexedDB 冷热分片存储、Web Worker、UI/CSS 适配、自动化边界测试与酒馆助手一键导入 JSON 构建。

## 目录结构

```text
fanwork-atlas-script/
├── docs/                  # 数据侧与脚本侧交接文档、进度账本 PROGRESS.md
├── src/                   # 模块化源码（零外部依赖装配）
│   ├── core/              # 配置、状态、scopeAliases 派生、分类法、文本清洗、索引与扫描引擎
│   ├── worker/            # 独立 Web Worker 扫描源码（scan-worker.js）与主线程通信桥
│   ├── storage/           # IndexedDB 冷热分片读写、云端 sharded-v1 差分同步与导入导出
│   ├── ui/                # 独立主样式表 styles.css、悬浮球、#fg_scope_bar 胶囊栏与各类抽屉面板
│   ├── eggs/              # 独立生图彩蛋引擎与树形目录图片墙 UI
│   ├── integrations/      # 世界书写入、智绘姬/DNA 联动、柏宝绘只读自检、主同步流与扩展总线
│   ├── entry/             # 实例生命周期与启动入口
│   ├── assembler.js       # 零依赖模块装配器
│   └── fanwork-atlas.js   # Node 动态加载入口（兼容热重载单测）
├── scripts/               # 自动化构建脚本（逐模块语法校验 + 红线审计 + 输出单文件 JS 与酒馆助手 JSON）
├── tests/                 # 自动化单元测试、Worker 主从一致性测试与真实数据包契约校验
└── dist/                  # 构建产出目录（含酒馆助手一键导入 JSON 与单文件 JS）
```

## 常用命令

```powershell
# 全模块独立语法检查
& 'E:\env\node.exe' scripts/build.mjs --check-only

# 运行全量自动化测试（13 项：含 v5.35.0 真包契约、独立 Worker 与联动层测试）
& 'E:\env\node.exe' --test 'tests/*.test.mjs'

# 构建单文件 JS 与酒馆助手一键导入 JSON
& 'E:\env\node.exe' scripts/build.mjs
```
