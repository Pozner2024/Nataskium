type SwitchSource = { id: string; updatedAt: Date }

// Случайный порядок после смены шаблона зависит только от id: иначе сохранение без правки вопросов
// перемешало бы начатую игру, а её версия осталась бы прежней, и ответы молча проверились бы неверно
export const templateSeedKey = ({ id }: Pick<SwitchSource, 'id'>): string => id

// Кэш хранит и содержимое, и название с темой, поэтому обновляется при любом сохранении
export const switchCacheKey = ({ id, updatedAt }: SwitchSource): string => `${id}:${updatedAt.toISOString()}`
