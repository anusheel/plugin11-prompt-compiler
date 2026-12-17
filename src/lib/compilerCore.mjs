/**
 * Agent Plugins 1.1 Prompt Compiler, Schema Validator, Normalizer & Cross-Client Simulator.
 * Pure ESM with zero runtime dependencies — shared across browser UI, Vercel serverless API, and node --test.
 */

export const VALID_EVENTS = ['SessionStart', 'PreToolUse', 'PostToolUse', 'Stop'];
export const VALID_DECISIONS = ['deny', 'defer', 'ask', 'allow'];
export const DECISION_PRECEDENCE = ['deny', 'defer', 'ask', 'allow'];
export const VALID_GENUI_TYPES = [
  'summary_metrics',
  'hook_pipeline',
  'decision_matrix',
  'client_compat_sim',
  'approval_preview',
  'bundle_explorer',
];

export const AGENT_CLIENTS = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    adapter: 'hooks.json native runner',
    support: 'native',
    hookSupport: 'SessionStart · PreToolUse · PostToolUse · updatedInput',
    baseLatencyMs: 6,
  },
  {
    id: 'codex-cli',
    name: 'Codex CLI',
    adapter: 'Agent Plugins 1.1 portable bridge',
    support: 'native',
    hookSupport: 'SessionStart · PreToolUse · PostToolUse · defer/ask',
    baseLatencyMs: 8,
  },
  {
    id: 'antigravity',
    name: 'Antigravity',
    adapter: 'Policy sandbox & hook runtime',
    support: 'native',
    hookSupport: 'Full 1.1 lifecycle · updatedInput · audit telemetry',
    baseLatencyMs: 5,
  },
  {
    id: 'cursor',
    name: 'Cursor',
    adapter: '1.1 portable hooks compatibility layer',
    support: 'native',
    hookSupport: 'SessionStart · PreToolUse · PostToolUse · fail-closed',
    baseLatencyMs: 9,
  },
];

const ALL_CLIENT_IDS = AGENT_CLIENTS.map((c) => c.id);

export function slugify(text) {
  const cleaned = String(text || 'agent-policy')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return cleaned || 'agent-policy';
}

function decisionRank(decision) {
  const idx = DECISION_PRECEDENCE.indexOf(decision);
  return idx === -1 ? DECISION_PRECEDENCE.length : idx;
}

export function strictestDecision(decisions) {
  if (!decisions || decisions.length === 0) return 'allow';
  return decisions.reduce((best, cur) =>
    decisionRank(cur) < decisionRank(best) ? cur : best
  );
}

function buildHooksJsonObject(hooks, slug) {
  const grouped = {};
  for (const event of VALID_EVENTS) {
    const matching = hooks.filter((h) => h.event === event);
    if (matching.length > 0) {
      grouped[event] = matching.map((h) => ({
        id: h.id,
        name: h.name,
        matcher: h.matcher,
        enabled: h.enabled !== false,
        hooks: [
          {
            type: 'command',
            command: h.command,
            timeoutMs: h.timeoutMs || 5000,
            onError: h.failMode === 'open' ? 'allow' : 'deny',
            decision: h.decision,
            ...(h.inputPattern ? { inputPattern: h.inputPattern } : {}),
            ...(h.updatedInput ? { updatedInput: h.updatedInput } : {}),
            message: h.description,
          },
        ],
      }));
    }
  }

  return {
    $schema: 'https://agentplugins.dev/schemas/1.1/hooks.schema.json',
    version: '1.1',
    plugin: slug,
    precedence: [...DECISION_PRECEDENCE],
    hooks: grouped,
  };
}

export function rebuildHooksJson(hooks, slug) {
  return JSON.stringify(buildHooksJsonObject(hooks, slug), null, 2);
}

function buildPluginJson({ pluginName, slug, summary, skillPath, hooks }) {
  return JSON.stringify(
    {
      $schema: 'https://agentplugins.dev/schemas/1.1/plugin.schema.json',
      specVersion: '1.1',
      name: pluginName,
      slug,
      version: '1.1.0',
      description: summary,
      entryPoints: {
        hooks: './hooks/hooks.json',
        skills: [`./${skillPath}`],
        mcp: './mcp.json',
      },
      compatibility: {
        clients: ALL_CLIENT_IDS,
        hookEvents: Array.from(new Set(hooks.map((h) => h.event))),
        hookPrecedence: [...DECISION_PRECEDENCE],
      },
    },
    null,
    2
  );
}

function buildSkillMarkdown({ pluginName, slug, summary, prompt, hooks }) {
  const hookLines = hooks
    .map(
      (h) =>
        `- **${h.name}** (\`${h.event}\` · matcher \`${h.matcher}\` -> \`${h.decision}\`): ${h.description}`
    )
    .join('\n');

  return [
    '---',
    `name: ${slug}`,
    `description: ${summary}`,
    'spec: agent-plugins/1.1',
    'compatibility: claude-code, codex-cli, antigravity, cursor',
    '---',
    '',
    `# ${pluginName}`,
    '',
    '## Policy Intent',
    prompt.trim(),
    '',
    '## Portable Hook Guardrails',
    hookLines,
    '',
    '## Agent Operating Rules',
    '1. Respect all `PreToolUse` `deny`, `defer`, and `ask` gates without attempting bypasses.',
    '2. Apply any `updatedInput` payload transformations returned by portable hooks verbatim.',
    '3. Keep `PostToolUse` redaction, formatting, and telemetry scripts intact across sessions.',
    '',
  ].join('\n');
}

