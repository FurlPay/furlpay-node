"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { Furlpay } = require("../dist/index.js");

function response(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    headers: { get: (name) => headers[name.toLowerCase()] ?? null },
    text: async () => JSON.stringify(body),
  };
}

test("retries a GET on 503 then succeeds", async () => {
  let calls = 0;
  const fetchImpl = async () => (++calls === 1 ? response(503, { error: "busy" }, { "retry-after": "0" }) : response(200, { id: "w1" }));
  const client = new Furlpay({ apiKey: "test", fetchImpl });
  assert.deepStrictEqual(await client.wallets.retrieve(), { id: "w1" });
  assert.strictEqual(calls, 2);
});

test("throws after exhausting retries on 429", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return response(429, { error: "slow down" }, { "retry-after": "0" }); };
  const client = new Furlpay({ apiKey: "test", fetchImpl, maxRetries: 2 });
  await assert.rejects(client.wallets.retrieve(), /slow down/);
  assert.strictEqual(calls, 3);
});

test("does not retry a 400", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return response(400, { error: "bad request" }); };
  const client = new Furlpay({ apiKey: "test", fetchImpl });
  await assert.rejects(client.wallets.retrieve(), /bad request/);
  assert.strictEqual(calls, 1);
});

test("does not retry a POST without an idempotency key", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return response(503, { error: "busy" }, { "retry-after": "0" }); };
  const client = new Furlpay({ apiKey: "test", fetchImpl });
  await assert.rejects(client.banking.provision("USD"), /busy/);
  assert.strictEqual(calls, 1);
});

test("maxRetries 0 disables retries", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return response(500, { error: "boom" }); };
  const client = new Furlpay({ apiKey: "test", fetchImpl, maxRetries: 0 });
  await assert.rejects(client.wallets.retrieve(), /boom/);
  assert.strictEqual(calls, 1);
});
