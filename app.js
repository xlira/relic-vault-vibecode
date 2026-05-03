const SUBSTAT_LABELS = {
  'HP':'HP','HP_':'HP %','ATK':'ATK','ATK_':'ATK %','DEF':'DEF','DEF_':'DEF %',
  'SPD':'Velocidade','CRIT Rate_':'CRIT Rate','CRIT DMG_':'CRIT DMG',
  'Break Effect_':'Break Effect','Effect Hit Rate_':'Effect Hit Rate','Effect RES_':'Effect RES'
};
const SUBSTAT_COLORS = {
  'CRIT Rate_':'#E05A5A','CRIT DMG_':'#E0875A','ATK_':'#BA7517','ATK':'#BA7517',
  'SPD':'#7F77DD','HP':'#1D9E75','HP_':'#1D9E75','DEF':'#5A8FE0','DEF_':'#5A8FE0',
  'Break Effect_':'#C45AE0','Effect Hit Rate_':'#5AB8E0','Effect RES_':'#5AE09E'
};
const SLOT_ICONS = { Head:'👑', Hands:'🤲', Body:'🛡', Feet:'👟', 'Link Rope':'🔗', 'Planar Sphere':'🌐' };
const STORAGE_KEY = 'hsr-relics-v1';
const PAGE_SIZE = 24;

let allRelics = [], allSetNames = [];
let selectedAttrs = [], rankSlot = '', selectedSets = [];
let rankedResults = [], rankPage = 1;
let browserFiltered = [], browserPage = 1;
let mergeMode = 'merge', pendingMerge = null;
let dropdownFocusIdx = -1, dropdownCloseTimer = null;

// ===== TABS =====
function switchTab(name) {
  const names = ['import','ranker','browser','stats','export'];
  document.querySelectorAll('.tab').forEach((t,i) => t.classList.toggle('active', names[i] === name));
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.getElementById('panel-' + name).classList.add('active');
  if (name === 'ranker') buildAttrPills();
  if (name === 'browser') { populateBrowserFilters(); applyBrowserFilters(); }
  if (name === 'stats') renderStats();
  if (name === 'export') renderExportPreview();
}

// ===== FILE HANDLING =====
function handleFile(e) { const f = e.target.files[0]; if (f) readFile(f, 'game'); }

function readFile(file, mode) {
  const bar = document.getElementById('progressBar'), fill = document.getElementById('progressFill');
  bar.style.display = 'block'; fill.style.width = '10%';
  const rdr = new FileReader();
  rdr.onprogress = ev => { if (ev.lengthComputable) fill.style.width = Math.round(ev.loaded / ev.total * 60) + '%'; };
  rdr.onload = ev => {
    fill.style.width = '80%';
    try {
      const data = JSON.parse(ev.target.result);
      fill.style.width = '100%';
      if (mode === 'game') processGameFile(data, file.name);
      else processMergeFile(data, file.name);
      setTimeout(() => { bar.style.display = 'none'; fill.style.width = '0%'; }, 500);
    } catch { bar.style.display = 'none'; showToast('JSON inválido.', 'err'); }
  };
  rdr.readAsText(file);
}

function processGameFile(data, fname) {
  let relics = [];
  if (data.relics && Array.isArray(data.relics)) relics = data.relics.map(normalizeRelic);
  else if (data.records && Array.isArray(data.records)) relics = data.records;
  else { showToast('Formato não reconhecido.', 'err'); return; }
  allRelics = relics;
  allSetNames = [...new Set(relics.map(r => r.name))].sort();
  persist();
  document.getElementById('importStatus').innerHTML = `<div style="background:rgba(29,158,117,0.08);border:0.5px solid rgba(29,158,117,0.3);border-radius:10px;padding:0.75rem;font-size:0.75rem;color:#1D9E75;">
    ✓ <strong>${relics.length}</strong> relíquias · <strong>${allSetNames.length}</strong> conjuntos carregados de <em>${escHtml(fname)}</em></div>`;
  document.getElementById('savedCard').style.display = 'block';
  renderSavedInfo();
  showToast(`${relics.length} relíquias carregadas!`, 'ok');
}

