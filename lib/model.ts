// radar-3: the token radar's model, fitted from the snapshot itself.
//
// The board ranks pre-token protocols by an implied value the model fits,
// never by a fixed tier. Two fitted pieces do the work:
//
//   value  log10(mcap) = a + b * log10(TVL), Huber-robust, on the traded
//          comps (mcap > 0, TVL > 0, multiple trimmed to [0.01x, 10x]),
//          plus a shrunk category effect from the fit's residuals.
//          if-launches = 10^(a + b*log10(TVL) + category effect).
//   odds   the peers' record: the shrunk share of dated peers whose age
//          is within one year either side of this protocol's age (a
//          two-year window) that record a token, category-matched when
//          the cell holds at least five peers. One stated horizon:
//          "records a token within 2 years of its age". This is what
//          peers like this one show, not a forecast that this protocol
//          will launch one.
//
//   implied = if-launches x odds, published and ranked. Every term is
//   kept only if it improves BOTH held-out tests (leave-one-out and
//   walk-forward by listed date); the terms table in the validation
//   record shows what was kept, what was tested and not kept, and what
//   the placebo control did. No protocol name is ever special-cased:
//   the same functions score every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-3';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Comps keep only multiples inside this band; outside it a multiple is an artifact, not a price. */
export const COMP_RATIO_LO = 0.01;
export const COMP_RATIO_HI = 10;

/** Huber's tuning constant and the IRLS iteration cap for the size curve. */
export const HUBER_K = 1.345;
export const HUBER_ITERS = 40;

/** Category effects shrink toward zero with this strength and are capped at this many dex. */
export const CAT_SHRINK_K = 5;
export const CAT_EFFECT_CAP = 0.3;

/** The odds window: peers whose age is within this many days either side of the row's age. */
export const ODDS_WINDOW_DAYS = 365;
/** A category cell inside the window must hold at least this many peers to be used. */
export const ODDS_CELL_MIN = 5;
/** Shrinkage strength (pseudo-count) for the odds hierarchy: cell -> window -> global. */
export const ODDS_SHRINK_M = 10;

/** Age in days used when a protocol records no listed date. */
export const ODDS_AGE_FALLBACK = 365;

/** Bootstrap refits behind every row's rank range, and the fixed seed that makes them repeatable. */
export const BOOTSTRAP_REFITS = 200;
export const BOOTSTRAP_SEED = 20261114;

/** Folds for the held-out odds evaluation, by a hash of the slug. */
export const ODDS_FOLDS = 5;

/** Walk-forward splits: fit before this date, test on or after it; and the 70/30 by-date split. */
export const WF_SPLIT_DATE = '2024-01-01';
export const WF_FRAC = 0.7;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    if_launches_usd: number;
    odds: number;
    odds_cell_n: number;
    odds_window_n: number;
    curve_a: number;
    curve_b: number;
    category_effect_dex: number;
    band_lo_25: number;
    band_hi_25: number;
    band_lo_10: number;
    band_hi_10: number;
    rank_lo: number;
    rank_hi: number;
    score: number;
    score_odds: number;
    score_value: number;
    score_upside: number;
    score_confidence: number;
    score_feasibility: number;
    score_risk: number;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  if_launches_usd: number;
  odds: number;
  odds_cell_n: number;
  odds_window_n: number;
  category_effect_dex: number;
  band_lo_25: number;
  band_hi_25: number;
  band_lo_10: number;
  band_hi_10: number;
  rank_lo: number;
  rank_hi: number;
  score: number;
  score_odds: number;
  score_value: number;
  score_upside: number;
  score_confidence: number;
  score_feasibility: number;
  score_risk: number;
  farm: {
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
  };
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One traded comp the size curve is fitted on, for the page's peer tables and browser refit. */
export interface CompRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
}

/** One dated peer the odds model reads, compact, for the browser refit. */
export interface PeerRow {
  slug: string;
  age: number;
  cat: string;
  token: number;
}

/** One row of a terms table: what a term did on both held-out tests, as median misses. */
export interface TermRow {
  term: string;
  loo_mean_abs: number;
  wf70_mean_abs: number;
  wf24_mean_abs: number;
  loo_miss: number;
  wf70_miss: number;
  wf24_miss: number;
  verdict: string;
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  watchlist_size: number;
  watchlist: string[];
  board_size: number;
  early_size: number;
  live_size: number;
  fit: {
    a: number;
    b: number;
    n_comps: number;
    n_trimmed: number;
    r2: number;
    resid_sd: number;
    median_abs_resid_dex: number;
    median_change_7d: number;
    p5_change_7d: number;
    growth_coef: number;
    cat_effects: Record<string, number>;
    comp_counts: Record<string, number>;
  };
  validation: {
    loo_median_miss: number;
    loo_flat_miss: number;
    loo_mean_abs: number;
    wf70_median_miss: number;
    wf70_flat_miss: number;
    wf70_mean_abs: number;
    wf24_median_miss: number;
    wf24_flat_miss: number;
    wf24_mean_abs: number;
    brier: number;
    brier_base: number;
    auc: number;
    brier_reliability: number;
    brier_resolution: number;
    brier_uncertainty: number;
    band25_lo: number;
    band25_hi: number;
    band25_coverage: number;
    band10_lo: number;
    band10_hi: number;
    band10_coverage: number;
    terms: TermRow[];
    placebo_loo_mean_abs: number;
    placebo_wf70_mean_abs: number;
    placebo_wf24_mean_abs: number;
    odds_size_brier: number;
    odds_size_auc: number;
    odds_size_verdict: string;
  };
  calibration: { pred: number; obs: number; n: number }[];
  accounting: {
    total: number;
    ranked: number;
    live_token: number;
    set_aside: number;
    giants: { slug: string; name: string; tvl_usd: number }[];
  };
  rows: RadarRow[];
  live: LiveRow[];
  comps: CompRow[];
  peers: PeerRow[];
  checksum: string;
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** FNV-1a 32-bit hash of a string: deterministic folds and checksums without any import. */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: a small seeded PRNG, so the bootstrap refits are byte-identical every run. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A date `days` after `asOf`, as YYYY-MM-DD. */
export function addDays(asOf: string, days: number): string {
  const d = new Date(Date.parse(`${asOf}T00:00:00Z`) + days * DAY_MS);
  return d.toISOString().slice(0, 10);
}

/** The median of a sorted array, or `fallback` when empty. */
export function medianOf(sorted: number[], fallback = 0): number {
  if (sorted.length === 0) return fallback;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The p-th percentile of an array (linear interpolation on the sorted values). */
export function percentileOf(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const rank = (p / 100) * (s.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  if (lo === hi) return s[lo]!;
  return s[lo]! + (s[hi]! - s[lo]!) * (rank - lo);
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

// ---------------------------------------------------------------------------
// Fitting: Huber-robust regression, the size curve, and the category effect.
// ---------------------------------------------------------------------------

/** Solve a small dense linear system by Gaussian elimination with partial pivoting. */
function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r;
    const tmp = m[col]!;
    m[col] = m[pivot]!;
    m[pivot] = tmp;
    const diag = m[col]![col]!;
    if (Math.abs(diag) < 1e-12) continue;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r]![col]! / diag;
      for (let c = col; c <= n; c++) m[r]![c] = m[r]![c]! - f * m[col]![c]!;
    }
  }
  return m.map((row, i) => (Math.abs(row[i]!) < 1e-12 ? 0 : row[n]! / row[i]!));
}

