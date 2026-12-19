import { useState } from 'react'
import { useQuery } from '@evolu/react'
import { photosForExercise } from '@/evolu/queries'
import type { ExerciseId } from '@/evolu/schema'
import { usePhotoUrl } from '@/shared/utils/usePhotoUrl'
import { useOnlineStatus } from '@/shared/utils/useOnlineStatus'

export function SavedDemo({ id, animation }: { id: ExerciseId; animation: string }) {
  const photos = useQuery(photosForExercise(id))
  const ref = photos.find((p) => p.caption === 'Catalog demo')?.localUri
  const url = usePhotoUrl(ref)
  return <Demo key={url ?? animation} src={url ?? animation} local={!!url} />
}

export function Demo({ src, local = false }: { src: string; local?: boolean }) {
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  const online = useOnlineStatus()
  const available = local || online
  return (
    <div className="mb-3 rounded-control bg-inset px-3 py-1">
      {playing && available && (
        <img
          src={src}
          referrerPolicy="no-referrer"
          alt="Exercise demonstration"
          className="mx-auto mt-2 h-44 w-full rounded-control object-contain"
          onError={() => {
            setPlaying(false)
            setFailed(true)
          }}
        />
      )}
      <button
        type="button"
        className="min-h-touch text-sm font-semibold text-accent disabled:text-muted"
        disabled={!available}
        onClick={() => {
          setPlaying(!playing)
          setFailed(false)
        }}
      >
        {!available
          ? 'Demo needs a connection'
          : playing
            ? 'Stop demo'
            : failed
              ? 'Retry demo'
              : local
                ? 'Play saved demo'
                : 'Play demo from GitHub'}
      </button>
      {failed && (
        <p role="status" className="pb-2 text-caption text-muted">
          Could not load the animation. Instructions are still available.
        </p>
      )}
    </div>
  )
}
