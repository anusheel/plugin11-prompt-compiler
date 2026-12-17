import {
  AGENT_CLIENTS as RAW_AGENT_CLIENTS,
  DECISION_PRECEDENCE as RAW_DECISION_PRECEDENCE,
  VALID_DECISIONS as RAW_VALID_DECISIONS,
  VALID_EVENTS as RAW_VALID_EVENTS,
  VALID_GENUI_TYPES as RAW_VALID_GENUI_TYPES,
  compileDeterministic as rawCompileDeterministic,
  normalizeCompilePayload as rawNormalizeCompilePayload,
  rebuildHooksJson as rawRebuildHooksJson,
  simulateCrossAgent as rawSimulateCrossAgent,
  slugify as rawSlugify,
  strictestDecision as rawStrictestDecision,
  validateHooksSchema as rawValidateHooksSchema,
} from './compilerCore.mjs';
import type {
  AgentClientId,
  ClientSimTrace,
  CompiledHookRule,
  CompileResponse,
  HookDecision,
  HookEvent,
  HooksSchemaValidation,
  SimulationCase,
} from './types';

export const VALID_EVENTS = RAW_VALID_EVENTS as HookEvent[];
export const VALID_DECISIONS = RAW_VALID_DECISIONS as HookDecision[];
export const DECISION_PRECEDENCE = RAW_DECISION_PRECEDENCE as HookDecision[];
export const VALID_GENUI_TYPES = RAW_VALID_GENUI_TYPES as string[];
export const AGENT_CLIENTS = RAW_AGENT_CLIENTS as Array<{
  id: AgentClientId;
  name: string;
  adapter: string;
  support: 'native' | 'shim';
  hookSupport: string;
  baseLatencyMs: number;
}>;

export function slugify(text: string): string {
  return rawSlugify(text);
}

export function strictestDecision(decisions: HookDecision[]): HookDecision {
  return rawStrictestDecision(decisions) as HookDecision;
}

export function rebuildHooksJson(hooks: CompiledHookRule[], slug: string): string {
  return rawRebuildHooksJson(hooks, slug);
}

export function compileDeterministic(rawPrompt: string): CompileResponse {
  return rawCompileDeterministic(rawPrompt) as CompileResponse;
}

export function simulateCrossAgent(
  hooks: CompiledHookRule[],
  simCase: SimulationCase
): ClientSimTrace[] {
  return rawSimulateCrossAgent(hooks, simCase) as ClientSimTrace[];
}

export function validateHooksSchema(
  hooksJsonInput: string | Record<string, unknown>
): HooksSchemaValidation {
  return rawValidateHooksSchema(hooksJsonInput) as HooksSchemaValidation;
}

export function normalizeCompilePayload(
  raw: unknown,
  prompt: string,
  meta?: {
    engine?: 'live-llm' | 'deterministic-fallback';
    latencyMs?: number;
  }
): CompileResponse {
  return rawNormalizeCompilePayload(raw, prompt, meta) as CompileResponse;
}
