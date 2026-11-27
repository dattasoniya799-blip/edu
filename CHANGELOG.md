# 交付日志(按任务波次追加)

> 本文件是历史交付/修复记录,按时间序追加,回答「为什么变成这样」。
> 想知道「现在长什么样」看 `docs/01-架构总览.md`;项目当前状态与路线图在仓库外的
> `../项目状态与路线图.md`。本文件原为仓库 README,2026-08-31 迁移至此,内容原样保留。

---

# 鲸云AI教育平台 · W0 交付包(数据库 + 契约,Gate-0 审核对象)

本包为任务卡 W0-1 的交付物,已在 PostgreSQL 16 真实环境完整跑通。

> **契约变更记录**(详见开工包 01-项目宪法.md 末尾):
> - [2026-06-11,已批准] schema.prisma 枚举重排为合法多行格式,零语义变化;
>   `prisma generate` 现可正常使用。A1 起后端通过 Prisma Client(带租户注入)访问数据库。
> - [2026-06-14,已批准·B6课堂] ClassSnapshot 增可选 `questions?`/`courseware?`(真实模式下发题面/
>   课件);dto.ts 新增 CoursewarePageView/MiniQuizView。可选、向后兼容、无 schema 迁移。
> - [2026-06-14,已批准·B6课堂] LessonDto 增**必填** `sessionId: number | null`(当前讲次最新未结束
>   ClassSession id,供教师监控连 WS;无在开会话则 null)。取数复用 `latestOpenSessions`(列表批量 in
>   查、detail 单查),与学生端 LessonTimelineItem.sessionId 先例同口径,无 schema 迁移。
> - [2026-06-15,已批准·AI管理] admin 新增 AI 接口管理端点(GET/PUT /admin/ai/config、GET/PUT
>   /admin/ai/routes、POST /admin/ai/test)+ 4 个 DTO;运行态配置(Redis a7:ai:provider/a7:ai:routes),
>   key 脱敏读、可空写。
> - [2026-07-05,已批准·教师点评] 学生 attempt 视图 AnswerDto 增可选 `teacherComment?: string`
>   (教师复核点评,finalize 后随解析下发;未 finalize/空点评省略字段)。可选、向后兼容、无 schema 迁移。
> - [2026-07-06,已批准·题库学科筛选] `GET /questions` 增可选 query `subject?: string`(按学科精确匹配;
>   空串/缺省=不过滤)。教师端题库页与组卷选题器加学科筛选。可选、向后兼容、无 schema 迁移。
> - [2026-07-06,已批准·作业历史直达成绩单] `AssignmentDto` 增可选 `myAttempt?`(学生视角本人最新 attempt
>   {attemptId,status,score};教师视角不下发);学生课程时间线 `myHomework` 增 `attemptId: number | null`。
>   学生端新增「作业」历史页(路由 `/homework`,分待完成/已完成,已完成携 `?attempt=` 直达成绩单)+ 导航入口,
>   课程时间线「作业 X 分」有 attemptId 时可点跳成绩单。可选/向后兼容、无 schema 迁移。
> - [2026-08-22,已批准·AI生成课件] 教师端「AI 生成课件」正式化:openapi 增 4 个 [teacher] 端点
>   (`POST /courseware/outline`、`POST /courseware/jobs`、`GET/POST /courseware/jobs/{jobId}[/retry]`)
>   + 4 个 DTO(CoursewareStyleInput / CoursewareOutlinePageDto / CoursewareJobPageDto / CoursewareJobDto);
>   `AiFeature` 与 `AiFeatureRoutesDto` 增第 5 个功能 `courseware`(**有 schema 迁移 0003**:PG
>   `ALTER TYPE "AiFeature" ADD VALUE 'courseware'`,追加枚举值、无表结构变化);`CoursewarePageView`
>   增可选 `imageUrl?`(整页图片课件,课堂组装后续接线)。jobId 为 Redis 运行态字符串,任务状态不落库。
>
> **A1 已交付**:后端骨架/认证/多租户/RBAC 见 `apps/server/README.md`(e2e 18/18)。

## 2026-11-27 · 独立代码审查全量加固(`task/fix-audit-all`)

- **防作弊与权限收口(S-1 ~ S-6)**:自学页 `/student/kp/:nodeId/hub` 与诊断题池自动排除学生所有未完结在途作业题,学生端列表置空答案并新增 `POST /student/kp/:nodeId/examples/:questionId/check` 先自测后揭晓;诊断作答中 `lastFeedback` 不下发答案,过滤题面 `analysis` 解析附图;批改复核 `errorCause` 暂存于 `grading_records` 待 `finalize` 出分后再入错题本,区分 `studentErrorCause` 与教师定因并支持显式置空清除;普通教师查看学生诊断/导出错题册收紧至本人授课班级(`CourseStudent`),教师红字详案独立前缀防学生续签;`qa` 答疑仅读已发布双模课并按知识点隔离对话上下文;四项新功能全部登记入 `feature-catalog.ts`(`defaultStage: 'ga'`)。
- **Graph-CAT 真实图谱可用性重构(D-3 / D-4 / P1-21)**:废除无向全连通分量扩散,改为按所选年级/章节作有向 `k=2` 跳前置子图裁剪 + 答错强回溯追测直接前置 +「我不会」跳过(`skipped: true`);新增 `MasteryBand = 'untested'` 隔离未测节点(不拉低总分、不混入补弱路径);新增基于《53》真实图谱与典例的自动化模拟验收。
- **Typst 讲义全语料 0 失败回归与生产加固(D-1 / D-2 / D-8 / S-5)**:`Dockerfile` 运行阶段内置 `fonts-noto-cjk` 杜绝中文方块字;补齐 `\xlongequal`、`\xrightarrow`、`\overset{\frown}`、`AB//CD`、混合上下标 `m$^2$`、物理单位与粘连空格规则,通过《53》全库 7,840 个文本字段真实编译回归;改为单题局部降级并透出 `degraded` 标识;嵌入题干图/选项图与 `<table>` 表格,接入 `STORAGE_ADAPTER` 兼容 OSS,编译迁入 `worker_threads` 并加用户限流,二维码改为真实 Web URL。
- **FSRS 闪卡与双模课堂体验闭环(C-1 / D-6 / D-7 / P1-7 ~ P1-14)**:修复刷完闪卡生成复考单 400 时序冲突并清理 MSW mock 假兜底;闪卡评分加 CAS 幂等与 `learning_steps` 落库,正面完整展示选择题选项与题图,同张复考单防连交刷消错;导入器增补插图强校验与内容哈希稳定幂等键;`DualModeLessonPlayer` 改为显式微实验注册表(补齐欧姆定律/一次函数/勾股定理/凸透镜/酸碱滴定等)、切白板状态无损保活、支持教师监控台实时同步翻页锁屏与工坊逐页微调编辑;`TexText` 安全渲染 `<table>` 表格。

