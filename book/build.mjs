// Builds the bundle: every book in books.mjs from src/<id>.md into dist/<n> <title>.pdf.
//   node build.mjs              all books
//   node build.mjs 03 04        only these
//
// The markdown has a few directives of its own:
//   @@code <repo path> | <text on the first line> | <lines> [| <title>]
//        the real source, read from the repository when the book is built (so it is exact)
//   @@fig <image> | <caption>                      a screenshot (manual/img or e2e/screenshots)
//   :::<kind> [title] … :::                        a box: note, tip, warn, adr, goal, check,
//        pitfall, spec, recipe, incident, exercise, answer, prompt, why, formula, list, qa, field
//   @@pagebreak
// '# ' starts a chapter on a new page; '#' and '##' headings make the table of contents.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import bash from 'highlight.js/lib/languages/bash';
import json from 'highlight.js/lib/languages/json';
import powershell from 'highlight.js/lib/languages/powershell';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import yaml from 'highlight.js/lib/languages/yaml';
import { Marked } from 'marked';
import { BOOKS, BUNDLE } from './books.mjs';

for (const [n, l] of Object.entries({ javascript, typescript, bash, json, powershell, xml, css, yaml })) hljs.registerLanguage(n, l);
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const { chromium } = createRequire(path.join(repo, 'package.json'))('playwright');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// compared without spaces: a heading that wraps loses the space at the break in its bookmark
const norm = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, '').toLowerCase();
const LANG = { '.mjs': 'javascript', '.js': 'javascript', '.cjs': 'javascript', '.ts': 'typescript', '.tsx': 'typescript', '.json': 'json', '.css': 'css', '.yml': 'yaml', '.html': 'xml', '.py': 'bash' };

const BOX = {
  note: 'Note', tip: 'Pro tip', warn: 'Warning', adr: 'Decision record', goal: 'Goal', build: 'Build it', check: 'Checkpoint',
  pitfall: 'Pitfalls', spec: 'Spec sheet', recipe: 'Recipe', incident: 'Incident', exercise: 'Exercise', answer: 'Answer',
  prompt: 'Prompt', why: 'Why it matters', formula: 'Formula', list: 'Checklist', qa: 'Q & A', field: 'In the field', idea: 'Upgrade idea',
};

const marked = new Marked({
  gfm: true,
  renderer: {
    code({ text, lang }) {
      const l = (lang || '').split(/\s/)[0];
      const html = l && hljs.getLanguage(l) ? hljs.highlight(text, { language: l }).value : esc(text);
      return `<pre class="code"><code>${html}</code></pre>\n`;
    },
  },
});

/** the real source: from the first line containing `start`, `count` lines, indentation removed */
function codeFrom(file, start, count, title) {
  const full = path.join(repo, file);
  if (!existsSync(full)) throw new Error(`@@code: no file ${file}`);
  const lines = readFileSync(full, 'utf8').split('\n');
  const i = lines.findIndex((l) => l.includes(start));
  if (i < 0) throw new Error(`@@code: "${start}" not found in ${file}`);
  let take = lines.slice(i, i + count);
  while (take.length && !take[take.length - 1].trim()) take.pop();
  const ind = Math.min(...take.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length));
  take = take.map((l) => l.slice(ind));
  const lang = LANG[path.extname(file)] ?? '';
  const body = lang ? hljs.highlight(take.join('\n'), { language: lang }).value : esc(take.join('\n'));
  return `<figure class="src"><figcaption><span class="f">${esc(file)}</span><span class="l">${title ? esc(title) + ' · ' : ''}lines ${i + 1}–${i + take.length}</span></figcaption><pre class="code"><code>${body}</code></pre></figure>`;
}

function figFrom(name, caption) {
  for (const dir of ['manual/img', 'e2e/screenshots', 'book/img']) {
    const p = path.join(repo, dir, name);
    if (existsSync(p)) return `<figure class="fig"><img src="${pathToFileURL(p).href}"/><figcaption>${marked.parseInline(caption ?? '')}</figcaption></figure>`;
  }
  throw new Error(`@@fig: no image ${name}`);
}

/** directives → HTML placeholders, boxes rendered with their own markdown inside */
function pre(md) {
  const keep = [];
  const hold = (html) => `\n\n<!--K${keep.push(html) - 1}-->\n\n`;
  md = md.replace(/^@@code (.+)$/gm, (_, a) => {
    const [file, start, count, title] = a.split(' | ').map((s) => s.trim());
    return hold(codeFrom(file, start, Number(count), title));
  });
  md = md.replace(/^@@fig (.+)$/gm, (_, a) => {
    const [file, caption] = a.split(' | ').map((s) => s.trim());
    return hold(figFrom(file, caption));
  });
  md = md.replace(/^@@pagebreak\s*$/gm, () => hold('<div class="pb"></div>'));
  md = md.replace(/^:::(\w+)[ \t]*(.*)\n([\s\S]*?)^:::\s*$/gm, (_, kind, title, inner) => {
    if (!BOX[kind]) throw new Error(`unknown box :::${kind}`);
    const body = marked.parse(inner.replace(/<!--K(\d+)-->/g, (m) => m));
    return hold(`<div class="box ${kind}"><div class="box-h"><span class="k">${BOX[kind]}</span>${title ? `<span class="t">${marked.parseInline(title)}</span>` : ''}</div><div class="box-b">${body}</div></div>`);
  });
  let html = marked.parse(md);
  // placeholders can nest (a box holding code): resolve until none are left
  for (let k = 0; k < 4 && /<!--K\d+-->/.test(html); k++) html = html.replace(/<!--K(\d+)-->/g, (_, i) => keep[Number(i)]);
  return html;
}

