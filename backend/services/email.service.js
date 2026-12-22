import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const devOutbox = [];

let cachedTransporter = null;

/**
 * Returns a configured SMTP transporter or a JSON test/dev transporter when SMTP_HOST is unset.
 */
function getTransporter() {
  if (cachedTransporter) {
    return cachedTransporter;
  }

  if (env.smtpHost) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: env.smtpUser
        ? { user: env.smtpUser, pass: env.smtpPass }
        : undefined,
    });
  } else {
    cachedTransporter = nodemailer.createTransport({ jsonTransport: true });
  }

  return cachedTransporter;
}

/**
 * Sends a transactional email via SMTP (or records to local outbox in dev/test).
 * @param {{ to: string, subject: string, text: string, html?: string }} message
 * @returns {Promise<{ messageId: string, preview?: object }>}
 */
export async function sendEmail({ to, subject, text, html }) {
  const transporter = getTransporter();
  const info = await transporter.sendMail({
    from: env.emailFrom,
    to,
    subject,
    text,
    html,
  });

  if (!env.smtpHost) {
    devOutbox.push({
      to,
      subject,
      text,
      sentAt: new Date().toISOString(),
    });
    if (env.nodeEnv === 'development') {
      console.info(`[dev-email] To: ${to} | Subject: ${subject}\n${text}`);
    }
  }

  return { messageId: info.messageId };
}

/**
 * Returns recent non-SMTP dev/test emails (used in automated integration tests).
 * @returns {Array<{ to: string, subject: string, text: string, sentAt: string }>}
 */
export function getDevOutbox() {
  return [...devOutbox];
}

/**
 * Clears the local dev/test email outbox.
 */
export function clearDevOutbox() {
  devOutbox.length = 0;
}
