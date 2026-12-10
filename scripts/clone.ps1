# Clone the product repositories into repos/. If a clone exists, fetch it and fast-forward its current branch.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$reposDir = Join-Path $root 'repos'
New-Item -ItemType Directory -Force $reposDir | Out-Null
foreach ($line in Get-Content (Join-Path $PSScriptRoot 'repos.txt')) {
    $repo = ($line -replace '#.*$', '').Trim()
    if (-not $repo) { continue }
    $dest = Join-Path $reposDir ($repo.Split('/')[-1])
    if (Test-Path (Join-Path $dest '.git')) {
        Write-Host "update $repo"
        git -C $dest fetch --prune
        git -C $dest pull --ff-only
        if ($LASTEXITCODE -ne 0) { Write-Host "  skip fast-forward for $repo (local changes or no upstream)" }
    } else {
        Write-Host "clone $repo"
        git clone "https://github.com/$repo.git" $dest
        if ($LASTEXITCODE -ne 0) { throw "git clone failed for $repo" }
    }
}