/** chapters (h1) and their sections (h2), numbered; ids for the links */
function structure(html) {
  const toc = [];
  let ch = 0;
  let plain = 0;
  let label = '';
  let sec = 0;
  html = html.replace(/<h([12])>([\s\S]*?)<\/h\1>/g, (_, lv, inner) => {
    if (lv === '1') {
      ch++;
      sec = 0;
      // "Lesson 10 · The tape" → its own kicker ("Lesson 10") and number; otherwise "Chapter N"
      const m = /^(\w+(?: \w+)? (\d+[a-z]?))\s*·\s*([\s\S]+)$/.exec(inner.trim());
      const kick = m ? m[1] : `Chapter ${++plain}`;
      label = m ? m[2] : String(plain);
      const title = m ? m[3] : inner;
      toc.push({ lv: 1, n: label, id: `c${ch}`, text: title.replace(/<[^>]+>/g, '').trim() });
      return `<h1 id="c${ch}"><span class="kick">${kick}</span>${title}</h1>`;
    }
    sec++;
    toc.push({ lv: 2, n: `${label}.${sec}`, id: `c${ch}s${sec}`, text: inner.replace(/<[^>]+>/g, '').trim() });
    return `<h2 id="c${ch}s${sec}"><span class="num">${label}.${sec}</span> ${inner}</h2>`;
  });
  return { html, toc };
}

function page(book, body, toc) {
  const css = readFileSync(path.join(here, 'style.css'), 'utf8');
  const tocHtml = toc
    .map((t) => (t.lv === 1 ? `<li class="c"><span class="n">${t.n}</span><a class="t" href="#${t.id}">${esc(t.text)}</a><span class="dots"></span><span class="pg"></span></li>` : `<li class="s"><span class="n">${t.n}</span><span class="t">${esc(t.text)}</span><span class="dots"></span><span class="pg"></span></li>`))
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(book.title)} — ${esc(BUNDLE.title)}</title>
<style>:root{--acc:${book.accent}}${css}</style></head><body>
<section class="front">
  <div class="kicker">${BUNDLE.brand} · Book ${book.n} · ${BOOKS.length} books in the bundle</div>
  <h1 class="ftitle">${esc(book.title)}</h1>
  <p class="fsub">${esc(book.sub)}</p>
  <p class="fbundle">Part of <b>${esc(BUNDLE.title)}</b> — ${esc(BUNDLE.tagline)}</p>
  <div class="fby">Designed, built and written by <b>${esc(BUNDLE.author)}</b></div>
  <div class="legal">
    <p><b>Copyright © 2026 ${esc(BUNDLE.author)}.</b> All rights reserved. This book is licensed to the buyer for personal use: you may build, run and change your own software from it. You may not resell, share or publish this book or substantial parts of it, in any form, without written permission.</p>
    <p><b>Risk notice.</b> Trading cryptocurrencies, and leveraged perpetual futures above all, carries a high risk of loss, including all the money deposited. This bundle is education about software engineering and trading research. It is not financial, investment, legal or tax advice, and the author is not a broker or adviser. Backtests describe the past and do not promise future results. Paper-trade first, start small and only risk money you can afford to lose.</p>
    <p><b>Trademarks.</b> Hyperliquid, Binance, Telegram, Windows, Electron, React and every other product named belong to their owners; no endorsement is implied. “ICT” and “Smart Money Concepts” are named as the practitioner methods they are, without affiliation. Code excerpts are from the author's own terminal, Novus Ordo; the open-source libraries it uses keep their own licences.</p>
    <p class="ed">${esc(BUNDLE.edition)} · ${esc(book.structure)}</p>
  </div>
</section>
<nav id="toc" class="toc"><h1 class="tocH">Contents</h1><ol>${tocHtml}</ol></nav>
<main>${body}</main>
<section class="end"><div class="endmark">${BUNDLE.brand}</div><p>End of Book ${book.n} · ${esc(book.title)}</p><p class="muted">${esc(BUNDLE.title)} · constructed by ${esc(BUNDLE.author)}</p></section>
</body></html>`;
}

function coverHtml(book) {
  const img = (f) => pathToFileURL(path.join(repo, 'manual/img', f)).href;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@page{size:A4;margin:0}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}html,body{margin:0;padding:0}
${readFileSync(path.join(here, 'cover.css'), 'utf8')}</style></head><body style="--acc:${book.accent}">
<div class="page a4">${coverInner(book, img)}</div></body></html>`;
}

