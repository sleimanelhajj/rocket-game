# Render the verified local Kokoro model and original score. See broadcast-audio.md.
param(
    [Parameter(Mandatory)] [string] $OutputDirectory,
    [Parameter(Mandatory)] [string] $Model,
    [Parameter(Mandatory)] [string] $VoiceDirectory,
    [string] $Python = 'python'
)
$ErrorActionPreference = 'Stop'
& $Python -B (Join-Path $PSScriptRoot 'narrator.py') $Model $VoiceDirectory $OutputDirectory
if ($LASTEXITCODE -ne 0) { throw 'Broadcast mix failed.' }
