# Deploys the API and the website. Safe to run again after any change.
# Usage: powershell -ExecutionPolicy Bypass -File .\deploy.ps1 -Environment test
param([Parameter(Mandatory)][ValidateSet('test', 'production')][string]$Environment)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Assert-Ok($step) { if ($LASTEXITCODE -ne 0) { throw "$step failed (exit code $LASTEXITCODE)." } }

# Pick up tools installed since this terminal (or VS Code) was opened.
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')

foreach ($tool in 'aws', 'sam', 'npm') {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool is not installed. See README.md." }
}

$file = ".env.$Environment"
if (-not (Test-Path $file)) { throw "Copy $file.example to $file and fill it in first." }
$c = @{}
foreach ($line in Get-Content $file) {
  if ($line -match '^\s*([A-Z_]+)\s*=\s*(.*?)\s*$') { $c[$Matches[1]] = $Matches[2].Trim('"', "'") }
}
foreach ($name in 'FROM_EMAIL', 'NOTIFY_EMAIL', 'ALERT_EMAIL', 'ADMIN_PASSWORD', 'AWS_PROFILE_NAME', 'AWS_REGION_NAME', 'STACK_NAME') {
  if (-not $c[$name]) { throw "$name is empty in $file." }
}
# The admin page is public on the internet, so its password must be hard to guess.
if ($c.ADMIN_PASSWORD.Length -lt 12) { throw 'ADMIN_PASSWORD must be at least 12 characters.' }
if ([bool]$c.DOMAIN_NAME -ne [bool]$c.CERTIFICATE_ARN) { throw 'Set DOMAIN_NAME and CERTIFICATE_ARN together.' }
# Placeholder prices or a placeholder Zelle number must never reach customers.
if ($Environment -eq 'production' -and (Select-String -Path web/src/config.js -Pattern '//\s*TODO' -Quiet)) {
  throw 'web/src/config.js still has TODO placeholders (prices, Zelle details, about text). Fill them in first.'
}
$portal = $c.CUSTOMER_PORTAL -eq 'on'
if ($portal -and (Select-String -Path web/src/pages/SignUpPage.jsx -Pattern '//\s*TODO' -Quiet)) {
  throw 'web/src/pages/SignUpPage.jsx still promises features that are not built (marked TODO). Remove those lines first.'
}
if ([bool]$c.GOOGLE_CLIENT_ID -ne [bool]$c.GOOGLE_CLIENT_SECRET) { throw 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET together.' }
if ([bool]$c.FACEBOOK_APP_ID -ne [bool]$c.FACEBOOK_APP_SECRET) { throw 'Set FACEBOOK_APP_ID and FACEBOOK_APP_SECRET together.' }
$region = $c.AWS_REGION_NAME
$stack = $c.STACK_NAME

# Pass short-lived credentials to both tools, so any AWS CLI sign-in method works with sam.
$credJson = aws configure export-credentials --profile $c.AWS_PROFILE_NAME --format process
if ($LASTEXITCODE -ne 0) { throw "Not signed in to AWS. Run: aws login --profile $($c.AWS_PROFILE_NAME)" }
$cred = ($credJson -join "`n") | ConvertFrom-Json
# Some antivirus programs re-sign HTTPS traffic. If the profile has a certificate list, sam needs it too.
$caBundle = aws configure get ca_bundle --profile $c.AWS_PROFILE_NAME
if ($caBundle) { $env:AWS_CA_BUNDLE = $caBundle }
Remove-Item Env:AWS_PROFILE -ErrorAction SilentlyContinue
$env:AWS_ACCESS_KEY_ID = $cred.AccessKeyId
$env:AWS_SECRET_ACCESS_KEY = $cred.SecretAccessKey
$env:AWS_SESSION_TOKEN = $cred.SessionToken

# Saved encrypted in AWS; the API reads it from there, so it is never part of the code or the stack.
aws ssm put-parameter --name "/$stack/admin-password" --type SecureString --overwrite --region $region --value $c.ADMIN_PASSWORD | Out-Null
Assert-Ok 'Saving the admin password'

if ($c.WAVE_TOKEN) {
  aws ssm put-parameter --name "/$stack/wave-token" --type SecureString --overwrite --region $region --value $c.WAVE_TOKEN | Out-Null
  Assert-Ok 'Saving the Wave token'
}

# The key that signs customers' logins. Made once: changing it would log everyone out.
if ($portal) {
  $found = aws ssm get-parameters --names "/$stack/session-secret" --region $region --query 'length(Parameters)' --output text
  Assert-Ok 'Checking the session key'
  if ("$found".Trim() -eq '0') {
    $bytes = New-Object byte[] 48
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $rng.Dispose()
    aws ssm put-parameter --name "/$stack/session-secret" --type SecureString --region $region --value ([Convert]::ToBase64String($bytes)) | Out-Null
    Assert-Ok 'Saving the session key'
  }
}

$params = @("FromEmail=$($c.FROM_EMAIL)", "NotifyEmail=$($c.NOTIFY_EMAIL)", "AlertEmail=$($c.ALERT_EMAIL)")
if ($c.MONTHLY_BUDGET) { $params += "MonthlyBudget=$($c.MONTHLY_BUDGET)" }
if ($c.WEB_ACL_ARN) { $params += "WebAclArn=$($c.WEB_ACL_ARN)" }
if ($c.DOMAIN_NAME) { $params += "DomainName=$($c.DOMAIN_NAME)", "CertificateArn=$($c.CERTIFICATE_ARN)" }
if ($portal) { $params += 'CustomerPortal=on' } else { $params += 'CustomerPortal=off' }
# Sign-up codes come from your own address once SES may email anyone and the address (or its domain) is verified.
if ($portal) {
  $sesReady = aws sesv2 get-account --region $region --query 'ProductionAccessEnabled && SendingEnabled' --output text
  Assert-Ok 'Checking SES'
  $verified = aws sesv2 list-email-identities --region $region --query "EmailIdentities[?VerificationStatus=='SUCCESS' && SendingEnabled].IdentityName" --output json
  Assert-Ok 'Checking SES addresses'
  $verified = @(($verified -join "`n") | ConvertFrom-Json | ForEach-Object { $_ })
  $codesFrom = @($c.FROM_EMAIL, $c.FROM_EMAIL.Split('@')[-1]) | Where-Object { $verified -contains $_ } | Select-Object -First 1
  if ("$sesReady".Trim() -eq 'True' -and $codesFrom) { $params += "CodesFrom=$codesFrom" }
  else { $params += 'CodesFrom='; Write-Host "Sign-up codes will come from Amazon's address (50 a day): SES isn't ready to send from $($c.FROM_EMAIL)." }
}
if ($portal -and $c.GOOGLE_CLIENT_ID) { $params += "GoogleClientId=$($c.GOOGLE_CLIENT_ID)", "GoogleClientSecret=$($c.GOOGLE_CLIENT_SECRET)" }
if ($portal -and $c.FACEBOOK_APP_ID) { $params += "FacebookAppId=$($c.FACEBOOK_APP_ID)", "FacebookAppSecret=$($c.FACEBOOK_APP_SECRET)" }

sam build; Assert-Ok 'API build'
sam deploy --stack-name $stack --region $region --resolve-s3 --capabilities CAPABILITY_IAM `
  --no-confirm-changeset --no-fail-on-empty-changeset --tags "project=$stack" --parameter-overrides $params
Assert-Ok 'Backend deploy'

$json = aws cloudformation describe-stacks --stack-name $stack --region $region --query 'Stacks[0].Outputs' --output json
Assert-Ok 'Reading stack outputs'
$out = @{}
foreach ($o in (($json -join "`n") | ConvertFrom-Json)) { $out[$o.OutputKey] = $o.OutputValue }

$env:CUSTOMER_PORTAL = if ($portal) { 'on' } else { 'off' } # web/vite.config.js reads this
npm run build; Assert-Ok 'Website build'

$dist = 'web/dist'
$bucket = "s3://$($out.BucketName)"
$short = 'public,max-age=300'
# Files in assets/ have a content hash in their name, so browsers can keep them for a year.
$long = 'public,max-age=31536000,immutable'
$pages = 'pay', 'admin', 'terms', 'privacy'
if ($portal) { $pages += 'signup', 'login', 'portal' }

$keepPages = $pages | ForEach-Object { '--exclude', $_ }
aws s3 sync $dist $bucket --region $region --delete --exclude 'assets/*' @keepPages --cache-control $short
Assert-Ok 'Website upload'
aws s3 sync "$dist/assets" "$bucket/assets" --region $region --delete --cache-control $long
Assert-Ok 'Assets upload'
# Windows can report the wrong type for these files, which makes browsers refuse to run them.
$types = [ordered]@{ js = 'text/javascript'; css = 'text/css'; svg = 'image/svg+xml'; woff2 = 'font/woff2' }
foreach ($ext in $types.Keys) {
  aws s3 cp "$dist/assets" "$bucket/assets" --recursive --region $region --exclude '*' --include "*.$ext" `
    --content-type $types[$ext] --cache-control $long --only-show-errors
  Assert-Ok "Uploading .$ext files"
}
aws s3 cp $dist $bucket --recursive --region $region --exclude '*' --include '*.svg' --exclude 'assets/*' `
  --content-type 'image/svg+xml' --cache-control $short --only-show-errors
Assert-Ok 'Uploading icons'
aws s3 cp $dist $bucket --recursive --region $region --exclude '*' --include '*.webp' --exclude 'assets/*' `
  --content-type 'image/webp' --cache-control $short --only-show-errors
Assert-Ok 'Uploading pictures'
# S3 serves exact names only, so each page is also stored without .html to make /pay, /terms, etc. work.
foreach ($page in $pages) {
  aws s3 cp "$dist/$page.html" "$bucket/$page" --region $region --content-type 'text/html; charset=utf-8' --cache-control $short
  Assert-Ok "Uploading /$page"
}
aws cloudfront create-invalidation --distribution-id $out.DistributionId --paths '/*' --output text | Out-Null
Assert-Ok 'Cache refresh'

Write-Host ''
Write-Host "Website:      $($out.SiteUrl)"
Write-Host "Pay page:     $($out.SiteUrl)/pay   (put this link on your Wave invoices)"
Write-Host "Admin:        $($out.SiteUrl)/admin"
if ($portal) { Write-Host "Customers:    $($out.SiteUrl)/portal"; Write-Host "Social login: $($out.SocialRedirectUrl)   (redirect address for Google and Facebook)" }
Write-Host "DNS target:   $($out.CloudFrontDomain)"
Write-Host "Leads table:  $($out.LeadsTableName)"
