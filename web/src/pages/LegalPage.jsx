import Layout from '../components/Layout.jsx'
import { privacy, terms } from '../legal.js'

// "*word*" in the documents is shown in bold.
function Text({ children }) {
  return children.split('*').map((part, i) =>
    i % 2 ? (
      <strong key={i} className="font-semibold text-fg">
        {part}
      </strong>
    ) : (
      part
    ),
  )
}

const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-')

// The Terms of Service (`which="terms"`) or the Privacy Policy (`which="privacy"`).
export default function LegalPage({ which }) {
  const doc = which === 'privacy' ? privacy : terms
  const other = which === 'privacy' ? { href: '/terms', label: 'Terms of Service' } : { href: '/privacy', label: 'Privacy Policy' }

  return (
    <Layout>
      <main className="mx-auto max-w-3xl px-4 py-14 sm:py-20">
        <p className="text-sm font-medium tracking-[0.2em] text-accent uppercase">Legal</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">{doc.title}</h1>
        <p className="mt-3 text-muted">Last updated {doc.updated}</p>
        <p className="mt-8 text-lg leading-relaxed text-fg/85">{doc.intro}</p>

        <nav aria-label="Contents" className="mt-8 rounded-3xl border border-line bg-surface p-6">
          <p className="text-sm font-semibold">Contents</p>
          <ol className="mt-3 grid gap-x-6 gap-y-1.5 text-[15px] sm:grid-cols-2">
            {doc.sections.map((s, i) => (
              <li key={s.title}>
                <a href={`#${slug(s.title)}`} className="text-muted transition hover:text-fg">
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-10 flex flex-col gap-10">
          {doc.sections.map((s, i) => (
            <section key={s.title} id={slug(s.title)} className="scroll-mt-6">
              <h2 className="text-xl font-semibold tracking-tight">
                {i + 1}. {s.title}
              </h2>
              <div className="mt-3 flex flex-col gap-3 leading-relaxed text-fg/80">
                {s.body.map((p) => (
                  <p key={p}>
                    <Text>{p}</Text>
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-14 border-t border-dashed border-line pt-6 text-muted">
          See also our{' '}
          <a href={other.href} className="font-medium text-accent hover:underline">
            {other.label}
          </a>
          .
        </p>
      </main>
    </Layout>
  )
}
