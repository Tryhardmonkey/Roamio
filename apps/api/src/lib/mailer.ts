import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

// Timeouts matter: without them a hung SMTP server would pin a worker slot indefinitely.
const transport = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: false,
  connectionTimeout: 5_000,
  greetingTimeout: 5_000,
  socketTimeout: 10_000,
});

export async function sendMail(message: { to: string; subject: string; text: string }): Promise<void> {
  await transport.sendMail({ from: env.MAIL_FROM, ...message });
}