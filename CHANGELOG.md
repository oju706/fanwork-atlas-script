# v6.15.12 双面背面交互清晰化、同轮不撞大类自动分签与限定自选大类池轮换（兼容双核 37）

- **【P0 · 同轮不撞大类抽签 + 统一模式多张自动分签】**（`src/director/dual-core.js`、`src/director/bridge.js`）：
  - `drawDoujinFromBag` / `drawDoujinFromCats` / `rollUnifiedDoubleBackGenres` 支持同轮大类去重（`usedCats`）：从全 16 类 320 题或限定多类池同轮抽 `K` 张背面时，只要 `K <= 可选大类数`，**严格保证每张图抽自不同大类**；超出可选大类数后退回保证题材不重样；
  - **🌐 全部背面统一** 模式下开启自动抽签且背面张数 `>= 2` 时，自动抽齐 `K` 份不同大类/不同题材的签存入 `globalRolledGenres`，向 `#00` 注入 `🎯背面#1 ~ #K` 独立题材指令，并在生图完成后自动整体轮换新签。
- **【P0 · 新增「🎯 限定自选大类池」轮换模式】**（`src/director/dual-core.js`、`src/director/panel.js`）：
  - 在全局与 `#1~#K` 槽位自动抽签下拉新增 `custom`（🎯 限定自选大类池），支持在 16 大本子流派中自由多选勾选（至少保留 1 类），仅在勾选的大类内不重复轮换且同轮优先不撞大类。
- **【P1 · 导演台双面设置 4 项交互与逻辑修复】**（`src/director/panel.js`、`src/director/director.css`）：
  - 切到 **🎯 逐张独立指定** 时，下方全局风味与本子题材区默认收起为「⚙️ 全局默认兜底 ▾」折叠条，避免与 `#1~#K` 独立卡同屏打架；
  - `#1~#K` 卡片改为双行结构（第 1 行 `#i + 风味徽章 + 操作按钮`，第 2 行完整展示池标与题材全文不再截断成 `…`）；
  - 开启自动抽签时不再把随机题材塞进自定义输入框，改为独立的只读预览条展示本轮 `#1~#K` 已抽签题材；
  - 多格模式下背面标题与快捷按钮单位统一为 `页`（`正片给几页配背面`、`1 页 / 2 页 / 3 页`、`全部配背面 (N页)`）。
- **【P1 · `pri双核全体验37` 零改动无感兼容】**（`docs/help-pack.json`、`tests/v6150-double-back-and-help-pack.test.mjs`）：
  - 同步外置说明包基线至 `6.15.12-p37`（`pri双核全体验37`），所有新双面能力仅通过既有 `#00` 变量槽与门控结构注入，**预设 37 无需任何修改**。

# v6.15.11 双核 36 × DNA v4.4.1 运行态稳定性与边界全闭环修复

- **【P0 · `@equip` 删楼/回档幽灵武器清理与 DNA 双向闭环】**（`src/director/wardrobe-snapshots.js`、`src/director/wardrobe-casting.js`、`src/director/wardrobe-continuity.js`）：
  - 新增 `role.baseWeaponEquipment` 锁存初始基线；删楼回档后 `reconcileTimeline` 精确恢复至剩余最新楼层或初始基线并同步回写 `Chatu8DNA`；修复 `wardrobeLockBaseWhenNoDna=false` 下 `@equip|none` 被旧 DNA 武器反写，以及非 reroll 续写时 `clearEquip` 未压空残留 DNA 武器的问题。
- **【P0 · 双面盲盒 `per_slot` 风味跟随对齐防静默丢题材】**（`src/director/panel.js`）：
  - 槽位抽签（`v23-db-slot-roll` / `v23-db-roll-all`）、选洗牌大类、填专属题材或从 320 题材库定向点选时，若当前生效风味非本子档自动切为 `secret_spicy`；显式锁非本子风味时 UI 禁用本子专属控件并在摘要区准确提示。
- **【P1 · 双核 36 彩蛋双面让路、多格 `<double_back>` 对白换行恢复与自由配张数上下界】**（`src/director/dual-core.js`、`src/director/nai-text.js`）：
  - 清除 `gen >= 36` 彩蛋双面与单格挂件中的旧版禁令，放行 `comicYield` 让路为 `🗯️分格小漫` 后的 2~4 格双面小漫；
  - `nai-text.js` 补扫 `<back_scene>` / `<back_prompt>` 并在 `splitNovelAITextBlock` 对尾段连续多行重复 `Text:` 归一化为标准 `\n\n` 多气泡块（100% 保留原有单后置分界线行为）；
  - 重写 `computeRotBoundsForScope` 在 `sCounts / mCounts` 下的自由池精确上下界。
- **【P2 · 配额跨设备保 `ratio`、320 题材库定向写槽与衣柜台账 `⚔️` 武器分类】**（`src/director/dual-core.js`、`src/director/panel.js`、`src/director/wardrobe-ui.js`）：
  - 非默认比例在配额尾标附带 `|ratio=` 无损回读，超额截断芯片显式展示生效张数并基于生效值递减；320 题材库支持点选直接写入全局或 `#1~#K` 槽位；衣柜台账补齐 `equip` 统计、筛选与 `⚔️` 图标。

# v6.15.10 全面对接 pri双核全体验36 与 DNA 档案库 v4.4.0（多格双面 × 320本子题库 × 逐张独立背面 × 载体自由配张数 × 武器装备DNA）

- **【P0 · 双核 36 多格漫画与分格小漫双面解封】**（`src/director/dual-core.js`、`src/director/panel.js`）：
  - `gen >= 36` 时对 `多格_纯漫画 / 多格_拍立得 / 多格_明信片 / 多格_轮换`（自动扣除 `m_folio` 手札页）与 `🗯️分格小漫` 彩蛋全面放开 `<double_back>` 一页完结 2~4 格番外/同人本子多格小漫，旧预设（`gen = 32~35`）100% 保持原单格行为零回退；多格背面 `>= 3` 页提前预警防截断。
- **【P0 · 16 大本子流派 320 题库 + 背面 #1~#K 逐张独立指定 + 洗牌袋自动换签】**（`src/director/dual-core.js`、`src/director/bridge.js`、`src/director/panel.js`、`src/integrations/chatu8-sns.js`）：
  - 内置 `DOUJIN_GENRE_LIBRARY`（16 类 × 20 题 = 320 题紧凑编码）与数字索引洗牌袋（0% 跨轮连重、同轮零撞题），支持全局与 `#1~#K` 逐张独立配置卡（手机端默认折叠一行摘要），生图完成按 `reqId` 去重并排除 `ch-llm-execute-response` 防双推。
- **【P0 · 轮换载体自由精准配张数与 Q 版小表情精准解禁】**（`src/director/dual-core.js`、`src/director/panel.js`、`src/director/profiles.js`）：
  - 支持对已勾底盘/载体单独锁张数（`sCounts / mCounts`）且未锁项自动补齐剩余张数，通过尾标在 `#00` 无损往返并提示超额截断；跨载体 `<sns_replies>` 仅禁社交顶栏头像框，放行气泡旁无框 Q 版小表情反应头 `chibi inset`。
- **【P0 · 门控结构向前自适配（32~999）与双核 36 三档下装校准】**（`src/director/bridge.js`、`src/director/profiles.js`、`src/ui/guide-loader.js`、`src/director/dual-core.js`）：
  - 移除单代锁放行 `p32~p999`；`buildWardrobeGlobalVars` 对齐胸肩 `portrait` 全裁与半身 `upper body` 留腰裙裤仅裁画外腿袜鞋。
- **【P0 · 对接 st-chatu8-dna v4.4.0 第 18 字段 `武器装备DNA` 与 `@equip` 跨楼持久桥】**（`src/director/wardrobe-snapshots.js`、`src/director/wardrobe-continuity.js`、`src/director/wardrobe-dna-bridge.js`、`src/director/wardrobe-casting.js`）：
  - 仅切前两竖线解析 `@equip|角色名|武器1{...}；装备1{...}` 完整保留内部 `|` 结构符，支持 `< v4.4.0` 旧版 DNA 静默剥离降级、外部 DNA 手改回流与无 DNA 世界书 `【⚔️武器装备】` 兜底。

# v6.15.9 全面对接 pri双核全体验35（放行 gen=35 × 服装全局专规防劣化对齐）

- **【P0 · 双核 35 全面放行】兼容 `pri双核全体验35`（`gen = 35`）并保持 32/33/34 零回归**（`src/director/profiles.js`、`src/director/bridge.js`、`src/ui/guide-loader.js`、`docs/help-pack.json`）：
  - `DirectorProfiles` 分享码/方案校验与 `DirectorBridge.applyProfile` 自动切卡守卫放行 `gen <= 35`；
  - 说明包升级至 `6.15.9-p35`（`presetBaseline: "pri双核全体验35"`），`GuidePackLoader` 同时兼容 `p32 ~ p35`。
- **【P0 · 对齐双核 35 画风防劣化】消除服装全局专规与主题配方对 `#00` 的反向覆写**（`src/director/dual-core.js`、`src/director/wardrobe-themes.js`）：
  - `buildWardrobeGlobalVars` 的 `peekQuotaLine` 与 `lingerieQuotaLine` 移除「俯身撑桌」引导并明确封杀双人同俯趴桌面死角，显式允许看脸 `portrait / upper body` 近景按 `#15` 裁掉画外 `50cm short skirt` 等下装袜词防镜头退远糊脸；
  - 走光/内衣走光/泳装全局专规与 `selectThemeRecipeByGender` 统一取消「母件与细节段双重刷两遍 `1.1::print::`」，改为在母件单次自然顺移写出防贴纸感吞画风（同时保留原衣标志图案与轻材质质感、禁洗成纯色素布）。
- **【P1 · 自动化回归】补齐 `v6159` 回归测试覆盖 `gen = 35` 全链与防劣化专规验收**（`tests/v6150-double-back-and-help-pack.test.mjs`）。

# v6.15.8 手机端藏品相册顶栏裁切与全屏遮罩全面修复

- **【P0 · 藏品相册手机端定位修复】根治相册顶栏/关闭按钮被切出屏幕顶部与暗色遮罩失效**（`src/integrations/chatu8-folio.js`、`src/integrations/chatu8-folio.css`）：
  - 修正外层遮罩 `#fg_bound_album_mask` 错挂 `data-tt-mobile-surface="fullscreen-window"` 的缺陷，对齐主面板改为外层遮罩 `backdrop`、内层 `.fg-album-dialog` 挂 `fullscreen-window`，并改用 `getMountRoot()` 挂载；
  - 强制锁定 `#fg_bound_album_mask` 全视口固定定位（`position: fixed !important; top/left/right/bottom: 0 !important; width: 100vw !important; height: 100dvh !important; margin: 0 !important; transform: none !important; overflow: hidden !important`），接入四向安全区（`env(safe-area-inset-*)` / `--tt-inset-*` / `--tt-ime-bottom`）与 `visualViewport` 实时视口同步（关闭时自动清理监听）；
  - 手机端（`<= 768px`）改为顶部对齐（`align-items: flex-start`），给 `.fg-album-hd` / `.fg-album-bar` 加 `flex-shrink: 0`、详情工具栏 `.fg-album-stage-bar` 加 `flex-wrap: wrap`，并阻断弹窗内 `touchmove`/`wheel` 冒泡防滚动穿透。
- **【P1 · 相册筛选、空态引导与并发竞态修复】**（`src/integrations/chatu8-folio.js`）：
  - 筛选栏新增 `🔄 双面` 胶囊，支持一键筛选所有双面图藏品；
  - 当前角色暂无收藏但全部收藏非空时，明确提示并给出「查看全部收藏」直达按钮；
  - 新增 `renderSeq` 版本护栏防止异步 IDB 读盘乱序或关闭后写入已移除节点，并为损坏手札 XML 补充原图兜底渲染。
- **【P1 · 同源遮罩隐患批量加固】**（`src/integrations/chatu8-bilingual.js`、`src/ui/theme.js`）：
  - 同步修正智绘姬双语对比手机抽屉遮罩 `.fg-c8bi-mobile-mask`、完整 AI 回复弹窗与 Danbooru 外链确认遮罩的 `backdrop` 标记、`!important` 全视口锁死与 `getMountRoot()` 调用。

# v6.15.7 全面对接 pri双核全体验34（多题材本子 IF × 单双多人自由定员 × 本子战袍面板）

- **【P0 · 双核 34 三维本子变量契约】支持 `背面本子题材 × 背面本子人数 × 背面本子服装` 正交变量**（`src/director/dual-core.js`、`src/director/bridge.js`、`src/director/profiles.js`、`src/director/features.js`）：
  - `DirectorDualCore` 新增 `capabilities.spicyVars`（`gen >= 34`）、`SPICY_FIELDS / SPICY_GENRES / SPICY_CASTS / SPICY_ATTIRES`、`sanitizeSpicyCustom` 与 `buildSpicyRule`，完整兼容 `gen = 32`（纯单人去 POV）、`gen = 33`（双槽无脸男 NTR）与 `gen = 34`（7 档题材＋40 字自定义 × 4 档单/双/多人定员 × 6 档本子战袍）三代预设零回退；
  - `DirectorProfiles` 放行 `sourceGen <= 34` 并支持 3 个新字段写入方案与分享码，`DirectorBridge` 放行 `view.gen <= 34` 自动切卡并在 `refreshUniversalAttach` 透传当前 `#00` 本子变量。
- **【P1 · 导演台可视化面板】双面盲盒卡片按需展开三维选择器与自定义题材输入框**（`src/director/panel.js`）：
  - 检测到 `pri双核全体验34` 且正片或彩蛋启用 `🎲 智能三混 / 🔥 表正经·里暗骚` 时，自动展示「🔥 本子题材（7 档 + 自定义框回车/点按应用）」「👥 背面人数（4 档）」「👙 本子战袍（6 档）」，并支持直接手改 `#00` 双向回显；完整保留 `v6.15.4` 全单格双面扩围排版与 `v6.15.5` 推文双收藏双向同步。
- **【P2 · 说明包升级与回归覆盖】说明包升级至 `6.15.7-p34` 且加载器兼容 `p32 ~ p34`**（`src/ui/guide-loader.js`、`docs/help-pack.json`、`tests/v6150-double-back-and-help-pack.test.mjs`）。

# v6.15.6 全面适配 pri双核全体验33（NTR 双槽无脸男本子 IF 与方案/绑定放行）

- **【P0 · 双核 33 兼容修复】解除 `gen = 32` 上限拦截**（`src/director/profiles.js`、`src/director/bridge.js`）：
  - 将导演台方案校验 `sourceGen` 上限与角色卡绑定方案自动切换守卫 `view.gen` 上限同步升级至 `33`，修复在 `pri双核全体验33` 下保存/导入自定义导演方案失败及切角色卡无法自动应用绑定方案的问题。
- **【P1 · 协议按代同步】`gen >= 33` 自动切换新版 `secret_spicy` 变量规则**（`src/director/dual-core.js`）：
  - 保留 `gen <= 32` 既有纯单人第三人称 `spicyRule` 向下兼容；检测到 `pri双核全体验33`（`gen >= 33`）时，正片与彩蛋 `doubleRule` 自动同步为双槽 `<back_char_2>` 无脸牛头人实体躯干锚定（直写纯英文 Tag 禁编未注册宏）、四大本子特色羞耻战袍池＋端庄身份信物及三大苦主在场修罗场钩子，与 `#16/#42` 100% 同频。
- **【P2 · 说明包向前兼容】外挂说明包加载器兼容 `p32 / p33` 基线**（`src/ui/guide-loader.js`、`docs/help-pack.json`）：
  - 放宽 `GuidePackLoader` 版本与 `presetBaseline` 校验以同时接纳 `p32` / `p33`（`pri双核全体验32` / `pri双核全体验33`），`help-pack.json` 保持 `6.15.6-p32` 向下兼容老版本在线更新。

# v6.15.5 推文双面双收藏双向同步、去 POV 防鬼手与杂志标题槽防污染

- **【P0 · 运行期 Bug 修复】推文双面卡双收藏按钮双向同步 + 零冷读懒水合**（`src/integrations/chatu8-double-image.js`、`src/integrations/chatu8-sns.js`）：
  - `⑦动态推文` 与 `<double_back>` 同卡共存时，将推文头 `.sns-toolbtn` 与背面底栏 `.fg-db-star-btn` 统一接入同一份双面收藏状态机（`bindSave`），点击任一按钮收藏或取消均实时同步双侧状态，彻底消除二次点击重复入库与状态打架；
  - 修复刷新页面后推文头 `☆ 收藏` 永不水合恢复的问题：冷挂载继续严守 0 次 IDB 读取红线，悬停推文区或图卡时单次去重懒水合双按钮，移动端无悬停直点也会先等待水合完成再切换，同步修复 `pointerenter` 紧接 `click` 的并发水合竞态。
- **【P1 · 协议与新版预设对齐】`secret_spicy` 去 POV 防鬼手 + 杂志封面防标题槽污染**（`src/director/dual-core.js`、配套新版 `pri双核全体验32.json`）：
  - 正片与彩蛋 `spicyRule` 全面同步新版预设，移除单人 `solo` 背面易诱发 V5 虚空断手的 `pov / pov hands` 写法，改为纯第三人称镜头与角色自手动作并在 `<back_uc>` 压制 `pov hands, disembodied limb`；
  - 补齐 `⑤风味杂志 / 杂志封面` 背面禁搬末尾 `no humans` 标题定位槽条款，配套采用已修正 `#17 单格_推文_开` 挂件顺序的新版 `pri双核全体验32.json`。

# v6.15.4 全单格载体双面解封与导演台防双高亮优化

- **【P0 · 载体口径统一】除 `📔 秘藏手札` 与多格漫画外，全部单格载体支持双面纯图**（`src/director/dual-core.js`、`src/director/panel.js`、`docs/help-pack.json`、配套新版 `pri双核全体验32.json`）：
  - 解封 `✨ 大头贴/雾面`、`🎮 ADV底栏`、`📕 风味杂志`、`🐦 动态推文`（正片 8/9 单格模式与彩蛋 7/10 载体全部可配双面，仅物理冲突的 `秘藏手札/整页笔记` 与 `多格漫画/分格小漫` 保持单面）；
  - 正面为推文卡时，协议与预设同步明确背面画无框正比纯插画（不拆左上 Q 版头像槽）且 `<double_back>` 写在 `<sns_replies>` 之前；
  - 彻底修正账单张冠李戴问题，仅在确实勾选秘藏手札时提示秘藏手札单面张数。
- **【P1 · 交互细节】消除按钮双高亮与彩蛋开关挤行**（`src/director/panel.js`）：
  - `[ 全部配背面 (N张) ]` 动态显示当前上限并自动折叠 `>= 上限` 的重复数字按钮，保证任意张数下最多只有唯一一个高亮项；
  - 将 `− [ X ] / N 张 +` 步进器移至「正片给几张配背面」标题行右侧，与上方「正片张数」排版统一，`🎁 彩蛋也配背面` 独立成行清晰区分。

# v6.15.3 双面正背面零遮挡底栏、1~N 自由步进防截断与彩蛋 DIY 全链路恢复

- **【P0 · 视觉体验】双面纯图正反面 0 遮挡图下外置底栏**（`src/integrations/chatu8-double-image.js`、`.css`、`src/integrations/chatu8-polaroid-back.js`、`src/eggs/egg-engine.js`）：
  - 移除正面右上角常驻悬浮角标 `.fg-db-tag`，改为图片正下方独立极细单行底栏 `.fg-db-dock`：正面仅显示极简「↺ 翻看背面」小按钮，背面未生成时居中显示「生成背面画面」，背面出图后图内按钮彻底清零，操作条（`↩ 正面 · 重画背面 · ☆ 收藏 · 相册`）收至图片下方单行底栏；同步将 `.fg-db-dock` 纳入 `isChatu8TriggerButton` 隔离表，杜绝误触发彩蛋轮换。