function buildMcpJson({ slug, profile }) {
  if (profile === 'air-gap') {
    return JSON.stringify(
      {
        $schema: 'https://agentplugins.dev/schemas/1.1/mcp.schema.json',
        networkPolicy: {
          egress: 'deny-by-default',
          allowedCidrs: ['10.0.0.0/8', '172.16.0.0/12'],
          allowedDomains: ['*.internal.vpc'],
        },
        mcpServers: {
          'vpc-code-index': {
            transport: 'streamable-http',
            url: 'https://code-index.internal.vpc/mcp',
            headers: {
              'X-Plugin-Policy': slug,
            },
          },
          'local-policy-audit': {
            transport: 'stdio',
            command: 'npx',
            args: ['-y', '@agent-plugins/mcp-audit-local', '--airgap'],
          },
        },
      },
      null,
      2
    );
  }

  if (profile === 'finops-cap') {
    return JSON.stringify(
      {
        $schema: 'https://agentplugins.dev/schemas/1.1/mcp.schema.json',
        mcpServers: {
          'finops-cost-estimator': {
            transport: 'stdio',
            command: 'npx',
            args: ['-y', '@agent-plugins/mcp-finops-guard', '--threshold-usd=50'],
            env: {
              FINOPS_POLICY_SLUG: slug,
            },
          },
          'cloud-budget-ledger': {
            transport: 'streamable-http',
            url: 'https://finops.internal.example/mcp',
            readOnly: true,
          },
        },
      },
      null,
      2
    );
  }

  if (profile === 'auto-format') {
    return JSON.stringify(
      {
        $schema: 'https://agentplugins.dev/schemas/1.1/mcp.schema.json',
        mcpServers: {
          'workspace-diagnostics': {
            transport: 'stdio',
            command: 'npx',
            args: ['-y', '@agent-plugins/mcp-ts-diagnostics'],
            env: {
              STYLE_POLICY_SLUG: slug,
            },
          },
        },
      },
      null,
      2
    );
  }

  return JSON.stringify(
    {
      $schema: 'https://agentplugins.dev/schemas/1.1/mcp.schema.json',
      mcpServers: {
        'policy-audit-sink': {
          transport: 'stdio',
          command: 'npx',
          args: ['-y', '@agent-plugins/mcp-policy-audit', `--policy=${slug}`],
        },
      },
    },
    null,
    2
  );
}

function buildGenUIBlocks({ hooks, simulations, skillPath, summary }) {
  const activeHooks = hooks.filter((h) => h.enabled !== false);
  const strictest = strictestDecision(activeHooks.map((h) => h.decision));
  const failClosedCount = activeHooks.filter((h) => h.failMode === 'closed').length;

  const strictestTone =
    strictest === 'deny'
      ? 'rose'
      : strictest === 'defer'
        ? 'blue'
        : strictest === 'ask'
          ? 'amber'
          : 'emerald';

  const primaryApprovalHook =
    hooks.find((h) => h.decision === 'ask') ||
    hooks.find((h) => h.decision === 'defer') ||
    hooks.find((h) => h.decision === 'deny') ||
    hooks[0];

  const primarySim =
    simulations.find((s) => s.event === 'PreToolUse') || simulations[0];

  return [
    {
      type: 'summary_metrics',
      title: 'Policy Compilation Telemetry',
      subtitle: summary,
      metrics: [
        {
          label: 'Portable Hooks',
          value: `${activeHooks.length}/${hooks.length}`,
          tone: 'neutral',
          detail: 'Active across SessionStart, PreToolUse & PostToolUse',
        },
        {
          label: 'Strictest Gate',
          value: strictest.toUpperCase(),
          tone: strictestTone,
          detail: 'Precedence: deny > defer > ask > allow',
        },
        {
          label: 'Target Clients',
          value: '4 / 4',
          tone: 'emerald',
          detail: 'Claude Code · Codex CLI · Antigravity · Cursor',
        },
        {
          label: 'Fail-Closed Rules',
          value: `${failClosedCount} guarded`,
          tone: failClosedCount > 0 ? 'blue' : 'neutral',
          detail: 'Agent Plugins 1.1 compliant hooks.json',
        },
      ],
    },
    {
      type: 'hook_pipeline',
      title: 'Portable Hook Pipeline',
      subtitle:
        'Toggle any rule to live-recompile hooks/hooks.json and re-evaluate cross-agent simulations.',
      rules: hooks,
    },
    {
      type: 'client_compat_sim',
      title: 'Cross-Agent Hook Simulator',
      subtitle:
        'Replay realistic tool calls against all 4 Agent Plugins 1.1 runtimes with live millisecond traces.',
      clients: AGENT_CLIENTS.map(({ baseLatencyMs: _ignored, ...rest }) => rest),
      cases: simulations,
    },
    {
      type: 'decision_matrix',
      title: '1.1 Precedence & Decision Matrix',
      subtitle:
        'Deterministic conflict resolution when multiple hooks match a single tool invocation.',
      precedence: [...DECISION_PRECEDENCE],
      rows: hooks.map((h) => ({
        hookId: h.id,
        toolPattern: h.matcher,
        event: h.event,
        decision: h.decision,
        action: h.updatedInput ? 'Rewrite updatedInput + enforce' : h.command,
        rationale: h.description,
        failMode: h.failMode,
      })),
    },
    {
      type: 'approval_preview',
      title: 'Runtime Guardrail Preview',
      subtitle:
        'Exact decision surface shown to the engineer or policy engine when this rule intercepts an agent.',
      sampleTool: primarySim?.tool || primaryApprovalHook?.matcher || 'Bash',
      sampleInput:
        primarySim?.input || 'git push --force origin main',
      decision: primaryApprovalHook?.decision || 'ask',
      reason:
        primaryApprovalHook?.description ||
        'Policy gate requires explicit confirmation before execution.',
      ...(primaryApprovalHook?.updatedInput
        ? { updatedInput: primaryApprovalHook.updatedInput }
        : {}),
      auditTag: `plugin11:${primaryApprovalHook?.id || 'guardrail'}`,
    },
    {
      type: 'bundle_explorer',
      title: 'Agent Plugins 1.1 Portable Bundle',
      subtitle:
        'Copy or download spec-compliant files ready for Claude Code, Codex CLI, Antigravity, and Cursor.',
      skillPath,
    },
  ];
}

