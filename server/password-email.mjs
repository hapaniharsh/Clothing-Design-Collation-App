import { brandName } from './marketplace.mjs';
import { appOrigin } from './config.mjs';

const { PASSWORD_RESET_FROM, RESEND_API_KEY } = process.env;
const origin = appOrigin ? new URL(appOrigin) : null;
const loopback = ['localhost','127.0.0.1','[::1]'].includes(origin?.hostname);
export const resetEmailEnabled = Boolean(PASSWORD_RESET_FROM && RESEND_API_KEY &&
  (origin?.protocol === 'https:' || origin?.protocol === 'http:' && loopback));

export async function sendPasswordReset(address, token) {
  const link = new URL('/reset-password', origin);
  link.hash = new URLSearchParams({token}).toString();
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method:'POST',
      headers:{Authorization:`Bearer ${RESEND_API_KEY}`, 'Content-Type':'application/json'},
      redirect:'error',
      signal:AbortSignal.timeout(10000),
      body:JSON.stringify({
        from:PASSWORD_RESET_FROM,
        to:[address],
        subject:`Reset your ${brandName} password`,
        text:`Open this link to reset your password. It expires in 30 minutes.\n\n${link}\n\nIf you did not request a password reset, you can ignore this email.`
      })
    });
    if (!response.ok) console.error('Password reset email delivery failed with status', response.status);
    await response.body?.cancel();
  } catch {
    console.error('Password reset email delivery failed.');
  }
}
