import "server-only";

/**
 * Transactional e-mail via Resend (https://resend.com). Real integration:
 * set RESEND_API_KEY and EMAIL_FROM (a verified sender domain). When they are
 * absent the feature reports `configured: false` and callers show a copyable
 * link instead — nothing is silently "sent".
 */
export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export interface EmailResult {
  sent: boolean;
  reason?: "not_configured" | "provider_error";
}

export async function sendEmail(input: { to: string; subject: string; html: string; text: string }): Promise<EmailResult> {
  if (!emailConfigured()) return { sent: false, reason: "not_configured" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [input.to], subject: input.subject, html: input.html, text: input.text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error("[email] provider error", res.status, await res.text().catch(() => ""));
      return { sent: false, reason: "provider_error" };
    }
    return { sent: true };
  } catch (err) {
    console.error("[email] request failed", err);
    return { sent: false, reason: "provider_error" };
  }
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
