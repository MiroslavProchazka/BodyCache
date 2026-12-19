import * as Evolu from '@evolu/common'
import { evolu } from './evolu'
import type {
  ExerciseId,
  ExercisePhotoId,
  PlanExerciseId,
  PlanId,
  PlanStatus,
  WorkoutSessionId,
  WorkoutExerciseId,
  WorkoutStatus,
} from './schema'

/**
 * The `status` column is stored as the branded `NonEmptyString100` type, so
 * literal comparison values must carry the same brand. This narrows a known
 * `WorkoutStatus` to the branded column type for use in `where(...)`.
 */
const status = (value: WorkoutStatus): typeof Evolu.NonEmptyString100.Type =>
  value as typeof Evolu.NonEmptyString100.Type

/** As `status`, but for the plan `status` column. */
const planStatusValue = (value: PlanStatus): typeof Evolu.NonEmptyString100.Type =>
  value as typeof Evolu.NonEmptyString100.Type

/**
 * Reactive Evolu queries for BodyCache.
 *
 * Soft-deleted rows are excluded with `where('isDeleted', 'is', null)`, which
 * is Evolu's convention (the system `isDeleted` column is `null` for live rows
 * and `1` once soft-deleted).
 */

/**
 * The user's profile. Modelled as a singleton: there is one profile per owner,
 * so callers read the first row. Ordered by `createdAt` for a deterministic
 * pick if two devices ever created one before syncing.
 */
export const userProfile = evolu.createQuery((db) =>
  db.selectFrom('profile').selectAll().where('isDeleted', 'is', null).orderBy('createdAt').limit(1),
)

/** Include archived definitions for workouts that still reference them. */
export const backupExercises = evolu.createQuery((db) => db.selectFrom('exercise').selectAll())

/** All non-deleted exercises, ordered by name. */
export const allExercises = evolu.createQuery((db) =>
  db.selectFrom('exercise').selectAll().where('isDeleted', 'is', null).orderBy('name'),
)

/**
 * Whole-table "live rows" queries used by the backup/export feature in
 * Settings. They mirror `allExercises` for the remaining tables so a backup can
 * snapshot every non-deleted row the user still has. Soft-deleted rows are
 * intentionally excluded — a backup captures the data the user kept, not the
 * data they threw away.
 */
export const allExercisePhotos = evolu.createQuery((db) =>
  db.selectFrom('exercisePhoto').selectAll().where('isDeleted', 'is', null),
)

export const allWorkoutSessions = evolu.createQuery((db) =>
  db.selectFrom('workoutSession').selectAll().where('isDeleted', 'is', null),
)

export const allWorkoutExercises = evolu.createQuery((db) =>
  db.selectFrom('workoutExercise').selectAll().where('isDeleted', 'is', null),
)

export const allExerciseSets = evolu.createQuery((db) =>
  db.selectFrom('exerciseSet').selectAll().where('isDeleted', 'is', null),
)

export const allPlans = evolu.createQuery((db) =>
  db.selectFrom('plan').selectAll().where('isDeleted', 'is', null),
)

export const allPlanExercises = evolu.createQuery((db) =>
  db.selectFrom('planExercise').selectAll().where('isDeleted', 'is', null),
)

export const allPlanSets = evolu.createQuery((db) =>
  db.selectFrom('planSet').selectAll().where('isDeleted', 'is', null),
)

/** A single exercise by id (non-deleted). */
export const exerciseById = (id: ExerciseId) =>
  evolu.createQuery((db) =>
    db.selectFrom('exercise').selectAll().where('id', '=', id).where('isDeleted', 'is', null),
  )

/** A single photo by id (non-deleted). */
export const photoById = (id: ExercisePhotoId) =>
  evolu.createQuery((db) =>
    db.selectFrom('exercisePhoto').selectAll().where('id', '=', id).where('isDeleted', 'is', null),
  )

