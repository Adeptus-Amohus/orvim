<#
Prepares the GitHub release assets for one Orvim version from already built
and signed packages. Run from a clean checkout at the release commit.

  powershell -File scripts/prepare-release.ps1 -Version 0.4.59 `
    -Packages <folder with Orvim-<v>-Android-arm64.apk and Orvim-<v>-Windows-x64-setup.exe> `
    -Notes <folder with Verification.md and Release-notes.md> `
    -ThirdPartySources <third-party-sources.zip> -Stage <empty output folder>

The update-manifest key is read from ORVIM_UPDATE_PRIVATE_KEY_FILE or
~/.orvim-keys/update-private.pem and is never printed or copied.
#>
param(
  [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version,
  [Parameter(Mandatory)][string]$Packages,
  [Parameter(Mandatory)][string]$Notes,
  [Parameter(Mandatory)][string]$ThirdPartySources,
  [Parameter(Mandatory)][string]$Stage,
  [string]$BuildTools = (Join-Path $env:ANDROID_HOME 'build-tools/37.0.0'),
  [string]$UpdateKey = $(if ($env:ORVIM_UPDATE_PRIVATE_KEY_FILE) { $env:ORVIM_UPDATE_PRIVATE_KEY_FILE } else { Join-Path $HOME '.orvim-keys/update-private.pem' })
)
$ErrorActionPreference = 'Stop'
$checkout = Split-Path -Parent $PSScriptRoot
$certificateSha = '69769e705d33225d37d62da35c3d549c219d6235cf658118a16649056591c386'
$parts = $Version.Split('.') | ForEach-Object { [int]$_ }
$versionCode = $parts[0] * 1000000 + $parts[1] * 1000 + $parts[2]
$escaped = [regex]::Escape($Version)
$apk = "Orvim-$Version-Android-arm64.apk"
$exe = "Orvim-$Version-Windows-x64-setup.exe"

if (git -C $checkout status --porcelain) { throw 'The checkout has uncommitted changes.' }
$source = (git -C $checkout rev-parse HEAD).Trim()
$branch = (git -C $checkout rev-parse --abbrev-ref HEAD).Trim()
$package = Get-Content -Raw "$checkout/package.json" | ConvertFrom-Json
if ($package.version -ne $Version) { throw "package.json is $($package.version), not $Version." }
if ((Test-Path $Stage) -and (Get-ChildItem -LiteralPath $Stage -Force)) { throw 'The stage folder must be empty.' }

New-Item -ItemType Directory -Force $Stage | Out-Null
Copy-Item -LiteralPath "$Packages/$apk", "$Packages/$exe", $ThirdPartySources -Destination $Stage
if ((Split-Path -Leaf $ThirdPartySources) -ne 'third-party-sources.zip') {
  Rename-Item -LiteralPath (Join-Path $Stage (Split-Path -Leaf $ThirdPartySources)) 'third-party-sources.zip'
}
Copy-Item -LiteralPath "$checkout/docs/ANDROID_SIGNING.md", "$checkout/site/docs/LICENSES.md", "$Notes/Verification.md", "$Notes/Release-notes.md" -Destination $Stage
$guide = [IO.File]::ReadAllText("$checkout/docs/INSTALLATION.md").Replace('[English](INSTALLATION.en.md)', '[English](https://github.com/Adeptus-Amohus/orvim/blob/main/docs/INSTALLATION.en.md)')
[IO.File]::WriteAllText("$Stage/INSTALLATION.md", $guide)

$ErrorActionPreference = 'Continue'
$certificate = & "$BuildTools/apksigner.bat" verify --verbose --print-certs "$Stage/$apk" 2>$null
$verified = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
$text = $certificate -join "`n"
if ($verified -or $text -notmatch "certificate SHA-256 digest: $certificateSha" -or $text -notmatch 'Verified using v3 scheme.*true') { throw 'APK certificate or signature mismatch' }
$badging = & "$BuildTools/aapt.exe" dump badging "$Stage/$apk"
if ($LASTEXITCODE -or ($badging -match '^application-debuggable') -or !($badging -match "^package: name='local\.lifeos\.client' versionCode='$versionCode' versionName='$escaped'") -or !($badging -match "^native-code: 'arm64-v8a'\s*$")) { throw 'APK release metadata mismatch' }
& "$BuildTools/zipalign.exe" -c -P 16 4 "$Stage/$apk" | Out-Null
if ($LASTEXITCODE) { throw 'APK alignment failed' }
[IO.File]::WriteAllLines("$Stage/apk-signature.txt", @($certificate) + @($badging | Where-Object { $_ -match '^(package:|sdkVersion:|minSdkVersion:|targetSdkVersion:|native-code:)' }))
if ((Get-AuthenticodeSignature -LiteralPath "$Stage/$exe").Status -ne 'NotSigned') { throw 'Unexpected Windows signature status' }

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zipName = "Orvim-$Version-Documentation.zip"
$zip = [IO.Compression.ZipFile]::Open((Join-Path $Stage $zipName), [IO.Compression.ZipArchiveMode]::Create)
try {
  $paths = @(git -C $checkout ls-files -- README.md README.ru.md CHANGELOG.md LICENSE NOTICE THIRD_PARTY_LICENSES.txt docs third-party public/sounds/notifications/README.md public/sounds/training/README.md src/assets/fonts/libron/LICENSE.txt src/assets/fonts/libron/COPYRIGHT.txt)
  if ($LASTEXITCODE) { throw 'Could not list documentation' }
  foreach ($name in ($paths | Sort-Object -Unique)) { [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, "$checkout/$name", $name) | Out-Null }
  foreach ($name in @('Verification.md', 'apk-signature.txt', 'Release-notes.md')) { [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, "$Stage/$name", $name) | Out-Null }
} finally { $zip.Dispose() }

