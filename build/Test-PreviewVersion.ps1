param()
$ErrorActionPreference = 'Stop'
$sourceRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
. (Join-Path $sourceRoot 'scripts/Release-Common.ps1')
$catalog = @(Get-Content -LiteralPath (Join-Path $sourceRoot 'src/Gallery.Flourish.Blazor/Models/ChangeLog.json') -Raw | ConvertFrom-Json)
$nextPrefix = $catalog[0].version -replace '-preview$', ''
$publishedVersion = @($catalog | Where-Object { $_.version -notlike '*-preview' })[0].version
$publishedPrefix, $publishedSuffix = $publishedVersion -split '-', 2
$nextNumber = [version]$nextPrefix
$wrongPrefix = '{0}.{1}.{2}' -f $nextNumber.Major, $nextNumber.Minor, ($nextNumber.Build + 1)
$temporaryBase = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$fixtureRoot = Join-Path $temporaryBase ('flourish-preview-version-' + [Guid]::NewGuid().ToString('N'))
$checks = 0
function Assert([bool]$Condition, [string]$Message) {
    if (!$Condition) { throw $Message }
    $script:checks++
}
function Write-SourceVersion([string]$Prefix, [string]$Suffix = '') {
    $suffixElement = if ($Suffix) { '<VersionSuffix>' + [Security.SecurityElement]::Escape($Suffix) + '</VersionSuffix>' } else { '' }
    [IO.File]::WriteAllText((Join-Path $fixtureRoot 'Directory.Build.props'),
        '<Project><PropertyGroup><VersionPrefix>' + $Prefix + '</VersionPrefix>' + $suffixElement + '</PropertyGroup></Project>')
}
function Expect-Rejection([scriptblock]$Action, [string]$Message, [string]$ExpectedError) {
    $rejected = $false
    try { & $Action | Out-Null } catch {
        if ($ExpectedError -and $_.Exception.Message -notlike "*$ExpectedError*") { throw }
        $rejected = $true
    }
    Assert $rejected $Message
}
try {
    New-Item -ItemType Directory -Path $fixtureRoot | Out-Null
    $ReleaseRoot = $fixtureRoot
    $ReleaseSettings = @{ VersionProps = 'Directory.Build.props'; Packages = $ReleaseSettings.Packages }
    Write-SourceVersion $nextPrefix 'preview.portals.1'
    Assert ((Get-PackageVersion) -ceq ($nextPrefix + '-preview.portals.1')) 'Local package verification truncated the preview suffix.'
    Expect-Rejection { Get-ReleaseVersion } 'Public release preparation accepted preview source.'
    Expect-Rejection { Assert-ReleaseTag ('v' + $nextPrefix) } 'Public tag preparation accepted preview source.'
    Write-SourceVersion $publishedPrefix $publishedSuffix
    Assert ((Get-PackageVersion) -ceq $publishedVersion) 'Published package identity changed.'
    Assert ((Get-ReleaseVersion) -ceq $publishedVersion) 'Published source failed its version gate.'
    foreach ($suffix in @('alpha', 'alpha.2', 'beta', 'beta.1', 'release', 'release.144256', 'release.20261212034256')) {
        Write-SourceVersion $nextPrefix $suffix
        Assert ((Get-ReleaseVersion) -ceq "$nextPrefix-$suffix") "Public version gate rejected $suffix."
    }
    Write-SourceVersion $publishedPrefix
    Expect-Rejection { Assert-ReleaseTag ('v' + $publishedPrefix) } 'New tags accepted a bare version.'
    Write-SourceVersion $nextPrefix 'preview-alpha'
    Expect-Rejection { Get-ReleaseVersion } 'Public preparation accepted a channel embedded in another suffix.'
    Write-SourceVersion $nextPrefix 'preview..1'
    Expect-Rejection { Get-PackageVersion } 'An empty prerelease identifier was accepted.'
    Write-SourceVersion $nextPrefix 'preview.01'
    Expect-Rejection { Get-PackageVersion } 'A noncanonical numeric prerelease identifier was accepted.'

    $changelogCheck = Join-Path $sourceRoot 'build/Test-ChangeLog.ps1'
    $fixtureProps = Join-Path $fixtureRoot 'Directory.Build.props'
    Write-SourceVersion $nextPrefix 'preview.1'
    & $changelogCheck -VersionPropsPath $fixtureProps | Out-Null
    Assert $true 'Matching preview source should use the current next-version aggregate.'
    if ([version]$nextPrefix -ge [version]'1.5.1') {
        Write-SourceVersion $nextPrefix 'preview.portals.1'
        Expect-Rejection { & $changelogCheck -VersionPropsPath $fixtureProps } 'A named preview suffix was accepted.' 'numbered preview suffix'
    }
    Write-SourceVersion $publishedPrefix $publishedSuffix
    & $changelogCheck -VersionPropsPath $fixtureProps | Out-Null
    Assert $true 'Published source should retain the next-version aggregate.'
    Write-SourceVersion $nextPrefix 'release'
    Expect-Rejection { & $changelogCheck -VersionPropsPath $fixtureProps } 'An unrecorded suffixed release was accepted.'
    Write-SourceVersion $wrongPrefix 'preview.1'
    Expect-Rejection { & $changelogCheck -VersionPropsPath $fixtureProps } 'A source preview for the wrong aggregate version was accepted.'
    Write-SourceVersion $nextPrefix 'release.1'
    Expect-Rejection { & $changelogCheck -VersionPropsPath $fixtureProps } 'A non-preview suffix was mislabeled by the Gallery preview aggregate.'
    Write-SourceVersion $nextPrefix 'release.246000'
    Expect-Rejection { Get-ReleaseVersion } 'An invalid publication clock time was accepted.'
    Write-SourceVersion $nextPrefix 'release.044256'
    Expect-Rejection { Get-ReleaseVersion } 'A leading-zero NuGet release timestamp was accepted.'
    Write-SourceVersion $nextPrefix 'release.20260230094256'
    Expect-Rejection { Get-ReleaseVersion } 'An invalid publication date was accepted.'

    # Isolate the publication rules from NuGet availability and index propagation.
    function Invoke-RestMethod([string]$Uri, [int]$TimeoutSec) {
        if ($Uri -cnotmatch '^https://api\.nuget\.org/v3-flatcontainer/(?<id>[^/]+)/index\.json$' -or $TimeoutSec -le 0) {
            throw "Unexpected package query '$Uri'."
        }
        return @{ versions = $feed[$Matches.id] }
    }
    $firstAttempt = "$nextPrefix-release.144256"
    $retry = "$nextPrefix-release.144502"
    $feed = @{}
    $firstId = $ReleaseSettings.Packages[0].Id.ToLowerInvariant()
    $feed[$firstId] = @($firstAttempt, "$nextPrefix-preview.1")
    Expect-Rejection { Assert-NuGetReleaseBaselineOpen $firstAttempt } 'A partially uploaded attempt was reusable.' 'already exists'
    Assert-NuGetReleaseBaselineOpen $retry
    Assert $true 'A new timestamp should reopen a partially uploaded semantic version.'
    foreach ($package in $ReleaseSettings.Packages) { $feed[$package.Id.ToLowerInvariant()] = @($firstAttempt) }
    Expect-Rejection { Assert-NuGetReleaseBaselineOpen $retry } 'A complete release did not seal the semantic version.' 'already has the complete'
    Assert-NuGetReleaseBaselineOpen "$wrongPrefix-release.144502"
    Assert $true 'A complete release should leave the next semantic version available.'
    Write-Output "PASS preview package identity and public release channels: $checks checks."
} finally {
    $resolvedFixture = [IO.Path]::GetFullPath($fixtureRoot)
    if (!$resolvedFixture.StartsWith($temporaryBase.TrimEnd([IO.Path]::DirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase) -or
        [IO.Path]::GetFileName($resolvedFixture) -cnotmatch '^flourish-preview-version-[a-f0-9]{32}$') { throw 'Unexpected version fixture cleanup path.' }
    if (Test-Path -LiteralPath $resolvedFixture) { Remove-Item -LiteralPath $resolvedFixture -Recurse -Force }
}