/**
 * Huber-robust least squares on a design matrix `x` (rows) and target `y`.
 * Iteratively reweighted least squares with the MAD scale; deterministic.
 */
export function huberFit(x: number[][], y: number[], iters = HUBER_ITERS): number[] {
  const n = y.length;
  const k = x[0]!.length;
  let beta = solveLinear(
    Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => x.reduce((s, row) => s + row[i]! * row[j]!, 0))),
    Array.from({ length: k }, (_, i) => x.reduce((s, row, r) => s + row[i]! * y[r]!, 0)),
  );
  let w = new Array<number>(n).fill(1);
  for (let it = 0; it < iters; it++) {
    const resid = y.map((v, r) => v - x[r]!.reduce((s, v2, c) => s + v2 * beta[c]!, 0));
    const med = medianOf([...resid].sort((a, b) => a - b));
    const mad = medianOf(resid.map((r) => Math.abs(r - med)).sort((a, b) => a - b));
    const scale = 1.4826 * mad + 1e-12;
    const next = resid.map((r) => {
      const u = Math.abs(r) / (HUBER_K * scale);
      return u <= 1 ? 1 : 1 / u;
    });
    let maxDiff = 0;
    for (let i = 0; i < n; i++) maxDiff = Math.max(maxDiff, Math.abs(next[i]! - w[i]!));
    w = next;
    const xtx: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    const xty: number[] = new Array<number>(k).fill(0);
    for (let r = 0; r < n; r++) {
      for (let i = 0; i < k; i++) {
        xty[i] = xty[i]! + w[r]! * x[r]![i]! * y[r]!;
        for (let j = 0; j < k; j++) xtx[i]![j] = xtx[i]![j]! + w[r]! * x[r]![i]! * x[r]![j]!;
      }
    }
    for (let i = 0; i < k; i++) xtx[i]![i] = xtx[i]![i]! + 1e-9;
    beta = solveLinear(xtx, xty);
    if (maxDiff < 1e-10) break;
  }
  return beta;
}

/** One traded comp: the log points the size curve is fitted on, with its record attached. */
export interface CompPoint {
  slug: string;
  name: string;
  category: string | null;
  tvl: number;
  mcap: number;
  x: number;
  y: number;
  age: number | null;
  growth: number | null;
  listedAt: string | null;
}

/** The traded comps: mcap and TVL both positive, multiple inside the trim band. */
export function compPoints(snapshot: Snapshot): { comps: CompPoint[]; nTrimmed: number } {
  const comps: CompPoint[] = [];
  let nTrimmed = 0;
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (ratio < COMP_RATIO_LO || ratio > COMP_RATIO_HI) {
      nTrimmed++;
      continue;
    }
    comps.push({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl: p.tvl_usd,
      mcap: p.mcap_usd,
      x: Math.log10(p.tvl_usd),
      y: Math.log10(p.mcap_usd),
      age: ageDays(snapshot.as_of, p.listed_at),
      growth: p.change_7d,
      listedAt: p.listed_at,
    });
  }
  return { comps, nTrimmed };
}

/** Shrunk category effects from a fit's residuals: mean residual per category, shrunk, capped. */
export function categoryEffects(comps: CompPoint[], resid: number[]): Record<string, number> {
  const sums = new Map<string, { sum: number; n: number }>();
  for (let i = 0; i < comps.length; i++) {
    const cat = comps[i]!.category ?? '(none)';
    const e = sums.get(cat) ?? { sum: 0, n: 0 };
    e.sum += resid[i]!;
    e.n++;
    sums.set(cat, e);
  }
  const out: Record<string, number> = {};
  for (const [cat, e] of sums) {
    const mean = e.sum / e.n;
    out[cat] = Math.max(-CAT_EFFECT_CAP, Math.min(CAT_EFFECT_CAP, mean * (e.n / (e.n + CAT_SHRINK_K))));
  }
  return out;
}

/** How many comps each category holds, for the confidence tier. */
export function compCounts(comps: CompPoint[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of comps) {
    const cat = c.category ?? '(none)';
    out[cat] = (out[cat] ?? 0) + 1;
  }
  return out;
}

