import type { UpdateProfileInput } from '@nataskium/shared/schemas'
import type { TeacherRepository, TeacherView } from '../types'
import { sessionInvalid } from './authErrors'
import { toTeacherView } from './issueSession'

export type UpdateProfileDeps = {
  teachers: TeacherRepository
}

export function makeUpdateProfile(deps: UpdateProfileDeps) {
  return async function updateProfile(teacherId: string, input: UpdateProfileInput): Promise<TeacherView> {
    const teacher = await deps.teachers.updateDisplayName(teacherId, input.displayName)
    if (teacher === null) throw sessionInvalid()
    return toTeacherView(teacher)
  }
}
