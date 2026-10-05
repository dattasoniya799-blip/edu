# @jingyun/server · A1 交付(后端骨架 + 认证 + 多租户 + RBAC)

## 怎么跑

```bash
# 前置:docker compose -f ../../docker-compose.dev.yml up -d(Postgres+Redis)
#       且已按 W0 README 完成迁移与 seed
npm install
npx prisma generate
npm test            # e2e 验收(连真实 Postgres/Redis,用 seed 数据)
npm run build && npm start   # 或 npm run start:dev;默认 :3000,healthz 在根路径
```

## 生产初始化(真实上线,替代演示 seed)

```bash
# 空库先灌 schema:npm run db:apply-sql;然后(必须显式 DATABASE_URL):
DATABASE_URL="postgresql://user:pass@host:5432/db" npm run init:prod -- \
  --org-name 某某教育 --admin-name 王校长 --admin-phone 13900000001 [--admin-password 'Xxx@2026']
```

只建「机构 + 管理员」,不造演示数据;密码哈希复用运行时 argon2id(`src/auth/password.util.ts`)。缺省 `--admin-password` 时生成 16 位随机密码并只打印一次。同名机构 / 同手机号已存在 → 报错退出(exit 2),绝不追加。验收见 `test/d2-init-prod.e2e-spec.ts`。

## 实现概览(任务卡 A1)

| 要求 | 落点 |
|---|---|
| org_id 自动注入(Client Extension + ALS) | `src/prisma/prisma.service.ts` + `src/common/tenant-context.ts` |
| 认证六接口(严格按 openapi.yaml) | `src/auth/`(login / qr-exchange / refresh 轮换 / logout / me / password) |
| scrypt 兼容 + 首登静默升级 argon2 | `src/auth/password.util.ts` |
| @Roles() + Guard | `src/common/decorators.ts`、`src/common/guards/` |
| 全局异常过滤器 {code,message,detail} | `src/common/filters/all-exceptions.filter.ts` |
| AuditService 写 audit_logs | `src/audit/audit.service.ts` |
| pino 日志手机号脱敏 | `src/common/logging/mask.ts` + `app.module.ts` redact/hooks |
| healthz / CORS / config 读 .env | `src/app.controller.ts`、`src/main.ts` |

设计要点:
- 租户机制三层防线:① 扩展对读/改/删自动 `AND {orgId}`、create 自动填充;② Org 表限定 `id=当前org`;③ **无上下文的查询直接抛错**(仅 auth 登录流程经 `runWithoutTenant` 显式豁免)。
- 刷新令牌存 Redis(schema 无 refresh 表,不动契约):`rt:{jti}` 一次性轮换,重放→401;改密/登出全量作废。
- ALS 注意点:PrismaPromise 是惰性的,`runWithoutTenant/runAsUser` 内部强制在上下文内 await(详见 tenant-context.ts 注释)。

## 验收项 ↔ 测试映射(npm test,18 用例全绿)

