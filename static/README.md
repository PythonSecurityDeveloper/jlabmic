# Open Lid — static (Cloudflare Pages)

Piano recording desk for the **JLab JBuds Talk**. Pure static HTML/CSS/JS for Cloudflare Pages.

## Deploy on Cloudflare Pages

1. Connect this GitHub repo in the [Cloudflare dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Build settings:
   - **Framework preset:** None
   - **Build command:** *(leave empty)*
   - **Build output directory:** `static`
3. Save and deploy. Microphone access needs HTTPS (Pages provides that).

### Optional: deploy only this folder via Wrangler

```bash
npx wrangler pages deploy static --project-name open-lid
```

## Features

- Device picker (prefers JLab / JBuds / Talk labels)
- Live peak & RMS **dBFS** meter with −24 to −6 sweet-spot band
- Waveform that eases to red when level is too quiet or too hot
- Playback with live dBFS on the playhead
- Takes stored in IndexedDB (rename / download / delete)
- Demo take on first visit so the color behavior is visible without a mic

## Local preview

Serve the folder over HTTP (file:// blocks mic + IndexedDB in many browsers):

```bash
npx serve static
```
