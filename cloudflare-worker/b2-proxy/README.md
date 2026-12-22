# Practice Desk — Cloudflare Worker Proxy for Backblaze B2

Serves **private** Backblaze B2 lesson videos through Cloudflare with:
- **$0 egress** via the Backblaze + Cloudflare Bandwidth Alliance.
- **Cloudflare edge caching** (`caches.default`) keyed by object path (without `exp`/`sig`) after HMAC verification, returning `X-Cache: HIT` / `MISS` for faster startup and seeking in India (`<= 250 MB`, immutable 24h TTL).
- **Short-lived HMAC-SHA256 signed URLs** (`cfget:<objectKey>:<exp>`).
- **AWS SigV4 upstream signing** so your B2 bucket stays private.
- **HTTP `Range` (`206 Partial Content`)** support for instant seeking.

## 1. Match your Backblaze B2 region & endpoint
In [wrangler.toml](./wrangler.toml), confirm `B2_BUCKET`, `B2_ENDPOINT`, and `B2_REGION` match your bucket details shown in the Backblaze dashboard (for example `s3.us-west-004.backblazeb2.com` -> `us-west-004`, or `s3.us-east-005.backblazeb2.com` -> `us-east-005`). Also include your production frontend domain in `ALLOWED_ORIGINS`.

## 2. Deploy the Worker
From `cloudflare-worker/b2-proxy`:

```powershell
npx wrangler login
npx wrangler secret put B2_KEY_ID
npx wrangler secret put B2_APPLICATION_KEY
npx wrangler secret put CF_PROXY_SECRET   # generate a 32+ char random string
npx wrangler deploy
```

Note the deployed URL (e.g. `https://practicedesk-b2-proxy.<your-subdomain>.workers.dev` or attach a custom domain like `https://media.yourdomain.com`).

## 3. Connect Practice Desk Backend
Add these lines to `backend/.env` using the **exact same** `CF_PROXY_SECRET`:

```env
CF_PROXY_URL="https://practicedesk-b2-proxy.<your-subdomain>.workers.dev"
CF_PROXY_SECRET="<same 32+ char secret>"
CF_PROXY_TTL_SEC=1800
```

Restart the backend server (`npm run dev` in `backend`).
The CMS Course Builder status badge will now show **`· Cloudflare Proxy`**, and `GET /api/v1/lessons/:id/playback` will return `mode: "cloudflare_signed"` URLs.
