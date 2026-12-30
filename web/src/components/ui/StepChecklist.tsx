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

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setChecked(JSON.parse(saved));
    } catch {
      // Ignore storage errors
    }
  }, [storageKey]);

  const toggleStep = (id: string) => {
    setChecked((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const completedCount = steps.filter((s) => checked[s.id]).length;

  if (steps.length === 0) return null;

  return (
    <section className="rounded-lg border border-[#3d3d3d] bg-[#282828] p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">進捗チェックリスト</h2>
        <span className="rounded bg-[#3d3d3d] px-2 py-0.5 font-mono text-xs text-neutral-200">
          {completedCount} / {steps.length}
        </span>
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
        ※ 現在はブラウザ内に保存されます（Discord OAuth + Firestore 同期は順次対応予定）
      </p>
    </section>
  );
}
