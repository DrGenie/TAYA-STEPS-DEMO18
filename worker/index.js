/* TAYA report assistant, Cloudflare Worker.
 *
 * The browser cannot hold your Gemini key. Anything served to a page is public,
 * and a key on a public site gets found and used. This Worker sits between them:
 * the browser talks to the Worker, the Worker holds the key.
 *
 * Deploy:  npx wrangler secret put GEMINI_API_KEY
 *          npx wrangler deploy
 */

// Only these sites may use your Worker. Without this, anyone can point their
// own page at it and spend your quota.
const ALLOWED_ORIGINS = [
  'https://mesfingenie.com',
  'http://localhost:8000'          // remove before going live if you like
];

// A client cannot ask for a different model, so it cannot run up a bill on one.
const ALLOWED_MODELS = ['gemini-2.0-flash', 'gemini-2.0-flash-lite'];
const DEFAULT_MODEL = 'gemini-2.0-flash';

const MAX_TURNS = 12;
const MAX_CHARS = 4000;
const MAX_SYSTEM = 9000;

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

function json(body, status, cors) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { ...cors, 'Content-Type': 'application/json' }
  });
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const cors = corsHeaders(origin);

    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'POST') return json({ error: 'POST only' }, 405, cors);
    if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: 'Origin not allowed' }, 403, cors);
    if (!env.GEMINI_API_KEY) return json({ error: 'Worker has no API key configured' }, 500, cors);

    let body;
    try { body = await request.json(); }
    catch (e) { return json({ error: 'Body must be JSON' }, 400, cors); }

    const model = ALLOWED_MODELS.includes(body.model) ? body.model : DEFAULT_MODEL;

    const messages = Array.isArray(body.messages) ? body.messages.slice(-MAX_TURNS) : [];
    if (!messages.length) return json({ error: 'No messages' }, 400, cors);

    const contents = messages.map(m => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: String(m.text || '').slice(0, MAX_CHARS) }]
    }));

    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
                model + ':generateContent?key=' + env.GEMINI_API_KEY;

    let upstream;
    try {
      upstream = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: String(body.system || '').slice(0, MAX_SYSTEM) }] },
          contents,
          generationConfig: { temperature: 0.3, topP: 0.9, maxOutputTokens: 900 },
          safetySettings: [
            { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
            { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' }
          ]
        })
      });
    } catch (e) {
      return json({ error: 'Could not reach the model service' }, 502, cors);
    }

    if (!upstream.ok) {
      // Never pass the upstream body through: it can contain the key in an error.
      return json({ error: 'Model service returned ' + upstream.status }, 502, cors);
    }

    const data = await upstream.json();
    const text = (data.candidates && data.candidates[0] &&
                  data.candidates[0].content && data.candidates[0].content.parts || [])
                 .map(p => p.text || '').join('').trim();

    if (!text) return json({ error: 'The model returned nothing usable' }, 502, cors);

    return json({ text }, 200, cors);
  }
};
