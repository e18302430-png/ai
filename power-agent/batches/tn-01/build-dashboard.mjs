// Builds dashboard.html: one organized page for the batch (Arabic UI, English emails).
// Usage: node build-dashboard.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const leads = JSON.parse(fs.readFileSync(path.join(here, "leads.json"), "utf8")).sort((a, b) => b.score - a.score);
const shots = Object.fromEntries(leads.map((l) => {
  const f = path.join(here, "shots", `${l.id}.jpg`);
  return [l.id, fs.existsSync(f) ? `data:image/jpeg;base64,${fs.readFileSync(f).toString("base64")}` : ""];
}));
const data = leads.map((l) => ({ ...l, shot: shots[l.id] }));
const json = JSON.stringify(data).replace(/</g, "\\u003c");

const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>POWER: دفعة تينيسي 1</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;800&family=Overpass:wght@400;700;800&display=swap" rel="stylesheet">
<style>
/* VOICE: a calm operator's work board; plain Arabic, no hype.
   IDEA: a survey map legend: each business is a charted site with a route to contact.
   PICTURE: the concept homepage thumbnail beside each lead, with its opportunity meter.
   COLOUR and TYPE: sea #bfe3ee, land #fbfbf2, contour brown #a8551b, ink #13242e, route magenta #d6127e; Tajawal + Overpass.
   LAYOUT: settings strip, summary figures, then one ruled card per lead ranked by opportunity. */
