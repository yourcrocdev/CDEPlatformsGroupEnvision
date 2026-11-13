# Sender verification for Envision

Sender: `emails@envision-prod.cdeplatformsgroup.com`.
Provider: Resend, EU West region, Free plan ($0; 3,000 emails/month, 100/day).
The resource is provisioned and connected to `cde-envision`. All three DNS records and the domain were verified on 13 November 2026.
No emails have been sent.

DNS is authoritative at Cloudflare (`dolly.ns.cloudflare.com`, `roan.ns.cloudflare.com`).
Add the following records to the `cdeplatformsgroup.com` zone. Do not replace the
zone or modify the existing website, MX, or other verification records.
Both CNAMEs must be **DNS only**, not proxied. TTL can be Auto.

| Type | Name | Value |
| --- | --- | --- |
| TXT | `resend._domainkey.envision-prod` | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCqsYxBQrnLapRZEAKOv5YHmn8YQALjBDpBbvradId4R2NTjkzv/HAH7N3MblsCX5eDxX/bGvKMxBLbHYIsq2uEUSdk5tNgzeeCH+6YdXlmZO9Yzxp1UK/B1pUw7IbhDNeNhrR4QTE06B0f7HZXM5nhfZ9S4UMFfemYVeHTXL5pUwIDAQAB` |
| CNAME | `rsend.envision-prod` | `rsend-euw1.forge.rmta.net` |
| CNAME | `send.envision-prod` | `send.forge.rmta.net` |

Then start verification in [the Resend resource dashboard](https://vercel.com/d/dashboard/integrations/resend/icfg_3AJl3NwQJW8DlGfFBPMTAiUg/resources/ir_V77QSKiNyQ7nN5sg).
The application's **Check sender setup** action refreshes domain status. Sending
stays disabled until Resend reports `verified`.

These values were read from Resend's domain API on 13 November 2026 for domain ID
`2a1eff31-0538-4529-8cd0-478a95825405`. If the resource is recreated, use its new records.
Click/open tracking is disabled on the provisioned domain. Leave it disabled so
capability links are not rewritten by marketing tracking.
