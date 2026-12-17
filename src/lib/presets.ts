export interface PolicyPreset {
  id: string;
  name: string;
  shortLabel: string;
  badge: string;
  tone: 'rose' | 'emerald' | 'blue' | 'amber';
  prompt: string;
}

export const POLICY_PRESETS: PolicyPreset[] = [
  {
    id: 'zero-leak',
    name: 'Zero-Leak Enterprise Guardrail',
    shortLabel: 'Zero-Leak Guardrail',
    badge: 'Security',
    tone: 'rose',
    prompt:
      'Block production database drops and destructive shell commands (rm -rf, DROP TABLE), redact SSNs and API keys in PostToolUse outputs, and require explicit ask approval before any git push.',
  },
  {
    id: 'auto-format',
    name: 'Auto-Format & Typecheck Pipeline',
    shortLabel: 'Format & Typecheck',
    badge: 'DX Pipeline',
    tone: 'emerald',
    prompt:
      'Run Prettier and tsc typecheck on every PostToolUse after Write|Edit calls, rewrite unsafe relative imports via updatedInput, and inject repository style rules on SessionStart.',
  },
  {
    id: 'air-gap',
    name: 'Sovereign Air-Gap Policy',
    shortLabel: 'Sovereign Air-Gap',
    badge: 'Compliance',
    tone: 'blue',
    prompt:
      'Deny external curl and wget calls to unknown public domains, block reading .env credential files, and restrict all MCP servers to local VPC endpoints.',
  },
  {
    id: 'finops-cap',
    name: 'FinOps Spend Cap',
    shortLabel: 'FinOps Spend Cap',
    badge: 'Cost Gate',
    tone: 'amber',
    prompt:
      'Defer and require ask approval via PreToolUse before any cloud, Terraform, or GPU cluster provisioning call estimated over $50, and emit cost-center tags on PostToolUse.',
  },
];
