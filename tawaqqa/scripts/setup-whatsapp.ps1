# ============================================================
#  توقّع — ربط الواتساب (WAHA على Railway + المفاتيح في فيرسل)
#  شغّله من PowerShell بالأمر:
#  irm https://raw.githubusercontent.com/e18302430-png/ai/main/tawaqqa/scripts/setup-whatsapp.ps1 | iex
# ============================================================
$ErrorActionPreference = "Continue"
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$SITE = "https://tawaqqa.gaddedhaeg.com"
$HOOK = "$SITE/api/whatsapp/waha/webhook"

function Step($n, $text) { Write-Host ""; Write-Host "==================== الخطوة $n ====================" -ForegroundColor Cyan; Write-Host $text -ForegroundColor White }
function Ok($text) { Write-Host "  [تمام] $text" -ForegroundColor Green }
function Warn($text) { Write-Host "  [انتبه] $text" -ForegroundColor Yellow }
function Bad($text) { Write-Host "  [مشكلة] $text" -ForegroundColor Red }
function WaitEnter($text) { Write-Host ""; Read-Host "  $text — بعدها دوس Enter" | Out-Null }
function NewKey { -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 40 | ForEach-Object { [char]$_ }) }
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

Write-Host ""
Write-Host "  أهلًا! السكربت ده هيربط واتساب بتوقّع خطوة بخطوة." -ForegroundColor Magenta
Write-Host "  ما تقفلش الشباك ده لحد ما يقولك «خلصنا»." -ForegroundColor Magenta

# ---------- 1. Node ----------
Step 1 "بنتأكد إن Node متسطّب على جهازك"
if (-not (Has "npm")) {
  Warn "Node مش متسطّب. هنسطّبه دلوقتي (لو طلبت منك الصلاحية وافق)."
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  Bad "بعد ما التسطيب يخلص: اقفل PowerShell خالص، وافتحه تاني، وشغّل نفس الأمر من الأول."
  return
}
Ok "Node موجود"

# ---------- 2. Keys ----------
Step 2 "بنعمل مفاتيح جديدة"
$KEY = NewKey
$SECRET = NewKey
$keysFile = Join-Path ([Environment]::GetFolderPath("Desktop")) "tawaqqa-whatsapp-keys.txt"
"WAHA_API_KEY=$KEY`r`nWAHA_WEBHOOK_SECRET=$SECRET" | Set-Content -Path $keysFile -Encoding UTF8
Ok "اتعملوا واتحفظوا في ملف على سطح المكتب: tawaqqa-whatsapp-keys.txt (ما تبعتهوش لحد)"

# ---------- 3. Railway ----------
Step 3 "بنشغّل سيرفر الواتساب على Railway (عشان يفضل شغّال واللابتوب مقفول)"
if (-not (Has "railway")) { Write-Host "  بنسطّب أداة Railway..."; npm i -g @railway/cli | Out-Null }
if (-not (Has "railway")) { Bad "ما قدرناش نسطّب أداة Railway. اقفل PowerShell وافتحه تاني وشغّل الأمر من الأول."; return }
Write-Host "  هيفتحلك المتصفح: سجّل دخول في Railway (بحساب جيت هاب أسهل) ووافق." -ForegroundColor White
railway login
Write-Host ""
Write-Host "  بنعمل مشروع جديد اسمه tawaqqa-waha (لو سألك تختار Workspace اختار أي واحد ودوس Enter)." -ForegroundColor White
railway init --name tawaqqa-waha
Write-Host "  بنضيف سيرفر WAHA..." -ForegroundColor White
railway add --image devlikeapro/waha --service waha --variables "WAHA_API_KEY=$KEY" --variables "WHATSAPP_API_KEY=$KEY"
railway service waha
Write-Host "  بنضيف مساحة تخزين عشان الرقم ما يتفصلش كل ما السيرفر يعيد التشغيل..." -ForegroundColor White
railway volume add --mount-path /app/.sessions
Write-Host "  بنعمل رابط عام للسيرفر..." -ForegroundColor White
$domainOut = (railway domain --port 3000 2>&1 | Out-String)
Write-Host $domainOut
$m = [regex]::Match($domainOut, "https://[A-Za-z0-9.\-]+")
if ($m.Success) { $WAHA = $m.Value.TrimEnd(".") } else {
  Warn "ما قدرناش نقرا الرابط لوحدنا."
  Write-Host "  افتح railway.app ← مشروع tawaqqa-waha ← waha ← Settings ← Networking ← Generate Domain (اكتب 3000)."
  $WAHA = (Read-Host "  الصق الرابط هنا (بيبدأ بـ https://)").Trim().TrimEnd("/")
}
Ok "رابط سيرفر الواتساب: $WAHA"

# ---------- 4. Wait for WAHA ----------
Step 4 "بنستنى السيرفر يشتغل (ممكن ياخد من ٢ لـ ٥ دقايق)"
$H = @{ "X-Api-Key" = $KEY }
$up = $false
for ($i = 1; $i -le 40; $i++) {
  try { Invoke-RestMethod "$WAHA/api/server/status" -Headers $H -TimeoutSec 10 | Out-Null; $up = $true; break } catch { Write-Host "  لسه بيشتغل... ($i/40)"; Start-Sleep 10 }
}
if (-not $up) { Bad "السيرفر ما اشتغلش. افتح railway.app ← tawaqqa-waha ← waha ← Deployments وصوّر الشاشة وابعتها."; return }
Ok "السيرفر شغّال"

