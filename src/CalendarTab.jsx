import { useEffect, useRef, useState } from 'react'
import { MON, WD, CATS, pad, ds, todayStr, sumBy, monthDays, num } from './lib'

export default function CalendarTab({ list, F, vy, vm, setVy, setVm, sel, setSel, admin, me, nm, who, setWho, pplIds, actions, loaded, business }) {
  const today = todayStr()
  const days = monthDays(list, vy, vm)
  const ms = sumBy(list, `${vy}-${pad(vm + 1)}-`)
  const pm = vm ? [vy, vm - 1] : [vy - 1, 11]
  const ps = sumBy(list, `${pm[0]}-${pad(pm[1] + 1)}-`)
  const worked = Object.values(days).filter(d => d.i > 0).length
  const bd = Object.entries(days).sort((a, b) => b[1].i - a[1].i)[0]
  const ch = ps.i ? Math.round((ms.i - ps.i) / ps.i * 100) : null
  const figs = [
    ['Made this month', F.money(ms.i), F.alt(ms.i)], ['Spent', F.money(ms.o), F.alt(ms.o)],
    ['Profit', F.money(ms.i - ms.o), F.alt(ms.i - ms.o)], ['Saved', F.money(ms.s), F.alt(ms.s)],
    ['Clients', String(ms.k), worked ? `over ${worked} day${worked > 1 ? 's' : ''} worked` : ''],
    ['Best day', bd && bd[1].i ? `${+bd[0]} ${MON[vm].slice(0, 3)} · ${F.short(bd[1].i)}` : '—'],
    [`vs ${MON[pm[1]]}`, ch == null ? '—' : (ch >= 0 ? '+' : '−') + Math.abs(ch) + '%'],
  ]
  const move = dm => {
    let m = vm + dm, y = vy
    if (m < 0) { m = 11; y-- } if (m > 11) { m = 0; y++ }
    setVm(m); setVy(y); setSel(today.slice(0, 7) === `${y}-${pad(m + 1)}` ? today : ds(y, m, 1))
  }
  const off = (new Date(vy, vm, 1).getDay() + 6) % 7, dim = new Date(vy, vm + 1, 0).getDate()
  const top = Object.values(days).map(d => d.i).filter(Boolean).sort((a, b) => b - a)
  const hot = top.length > 4 ? top[Math.min(2, top.length - 1)] : Infinity
  const many = admin && pplIds.length > 1
  const panelRef = useRef(null)

  return (
    <>
      <section className="band"><div className="wrap">
        {(!admin || many || !loaded) && <div id="info">{!loaded ? 'Loading your entries…' : admin
          ? (many ? `You're seeing ${who ? nm(who) + "'s" : "everyone's"} entries. Staff only see their own.` : '')
          : "You're seeing your own entries. The owner sees everyone's totals."}</div>}
        <div className="mnav">
          <h1>{MON[vm]} {vy}</h1>
          {many && <select aria-label="Whose entries to show" value={who} onChange={e => setWho(e.target.value)}>
            <option value="">Everyone</option>
            {pplIds.map(u => <option key={u} value={u}>{nm(u)}</option>)}
          </select>}
          <button className="ar" aria-label="Previous month" onClick={() => move(-1)}>‹</button>
          <button onClick={() => { const n = new Date(); setVy(n.getFullYear()); setVm(n.getMonth()); setSel(today) }}>Today</button>
          <button className="ar" aria-label="Next month" onClick={() => move(1)}>›</button>
        </div>
        <div className="figs">{figs.map(([l, v, x]) => <div key={l}><span>{l}</span><div className="num">{v}</div>{x && <small>{x}</small>}</div>)}</div>
      </div></section>

      <section className="wrap cal">
        <div>
          <div className="wk">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d}>{d}</span>)}</div>
          <div className="grid">
            {Array.from({ length: off }, (_, i) => <span key={'b' + i} className="blank" />)}
            {Array.from({ length: dim }, (_, i) => {
              const d = i + 1, k = ds(vy, vm, d), x = days[d], c = ['day']
              if (x && x.i) c.push(x.i >= hot ? 'hot' : 'has')
              if (k === today) c.push('td'); if (k === sel) c.push('sel'); if (k > today) c.push('fut')
              return (
                <button key={k} className={c.join(' ')} aria-label={`${d} ${MON[vm]}${x ? `, made ${F.money(x.i)}${x.k ? `, ${x.k} clients` : ''}` : ''}`}
                  onClick={() => { setSel(k); if (innerWidth < 900) setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50) }}>
                  <span className="dn">{d}</span><span className="am">{x && x.i ? F.short(x.i) : ''}</span>
                  {x && x.o ? <i /> : null}{x && x.s ? <i className="sv" /> : null}
                </button>
              )
            })}
          </div>
          <div className="key">
            <span><b style={{ background: 'var(--blush)' }} />Money made</span>
            <span><b style={{ background: 'var(--rose)' }} />Top days this month</span>
            <span><b style={{ background: 'var(--sp)', borderRadius: '50%', width: 8, height: 8 }} />Spent on something</span>
            <span><b style={{ background: '#2f7d5b', borderRadius: '50%', width: 8, height: 8 }} />Saved</span>
          </div>
        </div>
        <DayPanel ref_={panelRef} {...{ list, F, sel, admin, me, nm, many, pplIds, actions, loaded, who }} />
      </section>
    </>
  )
}

