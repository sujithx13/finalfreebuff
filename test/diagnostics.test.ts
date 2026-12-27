import assert from 'node:assert/strict';
import test from 'node:test';
import { anyBackendCapability, selectDoctorBackend, type DoctorBackendSummary } from '../src/diagnostics.js';

const desktopNotRunning: DoctorBackendSummary = { kind: 'desktop', connection: 'not_running', authorization: 'none', liveProgress: 'unavailable', notes: ['No desktop'] };
const desktopConnected: DoctorBackendSummary = { kind: 'desktop', connection: 'connected_writable', authorization: 'write_authorized', liveProgress: 'connected', notes: [] };
const cliReady: DoctorBackendSummary = { kind: 'cli', connection: 'connected_writable', authorization: 'write_authorized', liveProgress: 'coarse', notes: [] };

test('doctor capability merge lets a writable CLI fallback override a false Desktop capability', () => {
  assert.equal(anyBackendCapability(false, true), true);
  assert.equal(anyBackendCapability(undefined, true), true);
  assert.equal(anyBackendCapability(false, false), false);
  assert.equal(anyBackendCapability(undefined, undefined), false);
});

test('selectDoctorBackend prefers cli when FREEBUFF_MCP_CLI_MODE=pty is forced', () => {
  const picked = selectDoctorBackend({ desktopDetected: true, desktop: desktopConnected, cli: cliReady, forceCliMode: true });
  assert.equal(picked.kind, 'cli');
});

test('selectDoctorBackend falls back to cli when desktop is not running', () => {
  const picked = selectDoctorBackend({ desktopDetected: false, desktop: desktopNotRunning, cli: cliReady, forceCliMode: false });
  assert.equal(picked.kind, 'cli');
});

test('selectDoctorBackend prefers detected desktop when not forcing cli mode', () => {
  const picked = selectDoctorBackend({ desktopDetected: true, desktop: desktopConnected, cli: cliReady, forceCliMode: false });
  assert.equal(picked.kind, 'desktop');
});

test('selectDoctorBackend reports desktop not_running when no cli is available', () => {
  const picked = selectDoctorBackend({ desktopDetected: false, desktop: desktopNotRunning, cli: null, forceCliMode: true });
  assert.equal(picked.kind, 'desktop');
  assert.equal(picked.connection, 'not_running');
});
