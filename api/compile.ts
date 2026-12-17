import {
  compileDeterministic,
  normalizeCompilePayload,
} from '../src/lib/compilerCore.mjs';

interface ServerlessReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ServerlessRes {
  status: (code: number) => ServerlessRes;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: (body?: string) => void;
}

const MAX_PROMPT_CHARS = 600;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_CALLS = 15;
const ipHits = new Map<string, number[]>();

const SYSTEM_PROMPT = `You are the Agent Plugins 1.1 Compiler.
Compile a plain-English agent policy into concise, valid JSON matching this exact shape:
{
  "pluginName": "Short Plugin Title",
  "slug": "kebab-case-slug",
  "summary": "1 concise sentence summarizing what the plugin enforces",
  "hooks": [
    {
      "id": "kebab-case-id",
      "name": "Short Rule Title",
      "event": "SessionStart | PreToolUse | PostToolUse | Stop",
      "matcher": "Bash|Shell | Write|Edit | Read | mcp__.* | .*",
      "inputPattern": "Regex matching tool args",
      "decision": "deny | defer | ask | allow",
      "command": "./scripts/rule.mjs",
      "timeoutMs": 3000,
      "failMode": "closed",
      "description": "Short 1-line rule explanation",
      "enabled": true
    }
  ],
  "simulations": [
    {
      "id": "sim-1",
      "label": "Short tool: command",
      "tool": "Bash | Read | Write | mcp__tool",
      "input": "Realistic command or path",
      "event": "PreToolUse | PostToolUse",
      "expectedSummary": "Expected outcome"
    }
  ]
}
Rules: Output ONLY compact JSON. 3-4 hooks (deny > defer > ask > allow). 4 realistic simulations (mix blocked/asked/allowed).`;

function getHeader(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string
): string {
  if (!headers) return '';
  const val = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(val) ? val[0] || '' : val || '';
}

function isAllowedOrigin(req: ServerlessReq): boolean {
  if (process.env.VERCEL !== '1') return true;
  const fetchSite = getHeader(req.headers, 'sec-fetch-site').toLowerCase();
  if (fetchSite === 'same-origin') return true;

  const candidate = getHeader(req.headers, 'origin') || getHeader(req.headers, 'referer');
  if (!candidate) return false;

  const extraAllowed = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  try {
    const host = new URL(candidate).hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return true;
    if (host === 'plugin11-prompt-compiler.vercel.app') return true;
    if (/^plugin11-prompt-compiler-[a-z0-9-]+\.vercel\.app$/.test(host)) return true;
    if (extraAllowed.includes(host) || extraAllowed.includes(candidate.toLowerCase())) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function checkRateLimit(req: ServerlessReq): boolean {
  const forwarded = getHeader(req.headers, 'x-forwarded-for');
  const ip = forwarded.split(',')[0]?.trim() || 'unknown';
  const now = Date.now();
  const recent = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_CALLS) {
    ipHits.set(ip, recent);
    return false;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return true;
}

function extractPrompt(body: unknown): string {
  if (!body) return '';
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body) as { prompt?: unknown };
      return typeof parsed.prompt === 'string'
        ? parsed.prompt.trim().slice(0, MAX_PROMPT_CHARS)
        : '';
    } catch {
      return '';
    }
  }
  if (typeof body === 'object' && body !== null && 'prompt' in body) {
    const val = (body as { prompt?: unknown }).prompt;
    return typeof val === 'string' ? val.trim().slice(0, MAX_PROMPT_CHARS) : '';
  }
  return '';
}

function parseModelJson(content: string): unknown {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('Invalid model JSON');
  }
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  if (!isAllowedOrigin(req)) {
    res.status(403).json({ error: 'Forbidden origin.' });
    return;
  }

  const prompt = extractPrompt(req.body);
  if (!prompt) {
    res.status(400).json({ error: 'A non-empty plain-English policy prompt is required.' });
    return;
  }

  const startedAt = Date.now();
  const baseUrl = (
    process.env.LLM_BASE_URL ||
    process.env.GPU_LLM_BASE_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const model = (process.env.LLM_MODEL || process.env.GPU_LLM_MODEL || '').trim();
  const apiKey = (process.env.LLM_API_KEY || process.env.GPU_LLM_API_KEY || '').trim();
  const usePrefill = process.env.LLM_JSON_PREFILL === '1';

  if (baseUrl && model && apiKey && checkRateLimit(req)) {
    try {
      const prefix = '{';
      const userMessage = `Compile this policy into an Agent Plugins 1.1 bundle:\n\n${prompt}`;
      const upstream = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.15,
          max_tokens: 1100,
          ...(usePrefill
            ? {
                continue_final_message: true,
                add_generation_prompt: false,
                messages: [
                  { role: 'system', content: SYSTEM_PROMPT },
                  { role: 'user', content: userMessage },
                  { role: 'assistant', content: prefix },
                ],
              }
            : {
                response_format: { type: 'json_object' },
                messages: [
                  { role: 'system', content: SYSTEM_PROMPT },
                  { role: 'user', content: userMessage },
                ],
              }),
        }),
        signal: AbortSignal.timeout(9000),
      });

      if (upstream.ok) {
        const data = (await upstream.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const rawContent = data?.choices?.[0]?.message?.content;
        if (typeof rawContent === 'string' && rawContent.trim()) {
          const fullText =
            usePrefill && !rawContent.trim().startsWith('{')
              ? `${prefix}${rawContent}`
              : rawContent;
          const parsed = parseModelJson(fullText);
          const latencyMs = Math.max(1, Date.now() - startedAt);
          const normalized = normalizeCompilePayload(parsed, prompt, {
            engine: 'live-llm',
            latencyMs,
          });
          res.status(200).json(normalized);
          return;
        }
      }
    } catch {
      // Fall through cleanly to deterministic compiler
    }
  }

  const fallback = compileDeterministic(prompt);
  const latencyMs = Math.max(1, Date.now() - startedAt);
  res.status(200).json({
    ...fallback,
    engine: 'deterministic-fallback',
    latencyMs,
  });
}
