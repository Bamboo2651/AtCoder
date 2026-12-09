param(
    [Parameter(Mandatory = $true)]
    [string]$Url,

    [string]$OutputRoot,

    [string]$SolutionFile,

    [switch]$PassThru
)

$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $PSScriptRoot
if (-not $OutputRoot) {
    $OutputRoot = $workspace
}
if ($PassThru) {
    [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
}
if ($SolutionFile -and (
    $SolutionFile -notmatch '^[^-].*\.py$' -or
    $SolutionFile.IndexOfAny([System.IO.Path]::GetInvalidFileNameChars()) -ge 0 -or
    $SolutionFile -match '^(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9]|CONIN\$|CONOUT\$)\.'
)) {
    throw 'Enter a valid Python filename, for example main.py.'
}

if ($Url -notmatch '^https://kenkoooo\.com/atcoder/#/contest/show/(?<id>[0-9a-f-]{36})(?:[?].*)?$') {
    throw 'Paste the AtCoder Problems virtual contest URL.'
}
$contestId = [guid]::Parse($Matches.id).ToString()
$contestUrl = "https://kenkoooo.com/atcoder/#/contest/show/$contestId"
$apiUrl = "https://kenkoooo.com/atcoder/internal-api/contest/get/$contestId"
$contest = Invoke-RestMethod -Uri $apiUrl -TimeoutSec 30
if ($contest.info.id -ne $contestId -or -not $contest.problems.Count) {
    throw 'The virtual contest has no accessible problem list.'
}

$invalidCharacters = [regex]::Escape((-join [System.IO.Path]::GetInvalidFileNameChars()))
$folderName = ($contest.info.title -replace "[$invalidCharacters]", '_').Trim(' ', '.')
if (-not $folderName -or $folderName -match '^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)') {
    $folderName = "virtual-$contestId"
}
$folder = Join-Path $OutputRoot $folderName
$manifest = Join-Path $folder 'contest.acc.json'

if (Test-Path -LiteralPath $folder) {
    $existing = if (Test-Path -LiteralPath $manifest -PathType Leaf) {
        Get-Content -LiteralPath $manifest -Raw -Encoding UTF8 | ConvertFrom-Json
    }
    if (($existing.contest.url -split '\?', 2)[0] -ne $contestUrl) {
        $folder = Join-Path $OutputRoot "$folderName-$contestId"
        $manifest = Join-Path $folder 'contest.acc.json'
        if ((Test-Path -LiteralPath $folder) -and -not (Test-Path -LiteralPath $manifest -PathType Leaf)) {
            throw "Destination already exists: $folder"
        }
    }
}

$oj = Join-Path $workspace 'myenv/Scripts/oj.exe'
$template = Join-Path (acc config-dir) 'python/main.py'
foreach ($required in @($oj, $template)) {
    if (-not (Test-Path -LiteralPath $required -PathType Leaf)) {
        throw "Required file is missing: $required"
    }
}

if (Test-Path -LiteralPath $manifest -PathType Leaf) {
    $data = Get-Content -LiteralPath $manifest -Raw -Encoding UTF8 | ConvertFrom-Json
    if (($data.contest.url -split '\?', 2)[0] -ne $contestUrl) {
        throw "A different contest is registered in $manifest"
    }
} else {
    $problemsById = @{}
    $problems = Invoke-RestMethod 'https://kenkoooo.com/atcoder/resources/problems.json' -TimeoutSec 30
    foreach ($problem in $problems) {
        $problemsById[$problem.id] = $problem
    }
    $index = 0
    $tasks = foreach ($entry in ($contest.problems | Sort-Object order)) {
        $problem = $problemsById[$entry.id]
        if (-not $problem) {
            throw "Cannot find the original contest for $($entry.id)"
        }
        $index += 1
        $label = '{0:D2}' -f $index
        @{
            id = $problem.id
            label = $label
            title = $problem.title
            url = "https://atcoder.jp/contests/$($problem.contest_id)/tasks/$($problem.id)"
            directory = @{ path = "${label}_$($problem.id)"; testdir = 'test'; submit = 'main.py' }
        }
    }
    $data = @{ contest = @{ id = $folderName; title = $contest.info.title; url = $contestUrl }; tasks = @($tasks) }
    New-Item -ItemType Directory -Path $folder | Out-Null
    [System.IO.File]::WriteAllText($manifest, ($data | ConvertTo-Json -Depth 6))
}

$manifestChanged = $false
foreach ($task in $data.tasks) {
    $problemFolder = Join-Path $folder $task.directory.path
    New-Item -ItemType Directory -Path $problemFolder -Force | Out-Null
    $previousFile = $task.directory.submit
    $filename = if ($SolutionFile) { $SolutionFile } else { $previousFile }
    $destination = Join-Path $problemFolder $filename
    if (-not (Test-Path -LiteralPath $destination -PathType Leaf)) {
        $previous = Join-Path $problemFolder $previousFile
        $source = if (Test-Path -LiteralPath $previous -PathType Leaf) { $previous } else { $template }
        Copy-Item -LiteralPath $source -Destination $destination
    }
    if ($filename -cne $previousFile) {
        $task.directory.submit = $filename
        $manifestChanged = $true
    }
    $test = Join-Path $problemFolder 'test'
    $hasInput = Test-Path -LiteralPath (Join-Path $test 'sample-1.in') -PathType Leaf
    $hasOutput = Test-Path -LiteralPath (Join-Path $test 'sample-1.out') -PathType Leaf
    if (-not ($hasInput -and $hasOutput)) {
        & $oj download --directory $test $task.url
        if ($LASTEXITCODE -ne 0) {
            throw "Sample download failed: $($task.url)"
        }
    }
}

if ($manifestChanged) {
    [System.IO.File]::WriteAllText($manifest, ($data | ConvertTo-Json -Depth 6))
}

Write-Host "Ready: $($data.tasks.Count) problems in $folder"
if ($PassThru) {
    $first = $data.tasks[0].directory
    $result = @{
        count = $data.tasks.Count
        firstFile = Join-Path (Join-Path $folder $first.path) $first.submit
    }
    Write-Output ('ATCODER_VIRTUAL_RESULT=' + ($result | ConvertTo-Json -Compress))
}
