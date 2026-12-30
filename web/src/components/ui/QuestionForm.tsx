import React, { useEffect, useState } from 'react';

interface QuestionFormProps {
  courseTitle: string;
  courseSlug: string;
}

export default function QuestionForm({ courseTitle, courseSlug }: QuestionFormProps) {
  const [authUser, setAuthUser] = useState<{ username: string } | null>(null);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { user?: { username: string } | null } | null) => {
        if (data?.user) setAuthUser(data.user);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;

    setStatus('sending');
    setFeedback('');

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: authUser ? authUser.username : name.trim() || '匿名部員',
          message: message.trim(),
          courseTitle,
          courseSlug,
          pageUrl: window.location.href,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '送信に失敗しました');
      }
      setStatus('sent');
      setFeedback('質問を部内Discordに送信しました！');
      setMessage('');
    } catch (err) {
      setStatus('error');
      setFeedback(err instanceof Error ? err.message : '送信中にエラーが発生しました');
    }
  };

  return (
    <section className="mt-10 rounded-lg border border-[#3d3d3d] bg-[#282828] p-5">
      <h2 className="text-base font-semibold text-white">詰まったら質問する</h2>
      <p className="mt-1 text-xs text-neutral-400">
        送信すると部内 Discord の質問チャンネルへこのページの情報と一緒に通知されます。
      </p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        {authUser ? (
          <div className="text-xs text-neutral-300">
            送信者: <span className="font-semibold text-white">{authUser.username}</span>（Discord連携中）
          </div>
        ) : (
          <div>
            <label className="block text-xs text-neutral-300" htmlFor="ask-name">
              名前 / Discord名（任意・ログイン中は自動入力）
            </label>
            <input
              id="ask-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              placeholder="例: tyumu"
              className="mt-1 w-full rounded border border-[#3d3d3d] bg-[#1d1d1d] px-3 py-2 text-sm text-white focus:border-[#ea7600] focus:outline-none"
            />
          </div>
        )}

        <div>
          <label className="block text-xs text-neutral-300" htmlFor="ask-message">
            質問内容
          </label>
          <textarea
            id="ask-message"
            required
            rows={3}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="どの手順でどうなったかを書いてください"
            className="mt-1 w-full rounded border border-[#3d3d3d] bg-[#1d1d1d] px-3 py-2 text-sm text-white focus:border-[#ea7600] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={status === 'sending'}
            className="rounded bg-[#ea7600] px-4 py-2 text-sm font-semibold text-black hover:bg-[#ff8c1a] disabled:opacity-50"
          >
            {status === 'sending' ? '送信中...' : 'Discordに質問を送る'}
          </button>
          {feedback && (
            <span className={`text-xs ${status === 'error' ? 'text-red-400' : 'text-green-400'}`}>
              {feedback}
            </span>
          )}
        </div>
      </form>
    </section>
  );
}