function DayPanel({ ref_, list, F, sel, admin, me, nm, many, pplIds, actions, loaded, who }) {
  const today = todayStr()
  const [y, m, d] = sel.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const es = list.filter(t => t.day === sel).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
  const sm = x => es.filter(t => t.kind === x).reduce((s, t) => s + +t.amount, 0)
  const i = sm('in'), o = sm('out'), sv = sm('save'), kk = es.reduce((s, t) => s + (t.kind === 'in' ? +t.clients || 0 : 0), 0)

  const blank = { kind: 'in', category: CATS.in[0], amount: '', clients: '', note: '', user_id: who || me }
  const [f, setF] = useState(blank)
  const [edit, setEdit] = useState(null)
  const amtRef = useRef(null)
  const reset = () => { setEdit(null); setF(x => ({ ...blank, user_id: x.user_id })) }
  useEffect(() => { reset() }, [sel]) // eslint-disable-line
  const setKind = k => setF(x => ({ ...x, kind: k, category: CATS[k].includes(x.category) ? x.category : CATS[k][0] }))

  async function submit(e) {
    e.preventDefault()
    const a = parseFloat(f.amount)
    if (!(a >= 0)) return
    const kv = parseInt(f.clients)
    const row = { day: sel, kind: f.kind, category: f.category, amount: Math.round(a * 100) / 100, clients: f.kind === 'in' && kv > 0 ? kv : 0, note: f.note.trim().slice(0, 200) }
    if (edit) await actions.update(edit, row)
    else await actions.add({ ...row, user_id: admin && f.user_id ? f.user_id : me })
    reset()
  }
  function startEdit(t) {
    setEdit(t.id)
    setF({ kind: t.kind, category: t.category, amount: String(t.amount), clients: t.clients ? String(t.clients) : '', note: t.note || '', user_id: t.user_id })
    setTimeout(() => amtRef.current?.focus(), 0)
  }

  return (
    <aside className="panel" aria-live="polite" ref={ref_}>
      <div>
        <h3>{sel === today ? 'Today, ' : WD[dt.getDay()] + ' '}{d} {MON[m - 1]}</h3>
        <div className="dsum">
          <span>Made<b className="up">{F.money(i)}</b>{F.alt(i) && <small className="mut">{F.alt(i)}</small>}</span>
          <span>Spent<b>{F.money(o)}</b>{F.alt(o) && <small className="mut">{F.alt(o)}</small>}</span>
          <span>Saved<b style={{ color: '#2f7d5b' }}>{F.money(sv)}</b></span>
          <span>Clients<b>{kk}</b></span>
        </div>
      </div>
      <form onSubmit={submit}>
        <div className="tog">
          {[['in', 'Made'], ['out', 'Spent'], ['save', 'Saved']].map(([k, l]) => (
            <span key={k} style={{ display: 'contents' }}>
              <input type="radio" name="kind" id={'k' + k} checked={f.kind === k} onChange={() => setKind(k)} /><label htmlFor={'k' + k}>{l}</label>
            </span>
          ))}
        </div>
        <label>{f.kind === 'in' ? 'How much was made?' : f.kind === 'save' ? 'How much was saved?' : 'How much was spent?'}
          <input id="fa" ref={amtRef} type="number" min="0" step="0.01" inputMode="decimal" required placeholder="0" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} />
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: f.kind === 'in' ? 'minmax(0,1fr) minmax(0,7em)' : 'minmax(0,1fr)', gap: 10 }}>
          <label>Category<select value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{CATS[f.kind].map(c => <option key={c}>{c}</option>)}</select></label>
          {f.kind === 'in' && <label>Clients<input type="number" min="0" step="1" inputMode="numeric" placeholder="0" value={f.clients} onChange={e => setF({ ...f, clients: e.target.value })} /></label>}
        </div>
        {many && <label>Who is this for?<select value={f.user_id} disabled={!!edit} onChange={e => setF({ ...f, user_id: e.target.value })}>{pplIds.map(u => <option key={u} value={u}>{u === me ? 'Me' : nm(u)}</option>)}</select></label>}
        <label>Note <span className="mut" style={{ fontWeight: 400 }}>(optional)</span><input value={f.note} maxLength={200} placeholder="e.g. 3 clients, bridal trial" onChange={e => setF({ ...f, note: e.target.value })} /></label>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="go">{edit ? 'Save changes' : 'Add to this day'}</button>
          {edit && <button type="button" onClick={reset}>Cancel</button>}
        </div>
      </form>
      <div>
        {es.length ? es.map(t => {
          const sub = [many ? nm(t.user_id) : '', t.clients ? `${t.clients} client${t.clients > 1 ? 's' : ''}` : '', t.note].filter(Boolean).join(' · ')
          return (
            <div className="ent" key={t.id}>
              <div>{t.category}{sub && <div className="n">{sub}</div>}</div>
              <span className={'a ' + (t.kind === 'in' ? 'in' : t.kind === 'save' ? 'save' : '')}>{t.kind === 'in' ? '+' : t.kind === 'save' ? '→' : '−'}{F.cur}{num(+t.amount)}</span>
              <span className="b"><button onClick={() => startEdit(t)}>Edit</button><button onClick={() => actions.remove(t)}>Delete</button></span>
            </div>
          )
        }) : <p className="mut" style={{ margin: 0, fontSize: 14 }}>{loaded ? 'Nothing logged for this day yet.' : 'Loading…'}</p>}
      </div>
    </aside>
  )
}