| 任务卡验收项 | 测试 |
|---|---|
| 两机构互查任何资源 → 404 | tenant-rbac:`两机构互查资源 → 404` |
| 无 token → 401 | auth:`无 token 访问 /me → 401`;tenant-rbac:`无 token 调 /admin/*` |
| teacher 调 /admin/* → 403 | tenant-rbac:`teacher 调 /admin/* → 403;admin → 200` |
| ticket 兑换成功且第二次失效 | auth:`学生 ticket 兑换成功且第二次失效` |
| 设备重复绑定被拒 | auth:`设备重复绑定被拒` |
| 管理员登录 → /me 返回 org settings | auth:`管理员登录 → /me 返回 org settings` |
| (附)scrypt→argon2 静默升级 | auth:`seed 的 scrypt 哈希在首次登录后静默升级` |
| (附)刷新轮换/登出/改密/审计 | auth 其余用例 |

测试夹具说明:`test/fixtures/probe.module.ts` 是**仅 e2e 挂载**的探针控制器(/admin/__probe、/__probe/users/:id),用于在 A2 业务接口落地前验证门禁与租户隔离,不进生产代码、不属于 openapi 契约。

## 边界声明

- 负责目录为 `apps/server/src` + 工程配置(package.json/tsconfig/.env.example/test);未触碰 `packages/contracts` 与业务域接口。
- 契约变更(已批准):`prisma/schema.prisma` 枚举重排为合法多行格式,零语义变化(原单行写法无法通过 `prisma generate`)。
- 短信发送(A2 重置密码用)未涉及;LLM 一律走 A7 AiGateway,本任务无 AI 调用。

---

# A2 交付 · 管理员域接口(/admin/*)

## 范围与落点

openapi.yaml 全部 `/admin/*` 接口,代码集中在 `src/admin/`(仅在 app.module.ts 挂载 AdminModule):

| 接口组 | 落点 |
|---|---|
| teachers CRUD + 重置密码 | `src/admin/teachers.service.ts` |
| students CRUD + 档案 + 登录码 + 解绑设备 | `src/admin/students.service.ts` |
| courses CRUD(创建自动生成空讲次)+ roster | `src/admin/courses.service.ts` |
| dashboard / ai-usage×3 / ai-quota / settings / audit-logs | `src/admin/insights.service.ts` |
| 短信(日志模拟,手机号脱敏、密码与登录码不落日志) | `src/admin/sms.service.ts` |
| 请求 DTO(校验对齐 openapi) | `src/admin/admin.dto.ts` |

复用 A1 骨架:租户注入 PrismaService、@Roles + Guards、AuditService、统一响应包/异常过滤器;
`/admin/settings` GET 直接复用 AuthService.me。无原生 SQL、无 LLM SDK。

## 简化口径(裁剪手册 1.1)与字段语义约定

- AI 用量:只做 本月总额 + 按功能拆分 + 近 N 日曲线;额度只存 monthlyLimit/alertThreshold/overPolicy(告警动作本身由 A7 网关消费)。
- 设置:AI 开关(ai.*)与 使用时段(studentHours)可写,其余设置保持原值。**使用时段 2026-09-29 起不再生效**(学生任何时间可登录),字段只为契约兼容保留。
- `Course.currentLesson` = 已 finished 讲次数;`nextLessonAt` = 未来最近一讲开始时间。
- `attendanceRate` / `homeworkRate` 为 0–1 比例(到课率=已结束会话实际加入率;作业率=homework 交卷率),无数据 → null;
  roster 的 `attendance` 为 "实到/应到(已结束会话数)" 字符串,`homeworkAvg` 为得分率均值(0–100)。
- `weekStudySec` = 近 7 天 attempts.duration_sec 求和(UTC 窗口);AI 用量各时间窗一律 UTC。
- 创建学生即生成 7 天有效登录码并"短信"通知家长;重发登录码会作废旧票。
- 缩减课程讲次数:仅当多余讲次为未编排的 draft(无环节/无作业)时允许,否则 409。
- 新学生 status=pending,首次扫码登录由 A1 流程激活;停用教师=软删(deletedAt+disabled)并作废其刷新令牌。

## 验收项 ↔ 测试映射(npm test 43 用例全绿 = A1 18 + A2 25,test/admin.e2e-spec.ts)

| 任务卡验收项 | 测试 |
|---|---|
| 创建课程 → lessons 出现 N 条 seq 连续记录 | `创建课程 → lessons 自动生成 N 条 seq 连续记录(验收项)` |
| 学生档案 mastery / wrongOpenCount 与 seed 手算一致 | `学生档案:mastery 与 wrongOpenCount 与 seed 手算一致(验收项)`(按 seed 口径从 answers×question_tags 重新聚合比对) |
| dashboard 数字与 seed 对账 | `dashboard 数字与库一致` |
| ai-usage 数字与 seed 对账 | `ai-usage/summary 与 seed 8 条 ai_calls 对账`(13480 tokens / ¥0.18)、`ai-usage/daily 零填充且与库逐日一致`、`ai-usage/breakdown 按功能与库一致、占比合计≈100` |
| 重置密码写 audit_logs | `重置密码 → 写 audit_logs(验收项)且短信仅日志模拟` |
| 响应结构与 openapi 逐字段一致 | 全部用例:`@jingyun/contracts` 类型断言 + `exactKeys` 精确键集合比对(Teacher/Student/Course/Mastery/Summary/Breakdown/Dashboard/Roster/Me 等) |
| 跨租户 404(宪法 §7) | `跨租户互查 → 404;列表彼此不可见`、`创建课程引用他租户教师/学生 → 404` |
| 其余 CRUD/过滤/登录码/解绑/额度/设置/审计 | teachers/students/courses/ai-quota/settings/audit-logs 各 describe |

测试夹具:自建机构与用户全部使用 1391 开头手机号,afterAll 逆依赖清理并还原 seed 的 ai_quotas 与 org.settings;seed 数据只读对账,套件可重复执行。

## 边界声明

- 改动范围:`src/admin/**`、`test/admin.e2e-spec.ts`、`README.md` 本节;`app.module.ts` 仅新增 AdminModule 的 import 与挂载。
- 未触碰:packages/contracts、prisma/schema.prisma、A1 其余骨架文件。

---

# A3 交付(知识图谱只读 + 题库 + 直传凭证)

负责目录:`src/kp/`、`src/question/`、`src/upload/` + 对应 e2e;`app.module.ts` 仅追加三个模块注册。

## 实现概览

| 要求 | 落点 |
|---|---|
| /kp/graphs /kp/nodes 只读(graphId 必填,grade/chapter/keyword 过滤) | `src/kp/`(graphId 指向他 org 或不存在 → 404) |
| 题目 CRUD + create 校验 + publish + 软删 | `src/question/`(校验集中在 `question.service.ts#validateInput`,create/put 共用) |
| 被 paper 引用时删除 → 业务码 4301 | `src/question/business.exception.ts`(HTTP 409,响应体 `code=4301`;控制器级过滤器就近覆盖全局过滤器) |
| /uploads/sts 直传凭证(storage 适配器) | `src/upload/`(详见下) |

## storage 适配器说明

- 接口:`src/upload/storage/storage.adapter.ts` 的 `StorageAdapter.presignPut(ossKey, expiresSec)`;
  注入 token `STORAGE_ADAPTER`,驱动由 `.env` 的 `STORAGE_DRIVER` 选择(默认 `local`)。
- **local(MVP,本地磁盘模拟 OSS)**:`local-storage.adapter.ts`。预签名 = 一次性 token(Redis,TTL 300s)
  + 上传端点 `PUT /api/v1/uploads/local/:token`(`@Public`,token 即凭证,Redis GETDEL 原子消费,复用 → 403;
  单文件上限 25MB)。该 PUT 端点等价于 OSS 的外部直传地址,不属于 openapi 契约。
- **oss(生产占位)**:`oss-storage.adapter.ts`,选用即报错提示,接入阿里云 STS 时替换实现即可,业务代码零改动。
- 环境变量(均有默认值,未写入 .env.example 以免越界):
  `STORAGE_DRIVER=local` · `UPLOAD_ROOT=./storage`(落盘根目录,已加根 .gitignore)·
  `UPLOAD_PUBLIC_BASE=http://127.0.0.1:3000`(预签名 URL 的 base)。
- ossKey 形如 `{purpose}/{orgId}/{yyyyMM}/{random24}.{ext}`,原文件名只保留扩展名(防路径注入);落盘前再校验路径不越出 UPLOAD_ROOT。

## 角色口径(openapi [角色] 标注的落地)

- /kp/*:`[teacher/admin]`。
- /questions 录题:`[teacher]`;列表/详情/编辑/删除/入库:`teacher+admin` 进门禁,
  编辑/删除/入库在 service 校验「仅 owner 或 admin」(openapi PUT 描述明示 admin 可改,delete/publish 同口径)。
- /uploads/sts:`[*]` 所有已登录角色(含学生,作答照片用)。

## 验收项 ↔ 测试映射(npm test 35 用例全绿 = A1 的 18 + A3 的 17)

| 任务卡验收项 | 测试 |
|---|---|
| 录入含 LaTeX/figures/rubric 的 solution 题 → 读取逐字段无损 | question:`录入含 LaTeX/figures/rubric 的 solution 题 → 读取逐字段无损(验收项)` |
| create 校验(options 必填/正确项数量、rubric 必填、≥1 教材知识点) | question:`create 校验:选择题 options/正确项数量、解答题 rubric、教材知识点标签` |
| publish 草稿→published | question:`publish:草稿 → published;重复入库 → 400` |
| 非 owner 改他人题 403(admin 可改) | question:`非 owner 改他人题 → 403;admin 可改(验收项)` |
| 组卷引用后删除 → 4301;软删 | question:`组卷引用后删除 → HTTP 409 + 业务码 4301;解除引用后软删成功(验收项)` |
| /kp/nodes?graphId=教材&chapter=一次函数 数量与导入报告一致 | kp:`教材图谱按章节"一次函数"查询:数量与导入源文件一致(验收项)`(27 个,动态对账源 JSON) |
| 图谱节点数 / 年级分布与 IMPORT_REPORT.md 对账 | kp:`/kp/graphs:三类图谱节点数与 IMPORT_REPORT.md 入库数一致`、`grade 过滤:…与报告"年级分布"一致` |
| /uploads/sts 预签名 PUT + 一次性 token | upload:`签发凭证 → PUT 直传 → 字节落盘一致;token 一次性(验收项)` |
| 跨租户 404(宪法 §7,kp/questions 均覆盖) | kp:`跨租户:他 org 的 graphId → 404…`;question:`跨租户读他 org 题目 → 404…` |

测试夹具:`test/fixtures/a3.fixtures.ts` 自建专属机构(手机号 1392 开头)+ 机构内小型图谱,afterAll 全量清理,不触碰 seed 数据;upload 用例的 UPLOAD_ROOT 指向系统临时目录,结束即删。

---

# A4 交付 · 课程/讲次/编排/试卷/作业发布

负责目录:`src/course/`、`src/lesson/`、`src/paper/`、`src/assignment/`、`src/resource/` + `test/a4.e2e-spec.ts`、`test/fixtures/a4.fixtures.ts`;`app.module.ts` 仅追加五个模块的 import 与挂载。
(附带修复:README 中 A3 合并时遗留的 git 冲突标记 `<<<<<<<`/`=======`/`>>>>>>>` 已移除,A2/A3 两节内容逐字保留。)

## 实现概览

| 要求 | 落点 |
|---|---|
| /teacher/courses 聚合(下次上课=未来最近 lesson;到课/作业口径同 A2) | `src/course/course.service.ts`(备课进度经 Lesson.prepChecklist 下发,契约 Course 无独立字段) |
| 讲次时间线 / 详情 / 改标题时间 | `src/lesson/`(/courses/:id/lessons [teacher/admin],其余 [teacher]) |
| segments PUT 全量替换(事务)+ config 形状轻校验(设计文档 §5.2) | `lesson.service.ts#replaceSegments`(deleteMany+createMany 同事务;每次替换同步重算 prep_checklist) |
| publish 校验:四类环节齐备 + practice/homework 的 paper 已 published | `lesson.service.ts#publish`;缺失 → **4201**(HTTP 409),`detail`=缺失项列表(prep_checklist 键),并同步落库 prep_checklist;通过 → status=ready |
| papers 创建/改题重算 totalScore;被 assignment 引用禁改 → **4302** | `src/paper/paper.service.ts`(totalScore=Σscore 服务端重算,题序=数组顺序) |
| assignments:target courseId/studentIds 二选一;correction/wrong_redo 不计分;progress | `src/assignment/assignment.service.ts` |
| resources CRUD;usedByLessons 反查;被讲次引用禁删 → **4303**(detail 带引用讲次);软删 | `src/resource/resource.service.ts` |
| 业务错误码(响应体 code=业务码,HTTP 409) | `src/course/business.exception.ts`(BizException + 控制器级过滤器,模式同 A3 的 4301) |

## 口径约定(契约未明说处)

- **paper 状态**:契约无 `/papers/:id/publish` 端点 → POST /papers 创建即 `status=published`(可被编排/作业引用);schema 的 draft 留给后续流程(seed 的 published 卷与此一致)。
- **prep_checklist 五键**:`warmup/lecture/practice/summary/homework`;warmup/lecture/summary=环节存在,practice/homework=环节存在且所挂 paper 全部 published。
- 挂载约束:resourceId 仅 lecture,paperId 仅 practice/homework(400);已 in_progress/finished 的讲次禁止再编排/发布(409)。
- 教师域接口按 openapi 角色标注做门禁(@Roles),org 内不再细分 owner(契约未要求)。

## 与 A5 的边界(验收项「目标学生可见/非目标不可见」)

`GET /student/assignments` 属 A5 学生域(不在本任务负责目录),故未注册路由;可见性逻辑沉淀在
`AssignmentService.listForStudent(user, status)`(target 解析唯一口径:courseId→active 选课,studentIds→包含本人;pending/done/all 过滤),`AssignmentModule` 已 export 供 A5 直接复用。
e2e 以服务层断言(runAsUser 注入学生租户上下文)+ assignments 表数据断言完成验收。

## 验收项 ↔ 测试映射(npm test 79 用例全绿 = A1 18 + A2 25 + A3 17 + A4 19,test/a4.e2e-spec.ts)

| 任务卡验收项 | 测试 |
|---|---|
| 缺 homework 时 publish → 4201 + 缺失项,prep_checklist 同步 | `验收:缺 homework 时 publish → 4201 + 缺失项列表,prep_checklist 同步落库` |
| 补齐后 publish → ready | `验收:补齐 homework(published paper)后 publish → ready,checklist 全绿` |
| practice 的 paper 未 published → 4201 | `publish:practice 挂的 paper 未 published(draft)→ 4201,detail 含 practice` |
| 发布后目标学生可见、非目标不可见 | `验收:发布后目标学生可见、非目标学生不可见(AssignmentService.listForStudent,A5 复用口径)` |
| /teacher/courses 聚合 | `/teacher/courses:仅本人课程,nextLessonAt=未来最近讲次,字段与契约一致` |
| segments PUT 全量替换(事务) | `PUT /lessons/:id/segments 全量替换(事务)+ GET 回读;再次 PUT 旧环节被整体替换` + `segments 校验…` |
| papers 创建/改题重算 totalScore | `papers:创建重算 totalScore(验收项)…`、`papers:改题/调分重算 totalScore(验收项)…` |
| 被 assignment 引用的 paper 禁改 4302 | `验收:已被 assignment 引用的 paper 禁改 → 4302` |
| target courseId/studentIds、correction 不计分 | `assignments:整班发布…`、`assignments:定向发布(studentIds),correction 不计分…` |
| progress 对账 | `progress:totalStudents/submitted/主观题复核进度逐项对账` |
| resources 被引用禁删 4303 + usedByLessons 反查 | `resources:usedByLessons 反查;被引用禁删 → 4303;解除引用后软删成功(验收项)` |
| 跨租户 404(宪法 §7,course/lesson/segments/paper/assignment/resource 全覆盖) | 各用例内的 seedTeacher/teacherA 双向 404 断言 |
| 响应结构与 openapi 逐字段一致 | 全部用例:`@jingyun/contracts` 类型断言 + exactKeys(Course/Lesson/Segment/Paper/Assignment/Resource/Progress) |

测试夹具:`test/fixtures/a4.fixtures.ts` 自建专属机构(手机号 **1393** 开头)+ 课程/讲次/题目,afterAll 逆依赖全量清理,seed 数据只读;套件可重复执行(连跑多次全绿)。

---

# A5 交付 · 作答/自动批改/复核/错题/掌握度

负责目录:`src/attempt/`、`src/grading/`、`src/wrongbook/`、`src/mastery/` + `test/a5.e2e-spec.ts`、`test/fixtures/a5.fixtures.ts`;`app.module.ts` 仅追加四个模块的 import 与挂载。新增依赖:`bullmq`(异步任务队列,设计文档既定技术栈)。

## 实现概览

| 要求 | 落点 |
|---|---|
| /student/assignments(复用 A4 `AssignmentService.listForStudent`,禁止重写 target 解析) | `src/attempt/attempt.controller.ts`(仅控制器,逻辑全在 A4 服务) |
| 开始作答幂等(in_progress 直接返回=断点续答;否则 attempt_no+1 新开) | `src/attempt/attempt.service.ts#start` |
| 单题提交:single/multi 即时判分;blank 归一化(去空格+全角转半角)比对 | `attempt.service.ts#submitAnswer / normalizeBlank`(multi 乱序判对;判错才下发 correctAnswer+解析) |
| solution 存 photoOssKey/text → 投递 BullMQ pre_grading | `attempt.service.ts` → `src/grading/pre-grading.queue.ts` |
| 交卷汇总客观分;卷面无主观题 → 自动走 finalize 流水线 | `attempt.service.ts#submit` → `GradingService.finalizeAttempt` |
| AI 预批(AiGateway stub,worker 并发 5) | `src/grading/ai/`、`grading.service.ts#processPreGrade` |
| 教师复核:pending(按作业聚合)/answers/:id(原稿签名URL+AI预批+rubric)/review/adopt-ai/finalize | `src/grading/grading.service.ts`、`grading.controller.ts` |
| finalize:final_score→answers.score、attempt 出分(graded)→ 错题入账 → 投递 mastery 重算 | `grading.service.ts#finalizeAssignment / settleAttempt` |
| 错题入账 / wrong-book 列表 / redo / redo-all(paper+assignment,scoreCounted=false) | `src/wrongbook/wrongbook.service.ts`(assignment 经 A4 `AssignmentService.create` 复用) |
| 掌握度重算(BullMQ 任务,口径=seed business 阶段) | `src/mastery/mastery.service.ts`、`mastery.queue.ts` |
| 业务错误码(A3/A4 模式,HTTP 409 + code) | `src/grading/business.exception.ts`:**4501** finalize 时仍有未复核主观题(detail=pendingAnswerIds)· **4502** attempt 状态冲突(交卷后作答/重复交卷)· **4503** 错题不可重做(已 cleared/无 open 错题) |

## AiGateway stub:接口形状与 A7 接线说明

- 接口(`src/grading/ai/ai-gateway.ts`,形状按设计文档 §8.2 预批契约):
  ```ts
  interface AiGateway {
    preGrade(
      input: { ocrText: string; referenceAnswer: string; rubric: RubricStep[] },
      ctx: { orgId: number; feature: 'pre_grading' },
    ): Promise<{ aiScore: number; steps: { step; ok; comment? }[]; errorTags: string[] }>;
  }   // aiScore/steps/errorTags 即文档的 ai_score/steps[]/error_tags[](驼峰镜像)
  ```
- DI token `AI_GATEWAY`,A5 时在 `GradingModule` 绑定 `StubAiGateway`;**A7 接线 = 只替换该 Provider 绑定**(现绑 `LlmPreGradeGateway`,stub 文件已于 2026-08-31 删除,规则活在 mock provider),调用方零改动。ai_calls 计量、额度与限流由 A7 网关内部完成(A5 阶段 stub 不产生计量)。
- stub 规则(确定性,零外部依赖):rubric 第 1 步恒 ok;其余步骤 OCR 文本含 `√{step}` 标记才 ok;aiScore=Σ(ok 步骤分),errorTags=未通过步骤 desc。拍照作答无 OCR 能力,worker 以 `[photo:{ossKey}]` 占位 → 仅得第 1 步分。A7 落地后该占位由真实 OCR/手写识别输出替换。
- 宪法 §4:本卡未 import 任何 LLM SDK;`grading/answers/:id` 的 photoUrl 为短时效(10min)HMAC 签名 URL(base=UPLOAD_PUBLIC_BASE,生产切 OSS 时由 storage 适配器换真实签名,字段形状不变)。

## 掌握度算法口径(与 prisma/seed.ts business 阶段对齐)

- 维度:学生 × 题目 tags(question_tags → kp_nodes,知识点/能力/策略三维通用)。
- 样本:该生**已完成 attempt(submitted/graded)**中 `is_correct` 非空的作答 = 客观题(single/multi/blank;主观题 is_correct 恒 NULL 不入样本);**含 redo/correction**(score_counted 只影响成绩,不影响掌握度)。
- `mastery = round(100 × 正确数 / 样本数)`,`sampleCount = 样本数`;按学生全量重算后 upsert mastery_snapshots(幂等)。
- 触发:finalize 出分(含交卷自动出分)→ 投递 `mastery` 队列任务,worker 在 runAsUser 租户上下文内执行。

## BullMQ 队列说明

- 队列键前缀 `a5:`(共享 Redis 纪律;BullMQ 队列名禁止含冒号 → 用 `prefix: 'a5'` 实现,实际键 `a5:pre_grading:*`、`a5:mastery:*`)。
- pre_grading 并发 5(设计文档 §8.1);removeOnComplete,失败重试 1 次;worker 随应用启停(onModuleDestroy 关闭),e2e afterAll 清理队列键。

## 口径约定(契约未明说处)

- 交卷后再次 POST /student/attempts 会新开 attempt(attempt_no+1)—— wrong_redo「做对 2 次」即同一 assignment 两次 attempt;in_progress 永远直接返回。
- 自动出分仅当卷面**无 solution 题**(如错题重做卷);含主观题的卷一律走教师 finalize(复核未完 → 4501)。
- 主观题对错口径(错题入账用):final_score < 卷面满分 = 错;拿满分 = 对。客观题用 is_correct。再错:wrong_count+1、re-open 并重置 correct_redo_count;redo 类(wrong_redo/correction)答对:correct_redo_count+1,达 2 → cleared。
- redo 卷分值沿用来源卷面分(source_answer → 原 paper_questions.score,缺省 5);redo paper 创建即 published(同 A4 口径)。
- /grading/pending 仅统计 status=submitted 的 attempt(graded=已出分不再待复核);aiAvgScore=该作业待复核且已有 AI 分的均分,无则 null。

## 验收项 ↔ 测试映射(npm test 102 用例全绿 = A1 18 + A2 25 + A3 17 + A4 19 + A5 23,test/a5.e2e-spec.ts)

| 任务卡验收项 | 测试 |
|---|---|
| 学生开始(幂等/断点续答) | `验收:开始作答幂等 —— 再次 POST 返回同一 in_progress attempt(断点续答)` |
| 逐题:single/multi 即时判分 | `single 答对…`、`multi 答错:isCorrect=false,下发 correctAnswer 与解析` |
| blank 归一化(去空格、全角转半角) | `验收:blank 归一化 —— 全角字符 + 空格,去空格全角转半角后判对` |
| solution 存 photoOssKey + 投递 pre_grading | `验收:solution 存 photoOssKey → judged=false 投递预批;断点快照回读已答 4 题` |
| 交卷汇总分 | `交卷:objectiveScore 汇总=10,score 待出分;重复交卷 → 4502` |
| AI stub 预批(BullMQ 真实执行,等待队列完成) | `验收:AI stub 预批 —— BullMQ 真实执行,grading_records 写入 aiScore/steps/errorTags` |
| 教师复核(pending/详情/review/adopt-ai) | `/grading/pending…`、`/grading/answers/:id…`、`review:超满分 → 400…`、`adopt-ai:s2 文本作答含 √ 标记 → AI 满分,采纳后 finalize…` |
| finalize 出分(写 final_score) | `验收:finalize 出分 —— attempt graded,score=10+8,主观题 score 回写`(复核未完 → `finalize 在复核完成前被拒 → 4501`) |
| 错题生成(错→upsert wrong_book) | `验收:错题入账 —— q2(客观错)+ q4(主观未满分),q4 错因取 AI 预批` |
| 重做对 2 次 → cleared | `单题重做…correct_redo_count=1` + `验收:再做对一次 → cleared…` |
| wrong_redo/redo-all 生成 paper+assignment(不计分) | `单题重做:生成 wrong_redo assignment(不计分)…`、`redo-all:仅 q4 仍 open → 生成 1 题重练卷;已 cleared 错题再 redo → 4503` |
| 掌握度数值 = 手算值(测试内按规则独立重算逐节点比对) | `验收:掌握度 —— mastery 任务完成,数值=独立手算(N1/N2 各 50,样本 2)` + redo 后 75/样本4(`computeExpectedMastery` 独立实现对账) |
| 订正成绩不改变原 attempt 分数 | `验收:再做对一次 → cleared;订正成绩不改变原 attempt 分数…`(redo/他人 finalize 后原 attempt 仍 18 分) |
| 跨租户 404(宪法 §7,attempt/grading/wrong-book/assignment 全覆盖,含同租户他人 attempt) | `跨租户互查 → 404(宪法 §7)` |
| 角色门禁 / 形状校验 | `角色门禁…403`、`response 形状与题型不符 → 400;非本卷题目 → 404` |

测试夹具:`test/fixtures/a5.fixtures.ts` 自建两机构(手机号 **1394** 开头,机构B 专用于跨租户),afterAll 先停 worker 再逆依赖清理并删除 `a5:*` 队列键;seed 数据只读;套件可重复执行(连跑两次全绿)。

---

# A6 交付 · 课堂实时(WebSocket /classroom)

负责目录:`src/classroom/` + `test/a6.e2e-spec.ts`、`test/fixtures/a6.fixtures.ts`;`app.module.ts` 仅追加 ClassroomModule 的 import 与挂载。新增依赖:`@nestjs/websockets`、`@nestjs/platform-socket.io`、`socket.io`、`@socket.io/redis-adapter`(dev:`socket.io-client`)。
**测试先行(任务卡强制)**:commit `76dfb1d` 先提交 15 个协议层测试(全红,14 failed/无 /classroom 命名空间),commit `9c26709` 再提交实现(全绿)。

## 实现概览

| 要求(设计文档第 7 章) | 落点 |
|---|---|
| 命名空间 /classroom,握手 JWT + 本课成员校验(7.2) | `classroom.gateway.ts`(握手中间件验 JWT;成员校验在 class:join——学生=active 选课、教师=本课授课教师,跨租户经租户注入天然 404) |
| 房间 session:{id} / session:{id}:teacher;心跳 ping 25s;redis adapter(MVP 单实例先接上) | `classroom.gateway.ts`(adapter 用 REDIS 客户端 duplicate 的 pub/sub,挂接失败自动降级内存 adapter) |
| 事件协议 7.3 = ws-protocol.ts 逐字 | `classroom.service.ts`(C2S 六事件 + S2C/S2T 全部事件名与负载形状照搬契约类型) |
| Redis 结构 7.4(meta HASH / stu HASH / events STREAM / stuck ZSET) | `redis-keys.ts`(键形状照文档,统一 `a6:` 业务前缀,见下) |
| 事件经 Stream 消费者批量落 session_events;participants 30s 回写 | `classroom.service.ts#consumeSessionEvents / writebackSession`(周期可注入:`CLS_CONSUMER_INTERVAL_MS` 默认 1000、`CLS_WRITEBACK_INTERVAL_MS` 默认 30000;e2e 注入 300/400ms) |
| 心跳驱动 stuck 检测(超 mode.stuckAlertMin 进 ZSET + monitor:alert) | `#heartbeat`(ZADD NX 去重告警,score=开始停留时间;idleSec 回落 → ZREM + state 复位) |
| monitor:roster 5s 节流 | `#markDirty / #emitRoster`(trailing-edge 合帧:窗口内任意次状态变化合并为一帧,内容为发送时刻全班最新) |
| 状态机 scheduled→live→paused⇄live→ended(7.6) | `#join / #control / #transition`(DB updateMany 条件更新保证转移合法且只发生一次;scheduled→live 限 ≥提前 10min) |
| ended 结算:参与者归档 + 课后作业自动发布(调 A4) | `#settle`(最终回写+leaveAt → lesson finished → homework 环节挂的卷经 **A4 AssignmentService.create** 整班发布,幂等跳过已存在;最后 drain 事件流并清本会话 Redis 键) |
| Redis flush 后从 PG 重建(恢复函数) | `#rebuildHotState`(见下「恢复函数」) |
| 随堂作答判分 | **复用 A5 AttemptService**(见下「与 A5 作答通道的取舍」) |

## Redis 键形状(7.4,统一 `a6:` 前缀,可经 `CLS_REDIS_PREFIX` 覆盖)

```
a6:cls:{sid}:meta           HASH   org_id/lesson_id/course_id/teacher_id/lesson_title/status/
                                   started_at/paused_at/paused_total_sec/current_segment/
                                   mode(JSON,契约 camelCase)/segments(JSON)
a6:cls:{sid}:stu:{uid}      HASH   segment, q_index, correct, wrong, state, last_heartbeat,
                                   ai_ask_count(文档字段)+ answered/name/online/idle_sec/
                                   wrong_qids(JSON)/ai_chat_tail(JSON,最近10条)
a6:cls:{sid}:events         STREAM type/student_id/payload/ts(消费者批量落 session_events)
a6:cls:{sid}:events_cursor  STRING 消费游标(最后已落库的 stream id)
a6:cls:{sid}:stuck          ZSET   member=uid score=开始停留时间(秒)
```
共享 Redis 纪律:清理一律按前缀 SCAN+DEL(结算/teardown),禁止 FLUSHALL/FLUSHDB。
mode 归一化:DB JSON 接受 snake/camel 两种写法(schema 注释为 snake),下发一律契约 camelCase;
stuckAlertMin 缺省回退 practice 环节 config.stuck_alert_min。

## 恢复函数(rebuildHotState:Redis 故障/flush → 从 PG 最近快照重建)

- 触发:任何 join/heartbeat 发现 meta 缺失即自动重建(`ensureHotState`),前端无感。
- meta ← class_sessions + lesson(title/segments/mode);current_segment ← 参与者快照最大环节(类级环节未单独落 PG,≤30s 回退可接受,7.4)。
- stu HASH ← session_participants 周期回写的 progress 快照(segment/current_question/ai_ask_count)
  + **answers 按 PG 重算计数与 wrong_qids(作答本体走 A5 落 answers 表,因此已答与判定零丢失)**
  + AI 对话尾部 ← session_events(type=ai_ask)重放最近 5 次问答。
- 验收测试仅 SCAN+DEL `a6:cls:{sid}:*` 模拟故障,重建后 snapshot 已答/判定/当前题/对话尾部齐全。

## 与 A5 作答通道的取舍(class:answer)

- 采用**全量复用**而非「只落事件 + REST 为主」:class:answer 定位 lesson 的 in_class assignment(含该题的卷)
  → `AttemptService.start`(幂等,断点续答)→ `AttemptService.submitAnswer`(判分/解析回传/PG 落库口径与 REST 完全一致,
  契约「等价 REST,二选一通道」自然成立);AnswerResult 由 SubmitAnswerResult 映射 + 模板 narration。
- A5 的 AttemptModule 未 export AttemptService → 本模块以同一类自行 provide(依赖 AssignmentService/GradingService/
  PreGradingQueueService 均由 A4/A5 模块正常导出),**零改动 A1–A5 代码、零重写判分口径**。
- 前提:随堂练习的 in_class assignment 课前已发布(本卡不造发布接口,fixtures 直接落库;课后作业的自动发布走 A4 接口)。

## 口径约定(契约未明说处)

- `me.wrongBookAdded` = 本堂答错(isCorrect=false)的 questionId(将由 A5 结算入错题本;课堂内 attempt 未 finalize,错题本尚无记录)。
- `class:ai_ask` 回复为引导式模板(宪法 §4 业务模块不接 LLM;A7 AiGateway 落地后替换文案来源,事件形状不变)。
- 教师 join 的 snapshot.me 为空骨架(契约 join ack 统一为 ClassSnapshot)。
- 事件处理器用原生 socket.on 注册(非 @SubscribeMessage):A1 全局 APP_GUARD/APP_INTERCEPTOR 同样作用于 WS 处理器,
  会把 ack 包成 {code,message,data} 破坏契约形状且 JwtAuthGuard 读不到 WS 握手;A1 禁改,故网关内自管
  鉴权/租户上下文(runAsUser,机制对齐 ContextMiddleware)/异常通道(emit 'exception')。
- 业务异常一律 emit `exception` {status,message}(对齐 Nest WsException 行为);join 被拒时 ack 不回包。

## 契约变更申请(待人工决策,未自行改契约)

ws-protocol.ts 只定义了 S→C `class:control`,**教师下发控制的 C→S 事件缺失**(设计文档 7.3 注明"教师/系统下发",
但 C2SEvents 无对应条目)。本实现按最小侵入处理:服务端接收教师 socket 发来的同名事件 `class:control`,
负载复用契约 `ClassControl` 类型,服务端校验「仅本课教师」;下行广播严格按 S2CEvents。
建议契约补充:`C2SEvents['class:control']: (p: ClassControl) => void`(仅教师,服务端鉴权)。影响任务:B 端教师课堂页、A6。

## 验收项 ↔ 测试映射(npm test 117 用例全绿 = A1 18 + A2 25 + A3 17 + A4 19 + A5 23 + A6 15,test/a6.e2e-spec.ts)

| 验收项 | 测试 |
|---|---|
| join 返回完整 ClassSnapshot(契约逐字段)+ scheduled→live | `验收:class:join 返回完整 ClassSnapshot(契约逐字段)+ scheduled→live + class:state` |
| 7.5 原文:重连 join → snapshot 含已答题与判定/当前题/AI 对话尾部 | `验收(7.5 原文):断线重连 join → snapshot 含已答题与判定/当前题/AI 对话尾部` |
| 心跳驱动 stuck:超 mode.stuckAlertMin 进 ZSET + 教师房间 monitor:alert | `验收:心跳驱动 stuck 检测 —— 超 stuckAlertMin 进 ZSET + monitor:alert,恢复后移出` |
| 20 模拟客户端并发心跳下 roster 节流(5s 窗口 ≤1 次,内容为全班最新) | `验收:20 客户端并发心跳 → monitor:roster 5s 节流(窗口内 ≤1 次)且内容为全班最新`(20 连接 ×500ms 心跳 12s,断言相邻广播间隔 ≥5s、帧数 2–4、末帧 20 人全在线且心跳数据已生效) |
| class:control 广播 + 状态机 | `状态机:pause⇄resume 广播 class:control;非法切换/学生越权被拒;force_segment` |
| Redis 清空(仅本套件键)重建后 snapshot 不丢已答 | `验收:participants 周期回写 → Redis flush(仅本套件键)→ 从 PG 重建,snapshot 不丢已答` |
| ended 结算:参与者归档 + 课后作业自动发布(A4 接口) | `验收:ended 结算 —— 参与者归档 + 课后作业自动发布(A4 接口)+ 幂等 + 再 join 拒绝` |
| 事件经 Stream 消费者批量落 session_events | `事件经 Stream 消费者批量落 session_events(join/segment/answer/ai_ask/hand_up/stuck)` |
| class:answer 复用 A5(对/错/解析回传/PG 落库) | `验收:class:answer 复用 A5 判分 —— 对/错判定、解析回传、PG 落库、narration` |
| 握手鉴权 / 本课成员校验 / 跨租户 404(宪法 §7) | `握手:无效 JWT → connect_error 拒绝连接`、`join 门禁:未选课学生 / 他租户教师 → 拒绝(本课成员校验,宪法 §7)` |
| 其余协议事件 | `教师 join → monitor:roster`、`class:segment`、`class:ai_ask → class:ai_chunk 流式`、`class:hand_up → monitor:alert(hand_up)` |

测试夹具:`test/fixtures/a6.fixtures.ts` 自建两机构(手机号 **1395** 开头;20 名选课学生 + 1 名未选课 + 机构B 教师),
afterAll 断开全部 socket、按前缀清 `a6:cls:*`、逆依赖清库;seed 数据只读;套件可重复执行(全套件连跑 12 次全绿)。
e2e 用 `app.listen(0)` 临时端口,socket.io-client 仅 websocket 传输。

---

# A8 交付 · 学情聚合(/analytics/*)与 AI 账单边界结论

负责目录:`src/analytics/` + `test/a8.e2e-spec.ts`、`test/fixtures/a8.fixtures.ts`;`app.module.ts` 仅追加 AnalyticsModule 的 import 与挂载。无新增依赖、无 Redis 键(本任务最终不含异步任务,见下)。

## 实现概览

| 要求(任务卡 A8) | 落点 |
|---|---|
| 课程掌握热力(active 选课学生聚合 mastery_snapshots,**只取 curriculum 维度**) | `analytics.service.ts#courseMastery`(节点过滤 `node.graph.graphType=curriculum_knowledge`;avgMastery=round(均值),studentCount=该节点有快照的学生数,按 nodeId 升序) |
| 重点关注(任一 curriculum 节点 mastery<60 或 7 日未活跃,reason 文案化) | `analytics.service.ts#courseAttention` |
| 单生 30 天报告(mastery 全维度 + wrongOpenCount + attempts30d) | `analytics.service.ts#studentReport`(mastery 口径与 A2 学生档案一致:全部快照 + graphType,nodeId 升序) |
| POST /analytics/courses/:id/ai-report(异步任务) | **openapi 无此端点 → 按任务卡“不在则不做”不实现**(/analytics/* 契约仅 3 个 GET);若后续契约补充,挂回本模块并接 A7 LLM 开关即可 |
| ai-usage summary/daily/breakdown | **不动 A2**,边界结论见下 |

## ai-usage 边界结论(发包方裁定:先对照,满足则不动)

逐条对照 `src/admin/insights.service.ts` 与 openapi /admin/ai-usage/* + 任务卡:

- summary:按 ai_calls 本月(UTC)聚合 totalTokens=Σ(tokensIn+tokensOut)、totalCost,monthlyLimit 取 ai_quotas 当期,usedPercent、avgCostPerLesson(去重 lessonId)→ **与 AiUsageSummary 契约逐字段一致**;
- daily:days 参数(默认 14、≤31,DTO 校验)零填充逐日曲线 → 与契约一致;
- breakdown:按 feature 分组、label 文案化、percent 按 cost 占比 → 与 AiUsageBreakdown 契约一致;
- 门禁 [admin]、与 seed 8 条 ai_calls 对账的 e2e 已在 admin.e2e-spec 通过(13480 tokens / ¥0.18)。

**结论:A2 实现完整且对账通过,无缺口 → 未改 `src/admin/` 任何代码,analytics 模块亦不重复实现(避免双口径)。** 任务卡“与 A2 的占位实现对接替换”一句已过时,无需契约变更。

## 重点关注规则口径(契约未明说处,文案确定性可测)

- 候选 = 该课程 status=active 的选课学生(quit / 未选课不入);
- 规则一:任一 **curriculum** 节点 mastery<60(能力/策略维度不触发);
- 规则二:近 7 日未活跃。**活跃 = 近 7 日(UTC 日对齐窗口)内有任一 attempt 开始或交卷**;
- reason 文案:单节点 → `「节点名」掌握度 {m},低于 60`;多节点 → `「最低分节点名」等 {n} 个知识点掌握度低于 60(最低 {m})`;未活跃 → `近 7 日未活跃`;两类原因以 `;` 叠加;列表按 studentId 升序;
- `attempts30d` = 近 30 天(UTC 日对齐)内开始的 attempts 总数(不限状态);
- 空数据(无学生 / 无快照 / 无关注对象)一律返回 `[]`;课程/学生不存在、跨租户、以非 student id 查报告 → 404。

## 验收项 ↔ 测试映射(npm test 125 用例全绿 = A1 18 + A2 25 + A3 17 + A4 19 + A5 23 + A6 15 + A8 8,test/a8.e2e-spec.ts)

| 验收项 | 测试 |
|---|---|
| 聚合数字 = seed+测试数据手算(测试内独立重算对账,模式同 A5 computeExpectedMastery) | `验收:课程热力 = 手算账本(N1 avg70/3人,N2 avg45/1人)…`(夹具手算 + raw 独立重算双对账)、`验收:seed 课程「初二数学提高班」热力/关注/学生报告 → 与测试内独立重算逐项一致` |
| 只取 curriculum 维度 | 热力用例断言 ability 节点(M1)不出现;关注用例断言 M1=30 不触发规则 |
| 重点关注规则 + reason 文案化 | `验收:重点关注 —— s1(curriculum 节点<60)、s2(<60 且 7 日未活跃,双原因叠加),s5 不入列…` |
| 单生 30 天报告 | `验收:单生 30 天报告 —— mastery 全维度 3 条 + wrongOpenCount=2 + attempts30d=1(40 天前的不计)` |
| 空数据课程返回空数组而非报错 | `验收:空数据课程 → mastery/attention 均返回空数组而非报错` |
| 跨租户 404(宪法 §7) | `跨租户互查 → 404…双向全覆盖` |
| 角色门禁(openapi 标注:热力/关注 [teacher],报告 [teacher/admin]) | `角色门禁:student 全部 403;admin 调课程热力/关注 → 403;无 token → 401` + 报告用例内 admin 200 断言 |
| 响应结构与 openapi 逐字段一致 | 全部用例 exactKeys(热力/关注/报告/MasteryItem) |

测试夹具:`test/fixtures/a8.fixtures.ts` 自建两机构(手机号 **1397** 开头),直插快照/作答/错题构成手算账本,afterAll 逆依赖全量清理;seed 数据只读对账;套件可重复执行(全套件连跑两次全绿)。

## 已知环境风险(非本任务代码问题,报备)

多工作区并行开发时共享 Redis 会导致 **A5 BullMQ 队列跨库串扰**:各 worktree 的 worker 监听同名队列 `a5:pre_grading`/`a5:mastery`(host:port 相同即同队列),任务会被他库 worker 抢走执行,表现为 a5 套件 waitFor 超时。本地验证时给本工作区配独立 Redis(`.env` 的 REDIS_URL 指向专属实例)即可规避;集成(串行)环境不受影响。若需根治,建议仲裁后在 A5 的 `queue.util.ts` 支持按环境变量覆盖 BullMQ prefix(本任务未越界改动)。

---

# A7 交付:AI 网关(供应商抽象 + 计量 + 四能力)

## 范围与落点(负责目录 src/ai/)

| 要求 | 落点 |
|---|---|
| LlmGateway 接口(§8.1 原文形状:chat → AsyncIterable<Chunk>) | `src/ai/llm/types.ts`、`src/ai/llm/llm-gateway.service.ts` |
| 路由表 feature→{provider,model,fallback} + 单价表 | `src/ai/config/ai-routes.default.json` + `src/ai/llm/route-table.service.ts` |
| mock provider(确定性,验收用) | `src/ai/llm/providers/mock.provider.ts` |
| 真实 provider 适配器(OpenAI 兼容,原生 fetch,不写死厂商) | `src/ai/llm/providers/openai-compatible.provider.ts` |
| 计量:ai_calls 全归因 + Redis INCR 当月成本 + over_policy + alert 审计 | `llm-gateway.service.ts`(meter/enforceQuota/alertOnce) |
| /ai/qa SSE + 引导模式(配置提示词 + 输出审查)+ 限流 6 次/分 | `src/ai/features/qa.service.ts`、`src/ai/ai.controller.ts` |
| 预批:消费 A5 BullMQ + OCR 接口(local stub)+ JSON Schema 严格校验 | `src/ai/features/pre-grading.gateway.ts`、`src/ai/ocr/ocr.service.ts`、`src/ai/features/json-schema.ts` |
| 伴学旁白 / 学情诊断:模板 MVP + LLM 开关 | `src/ai/features/companion.service.ts`、`diagnosis.service.ts` |
| /ai/health(admin):当前路由 + 供应商可用性 | `ai.controller.ts#health` |

跨目录改动(任务卡明示允许的接线,各一处):`app.module.ts` 挂 `AiModule`;`grading.module.ts` 的
`AI_GATEWAY` 绑定 `{ useExisting: LlmPreGradeGateway }`;`.env.example` 追加 LLM_* 变量;
`test/jest-e2e.config.cjs` 的 globalTeardown 换成 `a7.redis-teardown.cjs`(内部先调 A5 的清理,再清 `a7:ai:*`)。

## 路由表选型与热更新机制

- **选型:config 文件默认值 + Redis 覆盖键(任务卡允许 config;无专表不动 schema)。**
  默认表在 `src/ai/config/ai-routes.default.json`(routes + pricing 单价表,元/1k token)。
- **热更新:`SET a7:ai:routes '<部分覆盖 JSON>'` 即时生效、`DEL` 即回滚**——
  RouteTableService 每次 resolve 时读 Redis 并与默认表逐 feature/model 合并,无进程内缓存,
  切路由/换模型/调价**不重启生效**(e2e 已验)。覆盖 JSON 形状同默认表,可只给改动项,如
  `{"routes":{"qa":{"provider":"openai_compatible","model":"env"}}}`。非法 JSON 安全回落默认表。
- 费用 = tokensIn/1000×inPer1k + tokensOut/1000×outPer1k(round4),单价缺省落 `pricing.default`。
- mock 的 token 口径:tokensIn=全部消息字符数、tokensOut=回复字符数 → 计费完全可手算。

## 计量与成本护栏(§8.1/§8.3)

- 每次调用写 `ai_calls`:feature/user/session/course/lesson/provider/model/tokens/cost/latency/status。
  归因按能力可得信息填:QA 带 userId(给 attemptId 时富化 lessonId/courseId);预批经 A5 的
  `PreGradeContext`(A5 契约,禁改)仅有 orgId;伴学由 classroom 接线时传 sessionId。org_id 由
  PrismaService 租户注入自动填充。计量失败只记日志不影响业务回复。
- Redis `INCRBYFLOAT a7:ai:cost:{orgId}:{yyyy-MM}` 为额度执行的实时数据源;请求前预检:
  达 `ai_quotas.monthly_limit` 后按 `over_policy` 关能力(`disable_qa` 默认:**关答疑、保课堂伴学/预批**;
  另支持 disable_all/none),被关能力返回业务码 **4504**(HTTP 409)。未配额度 = 不限。
- 达 `alert_threshold`(%)写一条 `audit_logs`(action=`ai.quota.alert`,顶替系统通知),
  Redis SETNX 保证每 org 每月仅一条。
- 上下文裁剪:QA 只带当前题 + 最近 6 条对话(Redis `a7:ai:qa:tail:*`);旁白默认模板零成本。
- (§8.3 的 (question_id,hint_level) 提示语缓存不在任务卡验收内,未实现,见遗留。)

## /ai/qa:SSE 与引导模式

- 限流:每生 **6 次/分**(Redis 固定窗口),第 7 次 → 业务码 **4505**(HTTP 429)。
  [2026-08-22 audit-fix-server · C1] 原为 4501,与 A5 `/grading/*` 的 `ERR_GRADING_PENDING`
  双占。契约里 `code` 是**全局**业务码,前端可以按 code 而非按接口分支,双占迟早误判,
  故迁到本号段内未占用的 4505,并建立单一注册表 `src/common/biz-codes.ts`(见「错误码注册表」)。
- 引导模式 = org.settings.ai.qaGuideOnly(默认开):系统提示词 `src/ai/config/qa-guided-prompt.md`
  + 输出审查 `qa-review.json`(正则模式集 + 重写话术)——检出最终答案模式整段拦截重写,
  **策略全在配置文件,不写死代码**。审查需全文 → 服务端攒齐上游输出统一审查后再按 SSE 分块下发
  (对客户端仍是流式;计量按上游真实输出 token,不因重写少记)。
- SSE 形状按 openapi:`event: delta` `data: {"text"}` …… `event: done` `data: {"requestId"}`;
  controller 自管响应(@Res),错误体与全局过滤器同形({code,message,detail?},业务码保留)。

## 与 A5 队列的对接方式(最小侵入)

**保留 A5 的队列与 worker 全链路不动**(队列 `a5:pre_grading`、prefix a5、并发 5、
worker 在租户上下文调 `GradingService.processPreGrade`),只把 `GradingModule` 中
`AI_GATEWAY` 的 Provider 绑定从 `StubAiGateway` 换成 AiModule(@Global)导出的
`LlmPreGradeGateway`——这正是 A5 README 预留的唯一接线点,消费端/调用方零改动。
`[photo:{ossKey}]` 占位由 OCR 接口(`OCR_SERVICE`,当前 LocalOcrStub)解析;LLM 输出按
JSON Schema(`{ai_score, steps[], error_tags[]}`,§8.2)严格校验后映射回 A5 契约。
mock 预批规则与原 stub 完全一致(第 1 步恒 ok、其余看 `√{step}` 标记),A5 既有 23 个用例分值不变。

## 真实 provider 接 key 步骤(C3 时只填 env)

1. `.env` 填三项:`LLM_API_KEY` / `LLM_BASE_URL`(OpenAI 兼容地址)/ `LLM_MODEL`(默认模型名);
2. 切路由(不重启):`redis-cli SET a7:ai:routes '{"routes":{"qa":{"provider":"openai_compatible","model":"env","fallback":{"provider":"mock","model":"mock-chat-v1"}}}}'`
   (`model:"env"` 表示取 LLM_MODEL;也可写显式模型名;建议配 mock fallback 兜底);
3. `pricing` 按供应商报价补进覆盖键或默认表;`GET /ai/health` 确认 healthy=true。
   适配器用原生 fetch(SSE 解析 + stream_options.include_usage 取 usage,缺失按字符估算),
   全仓库无任何 LLM 供应商 SDK 依赖。当前无真实 key,e2e 只验请求构造,不发真实网络。

## 验收项 ↔ 测试映射(npm test 131 用例全绿 = 既有 117 + A7 14,test/a7.e2e-spec.ts,连跑两次绿)

| 任务卡验收项 | 测试 |
|---|---|
| mock 下计量字段完整且费用=单价×token 可手算 | `验收:mock 下 ai_calls 计量字段完整,费用 = 单价 × token 可手算,Redis 当月成本同步累加` |
| 限流第 7 次返回 4505(原 4501,见 C1 整改) | `验收:限流 6 次/分/学生 —— 第 7 次返回业务码 4505(HTTP 429)` |
| 预批输出 JSON schema 校验通过 | `验收:预批走 A5 BullMQ 链路 → LlmPreGradeGateway(mock)→ grading_records 结构严格符合 Schema`(含校验器负例自证)+ `预批 photo 占位 → OCR 接口(local stub …)` |
| 切路由表不重启生效 | `验收:切路由表不重启生效 —— Redis 覆盖键写入后 /ai/health 与计量即时反映,删除即回滚` |
| 业务模块 grep 不到供应商 SDK import | 静态检查:`grep -rE "openai|anthropic|langchain|…" src/{admin,question,attempt,grading,classroom,…}` 为空;package.json 无 LLM SDK 依赖(适配器原生 fetch) |
| 超额按 over_policy;达 alert_threshold 写 audit_logs | `验收:达 alert_threshold 写一条 audit_logs(仅一次);超额 over_policy=disable_qa 关答疑、保预批` |
| 引导模式(配置提示词 + 输出审查拦截重写) | `引导模式:检出"最终答案"模式 → 拦截并重写为配置文件中的引导话术` + `QA 对话尾部(最近 6 条)…` |
| fallback 路由 | `fallback:主路由供应商故障 → 自动切 fallback,计量记实际命中的 provider/model` |
| 真实 provider 适配器(env 读 key,不写死厂商) | `openai_compatible:env 读 LLM_API_KEY/LLM_BASE_URL/LLM_MODEL,OpenAI 兼容请求构造正确`(无网络) |
| diagnosis/伴学旁白模板 + LLM 开关 | `伴学旁白:模板实现(≤80 字)…计量 feature=class_companion`、`学情诊断:模板摘要含薄弱点与建议…` |
| 门禁/跨租户(宪法 §7) | `上下文与门禁:…跨租户 questionId → 404;teacher → 403;超长 message → 400`、`/ai/health:…student → 403` |

测试夹具:`test/fixtures/a7.fixtures.ts` 自建两机构(手机号 **1396** 开头),afterAll 逆依赖清库
(含 ai_calls/ai_quotas/audit_logs)并按前缀清 `a7:ai:*`;beforeAll 防御性清残留;seed 数据只读。

## 口径约定与边界声明

- AI 配置目录解析:`AI_CONFIG_DIR` env → `<cwd>/src/ai/config` → `__dirname/config`
  (nest build 不拷贝资产文件,生产从 `<cwd>/src/ai/config` 读,源码随仓库分发;提示词类配置进程内缓存,
  改动需重启或换 AI_CONFIG_DIR;**路由表不受此限**,热更新走 Redis)。
- JSON Schema 校验器为内置极简子集实现(`features/json-schema.ts`):package.json 不在 A7 可改范围,
  不引第三方校验库;子集(type/required/properties/additionalProperties/items/minimum)覆盖预批契约足够。
- classroom 的 `class:ai_ask` 仍走 A6 现有模板链路(本卡不改 classroom);
  `CompanionService/DiagnosisService/QaService` 已导出,后续接线只换调用方。
- 遗留:(question_id,hint_level) 提示语缓存(§8.3,非本卡验收);ai_quotas.used_cost 列不回写
  (额度实时执行以 Redis 为准、报表以 ai_calls 聚合为准,避免双账本);限流为固定窗口非滑动窗口。

---

# FIX1 交付 · 学生端只读 5 端点(契约缝隙补漏)

负责目录:`src/student/` + `test/fix1-student.e2e-spec.ts`、`test/fixtures/fix1.fixtures.ts`;
`app.module.ts` 仅追加 StudentMiscModule 的 import 与挂载。响应逐字段以 openapi 为唯一规格。

## 5 端点 ↔ 落点 ↔ 验收映射(npm test 150 用例全绿 = 既有 139 + FIX1 11,连跑两次)

| openapi 端点 [student] | 落点 | 验收测试(test/fix1-student.e2e-spec.ts) |
|---|---|---|
| GET /student/today | `student-misc.service.ts#today` | `验收:today = 夹具手算 ……tasks 三态 progress` + `today:多课程取今日最早讲次……` |
| GET /student/courses | `#myCourses`(口径=A2/A4 课程聚合,逐字段一致) | `验收:courses = 夹具手算……` |
| GET /student/courses/{id}/lessons | `#lessonTimeline` | `验收:讲次时间线 = 夹具手算……` + `讲次时间线门禁……404` |
| GET /student/report | `#report`(mastery 复用 A8 AnalyticsService) | `验收:report = 夹具手算……周窗口` |
| GET /student/resources/{id}/view | `#resourceViewUrl` + `resource-view.service.ts` | `验收:resources/view —— 签名 URL(一次性 token)……` + 门禁用例 |
| (seed 对账,全部读端点) | — | `验收:seed 学生四个读端点 → 与测试内独立重算逐字段一致` |
| (宪法 §7 / 角色门禁) | — | `跨租户互查 → 404……` + `角色门禁:teacher/admin → 403;无 token → 401` |

## 复用与口径(契约未明说处;来源在代码注释逐处标注)

- 作业可见性(target 解析)唯一口径 = A4 `AssignmentService.listForStudent`(已 export,直接复用);
  mastery / wrongOpenCount 复用 A8 `AnalyticsService.studentReport`(已 export)。
  CourseModule/LessonService 未 export(纪律:不改他人模块)→ 课程聚合与 Lesson 映射在本模块内
  按 README A2/A4 同口径实现。
- `today.todayLesson`:本 UTC 日窗口内 scheduledStart 最早且起止齐全的讲次(无 → null);
  `canEnterAt = startAt - 10min`(对齐 A6"scheduled→live 限 ≥提前 10min");`sessionId` = 该讲次
  最新未结束(≠ended)session,无 → null。`tasks` = 全部对我可见作业(与 B5 mock 口径一致),
  progress 取最新 attempt:无 → `not_started`,有 → 已答题数 + attempt.status。
- `lessons[].myHomework`:该讲次最新一条可见 homework;score = 我最新 attempt 总分(出分前 null);
  wrongCount 按 A5 错题口径(客观 isCorrect=false;主观已出分且 score<卷面满分);无 attempt → 0。
- `report.weekStats`:近 7 日 UTC 日对齐窗口(同 A2 weekStudySec)—— answeredCount=窗口内 answers 数,
  correctRate=客观题正确占比(0-1,round2,无样本 null),studySec=attempts.duration_sec 求和。
- `/student/courses/{id}/lessons` 与 `/student/resources/{id}/view`:课程未选(含 quit)/课件未被
  "我 active 选课课程"的讲次环节引用 → 404(同租户越权与跨租户同形,宪法 §7)。

## resources/view 的签名 URL 机制(与 A3 storage 适配器对称)

- A3 local 驱动没有 GET 下载端点(A5 报告提过此缺口),且 UploadModule 未 export STORAGE_ADAPTER
  → 下载侧在本模块 `resource-view.service.ts` 按 A3 同口径补齐,形状与 sts 上传端点完全对称:
  - 签发:`GET /student/resources/{id}/view` → 一次性 token(Redis `view:token:{token}`,TTL 600s,
    同 A5 手写原稿 10 分钟口径)→ `{url, expiresAt}`,url = `{UPLOAD_PUBLIC_BASE}/api/v1/student/resources/local/{token}`;
  - 消费:`GET /student/resources/local/:token`(`@Public`,token 即凭证,GETDEL 原子一次性,
    复用 → 403;文件读取限定 UPLOAD_ROOT 之内防穿越,缺失 → 404)。该端点等价于 OSS 的外部
    回看地址,不属于 openapi 契约(同 A3 的 `PUT /uploads/local/:token` 定位)。
- 环境变量全部复用 A3:`STORAGE_DRIVER=local` / `UPLOAD_ROOT` / `UPLOAD_PUBLIC_BASE`(默认值一致,
  未新增 env);`STORAGE_DRIVER=oss` 时签发即报错占位(同 A3 OssStorageAdapter 策略),
  接入真实 OSS 时仅替换 `presignGet` 实现,响应字段形状不变。

## 边界声明与报备

- 未触碰 packages/contracts、prisma、src 其余模块;`.env.example` 无新增(并行隔离用的
  `BULLMQ_PREFIX` A7 已支持,本地 `.env` 配 `fix1` 即可)。
- **跨任务边界改动报备(非契约文件)**:`test/fixtures/a8.fixtures.ts` 的用户创建由 `Promise.all`
  改为顺序 await —— 并发插入导致 id 分配顺序不确定,s2.id < s1.id 时 A8"重点关注"断言
  (列表契约按 studentId 升序)随机翻车(全量跑已复现);手算账本语义零变化。
- B5 的 msw mock 给 `/student/courses/{id}/lessons` 的条目加了 `resources` 字段(契约变更申请
  B5-1,仲裁中)。本实现严格按当前契约(条目仅 `lesson`+`myHomework`);若 B5-1 获批,
  在 `lessonTimeline` 返回值补该字段即可,联调时注意此差异。
- 测试夹具:1398 号段自建两机构,afterAll 逆依赖全量清理;seed 数据只读对账;套件可重复执行。

---

# IMPL-back 交付 · 插图 anchor / 填空混合判分 / 错题本 subject

负责目录:`src/question/`、`src/attempt/`、`src/grading/`、`src/wrongbook/` + `test/impl-back.e2e-spec.ts`、`test/fixtures/impl-back.fixtures.ts`(手机号 **1399** 段)。在 2026-06-13 已批准的契约(`QuestionFigure.anchor`、`WrongBookItemDto.subject`、填空混合判分行为约定)之上仅做实现,未改 `packages/contracts` 与 `prisma/schema.prisma`;`app.module.ts` 无改动(模块已注册)。

## 1. 题目插图 anchor(方案A,`src/question`)

- `figures[]` 是题目级 Json,create/update 直接持久化(含 `anchor`);读取(GET/详情)原样返回,缺省 `anchor` 由读取端视为题干(向后兼容旧数据,无迁移)。
- DTO:`FigureDto` 新增可选 `anchor:{target,ref?}`(`question.dto.ts` 的 `FigureAnchorDto`);因全局 `ValidationPipe({whitelist:true})` 会剥离未声明字段,故 anchor 必须在 DTO 显式声明才不被吞掉。`target` 取值由 `@IsIn(['stem','option','analysis','reference','rubric'])` 把关(非法 → 400)。
- 服务层校验(`question.service.ts#validateFigures`,create/put 共用):`target=option` → `ref` 必须匹配某选项 `label`;`target=rubric` → `ref` 必须匹配某 rubric `step`(数值以字符串传入);`stem/analysis/reference` 的 ref 可选不校验。校验失败 → 400。

## 2. 填空混合判分(`src/attempt` + `src/grading`,核心)

- **公式填空检测规则**(`src/grading/formula-blank.util.ts`):blank 题的**参考答案**(`questions.answer.texts[]`)任一空含 LaTeX 控制符(反斜杠 `\`,如 `\frac`/`\sqrt`)→ 该题为"公式填空";否则"简单填空"。检测只看题目参考答案,与学生作答无关 → 是题目级属性。
- **粒度(MVP 口径)**:以"整道 answer"为单位 —— 一道填空题多空且混合时,只要任一空含公式即整题走复核,不做逐空拆分判分(简单清晰、可测;前端按整题展示复核态即可)。
- **简单填空**:保持现状,`normalizeBlank`(全角转半角 + 去空白)逐空比对即时判分。
- **公式填空**:与 solution 同管线 —— `submitAnswer` 不即时判分(`answer.isCorrect=null`、`score=null`),交卷后投递 BullMQ `pre_grading`(`AiGateway` stub,填空无 rubric → stub 返回 `aiScore=0/steps=[]/errorTags=[]`,即"管线打通、分由教师给")→ 写 `grading_records` → 进 `/grading/pending`(与 solution 一并按作业聚合,`pendingCount` 含公式填空)→ teacher `review`/`finalize` 出分。`/grading/answers/:id` 把各空作答拼接进 `textResponse` 供教师查看。
- **交卷自动出分门槛**:`attempt.service.ts#submit` 由"卷面是否含 solution"放宽为"卷面是否含需复核题(solution **或** 公式填空)";含则不自动 finalize,等教师复核。`objectiveScore` 仍只汇总 `isCorrect != null` 的即时分(公式填空此时为 null,不计入)。
- **finalize / 错题 / 掌握度**(`grading.service.ts#settleAttempt`、`wrongbook.service.ts#accountAttempt`):统一用每题 `needsReview` 标志(`paperMeta` 携带)区分判定口径 —— 需复核题按复核后的 `final_score < 满分 = 错`;客观题按 `is_correct`。公式填空出分时**回填 `answer.is_correct`**(`final_score >= 满分`),使其与客观题一致地纳入错题流水与**掌握度样本**(mastery 仅采 `is_correct` 非空的作答;solution 仍恒 NULL 不入样本)。公式填空的复核分计入 `subjectiveScore`(走了复核管线),总分 `score = objectiveScore + subjectiveScore` 不变。

## 3. 错题本 subject(`src/wrongbook`)

- `WrongBookService.list` 的题目查询补 `subject`,映射项补 `subject`(源自 `questions.subject`),修好契约新增 `WrongBookItemDto.subject` 导致的 wrongbook 编译错误。
- 报备:`test/a5.e2e-spec.ts` 的 `WRONG_ITEM_KEYS`(exactKeys 断言用)同步补 `'subject'`(否则既有 A5 错题用例会因多出字段红)——属契约新增字段的连带测试更新,wrongbook 语义零变化。

## 验收项 ↔ 测试映射(npm test 166 用例全绿 = 既有 150 + IMPL-back 16,连跑两次绿,`test/impl-back.e2e-spec.ts`)

| 验收项 | 测试 |
|---|---|
| anchor 各位置挂图 → 读取无损 | `anchor:各位置各挂一张图 → 录入并读取逐字段无损(验收项)` |
| 缺省 anchor 向后兼容 | `anchor:缺省(无 anchor)向后兼容 → 存读无损(视为题干)` |
| 非法 target → 400 | `anchor:非法 target → 400` |
| option/rubric ref 不存在 → 400 | `anchor:target=option … → 400`、`anchor:target=rubric … → 400` |
| ① 简单填空即时判 + 归一化(回归) | `① 简单填空即时判分 + 归一化(回归)…` |
| ② 公式填空交卷后 isCorrect=null + 进 pending + 预批写 grading_records | `② 公式填空 / 混合题提交 → judged=false…`、`② 交卷…`、`② 预批…grading_records`、`② 公式填空进入 /grading/pending…` |
| ③ review→finalize→错则入错题本、掌握度更新 | `③ 教师 review → finalize…`、`③ finalize 在…前被拒 → 4501`、`③ + 任务3:错题本入账…`、`③ 掌握度:…N1 = 2/3 = 67` |
| ④ 混合题(一空数字一空公式)整题走复核 | `④ 混合题…整题走复核:isCorrect=null 且已进预批` |
| 任务3:错题本 subject 正确 | `③ + 任务3:错题本入账(公式填空错)且 subject 正确` |

测试夹具:`test/fixtures/impl-back.fixtures.ts` 自建专属机构(手机号 **1399** 开头)+ 小图谱 + 三道填空题(简单/公式/混合);`afterAll` 逆依赖全量清理并删 `${BULLMQ_PREFIX}:pre_grading:*`/`:mastery:*` 队列键(本波次 `.env` 设 `BULLMQ_PREFIX=impl`,Redis 键 `impl:` 前缀,禁 FLUSHALL);seed 数据只读,套件可重复执行。

## 与前端的对接点

- **公式填空响应形状**:`PUT /student/attempts/:id/answers/:qid` 对公式填空(及混合填空)返回 `{judged:false, isCorrect:null, correctAnswer:null, analysisLatex:null}`(与 solution 一致);`AttemptDto.answers[]` 中该题 `isCorrect=null/score=null` 直到教师 finalize;`GradingItemDto.textResponse` 给出各空拼接文本(`' | '` 连接)。前端据 `judged=false` 展示"待批改",勿按即时对错渲染。
- **figures anchor 读写形状**:`QuestionFigure = {ossKey, position, anchor?:{target:'stem'|'option'|'analysis'|'reference'|'rubric', ref?}}`;`option` 的 `ref`=选项 label,`rubric` 的 `ref`=rubric step(字符串);缺省 anchor 按题干渲染。写入即读出,无服务端改写。

## 遗留风险

- 公式检测以"参考答案含反斜杠"为判据:若个别简单填空的参考答案里写了转义反斜杠(非公式语义)会被误判为公式填空而走复核 —— 录题侧约定参考答案 LaTeX 即可,MVP 口径接受该假阳。
- 公式填空分计入 `subjectiveScore`(而非 objectiveScore),仅影响客观/主观分的展示拆分,不影响总分与掌握度;若前端按"填空=客观分"统计需注意此口径。
- stub 预批对无 rubric 的填空恒给 `aiScore=0`,完全依赖教师复核给分;A7 真实网关上线后由 OCR/AI 产出实际预批分,`AI_GATEWAY` Provider 绑定切换即可,本域零改动。

---

# IMPL2-back 交付 · 学生密码登录 / 入班 / 讲次知识点 + 放宽发布

负责目录:`src/auth`、`src/admin`、`src/course`、`src/lesson` 及相关 e2e;`app.module.ts` 无需改动(qr-exchange 仅在 auth 控制器/服务内,已就地移除)。本波次基于已审定的新契约(`/auth/student/login`、`/admin/students/{id}/reset-password`、`/admin/courses/{id}/students` POST/DELETE、`LessonSegmentDto.kpNodeId/kpNodeName`),只写业务实现并修因契约变化导致的编译错误,未改 contracts 与 schema.prisma。

## 实现概览

| 要求 | 落点 |
|---|---|
| `POST /auth/student/login` `{studentNo,password}` 账号密码登录 | `src/auth/auth.service.ts#studentLogin`、`auth.controller.ts`、`auth.dto.ts#StudentLoginDto` |
| `POST /admin/students/{id}/reset-password` → 返回明文临时密码 | `src/admin/students.service.ts#resetPassword`、`admin.controller.ts` |
| 学生创建即生成初始密码并 active | `src/admin/students.service.ts#create` |
| 移除 qr-exchange 路由/控制器;解绑设备端点保留(无绑定恒成功) | `auth.controller.ts`(删 qr-exchange)、`students.service.ts#unbindDevice` |
| `POST/DELETE /admin/courses/{id}/students` 入班/退班 | `src/admin/courses.service.ts#addStudents / removeStudent`、`admin.dto.ts#AddStudentsDto` |
| 讲次环节 kpNodeId 读写 + kpNodeName 只读回填 | `src/lesson/lesson.service.ts#getSegments / replaceSegments`、`lesson.dto.ts#SegmentInputDto` |
| 放宽发布硬规则(自由编排) | `src/lesson/lesson.service.ts#publish / computeChecklist` |

## 学生登录 / 重置密码口径

- **登录定位**:`studentNo` 仅 org 内唯一(schema `@@unique([orgId, studentNo])`),登录请求不带 org → 取全部同号在读学生,用 argon2(兼容 seed 的 scrypt 并静默升级)逐一校验密码定位本人;`status=active` 才放行,机构停用 → 403,密码错/学号不存在 → 401。签发与 `/auth/login` 同形的 `{accessToken,refreshToken,me}`(me.role=student)。审计 `auth.student_login`。
- **重置密码**:`POST /admin/students/{id}/reset-password` 生成 8 位易读明文临时密码(剔除 0/O/1/l/I 等易混字符),写入该生 `passwordHash`(argon2),响应 `{password}`(明文仅此一处返回,供管理员当面/短信告知学生);写 `audit_logs`(action=`admin.student.reset_password`)。**已替换原 login-ticket 实现。**
- **创建学生**:自动生成初始密码并写 `passwordHash`,`status=active`(已无扫码激活流程);创建响应仍是 `StudentDto`(不含密码),管理员可凭 reset-password 取回明文。不再生成 login_ticket、不再发"登录码"短信。
- **设备**:学生登录不再绑设备;`devices/login_tickets` 表保留但不用;`StudentDto.device` 恒 `null`。`DELETE /admin/students/{id}/device` 保留,无绑定时也返回 200(有绑定则清除)。

## 入班 / 退班

- `POST /admin/courses/{id}/students` `{studentIds}`:把这些学生在该课程的 `course_students` 置/建为 `active`,**幂等**(已 active 不重复建、已 quit 复用记录置回 active);跨租户/不存在课程或学生 → 404;返回 `OkVoid`。审计 `admin.course.add_students`。
- `DELETE /admin/courses/{id}/students/{studentId}`:把该选课记录置 `status=quit`(无记录则空操作);返回 `OkVoid`。审计 `admin.course.remove_student`。

## 讲次环节知识点(kpNode)读写

- `GET /lessons/{id}/segments`:join `kp_nodes` 回填 `kpNodeName`(只读展示);未挂知识点 → `kpNodeId=null, kpNodeName=null`。
- `PUT /lessons/{id}/segments`(全量替换):每个 segment 接受 `kpNodeId`(可空),校验该 `kp_node` 同 org 存在(租户注入,跨租户/不存在 → 404);写入忽略请求中的 `kpNodeName`。

## 新发布口径(放宽 — 自由编排)

`POST /lessons/{id}/publish` 不再要求"四类环节必齐"。新硬规则:

1. **至少 1 个环节**;空编排 → `4201`,`detail=['empty']`。
2. **practice/homework 环节若挂了 paper,则该 paper 必须 published**;存在未发布的挂卷 → `4201`,`detail` 含 `'practice'`/`'homework'`(缺失项)。
3. 通过 → `status=ready`。

`prep_checklist` 相应简化为**按实际存在的环节类型标记**(warmup/lecture/summary=该类型环节存在;practice/homework=该类型存在且其中挂了 paper 的环节 paper 均 published,无 paper 不阻塞),仅作展示、不再因缺某类型环节而阻塞发布。`detail` 不再返回"缺某类型环节"项。

## 验收 ↔ 测试(npm test 167 用例全绿,连跑两次)

| 验收项 | 测试 |
|---|---|
| 学生账号密码登录 + 错误密码/未知学号 → 401;停用 → 403 | auth:`管理员重置学生密码 → 返回明文 → 学生账号密码登录成功;错误密码 → 401`、`停用学生 → 账号密码登录被拒(403)` |
| 重置密码返回明文且可登录、写 audit | admin:`重置学生密码:返回明文临时密码,可凭其登录;写 audit_logs` |
| 创建学生 active + 自动初始密码 | admin:`创建学生:结构一致、自动学号、入班、active 且自动生成初始密码` |
| 解绑设备无绑定恒成功 | admin:`解绑设备:无绑定时恒成功(200);有绑定则清除` |
| 入班幂等 / 退班 quit / 跨租户 404 | admin:`入班 / 退班:POST 置 active(幂等),DELETE 置 quit;不存在学生 / 跨租户 → 404` |
| 环节 kpNode 读写 + kpNodeName 回填 + 404 | a4:`segments 知识点标签:写 kpNodeId → GET 回填 kpNodeName(写入忽略 kpNodeName);不存在节点 → 404` |
| 放宽发布:无 homework 也可发布、checklist 按实际标记 | a4:`验收:自由编排 publish —— 无 homework 环节也可发布(放宽规则),prep_checklist 按实际类型标记` |
| 挂未发布 paper → 4201 含 practice;空编排 → 4201 含 empty | a4:`publish:practice 挂的 paper 未 published(draft)→ 4201,detail 含 practice` |

测试夹具:涉及学生登录的既有 e2e 统一改走 `test/fixtures/setup.ts#loginStudentById`(为夹具学生写已知密码+active 后 POST `/auth/student/login`);`a4.fixtures.ts` 新增本 org 一张教材图谱 + 1 个 kp_node(`kpNodeId/kpNodeName`)供环节知识点读写,`afterAll` 增 kpNode/kpGraph 清理。本波次 `.env` 设 `BULLMQ_PREFIX=impl2`,专属库 `jingyun_impl2`,Redis 队列键 `impl2:` 前缀(禁 FLUSHALL)。

## 与前端的对接点

- **学生登录**:`POST /auth/student/login` body `{studentNo, password}`,200 返回 `{code,message,data:{accessToken,refreshToken,me}}`(me 与 `/auth/login` 同形,role=student);错误 401(密码错/学号不存在)、403(停用/机构停用)。学生端登录页用学号+密码,不再走扫码。
- **重置密码**:`POST /admin/students/{id}/reset-password` 200 返回 `{code,message,data:{password}}`——明文临时密码,管理端展示一次供告知学生;`StudentDto` 仍不含密码。
- **入班/退班**:`POST /admin/courses/{id}/students` body `{studentIds:number[]}` → `OkVoid`(幂等);`DELETE /admin/courses/{id}/students/{studentId}` → `OkVoid`。
- **segment kpNode 响应形状**:`LessonSegmentDto` 新增 `kpNodeId:number|null`(读写)与 `kpNodeName:string|null`(只读,GET 回填);PUT 提交时 `kpNodeName` 可省略或随意,服务端忽略。
- **发布**:`/lessons/{id}/publish` 失败仍 `code=4201`,`detail` 由旧的"缺类型环节列表"变为 `['empty']`(无环节)/含 `'practice'|'homework'`(挂了未发布的卷);前端按 detail 提示。

## 遗留风险

- `studentNo` 仅 org 内唯一,登录不带 org;跨 org 撞号且**密码也相同**时,`findMany` 顺序取首个匹配,理论上可能登成同号他校学生。生产中 studentNo 命名通常含机构前缀,撞号概率极低;若需根治可在契约层为学生登录补 orgCode/机构选择(需契约变更,未自行改)。
- `login_tickets` / `devices` 表保留未用,`StudentDto.device` 恒 null;后续若彻底下线设备模型再行迁移。

---

# C1GAP 交付 · C1 两项联调缺口后端(题面 + 批改名单)

负责目录:`src/attempt/`、`src/grading/` + `test/c1gap.e2e-spec.ts`、`test/fixtures/c1gap.fixtures.ts`。契约+SDK 已在 `c1gap-contract` 改好(本卡不改 `packages/contracts` 与 `schema.prisma`)。专属库 `jingyun_c1gap`,`.env` 设 `BULLMQ_PREFIX=c1gap`,Redis 队列键 `c1gap:` 前缀(禁 FLUSHALL)。

## #A `AttemptDto.questions`(作答题面)

所有返回 `AttemptDto` 的入口(`POST /student/attempts` 开始/断点续答、`GET /student/attempts/:id`、交卷返回)统一在 `attempt.service.ts#toDto` 一处补 `questions: AttemptQuestionView[]`,按试卷 `paper_questions.seq` 顺序逐题:

| 字段 | 来源 |
|---|---|
| `seq` / `score` | `paper_questions.seq` / `paper_questions.score`(本卷该题分值) |
| `questionId` / `type` / `stemLatex` | 题目本体 |
| `figures` | 题目级 Json **原样下发(含 anchor)** |
| `options` | 学生视图选项 `{label, contentLatex}` —— **不含 `isCorrect`**(沿用题目域学生序列化口径) |
| `correctAnswer` | `QuestionAnswer \| null`(题目 `answer` 原样) |
| `analysisLatex` | `string \| null` |

**防作弊规则**:`correctAnswer` 与 `analysisLatex` 仅在「**该题已判定**(`answer.isCorrect` 非空,即客观题即时判分后,无论对错)**或 attempt 已交卷/已出分**(status=submitted/graded)」时下发,否则恒为 `null`。即 `in_progress` 且该题未判 → 两者 `null`;solution / 公式填空在 `in_progress` 期间 `isCorrect` 恒 null,故交卷前不下发,交卷后随全卷下发。

## #B `GET /grading/assignments/:id/answers`(批改名单)

`grading.service.ts#assignmentAnswers`(`[teacher]` 门禁,经租户注入,跨租户作业 → 404)。返回该作业**所有走复核管线的逐题作答**(口径与 `/grading/pending`、`/grading/answers/:id` 一致 —— 仅 `solution` + 公式填空,经 `questionNeedsReview` 判定),统计 `submitted`/`graded` 两态 attempt。每项 `GradingAnswerBriefDto`:

```
{ answerId, studentId, studentName, questionId, seq,
  status: 'pending'|'graded', aiScore: number|null, finalScore: number|null }
```

- `status='graded'` ⟺ `grading_records.final_score` 已写(review 后)**或**该作答已出分(`answers.score` 非空,finalize 后);否则 `pending`。
- `aiScore` ← `grading_records.ai_score`;`finalScore` ← `grading_records.final_score`。
- `?status=pending|graded` 过滤;排序按 `seq` 再按 `studentId`。
- **pendingCount 与 `/grading/pending` 对齐**:本端点 `status='pending'` 项数 = `/grading/pending` 该作业 `pendingCount`(同一批"isCorrect=null 且未复核"的复核题)。

## 验收 ↔ 测试(`test/c1gap.e2e-spec.ts`,10 用例;`npm test` 14 套件 177 用例全绿,连跑两次)

| 验收项 | 测试名 |
|---|---|
| #A 开始作答 questions 含全部题面、未答 correctAnswer=null | `#A 开始作答:questions 含全部 5 道题面(seq 序),未答题 correctAnswer/analysis 均为 null` |
| #A 答对一道客观题 → 该题下发答案+解析 | `#A 答对一道客观题:该题 correctAnswer + analysis 下发,其余仍为 null` |
| #A 已判定(含答错)即下发;主观题未判不下发 | `#A 答错客观题也算「已判定」…`、`#A 主观题/公式填空作答(in_progress 待判)→ 仍不下发正确答案` |
| #A 交卷后全部下发 | `#A 交卷后:全部题面 correctAnswer + analysis 下发(含未作答的 q3)` |
| #A 跨租户/他人 attempt 404 | `#A 跨租户 / 他人 attempt → 404(宪法 §7)` |
| #B 待复核题列出、pendingCount 对齐 | `#B 批改名单:列出 2 道待复核题(solution + 公式填空),pendingCount 与 /grading/pending 对齐` |
| #B review 后 status→graded、?status 过滤 | `#B review 一题(q4)→ 该项 status 变 graded;?status 过滤正确` |
| #B [teacher] 门禁 + 跨租户 404 | `#B [teacher] 门禁:学生访问 → 403;跨租户作业 → 404` |

测试夹具:`test/fixtures/c1gap.fixtures.ts` 自建两机构(手机号 **13901** 开头,机构B 专用跨租户),5 题覆盖 single/multi/简单填空/solution/公式填空;`afterAll` 先停 worker 再逆依赖清理并删除 `c1gap:pre_grading:*` / `c1gap:mastery:*` 队列键;seed 数据只读。

## 遗留风险

- 批改名单统计 `submitted`+`graded` 两态 attempt:同一学生对同一作业多次 attempt(如重做新开)时,各 attempt 的复核题作答都会作为独立项列出(answerId 唯一区分),前端复核页若需"仅最新一次"需自行按 attempt 去重;现行口径与 `/grading/pending`(亦不去重)一致。
- `correctAnswer` 下发以"整道 attempt 交卷"或"该题 isCorrect 非空"为闸:公式填空/solution 在交卷前即便 AI 已预批也不下发(isCorrect 仍为 null),符合防作弊但意味着学生交卷前看不到主观题参考答案——为既定口径。

---

# C2-back-redesign(3 项重设计 · 后端)

承接契约 `c2-contract`(`LessonSegment.unitSeq` / `Lesson.openingConfig` / `Question.analysisBrief|DetailLatex`)。本节实现 3 项重设计后端,**不改契约/schema**,DB 走库 `jingyun_c2b`(Redis 键 `c2b:`,BullMQ 前缀 `c2b`)。

## #5 知识点单元(讲解·随堂练·小结)—— unitSeq 分组

模型:一节课 = **开场白**(`lesson.openingConfig`,可空)+ 多个**知识点单元**;每单元 = 同 `unitSeq` 且同 `kpNodeId` 的一组环节(典型:讲解 `lecture`+课件 / 随堂练 `practice`+卷 / 小结 `summary`+config)。环节仍按 `seq` 存 `lesson_segments`,**A6 课堂按 seq 播放,口径未变**。

- **GET `/lessons/{id}/segments`**:Segment 原样返回,含 `unitSeq`、`kpNodeName`(join `kp_nodes` 回填)。
- **PUT `/lessons/{id}/segments`**:接受每段 `unitSeq`(可空,null=开场白等单元外环节)。
- **`openingConfig` 读写走讲次端点**(契约 segments PUT 体仍是 `Segment[]`,无 openingConfig 槽位):
  - 写:`PUT /lessons/{id}` body 增 `openingConfig`(传对象写入、传 `null` 显式清空、不传不变);
  - 读:`GET /lessons/{id}`(及 `/courses/{id}/lessons`、`/student/...` 的 LessonDto)返回 `openingConfig`。
- 校验:同一 `unitSeq` 的段 **`kpNodeId` 必须一致**(否则 **400**);`kpNodeId`/`resourceId`/`paperId` 经租户注入校验本 org 存在(跨租户即 404)。
- **发布规则(承接 IMPL2 放宽,未改)**:至少 1 段;`practice`/`homework` 挂的 paper 须 `published`(缺失 4201,detail=`['empty']`/含 `practice`|`homework`)。知识点单元三段齐全为**前端软提示**,后端不拦。`prep_checklist` 仍按存在的环节类型标记。

## #7 三种解析

录题 `POST/PUT /questions` 接受并存 `analysisLatex`(正常)/`analysisBriefLatex`(简单)/`analysisDetailLatex`(详细),三者均可空;`GET /questions/{id}` 逐字段原样返回。只录正常解析时另两者为 `null`。QuestionDto 序列化补两字段以消除契约新增必填导致的构造点编译错误。

## #9 进课堂改为"老师发布即可进,不看时间"

`class:join`(WS,`src/classroom/classroom.service.ts`)新规则:

- **未发布(`lesson.status='draft'`)→ 拒绝**(`讲次未发布,无法进入课堂`);
- 已发布(`ready`/`in_progress` 等,即老师 publish 过)→ 可进入/开课;
- **去掉"未到时间不可进"的时间门槛**:`scheduled→live` 不再要求 `≥ scheduledStart-10min`(原 `withinStartWindow` 已移除),已发布即可开课。
- `/student/today` 的 `canEnterAt` 仅为前端展示提示,非后端闸门,保持不变。

## 与前端对接形状

- **unitSeq**:Segment 读写字段;PUT segments 每段传 `unitSeq:number|null`,GET 原样返回。同 `unitSeq` 必须同 `kpNodeId`。
- **openingConfig**:讲次级读写字段。写经 `PUT /lessons/{id}`(`openingConfig` 传对象/`null`/省略),读经 GET 讲次/讲次列表。
- **三种解析**:`analysisLatex`/`analysisBriefLatex`/`analysisDetailLatex`,QuestionInput 可选、QuestionDto 必返回(缺省 `null`)。
- **进课堂**:WS `class:join` 仅看 `lesson.status`(draft 拒、已发布放行),不再校验时间。

## 验收 ↔ 测试(`npm test` 14 套件 **182** 用例全绿,连跑两次)

| 验收项 | 测试名(文件) |
|---|---|
| #5 PUT 带 unitSeq+openingConfig → GET 无损回填 | `C2#5 知识点单元:PUT 带 unitSeq + openingConfig → GET 无损回填`(`a4.e2e`) |
| #5 同 unitSeq 不同 kpNodeId → 400 | `C2#5 知识点单元:同一 unitSeq 不同 kpNodeId → 400`(`a4.e2e`) |
| #5 segments 形状含 unitSeq、Lesson 形状含 openingConfig | `a4.e2e` SEGMENT_KEYS/LESSON_KEYS、`fix1-student.e2e` |
| #7 三种解析无损;只录正常 → 另两者 null | `C2#7 三种解析:录入 正常/简单/详细 → 读取逐字段无损;只录正常 → 另两者 null`(`question.e2e`) |
| #9 未发布(draft)→ 学生 join 被拒 | `C2#9 进课堂新规则:未发布(draft)讲次 → 学生 join 被拒绝`(`a6.e2e`) |
| #9 时间未到但已发布 → 可 join/开课 | `C2#9 进课堂新规则:时间未到但已发布(ready)→ 学生可 join 并开课`(`a6.e2e`) |

夹具:复用 `a4`/`a6`/`a3` 夹具(`a4` 增 `kpNode2Id` 供单元一致性校验;`a6` 进课堂用例内联建 draft/future 讲次+会话,经 `dropA6Org` 按 org 清理)。`a6.e2e` 课堂热状态键改为读 `CLS_REDIS_PREFIX`(本工作区 `c2b:`)。

## 遗留风险

- `openingConfig` 写入路径选在 `PUT /lessons/{id}`(契约 segments PUT 体为 `Segment[]`,无 openingConfig 槽位);前端须在保存编排时**额外调一次** `PUT /lessons/{id}` 写开场白。若后续希望一次 PUT 同时落盘编排+开场白,需走契约变更把 segments PUT 体改为对象。
- 知识点单元"三段齐全"仅后端软放行 + 前端软提示,不强制;若业务要求强约束需新增发布校验项。
- #9 仅以 `lesson.status` 为闸:`finished` 讲次的会话已 `ended`(`课堂已结束`先行拦截),不单独再判;`draft` 之外一律放行符合"发布即可进"口径。

---

# FIX4-back 交付 · 代码审查修复六项(真实后端问题)

契约 `timeline.sessionId` 已在前序分支(`task/fix4-contract`)落地,本分支只改后端实现,不动 `contracts/schema`。负责目录:`src/student`、`src/grading`、`src/upload`、`src/assignment`、`src/question` 及 `test/`。

## 处置概览

| # | 问题(代码审查) | 落点 | 处置 |
|---|---|---|---|
| 1 | 课程时间线缺 `sessionId`(契约已含) | `src/student/student-misc.service.ts` | `lessonTimeline` 每讲补 `sessionId` = 该讲最新未结束(`status≠ended`)`class_session`,无则 `null`,口径与 `/student/today` 一致。抽出 `latestOpenSessions` 供 today/timeline 共用。 |
| 2 | 批改图 `/storage` 签名 URL 无路由 → 404 | `src/upload/upload.controller.ts`(新 `StorageDownloadController`)、`src/upload/storage/storage-sign.util.ts`(新)、`src/grading/grading.service.ts` | 新增 `@Public GET /storage/*`:校验 HMAC `sig`+`exp`(与 `signPhotoUrl` 同算法/同 `secret`),通过则从 `UPLOAD_ROOT` 流式回文件;过期/错签名/路径穿越 → 403,文件缺失 → 404。`signPhotoUrl` 改用 `signStorageUrl`,URL 统一带全局前缀 `/api/v1/storage/...`(原先漏 `/api/v1` 正是 404 主因)。 |
| 3 | 题目/作答 `figures` 是 `ossKey`,前端无法展示 | `src/upload/upload.controller.ts` | 新增**已登录**端点 `GET /uploads/view-url?ossKey=` → `{ url }`(指向 #2 的签名 GET URL）。不改 DTO/契约形状。**此端点不在 openapi 契约**(见下"契约外端点")。 |
| 4 | 作业未校验讲次/学生与目标课程一致 | `src/assignment/assignment.service.ts` | `create` 增 `assertTargetConsistency`:挂了讲次时,`target.courseId` 必须等于讲次所属课程;`target.studentIds` 必须均为讲次所属课程的 `active` 在册学生。不一致 → 400。无讲次时不约束(沿用原行为)。 |
| 5 | 今日讲次只取最早,草稿会挡住已发布 | `src/student/student-misc.service.ts` | `findTodayLesson` 当天讲次按开课时间升序后,**优先取"已发布"**(`status≠draft` 或已建未结束会话）一条;全为草稿才回退最早一条。 |
| 6 | 重复标签 `tagNodeIds=[x,x]` → 唯一约束 500 | `src/question/question.service.ts` | `writeRelations` 插入前对 `tagNodeIds` 去重(`[...new Set()]`),避免 `(question_id,node_id)` 唯一冲突。 |

## 前端如何用签名 URL(#2/#3）

- 后端返回的 `figures[].ossKey` / 作答 `photoOssKey` 都是**裸 ossKey**,不能直接展示。
- 前端拿 ossKey 调 **`GET /api/v1/uploads/view-url?ossKey=<ossKey>`**(需登录态)→ 得 `{ url }`,`url` 形如 `…/api/v1/storage/<ossKey>?exp=<ms>&sig=<hex32>`。
- 把该 `url` 直接用作 `<img src>` / 下载地址即可:`GET /storage/*` 为 `@Public`,凭 `sig` 校验(10 分钟时效),无需再带 Authorization。
- 批改原稿 `GradingItem.photoUrl` 已是**后端直接签好**的同款 URL,前端拿来即用,无需再调 view-url。

## 契约外端点(本次最小新增,建议补契约)

- **`GET /uploads/view-url?ossKey=`**(已登录,返回 `{url}`):openapi 无此端点。为让前端把 ossKey 换成可展示的签名地址而加;签名 `secret` 在后端,前端无法自行拼 URL,故必须有此换取端点。**建议后续补入契约**。
- **`@Public GET /storage/*`**:与既有 `PUT /uploads/local/:token`、`GET /student/resources/local/:token` 同类——本地驱动等价于 OSS 外部直传/回看地址,属实现细节,非业务契约端点。

## 验收 ↔ 测试(`npm test` 16 套件 **206** 用例全绿,连跑两次)

| 验收项 | 测试名(文件) |
|---|---|
| #1 已发布(有会话)讲 `sessionId` 非 null、草稿讲 null | `#1 时间线…`(`fix4-back.e2e`)、`验收:讲次时间线…`(`fix1-student.e2e`,断言 `[null, sessionId, null]`) |
| #2 签名 URL 取回文件字节一致;错签名/过期/穿越/缺文件 → 拒绝 | `#2 /storage:签名 URL…`(`fix4-back.e2e`) |
| #3 `view-url` 返回签名 URL;缺参/穿越 → 400、未登录 → 401 | `#3 view-url…`(`fix4-back.e2e`) |
| #4 A 课讲次发 B 课学生/B 课 → 400;一致 → 200 | `#4 作业一致性…`(`fix4-back.e2e`) |
| #5 当天早草稿+晚已发布 → today 取已发布 | `#5 today…`(`fix4-back.e2e`) |
| #6 `tagNodeIds=[x,x]` 去重建题不 500、落库 1 条 | `#6 重复标签…`(`fix4-back.e2e`) |

夹具:`test/fixtures/fix4.fixtures.ts`(13911 号段,自建自清)。`a5.e2e` 的 `photoUrl` 断言(含 ossKey 子串 + `exp/sig` 正则)在 URL 加 `/api/v1` 前缀后仍通过。

## 遗留风险

- `GET /uploads/view-url` 与 `@Public GET /storage/*` 不在 openapi 契约;若契约校验工具开启 strict 模式需登记,见"契约外端点"。
- `/storage` 仅 `local` 驱动用;切 `STORAGE_DRIVER=oss` 后应由对象存储直签,本端点不接管(与 A3/FIX1 同口径)。
- #4 仅在作业挂了讲次时校验一致性;不挂讲次的定向作业(`studentIds` 无 `lessonId`)不约束课程归属,沿用原行为。

## REV-back(代码审核确认的 7 个后端真问题修复)

修复范围:`src/{admin,auth,common,paper,upload,attempt,lesson,grading}` 及 e2e(不改 contracts/schema)。专属库 `jingyun_rev`,`.env` 设 `BULLMQ_PREFIX=rev`(Redis 队列键 `rev:` 前缀,随既有 globalTeardown 自清,禁 FLUSHALL)。

| # | 真问题 | 处置 |
|---|---|---|
| 1 | 学生重置密码不吊销会话(旧 refresh 仍可用) | `admin/students.service.ts` 注入 Redis,`resetPassword` 后 `revokeRefreshTokens(uid)`(与 `teachers.service` 同 `rt:{jti}`/`rtu:{uid}` 口径)→ 旧 refresh 401 |
| 2 | 缺 Prisma 异常映射致 500 | `common/filters/all-exceptions.filter.ts` 识别 `PrismaClientKnownRequestError`:P2002→409、P2025→404、P2003→400、P2000/22003 数值溢出→400;其余仍 500,响应体仍 `{code,message}` |
| 3 | 试卷分值无上界→DB 溢出 500 | `paper/paper.dto.ts` 单题 `score` 加 `@Max(9999.9)`(= `Decimal(5,1)` 列上限),并加自定义约束校验全卷总分 ≤ 99999.9(= `attempts.score Decimal(6,1)`)→ 越界 400 |
| 4 | `/uploads/view-url` 签名越权(任意 ossKey 换签名 URL) | `upload/upload.controller.ts` `viewUrl` 注入 `CurrentUser`,校验 ossKey 形如 `${purpose}/${orgId}/…` 且 `orgId` = 调用者机构、`purpose` 合法 → 非法 403(保持已登录要求) |
| 5 | 已完成作业(homework/in_class)可无限重作 | `attempt/attempt.service.ts` `start`:对 `kind∈{homework,in_class}` 若已存在 `submitted/graded` attempt 则拒绝(`4502`);`correction/wrong_redo/consolidation` 仍可重做 |
| 6 | 环节时长 `durationMin` 强制 ≥1,homework/break_time 传 0 被拒 | `lesson/lesson.dto.ts` 改自定义约束:`homework/break_time` 允许 0,其余仍 ≥1 |
| 7 | review 改分不回写 attempt 分数(批改详情分与成绩分叉) | `grading/grading.service.ts` `review`:对已 `graded` 的作答回写 `answers.score`(blank 同步 `is_correct`)并重算 `attempt.subjective/score`(口径同 `settleAttempt`)。最小修:不重跑错题入账/掌握度(仅消除分数分叉) |

### 验收 ↔ 测试(`test/rev-back.e2e-spec.ts`,7 项均覆盖)

| 验收项 | 断言要点 |
|---|---|
| #1 | s1 refresh 正常 200;重置 s2 密码后其旧 refresh → 401 |
| #2 | 直测 `AllExceptionsFilter`:P2002/P2025/P2003/P2000/22003 → 409/404/400/400/400,普通错误 → 500 |
| #3 | 单题 `score=100000` → 400;`[10,10]` 正常建卷 `totalScore=20` |
| #4 | 本机构 `answer_photo/<org>/…` → 200;他机构前缀/非法 purpose → 403;缺参/穿越 → 400;未登录 → 401 |
| #5 | homework 交卷后再开 → 4502;consolidation 完成后再开 → 新 attempt(`attemptNo=2`) |
| #6 | `homework/break_time` `durationMin=0` → 200;`lecture=0` → 400,`lecture=1` → 200 |
| #7 | 复核 5 分 finalize 后 `attempt.score=15`;已 graded 再复核 8 分 → `answers.score=8`、`attempt.score=18` |

既有 `fix4-back.e2e` 的 view-url 用例随 #4 收紧:`PHOTO_OSS_KEY` 改为本机构 `answer_photo/<org>/…` 格式,并新增"他机构前缀/非法 purpose → 403"断言。

夹具:`test/fixtures/rev.fixtures.ts`(**13912** 号段自建自清)+ 一节 draft 讲次 + 单选/解答题 + 客观卷(homework/consolidation)/主观卷;`afterAll` 逆依赖全量清理;seed 数据只读;`npm test` 17 套件 213 用例连跑两次全绿。

> 遗留风险:#4 采"org 前缀绑定"口径(契约允许的两种之一),同机构内仍可凭随机 12 字节 ossKey 互访(不可枚举,跨租户越权已封堵);#7 为最小修,仅同步分数,不重算错题本/掌握度快照(如需完全一致可在 review 后重跑 `settleAttempt` 的入账段,改动面更大故未纳入)。

## task/courseware-back(AI 生成课件 · 后端真实实现)

契约基线:`packages/contracts` 的 4 个 `/courseware` 端点 + `Courseware*` DTO + `AiFeature` 加 `courseware`
(见 packages/contracts/CHANGELOG.md 2026-08-22 记录)。负责目录 `apps/server`,不动 contracts / 三个前端。
专属库 `jingyun_cw`,`.env` 设 `BULLMQ_PREFIX=cw`(队列键 `cw:courseware:*`,随 globalTeardown 自清,禁 FLUSHALL)。

### 链路

```
POST /courseware/outline   文字稿 → 逐页大纲(文本 LLM 或确定性模板)
POST /courseware/jobs      建 Redis 运行态任务 + 逐页入 BullMQ 队列 → {jobId}
GET  /courseware/jobs/{id} 轮询进度(done 页签 10 分钟回看 URL);全页成功后 resourceId 有值
POST /courseware/jobs/{id}/retry  只重新入队 status=failed 的页
```

| 层 | 文件 | 要点 |
|---|---|---|
| 生图供应商(OpenAI 形状) | `src/ai/llm/providers/openai-compatible-image.provider.ts` | POST `{IMAGE_BASE_URL}/images/generations`,body `{model,prompt,size,quality,n:1}`,原生 fetch + AbortController 120s;取 `data[0].b64_json` 与**顶层实际** `usage/size/quality`(中转会归一参数,实测请求 1536x1024/medium 可能回 1264x848/low → 记账与元数据一律以响应实际值为准)。key 只在本类内读,上游错误体最多截 120 字符 |
| 生图供应商(火山方舟) | `src/ai/llm/providers/ark-image.provider.ts` | **2026-09-17 接入**,`IMAGE_PROVIDER=ark_image` 时选中,与上一行共用同组 `IMAGE_*` env。body `{model,prompt,size,response_format:'b64_json',watermark,sequential_image_generation:'disabled',stream:false}`;实测差异:必须显式 `response_format`(缺省回 URL)、`size` 用档位 `1K/2K/4K` 或「宽x高」且 ≥ 3,686,400 像素(`1536x1024` 被 400 拒)、实际尺寸在 `data[0].size`、usage 只有 `output_tokens`(2K 一张 17800)、**返图是 JPEG**。`IMAGE_WATERMARK` 缺省 false。探活同样 `GET /models`(方舟支持)。真机冒烟:`doubao-seedream-5-0-260128` 2K 一张 20–33s,回 2848x1600 JPEG 约 135–195KB |
| mock 生图 | `src/ai/llm/providers/mock-image.provider.ts` | 恒回内置 1x1 合法 PNG(解码即可落盘),usage 固定小值;`mockImageFailOnce` 静态钩子(或 env `MOCK_IMAGE_FAIL_SEQ`)按页码注入「首次失败」供重试验收 |
| 网关 | `src/ai/llm/llm-gateway.service.ts` | 新增 `image()`:额度预检(`disable_qa`/`pause_all` 封禁面均含 `courseware`,见 audit-fix S1)→ 路由 resolve → **与 chat 共享**并发闸 → provider → `ai_calls` 落账。`registerImage()` 独立注册表;`LlmChatRequest.route?` 显式路由(大纲那步要文本供应商,与逐页出图不同 provider) |
| 路由表 | `src/ai/llm/route-table.service.ts`、`config/ai-routes.default.json` | `courseware` 默认 `mock_image/mock-image-v1`(功能已 off,配了 `IMAGE_API_KEY` 也不自动切 real,2026-09-02);`imageRealEntry` 的 provider 取 `imageRealProvider(cfg)`(env `IMAGE_PROVIDER`,缺省 `openai_compatible_image`,非法值回落缺省),model 写 `IMAGE_MODEL` 真实名(缺省按供应商:`gpt-image-2` / `doubao-seedream-5-0-260128`)以对上 pricing 表单价(seedream 条目 `perImage: 0.3` 为**估算**,按方舟控制台账单校正)。**real 条目 `fallback: null`**(audit-fix P0-1:失败降级 mock 会产出「看起来成功的空白课件」) |
| 管理端 | `src/ai/ai-admin.service.ts`、`ai-admin.dto.ts` | `GET/PUT /admin/ai/routes` 读写第 5 个开关 `courseware`;`real` 对应 env 选中的那家生图供应商(无 fallback),切 real 时校验 `IMAGE_API_KEY` 非空;`POST /admin/ai/test` 按 feature 分流(`courseware` → 选中那家生图 provider 探活)。换 `IMAGE_PROVIDER` 后旧的 Redis 覆盖条目 provider 名对不上会被判 mock,管理端再切一次 real 即可,不做静默迁移 |
| 落盘扩展名 | `src/courseware/courseware-page.service.ts` `imageExtOf`、`courseware-storage.service.ts` | 按字节魔数取 `.png`/`.jpg`(`/storage/*` 按扩展名给 Content-Type;方舟回 JPEG,原先固定 `.png` 会以 `image/png` 头回 JPEG 字节)。mock 与 gpt-image 仍是 `.png`,courseware e2e 断言不变 |
| 大纲 | `src/ai/features/courseware-outline.service.ts` | real:提示词 `config/courseware-outline-prompt.md` + `{文字稿/页数/风格名/知识点上下文}` → `parseStrictJson` + `validateJsonSchema` 严格校验(仿预批),不合法 → **4601**;mock:`config/courseware-outline-templates.json` 的确定性教学页序(引入→概念/推导/例题/变式/易错/应用/结构→分层练习→小结),与 teacher 走查用 msw mock 同口径 |
| 风格 | `src/ai/features/courseware-style.ts`、`config/courseware-styles.json` | 5 套内置 promptTemplate + 自定义护栏由 `apps/teacher/src/pages/courseware/lib/styles.ts` **脚本原样搬运**(非手抄);`composeStylePrefix`/`composePagePrompt` 与前端逐字同构(风格前缀 + 标题 + 要点 + 配图说明 + 页码 n/N) |
| 业务 | `src/courseware/` | controller(4 端点 `@Roles('teacher')`)+ service(编排/归属校验)+ `courseware.store.ts`(运行态)+ `courseware.queue.ts`(BullMQ)+ `courseware-page.service.ts`(worker)+ `courseware-storage.service.ts`(落盘/签名) |

### 关键实现决定

- **运行态用 Redis HASH**:`a7:courseware:job:{jobId}`,`meta` + `p:{seq}` 逐页一字段 + `resourceId`,TTL 24h。
  用 HASH 而非整份 JSON 是为了**字段级原子写** —— worker 并发 2,两页同时结算若各自读-改-写整份 JSON 会互相覆盖
  (共享 ioredis 连接下 WATCH/MULTI 同样不可靠)。成品落库前用 `SET a7:courseware:publish:{jobId} NX` 抢一次权,防重复建 Resource。
- **逐页入队 + attempts=1**:一页一 job,retry 只重投 failed 页;不让 BullMQ 自动重试,否则同一页重复计费且与运行态 failed 语义打架。
  单页失败只把该页置 `failed` 并记原因,**不抛给队列、不中断其他页**。
- **落盘沿用 resource 口径**:`resource/{orgId}/{yyyyMM}/{hex}.png`,UPLOAD_ROOT 解析 + 路径穿越防护(落点必须严格在 root 内),
  与 A3 `LocalStorageAdapter.saveObject` 同口径 —— UploadModule 未 export `STORAGE_ADAPTER`,故在本模块内自建写入
  (同 `student/resource-view.service.ts` 先例)。回看 URL 复用 `signStorageUrl`(HMAC,10 分钟,由 `@Public GET /storage/*` 服务)。
- **成品 Resource**:`type=ppt`、`ownerId=teacherId`、`ossKey=第 1 页图`(封面)、`size=各页字节和`、
  `meta={kind:'ai_courseware',styleId,styleName,pages:[{seq,title,body,imageOssKey}]}`,有 `kpNodeId` 时一并归档。
- **业务码 46xx**:4601 大纲输出非法(409)、4602 任务不存在/已过期/非本人(404)。归属校验为「同 org **且** 同教师」,
  否则一律 404 不给存在性线索(宪法 §7);前端 `progress.ts` 已按 `code===4040 || httpStatus===404` 兼容。

### 验收 ↔ 测试(`test/courseware.e2e-spec.ts`,10 用例全绿)

| 验收项 | 断言要点 |
|---|---|
| 大纲形状/页数 | `pageCount=6` → 6 页,每页键集恰为 `{title,body,imagePrompt}`,body 3~5 条;缺省 → 8 页;知识点名进主题词、末页恒为小结 |
| 自定义风格护栏 | `style={id:'custom'}` 无描述 / 纯空白 / 空串 → 400(outline 与 jobs 两端);给了描述 → 200 |
| 建任务入参 | name 纯空白 / pages 空 / pages 21 页 → 400 |
| 全流程 | 建 3 页任务 → 轮询 `done`,出参带 `jobId`;Resource `type=ppt`/`ownerId`/`kpNodeId`/`size>0`/`ossKey` 前缀 `resource/{orgId}/`;`meta.pages` 3 条且逐页 `imageOssKey` 归属正确、封面=第 1 页;签名 URL 经 `/storage/*` 回读到的字节确为合法 PNG |
| 单页失败 + 重试 | 注入第 2 页首次失败 → `status=failed`、`done=2`、其余页照常 done、`resourceId=null`;retry → OkVoid 且再轮询到 done、成品落库 |
| 租户/归属隔离 | 同机构他教师 与 跨机构教师 GET/retry 一律 404;本人仍 200;不存在/非法 jobId → 404 |
| 角色门禁 | student 调 4 个端点一律 403 |
| 计量 | `ai_calls` 有 `feature=courseware` 记录 ≥ 页数,`provider=mock_image`/`model=mock-image-v1`/`status=ok`/`user_id=发起教师` |

夹具 `test/fixtures/courseware.fixtures.ts`:**139599** 号段自建自清(教师 t1/t2 + 学生 + 课程 + 讲次 + 迷你图谱 1 节点),
`studentHours` 取 00:00–23:59 使套件与运行时刻无关;`afterAll` 逆依赖全量清理(含本 org 生成的 Resource / ai_calls)。
套件开头 `DEL a7:ai:routes` 并把 `IMAGE_API_KEY` 置为定义态空串 → 生图恒走 `mock_image`,零网络、确定性。

全量 `npm test`(`E2E_LLM_ISOLATION=1`,库 `jingyun_cw`,`BULLMQ_PREFIX=cw`):**29 套件 / 308 用例,28 套件 306 用例通过**。
唯一失败 `fixc-comment`(2 用例)与本波无关:该夹具 `studentHours=06:00–22:30`,本次执行时刻为本地 05:12 → 学生登录 403,
属**时刻依赖**的既有用例(在 06:00–22:30 之间跑即通过)。

### 遗留风险

- **真实生图链路**:e2e 全部用例走 `mock_image`(无 IMAGE_API_KEY)。`openai_compatible_image` 的 URL/body/解析
  按 OpenAI images API 形状实现,**仍未接真 key 冒烟**(尤其中转网关的参数归一与 `usage` 字段名差异,代码已同时兼容
  `input_tokens/output_tokens` 与 `prompt_tokens/completion_tokens`)。`ark_image` 已于 2026-09-17 用编译产物直接调 `generate()`/`testConnection()`
  真机冒烟通过(见上表);但「教师端贴稿 → 大纲 → 逐页出图 → 落库」整链仍因 `ai_courseware=off` 未真机走过,重启验收条件不变。
- **大纲那步的路由粒度**:`courseware` 只有一个真假开关,`real` 时大纲固定走 `openai_compatible`(model=env,无 fallback)。
  若机构只配了 `IMAGE_API_KEY` 没配 `LLM_API_KEY`,大纲会失败(4601 或供应商不可用),需两把 key 都配。
- **jobId 归属绑到教师本人**:同机构他教师看不到任务(含代课/教研组协作场景)。当前口径按任务卡「job.teacherId===当前教师」执行。
- **成品 ossKey 用第 1 页作封面**:`Resource.ossKey` 是 PNG 而非 pptx,资源库预览按 image 处理即可;若后续要真 pptx 需另做合成。
- **`meta.pages` 存 ossKey 不存 URL**:课堂下发 `CoursewarePageView.imageUrl` 时需在组装处签名(本波不接线,契约已预留字段)。
- **MockImageProvider 的失败注入是进程内静态钩子**:仅供 e2e;生产环境不设该 env 即完全无副作用。

> 上述遗留中的「大纲只配 IMAGE 不配 LLM 会失败」「`meta.pages` 存 ossKey 不存 URL、课堂未接线」
> 两条已在下一节 `task/audit-fix-server` 处理(前者改为明确的 4601 业务错误,后者已接线)。

## task/audit-fix-server(2026-08-22 全面审核后的后端修复波次)

依据 `_archive/审核报告-2026-08-22/` 的 1 号(后端架构)与 3 号(courseware 变更缺陷)两份报告。
负责目录 `apps/server`(含 `test/`);不动 `packages/contracts`、`prisma/schema.prisma`、三个前端。
专属库 `jingyun_cw`,`BULLMQ_PREFIX=cw`,`E2E_LLM_ISOLATION=1`。

### P0

| 编号 | 问题 | 修法 |
|---|---|---|
| 3·P0-1 | 真实生图失败静默降级 mock → 一整套 1×1 白点课件被当作成功成品落库,计量按 mock 单价记账 | `imageRealEntry` 的 `fallback` 置 `null`;`ImageResult` 增 `mock?: boolean`(仅 `MockImageProvider` 置真),worker 对**非 mock** 结果做最小字节体检(整页 PNG < 10KB 判异常置 failed 并记原因) |
| 3·P0-2 | 全页 done 但 `createResource` 抛错 → 任务永久卡在 `done/resourceId=null`,retry 结构上救不回来 | catch 分支先 `DEL` publish 锁再 rethrow;`publishIfComplete` 改 public,`retry()` 无失败页时主动调一次落库判定,`getJob` 轮询也带一次(节流 30s);`deriveStatus` 在 `resourceId` 为空时**不报 done**(报 running,前端继续轮询即自愈) |
| 3·P0-3 | worker 被 OOM/发布重启打断 → 该页永远 pending、任务永远 running、重试按钮都不出现 | 页状态加 `startedAt`(worker 取件时条件写入);`getJob` 把「pending 且取件超 10 分钟」或「pending 且无 startedAt 且建任务超 15 分钟」**派生**成 failed(运行态不改,retry 用条件写安全重置);`worker.on('stalled')` 落告警日志 |
| 1·S1 | `over_policy` 默认值 `disable_qa` 只封答疑,超额后最贵的生成课件仍可无限刷 | `OVER_POLICY_BLOCKS.disable_qa` 加入 `'courseware'` |

### P1 / P2

| 编号 | 修法 |
|---|---|
| 3·P1-4 | `CoursewareStore.setPageIf`(Lua 单次往返「读-判-写」):retry 只入队条件写成功的页;worker 认领/结算同样带 `startedAt` 令牌 → 连点两次不会生两张图、不会留孤儿 PNG |
| 3·P1-5 | `Pricing` 增 `perImage` 维度,`cost = max(perImage × 张数, token 估算)`;`gpt-image-2` 填真实单价(0.036 / 0.288 元每千 token,0.45 元/张);上游不回 usage 时按**每张固定 token 数**(1568)记,不再按提示词字符数瞎估 |
| 3·P1-8 | `classroom.service.buildCourseware` 对 `meta.kind==='ai_courseware'` 的资源逐页把 `imageOssKey` 签成 `imageUrl`(HMAC 10 分钟,签名前过 `isOssKeyOwned` 软失败);非 ai_courseware 行为逐字不变 |
| 3·P1-10 | 按教师限流:outline 10 次/分、jobs 3 次/10 分钟,外加**在飞任务数 ≤ 3**(固定窗口挡不住「等窗口过去再来三个」);超限 → 4603 / HTTP 429 |
| 3·P1-11 | `test(feature)` 按 feature 分流(`courseware` → 生图 provider `GET /models` 最小探活,不出图不烧钱);`putRoutes` 在 `courseware==='real'` 且 `IMAGE_API_KEY` 为空时抛 4506 |
| 3·P2-16 | 大纲那步捕获供应商裸 Error → 4601「文本模型未配置或不可用」(原先是裸 500) |
| 1·D2 | `BULLMQ_PREFIX` / `CLS_REDIS_PREFIX` 改惰性读取(`queuePrefix(cfg)` / `clsPrefix()`)—— 原先在模块顶层求值,早于 `ConfigModule.forRoot()`,写进 `.env` 静默失效;两者补进 `.env.example` |
| 1·D3 | 三个队列 `on('error')` 改 `logger.error`,并补 `on('failed')`(预批/掌握度重试耗尽后不再静默丢失) |
| 1·C1+C2 | 新建单一注册表 `src/common/biz-codes.ts`,各域 `business.exception.ts` / `ai.codes.ts` 只 re-export;QA 限流 4501 → **4505**(4501 让给 grading);删除 question 域的 `BusinessException`(它丢弃 detail),全域统一 `BizException` |
| 3·P2-13/14/15/19/22/23/26 | worker 起跑前查剩余 TTL(< 10 分钟直接跳过并置 failed)· `getJob` 签名前套 `isOssKeyOwned`、`createResource` **逐页**校验 ossKey · `style.id` 白名单 `@IsIn(styleIds())` · 生图计量带 `lessonId` 归因 · `total` 一律取 `meta.total`(缺页视为未完成,不再缩水判 done) · 建任务写一条 `audit_logs`,`imagePrompt` 上限 4000→1000、`body` 4000→2000 · e2e 计量断言改按本用例 job 的 id 水位过滤 |

### 错误码注册表

`src/common/biz-codes.ts` 是全部业务码的**唯一登记处**,新增错误码必须先在此登记:
`42xx` course · `43xx` question/paper/resource · `45xx` grading/attempt/wrongbook + ai 限流额度 · `46xx` courseware。
现占用:4201 / 4301 / 4302 / 4303 / 4501 / 4502 / 4503 / 4504 / **4505**(QA 限流,原 4501)/ **4506**(生图 key 未配)/ 4601 / 4602 / **4603**(courseware 限流)。

### e2e 增量(`test/courseware.e2e-spec.ts` 10 → 14 用例)

| 新增用例 | 覆盖 |
|---|---|
| 机构月额度用尽 + `disable_qa` → 逐页生图被封 | S1:页 failed 且原因含「额度」,不产生成品 |
| 落库失败(全页 done / `resourceId` 空)→ 不报 done,retry 恢复 | P0-2:先断言卡住态为 `running`,retry 后 Resource 重新入库 |
| pending 页超时 → 派生 failed,retry 恢复 | P0-3:运行态仍 pending 但出参 failed(重试口出现),重试后 done |
| 建任务限流 + 未知 style.id | P1-10 第 4 次 4603;P2-15 `chalk` → 400 |

`aiadmin.e2e-spec.ts` 增两例(切 real 缺 `IMAGE_API_KEY` → 4506;`test(feature=courseware)` 报的是生图 key),
并把 courseware real 条目的 `fallback` 断言改成 `null`。

### 与清单的偏离 / 待办

- **openapi 的 `maxLength` 未同步收紧**(`imagePrompt` 4000、`body` 4000)。DTO 已收到 1000 / 2000 ——
  DTO 比契约严是安全方向,不会拒绝契约允许之外的东西;契约微调记为待办,需与前端同波次改。
- `BizException` 仍住在 `src/course/business.exception.ts`(1 号报告 A2 建议移到 `common/`)。
  本波只做错误码注册表与异常类统一,不搬文件 —— 搬迁会触及十余个域的 import,留下一波。
