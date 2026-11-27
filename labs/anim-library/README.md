# 教学动画库（数学、物理、化学）

初中数理化的参数化教学动画：**232 个模板**（数学 93、物理 83、化学 56），按教材章节分模块。
每个模板是"一类图"：画法、布局、计算、分步讲解都写在模板里，用的时候只填参数。
同一份模板服务三个场景：学知识点时看、AI 讲课时嵌进课堂、按题目给 AI 填参数现画。

零依赖，不是 npm workspace（没有 `package.json`，不影响 lockfile 和主线门禁），不进 deploy。

## 怎么用

```bash
node tools/build.mjs          # src → dist（几秒）
open dist/index.html          # 总览页：左边选模板，逐步播放；右边换数、看参数 JSON
```

`dist/` 被仓库根 `.gitignore` 忽略，改了 `src/` 重新 build 即可。

### 嵌进别的页面：`dist/embed.html`

只显示舞台、字幕和步骤条，按 id 现取 `templates/<id>.js`。

```html
<iframe src="/anim/embed.html?t=phys-buoyancy-archimedes&preset=0&play=1&skin=board"></iframe>
```

地址参数：`t` 模板 id（必填）、`p` 参数 JSON、`preset` 示例序号、`step` 第几步或 `last`、`play=1` 自动播放、
`skin=paper|board` 坐标纸或黑板、`theme=light|dark`、`bar=0` / `cap=0` 隐藏步骤条或字幕。

父页也可以用 `postMessage` 驱动（讲课时按讲稿翻步）：`jy:show`、`jy:go`、`jy:play`、`jy:pause`、`jy:skin`；
嵌入页回 `jy:ready`、`jy:shown`（带 `error`，参数不合法时是一句中文说明）、`jy:size`（内容高度）。
完整说明在 `src/embed.js` 顶部。

### 让 AI 按题画图：`dist/catalog.json`

每个模板的学科、模块、适用知识点、说明、步骤名、参数说明（类型、范围、可选值、JSON 参数的写法）和几组示例参数。
把相关模块的条目给模型，让它只输出

```json
{ "template": "math-plot-functions", "params": { "functions": [{ "type": "linear", "k": 1, "b": 1 }] } }
```

交给嵌入页即可。参数由模板自己校验，不合法时 `jy:shown.error` 给出原因，可以原样回给模型重填。

## 目录

```
src/
  jy.js              公共库：画图小工具、几何计算、参数校验、播放器（createPlayer）
  jy.css             播放器和舞台样式（坐标纸 / 黑板两套外观）
  templates/math|phys|chem/<id>.js   每个模板一个文件，只做一件事：JY.register({...})
  order.json         总览页的显示顺序
  gallery.*          总览页
  embed.html / embed.js   嵌入页
tools/
  build.mjs          构建；顺带检查每个文件恰好注册一个同名模板
  check.mjs          自检：每个模板 × 每组示例 × 每一步 × 动画起点/中点/终点都画一遍，加嵌入页冒烟
```

## 加一个模板

1. 在 `src/templates/<学科>/` 新建 `<id>.js`，id 用学科前缀（`math-` / `phys-` / `chem-`），文件名与 id 一致。
2. 必填字段：`id subject module title kps params presets stepNames caption draw`；
   建议写 `desc`、`validate`，并至少给一组 `bad: true` 的错误示例。颜色只用舞台色名（`main key ok aux …`），不写死色值，不碰 `document`。
3. 把 id 加进 `src/order.json` 合适的位置。
4. `node tools/build.mjs && node tools/check.mjs <id>`。

自检要 Playwright：本目录不装依赖，用装了它的目录跑，如
`ANIM_REQUIRE_FROM=../lecture-board/server node tools/check.mjs`。

## 来历与现状

- 2026-11 由 Claude 生成，先定样张风格，再按教材章节批量补齐；原先以单文件页面（claude.ai 上的「教学动画库」）交付，2026-11-25 拆成本目录。
- 2026-11-25 入库时自检：232 个模板、20046 帧全部通过。
- 2026-11-25 替代旧的 `labs/anim-templates` 和 playground 的 `kp-animations`（已归档到工作区 `_archive/旧动画-2026-11/`）。讲题白板（`labs/lecture-board`）直接读本目录的 `src/`：剧本给 html 动画填 `library` + `params`，服务端拼卡片，见那边 `server/src/assets/anim-library.ts`。**改了 `jy.js` 的播放器接口（`createPlayer`、`show`、`go`、`pause`）要同步看那边的卡片桥。**
- 页面不引用外部字体（国内打不开 Google Fonts），数学字母用系统的 Times New Roman / STIX 显示。
