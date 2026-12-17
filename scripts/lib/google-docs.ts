import { GoogleAuth } from 'google-auth-library';
import type { GoogleDoc } from './episode-parser.js';

export class AuthUnavailableError extends Error {}

export interface DocsEnv {
  GOOGLE_SERVICE_ACCOUNT_JSON?: string | undefined;
  GOOGLE_APPLICATION_CREDENTIALS?: string | undefined;
}

export function authConfigured(env: DocsEnv): boolean {
  return Boolean(env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() || env.GOOGLE_APPLICATION_CREDENTIALS?.trim());
}

/**
 * Fetches a Google Doc server-side with a service account (read-only scope).
 * Credentials come from the environment only. This function never changes sharing permissions.
 * NOTE: not verified against the live API in this repository's initial commit (no credentials available).
 */
export async function fetchDocument(documentId: string, env: DocsEnv): Promise<GoogleDoc> {
  if (!authConfigured(env)) {
    throw new AuthUnavailableError(
      'No Google credentials configured. Set GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS (see .env.example).',
    );
  }
  const scopes = ['https://www.googleapis.com/auth/documents.readonly'];
  const json = env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  const auth = new GoogleAuth(json ? { credentials: JSON.parse(json), scopes } : { scopes });
  const client = await auth.getClient();
  const res = await client.request<GoogleDoc>({ url: `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}` });
  return res.data;
}
