# dsh-effort-slider

模仿 zcode / Codex 客户端「思考强度」滑杆的 [DSH](https://github.com/deepseek-ai) 客户端插件。

在对话输入框的模型选择器左侧常驻一个「思考强度」胶囊；点击展开能量条，拖动白钮到任意位置（连续滑动），松手吸附到当前模型声明的最近档位并提交一次。

![dsh-effort-slider 效果截图](screenshot.png)

## 特性

- **档位随模型**：档位数量、名称和顺序完全取自当前模型自身的 `model.reasoning.efforts`，不硬编码；关闭类档位（off/disabled/none/关闭）恒排最左。
- **连续滑动**：拖动中白钮 1:1 跟手，可以停在两档之间的任意位置；松手才吸附到最近档位提交，模型 API 只接受离散 id。
- **无缝流体能量条**：Canvas 单条密集采样线性渐变驱动波涌 + 尾迹流光 + 钮头辉光，无矩形分块；流速随档位提升（1× → 3.2×），颜色随档位加深。
- **放手不弹跳**：乐观持有目标档位，目录确认后无缝落定，6 秒兜底。
- **可点击档位标签**：标签行直接点选档位。
- **稳定不抖动**：弹层通过 `react-dom` Portal 挂到 `body`，规避祖先裁切；原生 click 监听 + callback ref，切换会话/模型后第一次点击即生效。
- **纯客户端插件**：Host 半身为空插件，只通过 `conversation.input.right` 槽位和官方 `modelDirectories` 服务工作，不改宿主任何文件。

## 安装

### 方式一：开链（开发/本机）

```powershell
node install.mjs
```

脚本会在 `%USERPROFILE%\.dsh\profiles\desktop\package.json` 添加依赖与 bundle 条目，并建立 `node_modules\dsh-effort-slider` 软链接。

### 方式二：手动

1. 复制 `plugin/` 到你喜欢的位置（例如 `D:\dsh-plugins\dsh-effort-slider`）。
2. 在 `%USERPROFILE%\.dsh\profiles\desktop\package.json` 的 `dependencies` 加：
   `"dsh-effort-slider": "link:D:\\dsh-plugins\\dsh-effort-slider"`
3. 在 `dsh.profile.bundles` 数组末尾加 `"dsh-effort-slider"`。
4. 建立 `node_modules\dsh-effort-slider` 指向该目录的 Junction，重启 DSH（含托盘）。

## 目录结构

| 路径 | 说明 |
|---|---|
| `plugin/lib/client.js` | 浏览器半身：槽位组件、能量条、Canvas 流体引擎、交互逻辑（单文件，无需构建） |
| `plugin/lib/index.mjs` | Host 半身：空插件，仅用于挂载 bundle |
| `plugin/cordis.patch.yml` | 一条 `insert` 行，挂载 Host 半身 |
| `plugin/package.json` | `dsh.client` 声明（`platform: web`、`immediately: true`） |
| `test-plugin.mjs` | 离线测试套件（ModuleLoader / 槽位 / 交互引擎断言） |
| `preview.html` | 独立预览页（可在浏览器直接打开体验流体效果） |
| `install.mjs` | 本机开链安装脚本 |
| `screenshot.png` | 展开态截图 |

## 运行测试

```powershell
node test-plugin.mjs
```

## 兼容性

- 已验证：DSH Desktop 0.2.1-rc.3（Electron 44.7.0，Windows x64）。
- 依赖宿主提供的 `conversation.input.right` 列表槽位、`ctx.modelDirectories` 与 `ctx.sessions`。
- 不修改宿主安装目录或全局配置。

## 实现说明

浏览器半身由 DSH 的 `window.__ModuleLoader__.load({ id, factory })` 装载，React 来自宿主 `require("react")`，弹层使用 `require("react-dom").createPortal`（不可用时自动回退内联渲染）。样式由 `ensureCss()` 注入一次，CSS 均带 `desh-` 前缀，不污染宿主。

完整迭代与排障记录见 [CHANGELOG.md](CHANGELOG.md)。

## Contributors

参与本插件开发的 AI 模型见 [CONTRIBUTORS.md](CONTRIBUTORS.md)。

## 许可

MIT
