import "@testing-library/jest-dom";

/**
 * Global Jest setup.
 *
 * Provides reliable mocks for browser APIs used by the error handling,
 * retry, and offline queue features so tests run deterministically in jsdom.
 */

/* -------------------------------------------------------------------------- */
/*                              IndexedDB mock                                */
/* -------------------------------------------------------------------------- */

type StoreRecord = Record<string, unknown>;

class MockIDBRequest<T = unknown> {
  result: T | undefined = undefined;
  error: Error | null = null;
  readyState: "pending" | "done" = "pending";
  source: unknown = null;
  transaction: unknown = null;
  onsuccess: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  addEventListener(type: string, listener: (event: unknown) => void): void {
    if (type === "success") this.onsuccess = listener;
    if (type === "error") this.onerror = listener;
  }

  removeEventListener(type: string, listener: (event: unknown) => void): void {
    if (type === "success" && this.onsuccess === listener) this.onsuccess = null;
    if (type === "error" && this.onerror === listener) this.onerror = null;
  }
}

class MockIDBObjectStore {
  constructor(
    private readonly data: Map<string, StoreRecord>,
    private readonly name: string,
  ) {}

  private schedule<T>(request: MockIDBRequest<T>, fn: () => T): MockIDBRequest<T> {
    queueMicrotask(() => {
      try {
        request.result = fn();
        request.readyState = "done";
        request.onsuccess?.({ target: request });
      } catch (err) {
        request.error = err as Error;
        request.readyState = "done";
        request.onerror?.({ target: request });
      }
    });
    return request;
  }

  put(value: StoreRecord, key?: string): MockIDBRequest<string> {
    const request = new MockIDBRequest<string>();
    const recordKey = key ?? (value.id as string) ?? String(Date.now());
    return this.schedule(request, () => {
      this.data.set(recordKey, { ...value });
      return recordKey;
    });
  }

  add(value: StoreRecord, key?: string): MockIDBRequest<string> {
    return this.put(value, key);
  }

  get(key: string): MockIDBRequest<StoreRecord | undefined> {
    const request = new MockIDBRequest<StoreRecord | undefined>();
    return this.schedule(request, () => this.data.get(key));
  }

  getAll(): MockIDBRequest<StoreRecord[]> {
    const request = new MockIDBRequest<StoreRecord[]>();
    return this.schedule(request, () => Array.from(this.data.values()));
  }

  delete(key: string): MockIDBRequest<undefined> {
    const request = new MockIDBRequest<undefined>();
    return this.schedule(request, () => {
      this.data.delete(key);
      return undefined;
    });
  }

  clear(): MockIDBRequest<undefined> {
    const request = new MockIDBRequest<undefined>();
    return this.schedule(request, () => {
      this.data.clear();
      return undefined;
    });
  }

  count(): MockIDBRequest<number> {
    const request = new MockIDBRequest<number>();
    return this.schedule(request, () => this.data.size);
  }

  createIndex(): unknown {
    return {};
  }

  index(): unknown {
    return {};
  }

  get name_(): string {
    return this.name;
  }
}

class MockIDBTransaction {
  oncomplete: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onabort: ((event: unknown) => void) | null = null;
  error: Error | null = null;
  mode: string;

  constructor(
    private readonly db: MockIDBDatabase,
    storeNames: string | string[],
    mode: string = "readonly",
  ) {
    this.mode = mode;
    this.storeNames = Array.isArray(storeNames) ? storeNames : [storeNames];
    queueMicrotask(() => this.oncomplete?.({ target: this }));
  }

  storeNames: string[];

  objectStore(name: string): MockIDBObjectStore {
    return this.db.getStore(name);
  }

  abort(): void {
    this.onabort?.({ target: this });
  }
}

