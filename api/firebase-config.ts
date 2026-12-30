interface VercelRequest {
  method?: string;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

function readEnv(...keys: string[]): string {
  for (const key of keys) {
    const val = process.env[key];
    if (typeof val === 'string' && val.trim().length > 0 && !/^YOUR_[A-Z0-9_]+/i.test(val.trim())) {
      return val.trim();
    }
  }
  return '';
}

function sanitizeDatabaseId(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '(default)' || /^G-[A-Z0-9]+$/i.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Serves ONLY public Firebase web client configuration from server runtime env vars.
 * Never exposes private secrets such as GEMINI_API_KEY.
 */
export default function handler(req: VercelRequest, res: VercelResponse): void {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    res.status(405).json({ error: 'Method not allowed. Use GET.' });
    return;
  }

  const config = {
    apiKey: readEnv('VITE_FIREBASE_API_KEY', 'FIREBASE_API_KEY'),
    authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN', 'FIREBASE_AUTH_DOMAIN'),
    projectId: readEnv('VITE_FIREBASE_PROJECT_ID', 'FIREBASE_PROJECT_ID'),
    storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET', 'FIREBASE_STORAGE_BUCKET') || undefined,
    messagingSenderId:
      readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID', 'FIREBASE_MESSAGING_SENDER_ID') || undefined,
    appId: readEnv('VITE_FIREBASE_APP_ID', 'FIREBASE_APP_ID'),
    firestoreDatabaseId: sanitizeDatabaseId(
      readEnv('VITE_FIREBASE_DATABASE_ID', 'FIREBASE_DATABASE_ID'),
    ),
  };

  const missingKeys: string[] = [];
  if (!config.apiKey) missingKeys.push('VITE_FIREBASE_API_KEY');
  if (!config.authDomain) missingKeys.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!config.projectId) missingKeys.push('VITE_FIREBASE_PROJECT_ID');
  if (!config.appId) missingKeys.push('VITE_FIREBASE_APP_ID');

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    configured: missingKeys.length === 0,
    missingKeys,
    config: missingKeys.length === 0 ? config : null,
  });
}
