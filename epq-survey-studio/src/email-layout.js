import {escapeReview as escape} from './questionnaire-review-tools.js';
import { brand as siteBrand } from './brand.js';

// Table layout and inline styles work in email clients as well as the dashboard preview.
export function emailLayout({origin,title,preheader,brand,product,identity,body,footer,copyright,disclaimer,palette}) {
  const {accent,canvas,card,ink}=palette;
  const logo=escape(new URL(siteBrand.logo,origin).href);
  const lines=value=>escape(value??'').replaceAll('\n','<br>');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src ${escape(origin)}"><title>${escape(title)}</title></head>
<body style="margin:0;padding:0;background:${canvas};color:${ink};font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${canvas}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;border:1px solid #dfe6e1;border-radius:12px;border-spacing:0">
<tr><td data-email-logo-container bgcolor="#ffffff" style="background-color:#ffffff;padding:28px 30px 22px;border-top:4px solid ${accent};border-bottom:1px solid #e4e9e6;border-radius:12px 12px 0 0">
<img src="${logo}" alt="${escape(brand)}" width="500" height="40" style="display:block;width:100%;max-width:500px;height:auto;border:0;background-color:#ffffff">
<p style="font-size:12px;line-height:1.6;color:#59645e;margin:18px 0 0">${escape(brand)}${product?' · '+escape(product):''}<br>${escape(identity)}</p></td></tr>
<tr><td style="background:${card};padding:30px">${body}</td></tr>
<tr><td style="background:${card};padding:20px 30px 26px;border-top:1px solid #e4e9e6;border-radius:0 0 12px 12px;color:${ink}">
${footer?`<p style="font-size:12px;line-height:1.7;margin:0 0 12px">${lines(footer)}</p>`:''}
${disclaimer?`<p style="font-size:11px;line-height:1.7;margin:0 0 12px;color:#59645e">${lines(disclaimer)}</p>`:''}
${copyright?`<p style="font-size:11px;line-height:1.7;margin:0;color:#59645e">${lines(copyright)}</p>`:''}
</td></tr></table></td></tr></table></body></html>`;
}
export const emailParagraph='font-size:15px;line-height:1.75;margin:0 0 20px';
export function emailButton(url,label,accent) {return `<a href="${escape(url)}" style="background:${accent};color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;display:inline-block;padding:14px 22px;border-radius:6px">${escape(label)}</a>`;}
