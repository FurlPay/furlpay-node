import { webhooks } from "./webhooks";
import { Balance, Card, Order, Stablecoin, SwapQuote, Wallet, Chain } from "./types";

export * from "./types";
export { webhooks };

export interface FurlpayOptions {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  maxRetries?: number;
}

/**
 * The Furlpay client.
 *
 * @example
 *   import { Furlpay } from '@furlpay/furlpay-node';
 *   const furlpay = new Furlpay({ apiKey: process.env.FURLPAY_API_KEY! });
 *   const wallet = await furlpay.wallets.retrieve();
 */
export class Furlpay {
  private apiKey: string;
  private baseUrl: string;
  private fetchImpl: typeof fetch;
  private maxRetries: number;

  // Static access mirrors `Stripe.webhooks.constructEvent`.
  static webhooks = webhooks;
  webhooks = webhooks;

  constructor(opts: FurlpayOptions) {
    if (!opts.apiKey) throw new Error("Furlpay: apiKey is required");
    this.apiKey = opts.apiKey;
    this.baseUrl = opts.baseUrl ?? "https://api.furlpay.app";
    this.fetchImpl = opts.fetchImpl ?? globalThis.fetch;
    this.maxRetries = opts.maxRetries ?? 2;
    if (!Number.isInteger(this.maxRetries) || this.maxRetries < 0) throw new Error("Furlpay: maxRetries must be a non-negative integer");
    if (!this.fetchImpl) throw new Error("Furlpay: no fetch implementation available (Node 18+ required)");
  }

  private async request<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    // POSTs are only safe to retry when they carry an Idempotency-Key.
    const retryable = method === "GET" || Boolean(headers["Idempotency-Key"]);
    for (let attempt = 0; ; attempt++) {
      const res = await this.fetchImpl(this.baseUrl + path, {
        method,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await res.text();
      const json = text ? JSON.parse(text) : {};
      if (res.ok) return json as T;
      const transient = res.status === 429 || res.status >= 500;
      if (!retryable || !transient || attempt >= this.maxRetries) {
        throw new FurlpayError(json.error || res.statusText, res.status, json);
      }
      await sleep(retryDelayMs(res.headers.get("Retry-After"), attempt));
    }
  }

  wallets = {
    retrieve: () => this.request<Wallet>("GET", "/api/wallets"),
    transfer: (params: { destination: string; amount: number; token: Stablecoin; chain: Chain; signature: string; safeAddress?: string }) =>
      this.request<{ transactionHash: string; gasSponsored: boolean }>("POST", "/api/wallets/transfer", params),
  };

  banking = {
    list: () => this.request<{ accounts: unknown[] }>("GET", "/api/banking"),
    provision: (currency: "USD" | "EUR" | "GBP" | "INR") =>
      this.request<Record<string, string>>("POST", "/api/banking", { currency }),
  };

  cards = {
    list: () => this.request<{ cards: Card[] }>("GET", "/api/cards"),
    updateSettings: (params: { cardId: string; freeze?: boolean; limits?: { daily?: number; perPurchase?: number }; priority?: string[] }) =>
      this.request<{ success: boolean; card: Card }>("POST", "/api/cards/settings", params),
  };

  investing = {
    portfolio: () => this.request<{ holdings: unknown[]; performance: unknown }>("GET", "/api/investing/portfolio"),
    createOrder: (params: { symbol: string; side: "buy" | "sell"; notional: number; type?: "market" | "limit" }) =>
      this.request<Order>("POST", "/api/investing/order", params),
  };

  swaps = {
    quote: (params: { fromToken: Stablecoin; toToken: Stablecoin; fromChain: Chain; amountIn: number; toChain?: Chain }) =>
      this.request<{ quote: SwapQuote }>("POST", "/api/swaps", params),
  };

  compliance = {
    verifyIdentity: (params: { fullName: string; dateOfBirth: string; documentNumber: string }) =>
      this.request<{ result: unknown }>("POST", "/api/compliance/kyc", params),
    travelRule: (params: unknown) =>
      this.request<{ payload: unknown }>("POST", "/api/compliance/travel-rule", params),
  };
}

export class FurlpayError extends Error {
  readonly statusCode: number;
  readonly raw: unknown;
  constructor(message: string, statusCode: number, raw: unknown) {
    super(message);
    this.name = "FurlpayError";
    this.statusCode = statusCode;
    this.raw = raw;
  }
}

function retryDelayMs(retryAfter: string | null, attempt: number): number {
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(ms)) return Math.min(Math.max(ms, 0), 30_000);
  }
  const base = Math.min(100 * 2 ** attempt, 5_000);
  return base + Math.random() * base;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
