// Radar-3 dashboard: renders window.RADAR (written by main.ts from the same board),
// refits the model in this browser from the stored comps and peers, and prints the
// checksum. No network: every number on this page comes from data.js.
const R = window.RADAR;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt$ = (n) => '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const fmtM = (n) => n >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? '$' + (n / 1e3).toFixed(1) + 'k' : '$' + Math.round(n);
const fmt2 = (n) => (Math.round(n * 100) / 100).toFixed(2);
const fmt3 = (n) => (Math.round(n * 1000) / 1000).toFixed(3);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const log10 = Math.log10;

// --- deterministic helpers (same math as the program) ---
function fnv1a(t) { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
function median(a) { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function solve2(a, b) { // 2x2 solve, for the [1, logTVL] Huber fit
  const det = a[0][0] * a[1][1] - a[0][1] * a[1][0];
  return [(b[0] * a[1][1] - b[1] * a[0][1]) / det, (a[0][0] * b[1] - a[1][0] * b[0]) / det];
}
function huber2(xs, ys) { // Huber-robust fit of y = a + b*x, IRLS, deterministic
  let beta = solve2([[xs.length, xs.reduce((s, x) => s + x, 0)], [xs.reduce((s, x) => s + x, 0), xs.reduce((s, x) => s + x * x, 0)]], [ys.reduce((s, y) => s + y, 0), xs.reduce((s, x, i) => s + x * ys[i], 0)]);
  let w = xs.map(() => 1);
  for (let it = 0; it < 40; it++) {
    const r = ys.map((y, i) => y - (beta[0] + beta[1] * xs[i]));
    const med = median(r);
    const mad = median(r.map((v) => Math.abs(v - med)));
    const sc = 1.4826 * mad + 1e-12;
    const nw = r.map((v) => { const u = Math.abs(v) / (1.345 * sc); return u <= 1 ? 1 : 1 / u; });
    let d = 0; for (let i = 0; i < w.length; i++) d = Math.max(d, Math.abs(nw[i] - w[i]));
    w = nw;
    let s0 = 0, s1 = 0, s2 = 0, t0 = 0, t1 = 0;
    for (let i = 0; i < xs.length; i++) { s0 += w[i]; s1 += w[i] * xs[i]; s2 += w[i] * xs[i] * xs[i]; t0 += w[i] * ys[i]; t1 += w[i] * xs[i] * ys[i]; }
    beta = solve2([[s0 + 1e-9, s1], [s1, s2 + 1e-9]], [t0, t1]);
    if (d < 1e-10) break;
  }
  return beta;
}
function catEffects(comps, resid) { // shrunk mean residual per category, capped at 0.30 dex
  const m = new Map();
  comps.forEach((c, i) => { const k = c.category ?? '(none)'; const e = m.get(k) || { s: 0, n: 0 }; e.s += resid[i]; e.n++; m.set(k, e); });
  const out = {};
  for (const [k, e] of m) out[k] = Math.max(-0.3, Math.min(0.3, (e.s / e.n) * (e.n / (e.n + 5))));
  return out;
}
function peerOdds(age, category, pool, globalRate, excludeSlug) { // same window/shrinkage as the program
  const a = age ?? 365, lo = Math.max(0, a - 365), hi = a + 365;
  let wn = 0, wk = 0, cn = 0, ck = 0;
  for (const q of pool) {
    if (q.slug === excludeSlug) continue;
    if (q.age < lo || q.age > hi) continue;
    wn++; wk += q.token;
    if (q.cat === (category ?? '(none)')) { cn++; ck += q.token; }
  }
  const shr = (k, n, prior) => (k + 10 * prior) / (n + 10);
  const win = shr(wk, wn, globalRate);
  return cn >= 5 ? { odds: shr(ck, cn, win), cellN: cn, windowN: wn } : { odds: win, cellN: cn, windowN: wn };
}

// --- browser refit: recompute every row from the stored comps and peers ---
function browserRefit() {
  const xs = R.comps.map((c) => log10(c.tvl_usd));
  const ys = R.comps.map((c) => log10(c.mcap_usd));
  const [a, b] = huber2(xs, ys);
  const resid = ys.map((y, i) => y - (a + b * xs[i]));
  const eff = catEffects(R.comps, resid);
  const gr = R.peers.reduce((s, q) => s + q.token, 0) / R.peers.length;
  let match = 0;
  const recomputed = R.rows.map((row) => {
    const ifL = Math.pow(10, a + b * log10(row.tvl_usd) + (eff[row.category ?? '(none)'] ?? 0));
    const o = peerOdds(row.age_days, row.category, R.peers, gr, row.slug);
    const implied = Math.max(1, Math.round(ifL * o.odds));
    if (implied === row.implied_value_usd) match++;
    return `${row.slug}:${implied}`;
  });
  const checksum = fnv1a(recomputed.join('|')).toString(16).padStart(8, '0');
  return { match, total: R.rows.length, checksum, stored: R.checksum, a, b };
}

// --- state ---
const state = { sort: 'rank', q: '', cat: '', verdict: '', wl: false, sel: R.rows[0].slug, dep: 10000, cmp: [R.rows[0].slug, R.rows[1].slug, R.rows[2].slug], wi: { tvl: 1, age: 0, growth: 0 } };

// --- header / KPIs / accounting ---
function renderMeta() {
  $('meta').textContent = `Snapshot ${R.as_of} (DefiLlama, ${R.source}) · floor $50M · model ${R.model_version} · ${R.board_size} rows: ${R.watchlist_size} watchlist + ${R.early_size} early · live-token view set aside (${R.live_size} shown)`;
}
function renderKpis() {
  const v = R.validation, f = R.fit;
  const kpis = [
    [R.board_size + ' rows', '40 watchlist + 186 early, all pre-token'],
    ['a ' + f.a + ' · b ' + f.b, 'log10(mcap) = a + b·log10(TVL) · Huber fit on ' + f.n_comps + ' comps, R² ' + f.r2 + ', ' + f.n_trimmed + ' trimmed'],
    ['Brier ' + fmt3(v.brier) + ' · AUC ' + fmt3(v.auc), 'odds, 5-fold held-out · base rate ' + fmt3(v.brier_base)],
    ['Walk-forward ×' + v.wf24_median_miss, '2024 cut vs flat ×' + v.wf24_flat_miss + ' · 70/30 ×' + v.wf70_median_miss + ' vs flat ×' + v.wf70_flat_miss],
    ['LOO miss ×' + v.loo_median_miss, 'leave-one-out vs flat ×' + v.loo_flat_miss],
    ['Bands cover ' + (v.band25_coverage * 100).toFixed(1) + '% / ' + (v.band10_coverage * 100).toFixed(1) + '%', 'P25–P75 ×[' + v.band25_lo + ', ' + v.band25_hi + '] · P10–P90 ×[' + v.band10_lo + ', ' + v.band10_hi + ']'],
  ];
  $('kpis').innerHTML = '<div class="kpis">' + kpis.map(([b, s]) => `<div class="kpi"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('') + '</div>';
}
function renderAccounting() {
  const a = R.accounting;
  const rp = (a.ranked / a.total * 100).toFixed(1), lp = (a.live_token / a.total * 100).toFixed(1), sp = (a.set_aside / a.total * 100).toFixed(1);
  $('accounting').innerHTML = `<h2>Where the 758 protocols go</h2>
  <div class="bar"><div class="ranked" style="width:${rp}%">ranked ${a.ranked}</div><div class="live" style="width:${lp}%">live-token ${a.live_token}</div><div class="set" style="width:${sp}%">set aside ${a.set_aside}</div></div>
  <p class="note">Ranked: the 40 watchlist protocols plus all 186 rankable pre-token protocols below the $50M floor. Live-token: protocols that already record a token — shown by the market's own values in the Live view, never mixed into the ranked board. Set aside: 116 pre-token protocols the selection rule excludes (exchanges, versioned pools, above-floor non-watchlist) plus the live-token protocols not shown. The six largest never-ranked giants are ${a.giants.map((g) => `${esc(g.name)} (${fmtM(g.tvl_usd)})`).join(', ')} — exchanges and wrapped/staked/bridged products, correctly never ranked.</p>`;
}

// --- validation tables ---
function renderTerms() {
  const v = R.validation;
  const rows = v.terms.map((t) => `<tr><td>${esc(t.term)}</td><td class="num">×${t.loo_miss}</td><td class="num">×${t.wf70_miss}</td><td class="num">×${t.wf24_miss}</td><td>${esc(t.verdict)}</td></tr>`).join('');
  $('terms').innerHTML = `<h3>Terms: kept, tested, rejected</h3>
  <table><thead><tr><th>Term</th><th class="num">LOO miss</th><th class="num">Walk-forward 70/30</th><th class="num">Walk-forward 2024 cut</th><th>Verdict</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="note">Kept terms: the size curve (beats the flat multiple ×${v.loo_flat_miss} / ×${v.wf70_flat_miss} / ×${v.wf24_flat_miss} on every split) and the category effect (beats the curve alone on leave-one-out and the 70/30 walk-forward, and is no worse on the 2024 cut). Growth and maturity do not improve the leave-one-out miss, so they are <b>not</b> value terms here — growth enters only as a dashboard what-if sensitivity, at the fitted coefficient ${R.fit.growth_coef} per 100 points, and age enters through the odds window. The maturity term is unstable on the 2024 cut (×${v.terms[3].wf24_miss}): the pre-2024 training set holds almost no age variation, so its fitted coefficient is unidentified and explodes on young test comps. The placebo's walk-forward medians move by chance; its leave-one-out miss worsens, so the control fails as it must. The odds size band was tested the same way and not kept: Brier ${v.odds_size_brier} vs ${v.brier}, AUC ${v.odds_size_auc} vs ${v.auc}.</p>`;
}
function renderOdds() {
  const v = R.validation;
  $('odds').innerHTML = `<h3>Odds: the peers' record, held out</h3>
  <p>Five-fold held-out on the 645 dated peers (folds by slug hash): Brier <b>${fmt3(v.brier)}</b> against a base-rate Brier of ${fmt3(v.brier_base)}, AUC <b>${fmt3(v.auc)}</b> as a prevalence separator. Brier decomposition: reliability ${fmt3(v.brier_reliability)} − resolution ${fmt3(v.brier_resolution)} + uncertainty ${fmt3(v.brier_uncertainty)} = ${fmt3(v.brier_reliability - v.brier_resolution + v.brier_uncertainty)}. These numbers say how well the peer rate separates token-bearing from pre-token rows today — they are not a forecast that any one protocol will launch.</p>
  <div id="calib"></div>`;
  renderCalibration();
}
function renderCalibration() {
  const cal = R.calibration;
  const W = 320, H = 200, P = 28;
  const px = (v) => P + v * (W - 2 * P), py = (v) => H - P - v * (H - 2 * P);
  const pts = cal.map((d) => `${px(d.pred).toFixed(1)},${py(d.obs).toFixed(1)}`).join(' ');
  const dots = cal.map((d) => `<circle cx="${px(d.pred).toFixed(1)}" cy="${py(d.obs).toFixed(1)}" r="4" fill="#f2b544"/>`).join('');
  $('calibration').innerHTML = `<h3>Calibration: predicted odds vs observed prevalence</h3>
  <div class="grid2"><div><svg class="cal" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <line x1="${P}" y1="${H - P}" x2="${W - P}" y2="${P}" stroke="#2a3a55" stroke-dasharray="4 3"/>
  <polyline points="${pts}" fill="none" stroke="#f2b544" stroke-width="2"/>${dots}
  <text x="${P}" y="${H - 8}" fill="#9fb0c9" font-size="10">predicted 0</text><text x="${W - 70}" y="${H - 8}" fill="#9fb0c9" font-size="10">predicted 1</text>
  <text x="8" y="${P + 4}" fill="#9fb0c9" font-size="10">observed 1</text></svg></div>
  <div><table><thead><tr><th>Decile</th><th class="num">Predicted</th><th class="num">Observed</th><th class="num">n</th></tr></thead><tbody>
  ${cal.map((d, i) => `<tr><td>${i + 1}</td><td class="num">${fmt3(d.pred)}</td><td class="num">${fmt3(d.obs)}</td><td class="num">${d.n}</td></tr>`).join('')}
  </tbody></table></div></div>
  <p class="note">Diagonal dashed line: perfect calibration. The deciles track it with two wobbles (decile 4: predicted 0.39, observed 0.28; decile 9: predicted 0.74, observed 0.91) — the model is roughly calibrated, not exact.</p>`;
}

// --- board ---
function filteredRows() {
  let rows = R.rows.filter((r) => {
    if (state.wl && !R.watchlist.includes(r.slug)) return false;
    if (state.cat && r.category !== state.cat) return false;
    if (state.verdict && r.farm.verdict !== state.verdict) return false;
    if (state.q && !(r.slug + ' ' + r.name).toLowerCase().includes(state.q.toLowerCase())) return false;
    return true;
  });
  const key = { rank: (a, b) => a.rank - b.rank, implied: (a, b) => b.implied_value_usd - a.implied_value_usd, score: (a, b) => b.score - a.score || a.rank - b.rank, odds: (a, b) => b.odds - a.odds || a.rank - b.rank, tvl: (a, b) => b.tvl_usd - a.tvl_usd }[state.sort];
  return rows.sort(key);
}
function renderControls() {
  const cats = [...new Set(R.rows.map((r) => r.category))].sort();
  $('controls').innerHTML = `<div class="controls">
  <input id="q" type="search" placeholder="Filter by name or slug" value="${esc(state.q)}" aria-label="Filter by name or slug">
  <select id="cat" aria-label="Category"><option value="">All categories</option>${cats.map((c) => `<option ${c === state.cat ? 'selected' : ''}>${esc(c ?? '(none)')}</option>`).join('')}</select>
  <select id="verdict" aria-label="Farm verdict"><option value="">All verdicts</option>${['FARM', 'MARGINAL', 'SKIP'].map((v) => `<option ${v === state.verdict ? 'selected' : ''}>${v}</option>`).join('')}</select>
  <label><input id="wl" type="checkbox" ${state.wl ? 'checked' : ''}> watchlist only</label>
  <span class="mut">Sort:</span>
  ${[['rank', 'Rank'], ['implied', 'Implied value'], ['score', 'Score S'], ['odds', 'Odds'], ['tvl', 'TVL']].map(([k, l]) => `<button data-sort="${k}" class="${state.sort === k ? 'on' : ''}">${l}</button>`).join('')}
  </div><p class="note" id="count"></p>`;
  $('q').addEventListener('input', (e) => { state.q = e.target.value; renderBoard(); });
  $('cat').addEventListener('change', (e) => { state.cat = e.target.value === '(none)' ? null : e.target.value; renderBoard(); });
  $('verdict').addEventListener('change', (e) => { state.verdict = e.target.value; renderBoard(); });
  $('wl').addEventListener('change', (e) => { state.wl = e.target.checked; renderBoard(); });
  document.querySelectorAll('[data-sort]').forEach((b) => b.addEventListener('click', () => { state.sort = b.dataset.sort; renderControls(); renderBoard(); }));
}
function renderBoard() {
  const rows = filteredRows();
  $('count').textContent = `${rows.length} of ${R.rows.length} rows shown · published rank follows implied value; the page can sort by score, odds or TVL. Click a row for its detail view.`;
  $('board').innerHTML = `<table><thead><tr><th class="num">#</th><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Implied value</th><th class="num">Odds</th><th class="num">P25–P75 band</th><th class="num">Rank range</th><th class="num">S</th><th>Farm</th></tr></thead><tbody>
  ${rows.map((r) => `<tr data-slug="${esc(r.slug)}" class="${r.slug === state.sel ? 'sel' : ''}"><td class="num">${r.rank}</td><td><b>${esc(r.name)}</b><br><span class="mut">${esc(r.slug)}</span></td><td>${esc(r.category ?? '—')}</td><td class="num">${fmtM(r.tvl_usd)}</td><td class="num"><b>${fmtM(r.implied_value_usd)}</b></td><td class="num">${fmt3(r.odds)}</td><td class="num">${fmtM(r.band_lo_25)}–${fmtM(r.band_hi_25)}</td><td class="num">${r.rank_lo}–${r.rank_hi}</td><td class="num">${fmt2(r.score)}</td><td><span class="pill ${r.farm.verdict}">${r.farm.verdict}</span></td></tr>`).join('')}
  </tbody></table>`;
  document.querySelectorAll('#board tbody tr').forEach((tr) => tr.addEventListener('click', () => { state.sel = tr.dataset.slug; state.wi = { tvl: 1, age: 0, growth: 0 }; renderBoard(); renderDetail(); }));
}

// --- detail view ---
function nearestPeers(row) {
  const lx = log10(row.tvl_usd);
  return R.comps
    .map((c) => ({ c, d: Math.abs(log10(c.tvl_usd) - lx), same: c.category === row.category }))
    .sort((a, b) => (b.same - a.same) || (a.d - b.d))
    .slice(0, 5);
}
function recomputeWhatIf(row) {
  const f = R.fit;
  const tvl = row.tvl_usd * state.wi.tvl;
  const ifL = Math.pow(10, f.a + f.b * log10(tvl) + row.category_effect_dex) * Math.pow(10, f.growth_coef * (state.wi.growth / 100));
  const age = Math.max(0, (row.age_days ?? 365) + state.wi.age);
  const gr = R.peers.reduce((s, q) => s + q.token, 0) / R.peers.length;
  const o = peerOdds(age, row.category, R.peers, gr, row.slug);
  return { tvl, ifL, odds: o.odds, implied: Math.max(1, Math.round(ifL * o.odds)) };
}
function sandbox(row, dep) {
  const e = row.farm;
  const opp = (dep * 0.04 * e.hold_days) / 365;
  const gasMid = (e.gas_lo + e.gas_hi) / 2;
  const net = 75 - gasMid - opp;
  const be = net > 0 ? net / dep : null;
  const nph = net / e.active_hours;
  // Same rule as the board verdict in lib/farm.ts, at this deposit:
  // FARM iff the deposit nets positive after the T-bill benchmark and
  // earns more than $25 per active hour; MARGINAL iff it loses at most
  // $25. At the default $10,000 deposit this reproduces the board verdict.
  const verdict = net > 0 && nph > 25 ? 'FARM' : net > -25 ? 'MARGINAL' : 'SKIP';
  return { opp, net, nph, be, verdict };
}
function renderDetail() {
  const row = R.rows.find((r) => r.slug === state.sel) || R.rows[0];
  const e = row.farm;
  const wi = recomputeWhatIf(row);
  const peers = nearestPeers(row);
  const cats = R.fit.cat_effects;
  $('detail').innerHTML = `<div class="detail"><h2>#${row.rank} ${esc(row.name)} <span class="mut">· ${esc(row.slug)} · ${esc(row.category ?? 'no category')} · ${row.chains.join(', ')}</span></h2>
  <p>TVL ${fmtM(row.tvl_usd)} · 7-day change ${row.change_7d === null ? 'not reported' : row.change_7d.toFixed(2) + '%'} · age ${row.age_days === null ? 'unknown' : row.age_days + ' days'} · ${R.watchlist.includes(row.slug) ? 'on the watchlist' : 'early row, below the $50M floor'}.</p>
  <h3>Waterfall: TVL → curve → category → if-launches → odds → implied</h3>
  <div class="wf"><span class="step">TVL ${fmtM(row.tvl_usd)}</span><span class="arr">→</span>
  <span class="step">curve 10<sup>${R.fit.a} + ${R.fit.b}·log<sub>10</sub>(TVL)</sup> = ${fmtM(Math.pow(10, R.fit.a + R.fit.b * log10(row.tvl_usd)))}</span><span class="arr">→</span>
  <span class="step">category ${row.category_effect_dex >= 0 ? '+' : ''}${fmt3(row.category_effect_dex)} dex (${cats[row.category ?? '(none)'] !== undefined ? 'fitted' : 'no comps, 0'})</span><span class="arr">→</span>
  <span class="step">if-launches <b>${fmtM(row.if_launches_usd)}</b></span><span class="arr">→</span>
  <span class="step">odds ${fmt3(row.odds)} (peers' record: ${row.odds_cell_n} in-cell, ${row.odds_window_n} in window)</span><span class="arr">→</span>
  <span class="step">implied <b>${fmtM(row.implied_value_usd)}</b></span></div>
  <p class="note">Bands: P25–P75 ${fmtM(row.band_lo_25)}–${fmtM(row.band_hi_25)} · P10–P90 ${fmtM(row.band_lo_10)}–${fmtM(row.band_hi_10)} (measured coverage ${Math.round(R.validation.band25_coverage * 1000) / 10}% / ${Math.round(R.validation.band10_coverage * 1000) / 10}%). Bootstrap rank range (200 refits): ${row.rank_lo}–${row.rank_hi}. Score S ${fmt2(row.score)} = 0.25·${fmt2(row.score_odds)} + 0.25·${fmt2(row.score_value)} + 0.20·${fmt2(row.score_upside)} + 0.10·${fmt2(row.score_confidence)} + 0.10·${fmt2(row.score_feasibility)} + 0.10·${fmt2(row.score_risk)}.</p>
  <div class="grid2"><div><h3>Nearest priced peers</h3>
  <table><thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">Mcap</th><th class="num">Multiple</th></tr></thead><tbody>
  ${peers.map(({ c }) => `<tr><td>${esc(c.name)}${c.category === row.category ? ' <span class="mut">(same category)</span>' : ''}</td><td class="num">${fmtM(c.tvl_usd)}</td><td class="num">${fmtM(c.mcap_usd)}</td><td class="num">${(c.mcap_usd / c.tvl_usd).toFixed(2)}×</td></tr>`).join('')}
  </tbody></table>
  <p class="note">The five traded comps nearest in log-TVL, same category first. The curve is fitted on all ${R.comps.length} comps; these are the closest ones to this row.</p></div>
  <div><h3>Sensitivity</h3>
  <table><thead><tr><th>Change</th><th class="num">Implied value</th></tr></thead><tbody>
  <tr><td>TVL × 0.5</td><td class="num">${fmtM(Math.pow(10, R.fit.a + R.fit.b * log10(row.tvl_usd * 0.5) + row.category_effect_dex) * row.odds)}</td></tr>
  <tr><td>TVL as is</td><td class="num">${fmtM(row.implied_value_usd)}</td></tr>
  <tr><td>TVL × 2</td><td class="num">${fmtM(Math.pow(10, R.fit.a + R.fit.b * log10(row.tvl_usd * 2) + row.category_effect_dex) * row.odds)}</td></tr>
  <tr><td>Age − 1 year (odds window moves)</td><td class="num">${fmtM(Math.pow(10, R.fit.a + R.fit.b * log10(row.tvl_usd) + row.category_effect_dex) * peerOdds(Math.max(0, (row.age_days ?? 365) - 365), row.category, R.peers, R.peers.reduce((s, q) => s + q.token, 0) / R.peers.length, row.slug).odds)}</td></tr>
  <tr><td>Age + 1 year (odds window moves)</td><td class="num">${fmtM(Math.pow(10, R.fit.a + R.fit.b * log10(row.tvl_usd) + row.category_effect_dex) * peerOdds((row.age_days ?? 365) + 365, row.category, R.peers, R.peers.reduce((s, q) => s + q.token, 0) / R.peers.length, row.slug).odds)}</td></tr>
  </tbody></table></div></div>
  <h3>Farm plan — ${e.verdict} · verdict at the $10,000 standard deposit, plan capital $${e.capital}</h3>
  <ol class="steps">${row.farm_steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
  <p class="note">Exit floor ${fmt$(e.exit_floor_usd)} (TVL × ${(1 + R.fit.p5_change_7d / 100).toFixed(4)}; the snapshot's 5th-percentile weekly move is ${R.fit.p5_change_7d}%). Dated exit ${e.exit_date}. Farming costs about ${fmt$(e.total_lo)}–${fmt$(e.total_hi)} in gas and opportunity cost over ${e.hold_days} days, with $${e.capital} of capital at risk. Any reward is uncertain and not guaranteed: the protocol may never issue a token, may issue one without rewarding farmers, or may apply eligibility rules this plan cannot know. If no reward arrives, the cost is ${fmt$(e.total_lo)}–${fmt$(e.total_hi)} and the time is about ${e.active_hours} hours.</p>
  <h3>Deposit-size sandbox — the same plan at a different deposit</h3>
  <div class="controls">${[1000, 5000, 10000, 25000].map((d) => `<button data-dep="${d}" class="${state.dep === d ? 'on' : ''}">$${d.toLocaleString()}</button>`).join('')}<span id="sandbox-out"></span></div>
  <h3>What-if — re-price this row live</h3>
  <div class="controls">
  <label>TVL × <b id="wi-tvl-v">${state.wi.tvl.toFixed(2)}</b><br><input id="wi-tvl" type="range" min="0.5" max="2" step="0.05" value="${state.wi.tvl}"></label>
  <label>Age <b id="wi-age-v">${state.wi.age >= 0 ? '+' : ''}${state.wi.age} days</b><br><input id="wi-age" type="range" min="-365" max="365" step="30" value="${state.wi.age}"></label>
  <label>Growth <b id="wi-growth-v">${state.wi.growth >= 0 ? '+' : ''}${state.wi.growth} pp</b><br><input id="wi-growth" type="range" min="-20" max="20" step="1" value="${state.wi.growth}"></label>
  <span id="wi-out"></span></div>
  <p class="note">TVL and age re-price through the fitted curve and the odds window. Growth is a sensitivity only, at the fitted coefficient ${R.fit.growth_coef} per 100 points — the growth term failed both held-out tests and is not in the published value.</p>
  <h3>Compare any three</h3>
  <div class="controls">${[0, 1, 2].map((i) => `<select data-cmp="${i}" aria-label="Compare protocol ${i + 1}">${R.rows.map((r) => `<option value="${esc(r.slug)}" ${r.slug === state.cmp[i] ? 'selected' : ''}>#${r.rank} ${esc(r.name)}</option>`).join('')}</select>`).join('')}</div>
  <div id="cmp-out"></div></div>`;
  renderSandbox(row);
  renderWhatIf(row, wi);
  renderCompare();
  document.querySelectorAll('[data-dep]').forEach((b) => b.addEventListener('click', () => { state.dep = +b.dataset.dep; renderDetail(); }));
  const bind = (id, key, fmt) => { const el = $(id); el.addEventListener('input', () => { state.wi[key] = +el.value; $(id + '-v').textContent = fmt(+el.value); renderWhatIf(row, recomputeWhatIf(row)); }); };
  bind('wi-tvl', 'tvl', (v) => v.toFixed(2));
  bind('wi-age', 'age', (v) => (v >= 0 ? '+' : '') + v + ' days');
  bind('wi-growth', 'growth', (v) => (v >= 0 ? '+' : '') + v + ' pp');
  document.querySelectorAll('[data-cmp]').forEach((s) => s.addEventListener('change', () => { state.cmp[+s.dataset.cmp] = s.value; renderCompare(); }));
}
function renderSandbox(row) {
  const s = sandbox(row, state.dep);
  $('sandbox-out').innerHTML = `At a $${state.dep.toLocaleString()} deposit: opportunity cost ${fmt$(s.opp)}, net at the base case ${fmt$(s.net)} (${fmt$(s.nph)} per active hour), break-even drop share ${s.be === null ? 'none' : (s.be * 100).toFixed(0) + '%'} — verdict <b>${s.verdict}</b>.`;
}
function renderWhatIf(row, wi) {
  $('wi-out').innerHTML = `Re-priced: if-launches ${fmtM(wi.ifL)}, odds ${fmt3(wi.odds)}, implied <b>${fmtM(wi.implied)}</b> (published ${fmtM(row.implied_value_usd)}).`;
}
function renderCompare() {
  const rows = state.cmp.map((s) => R.rows.find((r) => r.slug === s));
  const cell = (fn) => rows.map((r) => `<td class="num">${fn(r)}</td>`).join('');
  $('cmp-out').innerHTML = `<table><thead><tr><th></th>${rows.map((r) => `<th class="num">#${r.rank} ${esc(r.name)}</th>`).join('')}</tr></thead><tbody>
  <tr><td>Implied value</td>${cell((r) => fmtM(r.implied_value_usd))}</tr>
  <tr><td>If-launches</td>${cell((r) => fmtM(r.if_launches_usd))}</tr>
  <tr><td>Odds</td>${cell((r) => fmt3(r.odds))}</tr>
  <tr><td>P25–P75 band</td>${cell((r) => fmtM(r.band_lo_25) + '–' + fmtM(r.band_hi_25))}</tr>
  <tr><td>Rank range</td>${cell((r) => r.rank_lo + '–' + r.rank_hi)}</tr>
  <tr><td>Score S</td>${cell((r) => fmt2(r.score))}</tr>
  <tr><td>TVL</td>${cell((r) => fmtM(r.tvl_usd))}</tr>
  <tr><td>Farm verdict</td>${cell((r) => r.farm.verdict)}</tr>
  <tr><td>Net at base case</td>${cell((r) => fmt$(r.farm.net_lo) + ' to ' + fmt$(r.farm.net_hi))}</tr>
  </tbody></table>`;
}

// --- live tokens ---
function renderLive() {
  $('live').innerHTML = `<h2>Live tokens — the market's own values, kept separate</h2>
  <p class="note">These ${R.live_size} protocols already record a token, so the board shows their market cap, never a model value. The full live-token set is ${R.accounting.live_token} protocols; the 24 largest by market cap are shown.</p>
  <table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Multiple</th><th class="num">7-day</th></tr></thead><tbody>
  ${R.live.map((r) => `<tr><td><b>${esc(r.name)}</b><br><span class="mut">${esc(r.slug)}</span></td><td>${esc(r.category ?? '—')}</td><td class="num">${fmtM(r.tvl_usd)}</td><td class="num">${r.mcap_usd === null ? '—' : fmtM(r.mcap_usd)}</td><td class="num">${r.mcap_usd === null ? '—' : (r.mcap_usd / r.tvl_usd).toFixed(2) + '×'}</td><td class="num">${r.change_7d === null ? '—' : r.change_7d.toFixed(1) + '%'}</td></tr>`).join('')}
  </tbody></table>`;
}

// --- integrity ---
function renderIntegrity(refit) {
  const ok = refit.match === refit.total && refit.checksum === refit.stored;
  $('integrity').innerHTML = `<h2>Integrity</h2>
  <p class="foot">Table = board.json: ${R.board_size} rows, ranks 1–${R.board_size}, implied value non-increasing with rank, every watchlist slug present, 9 farm steps per row. Checksum <code>${R.checksum}</code> over slug:implied-value pairs. Browser refit: the page recomputed the size curve (a=${fmt3(refit.a)}, b=${fmt3(refit.b)}), the category effects and every row's odds from the stored comps and peers — <b class="${ok ? 'good' : 'bad'}">${refit.match}/${refit.total} rows match</b>, checksum <code>${refit.checksum}</code> ${refit.checksum === refit.stored ? 'matches' : 'DOES NOT MATCH'} the stored checksum. Model ${R.model_version} · snapshot ${R.as_of} · dossier built from this page's source and screenshots.</p>`;
}

// --- init ---
function init() {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('row')) state.sel = hash.get('row');
  if (hash.get('cat')) state.cat = hash.get('cat');
  if (hash.get('verdict')) state.verdict = hash.get('verdict');
  if (hash.get('sort')) state.sort = hash.get('sort');
  if (hash.get('q')) state.q = hash.get('q');
  if (hash.get('wl')) state.wl = true;
  renderMeta(); renderKpis(); renderAccounting(); renderTerms(); renderOdds();
  renderControls(); renderBoard(); renderDetail(); renderLive();
  const refit = browserRefit();
  renderIntegrity(refit);
  $('board').removeAttribute('aria-busy');
}
init();
