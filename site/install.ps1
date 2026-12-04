# Jarvis installer for Windows (experimental).
#
#   irm https://jarvis.yigito.com/install.ps1 | iex
#
# Windows is not a supported platform yet; WSL 2 with the Linux installer is the
# recommended path. This script does the same steps natively:
#   1. checks Node.js >= 20, git and npm (prints the exact winget command if one is missing)
#   2. clones or updates Jarvis into %LOCALAPPDATA%\Jarvis\app
#   3. installs dependencies and builds the daemon and the phone app
#   4. writes a jarvis.cmd launcher into %LOCALAPPDATA%\Jarvis\bin and, if you agree,
#      adds that folder to your user PATH
#   5. runs `jarvis setup`
#
# No administrator rights, no execution-policy changes, nothing installed without asking.
# Re-running it upgrades in place.
#
# Options are environment variables (irm | iex cannot take arguments):
#   $env:JARVIS_YES = '1'          take defaults, ask nothing
#   $env:JARVIS_NO_ONBOARD = '1'   install only; skip `jarvis setup`
#   $env:JARVIS_REF = 'main'       branch, tag or commit
#   $env:JARVIS_DIR = '...'        install location
#   $env:JARVIS_UNINSTALL = '1'    remove the code and launcher (asks before removing ~\.jarvis)
#   $env:JARVIS_REPO = '...'       git URL or local path to install from
# Or download it and run: .\install.ps1 -Yes -NoOnboard -Ref main -Dir C:\path -Uninstall
#
# Everything is inside Install-Jarvis, called on the last line, so a partial
# download runs nothing and settings do not leak into your session.

