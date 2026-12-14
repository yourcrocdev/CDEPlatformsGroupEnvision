import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const brandModule = fileURLToPath(new URL('../epq-survey-studio/src/brand.js', import.meta.url));
// Branding is read once at import, so each configuration is loaded in a fresh process.
const load = env => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e',
  `const { brand } = await import(${JSON.stringify('file://' + brandModule)}); console.log(JSON.stringify(brand));`],
  { env: { PATH: process.env.PATH, ...env } }).toString());

test('defaults are neutral', () => {
  const brand = load({});
  assert.equal(brand.product, 'Envision'); assert.equal(brand.org, ''); assert.equal(brand.owner, 'Envision');
  assert.equal(brand.logo, '/assets/envision-logo.png'); assert.equal(brand.sync, 'the cloud');
  assert.equal(brand.copyright, ''); assert.equal(brand.epqTools, false);
  assert.equal(brand.watermark, 'ENVISION-SHARED-({DATETIME})-{ROLE}');
  assert.doesNotMatch(JSON.stringify(brand), /CDE/);
});

test('a deployment can restore its own organisation branding', () => {
  const brand = load({ NEXT_PUBLIC_ENVISION_ORG_NAME: 'Acme Research', NEXT_PUBLIC_ENVISION_TAGLINE: 'Asking better questions',
    NEXT_PUBLIC_ENVISION_LOGO_PATH: '/assets/acme.png', NEXT_PUBLIC_ENVISION_SYNC_NAME: 'AcmeSync', NEXT_PUBLIC_ENVISION_EPQ_TOOLS: 'true' });
  assert.equal(brand.owner, 'Acme Research'); assert.equal(brand.logo, '/assets/acme.png');
  assert.equal(brand.logoAlt, 'Acme Research — Asking better questions');
  assert.equal(brand.inviteFooter, 'Acme Research · Asking better questions.');
  assert.equal(brand.decisionFooter, 'Acme Research · Envision'); assert.equal(brand.heading, 'Acme Research | Envision');
  assert.equal(brand.copyright, '© {year} Acme Research. All rights reserved.');
  assert.equal(brand.sync, 'AcmeSync'); assert.equal(brand.watermark, 'ACMESYNC-SHARED-({DATETIME})-{ROLE}'); assert.equal(brand.epqTools, true);
});

test('unsafe values fall back to defaults', () => {
  const brand = load({ NEXT_PUBLIC_ENVISION_LOGO_PATH: 'javascript:alert(1)', NEXT_PUBLIC_ENVISION_ORG_NAME: '<script>' });
  assert.equal(brand.logo, '/assets/envision-logo.png'); assert.equal(brand.org, '');
  assert.equal(load({ NEXT_PUBLIC_ENVISION_LOGO_PATH: '//evil.example/x.png' }).logo, '/assets/envision-logo.png');
});
