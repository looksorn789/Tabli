import { OWNERSHIP, PROMISE } from '../../api/src/billing.js'

// Everything you are likely to change about the site is in this file.
// Lines marked TODO are placeholders: the production deploy refuses to run until none are left.

export const site = {
  brand: 'Tabli',
  // Where customers can reach you; shown in the Terms of Service and Privacy Policy.
  contactEmail: 'pbootchot2002@gmail.com',
  badge: 'Website design & development studio',
  // A photo behind the hero, e.g. '/hero.jpg' in web/public. Without one, a drawn editor-and-website scene is shown.
  heroImage: null,
  // Shows the header's Sign up button: always on your computer, and on the live site once you deploy with
  // CUSTOMER_PORTAL=on (see README "Customer portal").
  showSignUp: import.meta.env.DEV || __CUSTOMER_PORTAL__,
}

// The tabs at the top. Each `id` is a section on the home page.
export const nav = [
  { id: 'pricing', label: 'Pricing' },
  { id: 'about', label: 'About' },
  { id: 'portfolio', label: 'Portfolio' },
  { id: 'faq', label: 'FAQ' },
]

export const about = {
  title: 'A small studio that builds websites for growing businesses',
  text: 'Tabli designs and builds custom websites from scratch: no page builders, no templates. You work directly with the people building your site, from the first call to launch day.',
}

// Shown in the About section and as tags in the hero. `icon` is one of: design, code, store, launch.
export const services = [
  {
    icon: 'design',
    title: 'Website design',
    text: 'A custom design for your brand, made for phones first and planned around what you want visitors to do.',
  },
  {
    icon: 'code',
    title: 'Development',
    text: 'Built in modern code, so pages load fast and the site can grow with your business.',
  },
  {
    icon: 'store',
    title: 'Online stores',
    text: 'Product pages, a cart and secure checkout, with every order emailed to you.',
  },
  {
    icon: 'launch',
    title: 'Hosting & launch',
    text: 'We connect your domain, set up hosting and email, and put the site live for you.',
  },
]

// PLANS, PRICING NOTES AND ZELLE DETAILS: these are only the starting values. Once you save the admin Settings
// page, the website uses what you saved there instead, and editing them here has no effect.
//
// Founding-client promotion. `was` is the regular price, shown crossed out; remove it to drop the strikethrough.
// In features, *word* is shown in bold. `updatesPerMonth` is the content-update allowance the admin Support page tracks.
export const plans = [
  {
    name: 'Basic',
    for: 'A polished website to get your business online.',
    build: { was: 500, now: 300 },
    monthly: { was: 50, now: 30 },
    updatesPerMonth: 1,
    features: [
      'Custom designed website',
      'Up to 5 pages',
      'Hosting & SSL included',
      'Mobile responsive',
      'Contact form',
      '1 content update/mo',
    ],
  },
  {
    name: 'Standard',
    for: 'Accept payments or send professional emails from your domain.',
    build: { was: 750, now: 500 },
    monthly: { was: 65, now: 40 },
    updatesPerMonth: 2,
    featured: 'Most popular',
    features: [
      'Everything in Basic',
      'Up to 8 pages',
      'Email monitoring',
      'Stripe *or* domain email',
      'Payment dashboard',
      '2 content updates/mo',
    ],
  },
  {
    name: 'Pro',
    for: 'The full stack: payments, email, and everything managed.',
    build: { was: 1000, now: 650 },
    monthly: { was: 80, now: 50 },
    updatesPerMonth: 2, // "Everything in Standard"; change if Pro gets more
    features: [
      'Everything in Standard',
      'Unlimited pages',
      'DNS & domain management',
      'Stripe *and* domain email',
      'Email templates',
      'Priority support',
    ],
  },
]
export const pricingPromo = 'Founding client pricing · limited availability'
export const pricingNote = 'Build fee paid up front · monthly fee billed in advance · no long-term contract, cancel anytime.'

