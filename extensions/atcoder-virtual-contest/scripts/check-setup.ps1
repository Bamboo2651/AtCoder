param(
    [Parameter(Mandatory = $true)]
    [string]$Workspace
)

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

function Get-LoginStatus($Lines, [string]$SignedIn, [string]$SignedOut) {
    if ($Lines -match $SignedIn) { return 'ok' }
    if ($Lines -match $SignedOut) { return 'signed-out' }
    return 'unknown'
}

$project = Join-Path $Workspace '.vscode/atcoder-virtual-contest.ps1'
$python = Join-Path $Workspace 'myenv/Scripts/python.exe'
$oj = Join-Path $Workspace 'myenv/Scripts/oj.exe'
$result = [ordered]@{
    project = if (Test-Path -LiteralPath $project -PathType Leaf) { 'ok' } else { 'missing' }
    acc = 'missing'
    template = 'missing'
    python = 'missing'
    oj = 'missing'
    accLogin = 'skipped'
    ojLogin = 'skipped'
}

$acc = Get-Command -Name acc -CommandType Application,ExternalScript -ErrorAction SilentlyContinue |
    Select-Object -First 1
if ($acc) {
    $version = & $acc.Source --version 2>$null
    if ($LASTEXITCODE -eq 0 -and $version) {
        $result.acc = 'ok'
        $configDir = & $acc.Source config-dir 2>$null | Select-Object -Last 1
        if ($LASTEXITCODE -eq 0 -and $configDir -and
            (Test-Path -LiteralPath (Join-Path $configDir.Trim() 'python/main.py') -PathType Leaf)) {
            $result.template = 'ok'
        }
        $session = @(& $acc.Source session 2>&1 | ForEach-Object { $_.ToString().Trim() })
        $result.accLogin = Get-LoginStatus $session '^OK$' '^not login$'
    }
}

if (Test-Path -LiteralPath $python -PathType Leaf) {
    $version = & $python --version 2>$null
    if ($LASTEXITCODE -eq 0 -and $version -match '^Python 3\.') { $result.python = 'ok' }
}

if (Test-Path -LiteralPath $oj -PathType Leaf) {
    $version = & $oj --version 2>$null
    if ($LASTEXITCODE -eq 0 -and $version -match 'online-judge-tools') {
        $result.oj = 'ok'
        $session = @(& $oj login --check --use-browser never https://atcoder.jp/ 2>&1 |
            ForEach-Object { $_.ToString().Trim() })
        $result.ojLogin = Get-LoginStatus $session 'already signed in' '\bnot\s+(?:logged|signed)\s+in\b|\bnot\s+yet\s+(?:logged|signed)\s+in\b'
    }
}

Write-Output ('ATCODER_SETUP_RESULT=' + (ConvertTo-Json -InputObject $result -Compress))
