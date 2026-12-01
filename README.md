# zihan~ — Personal Website

基于 React + TypeScript + Vite 重构的个人主页，保留仓库中原有的 Web 工具、下载资源和自定义域名。

## 开发

```bash
npm install
npm run dev
```

## 构建

```bash
npm run build
npm run preview
```

构建输出到 `dist/`。`scripts/copy-legacy.mjs` 会把原有子应用和资源按原路径复制到构建目录，因此以下地址保持可用：

- `/kcb/` 智能课程表
- `/dice/` 在线骰子
- `/cuber/` 3D 魔方
- `/assets/` 骰子应用原有依赖
- 原有 HTML、JS、APK、PDF、MP3 和配置文件

新站点的构建资源输出到 `/site-assets/`，避免覆盖旧版 `/assets/`。

## 部署

推送到 `master` 后，GitHub Actions 会自动构建并发布到 GitHub Pages。自定义域名通过根目录 `CNAME` 保留为 `myweb.mczihan.link`。

## 内容维护

- 精选项目、分类与技能：`src/data.ts`
- 页面结构与交互：`src/App.tsx`
- 主题、响应式与动画：`src/styles.css`
- 需要保留的旧路径：`scripts/copy-legacy.mjs`
