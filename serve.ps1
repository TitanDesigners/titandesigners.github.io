# ==========================================================================
# serve.ps1 - a tiny local web server for testing the site on this computer.
# Normally it only answers requests from this computer (localhost). Nothing
# is published to the internet. Stop it with Ctrl+C or by closing the window.
#
# Run from this folder:   powershell -ExecutionPolicy Bypass -File serve.ps1
# Then open:              http://localhost:8137/
#
# Phone testing on the same Wi-Fi:  add -Lan
#   powershell -ExecutionPolicy Bypass -File serve.ps1 -Lan
# This needs a one-time Windows setup (see README, "Test on your phone").
# Without -Lan, nothing changes: only this computer can see the site.
# ==========================================================================
param([int]$Port = 8137, [switch]$Lan)
$ErrorActionPreference = 'Stop'

$root = (Resolve-Path $PSScriptRoot).Path
$types = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'; '.json' = 'application/json; charset=utf-8'
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'
  '.webp' = 'image/webp'; '.avif' = 'image/avif'; '.woff2' = 'font/woff2'; '.ico' = 'image/x-icon'
  '.xml' = 'application/xml'; '.txt' = 'text/plain; charset=utf-8'; '.mp4' = 'video/mp4'
}

$listener = New-Object System.Net.HttpListener
if ($Lan) {
  $listener.Prefixes.Add("http://+:$Port/")
  try { $listener.Start() } catch {
    Write-Host "Could not open the server to the Wi-Fi. Has the one-time setup in the README been done? ($($_.Exception.Message))"
    exit 1
  }
  $ips = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -match '^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)' } | Select-Object -ExpandProperty IPAddress
  Write-Host "Titan Designers test server running (Ctrl+C to stop)"
  Write-Host "  On this computer:  http://localhost:$Port/"
  foreach ($ip in $ips) { Write-Host "  On your phone:     http://${ip}:$Port/   (same Wi-Fi only)" }
} else {
  $listener.Prefixes.Add("http://localhost:$Port/")
  $listener.Start()
  Write-Host "Titan Designers test server running at http://localhost:$Port/  (Ctrl+C to stop)"
}

try {
  while ($listener.IsListening) {
    $async = $listener.BeginGetContext($null, $null)
    while (-not $async.AsyncWaitHandle.WaitOne(500)) { }
    $ctx = $listener.EndGetContext($async)
    $res = $ctx.Response
    try {
      $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
      $path = [System.IO.Path]::GetFullPath((Join-Path $root $rel))
      if (-not $path.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { $path = $null }
      elseif (Test-Path $path -PathType Container) { $path = Join-Path $path 'index.html' }

      if ($path -and (Test-Path $path -PathType Leaf)) {
        $ext = [System.IO.Path]::GetExtension($path).ToLower()
        $res.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' }
        $res.Headers.Add('Cache-Control', 'no-cache')
        $bytes = [System.IO.File]::ReadAllBytes($path)
      } else {
        $res.StatusCode = 404
        $res.ContentType = 'text/html; charset=utf-8'   # the same page-not-found page as online
        $bytes = [System.IO.File]::ReadAllBytes((Join-Path $root '404.html'))
      }
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
      Write-Host ("{0} {1}" -f $res.StatusCode, $ctx.Request.Url.AbsolutePath)
    } catch {
      Write-Host "Error: $_"
    } finally {
      $res.Close()
    }
  }
} finally {
  $listener.Stop()
}
