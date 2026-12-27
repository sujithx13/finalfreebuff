import assert from 'node:assert/strict';
import test from 'node:test';
import { installCodex } from '../src/install/codex.js';
import { installClaude } from '../src/install/claude.js';
import { installOpenCode } from '../src/install/opencode.js';
import { codexConfigPath, claudeConfigPaths, opencodeConfigPaths, tomlQuote } from '../src/install/common.js';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('codex installer: printed config includes tool timeout and command', async () => {
  const output = await installCodex(false);
  assert.match(output, /tool_timeout_sec = 3600/);
  assert.match(output, /startup_timeout_sec/);
  assert.match(output, /mcp_servers\.freebuff/);
  assert.match(output, /serve/);
});

test('codex installer: write refuses to overwrite an existing freebuff entry', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'freebuff-install-'));
  const originalHome = os.homedir;
  // Temporarily relocate HOME so the config path lands in our temp dir.
  const configPath = path.join(dir, '.codex', 'config.toml');
  (os as unknown as { homedir: () => string }).homedir = () => dir;
  try {
    await fs.mkdir(path.dirname(configPath), { recursive: true });
    await fs.writeFile(configPath, '[mcp_servers.freebuff]\ncommand = "existing"\n', 'utf8');
    const message = await installCodex(true);
    assert.match(message, /already exists|no changes/);
    const content = await fs.readFile(configPath, 'utf8');
    assert.match(content, /command = "existing"/, 'existing entry untouched');
  } finally {
    (os as unknown as { homedir: () => string }).homedir = originalHome;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('codex installer: write appends to an existing config without corrupting it', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'freebuff-install-'));
  const originalHome = os.homedir;
  (os as unknown as { homedir: () => string }).homedir = () => dir;
  try {
    const configPath = path.join(dir, '.codex', 'config.toml');
    await fs.mkdir(path.dirname(configPath), { recursive: true });
    await fs.writeFile(configPath, '[profile.default]\nmodel = "gpt-5"', 'utf8');
    const message = await installCodex(true);
    assert.match(message, /Added Freebuff configuration/);
    const content = await fs.readFile(configPath, 'utf8');
    assert.match(content, /\[profile\.default\]/, 'existing content preserved');
    assert.match(content, /\[mcp_servers\.freebuff\]/, 'new entry appended');
  } finally {
    (os as unknown as { homedir: () => string }).homedir = originalHome;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('claude installer: printed output includes the CLI registration and JSON config', async () => {
  const output = await installClaude(false, 'user');
  assert.match(output, /claude mcp add/);
  assert.match(output, /freebuff/);
  assert.match(output, /mcpServers|"freebuff"/);
});

test('claude installer: user-scope write merges into existing config without data loss', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'freebuff-claude-'));
  const originalHome = os.homedir;
  (os as unknown as { homedir: () => string }).homedir = () => dir;
  try {
    const { user } = claudeConfigPaths();
    await fs.mkdir(path.dirname(user), { recursive: true });
    await fs.writeFile(user, JSON.stringify({ theme: 'dark', mcpServers: { other: { type: 'stdio', command: 'x' } } }), 'utf8');
    const message = await installClaude(true, 'user');
    assert.match(message, /Added the freebuff MCP server/);
    const parsed = JSON.parse(await fs.readFile(user, 'utf8')) as { theme?: string; mcpServers: Record<string, unknown> };
    assert.equal(parsed.theme, 'dark', 'unrelated keys preserved');
    assert.ok(parsed.mcpServers.other, 'other MCP servers preserved');
    assert.ok(parsed.mcpServers['freebuff'], 'freebuff entry added');
  } finally {
    (os as unknown as { homedir: () => string }).homedir = originalHome;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('claude installer: write refuses to clobber a differing freebuff entry', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'freebuff-claude-'));
  const originalHome = os.homedir;
  (os as unknown as { homedir: () => string }).homedir = () => dir;
  try {
    const { user } = claudeConfigPaths();
    await fs.mkdir(path.dirname(user), { recursive: true });
    await fs.writeFile(user, JSON.stringify({ mcpServers: { freebuff: { type: 'stdio', command: 'someone-else' } } }), 'utf8');
    const message = await installClaude(true, 'user');
    assert.match(message, /differing|no changes/);
    const parsed = JSON.parse(await fs.readFile(user, 'utf8')) as { mcpServers: Record<string, { command: string } | undefined> };
    assert.equal(parsed.mcpServers.freebuff?.command, 'someone-else', 'existing entry untouched');
  } finally {
    (os as unknown as { homedir: () => string }).homedir = originalHome;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('codex config path is platform-appropriate', () => {
  const configPath = codexConfigPath();
  if (process.platform === 'win32') assert.match(configPath, /\\.codex\\config\.toml$/);
  else assert.match(configPath, /\.codex\/config\.toml$/);
});

test('codex installer: TOML uses basic strings so Windows paths survive', () => {
  // A literal string would let a trailing backslash escape the closing quote
  // and would double meaning; basic strings carry explicit escapes instead.
  assert.equal(tomlQuote('C:\\tools\\freebuff-mcp\\'), '"C:\\\\tools\\\\freebuff-mcp\\\\"');
  assert.equal(tomlQuote('say "hi"'), '"say \\"hi\\""');
  assert.ok(!tomlQuote('/usr/bin/node').startsWith("'"), 'basic strings, not literal strings');
});

test('claude installer: printed config carries a long-turn timeout', async () => {
  const output = await installClaude(false, 'user');
  assert.match(output, /"timeout": 3600000/);
});

test('doctor --json sets the failure exit code exactly like human mode', async () => {
  const { spawn } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'freebuff-doctor-home-'));
  const bin = await fs.mkdtemp(path.join(os.tmpdir(), 'freebuff-doctor-bin-'));
  try {
    // Isolate completely: no CLI on PATH, no Desktop artifacts under HOME/profile,
    // no Freebuff env vars — the report must be a failure either way it prints.
    const env: Record<string, string> = {
      PATH: bin,
      HOME: home,
      USERPROFILE: home,
      APPDATA: path.join(home, 'AppData', 'Roaming'),
      LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
      XDG_CONFIG_HOME: path.join(home, '.config'),
      XDG_STATE_HOME: path.join(home, '.local', 'state'),
    };
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    if (process.env.PATHEXT) env.PATHEXT = process.env.PATHEXT;
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'doctor', '--json'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    child.stdout?.on('data', (chunk) => { stdout += chunk.toString(); });
    const exitCode = await new Promise<number>((resolve) => child.once('exit', resolve));
    const report = JSON.parse(stdout) as { ok: boolean };
    assert.equal(report.ok, false, 'isolated machine detects nothing');
    assert.equal(exitCode, 1, 'machine output fails with the same exit code as human output');
  } finally {
    await fs.rm(home, { recursive: true, force: true });
    await fs.rm(bin, { recursive: true, force: true });
  }
});

