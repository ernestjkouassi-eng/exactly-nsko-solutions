// Billing stub. Stripe Checkout will be wired up through a future Edge Function `gn-billing`.
// Nothing here runs until BILLING_ENABLED is switched on and that function exists.
import { supabase } from './lib/supabase'
import type { Plan } from './lib/types'

export const BILLING_ENABLED = false

export type PaidPlan = Exclude<Plan, 'free' | 'founder'>

/** Starts Stripe Checkout for a plan. The Edge Function returns { url } and we redirect to it. */
export async function startCheckout(plan: PaidPlan): Promise<void> {
  if (!BILLING_ENABLED) throw new Error('Paid plans are coming soon.')
  const { data, error } = await supabase.functions.invoke<{ url: string }>('gn-billing', {
    body: { action: 'checkout', plan, return_url: `${window.location.origin}/gnbets/app/settings` },
  })
  if (error) throw error
  if (!data?.url) throw new Error('Checkout is unavailable right now. Please try again later.')
  window.location.assign(data.url)
}
