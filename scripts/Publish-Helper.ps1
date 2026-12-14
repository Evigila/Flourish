param(
    [ValidateSet('Prepare', 'Publish')][string]$Mode = 'Prepare',
    [switch]$SkipBuild,
    [switch]$PushMaster,
    [switch]$DeferGitPush,
    [string]$ArtifactsPath,
    [string]$ReleaseNotesFile,
    [string]$ConfirmedTag
)
. (Join-Path $PSScriptRoot 'Release-Common.ps1')
$nuGetSource = 'https://api.nuget.org/v3/index.json'
$encryptedKeyFile = Join-Path $env:LOCALAPPDATA 'Flourish/NuGetPublishKey.xml'
function Assert-CleanMaster {
    $status = @(& git -C $ReleaseRoot status --porcelain)
    if ($LASTEXITCODE -ne 0 -or $status.Count) { throw 'Release requires a clean working tree, including untracked files.' }
    $branch = & git -C $ReleaseRoot branch --show-current
    if ($LASTEXITCODE -ne 0 -or $branch -ne 'master') { throw 'Release requires the master branch.' }
}
function Assert-LocalNuGetCredential {
    if (![string]::IsNullOrWhiteSpace($env:NUGET_API_KEY)) { return }
    if (Test-Path -LiteralPath $encryptedKeyFile -PathType Leaf) {
        $key = Import-Clixml -LiteralPath $encryptedKeyFile
        if ($key -is [Security.SecureString] -and $key.Length) { return }
        throw "The Windows-encrypted NuGet key file is empty or invalid: $encryptedKeyFile."
    }
    $userConfig = Join-Path $env:APPDATA 'NuGet/NuGet.Config'
    if (Test-Path -LiteralPath $userConfig -PathType Leaf) {
        [xml]$settings = [IO.File]::ReadAllText($userConfig)
        foreach ($entry in $settings.SelectNodes('/configuration/apikeys/add')) {
            if ($entry.GetAttribute('key').TrimEnd('/') -in @($nuGetSource, 'https://www.nuget.org', 'https://www.nuget.org/api/v2/package') -and
                ![string]::IsNullOrWhiteSpace($entry.GetAttribute('value'))) { return }
        }
    }
    throw 'Configure a scoped local NuGet.org API key before publishing.'
}
if ($DeferGitPush -and $PushMaster) { throw "Choose either PushMaster or DeferGitPush." }
if ($Mode -eq 'Publish') {
    if ($SkipBuild) { throw 'Publication requires full release verification from the clean release checkout.' }
    Assert-CleanMaster
    if (!$ReleaseNotesFile -or !(Test-Path -LiteralPath $ReleaseNotesFile -PathType Leaf)) {
        throw 'Publish requires the approved release title and notes in ReleaseNotesFile.'
    }
    $ReleaseNotesFile = (Resolve-Path -LiteralPath $ReleaseNotesFile).Path
    if ([string]::IsNullOrWhiteSpace([IO.File]::ReadAllText($ReleaseNotesFile))) {
        throw 'The approved release notes file is empty.'
    }
    Assert-LocalNuGetCredential
    $verifiedCommit = & git -C $ReleaseRoot rev-parse HEAD
    if ($LASTEXITCODE -ne 0) { throw 'Cannot determine the commit to verify.' }
    $version = Get-ReleaseVersion
    $tag = "v$version"
    if ($ConfirmedTag -and $ConfirmedTag -cne $tag) { throw "The approved tag must be '$tag'." }
    Invoke-ReleaseCommand 'git' @('-C', $ReleaseRoot, 'fetch', 'origin', 'master', '--tags')
    Assert-ReleaseTag $tag $verifiedCommit -BeforePush:($PushMaster -or $DeferGitPush)
    if (& git -C $ReleaseRoot tag --list $tag) { throw "Tag '$tag' already exists. Choose a new version rather than replacing it." }
    Assert-NuGetReleaseBaselineOpen $version
}
& (Join-Path $ReleaseRoot 'build/Test-ChangeLog.ps1')
$existingKey = $env:NUGET_API_KEY
try {
    [Environment]::SetEnvironmentVariable('NUGET_API_KEY', $null, 'Process')
    & (Join-Path $PSScriptRoot 'Test-Release.ps1') -VerifyOnly:$SkipBuild -ArtifactsPath $ArtifactsPath
} finally {
    [Environment]::SetEnvironmentVariable('NUGET_API_KEY', $existingKey, 'Process')
}
if ($Mode -eq 'Prepare') { return }
Assert-CleanMaster
Invoke-ReleaseCommand 'git' @('-C', $ReleaseRoot, 'fetch', 'origin', 'master', '--tags')
$head = & git -C $ReleaseRoot rev-parse HEAD
$remote = & git -C $ReleaseRoot rev-parse origin/master
if ($head -cne $verifiedCommit) { throw 'The checkout changed during local verification.' }
if ($head -cne $remote -and !($PushMaster -or $DeferGitPush)) { throw 'Publish requires HEAD to equal origin/master. Use PushMaster to advance it after verification.' }
Assert-ReleaseTag $tag $head -BeforePush:($PushMaster -or $DeferGitPush)
if (& git -C $ReleaseRoot tag --list $tag) { throw "Tag '$tag' already exists. Choose a new version rather than replacing it." }
Assert-NuGetReleaseBaselineOpen $version
$packageDirectory = Join-Path $ReleaseRoot 'artifacts/packages'
& (Join-Path $PSScriptRoot 'Verify-PackageSet.ps1') -PackageDirectory $packageDirectory -Version $version
$packages = @($ReleaseSettings.Packages | ForEach-Object {
    Get-FileHash -LiteralPath (Join-Path $packageDirectory "$($_.Id).$version.nupkg") -Algorithm SHA256
})
$evidenceDirectory = Join-Path $ReleaseRoot 'artifacts/release-evidence'
New-Item -ItemType Directory -Path $evidenceDirectory -Force | Out-Null
$evidencePath = Join-Path $evidenceDirectory "$version.json"
[ordered]@{
    version = $version
    tag = $tag
    sourceCommit = $head
    verifiedAtUtc = [datetime]::UtcNow.ToString('o')
    releaseNotesSha256 = (Get-FileHash -LiteralPath $ReleaseNotesFile -Algorithm SHA256).Hash
    verifiedBy = 'scripts/Test-Release.ps1'
    packages = @($packages | ForEach-Object {
        @{ name = [IO.Path]::GetFileName($_.Path); sha256 = $_.Hash }
    })
} | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $evidencePath -Encoding UTF8
Write-Host "Repository: $ReleaseRoot"
Write-Host "Commit: $head"
Write-Host "Verified package evidence: $evidencePath"
if ($DeferGitPush) {
    Write-Host "This will publish the six verified packages directly to NuGet.org and create $tag locally after verification."
} else {
    Write-Host "This will push the verified source if needed, push $tag, and publish the six verified packages directly to NuGet.org."
}
$answer = if ($ConfirmedTag) { $ConfirmedTag } else { Read-Host "Type $tag to confirm" }
if ($answer -cne $tag) { throw 'Release cancelled; no tag was created.' }
if (!$DeferGitPush -and $head -cne $remote) {
    Invoke-ReleaseCommand 'git' @('-C', $ReleaseRoot, 'push', 'origin', 'HEAD:refs/heads/master')
    Invoke-ReleaseCommand 'git' @('-C', $ReleaseRoot, 'fetch', 'origin', 'master')
    if ((& git -C $ReleaseRoot rev-parse origin/master) -cne $head) { throw 'Remote master changed after publication verification.' }
}
if (!$DeferGitPush) {
    Assert-ReleaseTag $tag $head
    Invoke-ReleaseCommand 'git' @('-C', $ReleaseRoot, 'tag', '-a', $tag, '--cleanup=verbatim', '-F', $ReleaseNotesFile)
    Invoke-ReleaseCommand 'git' @('-C', $ReleaseRoot, 'push', 'origin', "refs/tags/$tag")
}
try {
    if ([string]::IsNullOrWhiteSpace($existingKey) -and (Test-Path -LiteralPath $encryptedKeyFile -PathType Leaf)) {
        $key = Import-Clixml -LiteralPath $encryptedKeyFile
        $env:NUGET_API_KEY = ConvertFrom-SecureString -SecureString $key -AsPlainText
    }
    foreach ($package in $packages) {
        if ((Get-FileHash -LiteralPath $package.Path -Algorithm SHA256).Hash -cne $package.Hash) {
            throw "Verified package bytes changed: $($package.Path)."
        }
        Invoke-ReleaseCommand 'dotnet' @('nuget', 'push', $package.Path, '--source', $nuGetSource, '--no-symbols')
    }
} finally {
    [Environment]::SetEnvironmentVariable('NUGET_API_KEY', $existingKey, 'Process')
}
Write-Host "NuGet accepted the six $version uploads. Waiting for the public packages."
& (Join-Path $PSScriptRoot 'Verify-PublicPackageSet.ps1') -Version $version

if ($DeferGitPush) {
    Assert-CleanMaster
    if ((& git -C $ReleaseRoot rev-parse HEAD) -cne $head) { throw 'The checkout changed during publication.' }
    Invoke-ReleaseCommand 'git' @('-C', $ReleaseRoot, 'tag', '-a', $tag, '--cleanup=verbatim', '-F', $ReleaseNotesFile)
    Write-Host "Verified $tag on NuGet.org. The source and annotated tag are ready to push."
}