# OneHub（One创世）— TurboWarp 创作者社区

OneHub 是一款面向 TurboWarp / Scratch 创作者的作品发布与交流社区，采用「**全栈 Node.js 联机服务器 + 纯静态 GitHub Pages 自动双模适配**」统一架构：

- **在线体验（GitHub Pages）**：https://onegame111.github.io/onehub/
- **零外部重依赖**：全栈后端仅使用 Node.js 原生模块，无需 `npm install` 与 C++ 编译，双击即可运行。
- **不限制 `.sb3` 文件大小**：
  - 联机服务器模式：采用分片流式上传（`init` → `chunk` → `complete`）与 HTTP `Range` 流式读取，内存占用恒定极低，支持几十 MB 至数 GB 作品稳定上传。
  - 纯静态模式（如 GitHub Pages）：自动切换为浏览器 `IndexedDB` 无限容量二进制存储 + `localStorage` 社区互动持久化。
- **内置官方 TurboWarp 运行引擎**：上传任意 `.sb3` 工程后直接在作品详情页 60FPS / 补帧 / 高清画笔 / 无克隆限制运行，并支持全屏、绿旗重开、下载 `.sb3` 与跳转到 TurboWarp 编辑器改编（Remix）。

## 快速启动（本地全栈多人模式）

前置要求：Node.js 18+（推荐 Node.js 22）

- **Windows**：直接双击 `一键启动.bat`
- **Linux / macOS**：运行 `chmod +x start.sh && ./start.sh`
- **命令行直接运行**：
  ```bash
  node server/server.js
  ```
启动后访问 `http://localhost:3456`（可通过环境变量 `PORT=8080 node server/server.js` 修改端口）。

## 首发精选作品

1. **OneOS 1.1 电脑版**（800×450 桌面级多窗口系统）
2. **绝境先锋 3D**（800×450 第一人称 3D 战术射击）
3. **OneOS 1.1 平板版**（720×540 触控平板系统）
4. **OneOS 1.1 手机版**（360×780 竖屏全面屏移动系统）

## 目录结构

```text
onehub/
├── server/
│   └── server.js          # 纯 Node.js 全栈后端（用户/作品/分片上传/点赞收藏关注转发评论）
├── public/                # 前端单页应用（也是 GitHub Pages 站点根目录）
│   ├── index.html
│   ├── css/style.css
│   ├── js/
│   │   ├── api.js         # 全栈服务器 / IndexedDB 静态双模自动适配层
│   │   └── app.js         # 社区发现流、作品详情、发布 Studio、个人主页、评论与互动
│   ├── player/            # 内置官方 TurboWarp Scaffolding 运行时播放器
│   ├── demos/fps3d/       # 绝境先锋 3D 独立打包可玩版
│   └── assets/            # 几何矢量封面、头像与品牌图标
├── package.json
├── start.sh
└── 一键启动.bat
```

## 默认测试账号（联机模式）

- 用户名：`yanghai_one` / 密码：`onehub123456`
- 用户名：`oneos_official` / 密码：`oneos123456`
- 也可在页面右上角直接注册新创作者账号。