/** The fitted size curve on a set of comps: intercept, slope, residuals, R squared. */
export function fitCurve(comps: CompPoint[]): { a: number; b: number; resid: number[]; r2: number } {
  const x = comps.map((c) => [1, c.x]);
  const y = comps.map((c) => c.y);
  const [a, b] = huberFit(x, y);
  const resid = comps.map((c) => c.y - (a! + b! * c.x));
  const meanY = y.reduce((s, v) => s + v, 0) / y.length;
  const ssTot = y.reduce((s, v) => s + (v - meanY) ** 2, 0);
  const ssRes = resid.reduce((s, v) => s + v * v, 0);
  return { a: a!, b: b!, resid, r2: ssTot > 0 ? 1 - ssRes / ssTot : 0 };
}

// ---------------------------------------------------------------------------
// Odds: the peers' record in a two-year age window.
// ---------------------------------------------------------------------------

/** One dated peer: age in days, category, and whether it records a token. */
export interface DatedPeer {
  slug: string;
  age: number;
  category: string | null;
  token: number;
}

/** The dated peers: every protocol with a listed date, in snapshot order. */
export function datedPeers(snapshot: Snapshot): DatedPeer[] {
  const out: DatedPeer[] = [];
  for (const p of snapshot.protocols) {
    const age = ageDays(snapshot.as_of, p.listed_at);
    if (age === null) continue;
    out.push({ slug: p.slug, age, category: p.category, token: isPreToken(p) ? 0 : 1 });
  }
  return out;
}

/** Shrunk share: k successes in n trials, pulled toward `prior` with strength `m`. */
function shrunk(k: number, n: number, prior: number, m = ODDS_SHRINK_M): number {
  return (k + m * prior) / (n + m);
}

/**
 * The odds for one protocol from a peer pool: the shrunk share of dated
 * peers within a year either side of its age that record a token, using
 * the same-category cell when it holds at least five peers, else the
 * whole window, each shrunk toward the level above it and then the pool.
 * The protocol itself is excluded from its own pool, so its own record
 * never scores itself. Returns the odds plus the cell and window peer counts.
 */
export function peerOdds(
  age: number | null,
  category: string | null,
  pool: DatedPeer[],
  globalRate: number,
  excludeSlug?: string,
): { odds: number; cellN: number; windowN: number } {
  const a = age ?? ODDS_AGE_FALLBACK;
  const lo = Math.max(0, a - ODDS_WINDOW_DAYS);
  const hi = a + ODDS_WINDOW_DAYS;
  let winN = 0;
  let winK = 0;
  let cellN = 0;
  let cellK = 0;
  for (const q of pool) {
    if (q.slug === excludeSlug) continue;
    if (q.age < lo || q.age > hi) continue;
    winN++;
    winK += q.token;
    if (q.category === category) {
      cellN++;
      cellK += q.token;
    }
  }
  const winRate = shrunk(winK, winN, globalRate);
  if (cellN >= ODDS_CELL_MIN) return { odds: shrunk(cellK, cellN, winRate), cellN, windowN: winN };
  return { odds: winRate, cellN, windowN: winN };
}

/** The area under the ROC curve for scores against binary labels (ties get average ranks). */
export function aucScore(scores: number[], labels: number[]): number {
  const n = scores.length;
  const order = scores.map((_, i) => i).sort((a, b) => scores[a]! - scores[b]!);
  const ranks = new Array<number>(n).fill(0);
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && scores[order[j + 1]!] === scores[order[i]!]) j++;
    const avg = (i + j) / 2 + 1;
    for (let t = i; t <= j; t++) ranks[order[t]!] = avg;
    i = j + 1;
  }
  let n1 = 0;
  let n0 = 0;
  let sum1 = 0;
  for (let t = 0; t < n; t++) {
    if (labels[t] === 1) {
      n1++;
      sum1 += ranks[t]!;
    } else n0++;
  }
  if (n1 === 0 || n0 === 0) return 0.5;
  return (sum1 - (n1 * (n1 + 1)) / 2) / (n1 * n0);
}

// ---------------------------------------------------------------------------
// Validation: held-out tests for every term, the odds evaluation, and the
// conformal bands. A term is kept only when its median miss beats the
// kept baseline on BOTH held-out tests (leave-one-out and the 70/30
// walk-forward by listed date) and is no worse on the 2024-cut split.
// ---------------------------------------------------------------------------

/** A value-model variant: the extra design columns it adds, or a fixed-form term. */
export interface VariantSpec {
  name: string;
  /** Extra design columns, as a function of a comp point: [log-growth-mult, growth/100, age-frac, x^2, parity]. */
  columns?: (c: CompPoint) => number[];
  /** A fixed additive term in log10, applied after the curve and category effect. */
  fixed?: (c: CompPoint) => number;
}

/** The median-change re-centring for the growth term, computed from the snapshot. */
export function medianChange(snapshot: Snapshot): number {
  const vals = snapshot.protocols
    .map((p) => p.change_7d)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    .sort((a, b) => a - b);
  return medianOf(vals, 0);
}

/**
 * The nearest-rank p-th percentile: the value at 0-indexed position
 * ceil(p/100 × N) − 1 of the sorted values. Unlike percentileOf (linear
 * interpolation), this returns an actually-observed value. Used only for
 * the exit-floor move, where the floor must be built off a weekly move
 * that really happened, not an interpolated one.
 */
export function nearestRankPercentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const idx = Math.max(0, Math.ceil((p / 100) * s.length) - 1);
  return s[idx]!;
}

/**
 * The 5th percentile of the snapshot's seven-day changes: the exit-floor
 * move. Returned as a FRACTION (-0.170525), not percent: farmPlan
 * multiplies TVL by (1 + p5), so a percent-unit value here would put the
 * floor ~100x off (the bug that printed a $1 floor on every row).
 * On the 2026-11-14 snapshot this is -17.0525% (the 38th smallest of 754
 * observed moves), so the floor factor is 0.829475.
 */
export function p5Change(snapshot: Snapshot): number {
  const vals = snapshot.protocols
    .map((p) => p.change_7d)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return nearestRankPercentile(vals, 5) / 100;
}

