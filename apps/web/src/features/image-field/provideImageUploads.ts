import { computed, provide, shallowReactive, type InjectionKey } from 'vue'

export const IMAGE_UPLOADS_KEY: InjectionKey<(key: symbol, active: boolean) => void> = Symbol('image-uploads')

export function provideImageUploads() {
  const uploads = shallowReactive(new Set<symbol>())
  provide(IMAGE_UPLOADS_KEY, (key, active) => {
    if (active) uploads.add(key)
    else uploads.delete(key)
  })
  return computed(() => uploads.size > 0)
}