/** All photos for an exercise, newest first. */
export const photosForExercise = (exerciseId: ExerciseId) =>
  evolu.createQuery((db) =>
    db
      .selectFrom('exercisePhoto')
      .selectAll()
      .where('isDeleted', 'is', null)
      .where('exerciseId', '=', exerciseId)
      .orderBy('createdAt', 'desc'),
  )

/**
 * All in-progress sessions, most recent first — either actively running or paused. Paused
 * sessions must still surface so the user can resume (or discard) them, so this
 * matches both statuses rather than 'active' alone.
 */
export const activeWorkoutSession = evolu.createQuery((db) =>
  db
    .selectFrom('workoutSession')
    .selectAll()
    .where('isDeleted', 'is', null)
    .where('status', 'in', [status('active'), status('paused')])
    .orderBy('startedAt', 'desc')
    .orderBy('id', 'desc'),
)

/** Exercises within a session, in order. */
export const workoutExercisesForSession = (sessionId: WorkoutSessionId) =>
  evolu.createQuery((db) =>
    db
      .selectFrom('workoutExercise')
      .selectAll()
      .where('isDeleted', 'is', null)
      .where('workoutSessionId', '=', sessionId)
      .orderBy('orderIndex'),
  )

/**
 * Exercises within a session joined to their `exercise` for display (name,
 * type, primary photo). We intentionally do not filter the exercise's
 * `isDeleted` here so a workout keeps rendering even if the underlying
 * exercise is soft-deleted later.
 */
export const sessionExercises = (sessionId: WorkoutSessionId) =>
  evolu.createQuery((db) =>
    db
      .selectFrom('workoutExercise')
      .innerJoin('exercise', 'exercise.id', 'workoutExercise.exerciseId')
      .where('workoutExercise.isDeleted', 'is', null)
      .where('workoutExercise.workoutSessionId', '=', sessionId)
      .select([
        'workoutExercise.id as id',
        'workoutExercise.exerciseId as exerciseId',
        'workoutExercise.orderIndex as orderIndex',
        'workoutExercise.notes as notes',
        'workoutExercise.supersetGroup as supersetGroup',
        'exercise.name as exerciseName',
        'exercise.type as exerciseType',
        'exercise.bodyPart as bodyPart',
        'exercise.equipment as equipment',
        'exercise.primaryPhotoId as primaryPhotoId',
      ])
      .orderBy('workoutExercise.orderIndex'),
  )

/**
 * Completed sets in a session, joined to their exercise's name and body part,
 * with weight/reps for volume — feeds the live muscle-distribution map. Requires
 * `completedAt` so prescribed-but-unconfirmed sets (e.g. a plan's ghost targets)
 * don't inflate the map before the user actually logs them. Soft-deleted rows
 * are excluded.
 */
export const sessionSetsForDistribution = (sessionId: WorkoutSessionId) =>
  evolu.createQuery((db) =>
    db
      .selectFrom('exerciseSet')
      .innerJoin('workoutExercise', 'workoutExercise.id', 'exerciseSet.workoutExerciseId')
      .innerJoin('exercise', 'exercise.id', 'workoutExercise.exerciseId')
      .where('exerciseSet.isDeleted', 'is', null)
      .where('exerciseSet.completedAt', 'is not', null)
      .where('workoutExercise.isDeleted', 'is', null)
      .where('workoutExercise.workoutSessionId', '=', sessionId)
      .select([
        'exerciseSet.id as id',
        'exerciseSet.weightKg as weightKg',
        'exerciseSet.reps as reps',
        'workoutExercise.exerciseId as exerciseId',
        'exercise.name as exerciseName',
        'exercise.bodyPart as bodyPart',
      ])
      .orderBy('workoutExercise.orderIndex'),
  )

/** Sets for a workout exercise, in order. */
export const setsForWorkoutExercise = (workoutExerciseId: WorkoutExerciseId) =>
  evolu.createQuery((db) =>
    db
      .selectFrom('exerciseSet')
      .selectAll()
      .where('isDeleted', 'is', null)
      .where('workoutExerciseId', '=', workoutExerciseId)
      .orderBy('orderIndex'),
  )

