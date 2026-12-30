import type { APIRoute } from 'astro';
import { getSessionUser } from '../../../lib/session';
import { createAddonToken } from '../../../lib/firestore';

export const POST: APIRoute = async ({ request, cookies }) => {
  const user = getSessionUser(cookies);
  if (!user) {
    return new Response('ログインセッションが切れています。もう一度やり直してください。', {
      status: 401,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  let portRaw = '';
  let state = '';
  const contentType = request.headers.get('content-type') ?? '';

  if (contentType.includes('application/json')) {
    const body = (await request.json().catch(() => ({}))) as { port?: number | string; state?: string };
    portRaw = String(body.port ?? '');
    state = String(body.state ?? '');
  } else {
    const form = await request.formData();
    portRaw = String(form.get('port') ?? '');
    state = String(form.get('state') ?? '');
  }

  const port = Number(portRaw);
  const validPort = Number.isInteger(port) && port >= 1024 && port <= 65535;
  const validState = /^[A-Za-z0-9_-]{8,128}$/.test(state);

  if (!validPort || !validState) {
    return new Response('port または state が不正です。', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const token = await createAddonToken(user.userId, user.username);
  const params = new URLSearchParams({
    token,
    state,
    username: user.username,
  });

  return Response.redirect(`http://127.0.0.1:${port}/callback?${params.toString()}`, 302);
};
