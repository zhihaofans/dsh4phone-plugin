# AGENTS.md

本文件写给在本仓库工作的 coding agent；面向用户的说明见 [README.md](README.md)，未完成事项见 [TODO.md](TODO.md)，更新记录见 [CHANGELOG.md](CHANGELOG.md)，发布流程见 [docs/RELEASING.md](docs/RELEASING.md)。

## 项目

`dsh4phone` 是一个 DeepSeek Harness（DSH）Desktop 插件：在同一个局域网里，用手机浏览器打开这台电脑上的 DSH，使用**用户自己设置**的密码，而不是每次随机生成密码。

- 目标版本：DSH Desktop `0.2.3-alpha.2`（macOS）；当前版本：`0.0.6`
- 作者：zhihaofans；License：MIT
- 只接受局域网/Tailscale 私有来源；远程访问可选 Tailscale Serve（仅 tailnet HTTPS），不做公网暴露或端口转发；局域网内是明文 HTTP
- 手机和电脑共用同一份 DSH 页面、会话、工作区和工具；插件只做反向代理
- 手机端和电脑端是两个 surface：电脑端显示「手机访问」管理面板，手机端只显示登录页 / DSH 页面

## 目录与架构

```text
index.js          Host 半：LAN 网关、登录页、密码、会话、管理 API、DSH 上游会话换取
client.js         Client 半：电脑端侧栏按钮/面板；手机端小屏布局层、设置页适配、侧栏自动收起
qr.js             内置 qrcode-generator 1.4.4（MIT，见 THIRD_PARTY_NOTICES.md）
cordis.patch.yml  插入 id=dsh4phone、name=dsh4phone 的插件行
locale/*.json     中英文文案（含 meta.title / meta.description）
icon.svg          插件图标
test/             隔离 Host 测试 + 假 DOM Client 测试
docs/RELEASING.md 发布到 npm 的完整流程
```

数据流：

```text
手机浏览器 ──HTTP/WebSocket──▶ 0.0.0.0:3721 网关
手机浏览器 ──HTTPS (tailnet)──▶ Tailscale Serve :8443 ──HTTP──▶ 127.0.0.1:3721 网关
                                  │ 校验 dsh4phone 会话 Cookie
                                  ▼
                        反向代理（改写 Host/Origin，注入 DSH 本机会话）
                                  ▼
                      DSH Web (127.0.0.1:<DSH 端口>) 同一份会话与工具
```

电脑端「手机访问」面板是自定义 fixed 浮层；`.d4p-backdrop` 上的 `data-window-drag-exclude` 是 DSH 0.2.2-rc.1+ 的 macOS 窗口拖拽区适配，不要删除。

### Host 认证（DSH ≥0.2.2-rc.2）

- `ctx.connection.authenticatedUrl` 已移除，不要再把 `connection` 加回 `inject`。
- 网关监听 `webserver/entry-url(baseUrl, entries)`，在微任务里找带 `token` 的签名入口 URL，重写到 `ctx.webServer.getOrigin()` 后换取上游 Cookie；等待签名 URL 期间网关保持未启动。
- 这依赖 WebApp 就绪后的事件；改 Host 后必须完全重启 DSH，不能只 toggle bundle。

运行数据在 `$DSH_HOME/dsh4phone/state.json`：端口、开关、scrypt 盐/哈希、会话签名密钥、设备列表，以及手动填写的公网 HTTPS 地址。**不要提交、打印或删除用户的 state 文件**；删除它等于重置密码和所有手机登录。

## 常用命令

```bash
npm run check   # index.js / client.js 语法检查
npm test        # 隔离 Host 测试 + Client 门禁测试
npm pack --dry-run
```

修改 `index.js` 后需要**完全重启 DSH** 才会加载新的 Host 模块；Host 侧认证依赖启动后 WebApp 的 `webserver/entry-url` 事件，单纯重新启用插件会错过该事件。`client.js` 通常随客户端图/HMR 更新。若热更新后桌面窗口丢失「手机访问」入口，刷新页面（Cmd+R）即可。

## 安装（开发）

在 DSH 里让插件管理器安装本目录（绝对路径），再启用 bundle：

```text
plugin_manager install_bundle  target=/absolute/path/to/dsh4phone-plugin
plugin_manager set_bundle      target=dsh4phone enabled=true
```

`install_bundle` 会完成包安装 + bundle 选择；本地目录是链接方式，修改 `client.js` 后通常刷新 / HMR 即可，修改 `index.js` 后必须完全重启 DSH（重新启用会错过启动时的 `webserver/entry-url` 事件）。

