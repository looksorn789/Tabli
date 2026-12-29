// What a website is called. The website imports this file too, so customers, the admin and the invoices always agree.
// The name you gave it, or the business it was first asked for under, or its address.
export const websiteName = (site) =>
  site.siteName || (site.clientId ? site.contact?.business : site.business) || site.domain || `${site.plan || 'New'} website`