/**
 * Every completed set ever logged for an exercise, across all sessions, with
 * the owning session's id and start time. Feeds "last performance" and "best
 * set" (PR) calculations. Newest session first, then set order.
 */
export const completedSetsForExercise = (exerciseId: ExerciseId) =>
  evolu.createQuery((db) =>
    db
      .selectFrom('exerciseSet')
      .innerJoin('workoutExercise', 'workoutExercise.id', 'exerciseSet.workoutExerciseId')
      .innerJoin('workoutSession', 'workoutSession.id', 'workoutExercise.workoutSessionId')
      .where('exerciseSet.isDeleted', 'is', null)
      .where('exerciseSet.completedAt', 'is not', null)
      .where('workoutExercise.isDeleted', 'is', null)
      .where('workoutSession.isDeleted', 'is', null)
      .where('workoutExercise.exerciseId', '=', exerciseId)
      .select([
        'exerciseSet.id as id',
        'exerciseSet.orderIndex as orderIndex',
        'exerciseSet.weightKg as weightKg',
        'exerciseSet.reps as reps',
        'exerciseSet.addedWeightKg as addedWeightKg',
        'exerciseSet.assistanceWeightKg as assistanceWeightKg',
        'exerciseSet.durationSec as durationSec',
        'exerciseSet.distanceMeters as distanceMeters',
        'exerciseSet.elevationMeters as elevationMeters',
        'exerciseSet.setType as setType',
        'exerciseSet.rpe as rpe',
        'workoutExercise.workoutSessionId as sessionId',
        'workoutSession.startedAt as sessionStartedAt',
      ])
      .orderBy('workoutSession.startedAt', 'desc')
      .orderBy('exerciseSet.orderIndex'),
  )

const zero = 0 as typeof Evolu.NonNegativeInt.Type

type QueryDb = Parameters<Parameters<typeof evolu.createQuery>[0]>[0]

/**
 * Cards only need two visits. Rank sessions, not sets, and drop empty
 * metrics before ranking so blank sessions cannot displace useful history.
 * Include the current workout, matching completedSetsForExercise.
 */
const lastVisits = (ids?: readonly ExerciseId[]) =>
  evolu.createQuery((db) => {
    let visits = db
      .selectFrom('exerciseSet')
      .innerJoin('workoutExercise', 'workoutExercise.id', 'exerciseSet.workoutExerciseId')
      .innerJoin('workoutSession', 'workoutSession.id', 'workoutExercise.workoutSessionId')
      .where('exerciseSet.isDeleted', 'is', null)
      .where('exerciseSet.completedAt', 'is not', null)
      .where('workoutExercise.isDeleted', 'is', null)
      .where('workoutSession.isDeleted', 'is', null)
      .select([
        'exerciseSet.id as id',
        'exerciseSet.orderIndex as orderIndex',
        'exerciseSet.weightKg as weightKg',
        'exerciseSet.reps as reps',
        'exerciseSet.addedWeightKg as addedWeightKg',
        'exerciseSet.assistanceWeightKg as assistanceWeightKg',
        'exerciseSet.durationSec as durationSec',
        'exerciseSet.distanceMeters as distanceMeters',
        'exerciseSet.elevationMeters as elevationMeters',
        'exerciseSet.setType as setType',
        'exerciseSet.rpe as rpe',
        'workoutExercise.exerciseId as exerciseId',
        'workoutExercise.workoutSessionId as sessionId',
        'workoutSession.startedAt as sessionStartedAt',
      ])
      .where('workoutSession.startedAt', 'is not', null)
      .where((eb) =>
        eb.or([
          eb('exerciseSet.weightKg', '>', zero),
          eb('exerciseSet.reps', '>', zero),
          eb('exerciseSet.addedWeightKg', '>', zero),
          eb('exerciseSet.assistanceWeightKg', '>', zero),
          eb('exerciseSet.durationSec', '>', zero),
          eb('exerciseSet.distanceMeters', '>', zero),
          eb('exerciseSet.elevationMeters', '>', zero),
        ]),
      )
      .select((eb) =>
        eb.fn
          .agg<number>('dense_rank')
          .over((w) =>
            w
              .partitionBy('workoutExercise.exerciseId')
              .orderBy('workoutSession.startedAt', 'desc')
              .orderBy('workoutSession.id', 'desc'),
          )
          .as('visit'),
      )
    if (ids)
      visits = ids.length ? visits.where('workoutExercise.exerciseId', 'in', ids) : visits.limit(0)
    return db
      .selectFrom(visits.as('visits'))
      .selectAll()
      .where('visit', '<=', 2)
      .orderBy('sessionStartedAt', 'desc')
      .orderBy('sessionId', 'desc')
      .orderBy('orderIndex')
  })

