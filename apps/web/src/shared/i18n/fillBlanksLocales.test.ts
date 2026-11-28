import { describe, expect, it } from 'vitest'
import de from './locales/de'
import en from './locales/en'
import fr from './locales/fr'
import ru from './locales/ru'

type Tree = { [key: string]: string | Tree }

const LOCALES = { ru, en, de, fr }
const PLACEHOLDER = /\{(\w+)\}/g
const params = (text: string) => [...new Set([...text.matchAll(PLACEHOLDER)].map((match) => match[1]))].sort()

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((flat, [key, value]) => {
    const path = prefix === '' ? key : `${prefix}.${key}`
    return typeof value === 'string' ? { ...flat, [path]: value } : { ...flat, ...flatten(value, path) }
  }, {})
}

describe('локали «Заполнение пропусков»', () => {
  it('точные названия типа во всех 4 локалях', () => {
    expect(ru.gameTypes.fillblanks.name).toBe('Заполнение пропусков')
    expect(en.gameTypes.fillblanks.name).toBe('Fill in the blanks')
    expect(de.gameTypes.fillblanks.name).toBe('Lückentext')
    expect(fr.gameTypes.fillblanks.name).toBe('Texte à trous')
  })

  it.each(Object.entries(LOCALES))('%s: каждая форма | имеет одинаковые параметры {name} и не пуста', (_, locale) => {
    const sections: Tree = {
      gameTypes: locale.gameTypes.fillblanks,
      libraryBlanks: locale.library.blanks,
      playIntro: {
        fillBlanksType: locale.play.intro.fillBlanksType,
        fillBlanksHint: locale.play.intro.fillBlanksHint,
      },
      playRules: locale.play.rules.fillBlanks,
      fillBlanksPlay: locale.fillBlanksPlay,
      activitiesBlanks: locale.teacher.activities.blanks,
      fillBlanksSettings: locale.teacher.fillBlanksSettings,
      fillBlanksEditor: locale.teacher.fillBlanksEditor,
    }
    for (const [key, value] of Object.entries(flatten(sections))) {
      expect(value.trim(), key).not.toBe('')
      const forms = value.split('|')
      const expected = params(forms[0] ?? '')
      for (const form of forms) {
        expect(params(form), `${key}: ${form}`).toEqual(expected)
      }
    }
  })

  it('во французской локали перед : ? ! в новых ключах стоит неразрывный пробел', () => {
    const sections: Tree = {
      libraryBlanks: fr.library.blanks,
      playRules: fr.play.rules.fillBlanks,
      fillBlanksPlay: fr.fillBlanksPlay,
      activitiesBlanks: fr.teacher.activities.blanks,
      fillBlanksSettings: fr.teacher.fillBlanksSettings,
      fillBlanksEditor: fr.teacher.fillBlanksEditor,
    }
    for (const [key, value] of Object.entries(flatten(sections))) {
      expect(value, key).not.toMatch(/ [:?!]/)
    }
  })
})