class MockIDBDatabase {
  readonly name: string;
  readonly version: number;
  readonly objectStoreNames: { contains: (name: string) => boolean };
  onclose: (() => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onversionchange: ((event: unknown) => void) | null = null;

  private readonly stores = new Map<string, Map<string, StoreRecord>>();

  constructor(name: string, version: number) {
    this.name = name;
    this.version = version;
    this.objectStoreNames = {
      contains: (storeName: string) => this.stores.has(storeName),
    };
  }

  getStore(name: string): MockIDBObjectStore {
    let data = this.stores.get(name);
    if (!data) {
      data = new Map<string, StoreRecord>();
      this.stores.set(name, data);
    }
    return new MockIDBObjectStore(data, name);
  }

  createObjectStore(name: string): MockIDBObjectStore {
    return this.getStore(name);
  }

  deleteObjectStore(name: string): void {
    this.stores.delete(name);
  }

  transaction(
    storeNames: string | string[],
    mode: string = "readonly",
  ): MockIDBTransaction {
    return new MockIDBTransaction(this, storeNames, mode);
  }

  close(): void {
    this.onclose?.();
  }
}

class MockIDBOpenDBRequest extends MockIDBRequest<MockIDBDatabase> {
  onupgradeneeded: ((event: unknown) => void) | null = null;
  onblocked: ((event: unknown) => void) | null = null;
}

const openDatabases = new Map<string, MockIDBDatabase>();

const mockIndexedDB = {
  open(name: string, version: number = 1): MockIDBOpenDBRequest {
    const request = new MockIDBOpenDBRequest();
    queueMicrotask(() => {
      try {
        const existing = openDatabases.get(name);
        const db = existing ?? new MockIDBDatabase(name, version);
        const isNew = !existing;
        openDatabases.set(name, db);
        request.result = db;
        if (isNew) {
          request.onupgradeneeded?.({ target: request, oldVersion: 0, newVersion: version });
        }
        request.readyState = "done";
        request.onsuccess?.({ target: request });
      } catch (err) {
        request.error = err as Error;
        request.readyState = "done";
        request.onerror?.({ target: request });
      }
    });
    return request;
  },

  deleteDatabase(name: string): MockIDBRequest<undefined> {
    const request = new MockIDBRequest<undefined>();
    queueMicrotask(() => {
      openDatabases.delete(name);
      request.result = undefined;
      request.readyState = "done";
      request.onsuccess?.({ target: request });
    });
    return request;
  },

  cmp(a: unknown, b: unknown): number {
    if (a === b) return 0;
    return (a as number) < (b as number) ? -1 : 1;
  },
};

Object.defineProperty(globalThis, "indexedDB", {
  value: mockIndexedDB,
  writable: true,
  configurable: true,
});

Object.defineProperty(globalThis, "IDBKeyRange", {
  value: {
    only: (value: unknown) => ({ only: value }),
    lowerBound: (value: unknown) => ({ lowerBound: value }),
    upperBound: (value: unknown) => ({ upperBound: value }),
    bound: (lower: unknown, upper: unknown) => ({ lower, upper }),
  },
  writable: true,
  configurable: true,
});

/* -------------------------------------------------------------------------- */
/*                          navigator.onLine mock                             */
/* -------------------------------------------------------------------------- */

let onlineState = true;

Object.defineProperty(globalThis.navigator, "onLine", {
  get: () => onlineState,
  configurable: true,
});

/**
 * Test helper: set the simulated connectivity state and dispatch the
 * corresponding online/offline event on window.
 */
export function setOnlineState(online: boolean): void {
  onlineState = online;
  const event = new Event(online ? "online" : "offline");
  window.dispatchEvent(event);
}

Object.defineProperty(globalThis, "__setOnlineState", {
  value: setOnlineState,
  writable: true,
  configurable: true,
});

/* -------------------------------------------------------------------------- */
/*                          online/offline events                             */
/* -------------------------------------------------------------------------- */

// jsdom does not implement online/offline events; ensure listeners work.
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    onlineState = true;
  });
  window.addEventListener("offline", () => {
    onlineState = false;
  });
}

/* -------------------------------------------------------------------------- */
/*                                  fetch mock                                */
/* -------------------------------------------------------------------------- */

type FetchMockHandler = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response> | Response;

const defaultFetchHandler: FetchMockHandler = () =>
  Promise.resolve(
    new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );

let fetchHandler: FetchMockHandler = defaultFetchHandler;

const fetchMock = jest.fn((input: RequestInfo | URL, init?: RequestInit) =>
  Promise.resolve(fetchHandler(input, init)),
);

Object.defineProperty(globalThis, "fetch", {
  value: fetchMock,
  writable: true,
  configurable: true,
});

/**
 * Test helper: override the fetch implementation for the current test.
 */
export function mockFetch(handler: FetchMockHandler): void {
  fetchHandler = handler;
}

/**
 * Test helper: reset fetch to the default successful response.
 */
export function resetFetchMock(): void {
  fetchHandler = defaultFetchHandler;
  fetchMock.mockClear();
}

Object.defineProperty(globalThis, "__mockFetch", {
  value: mockFetch,
  writable: true,
  configurable: true,
});

