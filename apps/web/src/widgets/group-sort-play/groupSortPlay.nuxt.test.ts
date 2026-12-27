import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { groupSortPlayApi, type PlayGroupSortResponse } from '@/entities/group-sort'
import { playApi } from '@/entities/quiz'
import { ApiError } from '@/shared'
import GroupSortPlay from './GroupSortPlay.vue'
import { useGroupSortPlayStore } from './store'
import { useGroupSortDrag, type DragSource, type DropTarget } from './useGroupSortDrag'

vi.mock('@/entities/quiz', () => ({
  playApi: { get: vi.fn(), check: vi.fn(), finish: vi.fn() },
}))

vi.mock('@/entities/group-sort', () => ({
  groupSortPlayApi: { finish: vi.fn() },
}))

const SOURCE = { kind: 'share', token: 'abcdefghijklmnopqrstuv' } as const
const mounted: { unmount: () => void }[] = []

function makeGroupSort(overrides: Partial<PlayGroupSortResponse> = {}): PlayGroupSortResponse {
  return {
    type: 'groupsort',
    title: 'Фрукты и овощи',
    showAnswers: true,
    version: 'v1',
    timer: { mode: 'stopwatch' },
    introTheme: 'nataskium-night',
    groups: ['Фрукты', 'Овощи'],
    items: ['Яблоко', 'Морковь', 'Груша'],
    ...overrides,
  }
}

const FINISH_RESPONSE = {
  result: {
    correctCount: 2,
    partialCount: 0,
    totalCount: 3,
    percent: 67,
    grade: '7',
  },
  review: [
    { item: 'Яблоко', correct: true, correctGroupIndex: 0 },
    { item: 'Морковь', correct: true, correctGroupIndex: 1 },
    { item: 'Груша', correct: false, correctGroupIndex: 0 },
  ],
}

function makeRect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect
}

function makeElement(rect: DOMRect): HTMLElement {
  const el = document.createElement('div')
  el.getBoundingClientRect = () => rect
  return el
}

function pointerEvent(type: string, x: number, y: number, pointerId = 1, button = 0): PointerEvent {
  return new PointerEvent(type, {
    clientX: x,
    clientY: y,
    pointerId,
    button,
    pointerType: 'mouse',
    bubbles: true,
    cancelable: true,
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date'],
  })
  vi.setSystemTime(new Date('2026-12-20T12:00:00Z'))
})

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  useGroupSortPlayStore().dispose()
  vi.useRealTimers()
})

