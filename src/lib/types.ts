export type HookEvent = 'SessionStart' | 'PreToolUse' | 'PostToolUse' | 'Stop';

export type HookDecision = 'allow' | 'ask' | 'defer' | 'deny';

export type AgentClientId = 'claude-code' | 'codex-cli' | 'antigravity' | 'cursor';

export interface CompiledHookRule {
  id: string;
  name: string;
  event: HookEvent;
  matcher: string;
  inputPattern?: string;
  decision: HookDecision;
  command: string;
  timeoutMs: number;
  failMode: 'closed' | 'open';
  updatedInput?: Record<string, string>;
  description: string;
  enabled: boolean;
  clients: AgentClientId[];
}

export interface SimulationCase {
  id: string;
  label: string;
  tool: string;
  input: string;
  event: 'SessionStart' | 'PreToolUse' | 'PostToolUse';
  expectedSummary: string;
}

export interface ClientSimTrace {
  clientId: AgentClientId;
  clientName: string;
  adapter: string;
  decision: HookDecision;
  matchedHooks: Array<{
    id: string;
    name: string;
    decision: HookDecision;
  }>;
  latencyMs: number;
  updatedInput?: Record<string, string>;
  note: string;
}

export interface SummaryMetricsBlock {
  type: 'summary_metrics';
  title: string;
  subtitle: string;
  metrics: Array<{
    label: string;
    value: string;
    tone: 'neutral' | 'emerald' | 'amber' | 'rose' | 'blue';
    detail: string;
  }>;
}

export interface HookPipelineBlock {
  type: 'hook_pipeline';
  title: string;
  subtitle: string;
  rules: CompiledHookRule[];
}

export interface DecisionMatrixBlock {
  type: 'decision_matrix';
  title: string;
  subtitle: string;
  precedence: HookDecision[];
  rows: Array<{
    hookId: string;
    toolPattern: string;
    event: HookEvent;
    decision: HookDecision;
    action: string;
    rationale: string;
    failMode: 'closed' | 'open';
  }>;
}

export interface ClientCompatSimBlock {
  type: 'client_compat_sim';
  title: string;
  subtitle: string;
  clients: Array<{
    id: AgentClientId;
    name: string;
    adapter: string;
    support: 'native' | 'shim';
    hookSupport: string;
  }>;
  cases: SimulationCase[];
}

export interface ApprovalPreviewBlock {
  type: 'approval_preview';
  title: string;
  subtitle: string;
  sampleTool: string;
  sampleInput: string;
  decision: HookDecision;
  reason: string;
  updatedInput?: Record<string, string>;
  auditTag: string;
}

export interface BundleExplorerBlock {
  type: 'bundle_explorer';
  title: string;
  subtitle: string;
  skillPath: string;
}

export type GenUIBlock =
  | SummaryMetricsBlock
  | HookPipelineBlock
  | DecisionMatrixBlock
  | ClientCompatSimBlock
  | ApprovalPreviewBlock
  | BundleExplorerBlock;

export interface CompileResponse {
  pluginName: string;
  slug: string;
  version: string;
  specVersion: '1.1';
  summary: string;
  prompt: string;
  engine: 'live-llm' | 'deterministic-fallback';
  latencyMs: number;
  skillPath: string;
  hooks: CompiledHookRule[];
  genuiBlocks: GenUIBlock[];
  files: Record<string, string>;
  simulations: SimulationCase[];
}

export interface HooksSchemaValidation {
  valid: boolean;
  errors: string[];
  hookCount: number;
  events: string[];
}
