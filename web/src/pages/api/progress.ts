import type { APIRoute, AstroCookies } from 'astro';
import { getSessionUser } from '../../lib/session';
import { getUserProgress, resolveAddonToken, updateStepProgress } from '../../lib/firestore';

async function resolveUserId(request: Request, cookies: AstroCookies): Promise<string | null> {
  const session = getSessionUser(cookies);
  if (session) return session.userId;

  const auth = request.headers.get('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    const rawToken = auth.slice(7).trim();
    if (rawToken) {
      const resolved = await resolveAddonToken(rawToken);
      if (resolved) return resolved.userId;
    }
  }
  return null;
}

export const GET: APIRoute = async ({ request, cookies }) => {
  const userId = await resolveUserId(request, cookies);
  if (!userId) {
    return new Response(JSON.stringify({ authenticated: false, progress: {} }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  const progress = await getUserProgress(userId);
  return new Response(JSON.stringify({ authenticated: true, progress }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const userId = await resolveUserId(request, cookies);
  if (!userId) {
    return new Response(JSON.stringify({ error: 'ログインが必要です。' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  let body: { courseSlug?: string; stepId?: string; done?: boolean };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'リクエスト形式が不正です。' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const courseSlug = (body.courseSlug ?? '').trim();
  const stepId = (body.stepId ?? '').trim();
  const done = Boolean(body.done);

  if (!courseSlug || !stepId || courseSlug.length > 120 || stepId.length > 120) {
    return new Response(JSON.stringify({ error: 'courseSlug と stepId が不正です。' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const courseProgress = await updateStepProgress(userId, courseSlug, stepId, done);
  return new Response(JSON.stringify({ ok: true, courseSlug, progress: courseProgress }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