- **【P0 · 直觉计数】废除「干净图」黑话，1~N 自由步进防 8+ 正片爆表**（`src/director/dual-core.js`、`src/director/panel.js`）：
  - 安全默认维持 `2 张`，解除 `[1,2,3,30]` 写死限制，改为 `1 张 / 2 张 / 3 张 / 全部配背面` + `− [ 可输入数字 ] / N 张 +` 自由步进器（超上限按钮自动灰显且乐观步进 0 延迟联动）；点「全部配背面」按当前上限存具体张数防日后拉高正片时静默爆表，总提示词偏长（`>=12` 份或背面 `>=5` 张）自动给出截断预警；
  - 同卡新增一键 `🎁 彩蛋也配背面` 开关，重写 `doubleHint` 为正片/彩蛋分账式清晰账单；轮换协议明确优先挑选可双面载体凑满配额。
- **【P1 · 里暗骚破锁】升级 `secret_spicy`「不存在的本子 IF / 背德另一面」规则**（`src/director/dual-core.js`、`docs/help-pack.json`）：
  - 与新版 `pri双核全体验32.json` 对齐：解封晴天原场地锁与 DNA 外衣 `visible` 锁，保底 `nsfw, rating:questionable` 直至 `explicit`。
- **【P1 · 零砍 UI】恢复完整分组小标题与彩蛋 DIY 全链路自定义**（`src/director/panel.js`、`src/director/bridge.js`、`src/eggs/egg-storage.js`、`src/eggs/egg-engine.js`、`src/eggs/egg-ui.js`）：
  - 恢复 `画外互动` 卡片分区小标题；修复彩蛋页「前往调整 ›」直跳 `🎁 末尾彩蛋` 工作区；
  - `预设 → 🎁 末尾彩蛋` 补全全部 5 档彩蛋独立双面风味，新增「✏️ 自定义本轮彩蛋命题」（持久化生效，清空恢复随机）与「去自定义 ›」直达入口；
  - `🎁 彩蛋` 首屏恢复并升级「✏️ 自定义彩蛋 & 引导语」卡片（支持纯中文/中英混写原样直传绿灯、绑定专属载体、「📌 仅锁定下轮」与「💾 存入自定义包并选用」IDB+配置双落盘持久化、内联「改引导语 ▾」），三通道 `微调 ▾` 明确更名为 `自定义% ▾`。

# v6.15.2 根治双面背面丢失、里暗骚定级锚点与彩蛋双面三选一

- **【P0】根治五类「丢失背面」根因**（`src/integrations/chatu8-sns.js`、`src/storage/sns-store.js`、`src/integrations/chatu8.js`、`src/integrations/chatu8-double-image.js`）：
  - 同场景普通图先点生图时通过 `hasSharedSceneBtn` + `!isReservedForAnotherBtn` 防止偷挂相邻未出图双面卡；解除双面图的同段消歧与顺序兜底禁令，补齐唯一残余 1 对 1 槽位兜底、跨 `<p>` 空 `span`/`<br>` 穿透、`!rawLink` 预绑恢复及重画原画时评论楼位置维持；
  - 区分 `ch-llm-execute-response` 单图改写，防止局部 `🪶` 改写触发 `Double.accept` 清空同楼其余双面卡或冲掉 `#fg_db_actual` 统计；`Double.accept` 同步兼容 `c.bd`/`c.kd` 防宏展开误删；
  - 放开 `doubleBack` 卡片的 `memCardMap` 热缓存与 `persist=true` 时的 `ST_Fanwork_SNS_DB` 备份（保持冷挂载 0 IDB 红线），缓存恢复时自愈回写 `msg.extra` 确保 `face.live() === true`；
  - `Double.parseXml` 增强容错，兼容圆括号/全角逗号/`.5` 简写坐标、`<back_character_N>` 及省去 `back_` 前缀子标签、漏闭合 `</double_back>` 与中文 `横图`（`1216x832`）。
- **【P1】里暗骚定级锚点、精准轮换配额与彩蛋双面互斥三选一**（`src/director/dual-core.js`、`src/director/panel.js`）：
  - `doubleRule` 为 `secret_spicy` 增补硬锚点（背面保底 `nsfw, rating:questionable`，真空/失守上 `explicit`，禁退回清纯 `sfw` 微滑肩带）；
  - `computeCleanSingleSlotBounds` 按已勾载体循环不连刷精确计算干净槽位上下界，重写 `doubleHint` 为清晰直白的正片/彩蛋/正背面账单；
  - 末尾彩蛋双面改为互斥三选一按钮组（`关闭` / `🃏 塔罗牌背` / `🎲 智能三混`），点击已亮项可立即熄灭关闭，点击风味一步联动生效。
- **【P2】双面收藏按分支主键隔离与整卡悬停水合**（`src/storage/bound-vault.js`、`src/integrations/chatu8-double-image.js`）：
  - 新增 `Chatu8BoundVault.hasDouble(key)` 按分支主键精确查删，移入整卡 `api.stage` 即触发惰性水合，避免重画背面版本后收藏串卡。

# v6.15.1 双面盲盒容错增强、服装宏展开与说明包热更兼容

- **双面图提示词与图床容错**（`src/integrations/chatu8-double-image.js`）：未处于智绘姬启用列表但在全库存在实际标签的服装宏主动展开防裸发 JSON，优化模糊打分防假重名；`parseXml` 放宽支持 0 角色纯风景/塔罗、无花括号坐标、漏 `</prompts>` 闭合与中文/大写 `<size>` 兜底，并保留含 `Text:` 的 NAI 换行；`upload()` 改用 O(1) 切片兼容带参 MIME DataURL 与多用户非 `user/` 图床路径。
- **双面收藏闭环与界面避让**（`src/integrations/chatu8-double-image.js/.css`、`src/storage/bound-vault.js`、`src/integrations/chatu8-folio.js`）：支持正/背面按钮惰性水合（保持 200 卡冷挂载 0 IDB 读取红线）与二次点击取消收藏；相册对先收藏正面、背面尚未生成的双面卡显示 `🔄 待画背` 角标与友好提示；正面 `.fg-db-tag` 改至 `top: 8px; right: min(58px, 24%)` 避开顶中额头/刊头与右上翻角热区，桌面悬停显影、触屏保持轻显。
- **外置说明包热更与细节打磨**（`src/ui/guide-loader.js`、`docs/help-pack.json`、`src/integrations/chatu8-polaroid-back.js`、`src/director/bridge.js`、`src/director/panel.js`）：解除版本号严格绑定支持 `p32` 热更与 6 小时静默刷新，浏览器单文件版跳过本地 404，致谢链接安全转可点击 `<a>`；双面卡剥离 `.skin-warm` 并标为 `data-fg-pb-mode="double"`；打开导演台帮助改用 `capture({ readonly: true })` 只读不写盘。

# v6.15.0 双核 32 双面盲盒与按需说明

- 双面图的正面正常生成。翻面只读已有图片，点击「生成背面画面」或「重画背面」后才调用智绘姬。原图优先保存到酒馆图床，上传失败时缓存至本机。
- 导演台显示正片、彩蛋和背面的提示词数量。正片基础张数保持原值，可手动改为 4 张并撤销。多格正片不启用双面，独立干净彩蛋可启用。
- 藏品相册可切换正反面。使用说明移至 `docs/help-pack.json`，保留离线导演台帮助。

# v6.14.7 长聊天主线程卡顿与多图滚动掉帧专项性能优化

- **【P0 · 性能】根治长聊天 `sweepKnownSnsFloors` / `resolveAndMountImg` 重复正则哈希与 IndexedDB 读盘风暴**（`src/integrations/chatu8-sns.js`）：
  - 新增按钮指纹 `WeakMap` 缓存（`getButtonDigests`），按钮 `dataset.link` 未变时二次访问 O(1) 零正则重算；
  - `sweepKnownSnsFloors` 改为一趟建立 `#chat > .mes` 楼层索引表，待绑定批次按 `targetFloorId` 定向扫描不再拖全聊天老楼陪跑；已挂齐且未出新图的楼层（`settledFloorCache`）前置 O(1) 短路跳过整层扫描（新图出炉立即失效，100% 保留真主自动追回）；
  - `scanFloorElement` 同楼一次提取按钮/容器/指纹供全楼图片共享，新增纯原画否定缓存（`plainSkipCache`），已核实无卡的纯原画不再重复查盘；40 楼 × 7 图压测单次扫描冗余正则哈希 `1,960 → 0`、冗余 IDB 事务 `280 → 0`。
- **【P1 · 渲染】3D 背签静止态减负，消除长聊天多图滑屏掉帧**（`src/integrations/chatu8-polaroid-back.js` / `.css`）：
  - 精简 `clipCorner` 去掉 4 个冗余 `calc(100% - 0px)`；移除 `.fg-flip-inner` 静止态常驻 `transition: clip-path`（仅在悬停切角 220ms 内通过 `.peel-anim` 临时启用过渡，销毁时清理定时器）；为 `.fg-pb-stage` 增加 `contain: layout style` 隔离全页重排。

# v6.14.6 定位与推文丢失全链路根治 · 5 道工程防线与智绘姬实机物理仿真

- **【P0 · FIX 01】免疫 `Text:` / 宏展开 / 词表替换的骨架指纹 `skeletonDigest`**（`src/integrations/chatu8-sns-protocol.js` / `src/storage/sns-store.js`）：
  - 新增紧邻剥离版 `stripDynamicTextAndMacros` 与 `skeletonPromptForDigest`（精准剔除 `Text:` 动态文案、`{{user}}/{{char}}` 宏与非 ASCII 替换词，绝不跨场景词吞并导致不同推文撞哈希），同步净化 `sceneDigest`，并以短键 `kd` 落盘与接入 mem/IDB 索引。
- **【P0 · FIX 02】重写左右双指针 `@poster / @reply` 解析器 + 尾随裸推文救援**（`src/integrations/chatu8-sns-protocol.js`）：
  - 右端优先剥离点赞列、左端按特征消费可选元数据，3~9+ 列（省 `-`、无账号、正文含 `|`）全部保住完整正文零静默误删；`imgRe` 兜底捕获紧贴 `</image>` 后的裸 `@poster/@reply`，未闭合块遇下一卡片标签即截断不互吞。
- **【P0 · FIX 03 & FIX 04】两阶段预绑定、同段头插倒置免疫、正彩硬隔离与双防偷门禁**（`src/integrations/chatu8-sns.js`）：
  - 废除怕智绘姬同段头插倒置的 `sourceIndex !== btnIndex` 硬杀锁；`prebindButtonsInDoc` 升级严格两阶段（Pass 1 全楼高置信指纹认领并标记已知纯原画退场，Pass 2 受 `isReservedForAnotherBtn` 保护跑模糊兜底），保留 `requestId` 归属互斥防抢占；
  - 读取 `<font color="steelblue">[标题]</font>`（含跨 `<p>` 兼容）产出 `domEggHint` 实现正片与彩蛋硬隔离，放宽末段头插簇 `isTerminalClusterSlot` 识别。
- **【P1 · FIX 05】打通 Iframe 楼层宿主反查与跨 `<p>` 段落锚点回溯**（`src/integrations/chatu8-sns.js`）：
  - 新增 `resolveFloorContext`（跨 `iframe.contentDocument` 反查宿主 `.mes[mesid]`）与 `queryFloorAll`，`btnMatchesAnchorText` 支持跳过标题前缀与跨 `<p>` 回溯。
- **【P1 · FIX 06】修复导演台全载体评论楼模板缺失、单格轮换指令冲突与专场过滤**（`src/director/dual-core.js`）：
  - 抽离共享 `buildSnsRepliesXmlExample` 补齐 `<sns_replies>` 完整标签与 6/8 列示例，消除全载体挂件激活时的「严禁输出 `<sns_replies>`」自相矛盾禁令；手札专场（`单格_手札 / 多格_手札`）自动豁免，非拍立得专场自动跳过默认 `polaroid` 背签注入。
- **【P2 · FIX 07】5 道永久工程防线与智绘姬实机物理仿真回归集**（`AGENTS.md` / `tests/v6146-positioning-and-sns-loss.test.mjs` / `tests/v610-architecture-slimming.test.mjs`）：
  - 固化 5 道防复发规范，新增 `simulateStChatu8FloorInsertion` 实机物理仿真回归集覆盖同段三图倒置、宏/词表替换、全列数残缺 `@reply`、Iframe 水合与导演协议零冲突。

# v6.14.5 根治跨段落乱序生图串背面 / 串推文评论全链路补丁

- **【P0 · BUG 06】修复 `extractButtonAndMes` 越段偷抓前文未生图按钮（串背面头号真凶）**（`src/integrations/chatu8-sns.js`）：
  - 改用感知 `TextNode` 的 `previousSibling` 紧邻回溯：遇非空正文文字或已见按钮后的 `<br>` 立即截断，绝不再跨段落偷抓前文尚未点生图的按钮；兼容双层 `.st-chatu8-collapse-wrapper` 与 `<p>` 尾按钮结构。
- **【P0 · BUG 07】全路径实施「同楼一卡一容器」互斥 + 真主出图自动追回错挂背签与评论**（`src/integrations/chatu8-sns.js` / `chatu8-polaroid-back.js`）：
  - 新增 `unmountPolaroidBackFromContainer`、`unmountCardFromContainer` 与 `reclaimCardFromOtherContainers`，真主精确命中时自动卸载同楼其他容器上错挂的卡背与评论（物归原主），并为 `sceneDigest` / `getMemCard` / `getIdbCard` 补齐同楼互斥与序位兼容校验。
- **【P1 · BUG 08】禁止部分出图态下用容器序号冒充全楼 `btnIndex`**（`src/integrations/chatu8-sns.js`）：
  - 当全楼存在多颗按钮且仅部分出图（`allContainers.length !== allBtns.length`）且 `!btn` 时，`btnIndex` 强制置 `-1`，杜绝跳着点生图按下标错绑第 1 张图卡背。
- **【P1 · BUG 09】修复 `findSingleUnmountedBonusEgg` 误把通用图片折叠框当彩蛋区**（`src/integrations/chatu8-sns.js`）：
  - 移除 `inCollapse` 误判，改用 `compareDocumentPosition` 硬核验：只要容器后方 DOM 仍存在任何生图按钮，即判定非最末位彩蛋并拒挂。
- **【P1 · BUG 10】`sns-store` 补齐 `totalBlocks`（`tb`）持久化编解码**（`src/storage/sns-store.js`）：
  - 修复读回后 `totalBlocks` 恒为 `undefined` 导致的总张数门禁失效。
- **【P2 · BUG 11】防模型漏写 `</image>` 跨块吞并 `<polaroid_back>` + 关闭开关完整卸载背签**（`src/integrations/chatu8-sns-protocol.js` / `chatu8-sns.js` / `chatu8-polaroid-back.js`）：
  - `imgRe` 增加 `(?!<image\b)` 边界防跨块吞并；`unmountAllCards` 同步调用 `unmountAllPolaroidBacks` 完整还原原图。
- **【性能瘦身】清理 `resolveSyncSkinPlan` 冗余全量计算**（`src/director/wardrobe-casting.js`）：
  - 移除 `v6.14.4` 后不再消费的 `fullPositive` / `keepOcSummary` 重复计算，进一步降低 `resolveFloorContinuityPlan` 开销。

# v6.14.4 残余漏洞修复补丁（同人标签去重 · 背签真切角与离屏动画修复 · 分片皮套兜底）

- **【P0 · BUG 01】消除 DNA `同人标签` 与 UI 发送预览的三重复（发色 / 瞳色 / 发型 / 保留原创）**（`src/director/wardrobe-dna-bridge.js`）：
  - `runBeforeSendHook` 严格改用 `forDnaFanwork: true` 纯净身份串 `rp.skinFanworkPrompt`（仅留 `角色tag, 作品tag, alternate costume` 与非发瞳修正词及 `uc:`），不再与下方 `patch.head` 重复发送发色/瞳色/发型或拼接 `保留原创`；
  - `buildEffectiveSendPreview` 同步改走 `CastingMatch.buildFacePlan(..., { forDnaFanwork: true })` 并对齐 `[🎭皮套已锁定]` / `[🌟真同人本尊]` 格式，所见即所得。
- **【P1 · BUG 02】修复 3D 背签离屏自动拍平后该卡永久丧失过渡动画变 0ms 瞬移**（`src/integrations/chatu8-polaroid-back.js`）：
  - 移除 `flatten(true)` 对闭包变量 `reduced` 的污染，改由 `animate(target, snap)` 局部参数控制瞬时归平，滚回视口后翻面过渡完整保留。
- **【P1 · BUG 03】修复 3D 背签四角卷角在深色聊天背景下米白实心三角穿帮**（`src/integrations/chatu8-polaroid-back.js` / `.css`）：
  - 以固定 8 顶点八边形 `clip-path: polygon(...)` 动态真切当前激活角透出真实聊天底色，移除不透明 `--paper` 伪遮盖三角并将 `.fg-peel::after` 折页脊线对齐至 `M0 100L100 0`（翻转过 `d >= 0.38` 自动释放 `clipPath = 'none'`）。
- **【P2 · BUG 04】补齐分片词库 `@cast` 换脸与冷启动 `skinMetaSnap` 回填及世界书防真空兜底**（`src/director/wardrobe-casting.js`）：
  - `auditionGroups` 补齐 `tags`，`buildWardrobeRelayPayloadAsync` 读出 `skin` 后自动回填缺失 `skinMetaSnap`，`@cast` 绑脸/退回同步写入或清除 `skinMetaSnap`；`buildIdentityRelayPart` 增设 `dnaIdentityReady` 校验，同步皮套串为空时世界书自动兜底输出。
- **【P2 · BUG 05】跨环境单测兼容 + 背签 `fromCorner` 合成点击复位**（`tests/v6143-egg-and-pb.test.mjs` / `src/integrations/chatu8-polaroid-back.js`）：
  - 预设 31 联调测试支持 `FG_PRESET31_PATH` 与多路径探测并在缺失时自动 `t.skip`；舞台消费角标拖拽后的合成 `click` 时立即复位 `fromCorner = false`。

# v6.14.3 彩蛋联动全链路修复 · 四角 3D 背签升级 · DNA 优先去重与状语/原衣串修复

- **【高优 · BUG 01】修复 2~5 张彩蛋下「手选指定 / 复用历史 / 换一条 / 屏蔽」被 0ms 覆盖丢失**（`src/eggs/egg-engine.js` / `egg-storage.js` / `egg-ui.js` / `sync-controller.js`）：
  - 新增 `eggPadBundleToCount` 保底补槽；手选/复用固定前排后自动补齐剩余槽位，`ensureActiveEggForSync` 尊重已锁定手选槽；发送历史完整留存 `bundleSnapshot`，多槽单槽替换与屏蔽均精准保留未动槽位。
- **【高优 · BUG 02】修复改主题权重/概率/魔改后已上膛彩蛋不重抽与自动生图漏冲刷**（`egg-engine.js` / `egg-ui.js` / `sync-controller.js` / `chatu8.js`）：
  - 彩蛋规则配置变更触发 `180ms` 防抖自动重抽并标脏，全多槽+魔改纳入 `sigEgg` 去重签名；生图前拦截门禁即使在零主角色库时也会先冲刷最新彩蛋配置。
- **【高优 · BUG 03】修复导演台开启彩蛋不同步记忆载体与高亮漂移**（`src/director/dual-core.js` / `bridge.js` / `panel.js`）：
  - 开启彩蛋时自动将 `directorV23` 记忆载体/同轮混抽规则一次性落盘 `#00` 并同步张数，面板高亮实时对齐 `#00` 真实状态，不再被后续切文字开关冲回 `纯画作`。
- **【体验 · BUG 04】新增彩蛋双开关联动提示与一键开启入口**（`src/eggs/egg-ui.js` / `src/director/panel.js`）：
  - 当「彩蛋库已开」但「预设彩蛋未开」时，彩蛋页展示琥珀预警徽标（`⚠️ 绿灯已备妥 · 预设彩蛋未开`）与 `⚡ 一键开启预设彩蛋` 快捷按钮。
- **【中优 · BUG 05】修复 `单格_推文` 专场漏写「翻背面」通用画外互动挂件协议**（`src/director/dual-core.js`）：
  - `buildSingleProtocolVars` 移除 `单格_推文` 提前 return 导致的协议遗漏，首次捕获即可自动将 `<polaroid_back>` 同步入 `#00`。
