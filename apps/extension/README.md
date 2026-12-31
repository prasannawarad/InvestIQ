# InvestIQ Chrome extension (Kuber)

Plasmo + React content script + browser-action popup. Kuber renders as a **persistent teal bubble** (closed shadow root, so page scripts cannot read the chat); opening it shows the contextual chat panel.

## Dev setup

From the repo root:

```bash
pnpm install
pnpm --filter @investiq/extension dev
```

Load **unpacked** `apps/extension/build/chrome-mv3-dev` at `chrome://extensions` (Developer mode → Load unpacked).

Copy `apps/extension/.env.example` to `apps/extension/.env` if you need a non-default app URL (`PLASMO_PUBLIC_APP_URL`).

Live answers:

1. Start the Next app: `pnpm --filter @investiq/web dev`.
2. Add `GROQ_API_KEY` in `apps/web/.env`. Without it, Kuber gives prepared answers and labels them.

The overlay POSTs JSON to `[PLASMO_PUBLIC_APP_URL]/api/kuber/chat` from the injected script (needs `apps/web` running with that route).

## Behaviour

- **Bubble**: draggable bottom-right (“K”). **Unread dot** when the page context fingerprint changes while the panel is collapsed.
- **Single-page sites**: watches the document for new content to refresh the greeting, and reads the page again when a question is sent.
- **Greeting**: `lib/classify.ts` decides the topic from the page title and clear market terms. Only a story about rates being held gets its own greeting.
- **Popup**: connection and sign-in status from the app's `/api/status`, the voice toggle (`chrome.storage`), open/show/hide Kuber on this site, and a link to the app. Uses `investiq:ping` to tell when Kuber is not running on the page.
- **Gmail**: `shouldInjectOnCurrentPage()` keeps Kuber off `mail.google.com`.
- **No voice input**: the content script would ask for the microphone in the name of the website being read, and many sites block it. Voice input is in the web app only.
- **No account data**: requests from other sites carry no session, so Kuber always uses the example portfolio here and says so under live answers.
- **Restricted pages**: Chrome internal URLs and the Web Store have no overlay (expected).

## Production build test

```bash
pnpm --filter @investiq/extension build
```

Load `apps/extension/build/chrome-mv3-prod`.

After installing or upgrading, **reload normal tabs** once so the content script attaches.

On pages about rates being held, the panel also offers a short prepared walkthrough.
