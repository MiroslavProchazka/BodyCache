import { useEffect, useState } from 'react'
import { resolvePhotoUrl } from './photos'

/** Keep the URL valid only while its exact reference is displayed. */
export const usePhotoUrl = (ref: string | null | undefined): string | null => {
  const [photo, setPhoto] = useState<{ ref: string; url: string } | null>(null)
  useEffect(() => {
    if (!ref) return
    let disposed = false
    let url: string | null = null
    const release = () => {
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
    }
    void resolvePhotoUrl(ref)
      .then((resolved) => {
        url = resolved
        if (disposed) release()
        else if (url) setPhoto({ ref, url })
      })
      .catch(() => {
        // Storage can be blocked or unavailable. Leave the placeholder in view.
        if (!disposed) setPhoto(null)
      })
    return () => {
      disposed = true
      release()
      setPhoto(null)
    }
  }, [ref])
  return photo && photo.ref === ref ? photo.url : null
}
