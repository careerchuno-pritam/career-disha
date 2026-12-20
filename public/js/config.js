// Public browser configuration. Only the project URL and the *publishable* (anon) key belong here.
// The Supabase service role key must NEVER appear in this file or anywhere in /public.
// It is only read from server-side environment variables by the functions in /api.
export const SUPABASE_URL = 'https://nqohymvufwqkfznroskq.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_q3v9tU8SPdSUPivIzrO0IA_Ff8ArlYI';
export const BRAND = { name: 'Career Disha', partner: 'MBLM School' };
// Feature flags / contact details to be set by MBLM School.
export const ENABLE_GOOGLE = false;      // enable only after the Google provider is configured in Supabase Auth
export const GRIEVANCE_EMAIL = '';       // grievance / data-protection contact (to be provided by MBLM School)
