# Kylie — your AI friend

> **KYLIE**
> ngatitaure mumwe wangu

A private, on-device AI voice companion built as a Progressive Web App.
Kylie listens, talks back, and remembers only while the session is open.
Nothing leaves your phone. No accounts, no cloud, no tracking.

Built with **Vite + React** and runs an open-source language model directly
in the browser via **WebLLM / WebGPU**. Designed to be deployed on
**GitHub Pages** for free.

---

## What it is

- A mobile-first PWA you can install and use offline
- A friendly, honest conversational companion for everyday life
- A voice-first experience — type only when you want to
- 100% on-device inference. No backend, no API keys, no telemetry

> ![Mobile main screen](docs/screenshot-mobile-main.png)
>
> ![Mobile compatibility screen](docs/screenshot-mobile-compat.png)
>
> ![Desktop main screen](docs/screenshot-desktop-main.png)

## Features

| | |
|---|---|
| 🧠 Local LLM | Qwen 2.5 (0.5B / 1.5B / 3B), WebGPU accelerated, cached on device |
| 🎙 Voice input | Native Web Speech recognition with silence detection |
| 🔊 Voice output | SpeechSynthesis with voice/speed/volume settings |
| ☁️ Animated cloud | Premium dark UI with state-aware cloud animation |
| 🌗 Privacy by design | Conversations live only in app memory |
| 📱 PWA | Installable, offline-capable, install prompt on mobile |
| 🚀 GitHub Pages | One-click deploy via GitHub Actions |

---

## Quick start

Requires **Node.js 20+**.

```bash
npm install
npm run dev      # http://localhost:5173/kylie/
```

To build:

```bash
npm run build
npm run preview
```

---

## Deploying to GitHub Pages

1. **Create a repository** named `kylie` on GitHub (or rename to match your fork).
2. **Push your code** to the `main` branch.
3. **Enable Pages** in *Settings → Pages*, choose **"GitHub Actions"** as the source.
4. That's it — every push to `main` rebuilds and deploys.

The site will be available at `https://<your-username>.github.io/kylie/`.

### Custom base path

The Vite `base` path defaults to `/kylie/`. If your repository has a
different name, or you want a subpath, set a repository variable:

- **Repo → Settings → Secrets and variables → Variables → New repository variable**
- Name: `BASE_PATH`
- Value: `/your-repo-name/` (must start and end with `/`)
- For user/org sites (e.g. `https://<user>.github.io/`), use `BASE_PATH=/`

The workflow reads this variable and passes it to the build.

---

## Supported browsers & devices

Kylie needs a browser with **WebGPU** support to run the local AI.

| Platform | Recommended | Voice input | Voice output |
|---|---|---|---|
| **Chrome / Edge (desktop)** | ✅ Yes | ✅ | ✅ |
| **Chrome (Android)** | ✅ Yes | ✅ | ✅ |
| **Edge (Android)** | ✅ Yes | ✅ | ✅ |
| **Firefox** | ⚠️ WebGPU behind flag | ❌ | ✅ |
| **Safari (iOS / macOS)** | ❌ Not yet (no WebGPU in shipping Safari) | ❌ | ✅ |

> When WebGPU is unavailable, Kylie shows a friendly compatibility screen
> instead of crashing.

Tested to run well on:
- iPhone 12 and newer (Safari via WebKit patch when shipped)
- Mid-range Android phones (Pixel 6+, Galaxy S21+)
- Desktop with any discrete or modern integrated GPU

---

## Project layout

