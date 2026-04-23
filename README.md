# 🔆 ReflectAI — NHAI Retroreflectivity Analyzer

AI-powered road retroreflectivity analysis against IRC 67, IRC 35, and MoRTH standards.
Built for the NHAI 6th Innovation Hackathon 2026.

---

## ⚡ Quick Start (3 steps)

### 1. Install dependencies
```bash
npm install
```

### 2. Add your Anthropic API key
Open the `.env` file and paste your key:
```
ANTHROPIC_API_KEY=sk-ant-api03-YOUR-ACTUAL-KEY-HERE
```
Get a free key at → https://console.anthropic.com

### 3. Start the server
```bash
node server.js
```
Then open **http://localhost:3000** in your browser.

---

## 📁 Project Structure

```
reflectai-app/
├── server.js          ← Node.js backend (API key lives here, never in browser)
├── .env               ← Your secret API key (never commit this!)
├── .gitignore         ← Keeps .env out of Git
├── package.json
└── public/
    └── index.html     ← Frontend (calls /api/ routes, never touches key directly)
```

---

## 🔒 Security

- The Anthropic API key is stored **only** in `.env` on your server
- The browser calls `/api/detect-conditions` and `/api/analyze` — local routes
- The key **never** travels to the browser or appears in any HTML/JS
- `.gitignore` prevents `.env` from being accidentally committed to Git

---

## 🌐 API Routes (backend)

| Route | Method | Description |
|-------|--------|-------------|
| `/api/status` | GET | Check if server is running and key is loaded |
| `/api/detect-conditions` | POST | Auto-detect image conditions (time, weather, lighting, road type) |
| `/api/analyze` | POST | Full retroreflectivity analysis with IRC compliance scores |

---

## 📋 IRC Standards Used

| Standard | Element | Min Value |
|----------|---------|-----------|
| IRC 67 | Traffic Signs Type I | 70 mcd/lx/m² |
| IRC 67 | Traffic Signs Type III | 250 mcd/lx/m² |
| IRC 35 | White Pavement Markings | 150 mcd/lx/m² |
| IRC 35 | Yellow Pavement Markings | 100 mcd/lx/m² |
| MoRTH | Road Studs (White) | 300 mcd/lx/m² |
| MoRTH | Road Studs (Yellow) | 200 mcd/lx/m² |

---

## 📦 Requirements

- Node.js 18+ (for native fetch support)
- npm
- Anthropic API key (free tier available)
