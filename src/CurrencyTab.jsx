import { useState } from 'react'
import { MON, FX, sumBy, pad, num } from './lib'

export default function CurrencyTab({ list, F, vy, vm, admin, settings, show, setShow, saveSettings }) {
  const [amt, setAmt] = useState('')
  const [code, setCode] = useState('')
  const [rate, setRate] = useState('')
  const mI = sumBy(list, `${vy}-${pad(vm + 1)}-`).i, yI = sumBy(list, `${vy}-`).i
  const codes = Object.keys(F.rates)
  const own = settings.fx || {}
  const dt = FX.date ? new Date(FX.date + 'T12:00:00') : null
  const a = parseFloat(amt)
  const setOwn = (c, v) => { const fx = { ...own }; if (v == null) delete fx[c]; else fx[c] = v; saveSettings({ fx }) }

  return (
    <section className="wrap fx" style={{ paddingTop: 28 }}>
      <h2>In other currencies</h2>
      <p className="mut" id="fxsrc">Rates: {FX.src}{dt ? `, ${dt.getDate()} ${MON[dt.getMonth()]} ${dt.getFullYear()}` : ''}. Forex bureaus usually charge a little more. Everything is converted at these rates, not the rate on the day it was made.{admin ? ' You can type your own rate on any card.' : ''}</p>
      <div className="fxg">
        {codes.map(c => {
          const mine = own[c] > 0, official = FX.rates[c]
          return (
            <div key={c} className={'fxc' + (show === c ? ' on' : '')}>
              <div className="hd"><span>{c}</span><span className="mut" style={{ fontWeight: 400, fontSize: 13 }}>1 {c} = {F.cur}{num(F.rates[c])}</span></div>
              <div className="y">{MON[vm]} {vy}</div><div className="num">{F.inC(mI, c)}</div><div className="y">{vy} so far: {F.inC(yI, c)}</div>
              {admin && <label>My rate <input type="number" min="0" step="0.0001" inputMode="decimal" defaultValue={F.rates[c]} key={F.rates[c]} aria-label={`Cedis for 1 ${c}`}
                onBlur={e => { const v = parseFloat(e.target.value); if (v > 0 && v !== F.rates[c]) setOwn(c, v) }} />{mine && official ? ' (yours)' : ''}</label>}
              <div className="row">
                <button onClick={() => setShow(show === c ? '' : c)}>{show === c ? 'Shown everywhere' : 'Show everywhere'}</button>
                {admin && mine && official && <button onClick={() => setOwn(c, null)}>Use official rate</button>}
                {admin && !official && <button onClick={() => { if (show === c) setShow(''); setOwn(c, null) }}>Remove</button>}
              </div>
            </div>
          )
        })}
      </div>
      <div className="conv">
        <input type="number" min="0" step="0.01" inputMode="decimal" aria-label="Amount in your currency" placeholder="Convert an amount" value={amt} onChange={e => setAmt(e.target.value)} />
        <span id="cvo" className="mut">{a > 0 ? `${F.money(a)} = ` + codes.map(c => F.inC(a, c)).join(' · ') : 'Type an amount in cedis to see it in every currency.'}</span>
      </div>
      {admin && <details><summary>Add another currency</summary>
        <form id="fxf" onSubmit={e => {
          e.preventDefault(); const c = code.trim().toUpperCase(), v = parseFloat(rate)
          if (!/^[A-Z]{3}$/.test(c) || !(v > 0)) return
          setOwn(c, v); setCode(''); setRate('')
        }}>
          <label>Code<input maxLength={3} placeholder="e.g. NGN" required value={code} onChange={e => setCode(e.target.value)} /></label>
          <label>Cedis for 1 unit<input type="number" min="0" step="0.0001" inputMode="decimal" required placeholder="e.g. 0.0075" value={rate} onChange={e => setRate(e.target.value)} /></label>
          <button className="go" style={{ flex: 'none' }}>Add</button>
        </form>
      </details>}
    </section>
  )
}
