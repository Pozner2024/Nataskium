-- Новая тема интро «Природа света»: CHECK пересоздаётся с полным списком ключей.
-- «Механика» (20261226170000) в списке есть: эта миграция применяется после неё и не должна убрать её ключ
ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_intro_theme_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_intro_theme_check"
    CHECK ("intro_theme" IN ('nataskium-night', 'nataskium-day', 'probability-light', 'probability-dark', 'stereometry', 'mechanics', 'nature-of-light'));