# ---------- 5. Session + webhook ----------
Step 5 "بنعمل جلسة الواتساب ونربطها بموقع توقّع"
$cfg = @{ webhooks = @(@{ url = $HOOK; events = @("message"); hmac = @{ key = $SECRET } }) }
$body = @{ name = "default"; start = $true; config = $cfg } | ConvertTo-Json -Depth 8
try { Invoke-RestMethod "$WAHA/api/sessions" -Method Post -Headers $H -ContentType "application/json" -Body $body | Out-Null }
catch {
  try {
    Invoke-RestMethod "$WAHA/api/sessions/default" -Method Put -Headers $H -ContentType "application/json" -Body (@{ config = $cfg } | ConvertTo-Json -Depth 8) | Out-Null
    Invoke-RestMethod "$WAHA/api/sessions/default/start" -Method Post -Headers $H | Out-Null
  } catch {}
}
Ok "الجلسة اتعملت"

# ---------- 6. QR ----------
Step 6 "امسح كود QR من موبايل رقم توقّع"
Write-Host "  على الموبايل: واتساب ← (⋮ أو الإعدادات) ← الأجهزة المرتبطة ← ربط جهاز ← وجّه الكاميرا على الصورة اللي هتفتح." -ForegroundColor White
Write-Host "  الصورة بتتجدد لوحدها كل ٢٠ ثانية. استخدم رقم مخصوص لتوقّع، مش رقمك الشخصي." -ForegroundColor White
$qr = Join-Path $env:TEMP "tawaqqa-qr.png"
$status = ""
for ($i = 1; $i -le 30; $i++) {
  try { $status = (Invoke-RestMethod "$WAHA/api/sessions/default" -Headers $H).status } catch { $status = "" }
  if ($status -eq "WORKING") { break }
  if ($status -eq "SCAN_QR_CODE") {
    try { Invoke-WebRequest "$WAHA/api/default/auth/qr?format=image" -Headers $H -OutFile $qr -UseBasicParsing | Out-Null; Start-Process $qr } catch {}
  } else { Write-Host "  حالة الجلسة: $status ..." }
  Start-Sleep 20
}
if ($status -ne "WORKING") { Bad "الرقم ما اتربطش. شغّل السكربت تاني، أو صوّرلي الشاشة."; return }
$me = ""
try { $me = ((Invoke-RestMethod "$WAHA/api/sessions/default" -Headers $H).me.id -replace "\D", "") } catch {}
Ok "الرقم اتربط! $me"

# ---------- 7. Vercel ----------
Step 7 "بنحط المفاتيح الجديدة في فيرسل"
if (-not (Has "vercel")) { Write-Host "  بنسطّب أداة فيرسل..."; npm i -g vercel | Out-Null }
if (-not (Has "vercel")) { Bad "ما قدرناش نسطّب أداة فيرسل. اقفل PowerShell وافتحه تاني وشغّل الأمر من الأول."; return }
Write-Host "  هيفتحلك المتصفح: سجّل دخول في فيرسل بنفس الحساب اللي عليه موقع توقّع." -ForegroundColor White
vercel login
$dir = Join-Path $HOME "tawaqqa-link"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
Set-Location $dir
Write-Host ""
Write-Host "  هيسألك كام سؤال: دوس Enter على أول سؤال (Y)، واختار حسابك، ولما يسأل Link to existing project قول Y، واكتب اسم مشروع توقّع." -ForegroundColor White
vercel link
$vars = [ordered]@{ WAHA_BASE_URL = $WAHA; WAHA_API_KEY = $KEY; WAHA_WEBHOOK_SECRET = $SECRET; WAHA_SESSION = "default" }
if ($me) { $vars["WAHA_PUBLIC_NUMBER"] = $me }
foreach ($v in $vars.GetEnumerator()) {
  vercel env rm $v.Key production -y 2>$null | Out-Null
  $v.Value | vercel env add $v.Key production | Out-Null
  Ok "$($v.Key)"
}

# ---------- 8. Redeploy ----------
Step 8 "بنعيد نشر الموقع عشان يقرا المفاتيح الجديدة"
vercel redeploy tawaqqa.gaddedhaeg.com --target production
if ($LASTEXITCODE -ne 0) {
  Warn "إعادة النشر من هنا ما نفعتش. اعملها بإيدك: vercel.com ← مشروع توقّع ← Deployments ← (⋯) على أول سطر ← Redeploy."
  WaitEnter "لما إعادة النشر تخلص (بتاخد دقيقتين)"
}

Write-Host ""
Write-Host "==================== خلصنا 🎉 ====================" -ForegroundColor Green
Write-Host "  ١. افتح $SITE بحساب الأدمن ← لوحة الإدارة ← تبويب «💬 واتساب»." -ForegroundColor White
Write-Host "     لازم تلاقي: وصول خادم توقّع إلى WAHA = متاح، وحالة الجلسة = WORKING." -ForegroundColor White
Write-Host "  ٢. ادخل بحساب طالب ← الإعدادات ← «اربط توقّع بواتساب» ← ابعت الكود لرقم توقّع." -ForegroundColor White
Write-Host "  ٣. لو فيه أي حاجة مش شغالة، صوّر الشاشة دي وابعتها." -ForegroundColor White
Write-Host "  (تقدر تقفل WAHA اللي على اللابتوب دلوقتي، مش محتاجه تاني.)" -ForegroundColor DarkGray
