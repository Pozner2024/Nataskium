-- Клиент хранит миллисекунды. Разные сохранения не должны получить одинаковую версию.
CREATE FUNCTION update_quiz_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := GREATEST(date_trunc('milliseconds', NEW.updated_at),
                               date_trunc('milliseconds', OLD.updated_at) + interval '1 millisecond');
    IF OLD.type IS DISTINCT FROM NEW.type OR OLD.questions IS DISTINCT FROM NEW.questions THEN
        DELETE FROM quiz_stats WHERE quiz_id = OLD.id;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER update_quiz_revision BEFORE UPDATE OF updated_at, questions, type ON quizzes
    FOR EACH ROW EXECUTE FUNCTION update_quiz_revision();
