// lib/utils/dockerRunner.js
/* eslint-disable no-console */
const { spawn, spawnSync } = require("child_process");
const os = require("os");
const fs = require("fs");
const path = require("path");
const { getSelfHostedDir } = require("../configManager");

/**
 * ---------------------------
 *  Platform / Docker helpers
 * ---------------------------
 */

function isWSL() {
  try {
    if (os.platform() !== "linux") return false;
    if (!fs.existsSync("/proc/version")) return false;
    const v = fs.readFileSync("/proc/version", "utf8");
    return /Microsoft/i.test(v);
  } catch {
    return false;
  }
}

function isWindows() {
  return os.platform() === "win32";
}

function trySpawnOk(cmd, args = []) {
  try {
    const res = spawnSync(cmd, args, { stdio: "ignore" });
    return res.status === 0;
  } catch {
    return false;
  }
}

/**
 * Docker CLI detection:
 * 1) Prefer "docker compose"
 * 2) If not available, try "docker-compose"
 * 3) On Windows without native docker, fall back to WSL
 */
function detectDockerCLI() {
  const hasDockerComposeV2 = trySpawnOk("docker", ["compose", "version"]);
  const hasDockerComposeV1 = !hasDockerComposeV2 && trySpawnOk("docker-compose", ["version"]);

  if (hasDockerComposeV2) {
    return { mode: "native", bin: "docker", composeSubcmd: "compose" };
  }
  if (hasDockerComposeV1) {
    return { mode: "native", bin: "docker-compose", composeSubcmd: null };
  }

  if (isWindows()) {
    const hasWSL = trySpawnOk("wsl.exe", ["-l"]);
    if (hasWSL) {
      const v2 = trySpawnOk("wsl.exe", ["-e", "bash", "-lc", "docker compose version >/dev/null 2>&1"]);
      if (v2) return { mode: "wsl", bin: "wsl.exe", composeSubcmd: "compose" };

      const v1 = trySpawnOk("wsl.exe", ["-e", "bash", "-lc", "docker-compose version >/dev/null 2>&1"]);
      if (v1) return { mode: "wsl", bin: "wsl.exe", composeSubcmd: null };
    }
  }

  return { mode: "native", bin: "docker", composeSubcmd: "compose" };
}

/**
 * Find compose file:
 * - docker-compose.yml / .yaml
 * - compose.yml / .yaml
 * - May be overridden with COMPOSE_FILE env (supports multiple files)
 */
function findComposeFiles(dir) {
  const envFiles = process.env.COMPOSE_FILE;
  if (envFiles) {
    const parts = envFiles.split(path.delimiter).map(x => x.trim()).filter(Boolean);
    return parts.map(p => (path.isAbsolute(p) ? p : path.join(dir, p)));
  }

  const candidates = [
    "docker-compose.yml",
    "docker-compose.yaml",
    "compose.yml",
    "compose.yaml",
  ];

  const found = candidates
    .map(f => path.join(dir, f))
    .filter(f => fs.existsSync(f));
  return found;
}

function ensureComposeDir(dir) {
  if (!dir) throw new Error("selfHostedDir is not set. Please use config:set with --self-hosted-dir.");
  const files = findComposeFiles(dir);
  if (!files.length) {
    throw new Error(`No compose file found. Expected one of: docker-compose.yml/.yaml or compose.yml/.yaml (dir: ${dir})`);
  }
  return files;
}

/**
 * Windows path → WSL path conversion (C:\Users\... → /mnt/c/Users/...)
 */
function toWSLPath(p) {
  try {
    const res = spawnSync("wsl.exe", ["-e", "bash", "-lc", `wslpath -a "${p.replace(/"/g, '\\"')}"`], { encoding: "utf8" });
    if (res.status === 0 && res.stdout) {
      return res.stdout.trim();
    }
  } catch {}
  if (/^[A-Za-z]:\\/.test(p)) {
    const drive = p[0].toLowerCase();
    return "/mnt/" + drive + p.slice(2).replace(/\\/g, "/");
  }
  return p.replace(/\\/g, "/");
}

/**
 * Common spawn wrapper:
 *  - capture: true → return stdout/stderr as string
 *  - timeoutMs: kill after timeout
 *  - env: pass extra environment vars
 */
