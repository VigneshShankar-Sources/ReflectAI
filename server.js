// ─────────────────────────────────────────────────────────────────
//  ReflectAI — Node.js Backend Server
//  API key lives here in .env — never exposed to the browser
// ─────────────────────────────────────────────────────────────────
require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;
const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY;

app.use(cors());
app.use(express.json({ limit: '20mb' }));          // images can be large
app.use(express.static(path.join(__dirname, 'public')));

// ── Health check ──────────────────────────────────────────────────
app.get('/api/status', (req, res) => {
  const keyOk = ANTHROPIC_KEY && ANTHROPIC_KEY.startsWith('sk-ant');
  res.json({
    ok: keyOk,
    message: keyOk ? 'API key loaded ✓' : 'API key missing — check .env file'
  });
});

// ── Shared Anthropic proxy helper ─────────────────────────────────
async function callAnthropic(payload) {
  if (!ANTHROPIC_KEY || !ANTHROPIC_KEY.startsWith('sk-ant')) {
    throw new Error('ANTHROPIC_API_KEY not set in .env');
  }

  // Dynamic import of fetch (Node 18+ has it natively)
  const fetchFn = globalThis.fetch ?? (await import('node-fetch')).default;

  const res = await fetchFn('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type':  'application/json',
      'x-api-key':     ANTHROPIC_KEY,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Anthropic API error ${res.status}: ${err}`);
  }
  return res.json();
}

// ── Route: Auto-detect capture conditions ─────────────────────────
app.post('/api/detect-conditions', async (req, res) => {
  try {
    const { image_b64, mime_type } = req.body;
    if (!image_b64 || !mime_type) {
      return res.status(400).json({ error: 'image_b64 and mime_type required' });
    }

    const prompt = `You are an expert road-image analyst. Look at this road image carefully.
Determine the capture conditions and respond ONLY with valid JSON, no markdown:
{"time_of_day":"day"|"night"|"dusk","weather":"dry"|"wet"|"fog","lighting":"none"|"partial"|"full","road_type":"expressway"|"h6"|"h4"|"h2","confidence":"HIGH"|"MEDIUM"|"LOW","reasoning":"<one concise sentence>"}
Rules:
- time_of_day: "day"=bright sunlit/daylight, "night"=dark/headlights/streetlights, "dusk"=twilight transition
- weather: "dry"=clear surface, "wet"=water/puddles/rain, "fog"=haze/reduced visibility
- lighting: "none"=no streetlights on, "partial"=some on, "full"=well-lit
- road_type: count visible lanes. "expressway"=6+ lanes+median, "h6"=6-lane, "h4"=4-lane, "h2"=2-lane`;

    const data = await callAnthropic({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 300,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mime_type, data: image_b64 } },
          { type: 'text',  text: prompt }
        ]
      }]
    });

    const txt   = data.content.map(i => i.text || '').join('').replace(/```json|```/g, '').trim();
    const match = txt.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('No JSON in response');
    const parsed = JSON.parse(match[0]);

    res.json({ ok: true, conditions: parsed });
  } catch (err) {
    console.error('[detect-conditions]', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── Route: Full retroreflectivity analysis ────────────────────────
app.post('/api/analyze', async (req, res) => {
  try {
    const { image_b64, mime_type, lc, wc, ls, rt } = req.body;
    if (!image_b64 || !mime_type) {
      return res.status(400).json({ error: 'image_b64 and mime_type required' });
    }

    const cm = {
      day:'Daytime', night:'Night-time', dusk:'Dusk/Dawn',
      dry:'Dry', wet:'Wet/Rainy', fog:'Foggy',
      none:'No street lighting', partial:'Partial street lighting', full:'Full street lighting',
      expressway:'8-lane Expressway', h6:'6-lane Highway', h4:'4-lane Highway', h2:'2-lane Highway'
    };

    const prompt = `You are ReflectAI, NHAI's AI retroreflectivity expert.
Capture conditions (auto-detected from this image): Time=${cm[lc]}, Weather=${cm[wc]}, Street Lighting=${cm[ls]}, Road Type=${cm[rt]}.

IRC/MoRTH Standards:
- IRC 67 Traffic Signs Type I: min 70 mcd/lx/m²  |  Type III: min 250 mcd/lx/m²
- IRC 35 White Pavement Markings: min 150 mcd/lx/m²
- IRC 35 Yellow Pavement Markings: min 100 mcd/lx/m²
- MoRTH Road Studs White: min 300 mcd/lx/m²  |  Yellow: min 200 mcd/lx/m²
- Night-time scoring: apply a 0.7× multiplier to observed luminance.

Analyse the road image carefully. Base ALL scores on actual visible surface condition and lighting context.
Respond ONLY with valid JSON, no markdown:
{"overall_score":<0-500>,"compliance_status":"COMPLIANT"|"NON-COMPLIANT"|"MARGINAL","elements_detected":[{"type":"road_sign"|"pavement_marking"|"road_stud"|"delineator"|"lane_line","name":"<descriptive name>","estimated_score":<num>,"status":"PASS"|"FAIL"|"MARGINAL","condition":"<brief visible condition>"}],"overall_luminance_index":<0-100>,"fading_percentage":<0-100>,"visibility_distance_m":<num>,"night_visibility":"GOOD"|"ADEQUATE"|"POOR","ai_assessment":"<2-3 technical sentences referencing actual image observations and IRC standards>","recommendations":["<specific r1>","<specific r2>","<specific r3>"],"maintenance_urgency":"IMMEDIATE"|"WITHIN_3_MONTHS"|"ROUTINE"}`;

    const data = await callAnthropic({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1200,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mime_type, data: image_b64 } },
          { type: 'text',  text: prompt }
        ]
      }]
    });

    const txt   = data.content.map(i => i.text || '').join('').replace(/```json|```/g, '').trim();
    const match = txt.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('No JSON in response');
    const result = JSON.parse(match[0]);

    res.json({ ok: true, result });
  } catch (err) {
    console.error('[analyze]', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── Catch-all: serve index.html ───────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  const keyOk = ANTHROPIC_KEY && ANTHROPIC_KEY.startsWith('sk-ant');
  console.log(`\n🔆 ReflectAI Server running at http://localhost:${PORT}`);
  console.log(`   API Key: ${keyOk ? '✅ Loaded from .env' : '❌ MISSING — edit .env file'}`);
  console.log(`   Open http://localhost:${PORT} in your browser\n`);
});
