/**
 * Centralised API configuration. Only the public Apps Script Web App URL lives here — never secrets.
 * The URL is public by design (every respondent's browser calls it); admin data is protected by login tokens.
 * Override with VITE_API_URL (e.g. VITE_API_URL=/api to use the local emulator via `npm run dev:backend`).
 */
const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbxcsKl7sJdYiD4p94WPOJ9rJ5cbsKtNhHafdbEAdqM8LTj6x40FBfvQELKqjtnsRy7o/exec';
export const API_URL: string = import.meta.env.VITE_API_URL || DEFAULT_API_URL;