## 2026-11-26 · Stage 4 `Graph-CAT` 图谱二分自适应诊断 + `Typst` 出版级纸质讲义与二维码错题册 PDF(`task/stage4-cat-typst`)

- **契约与数据库(C-4 + C-5,经用户批准)**:新增迁移 `0009_diagnosis_sessions`(36 张表);OpenAPI 升至 105 路径 / 126 操作;接入 `@myriaddreamin/typst-ts-node-compiler` 与 `qrcode`。
- **C-4 `Graph-CAT` 自适应知识诊断(`DiagnosisModule`)**:基于《53》先修边 DAG 实现 `GraphCatEngine`(二元香农熵 × 拓扑二分杠杆率选中枢母题,在线 BKT + 先修边上下游双向概率传播,自动收敛停机,四级掌握分档与根源前置断点链溯源 `rootGaps`,拓扑排序补弱路径关联双模课);提供 6 个学生与教师诊断接口,跨学生/跨租户严格 404。
- **C-5 `Typst` 出版级纸质讲义与错题册 PDF(`HandoutModule`)**:实现 LaTeX/化学方程式(`\ce{}`)到 Typst 公式安全转译与双保险编译回退,每页自带四角光学定位锚点与专属二维码 SVG;支持四大模板(`lesson_student_blank` 学生挖空笔记版、`lesson_teacher_key` 教师红字批注详案、`diagnosis_report` 诊断星图处方单、`student_wrong_booklet` 一人一卷错题周清册含独立答案附录)及 `A4/B5` 幅面。
- **双端闭环落地**:学生端上线 `/diagnosis` 极速摸底与 `/diagnosis/:sessionId/report` 根源断点星图报告(支持直跳双模精讲课与导出诊断报告 PDF)、错题本支持导出专属错题周清册 PDF;教师端在知识库与试卷库支持导出双版讲义 PDF,学情分析页支持查看学生 Graph-CAT 断点报告并一键打印诊断单与错题周清册。

## 2026-11-26 · Stage 3 同源双模课堂(`HTML 动态 PPT ⇄ AI 演算白板`)与讲题讲解闭环(`task/stage3-dual-classroom`)

- **八大动态 PPT 母版与播放器(`@jingyun/ui`)**:新增共享 `<DualModeLessonPlayer />`,内置 `T1`–`T8` 八套 K12 数理化专属母版(`hook_prereq` / `formula_anatomy` / `split_live_lab` / `derivation_chain` / `misconception_duel` / `problem_3color` / `active_checkpoint` / `four_quadrant_summary`)、三套自选皮肤(`清爽学院蓝/沉浸黑板风/暖纸讲义风` 经 `slideSkins` 令牌注入,零裸色值)、**历史块 100% 清晰不压暗 + 圈住/激光笔/色条焦点引导**、内置可交互参数实验滑块,以及与手绘分列演算白板、双模分屏的同节拍无损切换。
- **契约与数据库(C-3,经用户批准)**:迁移 `0007_ai_feature_lecture`(`AiFeature` 增 `lecture`)与 `0008_dual_mode_lessons_explainers`(新建 `kp_lessons`、`question_explainers`);OpenAPI 升至 99 路径 / 119 操作;`ws-protocol.ts` 扩展 `view_mode` 控场动作与 `dualLessons` 下发。
- **后端 `LectureModule` 与防作弊门禁**:实现知识点双模课与题目三色审题讲解剧本生成(接入 `LlmGatewayService` `feature='lecture'` 计量与额度管控)、发布、`/student/kp/catalog` 与 `/student/kp/:nodeId/hub`(支持教师 `preview=true` 学生视角预览草稿)、`/student/questions/:questionId/explainer`(学生交卷或入错题本后方可查看,未交卷 403 拦截,跨租户全 404);扩展 `/ai/qa` 支持双模课节拍举手追问上下文。
- **三端闭环落地**:管理端 `AiConfig` 新增 `lecture` 路由开关;教师端知识库接入双模课工坊与「👁 以学生视角预览」全宽弹窗、题库接入双模讲题生成发布、课堂监控接入「全班跟随老师画面 / 学生自由切换」实时控场;学生端上线 `/kp` 知识库与 `/kp/:nodeId` 自学中心(含举手问小启)、实时课堂双模同步播放、错题本与成绩单「看双模讲解」弹窗。

## 2026-11-26 · Stage 2《53 初中知识清单》三科全量接入 + `ts-fsrs` 科学记忆闭环(`task/stage2-kb53-fsrs`)

- **目录与数据归位**:`data/kb53/` 迁入仓库承载《53 初中知识清单》(数学/物理/化学)经 Stage 1 核修充实后的 `book.json` 与 `relations.json`;离线教研对照查看器迁入 `labs/kb53-viewer/`;2,349 张裁切插图按 `.gitignore` 落存储卷同步,2.4GB 原书扫描页留仓外 `../知识清单/原书/`。
- **契约与 Schema(C-1 + C-2,经用户批准)**:迁移 `0005_assignment_kind_review`(`AssignmentKind` 增 `review`)与 `0006_kb53_fsrs_error_cause`(`kp_nodes.meta`、`wrong_book_entries` 错因三列、新表 `review_cards`);OpenAPI 升至 90 路径 / 110 操作,记录已同提交追加至 `packages/contracts/CHANGELOG.md`。
- **C-1 后端与全量导入器**:新增 `GET /kp/edges`(支持跨学科先修边与跨租户 404),`GET /kp/nodes` 非空透出 `meta`;新增 `npm run db:import-kb53`(`tools/import-kb53.ts`),全量幂等导入 1,919 个节点(65 章 + 210 节 + 1,644 个 K/F/E)、5,210 条关系边、2,349 张插图与 1,409 道原书典例(零孤儿题)。
- **C-2 FSRS 记忆调度与错因四分类**:接入 `ts-fsrs` v6,新增 `FlashcardModule`(`GET /student/flashcards/today` 冷启动自动播种《53》自测闪卡、`POST /student/flashcards/:id/rate` 四档评分更新记忆曲线、`POST /student/flashcards/review-assignment` 物化到期错题复考单);错题入账自动建 `wrong_question` 卡;新增 `PUT /student/wrong-book/cause` 与批改复核 `errorCause`(教师定因具防覆盖优先权)。
- **双端 UI 与 MSW**:学生端今日页上线「每日 3 分钟速刷闪卡」、错题本上线四分类错因胶囊与下次复考时间;教师端知识库与题库默认优先切《53》统一主干图谱、结构化展示直观导读/图示精要/一句话自测/侧栏及跨科先修边,批改复核页支持错因定性。

