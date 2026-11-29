import { fetchJson, withRetry } from "../retry.ts";
import { RESPONSE_SCHEMA, buildUserPrompt, systemPromptFor, parseTranslations } from "./prompt.ts";
import type { BatchRequest, Provider } from "./types.ts";
import { LLM_LIMITS, OutputTruncatedError, ProviderError } from "./types.ts";

/**
 * Default model on api.openai.com (GPT-6.2 Sol, the mid-price model). Other
 * OpenAI-compatible servers have their own model names, so there is no default there.
 */
export const OPENAI_DEFAULT_MODEL = "gpt-6.2-sol";

export interface OpenAIOptions {
  /** Default: OPENAI_DEFAULT_MODEL on api.openai.com; required for other servers. */
  model?: string;
  /** Default: OPENAI_BASE_URL or https://api.openai.com/v1. Any OpenAI-compatible server works. */
  baseUrl?: string;
  apiKey?: string;
}

/**
 * OpenAI Chat Completions with a strict JSON schema response format.
 * Also works with OpenAI-compatible local servers (LM Studio, vLLM, llama.cpp)
 * through OPENAI_BASE_URL. On api.openai.com the model defaults to
 * OPENAI_DEFAULT_MODEL; other servers need --model.
 */
export class OpenAIProvider implements Provider {
  readonly name = "openai";
  readonly label: string;
  readonly limits = LLM_LIMITS;
  readonly canShorten = true;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly apiKey: string | undefined;

  constructor(opts: OpenAIOptions) {
    this.baseUrl = (opts.baseUrl ?? process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/+$/, "");
    const official = this.baseUrl.includes("api.openai.com");
    const model = opts.model ?? (official ? OPENAI_DEFAULT_MODEL : undefined);
    if (!model) throw new ProviderError(`openai needs a model for ${this.baseUrl}: pass --model (or set OPENAI_MODEL)`);
    this.model = model;
    this.apiKey = opts.apiKey ?? process.env.OPENAI_API_KEY;
    if (!this.apiKey && official) {
      throw new ProviderError("OPENAI_API_KEY is not set");
    }
    this.label = `openai/${this.model}`;
  }

  async translateBatch(req: BatchRequest): Promise<Record<string, string>> {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (this.apiKey) headers.authorization = `Bearer ${this.apiKey}`;
    const body = {
      model: this.model,
      messages: [
        { role: "system", content: systemPromptFor(req.kind) },
        { role: "user", content: buildUserPrompt(req) },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: "translations", strict: true, schema: RESPONSE_SCHEMA },
      },
    };
    const data = (await withRetry(() =>
      fetchJson(`${this.baseUrl}/chat/completions`, { method: "POST", headers, body: JSON.stringify(body) }),
    )) as { choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[] };
    const choice = data.choices?.[0];
    if (!choice?.message) throw new ProviderError("response has no choices");
    if (choice.message.refusal) throw new ProviderError(`model refused: ${choice.message.refusal}`);
    if (choice.finish_reason === "length") throw new OutputTruncatedError();
    return parseTranslations(choice.message.content ?? "", req);
  }
}
