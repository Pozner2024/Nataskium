// Карта контактных теней у подножия зданий в координатах земли: байт — сила тени в точке
export const CONTACT_MAP_WIDTH = 1280
export const CONTACT_MAP_HEIGHT = 4096

const PIXELS_PER_UNIT = 32
const STREET_HALF_WIDTH = 20
const STREET_LENGTH = 128
const SHADOW_SPAN = 3 * PIXELS_PER_UNIT
const MAX_BYTE = 255
// Шаг таблицы — 1/16 пикселя: соседние ячейки отличаются не больше чем на пару градаций
const TABLE_STEPS_PER_PIXEL = 16
const MAX_DISTANCE = Math.ceil(SHADOW_SPAN * Math.SQRT2) + 1
const BISECTION_STEPS = 60

export type ContactBody = { round: boolean; x: number; z: number; width: number; length: number }

function shadeAt(distance: number): number {
  const d = distance / PIXELS_PER_UNIT
  return Math.round((.63*Math.exp(-d*15)+.37*Math.exp(-d*1.74))*MAX_BYTE)
}

// limits[shade] — наибольшее расстояние, на котором тень ещё не слабее shade
function shadeLimits(): Float64Array {
  return Float64Array.from({ length: MAX_BYTE+1 }, (_,shade) => {
    if (shade === 0) return Infinity
    let near = 0, far = MAX_DISTANCE
    for (let step=0; step<BISECTION_STEPS; step++) {
      const middle = (near+far)/2
      if (shadeAt(middle) >= shade) near = middle
      else far = middle
    }
    return near
  })
}

// Экспонента на каждую точку каждого здания занимала главный поток почти на секунду. Тень с расстоянием только
// слабеет, поэтому в строке достаточно найти ближайшее здание и один раз взять готовую градацию из таблицы
export function bakeContactMap(bodies: readonly ContactBody[]): Uint8Array {
  const data = new Uint8Array(CONTACT_MAP_WIDTH*CONTACT_MAP_HEIGHT)
  const limits = shadeLimits()
  const table = Uint8Array.from({ length: MAX_DISTANCE*TABLE_STEPS_PER_PIXEL+1 }, (_,i) => shadeAt(i/TABLE_STEPS_PER_PIXEL))
  const nearest = new Float64Array(CONTACT_MAP_WIDTH)
  const shapes = bodies.filter(({ z }) => z <= STREET_LENGTH).map(({ round, x, z, width, length }) => {
    const cx = (x+STREET_HALF_WIDTH)*PIXELS_PER_UNIT, cz = (z+length/2)*PIXELS_PER_UNIT
    const rx = width/2*PIXELS_PER_UNIT, rz = length/2*PIXELS_PER_UNIT
    return {
      round, cx, cz, rx, rz,
      left: Math.max(0,Math.floor(cx-rx-SHADOW_SPAN)), right: Math.min(CONTACT_MAP_WIDTH,cx+rx+SHADOW_SPAN),
      top: Math.max(0,Math.floor(cz-rz-SHADOW_SPAN)), bottom: Math.min(CONTACT_MAP_HEIGHT,cz+rz+SHADOW_SPAN),
    }
  }).filter(({ left, right }) => left < right)

  for (let j=0; j<CONTACT_MAP_HEIGHT; j++) {
    nearest.fill(Infinity)
    for (const { round, cx, cz, rx, rz, left, right, top, bottom } of shapes) {
      if (j < top || j >= bottom) continue
      const dz = Math.abs(j+.5-cz)
      const outsideZ = Math.max(0,dz-rz)
      for (let i=left; i<right; i++) {
        const dx = Math.abs(i+.5-cx)
        const outsideX = dx > rx ? dx-rx : 0
        const distance = round ? Math.sqrt(dx*dx+dz*dz)-rx : Math.sqrt(outsideX*outsideX+outsideZ*outsideZ)
        if (distance < (nearest[i] ?? 0)) nearest[i] = distance
      }
    }
    for (let i=0; i<CONTACT_MAP_WIDTH; i++) {
      const distance = Math.max(0,nearest[i] ?? 0)
      if (distance >= MAX_DISTANCE) continue
      let shade = table[Math.floor(distance*TABLE_STEPS_PER_PIXEL)] ?? 0
      while (distance > (limits[shade] ?? Infinity)) shade--
      data[j*CONTACT_MAP_WIDTH+i] = shade
    }
  }
  return data
}
