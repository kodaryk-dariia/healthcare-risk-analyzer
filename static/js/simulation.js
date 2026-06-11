// ── State ─────────────────────────────────────────────────────────────────
let threatCount = 0, mitCount = 0, mapCount = 0;
let lastResults = null;
let scatterChart = null;

// ── Row builders ─────────────────────────────────────────────────────────
function addThreat(vals = {}) {
  const c = ++threatCount;
  const id = vals.id || `T-${c}`;
  const div = document.createElement('div');
  div.className = 'data-row threat-row';
  div.id = `threat-row-${c}`;
  div.innerHTML = `
    <div><div class="row-label">ID</div>
      <input class="row-input" id="t-id-${c}" value="${id}" placeholder="T-1" /></div>
    <div style="grid-column:span 1"><div class="row-label">Label (optional)</div>
      <input class="row-input" id="t-label-${c}" value="${vals.label||''}" placeholder="Spoofing – Sensor" /></div>
    <div><div class="row-label">Likelihood</div>
      <input class="row-input" id="t-lh-${c}" type="number" step="0.01" min="0.01" max="0.99" value="${vals.likelihood||0.6}" /></div>
    <div><div class="row-label">Harm Mean</div>
      <input class="row-input" id="t-hm-${c}" type="number" step="0.01" min="0.01" max="0.99" value="${vals.harm_mean||0.85}" /></div>
    <div><div class="row-label">Harm Var</div>
      <input class="row-input" id="t-hv-${c}" type="number" step="0.001" min="0.001" value="${vals.harm_variance||0.01}" /></div>
    <button class="row-del" onclick="removeRow('threat-row-${c}')" title="Remove">✕</button>`;
  document.getElementById('threats-container').appendChild(div);
}

function addMitigation(vals = {}) {
  const c = ++mitCount;
  const id = vals.id || `M-${c}`;
  const div = document.createElement('div');
  div.className = 'data-row mit-row';
  div.id = `mit-row-${c}`;
  div.innerHTML = `
    <div><div class="row-label">ID</div>
      <input class="row-input" id="m-id-${c}" value="${id}" placeholder="M-1" /></div>
    <div style="grid-column:span 1"><div class="row-label">Label (optional)</div>
      <input class="row-input" id="m-label-${c}" value="${vals.label||''}" placeholder="AES-128 BLE" /></div>
    <div><div class="row-label">Cost Min $</div>
      <input class="row-input" id="m-cmin-${c}" type="number" step="1" min="1" value="${vals.cost_min||100}" /></div>
    <div><div class="row-label">Cost Max $</div>
      <input class="row-input" id="m-cmax-${c}" type="number" step="1" min="1" value="${vals.cost_max||1000}" /></div>
    <div><div class="row-label">Eff Mean</div>
      <input class="row-input" id="m-em-${c}" type="number" step="0.01" min="0.01" max="0.99" value="${vals.eff_mean||0.85}" /></div>
    <div><div class="row-label">Eff Var</div>
      <input class="row-input" id="m-ev-${c}" type="number" step="0.001" min="0.001" value="${vals.eff_variance||0.01}" /></div>
    <button class="row-del" onclick="removeRow('mit-row-${c}')" title="Remove">✕</button>`;
  document.getElementById('mitigations-container').appendChild(div);
}

function addMapping(vals = {}) {
  const c = ++mapCount;
  const div = document.createElement('div');
  div.className = 'data-row map-row';
  div.id = `map-row-${c}`;
  div.innerHTML = `
    <div><div class="row-label">Threat ID</div>
      <input class="row-input" id="map-t-${c}" value="${vals.threat||''}" placeholder="T-1" /></div>
    <div><div class="row-label">Control ID</div>
      <input class="row-input" id="map-m-${c}" value="${vals.mitigation||''}" placeholder="M-1" /></div>
    <button class="row-del" onclick="removeRow('map-row-${c}')" title="Remove">✕</button>`;
  document.getElementById('mapping-container').appendChild(div);
}

function removeRow(id) {
  document.getElementById(id)?.remove();
}

// ── Collect form data ─────────────────────────────────────────────────────
function collectThreats() {
  return Array.from(document.querySelectorAll('[id^="t-id-"]')).map(el => {
    const n = el.id.split('-')[2];
    return {
      id:             document.getElementById(`t-id-${n}`).value.trim(),
      likelihood:     document.getElementById(`t-lh-${n}`).value,
      harm_mean:      document.getElementById(`t-hm-${n}`).value,
      harm_variance:  document.getElementById(`t-hv-${n}`).value,
    };
  }).filter(r => r.id);
}

