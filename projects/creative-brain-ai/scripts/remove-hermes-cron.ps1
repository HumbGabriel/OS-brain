$ErrorActionPreference = 'Stop'
$Hermes = Get-Command hermes -ErrorAction Stop
$JobName = 'Daily Insights AI - 20h'
$ExistingJobs = (& $Hermes.Source cron list 2>&1 | Out-String)

if ($ExistingJobs -match [regex]::Escape($JobName)) {
  & $Hermes.Source cron remove $JobName
  if ($LASTEXITCODE -ne 0) { throw "Não foi possível remover '$JobName'. Consulte hermes cron list e remova pelo ID." }
  Write-Host "Tarefa '$JobName' removida." -ForegroundColor Green
} else {
  Write-Host "A tarefa '$JobName' não foi encontrada."
}

$HermesHome = if ($env:HERMES_HOME) { $env:HERMES_HOME } else { Join-Path $env:LOCALAPPDATA 'hermes' }
$Runner = Join-Path $HermesHome 'scripts\daily-insights-ai.py'
if (Test-Path $Runner) {
  Remove-Item $Runner -Force
  Write-Host 'Script de execução do Daily Insights AI removido do Hermes.'
}
Write-Host 'O gateway do Hermes foi mantido, pois pode ser usado por outras tarefas.'
