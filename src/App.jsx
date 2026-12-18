import { useEffect, useState } from 'react'
import { isConfigured, supabase } from './supabase.js'
import Login from './components/Login.jsx'
import NameSetup from './components/NameSetup.jsx'
import Chat from './components/Chat.jsx'

function Centered({ children }) {
  return <div className="centered">{children}</div>
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [profile, setProfile] = useState(undefined)
  const [profileError, setProfileError] = useState('')

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id

  useEffect(() => {
    if (!userId) {
      setProfile(undefined)
      return
    }
    let cancelled = false
    setProfileError('')
    supabase
      .from('profiles')
      .select('id, name')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setProfileError(error.message)
        else setProfile(data ?? null)
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  if (!isConfigured) {
    return (
      <Centered>
        <h1>Chybí nastavení</h1>
        <p>Doplň <code>VITE_SUPABASE_URL</code> a <code>VITE_SUPABASE_ANON_KEY</code> (viz README).</p>
      </Centered>
    )
  }
  if (session === undefined) return <Centered><div className="spinner" /></Centered>
  if (!session) return <Login />
  if (profileError) {
    return (
      <Centered>
        <p className="error">Nepodařilo se načíst profil: {profileError}</p>
        <button className="btn" onClick={() => supabase.auth.signOut()}>Odhlásit</button>
      </Centered>
    )
  }
  if (profile === undefined) return <Centered><div className="spinner" /></Centered>
  if (profile === null) return <NameSetup userId={userId} onDone={setProfile} />
  return <Chat me={profile} />
}
