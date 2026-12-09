# monitor.ps1 - the window that shows what the tool server does: the activity log, live. Opened on demand from the tray icon menu ("Show activity log").
# It only shows: closing it changes nothing. It follows the log while the server process lives, then says "server stopped" and closes itself.
param([string]$LogFile, [int]$ServerPid, [long]$StartAt = 0, [string]$Title = "SAP tool - activity")
$Host.UI.RawUI.WindowTitle = $Title
$utf8 = New-Object System.Text.UTF8Encoding($false)
$script:position = $StartAt
function Show {
    $stream = [System.IO.File]::Open($LogFile, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
    if ($stream.Length -gt $script:position) {
        $stream.Position = $script:position
        $bytes = New-Object byte[] ($stream.Length - $script:position)
        $null = $stream.Read($bytes, 0, $bytes.Length)
        $script:position = $stream.Length
        Write-Host -NoNewline $utf8.GetString($bytes)
    }
    $stream.Dispose()
}
while (Get-Process -Id $ServerPid -ErrorAction SilentlyContinue) { Show; Start-Sleep -Milliseconds 500 }
Show
Write-Host "server stopped"
Start-Sleep -Seconds 3
