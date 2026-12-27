import { planOpenCodeInstall, writeOpenCodeConfig, InstallPlan } from './common.js';

export interface OpenCodeInstallOptions {
  scope?: 'user' | 'project';
  pty?: boolean;
}

/**
 * OpenCode installer: print or write the MCP server registration.
 * User scope writes ~/.config/opencode/opencode.jsonc; project scope writes ./opencode.jsonc.
 */
export async function installOpenCode(write: boolean, options: OpenCodeInstallOptions = {}): Promise<string> {
  const scope = options.scope ?? 'user';
  const pty = Boolean(options.pty);
  const plan: InstallPlan = planOpenCodeInstall(scope, { pty });
  if (!write) {
    const scopeFlag = scope === 'user' ? ' --global' : '';
    const envFlag = pty ? ' --env FREEBUFF_MCP_CLI_MODE=pty' : '';
    const register = `opencode mcp add${scopeFlag}${envFlag} freebuff -- node ${JSON.stringify(process.argv[1] ?? 'freebuff-mcp')} serve`;
    return `${register}\n\nOr add this to ${plan.configPath} under "mcp.servers":\n\n${plan.display}`;
  }
  const outcome = await writeOpenCodeConfig(plan);
  return outcome.message;
}
