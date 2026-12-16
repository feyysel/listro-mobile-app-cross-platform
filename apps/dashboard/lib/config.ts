export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';

export const DOCS_URL = `${API_BASE.replace(/\/api\/v1\/?$/, '')}/api/docs`;