function Install-Jarvis {
  [CmdletBinding()]
  param(
    [switch]$Yes,
    [switch]$NoOnboard,
    [switch]$Uninstall,
    [string]$Ref,
    [string]$Dir
  )
  Set-StrictMode -Version Latest
  $ErrorActionPreference = 'Stop'

  $truthy = { param($v) $null -ne $v -and @('1', 'true', 'yes') -contains "$v".ToLowerInvariant() }
  $Repo = if ($env:JARVIS_REPO) { $env:JARVIS_REPO } else { 'https://github.com/yigitoo/claude-jarvis.git' }
  if (-not $Ref) { $Ref = if ($env:JARVIS_REF) { $env:JARVIS_REF } else { 'main' } }
  if (-not $Dir) { $Dir = if ($env:JARVIS_DIR) { $env:JARVIS_DIR } else { Join-Path $env:LOCALAPPDATA 'Jarvis\app' } }
  $Dir = [System.IO.Path]::GetFullPath($Dir)
  $BinDir = if ($env:JARVIS_BIN_DIR) { $env:JARVIS_BIN_DIR } else { Join-Path $env:LOCALAPPDATA 'Jarvis\bin' }
  $ConfigDir = if ($env:JARVIS_HOME) { $env:JARVIS_HOME } else { Join-Path $HOME '.jarvis' }
  if (& $truthy $env:JARVIS_YES) { $Yes = $true }
  if (& $truthy $env:JARVIS_NO_ONBOARD) { $NoOnboard = $true }
  if (& $truthy $env:JARVIS_UNINSTALL) { $Uninstall = $true }
  $Shim = Join-Path $BinDir 'jarvis.cmd'
  $ShimMark = 'rem jarvis launcher, written by install.ps1'

  # ---------- output ----------
  $color = -not [Console]::IsOutputRedirected -and -not $env:NO_COLOR
  $unicode = [bool]$env:WT_SESSION
  $mOk = if ($unicode) { [string][char]0x2713 } else { 'ok' }
  $mWarn = if ($unicode) { '!' } else { '!!' }
  $mFail = if ($unicode) { [string][char]0x2717 } else { 'xx' }
  function Line([string]$mark, [string]$text, [string]$c) {
    if ($color) { Write-Host '  ' -NoNewline; Write-Host $mark -ForegroundColor $c -NoNewline; Write-Host " $text" }
    else { Write-Host "  $mark $text" }
  }
  function Ok([string]$t) { Line $mOk $t 'Green' }
  function Warn([string]$t) { Line $mWarn $t 'Yellow' }
  function Fail([string]$t) { Line $mFail $t 'Red' }
  function Note([string]$t) { if ($color) { Write-Host "    $t" -ForegroundColor DarkGray } else { Write-Host "    $t" } }
  function Die([string]$t) { Fail $t; throw "jarvis install: $t" }

  $interactive = -not $Yes -and [Environment]::UserInteractive -and -not [Console]::IsInputRedirected
  function Ask([string]$q, [bool]$def) {
    if (-not $interactive) { return $def }
    $hint = if ($def) { '[Y/n]' } else { '[y/N]' }
    while ($true) {
      $a = (Read-Host "? $q $hint").Trim()
      if ($a -eq '') { return $def }
      if ($a -match '^(y|yes|e|evet)$') { return $true }
      if ($a -match '^(n|no|h|hayir)$') { return $false }
      Write-Host '  Answer y or n.'
    }
  }
  function Has([string]$cmd) { return [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
  function Tilde([string]$p) { if ($p.StartsWith($HOME)) { return '~' + $p.Substring($HOME.Length) } return $p }

  # Runs a native command; output goes to the log. Returns the exit code.
  function Invoke-Native([string]$exe, [string[]]$argv, [string]$log) {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
      if ($log) { & $exe @argv *>> $log } else { & $exe @argv | Out-Null }
      return $LASTEXITCODE
    } finally { $ErrorActionPreference = $prev }
  }
  $Retry = 'irm https://jarvis.yigito.com/install.ps1 | iex'
  function Show-Retry {
    Write-Host ''
    if ($script:Log -and (Test-Path $script:Log)) { Write-Host "  Full log   $(Tilde $script:Log)" }
    Write-Host "  Retry      $Retry"
  }
  function Invoke-Logged([string]$doing, [string]$done, [string]$exe, [string[]]$argv) {
    Write-Host "  - $doing..."
    $t0 = Get-Date
    $code = Invoke-Native $exe $argv $script:Log
    if ($code -ne 0) {
      Fail "$doing failed (exit $code). Last lines of the log:"
      Get-Content $script:Log -Tail 20 | ForEach-Object { Write-Host "      $_" }
      Show-Retry
      Die "$doing failed (exit $code)"
    }
    Ok ("{0} ({1}s)" -f $done, [int]((Get-Date) - $t0).TotalSeconds)
  }

  # ---------- refuse elevation ----------
  $principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
  if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) -and -not (& $truthy $env:JARVIS_ALLOW_ADMIN)) {
    Die 'Do not run this as Administrator. Jarvis runs as your own user. Open a normal PowerShell window. (Set $env:JARVIS_ALLOW_ADMIN=1 to override.)'
  }

  # ---------- uninstall ----------
  if ($Uninstall) {
    Write-Host 'Jarvis uninstall'
    if ((Test-Path $Dir) -and -not (Test-Path (Join-Path $Dir '.jarvis-installed'))) { Die "$Dir was not created by this installer; not removing it." }
    if (-not (Ask "Remove $(Tilde $Dir) and the jarvis launcher?" $true)) { Write-Host 'Nothing removed.'; return }
    if ((Test-Path $Shim) -and (Select-String -Path $Shim -SimpleMatch $ShimMark -Quiet)) { Remove-Item -Force $Shim; Ok "Removed $(Tilde $Shim)" }
    if (Test-Path $Dir) { Remove-Item -Recurse -Force $Dir; Ok "Removed $(Tilde $Dir)" }
    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    if ($userPath -and ($userPath -split ';') -contains $BinDir) {
      [Environment]::SetEnvironmentVariable('Path', (($userPath -split ';') | Where-Object { $_ -and $_ -ne $BinDir }) -join ';', 'User')
      Ok "Removed $(Tilde $BinDir) from your user PATH"
    }
    if (Test-Path $ConfigDir) {
      Note "Your config, paired devices, brain notes and speech models are in $(Tilde $ConfigDir)."
      if (Ask "Remove $(Tilde $ConfigDir) too? This cannot be undone." $false) { Remove-Item -Recurse -Force $ConfigDir; Ok "Removed $(Tilde $ConfigDir)" }
      else { Ok "Kept $(Tilde $ConfigDir)" }
    }
    Write-Host 'Jarvis is uninstalled.'
    return
  }

  $tStart = Get-Date
  Write-Host 'Jarvis installer (Windows, experimental)'
  if (Test-Path (Join-Path $Dir '.git')) { Note "Updates Jarvis in $(Tilde $Dir). Usually under a minute." }
  else { Note 'Takes about 1-3 minutes the first time, most of it npm install. No administrator rights.' }
  Ok "Windows $([Environment]::OSVersion.Version) $env:PROCESSOR_ARCHITECTURE"

  # ---------- WSL is the recommended path ----------
  Note 'Recommended: WSL 2 with the Linux installer, which is the tested path:'
  if (Has 'wsl') { Note '  wsl     then: curl -fsSL https://jarvis.yigito.com/install.sh | sh' }
  else { Note '  wsl --install     then, inside Linux: curl -fsSL https://jarvis.yigito.com/install.sh | sh' }
  if (-not (Ask 'Continue with the native Windows install?' $true)) { Write-Host 'Nothing installed.'; return }

  # ---------- prerequisites ----------
  $missing = @()
  $fixes = @{ node = 'winget install OpenJS.NodeJS.LTS'; git = 'winget install Git.Git' }
  function NodeOk { if (-not (Has 'node')) { return $false }; $v = (& node -p 'process.versions.node.split(".")[0]'); return [int]$v -ge 20 }
  foreach ($tool in @('node', 'git')) {
    $okNow = if ($tool -eq 'node') { NodeOk } else { Has 'git' }
    if ($okNow) { Ok $(if ($tool -eq 'node') { "Node.js $(& node -p 'process.versions.node')" } else { (& git --version) }); continue }
    Fail $(if ($tool -eq 'node') { 'Node.js 20 or newer not found' } else { 'git not found' })
    Note "Fix: $($fixes[$tool])   (then open a new PowerShell window)"
    if ((Has 'winget') -and (Ask "Run ``$($fixes[$tool])`` now?" $false)) {
      [void](Invoke-Native 'winget' ($fixes[$tool].Split(' ') | Select-Object -Skip 1) $null)
      Note 'Open a new PowerShell window so PATH picks it up, then run this installer again.'
    }
    $missing += $tool
  }
  if (-not (Has 'npm')) { if ($missing -notcontains 'node') { Fail 'npm not found (it ships with Node.js)'; $missing += 'npm' } }
  else { Ok "npm $(& npm --version)" }
  if ($missing.Count) { Die "Missing: $($missing -join ', '). Install it, then run this again." }
  if (Has 'claude') { Ok 'Claude Code' } else { Warn 'Claude Code CLI not found (used to sign in): irm https://claude.ai/install.ps1 | iex' }
  if (Has 'tailscale') { Ok 'Tailscale' } else { Warn 'Tailscale not found (needed for phone access): winget install tailscale.tailscale' }

  # ---------- code ----------
  New-Item -ItemType Directory -Force -Path (Split-Path $Dir) | Out-Null
  $action = 'Cloned'
  if (Test-Path (Join-Path $Dir '.git')) {
    $dirty = (& git -C $Dir status --porcelain --untracked-files=no)
    if ($dirty) { Die "$Dir has local changes. Commit or stash them, or set `$env:JARVIS_DIR for a fresh copy." }
    [void](Invoke-Native 'git' @('-C', $Dir, 'remote', 'set-url', 'origin', $Repo) $null)
    $action = 'Updated'
  } elseif ((Test-Path $Dir) -and (Get-ChildItem -Force $Dir | Select-Object -First 1)) {
    Die "$Dir exists and is not a Jarvis checkout. Move it, or set `$env:JARVIS_DIR."
  } else {
    New-Item -ItemType Directory -Force -Path $Dir | Out-Null
    [void](Invoke-Native 'git' @('-C', $Dir, 'init', '-q') $null)
    [void](Invoke-Native 'git' @('-C', $Dir, 'remote', 'add', 'origin', $Repo) $null)
  }
  $script:Log = Join-Path $Dir '.jarvis-install.log'
  Set-Content -Path $script:Log -Value '' -Encoding UTF8
  Write-Host "  - Fetching $Ref..."
  if ((Invoke-Native 'git' @('-C', $Dir, 'fetch', '-q', '--depth', '1', 'origin', $Ref) $script:Log) -ne 0) { Fail "Could not fetch $Ref from $Repo."; Show-Retry; Die "fetch failed" }
  if ((Invoke-Native 'git' @('-C', $Dir, '-c', 'advice.detachedHead=false', 'checkout', '-q', '--force', '--detach', 'FETCH_HEAD') $script:Log) -ne 0) { Die 'git checkout failed.' }
  Set-Content -Path (Join-Path $Dir '.jarvis-installed') -Value '' -Encoding ASCII
  $rev = (& git -C $Dir rev-parse --short HEAD)
  Ok "$action $Ref ($rev) in $(Tilde $Dir)"

  # ---------- dependencies and build (skipped when nothing changed) ----------
  Push-Location $Dir
  try {
    $nodeMajor = (& node -p 'process.versions.node.split(".")[0]')
    $depsStamp = Join-Path $Dir 'node_modules\.jarvis-deps'
    $mode = if (Test-Path (Join-Path $Dir 'package-lock.json')) { 'ci' } else { 'install' }
    $stamp = if ($mode -eq 'ci') { "$(& git rev-parse HEAD:package-lock.json) node$nodeMajor" } else { "nolock $(& git rev-parse HEAD) node$nodeMajor" }
    if ((Test-Path $depsStamp) -and ((Get-Content $depsStamp -Raw).Trim() -eq $stamp)) { Ok 'Dependencies up to date' }
    else {
      Invoke-Logged "Installing dependencies (npm $mode)" 'Installed dependencies' 'npm' @($mode, '--no-audit', '--no-fund', '--include=dev', '-w', 'packages/protocol', '-w', 'apps/jarvis-daemon', '-w', 'apps/jarvis-app')
      Set-Content -Path $depsStamp -Value $stamp -Encoding ASCII
    }
    $head = (& git rev-parse HEAD)
    $buildStamp = Join-Path $Dir 'apps\jarvis-daemon\dist\.jarvis-build'
    if ((Test-Path $buildStamp) -and ((Get-Content $buildStamp -Raw).Trim() -eq $head) -and (Test-Path (Join-Path $Dir 'apps\jarvis-app\dist\index.html'))) { Ok 'Build up to date' }
    else {
      Invoke-Logged 'Building the daemon' 'Built the daemon' 'npm' @('run', 'build', '-w', '@superskill/jarvis-daemon')
      Invoke-Logged 'Building the phone app' 'Built the phone app' 'npm' @('run', 'build', '-w', '@superskill/jarvis-app')
      Set-Content -Path $buildStamp -Value $head -Encoding ASCII
    }
  } finally { Pop-Location }

  # ---------- launcher ----------
  New-Item -ItemType Directory -Force -Path $BinDir | Out-Null
  if ((Test-Path $Shim) -and -not (Select-String -Path $Shim -SimpleMatch $ShimMark -Quiet)) {
    Die "$Shim exists and was not written by this installer. Remove it and run this again."
  }
  $entry = Join-Path $Dir 'apps\jarvis-daemon\bin\jarvis.mjs'
  $nodeExe = (Get-Command node).Source
  $shimBody = @(
    '@echo off', $ShimMark, 'setlocal',
    "set `"JARVIS_ENTRY=$entry`"",
    'where node >nul 2>nul',
    "if %ERRORLEVEL%==0 (node `"%JARVIS_ENTRY%`" %*) else (`"$nodeExe`" `"%JARVIS_ENTRY%`" %*)",
    'exit /b %ERRORLEVEL%'
  ) -join "`r`n"
  Set-Content -Path $Shim -Value $shimBody -Encoding ASCII
  Ok "Launcher $(Tilde $Shim) ($(& $Shim --version))"

  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not $userPath) { $userPath = '' }
  if (($userPath -split ';') -notcontains $BinDir) {
    Warn "$(Tilde $BinDir) is not on your user PATH."
    if (Ask "Add it to your user PATH (no admin needed)?" $true) {
      [Environment]::SetEnvironmentVariable('Path', ((@($userPath -split ';') + $BinDir) | Where-Object { $_ }) -join ';', 'User')
      Ok 'Added. New terminals will find `jarvis`.'
    } else {
      Note "Run it by full path: $Shim"
    }
  }
  if (($env:Path -split ';') -notcontains $BinDir) { $env:Path = "$env:Path;$BinDir" }

  $took = [int]((Get-Date) - $tStart).TotalSeconds
  Write-Host ''
  Ok "Jarvis is installed (v$(& $Shim --version), $Ref @ $rev, ${took}s)"
  Note "Code     $(Tilde $Dir)"
  Note "Command  $(Tilde $Shim)"
  Note "Config   $(Tilde $ConfigDir)"
  Note "Log      $(Tilde $script:Log)"
  Write-Host ''
  if ($NoOnboard) { Write-Host 'Next: run jarvis setup to configure it.'; return }
  Write-Host 'jarvis setup starts now and asks a few questions.'
  $env:JARVIS_LAUNCHER = $Shim
  if ($Yes -or -not $interactive) { & $Shim setup --yes } else { & $Shim setup }
}

Install-Jarvis @args
