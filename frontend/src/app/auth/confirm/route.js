import { GET as handleAuthCallback } from '../callback/route';

/**
 * Alias route for default Supabase email templates pointing to `/auth/confirm`.
 */
export async function GET(request) {
  return handleAuthCallback(request);
}
