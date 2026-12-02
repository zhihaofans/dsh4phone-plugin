# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循[语义化版本 2.0.0](https://semver.org/lang/zh-CN/)。

## [Unreleased]

## [0.0.6] - 2026-12-02

### Added

- 可选「公网 HTTPS 地址」：桌面面板手动填写，默认空，只保存本机 state；地址列表和二维码可显示该 HTTPS 入口。
- 支持 Tailscale Serve 在 8443 终止 HTTPS（网关仍是 3721），手机公开 origin 与 LAN origin 都能识别。
- PWA 资源：公开 manifest 图标、`apple-touch-icon.png`、登录页 manifest/theme/apple meta，以及只透传的 `dsh4phone-sw.js`。

### Changed

- 手机/桌面 surface marker 从网关端口改为 `v2` 公开 origin，数值端口 marker 继续兼容；HTTPS 下 session/device Cookie 带 `Secure`。
- 公网地址只由用户手动输入，不写死、不自动探测 Tailscale；二维码仍在本机生成。

## [0.0.5] - 2026-11-24

### Fixed

- 修复 DSH 0.2.2-rc.2+ 移除 `ctx.connection.authenticatedUrl` 后「手机访问」网关无法启动：改为监听 `webserver/entry-url`，用 Token Provider 的签名入口 URL 换取 DSH 上游 Cookie；Host 测试覆盖等待签名 URL、代理与 WebSocket。

## [0.0.4] - 2026-11-16

### Changed

- 手机输入框的普通 Enter 改为换行，发送使用右侧发送按钮；Shift+Enter、Ctrl/Cmd+Enter、中文输入法组词以及 `/`、`@` 候选菜单的回车保持原样。
- 适配并验证 DSH Desktop 0.2.2-rc.3：移动层、Composer、设置和 Host 侧沿用现有 API，无需迁移。

### Fixed

- 桌面端「手机访问」面板声明 `data-window-drag-exclude`，适配 DSH 从 0.2.2-rc.1 起收紧的 macOS 窗口拖拽区规则，避免面板覆盖页头时点击被拖拽区吞掉。

## [0.0.3] - 2026-11-06

### Changed

- 适配 DSH 0.2.2-rc.1：窄屏（<768px）改用 DSH 原生抽屉与遮罩，插件只负责菜单按钮、自动收起和布局细节；宽屏或旧版 DSH 仍回退到插件自己的抽屉。
- 设置弹窗全屏改由 DSH 自身的窄屏布局负责，横屏仍由插件内联样式兜底；移除已失效的旧版 `Dws9Sa_*` 类名适配。

### Fixed

- 手机端侧拉栏打开后空白：0.2.2 把抽屉遮罩放在 frame 第一个子元素，插件按位置取列时误把空遮罩当成侧栏。现在按 `_sidebarCol` / `_centerCol` / `_rightbarCol` 定位并跳过 `[data-sidebar-mask]`。
- 手机横竖屏切换跨过 768px 时，原生抽屉与插件遮罩不同步的问题；菜单打开后焦点落在「新会话」，避免原生开关的 tooltip 挡住首行。
- 手机软键盘弹出后整页被顶出屏幕、收起后页面卡在键盘高度：移除延迟的 `scrollIntoView`，改为按 visualViewport 的 `top + height` 固定页面，并在失焦后回到布局高度。
- 软键盘打开时点 Composer 下方「+」等按钮会上下跳动、点不到：工具栏 `mousedown` 保持编辑器焦点，失焦后短暂保持当前高度再恢复，避免按钮在点击落地前移走。

## [0.0.2] - 2026-10-22

### Added

- 手机小屏自动布局：网关页面在 ≤640px 宽（或 ≤520px 高）时移除 56px 侧栏轨道，改为左上菜单按钮 + off-canvas 抽屉；菜单与会话标题同一行，点遮罩、Esc 或侧栏收起按钮关闭。
- 小屏把后台任务状态移到「对话/轨迹」标签行右侧；模式等标题旁动作隐藏，给会话标题留出完整宽度。
- 手机设置页全屏适配：左侧导航改为横向可滚动标签，内容全宽，顶部保留「打开配置文件」和关闭按钮。
- 侧栏点击自动收起：选择会话、插件/任务/技能中心、新建会话后抽屉自动关闭；行内「更多/操作」菜单不触发收起。
- 全宽会话与 Composer；编辑器字号 16px 防止 iOS 聚焦放大；`visualViewport` 跟随软键盘，顶部/底部安全区适配。
- 右栏/终端打开时占满屏，左上按钮变为「返回对话」；弹窗/菜单/代码块/表格不超出视口。

### Changed

- 移动层只在网关标记的小屏页面安装；桌面端和 641–1023 宽页面保持 DSH 原生布局，结构不符或缺少 layout 服务时 fail-open。

## [0.0.1] - 2026-10-21

### Added

- 首个版本：局域网 HTTP/WebSocket 网关。
- 自定义密码登录（scrypt 加盐哈希，30 天签名 Cookie，失败限流）。
- 桌面侧栏「手机访问」面板：开关、地址复制、修改/清除密码、端口、让所有手机退出。
- 每个地址旁的二维码按钮（纯图标）：点开显示该地址的二维码，支持手机相机扫码直接打开；二维码由本机生成，不调用外部服务。
- 内置 qrcode-generator 1.4.4（MIT，见 `THIRD_PARTY_NOTICES.md`）。
- 设置面板按 DSH 当前主题（`body[data-ds-dark-theme]`）切换独立亮/暗色板：深色页面、输入框、主按钮、清除按钮、成功/错误提示均使用对应夜间配色。
- 重要操作按钮（清除密码、让所有手机退出）使用错误色红色文字区分；悬停时带轻微红色底。
- 「已连接的手机」列表：显示设备名与最后连接时间；登录会话绑定设备 ID，旧会话在下一次请求时自动迁移。
- 面板按网关端口标记 Cookie 区分电脑端与手机端，不依赖桌面窗口的 host/protocol。
- 反向代理 DSH Web 并自动换取/刷新 DSH 本机会话。

### Security

- 手机流量只允许来自私有网段；管理 API 只保留在回环 Web 服务上。
