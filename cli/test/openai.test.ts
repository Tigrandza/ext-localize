import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createProvider } from "../src/providers/index.ts";
import { OPENAI_DEFAULT_MODEL, OpenAIProvider } from "../src/providers/openai.ts";
import type { BatchRequest } from "../src/providers/types.ts";
import { OutputTruncatedError, ProviderError } from "../src/providers/types.ts";

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

const req: BatchRequest = {
  sourceLocale: "en",
  targetLocale: "de",
  terms: [],
  items: [
    { key: "a", text: "Save" },
    { key: "b", text: "Delete" },
  ],
};

/** Fake Chat Completions server that answers every call with `choice`. */
function fakeOpenAI(choice: unknown) {
  const calls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      headers: init?.headers as Record<string, string>,
      body: JSON.parse(String(init?.body)) as Record<string, unknown>,
    });
    return new Response(JSON.stringify({ choices: [choice] }), { status: 200 });
  }) as typeof fetch;
  return calls;
}

test("OpenAI provider: request shape and response parsing", async () => {
  const calls = fakeOpenAI({
    finish_reason: "stop",
    message: { content: JSON.stringify({ translations: [{ key: "a", text: "Speichern" }, { key: "b", text: "Löschen" }, { key: "zzz", text: "x" }] }) },
  });
  const p = new OpenAIProvider({ apiKey: "test-key", baseUrl: "https://api.openai.com/v1/" });
  assert.equal(p.label, `openai/${OPENAI_DEFAULT_MODEL}`);
  const out = await p.translateBatch(req);
  assert.deepEqual(out, { a: "Speichern", b: "Löschen" });
  assert.equal(calls.length, 1);
  const call = calls[0]!;
  assert.equal(call.url, "https://api.openai.com/v1/chat/completions");
  assert.equal(call.headers.authorization, "Bearer test-key");
  assert.equal(call.body.model, OPENAI_DEFAULT_MODEL);
  const rf = call.body.response_format as { type: string; json_schema: { strict: boolean; schema: unknown } };
  assert.equal(rf.type, "json_schema");
  assert.equal(rf.json_schema.strict, true);
  const msgs = call.body.messages as { role: string }[];
  assert.deepEqual(msgs.map((m) => m.role), ["system", "user"]);
  // No sampling or token parameters: current reasoning models reject some of them.
  assert.equal("temperature" in call.body, false);
  assert.equal("max_tokens" in call.body, false);
});

test("OpenAI provider: refusal and cut-off output", async () => {
  fakeOpenAI({ finish_reason: "stop", message: { content: null, refusal: "I can't help with that." } });
  const p = new OpenAIProvider({ apiKey: "k" });
  await assert.rejects(p.translateBatch(req), (e: unknown) => e instanceof ProviderError && /refused/.test(e.message));
  fakeOpenAI({ finish_reason: "length", message: { content: '{"translations":[{"key":"a","te' } });
  await assert.rejects(p.translateBatch(req), OutputTruncatedError);
});

test("OpenAI provider: default model only on api.openai.com", () => {
  delete process.env.OPENAI_BASE_URL;
  delete process.env.OPENAI_MODEL;
  process.env.OPENAI_API_KEY = "k";
  assert.equal(createProvider({ name: "openai" }).label, `openai/${OPENAI_DEFAULT_MODEL}`);
  assert.equal(createProvider({ name: "openai", model: "gpt-6-luna" }).label, "openai/gpt-6-luna");
  process.env.OPENAI_MODEL = "gpt-6.2-astra";
  assert.equal(createProvider({ name: "openai" }).label, "openai/gpt-6.2-astra");
  delete process.env.OPENAI_MODEL;
  // A local OpenAI-compatible server: no key needed, but a model is.
  process.env.OPENAI_BASE_URL = "http://localhost:1234/v1";
  delete process.env.OPENAI_API_KEY;
  assert.throws(() => createProvider({ name: "openai" }), /needs a model for http:\/\/localhost:1234\/v1/);
  assert.equal(createProvider({ name: "openai", model: "qwen3-8b" }).label, "openai/qwen3-8b");
});

test("OpenAI provider: missing key on api.openai.com", () => {
  delete process.env.OPENAI_BASE_URL;
  delete process.env.OPENAI_API_KEY;
  assert.throws(() => new OpenAIProvider({}), /OPENAI_API_KEY is not set/);
});
