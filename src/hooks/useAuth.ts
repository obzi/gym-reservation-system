import { useState, useEffect, useCallback, useRef } from 'react'
import { isAuthRetryableFetchError, type User } from '@supabase/supabase-js'
import { appUrl } from '../lib/app-url'
import { isOutage, withRetry } from '../lib/retry'
import { supabase } from '../lib/supabase'
import type { Profile } from '../types'

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [sessionLoading, setSessionLoading] = useState(true)
  // Pro koho už doběhlo načtení profilu – do té doby nevíme, jestli je to admin.
  const [profileLoadedFor, setProfileLoadedFor] = useState<string | null>(null)
  // Spojení selhalo dřív, než víme, kdo je přihlášený. Neznamená to odhlášení.
  const [failed, setFailed] = useState(false)
  const latestRequest = useRef(0)
  const [isRecovery, setIsRecovery] = useState(false)

  const fetchProfile = useCallback(async (userId: string) => {
    const request = ++latestRequest.current
    const response = await withRetry(() => supabase
      .from('profiles')
      .select('id, display_name, role, active')
      .eq('id', userId)
      .single())
    if (request !== latestRequest.current) return
    // Při výpadku nech dosavadní profil, jinak by se ukázalo přihlášení přihlášenému.
    if (isOutage(response)) return setFailed(true)
    setFailed(false)
    setProfile(response.data)
    setProfileLoadedFor(userId)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (isAuthRetryableFetchError(error)) return setFailed(true)
      setUser(session?.user ?? null)
      if (session?.user) {
        fetchProfile(session.user.id)
      }
      setSessionLoading(false)
    }).catch(() => setFailed(true))

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // Úvodní stav řeší getSession, tady by výpadek vypadal jako odhlášení.
      if (event === 'INITIAL_SESSION') return
      setSessionLoading(false)
      setUser(session?.user ?? null)
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecovery(true)
      }
      if (session?.user) {
        fetchProfile(session.user.id)
      } else {
        latestRequest.current++
        setFailed(false)
        setProfile(null)
        setProfileLoadedFor(null)
      }
    })

    return () => subscription.unsubscribe()
  }, [fetchProfile])

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      return { error }
    } catch {
      return { error: { message: 'Přihlášení se nepovedlo, zkus to znovu' } }
    }
  }

  const signUp = async (email: string, password: string, displayName: string, token: string) => {
    // Rozhoduje databáze při vytvoření účtu, tady jde jen o srozumitelnou hlášku.
    const { data: valid, error: inviteError } = await supabase.rpc('check_invite', { p_token: token })
    if (inviteError && inviteError.code !== '22P02') return { error: inviteError }
    if (!valid) return { error: { message: 'Pozvánka vypršela, kontaktuj správce' } }

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName, invite_token: token },
      },
    })
    return { error }
  }

  const signOut = async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: appUrl(),
    })
    return { error }
  }

  const updatePassword = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (!error) {
      setIsRecovery(false)
    }
    return { error }
  }

  const updateDisplayName = async (newName: string) => {
    if (!user) return { error: { message: 'Nepřihlášen' } }
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: newName })
      .eq('id', user.id)
    if (!error) {
      setProfile((prev) => prev ? { ...prev, display_name: newName } : prev)
    }
    return { error }
  }

  const loading = sessionLoading || (user !== null && profileLoadedFor !== user.id)

  return { user, profile, loading, failed: loading && failed, signIn, signUp, signOut, resetPassword, updatePassword, updateDisplayName, isAdmin: profile?.role === 'admin', isRecovery }
}
