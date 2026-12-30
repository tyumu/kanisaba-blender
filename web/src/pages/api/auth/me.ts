import type { APIRoute } from 'astro';
import { getSessionUser } from '../../../lib/session';

export const GET: APIRoute = async ({ cookies }) => {
  const user = getSessionUser(cookies);
  return new Response(JSON.stringify({ user }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
};
