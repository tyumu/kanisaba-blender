import { defineCollection, z } from 'astro:content';

const stepSchema = z.object({
  id: z.string(),
  label: z.string(),
  shortcut: z.string().optional(),
  detector: z.string().optional(),
});

const assetSchema = z.object({
  label: z.string(),
  url: z.string().url(),
});

const courses = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    series: z.string(),
    seriesTitle: z.string().optional(),
    order: z.number(),
    blenderVersion: z.string().default('4.2'),
    assets: z.array(assetSchema).default([]),
    steps: z.array(stepSchema).default([]),
  }),
});

export const collections = { courses };
