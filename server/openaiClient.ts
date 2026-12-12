import OpenAI from 'openai';

export type SupportedOpenAIModel = 'gpt-4o-mini' | 'gpt-4o' | 'gpt-4.1-mini' | 'gpt-4.1';

const ALLOWED_OPENAI_MODELS = new Set<string>([
  'gpt-4o-mini',
  'gpt-4o',
  'gpt-4.1-mini',
  'gpt-4.1',
  'gpt-4o-2024-08-06',
]);

export const DEFAULT_OPENAI_MODEL: SupportedOpenAIModel = 'gpt-4o-mini';

export function redactSecrets(input: string): string {
  return input
    .replace(/\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{12,}/g, '[REDACTED_OPENAI_KEY]')
    .replace(/\bAIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_API_KEY]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{12,}/gi, 'Bearer [REDACTED_TOKEN]');
}

export function resolveOpenAIModel(requested: unknown): string {
  if (typeof requested === 'string' && ALLOWED_OPENAI_MODELS.has(requested.trim())) {
    return requested.trim();
  }
  return DEFAULT_OPENAI_MODEL;
}

export function getOpenAIClient(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_OPENAI_API_KEY') {
    return null;
  }
  return new OpenAI({ apiKey });
}

export function parseUpstreamOpenAIError(
  err: unknown,
  fallbackMessage: string
): { status: number; message: string; code: string } {
  const e = err as { status?: number; code?: string; message?: string };
  const rawMessage = redactSecrets(
    e?.message || (err instanceof Error ? err.message : fallbackMessage)
  );
  const status = typeof e?.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 502;

  if (status === 401) {
    return {
      status: 502,
      code: 'OPENAI_AUTH_FAILED',
      message:
        'OpenAI authentication failed on the server. Verify OPENAI_API_KEY in your backend secrets.',
    };
  }
  if (status === 429) {
    return {
      status: 429,
      code: 'OPENAI_RATE_LIMITED',
      message:
        'OpenAI rate limit or quota reached. Please wait a moment and retry, or choose another provider in Settings.',
    };
  }
  if (err instanceof SyntaxError) {
    return {
      status: 502,
      code: 'INVALID_JSON_RESPONSE',
      message: 'OpenAI returned an unreadable structured JSON payload. Please retry.',
    };
  }
  return {
    status,
    code: typeof e?.code === 'string' && e.code ? e.code : 'OPENAI_REQUEST_FAILED',
    message: rawMessage || fallbackMessage,
  };
}

export async function generateOpenAIStructuredJson(params: {
  client: OpenAI;
  model: string;
  prompt: string;
  systemInstruction: string;
  schemaName: string;
  jsonSchema: Record<string, unknown>;
  parseJson: (raw: string) => unknown;
}): Promise<{ parsed: unknown; modelUsed: string }> {
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await params.client.responses.create({
        model: params.model,
        instructions: params.systemInstruction,
        input: params.prompt,
        text: {
          format: {
            type: 'json_schema',
            name: params.schemaName,
            strict: true,
            schema: params.jsonSchema,
          },
        },
      });

      // Check explicitly for structured output refusal
      for (const item of response.output || []) {
        if (item.type === 'message' && Array.isArray(item.content)) {
          const refusal = item.content.find((c) => c.type === 'refusal');
          if (refusal && 'refusal' in refusal && typeof refusal.refusal === 'string') {
            throw new Error(`OpenAI declined to process the request: ${refusal.refusal}`);
          }
        }
      }

      const rawText = (response.output_text || '').trim();
      if (!rawText) {
        throw new Error('OpenAI returned an empty structured response.');
      }

      const parsed = params.parseJson(rawText);
      return { parsed, modelUsed: response.model || params.model };
    } catch (err: unknown) {
      lastErr = err;
      const { status } = parseUpstreamOpenAIError(err, 'OpenAI request failed');
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        throw err;
      }
      if (attempt === 0 && (status === 429 || status === 500 || status === 502 || status === 503)) {
        await new Promise((r) => setTimeout(r, 700));
      }
    }
  }

  throw lastErr ?? new Error('OpenAI structured output request failed.');
}