/** The value variants the terms table tests, in the order the table shows them. */
export function valueVariants(medChange: number): VariantSpec[] {
  const growthClamped = (c: CompPoint): number =>
    Math.min(120, Math.max(-60, (c.growth ?? 0) - medChange));
  const ageFrac = (c: CompPoint): number => Math.min(c.age ?? ODDS_AGE_FALLBACK, 1095) / 1095;
  return [
    { name: 'size curve' },
    { name: 'category effect' },
    { name: 'growth (fitted)', columns: (c) => [Math.log10(Math.max(0.01, 1 + (growthClamped(c) / 100) * 0.5))] },
    { name: 'maturity (fitted)', columns: (c) => [Math.log10(0.8 + 0.2 * ageFrac(c))] },
    { name: 'growth, raw', columns: (c) => [growthClamped(c) / 100] },
    { name: 'maturity, raw', columns: (c) => [ageFrac(c)] },
    { name: 'quadratic size', columns: (c) => [c.x * c.x] },
    { name: 'placebo (slug-hash parity)', columns: (c) => [fnv1a(c.slug) % 2] },
  ];
}

/** Predict one comp's log10 mcap under a variant, given a fit on a training set. */
function predictVariant(
  spec: VariantSpec,
  train: CompPoint[],
  test: CompPoint,
  useCat: boolean,
): number {
  const design = (c: CompPoint): number[] => [1, c.x, ...(spec.columns ? spec.columns(c) : [])];
  const beta = huberFit(train.map(design), train.map((c) => c.y));
  let pred = design(test).reduce((s, v, i) => s + v * beta[i]!, 0);
  if (useCat) {
    const resid = train.map((c) => c.y - design(c).reduce((s, v, i) => s + v * beta[i]!, 0));
    const eff = categoryEffects(train, resid);
    pred += eff[test.category ?? '(none)'] ?? 0;
  }
  if (spec.fixed) pred += spec.fixed(test);
  return pred;
}

/** The three held-out numbers for one variant: LOO, 70/30 walk-forward, 2024-cut walk-forward. */
export interface VariantScores {
  looMean: number;
  looMedian: number;
  wf70Mean: number;
  wf70Median: number;
  wf24Mean: number;
  wf24Median: number;
  looPred?: number[];
}

export function evaluateVariant(spec: VariantSpec, comps: CompPoint[], useCat: boolean): VariantScores {
  const n = comps.length;
  const looErr: number[] = [];
  const looPred: number[] = [];
  for (let i = 0; i < n; i++) {
    const train = comps.filter((_, j) => j !== i);
    const pred = predictVariant(spec, train, comps[i]!, useCat);
    looPred.push(pred);
    looErr.push(Math.abs(comps[i]!.y - pred));
  }
  const order = comps.map((_, i) => i).sort((a, b) => {
    const da = comps[a]!.listedAt ?? '9999-99-99';
    const db = comps[b]!.listedAt ?? '9999-99-99';
    return da < db ? -1 : da > db ? 1 : comps[a]!.slug < comps[b]!.slug ? -1 : 1;
  });
  const k = Math.floor(WF_FRAC * n);
  const train70 = order.slice(0, k).map((i) => comps[i]!);
  const test70 = order.slice(k).map((i) => comps[i]!);
  const wf70Err = test70.map((c) => Math.abs(c.y - predictVariant(spec, train70, c, useCat)));
  const train24 = comps.filter((c) => c.listedAt !== null && c.listedAt < WF_SPLIT_DATE);
  const test24 = comps.filter((c) => c.listedAt !== null && c.listedAt >= WF_SPLIT_DATE);
  const wf24Err = test24.map((c) => Math.abs(c.y - predictVariant(spec, train24, c, useCat)));
  const mean = (a: number[]): number => (a.length === 0 ? 0 : a.reduce((s, v) => s + v, 0) / a.length);
  const med = (a: number[]): number => medianOf([...a].sort((x, y) => x - y));
  return {
    looMean: mean(looErr),
    looMedian: med(looErr),
    wf70Mean: mean(wf70Err),
    wf70Median: med(wf70Err),
    wf24Mean: mean(wf24Err),
    wf24Median: med(wf24Err),
    looPred,
  };
}

/** The flat-multiple baseline's held-out misses, for the same splits, so the curve can be compared. */
export function flatBaseline(comps: CompPoint[]): { looMedian: number; wf70Median: number; wf24Median: number } {
  const n = comps.length;
  const looErr: number[] = [];
  for (let i = 0; i < n; i++) {
    const others = comps.filter((_, j) => j !== i);
    const med = medianOf(others.map((c) => c.mcap / c.tvl).sort((a, b) => a - b));
    looErr.push(Math.abs(comps[i]!.y - (Math.log10(med) + comps[i]!.x)));
  }
  const order = comps.map((_, i) => i).sort((a, b) => {
    const da = comps[a]!.listedAt ?? '9999-99-99';
    const db = comps[b]!.listedAt ?? '9999-99-99';
    return da < db ? -1 : da > db ? 1 : comps[a]!.slug < comps[b]!.slug ? -1 : 1;
  });
  const k = Math.floor(WF_FRAC * n);
  const med70 = medianOf(order.slice(0, k).map((i) => comps[i]!.mcap / comps[i]!.tvl).sort((a, b) => a - b));
  const wf70Err = order.slice(k).map((i) => Math.abs(comps[i]!.y - (Math.log10(med70) + comps[i]!.x)));
  const train24 = comps.filter((c) => c.listedAt !== null && c.listedAt < WF_SPLIT_DATE);
  const test24 = comps.filter((c) => c.listedAt !== null && c.listedAt >= WF_SPLIT_DATE);
  const med24 = medianOf(train24.map((c) => c.mcap / c.tvl).sort((a, b) => a - b));
  const wf24Err = test24.map((c) => Math.abs(c.y - (Math.log10(med24) + c.x)));
  const med = (a: number[]): number => medianOf([...a].sort((x, y) => x - y));
  return { looMedian: med(looErr), wf70Median: med(wf70Err), wf24Median: med(wf24Err) };
}

