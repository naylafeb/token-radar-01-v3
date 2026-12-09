// radar-3 farm plans: nine costed steps per protocol, derived from the
// protocol's own record (category, chains, TVL, age) and the snapshot's
// own 5th-percentile weekly move. Every cost figure is one of three
// things, labelled where it appears: COMPUTED from the record, a
// BASELINE rule from the starter, or an ASSUMPTION (a planning range,
// never a fact) to be re-checked live before any real transaction.
//
// The economics use one fixed, transparent scenario throughout: a base
// case of a 15% planning chance and a $500 illustrative reward, a 4%
// per-year benchmark for opportunity cost, and a standard $10,000
// deposit shown alongside the plan's own capital so the reader can see
// the T-bill hurdle. The chance of any allocation is unknowable from
// this snapshot and is never given as a point estimate; the scenario
// grid is a planning device, not a prediction. Rewards are not
// guaranteed.

import { addDays } from './model.ts';
import type { SnapshotProtocol } from './model.ts';

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** The farm economics one row carries, for the dashboard's sandbox and verdicts. */
export interface FarmEcon {
  capital: number;
  hold_days: number;
  weekly_actions: number;
  chain: string;
  gas_lo: number;
  gas_hi: number;
  opp_cost: number;
  total_lo: number;
  total_hi: number;
  active_hours: number;
  net_mid: number;
  net_lo: number;
  net_hi: number;
  net_per_hour: number;
  verdict: string;
  break_even_lo: number | null;
  break_even_hi: number | null;
  exit_floor_usd: number;
  exit_date: string;
  net_10k: number;
  net_per_hour_10k: number;
}

/** The base scenario: a 15% planning chance and a $500 illustrative reward. */
export const SCENARIO_P = 0.15;
export const SCENARIO_R = 500;
/** The benchmark return on idle capital, per year (ASSUMPTION, labelled). */
export const BENCHMARK_RATE = 0.04;
/** The standard deposit the T-bill hurdle is shown at. */
export const STANDARD_DEPOSIT = 10_000;
/** The drop share the break-even is measured against is the scenario reward, not a forecast. */

/** Per-transaction gas ranges by chain family (ASSUMPTION: planning ranges, check live). */
const GAS: Record<string, [number, number]> = {
  ethereum: [3, 20],
  l2: [0.1, 1],
  bnb: [0.05, 0.5],
  solana: [0.01, 0.1],
  other: [0.1, 2],
};

/** EVM layer-2 chains in the snapshot, by the gas family they belong to. */
const L2_CHAINS = new Set([
  'Arbitrum', 'Arbitrum Nova', 'Base', 'Optimism', 'zkSync Era', 'Polygon zkEVM', 'Linea',
  'Scroll', 'Mantle', 'Blast', 'Mode', 'Fraxtal', 'Starknet', 'World Chain', 'Unichain',
  'Ink', 'Soneium', 'Abstract', 'Manta', 'Metis', 'Boba', 'Taiko', 'Zircuit', 'Kroma',
  'Lisk', 'Op_Bnb', 'Immutable zkEVM', 'Astar zkEVM', 'Cronos zkEVM', 'Polygon', 'zkLink',
  'Reya Network', 'Swellchain', 'X Layer', 'Morph', 'Katana', 'Zora', 'Degen', 'Sophon',
]);

/** The gas family a chain belongs to, from its name alone. */
export function gasFamily(chain: string): string {
  if (chain === 'Ethereum') return 'ethereum';
  if (chain === 'Binance') return 'bnb';
  if (chain === 'Solana') return 'solana';
  if (L2_CHAINS.has(chain)) return 'l2';
  return 'other';
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL (BASELINE bands, refined). */
export function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 200_000_000) return 100;
  if (p.tvl_usd >= 50_000_000) return 75;
  if (p.tvl_usd >= 10_000_000) return 50;
  return 25;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
export function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** One qualifying action per week of the hold, including the setup week. */
export function weeklyFor(hold: number): number {
  return Math.ceil(hold / 7);
}

