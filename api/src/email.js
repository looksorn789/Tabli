// How our emails look: a dark header with a big title, then white cards. Email apps ignore most modern CSS, so this
// is tables with inline styles, and every email has a plain-text version too.

export const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
export const dollars = (n) => `$${Number(n).toLocaleString('en-US')}`

const FONT = "font-family:Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const link = (url, text) => `<a href="${escape(url)}" style="color:#6d28d9;text-decoration:underline">${escape(text)}</a>`

// ---- The pieces an email is made of. Each gives { html, text }. ----

const titled = (title, inner) =>
  `<div style="padding:26px 0 0">${title ? `<div style="font-size:12px;line-height:18px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#6d28d9;padding-bottom:10px">${escape(title)}</div>` : ''}${inner}</div>`
const heading = (title) => (title ? `${title.toUpperCase()}\n` : '')

// Rows of [label, value] or [label, value, link].
export const rows = (title, list) => ({
  html: titled(
    title,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e7e4f0;border-radius:14px;border-collapse:separate">${list
      .map(([k, v, url], i) => {
        const line = i ? 'border-top:1px solid #efedf6;' : ''
        return `<tr><td width="36%" style="${line}padding:12px 8px 12px 18px;font-size:14px;line-height:21px;color:#6b6880;vertical-align:top">${escape(k)}</td><td style="${line}padding:12px 18px 12px 8px;font-size:15px;line-height:21px;color:#17142b;font-weight:600;vertical-align:top;word-break:break-word">${url ? link(url, v) : escape(v).replace(/\n/g, '<br>')}</td></tr>`
      })
      .join('')}</table>`,
  ),
  text: heading(title) + list.map(([k, v]) => `${`${k}:`.padEnd(22)}${v}`).join('\n'),
})

// Something a person wrote.
export const quote = (title, words) => ({
  html: titled(title, `<div style="background:#f6f3ff;border-left:4px solid #7c3aed;border-radius:0 14px 14px 0;padding:18px 20px;font-size:16px;line-height:26px;color:#17142b;white-space:pre-wrap;word-break:break-word">${escape(words)}</div>`),
  text: heading(title) + words,
})

export const words = (title, copy) => ({
  html: titled(title, `<div style="font-size:15px;line-height:24px;color:#3f3b55;white-space:pre-wrap">${escape(copy)}</div>`),
  text: heading(title) + copy,
})

export const list = (title, items) => ({
  html: titled(title, `<ul style="margin:0;padding:0 0 0 18px;font-size:14px;line-height:22px;color:#3f3b55">${items.map((i) => `<li style="padding:2px 0">${escape(i)}</li>`).join('')}</ul>`),
  text: heading(title) + items.map((i) => `- ${i}`).join('\n'),
})

// Something that must not be missed.
export const notice = (title, copy) => ({
  html: `<div style="padding:26px 0 0"><div style="background:#fff7e6;border:1px solid #f5d48a;border-radius:14px;padding:16px 20px;font-size:15px;line-height:23px;color:#5c3d00"><strong>${escape(title)}</strong>${copy ? `<br>${escape(copy)}` : ''}</div></div>`,
  text: `*** ${title} ***${copy ? `\n${copy}` : ''}`,
})

export const amount = (label, value, note) => ({
  html: `<div style="padding:26px 0 0"><div style="background:#f6f3ff;border-radius:18px;padding:26px 24px;text-align:center"><div style="font-size:14px;line-height:20px;color:#6b6880">${escape(label)}</div><div style="font-size:46px;line-height:56px;font-weight:700;letter-spacing:-.03em;color:#17142b">${escape(value)}</div><div style="font-size:14px;line-height:20px;color:#6b6880">${escape(note)}</div></div></div>`,
  text: `${label}: ${value}\n${note}`,
})

// The first button is the main one.
export const buttons = (all) => ({
  html: `<div style="padding:24px 0 0">${all
    .map(
      ([label, url], i) =>
        `<a href="${escape(url)}" style="display:inline-block;margin:0 8px 10px 0;padding:14px 24px;border-radius:12px;font-size:15px;line-height:20px;font-weight:700;text-decoration:none;${i ? 'background:#efeafd;color:#5b21b6' : 'background:#6d28d9;color:#ffffff'}">${escape(label)}</a>`,
    )
    .join('')}</div>`,
  text: all.map(([label, url]) => `${label}: ${url.replace(/^(tel|mailto):/, '').split('?subject=')[0]}`).join('\n'),
})

// A sign-up or password code. The live site's are sent by Cognito, with the same design (see EmailMessage in template.yaml).
export const codeEmail = (code, how) =>
  email({
    eyebrow: 'Your account',
    title: 'Your Tabli code',
    intro: how,
    preview: `${code} is your code.`,
    parts: [amount('Your code', code, 'Never share it. We won’t ask you for it.')],
    footer: 'If you didn’t ask for this code, you can ignore this email.',
  })

// `eyebrow` is the small line over the title, `intro` the one under it, and `preview` what inboxes show beside the subject.
export function email({ eyebrow, title, intro, preview, parts, footer }) {
  const shown = parts.filter(Boolean)
  return {
    text: [title, intro, ...shown.map((p) => p.text), footer].filter(Boolean).join('\n\n'),
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(title)}</title></head>
<body style="margin:0;padding:0;background:#eeecf5;${FONT}">
<div style="display:none;max-height:0;overflow:hidden">${escape(preview ?? intro ?? title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eeecf5"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;${FONT}">
<tr><td style="background:#120b2b;background-image:linear-gradient(135deg,#120b2b 35%,#5b21b6);border-radius:24px 24px 0 0;padding:32px 34px 38px">
<div style="font-size:24px;line-height:28px;font-weight:800;letter-spacing:-.03em;color:#ffffff">Tabli<span style="color:#a78bfa">.</span></div>
<div style="padding-top:34px;font-size:13px;line-height:18px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#c4b5fd">${escape(eyebrow)}</div>
<h1 style="margin:8px 0 0;font-size:38px;line-height:44px;font-weight:800;letter-spacing:-.03em;color:#ffffff;word-break:break-word">${escape(title)}</h1>
${intro ? `<div style="padding-top:12px;font-size:17px;line-height:26px;color:#ddd6fe">${escape(intro)}</div>` : ''}
</td></tr>
<tr><td style="background:#ffffff;border-radius:0 0 24px 24px;padding:6px 34px 36px">${shown.map((p) => p.html).join('\n')}</td></tr>
<tr><td style="padding:22px 34px;font-size:13px;line-height:20px;color:#6b6880;text-align:center">${escape(footer ?? '')}</td></tr>
</table></td></tr></table></body></html>`,
  }
}
