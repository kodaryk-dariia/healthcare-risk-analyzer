from flask import Flask, render_template, request, jsonify, send_file
import pandas as pd
import numpy as np
from scipy.stats import beta, norm
from itertools import chain, combinations
import io
import json
import os

app = Flask(__name__)

# ── helpers ──────────────────────────────────────────────────────────────────

def beta_params(mu, var):
    if pd.isna(mu) or pd.isna(var) or mu <= 0 or mu >= 1 or var <= 0:
        return np.nan, np.nan
    common = (mu * (1 - mu)) / var - 1
    return mu * common, (1 - mu) * common

def sample_beta_val(alpha, beta_val):
    if pd.isna(alpha) or pd.isna(beta_val) or alpha <= 0 or beta_val <= 0:
        return np.nan
    return float(beta.rvs(alpha, beta_val))

def classify_risk_level(risk, threshold):
    p = risk / threshold
    if p < 0.1:   return 'low'
    elif p < 0.3: return 'low-medium'
    elif p < 0.5: return 'medium'
    elif p < 0.7: return 'medium-high'
    else:          return 'high'

LAMBDA = {'low': 0.1, 'low-medium': 0.3, 'medium': 0.5, 'medium-high': 0.7, 'high': 0.9}

def all_subsets(ids):
    return list(chain.from_iterable(combinations(ids, r) for r in range(len(ids) + 1)))

def parse_threats(data):
    """Parse threat rows from JSON form data."""
    threats = []
    for item in data:
        try:
            L = float(item['likelihood'])
            hm = float(item['harm_mean'])
            hv = float(item['harm_variance'])
            if not (0 < L < 1 and 0 < hm < 1 and hv > 0):
                continue
            a, b_ = beta_params(hm, hv)
            threats.append({'id': item['id'], 'L': L, 'harm_alpha': a, 'harm_beta': b_})
        except (KeyError, ValueError):
            continue
    return threats

def parse_mitigations(data):
    """Parse mitigation rows from JSON form data."""
    mitigations = []
    z95 = norm.ppf(0.95)
    for item in data:
        try:
            cmin = float(item['cost_min'])
            cmax = float(item['cost_max'])
            em = float(item['eff_mean'])
            ev = float(item['eff_variance'])
            if cmin <= 0 or cmax <= cmin or not (0 < em < 1) or ev <= 0:
                continue
            sigma = (np.log(cmax) - np.log(cmin)) / (2 * z95)
            mu = np.log(cmin) + sigma * z95
            a, b_ = beta_params(em, ev)
            mitigations.append({
                'id': item['id'],
                'cost_mu': mu, 'cost_sigma': sigma,
                'eff_alpha': a, 'eff_beta': b_
            })
        except (KeyError, ValueError):
            continue
    return mitigations

def parse_mapping(data):
    """mapping: list of {threat, mitigation}"""
    m = {}
    for row in data:
        t = row.get('threat', '').strip()
        mit = row.get('mitigation', '').strip()
        if t and mit:
            m.setdefault(t, []).append(mit)
    return m

def run_simulation(threats, mitigations, mapping, threshold):
    mit_ids = [m['id'] for m in mitigations]
    subsets = all_subsets(mit_ids)

    results = []
    for subset in subsets:
        # sample harm for each threat
        sampled_threats = []
        for t in threats:
            H = sample_beta_val(t['harm_alpha'], t['harm_beta'])
            if pd.isna(H):
                continue
            sampled_threats.append({**t, 'H': H})

        # sample effectiveness & cost for each mitigation
        sampled_mit = {}
        for m in mitigations:
            E = sample_beta_val(m['eff_alpha'], m['eff_beta'])
            C = np.random.lognormal(m['cost_mu'], m['cost_sigma']) if m['cost_sigma'] > 0 else np.nan
            sampled_mit[m['id']] = {'E': E if not pd.isna(E) else 0, 'C': C if not pd.isna(C) else 0}

        # residual risk per threat
        valid = True
        threat_results = []
        for t in sampled_threats:
            mapped = mapping.get(t['id'], [])
            active = [mid for mid in mapped if mid in subset]
            factor = 1.0
            for mid in active:
                factor *= (1 - sampled_mit[mid]['E'])
            R = t['L'] * factor * t['H']
            if R > threshold:
                valid = False
                break
            threat_results.append({'id': t['id'], 'L': round(t['L'], 3),
                                    'H': round(t['H'], 3), 'R': round(R, 4)})

        if not valid:
            continue

        total_cost = sum(sampled_mit[mid]['C'] for mid in subset)
        total_risk = sum(r['R'] for r in threat_results)
        breakdown = {k: 0 for k in LAMBDA}
        for r in threat_results:
            breakdown[classify_risk_level(r['R'], threshold)] += 1
        rsi = sum(LAMBDA[lv] * cnt for lv, cnt in breakdown.items())

        results.append({
            'subset': list(subset),
            'subset_str': ', '.join(subset) if subset else 'None',
            'total_cost': round(total_cost, 2),
            'total_risk': round(total_risk, 4),
            'rsi': round(rsi, 3),
            'breakdown': breakdown,
            'threats': threat_results
        })

    results.sort(key=lambda x: x['rsi'])
    return results

# ── routes ───────────────────────────────────────────────────────────────────

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/data-entry')
def data_entry():
    return render_template('data_entry.html')

@app.route('/about')
def about():
    return render_template('about.html')

@app.route('/api/simulate', methods=['POST'])
def simulate():
    body = request.get_json(force=True)
    threshold = float(body.get('threshold', 0.07))
    threats    = parse_threats(body.get('threats', []))
    mitigations = parse_mitigations(body.get('mitigations', []))
    mapping    = parse_mapping(body.get('mapping', []))

    if not threats:
        return jsonify({'error': 'No valid threat rows. Check likelihood (0–1) and harm values.'}), 400
    if not mitigations:
        return jsonify({'error': 'No valid mitigation rows. Check all numeric fields.'}), 400

    try:
        results = run_simulation(threats, mitigations, mapping, threshold)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

    return jsonify({
        'total_subsets': 2 ** len(mitigations),
        'accepted': len(results),
        'threshold': threshold,
        'results': results[:50]   # top 50 for display
    })

@app.route('/api/export', methods=['POST'])
def export():
    body = request.get_json(force=True)
    results = body.get('results', [])
    if not results:
        return jsonify({'error': 'No results to export'}), 400

    rows = []
    for r in results:
        rows.append({
            'Mitigation Subset': r['subset_str'],
            'Total Cost': r['total_cost'],
            'Total Risk': r['total_risk'],
            'RSI': r['rsi'],
            'Low': r['breakdown']['low'],
            'Low-Medium': r['breakdown']['low-medium'],
            'Medium': r['breakdown']['medium'],
            'Medium-High': r['breakdown']['medium-high'],
            'High': r['breakdown']['high'],
        })
    df = pd.DataFrame(rows)
    buf = io.BytesIO()
    df.to_csv(buf, index=False)
    buf.seek(0)
    return send_file(buf, mimetype='text/csv',
                     as_attachment=True, download_name='risk_results.csv')

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=False)
