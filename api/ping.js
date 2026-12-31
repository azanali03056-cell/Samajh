export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  if (req && req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  const rawKey = (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const hasGeminiKey = Boolean(rawKey && rawKey !== 'MY_GEMINI_API_KEY');
  const payload = {
    status: 'ok',
    message: 'Samajh native Vercel serverless API is live.',
    nodeVersion: process.version,
    hasGeminiKey,
    hasFirebaseProjectId: Boolean(
      process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID
    ),
    primaryModel: (process.env.GEMINI_PRIMARY_MODEL || process.env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite').trim(),
    ttsModel: (process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts').trim(),
    vercelEnv: process.env.VERCEL_ENV || 'local',
    vercelRegion: process.env.VERCEL_REGION || null,
    timestamp: new Date().toISOString(),
  };
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}