- **【升级 · FEAT 06】3D 翻面背签引擎全面升级至四角全向翻面 + 通用 UR 虹彩扫光 + 可选半程定格**（`src/integrations/chatu8-polaroid-back.js` / `.css` / `dual-core.js` / `panel.js` / `help-data.js`）：
  - 重构支持左上/右上/左下/右下 4 角全向点按与跟手拖拽翻面，修复 6 项物理细节（悬停微翘复位、无捕获降级、滚动/切页复位、角标防透传）；
  - 新增折角自动收纳金线角饰、立刃双色纸芯厚度边、全卡通用青紫粉 UR 虹彩扫光；
  - 新增「📌 拖拽半程定格」选项（**默认关闭**，可在导演台翻背面区按需开启，带 90° 死区自动弹离、全页单卡互斥与 `IntersectionObserver` 离屏归平，静止态严格保持 `transform: none` 零常驻 3D 合成层，总体积控制在 26.48 KiB）。
- **【优化 · FEAT 07】DNA 优先单源发送去重，大幅削减冗余 Token**（`src/director/wardrobe-dna-bridge.js` / `wardrobe-casting.js`）：
  - 启用 DNA 发送时，`beforeSend` 直接以完整 `[🎭皮套已锁定] ... | 保留原创: ... | uc:...` / `[🌟真同人本尊] ...` 覆写 `同人标签`，中转世界书省去重复皮套与已锁定服装行，且未出场 DNA 角色与退役非当前旧形态全部 0 Token 跳过；关闭 DNA 发送时无缝恢复全量世界书兜底。
- **【高优 · BUG 08】拦截「轻声 / 低声 / 沉声」等状语误抓为角色并自动清理旧档污染**（`src/director/wardrobe-casting.js`）：
  - 扩充说话人禁用语素表并新增 `prunePollutedGhostRoles`，打开聊天或扫描时静默清净历史残留的假角色与其 `floorSnapshots` 污染键。
- **【中优 · BUG 09】原衣底档参考分层取槽去重，杜绝混入发瞳词与中文包装头**（`src/director/wardrobe-casting.js`）：
  - `buildPrototypeColorReference` 改为分层优先读取原始服装槽，彻底避免 `上半身服装串` / `下半身服装串` 导致双倍复读与发色瞳色词串味。

# v6.14.2 大白话界面与说明重做

- **【体验优化】重写拍立得 5 档与图片额外彩蛋的全部界面文案与说明**（`dual-core.js` / `panel.js` / `features.js` / `help-data.js` / `modal-mount.js`）：
  - 拍立得 5 档改名为更直白的「🎭 看气氛自动换 / ✒️ 严肃无贴纸 / ✨ 清爽轻点缀 / 💖 满框贴纸风 / 🤍 纯白框无字」，并在按钮下方实时展示当前所选款式的一句话白话说明（底层预设值不变，100% 向下兼容）；
  - 「画外双互动挂件」改名为「🔄 图片额外彩蛋（翻背面 & 图下评论区）」，理清「哪些图可翻背面看彩蛋」「图片背面写什么」「哪些图下方加角色评论区」三组选项与实时说明，将「✨ 正面花纹角饰」归位至翻背面设置行；
  - `?` 帮助弹窗实时诊断改显中文大白话（不再暴露 `polaroid / random / tweet` 英文代码），同步对齐搜索别名与设置页开关文案。

# v6.14.1 纯 BUG 修复补丁（纯背签 0ms 挂载修复 · 怪物抓人与人形领主解锁 · 旧楼快照防复活 · 仅女角防误伤男配）

- **【致命 · BUG 01】修复单独输出 `<polaroid_back>` 翻面背签被 0ms 同步秒删**（`src/integrations/chatu8-sns.js`）：
  - 将 `hasCardPayload` 上移至 `pruneStaleBatches` 前，统一接入 `pruneStaleBatches`、`resolveAndMountImg` 与 `sweepKnownSnsFloors`（按绑定容器去重计数），纯 `<polaroid_back>` 异步 DOM 挂载与落盘恢复 100% 正常。
- **【高优 · BUG 02】修复怪物抓人正则误吃台词引号/主谓残句 + 解除人形领主怪物位单向死锁**（`src/director/wardrobe-casting.js`）：
  - 定名框抓人剔除对话引号 `「」` 并拦截不安全语素；裸名+威压动词按前缀动作词截断且尾词最长优先，彻底消除 `小心那头深渊魔龙`、`众人看见深渊魔` 等假角色；
  - 提炼 `resolveIsNonHumanMonster()` 并在 `@look` 入库与 DNA 权威对齐中双向刷新 `role.isNonHumanMonster`，人形领主回传 `1girl/1boy` 立即解锁借脸与换装。
- **【高优 · BUG 03】修复 DNA 手动建档/手改后翻回历史旧楼重画仍被旧 `floorSnapshots` 覆盖**（`wardrobe-casting.js` / `wardrobe-continuity.js`）：
  - `reconcileRoleWithAuthoritativeDna` 清理旧 `base` 时同步调用 `bumpIntent(role)` 并清理全部楼层快照的旧 `outfits.base`；`C.decide` 补充无 `source` 旧快照与新 DNA 冲突拦截。
- **【高优 · BUG 04】修复「二游皮肤/泳装 + 仅女角」误伤未知性别男配与「中年男性 / 男·25岁」性别识别**（`wardrobe-casting.js` / `chatu8-dna.js`）：
  - 移除 `outfitChoice` 对未知性别（`genderBit === 0`）在主题皮肤下的无条件放行；`genderMaskOf` 补齐年龄修饰前缀与 `· / -` 分隔符。
- **【中优 · BUG 05】修复旧楼补画被其他无关角色后续快照误拦**（`wardrobe-casting.js`）：
  - `hasNewerOutfit` 的 `laterSnaps` 判定改为按当前角色名/本名组精准过滤。
- **【体验 · BUG 06】修复西幻简称转圆点全名时的快挑栏双卡与手动借脸迁移**（`wardrobe-casting.js`）：
  - `isRetiredPureBaseKey` 增加同本名圆点前缀键判断，`onExternalDnaChanged` 与 `runDnaMigration613` 实时同步 `store.activeDnaForms`，`inheritPureBaseWardrobeToOrigForm` 支持唯一非封印圆点形态迁移手动绑脸与非 `base` 衣架且不污染权威 DNA。
- **【工程 · BUG 07】构建脚本兼容 Node 18+**（`scripts/build.mjs`）：
  - `dist/st-extension.js` 终检统一使用 `--check --input-type=module`。

# v6.14.0 全载体双互动挂件（曲面斜翻 6 款卡背盲盒 + 免拆槽评论楼）、拍立得正剧五档与非杂兵怪物建档（联动 pri双核全体验31）

- **【特性一】全载体画外双互动挂件（`<polaroid_back>` 盲盒背签 + 免拆槽 `<sns_replies>` 评论楼）**（新增 `src/integrations/chatu8-polaroid-back.js` / `.css`，更新 `chatu8-sns-protocol.js` / `chatu8-sns.js` / `sns-store.js` / `dual-core.js` / `panel.js`）：
  - 移植精修版「贝塞尔曲面卷角 ➔ 斜对角轴整卡 3D 腾空翻面」物理引擎与极简正面轻角饰（支持点击与跟手拖拽，静止态 `transform: none` 0 常驻 3D 合成层、0 `backdrop-filter`、0 `#send_textarea` 耦合）；
  - 完整落地 `story / duet / ng / tcg / market / scratch` 6 款差异化盲盒皮肤（黑芯相纸背 + 暖白亚麻背签双纸底、`duet` 双色微倾抢笔互怼、`tcg` UR/SSR 切换、`~~涂黑透光~~` 与银粉刮刮乐卡内闭环），默认「🎲 三档随机轮流」禁同轮连刷与复述正文；
  - `<polaroid_back>` 与 `<sns_replies>` 支持全载体同图双挂（遇 `<folio_note>` 自动让路），非推文卡 0 `chibi inset` 拆槽。
- **【特性二】拍立得「✒️ 正剧锋芒」与「🎭 随剧情自动切」五档体系**（`src/director/dual-core.js`）：
  - 扩充 `POLAROID_TIERS` 至 5 档，战斗/潜行/悬疑/悲情自动切无贴纸深炭钢笔字；「纯净无字」单独开字时回退至无贴纸「正剧锋芒」钢笔字。
- **【特性三】非杂兵怪物保底抓人、Mode O 7 槽非人 DNA 建档与双豁免**（`src/director/wardrobe-casting.js` / `wardrobe-dna-bridge.js`）：
  - 支持定名框与唯一称号+威压动词抓取不说话的 BOSS/契约巨兽，硬过滤量产杂兵；扩展非人解剖取证词、7 类非人物种精准归类与「无性别/异种」推断；纯非人怪物自动跳过动漫配脸并豁免二游皮肤/泳装/走光（不误伤猫耳娘等 `1girl/1boy` 亚人）。
- **【特性四】原生联动 `pri双核全体验31.json`**（`dual-core.js` / `panel.js` / `features.js`）：
  - 接通 `{@setvar::通用画外互动挂件协议::...@}` 宏槽位，通过 56 组合门控守恒（`46 / 39` 条，`repairs: 0`）验证。

# v6.13.4 后台并发/旧楼补画建档、二游皮肤性别过滤、多形态别称归口与 DNA 权威接管收官版

- **【P0 · 根因 01～03】后台生图并发推进新楼 & 翻回旧楼补画不再丢档**（`src/director/wardrobe-casting.js` / `wardrobe-dna-bridge.js`）：
  - `requestValid()` 改为基于目标楼前缀分支指纹 `S.matchesFrame` 判活，下游追加新楼不再作废后台生图回包，目标楼或上游楼层 Swipe/编辑/删除仍立即拦截；
  - 放行后台 `runSync` 自动预建的无手改空壳角色合并，仅拦截玩家手动删改冲突；
  - 非末尾楼改用「缺档补建、无新推进、有新不覆」时间线单调合入规则：新角色/新形态正常补建入主库与 `Chatu8DNA`，后续未画该角色则自动设为 `[当前]`，后续已画更新形态/冬装则补建为 `[非当前]` 且绝不倒退覆写新楼衣服与场景。
- **【P1 · 根因 04】二游皮肤、泳装与「🎲 随机抽皮肤」全面打通性别筛选**（`wardrobe-casting.js` / `panel.js` / `features.js` / `wardrobe-ui.js` / `dual-core.js` / `bridge.js`）：
  - 预设页与衣柜抽屉在二游皮肤与泳装下全程露出「只改女角 / 只改男角 / 男女都改」选择栏，底层 `outfitChoice` 与 `#00` 泳装专规同步遵守生效性别，随机抽皮肤自动按生效性别过滤并在切性别时清理越界 `overrideViaGlobalRandom`。
- **【P0/P1 · 根因 05～06】多形态别称按本名组归口防自撞 + 隐藏退役纯本名幽灵废卡**（`chatu8-dna.js` / `wardrobe-casting.js` / `wardrobe-ui.js`）：
  - `dnaNameIndex()` 与本地 `aliasText` 按 `base` 归口判重并统一映射至 `[当前]` 激活形态，消除同角色多形态共享别称/西幻简称自撞清空；
  - 快挑栏与衣柜「仅本聊天」自动过滤已分裂退役的无后缀纯本名旧壳。
- **【P1 · 根因 07】推文评论与翻页手札跨楼同张数防截胡**（`src/integrations/chatu8-sns.js`）：
  - `pendingBatches` 绑定 `targetFloorId`，`matchPendingBlock` 与 `findSingleUnmountedBonusEgg` 增设同楼硬门禁，彻底阻断 DOM 空窗期同张数旧楼误绑新楼互动卡。
- **【P0 · 根因 08】多圆点西幻全名首圆点对齐 + DNA 手动建档秒级接管 + `MIGRATION_REV_6134` 旧档自愈**（`wardrobe-dna-bridge.js` / `chatu8-dna.js` / `wardrobe-continuity.js` / `wardrobe-casting.js` / `wardrobe-snapshots.js`）：
  - `splitRoleForm`、`dnaForm`、`getDnaRole` 首圆点双向对齐 `st-chatu8-dna v4.3.1`；
  - 接通 `registerOnChange` 实时接管 `record / edit / restore / form` 外部事件，秒清 `lastRelay`、过渡 `lookParts`、未锁旧错误 `base` 衣架、当楼旧快照残留及无 DNA 时期 `auto` 自动借脸，`C.decide` 防反向覆盖，并随 `MIGRATION_REV_6134` 为历史污染存档提供静默自愈。

# v6.13.3 兼容敏感词 Emoji 替换正则楼层定位 + 双核 30 代放行

- **【P0】楼层定位第 4 级兼容谐音 / Emoji 词级替换正则**（`src/director/wardrobe-continuity.js`）：
  - 当智绘姬正则对正文局部词做敏感词替换（如 `岁 → 🎄`、`少女 → ♀🧒🏻`）且未命中第 3 级正则缓存时，不再因个别替换词导致整楼被 `indexOf` 一票否决而判成 `restricted` 静默丢弃 `<wardrobe_save>`；
  - 在同一次单趟遍历中增加有序句读分段匹配兜底（按自然段与句读切分 `≥ 6` 字片段，放宽长度下限兼容 Emoji 增宽，要求有序累计命中 `≥ 48` 字且覆盖率 `≥ 72%` 且全聊天唯一命中，继续严格拦截乱序、重复段、跨楼拼接与重复楼层），确保衣柜与 `Chatu8DNA` 档案库稳定入库。
- **【P2】导演台原生放行 `pri双核全体验30`**（`src/director/bridge.js` / `src/director/profiles.js`）：
  - 将自动应用方案与方案校验的双核代数上限放宽至 `32`（内置方案默认 `sourceGen: 30`），无缝支持 30 代预设。

# v6.13.2 长对话提速、衣柜回传修复与 ToolCall 开关

- **【P0】消除 UI 点击/切页卡顿（`chatSummary` 零角色推演 / 零 DNA 查询）**（`src/director/wardrobe-casting.js` / `wardrobe-ui.js`）：
  - 新增轻量只读 `resolveLiveSceneSummary(store)` 专供 `chatSummary()` 与衣柜背景卡使用，不再调用全量 `resolveFloorContinuityPlan`，400 楼 + 60 多形态规模下单次耗时由 `69~109 ms` 降至 `< 2 ms`，`Chatu8DNA.listRoles / getRole` 调用均为 `0` 次。
- **【P0】`WardrobeSnapshots.timeline()` 增量缓存 + 移除常驻整楼大文本**（`src/director/wardrobe-snapshots.js` / `wardrobe-continuity.js` / `wardrobe-casting.js`）：
  - 引入单楼 `WeakMap` 增量指纹缓存与整表复用，未改动楼层直接 O(1) 复用指纹；移除 `frame.body` 常驻内存改为 `bodyLen + bodyHash` 惰性回读核对；同轮内透传复用 `frames`。
- **【P0】DNA 多形态索引短期缓存与迁移时机收敛**（`src/director/wardrobe-dna-bridge.js` / `wardrobe-casting.js`）：
  - 在 `WardrobeDnaBridge` 增加 `400 ms` 短期版本化索引缓存（写入、`onChange`、切聊天自动失效），收敛 `inheritPureBaseWardrobeToOrigForm` 触发时机，单轮后台同步 `Chatu8DNA.listRoles` 调用由 `44 次` 降至 `≤ 2 次`。
- **【P1】拆分 `loadInternal` 消除单轮 4~5 次全店深拷贝**（`src/director/wardrobe-casting.js` / `sync-controller.js`）：
  - `getChatStoryMode`、`filterGreenlightHits`、`resolveBoundCanonHits` 及 `reconcileTimeline` 改用内部归一化缓存引用，外部 `loadChatStore` 保持防御性深拷贝。
- **【P1】搜索输入 `120 ms` 防抖 + IME 组词保护 + 衣柜列表局部重绘**（`src/director/wardrobe-ui.js` / `panel.js`）：
  - `#fg_wd_search` 与 `[data-dir-qc-filter]` 接入 `120 ms` 防抖与 `isComposing / compositionend` 保护；衣柜搜索仅局部更新 `#fg_wd_crew_list` 而不销毁重建整个弹窗 DOM。
- **【P2】两处边界加固**（`src/director/wardrobe-casting.js` / `wardrobe-dna-bridge.js`）：
  - `captureCandidateSnapshot` 补齐 `chatKey = currentKey()` 默认值与 `verifiedTarget` 判空；
  - 新建空聊天直接初始化 `migrationRev / dnaMigrationRev = 613`，`reconcileLegacyDnaSceneOwnership` 仅对旧档一次性执行；全新 `613` 空档中玩家先于 `@scene` 在 DNA 手填的未锁背景不再被静默清空。
  - 复核后补齐楼层缓存释放、DNA 形态切换后的失效处理、返回副本隔离和搜索框焦点保护。输入法组词或关闭抽屉会取消待执行的旧搜索。
- **问题 08 · P0 · 修复 ToolCall 混合回包吞档**
  - 当正文只有 `<think>` 时，全文查看器、衣柜、推文与手札仍可读取工具参数中的 `buffer_content`。重叠正文会去重，独立推理字段只供查看。兼容紧跟 `</images>` 的评论块。
- **问题 09 · P0 · 兼容智绘姬裁剪状态栏后的楼层定位**
  - 未传楼号时，按原文清洗全等、智绘姬正则缓存全等、自然段顺序匹配依次查找。最后一级要求至少 16 字，重复楼层须有经过校验的操作目标才能写入。最新楼正常同步衣柜与 DNA，历史楼只更新快照。
  - 修复同一回包先写外貌、道具再选角时，前一条指令使后一条被误判为过期的问题。请求发出后的手动修改仍受保护。
- **功能 10 · P1 · 导演台跨预设 ToolCall 7＋1 开关**
  - 在「💾 方案与工具」切换全开兼容或全关提速，通用预设也有快捷按钮。只修改 7 条固定引导的 `enabled`，全关时同时关闭可选的 #01 强制工具。全开后可单独切换 #01。
  - 半开时显示黄色告警，可一键归位。条目不完整或不符合识别条件时隐藏。支持一步撤销、保存方案和分享导入，旧方案不会改变工具状态。搜索「工具」「提速」「ToolCall」「强制工具」可直达。

# v6.13.1 红队热修 + `pri双核全体验29` 原生对齐

- **修复生图前拦截门控时序反转（P0）**（`src/integrations/chatu8.js` / `src/director/wardrobe-casting.js` / `src/director/wardrobe-continuity.js`）：
  - 防抖期或同步期内收到 `ch-llm-image-gen-request` 时，改为先通过只读 `peekIsHistoricalRequest` 判定是否非历史重画，等待 `runSync` 跑完后再单次调用 `Chatu8SnsRuntime._onLlmRequest(p)` 采样最新 `continuityPlan` / `roleRevisions`（避开重复 `reqId` 判废），并启用 `forceRewrite + injectIfMissing` 强制将最新衣柜中继令写入 `p.prompt`，根治自动生图/刚改设置即发出上一楼旧指令及新角色 `@look / @save / @cast` 被丢弃的问题。
- **修复 `v6.12.0` 老档 DNA 背景卡死 + 背景锁双向同步（P0）**（`src/director/wardrobe-dna-bridge.js` / `src/director/wardrobe-casting.js` / `src/director/wardrobe-ui.js`）：
  - 兼容升级前无 `sceneState.owner` 的老存档：未加锁的旧 DNA 场景自动认领并按当前有效背景覆盖或清零，同时完整保留已认领后的外部手改保护；
  - `updateChatScene({ locked })` 锁定/解锁同步调用 `dnaApi.patchScene({ isLocked })`，UI 卡片与摘要条合并展示 DNA 锁定态。
- **修复多形态纯本名旧键并发冲突与皮套修饰词遗漏（P1）**（`src/director/wardrobe-casting.js`）：
  - `resolveFloorContinuityPlan` 存在明确激活子形态计划时直接覆盖纯本名入口；`requestPayload` 按 `baseName·formName` 去重并共用 `buildIdentityRelayPart` 补齐变貌暂停、`保留原创:` 与 `uc:` 排异词。
- **修复多形态同发去重误删 `上半身外貌串`（P1）**（`src/director/wardrobe-dna-bridge.js`）：
  - 显式按真实源字段依赖校验 `STR_FIELD_DEPS`（`上半身外貌串` 依赖 `头部DNA + 上半身DNA`，`上半身服装串` 依赖 `上半身服装 + 头部DNA + _stripHeadPrefix`），避免不同发色/头部形态误省略合成外貌串。
