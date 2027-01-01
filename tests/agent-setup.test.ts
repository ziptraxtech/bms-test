import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseAgentNetwork } from "../src/lib/products/agentNetwork.ts";
import { installCommands, installPs1, installSh } from "../src/lib/install.ts";
import { normaliseCode, showCode, validCode } from "../src/lib/connect.ts";

const server = "https://bms-test-orcin.vercel.app";

test("agent network reports keep only private addresses and sane ranges", () => {
  const ok = { ip: "192.168.1.4", cidr: "192.168.1.0/24", gateway: "192.168.1.1", neighbours: ["192.168.1.1", "192.168.1.9"] };
  assert.deepEqual(parseAgentNetwork(ok), ok);
  assert.deepEqual(parseAgentNetwork({ ...ok, gateway: "" })?.gateway, "");
  assert.equal(parseAgentNetwork({ ...ok, neighbours: ["8.8.8.8"] }), null);
  assert.equal(parseAgentNetwork({ ...ok, cidr: "10.0.0.0/8" }), null);
  assert.equal(parseAgentNetwork({ ...ok, ip: "52.66.10.20" }), null);
  assert.equal(parseAgentNetwork({ ...ok, neighbours: Array(65).fill("192.168.1.9") }), null);
  assert.equal(parseAgentNetwork(undefined), null);
  assert.equal(parseAgentNetwork({}), null);
});

test("the setup command is the same for every laptop; the browser does the connecting", () => {
  const c = installCommands(server);
  assert.equal(c.unix, `curl -fsSL ${server}/install.sh | sh`);
  assert.equal(c.windows, `irm ${server}/install.ps1 | iex`);
  assert.match(installSh(server), /run --server "\$SERVER"/);
  assert.match(installPs1(server), /run --server \$Server/);
});

test("connect codes are matched however they are typed", () => {
  assert.equal(showCode("ZQ4BSNY9"), "ZQ4B-SNY9");
  assert.equal(normaliseCode(" zq4b-sny9 "), "ZQ4BSNY9");
  assert.ok(validCode(normaliseCode("zq4b-sny9")));
  assert.ok(!validCode("ZQ4BSNY1")); // 1 is never issued: too like I
  assert.ok(!validCode("ZQ4BSNY"));
});

test("older one-time-code commands still embed the server and code", () => {
  const c = installCommands(server, "ZQ4BSNY9");
  assert.equal(c.unix, `curl -fsSL ${server}/install.sh | sh -s -- ZQ4BSNY9`);
  assert.equal(c.windows, `$env:ZS_CODE="ZQ4BSNY9"; irm ${server}/install.ps1 | iex`);
});

test("install.sh is valid POSIX sh and refuses a malformed code before installing anything", () => {
  const dir = mkdtempSync(join(tmpdir(), "zs-install-"));
  const file = join(dir, "install.sh");
  writeFileSync(file, installSh(server));
  execFileSync("sh", ["-n", file]); // syntax only
  let out = "";
  try {
    execFileSync("sh", [file, "not-a-code"], { env: { ...process.env, ZIPSURE_HOME: join(dir, "home") }, stdio: "pipe" });
  } catch (e) {
    out = String((e as { stderr?: Buffer }).stderr);
  }
  assert.match(out, /pairing code doesn't look right/);
  assert.match(installSh(server), new RegExp(`SERVER="${server}"`));
});

test("install.ps1 targets the same server and package", () => {
  const ps = installPs1(server);
  assert.match(ps, new RegExp(`\\$Server = "${server}"`));
  assert.match(ps, /git\+https:\/\/github\.com\/ziptraxtech\/bms-test\.git#subdirectory=agent/);
  assert.doesNotMatch(ps, /\$\{/); // no leftover template placeholders
});