function normalizeRelic(r) {
  return {
    _uid: r._uid || String(Date.now() + Math.random()),
    name: r.name || '?', set_id: r.set_id || '', slot: r.slot || '',
    rarity: r.rarity || 5, level: r.level || 0, mainstat: r.mainstat || '',
    substats: (r.substats || []).map(s => ({
      key: s.key, label: SUBSTAT_LABELS[s.key] || s.key,
      value: s.value, count: s.count || 1, step: s.step || 0
    })),
    location: r.location || '', lock: r.lock || false, discard: r.discard || false
  };
}

function renderSavedInfo() {
  document.getElementById('savedInfo').innerHTML = `<div class="stat-grid">
    <div class="stat-cell"><span class="stat-num">${allRelics.length}</span><span class="stat-key">relíquias</span></div>
    <div class="stat-cell"><span class="stat-num">${allSetNames.length}</span><span class="stat-key">conjuntos</span></div>
    <div class="stat-cell"><span class="stat-num">${allRelics.filter(r => r.rarity === 5).length}</span><span class="stat-key">5★</span></div>
    <div class="stat-cell"><span class="stat-num">${allRelics.filter(r => r.level === 15).length}</span><span class="stat-key">nível 15</span></div>
  </div>`;
}

// ===== RANKER – ATTRS =====
function buildAttrPills() {
  const c = document.getElementById('attrPills'); c.innerHTML = '';
  Object.entries(SUBSTAT_LABELS).forEach(([key, label]) => {
    const p = document.createElement('div');
    p.className = 'attr-pill' + (selectedAttrs.includes(key) ? ' selected' : '');
    p.textContent = label; p.onclick = () => toggleAttr(key, p);
    c.appendChild(p);
  });
  renderSelectedList(); updateRankBtn();
}

function toggleAttr(key, pill) {
  if (selectedAttrs.includes(key)) { selectedAttrs = selectedAttrs.filter(k => k !== key); pill.classList.remove('selected'); }
  else { selectedAttrs.push(key); pill.classList.add('selected'); }
  renderSelectedList(); updateRankBtn();
}

function renderSelectedList() {
  const el = document.getElementById('selectedAttrsList');
  document.getElementById('selCount').textContent = `(${selectedAttrs.length})`;
  if (!selectedAttrs.length) { el.innerHTML = '<div class="no-attrs">nenhum selecionado</div>'; return; }
  el.innerHTML = '';
  selectedAttrs.forEach(key => {
    const row = document.createElement('div'); row.className = 'sel-attr-row';
    row.innerHTML = `<span class="sel-attr-name">${SUBSTAT_LABELS[key] || key}</span>
      <button class="sel-attr-remove" onclick="removeAttr('${key}')">✕</button>`;
    el.appendChild(row);
  });
}

function removeAttr(key) { selectedAttrs = selectedAttrs.filter(k => k !== key); buildAttrPills(); }

// ===== RANKER – SET SEARCH =====
function onSetSearch() { openSetDropdown(); }

function openSetDropdown() {
  const q = document.getElementById('setSearchInput').value.trim().toLowerCase();
  const dd = document.getElementById('setDropdown');
  const matches = allSetNames.filter(n => n.toLowerCase().includes(q) && !selectedSets.includes(n));
  if (!matches.length) { dd.classList.remove('open'); return; }
  dd.innerHTML = ''; dropdownFocusIdx = -1;
  matches.slice(0, 12).forEach(name => {
    const opt = document.createElement('div'); opt.className = 'set-option';
    if (q) {
      const idx = name.toLowerCase().indexOf(q);
      opt.innerHTML = escHtml(name.slice(0, idx)) + '<mark>' + escHtml(name.slice(idx, idx + q.length)) + '</mark>' + escHtml(name.slice(idx + q.length));
    } else { opt.textContent = name; }
    opt.onmousedown = e => { e.preventDefault(); addSet(name); };
    dd.appendChild(opt);
  });
  dd.classList.add('open');
}