function Record($name) {
  $file = Get-Item -LiteralPath "$Stage/$name"
  [ordered]@{ name = $name; bytes = $file.Length; sha256 = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant() }
}
$names = @($apk, $exe, $zipName, 'third-party-sources.zip', 'Verification.md', 'Release-notes.md', 'apk-signature.txt', 'INSTALLATION.md', 'ANDROID_SIGNING.md', 'LICENSES.md')
$info = [ordered]@{
  product = 'Orvim'; version = $Version; sourceCommit = $source; sourceBranch = $branch
  android = [ordered]@{ abi = 'arm64-v8a'; applicationId = 'local.lifeos.client'; versionCode = $versionCode; build = 'local'; certificateSha256 = $certificateSha }
  windows = [ordered]@{ authenticode = 'NotSigned'; architecture = 'x64'; build = 'local' }
  files = @($names | ForEach-Object { Record $_ })
}
[IO.File]::WriteAllText("$Stage/build-info.json", ($info | ConvertTo-Json -Depth 10) + [Environment]::NewLine)

node "$checkout/scripts/prepare-update-release.mjs" $Stage
if ($LASTEXITCODE) { throw 'Manifest preparation failed' }
$env:ORVIM_UPDATE_PRIVATE_KEY_FILE = $UpdateKey
try {
  node "$checkout/scripts/sign-update-manifest.mjs" "$Stage/orvim-updates.unsigned.json" "$Stage/orvim-updates.json"
  if ($LASTEXITCODE) { throw 'Manifest signing failed' }
} finally { Remove-Item Env:ORVIM_UPDATE_PRIVATE_KEY_FILE }
Remove-Item -LiteralPath "$Stage/orvim-updates.unsigned.json"
$sums = Get-ChildItem -LiteralPath $Stage -File | Where-Object Name -ne 'SHA256SUMS.txt' | Sort-Object Name | ForEach-Object { "$((Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant())  $($_.Name)" }
# sha256sum reads a carriage return as a part of the file name.
[IO.File]::WriteAllText("$Stage/SHA256SUMS.txt", ($sums -join "`n") + "`n")
Get-ChildItem $Stage | Select-Object Name, Length
