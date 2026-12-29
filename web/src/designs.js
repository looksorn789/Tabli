// The kinds of website customers choose from when they order, with an example picture of each. The pictures are in
// web/public/designs: <image>.webp is for the pop-up, <image>-small.webp for the card. They're our own designs, drawn as
// pages in web/design-examples: change one there, take a 1440 x 900 screenshot of it, and save it at both sizes.
// `name` is saved with their order, so renaming one leaves older orders without a picture.
export const DESIGNS = [
  { name: 'Business website', image: 'business', text: 'Show who you are, what you offer and how to reach you.' },
  { name: 'Online store', image: 'store', text: 'Show your products in a catalog customers can browse.', store: true },
  { name: 'Web application', image: 'app', text: 'Dashboards and tools your team or customers log in to.' },
  { name: 'SaaS website', image: 'saas', text: 'Explain your software, compare plans and get sign-ups.' },
  { name: 'Fully custom', text: 'Something else in mind? Tell us about it and we’ll design it from scratch.' },
]
// Orders from before these pictures were saved as "Online store, like LMV Sport".
export const designOf = (name) => DESIGNS.find((d) => d.name === name?.split(',')[0])
