# Run scripts/booth_admin.py on the booth PC, stopping the booth around a change. See BOOTH-ADMIN.md.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib\common.ps1')

$python = Join-Path $script:AppRoot 'backend\.venv\Scripts\python.exe'
$tool = Join-Path $PSScriptRoot 'booth_admin.py'
$envFile = Join-Path $script:AppRoot '.local\Main\config\photobooth.env'
$record = Join-Path $script:AppRoot '.local\Main\data\run\main-processes.json'
$env:PYTHONDONTWRITEBYTECODE = '1'
$words = @($args)

# Reading and dry runs work on a copy, so the booth keeps running.
$reads = ($words -contains '--dry-run') -or ($words -contains 'list') -or ($words -contains 'show') `
    -or ($words -contains '-h') -or ($words -contains '--help') -or ($words.Count -eq 0)
if ($reads) {
    & $python -W ignore $tool @words
    exit $LASTEXITCODE
}

# Refuse before stopping anything when a guest is at the booth.
& $python -W ignore $tool --check-idle @words
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

function Get-BoothProcess {
    Get-CimInstance Win32_Process -Filter "Name='pythonw.exe' OR Name='python.exe'" |
        Where-Object { $_.CommandLine -like "*photobooth serve*$envFile*" }
}

$wasRunning = [bool](Get-BoothProcess)
$task = Get-ScheduledTask -TaskName 'APOE Photobooth' -ErrorAction SilentlyContinue
$useTask = $task -and ($task.Actions[0].Arguments -like "*$envFile*")
$code = 1
try {
    if ($wasRunning) {
        if ($useTask) { Stop-ScheduledTask -TaskName 'APOE Photobooth' }
        & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'stop-local.ps1') -Studio
        Start-Sleep -Seconds 2
        Get-BoothProcess | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -Confirm:$false -ErrorAction SilentlyContinue }
    }
    & $python -W ignore $tool @words
    $code = $LASTEXITCODE
}
finally {
    if ($wasRunning) {
        if ($useTask) {
            Start-ScheduledTask -TaskName 'APOE Photobooth'
            Start-Sleep -Seconds 5
            # START and STOP know the booth only through this record.
            $main = Get-BoothProcess | Where-Object { $_.ExecutablePath -like '*backend\.venv*' } | Select-Object -First 1
            if ($main) {
                $entry = Get-ProcessIdentity -Process (Get-Process -Id $main.ProcessId) -Role 'backend' -Marker '-m photobooth serve --env-file'
                Save-ProcessRecord -Path $record -Entries @($entry) -Instance 'main'
            }
        }
        else {
            & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'start-studio.ps1') -NoBrowser
        }
        Write-Host 'booth started again; refresh the booth page once'
    }
}
exit $code