function spawnWithOptions(cmd, args, { cwd, capture = false, timeoutMs, env, shell = false } = {}) {
  return new Promise((resolve, reject) => {
    const stdio = capture ? ["ignore", "pipe", "pipe"] : "inherit";
    const child = spawn(cmd, args, { cwd, stdio, env: { ...process.env, ...env }, shell });

    let stdout = "";
    let stderr = "";
    let timeout;

    if (capture) {
      if (child.stdout) child.stdout.on("data", d => (stdout += d.toString()));
      if (child.stderr) child.stderr.on("data", d => (stderr += d.toString()));
    }

    if (timeoutMs && Number.isFinite(timeoutMs)) {
      timeout = setTimeout(() => {
        try { child.kill("SIGKILL"); } catch {}
        reject(new Error(`Command timed out after ${timeoutMs} ms: ${cmd} ${args.join(" ")}`));
      }, timeoutMs);
    }

    child.on("error", (err) => {
      if (timeout) clearTimeout(timeout);
      reject(err);
    });
    child.on("close", (code) => {
      if (timeout) clearTimeout(timeout);
      if (code === 0) resolve({ code, stdout: capture ? stdout : undefined, stderr: capture ? stderr : undefined });
      else {
        const err = new Error(`Command failed (exit ${code}): ${cmd} ${args.join(" ")}`);
        err.code = code;
        err.stdout = stdout;
        err.stderr = stderr;
        reject(err);
      }
    });
  });
}

/**
 * Compose command builder
 */
function buildComposeCmdArgs(cli, subArgs, { composeFiles = [], mode }) {
  if (cli.composeSubcmd) {
    const args = [cli.composeSubcmd];
    composeFiles.forEach(f => { args.push("-f", f); });
    return { cmd: cli.bin, args: [...args, ...subArgs], mode };
  }
  const args = [];
  composeFiles.forEach(f => { args.push("-f", f); });
  return { cmd: cli.bin, args: [...args, ...subArgs], mode };
}

/**
 * Check if web service is up. If not, autoUp=true will start it.
 */
async function ensureWebUp({ dir, cli, composeFiles, autoUp = false, capture = false, timeoutMs }) {
  let psArgs = ["ps", "web"];
  let useJson = false;

  const jsonProbe = await spawnWithOptions(
    cli.bin,
    buildComposeCmdArgs(cli, ["ps", "web", "--format", "json"], { composeFiles, mode: cli.mode }).args,
    { cwd: dir, capture: true, timeoutMs: 5000 }
  ).then(() => true).catch(() => false);

  if (jsonProbe) {
    psArgs = ["ps", "web", "--format", "json"];
    useJson = true;
  }

  let statusOutput = "";
  try {
    const { cmd, args } = buildComposeCmdArgs(cli, psArgs, { composeFiles, mode: cli.mode });
    const res = await spawnWithOptions(cmd, args, { cwd: dir, capture: true, timeoutMs: timeoutMs || 15000 });
    statusOutput = res.stdout || "";
  } catch (e) {
    if (!autoUp) throw e;
  }

  let running = false;
  if (useJson && statusOutput) {
    try {
      const arr = JSON.parse(statusOutput);
      const s = Array.isArray(arr) ? arr[0] : arr;
      const state = s?.State || s?.state || "";
      running = /running/i.test(state);
    } catch { /* noop */ }
  } else {
    running = /Up\b/i.test(statusOutput);
  }

  if (!running) {
    if (!autoUp) {
      throw new Error("Sentry 'web' service is not running. Please start it with 'docker compose up -d web' or enable autoUp.");
    }
    const upArgs = ["up", "-d", "web"];
    const { cmd, args } = buildComposeCmdArgs(cli, upArgs, { composeFiles, mode: cli.mode });
    await spawnWithOptions(cmd, args, { cwd: dir, capture, timeoutMs });
  }
}

/**
 * For WSL mode, run "cd <dir> && docker compose ..." in a single command
 */
function buildWSLBash(cmdString, dir) {
  const wslDir = toWSLPath(dir);
  return ["-e", "bash", "-lc", `cd "${wslDir}" && ${cmdString}`];
}

