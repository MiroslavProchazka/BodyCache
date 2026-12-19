import { isBuiltin } from 'node:module'
import type { DatabaseSync } from 'node:sqlite'
import { deserializeQuery, type Query } from '@evolu/common/local-first'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { RowOf } from './rows'
import type { ExerciseId, WorkoutSessionId } from './schema'
import {
  coachSets,
  completedSetsIndex,
  latestFinishedWorkout,
  progressExercises,
  progressSessions,
  recentExercises,
  recentSetsIndex,
  scopedFinishedSets,
} from './queries'
import { performanceHistory } from '../features/workouts/progress'
import { muscleWorkload } from '../features/workouts/muscleWorkload'
import { buildLastPerformanceIndex } from '../features/exercises/lastPerformance'
import { INDEX_DEFINITIONS } from './indexes'

// Exercise the actual compiled Evolu queries, without opening the user's DB.
vi.mock('./evolu', async () => ({
  evolu: { createQuery: (await import('@evolu/common/local-first')).createQuery },
}))

const date = (day: number) => new Date(Date.UTC(2018, 0, day)).toISOString()

// node:sqlite ships unflagged from Node 22.13. Older Node 22 still runs the pure tests.
describe.skipIf(!isBuiltin('node:sqlite'))(
  'history at 3,000 workouts / 48,000 completed sets',
  () => {
    let db: DatabaseSync
    const read = <Q extends Query>(query: Q) => {
      const { sql, parameters } = deserializeQuery(query)
      return db.prepare(sql).all(...parameters) as RowOf<Q>[]
    }
    beforeAll(async () => {
      const { DatabaseSync } = await import('node:sqlite')
      db = new DatabaseSync(':memory:')
      db.exec(`
 CREATE TABLE workoutSession (id TEXT PRIMARY KEY, startedAt TEXT, finishedAt TEXT, status TEXT, isDeleted INTEGER, pausedTotalSec INTEGER);
 CREATE TABLE workoutExercise (id TEXT PRIMARY KEY, workoutSessionId TEXT, exerciseId TEXT, isDeleted INTEGER, orderIndex INTEGER);
 CREATE TABLE exerciseSet (id TEXT PRIMARY KEY, workoutExerciseId TEXT, completedAt TEXT, isDeleted INTEGER, weightKg REAL, reps INTEGER, durationSec INTEGER, distanceMeters REAL, elevationMeters REAL, setType TEXT, rpe INTEGER, addedWeightKg REAL, assistanceWeightKg REAL, orderIndex INTEGER);
 CREATE TABLE exercise (id TEXT PRIMARY KEY, name TEXT, type TEXT, bodyPart TEXT, equipment TEXT, primaryPhotoId TEXT, isDeleted INTEGER);
 INSERT INTO exercise(id,name,type,bodyPart) VALUES ('press','Press','strength','chest'),('row','Row','strength','back'),('squat','Squat','strength','legs'),('run','Run','distance','cardio');
 WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<3000)
 INSERT INTO workoutSession(id,startedAt,status) SELECT i,strftime('%Y-%m-%dT%H:%M:%fZ','2017-12-31','+'||i||' days'),'finished' FROM n;
 INSERT INTO workoutExercise(id,workoutSessionId,exerciseId,orderIndex)
 SELECT w.id||e.id,w.id,e.id,e.rowid FROM workoutSession w CROSS JOIN exercise e;
 WITH positions(i) AS (VALUES (1),(2),(3),(4))
 INSERT INTO exerciseSet(id,workoutExerciseId,completedAt,weightKg,reps,distanceMeters,orderIndex)
 SELECT b.id||i,b.id,'done', CASE WHEN exerciseId!='run' THEN CASE WHEN workoutSessionId='1' THEN 120 WHEN workoutSessionId='3000' THEN 95 ELSE 90 END END,
 CASE WHEN exerciseId!='run' THEN i END,CASE WHEN exerciseId='run' THEN 1000+i END,i FROM workoutExercise b CROSS JOIN positions;
 -- A prior warm-up cannot set a record, and a blank visit cannot displace last time.
 UPDATE exerciseSet SET setType='warmup',weightKg=500 WHERE id='21press4';
 UPDATE exerciseSet SET weightKg=null,reps=null WHERE workoutExerciseId='2999press';
 `)
      for (const { table, name, column } of INDEX_DEFINITIONS) {
        if (['workoutSession', 'workoutExercise', 'exerciseSet', 'exercise'].includes(table))
          db.exec('CREATE INDEX ' + name + ' ON ' + table + '(' + column + ')')
      }
    })
    afterAll(() => db?.close())
    it('bounds actual coach history to 12 weeks, newest visit first', () => {
      const rows = read(coachSets(date(2917), date(3001)))
      expect(rows).toHaveLength(84 * 16)
      expect(rows[0]).toMatchObject({ sessionId: '3000', position: 1 })
      expect(rows[rows.length - 1].sessionId).toBe('2917')
    })
    it('restricts each card to its last two nonempty visits without dropping sets', () => {
      expect(read(latestFinishedWorkout).map((row) => row.id)).toEqual(['3000'])
      expect(read(recentExercises)).toHaveLength(4)
      expect(read(progressExercises)).toHaveLength(4)
      const rows = read(completedSetsIndex)
      expect(rows).toHaveLength(32)
      const press = buildLastPerformanceIndex(rows).get('press')!
      expect(press.lastSessionSets).toHaveLength(4)
      expect(press.previousSessionSets.map((row) => row.sessionId)).toEqual(Array(4).fill('2998'))
      expect(read(recentSetsIndex(['press' as ExerciseId]))).toHaveLength(8)
      expect(read(recentSetsIndex([]))).toHaveLength(0)
    })
    it('returns 28 days plus at most one older baseline per exercise', () => {
      const scope = { start: date(2973), end: date(3001) }
      const rows = read(scopedFinishedSets(scope))
      expect(rows).toHaveLength(28 * 16 + 4)
      expect(read(progressSessions(scope))).toHaveLength(28)
      expect(
        rows.find((row) => row.exerciseId === 'press' && row.sessionId === '1')?.weightKg,
      ).toBe(120)
      expect(performanceHistory(rows).get('3000')?.get('press')?.record).toBe(false)
      const press = { ...scope, exercise: 'press' }
      expect(read(scopedFinishedSets(press))).toHaveLength(28 * 4 + 1)
      expect(read(progressSessions({ ...scope, exercise: 'unknown' }))).toHaveLength(0)
    })
    it('keeps the previous working visit and the earlier record in a single recap', () => {
      const rows = read(
        scopedFinishedSets({ start: date(3000), session: '3000' as WorkoutSessionId }),
      )
      expect(rows.length).toBeLessThanOrEqual(36)
      const recap = performanceHistory(rows).get('3000')!
      expect(recap.get('press')?.previous?.sessionId).toBe('2998')
      expect(recap.get('press')?.record).toBe(false)
      expect(recap.get('run')?.previous?.distanceMeters).toBe(1004)
    })
    it('retains the explicit all-time view, without classifying cardio as strength', () => {
      const all = read(scopedFinishedSets({}))
      expect(all).toHaveLength(48000)
      expect(performanceHistory(all).size).toBe(3000)
      expect(muscleWorkload(all)).toMatchObject({ count: 47999, mapped: 35999 })
    })
  },
)
