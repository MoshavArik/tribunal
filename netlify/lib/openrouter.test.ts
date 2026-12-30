import { describe, expect, it, vi } from "vitest";
import { callModel, ModelCallError } from "./openrouter.ts";

const messages = [{ role: "user" as const, content: "hello" }];
const reply = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));
const good = {
  choices: [{ finish_reason: "stop", message: { content: "An argument." } }],
  usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15, cost: 0 },
};

describe("callModel", () => {
  it("returns the text and the usage the router reported", async () => {
    const fetchMock = reply(good);
    const result = await callModel("a/b:free", messages, "key", fetchMock);
    expect(result).toEqual({
      text: "An argument.",
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15, cost_usd: 0 },
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(JSON.parse(String(init?.body))).toEqual({ model: "a/b:free", messages });
  });

  it("keeps missing usage as null and does not estimate it", async () => {
    const result = await callModel("a/b:free", messages, "key", reply({ choices: good.choices }));
    expect(result.usage).toEqual({
      prompt_tokens: null, completion_tokens: null, total_tokens: null, cost_usd: null,
    });
  });

  it.each([
    ["an overloaded model", { error: { message: "x", code: 429 } }, 429, /overloaded/],
    ["an error inside a 200 reply", { error: { message: "x", code: 502 } }, 200, /502/],
    ["an empty answer", { choices: [{ finish_reason: "stop", message: { content: " " } }] }, 200, /empty/],
    ["an answer that was cut off", { choices: [{ finish_reason: "length", message: { content: "Half" } }] }, 200, /cut off/],
  ])("fails on %s", async (_name, body, status, reason) => {
    const call = callModel("a/b:free", messages, "key", reply(body, status));
    await expect(call).rejects.toThrow(ModelCallError);
    await expect(callModel("a/b:free", messages, "key", reply(body, status))).rejects.toThrow(reason);
  });

  it("keeps the tokens of an answer that was cut off, for the budget", async () => {
    const cut = { choices: [{ finish_reason: "length", message: { content: "Half" } }], usage: good.usage };
    await expect(callModel("a/b:free", messages, "key", reply(cut))).rejects.toMatchObject({
      usage: { total_tokens: 15, cost_usd: 0 },
    });
  });

  it("reports a timeout and a network failure as failed calls", async () => {
    const failing = (name: string) => vi.fn<typeof fetch>(async () => { throw new DOMException("x", name); });
    await expect(callModel("a/b:free", messages, "key", failing("TimeoutError"))).rejects.toThrow(/in time/);
    await expect(callModel("a/b:free", messages, "key", failing("NetworkError"))).rejects.toThrow(/reach/);
  });
});
