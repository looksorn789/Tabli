// The Terms of Service and Privacy Policy, shown at /terms and /privacy.
// A solid starting point written for how Tabli works, not legal advice: have a lawyer review them once.
// When you change the terms, update TERMS_DATE in api/src/billing.js; for the privacy policy, `updated` below. *word* is shown in bold.
import { LATE as late, TERMS_DATE } from '../../api/src/billing.js'
import { site } from './config.js'

const email = site.contactEmail
// The day the managed website terms took effect: set it to the day you first deploy them, then leave it alone.
const managedSince = 'December 27, 2026'

export const terms = {
  title: 'Terms of Service',
  updated: TERMS_DATE,
  intro: `These terms are the agreement between ${site.brand} ("we", "us") and you, the business we build and run a website for ("you"). By submitting our Get Started form, accepting a quote, or paying an invoice, you agree to them.`,
  sections: [
    {
      title: 'What we provide',
      body: [
        'We design and build a website for your business, then run it for you as a managed website subscription, as described in the plan you choose on our website or in your invoice.',
        '*Your website is live only while your subscription is active.* The monthly fee covers hosting, security, maintenance, support, and the content updates in your plan.',
        'Each plan includes a number of content updates per month. Unused updates don’t carry over to the next month. Work outside your plan, such as new features or extra pages, is quoted separately before we start.',
      ],
    },
    {
      title: 'Payment',
      body: [
        '*The build fee is paid in full, up front, before we start work.*',
        '*Monthly billing starts the day your website launches, or 30 days after we tell you it’s ready for your review, whichever comes first.* It’s billed in advance on the same day each month (the last day in shorter months).',
        'You pay by Zelle using the details on our Pay an invoice page, with the invoice number in the memo. Your prices are the ones on your invoice. If we change prices for future months, we’ll tell you at least 30 days before.',
      ],
    },
    {
      title: 'Late payment',
      body: [
        `If a payment is ${late.remind} days late, we’ll send a reminder.`,
        `*If a payment is ${late.pause} days late, we may pause your website* (take it offline) until the amount owed is paid. It comes back online once you’re paid up.`,
        `*If a payment is ${late.cancel} days late, we may cancel your subscription.* After cancellation for non-payment, we may remove your website from our hosting. We keep a copy for 30 days in case you settle the balance.`,
      ],
    },
    {
      title: 'No refunds',
      body: [
        '*All payments are non-refundable once work has started.* The build fee pays for design and development work we’ve already done, and each monthly fee pays for that month of service.',
        'If you move to a higher plan, you pay the difference between its build fee and what you’ve already paid, and the higher monthly fee starts with your next monthly invoice.',
        'Cancelling stops future billing; it doesn’t refund payments already made.',
      ],
    },
    {
      title: 'Cancelling',
      body: [
        `You can cancel anytime from My Subscription in your customer account, or by emailing ${email}. There’s no minimum term.`,
        '*Your website stays up through the last day of your current month of service, or the last day you’ve paid for if that’s later. Then it goes offline.* You can undo the cancellation until then. If you cancel before monthly billing has started, your subscription ends that day.',
        'No invoices are sent for later months. Anything already due, including your current month, is still owed.',
        'We may also end our service with 30 days’ written notice, or straight away if these terms are seriously broken (for example, unlawful content).',
      ],
    },
    {
      title: 'Who owns the website',
      body: [
        '*We own the website’s design and code.* While your subscription is active, you may use them as your business’s website. They aren’t included in your subscription; if you’d like to buy them, ask us for a quote.',
        '*You always own your domain, logo, text and photos*, and anything else you give us. If we look after your domain for you, we’ll transfer it to you on request, including after you cancel.',
        'Some parts of a website, like fonts, code libraries and stock photos, belong to others and are used under their own licences. We may show your website in our portfolio unless you ask us not to.',
      ],
    },
    {
      title: 'Your content and responsibilities',
      body: [
        'You confirm that you have the right to use the text, photos, logos and other material you give us, and that your business and website content follow the law. You’re responsible for the accuracy of your content, such as prices, hours and menus.',
        'We may refuse or remove content that is unlawful or that infringes someone else’s rights. Please respond to review requests and send the content we need in reasonable time; delays on your side can delay your launch.',
      ],
    },
    {
      title: 'Hosting and other services',
      body: [
        'We host websites with reputable providers such as Amazon Web Services and work to keep your site online, but we can’t promise it will never be unavailable.',
        'If your website uses other services, like Stripe for payments or an email provider, their own terms and fees apply to you, and we aren’t responsible for their service.',
      ],
    },
    {
      title: 'Limits on liability',
      body: [
        'To the fullest extent the law allows, we aren’t liable for indirect or consequential losses, such as lost profits, lost data or lost business. Our total liability for any claim is limited to the amount you paid us in the three months before the claim.',
      ],
    },
    {
      title: 'Clients from before these terms',
      body: [
        `If you became our client before ${managedSince}, the ownership and monthly billing terms you agreed to then still apply to you: once all fees are paid, you own your website, and your monthly billing dates don’t change.`,
      ],
    },
    {
      title: 'Changes to these terms',
      body: [
        'We may update these terms. We’ll post the new version here with a new date, and tell current clients about important changes by email at least 30 days before they apply.',
      ],
    },
    {
      title: 'Contact',
      body: [`Questions about these terms: ${email}.`],
    },
  ],
}

