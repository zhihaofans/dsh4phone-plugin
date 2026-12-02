# dsh4phone

在同一个局域网里，用手机浏览器打开这台电脑上的 DeepSeek Harness。密码由你自己设置，**不会每次随机生成**。

- 插件版本：`0.0.6`
- 作者：zhihaofans
- 目标：DeepSeek Harness Desktop `0.2.3-alpha.2`（macOS）

更新记录见 [CHANGELOG.md](CHANGELOG.md)；未完成事项与已知问题见 [TODO.md](TODO.md)。

## 能做什么

- 在 DeepSeek Harness 左下角加入「手机访问」入口。
- 在电脑上设置一个自定义密码，开启局域网访问后，用手机打开面板里显示的地址。
- 可选手动填写公网 HTTPS 地址（例如经 Tailscale Serve），地址列表和二维码同时显示；地址只保存在本机。
- 支持添加到主屏幕：公开 manifest 图标、apple-touch-icon、登录页 PWA meta 和 passthrough service worker。
- 每个地址旁有二维码按钮，点开即可用手机相机扫描；二维码在本机生成，不经过任何外部服务。
- 设置面板跟随 DSH 当前主题：夜间模式使用独立深色色板，亮色模式自动切换，不依赖系统外观。
- 手机登录一次后 30 天内免登录；修改密码或点「让所有手机退出」会立刻让旧会话失效。
- 「已连接的手机」列表显示设备名和最后一次连接时间；登录会话绑定设备 ID，旧会话在下一次请求时自动迁移。
- 手机小屏自动切换：移除侧栏轨道，左上菜单按钮打开抽屉侧栏；DSH 新版窄屏自带抽屉时直接复用其遮罩与关闭行为，旧版回退到插件自己的抽屉。菜单与会话标题同一行，后台任务状态放在「对话/轨迹」行右侧；全宽会话和输入区，设置页全屏，适配安全区、软键盘、弹窗与右栏。
- 手机侧栏点会话、插件/任务/技能中心或新建会话后自动收起；行内“更多/操作”菜单保持打开。
- 手机软键盘适配：输入时页面按可视视口缩放，收起后恢复；键盘打开时点 Composer 工具栏按钮不会因为键盘收起而跳位。
- 手机输入框按回车换行，点右侧按钮发送；Shift+Enter、Ctrl/Cmd+Enter、中文输入法组词和 `/`、`@` 候选菜单的回车行为不变。
- 手机端和电脑端是同一份 DSH 页面、会话、工作区与工具；插件只做反向代理，不复制数据。
- 只接受局域网/Tailscale 私有来源，不做公网暴露，也不会把手机流量转发到管理接口；远程访问可选 Tailscale Serve（仅 tailnet HTTPS）。

## 安装

### 从 npm 安装（发布后）

包发布到 npm 后，包名就是安装参数：

```bash
dsh plugin --profile web add dsh4phone@0.0.6
```

`dsh plugin add` 只负责安装依赖，还需要在 DSH 插件管理器里启用 `dsh4phone` bundle。Desktop 请在应用的插件页面/插件市场安装并启用。

> 当前 `0.0.6` 尚未发布到 npm（`package.json` 仍是 `private: true`），所以现在只能用下面的本地目录/插件管理器方式。

### 通过插件管理器（本仓库开发模式）

在 DeepSeek Harness 里让插件管理器安装本目录（绝对路径），安装完成后重启或让 HMR 生效：

```text
plugin_manager install_bundle  target=/absolute/path/to/dsh4phone-plugin
```

### 通过 CLI（Web profile）

```bash
dsh plugin --profile web add /absolute/path/to/dsh4phone-plugin
# 然后在插件管理器里启用 dsh4phone；只 add 不会自动启用 bundle
dsh --profile web
```

`dsh plugin add` 等价于在 profile 目录执行 `pnpm add`，也接受 tarball、git 地址等安装参数；裸包名（如 `dsh4phone`）则要求该包已在 npm registry 上。

> Desktop 的 profile 由应用管理，请在应用的插件页面安装或使用插件管理器；不要手动改 profile 的 `package.json` / `cordis.patch.yml`。

## 使用

1. 打开 DeepSeek Harness 左下角的「手机访问」。
2. 输入两次密码，点「设置密码并开启」。网关会自动在 `0.0.0.0:3721` 启动（端口可改）。
3. 让手机和电脑连接同一个 Wi-Fi / 热点。
4. 在面板里复制一个 `http://192.168.x.x:3721` 地址，用手机浏览器打开。
5. 输入刚才设置的密码即可进入。

切换 Wi-Fi 或 IP 变化后，面板里的地址会自动更新；已登录的手机如果换了地址，需要在新地址重新登录。

macOS 首次监听端口时可能弹出「是否允许接受传入网络连接」，选择允许。

「手机访问」面板只在电脑端的 DSH 页面显示。手机通过局域网网关打开时不会看到这个管理面板，也无法调用管理接口；网关用公开 origin 的非敏感标记 Cookie 区分两种页面，并兼容旧版的端口标记，所以 LAN、自定义桌面协议和反向代理不会误隐藏入口。

## HTTPS / PWA（可选）

插件本身不管理 TLS；网关仍然是局域网 HTTP。如果 Mac 和手机已经安装 Tailscale，可以用 Tailscale Serve 在 8443 终止 HTTPS：

```bash
tailscale serve --bg --https=8443 3721
```

然后在「手机访问」面板的「公网 HTTPS 地址」里**手动填写**：

```text
https://<machine>.<tailnet>.ts.net:8443
```

保存后该地址会出现在地址列表和二维码里。地址只保存在本机 `state.json`，不会写进代码、文档、测试，也不会自动探测 Tailscale 或生成默认值。