- `dsh plugin --profile <name> add <spec>` 只是把参数转发给 profile 目录里的 `pnpm add`，**只安装依赖、不会自动启用 bundle**；装完还要在插件管理器里启用 `dsh4phone`。
- 不要用 `dsh plugin --profile desktop add` 手改 Desktop profile，Desktop 的 profile 由应用管理。
- 面向用户的 npm / tarball / git / CLI 安装方式见 [README.md](README.md)；裸包名安装要求包已发布，当前 `package.json` 仍是 `private: true`。

包名与 bundle：

- `package.json.name` 就是 npm 包名，也是 `dsh plugin add` / `pnpm add` 后面的裸名；改名要同步 `cordis.patch.yml` 的 `name`、profile 的 `dsh.profile.bundles`、README 的安装命令。
- 要成为 bundle，`package.json` 必须有 `dsh.bundle.patch`；Client 半还需要 `dsh.client`。当前两项都已具备。
- `dsh-xxx`、`@作者/插件名` 是社区命名习惯，不是 pnpm 硬性规则；`dsh4phone` 是当前可用的唯一 npm 名。

## 发布

完整流程、检查清单和版本规则见 [docs/RELEASING.md](docs/RELEASING.md)。agent 只需记住：

- 发布是用户的决定：改版本号、切 `[Unreleased]`、打 tag、`npm publish` 前都要先问。
- 已推送的 `0.0.2` tag 指向 `3881baa`、`0.0.3` tag 指向 `72ff87c`、`0.0.5` tag 指向 `5b8368f`，不要移动或覆盖；`0.0.6` 已在仓库升版，发布时另打 tag。
- npm 可解析 ≠ 进入插件市场：市场还需要 `dsh-plugin-catalog` 收录（见 TODO）。

## 安全约束（不要破坏）

- **只接受私有网段来源**；公网来源 403。不要加公网监听或路由器端口转发；Tailscale Serve 只用于 tailnet，不要用 Funnel；插件本身不终止 TLS。
- **管理 API 只在 loopback**：`/dsh4phone/api/*` 只在 DSH 本机 Web 服务上；要求回环 Host/来源、`x-dsh4phone` 请求头、同源 Origin。不要把管理 API 暴露到网关。
- **密码**：scrypt 加盐哈希，state 文件 `0600`、目录 `0700`；不要改成随机密码或明文。
- **会话**：HttpOnly + SameSite=Lax 签名 Cookie，30 天；改密码/「让所有手机退出」必须让旧会话失效；登录失败限流。
- **手机/电脑 surface 区分**：依赖 `dsh4phone_gateway` 的公开 origin v2 marker（兼容旧端口值）；不要改成仅按 host/protocol 判断。
- 测试不要改用户真实密码、不要删除 state、不要新增真实设备记录；Host 测试用临时 `DSH_HOME`，UI 手测用测试设备/会话。

## 手机小屏布局

`client.js` 在网关页面且 `(max-width: 640px), (max-height: 520px)` 时安装移动层：

- DSH ≥0.2.2 在 `<768px` 原生提供抽屉（`data-sidebar-drawer` + `data-sidebar-mask`）：插件复用它的抽屉、遮罩和 Esc 关闭，不再自己画固定抽屉；`≥768px` 或旧版 DSH 才回退到插件的固定抽屉 + 遮罩
- 左上菜单按钮打开抽屉；点遮罩/Esc/侧栏收起按钮关闭；原生模式下菜单打开后把焦点放到「新会话」，避免 DSH 自动聚焦原生开关时弹出的 tooltip 挡住首行
- 菜单与会话标题同一行；后台任务状态在「对话/轨迹」标签行右侧
- Composer 全宽，编辑器 16px，`visualViewport`/安全区适配
- 软键盘：`body` 固定为 visualViewport 的 `top + height`；只有文本字段聚焦时才按可视视口收缩，`focusout` 后约 380ms 再恢复，给工具栏按钮（如「+」）的点击留出落点。iOS 26 可能在键盘收起后留下过期的 `offsetTop`/`height`，恢复时以 `innerHeight` 为准；不要再用 `scrollIntoView` 把整页推走
- 手机输入框的普通 Enter 改为换行：捕获编辑器 keydown 后走 Lexical 自己的 `beforeinput`（`inputType: insertLineBreak`），发送用右侧按钮。Shift+Enter、Ctrl/Cmd+Enter、IME 组词和 `/`、`@` 候选菜单的 Enter 保持 DSH 原样
- 设置弹窗全屏：窄屏交给 DSH 原生 `<768px` 布局；横屏（宽 >767 但高 ≤520）由 `fitSettingsPanel()` 内联样式兜底
- 侧栏点击会话、插件/自动化任务/技能中心、新建会话后自动收起；行内操作菜单不收起
- 点设置/打开设置面板时抽屉自动收起
- 桌面端、641–1023 宽和平板保持 DSH 原生布局
- DOM 结构或 layout 服务不存在时 fail-open，不要为移动层破坏桌面

