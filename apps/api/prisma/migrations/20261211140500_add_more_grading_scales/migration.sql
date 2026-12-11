-- Новые встроенные шкалы оценивания: 12-балльная (twelve), немецкая 1–6 (german) и Зачёт/Незачёт (passfail).
ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_grading_scale_check";
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_grading_scale_check" CHECK (
  "grading_scale" IN ('ten', 'five', 'letter', 'twelve', 'german', 'passfail', 'custom')
);
