// Базовый конфиг генерирует модуль @nuxt/eslint в .nuxt (nuxt prepare / nuxt dev)
import { dirname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import withNuxt from './.nuxt/eslint.config.mjs'

const sourceRoot = fileURLToPath(new URL('./src/', import.meta.url))
const layers = ['shared', 'entities', 'features', 'widgets', 'pages']

const layerImports = {
  meta: {
    schema: [],
    messages: { boundary: 'Импортируйте код своего слайса или слоя ниже по ФСД.' },
  },
  create(context) {
    if (/\.test\.[cm]?[jt]sx?$/.test(context.filename)) return {}
    const [layer, slice] = relative(sourceRoot, context.filename).split(sep)
    const level = layers.indexOf(layer)
    if (level < 0) return {}

    function check(node) {
      const source = node.source?.value
      if (typeof source !== 'string') return
      const target = source.startsWith('@/')
        ? source.slice(2)
        : source.startsWith('.') ? relative(sourceRoot, resolve(dirname(context.filename), source)).split(sep).join('/') : ''
      const [targetLayer, targetSlice, internal] = target.split('/')
      const targetLevel = layers.indexOf(targetLayer)
      const deepImport = source.startsWith('.') && targetLevel >= 0 && targetLevel < level && internal !== undefined
      if (deepImport || targetLevel > level || (
        targetLevel === level && level > 0 && (layer === 'pages' || targetSlice !== slice)
      )) {
        context.report({ node: node.source, messageId: 'boundary' })
      }
    }

    return { ImportDeclaration: check, ImportExpression: check, ExportNamedDeclaration: check, ExportAllDeclaration: check }
  },
}

export default withNuxt({
  plugins: { fsd: { rules: { 'layer-imports': layerImports } } },
  rules: {
    'fsd/layer-imports': 'error',
    // ФСД: импорт слайса только через его index.ts, без заглядывания внутрь (для shared допустим 1-й уровень сегментов: @/shared/<segment>)
    'no-restricted-imports': ['error', {
      patterns: [{
        group: ['@/widgets/*/*', '@/features/*/*', '@/entities/*/*', '@/shared/*/*'],
        message: 'Импортируйте через index.ts слайса или сегмента shared: @/widgets/<slice>, @/shared, @/shared/<segment> и т.д.',
      }],
    }],
  },
})
