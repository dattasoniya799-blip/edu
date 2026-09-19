# 任务:基于模板生成一个知识点的动画实例(只改四区)

你会拿到一个 job 文件(`docs/jobs/<学科>/<zk_code>.json`),字段:`kind / kind_name / cognitive / notes / template / out / kp{name, body, summary, typical_tasks, common_mistakes, stars, v2_codes, zk_code} / preset / actions / handles`。

## 步骤

1. 读 job;读 `template` 指向的 HTML 全文(这是已验收模板,别的种类的模板不要看)。
2. **只修改四个区**,四区之外一个字节都不能动(校验器会逐字节 diff):
   - `<!-- PRD:BEGIN -->…<!-- PRD:END -->`:重写六字段,对准这个知识点。「一句话定位」写学生 60 秒内亲手得到的**那一个结论**;「核心误区」优先用 `kp.common_mistakes`;「单一认知动作」用 job 的 `cognitive`;「分步揭示」三阶段与你改后的 `stages` 一致;「概念反馈」两条以上、含数值、说出规律或不变量。
   - `<!-- META:BEGIN -->…<!-- META:END -->`:`topic` = 知识点名;`desc` ≤ 40 字;`kpNodeId` = `kp.v2_codes[0]`(没有则空串);`zkNodeId` = `kp.zk_code`;`templateId` **不改**;`difficulty` 按 `stars`(1.0 高 / 0.7 中 / 0.4 低,null 中);`grade` 保持 初中;`<title>` 同步。
   - `<!-- PARAMS:BEGIN -->…<!-- PARAMS:END -->`:`window.__params = {…};` 里的 `values` 按题意 / `preset.values` 填初始值。
   - `<!-- SCENE:BEGIN -->…<!-- SCENE:END -->`:可改 `stages` 文案、`feedback` 文案、`params` 的 `label/def/min/max`、`draw` 里的标注文字与要突出的对象、`actions.play` 的解说词与节奏;可以增减 `actions`。**不得**:引入新的颜色字面量(只用 `ctx.tokens.*`)、访问 `window`/`document`/`parent`、用 `fetch`/`import`、写任何 `http://`、用 SVG 命名空间字符串、删掉 `params/stages/draw/actions.play/feedback/probe` 任何一个。
3. 写到 `out` 路径(UTF-8)。
4. 运行校验:`ANIM_REQUIRE_FROM=<lecture-board/server 绝对路径> node labs/anim-templates/tools/check.mjs --file <out>`。不通过就按提示改一次再跑;仍不通过,把错误原文追加到 `docs/jobs/FAILED-<学科>.md`(格式:`- <zk_code> <out>:<错误>`)并继续下一个。
5. 全部做完后写 `docs/jobs/DONE-<学科>.txt`:通过 N / 失败 M / 各失败 zk_code。

## 判断口径

- 一个实例只承载 job 里那一个知识点、那一个认知动作;不要顺手讲别的。
- 初始状态(阶段 1)只留最小可理解单元;公式和结论放最后阶段。
- 反馈区文案必须含当前数值并点出规律 / 不变量,禁止只写对错。
- 不联网、不改模板源、不改任何四区之外的文件、不运行 git。
