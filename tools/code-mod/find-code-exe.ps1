# 找到正在运行的 MiniMax Code 主进程的可执行文件路径。
# 只认主进程（命令行里没有 --type=），排除 GPU / 渲染 / 崩溃处理等子进程。
# 同时把路径写进 %TEMP%\mavis-code-exe.txt（UTF-8 无 BOM），供 run-node.cmd 读取；
# stdout 也打一份，方便人工在 PowerShell 里直接看。
$ErrorActionPreference = 'SilentlyContinue'
$p = Get-CimInstance Win32_Process |
  Where-Object { $_.Name -like 'MiniMax Code*' -and $_.CommandLine -notlike '*--type=*' } |
  Select-Object -First 1
if ($p -and $p.ExecutablePath) {
  $out = Join-Path $env:TEMP 'mavis-code-exe.txt'
  [System.IO.File]::WriteAllText($out, $p.ExecutablePath, (New-Object System.Text.UTF8Encoding $false))
  Write-Output $p.ExecutablePath
}
