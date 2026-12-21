import { ApiError, buildUrl, createApiClient } from "../lib/integrations/apiIntegration";

/** A Response-like object; jsdom has no global Response. */
function reply(status: number, body?: unknown, contentType = "application/json") {
  const text = body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body);
  return {
    status,
    ok: status >= 200 && status < 300,
    url: "https://api.example.com/x",
    headers: { get: (name: string) => (name.toLowerCase() === "content-type" ? contentType : null) },
    text: async () => text,
  } as unknown as Response;
}

function client(responses: (Response | Error)[], extra = {}) {
  const fetch = jest.fn(async () => {
    const next = responses.shift();
    if (!next) throw new Error("no more responses");
    if (next instanceof Error) throw next;
    return next;
  });
  const sleep = jest.fn(async () => {});
  const api = createApiClient({ baseUrl: "https://api.example.com/v1", fetch, sleep, ...extra });
  return { api, fetch, sleep };
}

describe("API integration framework", () => {
  it("builds the request: URL with query, auth and default headers, JSON body", async () => {
    const { api, fetch } = client([reply(201, { id: "inv_1" })], {
      headers: { "X-Client": "split-app" },
      getToken: async () => "secret-token",
    });

    const result = await api.post("/invoices", { amount: 10 }, { query: { draft: true, tag: ["a", "b"], skip: undefined } });

    expect(result).toEqual({ id: "inv_1" });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.example.com/v1/invoices?draft=true&tag=a&tag=b");
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"amount":10}');
    expect(init.headers).toMatchObject({
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: "Bearer secret-token",
      "X-Client": "split-app",
    });
    expect(buildUrl("https://api.example.com/", "/rates", { q: null })).toBe("https://api.example.com/rates");
  });

  it("parses JSON, text and empty responses by content type", async () => {
    const { api } = client([reply(200, { ok: true }), reply(200, "pong", "text/plain"), reply(204)]);
    await expect(api.get("/status")).resolves.toEqual({ ok: true });
    await expect(api.get("/ping")).resolves.toBe("pong");
    await expect(api.delete("/invoices/1")).resolves.toBeUndefined();
  });

  it("validates responses with a parser and reports a mismatch as a parse error", async () => {
    const parseRate = (data: unknown) => {
      const rate = (data as { rate?: unknown })?.rate;
      if (typeof rate !== "number") throw new Error("rate must be a number");
      return rate;
    };
    const { api } = client([reply(200, { rate: 0.12 }), reply(200, { rate: "high" }), reply(200, "{not json")]);

    await expect(api.get("/rates/XLM", { parse: parseRate })).resolves.toBe(0.12);
    await expect(api.get("/rates/XLM", { parse: parseRate })).rejects.toMatchObject({
      kind: "parse",
      message: expect.stringContaining("rate must be a number"),
      retryable: false,
    });
    await expect(api.get("/broken")).rejects.toMatchObject({ kind: "parse", message: expect.stringContaining("Invalid JSON") });
  });

  it("turns HTTP errors into ApiError with the status and the server's message", async () => {
    const { api, fetch } = client([reply(422, { error: { message: "amount must be positive" } })]);
    const error = await api.post("/invoices", { amount: -1 }).catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: "http", status: 422, message: "amount must be positive", retryable: false });
    expect(error.body).toEqual({ error: { message: "amount must be positive" } });
    expect(fetch).toHaveBeenCalledTimes(1); // a 4xx is not retried
  });

  it("retries 5xx, 429 and network failures with backoff, then gives up", async () => {
    const { api, fetch, sleep } = client([reply(503), new TypeError("Failed to fetch"), reply(200, { ok: 1 })]);
    await expect(api.get("/flaky")).resolves.toEqual({ ok: 1 });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([300, 600]);

    const exhausted = client([reply(429), reply(429), reply(429)]);
    await expect(exhausted.api.get("/limited")).rejects.toMatchObject({ kind: "http", status: 429, retryable: true });
    expect(exhausted.fetch).toHaveBeenCalledTimes(3); // 1 attempt + 2 retries
  });

  it("aborts a request that exceeds its timeout and reports it as a timeout", async () => {
    jest.useFakeTimers();
    try {
      const fetch = jest.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener("abort", () => reject(new Error("The operation was aborted")));
          }),
      );
      const api = createApiClient({ baseUrl: "https://api.example.com", fetch: fetch as unknown as typeof globalThis.fetch, retries: 0 });
      const pending = api.get("/slow", { timeoutMs: 2000 }).catch((e) => e);

      await jest.advanceTimersByTimeAsync(2000);
      const error = await pending;
      expect(error).toMatchObject({ kind: "timeout", retryable: true });
      expect(error.message).toMatch(/timed out after 2000 ms/);
    } finally {
      jest.useRealTimers();
    }
  });
});
