# 智学工坊（`@jingyun/studio`）

面向 K12 数理化**纯个人自主学习**的 AI 学习工作台，汇聚全景学科知识图谱、知识点超级学习台（双模微课 + 经典母题自测 + 关联动画）、232 枚参数化交互动画实验室、Graph-CAT 自适应诊断、FSRS 科学记忆闪卡、小启 AI 伴学抽屉与个人错题/速查讲义 Typst PDF 工坊。

## 核心页面与路由

| 路由 | 模块 | 核心能力 |
| --- | --- | --- |
| `/login` | 个人学习登录 | 学号 + 密码登录（Mock 默认：`S-0001` / `Student@123`） |
| `/` | 探索台 | 知识/动画即时检索、直接问小启、今日记忆卡预览、薄弱点推荐 |
| `/knowledge` | 全景知识图谱 | 大纲目录与交互依赖图谱双视图、先修与跨学科桥接边浏览 |
| `/kp/:nodeId` | 知识点超级学习台 | 核心精要、双模动态微课、关联交互动画、经典母题即时自测与小启追问 |
| `/animations` | 交互动画实验室 | 232 枚数理化参数化模板（支持 `?t=<id>` 深链）、预设切换、自由 JSON 调参重绘、关联考点直达 |
| `/review` | 诊断与记忆中心 | `?tab=diagnosis` Graph-CAT 图谱二分自适应诊断；`?tab=flashcards` FSRS 间隔重复闪卡 |
| `/review/diagnosis/:sessionId/report` | 知识断点星图报告 | 根源前置断点链、先修补强处方、四级掌握星图（均直达 `/kp/:nodeId`）与 A4/B5 PDF 导出 |
| `/wrong` | 错题复盘与讲义工坊 | 错题状态/学科/四类错因筛选、双模讲题弹窗、小启答疑、错题清册 PDF & 自选 1–10 考点速查讲义 PDF |

## 本地开发启动

在仓库根 `/jingyun` 执行：

```bash
# 1. Mock 离线模式（默认，读取 .env.development 的 VITE_USE_MOCK=true，监听 :5177）
npm -w @jingyun/studio run dev

# 2. 联调真实后端（默认代理 /api → http://localhost:3000）
VITE_USE_MOCK=false npm -w @jingyun/studio run dev
# 如需指定后端地址：
VITE_USE_MOCK=false VITE_API_TARGET=http://localhost:3000 npm -w @jingyun/studio run dev
```

> 安全约束：`src/main.tsx` 与 `vite.config.ts` 已对生产构建强制禁用 MSW（若生产构建误带 `VITE_USE_MOCK=true` 会拒绝启动并自动清理 `mockServiceWorker.js`）。

## `/anim/` 静态交互动画库集成

- 开发态由 `apps/studio/vite.config.ts` 的 `serveAnimLibraryDev` 中间件直接把 `/anim/*` 静态映射到 `labs/anim-library/dist/`（包含 `catalog.json` 与 `embed.html`，覆盖数学 93 + 物理 83 + 化学 56 共 232 枚模板）。
- 若 `labs/anim-library/dist` 尚未构建或更新过模板，先在对应目录重新产出静态产物即可。
- 生产环境由 nginx 同源托管 `/anim/` 目录，与开发态路径完全一致。

## 构建与测试命令

```bash
# MSW mock 全链路冒烟验证（登录 / 图谱 / 学习台 / 诊断 / 闪卡 / 错题 / PDF / SSE）
npm -w @jingyun/studio run test:mock

# 单元测试（Vitest）
npm -w @jingyun/studio run test

# TypeScript 类型检查 + 生产打包
npm -w @jingyun/studio run build
```

## 验收清单

- [x] **交互动画实验室（`/animations`）**：加载全部 232 模板，支持 `?t=<templateId>` 深链、学科 Tab、可折叠模块筛选、关键词检索、预设切换、自由 JSON 调参重绘与「关联知识点学习台」跳转。
- [x] **诊断与记忆中心（`/review`）**：支持 `?tab=diagnosis|flashcards`；Graph-CAT 摸底支持学科/年级/章节范围、跳过防泄题、断点续测并跳转至 `/review/diagnosis/:sessionId/report`；FSRS 闪卡支持翻面、四档评分、忘了末尾二次巩固、直达 `/kp/:nodeId` 与生成复考单反馈。
- [x] **断点星图报告（`/review/diagnosis/:sessionId/report`）**：根源断点、受牵连下游节点、学习处方与四级掌握星图全部直达 `/kp/:nodeId`，并支持一键导出 A4/B5 Typst PDF。
- [x] **错题复盘与速查讲义工坊（`/wrong`）**：待巩固/已消灭切换、学科与四类错因筛选、行内错因标注、双模动态讲题弹窗、小启追问、A4/B5 错题清册 PDF；速查讲义工坊支持自选 1–10 核心考点一键生成纸质复习手册 PDF。
- [x] **工程纪律**：零裸写十六进制色值（全量设计令牌）、组件内零裸 `fetch`（统一经 `src/api.ts` 与 `@jingyun/contracts`）、用户可见文案中性克制、所有列表均具备加载/空态/失败重试态。