## 2026-10-05 · 全项目改名 + M0-4 课堂分环节(`task/rename-jingyun`、`task/m0-4-segments`,10-05 经批准合并进 `main`)

- **改名**(用户:qiming 是最初的命名错误):`qiming` → `jingyun`、「启明智学」→「鲸云AI教育平台」,333 个文件。
  包名 `@jingyun/*` / `@jingyun-labs/*`、库名与用户 `jingyun` / `jingyun_dev`、compose 项目 `jingyun-prod`、镜像 `jingyun-*:prod`、
  nginx `jingyun.conf`、部署目录 `/opt/jingyun`、localStorage 键 `jingyun.*.token`(已登录用户需重登一次);仓库目录 `qiming/` → `jingyun/`。
  故意不动:已应用的 `prisma/migrations`(校验和)与 `_archive/` 原件。契约形状与 schema 零变化,记录见 `packages/contracts/CHANGELOG.md`。
- **M0-4**(契约第一批第 7 项):课件页带 `segmentSeq`、快照带 `practiceBySegment`,学生端按当前环节过滤。
- 门禁:`check:all` + `test:mock` + `check:labs` 绿;鲜库全量 e2e 34 套件 / 362 测绿。

## 2026-09-29 · M0 收口与地基(`task/m0-foundation`,09-29 经批准合并进 `main`)

- **M0-1 合并**:`task/kg-dual-track`、`task/anim-templates`、`task/docs-cleanup` 经批准进 `main`(`7d9e063` / `df49c83` / `593d53b`),每次合并后门禁全绿。
- **M0-2 v2 标签**(`06a9591`):`tools/import-exams.ts` 支持 `kpCodes`,在该学科全部教材类图谱(v1 / v2 / zk53)里按 code 精确挂,查不到即失败。
  - `kpKeywords` 改为只匹配 v1 教材图谱。
  - 已入库的题只增不减地补标签。
  - 试点相关 6 道题补 v2 标签。
  - `data/knowledge-graphs/v2/mapping/pilot_v1_v2.json` 核对 39 个试点 KP。
- **M0-3 网关**(`d9d61bd`):
  - 服务端内部类型 `Msg.content` 支持 `string | ContentPart[]`。
  - 新 provider:`qwen`(百炼 OpenAI 兼容 SSE)、`bailian_cosyvoice`(语音合成,WebSocket)、`mock_speech`。
  - `LlmGatewayService.speech()`;`npm run smoke:bailian` 真 key 冒烟(识图 2.5 s、合成 0.7 s);e2e `ai-multimodal` 9 测。
- **M0-4 课堂分环节课件**:不改契约修不了,并入第一批契约申请第 7 项。
- **M0-6 讲题白板验收样例**:新增 `labs/lecture-board/题目/08-二次函数综合-包头2023-21`,题图按方程重绘,答案逐步核算。连同 `03-浮力潜艇`、`01-圆与圆周角` 三道生成完毕,均 ready(无错误;警告 1 / 1 / 5 条,见总计划 M0 执行情况),待用户看。
  - 样例数 7 → 8,`server/tests/samples.test.ts` 同步(讲题白板 server 226 测 / web 124 测绿)。
  - 顺带修 `labs/lecture-board/server/.gitignore`:`data/` 误伤 `src/data/`,`templates-manifest.json` 从没入库,鲜克隆的讲题白板服务端起不来;改为 `/data/`,并补入该文件。
- **M0-7**:`docs/需求文档/2026-09-29-契约变更申请-第一批.md`(7 项 + 3 处二选一),**待批**,批准前不动契约与 schema。
- **M0-8**:`docs/需求文档/2026-09-29-试点内容生产-开工单.md`(第一批 7 个 KP 约 41 题次、收题口径、课剧本模板 + 阿基米德原理金标样例、动画缺口、题图导入缺口)。
  - 新工具 `npm run coverage:pilot`(只读 JSON):39 KP 里 28 个零题,补到每 KP 5 道还差 183 题次。
- 总计划补「M0 执行情况」、§七 第一批差异、§十 第 9 项;`docs/01`、`docs/README.md` 同步。
- **M0-5 取消学习时段**(用户拍板:时段无所谓,直接删约束):
  - 删学生登录的时段门禁与 `common/student-hours.ts`(连同 `ORG_TIMEZONE`)。
  - `init-prod` 默认写全天。
  - 管理端平台设置去掉「学生端使用时段」卡片与弹窗。
  - e2e:删 D-2 时区用例;A3 改为「窄窗口也不拦登录」。
  - 契约字段 `orgSettings.studentHours` 保留(仍可读写,服务端不再读取)。
- 不改契约、不改 schema。
- 门禁:`check:all`(契约 85 paths / ui 84 / admin 74 / teacher 336 / student 146 / server build)+ `test:mock` + 鲜库全量 e2e 34 套件 361 测 + `check:labs`(`validate:anim` 179/179)全绿。

## 2026-09-29 · 文档清理与闭环总计划(`task/docs-cleanup`,09-29 合并 `593d53b`)