function onSetKey(e) {
  const dd = document.getElementById('setDropdown');
  const opts = dd.querySelectorAll('.set-option');
  if (!dd.classList.contains('open') || !opts.length) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); dropdownFocusIdx = Math.min(dropdownFocusIdx + 1, opts.length - 1); highlightOpt(opts); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); dropdownFocusIdx = Math.max(dropdownFocusIdx - 1, 0); highlightOpt(opts); }
  else if (e.key === 'Enter') { e.preventDefault(); if (dropdownFocusIdx >= 0 && opts[dropdownFocusIdx]) opts[dropdownFocusIdx].onmousedown(e); }
  else if (e.key === 'Escape') { dd.classList.remove('open'); }
}

function highlightOpt(opts) {
  opts.forEach((o, i) => o.classList.toggle('focused', i === dropdownFocusIdx));
  if (dropdownFocusIdx >= 0) opts[dropdownFocusIdx].scrollIntoView({ block: 'nearest' });
}

function scheduleCloseDropdown() {
  dropdownCloseTimer = setTimeout(() => document.getElementById('setDropdown').classList.remove('open'), 200);
}

function addSet(name) {
  if (!selectedSets.includes(name)) selectedSets.push(name);
  document.getElementById('setSearchInput').value = '';
  document.getElementById('setDropdown').classList.remove('open');
  renderSelectedSets(); updateRankBtn();
}

function removeSet(name) {
  selectedSets = selectedSets.filter(s => s !== name);
  renderSelectedSets(); updateRankBtn();
}

function renderSelectedSets() {
  const el = document.getElementById('selectedSetsList');
  el.innerHTML = '';
  if (!selectedSets.length) {
    el.innerHTML = '<span class="no-sets">todos os conjuntos</span>'; return;
  }
  selectedSets.forEach(name => {
    const tag = document.createElement('div'); tag.className = 'set-tag';
    tag.innerHTML = `<span>${escHtml(name)}</span><button onclick="removeSet('${name.replace(/'/g, "\\'")}')">✕</button>`;
    el.appendChild(tag);
  });
}

function toggleSlot(btn) {
  document.querySelectorAll('.slot-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active'); rankSlot = btn.dataset.slot;
}

function updateRankBtn() {
  document.getElementById('rankBtn').disabled = selectedAttrs.length === 0 || !allRelics.length;
}

function clearRanker() {
  selectedAttrs = []; selectedSets = []; rankSlot = '';
  buildAttrPills(); renderSelectedSets();
  document.querySelectorAll('.slot-btn').forEach(b => b.classList.remove('active'));
  document.querySelector('.slot-btn[data-slot=""]').classList.add('active');
  document.getElementById('rankResults').innerHTML = '<div class="empty-state">← Selecione substats e clique em Gerar Ranque</div>';
  document.getElementById('rankPagination').innerHTML = '';
  rankedResults = [];
}

// ===== SCORING =====
function scoreRelic(relic, wantedKeys) {
  let total = 0; const breakdown = [];
  relic.substats.forEach(s => {
    if (!wantedKeys.includes(s.key)) return;
    const base = 1, upgrades = Math.max(0, (s.count || 1) - 1), steps = Math.max(0, s.step || 0);
    const weight = base + upgrades + steps;
    total += weight;
    breakdown.push({ key: s.key, label: s.label, value: s.value, weight, upgrades, steps });
  });
  return { score: total, breakdown };
}

function getRankLabel(score, maxScore) {
  const r = maxScore > 0 ? score / maxScore : 0;
  if (r >= 0.85) return 'S'; if (r >= 0.65) return 'A';
  if (r >= 0.45) return 'B'; if (r >= 0.25) return 'C'; return 'D';
}

function runRank() {
  if (!selectedAttrs.length || !allRelics.length) return;
  let pool = allRelics;
  if (rankSlot) pool = pool.filter(r => r.slot === rankSlot);
  if (selectedSets.length) pool = pool.filter(r => selectedSets.includes(r.name));
  const scored = pool
    .map(r => { const { score, breakdown } = scoreRelic(r, selectedAttrs); return { ...r, _score: score, _breakdown: breakdown }; })
    .filter(r => r._score > 0).sort((a, b) => b._score - a._score);
  const maxScore = scored.length ? scored[0]._score : 1;
  rankedResults = scored.map(r => ({ ...r, _rank: getRankLabel(r._score, maxScore), _maxScore: maxScore }));
  rankPage = 1; renderRankPage();
  showToast(`${rankedResults.length} relíquias ranqueadas!`, 'ok');
}