- **`pri双核全体验29` 对齐与 3 处体验优化（P2）**（`src/director/bridge.js` / `profiles.js` / `wardrobe-casting.js` / `sync-controller.js`）：
  - 放行 `gen = 29` 预设自动切方案（`view.gen > 29`、`sourceGen: 29`）；`sceneTtl()` 改为 `0 < gen < 29` 返回 8 轮、`gen >= 29` 返回 6 轮，并新增轻量化缓存 `DirectorBridge.getPresetGen()` 消除频繁全量扫表；
  - 修复 `bindRoleSkin` 残留旧缓存键为 `skinCacheKey(...)`；保留后台自动同步 0 Toast，恢复手动点击「强制重新扫描」时的 Toast 完成提示。

# v6.13.0 意图优先跨楼接力重构 + Chatu8DNA v4.3.1 多形态直连 + 纯原创闭环与老存档无感升级

- **意图优先跨楼接力与分支指纹时间线对账**（`src/director/wardrobe-continuity.js` / `wardrobe-snapshots.js` / `wardrobe-casting.js` / `sync-controller.js`）：
  - 全新纯裁决引擎 `WardrobeContinuity` 按楼层正文指纹与前缀分支指纹校验快照归属，删楼、编辑、划卡与回退分支后自动裁剪失效高楼幽灵快照，不再将新聊楼层误判为历史旧楼；
  - 历史旧楼重画遵循「玩家当前意图优先」：`intentRev` 变化、已切穿衣模式、衣架已锁或标脏时 100% 按当前新面板出图，不再强行塞入旧楼旧模式衣服左右互搏；
  - 智绘姬发送事件层与正文读取层双层无侵入剥离 `<wardrobe_save>`，切断前 N 层历史回执对下一楼的穿衣/借脸串味；单刷旧楼时事件内存即时替换目标楼层中继令，与 DNA `beforeSend` 钩子保持 100% 同楼层视野。
- **全面对接 `Chatu8DNA v4.3.1`（`apiVersion: 2`）与 `pri双核全体验28`（`gen = 28`）**（`src/director/wardrobe-dna-bridge.js` / `bridge.js` / `profiles.js` / `wardrobe-ui.js`）：
  - 支持三通道多形态激发（关键词激发、衣柜角色卡 `🧬 形态` 胶囊 0 Token 切换 + `📌 同发` 强行并发、可选常驻 Top 3 备选形态）及多形态同发自动拆部位去重（含 `衣服小细节` 双重防重）；
  - 整轮回执合并后按形态单次提交 DNA（防跨形态串档），接入 `getStatus`、`isAliasBanned`、`registerOnChange`；同步 `pri双核全体验28` 代数上限与 `#00` 过时 `questionable` 专规静默自愈。
- **「🏞️ 本场背景」与「🎒 临时道具」可视化 + 未锁背景 6 AI 楼自动淡出**（`wardrobe-ui.js` / `panel.js` / `wardrobe-casting.js`）：
  - 衣柜顶部新增 `🏞️ 本场背景` 控制卡（显示当前背景、来源楼层与剩余淡出轮数，支持编辑、锁定/解锁、双端清空与历史背景恢复）；支持 `@scene|none` / `@scene|keep` 主动退场与续期；
  - 角色卡新增 `🎒 临时道具` 展示与编辑/清空入口；导演台衣柜工作区新增紧凑背景/道具状态摘要条；账本支持背景与道具变动追踪。
- **纯原创模式言行合一 + 一键全员回原创长相 + 大白话文案重塑**（`wardrobe-casting.js` / `wardrobe-dna-bridge.js` / `wardrobe-ui.js` / `panel.js`）：
  - 切至「🧬 纯原创卡」后彻底停用后台自动配脸并自动暂停旧自动借脸（保留玩家手选借脸）；新增单键确认「🧹 一键全员回原创长相」并补齐切回原创时对 DNA `同人标签` 的双向清空与 `beforeSend` 强压空；
  - 全站角色长相三档、来源徽章（`✋手选` / `🤖自动配脸`）、挑脸抽屉与故事模式统一改为大白话文案。
- **老玩家旧存档 `migrationRev = 613` 一次性静默升级迁移（全程 0 Toast）**：
  - 自动退回纯原创卡旧自动借脸（保留手选）、补清已恢复原创角色的 DNA `同人标签`、切净旧衣架/快照/DNA `衣服小细节` 末尾 `|A, 粉+白` 脏尾巴、为纯棉/无蕾丝内衣设置重刷未锁旧蕾丝衣架、支持纯本名老衣柜在 DNA 分裂多形态时无损继承至 `原形`；
  - 补齐 `wardrobe-themes.js` / `dual-core.js` 纯棉与自定义内衣不混入蕾丝词、5 列 `@save` 统一解析与 `#00` 隐藏 DOM 静默同步修复。

# v6.12.0 双核 27 原生单载体独立控字 + 衣柜 A/B/C 层次版型与抽屉式配色升级

- **原生对接 `pri双核全体验27`（`gen = 27`）按载体独立控字**（`src/director/dual-core.js` / `bridge.js` / `profiles.js` / `panel.js`）：
  - `capabilities(gen)` 新增 `perCarrierText: gen >= 27`，原生读写 `#00` 单行变量 `载体独立控字专规`（向下 100% 兼容 `gen < 27` 旧版预设，旧预设自动隐藏控字胶囊）；
  - 明确将 **⑤风味杂志**（`magazine` / 彩蛋 `杂志封面`）排除在外，固定跟随全局 `气泡开关`；常规载体支持三态（`随全局 / 有字 / 无字`），推文与手札（`tweet / folio / m_folio` 及对应彩蛋）支持四态，新增 **「📖画内无字·留互动卡」**（画内禁写 `Text:` 保持清透，画外照常输出 `<folio_note>` / `<sns_replies>`）；
  - 物理门控（`effectiveBubble`）、拍立得轮换文字指令（不误报自定义）、单/多格前端附加协议与彩蛋 `describeSingleEggCarrierSpec` 全链路同步联动，导演台轮换池与单载体专场均提供紧凑切换入口，并纳入 `DirectorProfiles` 方案保存与兼容检查（上限升至 `gen = 27+`）。
- **衣柜子版型防撞款 + 抽屉式 14 色主副色 DIY + 多人均衡轮转 + 旧档确认横幅**（`src/director/wardrobe-themes.js` / `wardrobe-snapshots.js` / `wardrobe-casting.js` / `wardrobe-ui.js` / `director.css`）：
  - **20 款二游主题 + 2 档走光全量升级双性别 A/B/C 层次子版型**（泳装彻底淘汰光板比基尼，全面升级荷叶泳裙/连体纱裙/防晒百褶；不额外往 `<uc>` 塞服装互斥词，复用预设自身服装约束）；
  - **4+ 同框角色均衡轮转与细节错开**：按 `Map<subType, count>` 均衡分配 A/B/C（如 6 人同穿泳装均分 `2A + 2B + 2C`），第 4 人起自动附带领口/袖型/材质细节差异与主色错开提示；
  - **抽屉式 14 色主副色直选 + 改色强制废弃旧版重做**：角色卡默认 1 行紧凑摘要条（直显当前版型与 AI/自选配色），点「改色/换款 ▸」展开抽屉选择版型与 14 色主副色圆点（含 `🚫无` 与自定义色词）；改色后自动标脏未加锁的非 `base` 改造衣架，并在下轮中继令显式告知 AI 废弃旧配色按新色重做并回传新 `@save`；
  - **5 列 `@save` 顺手分类与三级原型配色投喂**：兼容解析 `@save|角色|衣架|三段英文|A,粉+白` 与旧 4 列格式；无本剧 `base` 时补读全部 7 个 DNA 服装字段并自动投喂 10 万库 `skin.outfitTags` 原作常服参考；
  - **旧档升级确认横幅**：打开旧聊天衣柜若检测到未升级的旧版改造/皮肤衣架，顶部展示确认横幅（`[✅ 确认一键重做]` / `[暂不重做]`，零 Toast 弹窗），确认后仅标脏未加锁的非 `base` 缓存，100% 保护原装 `base`、已绑脸与已🔒固定衣架；顶部全局配色抽屉另附「🔄 重刷未锁改造衣架」手动按钮。
- **「🎀 内衣走光」构图发力与物理视线自然可见微调**（`src/director/dual-core.js` / `wardrobe-themes.js`）：
  - 统一三档风味与 A/B/C 子标签的「平地自然站直、平视看过去完全得体零走光」外衣底线，彻底移除 `strappy` 档高开叉、侧系带与大腿吊带袜环等破衣诱导词；
  - 去摆拍化并解除盲目全抄内衣词死锁：由摄影机主动切高低落差/斜俯仰/自然风动纵深机位，编译单张 `<image>` 时严格按当前镜头物理视线去留内搭词（平视或被外衣遮挡半身不硬塞 `bra/panties` 逼画面挖洞），分级自然回落 `sfw, rating:sensitive`。

# v6.11.10 纯聊正文性能优化与衣柜存档防污染（P0/P1 四连治理）

- **P0-1：收紧正文说话人提取 + 未核实路人零入库 + 显式脏标免写盘 + 历史幽灵自动瘦身**（`src/director/wardrobe-casting.js` / `wardrobe-dna-bridge.js`）：
  - 说话人正则强制要求紧接冒号/左引号，彻底拦截「她摇了摇头说不知道。」「心中暗自思忖道」「看着眼前的少女说道」等中文叙事短语误入角色表；`{角色}`、`【角色】`、DNA 档案、角色卡、绿灯角色 100% 原样识别；
  - `grounded: false` 的未核实路人与残句不再写入 `store.roles`，消除跨楼滚雪球与全量世界书误扫；为世界书原设摘录新增 `loreExcerptCache` 会话级缓存（上限 256）及单楼冷扫描封顶 4 次；
  - 用精确 `storeDirty` 脏标记替代每楼双次整库 `JSON.stringify(store)`，稳定聊天楼层实现 0 次 IndexedDB 写盘；
  - 加载旧存档时静默自动清除空壳非人名幽灵角色（0 Toast），100% 保护 DNA、已借脸、有外貌/底妆/衣架、手动设置及生过图的真实角色。
- **P0-2：解绑纯文本聊天/划卡上的伪生图彩蛋轮换**（`src/integrations/sync-controller.js`）：
  - 移除 `MESSAGE_SENT`、`MESSAGE_SWIPED`、`GENERATION_STARTED` 上对 `onEggGenerationTriggered` 的绑定，彩蛋轮换严格仅由真实生图链路触发（拜拜联动激活时于 `MESSAGE_RECEIVED` 延后 60ms 顺带完成并合并同步）。
- **P1-3：移除冗余世界书回读 + 智绘姬白名单幂等免刷 `settings.json` + 单楼正则清洗 LRU 缓存**（`src/integrations/sync-controller.js` / `chatu8.js`）：
  - 写完绿灯中继书后直接复用内存 `entries` 同步白名单，砍掉冗余的 `stAdapter.getWorldbook` 往返；
  - `syncChatu8Whitelist` 对比同步前后白名单签名，UID 与勾选状态未变化时跳过 `stAdapter.saveSettings(ctx)`；
  - 单楼正则清洗结果按指纹做 24 楼 LRU 缓存，多楼滑窗每楼仅清洗最新一楼，不再拼双倍文本重复清洗。
- **P1-4：零拷贝直读内存 `ctx.chat` + 拜拜 60ms 渲染让帧 + 违禁词/穿搭扫描指纹缓存**（`src/integrations/tavern-worldbook.js` / `sync-controller.js`）：
  - 楼层读取在 `ctx.chat` 非空且最新时优先直读内存，避免 `getChatMessages` 深拷贝往返；
  - 拜拜模式下 `MESSAGE_RECEIVED` / `MESSAGE_SWIPED` 改为 `scheduleSync(60, ...)` 让出酒馆渲染帧；
  - `scanBlockedHitsInText` 与 `scanTextForOutfits` 按文本哈希缓存复用。

# v6.11.9 借脸「跟同人」精准写入同人原生瞳色/发色 Tag 与旧档发型迁移（`#22`）

- **同人原生瞳色/发色精准替换原创（彻底杜绝瞳色留空串色）**（`src/director/casting-match.js` / `wardrobe-casting.js` / `wardrobe-dna-bridge.js`）：
  - 新增 `extractActorEyeAndHairTags`，优先从所借同人 `skin.tags`（如 `pink eyes` / `aqua eyes` / `heterochromia, red eyes, blue eyes`）提取精准原生英文瞳色与发色 Tag，未加载时再回退位掩码兜底；
  - DNA 正门桥在 `👁️ 眼睛 / 🎨 发色` 选「跟同人」时，不再把字段清空为 `''`，而是精准填入同人原生 `actorEyes` / `actorHairColor` 替换原创瞳色与发色；无 DNA 独立模式 `buildFacePlan` 同步推入 `positive`；
  - 「📤 最终发给 AI 预览」直显实际替换发出的英文词（如 `pink eyes（使用「桃山未来」原本的粉瞳替换）`）。
- **旧存档发型一次性无感迁移**（`src/director/wardrobe-snapshots.js` / `wardrobe-ui.js`）：
  - 自动将 `v6.11.7` 及以前落盘且未经手动切换的老角色 `keepOcHairStyle: false` 一次性升为 `true`（留原创），玩家手动点击切换后写入 `keepOcTouched: true` 严格尊重个人设置。

# v6.11.8 借脸「💇‍♀️ 发型」默认留原创（不排头发词）+ 上次生图与已触发角色自动置顶排序

- **借脸发型策略优化（不再用力过猛）**（`src/director/casting-match.js` / `wardrobe-casting.js` / `wardrobe-snapshots.js` / `wardrobe-dna-bridge.js` / `wardrobe-ui.js`）：
  - **彻底取消发型/发长进排除词（`uc`）**：不再把 `long hair` / `twintails` 等头发词塞进 `uc` 避免把发丝画僵，`uc` 仅保留兽耳、眼镜、帽子等配件项；
  - **「💇‍♀️ 发型」默认改为「留原创」**：借脸默认保住原角色招牌发型（如丸子头、短发、齐刘海及剧情 DIY 换发型），脸型/五官仍跟同人；想完全使用同人原发型时点一下「跟同人」即可。
- **上次生图 & 触发过的角色自动置顶排序**（`src/director/wardrobe-casting.js` / `wardrobe-ui.js`）：
  - 记录最近一轮生图触发的角色 `lastGenNames` 与时间戳 `lastGenAt`；
  - 在「预设页本场快挑」「衣柜当前出场角色」「衣柜未出场与历史档案（60+人）」三大列表中，自动把**上次生图刚触发过的角色排最前**（带 `上轮生图` 小标），其余按最近触发楼层/时间倒序排在未触发角色前面。

# v6.11.7 「🔗 全员恢复跟随全局」按钮常驻可见（按状态灰/亮切换）

- **全员恢复跟随全局入口固定常驻**（`src/director/panel.js` / `wardrobe-ui.js` / `director.css`）：
  - 在预设页「🌍 全员默认穿什么」与衣柜顶栏「🌍 全员默认」两处常驻显示该按钮，不再因当前无人单独穿衣而隐藏导致难以发现；
  - 0 人单独设过穿衣时低存在感浅灰显示 `🔗 全员已跟随全局`，一旦有 N 人单独设过穿衣则立刻高亮亮起 `🔗 全员恢复跟随全局 (N人)`，一键恢复跟随且无损保留衣架盒。

# v6.11.6 最终发送预览补充标出借来同人角色原本的瞳色/发色/发型特征

- **替换后特征一目了然**（`src/director/wardrobe-dna-bridge.js` / `wardrobe-ui.js`）：
  - 在角色卡「📤 查看发给 AI 预览（替换前/后 · 含翻译）」中，选「跟同人」时直接附带借来同人角色本身的中文外貌特征，如 `使用「四糸乃」原本的眼睛（蓝瞳 · 原档案暂不发送）`、`使用「四糸乃」原本的发色（蓝发 · 原档案暂不发送）`、`使用「四糸乃」原本的发型（长发 · 原档案暂不发送）`，替换前后特征一眼对齐。

# v6.11.5 衣柜重做「📤 最终发给 AI 预览（替换前 → 替换后）」与修复「发型：跟同人」冲突

- **修复「💇‍♀️ 发型：跟同人」却仍在强塞原发型/排除同人发长的 BUG**（`src/director/casting-match.js`）：
  - 默认「💇‍♀️ 发型：跟同人」不再把原角色的发长/发型强塞进正面词，也不再把借来同人角色的 `long hair` 等发长/发型写入排除词；只有手动切为「留原创」时才保留原发型并排除冲突发型。
- **把档案库核心要素搬进角色卡「📤 最终发给 AI 预览」**（`src/director/wardrobe-dna-bridge.js` / `wardrobe-ui.js` / `director.css`）：
  - 彻底替代原先晦涩的「正面词 / 排除词 / 为什么这样配」黑盒展示，零「清空/剥离」黑话；
  - 逐项直白对照 **原档案（替换前）➔ 最终发给 AI（替换后）**：同人标签、👁️ 眼睛、💇‍♀️ 发型、🎨 发色、🙂 脸型、✨ 面部印记、🧍 身材身段、👗 服装（原档案日常服 ➔ 当前生效衣架），随上方 3 开关和穿衣切换实时秒变，并提供「📋 复制全文」；
  - 同步修复手机端 `👁️ 眼睛：` / `💇‍♀️ 发型：` / `🎨 发色：` 标签折行和借脸相似度 4 按钮 3+1 落单排版。

# v6.11.4 彩蛋主体让路铁律：单格彩蛋载体遇多格漫画素材自动让路不挤爆

- **单格彩蛋载体遇到多格漫画素材自动让路**（`src/eggs/egg-engine.js` / `src/director/dual-core.js`）：
  - 图鉴彩蛋库抽到多格漫画类素材（如 `2koma / 4koma / 2cut / 3cut / comic / multi-panel / 四格 / 连续漫画`）且未手动绑定其他载体时，绿灯输出自动附带 `【推荐专属载体：🗯️ 分格小漫（彩蛋主体为多格漫画，单格相框自动让路且 UC 禁排斥 comic）】`；
  - 导演台彩蛋专规同步补入「彩蛋主体让路铁律」：拍立得 / 明信片 / 电影黑边 / ADV / 杂志封面 / 番外推文等单格装帧遇到多格漫画素材时自动让路切为 `🗯️ 分格小漫`（`<uc>` 禁排斥 `comic`），绝不硬塞进单格相框挤糊；双格手札 / 整页笔记画内保留原多格漫画、画外翻页文字卡照常输出。

# v6.11.3 修复瞳色/发色/发型「留原创」全链路兜底读取与防重复权重包裹

- **根治「瞳色替换有时没替换」及发色/发型同源盲区**（`src/director/wardrobe-dna-bridge.js` / `wardrobe-casting.js` / `casting-match.js` / `wardrobe-snapshots.js`）：
  - DNA 正门桥 `runBeforeSendHook` 与中转世界书 `buildKeepOcSummary` 升级为 4 级兜底读取：`parts.head` → `头部DNA` 槽位（`瞳色{...}` / `发色{...}` / `主发型{...}` / `当前发型{...}`）→ 本地 `lookParts` → 衣柜「✏️ 改特征」手选 `eyeHint / hairHint / hairStyleHint`，彻底杜绝 `parts.head` 未拆出时静默哑火；
  - `buildFacePlan` 同步补齐「🎨 发色：留原创」正面 `1.2::<原发色>::` 注入（与瞳色统一，绝不写入 `uc` 排除词）；
  - `buildStandaloneLookPrompt` 防重复包裹权重（避免产生 `1.2::1.2::...::`）。

# v6.11.2 彻底取消瞳色进排除项（uc）并修复正面/排除项权重去重

- **彻底移除借脸瞳色排除（`uc`）**（`src/director/casting-match.js` / `wardrobe-ui.js`）：
  - 默认「👁️ 眼睛：跟同人」不再强塞 `1.25::原瞳色::` 也不把同人原瞳色写入排除项，原汁原味保留借来角色的眼睛；
  - 仅开启「👁️ 眼睛：留原创」时在正面补 `1.2::原瞳色::`，**同样不再往 `uc` 塞 `xxx eyes` 排除词**，避免 AI 将眼部高光与虹膜压崩；
  - `buildFacePlan` 过滤 `rawNegatives` 前先剥离 `数字:: ::` 权重包裹，彻底杜绝正面与排除项同时出现同一标签。

