// Только для apps/api и packages/shared: у apps/web свой конфиг
import { dirname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import tsParser from '@typescript-eslint/parser'

const apiSource = fileURLToPath(new URL('./apps/api/src/', import.meta.url))
// Слой → слои своей фичи, которые он не импортирует. Собирает их вместе только app.ts
const FORBIDDEN_LAYERS = {
  application: ['infrastructure', 'presentation'],
  infrastructure: ['presentation'],
  presentation: ['infrastructure'],
}

const apiLayerImports = {
  meta: {
    schema: [],
    messages: {
      layer: 'Слой {{layer}} не импортирует {{target}}: зависимость передаёт app.ts.',
      feature: 'Фича не импортирует другую фичу: общий код — в shared, связывает их app.ts.',
      shared: 'shared не импортирует фичи.',
    },
  },
  create(context) {
    const [root, feature, featureLayer] = relative(apiSource, context.filename).split(sep)
    const layer = root === 'shared' ? feature : featureLayer

    function check(node) {
      const source = node.source?.value
      if (typeof source !== 'string' || !source.startsWith('.')) return
      const [targetRoot, targetFeature, targetLayer] = relative(apiSource, resolve(dirname(context.filename), source)).split(sep)
      if (targetRoot === 'shared' && FORBIDDEN_LAYERS[layer]?.includes(targetFeature)) {
        context.report({ node: node.source, messageId: 'layer', data: { layer, target: targetFeature } })
      }
      if (targetRoot !== 'features') return
      if (root === 'shared') context.report({ node: node.source, messageId: 'shared' })
      if (root !== 'features') return
      if (targetFeature !== feature) context.report({ node: node.source, messageId: 'feature' })
      else if (FORBIDDEN_LAYERS[layer]?.includes(targetLayer)) {
        context.report({ node: node.source, messageId: 'layer', data: { layer, target: targetLayer } })
      }
    }

    return { ImportDeclaration: check, ImportExpression: check, ExportNamedDeclaration: check, ExportAllDeclaration: check }
  },
}

export default [
  { ignores: ['apps/api/src/generated/**'] },
  {
    files: ['apps/api/**/*.ts', 'packages/shared/**/*.ts'],
    languageOptions: { parser: tsParser },
    rules: {
      'eqeqeq': 'error',
      'no-debugger': 'error',
      // args: 'none' — ядровое правило принимает параметры в типах функций за неиспользуемые
      'no-unused-vars': ['error', { args: 'none' }],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-restricted-syntax': ['error', {
        selector: 'TSAnyKeyword',
        message: 'any запрещён: используйте конкретный тип или unknown с валидацией Zod',
      }],
    },
  },
  {
    files: ['apps/api/src/**/*.ts'],
    plugins: { api: { rules: { 'layer-imports': apiLayerImports } } },
    rules: { 'api/layer-imports': 'error' },
  },
]
