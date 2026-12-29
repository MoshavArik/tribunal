// One chat completion through OpenRouter. Token counts and cost are what the router reports, never an estimate.

export interface Message {
  role: "system" | "user";
  content: string;
}

export interface Usage {
  prompt_tokens: number | null;
  completion_tokens: number | null;
  total_tokens: number | null;
  cost_usd: number | null;
}

export interface ModelResult {
  text: string;
  usage: Usage;
}

/** A failed call. The message is stored and shown to visitors, so it never holds the provider's raw reply. */
export class ModelCallError extends Error {}

interface RouterReply {
  error?: { code?: number };
  choices?: { finish_reason?: string; message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number; cost?: number };
}

// Free models that reason can take minutes. A Netlify background function may run for 15.
const TIMEOUT_MS = 10 * 60 * 1000;

export async function callModel(
  model: string,
  messages: Message[],
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<ModelResult> {
  let status: number;
  let reply: RouterReply;
  try {
    const response = await fetchFn("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = response.status;
    reply = (await response.json()) as RouterReply;
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError") throw new ModelCallError("the model did not answer in time");
    if (name === "SyntaxError") throw new ModelCallError("the model provider sent an unreadable reply");
    throw new ModelCallError("could not reach the model provider");
  }

  // OpenRouter can also report an error inside a reply with status 200.
  if (status !== 200 || reply.error) {
    const code = reply.error?.code ?? status;
    if (code === 429) throw new ModelCallError("the model is overloaded or the free limit is reached (429)");
    throw new ModelCallError(`the model provider returned an error (${code})`);
  }

  const choice = reply.choices?.[0];
  const text = choice?.message?.content ?? "";
  if (choice?.finish_reason === "length") throw new ModelCallError("the answer was cut off at the length limit");
  if (text.trim() === "") throw new ModelCallError("the model returned an empty answer");

  return {
    text,
    usage: {
      prompt_tokens: reply.usage?.prompt_tokens ?? null,
      completion_tokens: reply.usage?.completion_tokens ?? null,
      total_tokens: reply.usage?.total_tokens ?? null,
      cost_usd: reply.usage?.cost ?? null,
    },
  };
}
