param(
  [string]$Stem = "ts6-member-state-live-2044",
  [ValidateSet("light", "dark")]
  [string]$Theme = "light"
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$artifactDirectory = Join-Path $repoRoot "artifacts"
$stdoutPath = Join-Path $artifactDirectory "$Stem.stdout.log"
$stderrPath = Join-Path $artifactDirectory "$Stem.stderr.log"
$exitPath = Join-Path $artifactDirectory "$Stem.exit.json"
$statusPath = Join-Path $artifactDirectory "$Stem.status.json"
$runnerStatusPath = Join-Path $artifactDirectory "$Stem.runner.status.json"
$progressPath = Join-Path $artifactDirectory "$Stem.jsonl"

Set-Location $repoRoot
$env:TSWEB_BASE_URL = "http://127.0.0.1:2044/"
$env:TSWEB_LIVE_SERVER = "127.0.0.1:19985"
$env:TS6_CDP_URL = "http://127.0.0.1:39728"
$env:TSWEB_REQUIRE_ORIGINAL_CDP = "1"
$env:TSWEB_MEMBER_STATE_THEMES = $Theme
$env:TSWEB_MEMBER_STATE_WRITE_PACE_MS = "2500"
$env:TSWEB_MEMBER_STATE_OUTPUT_STEM = $Stem
$env:TSWEB_MEMBER_STATE_STATUS_PATH = $statusPath
$env:TSWEB_MEMBER_STATE_RUNNER_PID = "$PID"

$startedAt = (Get-Date).ToUniversalTime().ToString("o")
$runnerStatus = [ordered]@{
  stem = $Stem
  theme = $Theme
  runnerPid = $PID
  nodePid = $null
  startedAt = $startedAt
  updatedAt = $startedAt
  state = "starting"
  artifact = Join-Path $artifactDirectory "$Stem.json"
  progress = $progressPath
  stdout = $stdoutPath
  stderr = $stderrPath
}
$runnerStatus | ConvertTo-Json | Set-Content -LiteralPath $runnerStatusPath -Encoding utf8

try {
  $nodeProcess = Start-Process `
    -FilePath "C:\Program Files\nodejs\node.exe" `
    -ArgumentList @(".\scripts\member-state.live.browser.mjs") `
    -WorkingDirectory $repoRoot `
    -WindowStyle Hidden `
    -RedirectStandardOutput $stdoutPath `
    -RedirectStandardError $stderrPath `
    -PassThru
  $runnerStatus.nodePid = $nodeProcess.Id
  $runnerStatus.state = "running"
  $runnerStatus.updatedAt = (Get-Date).ToUniversalTime().ToString("o")
  $runnerStatus | ConvertTo-Json | Set-Content -LiteralPath $runnerStatusPath -Encoding utf8

  $nodeProcess.WaitForExit()
  $nodeProcess.Refresh()
  $exitCode = $nodeProcess.ExitCode
  $runnerStatus.state = if ($exitCode -eq 0) { "passed" } else { "failed" }
} catch {
  $exitCode = -1
  $runnerStatus.state = "runner-error"
  $runnerStatus.error = $_.Exception.Message
  Add-Content -LiteralPath $stderrPath -Value $_.Exception.ToString()
}

$finishedAt = (Get-Date).ToUniversalTime().ToString("o")
$runnerStatus.finishedAt = $finishedAt
$runnerStatus.updatedAt = $finishedAt
$runnerStatus.exitCode = $exitCode
$runnerStatus | ConvertTo-Json | Set-Content -LiteralPath $runnerStatusPath -Encoding utf8

[ordered]@{
  stem = $Stem
  theme = $Theme
  runnerPid = $PID
  nodePid = $runnerStatus.nodePid
  startedAt = $startedAt
  finishedAt = $finishedAt
  exitCode = $exitCode
  artifact = Join-Path $artifactDirectory "$Stem.json"
  status = $statusPath
  runnerStatus = $runnerStatusPath
  progress = $progressPath
  stdout = $stdoutPath
  stderr = $stderrPath
} | ConvertTo-Json | Set-Content -LiteralPath $exitPath -Encoding utf8

exit $exitCode
