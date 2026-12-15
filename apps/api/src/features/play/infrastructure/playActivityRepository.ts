import type { Prisma } from '../../../generated/prisma/client'
import type { RawActivityRow } from '../../../shared/application'
import type { PlayActivityRepository } from '../types'

const PLAY_ACTIVITY_SELECT = {
  id: true,
  teacherId: true,
  type: true,
  title: true,
  showAnswers: true,
  shuffleQuestions: true,
  gradingScale: true,
  customGradingScale: true,
  groupSlug: true,
  timerMode: true,
  timeLimitSeconds: true,
  introTheme: true,
  questions: true,
  updatedAt: true,
} satisfies Prisma.QuizSelect

export function makePlayActivityRepository(prisma: Prisma.TransactionClient): PlayActivityRepository {
  return {
    async findAnyByShareToken(token: string): Promise<RawActivityRow | null> {
      return prisma.quiz.findFirst({
        where: { shareToken: token, deletedAt: null },
        select: PLAY_ACTIVITY_SELECT,
      })
    },
  }
}