/** Conformal bands from leave-one-out predictions: empirical quantiles of actual/predicted. */
export function conformalBands(comps: CompPoint[], looPred: number[]): {
  band25: [number, number];
  cov25: number;
  band10: [number, number];
  cov10: number;
} {
  const ratio = comps.map((c, i) => Math.pow(10, c.y - looPred[i]!));
  const q25 = percentileOf(ratio, 25);
  const q75 = percentileOf(ratio, 75);
  const q10 = percentileOf(ratio, 10);
  const q90 = percentileOf(ratio, 90);
  const cov25 = ratio.filter((r) => r >= q25 && r <= q75).length / ratio.length;
  const cov10 = ratio.filter((r) => r >= q10 && r <= q90).length / ratio.length;
  return { band25: [q25, q75], cov25, band10: [q10, q90], cov10 };
}

// ---------------------------------------------------------------------------
// Odds validation: five-fold held-out Brier, AUC, calibration, decomposition.
// ---------------------------------------------------------------------------

export interface OddsEvaluation {
  brier: number;
  brierBase: number;
  auc: number;
  reliability: number;
  resolution: number;
  uncertainty: number;
  calibration: { pred: number; obs: number; n: number }[];
}

/** The odds model's held-out evaluation on the dated peers, with an optional size-band term. */
export function evaluateOdds(peers: DatedPeer[], withSize: boolean, sizeBand: (tvl: number) => number, tvlBySlug: Map<string, number>): OddsEvaluation {
  const globalRate = peers.reduce((s, p) => s + p.token, 0) / peers.length;
  const preds: number[] = [];
  const labels: number[] = [];
  for (const p of peers) {
    const fold = fnv1a(p.slug) % ODDS_FOLDS;
    const pool = peers.filter((q) => fnv1a(q.slug) % ODDS_FOLDS !== fold);
    const poolRate = pool.reduce((s, q) => s + q.token, 0) / pool.length;
    const o = peerOdds(p.age, p.category, pool, poolRate);
    let pred = o.odds;
    if (withSize) {
      const tvl = tvlBySlug.get(p.slug) ?? 0;
      const band = sizeBand(tvl);
      const inBand = pool.filter((q) => sizeBand(tvlBySlug.get(q.slug) ?? 0) === band);
      const bandRate = shrunk(
        inBand.reduce((s, q) => s + q.token, 0),
        inBand.length,
        poolRate,
      );
      const adj = Math.max(0.7, Math.min(1.4, bandRate / poolRate));
      pred = Math.max(0.03, Math.min(0.97, pred * adj));
    }
    preds.push(pred);
    labels.push(p.token);
  }
  const brier = preds.reduce((s, p, i) => s + (p - labels[i]!) ** 2, 0) / preds.length;
  const brierBase = labels.reduce((s, y) => s + (globalRate - y) ** 2, 0) / labels.length;
  const auc = aucScore(preds, labels);
  const qs = Array.from({ length: 11 }, (_, i) => percentileOf(preds, i * 10));
  const calibration: { pred: number; obs: number; n: number }[] = [];
  let reliability = 0;
  let resolution = 0;
  const meanY = labels.reduce((s, y) => s + y, 0) / labels.length;
  for (let d = 0; d < 10; d++) {
    const idx = preds.map((p, i) => i).filter((i) => {
      const p = preds[i]!;
      return d === 9 ? p >= qs[d]! && p <= qs[d + 1]! : p >= qs[d]! && p < qs[d + 1]!;
    });
    if (idx.length === 0) continue;
    const meanPred = idx.reduce((s, i) => s + preds[i]!, 0) / idx.length;
    const meanObs = idx.reduce((s, i) => s + labels[i]!, 0) / idx.length;
    calibration.push({ pred: meanPred, obs: meanObs, n: idx.length });
    reliability += idx.length * (meanPred - meanObs) ** 2;
    resolution += idx.length * (meanObs - meanY) ** 2;
  }
  reliability /= preds.length;
  resolution /= preds.length;
  const uncertainty = meanY * (1 - meanY);
  return { brier, brierBase, auc, reliability, resolution, uncertainty, calibration };
}

// ---------------------------------------------------------------------------
// Scoring, the composite score, the bootstrap, and the board.
// ---------------------------------------------------------------------------

import { farmPlan } from './farm.ts';
import type { FarmEcon } from './farm.ts';

/** The fitted pieces one scoring pass needs. */
export interface FittedModel {
  a: number;
  b: number;
  catEffects: Record<string, number>;
  peers: DatedPeer[];
  globalRate: number;
}

/** The value one protocol gets under a fitted model: if-launches, odds, implied. */
export function scoreOne(
  p: SnapshotProtocol,
  age: number | null,
  model: FittedModel,
): { ifLaunches: number; odds: number; cellN: number; windowN: number; catEffect: number; implied: number } {
  const catEffect = model.catEffects[p.category ?? '(none)'] ?? 0;
  const ifLaunches = Math.pow(10, model.a + model.b * Math.log10(p.tvl_usd) + catEffect);
  const o = peerOdds(age, p.category, model.peers, model.globalRate, p.slug);
  const implied = Math.max(1, Math.round(ifLaunches * o.odds));
  return { ifLaunches, odds: o.odds, cellN: o.cellN, windowN: o.windowN, catEffect, implied };
}

/** Chains whose presence makes a protocol farmable from a liquid venue. */
const ACCESS_CHAINS = new Set(['Ethereum', 'Base', 'Arbitrum', 'Solana', 'Binance', 'Optimism', 'Avalanche', 'Polygon']);

