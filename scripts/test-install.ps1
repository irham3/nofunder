# Installs release/ on Windows and starts it, as a new user would.
# Only the downloads are replaced: the release is not published yet.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$script:dist = "$root\release"
$version = (Get-Content "$root\package.json" -Raw | ConvertFrom-Json).version
$work = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid())
New-Item -ItemType Directory "$work\bad" | Out-Null
$env:LOCALAPPDATA = $work
$env:USERPROFILE = $work
$env:NOFUNDER_VERSION = "v$version"
$env:NOFUNDER_OPEN = '0'
$env:PORT = '4198'
function Invoke-WebRequest($Uri, $OutFile, [switch]$UseBasicParsing) { Copy-Item "$script:dist\$(Split-Path $Uri -Leaf)" $OutFile }

Copy-Item "$root\release\SHA256SUMS" "$work\bad"
Set-Content "$work\bad\nofunder-windows-x64.zip" 'tampered'
$script:dist = "$work\bad"
$refused = $false
try { Get-Content "$root\release\install.ps1" -Raw | Invoke-Expression } catch { $refused = "$_" -match 'checksum mismatch' }
if (-not $refused -or (Test-Path "$work\Nofunder\bin\nofunder.cmd")) { throw 'a tampered archive was not refused' }

$script:dist = "$root\release"
Get-Content "$root\release\install.ps1" -Raw | Invoke-Expression
$command = (Get-Command nofunder).Source
if ((& $command --version) -ne $version) { throw 'the command on PATH is not this version' }
$keeper = Start-Process cmd.exe "/c `"$command`"" -PassThru -NoNewWindow
try {
  $state = $null
  foreach ($try in 1..50) {
    try { $state = Invoke-RestMethod "http://localhost:$env:PORT/api/state"; break } catch { Start-Sleep -Milliseconds 300 }
  }
  if ($null -eq $state -or $state.configured) { throw 'the keeper did not start from an empty home' }
  if ((Invoke-RestMethod "http://localhost:$env:PORT/").ToString() -notmatch 'Your keeper') { throw 'the page is missing' }
}
finally { taskkill /PID $keeper.Id /T /F | Out-Null }
Write-Host 'ok: a tampered archive is refused, and a clean install starts from an empty home'
