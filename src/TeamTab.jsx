import { useState } from 'react'
import { MON, pad } from './lib'

export default function TeamTab({ entries, people, allowed, F, vy, vm, nm, me, actions }) {
  const [email, setEmail] = useState('')
  const ids = [...new Set([me, ...people.filter(p => p.role).map(p => p.id), ...entries.map(t => t.user_id)])]

  const table = pre => {
    const rows = ids.map(u => {
      const l = entries.filter(t => t.user_id === u && t.day.startsWith(pre)), inc = l.filter(t => t.kind === 'in')
      return {
        u, I: inc.reduce((a, t) => a + +t.amount, 0), K: inc.reduce((a, t) => a + (+t.clients || 0), 0),
        O: l.filter(t => t.kind === 'out').reduce((a, t) => a + +t.amount, 0), SV: l.filter(t => t.kind === 'save').reduce((a, t) => a + +t.amount, 0),
        dw: new Set(inc.map(t => t.day)).size,
      }
    }).sort((a, b) => b.I - a.I)
    const mI = Math.max(1, ...rows.map(r => r.I))
    return (
      <div className="scroll"><table>
        <thead><tr><th>Person</th><th>Made</th><th /><th>Clients</th><th>Per client</th><th>Days worked</th><th>Spent</th><th>Saved</th></tr></thead>
        <tbody>{rows.map(r => (
          <tr key={r.u}><td>{nm(r.u)}</td><td>{F.money(r.I)}</td>
            <td style={{ width: '20%', minWidth: 80 }}><div style={{ height: 10, background: 'var(--blush)', borderRadius: 5, overflow: 'hidden' }}><i style={{ display: 'block', height: '100%', width: (r.I / mI * 100).toFixed(1) + '%', background: 'var(--rose)' }} /></div></td>
            <td>{r.K}</td><td>{r.K ? F.money(r.I / r.K) : '—'}</td><td>{r.dw}</td><td>{F.money(r.O)}</td><td>{F.money(r.SV)}</td></tr>
        ))}</tbody>
      </table></div>
    )
  }

  const signedUp = new Set(people.map(p => p.email))
  return (
    <section className="wrap" style={{ paddingBlock: '28px 48px' }}>
      <div className="yh"><h2>Your team</h2></div>
      <p className="mut" style={{ margin: '0 0 18px' }}>Each person's own entries. Staff can't see this page.</p>
      <h3 style={{ fontSize: 22, marginBottom: 10 }}>{MON[vm]} {vy}</h3>{table(`${vy}-${pad(vm + 1)}-`)}
      <h3 style={{ fontSize: 22, margin: '28px 0 10px' }}>All of {vy}</h3>{table(`${vy}-`)}

      <h3 style={{ fontSize: 22, margin: '36px 0 4px' }}>Who can use the app</h3>
      <p className="mut" style={{ margin: 0, fontSize: 15 }}>Add a staff member's email, then send them the app's link. They tap "Create account" and sign up with that same email.</p>
      <div className="staffl">
        {allowed.map(a => (
          <div className="r" key={a.email}>
            <span>{a.email} <span className="pill">{a.role === 'owner' ? 'Owner' : 'Staff'}</span> {!signedUp.has(a.email) && <span className="mut" style={{ fontSize: 13 }}>not signed up yet</span>}</span>
            {a.role !== 'owner' && <button style={{ minHeight: 36, fontSize: 14 }} onClick={() => actions.disallow(a.email)}>Remove access</button>}
          </div>
        ))}
        <form onSubmit={async e => { e.preventDefault(); if (await actions.allow(email)) setEmail('') }}>
          <input type="email" placeholder="staff@example.com" aria-label="Staff email" value={email} onChange={e => setEmail(e.target.value)} required />
          <button className="go" style={{ flex: 'none' }}>Add staff</button>
        </form>
        <p className="mut" style={{ fontSize: 13, margin: 0 }}>Removing someone stops them signing in to see or add entries. What they already logged stays in your totals.</p>
      </div>
    </section>
  )
}
