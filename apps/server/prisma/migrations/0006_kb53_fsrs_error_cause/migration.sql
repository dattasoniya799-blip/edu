-- 0006_kb53_fsrs_error_cause(经用户批准 2026-11-26,task/stage2-kb53-fsrs · C-1 & C-2):
-- 1) kp_nodes 增加 meta JSONB,结构化承载《53知识清单》星级、频度、纯图转写、直观导读、自测题与侧栏;
-- 2) wrong_book_entries 增加错因三列(error_cause / error_cause_by / error_cause_at,VARCHAR 应用层校验);
-- 3) 新建 review_cards 表,与 ts-fsrs 参数 1:1 对齐,统一承载「知识点/公式速刷闪卡」与「错题复考卡」。
ALTER TABLE kp_nodes ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE wrong_book_entries
  ADD COLUMN IF NOT EXISTS error_cause VARCHAR(16),
  ADD COLUMN IF NOT EXISTS error_cause_by VARCHAR(8),
  ADD COLUMN IF NOT EXISTS error_cause_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS review_cards (
  id BIGSERIAL PRIMARY KEY,
  org_id BIGINT NOT NULL REFERENCES orgs(id),
  student_id BIGINT NOT NULL REFERENCES users(id),
  card_key VARCHAR(64) NOT NULL,
  card_kind VARCHAR(24) NOT NULL,
  kp_node_id BIGINT NOT NULL REFERENCES kp_nodes(id),
  question_id BIGINT REFERENCES questions(id),
  front_text TEXT NOT NULL,
  back_text TEXT NOT NULL,
  state SMALLINT NOT NULL DEFAULT 0,
  due TIMESTAMPTZ NOT NULL DEFAULT now(),
  stability DOUBLE PRECISION NOT NULL DEFAULT 0,
  difficulty DOUBLE PRECISION NOT NULL DEFAULT 0,
  elapsed_days INT NOT NULL DEFAULT 0,
  scheduled_days INT NOT NULL DEFAULT 0,
  reps INT NOT NULL DEFAULT 0,
  lapses INT NOT NULL DEFAULT 0,
  last_review TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (org_id, student_id, card_key)
);

CREATE INDEX IF NOT EXISTS review_cards_org_student_due_idx ON review_cards (org_id, student_id, due);
