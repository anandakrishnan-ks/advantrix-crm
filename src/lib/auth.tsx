import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from './supabase'
import type { Profile, UserRole } from './types'

interface AuthContextValue {
  session: Session | null
  profile: Profile | null
  loading: boolean
  configured: boolean
  authError: string | null
  sessionTimedOut: boolean
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  can: (roles: readonly UserRole[]) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)
const defaultSessionTimeoutMs = 30 * 60 * 1000
const configuredTimeoutMinutes = Number(import.meta.env.VITE_SESSION_TIMEOUT_MINUTES)
const sessionTimeoutMs = Number.isFinite(configuredTimeoutMinutes) && configuredTimeoutMinutes > 0
  ? configuredTimeoutMinutes * 60 * 1000
  : defaultSessionTimeoutMs

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [authError, setAuthError] = useState<string | null>(null)
  const [sessionTimedOut, setSessionTimedOut] = useState(false)

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }
    const client = supabase
    let mounted = true

    const sessionError = (reason: unknown) => {
      if (!mounted) return
      setSession(null)
      setProfile(null)
      setLoading(false)
      setAuthError(reason instanceof Error ? reason.message : 'Unable to restore your session.')
    }

    const syncSession = async (nextSession: Session | null) => {
      if (!mounted) return
      setSession(nextSession)
      if (!nextSession) {
        setProfile(null)
        setLoading(false)
        return
      }

      setLoading(true)
      setProfile(null)
      const { data, error } = await client
        .from('profiles')
        .select('id, full_name, role, avatar_url')
        .eq('id', nextSession.user.id)
        .maybeSingle()
      if (!mounted) return
      if (error) {
        setProfile(null)
        setAuthError(error.message)
      } else if (!data) {
        setProfile(null)
        setAuthError('Your account does not have an assigned workspace profile.')
      } else {
        setProfile(data as Profile)
        setAuthError(null)
      }
      setLoading(false)
    }

    void client.auth.getSession().then(({ data, error }) => {
      if (error) {
        sessionError(error)
        return
      }
      void syncSession(data.session)
    }, sessionError)

    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      // Defer profile I/O until the auth callback has released Supabase's lock.
      window.setTimeout(() => { void syncSession(nextSession) }, 0)
    })

    const syncAutoRefresh = () => {
      if (document.visibilityState === 'visible') void client.auth.startAutoRefresh()
      else void client.auth.stopAutoRefresh()
    }
    document.addEventListener('visibilitychange', syncAutoRefresh)
    syncAutoRefresh()

    return () => {
      mounted = false
      document.removeEventListener('visibilitychange', syncAutoRefresh)
      listener?.subscription?.unsubscribe?.()
    }
  }, [])

  useEffect(() => {
    if (!session || !supabase) return
    const client = supabase
    let active = true
    let timeoutId: number | undefined
    const expireSession = () => {
      setSessionTimedOut(true)
      void client.auth.signOut().then(({ error }) => {
        if (active && error) setAuthError(error.message)
      })
    }
    const resetTimeout = () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId)
      timeoutId = window.setTimeout(expireSession, sessionTimeoutMs)
    }
    const activityEvents: Array<keyof WindowEventMap> = ['mousedown', 'keydown', 'touchstart', 'scroll']
    activityEvents.forEach(event => window.addEventListener(event, resetTimeout))
    resetTimeout()
    return () => {
      active = false
      if (timeoutId !== undefined) window.clearTimeout(timeoutId)
      activityEvents.forEach(event => window.removeEventListener(event, resetTimeout))
    }
  }, [session])

  const value = useMemo<AuthContextValue>(() => ({
    session, profile, loading, configured: isSupabaseConfigured, authError, sessionTimedOut,
    signIn: async (email, password) => {
      if (!supabase) throw new Error('Supabase is not configured.')
      setSessionTimedOut(false)
      setAuthError(null)
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
    },
    signOut: async () => {
      if (!supabase) return
      setSessionTimedOut(false)
      setAuthError(null)
      const { error } = await supabase.auth.signOut()
      if (error) throw error
    },
    can: roles => !isSupabaseConfigured || Boolean(profile && roles.includes(profile.role)),
  }), [session, profile, loading, authError, sessionTimedOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used within AuthProvider')
  return value
}
