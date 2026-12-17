/** Centralised API configuration. Only the public Web App URL lives here — never secrets. */
export const API_URL: string = import.meta.env.VITE_API_URL || '/api';
