import { describe, expect, it } from 'vitest'
import {
  findAssistantAnswer,
  isHiddenAssistantRoute,
  parseKeywords,
  resolveAssistantContext,
  stripLocalePrefix,
} from './knowledgeBase'
import type { ResolvedAssistantArticle } from './types'

const SAMPLE_ARTICLES: ResolvedAssistantArticle[] = [
  {
    id: 'gradingScale',
    contexts: ['editor', 'library', 'home'],
    chip: 'Как настроить шкалу оценок?',
    title: 'Шкалы оценок: готовые и свои',
    answer: 'Выбери 10-балльную, 5-балльную, A–F или свою шкалу.',
    keywords: parseKeywords('шкал, оцен, балл, процент, своя'),
  },
  {
    id: 'resultsPrivacy',
    contexts: ['editor', 'teacher', 'library', 'home'],
    chip: 'Сохраняются ли результаты?',
    title: 'Приватность и результаты',
    answer: 'Результаты не сохраняются, учащийся видит их на экране.',
    keywords: parseKeywords('результат, сохран, журнал, приватн'),
  },
  {
    id: 'authHowToSignIn',
    contexts: ['auth'],
    chip: 'Как войти учителю?',
    title: 'Вход и регистрация',
    answer: 'Войти можно по почте и паролю или через Google.',
    keywords: parseKeywords('вход, войти, логин, google, пароль'),
  },
]

describe('stripLocalePrefix', () => {
  it('снимает префикс поддерживаемой локали и отбрасывает query/hash', () => {
    expect(stripLocalePrefix('/')).toBe('/')
    expect(stripLocalePrefix('/en')).toBe('/')
    expect(stripLocalePrefix('/en/library')).toBe('/library')
    expect(stripLocalePrefix('/de/teacher/quiz/42?tab=settings')).toBe('/teacher/quiz/42')
    expect(stripLocalePrefix('/fr/auth/login#form')).toBe('/auth/login')
    expect(stripLocalePrefix('/library/math')).toBe('/library/math')
  })
})

describe('isHiddenAssistantRoute', () => {
  it('скрывает виджет на страницах прохождения игры (включая локальные префиксы)', () => {
    expect(isHiddenAssistantRoute('/play/abc123')).toBe(true)
    expect(isHiddenAssistantRoute('/en/play/abc123')).toBe(true)
    expect(isHiddenAssistantRoute('/library/quiz/math-1')).toBe(true)
    expect(isHiddenAssistantRoute('/de/library/quiz/math-1')).toBe(true)
  })

  it('не скрывает виджет на остальных страницах', () => {
    expect(isHiddenAssistantRoute('/')).toBe(false)
    expect(isHiddenAssistantRoute('/library')).toBe(false)
    expect(isHiddenAssistantRoute('/library/math')).toBe(false)
    expect(isHiddenAssistantRoute('/teacher/quiz/new')).toBe(false)
  })
})

describe('resolveAssistantContext', () => {
  it('определяет контекст для всех 5 групп маршрутов и локалей', () => {
    expect(resolveAssistantContext('/')).toBe('home')
    expect(resolveAssistantContext('/en/games/quiz')).toBe('home')
    expect(resolveAssistantContext('/library')).toBe('library')
    expect(resolveAssistantContext('/fr/library/english')).toBe('library')
    expect(resolveAssistantContext('/teacher')).toBe('teacher')
    expect(resolveAssistantContext('/teacher/create')).toBe('teacher')
    expect(resolveAssistantContext('/de/teacher/ai')).toBe('teacher')
    expect(resolveAssistantContext('/teacher/settings')).toBe('teacher')
    expect(resolveAssistantContext('/teacher/quiz/new')).toBe('editor')
    expect(resolveAssistantContext('/en/teacher/combo/123')).toBe('editor')
    expect(resolveAssistantContext('/auth/login')).toBe('auth')
    expect(resolveAssistantContext('/fr/auth/reset-password')).toBe('auth')
  })
})

describe('findAssistantAnswer', () => {
  it('находит ответ по ключевым словам с нормализацией ё/е', () => {
    const match = findAssistantAnswer('Как настроить свою шкалу оценок?', SAMPLE_ARTICLES, 'editor')
    expect(match?.id).toBe('gradingScale')

    const yoMatch = findAssistantAnswer('Где журнал результатов?', SAMPLE_ARTICLES, 'teacher')
    expect(yoMatch?.id).toBe('resultsPrivacy')
  })

  it('возвращает null для пустого ввода и неизвестного вопроса', () => {
    expect(findAssistantAnswer('   ', SAMPLE_ARTICLES, 'home')).toBeNull()
    expect(findAssistantAnswer('Сколько планет в Солнечной системе?', SAMPLE_ARTICLES, 'home')).toBeNull()
  })

  it('отдаёт приоритет текущему контексту при равном счёте', () => {
    const tied: ResolvedAssistantArticle[] = [
      {
        id: 'createActivity',
        contexts: ['home'],
        chip: 'Тест',
        title: 'Статья А',
        answer: 'Ответ А',
        keywords: parseKeywords('таймер'),
      },
      {
        id: 'shareLink',
        contexts: ['editor'],
        chip: 'Тест',
        title: 'Статья Б',
        answer: 'Ответ Б',
        keywords: parseKeywords('таймер'),
      },
    ]

    expect(findAssistantAnswer('таймер', tied, 'editor')?.id).toBe('shareLink')
    expect(findAssistantAnswer('таймер', tied, 'home')?.id).toBe('createActivity')
  })

  it('нормализует диакритику для de и fr запросов', () => {
    const intlArticles: ResolvedAssistantArticle[] = [
      {
        id: 'gradingScale',
        contexts: ['editor'],
        chip: 'Comment régler le barème ?',
        title: 'Barèmes de notation',
        answer: 'Choisissez un barème.',
        keywords: parseKeywords('bareme, note'),
      },
      {
        id: 'authStudentNoAccount',
        contexts: ['auth'],
        chip: 'Brauchen Lernende ein Konto?',
        title: 'Ohne Registrierung',
        answer: 'Schüler brauchen kein Konto.',
        keywords: parseKeywords('schuler, konto'),
      },
    ]

    expect(findAssistantAnswer('Comment régler le barème ?', intlArticles, 'editor')?.id).toBe('gradingScale')
    expect(findAssistantAnswer('Brauchen Schüler ein Konto?', intlArticles, 'auth')?.id).toBe('authStudentNoAccount')
  })
})
