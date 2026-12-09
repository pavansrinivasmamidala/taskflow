/**
 * Vercel serverless entry. vercel.json rewrites every /api/* request to this function;
 * Express sees the original URL and routes it. Files and folders that start with "_"
 * inside api/ are not turned into functions by Vercel.
 */
import { createApp } from './_src/app';

const app = createApp();

export default app;
