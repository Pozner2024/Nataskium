import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlayRankOrderResponse } from '@/entities/rank-order'
import { PLAYER_MOVE_KEY } from '@/features/play-session'
import RankOrderPlay from './RankOrderPlay.vue'

vi.mock('@/entities/quiz', () => ({ playApi: { get: vi.fn(), check: vi.fn(), finish: vi.fn() } }))
vi.mock('@/entities/rank-order', () => ({ rankOrderPlayApi: { check: vi.fn(), finish: vi.fn() } }))

const CARD_HEIGHT = 100
const createRankOrder = (): PlayRankOrderResponse => ({
  type: 'rankorder', title: 'Планеты', showAnswers: true, isGraded: false, version: 'v1', timer: { mode: 'none' }, introTheme: 'butterfly',
  prompt: '', startLabel: '', endLabel: '',
  items: ['Земля', 'Меркурий', 'Венера'].map(text => ({ text, imageUrl: null })),
})

// Вёрстки в тестах нет: карточки стоят столбиком, перетаскиваемая сдвинута своим transform
function placeCards() {
  const place = (element: Element) => [...element.parentElement!.children].indexOf(element) * CARD_HEIGHT
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
    return place(this)
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const shift = Number(/translateY\((-?[\d.]+)px\)/.exec(this.style.transform)?.[1] ?? 0)
    return new DOMRect(0, place(this) + shift, CARD_HEIGHT, CARD_HEIGHT)
  })
}

async function mountBoard() {
  const onMove = vi.fn()
  const wrapper = await mountSuspended(RankOrderPlay, {
    props: { source: { kind: 'share', token: 'abcdefghijklmnopqrstuv' }, initial: createRankOrder() },
    global: { provide: { [PLAYER_MOVE_KEY as symbol]: onMove } },
  })
  unmount = () => wrapper.unmount()
  await flushPromises()
  const cards = () => wrapper.findAll('.rank-order-board__card')
  const order = () => cards().map(card => card.get('.rank-order-board__text').text())
  return { onMove, cards, order }
}

async function pointer(type: string, clientY: number) {
  window.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientY }))
  await flushPromises()
}

// Карточка сдвигается после события, поэтому соседа обгоняет на следующем движении, как у живого пальца
async function moveTo(clientY: number) {
  await pointer('pointermove', clientY)
  await pointer('pointermove', clientY)
}

let unmount: (() => void) | undefined

describe('RankOrderPlay сообщает проигрывателю о перестановке', () => {
  afterEach(() => {
    unmount?.()
    unmount = undefined
    vi.restoreAllMocks()
  })

  it('стрелка — одно сообщение на одно нажатие', async () => {
    const { onMove, cards, order } = await mountBoard()
    await cards()[1]!.findAll('.rank-order-board__arrow')[0]!.trigger('click')
    expect(order()).toEqual(['Меркурий', 'Земля', 'Венера'])
    expect(onMove).toHaveBeenCalledOnce()
  })

  it('перетаскивание через две карточки — одно сообщение, когда карточку отпустили', async () => {
    placeCards()
    const { onMove, cards, order } = await mountBoard()
    await cards()[0]!.trigger('pointerdown', { pointerId: 1, button: 0, clientY: 50 })
    await moveTo(160)
    await moveTo(270)
    expect(order()).toEqual(['Меркурий', 'Венера', 'Земля'])
    expect(onMove).not.toHaveBeenCalled()
    await pointer('pointerup', 270)
    expect(onMove).toHaveBeenCalledOnce()
  })

  it('карточку взяли и вернули на место — сообщения нет', async () => {
    placeCards()
    const { onMove, cards, order } = await mountBoard()
    await cards()[0]!.trigger('pointerdown', { pointerId: 1, button: 0, clientY: 50 })
    await moveTo(160)
    expect(order()).toEqual(['Меркурий', 'Земля', 'Венера'])
    await moveTo(40)
    await pointer('pointerup', 40)
    expect(order()).toEqual(['Земля', 'Меркурий', 'Венера'])
    expect(onMove).not.toHaveBeenCalled()
  })
  it.each(['touch', 'pen'])('%s: карточку берут только за точки, свайп по ней самой порядок не меняет', async (pointerType) => {
    placeCards()
    const { cards, order } = await mountBoard()
    await cards()[0]!.get('.rank-order-board__text').trigger('pointerdown', { pointerId: 1, pointerType, button: 0, clientY: 50 })
    await moveTo(160)
    await pointer('pointerup', 160)
    expect(order()).toEqual(['Земля', 'Меркурий', 'Венера'])

    await cards()[0]!.get('.rank-order-board__handle').trigger('pointerdown', { pointerId: 1, pointerType, button: 0, clientY: 50 })
    await moveTo(160)
    await pointer('pointerup', 160)
    expect(order()).toEqual(['Меркурий', 'Земля', 'Венера'])
  })

  it('мышь берёт карточку за любое место', async () => {
    placeCards()
    const { cards, order } = await mountBoard()
    await cards()[0]!.get('.rank-order-board__text').trigger('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientY: 50 })
    await moveTo(160)
    await pointer('pointerup', 160)
    expect(order()).toEqual(['Меркурий', 'Земля', 'Венера'])
  })
})
