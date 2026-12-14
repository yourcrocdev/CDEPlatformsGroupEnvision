// Deployment branding. Defaults are neutral; each deployment can set NEXT_PUBLIC_ENVISION_*
// variables (see .env.example). Each process.env reference is written out in full so that
// Next.js inlines it into browser bundles; outside Next.js a missing `process` falls back.
const pick = read => { try { const value = read(); return typeof value === 'string' && value.trim() && !/[\u0000-\u001f<>"]/.test(value) ? value.trim().slice(0, 120) : ''; } catch { return ''; } };
const org = pick(() => process.env.NEXT_PUBLIC_ENVISION_ORG_NAME);
const product = pick(() => process.env.NEXT_PUBLIC_ENVISION_PRODUCT_NAME) || 'Envision';
const tagline = pick(() => process.env.NEXT_PUBLIC_ENVISION_TAGLINE);
const logoSetting = pick(() => process.env.NEXT_PUBLIC_ENVISION_LOGO_PATH);
const syncSetting = pick(() => process.env.NEXT_PUBLIC_ENVISION_SYNC_NAME);
const epqTools = pick(() => process.env.NEXT_PUBLIC_ENVISION_EPQ_TOOLS) === 'true';
const owner = org || product;

export const brand = Object.freeze({
  org, product, tagline, owner, epqTools,
  // Site-relative path or https URL of a PNG logo (PNG so it also renders in email clients).
  logo: /^(\/(?!\/)|https:\/\/)[^\s'"<>`\\]+$/.test(logoSetting) ? logoSetting : '/assets/envision-logo.png',
  logoAlt: [owner, tagline].filter(Boolean).join(' — '),
  // Name of the cloud save location in status messages, e.g. "Save to the cloud".
  sync: syncSetting || 'the cloud',
  heading: org ? `${org} | ${product}` : product,
  inviteFooter: tagline ? `${owner} · ${tagline}.` : owner,
  decisionFooter: org ? `${org} · ${product}` : product,
  copyright: org ? `© {year} ${org}. All rights reserved.` : '',
  watermark: `${((syncSetting || product).toUpperCase().replace(/[^A-Z0-9]+/g, '') || 'ENVISION')}-SHARED-({DATETIME})-{ROLE}`,
});
