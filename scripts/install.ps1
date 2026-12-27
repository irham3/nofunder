# Installs the Nofunder keeper on Windows, without administrator rights:
#   irm https://github.com/irham3/nofunder/releases/latest/download/install.ps1 | iex
#
# Files go to %LOCALAPPDATA%\Nofunder, and its bin folder is added to your own PATH.
# The download carries its own Node.js, so nothing else has to be installed.
# Your key and rules live in %USERPROFILE%\.nofunder. This script never touches that folder.
& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $repo = 'https://github.com/irham3/nofunder'
  $archive = 'nofunder-windows-x64.zip'

  $version = $env:NOFUNDER_VERSION
  if (-not $version) { $version = (Invoke-RestMethod 'https://api.github.com/repos/irham3/nofunder/releases/latest').tag_name }
  if ($version -notmatch '^v\d+\.\d+\.\d+$') { throw "nofunder install: '$version' is not a release like v1.2.3" }

  $name = "nofunder-$version"
  $data = Join-Path $env:LOCALAPPDATA 'Nofunder'
  $bin = Join-Path $data 'bin'
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid())
  New-Item -ItemType Directory -Force $tmp, $bin | Out-Null
  try {
    Write-Host "Downloading Nofunder $version for Windows"
    Invoke-WebRequest "$repo/releases/download/$version/$archive" -OutFile "$tmp\$archive" -UseBasicParsing
    Invoke-WebRequest "$repo/releases/download/$version/SHA256SUMS" -OutFile "$tmp\SHA256SUMS" -UseBasicParsing
    $line = Get-Content "$tmp\SHA256SUMS" | Where-Object { $_.EndsWith("  $archive") }
    if (-not $line) { throw "nofunder install: SHA256SUMS does not list $archive" }
    if ((Get-FileHash "$tmp\$archive" -Algorithm SHA256).Hash -ne $line.Split(' ')[0]) { throw "nofunder install: checksum mismatch for $archive" }
    Expand-Archive "$tmp\$archive" $tmp
    if (Test-Path "$data\$name") { Remove-Item "$data\$name" -Recurse -Force }
    Move-Item "$tmp\$name" "$data\$name"
  }
  finally { Remove-Item $tmp -Recurse -Force }
  Set-Content "$bin\nofunder.cmd" "@`"%~dp0..\$name\bin\nofunder.cmd`" %*" -Encoding Ascii

  $path = [string][Environment]::GetEnvironmentVariable('Path', 'User')
  if (($path -split ';') -notcontains $bin) { [Environment]::SetEnvironmentVariable('Path', "$bin;$path".TrimEnd(';'), 'User') }
  if (($env:Path -split ';') -notcontains $bin) { $env:Path = "$bin;$env:Path" }
  Write-Host "Installed Nofunder $(& "$bin\nofunder.cmd" --version) to $bin"
  Write-Host 'Start it: nofunder'
}
