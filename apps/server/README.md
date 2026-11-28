# @jingyun/server · 鲸云AI教育平台后端服务

NestJS 10 + Prisma 5 (PostgreSQL 16) + Redis 7 / BullMQ 5 + Socket.IO 4 + Typst 出版级讲义编译引擎。
完整架构地图、模块边界与改动指南请查阅 [`docs/01-架构总览.md`](../../docs/01-架构总览.md)；历次任务波次记录见仓库根 [`CHANGELOG.md`](../../CHANGELOG.md)。

## 本地开发与数据库初始化

```bash
# 1. 启动本地 PostgreSQL (5432) 与 Redis (6379)
docker compose -f ../../docker-compose.dev.yml up -d

# 2. 配置环境变量并按序执行迁移与数据导入
cp .env.example .env
npx prisma generate
npx prisma migrate deploy

# 3. 写入演示底座与《53 初中知识清单》三科全量语料(无插图环境可传 -- --allow-missing-figs)
npm run db:seed:base
npm run db:import-kp
npm run db:import-kp:v2
npm run db:seed:business
npm run db:import-kb53 -- --allow-missing-figs

# 4. 启动开发服务(:3000,健康检查 GET /healthz)
npm run start:dev
```

## 生产环境首次初始化（替代演示 Seed）

生产容器启动时由 `deploy/server-entrypoint.sh` 自动执行 `prisma migrate deploy`。空库首次开通机构与管理员请执行：

```bash
DATABASE_URL="postgresql://user:pass@host:5432/jingyun_prod" npm run init:prod -- \
  --org-name "某某教育" \
  --admin-name "王校长" \
  --admin-phone 13900000001 \
  [--admin-password 'StrongPassword@2026']
```

- 仅创建首个机构与管理员账号，不写入任何演示数据；省略 `--admin-password` 时自动生成 16 位强随机密码并仅打印一次。
- 同名机构或同手机号已存在时幂等拒绝退出（`exit 2`）。详见 [`deploy/部署手册.md`](../../deploy/部署手册.md)。

## 常用脚本（`apps/server/package.json`）

| 命令 | 说明 |
| :--- | :--- |
| `npm run build` | 编译 NestJS 服务端产物至 `dist/` |
| `npm test` | 串行运行 `test/*.e2e-spec.ts` 全量端到端验收套件（建议配合 `E2E_LLM_ISOLATION=1` 隔离外网 LLM） |
| `npm run db:migrate` | 开发期交互创建/应用新迁移（`prisma migrate dev`） |
| `npm run db:import-kb53` | 幂等导入《53 初中知识清单》三科知识图谱、自测题与真题（支持 `--allow-missing-figs`、`--report`） |
| `npm run import:exams` | 通过运行中后端 HTTP API 幂等导入 `data/exam-import/*.json` 真题卷 |
| `npm run smoke:bailian` | 阿里云百炼 Qwen 视觉与 CosyVoice 语音合成连通性冒烟 |
| `npm run loadtest` | 课堂 WebSocket 与核心接口并发压测工具（`tools/loadtest/`） |
