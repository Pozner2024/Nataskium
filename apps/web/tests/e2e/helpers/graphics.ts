// Тесты идут без видеокарты, а сцены на программном WebGL не показываются. Здесь он выдаёт себя за настоящий.
// Функция выполняется в браузере: page.addInitScript(pretendHardware) или page.evaluate(pretendHardware)
export function pretendHardware() {
  const UNMASKED_RENDERER_WEBGL = 0x9246
  const { getContext } = HTMLCanvasElement.prototype
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
    return Reflect.apply(getContext, this, [type, { ...options, failIfMajorPerformanceCaveat: false }])
  } as typeof getContext
  const { getParameter } = WebGL2RenderingContext.prototype
  WebGL2RenderingContext.prototype.getParameter = function (name: number) {
    const isRenderer = name === UNMASKED_RENDERER_WEBGL || name === WebGL2RenderingContext.RENDERER
    return isRenderer ? 'Test GPU' : Reflect.apply(getParameter, this, [name])
  }
}
