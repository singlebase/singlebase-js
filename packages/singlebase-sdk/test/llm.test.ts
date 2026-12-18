import { jest } from "@jest/globals";
import { SinglebaseClient } from "../src/client.js";

function client(result: unknown, seen: any[]) {
  const fetchImpl = jest.fn(async (_url: unknown, init: any) => {
    seen.push(JSON.parse(init.body));
    return { ok: true, json: async () => ({ data: { result }, meta: {}, exec_time: 0.001 }) };
  }) as unknown as typeof fetch;
  return SinglebaseClient({
    baseUrl: `https://api-${Math.random().toString(36).slice(2)}.example.com`,
    urlAccessKey: "abc123",
    apiKey: "wk_test",
    fetch: fetchImpl,
    auth: { autoRefresh: false }
  });
}

describe("sbc.llm verdict helpers", () => {
  it("decision sends llm.decision and returns the verdict itself", async () => {
    const seen: any[] = [];
    const verdict = { decision: "approve", confidence: 0.8, reason: "Exception applies." };
    const sbc = client(verdict, seen);

    const result = await sbc.llm.decision({
      content: "Order 1042",
      input: "Approve?",
      options: ["approve", "reject"],
      allow_unsure: true
    });

    expect(seen[0].operation).toBe("llm.decision");
    expect(seen[0].payload).toEqual({
      content: "Order 1042",
      input: "Approve?",
      options: ["approve", "reject"],
      allow_unsure: true
    });
    expect(result).toEqual(verdict);
  });

  it("moderation sends llm.moderation and returns the verdict itself", async () => {
    const seen: any[] = [];
    const verdict = {
      flagged: true,
      action: "review",
      categories: [{ name: "spam", severity: "medium" }],
      reason: "Promotional."
    };
    const sbc = client(verdict, seen);

    const result = await sbc.llm.moderation({ content: "Buy now!", categories: ["spam"] });

    expect(seen[0].operation).toBe("llm.moderation");
    expect(seen[0].payload).toEqual({ content: "Buy now!", categories: ["spam"] });
    expect(result.action).toBe("review");
    expect(result).toEqual(verdict);
  });

  it("other llm operations still go through the proxy", async () => {
    const seen: any[] = [];
    const sbc = client("text", seen);
    expect(await sbc.llm.summarize({ content: "x" })).toEqual({ result: "text" });
    expect(seen[0].operation).toBe("llm.summarize");
  });
});
