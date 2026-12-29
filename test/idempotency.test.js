const { test } = require("node:test");
const assert = require("node:assert");
const { Furlpay } = require("../dist/index.js");

function mockClient() {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200, statusText: "OK", text: async () => "{}" };
  };
  return { client: new Furlpay({ apiKey: "sk_test", fetchImpl }), calls };
}

const transfer = { destination: "0xabc", amount: 1, token: "USDC", chain: "base", signature: "0xsig" };

test("explicit idempotency key is sent as Idempotency-Key", async () => {
  const { client, calls } = mockClient();
  await client.wallets.transfer(transfer, { idempotencyKey: "order_123_attempt" });
  assert.strictEqual(calls[0].init.headers["Idempotency-Key"], "order_123_attempt");
});

test("a UUID is generated when no key is supplied", async () => {
  const { client, calls } = mockClient();
  await client.investing.createOrder({ symbol: "AAPL", side: "buy", notional: 100 });
  assert.match(
    calls[0].init.headers["Idempotency-Key"],
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  );
});

test("idempotency: false sends no key", async () => {
  const { client, calls } = mockClient();
  await client.banking.provision("USD", { idempotency: false });
  assert.strictEqual(calls[0].init.headers["Idempotency-Key"], undefined);
});

test("GET requests send no key", async () => {
  const { client, calls } = mockClient();
  await client.wallets.retrieve();
  assert.strictEqual(calls[0].init.headers["Idempotency-Key"], undefined);
});
