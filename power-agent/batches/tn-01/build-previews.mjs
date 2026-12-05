// Builds one concept homepage per lead from leads.json into sites/<id>/index.html.
// Usage: node build-previews.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const leads = JSON.parse(fs.readFileSync(path.join(here, "leads.json"), "utf8"));

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const tel = (p) => "+1" + p.replace(/\D/g, "").slice(-10);

const ICONS = {
  dental: [
    '<path d="M12 3c-2.5 0-4 1.2-6 1.2S2 3 2 7c0 3 1.2 5 2 8 .7 2.7 1.3 6 3 6s1.7-4 3-6c.6-.9 1.4-.9 2 0 1.3 2 1.3 6 3 6s2.3-3.3 3-6c.8-3 2-5 2-8 0-4-2-2.8-4-2.8S14.5 3 12 3z"/>',
    '<path d="M4 12h16M12 4v16"/><circle cx="12" cy="12" r="9"/>',
    '<path d="M5 13l4 4L19 7"/>',
    '<path d="M12 2l2.4 6.9H22l-6 4.4 2.3 7.1L12 16l-6.3 4.4L8 13.3 2 8.9h7.6z"/>',
  ],
  law: [
    '<path d="M12 3v18M5 21h14M4 7h16M7 7l-3 7h6zM17 7l-3 7h6z"/>',
    '<path d="M4 20h16M6 20V9M10 20V9M14 20V9M18 20V9M3 9l9-6 9 6z"/>',
    '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
    '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/>',
  ],
};

function heroArt(l) {
  const p = l.colors.primary, a = l.colors.accent;
  if (l.industry === "dental") {
    return `<svg viewBox="0 0 520 440" role="img" aria-label="Illustration of a healthy tooth and an appointment card">
  <defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e8f1f4"/></linearGradient>
  <radialGradient id="g2" cx=".3" cy=".25" r=".9"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dfeaee"/></radialGradient></defs>
  <circle cx="260" cy="220" r="190" fill="${a}" opacity=".14"/><circle cx="260" cy="220" r="140" fill="${p}" opacity=".10"/>
  <ellipse cx="250" cy="392" rx="120" ry="14" fill="${p}" opacity=".18"/>
  <path d="M250 70c-38 0-58 18-88 18s-60-18-60 42c0 45 18 75 30 120 11 41 20 92 46 92s26-60 46-90c9-14 21-14 30 0 20 30 20 90 46 90s35-51 46-92c12-45 30-75 30-120 0-60-30-42-60-42S288 70 250 70z" fill="url(#g2)" stroke="${p}" stroke-width="4"/>
  <path d="M150 110c18-14 44-8 58 0" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".9"/>
  <g fill="${a}"><path d="M400 90l7 18 18 7-18 7-7 18-7-18-18-7 18-7z"/><path d="M110 250l5 12 12 5-12 5-5 12-5-12-12-5 12-5z" opacity=".8"/></g>
  <g transform="translate(330 250)"><rect width="170" height="120" rx="18" fill="#fff" stroke="${p}" stroke-opacity=".15"/>
  <rect x="16" y="16" width="70" height="10" rx="5" fill="${p}" opacity=".8"/><rect x="16" y="34" width="110" height="8" rx="4" fill="${p}" opacity=".25"/>
  <g font-family="inherit" font-size="13" font-weight="700"><rect x="16" y="58" width="42" height="44" rx="10" fill="${a}"/><text x="37" y="85" fill="#fff" text-anchor="middle">9:00</text>
  <rect x="64" y="58" width="42" height="44" rx="10" fill="${p}" opacity=".1"/><text x="85" y="85" fill="${p}" text-anchor="middle">10:30</text>
  <rect x="112" y="58" width="42" height="44" rx="10" fill="${p}" opacity=".1"/><text x="133" y="85" fill="${p}" text-anchor="middle">2:15</text></g></g>
</svg>`;
  }
  return `<svg viewBox="0 0 520 440" role="img" aria-label="Illustration of scales of justice and a consultation card">
  <circle cx="260" cy="220" r="190" fill="${a}" opacity=".14"/><circle cx="260" cy="220" r="140" fill="#ffffff" opacity=".06"/>
  <ellipse cx="250" cy="392" rx="130" ry="14" fill="#000" opacity=".25"/>
  <g stroke="${a}" stroke-width="6" stroke-linecap="round" fill="none">
  <path d="M250 80v300M180 380h140M120 140h260"/><path d="M120 140l-45 100h90zM380 140l-45 100h90z"/></g>
  <circle cx="250" cy="76" r="14" fill="${a}"/>
  <path d="M75 240a45 22 0 0 0 90 0zM335 240a45 22 0 0 0 90 0z" fill="${a}" opacity=".85"/>
  <g transform="translate(300 270)"><rect width="190" height="110" rx="16" fill="#fff"/>
  <rect x="18" y="18" width="90" height="10" rx="5" fill="${p}"/><rect x="18" y="38" width="140" height="8" rx="4" fill="${p}" opacity=".25"/>
  <rect x="18" y="54" width="120" height="8" rx="4" fill="${p}" opacity=".25"/>
  <rect x="18" y="74" width="100" height="22" rx="11" fill="${a}"/><text x="68" y="89" font-size="11" font-weight="700" fill="#fff" text-anchor="middle" font-family="inherit">Confidential</text></g>
</svg>`;
}

