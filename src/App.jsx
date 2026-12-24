import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, configured } from './supabase'
import { makeFmt, ls, todayStr } from './lib'
import Login, { NewPassword } from './Login'
import CalendarTab from './CalendarTab'
import ReportTab from './ReportTab'
import CurrencyTab from './CurrencyTab'
import TeamTab from './TeamTab'

const DEF_SETTINGS = { name: 'Shaded by D', currency: 'GH₵', fx: {} }
const TABS = ['calendar', 'report', 'currency', 'team']
const cacheKey = uid => `sbd:cache:${uid}`
const outboxKey = uid => `sbd:outbox:${uid}`
const LAST_USER = 'sbd:lastUser'

function readJSON(k, fallback) {
  try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fallback } catch { return fallback }
}
function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }

// Changes that haven't reached the database yet are laid over the last copy from the server.
function applyOutbox(server, outbox) {
  const m = new Map(server.map(t => [t.id, t]))
  for (const op of outbox) {
    if (op.type === 'delete') m.delete(op.id)
    else m.set(op.id, { ...(m.get(op.id) || {}), ...op.row })
  }
  return [...m.values()]
}

const isNetworkError = e => !navigator.onLine || /fetch|network|load failed|offline/i.test(String(e?.message || e || ''))
const errText = e => (e && (e.message || e.code)) || 'unknown error'

