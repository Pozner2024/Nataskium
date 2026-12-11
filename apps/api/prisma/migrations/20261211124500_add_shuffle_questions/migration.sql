-- Перетасовка вопросов в случайном порядке (по умолчанию выключена).
ALTER TABLE "quizzes" ADD COLUMN "shuffle_questions" BOOLEAN NOT NULL DEFAULT false;
