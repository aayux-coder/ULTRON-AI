import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import type { RequestHandler } from 'express';

interface FirebaseServiceAccount {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

let adminAuth: Auth | null = null;
let initializationAttempted = false;

function getAdminAuth(): Auth | null {
  if (adminAuth) return adminAuth;
  if (initializationAttempted) return null;
  initializationAttempted = true;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;

  try {
    const serviceAccount = JSON.parse(raw) as FirebaseServiceAccount;
    if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
      return null;
    }

    const app =
      getApps().find((candidate) => candidate.name === 'ultron-server') ||
      initializeApp(
        {
          credential: cert({
            projectId: serviceAccount.project_id,
            clientEmail: serviceAccount.client_email,
            privateKey: serviceAccount.private_key,
          }),
        },
        'ultron-server',
      );

    adminAuth = getAuth(app);
    return adminAuth;
  } catch {
    return null;
  }
}

/**
 * Verifies Firebase ID tokens in production. Development mode stays available
 * without a service-account secret so local onboarding and demo mode continue
 * to work; production always fails closed.
 */
export function requireFirebaseAuth(isDevelopment: boolean): RequestHandler {
  return async (req, res, next) => {
    const authorization = req.get('authorization') || '';
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    const token = match?.[1]?.trim();
    const auth = getAdminAuth();

    if (!token || !auth) {
      if (isDevelopment) {
        res.locals.localAuthBypass = true;
        next();
        return;
      }

      res.status(auth ? 401 : 503).json({
        error: auth ? 'AUTH_REQUIRED' : 'FIREBASE_ADMIN_NOT_CONFIGURED',
        message: auth
          ? 'Sign in is required to use this service.'
          : 'Server authentication is not configured yet.',
      });
      return;
    }

    try {
      const decoded = await auth.verifyIdToken(token, true);
      res.locals.firebaseUid = decoded.uid;
      next();
    } catch {
      res.status(401).json({
        error: 'INVALID_AUTH_TOKEN',
        message: 'Your sign-in session is invalid or expired. Please sign in again.',
      });
    }
  };
}