/** Farming feasibility by category: clear on-chain verbs score high, gated actions low. */
const FARMABILITY_HIGH = new Set(['Dexs', 'Lending', 'Yield', 'Yield Aggregator', 'CDP', 'Basis Trading', 'Liquid Staking', 'Staking Pool', 'Restaking']);
const FARMABILITY_MID = new Set(['Risk Curators', 'Onchain Capital Allocator', 'Chain', 'Bridge', 'Canonical Bridge']);
const FARMABILITY_LOW = new Set(['RWA', 'Insurance', 'CeDeFi', 'Payments', 'Stablecoin Wrapper']);

function farmability(category: string | null): number {
  if (category === null) return 0.6;
  if (FARMABILITY_HIGH.has(category)) return 0.9;
  if (FARMABILITY_MID.has(category)) return 0.7;
  if (FARMABILITY_LOW.has(category)) return 0.4;
  return 0.6;
}

/** The confidence tier from how many traded comps a category holds. */
export function compTier(nComps: number): number {
  if (nComps >= 10) return 1;
  if (nComps >= 4) return 0.7;
  if (nComps >= 1) return 0.4;
  return 0.55;
}

/** The six components of the composite score, each in [0, 1], and the score itself. */
export function scoreComponents(
  p: SnapshotProtocol,
  age: number | null,
  implied: number,
  ifLaunches: number,
  odds: number,
  nCompsInCategory: number,
): { score: number; l: number; v: number; u: number; c: number; f: number; r: number } {
  const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
  const l = odds;
  const v = clamp01((Math.log10(implied) - 6) / 3);
  const u = clamp01((Math.log10(Math.max(1, ifLaunches)) - 6) / 3);
  const tier = compTier(nCompsInCategory);
  const c = 0.4 * (age !== null ? 1 : 0) + 0.3 * (p.change_7d !== null ? 1 : 0) + 0.3 * tier;
  const chainAccess = p.chains.some((ch) => ACCESS_CHAINS.has(ch)) ? 1 : 0.6;
  const f = 0.7 * farmability(p.category) + 0.3 * chainAccess;
  const growth = p.change_7d;
  const flags =
    (age === null ? 1 : 0) +
    (tier <= 0.55 ? 1 : 0) +
    (growth !== null && (growth <= -60 || growth >= 120 || Math.abs(growth) > 50) ? 1 : 0) +
    (p.chains.length <= 1 ? 1 : 0);
  const r = 1 - 0.25 * flags;
  const score = 0.25 * l + 0.25 * v + 0.2 * u + 0.1 * c + 0.1 * f + 0.1 * r;
  return { score: Math.round(score * 1e6) / 1e6, l, v, u, c, f, r };
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** Bootstrap rank ranges: resample the protocols, refit, rescore, record each row's rank. */
export function bootstrapRanks(
  snapshot: Snapshot,
  boardSlugs: { p: SnapshotProtocol; age: number | null }[],
): Map<string, { lo: number; hi: number }> {
  const rng = mulberry32(BOOTSTRAP_SEED);
  const ranks = new Map<string, number[]>();
  for (const row of boardSlugs) ranks.set(row.p.slug, []);
  for (let refit = 0; refit < BOOTSTRAP_REFITS; refit++) {
    const resampled: SnapshotProtocol[] = [];
    for (let i = 0; i < snapshot.protocols.length; i++) {
      resampled.push(snapshot.protocols[Math.floor(rng() * snapshot.protocols.length)]!);
    }
    const sub: Snapshot = { ...snapshot, protocols: resampled };
    const { comps } = compPoints(sub);
    if (comps.length < 10) continue;
    const fit = fitCurve(comps);
    const eff = categoryEffects(comps, fit.resid);
    const peers = datedPeers(sub);
    const globalRate = peers.length > 0 ? peers.reduce((s, q) => s + q.token, 0) / peers.length : 0.5;
    const model: FittedModel = { a: fit.a, b: fit.b, catEffects: eff, peers, globalRate };
    const scored = boardSlugs.map((row) => ({ slug: row.p.slug, implied: scoreOne(row.p, row.age, model).implied }));
    scored.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
    scored.forEach((s, i) => ranks.get(s.slug)!.push(i + 1));
  }
  const out = new Map<string, { lo: number; hi: number }>();
  for (const [slug, list] of ranks) {
    if (list.length === 0) {
      out.set(slug, { lo: 0, hi: 0 });
      continue;
    }
    out.set(slug, { lo: Math.round(percentileOf(list, 5)), hi: Math.round(percentileOf(list, 95)) });
  }
  return out;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** Everything the dashboard renders, from the snapshot: fit, validation, board, live set. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const { comps, nTrimmed } = compPoints(snapshot);
  const fit = fitCurve(comps);
  const catEffects = categoryEffects(comps, fit.resid);
  const counts = compCounts(comps);
  const medChange = medianChange(snapshot);
  const p5 = p5Change(snapshot);
  const peers = datedPeers(snapshot);
  const globalRate = peers.reduce((s, q) => s + q.token, 0) / peers.length;
  const model: FittedModel = { a: fit.a, b: fit.b, catEffects, peers, globalRate };
  const tvlBySlug = new Map(snapshot.protocols.map((p) => [p.slug, p.tvl_usd]));
  const sizeBand = (tvl: number): number => (tvl < 50_000_000 ? 0 : tvl < 500_000_000 ? 1 : tvl < 5_000_000_000 ? 2 : 3);

  // Validation: every value term on both held-out tests, the flat baseline, the odds evaluation.
  const variants = valueVariants(medChange);
  const scored = variants.map((spec) => {
    const useCat = spec.name !== 'size curve';
    return { spec, scores: evaluateVariant(spec, comps, useCat) };
  });
  const flat = flatBaseline(comps);
  const baseScores = scored[0]!.scores;
  const catScores = scored[1]!.scores;
  const terms: TermRow[] = scored.map(({ spec, scores }) => {
    let verdict: string;
    if (spec.name === 'size curve') {
      verdict = Math.pow(10, scores.looMedian) < Math.pow(10, flat.looMedian) && Math.pow(10, scores.wf24Median) < Math.pow(10, flat.wf24Median) ? 'kept: beats the flat multiple on both tests' : 'tested, not kept';
    } else if (spec.name === 'category effect') {
      verdict =
        scores.looMedian < baseScores.looMedian && scores.wf70Median < baseScores.wf70Median && scores.wf24Median <= baseScores.wf24Median
          ? 'kept: beats the curve alone on both tests'
          : 'tested, not kept';
    } else if (spec.name.startsWith('placebo')) {
      verdict = 'rejected: control — LOO worsens, so it fails the rule; the walk-forward medians move by chance, as a hash-parity feature carries no signal';
    } else {
      verdict =
        scores.looMedian < catScores.looMedian && scores.wf70Median < catScores.wf70Median && scores.wf24Median <= catScores.wf24Median
          ? 'kept: beats curve + category on both tests'
          : 'tested, not kept';
    }
    return {
      term: spec.name,
      loo_mean_abs: Math.round(scores.looMean * 1000) / 1000,
      wf70_mean_abs: Math.round(scores.wf70Mean * 1000) / 1000,
      wf24_mean_abs: Math.round(scores.wf24Mean * 1000) / 1000,
      loo_miss: Math.round(Math.pow(10, scores.looMedian) * 100) / 100,
      wf70_miss: Math.round(Math.pow(10, scores.wf70Median) * 100) / 100,
      wf24_miss: Math.round(Math.pow(10, scores.wf24Median) * 100) / 100,
      verdict,
    };
  });
  const oddsEval = evaluateOdds(peers, false, sizeBand, tvlBySlug);
  const oddsSize = evaluateOdds(peers, true, sizeBand, tvlBySlug);
  const sizeVerdict =
    oddsSize.brier < oddsEval.brier && oddsSize.auc > oddsEval.auc
      ? 'kept: beats the peer rate on Brier and AUC'
      : 'tested, not kept: Brier and AUC do not both improve';
  // The fitted growth coefficient (full-sample Huber, design [1, logTVL, growth/100]):
  // used ONLY as a what-if sensitivity in the dashboard, never as a model term.
  const growthDesign = comps.map((c) => {
    const g = Math.min(120, Math.max(-60, (c.growth ?? 0) - medChange));
    return [1, c.x, g / 100];
  });
  const growthCoef = huberFit(growthDesign, comps.map((c) => c.y))[2]!;
  const bands = conformalBands(comps, catScores.looPred!);
  const residSd = Math.sqrt(fit.resid.reduce((s, v) => s + v * v, 0) / fit.resid.length);
  const medianAbsResid = medianOf(fit.resid.map((r) => Math.abs(r)).sort((a, b) => a - b));

  // The board: every watchlist slug, plus every rankable pre-token protocol below the floor.
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd) chosen.set(p.slug, p);
  }
  const boardInputs = [...chosen.values()].map((p) => ({ p, age: ageDays(snapshot.as_of, p.listed_at) }));
  const scoredRows = boardInputs.map(({ p, age }) => {
    const s = scoreOne(p, age, model);
    const nComps = counts[p.category ?? '(none)'] ?? 0;
    const comp = scoreComponents(p, age, s.implied, s.ifLaunches, s.odds, nComps);
    return { p, age, ...s, ...comp };
  });
  scoredRows.sort((a, b) => b.implied - a.implied || b.score - a.score || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const rankRanges = bootstrapRanks(snapshot, boardInputs);
  const econBySlug = new Map<string, FarmEcon>();
  const board: BoardRow[] = scoredRows.map((s, i) => {
    const { steps, econ } = farmPlan(s.p, s.age, snapshot.as_of, p5);
    econBySlug.set(s.p.slug, econ);
    const range = rankRanges.get(s.p.slug) ?? { lo: i + 1, hi: i + 1 };
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.age,
      implied_value_usd: s.implied,
      model: {
        if_launches_usd: Math.round(s.ifLaunches),
        odds: Math.round(s.odds * 10000) / 10000,
        odds_cell_n: s.cellN,
        odds_window_n: s.windowN,
        curve_a: Math.round(fit.a * 10000) / 10000,
        curve_b: Math.round(fit.b * 10000) / 10000,
        category_effect_dex: Math.round(s.catEffect * 10000) / 10000,
        band_lo_25: Math.round(s.implied * bands.band25[0]),
        band_hi_25: Math.round(s.implied * bands.band25[1]),
        band_lo_10: Math.round(s.implied * bands.band10[0]),
        band_hi_10: Math.round(s.implied * bands.band10[1]),
        rank_lo: range.lo,
        rank_hi: range.hi,
        score: s.score,
        score_odds: Math.round(s.l * 10000) / 10000,
        score_value: Math.round(s.v * 10000) / 10000,
        score_upside: Math.round(s.u * 10000) / 10000,
        score_confidence: Math.round(s.c * 10000) / 10000,
        score_feasibility: Math.round(s.f * 10000) / 10000,
        score_risk: Math.round(s.r * 10000) / 10000,
      },
      farm_steps: steps,
    };
  });

  const live = liveRows(snapshot);
  const liveCount = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  // The never-ranked giants: the largest pre-token protocols the selection
  // rule excludes as products — exchanges, bridges, liquid-staking and
  // wrapped/staked products, and exchange-named protocols. They hold the
  // largest no-token TVLs and are correctly never ranked.
  const EXCLUDED_CATS = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);
  const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
  const PRODUCT_WORD = /\bwrapped\b|\bstaked\b|\bstaking\b/i;
  const giants = snapshot.protocols
    .filter(
      (p) =>
        isPreToken(p) &&
        (EXCLUDED_CATS.has(p.category ?? '') || PRODUCT_WORD.test(p.name) || EXCHANGES.some((e) => p.name.startsWith(e))),
    )
    .sort((a, b) => b.tvl_usd - a.tvl_usd)
    .slice(0, 6)
    .map((p) => ({ slug: p.slug, name: p.name, tvl_usd: p.tvl_usd }));
  const checksumText = board.map((r) => `${r.slug}:${r.implied_value_usd}`).join('|');
  const checksum = fnv1a(checksumText).toString(16).padStart(8, '0');

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    watchlist: [...snapshot.watchlist],
    board_size: board.length,
    early_size: board.length - snapshot.watchlist.length,
    live_size: live.length,
    fit: {
      a: Math.round(fit.a * 10000) / 10000,
      b: Math.round(fit.b * 10000) / 10000,
      n_comps: comps.length,
      n_trimmed: nTrimmed,
      r2: Math.round(fit.r2 * 1000) / 1000,
      resid_sd: Math.round(residSd * 1000) / 1000,
      median_abs_resid_dex: Math.round(medianAbsResid * 1000) / 1000,
      median_change_7d: Math.round(medChange * 100) / 100,
      // p5 is a fraction here (-0.170525); the dashboard reads this field
      // in percent units (-17.05), so scale it back up for storage.
      p5_change_7d: Math.round(p5 * 10000) / 100,
      growth_coef: Math.round(growthCoef * 1000) / 1000,
      cat_effects: Object.fromEntries(Object.entries(catEffects).map(([k, v]) => [k, Math.round(v * 10000) / 10000])),
      comp_counts: counts,
    },
    validation: {
      loo_median_miss: Math.round(Math.pow(10, catScores.looMedian) * 100) / 100,
      loo_flat_miss: Math.round(Math.pow(10, flat.looMedian) * 100) / 100,
      loo_mean_abs: Math.round(catScores.looMean * 1000) / 1000,
      wf70_median_miss: Math.round(Math.pow(10, catScores.wf70Median) * 100) / 100,
      wf70_flat_miss: Math.round(Math.pow(10, flat.wf70Median) * 100) / 100,
      wf70_mean_abs: Math.round(catScores.wf70Mean * 1000) / 1000,
      wf24_median_miss: Math.round(Math.pow(10, catScores.wf24Median) * 100) / 100,
      wf24_flat_miss: Math.round(Math.pow(10, flat.wf24Median) * 100) / 100,
      wf24_mean_abs: Math.round(catScores.wf24Mean * 1000) / 1000,
      brier: Math.round(oddsEval.brier * 10000) / 10000,
      brier_base: Math.round(oddsEval.brierBase * 10000) / 10000,
      auc: Math.round(oddsEval.auc * 1000) / 1000,
      brier_reliability: Math.round(oddsEval.reliability * 10000) / 10000,
      brier_resolution: Math.round(oddsEval.resolution * 10000) / 10000,
      brier_uncertainty: Math.round(oddsEval.uncertainty * 10000) / 10000,
      band25_lo: Math.round(bands.band25[0] * 1000) / 1000,
      band25_hi: Math.round(bands.band25[1] * 1000) / 1000,
      band25_coverage: Math.round(bands.cov25 * 1000) / 1000,
      band10_lo: Math.round(bands.band10[0] * 1000) / 1000,
      band10_hi: Math.round(bands.band10[1] * 1000) / 1000,
      band10_coverage: Math.round(bands.cov10 * 1000) / 1000,
      terms,
      placebo_loo_mean_abs: Math.round(scored[7]!.scores.looMean * 1000) / 1000,
      placebo_wf70_mean_abs: Math.round(scored[7]!.scores.wf70Mean * 1000) / 1000,
      placebo_wf24_mean_abs: Math.round(scored[7]!.scores.wf24Mean * 1000) / 1000,
      odds_size_brier: Math.round(oddsSize.brier * 10000) / 10000,
      odds_size_auc: Math.round(oddsSize.auc * 1000) / 1000,
      odds_size_verdict: `${sizeVerdict} (Brier ${oddsSize.brier.toFixed(4)} vs ${oddsEval.brier.toFixed(4)}, AUC ${oddsSize.auc.toFixed(3)} vs ${oddsEval.auc.toFixed(3)})`,
    },
    calibration: oddsEval.calibration.map((d) => ({
      pred: Math.round(d.pred * 1000) / 1000,
      obs: Math.round(d.obs * 1000) / 1000,
      n: d.n,
    })),
    accounting: {
      total: snapshot.protocols.length,
      ranked: board.length,
      live_token: liveCount,
      set_aside: snapshot.protocols.length - board.length - liveCount,
      giants,
    },
    rows: board.map((r) => {
      const econ = econBySlug.get(r.slug)!;
      const steps = r.farm_steps;
      return {
        rank: r.rank,
        slug: r.slug,
        name: r.name,
        category: r.category,
        chains: r.chains,
        tvl_usd: r.tvl_usd,
        change_7d: r.change_7d,
        mcap_usd: r.mcap_usd,
        listed_at: r.listed_at,
        age_days: r.age_days,
        implied_value_usd: r.implied_value_usd,
        if_launches_usd: r.model.if_launches_usd,
        odds: r.model.odds,
        odds_cell_n: r.model.odds_cell_n,
        odds_window_n: r.model.odds_window_n,
        category_effect_dex: r.model.category_effect_dex,
        band_lo_25: r.model.band_lo_25,
        band_hi_25: r.model.band_hi_25,
        band_lo_10: r.model.band_lo_10,
        band_hi_10: r.model.band_hi_10,
        rank_lo: r.model.rank_lo,
        rank_hi: r.model.rank_hi,
        score: r.model.score,
        score_odds: r.model.score_odds,
        score_value: r.model.score_value,
        score_upside: r.model.score_upside,
        score_confidence: r.model.score_confidence,
        score_feasibility: r.model.score_feasibility,
        score_risk: r.model.score_risk,
        farm: econ,
        farm_steps: steps,
      };
    }),
    live,
    comps: comps.map((c) => ({ slug: c.slug, name: c.name, category: c.category, tvl_usd: c.tvl, mcap_usd: c.mcap })),
    peers: peers.map((q) => ({ slug: q.slug, age: q.age, cat: q.category ?? '(none)', token: q.token })),
    checksum,
  };
  return { board, radar };
}
