# TAYA report assistant, Worker

Five commands. Ten minutes.

```bash
cd worker
npm install -g wrangler          # once, if you do not have it
npx wrangler login               # opens a browser
npx wrangler secret put GEMINI_API_KEY    # paste your key when prompted
npx wrangler deploy
```

The last command prints a URL like:

```
https://taya-assistant.your-name.workers.dev
```

Put that URL in `js/config.js`, in the site repository:

```js
assistantEndpoint: 'https://taya-assistant.your-name.workers.dev',
```

Commit, push, done.

## Before that, edit one line

In `index.js`, set `ALLOWED_ORIGINS` to your real site:

```js
const ALLOWED_ORIGINS = ['https://mesfingenie.com'];
```

Without this anyone can point their own page at your Worker and spend your quota.

## Where each secret lives

| Thing | Where it goes | Safe in git? |
|---|---|---|
| `GEMINI_API_KEY` | `wrangler secret put`, stored on Cloudflare | Never in git |
| `CLOUDFLARE_API_TOKEN` | Your shell, or GitHub Actions secrets | Never in git |
| Worker URL | `js/config.js` | Yes, it is public anyway |

The Worker URL is not a secret. It is protected by the origin allow list, not by being hidden.

## Optional: deploy from GitHub Actions

`.github/workflows/deploy-worker.yml`:

```yaml
name: Deploy worker
on:
  push:
    branches: [main]
    paths: ['worker/**']
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          workingDirectory: worker
          secrets: |
            GEMINI_API_KEY
        env:
          GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}
```

Add `CLOUDFLARE_API_TOKEN` and `GEMINI_API_KEY` under **Settings, Secrets and variables,
Actions** in your repository. They stay encrypted and never appear in the code.

## Check it works

```bash
curl -X POST https://taya-assistant.your-name.workers.dev \
  -H "Content-Type: application/json" \
  -H "Origin: https://mesfingenie.com" \
  -d '{"system":"Reply with the single word: working","messages":[{"role":"user","text":"test"}]}'
```

Expect `{"text":"working"}`.

If you get `403 Origin not allowed`, the `Origin` header does not match `ALLOWED_ORIGINS`.

## Before it is public

- [ ] `ALLOWED_ORIGINS` set to your site only
- [ ] Spend cap set in Google AI Studio
- [ ] Rate limiting rule on the Worker route, around 20 requests per minute per IP
- [ ] Decide whether you log prompts. This Worker logs nothing. If you add logging, that is a
      data collection point and belongs in your ethics application.

## If it breaks

The assistant falls back to the built-in explainer, which runs in the browser and answers
from the scenario on screen. Nothing on the page stops working.
