import { ASSISTANT_MAX_BUDGET_MS } from '@nataskium/shared/schemas'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import type { PrismaClient } from './generated/prisma/client'
import {
  AI_LIMITS,
  AI_ROUTES_BASE_PATH,
  makeAiRouter,
  makeGenerateActivity,
} from './features/ai'
import {
  ASSISTANT_LIMITS,
  ASSISTANT_ROUTES_BASE_PATH,
  makeAskAssistant,
  makeAssistantRouter,
} from './features/assistant'
import {
  AUTH_ROUTES_BASE_PATH,
  type AuthLimits,
  type EmailDelivery,
  type EmailSender,
  type GoogleIdentityProvider,
  type PasswordHasher,
  type TeacherImageFiles,
  makeAuthLimiters,
  makeAuthMailOutbox,
  makeAuthRouter,
  makeCancelGoogleReauth,
  makeCleanupExpiredAuthRecords,
  makeChangePassword,
  makeDeleteAccount,
  makeDeleteAccountWithGoogle,
  makeDeviceTrust,
  makeDurableEmailDelivery,
  makeGetMe,
  GOOGLE_LINK_TTL_MS,
  makeGoogleLink,
  makeGoogleSignIn,
  makeLogin,
  makeLogout,
  makeLogoutAll,
  makePasswordResetRepository,
  makePendingGoogleLinkRepository,
  makePendingGoogleReauthRepository,
  makePendingRegistrationRepository,
  makeRefreshSession,
  makeRefreshTokenRepository,
  makeRegister,
  makeRequestPasswordReset,
  makeResetPassword,
  makeStartGoogleReauth,
  makeTeacherRepository,
  makeTokenService,
  makeUpdateProfile,
  makeVerifyEmail,
} from './features/auth'
import {
  FOLDER_ROUTES_BASE_PATH,
  makeCreateFolder,
  makeDeleteFolder,
  makeFolderRepository,
  makeFolderRouter,
  makeListFolders,
  makeRenameFolder,
} from './features/folders'
import {
  LIBRARY_LIMITS,
  LIBRARY_PLAY_ROUTES_BASE_PATH,
  LIBRARY_ROUTES_BASE_PATH,
  makeFindLibraryShareToken,
  makeLibraryPlayRouter,
  makeLibraryRepository,
  makeLibraryRouter,
  makeListLibraryGroups,
  makeListLibraryQuizzes,
  makeTakeLibraryQuiz,
} from './features/library'
import {
  PLAY_LIMITS,
  PLAY_ROUTES_BASE_PATH,
  createSwitchCache,
  makeCheckAnagram,
  makeCheckAnswer,
  makeCheckCombo,
  makeCheckCrossword,
  makeCheckMissingLetters,
  makeCheckRankOrder,
  makeCheckShortAnswer,
  makeCheckTrueFalse,
  makeCheckWordSearch,
  makeFinishAnagram,
  makeFinishRankOrder,
  makeFinishCombo,
  makeFinishCrossword,
  makeFinishFillBlanks,
  makeFinishGroupSort,
  makeFinishMatching,
  makeFinishMissingLetters,
  makeFinishShortAnswer,
  makeFinishTrueFalse,
  makeFinishQuiz,
  makeFinishWordSearch,
  makeGetPlayActivity,
  makePlayActivityRepository,
  makePlayActivityResolver,
  makePlayRouter,
  makeResolveJoinCode,
  type PlayActivityResolver,
} from './features/play'
import {
  IMAGE_UPLOAD_LIMITS,
  QUIZ_IMAGE_ROUTES_BASE_PATH,
  makeCleanupImages,
  makeImageProcessor,
  listQuizImageIds,
  listTeacherImageIds,
  makeImageRouter,
  makeQuizImageRepository,
  makeImageDeletionQueue,
  makeImageWrites,
  makeUploadImage,
  quizImageKey,
} from './features/quiz-images'
import {
  QUIZ_LIMITS,
  QUIZ_ROUTES_BASE_PATH,
  makeConvertQuiz,
  makeCreateQuiz,
  makeDeleteQuiz,
  makeGetCompatibleTemplates,
  makeGetQuiz,
  makeListQuizzes,
  makeListTrashedQuizzes,
  makeMoveQuizToFolder,
  makePermanentDeleteQuiz,
  makePurgeDeletedQuizzes,
  makeQuizRepository,
  makeQuizRouter,
  makeRestoreQuiz,
  makeUpdateQuiz,
  type QuizImageFiles,
  type QuizTransaction,
} from './features/quizzes'
import {
  MATCHING_ROUTES_BASE_PATH,
  makeCreateMatching,
  makeDeleteMatching,
  makeGetMatching,
  makeMatchingRepository,
  makeMatchingRouter,
  makeUpdateMatching,
} from './features/matchings'
import {
  TRUE_FALSE_ROUTES_BASE_PATH,
  makeCreateTrueFalse,
  makeDeleteTrueFalse,
  makeGetTrueFalse,
  makeTrueFalseRepository,
  makeTrueFalseRouter,
  makeUpdateTrueFalse,
} from './features/trueFalse'
import {
  FILL_BLANKS_ROUTES_BASE_PATH,
  makeCreateFillBlanks,
  makeDeleteFillBlanks,
  makeFillBlanksRepository,
  makeFillBlanksRouter,
  makeGetFillBlanks,
  makeUpdateFillBlanks,
} from './features/fillBlanks'
import {
  GROUP_SORT_ROUTES_BASE_PATH,
  makeCreateGroupSort,
  makeDeleteGroupSort,
  makeGetGroupSort,
  makeGroupSortRepository,
  makeGroupSortRouter,
  makeUpdateGroupSort,
} from './features/groupSort'
import {
  ANAGRAM_ROUTES_BASE_PATH,
  makeAnagramRepository,
  makeAnagramRouter,
  makeCreateAnagram,
  makeDeleteAnagram,
  makeGetAnagram,
  makeUpdateAnagram,
} from './features/anagram'
import {
  FLIP_PAIRS_ROUTES_BASE_PATH,
  type FlipPairsTransaction,
  makeCreateFlipPairs,
  makeDeleteFlipPairs,
  makeFlipPairsRepository,
  makeFlipPairsRouter,
  makeGetFlipPairs,
  makeUpdateFlipPairs,
} from './features/flipPairs'
import {
  PUZZLE_ROUTES_BASE_PATH,
  type PuzzleTransaction,
  makeCreatePuzzle,
  makeDeletePuzzle,
  makeGetPuzzle,
  makePuzzleRepository,
  makePuzzleRouter,
  makeUpdatePuzzle,
} from './features/puzzle'
import {
  CROSSWORD_ROUTES_BASE_PATH,
  makeCreateCrossword,
  makeCrosswordRepository,
  makeCrosswordRouter,
  makeDeleteCrossword,
  makeGetCrossword,
  makeUpdateCrossword,
} from './features/crossword'
import {
  WORD_SEARCH_ROUTES_BASE_PATH,
  makeCreateWordSearch,
  makeDeleteWordSearch,
  makeGetWordSearch,
  makeUpdateWordSearch,
  makeWordSearchRepository,
  makeWordSearchRouter,
} from './features/wordSearch'
import {
  RANK_ORDER_ROUTES_BASE_PATH,
  type RankOrderTransaction,
  makeCreateRankOrder,
  makeDeleteRankOrder,
  makeGetRankOrder,
  makeRankOrderRepository,
  makeRankOrderRouter,
  makeUpdateRankOrder,
} from './features/rankOrder'
import {
  SHORT_ANSWER_ROUTES_BASE_PATH,
  type ShortAnswerTransaction,
  makeCreateShortAnswer,
  makeDeleteShortAnswer,
  makeGetShortAnswer,
  makeShortAnswerRepository,
  makeShortAnswerRouter,
  makeUpdateShortAnswer,
} from './features/shortAnswer'
import {
  MISSING_LETTERS_ROUTES_BASE_PATH,
  type MissingLettersTransaction,
  makeCreateMissingLetters,
  makeDeleteMissingLetters,
  makeGetMissingLetters,
  makeMissingLettersRepository,
  makeMissingLettersRouter,
  makeUpdateMissingLetters,
} from './features/missingLetters'
import {
  COMBO_ROUTES_BASE_PATH,
  type ComboTransaction,
  makeComboRepository,
  makeComboRouter,
  makeCreateCombo,
  makeDeleteCombo,
  makeGetCombo,
  makeUpdateCombo,
} from './features/combo'
import {
  makeGetActivityStats,
  makeRecordCompletionStats,
  makeResetActivityStats,
  makeStatsRepository,
} from './features/stats'
import type { Env } from './shared/config'
import { AppError } from './shared/errors'
import type { ActivityImageCopier } from './shared/application'
import type { ReserveAiBudget } from './shared/application/aiBudget'
import type { AiProvider } from './shared/application/aiProvider'
import { isSchemaReady, makeAiBudget, type ImageStorage } from './shared/infrastructure'
import { secureShuffle } from './shared/utils'
import {
  createRateLimiter,
  makeErrorHandler,
  makeClientIpResolver,
  makeOptionalAuth,
  makeRequireAuth,
  nonErrorHandler,
  notFoundHandler,
} from './shared/middleware'