/**
 * -----------------------------------
 *  PUBLIC API: runSentryAdmin / Shell
 * -----------------------------------
 */

/**
 * Runs Sentry admin commands inside Docker.
 * @param {string[]} sentryArgs e.g., ["createproject", orgSlug, projectSlug]
 * @param {object} opts
 *  - cwdOverride?: string
 *  - capture?: boolean
 *  - timeoutMs?: number
 *  - env?: Record<string,string>
 *  - autoUp?: boolean
 */
async function runSentryAdmin(sentryArgs, opts = {}) {
  const dir = opts.cwdOverride || getSelfHostedDir();
  const composeFiles = ensureComposeDir(dir);
  const cli = detectDockerCLI();

  const baseSubArgs = ["run", "--rm", "web", "sentry", ...sentryArgs];

  let cmd, args;
  const { cmd: cc, args: ca } = buildComposeCmdArgs(cli, baseSubArgs, { composeFiles, mode: cli.mode });

  if (cli.mode === "wsl") {
    const composed = `${cc} ${ca.map(a => (/\s/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)).join(" ")}`;
    cmd = "wsl.exe";
    args = buildWSLBash(composed, dir);
    return (await spawnWithOptions(cmd, args, { capture: opts.capture, timeoutMs: opts.timeoutMs, env: opts.env })).code;
  }

  const res = await spawnWithOptions(cc, ca, { cwd: dir, capture: opts.capture, timeoutMs: opts.timeoutMs, env: opts.env });
  return res.code;
}

/**
 * Runs Python code inside Django shell.
 * @param {string} pythonCode  Python code to execute
 * @param {object} opts
 *  - cwdOverride?: string
 *  - capture?: boolean
 *  - timeoutMs?: number
 *  - env?: Record<string,string>
 *  - autoUp?: boolean
 *  - runMode?: "inline" | "heredoc"
 */
async function runSentryDjangoShell(pythonCode, opts = {}) {
  const dir = opts.cwdOverride || getSelfHostedDir();
  const composeFiles = ensureComposeDir(dir);
  const cli = detectDockerCLI();

  await ensureWebUp({ dir, cli, composeFiles, autoUp: !!opts.autoUp, capture: opts.capture, timeoutMs: opts.timeoutMs });

  let subArgsInline = ["exec", "-T", "web", "sentry", "django", "shell", "-c", pythonCode];

  const heredocScript =
`cat > /tmp/__cli_admin_script.py <<'PYCODE'
${pythonCode}
PYCODE
python /tmp/__cli_admin_script.py; rc=$?
rm -f /tmp/__cli_admin_script.py
exit $rc`;

  let cmd, args;

  if (opts.runMode === "heredoc") {
    const subArgsHD = ["exec", "-T", "web", "bash", "-lc", heredocScript];
    const built = buildComposeCmdArgs(cli, subArgsHD, { composeFiles, mode: cli.mode });

    if (cli.mode === "wsl") {
      const composed = `${built.cmd} ${built.args.map(a => (/\s/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)).join(" ")}`;
      cmd = "wsl.exe";
      args = buildWSLBash(composed, dir);
    } else {
      cmd = built.cmd;
      args = built.args;
    }
  } else {
    const built = buildComposeCmdArgs(cli, subArgsInline, { composeFiles, mode: cli.mode });
    if (cli.mode === "wsl") {
      const composed = `${built.cmd} ${built.args.map(a => (/\s/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)).join(" ")}`;
      cmd = "wsl.exe";
      args = buildWSLBash(composed, dir);
    } else {
      cmd = built.cmd;
      args = built.args;
    }
  }

  const res = await spawnWithOptions(cmd, args, {
    cwd: cli.mode === "wsl" ? undefined : dir,
    capture: opts.capture,
    timeoutMs: opts.timeoutMs,
    env: opts.env,
  });

  return opts.capture ? { code: res.code, stdout: res.stdout || "", stderr: res.stderr || "" } : res.code;
}

module.exports = {
  runSentryAdmin,
  runSentryDjangoShell,
  _internal: {
    detectDockerCLI,
    ensureComposeDir,
    findComposeFiles,
    toWSLPath,
    spawnWithOptions,
    buildComposeCmdArgs,
    ensureWebUp,
  },
};
