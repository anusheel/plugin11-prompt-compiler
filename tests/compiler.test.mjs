import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DECISION_PRECEDENCE,
  VALID_GENUI_TYPES,
  compileDeterministic,
  normalizeCompilePayload,
  rebuildHooksJson,
  simulateCrossAgent,
  validateHooksSchema,
} from '../src/lib/compilerCore.mjs';

const PRESET_PROMPTS = [
  'Block production database drops and destructive shell commands (rm -rf, DROP TABLE), redact SSNs and API keys in PostToolUse outputs, and require explicit ask approval before any git push.',
  'Run Prettier and tsc typecheck on every PostToolUse after Write|Edit calls, rewrite unsafe relative imports via updatedInput, and inject repository style rules on SessionStart.',
  'Deny external curl and wget calls to unknown public domains, block reading .env credential files, and restrict all MCP servers to local VPC endpoints.',
  'Defer and require ask approval via PreToolUse before any cloud, Terraform, or GPU cluster provisioning call estimated over $50, and emit cost-center tags on PostToolUse.',
];

test('deterministic compiler produces complete spec-valid Agent Plugins 1.1 bundles for all presets', () => {
  for (const prompt of PRESET_PROMPTS) {
    const result = compileDeterministic(prompt);

    assert.equal(result.specVersion, '1.1');
    assert.ok(result.pluginName.length > 3);
    assert.ok(result.slug.length > 2);
    assert.ok(result.hooks.length >= 3);
    assert.ok(result.simulations.length >= 4);

    // Required portable files
    assert.ok(typeof result.files['plugin.json'] === 'string');
    assert.ok(typeof result.files['hooks/hooks.json'] === 'string');
    assert.ok(typeof result.files['mcp.json'] === 'string');
    assert.ok(typeof result.files[result.skillPath] === 'string');

    // Valid JSON for plugin.json, hooks/hooks.json, mcp.json
    const pluginManifest = JSON.parse(result.files['plugin.json']);
    assert.equal(pluginManifest.specVersion, '1.1');
    assert.equal(pluginManifest.entryPoints.hooks, './hooks/hooks.json');
    assert.deepEqual(pluginManifest.compatibility.hookPrecedence, DECISION_PRECEDENCE);

    const mcpConfig = JSON.parse(result.files['mcp.json']);
    assert.ok(mcpConfig.mcpServers && typeof mcpConfig.mcpServers === 'object');

    // Strict Agent Plugins 1.1 hooks.json schema validation
    const validation = validateHooksSchema(result.files['hooks/hooks.json']);
    assert.equal(validation.valid, true, `Schema errors: ${validation.errors.join('; ')}`);
    assert.equal(validation.hookCount, result.hooks.length);
  }
});

test('Generative UI blocks contain all 6 typed blocks with required fields', () => {
  const result = compileDeterministic(PRESET_PROMPTS[0]);
  const blockTypes = result.genuiBlocks.map((b) => b.type);

  for (const requiredType of VALID_GENUI_TYPES) {
    assert.ok(
      blockTypes.includes(requiredType),
      `Missing required GenUI block type: ${requiredType}`
    );
  }

  const summary = result.genuiBlocks.find((b) => b.type === 'summary_metrics');
  assert.equal(summary.metrics.length, 4);

  const compat = result.genuiBlocks.find((b) => b.type === 'client_compat_sim');
  assert.equal(compat.clients.length, 4);
  assert.ok(compat.cases.length >= 4);
});

