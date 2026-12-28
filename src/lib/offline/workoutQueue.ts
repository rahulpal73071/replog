import { openDB, type IDBPDatabase } from 'idb'

export interface ActiveWorkoutDraftSet {
  id: string
  workout_exercise_id: string
  workout_id: string
  set_number: number
  set_type: 'warmup' | 'working' | 'dropset' | 'failure'
  weight_kg: number
  reps: number
  duration_seconds: number | null
  rpe: number | null
  rir: number | null
  is_completed: boolean
  completed_at: string | null
}

export interface ActiveWorkoutDraftExercise {
  id: string
  workout_id: string
  exercise_id: string | null
  exercise_name_snapshot: string
  primary_muscle_snapshot: string
  substituted_from_exercise_id: string | null
  sort_order: number
  target_sets: number
  target_reps_min: number
  target_reps_max: number
  target_weight_kg: number | null
  rest_seconds: number
  target_rpe: number | null
  target_rir: number | null
  notes: string
  sets: ActiveWorkoutDraftSet[]
}

export interface ActiveWorkoutDraft {
  id: string
  user_id: string
  template_id: string | null
  schedule_id: string | null
  title: string
  workout_date: string
  status: 'in_progress' | 'paused'
  started_at: string
  paused_at: string | null
  accumulated_paused_seconds: number
  notes: string
  exercises: ActiveWorkoutDraftExercise[]
  updated_at: string
}

export interface WorkoutSyncOp {
  id: string
  nonce: string
  user_id: string
  workout_id: string
  kind: 'upsert_workout' | 'upsert_exercise' | 'delete_exercise' | 'upsert_set' | 'delete_set'
  payload: Record<string, unknown>
  created_at: number
}

const DB_NAME = 'replog-offline-v1'
const DB_VERSION = 1
const SYNC_MIRROR_PREFIX = 'replog-active-workout-mirror-'

let dbPromise: Promise<IDBPDatabase> | null = null

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('activeWorkouts')) {
          db.createObjectStore('activeWorkouts', { keyPath: 'user_id' })
        }
        if (!db.objectStoreNames.contains('workoutQueue')) {
          const store = db.createObjectStore('workoutQueue', { keyPath: 'id' })
          store.createIndex('byUser', 'user_id')
        }
      },
    })
  }
  return dbPromise
}

function writeSyncMirror(draft: ActiveWorkoutDraft) {
  try {
    localStorage.setItem(`${SYNC_MIRROR_PREFIX}${draft.user_id}`, JSON.stringify(draft))
  } catch {
    // Ignore storage quota errors
  }
}

function readSyncMirror(userId: string): ActiveWorkoutDraft | undefined {
  try {
    const raw = localStorage.getItem(`${SYNC_MIRROR_PREFIX}${userId}`)
    return raw ? (JSON.parse(raw) as ActiveWorkoutDraft) : undefined
  } catch {
    return undefined
  }
}

function clearSyncMirror(userId: string) {
  try {
    localStorage.removeItem(`${SYNC_MIRROR_PREFIX}${userId}`)
  } catch {
    // Ignore
  }
}

export async function saveActiveWorkoutDraft(draft: ActiveWorkoutDraft): Promise<void> {
  writeSyncMirror(draft)
  const db = await getDb()
  await db.put('activeWorkouts', draft)
}

/**
 * Synchronously mirrors the active workout draft and atomically persists draft + sync op in IndexedDB.
 */
export async function saveDraftAndEnqueueOp(draft: ActiveWorkoutDraft, op: WorkoutSyncOp): Promise<void> {
  writeSyncMirror(draft)
  const db = await getDb()
  const tx = db.transaction(['activeWorkouts', 'workoutQueue'], 'readwrite')
  await Promise.all([
    tx.objectStore('activeWorkouts').put(draft),
    tx.objectStore('workoutQueue').put(op),
    tx.done,
  ])
}

export async function loadActiveWorkoutDraft(userId: string): Promise<ActiveWorkoutDraft | undefined> {
  const mirror = readSyncMirror(userId)
  const db = await getDb()
  const idbDraft = (await db.get('activeWorkouts', userId)) as ActiveWorkoutDraft | undefined
  if (!idbDraft) return mirror
  if (!mirror) return idbDraft
  return new Date(mirror.updated_at).getTime() >= new Date(idbDraft.updated_at).getTime()
    ? mirror
    : idbDraft
}

export async function clearActiveWorkoutDraft(userId: string): Promise<void> {
  clearSyncMirror(userId)
  const db = await getDb()
  await db.delete('activeWorkouts', userId)
}

export async function listQueuedWorkoutOps(userId: string): Promise<WorkoutSyncOp[]> {
  const db = await getDb()
  const ops: WorkoutSyncOp[] = await db.getAllFromIndex('workoutQueue', 'byUser', userId)
  return ops.sort((a, b) => a.created_at - b.created_at)
}

export async function removeQueuedWorkoutOpIfMatch(opId: string, nonce: string): Promise<void> {
  const db = await getDb()
  const tx = db.transaction('workoutQueue', 'readwrite')
  const existing = (await tx.store.get(opId)) as WorkoutSyncOp | undefined
  if (existing && existing.nonce === nonce) {
    await tx.store.delete(opId)
  }
  await tx.done
}

export async function removeQueuedWorkoutOp(opId: string): Promise<void> {
  const db = await getDb()
  await db.delete('workoutQueue', opId)
}