function collectMitigations() {
  return Array.from(document.querySelectorAll('[id^="m-id-"]')).map(el => {
    const n = el.id.split('-')[2];
    return {
      id:             document.getElementById(`m-id-${n}`).value.trim(),
      cost_min:       document.getElementById(`m-cmin-${n}`).value,
      cost_max:       document.getElementById(`m-cmax-${n}`).value,
      eff_mean:       document.getElementById(`m-em-${n}`).value,
      eff_variance:   document.getElementById(`m-ev-${n}`).value,
    };
  }).filter(r => r.id);
}

function collectMapping() {
  return Array.from(document.querySelectorAll('[id^="map-t-"]')).map(el => {
    const n = el.id.split('-')[2];
    return {
      threat:     document.getElementById(`map-t-${n}`).value.trim(),
      mitigation: document.getElementById(`map-m-${n}`).value.trim(),
    };
  }).filter(r => r.threat && r.mitigation);
}

// ── Run simulation ────────────────────────────────────────────────────────
async function runSimulation() {
  const btn = document.getElementById('run-btn');
  const label = document.getElementById('run-label');
  btn.disabled = true;
  label.textContent = '⟳ Running…';

  const payload = {
    threshold:   parseFloat(document.getElementById('threshold').value) || 0.07,
    threats:     collectThreats(),
    mitigations: collectMitigations(),
    mapping:     collectMapping(),
  };

  try {
    const resp = await fetch('/api/simulate', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    const data = await resp.json();
    if (!resp.ok) { showToast(data.error || 'Simulation error'); return; }
    lastResults = data;
    renderResults(data);
  } catch(e) {
    showToast('Network error: ' + e.message);
  } finally {
    btn.disabled = false;
    label.textContent = '▶ Run Simulation';
  }
}

// ── Render ────────────────────────────────────────────────────────────────
function renderResults(data) {
  const panel = document.getElementById('results-panel');
  panel.style.display = 'block';
  panel.scrollIntoView({behavior:'smooth', block:'start'});

  // Summary
  document.getElementById('results-summary').innerHTML =
    `<strong>Threshold:</strong> ${data.threshold} &nbsp;|&nbsp;
     <strong>Total subsets:</strong> ${data.total_subsets.toLocaleString()} &nbsp;|&nbsp;
     <strong>Accepted:</strong> <span style="color:var(--accent)">${data.accepted}</span><br>
     ${data.accepted === 0
       ? '<span style="color:var(--red)">No subsets satisfy the threshold. Try raising it.</span>'
       : `<strong>Best RSI:</strong> <span style="color:var(--green)">${data.results[0]?.rsi}</span>
          &nbsp;|&nbsp; <strong>Controls:</strong> ${data.results[0]?.subset_str || 'None'}`}`;

  renderTable(data.results);
  renderScatter(data.results);
  renderTop5(data.results);
}

function rsiClass(rsi) {
  if (rsi < 2) return 'rsi-best';
  if (rsi < 4) return 'rsi-mid';
  return 'rsi-high';
}

function renderTable(results) {
  const tbody = document.getElementById('results-tbody');
  tbody.innerHTML = '';
  results.forEach((r, i) => {
    const bd = r.breakdown;
    const total = Object.values(bd).reduce((a,b)=>a+b,0);
    const dots = [
      {cls:'dot-low', n:bd.low},
      {cls:'dot-lowmed', n:bd['low-medium']},
      {cls:'dot-medium', n:bd.medium},
      {cls:'dot-medhigh', n:bd['medium-high']},
      {cls:'dot-high', n:bd.high},
    ].map(d => Array(d.n).fill(`<div class="risk-dot ${d.cls}" title="${d.cls}"></div>`).join('')).join('');

    tbody.innerHTML += `<tr>
      <td style="color:var(--text-dim);font-family:var(--font-mono)">${i+1}</td>
      <td style="font-family:var(--font-mono);font-size:.77rem;color:var(--accent)">${r.subset_str || '<em>None</em>'}</td>
      <td style="font-family:var(--font-mono)">$${r.total_cost.toLocaleString(undefined,{maximumFractionDigits:0})}</td>
      <td style="font-family:var(--font-mono)">${r.total_risk}</td>
      <td><span class="rsi-val ${rsiClass(r.rsi)}">${r.rsi}</span></td>
      <td><div class="risk-mini">${dots}</div></td>
    </tr>`;
  });
}

function renderScatter(results) {
  const ctx = document.getElementById('scatter-chart').getContext('2d');
  if (scatterChart) scatterChart.destroy();

  const pts = results.map((r,i) => ({
    x: r.total_cost, y: r.total_risk,
    rsi: r.rsi, label: r.subset_str, rank: i+1
  }));

  scatterChart = new Chart(ctx, {
    type: 'scatter',
    data: {
      datasets: [{
        label: 'Mitigation Subsets',
        data: pts,
        backgroundColor: pts.map(p =>
          p.rsi < 2 ? 'rgba(16,185,129,.7)' :
          p.rsi < 4 ? 'rgba(245,158,11,.7)' : 'rgba(239,68,68,.6)'),
        pointRadius: 5, pointHoverRadius: 8,
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => {
              const p = ctx.raw;
              return [`Controls: ${p.label}`, `Cost: $${p.x.toLocaleString(undefined,{maximumFractionDigits:0})}`, `Risk: ${p.y}`, `RSI: ${p.rsi}`];
            }
          }
        }
      },
      scales: {
        x: {
          title: { display: true, text: 'Total Cost ($)', color: '#8da3bc' },
          ticks: { color: '#8da3bc' }, grid: { color: '#1e2d45' }
        },
        y: {
          title: { display: true, text: 'Total Risk', color: '#8da3bc' },
          ticks: { color: '#8da3bc' }, grid: { color: '#1e2d45' }
        }
      }
    }
  });
}

