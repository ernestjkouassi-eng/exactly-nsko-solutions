// Public configuration. The publishable key is designed to be shipped in client code;
// all data access is enforced by Row Level Security on the Supabase project.
const env = import.meta.env

export const SUPABASE_URL: string =
  (env.VITE_SUPABASE_URL as string | undefined) || 'https://rluiyojdvkahfjuugqzt.supabase.co'

export const SUPABASE_KEY: string =
  (env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
  (env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  'sb_publishable_NJWZ-zPaMkhomhYT5ZCWFA_j09PJ0bC'

export const SITE_ORIGIN: string =
  (env.VITE_SITE_ORIGIN as string | undefined) || 'https://nskosolutions.co.uk'

export const BASE_PATH = '/gnbets'

/** Where Supabase sends password-reset links. Must be whitelisted in Supabase Auth → URL configuration. */
export const RESET_REDIRECT = `${SITE_ORIGIN}${BASE_PATH}/reset`
/** Where Supabase sends sign-up confirmation links. */
export const CONFIRM_REDIRECT = `${SITE_ORIGIN}${BASE_PATH}/login?confirmed=1`

export const SUPPORT_EMAIL = 'hello@nskosolutions.co.uk'
export const BEGAMBLEAWARE_URL = 'https://www.begambleaware.org'
export const GAMSTOP_URL = 'https://www.gamstop.co.uk'
export const GAMCARE_URL = 'https://www.gamcare.org.uk'
