# OneHub（One创世）— 创作者社区与 OneHub IDE

OneHub 是面向创作者的新一代自托管一体化社区与可视化编程平台，采用「**零依赖 Node.js 全栈后端 + 纯静态 GitHub Pages 自动双模适配**」架构：

- **在线体验（GitHub Pages）**：https://onegame111.github.io/onehub/
- **零外部 npm 编译依赖**：`server/server.js` 仅使用 Node.js 原生模块，Windows 双击 `一键启动.bat` 直接运行。

## 核心亮点（v2.0 全面升级）

1. **开源改编权限控制**：发布与编辑作品页内置「允许开源改编 / 查看源码」开关（默认关闭保护版权），仅作者本人或开启开源时才显示改编与 `.sb3` 源码下载入口，后端接口严格鉴权。
2. **手机号 + 验证码登录 & 永久固定 6 位数字 UID**：支持 11 位手机号 + 6 位验证码登录/自动注册，分配永久不可改 6 位数字 UID（如 `100001`、`100002`），完整支持昵称、性别、生日（自动计算年龄与星座）、个性签名与 One 风格定制头像；未配置短信网关时自动弹出站内模拟短信通知卡片（一键填入）。
3. **全站统一精美弹窗 (`OneModal` / `OneToast`)**：社区前端彻底清零原生 `alert` / `confirm` / `prompt`，全面采用网站原生丝滑动画弹窗。
4. **自研「One 社区扩展 (`onehubuser`)」**：置顶于 OneHub IDE 扩展库第 2 位（紧挨第 1 位「联机 2.0」），积木直读当前用户昵称/固定UID/性别/生日/年龄/签名/One币与作品信息，并提供 **玩家独立云存档**、**作品实时高分排行榜**、**作品成就徽章系统**（与详情页实时联动）。
5. **全站与 IDE 统一 One 品牌视觉**：全新几何 One 品牌图标体系、One 风格默认头像及 IDE 默认「One 几何核心吉祥物」初始角色。
6. **超越共创世界的互动与提速**：
   - 详情页实时排行榜、成就墙、投 One 币支持（每日签到免费领 +5 One币）、作品版本更新日志、一键生成外站 `<iframe>` 嵌入代码；
   - 顶部「本地打开」按钮支持任意大小本地 `.sb3` 免上传毫秒级全屏试玩或直入 IDE 编辑；
   - 内置轻量级 `sw.js` Service Worker 缓存 IDE 大体积静态块 + 首页空闲预热，二次打开 IDE/发布毫秒级响应。
7. **深度根治编辑器隐患**：
   - 实时自动防丢保存引擎（`PROJECT_CHANGED` 1.5s 防抖 + 12s 巡检写入 `OneHub_IDE_Autosave` IndexedDB，保留最近 5 个历史快照，刷新/重开自动恢复）；
   - 修复舞台缩放塌陷与视口裁切问题，内置 `ResizeObserver` 保活守护与顶栏「重置布局」；
   - 播放器与 IDE 双端预注册 `onehubmmo` 与 `onehubuser` 安全沙盒，根治扩展加载报错。

## 快速启动（本地全栈多人模式）

前置要求：Node.js 18+（推荐 Node.js 22）

- **Windows**：直接双击 `一键启动.bat`
- **Linux / macOS**：运行 `chmod +x start.sh && ./start.sh`
- **命令行**：`node server/server.js`（默认 `http://localhost:3456`，百人联机 `ws://localhost:3456/mmo`）

### 可选环境变量

- `PORT=3456`：监听端口
- `ONEHUB_SMS_WEBHOOK=https://...`：配置真实短信下发 Webhook（不配置时自动启用站内模拟短信卡片）

## 绑定自定义 `.com` 域名

1. 在域名服务商处添加 DNS 解析：
   - 子域名（如 `www`）：添加 `CNAME` 记录指向 `onegame111.github.io`
   - 根域名（`@`）：添加 4 条 `A` 记录：`185.199.108.153`、`185.199.109.153`、`185.199.110.153`、`185.199.111.153`
2. 复制 `public/CNAME.example` 为 `public/CNAME`，写入你的 `.com` 域名（仅保留域名一行）并推送到 `gh-pages`。
3. 在 GitHub 仓库 `Settings -> Pages -> Custom domain` 填入相同域名并勾选 `Enforce HTTPS`。

## 默认体验账号

- 老账号密码登录：`yanghai_one` / `onehub123456`（固定 UID `100001`）
- 官方账号：`oneos_official` / `oneos123456`（固定 UID `100002`）
- 推荐使用页面右上角 **手机号 + 模拟验证码** 体验一键注册并获取专属 6 位固定 UID！