- 网关继续监听 3721；Tailscale Serve 只对 tailnet 提供 8443 HTTPS，不要用 Funnel 暴露到公网。
- 手机走 HTTPS 时会话/设备 Cookie 带 `Secure`；LAN HTTP 仍然可用。
- PWA：manifest、图标、`apple-touch-icon.png` 和 `dsh4phone-sw.js` 允许匿名获取；登录页带 manifest/theme/apple meta；service worker 只做透传，不缓存 API/WebSocket。
- iOS Safari 可用「添加到主屏幕」；Chrome 安装需要 HTTPS。
- 公网地址为空时只显示 LAN HTTP 地址；填错不会上传或泄露，只是手机 marker 对不上、移动布局不安装。

## 安全边界

- **只接受私有网段来源**：`127.0.0.0/8`、`10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16`、`169.254.0.0/16`、`100.64.0.0/10`、`fc00::/7`、`fe80::/10`。公网来源直接 403。
- **局域网内是明文 HTTP**：同一网段的设备理论上可以嗅探流量。只在可信 Wi-Fi/热点开启，不要在路由器上做端口转发，也不要把它当作公网远程方案；远程访问用 Tailscale Serve 等仅 tailnet 的 HTTPS，不要用 Funnel。若经 Tailscale Serve 访问，手机到 Mac 的 Tailscale 链路是 HTTPS；网关内部仍是 HTTP。
- **密码存储**：内存中只有 scrypt 派生结果；磁盘上是随机盐 + scrypt 哈希，文件 `0600`，目录 `0700`。
- **会话**：HttpOnly + SameSite=Lax 的签名 Cookie，30 天有效；HTTPS 下额外带 `Secure`。密码修改后指纹变化，旧 Cookie 自动失效。登录失败 5 次锁定该 IP 10 分钟。
- **管理接口**：`/dsh4phone/api/*` 只存在于 DSH 的 loopback Web 服务上，不经过局域网网关；并且要求请求来自回环地址、Host 为回环、带私有 `x-dsh4phone` 请求头、Origin 与 Host 同源。手机和网页跨站请求都无法调用。
- **公开静态文件**：`manifest.webmanifest`、favicon、manifest 图标、`apple-touch-icon.png` 和 `dsh4phone-sw.js` 允许匿名访问，避免浏览器安装检查被登录页拦截；它们不包含会话或用户数据。

## 数据与卸载

运行数据保存在：

```text
$DSH_HOME/dsh4phone/state.json
```

包含端口、开关、密码盐/哈希、会话签名密钥，以及手动填写的公网 HTTPS 地址。删除该目录即可完全重置（密码和登录状态一起清空）。卸载插件不会删除该目录。

## 已知限制（v0.0.6）

- 手机小屏布局只在网关页面且视口 ≤640px 宽（或 ≤520px 高）时启用；641–1023 宽和平板继续用 DSH 原生窄轨道。
- 手机右栏/终端打开时占满屏，左上按钮变为“返回对话”；若某个右侧面板没有自带关闭控件，用这个返回。
- 小屏把后台任务状态移到「对话/轨迹」标签行右侧；模式等标题旁动作隐藏，给标题留出空间。
- 插件不管理 TLS；HTTPS 需要自行用 Tailscale Serve 或其他反代提供。LAN 仍是 HTTP。
- PWA 的 service worker 只用于安装/透传，不提供离线缓存；DSH 实时会话离线不可用。
- 没有 mDNS 自动发现；请手动输入/复制地址，或点地址旁的二维码按钮扫码。
- 管理面板只在电脑端 DSH 页面显示；手机端只有「输入密码进入 DSH」这一件事，不能远程改密码或开关网关。
- 上游使用 DSH 自己的 loopback 登录 token；DSH 重启后插件会自动重新换取会话，无需重新设置密码。
- 仅验证了 macOS Desktop；其他平台/版本未验证。

## 工作原理

```text
手机浏览器 ──HTTP/WebSocket──▶ 局域网网关 (0.0.0.0:3721)
                                   │  校验 dsh4phone 会话 Cookie
                                   ▼
                         反向代理（改写 Host/Origin，注入 DSH 本机会话）
                                   ▼
                       DSH Web (127.0.0.1:<DSH 端口>) 同一份会话与工具
```

- `index.js`：Host 半，网关、登录页、密码、会话、管理 API、DSH 上游会话换取。
- `qr.js`：内置的二维码编码器（qrcode-generator 1.4.4，MIT，见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)）。
- `client.js`：Client 半，电脑端侧栏按钮 + `shell.overlay` 面板；网关小屏页面安装移动布局层（菜单/抽屉/安全区）。
- `cordis.patch.yml`：插入 `dsh4phone` 插件行。
- 无第三方运行时依赖。

## 开发与测试

```bash
npm run check   # 语法检查
npm test        # 隔离 Host 网关测试 + 客户端网关页面门禁测试
```

`test/host.test.mjs` 使用假 DSH 上游、假 Cordis ctx 和临时 `DSH_HOME`，不会读写正在运行的 profile 或真实密码；覆盖登录、Cookie、代理头改写、重定向、WebSocket、管理接口隔离、公开静态文件和二维码矩阵。`test/client.test.mjs` 验证网关端口标记、桌面面板注册条件，以及小屏移动层的安装/清理；还覆盖 DSH 0.2.2 的「抽屉遮罩 + 三列」结构、旧版回退和横竖屏切换时的抽屉模式同步。

修改 Host 半（`index.js`）后需要重启或重新启用插件才会加载新的模块；Client 半（`client.js`）随客户端图更新加载。

## License

MIT © 2026 zhihaofans
