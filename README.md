# Tabli

The Tabli studio website: a landing page with About, Pricing, Portfolio and FAQ, a "Get started" form that emails you each enquiry, and a page that tells customers how to pay an invoice by Zelle.

| Part | Where | Runs on |
|---|---|---|
| Website | `web/` (React, Tailwind) | S3 behind CloudFront |
| API | `api/` (Node, Express) | Lambda behind API Gateway |
| Enquiries | | DynamoDB, plus an email to you through SES |
| Invoices | | Wave (free), paid by Zelle |

All the AWS parts are defined in `template.yaml`.

## Change the words, prices and payment details

Everything is in `web/src/config.js`: the about text, services, plans and prices, portfolio cards, FAQ and Zelle details. Lines marked `TODO` are placeholders. The production deploy refuses to run until none are left, so placeholder prices or a wrong Zelle number can't go live.

- **Portfolio:** put screenshots in `web/public/work/` and list them under `images` on the project. The first is on its floating card, and all of them are in the "View more" gallery.
- **Hero photo:** put a photo at `web/public/hero.jpg` and set `heroImage: '/hero.jpg'`. Without one, a drawn code-and-website scene is used.

## Run it on your computer

```powershell
npm install
npm test
npm run dev     # http://localhost:5173
```

Enquiries from the form are saved in `api/.data/leads.jsonl`, and the email that would be sent prints in the terminal.

## Admin page

`/admin` lists everyone who filled in the Get Started form, newest first, with click-to-call and click-to-email. Set each lead's status (New, Contacted, Won, Lost) as you follow up, and filter by it. The page refreshes every minute and whenever you come back to the tab.

- **On your computer:** the password is `ADMIN_PASSWORD` in `api/.env` (copy `api/.env.example`). Restart `npm run dev` after changing it.
- **On AWS:** put `ADMIN_PASSWORD` (12+ characters) in `.env.test` or `.env.production`. The deploy saves it encrypted in AWS Systems Manager. To change it, edit the env file and deploy again; it takes effect within about 15 minutes.

The admin page isn't linked from the site and asks search engines not to list it, but anyone who knows the address can reach the sign-in form, so use a long password that you don't use anywhere else.

## Customer portal

Customers sign up at `/signup`, log in at `/login`, and use `/portal`: website progress, their websites and support tickets. **Overview** is a dashboard about one website: progress, next step, plan, activity, checklist and quick actions. With several websites, cards on top choose which one, and the bell lists what's waiting on the customer for all of them. Each website's page has its own **My Subscription** (plan, orders, invoices, upgrades, cancelling). Clients can open or download each invoice you made in Wave, as Wave's own PDF; there's no downgrading. Everyone who signs up appears on the admin **Clients** page.

How an order goes:

1. The customer reviews the order and requests an invoice. You get an email, and they show as **Invoice requested**. They have no plan yet.
2. On their Websites tab, make the Wave invoice and email it to them. The email comes from Tabli, with the amount, how to pay and a link to the invoice. They show as **Awaiting payment**, and their portal shows how to pay by Zelle.
3. When the money arrives, choose **Confirm payment** with an estimated start and launch date. Now they're a client on that plan. Monthly billing starts later (see below). Record the payment in Wave too.

Upgrades go the same way: the customer pays the new plan's build fee minus what they've already paid. Prices come from admin **Settings**, so save that page once before anyone orders.

**Monthly billing** starts the day you move them to **Live** on their Live Status tab, or 30 days after you move them to **Needs your review**, whichever comes first. You can set another date with Edit. The admin works out the invoices, and you make and email them there too.

**Cancelling:** customers cancel by themselves, and it ends after the last day of the month they're in (or have paid for). They can undo it until then. You get an email, and a reminder on the Calendar. **Taking the website offline is up to you:** the day after it ends, their page and the Dashboard ask you to do it. Mark it done there.

**Who owns what:** you own the design and code, and customers keep their domain, logo, text and photos. Clients from before these terms keep the original ones (they own their website, and are billed from the day they signed). Each client's page shows which agreement they're on. The rules are in `api/src/billing.js`, and the wording is in `web/src/legal.js`.

**My Website:** customers describe a change and attach files. It arrives as a support ticket with the files, and you publish the change yourself. Before launch these tickets are **Website content**, which don't count as content updates. Each website's page also has a **Files** tab, where clients upload files or whole folders and organize them in folders; you aren't emailed about those. In the admin, all files are on the client's **Files** tab, which says which website and folder each is in. Customers can upload photos, videos, PDFs and Office files, up to 25 MB each, 500 MB and 2,000 files in total (change this in `api/src/limits.js`).

Each website has a card with a picture of it on a laptop, which opens into its own page: status, launch, plan, payments, support, latest activity and requests, with tabs for files and its subscription. The picture shows the real website from its address, if that site allows being shown in other pages. To show more pages, for example ones behind a login, choose **Pictures** on the website's page in the admin and add up to 10 screenshots. They come after the landing page: on My Website they scroll like the real site, and the dashboard shows them one at a time.

