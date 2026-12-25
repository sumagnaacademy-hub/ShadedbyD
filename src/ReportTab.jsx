import { useEffect, useRef, useState } from 'react'
import { MON, nfc, stats, reportNotes, copyText } from './lib'

export default function ReportTab({ list, F, vy, setVy, vm, business, label, settings, nm, onPickMonth }) {
  const st = stats(list, vy)
  const notes = reportNotes(list, vy, F, business)
  const [copied, setCopied] = useState('')
  const [menu, setMenu] = useState(false)
  const menuRef = useRef(null)
  const sc = F.show
  let prev = null
  // Close the share menu when tapping anywhere else.
  useEffect(() => {
    if (!menu) return
    const off = e => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false) }
    document.addEventListener('mousedown', off); document.addEventListener('touchstart', off)
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('touchstart', off) }
  }, [menu])

  const bars = (o, tot, col) => {
    const e = Object.entries(o).sort((a, b) => b[1] - a[1])
    if (!e.length) return <p className="mut" style={{ margin: 0 }}>Nothing yet.</p>
    return e.map(([c, a]) => (
      <div className="bar" key={c}><span>{c}</span>
        <div className="t"><i style={{ width: (a / e[0][1] * 100).toFixed(1) + '%', background: col }} /></div>
        <b>{F.money(a)} <span className="mut" style={{ fontWeight: 400 }}>{Math.round(a / tot * 100)}%</span></b></div>
    ))
  }

  function reportText() {
    return `${settings.name ? settings.name + ' — ' : ''}${vy} report${label ? ' (' + label + ')' : ''}\n\n` + notes.join('\n') +
      '\n\nMonth, Made, Spent, Profit, Saved, Clients\n' + st.m.map((x, k) => x.n ? `${MON[k]}, ${F.money(x.i)}, ${F.money(x.o)}, ${F.money(x.i - x.o)}, ${F.money(x.s)}, ${x.k}` : '').filter(Boolean).join('\n') +
      '\n\nMade from\n' + Object.entries(st.ci).map(([c, a]) => `${c}: ${F.money(a)}`).join('\n') +
      '\n\nSpent on\n' + Object.entries(st.co).map(([c, a]) => `${c}: ${F.money(a)}`).join('\n')
  }
  async function copyReport() {
    setMenu(false)
    setCopied((await copyText(reportText())) ? 'Copied' : 'Copy blocked by your browser')
  }
  async function shareReport() {
    setMenu(false)
    if (!navigator.share) { setCopied('Sharing isn’t supported here. Use Copy instead.'); return }
    try { await navigator.share({ title: `${settings.name} ${vy} report`, text: reportText() }) }
    catch (e) { if (e?.name !== 'AbortError') setCopied('Couldn’t share the report') }
  }
  function exportPdf() {
    setMenu(false)
    // The browser's print window can save the page as a PDF. The print styles keep just the report.
    const prev = document.title
    document.title = `${settings.name} ${vy} yearly report${label ? ' - ' + label : ''}`
    window.print()
    setTimeout(() => { document.title = prev }, 1000)
  }

  async function copyCsv() {
    setMenu(false)
    const q = v => '"' + String(v).replace(/"/g, '""') + '"'
    const rows = list.filter(t => +t.day.slice(0, 4) === vy).sort((a, b) => a.day.localeCompare(b.day))
      .map(t => [t.day, q(nm(t.user_id)), t.kind === 'in' ? 'Made' : t.kind === 'save' ? 'Saved' : 'Spent', q(t.category), t.amount, t.clients || '', q(t.note || '')].join(','))
    setCopied((await copyText('Date,Person,Type,Category,Amount,Clients,Note\n' + rows.join('\n'))) ? 'Copied' : 'Copy blocked by your browser')
  }

  return (
    <section className="yrs"><div className="wrap">
      <div className="print-head"><b>{settings.name}</b> · Yearly report {vy}{label ? ` · ${label}` : ''} · printed {new Date().toLocaleDateString()}</div>
      <div className="yh"><h2>{vy} at a glance</h2>
        <button className="ar" aria-label="Previous year" onClick={() => setVy(vy - 1)}>‹</button>
        <button className="ar" aria-label="Next year" onClick={() => setVy(vy + 1)}>›</button>
        <span className="mut" role="status" style={{ fontSize: 14 }}>{copied}</span>
        <div className="sharewrap print-hide" ref={menuRef}>
          <button className="iconbtn" aria-label="Share or export the report" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(m => !m)}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 002 2h10a2 2 0 002-2v-5" /></svg>
          </button>
          {menu && (
            <div className="umenu" role="menu">
              <button role="menuitem" onClick={shareReport}>Share…</button>
              <button role="menuitem" onClick={exportPdf}>Export as PDF</button>
              <button role="menuitem" onClick={copyReport}>Copy yearly report</button>
              <button role="menuitem" onClick={copyCsv}>Copy entries as CSV</button>
            </div>
          )}
        </div></div>
      <p id="find">{!st.act.length ? `Nothing logged in ${vy} yet.` : st.best && st.low && st.best.k !== st.low.k
        ? `${MON[st.best.k]} was the best month (${F.money(st.best.i)} made); ${MON[st.low.k]} was the quietest (${F.money(st.low.i)}). Total made this year: ${F.money(st.I)}.`
        : `Total made in ${vy}: ${F.money(st.I)}.`}</p>
      <div className="leg"><span><i style={{ background: 'var(--rose)' }} />Made</span><span><i style={{ background: 'var(--sp)' }} />Spent</span><span className="mut">Tap a month to open it in the calendar</span></div>
      <Chart st={st} vm={vm} onPick={onPickMonth} />
      <div className="yg">
        <div><h3 style={{ fontSize: 22, marginBottom: 10 }}>Month by month</h3><div className="scroll"><table>
          <thead><tr><th>Month</th><th>Made</th>{sc && <th>Made in {sc}</th>}<th>Spent</th><th>Profit</th><th>Saved</th><th>Clients</th><th>Change</th></tr></thead>
          <tbody>{st.m.map((x, k) => {
            if (!x.n) { prev = null; return <tr key={k}><td>{MON[k].slice(0, 3)}</td><td colSpan={sc ? 7 : 6} className="mut">—</td></tr> }
            const c = prev && prev.i ? Math.round((x.i - prev.i) / prev.i * 100) : null; prev = x
            const cls = st.best && st.best.k === k && st.act.length > 1 ? 'best' : st.low && st.low.k === k ? 'low' : ''
            return <tr key={k} className={cls}><td>{MON[k].slice(0, 3)}</td><td>{F.money(x.i)}</td>{sc && <td className="mut">{F.inC(x.i, sc)}</td>}
              <td>{F.money(x.o)}</td><td className={x.i < x.o ? 'dn' : ''}>{F.money(x.i - x.o)}</td><td>{F.money(x.s)}</td><td>{x.k}</td>
              <td className={c == null ? 'mut' : c >= 0 ? 'up' : 'dn'}>{c == null ? '—' : (c >= 0 ? '+' : '−') + Math.abs(c) + '%'}</td></tr>
          })}</tbody>
          <tfoot><tr><td>Year</td><td>{F.money(st.I)}</td>{sc && <td>{F.inC(st.I, sc)}</td>}<td>{F.money(st.O)}</td><td>{F.money(st.P)}</td><td>{F.money(st.SV)}</td><td>{st.K}</td><td /></tr></tfoot>
        </table></div></div>
        <div>
          <h3 style={{ fontSize: 22, marginBottom: 10 }}>Yearly report</h3>
          <ul id="notes">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          <h3 style={{ fontSize: 18, margin: '20px 0 6px' }}>Where the money came from</h3>{bars(st.ci, st.I, 'var(--rose)')}
          <h3 style={{ fontSize: 18, margin: '20px 0 6px' }}>What you spent it on</h3>{bars(st.co, st.O, 'var(--sp)')}
        </div>
      </div>
    </div></section>
  )
}

