CREATE TABLE ai_budgets (
    key TEXT PRIMARY KEY,
    teacher_id UUID REFERENCES teachers(id) ON UPDATE CASCADE ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    used INTEGER NOT NULL CHECK (used >= 0)
);
CREATE INDEX ai_budgets_teacher_id_idx ON ai_budgets(teacher_id);
