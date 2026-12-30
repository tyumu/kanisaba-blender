import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const GET: APIRoute = async () => {
  const courses = await getCollection('courses');

  const sorted = [...courses].sort((a, b) => {
    if (a.data.series !== b.data.series) {
      return a.data.series.localeCompare(b.data.series);
    }
    return a.data.order - b.data.order;
  });

  const payload = {
    version: 1,
    generatedAt: new Date().toISOString(),
    courses: sorted.map((c) => ({
      slug: c.slug,
      title: c.data.title,
      description: c.data.description ?? '',
      series: c.data.series,
      seriesTitle: c.data.seriesTitle ?? c.data.series,
      order: c.data.order,
      blenderVersion: c.data.blenderVersion,
      assets: c.data.assets,
      steps: c.data.steps,
    })),
  };

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
    },
  });
};
