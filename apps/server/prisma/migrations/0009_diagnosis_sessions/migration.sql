-- Stage 4 C-4: 图谱二分自适应知识诊断会话表(diagnosis_sessions)
CREATE TABLE "diagnosis_sessions" (
  "id" BIGSERIAL NOT NULL,
  "org_id" BIGINT NOT NULL,
  "student_id" BIGINT NOT NULL,
  "subject" VARCHAR(16) NOT NULL,
  "scope_config" JSONB NOT NULL DEFAULT '{}',
  "status" VARCHAR(16) NOT NULL DEFAULT 'in_progress',
  "max_questions" INTEGER NOT NULL DEFAULT 12,
  "history" JSONB NOT NULL DEFAULT '[]',
  "posterior" JSONB NOT NULL DEFAULT '{}',
  "root_gaps" JSONB NOT NULL DEFAULT '[]',
  "recommended_path" JSONB NOT NULL DEFAULT '[]',
  "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ(6),
  CONSTRAINT "diagnosis_sessions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "diagnosis_sessions_org_id_student_id_started_at_idx"
  ON "diagnosis_sessions"("org_id", "student_id", "started_at" DESC);

ALTER TABLE "diagnosis_sessions" ADD CONSTRAINT "diagnosis_sessions_student_id_fkey"
  FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
