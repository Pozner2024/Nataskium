import { describe, expect, it } from 'vitest'
import de from '../../shared/i18n/locales/de'
import en from '../../shared/i18n/locales/en'
import fr from '../../shared/i18n/locales/fr'
import ru from '../../shared/i18n/locales/ru'
import {
  ASSISTANT_ARTICLES,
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
    expect(resolveAssistantContext('/teacher/trash')).toBe('teacher')
    expect(resolveAssistantContext('/teacher/plan')).toBe('teacher')
    expect(resolveAssistantContext('/fr/teacher/activities/42/stats')).toBe('teacher')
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

const LOCALES = { ru, en, de, fr }

function resolveArticles(locale: keyof typeof LOCALES): ResolvedAssistantArticle[] {
  const texts = LOCALES[locale].natAssistant.articles
  return ASSISTANT_ARTICLES.map(({ id, contexts }) => ({ id, contexts, ...texts[id], keywords: parseKeywords(texts[id].keywords) }))
}

describe('тексты справки', () => {
  it.each(['ru', 'en', 'de', 'fr'] as const)('%s: вопрос с кнопки находит свой же ответ', (locale) => {
    const articles = resolveArticles(locale)
    for (const { id, chip } of articles) {
      expect(findAssistantAnswer(chip, articles, 'home')?.id, chip).toBe(id)
    }
  })

  it.each([
    ['ru', 'Как удалить задание?', 'trash'],
    ['ru', 'Как скрыть задание из библиотеки?', 'libraryVisibility'],
    ['ru', 'Где статистика по заданию?', 'activityReport'],
    ['ru', 'Как создать папку?', 'folders'],
    ['ru', 'Как создать кроссворд?', 'createActivity'],
    ['ru', 'Как создать свою шкалу?', 'gradingScale'],
    ['ru', 'Где взять QR-код?', 'shareLink'],
    ['ru', 'Как опубликовать задание в библиотеке?', 'libraryVisibility'],
    ['ru', 'Почему моего задания нет в библиотеке?', 'libraryVisibility'],
    ['ru', 'Как учащемуся войти в задание?', 'authStudentNoAccount'],
    ['ru', 'Как учащиеся входят в игру?', 'authStudentNoAccount'],
    ['ru', 'Учащийся не может войти', 'authStudentNoAccount'],
    ['ru', 'Как зарегистрировать учащихся?', 'authStudentNoAccount'],
    ['ru', 'Как войти через Google?', 'authHowToSignIn'],
    ['en', 'How do students log in?', 'authStudentNoAccount'],
    ['en', 'How do I reset statistics?', 'activityReport'],
    ['de', 'Wie melden sich Lernende an?', 'authStudentNoAccount'],
    ['de', 'Wie erstelle ich eine Aufgabe?', 'createActivity'],
    ['fr', 'Comment les élèves se connectent-ils ?', 'authStudentNoAccount'],
    ['fr', 'Les élèves doivent-ils se connecter ?', 'authStudentNoAccount'],
    ['en', 'How do I delete an activity?', 'trash'],
    ['en', 'How do I hide my activity from the library?', 'libraryVisibility'],
    ['de', 'Wie kann ich eine Aufgabe löschen?', 'trash'],
    ['de', 'Wie kann ich meine Aufgabe in der Bibliothek ausblenden?', 'libraryVisibility'],
    ['fr', 'Comment supprimer une activité ?', 'trash'],
    ['fr', 'Comment masquer mon activité dans la bibliothèque ?', 'libraryVisibility'],
  ] as const)('%s: «%s» → %s', (locale, question, expected) => {
    expect(findAssistantAnswer(question, resolveArticles(locale), 'teacher')?.id).toBe(expected)
  })

  // Готовый ответ был бы не о том: такие вопросы должны дойти до ИИ
  it.each([
    ['ru', 'Как сменить пароль?'],
    ['ru', 'Как удалить аккаунт?'],
    ['ru', 'Сколько заданий можно создать?'],
    ['ru', 'Увидят ли учащиеся правильные ответы?'],
    ['ru', 'Как включить таймер в задании?'],
    ['ru', 'Как удалить аккаунт Google?'],
    ['ru', 'Как подключить Google Classroom?'],
    ['ru', 'Можно ли ограничить вход по времени?'],
    ['ru', 'Что будет, если забыл сохранить?'],
    ['en', 'How do I hide correct answers?'],
    ['en', 'How do I hide the timer?'],
    ['en', 'Can I restore my account?'],
    ['en', 'How do I send feedback?'],
    ['de', 'Wie kann ich die richtigen Antworten verstecken?'],
    ['de', 'Wie viele Teile hat ein Puzzle?'],
    ['fr', 'Comment cacher les bonnes réponses ?'],
    ['fr', 'Comment masquer le minuteur ?'],
    ['fr', 'J’ai oublié d’enregistrer'],
    ['fr', 'Comment envoyer un message au support ?'],
    ['en', 'How do I change my password?'],
    ['en', 'Can students see the correct answers?'],
    ['de', 'Wie ändere ich mein Passwort?'],
    ['fr', 'Comment changer mon mot de passe ?'],
  ] as const)('%s: «%s» не получает готового ответа', (locale, question) => {
    expect(findAssistantAnswer(question, resolveArticles(locale), 'teacher')).toBeNull()
  })
})