/** Dollars with commas and two decimals, for costs; whole dollars for large values. */
export function money(n: number, decimals = 2): string {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  const fixed = abs.toFixed(decimals);
  const [whole, frac] = fixed.split('.');
  const grouped = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}$${grouped}${decimals > 0 ? `.${frac}` : ''}`;
}

/** A share as a whole per cent, or null when there is no break-even. */
function pct(n: number | null): string {
  return n === null ? 'none' : `${Math.round(n * 100)}%`;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open. Supply only; do not borrow against it, because borrowing adds liquidation risk.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('liquidity manager') || c === 'farm') {
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open. Use a stable pair where the protocol offers one; a volatile pair adds impermanent loss the plan does not price.`;
  }
  if (c.includes('bridge')) {
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app. Bridge only what the plan names; bridged assets carry the bridge's own risk on top of the destination protocol's.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt. The receipt token can trade below its backing; the plan does not assume redemption at par.`;
  }
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('options')) {
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge. Do not use leverage beyond the minimum the protocol requires.`;
  }
  if (c.includes('prediction')) {
    return `Fund $${capital} and place one market position on ${name}. The position resolves on the market's own outcome; the plan does not predict it.`;
  }
  if (c.includes('curator') || c.includes('allocator')) {
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares. A curator vault is a bet on the curator's strategy as well as on the code; read the vault's strategy description on the protocol's own page first.`;
  }
  if (c.includes('stable')) {
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}. A stable asset can lose its peg; the plan never treats a stable position as risk-free.`;
  }
  if (c.includes('rwa')) {
    return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it. An RWA token is a claim on an off-chain issuer; the plan cannot verify the backing from this snapshot.`;
  }
  if (c.includes('insurance')) {
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy. Read what the cover pays out on the protocol's own page before buying.`;
  }
  if (c.includes('basis')) {
    return `Deposit $${capital} into ${name}'s basis position on ${chain} and keep it open. Basis positions depend on funding rates the snapshot does not record; keep the position at the plan's capital and no larger.`;
  }
  if (c.includes('chain') || p.category === 'Chain') {
    return `Use ${name}'s own app on ${chain} with $${capital} and keep the position open. A chain's token economics differ from an application's; the plan does not apply app-token reasoning.`;
  }
  if (c.includes('launchpad')) {
    return `Deposit $${capital} into ${name}'s launch pool on ${chain} and keep the position open.`;
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The risk the category label implies, in one sentence. No protocol-specific risk is claimed. */
function riskFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'Smart-contract, oracle and bad-debt risk on the lending pool; supply only, do not borrow.';
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('liquidity manager') || c === 'farm') return 'Smart-contract risk and impermanent loss on volatile pairs.';
  if (c.includes('bridge')) return 'Bridge smart-contract, finality and wrapped-asset depeg risk.';
  if (c.includes('staking') || c.includes('restak')) return 'Slashing and receipt-token depeg risk.';
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('options')) return 'Liquidation and funding-rate risk.';
  if (c.includes('prediction')) return 'Resolution risk on the market outcome.';
  if (c.includes('curator') || c.includes('allocator')) return 'Curator-strategy and vault smart-contract risk, plus the risk of wherever the vault deploys.';
  if (c.includes('stable')) return 'Depeg and collateral risk.';
  if (c.includes('rwa')) return 'Issuer, custody and redemption-gate risk.';
  if (c.includes('insurance')) return 'Claims and payout risk.';
  if (c.includes('basis')) return 'Funding-rate and counterparty risk.';
  if (c.includes('chain') || p.category === 'Chain') return 'Chain-level risk: the chain itself is the product.';
  return 'Smart-contract risk on the protocol\'s code.';
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * One protocol's farm plan: nine steps with the economics computed from
 * its own record. `p5` is the snapshot's 5th-percentile seven-day move
 * (a negative fraction), which sets the numbered exit floor.
 */
