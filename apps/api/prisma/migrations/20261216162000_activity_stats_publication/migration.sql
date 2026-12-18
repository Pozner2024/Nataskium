BEGIN;

ALTER TABLE quiz_stats
    ADD COLUMN baseline_completions integer NOT NULL DEFAULT 0,
    ADD COLUMN baseline_percent_sum bigint NOT NULL DEFAULT 0,
    ADD COLUMN published_completions integer NOT NULL DEFAULT 0,
    ADD COLUMN published_percent_sum bigint NOT NULL DEFAULT 0;

ALTER TABLE quiz_item_stats
    ADD COLUMN baseline_attempts integer NOT NULL DEFAULT 0,
    ADD COLUMN baseline_correct integer NOT NULL DEFAULT 0,
    ADD COLUMN published_attempts integer NOT NULL DEFAULT 0,
    ADD COLUMN published_correct integer NOT NULL DEFAULT 0;

-- Историю не удаляем и не переиздаём: первый отчёт включает только пять новых прохождений.
UPDATE quiz_stats SET baseline_completions = completions, baseline_percent_sum = percent_sum;
UPDATE quiz_item_stats SET baseline_attempts = attempts, baseline_correct = correct;

-- 5 соответствует ACTIVITY_STATS_BATCH_SIZE: публикуются только завершённые группы.
ALTER TABLE quiz_stats ADD CONSTRAINT quiz_stats_publication_check CHECK (
    baseline_completions BETWEEN 0 AND completions
    AND baseline_percent_sum BETWEEN 0 AND LEAST(percent_sum, baseline_completions::bigint * 100)
    AND published_completions BETWEEN 0 AND completions - baseline_completions
    AND published_completions % 5 = 0
    AND published_percent_sum BETWEEN 0 AND LEAST(percent_sum - baseline_percent_sum, published_completions::bigint * 100)
);

ALTER TABLE quiz_item_stats ADD CONSTRAINT quiz_item_stats_publication_check CHECK (
    baseline_attempts BETWEEN 0 AND attempts
    AND baseline_correct BETWEEN 0 AND LEAST(correct, baseline_attempts)
    AND published_attempts BETWEEN 0 AND attempts - baseline_attempts
    AND published_correct BETWEEN 0 AND LEAST(correct - baseline_correct, published_attempts)
);

COMMIT;