// Cards that float by in the Portfolio section. `images` are screenshots in web/public/work: the first is on the card,
// and all of them are in the gallery behind "View more", where each project with `images` is one of the choices.
// Pictures 1600 x 760 fill the gallery exactly. `url` adds a link to the website.
// Without `images`, an outline of that kind of page is drawn. `kind` is 'store', 'dashboard' or 'pricing'.
export const projects = [
  {
    title: 'CourseHub',
    tag: 'Web app · Team project',
    url: 'https://coursehub.blog',
    text: 'Where students join course channels, share posts and message classmates.',
    images: [
      { src: '/work/coursehub/channel.webp', caption: 'Study group channel' },
      { src: '/work/coursehub/profile.webp', caption: 'Student profile' },
      { src: '/work/coursehub/messages.webp', caption: 'Messages' },
      { src: '/work/coursehub/post.webp', caption: 'A post and its comments' },
      { src: '/work/coursehub/avatars.webp', caption: 'Avatar picker' },
      { src: '/work/coursehub/about.webp', caption: 'About section' },
    ],
  },
  {
    title: 'Client dashboard',
    tag: 'Web app',
    framed: true,
    text: 'Where customers follow their project, manage their plan and message the team.',
    images: [
      { src: '/work/dashboard/overview.webp', caption: 'Overview' },
      { src: '/work/dashboard/websites.webp', caption: 'Websites' },
      { src: '/work/dashboard/project.webp', caption: 'Project progress' },
      { src: '/work/dashboard/subscription.webp', caption: 'Subscription' },
      { src: '/work/dashboard/chat.webp', caption: 'Live chat' },
    ],
  },
  {
    title: 'LMV Sport',
    tag: 'Online store',
    text: 'A clothing store with filters, a cart and secure checkout.',
    images: [
      { src: '/work/lmv-sport/home.webp', caption: 'Home page' },
      { src: '/work/lmv-sport/shop.webp', caption: 'Shop' },
      { src: '/work/lmv-sport/product.webp', caption: 'Product page' },
      { src: '/work/lmv-sport/filter.webp', caption: 'Filters' },
      { src: '/work/lmv-sport/cart.webp', caption: 'Cart' },
      { src: '/work/lmv-sport/checkout.webp', caption: 'Checkout' },
      { src: '/work/lmv-sport/dark-mode.webp', caption: 'Dark mode' },
    ],
  },
  {
    title: 'Tabli',
    tag: 'SaaS',
    framed: true,
    text: 'Our own website: plans and pricing, customer accounts, a client dashboard and live chat.',
    images: [
      { src: '/work/tabli/landing.webp', caption: 'Landing page' },
      { src: '/work/tabli/pricing.webp', caption: 'Pricing' },
      { src: '/work/tabli/sign-up.webp', caption: 'Sign-up page' },
      { src: '/work/dashboard/overview.webp', caption: 'Client dashboard' },
      { src: '/work/dashboard/chat.webp', caption: 'Live chat' },
    ],
  },
]

export const faqs = [
  {
    q: 'When do I pay?',
    a: 'The build fee is paid up front, before we start designing. The monthly fee starts the day your website launches, or 30 days after it’s ready for your review, whichever comes first. After that it’s billed in advance on the same day each month.',
  },
  {
    q: 'How do I pay?',
    a: 'We email you an invoice. You pay with Zelle from your bank app, so there are no card fees. The steps are on our Pay an invoice page.',
  },
  {
    q: 'What if a payment is late?',
    a: 'We send a reminder after 7 days. If a payment is 14 days late, your website is paused until it’s paid, and after 30 days the subscription is cancelled. Your site comes back as soon as you’re paid up.',
  },
  {
    q: 'Can I get a refund?',
    a: 'Payments are non-refundable once work has started, because the build fee covers work we’ve already done and each monthly fee covers a month of service. You can cancel anytime to stop future billing.',
  },
  {
    q: "What's included in the monthly fee?",
    a: 'We manage your website for you: hosting and SSL, security, maintenance, support, and content updates each month (1 on Basic, 2 on Standard). Pro adds domain management and priority support.',
  },
  {
    q: 'Is there a contract?',
    a: 'There’s no long-term contract. You pay month to month under our Terms of Service and can cancel anytime.',
  },
  {
    q: 'What is founding client pricing?',
    a: 'A discount on both the build fee and the monthly fee for our first clients. It is only available for a limited time.',
  },
  {
    q: 'How long does a website take?',
    a: 'Most sites launch in 2 to 4 weeks. We agree a launch date before we start.',
  },
  {
    q: 'What happens to my website if I cancel?',
    a: `${PROMISE} ${OWNERSHIP} You can undo a cancellation until that last day.`,
  },
]

// The phone number your bank account uses for Zelle. `zelleName` is the name customers see in their
// bank app before sending; set it to that exact name so they can check it, or null to leave the check out.
export const payment = {
  zelle: '(323) 703-9533',
  zelleName: null,
}
