// The journal card (journalCard.mjs) drawn to a PNG for Telegram, in a hidden off-screen window
// of the desktop process: it works whether the terminal is open, minimised or locked. The page is
// static (no scripts) and goes away the moment the picture is taken.
//
// A window cannot be taller than the screen it is on (a laptop's is often 768 or 1080 pixels; the
// card is 1440), so the card is drawn in strips that fit any screen, then joined into one picture.
import { BrowserWindow, nativeImage } from 'electron';

export async function renderCardPng(html, width, height, strip = 480) {
  const w = new BrowserWindow({
    show: false,
    width,
    height: strip,
    useContentSize: true,
    frame: false,
    skipTaskbar: true,
    paintWhenInitiallyHidden: true,
    webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false },
  });
  try {
    const parts = [];
    for (let y = 0; y < height; y += strip) {
      const h = Math.min(strip, height - y);
      // the page moved up by y: this strip of it fills the window
      const page = html.replace('</head>', `<style>html{transform:translateY(-${y}px)}</style></head>`);
      await w.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`);
      // a moment for the fonts and the first paint
      await new Promise((r) => setTimeout(r, 120));
      const img = await w.webContents.capturePage({ x: 0, y: 0, width, height: h });
      if (img.isEmpty()) throw new Error('the journal card came out empty');
      parts.push(img);
    }
    const sizes = parts.map((p) => p.getSize());
    const W = sizes[0].width;
    if (sizes.some((s) => s.width !== W)) throw new Error('the journal card strips came out different widths');
    // raw pixels, strip under strip, encoded once
    const bitmap = Buffer.concat(parts.map((p) => p.toBitmap()));
    const joined = nativeImage.createFromBitmap(bitmap, { width: W, height: sizes.reduce((a, s) => a + s.height, 0) });
    return new Uint8Array(joined.toPNG());
  } finally {
    w.destroy();
  }
}
