import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { Tables } from '@/types/database'
import { useTheme, type ThemeMode } from '@/features/theme/ThemeProvider'

export type Profile = Tables<'profiles'>
export type UserPreferences = Tables<'user_preferences'>
export type UserGoals = Tables<'user_goals'>

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  preferences: UserPreferences | null
  goals: UserGoals | null
  loading: boolean
  isOnline: boolean
  refreshProfileData: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [preferences, setPreferences] = useState<UserPreferences | null>(null)
  const [goals, setGoals] = useState<UserGoals | null>(null)
  const [loading, setLoading] = useState(true)
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  )
  const { setTheme } = useTheme()
  const themeSyncedForUserRef = useRef<string | null>(null)

  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const loadUserRecords = useCallback(async (uid: string) => {
    const [profRes, prefRes, goalRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
      supabase.from('user_preferences').select('*').eq('user_id', uid).maybeSingle(),
      supabase.from('user_goals').select('*').eq('user_id', uid).maybeSingle(),
    ])

    if (profRes.data) setProfile(profRes.data)
    if (prefRes.data) {
      setPreferences(prefRes.data)
      if (
        themeSyncedForUserRef.current !== uid &&
        (prefRes.data.theme === 'dark' || prefRes.data.theme === 'light' || prefRes.data.theme === 'system')
      ) {
        themeSyncedForUserRef.current = uid
        setTheme(prefRes.data.theme as ThemeMode)
      }
    }
    if (goalRes.data) setGoals(goalRes.data)
  }, [setTheme])

  const refreshProfileData = useCallback(async () => {
    if (user?.id) {
      themeSyncedForUserRef.current = null
      await loadUserRecords(user.id)
    }
  }, [user?.id, loadUserRecords])

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      setUser(data.session?.user ?? null)
      if (data.session?.user?.id) {
        await loadUserRecords(data.session.user.id)
      }
      if (active) setLoading(false)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      if (nextSession?.user?.id) {
        if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
          void loadUserRecords(nextSession.user.id)
        }
      } else {
        themeSyncedForUserRef.current = null
        setProfile(null)
        setPreferences(null)
        setGoals(null)
      }
      setLoading(false)
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [loadUserRecords])

  const signOut = async () => {
    await supabase.auth.signOut()
    themeSyncedForUserRef.current = null
    setSession(null)
    setUser(null)
    setProfile(null)
    setPreferences(null)
    setGoals(null)
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        preferences,
        goals,
        loading,
        isOnline,
        refreshProfileData,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