export default function App() {
  const [session, setSession] = useState(undefined) // undefined = still checking
  const [recovering, setRecovering] = useState(false)

  useEffect(() => {
    if (!configured) return
    const remember = s => ls.set(LAST_USER, JSON.stringify({ id: s.user.id, email: s.user.email }))
    // Phone is offline and the saved sign-in couldn't be refreshed: open the last user's saved data.
    const offlineStart = () => {
      const last = readJSON(LAST_USER, null)
      if (!navigator.onLine && last) setSession({ user: last, offline: true })
      else setSession(null)
    }
    // If the check hangs with no connection, don't leave the app stuck on "Loading…".
    const timer = setTimeout(() => { if (!navigator.onLine) offlineStart() }, 4000)
    supabase.auth.getSession().then(({ data }) => {
      clearTimeout(timer)
      if (data.session) { remember(data.session); setSession(data.session); return }
      offlineStart()
    }).catch(() => { clearTimeout(timer); offlineStart() })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (s) remember(s)
      if (event === 'SIGNED_OUT') ls.set(LAST_USER, '')
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (s || event === 'SIGNED_OUT') setSession(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  if (!configured) return <Notice title="Almost there">The app isn't connected to Supabase yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README.md) and rebuild.</Notice>
  if (session === undefined) return <Notice title="Loading…" />
  if (recovering && session && !session.offline) return <NewPassword onDone={() => setRecovering(false)} />
  if (!session) return <Login />
  return <Main session={session} />
}

function Notice({ title, children, action }) {
  return (
    <div className="auth"><div className="authbox" style={{ background: 'var(--card)', borderRadius: 24, padding: 28, width: 'min(420px,100%)', display: 'grid', gap: 14 }}>
      <img src="/logo-mono.png" alt="Shaded by D" style={{ height: 72, justifySelf: 'center' }} />
      <h1 style={{ fontSize: 30, textAlign: 'center' }}>{title}</h1>
      {children && <p className="mut" style={{ margin: 0, textAlign: 'center' }}>{children}</p>}
      {action}
    </div></div>
  )
}

async function fetchAll(table, order) {
  const out = []
  for (let from = 0; ; from += 1000) {
    let q = supabase.from(table).select('*').range(from, from + 999)
    if (order) q = q.order(order, { ascending: true }).order('id', { ascending: true })
    const { data, error } = await q
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}

function Main({ session }) {
  const me = session.user.id
  const [profile, setProfile] = useState(null)
  const [settings, setSettings] = useState(DEF_SETTINGS)
  const [server, setServer] = useState([])          // entries as last received from the database
  const [outbox, setOutboxState] = useState([])     // changes waiting to be sent
  const [people, setPeople] = useState([])
  const [allowed, setAllowed] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [status, setStatus] = useState('')
  const [toast, setToast] = useState(null)
  const [show, setShowState] = useState(ls.get('sbdShow') || '')
  const [tab, setTab] = useState(() => (TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'calendar'))
  const now = new Date()
  const [vy, setVy] = useState(now.getFullYear())
  const [vm, setVm] = useState(now.getMonth())
  const [sel, setSel] = useState(todayStr())
  const [who, setWho] = useState('')
  const [menu, setMenu] = useState(false)
  const menuRef = useRef(null)
  // Close the profile menu when tapping anywhere else.
  useEffect(() => {
    if (!menu) return
    const off = e => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false) }
    document.addEventListener('mousedown', off); document.addEventListener('touchstart', off)
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('touchstart', off) }
  }, [menu])
  const toastTimer = useRef(null)
  const outboxRef = useRef([])
  const flushing = useRef(false)

  const entries = useMemo(() => applyOutbox(server, outbox), [server, outbox])
  const admin = profile?.role === 'owner'
  const member = profile?.role === 'owner' || profile?.role === 'staff'
  const F = useMemo(() => makeFmt(settings, show), [settings, show])
  const setShow = v => { setShowState(v); ls.set('sbdShow', v) }

  const setOutbox = next => { outboxRef.current = next; setOutboxState(next); writeJSON(outboxKey(me), next) }

  // Sends waiting changes one at a time, in the order they were made.
  const flush = useCallback(async () => {
    if (flushing.current || !navigator.onLine) return
    flushing.current = true
    try {
      while (outboxRef.current.length) {
        const op = outboxRef.current[0]
        let error = null
        try {
          const res = op.type === 'delete'
            ? await supabase.from('entries').delete().eq('id', op.id)
            : await supabase.from('entries').upsert(op.row, { onConflict: 'id' })
          error = res.error
        } catch (e) { error = e }
        if (error && isNetworkError(error)) break // keep it and try again later
        if (error) setStatus(`A change wasn't saved: ${errText(error)}`) // not allowed or invalid: drop it
        else if (op.type === 'delete') setServer(l => l.filter(t => t.id !== op.id))
        else setServer(l => [...l.filter(t => t.id !== op.row.id), op.row])
        setOutbox(outboxRef.current.slice(1))
      }
    } finally { flushing.current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me])

  const loadAll = useCallback(async () => {
    if (!navigator.onLine) { setLoaded(true); return }
    let p
    try {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', me).maybeSingle()
      if (error) throw error
      p = data || { id: me, email: session.user.email, name: '', role: null }
    } catch (e) {
      setStatus(isNetworkError(e) ? 'No connection — showing saved data' : `Couldn't load your account: ${errText(e)}`)
      setLoaded(true); return
    }
    setProfile(p)
    if (!p.role) { setLoaded(true); return }
    try {
      const [st, en] = await Promise.all([
        supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
        fetchAll('entries', 'day'),
      ])
      if (st.error) throw st.error
      if (st.data) setSettings({ ...DEF_SETTINGS, ...st.data })
      setServer(en)
      if (p.role === 'owner') {
        const [pp, al] = await Promise.all([
          supabase.from('profiles').select('id,email,name,role').order('created_at'),
          supabase.from('allowed_emails').select('*').order('added_at'),
        ])
        if (pp.error) throw pp.error
        if (al.error) throw al.error
        setPeople(pp.data); setAllowed(al.data)
      }
      setStatus('')
    } catch (e) {
      setStatus(isNetworkError(e) ? 'No connection — showing saved data' : `Couldn't load entries: ${errText(e)}`)
    }
    setLoaded(true)
    flush()
  }, [me, session.user.email, flush])

  // Start from the saved copy on this phone, then refresh from the database.
  useEffect(() => {
    const c = readJSON(cacheKey(me), null)
    const ob = readJSON(outboxKey(me), [])
    outboxRef.current = ob; setOutboxState(ob)
    if (c) {
      setProfile(c.profile); setSettings({ ...DEF_SETTINGS, ...c.settings })
      setServer(c.server || []); setPeople(c.people || []); setAllowed(c.allowed || [])
      setLoaded(true)
    }
    loadAll()
  }, [me, loadAll])

  // Keep a copy on this phone so the app opens and works without a connection.
  useEffect(() => {
    if (profile?.role && loaded) writeJSON(cacheKey(me), { profile, settings, server, people, allowed })
  }, [profile, settings, server, people, allowed, loaded, me])

  // tab <-> #hash
  useEffect(() => {
    const on = () => { const t = location.hash.slice(1); if (TABS.includes(t)) { setTab(t); scrollTo(0, 0) } }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  const go = t => { if (location.hash !== '#' + t) location.hash = t; else setTab(t); scrollTo(0, 0) }
  const activeTab = tab === 'team' && !admin ? 'calendar' : tab

  // Connection changes: send waiting changes when back online, refresh, and retry regularly.
  useEffect(() => {
    const up = () => { setOnline(true); setStatus(''); loadAll() }
    const down = () => setOnline(false)
    const tick = setInterval(flush, 20000)
    addEventListener('online', up); addEventListener('offline', down)
    return () => { removeEventListener('online', up); removeEventListener('offline', down); clearInterval(tick) }
  }, [loadAll, flush])

  // live updates from other phones
  useEffect(() => {
    if (!member || !online) return
    const ch = supabase.channel('entries-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'entries' }, p => {
        if (p.eventType === 'DELETE') setServer(l => l.filter(t => t.id !== p.old.id))
        else setServer(l => [...l.filter(t => t.id !== p.new.id), p.new])
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'settings' }, p => setSettings(s => ({ ...s, ...p.new })))
      .subscribe()
    const onFocus = () => { if (document.visibilityState === 'visible') loadAll() }
    document.addEventListener('visibilitychange', onFocus)
    return () => { supabase.removeChannel(ch); document.removeEventListener('visibilitychange', onFocus) }
  }, [member, online, loadAll])

  const fail = e => setStatus(/permission|policy|denied|42501/i.test(String(e?.message || e?.code)) ? 'You don’t have permission to do that' : `Couldn’t save: ${errText(e)}`)
  const showToast = (msg, undo) => {
    clearTimeout(toastTimer.current)
    setToast({ msg, undo })
    toastTimer.current = setTimeout(() => setToast(null), 12000)
  }
  const queue = op => { setOutbox([...outboxRef.current, op]); setStatus(''); flush() }

  const actions = {
    async add(fields) {
      const row = {
        id: crypto.randomUUID(), user_id: fields.user_id, day: fields.day, kind: fields.kind, category: fields.category,
        amount: fields.amount, clients: fields.clients, note: fields.note, created_at: new Date().toISOString(),
      }
      queue({ type: 'upsert', id: row.id, row })
    },
    async update(id, fields) {
      const cur = entries.find(t => t.id === id)
      if (!cur) return
      queue({ type: 'upsert', id, row: { ...cur, ...fields, id } })
    },
    async remove(t) {
      queue({ type: 'delete', id: t.id })
      showToast(`Deleted ${t.category} ${F.cur}${(+t.amount).toLocaleString()}`, () => queue({ type: 'upsert', id: t.id, row: t }))
    },
    async saveSettings(patch) {
      if (!admin) return
      if (!online) { setStatus('Changing the settings needs an internet connection'); return }
      const next = { ...settings, ...patch }
      setSettings(next); setStatus('Saving…')
      const { error } = await supabase.from('settings').update({ name: next.name, currency: next.currency, fx: next.fx }).eq('id', 1)
      if (error) return fail(error)
      setStatus('Saved')
    },
    async allow(email, role = 'staff') {
      const e = email.trim().toLowerCase()
      if (!online) { setStatus('Adding staff needs an internet connection'); return false }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { setStatus('That doesn’t look like an email address'); return false }
      const { error } = await supabase.from('allowed_emails').upsert({ email: e, role })
      if (error) { fail(error); return false }
      await loadAll(); setStatus(`${e} can now sign in`); return true
    },
    async disallow(email) {
      if (!online) { setStatus('Removing access needs an internet connection'); return }
      const { error } = await supabase.from('allowed_emails').delete().eq('email', email)
      if (error) { setStatus(/only owner/i.test(error.message) ? 'You can’t remove the only owner' : `Couldn’t remove: ${errText(error)}`); return }
      await loadAll(); setStatus(`${email} no longer has access`)
    },
  }

  async function signOut() {
    const waiting = outboxRef.current.length
    if (waiting && !confirm(`${waiting} change${waiting > 1 ? 's haven’t' : ' hasn’t'} been sent yet. Signing out will delete ${waiting > 1 ? 'them' : 'it'} from this phone. Sign out anyway?`)) return
    try { localStorage.removeItem(cacheKey(me)); localStorage.removeItem(outboxKey(me)); localStorage.removeItem(LAST_USER) } catch {}
    await supabase.auth.signOut()
    location.reload()
  }

  const nm = useCallback(u => {
    if (u === me) return 'You'
    const p = people.find(x => x.id === u)
    return p ? p.name || p.email : 'Staff member'
  }, [people, me])

  const pending = outbox.length
  const note = !online
    ? `Offline${pending ? ` · ${pending} change${pending > 1 ? 's' : ''} will sync when you’re back online` : ' · your saved entries are here'}`
    : pending ? `Syncing ${pending}…` : status

  if (!profile) return <Notice title={loaded ? 'Can’t open the app yet' : 'Loading…'}>{status || (!online ? 'Connect to the internet once to set up this phone.' : '')}</Notice>
  if (!member) return (
    <Notice title="Waiting for access" action={<div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}><button onClick={loadAll}>Check again</button><button onClick={signOut}>Sign out</button></div>}>
      You're signed in as {session.user.email}. Ask the owner to add this email in the Team tab, then tap Check again.{status ? ` (${status})` : ''}
    </Notice>
  )

  const list = admin && who ? entries.filter(t => t.user_id === who) : entries
  const pplIds = [...new Set([me, ...entries.map(t => t.user_id), ...(admin ? people.filter(p => p.role).map(p => p.id) : [])])]

  return (
    <>
      <header><div className="wrap">
        <div className="brand">
          <span id="logo"><img className="mono" alt="Shaded by D" src="/logo-mono.png" /></span>
          <div>
            {admin
              ? <input id="bname" aria-label="Business name" defaultValue={settings.name} key={settings.name} onBlur={e => e.target.value.trim() !== settings.name && actions.saveSettings({ name: e.target.value.trim().slice(0, 80) })} />
              : <div id="bname">{settings.name}</div>}
            <div className="mut" style={{ fontSize: 14 }}>Daily income calendar</div>
          </div>
        </div>
        <div className="tools">
          <label>Your currency <input id="cur" aria-label="Currency symbol" maxLength={5} disabled={!admin} defaultValue={settings.currency} key={settings.currency} onBlur={e => e.target.value.trim() !== settings.currency && actions.saveSettings({ currency: e.target.value.trim() })} /></label>
          <label>Also show in <select style={{ width: 'auto' }} value={F.show} onChange={e => setShow(e.target.value)}>
            <option value="">Cedis only</option>
            {Object.keys(F.rates).map(c => <option key={c} value={c}>{c}</option>)}
          </select></label>
          <span className="mut" role="status" style={{ fontSize: 13 }}>{note}</span>
        </div>
        <div className="huser" ref={menuRef}>
          <button className="avatar" onClick={() => setMenu(m => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label={`Account for ${profile.name || profile.email}`} title={`${profile.name || profile.email} · ${admin ? 'Owner' : 'Staff'}`}>{(profile.name || profile.email || '?').trim()[0].toUpperCase()}</button>
          {menu && (
            <div className="umenu" role="menu">
              <div className="umenu-who"><b>{profile.name || profile.email}</b><small className="mut">{admin ? 'Owner' : 'Staff'}</small></div>
              <button role="menuitem" onClick={() => { setMenu(false); signOut() }}>Sign out</button>
            </div>
          )}
        </div>
      </div></header>

      <aside id="side" aria-label="Main menu">
        <div className="sbrand"><img src="/logo-mono.png" alt="" /><span>{settings.name}</span></div>
        <div className="slabel">Main</div>
      <nav id="tabs" aria-label="Sections"><div className="wrap">
        {[['calendar', 'Calendar', <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></>],
          ['report', 'Report', <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />],
          ['currency', 'Currency', <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>],
          ...(admin ? [['team', 'Team', <><circle cx="9" cy="8" r="3.5" /><path d="M2 20c.5-4 3.5-6 7-6s6.5 2 7 6M16 4.5a3.5 3.5 0 010 7M18 14c2 .8 3.5 2.8 4 6" /></>]] : []),
        ].map(([id, label, icon]) => (
          <button key={id} onClick={() => go(id)} aria-current={activeTab === id ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">{icon}</svg>{label}
          </button>
        ))}
      </div></nav>
        <div className="suser">
          <span className="avatar" aria-hidden="true">{(profile.name || profile.email || '?').trim()[0].toUpperCase()}</span>
          <div><b>{profile.name || profile.email}</b><small>{admin ? 'Owner' : 'Staff'}</small></div>
          <button onClick={signOut}>Sign out</button>
        </div>
      </aside>

      {activeTab === 'calendar' && <CalendarTab {...{ list, F, vy, vm, setVy, setVm, sel, setSel, admin, me, nm, who, setWho, pplIds, actions, loaded }} business={admin && !who} />}
      {activeTab === 'report' && <ReportTab {...{ list, F, vy, setVy, vm }} business={admin && !who} label={admin && who ? nm(who) : ''} settings={settings} nm={nm}
        onPickMonth={k => { setVm(k); setSel(`${vy}-${String(k + 1).padStart(2, '0')}-01`); go('calendar') }} />}
      {activeTab === 'currency' && <CurrencyTab {...{ list, F, vy, vm, admin, settings, show: F.show, setShow }} saveSettings={actions.saveSettings} />}
      {activeTab === 'team' && admin && <TeamTab {...{ entries, people, allowed, F, vy, vm, nm, me, actions }} />}

      {toast && <div id="toast" style={{ display: 'flex' }}><span>{toast.msg}</span>
        <button onClick={() => { const u = toast.undo; setToast(null); u && u() }}>Undo</button></div>}
    </>
  )
}
