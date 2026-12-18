import { useCallback, useEffect, useState } from 'react'
import {
  createAddress,
  deleteAddress,
  fetchAddresses,
  setDefaultAddress,
  updateAddress,
} from '../services/addressApi'
import { parseApiError } from '../utilities/apiError'
import { useAuth } from './useAuth'

const EMPTY = []

/**
 * Loads and mutates the signed-in user's saved addresses. Mutations re-read
 * the list from the server so server-side rules (default promotion on delete,
 * one default per type) are always reflected without duplicating them here.
 */
export function useAddresses() {
  const { user } = useAuth()
  const userId = user?.id ?? null

  // Carries the user it belongs to, so a stale list is discarded by
  // derivation instead of by a reset effect.
  const [loaded, setLoaded] = useState({ userId: null, data: EMPTY, error: null })

  const load = useCallback(async () => {
    if (!userId) return

    try {
      const result = await fetchAddresses()
      setLoaded({ userId, data: result?.data ?? EMPTY, error: null })
    } catch (requestError) {
      setLoaded({
        userId,
        data: EMPTY,
        error: parseApiError(requestError, 'Unable to load your saved addresses.').message,
      })
    }
  }, [userId])

  useEffect(() => {
    if (!userId) return undefined

    let cancelled = false

    async function run() {
      try {
        const result = await fetchAddresses()
        if (!cancelled) setLoaded({ userId, data: result?.data ?? EMPTY, error: null })
      } catch (requestError) {
        if (cancelled) return
        setLoaded({
          userId,
          data: EMPTY,
          error: parseApiError(requestError, 'Unable to load your saved addresses.').message,
        })
      }
    }

    run()
    return () => {
      cancelled = true
    }
  }, [userId])

  const save = useCallback(
    async (payload, id) => {
      const saved = id ? await updateAddress(id, payload) : await createAddress(payload)
      await load()
      return saved
    },
    [load],
  )

  const remove = useCallback(
    async (id) => {
      await deleteAddress(id)
      await load()
    },
    [load],
  )

  const makeDefault = useCallback(
    async (id) => {
      await setDefaultAddress(id)
      await load()
    },
    [load],
  )

  const isCurrent = loaded.userId === userId

  return {
    addresses: isCurrent ? loaded.data : EMPTY,
    isLoading: Boolean(userId) && !isCurrent,
    error: isCurrent ? loaded.error : null,
    refresh: load,
    save,
    remove,
    makeDefault,
  }
}
