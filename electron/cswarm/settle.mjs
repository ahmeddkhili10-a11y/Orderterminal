// A live trade settled from the exchange's own record. The swarm sizes, enters and exits by its
// own reckoning; the money is what Hyperliquid says happened. After a live trade (and after its
// entry), the account's fills are read back: the real average entry and exit, the real fees and
// the real profit or loss replace the swarm's estimates — in its book, the trade journal, the
// phone and /journal.
//
// Pure: a position and the account's fills in → the settlement, or null when the fills do not
// clearly match the position (then the estimates stand, said as such). Nothing here places,
// changes or cancels an order.

const usdish = (c) => /^(USD|USDC|USDT|USDE|DAI)$/i.test(String(c ?? ''));
const ok = (x) => typeof x === 'number' && Number.isFinite(x);

/** the fills of the listed orders, or null when no order ids are known */
const ofOrders = (fills, ids) => {
  const want = new Set((ids ?? []).filter(Boolean).map(String));
  return want.size ? fills.filter((f) => want.has(String(f.order))) : null;
};

function sum(fills) {
  let amount = 0;
  let cost = 0;
  let fees = 0;
  let feesReal = fills.length > 0;
  let closedPnl = 0;
  let pnlKnown = fills.length > 0;
  let last = 0;
  for (const f of fills) {
    amount += f.amount;
    cost += f.amount * f.price;
    if (f.fee && ok(f.fee.cost) && usdish(f.fee.currency)) fees += f.fee.cost;
    else feesReal = false;
    if (ok(f.closedPnl)) closedPnl += f.closedPnl;
    else pnlKnown = false;
    last = Math.max(last, f.time ?? 0);
  }
  return { amount, avg: amount > 0 ? cost / amount : null, fees, feesReal, closedPnl: pnlKnown ? closedPnl : null, last };
}

/** the fills that opened the position: by its order ids, else its side around the time it opened */
export function entryFills(pos, fills, slackMs = 120_000) {
  const opened = pos.openedAt ?? 0;
  const byId = ofOrders(fills, pos.entryOrderIds);
  if (byId?.length) return byId;
  return fills.filter((f) => f.side === pos.side && f.time >= opened - slackMs && f.time <= opened + slackMs);
}

/** the fills that closed it: by its exit and stop order ids, else the other side after it opened */
export function exitFills(pos, fills, until = Infinity) {
  const close = pos.side === 'buy' ? 'sell' : 'buy';
  const opened = pos.openedAt ?? 0;
  const byId = ofOrders(fills, [...(pos.exitOrderIds ?? []), pos.stopOrderId]);
  if (byId?.length) return byId;
  return fills.filter((f) => f.side === close && f.time >= opened && f.time <= until);
}

/** the entry alone, from the exchange (the position still open) */
export function settleEntry(pos, fills) {
  const e = sum(entryFills(pos, fills));
  const want = Math.abs(pos.amount ?? pos.qty ?? 0);
  if (!(e.amount > 0) || !want || Math.abs(e.amount - want) > want * 0.02) return null;
  return { entry: e.avg, fees: e.fees, feesReal: e.feesReal, amount: e.amount };
}

/**
 * The whole trade, from the exchange. Entry and exit must each account for the position's size
 * (within 2 %), or nothing is settled.
 */
export function settleTrade(pos, fills, until = Infinity) {
  const dir = pos.side === 'buy' ? 1 : -1;
  const want = Math.abs(pos.amount ?? pos.qty ?? 0);
  if (!want) return null;
  const e = sum(entryFills(pos, fills));
  const x = sum(exitFills(pos, fills, until));
  const close = (a) => a > 0 && Math.abs(a - want) <= want * 0.02;
  if (!close(e.amount) || !close(x.amount)) return null;
  const qty = Math.min(e.amount, x.amount);
  const gross = (x.avg - e.avg) * qty * dir;
  const fees = e.fees + x.fees;
  return {
    entry: e.avg,
    exit: x.avg,
    qty,
    gross,
    fees,
    feesReal: e.feesReal && x.feesReal,
    pnl: gross - fees,
    // Hyperliquid's own realised profit on the closing fills (before fees), when it reports it
    exchangePnl: x.closedPnl,
    closedAt: x.last || null,
  };
}