export function coverInner(book, img) {
  return `<div class="grid"></div><div class="frame"></div>
<div class="top"><span>${esc(BUNDLE.title)}</span><span><b>Book ${book.n}</b></span></div>
<div class="halo"></div><img class="emblem" src="${img('emblem.png')}"/>
<img class="word" src="${img('cover-word.png')}"/><div class="rule"></div>
<div class="title">${esc(book.title)}</div><div class="sub">${esc(book.sub)}</div>
<div class="modes">${book.chips.map((c) => `<span>${esc(c)}</span>`).join('')}</div>
<div class="struct">${esc(book.structure)}</div>
<div class="by"><div class="l">Constructed by</div><img class="n" src="${img('cover-name.png')}"/></div>
<div class="foot"><span>${esc(BUNDLE.edition)}</span><span>${book.n === '00' ? 'Read first' : `${BOOKS.length} books · 1 bundle`}</span></div>`;
}

const footer = (book) => `<div style="width:100%;font-family:Inter,sans-serif;font-size:7.4pt;color:#7a838e;padding:0 17mm;display:flex;justify-content:space-between;-webkit-print-color-adjust:exact">
<span><b style="color:${book.accent === '#ffc23d' || book.accent === '#e6c15a' ? '#b07d00' : book.accent}">BOOK ${book.n}</b> · ${esc(book.title)} · ${esc(BUNDLE.title)} · ${esc(BUNDLE.author)}</span><span><span class="pageNumber"></span></span></div>`;

function outline(pdf) {
  return JSON.parse(execFileSync('python3', ['-I', path.join(here, 'pdftool.py'), 'pages', pdf], { encoding: 'utf8' }));
}

async function buildOne(browser, book) {
  const src = path.join(here, 'src', `${book.id}.md`);
  if (!existsSync(src)) return console.log(`  (skipped ${book.id}: not written yet)`);
  const { html, toc } = structure(pre(readFileSync(src, 'utf8')));
  const tmp = mkdtempSync(path.join(tmpdir(), 'book-'));
  try {
    const p = await browser.newPage();
    const opts = (file) => ({ path: file, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, outline: true, tagged: true, headerTemplate: '<span></span>', footerTemplate: footer(book) });
    writeFileSync(path.join(tmp, 'body.html'), page(book, html, toc));
    await p.goto(pathToFileURL(path.join(tmp, 'body.html')).href, { waitUntil: 'load' });
    await p.evaluate(() => document.fonts.ready);
    const first = path.join(tmp, 'b1.pdf');
    await p.pdf(opts(first));
    // the table of contents' page numbers: from the bookmarks Chromium wrote for each heading (the printed numbers: the cover is not counted)
    const marks = outline(first);
    const nums = [];
    let at = 0;
    for (const t of toc) {
      const want = norm(t.text);
      let i = at;
      while (i < marks.length && !norm(marks[i][0]).endsWith(want)) i++;
      if (i >= marks.length) throw new Error(`${book.id}: no bookmark for "${t.text}" (bookmarks from ${at}: ${JSON.stringify(marks.slice(Math.max(0, at - 3), at + 6).map((m) => m[0]))})`);
      nums.push(marks[i][1]);
      at = i + 1;
    }
    await p.evaluate((nums) => document.querySelectorAll('#toc .pg').forEach((el, k) => (el.textContent = String(nums[k]))), nums);
    const second = path.join(tmp, 'b2.pdf');
    await p.pdf(opts(second));
    writeFileSync(path.join(tmp, 'cover.html'), coverHtml(book));
    await p.goto(pathToFileURL(path.join(tmp, 'cover.html')).href, { waitUntil: 'load' });
    await p.evaluate(() => document.fonts.ready);
    await p.pdf({ path: path.join(tmp, 'cover.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
    const out = path.join(here, 'dist', `Book ${book.n} - ${book.title.replace(/[^\w &'-]/g, '')}.pdf`);
    execFileSync('python3', ['-I', path.join(here, 'pdftool.py'), 'merge', path.join(tmp, 'cover.pdf'), second, out, `${book.title} — ${BUNDLE.title}`, BUNDLE.author, book.sub]);
    const pages = Number(/Pages:\s+(\d+)/.exec(execFileSync('pdfinfo', [out], { encoding: 'utf8' }))[1]);
    console.log(`  ${path.basename(out)}: ${pages} pages, ${toc.filter((t) => t.lv === 1).length} chapters`);
    await p.close();
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(path.join(here, 'dist'), { recursive: true });
  const only = process.argv.slice(2);
  const browser = await chromium.launch();
  try {
    for (const b of BOOKS) if (!only.length || only.includes(b.n)) await buildOne(browser, b);
  } finally {
    await browser.close();
  }
}