:root{color-scheme:light dark;--bg:light-dark(#fbfbf2,#0d1c24);--sea:light-dark(#bfe3ee,#12303b);--ink:light-dark(#13242e,#e8f0ee);
--soft:light-dark(#4a5a62,#a9bcc1);--brown:light-dark(#a8551b,#d98a4f);--mag:light-dark(#d6127e,#ff4fa8);--card:light-dark(#fff,#132a35);--line:light-dark(#dfe0d2,#24414d)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 Tajawal,system-ui,sans-serif;overflow-x:clip}
.band{padding:clamp(22px,3.5vw,48px) max(5vw,16px)}.wrap{max-width:1240px;margin:0 auto}
h1{font-size:clamp(30px,4vw,46px);line-height:1.1;margin:0;font-weight:800;text-wrap:balance}
h2{font-size:24px;line-height:1.2;margin:0;font-weight:800}
.en{font-family:Overpass,system-ui,sans-serif;direction:ltr;text-align:left;unicode-bidi:isolate}
header{background:var(--sea)}
.sub{color:var(--soft);font-size:18px;margin-top:10px;max-width:70ch}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:12px;margin-top:22px}
.stat{background:var(--card);border-radius:12px;padding:14px 16px}.stat b{display:block;font:800 30px Overpass,sans-serif}
.stat span{color:var(--soft);font-size:14px}
.set{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px;margin-top:20px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px}
.set p{grid-column:1/-1;margin:0;color:var(--soft);font-size:14px}
label{display:grid;gap:4px;font-weight:500;font-size:14px}
input,select{font:16px Overpass,Tajawal,sans-serif;min-height:44px;padding:8px 12px;border:1.5px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink);width:100%}
.bar{display:flex;gap:8px;flex-wrap:wrap;margin:22px 0 4px}
.tab{min-height:44px;padding:0 18px;border-radius:999px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);font:700 15px Tajawal,sans-serif;cursor:pointer}
.tab[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible,a:focus-visible{outline:3px solid var(--mag);outline-offset:2px}
.lead{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:clamp(16px,2.4vw,26px);margin-top:16px}
@media(min-width:960px){.lead{grid-template-columns:minmax(0,5fr) minmax(0,6fr)}}
.top{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.rank{font:800 15px Overpass,sans-serif;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:var(--ink);color:var(--bg);flex:none}
.tag{font-size:13px;font-weight:700;border-radius:6px;padding:2px 10px;background:var(--sea)}
.meter{display:flex;align-items:center;gap:10px;margin:12px 0}.meter i{flex:1;height:10px;border-radius:5px;background:color-mix(in srgb,var(--ink) 12%,transparent);overflow:hidden;direction:ltr}
.meter i s{display:block;height:100%;background:var(--mag)}.meter b{font:800 20px Overpass,sans-serif;white-space:nowrap}
.shot{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;object-position:top;border-radius:10px;border:1px solid var(--line);margin-top:12px}
.meta{font-size:15px;margin-top:8px;display:grid;gap:4px}.meta a{color:var(--brown)}
.probs{margin:12px 0 0;padding:0;list-style:none;display:grid;gap:10px}
.probs li{border-inline-start:3px solid var(--brown);padding-inline-start:12px}
.probs .en b{display:block}.probs .en span{color:var(--soft);font-size:14px;display:block}
.sev-high{border-color:var(--mag)!important}
.mail{background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:16px}
.mail .subj{font-weight:700;font-size:16px;margin-bottom:10px}
.mail pre{white-space:pre-wrap;font:15px/1.6 Overpass,system-ui,sans-serif;margin:0;overflow-wrap:anywhere}
.acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}
.btn{min-height:44px;padding:0 16px;border-radius:10px;border:0;background:var(--ink);color:var(--bg);font:700 15px Tajawal,sans-serif;cursor:pointer}
.btn.alt{background:transparent;color:var(--ink);border:1.5px solid var(--line)}
.btn.done{background:var(--mag);color:#fff}
.to{font-size:15px;margin-bottom:10px}.to .en{display:inline}
.warn{background:color-mix(in srgb,var(--mag) 10%,var(--card));border-radius:10px;padding:10px 12px;font-size:14px}
details{margin-top:12px}summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center}
.steps{margin:0;padding-inline-start:22px}.steps li{margin-bottom:8px}
footer{color:var(--soft);font-size:14px}
</style>
</head>
<body>
<header class="band"><div class="wrap">
  <h1>10 عملاء جاهزون في تينيسي: 5 عيادات أسنان و5 مكاتب محاماة</h1>
  <p class="sub">دخلت موقع كل شركة وحللته بنفسي، وصممت لكل واحدة صفحة رئيسية جديدة، وكتبت لها رسالة جاهزة. الترتيب من الأقوى فرصة للأضعف. كل مشكلة مكتوبة هنا شفتها فعلاً في موقعهم.</p>
  <div class="stats" id="stats"></div>
  <div class="set">
    <p>اكتب بياناتك مرة واحدة، وستظهر تلقائياً في توقيع كل الرسائل. العنوان البريدي مطلوب قانوناً في أمريكا.</p>
    <label>اسمك (بالإنجليزي)<input id="s-name" class="en" placeholder="Ahmed Hassan"></label>
    <label>المسمى<input id="s-title" class="en" placeholder="Founder"></label>
    <label>عنوانك البريدي<input id="s-addr" class="en" placeholder="Street, City, State ZIP"></label>
    <label>رابط استضافة النسخ<input id="s-base" class="en" placeholder="https://e18302430-png.github.io/ai/power-agent/batches/tn-01/sites"></label>
  </div>
  <div class="bar" role="group" aria-label="تصفية">
    <button class="tab" data-f="all" aria-pressed="true">الكل</button>
    <button class="tab" data-f="dental" aria-pressed="false">عيادات أسنان</button>
    <button class="tab" data-f="law" aria-pressed="false">مكاتب محاماة</button>
    <button class="tab" data-f="todo" aria-pressed="false">لم تُرسل بعد</button>
  </div>
</div></header>

<main class="band" style="padding-top:8px"><div class="wrap" id="list"></div></main>

<section class="band"><div class="wrap">
  <h2>خطوات الإرسال</h2>
  <ol class="steps" style="margin-top:12px">
    <li>اكتب اسمك وعنوانك البريدي في الخانات بالأعلى.</li>
    <li>روابط النسخ تعمل الآن على GitHub Pages ومضافة لكل رسالة تلقائياً.</li>
    <li>اضغط «نسخ الرسالة» والصقها في إيميلك. للشركات التي ليس لها إيميل عام، أرسلها عبر فورم «Contact» في موقعهم.</li>
    <li>اضغط «تم الإرسال» حتى تعرف من أرسلت له. بعد 4 أيام، أرسل رسالة المتابعة لمن لم يرد.</li>
    <li>أرسل 3 إلى 5 رسائل يومياً في البداية، لا الكل مرة واحدة، حتى لا يُعلّم إيميلك كـ spam.</li>
  </ol>
</div></section>
<footer class="band"><div class="wrap">البيانات من مواقع الشركات نفسها، فحصتها في 5 ديسمبر 2026. صور النسخ أعلاه تصورات مقترحة من POWER وليست مواقعهم الحالية.</div></footer>

<script>
{
const L=${json};
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{return JSON.parse(localStorage.getItem('pw1-'+k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem('pw1-'+k,JSON.stringify(v))}catch(e){}}};
const S=store.get('settings',{name:'',title:'Founder',addr:'',base:''});
const sent=store.get('sent',{});
let filter='all';
const fields={name:'s-name',title:'s-title',addr:'s-addr',base:'s-base'};
for(const[k,id]of Object.entries(fields)){$(id).value=S[k]||'';$(id).addEventListener('input',e=>{S[k]=e.target.value;store.set('settings',S);render()})}
const DEF='https://e18302430-png.github.io/ai/power-agent/batches/tn-01/sites';
const link=l=>(S.base||DEF).replace(/\\/$/,'')+'/'+l.id+'/';
const sig=l=>'\\n\\nBest,\\n'+(S.name||'[Your name]')+'\\n'+(S.title||'Founder')+', POWER\\n\\n—\\nPOWER · '+(S.addr||'[Your postal address]')+'\\nYou are receiving this one-time note because '+l.name+"'s contact details are public on its website. Reply \\"unsubscribe\\" and we won't contact you again.";
const body=l=>l.body.replaceAll('{{PREVIEW_LINK}}',link(l))+sig(l);
const follow=l=>l.followUp.replaceAll('{{PREVIEW_LINK}}',link(l))+sig(l);
function stats(){const withEmail=L.filter(l=>l.email).length,done=Object.values(sent).filter(Boolean).length;
 $('stats').innerHTML=[['10','عملاء محللون'],[withEmail,'لهم إيميل عام'],[10-withEmail,'التواصل عبر الفورم'],[done,'أُرسلت حتى الآن']].map(([n,t])=>'<div class="stat"><b>'+n+'</b><span>'+t+'</span></div>').join('')}
function render(){
 stats();
 const rows=L.filter(l=>filter==='all'||(filter==='todo'?!sent[l.id]:l.industry===filter));
 $('list').innerHTML=rows.map(l=>{const i=L.indexOf(l)+1;return '<article class="lead" id="'+esc(l.id)+'">'+
  '<div><div class="top"><span class="rank">'+i+'</span><h2 class="en" style="text-align:start">'+esc(l.name)+'</h2></div>'+
  '<div class="top" style="margin-top:6px"><span class="tag">'+(l.industry==='dental'?'عيادة أسنان':'مكتب محاماة')+'</span><span class="en">'+esc(l.city)+', TN</span></div>'+
  '<div class="meter"><span>الفرصة</span><i><s style="width:'+l.score+'%"></s></i><b>'+l.score+'/100</b></div>'+
  '<div class="meta"><div>الموقع الحالي: <a class="en" href="'+esc(l.website)+'">'+esc(l.website.replace(/^https?:\\/\\//,'').replace(/\\/$/,''))+'</a></div>'+
  '<div>الهاتف: <span class="en">'+esc(l.phone)+'</span></div></div>'+
  (l.shot?'<img class="shot" alt="النسخة المقترحة من POWER لـ '+esc(l.short)+'" src="'+l.shot+'">':'')+
  '<div style="font-size:14px;color:var(--soft);margin-top:6px">ملف النسخة الكاملة: <span class="en">sites/'+esc(l.id)+'/index.html</span></div>'+
  '<h2 style="font-size:18px;margin-top:16px">المشاكل التي وجدتها</h2><ul class="probs">'+l.problems.map(p=>'<li class="'+(p.severity==='high'?'sev-high':'')+'"><div class="en"><b>'+esc(p.issue)+'</b><span>'+esc(p.evidence)+'</span><span>'+esc(p.impact)+'</span></div></li>').join('')+'</ul></div>'+
  '<div><div class="to">'+(l.email?'إلى: <span class="en">'+esc(l.email)+'</span>':'<div class="warn">'+'<b>لا يوجد إيميل عام.</b> استخدم فورم الموقع أو الهاتف:<div class="en" style="margin-top:4px">'+esc(l.contactRoute)+'</div></div>')+'</div>'+
  '<div class="mail en"><div class="subj">Subject: '+esc(l.subject)+'</div><pre>'+esc(body(l))+'</pre></div>'+
  '<div class="acts"><button class="btn" data-copy="subj" data-id="'+esc(l.id)+'">نسخ العنوان</button><button class="btn" data-copy="body" data-id="'+esc(l.id)+'">نسخ الرسالة</button>'+
  (l.email?'<button class="btn alt" data-copy="to" data-id="'+esc(l.id)+'">نسخ الإيميل</button>':'')+
  '<button class="btn '+(sent[l.id]?'done':'alt')+'" data-sent="'+esc(l.id)+'">'+(sent[l.id]?'✓ تم الإرسال':'تم الإرسال؟')+'</button></div>'+
  '<details><summary>رسالة المتابعة (بعد 4 أيام)</summary><div class="mail en"><div class="subj">Subject: Re: '+esc(l.subject)+'</div><pre>'+esc(follow(l))+'</pre></div>'+
  '<div class="acts"><button class="btn alt" data-copy="follow" data-id="'+esc(l.id)+'">نسخ المتابعة</button></div></details></div></article>'}).join('')||'<p>لا يوجد عملاء في هذا التصنيف.</p>';
}
document.querySelector('.bar').addEventListener('click',e=>{const b=e.target.closest('.tab');if(!b)return;filter=b.dataset.f;document.querySelectorAll('.tab').forEach(t=>t.setAttribute('aria-pressed',t===b));render()});
$('list').addEventListener('click',async e=>{
 const s=e.target.closest('[data-sent]');if(s){sent[s.dataset.sent]=!sent[s.dataset.sent];store.set('sent',sent);render();return}
 const c=e.target.closest('[data-copy]');if(!c)return;const l=L.find(x=>x.id===c.dataset.id);
 const t={subj:l.subject,body:body(l),to:l.email,follow:follow(l)}[c.dataset.copy];
 const old=c.textContent;try{await navigator.clipboard.writeText(t);c.textContent='✓ تم النسخ'}catch(err){c.textContent='النسخ غير متاح هنا'}setTimeout(()=>{c.textContent=old},1500)});
render();
}
</script>
</body>
</html>`;
fs.writeFileSync(path.join(here, "dashboard.html"), html);
console.log("dashboard.html", Math.round(html.length / 1024) + " KB");
