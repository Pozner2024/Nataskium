import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GAME_TYPE_SLUGS } from '@nataskium/shared/routes'
import { ACTIVITY_KINDS } from '@nataskium/shared/schemas'
import { describe, expect, it } from 'vitest'

const TEACHER_PAGES_DIR = resolve(fileURLToPath(new URL('../../app/pages/teacher', import.meta.url)))
const DEFINE_PAGE_META_KEY_PATTERN = /definePageMeta\(\{[^}]*\bkey:\s*\(route\)\s*=>\s*String\(route\.params\.id\)/

describe('контракт definePageMeta.key для всех 14 редакторов', () => {
  it('каждый тип задания из ACTIVITY_KINDS имеет маршрут [id].vue с key по route.params.id', () => {
    const expectedSlugs = ACTIVITY_KINDS.map((kind) => GAME_TYPE_SLUGS[kind]).sort()
    const actualSlugs = readdirSync(TEACHER_PAGES_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((dir) => readdirSync(resolve(TEACHER_PAGES_DIR, dir)).includes('[id].vue'))
      .sort()

    expect(actualSlugs).toEqual(expectedSlugs)

    for (const slug of expectedSlugs) {
      const content = readFileSync(resolve(TEACHER_PAGES_DIR, slug, '[id].vue'), 'utf8')
      expect(content, `в app/pages/teacher/${slug}/[id].vue должен быть key: (route) => String(route.params.id)`).toMatch(
        DEFINE_PAGE_META_KEY_PATTERN,
      )
    }
  })
})