# v6.11.1 配套 `pri双核全体验24`：原衣印花保活、防名字录错与静默变动台账（`#19` / `#20` / `#21`）

- **`#19` 跨楼层补喂原衣底档参考 + 衣身印花/涂鸦图案保活顺移**（`src/director/wardrobe-casting.js` / `dual-core.js` / `wardrobe-themes.js`）：
  - 当角色从已存 `base` 原衣跨楼层切换为 `🎀 内衣走光` / `🔥 真空擦边` / `💋 真空直球` / 20 款皮肤且需首次定妆或重做时，无论 DNA 档案库是否开启，待定妆指令末尾均自动附带 `【📌原衣底档参考(...)】`；
  - 全局 4 档服装专规与 20 款主题配方补全 `1.1::<颜色+具象图案> print/motif::` 焊死与裁切顺移条款，彻底防止胸口粉笔眼睛/涂鸦印花/刺绣被洗成纯色光板布。
- **`#20` 防「名字录错导致玄学不触发」：回传强纠偏 + 自动别称同步 DNA + 触发状态灯与一键改名迁移**（`src/director/wardrobe-casting.js` / `wardrobe-dna-bridge.js` / `wardrobe-ui.js`）：
  - `captureCandidateSnapshot` 锁定本轮下发名单 `requestedNames`，`canonicalizeReturnedRoleName` 自动剥离装饰引号/书名号/括注头衔并唯一归并回本轮角色，杜绝幽灵档；
  - 支持 `<wardrobe_save>` 新增 `@alias|角色名|别称1、别称2` 行（自动过滤单字与泛称），并自动拆分中圆点译名首节（如 `阿尔托莉雅·潘德拉贡` → `阿尔托莉雅`）与括注昵称，只增不减同步写入 DNA `别称` 栏；
  - 角色卡新增大白话触发状态灯（`🟢 本楼已触发` / `🟡 本楼未提及该名字` + 3~4 字中文名一键加双字名别称胶囊）与 `[✏️ 改名]` 全衣架/借脸一键迁移。
- **`#21` 零弹窗气泡静默「档案库与衣柜变动记录」账本**（`src/director/wardrobe-casting.js` / `src/integrations/chatu8-dna.js` / `src/director/wardrobe-ui.js` / `director.css`）：
  - 后台 `<wardrobe_save>` 与 DNA 自动扫描更新全程 0 Toast 气泡不打扰阅读；
  - 衣柜顶部新增固定可展开 `📋 档案与衣柜变动记录`（含未读静态角标、4 类筛选：`全部 / 👤 新增角色 / 🧬 档案库修改 / 👗 衣服修改`、字段级前后对比及衣服修改一键 `[↩ 撤回此次修改]`），并直读 DNA `rec._hist[0]` 自动对账；角色卡名字旁显示安静静态变更标记，点击直达对应前后对比。

# v6.11.0 可扩展「说人话」UI 重构（预设四工作区 & 角色快挑 + 衣柜双子卡）与 `pri双核全体验23` 三大新功能

- **预设区重构为单栏 4 工作区 + 行内「本场出场角色快挑」（`#18-A` & `#18-C`）**（`src/director/panel.js` / `features.js` / `help-data.js` / `director.css`）：
  - 将预设页升级为「顶部可点击下次生图总览芯片 + 大白话即时搜索框 + 4 大分段工作区（`🎬 画面与张数` / `👗 角色与穿衣` / `🎁 末尾彩蛋` / `💾 方案与工具`）」单栏宽幅卡片流；
  - 「单格插画 / 多格漫画」二选一切换默认只显示当前引擎模式网格，切换另一引擎先展示预览与防误触确认条，不再 14 种模式同时堆满屏；轮换池、拍立得款式、翻页手札内页与漫画整页特写均改为父开子出的渐进子抽屉；
  - 在 `👗 角色与穿衣` 新增「🎭 本场出场角色快挑」卡片，直接展示在场与已绑脸角色，点击 `[🎭 挑脸]` 一步直开挑脸画廊不绕道大衣柜，行内下拉直接单人免改/切走光；合并原分裂手风琴，彻底消灭重复复选框；
  - `features.js` 升级为声明式 `FEATURE_CARDS` 注册表，搜索 `走光张数 / 短裙 / 挑脸 / 恢复全局 / 彩蛋拍立得` 自动切换工作区并高亮目标卡片。
- **全剧组衣柜与挑脸画廊排版重做（`#18-B`）**（`src/director/wardrobe-ui.js` / `director.css`）：
  - 衣柜顶栏瘦身为 1 行搜索工具条 + 折叠 `[⚙️ 配脸规则 ▾]` + 1 行折叠全局穿衣摘要条；
  - 角色卡改为抬头栏 + 左右双子卡（桌面并排、手机单列），`oc / cos_oc` 彻底合并为直白 3 选 1 身份胶囊（`📝 按小说描写画` / `🎭 借动漫角色脸` / `🌟 原作本人`，切换不误删已选皮套），英文画图词与五官微调默认收起折叠，衣架盒按 `;` 自动拆成「👕 上装 / 🩳 下装 / ✨ 细节与内搭」三行；
  - 挑脸画廊改为纯视觉名片（移除默认大段英文 `<code>` 块，保留按需 `[词 ▾]` 展开）。
- **配套 `pri双核全体验23` 三大新功能（`#15` / `#16` / `#17`）**（`src/director/dual-core.js` / `bridge.js` / `profiles.js` / `wardrobe-themes.js` / `eggs/egg-storage.js` / `egg-engine.js` / `egg-ui.js`）：
  - **`#15` 自定义每轮走光张数**：三档走光渐进子抽屉新增 4 档配比（点缀/均衡一半/约7成/张张全满）与 `1~N` 精确步进，其余张数正常拍剧情；正片张数缩小时上限自动收敛；
  - **`#16` 内衣走光 `70→50cm` 自然微短防内衣外穿 + 3 档风味与手填款式**：默认去掉内衣 `1.1::` 强权重并写清 `worn underneath outer clothes`，开放「✨ 自然微短 / 🔥 心机细带露边 / 🤍 清纯棉质日常」及 40 字内自由手填款式，同步注入 `#00` 专规与 `lingerie_peek` 待定妆指令；
  - **`#17` 末尾彩蛋 10 种视觉载体与 4 种分配方式 + 单条素材绑定载体**：扩充至 10 种载体（纯插画/分格小漫/拍立得/明信片/电影黑边/ADV游戏框/杂志封面/番外推文/双格手札/整页笔记），支持统一/每轮自动换/同轮不重样混抽/逐张指定（按 `🎲彩蛋1..N` 严格隔离 `<sns_replies>` 与 `<folio_note>`）；彩蛋库单条详情页支持设置「🎨 此彩蛋推荐载体」，自动写入绿灯 `【推荐专属载体：...】`。
- **修复相邻两张图紧挨时前端串挂到下一张图**（`src/integrations/chatu8-sns.js`）：
  - 重写 `extractButtonAndMes` 同段邻接按钮匹配算法：引入 `spansBefore + sawBtn` 簇边界停步，遇到前一张图的 `[button][span]` 立即停步严禁跨图回溯偷取按钮，并移除多图楼层下 `free.length === 1` 跨位抢绑与同楼同卡重复挂载。

# v6.10.1 前后端全局皮肤打通、预设页二排总控与「手动套皮不生效」5 大链路根治（14 项修复）

- **全局 19 款二游皮肤打通与双面板状态双向同步（`#1`、`#2`、`#3`、`#4`、`#8`、`#14`）**（`src/integrations/sync-controller.js` / `director/bridge.js` / `panel.js` / `wardrobe-ui.js` / `wardrobe-casting.js` / `features.js` / `help-data.js`）：
  - `runSync` 改传 `fallbackWardrobeMode / fallbackWardrobeGender`，彻底根治除泳装外 19 款二游皮肤及自定义主题被预设 `'原装'` 覆盖失效；预设页切回「按剧情正常穿」同步清空 `store.globalHangerMode` 与 DNA 皮肤注入，衣柜切 19 款皮肤自动把底层预设复位 `'原装'` 防串味；
  - 在「预设 → 角色与衣服 → 全局穿衣与适用角色」内嵌同构第二排（当前皮肤胶囊 + 5 组 20 款折叠抽屉 + `🎲 随机抽皮肤` + `✏️ 自定义主题` + 全局 `🔄 重做当前衣架` + **`🔗 全员恢复跟随全局 (N人单独穿衣)`**），预设页与衣柜顶栏均直显「新角色自动建档与记原装」与「原作角色服装保护」开关，清零所有「两档走光 / 四档」滞后文案；
  - 全局 `🎲 随机抽皮肤` 自动打 `overrideViaGlobalRandom` 标记并在切回任意全局档位时无感解绑（保留单人手选豁免），点「全员恢复跟随全局」含历史角色一键归位且零损保留衣架盒。
- **DNA 保护防污染与双核 22 完整内衣走光专规（`#5`、`#6`、`#7`）**（`src/director/wardrobe-casting.js` / `wardrobe-dna-bridge.js` / `dual-core.js`）：
  - DNA 激活态补发 `🛡️锁原装` 与后续楼层持续走光档位标记；`enforceBase` 严禁把改造服跨类改名覆写进 `base` 及 DNA 日常服槽并补齐正文/批次 `@look` 性别链与 `computeHeadAppearanceHash` 空串回退；
  - `dual-core.js` 补全 `🎀 内衣走光` 4 段完整专规（70%+ 走光微高低机位、`rating:questionable` 托底、女角防糊假抹胸安全裤 UC 与新衣双存干净 `base`）。
- **根治「手动选角色套皮不生效」5 大断连链路（`#9 ~ #13`）**（`src/director/wardrobe-casting.js` / `wardrobe-dna-bridge.js` / `wardrobe-ui.js` / `integrations/tavern-worldbook.js` / `integrations/chatu8.js`）：
  - DNA 激活态仍在中转世界书保留极简 `[🎭皮套已锁定]` / `[🌟真同人本尊]` 授权头标（普通无皮套 DNA 角色依然静默），并清空老格式非花括号纯文本 `头部DNA`；
  - 开局第 1 楼 `wardrobeFloors` 不跳第 0 楼开场白女主，支持第二人称「你」识别 `{{user}}`，并为未在末 2 楼提名的手动绑脸角色追加紧凑备查分组防跨旧楼/代词掉线；
  - 显式设 `oc / cos_oc` 不再被钉选/DIY `confirmed` 劫持，非同人档案点「恢复根据档案判断」不误删已选皮套；
  - 生图前拦截门前移覆盖 `ch-llm-image-gen-request` / `ch-llm-execute-request`（同步补挂 `Chatu8DNA` 钩子并冲刷世界书），切聊天重置 `activeGenContext`；持久化 `role.skinMetaSnap` 跨刷新冷分片通过 `auditionHints` 100% 还原剥离词与改瞳词。

# v6.10.0 7 部位素体、23 种多衣架换装（20 款男女双配方二游皮肤）、40 楼重 Roll 快照与档案库 `v4.2.10` 正门直连

- **拆出 3 个独立子模块，严守核心瘦身红线**（`src/director/wardrobe-themes.js` / `wardrobe-snapshots.js` / `wardrobe-dna-bridge.js` / `src/assembler.js` / `scripts/build.mjs`）：
  - **20 款男女双配方二游专属皮肤 + 盲盒与自定义主题**（`wardrobe-themes.js`）：2 大类 6 分组共 23 种内置衣架（`base` / `lingerie_peek` / `erotic` + 20 款 `theme:*` 全部内置独立女款 `female` 与男款 `male` 配方，按角色性别位单选投喂，物理零女裙/丝袜词混入男角），支持多角色不重样 `🎲 随机抽皮肤` 与 `theme:custom:<2~10字>` 自定义主题；
  - **7 部位素体 + 三段衣架盒 + 40 楼三态快照**（`wardrobe-snapshots.js`）：支持 7 部位 `lookParts`（身段拆上下半身）与 `upper; lower; details` 三段式衣架永久收藏（单角色上限 28 套、旧档无感迁移、换日常新衣自动标脏重做旧 `lingerie_peek / erotic`）；40 楼 `floorSnapshots` 覆盖最新楼推进、同楼重 Roll 锁色、次楼未用 `@prop` 自动清空、跨旧楼只读回放旧衣架/旧场景与历史形态且绝不污染最新档案；
  - **对接 `st-chatu8-dna v4.2.10` 官方正门接口 + 无 DNA 100% 功能对等**（`wardrobe-dna-bridge.js` / `wardrobe-casting.js` / `entry/bootstrap.js`）：通过 `Chatu8DNA.registerBeforeSend('fanwork-atlas', ...)` 直出外貌/3 开关/三段衣架/道具/场景，零世界书重复接力（仅套皮含负向词时附极简 `uc:...`）；防瞎编原设摘录硬闸门杜绝过场路人瞎编入库；有据新角色回传 `@look` + `@save(base)` 后一步自动建档（含 `物种 / 性别年龄 / 别称`），关闭总开关「新角色自动建档与记原装」后 100% 纯只读零写入；改造与 20 款二游皮肤仅存于图鉴本地绝不覆盖 DNA 日常底档；形态外貌大变（如觉醒白发长角）自动脱皮并在切回日常形态后无感恢复；无 DNA 插件时通过世界书接力条 100% 功能对等。
- **`pri双核全体验22` 第 5 档「🎀 内衣走光」与清爽两排衣架 UI**（`src/director/dual-core.js` / `bridge.js` / `features.js` / `panel.js` / `profiles.js` / `casting-match.js` / `wardrobe-ui.js` / `director.css`）：
  - 导演台在 `gen >= 22` 新增第 5 档服装演出 `🎀 内衣走光`（外衣同步剪裁暴改 + 内层角色色心机内衣双层露边，向下兼容 `gen 14 ~ 21`）；
  - 套皮默认权重升级为满权重 `1.0` 纯净裸标签直出（去冗余 `1.0:: ::` 外壳，真同人本尊同步裸标签），同时保留 `0.8 / 0.85 / 0.9 / 1.0(默认)` 四档可调；
  - 全局与单人卡片共用两排式衣架选择栏（快捷 4 档 + 5 组 20 款折叠皮肤抽屉 + 已挂入衣架绿点秒切 + 随机抽皮肤 + 重做当前衣架），手机端直显 `👁️ 眼睛 / 💇‍♀️ 发型 / 🎨 发色` 3 个「跟同人 / 留原创」开关，顶部提供 `📥 将本地已有角色补导入 DNA 档案库` 兜底按钮；通过全量 240 项单测与五档宽度真 Chrome 零溢出验收。

# v6.9.2 选角提速防卡顿、全界面防模糊高清化、手札/推文防掉格式与「原画+推文」混排解封

- **选角卡顿与主线程假死全量修复（`§1 ~ §7`）**（`src/director/wardrobe-ui.js` / `wardrobe-casting.js` / `casting-match.js` / `storage/idb.js` / `integrations/sync-controller.js` / `director/profiles.js` / `ui/modal-mount.js`）：
  - 点选候选角色 `<5ms` 同步关闭抽屉并仅局部替换单张角色卡 DOM，IDB 与世界书同步异步化；拆出单卡轻量刷新 `refreshSingleRoleCard` 并为 `sketch()` 建立 2000 条 LRU 缓存；
  - 按 `indexVersion` 全局缓存 23 个作品分类与 19,982 部作品中文排序，高级筛选区折叠懒渲染，搜索仅局部替换结果区彻底解决打字焦点闪断；
  - 将只读搜索 `queryCastingCatalog` 移出 `serial()` 写队列，支持 4096 行 / 8ms 时间片让出、中途取消信号（`<15ms` 中止）与作品 `Set` `O(1)` 预匹配；`idb.js` 单例池化数据库连接，`CastingMatch.pauseHydration(1200)` 在打开面板/滚动/输入时退避让路；`CHAT_CHANGED` 改为懒标脏扫描预设。
- **手札 / 推文 / 相册 / 全局面板字体模糊发灰根治（`§8 ~ §13`）**（`src/integrations/chatu8-folio.css` / `chatu8-sns.css` / `chatu8-bilingual.js` / `ui/interface.css` / `ui/styles.css` / `ui/appearance.css` / `ui/panel-status.js` / `director/director.css` / `storage/bound-vault.js`）：
  - 阻断宿主 `text-shadow` / 字距穿透 Shadow DOM 与弹窗容器（保留封面内部发光）；移除静止态 `.zhj-folio-sheet` 常驻 `backface-visibility: hidden` 改为仅翻页期间挂载 `.is-flipping`；
  - 仅在 `>=2dppx` 高分屏启用 `-webkit-font-smoothing: antialiased`，手札正文底线提至 `14px / 1.72` 并去 `SimSun` 回退、`Microsoft YaHei UI` 优先；移除悬停 `filter: brightness(.975)`；`snapshotBlobImg` 落盘升至 `1600px / 0.92` WebP；实装 `resolveEffectiveFontScale('auto')` 整数像素变量并消除 `--fg-base` 二次缩放，全局清除非标准 `font-weight: 650`。
- **手札/推文掉格式根治与「普通插画 + 动态推文」自由混排解封（`§22 ~ §25`）**（`src/integrations/chatu8-sns-protocol.js` / `chatu8-sns.js` / `storage/sns-store.js` / `director/dual-core.js` / `director/panel.js` / `director/profiles.js` / `director/help-data.js`）：
  - 放宽入口检测并支持 `</prompts>` 前及未闭合标签回退，行解析升级状态机多行续接（剥除列表符与反引号），去除轮换协议外层 `<!-- -->` 注释，加固残缺 ToolCall JSON 的 `buffer_content` 反转义；
  - 对齐智绘姬原样 `<size>` 与标准化 `WxH` 双哈希并归一化 `loosePromptForDigest`，落地「精确哈希 → `sceneDigest` → 同楼 `sourceIndex` + `<regex>` 锚点」三层递进匹配并持久化锚点与序位，开词汇替换与刷新重载均稳稳挂卡；
  - 解封「普通无框插画 + 🐦动态推文帖 + ①~⑥ 经典载体」同轮自由混排（仅保留 `推文 ⊗ 手札` 互斥），按钮改「原画+推文」并去除切换确认弹窗，放通 `pri双核全体验22`（`sourceGen = 22`）方案校验与保存。

# v6.9.1 选角多维筛选池、角色视觉预览、单项撤回与彩蛋收藏/纯原创扫描体验升级

- **选角与挑脸 7 项体验升级（零预设改动，对 `st-chatu8-dna` 100% 只读零篡改）**（`src/director/casting-match.js` / `wardrobe-casting.js` / `wardrobe-ui.js` / `director.css` / `core/config.js`）：
  - **23 作品分类 + 热度范围 + 多作品池**：支持 `+ 只看 / − 排除` 23 个图鉴作品分类、`minPosts ~ maxPosts` 热度区间快捷档（黄金/冷门/热门）与自定义区间（反写自动互换），以及按中文/英文/别名搜索指定作品池或点「看全员」直达该作品角色列表，同时作用于「按特征推荐」与「搜索全部角色」并按聊天持久化；
  - **让玩家看清候选角色长什么样**：每张候选卡新增详细中文外貌素描（`CastingMatch.sketch`）、一键「🔎 必应看图（免梯）」与「Danbooru」外链，并支持按需开启「🖼️ 显示角色参考缩略图（Danbooru 全年龄）」（会话缓存、并发限流、点图放大且 `Esc` 逐层关闭）；
  - **借脸权重 4 档（`0.8 ~ 1.0`）**：角色卡支持 `0.8 常规 / 0.85 / 0.9 偏像 / 1.0 还原` 一键切换，仅作用于借脸角色、不影响原作本尊；
  - **全部排除项可单项取消与恢复 + 单特征独立恢复自动读取**：排除词（UC）支持点击 `[tag ×]` 单项取消与 `[+ 恢复 tag]` 恢复（自动联动清理 `human ears` / `no eyewear` / `no headwear`），推荐卡片支持「暂不推荐」与顶部胶囊恢复；特征编辑每项明示「自动读取（当前：…）」并提供单项 `↩ 恢复此项`（不改动其他手填项）。