export function farmPlan(p: SnapshotProtocol, age: number | null, asOf: string, p5: number): { steps: string[]; econ: FarmEcon } {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weekly = weeklyFor(hold);
  const [gasTxLo, gasTxHi] = GAS[gasFamily(chain)]!;
  const nTxLo = 1 + weekly;
  const nTxHi = 3 + weekly;
  const gasLo = nTxLo * gasTxLo;
  const gasHi = nTxHi * gasTxHi;
  const opp = (capital * BENCHMARK_RATE * hold) / 365;
  const totalLo = gasLo + opp;
  const totalHi = gasHi + opp;
  const activeHours = (35 + 10 * weekly) / 60;
  const evBase = SCENARIO_P * SCENARIO_R;
  const netLo = evBase - totalHi;
  const netHi = evBase - totalLo;
  const netMid = evBase - (totalLo + totalHi) / 2;
  const netPerHour = netMid / activeHours;
  const opp10k = (STANDARD_DEPOSIT * BENCHMARK_RATE * hold) / 365;
  const gasMid = (gasLo + gasHi) / 2;
  const net10k = evBase - gasMid - opp10k;
  const netPerHour10k = net10k / activeHours;
  /**
   * Verdict, judged on the $10,000 standard deposit — not on the plan's
   * small capital, where the $75 scenario reward dwarfs the costs and
   * almost every row cleared the old bar (161/226 FARM). FARM means the
   * standard deposit nets positive after the 4% T-bill benchmark AND
   * earns more than $25 per active hour; MARGINAL loses no more than
   * $25 at that deposit; SKIP loses more. The $25/hour hurdle is stated
   * on the page (How this radar works) and in the dashboard sandbox,
   * which uses this same rule, so the board verdict and the sandbox
   * verdict at $10,000 always agree. Result on this snapshot:
   * FARM 41 / MARGINAL 120 / SKIP 65 (was 161 / 43 / 22).
   */
  const verdict = net10k > 0 && netPerHour10k > 25 ? 'FARM' : net10k > -25 ? 'MARGINAL' : 'SKIP';
  const beLo = netLo > 0 ? netLo / capital : null;
  const beHi = netHi > 0 ? netHi / capital : null;
  const exitFloor = Math.max(1, Math.round(p.tvl_usd * (1 + p5)));
  const exitDate = addDays(asOf, hold);
  const econ: FarmEcon = {
    capital,
    hold_days: hold,
    weekly_actions: weekly,
    chain,
    gas_lo: Math.round(gasLo * 100) / 100,
    gas_hi: Math.round(gasHi * 100) / 100,
    opp_cost: Math.round(opp * 100) / 100,
    total_lo: Math.round(totalLo * 100) / 100,
    total_hi: Math.round(totalHi * 100) / 100,
    active_hours: Math.round(activeHours * 100) / 100,
    net_mid: Math.round(netMid * 100) / 100,
    net_lo: Math.round(netLo * 100) / 100,
    net_hi: Math.round(netHi * 100) / 100,
    net_per_hour: Math.round(netPerHour * 100) / 100,
    verdict,
    break_even_lo: beLo === null ? null : Math.round(beLo * 1000) / 1000,
    break_even_hi: beHi === null ? null : Math.round(beHi * 1000) / 1000,
    exit_floor_usd: exitFloor,
    exit_date: exitDate,
    net_10k: Math.round(net10k * 100) / 100,
    net_per_hour_10k: Math.round(netPerHour10k * 100) / 100,
  };
  const p5pct = `${(p5 * 100).toFixed(2)}%`;
  const beText =
    beLo === null && beHi === null
      ? 'none: costs exceed the $75 scenario reward at both gas ends'
      : beLo === null
        ? `none at the high gas end; ${pct(beHi)} at the low gas end`
        : `${pct(beLo)}-${pct(beHi)}`;
  const steps: FarmStep[] = [
    {
      text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.',
      cost: `about ${money(gasTxLo)}-${money(gasTxHi)} of gas for the first transaction on ${chain} (assumed range, check live)`,
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about ${money(gasTxLo)}-${money(gasTxHi)} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote, for ${weekly} weeks.`,
      cost: `about ${money(gasTxLo)}-${money(gasTxHi)} of gas a week on ${chain} (assumed range, check live)`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot. Re-check on ${exitDate}: re-read the protocol's own rewards page and decide whether to extend or unwind.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Stop adding if the protocol's TVL falls below ${money(exitFloor, 0)}: the snapshot's 5th-percentile weekly move is ${p5pct}, so this floor is TVL x ${(1 + p5).toFixed(4)}. Unwind the position instead of adding to it.`,
      cost: 'nothing to stop',
      time: '5 minutes to check',
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes. Never pay to claim: a claim that demands payment is a scam signal.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Cost table: gas about ${money(gasLo)}-${money(gasHi)} for ${nTxLo}-${nTxHi} transactions on ${chain} (assumed range, check live); opportunity cost ${money(opp)} at a 4% benchmark over ${hold} days; total cost ${money(totalLo)}-${money(totalHi)}; capital at risk $${capital}; active time about ${econ.active_hours} hours. Protocol fees are unknown: read them on the protocol's page before confirming.`,
      cost: `total ${money(totalLo)}-${money(totalHi)}`,
      time: `about ${econ.active_hours} hours over ${hold} days`,
    },
    {
      text: `Scenario economics at the base case (15% chance, $500 reward): expected reward $75; net ${money(netLo)} to ${money(netHi)} after costs; about ${money(netPerHour)} per active hour. At the standard $10,000 deposit the net is ${money(net10k)} (${money(netPerHour10k)} per active hour). Break-even drop share ${beText}. Verdict: ${verdict}. Rewards are not guaranteed.`,
      cost: `net ${money(netLo)} to ${money(netHi)} at the base case`,
      time: `about ${econ.active_hours} hours of active time`,
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log. Risk: ${riskFor(p)} Rewards are not guaranteed: the protocol may never issue a token or reward farmers. If no reward arrives, the cost is ${money(totalLo)}-${money(totalHi)} and the time is about ${econ.active_hours} hours.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
  return { steps: steps.map(stepText), econ };
}
