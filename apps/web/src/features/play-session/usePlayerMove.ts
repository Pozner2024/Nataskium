import { inject } from 'vue'
import { PLAYER_MOVE_KEY } from './playerKeys'

// Без проигрывателя (тесты, страницы без интро) — пустая функция
export function usePlayerMove(): () => void {
  return inject(PLAYER_MOVE_KEY, () => {})
}