function renderRankPage() {
  const container = document.getElementById('rankResults');
  if (!rankedResults.length) {
    container.innerHTML = '<div class="empty-state">Nenhuma relíquia encontrada com esses filtros.</div>';
    document.getElementById('rankPagination').innerHTML = ''; return;
  }
  const start = (rankPage - 1) * PAGE_SIZE, page = rankedResults.slice(start, start + PAGE_SIZE);
  const maxScore = rankedResults[0]._score;
  const attrTags = selectedAttrs.map(k => `<span class="rsummary-tag attr">${SUBSTAT_LABELS[k]}</span>`).join('');
  const setTags = selectedSets.map(s => `<span class="rsummary-tag set">📦 ${escHtml(s)}</span>`).join('');
  const slotTag = rankSlot ? `<span class="rsummary-tag attr">${SLOT_ICONS[rankSlot] || ''} ${rankSlot}</span>` : '';
  container.innerHTML = `<div class="rank-header"><div>
    <span class="rank-total">${rankedResults.length} relíquias ranqueadas</span>
    <div class="rank-summary-tags">${attrTags}${setTags}${slotTag}</div>
  </div></div><div class="ranked-grid" id="rankedGrid"></div>`;
  const grid = document.getElementById('rankedGrid');
  const rankColors = { S:'#D4A017', A:'#7F77DD', B:'#1D9E75', C:'#BA7517', D:'var(--color-text-tertiary)' };
  const rankClass = { S:'rank-s', A:'rank-a', B:'rank-b', C:'rank-c', D:'rank-d' };
  page.forEach(r => {
    const card = document.createElement('div'); card.className = `relic-card r${r.rarity}`;
    const bdMap = {}; r._breakdown.forEach(b => { bdMap[b.key] = b; });
    const subsHtml = r.substats.map(s => {
      const isW = selectedAttrs.includes(s.key), bd = bdMap[s.key];
      const color = SUBSTAT_COLORS[s.key] || 'var(--color-text-primary)';
      const val = s.key.endsWith('_') ? s.value.toFixed(1) + '%' : (Number.isInteger(s.value) ? s.value : s.value.toFixed(1));
      return `<div class="sub-row${isW ? ' highlighted' : ''}">
        <span class="sub-key${isW ? ' hl' : ''}">${escHtml(s.label || s.key)}</span>
        <span style="display:flex;align-items:center;">
          <span class="sub-val" style="color:${isW ? color : 'var(--color-text-secondary)'}">${val}</span>
          ${s.count > 1 ? `<span class="sub-cnt">(+${s.count - 1})</span>` : ''}
          ${isW && bd ? `<span class="sub-weight">w${bd.weight}</span>` : ''}
        </span></div>`;
    }).join('');
    const pct = Math.round((r._score / maxScore) * 100);
    card.innerHTML = `<div class="rank-badge ${rankClass[r._rank]}">${r._rank}</div>
      <div class="relic-header"><div>
        <div class="relic-name">${SLOT_ICONS[r.slot] || '✦'} ${escHtml(r.name)}</div>
        <div class="relic-slot-badge">${r.slot}</div>
      </div></div>
      <div class="relic-main">★ ${escHtml(r.mainstat)}</div>
      <div class="score-bar-bg"><div class="score-bar-fill" style="width:${pct}%;background:${rankColors[r._rank]};"></div></div>
      <div class="relic-subs">${subsHtml}</div>
      <div class="relic-footer">
        <span class="relic-lvl">Nv.${r.level} · ${r.rarity}★${r.lock ? ' 🔒' : ''}</span>
        <span class="score-total">Score ${r._score}</span>
      </div>`;
    grid.appendChild(card);
  });
  renderRankPagination();
}

