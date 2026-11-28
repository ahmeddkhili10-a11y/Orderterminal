// The bundle: every volume, its look and its structure. build.mjs reads this.
export const BUNDLE = {
  title: 'Build Your Own Crypto Trading Terminal',
  brand: 'NOVUS ORDO',
  edition: 'Edition 1 · November 2026',
  author: 'Quincy Gininda',
  tagline: 'The complete engineering bundle: from a blank folder to a desktop terminal with live order flow, a quant lab, an autonomous trading swarm and phone control.',
};

// accent: the book's colour; structure: what kind of book it is (shown on its cover)
export const BOOKS = [
  { id: '00-start-here', n: '00', title: 'Start Here', sub: 'The bundle guide, the roadmap and the rules of the road', structure: 'Map & roadmap', accent: '#ffc23d', chips: ['Roadmap', 'Prerequisites', 'Learning path'] },
  { id: '01-blueprint', n: '01', title: 'The Blueprint', sub: 'Architecture and foundations of a professional crypto terminal', structure: 'Chapters & decision records', accent: '#ffc23d', chips: ['Electron', 'React', 'Processes', 'IPC'] },
  { id: '02-data-engine', n: '02', title: 'The Data Engine', sub: 'Live market data, order books and order flow, lesson by lesson', structure: 'Step-by-step lessons', accent: '#2fd3ff', chips: ['WebSockets', 'Order book', 'Footprint', 'Heat map'] },
  { id: '03-quant-lab', n: '03', title: 'The Quant Lab', sub: 'Backtesting, statistics and an edge finder that runs by itself', structure: 'Textbook & exercises', accent: '#a78bfa', chips: ['Backtests', 'Significance', 'GARCH', 'Edge finder'] },
  { id: '04-swarm', n: '04', title: 'The Swarm', sub: 'Autonomous trading agents, a voting council and live execution', structure: 'Field manual & spec sheets', accent: '#3ddc97', chips: ['Agents', 'Council', 'Risk', 'Hyperliquid'] },
  { id: '05-fortress', n: '05', title: 'Fortress', sub: 'Security, keys, crash-proofing and reliability', structure: 'Threat model & post-mortems', accent: '#ff5c6c', chips: ['Vault', 'API wallets', 'Watchdogs', 'Recovery'] },
  { id: '06-command', n: '06', title: 'Command & Control', sub: 'Telegram, remote control and a terminal that looks after itself', structure: 'Cookbook recipes', accent: '#4f8cff', chips: ['Telegram', 'Remote', 'Health', 'Reports'] },
  { id: '07-ship-it', n: '07', title: 'Ship It', sub: 'Testing, performance and packaging for Windows', structure: 'Engineering lab notebook', accent: '#ff9f43', chips: ['Vitest', 'Playwright', 'Soak tests', 'Packaging'] },
  { id: '08-playbook', n: '08', title: "The Operator's Playbook", sub: 'Going live safely: funding, keys, paper first, daily routine', structure: 'Q&A, workflows & checklists', accent: '#e6c15a', chips: ['Funding', 'Paper first', 'Routine', 'Glossary'] },
  { id: '09-prompt-pack', n: '09', title: 'The Prompt Pack', sub: 'One-shot and follow-up prompts to build your terminal with an AI coding assistant', structure: 'Prompt cards', accent: '#ff4fd8', chips: ['3 master prompts', 'Per-book prompts', 'Fix-it prompts'] },
];
