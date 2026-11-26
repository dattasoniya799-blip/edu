-- Stage 3 C-3: 知识点同源双模课(kp_lessons)与题目讲解剧本(question_explainers)
CREATE TABLE "kp_lessons" (
  "id" BIGSERIAL NOT NULL,
  "org_id" BIGINT NOT NULL,
  "kp_node_id" BIGINT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "status" VARCHAR(16) NOT NULL DEFAULT 'draft',
  "title" VARCHAR(128) NOT NULL,
  "default_skin" VARCHAR(16) NOT NULL DEFAULT 'academic',
  "script" JSONB NOT NULL DEFAULT '{}',
  "created_by" BIGINT NOT NULL,
  "published_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "kp_lessons_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "kp_lessons_org_id_kp_node_id_version_key" ON "kp_lessons"("org_id", "kp_node_id", "version");
CREATE INDEX "kp_lessons_org_id_kp_node_id_status_idx" ON "kp_lessons"("org_id", "kp_node_id", "status");

ALTER TABLE "kp_lessons" ADD CONSTRAINT "kp_lessons_kp_node_id_fkey"
  FOREIGN KEY ("kp_node_id") REFERENCES "kp_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "question_explainers" (
  "id" BIGSERIAL NOT NULL,
  "org_id" BIGINT NOT NULL,
  "question_id" BIGINT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "status" VARCHAR(16) NOT NULL DEFAULT 'draft',
  "script" JSONB NOT NULL DEFAULT '{}',
  "created_by" BIGINT NOT NULL,
  "published_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_explainers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "question_explainers_org_id_question_id_version_key" ON "question_explainers"("org_id", "question_id", "version");
CREATE INDEX "question_explainers_org_id_question_id_status_idx" ON "question_explainers"("org_id", "question_id", "status");

ALTER TABLE "question_explainers" ADD CONSTRAINT "question_explainers_question_id_fkey"
  FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