function renderRankPagination() {
  const total = Math.ceil(rankedResults.length / PAGE_SIZE), pg = document.getElementById('rankPagination');
  if (total <= 1) { pg.innerHTML = ''; return; }
  pg.innerHTML = `<button class="pg-btn" onclick="goRankPage(${rankPage - 1})" ${rankPage <= 1 ? 'disabled' : ''}>‹ anterior</button>
    <span class="pg-info">${rankPage} / ${total}</span>
    <button class="pg-btn" onclick="goRankPage(${rankPage + 1})" ${rankPage >= total ? 'disabled' : ''}>próxima ›</button>`;
}

function goRankPage(p) {
  const t = Math.ceil(rankedResults.length / PAGE_SIZE);
  if (p < 1 || p > t) return; rankPage = p; renderRankPage();
  document.getElementById('panel-ranker').scrollIntoView({ behavior: 'smooth' });
}

// ===== BROWSER =====
function populateBrowserFilters() {
  const subSel = document.getElementById('bFilterSub'); const sCur = subSel.value;
  subSel.innerHTML = '<option value="">qualquer substat</option>';
  [...new Set(allRelics.flatMap(r => r.substats.map(s => s.key)))].sort().forEach(k => {
    const o = document.createElement('option'); o.value = k; o.textContent = SUBSTAT_LABELS[k] || k;
    if (k === sCur) o.selected = true; subSel.appendChild(o);
  });
  const setSel = document.getElementById('bFilterSet'); const setCur = setSel.value;
  setSel.innerHTML = '<option value="">todos os conjuntos</option>';
  allSetNames.forEach(n => {
    const o = document.createElement('option'); o.value = n; o.textContent = n;
    if (n === setCur) o.selected = true; setSel.appendChild(o);
  });
}

function applyBrowserFilters() {
  const q = document.getElementById('searchInput').value.toLowerCase();
  const slot = document.getElementById('bFilterSlot').value;
  const rar = document.getElementById('bFilterRarity').value;
  const sub = document.getElementById('bFilterSub').value;
  const set = document.getElementById('bFilterSet').value;
  browserFiltered = allRelics.filter(r => {
    if (q && !r.name.toLowerCase().includes(q)) return false;
    if (slot && r.slot !== slot) return false;
    if (rar && r.rarity !== parseInt(rar)) return false;
    if (sub && !r.substats.some(s => s.key === sub)) return false;
    if (set && r.name !== set) return false;
    return true;
  });
  document.getElementById('bFilterCount').textContent = `${browserFiltered.length} relíquias`;
  browserPage = 1; renderBrowserPage();
}

function renderBrowserPage() {
  const grid = document.getElementById('browserGrid');
  if (!browserFiltered.length) {
    grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">nenhuma relíquia encontrada</div>';
    document.getElementById('browserPagination').innerHTML = ''; return;
  }
  const start = (browserPage - 1) * PAGE_SIZE, page = browserFiltered.slice(start, start + PAGE_SIZE);
  grid.innerHTML = '';
  page.forEach(r => {
    const card = document.createElement('div'); card.className = `relic-card r${r.rarity}`;
    const subsHtml = r.substats.map(s => {
      const color = SUBSTAT_COLORS[s.key] || 'var(--color-text-primary)';
      const val = s.key.endsWith('_') ? s.value.toFixed(1) + '%' : (Number.isInteger(s.value) ? s.value : s.value.toFixed(1));
      return `<div class="sub-row"><span class="sub-key">${escHtml(s.label || s.key)}</span>
        <span class="sub-val" style="color:${color}">${val}${s.count > 1 ? `<span class="sub-cnt"> (+${s.count - 1})</span>` : ''}</span></div>`;
    }).join('');
    card.innerHTML = `<div class="relic-header"><div>
      <div class="relic-name">${SLOT_ICONS[r.slot] || '✦'} ${escHtml(r.name)}</div>
      <div class="relic-slot-badge">${r.slot}</div>
    </div></div>
    <div class="relic-main">★ ${escHtml(r.mainstat)}</div>
    <div class="relic-subs">${subsHtml}</div>
    <div class="relic-footer"><span class="relic-lvl">Nv.${r.level} · ${r.rarity}★${r.lock ? ' 🔒' : ''}</span></div>`;
    grid.appendChild(card);
  });
  renderBrowserPagination();
}

