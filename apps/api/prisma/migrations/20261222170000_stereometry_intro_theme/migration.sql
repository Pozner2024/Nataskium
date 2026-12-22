BEGIN;

ALTER TABLE "quizzes"
  DROP CONSTRAINT "quizzes_intro_theme_check",
  ADD CONSTRAINT "quizzes_intro_theme_check"
    CHECK ("intro_theme" IN ('nataskium-night', 'nataskium-day', 'probability-light', 'probability-dark', 'stereometry'));

COMMIT;
