import { MAX_ACTIVITIES_PER_TEACHER, type FillBlanksInput } from '@nataskium/shared/schemas'
import { describe, expect, it } from 'vitest'
import { makeCreateFillBlanks, makeDeleteFillBlanks, makeGetFillBlanks, makeUpdateFillBlanks } from '../src/features/fillBlanks'
import { AppError, UnauthorizedError } from '../src/shared/errors'
import { makeFakeFillBlanksRepository } from './fakes/fillBlanksFakes'

const INPUT: FillBlanksInput = {
  title: 'Франция',
  showAnswers: true,
  gradingScale: 'five',
  customGradingScale: null,
  group: 'other',
  timer: { mode: 'none' },
  introTheme: 'nataskium-night',
  segments: ['Столица Франции — ', ', а река — ', '.'],
  blanks: ['Париж', 'Сена'],
}
const TEACHER = 'teacher-a'
const OTHER_TEACHER = 'teacher-b'
const BAD_REQUEST_STATUS = 400
const NOT_FOUND_STATUS = 404
const CONFLICT_STATUS = 409
const SHARE_TOKEN_LENGTH = 22

function setup(options: Parameters<typeof makeFakeFillBlanksRepository>[0] = {}, generateShareToken?: () => string) {
  const { repository, records } = makeFakeFillBlanksRepository(options)
  return {
    records,
    repository,
    create: makeCreateFillBlanks({ fillBlanks: repository, generateShareToken }),
    get: makeGetFillBlanks({ fillBlanks: repository }),
    update: makeUpdateFillBlanks({ fillBlanks: repository }),
    remove: makeDeleteFillBlanks({ fillBlanks: repository }),
  }
}

async function expectStatus(promise: Promise<unknown>, status: number) {
  const error = await promise.then(() => null, (reason: unknown) => reason)
  expect(error).toBeInstanceOf(AppError)
  expect((error as AppError).status).toBe(status)
}

describe('заполнение пропусков: use-cases', () => {
  it('create: 22-символьный shareToken, публичность по умолчанию и isPublic=false для копии', async () => {
    const { create, records } = setup()
    const created = await create(TEACHER, INPUT)
    await create(TEACHER, INPUT, { isPublic: false })

    expect(created.shareToken).toHaveLength(SHARE_TOKEN_LENGTH)
    expect(records.map((record) => record.isPublic)).toEqual([true, false])
  })

  it('create повторяет попытку при коллизии shareToken и падает после 2 коллизий', async () => {
    const tokens = ['taken'.padEnd(SHARE_TOKEN_LENGTH, 'x'), 'fresh'.padEnd(SHARE_TOKEN_LENGTH, 'y')]
    let index = 0
    const { create } = setup({ takenTokens: [tokens[0]!] }, () => tokens[index++]!)

    const created = await create(TEACHER, INPUT)
    expect(created.shareToken).toBe(tokens[1])

    const alwaysTaken = setup({ takenTokens: [tokens[0]!] }, () => tokens[0]!)
    await expect(alwaysTaken.create(TEACHER, INPUT)).rejects.toThrow('Could not generate a unique share token')
  })

  it('create отклоняет неизвестный раздел (400), ничего не записано', async () => {
    const { create, records } = setup()

    await expectStatus(create(TEACHER, { ...INPUT, group: 'missing' }), BAD_REQUEST_STATUS)
    expect(records).toHaveLength(0)
  })

  it('create: удалённый учитель (referenceMissing при существующей группе) даёт 401', async () => {
    const { create } = setup({ deletedTeachers: [TEACHER] })

    const error = await create(TEACHER, INPUT).then(() => null, (e: unknown) => e)
    expect(error).toBeInstanceOf(UnauthorizedError)
  })

  it(`create на ${MAX_ACTIVITIES_PER_TEACHER}-м задании даёт 409`, async () => {
    const { create } = setup({ otherActivities: { [TEACHER]: MAX_ACTIVITIES_PER_TEACHER - 1 } })

    await expect(create(TEACHER, INPUT)).resolves.toBeDefined()
    await expectStatus(create(TEACHER, INPUT), CONFLICT_STATUS)
  })

  it('get чужого задания даёт 404', async () => {
    const { create, get } = setup()
    const created = await create(TEACHER, INPUT)

    await expectStatus(get(OTHER_TEACHER, created.id), NOT_FOUND_STATUS)
    await expect(get(TEACHER, created.id)).resolves.toMatchObject({ segments: INPUT.segments, blanks: INPUT.blanks })
  })

  it('update и delete чужого — 404, запись не изменена', async () => {
    const { create, get, update, remove } = setup()
    const created = await create(TEACHER, INPUT)

    await expectStatus(update(OTHER_TEACHER, created.id, { ...INPUT, title: 'Чужое' }), NOT_FOUND_STATUS)
    await expectStatus(remove(OTHER_TEACHER, created.id), NOT_FOUND_STATUS)
    expect((await get(TEACHER, created.id)).title).toBe(INPUT.title)
  })

  it('update проверяет группу (400), заменяет содержимое, delete скрывает задание', async () => {
    const { create, get, update, remove } = setup()
    const created = await create(TEACHER, INPUT)

    await expectStatus(update(TEACHER, created.id, { ...INPUT, group: 'missing' }), BAD_REQUEST_STATUS)

    const updated = await update(TEACHER, created.id, {
      ...INPUT,
      segments: ['Города: ', ', ', ' и ', '.'],
      blanks: ['Париж', 'Лион', 'Ницца'],
    })
    expect(updated.blanks).toEqual(['Париж', 'Лион', 'Ницца'])

    await remove(TEACHER, created.id)
    await expectStatus(get(TEACHER, created.id), NOT_FOUND_STATUS)
  })
})