function renderBrowserPagination() {
  const total = Math.ceil(browserFiltered.length / PAGE_SIZE), pg = document.getElementById('browserPagination');
  if (total <= 1) { pg.innerHTML = ''; return; }
  pg.innerHTML = `<button class="pg-btn" onclick="goBrowserPage(${browserPage - 1})" ${browserPage <= 1 ? 'disabled' : ''}>‹ anterior</button>
    <span class="pg-info">${browserPage} / ${total}</span>
    <button class="pg-btn" onclick="goBrowserPage(${browserPage + 1})" ${browserPage >= total ? 'disabled' : ''}>próxima ›</button>`;
}

function goBrowserPage(p) {
  const t = Math.ceil(browserFiltered.length / PAGE_SIZE);
  if (p < 1 || p > t) return; browserPage = p; renderBrowserPage();
}

// ===== STATS =====
function renderStats() {
  if (!allRelics.length) return;
  animNum('s-total', allRelics.length); animNum('s-sets', allSetNames.length);
  animNum('s-maxlvl', Math.max(...allRelics.map(r => r.level)));
  animNum('s-r5', allRelics.filter(r => r.rarity === 5).length);
  const subCount = {}; allRelics.forEach(r => r.substats.forEach(s => { subCount[s.key] = (subCount[s.key] || 0) + 1; }));
  renderFreqList('subFreqList', subCount, SUBSTAT_LABELS, SUBSTAT_COLORS);
  const slotCount = {}; allRelics.forEach(r => { slotCount[r.slot] = (slotCount[r.slot] || 0) + 1; });
  renderFreqList('slotFreqList', slotCount, Object.fromEntries(Object.keys(slotCount).map(k => [k, k])), {});
  const setCount = {}; allRelics.forEach(r => { setCount[r.name] = (setCount[r.name] || 0) + 1; });
  const ts = document.getElementById('topSets'); ts.innerHTML = '';
  Object.entries(setCount).sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([n, c]) => {
    const row = document.createElement('div'); row.className = 'set-row';
    row.innerHTML = `<span class="set-name">${escHtml(n)}</span><span class="set-count">${c}x</span>`;
    ts.appendChild(row);
  });
  const mainCount = {}; allRelics.forEach(r => { mainCount[r.mainstat] = (mainCount[r.mainstat] || 0) + 1; });
  renderFreqList('mainstatFreq', mainCount, Object.fromEntries(Object.keys(mainCount).map(k => [k, k])), {});
}

function renderFreqList(id, obj, labels, colors) {
  const el = document.getElementById(id), sorted = Object.entries(obj).sort((a, b) => b[1] - a[1]);
  const maxV = sorted[0]?.[1] || 1; el.innerHTML = '';
  sorted.forEach(([k, v]) => {
    const row = document.createElement('div'); row.className = 'freq-row';
    row.innerHTML = `<span class="freq-name">${escHtml(labels[k] || k)}</span>
      <div class="freq-bar-bg"><div class="freq-bar-fill" style="width:${Math.round(v / maxV * 100)}%;background:${colors[k] || '#7F77DD'};"></div></div>
      <span class="freq-count">${v}</span>`;
    el.appendChild(row);
  });
}

function animNum(id, val) {
  const el = document.getElementById(id); if (!el) return;
  el.textContent = val; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  setTimeout(() => el.classList.remove('pop'), 400);
}

// ===== EXPORT =====
function buildExportData() {
  return { version: '2.0', source: 'hsr-relic-vault', exportedAt: new Date().toISOString(), totalRelics: allRelics.length, records: allRelics };
}

function renderExportPreview() {
  const el = document.getElementById('exportPreview'), btn = document.getElementById('exportBtn');
  if (!allRelics.length) { el.innerHTML = ''; btn.disabled = true; return; }
  btn.disabled = false;
  el.innerHTML = `<div class="json-preview">${escHtml(JSON.stringify({ version: '2.0', source: 'hsr-relic-vault', exportedAt: '...', totalRelics: allRelics.length, records: '[...]' }, null, 2))}</div>
    <p style="font-size:0.62rem;color:var(--color-text-tertiary);margin-top:4px;">${allRelics.length} relíquias · ~${Math.round(JSON.stringify(buildExportData()).length / 1024)} KB</p>`;
}

