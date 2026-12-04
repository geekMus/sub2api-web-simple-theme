/**
 * 本地导入助手的 PowerShell 源码
 * ------------------------------------------------------------------
 * 单文件、零依赖（Windows 自带 PowerShell）。网页通过 127.0.0.1:17890
 * 调用它完成"写本机配置"这一件浏览器做不到的事；配置内容仍由网页生成。
 *
 * 端点：
 *   GET  /ping   探测是否运行
 *   POST /import { target, mode, content, key? }
 *     mode = merge-json      按数组元素的 id 去重合并（WorkBuddy）
 *     mode = overwrite       备份原文件后覆盖（ZCode）
 *     mode = yaml-block      在 providers 下插入/替换指定块（DSH）
 */
export const LOCAL_AGENT_SCRIPT = String.raw`$ErrorActionPreference = 'Stop'
$Port = 17890
$UserHome = if ($env:BEICHEN_AGENT_HOME) { $env:BEICHEN_AGENT_HOME } else { $env:USERPROFILE }
$CRLF = [string][char]13 + [string][char]10

function Get-TargetConfig($target) {
  switch ($target) {
    'workbuddy' { return @{ path = (Join-Path $UserHome '.workbuddy\models.json'); dir = (Join-Path $UserHome '.workbuddy'); mode = 'merge-json' } }
    'zcode' { return @{ path = (Join-Path $UserHome '.zcode\v2\provider_config.json'); dir = (Join-Path $UserHome '.zcode\v2'); mode = 'overwrite' } }
    'dsh' {
      $profiles = Join-Path $UserHome '.dsh\profiles'
      $found = $null
      if (Test-Path $profiles) {
        $found = Get-ChildItem -Path $profiles -Recurse -Filter 'cordis.patch.yml' -ErrorAction SilentlyContinue | Select-Object -First 1
      }
      $path = if ($found) { $found.FullName } else { $null }
      return @{ path = $path; dir = (Join-Path $UserHome '.dsh'); mode = 'yaml-block' }
    }
    default { return $null }
  }
}

function Write-MergeJson($path, $content) {
  $parsed = $content | ConvertFrom-Json
  $list = @()
  if ($parsed -is [System.Array]) { $list = $parsed } else { $list = @($parsed) }
  $existing = @()
  if (Test-Path $path) {
    $raw = Get-Content $path -Raw -Encoding UTF8
    if ($raw -and $raw.Trim()) {
      $old = $raw | ConvertFrom-Json
      if ($old -is [System.Array]) { $existing = $old } else { throw '目标 JSON 不是数组，已停止写入' }
    }
  }
  $ids = @{}
  foreach ($e in $list) { $ids[[string]$e.id] = $true }
  $kept = @($existing | Where-Object { -not $ids.ContainsKey([string]$_.id) })
  $all = @($kept) + @($list)
  $parts = @()
  foreach ($item in $all) { $parts += ($item | ConvertTo-Json -Depth 20 -Compress) }
  [IO.File]::WriteAllText($path, '[' + ($parts -join ',') + ']', (New-Object Text.UTF8Encoding($false)))
  return ('已写入 ' + @($list).Count + ' 个模型')
}

function Write-Overwrite($path, $content) {
  if (Test-Path $path) {
    $bak = $path + '.bak-' + (Get-Date -Format 'yyyyMMddHHmmss')
    Copy-Item $path $bak -Force
  }
  [IO.File]::WriteAllText($path, $content, (New-Object Text.UTF8Encoding($false)))
  return '已写入配置'
}

function Write-YamlBlock($path, $content, $key) {
  if (-not $path) { throw '找不到 cordis.patch.yml，请先在 DeepSeek Harness 中完成初始化' }
  $rel = @($content -split '\r?\n' | Where-Object { $_ -ne '' })
  $lines = @(Get-Content $path -Encoding UTF8)
  $providerLine = -1
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '^\s*providers:\s*$') { $providerLine = $i; break }
  }
  if ($providerLine -lt 0) {
    if ($lines.Count -gt 0 -and $lines[$lines.Count - 1].Trim() -ne '') { $lines += '' }
    $lines += '- id: llm-pi-ai'
    $lines += "  name: '@deepseek-ai/dsh-llm-pi-ai'"
    $lines += '  config:'
    $lines += '    providers:'
    $lines += @($rel | ForEach-Object { '      ' + $_ })
  } else {
    $baseIndent = ($lines[$providerLine] -replace '^(\s*).*', '$1').Length
    $childIndent = $baseIndent + 2
    $childPad = ' ' * $childIndent
    $block = @($rel | ForEach-Object { $childPad + $_ })
    $existing = -1
    for ($i = $providerLine + 1; $i -lt $lines.Count; $i++) {
      if ($lines[$i].Trim() -eq '') { continue }
      $cur = ($lines[$i] -replace '^(\s*).*', '$1').Length
      if ($cur -le $baseIndent) { break }
      if ($lines[$i] -match ('^' + [regex]::Escape($childPad) + [regex]::Escape($key) + ':\s*$')) { $existing = $i; break }
    }
    if ($existing -ge 0) {
      $end = $lines.Count
      for ($i = $existing + 1; $i -lt $lines.Count; $i++) {
        if ($lines[$i].Trim() -eq '') { continue }
        $cur = ($lines[$i] -replace '^(\s*).*', '$1').Length
        if ($cur -le $childIndent) { $end = $i; break }
      }
      $before = @()
      if ($existing -gt 0) { $before = $lines[0..($existing - 1)] }
      $after = @()
      if ($end -lt $lines.Count) { $after = $lines[$end..($lines.Count - 1)] }
      $lines = @($before) + @($block) + @($after)
    } else {
      $at = $providerLine + 1
      $before = @()
      if ($at -gt 0) { $before = $lines[0..($at - 1)] }
      $after = @()
      if ($at -lt $lines.Count) { $after = $lines[$at..($lines.Count - 1)] }
      $lines = @($before) + @($block) + @($after)
    }
  }
  [IO.File]::WriteAllText($path, (($lines -join ([char]10)) + [char]10), (New-Object Text.UTF8Encoding($false)))
  return '已更新 cordis.patch.yml'
}

function Send-Response($stream, $code, $json, $origin) {
  $bytes = [Text.Encoding]::UTF8.GetBytes($json)
  $head = 'HTTP/1.1 ' + $code + ' OK' + $CRLF
  $head += 'Content-Type: application/json; charset=utf-8' + $CRLF
  if ($origin) {
    $head += 'Access-Control-Allow-Origin: ' + $origin + $CRLF
    $head += 'Access-Control-Allow-Methods: GET, POST, OPTIONS' + $CRLF
    $head += 'Access-Control-Allow-Headers: Content-Type' + $CRLF
    $head += 'Access-Control-Max-Age: 600' + $CRLF
  }
  $head += 'Content-Length: ' + $bytes.Length + $CRLF
  $head += 'Connection: close' + $CRLF + $CRLF
  $headBytes = [Text.Encoding]::ASCII.GetBytes($head)
  $stream.Write($headBytes, 0, $headBytes.Length)
  $stream.Write($bytes, 0, $bytes.Length)
  $stream.Flush()
}

function Test-AllowedOrigin($origin) {
  if (-not $origin) { return '' }
  if ($origin -match '^https?://[a-z0-9.-]+(:\d+)?$') { return $origin }
  return ''
}

$listener = [System.Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $Port)
try { $listener.Start() } catch { Write-Host ('端口 ' + $Port + ' 无法监听，助手可能已在运行。'); exit 1 }
Write-Host '北辰导入助手已启动：http://127.0.0.1:17890'
Write-Host '保持此窗口打开，网页上的「导入到 Agent」即可一键写入；关闭窗口即停止。'
Write-Host ''

while ($true) {
  $client = $listener.AcceptTcpClient()
  $origin = ''
  try {
    $stream = $client.GetStream()
    # 字节级读取：StreamReader 会缓冲 body，导致后续 Read 拿不到数据
    $buffer = New-Object IO.MemoryStream
    $chunk = New-Object byte[] 8192
    $headerEnd = -1
    while ($headerEnd -lt 0) {
      $n = $stream.Read($chunk, 0, $chunk.Length)
      if ($n -le 0) { break }
      $buffer.Write($chunk, 0, $n)
      $arr = $buffer.ToArray()
      for ($i = 0; $i -le $arr.Length - 4; $i++) {
        if ($arr[$i] -eq 13 -and $arr[$i + 1] -eq 10 -and $arr[$i + 2] -eq 13 -and $arr[$i + 3] -eq 10) { $headerEnd = $i; break }
      }
    }
    if ($headerEnd -lt 0) { $client.Close(); continue }
    $arr = $buffer.ToArray()
    $headerText = [Text.Encoding]::ASCII.GetString($arr, 0, $headerEnd)
    $headerLines = $headerText -split ([string][char]13 + [string][char]10)
    $requestLine = $headerLines[0]
    if (-not $requestLine) { $client.Close(); continue }
    $parts = $requestLine.Split(' ')
    $method = $parts[0]
    $path = $parts[1]
    $headers = @{}
    for ($i = 1; $i -lt $headerLines.Count; $i++) {
      $idx = $headerLines[$i].IndexOf(':')
      if ($idx -gt 0) { $headers[$headerLines[$i].Substring(0, $idx).Trim().ToLower()] = $headerLines[$i].Substring($idx + 1).Trim() }
    }
    $origin = Test-AllowedOrigin $headers['origin']

    if ($method -eq 'OPTIONS') {
      Send-Response $stream 204 '{}' $origin
      continue
    }
    if ($path -eq '/ping') {
      Send-Response $stream 200 '{"ok":true}' $origin
      continue
    }
    if ($path -ne '/import' -or $method -ne 'POST') {
      Send-Response $stream 404 '{"ok":false,"message":"not found"}' $origin
      continue
    }
    if (-not $origin) {
      Send-Response $stream 403 '{"ok":false,"message":"来源不被允许"}' ''
      continue
    }

    $contentLength = [int]$headers['content-length']
    if ($contentLength -le 0 -or $contentLength -gt 1048576) {
      Send-Response $stream 400 '{"ok":false,"message":"请求体大小不合法"}' $origin
      continue
    }
    $bodyBytes = New-Object System.Collections.Generic.List[byte]
    for ($i = $headerEnd + 4; $i -lt $arr.Length; $i++) { $bodyBytes.Add($arr[$i]) }
    while ($bodyBytes.Count -lt $contentLength) {
      $n = $stream.Read($chunk, 0, $chunk.Length)
      if ($n -le 0) { break }
      for ($i = 0; $i -lt $n; $i++) { $bodyBytes.Add($chunk[$i]) }
    }
    $body = [Text.Encoding]::UTF8.GetString($bodyBytes.ToArray(), 0, [Math]::Min($contentLength, $bodyBytes.Count)) | ConvertFrom-Json

    $target = [string]$body.target
    $mode = [string]$body.mode
    $content = [string]$body.content
    $key = if ($body.key) { [string]$body.key } else { 'beichen-api' }
    $cfg = Get-TargetConfig $target
    if (-not $cfg) { throw ('未知目标：' + $target) }
    if (-not (Test-Path $cfg.dir)) { throw ('未检测到客户端目录：' + $cfg.dir) }

    $message = switch ($mode) {
      'merge-json' { Write-MergeJson $cfg.path $content }
      'overwrite' { Write-Overwrite $cfg.path $content }
      'yaml-block' { Write-YamlBlock $cfg.path $content $key }
      default { throw ('未知写入模式：' + $mode) }
    }

    $payload = @{ ok = $true; message = [string]$message } | ConvertTo-Json -Compress
    Send-Response $stream 200 $payload $origin
    Write-Host ('[' + (Get-Date -Format 'HH:mm:ss') + '] ' + $target + '：' + $message)
  } catch {
    try { Send-Response $stream 500 (@{ ok = $false; message = $_.Exception.Message } | ConvertTo-Json -Compress) $origin } catch {}
  } finally {
    $client.Close()
  }
}
`
