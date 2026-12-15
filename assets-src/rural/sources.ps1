# Run from project root. Cache the CC0 masters outside Git and verify every file.
$ErrorActionPreference = 'Stop'
$headers = @{ 'User-Agent'='Highland scenery texture preparation (local development)' }
$cache = Join-Path $env:TEMP 'highland-rural'
New-Item -ItemType Directory -Force -Path $cache | Out-Null
$catalog = Invoke-RestMethod -Uri https://api.polyhaven.com/assets?t=textures -Headers $headers
$records = foreach ($id in 'roof_09','roof_slates_02','rustic_stone_wall','white_plaster_rough_02','brown_planks_05','brick_wall_001','worn_asphalt','gravel_road') {

    $data = Invoke-RestMethod -Uri "https://api.polyhaven.com/files/$id" -Headers $headers
    foreach ($map in 'Diffuse','nor_gl','arm') {
        $resolution = if ($id -eq 'worn_asphalt' -and $map -eq 'Diffuse') {'4k'} else {'2k'}
        $meta = $data.$map.$resolution.jpg
        if (!$meta.url) { throw "Missing $id $map" }
        $target = Join-Path $cache "$id-$map-$resolution.jpg"
        Write-Host $target
        if (!(Test-Path $target) -or (Get-FileHash -LiteralPath $target -Algorithm MD5).Hash -ne $meta.md5) {
            Invoke-WebRequest -Headers $headers -Uri $meta.url -OutFile $target -MaximumRetryCount 2
            if ((Get-FileHash -LiteralPath $target -Algorithm MD5).Hash -ne $meta.md5) { throw "Checksum error $id" }
        }
        [ordered]@{ id=$id; authors=$catalog.$id.authors; map=$map; url=$meta.url; md5=$meta.md5 }
    }
}
ConvertTo-Json $records | Set-Content -Encoding utf8 -LiteralPath (Join-Path $PSScriptRoot 'sources.json')
