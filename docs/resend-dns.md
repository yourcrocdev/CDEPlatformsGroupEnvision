# Sender verification for Envision

Invitation and decision emails are sent with Resend from `emails@<RESEND_EMAIL_DOMAIN>`.
The Resend free plan is enough (3,000 emails/month, 100/day at the time of writing).

1. Add the Resend integration to your Vercel project, or create a Resend API key yourself.
   The project needs the server-only variables `RESEND_API_KEY` and `RESEND_EMAIL_DOMAIN`
   (see [`.env.example`](../.env.example)).
2. Add a sending domain in Resend, for example a subdomain such as `envision.example.com`.
3. Resend shows the DNS records for that domain: a DKIM `TXT` record under
   `resend._domainkey.<subdomain>` and the `CNAME`/`MX` records it lists for sending.
   Copy the values exactly as Resend shows them. Add them to your DNS zone without replacing
   the zone or changing existing website, MX or other verification records.
   If your DNS provider can proxy records (for example Cloudflare), set them to **DNS only**.
4. Start verification in the Resend dashboard. The application's **Check sender setup**
   action refreshes domain status, and sending stays disabled until Resend reports `verified`.

Leave click and open tracking disabled on the sending domain, so that private review links
are not rewritten by tracking redirects.
