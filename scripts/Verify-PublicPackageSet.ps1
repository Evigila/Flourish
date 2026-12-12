param(
    [string]$Version,
    [ValidateRange(1, 60)][int]$WaitMinutes = 10
)
. (Join-Path $PSScriptRoot 'Release-Common.ps1')
if (!$Version) { $Version = Get-ReleaseVersion }
if ($Version -cnotmatch "^$VersionPrefixPattern-$ReleaseSuffixPattern$") { throw "Invalid release version '$Version'." }

$directory = Join-Path $ReleaseRoot "artifacts/public-nuget/$Version/$([Guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Path $directory -Force | Out-Null
$pending = @($ReleaseSettings.Packages)
$deadline = [datetime]::UtcNow.AddMinutes($WaitMinutes)
do {
    $pending = @(foreach ($package in $pending) {
        $id = $package.Id.ToLowerInvariant()
        $uri = "https://api.nuget.org/v3-flatcontainer/$id/$Version/$id.$Version.nupkg"
        $file = Join-Path $directory "$($package.Id).$Version.nupkg"
        $response = Invoke-WebRequest -Uri $uri -OutFile "$file.partial" -PassThru -SkipHttpErrorCheck -TimeoutSec 30
        if ($response.StatusCode -eq 200) {
            Move-Item -LiteralPath "$file.partial" -Destination $file
        } elseif ($response.StatusCode -in @(404, 429, 500, 502, 503, 504)) {
            $package
        } else {
            throw "NuGet package download returned HTTP $($response.StatusCode) for $($package.Id) $Version."
        }
    })
    if (!$pending.Count) { break }
    if ([datetime]::UtcNow -lt $deadline) { Start-Sleep -Seconds 15 }
} while ([datetime]::UtcNow -lt $deadline)

if ($pending.Count) { throw "Still waiting for $Version on NuGet.org: $($pending.Id -join ', ')." }
& (Join-Path $PSScriptRoot 'Verify-PackageSet.ps1') -PackageDirectory $directory -Version $Version
Write-Host "Verified public downloads for all $($ReleaseSettings.Packages.Count) packages at $directory."
