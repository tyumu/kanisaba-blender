import React, { useEffect, useState } from 'react';

export interface CourseStep {
  id: string;
  label: string;
  shortcut?: string;
  detector?: string;
}

interface StepChecklistProps {
  courseSlug: string;
  steps: CourseStep[];
}

export default function StepChecklist({ courseSlug, steps }: StepChecklistProps) {
  const storageKey = `kanisaba-blender:progress:${courseSlug}`;
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [syncState, setSyncState] = useState<'local' | 'synced' | 'saving'>('local');

  useEffect(() => {
    let localMap: Record<string, boolean> = {};
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        localMap = JSON.parse(saved);
        setChecked(localMap);
      }
    } catch {
      // Ignore storage errors
    }

    let cancelled = false;
    fetch('/api/progress')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authenticated?: boolean; progress?: Record<string, Record<string, boolean>> } | null) => {
        if (cancelled || !data?.authenticated) return;
        const remoteMap = data.progress?.[courseSlug] ?? {};
        const merged = { ...localMap, ...remoteMap };
        setChecked(merged);
        setSyncState('synced');
        try {
          localStorage.setItem(storageKey, JSON.stringify(merged));
        } catch {
          // Ignore storage errors
        }
      })
      .catch(() => {
        // Keep local fallback
      });

    return () => {
      cancelled = true;
    };
  }, [courseSlug, storageKey]);

  const toggleStep = async (id: string) => {
    const nextDone = !checked[id];
    const nextMap = { ...checked, [id]: nextDone };
    setChecked(nextMap);

    try {
      localStorage.setItem(storageKey, JSON.stringify(nextMap));
    } catch {
      // Ignore storage errors
    }

    if (syncState !== 'local') {
      setSyncState('saving');
      try {
        const res = await fetch('/api/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ courseSlug, stepId: id, done: nextDone }),
        });
        setSyncState(res.ok ? 'synced' : 'local');
      } catch {
        setSyncState('local');
      }
    }
  };

  const completedCount = steps.filter((s) => checked[s.id]).length;

  if (steps.length === 0) return null;

  return (
    <section className="rounded-lg border border-[#3d3d3d] bg-[#282828] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-white">進捗チェックリスト</h2>
        <div className="flex items-center gap-1.5">
          {syncState !== 'local' && (
            <span className="rounded bg-[#5865F2]/25 px-1.5 py-0.5 text-[10px] font-medium text-[#a5b4fc]">
              {syncState === 'saving' ? '保存中...' : '同期中'}
            </span>
          )}
          <span className="rounded bg-[#3d3d3d] px-2 py-0.5 font-mono text-xs text-neutral-200">
            {completedCount} / {steps.length}
          </span>
        </div>
      </div>
      <ul className="space-y-2">
        {steps.map((step) => {
          const isDone = Boolean(checked[step.id]);
          return (
            <li key={step.id}>
              <label className="flex cursor-pointer items-start gap-2.5 rounded p-1.5 hover:bg-[#323232]">
                <input
                  type="checkbox"
                  checked={isDone}
                  onChange={() => toggleStep(step.id)}
                  className="mt-1 h-4 w-4 accent-[#ea7600]"
                />
                <div className="flex-1 text-sm">
                  <div className={isDone ? 'text-neutral-400 line-through' : 'text-neutral-100'}>
                    {step.label}
                  </div>
                  {step.shortcut && (
                    <div className="mt-0.5 font-mono text-xs text-[#ea7600]">
                      {step.shortcut}
                    </div>
                  )}
                </div>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[11px] text-neutral-400">
        {syncState === 'local'
          ? 'Discordでログインすると自宅PC・Blenderアドオンと進捗を同期できます。'
          : 'Discordアカウントと進捗を自動同期しています。'}
      </p>
    </section>
  );
}
