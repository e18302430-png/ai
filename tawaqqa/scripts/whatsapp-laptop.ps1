# ============================================================
#  توقّع — ربط الواتساب من اللابتوب (WAHA على Docker + رابط Cloudflare مجاني)
#  شغّله من PowerShell بالأمر:
#  irm https://raw.githubusercontent.com/e18302430-png/ai/main/tawaqqa/scripts/whatsapp-laptop.ps1 | iex
#  مهم: الواتساب هيشتغل طول ما اللابتوب شغّال ومتوصّل بالنت. لو عملت ريستارت، شغّل نفس الأمر تاني.
# ============================================================
$ErrorActionPreference = "Continue"
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$SITE = "https://tawaqqa.gaddedhaeg.com"
$HOOK = "$SITE/api/whatsapp/waha/webhook"
$HOME_DIR = Join-Path $HOME "tawaqqa-whatsapp"
New-Item -ItemType Directory -Force -Path $HOME_DIR | Out-Null

function Step($n, $text) { Write-Host ""; Write-Host "==================== الخطوة $n ====================" -ForegroundColor Cyan; Write-Host $text -ForegroundColor White }
function Ok($text) { Write-Host "  [تمام] $text" -ForegroundColor Green }
function Warn($text) { Write-Host "  [انتبه] $text" -ForegroundColor Yellow }
function Bad($text) { Write-Host "  [مشكلة] $text" -ForegroundColor Red }
function NewKey { -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 40 | ForEach-Object { [char]$_ }) }
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

Write-Host ""
Write-Host "  أهلًا! السكربت ده هيربط واتساب بتوقّع من اللابتوب بتاعك." -ForegroundColor Magenta
Write-Host "  ما تقفلش الشباك ده لحد ما يقولك «خلصنا»." -ForegroundColor Magenta

# ---------- 1. Docker ----------
Step 1 "بنتأكد إن Docker شغّال"
if (-not (Has "docker")) {
  Bad "Docker مش متسطّب. نزّله من docker.com (Docker Desktop)، وافتحه، واستنى لحد ما يقول Running، وبعدين شغّل الأمر تاني."
  return
}
docker info *> $null
if ($LASTEXITCODE -ne 0) {
  Bad "Docker متسطّب بس مش شغّال. افتح برنامج Docker Desktop واستنى لحد ما يقول Running، وبعدين شغّل الأمر تاني."
  return
}
Ok "Docker شغّال"

# ---------- 2. Keys (kept between runs) ----------
Step 2 "المفاتيح"
$keysFile = Join-Path $HOME_DIR "keys.txt"
$KEY = ""; $SECRET = ""
if (Test-Path $keysFile) {
  foreach ($line in Get-Content $keysFile) {
    if ($line -like "WAHA_API_KEY=*") { $KEY = $line.Substring(13).Trim() }
    if ($line -like "WAHA_WEBHOOK_SECRET=*") { $SECRET = $line.Substring(20).Trim() }
  }
}
if (-not $KEY -or -not $SECRET) {
  $KEY = NewKey; $SECRET = NewKey
  "WAHA_API_KEY=$KEY`r`nWAHA_WEBHOOK_SECRET=$SECRET" | Set-Content -Path $keysFile -Encoding UTF8
  Ok "اتعملت مفاتيح جديدة واتحفظت في $keysFile (ما تبعتهاش لحد)"
} else { Ok "بنستخدم نفس المفاتيح بتاعة المرة اللي فاتت" }

