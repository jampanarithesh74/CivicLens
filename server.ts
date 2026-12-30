import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const ALLOWED_CATEGORIES = [
  'Pothole',
  'Garbage Overflow',
  'Damaged Streetlight',
  'Drainage Issue',
  'Water Leakage',
] as const;

type AllowedCategory = (typeof ALLOWED_CATEGORIES)[number];

interface AnalysisResponse {
  isCivicIssue: boolean;
  category: AllowedCategory;
  severity: 'low' | 'medium' | 'high';
  title: string;
  description: string;
  severityReason: string;
}

const SYSTEM_INSTRUCTION = [
  'You are a civic infrastructure inspection assistant for a municipal issue reporting platform called CivicLens.',
  'Analyze the uploaded photograph carefully and return strictly structured JSON matching the provided schema.',
  'Determine whether the image genuinely shows a public civic infrastructure issue such as:',
  '- Pothole (road damage, cracked asphalt, broken curb, sunken pavement)',
  '- Garbage Overflow (overflowing public waste bins, roadside dumping, litter accumulation)',
  '- Damaged Streetlight (broken lamp, dark/out-of-service pole, exposed streetlight wiring, leaning fixture)',
  '- Drainage Issue (clogged storm drain, blocked gutter grate, standing street rainwater)',
  '- Water Leakage (leaking municipal pipe, water seeping from curb/roadway, broken main)',
  'If the image is NOT a civic infrastructure problem (e.g., selfie, pet, indoor desk, food, meme, blank screenshot), set isCivicIssue to false, still pick the closest fallback category, set severity to "low", keep title brief (e.g., "No civic issue detected"), explain concisely in description what the image shows instead, and write a one-line severityReason noting no public hazard is visible.',
  'Keep title concise (under 70 characters), description factual and clear (1-2 sentences), and severityReason strictly a single concise line explaining the chosen severity (low, medium, or high).',
].join('\n');

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    isCivicIssue: {
      type: 'boolean',
      description: 'True only if the photo depicts a real public civic infrastructure issue.',
    },
    category: {
      type: 'string',
      enum: [...ALLOWED_CATEGORIES],
      description: 'Best matching civic issue category.',
    },
    severity: {
      type: 'string',
      enum: ['low', 'medium', 'high'],
      description: 'Estimated urgency level: low, medium, or high.',
    },
    title: {
      type: 'string',
      description: 'Concise issue title under 70 characters.',
    },
    description: {
      type: 'string',
      description: 'Clear 1-2 sentence factual description suitable for municipal crews.',
    },
    severityReason: {
      type: 'string',
      description: 'One-line explanation justifying the severity rating.',
    },
  },
  required: ['isCivicIssue', 'category', 'severity', 'title', 'description', 'severityReason'],
};

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeAnalysis(raw: unknown): AnalysisResponse {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid JSON structure returned by Gemini.');
  }
  const obj = raw as Record<string, unknown>;

  const isCivicIssue = Boolean(obj.isCivicIssue);
  const rawCategory = String(obj.category || '').trim();
  const category = ALLOWED_CATEGORIES.includes(rawCategory as AllowedCategory)
    ? (rawCategory as AllowedCategory)
    : 'Pothole';

  const rawSeverity = String(obj.severity || '').toLowerCase().trim();
  const severity: 'low' | 'medium' | 'high' =
    rawSeverity === 'high' || rawSeverity === 'critical'
      ? 'high'
      : rawSeverity === 'medium'
        ? 'medium'
        : 'low';

  const title = String(obj.title || '').trim().slice(0, 100);
  const description = String(obj.description || '').trim().slice(0, 600);
  const severityReason = String(obj.severityReason || '').trim().slice(0, 220);

  if (!title || !description || !severityReason) {
    throw new Error('Incomplete analysis returned by Gemini.');
  }

  return {
    isCivicIssue,
    category,
    severity,
    title,
    description,
    severityReason,
  };
}

