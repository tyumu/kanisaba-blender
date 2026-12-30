import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { OAUTH_STATE_COOKIE_NAME } from '../../../lib/session';

export const GET: APIRoute = async ({ url, cookies }) => {
  const clientId = process.env.DISCORD_CLIENT_ID;
  const redirectUri = process.env.DISCORD_REDIRECT_URI || `${url.origin}/api/auth/callback`;

  if (!clientId) {
    return new Response(
      'DISCORD_CLIENT_ID が未設定です。管理者が環境変数を設定すると Discord ログインが有効になります。',
      { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
    );
  }

  const returnToRaw = url.searchParams.get('returnTo') || '/';
  const returnTo = returnToRaw.startsWith('/') && !returnToRaw.startsWith('//') ? returnToRaw : '/';
  const state = crypto.randomBytes(16).toString('hex');

  cookies.set(OAUTH_STATE_COOKIE_NAME, JSON.stringify({ state, returnTo }), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'identify',
    state,
  });

  return Response.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`, 302);
};
