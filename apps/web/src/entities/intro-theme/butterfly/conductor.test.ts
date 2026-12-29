import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createConductor } from './conductor'
import type { Film } from './film'

const DURATION = 16
let now = 0
let nextId = 0
let queue = new Map<number, FrameRequestCallback>()

function createFilm() {
  return { resize: vi.fn<Film['resize']>(), draw: vi.fn<Film['draw']>() }
}

function conduct(film: ReturnType<typeof createFilm>) {
  return createConductor(film as unknown as Film, { clientWidth: 390, clientHeight: 844 } as HTMLElement)
}

// Экран показывает кадры через равные промежутки
function play(frames: number, frameMs: number) {
  for (let i = 0; i < frames; i++) {
    now += frameMs
    const callbacks = [...queue.values()]
    queue.clear()
    callbacks.forEach((callback) => callback(now))
  }
}

beforeEach(() => {
  now = 1000
  nextId = 0
  queue = new Map()
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    queue.set(++nextId, callback)
    return nextId
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => queue.delete(id))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('createConductor', () => {
  it('ведёт показ по часам: медленные кадры его не растягивают', () => {
    const film = createFilm()
    const onEnd = vi.fn()
    const started = conduct(film).run(DURATION, vi.fn(), onEnd, vi.fn())
    expect(started).toBe(1000)
    play(150, 100)
    expect(film.draw).toHaveBeenLastCalledWith(15)
    expect(onEnd).not.toHaveBeenCalled()
    play(15, 100)
    expect(onEnd).toHaveBeenCalledOnce()
    expect(queue.size).toBe(0)
  })

  it('на экране 120 Гц рисует не чаще 60 кадров в секунду', () => {
    const film = createFilm()
    const onTick = vi.fn()
    conduct(film).run(DURATION, onTick, vi.fn(), vi.fn())
    play(120, 1000 / 120)
    expect(onTick).toHaveBeenCalledTimes(120)
    expect(film.draw.mock.calls.length).toBeGreaterThanOrEqual(58)
    expect(film.draw.mock.calls.length).toBeLessThanOrEqual(62)
  })

  it('когда кадров мало, убирает размытие и снижает чёткость, но не ниже половины', () => {
    const film = createFilm()
    conduct(film).run(DURATION, vi.fn(), vi.fn(), vi.fn())
    play(150, 100)
    expect(film.resize.mock.calls.map(([, , scale, hasBlur]) => [scale, hasBlur])).toEqual([[1, true], [0.75, false], [0.5, false]])
  })

  it('меньше 8 кадров в секунду и в самом лёгком виде — сообщает, что показ не удался', () => {
    const film = createFilm()
    const [onEnd, onFail] = [vi.fn(), vi.fn()]
    conduct(film).run(DURATION, vi.fn(), onEnd, onFail)
    play(10, 500)
    expect(film.resize.mock.calls.map(([, , scale, hasBlur]) => [scale, hasBlur])).toEqual([[1, true], [0.5, false]])
    expect(onFail).toHaveBeenCalledOnce()
    expect(onEnd).not.toHaveBeenCalled()
    expect(now - 1000).toBeLessThan(DURATION * 1000)
    expect(queue.size).toBe(0)
  })

  it('одна долгая заминка показ не заканчивает', () => {
    const film = createFilm()
    const [onEnd, onFail] = [vi.fn(), vi.fn()]
    conduct(film).run(DURATION, vi.fn(), onEnd, onFail)
    play(1, 1500)
    play(60, 1000 / 60)
    expect(onEnd).not.toHaveBeenCalled()
    expect(onFail).not.toHaveBeenCalled()
    expect(film.resize).toHaveBeenCalledOnce()
  })

  it('одиночные паузы посреди плавного полёта чёткость не снижают', () => {
    const film = createFilm()
    conduct(film).run(DURATION, vi.fn(), vi.fn(), vi.fn())
    play(240, 1000 / 60)
    for (let i = 0; i < 4; i++) {
      play(1, 400)
      play(12, 1000 / 60)
    }
    expect(film.resize).toHaveBeenCalledOnce()
  })

  it('40 кадров в секунду чёткость не снижают', () => {
    const film = createFilm()
    conduct(film).run(DURATION, vi.fn(), vi.fn(), vi.fn())
    play(240, 1000 / 60)
    play(300, 1000 / 40)
    expect(film.resize).toHaveBeenCalledOnce()
  })

  it('медленный рисунок карандашом качество полёта не снижает', () => {
    const film = createFilm()
    conduct(film).run(DURATION, vi.fn(), vi.fn(), vi.fn())
    play(60, 1000 / 20)
    play(300, 1000 / 60)
    expect(film.resize).toHaveBeenCalledOnce()
  })

  it('ровные 30 кадров в секунду качество не снижают', () => {
    const film = createFilm()
    conduct(film).run(DURATION, vi.fn(), vi.fn(), vi.fn())
    play(300, 1000 / 30)
    expect(film.resize).toHaveBeenCalledOnce()
    expect(film.resize).toHaveBeenCalledWith(390, 844, 1, true)
  })

  it('новый размер применяется вместе со следующим кадром', () => {
    const film = createFilm()
    const conductor = conduct(film)
    conductor.draw(0)
    conductor.resize()
    expect(film.resize).toHaveBeenCalledOnce()
    conductor.draw(1)
    expect(film.resize).toHaveBeenCalledTimes(2)
  })

  it('остановленный показ больше не рисует, даже если остановлен из своего же кадра', () => {
    const film = createFilm()
    const conductor = conduct(film)
    const onEnd = vi.fn()
    conductor.run(DURATION, () => conductor.stop(), onEnd, vi.fn())
    play(5, 16)
    expect(film.draw).not.toHaveBeenCalled()
    expect(onEnd).not.toHaveBeenCalled()
    expect(queue.size).toBe(0)
  })

  it('ошибка отрисовки — показ не удался', () => {
    const film = createFilm()
    film.draw.mockImplementation(() => { throw new Error('нет видеокарты') })
    const [onEnd, onFail] = [vi.fn(), vi.fn()]
    conduct(film).run(DURATION, vi.fn(), onEnd, onFail)
    play(3, 16)
    expect(onFail).toHaveBeenCalledOnce()
    expect(onEnd).not.toHaveBeenCalled()
    expect(queue.size).toBe(0)
  })
})