- **新增** `docs/需求文档/2026-09-29-讲课讲题回顾闭环-总计划.md`:"完全版"= 讲课 → 讲题 → 回顾闭环;范围为现有知识点,试点二次函数(`MATH-9A-26`,27 KP)+ 浮力(`PHY-8B-10`,12 KP);M0–M4 任务与验收、内容生产、契约变更清单、待拍板。
- **迁入** `docs/需求文档/2026-09-17-讲题白板-整体方案.md`(原在工作区 `_lab/讲题PPT/`,文首加 09-29 状态更新),作为 M1 技术底稿。
- **删除**已执行完或已被取代的需求文档 6 份:动画课堂 demo 需求与计划(08-31)、系统全面走查计划与缺陷清单(09-02)、双轨图谱计划 A / 动画模板计划 B(09-19)。原文见 git 历史 `82a1bee`;有用内容已并入:走查七项拍板 → `docs/01` §7.1,讲课纪律 → 总计划 M3。
- 同步修正引用:`docs/README.md`、`docs/01`、`labs/lecture-board/README.md`、`labs/playground/README.md`、`labs/knowledge-graph/README.md`、动画课堂两处源码注释、09-19 方案文首。
- 仅文档与注释,不改代码行为、不改契约、不改 schema。

## 2026-09-02 · 系统全面走查与修复(task/walk-*)

四批串行走查(管理端 / 教师端 / 学生端 / 闭环链,Playwright 脚本在仓库外 `_lab/ui-walkthrough/`)→ 缺陷清单 P1 12 / P2 15 / P3 20 + 7 项拍板
(`docs/需求文档/2026-09-02-系统全面走查-缺陷清单.md`,2026-09-29 已删,原文见 git 历史 `82a1bee`,七项拍板见 `docs/01-架构总览.md` §7.1)→ 五支修复合入 main:

- **server**(`task/walk-server`):停用账号即时吊销(HTTP + WS)、教师同号登录逐一验密、学号归一、学习时段按机构时区(`ORG_TIMEZONE`)、
  课程在册 ≤100、storage 按扩展名 Content-Type + nosniff、客观错题交卷即入账、出分自动生成订正作业、错题分组回退教材知识点、
  审计动作码渲染中文、AI 默认路由仅 qa 随 key 走真实、`start:dev` 修复。
- **契约**(`task/walk-contract`,经用户批准):`PaperDto.subject/kpNodes` 只读聚合、`GET /papers` 三项筛选、`PaperInput.status` 草稿、
  `POST /papers/{id}/publish`、`CoursewarePageView.resource` 课件签名直链下发;服务端聚合 / publish / 课堂课件下发;三端 mock 同步。
- **teacher**:知识点库学科切换、试卷库学科筛选与草稿发布、编排选卷按学科置顶、监控页控场栏(暂停 / 继续 / 切环节 / 下课)与结束态、
  编排页「立即布置」与保存 toast、非归属教师只读、复核页空值 / 破图 / 错误文案、资源归档知识点、假 AI 文案清理、若干空态与文案。
- **student**:课堂讲解按资源类型渲染课件;时间线「待订正」文案与订正按钮真实可用。
- **admin**:AI 接口管理已下线四项不可切换;比率 0–1 统一 `formatRate`(修「100% 显示成 1%」);工作台动态 key / 到课率文案;新建课程教师必选。
- **seed**:实体课件与作答照片文件、讲次与 total_lessons 对齐(15 + 16)、单元知识点、作业时间、分数一致、解析文案。
- 回归:鲜库全量 e2e 32 套件 / 347 用例,`check:all`,三端 mock 冒烟全绿;`docs/01`、`docs/04` 同步。

## 内容
```
apps/server/prisma/schema.prisma                  数据库唯一事实(29 张表,含三维知识图谱)
apps/server/prisma/migrations/0001_init/*.sql     等价 SQL 迁移(已实测)
apps/server/prisma/seed.ts                        两阶段演示数据
apps/server/tools/import-kp.ts                    知识图谱导入+校验+对账报告
data/knowledge-graphs/*.json                      你提供的三维图谱(教材/能力/策略)
data/knowledge-graphs/IMPORT_REPORT.md            导入对账报告
docker-compose.dev.yml                            本地 Postgres + Redis
```

## 跑通步骤(你的电脑,需 Node 20+ / Docker)
```bash
docker compose -f docker-compose.dev.yml up -d
cd apps/server && npm install && cp .env.example .env
npm run db:apply-sql        # 或: npx prisma migrate dev(联网环境推荐,会按 schema.prisma 重新生成迁移)
npm run db:seed:base        # 机构/管理员(13800000001/Admin@123)/教师/12 学生
npm run db:import-kp        # 导入三个图谱,输出对账报告
npm run db:seed:business    # 课程/讲次/30 题/作答/批改/错题/掌握度
```

## 设计要点(Gate-0 审核提示)
- 知识点按你的真实数据升级为**三维图谱**:kp_graphs / kp_nodes / kp_edges;
  题目标注表 question_tags 同时覆盖 知识点+能力+策略(由 node 所属图谱区分)。
- 所有业务表带 org_id(多租户行级隔离);唯一键均含 org 维度。
- 订正/重做不计分:assignments.score_counted=false;错题重做对 2 次 cleared。
- 标 [v1.1] 注释的字段为 MVP 延后但预留。
- 密码哈希 seed 用 scrypt(开发态),A1 任务切换 argon2。

## 验证数据(本环境实测)
图谱 771 节点/762 边逐项对账一致;30 题×3 维=90 条标注;12 名学生完成
第 3 讲作业产生 60 条作答、12 份 AI 预批、6 条错题、144 条掌握度快照;
先修链(函数概念→一次函数→图象与性质→应用)可查询。

## W0-2 契约包(packages/contracts)
```
openapi.yaml                 API 唯一事实:64 路径 / 79 操作,已通过 swagger-parser 校验
src/dto.ts                   实体 DTO 与枚举(与 schema.prisma 一一对应)
src/ws-protocol.ts           课堂 WS 协议(C2S/S2C/监控事件 + 断线恢复 ClassSnapshot)
src/design-tokens.ts         设计令牌(原型 v0.4 抽取,前端唯一视觉事实)
src/client.ts                类型化 fetch 客户端(路径/参数/响应全推断,0 处 any)
src/generated/api-types.ts   由 openapi.yaml 生成(npm run gen:sdk 重新生成)
src/__smoke__.ts             编译期冒烟:正向推断 + 负向 @ts-expect-error 用例
```
契约纪律:任何会话不得修改本包;发现问题提"契约变更申请",人工决策后统一更新并重新生成 SDK。

## C2-back-bugs(C1 联调发现的管理员域 3 个后端 bug 修复)

修复范围:`apps/server/src/admin`、`apps/server/src/auth` 及对应 e2e(不改 contracts/schema)。