const MAX_BODY_SIZE_BYTES = 100 * 1024
// 50 вопросов с длинными текстами и ссылками на картинки (до 7 на вопрос) не помещаются в 100 КБ
const MAX_QUIZ_BODY_SIZE_BYTES = 160 * 1024
// Файл до MAX_IMAGE_UPLOAD_BYTES (15 МБ) плюс запас на multipart
const MAX_IMAGE_UPLOAD_BODY_SIZE_BYTES = 16 * 1024 * 1024
const MS_PER_SECOND = 1000
const PAYLOAD_TOO_LARGE_STATUS = 413
const CORS_ALLOWED_METHODS = ['GET', 'POST', 'PATCH', 'DELETE']
const CORS_ALLOWED_HEADERS = ['Content-Type', 'Authorization', 'If-Match']

export type AppDeps = {
  env: Env
  prisma: PrismaClient
  limits: AuthLimits
  // Асинхронная фабрика (dummy-хэш при старте) — создаётся до createApp
  passwordHasher: PasswordHasher
  // Параметром, а не из env здесь: тесты передают фейк и читают из него токен подтверждения
  emailSender: EmailSender
  emailDelivery?: EmailDelivery
  // null — Google не настроен; параметром, чтобы тесты подставляли фейк вместо Google
  googleIdentity: GoogleIdentityProvider | null
  // null — хранилище картинок не настроено (только вне production); параметром, чтобы тесты подставляли фейк
  imageStorage: ImageStorage | null
  imageWrites?: ReturnType<typeof makeImageWrites>
  // null / не передано — ИИ-провайдер не настроен (/api/ai/generate отвечает 503); параметром, чтобы тесты подставляли фейк
  aiProvider?: AiProvider | null
  // В изолированных тестах без PostgreSQL остаются настоящие лимиты в памяти.
  aiBudgets?: { generation: ReserveAiBudget; assistant: ReserveAiBudget } | 'memory'
}

function limitBody(maxSize: number) {
  return bodyLimit({
    maxSize,
    onError: () => {
      throw new AppError(PAYLOAD_TOO_LARGE_STATUS, 'Payload Too Large')
    },
  })
}