describe('useGroupSortPlayStore', () => {
  it('обрабатывает ошибки загрузки (404, 409, сеть) и повтор через retry', async () => {
    const store = useGroupSortPlayStore()

    vi.mocked(playApi.get).mockRejectedValueOnce(new ApiError(404))
    await store.load(SOURCE)
    expect(store.status).toBe('notFound')

    vi.mocked(playApi.get).mockRejectedValueOnce(new ApiError(409))
    await store.load(SOURCE)
    expect(store.status).toBe('changed')

    vi.mocked(playApi.get).mockRejectedValueOnce(new Error('network'))
    await store.load(SOURCE)
    expect(store.status).toBe('failed')

    vi.mocked(playApi.get).mockResolvedValueOnce(makeGroupSort())
    await store.retry()
    expect(store.status).toBe('ready')
    expect(store.pool).toEqual([0, 1, 2])
  })

  it('раскладывает карточки по группам, возвращает в пул и отправляет результат через check', async () => {
    const store = useGroupSortPlayStore()
    await store.load(SOURCE, makeGroupSort())
    vi.mocked(groupSortPlayApi.finish).mockResolvedValueOnce(FINISH_RESPONSE)

    store.pickItem(0)
    expect(store.picked).toBe(0)
    store.pickItem(0)
    expect(store.picked).toBeNull()

    expect(store.placeItem(0, 0)).toBe(true)
    expect(store.placeItem(0, 0)).toBe(false)
    expect(store.placeItem(0, 99)).toBe(false)
    expect(store.itemsInGroup(0)).toEqual([0])
    expect(store.canCheck).toBe(false)

    expect(store.returnItem(0)).toBe(true)
    expect(store.returnItem(0)).toBe(false)
    expect(store.pool).toEqual([0, 1, 2])

    store.placeItem(0, 0)
    store.placeItem(1, 1)
    store.placeItem(2, 1)
    expect(store.isComplete).toBe(true)
    expect(store.canCheck).toBe(true)

    vi.advanceTimersByTime(7000)
    await store.check()

    expect(groupSortPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: [
        { item: 'Яблоко', groupIndex: 0 },
        { item: 'Морковь', groupIndex: 1 },
        { item: 'Груша', groupIndex: 1 },
      ],
    })
    expect(store.phase).toBe('result')
    expect(store.result).toEqual(FINISH_RESPONSE.result)
    expect(store.review).toHaveLength(3)
    expect(store.elapsedSeconds).toBe(7)
  })

  it('expire снимает выбор и завершает игру с частичными ответами, а pauseClock удерживает время', async () => {
    const store = useGroupSortPlayStore()
    await store.load(SOURCE, makeGroupSort({ timer: { mode: 'limit', seconds: 30 } }))
    vi.mocked(groupSortPlayApi.finish).mockResolvedValueOnce({ result: FINISH_RESPONSE.result })

    vi.advanceTimersByTime(4000)
    store.pauseClock()
    expect(store.elapsedSeconds).toBe(4)
    vi.advanceTimersByTime(10_000)
    store.resumeClock()
    expect(store.elapsedSeconds).toBeNull()

    store.pickItem(1)
    store.placeItem(0, 0)
    store.pickItem(2)
    await store.expire()

    expect(store.timedOut).toBe(true)
    expect(store.picked).toBeNull()
    expect(store.phase).toBe('result')
    expect(groupSortPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: [
        { item: 'Яблоко', groupIndex: 0 },
        { item: 'Морковь', groupIndex: null },
        { item: 'Груша', groupIndex: null },
      ],
    })
  })
})

describe('useGroupSortDrag', () => {
  it('поднимает карточку после порога, переносит в группу, гасит клик и отменяется по Escape', async () => {
    const trayEl = makeElement(makeRect(0, 0, 300, 100))
    const group0 = makeElement(makeRect(0, 120, 140, 140))
    const group1 = makeElement(makeRect(160, 120, 140, 140))
    const tray = ref<HTMLElement | null>(trayEl)
    const isLocked = ref(false)
    const onLift = vi.fn()
    const onDrop = vi.fn<(source: DragSource, target: DropTarget | null) => void>()

    const scope = effectScope()
    try {
      const drag = scope.run(() =>
        useGroupSortDrag({
          tray,
          groups: () => [group0, group1],
          isLocked,
          onLift,
          onDrop,
        }),
      )!

      // Движение меньше порога не поднимает карточку
      drag.startPress(pointerEvent('pointerdown', 20, 20), { item: 0, fromGroup: null })
      window.dispatchEvent(pointerEvent('pointermove', 24, 23))
      expect(drag.dragged.value).toBeNull()

      // Перетаскивание в первую группу
      window.dispatchEvent(pointerEvent('pointermove', 60, 160))
      expect(onLift).toHaveBeenCalledWith({ item: 0, fromGroup: null })
      expect(drag.over.value).toEqual({ kind: 'group', index: 0 })

      window.dispatchEvent(pointerEvent('pointerup', 60, 160))
      expect(onDrop).toHaveBeenCalledWith({ item: 0, fromGroup: null }, { kind: 'group', index: 0 })
      expect(drag.dragged.value).toBeNull()
      expect(drag.consumeClick()).toBe(true)
      expect(drag.consumeClick()).toBe(false)

      // Отмена перетаскивания по Escape не вызывает onDrop
      drag.startPress(pointerEvent('pointerdown', 60, 160), { item: 0, fromGroup: 0 })
      window.dispatchEvent(pointerEvent('pointermove', 50, 50))
      expect(drag.over.value).toEqual({ kind: 'tray' })
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      expect(drag.dragged.value).toBeNull()
      window.dispatchEvent(pointerEvent('pointerup', 50, 50))
      expect(onDrop).toHaveBeenCalledTimes(1)

      // Блокировка во время drag отменяет перетаскивание
      drag.startPress(pointerEvent('pointerdown', 20, 20), { item: 1, fromGroup: null })
      window.dispatchEvent(pointerEvent('pointermove', 200, 160))
      expect(drag.dragged.value).not.toBeNull()
      isLocked.value = true
      await nextTick()
      expect(drag.dragged.value).toBeNull()
    } finally {
      scope.stop()
    }
  })
})