function renderTop5(results) {
  const el = document.getElementById('top5-breakdown');
  el.innerHTML = '';
  const top = results.slice(0, 5);
  const levelColors = { low:'#10b981', 'low-medium':'#84cc16', medium:'#f59e0b', 'medium-high':'#f97316', high:'#ef4444' };
  const maxCount = Math.max(...top.flatMap(r => Object.values(r.breakdown)), 1);

  top.forEach((r, i) => {
    const bd = r.breakdown;
    const bars = Object.entries(bd).map(([lvl, cnt]) => `
      <div class="top5-bar-row">
        <div class="top5-bar-label">${lvl}</div>
        <div class="top5-bar-outer">
          <div class="top5-bar-inner" style="width:${(cnt/maxCount)*100}%;background:${levelColors[lvl]}"></div>
        </div>
        <div class="top5-bar-count">${cnt}</div>
      </div>`).join('');

    el.innerHTML += `
      <div class="top5-card">
        <div class="top5-header">
          <span class="top5-rank">RANK ${i+1}</span>
          <span class="top5-subset">${r.subset_str || 'No controls'}</span>
        </div>
        <div class="top5-meta">
          <span>RSI <strong style="color:var(--accent)">${r.rsi}</strong></span>
          <span>Cost <strong>$${r.total_cost.toLocaleString(undefined,{maximumFractionDigits:0})}</strong></span>
          <span>Risk <strong>${r.total_risk}</strong></span>
        </div>
        <div style="margin-top:.8rem">${bars}</div>
      </div>`;
  });
}

// ── Export ────────────────────────────────────────────────────────────────
async function exportCSV() {
  if (!lastResults) return;
  const resp = await fetch('/api/export', {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({results: lastResults.results}),
  });
  if (!resp.ok) { showToast('Export failed'); return; }
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'risk_results.csv';
  a.click(); URL.revokeObjectURL(url);
}

// ── Tabs ──────────────────────────────────────────────────────────────────
function showTab(name) {
  ['table','chart','breakdown'].forEach(t => {
    const el = document.getElementById(`tab-${t}`);
    if (el) el.style.display = (t === name) ? 'block' : 'none';
  });
  document.querySelectorAll('.tab-btn').forEach((b, i) => {
    b.classList.toggle('active', ['table','chart','breakdown'][i] === name);
  });
}

// ── Toast ─────────────────────────────────────────────────────────────────
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.style.display = 'block';
  setTimeout(() => t.style.display = 'none', 4000);
}

