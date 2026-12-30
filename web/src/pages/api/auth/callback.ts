import type { APIRoute } from 'astro';
import { OAUTH_STATE_COOKIE_NAME, setSessionCookie } from '../../../lib/session';
import { upsertUserProfile } from '../../../lib/firestore';

export const GET: APIRoute = async ({ url, cookies }) => {
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const storedRaw = cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;
  cookies.delete(OAUTH_STATE_COOKIE_NAME, { path: '/' });

  if (!code || !state || !storedRaw) {
    return new Response('認証状態が無効または期限切れです。もう一度ログインしてください。', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  let stored: { state: string; returnTo: string };
  try {
    stored = JSON.parse(storedRaw);
  } catch {
    return new Response('認証状態の解析に失敗しました。', { status: 400 });
  }

  if (stored.state !== state) {
    return new Response('state が一致しません。', { status: 400 });
  }

  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  const redirectUri = process.env.DISCORD_REDIRECT_URI || `${url.origin}/api/auth/callback`;

  if (!clientId || !clientSecret) {
    return new Response('Discord OAuth の環境変数が不足しています。', { status: 503 });
  }

  const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    }),
  });

  if (!tokenRes.ok) {
    return new Response('Discord トークンの取得に失敗しました。', { status: 502 });
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    return new Response('アクセストークンが含まれていません。', { status: 502 });
  }

  const userRes = await fetch('https://discord.com/api/users/@me', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  if (!userRes.ok) {
    return new Response('Discord ユーザー情報の取得に失敗しました。', { status: 502 });
  }

  const discordUser = (await userRes.json()) as {
    id: string;
    username: string;
    global_name?: string | null;
    avatar?: string | null;
  };

  const displayName = discordUser.global_name || discordUser.username;
  const avatarUrl = discordUser.avatar
    ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png?size=64`
    : null;

  await upsertUserProfile(discordUser.id, displayName, avatarUrl);
  setSessionCookie(cookies, {
    userId: discordUser.id,
    username: displayName,
    avatarUrl,
  });

  const safeReturn =
    stored.returnTo && stored.returnTo.startsWith('/') && !stored.returnTo.startsWith('//')
      ? stored.returnTo
      : '/';

  return Response.redirect(new URL(safeReturn, url.origin).toString(), 302);
};
