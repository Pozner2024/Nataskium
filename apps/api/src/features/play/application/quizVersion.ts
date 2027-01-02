import { createHmac } from 'node:crypto'
import type { ParsedActivity } from '@nataskium/shared/template-switch'
import { canonicalStringify } from '../../../shared/utils'

// Доменный префикс: тем же ключом подписаны устройства и токены.
// Номер v1 поднимать при правке packages/shared/template-switch: игра, открытая до выкладки, собралась бы при проверке иначе
const MAC_DOMAIN = 'play-version:v1:'

export type GameVersion = (activityId: string, activity: ParsedActivity) => string

// Всё, от чего зависят начатая игра и её проверка. Название, раздел и тема сюда не входят: их правка игру не сбрасывает.
// id нужен, чтобы версию нельзя было сравнить с версией своей копии с угаданными ответами
export function gameFingerprint(activityId: string, { settings, ...content }: ParsedActivity): string {
  const { showAnswers, shuffleQuestions, gradingScale, customGradingScale, timer } = settings
  return canonicalStringify({ activityId, content, showAnswers, shuffleQuestions, gradingScale, customGradingScale, timer })
}

// Версию видит гость, поэтому это HMAC, а не хэш: по хэшу догадки о скрытых ответах проверялись бы без сервера
export function makeGameVersion(hmacSecret: string): GameVersion {
  return (activityId, activity) =>
    createHmac('sha256', hmacSecret).update(MAC_DOMAIN + gameFingerprint(activityId, activity)).digest('base64url')
}

// Без подписи (источники, собранные не через app.ts) версия — время сохранения: игра сбросится лишний раз, но не проверится неверно
export const quizVersion = (quiz: { updatedAt: Date; version?: string }): string =>
  quiz.version ?? quiz.updatedAt.toISOString()