1. **教师密码去短信改明文**
   - `POST /admin/teachers/{id}/reset-password` 不再"短信",改为生成 8 位易读明文临时密码 →
     argon2 写 `passwordHash` → 返回 `{ password }`,写 `audit_logs`(口径与学生 reset-password 一致),
     并作废该教师全部刷新令牌。
   - 创建教师:自动生成初始密码(写 `passwordHash`,`status=active`),不再发短信;管理员凭
     reset-password 取回明文告知教师。
2. **入班"可选学生"显示全部已在课程** —— 后端结论:**后端正确,问题在前端**。
   - 后端无"候选学生"专用接口;候选 = 全体学生 − 该课程在册 active 学生,应由前端做补集。
   - 后端各接口真实口径:`GET /admin/students?courseId=X` 仅返回该课"在册 active"学生(= 应被**排除**的集合);
     `GET /admin/courses/{id}/roster` 同口径只返回在册 active 学生(退班 quit 不计入)。
   - 本次顺带修正 roster 过滤为 `status:'active'`(原返回含 quit),并补 e2e 固化"候选/名单"口径。
3. **停用教师/学生后消失(根因:停用误写 deletedAt)**
   - 教师停用(`DELETE /admin/teachers/{id}`)改为**只置 `status='disabled'`,不写 `deletedAt`**;
     列表按 `deletedAt:null` 过滤,停用者仍可见,`?status=disabled|active` 可过滤。
   - 新增 `POST /admin/teachers/{id}/enable` 与 `POST /admin/students/{id}/enable`(置 `status='active'`,写 `audit_logs`)。
   - `GET /admin/students` 新增 `?status` 过滤;学生无 DELETE 端点,停用经业务置位,同样不写 `deletedAt`。

跑通(库 `jingyun_c2a`,Redis 队列前缀 `BULLMQ_PREFIX=c2a`;课堂键前缀保持默认 `a6:`,a6 e2e 硬编码):
```bash
cd apps/server && cp .env.example .env   # DATABASE_URL → .../jingyun_c2a;加 BULLMQ_PREFIX=c2a
npm install && npx prisma generate
# 灌迁移:cat prisma/migrations/0001_init/migration.sql | docker exec -i <pg> psql -U jingyun -d jingyun_c2a
npm run db:seed:base && npm run db:import-kp && npm run db:seed:business
npm test     # e2e 14 套件 / 179 用例;连跑两次全绿
```
> e2e 说明:`test/jest-e2e.config.cjs` 启用 ts-jest `isolatedModules`(transpile-only),以与跨任务
> "契约先行、实现后补"的临时类型错位解耦(base `c2-contract` 已加 unitSeq/openingConfig/analysis*Latex,
> 其实现属 c2-back-redesign 域)。生产代码类型仍由各域 `nest build`/`tsc --noEmit` 守门。

验收用例(`test/admin.e2e-spec.ts`、`test/auth.e2e-spec.ts`):教师 reset-password 返回明文且可登录、
停用不写 deletedAt + 列表仍可见 + `?status` 过滤 + enable 复活、入班候选/名单口径(`/students?courseId`
与 roster 同为"在册 active"= 排除集)、学生 enable + 跨租户 404。

## C3-front-other(管理员入班 bug + 学生端两项前端修复)

范围:`apps/admin/src`、`apps/student/src`(不改 contracts/server/teacher/schema)。两端 `npm run build`、
`vitest`(admin 40、student 115)、`test:mock` 冒烟均绿。

1. **管理员入班「添加学生」加不进**(真因:候选请求 `size=100` 超后端单页上限 50 → 真实后端 400 被吞成空候选 +
   误导文案「机构内学生都已在本课程」)。修复 `apps/admin/src/components/RosterModal.tsx` 的 `AddStudentsModal`:
   - 候选请求 `size` 改为合法值 50;
   - 改服务端**关键字搜索 + 分页**(`GET /admin/students` 带 `page/size/keyword`),使 >50 学生也能搜到/翻页选到;
   - 加载失败显示**真实错误态 + 重新加载**按钮,不再伪装成「没有可加的人」;仅候选确实为空(单页已含全部学生且都在课)
     才显示「都已在课程」,多页时显示「本页都已在课程,翻页查看」。
   - 候选过滤仍走纯函数 `lib/roster.candidateStudents`(本页学生 − 该课 active 名单)。
   - 测试:`apps/admin/src/mocks/__tests__/roster-add.spec.ts`(以「严格后端」复现 size>50→400、size=50 正常、
     关键字命中、分页候选过滤)。
2. **学生正确率 ×100 显示**(后端 `weekStats.correctRate` 为 0–1 比值,原渲染 `${correctRate}%` → 0.75 误显 0.75%)。
   新增纯函数 `apps/student/src/lib/format.ts#formatCorrectRate`(`Math.round(ratio*100)%`,与 mastery 0–100 口径区分),
   `TodayPage`/`ReportPage` 改用之;mock `studentWeekStats.correctRate` 同步为 0–1 比值(0.78)。
   测试:`apps/student/src/lib/__tests__/format.spec.ts` + student-store.spec「C3 #2」断言 `reportView` → "78%"。
3. **进课堂文案/入口**(后端本波「发布即建会话」:已发布讲次带 `sessionId`)。
   - `TodayPage`:hero 文案与按钮按 `todayLesson.sessionId` 区分——有会话→「课堂已开放/进入课堂」,无→「尚未发布/讲次未发布」,
     去掉原「稍后再试」的误导承诺。
   - `CoursePage` `onEnterClass`:改为用**该讲自己的 `sessionId`**(经 `TimelineItem.sessionId` 传入),
     不再借用全局 `/student/today` 的会话(修原 L1 缺陷);未发布讲次给「尚未发布」准确文案。
   - mock `student-store.lessonTimeline` 让已发布(ready/in_progress)讲次带 `sessionId`(= 课堂会话 401),未发布/已结课为 null。
   测试:student-store.spec「C3 #3」断言 ready 带会话、draft/finished 为 null、todayLesson 带会话。

> 顺带(非本三项,解除构建阻塞):base 分支 `c3-contract` 给 `Resource` 增 `kpNodeId/kpNodeName`、给 `KpNode` 增 `content`
> 为必填,但两端 `src/mocks/data.ts` 未补字段导致 `tsc` 红。已在 mock 数据补齐(纯展示字段,Resource 关联其知识点、
> KpNode `content:null`),使两端 build 恢复绿。

