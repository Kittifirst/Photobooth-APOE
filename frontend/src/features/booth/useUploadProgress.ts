import { useEffect, useState } from 'react'

import { useApiClient } from '../../shared/api/ApiClientContext'

/** How often the booth asks how far the upload is while the guest waits. */
export const UPLOAD_POLL_MS = 500

/**
 * How far the visit's upload to Google Drive is (0 to 1), asked now and then while `active`;
 * null while it is not known (no Drive, not started, or the booth could not ask).
 */
export function useUploadProgress(sessionId: string | null | undefined, active: boolean) {
  const api = useApiClient()
  const [share, setShare] = useState<number | null>(null)
  useEffect(() => {
    if (!sessionId || !active) return undefined
    let alive = true
    const ask = () => {
      void api
        .uploadProgress(sessionId)
        .then((answer) => {
          if (alive && typeof answer.share === 'number') setShare(answer.share)
        })
        .catch(() => undefined)
    }
    ask()
    const timer = window.setInterval(ask, UPLOAD_POLL_MS)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [api, sessionId, active])
  return share
}
