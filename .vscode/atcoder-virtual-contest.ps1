param(
    [Parameter(Mandatory = $true)]
    [string]$Url,

    [string]$OutputRoot,

    [string]$FolderName,

    [switch]$PassThru
)

$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $PSScriptRoot
if (-not $OutputRoot) {
    $OutputRoot = $workspace
}
elseif (-not [System.IO.Path]::IsPathRooted($OutputRoot)) {
    $OutputRoot = Join-Path $workspace $OutputRoot
}
$OutputRoot = [System.IO.Path]::GetFullPath($OutputRoot)
if ($PassThru) {
    [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
}
function Read-OfficialContest([string]$Id) {
    $temporary = Join-Path ([System.IO.Path]::GetTempPath()) ("atcoder-metadata-" + [guid]::NewGuid().ToString())
    $contestFolder = Join-Path $temporary $Id
    $metadata = Join-Path $contestFolder 'contest.acc.json'
    New-Item -ItemType Directory -Path $temporary | Out-Null
    Push-Location -LiteralPath $temporary
    try {
        & acc new $Id --choice none --no-template --no-tests --contest-dirname-format '{ContestID}' | Out-Host
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $metadata -PathType Leaf)) {
            throw "Cannot read the AtCoder tasks for $Id. Check that the problems are available."
        }
        return Get-Content -LiteralPath $metadata -Raw -Encoding UTF8 | ConvertFrom-Json
    } finally {
        Pop-Location
        if (Test-Path -LiteralPath $metadata -PathType Leaf) {
            Remove-Item -LiteralPath $metadata
        }
        foreach ($directory in @($contestFolder, $temporary)) {
            if ((Test-Path -LiteralPath $directory -PathType Container) -and
                -not (Get-ChildItem -LiteralPath $directory -Force | Select-Object -First 1)) {
                Remove-Item -LiteralPath $directory
            }
        }
    }
}

$official = $false
if ($Url -match '^https://kenkoooo\.com/atcoder/#/contest/show/(?<id>[0-9a-f-]{36})(?:[?].*)?$') {
    $contestId = [guid]::Parse($Matches.id).ToString()
    $contestUrl = "https://kenkoooo.com/atcoder/#/contest/show/$contestId"
    $apiUrl = "https://kenkoooo.com/atcoder/internal-api/contest/get/$contestId"
    $contest = Invoke-RestMethod -Uri $apiUrl -TimeoutSec 30
    if ($contest.info.id -ne $contestId -or -not $contest.problems.Count) {
        throw 'The virtual contest has no accessible problem list.'
    }
    $contestTitle = $contest.info.title
} elseif ($Url -match '^https://atcoder\.jp/contests/(?<id>[a-z0-9][a-z0-9_-]*)(?:[/?#][^\s]*)?$' -or
          $Url -match '^(?<id>[a-z0-9][a-z0-9_-]*)$') {
    $official = $true
    $contestId = $Matches.id.ToLowerInvariant()
    $contestUrl = "https://atcoder.jp/contests/$contestId"
    $officialData = Read-OfficialContest $contestId
    if ($officialData.contest.id -ne $contestId -or -not $officialData.tasks.Count) {
        throw "No accessible tasks for $contestId. Check whether the contest problems are available."
    }
    $contestTitle = $officialData.contest.title
} else {
    throw 'Enter an AtCoder contest ID or a contest URL.'
}

$invalidCharacters = [regex]::Escape((-join [System.IO.Path]::GetInvalidFileNameChars()))
$reservedName = '^(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9]|CONIN\$|CONOUT\$)(\.|$)'
$explicitName = -not [string]::IsNullOrWhiteSpace($FolderName)
if ($explicitName) {
    $FolderName = $FolderName.Trim()
    if ($FolderName -match "[$invalidCharacters]" -or $FolderName.EndsWith('.') -or $FolderName -match $reservedName) {
        throw 'Enter a single valid folder name.'
    }
} else {
    $FolderName = ($contestTitle -replace "[$invalidCharacters]", '_').Trim(' ', '.')
    if (-not $FolderName -or $FolderName -match $reservedName) {
        $FolderName = "atcoder-$contestId"
    }
}
$folder = Join-Path $OutputRoot $FolderName
$manifest = Join-Path $folder 'contest.acc.json'

if (Test-Path -LiteralPath $folder) {
    $existing = if (Test-Path -LiteralPath $manifest -PathType Leaf) {
        Get-Content -LiteralPath $manifest -Raw -Encoding UTF8 | ConvertFrom-Json
    }
    $isEmptyFolder = (Test-Path -LiteralPath $folder -PathType Container) -and
        -not (Get-ChildItem -LiteralPath $folder -Force | Select-Object -First 1)
    if (([string]$existing.contest.url -split '\?', 2)[0].TrimEnd('/') -ne $contestUrl -and -not $isEmptyFolder) {
        if ($explicitName) {
            throw "The destination already contains other files: $folder"
        }
        $folder = Join-Path $OutputRoot "$FolderName-$contestId"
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

$writeManifest = $false
if (Test-Path -LiteralPath $manifest -PathType Leaf) {
    $data = Get-Content -LiteralPath $manifest -Raw -Encoding UTF8 | ConvertFrom-Json
    if (([string]$data.contest.url -split '\?', 2)[0].TrimEnd('/') -ne $contestUrl) {
        throw "A different contest is registered in $manifest"
    }
    if ($official) {
        $knownIds = @($data.tasks | ForEach-Object id)
        $missingTasks = @($officialData.tasks | Where-Object { $_.id -notin $knownIds })
        if ($missingTasks.Count) {
            $data.tasks = @($data.tasks) + $missingTasks
            $writeManifest = $true
        }
    }
} elseif ($official) {
    $data = $officialData
    $writeManifest = $true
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
    $data = @{ contest = @{ id = $FolderName; title = $contestTitle; url = $contestUrl }; tasks = @($tasks) }
    $writeManifest = $true
}

if ($official) {
    foreach ($task in $data.tasks) {
        if (-not $task.directory) {
            $label = $task.label.ToLowerInvariant()
            if ($label -notmatch '^[a-z0-9][a-z0-9_-]*$' -or $label -match $reservedName) {
                $label = $task.id
            }
            $task | Add-Member -Force -NotePropertyName directory -NotePropertyValue @{
                path = $label; testdir = 'test'; submit = 'main.py'
            }
            $writeManifest = $true
        }
    }
}
if ($writeManifest) {
    New-Item -ItemType Directory -Path $folder -Force | Out-Null
    [System.IO.File]::WriteAllText($manifest, ($data | ConvertTo-Json -Depth 6))
}

foreach ($task in $data.tasks) {
    $problemFolder = Join-Path $folder $task.directory.path
    New-Item -ItemType Directory -Path $problemFolder -Force | Out-Null
    $destination = Join-Path $problemFolder $task.directory.submit
    if (-not (Test-Path -LiteralPath $destination -PathType Leaf)) {
        Copy-Item -LiteralPath $template -Destination $destination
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

Write-Host "Ready: $($data.tasks.Count) problems in $folder"
if ($PassThru) {
    $first = $data.tasks[0].directory
    $result = @{
        count = $data.tasks.Count
        folder = $folder
        firstFile = Join-Path (Join-Path $folder $first.path) $first.submit
    }
    Write-Output ('ATCODER_VIRTUAL_RESULT=' + ($result | ConvertTo-Json -Compress))
}