## FIX4-front(代码审查发现的 5 个前端真实问题修复)

范围:`apps/admin/src`、`apps/teacher/src`、`apps/student/src`、`packages/ui`(不改 contracts/server/schema)。
base 分支 `task/fix4-contract` 已为 `/student/courses/{id}/lessons` 项补 `sessionId`。三端 `npm run build`、
`vitest`(ui 70 / admin 43 / teacher 123 / student 115)、`test:mock` 冒烟均绿。

1. **课程时间线进课堂用真实 sessionId(P1-2)**。`LessonTimeline`/`CoursePage` 进课堂改以该讲返回的 `sessionId`
   为准:`sessionId != null` 才可进并跳 `/classroom/{sessionId}`;已发布但会话未就绪(sessionId=null)→ 不给进、
   显示「课堂未开放,请稍候」,未发布显示「老师发布后即可进入课堂」。不再借用全局 `today` 的会话/本地占位。
   mock `lessonTimeline` 已让已发布讲带 `sessionId`、草稿/已结课为 null。
2. **题目插图真实可见(P1-4 前端侧)**。新增单点函数 `packages/ui/src/oss.ts#resolveOssUrl(ossKey)`:已是可加载
   URL(http/data/blob)原样返回;mock 模式返回占位 SVG `data:` URL(使插图可见而非占位框);真实模式拼后端按 ossKey
   取签名/直链的端点。学生作业/结果(`QuestionPanel`/`ResultView`)与教师录题(`EditorPage` 已保存图)的 figure 渲染
   统一经 `<QuestionFigures resolveSrc={resolveOssUrl}>` / `resolveOssUrl`。**待对接**:真实端点形状(路径/参数,或是否需异步取
   临时 URL)由协调者整合时给出 —— 只需改 `oss.ts` 一处(详见文件头注释)。
3. **录题插图预览 objectURL 释放(P2-11)**。`EditorPage` 用 `previewUrls` ref 跟踪 `URL.createObjectURL` 产物,
   删除该图、组件卸载时 `URL.revokeObjectURL` 释放,防内存泄漏。
4. **新建教师/学生初始密码顺畅(P2-12)**。创建成功后给 `ResetPasswordModal` 传 `auto:true`,弹窗打开即自动调一次
   `POST /admin/{teachers|students}/{id}/reset-password` 取明文初始密码直接展示(复制 +「当面告知」),省去管理员手动再点
   「重置密码」;自动取码失败则提示「可点确认重试或稍后在列表手动重置」。
5. **MOCK 角标(P2-9,防混淆)**。新增通用组件 `packages/ui/src/MockBadge.tsx`,三端 `App` 挂载;mock 模式
   (`VITE_USE_MOCK !== 'false'`)在右下角显示不挡操作(`pointer-events-none`)的「MOCK 数据」角标(design-tokens 橙色),
   真实模式不渲染。

> `resolveOssUrl` 真实分支当前按「后端提供按 ossKey 直接返回(签名)图片、可直接放 `<img src>` 的 GET 端点」假设拼
> `/api/v1/files/sign?ossKey=…`;若实际为异步取临时 URL 或路径/参数不同,改 `oss.ts` 一处即可,所有渲染处自动生效。

## REV-front(代码审核确认的前端真问题修复)

范围:`apps/admin/src`、`apps/teacher/src`、`apps/student/src`、`packages/ui`(不改 contracts/server/schema)。
三端 `npm run build`、`vitest`(ui 77 / admin 43 / teacher 123 / student 115)、`test:mock` 冒烟均绿。

1. **真实模式题目插图全裂 → 异步两跳取签名直链(P1,核心)**。FIX4 的 `resolveOssUrl` 同步拼了不存在的
   `/api/v1/files/sign?ossKey=`。真实端点是 `GET /api/v1/uploads/view-url?ossKey=`(需 Bearer,返回 JSON `{url}`,
   url 指向 `@Public /storage` 签名直链),是**异步两跳**,故同步拼接必然裂图。改法:
   - `packages/ui/src/oss.ts` 新增 `resolveOssUrlAsync(ossKey, fetchViewUrl)`:已是直链 / mock 占位 → 立即 resolve;
     真实模式经注入的 `fetchViewUrl` 换签名直链并**按 ossKey 缓存**(in-flight 复用),失败 resolve(null) 不抛、不长期缓存(可重试)。
     `resolveOssUrl`(同步)保留,仅处理「已是直链 / mock 占位」,真实非直链返回 null 交异步路径。
   - `fetchViewUrl` 由各端在 `api.ts` 提供(`apps/{student,teacher}/src/api.ts#resolveFigureSrc`):仍走该端 `createClient`
     实例(带 token + 统一 401),仅因该端点不属 openapi 契约而在路径处做类型放宽 —— **不是手写 fetch**。
   - `packages/ui` 新增 `<OssImage>`(异步解析 + loading 脉冲占位 → 出图 / 失败降级占位框;同步解析仍即时出图,SSR 友好);
     `<QuestionFigures>` 改用 `OssImage`,`resolveSrc` 类型放宽为可同步可异步(`FigureSrcResolver`)。
   - 调用点统一走异步解析器:学生 `QuestionPanel`/`ResultView`(`resolveSrc={resolveFigureSrc}`)、教师 `EditorPage`
     存图回显(三处直接 `<img>` 改 `<OssImage resolveSrc={resolveFigureSrc}>`,刚上传的本地 `blob:` 预览经 `isLoadable`
     短路即时显示)。mock 下仍返回占位 SVG `data:` URL,无任何网络请求。补 vitest:`oss.spec`(异步缓存/失败重试)、`OssImage.spec`。
   - **QuestionFigures 异步化兼容**:对外 props 形状不变,`resolveSrc` 由 `(k)=>string|null` 拓宽为也接受
     `Promise<string|null>`(旧同步解析器仍可用,`renderToStaticMarkup` 占位/出图断言不破),无需改动调用方签名。

2. **列表加载失败被吞成空态/误导文案 → 区分错误态(可重试)与空态(P2)**。给以下页的加载补 `.catch`,失败显示
   「加载失败 + 重新加载」按钮(区别于真正的空态):teacher `Dashboard`、`CourseLessonsPage`、`AssignmentsPage`、
   `GradingHomePage`、`ResourcesPage`;student `WrongBookPage`(失败不再停在骨架)。`ResourcesPage` 删除失败改为按后端
   返回的 `message` 显示(如被引用约束),不再硬编码「被引用需先解除」。

