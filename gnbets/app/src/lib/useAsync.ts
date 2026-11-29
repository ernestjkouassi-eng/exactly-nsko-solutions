import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from './toast'

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[], opts: { enabled?: boolean } = {}) {
  const toast = useToast()
  const [data, setData] = useState<T | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const seq = useRef(0)
  const enabled = opts.enabled ?? true

  const run = useCallback(async () => {
    if (!enabled) {
      setLoading(false)
      return
    }
    const my = ++seq.current
    setLoading(true)
    try {
      const v = await fn()
      if (my === seq.current) {
        setData(v)
        setError(null)
      }
    } catch (e) {
      if (my === seq.current) {
        setError(e)
        toast.error(e)
      }
    } finally {
      if (my === seq.current) setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled])

  useEffect(() => {
    void run()
  }, [run])

  return { data, loading, error, reload: run, setData }
}
