// Попадает ли шар в кадр: куски веток за краем не рисуются
import type { Vector } from '../stage/mesh'
import type { Pose } from './motion'

type View = Pick<Pose, 'eye' | 'right' | 'up' | 'forward' | 'lens' | 'aspect'>
// Ветер качает ветки: шар берётся с запасом
const BREEZE = 1

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export function isInView({ eye, right, up, forward, lens, aspect }: View, center: Vector, radius: number): boolean {
  const offset: Vector = [center[0] - eye[0], center[1] - eye[1], center[2] - eye[2]]
  const reach = radius + BREEZE
  const depth = dot(offset, forward)
  // Боковая грань кадра наклонена, поэтому запас до неё больше радиуса
  const isWithin = (side: number, slope: number) => Math.abs(side) - depth * slope < reach * Math.hypot(1, slope)
  return depth > -reach && isWithin(dot(offset, right), lens * aspect) && isWithin(dot(offset, up), lens)
}