- **状态页「纯原创模式」轻胶囊与双向同步**（`src/director/wardrobe-ui.js` / `director.css`）：
  - 将当前聊天的「含同人 / 纯原创（防撞名串戏）」切换提至状态页扫描卡内，与衣柜抽屉双向同步；纯原创模式仅关闭本聊天的动漫同名自动联想，**手动中转、手选借脸、手选原作、DIY 与衣柜均照常独立生效**。
- **番外彩蛋收藏体验修复与评论防丢加固**（`src/storage/bound-vault.js` / `integrations/chatu8-sns.js` / `chatu8-folio.js` / `chatu8-sns-protocol.js` / `chatu8-bilingual.js` / `director/dual-core.js`）：
  - 修复番外推文收藏图标状态倒置（改为清晰的 `☆ 收藏` → 金色高亮 `⭐ 已藏` + 手机大热区 + 防连点并发锁）、折叠彩蛋实时取图、`blob:` 临时图自动转 WebP 快照持久化及按 `cardId` 跨刷新命中、相册保留 `🎲 番外特典` 徽章；
  - 加固 ToolCall JSON 转义换行还原、紧跟 `</image>` 后 `<sns_replies>` 归属、`番外推文` 多行 6/8 列模板与 `isBonusEggTitle` 识别。

# v6.9.0 预设页发现性与常用方案、角色匹配引擎重构、零黑话衣柜、双核 21 四档与彩蛋防掉卡

- **预设页重做与「我的常用方案」系统**（`src/director/features.js` / `profiles.js` / `panel.js` / `dual-core.js` / `controls.js` / `bridge.js` / `panel-status.js` / `help-data.js`）：
  - 单格 9 种与多格 5 种共 14 种画面模式全部常驻可见、3 列整齐排布，点选一次完成引擎+模式切换；统一功能清单驱动预设页、状态页、站内别称查找（支持「日记 / 漫画大图 / 换脸 / 锁原装 / 撤销」等日常用语）和帮助目录；未启用功能可直接点开查看排版示意、只保存偏好或组合应用；
  - 新增「我的常用方案」：内置「日常图文混排 / 纯净漫画 / 福利换装」3 套只读模板，支持自建保存、更新、改名、删除清绑、按角色卡绑定自动切换与离开恢复、升级新预设提醒、以及防注入校验的分享码导出导入；
  - `DirectorDualCore.planBatch` 与 `DirectorControls.planBatch` 实现原子单次保存（同值 0 保存），全面放开双核一键安全撤销并支持外部修改保护。
- **匹配引擎重构、多标签索引与零黑话角色衣柜**（`src/director/casting-match.js` / `wardrobe-casting.js` / `wardrobe-ui.js` / `integrations/chatu8-dna.js` / `sync-controller.js` / `core/indexer.js` / `storage/idb.js`）：
  - 新增独立 `castingHair`（`Uint16Array` 多标签发型+发长）与 `castingFlags`（`Uint8Array` 非人形/皮肤折叠/戴眼镜/兽耳标志）+ 性别×单发色有序分组索引（与全表遍历 100% 顺序等价，旧缓存渐进补齐）；
  - 修复西幻中点 `dnaForm` 与分人分字段跨句外貌取证（含否定句、引语隔离、主发色/挑染分离）；实现精确优先（1 人也留）、近似改瞳待确认（异色瞳禁误套）、多人同场二分图全局分配、`buildFacePlan` 统一透明画图词预览与三态差分剥离（绝不误砍猫耳/眼镜）；
  - 彻底解耦「出场角色上屏」与「自动配脸」（新装默认关闭自动配脸，旧档弹出一次性确认），删除混合副脸（含带版本备份的安全迁移），新增 `cos_oc` 借原作长相换衣、按槽固定衣服、纯原创故事模式与整窗缓存防重扫；零黑话重做角色卡与挑脸弹窗。
- **`pri双核全体验21` 四档服装演出与 6 项防掉前端修复**（`src/director/dual-core.js` / `wardrobe-casting.js` / `integrations/chatu8-sns.js` / `chatu8-sns-protocol.js` / `sync-controller.js`）：
  - 服装演出升级 4 档（`👗 按剧情正常穿 / 🔥 真空擦边走光 / 💋 真空直球走光 / 👙 全员泳装`），两档走光改造共用 `erotic` 衣柜槽；**全局泳装对同人本尊与原创全员生效**，单人显式设为「按剧情正常穿」可独立豁免；
  - 根治任意彩蛋与同段紧邻图片掉前端 6 大 Bug（`extractButtonAndMes` 四级回溯定位与正序配对、闭合提示彩蛋豁免、`<size>` 剥离括号后缀、全量扫描 `<hidden>` 外置彩蛋、放宽嵌套 `img` 选择器与折叠框双拍监听、12s 轮询窗口、彩蛋轮抽移至生图 `onLlmResponse` 后），补齐防推理污染的 ToolCall 专用 `<wardrobe_save>` 提取与标准 6/8 列番外推文协议。
- **顶栏自动扫描开关双样式与窄屏排版精修**（`src/ui/appearance.css` / `modal-mount.js` / `interface.js` / `core/config.js` / `director.css`）：
  - 手机顶栏自动扫描开关默认升级为清晰带字胶囊（`● 运行中` / `● 已暂停`），并在「设置 → 外观 → 扫描开关」提供「文字胶囊 / 极简圆点」两种格式自由切换；全界面通过桌面与 `430 / 390 / 360 / 320px` 真实 Chrome 零溢出验收。

# v6.8.4 档案库「发色 + 瞳色完全相同」严格硬匹配

- **严格发瞳一致（默认开启，剧组顶栏可一键切换）**（`src/director/wardrobe-casting.js` / `src/core/config.js` / `src/director/wardrobe-ui.js`）：
  - 在 `v6.8.3` 严格性别+发色基础上，把**发色精确一致（不混入额外双色发）与瞳色精确一致（绝不用异瞳角色凑数）**升级为硬门禁，试镜抽池、智能推荐、正文二次复检、旧皮套冲突检测与撞脸替补全链路统一生效；
  - `st-chatu8-dna` 特征提取补齐 `特殊瞳孔/巩膜{heterochromia}` 异色瞳识别，并忽略 `{none}` 占位；
  - **头发长度尽量匹配（短发 / 中长发 / 长发）**：自动读取档案库 `当前发型`（非同初始优先）→ `主发型` → `外貌串/正文` 发长特征，在严格发色+瞳色候选池内小幅过采样并把同发长候选稳定置顶（不满足时仍保留同发瞳候选兜底，绝不空池）；
  - 同名绿灯验身同步加入**瞳色硬冲突检查**：档案库为「银发红瞳」而绿灯误触同名「银发蓝瞳」角色时，自动在本聊天静默该同名绿灯。

# v6.8.3 修复套皮错配、DNA 档案排序和剧组刷新

## 原因与改动

- **套皮会串性别和发色**。旧版多人试镜共用一批候选，候选不足时还会放宽外貌条件。现在按每个角色的条件分组，已识别的性别和发色必须匹配，瞳色用于优先排序。候选正文和回传编号都会复查，跨组编号会被拒绝。找不到合适人选时保留原貌。发色沿用图鉴的 11 个色组，白、银、灰属于同一组。
- **档案漏读或读错**。部分宿主返回空聊天编号，新版档案的头部 DNA、上下半身外貌串、同人标签和发送列表结构也与旧版有差别。现在按全局、角色卡、聊天分库读取，兼容角色卡与群聊的存档名、别称和新旧字段。联动只更新图鉴的发送条目，保留其他世界书的常驻、触发和整书跟随设置。
- **顺序和档案库不一致**。原先剧组把本聊天记录与档案混排。现在按档案库的全局栏、本卡档案依次显示，仅本聊天的角色放在最后。本卡按本名分组，有全局角色的组置顶，组内先列当前形态，再列本名和其他形态。各形态可独立选皮，切换当前状态保留各自衣柜。同名本卡副本优先用于选皮。
- **刷新看起来没有反应**。原先只重新绘制缓存。现在刷新会重读剧组存档、DNA 和最近正文，显示刷新时间、档案人数及异常信息。已启用扫描且图鉴已加载时一并同步绿灯。「换一批」优先显示新候选，可选人数不足时会提示。窄屏按钮允许换行，筛选项分列显示。

## 升级后

打开「剧组与衣柜」点击「刷新」。若旧皮套与当前档案冲突，旧版未注明来源的绑定暂停套用，可点「换脸」重新选择，无需删除角色或衣柜。新版自动绑定在角色再次出场且档案不符时会重新试镜，手动选皮可在全库确认特例。

# v6.8.2 补齐中英文 11 色瞳色全链路匹配（DNA / 正文 / 手动提示 / 智能推荐）

- **新增中英文 11 色瞳色解析器**（`src/director/wardrobe-casting.js`）：支持 `蓝/棕/红/绿/紫/金/黑/粉/灰/橙/异色瞳`（含 `竖瞳/眸/眼/琥珀/绯红/异色瞳` 等自然中文描述及英文颜色），自动过滤 `红发黑裙` 等非瞳色词避免误判。
- **全链路接入瞳色匹配**（`wardrobe-casting.js` / `wardrobe-ui.js`）：
  1. `st-chatu8-dna` 只读提取同时识别中文 `头部DNA / 瞳色 / 眼色 / 外貌特征`；
  2. 正文自动试镜同步抓取角色名附近的中文瞳色描述；
  3. 剧组面板「➕ 添加角色」新增可选「瞳色提示」输入框（`eyeHint`）；
  4. 双 Tab 抽屉 Tab 1「✨ 智能推荐自选」与真同人空降换脸替补同步传入完整的 **性别 + 发色 + 瞳色** 组合特征。

# v6.8.1 修复生图数量/高潮页/彩蛋数量加减按钮（−/+）连点卡顿

- **零延迟乐观步进 + 260ms 防抖合并落盘**（`src/director/panel.js` / `src/ui/float-ball.js`）：点击预设页与首页快捷卡的 `−` / `+` 按钮时，界面数字、上限禁用态与轮换配额预览在 `<1ms` 内即时更新；连续点击自动合并为停手后单次写入与单次 `saveSettings`（切其他按钮、刷新或关闭面板时立即冲刷，绝不丢值），彻底消除连点触发多次整包 `extension_settings` 序列化和彩蛋世界书重写造成的掉帧卡顿。
- **消除点击期双重布局回流与多余 DOM 重写**（`src/director/bridge.js` / `panel.js` / `director.css`）：`commit()` 后置刷新跳过同回合内重复的 `editorBusy()` 同步布局检测；`sync()` 与 `flash()` 改为按需差量更新，避免反复重排 `:has()` sticky 横幅；为移动端 `−` / `+` 按钮补充 `user-select: none` 防连点误选。

# v6.8.0 剧组选角套皮、本聊天同人精准选型与「少的更少」动态锁衣柜（双核 19/20 & 全预设通用特征适配）

- **按聊天彻底隔离的剧组与三槽动态衣柜引擎**（`src/director/wardrobe-casting.js`）：
  - 独立 IndexedDB（`ST_Fanwork_Wardrobe_DB`，LRU 60 个聊天存档 + 36 名近期演员去重，支持无 IDB 回退），按 `scope|chatId` 严格隔离，切新聊天/分支即为全新空白存档，绝不膨胀 `extension_settings`；
  - **去衣纯骨样本试镜套皮**：支持冷热分片两段式异步抽样，严格白名单提取纯五官/发色/瞳色特征并排除 `_(swimsuit)` / `_(kimono)` 等自带服装标签变体，杜绝皮套原装串衣；
  - **三重防撞脸**：跨剧组排除已用皮套与在场真同人整部原作，真同人中途空降时自动为撞脸原创角色换发色/性别匹配的替补纯骨皮套；
  - **本聊天同人本尊精准选型 & 野生重名静音**：支持为档案库未识别作品或抓错变体的同人角色一键指定 28 万库准确 `ctag`/形态，仅在当前聊天静默抓错的同名异形态并注入准确本尊设定，绝不修改全局黑名单与 Worker 索引；
  - **`<wardrobe_save>` 独立闭环截获**：在 `chatu8-sns.js` 独立于推文/手札开关捕获 `@canon / @cast / @save`，自动写入本聊天 `base / erotic / swimsuit` 三槽，支持原衣粗粒度变化自动标脏与焊死定妆保护。
- **真实 `st-chatu8-dna v4.2.6` 只读联动**：完整对齐 `records[cardKey].entries`、`followMode`（全局/角色卡/存档）、`__shared__` 全局角色、`globalOffCards`、`ip` 验身、`别称` 出场匹配与 `上半身服装`/`下半身服装` 变更标脏，零写入原档案库。
- **全预设通用特征探测 + 导演台与双 Tab 抽屉 UI**（`src/director/dual-core.js` / `controls.js` / `bridge.js` / `panel.js` / `wardrobe-ui.js` / `director.css`）：
  - 支持 `pri双核全体验19/20` 九种服装演出×生效性别原位往返（门控零修复），**同时在通用预设适配层按实际变量特征自动识别任意改名/第三方预设**；
  - 零破坏非侵入 UI：不新增第 7 个底部导航栏；导演台内嵌服装演出控制，状态页新增 `🎭 剧组与衣柜` 抽屉及叠加式双 Tab「✨ 智能推荐自选 / 🌐 28万全库自由挑 & 指定本尊」抽屉，严格遵循 `OverlayStack` LIFO `Esc` 层级与移动端 390px 零溢出适配。

# v6.7.5 隐藏手札第 2 页原画底部浮字 + 正式适配 pri双核全体验18

- **第 2 页原画彻底去除底部浮层文字**（`src/integrations/chatu8-folio.js`）：隐藏原画底部的编号与 `◂ 封面 · 信笺 ▸` 提示条，彻底解决与画内手账手写字重叠遮挡的问题，保持原画 100% 纯净无遮挡（翻页继续通过左右边缘点击、划屏手势与底栏圆点切换）。
- **正式适配 `pri双核全体验18`（及后续 18+）**（`src/director/dual-core.js` / `help-data.js`）：`detectContainerGen` 动态识别 `pri双核全体验18` 及以上代数；`buildEggFrontendVars` 更新彩蛋「双格手札 / 整页笔记 / 纯画作」第 2 页专规（保持原版纯画作彩蛋形式，不套画内 `scrapbook` 相框、无原内容文字不写画内标题，`番外推文` 维持原样不动）。

# v6.7.4 修复选区保护仅限定第 3 页手记/信笺生效

- **精准收窄选区防误翻页作用域**（`src/integrations/chatu8-folio.js`）：将划选文字防误触翻页保护限定在 `page === 3`（第 3 页手记/信笺），避免聊天正文或别处残留文字选区时阻断第 1 页封面翻页和第 2 页原画直点看大图。

# v6.7.3 手札直点看大图与重绘历史图实时同步切换

- **手札第 2 页支持直接单击原画看大图**（`src/integrations/chatu8-folio.js`）：第 2 页改为三区直觉热区——轻点画面中间（`24% ~ 76%`）直接呼出智绘姬原生预览灯箱（看高清大图 / `❮ ❯` 切换历史重绘版本 / 下载 / 删除），轻点左侧回封面、轻点右侧翻手记/信笺（全屏左右滑动手势仍支持任意位置翻页），并内置 `380ms` 节流防连点误触智绘姬双击重绘。
- **手札 & 推文无缝同步智绘姬历史重绘切图**（`src/integrations/chatu8-folio.js` / `chatu8-sns.js`）：仅对已绑定的单个原图 `<img>` 挂轻量 `src` 属性监听（零性能开销、卸载即清理），在智绘姬预览灯箱切回上一张/下一张历史图后，手札第 2 页立即原地更新画面（不跳回封面，自动重算横竖 `aspect-ratio` 与边缘吸色），推文卡同步重新校准昼夜底色与横竖幅。

# v6.7.2 彻底修复横图手札显示不全与多图滚动渲染性能优化

- **彻底修复彩蛋横图（`1216×832`）手札/信笺被拉成竖条裁切显示不全的问题**（`src/integrations/chatu8-folio.js` / `chatu8-folio.css`）：
  - 根因：原 CSS Grid 将第 3 页 350 字整页信笺与第 2 页原画放在同一流格内，导致横图画框被信笺固有高度撑成竖长条进而裁切原画左右半幅；
  - 修复：移除冗余 `<img class="zhj-folio-sizer">` 节点，改用纯 CSS `aspect-ratio`（按 `size` 初始化并在原画 `load` 后按真实宽高比校准）+ `data-page="1|2|3"` 三态绝对定位解耦：
    - 第 1 页横图封面极致紧凑排布（`340px` 窄屏手机带 `🎲 番外特典` + 20 字标题仍 100% 完整零截断）；
    - 第 2 页横图原画严格锁定真实宽高比 + `object-fit: contain`（**100% 满幅 0 裁切、0 黑边**）；
    - 第 3 页翻开手记 / 150~350 字整页信笺时自动切换流态舒展完整展示全文，告别 `230px` 矮缝滚动。
- **全面优化多张手札并存时的滚动与 GPU 渲染性能**（`src/integrations/chatu8-folio.js` / `chatu8-folio.css` / `chatu8-sns.js`）：
  - 边缘自动吸色改为单张错峰异步队列（翻到第 2 页时立即生效，首屏 7 图并发加载 0 次同步 GPU→CPU 像素回读停顿）；
  - 静止态撤除 `perspective` 3D 合成层并对非当前页启用 `visibility: hidden` 跳过背面绘制，同时为卡片容器增加 `contain: layout style/paint` 隔离，精简多层大半径阴影与 8 层压角渐变，GPU 填充率大幅降低；
  - 移除会触发移动端软件重绘的 `background-attachment: local`，改将信笺横线纹放在内部 `.letter-body` 走纯 GPU 合成滚动；
  - `chatu8-sns.js` 为已完整绑定容器新增 O(1) 快速通道，避免多图水合期重复哈希计算。

# v6.7.1 深度体检回归补丁（轮抽实时刷新、信笺横线随滚与划选复制保护）

- **自动轮抽换签实时刷新面板**（`src/director/bridge.js`）：`rotateEggFrontendIfAuto()` 自动换签写回预设后同步调用 `renderDirectorTab()`，即使预设面板保持打开，`轮抽中 · 当前签` 徽标也会立刻更新。
- **信笺长文滚动与复制手感优化**（`src/integrations/chatu8-folio.css` / `chatu8-folio.js`）：为 `.zhj-sheet-essay.is-letter` 增加 `background-attachment: local`，长信笺上下滚动时横线纸纹与文字同步移动不错行；并在翻页 `pointerup` 增加选区保护，划选复制文字时不再误触翻页。

# v6.7.0 手札外框与原画边缘自动吸色融合、150~350 字整页信笺版式、番外特典徽章与双核 17 全面适配

- **手札第 2 页外框与原画融合重构 + 四边自动吸色自适应装裱**（`src/integrations/chatu8-folio.js` / `chatu8-folio.css`）：
  - 彻底移除第 2 页生硬的厚实色外框与实色底栏切割，原画 100% 满幅零压损铺满，改为极克制的「四周柔光衔接 + 细腻内嵌线 + 四角相册压角 + 底部渐隐雾面签条」；
  - 新增零卡顿的 `sampleArtEdgePalette()` 图片四边自动吸色（仅图片解码完成时 4×2 离屏采样 1 次，耗时 < 0.5ms，跨域自动安全降级）：浅米手账底图自动配浅色暖雾底条与深色细压角，暗夜/丝绒图自动配深雾与烫金/霓虹压角；
  - 同步优化暗色皮肤书口厚度配色、翻页中途残影淡出速度、封面超长情境时间防截断去重，以及底部控制条随 7 套皮肤同色系柔和融合。
- **扩展 `<folio_note>` 150~350 字「整页连贯信笺笔记（`letter`）」版式与 `🎲 番外特典` 徽章**（`src/integrations/chatu8-sns-protocol.js` / `src/storage/sns-store.js` / `chatu8-folio.js` / `chatu8-folio.css` / `chatu8-sns.js` / `chatu8-sns.css`）：
  - 单容器双版式零新标签：`@p1`~`@p4` + `@sign|ps|signName|stamp` 自动分流第 3 页为无中缝整页信笺（左 `24px` 边栏线 + `28px` 横线纸纹，`talisman` 切传统朱丝栏 + 楷体，`text-indent: 2em; line-break: strict` 严防孤标点，底栏虚线落款与 `-5deg` 微倾方印），兼容旧版 `@seal` 与旧版存储数据零迁移；
  - 逐 `<image>` 块独立解析路由天然支持同楼层正片与末尾彩蛋跨协议混搭（如正片手札/纯图 + 彩蛋推文/整页信笺），当 `<title_styled>` 以 `🎲彩蛋` 开头时自动点缀轻量 `🎲 番外特典` 小胶囊。