function page(l) {
  const dental = l.industry === "dental";
  const p = l.colors.primary, a = l.colors.accent;
  const cta = dental ? "Request an appointment" : "Request a confidential consultation";
  const fonts = dental
    ? { link: "family=Plus+Jakarta+Sans:wght@400;600;800", head: "'Plus Jakarta Sans'", body: "'Plus Jakarta Sans'" }
    : { link: "family=Libre+Caslon+Text:wght@400;700&family=Inter:wght@400;600", head: "'Libre Caslon Text'", body: "Inter" };
  const icons = ICONS[l.industry];
  const services = l.services.map((s, i) => `<li class="svc"><svg viewBox="0 0 24 24" aria-hidden="true">${icons[i % icons.length]}</svg><span>${esc(s)}</span></li>`).join("");
  const facts = l.facts.map((f) => `<li>${esc(f)}</li>`).join("");
  const people = l.people.map((n) => `<li><span class="av" aria-hidden="true">${esc(n.replace(/^Dr\.\s*/, "").split(/\s+/).map((w) => w[0]).slice(0, 2).join(""))}</span>${esc(n)}</li>`).join("");
  const steps = dental
    ? [["Pick a time", "Choose a day and time that works and tell us what you need."], ["We confirm", "Our front desk confirms your visit and answers insurance questions."], ["Visit", "Come in, meet the team, and leave with a clear plan."]]
    : [["Tell us briefly", "Share the basics in a confidential form. It takes about a minute."], ["We call you", "An attorney reviews it and contacts you to schedule a consultation."], ["Make a plan", "You leave the consultation knowing your options and next steps."]];
  const faq = dental
    ? [["How do I book my first visit?", `Use the appointment form on this page or call ${l.phone}. Our team will confirm a time with you.`], ["Do you see children?", l.services.some((s) => /pediatric|kids|family/i.test(s)) || /family/i.test(l.name) ? "Yes. We care for patients of all ages." : "Call our office and we'll tell you how we can help your family."], ["What if I don't have insurance?", l.services.some((s) => /savings|financ|payment/i.test(s)) ? "Ask about our savings and payment options, designed for patients without insurance." : "Call us and we'll walk you through payment options before any treatment."], ["What should I bring?", "A photo ID, your insurance card if you have one, and a list of any medications you take."]]
    : [["Is my consultation confidential?", "Yes. What you share with the firm in a consultation request is treated confidentially."], ["What should I prepare?", "A short summary of your situation, key dates, and any court papers you've received."], ["How quickly will someone respond?", `We aim to respond promptly during business hours. For anything urgent, call ${l.phone}.`], ["Which areas do you serve?", `Clients in ${l.city} and the surrounding area.`]];
  const faqHtml = faq.map(([q, ans]) => `<details><summary>${esc(q)}</summary><p>${esc(ans)}</p></details>`).join("");
  const fixes = l.problems.map((x) => `<li><b>${esc(x.issue)}</b><span>Before: ${esc(x.evidence)}</span><span>Why it matters: ${esc(x.impact)}</span></li>`).join("");
  const options = l.services.map((s) => `<option>${esc(s)}</option>`).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${esc(l.short)}: Concept Homepage</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?${fonts.link}&display=swap" rel="stylesheet">
<style>
:root{--p:${p};--a:${a};--ink:#15202b;--soft:#5b6670;--bg:#fbfaf7;--card:#fff;--line:#e7e3da}
*{box-sizing:border-box;min-width:0}html{scroll-behavior:smooth;scroll-padding-top:120px}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 ${fonts.body},system-ui,sans-serif;overflow-x:clip}
h1,h2,h3{font-family:${fonts.head},Georgia,serif;line-height:1.08;margin:0;text-wrap:balance}
h1{font-size:clamp(36px,5vw,58px)}h2{font-size:clamp(28px,3.4vw,42px)}h3{font-size:20px}
a{color:inherit}p{margin:0}.wrap{max-width:1180px;margin:0 auto;padding:0 max(5vw,18px)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 24px;border-radius:999px;font-weight:700;text-decoration:none;border:2px solid transparent;cursor:pointer;font-size:16px;font-family:inherit}
.btn.main{background:var(--a);color:#fff}.btn.ghost{border-color:currentColor}
.btn:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible,.slot:focus-visible{outline:3px solid var(--a);outline-offset:3px}
#pw{background:#13242e;color:#fff;font:14px/1.4 system-ui,sans-serif}
#pw .wrap{display:flex;gap:10px 16px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding-block:8px}
#pw button{background:#d6127e;color:#fff;border:0;border-radius:8px;padding:8px 14px;font:700 14px system-ui,sans-serif;cursor:pointer;min-height:40px}
header.top{position:sticky;top:0;z-index:20;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
header.top .wrap{display:flex;align-items:center;gap:18px;padding-block:12px;flex-wrap:wrap}
.brand{font-family:${fonts.head},serif;font-weight:800;font-size:21px;text-decoration:none;color:var(--p);margin-right:auto}
.nav{display:flex;gap:20px;font-weight:600;font-size:15px}.nav a{text-decoration:none;padding:8px 0}.nav a:hover{color:var(--a)}
.call{font-weight:700;text-decoration:none;color:var(--p);white-space:nowrap}
.hero{background:${dental ? `linear-gradient(160deg,#fff 0%,color-mix(in srgb,var(--p) 8%,#fff) 100%)` : "var(--p)"};color:${dental ? "var(--ink)" : "#fff"};padding:clamp(40px,6vw,90px) 0}
.hero .wrap{display:grid;grid-template-columns:minmax(0,1fr);gap:36px;align-items:center}
@media(min-width:900px){.hero .wrap{grid-template-columns:minmax(0,6fr) minmax(0,5fr)}}
.hero p.sub{font-size:19px;margin:18px 0 28px;max-width:56ch;opacity:.88}
.hero .btns{display:flex;gap:12px;flex-wrap:wrap}.hero svg{width:100%;height:auto;display:block}
.chips{display:flex;flex-wrap:wrap;gap:10px;margin:26px 0 0;padding:0;list-style:none}
.chips li{background:${dental ? "#fff" : "rgba(255,255,255,.1)"};border:1px solid ${dental ? "var(--line)" : "rgba(255,255,255,.2)"};border-radius:999px;padding:8px 14px;font-size:14px;font-weight:600}
section{padding:clamp(48px,7vw,96px) 0}.lead{color:var(--soft);font-size:18px;max-width:62ch;margin-top:12px}
.svcs{list-style:none;padding:0;margin:36px 0 0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:14px}
.svc{display:flex;gap:14px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;font-weight:600}
.svc svg{flex:none;width:40px;height:40px;padding:8px;border-radius:12px;background:color-mix(in srgb,var(--a) 14%,#fff);fill:none;stroke:var(--p);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.book{background:color-mix(in srgb,var(--p) 6%,#fff)}
.book .wrap{display:grid;grid-template-columns:minmax(0,1fr);gap:32px}@media(min-width:900px){.book .wrap{grid-template-columns:minmax(0,4fr) minmax(0,6fr)}}
form.bk{background:#fff;border-radius:20px;padding:clamp(20px,3vw,32px);box-shadow:0 20px 50px -30px rgba(0,0,0,.35);display:grid;gap:14px}
.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:14px}
label{display:grid;gap:6px;font-weight:600;font-size:14px}
input,select,textarea{font:16px ${fonts.body},sans-serif;min-height:48px;padding:10px 14px;border:1.5px solid var(--line);border-radius:12px;background:#fff;color:var(--ink);width:100%}
textarea{min-height:90px;resize:vertical}
.days,.slots{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px}
.slot{flex:none;min-height:44px;min-width:64px;padding:6px 12px;border-radius:12px;border:1.5px solid var(--line);background:#fff;font:600 14px ${fonts.body},sans-serif;cursor:pointer;color:var(--ink)}
.slot[aria-pressed=true]{background:var(--p);border-color:var(--p);color:#fff}
.ok{display:none;background:color-mix(in srgb,var(--a) 14%,#fff);border-radius:12px;padding:14px 16px;font-weight:600}
.about .wrap{display:grid;grid-template-columns:minmax(0,1fr);gap:32px}@media(min-width:900px){.about .wrap{grid-template-columns:1fr 1fr}}
.facts{margin:20px 0 0;padding-left:20px;color:var(--soft)}.facts li{margin-bottom:8px}
.team{list-style:none;padding:0;margin:0;display:grid;gap:12px}
.team li{display:flex;align-items:center;gap:14px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px 16px;font-weight:600}
.av{width:44px;height:44px;border-radius:50%;background:var(--p);color:#fff;display:grid;place-items:center;font-size:15px;flex:none}
.steps{list-style:none;padding:0;margin:36px 0 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:18px;counter-reset:s}
.steps li{background:#fff;border:1px solid var(--line);border-radius:18px;padding:24px;counter-increment:s}
.steps li::before{content:counter(s);display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:var(--a);color:#fff;font-weight:800;margin-bottom:14px}
.steps p{color:var(--soft);margin-top:8px}
details{border-bottom:1px solid var(--line)}summary{cursor:pointer;list-style:none;display:flex;align-items:center;min-height:56px;font-weight:700;font-size:18px}
summary::after{content:"+";margin-left:auto;font-size:26px;color:var(--a)}details[open] summary::after{content:"–"}details p{color:var(--soft);padding:0 0 18px}
.contact{background:var(--p);color:#fff}.contact .wrap{display:grid;grid-template-columns:minmax(0,1fr);gap:24px}
@media(min-width:800px){.contact .wrap{grid-template-columns:repeat(3,minmax(0,1fr))}}
.contact h3{color:var(--a);margin-bottom:6px;font-size:17px}.contact a{text-decoration:none}
footer{background:#0f171e;color:#c9d1d6;font-size:14px;padding:26px 0 90px}
.mbar{position:fixed;left:0;right:0;bottom:0;z-index:30;display:flex;gap:8px;padding:10px;background:#fff;border-top:1px solid var(--line)}
.mbar a{flex:1}@media(min-width:760px){.mbar{display:none}footer{padding-bottom:26px}}
@media(max-width:760px){.nav,header.top .btn.main{display:none}}
.rv{opacity:0;transform:translateY(16px);transition:opacity .6s,transform .6s}.rv.in{opacity:1;transform:none}
@media(prefers-reduced-motion:reduce){.rv{opacity:1;transform:none;transition:none}html{scroll-behavior:auto}}
#pwp{position:fixed;inset:0 0 0 auto;width:min(440px,100%);z-index:50;background:#fff;color:#13242e;overflow:auto;padding:28px 24px;box-shadow:-10px 0 40px rgba(0,0,0,.25);font:15px/1.5 system-ui,sans-serif}
#pwp h2{font:800 22px system-ui,sans-serif;margin:0 0 16px}#pwp ol{padding-left:20px}#pwp li{margin-bottom:14px}#pwp li span{display:block;color:#4a5a62;font-size:14px}
#pwp .x{position:absolute;top:8px;right:10px;font-size:30px;background:none;border:0;cursor:pointer;min-width:44px;min-height:44px}
</style>
</head>
<body>
<div id="pw" role="note"><div class="wrap"><span>Concept redesign prepared by <b>POWER</b> for ${esc(l.name)}. Private preview, not the live website.</span><button type="button" id="pwo">What we fixed (${l.problems.length})</button></div></div>
<aside id="pwp" hidden aria-label="What this concept fixes"><button type="button" class="x" id="pwc" aria-label="Close">×</button><h2>What this concept fixes</h2><ol>${fixes}</ol></aside>

<header class="top"><div class="wrap">
  <a class="brand" href="#top">${esc(l.short)}</a>
  <nav class="nav" aria-label="Main"><a href="#services">${dental ? "Services" : "Practice areas"}</a><a href="#about">About</a><a href="#how">How it works</a><a href="#faq">FAQ</a><a href="#contact">Contact</a></nav>
  <a class="call" href="tel:${tel(l.phone)}">${esc(l.phone)}</a>
  <a class="btn main" href="#book">${dental ? "Book a visit" : "Free consultation"}</a>
</div></header>

<main id="top">
<section class="hero"><div class="wrap">
  <div>
    <h1>${esc(l.headline)}</h1>
    <p class="sub">${esc(l.sub)}</p>
    <div class="btns"><a class="btn main" href="#book">${cta}</a><a class="btn ghost" href="tel:${tel(l.phone)}">Call ${esc(l.phone)}</a></div>
    <ul class="chips">${l.facts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
  </div>
  <div>${heroArt(l)}</div>
</div></section>

<section id="services"><div class="wrap rv">
  <h2>${dental ? "Care for every smile in the family" : "How we can help"}</h2>
  <p class="lead">${dental ? `Everything ${esc(l.short)} offers, in one place.` : `${esc(l.short)} handles these matters for clients in ${esc(l.city)}.`}</p>
  <ul class="svcs">${services}</ul>
</div></section>

<section class="book" id="book"><div class="wrap">
  <div class="rv">
    <h2>${dental ? "Request your visit in 60 seconds" : "Confidential consultation request"}</h2>
    <p class="lead">${dental ? "Pick a day and time that suits you. Our team will confirm by phone or text." : "Share the basics. An attorney will review it and reach out to schedule a consultation."}</p>
  </div>
  <form class="bk" id="bk" novalidate>
    ${dental ? `<div><div style="font-weight:600;font-size:14px;margin-bottom:6px">Preferred day</div><div class="days" id="days"></div></div>
    <div><div style="font-weight:600;font-size:14px;margin-bottom:6px">Preferred time</div><div class="slots" id="slots"></div></div>` : ""}
    <div class="row"><label>Full name<input id="bn" autocomplete="name" required></label><label>Phone<input id="bp" type="tel" autocomplete="tel" required></label></div>
    <div class="row"><label>Email<input id="be" type="email" autocomplete="email"></label><label>${dental ? "Reason for visit" : "Type of matter"}<select id="bs">${options}<option>Something else</option></select></label></div>
    <label>${dental ? "Anything we should know?" : "Briefly, what's happening?"}<textarea id="bm"></textarea></label>
    <button class="btn main" type="submit">${cta}</button>
    <div class="ok" id="ok" role="status"></div>
  </form>
</div></section>

<section class="about" id="about"><div class="wrap">
  <div class="rv"><h2>${dental ? "Meet your care team" : "Meet the attorneys"}</h2><ul class="facts">${facts}</ul></div>
  <ul class="team rv">${people}</ul>
</div></section>

<section id="how" style="background:#fff"><div class="wrap rv">
  <h2>How it works</h2>
  <ol class="steps">${steps.map(([t, d]) => `<li><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join("")}</ol>
</div></section>

<section id="faq"><div class="wrap rv" style="max-width:860px">
  <h2>Common questions</h2><div style="margin-top:22px">${faqHtml}</div>
</div></section>

<section class="contact" id="contact"><div class="wrap">
  <div><h3>Visit</h3><p>${esc(l.address)}</p></div>
  <div><h3>Call</h3><p><a href="tel:${tel(l.phone)}">${esc(l.phone)}</a>${l.email ? `<br><a href="mailto:${esc(l.email)}">${esc(l.email)}</a>` : ""}</p></div>
  <div><h3>Hours</h3><p>${esc(l.hours || "Call for current office hours")}</p></div>
</div></section>
</main>
<footer><div class="wrap">© ${new Date().getFullYear()} ${esc(l.name)} · Concept homepage by POWER</div></footer>
<div class="mbar"><a class="btn ghost" style="color:var(--p)" href="tel:${tel(l.phone)}">Call</a><a class="btn main" href="#book">${dental ? "Book" : "Consult"}</a></div>

<script>
{
const $=id=>document.getElementById(id);
$('pwo').onclick=()=>{$('pwp').hidden=false};$('pwc').onclick=()=>{$('pwp').hidden=true};
const days=$('days'),slots=$('slots');let day='',time='';
if(days){const d=new Date();let n=0;while(n<8){d.setDate(d.getDate()+1);const w=d.getDay();if(w===0||w===6)continue;n++;
  const b=document.createElement('button');b.type='button';b.className='slot';b.setAttribute('aria-pressed','false');
  b.textContent=d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});days.appendChild(b)}
 ['8:00 AM','9:30 AM','11:00 AM','1:30 PM','3:00 PM','4:15 PM'].forEach(t=>{const b=document.createElement('button');b.type='button';b.className='slot';b.setAttribute('aria-pressed','false');b.textContent=t;slots.appendChild(b)});
 const pick=(box,set)=>box.addEventListener('click',e=>{const b=e.target.closest('.slot');if(!b)return;box.querySelectorAll('.slot').forEach(x=>x.setAttribute('aria-pressed','false'));b.setAttribute('aria-pressed','true');set(b.textContent)});
 pick(days,v=>day=v);pick(slots,v=>time=v)}
$('bk').addEventListener('submit',e=>{e.preventDefault();const ok=$('ok');ok.style.display='block';
 if(!$('bn').value.trim()||$('bp').value.replace(/\\D/g,'').length<10){ok.textContent='Please add your name and a phone number we can reach you on.';return}
 ok.textContent='Thank you, '+$('bn').value.trim().split(' ')[0]+'. '+(day?('We have your request for '+day+(time?' at '+time:'')+'. '):'')+'We will be in touch shortly. (Concept demo: nothing was sent.)'});
const io=new IntersectionObserver(es=>es.forEach(x=>{if(x.isIntersecting){x.target.classList.add('in');io.unobserve(x.target)}}),{threshold:.12});
document.querySelectorAll('.rv').forEach(el=>io.observe(el));
}
</script>
</body>
</html>`;
}

for (const l of leads) {
  const dir = path.join(here, "sites", l.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), page(l));
  console.log("built", l.id);
}