export const privacy = {
  title: 'Privacy Policy',
  updated: 'December 27, 2026',
  intro: `This policy explains what information ${site.brand} collects, why, and what we do with it. We collect only what we need to work with you, and we never sell it.`,
  sections: [
    {
      title: 'What we collect',
      body: [
        '*When you fill in our Get Started form:* your name, business name, phone number, email address, your current website (if you give one) and your message.',
        '*When you create an account:* your name, business name and email address. Your password is stored by our sign-in provider in scrambled form, and we can’t read it. If you sign in with Google, it shares your name and email address with us, never your password.',
        '*When you’re a client:* the details of your plan and project, messages, chats, support requests and files you upload, and billing records such as invoices, payment dates and Zelle references.',
        '*We never receive your card or bank account details.* Payments go through your own bank’s Zelle service.',
      ],
    },
    {
      title: 'How we use it',
      body: [
        'To reply to your enquiry, build and run your website, send invoices and receipts, keep track of payments, and help with support requests.',
        'We don’t use your information for advertising, and we don’t sell or rent it to anyone.',
      ],
    },
    {
      title: 'Who else handles it',
      body: [
        '*Amazon Web Services* hosts our website, stores enquiry, account and client records and the files you upload, handles sign-in, and sends our emails.',
        '*Wave* is used to create and send invoices.',
        'These providers only process information on our behalf to provide their service. We may also share information if the law requires it.',
      ],
    },
    {
      title: 'Cookies',
      body: [
        'When you log in to your account, we set cookies that keep you logged in. They’re only used for that, last up to 30 days, and are removed when you log out.',
        'We don’t use advertising or tracking cookies. Our website saves your light or dark mode choice in your own browser, and that never leaves your device. If you start signing up but don’t finish, your browser also remembers your name, business name and email for up to a week, so you can carry on. It never saves your password.',
      ],
    },
    {
      title: 'How long we keep it',
      body: [
        'If you enquire but don’t become a client, we keep your details for up to 2 years, then delete them. Client records are kept for as long as you’re a client, and billing records for as long as tax and accounting rules require (usually 7 years).',
      ],
    },
    {
      title: 'Your choices',
      body: [
        `You can ask for a copy of the information we hold about you, ask us to correct it, or ask us to delete it, by emailing ${email}. We’ll reply within 30 days. We may need to keep billing records the law requires us to keep.`,
      ],
    },
    {
      title: 'Security',
      body: [
        'Our website uses encrypted connections (HTTPS), records are stored with access limited to us, and our admin area is password-protected.',
      ],
    },
    {
      title: 'Children',
      body: ['Our services are for businesses and aren’t intended for children under 13. We don’t knowingly collect their information.'],
    },
    {
      title: 'Changes to this policy',
      body: ['If we change this policy, we’ll post the new version here with a new date.'],
    },
    {
      title: 'Contact',
      body: [`Privacy questions or requests: ${email}.`],
    },
  ],
}