Object.defineProperty(globalThis, "__resetFetchMock", {
  value: resetFetchMock,
  writable: true,
  configurable: true,
});

/* -------------------------------------------------------------------------- */
/*                                Worker mock                                 */
/* -------------------------------------------------------------------------- */

type WorkerListener = (event: unknown) => void;

/**
 * Deterministic Worker mock for jsdom.
 *
 * Messages posted to the worker are echoed back to the main thread on a
 * microtask so tests can await message round-trips without real threads.
 * Tests may override the behaviour via `__setWorkerHandler`.
 */
type WorkerHandler = (data: unknown, worker: MockWorker) => unknown;

let workerHandler: WorkerHandler | null = null;

class MockWorker {
  static instances: MockWorker[] = [];

  readonly url: string | URL;
  readonly options: unknown;

  onmessage: WorkerListener | null = null;
  onerror: WorkerListener | null = null;
  onmessageerror: WorkerListener | null = null;

  terminated = false;

  private readonly listeners = new Map<string, Set<WorkerListener>>();

  constructor(url: string | URL, options?: unknown) {
    this.url = url;
    this.options = options;
    MockWorker.instances.push(this);
  }

  postMessage(data: unknown): void {
    if (this.terminated) return;
    queueMicrotask(() => {
      if (this.terminated) return;
      try {
        const result = workerHandler ? workerHandler(data, this) : data;
        const event = { data: result, target: this };
        this.onmessage?.(event);
        this.listeners.get("message")?.forEach((listener) => listener(event));
      } catch (err) {
        const event = { error: err, message: (err as Error)?.message, target: this };
        this.onerror?.(event);
        this.listeners.get("error")?.forEach((listener) => listener(event));
      }
    });
  }

  terminate(): void {
    this.terminated = true;
  }

  addEventListener(type: string, listener: WorkerListener): void {
    if (type === "message") this.onmessage = listener;
    if (type === "error") this.onerror = listener;
    if (type === "messageerror") this.onmessageerror = listener;
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set<WorkerListener>();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: WorkerListener): void {
    if (type === "message" && this.onmessage === listener) this.onmessage = null;
    if (type === "error" && this.onerror === listener) this.onerror = null;
    if (type === "messageerror" && this.onmessageerror === listener) {
      this.onmessageerror = null;
    }
    this.listeners.get(type)?.delete(listener);
  }

  dispatchEvent(event: { type?: string } & Record<string, unknown>): boolean {
    const type = event.type ?? "message";
    if (type === "message") this.onmessage?.(event);
    if (type === "error") this.onerror?.(event);
    if (type === "messageerror") this.onmessageerror?.(event);
    this.listeners.get(type)?.forEach((listener) => listener(event));
    return true;
  }
}

Object.defineProperty(globalThis, "Worker", {
  value: MockWorker,
  writable: true,
  configurable: true,
});

Object.defineProperty(globalThis, "MockWorker", {
  value: MockWorker,
  writable: true,
  configurable: true,
});

/**
 * Test helper: override how the mock worker responds to posted messages.
 */
export function setWorkerHandler(handler: WorkerHandler | null): void {
  workerHandler = handler;
}

Object.defineProperty(globalThis, "__setWorkerHandler", {
  value: setWorkerHandler,
  writable: true,
  configurable: true,
});

/* -------------------------------------------------------------------------- */
/*                         matchMedia / orientation mocks                     */
/* -------------------------------------------------------------------------- */

type MediaQueryListener = (event: MediaQueryListEvent) => void;

interface MockMediaQueryList {
  matches: boolean;
  media: string;
  onchange: MediaQueryListener | null;
  addEventListener: (type: string, listener: MediaQueryListener) => void;
  removeEventListener: (type: string, listener: MediaQueryListener) => void;
  addListener: (listener: MediaQueryListener) => void;
  removeListener: (listener: MediaQueryListener) => void;
  dispatchEvent: (event: unknown) => boolean;
}

const mediaQueryLists = new Map<string, MockMediaQueryList>();