3. **admin 停用教师无错误处理(P2)**。`apps/admin/src/pages/Teachers.tsx#disableTeacher` 加 `try/catch` + 失败提示
   (与 `enableTeacher` 一致),失败不再静默。

> 不在本次范围(留待专项):在线课堂真实模式无讲义/随堂题、教师监控真实源空 —— 属契约/WS 缺口,本次未动。

---

# 2026-07 → 2026-09 波次一览(2026-09-02 自工作区 `项目状态与路线图.md` 第三节迁入)

> 以下为 REV-front 之后各波次的一句话交付记录(含 merge commit),细节看对应 commit、
> `packages/contracts/CHANGELOG.md`(契约口径)与 `docs/需求文档/`。

| 日期 | 分支 / commit | 交付 |
|---|---|---|
| 07-06 | `task/subject-filter` | 题库/组卷学科筛选(契约 `GET /questions` +subject) |
| 07-06 | `task/student-history` | 学生作业历史页 + 时间线直达成绩单(契约 `AssignmentDto.myAttempt`、`myHomework.attemptId`) |
| 07-07~08 | `task/fix-flow-*`、`0587eca` | 真人式走查修复两波(attempt 幂等 advisory lock / 批改列表口径 / currentLesson 统一 / seed ossKey)+ 出分外观修复 |
| 08-20~22 | `task/courseware` → `f66ac42` | **AI 生成课件全链路**:文字稿 → LLM 逐页大纲 → 逐页编辑 → 生图 → 落 Resource(type=ppt);任务态 Redis+BullMQ 24h;契约 4 端点 + 迁移 0003;生图 provider `openai_compatible_image` + mock;含 08-22 三份审查报告修复(P0 3/3、P1 7/8、P2 9/15) |
| 08-27 | `task/beta-zone` → `8e1998f` | **E1 内测区与功能分级**:lab → beta(白名单)→ ga 三级流水线;契约 4 端点 + 迁移 0004 两表 + 4701 硬门禁 + 审计;三端实验室 UI;存量下线(课件入口迁实验室 / 预批 off / 删「回看课件」死按钮);新增 `apps/lab`;全量 e2e 332/332 |
| 08-27 | `task/lab-kp-anim` → `4e35b79` | lab 知识点动画生产管线(skill EVAL→PRD→CODE + 17 项校验器 + 车间页)+ 5 个试点动画 |
| 08-31 | `f28cc3e`…`e715827` | **结构性债务五波**:jingyun/docs 建目录(架构总览 + 改动指南);删 StubAiGateway 死代码;README→CHANGELOG;**npm workspaces 迁移**(根统一 lockfile + 编排脚本 check:all,两 Dockerfile 装依赖层重写);**GitHub Actions CI**(checks + e2e);契约收口 3 个 uploads/storage 端点进 openapi(81→84 paths);owner 写校验 e2e 固化;多机构登录改造方案写好待命(`docs/03`) |
| 08-31 | `2924a04`、`f9c5f05` | **假功能全部下线**(经用户决策):ai_courseware 置 off、课堂快照排除历史 AI 课件、narration 停发、AI 诊断默认关、三端假文案清理、管理端三开关改「已下线」;只保留真实闭环(AI 答疑 / 拍照人工批改 / 真实统计);留档 `docs/需求文档/2026-08-31-下线功能需求留档.md`;鲜库 e2e 30 套件/334 用例三轮全绿 |
| 09-02 | `task/lab-anim-motion` → `14cab1d` | **动画课堂学生端 demo**:讲解剧本 zod 契约(kind/goal/≥5 拍/label/必有动手拍)+ 坐标系 Canvas 缓动播放器 + 五堂课 + check-scripts 质检门;经用户人审 |
| 09-02 | `task/workspace-tidy` | **仓库结构整理**:`apps/lab` → `labs/playground`(退出 check:all,CI 非阻塞 labs job);宪法拆分进仓库(`docs/00-协作纪律.md` + `packages/contracts/CHANGELOG.md`);`AGENTS.md` 入口;`docs/02` 风格基线迁入修订;开工包归档 |
| 09-17 | `task/ark-image` | **生图接入火山方舟 Seedream**:新增 `ark_image` 供应商(`ai/llm/providers/ark-image.provider.ts`,`response_format` 强制 b64、`size` 档位、`watermark` 缺省关、回 JPEG);env `IMAGE_PROVIDER` 选真实生图供应商(`imageRealProvider`,缺省仍 `openai_compatible_image`),路由 real 条目 / 管理端「测试连接」按它分流;课件落盘扩展名按魔数 `.png/.jpg`;pricing 补 `doubao-seedream-5-0-260128`(估算);aiadmin e2e +3 例;编译产物真机冒烟 1 张 2K 通过。不改契约、不改 schema;`ai_courseware` 仍 off |
| 09-17 | `task/lecture-polish` | **讲题白板三轮打磨**:① 审题改为老师式分析(读懂题 → 考点定位 → 抓 2–3 处关键条件 → 求什么/怎么串,数据不逐条念;识题 ideas[0] 固定考点;校验器识别「逐条念条件」反模式);② 首页改鲸云AI品牌(Hero / 上传区 / 7 道示例题一键试讲 `GET /api/samples`+`POST /api/lessons/from-sample/:dir` / 已生成课程库);③ 运行问题复查:HTML 动画按容器自适应、动画卡去动作名、朗读成语白名单,修 4 个真 bug(重启半成品课清理、from-sample 路径穿越、上传魔数校验、SSE 终态关闭)。server 219 测 / web 124 测 |
| 09-17 | `task/walk-4` | **教师端走查修复**:试卷库点开崩溃(`PaperDto.questions/kpNodes` 直读 `.length` 零防守 → `paperQuestions()/paperKpNodes()` 统一兜底,四处替换 + `QuestionDto.*` 同类清扫,msw 坏记录回归 + e2e 数组不变式断言);挂载课件弹窗按「学科›年级›章节」+ 类型筛选、选随堂练/课后作业弹窗按「学科›类型」+ 年级推断分组(共用 `GroupedPicker`,全部用现有 `/kp/*` 字段拼目录,不改契约;+41 测)。课程「年级」字段的契约变更申请已写好待批 |
| 09-17 | `task/lab-kg-lecture` | **实验区两项进仓**:`labs/knowledge-graph`(初中数理化知识图谱动态服务 + 浏览器,读 `data/knowledge-graphs/v2` 实时构图、热重建,与 Python 导出对拍一致,18 测)+ `data/knowledge-graphs/v2` 三张图谱数据入库;`labs/lecture-board`(讲题白板原型:Qwen 识题/规划/剧本 → Excalidraw 白板讲题,server 149 测 / web 86 测,七道题零干预跑通);管理员实验室新增「实验服务」卡片(地址 `VITE_LAB_*` 可覆盖);`labs/*` 两个新 workspace 进根 lockfile。不改契约、不改 schema |
| 09-19 | `task/kg-dual-track` → `7d9e063` | **初中数理化双轨知识图谱**:53 清单 → 中考轨 `data/knowledge-graphs/zk53` 三张图;用 53 文案改造教材轨 v2(`body/methods/exam_points/zk_refs`);跨轨映射 `v2/mapping/zk53_to_v2.json`;`import-kp` 多目录 upsert + `db:import-kp:v2` + kp-v2 e2e;教师端「教材同步 / 中考冲刺」按 code 后缀选图(不动契约);图谱浏览器双轨过滤与 counterparts。`check:all` + `test:mock` 本机绿;09-29 经批准合并 |
| 09-19 | `task/anim-templates` → `df49c83` | **初中动画模板体系**:锁壳改场景区——`labs/anim-templates` 的 `shell` + 两种桥(讲题白板 / playground),`build` 一份源出两壳 + `catalog.json`,`check` 做壳 diff / 静态红线 / playground 机械规则 / Playwright 双壳;23 种模板;三科知识点「要不要动画」分类(要 230 / 不要 466);按模板批量生成 174 个知识点动画实例(数学 65 + 物理 76 + 化学 33,`meta.kpNodeId` 挂教材轨 v2),连同旧文件 5 个 `validate:anim` 179/179;讲题白板动画改为从模板起点生成、壳 diff 只许改四区。不改契约、不改 schema;09-29 经批准合并 |
| 09-29 | `task/docs-cleanup` → `593d53b` | **闭环总计划 + 文档清理**:讲课 → 讲题 → 回顾「完全版」总计划(试点二次函数 + 浮力,M0–M4);删 6 份已执行完的需求文档 |
| 09-29 | `task/m0-foundation`(09-29 合并) | **M0 收口与地基**:import-exams `kpCodes` + 试点题 v2 标签;网关多模态 + `qwen` + `bailian_cosyvoice`;**取消学习时段**;讲题白板验收样例 3 道;第一批契约申请;内容开工单 + `coverage:pilot`。不改契约、不改 schema |

