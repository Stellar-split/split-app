/**
 * Integration tests: split API flow with mocked network and in-memory database.
 *
 * Covers setup/teardown, API mocking, and end-to-end data flow.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, jest } from "@jest/globals";

type SplitRecord = {
  id: string;
  name: string;
  amount: number;
  currency: string;
  ownerId: string;
  status: "pending" | "paid" | "cancelled";
};

type DbState = {
  splits: Map<string, SplitRecord>;
};

type ApiResponse<T> = { ok: boolean; status: number; json: () => Promise<T> };

function createInMemoryDb(): DbState {
  return { splits: new Map<string, SplitRecord>() };
}

function seedDb(db: DbState): void {
  db.splits.set("split-1", {
    id: "split-1",
    name: "Dinner",
    amount: 120,
    currency: "USD",
    ownerId: "user-1",
    status: "pending",
  });
  db.splits.set("split-2", {
    id: "split-2",
    name: "Taxi",
    amount: 45,
    currency: "USD",
    ownerId: "user-1",
    status: "paid",
  });
}

function clearDb(db: DbState): void {
  db.splits.clear();
}

function jsonResponse<T>(body: T, status = 200): ApiResponse<T> {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

async function apiRequest<T>(db: DbState, input: string, init?: RequestInit): Promise<ApiResponse<T>> {
  const method = (init?.method ?? "GET").toUpperCase();
  const url = new URL(input, "https://api.splits.test");
  const path = url.pathname;

  if (method === "POST" && path === "/splits") {
    const payload = JSON.parse(String(init?.body ?? "{}")) as Omit<SplitRecord, "id" | "status">;
    const record: SplitRecord = {
      id: `split-${db.splits.size + 1}`,
      status: "pending",
      ...payload,
    };
    db.splits.set(record.id, record);
    return jsonResponse(record as T, 201);
  }

  if (method === "GET" && path === "/splits") {
    const ownerId = url.searchParams.get("ownerId");
    const items = Array.from(db.splits.values()).filter((s) => !ownerId || s.ownerId === ownerId);
    return jsonResponse({ items } as T);
  }

  if (method === "GET" && path.startsWith("/splits/")) {
    const id = path.replace("/splits/", "");
    const record = db.splits.get(id);
    if (!record) return jsonResponse({ error: "Not found" } as T, 404);
    return jsonResponse(record as T);
  }

  if ((method === "PATCH" || method === "PUT") && path.startsWith("/splits/")) {
    const id = path.replace("/splits/", "");
    const existing = db.splits.get(id);
    if (!existing) return jsonResponse({ error: "Not found" } as T, 404);
    const patch = JSON.parse(String(init?.body ?? "{}")) as Partial<SplitRecord>;
    const updated = { ...existing, ...patch, id: existing.id };
    db.splits.set(id, updated);
    return jsonResponse(updated as T);
  }

  if (method === "DELETE" && path.startsWith("/splits/")) {
    const id = path.replace("/splits/", "");
    const existed = db.splits.delete(id);
    if (!existed) return jsonResponse({ error: "Not found" } as T, 404);
    return jsonResponse({ deleted: true, id } as T);
  }

  return jsonResponse({ error: "Unhandled request" } as T, 500);
}

describe("integrationTesting", () => {
  let db: DbState;
  let fetchMock: jest.Mock;

  beforeAll(() => {
    // Global API mock used by integration scenarios.
    fetchMock = jest.fn();
    (globalThis as unknown as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch;
  });

  beforeEach(() => {
    db = createInMemoryDb();
    seedDb(db);
    fetchMock.mockReset();
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
      apiRequest(db, String(input), init),
    );
  });

  afterEach(() => {
    clearDb(db);
    jest.clearAllMocks();
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  it("creates a split record and stores it in the database", async () => {
    const response = await fetch("https://api.splits.test/splits", {
      method: "POST",
      body: JSON.stringify({ name: "Groceries", amount: 80, currency: "USD", ownerId: "user-2" }),
    });

    expect(response.status).toBe(201);
    const body = (await response.json()) as SplitRecord;
    expect(body).toMatchObject({ name: "Groceries", amount: 80, ownerId: "user-2", status: "pending" });
    expect(db.splits.get(body.id)?.name).toBe("Groceries");
  });

  it("fetches an existing split by id", async () => {
    const response = await fetch("https://api.splits.test/splits/split-1");
    const body = (await response.json()) as SplitRecord;

    expect(response.ok).toBe(true);
    expect(body).toMatchObject({ id: "split-1", name: "Dinner", amount: 120 });
  });

  it("lists splits for a user through the mocked API", async () => {
    const response = await fetch("https://api.splits.test/splits?ownerId=user-1");
    const body = (await response.json()) as { items: SplitRecord[] };

    expect(response.status).toBe(200);
    expect(body.items).toHaveLength(2);
    expect(body.items.every((s) => s.ownerId === "user-1")).toBe(true);
  });

  it("returns a not-found error for an unknown split", async () => {
    const response = await fetch("https://api.splits.test/splits/unknown");
    const body = (await response.json()) as { error: string };

    expect(response.status).toBe(404);
    expect(body.error).toBe("Not found");
  });

  it("updates a split status and persists the change", async () => {
    const response = await fetch("https://api.splits.test/splits/split-1", {
      method: "PATCH",
      body: JSON.stringify({ status: "paid" }),
    });
    const body = (await response.json()) as SplitRecord;

    expect(response.ok).toBe(true);
    expect(body.status).toBe("paid");
    expect(db.splits.get("split-1")?.status).toBe("paid");
  });

  it("deletes a split and removes it from the database", async () => {
    const response = await fetch("https://api.splits.test/splits/split-2", { method: "DELETE" });
    const body = (await response.json()) as { deleted: boolean; id: string };

    expect(response.status).toBe(200);
    expect(body).toEqual({ deleted: true, id: "split-2" });
    expect(db.splits.has("split-2")).toBe(false);
  });

  it("supports a full create-fetch-update-delete integration flow", async () => {
    const createRes = await fetch("https://api.splits.test/splits", {
      method: "POST",
      body: JSON.stringify({ name: "Trip", amount: 300, currency: "USD", ownerId: "user-3" }),
    });
    const created = (await createRes.json()) as SplitRecord;

    const fetchRes = await fetch(`https://api.splits.test/splits/${created.id}`);
    const fetched = (await fetchRes.json()) as SplitRecord;
    expect(fetched.name).toBe("Trip");

    const updateRes = await fetch(`https://api.splits.test/splits/${created.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "paid" }),
    });
    const updated = (await updateRes.json()) as SplitRecord;
    expect(updated.status).toBe("paid");

    const deleteRes = await fetch(`https://api.splits.test/splits/${created.id}`, { method: "DELETE" });
    expect(deleteRes.status).toBe(200);
    expect(db.splits.has(created.id)).toBe(false);
  });
});