function Chart({ st, vm, onPick }) {
  const ref = useRef(null)
  const [W, setW] = useState(800)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth || 800))
    ro.observe(el); return () => ro.disconnect()
  }, [])
  const H = 280, L = 44, B = 26, T = 22
  const mx = Math.max(1, ...st.m.map(x => Math.max(x.i, x.o)))
  const step = Math.pow(10, Math.floor(Math.log10(mx / 4)))
  const nice = [1, 2, 2.5, 5, 10].map(v => v * step).find(v => mx / v <= 5) || step * 10
  const tp = Math.ceil(mx / nice) * nice
  const y = v => T + (H - T - B) * (1 - v / tp), gw = (W - L) / 12, bw = Math.max(3, Math.min(18, gw * 0.3))
  const ticks = []; for (let v = 0; v <= tp + 1e-9; v += nice) ticks.push(v)
  return (
    <svg id="ch" ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Money made and spent each month">
      {ticks.map(v => <g key={v}><line className="gl" x1={L} x2={W} y1={y(v)} y2={y(v)} /><text x={L - 6} y={y(v) + 4} textAnchor="end">{nfc.format(v)}</text></g>)}
      {st.m.map((x, k) => {
        const cx = L + gw * k + gw / 2
        return (
          <g key={k} className={k === vm ? 'on' : ''} onClick={() => onPick(k)}>
            <rect className="hit" x={L + gw * k + 2} y={T - 18} width={Math.max(0, gw - 4)} height={H - T - B + 18} rx="8" />
            <rect className="bi" x={cx - bw - 1} y={y(x.i)} width={bw} height={H - B - y(x.i)} rx="2" />
            <rect className="bs" x={cx + 1} y={y(x.o)} width={bw} height={H - B - y(x.o)} rx="2" />
            <text x={cx} y={H - 8} textAnchor="middle">{gw < 46 ? MON[k][0] : MON[k].slice(0, 3)}</text>
            {st.best && st.best.k === k && st.act.length > 1 && <text className="tag" x={cx} y={y(x.i) - 6} textAnchor="middle">Best</text>}
          </g>
        )
      })}
    </svg>
  )
}