// ── Example data ──────────────────────────────────────────────────────────
function loadExample() {
  document.getElementById('threats-container').innerHTML = '';
  document.getElementById('mitigations-container').innerHTML = '';
  document.getElementById('mapping-container').innerHTML = '';
  threatCount = 0; mitCount = 0; mapCount = 0;

  const threats = [
    {id:'T-1', label:'Spoofing Sensor',        likelihood:0.6,   harm_mean:0.85, harm_variance:0.008},
    {id:'T-3', label:'Spoofing Actuator',      likelihood:0.6,   harm_mean:0.9,  harm_variance:0.006},
    {id:'T-4', label:'Repudiation Actuator',   likelihood:0.55,  harm_mean:0.05, harm_variance:0.002},
    {id:'T-5', label:'App Spoofing BLE',       likelihood:0.75,  harm_mean:0.9,  harm_variance:0.006},
    {id:'T-6', label:'App Spoofing Server',    likelihood:0.75,  harm_mean:0.88, harm_variance:0.006},
    {id:'T-7', label:'App Tampering',          likelihood:0.75,  harm_mean:0.83, harm_variance:0.006},
    {id:'T-8', label:'App Repudiation',        likelihood:0.55,  harm_mean:0.05, harm_variance:0.002},
    {id:'T-9', label:'Info Disclosure App',    likelihood:0.75,  harm_mean:0.2,  harm_variance:0.015},
    {id:'T-10',label:'DoS Mobile App',         likelihood:0.6,   harm_mean:0.7,  harm_variance:0.01},
    {id:'T-12',label:'Server Spoofing',        likelihood:0.6,   harm_mean:0.7,  harm_variance:0.01},
    {id:'T-14',label:'Data Tampering Sensor',  likelihood:0.725, harm_mean:0.85, harm_variance:0.008},
    {id:'T-15',label:'Data Disclosure Sensor', likelihood:0.75,  harm_mean:0.2,  harm_variance:0.015},
    {id:'T-16',label:'BLE DoS Sensor',         likelihood:0.55,  harm_mean:0.78, harm_variance:0.01},
  ];
  threats.forEach(t => addThreat(t));

  const mits = [
    {id:'M-1', label:'Crypto Auth',        cost_min:500,  cost_max:6250,  eff_mean:0.9,  eff_variance:0.005},
    {id:'M-2', label:'Event Logging',      cost_min:375,  cost_max:2813,  eff_mean:0.85, eff_variance:0.01},
    {id:'M-3', label:'Secure Log Storage', cost_min:1250, cost_max:11250, eff_mean:0.88, eff_variance:0.008},
    {id:'M-4', label:'AES-128 BLE',        cost_min:338,  cost_max:2038,  eff_mean:0.85, eff_variance:0.01},
    {id:'M-5', label:'App Attestation',    cost_min:590,  cost_max:6325,  eff_mean:0.8,  eff_variance:0.02},
    {id:'M-6', label:'Server Cert Auth',   cost_min:130,  cost_max:3249,  eff_mean:0.92, eff_variance:0.004},
    {id:'M-7', label:'TLS v1.3',           cost_min:364,  cost_max:7000,  eff_mean:0.95, eff_variance:0.002},
    {id:'M-8', label:'Root Detection',     cost_min:750,  cost_max:3440,  eff_mean:0.8,  eff_variance:0.02},
    {id:'M-14',label:'BLE Status Display', cost_min:150,  cost_max:3000,  eff_mean:0.75, eff_variance:0.02},
  ];
  mits.forEach(m => addMitigation(m));

  const mapping = [
    {threat:'T-1', mitigation:'M-1'},
    {threat:'T-3', mitigation:'M-1'},
    {threat:'T-4', mitigation:'M-2'},
    {threat:'T-4', mitigation:'M-3'},
    {threat:'T-5', mitigation:'M-1'},
    {threat:'T-5', mitigation:'M-4'},
    {threat:'T-5', mitigation:'M-5'},
    {threat:'T-6', mitigation:'M-6'},
    {threat:'T-6', mitigation:'M-7'},
    {threat:'T-7', mitigation:'M-8'},
    {threat:'T-8', mitigation:'M-2'},
    {threat:'T-8', mitigation:'M-3'},
    {threat:'T-9', mitigation:'M-8'},
    {threat:'T-10',mitigation:'M-8'},
    {threat:'T-12',mitigation:'M-6'},
    {threat:'T-14',mitigation:'M-4'},
    {threat:'T-15',mitigation:'M-4'},
    {threat:'T-16',mitigation:'M-14'},
  ];
  mapping.forEach(r => addMapping(r));

  document.getElementById('threshold').value = '0.07';
}

// ── Init ──────────────────────────────────────────────────────────────────
loadExample();
