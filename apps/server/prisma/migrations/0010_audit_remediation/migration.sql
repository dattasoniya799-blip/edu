-- 0010_audit_remediation (经用户批准 2026-11-27, task/fix-audit-all):
-- 1) grading_records 增加 error_cause 暂存列,未 finalize 出分前不提前写入 wrong_book_entries (修复 S-3);
-- 2) wrong_book_entries 增加 last_redo_assignment_id,防止同一张复考/重做单连续交卷两次刷清错题 (修复 D-7);
-- 3) review_cards 增加 learning_steps 真实持久化 ts-fsrs 学习步 (修复 D-6);
-- 4) 对齐 0006/0008/0009 的时间列为 Prisma 标准 TIMESTAMP(3),消除 migrate diff 漂移 (修复 C-6)。

ALTER TABLE "grading_records"
  ADD COLUMN IF NOT EXISTS "error_cause" VARCHAR(16);

ALTER TABLE "wrong_book_entries"
  ADD COLUMN IF NOT EXISTS "last_redo_assignment_id" BIGINT,
  ALTER COLUMN "error_cause_at" TYPE TIMESTAMP(3) USING "error_cause_at" AT TIME ZONE 'UTC';

ALTER TABLE "review_cards"
  ADD COLUMN IF NOT EXISTS "learning_steps" SMALLINT NOT NULL DEFAULT 0,
  ALTER COLUMN "due" TYPE TIMESTAMP(3) USING "due" AT TIME ZONE 'UTC',
  ALTER COLUMN "last_review" TYPE TIMESTAMP(3) USING "last_review" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" TYPE TIMESTAMP(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" TYPE TIMESTAMP(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "kp_lessons"
  ALTER COLUMN "published_at" TYPE TIMESTAMP(3) USING "published_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" TYPE TIMESTAMP(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" TYPE TIMESTAMP(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "question_explainers"
  ALTER COLUMN "published_at" TYPE TIMESTAMP(3) USING "published_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "created_at" TYPE TIMESTAMP(3) USING "created_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "updated_at" TYPE TIMESTAMP(3) USING "updated_at" AT TIME ZONE 'UTC';

ALTER TABLE "diagnosis_sessions"
  ALTER COLUMN "started_at" TYPE TIMESTAMP(3) USING "started_at" AT TIME ZONE 'UTC',
  ALTER COLUMN "completed_at" TYPE TIMESTAMP(3) USING "completed_at" AT TIME ZONE 'UTC';