export const completedSetsIndex = lastVisits()
export const recentSetsIndex = (ids: readonly ExerciseId[]) => lastVisits(ids)

/** Finished sessions, newest first (workout history). */
const finishedSessions = (db: QueryDb) =>
  db
    .selectFrom('workoutSession')
    .selectAll()
    .where('isDeleted', 'is', null)
    .where('status', '=', status('finished'))
    .orderBy('startedAt', 'desc')
    .orderBy('id', 'desc')

export const finishedWorkoutSessions = evolu.createQuery(finishedSessions)
export const latestFinishedWorkout = evolu.createQuery((db) => finishedSessions(db).limit(1))
export const finishedWorkout = (id?: WorkoutSessionId) =>
  id ? evolu.createQuery((db) => finishedSessions(db).where('id', '=', id)) : latestFinishedWorkout

const finishedRows = (db: QueryDb) =>
  db
    .selectFrom('exerciseSet')
    .innerJoin('workoutExercise', 'workoutExercise.id', 'exerciseSet.workoutExerciseId')
    .innerJoin('workoutSession', 'workoutSession.id', 'workoutExercise.workoutSessionId')
    .innerJoin('exercise', 'exercise.id', 'workoutExercise.exerciseId')
    .where('exerciseSet.isDeleted', 'is', null)
    .where('exerciseSet.completedAt', 'is not', null)
    .where('workoutExercise.isDeleted', 'is', null)
    .where('workoutSession.isDeleted', 'is', null)
    .where('workoutSession.status', '=', status('finished'))
    .select([
      'exerciseSet.id as id',
      'exerciseSet.weightKg as weightKg',
      'exerciseSet.reps as reps',
      'exerciseSet.addedWeightKg as addedWeightKg',
      'exerciseSet.assistanceWeightKg as assistanceWeightKg',
      'exerciseSet.durationSec as durationSec',
      'exerciseSet.distanceMeters as distanceMeters',
      'exerciseSet.elevationMeters as elevationMeters',
      'exerciseSet.setType as setType',
      'workoutExercise.exerciseId as exerciseId',
      'workoutExercise.orderIndex as exerciseOrder',
      'exercise.name as exerciseName',
      'exercise.type as exerciseType',
      'exercise.bodyPart as bodyPart',
      'workoutExercise.workoutSessionId as sessionId',
      'workoutSession.startedAt as sessionStartedAt',
    ])

type WindowFilter = {
  start?: string
  end?: string
  exercise?: string
  session?: WorkoutSessionId
}

const scope = (db: QueryDb, { start, end, exercise, session }: WindowFilter) => {
  let rows = finishedRows(db)
  if (start) rows = rows.where('workoutSession.startedAt', '>=', start as typeof Evolu.DateIso.Type)
  if (end) rows = rows.where('workoutSession.startedAt', '<', end as typeof Evolu.DateIso.Type)
  if (exercise) rows = rows.where('workoutExercise.exerciseId', '=', exercise as ExerciseId)
  if (session !== undefined) rows = rows.where('workoutSession.id', '=', session)
  return rows
}

/**
 * History before the selected period is needed only as a record baseline.
 * Only weighted sets earn records. Use the same tie-breaks as compareSets,
 * including reps-first freeform sets. For a recap also retain the previous
 * visit so bodyweight, duration and distance comparisons work independently.
 */