```
kylie/
├── public/
│   ├── favicon.svg
│   ├── icons/                  (generated)
│   └── robots.txt
├── scripts/
│   └── generate-icons.mjs      (regenerates PWA icons)
├── src/
│   ├── ai/
│   │   ├── inference.js        ← only place that talks to WebLLM
│   │   ├── model.js            ← model cache management
│   │   ├── modelConfig.js      ← pick your model preset
│   │   └── prompts.js          ← Kylie's personality
│   ├── voice/
│   │   ├── audioAnalyzer.js    ← mic + simulated speech amplitude
│   │   ├── speechRecognition.js
│   │   └── speechSynthesis.js
│   ├── hooks/
│   │   ├── useAI.js
│   │   ├── useSession.js
│   │   └── useVoice.js
│   ├── components/
│   │   ├── ChatView.jsx
│   │   ├── Cloud.jsx
│   │   ├── CompatibilityScreen.jsx
│   │   ├── ConfirmDialog.jsx
│   │   ├── SessionControls.jsx
│   │   ├── Settings.jsx
│   │   ├── Toast.jsx
│   │   ├── VoiceButton.jsx
│   │   └── Waveform.jsx
│   ├── constants.js
│   ├── diagnostics.js
│   ├── App.jsx
│   ├── main.jsx
│   └── index.css
├── .github/workflows/deploy.yml
├── index.html
├── vite.config.js
└── package.json
```

---

## Swapping the AI model

Kylie ships with three Qwen 2.5 presets (smallest to largest). To add or
replace a model, edit `src/ai/modelConfig.js`:

```js
export const MODEL_PRESETS = [
  { id: 'SomeOther-Model-q4f16_1-MLC', label: 'My Model', tag: 'Custom', ... }
]
```

Run `node -e "console.log(require('@mlc-ai/web-llm').prebuiltAppConfig.model_list.map(m=>m.model_id).join('\n'))"` to list every model the current WebLLM release supports.

---

## Regenerating icons

```bash
npm run icons
```

The script (`scripts/generate-icons.mjs`) renders the cloud procedurally
with a gradient + halo. No ImageMagick or external tools required.

---

## Troubleshooting

### "Kylie needs WebGPU to run her AI locally."

- Use a recent **Chrome** or **Edge** (desktop or Android).
- Make sure **hardware acceleration** is on in browser settings.
- On Chrome visit `chrome://gpu` and confirm `WebGPU` is listed as
  *Hardware accelerated* (not *Software only* / *Disabled*).
- If you're in a virtual machine, virtualized GPUs may not expose WebGPU.
- Try a regular window instead of an Incognito / Private one — extensions
  can disable features.

### Mic doesn't work

- The browser will ask for permission the first time. If you previously
  denied it, click the lock icon in the address bar and grant access.
- `http://localhost` works for mic in most browsers. Any **HTTPS** origin
  also works. Plain `http://` over LAN/IP will be blocked.

### Model download is slow or fails

- The first launch downloads ~0.4 – 1.9 GB depending on the chosen preset.
- Go to **Settings → AI model → Fast** to pick the smallest variant.
- Ensure a stable connection for the first download. After that, the model
  is cached locally and works offline.

### Out of memory

- Pick the **Fast** model (0.5B).
- Close other tabs. WebGPU allocations steal from your GPU's budget.

### I want to delete the cached model

**Settings → AI model → Clear cached model**. Your conversation is
*never* stored anywhere — this only removes the AI weights.

### iOS / Safari

Safari does not yet ship WebGPU, so the on-device AI cannot run there.
Kylie will show the friendly compatibility screen. Voice output and the UI
will work if Kylie is served from a WebKit-supported origin.

### Rebuilding icons after editing the script

```bash
npm run icons
```

---

## Privacy

Kylie is built around a strict privacy contract:

- **No accounts.** There is nothing to sign in to.
- **No backend.** Every request stays inside your browser tab.
- **No analytics, no tracking, no telemetry.**
- **No persistent conversation history.** Messages live in JavaScript
  memory and are wiped the moment you tap *New Session* or close the tab.
- **The AI model is cached on-device** for speed and offline use. Cached
  weights can be deleted at any time from **Settings → AI model**.

---

## License

MIT. See [LICENSE](LICENSE) (add your own if you fork).