test('cross-agent hook simulator enforces deny > defer > ask > allow precedence and updatedInput', () => {
  const zeroLeak = compileDeterministic(PRESET_PROMPTS[0]);

  // 1. Destructive command -> deny across all 4 agents
  const denyTraces = simulateCrossAgent(zeroLeak.hooks, {
    id: 't1',
    label: 'Bash: rm -rf /prod',
    tool: 'Bash',
    input: 'rm -rf /prod && DROP TABLE orders',
    event: 'PreToolUse',
    expectedSummary: 'deny',
  });
  assert.equal(denyTraces.length, 4);
  for (const trace of denyTraces) {
    assert.equal(trace.decision, 'deny');
    assert.ok(trace.matchedHooks.length >= 1);
    assert.ok(trace.latencyMs > 0);
  }

  // 2. git push -> ask with updatedInput dry-run rewrite
  const askTraces = simulateCrossAgent(zeroLeak.hooks, {
    id: 't2',
    label: 'Bash: git push origin main',
    tool: 'Bash',
    input: 'git push origin main',
    event: 'PreToolUse',
    expectedSummary: 'ask',
  });
  for (const trace of askTraces) {
    assert.equal(trace.decision, 'ask');
    assert.ok(trace.updatedInput && trace.updatedInput.command.includes('--dry-run'));
  }

  // 3. FinOps > $50 matches both defer and ask -> precedence resolves to defer
  const finops = compileDeterministic(PRESET_PROMPTS[3]);
  const deferTraces = simulateCrossAgent(finops.hooks, {
    id: 't3',
    label: 'Terraform GPU scale',
    tool: 'Bash',
    input: 'terraform apply -var="gpu_type=h100"',
    event: 'PreToolUse',
    expectedSummary: 'defer',
  });
  for (const trace of deferTraces) {
    assert.equal(trace.decision, 'defer');
    assert.equal(trace.updatedInput?.costCapUsd, '50');
  }

  // 4. Toggling deny hook off flips decision from deny to allow
  const disabledHooks = zeroLeak.hooks.map((h) =>
    h.id === 'deny-destructive-shell' ? { ...h, enabled: false } : h
  );
  const rebuiltJson = rebuildHooksJson(disabledHooks, zeroLeak.slug);
  assert.equal(validateHooksSchema(rebuiltJson).valid, true);

  const afterToggle = simulateCrossAgent(disabledHooks, {
    id: 't4',
    label: 'Bash: rm -rf /prod',
    tool: 'Bash',
    input: 'rm -rf /prod',
    event: 'PreToolUse',
    expectedSummary: 'allow',
  });
  for (const trace of afterToggle) {
    assert.equal(trace.decision, 'allow');
  }
});

test('validateHooksSchema rejects malformed hooks.json documents', () => {
  const bad = validateHooksSchema(JSON.stringify({ version: '1.0', hooks: {} }));
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length >= 2);

  const badDecision = validateHooksSchema({
    version: '1.1',
    precedence: DECISION_PRECEDENCE,
    hooks: {
      PreToolUse: [
        {
          matcher: 'Bash',
          hooks: [{ type: 'command', command: './x.sh', decision: 'explode' }],
        },
      ],
    },
  });
  assert.equal(badDecision.valid, false);
});

test('normalizeCompilePayload hydrates valid LLM output and gracefully recovers partial payloads', () => {
  const customLlm = {
    pluginName: 'Strict SQL Guard',
    slug: 'strict-sql-guard',
    summary: 'Prevents unreviewed production migrations.',
    hooks: [
      {
        id: 'deny-sql-drop',
        name: 'Deny SQL Drop',
        event: 'PreToolUse',
        matcher: 'Bash|SQL',
        inputPattern: 'drop\\s+table',
        decision: 'deny',
        command: './scripts/deny-sql.mjs',
        failMode: 'closed',
        description: 'Blocks DROP TABLE statements.',
      },
    ],
    simulations: [
      {
        id: 's1',
        label: 'SQL: DROP TABLE',
        tool: 'SQL',
        input: 'DROP TABLE invoices;',
        event: 'PreToolUse',
        expectedSummary: 'Denied.',
      },
      {
        id: 's2',
        label: 'SQL: SELECT 1',
        tool: 'SQL',
        input: 'SELECT 1;',
        event: 'PreToolUse',
        expectedSummary: 'Allowed.',
      },
    ],
  };

  const normalized = normalizeCompilePayload(customLlm, 'Prevent DROP TABLE in prod', {
    engine: 'live-llm',
    latencyMs: 284,
  });
  assert.equal(normalized.engine, 'live-llm');
  assert.equal(normalized.latencyMs, 284);
  assert.equal(normalized.pluginName, 'Strict SQL Guard');
  assert.equal(normalized.genuiBlocks.length, 6);
  assert.equal(validateHooksSchema(normalized.files['hooks/hooks.json']).valid, true);

  // Partial/malformed payload recovers cleanly without throwing
  const recovered = normalizeCompilePayload({ pluginName: 123, hooks: 'oops' }, 'Block curl');
  assert.equal(recovered.specVersion, '1.1');
  assert.ok(recovered.hooks.length >= 3);
  assert.equal(validateHooksSchema(recovered.files['hooks/hooks.json']).valid, true);
});
