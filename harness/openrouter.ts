// Minimal OpenRouter client. The key is read at call time from ~/.config/openrouter/api-key
// (or $OPENROUTER_API_KEY) and never logged.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

let cachedKey: string | undefined;
function apiKey(): string {
  if (cachedKey) return cachedKey;
  const env = process.env.OPENROUTER_API_KEY?.trim();
  if (env) return (cachedKey = env);
  try { return (cachedKey = readFileSync(join(homedir(), ".config/openrouter/api-key"), "utf8").trim()); }
  catch { throw new Error("No OpenRouter key: set OPENROUTER_API_KEY or create ~/.config/openrouter/api-key"); }
}

export interface ChatResult { content: string; reasoning: string; usage?: any; costUsd?: number; ms: number; finish?: string; providerModel?: string }

export async function chat(model: string, messages: any[], opts: { maxTokens?: number; temperature?: number; effort?: string; json?: boolean; timeoutMs?: number; provider?: any } = {}): Promise<ChatResult> {
  const body: any = { model, messages, stream: true, max_tokens: opts.maxTokens ?? 64000, usage: { include: true } };
  if (opts.temperature !== undefined) body.temperature = opts.temperature;
  if (opts.effort) body.reasoning = { effort: opts.effort };
  if (opts.json) body.response_format = { type: "json_object" };
  if (opts.provider) body.provider = opts.provider;
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(new Error("total timeout")), opts.timeoutMs ?? 60 * 60_000);
  let idle: any; const poke = () => { clearTimeout(idle); idle = setTimeout(() => ctl.abort(new Error("stream idle 5 min")), 5 * 60_000); }; poke();
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST", signal: ctl.signal,
      headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json", "X-Title": "FartBench" },
      body: JSON.stringify(body),
    });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 500)}`);
    let content = "", reasoning = "", usage: any, finish: string | undefined, providerModel: string | undefined, buf = "";
    const dec = new TextDecoder();
    for await (const chunk of res.body as any) {
      poke(); buf += dec.decode(chunk, { stream: true });
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") continue;
        let j: any; try { j = JSON.parse(data); } catch { continue; }
        if (j.error) throw new Error(`stream error: ${JSON.stringify(j.error).slice(0, 500)}`);
        const d = j.choices?.[0]?.delta;
        if (d?.content) content += d.content;
        if (d?.reasoning) reasoning += d.reasoning;
        if (j.choices?.[0]?.finish_reason) finish = j.choices[0].finish_reason;
        if (j.usage) usage = j.usage;
        if (j.model) providerModel = j.model;
      }
    }
    return { content, reasoning, usage, costUsd: usage?.cost, ms: Date.now() - t0, finish, providerModel };
  } finally { clearTimeout(timer); clearTimeout(idle); }
}

export async function pool<T, R>(items: T[], n: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}

export const slugId = (model: string) => model.replace(/[/:]/g, "__");
