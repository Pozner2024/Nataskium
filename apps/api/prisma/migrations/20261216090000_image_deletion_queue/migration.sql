CREATE TABLE pending_image_deletions (
    id UUID PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX pending_image_deletions_created_at_id_idx ON pending_image_deletions(created_at, id);

CREATE FUNCTION queue_image_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO pending_image_deletions(id) VALUES (OLD.id) ON CONFLICT DO NOTHING;
    RETURN OLD;
END;
$$;

CREATE TRIGGER queue_image_deletion AFTER DELETE ON quiz_images
    FOR EACH ROW EXECUTE FUNCTION queue_image_deletion();

ALTER TABLE quiz_images DROP CONSTRAINT quiz_images_quiz_id_fkey,
    ADD CONSTRAINT quiz_images_quiz_id_fkey FOREIGN KEY (quiz_id)
    REFERENCES quizzes(id) ON UPDATE CASCADE ON DELETE CASCADE;
