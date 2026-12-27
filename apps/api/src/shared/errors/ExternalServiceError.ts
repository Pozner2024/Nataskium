const FIRST_SUCCESS_STATUS = 200
const FIRST_REDIRECT_STATUS = 300

// Сбой внешнего сервиса (почта, позже Google): в логе — только сервис, операция и HTTP-статус.
// Тело ответа, адреса и ключи в ошибку не кладутся
export class ExternalServiceError extends Error {
  readonly service: string
  readonly status: number | null

  constructor(service: string, status: number | null) {
    super(`${service} request failed`)
    this.name = 'ExternalServiceError'
    this.service = service
    this.status = status
  }

  // Сервис ответил успехом, но ответ не подошёл: вызов выполнен и мог быть оплачен
  get wasAnswered(): boolean {
    return this.status !== null && this.status >= FIRST_SUCCESS_STATUS && this.status < FIRST_REDIRECT_STATUS
  }
}
