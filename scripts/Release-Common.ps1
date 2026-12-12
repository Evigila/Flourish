Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$ReleaseRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$ReleaseSettings = Import-PowerShellDataFile (Join-Path $PSScriptRoot 'ReleaseSettings.psd1')
$VersionPrefixPattern = '(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)'
$ReleaseTimestampPattern = '(?:(?:1[0-9]|2[0-3])[0-5][0-9][0-5][0-9]|[1-9][0-9]{7}(?:[01][0-9]|2[0-3])[0-5][0-9][0-5][0-9])'
$ReleaseSuffixPattern = "(?:release(?:\.$ReleaseTimestampPattern)?|(?:alpha|beta)(?:\.[1-9]\d*)?)"
function Test-ReleaseTimestamp([string]$Timestamp) {
    if ($Timestamp -cnotmatch "^$ReleaseTimestampPattern$") { return $false }
    if ($Timestamp.Length -eq 6) { return $true }
    $parsed = [datetime]::MinValue
    return [datetime]::TryParseExact($Timestamp, 'yyyyMMddHHmmss', [Globalization.CultureInfo]::InvariantCulture,
        [Globalization.DateTimeStyles]::None, [ref]$parsed)
}
function Get-PackageVersion([string]$VersionPropsPath = (Join-Path $ReleaseRoot $ReleaseSettings.VersionProps)) {
    [xml]$props = Get-Content -LiteralPath $VersionPropsPath -Raw
    $prefix = [string]($props.Project.PropertyGroup | ForEach-Object { $_.VersionPrefix } | Where-Object { $_ } | Select-Object -First 1)
    $suffix = [string]($props.SelectNodes('/Project/PropertyGroup/VersionSuffix') | ForEach-Object { $_.InnerText } | Where-Object { $_ } | Select-Object -First 1)
    if ($prefix -cnotmatch "^$VersionPrefixPattern$") { throw "VersionPrefix '$prefix' must be a canonical three-part version." }
    if ([string]::IsNullOrEmpty($suffix)) { return $prefix }
    if ($suffix -cnotmatch '^[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*$' -or
        @($suffix.Split('.') | Where-Object { $_ -cmatch '^0\d+$' }).Count) {
        throw "Invalid prerelease VersionSuffix '$suffix'."
    }
    return "$prefix-$suffix"
}
function Get-ReleaseVersion {
    $version = Get-PackageVersion
    if ($version -cnotmatch "^$VersionPrefixPattern(?:-$ReleaseSuffixPattern)?$") {
        throw "Source version '$version' is not a supported public release channel. Build and verify local preview packages explicitly."
    }
    if ($version -cmatch '-release\.(?<time>[0-9]+)$' -and !(Test-ReleaseTimestamp $Matches.time)) {
        throw "Source version '$version' must use a valid publication date and time."
    }
    return $version
}
function Invoke-ReleaseCommand([string]$File, [string[]]$Arguments) {
    & $File @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$File failed with exit code $LASTEXITCODE." }
}
function Assert-ReleaseTag([string]$Tag, [string]$Commit = 'HEAD') {
    $version = Get-ReleaseVersion
    if ($version -cnotmatch "^$VersionPrefixPattern-$ReleaseSuffixPattern$") {
        throw "New release tags require an alpha, beta or release suffix."
    }
    if ($Tag -cne "v$version") { throw "Tag '$Tag' must match the full package version as 'v$version'." }
    $baseline, $suffix = $version -split '-', 2
    if ([version]$baseline -ge [version]'1.5.0' -and $suffix -ceq 'release') {
        throw "Formal releases starting at 1.5.0 require a publication timestamp."
    }
    if ($suffix -cmatch '^release\.(?<time>[0-9]+)$') {
        $timestamp = [long]$Matches.time
        foreach ($previous in @(& git -C $ReleaseRoot tag --list "v$baseline-release.*")) {
            if ($previous -cne $Tag -and $previous -cmatch "^v$VersionPrefixPattern-release\.(?<time>$ReleaseTimestampPattern)$" -and
                [long]$Matches.time -ge $timestamp) {
                throw "Release timestamp in '$Tag' must advance beyond '$previous'."
            }
        }
    }
    & git -C $ReleaseRoot merge-base --is-ancestor $Commit origin/master
    if ($LASTEXITCODE -ne 0) { throw "Release commit '$Commit' must be contained in origin/master." }
    foreach ($preview in @(& git -C $ReleaseRoot tag --list "v$baseline-preview.*")) {
        & git -C $ReleaseRoot merge-base --is-ancestor "$preview^{}" $Commit
        if ($LASTEXITCODE -ne 0) { throw "Release '$Tag' must include '$preview'." }
    }
}
function Assert-NuGetReleaseBaselineOpen([string]$Version) {
    if ($Version -cnotmatch "^(?<baseline>$VersionPrefixPattern)-release\.$ReleaseTimestampPattern$") { return }
    $baseline = $Matches.baseline
    $published = @{}
    foreach ($package in $ReleaseSettings.Packages) {
        $id = $package.Id.ToLowerInvariant()
        $index = Invoke-RestMethod -Uri "https://api.nuget.org/v3-flatcontainer/$id/index.json" -TimeoutSec 30
        foreach ($available in $index.versions) {
            if ($available -ceq $Version) { throw "$($package.Id) $Version already exists. A failed attempt requires a new timestamp." }
            if ($available -cmatch "^$([regex]::Escape($baseline))-release(?:\.$ReleaseTimestampPattern)?$") {
                if (!$published.ContainsKey($available)) { $published[$available] = 0 }
                $published[$available]++
            }
        }
    }
    foreach ($available in $published.Keys) {
        if ($published[$available] -eq $ReleaseSettings.Packages.Count) {
            throw "NuGet already has the complete $available release. Select the next semantic version before publishing."
        }
    }
}
function Assert-MasterBuildPassed([string]$Commit) {
    if ($Commit -cnotmatch '^[0-9a-f]{40}$') { throw "Invalid release commit '$Commit'." }
    $api = 'https://api.github.com/repos/Evigila/Flourish/actions/workflows/build.yml/runs'
    $query = "$($api)?branch=master&event=push&head_sha=$Commit"
    $response = Invoke-RestMethod -Uri $query -TimeoutSec 30 -Headers @{
        'Accept' = 'application/vnd.github+json'
        'User-Agent' = 'Flourish-release-verification'
    }
    $run = $response.workflow_runs | Where-Object { $_.head_sha -ceq $Commit } | Select-Object -First 1
    if (!$run) { throw "No GitHub master build found for $Commit. Wait for the build before tagging." }
    if ($run.status -ne 'completed' -or $run.conclusion -ne 'success') {
        throw "GitHub master build for $Commit must pass before tagging. $($run.html_url)"
    }
    Write-Host "Verified GitHub master build for $Commit. $($run.html_url)"
}