const defaultBodyLimit = limitBody(MAX_BODY_SIZE_BYTES)
const quizBodyLimit = limitBody(MAX_QUIZ_BODY_SIZE_BYTES)
const imageUploadBodyLimit = limitBody(MAX_IMAGE_UPLOAD_BODY_SIZE_BYTES)
const skipBodyLimit: MiddlewareHandler = (_c, next) => next()

// Больший лимит — только маршрутам, которым он нужен; всё остальное, включая неизвестные адреса, — 100 КБ.
// Загрузка картинки ограничивается в своём роутере: bodyLimit читает тело без Content-Length целиком
// ещё до маршрута, а читать его можно только после проверки токена, лимитов и слота одновременных загрузок
function bodyLimitFor(c: Context): MiddlewareHandler {
  const { method, path } = c.req
  if (method === 'POST' && path === QUIZ_IMAGE_ROUTES_BASE_PATH) return skipBodyLimit
  if (path === QUIZ_ROUTES_BASE_PATH || path.startsWith(`${QUIZ_ROUTES_BASE_PATH}/`)) return quizBodyLimit
  if (path === COMBO_ROUTES_BASE_PATH || path.startsWith(`${COMBO_ROUTES_BASE_PATH}/`)) return quizBodyLimit
  return defaultBodyLimit
}

export function createEmailDelivery(prisma: PrismaClient, env: Env, emailSender: EmailSender) {
  const tokens = makeTokenService({ jwtSecret: env.JWT_SECRET, hmacSecret: env.HMAC_SECRET })
  return makeDurableEmailDelivery(makeAuthMailOutbox(prisma, tokens), emailSender)
}

// Отдельно от createApp: расписание запускает только index.ts, тесты очистку не стартуют
export function createAuthCleanup(prisma: PrismaClient): () => Promise<void> {
  return makeCleanupExpiredAuthRecords({
    refreshTokens: makeRefreshTokenRepository(prisma),
    pendingRegistrations: makePendingRegistrationRepository(prisma),
    passwordResets: makePasswordResetRepository(prisma),
    pendingGoogleLinks: makePendingGoogleLinkRepository(prisma),
    pendingGoogleReauths: makePendingGoogleReauthRepository(prisma),
    now: () => new Date(),
  })
}

// Отдельно от createAuthCleanup: своё суточное расписание; сверка с хранилищем убирает и файлы удалённых аккаунтов (GDPR)
export function createImageCleanup(
  prisma: PrismaClient,
  imageStorage: ImageStorage | null,
  { reconcileStorage }: { reconcileStorage: Env['IMAGE_STORAGE_RECONCILE'] },
): () => Promise<void> {
  return makeCleanupImages({
    images: makeQuizImageRepository(prisma),
    deletions: makeImageDeletionQueue(prisma),
    storage: imageStorage,
    reconcileStorage,
    now: () => new Date(),
  })
}

// Отдельно от createApp, как и очистка картинок: своё суточное расписание в index.ts
export function createQuizCleanup(prisma: PrismaClient): () => Promise<void> {
  return makePurgeDeletedQuizzes({ quizzes: makeQuizRepository(prisma), now: () => new Date() })
}

