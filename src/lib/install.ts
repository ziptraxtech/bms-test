// One-line setup for the field agent: install, connect and start, served at /install.sh and /install.ps1.
//   macOS / Linux:  curl -fsSL <APP_URL>/install.sh | sh
//   Windows:        irm <APP_URL>/install.ps1 | iex
// The command is the same for every laptop. A laptop that isn't connected yet opens /connect/<code> in the browser
// and the signed-in user clicks Connect; one that is connected just updates and starts. The agent lives in its own
// folder (~/.zipsure-agent), so it never touches the system Python. An older one-time pairing code can still be
// passed (sh -s -- CODE, or $env:ZS_CODE) for machines with no browser at hand.

export const AGENT_PACKAGE = "git+https://github.com/ziptraxtech/bms-test.git#subdirectory=agent";

export const appServer = () => (process.env.APP_URL || "https://zipsureai.com/cybersafe").replace(/\/$/, "");

export function installCommands(server: string, code = "") {
  return code ? {
    unix: `curl -fsSL ${server}/install.sh | sh -s -- ${code}`,
    windows: `$env:ZS_CODE="${code}"; irm ${server}/install.ps1 | iex`,
  } : {
    unix: `curl -fsSL ${server}/install.sh | sh`,
    windows: `irm ${server}/install.ps1 | iex`,
  };
}

export function installSh(server: string): string {
  return `#!/bin/sh
# Zipsure field agent: install, connect and start.  Usage: curl -fsSL ${server}/install.sh | sh
set -e
SERVER="${server}"
PKG="${AGENT_PACKAGE}"
DIR="\${ZIPSURE_HOME:-$HOME/.zipsure-agent}"
CODE="$(printf '%s' "\${1:-}" | tr '[:lower:]' '[:upper:]')"

say() { printf '\\n\\033[1m%s\\033[0m\\n' "$*"; }
fail() { printf '\\n\\033[31m%s\\033[0m\\n' "$*" >&2; exit 1; }

if [ -n "$CODE" ] && ! printf '%s' "$CODE" | grep -Eq '^[A-Z2-9]{8}$'; then
  fail "That pairing code doesn't look right. Copy the command again from Zipsure -> Field agents."
fi

PY=""
for c in python3 python; do
  if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)' 2>/dev/null; then PY="$c"; break; fi
done
[ -n "$PY" ] || fail "Python 3.9 or newer is needed. Install it from https://www.python.org/downloads/ and run this command again."
command -v git >/dev/null 2>&1 || fail "git is needed. On a Mac run: xcode-select --install   On Linux: sudo apt install git"

say "1/2  Installing the Zipsure agent in $DIR"
[ -x "$DIR/bin/python" ] || "$PY" -m venv "$DIR" || fail "Could not create $DIR. On Debian or Ubuntu run: sudo apt install python3-venv"
"$DIR/bin/python" -m pip install -q --disable-pip-version-check --upgrade pip >/dev/null 2>&1 || true
"$DIR/bin/python" -m pip uninstall -q -y zipsure-agent >/dev/null 2>&1 || true
"$DIR/bin/python" -m pip install -q --disable-pip-version-check "zipsure-agent[ble] @ $PKG" \\
  || "$DIR/bin/python" -m pip install -q --disable-pip-version-check "zipsure-agent @ $PKG" \\
  || fail "The install failed. Check the internet connection and run the command again."
mkdir -p "$HOME/.local/bin" 2>/dev/null && ln -sf "$DIR/bin/zipsure-agent" "$HOME/.local/bin/zipsure-agent" 2>/dev/null || true
echo "Installed $("$DIR/bin/zipsure-agent" --version)"

if [ -n "$CODE" ]; then
  "$DIR/bin/zipsure-agent" pair --server "$SERVER" --code "$CODE" || fail "Pairing failed. Run the command again without the code and click Connect in the browser."
fi

say "2/2  Starting. Leave this window open on site; press Ctrl+C to stop."
echo "Next time, start it with:  $DIR/bin/zipsure-agent run"
# Not connected yet? "run --server" opens the approval page first. Piped through curl, stdin is the script itself,
# so the answers to "Run this test?" are read from the terminal instead.
if (exec </dev/tty) 2>/dev/null; then exec "$DIR/bin/zipsure-agent" run --server "$SERVER" </dev/tty; else exec "$DIR/bin/zipsure-agent" run --server "$SERVER"; fi
`;
}

export function installPs1(server: string): string {
  return `# Zipsure field agent: install, connect and start.
# Usage (PowerShell):  irm ${server}/install.ps1 | iex
$ErrorActionPreference = "Stop"
$Server = "${server}"
$Pkg = "${AGENT_PACKAGE}"
$Dir = Join-Path $HOME ".zipsure-agent"
$Code = "$env:ZS_CODE".Trim().ToUpper()
Remove-Item Env:ZS_CODE -ErrorAction SilentlyContinue

function Fail($m) { Write-Host ""; Write-Host $m -ForegroundColor Red; throw $m }
if ($Code -and $Code -notmatch '^[A-Z2-9]{8}$') { Fail "That pairing code doesn't look right. Copy the command again from Zipsure -> Field agents." }

$Py = $null; $PyArgs = @()
if (Get-Command py -ErrorAction SilentlyContinue) { $Py = "py"; $PyArgs = @("-3") }
elseif (Get-Command python -ErrorAction SilentlyContinue) { $Py = "python" }
if (-not $Py) { Fail "Python 3.9 or newer is needed. Install it from https://www.python.org/downloads/ (tick 'Add python.exe to PATH') and run this again." }
& $Py @PyArgs -c "import sys; sys.exit(0 if sys.version_info >= (3, 9) else 1)"
if ($LASTEXITCODE -ne 0) { Fail "Python 3.9 or newer is needed. Install it from https://www.python.org/downloads/ and run this again." }
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Fail "git is needed. Install it from https://git-scm.com/download/win and run this again." }

Write-Host "1/2  Installing the Zipsure agent in $Dir" -ForegroundColor Cyan
if (-not (Test-Path "$Dir\\Scripts\\python.exe")) { & $Py @PyArgs -m venv $Dir }
$VPy = "$Dir\\Scripts\\python.exe"
& $VPy -m pip uninstall -q -y zipsure-agent 2>$null | Out-Null
& $VPy -m pip install -q --disable-pip-version-check "zipsure-agent[ble] @ $Pkg"
if ($LASTEXITCODE -ne 0) { & $VPy -m pip install -q --disable-pip-version-check "zipsure-agent @ $Pkg" }
if ($LASTEXITCODE -ne 0) { Fail "The install failed. Check the internet connection and run the command again." }
$Agent = "$Dir\\Scripts\\zipsure-agent.exe"

if ($Code) {
  & $Agent pair --server $Server --code $Code
  if ($LASTEXITCODE -ne 0) { Fail "Pairing failed. Run the command again without the code and click Connect in the browser." }
}

Write-Host "2/2  Starting. Leave this window open on site; press Ctrl+C to stop." -ForegroundColor Cyan
Write-Host "Next time, start it with:  & '$Agent' run"
# Not connected yet? "run --server" opens the approval page in the browser first.
& $Agent run --server $Server
`;
}
