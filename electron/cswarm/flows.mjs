// Money moved in and out of the trading account, from the exchange's own record (Hyperliquid's
// "userNonFundingLedgerUpdates": deposits, withdrawals, transfers). A withdrawal lowers the
// account without being a loss — read as one, it used the day's loss limit and could hold the
// swarm back for the rest of the day. These are the amounts the risk record moves by.
//
// Pure: the ledger in, the moves out — signed USD into (+) or out of (−) the perpetuals account.
// Trading itself (fills, funding, liquidations) is not money moved and is left out.

const num = (x) => {
  const v = Number(x);
  return Number.isFinite(v) ? v : 0;
};

/** @param me the account's own address (to tell a transfer in from a transfer out) */
export function perpFlows(entries, me) {
  const self = String(me ?? '').toLowerCase();
  const out = [];
  for (const e of Array.isArray(entries) ? entries : []) {
    const d = e?.delta ?? {};
    const t = num(e?.time);
    let usd = 0;
    let kind = '';
    switch (d.type) {
      case 'deposit':
        usd = num(d.usdc);
        kind = 'deposit';
        break;
      case 'withdraw':
        // the fee leaves the account too
        usd = -(num(d.usdc) + num(d.fee));
        kind = 'withdrawal';
        break;
      case 'accountClassTransfer':
        // between the perpetuals account and spot: into perpetuals is money in
        usd = d.toPerp ? num(d.usdc) : -num(d.usdc);
        kind = d.toPerp ? 'transfer in from spot' : 'transfer out to spot';
        break;
      case 'internalTransfer':
      case 'subAccountTransfer': {
        const from = String(d.user ?? '').toLowerCase();
        const to = String(d.destination ?? '').toLowerCase();
        if (self && to === self && from !== self) {
          usd = num(d.usdc);
          kind = 'transfer in';
        } else if (self && from === self && to !== self) {
          usd = -(num(d.usdc) + num(d.fee));
          kind = 'transfer out';
        }
        break;
      }
      case 'vaultDeposit':
        usd = -num(d.usdc);
        kind = 'into a vault';
        break;
      case 'vaultWithdraw':
        usd = num(d.netWithdrawnUsd ?? d.usdc);
        kind = 'out of a vault';
        break;
      case 'vaultDistribution':
        usd = num(d.usdc);
        kind = 'vault distribution';
        break;
      default:
        // liquidations, spot token transfers, rewards and anything new: not money moved in this account
        continue;
    }
    if (!usd) continue;
    out.push({ id: `${e?.hash ?? ''}:${d.type}:${t}:${usd.toFixed(6)}`, t, usd, kind });
  }
  return out.sort((a, b) => a.t - b.t);
}
