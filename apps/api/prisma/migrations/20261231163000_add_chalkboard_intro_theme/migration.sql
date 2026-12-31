BEGIN;

ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_intro_theme_check";

ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_intro_theme_check"
    CHECK ("intro_theme" IN ('nataskium-night', 'nataskium-day', 'probability-light', 'probability-dark', 'stereometry', 'mechanics', 'nature-of-light', 'universe', 'matrix', 'cube', 'sands-of-time', 'crystallization', 'beyond-the-page', 'butterfly', 'sunny-desk', 'blossom', 'knowledge-engine', 'chalkboard'));

COMMIT;