# ---------- 3. WAHA container ----------
Step 3 "بنشغّل سيرفر الواتساب (WAHA) على اللابتوب"
$old = docker ps -a --filter "ancestor=devlikeapro/waha" --format "{{.Names}}"
$mine = docker ps -a --filter "name=^tawaqqa-waha$" --format "{{.Names}}"
foreach ($c in @($old) + @($mine)) { if ($c) { docker rm -f $c *> $null; Write-Host "  وقفنا النسخة القديمة: $c" } }
$sessions = Join-Path $HOME_DIR "sessions"
New-Item -ItemType Directory -Force -Path $sessions | Out-Null
Write-Host "  بننزّل ونشغّل WAHA (أول مرة ممكن تاخد كام دقيقة)..." -ForegroundColor White
docker run -d --name tawaqqa-waha --restart unless-stopped -p 3000:3000 -e "WAHA_API_KEY=$KEY" -e "WHATSAPP_API_KEY=$KEY" -v "${sessions}:/app/.sessions" devlikeapro/waha | Out-Null
if ($LASTEXITCODE -ne 0) { Bad "WAHA ما اشتغلش. لو البورت 3000 مشغول، اقفل أي برنامج تاني عليه. صوّر الشاشة وابعتها."; return }
$H = @{ "X-Api-Key" = $KEY }
$LOCAL = "http://localhost:3000"
$up = $false
for ($i = 1; $i -le 30; $i++) {
  try { Invoke-RestMethod "$LOCAL/api/server/status" -Headers $H -TimeoutSec 5 | Out-Null; $up = $true; break } catch { Write-Host "  لسه بيشتغل... ($i/30)"; Start-Sleep 5 }
}
if (-not $up) { Bad "WAHA ما ردّش. اكتب: docker logs tawaqqa-waha وصوّر اللي يطلع وابعته."; return }
Ok "WAHA شغّال على اللابتوب"