**Leads and sections:** besides enquiries, you can add leads yourself with **Add lead**; only a name is needed. **+ Section** in the sidebar makes your own groups, such as "San Diego". Drag to reorder them, and choose a lead's section on its page. Deleting a section keeps its leads. The filters above the list can be combined, and the address remembers them.

**Several websites:** a client can have more than one, each with its own plan, invoices, live status and cancellation. Add one on the client's **Websites** tab. In the portal, each has its own card under My Websites. The rules are in `api/src/websites.js`.

**Linking a plan to an account:** someone who signs up with the email address you have for them is linked by themselves. If they used another address, their plan shows in red on the Dashboard until you open it and choose their account. If that account already has a website, the plan becomes another one. On the Clients page, a red triangle is a plan with no account, and an orange one is an account with no plan. **Copy sign-up link** on the client's page gives you a link with the right address filled in. The rules are in `api/src/linking.js`.

**Chat:** messages show up within a few seconds while the chat is open. If you aren't on the Chat page, you get an email, at most one every 10 minutes per customer. Customers aren't emailed about your replies; a dot shows on their Chat tab.

**On your computer** it always works. Codes and emails print in the terminal where `npm run dev` runs, and are also really sent if `api/.env` has the email settings from `api/.env.example`, and accounts are saved in `api/.data/accounts.json`. The Google button opens a practice page there, where you type a name and email.

**On the live site** it's off until you put `CUSTOMER_PORTAL=on` in the env file and deploy. Then Amazon Cognito keeps the passwords and emails the codes. They come from `FROM_EMAIL` once SES has production access and that address or its domain is verified; the deploy checks this. Until then they come from Amazon's address, up to 50 a day.

**Google and Facebook buttons** show once their keys are in the env file. Deploy with the portal on first: it prints the redirect address to give Google (console.cloud.google.com, OAuth client, type Web) and Facebook (developers.facebook.com, Facebook Login). Put the keys in the env file and deploy again. Each client's admin page shows how they signed up. Google confirms email addresses, so a Google sign-up joins an enquiry or client with the same address by itself. Facebook doesn't, so it makes a new client instead.

Logins use a signed JWT that lasts 10 minutes, renewed by a one-time refresh token for up to 30 days. Both are in cookies that scripts can't read. Changing a password logs out every other browser.

## Put it on AWS

Needs the AWS CLI and AWS SAM CLI (`winget install Amazon.AWSCLI Amazon.SAM-CLI`), and to be signed in:

```powershell
aws login --profile main
```

1. **Verify the sending address** in SES, in the same region as the site:

   ```powershell
   aws sesv2 create-email-identity --email-identity hello@yourdomain.com --region us-west-1 --profile main
   ```

   Click the link in the email AWS sends. New SES accounts can only email verified addresses, so verify `NOTIFY_EMAIL` the same way, or request production access in the SES console.

2. **Deploy:** copy `.env.test.example` to `.env.test`, fill it in, then run:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\deploy.ps1 -Environment test
   ```

   It prints the website address. Run the same command after every change. For the live site, use `.env.production` and `-Environment production`.

3. **Add the domain:** request a certificate in AWS Certificate Manager in **us-east-1** (CloudFront requires it), put `DOMAIN_NAME` and `CERTIFICATE_ARN` in the env file, deploy again, then point the domain at the "DNS target" the deploy prints.

## Payments

Invoices are made in Wave, which is free. Customers pay them with Zelle, which has no fees.

- **Making invoices from the admin:** in Wave's [developer portal](https://developer.waveapps.com), create an application and a Full Access token (free for your own business). Put it after `WAVE_TOKEN=` in `api/.env` on your computer, and in `.env.production` for the live site, then restart or deploy. On a client's page, open a website and choose **Create Wave invoice** next to an invoice, then **Copy link** or **Email to client**. The token opens your whole Wave account, so never share it. Invoices made from your computer are real too: to practise, choose a test business in Settings.
- **Terms:** every Wave invoice links to your Terms and Privacy Policy. Customers who order online tick the Terms first; a client you add yourself is asked in their portal. What they accepted, and when, is on the website's **Details** in the admin. When you change the Terms, also change `TERMS_DATE` in `api/src/billing.js`.
- Add the link to your Pay page (`https://yourdomain.com/pay`) to Wave's invoice footer, so every invoice shows how to pay.
- Zelle can't tell the website about a payment. When the money arrives, record the payment on the invoice in Wave, which sends the customer a receipt.
- Use a business bank account for Zelle. Check its daily and monthly limits: larger invoices may need splitting.

## Cost

At around 100 customers, everything except the domain stays within a few dollars a month. A budget email warns you at 80% of `MONTHLY_BUDGET`.