function historyWithBaseline(db: QueryDb, filter: WindowFilter) {
  const current = scope(db, filter)
  if (!filter.start) return current
  const matching = current.clearSelect().select('workoutExercise.exerciseId').distinct()
  const older = scope(db, { end: filter.start })
    .clearSelect()
    .where('workoutExercise.exerciseId', 'in', matching)
    .where((eb) =>
      eb.or([
        eb('exerciseSet.setType', 'is', null),
        eb('exerciseSet.setType', '!=', 'warmup' as typeof Evolu.NonEmptyString100.Type),
      ]),
    )
    .where((eb) =>
      eb.or([
        eb('exerciseSet.weightKg', '>', zero),
        eb('exerciseSet.reps', '>', zero),
        eb('exerciseSet.addedWeightKg', '>', zero),
        eb('exerciseSet.assistanceWeightKg', '>', zero),
        eb('exerciseSet.durationSec', '>', zero),
        eb('exerciseSet.distanceMeters', '>', zero),
        eb('exerciseSet.elevationMeters', '>', zero),
      ]),
    )
    .select('exerciseSet.id as id')
    .select((eb) =>
      eb.fn
        .agg<number>('row_number')
        .over((w) =>
          w
            .partitionBy('workoutExercise.exerciseId')
            .orderBy(
              eb
                .case('exercise.type')
                .when('bodyweight' as typeof Evolu.NonEmptyString100.Type)
                .then(eb.fn.coalesce('exerciseSet.reps', eb.lit(0)))
                .when('freeform' as typeof Evolu.NonEmptyString100.Type)
                .then(eb.fn.coalesce('exerciseSet.reps', eb.lit(0)))
                .when('timed' as typeof Evolu.NonEmptyString100.Type)
                .then(eb.fn.coalesce('exerciseSet.durationSec', eb.lit(0)))
                .when('distance' as typeof Evolu.NonEmptyString100.Type)
                .then(eb.fn.coalesce('exerciseSet.distanceMeters', eb.lit(0)))
                .else(eb.fn.coalesce('exerciseSet.weightKg', eb.lit(0)))
                .end(),
              'desc',
            )
            .orderBy(
              eb
                .case('exercise.type')
                .when('bodyweight' as typeof Evolu.NonEmptyString100.Type)
                .then(eb.fn.coalesce('exerciseSet.addedWeightKg', eb.lit(0)))
                .when('freeform' as typeof Evolu.NonEmptyString100.Type)
                .then(eb.fn.coalesce('exerciseSet.weightKg', eb.lit(0)))
                .when('distance' as typeof Evolu.NonEmptyString100.Type)
                .then(eb.fn.coalesce('exerciseSet.elevationMeters', eb.lit(0)))
                .else(eb.fn.coalesce('exerciseSet.reps', eb.lit(0)))
                .end(),
              'desc',
            )
            .orderBy(eb.fn.coalesce('exerciseSet.durationSec', eb.lit(0)), 'desc')
            .orderBy(eb.fn.coalesce('exerciseSet.distanceMeters', eb.lit(0)), 'desc')
            .orderBy(eb.fn.coalesce('exerciseSet.elevationMeters', eb.lit(0)), 'desc'),
        )
        .as('best'),
    )
  const best = db.selectFrom(older.as('ranked')).select('id').where('best', '=', 1)
  const prior = filter.session
    ? db
        .selectFrom(
          older
            .select((eb) =>
              eb.fn
                .agg<number>('dense_rank')
                .over((w) =>
                  w
                    .partitionBy('workoutExercise.exerciseId')
                    .orderBy('workoutSession.startedAt', 'desc')
                    .orderBy('workoutSession.id', 'desc'),
                )
                .as('visit'),
            )
            .as('ranked'),
        )
        .select('id')
        .where((eb) => eb.or([eb('best', '=', 1), eb('visit', '=', 1)]))
    : best
  return current.unionAll(finishedRows(db).where('exerciseSet.id', 'in', prior))
}

export const scopedFinishedSets = (filter: WindowFilter) =>
  evolu.createQuery((db) => historyWithBaseline(db, filter))

