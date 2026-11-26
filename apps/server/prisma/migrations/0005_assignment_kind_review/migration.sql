-- 0005_assignment_kind_review(经用户批准 2026-11-26,task/stage2-kb53-fsrs · C-2):
-- 作业类型枚举追加 'review'(FSRS 科学记忆调度物化的错题复考作业)。
-- 因 PG 的 ALTER TYPE ... ADD VALUE 新增枚举值不能在同一事务内被引用,单独成文件且不包事务。
ALTER TYPE "AssignmentKind" ADD VALUE IF NOT EXISTS 'review';
