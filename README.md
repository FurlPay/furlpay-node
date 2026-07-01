# Furlpay Node.js SDK

[![npm](https://img.shields.io/badge/npm-%40furlpay%2Ffurlpay--node-cb3837)](https://www.npmjs.com/package/@furlpay/furlpay-node)
[![CI](https://github.com/FurlPay/furlpay-node/actions/workflows/ci.yml/badge.svg)](https://github.com/FurlPay/furlpay-node/actions)
[![license](https://img.shields.io/badge/license-MIT-green)](./LICENSE)

The official TypeScript/Node.js SDK for the [Furlpay](https://furlpay.com) API —
stablecoin payments, virtual cards, cross-chain swaps, and fractional investing.

Zero runtime dependencies. Node 18+.

## Install

```bash
npm install @furlpay/furlpay-node
```

## Quickstart

```ts
import { Furlpay } from "@furlpay/furlpay-node";

const furlpay = new Furlpay({ apiKey: process.env.FURLPAY_API_KEY! });

const wallet = await furlpay.wallets.retrieve();
const card = await furlpay.cards.issue({ kind: "virtual", settlementCurrency: "USD" });
const quote = await furlpay.swaps.quote({
  fromToken: "USDT",
  toToken: "USDC",
  fromChain: "arbitrum",
  amountIn: 500,
});
```

## Webhook verification

Mirrors Stripe's `webhooks.constructEvent` — HMAC-SHA256, timestamped, replay-protected:

```ts
const event = Furlpay.webhooks.constructEvent(
  req.body, // raw string body
  req.headers["furlpay-signature"], // t=...,v1=...
  process.env.FURLPAY_ENDPOINT_SECRET!
);

if (event.type === "card.transaction.authorized") {
  // handle it
}
```

Signatures are verified with `crypto.timingSafeEqual` and a ±300s timestamp
tolerance to block replays.

## Sandbox

Every Furlpay environment runs in mock/sandbox mode by default — point
`baseUrl` at your local app and use a `sk_sandbox_...` key:

```ts
new Furlpay({ apiKey: "sk_sandbox_demo", baseUrl: "http://localhost:3000" });
```

## Related

- [furlpay-cli](https://github.com/FurlPay/furlpay-cli) — forward webhooks & trigger test events
- [furlpay-openapi](https://github.com/FurlPay/furlpay-openapi) — OpenAPI 3.1 spec (generate SDKs for other languages)
- [Docs](https://furlpay.com/docs)

## License

MIT