function evaluateMediaQuery(query: string): boolean {
  const width = window.innerWidth;
  const height = window.innerHeight;

  const maxWidth = /max-width:\s*(\d+)px/.exec(query);
  if (maxWidth) return width <= Number(maxWidth[1]);

  const minWidth = /min-width:\s*(\d+)px/.exec(query);
  if (minWidth) return width >= Number(minWidth[1]);

  const maxHeight = /max-height:\s*(\d+)px/.exec(query);
  if (maxHeight) return height <= Number(maxHeight[1]);

  const minHeight = /min-height:\s*(\d+)px/.exec(query);
  if (minHeight) return height >= Number(minHeight[1]);

  if (/orientation:\s*portrait/.test(query)) return height >= width;
  if (/orientation:\s*landscape/.test(query)) return width > height;
  if (/prefers-color-scheme:\s*dark/.test(query)) return false;
  if (/prefers-reduced-motion:\s*reduce/.test(query)) return false;
  if (/pointer:\s*coarse/.test(query)) return false;

  return false;
}

function createMediaQueryList(query: string): MockMediaQueryList {
  const listeners = new Set<MediaQueryListener>();
  const mql: MockMediaQueryList = {
    media: query,
    get matches() {
      return evaluateMediaQuery(query);
    },
    onchange: null,
    addEventListener(type: string, listener: MediaQueryListener) {
      if (type === "change") listeners.add(listener);
    },
    removeEventListener(type: string, listener: MediaQueryListener) {
      if (type === "change") listeners.delete(listener);
    },
    addListener(listener: MediaQueryListener) {
      listeners.add(listener);
    },
    removeListener(listener: MediaQueryListener) {
      listeners.delete(listener);
    },
    dispatchEvent(event: unknown) {
      const evt = event as MediaQueryListEvent;
      mql.onchange?.(evt);
      listeners.forEach((listener) => listener(evt));
      return true;
    },
  };
  return mql;
}

const matchMediaMock = jest.fn((query: string): MockMediaQueryList => {
  let mql = mediaQueryLists.get(query);
  if (!mql) {
    mql = createMediaQueryList(query);
    mediaQueryLists.set(query, mql);
  }
  return mql;
});

Object.defineProperty(window, "matchMedia", {
  value: matchMediaMock,
  writable: true,
  configurable: true,
});

Object.defineProperty(globalThis, "matchMedia", {
  value: matchMediaMock,
  writable: true,
  configurable: true,
});

/**
 * Test helper: notify all matchMedia listeners that the viewport changed.
 */
export function triggerMediaQueryChange(): void {
  mediaQueryLists.forEach((mql) => {
    mql.dispatchEvent({ matches: mql.matches, media: mql.media } as unknown);
  });
}

Object.defineProperty(globalThis, "__triggerMediaQueryChange", {
  value: triggerMediaQueryChange,
  writable: true,
  configurable: true,
});

/* -------------------------------------------------------------------------- */
/*                            screen.orientation mock                         */
/* -------------------------------------------------------------------------- */

type OrientationListener = (event: unknown) => void;

const orientationListeners = new Set<OrientationListener>();

const screenOrientationMock = {
  type: "portrait-primary" as string,
  angle: 0,
  onchange: null as OrientationListener | null,
  addEventListener(type: string, listener: OrientationListener) {
    if (type === "change") orientationListeners.add(listener);
  },
  removeEventListener(type: string, listener: OrientationListener) {
    if (type === "change") orientationListeners.delete(listener);
  },
  dispatchEvent(event: unknown) {
    screenOrientationMock.onchange?.(event);
    orientationListeners.forEach((listener) => listener(event));
    return true;
  },
  lock: jest.fn(() => Promise.resolve()),
  unlock: jest.fn(),
};

Object.defineProperty(window.screen, "orientation", {
  value: screenOrientationMock,
  writable: true,
  configurable: true,
});

/**
 * Test helper: simulate a device orientation change.
 */
export function setScreenOrientation(type: string, angle: number): void {
  screenOrientationMock.type = type;
  screenOrientationMock.angle = angle;
  const event = { type, angle, target: screenOrientationMock };
  screenOrientationMock.dispatchEvent(event);
  window.dispatchEvent(new Event("orientationchange"));
}

Object.defineProperty(globalThis, "__setScreenOrientation", {
  value: setScreenOrientation,
  writable: true,
  configurable: true,
});

/* -------------------------------------------------------------------------- */
/*                              Global resets                                 */
/* -------------------------------------------------------------------------- */

beforeEach(() => {
  onlineState = true;
  resetFetchMock();
  workerHandler = null;
  MockWorker.instances = [];
  mediaQueryLists.clear();
  matchMediaMock.mockClear();
  orientationListeners.clear();
  screenOrientationMock.type = "portrait-primary";
  screenOrientationMock.angle = 0;
  screenOrientationMock.onchange = null;
});

afterEach(() => {
  jest.clearAllMocks();
});