test('claude installer: write refuses malformed JSON instead of overwriting it', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'freebuff-claude-bad-'));
  const originalHome = os.homedir;
  (os as unknown as { homedir: () => string }).homedir = () => dir;
  try {
    const { user } = claudeConfigPaths();
    await fs.mkdir(path.dirname(user), { recursive: true });
    await fs.writeFile(user, '{not json', 'utf8');
    const message = await installClaude(true, 'user');
    assert.match(message, /malformed|Refusing/);
    assert.equal(await fs.readFile(user, 'utf8'), '{not json', 'malformed file untouched');
  } finally {
    (os as unknown as { homedir: () => string }).homedir = originalHome;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('opencode installer: printed output includes opencode mcp add and mcp.servers JSON', async () => {
  const output = await installOpenCode(false, { scope: 'user' });
  assert.match(output, /opencode mcp add --global freebuff/);
  assert.match(output, /"type": "local"/);
  assert.match(output, /mcp\.servers/);
  assert.doesNotMatch(output, /FREEBUFF_MCP_CLI_MODE/);
});

test('opencode installer: --pty adds FREEBUFF_MCP_CLI_MODE=pty to output', async () => {
  const output = await installOpenCode(false, { scope: 'project', pty: true });
  assert.match(output, /--env FREEBUFF_MCP_CLI_MODE=pty/);
  assert.doesNotMatch(output, /--global/);
  assert.match(output, /"FREEBUFF_MCP_CLI_MODE": "pty"/);
});

test('opencode installer: user-scope write merges into existing config without data loss', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'freebuff-opencode-'));
  const originalXdg = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = dir;
  try {
    const { user } = opencodeConfigPaths();
    await fs.mkdir(path.dirname(user), { recursive: true });
    await fs.writeFile(user, JSON.stringify({ model: 'opencode/deepseek-v4.1-flash-free', mcp: { servers: { other: { type: 'local', command: ['other'] } } } }), 'utf8');
    const message = await installOpenCode(true, { scope: 'user', pty: true });
    assert.match(message, /Added the freebuff MCP server/);
    const parsed = JSON.parse(await fs.readFile(user, 'utf8')) as { model?: string; mcp: { servers: Record<string, { environment?: Record<string, string> }> } };
    assert.equal(parsed.model, 'opencode/deepseek-v4.1-flash-free', 'unrelated keys preserved');
    assert.ok(parsed.mcp.servers.other, 'other MCP servers preserved');
    assert.equal(parsed.mcp.servers.freebuff?.environment?.FREEBUFF_MCP_CLI_MODE, 'pty', 'pty env persisted');
  } finally {
    if (originalXdg === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = originalXdg;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('opencode installer: write refuses to clobber a differing freebuff entry', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'freebuff-opencode-'));
  const originalXdg = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = dir;
  try {
    const { user } = opencodeConfigPaths();
    await fs.mkdir(path.dirname(user), { recursive: true });
    await fs.writeFile(user, JSON.stringify({ mcp: { servers: { freebuff: { type: 'local', command: ['someone-else'] } } } }), 'utf8');
    const message = await installOpenCode(true, { scope: 'user' });
    assert.match(message, /differing|no changes/);
    const parsed = JSON.parse(await fs.readFile(user, 'utf8')) as { mcp: { servers: Record<string, { command: string[] }> } };
    assert.deepEqual(parsed.mcp.servers.freebuff?.command, ['someone-else'], 'existing entry untouched');
  } finally {
    if (originalXdg === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = originalXdg;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('opencode installer: write refuses commented/malformed JSONC instead of stripping comments', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'freebuff-opencode-bad-'));
  const originalXdg = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = dir;
  try {
    const { user } = opencodeConfigPaths();
    await fs.mkdir(path.dirname(user), { recursive: true });
    const raw = '{\n  // keep my comment\n  "model": "test"\n}\n';
    await fs.writeFile(user, raw, 'utf8');
    const message = await installOpenCode(true, { scope: 'user' });
    assert.match(message, /Refusing|manually/);
    assert.equal(await fs.readFile(user, 'utf8'), raw, 'commented file untouched');
  } finally {
    if (originalXdg === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = originalXdg;
    await fs.rm(dir, { recursive: true, force: true });
  }
});