- **内置导演台全面升级适配 `pri双核全体验17`（对齐导演台脚本 v2.7，向下兼容双核 4–16）**（`src/director/dual-core.js` / `panel.js` / `bridge.js` / `help-data.js` / `director.css` / `src/integrations/sync-controller.js`）：
  - 新增 3 档 **「✒️ 手札版式」**（双格手札 / 整页笔记 / 交替混排）与 5 档 **「🎁 彩蛋互动」**（纯图 / 推文 / 手札 / 笔记 / 🎲 自动轮抽），开启自动轮抽后在每轮生成结束时自动静默换签；
  - 补全 `ctrl_egg_count` / `ctrl_egg_mode` / `ctrl_folio_layout` 三项 `?` 帮助详解（共 28 项）及实时诊断。

# v6.6.1 完善三页手札与图文相册横竖图全端自适应

- **修复手机端横图（如 `1216×832`）撑高裁边问题**（`src/integrations/chatu8-folio.css` / `chatu8-folio.js`）：移除 `.zhj-folio-sizer` 固定 `min-height: 300px`，并将第 2 页原画设为 `object-fit: contain`，确保桌面端（竖 `430px` / 横 `560px`）与手机端（`100%` 全宽）横竖图均严格按自然宽高比 0 裁边完整展示。
- **横图专属紧凑排版 & 真实尺寸自动校准**：Shadow DOM 内同步 `.is-landscape` 状态（支持图片 `load` 后按真实 `naturalWidth/naturalHeight` 自动校准），收紧横图封面内边距与第 3 页行高（内部平滑滚动不撑破高度），古风 `talisman` 横图自动切横排题签防挤压；极简图文绑定相册内查看横图卡片同步放宽至 `560px`。

# v6.6.0 全预设通用三页掀页手札（7 套皮肤）、极简图文绑定相册、全预设通用彩蛋数量联动与双核 15 全面适配

- **全预设通用三页真掀页手札（`<folio_note>`）与 7 套纯 CSS 皮肤**（`src/integrations/chatu8-folio.js` / `chatu8-folio.css` / `chatu8-sns-protocol.js`）：
  - 任意生图预设在 `</prompts>` 后、`</image>` 前输出 4 行 `<folio_note>` 即可自动渲染绕左书脊真掀页三页手札（`封面 ➔ 原画 ➔ 上下双页折痕手记`，0px 楼层跳动、Shadow DOM 隔离、严格按需懒注入 CSS、零 `backdrop-filter`、零常驻动画）；
  - 内置 7 套辨识度极高的纯 CSS 皮肤，且每张手札卡片底部均支持 `🎨 换肤` 一键切换并持久保存：
    - 经典 4 套：`note`（现代棉麻手账）、`wax`（西幻羊皮火漆）、`talisman`（古风四眼线装 + 竖排题签）、`classified`（悬疑牛皮卷宗）；
    - 新增 3 套：**`sakura`**（Sweet Decoden 辣妹热粉拍立得 · 极淡粉豹纹相纸 + 奶油珍珠 + 糖霜滴胶亮字 + 可揭草莓封条）、**`lavender`**（Cyber Chrome Y2K 银铬电光紫拍立得 · 黑紫扫描纹 + 全息棱镜 + 液态银铬封签 + CCD 取景角框 + 青紫色散亮字）、**`velvet`**（福利私密专属 · 深酒红丝绒蕾丝 + 暗金缎带书签 + 绯红微光隐字封条）；
  - 支持 `**重点高亮**`、`~~点击揭开隐藏真心话~~`（防误触翻页）以及点击时间栏原地编辑防穿帮；开启「福利图自动丝绒手札」时，默认 `note` 手札若对应提示词含 `nsfw/explicit` 会自动升级为 `velvet` 皮肤。
- **极简图文绑定相册（`st_chatu8_bound_vault_v1` / `saved_cards`）**（`src/storage/bound-vault.js` / `chatu8-folio.js`）：
  - 手札卡与推文卡底部均提供 `⭐ 收藏` + `📖 相册` 入口，图鉴状态页同步提供 `📖 藏品相册` 入口（不挤占手机底栏 Tab）；
  - 每条收藏仅占 1~2 KB 纯文本 + 本地图片 URL 引用，相册内点击可直接原汁原味翻页/揭字/换肤/看推文盖楼；顶部「同时读取智绘姬原生纯图相册」开关默认严格关闭（`false`），常态 0 扫描开销。
- **全预设通用「彩蛋数量」自定义 & 自动变量联动注入**（`src/director/controls.js` / `dual-core.js` / `bridge.js` / `eggs/egg-engine.js` / `egg-ui.js` / `tavern-worldbook.js`）：
  - 彩蛋页直接开放 `每轮注入条数（1–5 条）` 自定义与「跟随预设彩蛋数量变量」开关，支持任意预设多条不重样彩蛋灵感批量写入世界书；
  - 预设页通用适配器与双核适配器同步识别任意预设中的 `彩蛋数量 / 彩蛋张数 / egg_count / eggCount / bonus_count` 变量，修改预设变量时立刻同步调整世界书注入条数。
- **内置导演台全面升级适配 `pri双核全体验15`（对齐脚本 v2.5，向下兼容双核 4–14）**（`src/director/dual-core.js` / `panel.js` / `help-data.js`）：
  - 新增 `单格_手札` 与 `多格_手札`（14 模式 / 79 门控 / 17 互斥组），新增 `folio` / `m_folio` 轮换项、`tweet ⊗ folio` 物理单协议互斥、4 条多行前端协议变量同步与 25 项 `?` 详解目录。

# v6.5.3 修复浅色主题输入框变黑与新增主动更新提醒

- **彻底修复浅色主题输入框黑底黑字不可见问题**（`src/director/director.css` / `src/ui/styles.css`）：
  - 在预设（导演台）页的 `基准页数`、`★ 高潮单格页` 数字输入框与自定义变量输入框、以及图鉴主弹窗内全部非复选/滑块类 `<input>` / `<textarea>` / `<select>` 上强制声明 `background` / `background-color` / `color` / `-webkit-text-fill-color` / `caret-color` 与 `color-scheme` 隔离，彻底免疫酒馆/TT 暗色全局表单样式穿透；同时显式保住 `::placeholder` 浅灰对比度。
- **新增零卡顿主动更新提醒体系**（`src/ui/updates.js` / `src/ui/modal-mount.js` / `src/ui/appearance.css` / `src/ui/panel-status.js` / `src/entry/bootstrap.js`）：
  - 启动 2.5 秒后按 24 小时缓存节流静默检查一次 GitHub 正式版（严格保持启动期 0 次 `/api/extensions/version` 后端 Git 调用）；
  - 发现新版后同步点亮：**悬浮球红点角标**（且随扫描刷新不丢失）、**状态页顶部可点击更新横幅**（支持「前往更新」直达设置更新区或「跳过」关闭此版提醒）以及**每版仅弹一次的轻量 Toast 提示**，并兼容原生扩展与酒馆助手双端。

# v6.5.2 修复刷新丢评的保存拦截 Bug、Swipe 串台与并发出图定时器冲突

- **修复 `saveChat()` 被静默取消导致的刷新丢评（P0）**（`src/storage/sns-store.js` / `src/integrations/chatu8-sns.js`）：此前 `writeMessageCard` 误将局部 `snsEpoch`（初始为 `1`）传入 `scheduleChatSave`，与全局 `chatSessionEpoch`（初始为 `0`）比对恒不等，导致 `extra.fg_sns_replies` 写盘被静默取消。现已统一按 `chatSessionEpoch` 核对并补充防抖实测断言，确保绑定后可靠落盘到聊天文件。
- **修复切换 Swipe 时旧 Swipe 评论误串台**（`src/storage/sns-store.js`）：`readMessageCards` 在目标 Swipe 无记录时不再回退读取不匹配的 `fromDirect`，严格保持各 Swipe 分支隔离。
- **隔离并发出图定时器 & 纯 IDB 兜底唤醒**（`src/integrations/chatu8-sns.js` / `sns-store.js`）：`onGenerateImageResponse` 改用独立 `imgRespTimers` 集合不再被水合扫表误清；并补充 O(1) 异步 `hasIdbCardsForChat` 探测，即使第三方插件清掉 `extra` 也能从本机 `ST_Fanwork_SNS_DB` 唤醒恢复；同源 `iframe` 按钮同样支持提前绑定。

# v6.5.1 修复推文评论偶发丢失与重绘/刷新漏挂问题

- **修复标签投影与智绘姬实产 `dataset.link` 差异导致的丢评**（`src/integrations/chatu8-sns-protocol.js`）：
  - 100% 精确对齐智绘姬 `convertNewXmlFormatToOld()` 与 `normalizePromptTag()`：无 `<centers>` 时同步输出 `|centers:;`、`<scene_composition>` 尾逗号不重复拼双逗号、`《》` 转 `<>`；
  - 新增 `looseDigest`（容忍 `|centers:` 差异、全角标点与空白/重复逗号）及 `sceneDigest`（`Scene Composition` 唯一兜底，兼容 `{{user}}` 宏或词替换修改角色词）。
- **按钮落地提前绑定 + 全通道覆盖**（`src/integrations/chatu8-sns.js` / `chatu8.js`）：
  - 补齐 `ch-llm-execute-request` / `ch-llm-execute-response` 通道；
  - 只要智绘姬把 `<button class="image-tag-button">` 插进 DOM 就立刻把对应 `<sns_replies>` 持久化进 `extra.fg_sns_replies` + IDB，不等漫长生图完成，彻底解决手动稍后点生图、生图耗时长或给较早楼层补图时掉评论的问题。
- **修复异步读图 / 离屏解码 / 重绘替换容器漏挂**（`src/integrations/chatu8-sns.js`）：
  - `generate-image-response` 按 `requestId` 做 `[30, 180, 500, 1200]ms` 精准复查；刷新/切聊天仅对含未挂齐推文的楼层做有限次水合补扫（全部挂齐立刻停表，无推文聊天 0 定时器 0 扫描）；
  - 仅对已绑定的单个 `.st-chatu8-image-span` 挂浅层 `{ childList: true }`（`subtree: false`、绝不碰 `#chat`）监听，双击重绘或预览切换历史图触发 `span.replaceChildren` 时瞬间重挂评论并重算昼夜主题色。

# v6.5.0 双核 14 导演台全适配、无侵入推文评论区无缝拼接与零深层监听性能优化

- **内置导演台全面升级适配 `pri双核全体验14`（对齐脚本 v2.4，100% 向下兼容双核 4–9）**（`src/director/dual-core.js` / `panel.js` / `help-data.js` / `bridge.js`）：
  - 新增第 12 模式 `单格_推文`（`🐦 动态推文帖`，4 条互斥门控，73 门控全 144 种组合严格命中 17 个互斥组）；
  - 新增拍立得三档款式选择器（`✨ 轻小表情` / `💖 浓Emo` / `🤍 纯无字`，原子同步 5 个风味变量）；当处于 `单格_拍立得 + 纯净无字` 时门控自动按有效气泡 `关` 生效，绝不覆写用户的全局气泡开关；
  - 新增单格轮换 `tweet` 载体与双拼限流锁（`enforceTweetDualMixRule` + `🐦推文双拼` 快捷按钮，禁止 `tweet` 混入普通原画轮换或 ≥3 载体混拼）；修复 14 代原包在 `readMix` 中被误判自定义的保护锁问题，损坏 14 预设只读拦截绝不降级乱写；
  - 导演台帮助目录扩展至 23 项并补充实时诊断提示。
- **无侵入智绘姬 `<sns_replies>` 动态推文无头像 1:1 评论区无缝拼接**（`src/integrations/chatu8-sns-protocol.js` / `chatu8-sns.js` / `chatu8-sns.css` / `src/storage/sns-store.js`）：
  - 零修改智绘姬源码、零 Canvas 压图：在 `ch-llm-image-gen-response` 原始全文中独立捕获 `</prompts>` 后的 `<sns_replies>` 协议块，复现智绘姬标签投影并以不可变 `button.dataset.link` 主键精准对齐，遇不可消除歧义拒绝误绑；
  - 原地增强 `.st-chatu8-image-container` 保留原始 `<img>` 节点（单击灯箱、双击重绘、长按编辑 100% 完好），评论流隔离在局部 Shadow DOM 中彻底杜绝样式污染与宿主 `TreeWalker` 二次误扫；支持桌面端竖图 `430px`/横图 `580px`、手机端 `100%` 严丝合缝对齐、`3×1` 离屏 Canvas 底边三点中位数昼夜吸色（重绘自动重算、跨域静默回退）、折叠展开突破 `2000px` 限高、红心点赞 +1 与超 3 条折叠展开；
  - 主权威持久化至 `message.extra.fg_sns_replies`（含 `swipeId` / `swipe_info` 隔离与 `1000ms` 防抖安全保存，0 Token 污染，随 JSONL 聊天导出迁移），辅以独立有界 IndexedDB `ST_Fanwork_SNS_DB`（上限 1000 张 / 8 MiB LRU）缓存与本地点赞状态；
  - 采用文档捕获阶段 `load` 委托 + 懒注入 CSS，普通聊天与非推文生图 0 扫描、0 写盘、0 样式注入；设置页提供「推文评论区无缝拼接」总开关（默认开）与「清推文缓存」按钮。
- **彻底拔除彩蛋模块 `#chat` 深层 `MutationObserver`**（`src/eggs/egg-engine.js` / `src/integrations/chatu8.js`）：
  - 彩蛋生图自动轮换改为复用现有 `generate-image-request` 事件分发与按钮捕获拦截（并显式排除推文卡片内交互），彻底消灭挂卡触发彩蛋轮换与流式聊天 DOM 监听负担。

# v6.4.4 修复全局扩展目录 / TT 酒馆 404 后端误报

- **精准判域消除 `Failed to get extension version: Not found` 误报**（`src/entry/native-extension.js`）：查询扩展版本前，先读取 SillyTavern 前端内存 `extensionTypes` 或调用零报错只读接口 `GET /api/extensions/discover` 确认扩展位于 `global` 还是 `local` 目录再定向请求 `/api/extensions/version`；若当前环境未在已安装目录中发现扩展则不再盲发 `/version`，彻底消灭 TT 酒馆 Android / 全局安装模式下的 404 后端报错弹窗。

# v6.4.3 原生扩展聊天与启动期卡顿彻底修复

- **修复原生扩展后台静默写书强刷世界书 DOM 卡顿**（`src/platform/st-adapter.js`）：原生 `saveNativeBook` 现严格遵守 `{ render: 'none' }`（不再触发 `reloadWorldInfoEditor`），常规写书也将第二参数 `loadIfNotSelected` 从 `true` 修正为 `false`，彻底消除平时每条 AI 回复、切聊天时的全页面世界书编辑器重绘掉帧，也不再强行切换用户当前查看的世界书。
- **修复原生扩展启动期后台 `git fetch` 卡顿**（`src/entry/native-extension.js`）：`/api/extensions/version` 探测改为进入图鉴「设置」页签时按需懒执行并缓存，酒馆启动和平时聊天 0 次调用后端 Git 进程。
- **优化彩蛋监听在 AI 流式输出时的 DOM 扫描开销**（`src/eggs/egg-engine.js`）：自动跳过流式输出的叶子纯文本排版节点，减少非生图阶段的无效 `querySelector` 遍历。

# v6.4.2 无侵入 NovelAI V4.5/V5 `Text:` 换行与后缀自动修复

- **零侵入修复智绘姬 NovelAI `Text:` / `teXt:` 吞换行与粘连问题**（`src/director/nai-text.js`，无需修改智绘姬任何文件，兼容 `st-chatu8` v2.8 ~ v3.2.6+）：
  - 在生图瞬间捕获聊天楼层原文 / `extra.images` / 编辑弹窗 `change` 中的原始多行快照，并于 NovelAI 生图 `fetch` 出口（浏览器直连 `/ai/generate-image` 及酒馆代理 `/api/novelai/generate-image`，含分角色 `char_captions`、`characterPrompts`、` | ` 拼接与局部重绘 `infill`）自动恢复标准双换行空行 `\n\n`，并将紧贴句号的 `.Text:` 规范为 `. Text: `，同时救回被转半角或误删的全角标点与中文括号；
  - 仅在同时满足「开启开关 + NovelAI 后端 + 含 `Text:`/`teXt:` + 尾巴为已知后置固定词/质量词/后置替换规则」4 项条件时，才将误拼在 `Text:` 后的后缀无损搬回 `Text:` 之前，严格防止短文本跨图串台与误搬正常台词；
  - 非 NovelAI 请求、普通无 `Text:` 提示词与负面提示词 100% 原样透传；设置页提供「NAI Text: 换行修复」开关（默认开启），关闭或热卸载即恢复原生 `fetch`。

# v6.4.1 原生扩展内置更新、一键分支回退与启动崩溃应急恢复壳

- **原生扩展内置正式版更新检测与红点提醒**：在 SillyTavern 原生扩展模式重新启用 24 小时自动检测 GitHub 正式版与设置按钮红点提醒，支持查看更新说明、一键拉取更新（调用酒馆官方 `/api/extensions/update`）与「立即刷新页面」生效。
- **一键回退上一稳定版（`prev-stable`）与切回主线**：检测为 Git 克隆安装时自动显示「回退上一稳定版」按钮，通过酒馆官方 `/api/extensions/branches` + `/api/extensions/switch` + `/api/extensions/update` 一键切到 `origin/prev-stable`（或最新 `backup/v*` 备份分支），并保留全部本地配置与词库；处于回退分支时自动翻转为「切回主线 main」。
- **启动崩溃独立应急恢复壳**：原生扩展初始化发生异常时，独立于主面板自动在酒馆「扩展设置」面板挂出「⚠️ 同人图鉴启动异常（应急恢复）」卡片，即使主界面完全崩溃也可直接一键回退上一稳定版或切回主线，同时保留酒馆「扩展 → 管理扩展 → 切换分支」兜底说明。

# v6.4.0 通用正文生图预设精简适配与 Director Schema v1

- 新增第三方正文生图预设精简适配（`generic` 适配器），坚持「能不动就不动」：只锁定智绘姬当前生效 `image_gen` 预设，屏蔽底层管道变量、ToolCall 与触发词库，按需精准适配：
  - **生图数量无损控制**：原位读写 `{@setvar::生图数量::...@}` / `{{setvar::生图数量::...}}`，全程按字符串保留 `3`、`3-4` 与自然语言策略；支持快选胶囊、自定义自由文本（拦截宏注入字符）、原值快照一键恢复及单次修改撤销。
  - **预设彩蛋四档零侵入适配**：支持已有 `彩蛋开关` 变量（保持原词典对偶）、独立常驻彩蛋条目开关，以及「大乘初期」类 0 声明孤儿 `getvar` 的打开零写入 + 用户主动确认后安全补写；无彩蛋预设（如昆仑系列）干净不渲染彩蛋卡片。
  - **极少量明确功能开关**：正向白名单支持明确互斥对（如「男性向预设 / 女性向预设」，异常态不自动改）及明确【开关】常驻生图条目，绝不误曝底层管道条目。
- 新增轻量开放协议 `Director Schema v1`（`docs/director-schema-v1.md`）：第三方作者只需在预设内添加一条 `enabled: false`（0 Token）的 `zhj_director_schema` JSON 条目，即可声明最多 6 个核心控件（`count` / `toggle` / `entry` / `exclusive`），畸形 JSON 自动安全降级。
- 首页快捷卡、完整预设页与彩蛋页顶部联动条全面适配三档预设与同人图鉴原生皮肤；单控件预设自动单列居中，多控件双列排布。

# v6.3.0 正文生图预设与双端导航

