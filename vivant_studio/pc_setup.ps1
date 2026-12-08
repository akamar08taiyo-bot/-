# 自宅PC（Windows）用：導入 → ChatGPTログイン → 画像生成 → 動画化 を一括で実行。
# 追加課金なし（APIキーは使わない）。利用上限に当たったら解除時刻まで待って自動で再開します。
# 使い方：vivant_studio フォルダで PowerShell を開き   powershell -ExecutionPolicy Bypass -File .\pc_setup.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Remove-Item Env:OPENAI_API_KEY -ErrorAction SilentlyContinue   # 有料APIに切り替わらないように
Remove-Item Env:OPENAI_BASE_URL -ErrorAction SilentlyContinue

function Need($cmd, $hint) { if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { Write-Host "【要導入】$cmd : $hint"; exit 1 } }
Need node   "winget install OpenJS.NodeJS.LTS"
Need python "winget install Python.Python.3.12"
Need ffmpeg "winget install ffmpeg"

if (-not (Get-Command codex -ErrorAction SilentlyContinue)) { npm install -g @openai/codex@latest }
codex --version

if (-not ((codex login status 2>&1 | Out-String) -match "(?i)chatgpt")) {
  Write-Host "ChatGPT でログインします。表示されるコードをスマホ（またはブラウザ）で承認してください。"
  codex login --device-auth
}
codex login status

python -m pip install --quiet --upgrade numpy pillow
python -m studio.cli seed | Out-Null
python -m studio.cli images episodes/kaoru --render --wait-on-limit   # 待機中はスリープしないよう自動で要求
Write-Host "完成。out\kaoru\ の最新フォルダに preview.mp4 と qc_report.md があります。"