describe('GroupSortPlay (тап-сортировка, Escape и результат)', () => {
  it.each(['Enter', ' '])('клавиша «%s» на разложенной карточке доходит до самой карточки и не раскладывает её', async (key) => {
    const wrapper = await mountSuspended(GroupSortPlay, { props: { source: SOURCE, initial: makeGroupSort() } })
    mounted.push(wrapper)
    await flushPromises()
    const group = () => wrapper.findAll('.group-sort-board__group')[0]!
    const press = (element: Element) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      element.dispatchEvent(event)
      return event
    }

    await wrapper.findAll('.group-sort-board__pool .group-sort-board__chip')[0]!.trigger('click')
    await group().trigger('click')
    const placed = group().find('.group-sort-board__chip--placed')

    expect(press(placed.element).defaultPrevented).toBe(false)
  })

  it('сортирует карточки тапом, снимает выбор по Escape, возвращает карточку и показывает итог', async () => {
    vi.mocked(groupSortPlayApi.finish).mockResolvedValueOnce(FINISH_RESPONSE)

    const wrapper = await mountSuspended(GroupSortPlay, {
      props: { source: SOURCE, initial: makeGroupSort() },
    })
    mounted.push(wrapper)
    await flushPromises()

    // Выбор и снятие по Escape
    await wrapper.findAll('.group-sort-board__pool .group-sort-board__chip')[0]!.trigger('click')
    expect(wrapper.find('.group-sort-board__chip--picked').exists()).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(wrapper.find('.group-sort-board__chip--picked').exists()).toBe(false)

    // Разложить первую карточку в группу 0, затем вернуть кнопкой возврата
    const groups = wrapper.findAll('.group-sort-board__group')
    await wrapper.findAll('.group-sort-board__pool .group-sort-board__chip')[0]!.trigger('click')
    await groups[0]!.trigger('click')
    expect(wrapper.findAll('.group-sort-board__pool .group-sort-board__chip')).toHaveLength(2)

    await groups[0]!.find('.group-sort-board__chip--placed').trigger('click')
    await wrapper.find('.group-sort-board__return-btn').trigger('click')
    expect(wrapper.findAll('.group-sort-board__pool .group-sort-board__chip')).toHaveLength(3)

    // Разложить все 3 карточки и проверить
    for (const targetGroup of [0, 1, 1]) {
      await wrapper.findAll('.group-sort-board__pool .group-sort-board__chip')[0]!.trigger('click')
      await wrapper.findAll('.group-sort-board__group')[targetGroup]!.trigger('click')
    }

    const checkBtn = wrapper.find('.group-sort-board__check')
    expect(checkBtn.attributes('disabled')).toBeUndefined()
    await checkBtn.trigger('click')
    await flushPromises()

    expect(groupSortPlayApi.finish).toHaveBeenCalledWith(SOURCE, {
      version: 'v1',
      answers: [
        { item: 'Яблоко', groupIndex: 0 },
        { item: 'Морковь', groupIndex: 1 },
        { item: 'Груша', groupIndex: 1 },
      ],
    })
    expect(wrapper.find('.group-sort-result__percent').text()).toContain('67')
    expect(wrapper.findAll('.group-sort-result__item')).toHaveLength(3)
  })
})
