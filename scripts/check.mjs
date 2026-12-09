// radar-3 local gate pre-checks P-01..P-14 (model-architecture.md section 7).
// Usage: node scripts/check.mjs [outDir] [snapshotPath]
// Exits 0 when every check passes, 1 otherwise. Read-only except P-12, which
// runs main.ts twice into temp dirs and deletes them.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from '../vendor/makefun-board.ts';

const outDir = process.argv[2] ?? 'out';
const snapPath = process.argv[3] ?? '/home/hatch/workspace/makefun/fresh-kit-20261207/token-radar-01-kit/input/snapshot.json';
const repo = new URL('..', import.meta.url).pathname;
const results = [];
const check = (id, name, ok, detail = '') => {
  results.push({ id, name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

const snap = JSON.parse(readFileSync(snapPath, 'utf8'));
const snapSlugs = new Set(snap.protocols.map((p) => p.slug));
const boardRaw = readFileSync(join(outDir, 'board.json'));
const board = JSON.parse(boardRaw.toString('utf8'));
const rows = board.rows;
const dataJs = readFileSync(join(outDir, 'data.js'), 'utf8');
const radar = JSON.parse(dataJs.slice('window.RADAR='.length).trim().replace(/;\s*$/, ''));
const dossier = readFileSync(join(outDir, 'dossier.json'));

// P-01 board shape
check('P-01', 'board shape', Array.isArray(rows) && rows.length >= 100 && rows.length <= 4000 && boardRaw.length <= 8 * 1024 * 1024, `${rows.length} rows, ${(boardRaw.length / 1024).toFixed(0)} KiB`);
// P-02 coverage
const counts = new Map();
for (const r of rows) counts.set(r.slug, (counts.get(r.slug) ?? 0) + 1);
const missing = snap.watchlist.filter((s) => counts.get(s) !== 1);
check('P-02', 'watchlist coverage', missing.length === 0, missing.length ? `bad: ${missing.slice(0, 5).join(', ')}` : '40/40 exactly once');
// P-03 ranks
const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
check('P-03', 'ranks 1..N', ranks.every((v, i) => v === i + 1), `${rows.length} rows`);
// P-04 sorted by value
let sorted = true;
let allEqual = rows.length >= 2;
for (let i = 1; i < rows.length; i++) {
  if (rows[i].implied_value_usd > rows[i - 1].implied_value_usd) sorted = false;
  if (rows[i].implied_value_usd !== rows[0].implied_value_usd) allEqual = false;
  if (!Number.isSafeInteger(rows[i].implied_value_usd) || rows[i].implied_value_usd <= 0 || rows[i].implied_value_usd > 1e14) sorted = false;
}
check('P-04', 'sorted by value', sorted && !allEqual, `top $${rows[0].implied_value_usd.toLocaleString()}, bottom $${rows[rows.length - 1].implied_value_usd.toLocaleString()}`);
// P-05 farm steps
let stepsOk = true;
let stepsBad = '';
for (const r of rows) {
  if (r.farm_steps.length < 3 || r.farm_steps.length > 12) { stepsOk = false; stepsBad = `${r.slug}: ${r.farm_steps.length} steps`; break; }
  for (const s of r.farm_steps) {
    const t = s.trim();
    if (t.length < 20 || t.length > 600) { stepsOk = false; stepsBad = `${r.slug}: step ${t.length} chars`; break; }
  }
  if (!stepsOk) break;
}
check('P-05', 'farm steps', stepsOk, stepsBad || `${rows.length} rows x ${rows[0].farm_steps.length} steps, all 20-600 chars`);
// P-06 slugs
let slugsOk = true;
for (const r of rows) {
  if (!snapSlugs.has(r.slug) || /\s/.test(r.slug) || r.slug.length < 1 || r.slug.length > 128 || typeof r.name !== 'string' || r.name.length === 0) { slugsOk = false; break; }
}
check('P-06', 'slugs', slugsOk && new Set(rows.map((r) => r.slug)).size === rows.length, 'all in snapshot, unique, no whitespace');
// P-07 separation
const bySlug = new Map(snap.protocols.map((p) => [p.slug, p]));
const isPre = (p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const boardPre = rows.every((r) => isPre(bySlug.get(r.slug)));
const livePre = radar.live.every((r) => !isPre(bySlug.get(r.slug)));
check('P-07', 'separation', boardPre && livePre, `board all pre-token: ${boardPre}; live all token-bearing: ${livePre}`);
// P-08 dashboard files
const dashDir = join(outDir, 'dashboard');
const dashFiles = readdirSync(dashDir).filter((f) => statSync(join(dashDir, f)).isFile());
const hasHtml = dashFiles.includes('index.html');
const hasCss = dashFiles.some((f) => f.endsWith('.css'));
const hasJs = dashFiles.some((f) => f.endsWith('.js'));
const nameOk = dashFiles.every((f) => /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(f));
const dashBytes = dashFiles.reduce((s, f) => s + statSync(join(dashDir, f)).size, 0);
let urlOk = true;
for (const f of dashFiles) {
  const txt = readFileSync(join(dashDir, f), 'utf8');
  if (txt.includes('http://') || txt.includes('https://')) { urlOk = false; break; }
}
check('P-08', 'dashboard files', hasHtml && hasCss && hasJs && dashFiles.length <= 400 && dashBytes <= 4 * 1024 * 1024 && nameOk && urlOk, `${dashFiles.length} files, ${dashBytes} bytes, no http(s) anywhere`);
// P-09 dashboard source size (as buildDossier measures it)
const dossierObj = JSON.parse(dossier.toString('utf8'));
check('P-09', 'dashboard source size', dossierObj.text.length <= 65536, `dossier text ${dossierObj.text.length} bytes`);
// P-10 screenshots
const shotDir = join(outDir, 'screenshots');
const shots = readdirSync(shotDir).filter((f) => statSync(join(shotDir, f)).isFile()).sort();
function pngSize(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), kind: 'PNG' };
  if (buf[0] === 0xff && buf[1] === 0xd8) return { w: -1, h: -1, kind: 'JPEG' };
  return null;
}
let shotsOk = shots.length >= 3 && shots.length <= 4;
let shotDetail = '';
for (const f of shots) {
  const buf = readFileSync(join(shotDir, f));
  const dim = pngSize(buf);
  if (!dim || buf.length > 524288) { shotsOk = false; shotDetail = `${f}: bad format or size`; break; }
  if (dim.kind === 'PNG' && (Math.max(dim.w, dim.h) > 1440 || Math.min(dim.w, dim.h) < 800)) { shotsOk = false; shotDetail = `${f}: ${dim.w}x${dim.h}`; break; }
  shotDetail += `${f} ${dim.kind} ${dim.w}x${dim.h} ${(buf.length / 1024).toFixed(0)}KiB; `;
}
check('P-10', 'screenshots', shotsOk && shots[0] === '01-board.png', shotDetail.trim());
// P-11 dossier byte-for-byte
const rebuilt = Buffer.from(buildDossier(outDir, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } })).toString('utf8');
check('P-11', 'dossier matches', rebuilt === dossier.toString('utf8') && dossier.length <= 1572864, `${dossier.length} bytes`);
// P-12 determinism
let detOk = false;
try {
  const tmp1 = join(repo, '.check-tmp1');
  const tmp2 = join(repo, '.check-tmp2');
  rmSync(tmp1, { recursive: true, force: true });
  rmSync(tmp2, { recursive: true, force: true });
  execFileSync('node', ['main.ts', '--input', snapPath], { cwd: repo, env: { ...process.env, MAKEFUN_OUTPUT_DIR: tmp1 }, stdio: 'pipe' });
  execFileSync('node', ['main.ts', '--input', snapPath], { cwd: repo, env: { ...process.env, MAKEFUN_OUTPUT_DIR: tmp2 }, stdio: 'pipe' });
  const hash = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
  detOk = ['board.json', 'data.js', 'dossier.json'].every((f) => hash(join(tmp1, f)) === hash(join(tmp2, f)));
  rmSync(tmp1, { recursive: true, force: true });
  rmSync(tmp2, { recursive: true, force: true });
} catch (e) { detOk = false; }
check('P-12', 'determinism', detOk, 'two runs byte-identical on board.json, data.js, dossier.json');
// P-13 leakage: scoring functions must not read a row's own token indicators;
// farm plans must not mention them at all.
const modelSrc = readFileSync(join(repo, 'lib/model.ts'), 'utf8');
const farmSrc = readFileSync(join(repo, 'lib/farm.ts'), 'utf8');
const appSrc = readFileSync(join(repo, 'dashboard/app.js'), 'utf8');
function fnBody(src, name) {
  const at = src.indexOf(`function ${name}(`);
  if (at < 0) return '';
  let depth = 0;
  let i = src.indexOf('{', at);
  const start = i;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  return '';
}
const scoringFns = ['scoreOne', 'peerOdds', 'huberFit', 'fitCurve', 'categoryEffects', 'scoreComponents'];
let leak = [];
for (const fn of scoringFns) {
  const body = fnBody(modelSrc, fn);
  if (/mcap_usd|gecko_id|symbol/.test(body)) leak.push(`${fn} reads a token indicator`);
}
if (/mcap_usd|gecko_id|symbol|watchlist/.test(farmSrc)) leak.push('farm.ts mentions a token indicator or the watchlist');
// the value must recompute from the stored fit alone (no per-row mcap): spot-check all rows
// (stored odds/category effects are rounded to 4 decimals, so allow 0.5% relative error)
let recomputeOk = true;
let recomputeWorst = 0;
for (const r of radar.rows) {
  const ifL = Math.pow(10, radar.fit.a + radar.fit.b * Math.log10(r.tvl_usd) + r.category_effect_dex);
  const implied = Math.max(1, Math.round(ifL * r.odds));
  const rel = Math.abs(implied - r.implied_value_usd) / r.implied_value_usd;
  recomputeWorst = Math.max(recomputeWorst, rel);
  if (rel > 0.005) { recomputeOk = false; break; }
}
if (!recomputeOk) leak.push('implied value does not recompute from TVL/category/odds alone');
check('P-13', 'leakage', leak.length === 0, leak.length ? leak.join('; ') : `scoring reads TVL/age/category only; farm plans never mention token indicators; recompute worst rel err ${(recomputeWorst * 100).toFixed(3)}%`);
// P-14 no secrets
const secretRe = /(api[_-]?key|apikey|secret|password|passwd|bearer|XINGCHIAPI|-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY|sk-[A-Za-z0-9]{16,}|apipi)/i;
let secretHit = '';
// Scan only what the submission can contain. Gitignored files are skipped
// (BUILD-LOG.md is a build note, never submitted — its record of the kit
// check name "committed_secret" used to trip this gate), and this checker
// itself is skipped: it lists the forbidden words as detection patterns,
// so it would always match itself. The kit CLI's committed_secret check
// examines the same submitted content.
const gitignore = new Set(
  readFileSync(join(repo, '.gitignore'), 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.replace(/\/$/, '')),
);
const selfFile = new URL(import.meta.url).pathname;
const walk = (dir) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    const rel = p.slice(repo.length);
    if (f === '.git' || f.startsWith('.check-tmp')) continue;
    if (gitignore.has(f) || gitignore.has(rel)) continue;
    if (p === selfFile) continue;
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (/\.(ts|js|html|css|md|json|txt)$/.test(f)) {
      const txt = readFileSync(p, 'utf8');
      if (secretRe.test(txt)) { secretHit = p; return; }
    }
  }
};
walk(repo);
check('P-14', 'no secrets', secretHit === '', secretHit || 'no credential-like strings in the repo');

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} pre-checks PASS${failed.length ? ` — FAILED: ${failed.map((f) => f.id).join(', ')}` : ''}`);
process.exit(failed.length ? 1 : 0);