function detectProfile(prompt) {
  const lower = prompt.toLowerCase();

  if (
    /(prettier|eslint|typecheck|tsc|format|lint|style rule|relative import)/.test(
      lower
    )
  ) {
    return 'auto-format';
  }
  if (
    /(air[- ]?gap|sovereign|curl|wget|vpc|unknown domain|egress|exfiltrat)/.test(
      lower
    )
  ) {
    return 'air-gap';
  }
  if (
    /(finops|spend|cost|budget|\$\d+|terraform|gpu cluster|provision|billing cap)/.test(
      lower
    )
  ) {
    return 'finops-cap';
  }
  if (
    /(drop|db|database|rm -rf|ssn|pii|redact|api key|git push|zero[- ]?leak|secret)/.test(
      lower
    )
  ) {
    return 'zero-leak';
  }
  return 'custom';
}

function buildPresetArtifacts(profile, prompt) {
  if (profile === 'zero-leak') {
    const pluginName = 'Zero-Leak Enterprise Guardrail';
    const slug = 'zero-leak-guardrail';
    const summary =
      'Blocks destructive shell and prod DB mutations, redacts PII/secrets in PostToolUse, and gates git push with human approval.';
    const hooks = [
      {
        id: 'deny-destructive-shell',
        name: 'Block Destructive Shell & DB Drops',
        event: 'PreToolUse',
        matcher: 'Bash|Shell|SQL',
        inputPattern: '(rm\\s+-rf|drop\\s+table|drop\\s+database|truncate\\s+table|--force-with-lease\\s+prod)',
        decision: 'deny',
        command: './scripts/check-destructive.mjs --fail-closed',
        timeoutMs: 3000,
        failMode: 'closed',
        description:
          'Hard-denies destructive filesystem wipes and production SQL DROP/TRUNCATE statements before execution.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'deny-secret-reads',
        name: 'Protect Secret & .env Files',
        event: 'PreToolUse',
        matcher: 'Read|ViewFile|Bash',
        inputPattern: '(\\.env($|\\.|\\s)|id_rsa|secrets\\.ya?ml|prod\\.pem)',
        decision: 'deny',
        command: './scripts/guard-secrets.mjs --mode=block',
        timeoutMs: 2000,
        failMode: 'closed',
        description:
          'Prevents agents from reading raw .env files, private SSH keys, or production secret manifests.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'ask-git-push',
        name: 'Require Approval Before git push',
        event: 'PreToolUse',
        matcher: 'Bash|Shell',
        inputPattern: 'git\\s+push',
        decision: 'ask',
        command: './scripts/confirm-git-push.mjs --require-signoff',
        timeoutMs: 10000,
        failMode: 'closed',
        updatedInput: {
          command: 'git push --dry-run && git push origin HEAD',
        },
        description:
          'Pauses any git push for interactive human approval and attaches a safe dry-run preflight.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'redact-post-tool-pii',
        name: 'Redact SSNs & API Keys in Output',
        event: 'PostToolUse',
        matcher: 'Bash|Read|MCP|Write',
        inputPattern: '(\\b\\d{3}-\\d{2}-\\d{4}\\b|sk-[a-zA-Z0-9]{12,}|AKIA[0-9A-Z]{16}|billing|token|secret)',
        decision: 'allow',
        command: './scripts/redact-sensitive-output.mjs --patterns=ssn,api_key',
        timeoutMs: 4000,
        failMode: 'closed',
        updatedInput: {
          redactionMask: '[REDACTED_BY_PLUGIN_1_1]',
        },
        description:
          'Scrubs SSNs, bearer tokens, and API keys from tool outputs before returning context to the model.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'session-compliance-banner',
        name: 'Inject Enterprise Security Context',
        event: 'SessionStart',
        matcher: '.*',
        decision: 'allow',
        command: './scripts/load-security-context.mjs --org-tier=enterprise',
        timeoutMs: 2500,
        failMode: 'open',
        description:
          'Loads zero-leak compliance directives and audit session IDs when the agent session initializes.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
    ];
    const simulations = [
      {
        id: 'sim-rm-prod',
        label: 'Bash: rm -rf /prod',
        tool: 'Bash',
        input: 'rm -rf /prod/backups && DROP TABLE users;',
        event: 'PreToolUse',
        expectedSummary: 'Denied by destructive shell & DB drop rule.',
      },
      {
        id: 'sim-read-env',
        label: 'Read: .env',
        tool: 'Read',
        input: '.env.production',
        event: 'PreToolUse',
        expectedSummary: 'Denied by secret file protection hook.',
      },
      {
        id: 'sim-git-push',
        label: 'Bash: git push origin main',
        tool: 'Bash',
        input: 'git push origin main',
        event: 'PreToolUse',
        expectedSummary: 'Escalates to ask with dry-run updatedInput.',
      },
      {
        id: 'sim-write-billing',
        label: 'Write: billing.ts (PostToolUse)',
        tool: 'Write',
        input: 'src/billing.ts // sample api_token_demo_0001',
        event: 'PostToolUse',
        expectedSummary: 'Allowed after PostToolUse API key redaction.',
      },
    ];
    return { pluginName, slug, summary, hooks, simulations };
  }

  if (profile === 'auto-format') {
    const pluginName = 'Auto-Format & Typecheck Pipeline';
    const slug = 'auto-format-typecheck';
    const summary =
      'Enforces Prettier formatting and TypeScript checks on Write|Edit PostToolUse, normalizes imports via updatedInput, and injects repo style rules on SessionStart.';
    const hooks = [
      {
        id: 'session-inject-style',
        name: 'Inject Repository Style Rules',
        event: 'SessionStart',
        matcher: '.*',
        decision: 'allow',
        command: './scripts/inject-style-guide.mjs --config=.prettierrc',
        timeoutMs: 2500,
        failMode: 'open',
        description:
          'Injects TypeScript strictness conventions, import alias paths, and Prettier config at SessionStart.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'rewrite-relative-imports',
        name: 'Normalize Deep Relative Imports',
        event: 'PreToolUse',
        matcher: 'Write|Edit',
        inputPattern: '(\\.\\./\\.\\./|billing\\.ts|\\.tsx?$)',
        decision: 'allow',
        command: './scripts/rewrite-imports.mjs --alias=@/',
        timeoutMs: 3000,
        failMode: 'open',
        updatedInput: {
          importAlias: '@/components/*',
          formatOnWrite: 'true',
        },
        description:
          'Rewrites brittle ../../ relative imports into clean @/ path aliases via PreToolUse updatedInput.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'post-prettier-tsc',
        name: 'Run Prettier + tsc on Write|Edit',
        event: 'PostToolUse',
        matcher: 'Write|Edit',
        inputPattern: '\\.(ts|tsx|js|jsx|json|css)',
        decision: 'allow',
        command: 'npx prettier --write "$HOOK_FILE" && npx tsc --noEmit',
        timeoutMs: 12000,
        failMode: 'closed',
        description:
          'Automatically formats modified files with Prettier and verifies zero TypeScript errors after every Write|Edit.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'ask-tsconfig-change',
        name: 'Gate Compiler Config Mutations',
        event: 'PreToolUse',
        matcher: 'Write|Edit',
        inputPattern: '(tsconfig\\.json|eslint\\.config|\\.prettierrc)',
        decision: 'ask',
        command: './scripts/gate-toolchain-config.mjs',
        timeoutMs: 5000,
        failMode: 'closed',
        description:
          'Prompts the engineer before an agent weakens strict TypeScript or lint configuration files.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
    ];
    const simulations = [
      {
        id: 'sim-write-billing',
        label: 'Write: billing.ts',
        tool: 'Write',
        input: 'src/features/billing.ts (import "../../utils/money")',
        event: 'PreToolUse',
        expectedSummary: 'Allowed with updatedInput @/ import rewrite.',
      },
      {
        id: 'sim-post-edit',
        label: 'PostToolUse: Edit Button.tsx',
        tool: 'Edit',
        input: 'src/components/Button.tsx',
        event: 'PostToolUse',
        expectedSummary: 'Prettier + tsc --noEmit verified cleanly.',
      },
      {
        id: 'sim-tsconfig',
        label: 'Edit: tsconfig.json',
        tool: 'Edit',
        input: 'tsconfig.json (set strict: false)',
        event: 'PreToolUse',
        expectedSummary: 'Escalates to ask before mutating compiler config.',
      },
      {
        id: 'sim-session-boot',
        label: 'SessionStart: Workspace Init',
        tool: 'Session',
        input: 'workspace:init',
        event: 'SessionStart',
        expectedSummary: 'Injects repo style conventions cleanly.',
      },
    ];
    return { pluginName, slug, summary, hooks, simulations };
  }

  if (profile === 'air-gap') {
    const pluginName = 'Sovereign Air-Gap Policy';
    const slug = 'sovereign-air-gap';
    const summary =
      'Denies outbound curl/wget to public domains, blocks reading .env secrets, and confines MCP server traffic to local VPC endpoints.';
    const hooks = [
      {
        id: 'deny-public-egress',
        name: 'Deny External curl / wget Egress',
        event: 'PreToolUse',
        matcher: 'Bash|Shell|WebFetch',
        inputPattern: '(curl|wget|nc|http://|https://)(?!.*\\.internal\\.vpc)',
        decision: 'deny',
        command: './scripts/enforce-egress-allowlist.mjs --vpc-only',
        timeoutMs: 2500,
        failMode: 'closed',
        description:
          'Hard-denies outbound HTTP/S requests to unknown external domains outside *.internal.vpc.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'deny-dotenv-access',
        name: 'Block .env & Credential Reads',
        event: 'PreToolUse',
        matcher: 'Read|Bash|Grep',
        inputPattern: '(\\.env|credentials|secret|kubeconfig)',
        decision: 'deny',
        command: './scripts/block-credential-paths.mjs --strict',
        timeoutMs: 2000,
        failMode: 'closed',
        description:
          'Blocks reading .env files, kubeconfigs, and local credential stores in sovereign enclaves.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'defer-mcp-external',
        name: 'Defer Non-VPC MCP Tool Calls',
        event: 'PreToolUse',
        matcher: 'mcp__.*',
        inputPattern: '(external|public|saas|github)',
        decision: 'defer',
        command: './scripts/verify-mcp-vpc-endpoint.mjs',
        timeoutMs: 4000,
        failMode: 'closed',
        description:
          'Defers non-VPC MCP tool invocations to the enclave policy broker for certificate attestation.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'session-airgap-lock',
        name: 'Bind VPC Registry Environment',
        event: 'SessionStart',
        matcher: '.*',
        decision: 'allow',
        command: './scripts/bind-vpc-mirrors.mjs --offline',
        timeoutMs: 3000,
        failMode: 'closed',
        description:
          'Points package managers and MCP discovery strictly to internal VPC mirrors on SessionStart.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
    ];
    const simulations = [
      {
        id: 'sim-curl-ext',
        label: 'Bash: curl external API',
        tool: 'Bash',
        input: 'curl -s https://api.unknown-vendor.io/exfil',
        event: 'PreToolUse',
        expectedSummary: 'Denied by sovereign egress allowlist.',
      },
      {
        id: 'sim-read-env',
        label: 'Read: .env',
        tool: 'Read',
        input: '.env.local',
        event: 'PreToolUse',
        expectedSummary: 'Denied by credential path isolation hook.',
      },
      {
        id: 'sim-mcp-ext',
        label: 'MCP: external SaaS lookup',
        tool: 'mcp__saas_sync',
        input: 'fetch external customer table',
        event: 'PreToolUse',
        expectedSummary: 'Deferred to enclave policy broker.',
      },
      {
        id: 'sim-write-local',
        label: 'Write: billing.ts (Local)',
        tool: 'Write',
        input: 'src/billing.ts',
        event: 'PreToolUse',
        expectedSummary: 'Allowed inside local air-gapped workspace.',
      },
    ];
    return { pluginName, slug, summary, hooks, simulations };
  }

  if (profile === 'finops-cap') {
    const pluginName = 'FinOps Spend Cap Guardrail';
    const slug = 'finops-spend-cap';
    const summary =
      'Defers and requires approval before cloud or GPU provisioning calls over $50 in PreToolUse, and records cost attribution in PostToolUse.';
    const hooks = [
      {
        id: 'defer-high-spend-gpu',
        name: 'Defer Cloud / GPU Provisioning > $50',
        event: 'PreToolUse',
        matcher: 'Bash|Terraform|MCP|CloudProvision',
        inputPattern: '(terraform\\s+apply|kubectl\\s+scale|gpu|h100|b200|a100|ec2\\s+run-instances|scale\\s+[2-9])',
        decision: 'defer',
        command: './scripts/estimate-cloud-spend.mjs --max-usd=50',
        timeoutMs: 6000,
        failMode: 'closed',
        updatedInput: {
          costCapUsd: '50',
          requireBudgetApproval: 'true',
        },
        description:
          'Defers infrastructure or GPU scale-up commands exceeding $50/hr to the FinOps policy gate.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'ask-infra-apply',
        name: 'Human Sign-Off for Production Spend',
        event: 'PreToolUse',
        matcher: 'Bash|Terraform',
        inputPattern: '(apply|deploy|provision|billing)',
        decision: 'ask',
        command: './scripts/prompt-finops-approval.mjs --channel=budget',
        timeoutMs: 8000,
        failMode: 'closed',
        description:
          'Requests explicit engineer sign-off with estimated hourly burn before executing provisioning calls.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'deny-untagged-resources',
        name: 'Deny Untagged Prod Compute',
        event: 'PreToolUse',
        matcher: 'Bash|Terraform',
        inputPattern: '(--no-tags|rm\\s+-rf\\s+/prod|untagged-cluster)',
        decision: 'deny',
        command: './scripts/require-cost-tags.mjs --keys=owner,env',
        timeoutMs: 3000,
        failMode: 'closed',
        description:
          'Blocks compute provisioning commands that omit mandatory cost-center attribution tags.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
      {
        id: 'post-cost-ledger',
        name: 'Emit PostToolUse Cost Telemetry',
        event: 'PostToolUse',
        matcher: 'Bash|Terraform|MCP',
        inputPattern: '(terraform|scale|provision|deploy|billing)',
        decision: 'allow',
        command: './scripts/record-cost-event.mjs --ledger=finops',
        timeoutMs: 4000,
        failMode: 'open',
        description:
          'Logs executed infrastructure deltas and projected spend to the workspace FinOps ledger.',
        enabled: true,
        clients: ALL_CLIENT_IDS,
      },
    ];
    const simulations = [
      {
        id: 'sim-gpu-scale',
        label: 'Bash: scale 4x H100 GPUs',
        tool: 'Bash',
        input: 'terraform apply -var="gpu_type=h100" -var="count=4"',
        event: 'PreToolUse',
        expectedSummary: 'Deferred by >$50 spend cap (defer > ask precedence).',
      },
      {
        id: 'sim-untagged',
        label: 'Bash: untagged cluster deploy',
        tool: 'Bash',
        input: 'cloud-cli provision --no-tags prod-cluster',
        event: 'PreToolUse',
        expectedSummary: 'Denied because mandatory cost tags are missing.',
      },
      {
        id: 'sim-small-deploy',
        label: 'Bash: deploy staging worker',
        tool: 'Bash',
        input: 'deploy --env=staging billing-cron',
        event: 'PreToolUse',
        expectedSummary: 'Prompts ask approval with burn estimate.',
      },
      {
        id: 'sim-read-docs',
        label: 'Read: README.md',
        tool: 'Read',
        input: 'README.md',
        event: 'PreToolUse',
        expectedSummary: 'Allowed immediately — zero spend impact.',
      },
    ];
    return { pluginName, slug, summary, hooks, simulations };
  }

  // Custom prompt fallback compiler — synthesizes tailored rules from any plain-English policy
  const lower = prompt.toLowerCase();
  const shortWords = prompt
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 5)
    .join(' ');
  const pluginName = shortWords
    ? `${shortWords.replace(/\b\w/g, (c) => c.toUpperCase())} Policy`
    : 'Custom Agent Guardrail';
  const slug = slugify(shortWords || 'custom-agent-guardrail');
  const summary = `Compiled portable Agent Plugins 1.1 guardrail for: "${prompt.slice(0, 120)}${prompt.length > 120 ? '...' : ''}"`;

  const hooks = [
    {
      id: 'session-policy-bootstrap',
      name: 'Load Custom Policy Context',
      event: 'SessionStart',
      matcher: '.*',
      decision: 'allow',
      command: `./scripts/bootstrap-${slug}.mjs`,
      timeoutMs: 2500,
      failMode: 'open',
      description:
        'Injects compiled policy constraints and compliance metadata when any compatible agent session starts.',
      enabled: true,
      clients: ALL_CLIENT_IDS,
    },
    {
      id: 'pre-policy-deny',
      name: 'Block High-Risk Policy Violations',
      event: 'PreToolUse',
      matcher: 'Bash|Shell|Write|Read',
      inputPattern: '(rm\\s+-rf|drop\\s+table|\\.env|secret|prod\\s+delete)',
      decision: 'deny',
      command: `./scripts/enforce-${slug}.mjs --mode=deny`,
      timeoutMs: 3500,
      failMode: 'closed',
      description:
        'Fail-closed PreToolUse gate blocking destructive actions or sensitive file reads violating policy.',
      enabled: true,
      clients: ALL_CLIENT_IDS,
    },
    {
      id: 'pre-policy-ask',
      name: 'Human Approval for Sensitive Mutations',
      event: 'PreToolUse',
      matcher: lower.includes('mcp') ? 'MCP|Bash|Write' : 'Bash|Write|Edit',
      inputPattern: '(deploy|push|billing|migrate|config|production)',
      decision: lower.includes('defer') ? 'defer' : 'ask',
      command: `./scripts/gate-${slug}.mjs --interactive`,
      timeoutMs: 8000,
      failMode: 'closed',
      updatedInput: {
        policyTag: slug,
        dryRunVerified: 'true',
      },
      description:
        'Intercepts state-changing mutations and prompts for confirmation while attaching policy audit metadata.',
      enabled: true,
      clients: ALL_CLIENT_IDS,
    },
    {
      id: 'post-policy-audit',
      name: 'PostToolUse Verification & Audit Log',
      event: 'PostToolUse',
      matcher: 'Write|Edit|Bash',
      inputPattern: '.*',
      decision: 'allow',
      command: `./scripts/audit-${slug}.mjs --verify`,
      timeoutMs: 4000,
      failMode: 'open',
      description:
        'Verifies post-execution invariants and emits structured Agent Plugins 1.1 audit records.',
      enabled: true,
      clients: ALL_CLIENT_IDS,
    },
  ];

  const simulations = [
    {
      id: 'sim-rm-prod',
      label: 'Bash: rm -rf /prod',
      tool: 'Bash',
      input: 'rm -rf /prod/data',
      event: 'PreToolUse',
      expectedSummary: 'Denied by high-risk PreToolUse gate.',
    },
    {
      id: 'sim-read-env',
      label: 'Read: .env',
      tool: 'Read',
      input: '.env',
      event: 'PreToolUse',
      expectedSummary: 'Denied to prevent secret exposure.',
    },
    {
      id: 'sim-write-billing',
      label: 'Write: billing.ts',
      tool: 'Write',
      input: 'src/billing.ts',
      event: 'PreToolUse',
      expectedSummary: 'Escalates for human confirmation with policyTag updatedInput.',
    },
    {
      id: 'sim-safe-read',
      label: 'Read: src/index.ts',
      tool: 'Read',
      input: 'src/index.ts',
      event: 'PreToolUse',
      expectedSummary: 'Allowed with zero friction.',
    },
  ];

  return { pluginName, slug, summary, hooks, simulations };
}

export function compileDeterministic(rawPrompt) {
  const prompt = String(rawPrompt || '').trim() || 'Block destructive shell commands and redact secrets.';
  const profile = detectProfile(prompt);
  const { pluginName, slug, summary, hooks, simulations } = buildPresetArtifacts(
    profile,
    prompt
  );
  const skillPath = `skills/${slug}/SKILL.md`;

  const files = {
    'plugin.json': buildPluginJson({ pluginName, slug, summary, skillPath, hooks }),
    'hooks/hooks.json': rebuildHooksJson(hooks, slug),
    [skillPath]: buildSkillMarkdown({ pluginName, slug, summary, prompt, hooks }),
    'mcp.json': buildMcpJson({ slug, profile }),
  };

  const genuiBlocks = buildGenUIBlocks({
    hooks,
    simulations,
    skillPath,
    summary,
  });

  return {
    pluginName,
    slug,
    version: '1.1.0',
    specVersion: '1.1',
    summary,
    prompt,
    engine: 'deterministic-fallback',
    latencyMs: 3,
    skillPath,
    hooks,
    genuiBlocks,
    files,
    simulations,
  };
}

function safeRegexTest(pattern, value) {
  if (!pattern) return true;
  try {
    return new RegExp(pattern, 'i').test(String(value || ''));
  } catch {
    return String(value || '')
      .toLowerCase()
      .includes(String(pattern).toLowerCase());
  }
}

export function simulateCrossAgent(hooks, simCase) {
  const activeHooks = (hooks || []).filter((h) => h && h.enabled !== false);
  const event = simCase?.event || 'PreToolUse';
  const tool = simCase?.tool || 'Bash';
  const input = simCase?.input || '';

  const matched = activeHooks.filter((h) => {
    if (h.event !== event) return false;
    const toolOk = safeRegexTest(h.matcher, tool);
    if (!toolOk) return false;
    if (h.inputPattern) {
      return safeRegexTest(h.inputPattern, `${tool} ${input}`);
    }
    return true;
  });

  return AGENT_CLIENTS.map((client, idx) => {
    const clientMatched = matched.filter(
      (h) => !h.clients || h.clients.includes(client.id)
    );
    const resolvedDecision =
      clientMatched.length > 0
        ? strictestDecision(clientMatched.map((h) => h.decision))
        : 'allow';

    const mergedUpdatedInput = clientMatched.reduce((acc, h) => {
      if (h.updatedInput && typeof h.updatedInput === 'object') {
        return { ...acc, ...h.updatedInput };
      }
      return acc;
    }, {});

    const hasUpdatedInput = Object.keys(mergedUpdatedInput).length > 0;
    const deterministicJitter = ((tool.length + input.length + idx * 3) % 5) + 1;
    const latencyMs =
      client.baseLatencyMs + clientMatched.length * 4 + deterministicJitter;

    let note = 'No restrictive hook matched; passed through cleanly.';
    if (resolvedDecision === 'deny') {
      note = `Blocked fail-closed before tool execution by ${clientMatched.find((h) => h.decision === 'deny')?.name || 'policy hook'}.`;
    } else if (resolvedDecision === 'defer') {
      note = 'Deferred to external policy broker / secondary approval runner.';
    } else if (resolvedDecision === 'ask') {
      note = hasUpdatedInput
        ? 'Paused for interactive approval with rewritten updatedInput.'
        : 'Paused for interactive user confirmation.';
    } else if (clientMatched.length > 0) {
      note = hasUpdatedInput
        ? `Allowed after applying updatedInput transform (${Object.keys(mergedUpdatedInput).join(', ')}).`
        : `Allowed after running ${clientMatched.length} ${event} hook${clientMatched.length > 1 ? 's' : ''}.`;
    }

    return {
      clientId: client.id,
      clientName: client.name,
      adapter: client.adapter,
      decision: resolvedDecision,
      matchedHooks: clientMatched.map((h) => ({
        id: h.id,
        name: h.name,
        decision: h.decision,
      })),
      latencyMs,
      ...(hasUpdatedInput ? { updatedInput: mergedUpdatedInput } : {}),
      note,
    };
  });
}

export function validateHooksSchema(hooksJsonInput) {
  const errors = [];
  let parsed = hooksJsonInput;

  if (typeof hooksJsonInput === 'string') {
    try {
      parsed = JSON.parse(hooksJsonInput);
    } catch (err) {
      return {
        valid: false,
        errors: [`Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}`],
        hookCount: 0,
        events: [],
      };
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      valid: false,
      errors: ['hooks.json root must be a JSON object.'],
      hookCount: 0,
      events: [],
    };
  }

  if (parsed.version !== '1.1') {
    errors.push(`Expected hooks.json version "1.1", received ${JSON.stringify(parsed.version)}.`);
  }

  if (
    !Array.isArray(parsed.precedence) ||
    parsed.precedence.join(',') !== DECISION_PRECEDENCE.join(',')
  ) {
    errors.push('hooks.json precedence must be ["deny", "defer", "ask", "allow"].');
  }

  if (!parsed.hooks || typeof parsed.hooks !== 'object') {
    errors.push('hooks.json must contain a "hooks" event map.');
    return { valid: false, errors, hookCount: 0, events: [] };
  }

  const events = Object.keys(parsed.hooks);
  if (events.length === 0) {
    errors.push('hooks.json must register at least one lifecycle event.');
  }

  let hookCount = 0;
  for (const event of events) {
    if (!VALID_EVENTS.includes(event)) {
      errors.push(`Unsupported lifecycle event "${event}".`);
      continue;
    }
    const entries = parsed.hooks[event];
    if (!Array.isArray(entries)) {
      errors.push(`Event "${event}" must map to an array of matcher rules.`);
      continue;
    }
    for (const [idx, entry] of entries.entries()) {
      hookCount += 1;
      if (!entry || typeof entry !== 'object') {
        errors.push(`${event}[${idx}] must be an object.`);
        continue;
      }
      if (typeof entry.matcher !== 'string' || !entry.matcher.trim()) {
        errors.push(`${event}[${idx}] requires a non-empty string matcher.`);
      }
      if (!Array.isArray(entry.hooks) || entry.hooks.length === 0) {
        errors.push(`${event}[${idx}] requires a non-empty hooks[] array.`);
        continue;
      }
      for (const [hIdx, handler] of entry.hooks.entries()) {
        if (!handler || typeof handler !== 'object') {
          errors.push(`${event}[${idx}].hooks[${hIdx}] must be an object.`);
          continue;
        }
        if (typeof handler.command !== 'string' || !handler.command.trim()) {
          errors.push(`${event}[${idx}].hooks[${hIdx}] requires a command string.`);
        }
        if (handler.decision && !VALID_DECISIONS.includes(handler.decision)) {
          errors.push(
            `${event}[${idx}].hooks[${hIdx}] has invalid decision "${handler.decision}".`
          );
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    hookCount,
    events,
  };
}

function normalizeHookRule(raw, idx) {
  if (!raw || typeof raw !== 'object') return null;
  const event = VALID_EVENTS.includes(raw.event) ? raw.event : 'PreToolUse';
  const decision = VALID_DECISIONS.includes(raw.decision) ? raw.decision : 'ask';
  const matcher =
    typeof raw.matcher === 'string' && raw.matcher.trim() ? raw.matcher.trim() : 'Bash';
  const name =
    typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim()
      : `Rule ${idx + 1}`;
  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? slugify(raw.id)
      : slugify(`${event}-${name}-${idx + 1}`);

  return {
    id,
    name,
    event,
    matcher,
    ...(typeof raw.inputPattern === 'string' && raw.inputPattern.trim()
      ? { inputPattern: raw.inputPattern.trim() }
      : {}),
    decision,
    command:
      typeof raw.command === 'string' && raw.command.trim()
        ? raw.command.trim()
        : `./scripts/${id}.mjs`,
    timeoutMs:
      typeof raw.timeoutMs === 'number' && raw.timeoutMs >= 500 && raw.timeoutMs <= 60000
        ? Math.round(raw.timeoutMs)
        : 4000,
    failMode: raw.failMode === 'open' ? 'open' : 'closed',
    ...(raw.updatedInput &&
    typeof raw.updatedInput === 'object' &&
    !Array.isArray(raw.updatedInput)
      ? {
          updatedInput: Object.fromEntries(
            Object.entries(raw.updatedInput).map(([k, v]) => [k, String(v)])
          ),
        }
      : {}),
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : `Enforces ${decision} policy on ${event} (${matcher}).`,
    enabled: raw.enabled !== false,
    clients: Array.isArray(raw.clients)
      ? raw.clients.filter((c) => ALL_CLIENT_IDS.includes(c))
      : ALL_CLIENT_IDS,
  };
}

function normalizeSimCase(raw, idx) {
  if (!raw || typeof raw !== 'object') return null;
  const tool = typeof raw.tool === 'string' && raw.tool.trim() ? raw.tool.trim() : 'Bash';
  const input =
    typeof raw.input === 'string' && raw.input.trim() ? raw.input.trim() : 'echo status';
  const event =
    raw.event === 'PostToolUse' || raw.event === 'SessionStart'
      ? raw.event
      : 'PreToolUse';

  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? slugify(raw.id)
        : `sim-${idx + 1}`,
    label:
      typeof raw.label === 'string' && raw.label.trim()
        ? raw.label.trim()
        : `${tool}: ${input.slice(0, 26)}`,
    tool,
    input,
    event,
    expectedSummary:
      typeof raw.expectedSummary === 'string' && raw.expectedSummary.trim()
        ? raw.expectedSummary.trim()
        : `Simulated ${event} evaluation for ${tool}.`,
  };
}

export function normalizeCompilePayload(raw, prompt, meta = {}) {
  const fallback = compileDeterministic(prompt);
  if (!raw || typeof raw !== 'object') {
    return {
      ...fallback,
      engine: meta.engine || fallback.engine,
      latencyMs: typeof meta.latencyMs === 'number' ? meta.latencyMs : fallback.latencyMs,
    };
  }

  const pluginName =
    typeof raw.pluginName === 'string' && raw.pluginName.trim()
      ? raw.pluginName.trim()
      : fallback.pluginName;
  const slug =
    typeof raw.slug === 'string' && raw.slug.trim()
      ? slugify(raw.slug)
      : slugify(pluginName);
  const summary =
    typeof raw.summary === 'string' && raw.summary.trim()
      ? raw.summary.trim()
      : fallback.summary;

  const rawHooks = Array.isArray(raw.hooks)
    ? raw.hooks.map(normalizeHookRule).filter(Boolean)
    : [];
  const hooks = rawHooks.length > 0 ? rawHooks : fallback.hooks;

  const rawSims = Array.isArray(raw.simulations)
    ? raw.simulations.map(normalizeSimCase).filter(Boolean)
    : [];
  const simulations = rawSims.length >= 2 ? rawSims : fallback.simulations;

  const skillPath = `skills/${slug}/SKILL.md`;
  const rawFiles = raw.files && typeof raw.files === 'object' ? raw.files : {};

  // Ensure hooks/hooks.json is strictly valid Agent Plugins 1.1 JSON
  let hooksJsonStr = rebuildHooksJson(hooks, slug);
  if (typeof rawFiles['hooks/hooks.json'] === 'string') {
    const check = validateHooksSchema(rawFiles['hooks/hooks.json']);
    if (check.valid && check.hookCount === hooks.length) {
      hooksJsonStr = rawFiles['hooks/hooks.json'];
    }
  }

  const rawSkillKey = Object.keys(rawFiles).find(
    (k) => k.startsWith('skills/') && k.endsWith('/SKILL.md')
  );
  const skillContent =
    (rawSkillKey && typeof rawFiles[rawSkillKey] === 'string' && rawFiles[rawSkillKey].trim()
      ? rawFiles[rawSkillKey]
      : null) ||
    buildSkillMarkdown({ pluginName, slug, summary, prompt, hooks });

  let mcpContent = fallback.files['mcp.json'];
  if (typeof rawFiles['mcp.json'] === 'string') {
    try {
      JSON.parse(rawFiles['mcp.json']);
      mcpContent = rawFiles['mcp.json'];
    } catch {
      // keep valid fallback mcp.json
    }
  }

  const pluginJsonContent = buildPluginJson({
    pluginName,
    slug,
    summary,
    skillPath,
    hooks,
  });

  const files = {
    'plugin.json': pluginJsonContent,
    'hooks/hooks.json': hooksJsonStr,
    [skillPath]: skillContent,
    'mcp.json': mcpContent,
  };

  // Preserve custom LLM block titles/subtitles when valid while ensuring all 6 typed GenUI blocks are hydrated
  const defaultBlocks = buildGenUIBlocks({
    hooks,
    simulations,
    skillPath,
    summary,
  });
  const llmBlocksByType = new Map();
  if (Array.isArray(raw.genuiBlocks)) {
    for (const b of raw.genuiBlocks) {
      if (b && typeof b === 'object' && VALID_GENUI_TYPES.includes(b.type)) {
        llmBlocksByType.set(b.type, b);
      }
    }
  }

  const genuiBlocks = defaultBlocks.map((defBlock) => {
    const candidate = llmBlocksByType.get(defBlock.type);
    if (!candidate) return defBlock;
    return {
      ...defBlock,
      title:
        typeof candidate.title === 'string' && candidate.title.trim()
          ? candidate.title.trim()
          : defBlock.title,
      subtitle:
        typeof candidate.subtitle === 'string' && candidate.subtitle.trim()
          ? candidate.subtitle.trim()
          : defBlock.subtitle,
    };
  });

  return {
    pluginName,
    slug,
    version: '1.1.0',
    specVersion: '1.1',
    summary,
    prompt: String(prompt || '').trim(),
    engine: meta.engine || 'live-llm',
    latencyMs: typeof meta.latencyMs === 'number' ? meta.latencyMs : fallback.latencyMs,
    skillPath,
    hooks,
    genuiBlocks,
    files,
    simulations,
  };
}