- 手机底栏常驻状态、作品、服装、预设、彩蛋和摸鱼台，柏宝绘按需显示。标题旁的问号打开说明，齿轮打开设置。桌面搜索移到首行。设置中可开启「记住上次页签」。
- 智绘姬当前正文生图使用可写双核预设时，状态页提供可折叠的数量、模式、气泡和彩蛋快捷卡。预设页提供双核导演台的 11 种模式、自选混搭池、精确配额、高潮页、17 组互斥修复与 21 项说明。
- 仅调整当前运行配置。编辑器占用、摸鱼台借用、其他请求共用时暂停写入，修改前再次核对目标和原值。非双核预设仅展示档案与预设名。图鉴彩蛋注入和预设末尾彩蛋可互相跳转、分别开关。

# v6.2.0 SillyTavern 原生扩展与酒馆助手双端构建

- 新增原生扩展入口，可从魔棒菜单、`/atlas` 和扩展设置打开图鉴。原生版由酒馆管理更新，酒馆助手版沿用脚本更新与回退。
- 两端共用世界书、消息和事件适配层。支持群聊成员、附加世界书与聊天世界书，保留柏宝绘出口及排除设置。
- 原生扩展优先启动，酒馆助手版检测到原生实例时自动停用。两端沿用同站点上的配置、IndexedDB 词库和内联 Worker。

# v6.1.5 双端 7 级统一字号阶梯精修与全页签 UI 细节修复

- **双端统一语义字号阶梯（零破坏皮肤与布局）**：在 `appearance.css` 的 `#__MODAL_ID__` 内统一收口 7 级语义字号变量，解除 `max(13px, ...)` 对次级文本与 `0.9` 紧凑缩放档的锁死；以高密度角色卡为锚点将作品卡、服装卡、状态列表对齐到同一视觉秩序（桌面卡片名 `14px` / 元数据 `12px` / 胶囊 `11px`；手机卡片名 `13.5px` / 元数据 `11.5px` / 胶囊 `10.5px` / 底栏 `11px`），同时严格保留手机端 `44px` 触控热区与输入框 `16px` 防 iOS 放大。
- **全页签 UI 细节体检修复**：
  - 补齐 `--fg-tx` / `--fg-sub` 主题变量映射，修复深色模式下分类胶囊、形态抽屉与柏宝绘预览回退默认黑字的问题；
  - 补齐 `.fg-bb-badge.warn` 深色模式高对比字色；
  - 为状态诊断预览 `#fg_diag_preview` 补齐 `overflow-wrap: anywhere` 防止超长无空格英文 Tag 串撑宽手机容器；
  - 修复桌面左侧栏 `.fg-side-filters` 下拉框（`全部地区` / `全部年代`）窄宽折行问题，改为单行省略号不折行。

# v6.1.4 柏宝绘零正文 Token 出口模式（outlet）与三档清晰单选

- **默认严格 0 主聊 Token，绝不偷烧额度**：将柏宝绘世界书挂载重构为单一下拉选择「不自动挂载（默认 · 智绘姬推荐 · 主聊 +0 Token）」「柏宝绘零消耗模式（推荐 · 主聊 +0 Token）」「传统注入模式（正文 AI 可见 · 明示会增主聊 Token）」，并配上直观大白话说明，避免装了柏宝绘但主用智绘姬的用户不知情消耗主聊 Token。
- **柏宝绘零消耗出口（`position.type: 'outlet'` + `outletName: 'fanwork_atlas'`）**：开启后自动挂载中转书并把条目写入专属出口 `fanwork_atlas`——主聊预设不含该宏即严格 **+0 Token**；柏宝绘独立模式与智绘姬 100% 开箱即用；柏宝绘预设模式提供「一键复制 `{{outlet::fanwork_atlas}}` 宏」按钮，粘贴进生图预设同样 0 主聊消耗。
- **切回关闭自动清理全局绑定**：从开启模式切回「不自动挂载」时自动从酒馆全局世界书列表移除 `【同人图鉴_动态绿灯】`（保留用户其他全局世界书），并在手动绑定态提供「取消全局挂载」按钮；同步更新数据基线至 `2026.12.17-v5.49.0`（282,679 角色 / 19,433 作品 / 150,375 服装）。

# v6.1.3 修复柏宝绘（ST-BaiBai-Image）世界书发送与时序竞态 BUG

- **自动启用酒馆全局世界书（仅柏宝绘生效）**：修复仅写中转世界书但未在酒馆启用导致柏宝绘 `checkWorldInfo` 读不到的问题；仅当检测到已安装柏宝绘且开启联动开关时，保留用户原有全局世界书并自动启用 `【同人图鉴_动态绿灯】`，自检页新增实时激活状态诊断与「一键启用世界书」按钮（未安装柏宝绘时零触发，零影响智绘姬）。
- **消除 200ms 时序竞态，修复新角色首楼漏发**：检测到柏宝绘时，在 `MESSAGE_RECEIVED` 与 `MESSAGE_SWIPED` 上取消 200ms 防抖改为 0ms 立即抢先同步，赶在柏宝绘 `CHARACTER_MESSAGE_RENDERED` 自动分析前落盘最新世界书条目。
- **自动命中条目蓝灯防裁剪漏发**：检测到柏宝绘时默认将中转书内的自动命中条目写为 `constant` 蓝灯常驻（自检页可按需切回绿灯），避免柏宝绘裁剪单楼正文（如 `<bbs_start>` 或自定义剔除标签）造成二次关键词漏触发。
- **柏宝绘自检面板完善**：接入柏宝绘共享排除名单检测（`extensionSettings['baibai_exclude_settings']` 整本世界书/条目正则/当前角色排除预警），修复关闭「发送角色词条」时的假计数与空写回旧条目的显示 BUG，补齐 `st-baibai-image:changed` 与排除变更事件的按需刷新监听。

# v6.1.2 修复智绘姬看全文无反应并改为默认关闭

- 修复点击「📄 看全文」时因内部转义函数名写错导致弹窗打不开、无反应的 BUG，并在自动化测试中补齐真实弹窗挂载校验；同时增加 `eventOn` 兜底订阅兼容。
- 「智绘姬 AI 回复看全文」改为**默认关闭**（关闭态 0 事件监听、0 节点注入），需要查看超过 3 万字的完整 AI 回复时可在同人图鉴「设置」页勾选「智绘姬 AI 回复看全文」即时开启或关闭。

# v6.1.1 手机端帧率与启动卡顿专项优化

- **15 万服装 2-gram 索引改为大库启动懒构建**：`buildIndexAsync` 启动期不再同步硬建 150,375 套服装的 `outfit2Gram` 倒排索引，改为在首次触发 `scanTextForOutfits` 时按需瞬间构建，未开服装自动触发时启动 0 耗时、0 额外堆内存，结果 100% 等价。
- **作品目录与服装主索引全面接入 10ms 时间切片**：新增 `buildOutfitIndexAsync` 与 `syncUniqueNamesAndWorkCatalogAsync`，将原本同步阻塞 700~900ms 的服装主键与 1.9 万部作品目录构建彻底切碎，大幅压低最大单帧耗时与 LongTask。
- **修复 FPS 监测器自身拖慢帧率问题**：实时 FPS 监测每 500ms 刷新时不再重复调用 `getElementsByTagName('*')` 遍历宿主 5 万+ DOM 节点，并跳过按钮点击首帧尖峰，还原真实顺滑帧率。
- **旧版分片缓存后台静默升级原生对象**：从旧版原地升级且本地仍为 JSON 字符串分片缓存时，启动后于后台逐片静默升级为原生结构化对象（免重新下载 27 万数据包），下次打开直接省去近 700ms 解析耗时并降低启动内存峰值。

# v6.1.0 同源扫描内核、模块化架构治理与纯安全构建瘦身

- **主线程与 Worker 零分叉同源扫描内核**：抽取零 DOM 依赖纯函数扫描内核 `src/core/scan-core.js`，主线程 `scanner.js` 直接复用，构建期由 `assembler.js` 同源注入 `scan-worker.js`，从架构根源消除正则、年份皮肤判定与作用域匹配分叉风险，并完整保留 `diyPatch` 增量协议与对拍等价性。
- **超大模块职责拆分与摸鱼台纯 CSS 化**：将 `moyutai-style.js` 迁移为纯样式文件 `src/eggs/moyutai.css` 并统一接入样式装配管线；将 `moyutai.js` 与 `modal-mount.js` 按高内聚职责拆分为 `moyutai-catalog.js`、`moyutai-lightbox.js`、`diy-editor.js` 等独立子模块。
- **公共基础设施收敛**：新增 `src/core/infra.js`，统一提供 `OverlayStack`（LIFO 后进先出 `Escape` 键逐层关闭栈，彻底杜绝多层遮罩叠加时误关底层面板）、`PersistStore`（统一防抖持久化写入与销毁前自动刷盘）及 `DelegatedRouter`（轻量化事件委托路由）。
- **历史死样式清理与纯安全构建瘦身**：精准清理 `styles.css` 与 `moyutai.css` 中无引用的历史废弃规则（四套主题、四向安全区与双端断点零偏差），并在构建装配管线新增纯安全级内联 CSS 压缩与词法级无副作用 JS 注释/空白瘦身，大幅降低单文件发布包体积。
- **智绘姬 AI 回复完整全文查看（零侵入只读）**：纯只读监听智绘姬官方事件广播（`ch-llm-test-result` 等），绕过智绘姬 v3.2.6 测试框 30,000 字符预览截断，在「AI 回复」上方挂载轻量工具条，支持一键大窗看全文（含开头/末尾跳转与关键词定位）、一键复制全文及导出 `.txt` 文件，不改智绘姬任何代码与配置。

# v6.0.0 摸鱼台积木 3.0、双语深层 AST 与全栈性能架构升级

- **摸鱼台积木 3.0 与 A/B 试衣快照槽**：支持零占位符将积木内联插入正面或角色正文的任意安全词边界（`inlineAnchor`，旧存档无缝默认段尾）；内置手动编辑实时偏移平移、非法词内/权重块/`Text:` 台词边界自动吸附、`leftCtx`/`rightCtx` 上下文重锚定与彻底失配安全退让段尾三重锚点自愈；支持框选正文原地收为积木且编译输出保序、可视化混排芯片流调序及持久化 A/B 试衣快照槽一键对比切换。
- **智绘姬双语深层 AST 增强**：支持拆解 `{{1.2::tagA, tagB, tagC::}}` / `1.2::tagA, tagB::` 等多词共享权重组为独立带权已译子胶囊，单删组内词条精准保持闭合与逗号整洁、删空自动整组剥离；无损透传 `<lora:name:0.8>` 内联语法以及 `target#` / `source#` / `mutual#` 前缀组合词；支持中英混写提示词中的纯中文片段识别为 `zh_direct` 直译胶囊并参与定位与反删。
- **冷启动提速、内存减半与第 10 列 `traits` 保真**：IndexedDB 热分片、正文分片与快照升级为原生结构化对象存储，100% 透明兼容读取老用户本地旧版 JSON 字符串缓存；新增 `buildIndexAsync` 帧预算时间切片异步索引构建，消除冷启动主线程长任务阻塞；全面修复导出回填、增量合并、去重与 DIY 自建链路丢失角色第 10 列外貌特征位掩码 `traits` 的问题。
- **12.3 万词典列式 2-gram 索引、彩蛋轻量目录头与 Worker DIY 增量同步**：离线中英词典升级为紧凑列式数组与惰性 2-gram 倒排检索，消除按键补全全表遍历；摸鱼台彩蛋目录改为常驻轻量目录头、点击/抽卡/专译时按需从分片补水并在关窗后释放分片缓存；新增 Worker `diyPatch` 增量同步协议，DIY 增删改覆盖角色免销毁 Worker、免重传 27.6 万全量记录，扫描与检索结果与全量重建严格等价。
- **实例级热重载零泄漏与双端触控体验打磨**：引入实例级 `lifecycleAbort`（`AbortController`）统一托管全局事件监听，移除 `topWin.__fgBaiBaiReadyBound` 永久锁并在销毁时彻底回收全部动态浮层与样式节点；加固脚本原地更新重定向兼容、镜像回退与沙盒借用期忙碌门禁；新增桌面/移动端悬浮球统一 Pointer 平滑拖拽、手机软键盘弹出底栏智能避让与底部抽屉下滑关闭手势。

# v5.9.2 稳定性与检索性能修复

- 修复摸鱼台沙盒生图与智绘姬生图前拦截门竞态导致临时沙盒参数被持久化落盘的问题：摸鱼台请求直通跳过聊天同步门禁，借用沙盒期间延后设置保存并写入会话级崩溃恢复快照，启动时自动自愈还原残留配置。
- 修复独立 Web Worker 年份后缀中点皮肤正则缺失转义反斜杠的问题，确保 Worker 与主线程扫描结果严格一致。
- 修复服装自动触发误扫带楼层标题预览文本的问题，改为仅扫描纯净正文并接入 `outfit2Gram` 倒排索引，结果与全表扫描严格等价且检索大幅提速；智绘姬正则清洗改为单次合并调用并增加单飞互斥与焦点避让。
- 修复智绘姬双语对照插词栏与撤销按钮缺失 `--bi-bd` 等 4 项 CSS 变量的问题；手机端收起抽屉定位原文时保留 20 步撤销栈；修复摸鱼台积木分槽精修模式下安全插词误写入主块的问题。
- 移除摸鱼台角色检索中同首字 400 条与全库 45,000 条截断上限，升级为响应 DIY 热改的全量 2-gram 倒排检索；补齐图鉴暂停时释放自动联动条目及多处搜索输入框的中文输入法 `isComposing` 组词保护。

# v5.9.1 手机/横屏/小平板全尺寸适配与刘海屏安全区修复

- 作品→角色页顶部面包屑栏改为桌面单行、移动端（≤899px）清爽双行自适应，精简「加入仅扫」按钮文案并将完整说明移入悬停提示，彻底解决窄屏按钮重叠与作品标题被挤没的问题。
- 修复角色卡单行触发词被 `.fg-item` 居中、多行左对齐的视觉错位，统一全宽左对齐，并同步屏蔽角色卡「解除屏蔽」按钮靠右对齐；筛选行允许窄屏折行，最低贴数与 DIY 编辑器输入框纳入移动端 16px 防 iOS 自动放大规则，云端资源中心状态支持最多 2 行折行不截断。
- 全面补齐四向刘海屏/挖孔屏/灵动岛安全区变量（`--fg-safe-top/right/bottom/left`）及 TT 酒馆软键盘变量 `--tt-ime-bottom`，修复 `≤600px` 媒体查询覆盖顶部安全区的回归 BUG，新增横屏矮视口紧凑适配，并为所有底部抽屉与摸鱼台底栏接入安全区。
- 统一工作台侧栏底抽屉与形态图鉴抽屉至 `≤899px` 断点（消除 `641–899px` 横屏/折叠屏/小平板断点分裂），抬升侧栏抽屉层级高于弹窗层，弹窗打开时自动隐藏悬浮球防穿帮，并顺手修复桌面端点击「← 返回作品」后左栏被拉成整行的旧问题。

# v5.9.0 智绘姬双语安全插词与摸鱼台积木排位升级

- 智绘姬「编辑图片标签」双语对照新增「＋插词」与 20 步独立撤销：点选任意词块设为锚点（支持词前 / 词后 / 段首 / 段尾），离线 12.3 万词典中文搜英文通过零长度插入精准写回原文，段尾自动避开 `| centers:` 与 `Text:` 台词；修复中间等长修改导致的坐标漂移。
- 摸鱼台「生成前二次轻触确认」改为默认开启防误触（可在配置页随时切回单击直出）。
- 摸鱼台积木 2.0 修复跨角色假移动问题，改为同作用域真实排位；新增可视化「⇅ 排序」模式（置顶/前移/后移/置底与点选落点）、全开/全关、一键复制克隆、文本框选中文字一键收为积木、精修层内安全插词及 15 步积木操作撤销。

# v5.8.2 修复主图鉴检查误报有更新

- 修复云端资源中心「检查资源」拉取主图鉴 `manifest.json` 时默认优先命中 jsDelivr 旧缓存、且仅按字符串不等判定版本的问题：现优先直连 GitHub Raw（加时间戳绕过缓存），并按语义版本与日期有序比较，落后镜像不再将本机新版误报为「有更新」。

# v5.8.1 词典版本检测与手机防误触修复

- 云端资源中心第 3 项「中英双语词典」接入远端 `dict/tag_zh_meta.json` 与本机独立同步凭证 `tag_zh_sync_meta_v1`，支持准确显示「已最新 / 有更新 / 本地导入 / 本地较新」；老缓存同步一次后即可持续精准判别，写入失败保留旧库不损坏。
- 手机端摸鱼台新增三层防误触生成：切入/重开 600ms 保护与新手势 `pointerdown` 校验、抽屉/精修浮层遮罩移至 `.fg-nai` 同级彻底盖住底栏与背景 `inert` 禁用、4 个生成入口统一守卫与空提示词拦截；平时正常生成保持单击直出，配置页提供默认关闭的可选二次轻触确认开关。
- 统一手机顶/底安全区变量，窄屏顶栏优先将「运行中」收为绿色状态圆点以保证「同人图鉴」四字完整不截断。

# v5.8.0 双端操作与脚本更新

- 手机上用底部导航切页，顶部直接搜索角色，更多功能集中在「更多」。电脑保留横向导航，状态和诊断分栏，支持 Ctrl / ⌘ + K。切页可保留滚动位置。
- 从状态列表展开查看命中原因和写入内容，区分移出与屏蔽，支持撤销。增加配色色块与明暗切换，保留已有配色选择。
- 打开图鉴可自动检查正式版。点击「确认更新」后校验并备份，通过酒馆助手在原位置安装，可在同一浏览器回退上一个版本。旧版首次升级仍需导入一次 JSON。
- 云端资源按勾选同步。修复图鉴版本检查对响应格式的误读，区分词典本机可用和远端版本状态。

# v4.5.4 摸鱼台修复版

## 修复内容

- **正负面与分页**。修复分页点击被外层容器覆盖、输入框失焦重建界面吞掉首次点击的问题。正负面编辑会更新预览，生成读取当前稿。旧版整稿覆盖会显示在正面框内，可点「切回积木拼接」继续使用角色和积木。
- **角色与生成**。修复关闭或删除角色后服装、动作串给其他角色。移除角色后，原本明确绑定到该角色的积木留在素材栏等待重绑。切到 NAI V4.5 后超过 6 个分角色会提示先关闭多出的角色。NAI V5 支持 18 个分角色。连续点击只发一次请求，失败、停止等待和超时会释放生成状态并恢复借用的智绘姬配置。
- **素材读取**。摸鱼台现在通过现有图鉴接口读取角色和服装正文，通过彩蛋索引读取云端分片。选中的彩蛋会把画面词、角色词和已有的全局负面带入提示词组装。
- **词典入口**。顶栏新增「📖 词典」，支持单独云端同步和本地文件导入。查到词后可选「加到正面」或「加到负面」。导入成功的词库会保存到当前浏览器。

## 安装和使用

1. 在这个版本的附件中下载 `fanwork-atlas-v4.5.4-tavern-helper.json`，用酒馆助手脚本管理导入并启用。需要手动粘贴脚本时可用同版 JS 附件。
2. 在「图鉴绿灯 → 摸鱼台」填「正面」和「负面」，或从「角色」「素材」加入内容。点「实发透视镜」检查结果，再点「生成」。手机可从底栏打开「实发」和画布。
3. 在「摸鱼台 → 📖 词典」点「云端同步」或「从文件导入」。支持官方 `.json.gz` 和解压后的 `.json`。 [中英词典 · 87,346 条](https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/dict/tag_zh_dict.json.gz) · [分类标签 · 8,420 条](https://raw.githubusercontent.com/oju706/egg-sharded-v2-/main/dict/danbooru_tags_curated.json.gz)

## 维护交接

- `src/eggs/moyutai.js` 包含工作台页面、输入事件、图鉴正文和彩蛋读取，以及智绘姬请求。事件沿用 `generate-image-request`，正面走 `prompt`，全局负面走 `negative_prompt`。
- `src/eggs/moyutai-engine.js` 按角色的原始槽位分配素材，给出场角色连续编号并组装 `Character n UC`。
- `src/eggs/tag-zh-dict.js` 复用两个词库的云端加载与 IndexedDB 缓存，增加文件导入。中英释义使用 `d` / `a`，分类标签库使用 `categories` / `tags`。
- 回归覆盖构建产物一致性、真实 v5.35.0 数据包、角色素材归属和模型槽数。页面发包使用模拟的智绘姬响应。
