export async function loadImage(source: string, signal: AbortSignal): Promise<HTMLImageElement> {
  const image = new Image()
  // Пустой адрес обрывает загрузку, и decode() завершается ошибкой
  const cancel = () => image.removeAttribute('src')
  signal.addEventListener('abort', cancel, { once: true })
  image.src = source
  try {
    await image.decode()
  } finally {
    signal.removeEventListener('abort', cancel)
    signal.throwIfAborted()
  }
  return image
}
