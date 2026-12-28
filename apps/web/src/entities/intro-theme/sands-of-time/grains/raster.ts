// Растеризатор глубины на процессоре: работает в воркере и не зависит от видеокарты
export type DepthMap = {
  width: number
  height: number
  // Больше — ближе к наблюдателю; -Infinity — пусто
  depth: Float32Array
  triangle: Int32Array
}

export function createDepthMap(width: number, height: number): DepthMap {
  return { width, height, depth: new Float32Array(width * height).fill(-Infinity), triangle: new Int32Array(width * height).fill(-1) }
}

// Вершины уже в пикселях; третье число линейно по экрану: у перспективы это 1 / расстояние
export function rasterize(map: DepthMap, screen: Float32Array, indices: Uint32Array | null, firstTriangle = 0) {
  const { width, height, depth, triangle } = map
  const count = (indices ? indices.length : screen.length / 3) / 3
  for (let t = 0; t < count; t++) {
    const a = (indices ? indices[t * 3]! : t * 3) * 3
    const b = (indices ? indices[t * 3 + 1]! : t * 3 + 1) * 3
    const c = (indices ? indices[t * 3 + 2]! : t * 3 + 2) * 3
    const ax = screen[a]!, ay = screen[a + 1]!, az = screen[a + 2]!
    const bx = screen[b]!, by = screen[b + 1]!, bz = screen[b + 2]!
    const cx = screen[c]!, cy = screen[c + 1]!, cz = screen[c + 2]!
    // NaN — вершина за спиной у камеры
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (!(Math.abs(area) > 1e-9)) continue
    const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5))
    const right = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))
    const top = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5))
    const bottom = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5))
    if (left > right || top > bottom) continue
    const inverse = 1 / area
    const ux = -(cy - ay) * inverse, uy = (cx - ax) * inverse
    const vx = (by - ay) * inverse, vy = -(bx - ax) * inverse
    // Доли вершин b и c в точке пикселя
    const stepU = -ux, stepV = -vx
    for (let y = top; y <= bottom; y++) {
      const py = y + 0.5 - ay
      let u = (left + 0.5 - ax) * stepU + py * -uy
      let v = (left + 0.5 - ax) * stepV + py * -vy
      let k = y * width + left
      for (let x = left; x <= right; x++, k++, u += stepU, v += stepV) {
        if (u < 0 || v < 0 || u + v > 1) continue
        const z = az + u * (bz - az) + v * (cz - az)
        if (z <= depth[k]!) continue
        depth[k] = z
        triangle[k] = firstTriangle + t
      }
    }
  }
}