注意：列定位依赖 `_sidebarCol` / `_centerCol` / `_rightbarCol` 类名后缀，并显式跳过 `[data-sidebar-mask]`（0.2.2 里它在 frame 第一个子元素）；`_header` / `_tabs` / `_composerSeat` / `_panelRow` 等后缀也仍是 CSS Module 类名。升级 DSH 后要重新核对，不要假设永久稳定。设置弹窗的旧 `Dws9Sa_*` 类名在 0.2.2 已换掉，插件不再依赖它。改布局后至少检查 390×844、320×568、844×390、1280×900，并验证设置页、抽屉自动收起和旋转后的抽屉模式切换。

## HTTPS / Tailscale Serve / PWA

- 网关仍是 `0.0.0.0:3721` HTTP；Tailscale Serve 可用 `tailscale serve --bg --https=8443 3721` 在 8443 终止 HTTPS。插件不管理证书。
- 公网 HTTPS 地址只能由桌面面板手动填写，默认空；只存本机 `state.json`，不写死、不自动探测 Tailscale，也不进文档/测试。源码和测试只用占位符（`<machine>.<tailnet>.ts.net:8443`、`example.test`、`192.0.2.10`）。
- 手机 marker 为 `v2.<URL 编码的公开 origin>`；数值端口 marker 继续兼容。设置了公网地址后，来自 loopback 的反代请求使用该地址，LAN 直连按请求 origin 生成。
- HTTPS 下 session/device Cookie 加 `Secure`；marker 保持可被页面 JS 读取以便 surface 判断。
- PWA：公开 manifest 图标/apple-touch-icon/SW；登录页带 manifest/theme/apple meta；mobile layer 在安全上下文注册 `/dsh4phone-sw.js`（只透传，不缓存 API/WS）。iOS Safari 可添加到主屏幕；Chrome 安装需要 HTTPS。
- Host 改动必须完全重启 DSH；改完要验证 LAN 3721、Tailscale 8443、桌面页不被误判为手机页。

## 测试与验证

```bash
npm test
# 42/42 Host checks, 79/79 Client checks（0.0.6）
```

- `test/host.test.mjs`：假上游、假 Cordis ctx、临时 `DSH_HOME`；覆盖登录、Cookie、代理头、重定向、WebSocket、管理 API 隔离、公开静态文件、二维码，以及 `webserver/entry-url` 签名 URL 的等待、顺序无关捕获、上游 Cookie 交换、v2/legacy marker、Secure Cookie、手动 public URL 校验和 PWA 资源。
- `test/client.test.mjs`：网关 v2/旧端口 marker 的 surface 矩阵、桌面面板注册、移动层安装/清理；0.2.2 的 `drawerMask + 三列` 结构、遮罩跳过、类名缺失回退，旋转时原生/回退抽屉模式的 scrim 切换，软键盘的收缩/保持/恢复，Composer 工具栏 mousedown 守护，以及手机 Enter 换行对修饰键、IME 和候选弹窗的让行（含多保留面板时的 overlay 作用域）。
- UI 手测用无头 Chrome（CDP）或真实手机；不要提交截图/临时 token。
- 验证重点：手机登录、桌面入口、二维码、密码修改/退出所有手机、移动端会话/Composer、设置页、抽屉自动收起；Host 改动后必须重启验证。

## Git、版本与文档

- 分支 `master`，远端 `origin`；作者/提交邮箱 `zhihaofans <zhihaofans@hotmail.com>`
- 提交信息用 `feat:` / `fix:` / `docs:` 等前缀；一次提交做一件事
- git 写操作（commit / push / tag / 建分支 / merge / rebase / reset 等）先征得用户同意；只读命令可以直接跑
- 不 force-push、不移动已推送 tag、不 amend 已推送提交，除非用户明确要求
- `TODO.md` 是未完成事项的唯一来源：完成一项就从 TODO 删除，有用户可感知变化时在 `CHANGELOG.md` 记一条
- 纯内部改动（重构、补测试）不进 CHANGELOG，靠 commit message 留痕
- 版本号与 tag 规则见 [docs/RELEASING.md](docs/RELEASING.md)；改版本号、切版本段、打 tag、发布前先问用户

## 已知限制

- 只在 macOS Desktop 验证；其他平台/DSH 版本未验证
- 插件不管理 TLS；HTTPS 需自行用 Tailscale Serve/反代；LAN 仍 HTTP；无 mDNS
- 管理面板只在电脑端显示；手机端不能远程改密码/开关网关
- 上游使用 DSH 的 loopback 登录 token；DSH 重启后插件自动重新换取
- 小屏布局依赖 DSH 的列类名后缀与原生抽屉属性，升级 DSH 后需要回归；真实手机点测仍见 `TODO.md`