---

# 2026-09-19 · 双轨知识图谱(`task/kg-dual-track`,09-29 合并 `7d9e063`)

方案 / 计划:`docs/需求文档/2026-09-19-双轨知识图谱与动画模板-方案.md`、`-计划A-双轨图谱.md`。

- **中考轨**:`data/knowledge-graphs/zk53/{math,physics,chemistry}_junior_zk53_v1.json`(53 章/节/条目结构,数学年级已回填)。
- **教材轨改造**:v2 三级节点写入 `content.body / methods / exam_points` 与 `zk_refs`;`metadata.status=reviewed`。映射复核清零;按设计不映射的 v2 节点(如家庭用电调查、部分化学工艺/推断)保持空映射。
- **导入**:`tools/import-kp.ts` 支持多 `--dir`、`--mode upsert`、对象 content → markdown;`npm run db:import-kp:v2`;CI e2e seed 步已加该命令;`kp-v2.e2e-spec.ts` 六张图谱对账。
- **教师端**:`graphTrack` / `pickKnowledgeGraph(track)` 按 `_zk53_vN` / `_v2` / 其余 识别中考 / 教材 / 旧图;知识点库与打标签页签带轨道。不改 OpenAPI / prisma。
- **图谱浏览器**:`labs/knowledge-graph` 同时读 v2+zk53,`track` 过滤,详情 `counterparts`。
- **门禁**(2026-09-19 本机):`check:all` 绿(contracts paths=85 / ui 84 / admin 76 / teacher 336 / student 146 / server build);三端 `test:mock` 绿。全量鲜库 e2e 未重跑。
- **待用户拍板**:合并 `task/kg-dual-track` → `main`(merge commit);push。不改契约、不改 schema。

---

# 2026-09-19 · 初中动画模板体系(`task/anim-templates`)

方案:`docs/需求文档/2026-09-19-双轨知识图谱与动画模板-方案.md`(计划 B 已执行,文档 09-29 删除,原文见 git 历史 `82a1bee`)。

- **模板**:`labs/anim-templates/templates/<kind>/{meta,params}.json + scene.js`,共 23 种;`meta.prd` 六字段(定位 / 核心误区 / 单一认知动作 / 交互流程 / 分步揭示 / 概念反馈);`scene` 只经 `ctx` 画、颜色只用 `ctx.tokens`。
- **两壳**:`shell/shell.html` + `bridge-lecture.js` / `bridge-playground.js`;`tools/build.mjs` 出 `dist/{lecture,playground}`,`tools/check.mjs` 壳 diff + 静态红线 + Playwright 双壳运行;四区提取 `tools/regions.mjs`(带测试)。
- **分类与实例**:`docs/classify/`(三科逐章「要不要动画」,要 230 / 不要 466)→ `merge-kinds.mjs` 出 `catalog.json`;`docs/jobs/` 作业 → `labs/playground/public/animations/初中/` 174 个实例(数学 65 + 物理 76 + 化学 33),`manifest.json` 按 `meta.kpNodeId` 挂教材轨 v2;`validate:anim` 179/179(含旧文件 5)。
- **讲题白板**:`labs/lecture-board/server/src/assets/{animation,animation-html,shell-regions}.ts` 动画从模板起点生成,壳 diff 只许改 PRD/META/PARAMS/SCENE 四区;`validate.ts`、`prompt-board.ts` 同步。
- 只动 `labs/`,不进主线门禁;不改契约、不改 schema。学生端看不到这些动画(没有入口),接入见总计划 M3。