/** Options don't depend on the date filter, and include archived exercises. */
export const progressExercises = evolu.createQuery((db) =>
  finishedRows(db)
    .clearSelect()
    .select(['exercise.id as id', 'exercise.name as name'])
    .distinct()
    .orderBy('name')
    .orderBy('id'),
)

export const progressSessions = (filter: WindowFilter) =>
  evolu.createQuery((db) => {
    let rows = finishedSessions(db)
      .clearSelect()
      .select(['id', 'startedAt', 'finishedAt', 'pausedTotalSec'])
    if (filter.start)
      rows = rows.where('startedAt', '>=', filter.start as typeof Evolu.DateIso.Type)
    if (filter.end) rows = rows.where('startedAt', '<', filter.end as typeof Evolu.DateIso.Type)
    if (filter.exercise)
      rows = rows.where('id', 'in', scope(db, filter).clearSelect().select('workoutSession.id'))
    return rows
  })

export const finishedSessionSets = evolu.createQuery(finishedRows)

/**
 * Completed sets within a single session, joined to their exercise, with the
 * full metric columns needed to render each set per its type. Ordered by
 * exercise then set; callers group by `workoutExerciseId` for the breakdown on
 * the session detail screen.
 */
export const sessionSetsDetailed = (sessionId: WorkoutSessionId) =>
  evolu.createQuery((db) =>
    db
      .selectFrom('exerciseSet')
      .innerJoin('workoutExercise', 'workoutExercise.id', 'exerciseSet.workoutExerciseId')
      .innerJoin('exercise', 'exercise.id', 'workoutExercise.exerciseId')
      .where('exerciseSet.isDeleted', 'is', null)
      .where('exerciseSet.completedAt', 'is not', null)
      .where('workoutExercise.isDeleted', 'is', null)
      .where('workoutExercise.workoutSessionId', '=', sessionId)
      .select([
        'exerciseSet.id as id',
        'exerciseSet.orderIndex as orderIndex',
        'exerciseSet.weightKg as weightKg',
        'exerciseSet.reps as reps',
        'exerciseSet.addedWeightKg as addedWeightKg',
        'exerciseSet.assistanceWeightKg as assistanceWeightKg',
        'exerciseSet.durationSec as durationSec',
        'exerciseSet.distanceMeters as distanceMeters',
        'exerciseSet.elevationMeters as elevationMeters',
        'exerciseSet.setType as setType',
        'workoutExercise.id as workoutExerciseId',
        'workoutExercise.orderIndex as exerciseOrder',
        'workoutExercise.exerciseId as exerciseId',
        'exercise.name as exerciseName',
        'exercise.type as exerciseType',
        'exercise.bodyPart as bodyPart',
        'exercise.primaryPhotoId as primaryPhotoId',
      ])
      .orderBy('workoutExercise.orderIndex')
      .orderBy('exerciseSet.orderIndex'),
  )

/**
 * Completed sets within a session, with every metric column plus the owning
 * `workoutExerciseId` and exercise order. Feeds "repeat this workout": each
 * completed set is copied verbatim into a fresh session as an incomplete ghost
 * the user confirms or edits. Grouped by `workoutExerciseId` in JS. Ordered by
 * exercise then set so the rebuilt session preserves the original order.
 */