function doExport() {
  const blob = new Blob([JSON.stringify(buildExportData(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = `relic-vault-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  URL.revokeObjectURL(url); showToast('JSON exportado!', 'ok');
}

// ===== MERGE =====
function handleMergeFile(e) { const f = e.target.files[0]; if (f) readFile(f, 'merge'); }

function processMergeFile(data, fname) {
  if (!data.records) { showToast('Use um arquivo exportado deste vault.', 'err'); return; }
  pendingMerge = data; document.getElementById('merFileName').textContent = fname;
  const existing = new Set(allRelics.map(r => r._uid));
  const newR = data.records.filter(r => !existing.has(r._uid)).length;
  document.getElementById('merPreview').innerHTML = `<div style="font-size:0.65rem;color:var(--color-text-secondary);margin-bottom:5px;">prévia</div>
    <div class="import-stat"><span>No arquivo</span><span>${data.records.length}</span></div>
    <div class="import-stat"><span>Novas</span><span>${newR}</span></div>
    <div class="import-stat"><span>No vault</span><span>${allRelics.length}</span></div>`;
  document.getElementById('merPreviewBlock').style.display = 'block';
  document.getElementById('merConfirmBtn').disabled = false;
}

function setMergeMode(m) {
  mergeMode = m;
  document.getElementById('opt-merge').classList.toggle('selected', m === 'merge');
  document.getElementById('opt-replace').classList.toggle('selected', m === 'replace');
  document.getElementById('merModeDesc').textContent = m === 'merge' ? 'Adiciona relíquias novas sem apagar as atuais.' : 'Apaga tudo e carrega apenas as relíquias do arquivo.';
}

function confirmMerge() {
  if (!pendingMerge) return;
  if (mergeMode === 'replace') { allRelics = pendingMerge.records; }
  else { const ex = new Set(allRelics.map(r => r._uid)); allRelics = [...pendingMerge.records.filter(r => !ex.has(r._uid)), ...allRelics]; }
  allSetNames = [...new Set(allRelics.map(r => r.name))].sort();
  persist(); renderSavedInfo(); renderExportPreview();
  pendingMerge = null;
  document.getElementById('merPreviewBlock').style.display = 'none';
  document.getElementById('merConfirmBtn').disabled = true;
  showToast(`Vault atualizado! ${allRelics.length} relíquias.`, 'ok');
}

// ===== DRAG & DROP =====
function setupDrop(dzId, mode) {
  const dz = document.getElementById(dzId);
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', e => {
    e.preventDefault(); dz.classList.remove('dragover');
    const f = e.dataTransfer.files[0];
    if (!f || !f.name.endsWith('.json')) { showToast('Envie um .json', 'err'); return; }
    readFile(f, mode);
  });
}
setupDrop('mainDrop', 'game');
setupDrop('merDrop', 'merge');

// ===== LOCAL STORAGE =====
function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(allRelics)); } catch (e) { console.warn('Storage full', e); }
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      allRelics = JSON.parse(raw);
      allSetNames = [...new Set(allRelics.map(r => r.name))].sort();
      if (allRelics.length) {
        document.getElementById('savedCard').style.display = 'block'; renderSavedInfo();
        document.getElementById('importStatus').innerHTML = `<div style="font-size:0.72rem;color:var(--color-text-tertiary);margin-top:0.5rem;">
          ✓ Base salva com ${allRelics.length} relíquias carregada automaticamente.</div>`;
        updateRankBtn();
      }
    }
  } catch (e) { console.warn('Could not load saved data', e); }
}

// ===== TOAST =====
let _tt;
function showToast(msg, type = '') {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'toast show ' + (type || '');
  clearTimeout(_tt); _tt = setTimeout(() => t.classList.remove('show'), 2800);
}

function escHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

loadSaved();
