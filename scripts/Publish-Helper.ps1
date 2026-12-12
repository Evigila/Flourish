param(
    [ValidateSet('Prepare', 'Publish')][string]$Mode = 'Prepare',
    [switch]$SkipBuild,
    [string]$ReleaseNotesFile,
    [string]$ConfirmedTag
)
. (Join-Path $PSScriptRoot 'Release-Common.ps1')
function Assert-CleanMaster {
    $status = @(& git -C $ReleaseRoot status --porcelain)
    if ($LASTEXITCODE -ne 0 -or $status.Count) { throw 'Release requires a clean working tree, including untracked files.' }
    $branch = & git -C $ReleaseRoot branch --show-current
    if ($LASTEXITCODE -ne 0 -or $branch -ne 'master') { throw 'Release requires the master branch.' }
}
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
}
& (Join-Path $ReleaseRoot 'build/Test-ChangeLog.ps1')
& (Join-Path $PSScriptRoot 'Test-Release.ps1') -VerifyOnly:$SkipBuild
if ($Mode -eq 'Prepare') { return }
Assert-CleanMaster
Invoke-ReleaseCommand 'git' @('-C', $ReleaseRoot, 'fetch', 'origin', 'master', '--tags')
$head = & git -C $ReleaseRoot rev-parse HEAD
$remote = & git -C $ReleaseRoot rev-parse origin/master
if ($head -ne $remote) { throw 'Publish requires HEAD to equal origin/master. Commit and push reviewed changes first.' }
& (Join-Path $ReleaseRoot 'build/Test-ChangeLog.ps1')
$tag = 'v' + (Get-ReleaseVersion)
Assert-ReleaseTag $tag
& git -C $ReleaseRoot rev-parse --verify "refs/tags/$tag" 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) { throw "Tag '$tag' already exists. Choose a new version rather than replacing it." }
Assert-MasterBuildPassed $head
Assert-NuGetReleaseBaselineOpen (Get-ReleaseVersion)
Write-Host "Repository: $ReleaseRoot"
Write-Host "Commit: $head"
Write-Host "This will create and push $tag. The GitHub nuget environment will control Trusted Publishing."
$answer = if ($ConfirmedTag) { $ConfirmedTag } else { Read-Host "Type $tag to confirm" }
if ($answer -cne $tag) { throw 'Release cancelled; no tag was created.' }
Invoke-ReleaseCommand 'git' @('-C', $ReleaseRoot, 'tag', '-a', $tag, '--cleanup=verbatim', '-F', $ReleaseNotesFile)
Invoke-ReleaseCommand 'git' @('-C', $ReleaseRoot, 'push', 'origin', "refs/tags/$tag")
Write-Host "Pushed $tag. Monitor the Build, test, and publish workflow; no API key is used locally."