export const sessionSetsForRepeat = (sessionId: WorkoutSessionId) =>
  evolu.createQuery((db) =>
    db
      .selectFrom('exerciseSet')
      .innerJoin('workoutExercise', 'workoutExercise.id', 'exerciseSet.workoutExerciseId')
      .where('exerciseSet.isDeleted', 'is', null)
      .where('exerciseSet.completedAt', 'is not', null)
      .where('workoutExercise.isDeleted', 'is', null)
      .where('workoutExercise.workoutSessionId', '=', sessionId)
      .select([
        'exerciseSet.id as id',
        'exerciseSet.orderIndex as orderIndex',
        'exerciseSet.weightKg as weightKg',
        'exerciseSet.reps as reps',
        'exerciseSet.addedWeightKg as addedWeightKg',
        'exerciseSet.assistanceWeightKg as assistanceWeightKg',
        'exerciseSet.durationSec as durationSec',
        'exerciseSet.distanceMeters as distanceMeters',
        'exerciseSet.elevationMeters as elevationMeters',
        'exerciseSet.inclinePercent as inclinePercent',
        'exerciseSet.speedKmh as speedKmh',
        'exerciseSet.resistanceLevel as resistanceLevel',
        'exerciseSet.rpe as rpe',
        'exerciseSet.setType as setType',
        'workoutExercise.id as workoutExerciseId',
        'workoutExercise.orderIndex as exerciseOrder',
      ])
      .orderBy('workoutExercise.orderIndex')
      .orderBy('exerciseSet.orderIndex'),
  )

/** A single session by id (any status, non-deleted). */
export const sessionById = (id: WorkoutSessionId) =>
  evolu.createQuery((db) =>
    db.selectFrom('workoutSession').selectAll().where('id', '=', id).where('isDeleted', 'is', null),
  )

/**
 * Completed sets within a finished session, joined to their exercise (for
 * body part / volume / naming). Feeds the Home "last workout" card and the
 * Finish summary. Ordered by exercise then set.
 */
export const completedSetsForSession = (sessionId: WorkoutSessionId) =>
  evolu.createQuery((db) =>
    db
      .selectFrom('exerciseSet')
      .innerJoin('workoutExercise', 'workoutExercise.id', 'exerciseSet.workoutExerciseId')
      .innerJoin('exercise', 'exercise.id', 'workoutExercise.exerciseId')
      .where('exerciseSet.isDeleted', 'is', null)
      .where('exerciseSet.completedAt', 'is not', null)
      .where('workoutExercise.isDeleted', 'is', null)
      .where('workoutExercise.workoutSessionId', '=', sessionId)
      .select([
        'exerciseSet.id as id',
        'exerciseSet.weightKg as weightKg',
        'exerciseSet.reps as reps',
        'workoutExercise.exerciseId as exerciseId',
        'workoutExercise.orderIndex as exerciseOrder',
        'exercise.bodyPart as bodyPart',
      ])
      .orderBy('workoutExercise.orderIndex'),
  )

// One row per exercise, newest first. The picker needs all, Today only six.
const performed = (db: QueryDb) =>
  db
    .selectFrom('exerciseSet')
    .innerJoin('workoutExercise', 'workoutExercise.id', 'exerciseSet.workoutExerciseId')
    .innerJoin('workoutSession', 'workoutSession.id', 'workoutExercise.workoutSessionId')
    .innerJoin('exercise', 'exercise.id', 'workoutExercise.exerciseId')
    .where('exerciseSet.isDeleted', 'is', null)
    .where('exerciseSet.completedAt', 'is not', null)
    .where('workoutExercise.isDeleted', 'is', null)
    .where('workoutSession.isDeleted', 'is', null)
    .where('workoutSession.status', '=', status('finished'))
    .where('exercise.isDeleted', 'is', null)
    .select([
      'exercise.id as id',
      'exercise.name as name',
      'exercise.type as type',
      'exercise.bodyPart as bodyPart',
      'exercise.equipment as equipment',
      'exercise.primaryPhotoId as primaryPhotoId',
    ])
    .select((eb) => eb.fn.max('workoutSession.startedAt').as('startedAt'))
    .groupBy('exercise.id')
    .orderBy('startedAt', 'desc')
    .orderBy('exercise.id')

export const performedExercises = evolu.createQuery(performed)
export const recentExercises = evolu.createQuery((db) => performed(db).limit(6))

// --- Plans (routines) -----------------------------------------------------

/**
 * Active plans for the library, newest first. Archived plans are kept (not
 * deleted) but intentionally excluded here so the picker stays uncluttered.
 */
const planLibrary = (db: QueryDb) =>
  db
    .selectFrom('plan')
    .selectAll()
    .where('isDeleted', 'is', null)
    .where('status', '=', planStatusValue('active'))
    .orderBy('createdAt', 'desc')

