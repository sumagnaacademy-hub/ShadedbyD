import { useState } from 'react'
import { supabase } from './supabase'

export default function Login() {
  const [mode, setMode] = useState('in') // in | up | forgot
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault(); setBusy(true); setMsg('')
    const em = email.trim().toLowerCase()
    let error
    if (mode === 'in') ({ error } = await supabase.auth.signInWithPassword({ email: em, password: pw }))
    else if (mode === 'up') {
      const r = await supabase.auth.signUp({ email: em, password: pw, options: { data: { name: name.trim() }, emailRedirectTo: location.origin } })
      error = r.error
      if (!error && !r.data.session) setMsg('Check your email and tap the link to confirm, then come back and sign in.')
    } else {
      ({ error } = await supabase.auth.resetPasswordForEmail(em, { redirectTo: location.origin }))
      if (!error) setMsg('If that email has an account, a reset link is on its way.')
    }
    if (error) setMsg(error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message)
    setBusy(false)
  }

  return (
    <div className="auth">
      <form onSubmit={submit}>
        <img src="/logo-mono.png" alt="Shaded by D" />
        <h1>{mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create your account' : 'Reset password'}</h1>
        {mode === 'up' && <p className="mut">Use the email the owner added for you.</p>}
        {mode === 'up' && <label>Your name<input value={name} onChange={e => setName(e.target.value)} required autoComplete="name" /></label>}
        <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" /></label>
        {mode !== 'forgot' && <label>Password<input type="password" value={pw} onChange={e => setPw(e.target.value)} required minLength={6} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} /></label>}
        <button className="go" disabled={busy}>{busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'}</button>
        {msg && <div className="msg" role="status">{msg}</div>}
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          {mode !== 'in' && <button type="button" className="link" onClick={() => setMode('in')}>Back to sign in</button>}
          {mode === 'in' && <button type="button" className="link" onClick={() => setMode('up')}>New here? Create account</button>}
          {mode === 'in' && <button type="button" className="link" onClick={() => setMode('forgot')}>Forgot password</button>}
        </div>
      </form>
    </div>
  )
}

export function NewPassword({ onDone }) {
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  async function submit(e) {
    e.preventDefault()
    const { error } = await supabase.auth.updateUser({ password: pw })
    if (error) setMsg(error.message); else onDone()
  }
  return (
    <div className="auth">
      <form onSubmit={submit}>
        <img src="/logo-mono.png" alt="Shaded by D" />
        <h1>Choose a new password</h1>
        <label>New password<input type="password" value={pw} onChange={e => setPw(e.target.value)} required minLength={6} autoComplete="new-password" /></label>
        <button className="go">Save password</button>
        {msg && <div className="msg">{msg}</div>}
      </form>
    </div>
  )
}
