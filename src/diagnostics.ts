/** Best-effort node-pty version for diagnostics; null when unavailable. */
export async function nodePtyVersion(): Promise<string | null> {
  try {
    const { createRequire } = await import('node:module');
    const req = createRequire(import.meta.url);
    const pkg = req('node-pty/package.json') as { version?: string };
    return pkg.version ?? null;
  } catch {
    return null;
  }
}


/** A false capability on one backend must never mask a true fallback capability. */
export function anyBackendCapability(...values: Array<boolean | null | undefined>): boolean {
  return values.some((value) => value === true);
}

export interface DoctorBackendSummary {
  kind: string;
  connection: string;
  authorization: string;
  liveProgress: string;
  notes: string[];
}

/**
 * Choose which backend `doctor` reports as active:
 * - When `FREEBUFF_MCP_CLI_MODE=pty` is set and the CLI backend is available,
 *   report `cli` to match `serve` behavior.
 * - Otherwise prefer a detected Desktop backend, falling back to `cli` when
 *   Desktop is not running.
 */
export function selectDoctorBackend(input: {
  desktopDetected: boolean;
  desktop: DoctorBackendSummary | null;
  cli: DoctorBackendSummary | null;
  forceCliMode: boolean;
}): DoctorBackendSummary {
  if (input.forceCliMode && input.cli) return input.cli;
  if (input.desktopDetected && input.desktop) return input.desktop;
  if (input.cli) return input.cli;
  if (input.desktop) return input.desktop;
  return { kind: 'none', connection: 'unavailable', authorization: 'none', liveProgress: 'unavailable', notes: [] };
}
