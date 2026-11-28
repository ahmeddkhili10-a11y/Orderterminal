// The store images: each book's cover as a picture, a Gumroad cover (1280 × 720) per book showing it
// as a real book, and the bundle photo (all ten books together, landscape and square).
//   node covers.mjs   → dist/store/
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BOOKS, BUNDLE } from './books.mjs';
import { coverInner } from './build.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const { chromium } = createRequire(path.join(repo, 'package.json'))('playwright');
const out = path.join(here, 'dist', 'store');
mkdirSync(out, { recursive: true });
const img = (f) => pathToFileURL(path.join(repo, 'manual/img', f)).href;
const coverCss = readFileSync(path.join(here, 'cover.css'), 'utf8');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const file = (b) => `book-${b.n}-cover.png`;
// pages are opened from a file, so they may load the local images (setContent's blank page may not)
const show = async (page, html) => {
  const f = path.join(out, '_scene.html');
  writeFileSync(f, html);
  await page.goto(pathToFileURL(f).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
};

const stage = `
html,body{margin:0;padding:0}
.st{position:relative;overflow:hidden;font-family:Inter,sans-serif;color:#e8ebef;
 background:radial-gradient(ellipse 70% 80% at 30% 45%,#1d232c 0%,#0b0e12 55%,#040506 100%)}
.st .grid{position:absolute;inset:0;opacity:.06;background-image:linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px);background-size:40px 40px}
.book{position:absolute;transform-style:preserve-3d}
.book img{display:block;width:100%;height:100%;border-radius:2px 6px 6px 2px;box-shadow:0 30px 60px rgba(0,0,0,.65),0 8px 18px rgba(0,0,0,.5)}
.book::after{content:'';position:absolute;inset:0;border-radius:2px 6px 6px 2px;background:linear-gradient(90deg,rgba(255,255,255,.16) 0%,rgba(255,255,255,0) 6%,rgba(0,0,0,.25) 7.5%,rgba(255,255,255,0) 10%,rgba(255,255,255,.05) 60%,rgba(0,0,0,.18) 100%);pointer-events:none}
.shadow{position:absolute;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.7),transparent);filter:blur(6px)}
.kick{font:700 15px 'JetBrains Mono',monospace;letter-spacing:.26em;text-transform:uppercase}
.h{font:800 58px/1.02 'Inter Display','Inter',sans-serif;letter-spacing:-.02em;color:#f6f8fa}
.s{font-size:21px;line-height:1.45;color:#a3abb6}
.chips{display:flex;flex-wrap:wrap;gap:10px}
.chips span{font:600 13px Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#d3d8df;border:1px solid rgba(255,255,255,.18);border-radius:40px;padding:7px 16px;background:rgba(255,255,255,.035)}
.by{font:600 14px Inter,sans-serif;letter-spacing:.3em;text-transform:uppercase;color:#8b939e}
.word{height:30px}
.rule{height:3px;width:80px;border-radius:2px}
`;

const browser = await chromium.launch();
try {
  // 1) each book's A4 cover as a picture (also the PDF's first page)
  const p = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 1.6 });
  for (const b of BOOKS) {
    await show(p, `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}${coverCss}</style></head><body style="--acc:${b.accent}"><div class="page a4">${coverInner(b, img)}</div></body></html>`);
    await p.locator('.page').screenshot({ path: path.join(out, file(b)) });
  }
  const cov = (b) => pathToFileURL(path.join(out, file(b))).href;

  // 2) a Gumroad cover per book: the book standing at an angle, its title beside it
  const g = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
  for (const b of BOOKS) {
    await show(g, `<!doctype html><html><head><meta charset="utf-8"><style>${stage}</style></head><body>
<div class="st" style="width:1280px;height:720px">
 <div class="grid"></div>
 <div style="position:absolute;left:40px;top:60px;width:560px;height:600px;background:radial-gradient(closest-side,${b.accent}33,transparent 70%)"></div>
 <div class="shadow" style="left:110px;top:628px;width:420px;height:40px"></div>
 <div style="position:absolute;left:150px;top:70px;width:410px;height:580px;perspective:1600px">
  <div class="book" style="inset:0;transform:rotateY(18deg) rotateX(2deg)"><img src="${cov(b)}"/></div>
 </div>
 <div style="position:absolute;left:650px;top:110px;width:570px">
  <div class="kick" style="color:${b.accent}">Book ${b.n} · ${esc(b.structure)}</div>
  <div class="h" style="margin:18px 0 18px">${esc(b.title)}</div>
  <div class="rule" style="background:${b.accent};box-shadow:0 0 18px ${b.accent}"></div>
  <div class="s" style="margin:22px 0 26px">${esc(b.sub)}</div>
  <div class="chips">${b.chips.map((c) => `<span>${esc(c)}</span>`).join('')}</div>
  <div style="margin-top:46px;display:flex;align-items:center;gap:18px"><img class="word" src="${img('cover-word.png')}"/></div>
  <div class="by" style="margin-top:14px">${esc(BUNDLE.title)} · by ${esc(BUNDLE.author)}</div>
 </div>
</div></body></html>`);
    await g.screenshot({ path: path.join(out, `gumroad-book-${b.n}.png`) });
  }

  // 3) the bundle photo: the ten books fanned out, in landscape and square
  const fan = (W, H, scale, cx, cy, spread) =>
    BOOKS.map((b, i) => {
      const k = i - (BOOKS.length - 1) / 2;
      const w = 230 * scale;
      const h = w * 1.414;
      const x = cx + k * spread - w / 2;
      const y = cy - h / 2 + Math.abs(k) * 7 * scale;
      return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;perspective:1400px;z-index:${100 - Math.round(Math.abs(k) * 2)}"><div class="book" style="inset:0;transform:rotateY(${-k * 4.5}deg) rotateZ(${k * 2.2}deg)"><img src="${cov(b)}"/></div></div>`;
    }).join('');
  const bundle = async (W, H, name, layout) => {
    const q = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5 });
    await show(q, `<!doctype html><html><head><meta charset="utf-8"><style>${stage}</style></head><body><div class="st" style="width:${W}px;height:${H}px"><div class="grid"></div>${layout}</div></body></html>`);
    await q.screenshot({ path: path.join(out, name) });
    await q.close();
  };
  const head = (top, size, align = 'center') => `
 <div style="position:absolute;left:0;right:0;top:${top}px;text-align:${align}">
  <img class="word" src="${img('cover-word.png')}" style="height:${size * 0.5}px"/>
  <div class="h" style="font-size:${size}px;margin-top:14px">${esc(BUNDLE.title)}</div>
  <div class="kick" style="color:#ffc23d;margin-top:14px">The complete engineering bundle · ${BOOKS.length} books · by ${esc(BUNDLE.author)}</div>
 </div>`;
  await bundle(1280, 720, 'gumroad-bundle-1280x720.png', `${head(36, 44)}
 <div style="position:absolute;left:240px;top:300px;width:800px;height:420px;background:radial-gradient(closest-side,#ffc23d22,transparent 70%)"></div>
 <div class="shadow" style="left:170px;top:640px;width:940px;height:50px"></div>${fan(1280, 720, 0.98, 640, 440, 92)}`);
  await bundle(1600, 1600, 'gumroad-bundle-square-1600.png', `${head(110, 60)}
 <div style="position:absolute;left:250px;top:360px;width:1100px;height:800px;background:radial-gradient(closest-side,#ffc23d22,transparent 70%)"></div>
 <div class="shadow" style="left:150px;top:1110px;width:1300px;height:80px"></div>${fan(1600, 1600, 1.85, 800, 740, 104)}
 <div style="position:absolute;left:0;right:0;top:1300px;text-align:center" class="chips"><div style="display:flex;gap:12px;justify-content:center;width:100%">${['Live order flow', 'Quant lab', 'Edge finder', 'Trading swarm', 'Phone control', 'Prompt pack'].map((c) => `<span>${c}</span>`).join('')}</div></div>`);
  console.log('store images in', out);
} finally {
  await browser.close();
}
