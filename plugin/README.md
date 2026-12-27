# dsh-effort-slider

DSH (DeepSeek Harness) Web 客户端插件：仿 zcode / Codex 客户端的「思考强度」滑杆。

## 功能

- 挂载在输入框工具行的 `conversation.input.right` 空槽位（additive，不替换任何官方 UI）。
- 滑杆上方一行文字：左侧「思考强度 / Thinking」标签，右侧当前档位名称（如 min / low / medium / high / max）。
- **档位个数与名称完全跟随当前模型**：读取模型目录里 `model.reasoning.efforts`，有几个档位画几个刻度，与官方模型选择器里看到的推理等级一一对应。
- 交互仿 Codex：拖动时滑块连续跟手，松手才提交一次；支持键盘 ←/→/Home/End；完整 ARIA slider 语义。
- 模型不提供推理档位（<2 档）时自动隐藏。
- 颜色全部取自 DSH 主题变量（`--dsw-alias-*`），深浅色与第三方主题自动适配。
- 仅在当前模型可用（非子代理会话）时渲染。

## 安装（本机 link 方式）

```powershell
# 1) 在 desktop profile 的 package.json 里加入：
#    "dsh-effort-slider": "link:D:\education\AI\Code Works\Deepseek Harness Works\dsh-effort-slider\plugin"
#    并在 dsh.profile.bundles 数组中追加 "dsh-effort-slider"
# 2) 安装并重启 web profile：
cd $env:DSH_PROFILE_DIR
pnpm install --no-frozen-lockfile
# 重启 dsh web / 桌面端后刷新页面
```

## 文件

- `lib/client.js` — 浏览器端（滑杆本体，ModuleLoader bundle，无构建步骤）
- `lib/index.mjs` — host 端空实现（bundle 层合法性）
- `cordis.patch.yml` — 空补丁层
- `package.json` — 清单（client.platform=web, immediately=true）

## 依赖的公开 API

- slot: `conversation.input.right`（list，session 域，replaceRisk none）
- service: `modelDirectories.directoryFor(sessionId)` → `.store / .load() / .select()`
- service: `sessions.subagentAddress`（子代理会话隐藏）
- service: `locale.register / bind`

## 卸载

从 profile 的 package.json 移除条目与 bundle，`pnpm install`，重启。
