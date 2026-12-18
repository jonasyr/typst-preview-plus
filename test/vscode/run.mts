/**
 * Runs the extension in a real VS Code with Tinymist. Needs a display (on CI `xvfb-run -a npm run test:vscode`) and
 * touches neither the VS Code nor the settings of the user: everything lies in a temporary folder. Runs with Node alone,
 * so it uses only types that can be stripped.
 *
 * VSCODE_VERSION (default: stable) and TINYMIST_VERSION (default: newest) choose the versions, SUITE runs one suite.
 */
import { spawn, spawnSync } from "node:child_process";
import { closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { downloadAndUnzipVSCode, resolveCliArgsFromVSCodeExecutablePath } from "@vscode/test-electron";
import { build } from "esbuild";

interface Start {
  /** File in `suite/`. */
  suite: string;
  settings?: Record<string, unknown>;
  /** Run with a Tinymist whose preview page lacks an id that we need. */
  changedTinymist?: boolean;
  /** Also put a copy of a fixture into a folder of this name in the workspace. */
  folder?: string;
}

/** Every entry is a VS Code of its own, because Tinymist keeps its preview page for as long as the window lives. */
const STARTS: Start[] = [
  { suite: "page" },
  { suite: "opening" },
  { suite: "reading" },
  { suite: "paths", folder: "Über uns & Test" },
  { suite: "changedPage", changedTinymist: true },
  { suite: "otherPreviewer", settings: { "tinymist.previewer": "myriad-dreamin.tinymist" } },
  { suite: "htmlTarget", settings: { "tinymist.exportTarget": "html" } },
];

const SETTINGS = {
  "extensions.autoUpdate": false,
  "telemetry.telemetryLevel": "off",
  "workbench.secondarySideBar.defaultVisibility": "hidden",
  "workbench.startupEditor": "none",
};

/** Last line of a suite that ran to its end. */
const DONE = "# done\n";
const START_TIMEOUT_MS = 8 * 60_000;
const ROOT = path.resolve(import.meta.dirname, "../..");
const CACHE = path.join(ROOT, ".vscode-test");
const LOGS = path.join(CACHE, "logs");
const TINYMIST = "myriad-dreamin.tinymist";

/**
 * The environment without the variables that lead to the files of the user or, started from a terminal in VS Code, to
 * the open window.
 */
function cleanEnvironment(folder: string): NodeJS.ProcessEnv {
  const own = Object.entries(process.env).filter(
    ([name]) => !name.startsWith("VSCODE_") && name !== "ELECTRON_RUN_AS_NODE" && !/^XDG_(CONFIG|CACHE|DATA|STATE)_HOME$/.test(name),
  );
  const [home, temp] = [path.join(folder, "home"), path.join(folder, "temp")];
  mkdirSync(home, { recursive: true });
  mkdirSync(temp, { recursive: true });
  return { ...Object.fromEntries(own), HOME: home, TMPDIR: temp, TMP: temp, TEMP: temp };
}

function installTinymist(code: string, folder: string, env: NodeJS.ProcessEnv): string {
  const [cli, ...args] = resolveCliArgsFromVSCodeExecutablePath(code, { reuseMachineInstall: true });
  const version = process.env.TINYMIST_VERSION;
  const extensions = path.join(folder, "extensions");
  let problem = "";
  for (let attempt = 0; attempt < 3; attempt += 1) { // the Marketplace does not always answer
    const result = spawnSync(
      cli!,
      [
        ...args,
        "--install-extension", version ? `${TINYMIST}@${version}` : TINYMIST,
        "--extensions-dir", extensions, "--user-data-dir", path.join(folder, "install"),
      ],
      { env, encoding: "utf8", shell: process.platform === "win32" },
    );
    const installed = result.status === 0 && readdirSync(extensions).find((name) => name.startsWith(TINYMIST));
    if (installed) return path.join(extensions, installed);
    problem = `${result.error ?? ""}${result.stdout}${result.stderr}`;
  }
  throw new Error(`Tinymist could not be installed:\n${problem}`);
}

/**
 * Renames the id `typst-app` in the installed copy, as if Tinymist had changed its page. The page lies in the language
 * server, uncompressed; a name of the same length keeps the program intact, and as the styles and scripts of the page are
 * renamed too, Tinymist's own preview goes on working.
 */
function changePage(tinymist: string): void {
  const binary = path.join(tinymist, "out", process.platform === "win32" ? "tinymist.exe" : "tinymist");
  const content = readFileSync(binary);
  let count = 0;
  for (let at = content.indexOf("typst-app"); at >= 0; at = content.indexOf("typst-app", at + 1)) {
    content.write("typst-new", at, "latin1");
    count += 1;
  }
  if (!count) throw new Error(`No preview page in ${binary}: the test needs another way to change it.`);
  writeFileSync(binary, content);
  // A changed program has no valid signature any more, and macOS does not start it.
  if (process.platform === "darwin") spawnSync("codesign", ["--force", "--sign", "-", binary]);
}

function writeWorkspace(folder: string, nested?: string): void {
  mkdirSync(folder);
  for (const name of ["paper.typ", "sizes.typ"]) cpSync(path.join(ROOT, "test/fixtures", name), path.join(folder, name));
  // Long enough that a place in the middle is outside the first screen; paragraph n stands in line 2n + 1.
  const paragraphs = Array.from({ length: 200 }, (_, i) => `Entry number ${i + 1} of the tide book.`);
  writeFileSync(path.join(folder, "tides.typ"), `#set text(font: "Libertinus Serif", size: 16pt)\n\n${paragraphs.join("\n\n")}\n`);
  if (nested) {
    mkdirSync(path.join(folder, nested));
    cpSync(path.join(ROOT, "test/fixtures/paper.typ"), path.join(folder, nested, "paper.typ"));
  }
  writeFileSync(path.join(folder, "notes.md"), "Not a Typst file.\n");
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/** Runs one suite and returns whether all of its tests passed. */
async function runSuite(code: string, folder: string, start: Start): Promise<boolean> {
  const base = path.join(folder, start.suite);
  const user = path.join(base, "user");
  const logs = path.join(LOGS, start.suite);
  mkdirSync(path.join(user, "User"), { recursive: true });
  mkdirSync(logs, { recursive: true });
  writeFileSync(path.join(user, "User", "settings.json"), JSON.stringify({ ...SETTINGS, ...start.settings }));
  const workspace = path.join(base, "workspace");
  writeWorkspace(workspace, start.folder);

  let extensions = path.join(folder, "extensions");
  if (start.changedTinymist) {
    const copy = path.join(base, "extensions");
    cpSync(extensions, copy, { recursive: true });
    changePage(path.join(copy, readdirSync(copy).find((name) => name.startsWith(TINYMIST))!));
    extensions = copy;
  }

  const port = await freePort();
  const results = path.join(base, "results.txt");
  writeFileSync(results, "");
  const output = openSync(path.join(logs, "output.log"), "w");
  console.log(`\n${start.suite}`);
  const child = spawn(
    code,
    [
      workspace,
      `--user-data-dir=${user}`, `--extensions-dir=${extensions}`, `--remote-debugging-port=${port}`,
      `--extensionDevelopmentPath=${ROOT}`, `--extensionTestsPath=${path.join(CACHE, "suite", start.suite)}`,
      "--disable-workspace-trust", "--disable-updates", "--skip-welcome", "--skip-release-notes", "--no-sandbox",
      "--disable-gpu-sandbox", "--password-store=basic", "--use-mock-keychain",
    ],
    {
      env: { ...cleanEnvironment(folder), TPP_PORT: String(port), TPP_RESULTS: results, TPP_LOGS: logs },
      stdio: ["ignore", output, output],
    },
  );

  // The suite writes a line as soon as a test has ended.
  let shown = 0;
  const show = () => {
    const text = readFileSync(results, "utf8");
    process.stdout.write(text.slice(shown).replace(DONE, ""));
    shown = text.length;
  };
  const showing = setInterval(show, 300);
  let late = false;
  const timeout = setTimeout(() => {
    late = true;
    child.kill("SIGKILL");
  }, START_TIMEOUT_MS);
  const exit = await new Promise((resolve) => {
    child.once("error", resolve);
    child.once("exit", resolve);
  });
  clearInterval(showing);
  clearTimeout(timeout);
  closeSync(output);
  show();

  const passed = exit === 0 && readFileSync(results, "utf8").endsWith(DONE);
  if (passed) {
    rmSync(logs, { recursive: true, force: true });
  } else {
    if (existsSync(path.join(user, "logs"))) cpSync(path.join(user, "logs"), path.join(logs, "vscode"), { recursive: true });
    console.log(`  ${late ? "VS Code was stopped because it took too long" : `VS Code ended with ${exit}`}; logs: ${logs}`);
  }
  return passed;
}

async function main(): Promise<void> {
  const starts = STARTS.filter(({ suite }) => !process.env.SUITE || suite === process.env.SUITE);
  if (!starts.length) throw new Error(`There is no suite ${process.env.SUITE}.`);
  rmSync(LOGS, { recursive: true, force: true });
  await build({
    entryPoints: STARTS.map(({ suite }) => path.join(ROOT, "test/vscode/suite", `${suite}.ts`)),
    outdir: path.join(CACHE, "suite"),
    bundle: true,
    platform: "node",
    format: "cjs",
    sourcemap: "inline",
    external: ["vscode", "@playwright/test"],
    logLevel: "warning",
  });

  const code = await downloadAndUnzipVSCode({
    version: process.env.VSCODE_VERSION || "stable",
    cachePath: CACHE,
    reporter: { report: ({ stage }) => stage === "downloading" || console.log(`VS Code: ${stage}`), error: console.error },
    timeout: 60_000,
  });
  const folder = mkdtempSync(path.join(tmpdir(), "tpp-"));
  try {
    const tinymist = installTinymist(code, folder, cleanEnvironment(folder));
    console.log(`${path.basename(path.dirname(code))}, ${path.basename(tinymist)}`);
    let failed = 0;
    for (const start of starts) if (!(await runSuite(code, folder, start))) failed += 1;
    console.log(failed ? `\n${failed} of ${starts.length} suites failed` : `\nAll ${starts.length} suites passed`);
    process.exitCode = failed ? 1 : 0;
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
}

await main();
