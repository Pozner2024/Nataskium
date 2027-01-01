const PHONE_SIDE = 500

// Телефон, в том числе на боку. Низкое окно ноутбука и слабый процессор сюда не входят
export function isPhoneScreen(): boolean {
  return Math.min(window.innerWidth, window.innerHeight) < PHONE_SIDE
}