// Composition root: единственное место, где application связывается с infrastructure
export function createApp({
  env, prisma, limits, passwordHasher, emailSender, emailDelivery, googleIdentity,
  imageStorage, imageWrites = makeImageWrites(prisma), aiProvider = null, aiBudgets,
}: AppDeps) {
  const app = new Hono()

  // Первым: ответ на preflight и заголовки CORS нужны даже на ошибках. Только origin фронтенда, без '*'
  app.use(
    cors({
      origin: env.WEB_ORIGIN,
      credentials: true,
      allowMethods: CORS_ALLOWED_METHODS,
      allowHeaders: CORS_ALLOWED_HEADERS,
      exposeHeaders: ['ETag'],
    }),
  )
  app.use(secureHeaders())
  app.use((c, next) => bodyLimitFor(c)(c, next))
  // Последним перед маршрутами: ловит сбой самого errorHandler
  app.use(nonErrorHandler)

  app.onError(makeErrorHandler(env.NODE_ENV === 'development'))
  app.notFound(notFoundHandler)

  app.get('/health', (c) => c.json({ status: 'ok' }))
  app.get('/ready', async (c) => {
    const unavailable = 503
    c.header('Cache-Control', 'no-store')
    try {
      if (await isSchemaReady(prisma)) return c.json({ status: 'ready' })
    } catch {
      // Диагностика БД не должна попадать в ответ.
    }
    return c.json({ status: 'unavailable' }, unavailable)
  })

  // Auth
  const teachers = makeTeacherRepository(prisma)
  const refreshTokens = makeRefreshTokenRepository(prisma)
  const pendingRegistrations = makePendingRegistrationRepository(prisma)
  const passwordResets = makePasswordResetRepository(prisma)
  const pendingGoogleLinks = makePendingGoogleLinkRepository(prisma)
  const pendingGoogleReauths = makePendingGoogleReauthRepository(prisma)
  const tokens = makeTokenService({ jwtSecret: env.JWT_SECRET, hmacSecret: env.HMAC_SECRET })
  const deviceTrust = makeDeviceTrust(env.HMAC_SECRET)
  const limiters = makeAuthLimiters(limits)
  const now = () => new Date()
  const sessionDeps = { refreshTokens, tokens, now }
  // Файлы картинок удаляемого аккаунта: строки уходят каскадом, файлы — после коммита удаления
  const teacherImageFiles: TeacherImageFiles | null =
    imageStorage === null
      ? null
      : {
          listIds: (teacherId) => listTeacherImageIds(prisma, teacherId),
          removeFiles: (imageIds) => imageStorage.remove(imageIds.map(quizImageKey)),
        }

  app.route(
    AUTH_ROUTES_BASE_PATH,
    makeAuthRouter({
      register: makeRegister({
        teachers,
        pendingRegistrations,
        hasher: passwordHasher,
        tokens,
        emailSender,
        emailDelivery,
        registrationEmailQuota: limiters.registrationEmailQuota,
        now,
      }),
      verifyEmail: makeVerifyEmail({
        ...sessionDeps,
        pendingRegistrations,
        hasher: passwordHasher,
        failureLimiter: limiters.failureLimiter,
      }),
      login: makeLogin({
        ...sessionDeps,
        teachers,
        hasher: passwordHasher,
        failureLimiter: limiters.failureLimiter,
        deviceTrust,
        deviceFailureLimiter: limiters.deviceFailureLimiter,
      }),
      refreshSession: makeRefreshSession({ ...sessionDeps, teachers }),
      logout: makeLogout({ refreshTokens, tokens }),
      logoutAll: makeLogoutAll({ refreshTokens }),
      getMe: makeGetMe({ teachers }),
      updateProfile: makeUpdateProfile({ teachers }),
      requestPasswordReset: makeRequestPasswordReset({
        teachers,
        passwordResets,
        tokens,
        emailSender,
        emailDelivery,
        resetEmailQuota: limiters.resetEmailQuota,
        now,
      }),
      resetPassword: makeResetPassword({ passwordResets, hasher: passwordHasher, tokens, emailSender, now }),
      deleteAccount: makeDeleteAccount({
        teachers,
        hasher: passwordHasher,
        failureLimiter: limiters.teacherFailureLimiter,
        emailSender,
        imageFiles: teacherImageFiles,
      }),
      changePassword: makeChangePassword({
        ...sessionDeps,
        teachers,
        hasher: passwordHasher,
        failureLimiter: limiters.teacherFailureLimiter,
        emailSender,
      }),
      google:
        googleIdentity === null
          ? null
          : {
              createAuthorizationRequest: () => googleIdentity.createAuthorizationRequest(),
              signIn: makeGoogleSignIn({ ...sessionDeps, teachers, pendingGoogleLinks, google: googleIdentity }),
              link: makeGoogleLink({
                ...sessionDeps,
                pendingGoogleLinks,
                hasher: passwordHasher,
                failureLimiter: limiters.failureLimiter,
                emailSender,
              }),
              linkTtlSeconds: GOOGLE_LINK_TTL_MS / MS_PER_SECOND,
              startReauth: makeStartGoogleReauth({ teachers, pendingGoogleReauths, google: googleIdentity, tokens, now }),
              deleteAccount: makeDeleteAccountWithGoogle({
                pendingGoogleReauths,
                google: googleIdentity,
                tokens,
                emailSender,
                now,
                imageFiles: teacherImageFiles,
              }),
              cancelReauth: makeCancelGoogleReauth({ pendingGoogleReauths, tokens }),
            },
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      clientIp: makeClientIpResolver(env.TRUSTED_PROXY_IPS),
      webOrigin: env.WEB_ORIGIN,
      limiters,
    }),
  )

  // Викторины и их картинки
  const quizzes = makeQuizRepository(prisma)
  const quizImages = makeQuizImageRepository(prisma)
  // Оба репозитория на одном клиенте транзакции: викторина и привязка картинок фиксируются вместе
  const quizTransaction: QuizTransaction = (work) =>
    prisma.$transaction((tx) => work({ quizzes: makeQuizRepository(tx), images: makeQuizImageRepository(tx) }))
  const imageFiles: QuizImageFiles | null =
    imageStorage === null
      ? null
      : {
          publicUrl: (imageId) => imageStorage.publicUrl(quizImageKey(imageId)),
          removeFiles: (imageIds) => imageStorage.remove(imageIds.map(quizImageKey)),
          deleteDetached: (imageIds) => quizImages.deleteDetached(imageIds),
        }
  const imageUrl = (imageId: string) => imageFiles?.publicUrl(imageId) ?? null
  const quizWriteDeps = { quizzes, transaction: quizTransaction, imageFiles }
  const quizLimiter = (limit: { max: number; windowMs: number }) =>
    createRateLimiter({ ...limit, maxTrackedKeys: QUIZ_LIMITS.maxTrackedKeys })
  // Одни экземпляры на викторины и сопоставления: квота учителя общая на все типы заданий (ADR-0013, ADR-0016)
  const teacherActivityLimiters = {
    read: quizLimiter(QUIZ_LIMITS.read),
    write: quizLimiter(QUIZ_LIMITS.write),
    create: quizLimiter(QUIZ_LIMITS.create),
  }
  // Анонимная статистика по заданиям (ADR-0022): только по личной ссылке/коду учителя, никогда не для библиотеки
  const stats = makeStatsRepository(prisma)
  const recordCompletionStats = makeRecordCompletionStats({ stats })

  // Папки кабинета учителя: те же лимитеры read/write, что и у заданий
  const folders = makeFolderRepository(prisma)
  app.route(
    FOLDER_ROUTES_BASE_PATH,
    makeFolderRouter({
      listFolders: makeListFolders({ folders }),
      createFolder: makeCreateFolder({ folders }),
      renameFolder: makeRenameFolder({ folders }),
      deleteFolder: makeDeleteFolder({ folders }),
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Сопоставления: тот же кабинет, лимит 100 заданий и лимитеры общие с викторинами
  const matchings = makeMatchingRepository(prisma)
  app.route(
    MATCHING_ROUTES_BASE_PATH,
    makeMatchingRouter({
      getMatching: makeGetMatching({ matchings }),
      createMatching: makeCreateMatching({ matchings }),
      updateMatching: makeUpdateMatching({ matchings }),
      deleteMatching: makeDeleteMatching({ matchings }),
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Да/нет: тот же кабинет, лимит 100 заданий и лимитеры общие с викторинами
  const trueFalse = makeTrueFalseRepository(prisma)
  app.route(
    TRUE_FALSE_ROUTES_BASE_PATH,
    makeTrueFalseRouter({
      getTrueFalse: makeGetTrueFalse({ trueFalse }),
      createTrueFalse: makeCreateTrueFalse({ trueFalse }),
      updateTrueFalse: makeUpdateTrueFalse({ trueFalse }),
      deleteTrueFalse: makeDeleteTrueFalse({ trueFalse }),
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Заполнение пропусков: тот же кабинет, лимит 100 заданий и лимитеры общие с викторинами
  const fillBlanks = makeFillBlanksRepository(prisma)
  app.route(
    FILL_BLANKS_ROUTES_BASE_PATH,
    makeFillBlanksRouter({
      getFillBlanks: makeGetFillBlanks({ fillBlanks }),
      createFillBlanks: makeCreateFillBlanks({ fillBlanks }),
      updateFillBlanks: makeUpdateFillBlanks({ fillBlanks }),
      deleteFillBlanks: makeDeleteFillBlanks({ fillBlanks }),
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Сортировка по группам: тот же кабинет, лимит 100 заданий и лимитеры общие с викторинами
  const groupSort = makeGroupSortRepository(prisma)
  app.route(
    GROUP_SORT_ROUTES_BASE_PATH,
    makeGroupSortRouter({
      getGroupSort: makeGetGroupSort({ groupSort }),
      createGroupSort: makeCreateGroupSort({ groupSort }),
      updateGroupSort: makeUpdateGroupSort({ groupSort }),
      deleteGroupSort: makeDeleteGroupSort({ groupSort }),
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Анаграмма: тот же кабинет, лимит 100 заданий и лимитеры общие с викторинами
  const anagram = makeAnagramRepository(prisma)
  app.route(
    ANAGRAM_ROUTES_BASE_PATH,
    makeAnagramRouter({
      getAnagram: makeGetAnagram({ anagram }),
      createAnagram: makeCreateAnagram({ anagram }),
      updateAnagram: makeUpdateAnagram({ anagram }),
      deleteAnagram: makeDeleteAnagram({ anagram }),
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Открой пары: тот же кабинет, лимит 100 заданий, картинки и лимитеры общие с викторинами (ADR-0021)
  const flipPairs = makeFlipPairsRepository(prisma)
  const flipPairsTransaction: FlipPairsTransaction = (work) =>
    prisma.$transaction((tx) => work({ flipPairs: makeFlipPairsRepository(tx), images: makeQuizImageRepository(tx) }))
  const flipPairsWriteDeps = { flipPairs, transaction: flipPairsTransaction, imageFiles }
  app.route(
    FLIP_PAIRS_ROUTES_BASE_PATH,
    makeFlipPairsRouter({
      getFlipPairs: makeGetFlipPairs(flipPairs),
      createFlipPairs: makeCreateFlipPairs(flipPairsWriteDeps),
      updateFlipPairs: makeUpdateFlipPairs(flipPairsWriteDeps),
      deleteFlipPairs: makeDeleteFlipPairs(flipPairsWriteDeps),
      imageUrl,
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  const puzzle = makePuzzleRepository(prisma)
  const puzzleTransaction: PuzzleTransaction = (work) =>
    prisma.$transaction((tx) => work({ puzzle: makePuzzleRepository(tx), images: makeQuizImageRepository(tx) }))
  const puzzleWriteDeps = { puzzle, transaction: puzzleTransaction, imageFiles }
  const createPuzzle = makeCreatePuzzle(puzzleWriteDeps)
  app.route(
    PUZZLE_ROUTES_BASE_PATH,
    makePuzzleRouter({
      getPuzzle: makeGetPuzzle(puzzle),
      createPuzzle,
      updatePuzzle: makeUpdatePuzzle(puzzleWriteDeps),
      deletePuzzle: makeDeletePuzzle(puzzle),
      imageUrl,
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Кроссворд: тот же кабинет, лимит 100 заданий и лимитеры общие с викторинами
  const crossword = makeCrosswordRepository(prisma)
  app.route(
    CROSSWORD_ROUTES_BASE_PATH,
    makeCrosswordRouter({
      getCrossword: makeGetCrossword(crossword),
      createCrossword: makeCreateCrossword({ crossword }),
      updateCrossword: makeUpdateCrossword({ crossword }),
      deleteCrossword: makeDeleteCrossword({ crossword }),
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Поиск слов: тот же кабинет, лимит 100 заданий и лимитеры общие с викторинами
  const wordSearch = makeWordSearchRepository(prisma)
  app.route(
    WORD_SEARCH_ROUTES_BASE_PATH,
    makeWordSearchRouter({
      getWordSearch: makeGetWordSearch(wordSearch),
      createWordSearch: makeCreateWordSearch({ wordSearch }),
      updateWordSearch: makeUpdateWordSearch({ wordSearch }),
      deleteWordSearch: makeDeleteWordSearch({ wordSearch }),
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Расставь по порядку: тот же кабинет, лимит 100 заданий, картинки и лимитеры общие с викторинами
  const rankOrder = makeRankOrderRepository(prisma)
  const rankOrderTransaction: RankOrderTransaction = (work) =>
    prisma.$transaction((tx) => work({ rankOrder: makeRankOrderRepository(tx), images: makeQuizImageRepository(tx) }))
  const rankOrderWriteDeps = { rankOrder, transaction: rankOrderTransaction, imageFiles }
  app.route(
    RANK_ORDER_ROUTES_BASE_PATH,
    makeRankOrderRouter({
      getRankOrder: makeGetRankOrder(rankOrder),
      createRankOrder: makeCreateRankOrder(rankOrderWriteDeps),
      updateRankOrder: makeUpdateRankOrder(rankOrderWriteDeps),
      deleteRankOrder: makeDeleteRankOrder(rankOrderWriteDeps),
      imageUrl,
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Короткий ответ: тот же кабинет, лимит 100 заданий, картинки и лимитеры общие с викторинами
  const shortAnswer = makeShortAnswerRepository(prisma)
  const shortAnswerTransaction: ShortAnswerTransaction = (work) =>
    prisma.$transaction((tx) => work({ shortAnswer: makeShortAnswerRepository(tx), images: makeQuizImageRepository(tx) }))
  const shortAnswerWriteDeps = { shortAnswer, transaction: shortAnswerTransaction, imageFiles }
  app.route(
    SHORT_ANSWER_ROUTES_BASE_PATH,
    makeShortAnswerRouter({
      getShortAnswer: makeGetShortAnswer({ shortAnswer }),
      createShortAnswer: makeCreateShortAnswer(shortAnswerWriteDeps),
      updateShortAnswer: makeUpdateShortAnswer(shortAnswerWriteDeps),
      deleteShortAnswer: makeDeleteShortAnswer(shortAnswerWriteDeps),
      imageUrl,
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Пропущенные буквы: тот же кабинет, лимит 100 заданий, картинки (для списка слов) и лимитеры общие с викторинами
  const missingLetters = makeMissingLettersRepository(prisma)
  const missingLettersTransaction: MissingLettersTransaction = (work) =>
    prisma.$transaction((tx) =>
      work({ missingLetters: makeMissingLettersRepository(tx), images: makeQuizImageRepository(tx) }),
    )
  const missingLettersWriteDeps = { missingLetters, transaction: missingLettersTransaction, imageFiles }
  app.route(
    MISSING_LETTERS_ROUTES_BASE_PATH,
    makeMissingLettersRouter({
      getMissingLetters: makeGetMissingLetters({ missingLetters }),
      createMissingLetters: makeCreateMissingLetters(missingLettersWriteDeps),
      updateMissingLetters: makeUpdateMissingLetters(missingLettersWriteDeps),
      deleteMissingLetters: makeDeleteMissingLetters(missingLettersWriteDeps),
      imageUrl,
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Комбинированный тест: тот же кабинет, лимит 100 заданий, картинки и лимитеры общие с викторинами
  const combo = makeComboRepository(prisma)
  const comboTransaction: ComboTransaction = (work) =>
    prisma.$transaction((tx) => work({ combo: makeComboRepository(tx), images: makeQuizImageRepository(tx) }))
  const comboWriteDeps = { combo, transaction: comboTransaction, imageFiles }
  app.route(
    COMBO_ROUTES_BASE_PATH,
    makeComboRouter({
      getCombo: makeGetCombo({ combo }),
      createCombo: makeCreateCombo(comboWriteDeps),
      updateCombo: makeUpdateCombo(comboWriteDeps),
      deleteCombo: makeDeleteCombo(comboWriteDeps),
      imageUrl,
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Картинки викторин: загрузка учителем
  const uploadLimiter = (limit: { max: number; windowMs: number }) =>
    createRateLimiter({ ...limit, maxTrackedKeys: IMAGE_UPLOAD_LIMITS.maxTrackedKeys })
  app.route(
    QUIZ_IMAGE_ROUTES_BASE_PATH,
    makeImageRouter({
      uploadImage: makeUploadImage({
        images: imageWrites,
        storage: imageStorage,
        processImage: makeImageProcessor(),
      }),
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      clientIp: makeClientIpResolver(env.TRUSTED_PROXY_IPS),
      limiters: {
        perIp: uploadLimiter(IMAGE_UPLOAD_LIMITS.perIp),
        perTeacher: uploadLimiter(IMAGE_UPLOAD_LIMITS.perTeacher),
      },
      concurrent: IMAGE_UPLOAD_LIMITS.concurrent,
      bodyReadTimeoutMs: IMAGE_UPLOAD_LIMITS.bodyReadTimeoutMs,
      bodyLimit: imageUploadBodyLimit,
    }),
  )

  // Игра ученика: публичные маршруты по shareToken, только лимиты по IP.
  // Те же use-cases и экземпляры лимитеров у игры из библиотеки (ADR-0019): бюджет на IP общий
  const playLimiter = (limit: { max: number; windowMs: number }) =>
    createRateLimiter({ ...limit, maxTrackedKeys: PLAY_LIMITS.maxTrackedKeys })
  const playLimiters = {
    get: playLimiter(PLAY_LIMITS.get),
    check: playLimiter(PLAY_LIMITS.check),
    finish: playLimiter(PLAY_LIMITS.finish),
    resolve: playLimiter(PLAY_LIMITS.resolve),
  }
  const resolveFailureLimiter = playLimiter(PLAY_LIMITS.resolveFailure)
  const playActivityRepo = makePlayActivityRepository(prisma)
  const switchCache = createSwitchCache()
  const makePlayHandlers = (resolver: PlayActivityResolver, recordStats?: typeof recordCompletionStats) => ({
    getPlayActivity: makeGetPlayActivity({ resolver, imageUrl, shuffle: secureShuffle }),
    checkAnswer: makeCheckAnswer({ quizzes: resolver.sources.quizzes }),
    checkTrueFalse: makeCheckTrueFalse({ trueFalses: resolver.sources.trueFalses }),
    checkAnagram: makeCheckAnagram({ anagram: resolver.sources.anagram }),
    checkCrossword: makeCheckCrossword({ crossword: resolver.sources.crossword }),
    checkWordSearch: makeCheckWordSearch({ wordSearch: resolver.sources.wordSearch }),
    checkRankOrder: makeCheckRankOrder({ rankOrder: resolver.sources.rankOrder }),
    finishRankOrder: makeFinishRankOrder({ rankOrder: resolver.sources.rankOrder }),
    checkShortAnswer: makeCheckShortAnswer({ shortAnswer: resolver.sources.shortAnswer }),
    checkMissingLetters: makeCheckMissingLetters({ missingLetters: resolver.sources.missingLetters }),
    checkCombo: makeCheckCombo({ combo: resolver.sources.combo }),
    finishQuiz: makeFinishQuiz({ quizzes: resolver.sources.quizzes, recordStats }),
    finishMatching: makeFinishMatching({ matchings: resolver.sources.matchings, recordStats }),
    finishTrueFalse: makeFinishTrueFalse({ trueFalses: resolver.sources.trueFalses, recordStats }),
    finishFillBlanks: makeFinishFillBlanks({ fillBlanks: resolver.sources.fillBlanks, recordStats }),
    finishGroupSort: makeFinishGroupSort({ groupSort: resolver.sources.groupSort, recordStats }),
    finishAnagram: makeFinishAnagram({ anagram: resolver.sources.anagram, recordStats }),
    finishCrossword: makeFinishCrossword({ crossword: resolver.sources.crossword, recordStats }),
    finishWordSearch: makeFinishWordSearch({ wordSearch: resolver.sources.wordSearch, recordStats }),
    finishShortAnswer: makeFinishShortAnswer({ shortAnswer: resolver.sources.shortAnswer, recordStats }),
    finishMissingLetters: makeFinishMissingLetters({ missingLetters: resolver.sources.missingLetters, recordStats }),
    finishCombo: makeFinishCombo({ combo: resolver.sources.combo, recordStats }),
  })
  const sharePlayResolver = makePlayActivityResolver({
    repository: playActivityRepo,
    allowSwitch: false,
    cache: switchCache,
  })
  const libraryPlayResolver = makePlayActivityResolver({
    repository: makePlayActivityRepository(prisma, 'library'),
    allowSwitch: true,
    cache: switchCache,
  })
  app.route(
    PLAY_ROUTES_BASE_PATH,
    makePlayRouter({
      ...makePlayHandlers(sharePlayResolver, recordCompletionStats),
      resolveJoinCode: makeResolveJoinCode({ quizzes, failureLimiter: resolveFailureLimiter }),
      optionalAuth: makeOptionalAuth(tokens.verifyAccessToken),
      clientIp: makeClientIpResolver(env.TRUSTED_PROXY_IPS),
      limiters: playLimiters,
    }),
  )

  // Игра из библиотеки по публичному номеру: shareToken находится на сервере и клиенту не отдаётся.
  // До роутера библиотеки, чтобы /api/library/play/* не уходил в его маршруты.
  // Без recordStats: прохождения из публичной библиотеки не влияют на статистику учителя (ADR-0022)
  const library = makeLibraryRepository(prisma)
  app.route(
    LIBRARY_PLAY_ROUTES_BASE_PATH,
    makeLibraryPlayRouter({
      ...makePlayHandlers(libraryPlayResolver),
      findShareToken: makeFindLibraryShareToken({ library }),
      clientIp: makeClientIpResolver(env.TRUSTED_PROXY_IPS),
      limiters: playLimiters,
    }),
  )

  const activityImageCopier: ActivityImageCopier | null =
    imageStorage === null
      ? null
      : {
          async copyFile(fromImageId, toImageId) {
            await imageWrites.reserve(toImageId)
            await imageStorage.copy(quizImageKey(fromImageId), quizImageKey(toImageId))
          },
          createRow: async (imageId, teacherId) => (await imageWrites.create(imageId, teacherId)) !== null,
          deleteRows: (imageIds) => quizImages.deleteDetached(imageIds),
          removeFiles: (imageIds) => imageStorage.remove(imageIds.map(quizImageKey)),
        }
  const activityCopyCreators = {
    createQuiz: makeCreateQuiz(quizWriteDeps),
    createMatching: makeCreateMatching({ matchings }),
    createTrueFalse: makeCreateTrueFalse({ trueFalse }),
    createFillBlanks: makeCreateFillBlanks({ fillBlanks }),
    createGroupSort: makeCreateGroupSort({ groupSort }),
    createAnagram: makeCreateAnagram({ anagram }),
    createFlipPairs: makeCreateFlipPairs(flipPairsWriteDeps),
    createCrossword: makeCreateCrossword({ crossword }),
    createWordSearch: makeCreateWordSearch({ wordSearch }),
    createShortAnswer: makeCreateShortAnswer(shortAnswerWriteDeps),
    createMissingLetters: makeCreateMissingLetters(missingLettersWriteDeps),
  }

  // Маршруты кабинета учителя (/api/quizzes): монтируются после всех типов, т.к. /convert создаёт копию любого шаблона
  const quizAnyActivities = {
    findOwnedAny: (id: string, teacherId: string) => quizzes.findOwnedAny!(id, teacherId),
    countByTeacher: (teacherId: string) => quizzes.countByTeacher(teacherId),
    folderOwnedByTeacher: (folderId: string, teacherId: string) => quizzes.folderOwnedByTeacher(folderId, teacherId),
  }
  app.route(
    QUIZ_ROUTES_BASE_PATH,
    makeQuizRouter({
      listQuizzes: makeListQuizzes({ quizzes, imageUrl }),
      listTrashedQuizzes: makeListTrashedQuizzes({ quizzes, imageUrl }),
      getQuiz: makeGetQuiz({ quizzes }),
      createQuiz: activityCopyCreators.createQuiz,
      updateQuiz: makeUpdateQuiz(quizWriteDeps),
      deleteQuiz: makeDeleteQuiz(quizWriteDeps),
      restoreQuiz: makeRestoreQuiz({ quizzes }),
      permanentDeleteQuiz: makePermanentDeleteQuiz({
        quizzes,
        imageFiles:
          imageFiles === null
            ? null
            : {
                listByQuiz: (quizId, teacherId) => listQuizImageIds(prisma, quizId, teacherId),
                removeFiles: imageFiles.removeFiles,
              },
      }),
      moveQuizToFolder: makeMoveQuizToFolder({ quizzes }),
      getQuizStats: makeGetActivityStats({ stats }),
      resetQuizStats: makeResetActivityStats({ stats }),
      getCompatibleTemplates: makeGetCompatibleTemplates({
        activities: quizAnyActivities,
        getCompatible: (source, key) => switchCache.getCompatible(key, source),
      }),
      convertQuiz: makeConvertQuiz({
        activities: quizAnyActivities,
        imageCopier: activityImageCopier,
        ...activityCopyCreators,
      }),
      imageUrl,
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: teacherActivityLimiters,
    }),
  )

  // Библиотека: чтение публичное, «Взять себе» — под Bearer
  const libraryLimiter = (limit: { max: number; windowMs: number }) =>
    createRateLimiter({ ...limit, maxTrackedKeys: LIBRARY_LIMITS.maxTrackedKeys })
  app.route(
    LIBRARY_ROUTES_BASE_PATH,
    makeLibraryRouter({
      listLibraryGroups: makeListLibraryGroups({ library }),
      listLibraryQuizzes: makeListLibraryQuizzes({ library, imageUrl }),
      takeLibraryQuiz: makeTakeLibraryQuiz({
        library,
        countQuizzes: (teacherId) => quizzes.countByTeacher(teacherId),
        imageCopier: activityImageCopier,
        ...activityCopyCreators,
        createPuzzle,
        createRankOrder: makeCreateRankOrder(rankOrderWriteDeps),
        createCombo: makeCreateCombo(comboWriteDeps),
      }),
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      clientIp: makeClientIpResolver(env.TRUSTED_PROXY_IPS),
      limiters: {
        groups: libraryLimiter(LIBRARY_LIMITS.groups),
        list: libraryLimiter(LIBRARY_LIMITS.list),
        search: libraryLimiter(LIBRARY_LIMITS.search),
        takePerIp: libraryLimiter(LIBRARY_LIMITS.take.perIp),
        takePerTeacher: libraryLimiter(LIBRARY_LIMITS.take.perTeacher),
      },
    }),
  )

  const budgets = aiProvider && aiBudgets !== 'memory'
    ? aiBudgets ?? {
        generation: makeAiBudget(prisma, 'generation', AI_LIMITS),
        assistant: makeAiBudget(prisma, 'assistant', ASSISTANT_LIMITS),
      }
    : undefined
  const aiLimiter = (limit: { max: number; windowMs: number }) =>
    createRateLimiter({ ...limit, maxTrackedKeys: AI_LIMITS.maxTrackedKeys })
  app.route(
    AI_ROUTES_BASE_PATH,
    makeAiRouter({
      reserveBudget: budgets?.generation,
      generateActivity: makeGenerateActivity({ provider: aiProvider, timeoutMs: env.AI_TIMEOUT_MS }),
      requireAuth: makeRequireAuth(tokens.verifyAccessToken),
      limiters: {
        perTeacherMinute: aiLimiter(AI_LIMITS.perTeacherMinute),
        perTeacherDay: aiLimiter(AI_LIMITS.perTeacherDay),
        globalDay: aiLimiter(AI_LIMITS.globalDay),
      },
      slotLimits: AI_LIMITS.concurrent,
      busyRetryAfterSeconds: AI_LIMITS.busyRetryAfterSeconds,
    }),
  )

  const assistantLimiter = (limit: { max: number; windowMs: number }) =>
    createRateLimiter({ ...limit, maxTrackedKeys: ASSISTANT_LIMITS.maxTrackedKeys })
  app.route(
    ASSISTANT_ROUTES_BASE_PATH,
    makeAssistantRouter({
      reserveBudget: budgets?.assistant,
      guestAiEnabled: env.ASSISTANT_GUEST_AI_ENABLED,
      askAssistant: makeAskAssistant({ provider: aiProvider, timeoutMs: Math.min(env.AI_TIMEOUT_MS, ASSISTANT_MAX_BUDGET_MS) }),
      optionalAuth: makeOptionalAuth(tokens.verifyAccessToken),
      clientIp: makeClientIpResolver(env.TRUSTED_PROXY_IPS),
      limiters: {
        perGuestMinute: assistantLimiter(ASSISTANT_LIMITS.perGuestMinute),
        perGuestHour: assistantLimiter(ASSISTANT_LIMITS.perGuestHour),
        guestGlobalDay: assistantLimiter(ASSISTANT_LIMITS.guestGlobalDay),
        perTeacherMinute: assistantLimiter(ASSISTANT_LIMITS.perTeacherMinute),
        perTeacherDay: assistantLimiter(ASSISTANT_LIMITS.perTeacherDay),
        globalDay: assistantLimiter(ASSISTANT_LIMITS.globalDay),
      },
      slotLimits: ASSISTANT_LIMITS.concurrent,
      busyRetryAfterSeconds: ASSISTANT_LIMITS.busyRetryAfterSeconds,
    }),
  )

  return app
}
