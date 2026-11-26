$ErrorActionPreference = 'Stop'

$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Node = Get-Command node -ErrorAction Stop
$Hermes = Get-Command hermes -ErrorAction Stop

$VersionText = (& $Node.Source --version).TrimStart('v')
$MajorVersion = [int]($VersionText.Split('.')[0])
if ($MajorVersion -lt 20) {
  throw "Daily Insights AI exige Node.js 20 ou superior. Versão encontrada: $VersionText"
}

$EnvFile = Join-Path $ProjectRoot '.env'
$OAuthClient = Join-Path $ProjectRoot 'credentials\google-oauth-client.json'
$OAuthToken = Join-Path $ProjectRoot 'credentials\google-oauth-token.json'
if (-not (Test-Path $EnvFile)) { throw 'Arquivo .env ausente. Execute Copy-Item .env.example .env e preencha as chaves.' }
if (-not (Test-Path (Join-Path $ProjectRoot 'node_modules'))) { throw 'Dependências ausentes. Execute npm install antes de instalar o agendamento.' }
if (-not (Test-Path $OAuthClient) -or -not (Test-Path $OAuthToken)) { throw 'OAuth do YouTube ainda não configurado. Salve credentials/google-oauth-client.json e execute npm run auth:youtube.' }
$EnvContent = Get-Content -Raw -Encoding UTF8 $EnvFile
if ($EnvContent -match 'YOUTUBE_PLAYLIST_ID=PASTE_PLAYLIST_ID_HERE' -or $EnvContent -match 'GEMINI_API_KEY=PASTE_GEMINI_API_KEY_HERE') {
  throw 'Preencha YOUTUBE_PLAYLIST_ID e GEMINI_API_KEY no arquivo .env antes de agendar.'
}

$HermesHome = if ($env:HERMES_HOME) { $env:HERMES_HOME } else { Join-Path $env:LOCALAPPDATA 'hermes' }
$HermesScripts = Join-Path $HermesHome 'scripts'
New-Item -ItemType Directory -Force -Path $HermesScripts | Out-Null

$JobName = 'Daily Insights AI - 20h'
$ExistingJobs = (& $Hermes.Source cron list 2>&1 | Out-String)
if ($ExistingJobs -match [regex]::Escape($JobName)) {
  Write-Host "A tarefa '$JobName' já aparece na lista do Hermes." -ForegroundColor Yellow
  Write-Host 'Para evitar duplicidade, não criei outra. Consulte: hermes cron list'
  exit 0
}

$TemplatePath = Join-Path $PSScriptRoot 'daily-insights-ai.py.template'
if (-not (Test-Path $TemplatePath)) { throw "Template não encontrado: $TemplatePath" }
$RunnerPath = Join-Path $HermesScripts 'daily-insights-ai.py'
$ProjectRootJson = ConvertTo-Json -InputObject $ProjectRoot -Compress
$NodePathJson = ConvertTo-Json -InputObject $Node.Source -Compress
$Template = Get-Content -Raw -Encoding UTF8 $TemplatePath
$Runner = $Template.Replace('__PROJECT_ROOT_JSON__', $ProjectRootJson).Replace('__NODE_EXE_JSON__', $NodePathJson)
[System.IO.File]::WriteAllText($RunnerPath, $Runner, [System.Text.UTF8Encoding]::new($false))

Write-Host 'Instalando o gateway do Hermes para iniciar no login do Windows...' -ForegroundColor Cyan
& $Hermes.Source gateway install
if ($LASTEXITCODE -ne 0) { throw 'Não foi possível instalar o gateway do Hermes.' }

Write-Host 'Iniciando o gateway agora...' -ForegroundColor Cyan
& $Hermes.Source gateway start
if ($LASTEXITCODE -ne 0) { throw 'Não foi possível iniciar o gateway do Hermes.' }

Write-Host 'Agendando Daily Insights AI todos os dias às 20h (America/Sao_Paulo)...' -ForegroundColor Cyan
& $Hermes.Source cron create '0 20 * * *' --timezone 'America/Sao_Paulo' --no-agent --script 'daily-insights-ai.py' --deliver 'local' --name $JobName
if ($LASTEXITCODE -ne 0) {
  throw 'Falha ao criar a tarefa cron. Confira hermes cron list e a documentação do Hermes.'
}

Write-Host ''
Write-Host "Tarefa '$JobName' configurada." -ForegroundColor Green
Write-Host 'O cron usa modo no-agent: o Hermes apenas executa o script, sem consumir tokens de modelo do Hermes.'
Write-Host "Relatórios do projeto: $(Join-Path $ProjectRoot 'reports')"
Write-Host 'Confirme o agendamento com: hermes cron list'
Write-Host 'O computador precisa estar ligado, com a sessão do Windows iniciada e o gateway do Hermes ativo às 20h.'
