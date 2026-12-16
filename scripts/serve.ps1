# Tiny local web server for previewing the site on this computer only.
# Run:  powershell -ExecutionPolicy Bypass -File scripts\serve.ps1
# Then open http://localhost:8080/ in your browser. Press Ctrl+C to stop.
param([int]$Port = 8080)

$root = Split-Path -Parent $PSScriptRoot
$types = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'; '.json' = 'application/json; charset=utf-8'
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'
  '.webp' = 'image/webp'; '.avif' = 'image/avif'; '.woff2' = 'font/woff2'
  '.xml' = 'application/xml'; '.txt' = 'text/plain; charset=utf-8'; '.ico' = 'image/x-icon'
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Serving $root at http://localhost:$Port/  (Ctrl+C to stop)"

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $res = $ctx.Response
    try {
      $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
      $file = Join-Path $root $path
      if (Test-Path -LiteralPath $file -PathType Container) { $file = Join-Path $file 'index.html' }
      $full = [IO.Path]::GetFullPath($file)
      [byte[]]$bytes = $null
      if ($full.StartsWith($root) -and (Test-Path -LiteralPath $full -PathType Leaf)) {
        $bytes = [IO.File]::ReadAllBytes($full)
        $ext = [IO.Path]::GetExtension($full).ToLower()
        $res.ContentType = 'application/octet-stream'
        if ($types.ContainsKey($ext)) { $res.ContentType = $types[$ext] }
        $res.StatusCode = 200
      } else {
        $notFound = Join-Path $root '404.html'
        if (Test-Path -LiteralPath $notFound) { $bytes = [IO.File]::ReadAllBytes($notFound) }
        else { $bytes = [Text.Encoding]::UTF8.GetBytes('Not found') }
        $res.ContentType = 'text/html; charset=utf-8'
        $res.StatusCode = 404
      }
      $res.Headers.Add('Cache-Control', 'no-store')
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } catch {
      Write-Host "Request failed: $($_.Exception.Message)"
    } finally {
      try { $res.Close() } catch {}
    }
  }
} finally { $listener.Stop() }
