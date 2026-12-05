import { z } from 'zod'

export const horizons = [1, 3, 5, 10] as const
export const dreamKinds = ['own', 'be', 'do'] as const
export const dreamStates = ['idea', 'explore', 'project', 'paused', 'done'] as const
export const resourceKinds = ['time', 'space', 'equipment', 'people', 'knowledge', 'money', 'other'] as const
export const availability = ['ok', 'limited', 'none'] as const

export const roleFields = {
  n: z.string().min(1), d: z.string().default(''),
  c: z.string().regex(/^#[a-f\d]{6}$/i).default('#A78BFA'), on: z.boolean().default(true),
}
export const valueFields = { n: z.string().min(1), d: z.string().default('') }
export const dreamFields = {
  t: z.string().min(1), k: z.enum(dreamKinds), st: z.enum(dreamStates), note: z.string().default(''),
}
export const visionFields = { yr: z.literal(horizons), t: z.string().min(1), role: z.string().default('') }
export const resourceFields = {
  n: z.string().min(1), type: z.enum(resourceKinds), av: z.enum(availability),
  lim: z.string().default(''), note: z.string().default(''),
}

const id = z.string().min(1)
const reference = id.nullable()
export const roleRecord = z.object({ id, ...roleFields, order: z.int().nonnegative() })
export const valueRecord = z.object({ id, ...valueFields })
export const dreamRecord = z.object({ id, ...dreamFields, projectId: reference })
export const visionRecord = z.object({ id, ...visionFields, roleId: reference })
export const resourceRecord = z.object({ id, ...resourceFields, projectId: reference })

export type LifeRole = z.infer<typeof roleRecord>
export type LifeValue = z.infer<typeof valueRecord>
export type Dream = z.infer<typeof dreamRecord>
export type Vision = z.infer<typeof visionRecord>
export type Resource = z.infer<typeof resourceRecord>
