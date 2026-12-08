import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import dotenv from 'dotenv';
import { v2 as cloudinary } from 'cloudinary';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { DecodedIdToken } from 'firebase-admin/auth';

dotenv.config();

const ADMIN_EMAIL = 'studiradinfo@studirad.org';
const CLOUDINARY_FOLDER = 'wedding-album';

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) {
      return null;
    }
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
      return null;
    }
    return parsed.projectId;
  } catch {
    return null;
  }
}

const projectId = loadFirebaseProjectId();
const adminApp = projectId
  ? getApps().length > 0
    ? getApp()
    : initializeApp({ projectId })
  : null;
const adminAuth = adminApp ? getAuth(adminApp) : null;

function getCloudinaryCredentials() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || '';
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim() || '';
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() || '';
  return {
    cloudName,
    apiKey,
    apiSecret,
    configured: Boolean(cloudName && apiKey && apiSecret),
  };
}

async function verifyCaller(req: Request): Promise<DecodedIdToken | null> {
  if (!adminAuth) {
    return null;
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    return null;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email_verified) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/cloudinary/status', (_req: Request, res: Response) => {
    const creds = getCloudinaryCredentials();
    res.json({
      configured: creds.configured,
      cloudName: creds.configured ? creds.cloudName : null,
    });
  });

  app.post('/api/cloudinary/sign', async (req: Request, res: Response) => {
    const creds = getCloudinaryCredentials();
    if (!creds.configured) {
      res.status(503).json({
        error: 'Photo uploads are not enabled yet. Please ask the couple to finish setup.',
      });
      return;
    }

    const decoded = await verifyCaller(req);
    if (!decoded) {
      res.status(401).json({
        error: 'Please sign in with Google to upload photos.',
      });
      return;
    }

    const safeUid = decoded.uid.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeUid) {
      res.status(400).json({ error: 'Invalid user identifier.' });
      return;
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = `${safeUid}_${crypto.randomUUID()}`;

    cloudinary.config({
      cloud_name: creds.cloudName,
      api_key: creds.apiKey,
      api_secret: creds.apiSecret,
      secure: true,
    });

    const signature = cloudinary.utils.api_sign_request(
      {
        folder: CLOUDINARY_FOLDER,
        public_id: publicId,
        timestamp,
      },
      creds.apiSecret,
    );

    res.json({
      signature,
      timestamp,
      cloudName: creds.cloudName,
      apiKey: creds.apiKey,
      folder: CLOUDINARY_FOLDER,
      publicId,
    });
  });

  app.post('/api/cloudinary/destroy', async (req: Request, res: Response) => {
    const creds = getCloudinaryCredentials();
    if (!creds.configured) {
      res.status(503).json({
        error: 'Photo storage is not enabled yet.',
      });
      return;
    }

    const decoded = await verifyCaller(req);
    if (!decoded) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const body = req.body as { publicId?: unknown } | undefined;
    const publicId = typeof body?.publicId === 'string' ? body.publicId.trim() : '';

    if (!/^wedding-album\/[a-zA-Z0-9_-]+$/.test(publicId)) {
      res.status(400).json({ error: 'Invalid Cloudinary public ID.' });
      return;
    }

    const safeUid = decoded.uid.replace(/[^a-zA-Z0-9_-]/g, '');
    const isCoupleAdmin = decoded.email === ADMIN_EMAIL && decoded.email_verified === true;
    const isOwner = publicId.startsWith(`${CLOUDINARY_FOLDER}/${safeUid}_`);

    if (!isCoupleAdmin && !isOwner) {
      res.status(403).json({ error: 'You do not have permission to delete this photo.' });
      return;
    }

    cloudinary.config({
      cloud_name: creds.cloudName,
      api_key: creds.apiKey,
      api_secret: creds.apiSecret,
      secure: true,
    });

    try {
      const result = await cloudinary.uploader.destroy(publicId, {
        resource_type: 'image',
        invalidate: true,
      });
      res.json({ ok: true, result });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Cloudinary deletion failed';
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
