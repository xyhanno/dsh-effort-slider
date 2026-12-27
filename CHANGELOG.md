# 迭代记录

# dsh-effort-slider

模仿 zcode / Codex 客户端「模型思考强度」滑杆的 DSH 插件。本文件夹是本次对话的独立产物目录。

- 会话 id：`session-fa4f4ac9-dbc0-48c6-af0f-87a2d8310fc6`
- 最近收尾：2026-10-27（`/wrapup`）

## 目标
1. 先在 GitHub 调研同类开源插件 ✔
2. 实现 DSH Web 客户端插件：滑杆上方文字 = 档位名称，档位个数 = 模型自带档位数，拖动/松手提交效果对齐 Codex ✔
3. 离线测试全部通过（28 项）✔

## GitHub 调研结论（同类插件）

| 仓库 | 星数 | 借鉴点 |
|---|---|---|
| [HanaAyane/dsh-reasoning-effort](https://github.com/HanaAyane/dsh-reasoning-effort) | ★248 | 档位数据源 = `model.reasoning.efforts`；松手才 select；目录 store 用 useSyncExternalStore 订阅 |
| [mrSutivu/plugin-effort-slider](https://github.com/mrSutivu/plugin-effort-slider) | ★3 | 刻度滑杆交互（pointer capture、键盘 ←/→/Home/End、ARIA slider）；accent 只取 `--dsw-alias-button-info-fill` 主题变量 |
| [bakabaicai/DSH-Codex-reasoning-effort-slider](https://github.com/bakabaicai/DSH-Codex-reasoning-effort-slider) | ★7 | 「Codex 桌面版同款」定位 |
| [MEMZ-JZY/DSH-Claude-Style-Reasoning-Slider](https://github.com/MEMZ-JZY/DSH-Claude-Style-Reasoning-Slider) | ★8 | 替换原生模型选择器方案（本项目未采用：走官方空槽更稳） |

## 实现要点

- **槽位**：注册进官方发布、当前无人占用的 `conversation.input.right`（additive、replaceRisk none，来自 dsh-client-ui-conversation 的 slot 契约），不遮蔽原生模型选择器。
- **数据**：与官方模型选择器共用同一个 `modelDirectories.directoryFor(sessionId)` 会话目录（`.store/.load()/.select()`），读写路径与原生完全一致。
- **档位**：`efforts` 直接取自当前模型目录（本机 zcode/GLM-5.3 = min/low/medium/high/max 5 档），模型切换时档位数与文字自动跟随。
- **交互**（对齐 Codex）：拖动中滑块连续跟手 + 档位文字即时变化；松手才提交一次（无 busy 闪烁）；键盘 ←/→/↑/↓/Home/End；完整 `role=slider` ARIA。
- **隐藏条件**：模型无 reasoning 档位（<2）或子代理会话时渲染 null。
- **主题**：全部颜色走 `--dsw-alias-*` 变量，深浅色自动适配，尊重 prefers-reduced-motion。
- **安全**：所有 hook 无条件运行（避免 hook 数量变化导致 React 崩溃）；locale 注册 zh/en 双语。

## 目录结构

- `plugin/` — 插件本体（供 profile link 引用）
  - `package.json` — 清单（client.platform=web, immediately=true）
  - `lib/client.js` — 浏览器端滑杆（ModuleLoader bundle，无构建步骤）
  - `lib/index.mjs` — host 端空实现
  - `cordis.patch.yml` — 空补丁层
  - `README.md` — 安装说明
- `test-plugin.mjs` — 离线测试（28 项全过：语法/契约/渲染/拖动提交/隐藏逻辑）
- `preview.html` — 交互式视觉预览（浏览器直接打开）
- `tmp/` — 调研中间产物（官方包解包等）

## 安装到 DSH（本机 link 方式）

1. 编辑 `C:\Users\xnno\.dsh\profiles\desktop\package.json`：
   - dependencies 加 `"dsh-effort-slider": "link:D:\education\AI\Code Works\Deepseek Harness Works\dsh-effort-slider\plugin"`
   - `dsh.profile.bundles` 数组加 `"dsh-effort-slider"`
2. `cd $env:DSH_PROFILE_DIR; pnpm install --no-frozen-lockfile`
3. 重启 DSH 桌面端（或 dsh web），刷新页面；输入框工具行模型选择器右侧出现滑杆。
   （client 插件纯前端：改 lib/client.js 后刷新页面即生效，无需重装）

## 运行测试

```powershell
& "C:\Users\xnno\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" ".\test-plugin.mjs"
```

## 「改了没生效」排查结论（重要）

用户反馈 v7/v8 修改后「颜色没变、窗口还抖」。逐层核实：
- 源文件与 junction 服务文件 **逐字节一致**（MD5 相同，29506B，含 v8 渐变 `a855f7` 与 `min-width:64px` 修复）
- 真正原因：**DSH 的 client bundle 按 `rev=<内容哈希>` 以 immutable 缓存下发**，rev 只在 **Host 进程重扫插件**（即应用重启）时才更新——**只刷新页面拿到的还是旧 rev 的旧字节**。
- 正确更新姿势：**完全退出 DSH 桌面端（含托盘）→ 重新启动 → 刷新页面**。
- 已加构建标记：bundle 内含 `build marker: dsh-effort-slider v8` 注释，可在 DevTools console 搜索确认运行中的版本。插件版本号升至 0.2.0。

## v22 修复三个「静默隐藏」缺陷（按钮不出现）

用户报告重启后 chip 又不显示。分析（未改代码）定位到三个代码级缺陷，全部修复：

1. **Hook 顺序违规（崩溃级）**：原 wrapper 在 `React.useState/useEffect` 之前就有 `if (!sessionId) return null;`。任一次 render 拿不到字符串 sessionId 时 hook 数从 0 变 2，React 抛 `Rendered more hooks...`；DSH 槽位层用 `SlotErrorBoundary` + `reportEntryError({abdicate:true})` 把该条目**永久移除**。→ 现在 **hooks 永远在全部条件返回之前**声明；条件返回全部下移到 hooks 之后。
2. **跨会话目录残留**：`useState(dir)` 只初始化一次，`resolved || dir` 让旧目录优先。→ 现在状态存 `{ id, dir }`，只有 `resolved.id === sessionId` 才可用；不等则按当前 sessionId 即时解析，`sessionId` 变化自动重新解析。
3. **目录加载失败后永不重试**：shell 的 `syncInputs()` 在目录请求失败时把状态设为 `error`（`groups: []`），我们原来只在 `idle/loading` 调 `load()`，于是 chip 永远 `hasReasoning=false` → 永久隐藏。→ 现在 `error` 走**有上限的退避重试**（1.2s×1…6 次），恢复后计数归零；未就绪期间仍返回 null（无占位壳）。

测试新增 6 项回归断言（hook 位置、跨会话隔离、退避重试、重置），共 60 项全过；`SYNTAX OK`（37676 字符 / 37824 字节）+ 平衡 + 引擎作画全绿。

## v21 回退 v19/v20 占位方案 + 自出现重试（最终形态）

用户明确否决 v20 的「常驻壳」（只有思考强度文字、不可点击）——与 v16.1 被否决的是同一个东西，是重复犯错。按指示完整回退到 v18 状态，然后重新优化。

**回退**：删除 v19 stale 恢复、v20 常驻壳/惰性解析/null-safe useSnapshot；wrapper、EffortChip、加载 effect 全部恢复 v18 原样（用户满意的「干的漂亮」版本）。

**重新优化（自出现重试）**：保持 v18 的 null-when-unresolved 行为（无任何占位），但 wrapper 内加 300ms 重试——组件渲染 null 时仍挂载，interval 轮询 `directoryFor`，scope retain 后 `setResolved(d)` 触发重渲染，chip **自动出现**，不需要任何其他操作。sessionId 变化时 effect 依赖自动重置重试。子代理隐藏、无占位、数据/拖动/流动零改动。

测试回退 v19/v20 断言、新增 3 项自出现断言，54 项全过；`SYNTAX OK` + 平衡 + 引擎作画全绿。

## 二轮优化 v20 —— chip 永久常驻（进入即渲染，含未 retain 窗口）

用户反馈重启后「进来的时候又没有了」。上一版 stale 恢复只覆盖了「有快照但空」的情形；真正缺口是 **wrapper 在 slot 组件首帧就返回 null**（dir 未 resolve 时），chip 根本不挂载。

**重构（显示层，最终形态）**：
- wrapper 永不返回 null：始终渲染 EffortChip，把 `sessionId`（standardProps 优先，回退 sessions list）和 `subagentHidden` 传入
- EffortChip 自己**惰性解析目录**：`resolveState` 惰性初始化 + 300ms 重试 interval（cleanup 安全）；未 resolve 期间渲染**只有「思考强度」标签的常驻壳**
- subagent 会话在 shell 前显式 return null（保持隐藏）
- useSnapshot 改为 null 安全：source 为空时回退 EMPTY_SNAPSHOT，所有下游读取无需修改
- 目录就绪后无缝切换为完整滑杆；数据/拖动/提交逻辑零改动

测试套件重写：gen 键控的 fake hooks（跨组件隔离）、双层断言（常驻壳 + 源码级检查）、subagent/stale 用例。54 项全过；`SYNTAX OK` + 平衡 + 引擎作画全绿。

## 二轮优化 v19 —— 按钮消失修复（stale 快照自愈）

用户反馈：思考强度按钮有时不见了。根因定位：**会话切换后目录 store 可能持有 stale 快照**——状态是 `ready` 但 groups 为空 / current 为 null。EffortChip 的加载 effect 只在 `idle/loading` 时触发 load，stale 快照永远不会再加载 → `hasReasoning=false` → `return null` → **按钮永久消失**（直到别的操作刷新目录）。

**修复（仅显示层）**：给加载 effect 增加 stale 检测——`status==ready` 且（groups 空 或 current 为 null）时，补发一次恢复加载。`recoverRef` 守卫保证每个空窗期只发一次（不循环）；数据回来后守卫自动复位。拖动、提交、流动、档位逻辑一律未动。

测试新增 4 项断言 + 1 项行为验证（stale 快照触发恢复加载），共 49 项全过。

## 二轮优化 v18 —— 无缝流体（移除小矩形分块）

用户指出流体被分成多个小矩形（fillRect 网格），要求无缝流体效果。

**重写 drawRadiation 渲染方式**：
- 删除两层 fillRect 网格（波柱列 + 径向细胞格）——那是分块感的来源
- 改为**一条密集采样渐变**：`createLinearGradient` 横跨轨道，每 ~6px 一个色标，颜色仍由原波涌数学（三相位正弦 + 拖尾 + 峰值）计算——明暗连续起伏地向钮传播，**零分块、零矩形边界**
- 保留：尾迹流光（平滑线性渐变线，向钮流动）、钮头辉光（径向渐变）、档位色相加深
- 性能更优：每帧 1 次渐变填充（~23 个色标）替代原先数百次 fillRect

引擎测试更新为无缝断言（fills 21 / linear stops 84 / glow stops 8）；44 项全过；preview 同步。

## 二轮优化 v17 —— 连续滑动（摇杆跟手任意位置）

用户要求：滑杆不能只在档位间跳（像开关），要有**完整连续滑动**——拖动中白钮跟手出现在轨道任意位置（含两档之间的区域）。

**实现（连续 ratio 拖动 + 松手落档）**：
- `indexFromClientX` 改为返回**原始比例 0..1**（不再取整）——pointerdown/move 把 ratio 存入 dragIndex，thumb/fill 直接用该比例定位 → **拖动中 1:1 跟手，可停在任意位置**
- 新增 `ratioToIndex`：仅两处用整数——①档位标签/ARIA 显示「最近档」（拖动中标签实时指向最近档）②**松手时**吸附到最近档提交 + 乐观持有
- canvas、fill、thumb 全部吃连续比例，档位间的能量条与流动照常渲染
- 提交语义不变：松手只发一次该最近档的 id，目录之外的值不可能产生

测试新增 3 项连续性断言 + 吸附数学验证（0.5→档2、0.4→档1、0.2→档1），44 项全过；`SYNTAX OK` + 平衡 + 引擎作画全绿。preview.html 同步连续拖动。

## v23 修复「点不开」：原生点击 + Portal 弹层 + 一个 ReferenceError

用户反馈：模型左侧的思考强度按钮**点不开**，点击没有任何反应。排查后定位到三个互相独立的抑制点，全部只动交互/显示层：

1. **React 事件委托被吞**（最可能的主因）：原实现用 React 的 `onClick`，而 React 18 把事件监听挂在根容器上。composer 里只要有一个 handler 在冒泡路径上 `stopPropagation()`，React 就收不到 click —— 表现出来就是「点了没反应」。改为在按钮 DOM 上直接 `addEventListener("click", …)`（元素自身冒泡最先触发，拦不住），并移除 React 的 onClick 以免双触发。
2. **弹层被祖先裁切**：`.desh-pop` 原本内联渲染在 composer 卡片里、用 `position: fixed` 定位。祖先只要带 `overflow:hidden` / `transform` / `contain`，fixed 就会被困住并裁掉，弹层等于不可见。改为用 `react-dom` 的 `createPortal` 挂到 `document.body`（取不到 react-dom 时自动回退内联，行为不变）。
3. **祖先 `pointer-events:none`**：`.desh-chip` / `.desh-pop` 显式补回 `pointer-events:auto`，避免被父级的禁用态一并禁掉。
4. 顺带修掉一个潜在崩溃：`EffortChip` 的档位回退分支写了 `efforts[Math.min(1, ordered.length - 1)]`，但那个作用域里只有 `ordered`、没有 `efforts` —— 一旦「当前档位不在目录里且模型没有 defaultEffort」就会抛 ReferenceError，把整个槽位条目打崩。改为 `ordered`。

验证：无头 Chrome 真实渲染 + 点击（含 createPortal 生产路径）→ 弹层出现、能量条与画布都在；`SYNTAX OK` 40,276 字节；测试套件新增 4 条回归断言（原生点击 / portal / pointer-events / 无 ReferenceError）全过；括号平衡与引擎作画正常。

## v24 修复「切模型/新对话后点不开，切走再回来才行」

用户反馈：切到新模型、点开历史对话、或新开会话选完模型后，点 thinking 没反应、滑杆出不来；**必须先切到别的对话再切回来**才能点开。

**根因**：点击监听是用 `useEffect(…, [])` 在挂载时绑定 `chipRef.current`。而切换模型/新对话的瞬间目录还在加载，`hasReasoning` 为 false，组件走到 `if (!hasReasoning) return null` —— 那一刻 `chipRef.current` 是 **null**，effect 提前返回，**按钮从来没被绑上点击监听**。之后目录就绪、按钮渲染出来，但 `[]` 依赖的 effect 不会再跑，于是这个按钮永远点不动。切走再回来会重新挂载组件，此时目录已经热的，绑定时 ref 有值，所以才"能用"。

**修复**：改用 **callback ref** 绑定监听（`ref={mountChip}`）。callback ref 在节点**真正挂载的那一刻**触发，无论按钮是第几帧才出现，都必然被绑上；卸载时自动解绑（挂在节点上的 `__deshToggle` 一并清理）。同时把目录派生值（`choice/reasoning/ordered/hasReasoning`）上移到交互 hook 之前，避免依赖数组引用后声明的变量触发 TDZ。

**验证（A/B 对照）**：无头 Chrome 构造真实时序——会话先渲染（目录 loading，chip 为 null）→ 目录就绪 chip 出现 → **立刻点击**：

| 版本 | 结果 |
|---|---|
| 旧（`[]`-deps 绑定） | `FAIL — click did nothing`（复现用户现象） |
| 新（callback ref） | `PASS — bar opens on the first click` |

`SYNTAX OK` 41,239 字节；测试套件全过（含 callback ref / 无 TDZ 两条新断言）；括号平衡与引擎作画正常。

## 备份

- **v21（2026-10-25，用户认可）**：`dsh-effort-slider-backup-v21-2026-10-25/`（本文件夹内），含 plugin/ 全部文件 + 测试 + 预览。
- v16.3（一轮完成时，2026-10-24）：`dsh-effort-slider-backup-v16.3-2026-10-24/`（本文件夹内）。

回退方式：把 `backup/plugin/` 整体复制回 `dsh-effort-slider/plugin/` 覆盖，重启 DSH。

> 2026-10-27 收尾：两个备份目录与 archify 架构图（`.archify/`）已从工作区根移入本文件夹；`plugin/` 因被 profile `link:` 引用而留在原地未动。

## v16.3 最终状态（pending 占位彻底移除）

用户确认图一的居中「思考强度」闪烁就是 EffortChipPending 占位壳。已从 bundle 中**完全移除**（定义 + wrapper 的 !dir 回退改为 return null）。恢复纯 v15 行为：会话切换的瞬间 chip 短暂不渲染（scope 就绪后出现，通常几十毫秒），**无任何占位闪烁**。

test-plugin.mjs 重写为稳定的双层断言（closed-chip DOM + 源码级行为检查），41 项全过。版本 0.2.0。

## v16.2 彻底回退 pending 占位（用户指认图一就是它）

用户截图确认：切换会话时居中显示的「思考强度」文字**就是 v16.1 的 EffortChipPending 占位壳**——它正是用户拒绝的「乱改结果」。已彻底移除（组件定义 + 使用处），恢复为纯 v15 行为：目录未就绪时 chip 短暂不渲染，就绪后出现；无任何占位闪现。

保留 v15 全部功能：乐观持有、可点击标签行、canvas 流动、off-first 排序等。测试 49 项全过。

**关于「常驻」的结论**：chip 在会话切换的瞬间（新 session scope 尚未 retain）无法渲染——这是 DSH composer 的会话生命周期决定的，插件层面无侵入式解法；出现的时机是目录就绪后（通常几十毫秒内）。

## v16.1 回退 v16（用户否决）+ 最小可见性修复

v16 的会话作用域 inject 改造被用户否决：按钮点击无效、位置跑中间——因为 `conversation.input.right` 是 **list 槽位**，没有官方 model 槽位（single 槽位）那样的 inject 契约，inject 回调不会被调用，组件收到空 props。且我的拼接脚本损坏了注册块结构。

**回退**：整体恢复 v15 槽位注册（sessionId 回退链 + 可用性检查），仅保留一处最小修复——`directoryFor` 抛错时返回 **EffortChipPending 外壳**（仅「思考强度」标签，400ms 重试），使 chip 在新会话/切换会话的 scope 就绪窗口内**保持可见**，目录就绪后无缝变为完整滑杆。子代理会话仍隐藏。

过程教训已记录：拼接脚本曾把组件插进 options 对象内部导致结构损坏——已用整块重写 + `vm.Script` 校验修复。测试 53 项全过。

## v16 chip 常驻（会话作用域 inject）+ 卡顿排查

1. **chip 时隐时现根因**：旧代码在 slot 组件里用 `props.sessionId`（可能过期/为空）调 `directoryFor`，新会话/切换会话时 session scope 尚未 retain → `directoryFor` 抛错 → 返回 null → chip 消失，等 scope retain 后某次渲染才恢复——正是「有时能看见有时看不见」。**修复**：改用官方 model-selection 插件的同款模式——slot 注册项带 **`inject(sessionId)` 回调**，在会话作用域内解析目录并把 `{available, directory.store, load, select}` 作为 props 传入组件；`directoryFor` 抛错时标记 `notReady`，渲染 **EffortChipPending 常驻占位**（400ms 重试节拍），目录就绪后无缝切换为完整 chip。子代理会话仍隐藏。
2. **切换模型卡顿**：核查确认插件无热点——inject 回调仅做 WeakMap 查找与 scope 检查（与官方插件同成本）；canvas rAF 只在弹层打开时运行；commit 仅一次 RPC。卡顿更可能来自 dsh-our-free-model 的目录刷新（每次 settings/document 更新触发 refresh）。如需继续排查，应在 ofm 侧进行。

测试 56 项全过（renderChip 更新为走 inject 回调）；`SYNTAX OK` + 平衡扫描通过。

## v15 「不能滑动」修复 —— 拖动与乐观持有状态分离

v14 的乐观持有引入了一个严重回归：确认 effect 在 `currentIndex === dragIndexValue` 时清除 dragIndex——**拖动经过当前档位的位置时 dragIndex 被瞬间清空，onPointerMove 随即失明，拖动死掉**。这正是「不能滑动摇杆」的原因。

**修复：状态分离**
- `dragIndex`：仅表示**进行中的拖动**（pointerdown 设置，pointerup/cancel 清除，行为与最初版本一致）
- `holdIndex`：仅表示**放手后的乐观档位**（release 时从 dragIndex 转入；store 追上时无缝清除；6s 兜底）
- `displayIndex = dragIndex ?? holdIndex ?? currentIndex`——拖动中跟指针、放手后持乐观值、确认后回真值

拖动经过当前档位不再触发任何清除；新增 Case 15 回归断言（穿过当前档拖到 max 仍正常提交）。56 项测试全过；`SYNTAX OK` 门禁通过。

## v14 放手抖动 —— 乐观持有修复（根因修复）

用户精确定位了触发条件：**立即放手会抖（先弹回旧档几毫秒再落定），长按几秒再放手则完全无缝**。根因：松手瞬间 `setDragIndex(null)` 丢弃乐观状态，组件改从 store（仍是旧档位）渲染 → 白钮弹回旧档 → host 往返落地后才回到新档。「长按几秒」时 host 往返已在按住期间完成，所以无缝。

**修复（乐观持有）**：松手**不清除** dragIndex，thumb 持续显示拖到的档位；新增确认 effect——store 追上（`currentIndex === dragIndexValue`）时无缝清除；6 秒安全上限兜底提交失败的情形（回退到真实档位，不永久撒谎）。

测试基座同步修复：fake React 的 useEffect 现在会真实执行（含 cleanup），使确认逻辑可在测试中验证。新增 Case 14：释放后 store 未确认时 chip 显示拖到的 Max、thumb 停在原位。53 项全过。

## v13.1 返工记录（按用户要求回退并重修）

用户否决了 v13 的两处改动并要求「返回上一个对话修改前的版本」：
- **回退**：surge 加速脉冲全部移除（不需要加速过程）；保留 origin 直接锁定 thumb（修复图一乱格的正确部分）。
- **「平稳后是反方向流动」根因**：参考插件原设计里尾迹粒子从钮向左拖出（`origin - travel`）、波峰相位为 `- time`（向外传播）——两套运动都与用户预期（能量流向钮）相反。修复：① 波峰相位翻转为 `+ time`，波峰向钮传播；② 尾迹改为从轨道左端向右流入钮（`origin - maxSweep + travel`）。
- 现在整套流动方向统一：波峰、颗粒、尾迹、辉光全部向钮汇聚，流速恒定（无加速/减速过程）。
- 回归测试新增 4 项方向断言；共 55 项全过。

## v13 「拉过去就是稳定态」+ 换档加速脉冲

用户给出了决定性的截图对比：松手后**头几秒满屏乱格（图一），稳定后才是清爽的稀疏格（图二）**，要求一松手就是图二。根因：canvas 原点用缓动追踪 thumb（0.16/帧），约 9 帧的追赶期内 origin 落后于 thumb，被扫过的整段都亮着 → 图一。**修复：彻底删除缓动追踪**，canvas 原点每帧直接取 thumb 位置——松手瞬间就是终态。

保留用户要的「加快的过程」，但改为**时间维度的脉冲**而非空间追赶：`surge = exp(-Δt/320)`，换档瞬间 flowMul ×2 衰减回 1（约 1 秒），波流先急后缓——不产生任何空间伪影。

结构变化：删除 `easedProgressRef`；新增 `surgeAtRef`/`surgePrevRef`（检测档位变化时间戳）。测试 51 项全过；`SYNTAX OK` + 平衡 + 引擎作画全绿。

## v12 一体化流动（消除「独立渲染感」）

用户指出：切换档位时特效像「每个强度独立渲染的一套」，先加速几毫秒再稳定，没有整体渐变感。根因与修复：
1. **颜色跳变**：`hueShiftRef.current = -20 + 80 × ratio` 用的是**目标**档位——颜色瞬跳到位，而位置还在缓动 → 两套节奏 = 独立渲染感。修复：**删除该赋值与 ref**，色相改由引擎内部从 **eased 进度**推导（`-20 + 80 × progress`），颜色随位置同步渐变。
2. **先加速再稳定**：缓动追踪系数 0.28 太快（5 帧追完，扫过感明显）。降到 **0.16**（约 9 帧滑入），与 fill/thumb 的 .08s 线性过渡衔接成一段连续运动。
3. deepen（明暗加深）本来就跟随 eased，不动。

过程中修复自己引入的一个作用域错误（hueShift 误声明在 if 块内导致 cell 循环引用不到，canvas 只画一帧即抛错）——被新增的「引擎确实在画」测试当场捕获。

50 项测试全过；`SYNTAX OK` + 平衡扫描 + 引擎作画验证全绿。

## v11 暖色偏橙 + 关闭档位归位 + 抖动收尾

1. **配色偏橙**：canvas 波柱/颗粒红通道大幅上调（+40~50）、蓝通道下调，尾迹粒子按 绿/橙/紫 交替且橙优先，钮头辉光橙边增强（.3→.42）。
2. **「拉到右边是关闭」修复**：你的模型目录把 关闭 档排在**最后**。加入 `orderEfforts` 显示序归一化——off 类档位（id/name 含 off/disabled/none/关闭）**强制排最左**，其余档保持目录相对顺序；提交的 id 仍是目录真值。现在拖到最右是最高思考，关闭固定在最左。
3. **放手抖动收尾**：新增 `[data-composer-card] [class*="triggerEffort"]{display:none}`——隐藏官方选择器的档位后缀文字（它宽度变化是剩余抖动源；我们的 chip 已实时显示档位）。属性子串选择器不受 CSS-module 哈希影响，卸载即还原。

测试 51 项全过（新增 off-first 排序断言）；`SYNTAX OK` + 平衡扫描通过。

## v10.1 加深配色 + 放手抖动二次修复

上一轮修改已写入但用户仍未看到（Host 未重启时 immutable 缓存持续提供旧字节）。本轮在确认 served 文件含全部改动的基础上继续加强：
1. **颜色加深（更强）**：引擎六处颜色公式加深系数 0.35/0.3 → **0.5/0.55**（红绿通道随档位压暗更多），蓝通道加成 60/70 → **95/110**（高档深蓝紫）；底色渐变改为**随档位插值**的 rgb 颜色（深绿→深靛蓝），不再固定。
2. **放手抖动二次修复**：弹层从 `absolute`（锚定 chip，随行重排移动）改为 **`position: fixed`**——打开时按 chip 的 `getBoundingClientRect` 计算视口坐标（`top = chipTop - 10`，`translateY(-100%)` 定位到 chip 上方），之后 composer 行重排**不再带动弹层**；出场动画改纯 opacity 避免与定位 transform 冲突。加上 v10 的 `[data-composer-card] button[aria-haspopup=menu]{min-width:170px}` 稳定官方选择器宽度，双保险。
3. 修复上轮 TDZ 回归：deepA/deepB 块插到了 ratio 声明之前（临时死区崩溃），已移到 ratio 之后。

49 项测试全过；`SYNTAX OK`、括号平衡、引擎作画验证（200 fillRect/45 streak/8 glow）全绿。

## v9 拉动手感与选色 —— 按 lobe-chat 开源实现重做

用户明确要求：找「对应拉动效果和显色的开源代码」。找到并通读了 **lobehub/lobe-chat**（最接近的真实产品实现）的完整链路：
- `DiscreteSlider` / `LevelSlider` / `createLevelSliderComponent` / `EffortSlider` / `DeepSeekReasoningEffortSlider`

**移植的三个核心设计**：
1. **可点击档位标签行**（LevelSlider 的 labels grid）：能量条下方一行档位名，**点名字直接切到该档**（`minmax(0,0.5fr)` 边缘半宽列把首尾标签钉在轨道两端）——衔接自然的另一条路径，不用拖。
2. **拖动中零过渡**（antd Slider 的手感核心）：拖动时 fill/thumb `transition: none`（`desh-dragging` 类），滑块焊在指针上；松手后恢复短过渡。**推翻 v8 的 .08s linear**——那正是手感变差的原因（拖动时过渡让条追着指针跑）。
3. **显色随档位色相偏移**：`hueShift = -20 + 80 × ratio`（绿→青→蓝→紫），注入 canvas 波柱/颗粒的红色通道，能量场颜色随档位自然变化，而不是固定的绿蓝。

保留：canvas 能量场引擎、按需弹层、向上打开、live-label 即时反馈。测试 49 项全过（新增 4 项标签行断言）；`SYNTAX OK` + 平衡扫描通过。版本 0.2.0。

## v8 抖动/衔接/紫橙配色

1. **窗口抖动根因**：chip 的档位文字宽度随内容变化（Low→Medium），把整个 composer 工具行重新排布 → 视觉上「窗口抖一下」。修复：`.desh-chipValue` 加 `min-width:64px` + `font-variant-numeric:tabular-nums`，文字变化不再改变 chip 占宽。
2. **流动条比摇杆慢几毫秒**：三层各自为政——fill 用 .18s ease 过渡、thumb 同 .18s、canvas 辉光**瞬时**到位（progressRef 直接赋值），钮头辉光先到、fill 后到，观感脱节。修复：① fill/thumb 过渡统一改 `.08s linear`（贴手）；② canvas 加 `easedProgressRef`，每帧向目标进度插值 0.28（约 5 帧追上，≈70ms），辉光与波场**跟随** thumb 平滑到位而非瞬移。
3. **紫橙配色**：主渐变 7 段——`橙(fb923c)→绿(4ade80)→青(22d3a7)→天青(06d6f2)→蓝(38bdf8)→紫(8b5cf6)→亮紫(a855f7)`；尾迹粒子按序号交替 绿/橙/紫 三色；钮头辉光边缘改 白→淡紫→橙→紫 透明。

 easing 数学验证：0.28 追踪系数 20 帧内收敛（0.28→0.48→…→0.999），无过冲。44 项测试全过；`SYNTAX OK` + 括号平衡通过。

## v7 鲜艳配色 + 档位联动即时反馈

1. **配色更鲜艳**：渐变提亮（`#4ade80 → #22d3a7 → #06d6f2 → #38bdf8 → #3b82f6`，加青绿荧光感）；canvas 波柱/细胞/尾迹/头部辉光全通道提亮，alpha 上限 0.8→0.92、0.95；底色渐变同步调亮。
2. **滑动时档位显示停顿**（bug 根因）：chip 的档位文字读的是**已提交**的 store 值，提交要等 host 往返，所以拖动中文字停一下才跳。修复：EnergyBar 把**实时拖到的档位名**经 `onLiveChange` 上报，chip 拖动期间即时显示拖到的档位，松手落定回 store 值。**不改变「松手才提交一次」的语义**（不增加任何 RPC）。
3. 官方模型选择器旁的档位后缀文字属于原生组件，跟随 host 提交节奏，属预期行为。

测试 48 项全过（新增 3 项 live-label 结构断言）；`SYNTAX OK` 门禁通过；preview 配色同步。

## v6.1 「荧光流动消失」根因与修复

用户反馈 canvas 版本什么都看不到。逐层检查（引擎在不在→canvas 元素在不在→绘制层次）定位到：**DOM 层次反了**。canvas 在 fill 之前插入，而 fill 是不透明的暗色块且宽度恰好盖住流动区域——canvas 被完全压在下面。修复：
- canvas `z-index: 3`（fill 之上），`mix-blend-mode: screen` 让辉光以「加亮」方式叠在底色上
- fill 改为暗青→暗蓝的**暗底渐变**（不再是纯灰），未开流动时也有能量条底色
- **新增「引擎确实在画」的无头测试**：stub 2D context 跑一次 drawRadiation，断言 fillRect 180 次、尾迹渐变 30 个 stop、头部辉光 4 个 stop——引擎缺失/不画直接 FAIL（此前只是 grep 确认代码存在，没验证行为，这是漏检原因）
- 组装流程教训：v6 曾把引擎注入到错误的 part（part1 里根本没有 EnergyBar 锚点，replace 静默无效还打印成功）——注入脚本必须校验锚点存在且结果真的变化

40+ 项测试全过；`SYNTAX OK` 门禁 + 括号平衡扫描通过。

## v6 canvas 液体能量场（最终形态）

流动效果仍不满意 → 把 ★248 参考插件的**真正引擎**移植过来：`HanaAyane/dsh-reasoning-effort` 的 `drawRadiation`（src/client/index.tsx，56KB 源码逐行读）。它的流动不是 CSS 动画，而是一个 **canvas 能量场**：
- **三组相位正弦波柱**（`phaseA/B/C`，不同波长与速度）向白钮方向涌动，能量在钮前聚集（`nearness` 加亮）、身后衰减（`trail` 指数拖尾）
- **径向辉光细胞**逐格点亮（`halo` + 纵向形状 + 颗粒噪声），形成液体质感
- **14 条流光尾迹**从钮后拖出，拖动时加速拉长
- **白热辉光**贴在钮头（径向渐变 + screen 混合）
- 速度/亮度随档位：`timeMul = 1 + 2.2 × ratio`；拖动时参考插件再乘 2.8（已移植）
- **性能**：rAF 循环只在弹层打开时运行，关闭即 cancel；`prefers-reduced-motion` 下不启动循环；dpr 适配高分屏

CSS 流动方案（v3.2/v4/v5 全部废弃）——canvas 才是参考插件流动效果的正确来源。测试 36 项全过；`verify-served.cjs` 语法门禁通过。

## v5 事故与重做（借鉴参考插件的成熟方案）

**事故**：v4 组装时拼接脚本把 `useSnapshot` 的收尾 `}` 截断，产生语法错误的 client.js。web boot 对加载失败的条目是硬失败（`1 entry did not activate`），导致整个 DSH 无法启动。处置：先把插件从 profile bundle 列表摘除恢复启动，再修复。修复后**新增铁律**：每次写盘 client.js 必须先 `vm.Script` 语法校验（`tmp/verify-served.cjs`），通过才允许重启用插件。

**v5 视觉重做**（这次真正逐行读了 mrSutivu/plugin-effort-slider 的 lib/client.js）：
- 借鉴其 `efs-deep-dive-shimmer` 技术：**渐变自身以 300% 宽 + background-position 关键帧横向蠕动**（这才是「液体流动」，且只重绘 16px 高的 fill，比 v4 的多层 translate 更省）；流速 `--desh-flow-dur` 6s（最低）→ 1.2s（最高）。
- 借鉴其 `efs-max` 模式：**只有最高档**触发动效强化——白钮 1.8s 呼吸蓝光（`desh-breathe`），同参考插件的 breathing 思路。
- 颜色加深：改用单层 `filter: saturate(1→1.7) brightness(1→0.82)` 随档位插值（合成器处理，无额外层）。
- 液泡改为静态点缀（去掉逐泡动画，减合成开销）。
- 保留按需 chip+上开弹层、拖动松手提交、未知档位回退 defaultEffort 等既有语义。

测试 40 项全过；`verify-served.cjs` 对 junction 实际服务的文件做语法门禁。

## v4 液体流动 + 颜色加深

按用户反馈重做动画层：
1. **卡顿根因**：v3 流光用 220% background-position 逐帧重绘 + 8 颗泡各自 animation，合成压力大。v4 改为**渐变本身蠕动**（`.desh-fillInner` 300% 宽 + `translate3d` 关键帧 = 纯 GPU 合成，不重绘周边 UI），液泡减到 5 颗并加 `will-change:transform`。
2. **液体流动**：`@keyframes desh-flow` 让渐变横向爬行，观感是「液体在管子里流」，不是高光扫过。
3. **颜色随档位加深**：新增 `.desh-deepen` 深青→深蓝罩层，透明度 `0 → 0.45` 随档位线性加深（CSS 变量 `--desh-deepen` 内联驱动，0.3s 过渡）。
4. 流速依旧随档位加快：`--desh-flow-dur` 4.20s（最低）→ 1.40s（最高）。

测试 40 项全过（含三层结构、两端速度/深度断言）。

## v3.2 流速随档位递增

流光扫过速度随思考档位升高而加快：`duration = 3.2s − 2.2 × ratio`（最低档 3.20s → 最高档 1.00s，三倍速差），随档位即时变化。液泡漂移保持装饰性不变。测试新增两端断言（最低 3.20s / 最高 1.00s），34→37 项全过。

## v3.1 弹层朝上修复

用户截图反馈：弹层向下打开，正好压在统计行（缓存命中 99%）上、看不见也点不到。输入框贴着窗口底部，向下没有空间——与官方模型菜单同理，**弹层改为朝上打开**（`bottom: calc(100% + 10px)`），出现动画同步改为从下往上浮入。

## v3 按需弹层改版

按用户反馈重做四点：
1. **不再常驻**：输入框只显示一个紧凑 chip（思考强度 + 当前档位 + 箭头），点开才渲染能量条弹层（点外面/Esc 关闭）——与 zcode 的按需出现一致。
2. **动态效果**：渐变上加流光扫过动画（2.6s 循环）、8 颗液泡上下漂移、按住时白钮 26→30px 放大、fill/ thumb 用缓动曲线过渡、弹层出现有淡入位移动画；`prefers-reduced-motion` 下全部关闭。
3. **亮区只到白钮左侧**：废弃 v2 的「整条渐变+暗色遮罩」方案，改为 **fill 直接以 `width = ratio` 从左侧裁剪**——白钮右边永远不亮。
4. **「关闭」方向问题定位**：v1 有两个真 bug 叠加——(a) 4 秒强制回弹定时器会把拖动中的滑块拽回；(b) 目录档位短暂无法解析时显示回退到**第一档**（免费通道第一档就是 disabled=关闭），于是「拖到右边、松手后跳回关闭」。v3 修复：删除定时器；未知档位回退到 `defaultEffort`（而非第一档）；拖动/提交期间保持最后显示。

测试更新为 34 项（chip 常驻/弹层按需渲染、fill 宽度=比例、流光与液泡存在、拖动提交语义、未知档位回退默认档、0 档与子代理隐藏），全部通过。

## v2 能量条改版

按用户要求重做样式与档位语义：
- **能量条外观**（对齐 zcode）：绿→青→蓝渐变粗条（14px 高、26px 行高），未达到部分用暗色遮罩 `scaleX(1-ratio)` 盖住，**渐变可见长度 = 已选档位**；24px 白色大圆钮；条内 7 颗半透明液泡点缀（确定性伪随机，渲染稳定）。
- **「关闭」语义澄清**：档位名与个数来自 `model.reasoning.efforts` 原文。官方 DeepSeek = `off/low/high/max`（目录名 Off），免费通道 = `disabled/low/high/max`（客户端译作「关闭」）。**首档「关闭/Off」是目录里真实存在的档位**——拖到它就是真的把思考关掉，不是 bug；本插件不发明也不丢弃任何档位。
- **拖动落点修复**：删掉了 v1 的 4 秒强制回弹定时器（会在拖动中把滑块拽回去）；松手提交「松手位置，否则最后拖到的档位」，两个候选都是 `efforts` 数组成员，越界自动夹取，绝不会提交目录之外的值。
- 测试更新为 36 项（能量条结构 / 渐变遮罩比例 / 首档关闭 / 越界夹取 / 单次提交），全部通过。
- 预览：`preview.html`（三条能量条，可拖）。

## 安装与排障记录

- 已通过 `install.mjs` 装入 desktop profile（junction + package.json 两处条目，备份 `.bak-effort-slider`），`pnpm install` 通过。
- **首次安装后插件不显示的根因**：`cordis.patch.yml` 写成了空数组 `[]`。DSH 的 `dsh-client-modules` 只为「Loader 里挂了条目」的包组合浏览器半身，而条目正是各插件 patch 里的 `insert` 行（浏览器半身按裸包名绑定在该行上）。对照 dsh-token-usage / dsh-gateway-bridge 的 patch 后已修复：`- insert: [{id: effort-slider, name: 'dsh-effort-slider', config: {}}]`。
- 修复后需再次重启 DSH 桌面端并刷新页面。

## 结论

插件完成、28 项离线测试全过、已装入 desktop profile；patch 根因已修复。
