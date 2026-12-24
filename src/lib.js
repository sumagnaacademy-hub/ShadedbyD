import FX from './fx.json'

export const MON = ['January','February','March','April','May','June','July','August','September','October','November','December']
export const WD = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
export const CATS = {
  in: ['Makeup clients','Bridal & events','Product sales','Classes & lessons','Other income'],
  out: ['Makeup products','Brushes & tools','Skincare & hygiene','Transport','Studio rent','Marketing','Other costs'],
  save: ['Savings','Emergency fund','Business savings'],
}
export { FX }

export const pad = n => String(n).padStart(2, '0')
export const ds = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`
export function todayStr() { const n = new Date(); return ds(n.getFullYear(), n.getMonth(), n.getDate()) }

const nf = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })
export const nfc = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })
export const num = a => nf.format(a)

// Everything that depends on the business currency, the exchange rates and the "also show in" choice.
export function makeFmt(settings, show) {
  const cur = settings?.currency ?? 'GH₵'
  const rates = { ...FX.rates }
  for (const [k, v] of Object.entries(settings?.fx || {})) if (+v > 0) rates[k] = +v
  const money = a => (a < 0 ? '−' : '') + cur + nf.format(Math.abs(Math.round(a * 100) / 100))
  const short = a => cur + (a >= 1000 ? nfc.format(a) : nf.format(Math.round(a)))
  const fm = (a, c) => {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: c, maximumFractionDigits: a < 100 ? 2 : 0 }).format(a) }
    catch { return c + ' ' + nf.format(Math.round(a * 100) / 100) }
  }
  const inC = (a, c) => (rates[c] ? fm(a / rates[c], c) : '')
  const showOk = show && rates[show] ? show : ''
  const alt = a => (showOk ? '≈ ' + inC(a, showOk) : '')
  return { cur, rates, money, short, inC, alt, show: showOk }
}

// Totals for entries whose day starts with a prefix ("2026-12-" for a month, "2026-" for a year).
export function sumBy(list, pre) {
  const o = { i: 0, o: 0, s: 0, k: 0, n: 0 }
  for (const t of list) if (t.day.startsWith(pre)) {
    o.n++
    if (t.kind === 'in') { o.i += +t.amount; o.k += +t.clients || 0 }
    else if (t.kind === 'save') o.s += +t.amount
    else o.o += +t.amount
  }
  return o
}

export function monthDays(list, y, m) {
  const pre = `${y}-${pad(m + 1)}-`, d = {}
  for (const t of list) if (t.day.startsWith(pre)) {
    const k = +t.day.slice(8)
    d[k] = d[k] || { i: 0, o: 0, s: 0, k: 0 }
    if (t.kind === 'in') { d[k].i += +t.amount; d[k].k += +t.clients || 0 }
    else if (t.kind === 'save') d[k].s += +t.amount
    else d[k].o += +t.amount
  }
  return d
}

export function stats(list, y) {
  const m = Array.from({ length: 12 }, () => ({ i: 0, o: 0, s: 0, k: 0, n: 0 })), ci = {}, co = {}
  for (const t of list) {
    if (+t.day.slice(0, 4) !== y) continue
    const k = +t.day.slice(5, 7) - 1, a = +t.amount || 0
    m[k].n++
    if (t.kind === 'in') { m[k].i += a; m[k].k += +t.clients || 0; ci[t.category] = (ci[t.category] || 0) + a }
    else if (t.kind === 'save') m[k].s += a
    else { m[k].o += a; co[t.category] = (co[t.category] || 0) + a }
  }
  const I = m.reduce((s, x) => s + x.i, 0), O = m.reduce((s, x) => s + x.o, 0)
  const SV = m.reduce((s, x) => s + x.s, 0), K = m.reduce((s, x) => s + x.k, 0)
  const act = m.map((x, k) => ({ ...x, k })).filter(x => x.n)
  const best = act.length ? act.reduce((a, b) => (b.i > a.i ? b : a)) : null
  const low = act.length > 1 ? act.reduce((a, b) => (b.i < a.i ? b : a)) : null
  return { m, I, O, SV, K, P: I - O, ci, co, best, low, act }
}

export function reportNotes(list, y, F, business) {
  const st = stats(list, y)
  if (!st.act.length) return [`No entries for ${y} yet.`]
  const who = business ? 'The business' : 'You'
  const r = [`${who} made ${F.money(st.I)} and spent ${F.money(st.O)}, leaving ${F.money(st.P)} ${st.P >= 0 ? 'profit' : 'loss'}.`]
  if (st.SV) r.push(`${F.money(st.SV)} went into savings${st.P > 0 ? ` — ${Math.round(st.SV / st.P * 100)}% of the profit` : ''}.`)
  if (st.K) r.push(`${st.K} clients served, about ${F.money(st.I / st.K)} per client.`)
  const fc = Object.keys(F.rates)
  if (fc.length && st.I) r.push(`What was made is worth about ${fc.map(c => F.inC(st.I, c)).join(' / ')} at today's rates.`)
  const pr = st.co['Makeup products']
  if (pr && st.I) r.push(`Makeup products cost ${F.money(pr)}, which is ${Math.round(pr / st.I * 100)}% of what was made.`)
  r.push(`On average ${F.money(st.I / st.act.length)} was made a month.`)
  const neg = st.act.filter(x => x.i < x.o).map(x => MON[x.k])
  if (neg.length) r.push(`More was spent than made in ${neg.join(', ')}.`)
  const py = stats(list, y - 1)
  if (py.I) r.push(`That's ${st.I >= py.I ? 'up' : 'down'} ${Math.abs(Math.round((st.I - py.I) / py.I * 100))}% on ${y - 1} (${F.money(py.I)}).`)
  return r
}

export const ls = {
  get: k => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch {} },
}

export async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true } catch { return false }
}
