# 初中动画模板

锁壳、改场景。一份源打出讲题白板壳和 playground 壳。

## 怎么跑

```bash
node tools/build.mjs                  # 全部模板 → dist/{lecture,playground}
node tools/build.mjs linear-shift     # 只构建一种
ANIM_REQUIRE_FROM=<lecture-board/server> node tools/check.mjs --kind linear-shift
ANIM_REQUIRE_FROM=<lecture-board/server> node tools/check.mjs --all
KG_DIR=<jingyun/data/knowledge-graphs> node tools/merge-kinds.mjs
KG_DIR=<jingyun/data/knowledge-graphs> node tools/make-instance-jobs.mjs
```

`check` 做壳 diff、静态红线、playground 机械规则、Playwright 双壳运行。

## 怎么加一种模板

1. 在 `templates/<kind>/` 放 `meta.json`、`params.json`、`scene.js`。
2. `meta.prd` 必须有六字段：一句话定位、核心误区、单一认知动作、交互流程、分步揭示、概念反馈。`desc` ≤ 40 字。
3. `window.__scene` 只经 `ctx` 画：`params/stages/draw/actions.play/feedback/probe`。颜色只用 `ctx.tokens`。
4. `build` → `check --kind`。

## 和两套壳的关系

- 讲题白板读 `dist/lecture/<kind>.html`，生成时只许改 PRD/META/PARAMS/SCENE。
- playground 实例从 `dist/playground/<kind>.html` 出发，作业说明见 `prompts/instance.md`。
- 种类清单：`catalog.json`（merge-kinds 生成），`dist/catalog.json`（build 回填 built 动作/手柄）。
