# Healthcare IoMT Risk Analyzer

A Monte Carlo simulation tool for quantitative cybersecurity risk management in Internet of Medical Things (IoMT) systems. Built as a Master's thesis research project.

## Features

- **STRIDE-based threat modeling** for IoMT architectures (BLE sensors/actuators, mobile app, server)
- **Monte Carlo simulation** evaluating all possible security control subsets
- **Beta distributions** for harm and effectiveness; **Log-normal** for implementation costs
- **RSI scoring** to rank mitigation sets by risk profile
- **Interactive web UI** — enter custom threats and controls, visualize results, export CSV
- **Fully portable** — plain Flask + HTML/CSS/JS, deployable anywhere

## Local Setup

```bash
# 1. Clone
git clone https://github.com/YOUR_USERNAME/healthcare-risk-analyzer.git
cd healthcare-risk-analyzer

# 2. Create virtual environment
python -m venv venv
source venv/bin/activate       # Windows: venv\Scripts\activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Run
python app.py
# Open http://localhost:5000
```

## Deploy to Render (free)

1. Push this repo to GitHub
2. Go to [render.com](https://render.com) → New → Web Service
3. Connect your GitHub repo
4. Render auto-detects `render.yaml` — just click **Deploy**
5. Your app is live at `https://your-app-name.onrender.com`

## Project Structure

```
├── app.py                  # Flask backend + simulation engine
├── requirements.txt
├── render.yaml             # Render deployment config
├── templates/
│   ├── base.html           # Nav, footer
│   ├── index.html          # Landing page
│   ├── data_entry.html     # Simulation UI
│   └── about.html          # Methodology
└── static/
    ├── css/main.css
    └── js/
        ├── main.js
        └── simulation.js   # Form logic + results rendering
```

## Risk Model

**Residual risk per threat:**
```
R_res = L_i × H_i × ∏(1 - E_j)   for j in active controls
```

**Risk Score Index:**
```
RSI = 0.1·n_low + 0.3·n_low-med + 0.5·n_med + 0.7·n_med-high + 0.9·n_high
```

## Author

Master's research in Cybersecurity — Healthcare IoMT Risk Management.
