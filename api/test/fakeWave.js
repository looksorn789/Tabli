import { createServer } from 'node:http'
// A one-page PDF with some words on it.
export function pdf(words) {
  const text = `BT /F1 36 Tf 72 680 Td (${words}) Tj ET`
  const parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${text.length}>>stream\n${text}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
  let out = '%PDF-1.4\n'
  const at = parts.map((p, i) => { const here = out.length; out += `${i + 1} 0 obj${p}endobj\n`; return here })
  const start = out.length
  return `${out}xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`
}
// A stand-in for Wave that remembers what it's asked to make.
export function fakeWave(port = 0) {
  const w = { businesses: [{ id: 'B1', name: 'Tabli', isPersonal: false }], customers: [], products: [], invoices: [], sent: [], fail: null, lose: false }
  const list = (a) => ({ edges: a.map((node) => ({ node })) })
  const done = (x) => ({ didSucceed: true, inputErrors: null, ...x })
  const answer = (q, v, host) => {
    if (q.includes('invoice(id')) return { business: { invoice: { pdfUrl: `http://${host}/pdf/${v.id}` } } }
    if (q.startsWith('query { businesses')) return { businesses: list(w.businesses) }
    if (q.includes('customer(id')) return { business: { customer: w.customers.find((c) => c.id === v.id) ?? null } }
    if (q.includes('customers(')) return { business: { customers: list(w.customers.filter((c) => c.email === v.email)) } }
    if (q.includes('products(')) return { business: { products: list(w.products) } }
    if (q.includes('accounts(')) return { business: { accounts: list([{ id: 'A0', name: 'Consulting' }, { id: 'A1', name: 'Sales' }]) } }
    if (q.includes('invoices(')) return { business: { invoices: list(w.invoices.filter((i) => i.customerId === v.customer)) } }
    if (q.includes('customerCreate(')) { const c = { id: `C${w.customers.length + 1}`, ...v.input }; w.customers.push(c); return { customerCreate: done({ customer: c }) } }
    if (q.includes('productCreate(')) { const p = { id: 'P1', ...v.input }; w.products.push(p); return { productCreate: done({ product: p }) } }
    if (q.includes('invoiceCreate(')) { const n = w.invoices.length + 1, i = { id: `I${n}`, invoiceNumber: String(n), viewUrl: `https://next.waveapps.com/${n}`, total: { value: `${v.input.items[0].unitPrice}.00` }, ...v.input }; w.invoices.push(i); return { invoiceCreate: done({ invoice: i }) } }
    if (q.includes('invoicePatch(')) { if (w.noPatch) return { invoicePatch: { didSucceed: false, inputErrors: [{ message: 'no' }] } }; Object.assign(w.invoices.find((i) => i.id === v.input.id), v.input); return { invoicePatch: done({}) } }
    if (q.includes('invoiceMarkSent(')) { w.sent.push(v.input); return { invoiceMarkSent: done({}) } }
  }
  const server = createServer(async (req, res) => {
    if (req.method === 'GET') { w.pdfAuth = req.headers.authorization; return w.noPdf ? res.writeHead(200).end('<html>') : res.writeHead(200, { 'content-type': 'application/pdf' }).end(pdf(`Invoice ${req.url.slice(5)}`)) }
    let b = ''; for await (const x of req) b += x
    const { query, variables } = JSON.parse(b)
    const reply = (code, o) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(o))
    if (req.headers.authorization !== 'Bearer good') return reply(200, { data: null, errors: [{ message: 'expired', extensions: { code: 'UNAUTHENTICATED' } }] })
    const making = query.includes('invoiceCreate(')
    if (w.fail && making) return reply(200, { data: { invoiceCreate: { didSucceed: false, inputErrors: [{ message: w.fail }], invoice: null } } })
    const data = answer(query, variables, req.headers.host)
    if (w.lose && making) return (w.lose = false, req.socket.destroy())
    reply(200, { data })
  })
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r({ ...w, state: w, url: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() })))
}