export const activePlans = evolu.createQuery(planLibrary)
export const latestPlan = evolu.createQuery((db) => planLibrary(db).limit(1))

export const archivedPlans = evolu.createQuery((db) =>
  db
    .selectFrom('plan')
    .selectAll()
    .where('isDeleted', 'is', null)
    .where('status', '=', planStatusValue('archived'))
    .orderBy('updatedAt', 'desc'),
)

/** A single plan by id (any status, non-deleted). */
export const planById = (id: PlanId) =>
  evolu.createQuery((db) =>
    db.selectFrom('plan').selectAll().where('id', '=', id).where('isDeleted', 'is', null),
  )

/**
 * Exercises within a plan joined to their `exercise` for display (name, type,
 * body part, primary photo). As with `sessionExercises`, the exercise's own
 * `isDeleted` is not filtered so a plan keeps rendering if an exercise is
 * soft-deleted later.
 */
export const planExercises = (planId: PlanId) =>
  evolu.createQuery((db) =>
    db
      .selectFrom('planExercise')
      .innerJoin('exercise', 'exercise.id', 'planExercise.exerciseId')
      .where('planExercise.isDeleted', 'is', null)
      .where('planExercise.planId', '=', planId)
      .select([
        'planExercise.id as id',
        'planExercise.exerciseId as exerciseId',
        'planExercise.orderIndex as orderIndex',
        'planExercise.notes as notes',
        'planExercise.supersetGroup as supersetGroup',
        'exercise.name as exerciseName',
        'exercise.type as exerciseType',
        'exercise.bodyPart as bodyPart',
        'exercise.equipment as equipment',
        'exercise.primaryPhotoId as primaryPhotoId',
      ])
      .orderBy('planExercise.orderIndex'),
  )

/** Target sets for a plan exercise, in order. */
export const planSetsForPlanExercise = (planExerciseId: PlanExerciseId) =>
  evolu.createQuery((db) =>
    db
      .selectFrom('planSet')
      .selectAll()
      .where('isDeleted', 'is', null)
      .where('planExerciseId', '=', planExerciseId)
      .orderBy('orderIndex'),
  )

/**
 * Every target set across all exercises in a plan, with its owning
 * `planExerciseId`. One query feeds plan instantiation (grouped by exercise in
 * JS) — avoiding an N+1 query per plan exercise.
 */
export const planSetsForPlan = (planId: PlanId) =>
  evolu.createQuery((db) =>
    db
      .selectFrom('planSet')
      .innerJoin('planExercise', 'planExercise.id', 'planSet.planExerciseId')
      .where('planSet.isDeleted', 'is', null)
      .where('planExercise.isDeleted', 'is', null)
      .where('planExercise.planId', '=', planId)
      .select([
        'planSet.id as id',
        'planSet.planExerciseId as planExerciseId',
        'planSet.orderIndex as orderIndex',
        'planSet.weightKg as weightKg',
        'planSet.reps as reps',
        'planSet.addedWeightKg as addedWeightKg',
        'planSet.durationSec as durationSec',
        'planSet.distanceMeters as distanceMeters',
        'planSet.elevationMeters as elevationMeters',
        'planSet.setType as setType',
      ])
      .orderBy('planSet.orderIndex'),
  )

export const allGyms = evolu.createQuery((db) =>
  db.selectFrom('gym').selectAll().where('isDeleted', 'is', null).orderBy('name').orderBy('id'),
)

/** Actual visits only. The Progress record baseline would look like a training day. */
export const coachSets = (start: string, end: string) =>
  evolu.createQuery((db) =>
    scope(db, { start, end })
      .select(['exerciseSet.orderIndex as position', 'exerciseSet.rpe as rpe'])
      .orderBy('workoutSession.startedAt', 'desc')
      .orderBy('workoutSession.id', 'desc')
      .orderBy('workoutExercise.orderIndex')
      .orderBy('exerciseSet.orderIndex'),
  )
