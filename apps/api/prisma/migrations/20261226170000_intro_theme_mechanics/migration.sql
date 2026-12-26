-- Новая тема интро «Механика»: CHECK пересоздаётся с полным списком ключей
ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_intro_theme_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_intro_theme_check"
    CHECK ("intro_theme" IN ('nataskium-night', 'nataskium-day', 'probability-light', 'probability-dark', 'stereometry', 'mechanics'));