function readServerEnv(...keys: string[]): string {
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

function resolvePublicFirebaseConfig() {
  const config = {
    apiKey: readServerEnv('VITE_FIREBASE_API_KEY', 'FIREBASE_API_KEY'),
    authDomain: readServerEnv('VITE_FIREBASE_AUTH_DOMAIN', 'FIREBASE_AUTH_DOMAIN'),
    projectId: readServerEnv('VITE_FIREBASE_PROJECT_ID', 'FIREBASE_PROJECT_ID'),
    storageBucket:
      readServerEnv('VITE_FIREBASE_STORAGE_BUCKET', 'FIREBASE_STORAGE_BUCKET') || undefined,
    messagingSenderId:
      readServerEnv('VITE_FIREBASE_MESSAGING_SENDER_ID', 'FIREBASE_MESSAGING_SENDER_ID') ||
      undefined,
    appId: readServerEnv('VITE_FIREBASE_APP_ID', 'FIREBASE_APP_ID'),
    firestoreDatabaseId: sanitizeDatabaseId(
      readServerEnv('VITE_FIREBASE_DATABASE_ID', 'FIREBASE_DATABASE_ID'),
    ),
  };

  const missingKeys: string[] = [];
  if (!config.apiKey) missingKeys.push('VITE_FIREBASE_API_KEY');
  if (!config.authDomain) missingKeys.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!config.projectId) missingKeys.push('VITE_FIREBASE_PROJECT_ID');
  if (!config.appId) missingKeys.push('VITE_FIREBASE_APP_ID');

  return {
    configured: missingKeys.length === 0,
    missingKeys,
    config: missingKeys.length === 0 ? config : null,
  };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProduction = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const firebase = resolvePublicFirebaseConfig();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      firebaseConfigured: firebase.configured,
      missingFirebaseKeys: firebase.missingKeys,
    });
  });

  // Serves ONLY public Firebase web client config (never private secrets like GEMINI_API_KEY).
  app.get('/api/firebase-config', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(resolvePublicFirebaseConfig());
  });

  app.all('/api/analyze-issue', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') {
      res.setHeader('Allow', 'POST, OPTIONS');
      res.status(204).end();
      return;
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST, OPTIONS');
      res.status(405).json({ error: 'Method not allowed. Use POST.' });
      return;
    }

    try {
      const { imageDataUrl } = (req.body ?? {}) as { imageDataUrl?: unknown };

      if (typeof imageDataUrl !== 'string' || !imageDataUrl.startsWith('data:')) {
        res.status(400).json({ error: 'A valid image data URL is required.' });
        return;
      }

      const match = /^data:([^;]+);base64,(.+)$/s.exec(imageDataUrl);
      if (!match) {
        res.status(400).json({ error: 'Invalid base64 image encoding.' });
        return;
      }

      const [, mimeType, rawBase64] = match;
      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({ error: 'Unsupported image format. Please upload JPG, PNG, or WebP.' });
        return;
      }

      const base64Data = rawBase64.replace(/\s+/g, '');
      if (!base64Data || base64Data.length < 32 || !/^[A-Za-z0-9+/=]+$/.test(base64Data)) {
        res.status(400).json({ error: 'Uploaded image payload appears empty or corrupted.' });
        return;
      }

      if (base64Data.length > 4_000_000) {
        res.status(413).json({ error: 'Image is too large for analysis. Please upload a smaller photo.' });
        return;
      }

      const ai = createGeminiClient();

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: 'low' },
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: 'Inspect this photo for CivicLens and return the structured JSON assessment.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESPONSE_SCHEMA,
        },
      });

      let outputText = interaction.output_text?.trim() || '';
      if (!outputText && Array.isArray(interaction.steps)) {
        for (const step of interaction.steps as Array<{
          type?: string;
          content?: Array<{ type?: string; text?: string }>;
        }>) {
          if (step?.type === 'model_output' && Array.isArray(step.content)) {
            for (const part of step.content) {
              if (part?.type === 'text' && typeof part.text === 'string') {
                outputText += part.text;
              }
            }
          }
        }
        outputText = outputText.trim();
      }

      if (!outputText) {
        res.status(502).json({ error: 'Gemini returned an empty response. You can complete the form manually.' });
        return;
      }

      const fenced = outputText.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
      const parsed = JSON.parse(fenced ? fenced[1].trim() : outputText);
      const analysis = normalizeAnalysis(parsed);
      res.json(analysis);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unexpected server error.';

      if (message === 'MISSING_API_KEY') {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets, or continue filling the form manually.',
        });
        return;
      }

      if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('403')) {
        res.status(502).json({
          error: 'The server Gemini API key could not be verified. Check Settings > Secrets, or complete the form manually.',
        });
        return;
      }

      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        res.status(429).json({
          error: 'Gemini API rate limit reached. Please wait a moment and try again, or continue manually.',
        });
        return;
      }

      console.error('[/api/analyze-issue] Error:', message);
      res.status(502).json({
        error: 'Photo analysis failed temporarily. You can still fill out and submit the form manually.',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`CivicLens server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CivicLens server:', err);
  process.exit(1);
});
