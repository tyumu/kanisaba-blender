import type { APIRoute } from 'astro';
import { getSessionUser } from '../../lib/session';

// Simple in-memory rate limit per IP (resets on container restart)
const rateLimitMap = new Map<string, number>();
const COOLDOWN_MS = 15_000;

export const POST: APIRoute = async ({ request, clientAddress, cookies }) => {
  const session = getSessionUser(cookies);

  if (process.env.REQUIRE_LOGIN_FOR_ASK === 'true' && !session) {
    return new Response(
      JSON.stringify({ error: '質問を送信するには右上のボタンから Discord ログインが必要です。' }),
      { status: 401, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  const key = session ? `user:${session.userId}` : `ip:${clientAddress || 'unknown'}`;
  const now = Date.now();
  const last = rateLimitMap.get(key) ?? 0;

  if (now - last < COOLDOWN_MS) {
    return new Response(
      JSON.stringify({ error: '連続送信はできません。少し待ってから再送してください。' }),
      { status: 429, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  let body: {
    name?: string;
    message?: string;
    courseTitle?: string;
    courseSlug?: string;
    pageUrl?: string;
  };

  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'リクエスト形式が不正です。' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const message = (body.message ?? '').trim();
  const name = session
    ? `${session.username} (<@${session.userId}>)`
    : (body.name ?? '匿名部員').trim().slice(0, 60);
  const courseTitle = (body.courseTitle ?? '不明な講座').trim().slice(0, 120);
  const pageUrl = (body.pageUrl ?? '').trim().slice(0, 300);

  if (!message || message.length > 1000) {
    return new Response(
      JSON.stringify({ error: '質問内容は1〜1000文字で入力してください。' }),
      { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  rateLimitMap.set(key, now);

  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) {
    return new Response(
      JSON.stringify({
        error: 'DISCORD_WEBHOOK_URL が未設定のため送信できませんでした。管理者に連絡してください。',
      }),
      { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  const discordPayload = {
    embeds: [
      {
        title: `Blender講座の質問: ${courseTitle}`,
        description: message,
        color: 0xea7600,
        fields: [
          { name: '質問者', value: name, inline: true },
          ...(pageUrl ? [{ name: 'ページ', value: pageUrl, inline: false }] : []),
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  };

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(discordPayload),
  });

  if (!res.ok) {
    return new Response(
      JSON.stringify({ error: 'Discord への通知に失敗しました。' }),
      { status: 502, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
