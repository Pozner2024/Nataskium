import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'

const POSTGRES_IMAGE = 'postgres:18.6-alpine3.24@sha256:9ba53c7d41ea093baf5c1ba635ba5434c4f979880527d49bb7d9237d3193085b'
const DEFAULT_ROWS = 100_000
const MAX_ROWS = 1_000_000
const REPEATS = 20
const PAGE_SIZE = 24
const container = `nataskium-search-benchmark-${randomUUID()}`
const rows = Number(process.argv[2] ?? DEFAULT_ROWS)
if (!Number.isSafeInteger(rows) || rows < 1_000 || rows > MAX_ROWS) {
  throw new Error('Передайте число строк от 1000 до 1000000')
}

function docker(args: string[], input?: string): string {
  const result = spawnSync('docker', args, { input, encoding: 'utf8' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || `Docker exited with status ${result.status}`)
  return result.stdout.trim()
}

const setup = `
CREATE TEMP TABLE quizzes (
  id uuid PRIMARY KEY,
  public_number integer UNIQUE NOT NULL,
  is_public boolean NOT NULL,
  deleted_at timestamptz,
  moderation_hidden_at timestamptz,
  created_at timestamptz NOT NULL,
  group_slug text NOT NULL,
  type text NOT NULL,
  title text NOT NULL,
  questions jsonb NOT NULL
);
INSERT INTO quizzes
SELECT md5(i::text)::uuid, i, i % 8 <> 0,
  CASE WHEN i % 37 = 0 THEN now() END,
  CASE WHEN i % 97 = 0 THEN now() END,
  now() - (i / 10) * interval '1 minute',
  (ARRAY['math', 'languages', 'other'])[1 + (i % 3)],
  (ARRAY['quiz', 'matching', 'truefalse'])[1 + ((i / 3) % 3)],
  CASE
    WHEN i % 1000 = 19 THEN 'Кварки / Quarks / Recherche de quarks ' || i
    WHEN i % 5 = 0 THEN 'География: карта ' || i
    WHEN i % 5 = 1 THEN 'Geography: map ' || i
    WHEN i % 5 = 2 THEN 'Géographie : carte ' || i
    ELSE 'Practice activity ' || i
  END,
  jsonb_build_array(jsonb_build_object('text', repeat(md5(i::text), 8)))
FROM generate_series(1, ${rows}) i;
CREATE INDEX ON quizzes (created_at DESC, public_number DESC)
  WHERE is_public AND deleted_at IS NULL AND moderation_hidden_at IS NULL;
CREATE INDEX ON quizzes (group_slug, created_at DESC, public_number DESC)
  WHERE is_public AND deleted_at IS NULL AND moderation_hidden_at IS NULL;
CREATE INDEX ON quizzes (type, created_at DESC, public_number DESC)
  WHERE is_public AND deleted_at IS NULL AND moderation_hidden_at IS NULL;
ANALYZE quizzes;

CREATE FUNCTION pg_temp.search_p95(query text, repetitions integer) RETURNS double precision
LANGUAGE plpgsql AS $$
DECLARE
  started_at timestamptz;
  measurements double precision[] := '{}';
BEGIN
  FOR i IN 1..repetitions LOOP
    started_at := clock_timestamp();
    EXECUTE query;
    measurements := array_append(measurements, extract(epoch FROM clock_timestamp() - started_at) * 1000);
  END LOOP;
  RETURN (SELECT percentile_cont(0.95) WITHIN GROUP (ORDER BY elapsed) FROM unnest(measurements) elapsed);
END;
$$;
`

const depth = Math.floor(rows / 50)
const scenarios: { title: string; filter: string; offsets?: number[] }[] = [
  { title: 'Без поиска', filter: '' },
  { title: 'Математика, викторины', filter: "AND group_slug = 'math' AND type = 'quiz'" },
  { title: 'Частая подстрока по-русски', filter: "AND title ILIKE '%кар%'" },
  { title: 'Частая подстрока по-английски', filter: "AND title ILIKE '%map%'" },
  { title: 'Редкая подстрока по-французски, сопоставление', filter: "AND type = 'matching' AND title ILIKE '%quarks%'" },
]

// Граница глубокой страницы вычисляется один раз вне измеряемого запроса.
const cursor = `
CREATE TEMP TABLE page_cursor AS
SELECT created_at, public_number FROM quizzes
WHERE is_public AND deleted_at IS NULL AND moderation_hidden_at IS NULL
ORDER BY created_at DESC, public_number DESC
OFFSET ${depth - 1} LIMIT 1;
`
scenarios.push({
  title: 'Глубокая страница по курсору',
  offsets: [0],
  filter: 'AND (created_at, public_number) < (SELECT created_at, public_number FROM page_cursor)',
})

const measurements = scenarios.flatMap(({ title, filter, offsets = [0, depth] }) =>
  offsets.map((offset) => {
    const query = `
      WITH page AS (
        SELECT id FROM quizzes
        WHERE is_public AND deleted_at IS NULL AND moderation_hidden_at IS NULL ${filter}
        ORDER BY created_at DESC, public_number DESC
        OFFSET ${offset} LIMIT ${PAGE_SIZE}
      )
      SELECT q.id, q.title, jsonb_array_length(q.questions), jsonb_path_query_array(q.questions, '$[0]')
      FROM quizzes q JOIN page USING (id)
      ORDER BY q.created_at DESC, q.public_number DESC`
    return `
\\echo ${title}, OFFSET ${offset}
EXPLAIN (ANALYZE, BUFFERS) ${query};
SELECT round(pg_temp.search_p95($query$${query}$query$, ${REPEATS})::numeric, 3) AS p95_ms;
`
  }),
)

docker(['run', '--detach', '--rm', '--pull', 'never', '--name', container, '--network', 'none',
  '--env', 'POSTGRES_HOST_AUTH_METHOD=trust', POSTGRES_IMAGE])
try {
  for (let attempt = 0; ; attempt++) {
    try {
      docker(['exec', container, 'pg_isready', '-q', '-U', 'postgres', '-h', '127.0.0.1'])
      break
    } catch (error) {
      if (attempt === 59) throw error
      await setTimeout(1_000)
    }
  }
  console.log(docker(['exec', '-i', container, 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres'],
    setup + cursor + measurements.join('\n')))
} finally {
  docker(['stop', container])
}