# ---------- 4. Cloudflare tunnel ----------
Step 4 "بنعمل رابط عام مجاني من Cloudflare (عشان موقع توقّع يوصل للابتوب)"
$cf = Join-Path $HOME_DIR "cloudflared.exe"
if (-not (Test-Path $cf)) {
  Write-Host "  بننزّل برنامج Cloudflare..." -ForegroundColor White
  try { Invoke-WebRequest "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $cf -UseBasicParsing } catch { Bad "ما قدرناش ننزّل Cloudflare. اتأكد من النت وشغّل الأمر تاني."; return }
}
Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
$log = Join-Path $HOME_DIR "tunnel.log"
Remove-Item $log -ErrorAction SilentlyContinue
Start-Process -FilePath $cf -ArgumentList "tunnel --no-autoupdate --url http://localhost:3000" -RedirectStandardError $log -WindowStyle Hidden | Out-Null
$PUBLIC = ""
for ($i = 1; $i -le 30; $i++) {
  Start-Sleep 2
  if (Test-Path $log) {
    $m = [regex]::Match([string](Get-Content $log -Raw), "https://[a-z0-9\-]+\.trycloudflare\.com")
    if ($m.Success) { $PUBLIC = $m.Value; break }
  }
}
if (-not $PUBLIC) { Bad "ما طلعش رابط من Cloudflare. افتح الملف $log وصوّره وابعته."; return }
$reach = $false
for ($i = 1; $i -le 12; $i++) {
  try { Invoke-RestMethod "$PUBLIC/api/server/status" -Headers $H -TimeoutSec 10 | Out-Null; $reach = $true; break } catch { Start-Sleep 5 }
}
if ($reach) { Ok "الرابط العام شغّال: $PUBLIC" } else { Warn "الرابط طلع ($PUBLIC) بس لسه مش بيرد. هنكمّل، وغالبًا هيشتغل خلال دقيقة." }

# ---------- 5. Session + webhook ----------
Step 5 "بنعمل جلسة الواتساب ونربطها بموقع توقّع"
$cfg = @{ webhooks = @(@{ url = $HOOK; events = @("message"); hmac = @{ key = $SECRET } }) }
$body = @{ name = "default"; start = $true; config = $cfg } | ConvertTo-Json -Depth 8
try { Invoke-RestMethod "$LOCAL/api/sessions" -Method Post -Headers $H -ContentType "application/json" -Body $body | Out-Null }
catch {
  try { Invoke-RestMethod "$LOCAL/api/sessions/default" -Method Put -Headers $H -ContentType "application/json" -Body (@{ config = $cfg } | ConvertTo-Json -Depth 8) | Out-Null } catch {}
  try { Invoke-RestMethod "$LOCAL/api/sessions/default/start" -Method Post -Headers $H | Out-Null } catch {}
}
Ok "الجلسة جاهزة"

# ---------- 6. QR ----------
Step 6 "ربط رقم توقّع"
$qr = Join-Path $HOME_DIR "qr.png"
$status = ""
for ($i = 1; $i -le 30; $i++) {
  try { $status = (Invoke-RestMethod "$LOCAL/api/sessions/default" -Headers $H).status } catch { $status = "" }
  if ($status -eq "WORKING") { break }
  if ($status -eq "SCAN_QR_CODE") {
    if ($i -eq 1 -or -not (Test-Path $qr)) {
      Write-Host "  هتفتحلك صورة QR. على موبايل رقم توقّع: واتساب ← الأجهزة المرتبطة ← ربط جهاز ← امسح الصورة." -ForegroundColor White
      Write-Host "  الصورة بتتجدد كل ٢٠ ثانية. استخدم رقم مخصوص لتوقّع، مش رقمك الشخصي." -ForegroundColor White
    }
    try { Invoke-WebRequest "$LOCAL/api/default/auth/qr?format=image" -Headers $H -OutFile $qr -UseBasicParsing | Out-Null; Start-Process $qr } catch {}
  } else { Write-Host "  حالة الجلسة: $status ..." }
  Start-Sleep 20
}
if ($status -ne "WORKING") { Bad "الرقم ما اتربطش. شغّل الأمر تاني، أو صوّرلي الشاشة."; return }
$me = ""
try { $me = ((Invoke-RestMethod "$LOCAL/api/sessions/default" -Headers $H).me.id -replace "\D", "") } catch {}
Ok "الرقم مربوط $me"

# ---------- 7. Vercel ----------
Step 7 "بنحط الرابط والمفاتيح في فيرسل"
if (-not (Has "npm")) {
  Bad "محتاجين Node عشان أداة فيرسل. هنسطّبه دلوقتي، وبعدها اقفل PowerShell وافتحه وشغّل الأمر تاني."
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  return
}
if (-not (Has "vercel")) { Write-Host "  بنسطّب أداة فيرسل..."; npm i -g vercel | Out-Null }
if (-not (Has "vercel")) { Bad "ما قدرناش نسطّب أداة فيرسل. اقفل PowerShell وافتحه تاني وشغّل الأمر من الأول."; return }
$link = Join-Path $HOME_DIR "vercel"
New-Item -ItemType Directory -Force -Path $link | Out-Null
Set-Location $link
if (-not (Test-Path (Join-Path $link ".vercel\project.json"))) {
  Write-Host "  هيفتحلك المتصفح: سجّل دخول في فيرسل بنفس الحساب اللي عليه موقع توقّع." -ForegroundColor White
  vercel login
  Write-Host ""
  Write-Host "  هيسألك كام سؤال: دوس Enter على أول سؤال، واختار حسابك، ولما يسأل Link to existing project قول Y، واكتب اسم مشروع توقّع." -ForegroundColor White
  vercel link
}
$vars = [ordered]@{ WAHA_BASE_URL = $PUBLIC; WAHA_API_KEY = $KEY; WAHA_WEBHOOK_SECRET = $SECRET; WAHA_SESSION = "default" }
if ($me) { $vars["WAHA_PUBLIC_NUMBER"] = $me }
foreach ($v in $vars.GetEnumerator()) {
  vercel env rm $v.Key production -y *> $null
  $v.Value | vercel env add $v.Key production *> $null
  Ok "$($v.Key)"
}

# ---------- 8. Redeploy ----------
Step 8 "بنعيد نشر الموقع عشان يقرا الرابط الجديد"
vercel redeploy tawaqqa.gaddedhaeg.com --target production
if ($LASTEXITCODE -ne 0) {
  Warn "إعادة النشر من هنا ما نفعتش. اعملها بإيدك: vercel.com ← مشروع توقّع ← Deployments ← (⋯) على أول سطر ← Redeploy."
}

Write-Host ""
Write-Host "==================== خلصنا 🎉 ====================" -ForegroundColor Green
Write-Host "  ١. بعد ما النشر يخلص (دقيقتين): افتح $SITE بحساب الأدمن ← لوحة الإدارة ← «💬 واتساب»." -ForegroundColor White
Write-Host "     لازم تلاقي: وصول خادم توقّع إلى WAHA = متاح، وحالة الجلسة = WORKING." -ForegroundColor White
Write-Host "  ٢. جرّب: حساب طالب ← الإعدادات ← «اربط توقّع بواتساب» ← ابعت الكود لرقم توقّع." -ForegroundColor White
Write-Host "  ⚠️ الواتساب شغّال طول ما اللابتوب شغّال ومتوصّل بالنت." -ForegroundColor Yellow
Write-Host "     لو عملت ريستارت أو قفلت اللابتوب: شغّل نفس الأمر تاني (مش هتحتاج QR تاني)." -ForegroundColor Yellow
